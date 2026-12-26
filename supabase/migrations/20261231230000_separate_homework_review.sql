-- Wave 2 Goal P1-2: Decouple next-day homework review from main lesson submission

-- 1. Exclude homework questions from main-lesson p_require_all_answered check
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

  select coalesce(array_agg(distinct q_id), '{}'::text[])
  into v_homework_ids
  from (
    select coalesce(nullif(trim(q->>'id'), ''), nullif(trim(q->>'questionId'), '')) as q_id
    from jsonb_array_elements(coalesce(
      v_material.canonical_source #> '{studentLesson,homework,questions}',
      v_material.canonical_source #> '{homework,tasks}',
      '[]'::jsonb
    )) q
  ) hw
  where q_id is not null;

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
    v_options := v_question.options;
    v_response := v_question.response;
    if p_require_all_answered
       and not v_question.complete
       and not (v_id = any(v_homework_ids))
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

-- 2. Independent next-day homework submissions table
create table if not exists public.student_homework_submissions (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null unique references public.materials(id) on delete cascade,
  child_id uuid not null references public.children(id) on delete cascade,
  answers jsonb not null default '{}'::jsonb,
  results jsonb not null default '[]'::jsonb,
  submitted_via text not null default 'study_desk' check (submitted_via in ('parent', 'study_desk')),
  submitted_at timestamptz not null default now()
);

alter table public.student_homework_submissions enable row level security;

drop policy if exists "Parents read own child homework submissions" on public.student_homework_submissions;
create policy "Parents read own child homework submissions"
  on public.student_homework_submissions
  for select
  to authenticated
  using (
    exists (
      select 1 from public.children c
      where c.id = student_homework_submissions.child_id
        and c.parent_id = auth.uid()
    )
  );

revoke all on public.student_homework_submissions from public, anon, authenticated;
grant select on public.student_homework_submissions to authenticated;

-- 3. Private helpers for homework submission
create or replace function private_study.get_student_homework_submission_for_child(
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
  v_row public.student_homework_submissions%rowtype;
begin
  select s.* into v_row
  from public.student_homework_submissions s
  where s.material_id = p_material_id
    and s.child_id = p_child_id;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'submitted_at', v_row.submitted_at,
    'answers', v_row.answers,
    'results', v_row.results,
    'submitted_via', v_row.submitted_via
  );
end;
$$;
revoke all on function private_study.get_student_homework_submission_for_child(uuid, uuid) from public, anon, authenticated;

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
  v_main_submitted_at timestamptz;
  v_is_internal_test boolean := false;
begin
  v_via := case when p_submitted_via = 'parent' then 'parent' else 'study_desk' end;

  select m.*, c.is_internal_test into v_material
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
    insert into public.material_learning_events (child_id, material_id, event_name, actor_role, stage_id)
    values (p_child_id, p_material_id, 'stage_completed', case when v_via = 'study_desk' then 'child' else 'parent' end, 'stage-3');

    select submitted_at into v_main_submitted_at
    from public.student_material_submissions
    where material_id = p_material_id and child_id = p_child_id;

    if v_main_submitted_at is not null
       and (now() at time zone 'Asia/Taipei')::date > (v_main_submitted_at at time zone 'Asia/Taipei')::date then
      insert into public.material_learning_events (child_id, material_id, event_name, actor_role, stage_id)
      values (p_child_id, p_material_id, 'next_day_returned', case when v_via = 'study_desk' then 'child' else 'parent' end, 'stage-3');
    end if;
  end if;

  return private_study.get_student_homework_submission_for_child(p_child_id, p_material_id);
end;
$$;
revoke all on function private_study.submit_homework_for_child(uuid, uuid, jsonb, text) from public, anon, authenticated;

-- 4. Public & service_role RPC wrappers
create or replace function public.study_desk_get_homework_submission(
  p_child_id uuid,
  p_material_id uuid
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private_study.get_student_homework_submission_for_child(p_child_id, p_material_id);
$$;
revoke all on function public.study_desk_get_homework_submission(uuid, uuid) from public, anon, authenticated;
grant execute on function public.study_desk_get_homework_submission(uuid, uuid) to service_role;

create or replace function public.study_desk_submit_homework(
  p_child_id uuid,
  p_material_id uuid,
  p_answers jsonb default '{}'::jsonb
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private_study.submit_homework_for_child(p_child_id, p_material_id, p_answers, 'study_desk');
$$;
revoke all on function public.study_desk_submit_homework(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.study_desk_submit_homework(uuid, uuid, jsonb) to service_role;

create or replace function public.get_student_homework_submission(p_material_id uuid)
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
    and c.parent_id = auth.uid();

  if not found then
    return null;
  end if;

  return private_study.get_student_homework_submission_for_child(v_child_id, p_material_id);
end;
$$;
revoke all on function public.get_student_homework_submission(uuid) from public, anon, authenticated;
grant execute on function public.get_student_homework_submission(uuid) to authenticated;

create or replace function public.submit_student_homework(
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
    and c.parent_id = auth.uid();

  if not found then
    raise exception 'MATERIAL_NOT_FOUND_OR_FORBIDDEN';
  end if;

  return private_study.submit_homework_for_child(v_child_id, p_material_id, p_answers, 'parent');
end;
$$;
revoke all on function public.submit_student_homework(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.submit_student_homework(uuid, jsonb) to authenticated;
