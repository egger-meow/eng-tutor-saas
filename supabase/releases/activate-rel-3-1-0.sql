-- Stage outside migrations. Promote as one transactional migration only after consumer verification
-- AND human sign-off on Phase 3 paper-cut/2.1, True 3-Episode Serial Arc, and S3 Planner Loop.
do $$
begin
  lock table public.material_pdf_settings in access exclusive mode;
  lock table public.material_pdf_artifacts in share row exclusive mode;
  if public.worker_current_authoring_contract() is distinct from jsonb_build_object(
    'releaseId', 'rel_3.0.0', 'schemaVersion', '3.0.0',
    'promptVersion', '3.1.0', 'engineVersion', '2.1.0',
    'workerVersion', '2.1.0', 'rendererVersion', '2.0.0',
    'bundleVersion', '3.1.0-prod',
    'bundleSha256', '3c409bb936cfc07601f72171de193adb2bec9c00dda6ee90f960713b44420052'
  ) then
    raise exception 'Unexpected active contract';
  end if;
  if exists (select 1 from public.material_pdf_artifacts where state in ('queued','rendering')) then
    raise exception 'Drain PDF requests first';
  end if;
  update public.material_pdf_settings set renderer_version='2.1.0' where singleton and renderer_version='2.0.0';
  if not found then raise exception 'Unexpected PDF settings'; end if;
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
