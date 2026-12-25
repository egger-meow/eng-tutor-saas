-- LOCAL ONLY. Synthetic fixtures and all mutations roll back.
begin;
do $$
#variable_conflict use_variable
declare
  v_vocab_id text;
  v_vocab_word text;
  v_grammar_id text;
  v_comm_id text;
  v_sample_source jsonb;
  v_parent_live uuid := 'bb111111-1111-4111-8111-111111111111';
  v_child_live uuid := 'bb222222-2222-4222-8222-222222222221';
  v_child_empty uuid := 'bb222222-2222-4222-8222-222222222222';
  v_parent_preauth uuid := 'bb111111-1111-4111-8111-111111111112';
  v_parent_auth uuid := 'bb111111-1111-4111-8111-111111111113';
  v_parent_other uuid := 'bb111111-1111-4111-8111-111111111114';
  v_child_auth uuid := 'bb222222-2222-4222-8222-222222222223';
  v_child_testmode uuid := 'bb222222-2222-4222-8222-222222222224';
  v_preauth_child uuid;
  v_preauth_job uuid;
  v_preauth_token text;
  v_progress_token text;
  v_progress jsonb;
  v_activate_res jsonb;
  v_job_id uuid;
  v_material_id uuid;
  v_material_id_2 uuid;
  v_next_res jsonb;
  v_next_job_id uuid;
  v_ctx jsonb;
  v_pdf jsonb;
  v_matched private_generation.golden_week1_templates%rowtype;
  v_g smallint;
  v_l text;
  v_c text;
  mins integer;
  v_slug text;
