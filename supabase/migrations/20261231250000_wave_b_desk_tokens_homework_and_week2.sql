-- Wave B: Non-revoking study desk tokens, persistent homework drafts,
-- homework status in study desk overview, and automatic Week 2 request on paid activation.

-- ============================================================================
-- 1. Non-revoking Study Desk tokens (Share vs. Same-Device)
-- ============================================================================

drop index if exists public.child_study_desk_tokens_active_child_idx;

create index if not exists child_study_desk_tokens_active_child_lookup_idx
  on public.child_study_desk_tokens (child_id, created_at desc)
  where revoked_at is null;

alter table public.child_study_desk_tokens
  add column if not exists token_purpose text not null default 'share'
  check (token_purpose in ('share', 'shared_device'));

create or replace function public.study_desk_issue_token(
  p_child_id uuid,
  p_parent_id uuid,
  p_token_hash text,
  p_expires_at timestamptz default (now() + interval '14 days'),
  p_purpose text default 'share'
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  issued_at timestamptz;
begin
  perform 1 from public.children
    where id = p_child_id and parent_id = p_parent_id and is_active
    for update;
  if not found then raise exception 'CHILD_NOT_FOUND_OR_FORBIDDEN'; end if;

  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'INVALID_TOKEN_HASH';
  end if;

  if p_purpose is null or p_purpose not in ('share', 'shared_device') then
    raise exception 'INVALID_TOKEN_PURPOSE';
  end if;

  insert into public.child_study_desk_tokens(child_id, parent_id, token_hash, created_at, expires_at, token_purpose)
    values (p_child_id, p_parent_id, p_token_hash, clock_timestamp(), p_expires_at, p_purpose)
    returning created_at into issued_at;

  return issued_at;
end;
$$;

revoke all on function public.study_desk_issue_token(uuid, uuid, text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.study_desk_issue_token(uuid, uuid, text, timestamptz, text) to service_role;

-- ============================================================================
-- 2. Persistent Homework Drafts & Homework Submission Merging
-- ============================================================================

create table if not exists public.student_homework_drafts (
  material_id uuid not null references public.materials(id) on delete cascade,
  child_id uuid not null references public.children(id) on delete cascade,
  answers jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (material_id, child_id)
);

alter table public.student_homework_drafts enable row level security;

drop policy if exists "Parents read own child homework drafts" on public.student_homework_drafts;
create policy "Parents read own child homework drafts"
  on public.student_homework_drafts
  for select
  to authenticated
  using (
    exists (
      select 1 from public.children c
      where c.id = student_homework_drafts.child_id
        and c.parent_id = (select auth.uid())
    )
  );

revoke all on public.student_homework_drafts from public, anon, authenticated;
grant select on public.student_homework_drafts to authenticated;
grant all on public.student_homework_drafts to service_role;

create or replace function private_study.get_homework_draft_for_child(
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
  v_row public.student_homework_drafts%rowtype;
begin
  perform 1
  from public.materials m
  join public.children c on c.id = m.child_id and c.id = p_child_id
  join public.generation_jobs j on j.material_id = m.id and j.child_id = c.id
  where m.id = p_material_id
    and j.status = 'completed'
    and j.completed_at is not null
    and j.release_at <= now();

  if not found then
    return null;
  end if;

  select d.* into v_row
  from public.student_homework_drafts d
  where d.material_id = p_material_id
    and d.child_id = p_child_id;

  if not found then
    return jsonb_build_object('answers', '{}'::jsonb, 'updated_at', null);
  end if;

  return jsonb_build_object('answers', v_row.answers, 'updated_at', v_row.updated_at);
end;
$$;
revoke all on function private_study.get_homework_draft_for_child(uuid, uuid) from public, anon, authenticated;

create or replace function private_study.save_homework_draft_for_child(
  p_child_id uuid,
  p_material_id uuid,
  p_answers jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_saved public.student_homework_drafts%rowtype;
begin
  if p_answers is null or jsonb_typeof(p_answers) is distinct from 'object' then
    raise exception 'INVALID_HOMEWORK_DRAFT_INPUT';
  end if;

  perform 1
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

  if exists (
    select 1 from public.student_homework_submissions s
    where s.material_id = p_material_id and s.child_id = p_child_id
  ) then
    raise exception 'HOMEWORK_ALREADY_SUBMITTED';
  end if;

  insert into public.student_homework_drafts (material_id, child_id, answers, updated_at)
  values (p_material_id, p_child_id, p_answers, clock_timestamp())
  on conflict (material_id, child_id) do update set
    answers = excluded.answers,
    updated_at = excluded.updated_at
  returning * into v_saved;

  return jsonb_build_object(
    'answers', v_saved.answers,
    'updated_at', v_saved.updated_at
  );
end;
$$;
revoke all on function private_study.save_homework_draft_for_child(uuid, uuid, jsonb) from public, anon, authenticated;

create or replace function public.study_desk_get_homework_draft(
  p_child_id uuid,
  p_material_id uuid
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private_study.get_homework_draft_for_child(p_child_id, p_material_id);
$$;
revoke all on function public.study_desk_get_homework_draft(uuid, uuid) from public, anon, authenticated;
grant execute on function public.study_desk_get_homework_draft(uuid, uuid) to service_role;

create or replace function public.study_desk_save_homework_draft(
  p_child_id uuid,
  p_material_id uuid,
  p_answers jsonb default '{}'::jsonb
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private_study.save_homework_draft_for_child(p_child_id, p_material_id, p_answers);
$$;
revoke all on function public.study_desk_save_homework_draft(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.study_desk_save_homework_draft(uuid, uuid, jsonb) to service_role;

create or replace function public.get_student_homework_draft(p_material_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_child_id uuid;
begin
  select m.child_id into v_child_id
  from public.materials m
  join public.children c on c.id = m.child_id
  where m.id = p_material_id
    and c.parent_id = (select auth.uid());

  if not found then
    return null;
  end if;

  return private_study.get_homework_draft_for_child(v_child_id, p_material_id);
end;
$$;
revoke all on function public.get_student_homework_draft(uuid) from public, anon, authenticated;
grant execute on function public.get_student_homework_draft(uuid) to authenticated;

create or replace function public.save_student_homework_draft(
  p_material_id uuid,
  p_answers jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_child_id uuid;
begin
  select m.child_id into v_child_id
  from public.materials m
  join public.children c on c.id = m.child_id
  where m.id = p_material_id
    and c.parent_id = (select auth.uid());

  if not found then
    raise exception 'MATERIAL_NOT_FOUND_OR_FORBIDDEN';
  end if;

  return private_study.save_homework_draft_for_child(v_child_id, p_material_id, p_answers);
end;
$$;
revoke all on function public.save_student_homework_draft(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_student_homework_draft(uuid, jsonb) to authenticated;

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
  v_main_submitted_at timestamptz;
  v_is_internal_test boolean := false;
begin
  v_via := case when p_submitted_via = 'parent' then 'parent' else 'study_desk' end;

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
      case
        when units.filled then '[structured response]'
        when (v_merged_answers->>id) ~ '[^[:space:]]' then trim(v_merged_answers->>id)
      end as response
    from hw_unique
    cross join lateral (
      select bool_or(nonblank) filled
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
      'correct_answer', v_expected
    ));
  end loop;

  insert into public.student_homework_submissions
    (material_id, child_id, answers, results, submitted_via)
  values (
    p_material_id,
    v_material.child_id,
    v_hw_answers,
    v_results,
    v_via
  );

  if not coalesce(v_is_internal_test, false) then
    insert into public.material_learning_events (material_id, event_name, origin, actor_role, stage_id)
    values (
      p_material_id,
      'stage_completed',
      'server',
      case when v_via = 'study_desk' then 'child_desk' else 'parent' end,
      'stage-3'
    )
    on conflict do nothing;

    select submitted_at into v_main_submitted_at
    from public.student_material_submissions
    where material_id = p_material_id and child_id = p_child_id;

    if v_main_submitted_at is not null
       and (now() at time zone 'Asia/Taipei')::date > (v_main_submitted_at at time zone 'Asia/Taipei')::date then
      insert into public.material_learning_events (material_id, event_name, origin, actor_role, stage_id)
      values (
        p_material_id,
        'next_day_returned',
        'server',
        case when v_via = 'study_desk' then 'child_desk' else 'parent' end,
        'stage-3'
      )
      on conflict do nothing;
    end if;
  end if;

  return private_study.get_student_homework_submission_for_child(p_child_id, p_material_id)
    || '{"new_submission":true}'::jsonb;
end;
$$;

-- ============================================================================
-- 3. Study Desk Overview includes Homework Status
-- ============================================================================

drop function if exists public.study_desk_list_materials(uuid);
drop function if exists private_study.list_study_desk_materials(uuid);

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
        where item->>'status' <> 'unanswered'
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

revoke all on function private_study.list_study_desk_materials(uuid) from public, anon, authenticated;
grant execute on function private_study.list_study_desk_materials(uuid) to service_role;

create or replace function public.study_desk_list_materials(p_child_id uuid)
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
language sql
stable
security definer
set search_path = ''
as $$
  select * from private_study.list_study_desk_materials(p_child_id);
$$;

revoke all on function public.study_desk_list_materials(uuid) from public, anon, authenticated;
grant execute on function public.study_desk_list_materials(uuid) to service_role;

-- ============================================================================
-- 4. Week 2 Auto-Request on First Paid Activation
-- ============================================================================

create or replace function private_generation.auto_request_week2_for_child(p_child_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_child public.children%rowtype;
  v_material public.materials%rowtype;
  v_months integer;
  v_start timestamptz;
  v_end timestamptz;
  v_used integer;
  v_job_id uuid;
begin
  select * into v_child
  from public.children
  where id = p_child_id and is_active
  for update;

  if not found then
    return jsonb_build_object('auto_requested', false, 'reason', 'CHILD_NOT_FOUND');
  end if;

  if not private_generation.has_followup_entitlement(v_child.id) then
    return jsonb_build_object('auto_requested', false, 'reason', 'ACTIVE_ENTITLEMENT_REQUIRED');
  end if;

  select m.* into v_material
  from public.materials m
  join public.student_material_submissions s on s.material_id = m.id and s.child_id = v_child.id
  where m.child_id = v_child.id
    and coalesce(
      (m.canonical_source->'metadata'->>'weekNumber')::integer,
      (m.generation_summary->>'weekNumber')::integer,
      1
    ) = 1
  order by m.created_at asc
  limit 1;

  if not found then
    return jsonb_build_object('auto_requested', false, 'reason', 'NO_SUBMITTED_WEEK1');
  end if;

  if exists (
    select 1 from public.material_generation_requests r
    where r.child_id = v_child.id and r.source_material_id = v_material.id
  ) or exists (
    select 1 from public.generation_jobs j
    where j.child_id = v_child.id
      and j.source_material_id is not null
      and j.status in ('pending', 'claimed', 'completed')
  ) then
    return jsonb_build_object('auto_requested', false, 'reason', 'ALREADY_REQUESTED', 'source_material_id', v_material.id);
  end if;

  v_months := greatest(0,
    (extract(year from age(now(), v_child.created_at))::integer * 12) +
    extract(month from age(now(), v_child.created_at))::integer
  );
  v_start := v_child.created_at + make_interval(months => v_months);
  v_end := v_child.created_at + make_interval(months => v_months + 1);

  while now() >= v_end loop
    v_months := v_months + 1;
    v_start := v_child.created_at + make_interval(months => v_months);
    v_end := v_child.created_at + make_interval(months => v_months + 1);
  end loop;

  while now() < v_start and v_months > 0 loop
    v_months := v_months - 1;
    v_start := v_child.created_at + make_interval(months => v_months);
    v_end := v_child.created_at + make_interval(months => v_months + 1);
  end loop;

  select count(distinct m.material_week) into v_used
  from public.materials m
  where m.child_id = v_child.id
    and m.created_at >= v_start and m.created_at < v_end
    and m.revision = 1
    and not exists (
      select 1 from private_generation.material_replacement_jobs rep
      where rep.completed_material_id = m.id
    );

  select v_used + count(distinct r.source_material_id) into v_used
  from public.material_generation_requests r
  join public.generation_jobs j on j.id = r.generation_job_id
  where r.child_id = v_child.id
    and r.created_at >= v_start and r.created_at < v_end
    and j.material_id is null
    and j.status not in ('canceled', 'failed')
    and not (j.idempotency_key like 'quality-replacement:%');

  if v_used >= 4 then
    return jsonb_build_object('auto_requested', false, 'reason', 'MONTHLY_LIMIT', 'used', v_used, 'limit', 4);
  end if;

  perform private_generation.cancel_unsubmitted_test_cadence_siblings(v_child.id, v_material.id);

  insert into public.material_generation_requests(child_id, source_material_id, service_period_start, service_period_end)
  values (v_child.id, v_material.id, v_start, v_end);

  insert into public.generation_jobs(
    child_id, material_week, rule_version, idempotency_key, status, scheduled_for,
    source_material_id, release_at, feedback_cutoff_at, generation_due_at
  )
  values (
    v_child.id,
    private_generation.next_followup_material_week(v_child.id, v_child.id::text || ':' || v_material.id::text || ':feedback-next'),
    v_material.rule_version,
    v_child.id::text || ':' || v_material.id::text || ':feedback-next',
    'pending',
    now(),
    v_material.id,
    now() + interval '24 hours',
    now(),
    now()
  )
  returning id into v_job_id;

  update public.material_generation_requests
  set generation_job_id = v_job_id
  where child_id = v_child.id and source_material_id = v_material.id;

  update public.children
  set next_generation_at = now()
  where id = v_child.id;

  return jsonb_build_object(
    'auto_requested', true,
    'source_material_id', v_material.id,
    'job_id', v_job_id
  );
end;
$$;
revoke all on function private_generation.auto_request_week2_for_child(uuid) from public, anon, authenticated;

create or replace function public.service_auto_request_week2_on_paid_activation(p_child_id uuid)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private_generation.auto_request_week2_for_child(p_child_id);
$$;
revoke all on function public.service_auto_request_week2_on_paid_activation(uuid) from public, anon, authenticated;
grant execute on function public.service_auto_request_week2_on_paid_activation(uuid) to service_role;

create or replace function public.auto_request_week2_after_subscription(p_child_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1
  from public.children c
  where c.id = p_child_id
    and c.parent_id = (select auth.uid())
    and c.is_active;

  if not found then
    raise exception 'CHILD_NOT_FOUND_OR_FORBIDDEN';
  end if;

  return private_generation.auto_request_week2_for_child(p_child_id);
end;
$$;
revoke all on function public.auto_request_week2_after_subscription(uuid) from public, anon, authenticated;
grant execute on function public.auto_request_week2_after_subscription(uuid) to authenticated;
