-- M1: Taiwan junior high school directory, verification records, parent school profiles,
-- and public coverage aggregation RPCs.

create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  moe_code text not null unique,
  name text not null,
  short_name text,
  school_type text not null check (school_type in ('junior_high', 'affiliated_junior_high')),
  ownership text not null default 'public' check (ownership in ('public', 'private', 'national', 'unknown')),
  city text not null,
  district text,
  address text,
  phone text,
  official_url text,
  url_status text not null default 'unverified' check (url_status in ('valid', 'unreachable', 'missing', 'unverified')),
  operating_status text not null default 'active' check (operating_status in ('active', 'closed', 'merged', 'suspended')),
  moe_academic_year integer not null,
  verification_status text not null default 'pending' check (verification_status in ('verified', 'partial', 'pending', 'unreachable', 'conflict', 'missing')),
  last_verified_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.school_sources (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  source_kind text not null check (source_kind in ('moe_directory', 'calendar', 'exam_schedule', 'exam_scope', 'textbook_adoption', 'correction_notice', 'other')),
  title text,
  source_url text not null,
  published_date date,
  content_hash text,
  mime_type text,
  evidence_storage_path text,
  http_status integer,
  checked_at timestamptz not null default now(),
  status text not null default 'active' check (status in ('active', 'superseded', 'broken', 'parse_failed')),
  unique (school_id, source_url)
);

create table if not exists public.school_terms (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  academic_year integer not null,
  semester smallint not null check (semester in (1, 2)),
  calendar_status text not null default 'missing' check (calendar_status in ('verified', 'pending', 'conflict', 'missing')),
  calendar_version integer not null default 1,
  term_start_date date,
  term_end_date date,
  source_id uuid references public.school_sources(id) on delete set null,
  last_checked_at timestamptz,
  unique (school_id, academic_year, semester)
);

