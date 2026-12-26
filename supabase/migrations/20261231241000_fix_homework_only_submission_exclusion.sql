-- Fix: only exclude homework-only question IDs from main-lesson p_require_all_answered check.
-- If a question ID is shared between practice and homework, practice takes precedence
-- (matching private_study.question_progress) and remains required on main-lesson submission.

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

  select coalesce(array_agg(distinct hw.q_id), '{}'::text[])
  into v_homework_ids
  from (
    select coalesce(nullif(trim(q->>'id'), ''), nullif(trim(q->>'questionId'), '')) as q_id
    from jsonb_array_elements(coalesce(
      v_material.canonical_source #> '{studentLesson,homework,questions}',
      v_material.canonical_source #> '{homework,tasks}',
      '[]'::jsonb
    )) q
  ) hw
  where hw.q_id is not null
    and not exists (
      select 1
      from jsonb_array_elements(coalesce(
        v_material.canonical_source #> '{studentLesson,practice}',
        v_material.canonical_source->'exercises',
        '[]'::jsonb
      )) stages(stage)
      cross join lateral jsonb_array_elements(coalesce(stage->'questions', '[]'::jsonb)) items(pq)
      where coalesce(nullif(trim(pq->>'id'), ''), nullif(trim(pq->>'questionId'), '')) = hw.q_id
    );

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
