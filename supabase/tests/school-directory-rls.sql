begin;

do $$
declare
  v_parent_a uuid := '00000000-0000-0000-0000-00000000a001';
  v_parent_b uuid := '00000000-0000-0000-0000-00000000b001';
  v_child_a uuid := '00000000-0000-0000-0000-00000000a002';
  v_school_id uuid;
  v_term_id uuid;
  v_exam_id uuid;
  v_count integer;
  v_summary jsonb;
  v_list jsonb;
  v_blocked boolean := false;
begin
  -- Create two isolated parents and one child under Parent A
  insert into auth.users (id, raw_user_meta_data)
  values
    (v_parent_a, '{"display_name":"Parent A"}'::jsonb),
    (v_parent_b, '{"display_name":"Parent B"}'::jsonb);

  insert into public.children (id, parent_id, display_name, grade)
  values (v_child_a, v_parent_a, 'Child A', 7);

  -- 1. Leading-zero MOE code preservation & uniqueness
  insert into public.schools (
    moe_code, name, short_name, school_type, ownership, city, district,
    official_url, url_status, operating_status, moe_academic_year, verification_status, last_verified_at
  ) values (
    '014569', '新北市立新莊國民中學', '新莊國中', 'junior_high', 'public', '新北市', '新莊區',
    'https://www.hcjh.ntpc.edu.tw', 'valid', 'active', 114, 'verified', now()
  )
  returning id into v_school_id;

  if (select moe_code from public.schools where id = v_school_id) <> '014569' then
    raise exception 'leading zero in moe_code was not preserved';
  end if;

  begin
    insert into public.schools (
      moe_code, name, school_type, city, moe_academic_year
    ) values (
      '014569', 'Duplicate School', 'junior_high', '新北市', 114
    );
  exception when unique_violation then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'duplicate moe_code should be rejected';
  end if;

  insert into public.school_terms (school_id, academic_year, semester, calendar_status)
  values (v_school_id, 115, 1, 'verified')
  returning id into v_term_id;

  insert into public.school_exam_events (
    school_term_id, school_id, exam_code, exam_label, applicable_grades, start_date, end_date, english_exam_date, status
  ) values (
    v_term_id, v_school_id, 'exam_1', '第一次段考', '{7,8,9}', '2026-10-13', '2026-10-14', '2026-10-14', 'verified'
  )
  returning id into v_exam_id;

  insert into public.school_exam_scopes (
    exam_event_id, school_id, grade, subject, unit_codes, status
  ) values (
    v_exam_id, v_school_id, 7, 'english', '{U1,U2}', 'verified'
  );

  insert into public.school_textbook_adoptions (
    school_id, academic_year, semester, grade, subject, publisher, status
  ) values (
    v_school_id, 115, 1, 7, 'english', '康軒', 'verified'
  );

  -- 2. anon role checks: can read schools and coverage RPCs, cannot mutate schools or read private tables
  perform set_config('role', 'anon', true);

  select count(*) into v_count from public.schools where moe_code = '014569';
  if v_count <> 1 then
    raise exception 'anon should be able to read public.schools';
  end if;

  v_blocked := false;
  begin
    insert into public.schools (moe_code, name, school_type, city, moe_academic_year)
    values ('099999', 'Unauthorized School', 'junior_high', '臺北市', 114);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'anon must not be able to insert into public.schools';
  end if;

  v_blocked := false;
  begin
    execute 'select count(*) from public.school_collection_runs' into v_count;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  if not v_blocked and v_count <> 0 then
    raise exception 'anon must not read school_collection_runs';
  end if;

  v_blocked := false;
  begin
    select count(*) into v_count from public.child_school_profiles;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  if not v_blocked and v_count <> 0 then
    raise exception 'anon must not read child_school_profiles';
  end if;

  select public.get_public_school_coverage_summary(115, 1::smallint) into v_summary;
  if (v_summary -> 'metrics' -> 'schoolVerification' ->> 'numerator')::integer < 1 then
    raise exception 'get_public_school_coverage_summary did not count verified school';
  end if;
  if v_summary::text like '%' || v_child_a::text || '%' or v_summary::text like '%Child A%' then
    raise exception 'public coverage summary leaked child identity';
  end if;

  select public.list_public_school_coverage('新北市', '新莊', null, 20, 0) into v_list;
  if (v_list ->> 'total')::integer < 1 then
    raise exception 'list_public_school_coverage did not return matching school';
  end if;
  if v_list::text like '%' || v_child_a::text || '%' or v_list::text like '%Child A%' then
    raise exception 'list_public_school_coverage leaked child identity';
  end if;

  -- 3. Parent A can manage own child_school_profiles, confirmations, and missing reports
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_parent_a::text, 'role', 'authenticated')::text, true);

  insert into public.child_school_profiles (child_id, school_id, academic_year, semester, selection_status)
  values (v_child_a, v_school_id, 115, 1, 'selected');

  insert into public.child_school_confirmations (child_id, item_kind, target_id, source_revision, decision, confirmed_payload)
  values (v_child_a, 'exam_event', v_exam_id, 1, 'confirmed', '{"exam_code":"exam_1"}'::jsonb);

  insert into public.school_missing_reports (parent_id, reported_city, reported_school_name)
  values (v_parent_a, '臺北市', '測試回報國中');

  select count(*) into v_count from public.child_school_profiles where child_id = v_child_a;
  if v_count <> 1 then
    raise exception 'Parent A should read own child_school_profiles';
  end if;

  -- 4. Parent B cannot read or mutate Parent A's rows
  perform set_config('request.jwt.claims', json_build_object('sub', v_parent_b::text, 'role', 'authenticated')::text, true);

  select count(*) into v_count from public.child_school_profiles where child_id = v_child_a;
  if v_count <> 0 then
    raise exception 'Parent B must not read Parent A child_school_profiles';
  end if;

  select count(*) into v_count from public.child_school_confirmations where child_id = v_child_a;
  if v_count <> 0 then
    raise exception 'Parent B must not read Parent A child_school_confirmations';
  end if;

  select count(*) into v_count from public.school_missing_reports where parent_id = v_parent_a;
  if v_count <> 0 then
    raise exception 'Parent B must not read Parent A school_missing_reports';
  end if;

  v_blocked := false;
  begin
    insert into public.child_school_profiles (child_id, school_id, academic_year, semester, selection_status)
    values (v_child_a, v_school_id, 115, 1, 'selected')
    on conflict (child_id) do update set selection_status = 'skipped';
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'Parent B must not mutate Parent A child_school_profiles';
  end if;

  perform set_config('role', 'postgres', true);
end $$;

rollback;
