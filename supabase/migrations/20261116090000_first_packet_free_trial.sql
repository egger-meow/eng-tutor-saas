-- Replace the global 100-child free pilot with one free canonical packet per child.
-- Preserve accepted real-family work without extending entitlement to future requests.
lock table public.enrollment_settings in share row exclusive mode;
lock table public.generation_jobs in share row exclusive mode;

create table private_generation.pre_trial_cutover_jobs (
  job_id uuid primary key references public.generation_jobs(id) on delete cascade,
  accepted_at timestamptz not null default now()
);
alter table private_generation.pre_trial_cutover_jobs enable row level security;
revoke all on private_generation.pre_trial_cutover_jobs from public, anon, authenticated;

insert into private_generation.pre_trial_cutover_jobs(job_id)
select j.id from public.generation_jobs j
join public.children c on c.id=j.child_id and c.is_active and not c.is_internal_test
where j.status in ('pending','claimed')
  and not exists (select 1 from public.waitlist w where w.child_id=c.id and w.status='waiting')
  and (
    exists (select 1 from public.material_generation_requests r where r.generation_job_id=j.id and r.child_id=c.id)
    or exists (select 1 from private_generation.material_replacement_jobs r where r.job_id=j.id)
    or (j.source_material_id is null and not exists (select 1 from public.materials m where m.child_id=c.id)
      and exists (select 1 from public.subscriptions s where s.child_id=c.id and s.provider in ('beta','paddle')))
  );

update public.enrollment_settings
set free_pilot_enabled=false, free_pilot_ended_at=coalesce(free_pilot_ended_at,now()), updated_at=now()
where key='default';

create or replace function public.prevent_pilot_reopening()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.free_pilot_enabled or new.free_pilot_ended_at is null then
    raise exception 'The free pilot was replaced by the first-packet trial and cannot be reopened';
  end if;
  return new;
end $$;

create function private_generation.has_followup_entitlement(p_child_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from public.children c where c.id=p_child_id and c.is_active and (
      c.is_internal_test
      or exists (select 1 from public.generation_test_mode_sessions t where t.child_id=c.id and t.is_enabled)
      or exists (select 1 from public.subscriptions s where s.child_id=c.id and s.provider='paddle'
        and s.status in ('active','trialing') and (s.current_period_end is null or s.current_period_end>now()))
    )
  );
$$;
revoke all on function private_generation.has_followup_entitlement(uuid) from public, anon, authenticated;
grant execute on function private_generation.has_followup_entitlement(uuid) to service_role;

create function private_generation.has_generation_entitlement(p_job_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from public.generation_jobs j join public.children c on c.id=j.child_id and c.is_active
    where j.id=p_job_id and (
      private_generation.has_followup_entitlement(c.id)
      or exists (select 1 from private_generation.pre_trial_cutover_jobs old where old.job_id=j.id)
      -- A corrective replacement delivers the same already-granted packet.
      or exists (select 1 from private_generation.material_replacement_jobs r where r.job_id=j.id)
      or (
        j.source_material_id is null
        and not exists (select 1 from public.materials m where m.child_id=c.id)
        and exists (select 1 from public.subscriptions s where s.child_id=c.id and s.provider='beta')
        and not exists (select 1 from public.waitlist w where w.child_id=c.id and w.status='waiting')
      )
    )
  );
$$;
revoke all on function private_generation.has_generation_entitlement(uuid) from public, anon, authenticated;
grant execute on function private_generation.has_generation_entitlement(uuid) to service_role;

