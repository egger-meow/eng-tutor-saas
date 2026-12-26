-- A pending checkout reserves no additional seat or learning quota.
alter table private_generation.billing_orders
  add column renews_order text references private_generation.billing_orders(id),
  add column renewal_start timestamptz,
  add constraint renewal_pair check ((renews_order is null)=(renewal_start is null) and renews_order is distinct from id);
drop index private_generation.billing_one_open_per_child;
create unique index billing_one_open_per_child on private_generation.billing_orders(child_id,state)
  where state in ('pending','active');

create or replace function public.prepare_billing_order(p_parent uuid, p_child uuid, p_plan text, p_version text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  catalog private_generation.billing_catalog%rowtype;
  settings public.enrollment_settings%rowtype;
  sub public.subscriptions%rowtype;
  ord private_generation.billing_orders%rowtype;
  prior private_generation.billing_orders%rowtype;
  waiting text;
  agreed timestamptz;
begin
  select * into strict catalog from private_generation.billing_catalog
    where version=p_version and version='tw-20261226-v1' and plan=p_plan;
  select * into strict settings from public.enrollment_settings where key='default' for update;
  perform 1 from private_generation.billing_sales where singleton and enabled for share;
  if not found then raise exception 'sales_paused'; end if;
  perform 1 from public.children where id=p_child and parent_id=p_parent and is_active and not is_internal_test for update;
  if not found then raise exception 'child_unavailable'; end if;
  select legal_accepted_at into agreed from public.profiles where id=p_parent
    and terms_version=catalog.terms_version and privacy_version=catalog.terms_version;
  if agreed is null then raise exception 'legal_acceptance_required'; end if;
  select * into sub from public.subscriptions where child_id=p_child for update;
  select status into waiting from public.waitlist where child_id=p_child for update;
  if waiting='waiting' then return jsonb_build_object('error','capacity_full_waitlisted'); end if;
  if sub.id is null and waiting is distinct from 'released' then raise exception 'child_unavailable'; end if;
  select * into prior from private_generation.billing_orders where child_id=p_child and state='active' for update;
  if found then
    if (prior.parent_id=p_parent and prior.review_at is null and prior.paid_until>now()
        and (prior.paid_until at time zone 'Asia/Taipei')::date <= (now() at time zone 'Asia/Taipei')::date+14
        and sub.provider='newebpay' and sub.status='active' and sub.provider_subscription_id=prior.id
        and sub.cancel_at_period_end and sub.current_period_end=prior.paid_until
        and (prior.stopped_at is not null or prior.periods=(select count(*) from private_generation.billing_transactions where order_id=prior.id)))
        is not true then raise exception 'existing_agreement'; end if;
  elsif sub.provider is not null and sub.provider<>'beta' and sub.status<>'canceled' then
    raise exception 'existing_agreement';
  end if;
  select * into ord from private_generation.billing_orders where child_id=p_child and state='pending' for update;
  if found then
    if ord.renews_order is distinct from prior.id or ord.renewal_start is distinct from prior.paid_until or ord.plan<>p_plan or ord.version<>p_version or ord.parent_id<>p_parent then
      raise exception 'existing_agreement';
    end if;
  else
    if sub.provider='beta' and waiting is distinct from 'released'
       and coalesce(sub.current_period_end,sub.created_at+interval '14 days')<=now()
       and private_generation.locked_capacity_count()>=settings.capacity
       and not exists (select 1 from public.generation_jobs j where j.child_id=p_child
         and j.status in ('pending','claimed') and private_generation.has_generation_entitlement(j.id)) then
      insert into public.waitlist(parent_id,child_id,email,status)
        select p_parent,p_child,coalesce(email,''),'waiting' from auth.users where id=p_parent
        on conflict(child_id) do update set status='waiting',released_at=null,converted_at=null;
      return jsonb_build_object('error','capacity_full_waitlisted');
    end if;
    insert into private_generation.billing_orders(child_id,parent_id,version,plan,amount_twd,periods,terms_version,accepted_at,renews_order,renewal_start)
      values(p_child,p_parent,catalog.version,catalog.plan,catalog.amount_twd,catalog.periods,catalog.terms_version,agreed,prior.id,prior.paid_until)
      returning * into ord;
  end if;
  return jsonb_build_object('order_id',ord.id,'plan',ord.plan,'version',ord.version,
    'amount_twd',ord.amount_twd,'periods',ord.periods,'total_twd',ord.total_twd);
end $$;

create or replace function public.begin_newebpay_checkout(p_parent uuid,p_child uuid,p_plan text,p_version text,
  p_terms text,p_date date,p_previous text,p_start timestamptz)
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
  if p_previous is distinct from ord.renews_order or p_start is distinct from ord.renewal_start then
    raise exception 'refresh_offer';
  end if;
  if ord.confirmed_at is not null and (ord.checkout_date<>p_date or ord.review_at is not null
    or ord.confirmed_at>now()-interval '15 minutes') then raise exception 'payment_pending'; end if;
  -- Re-opening the same unpaid order reuses its provider id. Never issue another
  -- payable id while an earlier one might still be charged.
  update private_generation.billing_orders set confirmed_at=now(),checkout_date=p_date where id=ord.id;
  return offer || jsonb_build_object('notify_key',ord.notify_key,'return_key',ord.return_key);
end $$;

revoke all on function public.begin_newebpay_checkout(uuid,uuid,text,text,text,date,text,timestamptz) from public,anon,authenticated;
grant execute on function public.begin_newebpay_checkout(uuid,uuid,text,text,text,date,text,timestamptz) to service_role;

create or replace function public.begin_newebpay_checkout(p_parent uuid,p_child uuid,p_plan text,p_version text,
  p_terms text,p_date date)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  return public.begin_newebpay_checkout(p_parent,p_child,p_plan,p_version,p_terms,p_date,null,null);
end $$;

create or replace function public.record_billing_payment(p_order text,p_event text,p_trade text,p_period integer,
  p_currency text,p_amount integer,p_paid_at timestamptz,p_mandate text)
returns text language plpgsql security definer set search_path='' as $$
declare
  ord private_generation.billing_orders%rowtype;
  event_key text := 'newebpay:' || p_event;
  anchor timestamptz;
  until_at timestamptz;
begin
  perform 1 from public.enrollment_settings where key='default' for update;
  select * into strict ord from private_generation.billing_orders where id=p_order for update;
  if p_currency is distinct from 'TWD' or p_amount is distinct from ord.amount_twd
     or p_period is null or p_period not between 1 and ord.periods
     or nullif(trim(p_event),'') is null or p_paid_at is null or not isfinite(p_paid_at)
     or p_paid_at<ord.created_at-interval '1 minute' or p_paid_at>clock_timestamp()+interval '1 minute'
     or (ord.plan='monthly' and nullif(trim(p_mandate),'') is null)
     or (ord.plan='annual' and p_mandate is not null)
     or (ord.mandate_id is not null and p_mandate is distinct from ord.mandate_id) then
    raise exception 'payment_mismatch';
  end if;
  if exists (select 1 from private_generation.billing_transactions where order_id=p_order
     and installment=p_period and trade_id=p_trade and paid_at=p_paid_at) then return 'duplicate'; end if;
  if ord.state not in ('pending','active') or p_period<>(select count(*)+1 from private_generation.billing_transactions where order_id=p_order)
     or (ord.paid_until is not null and
       (p_paid_at at time zone 'Asia/Taipei')::date < (select ((paid_at at time zone 'Asia/Taipei')+make_interval(months=>p_period-1))::date
         from private_generation.billing_transactions where order_id=p_order and installment=1))
     or exists (select 1 from private_generation.billing_transactions where order_id=p_order and paid_at>=p_paid_at)
     or not exists (select 1 from public.children where id=ord.child_id and parent_id=ord.parent_id and is_active)
     or exists (select 1 from public.subscriptions s where s.child_id=ord.child_id and s.provider<>'beta'
        and s.status<>'canceled' and (s.provider<>'newebpay' or s.provider_subscription_id is distinct from p_order)
        and not (p_period=1 and ord.renews_order is not null and s.provider='newebpay'
          and s.provider_subscription_id is not distinct from ord.renews_order and s.cancel_at_period_end
          and s.current_period_end=ord.renewal_start)) then
    raise exception 'payment_out_of_sequence';
  end if;
  if p_period=1 and ord.renews_order is not null then
    update private_generation.billing_orders set state='ended'
      where id=ord.renews_order and child_id=ord.child_id and parent_id=ord.parent_id
        and paid_until=ord.renewal_start and review_at is null
        and (state='active' or (state='ended' and paid_until<=now()));
    if not found then raise exception 'renewal_mismatch'; end if;
  end if;
  anchor := coalesce(ord.started_at,greatest(ord.renewal_start,p_paid_at));
  until_at := ((anchor at time zone 'Asia/Taipei') +
    make_interval(months=>case when ord.plan='annual' then 12 else p_period end)) at time zone 'Asia/Taipei';
  if p_paid_at>=until_at then raise exception 'payment_out_of_sequence'; end if;
  insert into public.billing_webhook_events(event_id,event_type,occurred_at,child_id,provider_subscription_id)
    values(event_key,'payment.succeeded',p_paid_at,ord.child_id,p_order);
  insert into private_generation.billing_transactions values(p_trade,p_order,p_period,p_amount,p_paid_at,event_key);
  update private_generation.billing_orders set state='active',started_at=anchor,paid_until=until_at,mandate_id=p_mandate where id=p_order;
  insert into public.subscriptions(child_id,provider,provider_subscription_id,status,plan_code,price_twd,
    current_period_start,current_period_end,billing_interval,provider_event_at,auto_renew,cancel_at_period_end)
    values(ord.child_id,'newebpay',p_order,'active','standard_'||ord.plan,p_amount,
      least(anchor,p_paid_at),until_at,case when ord.plan='annual' then 'year' else 'month' end,p_paid_at,false,false)
    on conflict(child_id) do update set provider='newebpay',provider_subscription_id=p_order,
      status='active',plan_code=excluded.plan_code,price_twd=p_amount,current_period_start=excluded.current_period_start,
      current_period_end=until_at,billing_interval=excluded.billing_interval,provider_event_at=p_paid_at,
      provider_customer_id=null,auto_renew=false,cancel_at_period_end=false,cancellation_reason=null,updated_at=now();
  update public.waitlist set status='converted',converted_at=now() where child_id=ord.child_id and status='released';
  return 'applied';
end $$;

create or replace function private_generation.billing_month(p_child uuid,p_fallback timestamptz,p_now timestamptz)
returns table(starts timestamptz,ends timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare anchor timestamp; zone_name text:='Asia/Taipei'; n integer;
begin
  select case when p_now<o.started_at and o.renews_order is not null then
    (select started_at from private_generation.billing_orders where id=o.renews_order)
    else o.started_at end at time zone zone_name into anchor from private_generation.billing_orders o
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

create or replace function private_generation.activate_newebpay_week2()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and old.provider='newebpay'
    and old.provider_subscription_id is not distinct from new.provider_subscription_id then
    return new;
  end if;
  if exists (
    select 1 from private_generation.billing_orders o
    join private_generation.billing_transactions t on t.order_id=o.id and t.installment=1
    where o.renews_order is null and not exists (select 1 from private_generation.billing_orders r where r.renews_order=o.id and r.started_at is not null)
      and o.id=new.provider_subscription_id and o.child_id=new.child_id
      and o.state='active' and o.confirmed_at is not null
      and exists (select 1 from public.student_material_submissions s
        where s.child_id=o.child_id and s.submitted_at<=o.confirmed_at)
  ) then
    perform private_generation.request_paid_week2(new.provider_subscription_id);
  end if;
  return new;
end $$;

create or replace function public.close_billing_order(p_order text,p_mandate text)
returns void language plpgsql security definer set search_path='' as $$
declare ord private_generation.billing_orders%rowtype;
begin
  perform 1 from public.enrollment_settings where key='default' for update;
  select * into strict ord from private_generation.billing_orders where id=p_order for update;
  if ord.mandate_id is distinct from p_mandate then raise exception 'mandate_mismatch'; end if;
  if ord.state in ('ended','void') then return; end if;
  update private_generation.billing_orders
    set state=case when ord.state='pending' then 'void' else 'ended' end where id=p_order;
  if ord.state='active' and ord.renewal_start>now() then
    update private_generation.billing_orders set state='active' where id=ord.renews_order;
    update public.subscriptions s set provider_subscription_id=o.id,plan_code='standard_'||o.plan,price_twd=o.amount_twd,
      billing_interval=case when o.plan='annual' then 'year' else 'month' end,
      current_period_start=o.started_at,current_period_end=o.paid_until,cancel_at_period_end=true,updated_at=now()
      from private_generation.billing_orders o where o.id=ord.renews_order and s.child_id=ord.child_id
        and s.provider_subscription_id=p_order;
    return;
  end if;
  update public.subscriptions set status='canceled', current_period_end=least(current_period_end,now()),
    updated_at=now() where provider='newebpay' and provider_subscription_id=p_order and child_id=ord.child_id;
end $$;

