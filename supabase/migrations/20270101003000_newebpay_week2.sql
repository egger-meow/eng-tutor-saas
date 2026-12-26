-- The checkout request and the two manual paths must agree on service months.
do $$
declare
  src text := replace(pg_get_functiondef('private_generation.auto_request_week2_for_child(uuid)'::regprocedure),chr(13),'');
  a int := strpos(src,'  v_months := greatest(0,');
  b int := strpos(src,'  select count(distinct m.material_week) into v_used');
begin
  if a=0 or b<=a then raise exception 'Unexpected Week 2 quota definition'; end if;
  execute left(src,a-1) || '  select starts,ends into v_start,v_end
    from private_generation.billing_month(v_child.id,v_child.created_at,now());

' || substr(src,b);
end $$;

-- Scope retries to this agreement. A closed order can never resume work under
-- a different purchase. No provider message or student answers are persisted.
alter table private_generation.billing_orders add column week2_retry_at timestamptz;

create function private_generation.request_paid_week2(p_order text)
returns void language plpgsql security definer set search_path='' as $$
declare
  ord private_generation.billing_orders%rowtype;
  retry_at timestamptz;
begin
  select * into ord from private_generation.billing_orders
    where id=p_order and state='active' and paid_until>now() for update;
  if not found then return; end if;
  begin
    -- The Wave B RPC takes the child lock and checks ownership-independent
    -- entitlement, prior requests, submission and quota before creating a job.
    -- Bank timestamps can lead our clock by up to a minute. Never grant
    -- early access or lose the request while the paid period is starting.
    if ord.started_at>now() then
      retry_at := ord.started_at;
    else
      perform private_generation.auto_request_week2_for_child(ord.child_id);
    end if;
  exception when others then
    -- Roll back only the follow-up attempt. The verified payment must survive.
    retry_at := now() + interval '5 minutes';
    raise warning 'Week 2 request deferred (SQLSTATE %)',sqlstate;
  end;
  if retry_at is distinct from ord.week2_retry_at then
    update private_generation.billing_orders set week2_retry_at=retry_at where id=p_order;
  end if;
end $$;

create function private_generation.activate_newebpay_week2()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and old.provider='newebpay'
    and old.provider_subscription_id is not distinct from new.provider_subscription_id then
    return new;
  end if;
  if exists (
    select 1 from private_generation.billing_orders o
    join private_generation.billing_transactions t on t.order_id=o.id and t.installment=1
    where o.id=new.provider_subscription_id and o.child_id=new.child_id
      and o.state='active' and o.confirmed_at is not null
      and exists (select 1 from public.student_material_submissions s
        where s.child_id=o.child_id and s.submitted_at<=o.confirmed_at)
  ) then
    perform private_generation.request_paid_week2(new.provider_subscription_id);
  end if;
  return new;
end $$;

-- record_billing_payment writes the verified trade and order before the
-- subscription. This covers both callback channels and manual reconciliation.
create trigger activate_newebpay_week2 after insert or update of provider_subscription_id
on public.subscriptions for each row
when (new.provider='newebpay' and new.status='active')
execute function private_generation.activate_newebpay_week2();

create function private_generation.retry_paid_week2()
returns void language plpgsql security definer set search_path='' as $$
declare item record;
begin
  perform 1 from public.enrollment_settings where key='default' for update;
  for item in select id from private_generation.billing_orders
    where week2_retry_at<=now() and state='active' and paid_until>now()
    order by week2_retry_at limit 10 for update skip locked loop
    perform private_generation.request_paid_week2(item.id);
  end loop;
end $$;

revoke all on function private_generation.request_paid_week2(text),
  private_generation.activate_newebpay_week2(), private_generation.retry_paid_week2()
  from public,anon,authenticated,service_role;
select cron.schedule('paperbond-retry-paid-week2','*/5 * * * *',
  'select private_generation.retry_paid_week2()');
