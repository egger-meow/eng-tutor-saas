-- No historical replay. Activate per deployment after the worker is ready.
create extension if not exists pg_net with schema extensions;
create table private_generation.reviewer_dispatch (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false,
  project_ref text check(project_ref ~ '^[a-z0-9]{20}$'),
  wake_token text not null default encode(extensions.gen_random_bytes(32),'hex')
);
alter table private_generation.reviewer_dispatch enable row level security;
revoke all on private_generation.reviewer_dispatch from public,anon,authenticated,service_role;
insert into private_generation.reviewer_dispatch default values;

create function private_generation.wake_reviewer() returns bigint
language sql security definer set search_path='' as $$
  -- Never place a reusable credential in the extension's request queue.
  with request as (select floor(extract(epoch from statement_timestamp()))::bigint::text as stamp)
  select net.http_post(
    url:='https://'||project_ref||'.supabase.co/functions/v1/submission-reviewer',
    headers:=jsonb_build_object('x-reviewer-time',stamp,
      'x-reviewer-wake',encode(extensions.hmac(stamp,wake_token,'sha256'),'hex'),
      'Content-Type','application/json'),
    body:='{}'::jsonb,timeout_milliseconds:=60000)
  from private_generation.reviewer_dispatch cross join request where enabled and project_ref is not null
$$;
revoke all on function private_generation.wake_reviewer() from public,anon,authenticated,service_role;

create or replace function private_generation.enqueue_submission_review() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists(select from private_generation.reviewer_dispatch where enabled)
    and exists(select from public.children where id=new.child_id and is_active) then
    insert into private_generation.submission_reviews(material_id) values(new.material_id)
      on conflict do nothing;
    if found then
      begin
        perform private_generation.wake_reviewer();
      exception when others then
        raise warning 'REVIEW_WAKE_FAILED';
      end;
    end if;
  end if;
  return new;
exception when others then
  raise warning 'REVIEW_ENQUEUE_FAILED';
  return new;
end $$;
drop table private_generation.reviewer_trial;

-- Recover missed wakes, backoff retries and expired leases even after downtime.
select cron.schedule('paperbond-submission-reviewer','* * * * *',
  'select private_generation.wake_reviewer()');

create or replace function public.read_submission_review(p_material_id uuid,p_child_id uuid default null,p_line boolean default false)
returns jsonb language sql stable security definer set search_path='' as $$
  select case
    when r.state='completed' then jsonb_build_object('text',case when p_child_id is null or p_line then r.report->>'parentZh' else r.report->>'childZh' end) ||
      case when p_line then jsonb_strip_nulls(jsonb_build_object('focus',case when r.report->>'source'='analysis' then r.report->>'focus' end))
      else jsonb_strip_nulls(jsonb_build_object(
        'analyses',(select jsonb_agg(jsonb_build_object(
          'questionId',a->>'questionId','focus',a->>'focus','quote',a->>'quote',
          'text',case when p_child_id is null then a->>'parentZh' else a->>'childZh' end,
          'practice',case when p_child_id is null then a->>'practice' end
        ) order by n) from jsonb_array_elements(r.report->'analyses') with ordinality as items(a,n)
          where s.results @> jsonb_build_array(jsonb_build_object('question_id',a->>'questionId','status','incorrect'))),
        'focus',r.report->>'focus','source',r.report->>'source','questionId',r.report->>'questionId')) end
    when r.state in ('pending','running') and r.created_at>now()-interval '20 minutes'
      and (r.state='pending' or r.expires_at>now())
      then jsonb_build_object('pending',true,'live',exists(select from private_generation.reviewer_heartbeat where seen_at>now()-interval '12 seconds'
        or (seen_at>now()-interval '2 minutes' and exists(
          select from private_generation.reviewer_dispatch where enabled and project_ref is not null))))
  end
  from private_generation.submission_reviews r
  join public.student_material_submissions s using(material_id)
  join public.children c on c.id=s.child_id
  where r.material_id=p_material_id and (
    (p_child_id is null and not p_line and c.parent_id=auth.uid())
    or (auth.role()='service_role' and p_child_id=c.id and (p_line or c.study_desk_reveal_results))
  )
$$;
