alter table private_generation.billing_orders add column first_charge date;

create function public.schedule_monthly_renewal(p_parent uuid,p_child uuid,p_plan text,p_version text,
  p_terms text,p_date date,p_previous text,p_start timestamptz,p_first date)
returns jsonb language plpgsql security definer set search_path='' as $$
declare offer jsonb;
begin
  if (p_plan='monthly' and p_first=(p_start at time zone 'Asia/Taipei')::date
      and p_first>p_date and p_first<=p_date+14 and p_previous is not null) is not true
    then raise exception 'refresh_offer'; end if;
  offer:=public.begin_newebpay_checkout(p_parent,p_child,p_plan,p_version,p_terms,p_date,p_previous,p_start);
  if offer ? 'error' then return offer; end if;
  update private_generation.billing_orders set first_charge=p_first
    where id=offer->>'order_id' and state='pending' and mandate_id is null
      and (first_charge is null or first_charge=p_first);
  if not found then raise exception 'payment_pending'; end if;
  return offer || jsonb_build_object('first_charge',p_first);
end $$;

create function public.receive_renewal_schedule(p_order text,p_channel text,p_key text,p_mandate text,p_dates text)
returns text language plpgsql security definer set search_path='' as $$
declare o private_generation.billing_orders%rowtype; expected text;
begin
  select * into strict o from private_generation.billing_orders where id=p_order and first_charge is not null
    and plan='monthly' and periods=3 and amount_twd=299 and confirmed_at is not null
    and ((p_channel='r' and p_key=return_key) or (p_channel='n' and p_key=notify_key)) for update;
  if p_mandate is null or p_mandate !~ '^[A-Za-z0-9]{1,20}$' or (o.mandate_id is not null and o.mandate_id<>p_mandate)
    then raise exception 'mandate_mismatch'; end if;
  if o.mandate_id=p_mandate then return 'duplicate'; end if;
  if o.state<>'pending' then raise exception 'invalid_state'; end if;
  select string_agg(to_char(o.first_charge+make_interval(months=>i),'YYYY-MM-DD'),',' order by i)
    into expected from generate_series(0,2) i;
  update private_generation.billing_orders set mandate_id=p_mandate,
    review_at=case when p_dates is distinct from expected then now() else review_at end where id=o.id;
  if p_dates is distinct from expected then return 'review'; end if;
  return 'applied';
end $$;

-- Check actual authorization even if Notify arrives before the setup Return.
create function private_generation.guard_scheduled_charge() returns trigger
language plpgsql set search_path='' as $$
declare o private_generation.billing_orders%rowtype;
begin
  select * into strict o from private_generation.billing_orders where id=new.order_id;
  if o.first_charge is not null and (o.review_at is not null or
    (new.paid_at at time zone 'Asia/Taipei')::date<>(o.first_charge+make_interval(months=>new.installment-1))::date)
    then raise exception 'schedule_mismatch'; end if;
  return new;
end $$;
create trigger check_scheduled_charge before insert on private_generation.billing_transactions
  for each row execute function private_generation.guard_scheduled_charge();

create function public.my_billing_renewals() returns table(child_id uuid,order_id text,plan text,
  prior_plan text,starts_at timestamptz,first_charge date,stage text,can_stop boolean)
language sql stable security definer set search_path='' as $$
  select o.child_id,o.id,o.plan,prior.plan,o.renewal_start,o.first_charge,
    case when o.state='active' then 'paid' when o.review_at is not null then 'review'
      when o.mandate_id is not null then 'scheduled' else 'pending' end,
    o.plan='monthly' and o.mandate_id is not null and o.stopped_at is null
  from private_generation.billing_orders o join private_generation.billing_orders prior on prior.id=o.renews_order
  join public.children c on c.id=o.child_id and c.parent_id=o.parent_id
  where o.parent_id=auth.uid() and ((o.state='pending' and o.confirmed_at is not null)
    or (o.state='active' and o.started_at>now()))
$$;
revoke all on function public.schedule_monthly_renewal(uuid,uuid,text,text,text,date,text,timestamptz,date),
  public.receive_renewal_schedule(text,text,text,text,text),private_generation.guard_scheduled_charge(),
  public.my_billing_renewals() from public,anon,authenticated;
grant execute on function public.schedule_monthly_renewal(uuid,uuid,text,text,text,date,text,timestamptz,date),
  public.receive_renewal_schedule(text,text,text,text,text) to service_role;
grant execute on function public.my_billing_renewals() to authenticated;

create or replace function public.newebpay_termination(p_parent uuid,p_child uuid,p_order text,p_confirmed_mandate text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare ord private_generation.billing_orders%rowtype;
begin
  perform 1 from public.enrollment_settings where key='default' for update;
  select * into strict ord from private_generation.billing_orders where child_id=p_child and parent_id=p_parent
    and id=p_order and (state='active' or (state='pending' and first_charge is not null)) and plan='monthly' and mandate_id is not null for update;
  if p_confirmed_mandate is not null then
    if p_confirmed_mandate<>ord.mandate_id then raise exception 'mandate_mismatch'; end if;
    update private_generation.billing_orders set state=case when state='pending' then 'void' else state end, stopped_at=coalesce(stopped_at,now()) where id=ord.id;
    update public.subscriptions set cancel_at_period_end=true,updated_at=now()
      where child_id=p_child and provider='newebpay' and provider_subscription_id=ord.id;
  end if;
  return jsonb_build_object('order_id',ord.id,'mandate',ord.mandate_id,'paid_until',ord.paid_until,
    'stopped',ord.stopped_at is not null or p_confirmed_mandate is not null or
      ord.periods=(select count(*) from private_generation.billing_transactions where order_id=ord.id));
end $$;
