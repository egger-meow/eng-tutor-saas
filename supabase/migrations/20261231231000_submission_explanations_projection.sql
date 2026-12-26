-- Wave 2 Goal P1-3: Project explanation_zh and likely_misconception_zh onto submission results
-- Both new and historical submissions are enriched from canonical_source->'answers' at read time.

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

  select coalesce(m.canonical_source->'answers', '[]'::jsonb)
  into v_answers_json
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
  ) ans on true;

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

revoke all on function private_study.get_student_material_submission_for_child(uuid, uuid) from public, anon, authenticated;
grant execute on function private_study.get_student_material_submission_for_child(uuid, uuid) to service_role;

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
  v_answers_json jsonb;
  v_enriched_results jsonb;
begin
  select s.* into v_row
  from public.student_homework_submissions s
  where s.material_id = p_material_id
    and s.child_id = p_child_id;

  if not found then
    return null;
  end if;

  select coalesce(m.canonical_source->'answers', '[]'::jsonb)
  into v_answers_json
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
  from jsonb_array_elements(coalesce(v_row.results, '[]'::jsonb)) with ordinality r(val, ord)
  left join lateral (
    select
      min(a.value->>'explanationZh') as explanation_zh,
      min(a.value->>'likelyMisconceptionZh') as likely_misconception_zh
    from jsonb_array_elements(coalesce(v_answers_json, '[]'::jsonb)) a
    where a.value->>'questionId' = r.val->>'question_id'
  ) ans on true;

  return jsonb_build_object(
    'submitted_at', v_row.submitted_at,
    'answers', v_row.answers,
    'results', v_enriched_results,
    'submitted_via', v_row.submitted_via
  );
end;
$$;
revoke all on function private_study.get_student_homework_submission_for_child(uuid, uuid) from public, anon, authenticated;
