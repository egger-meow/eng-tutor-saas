-- Exam Sprint v1: lightweight per-child upcoming exam metadata.
-- Auto-activates sprint mode in UI and authoring context when 0 <= daysUntilExam <= 14.

alter table public.children
  add column if not exists upcoming_exam_date date,
  add column if not exists upcoming_exam_label text,
  add column if not exists upcoming_exam_scope text;

comment on column public.children.upcoming_exam_date is
  'Optional upcoming school exam date (YYYY-MM-DD). Exam sprint activates automatically within 14 days.';
comment on column public.children.upcoming_exam_label is
  'Optional parent-facing label for the upcoming exam, e.g. 第二次段考.';
comment on column public.children.upcoming_exam_scope is
  'Optional parent-entered exam scope summary, e.g. L3-L4 比較級與間接問句.';
