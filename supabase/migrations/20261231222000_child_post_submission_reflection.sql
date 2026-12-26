-- Wave 1-4 (P0-2): Direct child post-submission reflection (difficulty feel & next topic wish)
-- stored independently from parent notes/feedback and never granting billing or next-request authority.

create table if not exists public.child_material_reflections (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null unique references public.materials (id) on delete cascade,
  child_id uuid not null references public.children (id) on delete cascade,
  difficulty_feel text check (difficulty_feel is null or difficulty_feel in ('easy', 'just_right', 'hard')),
  next_topic_wish text check (next_topic_wish is null or next_topic_wish in ('keep_interest', 'try_new', 'exam_sprint', 'custom')),
  custom_topic_note text check (custom_topic_note is null or char_length(custom_topic_note) <= 120),
  source text not null default 'child_desk' check (source in ('child_desk', 'parent_device')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists child_material_reflections_child_idx
  on public.child_material_reflections (child_id, updated_at desc);

alter table public.child_material_reflections enable row level security;

drop policy if exists child_material_reflections_parent_select on public.child_material_reflections;
create policy child_material_reflections_parent_select
  on public.child_material_reflections
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.children c
      where c.id = child_id
        and c.parent_id = (select auth.uid())
    )
  );

revoke insert, update, delete on public.child_material_reflections from public, anon, authenticated;
grant select on public.child_material_reflections to authenticated;
grant all on public.child_material_reflections to service_role;

create or replace function private_study.upsert_child_material_reflection(
  p_child_id uuid,
  p_material_id uuid,
  p_difficulty_feel text,
  p_next_topic_wish text,
  p_custom_topic_note text,
  p_source text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.child_material_reflections%rowtype;
  v_feel text := nullif(trim(coalesce(p_difficulty_feel, '')), '');
  v_wish text := nullif(trim(coalesce(p_next_topic_wish, '')), '');
  v_note text := nullif(trim(coalesce(p_custom_topic_note, '')), '');
  v_source text := case when p_source = 'parent_device' then 'parent_device' else 'child_desk' end;
begin
  if v_feel is not null and v_feel not in ('easy', 'just_right', 'hard') then
    raise exception 'INVALID_DIFFICULTY_FEEL';
  end if;
  if v_wish is not null and v_wish not in ('keep_interest', 'try_new', 'exam_sprint', 'custom') then
    raise exception 'INVALID_NEXT_TOPIC_WISH';
  end if;
  if v_note is not null and char_length(v_note) > 120 then
    v_note := left(v_note, 120);
  end if;

  if not exists (
    select 1
    from public.materials m
    join public.student_material_submissions s
      on s.material_id = m.id
     and s.child_id = m.child_id
    where m.id = p_material_id
      and m.child_id = p_child_id
  ) then
    raise exception 'SUBMISSION_REQUIRED';
  end if;

  insert into public.child_material_reflections (
    material_id,
    child_id,
    difficulty_feel,
    next_topic_wish,
    custom_topic_note,
    source,
    updated_at
  )
  values (
    p_material_id,
    p_child_id,
    v_feel,
    v_wish,
    v_note,
    v_source,
    now()
  )
  on conflict (material_id) do update
    set difficulty_feel = excluded.difficulty_feel,
        next_topic_wish = excluded.next_topic_wish,
        custom_topic_note = excluded.custom_topic_note,
        source = excluded.source,
        updated_at = now()
  returning * into v_row;

  return jsonb_build_object(
    'material_id', v_row.material_id,
    'difficulty_feel', v_row.difficulty_feel,
    'next_topic_wish', v_row.next_topic_wish,
    'custom_topic_note', v_row.custom_topic_note,
    'source', v_row.source,
    'updated_at', v_row.updated_at
  );
end;
$$;

revoke all on function private_study.upsert_child_material_reflection(uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function private_study.upsert_child_material_reflection(uuid, uuid, text, text, text, text) to service_role;

create or replace function public.study_desk_get_child_reflection(
  p_child_id uuid,
  p_material_id uuid
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'material_id', r.material_id,
    'difficulty_feel', r.difficulty_feel,
    'next_topic_wish', r.next_topic_wish,
    'custom_topic_note', r.custom_topic_note,
    'source', r.source,
    'updated_at', r.updated_at
  )
  from public.child_material_reflections r
  where r.child_id = p_child_id
    and r.material_id = p_material_id
  limit 1;
$$;

revoke all on function public.study_desk_get_child_reflection(uuid, uuid) from public, anon, authenticated;
grant execute on function public.study_desk_get_child_reflection(uuid, uuid) to service_role;

create or replace function public.study_desk_save_child_reflection(
  p_child_id uuid,
  p_material_id uuid,
  p_difficulty_feel text default null,
  p_next_topic_wish text default null,
  p_custom_topic_note text default null
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private_study.upsert_child_material_reflection(
    p_child_id,
    p_material_id,
    p_difficulty_feel,
    p_next_topic_wish,
    p_custom_topic_note,
    'child_desk'
  );
$$;

revoke all on function public.study_desk_save_child_reflection(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.study_desk_save_child_reflection(uuid, uuid, text, text, text) to service_role;

create or replace function public.save_child_material_reflection(
  p_material_id uuid,
  p_difficulty_feel text default null,
  p_next_topic_wish text default null,
  p_custom_topic_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_child_id uuid;
begin
  select m.child_id into v_child_id
  from public.materials m
  join public.children c on c.id = m.child_id and c.parent_id = (select auth.uid())
  where m.id = p_material_id;

  if v_child_id is null then
    raise exception 'MATERIAL_NOT_AVAILABLE';
  end if;

  return private_study.upsert_child_material_reflection(
    v_child_id,
    p_material_id,
    p_difficulty_feel,
    p_next_topic_wish,
    p_custom_topic_note,
    'parent_device'
  );
end;
$$;

revoke all on function public.save_child_material_reflection(uuid, text, text, text) from public, anon;
grant execute on function public.save_child_material_reflection(uuid, text, text, text) to authenticated;
