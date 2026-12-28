-- One shared UTC ledger. Never release a reservation after an uncertain network outcome.
create table private_generation.review_budget (
  day date primary key,
  ceiling integer not null,
  reserved integer not null default 0 check (reserved between 0 and ceiling)
);
alter table private_generation.review_budget enable row level security;
revoke all on private_generation.review_budget from public,anon,authenticated;
alter table private_generation.submission_reviews add column reserved_attempt integer not null default 0;

create function public.reserve_submission_review(p_material_id uuid,p_lease uuid,p_daily integer,p_reserve integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare today date := (now() at time zone 'UTC')::date;
begin
  if not coalesce(p_daily between 1 and 1000000000 and p_reserve between 1 and p_daily,false)
    then return false; end if;
  perform 1 from private_generation.submission_reviews
    where material_id=p_material_id and state='running' and lease=p_lease and expires_at>now()
      and reserved_attempt<attempts for update;
  if not found then return false; end if;
  insert into private_generation.review_budget(day,ceiling) values(today,p_daily) on conflict do nothing;
  update private_generation.review_budget set reserved=reserved+p_reserve
    where day=today and ceiling=p_daily and reserved<=ceiling-p_reserve;
  if not found then return false; end if;
  update private_generation.submission_reviews set reserved_attempt=attempts where material_id=p_material_id;
  return true;
end $$;

create function public.submission_review_health()
returns jsonb language sql stable security definer set search_path='' as $$
  with summary as (
    select count(*) filter(where (state='pending' and available_at<now()-interval '15 minutes')
      or (state='running' and expires_at<=now())) as overdue,
      count(*) filter(where finished_at>now()-interval '1 hour' and
        (state='failed' or telemetry->>'skipped'='invalid_advice')) as errors
    from private_generation.submission_reviews
  )
  select jsonb_build_object('overdue',overdue,'errors',errors,'reservedMicroUsd',coalesce(reserved,0),
    'alert',overdue>0 or errors>0 or coalesce(reserved>=ceiling*0.8,false))
  from summary left join private_generation.review_budget on day=(now() at time zone 'UTC')::date
$$;
revoke all on function public.reserve_submission_review(uuid,uuid,integer,integer),
  public.submission_review_health() from public,anon,authenticated;
grant execute on function public.reserve_submission_review(uuid,uuid,integer,integer),
  public.submission_review_health() to service_role;

select cron.schedule('paperbond-review-retention','21 3 * * *',$cleanup$
  delete from private_generation.submission_reviews where created_at<now()-interval '90 days';
  delete from private_generation.review_budget where day<(now() at time zone 'UTC')::date-90;
$cleanup$);

create or replace function public.read_submission_review(p_material_id uuid,p_child_id uuid default null,p_line boolean default false)
returns jsonb language sql stable security definer set search_path='' as $$
  select case
    when r.state='completed' then jsonb_build_object('text',case when p_child_id is null or p_line then r.report->>'parentZh' else r.report->>'childZh' end) ||
      case when p_line then '{}'::jsonb else jsonb_strip_nulls(jsonb_build_object(
        'focus',r.report->>'focus','source',r.report->>'source','questionId',r.report->>'questionId')) end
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
