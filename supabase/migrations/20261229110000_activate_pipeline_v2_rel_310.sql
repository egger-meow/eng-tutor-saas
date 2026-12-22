-- Atomically activate Pipeline 2.0 (rel_3.1.0 / Schema 3.0.0 / Prompt 3.2.0 / paper-cut/2.1).
-- Accepts direct upgrade from live rel_1.12.0 or staged rel_3.0.0; idempotent if already on rel_3.1.0.
do $$
declare
  v_current jsonb;
  v_target jsonb := jsonb_build_object(
    'releaseId', 'rel_3.1.0', 'schemaVersion', '3.0.0',
    'promptVersion', '3.2.0', 'engineVersion', '2.2.0',
    'workerVersion', '2.2.0', 'rendererVersion', '2.1.0',
    'bundleVersion', '3.2.0-prod',
    'bundleSha256', 'a1bd1a11c3cf3b9466613b71c413cdcae7b2c47b5bdfc6dc819eff6bf983811c'
  );
  v_rel_112 jsonb := jsonb_build_object(
    'releaseId', 'rel_1.12.0', 'schemaVersion', '2.8.0',
    'promptVersion', '2.16.0', 'engineVersion', '1.9.0',
    'workerVersion', '1.9.0', 'rendererVersion', '1.7.0',
    'bundleVersion', '2.16.0-prod',
    'bundleSha256', '6ae93dbdd00d756b4cba9ac794cfc6dd710c1317733b76b0ec3613aeb40deb36'
  );
  v_rel_300 jsonb := jsonb_build_object(
    'releaseId', 'rel_3.0.0', 'schemaVersion', '3.0.0',
    'promptVersion', '3.1.0', 'engineVersion', '2.1.0',
    'workerVersion', '2.1.0', 'rendererVersion', '2.0.0',
    'bundleVersion', '3.1.0-prod',
    'bundleSha256', '3c409bb936cfc07601f72171de193adb2bec9c00dda6ee90f960713b44420052'
  );
begin
  lock table public.material_pdf_settings in access exclusive mode;
  lock table public.material_pdf_artifacts in share row exclusive mode;
  v_current := public.worker_current_authoring_contract();
  if v_current = v_target then
    return;
  end if;
  if v_current is distinct from v_rel_112 and v_current is distinct from v_rel_300 then
    raise exception 'Unexpected active contract: %', v_current;
  end if;
  if exists (select 1 from public.material_pdf_artifacts where state in ('queued', 'rendering')) then
    raise exception 'Drain PDF requests first';
  end if;
  update public.material_pdf_settings
    set renderer_version = '2.1.0'
    where singleton and renderer_version in ('1.7.0', '2.0.0');
  if not found then
    raise exception 'Unexpected PDF settings';
  end if;
end;
$$;

create or replace function public.worker_current_authoring_contract()
returns jsonb language sql security definer stable set search_path = ''
as $$
  select jsonb_build_object(
    'releaseId', 'rel_3.1.0', 'schemaVersion', '3.0.0',
    'promptVersion', '3.2.0', 'engineVersion', '2.2.0',
    'workerVersion', '2.2.0', 'rendererVersion', '2.1.0',
    'bundleVersion', '3.2.0-prod',
    'bundleSha256', 'a1bd1a11c3cf3b9466613b71c413cdcae7b2c47b5bdfc6dc819eff6bf983811c'
  );
$$;

revoke all on function public.worker_current_authoring_contract() from public, anon, authenticated;
grant execute on function public.worker_current_authoring_contract() to service_role;