-- Keep the established quota, ownership, idempotency, locking and claim limits.
-- Fail closed if the reviewed function bodies have drifted.
do $migration$
declare definition text; patched text; old_guard text;
begin
  definition:=replace(pg_get_functiondef('public.request_next_after_student_submission(uuid)'::regprocedure),chr(13),'');
  old_guard:=substring(definition from '  -- Match the claim path''s operator-owned internal-test entitlement\.[\s\S]*?then raise exception ''ACTIVE_ENTITLEMENT_REQUIRED''; end if;');
  if old_guard is null then raise exception 'student request entitlement definition drifted'; end if;
  execute replace(definition,old_guard,
    '  if not private_generation.has_followup_entitlement(v_child.id) then raise exception ''ACTIVE_ENTITLEMENT_REQUIRED''; end if;');

  definition:=replace(pg_get_functiondef('public.submit_feedback_and_request_next_material(uuid,uuid,smallint,integer,text,text,text,text)'::regprocedure),chr(13),'');
  old_guard:=substring(definition from '  if not exists \([\s\S]*?then raise exception ''active service entitlement required''; end if;');
  if old_guard is null then raise exception 'paper request entitlement definition drifted'; end if;
  patched:=replace(definition,old_guard,'');
  -- Historical paper feedback must remain writable even without a subscription.
  -- Persist it first, then refuse to create a new paid follow-up.
  patched:=replace(patched,'  -- Service months are anchored',
    '  if not private_generation.has_followup_entitlement(p_child_id) then'||chr(10)||
    '    return jsonb_build_object(''feedbackSaved'',true,''requested'',false,''reason'',''SUBSCRIPTION_REQUIRED'');'||chr(10)||
    '  end if;'||chr(10)||'  -- Service months are anchored');
  if position('SUBSCRIPTION_REQUIRED' in patched)=0 then raise exception 'paper feedback save boundary drifted'; end if;
  execute patched;

  -- An unfinished trial can still hold its existing operational seat after the
  -- legacy Beta reservation clock. Checkout must not reject its own seat as full.
  definition:=replace(pg_get_functiondef('public.prepare_paddle_checkout_v2(uuid,uuid,text,text)'::regprocedure),chr(13),'');
  patched:=replace(definition,'if locked_count >= settings.capacity then',
    'if locked_count >= settings.capacity and not exists ('||
    'select 1 from public.generation_jobs j where j.child_id=p_child_id and j.status in (''pending'',''claimed'')'||
    ' and private_generation.has_generation_entitlement(j.id)) then');
  if patched=definition then raise exception 'checkout capacity definition drifted'; end if;
  -- The November Terms must be accepted before creating a new paid checkout.
  if position('2026-08-26-v2' in patched)=0 then raise exception 'checkout Terms definition drifted'; end if;
  patched:=replace(patched,'2026-08-26-v2','2026-11-16-v1');
  execute patched;

  definition:=replace(pg_get_functiondef('public.accept_current_terms(text)'::regprocedure),chr(13),'');
  patched:=replace(definition,'2026-08-26-v2','2026-11-16-v1');
  if patched=definition then raise exception 'Terms acceptance definition drifted'; end if;
  execute patched;
  definition:=replace(pg_get_functiondef('public.prepare_paddle_checkout(uuid,uuid,text)'::regprocedure),chr(13),'');
  patched:=replace(definition,'2026-08-26-v2','2026-11-16-v1');
  if patched=definition then raise exception 'legacy checkout Terms definition drifted'; end if;
  execute patched;

  definition:=replace(pg_get_functiondef('private_generation.claim_due_generation_jobs(text)'::regprocedure),chr(13),'');
  old_guard:=substring(definition from '    where \(\n      -- 1\. Internal test child[\s\S]*?\n    \)\n      and \(');
  if old_guard is null then raise exception 'normal claim entitlement definition drifted'; end if;
  patched:=replace(definition,old_guard,'    where private_generation.has_generation_entitlement(job.id)'||chr(10)||'      and (');
  if position('-- 3. Free Pilot Entitlement' in patched)>0 then raise exception 'normal claim has an unpatched entitlement branch'; end if;
  execute patched;

  definition:=replace(pg_get_functiondef('private_generation.claim_week1_fast_generation_jobs(text)'::regprocedure),chr(13),'');
  patched:=replace(definition,'where job.source_material_id is null',
    'where job.source_material_id is null and private_generation.has_generation_entitlement(job.id)');
  if patched=definition then raise exception 'Week 1 claim definition drifted'; end if;
  execute patched;

  definition:=replace(pg_get_functiondef('public.get_student_material_submission(uuid)'::regprocedure),chr(13),'');
  patched:=replace(definition,'''next_request_status'',v_next_status',
    '''can_request_next'',private_generation.has_followup_entitlement(v_submission.child_id),''next_request_status'',v_next_status');
  if patched=definition then raise exception 'submission projection definition drifted'; end if;
  execute patched;
end $migration$;

-- Defense in depth for every follow-up insert, including direct service-side callers.
create function private_generation.require_paid_followup_job()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status in ('pending','claimed') and new.source_material_id is not null and new.idempotency_key not like 'quality-replacement:%'
    and not private_generation.has_followup_entitlement(new.child_id) then
    raise exception 'ACTIVE_ENTITLEMENT_REQUIRED';
  end if;
  return new;
end $$;
revoke all on function private_generation.require_paid_followup_job() from public, anon, authenticated;
create trigger zz_generation_jobs_require_paid_followup
before insert on public.generation_jobs for each row
execute function private_generation.require_paid_followup_job();

-- Capacity counts paid children, unfinished first trials, accepted work and reservations.
-- Completed unpaid trials do not occupy a continuing service seat.
create or replace function private_generation.locked_capacity_count()
returns integer language sql stable security definer set search_path='' as $$
  select count(distinct child_id)::integer from (
    select c.id as child_id from public.children c
    where c.is_active and not c.is_internal_test and (
      exists (select 1 from public.subscriptions s where s.child_id=c.id and s.provider='paddle'
        and s.status in ('trialing','active','past_due','paused'))
      -- Preserve the existing short onboarding seat reservation, independently
      -- of the packet-based free entitlement (which has no time expiry).
      or exists (select 1 from public.subscriptions s where s.child_id=c.id and s.provider='beta'
        and coalesce(s.current_period_end,s.created_at+interval '14 days')>now()
        and not exists (select 1 from public.waitlist w where w.child_id=c.id and w.status='waiting'))
      or exists (select 1 from public.generation_jobs j where j.child_id=c.id and j.status in ('pending','claimed')
        and private_generation.has_generation_entitlement(j.id))
    )
    union
    select w.child_id from public.waitlist w join public.children c on c.id=w.child_id
      where w.status='released' and c.is_active and not c.is_internal_test
    union
    select claim.child_id from private_generation.capacity_checkout_claims claim
      join public.children c on c.id=claim.child_id and c.is_active and not c.is_internal_test
      where (claim.status='pending' and claim.reservation_expires_at>now())
        or claim.status in ('bound','release_pending')
  ) occupied;
$$;
