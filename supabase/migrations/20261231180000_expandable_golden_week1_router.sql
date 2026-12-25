-- Expandable Golden Week-1 Pool + Two-Stage LLM Classification Router + Surplus-Token Expansion RPCs

-- ---------------------------------------------------------------------------
-- 1. Uncap private_generation.golden_week1_templates and add routing metadata
-- ---------------------------------------------------------------------------

drop index if exists private_generation.golden_week1_templates_active_slot_idx;

alter table private_generation.golden_week1_templates
  add column if not exists title text not null default '',
  add column if not exists topic_tags text[] not null default '{}'::text[],
  add column if not exists routing_summary text not null default '',
  add column if not exists usage_count integer not null default 0 check (usage_count >= 0);

create index if not exists golden_week1_templates_lookup_idx
  on private_generation.golden_week1_templates (grade, level_tier, is_active, slug);

-- ---------------------------------------------------------------------------
-- 2. Stage pre-auth routing decision on private_generation.pending_onboardings
-- ---------------------------------------------------------------------------

alter table private_generation.pending_onboardings
  add column if not exists preferred_golden_slug text,
  add column if not exists golden_routing_method text,
  add column if not exists golden_routing_reason text;

create or replace function public.worker_set_onboarding_golden_route(
  p_onboarding_token text,
  p_slug text,
  p_method text,
  p_reason text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token_hash text;
  v_method text := lower(trim(coalesce(p_method, '')));
begin
  if p_onboarding_token is null
     or char_length(trim(p_onboarding_token)) < 32
     or char_length(trim(p_onboarding_token)) > 256 then
    return false;
  end if;

  if v_method not in ('llm_classifier', 'single_candidate', 'deterministic_fallback', 'manual_override') then
    raise exception 'Invalid golden routing method: %', p_method;
  end if;

  v_token_hash := encode(extensions.digest(trim(p_onboarding_token), 'sha256'), 'hex');

  update private_generation.pending_onboardings
  set preferred_golden_slug = nullif(trim(coalesce(p_slug, '')), ''),
      golden_routing_method = v_method,
      golden_routing_reason = left(nullif(trim(coalesce(p_reason, '')), ''), 500),
      updated_at = now()
  where token_hash = v_token_hash
    and consumed_at is null
    and expires_at > now();

  return found;
end;
$$;

revoke all on function public.worker_set_onboarding_golden_route(text, text, text, text) from public, anon, authenticated;
grant execute on function public.worker_set_onboarding_golden_route(text, text, text, text) to service_role;

create or replace function public.activate_landing_onboarding(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token_hash text;
  v_pending private_generation.pending_onboardings%rowtype;
  v_user_id uuid;
  v_child_id uuid;
  v_draft jsonb;
  v_grade smallint;
  v_grade_stage text;
  v_preferences jsonb;
  v_status text := 'accepted';
  v_now timestamptz := now();
begin
  if p_token is null or char_length(trim(p_token)) < 32 or char_length(trim(p_token)) > 256 then
    raise exception 'Invalid onboarding token';
  end if;

  v_token_hash := encode(extensions.digest(trim(p_token), 'sha256'), 'hex');

  select * into v_pending
  from private_generation.pending_onboardings
  where token_hash = v_token_hash
  for update;

  if not found then
    raise exception 'Onboarding handoff not found';
  end if;

  if v_pending.consumed_at is not null then
    if v_pending.child_id is null then
      raise exception 'Consumed onboarding is missing child binding';
    end if;
    if exists (
      select 1 from public.waitlist
      where child_id = v_pending.child_id and status = 'waiting'
    ) then
      v_status := 'waitlisted';
    end if;
    return jsonb_build_object('status', v_status);
  end if;

  if v_pending.expires_at < now() and v_pending.provisioned_child_id is null then
    raise exception 'Onboarding handoff expired';
  end if;

  select id into v_user_id
  from auth.users
  where lower(trim(email)) = v_pending.normalized_email
  order by created_at asc
  limit 1;

  if v_user_id is null then
    raise exception 'AUTH_USER_NOT_READY';
  end if;

  if not exists (select 1 from public.profiles where id = v_user_id) then
    raise exception 'PARENT_PROFILE_NOT_READY';
  end if;

  if v_pending.anonymous_id is not null and v_pending.email_submit_recorded_at is null then
    insert into public.funnel_events (
      event_name, anonymous_id, user_id, session_id, path, device_class, metadata
    ) values (
      'email_submit', v_pending.anonymous_id, v_user_id, v_pending.session_id,
      '/', 'unknown', '{"flow":"landing_onboarding","source":"trusted_auth_dispatch"}'::jsonb
    );

    update private_generation.pending_onboardings
    set email_submit_recorded_at = v_now,
        updated_at = v_now
    where id = v_pending.id;
  end if;

  if v_pending.account_existed_at_prepare then
    return jsonb_build_object('status', 'accepted');
  end if;

  if v_pending.provisioned_child_id is not null then
    if exists (
      select 1 from public.waitlist
      where child_id = v_pending.provisioned_child_id and status = 'waiting'
    ) then
      v_status := 'waitlisted';
    end if;
    return jsonb_build_object('status', v_status);
  end if;

  if exists (
    select 1 from public.children
    where parent_id = v_user_id and is_active
  ) then
    return jsonb_build_object('status', 'accepted');
  end if;

  v_draft := v_pending.draft;
  v_grade := (v_draft ->> 'grade')::smallint;
  v_grade_stage := v_draft ->> 'gradeStage';

  -- Acquire enrollment_settings lock FIRST to ensure canonical lock ordering (enrollment_settings -> profiles)
  perform 1
  from public.enrollment_settings
  where key = 'default'
  for update;

  -- User-initiated onboarding: stamp parent activity
  update public.profiles
  set last_active_at = v_now
  where id = v_user_id;

  insert into public.children (
    parent_id,
    display_name,
    grade,
    grade_stage,
    textbook_version
  ) values (
    v_user_id,
    trim(v_draft ->> 'displayName'),
    v_grade,
    v_grade_stage,
    nullif(trim(coalesce(v_draft ->> 'textbookVersion', '')), '')
  )
  returning id into v_child_id;

  v_preferences := jsonb_build_object(
    'schemaVersion', 2,
    'interests', case when jsonb_typeof(v_draft -> 'interests') = 'array' then v_draft -> 'interests' else '[]'::jsonb end,
    'favoriteStories', trim(coalesce(v_draft ->> 'favoriteStories', '')),
    'favoriteGames', trim(coalesce(v_draft ->> 'favoriteGames', '')),
    'favoriteMusic', trim(coalesce(v_draft ->> 'favoriteMusic', '')),
    'activities', trim(coalesce(v_draft ->> 'activities', '')),
    'currentFascinations', trim(coalesce(v_draft ->> 'currentFascinations', '')),
    'changedInterests', trim(coalesce(v_draft ->> 'changedInterests', '')),
    'upcomingTest', trim(coalesce(v_draft ->> 'upcomingTest', '')),
    'dislikedTopics', trim(coalesce(v_draft ->> 'dislikedTopics', '')),
    'sessionPreference', trim(coalesce(v_draft ->> 'sessionPreference', '')),
    'knownWeaknesses', trim(coalesce(v_draft ->> 'knownWeaknesses', '')),
    'notes', trim(coalesce(v_draft ->> 'notes', ''))
  );

  perform set_config('app.golden_preferred_slug', coalesce(v_pending.preferred_golden_slug, ''), true);
  perform set_config('app.golden_routing_method', coalesce(v_pending.golden_routing_method, ''), true);
  perform set_config('app.golden_routing_reason', coalesce(v_pending.golden_routing_reason, ''), true);

  update public.child_profiles
  set baseline_level = nullif(trim(coalesce(v_draft ->> 'baselineLevel', '')), ''),
      reading_level = nullif(trim(coalesce(v_draft ->> 'readingLevel', '')), ''),
      vocabulary_level = nullif(trim(coalesce(v_draft ->> 'vocabularyLevel', '')), ''),
      grammar_level = nullif(trim(coalesce(v_draft ->> 'grammarLevel', '')), ''),
      weekly_minutes = (v_draft ->> 'weeklyMinutes')::integer,
      learning_goals = coalesce(nullif(trim(coalesce(v_draft ->> 'learningGoals', '')), ''), '建立自主閱讀習慣，穩固國中核心單字與文法能力'),
      school_progress = nullif(trim(coalesce(v_draft ->> 'currentChapter', '')), ''),
      parent_expectations = nullif(trim(coalesce(v_draft ->> 'parentExpectations', '')), ''),
      preferences = v_preferences,
      updated_at = v_now
  where child_id = v_child_id;

  if not found then
    perform set_config('app.golden_preferred_slug', '', true);
    perform set_config('app.golden_routing_method', '', true);
    perform set_config('app.golden_routing_reason', '', true);
    raise exception 'Child profile bootstrap missing';
  end if;

  perform set_config('app.golden_preferred_slug', '', true);
  perform set_config('app.golden_routing_method', '', true);
  perform set_config('app.golden_routing_reason', '', true);

  if exists (
    select 1 from public.waitlist
    where child_id = v_child_id and status = 'waiting'
  ) then
    v_status := 'waitlisted';
  end if;

  update private_generation.pending_onboardings
  set provisioned_child_id = v_child_id,
      updated_at = v_now
  where id = v_pending.id;

  return jsonb_build_object('status', v_status);
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Upgraded Deterministic Matcher (topic_tags + cluster + usage_count)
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

  -- 1. Exact (grade, level_tier) ranked by topic_tags match, interest_cluster, usage_count, slug
  select t.* into v_template
  from private_generation.golden_week1_templates as t
  where t.is_active
    and t.grade = v_grade
    and t.level_tier = v_level_tier
  order by
    (
      select count(*)::integer
      from unnest(t.topic_tags) as tag
      where nullif(trim(tag), '') is not null
        and position(lower(trim(tag)) in v_pref_text) > 0
    ) desc,
    case when t.interest_cluster = v_interest_cluster then 1 else 0 end desc,
    t.usage_count asc,
    t.slug asc
  limit 1;
  if found then return v_template; end if;

  -- 2. Same grade, 'standard' level_tier
  select t.* into v_template
  from private_generation.golden_week1_templates as t
  where t.is_active
    and t.grade = v_grade
    and t.level_tier = 'standard'
  order by
    (
      select count(*)::integer
      from unnest(t.topic_tags) as tag
      where nullif(trim(tag), '') is not null
        and position(lower(trim(tag)) in v_pref_text) > 0
    ) desc,
    case when t.interest_cluster = v_interest_cluster then 1 else 0 end desc,
    t.usage_count asc,
    t.slug asc
  limit 1;
  if found then return v_template; end if;

  -- 3. Same grade, any active template
  select t.* into v_template
  from private_generation.golden_week1_templates as t
  where t.is_active
    and t.grade = v_grade
  order by
    (
      select count(*)::integer
      from unnest(t.topic_tags) as tag
      where nullif(trim(tag), '') is not null
        and position(lower(trim(tag)) in v_pref_text) > 0
    ) desc,
    case when t.interest_cluster = v_interest_cluster then 1 else 0 end desc,
    t.usage_count asc,
    t.slug asc
  limit 1;
  if found then return v_template; end if;

  -- 4. Nearest grade active template
  select t.* into v_template
  from private_generation.golden_week1_templates as t
  where t.is_active
  order by
    abs(t.grade - v_grade) asc,
    (
      select count(*)::integer
      from unnest(t.topic_tags) as tag
      where nullif(trim(tag), '') is not null
        and position(lower(trim(tag)) in v_pref_text) > 0
    ) desc,
    case when t.level_tier = 'standard' then 0 else 1 end asc,
    t.usage_count asc,
    t.slug asc
  limit 1;
  if found then return v_template; end if;

  return null;
end;
$$;

revoke all on function private_generation.match_golden_week1_template(smallint, text, jsonb) from public, anon, authenticated;
grant execute on function private_generation.match_golden_week1_template(smallint, text, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- 4. Routed Materializer & Usage Counter
-- ---------------------------------------------------------------------------

create or replace function private_generation.materialize_golden_week1_for_child_routed(
  p_child_id uuid,
  p_job_id uuid default null,
  p_preferred_slug text default null,
  p_routing_method text default 'deterministic',
  p_routing_reason text default null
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
  v_expected_grade smallint;
  v_level_norm text;
  v_expected_tier text;
  v_preferred_clean text := nullif(trim(coalesce(p_preferred_slug, '')), '');
  v_effective_method text := coalesce(nullif(trim(coalesce(p_routing_method, '')), ''), 'deterministic');
  v_effective_reason text := nullif(trim(coalesce(p_routing_reason, '')), '');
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

  v_expected_grade := least(9, greatest(7, coalesce(v_child.grade, 7)))::smallint;
  v_level_norm := lower(trim(coalesce(v_profile.baseline_level, '')));
  v_expected_tier := case
    when v_level_norm in ('needs-support', 'needs_support', 'developing', 'support') then 'support'
    when v_level_norm in ('advanced', 'challenge') then 'challenge'
    else 'standard'
  end;

  if v_preferred_clean is not null then
    select * into v_template
    from private_generation.golden_week1_templates
    where slug = v_preferred_clean
      and is_active
      and grade = v_expected_grade
      and level_tier = v_expected_tier
    limit 1;

    if not found then
      v_template := private_generation.match_golden_week1_template(
        v_child.grade,
        v_profile.baseline_level,
        coalesce(v_profile.preferences, '{}'::jsonb)
      );
      v_effective_method := 'deterministic_fallback';
      v_effective_reason := 'preferred_slug_ineligible_or_missing';
    end if;
  else
    v_template := private_generation.match_golden_week1_template(
      v_child.grade,
      v_profile.baseline_level,
      coalesce(v_profile.preferences, '{}'::jsonb)
    );
  end if;

  if v_template.slug is null then
    return null;
  end if;

  update private_generation.golden_week1_templates
  set usage_count = usage_count + 1
  where slug = v_template.slug;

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
      'templateTitle', v_template.title,
      'routingMethod', v_effective_method,
      'routingReason', v_effective_reason,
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
      'templateTitle', v_template.title,
      'routingMethod', v_effective_method,
      'routingReason', v_effective_reason,
      'contentSha256', v_template.content_sha256
    ),
    v_template.student_pdf_path,
    v_template.parent_answer_pdf_path,
    jsonb_build_object(
      'deliveryMode', 'golden_week1',
      'templateSlug', v_template.slug,
      'templateTitle', v_template.title,
      'routingMethod', v_effective_method,
      'routingReason', v_effective_reason,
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

revoke all on function private_generation.materialize_golden_week1_for_child_routed(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function private_generation.materialize_golden_week1_for_child_routed(uuid, uuid, text, text, text) to service_role;

create or replace function private_generation.materialize_golden_week1_for_child(
  p_child_id uuid,
  p_job_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  return private_generation.materialize_golden_week1_for_child_routed(
    p_child_id,
    p_job_id,
    nullif(trim(coalesce(current_setting('app.golden_preferred_slug', true), '')), ''),
    coalesce(nullif(trim(coalesce(current_setting('app.golden_routing_method', true), '')), ''), 'deterministic'),
    nullif(trim(coalesce(current_setting('app.golden_routing_reason', true), '')), '')
  );
end;
$$;

revoke all on function private_generation.materialize_golden_week1_for_child(uuid, uuid) from public, anon, authenticated;
grant execute on function private_generation.materialize_golden_week1_for_child(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 5. Expansion & Routing RPCs (service_role only)
-- ---------------------------------------------------------------------------

create or replace function public.worker_list_golden_week1_candidates(
  p_grade smallint default null,
  p_baseline_level text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_mode text := public.worker_get_week1_delivery_mode();
  v_grade smallint;
  v_level_norm text;
  v_level_tier text;
  v_candidates jsonb := '[]'::jsonb;
begin
  if p_grade is null then
    select coalesce(jsonb_agg(jsonb_build_object(
      'slug', t.slug,
      'grade', t.grade,
      'levelTier', t.level_tier,
      'interestCluster', t.interest_cluster,
      'topicTags', to_jsonb(t.topic_tags),
      'title', t.title,
      'routingSummary', t.routing_summary,
      'usageCount', t.usage_count
    ) order by t.grade asc, t.level_tier asc, t.slug asc), '[]'::jsonb)
    into v_candidates
    from private_generation.golden_week1_templates as t
    where t.is_active;

    return jsonb_build_object(
      'mode', v_mode,
      'resolvedGrade', null,
      'resolvedLevelTier', null,
      'candidates', v_candidates
    );
  end if;

  v_grade := least(9, greatest(7, p_grade))::smallint;
  v_level_norm := lower(trim(coalesce(p_baseline_level, '')));
  v_level_tier := case
    when v_level_norm in ('needs-support', 'needs_support', 'developing', 'support') then 'support'
    when v_level_norm in ('advanced', 'challenge') then 'challenge'
    else 'standard'
  end;

  -- Exact (grade, level_tier) bucket
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', t.slug,
    'grade', t.grade,
    'levelTier', t.level_tier,
    'interestCluster', t.interest_cluster,
    'topicTags', to_jsonb(t.topic_tags),
    'title', t.title,
    'routingSummary', t.routing_summary,
    'usageCount', t.usage_count
  ) order by t.usage_count asc, t.slug asc), '[]'::jsonb)
  into v_candidates
  from private_generation.golden_week1_templates as t
  where t.is_active
    and t.grade = v_grade
    and t.level_tier = v_level_tier;

  -- Fallback 1: same grade, 'standard'
  if jsonb_array_length(v_candidates) = 0 and v_level_tier <> 'standard' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'slug', t.slug,
      'grade', t.grade,
      'levelTier', t.level_tier,
      'interestCluster', t.interest_cluster,
      'topicTags', to_jsonb(t.topic_tags),
      'title', t.title,
      'routingSummary', t.routing_summary,
      'usageCount', t.usage_count
    ) order by t.usage_count asc, t.slug asc), '[]'::jsonb)
    into v_candidates
    from private_generation.golden_week1_templates as t
    where t.is_active
      and t.grade = v_grade
      and t.level_tier = 'standard';
  end if;

  -- Fallback 2: same grade, any tier
  if jsonb_array_length(v_candidates) = 0 then
    select coalesce(jsonb_agg(jsonb_build_object(
      'slug', t.slug,
      'grade', t.grade,
      'levelTier', t.level_tier,
      'interestCluster', t.interest_cluster,
      'topicTags', to_jsonb(t.topic_tags),
      'title', t.title,
      'routingSummary', t.routing_summary,
      'usageCount', t.usage_count
    ) order by t.usage_count asc, t.slug asc), '[]'::jsonb)
    into v_candidates
    from private_generation.golden_week1_templates as t
    where t.is_active
      and t.grade = v_grade;
  end if;

  -- Fallback 3: any active template
  if jsonb_array_length(v_candidates) = 0 then
    select coalesce(jsonb_agg(jsonb_build_object(
      'slug', t.slug,
      'grade', t.grade,
      'levelTier', t.level_tier,
      'interestCluster', t.interest_cluster,
      'topicTags', to_jsonb(t.topic_tags),
      'title', t.title,
      'routingSummary', t.routing_summary,
      'usageCount', t.usage_count
    ) order by abs(t.grade - v_grade) asc, t.usage_count asc, t.slug asc), '[]'::jsonb)
    into v_candidates
    from private_generation.golden_week1_templates as t
    where t.is_active;
  end if;

  return jsonb_build_object(
    'mode', v_mode,
    'resolvedGrade', v_grade,
    'resolvedLevelTier', v_level_tier,
    'candidates', v_candidates
  );
end;
$$;

revoke all on function public.worker_list_golden_week1_candidates(smallint, text) from public, anon, authenticated;
grant execute on function public.worker_list_golden_week1_candidates(smallint, text) to service_role;

create or replace function public.worker_upsert_golden_week1_template(
  p_slug text,
  p_grade smallint,
  p_level_tier text,
  p_interest_cluster text,
  p_title text,
  p_topic_tags text[],
  p_routing_summary text,
  p_is_active boolean,
  p_schema_version text,
  p_renderer_version text,
  p_engine_version text,
  p_prompt_version text,
  p_worker_version text,
  p_release_id text,
  p_canonical_source jsonb,
  p_student_pdf_path text,
  p_parent_answer_pdf_path text,
  p_content_sha256 text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row private_generation.golden_week1_templates%rowtype;
  v_clean_tags text[];
begin
  select coalesce(array_agg(distinct nullif(trim(tag), '')) filter (where nullif(trim(tag), '') is not null), '{}'::text[])
  into v_clean_tags
  from unnest(coalesce(p_topic_tags, '{}'::text[])) as tag;

  insert into private_generation.golden_week1_templates (
    slug, grade, level_tier, interest_cluster,
    title, topic_tags, routing_summary, is_active,
    schema_version, renderer_version, engine_version, prompt_version, worker_version, release_id,
    canonical_source, student_pdf_path, parent_answer_pdf_path, content_sha256
  ) values (
    trim(p_slug), p_grade, lower(trim(p_level_tier)), lower(trim(p_interest_cluster)),
    coalesce(trim(p_title), ''), v_clean_tags, coalesce(trim(p_routing_summary), ''), coalesce(p_is_active, true),
    trim(p_schema_version), trim(p_renderer_version), trim(p_engine_version),
    trim(p_prompt_version), trim(p_worker_version), trim(p_release_id),
    p_canonical_source, trim(p_student_pdf_path), trim(p_parent_answer_pdf_path), lower(trim(p_content_sha256))
  )
  on conflict (slug) do update
  set grade = excluded.grade,
      level_tier = excluded.level_tier,
      interest_cluster = excluded.interest_cluster,
      title = excluded.title,
      topic_tags = excluded.topic_tags,
      routing_summary = excluded.routing_summary,
      is_active = excluded.is_active,
      schema_version = excluded.schema_version,
      renderer_version = excluded.renderer_version,
      engine_version = excluded.engine_version,
      prompt_version = excluded.prompt_version,
      worker_version = excluded.worker_version,
      release_id = excluded.release_id,
      canonical_source = excluded.canonical_source,
      student_pdf_path = excluded.student_pdf_path,
      parent_answer_pdf_path = excluded.parent_answer_pdf_path,
      content_sha256 = excluded.content_sha256,
      updated_at = now()
  returning * into v_row;

  return jsonb_build_object(
    'slug', v_row.slug,
    'grade', v_row.grade,
    'levelTier', v_row.level_tier,
    'interestCluster', v_row.interest_cluster,
    'title', v_row.title,
    'topicTags', to_jsonb(v_row.topic_tags),
    'isActive', v_row.is_active,
    'usageCount', v_row.usage_count,
    'contentSha256', v_row.content_sha256,
    'updatedAt', v_row.updated_at
  );
end;
$$;

revoke all on function public.worker_upsert_golden_week1_template(
  text, smallint, text, text, text, text[], text, boolean,
  text, text, text, text, text, text, jsonb, text, text, text
) from public, anon, authenticated;
grant execute on function public.worker_upsert_golden_week1_template(
  text, smallint, text, text, text, text[], text, boolean,
  text, text, text, text, text, text, jsonb, text, text, text
) to service_role;

create or replace function public.worker_golden_week1_coverage_report()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_mode text := public.worker_get_week1_delivery_mode();
  v_total_active integer;
  v_cells jsonb;
begin
  select count(*)::integer into v_total_active
  from private_generation.golden_week1_templates
  where is_active;

  with grid as (
    select g as grade, l as level_tier
    from unnest(array[7::smallint, 8::smallint, 9::smallint]) as g
    cross join unnest(array['support'::text, 'standard'::text, 'challenge'::text]) as l
  ),
  template_agg as (
    select
      t.grade,
      t.level_tier,
      count(*) filter (where t.is_active)::integer as active_count,
      coalesce(sum(t.usage_count), 0)::integer as total_usage,
      coalesce(array_agg(t.slug order by t.slug) filter (where t.is_active), '{}'::text[]) as slugs,
      coalesce(array_agg(distinct t.interest_cluster) filter (where t.is_active), '{}'::text[]) as covered_clusters
    from private_generation.golden_week1_templates as t
    group by t.grade, t.level_tier
  ),
  tag_agg as (
    select
      t.grade,
      t.level_tier,
      coalesce(array_agg(distinct tag order by tag), '{}'::text[]) as covered_topic_tags
    from private_generation.golden_week1_templates as t
    cross join lateral unnest(t.topic_tags) as tag
    where t.is_active and nullif(trim(tag), '') is not null
    group by t.grade, t.level_tier
  ),
  student_agg as (
    select
      least(9, greatest(7, c.grade))::smallint as grade,
      case
        when lower(trim(coalesce(cp.baseline_level, ''))) in ('needs-support', 'needs_support', 'developing', 'support') then 'support'
        when lower(trim(coalesce(cp.baseline_level, ''))) in ('advanced', 'challenge') then 'challenge'
        else 'standard'
      end as level_tier,
      count(*)::integer as real_student_count
    from public.children as c
    left join public.child_profiles as cp on cp.child_id = c.id
    where c.is_active and not c.is_internal_test
    group by 1, 2
  ),
  interest_counts as (
    select
      least(9, greatest(7, c.grade))::smallint as grade,
      case
        when lower(trim(coalesce(cp.baseline_level, ''))) in ('needs-support', 'needs_support', 'developing', 'support') then 'support'
        when lower(trim(coalesce(cp.baseline_level, ''))) in ('advanced', 'challenge') then 'challenge'
        else 'standard'
      end as level_tier,
      interest_val as interest,
      count(*)::integer as cnt
    from public.children as c
    join public.child_profiles as cp on cp.child_id = c.id
    cross join lateral jsonb_array_elements_text(
      case when jsonb_typeof(cp.preferences -> 'interests') = 'array' then cp.preferences -> 'interests' else '[]'::jsonb end
    ) as interest_val
    where c.is_active and not c.is_internal_test
    group by 1, 2, 3
  ),
  demand_agg as (
    select
      ic.grade,
      ic.level_tier,
      jsonb_agg(jsonb_build_object('interest', ic.interest, 'count', ic.cnt) order by ic.cnt desc, ic.interest asc) as demand_interests
    from interest_counts as ic
    group by ic.grade, ic.level_tier
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'grade', grid.grade,
    'levelTier', grid.level_tier,
    'activeCount', coalesce(ta.active_count, 0),
    'totalUsage', coalesce(ta.total_usage, 0),
    'slugs', to_jsonb(coalesce(ta.slugs, '{}'::text[])),
    'coveredClusters', to_jsonb(coalesce(ta.covered_clusters, '{}'::text[])),
    'coveredTopicTags', to_jsonb(coalesce(tg.covered_topic_tags, '{}'::text[])),
    'realStudentCount', coalesce(sa.real_student_count, 0),
    'demandInterests', coalesce(da.demand_interests, '[]'::jsonb)
  ) order by grid.grade asc, grid.level_tier asc), '[]'::jsonb)
  into v_cells
  from grid
  left join template_agg as ta on ta.grade = grid.grade and ta.level_tier = grid.level_tier
  left join tag_agg as tg on tg.grade = grid.grade and tg.level_tier = grid.level_tier
  left join student_agg as sa on sa.grade = grid.grade and sa.level_tier = grid.level_tier
  left join demand_agg as da on da.grade = grid.grade and da.level_tier = grid.level_tier;

  return jsonb_build_object(
    'mode', v_mode,
    'totalActiveTemplates', v_total_active,
    'cells', v_cells
  );
end;
$$;

revoke all on function public.worker_golden_week1_coverage_report() from public, anon, authenticated;
grant execute on function public.worker_golden_week1_coverage_report() to service_role;
