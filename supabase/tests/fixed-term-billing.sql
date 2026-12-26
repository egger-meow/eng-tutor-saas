-- Local rollback-only synthetic contracts.
begin;
do $$
declare
  owner_id uuid := gen_random_uuid();
  kid uuid := gen_random_uuid();
  sibling uuid := gen_random_uuid();
  order_info jsonb;
  oid text;
  other_order text;
  first_paid timestamptz := now()-interval '65 days';
  paid timestamptz := first_paid;
  before_count integer;
  today date := (now() at time zone 'Asia/Taipei')::date;
begin
  if has_function_privilege('authenticated','public.prepare_billing_order(uuid,uuid,text,text)','execute')
     or has_function_privilege('anon','public.record_billing_payment(text,text,text,integer,text,integer,timestamptz,text)','execute')
     or has_table_privilege('authenticated','private_generation.billing_orders','select')
     or has_function_privilege('service_role','public.prepare_paddle_checkout_v2(uuid,uuid,text,text)','execute') then
    raise exception 'billing permissions';
  end if;
  insert into auth.users(id,email) values(owner_id,owner_id::text||'@example.invalid');
  insert into public.profiles(id,display_name) values(owner_id,'Billing fixture') on conflict(id) do nothing;
  insert into public.children(id,parent_id,display_name,grade,grade_stage,is_active)
    values(kid,owner_id,'First',7,'grade_7',true),(sibling,owner_id,'Second',7,'grade_7',true);
  begin
    perform public.prepare_billing_order(owner_id,kid,'monthly','tw-20261226-v1');
    raise exception 'missing consent accepted';
  exception when raise_exception then if sqlerrm<>'legal_acceptance_required' then raise; end if; end;
  update public.profiles set terms_version='2026-12-26-v1',privacy_version='2026-12-26-v1',legal_accepted_at=now() where id=owner_id;
  begin
    perform public.prepare_billing_order(gen_random_uuid(),kid,'monthly','tw-20261226-v1');
    raise exception 'cross parent accepted';
  exception when raise_exception then if sqlerrm<>'child_unavailable' then raise; end if; end;
  update private_generation.billing_sales set enabled=false;
  begin
    perform public.begin_newebpay_checkout(owner_id,kid,'monthly','tw-20261226-v1','2026-12-26-v1',today);
    raise exception 'sales pause ignored';
  exception when raise_exception then if sqlerrm<>'sales_paused' then raise; end if; end;
  if exists(select 1 from private_generation.billing_orders where child_id=kid)
     or has_table_privilege('authenticated','private_generation.billing_sales','update') then
    raise exception 'paused checkout changed state or can be reopened by parent'; end if;
  update private_generation.billing_sales set enabled=true;
  before_count := private_generation.locked_capacity_count();
  order_info:=public.prepare_billing_order(owner_id,kid,'monthly','tw-20261226-v1');
  oid:=order_info->>'order_id';
  if oid is null or (order_info->>'total_twd')::integer<>897 or order_info<>public.prepare_billing_order(owner_id,kid,'monthly','tw-20261226-v1')
    or private_generation.has_followup_entitlement(kid) or private_generation.locked_capacity_count()<>before_count then
    raise exception 'pending order changed entitlement or capacity';
  end if;
  if has_function_privilege('authenticated','public.newebpay_termination(uuid,uuid,text,text)','execute')
     or has_function_privilege('anon','public.begin_newebpay_checkout(uuid,uuid,text,text,text,date)','execute')
     or has_function_privilege('authenticated','public.receive_newebpay_payment(text,text,text,text,integer,integer,integer,timestamptz,text)','execute')
     then raise exception 'B1 permissions'; end if;
  begin
    perform public.begin_newebpay_checkout(owner_id,kid,'monthly','tw-20261226-v1','2026-12-26-v1',today-1);
    raise exception 'stale order date';
  exception when raise_exception then if sqlerrm<>'refresh_offer' then raise; end if; end;
  order_info:=public.begin_newebpay_checkout(owner_id,kid,'monthly','tw-20261226-v1','2026-12-26-v1',today);
  begin
    perform public.begin_newebpay_checkout(owner_id,kid,'monthly','tw-20261226-v1','2026-12-26-v1',today);
    raise exception 'duplicate checkout accepted';
  exception when raise_exception then if sqlerrm<>'payment_pending' then raise; end if; end;
  begin
    perform public.receive_newebpay_payment(oid,'n',order_info->>'return_key','wrong',1,299,3,now(),'mandate');
    raise exception 'cross-channel key accepted';
  exception when raise_exception then if sqlerrm<>'unknown_callback' then raise; end if; end;
  -- Replay three calendar months of payments without changing the server clock.
  update private_generation.billing_orders set created_at=first_paid,accepted_at=first_paid where id=oid;
  begin
    perform public.record_billing_payment(oid,'bad','t0',1,'TWD',149,paid,'agreement');
    raise exception 'wrong amount';
  exception when raise_exception then if sqlerrm<>'payment_mismatch' then raise; end if; end;
  begin
    perform public.record_billing_payment(oid,'out','t2',2,'TWD',299,paid,'agreement');
    raise exception 'payment out of order';
  exception when raise_exception then if sqlerrm<>'payment_out_of_sequence' then raise; end if; end;
  for i in 1..3 loop
    if i=2 then
      -- A submission after purchase must not start work on a later charge.
      insert into public.materials(id,child_id,material_week,revision,rule_version,input_snapshot,
        student_pdf_path,parent_answer_pdf_path,canonical_source)
        values(kid,kid,current_date,1,'1.0.0','{}',kid||'-s.pdf',kid||'-p.pdf','{"metadata":{"weekNumber":1}}');
      insert into public.student_material_submissions(material_id,child_id,answers,self_check,results,submitted_via)
        values(kid,kid,'{}','[]','[]','study_desk');
    end if;
    if public.receive_newebpay_payment(oid,'n',order_info->>'notify_key','t'||i,i,299,3,paid,'agreement')<>'applied' then raise exception 'payment'; end if;
    if public.receive_newebpay_payment(oid,'n',order_info->>'notify_key','t'||i,i,299,3,paid,'agreement')<>'duplicate' then raise exception 'duplicate'; end if;
    if private_generation.has_followup_entitlement(kid)<>(i=3) or private_generation.has_followup_entitlement(sibling) then
      raise exception 'period or sibling isolation';
    end if;
    if i=1 then
      begin
        perform public.record_billing_payment(oid,'early','early',2,'TWD',299,paid+interval '1 minute','agreement');
        raise exception 'premature installment';
      exception when raise_exception then if sqlerrm<>'payment_out_of_sequence' then raise; end if; end;
    end if;
    paid:=((first_paid at time zone 'Asia/Taipei')+make_interval(months=>i)) at time zone 'Asia/Taipei';
  end loop;
  begin
    perform public.record_billing_payment(oid,'e4','t4',4,'TWD',299,now(),'agreement');
    raise exception 'fourth charge';
  exception when raise_exception then if sqlerrm<>'payment_mismatch' then raise; end if; end;
  if exists(select 1 from public.material_generation_requests where child_id=kid) then
    raise exception 'later charge started an unexpected follow-up';
  end if;
  if (select count(*) from private_generation.billing_transactions where order_id=oid)<>3 then raise exception 'wrong count'; end if;
  order_info:=public.prepare_billing_order(owner_id,sibling,'annual','tw-20261226-v1');
  other_order:=order_info->>'order_id';
  if order_info->>'total_twd'<>'2190' or order_info->>'periods'<>'1' then raise exception 'annual contract'; end if;
  order_info:=public.begin_newebpay_checkout(owner_id,sibling,'annual','tw-20261226-v1','2026-12-26-v1',today);
  begin
    perform public.receive_newebpay_payment(other_order,'r',order_info->>'return_key','annual',1,2190,1,now(),null);
    raise exception 'redirect granted access';
  exception when raise_exception then if sqlerrm<>'unknown_callback' then raise; end if; end;
  if public.receive_newebpay_payment(other_order,'n',order_info->>'notify_key','annual',1,2190,1,now(),null)<>'applied'
    then raise exception 'annual payment rejected'; end if;
  if not exists(select 1 from public.subscriptions where child_id=sibling and not auto_renew
    and current_period_end>now()+interval '364 days') then raise exception 'annual term'; end if;
  update public.subscriptions set current_period_end=null where child_id=kid;
  if private_generation.has_followup_entitlement(kid) then raise exception 'unbounded entitlement'; end if;
  update public.subscriptions set current_period_end=now() where child_id=kid;
  if private_generation.has_followup_entitlement(kid) then raise exception 'expired entitlement'; end if;
  update private_generation.billing_orders set started_at='2027-01-31 00:30+08' where id=other_order;
  if not exists(select 1 from private_generation.billing_month(sibling,now(),'2027-02-28 00:30+08')
    where starts='2027-02-28 00:30+08' and ends='2027-03-31 00:30+08') then raise exception 'month-end anchor'; end if;
  perform public.close_billing_order(other_order,null);
  if private_generation.has_followup_entitlement(sibling) then raise exception 'terminated entitlement'; end if;
  if public.record_billing_refund('annual','refund',2190,now())<>'applied' then raise exception 'refund'; end if;
  if public.record_billing_refund('annual','refund',2190,now())<>'duplicate' then raise exception 'duplicate refund'; end if;
  order_info:=public.begin_newebpay_checkout(owner_id,sibling,'monthly','tw-20261226-v1','2026-12-26-v1',today);
  other_order:=order_info->>'order_id';
  if public.receive_newebpay_payment(other_order,'r',order_info->>'return_key','p1',1,299,3,now(),'M2')<>'applied'
    or public.receive_newebpay_payment(other_order,'n',order_info->>'notify_key','p1',1,299,3,now(),'M2')<>'duplicate'
    then raise exception 'dual authorization'; end if;
  begin
    perform public.newebpay_termination(owner_id,kid,other_order,null);
    raise exception 'cross child stop';
  exception when no_data_found then null; end;
  perform public.newebpay_termination(owner_id,sibling,other_order,'M2');
  if not private_generation.has_followup_entitlement(sibling) then raise exception 'lost paid period'; end if;
  update private_generation.billing_orders set paid_until=now() where id=other_order;
  perform private_generation.expire_newebpay_terms();
  if not exists(select 1 from private_generation.billing_orders where id=other_order and state='ended') then raise exception 'expiry'; end if;
  if public.receive_newebpay_payment(other_order,'n',order_info->>'notify_key','late',2,299,3,now(),'M2')<>'review'
    or private_generation.has_followup_entitlement(sibling) then raise exception 'late charge'; end if;
  begin
    perform public.record_billing_refund('annual','extra',1,now());
    raise exception 'over-refund';
  exception when raise_exception then if sqlerrm<>'refund_mismatch' then raise; end if; end;
