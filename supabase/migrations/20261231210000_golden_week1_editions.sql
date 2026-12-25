-- The terminal -mNN is reserved for pre-rendered editions of one article revision.
-- Rank an article once, even if only a subset of its editions has been activated.
create view private_generation.golden_week1_articles as
select distinct on (family, grade, level_tier, interest_cluster)
  slug, sum(usage_count) over (partition by family, grade, level_tier, interest_cluster) as article_usage
from (
  select slug, grade, level_tier, interest_cluster, usage_count,
         regexp_replace(slug, '-m(60|90|120)$', '') as family
  from private_generation.golden_week1_templates
  where is_active
) active
order by family, grade, level_tier, interest_cluster, slug;

revoke all on private_generation.golden_week1_articles from public, anon, authenticated;

create function private_generation.golden_week1_edition(
  chosen private_generation.golden_week1_templates, minutes integer
) returns private_generation.golden_week1_templates
language sql stable set search_path = ''
as $$
  select t.*
  from private_generation.golden_week1_templates t
  where t.is_active
    and t.grade = chosen.grade and t.level_tier = chosen.level_tier
    and t.interest_cluster = chosen.interest_cluster
    and regexp_replace(t.slug, '-m(60|90|120)$', '') = regexp_replace(chosen.slug, '-m(60|90|120)$', '')
    and (t.canonical_source #> '{studentLesson,reading}') is not distinct from
        (chosen.canonical_source #> '{studentLesson,reading}')
  order by
    case when t.slug = regexp_replace(chosen.slug, '-m(60|90|120)$', '') || '-m' || minutes then 0 else 1 end,
    abs(case when t.canonical_source #>> '{learningPlan,estimatedMinutes}' ~ '^[0-9]{1,3}$'
        then (t.canonical_source #>> '{learningPlan,estimatedMinutes}')::int end - minutes),
    t.slug
  limit 1
$$;
revoke all on function private_generation.golden_week1_edition(private_generation.golden_week1_templates, integer) from public, anon, authenticated;


-- Also honor explicit topic exclusions when the classifier times out or picks a disliked topic.
create function private_generation.golden_topic_conflict(tags text[], prefs jsonb)
returns boolean language sql immutable set search_path = ''
as $$
  select exists (
    select from unnest(tags) as tag
    where nullif(trim(tag), '') is not null
      and position(lower(trim(tag)) in lower(coalesce(prefs ->> 'dislikedTopics', ''))) > 0
  )
$$;
revoke all on function private_generation.golden_topic_conflict(text[], jsonb) from public, anon, authenticated;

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
  from private_generation.golden_week1_templates as t join private_generation.golden_week1_articles as a using (slug)
  where t.is_active
    and t.grade = v_grade
    and t.level_tier = v_level_tier
  order by
    private_generation.golden_topic_conflict(t.topic_tags, p_preferences) asc,
    (
      select count(*)::integer
      from unnest(t.topic_tags) as tag
      where nullif(trim(tag), '') is not null
        and position(lower(trim(tag)) in v_pref_text) > 0
    ) desc,
    case when t.interest_cluster = v_interest_cluster then 1 else 0 end desc,
    a.article_usage asc,
    t.slug asc
  limit 1;
  if found then return v_template; end if;

  -- 2. Same grade, 'standard' level_tier
  select t.* into v_template
  from private_generation.golden_week1_templates as t join private_generation.golden_week1_articles as a using (slug)
  where t.is_active
    and t.grade = v_grade
    and t.level_tier = 'standard'
  order by
    private_generation.golden_topic_conflict(t.topic_tags, p_preferences) asc,
    (
      select count(*)::integer
      from unnest(t.topic_tags) as tag
      where nullif(trim(tag), '') is not null
        and position(lower(trim(tag)) in v_pref_text) > 0
    ) desc,
    case when t.interest_cluster = v_interest_cluster then 1 else 0 end desc,
    a.article_usage asc,
    t.slug asc
  limit 1;
  if found then return v_template; end if;

  -- 3. Same grade, any active template
  select t.* into v_template
  from private_generation.golden_week1_templates as t join private_generation.golden_week1_articles as a using (slug)
  where t.is_active
    and t.grade = v_grade
  order by
    private_generation.golden_topic_conflict(t.topic_tags, p_preferences) asc,
    (
      select count(*)::integer
      from unnest(t.topic_tags) as tag
      where nullif(trim(tag), '') is not null
        and position(lower(trim(tag)) in v_pref_text) > 0
    ) desc,
    case when t.interest_cluster = v_interest_cluster then 1 else 0 end desc,
    a.article_usage asc,
    t.slug asc
  limit 1;
  if found then return v_template; end if;

  -- 4. Nearest grade active template
  select t.* into v_template
  from private_generation.golden_week1_templates as t join private_generation.golden_week1_articles as a using (slug)
  where t.is_active
  order by
    abs(t.grade - v_grade) asc,
    private_generation.golden_topic_conflict(t.topic_tags, p_preferences) asc,
    (
      select count(*)::integer
      from unnest(t.topic_tags) as tag
      where nullif(trim(tag), '') is not null
        and position(lower(trim(tag)) in v_pref_text) > 0
    ) desc,
    case when t.level_tier = 'standard' then 0 else 1 end asc,
    a.article_usage asc,
    t.slug asc
  limit 1;
  if found then return v_template; end if;

  return null;
end;
$$;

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
      'usageCount', a.article_usage
    ) order by t.grade asc, t.level_tier asc, t.slug asc), '[]'::jsonb)
    into v_candidates
    from private_generation.golden_week1_templates as t join private_generation.golden_week1_articles as a using (slug)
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
    'usageCount', a.article_usage
  ) order by a.article_usage asc, t.slug asc), '[]'::jsonb)
  into v_candidates
  from private_generation.golden_week1_templates as t join private_generation.golden_week1_articles as a using (slug)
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
      'usageCount', a.article_usage
    ) order by a.article_usage asc, t.slug asc), '[]'::jsonb)
    into v_candidates
    from private_generation.golden_week1_templates as t join private_generation.golden_week1_articles as a using (slug)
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
      'usageCount', a.article_usage
    ) order by a.article_usage asc, t.slug asc), '[]'::jsonb)
    into v_candidates
    from private_generation.golden_week1_templates as t join private_generation.golden_week1_articles as a using (slug)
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
      'usageCount', a.article_usage
    ) order by abs(t.grade - v_grade) asc, a.article_usage asc, t.slug asc), '[]'::jsonb)
    into v_candidates
    from private_generation.golden_week1_templates as t join private_generation.golden_week1_articles as a using (slug)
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
  v_title text;
  v_theme text;
  v_curriculum_version text;
  v_learning_focus text;
  v_personalization_reasons jsonb;
  v_learning_adjustment_summary text;
  v_core_vocabulary jsonb;
  v_targets jsonb;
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
      and not private_generation.golden_topic_conflict(topic_tags, v_profile.preferences)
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

  v_template := private_generation.golden_week1_edition(v_template, v_profile.weekly_minutes);
  if v_template.slug is null then
    return null;
  end if;

  update private_generation.golden_week1_templates
  set usage_count = usage_count + 1
  where slug = v_template.slug;

  v_title := coalesce(
    nullif(trim(v_template.canonical_source -> 'metadata' ->> 'title'), ''),
    nullif(trim(v_template.title), ''),
    '本週個人化英文教材'
  );
  v_theme := nullif(trim(v_template.canonical_source -> 'studentLesson' -> 'reading' ->> 'title'), '');
  v_curriculum_version := coalesce(
    nullif(trim(v_template.canonical_source -> 'metadata' ->> 'curriculumVersion'), ''),
    v_template.schema_version
  );
  v_learning_focus := nullif(trim(v_template.canonical_source -> 'parentSummary' ->> 'focusZh'), '');

  select coalesce(jsonb_agg(trim(elem)), '[]'::jsonb)
  into v_personalization_reasons
  from jsonb_array_elements_text(
    case
      when jsonb_typeof(v_template.canonical_source -> 'parentSummary' -> 'personalizationZh') = 'array'
        then v_template.canonical_source -> 'parentSummary' -> 'personalizationZh'
      else '[]'::jsonb
    end
  ) as elem
  where nullif(trim(elem), '') is not null;

  if jsonb_array_length(v_personalization_reasons) = 0 then
    v_personalization_reasons := jsonb_build_array(
      '這是第一週教材，先用適中的難度了解孩子目前的閱讀、字彙與文法程度，再依這週的學習情況調整之後的內容。'
    );
  end if;

  select coalesce(string_agg(elem, '；'), '')
  into v_learning_adjustment_summary
  from jsonb_array_elements_text(v_personalization_reasons) as elem;

  select coalesce(jsonb_agg(item ->> 'word'), '[]'::jsonb)
  into v_core_vocabulary
  from jsonb_array_elements(
    case
      when jsonb_typeof(v_template.canonical_source -> 'studentLesson' -> 'vocabulary') = 'array'
        then v_template.canonical_source -> 'studentLesson' -> 'vocabulary'
      else '[]'::jsonb
    end
  ) as item
  where nullif(trim(item ->> 'word'), '') is not null;

  select coalesce(
    jsonb_agg(
      case
        when jsonb_typeof(item) = 'object' then item ->> 'id'
        else trim(both '"' from item::text)
      end
    ),
    '[]'::jsonb
  )
  into v_targets
  from jsonb_array_elements(
    case
      when jsonb_typeof(v_template.canonical_source -> 'learningPlan' -> 'targets') = 'array'
        then v_template.canonical_source -> 'learningPlan' -> 'targets'
      else '[]'::jsonb
    end
  ) as item;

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
      'title', v_title,
      'theme', v_theme,
      'weekNumber', 1,
      'curriculumVersion', v_curriculum_version,
      'targets', v_targets,
      'coreVocabulary', v_core_vocabulary,
      'learningFocus', v_learning_focus,
      'learningAdjustmentSummary', v_learning_adjustment_summary,
      'personalizationReasons', v_personalization_reasons,
      'publicationPath', 'golden_week1',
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
