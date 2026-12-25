begin;

insert into auth.users (id, email)
values
  ('aaaaaaaa-1111-4111-8111-111111111111', 'parent-a@example.test'),
  ('bbbbbbbb-2222-4222-8222-222222222222', 'parent-b@example.test')
on conflict (id) do nothing;

insert into public.profiles (id, display_name)
values
  ('aaaaaaaa-1111-4111-8111-111111111111', 'Parent A'),
  ('bbbbbbbb-2222-4222-8222-222222222222', 'Parent B')
on conflict (id) do nothing;

insert into public.children (id, parent_id, display_name, grade, textbook_version, english_level, learning_goal)
values
  ('cccccccc-1111-4111-8111-111111111111', 'aaaaaaaa-1111-4111-8111-111111111111', 'Child A', 7, 'kangxuan', 'intermediate', 'CAP'),
  ('dddddddd-2222-4222-8222-222222222222', 'bbbbbbbb-2222-4222-8222-222222222222', 'Child B', 8, 'hanlin', 'intermediate', 'CAP')
on conflict (id) do nothing;

insert into public.parent_line_bindings (parent_id, line_user_id, is_friend)
values
  ('aaaaaaaa-1111-4111-8111-111111111111', 'U_PARENT_A', true)
on conflict (parent_id) do nothing;

do $$
declare
  v_expires timestamptz;
  v_conflict jsonb;
  v_redeem jsonb;
  v_replay jsonb;
  v_token_ok boolean;
  v_resolved_count integer;
  v_rebind jsonb;
  v_unbound_line_id text;
  v_pending_code_count integer;
begin
  -- 1. Create bind code for Child A
  v_expires := public.service_create_child_bind_code(
    'aaaaaaaa-1111-4111-8111-111111111111',
    'cccccccc-1111-4111-8111-111111111111',
    repeat('a', 64),
    900
  );
  assert v_expires > now(), 'bind code expiry must be in future';

  -- 2. Parent LINE user cannot bind as a child
  v_conflict := public.service_redeem_child_bind_code('U_PARENT_A', repeat('a', 64), 'Parent A');
  assert (v_conflict->>'ok')::boolean = false, 'parent LINE user must be rejected';
  assert v_conflict->>'error' = 'PARENT_ACCOUNT_CONFLICT', 'expected PARENT_ACCOUNT_CONFLICT';

  -- 3. Child LINE user redeems code successfully
  v_redeem := public.service_redeem_child_bind_code('U_CHILD_A', repeat('a', 64), 'Kiddo');
  assert (v_redeem->>'ok')::boolean = true, 'valid child bind must succeed';
  assert v_redeem->>'child_id' = 'cccccccc-1111-4111-8111-111111111111', 'must bind Child A';

  -- 4. Single-use replay must be rejected
  v_replay := public.service_redeem_child_bind_code('U_CHILD_OTHER', repeat('a', 64), 'Other');
  assert (v_replay->>'ok')::boolean = false, 'replayed code must be rejected';
  assert v_replay->>'error' = 'CODE_INVALID_OR_EXPIRED', 'expected CODE_INVALID_OR_EXPIRED';

  -- 5. Issue & resolve child LINE access token
  v_token_ok := public.service_issue_child_line_access_token(
    'cccccccc-1111-4111-8111-111111111111',
    'U_CHILD_A',
    repeat('b', 64),
    null,
    90
  );
  assert v_token_ok = true, 'token issuance for bound friend child must succeed';

  select count(*) into v_resolved_count
  from public.child_line_resolve_access_token(repeat('b', 64))
  where child_id = 'cccccccc-1111-4111-8111-111111111111';
  assert v_resolved_count = 1, 'token must resolve to Child A';

  -- 5b. Rebind to a new child LINE account returns previous_line_user_id and revokes old tokens
  v_expires := public.service_create_child_bind_code(
    'aaaaaaaa-1111-4111-8111-111111111111',
    'cccccccc-1111-4111-8111-111111111111',
    repeat('c', 64),
    900
  );
  v_rebind := public.service_redeem_child_bind_code('U_CHILD_A_NEW', repeat('c', 64), 'Kiddo New');
  assert (v_rebind->>'ok')::boolean = true, 'rebind must succeed';
  assert v_rebind->>'previous_line_user_id' = 'U_CHILD_A', 'rebind must report previous_line_user_id';

  select count(*) into v_resolved_count
  from public.child_line_resolve_access_token(repeat('b', 64));
  assert v_resolved_count = 0, 'old phone token must be invalidated on rebind';

  -- 5c. Atomic unbind deletes binding + unconsumed bind codes and returns previous line_user_id
  v_expires := public.service_create_child_bind_code(
    'aaaaaaaa-1111-4111-8111-111111111111',
    'cccccccc-1111-4111-8111-111111111111',
    repeat('d', 64),
    900
  );
  v_unbound_line_id := public.service_unbind_child_line(
    'aaaaaaaa-1111-4111-8111-111111111111',
    'cccccccc-1111-4111-8111-111111111111'
  );
  assert v_unbound_line_id = 'U_CHILD_A_NEW', 'atomic unbind must return removed line_user_id';

  select count(*) into v_pending_code_count
  from private_generation.child_line_bind_codes
  where child_id = 'cccccccc-1111-4111-8111-111111111111'
    and consumed_at is null;
  assert v_pending_code_count = 0, 'atomic unbind must delete unconsumed bind codes';

  -- 6. Archiving Child A must cascade-revoke binding & access tokens
  v_expires := public.service_create_child_bind_code(
    'aaaaaaaa-1111-4111-8111-111111111111',
    'cccccccc-1111-4111-8111-111111111111',
    repeat('e', 64),
    900
  );
  v_redeem := public.service_redeem_child_bind_code('U_CHILD_A_ARCH', repeat('e', 64), 'Kiddo Arch');
  assert (v_redeem->>'ok')::boolean = true, 're-bind before archive test must succeed';
  v_token_ok := public.service_issue_child_line_access_token(
    'cccccccc-1111-4111-8111-111111111111',
    'U_CHILD_A_ARCH',
    repeat('f', 64),
    null,
    90
  );
  assert v_token_ok = true, 'token issuance before archive test must succeed';

  update public.children
  set is_active = false
  where id = 'cccccccc-1111-4111-8111-111111111111';

  select count(*) into v_resolved_count
  from public.child_line_resolve_access_token(repeat('f', 64));
  assert v_resolved_count = 0, 'archived child token must be revoked immediately';
end $$;

-- 7. Verify RLS isolation: Parent B cannot read Parent A's child_line_bindings
set local role authenticated;
select set_config('request.jwt.claim.sub', 'bbbbbbbb-2222-4222-8222-222222222222', true);

do $$
declare
  v_count integer;
begin
  select count(*) into v_count
  from public.child_line_bindings
  where child_id = 'cccccccc-1111-4111-8111-111111111111';
  assert v_count = 0, 'Parent B must not see Parent A child_line_bindings';
end $$;

rollback;
