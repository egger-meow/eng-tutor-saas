-- Child Study Desk (optional per-child revocable link, shared private_study core RPCs,
-- all-answered submission enforcement, and low-effort flag tracking).

-- ============================================================================
-- 1. Schema additions
-- ============================================================================

alter table public.children
  add column if not exists study_desk_reveal_results boolean not null default true;

alter table public.student_material_submissions
  add column if not exists flagged_question_ids text[] not null default '{}';

alter table public.student_material_submissions
  add column if not exists submitted_via text not null default 'parent'
  check (submitted_via in ('parent', 'study_desk'));

create table if not exists public.child_study_desk_tokens (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children (id) on delete cascade,
  parent_id uuid not null references public.profiles (id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

create unique index if not exists child_study_desk_tokens_active_child_idx
  on public.child_study_desk_tokens (child_id)
  where revoked_at is null;

create index if not exists child_study_desk_tokens_parent_idx
  on public.child_study_desk_tokens (parent_id);

alter table public.child_study_desk_tokens enable row level security;
revoke all on public.child_study_desk_tokens from public, anon, authenticated;
grant all on public.child_study_desk_tokens to service_role;

-- Auto-revoke active study desk token when a child is archived (is_active -> false)
create or replace function private_generation.revoke_study_desk_on_child_archive()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.is_active is true and new.is_active is false then
    update public.child_study_desk_tokens
      set revoked_at = coalesce(revoked_at, now())
    where child_id = new.id
      and revoked_at is null;
  end if;
  return new;
end;
$$;

revoke all on function private_generation.revoke_study_desk_on_child_archive() from public, anon, authenticated;

drop trigger if exists trg_revoke_study_desk_on_child_archive on public.children;
create trigger trg_revoke_study_desk_on_child_archive
  after update of is_active on public.children
  for each row
  execute function private_generation.revoke_study_desk_on_child_archive();

-- ============================================================================
-- 2. Private Study schema & child-scoped core RPCs
-- ============================================================================

create schema if not exists private_study;
revoke all on schema private_study from public, anon, authenticated;
grant usage on schema private_study to service_role;

create or replace function private_study.resolve_study_desk_token(p_token_hash text)
returns table (
  token_id uuid,
  child_id uuid,
  parent_id uuid,
  display_name text,
  grade smallint,
  study_desk_reveal_results boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token public.child_study_desk_tokens%rowtype;
  v_child public.children%rowtype;
begin
  if p_token_hash is null or char_length(trim(p_token_hash)) < 16 then
    return;
  end if;

  select t.* into v_token
  from public.child_study_desk_tokens t
  where t.token_hash = p_token_hash
    and t.revoked_at is null
  limit 1;

  if not found then
    return;
  end if;

  select c.* into v_child
  from public.children c
  where c.id = v_token.child_id
    and c.parent_id = v_token.parent_id
    and c.is_active = true
  limit 1;

  if not found then
    return;
  end if;

  update public.child_study_desk_tokens
    set last_used_at = now()
  where id = v_token.id;

  return query select
    v_token.id,
    v_child.id,
    v_child.parent_id,
    v_child.display_name,
    v_child.grade,
    v_child.study_desk_reveal_results;
end;
$$;

revoke all on function private_study.resolve_study_desk_token(text) from public, anon, authenticated;
grant execute on function private_study.resolve_study_desk_token(text) to service_role;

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
  flagged_count integer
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
  ),
  question_lists as (
    select
      r.m_id,
      coalesce((
        select jsonb_agg(q.value)
        from (
          select q1.value from jsonb_array_elements(coalesce(r.c_source->'studentLesson'->'practice', '[]'::jsonb)) stage,
            lateral jsonb_array_elements(coalesce(stage.value->'questions', '[]'::jsonb)) q1
          union all
          select q2.value from jsonb_array_elements(coalesce(r.c_source->'studentLesson'->'homework'->'questions', '[]'::jsonb)) q2
          union all
          select q3.value from jsonb_array_elements(coalesce(r.c_source->'exercises', '[]'::jsonb)) stage,
            lateral jsonb_array_elements(coalesce(stage.value->'questions', '[]'::jsonb)) q3
          union all
          select q4.value from jsonb_array_elements(coalesce(r.c_source->'homework'->'tasks', '[]'::jsonb)) q4
        ) q
      ), '[]'::jsonb) as questions
    from released r
  )
  select
    r.m_id,
    r.wk_num,
    r.m_title,
    r.m_week,
    r.m_created_at,
    r.m_release_at,
    r.m_has_pdf,
    coalesce((
      select count(*)::integer
      from jsonb_array_elements(ql.questions) q
      where (
        case
          when jsonb_typeof(q.value->'options') = 'array' and jsonb_array_length(q.value->'options') > 0 then
            nullif(trim(coalesce(d.answers->>coalesce(q.value->>'id', q.value->>'questionId'), '')), '') is not null
          when q.value ? 'responseLayout' and exists (select 1 from jsonb_path_query(q.value->'responseLayout', '$.**.responseUnitId')) then
            exists (
              select 1 from jsonb_path_query(q.value->'responseLayout', '$.**.responseUnitId') u
              where nullif(trim(coalesce(d.answers->>(u #>> '{}'), '')), '') is not null
            )
          else
            nullif(trim(coalesce(d.answers->>coalesce(q.value->>'id', q.value->>'questionId'), '')), '') is not null
        end
      )
    ), 0) as draft_answered_count,
    jsonb_array_length(ql.questions)::integer as total_question_count,
    d.updated_at as draft_updated_at,
    s.submitted_at,
    s.submitted_via,
    coalesce(array_length(s.flagged_question_ids, 1), 0)::integer as flagged_count
  from released r
  join question_lists ql on ql.m_id = r.m_id
  left join public.student_material_drafts d on d.material_id = r.m_id and d.child_id = p_child_id
  left join public.student_material_submissions s on s.material_id = r.m_id and s.child_id = p_child_id
  order by r.wk_num desc, r.m_created_at desc;
end;
$$;

revoke all on function private_study.list_study_desk_materials(uuid) from public, anon, authenticated;
grant execute on function private_study.list_study_desk_materials(uuid) to service_role;

create or replace function private_study.get_student_material_projection_for_child(
  p_child_id uuid,
  p_material_id uuid
)
returns table (
  material_id uuid,
  child_id uuid,
  child_name text,
  material_week date,
  week_number integer,
  revision integer,
  title text,
  student_lesson jsonb,
  student_pdf_path text,
  release_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_material record;
  v_lesson jsonb;
  v_week_num integer;
  v_title text;
begin
  select
    material.id as m_id,
    material.child_id as c_id,
    child.display_name as c_name,
    material.material_week as m_week,
    material.revision as m_rev,
    material.student_pdf_path as pdf_path,
    material.canonical_source as c_source,
    material.generation_summary as gen_summary,
    job.release_at as rel_at
  into v_material
  from public.materials as material
  join public.children as child on child.id = material.child_id and child.id = p_child_id
  join public.generation_jobs as job on job.material_id = material.id and job.child_id = child.id
  where material.id = p_material_id
    and job.status = 'completed'
    and job.completed_at is not null
    and job.release_at <= now();

  if not found then
    return;
  end if;

  v_week_num := coalesce(
    (v_material.c_source->'metadata'->>'weekNumber')::integer,
    (v_material.gen_summary->>'weekNumber')::integer,
    1
  );

  v_title := coalesce(
    v_material.c_source->'metadata'->>'title',
    v_material.gen_summary->>'title',
    '本週英文教材'
  );

  if v_material.c_source ? 'studentLesson' then
    v_lesson := v_material.c_source->'studentLesson';
  else
    v_lesson := jsonb_build_object(
      'opening', jsonb_build_object(
        'goalsZh', coalesce(v_material.c_source->'objectives', '[]'::jsonb),
        'howToUseZh', '先閱讀文章與單字，再完成練習與作業。',
        'activity', jsonb_build_object('type', 'direct-reading')
      ),
      'vocabulary', coalesce(v_material.c_source->'vocabulary', '[]'::jsonb),
      'reading', coalesce(v_material.c_source->'reading', '{}'::jsonb),
      'instruction', case
        when v_material.c_source ? 'grammar' then jsonb_build_array(
          jsonb_build_object(
            'id', 'legacy-grammar',
            'titleZh', coalesce(v_material.c_source->'grammar'->>'topic', '文法焦點'),
            'blocks', jsonb_build_array(
              jsonb_build_object('type', 'prose', 'textZh', coalesce(v_material.c_source->'grammar'->>'explanation', ''))
            )
          )
        )
        else '[]'::jsonb
      end,
      'practice', case
        when v_material.c_source ? 'exercises' then (
          select jsonb_agg(
            jsonb_build_object(
              'id', 'exercise-' || (ord - 1)::text,
              'stage', 'guided',
              'titleZh', coalesce(ex->>'title', '練習'),
              'instructionsZh', coalesce(ex->>'instructions', ''),
              'hintZh', null,
              'questions', coalesce(ex->'questions', '[]'::jsonb)
            )
          )
          from jsonb_array_elements(v_material.c_source->'exercises') with ordinality as t(ex, ord)
        )
        else '[]'::jsonb
      end,
      'selfCheckZh', '[]'::jsonb,
      'homework', case
        when v_material.c_source ? 'homework' then jsonb_build_object(
          'purposeZh', coalesce(v_material.c_source->'homework'->>'instructions', '延遲提取作業'),
          'estimatedMinutes', 20,
          'questions', coalesce(v_material.c_source->'homework'->'tasks', '[]'::jsonb)
        )
        else jsonb_build_object('purposeZh', '延遲提取作業', 'estimatedMinutes', 0, 'questions', '[]'::jsonb)
      end
    );
  end if;

  v_lesson := private_generation.student_lesson_without_answers(v_lesson);

  return query select
    v_material.m_id,
    v_material.c_id,
    v_material.c_name,
    v_material.m_week,
    v_week_num,
    v_material.m_rev,
    v_title,
    v_lesson,
    v_material.pdf_path,
    v_material.rel_at;
end;
$$;

revoke all on function private_study.get_student_material_projection_for_child(uuid, uuid) from public, anon, authenticated;
grant execute on function private_study.get_student_material_projection_for_child(uuid, uuid) to service_role;

create or replace function private_study.get_material_draft_for_child(
  p_child_id uuid,
  p_material_id uuid
)
returns table (
  answers jsonb,
  self_check jsonb,
  version integer,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select draft.answers, draft.self_check, draft.version, draft.updated_at
  from public.student_material_drafts as draft
  join public.materials as material on material.id = draft.material_id
  join public.children as child on child.id = material.child_id and child.id = p_child_id
  join public.generation_jobs as job on job.material_id = material.id and job.child_id = child.id
  where draft.material_id = p_material_id
    and job.status = 'completed'
    and job.completed_at is not null
    and job.release_at <= now();
$$;

revoke all on function private_study.get_material_draft_for_child(uuid, uuid) from public, anon, authenticated;
grant execute on function private_study.get_material_draft_for_child(uuid, uuid) to service_role;

create or replace function private_study.save_material_draft_for_child(
  p_child_id uuid,
  p_material_id uuid,
  p_answers jsonb,
  p_self_check jsonb default '[]'::jsonb,
  p_client_version integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_child_id uuid;
  v_is_internal_test boolean;
  v_current public.student_material_drafts%rowtype;
  v_saved public.student_material_drafts%rowtype;
begin
  if p_client_version is null or p_client_version < 0
    or jsonb_typeof(p_answers) is distinct from 'object'
    or jsonb_typeof(p_self_check) is distinct from 'array' then
    raise exception 'INVALID_DRAFT_INPUT';
  end if;

  select material.child_id, child.is_internal_test into v_child_id, v_is_internal_test
  from public.materials material
  join public.children child on child.id = material.child_id and child.id = p_child_id
  join public.generation_jobs job on job.material_id = material.id and job.child_id = child.id
  where material.id = p_material_id
    and job.status = 'completed'
    and job.completed_at is not null
    and job.release_at <= now()
  for update of material;

  if v_child_id is null then
    raise exception 'MATERIAL_NOT_FOUND_OR_FORBIDDEN';
  end if;

  select * into v_current from public.student_material_drafts
  where material_id = p_material_id and child_id = v_child_id;

  if p_client_version is distinct from coalesce(v_current.version, 0) then
    return jsonb_build_object(
      'success', false,
      'conflict', true,
      'version', coalesce(v_current.version, 0),
      'answers', coalesce(v_current.answers, '{}'::jsonb),
      'self_check', coalesce(v_current.self_check, '[]'::jsonb)
    );
  end if;

  insert into public.student_material_drafts
    (material_id, child_id, answers, self_check, version, updated_at)
  values (p_material_id, v_child_id, p_answers, p_self_check,
    p_client_version + 1, clock_timestamp())
  on conflict (material_id, child_id) do update set
    answers = excluded.answers,
    self_check = excluded.self_check,
    version = excluded.version,
    updated_at = excluded.updated_at
  returning * into v_saved;

  if (v_current.answers is distinct from p_answers) and not coalesce(v_is_internal_test, false) then
    insert into public.material_learning_day_signals
      (material_id, signal_date, signal_name)
    values
      (p_material_id, (now() at time zone 'utc')::date, 'answer_changed')
    on conflict do nothing;
  end if;

  return jsonb_build_object(
    'success', true,
    'conflict', false,
    'version', v_saved.version,
    'updated_at', v_saved.updated_at
  );
end;
$$;

revoke all on function private_study.save_material_draft_for_child(uuid, uuid, jsonb, jsonb, integer) from public, anon, authenticated;
grant execute on function private_study.save_material_draft_for_child(uuid, uuid, jsonb, jsonb, integer) to service_role;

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
  v_next_status text;
begin
  select s.* into v_submission
  from public.student_material_submissions s
  where s.material_id = p_material_id
    and s.child_id = p_child_id;

  if not found then
    return null;
  end if;

  select j.status into v_next_status
  from public.material_generation_requests r
  left join public.generation_jobs j on j.id = r.generation_job_id and j.child_id = r.child_id
  where r.child_id = v_submission.child_id
    and r.source_material_id = p_material_id;

  return jsonb_build_object(
    'submitted_at', v_submission.submitted_at,
    'answers', v_submission.answers,
    'self_check', v_submission.self_check,
    'results', v_submission.results,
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

revoke all on function private_study.get_student_material_submission_for_child(uuid, uuid) from public, anon, authenticated;
grant execute on function private_study.get_student_material_submission_for_child(uuid, uuid) to service_role;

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
  v_question jsonb;
  v_key jsonb;
  v_id text;
  v_response text;
  v_expected text;
  v_expected_letter text;
  v_response_letter text;
  v_options jsonb;
  v_result text;
  v_results jsonb := '[]'::jsonb;
  v_seen text[] := '{}';
  v_missing_ids text[] := '{}';
  v_has_layout_units boolean;
  v_all_units_filled boolean;
  v_via text;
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
    select q.value from jsonb_array_elements(coalesce(v_material.canonical_source->'studentLesson'->'practice', '[]'::jsonb)) stage,
      lateral jsonb_array_elements(coalesce(stage.value->'questions', '[]'::jsonb)) q
    union all
    select q.value from jsonb_array_elements(coalesce(v_material.canonical_source->'studentLesson'->'homework'->'questions', '[]'::jsonb)) q
    union all
    select q.value from jsonb_array_elements(coalesce(v_material.canonical_source->'exercises', '[]'::jsonb)) stage,
      lateral jsonb_array_elements(coalesce(stage.value->'questions', '[]'::jsonb)) q
    union all
    select q.value from jsonb_array_elements(coalesce(v_material.canonical_source->'homework'->'tasks', '[]'::jsonb)) q
  loop
    v_id := coalesce(v_question->>'id', v_question->>'questionId');
    if v_id is null or v_id = any(v_seen) then
      continue;
    end if;
    v_seen := array_append(v_seen, v_id);

    v_options := v_question->'options';
    v_response := nullif(trim(coalesce(v_draft.answers->>v_id, '')), '');
    v_has_layout_units := false;
    v_all_units_filled := true;

    if (jsonb_typeof(v_options) is distinct from 'array' or jsonb_array_length(v_options) = 0)
      and v_question ? 'responseLayout' then
      for v_key in select jsonb_path_query(v_question->'responseLayout', '$.**.responseUnitId') loop
        v_has_layout_units := true;
        if nullif(trim(coalesce(v_draft.answers->>(v_key #>> '{}'), '')), '') is null then
          v_all_units_filled := false;
        elsif v_response is null then
          v_response := '[structured response]';
        end if;
      end loop;
    end if;

    if p_require_all_answered then
      if v_has_layout_units then
        if not v_all_units_filled then
          v_missing_ids := array_append(v_missing_ids, v_id);
        end if;
      elsif v_response is null then
        v_missing_ids := array_append(v_missing_ids, v_id);
      end if;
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

  return private_study.get_student_material_submission_for_child(p_child_id, p_material_id);
end;
$$;

revoke all on function private_study.submit_student_material_for_child(uuid, uuid, integer, boolean, text[], text) from public, anon, authenticated;
grant execute on function private_study.submit_student_material_for_child(uuid, uuid, integer, boolean, text[], text) to service_role;

create or replace function private_study.get_material_learning_navigation_for_child(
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
  v_nav public.material_learning_navigation%rowtype;
begin
  if not exists (
    select 1 from public.materials m
    join public.children c on c.id = m.child_id and c.id = p_child_id
    join public.generation_jobs j on j.material_id = m.id and j.child_id = c.id
    where m.id = p_material_id
      and j.status = 'completed'
      and j.completed_at is not null
      and j.release_at <= now()
  ) then
    return null;
  end if;

  select * into v_nav
  from public.material_learning_navigation
  where material_id = p_material_id;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'chapter_id', v_nav.chapter_id,
    'question_id', v_nav.question_id,
    'version', v_nav.version,
    'updated_at', v_nav.updated_at
  );
end;
$$;

revoke all on function private_study.get_material_learning_navigation_for_child(uuid, uuid) from public, anon, authenticated;
grant execute on function private_study.get_material_learning_navigation_for_child(uuid, uuid) to service_role;

create or replace function private_study.save_material_learning_navigation_for_child(
  p_child_id uuid,
  p_material_id uuid,
  p_chapter_id text,
  p_question_id text default null,
  p_client_version bigint default 0
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_child_id uuid;
  v_current public.material_learning_navigation%rowtype;
  v_saved public.material_learning_navigation%rowtype;
begin
  if p_chapter_id not in ('opening', 'vocabulary', 'reading', 'instruction', 'practice', 'selfcheck', 'homework') then
    raise exception 'INVALID_CHAPTER_ID';
  end if;
  if p_question_id is not null and char_length(p_question_id) > 128 then
    raise exception 'INVALID_QUESTION_ID';
  end if;
  if p_client_version is null or p_client_version < 0 then
    raise exception 'INVALID_VERSION';
  end if;

  select m.child_id into v_child_id
  from public.materials m
  join public.children c on c.id = m.child_id and c.id = p_child_id
  join public.generation_jobs j on j.material_id = m.id and j.child_id = c.id
  where m.id = p_material_id
    and j.status = 'completed'
    and j.completed_at is not null
    and j.release_at <= now()
  for update of m;

  if v_child_id is null then
    raise exception 'MATERIAL_NOT_FOUND_OR_FORBIDDEN';
  end if;

  select * into v_current
  from public.material_learning_navigation
  where material_id = p_material_id;

  if p_client_version is distinct from coalesce(v_current.version, 0) then
    return jsonb_build_object(
      'success', false,
      'conflict', true,
      'version', coalesce(v_current.version, 0),
      'chapter_id', v_current.chapter_id,
      'question_id', v_current.question_id
    );
  end if;

  insert into public.material_learning_navigation
    (material_id, child_id, chapter_id, question_id, version, updated_at)
  values
    (p_material_id, v_child_id, p_chapter_id, p_question_id, p_client_version + 1, clock_timestamp())
  on conflict (material_id) do update set
    chapter_id = excluded.chapter_id,
    question_id = excluded.question_id,
    version = excluded.version,
    updated_at = excluded.updated_at
  returning * into v_saved;

  return jsonb_build_object(
    'success', true,
    'conflict', false,
    'version', v_saved.version,
    'chapter_id', v_saved.chapter_id,
    'question_id', v_saved.question_id,
    'updated_at', v_saved.updated_at
  );
end;
$$;

revoke all on function private_study.save_material_learning_navigation_for_child(uuid, uuid, text, text, bigint) from public, anon, authenticated;
grant execute on function private_study.save_material_learning_navigation_for_child(uuid, uuid, text, text, bigint) to service_role;

create or replace function private_study.record_material_learning_event_for_child(
  p_child_id uuid,
  p_material_id uuid,
  p_event_name text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_event_name is null or p_event_name not in (
    'material_opened', 'answer_started', 'save_failed', 'student_downloaded', 'parent_downloaded'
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

  insert into public.material_learning_events (material_id, event_name, origin)
  values (p_material_id, p_event_name, 'browser')
  on conflict do nothing;
end;
$$;

revoke all on function private_study.record_material_learning_event_for_child(uuid, uuid, text) from public, anon, authenticated;
grant execute on function private_study.record_material_learning_event_for_child(uuid, uuid, text) to service_role;

-- ============================================================================
-- 3. Refactor public.* parent RPCs to verify ownership & delegate
-- ============================================================================

create or replace function public.get_student_material_projection(p_material_id uuid)
returns table (
  material_id uuid,
  child_id uuid,
  child_name text,
  material_week date,
  week_number integer,
  revision integer,
  title text,
  student_lesson jsonb,
  student_pdf_path text,
  release_at timestamptz
)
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
  join public.children c on c.id = m.child_id and c.parent_id = (select auth.uid())
  where m.id = p_material_id;

  if v_child_id is null then
    return;
  end if;

  return query select * from private_study.get_student_material_projection_for_child(v_child_id, p_material_id);
end;
$$;

revoke all on function public.get_student_material_projection(uuid) from public, anon;
grant execute on function public.get_student_material_projection(uuid) to authenticated;

create or replace function public.get_material_draft(p_material_id uuid)
returns table (
  answers jsonb,
  self_check jsonb,
  version integer,
  updated_at timestamptz
)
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
  join public.children c on c.id = m.child_id and c.parent_id = (select auth.uid())
  where m.id = p_material_id;

  if v_child_id is null then
    return;
  end if;

  return query select * from private_study.get_material_draft_for_child(v_child_id, p_material_id);
end;
$$;

revoke all on function public.get_material_draft(uuid) from public, anon;
grant execute on function public.get_material_draft(uuid) to authenticated;

create or replace function public.save_material_draft(
  p_material_id uuid,
  p_answers jsonb,
  p_self_check jsonb default '[]'::jsonb,
  p_client_version integer default null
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
  join public.children c on c.id = m.child_id and c.parent_id = (select auth.uid())
  where m.id = p_material_id;

  if v_child_id is null then
    raise exception 'MATERIAL_NOT_FOUND_OR_FORBIDDEN';
  end if;

  return private_study.save_material_draft_for_child(
    v_child_id, p_material_id, p_answers, p_self_check, p_client_version
  );
end;
$$;

revoke all on function public.save_material_draft(uuid, jsonb, jsonb, integer) from public, anon;
grant execute on function public.save_material_draft(uuid, jsonb, jsonb, integer) to authenticated;

create or replace function public.get_student_material_submission(p_material_id uuid)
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
  join public.children c on c.id = m.child_id and c.parent_id = (select auth.uid())
  where m.id = p_material_id;

  if v_child_id is null then
    return null;
  end if;

  return private_study.get_student_material_submission_for_child(v_child_id, p_material_id);
end;
$$;

revoke all on function public.get_student_material_submission(uuid) from public, anon;
grant execute on function public.get_student_material_submission(uuid) to authenticated;

drop function if exists public.submit_student_material(uuid, integer);
create or replace function public.submit_student_material(
  p_material_id uuid,
  p_client_version integer,
  p_require_all_answered boolean default false,
  p_flagged_question_ids text[] default '{}'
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
  join public.children c on c.id = m.child_id and c.parent_id = (select auth.uid())
  where m.id = p_material_id;

  if v_child_id is null then
    raise exception 'MATERIAL_NOT_FOUND_OR_FORBIDDEN';
  end if;

  return private_study.submit_student_material_for_child(
    v_child_id,
    p_material_id,
    p_client_version,
    coalesce(p_require_all_answered, false),
    coalesce(p_flagged_question_ids, '{}'::text[]),
    'parent'
  );
end;
$$;

revoke all on function public.submit_student_material(uuid, integer, boolean, text[]) from public, anon;
grant execute on function public.submit_student_material(uuid, integer, boolean, text[]) to authenticated;

create or replace function public.get_material_learning_navigation(p_material_id uuid)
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
  join public.children c on c.id = m.child_id and c.parent_id = (select auth.uid())
  where m.id = p_material_id;

  if v_child_id is null then
    return null;
  end if;

  return private_study.get_material_learning_navigation_for_child(v_child_id, p_material_id);
end;
$$;

revoke all on function public.get_material_learning_navigation(uuid) from public, anon;
grant execute on function public.get_material_learning_navigation(uuid) to authenticated;

create or replace function public.save_material_learning_navigation(
  p_material_id uuid,
  p_chapter_id text,
  p_question_id text default null,
  p_client_version bigint default 0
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
  join public.children c on c.id = m.child_id and c.parent_id = (select auth.uid())
  where m.id = p_material_id;

  if v_child_id is null then
    raise exception 'MATERIAL_NOT_FOUND_OR_FORBIDDEN';
  end if;

  return private_study.save_material_learning_navigation_for_child(
    v_child_id, p_material_id, p_chapter_id, p_question_id, p_client_version
  );
end;
$$;

revoke all on function public.save_material_learning_navigation(uuid, text, text, bigint) from public, anon;
grant execute on function public.save_material_learning_navigation(uuid, text, text, bigint) to authenticated;

create or replace function public.record_material_learning_event(p_material_id uuid, p_event_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_child_id uuid;
begin
  select m.child_id into v_child_id
  from public.materials m
  join public.children c on c.id = m.child_id and c.parent_id = (select auth.uid())
  where m.id = p_material_id;

  if v_child_id is null then
    raise exception 'MATERIAL_NOT_AVAILABLE';
  end if;

  perform private_study.record_material_learning_event_for_child(v_child_id, p_material_id, p_event_name);
end;
$$;

revoke all on function public.record_material_learning_event(uuid, text) from public, anon;
grant execute on function public.record_material_learning_event(uuid, text) to authenticated;

-- ============================================================================
-- 4. Parent Study Desk settings RPC
-- ============================================================================

create or replace function public.set_child_study_desk_reveal(p_child_id uuid, p_reveal boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_child public.children%rowtype;
begin
  update public.children
    set study_desk_reveal_results = coalesce(p_reveal, true),
        updated_at = now()
  where id = p_child_id
    and parent_id = (select auth.uid())
  returning * into v_child;

  if not found then
    raise exception 'CHILD_NOT_FOUND_OR_FORBIDDEN';
  end if;

  return jsonb_build_object(
    'child_id', v_child.id,
    'study_desk_reveal_results', v_child.study_desk_reveal_results
  );
end;
$$;

revoke all on function public.set_child_study_desk_reveal(uuid, boolean) from public, anon;
grant execute on function public.set_child_study_desk_reveal(uuid, boolean) to authenticated;

-- ============================================================================
-- 5. Service-role-only public RPC wrappers for Edge Functions (PostgREST)
-- ============================================================================

create or replace function public.study_desk_resolve_token(p_token_hash text)
returns table (
  token_id uuid,
  child_id uuid,
  parent_id uuid,
  display_name text,
  grade smallint,
  study_desk_reveal_results boolean
)
language sql
security definer
set search_path = ''
as $$
  select * from private_study.resolve_study_desk_token(p_token_hash);
$$;
revoke all on function public.study_desk_resolve_token(text) from public, anon, authenticated;
grant execute on function public.study_desk_resolve_token(text) to service_role;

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
  flagged_count integer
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

create or replace function public.study_desk_get_projection(p_child_id uuid, p_material_id uuid)
returns table (
  material_id uuid,
  child_id uuid,
  child_name text,
  material_week date,
  week_number integer,
  revision integer,
  title text,
  student_lesson jsonb,
  student_pdf_path text,
  release_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select * from private_study.get_student_material_projection_for_child(p_child_id, p_material_id);
$$;
revoke all on function public.study_desk_get_projection(uuid, uuid) from public, anon, authenticated;
grant execute on function public.study_desk_get_projection(uuid, uuid) to service_role;

create or replace function public.study_desk_get_draft(p_child_id uuid, p_material_id uuid)
returns table (
  answers jsonb,
  self_check jsonb,
  version integer,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select * from private_study.get_material_draft_for_child(p_child_id, p_material_id);
$$;
revoke all on function public.study_desk_get_draft(uuid, uuid) from public, anon, authenticated;
grant execute on function public.study_desk_get_draft(uuid, uuid) to service_role;

create or replace function public.study_desk_save_draft(
  p_child_id uuid,
  p_material_id uuid,
  p_answers jsonb,
  p_self_check jsonb default '[]'::jsonb,
  p_client_version integer default null
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private_study.save_material_draft_for_child(
    p_child_id, p_material_id, p_answers, p_self_check, p_client_version
  );
$$;
revoke all on function public.study_desk_save_draft(uuid, uuid, jsonb, jsonb, integer) from public, anon, authenticated;
grant execute on function public.study_desk_save_draft(uuid, uuid, jsonb, jsonb, integer) to service_role;

create or replace function public.study_desk_get_submission(p_child_id uuid, p_material_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private_study.get_student_material_submission_for_child(p_child_id, p_material_id);
$$;
revoke all on function public.study_desk_get_submission(uuid, uuid) from public, anon, authenticated;
grant execute on function public.study_desk_get_submission(uuid, uuid) to service_role;

create or replace function public.study_desk_submit_material(
  p_child_id uuid,
  p_material_id uuid,
  p_client_version integer,
  p_require_all_answered boolean default true,
  p_flagged_question_ids text[] default '{}'
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private_study.submit_student_material_for_child(
    p_child_id,
    p_material_id,
    p_client_version,
    coalesce(p_require_all_answered, true),
    coalesce(p_flagged_question_ids, '{}'::text[]),
    'study_desk'
  );
$$;
revoke all on function public.study_desk_submit_material(uuid, uuid, integer, boolean, text[]) from public, anon, authenticated;
grant execute on function public.study_desk_submit_material(uuid, uuid, integer, boolean, text[]) to service_role;

create or replace function public.study_desk_get_navigation(p_child_id uuid, p_material_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private_study.get_material_learning_navigation_for_child(p_child_id, p_material_id);
$$;
revoke all on function public.study_desk_get_navigation(uuid, uuid) from public, anon, authenticated;
grant execute on function public.study_desk_get_navigation(uuid, uuid) to service_role;

create or replace function public.study_desk_save_navigation(
  p_child_id uuid,
  p_material_id uuid,
  p_chapter_id text,
  p_question_id text default null,
  p_client_version bigint default 0
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private_study.save_material_learning_navigation_for_child(
    p_child_id, p_material_id, p_chapter_id, p_question_id, p_client_version
  );
$$;
revoke all on function public.study_desk_save_navigation(uuid, uuid, text, text, bigint) from public, anon, authenticated;
grant execute on function public.study_desk_save_navigation(uuid, uuid, text, text, bigint) to service_role;

create or replace function public.study_desk_record_event(
  p_child_id uuid,
  p_material_id uuid,
  p_event_name text
)
returns void
language sql
security definer
set search_path = ''
as $$
  select private_study.record_material_learning_event_for_child(p_child_id, p_material_id, p_event_name);
$$;
revoke all on function public.study_desk_record_event(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.study_desk_record_event(uuid, uuid, text) to service_role;
