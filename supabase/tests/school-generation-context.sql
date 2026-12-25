begin;

do $$
declare
  v_parent_id uuid := '00000000-0000-0000-0000-00000000c001';
  v_child_id uuid := '00000000-0000-0000-0000-00000000c002';
  v_school_id uuid;
  v_term_id uuid;
  v_exam_id uuid;
  v_today date := (now() at time zone 'Asia/Taipei')::date;
  v_ctx jsonb;
begin
  insert into auth.users (id, raw_user_meta_data)
  values (v_parent_id, '{"display_name":"School Context Parent"}'::jsonb);

  insert into public.children (id, parent_id, display_name, grade, grade_stage, textbook_version)
  values (v_child_id, v_parent_id, 'Context Child', 8, 'grade_8', '南一');

  insert into public.schools (
    moe_code, name, school_type, city, official_url, moe_academic_year, verification_status
  ) values (
    '999001', '測試隱私不外洩國民中學', 'junior_high', '臺北市', 'https://secret-school.example.edu.tw', 115, 'verified'
  ) returning id into v_school_id;

  insert into public.school_terms (school_id, academic_year, semester, calendar_status)
  values (v_school_id, 115, 1, 'verified')
  returning id into v_term_id;

  insert into public.school_exam_events (
    school_term_id, school_id, exam_code, exam_label, applicable_grades,
    start_date, end_date, english_exam_date, status
  ) values (
    v_term_id, v_school_id, 'exam_1', '第一次段考', '{8}',
    v_today + 7, v_today + 8, v_today + 8, 'verified'
  ) returning id into v_exam_id;

  insert into public.child_school_profiles (child_id, school_id, academic_year, semester, selection_status)
  values (v_child_id, v_school_id, 115, 1, 'selected');

  -- 1. Unconfirmed school exam must NOT enter exam_sprint
  select private_generation.resolve_child_school_context(
    v_child_id, 8::smallint, '南一', null, null, null
  ) into v_ctx;

  if (v_ctx -> 'exam' ->> 'mode') <> 'normal' then
    raise exception 'unconfirmed school exam should not activate exam_sprint, got %', v_ctx;
  end if;

  -- 2. Confirm textbook & exam -> activates exam_sprint with zero PII/school identity
  insert into public.child_school_confirmations (
    child_id, item_kind, target_id, source_revision, decision, confirmed_payload
  ) values
    (v_child_id, 'textbook', gen_random_uuid(), 1, 'confirmed', '{"publisher":"康軒"}'::jsonb),
    (v_child_id, 'exam_event', v_exam_id, 1, 'confirmed', '{"scopeUnitCodes":["U1","U2"]}'::jsonb);

  select private_generation.resolve_child_school_context(
    v_child_id, 8::smallint, '南一', null, null, null
  ) into v_ctx;

  if (v_ctx -> 'textbook' ->> 'publisher') <> '康軒' then
    raise exception 'expected confirmed publisher 康軒, got %', v_ctx;
  end if;
  if (v_ctx -> 'exam' ->> 'mode') <> 'exam_sprint' then
    raise exception 'expected exam_sprint mode, got %', v_ctx;
  end if;
  if (v_ctx -> 'exam' ->> 'daysUntil')::integer <> 8 then
    raise exception 'expected daysUntil = 8, got %', v_ctx;
  end if;
  if v_ctx::text like '%測試隱私不外洩%' or v_ctx::text like '%secret-school%' or v_ctx::text like '%' || v_school_id::text || '%' or v_ctx::text like '%' || v_child_id::text || '%' then
    raise exception 'schoolContext leaked school identity or child_id: %', v_ctx;
  end if;
end $$;

rollback;
