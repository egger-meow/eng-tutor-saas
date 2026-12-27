-- Restore live entitlement on parent reads and submit responses only.
-- Keep historical submissions, conflict responses and the child projection unchanged.
create or replace function public.get_student_material_submission(p_material_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_child_id uuid;
  v_result jsonb;
begin
  select m.child_id into v_child_id
  from public.materials m
  join public.children c on c.id = m.child_id and c.parent_id = (select auth.uid())
  where m.id = p_material_id;

  if v_child_id is null then
    return null;
  end if;

  v_result := private_study.get_student_material_submission_for_child(v_child_id, p_material_id);
  if v_result ? 'submitted_at' then
    return v_result || jsonb_build_object(
      'can_request_next', private_generation.has_followup_entitlement(v_child_id)
    );
  end if;
  return v_result;
end;
$$;

revoke all on function public.get_student_material_submission(uuid) from public, anon;
grant execute on function public.get_student_material_submission(uuid) to authenticated;

create or replace function public.submit_student_material(
  p_material_id uuid,
  p_client_version integer,
  p_require_all_answered boolean default false,
  p_flagged_question_ids text[] default '{}'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_child_id uuid;
  v_result jsonb;
begin
  select m.child_id into v_child_id
  from public.materials m
  join public.children c on c.id = m.child_id and c.parent_id = (select auth.uid())
  where m.id = p_material_id;

  if v_child_id is null then
    raise exception 'MATERIAL_NOT_FOUND_OR_FORBIDDEN';
  end if;

  v_result := private_study.submit_student_material_for_child(
    v_child_id,
    p_material_id,
    p_client_version,
    coalesce(p_require_all_answered, false),
    coalesce(p_flagged_question_ids, '{}'::text[]),
    'parent'
  );
  if v_result ? 'submitted_at' then
    return v_result || jsonb_build_object(
      'can_request_next', private_generation.has_followup_entitlement(v_child_id)
    );
  end if;
  return v_result;
end;
$$;

revoke all on function public.submit_student_material(uuid, integer, boolean, text[]) from public, anon;
grant execute on function public.submit_student_material(uuid, integer, boolean, text[]) to authenticated;
