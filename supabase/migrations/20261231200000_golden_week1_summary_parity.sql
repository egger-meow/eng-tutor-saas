-- Goal 3: Golden Week-1 generation_summary parity + 30-day routing telemetry in coverage report

-- ---------------------------------------------------------------------------
-- 1. Upgrade materialize_golden_week1_for_child_routed to emit full parent-safe
--    generation_summary matching week1-fast-publisher and readGenerationSummary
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

revoke all on function private_generation.materialize_golden_week1_for_child_routed(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function private_generation.materialize_golden_week1_for_child_routed(uuid, uuid, text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 2. Add 30-day routingMethod telemetry to worker_golden_week1_coverage_report
-- ---------------------------------------------------------------------------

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
  v_routing_total integer := 0;
  v_routing_by_method jsonb := '{}'::jsonb;
  v_llm_classifier_rate numeric := 0;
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

  with method_counts as (
    select
      coalesce(nullif(trim(m.generation_summary ->> 'routingMethod'), ''), 'deterministic') as method,
      count(*)::integer as cnt
    from public.materials as m
    join public.children as c on c.id = m.child_id
    where not c.is_internal_test
      and m.generation_summary ->> 'deliveryMode' = 'golden_week1'
      and m.created_at >= now() - interval '30 days'
    group by 1
  )
  select
    coalesce(sum(cnt), 0)::integer,
    coalesce(jsonb_object_agg(method, cnt), '{}'::jsonb)
  into v_routing_total, v_routing_by_method
  from method_counts;

  v_llm_classifier_rate := case
    when v_routing_total > 0 then round((coalesce((v_routing_by_method ->> 'llm_classifier')::numeric, 0) / v_routing_total::numeric), 4)
    else 0
  end;

  return jsonb_build_object(
    'mode', v_mode,
    'totalActiveTemplates', v_total_active,
    'cells', v_cells,
    'routingStats30d', jsonb_build_object(
      'total', v_routing_total,
      'byMethod', v_routing_by_method,
      'llmClassifierRate', v_llm_classifier_rate
    )
  );
end;
$$;

revoke all on function public.worker_golden_week1_coverage_report() from public, anon, authenticated;
grant execute on function public.worker_golden_week1_coverage_report() to service_role;
