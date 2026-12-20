-- Goal 3.5: Grounded 3-Episode Interactive Mini-Series (serial reading mode)
-- Additive migration: adds reading_mode on children, child_serial_arcs table,
-- and RPCs for reading mode, idempotent episode choice saving (never enqueues jobs),
-- claim context enrichment, and atomic arc progression on material completion.

alter table public.children
  add column if not exists reading_mode text not null default 'explore'
  check (reading_mode in ('explore', 'serial'));

comment on column public.children.reading_mode is
  'Child reading mode preference: explore (default) or serial (grounded 3-episode arc). Exam Sprint (0-14 days) always takes precedence.';

create table if not exists public.child_serial_arcs (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children(id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'completed', 'abandoned')),
  title_zh text not null check (char_length(btrim(title_zh)) between 1 and 120),
  premise_zh text not null default '' check (char_length(premise_zh) <= 400),
  total_episodes integer not null default 3 check (total_episodes = 3),
  current_episode integer not null default 0 check (current_episode between 0 and 3),
  continuity_summary jsonb not null default '[]'::jsonb check (jsonb_typeof(continuity_summary) = 'array'),
  pending_choice_id text,
  pending_choice_label_zh text,
  pending_choice_source_material_id uuid references public.materials(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create unique index if not exists child_serial_arcs_one_active_per_child
  on public.child_serial_arcs (child_id)
  where status = 'active';

create index if not exists child_serial_arcs_child_created_idx
  on public.child_serial_arcs (child_id, created_at desc);

alter table public.child_serial_arcs enable row level security;

drop policy if exists child_serial_arcs_select_own on public.child_serial_arcs;
create policy child_serial_arcs_select_own
  on public.child_serial_arcs
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.children c
      where c.id = child_serial_arcs.child_id
        and c.parent_id = (select auth.uid())
    )
  );

drop policy if exists child_serial_arcs_update_own on public.child_serial_arcs;
create policy child_serial_arcs_update_own
  on public.child_serial_arcs
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.children c
      where c.id = child_serial_arcs.child_id
        and c.parent_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.children c
      where c.id = child_serial_arcs.child_id
        and c.parent_id = (select auth.uid())
    )
  );

grant select on table public.child_serial_arcs to authenticated;
grant all on table public.child_serial_arcs to service_role;

-- Helper: returns true when the child has an active Exam Sprint (0..14 days out).
create or replace function private_generation.is_child_exam_sprint_active(p_child_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.children c
    where c.id = p_child_id
      and c.upcoming_exam_date is not null
      and (c.upcoming_exam_date - current_date) between 0 and 14
  );
$$;

revoke all on function private_generation.is_child_exam_sprint_active(uuid) from public, anon, authenticated;
grant execute on function private_generation.is_child_exam_sprint_active(uuid) to service_role;

