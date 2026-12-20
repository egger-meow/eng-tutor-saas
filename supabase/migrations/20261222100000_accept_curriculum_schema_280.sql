-- Forward-only migration: allow Schema 2.8.0 submissions in private_generation.chatgpt_submit_curriculum_package.
-- Matches the rel_1.11.0 contract activated by 20261222110000_activate_schema_280_release.sql.
do $migration$
declare
  definition text;
  signature text := 'private_generation.chatgpt_submit_curriculum_package(uuid,text,jsonb)';
  old_gate text := $old$schema_ver not in ('2.4.0', '2.5.0', '2.6.0', '2.7.0')$old$;
begin
  definition := pg_get_functiondef(signature::regprocedure);
  if (length(definition) - length(replace(definition, old_gate, ''))) <> length(old_gate) then
    raise exception 'Submission schema gate drifted';
  end if;
  definition := replace(definition, old_gate, $new$schema_ver not in ('2.4.0', '2.5.0', '2.6.0', '2.7.0', '2.8.0')$new$);
  definition := replace(
    definition,
    'Curriculum Package 2.4.0, 2.5.0, 2.6.0 or 2.7.0 object',
    'Curriculum Package 2.4.0, 2.5.0, 2.6.0, 2.7.0 or 2.8.0 object'
  );
  execute definition;
end;
$migration$;
