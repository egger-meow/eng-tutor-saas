-- Forward cleanup migration: retire the abandoned Taiwan school directory / crawler
-- tables, functions, and schoolContext projection while preserving parent-entered
-- upcoming exam fields, reading_mode, and serialArc on worker_generation_context_before_student_library.

begin;

do $migration$
declare
  original text := pg_get_functiondef('public.worker_generation_context_before_student_library(uuid, text)'::regprocedure);
  legacy_pattern text := $p$'textbookVersion',\s*child_rec\.textbook_version,\s*'preferences',\s*child_rec\.preferences\s*\),$p$;
  school_ctx_pattern text := $p$\s*'schoolContext',\s*private_generation\.resolve_child_school_context\s*\([^)]*\)\s*,$p$;
  target_projection text := $tp$'textbookVersion', child_rec.textbook_version,
      'upcoming_exam_date', child_rec.upcoming_exam_date,
      'upcoming_exam_label', child_rec.upcoming_exam_label,
      'upcoming_exam_scope', child_rec.upcoming_exam_scope,
      'reading_mode', child_rec.reading_mode,
      'preferences', child_rec.preferences
    ),
    'serialArc', public.worker_get_child_serial_context(claimed_job.child_id),$tp$;
  patched text;
  verified text;
begin
  if original ~ 'resolve_child_school_context' then
    patched := regexp_replace(original, school_ctx_pattern, '');
    if patched = original then
      raise exception 'Failed to strip schoolContext from public.worker_generation_context_before_student_library(uuid, text)';
    end if;
    execute patched;
  elsif original ~ legacy_pattern then
    patched := regexp_replace(original, legacy_pattern, target_projection);
    if patched = original then
      raise exception 'Failed to patch child projection in public.worker_generation_context_before_student_library(uuid, text)';
    end if;
    execute patched;
  elsif original ~ 'upcoming_exam_date'
    and original ~ 'upcoming_exam_label'
    and original ~ 'upcoming_exam_scope'
    and original ~ 'reading_mode'
    and original ~ 'serialArc'
    and original !~ 'schoolContext'
    and original !~ 'resolve_child_school_context' then
    null;
  else
    raise exception 'Unexpected shape of public.worker_generation_context_before_student_library(uuid, text)';
  end if;

  verified := pg_get_functiondef('public.worker_generation_context_before_student_library(uuid, text)'::regprocedure);
  if verified !~ 'upcoming_exam_date'
    or verified !~ 'upcoming_exam_label'
    or verified !~ 'upcoming_exam_scope'
    or verified !~ 'reading_mode'
    or verified !~ 'serialArc'
    or verified ~ 'schoolContext'
    or verified ~ 'resolve_child_school_context' then
    raise exception 'Post-patch verification failed for public.worker_generation_context_before_student_library(uuid, text)';
  end if;
end;
$migration$;

revoke all on function public.worker_generation_context_before_student_library(uuid, text) from public, anon, authenticated;
grant execute on function public.worker_generation_context_before_student_library(uuid, text) to service_role;

-- Drop retired school functions (including actual 6-arg signature and defensive 2-arg signature)
drop function if exists private_generation.resolve_child_school_context(uuid, smallint, text, date, text, text);
drop function if exists private_generation.resolve_child_school_context(uuid, date);
drop function if exists public.get_public_school_coverage_summary(integer, smallint);
drop function if exists public.list_public_school_coverage(text, text, text, integer, integer);

-- Drop retired school directory & verification tables
drop table if exists public.child_school_confirmations cascade;
drop table if exists public.child_school_profiles cascade;
drop table if exists public.school_missing_reports cascade;
drop table if exists public.school_collection_runs cascade;
drop table if exists public.school_textbook_adoptions cascade;
drop table if exists public.school_exam_scopes cascade;
drop table if exists public.school_exam_events cascade;
drop table if exists public.school_terms cascade;
drop table if exists public.school_sources cascade;
drop table if exists public.schools cascade;

commit;
