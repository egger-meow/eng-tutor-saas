-- Phase 4 (Lean): Pricing v2 (NT$149/mo, NT$990/yr), disable Founding 30 allocation,
-- bump Terms version to 2026-12-20-v1, and decouple paid-provider checks for future
-- multi-provider flexibility (Paddle active default; NewebPay-ready slots).

-- 1. Central helper identifying paid subscription providers.
create or replace function private_generation.is_paid_provider(p_provider text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_provider in ('paddle', 'newebpay'), false);
$$;
revoke all on function private_generation.is_paid_provider(text) from public, anon, authenticated;
grant execute on function private_generation.is_paid_provider(text) to service_role;

-- 2. Provider-agnostic subscription columns for future prepaid / non-auto-renew plans.
alter table public.subscriptions
  add column if not exists auto_renew boolean not null default true,
  add column if not exists provider_metadata jsonb not null default '{}'::jsonb;

-- 3. Disable Founding 30 program for all new checkouts (0 existing Founding subscribers).
alter table public.enrollment_settings
  add column if not exists founding_program_enabled boolean not null default false;

update public.enrollment_settings
set founding_program_enabled = false,
    updated_at = now()
where key = 'default';

-- 4. Allow future NewebPay webhook source in lifecycle audit table.
alter table public.subscription_lifecycle_events
  drop constraint if exists subscription_lifecycle_events_source_check;

alter table public.subscription_lifecycle_events
  add constraint subscription_lifecycle_events_source_check
  check (source in ('paddle_webhook', 'newebpay_webhook', 'internal_beta', 'internal_billing_action'));

-- 5. Generalize follow-up entitlement check to any paid provider.
create or replace function private_generation.has_followup_entitlement(p_child_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.children c where c.id = p_child_id and c.is_active and (
      c.is_internal_test
      or exists (select 1 from public.generation_test_mode_sessions t where t.child_id = c.id and t.is_enabled)
      or exists (
        select 1 from public.subscriptions s
        where s.child_id = c.id
          and private_generation.is_paid_provider(s.provider)
          and s.status in ('active', 'trialing')
          and (s.current_period_end is null or s.current_period_end > now())
      )
    )
  );
$$;
revoke all on function private_generation.has_followup_entitlement(uuid) from public, anon, authenticated;
grant execute on function private_generation.has_followup_entitlement(uuid) to service_role;

-- 6. Generalize operational capacity count to any paid provider.
create or replace function private_generation.locked_capacity_count()
returns integer language sql stable security definer set search_path = '' as $$
  select count(distinct child_id)::integer from (
    select c.id as child_id from public.children c
    where c.is_active and not c.is_internal_test and (
      exists (
        select 1 from public.subscriptions s
        where s.child_id = c.id
          and private_generation.is_paid_provider(s.provider)
          and s.status in ('trialing', 'active', 'past_due', 'paused')
      )
      -- Preserve the existing short onboarding seat reservation, independently
      -- of the packet-based free entitlement (which has no time expiry).
      or exists (
        select 1 from public.subscriptions s
        where s.child_id = c.id
          and s.provider = 'beta'
          and coalesce(s.current_period_end, s.created_at + interval '14 days') > now()
          and not exists (select 1 from public.waitlist w where w.child_id = c.id and w.status = 'waiting')
      )
      or exists (
        select 1 from public.generation_jobs j
        where j.child_id = c.id
          and j.status in ('pending', 'claimed')
          and private_generation.has_generation_entitlement(j.id)
      )
    )
    union
    select w.child_id from public.waitlist w join public.children c on c.id = w.child_id
      where w.status = 'released' and c.is_active and not c.is_internal_test
    union
    select claim.child_id from private_generation.capacity_checkout_claims claim
      join public.children c on c.id = claim.child_id and c.is_active and not c.is_internal_test
      where (claim.status = 'pending' and claim.reservation_expires_at > now())
        or claim.status in ('bound', 'release_pending')
  ) occupied;
$$;

-- 7. Generalize lifecycle event trigger for Paddle and future NewebPay webhooks.
create or replace function private_generation.capture_subscription_lifecycle_event()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  lifecycle_type text;
  lifecycle_source text;
  lifecycle_source_event_id text;
  lifecycle_effective_at timestamptz;
