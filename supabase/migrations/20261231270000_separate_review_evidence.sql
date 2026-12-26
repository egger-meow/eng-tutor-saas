-- Keep separate review items out of both new main results and legacy result projections.
-- Duplicate IDs still belong to practice. Never rewrite historical submissions.
create or replace function private_study.homework_only_ids(src jsonb)
returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct hw.q_id), '{}'::text[])
  from (
    select coalesce(nullif(trim(q->>'id'), ''), nullif(trim(q->>'questionId'), '')) as q_id
    from jsonb_array_elements(coalesce(
      src #> '{studentLesson,homework,questions}',
      src #> '{homework,tasks}',
      '[]'::jsonb
    )) q
  ) hw
  where hw.q_id is not null
    and not exists (
      select 1
      from jsonb_array_elements(coalesce(
        src #> '{studentLesson,practice}',
        src->'exercises',
        '[]'::jsonb
      )) stages(stage)
      cross join lateral jsonb_array_elements(coalesce(stage->'questions', '[]'::jsonb)) items(pq)
      where coalesce(nullif(trim(pq->>'id'), ''), nullif(trim(pq->>'questionId'), '')) = hw.q_id
    );

$$;
revoke all on function private_study.homework_only_ids(jsonb) from public, anon, authenticated;

