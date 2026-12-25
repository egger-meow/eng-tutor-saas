-- Polish Child LINE binding lifecycle:
-- 1. Return previous_line_user_id from service_redeem_child_bind_code so rebinding
--    revokes the old phone's per-user Child Rich Menu.
-- 2. Add service_unbind_child_line RPC to atomically delete the binding and any
--    unconsumed 6-digit bind codes while returning the previous line_user_id.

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
  v_prev_line_user_id text;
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

  select b.line_user_id
  into v_prev_line_user_id
  from public.child_line_bindings b
  where b.child_id = v_child.id
    and b.line_user_id <> v_line_user_id
  limit 1;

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
    'previous_line_user_id', v_prev_line_user_id,
    'latest_material_id', v_latest_id,
    'latest_material_title', v_latest_title
  );
end;
$$;

revoke all on function public.service_redeem_child_bind_code(text, text, text) from public, anon, authenticated;
grant execute on function public.service_redeem_child_bind_code(text, text, text) to service_role;

create or replace function public.service_unbind_child_line(
  p_parent_id uuid,
  p_child_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prev_line_user_id text;
begin
  perform 1
  from public.children c
  where c.id = p_child_id
    and c.parent_id = p_parent_id
  for update;

  if not found then
    raise exception 'CHILD_NOT_FOUND_OR_FORBIDDEN';
  end if;

  delete from public.child_line_bindings b
  where b.child_id = p_child_id
    and b.parent_id = p_parent_id
  returning b.line_user_id into v_prev_line_user_id;

  delete from private_generation.child_line_bind_codes bc
  where bc.child_id = p_child_id
    and bc.consumed_at is null;

  return v_prev_line_user_id;
end;
$$;

revoke all on function public.service_unbind_child_line(uuid, uuid) from public, anon, authenticated;
grant execute on function public.service_unbind_child_line(uuid, uuid) to service_role;
