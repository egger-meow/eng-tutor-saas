-- Prepare both authenticated and study-desk readers for paper-cut/2.1 under renderer 2.2.0
-- while keeping paper-cut/2.1 (2.1.0), paper-cut/2 (2.0.0), paper-cut/1.1 (1.8.0), and paper-cut/1 (1.7.0) intact.
-- Do NOT alter worker_current_authoring_contract().
do $$
declare
  original text := pg_get_functiondef('private_study.get_student_material_projection_for_child(uuid,uuid)'::regprocedure);
  old_cond text := $old$       or (v_material.c_source #>> '{metadata,rendererVersion}' = '2.1.0'
           and v_material.gen_summary #>> '{illustration,version}' = 'paper-cut/2.1') then$old$;
  new_cond text := $new$       or (v_material.c_source #>> '{metadata,rendererVersion}' = '2.1.0'
           and v_material.gen_summary #>> '{illustration,version}' = 'paper-cut/2.1')
       or (v_material.c_source #>> '{metadata,rendererVersion}' = '2.2.0'
           and v_material.gen_summary #>> '{illustration,version}' = 'paper-cut/2.1') then$new$;
begin
  if strpos(original, $chk$rendererVersion}' = '2.2.0'$chk$) > 0 then
    return;
  end if;
  if strpos(original, old_cond) = 0 then
    raise exception 'Unrecognized student projection illustration guard for renderer 2.2.0';
  end if;
  execute replace(original, old_cond, new_cond);
end;
$$;