end $$;

-- Simulate a transient queue outage on one activation, without losing the
-- verified payment or depending on the parent returning from the provider.
create function pg_temp.fail_followup_once() returns trigger language plpgsql as $$
begin
  if current_setting('billing_test.reject_request',true)='yes' then
    raise exception 'synthetic request outage';
  end if;
  return new;
end $$;
create trigger simulate_followup_outage before insert on public.material_generation_requests
for each row execute function pg_temp.fail_followup_once();

do $$
declare
  owner_id uuid := gen_random_uuid();
  kid uuid;
  packet uuid;
  offer jsonb;
  plan_name text;
  amt int;
  periods int;
  mandate text;
  paid timestamptz := now()-interval '2 seconds';
begin
  if has_function_privilege('authenticated','private_generation.request_paid_week2(text)','execute')
    or has_function_privilege('service_role','private_generation.retry_paid_week2()','execute') then
    raise exception 'week2 helper exposed';
  end if;
  insert into auth.users(id,email) values(owner_id,owner_id::text||'@example.invalid');
  insert into public.profiles(id,display_name) values(owner_id,'Synthetic family') on conflict(id) do nothing;
  update public.profiles set terms_version='2026-12-26-v1',privacy_version='2026-12-26-v1',legal_accepted_at=now() where id=owner_id;
  foreach plan_name in array array['monthly','annual'] loop
    kid:=gen_random_uuid();
    packet:=gen_random_uuid();
    insert into public.children(id,parent_id,display_name,grade,grade_stage,is_active,created_at)
      values(kid,owner_id,'Synthetic',7,'grade_7',true,now()-interval '7 days');
    insert into public.materials(id,child_id,material_week,revision,rule_version,input_snapshot,
      student_pdf_path,parent_answer_pdf_path,canonical_source,created_at)
      values(packet,kid,current_date,1,'1.0.0','{}',kid||'-s.pdf',kid||'-p.pdf',
        '{"metadata":{"weekNumber":1}}',now()-interval '1 day');
    insert into public.student_material_submissions(material_id,child_id,answers,self_check,results,submitted_via,submitted_at)
      values(packet,kid,'{"q1":"A"}','[]','[]','study_desk',now()-interval '1 hour');
    offer:=public.begin_newebpay_checkout(owner_id,kid,plan_name,'tw-20261226-v1','2026-12-26-v1',(now() at time zone 'Asia/Taipei')::date);
    amt:=case when plan_name='monthly' then 299 else 2190 end;
    periods:=case when plan_name='monthly' then 3 else 1 end;
    mandate:=case when plan_name='monthly' then 'M3' end;
    perform set_config('billing_test.reject_request',case when plan_name='annual' then 'yes' else 'no' end,true);
    if public.receive_newebpay_payment(offer->>'order_id','n',offer->>'notify_key','wk2'||plan_name,1,amt,periods,paid,mandate)<>'applied'
      then raise exception 'payment lost for %',plan_name; end if;
    if not private_generation.has_followup_entitlement(kid) then raise exception 'no entitlement for %',plan_name; end if;
    if plan_name='annual' then
      if exists(select 1 from public.material_generation_requests where child_id=kid)
        or not exists(select 1 from private_generation.billing_orders where child_id=kid and week2_retry_at>now())
        then raise exception 'missing retry'; end if;
      perform set_config('billing_test.reject_request','no',true);
      update private_generation.billing_orders set week2_retry_at=now() where child_id=kid;
      perform private_generation.retry_paid_week2();
      perform private_generation.retry_paid_week2();
    end if;
    if public.receive_newebpay_payment(offer->>'order_id','n',offer->>'notify_key','wk2'||plan_name,1,amt,periods,paid,mandate)<>'duplicate'
      then raise exception 'lost replay protection'; end if;
    if (select count(*) from public.material_generation_requests where child_id=kid)<>1
      or not exists(select 1 from public.material_generation_requests r join public.generation_jobs j on j.id=r.generation_job_id
        where r.child_id=kid and j.child_id=kid and r.source_material_id=packet and j.source_material_id=packet
        and r.service_period_start=paid and r.service_period_end=((paid at time zone 'Asia/Taipei')+interval '1 month') at time zone 'Asia/Taipei')
      or exists(select 1 from private_generation.billing_orders where child_id=kid and week2_retry_at is not null)
      then raise exception 'invalid Week 2 handoff for %',plan_name; end if;
  end loop;
