-- M0 + M4: Project exam sprint, serial context, and privacy-safe compact schoolContext
-- into immutable generation claim snapshots using Asia/Taipei calendar days.

create or replace function private_generation.resolve_child_school_context(
  p_child_id uuid,
  p_grade smallint,
  p_textbook_version text,
  p_upcoming_exam_date date,
  p_upcoming_exam_label text,
  p_upcoming_exam_scope text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, private_generation
as $$
declare
  v_today date := (now() at time zone 'Asia/Taipei')::date;
  v_publisher text := nullif(btrim(coalesce(p_textbook_version, '')), '');
  v_exam_date date := null;
  v_exam_label text := null;
  v_scope_units jsonb := '[]'::jsonb;
  v_scope_confirmed boolean := false;
  v_days_until integer := null;
  v_mode text := 'normal';
  v_conf_publisher text;
  v_conf_exam record;
begin
  -- 1. Confirmed / parent-overridden textbook publisher takes precedence
  select coalesce(
    nullif(btrim(c.confirmed_payload ->> 'overridePublisher'), ''),
    nullif(btrim(c.confirmed_payload ->> 'publisher'), '')
  )
  into v_conf_publisher
  from public.child_school_confirmations c
  where c.child_id = p_child_id
    and c.item_kind = 'textbook'
    and c.decision in ('confirmed', 'overridden')
  order by c.updated_at desc
  limit 1;

  if v_conf_publisher is not null then
    v_publisher := v_conf_publisher;
  end if;

  -- 2. Next active confirmed / overridden school exam event
  select
    coalesce(
      (c.confirmed_payload ->> 'overrideDate')::date,
      e.english_exam_date,
      e.start_date
    ) as effective_date,
    coalesce(
      nullif(btrim(c.confirmed_payload ->> 'overrideLabel'), ''),
      e.exam_label
    ) as exam_label,
    case
      when jsonb_typeof(c.confirmed_payload -> 'scopeUnitCodes') = 'array'
        and jsonb_array_length(c.confirmed_payload -> 'scopeUnitCodes') > 0
      then c.confirmed_payload -> 'scopeUnitCodes'
      else '[]'::jsonb
    end as scope_units
  into v_conf_exam
  from public.child_school_confirmations c
  join public.school_exam_events e on e.id = c.target_id
  where c.child_id = p_child_id
    and c.item_kind = 'exam_event'
    and c.decision in ('confirmed', 'overridden')
    and e.status <> 'cancelled'
    and coalesce((c.confirmed_payload ->> 'overrideDate')::date, e.english_exam_date, e.end_date) >= v_today
  order by coalesce((c.confirmed_payload ->> 'overrideDate')::date, e.english_exam_date, e.start_date) asc
  limit 1;

  if found then
    v_exam_date := v_conf_exam.effective_date;
    v_exam_label := v_conf_exam.exam_label;
    v_scope_units := v_conf_exam.scope_units;
    v_scope_confirmed := jsonb_array_length(v_scope_units) > 0;
  elsif p_upcoming_exam_date is not null and p_upcoming_exam_date >= v_today then
    v_exam_date := p_upcoming_exam_date;
    v_exam_label := nullif(btrim(coalesce(p_upcoming_exam_label, '')), '');
    if nullif(btrim(coalesce(p_upcoming_exam_scope, '')), '') is not null then
      v_scope_units := jsonb_build_array(btrim(p_upcoming_exam_scope));
      v_scope_confirmed := true;
    end if;
  end if;

  if v_exam_date is not null then
    v_days_until := v_exam_date - v_today;
    if v_days_until >= 0 and v_days_until <= 3 then
      v_mode := 'final_countdown';
    elsif v_days_until >= 4 and v_days_until <= 14 then
      v_mode := 'exam_sprint';
    else
      v_mode := 'normal';
    end if;
  end if;

  return jsonb_build_object(
    'textbook', jsonb_build_object(
      'publisher', v_publisher,
      'volume', case p_grade when 7 then 1 when 8 then 3 when 9 then 5 else null end,
      'currentUnits', v_scope_units
    ),
    'exam', jsonb_build_object(
      'daysUntil', v_days_until,
      'mode', v_mode,
      'examDate', v_exam_date,
      'examLabel', v_exam_label,
      'scopeUnits', v_scope_units,
      'scopeConfirmed', v_scope_confirmed
    ),
    'learningPriorities', jsonb_build_object(
      'grammarIds', '[]'::jsonb,
      'vocabularyIds', '[]'::jsonb,
      'recentWeaknesses', '[]'::jsonb,
      'capSkills', '[]'::jsonb
    )
  );
end;
$$;

do $migration$
declare
  original text := pg_get_functiondef('public.worker_generation_context_before_student_library(uuid, text)'::regprocedure);
  single_marker text := $m$'textbookVersion', child_rec.textbook_version, 'preferences', child_rec.preferences$m$;
  pattern text := $p$'textbookVersion',\s*child_rec\.textbook_version,\s*'preferences',\s*child_rec\.preferences\s*\),$p$;
  close_replacement text := $cr$'textbookVersion', child_rec.textbook_version,
        'upcoming_exam_date', child_rec.upcoming_exam_date,
        'upcoming_exam_label', child_rec.upcoming_exam_label,
        'upcoming_exam_scope', child_rec.upcoming_exam_scope,
        'reading_mode', child_rec.reading_mode,
        'preferences', child_rec.preferences
      ),
      'serialArc', public.worker_get_child_serial_context(claimed_job.child_id),
      'schoolContext', private_generation.resolve_child_school_context(
        claimed_job.child_id,
        child_rec.grade,
        child_rec.textbook_version,
        child_rec.upcoming_exam_date,
        child_rec.upcoming_exam_label,
        child_rec.upcoming_exam_scope
      ),$cr$;
  patched text;
begin
  if cardinality(string_to_array(original, single_marker)) <> 2 then
    raise exception 'Expected exact single child projection block in public.worker_generation_context_before_student_library(uuid, text)';
  end if;
  patched := regexp_replace(original, pattern, close_replacement);
  if patched = original then
    raise exception 'Failed to patch child projection block in public.worker_generation_context_before_student_library(uuid, text)';
  end if;
  execute patched;
end;
$migration$;
