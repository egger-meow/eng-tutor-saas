-- Prepare both authenticated and study-desk readers for paper-cut/1.1 (renderer 1.8.0)
-- while keeping paper-cut/1 (renderer 1.7.0) intact. Do NOT alter worker_current_authoring_contract().
do $$
declare
  original text := pg_get_functiondef('private_study.get_student_material_projection_for_child(uuid,uuid)'::regprocedure);
  old_cond text := $old$    if v_material.c_source #>> '{metadata,rendererVersion}' = '1.7.0'
       and v_material.gen_summary #>> '{illustration,version}' = 'paper-cut/1' then$old$;
  new_cond text := $new$    if (v_material.c_source #>> '{metadata,rendererVersion}' = '1.7.0'
        and v_material.gen_summary #>> '{illustration,version}' = 'paper-cut/1')
       or (v_material.c_source #>> '{metadata,rendererVersion}' = '1.8.0'
           and v_material.gen_summary #>> '{illustration,version}' = 'paper-cut/1.1') then$new$;
  old_regex text := $or$value #>> '{}' ~ '^[A-Za-z0-9/-]{1,32}$'$or$;
  new_regex text := $nr$value #>> '{}' ~ '^[A-Za-z0-9./-]{1,32}$'$nr$;
  patched text;
begin
  if strpos(original, 'paper-cut/1.1') > 0 then
    return;
  end if;
  if strpos(original, old_cond) = 0 then
    raise exception 'Unrecognized student projection illustration guard';
  end if;
  if strpos(original, old_regex) = 0 then
    raise exception 'Unrecognized student projection illustration regex';
  end if;
  patched := replace(replace(original, old_cond, new_cond), old_regex, new_regex);
  execute patched;
end;
$$;
