-- Child LINE Official Account binding, 6-digit single-use bind codes,
-- revocable child LINE study access tokens, and child LINE push observability.

-- ============================================================================
-- 1. Core tables & schema extensions
-- ============================================================================

create table if not exists public.child_line_bindings (
  child_id uuid primary key references public.children (id) on delete cascade,
  parent_id uuid not null references public.profiles (id) on delete cascade,
  line_user_id text not null unique,
  line_display_name text,
  is_friend boolean not null default true,
  unfollowed_at timestamptz,
  linked_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists child_line_bindings_parent_id_idx
  on public.child_line_bindings (parent_id);

create index if not exists child_line_bindings_line_user_id_idx
  on public.child_line_bindings (line_user_id);

drop trigger if exists child_line_bindings_touch_updated_at on public.child_line_bindings;
create trigger child_line_bindings_touch_updated_at
  before update on public.child_line_bindings
  for each row execute function private_generation.touch_updated_at();

alter table public.child_line_bindings enable row level security;

drop policy if exists child_line_bindings_select_own on public.child_line_bindings;
create policy child_line_bindings_select_own
  on public.child_line_bindings
  for select
  to authenticated
  using (parent_id = (select auth.uid()));

drop policy if exists child_line_bindings_delete_own on public.child_line_bindings;
create policy child_line_bindings_delete_own
  on public.child_line_bindings
  for delete
  to authenticated
  using (parent_id = (select auth.uid()));

revoke all on table public.child_line_bindings from public, anon;
grant select, delete on table public.child_line_bindings to authenticated;
grant all on table public.child_line_bindings to service_role;

create table if not exists private_generation.child_line_bind_codes (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children (id) on delete cascade,
  parent_id uuid not null references public.profiles (id) on delete cascade,
  code_hash text not null unique,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists child_line_bind_codes_active_child_idx
  on private_generation.child_line_bind_codes (child_id)
  where consumed_at is null;

revoke all on table private_generation.child_line_bind_codes from public, anon, authenticated;
grant all on table private_generation.child_line_bind_codes to service_role;

create table if not exists public.child_line_access_tokens (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children (id) on delete cascade,
  binding_line_user_id text not null references public.child_line_bindings (line_user_id) on delete cascade,
  material_id uuid references public.materials (id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists child_line_access_tokens_child_id_idx
  on public.child_line_access_tokens (child_id);

create index if not exists child_line_access_tokens_binding_line_idx
  on public.child_line_access_tokens (binding_line_user_id);

alter table public.child_line_access_tokens enable row level security;
revoke all on table public.child_line_access_tokens from public, anon, authenticated;
grant all on table public.child_line_access_tokens to service_role;

alter table public.line_chat_states
  add column if not exists pending_action text check (pending_action is null or pending_action in ('awaiting_child_bind_code')),
  add column if not exists pending_action_expires_at timestamptz,
  add column if not exists bind_failed_attempts integer not null default 0 check (bind_failed_attempts >= 0),
  add column if not exists bind_locked_until timestamptz;

alter table public.material_email_deliveries
  add column if not exists child_line_push_status text check (child_line_push_status is null or child_line_push_status in ('sent', 'failed', 'skipped')),
  add column if not exists child_line_push_error text;

-- ============================================================================
-- 2. Child archive cleanup trigger
-- ============================================================================

create or replace function private_generation.revoke_child_line_on_child_archive()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.is_active is true and new.is_active is false then
    delete from public.child_line_bindings
    where child_id = new.id;

    delete from private_generation.child_line_bind_codes
    where child_id = new.id
      and consumed_at is null;
  end if;
  return new;
end;
$$;

revoke all on function private_generation.revoke_child_line_on_child_archive() from public, anon, authenticated;

drop trigger if exists trg_revoke_child_line_on_child_archive on public.children;
create trigger trg_revoke_child_line_on_child_archive
  after update of is_active on public.children
  for each row
  execute function private_generation.revoke_child_line_on_child_archive();

-- ============================================================================
-- 3. Service-role RPCs for Child LINE Binding & Worker Notification Context
-- ============================================================================

create or replace function public.service_create_child_bind_code(
  p_parent_id uuid,
  p_child_id uuid,
  p_code_hash text,
  p_ttl_seconds integer default 900
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expires_at timestamptz;
begin
  if p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'INVALID_CODE_HASH';
  end if;

  perform 1
  from public.children c
  where c.id = p_child_id
    and c.parent_id = p_parent_id
    and c.is_active = true
  for update;

  if not found then
    raise exception 'CHILD_NOT_FOUND_OR_FORBIDDEN';
  end if;

  delete from private_generation.child_line_bind_codes
  where expires_at < now() - interval '1 day';

  delete from private_generation.child_line_bind_codes
  where child_id = p_child_id
    and consumed_at is null;

  v_expires_at := now() + make_interval(secs => greatest(60, least(coalesce(p_ttl_seconds, 900), 1800)));

  insert into private_generation.child_line_bind_codes (
    child_id,
    parent_id,
    code_hash,
    expires_at
  ) values (
    p_child_id,
    p_parent_id,
    p_code_hash,
    v_expires_at
  );

  return v_expires_at;
end;
$$;

revoke all on function public.service_create_child_bind_code(uuid, uuid, text, integer) from public, anon, authenticated;
grant execute on function public.service_create_child_bind_code(uuid, uuid, text, integer) to service_role;

create or replace function public.service_redeem_child_bind_code(
  p_line_user_id text,
  p_code_hash text,
  p_line_display_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_line_user_id text := nullif(trim(coalesce(p_line_user_id, '')), '');
  v_code private_generation.child_line_bind_codes%rowtype;
  v_child public.children%rowtype;
  v_latest_id uuid;
  v_latest_title text;
begin
  if v_line_user_id is null then
    return jsonb_build_object('ok', false, 'error', 'LINE_USER_ID_REQUIRED');
  end if;

  if p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'CODE_INVALID_OR_EXPIRED');
  end if;

  if exists (
    select 1
    from public.parent_line_bindings pb
    where pb.line_user_id = v_line_user_id
  ) then
    return jsonb_build_object('ok', false, 'error', 'PARENT_ACCOUNT_CONFLICT');
  end if;

  select bc.*
  into v_code
  from private_generation.child_line_bind_codes bc
  where bc.code_hash = p_code_hash
    and bc.consumed_at is null
    and bc.expires_at > now()
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'CODE_INVALID_OR_EXPIRED');
  end if;

  select c.*
  into v_child
  from public.children c
  where c.id = v_code.child_id
    and c.parent_id = v_code.parent_id
    and c.is_active = true
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'CHILD_INACTIVE');
  end if;

  update private_generation.child_line_bind_codes
  set consumed_at = now()
  where id = v_code.id;

  delete from public.child_line_bindings
  where child_id = v_child.id
     or line_user_id = v_line_user_id;

  insert into public.child_line_bindings (
    child_id,
    parent_id,
    line_user_id,
    line_display_name,
    is_friend,
    unfollowed_at,
    linked_at,
    updated_at
  ) values (
    v_child.id,
    v_child.parent_id,
    v_line_user_id,
    nullif(trim(coalesce(p_line_display_name, '')), ''),
    true,
    null,
    now(),
    now()
  );

  select
    m.id,
    coalesce(m.generation_summary->>'title', m.canonical_source->'metadata'->>'title', '本週英文教材')
  into v_latest_id, v_latest_title
  from public.materials m
  join public.generation_jobs j on j.material_id = m.id and j.child_id = m.child_id
  where m.child_id = v_child.id
    and j.status = 'completed'
    and j.completed_at is not null
    and j.release_at <= now()
  order by j.release_at desc, m.created_at desc
  limit 1;

  return jsonb_build_object(
    'ok', true,
    'child_id', v_child.id,
    'parent_id', v_child.parent_id,
    'child_name', v_child.display_name,
    'latest_material_id', v_latest_id,
    'latest_material_title', v_latest_title
  );
end;
$$;

revoke all on function public.service_redeem_child_bind_code(text, text, text) from public, anon, authenticated;
grant execute on function public.service_redeem_child_bind_code(text, text, text) to service_role;

create or replace function public.service_issue_child_line_access_token(
  p_child_id uuid,
  p_line_user_id text,
  p_token_hash text,
  p_material_id uuid default null,
  p_ttl_days integer default 90
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_line_user_id text := nullif(trim(coalesce(p_line_user_id, '')), '');
begin
  if v_line_user_id is null or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return false;
  end if;

  if not exists (
    select 1
    from public.child_line_bindings b
    join public.children c on c.id = b.child_id and c.is_active = true
    where b.child_id = p_child_id
      and b.line_user_id = v_line_user_id
      and b.is_friend = true
      and b.unfollowed_at is null
  ) then
    return false;
  end if;

  delete from public.child_line_access_tokens
  where child_id = p_child_id
    and expires_at < now() - interval '7 days';

  insert into public.child_line_access_tokens (
    child_id,
    binding_line_user_id,
    material_id,
    token_hash,
    expires_at
  ) values (
    p_child_id,
    v_line_user_id,
    p_material_id,
    p_token_hash,
    now() + make_interval(days => greatest(1, least(coalesce(p_ttl_days, 90), 180)))
  );

  return true;
end;
$$;

revoke all on function public.service_issue_child_line_access_token(uuid, text, text, uuid, integer) from public, anon, authenticated;
grant execute on function public.service_issue_child_line_access_token(uuid, text, text, uuid, integer) to service_role;

create or replace function public.child_line_resolve_access_token(p_token_hash text)
returns table (
  token_id uuid,
  child_id uuid,
  parent_id uuid,
  display_name text,
  grade smallint,
  study_desk_reveal_results boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token public.child_line_access_tokens%rowtype;
  v_child public.children%rowtype;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return;
  end if;

  select t.*
  into v_token
  from public.child_line_access_tokens t
  join public.child_line_bindings b
    on b.child_id = t.child_id
   and b.line_user_id = t.binding_line_user_id
  where t.token_hash = p_token_hash
    and t.revoked_at is null
    and t.expires_at > now()
  limit 1;

  if not found then
    return;
  end if;

  select c.*
  into v_child
  from public.children c
  where c.id = v_token.child_id
    and c.is_active = true
  limit 1;

  if not found then
    return;
  end if;

  update public.child_line_access_tokens
  set last_used_at = now()
  where id = v_token.id;

  return query select
    v_token.id,
    v_child.id,
    v_child.parent_id,
    v_child.display_name,
    v_child.grade,
    v_child.study_desk_reveal_results;
end;
$$;

revoke all on function public.child_line_resolve_access_token(text) from public, anon, authenticated;
grant execute on function public.child_line_resolve_access_token(text) to service_role;

create or replace function public.worker_get_material_notification_context(
  p_material_id uuid,
  p_child_id uuid,
  p_parent_id uuid
)
returns table (
  child_name text,
  week_number integer,
  title text,
  personalization_reasons jsonb,
  estimated_minutes integer,
  serial_episode_number integer,
  serial_arc_title_zh text,
  exam_sprint_active boolean,
  exam_label text,
  parent_line_user_id text,
  parent_line_is_friend boolean,
  parent_line_unfollowed_at timestamptz,
  child_line_user_id text,
  child_line_is_friend boolean,
  child_line_unfollowed_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.display_name,
    coalesce(
      nullif((m.canonical_source->'metadata'->>'weekNumber')::integer, 0),
      nullif((m.generation_summary->>'weekNumber')::integer, 0),
      1
    ),
    coalesce(
      nullif(trim(m.generation_summary->>'title'), ''),
      nullif(trim(m.canonical_source->'metadata'->>'title'), '')
    ),
    coalesce(
      m.generation_summary->'personalizationReasons',
      m.canonical_source->'parentSummary'->'personalizationZh',
      '[]'::jsonb
    ),
    nullif(
      coalesce(
        (m.canonical_source->'metadata'->>'estimatedMinutes')::integer,
        (m.generation_summary->>'estimatedMinutes')::integer
      ),
      0
    ),
    (m.canonical_source->'studentLesson'->'serialEpisode'->>'episodeNumber')::integer,
    nullif(trim(m.canonical_source->'studentLesson'->'serialEpisode'->>'arcTitleZh'), ''),
    (c.upcoming_exam_date is not null and (c.upcoming_exam_date - current_date) between 0 and 14),
    nullif(trim(c.upcoming_exam_label), ''),
    pb.line_user_id,
    coalesce(pb.is_friend, false),
    pb.unfollowed_at,
    cb.line_user_id,
    coalesce(cb.is_friend, false),
    cb.unfollowed_at
  from public.materials m
  join public.children c on c.id = m.child_id and c.parent_id = p_parent_id
  left join public.parent_line_bindings pb on pb.parent_id = c.parent_id
  left join public.child_line_bindings cb on cb.child_id = c.id and cb.parent_id = c.parent_id
  where m.id = p_material_id
    and m.child_id = p_child_id
  limit 1;
$$;

revoke all on function public.worker_get_material_notification_context(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.worker_get_material_notification_context(uuid, uuid, uuid) to service_role;

create or replace function public.worker_record_child_line_push_result(
  p_delivery_id uuid,
  p_status text,
  p_error text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_status not in ('sent', 'failed', 'skipped') then
    raise exception 'invalid child line push status';
  end if;

  update public.material_email_deliveries
  set child_line_push_status = p_status,
      child_line_push_error = case
        when p_status = 'sent' then null
        else left(nullif(trim(coalesce(p_error, '')), ''), 1000)
      end,
      updated_at = now()
  where id = p_delivery_id;

  return found;
end;
$$;

revoke all on function public.worker_record_child_line_push_result(uuid, text, text) from public, anon, authenticated;
grant execute on function public.worker_record_child_line_push_result(uuid, text, text) to service_role;
