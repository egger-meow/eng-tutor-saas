-- Forward-only migration: allow Schema 3.0.0 submissions in private_generation.chatgpt_submit_curriculum_package.
-- Matches Pipeline 2.0 (rel_3.0.0 / rel_3.1.0) without altering worker_current_authoring_contract().
do $migration$
declare
  definition text;
  signature text := 'private_generation.chatgpt_submit_curriculum_package(uuid,text,jsonb)';
  old_gate text := $old$schema_ver not in ('2.4.0', '2.5.0', '2.6.0', '2.7.0', '2.8.0')$old$;
begin
  definition := pg_get_functiondef(signature::regprocedure);
  if strpos(definition, $chk$schema_ver not in ('2.4.0', '2.5.0', '2.6.0', '2.7.0', '2.8.0', '3.0.0')$chk$) > 0 then
    return;
  end if;
  if (length(definition) - length(replace(definition, old_gate, ''))) <> length(old_gate) then
    raise exception 'Submission schema gate drifted';
  end if;
  definition := replace(definition, old_gate, $new$schema_ver not in ('2.4.0', '2.5.0', '2.6.0', '2.7.0', '2.8.0', '3.0.0')$new$);
  definition := replace(
    definition,
    'Curriculum Package 2.4.0, 2.5.0, 2.6.0, 2.7.0 or 2.8.0 object',
    'Curriculum Package 2.4.0, 2.5.0, 2.6.0, 2.7.0, 2.8.0 or 3.0.0 object'
  );
  execute definition;
end;
$migration$;
