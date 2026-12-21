begin;

do $$
declare
  v_parent_a uuid := '00000000-0000-0000-0000-000000035a01';
  v_parent_b uuid := '00000000-0000-0000-0000-000000035b02';
  v_child_a uuid := '00000000-0000-0000-0000-000000035c01';
  v_mat_1 uuid := '00000000-0000-0000-0000-000000035d01';
  v_mat_2 uuid := '00000000-0000-0000-0000-000000035d02';
  v_mat_3 uuid := '00000000-0000-0000-0000-000000035d03';
  v_res jsonb;
  v_jobs_before integer;
  v_jobs_after integer;
  v_blocked boolean;
begin
  insert into auth.users (id, email, raw_user_meta_data)
  values
    (v_parent_a, 'serial-a@example.com', '{"display_name":"Serial A"}'::jsonb),
    (v_parent_b, 'serial-b@example.com', '{"display_name":"Serial B"}'::jsonb);

  insert into public.children (id, parent_id, display_name, grade_stage, grade)
  values (v_child_a, v_parent_a, 'Ming', 'grade_8', 8);

  -- Partial unique index: only one active arc per child.
  insert into public.child_serial_arcs (child_id, status, title_zh, current_episode)
  values (v_child_a, 'active', 'Arc One', 1);

  v_blocked := false;
  begin
    insert into public.child_serial_arcs (child_id, status, title_zh, current_episode)
    values (v_child_a, 'active', 'Arc Duplicate', 1);
  exception when unique_violation then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'Expected partial unique index to block second active arc for same child';
  end if;

  -- Clean up test arc before lifecycle assertions.
  delete from public.child_serial_arcs where child_id = v_child_a;

  -- Parent sets reading_mode = 'serial'.
  perform set_config('request.jwt.claims', json_build_object('sub', v_parent_a, 'role', 'authenticated')::text, true);
  v_res := public.set_child_reading_mode(v_child_a, 'serial');
  if (v_res->>'readingMode') <> 'serial' then
    raise exception 'Expected readingMode=serial, got %', v_res;
  end if;

  -- Exam Sprint (0..14 days) overrides serial mode without abandoning arc.
  update public.children
    set upcoming_exam_date = current_date + 7
  where id = v_child_a;

  v_res := public.worker_get_child_serial_context(v_child_a);
  if (v_res->>'examSprintPaused')::boolean is not true or (v_res->>'active')::boolean is not false then
    raise exception 'Expected exam sprint to pause serial mode, got %', v_res;
  end if;

  -- Clear exam date so serial resumes.
  update public.children
    set upcoming_exam_date = null
  where id = v_child_a;

  v_res := public.worker_get_child_serial_context(v_child_a);
  if (v_res->>'active')::boolean is not true or (v_res->>'nextEpisodeNumber')::integer <> 1 then
    raise exception 'Expected active serial starting at EP.01, got %', v_res;
  end if;

  -- Seed EP.01 material with valid serialEpisode payload.
  insert into public.materials (id, child_id, material_week, revision, rule_version, input_snapshot, student_pdf_path, parent_answer_pdf_path, canonical_source)
  values (
    v_mat_1,
    v_child_a,
    current_date,
    1, 'test', '{}', 'student-1.pdf', 'parent-1.pdf',
    jsonb_build_object(
      'metadata', jsonb_build_object('schemaVersion', '2.8.0', 'weekNumber', 1, 'title', 'EP1'),
      'studentLesson', jsonb_build_object(
        'serialEpisode', jsonb_build_object(
          'arcId', 'arc-001',
          'arcTitleZh', 'NBA 季後賽科學解密',
          'episodeNumber', 1,
          'totalEpisodes', 3,
          'cliffhangerZh', '教練在白板畫出兩種戰術，下一集你決定先揭曉哪一個！',
          'nextChoices', jsonb_build_array(
            jsonb_build_object('id', 'choice-a', 'labelZh', '揭曉投籃弧線秘密', 'teaserZh', '物理角度怎麼影響命中率？', 'knowledgeAngleHint', 'parabola'),
            jsonb_build_object('id', 'choice-b', 'labelZh', '揭曉體能恢復秘密', 'teaserZh', '中場休息五分鐘大腦怎麼重置？', 'knowledgeAngleHint', 'recovery')
          ),
          'continuityUpdateZh', '球隊剛完成第一場數據分析。'
        )
      )
    )
  );

  -- Worker advances arc after EP.01 completes.
  v_res := public.worker_advance_child_serial_arc(v_child_a, v_mat_1, 'NBA 季後賽科學解密', 1, '球隊剛完成第一場數據分析。');
  if (v_res->>'currentEpisode')::integer <> 1 or (v_res->>'status') <> 'active' then
    raise exception 'Expected active arc at EP.01, got %', v_res;
  end if;

  -- Idempotency check on worker_advance_child_serial_arc.
  v_res := public.worker_advance_child_serial_arc(v_child_a, v_mat_1, 'NBA 季後賽科學解密', 1, '球隊剛完成第一場數據分析。');
  if (v_res->>'idempotent')::boolean is not true then
    raise exception 'Expected duplicate advance to be idempotent, got %', v_res;
  end if;

  -- Choice save rejected before material is submitted.
  perform set_config('request.jwt.claims', json_build_object('sub', v_parent_a, 'role', 'authenticated')::text, true);
  v_blocked := false;
  begin
    perform public.save_serial_episode_choice(v_mat_1, 'choice-a');
  exception when others then
    v_blocked := (sqlerrm like '%MATERIAL_NOT_SUBMITTED%');
  end;
  if not v_blocked then
    raise exception 'Expected save_serial_episode_choice to reject unsubmitted material';
  end if;

  -- Submit material and save choice (idempotently, and verify zero jobs created).
  insert into public.student_material_submissions (material_id, child_id, answers, self_check, results)
  values (v_mat_1, v_child_a, '{}'::jsonb, '[]'::jsonb, '[]'::jsonb);

  select count(*) into v_jobs_before from public.generation_jobs where child_id = v_child_a;
  v_res := public.save_serial_episode_choice(v_mat_1, 'choice-a');
  v_res := public.save_serial_episode_choice(v_mat_1, 'choice-b');
  select count(*) into v_jobs_after from public.generation_jobs where child_id = v_child_a;

  if v_jobs_after <> v_jobs_before then
    raise exception 'save_serial_episode_choice must NEVER enqueue a generation job';
  end if;
  if (v_res->>'selectedChoiceId') <> 'choice-b' then
    raise exception 'Expected latest choice-b to be saved, got %', v_res;
  end if;

  -- Ownership check: parent_b cannot save choice for parent_a's material.
  perform set_config('request.jwt.claims', json_build_object('sub', v_parent_b, 'role', 'authenticated')::text, true);
  v_blocked := false;
  begin
    perform public.save_serial_episode_choice(v_mat_1, 'choice-a');
  exception when others then
    v_blocked := (sqlerrm like '%MATERIAL_NOT_FOUND%');
  end;
  if not v_blocked then
    raise exception 'Expected parent_b to be blocked from saving choice on parent_a material';
  end if;

  -- EP.02 consumes pending choice and clears it; EP.03 marks arc completed.
  insert into public.materials (id, child_id, material_week, revision, rule_version, input_snapshot, student_pdf_path, parent_answer_pdf_path, canonical_source)
  values (v_mat_2, v_child_a, current_date + 7, 1, 'test', '{}', 'student-2.pdf', 'parent-2.pdf', '{}'::jsonb),
         (v_mat_3, v_child_a, current_date + 14, 1, 'test', '{}', 'student-3.pdf', 'parent-3.pdf', '{}'::jsonb);

  v_res := public.worker_advance_child_serial_arc(v_child_a, v_mat_2, 'NBA 季後賽科學解密', 2, '完成了體能恢復實驗。');
  if (v_res->>'currentEpisode')::integer <> 2 or (v_res->>'status') <> 'active' then
    raise exception 'Expected active arc at EP.02, got %', v_res;
  end if;

  v_res := public.worker_advance_child_serial_arc(v_child_a, v_mat_3, 'NBA 季後賽科學解密', 3, '三集連載圓滿完結。');
  if (v_res->>'currentEpisode')::integer <> 3 or (v_res->>'status') <> 'completed' then
    raise exception 'Expected completed arc at EP.03, got %', v_res;
  end if;
end;
$$;

rollback;
