-- Wave 1-3 (P0-1): Add 14-day default expiry to child_study_desk_tokens
-- while preserving legacy nullable rows and existing learning drafts/submissions.

alter table public.child_study_desk_tokens
  add column if not exists expires_at timestamptz;

create or replace function private_study.resolve_study_desk_token(p_token_hash text)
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
  v_token public.child_study_desk_tokens%rowtype;
  v_child public.children%rowtype;
begin
  if p_token_hash is null or char_length(trim(p_token_hash)) < 16 then
    return;
  end if;

  select t.* into v_token
  from public.child_study_desk_tokens t
  where t.token_hash = p_token_hash
    and t.revoked_at is null
    and (t.expires_at is null or t.expires_at > now())
  limit 1;

  if not found then
    return;
  end if;

  select c.* into v_child
  from public.children c
  where c.id = v_token.child_id
    and c.parent_id = v_token.parent_id
    and c.is_active = true
  limit 1;

  if not found then
    return;
  end if;

  update public.child_study_desk_tokens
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

revoke all on function private_study.resolve_study_desk_token(text) from public, anon, authenticated;
grant execute on function private_study.resolve_study_desk_token(text) to service_role;

drop function if exists public.study_desk_rotate_token(uuid, uuid, text);

create or replace function public.study_desk_rotate_token(
  p_child_id uuid,
  p_parent_id uuid,
  p_token_hash text,
  p_expires_at timestamptz default (now() + interval '14 days')
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  issued_at timestamptz;
begin
  perform 1 from public.children
    where id = p_child_id and parent_id = p_parent_id and is_active
    for update;
  if not found then raise exception 'CHILD_NOT_FOUND_OR_FORBIDDEN'; end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'INVALID_TOKEN_HASH';
  end if;

  update public.child_study_desk_tokens set revoked_at = clock_timestamp()
    where child_id = p_child_id and revoked_at is null;
  insert into public.child_study_desk_tokens(child_id, parent_id, token_hash, created_at, expires_at)
    values (p_child_id, p_parent_id, p_token_hash, clock_timestamp(), p_expires_at)
    returning created_at into issued_at;
  return issued_at;
end;
$$;

revoke all on function public.study_desk_rotate_token(uuid, uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.study_desk_rotate_token(uuid, uuid, text, timestamptz) to service_role;
