-- DB verification tests for public_checkup_sessions RLS and checkup funnel event names.
begin;
create extension if not exists pgtap with schema extensions;

select plan(6);

select has_table('public', 'public_checkup_sessions', 'public_checkup_sessions table exists');

select ok(
  (select relrowsecurity from pg_class where oid = 'public.public_checkup_sessions'::regclass),
  'public_checkup_sessions has RLS enabled'
);

select ok(
  not has_table_privilege('anon', 'public.public_checkup_sessions', 'SELECT'),
  'anon cannot read public_checkup_sessions'
);

select ok(
  not has_table_privilege('authenticated', 'public.public_checkup_sessions', 'SELECT'),
  'authenticated cannot read public_checkup_sessions'
);

select ok(
  public.record_funnel_event('checkup_view', 'test-anon-checkup-01', '/checkup', null, null, null, null, null, 'mobile', '{}'::jsonb, null, null) is not null,
  'record_funnel_event accepts checkup_view'
);

select ok(
  public.record_funnel_event('checkup_to_onboarding_click', 'test-anon-checkup-01', '/checkup', null, null, null, null, null, 'mobile', '{}'::jsonb, null, null) is not null,
  'record_funnel_event accepts checkup_to_onboarding_click'
);

select * from finish();
rollback;