begin
  if new.provider = 'internal_test' then return new; end if;
  if tg_op = 'INSERT' then
    lifecycle_type := case new.status
      when 'trialing' then 'trial_started'
      when 'active' then 'activated'
      when 'past_due' then 'past_due'
      when 'paused' then 'paused'
      when 'canceled' then 'canceled'
      else null
    end;
  elsif not coalesce(old.cancel_at_period_end, false) and coalesce(new.cancel_at_period_end, false) then
    lifecycle_type := 'cancel_scheduled';
  elsif old.status is distinct from new.status then
    lifecycle_type := case
      when new.status = 'trialing' then 'trial_started'
      when new.status = 'active' and old.status = 'trialing' then 'activated'
      when new.status = 'active' then 'resumed'
      when new.status = 'past_due' then 'past_due'
      when new.status = 'paused' then 'paused'
      when new.status = 'canceled' then 'canceled'
      else null
    end;
  elsif new.status = 'active' and new.current_period_end is not null
    and (old.current_period_end is null or new.current_period_end > old.current_period_end) then
    lifecycle_type := 'renewed';
  end if;
  if lifecycle_type is null then return new; end if;

  if private_generation.is_paid_provider(new.provider)
     and (tg_op = 'INSERT' or new.provider_event_at is distinct from old.provider_event_at) then
    lifecycle_source := case new.provider
      when 'newebpay' then 'newebpay_webhook'
      else 'paddle_webhook'
    end;
    lifecycle_effective_at := coalesce(new.provider_event_at, now());
    select event.event_id into lifecycle_source_event_id
    from public.billing_webhook_events as event
    where event.child_id = new.child_id
      and event.provider_subscription_id = new.provider_subscription_id
      and event.occurred_at = new.provider_event_at
    order by event.occurred_at desc, event.event_id desc
    limit 1;
  elsif new.provider = 'beta' then
    lifecycle_source := 'internal_beta';
    lifecycle_effective_at := now();
    lifecycle_source_event_id := 'subscription:' || new.id::text || ':' || lifecycle_type;
  else
    lifecycle_source := 'internal_billing_action';
    lifecycle_effective_at := now();
    lifecycle_source_event_id := null;
  end if;

  insert into public.subscription_lifecycle_events (
    subscription_id, child_id, event_type, source, source_event_id, effective_at, observed_status,
    plan_code, billing_interval, price_twd, current_period_start, current_period_end, cancel_at_period_end
  ) values (
    new.id, new.child_id, lifecycle_type, lifecycle_source, lifecycle_source_event_id, lifecycle_effective_at,
    new.status, new.plan_code, new.billing_interval, new.price_twd, new.current_period_start,
    new.current_period_end, coalesce(new.cancel_at_period_end, false)
  ) on conflict do nothing;
  return new;
end;
$$;
revoke all on function private_generation.capture_subscription_lifecycle_event() from public, anon, authenticated;

-- 8. Fail-closed patches for existing RPC definitions.
do $migration$
declare
  definition text;
  patched text;
begin
  -- 8a. archive_owned_child: guard any paid provider.
  definition := replace(pg_get_functiondef('public.archive_owned_child(uuid)'::regprocedure), chr(13), '');
  patched := replace(definition, 'v_subscription.provider = ''paddle''', 'private_generation.is_paid_provider(v_subscription.provider)');
  if patched = definition then
    raise exception 'archive_owned_child paid-provider guard drifted';
  end if;
  execute patched;

  -- 8b. prepare_paddle_checkout_v2: bump Terms version, generalize paid provider guard, skip Founding when disabled.
  definition := replace(pg_get_functiondef('public.prepare_paddle_checkout_v2(uuid,uuid,text,text)'::regprocedure), chr(13), '');
  if position('2026-11-16-v1' in definition) = 0 then
    raise exception 'prepare_paddle_checkout_v2 Terms version drifted';
  end if;
  patched := replace(definition, '2026-11-16-v1', '2026-12-20-v1');
  if position('child_subscription.provider = ''paddle''' in patched) = 0 then
    raise exception 'prepare_paddle_checkout_v2 provider guard drifted';
  end if;
  patched := replace(
    patched,
    'child_subscription.provider = ''paddle''',
    'private_generation.is_paid_provider(child_subscription.provider)'
  );
  if position('-- Annual checkout never receives Founder discount' in patched) = 0 then
    raise exception 'prepare_paddle_checkout_v2 Founding block marker drifted';
  end if;
  patched := replace(
    patched,
    '-- Annual checkout never receives Founder discount',
    '-- Founding 30 program is disabled for new checkouts when founding_program_enabled is false.' || chr(10) ||
    '  if not coalesce(settings.founding_program_enabled, false) then' || chr(10) ||
    '    return query select false, ''none''::text, null::uuid, null::text, out_capacity_claim_id, out_capacity_transaction_id, true, null::text;' || chr(10) ||
    '    return;' || chr(10) ||
    '  end if;' || chr(10) || chr(10) ||
    '  -- Annual checkout never receives Founder discount'
  );
  execute patched;

  -- 8c. accept_current_terms: bump Terms version.
  definition := replace(pg_get_functiondef('public.accept_current_terms(text)'::regprocedure), chr(13), '');
  patched := replace(definition, '2026-11-16-v1', '2026-12-20-v1');
  if patched = definition then
    raise exception 'accept_current_terms Terms version drifted';
  end if;
  execute patched;

  -- 8d. legacy prepare_paddle_checkout: bump Terms version.
  definition := replace(pg_get_functiondef('public.prepare_paddle_checkout(uuid,uuid,text)'::regprocedure), chr(13), '');
  patched := replace(definition, '2026-11-16-v1', '2026-12-20-v1');
  if patched = definition then
    raise exception 'prepare_paddle_checkout Terms version drifted';
  end if;
  execute patched;
end $migration$;