create or replace function private_study.get_student_material_submission_for_child(
  p_child_id uuid,
  p_material_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_submission public.student_material_submissions%rowtype;
  v_answers_json jsonb;
  v_homework_ids text[];
  v_enriched_results jsonb;
  v_next_status text;
begin
  select s.* into v_submission
  from public.student_material_submissions s
  where s.material_id = p_material_id
    and s.child_id = p_child_id;

  if not found then
    return null;
  end if;

  select coalesce(m.canonical_source->'answers', '[]'::jsonb),
         private_study.homework_only_ids(m.canonical_source)
  into v_answers_json, v_homework_ids
  from public.materials m
  where m.id = p_material_id;

  select coalesce(jsonb_agg(
    r.val || jsonb_strip_nulls(jsonb_build_object(
      'explanation_zh', nullif(trim(ans.explanation_zh), ''),
      'likely_misconception_zh', nullif(trim(ans.likely_misconception_zh), '')
    ))
    order by r.ord
  ), '[]'::jsonb)
  into v_enriched_results
  from jsonb_array_elements(coalesce(v_submission.results, '[]'::jsonb)) with ordinality r(val, ord)
  left join lateral (
    select
      min(a.value->>'explanationZh') as explanation_zh,
      min(a.value->>'likelyMisconceptionZh') as likely_misconception_zh
    from jsonb_array_elements(coalesce(v_answers_json, '[]'::jsonb)) a
    where a.value->>'questionId' = r.val->>'question_id'
  ) ans on true
  where not ((r.val->>'question_id') = any(v_homework_ids));

  select j.status into v_next_status
  from public.material_generation_requests r
  left join public.generation_jobs j on j.id = r.generation_job_id and j.child_id = r.child_id
  where r.child_id = v_submission.child_id
    and r.source_material_id = p_material_id;

  return jsonb_build_object(
    'submitted_at', v_submission.submitted_at,
    'answers', v_submission.answers,
    'self_check', v_submission.self_check,
    'results', v_enriched_results,
    'flagged_question_ids', to_jsonb(coalesce(v_submission.flagged_question_ids, '{}'::text[])),
    'submitted_via', v_submission.submitted_via,
    'next_requested', exists(
      select 1 from public.material_generation_requests r
      where r.child_id = v_submission.child_id and r.source_material_id = p_material_id
    ),
    'next_request_status', v_next_status
  );
end;
$$;

create or replace function private_study.submit_student_material_for_child(
  p_child_id uuid,
  p_material_id uuid,
  p_client_version integer,
  p_require_all_answered boolean default false,
  p_flagged_question_ids text[] default '{}',
  p_submitted_via text default 'parent'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_material public.materials%rowtype;
  v_draft public.student_material_drafts%rowtype;
  v_existing jsonb;
  v_question record;
  v_id text;
  v_response text;
  v_expected text;
  v_expected_letter text;
  v_response_letter text;
  v_options jsonb;
  v_result text;
  v_results jsonb := '[]'::jsonb;
  v_missing_ids text[] := '{}';
  v_homework_ids text[] := '{}';
  v_via text;
  v_is_golden_w1 boolean := false;
begin
  v_via := case when p_submitted_via = 'study_desk' then 'study_desk' else 'parent' end;

  select m.* into v_material
  from public.materials m
  join public.children c on c.id = m.child_id and c.id = p_child_id
  join public.generation_jobs j on j.material_id = m.id and j.child_id = c.id
  where m.id = p_material_id
    and j.status = 'completed'
    and j.completed_at is not null
    and j.release_at <= now()
  for update of m;

  if not found then
    raise exception 'MATERIAL_NOT_FOUND_OR_FORBIDDEN';
  end if;

  v_is_golden_w1 := coalesce(v_material.canonical_source->'metadata'->>'jobId', '') like 'golden-w1-job-%';

  v_homework_ids := private_study.homework_only_ids(v_material.canonical_source);

  v_existing := private_study.get_student_material_submission_for_child(p_child_id, p_material_id);
  if v_existing is not null then
    return v_existing;
  end if;

  select * into v_draft
  from public.student_material_drafts
  where material_id = p_material_id and child_id = v_material.child_id
  for update;

  if p_client_version is null or p_client_version <> coalesce(v_draft.version, 0) then
    return jsonb_build_object('conflict', true, 'version', coalesce(v_draft.version, 0));
  end if;

  for v_question in
    select * from private_study.question_progress(v_material.canonical_source, v_draft.answers)
  loop
    v_id := v_question.question_id;
    continue when v_id = any(v_homework_ids);
    v_options := v_question.options;
    v_response := v_question.response;
    if p_require_all_answered
       and not v_question.complete
       and not (v_is_golden_w1 and v_id ~ '^E[0-9]+$') then
      v_missing_ids := array_append(v_missing_ids, v_id);
    end if;

    v_result := case when v_response is null then 'unanswered' else 'open_review' end;
    v_expected := null;
    select case when count(*) = 1 then min(a.value->>'answer') end into v_expected
    from jsonb_array_elements(coalesce(v_material.canonical_source->'answers', '[]'::jsonb)) a
    where a.value->>'questionId' = v_id;

    if jsonb_typeof(v_options) = 'array' and jsonb_array_length(v_options) between 2 and 6 then
      v_expected_letter := private_generation.single_choice_letter(v_options, v_expected);
      v_response_letter := private_generation.single_choice_letter(v_options, v_response);
      if v_response is not null and v_expected_letter is not null and v_response_letter is not null then
        v_result := case when v_response_letter = v_expected_letter then 'correct' else 'incorrect' end;
      end if;
    end if;

    v_results := v_results || jsonb_build_array(jsonb_build_object(
      'question_id', v_id,
      'status', v_result,
      'correct_answer', v_expected
    ));
  end loop;

  if p_require_all_answered and coalesce(array_length(v_missing_ids, 1), 0) > 0 then
    return jsonb_build_object(
      'incomplete', true,
      'missing_question_ids', to_jsonb(v_missing_ids)
    );
  end if;

  insert into public.student_material_submissions
    (material_id, child_id, answers, self_check, results, flagged_question_ids, submitted_via)
  values (
    p_material_id,
    v_material.child_id,
    coalesce(v_draft.answers, '{}'::jsonb),
    coalesce(v_draft.self_check, '[]'::jsonb),
    v_results,
    coalesce(p_flagged_question_ids, '{}'::text[]),
    v_via
  );

  return private_study.get_student_material_submission_for_child(p_child_id, p_material_id)
    || case when v_via = 'study_desk' then '{"new_submission":true}'::jsonb else '{}'::jsonb end;
end;
$$;

create or replace function private_study.list_study_desk_materials(p_child_id uuid)
returns table (
  material_id uuid,
  week_number integer,
  title text,
  material_week date,
  created_at timestamptz,
  release_at timestamptz,
  has_student_pdf boolean,
  draft_answered_count integer,
  total_question_count integer,
  draft_updated_at timestamptz,
  submitted_at timestamptz,
  submitted_via text,
  flagged_count integer,
  homework_submitted_at timestamptz,
  homework_question_count integer,
  homework_answered_count integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return query
  with released as (
    select
      m.id as m_id,
      coalesce(
        (m.canonical_source->'metadata'->>'weekNumber')::integer,
        (m.generation_summary->>'weekNumber')::integer,
        1
      ) as wk_num,
      coalesce(
        m.canonical_source->'metadata'->>'title',
        m.generation_summary->>'title',
        '本週英文教材'
      ) as m_title,
      m.material_week as m_week,
      m.created_at as m_created_at,
      j.release_at as m_release_at,
      (m.student_pdf_path is not null and char_length(trim(m.student_pdf_path)) > 0) as m_has_pdf,
      m.canonical_source as c_source
    from public.materials m
    join public.children c on c.id = m.child_id and c.is_active = true
    join public.generation_jobs j on j.material_id = m.id and j.child_id = c.id
    where m.child_id = p_child_id
      and j.status = 'completed'
      and j.completed_at is not null
      and j.release_at <= now()
  )
  select
    r.m_id,
    r.wk_num,
    r.m_title,
    r.m_week,
    r.m_created_at,
    r.m_release_at,
    r.m_has_pdf,
    progress.answered,
    progress.total,
    d.updated_at as draft_updated_at,
    s.submitted_at,
    s.submitted_via,
    coalesce(array_length(s.flagged_question_ids, 1), 0)::integer as flagged_count,
    hw.submitted_at as homework_submitted_at,
    hw_progress.hw_total,
    case
      when hw.submitted_at is not null then coalesce((
        select count(*)::integer
        from jsonb_array_elements(coalesce(hw.results, '[]'::jsonb)) item
        where coalesce((item->>'complete')::boolean, item->>'status' <> 'unanswered')
      ), 0)
      else hw_progress.hw_answered
    end as homework_answered_count
  from released r
  left join public.student_material_drafts d on d.material_id = r.m_id and d.child_id = p_child_id
  left join public.student_homework_drafts hwd on hwd.material_id = r.m_id and hwd.child_id = p_child_id
  left join public.student_material_submissions s on s.material_id = r.m_id and s.child_id = p_child_id
  left join public.student_homework_submissions hw on hw.material_id = r.m_id and hw.child_id = p_child_id
  cross join lateral (
    select count(*) filter (where complete)::integer as answered, count(*)::integer as total
    from private_study.question_progress(r.c_source, d.answers)
    where not (question_id = any(private_study.homework_only_ids(r.c_source)))
      and not (coalesce(r.c_source #>> '{metadata,jobId}', '') like 'golden-w1-job-%'
               and question_id ~ '^E[0-9]+$')
  ) progress
  cross join lateral (
    select
      count(*)::integer as hw_total,
      count(*) filter (where hw_complete)::integer as hw_answered
    from (
      select distinct on (id)
        id,
        coalesce(units.all_filled, (merged_hw->>id) ~ '[^[:space:]]', false) as hw_complete
      from (
        select q, pos
        from jsonb_array_elements(coalesce(
          r.c_source #> '{studentLesson,homework,questions}',
          r.c_source #> '{homework,tasks}',
          '[]'::jsonb
        )) with ordinality items(q, pos)
      ) raw_hw
      cross join lateral (
        select coalesce(nullif(trim(q->>'id'), ''), nullif(trim(q->>'questionId'), '')) as id
      ) ids
      cross join lateral (
        select coalesce(d.answers, '{}'::jsonb) || coalesce(hwd.answers, '{}'::jsonb) as merged_hw
      ) ans
      cross join lateral (
        select bool_and(nonblank) all_filled
        from jsonb_path_query(q->'responseLayout',
          case when q #>> '{responseLayout,type}' in ('table','organizer')
                 then '$.rows[*].cells[*].responseUnitId'::jsonpath
               when q #>> '{responseLayout,type}' = 'sequence'
                 then '$.items[*].responseUnitId'::jsonpath end, '{}', true) u
        cross join lateral (select coalesce((ans.merged_hw->>trim(u #>> '{}')) ~ '[^[:space:]]', false) nonblank) a
        where jsonb_typeof(u) = 'string' and nullif(trim(u #>> '{}'), '') is not null
          and (jsonb_typeof(q->'options') is distinct from 'array' or q->'options' = '[]'::jsonb)
      ) units
      where id is not null
      order by id, pos
    ) hw_unique
  ) hw_progress
  order by r.wk_num desc, r.m_created_at desc;
end;
$$;

create or replace function private_study.submit_homework_for_child(
  p_child_id uuid,
  p_material_id uuid,
  p_answers jsonb default '{}'::jsonb,
  p_submitted_via text default 'study_desk'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_material public.materials%rowtype;
  v_draft public.student_material_drafts%rowtype;
  v_hw_draft public.student_homework_drafts%rowtype;
  v_existing jsonb;
  v_merged_answers jsonb;
  v_hw_answers jsonb := '{}'::jsonb;
  v_question record;
  v_id text;
  v_response text;
  v_expected text;
  v_expected_letter text;
  v_response_letter text;
  v_options jsonb;
  v_result text;
  v_results jsonb := '[]'::jsonb;
  v_via text;
  v_actor_role text;
  v_complete boolean := true;
  v_is_internal_test boolean := false;
begin
  v_via := case when p_submitted_via = 'parent' then 'parent' else 'study_desk' end;
  v_actor_role := case when v_via = 'parent' then 'parent'
    when p_submitted_via in ('child_share', 'child_shared_device') then p_submitted_via
    else 'child_desk' end;

  select m.* into v_material
  from public.materials m
  join public.children c on c.id = m.child_id and c.id = p_child_id
  join public.generation_jobs j on j.material_id = m.id and j.child_id = c.id
  where m.id = p_material_id
    and j.status = 'completed'
    and j.completed_at is not null
    and j.release_at <= now()
  for update of m;

  if not found then
    raise exception 'MATERIAL_NOT_FOUND_OR_FORBIDDEN';
  end if;

  select c.is_internal_test into v_is_internal_test
  from public.children c where c.id = p_child_id;

  v_existing := private_study.get_student_homework_submission_for_child(p_child_id, p_material_id);
  if v_existing is not null then
    return v_existing;
  end if;

  select * into v_draft
  from public.student_material_drafts
  where material_id = p_material_id and child_id = v_material.child_id;

  select * into v_hw_draft
  from public.student_homework_drafts
  where material_id = p_material_id and child_id = v_material.child_id;

  v_merged_answers := coalesce(v_draft.answers, '{}'::jsonb)
    || coalesce(v_hw_draft.answers, '{}'::jsonb)
    || coalesce(p_answers, '{}'::jsonb);

  for v_question in
    with hw_raw as (
      select q, pos
      from jsonb_array_elements(coalesce(
        v_material.canonical_source #> '{studentLesson,homework,questions}',
        v_material.canonical_source #> '{homework,tasks}',
        '[]'::jsonb
      )) with ordinality items(q, pos)
    ),
    hw_unique as (
      select distinct on (id) id, q, pos
      from hw_raw
      cross join lateral (
        select coalesce(nullif(trim(q->>'id'), ''), nullif(trim(q->>'questionId'), '')) as id
      ) ids
      where id is not null
      order by id, pos
    )
    select
      id as question_id,
      q->'options' as options,
      units.responses, units.all_filled,
      case
        when units.filled then '[structured response]'
        when (v_merged_answers->>id) ~ '[^[:space:]]' then trim(v_merged_answers->>id)
      end as response
    from hw_unique
    cross join lateral (
      select bool_or(nonblank) filled, bool_and(nonblank) all_filled,
             jsonb_object_agg(trim(u #>> '{}'), v_merged_answers->trim(u #>> '{}'))
               filter (where v_merged_answers ? trim(u #>> '{}')) responses
      from jsonb_path_query(q->'responseLayout',
        case when q #>> '{responseLayout,type}' in ('table','organizer')
               then '$.rows[*].cells[*].responseUnitId'::jsonpath
             when q #>> '{responseLayout,type}' = 'sequence'
               then '$.items[*].responseUnitId'::jsonpath end, '{}', true) u
      cross join lateral (select coalesce((v_merged_answers->>trim(u #>> '{}')) ~ '[^[:space:]]', false) nonblank) a
      where jsonb_typeof(u) = 'string' and nullif(trim(u #>> '{}'), '') is not null
        and (jsonb_typeof(q->'options') is distinct from 'array' or q->'options' = '[]'::jsonb)
    ) units
    order by pos
  loop
    v_id := v_question.question_id;
    v_options := v_question.options;
    v_response := v_question.response;
    v_complete := v_complete and coalesce(v_question.all_filled, v_response is not null);
    v_hw_answers := v_hw_answers || coalesce(v_question.responses, '{}'::jsonb);
    if v_merged_answers ? v_id then
      v_hw_answers := v_hw_answers || jsonb_build_object(v_id, v_merged_answers->v_id);
    end if;

    v_result := case when v_response is null then 'unanswered' else 'open_review' end;
    v_expected := null;
    select case when count(*) = 1 then min(a.value->>'answer') end into v_expected
    from jsonb_array_elements(coalesce(v_material.canonical_source->'answers', '[]'::jsonb)) a
    where a.value->>'questionId' = v_id;

    if jsonb_typeof(v_options) = 'array' and jsonb_array_length(v_options) between 2 and 6 then
      v_expected_letter := private_generation.single_choice_letter(v_options, v_expected);
      v_response_letter := private_generation.single_choice_letter(v_options, v_response);
      if v_response is not null and v_expected_letter is not null and v_response_letter is not null then
        v_result := case when v_response_letter = v_expected_letter then 'correct' else 'incorrect' end;
      end if;
    end if;

    v_results := v_results || jsonb_build_array(jsonb_build_object(
      'question_id', v_id,
      'status', v_result,
      'complete', coalesce(v_question.all_filled, v_response is not null),
      'correct_answer', v_expected
    ));
  end loop;

  if not exists (select 1 from jsonb_array_elements(v_results) r where r->>'status' <> 'unanswered') then
    raise exception 'EMPTY_HOMEWORK';
  end if;

  insert into public.student_homework_submissions
    (material_id, child_id, answers, results, submitted_via)
  values (
    p_material_id,
    v_material.child_id,
    v_hw_answers,
    v_results,
    v_via
  );

  if v_complete and not coalesce(v_is_internal_test, false) then
    insert into public.material_learning_events (material_id, event_name, origin, actor_role, stage_id)
    values (p_material_id, 'stage_completed', 'server', v_actor_role, 'stage-3')
    on conflict (material_id, event_name, stage_id, actor_role) do nothing;

  end if;

  return private_study.get_student_homework_submission_for_child(p_child_id, p_material_id)
    || '{"new_submission":true}'::jsonb;
end;
$$;

-- Existing three-argument callers continue to work until the Edge rollout.
drop function if exists public.study_desk_submit_homework(uuid, uuid, jsonb);
create or replace function public.study_desk_submit_homework(
  p_child_id uuid,
  p_material_id uuid,
  p_answers jsonb default '{}'::jsonb,
  p_actor_role text default 'child_desk'
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private_study.submit_homework_for_child(p_child_id, p_material_id, p_answers,
    case when p_actor_role in ('child_share','child_shared_device') then p_actor_role else 'study_desk' end);
$$;
revoke all on function public.study_desk_submit_homework(uuid, uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.study_desk_submit_homework(uuid, uuid, jsonb, text) to service_role;

create or replace function private_study.record_material_learning_event_for_child(
  p_child_id uuid,
  p_material_id uuid,
  p_event_name text,
  p_actor_role text default 'child_desk',
  p_stage_id text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := coalesce(nullif(trim(p_actor_role), ''), 'child_desk');
  v_stage text := coalesce(nullif(trim(p_stage_id), ''), '');
  v_first_event_at timestamptz;
  v_submission_at timestamptz;
  v_first_activity_at timestamptz;
begin
  if v_role not in ('parent', 'child_desk', 'child_share', 'child_shared_device') then
    raise exception 'INVALID_ACTOR_ROLE';
  end if;

  if p_event_name is null or p_event_name not in (
    'material_opened',
    'answer_started',
    'save_failed',
    'student_downloaded',
    'parent_downloaded',
    'desk_link_shared',
    'desk_opened',
    'first_question_answered',
    'stage_completed',
    'week2_blueprint_viewed',
    'week2_unlock_clicked'
  ) then
    raise exception 'INVALID_EVENT_NAME';
  end if;

  if not exists (
    select 1 from public.materials m
    join public.children c on c.id = m.child_id and c.id = p_child_id
    join public.generation_jobs j on j.material_id = m.id and j.child_id = c.id
    where m.id = p_material_id
      and j.status = 'completed'
      and j.completed_at is not null
      and j.release_at <= now()
  ) then
    raise exception 'MATERIAL_NOT_AVAILABLE';
  end if;

  -- A review can be marked complete only by the independent submission above.
  if p_event_name = 'stage_completed' and v_stage = 'stage-3' then return; end if;

  if p_event_name = 'parent_downloaded' and not public.can_open_parent_answer(p_material_id) then
    raise exception 'SUBMISSION_REQUIRED';
  end if;

  if exists (
    select 1 from public.materials m
    join public.children c on c.id = m.child_id
    where m.id = p_material_id and c.is_internal_test
  ) then
    return;
  end if;

  insert into public.material_learning_events (material_id, event_name, origin, actor_role, stage_id)
  values (p_material_id, p_event_name, 'browser', v_role, v_stage)
  on conflict (material_id, event_name, stage_id, actor_role) do nothing;

  -- Record exact Taiwan calendar D1 return when a child re-opens the material the day after first saved answer (desk submission is a fallback).
  if p_event_name in ('material_opened', 'desk_opened') and v_role <> 'parent' then
    select min(e.created_at) into v_first_event_at
    from public.material_learning_events e
    where e.material_id = p_material_id
      and e.event_name = 'first_question_answered'
      and e.actor_role <> 'parent';

    select s.submitted_at into v_submission_at
    from public.student_material_submissions s
    where s.material_id = p_material_id
      and s.child_id = p_child_id and s.submitted_via = 'study_desk';

    v_first_activity_at := case
      when v_first_event_at is not null and v_submission_at is not null then least(v_first_event_at, v_submission_at)
      else coalesce(v_first_event_at, v_submission_at)
    end;

    if v_first_activity_at is not null
       and (now() at time zone 'Asia/Taipei')::date = (v_first_activity_at at time zone 'Asia/Taipei')::date + 1 then
      insert into public.material_learning_events (material_id, event_name, origin, actor_role, stage_id)
      values (p_material_id, 'next_day_returned', 'server', v_role, 'd1')
      on conflict (material_id, event_name, stage_id, actor_role) do nothing;
    end if;
  end if;
end;
$$;

create or replace function public.worker_list_due_learning_nudges(
  p_limit integer default 25,
  p_include_day7 boolean default false
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with bounded as (
    select greatest(1, least(coalesce(p_limit, 25), 100)) as lim
  ),
  day1_child as (
    select
      'day1_child_homework'::text as nudge_type,
      s.submitted_at as sort_at,
      c.id as child_id,
      c.display_name as child_name,
      c.parent_id as parent_id,
      m.id as material_id,
      nullif(trim(coalesce(m.generation_summary->>'title', '')), '') as material_title,
      clb.line_user_id as child_line_user_id,
      null::text as parent_line_user_id,
      0 as objective_correct,
      0 as objective_incorrect,
      '[]'::jsonb as missed_concepts,
      null::text as difficulty_feel,
      null::text as next_topic_wish,
      null::text as custom_topic_note,
      false as homework_completed
    from public.student_material_submissions s
    join public.materials m on m.id = s.material_id and m.child_id = s.child_id
    join public.children c on c.id = s.child_id
    join public.child_line_bindings clb on clb.child_id = c.id
    where c.is_active = true
      and c.is_internal_test = false
      and clb.is_friend = true
      and clb.unfollowed_at is null
      and s.submitted_at <= now() - interval '16 hours'
      and s.submitted_at >= now() - interval '7 days'
      and (now() at time zone 'Asia/Taipei')::date > (s.submitted_at at time zone 'Asia/Taipei')::date
      and jsonb_array_length(coalesce(
        m.canonical_source #> '{studentLesson,homework,questions}',
        m.canonical_source #> '{homework,tasks}',
        '[]'::jsonb
      )) > 0
      and not exists (
        select 1 from public.student_homework_submissions hw
        where hw.material_id = m.id
      )
      and not exists (
        select 1 from public.learning_nudge_log l
        where l.material_id = m.id and l.nudge_type = 'day1_child_homework'
      )
  ),
  parent_candidates as (
    select
      m.id as material_id,
      m.child_id,
      c.display_name as child_name,
      c.parent_id,
      plb.line_user_id as parent_line_user_id,
      nullif(trim(coalesce(m.generation_summary->>'title', '')), '') as material_title,
      s.submitted_at,
      coalesce((
        select count(*)::integer
        from jsonb_array_elements(coalesce(s.results, '[]'::jsonb)) r
        where r->>'status' = 'correct'
      ), 0) as objective_correct,
      coalesce((
        select count(*)::integer
        from jsonb_array_elements(coalesce(s.results, '[]'::jsonb)) r
        where r->>'status' = 'incorrect'
      ), 0) as objective_incorrect,
      coalesce((
        select jsonb_agg(hint)
        from (
          select distinct coalesce(
            nullif(trim(a.value->>'likelyMisconceptionZh'), ''),
            nullif(trim(a.value->>'explanationZh'), '')
          ) as hint
          from jsonb_array_elements(coalesce(s.results, '[]'::jsonb)) r
          join jsonb_array_elements(coalesce(m.canonical_source->'answers', '[]'::jsonb)) a
            on a.value->>'questionId' = r->>'question_id'
          where r->>'status' = 'incorrect'
            and coalesce(
              nullif(trim(a.value->>'likelyMisconceptionZh'), ''),
              nullif(trim(a.value->>'explanationZh'), '')
            ) is not null
          limit 2
        ) sub
      ), '[]'::jsonb) as missed_concepts,
      refl.difficulty_feel,
      refl.next_topic_wish,
      refl.custom_topic_note,
      exists (
        select 1 from public.student_homework_submissions hw
        where hw.material_id = m.id and jsonb_array_length(hw.results) > 0
          and not exists (select 1 from jsonb_array_elements(hw.results) item
                          where not coalesce((item->>'complete')::boolean, item->>'status' <> 'unanswered'))
      ) as homework_completed
    from public.student_material_submissions s
    join public.materials m on m.id = s.material_id and m.child_id = s.child_id
    join public.children c on c.id = s.child_id
    join public.parent_line_bindings plb on plb.parent_id = c.parent_id
    left join public.child_material_reflections refl on refl.material_id = m.id
    where c.is_active = true
      and c.is_internal_test = false
      and coalesce(
        (
          select snap.sequence_number
          from public.child_weekly_learning_snapshots snap
          where snap.material_id = m.id and snap.child_id = m.child_id
          limit 1
        ),
        (
          select count(*)::integer
          from public.materials earlier
          where earlier.child_id = m.child_id
            and (earlier.material_week, earlier.revision, earlier.created_at, earlier.id)
              <= (m.material_week, m.revision, m.created_at, m.id)
        )
      ) = 1
      and plb.is_friend = true
      and plb.unfollowed_at is null
      and plb.nudge_opt_out = false
      and not private_generation.has_followup_entitlement(c.id)
      -- 48-hour cross-type cooldown across all parent-facing nudges for the same parent
      and not exists (
        select 1
        from public.learning_nudge_log l
        join public.children c2 on c2.id = l.child_id
        where c2.parent_id = c.parent_id
          and l.nudge_type in ('day1_parent_hw_completed', 'day3_parent_unlock', 'day7_parent_unlock')
          and l.status = 'sent'
          and l.sent_at >= now() - interval '48 hours'
      )
  ),
  day3_parent as (
    select
      'day3_parent_unlock'::text as nudge_type,
      1 as priority_rank,
      p.submitted_at as sort_at,
      p.child_id,
      p.child_name,
      p.parent_id,
      p.material_id,
      p.material_title,
      null::text as child_line_user_id,
      p.parent_line_user_id,
      p.objective_correct,
      p.objective_incorrect,
      p.missed_concepts,
      p.difficulty_feel,
      p.next_topic_wish,
      p.custom_topic_note,
      p.homework_completed
    from parent_candidates p
    where p.submitted_at <= now() - interval '72 hours'
      and p.submitted_at >= now() - interval '14 days'
      -- Require concrete learning evidence before recommending Week 2
      and ((p.objective_correct + p.objective_incorrect) > 0 or p.homework_completed = true)
      and not exists (
        select 1 from public.learning_nudge_log l
        where l.material_id = p.material_id and l.nudge_type = 'day3_parent_unlock'
      )
  ),
  day7_parent as (
    select
      'day7_parent_unlock'::text as nudge_type,
      2 as priority_rank,
      p.submitted_at as sort_at,
      p.child_id,
      p.child_name,
      p.parent_id,
      p.material_id,
      p.material_title,
      null::text as child_line_user_id,
      p.parent_line_user_id,
      p.objective_correct,
      p.objective_incorrect,
      p.missed_concepts,
      p.difficulty_feel,
      p.next_topic_wish,
      p.custom_topic_note,
      p.homework_completed
    from parent_candidates p
    where coalesce(p_include_day7, false) = true
      and p.submitted_at <= now() - interval '7 days'
      and p.submitted_at >= now() - interval '21 days'
      and not exists (
        select 1 from public.learning_nudge_log l
        where l.material_id = p.material_id and l.nudge_type = 'day7_parent_unlock'
      )
      and not exists (
        select 1 from public.learning_nudge_log l
        where l.material_id = p.material_id
          and l.nudge_type = 'day3_parent_unlock'
          and l.status = 'sent'
          and l.sent_at >= now() - interval '72 hours'
      )
  ),
  parent_dedup as (
    select distinct on (parent_id)
      nudge_type,
      sort_at,
      child_id,
      child_name,
      parent_id,
      material_id,
      material_title,
      child_line_user_id,
      parent_line_user_id,
      objective_correct,
      objective_incorrect,
      missed_concepts,
      difficulty_feel,
      next_topic_wish,
      custom_topic_note,
      homework_completed
    from (
      select * from day3_parent
      union all
      select * from day7_parent
    ) raw_parent
    order by parent_id, priority_rank asc, sort_at desc, material_id
  ),
  combined as (
    select * from day1_child
    union all
    select * from parent_dedup
  ),
  limited as (
    select * from combined
    order by sort_at asc
    limit (select lim from bounded)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'nudge_type', l.nudge_type,
    'child_id', l.child_id,
    'child_name', l.child_name,
    'parent_id', l.parent_id,
    'material_id', l.material_id,
    'material_title', l.material_title,
    'child_line_user_id', l.child_line_user_id,
    'parent_line_user_id', l.parent_line_user_id,
    'objective_correct', l.objective_correct,
    'objective_incorrect', l.objective_incorrect,
    'missed_concepts', l.missed_concepts,
    'difficulty_feel', l.difficulty_feel,
    'next_topic_wish', l.next_topic_wish,
    'custom_topic_note', l.custom_topic_note,
    'homework_completed', l.homework_completed
  )), '[]'::jsonb)
  from limited l;
$$;
