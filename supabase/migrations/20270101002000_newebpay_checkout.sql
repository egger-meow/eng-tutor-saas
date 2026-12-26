-- One fixed agreement per child. Keep the two callback channels independent.
alter table private_generation.billing_orders
  add column confirmed_at timestamptz,
  add column checkout_date date,
  add column notify_key text not null default left(replace(gen_random_uuid()::text,'-',''),24),
  add column return_key text not null default left(replace(gen_random_uuid()::text,'-',''),24),
  add column stopped_at timestamptz,
  add column review_at timestamptz;

create function public.begin_newebpay_checkout(p_parent uuid,p_child uuid,p_plan text,p_version text,
  p_terms text,p_date date)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  offer jsonb;
  ord private_generation.billing_orders%rowtype;
begin
  if p_date is distinct from (now() at time zone 'Asia/Taipei')::date
     or not exists(select 1 from private_generation.billing_catalog
       where version=p_version and plan=p_plan and terms_version=p_terms) then raise exception 'refresh_offer'; end if;
  offer:=public.prepare_billing_order(p_parent,p_child,p_plan,p_version);
  if offer ? 'error' then return offer; end if;
  select * into strict ord from private_generation.billing_orders where id=offer->>'order_id' for update;
  if ord.confirmed_at is not null and (ord.checkout_date<>p_date or ord.review_at is not null
    or ord.confirmed_at>now()-interval '15 minutes') then raise exception 'payment_pending'; end if;
  -- Re-opening the same unpaid order reuses its provider id. Never issue another
  -- payable id while an earlier one might still be charged.
  update private_generation.billing_orders set confirmed_at=now(),checkout_date=p_date where id=ord.id;
  return offer || jsonb_build_object('notify_key',ord.notify_key,'return_key',ord.return_key);
end $$;

-- No raw provider messages, customer contacts or card details in the ledger.
-- Preserve a verified but unpostable payment for manual reconciliation.
create table private_generation.billing_exceptions (
  order_id text not null references private_generation.billing_orders(id),
  trade_id text not null,
  installment int not null,
  observed_at timestamptz not null default now(),
  reason text not null,
  primary key(order_id,trade_id)
);
revoke all on private_generation.billing_exceptions from public,anon,authenticated,service_role;

create function public.receive_newebpay_payment(p_order text,p_channel text,p_key text,
  p_trade text,p_period integer,p_amount integer,p_periods integer,p_paid_at timestamptz,p_mandate text)
returns text language plpgsql security definer set search_path='' as $$
declare
  ord private_generation.billing_orders%rowtype;
  outcome text;
begin
  perform 1 from public.enrollment_settings where key='default' for update;
  select * into strict ord from private_generation.billing_orders where id=p_order for update;
  if ord.confirmed_at is null or p_key is null or not (
    (p_channel='n' and p_key=ord.notify_key)
    or (p_channel='r' and p_key=ord.return_key and ord.plan='monthly' and p_period=1)
  ) or p_channel is null or p_trade is null or p_trade !~ '^[A-Za-z0-9]{1,20}$' then
    raise exception 'unknown_callback';
  end if;
  begin
    if p_periods is distinct from ord.periods or
       (ord.stopped_at is not null and not exists (select 1 from private_generation.billing_transactions
          where order_id=p_order and trade_id=p_trade)) then raise exception 'agreement_mismatch'; end if;
    -- The first authorization and its asynchronous notice may be a second apart.
    if exists(select 1 from private_generation.billing_transactions
      where order_id=p_order and trade_id=p_trade and installment=p_period and amount_twd=p_amount
        and abs(extract(epoch from paid_at-p_paid_at))<=120 and ord.mandate_id is not distinct from p_mandate)
      then return 'duplicate'; end if;
    outcome:=public.record_billing_payment(p_order,p_trade,p_trade,p_period,'TWD',p_amount,p_paid_at,p_mandate);
    if p_period=ord.periods then
      update public.subscriptions set cancel_at_period_end=true where provider='newebpay'
        and provider_subscription_id=p_order and not cancel_at_period_end;
    end if;
    delete from private_generation.billing_exceptions where order_id=p_order and trade_id=p_trade;
    if ord.review_at is not null and not exists(select 1 from private_generation.billing_exceptions where order_id=p_order)
      then update private_generation.billing_orders set review_at=null where id=p_order; end if;
    return outcome;
  exception when raise_exception or unique_violation or check_violation then
    insert into private_generation.billing_exceptions(order_id,trade_id,installment,reason)
      values(p_order,p_trade,p_period,sqlstate) on conflict do nothing;
    update private_generation.billing_orders set review_at=coalesce(review_at,now()) where id=p_order;
    return 'review';
  end;
end $$;

