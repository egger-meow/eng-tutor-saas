begin;

do $$
declare
  parent_a uuid := '00000000-0000-0000-0000-00000000a101';
  parent_b uuid := '00000000-0000-0000-0000-00000000b102';
  found_count integer;
  consumed_count integer;
  blocked boolean := false;
  consumed_row record;
begin
  insert into auth.users (id, email, raw_user_meta_data)
  values
    (parent_a, 'ParentA@Example.com', '{"display_name":"Parent A"}'::jsonb),
    (parent_b, 'parentb@example.com', '{"display_name":"Parent B"}'::jsonb);

  insert into public.parent_line_bindings (parent_id, line_user_id, line_display_name, is_friend)
  values
    (parent_a, 'U_line_parent_a', 'LINE A', true),
    (parent_b, 'U_line_parent_b', 'LINE B', false);

  -- Verify service_find_auth_user_by_email matches case-insensitively.
  select count(*) into found_count
  from public.service_find_auth_user_by_email('  parenta@example.com  ')
  where id = parent_a;
  if found_count <> 1 then
    raise exception 'Expected service_find_auth_user_by_email to match parent_a';
  end if;

  -- Verify worker_get_parent_line_binding returns parent_a binding.
  select count(*) into found_count
  from public.worker_get_parent_line_binding(parent_a)
  where line_user_id = 'U_line_parent_a' and is_friend = true;
  if found_count <> 1 then
    raise exception 'Expected worker_get_parent_line_binding to return parent_a';
  end if;

  -- Verify atomic one-time state creation & consumption + draft scrubbing.
  perform public.service_create_line_oauth_state(
    'hash_test_1',
    'nonce_1',
    'landing_onboarding',
    'https://paperbond.jjmowlab.com',
    '/dashboard',
    null,
    '{"displayName":"Kid","grade":7}'::jsonb,
    'anon_1',
    '2026-11-16-v1',
    '2026-08-16-v1',
    600
  );

  select * into consumed_row
  from public.service_consume_line_oauth_state('hash_test_1');

  if consumed_row.nonce <> 'nonce_1' or (consumed_row.onboarding_draft ->> 'displayName') <> 'Kid' then
    raise exception 'Expected state consumption to return nonce and onboarding_draft';
  end if;

  select count(*) into consumed_count
  from public.service_consume_line_oauth_state('hash_test_1');
  if consumed_count <> 0 then
    raise exception 'Expected consumed state to reject replay';
  end if;

  -- Verify RLS: Parent A can see only Parent A binding, cannot insert or see Parent B.
  perform set_config('request.jwt.claim.sub', parent_a::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  execute 'set local role authenticated';

  select count(*) into found_count from public.parent_line_bindings;
  if found_count <> 1 then
    raise exception 'Expected authenticated parent_a to see only 1 binding, got %', found_count;
  end if;

  begin
    insert into public.parent_line_bindings (parent_id, line_user_id)
    values (parent_a, 'U_forged');
  exception when insufficient_privilege then
    blocked := true;
  end;
  if not blocked then
    raise exception 'Expected authenticated insert into parent_line_bindings to fail';
  end if;

  blocked := false;
  begin
    perform public.service_find_auth_user_by_email('parentb@example.com');
  exception when insufficient_privilege then
    blocked := true;
  end;
  if not blocked then
    raise exception 'Expected authenticated call to service_find_auth_user_by_email to fail';
  end if;

  delete from public.parent_line_bindings where parent_id = parent_b;
  execute 'reset role';

  select count(*) into found_count
  from public.parent_line_bindings where parent_id = parent_b;
  if found_count <> 1 then
    raise exception 'Expected parent_a delete not to remove parent_b binding';
  end if;

  -- Verify anon cannot read parent_line_bindings.
  perform set_config('request.jwt.claim.role', 'anon', true);
  execute 'set local role anon';
  blocked := false;
  begin
    perform 1 from public.parent_line_bindings limit 1;
  exception when insufficient_privilege then
    blocked := true;
  end;
  if not blocked then
    raise exception 'Expected anon select on parent_line_bindings to fail';
  end if;
  execute 'reset role';
end $$;

rollback;
