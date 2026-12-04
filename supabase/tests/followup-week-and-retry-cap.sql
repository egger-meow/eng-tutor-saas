-- LOCAL ONLY. Synthetic fixtures and all mutations roll back.
begin;
do $$
#variable_conflict use_variable
declare
  v_parent uuid := 'f1111111-1111-4111-8111-111111111111';
  v_child uuid := 'f2222222-2222-4222-8222-222222222222';
  v_test_child uuid := 'f2222222-2222-4222-8222-222222222223';
  v_w1_job uuid;
  v_w1_mat uuid := 'f3333333-3333-4333-8333-333333333331';
  v_w2_job uuid;
  v_w2_mat uuid;
  v_w3_job uuid;
  v_w3_mat uuid;
  v_test_mat uuid := 'f3333333-3333-4333-8333-333333333332';
  v_test_r1_job uuid;
  v_test_req_job uuid;
  v_retry_w2_job uuid := 'f4444444-4444-4444-8444-444444444441';
  v_retry_w1_job uuid := 'f4444444-4444-4444-8444-444444444442';
  v_stale_job uuid := 'f4444444-4444-4444-8444-444444444443';
  v_res jsonb;
  v_i integer;
  v_claimed integer;
begin
  if has_function_privilege('anon', 'private_generation.next_followup_material_week(uuid,text)', 'execute')
     or has_function_privilege('authenticated', 'private_generation.next_followup_material_week(uuid,text)', 'execute')
     or has_function_privilege('anon', 'private_generation.cancel_unsubmitted_test_cadence_siblings(uuid,uuid)', 'execute')
     or has_function_privilege('authenticated', 'private_generation.cancel_unsubmitted_test_cadence_siblings(uuid,uuid)', 'execute') then
    raise exception 'private_generation follow-up helpers exposed to client role';
  end if;

  insert into auth.users(id, email) values (v_parent, 'followup-week-retry@example.invalid');
  insert into public.profiles(id, display_name) values (v_parent, 'Synthetic parent') on conflict (id) do nothing;

  -- 1. Same-day / next-day Week 1 -> paid Week 2 -> same-day Week 3 collision test
  insert into public.children(id, parent_id, display_name, grade, grade_stage, is_active)
  values (v_child, v_parent, 'Synthetic student', 7, 'grade_7', true);

  select id into v_w1_job
  from public.generation_jobs
  where child_id = v_child and source_material_id is null;

  -- Week 1 onboarding sets material_week = local_date + 1; simulate Week 1 released early on that day.
  insert into public.materials(
    id, child_id, material_week, revision, rule_version, input_snapshot,
    student_pdf_path, parent_answer_pdf_path, canonical_source, generation_summary
  ) values (
    v_w1_mat, v_child, current_date + 1, 1, 'curriculum-rules/1.0.0', '{}'::jsonb,
    v_child::text || '/' || v_w1_job::text || '/student.pdf',
    v_child::text || '/' || v_w1_job::text || '/parent-answer.pdf',
    '{}'::jsonb, '{}'::jsonb
  );
  update public.generation_jobs
  set status = 'completed', material_id = v_w1_mat, completed_at = now(), lease_expires_at = null
  where id = v_w1_job;

  insert into public.student_material_submissions(material_id, child_id, answers, self_check, results, submitted_at)
  values (v_w1_mat, v_child, '{}'::jsonb, '[]'::jsonb, '[]'::jsonb, now());

  update public.subscriptions
  set provider = 'paddle', status = 'active', current_period_end = now() + interval '1 month'
  where child_id = v_child;

  perform set_config('request.jwt.claim.sub', v_parent::text, true);
  v_res := public.request_next_after_student_submission(v_w1_mat);
  if v_res->>'requested' <> 'true' then
    raise exception 'Week 2 follow-up request failed: %', v_res;
  end if;
  v_w2_job := (v_res->>'jobId')::uuid;

  if (select material_week from public.generation_jobs where id = v_w2_job) <> current_date + 2 then
    raise exception 'Week 2 material_week collided or did not advance past Week 1: %',
      (select material_week from public.generation_jobs where id = v_w2_job);
  end if;

  update public.generation_jobs
  set status = 'claimed', claimed_by = 'synthetic-author-w2', lease_expires_at = now() + interval '1 hour', attempt_count = 1
  where id = v_w2_job;

  v_w2_mat := public.worker_complete_generation_job(
    v_w2_job,
    'synthetic-author-w2',
    v_child::text || '/' || v_w2_job::text || '/student.pdf',
    v_child::text || '/' || v_w2_job::text || '/parent-answer.pdf',
    '{}'::jsonb,
    '{}'::jsonb,
    '2.12.0',
    '2.12.0',
    'synthetic-model'
  );
  if (select material_week from public.materials where id = v_w2_mat) <> current_date + 2 then
    raise exception 'Completed Week 2 material_week mismatch';
  end if;
  if not (select release_at <= now() and feedback_cutoff_at = generation_due_at from public.generation_jobs where id = v_w2_job) then
    raise exception 'Completed :feedback-next Week 2 job did not release immediately with preserved feedback_cutoff_at';
  end if;

  -- Cancel the automatic :r1 cadence job that worker_complete_generation_job schedules for test parity,
  -- or keep it and verify submit_feedback_and_request_next_material still advances past all existing materials/jobs.
  update public.materials set answer_unlock_requires_submission = false where id = v_w2_mat;
  v_res := public.submit_feedback_and_request_next_material(v_child, v_w2_mat, 3::smallint, 100);
  if v_res->>'requested' <> 'true' then
    raise exception 'Week 3 feedback request failed: %', v_res;
  end if;
  v_w3_job := (v_res->>'jobId')::uuid;

  if (select material_week from public.generation_jobs where id = v_w3_job) <= current_date + 2 then
    raise exception 'Week 3 material_week collided with Week 2: %',
      (select material_week from public.generation_jobs where id = v_w3_job);
  end if;

  update public.generation_jobs
  set status = 'claimed', claimed_by = 'synthetic-author-w3', lease_expires_at = now() + interval '1 hour', attempt_count = 1
  where id = v_w3_job;

  v_w3_mat := public.worker_complete_generation_job(
    v_w3_job,
    'synthetic-author-w3',
    v_child::text || '/' || v_w3_job::text || '/student.pdf',
    v_child::text || '/' || v_w3_job::text || '/parent-answer.pdf',
    '{}'::jsonb,
    '{}'::jsonb,
    '2.12.0',
    '2.12.0',
    'synthetic-model'
  );
  if v_w3_mat is null then
    raise exception 'Week 3 completion returned null';
  end if;

  -- 2. Internal-test :r1 sibling cancellation test
  insert into public.children(id, parent_id, display_name, grade, grade_stage, is_active, is_internal_test)
  values (v_test_child, v_parent, 'Synthetic internal', 7, 'grade_7', true, true);

  insert into public.materials(
    id, child_id, material_week, revision, rule_version, input_snapshot,
    student_pdf_path, parent_answer_pdf_path, canonical_source, generation_summary
  ) values (
    v_test_mat, v_test_child, current_date, 1, 'curriculum-rules/1.0.0', '{}'::jsonb,
    'synthetic/test-student.pdf', 'synthetic/test-parent.pdf', '{}'::jsonb, '{}'::jsonb
  );
  insert into public.student_material_submissions(material_id, child_id, answers, self_check, results, submitted_at)
  values (v_test_mat, v_test_child, '{}'::jsonb, '[]'::jsonb, '[]'::jsonb, now());

  insert into public.generation_jobs(
    child_id, material_week, rule_version, idempotency_key, status,
    scheduled_for, source_material_id, release_at, feedback_cutoff_at, generation_due_at
  ) values (
    v_test_child, current_date + 7, 'curriculum-rules/1.0.0',
    v_test_child::text || ':' || (current_date + 7)::text || ':r1', 'pending',
    now(), v_test_mat, now() + interval '7 days', now() + interval '5 days', now() + interval '6 days'
  ) returning id into v_test_r1_job;

  v_res := public.request_next_after_student_submission(v_test_mat);
  if v_res->>'requested' <> 'true' then
    raise exception 'Internal test request failed: %', v_res;
  end if;
  v_test_req_job := (v_res->>'jobId')::uuid;

  if not exists (
    select 1 from public.generation_jobs
    where id = v_test_r1_job and status = 'canceled' and error_code = 'SUPERSEDED_BY_EXPLICIT_REQUEST'
  ) then
    raise exception 'Unsubmitted internal-test :r1 sibling was not canceled';
  end if;
  if (select count(*) from public.generation_jobs where child_id = v_test_child and source_material_id = v_test_mat and status in ('pending', 'claimed')) <> 1 then
    raise exception 'Expected exactly 1 active follow-up job for internal-test source material';
  end if;

  -- 3. Week 2+ Finisher 5-attempt technical_failed cap test
  insert into public.generation_jobs(
    id, child_id, material_week, rule_version, idempotency_key, status,
    scheduled_for, attempt_count, max_attempts, claimed_by, lease_expires_at,
    source_material_id, release_at, feedback_cutoff_at, generation_due_at
  ) values (
    v_retry_w2_job, v_test_child, current_date + 20, 'curriculum-rules/1.0.0', 'retry-w2-cap-test:feedback-next', 'claimed',
    now(), 1, 5, 'synthetic-author', now() + interval '1 hour',
    v_test_mat, now() + interval '24 hours', now(), now()
  );
  insert into private_generation.curriculum_submissions(
    job_id, authoring_attempt, generation_worker_id, canonical_source, status
  ) values (
    v_retry_w2_job, 1, 'synthetic-author', '{}'::jsonb, 'pending'
  );

  for v_i in 1..5 loop
    select count(*) into v_claimed
    from public.worker_claim_curriculum_submissions('fin-retry-' || v_i::text, 25)
    where job_id = v_retry_w2_job;
    if v_claimed <> 1 then
      raise exception 'Finisher attempt % failed to claim job', v_i;
    end if;

    if not public.worker_finish_curriculum_submission(
      v_retry_w2_job, 1, 'fin-retry-' || v_i::text, 'technical_failed',
      'CURRICULUM_PIPELINE_FAILED', 'synthetic pipeline error #' || v_i::text, null
    ) then
      raise exception 'worker_finish_curriculum_submission failed on attempt %', v_i;
    end if;

    if v_i = 1 then
      if exists (
        select 1 from public.worker_claim_curriculum_submissions('fin-retry-1', 25)
        where job_id = v_retry_w2_job
      ) then
        raise exception 'Same processor_id reclaimed technical_failed job in same drain run';
      end if;
    end if;

    if v_i < 5 then
      if not exists (select 1 from public.generation_jobs where id = v_retry_w2_job and status = 'claimed') then
        raise exception 'Job transitioned out of claimed early at attempt %', v_i;
      end if;
    else
      if not exists (
        select 1 from public.generation_jobs
        where id = v_retry_w2_job and status = 'failed' and error_code = 'CURRICULUM_PIPELINE_FAILED'
      ) then
        raise exception 'Job did not transition to failed after 5 Finisher technical failures';
      end if;
    end if;
  end loop;

  if exists (
    select 1 from public.worker_claim_curriculum_submissions('fin-retry-6', 25)
    where job_id = v_retry_w2_job
  ) then
    raise exception 'Finisher claimed exhausted technical_failed job on 6th attempt';
  end if;
  if not exists (
    select 1 from private_generation.curriculum_submissions
    where job_id = v_retry_w2_job and authoring_attempt = 1 and status = 'technical_failed' and attempt_count = 5
  ) then
    raise exception 'Immutable curriculum_submissions audit row mutated unexpectedly';
  end if;

  -- 4. Week 1 Fast Publisher 5-attempt technical_failed cap test
  insert into public.generation_jobs(
    id, child_id, material_week, rule_version, idempotency_key, status,
    scheduled_for, attempt_count, max_attempts, claimed_by, lease_expires_at,
    source_material_id, release_at, feedback_cutoff_at, generation_due_at
  ) values (
    v_retry_w1_job, v_test_child, current_date + 21, 'curriculum-rules/1.0.0', 'retry-w1-cap-test', 'claimed',
    now(), 1, 5, 'synthetic-w1-author', now() + interval '1 hour',
    null, now() + interval '24 hours', now() - interval '24 hours', now()
  );
  insert into private_generation.curriculum_submissions(
    job_id, authoring_attempt, generation_worker_id, canonical_source, status
  ) values (
    v_retry_w1_job, 1, 'synthetic-w1-author', '{}'::jsonb, 'pending'
  );

  for v_i in 1..5 loop
    select count(*) into v_claimed
    from public.worker_claim_week1_fast_submissions('w1-retry-' || v_i::text, 25)
    where job_id = v_retry_w1_job;
    if v_claimed <> 1 then
      raise exception 'Week 1 Fast Publisher attempt % failed to claim job', v_i;
    end if;

    if not public.worker_fail_week1_fast_submission(
      v_retry_w1_job, 1, 'w1-retry-' || v_i::text,
      'WEEK1_FAST_PDF_RENDER_FAILED', 'synthetic week1 error #' || v_i::text, null, 'technical_failed'
    ) then
      raise exception 'worker_fail_week1_fast_submission failed on attempt %', v_i;
    end if;

    if v_i < 5 then
      if not exists (select 1 from public.generation_jobs where id = v_retry_w1_job and status = 'claimed') then
        raise exception 'Week 1 job transitioned out of claimed early at attempt %', v_i;
      end if;
    else
      if not exists (
        select 1 from public.generation_jobs
        where id = v_retry_w1_job and status = 'failed' and error_code = 'WEEK1_FAST_PDF_RENDER_FAILED'
      ) then
        raise exception 'Week 1 job did not transition to failed after 5 technical failures';
      end if;
    end if;
  end loop;

  if exists (
    select 1 from public.worker_claim_week1_fast_submissions('w1-retry-6', 25)
    where job_id = v_retry_w1_job
  ) then
    raise exception 'Week 1 Fast Publisher claimed exhausted technical_failed job on 6th attempt';
  end if;

  -- 5. Stale processing lease with attempt_count = 5 is expired to failed and not reclaimed
  insert into public.generation_jobs(
    id, child_id, material_week, rule_version, idempotency_key, status,
    scheduled_for, attempt_count, max_attempts, claimed_by, lease_expires_at,
    source_material_id, release_at, feedback_cutoff_at, generation_due_at
  ) values (
    v_stale_job, v_test_child, current_date + 22, 'curriculum-rules/1.0.0', 'stale-w2-cap-test:feedback-next', 'claimed',
    now(), 1, 5, 'synthetic-author', now() + interval '1 hour',
    v_test_mat, now() + interval '24 hours', now(), now()
  );
  insert into private_generation.curriculum_submissions(
    job_id, authoring_attempt, generation_worker_id, canonical_source, status,
    processor_id, processor_lease_expires_at, attempt_count
  ) values (
    v_stale_job, 1, 'synthetic-author', '{}'::jsonb, 'processing',
    'crashed-finisher', now() - interval '10 minutes', 5
  );

  if exists (
    select 1 from public.worker_claim_curriculum_submissions('fin-stale-check', 25)
    where job_id = v_stale_job
  ) then
    raise exception 'Stale processing submission at attempt_count=5 was reclaimed';
  end if;
  if not exists (
    select 1 from public.generation_jobs
    where id = v_stale_job and status = 'failed' and error_code = 'PUBLICATION_LEASE_EXHAUSTED'
  ) then
    raise exception 'Stale processing job at attempt_count=5 did not fail cleanly';
  end if;
end $$;
rollback;