-- Parent RPC: update child reading mode ('explore' | 'serial') and return status summary.
create or replace function public.set_child_reading_mode(
  p_child_id uuid,
  p_mode text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_arc public.child_serial_arcs%rowtype;
  v_sprint_active boolean;
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  if p_mode not in ('explore', 'serial') then
    raise exception 'INVALID_READING_MODE';
  end if;

  update public.children
    set reading_mode = p_mode,
        updated_at = now()
  where id = p_child_id
    and parent_id = v_user_id;

  if not found then
    raise exception 'CHILD_NOT_FOUND';
  end if;

  select * into v_arc
  from public.child_serial_arcs
  where child_id = p_child_id
    and status = 'active'
  limit 1;

  v_sprint_active := private_generation.is_child_exam_sprint_active(p_child_id);

  return jsonb_build_object(
    'childId', p_child_id,
    'readingMode', p_mode,
    'examSprintPaused', (p_mode = 'serial' and v_sprint_active),
    'activeArc', case when v_arc.id is null then null else jsonb_build_object(
      'id', v_arc.id,
      'status', v_arc.status,
      'titleZh', v_arc.title_zh,
      'premiseZh', v_arc.premise_zh,
      'totalEpisodes', v_arc.total_episodes,
      'currentEpisode', v_arc.current_episode,
      'pendingChoiceId', v_arc.pending_choice_id,
      'pendingChoiceLabelZh', v_arc.pending_choice_label_zh,
      'pendingChoiceSourceMaterialId', v_arc.pending_choice_source_material_id,
      'updatedAt', v_arc.updated_at
    ) end
  );
end;
$$;

revoke all on function public.set_child_reading_mode(uuid, text) from public, anon;
grant execute on function public.set_child_reading_mode(uuid, text) to authenticated, service_role;

-- Parent RPC: abandon any active arc and enable serial mode for a fresh 3-episode series.
-- Does NOT create a generation job.
create or replace function public.start_new_serial_arc(p_child_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  if not exists (
    select 1 from public.children c
    where c.id = p_child_id and c.parent_id = v_user_id
  ) then
    raise exception 'CHILD_NOT_FOUND';
  end if;

  update public.child_serial_arcs
    set status = 'abandoned',
        updated_at = now()
  where child_id = p_child_id
    and status = 'active';

  update public.children
    set reading_mode = 'serial',
        updated_at = now()
  where id = p_child_id
    and parent_id = v_user_id;

  return jsonb_build_object(
    'childId', p_child_id,
    'readingMode', 'serial',
    'activeArc', null,
    'examSprintPaused', private_generation.is_child_exam_sprint_active(p_child_id)
  );
end;
$$;

revoke all on function public.start_new_serial_arc(uuid) from public, anon;
grant execute on function public.start_new_serial_arc(uuid) to authenticated, service_role;

-- Parent/Student RPC: fetch current reading mode and active arc summary for a child.
create or replace function public.get_child_serial_status(p_child_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_mode text;
  v_arc public.child_serial_arcs%rowtype;
  v_sprint_active boolean;
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  select c.reading_mode into v_mode
  from public.children c
  where c.id = p_child_id
    and c.parent_id = v_user_id;

  if not found then
    raise exception 'CHILD_NOT_FOUND';
  end if;

  select * into v_arc
  from public.child_serial_arcs
  where child_id = p_child_id
    and status = 'active'
  limit 1;

  v_sprint_active := private_generation.is_child_exam_sprint_active(p_child_id);

  return jsonb_build_object(
    'childId', p_child_id,
    'readingMode', v_mode,
    'examSprintPaused', (v_mode = 'serial' and v_sprint_active),
    'activeArc', case when v_arc.id is null then null else jsonb_build_object(
      'id', v_arc.id,
      'status', v_arc.status,
      'titleZh', v_arc.title_zh,
      'premiseZh', v_arc.premise_zh,
      'totalEpisodes', v_arc.total_episodes,
      'currentEpisode', v_arc.current_episode,
      'pendingChoiceId', v_arc.pending_choice_id,
      'pendingChoiceLabelZh', v_arc.pending_choice_label_zh,
      'pendingChoiceSourceMaterialId', v_arc.pending_choice_source_material_id,
      'updatedAt', v_arc.updated_at
    ) end
  );
end;
$$;

revoke all on function public.get_child_serial_status(uuid) from public, anon;
grant execute on function public.get_child_serial_status(uuid) to authenticated, service_role;

-- Parent/Child RPC: idempotently save the child's 2-choice branch selection after submitting EP.01 or EP.02.
-- Strictly verifies ownership, submitted status, valid episode (1 or 2), and choice ID membership.
-- NEVER creates a generation job (preserves SPEC #113/#114 and 4-packet quota).
create or replace function public.save_serial_episode_choice(
  p_material_id uuid,
  p_choice_id text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_child_id uuid;
  v_serial jsonb;
  v_episode_number integer;
  v_arc_title text;
  v_choice_label text;
  v_arc public.child_serial_arcs%rowtype;
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  if p_choice_id is null or btrim(p_choice_id) = '' then
    raise exception 'INVALID_CHOICE_ID';
  end if;

  select m.child_id,
         m.canonical_source->'studentLesson'->'serialEpisode'
    into v_child_id, v_serial
  from public.materials m
  join public.children c on c.id = m.child_id
  where m.id = p_material_id
    and c.parent_id = v_user_id;

  if not found then
    raise exception 'MATERIAL_NOT_FOUND';
  end if;

  if not exists (
    select 1 from public.student_material_submissions s
    where s.material_id = p_material_id
      and s.child_id = v_child_id
  ) then
    raise exception 'MATERIAL_NOT_SUBMITTED';
  end if;

  if v_serial is null or jsonb_typeof(v_serial) <> 'object' then
    raise exception 'NOT_A_SERIAL_EPISODE';
  end if;

  v_episode_number := (v_serial->>'episodeNumber')::integer;
  if v_episode_number not in (1, 2) then
    raise exception 'SERIAL_EPISODE_HAS_NO_NEXT_CHOICE';
  end if;

  select ch->>'labelZh'
    into v_choice_label
  from jsonb_array_elements(coalesce(v_serial->'nextChoices', '[]'::jsonb)) ch
  where ch->>'id' = p_choice_id
  limit 1;

  if v_choice_label is null then
    raise exception 'INVALID_CHOICE_ID';
  end if;

  v_arc_title := coalesce(nullif(btrim(v_serial->>'arcTitleZh'), ''), '專屬英文連載');

  select * into v_arc
  from public.child_serial_arcs
  where child_id = v_child_id
    and status = 'active'
  for update;

  if not found then
    insert into public.child_serial_arcs (
      child_id,
      status,
      title_zh,
      premise_zh,
      total_episodes,
      current_episode,
      continuity_summary,
      pending_choice_id,
      pending_choice_label_zh,
      pending_choice_source_material_id
    ) values (
      v_child_id,
      'active',
      left(v_arc_title, 120),
      left(coalesce(v_serial->>'continuityUpdateZh', ''), 400),
      3,
      v_episode_number,
      case when nullif(btrim(v_serial->>'continuityUpdateZh'), '') is null
        then '[]'::jsonb
        else jsonb_build_array(jsonb_build_object(
          'episode', v_episode_number,
          'summary', left(btrim(v_serial->>'continuityUpdateZh'), 300)
        ))
      end,
      p_choice_id,
      v_choice_label,
      p_material_id
    )
    returning * into v_arc;
  else
    update public.child_serial_arcs
      set pending_choice_id = p_choice_id,
          pending_choice_label_zh = v_choice_label,
          pending_choice_source_material_id = p_material_id,
          updated_at = now()
    where id = v_arc.id
    returning * into v_arc;
  end if;

  return jsonb_build_object(
    'arcId', v_arc.id,
    'materialId', p_material_id,
    'episodeNumber', v_episode_number,
    'selectedChoiceId', v_arc.pending_choice_id,
    'selectedChoiceLabelZh', v_arc.pending_choice_label_zh
  );
end;
$$;

revoke all on function public.save_serial_episode_choice(uuid, text) from public, anon;
grant execute on function public.save_serial_episode_choice(uuid, text) to authenticated, service_role;

-- Worker RPC: read serial context for claim context enrichment.
-- Precedence: Exam Sprint (0..14 days) pauses serial mode without abandoning the active arc.
create or replace function public.worker_get_child_serial_context(p_child_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_mode text;
  v_sprint_active boolean;
  v_arc public.child_serial_arcs%rowtype;
  v_next_ep integer;
begin
  select c.reading_mode into v_mode
  from public.children c
  where c.id = p_child_id;

  if not found then
    return null;
  end if;

  v_sprint_active := private_generation.is_child_exam_sprint_active(p_child_id);
  if v_mode <> 'serial' or v_sprint_active then
    return jsonb_build_object(
      'readingMode', v_mode,
      'examSprintPaused', (v_mode = 'serial' and v_sprint_active),
      'active', false
    );
  end if;

  select * into v_arc
  from public.child_serial_arcs
  where child_id = p_child_id
    and status = 'active'
  limit 1;

  if not found then
    return jsonb_build_object(
      'readingMode', 'serial',
      'examSprintPaused', false,
      'active', true,
      'nextEpisodeNumber', 1,
      'totalEpisodes', 3,
      'arc', null
    );
  end if;

  v_next_ep := least(3, greatest(1, v_arc.current_episode + 1));

  return jsonb_build_object(
    'readingMode', 'serial',
    'examSprintPaused', false,
    'active', true,
    'nextEpisodeNumber', v_next_ep,
    'totalEpisodes', 3,
    'arc', jsonb_build_object(
      'id', v_arc.id,
      'titleZh', v_arc.title_zh,
      'premiseZh', v_arc.premise_zh,
      'currentEpisode', v_arc.current_episode,
      'continuitySummary', v_arc.continuity_summary,
      'pendingChoiceId', v_arc.pending_choice_id,
      'pendingChoiceLabelZh', v_arc.pending_choice_label_zh,
      'pendingChoiceSourceMaterialId', v_arc.pending_choice_source_material_id
    )
  );
end;
$$;

revoke all on function public.worker_get_child_serial_context(uuid) from public, anon, authenticated;
grant execute on function public.worker_get_child_serial_context(uuid) to service_role;

-- Worker RPC: atomically advance or create child serial arc when a serial material completes.
create or replace function public.worker_advance_child_serial_arc(
  p_child_id uuid,
  p_material_id uuid,
  p_arc_title_zh text,
  p_episode_number integer,
  p_continuity_update_zh text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_arc public.child_serial_arcs%rowtype;
  v_clean_title text := left(coalesce(nullif(btrim(p_arc_title_zh), ''), '專屬英文連載'), 120);
  v_clean_update text := left(coalesce(btrim(p_continuity_update_zh), ''), 300);
  v_entry jsonb;
  v_new_summary jsonb;
  v_is_finale boolean := (p_episode_number = 3);
begin
  if p_episode_number not in (1, 2, 3) then
    raise exception 'INVALID_EPISODE_NUMBER';
  end if;

  v_entry := jsonb_build_object(
    'episode', p_episode_number,
    'materialId', p_material_id,
    'summary', v_clean_update
  );

  select * into v_arc
  from public.child_serial_arcs
  where child_id = p_child_id
    and status = 'active'
  for update;

  if not found then
    insert into public.child_serial_arcs (
      child_id,
      status,
      title_zh,
      premise_zh,
      total_episodes,
      current_episode,
      continuity_summary,
      completed_at
    ) values (
      p_child_id,
      case when v_is_finale then 'completed' else 'active' end,
      v_clean_title,
      v_clean_update,
      3,
      p_episode_number,
      jsonb_build_array(v_entry),
      case when v_is_finale then now() else null end
    )
    returning * into v_arc;
  else
    -- Idempotent: do not duplicate an entry for the same materialId.
    if exists (
      select 1
      from jsonb_array_elements(v_arc.continuity_summary) el
      where el->>'materialId' = p_material_id::text
    ) then
      return jsonb_build_object('arcId', v_arc.id, 'status', v_arc.status, 'currentEpisode', v_arc.current_episode, 'idempotent', true);
    end if;

    v_new_summary := v_arc.continuity_summary || jsonb_build_array(v_entry);
    -- Keep bounded summary (max 3 entries for a 3-episode arc).
    if jsonb_array_length(v_new_summary) > 3 then
      v_new_summary := (
        select jsonb_agg(el)
        from (
          select el
          from jsonb_array_elements(v_new_summary) with ordinality as t(el, ord)
          order by ord desc
          limit 3
        ) sub
      );
    end if;

    update public.child_serial_arcs
      set title_zh = case when p_episode_number = 1 then v_clean_title else title_zh end,
          current_episode = greatest(current_episode, p_episode_number),
          continuity_summary = v_new_summary,
          pending_choice_id = null,
          pending_choice_label_zh = null,
          pending_choice_source_material_id = null,
          status = case when v_is_finale then 'completed' else 'active' end,
          completed_at = case when v_is_finale then now() else null end,
          updated_at = now()
    where id = v_arc.id
    returning * into v_arc;
  end if;

  return jsonb_build_object(
    'arcId', v_arc.id,
    'status', v_arc.status,
    'currentEpisode', v_arc.current_episode,
    'idempotent', false
  );
end;
$$;

revoke all on function public.worker_advance_child_serial_arc(uuid, uuid, text, integer, text) from public, anon, authenticated;
grant execute on function public.worker_advance_child_serial_arc(uuid, uuid, text, integer, text) to service_role;
