-- The interactive path allows an explicit next request without parent feedback.
-- Amend only the test-mode arms in the mandatory and normal candidate lists.
do $migration$
declare
  original text := pg_get_functiondef('private_generation.claim_due_generation_jobs(text)'::regprocedure);
  marker text := '(job.source_material_id is null or exists (';
  replacement text := $predicate$(job.source_material_id is null or exists (
              select 1
              from public.material_generation_requests as req
              join public.student_material_submissions as submitted
                on submitted.material_id = req.source_material_id
               and submitted.child_id = req.child_id
              where req.child_id = job.child_id
                and req.source_material_id = job.source_material_id
                and req.generation_job_id = job.id
                and submitted.submitted_at is not null
            ) or exists ($predicate$;
begin
  if cardinality(string_to_array(original, marker)) <> 3
     or strpos(original, 'req.generation_job_id = job.id') > 0 then
    raise exception 'Unexpected test-mode candidate predicates';
  end if;
  execute replace(original, marker, replacement);
end;
$migration$;
