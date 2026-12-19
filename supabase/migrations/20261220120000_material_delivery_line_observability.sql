-- Lightweight observability for LINE push notifications on material deliveries.
-- Keeps a single retry pipeline (no split queue / duplicate email risk) while
-- surfacing LINE push failures separately from SMTP email success.

alter table public.material_email_deliveries
  add column line_push_status text check (line_push_status is null or line_push_status in ('sent', 'failed', 'skipped')),
  add column line_push_error text;

create or replace function public.worker_record_material_line_push_result(
  p_delivery_id uuid,
  p_status text,
  p_error text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_status not in ('sent', 'failed', 'skipped') then
    raise exception 'invalid line push status';
  end if;

  update public.material_email_deliveries
  set line_push_status = p_status,
      line_push_error = case when p_status = 'sent' then null else left(nullif(trim(coalesce(p_error, '')), ''), 1000) end,
      updated_at = now()
  where id = p_delivery_id;

  return found;
end;
$$;

revoke all on function public.worker_record_material_line_push_result(uuid, text, text) from public, anon, authenticated;
grant execute on function public.worker_record_material_line_push_result(uuid, text, text) to service_role;
