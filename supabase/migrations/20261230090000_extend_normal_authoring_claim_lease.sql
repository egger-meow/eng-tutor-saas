-- Extend normal production authoring batch lease from 45 minutes to 2 hours
-- so multi-child batches run by the 00:10 Codex and 12:10 Antigravity schedulers
-- do not expire mid-batch while remaining safely bounded.
do $migration$
declare
  original text := pg_get_functiondef('private_generation.claim_due_generation_jobs(text)'::regprocedure);
  marker text := $m$lease_expires_at = now() + interval '45 minutes'$m$;
  replacement text := $r$lease_expires_at = now() + interval '2 hours'$r$;
begin
  if cardinality(string_to_array(original, marker)) <> 2 then
    raise exception 'Expected exact single 45-minute lease assignment in private_generation.claim_due_generation_jobs(text)';
  end if;
  execute replace(original, marker, replacement);
end;
$migration$;