begin
  -- 1. Security & RLS checks
  if has_table_privilege('anon', 'private_generation.golden_week1_templates', 'select')
    or has_table_privilege('authenticated', 'private_generation.golden_week1_templates', 'select')
    or has_table_privilege('authenticated', 'private_generation.golden_week1_templates', 'insert')
    or has_function_privilege('anon', 'public.worker_set_week1_delivery_mode(text)', 'execute')
    or has_function_privilege('authenticated', 'public.worker_set_week1_delivery_mode(text)', 'execute')
    or has_function_privilege('authenticated', 'private_generation.materialize_golden_week1_for_child(uuid,uuid)', 'execute') then
    raise exception 'client privilege leak on golden_week1_templates or control RPCs';
  end if;

  -- Fetch real canonical IDs from the DB for valid observation recording
  select id, word into v_vocab_id, v_vocab_word from public.canonical_curriculum_vocabulary limit 1;
  select unit_id into v_grammar_id from public.canonical_grammar_units limit 1;
  select id into v_comm_id from public.canonical_communication_functions limit 1;
  if v_vocab_id is null or v_grammar_id is null or v_comm_id is null then
    raise exception 'canonical curriculum tables are empty';
  end if;

  v_sample_source := jsonb_build_object(
    'metadata', jsonb_build_object(
      'title', 'Golden Week 1 Calibration Title',
      'schemaVersion', '3.0.0',
      'curriculumVersion', '3.0.0',
      'rendererVersion', '2.2.0'
    ),
    'parentSummary', jsonb_build_object(
      'focusZh', '閱讀細節理解與基礎句型校準',
      'personalizationZh', jsonb_build_array(
        '先以貼近生活的題材建立第一週閱讀起點',
        '保留清楚的作答鷹架，協助觀察孩子目前的句型掌握情形'
      )
    ),
    'learnerSnapshot', jsonb_build_object(
      'feedbackSummary', 'Week 1 golden calibration baseline.'
    ),
    'learningPlan', jsonb_build_object(
      'targets', jsonb_build_array(v_grammar_id, v_vocab_id)
    ),
    'studentLesson', jsonb_build_object(
      'reading', jsonb_build_object('title', 'Golden Week 1 Calibration Reading'),
      'vocabulary', jsonb_build_array(
        jsonb_build_object('id', v_vocab_id, 'word', v_vocab_word, 'status', 'new')
      ),
      'practice', jsonb_build_array(
        jsonb_build_object(
          'stage', 'guided',
          'questions', jsonb_build_array(
            jsonb_build_object('id', 'q1', 'targetIds', jsonb_build_array(v_vocab_id, v_grammar_id))
          )
        )
      ),
      'homework', jsonb_build_object(
        'questions', jsonb_build_array(
          jsonb_build_object('id', 'hw1', 'targetIds', jsonb_build_array(v_grammar_id))
        )
      )
    ),
    'trackingDelta', jsonb_build_object(
      'exposedGrammarTargetIds', jsonb_build_array(v_grammar_id),
      'exposedCommunicationFunctionIds', jsonb_build_array(v_comm_id),
      'hypothesesToVerify', jsonb_build_array('Check baseline reading pace'),
      'nextReviewCandidates', jsonb_build_array(v_vocab_id)
    ),
    'qualityEvidence', jsonb_build_object(
      'criticFindings', '[]'::jsonb,
      'feedbackApplied', '[]'::jsonb,
      'improvementComparedToPrevious', '[]'::jsonb
    )
  );

  -- 2. Default mode must be 'live_api'; child creation stays pending with wake outbox
  if public.worker_get_week1_delivery_mode() <> 'live_api' then
    raise exception 'expected default week1_delivery_mode to be live_api, got %', public.worker_get_week1_delivery_mode();
  end if;

  insert into auth.users(id, email) values (v_parent_live, 'golden-live@example.invalid');
  insert into public.profiles(id, display_name) values (v_parent_live, 'Live Parent') on conflict (id) do nothing;
  insert into public.children(id, parent_id, display_name, grade, grade_stage, is_active)
  values (v_child_live, v_parent_live, 'Live Child', 7, 'grade_7', true);
  update public.child_profiles
  set baseline_level = 'on-level',
      preferences = '{"schemaVersion":2,"interests":["遊戲"]}'::jsonb
  where child_id = v_child_live;

  if exists (select 1 from public.materials where child_id = v_child_live) then
    raise exception 'live_api mode unexpectedly materialized golden material';
  end if;
  if not exists (select 1 from public.generation_jobs j join private_generation.week1_wake_outbox o on o.job_id = j.id where j.child_id = v_child_live and j.status = 'pending') then
    raise exception 'live_api mode did not preserve pending job and wake outbox';
  end if;

  -- 3. Empty-library fallback under golden_instant
  perform public.worker_set_week1_delivery_mode('golden_instant');
  if public.worker_get_week1_delivery_mode() <> 'golden_instant' then
    raise exception 'failed to switch week1_delivery_mode to golden_instant';
  end if;
  delete from private_generation.golden_week1_templates;

  insert into public.children(id, parent_id, display_name, grade, grade_stage, is_active)
  values (v_child_empty, v_parent_live, 'Empty Lib Child', 7, 'grade_7', true);
  update public.child_profiles
  set baseline_level = 'on-level',
      preferences = '{"schemaVersion":2,"interests":["遊戲"]}'::jsonb
  where child_id = v_child_empty;

  if exists (select 1 from public.materials where child_id = v_child_empty) then
    raise exception 'empty template library unexpectedly materialized material';
  end if;
  if not exists (select 1 from public.generation_jobs j join private_generation.week1_wake_outbox o on o.job_id = j.id where j.child_id = v_child_empty and j.status = 'pending') then
    raise exception 'empty library fallback lost pending job or wake outbox';
  end if;

  -- 4. Seed all 18 slots (3 grades x 3 levels x 2 interest clusters) and verify matcher matrix
  foreach v_g in array array[7::smallint, 8::smallint, 9::smallint] loop
    foreach v_l in array array['support', 'standard', 'challenge'] loop
      foreach v_c in array array['acg_tech', 'sports_life'] loop
        v_slug := 'g' || v_g::text || '-' || v_l || '-' || v_c || '-v1';
        insert into private_generation.golden_week1_templates (
          slug, grade, level_tier, interest_cluster, is_active,
          schema_version, renderer_version, engine_version, prompt_version, worker_version, release_id,
          canonical_source, student_pdf_path, parent_answer_pdf_path, content_sha256
        ) values (
          v_slug, v_g, v_l, v_c, true,
          '3.0.0', '2.2.0', '2.3.0', '3.3.0', '2.3.0', 'rel_3.2.0',
          v_sample_source,
          'golden-week1/' || v_slug || '/student.pdf',
          'golden-week1/' || v_slug || '/parent-answer.pdf',
          repeat('a', 64)
        );
      end loop;
    end loop;
  end loop;

  v_matched := private_generation.match_golden_week1_template(7::smallint, 'needs-support', '{"interests":["遊戲","動漫與漫畫"]}'::jsonb);
  if v_matched.slug <> 'g7-support-acg_tech-v1' then raise exception 'matcher mismatch 1: %', v_matched.slug; end if;

  v_matched := private_generation.match_golden_week1_template(8::smallint, 'developing', '{"interests":["運動","生活／美食／旅行"]}'::jsonb);
  if v_matched.slug <> 'g8-support-sports_life-v1' then raise exception 'matcher mismatch 2: %', v_matched.slug; end if;

  v_matched := private_generation.match_golden_week1_template(9::smallint, 'advanced', '{"interests":["科學與科技"]}'::jsonb);
  if v_matched.slug <> 'g9-challenge-acg_tech-v1' then raise exception 'matcher mismatch 3: %', v_matched.slug; end if;

  v_matched := private_generation.match_golden_week1_template(6::smallint, null, '{"interests":["動物與自然","音樂與影視"]}'::jsonb);
  if v_matched.slug <> 'g7-standard-sports_life-v1' then raise exception 'matcher clamp/default mismatch: %', v_matched.slug; end if;

  v_matched := private_generation.match_golden_week1_template(10::smallint, 'on-level', '{}'::jsonb);
  if v_matched.slug <> 'g9-standard-acg_tech-v1' then raise exception 'matcher upper clamp mismatch: %', v_matched.slug; end if;

  -- Deactivate one slot and verify graceful fallback within same grade+level
  update private_generation.golden_week1_templates set is_active = false where slug = 'g8-challenge-sports_life-v1';
  v_matched := private_generation.match_golden_week1_template(8::smallint, 'advanced', '{"interests":["運動"]}'::jsonb);
  if v_matched.slug <> 'g8-challenge-acg_tech-v1' then raise exception 'matcher fallback mismatch: %', v_matched.slug; end if;
  update private_generation.golden_week1_templates set is_active = true where slug = 'g8-challenge-sports_life-v1';

  foreach mins in array array[60,90,120] loop
    v_slug := 'g8-standard-sports_life-v1-m' || mins;
        insert into private_generation.golden_week1_templates (
          slug, grade, level_tier, interest_cluster, is_active,
          schema_version, renderer_version, engine_version, prompt_version, worker_version, release_id,
          canonical_source, student_pdf_path, parent_answer_pdf_path, content_sha256
        ) values (
          v_slug, 8, 'standard', 'sports_life', mins <> 120,
          '3.0.0', '2.2.0', '2.3.0', '3.3.0', '2.3.0', 'rel_3.2.0',
          v_sample_source || jsonb_build_object('learningPlan', jsonb_build_object('estimatedMinutes', mins)),
          'golden-week1/' || v_slug || '/student.pdf',
          'golden-week1/' || v_slug || '/parent-answer.pdf',
          repeat('a', 64)
        );
  end loop;
  if jsonb_array_length(public.worker_list_golden_week1_candidates(8::smallint, 'on-level')->'candidates') is distinct from 2 then
    raise exception 'editions duplicated in classifier catalog';
  end if;
  select * into v_matched from private_generation.golden_week1_templates where slug = 'g8-standard-sports_life-v1';
  if (private_generation.golden_week1_edition(v_matched, 60)).slug is distinct from 'g8-standard-sports_life-v1-m60'
    or (private_generation.golden_week1_edition(v_matched, 120)).slug is distinct from 'g8-standard-sports_life-v1-m90'
    or (private_generation.golden_week1_edition(v_matched, 86)).slug is distinct from 'g8-standard-sports_life-v1-m90' then
    raise exception 'edition selection or inactive fallback failed';
  end if;

  -- 5. Pre-auth landing onboarding instant materialization
  v_preauth_token := public.prepare_landing_onboarding(
    'golden-preauth@example.invalid',
    jsonb_build_object(
      'displayName', 'Preauth Golden',
      'grade', 8,
      'gradeStage', 'grade_8',
      'baselineLevel', 'on-level',
      'weeklyMinutes', 90,
      'interests', jsonb_build_array('運動', '音樂與影視')
    ),
    '2026-12-20-v1',
    '2026-12-20-v1',
    'anon-golden-1',
    'sess-golden-1'
  );
  insert into auth.users(id, email) values (v_parent_preauth, 'golden-preauth@example.invalid');
  insert into public.profiles(id, display_name) values (v_parent_preauth, 'Preauth Parent') on conflict (id) do nothing;

  v_activate_res := public.activate_landing_onboarding(v_preauth_token);
  if v_activate_res ->> 'status' <> 'accepted' then
    raise exception 'preauth activation failed: %', v_activate_res;
  end if;

  select id into v_preauth_child from public.children where parent_id = v_parent_preauth limit 1;
  select id into v_preauth_job from public.generation_jobs where child_id = v_preauth_child and source_material_id is null;

  if not exists (
    select 1 from public.materials m
    where m.child_id = v_preauth_child
      and m.model_name = 'golden-week1-template:g8-standard-sports_life-v1-m90'
      and m.canonical_source -> 'metadata' ->> 'childId' = v_preauth_child::text
      and m.canonical_source -> 'metadata' ->> 'deliveryMode' = 'golden_week1'
  ) then
    raise exception 'preauth onboarding did not immediately materialize matched golden material';
  end if;

  if exists (select 1 from private_generation.week1_wake_outbox where job_id = v_preauth_job) then
    raise exception 'golden week 1 left pending wake outbox row';
  end if;

  v_progress_token := public.worker_issue_week1_progress_token_for_onboarding(v_preauth_token);
  if v_progress_token is null or v_progress_token !~ '^[0-9a-f]{64}$' then
    raise exception 'failed to issue progress token for completed golden week 1';
  end if;
  v_progress := public.worker_read_week1_progress_token(v_progress_token);
  if v_progress ->> 'stage' <> 'ready' or (v_progress ->> 'ready')::boolean is distinct from true or v_progress ? 'materialId' then
    raise exception 'unexpected preauth progress projection: %', v_progress;
  end if;

  update private_generation.golden_week1_templates set is_active = false where slug like 'g8-standard-sports_life-v1-m%';

  -- 6. Authenticated child creation + memory continuity + idempotency
  insert into auth.users(id, email) values (v_parent_auth, 'golden-auth@example.invalid');
  insert into auth.users(id, email) values (v_parent_other, 'golden-other@example.invalid');
  insert into public.profiles(id, display_name) values (v_parent_auth, 'Auth Parent') on conflict (id) do nothing;
  insert into public.profiles(id, display_name) values (v_parent_other, 'Other Parent') on conflict (id) do nothing;

  insert into public.children(id, parent_id, display_name, grade, grade_stage, is_active)
  values (v_child_auth, v_parent_auth, 'Auth Golden', 9, 'grade_9', true);

  update public.child_profiles
  set baseline_level = 'advanced',
      weekly_minutes = 60,
      preferences = '{"schemaVersion":2,"interests":["遊戲","科學與科技"]}'::jsonb
  where child_id = v_child_auth;

  select id into v_job_id from public.generation_jobs where child_id = v_child_auth and source_material_id is null;
  select id into v_material_id from public.materials where child_id = v_child_auth;

  if v_material_id is null then
    raise exception 'authenticated child profile save did not materialize golden week 1';
  end if;
  if not exists (select 1 from public.generation_jobs where id = v_job_id and status = 'completed' and claimed_by = 'golden-week1-instant' and release_at <= now()) then
    raise exception 'job not completed atomically by golden-week1-instant';
  end if;
  if not exists (select 1 from public.material_email_deliveries where material_id = v_material_id and child_id = v_child_auth) then
    raise exception 'email delivery row not queued for golden week 1';
  end if;
  if not exists (select 1 from public.materials where id = v_material_id and observations_recorded_at is not null) then
    raise exception 'observations_recorded_at not set';
  end if;
  if not exists (select 1 from public.child_vocab_progress where child_id = v_child_auth and vocabulary_id = v_vocab_id)
    or not exists (select 1 from public.child_grammar_progress where child_id = v_child_auth and grammar_id = v_grammar_id)
    or not exists (select 1 from public.child_weekly_learning_snapshots where child_id = v_child_auth and material_id = v_material_id)
    or not exists (select 1 from public.child_learning_state where child_id = v_child_auth and jsonb_array_length(compact_weekly_history) >= 1) then
    raise exception 'Week 1 learning memory / snapshot not populated';
  end if;

  -- Idempotency check
  update public.child_profiles set school_progress = 'Unit 2' where child_id = v_child_auth;
  v_material_id_2 := private_generation.materialize_golden_week1_for_child(v_child_auth, v_job_id);
  if v_material_id_2 <> v_material_id or (select count(*) from public.materials where child_id = v_child_auth) <> 1 then
    raise exception 'golden week 1 materialization is not idempotent';
  end if;

  -- 7. Entitlement boundary & Week 2 continuity
  insert into public.student_material_submissions(material_id, child_id, answers, self_check, results, submitted_at)
  values (v_material_id, v_child_auth, '{}'::jsonb, '[]'::jsonb, '[]'::jsonb, now());

  perform set_config('request.jwt.claim.sub', v_parent_auth::text, true);
  begin
    perform public.request_next_after_student_submission(v_material_id);
    raise exception 'unpaid child allowed to request Week 2 after golden week 1';
  exception when raise_exception then
    if sqlerrm <> 'ACTIVE_ENTITLEMENT_REQUIRED' then raise; end if;
  end;

  v_next_res := public.submit_feedback_and_request_next_material(v_child_auth, v_material_id, 3::smallint, 100);
  if v_next_res ->> 'reason' <> 'SUBSCRIPTION_REQUIRED' then
    raise exception 'unexpected paper feedback response for unpaid child: %', v_next_res;
  end if;

  -- 8. PDF download boundary (owner student ready, owner parent ready after submission, non-owner denied)
  v_pdf := public.request_material_pdf(v_material_id, 'student', false);
  if v_pdf ->> 'state' <> 'ready' or v_pdf ->> 'path' <> 'golden-week1/g9-challenge-acg_tech-v1/student.pdf' then
    raise exception 'unexpected owner student PDF artifact: %', v_pdf;
  end if;
  v_pdf := public.request_material_pdf(v_material_id, 'parent', false);
  if v_pdf ->> 'state' <> 'ready' or v_pdf ->> 'path' <> 'golden-week1/g9-challenge-acg_tech-v1/parent-answer.pdf' then
    raise exception 'unexpected owner parent PDF artifact: %', v_pdf;
  end if;

  perform set_config('request.jwt.claim.sub', v_parent_other::text, true);
  begin
    perform public.request_material_pdf(v_material_id, 'student', false);
    raise exception 'non-owner allowed to request golden PDF';
  exception when sqlstate '42501' then
    null;
  end;

  -- Upgrade to paid subscription and verify Week 2 request + generation context continuity
  perform set_config('request.jwt.claim.sub', v_parent_auth::text, true);
  update public.subscriptions
  set provider = 'paddle', status = 'active', current_period_end = now() + interval '1 month'
  where child_id = v_child_auth;

  v_next_res := public.request_next_after_student_submission(v_material_id);
  if v_next_res ->> 'requested' <> 'true' then
    raise exception 'paid Week 2 request failed: %', v_next_res;
  end if;
  v_next_job_id := (v_next_res ->> 'jobId')::uuid;
  update public.generation_jobs set scheduled_for = now() - interval '1 minute' where id = v_next_job_id;
  if not exists (select 1 from private_generation.claim_due_generation_jobs('test-week2-author') j where j.id = v_next_job_id) then
    raise exception 'Week 2 job could not be claimed';
  end if;
  v_ctx := public.worker_generation_context(v_next_job_id, 'test-week2-author');
  if jsonb_array_length(coalesce(v_ctx #> '{learningState,compact_weekly_history}', '[]'::jsonb)) < 1
     or jsonb_array_length(coalesce(v_ctx -> 'recentDeliveryMemory', '[]'::jsonb)) < 1
     or coalesce((v_ctx #>> '{grammarCapsule,historicalCount}')::integer, 0) < 1
     or coalesce((v_ctx #>> '{vocabularyCapsule,historicalCount}')::integer, 0) < 1 then
    raise exception 'Week 2 generation context missing Week 1 memory: %', v_ctx;
  end if;

  -- 9. Live test-mode exclusion
  insert into public.children(id, parent_id, display_name, grade, grade_stage, is_active)
  values (v_child_testmode, v_parent_auth, 'TestMode Child', 7, 'grade_7', true);
  insert into public.generation_test_mode_sessions(child_id, is_enabled)
  values (v_child_testmode, true)
  on conflict (child_id) do update set is_enabled = true;
  update public.child_profiles
  set baseline_level = 'on-level',
      preferences = '{"schemaVersion":2,"interests":["遊戲"]}'::jsonb
  where child_id = v_child_testmode;

  if exists (select 1 from public.materials where child_id = v_child_testmode) then
    raise exception 'live test mode child was unexpectedly materialized by golden week 1';
  end if;

  -- 10. Expandable pool security checks
  if has_function_privilege('anon', 'public.worker_list_golden_week1_candidates(smallint,text)', 'execute')
    or has_function_privilege('authenticated', 'public.worker_list_golden_week1_candidates(smallint,text)', 'execute')
    or has_function_privilege('authenticated', 'public.worker_golden_week1_coverage_report()', 'execute')
    or has_function_privilege('authenticated', 'public.worker_set_onboarding_golden_route(text,text,text,text)', 'execute')
    or has_function_privilege('authenticated', 'private_generation.materialize_golden_week1_for_child_routed(uuid,uuid,text,text,text)', 'execute') then
    raise exception 'client privilege leak on expandable golden router RPCs';
  end if;

  -- 11. Unbounded pool + worker_upsert_golden_week1_template preserving usage_count
  perform public.worker_upsert_golden_week1_template(
    'g8-standard-minecraft-v1', 8::smallint, 'standard', 'acg_tech',
    'Minecraft Redstone Logic', array['Minecraft', '紅石', '遊戲'], 'Sandbox logic for G8', true,
    '3.0.0', '2.2.0', '2.3.0', '3.3.0', '2.3.0', 'rel_3.2.0',
    v_sample_source,
    'golden-week1/g8-standard-minecraft-v1/student.pdf',
    'golden-week1/g8-standard-minecraft-v1/parent-answer.pdf',
    repeat('b', 64)
  );
  perform public.worker_upsert_golden_week1_template(
    'g8-standard-anime-v1', 8::smallint, 'standard', 'acg_tech',
    'Anime Soundtracks & Storytelling', array['動漫', '動畫', '音樂'], 'Anime theme for G8', true,
    '3.0.0', '2.2.0', '2.3.0', '3.3.0', '2.3.0', 'rel_3.2.0',
    v_sample_source,
    'golden-week1/g8-standard-anime-v1/student.pdf',
    'golden-week1/g8-standard-anime-v1/parent-answer.pdf',
    repeat('c', 64)
  );

  -- Tag matching picks the exact tagged template inside the same (grade, level_tier, interest_cluster)
  v_matched := private_generation.match_golden_week1_template(8::smallint, 'on-level', '{"interests":["遊戲"],"favoriteGames":"Minecraft 紅石"}'::jsonb);
  if v_matched.slug <> 'g8-standard-minecraft-v1' then
    raise exception 'topic_tags matcher did not prefer minecraft packet: %', v_matched.slug;
  end if;

  v_matched := private_generation.match_golden_week1_template(8::smallint, 'on-level',
    '{"interests":["遊戲","音樂"],"favoriteGames":"Minecraft 紅石","dislikedTopics":"Minecraft"}'::jsonb);
  if v_matched.slug is distinct from 'g8-standard-anime-v1' then
    raise exception 'matcher ignored disliked topic: %', v_matched.slug;
  end if;

  -- worker_list_golden_week1_candidates returns sanitized candidate metadata without canonical_source
  declare
    v_catalog jsonb;
    v_coverage jsonb;
    v_routed_token text;
    v_routed_parent uuid := 'bb111111-1111-4111-8111-111111111115';
    v_routed_child uuid;
    v_fallback_token text;
    v_fallback_parent uuid := 'bb111111-1111-4111-8111-111111111116';
    v_fallback_child uuid;
  begin
    v_catalog := public.worker_list_golden_week1_candidates(8::smallint, 'on-level');
    if jsonb_array_length(v_catalog -> 'candidates') < 4 then
      raise exception 'expected >=4 active candidates in G8 standard pool, got %', v_catalog;
    end if;
    if (v_catalog -> 'candidates' -> 0) ? 'canonicalSource' or (v_catalog -> 'candidates' -> 0) ? 'canonical_source' then
      raise exception 'candidate catalog exposed canonical_source';
    end if;

    v_coverage := public.worker_golden_week1_coverage_report();
    if jsonb_array_length(v_coverage -> 'cells') <> 9 then
      raise exception 'coverage report expected 9 cells, got %', v_coverage;
    end if;

    -- 12. Pre-auth LLM classifier routing handoff + usage_count increment + upsert preservation
    v_routed_token := public.prepare_landing_onboarding(
      'golden-routed@example.invalid',
      jsonb_build_object(
        'displayName', 'Routed Student',
        'grade', 8,
        'gradeStage', 'grade_8',
        'baselineLevel', 'on-level',
        'weeklyMinutes', 45,
        'interests', jsonb_build_array('動漫與漫畫')
      ),
      '2026-12-20-v1', '2026-12-20-v1', 'anon-routed', 'sess-routed'
    );
    if not public.worker_set_onboarding_golden_route(v_routed_token, 'g8-standard-anime-v1', 'llm_classifier', 'matched anime interest') then
      raise exception 'worker_set_onboarding_golden_route returned false';
    end if;
    insert into auth.users(id, email) values (v_routed_parent, 'golden-routed@example.invalid');
    insert into public.profiles(id, display_name) values (v_routed_parent, 'Routed Parent') on conflict (id) do nothing;
    perform public.activate_landing_onboarding(v_routed_token);

    select id into v_routed_child from public.children where parent_id = v_routed_parent limit 1;
    if not exists (
      select 1 from public.materials m
      where m.child_id = v_routed_child
        and m.model_name = 'golden-week1-template:g8-standard-anime-v1'
        and m.generation_summary ->> 'routingMethod' = 'llm_classifier'
        and m.generation_summary ->> 'routingReason' = 'matched anime interest'
        and m.generation_summary ->> 'title' = 'Golden Week 1 Calibration Title'
        and m.generation_summary ->> 'theme' = 'Golden Week 1 Calibration Reading'
        and (m.generation_summary ->> 'weekNumber')::integer = 1
        and m.generation_summary ->> 'learningFocus' = '閱讀細節理解與基礎句型校準'
        and m.generation_summary ->> 'publicationPath' = 'golden_week1'
        and jsonb_array_length(m.generation_summary -> 'personalizationReasons') = 2
        and nullif(trim(m.generation_summary ->> 'learningAdjustmentSummary'), '') is not null
    ) then
      raise exception 'LLM-routed onboarding did not materialize expected slug/summary metadata';
    end if;

    v_coverage := public.worker_golden_week1_coverage_report();
    if coalesce((v_coverage -> 'routingStats30d' ->> 'total')::integer, 0) < 1
      or coalesce((v_coverage -> 'routingStats30d' -> 'byMethod' ->> 'llm_classifier')::integer, 0) < 1
      or (v_coverage -> 'routingStats30d' ->> 'llmClassifierRate') is null then
      raise exception 'coverage report missing routingStats30d telemetry after routed materialization: %', v_coverage;
    end if;

    if (select usage_count from private_generation.golden_week1_templates where slug = 'g8-standard-anime-v1') <> 1 then
      raise exception 'usage_count was not incremented';
    end if;

    -- Re-upsert preserves usage_count
    perform public.worker_upsert_golden_week1_template(
      'g8-standard-anime-v1', 8::smallint, 'standard', 'acg_tech',
      'Anime Soundtracks & Storytelling (Updated)', array['動漫', '動畫', '音樂'], 'Anime theme for G8', true,
      '3.0.0', '2.2.0', '2.3.0', '3.3.0', '2.3.0', 'rel_3.2.0',
      v_sample_source,
      'golden-week1/g8-standard-anime-v1/student.pdf',
      'golden-week1/g8-standard-anime-v1/parent-answer.pdf',
      repeat('d', 64)
    );
    if (select usage_count from private_generation.golden_week1_templates where slug = 'g8-standard-anime-v1') <> 1 then
      raise exception 'upsert reset usage_count';
    end if;

    -- 13. Cross-grade safety rail: G9 slug staged for G7 child falls back to G7 deterministic match
    v_fallback_token := public.prepare_landing_onboarding(
      'golden-fallback@example.invalid',
      jsonb_build_object(
        'displayName', 'Fallback Student',
        'grade', 7,
        'gradeStage', 'grade_7',
        'baselineLevel', 'on-level',
        'weeklyMinutes', 45,
        'interests', jsonb_build_array('遊戲')
      ),
      '2026-12-20-v1', '2026-12-20-v1', 'anon-fallback', 'sess-fallback'
    );
    perform public.worker_set_onboarding_golden_route(v_fallback_token, 'g9-challenge-acg_tech-v1', 'llm_classifier', 'wrong grade');
    insert into auth.users(id, email) values (v_fallback_parent, 'golden-fallback@example.invalid');
    insert into public.profiles(id, display_name) values (v_fallback_parent, 'Fallback Parent') on conflict (id) do nothing;
    perform public.activate_landing_onboarding(v_fallback_token);

    select id into v_fallback_child from public.children where parent_id = v_fallback_parent limit 1;
    if not exists (
      select 1 from public.materials m
      where m.child_id = v_fallback_child
        and m.model_name = 'golden-week1-template:g7-standard-acg_tech-v1'
        and m.generation_summary ->> 'routingMethod' = 'deterministic_fallback'
    ) then
      raise exception 'cross-grade safety rail failed to fall back to G7 template';
    end if;
  end;
end $$;
rollback;
