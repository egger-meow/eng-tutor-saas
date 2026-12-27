-- LOCAL ONLY. Synthetic fixtures, global claims and all mutations roll back.
begin;
do $$
#variable_conflict use_variable
declare
  fixture_terms_version constant text := '2026-12-20-v1';
  parent_id uuid := 'ea111111-1111-4111-8111-111111111111';
  child_id uuid := 'ea222222-2222-4222-8222-222222222222';
  sibling_id uuid := 'ea222222-2222-4222-8222-222222222223';
  material_id uuid := 'ea333333-3333-4333-8333-333333333333';
  first_job uuid; next_job uuid; result jsonb; original_capacity integer;
begin
  if exists(select 1 from public.enrollment_settings where key='default' and (free_pilot_enabled or free_pilot_ended_at is null)) then
    raise exception 'retired pilot remains active';
  end if;
  if has_table_privilege('authenticated','private_generation.pre_trial_cutover_jobs','insert')
    or has_function_privilege('authenticated','private_generation.has_followup_entitlement(uuid)','execute') then
    raise exception 'client can grant entitlement';
  end if;
  begin
    update public.enrollment_settings set free_pilot_enabled=true where key='default';
    raise exception 'pilot reopening allowed';
  exception when raise_exception then
    if sqlerrm not like 'The free pilot was replaced%' then raise; end if;
  end;

  select private_generation.locked_capacity_count() into original_capacity;
  insert into auth.users(id,email) values(parent_id,'first-packet-trial@example.invalid');
  insert into public.profiles(id,display_name) values(parent_id,'Synthetic trial parent') on conflict(id) do nothing;
  insert into public.children(id,parent_id,display_name,grade,grade_stage,is_active)
  values(child_id,parent_id,'Synthetic trial',7,'grade_7',true);
  select id into first_job from public.generation_jobs j where j.child_id=child_id and j.source_material_id is null;
  if first_job is null then raise exception 'first trial did not enqueue'; end if;
  update public.subscriptions s set current_period_end=now()-interval '40 days' where s.child_id=child_id;
  if not private_generation.has_generation_entitlement(first_job) then raise exception 'registration clock expired first packet'; end if;
  if private_generation.has_followup_entitlement(child_id) then raise exception 'beta trial authorizes follow-up'; end if;
  if private_generation.locked_capacity_count()<>original_capacity+1 then raise exception 'unfinished trial not counted'; end if;
  -- Even an old, unfinished first packet may convert at a full capacity boundary:
  -- checkout reserves the same child's seat rather than rejecting/double-counting it.
  begin
    update public.profiles set terms_version=fixture_terms_version where id=parent_id;
    update public.enrollment_settings set capacity=private_generation.locked_capacity_count(),founding_limit=least(founding_limit,private_generation.locked_capacity_count()) where key='default';
    select to_jsonb(checkout) into result from public.prepare_paddle_checkout_v2(
      parent_id,child_id,'standard_annual',fixture_terms_version) checkout;
    if result->>'checkout_allowed'<>'true' or result->>'capacity_claim_id' is null then
      raise exception 'trial checkout rejected its own reserved seat: %',result;
    end if;
    if private_generation.locked_capacity_count()<>original_capacity+1 then raise exception 'trial checkout counted seat twice'; end if;
    -- Current monthly checkout must still reserve capacity without a Founder discount.
    select to_jsonb(checkout) into result from public.prepare_paddle_checkout_v2(
      parent_id,child_id,'standard_monthly',fixture_terms_version) checkout;
    if result->>'checkout_allowed' is distinct from 'true' or result->>'capacity_claim_id' is null
      or result->>'founding_applies' is distinct from 'false' or result->>'founding_status' is distinct from 'none'
      or result->>'founding_claim_id' is not null
      or exists(select 1 from private_generation.founder_checkout_claims f where f.child_id=child_id) then
      raise exception 'new monthly checkout must reserve capacity without Founder allocation: %',result;
    end if;
    insert into public.children(id,parent_id,display_name,grade,grade_stage,is_active)
    values('ea222222-2222-4222-8222-222222222224',parent_id,'Synthetic waiting trial',7,'grade_7',true);
    if not exists(select 1 from public.waitlist w where w.child_id='ea222222-2222-4222-8222-222222222224' and w.status='waiting')
      or exists(select 1 from public.generation_jobs j where j.child_id='ea222222-2222-4222-8222-222222222224') then
      raise exception 'full capacity did not waitlist new trial without generation';
    end if;
    raise exception 'ROLLBACK_CHECKOUT_FIXTURE';
  exception when raise_exception then
    if sqlerrm<>'ROLLBACK_CHECKOUT_FIXTURE' then raise; end if;
  end;
  if not exists(select 1 from private_generation.claim_week1_fast_generation_jobs('chatgpt-week1-fast') j where j.id=first_job) then
    raise exception 'Week 1 lane cannot claim expired-clock trial';
  end if;
  update public.generation_jobs set status='pending',lease_expires_at=null,claimed_by=null where id=first_job;
  if not exists(select 1 from private_generation.claim_due_generation_jobs('synthetic-trial-author') j where j.id=first_job) then
    raise exception 'normal fallback cannot claim first trial';
  end if;

  insert into public.materials(id,child_id,material_week,revision,rule_version,input_snapshot,
    student_pdf_path,parent_answer_pdf_path,canonical_source,generation_summary)
  values(material_id,child_id,current_date-7,1,'weekly-material/2.0.0','{}',
    'synthetic/trial-student.pdf','synthetic/trial-parent.pdf','{}','{}');
  update public.generation_jobs set status='completed',material_id=material_id,completed_at=now() where id=first_job;
  insert into public.student_material_submissions(material_id,child_id,answers,self_check,results,submitted_at)
  values(material_id,child_id,'{}','[]','[]',now());
  perform set_config('request.jwt.claim.sub',parent_id::text,true);
  result:=public.get_student_material_submission(material_id);
  if private_study.get_student_material_submission_for_child(child_id, material_id) ? 'can_request_next' then
    raise exception 'child projection exposed parent entitlement';
  end if;
  if result->'can_request_next' is distinct from 'false'::jsonb then raise exception 'unpaid trial projection offers next packet'; end if;
  if private_generation.locked_capacity_count()<>original_capacity then raise exception 'completed unpaid trial holds capacity'; end if;

  begin
    perform public.request_next_after_student_submission(material_id);
    raise exception 'unpaid interactive follow-up allowed';
  exception when raise_exception then
    if sqlerrm<>'ACTIVE_ENTITLEMENT_REQUIRED' then raise; end if;
  end;
  result:=public.submit_feedback_and_request_next_material(child_id,material_id,3::smallint,100);
  if result->>'reason'<>'SUBSCRIPTION_REQUIRED' or result->>'feedbackSaved'<>'true' or result->>'requested'<>'false' then
    raise exception 'unpaid paper feedback did not save without a new job: %',result;
  end if;
  if not exists(select 1 from public.feedback f where f.material_id=material_id) then raise exception 'feedback lost'; end if;
  if exists(select 1 from public.material_generation_requests r where r.child_id=child_id) then raise exception 'unpaid request row inserted'; end if;

  -- Ordinary inserts cannot bypass request-time entitlement, even with a request row.
  insert into public.material_generation_requests(child_id,source_material_id,service_period_start,service_period_end)
  values(child_id,material_id,now(),now()+interval '1 month');
  begin
    insert into public.generation_jobs(child_id,material_week,rule_version,idempotency_key,source_material_id,
      scheduled_for,release_at,feedback_cutoff_at,generation_due_at)
    values(child_id,current_date,'synthetic','synthetic-unpaid-bypass',material_id,now(),now()+interval '24 hours',now(),now());
    raise exception 'unpaid job insertion allowed';
  exception when raise_exception then
    if sqlerrm<>'ACTIVE_ENTITLEMENT_REQUIRED' then raise; end if;
  end;
  delete from public.material_generation_requests r where r.child_id=child_id;

  update public.subscriptions s set provider='paddle',status='active',current_period_end=now()+interval '1 month'
    where s.child_id=child_id;
  if not private_generation.has_followup_entitlement(child_id) then raise exception 'paid entitlement denied'; end if;
  if public.get_student_material_submission(material_id)->'can_request_next' is distinct from 'true'::jsonb then
    raise exception 'paid projection did not refresh entitlement';
  end if;
  result:=public.request_next_after_student_submission(material_id);
  if result->>'requested'<>'true' then raise exception 'paid request denied: %',result; end if;
  next_job:=(result->>'jobId')::uuid;
  result:=public.request_next_after_student_submission(material_id);
  if result->>'alreadyRequested'<>'true' then raise exception 'request not idempotent'; end if;

  insert into public.children(id,parent_id,display_name,grade,grade_stage,is_active)
  values(sibling_id,parent_id,'Synthetic sibling',7,'grade_7',true);
  if private_generation.has_followup_entitlement(sibling_id) then raise exception 'sibling inherited paid entitlement'; end if;

  update public.subscriptions s set current_period_end=now()-interval '1 minute' where s.child_id=child_id;
  if private_generation.has_generation_entitlement(next_job) then raise exception 'expired paid job claim allowed'; end if;
  update public.subscriptions s set status='canceled' where s.child_id=child_id;
  if exists(select 1 from private_generation.claim_due_generation_jobs('synthetic-canceled-author') j where j.id=next_job) then
    raise exception 'canceled follow-up claimed';
  end if;
  -- Synthetic protected-job snapshot emulates an accepted pre-cutover request.
  insert into private_generation.pre_trial_cutover_jobs(job_id) values(next_job);
  if not private_generation.has_generation_entitlement(next_job) then raise exception 'accepted job lost entitlement'; end if;
  if not exists(select 1 from private_generation.claim_due_generation_jobs('synthetic-protected-author') j where j.id=next_job) then
    raise exception 'accepted pre-cutover job cannot finish';
  end if;
  perform set_config('request.jwt.claim.sub','ea444444-4444-4444-8444-444444444444',true);
  if public.get_student_material_submission(material_id) is not null then raise exception 'cross-parent projection exposed'; end if;
  begin
    perform public.request_next_after_student_submission(material_id);
    raise exception 'cross-parent request allowed';
  exception when raise_exception then
    if sqlerrm<>'SUBMISSION_NOT_FOUND' then raise; end if;
  end;
end $$;
rollback;
