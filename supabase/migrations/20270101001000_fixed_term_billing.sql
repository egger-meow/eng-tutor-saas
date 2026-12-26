-- B0. New sales have a single fixed-term catalog. Keep past transactions intact.
-- Block the cutover if any old checkout could still complete or a discount is owed.
do $$
begin
  perform 1 from public.enrollment_settings where key='default' for update;
  if exists (select 1 from private_generation.founder_checkout_claims where status in ('pending','bound','release_pending'))
     or exists (select 1 from private_generation.capacity_checkout_claims where status in ('pending','bound','release_pending'))
     or exists (select 1 from public.subscriptions s left join public.children c on c.id=s.child_id
       where (s.founding_status in ('redeemed','forfeited')
              or (s.provider='paddle' and s.status<>'canceled' and s.provider_subscription_id is not null))
         and not (c.is_internal_test is true and s.status='canceled' and s.founding_status='forfeited')) then
    raise exception 'Reconcile legacy claims and benefits before switching checkout';
  end if;
end $$;

-- Historical SQL remains callable only by its owner for migration replay.
revoke execute on function public.prepare_paddle_checkout(uuid,uuid,text),
  public.prepare_paddle_checkout_v2(uuid,uuid,text,text),
  public.bind_founder_checkout_transaction(uuid,uuid,uuid,text),
  public.release_founder_checkout_claim(uuid,text,text),
  public.claim_expired_founder_checkouts(integer)
from public, anon, authenticated, service_role;

create table private_generation.billing_catalog (
  version text not null,
  plan text not null check (plan in ('monthly','annual')),
  amount_twd integer not null check (amount_twd > 0),
  periods integer not null check (periods > 0),
  terms_version text not null,
  primary key (version,plan),
  check ((plan='monthly' and periods > 1) or (plan='annual' and periods=1))
);
insert into private_generation.billing_catalog values
  ('tw-20261226-v1','monthly',299,3,'2026-12-26-v1'),
  ('tw-20261226-v1','annual',2190,1,'2026-12-26-v1');

-- Operator-only switch. Pausing sales never interferes with settlement,
-- existing mandates, termination or refunds. Missing configuration fails closed.
create table private_generation.billing_sales (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null
);
insert into private_generation.billing_sales(enabled) values (true);
revoke all on private_generation.billing_sales from public,anon,authenticated,service_role;

-- A single order represents a fixed agreement or a one-off purchase.
-- Never store card numbers, secrets, child profiles or raw callbacks.
create table private_generation.billing_orders (
  id text primary key default ('PB' || left(replace(gen_random_uuid()::text,'-',''),24)),
  provider text not null default 'newebpay' check (provider='newebpay'),
  child_id uuid not null references public.children(id),
  parent_id uuid not null references public.profiles(id),
  version text not null,
  plan text not null,
  amount_twd integer not null check (amount_twd > 0),
  periods integer not null check (periods > 0),
  total_twd integer generated always as (amount_twd * periods) stored,
  terms_version text not null,
  accepted_at timestamptz not null,
  created_at timestamptz not null default now(),
  state text not null default 'pending' check (state in ('pending','active','ended','void')),
  mandate_id text unique,
  started_at timestamptz,
  paid_until timestamptz,
  foreign key(version,plan) references private_generation.billing_catalog(version,plan)
);
create unique index billing_one_open_per_child on private_generation.billing_orders(child_id)
  where state in ('pending','active');

create table private_generation.billing_transactions (
  trade_id text primary key check (length(trim(trade_id)) between 1 and 80),
  order_id text not null references private_generation.billing_orders(id),
  installment integer not null check (installment > 0),
  amount_twd integer not null check (amount_twd > 0),
  paid_at timestamptz not null,
  event_id text not null unique references public.billing_webhook_events(event_id),
  unique(order_id, installment)
);
create table private_generation.billing_refunds (
  refund_id text primary key check (length(trim(refund_id)) between 1 and 80),
  trade_id text not null references private_generation.billing_transactions(trade_id),
  amount_twd integer not null check (amount_twd > 0),
  refunded_at timestamptz not null
);
create index billing_refunds_trade on private_generation.billing_refunds(trade_id);
revoke all on private_generation.billing_catalog, private_generation.billing_orders,
  private_generation.billing_transactions, private_generation.billing_refunds
  from public, anon, authenticated, service_role;

-- Reserve capacity throughout pending payment. Never silently recycle a payable order.
-- The paid interval itself determines access even if no expiry webhook arrives.
do $$
declare src text; patched text;
begin
  src := pg_get_functiondef('private_generation.locked_capacity_count()'::regprocedure);
  patched := replace(src,'  ) occupied;', $patch$    union
    select child_id from private_generation.billing_orders where state='pending'
  ) occupied;$patch$);
  if src=patched then raise exception 'Capacity definition changed'; end if;
  execute patched;
  src := pg_get_functiondef('public.archive_owned_child(uuid)'::regprocedure);
  patched := replace(src,'if v_subscription.id is not null', $patch$if exists (
    select 1 from private_generation.billing_orders where child_id=p_child_id and state in ('pending','active')
  ) then raise exception '請先確認付款或終止方案，再移除孩子。'; end if;
  if v_subscription.id is not null$patch$);
  if src=patched then raise exception 'Archive guard changed'; end if;
  execute patched;
end $$;