end $$;
do $$
declare
  owner_id uuid := gen_random_uuid();
  kid uuid := gen_random_uuid();
  due timestamptz; nt jsonb; next_info jsonb;
  sibling uuid := gen_random_uuid();
  order_info jsonb;
  oid text;
  other_order text;
  first_paid timestamptz := now()-interval '65 days';
  paid timestamptz := first_paid;
  before_count integer;
  today date := (now() at time zone 'Asia/Taipei')::date;
begin
  if has_function_privilege('authenticated','public.prepare_billing_order(uuid,uuid,text,text)','execute')
     or has_function_privilege('anon','public.record_billing_payment(text,text,text,integer,text,integer,timestamptz,text)','execute')
     or has_table_privilege('authenticated','private_generation.billing_orders','select')
     or has_function_privilege('service_role','public.prepare_paddle_checkout_v2(uuid,uuid,text,text)','execute') then
    raise exception 'billing permissions';
  end if;
  insert into auth.users(id,email) values(owner_id,owner_id::text||'@example.invalid');
  insert into public.profiles(id,display_name) values(owner_id,'Billing fixture') on conflict(id) do nothing;
  insert into public.children(id,parent_id,display_name,grade,grade_stage,is_active)
    values(kid,owner_id,'First',7,'grade_7',true),(sibling,owner_id,'Second',7,'grade_7',true);
  begin
    perform public.prepare_billing_order(owner_id,kid,'monthly','tw-20261226-v1');
    raise exception 'missing consent accepted';
  exception when raise_exception then if sqlerrm<>'legal_acceptance_required' then raise; end if; end;
  update public.profiles set terms_version='2026-12-26-v1',privacy_version='2026-12-26-v1',legal_accepted_at=now() where id=owner_id;
  update private_generation.billing_sales set enabled=true;
  if has_function_privilege('authenticated','public.billing_operations()','execute')
    or has_function_privilege('anon','public.claim_billing_notice()','execute')
    or has_function_privilege('authenticated','public.begin_newebpay_checkout(uuid,uuid,text,text,text,date,text,timestamptz)','execute')
    then raise exception 'private operations exposed'; end if;
  order_info:=public.begin_newebpay_checkout(owner_id,kid,'annual','tw-20261226-v1','2026-12-26-v1',today);
  oid:=order_info->>'order_id';
  paid:=((today+7+time '14:00')-interval '1 year') at time zone 'Asia/Taipei';
  update private_generation.billing_orders set created_at=paid where id=oid;
  if public.receive_newebpay_payment(oid,'n',order_info->>'notify_key','annualRenewFixture',1,2190,1,paid,null)<>'applied'
    then raise exception 'initial annual failed'; end if;
  select paid_until into strict due from private_generation.billing_orders where id=oid;
  update public.profiles set billing_reminders=false where id=owner_id;
  if private_generation.next_billing_notice(due-interval '7 days') is not null then raise exception 'opt out'; end if;
  update public.profiles set billing_reminders=true where id=owner_id;
  if private_generation.next_billing_notice(due-interval '7 days 9 hours') is not null then raise exception 'quiet hours'; end if;
  nt:=private_generation.next_billing_notice(due-interval '7 days');
  if nt->>'days' is distinct from '7' or private_generation.next_billing_notice(due-interval '7 days') is not null
    then raise exception 'missing or duplicate notice'; end if;
  perform public.finish_billing_notice((nt->>'id')::uuid,true);
  begin
    perform public.begin_newebpay_checkout(owner_id,kid,'monthly','tw-20261226-v1','2026-12-26-v1',today,oid,due+interval '1 hour');
    raise exception 'stale offer accepted';
  exception when raise_exception then if sqlerrm<>'refresh_offer' then raise; end if; end;
  next_info:=public.schedule_monthly_renewal(owner_id,kid,'monthly','tw-20261226-v1','2026-12-26-v1',today,oid,due,(due at time zone 'Asia/Taipei')::date);
  if public.receive_renewal_schedule(next_info->>'order_id','r',next_info->>'return_key','scheduledFixture',
    (select string_agg(to_char((due at time zone 'Asia/Taipei')+make_interval(months=>i),'YYYY-MM-DD'),',' order by i) from generate_series(0,2) i))<>'applied'
    then raise exception 'setup failed'; end if;
  if not exists(select 1 from public.subscriptions where child_id=kid and provider_subscription_id=oid and current_period_end=due)
    then raise exception 'setup extended access'; end if;
  if public.receive_newebpay_payment(next_info->>'order_id','n',next_info->>'notify_key','tooEarly',1,299,3,now(),'scheduledFixture')<>'review'
    then raise exception 'early charge accepted'; end if;
  perform public.newebpay_termination(owner_id,kid,next_info->>'order_id','scheduledFixture');
  if not exists(select 1 from private_generation.billing_orders where id=next_info->>'order_id' and state='void')
    then raise exception 'stop failed'; end if;
  next_info:=public.begin_newebpay_checkout(owner_id,kid,'monthly','tw-20261226-v1','2026-12-26-v1',today,oid,due);
  if private_generation.next_billing_notice(due-interval '1 day') is not null then raise exception 'pending reminder'; end if;
  if public.receive_newebpay_payment(next_info->>'order_id','n',next_info->>'notify_key','monthlyRenewFixture',1,299,3,now(),'fixture-mandate')<>'applied'
    then raise exception 'renewal payment failed'; end if;
  if not private_generation.has_followup_entitlement(kid)
    or (select started_at from private_generation.billing_orders where id=next_info->>'order_id')<>due
    or private_generation.next_billing_notice(due) is not null
    or (public.billing_operations()->>'repeatBuyers')::int<1 then raise exception 'continuity'; end if;
  if (select a from private_generation.billing_month(kid,now(),now()) m(a,b))>=now()
    or (select a from private_generation.billing_month(kid,now(),due) m(a,b))<>due then raise exception 'quota reset'; end if;
  perform public.newebpay_termination(owner_id,kid,next_info->>'order_id','fixture-mandate');
  perform public.record_billing_refund('monthlyRenewFixture','refund-fixture',299,now());
  perform public.close_billing_order(next_info->>'order_id','fixture-mandate');
  if not private_generation.has_followup_entitlement(kid) or not exists(select 1 from public.subscriptions where child_id=kid
    and provider_subscription_id=oid and current_period_end=due and plan_code='standard_annual') then raise exception 'lost previous access'; end if;
  if private_generation.next_billing_notice(due-interval '1 day')->>'days' is distinct from '1'
    or private_generation.next_billing_notice(due)->>'days' is distinct from '0'
    or private_generation.next_billing_notice(due+interval '7 days')->>'days' is distinct from '-7'
    then raise exception 'notice schedule'; end if;
  -- Move a scheduled order to its first collection date inside this rollback-only test.
  next_info:=public.schedule_monthly_renewal(owner_id,kid,'monthly','tw-20261226-v1','2026-12-26-v1',today,oid,due,(due at time zone 'Asia/Taipei')::date);
  update private_generation.billing_orders set first_charge=today,renewal_start=now(),mandate_id='dueFixture' where id=next_info->>'order_id';
  update private_generation.billing_orders set paid_until=now() where id=oid;
  update public.subscriptions set current_period_end=now() where provider_subscription_id=oid;
  perform private_generation.expire_newebpay_terms();
  if public.receive_newebpay_payment(next_info->>'order_id','n',next_info->>'notify_key','onTime',1,299,3,now(),'dueFixture')<>'applied'
    then raise exception 'scheduled payment failed'; end if;
  if not exists(select 1 from public.subscriptions where child_id=kid and provider_subscription_id=next_info->>'order_id' and current_period_end>now())
    then raise exception 'scheduled charge did not activate'; end if;
end $$;
rollback;
