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
      'homework', jsonb_build_object('questions', jsonb_build_array(jsonb_build_object('id','q2','prompt','Duplicate ID')))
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
  ('41111111-1111-1111-1111-111111111111', 'f1111111-1111-1111-1111-111111111111', '11111111-aaaa-1111-1111-111111111111', current_date, '1.0.0', now() - interval '3 days', now() - interval '49 hours', now() - interval '25 hours', 'desk-job-1', 'completed', now(), now() - interval '1 hour'),
  ('42222222-2222-2222-2222-222222222222', 'f1111111-1111-1111-1111-111111111111', '22222222-aaaa-2222-2222-222222222222', current_date + 7, '1.0.0', now() + interval '1 day', now(), now() + interval '1 day', 'desk-job-2', 'completed', now(), now() + interval '2 days'),
  ('43333333-3333-3333-3333-333333333333', 'f2222222-2222-2222-2222-222222222222', '33333333-aaaa-3333-3333-333333333333', current_date, '1.0.0', now() - interval '3 days', now() - interval '49 hours', now() - interval '25 hours', 'desk-job-3', 'completed', now(), now() - interval '1 hour')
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

  if not exists (
    select 1 from public.study_desk_list_materials(v_tok.child_id)
    where draft_answered_count = 1 and total_question_count = 2
  ) then raise exception 'Partial table must count as unfinished'; end if;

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
  if jsonb_array_length(v_sub->'results') is distinct from 2 or (v_sub->>'new_submission') is distinct from 'true' then
    raise exception 'Expected a new submission with exactly two unique results';
  end if;
  if v_sub->>'submitted_via' is distinct from 'study_desk' then
    raise exception 'Expected submitted_via=study_desk, got %', v_sub;
  end if;
  if not ((v_sub->'flagged_question_ids') @> '["q2"]'::jsonb) then
    raise exception 'Expected flagged_question_ids to contain q2, got %', v_sub;
  end if;
end $$;

-- Force an insert failure AFTER revocation and prove the old link survived.
do $$
declare
  child uuid := 'f1111111-1111-1111-1111-111111111111';
  parent uuid := 'e1111111-1111-1111-1111-111111111111';
begin
  if has_function_privilege('authenticated','public.study_desk_rotate_token(uuid,uuid,text,timestamptz)','execute')
    or has_function_privilege('anon','public.study_desk_rotate_token(uuid,uuid,text,timestamptz)','execute')
    then raise exception 'Token issuance must be service only'; end if;
  perform public.study_desk_rotate_token(child, parent, repeat('a',64));
  begin
    perform public.study_desk_rotate_token(child, parent, repeat('a',64));
    raise exception 'Expected duplicate hash failure';
  exception when unique_violation then null;
  end;
  if not exists (select from public.study_desk_resolve_token(repeat('a',64))) then
    raise exception 'Rotation failure revoked active token';
  end if;
  if exists (select from public.study_desk_resolve_token('hash_child_a_token_1234567890')) then
    raise exception 'Old token still resolves';
  end if;
end $$;

-- 3. Auto-revoke on child archive
update public.children
set is_active = false
where id = 'f1111111-1111-1111-1111-111111111111';

do $$
declare v_tok record;
begin
  select * into v_tok from private_study.resolve_study_desk_token(repeat('a',64));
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
  when raise_exception then
    if sqlerrm <> 'CHILD_NOT_FOUND_OR_FORBIDDEN' then raise; end if;
end $$;

-- 5. Homework-only questions are excluded from p_require_all_answered
reset role;

insert into public.materials (
  id, child_id, material_week, revision, rule_version, input_snapshot,
  student_pdf_path, parent_answer_pdf_path, canonical_source
) values (
  '44444444-aaaa-4444-4444-444444444444',
  'f2222222-2222-2222-2222-222222222222',
  current_date + 7,
  1,
  '1.0.0',
  '{}'::jsonb,
  'desk-s4.pdf',
  'desk-p4.pdf',
  jsonb_build_object(
    'metadata', jsonb_build_object('weekNumber', 2, 'title', 'Homework-only Exclusion Test'),
    'studentLesson', jsonb_build_object(
      'practice', jsonb_build_array(
        jsonb_build_object(
          'id', 'p1',
          'questions', jsonb_build_array(
            jsonb_build_object('id', 'q1', 'prompt', 'Pick A', 'options', jsonb_build_array('A. one', 'B. two'))
          )
        )
      ),
      'homework', jsonb_build_object(
        'questions', jsonb_build_array(
          jsonb_build_object('id', 'hw1', 'prompt', 'Next-day homework only')
        )
      )
    ),
    'answers', jsonb_build_array(
      jsonb_build_object('questionId', 'q1', 'answer', 'A'),
      jsonb_build_object('questionId', 'hw1', 'answer', 'sample')
    )
  )
)
on conflict (id) do nothing;