create function public.newebpay_termination(p_parent uuid,p_child uuid,p_order text,p_confirmed_mandate text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare ord private_generation.billing_orders%rowtype;
begin
  perform 1 from public.enrollment_settings where key='default' for update;
  select * into strict ord from private_generation.billing_orders where child_id=p_child and parent_id=p_parent
    and id=p_order and state='active' and plan='monthly' and mandate_id is not null for update;
  if p_confirmed_mandate is not null then
    if p_confirmed_mandate<>ord.mandate_id then raise exception 'mandate_mismatch'; end if;
    update private_generation.billing_orders set stopped_at=coalesce(stopped_at,now()) where id=ord.id;
    update public.subscriptions set cancel_at_period_end=true,updated_at=now()
      where child_id=p_child and provider='newebpay' and provider_subscription_id=ord.id;
  end if;
  return jsonb_build_object('order_id',ord.id,'mandate',ord.mandate_id,'paid_until',ord.paid_until,
    'stopped',ord.stopped_at is not null or p_confirmed_mandate is not null or
      ord.periods=(select count(*) from private_generation.billing_transactions where order_id=ord.id));
end $$;

-- Expire completed terms and verified stops only. Missing notifications, failed
-- charges or abandoned forms require reconciliation before a seat can be freed.
create function private_generation.expire_newebpay_terms()
returns void language plpgsql security definer set search_path='' as $$
declare ord record;
begin
  perform 1 from public.enrollment_settings where key='default' for update;
  for ord in select id,mandate_id from private_generation.billing_orders o
    where state='active' and paid_until<=now() and review_at is null and
      (stopped_at is not null or periods=(select count(*) from private_generation.billing_transactions where order_id=o.id))
    for update loop
    perform public.close_billing_order(ord.id,ord.mandate_id);
  end loop;
end $$;

revoke all on function private_generation.expire_newebpay_terms() from public,anon,authenticated,service_role;
select cron.schedule('paperbond-expire-paid-terms','*/5 * * * *',
  'select private_generation.expire_newebpay_terms()');

revoke all on function public.begin_newebpay_checkout(uuid,uuid,text,text,text,date),
  public.receive_newebpay_payment(text,text,text,text,integer,integer,integer,timestamptz,text),
  public.newebpay_termination(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.begin_newebpay_checkout(uuid,uuid,text,text,text,date),
  public.receive_newebpay_payment(text,text,text,text,integer,integer,integer,timestamptz,text),
  public.newebpay_termination(uuid,uuid,text,text) to service_role;

-- Paid service months follow the first successful payment in Taiwan time.
-- Pre-existing trial/test/legacy branches retain their original anchor.
create function private_generation.billing_month(p_child uuid,p_fallback timestamptz,p_now timestamptz)
returns table(starts timestamptz,ends timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare anchor timestamp; zone_name text:='Asia/Taipei'; n integer;
begin
  select o.started_at at time zone zone_name into anchor from private_generation.billing_orders o
    where o.child_id=p_child and state='active';
  if p_fallback is null or p_now is null then raise exception 'missing clock'; end if;
  if anchor is null then
    zone_name:=current_setting('TimeZone');
    anchor:=p_fallback at time zone zone_name;
  end if;
  n:=greatest(0,extract(year from age(p_now at time zone zone_name,anchor))::integer*12
    + extract(month from age(p_now at time zone zone_name,anchor))::integer);
  while (anchor+make_interval(months=>n+1)) at time zone zone_name<=p_now loop n:=n+1; end loop;
  while n>0 and (anchor+make_interval(months=>n)) at time zone zone_name>p_now loop n:=n-1; end loop;
  return query select (anchor+make_interval(months=>n)) at time zone zone_name,
    (anchor+make_interval(months=>n+1)) at time zone zone_name;
end $$;
revoke all on function private_generation.billing_month(uuid,timestamptz,timestamptz) from public,anon,authenticated,service_role;

do $$
declare fn regprocedure; src text; a int; b int; targets text;
begin
  foreach fn in array array['public.request_next_after_student_submission(uuid)'::regprocedure,
    'public.submit_feedback_and_request_next_material(uuid,uuid,smallint,integer,text,text,text,text)'::regprocedure]
  loop
    src:=replace(pg_get_functiondef(fn),chr(13),'');
    a:=strpos(src,'  v_months := greatest(0,');
    b:=strpos(src,'  end loop;'||chr(10)||chr(10)||'  -- Count logical');
    if a=0 or b<=a then raise exception 'Unexpected quota definition %',fn; end if;
    targets:=case when strpos(src,'v_period_start :=')>0 then 'v_period_start,v_period_end' else 'v_start,v_end' end;
    execute left(src,a-1)||'  select starts,ends into '||targets||
      ' from private_generation.billing_month(v_child.id,v_child.created_at,now());'||substr(src,b+length('  end loop;'));
  end loop;
end $$;
