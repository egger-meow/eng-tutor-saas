-- Activate Schema 2.8.0 / Prompt 2.16.0 (rel_1.11.0) only from the reviewed rel_1.10.0 contract.
-- Compatible consumers (generator, worker, Finisher, Week 1 publisher, web/admin) MUST be deployed
-- and verified before applying this migration in production.
do $$
begin
  if public.worker_current_authoring_contract() is distinct from jsonb_build_object(
    'releaseId', 'rel_1.10.0', 'schemaVersion', '2.7.0',
    'promptVersion', '2.15.0', 'engineVersion', '1.9.0',
    'workerVersion', '1.8.0', 'rendererVersion', '1.6.1',
    'bundleVersion', '2.15.0-prod',
    'bundleSha256', '57501b585f1af6793bea3ac87b142244af809cce74978ed31ee1ea3a75649f70'
  ) then
    raise exception 'Unexpected active authoring contract; review activation sequencing';
  end if;
end;
$$;

create or replace function public.worker_current_authoring_contract()
returns jsonb language sql security definer stable set search_path = ''
as $$
  select jsonb_build_object(
    'releaseId', 'rel_1.11.0', 'schemaVersion', '2.8.0',
    'promptVersion', '2.16.0', 'engineVersion', '1.9.0',
    'workerVersion', '1.8.0', 'rendererVersion', '1.6.1',
    'bundleVersion', '2.16.0-prod',
    'bundleSha256', '6ae93dbdd00d756b4cba9ac794cfc6dd710c1317733b76b0ec3613aeb40deb36'
  );
$$;

revoke all on function public.worker_current_authoring_contract() from public, anon, authenticated;
grant execute on function public.worker_current_authoring_contract() to service_role;
