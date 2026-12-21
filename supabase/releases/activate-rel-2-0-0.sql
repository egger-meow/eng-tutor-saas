-- Stage outside migrations. Promote as one transactional migration only after consumer verification
-- AND human sign-off on Phase 1 A/B blind eval samples.
do $$
begin
  lock table public.material_pdf_settings in access exclusive mode;
  lock table public.material_pdf_artifacts in share row exclusive mode;
  if public.worker_current_authoring_contract() is distinct from jsonb_build_object(
    'releaseId', 'rel_1.13.0', 'schemaVersion', '2.8.0',
    'promptVersion', '2.16.0', 'engineVersion', '1.9.0',
    'workerVersion', '1.9.0', 'rendererVersion', '1.8.0',
    'bundleVersion', '2.16.0-prod',
    'bundleSha256', '6ae93dbdd00d756b4cba9ac794cfc6dd710c1317733b76b0ec3613aeb40deb36'
  ) then
    raise exception 'Unexpected active contract';
  end if;
  if exists (select 1 from public.material_pdf_artifacts where state in ('queued','rendering')) then
    raise exception 'Drain PDF requests first';
  end if;
end;
$$;

create or replace function public.worker_current_authoring_contract()
returns jsonb language sql security definer stable set search_path = ''
as $$
  select jsonb_build_object(
    'releaseId', 'rel_2.0.0', 'schemaVersion', '2.8.0',
    'promptVersion', '3.0.0', 'engineVersion', '2.0.0',
    'workerVersion', '2.0.0', 'rendererVersion', '1.8.0',
    'bundleVersion', '3.0.0-prod',
    'bundleSha256', '049317581e7ee3d1e37d7d225641130afd234e36b91c74b4fab22c6ed5624859'
  );
$$;

revoke all on function public.worker_current_authoring_contract() from public, anon, authenticated;
grant execute on function public.worker_current_authoring_contract() to service_role;