insert into public.generation_jobs (
  id, child_id, material_id, material_week, rule_version, scheduled_for, feedback_cutoff_at, generation_due_at, idempotency_key, status, completed_at, release_at
) values (
  '44444444-4444-4444-4444-444444444444',
  'f2222222-2222-2222-2222-222222222222',
  '44444444-aaaa-4444-4444-444444444444',
  current_date + 7,
  '1.0.0',
  now() - interval '3 days',
  now() - interval '49 hours',
  now() - interval '25 hours',
  'desk-job-4',
  'completed',
  now(),
  now() - interval '1 hour'
)
on conflict (id) do nothing;

do $$
declare
  v_save jsonb;
  v_sub jsonb;
begin
  v_save := private_study.save_material_draft_for_child(
    'f2222222-2222-2222-2222-222222222222',
    '44444444-aaaa-4444-4444-444444444444',
    '{"q1":"A"}'::jsonb,
    '[]'::jsonb,
    0
  );
  if (v_save->>'success')::boolean is not true then
    raise exception 'Draft save failed for homework-only test: %', v_save;
  end if;

  v_sub := private_study.submit_student_material_for_child(
    'f2222222-2222-2222-2222-222222222222',
    '44444444-aaaa-4444-4444-444444444444',
    1,
    true,
    '{}'::text[],
    'study_desk'
  );
  if jsonb_array_length(v_sub->'results') <> 1 or v_sub->'results'->0->>'question_id' <> 'q1' then
    raise exception 'Main results must exclude independent review keys';
  end if;
  if (v_sub->>'incomplete')::boolean is true then
    raise exception 'Homework-only question hw1 should not block main submission: %', v_sub;
  end if;
  if (v_sub->>'new_submission') is distinct from 'true' then
    raise exception 'Expected new_submission=true when only homework-only question is unanswered: %', v_sub;
  end if;
end $$;

-- 6. Multi-token non-revoking share vs shared_device, homework draft persistence,
--    study_desk_list_materials homework status, and Week 2 auto-request on paid activation
do $$
declare
  v_child uuid := 'f2222222-2222-2222-2222-222222222222';
  v_parent uuid := 'e2222222-2222-2222-2222-222222222222';
  v_mat uuid := '44444444-aaaa-4444-4444-444444444444';
  v_share_hash text := repeat('b', 64);
  v_device_hash text := repeat('c', 64);
  v_rotate_hash text := repeat('d', 64);
  v_hw_draft jsonb;
  v_hw_sub jsonb;
  v_list record;
  v_week2_res jsonb;
