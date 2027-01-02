-- Switch new claims only. Existing attempts submit against their bound snapshot.
do $activation$
declare
  current_contract jsonb := public.worker_current_authoring_contract();
  previous_contract constant jsonb := jsonb_build_object(
    'releaseId', 'rel_3.2.2', 'schemaVersion', '3.0.0',
    'promptVersion', '3.3.2', 'engineVersion', '2.3.0',
    'workerVersion', '2.3.2', 'rendererVersion', '2.2.0',
    'bundleVersion', '3.3.2-prod',
    'bundleSha256', '36a9e7ff427e62d06c7ac997d376c230004ea8669e734733ed6c8306f095ecff'
  );
  target_contract constant jsonb := previous_contract || jsonb_build_object(
    'releaseId', 'rel_3.2.3', 'promptVersion', '3.3.3', 'engineVersion', '2.3.1',
    'workerVersion', '2.3.3', 'bundleVersion', '3.3.3-prod',
    'bundleSha256', 'f4c77115f161d03a9417911faeb0818574f669e18680b13d8cc608f0ffbf35db'
  );
begin
  if current_contract = target_contract then
    return;
  end if;
  if current_contract is distinct from previous_contract then
    raise exception 'Unexpected active authoring contract';
  end if;
  if (select renderer_version from public.material_pdf_settings where singleton)
      is distinct from target_contract->>'rendererVersion' then
    raise exception 'Unexpected PDF renderer';
  end if;
  -- CREATE OR REPLACE preserves the existing service-role-only grants.
  execute format(
    'create or replace function public.worker_current_authoring_contract()
     returns jsonb language sql stable security definer set search_path = '''' as %L',
    'select ' || quote_literal(target_contract::text) || '::jsonb'
  );
end;
$activation$;
