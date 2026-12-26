-- Wave 3 ("Hook Party"): idempotent learning nudge log, parent opt-out,
-- Week 2 blueprint telemetry events, homework new_submission flag, and due nudge RPCs.

-- 1. Idempotent nudge log
create table if not exists public.learning_nudge_log (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children (id) on delete cascade,
  material_id uuid not null references public.materials (id) on delete cascade,
  nudge_type text not null check (nudge_type in (
    'day1_child_homework',
    'day1_parent_hw_completed',
    'day3_parent_unlock',
    'day7_parent_unlock'
  )),
  channel text not null default 'line' check (channel in ('line', 'email')),
  status text not null default 'sent' check (status in ('sent', 'skipped', 'failed')),
  sent_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  unique (material_id, nudge_type)
);

create index if not exists learning_nudge_log_child_idx
  on public.learning_nudge_log (child_id, sent_at desc);

alter table public.learning_nudge_log enable row level security;
revoke all on public.learning_nudge_log from public, anon, authenticated;
grant all on public.learning_nudge_log to service_role;

-- 2. Parent LINE nudge opt-out flag
alter table public.parent_line_bindings
  add column if not exists nudge_opt_out boolean not null default false;

-- 3. Expand material_learning_events for Week 2 blueprint hook telemetry
alter table public.material_learning_events
  drop constraint if exists material_learning_events_event_name_check;

alter table public.material_learning_events
  add constraint material_learning_events_event_name_check
  check (event_name in (
    'material_opened',
    'answer_started',
    'save_failed',
    'material_submitted',
    'feedback_saved',
    'next_requested',
    'student_downloaded',
    'parent_downloaded',
    'desk_link_shared',
    'desk_opened',
    'first_question_answered',
    'stage_completed',
    'next_day_returned',
    'week2_blueprint_viewed',
    'week2_unlock_clicked'
  ));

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
begin
  if v_role not in ('parent', 'child_desk', 'child_share') then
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
    'next_day_returned',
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
  on conflict (material_id, event_name, stage_id) do nothing;
end;
$$;

revoke all on function private_study.record_material_learning_event_for_child(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function private_study.record_material_learning_event_for_child(uuid, uuid, text, text, text) to service_role;

-- 4. Fix submit_homework_for_child event logging & return new_submission flag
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
  v_main_submitted_at timestamptz;
  v_is_internal_test boolean := false;
begin
  v_via := case when p_submitted_via = 'parent' then 'parent' else 'study_desk' end;
  v_actor_role := case when v_via = 'study_desk' then 'child_desk' else 'parent' end;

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

  v_merged_answers := coalesce(v_draft.answers, '{}'::jsonb) || coalesce(p_answers, '{}'::jsonb);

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
    values (p_material_id, 'stage_completed', 'server', v_actor_role, 'stage-3')
    on conflict (material_id, event_name, stage_id) do nothing;

    select submitted_at into v_main_submitted_at
    from public.student_material_submissions
    where material_id = p_material_id and child_id = p_child_id;

    if v_main_submitted_at is not null
       and (now() at time zone 'Asia/Taipei')::date > (v_main_submitted_at at time zone 'Asia/Taipei')::date then
      insert into public.material_learning_events (material_id, event_name, origin, actor_role, stage_id)
      values (p_material_id, 'next_day_returned', 'server', v_actor_role, 'stage-3')
      on conflict (material_id, event_name, stage_id) do nothing;
    end if;
  end if;

  return private_study.get_student_homework_submission_for_child(p_child_id, p_material_id)
    || '{"new_submission":true}'::jsonb;
end;
$$;
revoke all on function private_study.submit_homework_for_child(uuid, uuid, jsonb, text) from public, anon, authenticated;

-- 5. Single-source-of-truth service_role wrapper for paid follow-up entitlement
create or replace function public.service_has_followup_entitlement(p_child_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private_generation.has_followup_entitlement(p_child_id);
$$;
revoke all on function public.service_has_followup_entitlement(uuid) from public, anon, authenticated;
grant execute on function public.service_has_followup_entitlement(uuid) to service_role;

-- 6. Scheduled worker RPC: list due learning & conversion nudges
create or replace function public.worker_list_due_learning_nudges(
  p_limit integer default 25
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
        where hw.material_id = m.id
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
  ),
  day3_parent as (
    select
      'day3_parent_unlock'::text as nudge_type,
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
      and not exists (
        select 1 from public.learning_nudge_log l
        where l.material_id = p.material_id and l.nudge_type = 'day3_parent_unlock'
      )
  ),
  day7_parent as (
    select
      'day7_parent_unlock'::text as nudge_type,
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
    where p.submitted_at <= now() - interval '7 days'
      and p.submitted_at >= now() - interval '21 days'
      and not exists (
        select 1 from public.learning_nudge_log l
        where l.material_id = p.material_id and l.nudge_type = 'day7_parent_unlock'
      )
  ),
  combined as (
    select * from day1_child
    union all
    select * from day3_parent
    union all
    select * from day7_parent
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

revoke all on function public.worker_list_due_learning_nudges(integer) from public, anon, authenticated;
grant execute on function public.worker_list_due_learning_nudges(integer) to service_role;

-- 7. Record sent/skipped/failed nudge idempotently
create or replace function public.worker_record_learning_nudge(
  p_child_id uuid,
  p_material_id uuid,
  p_nudge_type text,
  p_status text default 'sent',
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_nudge_type not in (
    'day1_child_homework',
    'day1_parent_hw_completed',
    'day3_parent_unlock',
    'day7_parent_unlock'
  ) then
    raise exception 'INVALID_NUDGE_TYPE';
  end if;

  if p_status not in ('sent', 'skipped', 'failed') then
    raise exception 'INVALID_NUDGE_STATUS';
  end if;

  insert into public.learning_nudge_log (child_id, material_id, nudge_type, status, metadata)
  values (p_child_id, p_material_id, p_nudge_type, p_status, coalesce(p_metadata, '{}'::jsonb))
  on conflict (material_id, nudge_type) do nothing;
end;
$$;

revoke all on function public.worker_record_learning_nudge(uuid, uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.worker_record_learning_nudge(uuid, uuid, text, text, jsonb) to service_role;