begin
  -- Privilege checks
  if has_function_privilege('authenticated', 'public.study_desk_issue_token(uuid,uuid,text,timestamptz,text)', 'execute')
    or has_function_privilege('anon', 'public.study_desk_issue_token(uuid,uuid,text,timestamptz,text)', 'execute') then
    raise exception 'study_desk_issue_token must be service_role only';
  end if;
  if has_function_privilege('authenticated', 'public.study_desk_save_homework_draft(uuid,uuid,jsonb)', 'execute')
    or has_function_privilege('anon', 'public.study_desk_save_homework_draft(uuid,uuid,jsonb)', 'execute') then
    raise exception 'study_desk_save_homework_draft must be service_role only';
  end if;
  if has_function_privilege('authenticated', 'public.service_auto_request_week2_on_paid_activation(uuid)', 'execute')
    or has_function_privilege('anon', 'public.service_auto_request_week2_on_paid_activation(uuid)', 'execute') then
    raise exception 'service_auto_request_week2_on_paid_activation must be service_role only';
  end if;

  -- Issue share + shared_device tokens without revoking each other
  perform public.study_desk_issue_token(v_child, v_parent, v_share_hash, now() + interval '14 days', 'share');
  perform public.study_desk_issue_token(v_child, v_parent, v_device_hash, now() + interval '1 day', 'shared_device');

  if not exists (select 1 from public.study_desk_resolve_token(v_share_hash)) then
    raise exception 'Share token must stay valid after shared_device token issued';
  end if;
  if not exists (select 1 from public.study_desk_resolve_token(v_device_hash)) then
    raise exception 'Shared device token must be valid';
  end if;

  -- Explicit rotate revokes both
  perform public.study_desk_rotate_token(v_child, v_parent, v_rotate_hash, now() + interval '14 days');
  if exists (select 1 from public.study_desk_resolve_token(v_share_hash))
    or exists (select 1 from public.study_desk_resolve_token(v_device_hash)) then
    raise exception 'Explicit rotate must revoke prior tokens';
  end if;
  if not exists (select 1 from public.study_desk_resolve_token(v_rotate_hash)) then
    raise exception 'Rotated token must resolve';
  end if;

  if has_function_privilege('authenticated','public.study_desk_submit_homework(uuid,uuid,jsonb,text)','execute')
     or has_function_privilege('anon','public.study_desk_submit_homework(uuid,uuid,jsonb,text)','execute') then
    raise exception 'Review submission must be service only';
  end if;
  begin
    perform public.study_desk_submit_homework(v_child, v_mat, '{"hw1":"  "}');
    raise exception 'Blank review should not lock the submission';
  exception when raise_exception then
    if sqlerrm <> 'EMPTY_HOMEWORK' then raise; end if;
  end;
  -- Exercise a partially filled structured review in a rolled-back subtransaction.
  begin
    update public.materials set canonical_source = jsonb_set(canonical_source,
      '{studentLesson,homework,questions,0,responseLayout}',
      '{"type":"sequence","items":[{"responseUnitId":"part1"},{"responseUnitId":"part2"}]}'::jsonb)
      where id = v_mat;
    v_hw_sub := public.study_desk_submit_homework(v_child, v_mat, '{"part1":"first","q1":"unrelated"}', 'child_shared_device');
    if v_hw_sub->'answers' is distinct from '{"part1":"first"}'::jsonb
      or (v_hw_sub->'results'->0->>'complete')::boolean is distinct from false
      or exists (select 1 from public.material_learning_events where material_id = v_mat and stage_id = 'stage-3') then
      raise exception 'Partial structured answer must be retained without claiming completion';
    end if;
    raise exception using errcode = 'ZX001';
  exception when sqlstate 'ZX001' then null;
  end;
  -- Homework draft persists after main submission and appears in list_study_desk_materials
  v_hw_draft := public.study_desk_save_homework_draft(v_child, v_mat, '{"hw1":"draft answer"}'::jsonb);
  if (v_hw_draft->'answers'->>'hw1') is distinct from 'draft answer' then
    raise exception 'Expected homework draft to persist, got %', v_hw_draft;
  end if;

  select * into v_list from public.study_desk_list_materials(v_child) where material_id = v_mat;
  if v_list.total_question_count <> 1 or v_list.draft_answered_count <> 1 then
    raise exception 'Review must not inflate main totals';
  end if;
  if v_list.homework_submitted_at is not null or v_list.homework_question_count <> 1 or v_list.homework_answered_count <> 1 then
    raise exception 'Unexpected pre-submit homework list counts: %', v_list;
  end if;

  -- Submit homework merges saved homework draft when p_answers is empty
  v_hw_sub := public.study_desk_submit_homework(v_child, v_mat, '{}'::jsonb, 'child_share');
  if not exists (select 1 from public.material_learning_events where material_id = v_mat
      and actor_role = 'child_share' and stage_id = 'stage-3' and event_name = 'stage_completed') then
    raise exception 'Review completion must preserve actor';
  end if;
  if (v_hw_sub->>'new_submission') is distinct from 'true'
    or (v_hw_sub->'answers'->>'hw1') is distinct from 'draft answer' then
    raise exception 'Expected homework submit to merge saved draft and return new_submission=true, got %', v_hw_sub;
  end if;

  select * into v_list from public.study_desk_list_materials(v_child) where material_id = v_mat;
  if v_list.homework_submitted_at is null or v_list.homework_question_count <> 1 or v_list.homework_answered_count <> 1 then
    raise exception 'Unexpected post-submit homework list counts: %', v_list;
  end if;

  -- Editing homework draft after homework submission must fail
  begin
    perform public.study_desk_save_homework_draft(v_child, v_mat, '{"hw1":"changed"}'::jsonb);
    raise exception 'Expected HOMEWORK_ALREADY_SUBMITTED';
  exception
    when raise_exception then
      if sqlerrm <> 'HOMEWORK_ALREADY_SUBMITTED' then raise; end if;
  end;

  -- Week 2 auto-request requires active paid entitlement
  v_week2_res := public.service_auto_request_week2_on_paid_activation(v_child);
  if (v_week2_res->>'auto_requested')::boolean is not false
    or v_week2_res->>'reason' is distinct from 'ACTIVE_ENTITLEMENT_REQUIRED' then
    raise exception 'Expected ACTIVE_ENTITLEMENT_REQUIRED, got %', v_week2_res;
  end if;
