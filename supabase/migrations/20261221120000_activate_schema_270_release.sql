-- Activate Schema 2.7.0 / Prompt 2.15.0 (rel_1.10.0) only from the reviewed rel_1.9.1 contract.
-- Compatible consumers (generator, worker, Finisher, Week 1 publisher, web/admin) MUST be deployed
-- and verified before applying this migration in production.
do $$
begin
  if public.worker_current_authoring_contract() is distinct from jsonb_build_object(
    'releaseId', 'rel_1.9.1', 'schemaVersion', '2.6.0',
    'promptVersion', '2.14.1', 'engineVersion', '1.9.0',
    'workerVersion', '1.8.0', 'rendererVersion', '1.6.1',
    'bundleVersion', '2.14.1-prod',
    'bundleSha256', 'd72ca08a83b41c34f64d703541f34d6120d629bc2b0d4919037a749808591211'
  ) then
    raise exception 'Unexpected active authoring contract; review activation sequencing';
  end if;
end;
$$;

create or replace function public.worker_current_authoring_contract()
returns jsonb language sql security definer stable set search_path = ''
as $$
  select jsonb_build_object(
    'releaseId', 'rel_1.10.0', 'schemaVersion', '2.7.0',
    'promptVersion', '2.15.0', 'engineVersion', '1.9.0',
    'workerVersion', '1.8.0', 'rendererVersion', '1.6.1',
    'bundleVersion', '2.15.0-prod',
    'bundleSha256', '57501b585f1af6793bea3ac87b142244af809cce74978ed31ee1ea3a75649f70'
  );
$$;

revoke all on function public.worker_current_authoring_contract() from public, anon, authenticated;
grant execute on function public.worker_current_authoring_contract() to service_role;
