-- Only new main submissions while an opted-in worker is online. No historic backfill.
create table private_generation.reviewer_heartbeat (
  singleton boolean primary key default true check(singleton),
  seen_at timestamptz not null
);
create table private_generation.submission_reviews (
  material_id uuid primary key references public.student_material_submissions(material_id) on delete cascade,
  created_at timestamptz not null default now(),
  available_at timestamptz not null default now(),
  state text not null default 'pending' check(state in ('pending','running','failed','completed')),
  attempts integer not null default 0 check(attempts between 0 and 2),
  lease uuid, expires_at timestamptz, finished_at timestamptz,
  report jsonb, telemetry jsonb,
  check ((state='completed')=(report is not null))
);
create index submission_reviews_due on private_generation.submission_reviews(available_at) where state='pending';
alter table private_generation.submission_reviews enable row level security;
alter table private_generation.reviewer_heartbeat enable row level security;
revoke all on private_generation.submission_reviews, private_generation.reviewer_heartbeat from public, anon, authenticated;

create function private_generation.enqueue_submission_review() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists(select from private_generation.reviewer_heartbeat where seen_at>now()-interval '20 minutes') then
    insert into private_generation.submission_reviews(material_id) values(new.material_id) on conflict do nothing;
  end if;
  return new;
exception when others then
  raise warning 'REVIEW_ENQUEUE_FAILED';
  return new;
end $$;
revoke all on function private_generation.enqueue_submission_review() from public,anon,authenticated;
create trigger enqueue_submission_review after insert on public.student_material_submissions
for each row execute function private_generation.enqueue_submission_review();

create function public.claim_submission_review() returns jsonb
language plpgsql security definer set search_path='' as $$
declare job private_generation.submission_reviews; evidence jsonb;
begin
  insert into private_generation.reviewer_heartbeat(seen_at) values(now())
    on conflict(singleton) do update set seen_at=now();
  -- Do not repeat a possibly paid call after a worker crash.
  update private_generation.submission_reviews set state='failed',lease=null,finished_at=now()
    where (state='running' and expires_at<=now()) or (state='pending' and created_at<now()-interval '24 hours');
  update private_generation.submission_reviews set state='running',attempts=attempts+1,
    lease=gen_random_uuid(), expires_at=now()+interval '2 minutes'
  where material_id=(select material_id from private_generation.submission_reviews
    where state='pending' and available_at<=now() order by available_at,material_id limit 1 for update skip locked)
  returning * into job;
  if not found then return null; end if;
  begin
    select private_generation.student_performance_capsule(s.child_id,s.submitted_at,s.material_id)
      into strict evidence from public.student_material_submissions s where s.material_id=job.material_id;
  exception when others then
    update private_generation.submission_reviews set state='failed',lease=null,finished_at=now()
      where material_id=job.material_id;
    return null;
  end;
  return jsonb_build_object('materialId',job.material_id,'lease',job.lease,'evidence',evidence);
end $$;

create function public.finish_submission_review(p_material_id uuid,p_lease uuid,p_report jsonb,p_telemetry jsonb,p_retry boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if p_report is not null and not coalesce(
    p_report#>>'{reviewerGuidance,materialId}'=p_material_id::text
    and p_report#>'{reviewerGuidance,advisoryOnly}'='true'::jsonb
    and jsonb_array_length(p_report#>'{reviewerGuidance,observations}') between 0 and 3
    and length(p_report->>'childZh') between 1 and 200 and length(p_report->>'parentZh') between 1 and 200
    and octet_length(p_report::text)<16384,false) then raise exception 'INVALID_REVIEW'; end if;
  update private_generation.submission_reviews set
    state=case when p_report is not null then 'completed' when p_retry and attempts<2 then 'pending' else 'failed' end,
    finished_at=case when p_report is null and p_retry and attempts<2 then null else now() end,
    available_at=now()+interval '60 seconds',lease=null,expires_at=null,report=p_report,telemetry=p_telemetry
    where material_id=p_material_id and state='running' and lease=p_lease and expires_at>now();
  return found;
end $$;

-- Only the Edge service can request a desk projection or an already authorized LINE projection.
create function public.read_submission_review(p_material_id uuid,p_child_id uuid default null,p_line boolean default false)
returns jsonb language sql stable security definer set search_path='' as $$
  select case
    when r.state='completed' then jsonb_build_object('text',case when p_child_id is null or p_line then r.report->>'parentZh' else r.report->>'childZh' end)
    when r.state in ('pending','running') and r.created_at>now()-interval '20 minutes'
      and (r.state='pending' or r.expires_at>now())
      then jsonb_build_object('pending',true,'live',exists(select from private_generation.reviewer_heartbeat where seen_at>now()-interval '12 seconds'))
  end
  from private_generation.submission_reviews r
  join public.student_material_submissions s using(material_id)
  join public.children c on c.id=s.child_id
  where r.material_id=p_material_id and (
    (p_child_id is null and not p_line and c.parent_id=auth.uid())
    or (auth.role()='service_role' and p_child_id=c.id and (p_line or c.study_desk_reveal_results))
  )
$$;
revoke all on function public.claim_submission_review(),public.finish_submission_review(uuid,uuid,jsonb,jsonb,boolean),
  public.read_submission_review(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.claim_submission_review(),public.finish_submission_review(uuid,uuid,jsonb,jsonb,boolean),
  public.read_submission_review(uuid,uuid,boolean) to service_role;
grant execute on function public.read_submission_review(uuid,uuid,boolean) to authenticated;

-- Use the same bounded source as S3. Never re-read a review for an already frozen job.
do $$
declare
  original text := pg_get_functiondef('public.worker_generation_context(uuid,text)'::regprocedure);
  anchor text := 'return base || jsonb_build_object(''learningMemory'',memory);';
begin
  if strpos(original,anchor)=0 or strpos(original,'if frozen is not null then return frozen;')=0
    then raise exception 'UNEXPECTED_CLAIM_CONTEXT'; end if;
  execute replace(original,anchor,$patch$
    memory := memory-'reviewerGuidance';
    select memory || coalesce((
      select jsonb_build_object('reviewerGuidance',r.report->'reviewerGuidance')
      from private_generation.submission_reviews r
      join public.student_material_submissions s using(material_id)
      where s.child_id=job.child_id and r.state='completed'
        and r.material_id=(evidence#>>'{recentSubmissions,0,materialId}')::uuid
        and r.finished_at<=now()
    ),'{}'::jsonb) into memory;
    return base || jsonb_build_object('learningMemory',memory);
  $patch$);
end $$;
