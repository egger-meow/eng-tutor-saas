-- One active link per child. Serialize issuance with archive and other rotations.
create or replace function public.study_desk_rotate_token(p_child_id uuid, p_parent_id uuid, p_token_hash text)
returns timestamptz
language plpgsql security definer set search_path = ''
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

  update public.child_study_desk_tokens set revoked_at = clock_timestamp()
    where child_id = p_child_id and revoked_at is null;
  insert into public.child_study_desk_tokens(child_id, parent_id, token_hash, created_at)
    values (p_child_id, p_parent_id, p_token_hash, clock_timestamp())
    returning created_at into issued_at;
  return issued_at;
end;
$$;
revoke all on function public.study_desk_rotate_token(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.study_desk_rotate_token(uuid, uuid, text) to service_role;

-- The reader prefers studentLesson. Keep first occurrence order and support legacy packets.
create or replace function private_study.question_progress(source jsonb, answers jsonb)
returns table (question_id text, options jsonb, response text, complete boolean)
language sql immutable set search_path = ''
as $$
  with questions as (
    select q, stage_num, pos from jsonb_array_elements(coalesce(
      source #> '{studentLesson,practice}', source->'exercises', '[]'
    )) with ordinality stages(stage, stage_num)
    cross join lateral jsonb_array_elements(stage->'questions') with ordinality items(q, pos)
    union all
    select q, null, pos from jsonb_array_elements(coalesce(
      source #> '{studentLesson,homework,questions}', source #> '{homework,tasks}', '[]'
    )) with ordinality items(q, pos)
  ), unique_questions as (
    select distinct on (id) id, q, stage_num, pos
    from questions
    cross join lateral (select coalesce(nullif(trim(q->>'id'), ''), nullif(trim(q->>'questionId'), '')) id) ids
    where id is not null
    order by id, stage_num, pos
  )
  select id, q->'options',
    case when units.filled then '[structured response]'
         when (answers->>id) ~ '[^[:space:]]' then trim(answers->>id) end,
    coalesce(units.all_filled, (answers->>id) ~ '[^[:space:]]', false)
  from unique_questions
  cross join lateral (
    select bool_or(nonblank) filled, bool_and(nonblank) all_filled
    from jsonb_path_query(q->'responseLayout',
      case when q #>> '{responseLayout,type}' in ('table','organizer')
             then '$.rows[*].cells[*].responseUnitId'::jsonpath
           when q #>> '{responseLayout,type}' = 'sequence'
             then '$.items[*].responseUnitId'::jsonpath end, '{}', true) u
    cross join lateral (select coalesce((answers->>trim(u #>> '{}')) ~ '[^[:space:]]', false) nonblank) a
    where jsonb_typeof(u) = 'string' and nullif(trim(u #>> '{}'), '') is not null
      and (jsonb_typeof(q->'options') is distinct from 'array' or q->'options' = '[]'::jsonb)
  ) units
  order by stage_num, pos;
$$;
revoke all on function private_study.question_progress(jsonb, jsonb) from public, anon, authenticated;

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
    coalesce(array_length(s.flagged_question_ids, 1), 0)::integer as flagged_count
  from released r
  left join public.student_material_drafts d on d.material_id = r.m_id and d.child_id = p_child_id
  left join public.student_material_submissions s on s.material_id = r.m_id and s.child_id = p_child_id
  cross join lateral (
    select count(*) filter (where complete)::integer as answered, count(*)::integer as total
    from private_study.question_progress(r.c_source, d.answers)
  ) progress
  order by r.wk_num desc, r.m_created_at desc;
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
    select * from private_study.question_progress(v_material.canonical_source, v_draft.answers)
  loop
    v_id := v_question.question_id;
    v_options := v_question.options;
    v_response := v_question.response;
    if p_require_all_answered and not v_question.complete then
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

  -- Only the transaction that inserted this desk submission may enqueue the push.
  return private_study.get_student_material_submission_for_child(p_child_id, p_material_id)
    || case when v_via = 'study_desk' then '{"new_submission":true}'::jsonb else '{}'::jsonb end;
end;
$$;

-- Only the service-side completion reporter reads these columns directly.
grant select (material_id, child_id, submitted_at, results, submitted_via, flagged_question_ids)
  on public.student_material_submissions to service_role;
