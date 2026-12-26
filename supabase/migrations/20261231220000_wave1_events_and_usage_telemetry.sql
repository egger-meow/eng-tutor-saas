-- Wave 1-1: Role/stage learning events + LLM API usage/cost telemetry persistence.

-- ============================================================================
-- 1. Expand public.material_learning_events for actor_role and stage_id
-- ============================================================================

alter table public.material_learning_events
  add column if not exists actor_role text not null default 'parent'
    check (actor_role in ('parent', 'child_desk', 'child_share'));

alter table public.material_learning_events
  add column if not exists stage_id text not null default '';

alter table public.material_learning_events
  drop constraint if exists material_learning_events_event_name_check;

alter table public.material_learning_events
  add constraint material_learning_events_event_name_check
  check (event_name in (
    'material_opened',
    'answer_started',
    'save_failed',
    'material_submitted',
    'feedback_saved',
    'next_requested',
    'student_downloaded',
    'parent_downloaded',
    'desk_link_shared',
    'desk_opened',
    'first_question_answered',
    'stage_completed',
    'next_day_returned'
  ));

alter table public.material_learning_events
  drop constraint if exists material_learning_events_pkey;

alter table public.material_learning_events
  add constraint material_learning_events_pkey
  primary key (material_id, event_name, stage_id);

drop function if exists private_study.record_material_learning_event_for_child(uuid, uuid, text);

