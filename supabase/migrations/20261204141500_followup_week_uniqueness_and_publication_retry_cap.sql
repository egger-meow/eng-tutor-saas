-- Ensure follow-up generation jobs never collide with prior material_week values,
-- cap Finisher / Week 1 Fast Publisher technical_failed retries at 5 attempts,
-- and reconcile duplicate internal-test siblings and exhausted failures.

create or replace function private_generation.next_followup_material_week(
  p_child_id uuid,
  p_idempotency_key text default null
)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    (now() at time zone coalesce(
      (select c.timezone from public.children c where c.id = p_child_id),
      'Asia/Taipei'
    ))::date,
    coalesce(
      (select max(m.material_week) + 1 from public.materials m where m.child_id = p_child_id),
      '-infinity'::date
    ),
    coalesce(
      (
        select max(j.material_week) + 1
        from public.generation_jobs j
        where j.child_id = p_child_id
          and j.status in ('pending', 'claimed')
          and j.idempotency_key is distinct from p_idempotency_key
      ),
      '-infinity'::date
    )
  );
$$;

revoke all on function private_generation.next_followup_material_week(uuid, text) from public, anon, authenticated;
grant execute on function private_generation.next_followup_material_week(uuid, text) to service_role;

create or replace function private_generation.cancel_unsubmitted_test_cadence_siblings(
  p_child_id uuid,
  p_source_material_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_source_material_id is null then
    return;
  end if;

  if not exists (
    select 1 from public.children c
    where c.id = p_child_id and c.is_internal_test
  ) and not exists (
    select 1 from public.generation_test_mode_sessions s
    where s.child_id = p_child_id and s.is_enabled
  ) then
    return;
  end if;

  -- Preserve idempotency_key so generation_jobs_schedule_order_check stays valid.
  update public.generation_jobs j
  set status = 'canceled',
      claimed_by = null,
      lease_expires_at = null,
      error_code = 'SUPERSEDED_BY_EXPLICIT_REQUEST',
      error_message = 'Superseded by explicit parent next-material request for the same source material',
      updated_at = now()
  where j.child_id = p_child_id
    and j.source_material_id = p_source_material_id
    and j.status = 'pending'
    and j.attempt_count = 0
    and j.material_id is null
    and j.idempotency_key ~ '^[0-9a-f-]+:[0-9]{4}-[0-9]{2}-[0-9]{2}:r1$'
    and not exists (
      select 1 from private_generation.curriculum_submissions s
      where s.job_id = j.id
    );
end;
$$;

revoke all on function private_generation.cancel_unsubmitted_test_cadence_siblings(uuid, uuid) from public, anon, authenticated;
grant execute on function private_generation.cancel_unsubmitted_test_cadence_siblings(uuid, uuid) to service_role;

do $migration$
declare
  definition text;
  patched text;
begin
  definition := replace(pg_get_functiondef('public.request_next_after_student_submission(uuid)'::regprocedure), chr(13), '');
  if position('private_generation.next_followup_material_week(' in definition) = 0 then
    patched := replace(
      definition,
      '  insert into public.material_generation_requests(child_id,source_material_id,service_period_start,service_period_end)',
      '  perform private_generation.cancel_unsubmitted_test_cadence_siblings(v_child.id, p_material_id);' || chr(10) ||
      '  insert into public.material_generation_requests(child_id,source_material_id,service_period_start,service_period_end)'
    );
    if patched = definition then
      raise exception 'request_next_after_student_submission request insert anchor drifted';
    end if;
    definition := patched;

    patched := replace(
      definition,
      '(now() at time zone coalesce(v_child.timezone,''Asia/Taipei''))::date',
      'private_generation.next_followup_material_week(v_child.id,v_child.id::text||'':''||p_material_id::text||'':feedback-next'')'
    );
    if patched = definition then
      raise exception 'request_next_after_student_submission material_week anchor drifted';
    end if;
    execute patched;
  elsif position('private_generation.cancel_unsubmitted_test_cadence_siblings(' in definition) = 0 then
    raise exception 'request_next_after_student_submission missing cancel_unsubmitted_test_cadence_siblings';
  end if;

  definition := replace(pg_get_functiondef('public.submit_feedback_and_request_next_material(uuid,uuid,smallint,integer,text,text,text,text)'::regprocedure), chr(13), '');
  if position('private_generation.next_followup_material_week(' in definition) = 0 then
    patched := replace(
      definition,
      '  insert into public.material_generation_requests(child_id, source_material_id, service_period_start, service_period_end)',
      '  perform private_generation.cancel_unsubmitted_test_cadence_siblings(p_child_id, p_material_id);' || chr(10) ||
      '  insert into public.material_generation_requests(child_id, source_material_id, service_period_start, service_period_end)'
    );
    if patched = definition then
      raise exception 'submit_feedback_and_request_next_material request insert anchor drifted';
    end if;
    definition := patched;

    patched := replace(
      definition,
      '(now() at time zone coalesce(v_child.timezone, ''Asia/Taipei''))::date',
      'private_generation.next_followup_material_week(p_child_id, p_child_id::text || '':'' || p_material_id::text || '':feedback-next'')'
    );
    if patched = definition then
      raise exception 'submit_feedback_and_request_next_material material_week anchor drifted';
    end if;
    execute patched;
  elsif position('private_generation.cancel_unsubmitted_test_cadence_siblings(' in definition) = 0 then
    raise exception 'submit_feedback_and_request_next_material missing cancel_unsubmitted_test_cadence_siblings';
  end if;
end
$migration$;

alter table public.generation_jobs
drop constraint generation_jobs_schedule_order_check;

alter table public.generation_jobs
add constraint generation_jobs_schedule_order_check
check (
  (
    idempotency_key like '%:feedback-next'
    and feedback_cutoff_at = generation_due_at
    and (
      release_at = generation_due_at + interval '24 hours'
      or (
        status = 'completed'
        and release_at >= generation_due_at
        and release_at <= generation_due_at + interval '24 hours'
      )
    )
  )
  or
  (
    idempotency_key not like '%:feedback-next'
    and feedback_cutoff_at = release_at - interval '48 hours'
    and generation_due_at = release_at - interval '24 hours'
  )
);

create or replace function public.worker_complete_generation_job(
  job_id uuid,
  worker_id text,
  student_pdf_path text,
  parent_answer_pdf_path text,
  canonical_source jsonb,
  generation_summary jsonb,
  prompt_version text,
  generator_version text,
  model_name text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  claimed_job public.generation_jobs%rowtype;
  replacement_job private_generation.material_replacement_jobs%rowtype;
  v_completed_material_id uuid;
  expected_prefix text;
  effective_release_at timestamptz;
  next_release_at timestamptz;
  next_material_week date;
  child_tz text;
begin
  if $1 is null then raise exception 'job_id is required'; end if;
  if $2 is null or char_length($2) < 3 then raise exception 'worker_id is required'; end if;

  select generation_job.* into claimed_job
  from public.generation_jobs as generation_job
  where generation_job.id = $1
  for update;

  if claimed_job.status = 'completed' then
    return claimed_job.material_id;
  end if;

  if claimed_job.id is null
    or claimed_job.status <> 'claimed'
    or claimed_job.claimed_by <> $2
    or claimed_job.lease_expires_at <= now() then
    raise exception 'job is not actively claimed by this worker';
  end if;

  select replacement.* into replacement_job
  from private_generation.material_replacement_jobs as replacement
  where replacement.job_id = claimed_job.id
  for update;

  expected_prefix := claimed_job.child_id::text || '/' || claimed_job.id::text || '/';
  if $3 <> expected_prefix || 'student.pdf'
    or $4 <> expected_prefix || 'parent-answer.pdf' then
    raise exception 'artifact paths do not match the claimed job';
  end if;

  select coalesce(child.timezone, 'Asia/Taipei') into child_tz
  from public.children as child
  where child.id = claimed_job.child_id and child.is_active;

  if replacement_job.job_id is not null then
    select least(coalesce(max(source_job.release_at), now()), now())
    into effective_release_at
    from public.generation_jobs as source_job
    where source_job.material_id = replacement_job.source_material_id;
  else
    effective_release_at := case
      when claimed_job.source_material_id is null
        or claimed_job.idempotency_key like '%:feedback-next'
        then least(coalesce(claimed_job.release_at, now()), now())
      else claimed_job.release_at
    end;
  end if;

  insert into public.materials (
    child_id, material_week, revision, rule_version, input_snapshot,
    student_pdf_path, parent_answer_pdf_path, generation_summary,
    canonical_source, prompt_version, generator_version, model_name
  ) values (
    claimed_job.child_id,
    claimed_job.material_week,
    case when replacement_job.job_id is null then 1 else replacement_job.target_revision end,
    claimed_job.rule_version,
    jsonb_build_object(
      'sourceMaterialId', claimed_job.source_material_id,
      'feedbackCutoffAt', claimed_job.feedback_cutoff_at,
      'feedbackMissing', claimed_job.feedback_missing,
      'replacementForMaterialId', replacement_job.source_material_id,
      'replacementRevision', replacement_job.target_revision
    ),
    $3, $4, $6,
    $5, $7, $8, $9
  ) returning id into v_completed_material_id;

  update public.generation_jobs as generation_job
  set status = 'completed', material_id = v_completed_material_id,
      release_at = effective_release_at,
      feedback_cutoff_at = case
        when claimed_job.idempotency_key like '%:feedback-next'
          then claimed_job.feedback_cutoff_at
        else effective_release_at - interval '48 hours'
      end,
      generation_due_at = case
        when claimed_job.idempotency_key like '%:feedback-next'
          then claimed_job.generation_due_at
        else effective_release_at - interval '24 hours'
      end,
      completed_at = now(), lease_expires_at = null,
      error_code = null, error_message = null
  where generation_job.id = claimed_job.id;

  if replacement_job.job_id is not null then
    update private_generation.material_replacement_jobs as replacement
    set completed_material_id = v_completed_material_id,
        completed_at = now()
    where replacement.job_id = claimed_job.id;
    return v_completed_material_id;
  end if;

  next_release_at := greatest(
    effective_release_at + interval '7 days',
    ((now() at time zone coalesce(child_tz, 'Asia/Taipei'))::date + 1)::timestamp at time zone coalesce(child_tz, 'Asia/Taipei')
  );
  next_material_week := (next_release_at at time zone coalesce(child_tz, 'Asia/Taipei'))::date;

  insert into public.generation_jobs (
    child_id, material_week, rule_version, idempotency_key, status,
    scheduled_for, source_material_id, release_at,
    feedback_cutoff_at, generation_due_at
  ) values (
    claimed_job.child_id,
    next_material_week,
    claimed_job.rule_version,
    claimed_job.child_id::text || ':' || next_material_week::text || ':r1',
    'pending', now(), v_completed_material_id,
    next_release_at,
    next_release_at - interval '48 hours',
    next_release_at - interval '24 hours'
  ) on conflict (idempotency_key) do nothing;

  update public.children as child
  set next_generation_at = next_release_at - interval '24 hours'
  where child.id = claimed_job.child_id;

  return v_completed_material_id;
end;
$$;

revoke all on function public.worker_complete_generation_job(uuid, text, text, text, jsonb, jsonb, text, text, text)
from public, anon, authenticated;
grant execute on function public.worker_complete_generation_job(uuid, text, text, text, jsonb, jsonb, text, text, text)
to service_role;

create or replace function public.worker_claim_curriculum_submissions(
  processor_id text,
  claim_limit integer default 5
)
returns table (
  job_id uuid,
  authoring_attempt integer,
  generation_worker_id text,
  canonical_source jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if processor_id is null or char_length(processor_id) < 3 then
    raise exception 'processor_id is required';
  end if;
  if claim_limit < 1 or claim_limit > 25 then
    raise exception 'claim_limit must be between 1 and 25';
  end if;

  with exhausted as (
    update private_generation.curriculum_submissions as submission
    set status = 'technical_failed',
        processed_at = now(),
        processor_lease_expires_at = null,
        error_code = coalesce(nullif(submission.error_code, ''), 'PUBLICATION_LEASE_EXHAUSTED'),
        error_message = coalesce(nullif(submission.error_message, ''), 'Publication processor lease expired after maximum retry attempts'),
        updated_at = now()
    from public.generation_jobs as job
    where job.id = submission.job_id
      and job.source_material_id is not null
      and job.status in ('claimed', 'completed')
      and submission.status = 'processing'
      and submission.processor_lease_expires_at < now()
      and submission.attempt_count >= 5
    returning submission.job_id, submission.authoring_attempt, submission.error_code, submission.error_message
  ), fail_outbox as (
    update private_generation.week1_publish_outbox as outbox
    set status = 'failed',
        last_error_code = left(exhausted.error_code, 100),
        processing_lease_expires_at = null,
        updated_at = now()
    from exhausted
    where outbox.job_id = exhausted.job_id
      and outbox.authoring_attempt = exhausted.authoring_attempt
  )
  update public.generation_jobs as job
  set status = 'failed',
      claimed_by = null,
      lease_expires_at = null,
      error_code = left(exhausted.error_code, 100),
      error_message = left(exhausted.error_message, 2000),
      updated_at = now()
  from exhausted
  where job.id = exhausted.job_id
    and job.status = 'claimed'
    and job.attempt_count = exhausted.authoring_attempt
    and job.material_id is null;

  return query
  with selected as (
    select submission.job_id, submission.authoring_attempt
    from private_generation.curriculum_submissions as submission
    join public.generation_jobs as job on job.id = submission.job_id
    where job.source_material_id is not null
      and (
        submission.status = 'pending'
        or (
          submission.status = 'technical_failed'
          and coalesce(submission.error_code, '') <> 'RELEASE_MISMATCH'
          and submission.processor_id is distinct from $1
          and submission.attempt_count < 5
        )
        or (
          submission.status = 'processing'
          and submission.processor_lease_expires_at < now()
          and submission.attempt_count < 5
        )
      )
      and job.status in ('claimed', 'completed')
    order by submission.submitted_at, submission.job_id, submission.authoring_attempt
    for update of submission skip locked
    limit claim_limit
  ), renewed_jobs as (
    update public.generation_jobs as job
    set lease_expires_at = case
      when job.status = 'claimed' then now() + interval '45 minutes'
      else job.lease_expires_at
    end
    from selected
    where job.id = selected.job_id
    returning job.id
  )
  update private_generation.curriculum_submissions as submission
  set status = 'processing',
      processor_id = $1,
      processor_lease_expires_at = now() + interval '30 minutes',
      attempt_count = submission.attempt_count + 1,
      publication_path = 'normal_finisher',
      updated_at = now()
  from selected
  where submission.job_id = selected.job_id
    and submission.authoring_attempt = selected.authoring_attempt
    and exists (select 1 from renewed_jobs where renewed_jobs.id = selected.job_id)
  returning submission.job_id, submission.authoring_attempt,
    submission.generation_worker_id, submission.canonical_source;
end;
$$;

revoke all on function public.worker_claim_curriculum_submissions(text, integer) from public, anon, authenticated;
grant execute on function public.worker_claim_curriculum_submissions(text, integer) to service_role;

comment on function public.worker_claim_curriculum_submissions(text, integer)
is 'Week 2+ Finisher claim. Week 1 remains on the Fast Publisher path; caps technical_failed and stale processing retries at 5 attempts.';

create or replace function public.worker_claim_week1_fast_submissions(
  processor_id text,
  claim_limit integer default 5
)
returns table (
  job_id uuid,
  authoring_attempt integer,
  generation_worker_id text,
  canonical_source jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if processor_id is null or char_length(processor_id) < 3 then
    raise exception 'processor_id is required';
  end if;
  if claim_limit < 1 or claim_limit > 25 then
    raise exception 'claim_limit must be between 1 and 25';
  end if;

  with exhausted as (
    update private_generation.curriculum_submissions as submission
    set status = 'technical_failed',
        processed_at = now(),
        processor_lease_expires_at = null,
        error_code = coalesce(nullif(submission.error_code, ''), 'PUBLICATION_LEASE_EXHAUSTED'),
        error_message = coalesce(nullif(submission.error_message, ''), 'Week 1 publication processor lease expired after maximum retry attempts'),
        updated_at = now()
    from public.generation_jobs as job
    where job.id = submission.job_id
      and job.source_material_id is null
      and job.material_id is null
      and job.status = 'claimed'
      and job.claimed_by = submission.generation_worker_id
      and submission.status = 'processing'
      and submission.processor_lease_expires_at < now()
      and submission.attempt_count >= 5
    returning submission.job_id, submission.authoring_attempt, submission.error_code, submission.error_message
  ), fail_outbox as (
    update private_generation.week1_publish_outbox as outbox
    set status = 'failed',
        last_error_code = left(exhausted.error_code, 100),
        processing_lease_expires_at = null,
        updated_at = now()
    from exhausted
    where outbox.job_id = exhausted.job_id
      and outbox.authoring_attempt = exhausted.authoring_attempt
  )
  update public.generation_jobs as job
  set status = 'failed',
      claimed_by = null,
      lease_expires_at = null,
      error_code = left(exhausted.error_code, 100),
      error_message = left(exhausted.error_message, 2000),
      updated_at = now()
  from exhausted
  where job.id = exhausted.job_id
    and job.status = 'claimed'
    and job.attempt_count = exhausted.authoring_attempt
    and job.material_id is null;

  return query
  with selected as (
    select submission.job_id, submission.authoring_attempt
    from private_generation.curriculum_submissions as submission
    join public.generation_jobs as job on job.id = submission.job_id
    where job.source_material_id is null
      and job.material_id is null
      and job.status = 'claimed'
      and job.claimed_by = submission.generation_worker_id
      and (
        submission.status = 'pending'
        or (
          submission.status = 'technical_failed'
          and coalesce(submission.error_code, '') <> 'RELEASE_MISMATCH'
          and submission.processor_id is distinct from $1
          and submission.attempt_count < 5
        )
        or (
          submission.status = 'processing'
          and submission.processor_lease_expires_at < now()
          and submission.attempt_count < 5
        )
      )
    order by submission.submitted_at, submission.job_id, submission.authoring_attempt
    for update of submission skip locked
    limit claim_limit
  ), renewed_jobs as (
    update public.generation_jobs as job
    set lease_expires_at = now() + interval '2 hours'
    from selected
    where job.id = selected.job_id
    returning job.id
  )
  update private_generation.curriculum_submissions as submission
  set status = 'processing',
      processor_id = $1,
      publication_path = 'week1_fast',
      processor_lease_expires_at = now() + interval '30 minutes',
      attempt_count = submission.attempt_count + 1,
      updated_at = now()
  from selected
  where submission.job_id = selected.job_id
    and submission.authoring_attempt = selected.authoring_attempt
    and exists (select 1 from renewed_jobs where renewed_jobs.id = selected.job_id)
  returning submission.job_id, submission.authoring_attempt,
    submission.generation_worker_id, submission.canonical_source;
end;
$$;

revoke all on function public.worker_claim_week1_fast_submissions(text, integer) from public, anon, authenticated;
grant execute on function public.worker_claim_week1_fast_submissions(text, integer) to service_role;

comment on function public.worker_claim_week1_fast_submissions(text, integer)
is 'Claims eligible Week 1 curriculum submissions for Fast Publisher processing; caps technical_failed and stale processing retries at 5 attempts.';

create or replace function public.worker_finish_curriculum_submission(
  job_id uuid,
  authoring_attempt integer,
  processor_id text,
  outcome text,
  error_code text default null,
  error_message text default null,
  failure_evidence jsonb default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_submission_attempts integer;
begin
  if outcome not in ('completed', 'quality_rejected', 'technical_failed') then
    raise exception 'invalid curriculum submission outcome';
  end if;
  if failure_evidence is not null and jsonb_typeof(failure_evidence) <> 'object' then
    raise exception 'failure_evidence must be an object';
  end if;

  update private_generation.curriculum_submissions as submission
  set status = outcome,
      processed_at = now(),
      processor_lease_expires_at = null,
      publication_path = 'normal_finisher',
      error_code = left($5, 100),
      error_message = left($6, 2000),
      failure_evidence = $7,
      updated_at = now()
  where submission.job_id = $1 and submission.authoring_attempt = $2
    and submission.status = 'processing' and submission.processor_id = $3
  returning submission.attempt_count into v_submission_attempts;
  if not found then return false; end if;

  if outcome = 'completed' then
    update private_generation.week1_publish_outbox as outbox
    set status = 'sent',
        sent_at = coalesce(outbox.sent_at, now()),
        processing_lease_expires_at = null,
        last_error_code = null,
        updated_at = now()
    where outbox.job_id = $1 and outbox.authoring_attempt = $2;
  elsif outcome in ('quality_rejected', 'technical_failed') then
    update private_generation.week1_publish_outbox as outbox
    set status = 'failed',
        last_error_code = left($5, 100),
        processing_lease_expires_at = null,
        updated_at = now()
    where outbox.job_id = $1 and outbox.authoring_attempt = $2;
  end if;

  if outcome = 'quality_rejected' then
    update public.generation_jobs as job
    set status = case when job.attempt_count < job.max_attempts then 'pending'::public.generation_job_status else 'failed'::public.generation_job_status end,
        claimed_by = null,
        lease_expires_at = null,
        scheduled_for = least(job.scheduled_for, now()),
        error_code = case when job.attempt_count < job.max_attempts then left($5, 100) else 'HUMAN_REVIEW_REQUIRED' end,
        error_message = left($6, 2000)
    where job.id = $1 and job.status = 'claimed' and job.attempt_count = $2;
  elsif outcome = 'technical_failed' and $5 = 'RELEASE_MISMATCH' then
    update public.generation_jobs as job
    set status = case when job.attempt_count < job.max_attempts then 'pending'::public.generation_job_status else 'failed'::public.generation_job_status end,
        claimed_by = null,
        lease_expires_at = null,
        scheduled_for = least(job.scheduled_for, now()),
        error_code = 'RELEASE_MISMATCH',
        error_message = left($6, 2000)
    where job.id = $1 and job.status = 'claimed' and job.attempt_count = $2;
  elsif outcome = 'technical_failed' and v_submission_attempts >= 5 then
    update public.generation_jobs as job
    set status = 'failed'::public.generation_job_status,
        claimed_by = null,
        lease_expires_at = null,
        error_code = coalesce(nullif(left($5, 100), ''), 'PUBLICATION_RETRIES_EXHAUSTED'),
        error_message = left($6, 2000)
    where job.id = $1
      and job.status = 'claimed'
      and job.attempt_count = $2
      and job.material_id is null;
  end if;
  return true;
end;
$$;

revoke all on function public.worker_finish_curriculum_submission(uuid, integer, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.worker_finish_curriculum_submission(uuid, integer, text, text, text, text, jsonb) to service_role;

comment on function public.worker_finish_curriculum_submission(uuid, integer, text, text, text, text, jsonb)
is 'Atomically records curriculum submission completion or failure, updates publication path, resolves publish outbox, and fails jobs after 5 technical publication attempts.';

create or replace function public.worker_fail_week1_fast_submission(
  p_job_id uuid,
  p_authoring_attempt integer,
  p_processor_id text,
  p_error_code text,
  p_error_message text,
  p_failure_evidence jsonb default null,
  p_outcome text default 'technical_failed'
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_submission_attempts integer;
begin
  if p_outcome not in ('technical_failed', 'quality_rejected') then
    raise exception 'invalid failure outcome: %', p_outcome;
  end if;

  update private_generation.curriculum_submissions
  set status = p_outcome,
      processor_lease_expires_at = null,
      error_code = left(coalesce(p_error_code, 'WEEK1_FAST_PUBLISH_FAILED'), 100),
      error_message = left(coalesce(p_error_message, 'Week 1 fast publication failed'), 2000),
      failure_evidence = coalesce(p_failure_evidence, failure_evidence),
      processed_at = now(),
      updated_at = now()
  where job_id = p_job_id
    and authoring_attempt = p_authoring_attempt
    and status = 'processing'
    and processor_id = p_processor_id
  returning attempt_count into v_submission_attempts;

  if not found then
    return false;
  end if;

  update private_generation.week1_publish_outbox
  set status = 'failed',
      last_error_code = left(coalesce(p_error_code, 'WEEK1_FAST_PUBLISH_FAILED'), 100),
      processing_lease_expires_at = null,
      updated_at = now()
  where job_id = p_job_id and authoring_attempt = p_authoring_attempt;

  if p_outcome = 'quality_rejected' then
    update public.generation_jobs as job
    set status = case when job.attempt_count < job.max_attempts then 'pending'::public.generation_job_status else 'failed'::public.generation_job_status end,
        claimed_by = null,
        lease_expires_at = null,
        scheduled_for = least(job.scheduled_for, now()),
        error_code = case when job.attempt_count < job.max_attempts then left(p_error_code, 100) else 'HUMAN_REVIEW_REQUIRED' end,
        error_message = left(p_error_message, 2000)
    where job.id = p_job_id and job.status = 'claimed' and job.attempt_count = p_authoring_attempt;
  elsif p_outcome = 'technical_failed' and coalesce(p_error_code, '') = 'RELEASE_MISMATCH' then
    update public.generation_jobs as job
    set status = case when job.attempt_count < job.max_attempts then 'pending'::public.generation_job_status else 'failed'::public.generation_job_status end,
        claimed_by = null,
        lease_expires_at = null,
        scheduled_for = least(job.scheduled_for, now()),
        error_code = 'RELEASE_MISMATCH',
        error_message = left(p_error_message, 2000)
    where job.id = p_job_id and job.status = 'claimed' and job.attempt_count = p_authoring_attempt;
  elsif p_outcome = 'technical_failed' and v_submission_attempts >= 5 then
    update public.generation_jobs as job
    set status = 'failed'::public.generation_job_status,
        claimed_by = null,
        lease_expires_at = null,
        error_code = coalesce(nullif(left(p_error_code, 100), ''), 'WEEK1_FAST_PUBLISH_FAILED'),
        error_message = left(coalesce(p_error_message, 'Week 1 fast publication failed'), 2000)
    where job.id = p_job_id
      and job.status = 'claimed'
      and job.attempt_count = p_authoring_attempt
      and job.material_id is null;
  end if;

  return true;
end;
$$;

revoke all on function public.worker_fail_week1_fast_submission(uuid, integer, text, text, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.worker_fail_week1_fast_submission(uuid, integer, text, text, text, jsonb, text) to service_role;

comment on function public.worker_fail_week1_fast_submission(uuid, integer, text, text, text, jsonb, text)
is 'Records a failure for an actively leased Week 1 fast publisher submission and fails the job after 5 technical publication attempts.';

-- Relational cleanup for superseded internal-test duplicates and exhausted technical failures.
-- Immutable curriculum_submissions rows and idempotency_key values are preserved untouched.
update public.generation_jobs as dup
set status = 'canceled',
    claimed_by = null,
    lease_expires_at = null,
    error_code = coalesce(dup.error_code, 'SUPERSEDED_BY_COMPLETED_SIBLING'),
    error_message = coalesce(dup.error_message, 'Superseded because another job for the same source material already completed'),
    updated_at = now()
from public.children as c
where c.id = dup.child_id
  and c.is_internal_test = true
  and dup.material_id is null
  and dup.status in ('pending', 'claimed')
  and dup.source_material_id is not null
  and dup.idempotency_key not like 'quality-replacement:%'
  and exists (
    select 1
    from public.generation_jobs as completed_sib
    where completed_sib.child_id = dup.child_id
      and completed_sib.source_material_id = dup.source_material_id
      and completed_sib.id <> dup.id
      and completed_sib.status = 'completed'
      and completed_sib.material_id is not null
      and completed_sib.idempotency_key not like 'quality-replacement:%'
  );

update public.generation_jobs as cadence
set status = 'canceled',
    claimed_by = null,
    lease_expires_at = null,
    error_code = coalesce(cadence.error_code, 'SUPERSEDED_BY_EXPLICIT_REQUEST'),
    error_message = coalesce(cadence.error_message, 'Superseded by explicit parent next-material request for the same source material'),
    updated_at = now()
from public.children as c
where c.id = cadence.child_id
  and c.is_internal_test = true
  and cadence.material_id is null
  and cadence.status = 'pending'
  and cadence.attempt_count = 0
  and cadence.source_material_id is not null
  and cadence.idempotency_key ~ '^[0-9a-f-]+:[0-9]{4}-[0-9]{2}-[0-9]{2}:r1$'
  and not exists (
    select 1 from private_generation.curriculum_submissions as sub
    where sub.job_id = cadence.id
  )
  and exists (
    select 1
    from public.generation_jobs as explicit_req
    where explicit_req.child_id = cadence.child_id
      and explicit_req.source_material_id = cadence.source_material_id
      and explicit_req.id <> cadence.id
      and explicit_req.status in ('pending', 'claimed')
      and explicit_req.idempotency_key like '%:feedback-next'
  );

update public.generation_jobs as job
set status = 'failed',
    claimed_by = null,
    lease_expires_at = null,
    error_code = coalesce(nullif(left(sub.error_code, 100), ''), 'PUBLICATION_RETRIES_EXHAUSTED'),
    error_message = left(sub.error_message, 2000),
    updated_at = now()
from private_generation.curriculum_submissions as sub
where sub.job_id = job.id
  and sub.authoring_attempt = job.attempt_count
  and job.status = 'claimed'
  and job.material_id is null
  and sub.status = 'technical_failed'
  and coalesce(sub.error_code, '') <> 'RELEASE_MISMATCH'
  and sub.attempt_count >= 5;