create or replace function private_generation.has_followup_entitlement(p_child_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from public.children c where c.id=p_child_id and c.is_active and (
      c.is_internal_test
      or exists (select 1 from public.generation_test_mode_sessions t where t.child_id=c.id and t.is_enabled)
      or exists (
        select 1 from public.subscriptions s where s.child_id=c.id and (
          (s.provider='paddle' and s.status in ('active','trialing')
            and (s.current_period_end is null or s.current_period_end>now()))
          or (s.provider='newebpay' and s.status='active' and s.current_period_start<=now()
            and s.current_period_end>now() and exists (
              select 1 from private_generation.billing_orders o where o.id=s.provider_subscription_id
                and o.child_id=c.id and o.parent_id=c.parent_id and o.state='active' and o.paid_until>now()
            ))
        )
      )
    )
  )
$$;

create function public.prepare_billing_order(p_parent uuid, p_child uuid, p_plan text, p_version text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  catalog private_generation.billing_catalog%rowtype;
  settings public.enrollment_settings%rowtype;
  sub public.subscriptions%rowtype;
  ord private_generation.billing_orders%rowtype;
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
  if sub.provider is not null and sub.provider<>'beta' and sub.status<>'canceled' then
    raise exception 'existing_agreement';
  end if;
  select * into ord from private_generation.billing_orders where child_id=p_child and state in ('pending','active') for update;
  if found then
    if ord.state<>'pending' or ord.plan<>p_plan or ord.version<>p_version or ord.parent_id<>p_parent then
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
    insert into private_generation.billing_orders(child_id,parent_id,version,plan,amount_twd,periods,terms_version,accepted_at)
      values(p_child,p_parent,catalog.version,catalog.plan,catalog.amount_twd,catalog.periods,catalog.terms_version,agreed)
      returning * into ord;
  end if;
  return jsonb_build_object('order_id',ord.id,'plan',ord.plan,'version',ord.version,
    'amount_twd',ord.amount_twd,'periods',ord.periods,'total_twd',ord.total_twd);
end $$;

-- Only the server adapter may call this after authenticating and normalizing
-- an actual successful payment. A mandate creation alone is never a payment.
create function public.record_billing_payment(p_order text,p_event text,p_trade text,p_period integer,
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
       (p_paid_at at time zone 'Asia/Taipei')::date < (ord.paid_until at time zone 'Asia/Taipei')::date)
     or exists (select 1 from private_generation.billing_transactions where order_id=p_order and paid_at>=p_paid_at)
     or not exists (select 1 from public.children where id=ord.child_id and parent_id=ord.parent_id and is_active)
     or exists (select 1 from public.subscriptions s where s.child_id=ord.child_id and s.provider<>'beta'
        and s.status<>'canceled' and (s.provider<>'newebpay' or s.provider_subscription_id is distinct from p_order)) then
    raise exception 'payment_out_of_sequence';
  end if;
  anchor := coalesce(ord.started_at,p_paid_at);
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
      anchor,until_at,case when ord.plan='annual' then 'year' else 'month' end,p_paid_at,false,false)
    on conflict(child_id) do update set provider='newebpay',provider_subscription_id=p_order,
      status='active',plan_code=excluded.plan_code,price_twd=p_amount,current_period_start=excluded.current_period_start,
      current_period_end=until_at,billing_interval=excluded.billing_interval,provider_event_at=p_paid_at,
      provider_customer_id=null,auto_renew=false,cancel_at_period_end=false,cancellation_reason=null,updated_at=now();
  update public.waitlist set status='converted',converted_at=now() where child_id=ord.child_id and status='released';
  return 'applied';
end $$;

revoke all on function public.prepare_billing_order(uuid,uuid,text,text),
  public.record_billing_payment(text,text,text,integer,text,integer,timestamptz,text) from public, anon, authenticated;
grant execute on function public.prepare_billing_order(uuid,uuid,text,text),
  public.record_billing_payment(text,text,text,integer,text,integer,timestamptz,text) to service_role;

-- A server-confirmed termination or a reconciled final expiry, never a browser redirect.
-- End access now for an immediate termination, or call at paid_until for end-of-term.
create function public.close_billing_order(p_order text,p_mandate text)
returns void language plpgsql security definer set search_path='' as $$
declare ord private_generation.billing_orders%rowtype;
begin
  perform 1 from public.enrollment_settings where key='default' for update;
  select * into strict ord from private_generation.billing_orders where id=p_order for update;
  if ord.mandate_id is distinct from p_mandate then raise exception 'mandate_mismatch'; end if;
  if ord.state in ('ended','void') then return; end if;
  update private_generation.billing_orders
    set state=case when ord.state='pending' then 'void' else 'ended' end where id=p_order;
  update public.subscriptions set status='canceled', current_period_end=least(current_period_end,now()),
    updated_at=now() where provider='newebpay' and provider_subscription_id=p_order and child_id=ord.child_id;
end $$;

create function public.record_billing_refund(p_trade text,p_refund text,p_amount integer,p_at timestamptz)
returns text language plpgsql security definer set search_path='' as $$
declare tx private_generation.billing_transactions%rowtype;
begin
  select * into strict tx from private_generation.billing_transactions where trade_id=p_trade for update;
  if exists (select 1 from private_generation.billing_refunds where refund_id=p_refund and trade_id=p_trade
    and amount_twd=p_amount and refunded_at=p_at) then return 'duplicate'; end if;
  if p_at<tx.paid_at or p_at>clock_timestamp()+interval '1 minute' or p_amount<=0
    or p_amount>tx.amount_twd-(select coalesce(sum(amount_twd),0) from private_generation.billing_refunds where trade_id=p_trade)
    then raise exception 'refund_mismatch'; end if;
  insert into private_generation.billing_refunds values(p_refund,p_trade,p_amount,p_at);
  return 'applied';
end $$;
revoke all on function public.close_billing_order(text,text),
  public.record_billing_refund(text,text,integer,timestamptz) from public, anon, authenticated;
grant execute on function public.close_billing_order(text,text),
  public.record_billing_refund(text,text,integer,timestamptz) to service_role;
