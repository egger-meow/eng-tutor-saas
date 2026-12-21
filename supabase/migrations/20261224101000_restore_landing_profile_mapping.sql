-- Restore the profile mapping used by onboarding finalization. Keep the pilot capacity lock order.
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
    raise exception 'Child profile bootstrap missing';
  end if;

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

-- The empty search path requires an explicit pgcrypto schema.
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
    and job.material_id is null
    and job.status in ('pending', 'claimed')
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
