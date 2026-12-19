-- Goal 2.5: Leak 6 (skip next weekly generation) + Leak 4 (child standalone share tokens)

create or replace function public.skip_next_weekly_generation(p_child_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_child public.children%rowtype;
  v_prev_next timestamptz;
  v_new_next timestamptz;
  v_deferred_jobs integer := 0;
begin
  if v_user_id is null then
    raise exception 'unauthorized';
  end if;

  select * into v_child
  from public.children
  where id = p_child_id
    and parent_id = v_user_id
    and is_active = true
  for update;

  if not found then
    raise exception 'child_not_found';
  end if;

  v_prev_next := v_child.next_generation_at;
  if v_prev_next is null then
    raise exception 'no_scheduled_generation';
  end if;

  v_new_next := greatest(v_prev_next, now()) + interval '7 days';

  update public.children
  set next_generation_at = v_new_next
  where id = v_child.id;

  update public.generation_jobs
  set
    release_at = release_at + interval '7 days',
    scheduled_for = scheduled_for + interval '7 days'
  where child_id = v_child.id
    and status = 'pending'
    and release_at > now();

  get diagnostics v_deferred_jobs = row_count;

  return jsonb_build_object(
    'child_id', v_child.id,
    'previous_next_generation_at', v_prev_next,
    'new_next_generation_at', v_new_next,
    'deferred_job_count', v_deferred_jobs
  );
end;
$$;

revoke all on function public.skip_next_weekly_generation(uuid) from public, anon;
grant execute on function public.skip_next_weekly_generation(uuid) to authenticated;

create table if not exists public.child_material_share_tokens (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materials(id) on delete cascade,
  child_id uuid not null references public.children(id) on delete cascade,
  parent_id uuid not null references auth.users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.child_material_share_tokens enable row level security;
revoke all on table public.child_material_share_tokens from public, anon, authenticated;
grant all on table public.child_material_share_tokens to service_role;

create index if not exists child_material_share_tokens_material_idx
  on public.child_material_share_tokens (material_id, created_at desc)
  where revoked_at is null;

create or replace function public.resolve_child_material_share(
  p_token_hash text,
  p_session_user_id uuid default null
)
returns table (
  material_id uuid,
  child_id uuid,
  parent_id uuid,
  child_name text,
  material_week date,
  week_number bigint,
  student_pdf_path text,
  parent_answer_pdf_path text,
  owner_session_matches boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    material.id,
    token.child_id,
    token.parent_id,
    child.display_name,
    material.material_week,
    (
      select count(distinct earlier.material_week)
      from public.materials earlier
      join public.generation_jobs earlier_job
        on earlier_job.material_id = earlier.id and earlier_job.child_id = earlier.child_id
      where earlier.child_id = token.child_id
        and earlier_job.status = 'completed'
        and earlier_job.release_at <= now()
        and earlier.material_week <= material.material_week
    ),
    coalesce(
      (
        select artifact.storage_path
        from public.material_pdf_artifacts artifact
        where artifact.material_id = material.id
          and artifact.revision = material.revision
          and artifact.kind = 'student'
          and artifact.state = 'ready'
          and artifact.storage_path is not null
          and (artifact.expires_at is null or artifact.expires_at > now())
        order by artifact.updated_at desc
        limit 1
      ),
      material.student_pdf_path
    ),
    coalesce(
      (
        select artifact.storage_path
        from public.material_pdf_artifacts artifact
        where artifact.material_id = material.id
          and artifact.revision = material.revision
          and artifact.kind = 'parent'
          and artifact.state = 'ready'
          and artifact.storage_path is not null
          and (artifact.expires_at is null or artifact.expires_at > now())
        order by artifact.updated_at desc
        limit 1
      ),
      material.parent_answer_pdf_path
    ),
    coalesce(p_session_user_id = token.parent_id, false)
  from public.child_material_share_tokens token
  join public.materials material
    on material.id = token.material_id and material.child_id = token.child_id
  join public.children child
    on child.id = token.child_id and child.parent_id = token.parent_id
  join public.generation_jobs job
    on job.material_id = material.id and job.child_id = child.id
  where token.token_hash = p_token_hash
    and token.revoked_at is null
    and token.expires_at > now()
    and job.status = 'completed'
    and job.completed_at is not null
    and job.release_at <= now()
  limit 1;
$$;

revoke all on function public.resolve_child_material_share(text, uuid) from public, anon, authenticated;
grant execute on function public.resolve_child_material_share(text, uuid) to service_role;
