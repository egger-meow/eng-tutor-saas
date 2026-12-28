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
