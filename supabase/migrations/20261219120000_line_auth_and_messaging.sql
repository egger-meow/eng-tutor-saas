-- LINE Login, Google OAuth support, and LINE Official Account messaging bindings.

create table public.parent_line_bindings (
  parent_id uuid primary key references public.profiles (id) on delete cascade,
  line_user_id text not null unique,
  line_display_name text,
  line_picture_url text,
  line_email text,
  is_friend boolean not null default false,
  unfollowed_at timestamptz,
  linked_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index parent_line_bindings_line_user_id_idx
  on public.parent_line_bindings (line_user_id);

create trigger parent_line_bindings_touch_updated_at
  before update on public.parent_line_bindings
  for each row execute function private_generation.touch_updated_at();

alter table public.parent_line_bindings enable row level security;

create policy parent_line_bindings_select_own
  on public.parent_line_bindings
  for select
  to authenticated
  using (parent_id = (select auth.uid()));

create policy parent_line_bindings_delete_own
  on public.parent_line_bindings
  for delete
  to authenticated
  using (parent_id = (select auth.uid()));

revoke all on table public.parent_line_bindings from public, anon;
grant select, delete on table public.parent_line_bindings to authenticated;
grant all on table public.parent_line_bindings to service_role;

create table private_generation.line_oauth_states (
  state_hash text primary key,
  nonce text not null,
  flow text not null check (flow in ('login', 'bind', 'landing_onboarding')),
  redirect_origin text not null,
  return_path text not null default '/dashboard',
  parent_id uuid references public.profiles (id) on delete cascade,
  onboarding_draft jsonb,
  anonymous_id text,
  terms_version text,
  privacy_version text,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index line_oauth_states_expires_at_idx
  on private_generation.line_oauth_states (expires_at)
  where consumed_at is null;

revoke all on table private_generation.line_oauth_states from public, anon, authenticated;

create or replace function public.service_find_auth_user_by_email(p_email text)
returns table (
  id uuid,
  email text
)
language sql
security definer
set search_path = ''
as $$
  select u.id, u.email::text
  from auth.users u
  where lower(trim(coalesce(u.email, ''))) = lower(trim(coalesce(p_email, '')))
    and trim(coalesce(p_email, '')) <> ''
  order by u.created_at asc
  limit 1;
$$;

revoke all on function public.service_find_auth_user_by_email(text) from public, anon, authenticated;
grant execute on function public.service_find_auth_user_by_email(text) to service_role;

create or replace function public.worker_get_parent_line_binding(p_parent_id uuid)
returns table (
  line_user_id text,
  is_friend boolean,
  unfollowed_at timestamptz
)
language sql
security definer
set search_path = ''
as $$
  select b.line_user_id, b.is_friend, b.unfollowed_at
  from public.parent_line_bindings b
  where b.parent_id = p_parent_id
  limit 1;
$$;

revoke all on function public.worker_get_parent_line_binding(uuid) from public, anon, authenticated;
grant execute on function public.worker_get_parent_line_binding(uuid) to service_role;

create or replace function public.service_create_line_oauth_state(
  p_state_hash text,
  p_nonce text,
  p_flow text,
  p_redirect_origin text,
  p_return_path text,
  p_parent_id uuid default null,
  p_onboarding_draft jsonb default null,
  p_anonymous_id text default null,
  p_terms_version text default null,
  p_privacy_version text default null,
  p_ttl_seconds integer default 600
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_flow not in ('login', 'bind', 'landing_onboarding') then
    raise exception 'Invalid LINE OAuth flow';
  end if;

  if p_flow = 'bind' and p_parent_id is null then
    raise exception 'Bind flow requires parent_id';
  end if;

  delete from private_generation.line_oauth_states
  where expires_at < now() - interval '1 day';

  insert into private_generation.line_oauth_states (
    state_hash,
    nonce,
    flow,
    redirect_origin,
    return_path,
    parent_id,
    onboarding_draft,
    anonymous_id,
    terms_version,
    privacy_version,
    expires_at
  ) values (
    p_state_hash,
    p_nonce,
    p_flow,
    p_redirect_origin,
    p_return_path,
    p_parent_id,
    p_onboarding_draft,
    p_anonymous_id,
    p_terms_version,
    p_privacy_version,
    now() + make_interval(secs => greatest(60, least(coalesce(p_ttl_seconds, 600), 1800)))
  );
end;
$$;

revoke all on function public.service_create_line_oauth_state(text, text, text, text, text, uuid, jsonb, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.service_create_line_oauth_state(text, text, text, text, text, uuid, jsonb, text, text, text, integer) to service_role;

create or replace function public.service_consume_line_oauth_state(p_state_hash text)
returns table (
  nonce text,
  flow text,
  redirect_origin text,
  return_path text,
  parent_id uuid,
  onboarding_draft jsonb,
  anonymous_id text,
  terms_version text,
  privacy_version text
)
language sql
security definer
set search_path = ''
as $$
  with target as (
    select
      s.state_hash,
      s.nonce,
      s.flow,
      s.redirect_origin,
      s.return_path,
      s.parent_id,
      s.onboarding_draft,
      s.anonymous_id,
      s.terms_version,
      s.privacy_version
    from private_generation.line_oauth_states s
    where s.state_hash = p_state_hash
      and s.consumed_at is null
      and s.expires_at > now()
    for update
  ),
  scrubbed as (
    update private_generation.line_oauth_states s
    set consumed_at = now(),
        onboarding_draft = null
    from target t
    where s.state_hash = t.state_hash
  )
  select
    t.nonce,
    t.flow,
    t.redirect_origin,
    t.return_path,
    t.parent_id,
    t.onboarding_draft,
    t.anonymous_id,
    t.terms_version,
    t.privacy_version
  from target t;
$$;

revoke all on function public.service_consume_line_oauth_state(text) from public, anon, authenticated;
grant execute on function public.service_consume_line_oauth_state(text) to service_role;
