-- Atomically activate WS 4 Curriculum Quality release (rel_3.2.0 / Schema 3.0.0 / Prompt 3.3.0 / Engine 2.3.0 / Worker 2.3.0 / Renderer 2.2.0).
-- Accepts direct upgrade from live rel_3.1.0; idempotent if already on rel_3.2.0.
do $$
declare
  v_current jsonb;
  v_target jsonb := jsonb_build_object(
    'releaseId', 'rel_3.2.0', 'schemaVersion', '3.0.0',
    'promptVersion', '3.3.0', 'engineVersion', '2.3.0',
    'workerVersion', '2.3.0', 'rendererVersion', '2.2.0',
    'bundleVersion', '3.3.0-prod',
    'bundleSha256', 'c5aa00d8e4e1f1b0407c509e1a3aec0b3474fa9c54ccce304c10d84ea7c6730e'
  );
  v_rel_310 jsonb := jsonb_build_object(
    'releaseId', 'rel_3.1.0', 'schemaVersion', '3.0.0',
    'promptVersion', '3.2.0', 'engineVersion', '2.2.0',
    'workerVersion', '2.2.0', 'rendererVersion', '2.1.0',
    'bundleVersion', '3.2.0-prod',
    'bundleSha256', 'a1bd1a11c3cf3b9466613b71c413cdcae7b2c47b5bdfc6dc819eff6bf983811c'
  );
begin
  lock table public.material_pdf_settings in access exclusive mode;
  lock table public.material_pdf_artifacts in share row exclusive mode;
  v_current := public.worker_current_authoring_contract();
  if v_current = v_target then
    return;
  end if;
  if v_current is distinct from v_rel_310 then
    raise exception 'Unexpected active contract: %', v_current;
  end if;
  if exists (select 1 from public.material_pdf_artifacts where state in ('queued', 'rendering')) then
    raise exception 'Drain PDF requests first';
  end if;
  update public.material_pdf_settings
    set renderer_version = '2.2.0'
    where singleton and renderer_version = '2.1.0';
  if not found then
    raise exception 'Unexpected PDF settings';
  end if;
end;
$$;

create or replace function public.worker_current_authoring_contract()
returns jsonb language sql security definer stable set search_path = ''
as $$
  select jsonb_build_object(
    'releaseId', 'rel_3.2.0', 'schemaVersion', '3.0.0',
    'promptVersion', '3.3.0', 'engineVersion', '2.3.0',
    'workerVersion', '2.3.0', 'rendererVersion', '2.2.0',
    'bundleVersion', '3.3.0-prod',
    'bundleSha256', 'c5aa00d8e4e1f1b0407c509e1a3aec0b3474fa9c54ccce304c10d84ea7c6730e'
  );
$$;

revoke all on function public.worker_current_authoring_contract() from public, anon, authenticated;
grant execute on function public.worker_current_authoring_contract() to service_role;
