-- Prepare both authenticated and study-desk readers before enabling the renderer.
-- Retain the existing ownership, release, legacy and answer-removal logic.
do $$
declare
  original text := pg_get_functiondef('private_study.get_student_material_projection_for_child(uuid,uuid)'::regprocedure);
  marker text := 'v_lesson := private_generation.student_lesson_without_answers(v_lesson);';
  addition text := $projection$
  if jsonb_typeof(v_lesson->'reading') = 'object' then
    v_lesson := v_lesson #- '{reading,illustration}';
    if v_material.c_source #>> '{metadata,rendererVersion}' = '1.7.0'
       and v_material.gen_summary #>> '{illustration,version}' = 'paper-cut/1' then
      v_lesson := jsonb_set(v_lesson, '{reading,illustration}', (
        select jsonb_object_agg(key,value)
        from jsonb_each(v_material.gen_summary->'illustration')
        where key in ('subject','venue','detail','frame','sky','horizon','palette','facing','version')
          and jsonb_typeof(value) = 'string' and value #>> '{}' ~ '^[A-Za-z0-9/-]{1,32}$'
      ));
    end if;
  end if;
  $projection$;
begin
  if strpos(original,marker) = 0 then raise exception 'Unrecognized student projection'; end if;
  execute replace(original,marker,addition || marker);
end;
$$;
