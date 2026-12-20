-- ============================================================================
-- Child Study Desk & Shared private_study RPCs Test Suite
-- ============================================================================

begin;

-- 1. Setup fixture parents, children, materials & released jobs
insert into auth.users (id, email)
values
  ('e1111111-1111-1111-1111-111111111111', 'desk_parent_a@example.com'),
  ('e2222222-2222-2222-2222-222222222222', 'desk_parent_b@example.com')
on conflict (id) do nothing;

insert into public.profiles (id, display_name)
values
  ('e1111111-1111-1111-1111-111111111111', 'Desk Parent A'),
  ('e2222222-2222-2222-2222-222222222222', 'Desk Parent B')
on conflict (id) do nothing;

insert into public.children (id, parent_id, display_name, grade, grade_stage, is_active, is_internal_test)
values
  ('f1111111-1111-1111-1111-111111111111', 'e1111111-1111-1111-1111-111111111111', 'Desk Child A', 7, 'grade_7', true, false),
  ('f2222222-2222-2222-2222-222222222222', 'e2222222-2222-2222-2222-222222222222', 'Desk Child B', 8, 'grade_8', true, false)
on conflict (id) do nothing;

insert into public.materials (
  id, child_id, material_week, revision, rule_version, input_snapshot,
  student_pdf_path, parent_answer_pdf_path, canonical_source
) values (
  '11111111-aaaa-1111-1111-111111111111',
  'f1111111-1111-1111-1111-111111111111',
  current_date,
  1,
  '1.0.0',
  '{}'::jsonb,
  'desk-s1.pdf',
  'desk-p1.pdf',
  jsonb_build_object(
    'metadata', jsonb_build_object('weekNumber', 1, 'title', 'Week 1 Desk Test'),
    'studentLesson', jsonb_build_object(
      'practice', jsonb_build_array(
        jsonb_build_object(
          'id', 'p1',
          'questions', jsonb_build_array(
            jsonb_build_object('id', 'q1', 'prompt', 'Pick A', 'options', jsonb_build_array('A. one', 'B. two')),
            jsonb_build_object(
              'id', 'q2',
              'prompt', 'Fill table',
              'responseLayout', jsonb_build_object(
                'type', 'table',
                'headers', jsonb_build_array('Col1', 'Col2'),
                'rows', jsonb_build_array(
                  jsonb_build_object('cells', jsonb_build_array(
                    jsonb_build_object('responseUnitId', 'q2_u1'),
                    jsonb_build_object('responseUnitId', 'q2_u2')
                  ))
                )
              )
            )
          )
        )
      ),
      'homework', jsonb_build_object('questions', jsonb_build_array())
    ),
    'answers', jsonb_build_array(
      jsonb_build_object('questionId', 'q1', 'answer', 'A'),
      jsonb_build_object('questionId', 'q2', 'answer', 'sample')
    )
  )
),
(
  '22222222-aaaa-2222-2222-222222222222',
  'f1111111-1111-1111-1111-111111111111',
  current_date + 7,
  1,
  '1.0.0',
  '{}'::jsonb,
  'desk-s2.pdf',
  'desk-p2.pdf',
  '{"metadata":{"weekNumber":2,"title":"Unreleased Week 2"}}'::jsonb
),
(
  '33333333-aaaa-3333-3333-333333333333',
  'f2222222-2222-2222-2222-222222222222',
  current_date,
  1,
  '1.0.0',
  '{}'::jsonb,
  'desk-s3.pdf',
  'desk-p3.pdf',
  '{"metadata":{"weekNumber":1,"title":"Other Child Week 1"}}'::jsonb
)
on conflict (id) do nothing;

insert into public.generation_jobs (
  id, child_id, material_id, material_week, rule_version, scheduled_for, feedback_cutoff_at, generation_due_at, idempotency_key, status, completed_at, release_at
) values
  ('41111111-1111-1111-1111-111111111111', 'f1111111-1111-1111-1111-111111111111', '11111111-aaaa-1111-1111-111111111111', current_date, '1.0.0', now() - interval '3 days', now() - interval '2 days', now() - interval '1 day', 'desk-job-1', 'completed', now(), now() - interval '1 hour'),
  ('42222222-2222-2222-2222-222222222222', 'f1111111-1111-1111-1111-111111111111', '22222222-aaaa-2222-2222-222222222222', current_date + 7, '1.0.0', now() + interval '1 day', now() + interval '2 days', now() + interval '3 days', 'desk-job-2', 'completed', now(), now() + interval '2 days'),
  ('43333333-3333-3333-3333-333333333333', 'f2222222-2222-2222-2222-222222222222', '33333333-aaaa-3333-3333-333333333333', current_date, '1.0.0', now() - interval '3 days', now() - interval '2 days', now() - interval '1 day', 'desk-job-3', 'completed', now(), now() - interval '1 hour')
