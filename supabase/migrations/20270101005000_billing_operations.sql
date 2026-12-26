alter table public.profiles add column billing_reminders boolean not null default true;
create function public.set_billing_reminders(p_enabled boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  update public.profiles set billing_reminders=p_enabled where id=auth.uid();
  if not found then raise exception 'profile_missing'; end if;
  return p_enabled;
end $$;
revoke all on function public.set_billing_reminders(boolean) from public,anon;
grant execute on function public.set_billing_reminders(boolean) to authenticated;

create table private_generation.billing_notices (
  id uuid primary key default gen_random_uuid(),
  order_id text not null references private_generation.billing_orders,
  days_left int not null check(days_left in (7,1,0,-7)),
  claimed_at timestamptz not null default now(),
  sent boolean,
  unique(order_id,days_left)
);
revoke all on private_generation.billing_notices from public,anon,authenticated,service_role;

-- One claim immediately before transport. Do not resend an uncertain delivery.
create function private_generation.next_billing_notice(p_now timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r record; notice uuid; local_now timestamp:=p_now at time zone 'Asia/Taipei';
begin
  if extract(hour from local_now) not between 9 and 19 then return null; end if;
  select o.id,o.child_id,o.started_at,c.display_name,u.email,
    case when b.is_friend and b.unfollowed_at is null then b.line_user_id end as line_id,
    to_char(o.paid_until at time zone 'Asia/Taipei','YYYY/MM/DD HH24:MI') as expiry,
    (o.paid_until at time zone 'Asia/Taipei')::date-local_now::date as days_left
  into r from private_generation.billing_orders o
  join public.subscriptions s on s.child_id=o.child_id and s.provider_subscription_id=o.id and s.provider='newebpay'
  join public.children c on c.id=o.child_id and c.parent_id=o.parent_id
  join public.profiles p on p.id=c.parent_id
  join auth.users u on u.id=p.id
  left join public.parent_line_bindings b on b.parent_id=p.id
  where c.is_active and not c.is_internal_test and p.billing_reminders and not coalesce(b.nudge_opt_out,false)
    and o.state in ('active','ended') and o.review_at is null and s.cancel_at_period_end
    and s.current_period_end=o.paid_until
    and (o.paid_until at time zone 'Asia/Taipei')::date-local_now::date in (7,1,0,-7)
    and not exists(select 1 from private_generation.billing_orders x where x.child_id=c.id and x.state='pending')
    and not exists(select 1 from private_generation.billing_notices n where n.order_id=o.id and
      n.days_left=(o.paid_until at time zone 'Asia/Taipei')::date-local_now::date)
    and not exists(select 1 from private_generation.billing_transactions t join private_generation.billing_refunds f using(trade_id)
      where t.order_id=o.id)
  order by o.paid_until,o.id limit 1 for update of o skip locked;
  if not found then return null; end if;
  insert into private_generation.billing_notices(order_id,days_left) values(r.id,r.days_left)
    on conflict do nothing returning id into notice;
  if notice is null then return null; end if;
  return jsonb_build_object('id',notice,'child',r.child_id,'name',r.display_name,'days',r.days_left,
    'line',r.line_id,'email',r.email,'expiry',r.expiry,
    'lessons',(select count(*) from public.student_material_submissions where child_id=r.child_id and submitted_at between r.started_at and p_now),
    'reviews',(select count(*) from public.student_homework_submissions where child_id=r.child_id and submitted_at between r.started_at and p_now));
end $$;
revoke all on function private_generation.next_billing_notice(timestamptz) from public,anon,authenticated,service_role;
create function public.claim_billing_notice() returns jsonb language sql security definer set search_path=''
as $$ select private_generation.next_billing_notice(now()) $$;
create function public.finish_billing_notice(p_id uuid,p_sent boolean) returns void language sql security definer set search_path=''
as $$ update private_generation.billing_notices set sent=p_sent where id=p_id and sent is null $$;

-- Aggregate from confirmed receipts only. No customer contact or payment credentials.
create function public.billing_operations() returns jsonb language sql stable security definer set search_path='' as $$
with orders as (
  select o.*,case
    when o.review_at is not null then '付款待核對'
    when o.state='pending' and o.created_at<now()-interval '15 minutes' then '未完成付款'
    when o.state='active' and o.paid_until<now() then '已過服務期，待對帳'
    when exists(select 1 from private_generation.billing_notices n where n.order_id=o.id
      and (not n.sent or (n.sent is null and n.claimed_at<now()-interval '15 minutes'))) then '提醒待查'
    end as issue
  from private_generation.billing_orders o join public.children c on o.child_id=c.id where not c.is_internal_test
), receipts as (
  select t.*,coalesce((select sum(f.amount_twd) from private_generation.billing_refunds f where f.trade_id=t.trade_id),0) as refunded
  from private_generation.billing_transactions t join orders o on o.id=t.order_id
), paid as (
  select o.*,row_number() over(partition by child_id order by started_at,id) as purchase
  from orders o where exists(select 1 from receipts t where t.order_id=o.id)
)
select jsonb_build_object(
  'children',(select count(*) from public.children where not is_internal_test),
  'buyers',(select count(*) from paid where purchase=1),
  'repeatBuyers',(select count(*) from paid where purchase=2),
  'gross',(select coalesce(sum(amount_twd),0) from receipts),
  'refunds',(select coalesce(sum(refunded),0) from receipts),
  'issues',coalesce((select jsonb_agg(jsonb_build_object('order',id,'issue',issue,'at',created_at) order by created_at)
    from orders where issue is not null),'[]'::jsonb),
  'receipts',coalesce((select jsonb_agg(to_jsonb(t) order by paid_at desc) from
    (select trade_id,order_id,paid_at,amount_twd,refunded,installment from receipts order by paid_at desc limit 100) t),'[]'::jsonb)
) $$;
revoke all on function public.claim_billing_notice(),public.finish_billing_notice(uuid,boolean),public.billing_operations() from public,anon,authenticated;
grant execute on function public.claim_billing_notice(),public.finish_billing_notice(uuid,boolean),public.billing_operations() to service_role;

-- Operator-only NT$1 mandate probe. No FK to customers and no entitlement path.
create table private_generation.billing_probes (
  id text primary key check(id ~ '^PROBE[a-f0-9]{20}$'),
  created_at timestamptz not null default now(),
  notify_key text not null default left(replace(gen_random_uuid()::text,'-',''),24),
  return_key text not null default left(replace(gen_random_uuid()::text,'-',''),24),
  mandate text unique,
  stopped_at timestamptz
);
create table private_generation.billing_probe_receipts (
  probe text not null references private_generation.billing_probes,
  installment int not null check(installment between 1 and 3),
  trade text not null unique,
  paid_at timestamptz not null,
  primary key (probe,installment)
);
revoke all on private_generation.billing_probes,private_generation.billing_probe_receipts from public,anon,authenticated,service_role;
create function public.receive_billing_probe(p_order text,p_channel text,p_key text,p_trade text,p_period integer,
  p_amount integer,p_periods integer,p_paid_at timestamptz,p_mandate text)
returns text language plpgsql security definer set search_path='' as $$
declare probe_row private_generation.billing_probes%rowtype;
begin
  select * into strict probe_row from private_generation.billing_probes where id=p_order for update;
  if (p_amount=1 and p_periods=3 and p_period between 1 and 3 and p_mandate ~ '^[A-Za-z0-9]{1,20}$'
    and (probe_row.mandate is null or probe_row.mandate=p_mandate) and p_trade ~ '^[A-Za-z0-9]{1,20}$'
    and p_paid_at between probe_row.created_at-interval '1 minute' and clock_timestamp()+interval '1 minute'
    and ((p_channel='n' and p_key=probe_row.notify_key) or
         (p_channel='r' and p_period=1 and p_key=probe_row.return_key))) is not true then
    raise exception 'probe_mismatch'; end if;
  if exists(select 1 from private_generation.billing_probe_receipts where probe=p_order and installment=p_period and trade=p_trade)
    then return 'duplicate'; end if;
  if probe_row.stopped_at is not null or p_period<>(select count(*)+1 from private_generation.billing_probe_receipts where probe=p_order)
    then raise exception 'probe_sequence'; end if;
  insert into private_generation.billing_probe_receipts values(p_order,p_period,p_trade,p_paid_at);
  update private_generation.billing_probes set mandate=p_mandate where id=p_order;
  return 'applied';
end $$;
revoke all on function public.receive_billing_probe(text,text,text,text,integer,integer,integer,timestamptz,text) from public,anon,authenticated;
grant execute on function public.receive_billing_probe(text,text,text,text,integer,integer,integer,timestamptz,text) to service_role;