end $$;

-- Verify Week 2 auto-request succeeds idempotently once paid subscription + Week 1 submission exist
insert into public.subscriptions (
  child_id, provider, provider_subscription_id, provider_customer_id, status, plan_code, billing_interval, price_twd, current_period_start, current_period_end
) values (
  'f2222222-2222-2222-2222-222222222222', 'paddle', 'sub_wave_b_test', 'cus_wave_b_test', 'active', 'monthly', 'month', 149, now() - interval '1 day', now() + interval '29 days'
)
on conflict (child_id) do update set
  provider = 'paddle',
  status = 'active',
  current_period_start = excluded.current_period_start,
  current_period_end = excluded.current_period_end;

insert into public.student_material_submissions (material_id, child_id, answers, self_check, results, submitted_via)
values ('33333333-aaaa-3333-3333-333333333333', 'f2222222-2222-2222-2222-222222222222', '{"q1":"A"}'::jsonb, '[]'::jsonb, '[]'::jsonb, 'study_desk')
on conflict (material_id) do nothing;

do $$
declare
  v_res1 jsonb;
  v_res2 jsonb;
begin
  v_res1 := public.service_auto_request_week2_on_paid_activation('f2222222-2222-2222-2222-222222222222');
  if (v_res1->>'auto_requested')::boolean is not true then
    raise exception 'Expected auto_requested=true, got %', v_res1;
  end if;

  v_res2 := public.service_auto_request_week2_on_paid_activation('f2222222-2222-2222-2222-222222222222');
  if (v_res2->>'auto_requested')::boolean is not false
    or v_res2->>'reason' is distinct from 'ALREADY_REQUESTED' then
    raise exception 'Expected idempotent ALREADY_REQUESTED on second call, got %', v_res2;
  end if;
end $$;

-- ============================================================================
-- Wave C: actor_role PK separation, exact D1 return, restrained nudges & usage
-- ============================================================================
do $$
declare
  v_parent_a uuid := 'e1111111-1111-1111-1111-111111111111';
  v_child_a uuid := 'f1111111-1111-1111-1111-111111111111';
  v_mat_a uuid := '11111111-aaaa-1111-1111-111111111111';
  v_parent_b uuid := 'e2222222-2222-2222-2222-222222222222';
  v_child_b uuid := 'f2222222-2222-2222-2222-222222222222';
  v_mat_b uuid := '33333333-aaaa-3333-3333-333333333333';
  v_share_hash text := repeat('7', 64);
  v_device_hash text := repeat('8', 64);
  v_purpose text;
  v_nudges jsonb;
  v_usage_id1 uuid;
  v_usage_id2 uuid;
  v_usage_count integer;