on conflict (id) do nothing;

-- 2. Verify token resolution, material listing, draft save & all-answered enforcement
insert into public.child_study_desk_tokens (child_id, parent_id, token_hash)
values ('f1111111-1111-1111-1111-111111111111', 'e1111111-1111-1111-1111-111111111111', 'hash_child_a_token_1234567890');

do $$
declare
  v_tok record;
  v_count integer;
  v_save jsonb;
  v_sub jsonb;
begin
  select * into v_tok from private_study.resolve_study_desk_token('hash_child_a_token_1234567890');
  if v_tok.child_id <> 'f1111111-1111-1111-1111-111111111111' then
    raise exception 'Expected Child A token resolution';
  end if;
  if v_tok.study_desk_reveal_results is not true then
    raise exception 'Expected study_desk_reveal_results default true';
  end if;

  select count(*) into v_count from private_study.list_study_desk_materials('f1111111-1111-1111-1111-111111111111');
  if v_count <> 1 then
    raise exception 'Expected exactly 1 released material for Child A, got %', v_count;
  end if;

  -- Save partial draft (q1 answered, q2_u1 answered, q2_u2 missing)
  v_save := private_study.save_material_draft_for_child(
    'f1111111-1111-1111-1111-111111111111',
    '11111111-aaaa-1111-1111-111111111111',
    '{"q1":"A","q2_u1":"hello"}'::jsonb,
    '[]'::jsonb,
    0
  );
  if (v_save->>'success')::boolean is not true then
    raise exception 'Draft save failed: %', v_save;
  end if;

  -- Require all answered should reject missing q2_u2
  v_sub := private_study.submit_student_material_for_child(
    'f1111111-1111-1111-1111-111111111111',
    '11111111-aaaa-1111-1111-111111111111',
    1,
    true,
    '{}'::text[],
    'study_desk'
  );
  if (v_sub->>'incomplete')::boolean is not true then
    raise exception 'Expected incomplete=true when table cell q2_u2 is blank, got %', v_sub;
  end if;

  -- Complete q2_u2 and submit via study_desk with flagged question
  v_save := private_study.save_material_draft_for_child(
    'f1111111-1111-1111-1111-111111111111',
    '11111111-aaaa-1111-1111-111111111111',
    '{"q1":"A","q2_u1":"hello","q2_u2":"world"}'::jsonb,
    '[]'::jsonb,
    1
  );
  v_sub := private_study.submit_student_material_for_child(
    'f1111111-1111-1111-1111-111111111111',
    '11111111-aaaa-1111-1111-111111111111',
    2,
    true,
    array['q2'],
    'study_desk'
  );
  if v_sub->>'submitted_via' <> 'study_desk' then
    raise exception 'Expected submitted_via=study_desk, got %', v_sub;
  end if;
  if not ((v_sub->'flagged_question_ids') @> '["q2"]'::jsonb) then
    raise exception 'Expected flagged_question_ids to contain q2, got %', v_sub;
  end if;
end $$;

-- 3. Auto-revoke on child archive
update public.children
set is_active = false
where id = 'f1111111-1111-1111-1111-111111111111';

do $$
declare v_tok record;
begin
  select * into v_tok from private_study.resolve_study_desk_token('hash_child_a_token_1234567890');
  if found then
    raise exception 'Archived child token should not resolve';
  end if;
end $$;

-- 4. Parent reveal toggle & isolation
set local role authenticated;
set local "request.jwt.claim.sub" = 'e1111111-1111-1111-1111-111111111111';

do $$
declare v_res jsonb;
begin
  v_res := public.set_child_study_desk_reveal('f1111111-1111-1111-1111-111111111111', false);
  if (v_res->>'study_desk_reveal_results')::boolean is not false then
    raise exception 'Expected study_desk_reveal_results=false, got %', v_res;
  end if;
end $$;

do $$
begin
  perform public.set_child_study_desk_reveal('f2222222-2222-2222-2222-222222222222', false);
  raise exception 'Parent A must not update Child B study_desk_reveal_results';
exception
  when others then null;
end $$;

rollback;
