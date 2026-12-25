-- Golden Week-1 Instant Library
-- Adds operator-controlled week1_delivery_mode ('live_api' | 'golden_instant', default 'live_api'),
-- private_generation.golden_week1_templates, deterministic matching, atomic idempotent
-- materialization on profile save, and progress token support for already-completed Week 1 jobs.

-- ---------------------------------------------------------------------------
-- 1. Feature flag in private_generation.production_operational_settings
-- ---------------------------------------------------------------------------

insert into private_generation.production_operational_settings (key, value)
values ('week1_delivery_mode', 'live_api')
on conflict (key) do nothing;

create or replace function public.worker_get_week1_delivery_mode()
returns text
language plpgsql
security definer
stable
set search_path = ''
as $$
declare
  v_mode text;
begin
  select value into v_mode
  from private_generation.production_operational_settings
  where key = 'week1_delivery_mode';

  if v_mode in ('live_api', 'golden_instant') then
    return v_mode;
  end if;

  return 'live_api';
end;
$$;

create or replace function public.worker_set_week1_delivery_mode(mode text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_normalized text := lower(trim(coalesce(mode, '')));
begin
  if v_normalized not in ('live_api', 'golden_instant') then
    raise exception 'Invalid week1_delivery_mode: % (expected live_api or golden_instant)', mode;
  end if;

  insert into private_generation.production_operational_settings (key, value, updated_at)
  values ('week1_delivery_mode', v_normalized, now())
  on conflict (key) do update
  set value = excluded.value,
      updated_at = now();

  return v_normalized;
end;
$$;

revoke all on function public.worker_get_week1_delivery_mode() from public, anon, authenticated;
revoke all on function public.worker_set_week1_delivery_mode(text) from public, anon, authenticated;
grant execute on function public.worker_get_week1_delivery_mode() to service_role;
grant execute on function public.worker_set_week1_delivery_mode(text) to service_role;

-- ---------------------------------------------------------------------------
-- 2. Golden Week-1 Template Library Table
-- ---------------------------------------------------------------------------

create table private_generation.golden_week1_templates (
  slug text primary key check (slug ~ '^[a-z0-9][a-z0-9_-]{2,80}$'),
  grade smallint not null check (grade in (7, 8, 9)),
  level_tier text not null check (level_tier in ('support', 'standard', 'challenge')),
  interest_cluster text not null check (interest_cluster in ('acg_tech', 'sports_life')),
  is_active boolean not null default true,
  schema_version text not null,
  renderer_version text not null,
  engine_version text not null,
  prompt_version text not null,
  worker_version text not null,
  release_id text not null,
  canonical_source jsonb not null,
  student_pdf_path text not null check (student_pdf_path like 'golden-week1/%'),
  parent_answer_pdf_path text not null check (parent_answer_pdf_path like 'golden-week1/%'),
  content_sha256 text not null check (content_sha256 ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index golden_week1_templates_active_slot_idx
  on private_generation.golden_week1_templates (grade, level_tier, interest_cluster)
  where is_active;

create trigger golden_week1_templates_touch_updated_at
  before update on private_generation.golden_week1_templates
  for each row execute function private_generation.touch_updated_at();

alter table private_generation.golden_week1_templates enable row level security;
revoke all on table private_generation.golden_week1_templates from public, anon, authenticated;
grant select, insert, update, delete on table private_generation.golden_week1_templates to service_role;

-- ---------------------------------------------------------------------------
-- 3. Deterministic Template Matcher
-- ---------------------------------------------------------------------------

create or replace function private_generation.match_golden_week1_template(
  p_grade smallint,
  p_baseline_level text,
  p_preferences jsonb
)
returns private_generation.golden_week1_templates
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_grade smallint := least(9, greatest(7, coalesce(p_grade, 7)))::smallint;
  v_level_norm text := lower(trim(coalesce(p_baseline_level, '')));
  v_level_tier text;
  v_interests_text text := '';
  v_pref_text text;
  v_acg_hits integer := 0;
  v_sports_hits integer := 0;
  v_interest_cluster text;
  v_template private_generation.golden_week1_templates%rowtype;
begin
  v_level_tier := case
    when v_level_norm in ('needs-support', 'needs_support', 'developing', 'support') then 'support'
    when v_level_norm in ('advanced', 'challenge') then 'challenge'
    else 'standard'
  end;

  if jsonb_typeof(p_preferences -> 'interests') = 'array' then
    select coalesce(string_agg(elem, ' '), '')
    into v_interests_text
    from jsonb_array_elements_text(p_preferences -> 'interests') as elem;
  end if;

  v_pref_text := lower(trim(concat_ws(
    ' ',
    v_interests_text,
    coalesce(p_preferences ->> 'favoriteGames', ''),
    coalesce(p_preferences ->> 'favoriteStories', ''),
    coalesce(p_preferences ->> 'favoriteMusic', ''),
    coalesce(p_preferences ->> 'activities', ''),
    coalesce(p_preferences ->> 'currentFascinations', ''),
    coalesce(p_preferences ->> 'notes', '')
  )));

  select count(*)::integer into v_acg_hits
  from regexp_matches(
    v_pref_text,
    '(遊戲|電玩|動漫|漫畫|科學|科技|程式|機器人|minecraft|roblox|anime|game|tech|science)',
    'g'
  );

  select count(*)::integer into v_sports_hits
  from regexp_matches(
    v_pref_text,
    '(運動|球|生活|美食|旅行|音樂|影視|電影|流行|動物|自然|寵物|sport|music|food|travel|animal|nature)',
    'g'
  );

  v_interest_cluster := case
    when v_sports_hits > v_acg_hits then 'sports_life'
    else 'acg_tech'
  end;

  -- 1. Exact (grade, level_tier, interest_cluster)
  select * into v_template
  from private_generation.golden_week1_templates
  where is_active
    and grade = v_grade
    and level_tier = v_level_tier
    and interest_cluster = v_interest_cluster
  limit 1;
  if found then return v_template; end if;

  -- 2. Same (grade, level_tier), any active cluster
  select * into v_template
  from private_generation.golden_week1_templates
  where is_active
    and grade = v_grade
    and level_tier = v_level_tier
  order by case when interest_cluster = 'acg_tech' then 0 else 1 end, slug
  limit 1;
  if found then return v_template; end if;

  -- 3. Same grade, 'standard' level_tier
  select * into v_template
  from private_generation.golden_week1_templates
  where is_active
    and grade = v_grade
    and level_tier = 'standard'
  order by case when interest_cluster = v_interest_cluster then 0 else 1 end, slug
  limit 1;
  if found then return v_template; end if;

  -- 4. Same grade, any active template
  select * into v_template
  from private_generation.golden_week1_templates
  where is_active
    and grade = v_grade
  order by slug
  limit 1;
  if found then return v_template; end if;

  -- 5. Nearest grade active template
  select * into v_template
  from private_generation.golden_week1_templates
  where is_active
  order by abs(grade - v_grade), case when level_tier = 'standard' then 0 else 1 end, slug
  limit 1;
  if found then return v_template; end if;

  return null;
end;
$$;

revoke all on function private_generation.match_golden_week1_template(smallint, text, jsonb) from public, anon, authenticated;
grant execute on function private_generation.match_golden_week1_template(smallint, text, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- 4. Atomic Idempotent Materializer
-- ---------------------------------------------------------------------------

create or replace function private_generation.materialize_golden_week1_for_child(
  p_child_id uuid,
  p_job_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_child public.children%rowtype;
  v_profile public.child_profiles%rowtype;
  v_job public.generation_jobs%rowtype;
  v_template private_generation.golden_week1_templates%rowtype;
  v_now timestamptz := now();
  v_bound_source jsonb;
  v_material_id uuid;
begin
  if p_child_id is null then
    return null;
  end if;

  if public.worker_get_week1_delivery_mode() <> 'golden_instant' then
    return null;
  end if;

  select * into v_child
  from public.children
  where id = p_child_id and is_active;

  if not found then
    return null;
  end if;

  -- Keep live test-mode sessions on the live authoring pipeline.
  if exists (
    select 1 from public.generation_test_mode_sessions t
    where t.child_id = p_child_id and t.is_enabled
  ) then
    return null;
  end if;

  if exists (
    select 1 from public.waitlist w
    where w.child_id = p_child_id and w.status = 'waiting'
  ) then
    return null;
  end if;

  select * into v_job
  from public.generation_jobs
  where child_id = p_child_id
    and source_material_id is null
    and (p_job_id is null or id = p_job_id)
  order by created_at asc
  limit 1
  for update;

  if not found then
    return null;
  end if;

  if v_job.status = 'completed' and v_job.material_id is not null then
    return v_job.material_id;
  end if;

  if v_job.status <> 'pending' or v_job.material_id is not null then
    return null;
  end if;

  if exists (
    select 1 from public.materials m
    where m.child_id = p_child_id
  ) then
    return null;
  end if;

  if not private_generation.has_generation_entitlement(v_job.id) then
    return null;
  end if;

  select * into v_profile
  from public.child_profiles
  where child_id = p_child_id;

  v_template := private_generation.match_golden_week1_template(
    v_child.grade,
    v_profile.baseline_level,
    coalesce(v_profile.preferences, '{}'::jsonb)
  );

  if v_template.slug is null then
    return null;
  end if;

  v_bound_source := jsonb_set(
    v_template.canonical_source,
    '{metadata}',
    coalesce(v_template.canonical_source -> 'metadata', '{}'::jsonb) || jsonb_build_object(
      'childId', p_child_id,
      'jobId', v_job.id,
      'generatedAt', to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'weekNumber', 1,
      'deliveryMode', 'golden_week1',
      'templateSlug', v_template.slug,
      'releaseId', v_template.release_id,
      'schemaVersion', v_template.schema_version,
      'rendererVersion', v_template.renderer_version
    ),
    true
  );

  insert into public.materials (
    child_id,
    material_week,
    revision,
    rule_version,
    input_snapshot,
    student_pdf_path,
    parent_answer_pdf_path,
    generation_summary,
    canonical_source,
    prompt_version,
    generator_version,
    model_name
  ) values (
    p_child_id,
    v_job.material_week,
    1,
    v_job.rule_version,
    jsonb_build_object(
      'sourceMaterialId', null,
      'feedbackCutoffAt', v_now - interval '48 hours',
      'feedbackMissing', false,
      'deliveryMode', 'golden_week1',
      'templateSlug', v_template.slug,
      'contentSha256', v_template.content_sha256
    ),
    v_template.student_pdf_path,
    v_template.parent_answer_pdf_path,
    jsonb_build_object(
      'deliveryMode', 'golden_week1',
      'templateSlug', v_template.slug,
      'releaseId', v_template.release_id,
      'schemaVersion', v_template.schema_version,
      'rendererVersion', v_template.renderer_version,
      'engineVersion', v_template.engine_version,
      'workerVersion', v_template.worker_version
    ),
    v_bound_source,
    v_template.prompt_version,
    v_template.engine_version,
    'golden-week1-template:' || v_template.slug
  )
  returning id into v_material_id;

  update public.generation_jobs
  set status = 'completed',
      material_id = v_material_id,
      claimed_by = 'golden-week1-instant',
      release_at = v_now,
      feedback_cutoff_at = v_now - interval '48 hours',
      generation_due_at = v_now - interval '24 hours',
      completed_at = v_now,
      lease_expires_at = null,
      error_code = null,
      error_message = null
  where id = v_job.id;

  delete from private_generation.week1_wake_outbox
  where job_id = v_job.id
    and status in ('pending', 'failed');

  update public.children
  set next_generation_at = null
  where id = p_child_id;

  perform public.worker_record_curriculum_observations(
    v_material_id,
    'golden-week1-instant',
    v_bound_source
  );

  insert into public.material_email_deliveries (material_id, parent_id, child_id, recipient_email)
  select v_material_id, v_child.parent_id, v_child.id, u.email
  from auth.users u
  where u.id = v_child.parent_id
    and nullif(trim(u.email), '') is not null
  on conflict on constraint material_email_deliveries_material_id_key do nothing;

  return v_material_id;
end;
$$;

revoke all on function private_generation.materialize_golden_week1_for_child(uuid, uuid) from public, anon, authenticated;
grant execute on function private_generation.materialize_golden_week1_for_child(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 5. Profile-Save Trigger (Covers Both Pre-Auth Landing & Authenticated Child)
-- ---------------------------------------------------------------------------

create or replace function private_generation.try_materialize_golden_week1_on_profile_save()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.baseline_level is not null
     or (
       jsonb_typeof(new.preferences -> 'interests') = 'array'
       and jsonb_array_length(new.preferences -> 'interests') > 0
     ) then
    perform private_generation.materialize_golden_week1_for_child(new.child_id, null);
  end if;
  return new;
end;
$$;

revoke all on function private_generation.try_materialize_golden_week1_on_profile_save() from public, anon, authenticated, service_role;

drop trigger if exists child_profiles_try_materialize_golden_week1 on public.child_profiles;
create trigger child_profiles_try_materialize_golden_week1
  after update on public.child_profiles
  for each row
  execute function private_generation.try_materialize_golden_week1_on_profile_save();

-- ---------------------------------------------------------------------------
-- 6. Progress Token Issuance for Already-Completed Golden Week 1 Jobs
-- ---------------------------------------------------------------------------

create or replace function public.worker_issue_week1_progress_token(p_child_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job_id uuid;
  v_token text;
  v_hash text;
begin
  select job.id into v_job_id
  from public.generation_jobs as job
  where job.child_id = p_child_id
    and job.source_material_id is null
    and job.status in ('pending', 'claimed', 'completed')
  order by job.created_at asc
  limit 1;

  if v_job_id is null then return null; end if;

  delete from private_generation.week1_progress_tokens
  where child_id = p_child_id or expires_at <= now();

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_hash := encode(extensions.digest(v_token, 'sha256'), 'hex');

  insert into private_generation.week1_progress_tokens(token_hash, child_id, job_id, expires_at)
  values (v_hash, p_child_id, v_job_id, now() + interval '2 hours');

  return v_token;
end;
$$;

revoke all on function public.worker_issue_week1_progress_token(uuid) from public, anon, authenticated;
grant execute on function public.worker_issue_week1_progress_token(uuid) to service_role;