create table if not exists public.school_exam_events (
  id uuid primary key default gen_random_uuid(),
  school_term_id uuid not null references public.school_terms(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  exam_code text not null,
  exam_label text not null,
  applicable_grades smallint[] not null default '{7,8,9}',
  start_date date not null,
  end_date date not null,
  english_exam_date date,
  status text not null default 'verified' check (status in ('verified', 'pending', 'conflict', 'cancelled')),
  revision integer not null default 1,
  source_id uuid references public.school_sources(id) on delete set null,
  updated_at timestamptz not null default now(),
  check (end_date >= start_date),
  check (english_exam_date is null or (english_exam_date >= start_date and english_exam_date <= end_date))
);

create table if not exists public.school_exam_scopes (
  id uuid primary key default gen_random_uuid(),
  exam_event_id uuid not null references public.school_exam_events(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  grade smallint not null check (grade in (7, 8, 9)),
  subject text not null default 'english',
  unit_codes text[] not null default '{}',
  raw_scope_text text,
  page_range text,
  supplemental_notes text,
  status text not null default 'verified' check (status in ('verified', 'pending', 'conflict', 'missing')),
  revision integer not null default 1,
  source_id uuid references public.school_sources(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (exam_event_id, grade, subject)
);

create table if not exists public.school_textbook_adoptions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  academic_year integer not null,
  semester smallint check (semester in (1, 2)),
  grade smallint not null check (grade in (7, 8, 9)),
  subject text not null default 'english',
  publisher text not null,
  edition text,
  status text not null default 'verified' check (status in ('verified', 'pending', 'conflict', 'missing')),
  source_id uuid references public.school_sources(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique nulls not distinct (school_id, academic_year, semester, grade, subject)
);

create table if not exists public.school_collection_runs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete cascade,
  run_kind text not null check (run_kind in ('moe_sync', 'term_batch', 'incremental_check', 'exam_window_check', 'manual_audit')),
  status text not null check (status in ('running', 'succeeded', 'partial', 'failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  failure_reason text,
  metrics jsonb not null default '{}'::jsonb
);

create table if not exists public.school_missing_reports (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references auth.users(id) on delete cascade,
  reported_city text not null,
  reported_school_name text not null,
  reported_district text,
  notes text,
  status text not null default 'open' check (status in ('open', 'matched', 'resolved', 'dismissed')),
  matched_school_id uuid references public.schools(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.child_school_profiles (
  child_id uuid primary key references public.children(id) on delete cascade,
  school_id uuid references public.schools(id) on delete set null,
  academic_year integer,
  semester smallint check (semester in (1, 2)),
  selection_status text not null default 'unselected' check (selection_status in ('selected', 'not_found', 'skipped', 'unselected')),
  manual_textbook_override text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.child_school_confirmations (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children(id) on delete cascade,
  item_kind text not null check (item_kind in ('textbook', 'exam_event', 'exam_scope')),
  target_id uuid,
  source_revision integer not null default 1,
  decision text not null check (decision in ('confirmed', 'dismissed', 'overridden')),
  confirmed_payload jsonb not null default '{}'::jsonb,
  confirmed_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_schools_city_status
  on public.schools (city, operating_status);

create index if not exists idx_schools_name
  on public.schools (name);

create index if not exists idx_school_terms_school_year_sem
  on public.school_terms (school_id, academic_year, semester);

create index if not exists idx_school_exam_events_school_start
  on public.school_exam_events (school_id, start_date);

create index if not exists idx_school_textbook_adoptions_school_year_grade
  on public.school_textbook_adoptions (school_id, academic_year, grade);

create index if not exists idx_child_school_confirmations_child_kind
  on public.child_school_confirmations (child_id, item_kind);

-- Enable RLS on every table
alter table public.schools enable row level security;
alter table public.school_sources enable row level security;
alter table public.school_terms enable row level security;
alter table public.school_exam_events enable row level security;
alter table public.school_exam_scopes enable row level security;
alter table public.school_textbook_adoptions enable row level security;
alter table public.school_collection_runs enable row level security;
alter table public.school_missing_reports enable row level security;
alter table public.child_school_profiles enable row level security;
alter table public.child_school_confirmations enable row level security;

-- Shared public-read school tables (writes restricted to service_role)
create policy schools_public_select
  on public.schools for select
  to anon, authenticated
  using (true);

create policy school_sources_public_select
  on public.school_sources for select
  to anon, authenticated
  using (true);

create policy school_terms_public_select
  on public.school_terms for select
  to anon, authenticated
  using (true);

create policy school_exam_events_public_select
  on public.school_exam_events for select
  to anon, authenticated
  using (true);

create policy school_exam_scopes_public_select
  on public.school_exam_scopes for select
  to anon, authenticated
  using (true);

create policy school_textbook_adoptions_public_select
  on public.school_textbook_adoptions for select
  to anon, authenticated
  using (true);

-- Parent-owned private tables
create policy school_missing_reports_owner_select
  on public.school_missing_reports for select
  to authenticated
  using (parent_id = (select auth.uid()));

create policy school_missing_reports_owner_insert
  on public.school_missing_reports for insert
  to authenticated
  with check (parent_id = (select auth.uid()));

create policy child_school_profiles_owner_select
  on public.child_school_profiles for select
  to authenticated
  using (exists (
    select 1 from public.children
    where children.id = child_school_profiles.child_id
      and children.parent_id = (select auth.uid())
  ));

create policy child_school_profiles_owner_insert
  on public.child_school_profiles for insert
  to authenticated
  with check (exists (
    select 1 from public.children
    where children.id = child_school_profiles.child_id
      and children.parent_id = (select auth.uid())
  ));

create policy child_school_profiles_owner_update
  on public.child_school_profiles for update
  to authenticated
  using (exists (
    select 1 from public.children
    where children.id = child_school_profiles.child_id
      and children.parent_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.children
    where children.id = child_school_profiles.child_id
      and children.parent_id = (select auth.uid())
  ));

create policy child_school_profiles_owner_delete
  on public.child_school_profiles for delete
  to authenticated
  using (exists (
    select 1 from public.children
    where children.id = child_school_profiles.child_id
      and children.parent_id = (select auth.uid())
  ));

create policy child_school_confirmations_owner_select
  on public.child_school_confirmations for select
  to authenticated
  using (exists (
    select 1 from public.children
    where children.id = child_school_confirmations.child_id
      and children.parent_id = (select auth.uid())
  ));

create policy child_school_confirmations_owner_insert
  on public.child_school_confirmations for insert
  to authenticated
  with check (exists (
    select 1 from public.children
    where children.id = child_school_confirmations.child_id
      and children.parent_id = (select auth.uid())
  ));

create policy child_school_confirmations_owner_update
  on public.child_school_confirmations for update
  to authenticated
  using (exists (
    select 1 from public.children
    where children.id = child_school_confirmations.child_id
      and children.parent_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.children
    where children.id = child_school_confirmations.child_id
      and children.parent_id = (select auth.uid())
  ));

create policy child_school_confirmations_owner_delete
  on public.child_school_confirmations for delete
  to authenticated
  using (exists (
    select 1 from public.children
    where children.id = child_school_confirmations.child_id
      and children.parent_id = (select auth.uid())
  ));

-- Explicit table grants (RLS policies enforce row-level access)
grant select on public.schools to anon, authenticated;
grant select on public.school_sources to anon, authenticated;
grant select on public.school_terms to anon, authenticated;
grant select on public.school_exam_events to anon, authenticated;
grant select on public.school_exam_scopes to anon, authenticated;
grant select on public.school_textbook_adoptions to anon, authenticated;

grant select, insert on public.school_missing_reports to authenticated;
grant select, insert, update, delete on public.child_school_profiles to authenticated;
grant select, insert, update, delete on public.child_school_confirmations to authenticated;

-- Public coverage summary RPC (never joins family/child/report tables)
create or replace function public.get_public_school_coverage_summary(
  p_academic_year integer default null,
  p_semester smallint default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_academic_year integer;
  v_semester smallint;
  v_total_active integer;
  v_checked_schools integer;
  v_valid_website integer;
  v_term_calendar integer;
  v_exam_grade_slots integer;
  v_textbook_grade_slots integer;
  v_verified_exam_events integer;
  v_exact_english_dates integer;
  v_scope_total_slots integer;
  v_scope_verified_slots integer;
  v_last_verified_at timestamptz;
  v_cities jsonb;
begin
  select
    coalesce(p_academic_year, (select max(academic_year) from public.school_terms)),
    coalesce(p_semester, (
      select max(semester)
      from public.school_terms
      where academic_year = coalesce(p_academic_year, (select max(academic_year) from public.school_terms))
    ))
  into v_academic_year, v_semester;

  with active_schools as (
    select s.id, s.city, s.url_status, s.verification_status, s.last_verified_at
    from public.schools s
    where s.operating_status = 'active'
  ),
  term_ok as (
    select distinct t.school_id
    from public.school_terms t
    where t.calendar_status = 'verified'
      and (v_academic_year is null or t.academic_year = v_academic_year)
      and (v_semester is null or t.semester = v_semester)
  ),
  exam_grade_ok as (
    select distinct e.school_id, g.grade
    from public.school_exam_events e
    join public.school_terms t on t.id = e.school_term_id
    cross join lateral unnest(e.applicable_grades) as g(grade)
    where e.status = 'verified'
      and g.grade in (7, 8, 9)
      and (v_academic_year is null or t.academic_year = v_academic_year)
      and (v_semester is null or t.semester = v_semester)
  ),
  textbook_grade_ok as (
    select distinct a.school_id, a.grade
    from public.school_textbook_adoptions a
    where a.status = 'verified'
      and a.subject = 'english'
      and a.grade in (7, 8, 9)
      and (v_academic_year is null or a.academic_year = v_academic_year)
      and (v_semester is null or a.semester is null or a.semester = v_semester)
  ),
  verified_events as (
    select e.id, e.school_id, e.english_exam_date, e.applicable_grades
    from public.school_exam_events e
    join public.school_terms t on t.id = e.school_term_id
    where e.status = 'verified'
      and (v_academic_year is null or t.academic_year = v_academic_year)
      and (v_semester is null or t.semester = v_semester)
  ),
  event_grade_slots as (
    select ve.id as exam_event_id, ve.school_id, g.grade
    from verified_events ve
    cross join lateral unnest(ve.applicable_grades) as g(grade)
    where g.grade in (7, 8, 9)
  ),
  scope_ok as (
    select distinct sc.exam_event_id, sc.grade
    from public.school_exam_scopes sc
    where sc.status = 'verified'
      and sc.subject = 'english'
      and cardinality(sc.unit_codes) > 0
  )
  select
    count(*)::integer,
    count(*) filter (where a.verification_status <> 'pending')::integer,
    count(*) filter (where a.url_status = 'valid')::integer,
    (select count(*)::integer from term_ok tok join active_schools a2 on a2.id = tok.school_id),
    (select count(*)::integer from exam_grade_ok eg join active_schools a2 on a2.id = eg.school_id),
    (select count(*)::integer from textbook_grade_ok tg join active_schools a2 on a2.id = tg.school_id),
    (select count(*)::integer from verified_events ve join active_schools a2 on a2.id = ve.school_id),
    (select count(*)::integer from verified_events ve join active_schools a2 on a2.id = ve.school_id where ve.english_exam_date is not null),
    (select count(*)::integer from event_grade_slots egs join active_schools a2 on a2.id = egs.school_id),
    (select count(*)::integer from event_grade_slots egs join active_schools a2 on a2.id = egs.school_id join scope_ok sok on sok.exam_event_id = egs.exam_event_id and sok.grade = egs.grade),
    max(a.last_verified_at)
  into
    v_total_active,
    v_checked_schools,
    v_valid_website,
    v_term_calendar,
    v_exam_grade_slots,
    v_textbook_grade_slots,
    v_verified_exam_events,
    v_exact_english_dates,
    v_scope_total_slots,
    v_scope_verified_slots,
    v_last_verified_at
  from active_schools a;

  with active_schools as (
    select s.id, s.city, s.url_status, s.verification_status
    from public.schools s
    where s.operating_status = 'active'
  ),
  term_ok as (
    select distinct t.school_id
    from public.school_terms t
    where t.calendar_status = 'verified'
      and (v_academic_year is null or t.academic_year = v_academic_year)
      and (v_semester is null or t.semester = v_semester)
  ),
  exam_grade_ok as (
    select distinct e.school_id, g.grade
    from public.school_exam_events e
    join public.school_terms t on t.id = e.school_term_id
    cross join lateral unnest(e.applicable_grades) as g(grade)
    where e.status = 'verified'
      and g.grade in (7, 8, 9)
      and (v_academic_year is null or t.academic_year = v_academic_year)
      and (v_semester is null or t.semester = v_semester)
  ),
  textbook_grade_ok as (
    select distinct a.school_id, a.grade
    from public.school_textbook_adoptions a
    where a.status = 'verified'
      and a.subject = 'english'
      and a.grade in (7, 8, 9)
      and (v_academic_year is null or a.academic_year = v_academic_year)
      and (v_semester is null or a.semester is null or a.semester = v_semester)
  ),
  city_exam_counts as (
    select s.city, count(*)::integer as cnt
    from exam_grade_ok eg
    join active_schools s on s.id = eg.school_id
    group by s.city
  ),
  city_textbook_counts as (
    select s.city, count(*)::integer as cnt
    from textbook_grade_ok tg
    join active_schools s on s.id = tg.school_id
    group by s.city
  ),
  city_term_counts as (
    select s.city, count(*)::integer as cnt
    from term_ok tok
    join active_schools s on s.id = tok.school_id
    group by s.city
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'city', c.city,
      'activeSchools', c.active_schools,
      'checkedSchools', c.checked_schools,
      'validWebsites', c.valid_websites,
      'verifiedCalendars', coalesce(ctc.cnt, 0),
      'verifiedExamGradeSlots', coalesce(cec.cnt, 0),
      'totalGradeSlots', c.active_schools * 3,
      'verifiedTextbookGradeSlots', coalesce(ctbc.cnt, 0)
    )
    order by c.active_schools desc, c.city asc
  ), '[]'::jsonb)
  into v_cities
  from (
    select
      a.city,
      count(*)::integer as active_schools,
      count(*) filter (where a.verification_status <> 'pending')::integer as checked_schools,
      count(*) filter (where a.url_status = 'valid')::integer as valid_websites
    from active_schools a
    group by a.city
  ) c
  left join city_term_counts ctc on ctc.city = c.city
  left join city_exam_counts cec on cec.city = c.city
  left join city_textbook_counts ctbc on ctbc.city = c.city;

  return jsonb_build_object(
    'academicYear', v_academic_year,
    'semester', v_semester,
    'lastVerifiedAt', v_last_verified_at,
    'metrics', jsonb_build_object(
      'schoolVerification', jsonb_build_object('numerator', coalesce(v_checked_schools, 0), 'denominator', coalesce(v_total_active, 0)),
      'validWebsite', jsonb_build_object('numerator', coalesce(v_valid_website, 0), 'denominator', coalesce(v_total_active, 0)),
      'termCalendar', jsonb_build_object('numerator', coalesce(v_term_calendar, 0), 'denominator', coalesce(v_total_active, 0)),
      'examDate', jsonb_build_object('numerator', coalesce(v_exam_grade_slots, 0), 'denominator', coalesce(v_total_active, 0) * 3),
      'englishTextbook', jsonb_build_object('numerator', coalesce(v_textbook_grade_slots, 0), 'denominator', coalesce(v_total_active, 0) * 3),
      'exactEnglishExamDate', jsonb_build_object('numerator', coalesce(v_exact_english_dates, 0), 'denominator', coalesce(v_verified_exam_events, 0)),
      'englishExamScope', jsonb_build_object('numerator', coalesce(v_scope_verified_slots, 0), 'denominator', coalesce(v_scope_total_slots, 0))
    ),
    'cities', v_cities
  );
end;
$$;

create or replace function public.list_public_school_coverage(
  p_city text default null,
  p_search text default null,
  p_status text default null,
  p_limit integer default 100,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 100), 250));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_city text := nullif(btrim(coalesce(p_city, '')), '');
  v_status text := nullif(btrim(coalesce(p_status, '')), '');
  v_total integer;
  v_rows jsonb;
begin
  with filtered as (
    select s.*
    from public.schools s
    where s.operating_status = 'active'
      and (v_city is null or s.city = v_city)
      and (v_status is null or s.verification_status = v_status)
      and (
        v_search is null
        or s.name ilike '%' || v_search || '%'
        or coalesce(s.short_name, '') ilike '%' || v_search || '%'
        or coalesce(s.district, '') ilike '%' || v_search || '%'
        or s.moe_code ilike '%' || v_search || '%'
      )
  )
  select count(*)::integer into v_total from filtered;

  with filtered as (
    select s.*
    from public.schools s
    where s.operating_status = 'active'
      and (v_city is null or s.city = v_city)
      and (v_status is null or s.verification_status = v_status)
      and (
        v_search is null
        or s.name ilike '%' || v_search || '%'
        or coalesce(s.short_name, '') ilike '%' || v_search || '%'
        or coalesce(s.district, '') ilike '%' || v_search || '%'
        or s.moe_code ilike '%' || v_search || '%'
      )
    order by s.city asc, s.district asc nulls last, s.name asc
    limit v_limit
    offset v_offset
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', f.id,
      'moeCode', f.moe_code,
      'name', f.name,
      'shortName', f.short_name,
      'schoolType', f.school_type,
      'city', f.city,
      'district', f.district,
      'officialUrl', f.official_url,
      'urlStatus', f.url_status,
      'verificationStatus', f.verification_status,
      'lastVerifiedAt', f.last_verified_at,
      'calendarStatus', coalesce((
        select t.calendar_status
        from public.school_terms t
        where t.school_id = f.id
        order by t.academic_year desc, t.semester desc
        limit 1
      ), 'missing'),
      'verifiedExamCount', (
        select count(*)::integer
        from public.school_exam_events e
        where e.school_id = f.id and e.status = 'verified'
      ),
      'verifiedTextbookGradeCount', (
        select count(distinct a.grade)::integer
        from public.school_textbook_adoptions a
        where a.school_id = f.id and a.status = 'verified' and a.subject = 'english'
      ),
      'verifiedScopeCount', (
        select count(*)::integer
        from public.school_exam_scopes sc
        where sc.school_id = f.id and sc.status = 'verified' and sc.subject = 'english' and cardinality(sc.unit_codes) > 0
      )
    )
  ), '[]'::jsonb)
  into v_rows
  from filtered f;

  return jsonb_build_object(
    'total', coalesce(v_total, 0),
    'limit', v_limit,
    'offset', v_offset,
    'schools', v_rows
  );
end;
$$;

revoke all on function public.get_public_school_coverage_summary(integer, smallint) from public;
grant execute on function public.get_public_school_coverage_summary(integer, smallint) to anon, authenticated;

revoke all on function public.list_public_school_coverage(text, text, text, integer, integer) from public;
grant execute on function public.list_public_school_coverage(text, text, text, integer, integer) to anon, authenticated;