create or replace function private_study.record_material_learning_event_for_child(
  p_child_id uuid,
  p_material_id uuid,
  p_event_name text,
  p_actor_role text default 'child_desk',
  p_stage_id text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := coalesce(nullif(trim(p_actor_role), ''), 'child_desk');
  v_stage text := coalesce(nullif(trim(p_stage_id), ''), '');
begin
  if v_role not in ('parent', 'child_desk', 'child_share') then
    raise exception 'INVALID_ACTOR_ROLE';
  end if;

  if p_event_name is null or p_event_name not in (
    'material_opened',
    'answer_started',
    'save_failed',
    'student_downloaded',
    'parent_downloaded',
    'desk_link_shared',
    'desk_opened',
    'first_question_answered',
    'stage_completed',
    'next_day_returned'
  ) then
    raise exception 'INVALID_EVENT_NAME';
  end if;

  if not exists (
    select 1 from public.materials m
    join public.children c on c.id = m.child_id and c.id = p_child_id
    join public.generation_jobs j on j.material_id = m.id and j.child_id = c.id
    where m.id = p_material_id
      and j.status = 'completed'
      and j.completed_at is not null
      and j.release_at <= now()
  ) then
    raise exception 'MATERIAL_NOT_AVAILABLE';
  end if;

  if p_event_name = 'parent_downloaded' and not public.can_open_parent_answer(p_material_id) then
    raise exception 'SUBMISSION_REQUIRED';
  end if;

  if exists (
    select 1 from public.materials m
    join public.children c on c.id = m.child_id
    where m.id = p_material_id and c.is_internal_test
  ) then
    return;
  end if;

  insert into public.material_learning_events (material_id, event_name, origin, actor_role, stage_id)
  values (p_material_id, p_event_name, 'browser', v_role, v_stage)
  on conflict (material_id, event_name, stage_id) do nothing;
end;
$$;

revoke all on function private_study.record_material_learning_event_for_child(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function private_study.record_material_learning_event_for_child(uuid, uuid, text, text, text) to service_role;

drop function if exists public.record_material_learning_event(uuid, text);

create or replace function public.record_material_learning_event(
  p_material_id uuid,
  p_event_name text,
  p_stage_id text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_child_id uuid;
begin
  select m.child_id into v_child_id
  from public.materials m
  join public.children c on c.id = m.child_id and c.parent_id = (select auth.uid())
  where m.id = p_material_id;

  if v_child_id is null then
    raise exception 'MATERIAL_NOT_AVAILABLE';
  end if;

  perform private_study.record_material_learning_event_for_child(
    v_child_id,
    p_material_id,
    p_event_name,
    'parent',
    p_stage_id
  );
end;
$$;

revoke all on function public.record_material_learning_event(uuid, text, text) from public, anon;
grant execute on function public.record_material_learning_event(uuid, text, text) to authenticated;

drop function if exists public.study_desk_record_event(uuid, uuid, text);

create or replace function public.study_desk_record_event(
  p_child_id uuid,
  p_material_id uuid,
  p_event_name text,
  p_stage_id text default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  select private_study.record_material_learning_event_for_child(
    p_child_id,
    p_material_id,
    p_event_name,
    'child_desk',
    p_stage_id
  );
$$;

revoke all on function public.study_desk_record_event(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.study_desk_record_event(uuid, uuid, text, text) to service_role;

-- ============================================================================
-- 2. Persist LLM API authoring usage and estimated cost telemetry
-- ============================================================================

create table if not exists private_generation.authoring_usage_logs (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text unique,
  job_id uuid references public.generation_jobs (id) on delete set null,
  attempt_id uuid,
  worker_id text not null,
  model_preset text,
  status text not null default 'submitted'
    check (status in ('submitted', 'failed', 'cost_cap', 'released')),
  repair_rounds integer not null default 0,
  grounding_queries integer not null default 0,
  total_prompt_tokens integer not null default 0,
  total_cached_prompt_tokens integer not null default 0,
  total_output_tokens integer not null default 0,
  total_thoughts_tokens integer not null default 0,
  total_tokens integer not null default 0,
  token_cost_usd numeric(10, 6) not null default 0,
  grounding_cost_usd numeric(10, 6) not null default 0,
  total_estimated_cost_usd numeric(10, 6) not null default 0,
  total_latency_ms integer not null default 0,
  stages_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists authoring_usage_logs_job_idx
  on private_generation.authoring_usage_logs (job_id, created_at desc);

alter table private_generation.authoring_usage_logs enable row level security;
revoke all on table private_generation.authoring_usage_logs from public, anon, authenticated;
grant all on table private_generation.authoring_usage_logs to service_role;

create or replace function public.worker_record_authoring_usage(
  p_job_id uuid,
  p_worker_id text,
  p_status text default 'submitted',
  p_model_preset text default null,
  p_attempt_id uuid default null,
  p_repair_rounds integer default 0,
  p_grounding_queries integer default 0,
  p_total_prompt_tokens integer default 0,
  p_total_cached_prompt_tokens integer default 0,
  p_total_output_tokens integer default 0,
  p_total_thoughts_tokens integer default 0,
  p_total_tokens integer default 0,
  p_token_cost_usd numeric default 0,
  p_grounding_cost_usd numeric default 0,
  p_total_estimated_cost_usd numeric default 0,
  p_total_latency_ms integer default 0,
  p_stages_json jsonb default '[]'::jsonb,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
begin
  if p_worker_id is null or char_length(trim(p_worker_id)) = 0 then
    raise exception 'WORKER_ID_REQUIRED';
  end if;

  if p_status not in ('submitted', 'failed', 'cost_cap', 'released') then
    raise exception 'INVALID_USAGE_STATUS';
  end if;

  if v_key is not null then
    select id into v_id
    from private_generation.authoring_usage_logs
    where idempotency_key = v_key
    limit 1;

    if v_id is not null then
      return v_id;
    end if;
  end if;

  insert into private_generation.authoring_usage_logs (
    idempotency_key,
    job_id,
    attempt_id,
    worker_id,
    model_preset,
    status,
    repair_rounds,
    grounding_queries,
    total_prompt_tokens,
    total_cached_prompt_tokens,
    total_output_tokens,
    total_thoughts_tokens,
    total_tokens,
    token_cost_usd,
    grounding_cost_usd,
    total_estimated_cost_usd,
    total_latency_ms,
    stages_json
  )
  values (
    v_key,
    p_job_id,
    p_attempt_id,
    trim(p_worker_id),
    nullif(trim(coalesce(p_model_preset, '')), ''),
    p_status,
    greatest(0, coalesce(p_repair_rounds, 0)),
    greatest(0, coalesce(p_grounding_queries, 0)),
    greatest(0, coalesce(p_total_prompt_tokens, 0)),
    greatest(0, coalesce(p_total_cached_prompt_tokens, 0)),
    greatest(0, coalesce(p_total_output_tokens, 0)),
    greatest(0, coalesce(p_total_thoughts_tokens, 0)),
    greatest(0, coalesce(p_total_tokens, 0)),
    greatest(0, coalesce(p_token_cost_usd, 0)),
    greatest(0, coalesce(p_grounding_cost_usd, 0)),
    greatest(0, coalesce(p_total_estimated_cost_usd, 0)),
    greatest(0, coalesce(p_total_latency_ms, 0)),
    coalesce(p_stages_json, '[]'::jsonb)
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.worker_record_authoring_usage(
  uuid, text, text, text, uuid, integer, integer, integer, integer, integer, integer, integer, numeric, numeric, numeric, integer, jsonb, text
) from public, anon, authenticated;
grant execute on function public.worker_record_authoring_usage(
  uuid, text, text, text, uuid, integer, integer, integer, integer, integer, integer, integer, numeric, numeric, numeric, integer, jsonb, text
) to service_role;
