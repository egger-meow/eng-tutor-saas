-- Use a surrogate primary key on student_homework_drafts (matching student_homework_submissions)
-- so PostgREST does not infer a many-to-many join table between materials and children (PGRST201).

alter table public.student_homework_drafts
  drop constraint if exists student_homework_drafts_pkey;

alter table public.student_homework_drafts
  add column if not exists id uuid not null default gen_random_uuid();

alter table public.student_homework_drafts
  add primary key (id);

alter table public.student_homework_drafts
  add constraint student_homework_drafts_material_child_key unique (material_id, child_id);