begin
  -- Re-activate Child A (deactivated by an earlier isolation test in this rolled-back transaction)
  update public.children set is_active = true where id = v_child_a;

  -- 1. Actor-role PK separation: parent, child_desk, child_shared_device do not collide
  perform private_study.record_material_learning_event_for_child(v_child_a, v_mat_a, 'material_opened', 'parent', '');
  perform public.study_desk_record_event(v_child_a, v_mat_a, 'material_opened', null, 'child_desk');
  perform public.study_desk_record_event(v_child_a, v_mat_a, 'material_opened', null, 'child_shared_device');

  if (select count(*) from public.material_learning_events
      where material_id = v_mat_a and event_name = 'material_opened' and stage_id = '') <> 3 then
    raise exception 'Expected 3 distinct actor_role rows for material_opened';
  end if;

  -- 2. study_desk_resolve_token exposes token_purpose
  perform public.study_desk_issue_token(v_child_a, v_parent_a, v_share_hash, now() + interval '14 days', 'share');
  perform public.study_desk_issue_token(v_child_a, v_parent_a, v_device_hash, now() + interval '1 day', 'shared_device');

  select token_purpose into v_purpose from public.study_desk_resolve_token(v_share_hash);
  if v_purpose is distinct from 'share' then
    raise exception 'Expected token_purpose=share, got %', v_purpose;
  end if;

  select token_purpose into v_purpose from public.study_desk_resolve_token(v_device_hash);
  if v_purpose is distinct from 'shared_device' then
    raise exception 'Expected token_purpose=shared_device, got %', v_purpose;
  end if;

  -- 3. Exact Taipei D1 return fires on D1, NOT on Day 7
  delete from public.material_learning_events where material_id = v_mat_a and event_name = 'next_day_returned';
  update public.student_material_submissions
    set submitted_at = now() - interval '7 days',
        results = '[{"question_id":"q1","status":"correct"}]'::jsonb
    where material_id = v_mat_a and child_id = v_child_a;

  perform public.study_desk_record_event(v_child_a, v_mat_a, 'desk_opened', null, 'child_desk');
  if exists (select 1 from public.material_learning_events
             where material_id = v_mat_a and event_name = 'next_day_returned') then
    raise exception 'next_day_returned must NOT fire on Day 7';
  end if;

  update public.student_material_submissions
    set submitted_at = now() - interval '1 day'
    where material_id = v_mat_a and child_id = v_child_a;

  perform public.study_desk_record_event(v_child_a, v_mat_a, 'desk_opened', null, 'child_desk');
  if not exists (select 1 from public.material_learning_events
                 where material_id = v_mat_a and event_name = 'next_day_returned' and stage_id = 'd1' and actor_role = 'child_desk') then
    raise exception 'Expected next_day_returned to fire on exact Taipei D1';
  end if;

  -- Earlier unsaved typing cannot move D1, and an earlier saved answer takes precedence over submission.
  delete from public.material_learning_events where material_id = v_mat_a and event_name = 'next_day_returned';
  perform public.study_desk_record_event(v_child_a, v_mat_a, 'first_question_answered', null, 'child_share');
  update public.material_learning_events set created_at = now() - interval '3 days'
    where material_id = v_mat_a and event_name = 'first_question_answered';
  perform public.study_desk_record_event(v_child_a, v_mat_a, 'material_opened', null, 'child_share');
  if exists (select 1 from public.material_learning_events where material_id = v_mat_a and event_name = 'next_day_returned') then
    raise exception 'D1 must follow first saved activity, not later submission';
  end if;
  -- 4. Restrained LINE nudges: Day 7 default-off, 48h cross-type cooldown, opt-out, paid entitlement stop
  insert into public.parent_line_bindings (parent_id, line_user_id, is_friend, unfollowed_at, nudge_opt_out)
  values
    (v_parent_a, 'U_wave_c_parent_a', true, null, false),
    (v_parent_b, 'U_wave_c_parent_b', true, null, false)
  on conflict (parent_id) do update set
    is_friend = true,
    unfollowed_at = null,
    nudge_opt_out = false;

  update public.student_material_submissions
    set submitted_at = now() - interval '8 days',
        results = '[{"question_id":"q1","status":"correct"}]'::jsonb
    where material_id = v_mat_a and child_id = v_child_a;

  update public.student_material_submissions
    set submitted_at = now() - interval '8 days',
        results = '[{"question_id":"q1","status":"correct"}]'::jsonb
    where material_id = v_mat_b and child_id = v_child_b;

  -- Default call: Child A gets day3_parent_unlock (NOT day7), Child B (paid) gets nothing
  v_nudges := public.worker_list_due_learning_nudges(25);
  if not exists (
    select 1 from jsonb_array_elements(v_nudges) elem
    where elem->>'child_id' = v_child_a::text and elem->>'nudge_type' = 'day3_parent_unlock'
  ) then
    raise exception 'Expected day3_parent_unlock for Child A, got %', v_nudges;
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_nudges) elem
    where elem->>'nudge_type' = 'day7_parent_unlock'
  ) then
    raise exception 'day7_parent_unlock must be disabled by default, got %', v_nudges;
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_nudges) elem
    where elem->>'child_id' = v_child_b::text
  ) then
    raise exception 'Paid Child B must NOT receive unlock nudges, got %', v_nudges;
  end if;

  -- 48h cross-type cooldown: recent day1_parent_hw_completed suppresses day3_parent_unlock
  insert into public.learning_nudge_log (child_id, material_id, nudge_type, status, sent_at)
  values (v_child_a, v_mat_a, 'day1_parent_hw_completed', 'sent', now() - interval '12 hours')
  on conflict (material_id, nudge_type) do update set sent_at = now() - interval '12 hours', status = 'sent';

  v_nudges := public.worker_list_due_learning_nudges(25);
  if exists (
    select 1 from jsonb_array_elements(v_nudges) elem
    where elem->>'child_id' = v_child_a::text and elem->>'nudge_type' = 'day3_parent_unlock'
  ) then
    raise exception '48h cross-type cooldown must suppress day3_parent_unlock, got %', v_nudges;
  end if;

  -- Expire cooldown and verify nudge_opt_out stops nudges
  update public.learning_nudge_log
    set sent_at = now() - interval '72 hours'
    where material_id = v_mat_a and nudge_type = 'day1_parent_hw_completed';

  update public.parent_line_bindings set nudge_opt_out = true where parent_id = v_parent_a;
  v_nudges := public.worker_list_due_learning_nudges(25);
  if exists (
    select 1 from jsonb_array_elements(v_nudges) elem
    where elem->>'child_id' = v_child_a::text
  ) then
    raise exception 'nudge_opt_out=true must suppress all parent nudges, got %', v_nudges;
  end if;

  -- Re-enable opt-in, log day3 sent > 72h ago, verify day7 only fires when p_include_day7=true
  update public.parent_line_bindings set nudge_opt_out = false where parent_id = v_parent_a;
  insert into public.learning_nudge_log (child_id, material_id, nudge_type, status, sent_at)
  values (v_child_a, v_mat_a, 'day3_parent_unlock', 'sent', now() - interval '96 hours')
  on conflict (material_id, nudge_type) do update set sent_at = now() - interval '96 hours', status = 'sent';

  v_nudges := public.worker_list_due_learning_nudges(25, false);
  if exists (
    select 1 from jsonb_array_elements(v_nudges) elem
    where elem->>'nudge_type' = 'day7_parent_unlock'
  ) then
    raise exception 'day7_parent_unlock must stay off when p_include_day7=false, got %', v_nudges;
  end if;

  v_nudges := public.worker_list_due_learning_nudges(25, true);
  if not exists (
    select 1 from jsonb_array_elements(v_nudges) elem
    where elem->>'child_id' = v_child_a::text and elem->>'nudge_type' = 'day7_parent_unlock'
  ) then
    raise exception 'Expected day7_parent_unlock when p_include_day7=true, got %', v_nudges;
  end if;

  -- 5. worker_record_authoring_usage persists and is idempotent
  v_usage_id1 := public.worker_record_authoring_usage(
    p_job_id := null,
    p_worker_id := 'api-author-wave-c-test',
    p_status := 'submitted',
    p_model_preset := 'gemini-helium',
    p_total_prompt_tokens := 1200,
    p_total_output_tokens := 450,
    p_total_tokens := 1650,
    p_total_estimated_cost_usd := 0.012345,
    p_idempotency_key := 'wave-c-test-idem-key-1'
  );
  v_usage_id2 := public.worker_record_authoring_usage(
    p_job_id := null,
    p_worker_id := 'api-author-wave-c-test',
    p_status := 'submitted',
    p_model_preset := 'gemini-helium',
    p_total_prompt_tokens := 1200,
    p_total_output_tokens := 450,
    p_total_tokens := 1650,
    p_total_estimated_cost_usd := 0.012345,
    p_idempotency_key := 'wave-c-test-idem-key-1'
  );
  if v_usage_id1 is null or v_usage_id1 <> v_usage_id2 then
    raise exception 'Expected idempotent authoring usage UUID, got % vs %', v_usage_id1, v_usage_id2;
  end if;
  select count(*) into v_usage_count
  from private_generation.authoring_usage_logs
  where idempotency_key = 'wave-c-test-idem-key-1';
  if v_usage_count <> 1 then
    raise exception 'Expected exactly 1 authoring_usage_logs row, got %', v_usage_count;
  end if;
end $$;

rollback;
