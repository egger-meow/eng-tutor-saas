-- Public 3-minute CAP weakness checkup front door (/checkup)
-- Stores anonymous, time-limited checkup sessions strictly accessible via service_role Edge Function.

create table if not exists public.public_checkup_sessions (
  id uuid primary key default gen_random_uuid(),
  session_token_hash text not null unique check (char_length(session_token_hash) = 64),
  anonymous_id text check (anonymous_id is null or char_length(trim(anonymous_id)) between 1 and 64),
  grade_stage text not null check (grade_stage in ('incoming_grade_7', 'grade_7', 'grade_8', 'grade_9')),
  item_ids jsonb not null check (jsonb_typeof(item_ids) = 'array' and jsonb_array_length(item_ids) = 8),
  passage_id text references public.assessment_passages (id) on delete set null,
  responses jsonb check (responses is null or jsonb_typeof(responses) = 'array'),
  result_summary jsonb check (result_summary is null or jsonb_typeof(result_summary) = 'object'),
  status text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  converted_child_id uuid references public.children (id) on delete set null,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  expires_at timestamptz not null default (now() + interval '30 days'),
  check ((status = 'completed') = (completed_at is not null)),
  check ((status = 'completed') = (result_summary is not null))
);

create index if not exists public_checkup_sessions_status_created_idx
  on public.public_checkup_sessions (status, created_at desc);

create index if not exists public_checkup_sessions_expires_idx
  on public.public_checkup_sessions (expires_at);

alter table public.public_checkup_sessions enable row level security;

revoke all on table public.public_checkup_sessions from public, anon, authenticated;
grant all on table public.public_checkup_sessions to service_role;

-- Extend first-party funnel analytics for the /checkup front door.
alter table public.funnel_events
  drop constraint if exists funnel_events_event_name_check;

alter table public.funnel_events
  add constraint funnel_events_event_name_check check (
    event_name in (
      'landing_view',
      'sample_click',
      'free_trial_click',
      'email_submit',
      'auth_complete',
      'child_form_start',
      'child_created',
      'onboarding_complete',
      'existing_parent_detected',
      'additional_child_confirmed',
      'pending_onboarding_discarded',
      'child_archived',
      'checkup_view',
      'checkup_start',
      'checkup_complete',
      'checkup_share_click',
      'checkup_to_onboarding_click'
    )
  );

create or replace function public.record_funnel_event(
  p_event_name text,
  p_anonymous_id text,
  p_path text default null,
  p_referrer text default null,
  p_utm_source text default null,
  p_utm_medium text default null,
  p_utm_campaign text default null,
  p_utm_content text default null,
  p_device_class text default null,
  p_metadata jsonb default '{}'::jsonb,
  p_session_id text default null,
  p_child_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_event_id uuid;
  v_clean_metadata jsonb;
  v_child_id uuid;
begin
  if p_event_name is null or p_event_name not in (
    'landing_view',
    'sample_click',
    'free_trial_click',
    'email_submit',
    'auth_complete',
    'child_form_start',
    'child_created',
    'onboarding_complete',
    'existing_parent_detected',
    'additional_child_confirmed',
    'pending_onboarding_discarded',
    'child_archived',
    'checkup_view',
    'checkup_start',
    'checkup_complete',
    'checkup_share_click',
    'checkup_to_onboarding_click'
  ) then
    raise exception 'INVALID_EVENT_NAME';
  end if;

  if p_anonymous_id is null or trim(p_anonymous_id) = '' or char_length(trim(p_anonymous_id)) > 64 then
    raise exception 'INVALID_ANONYMOUS_ID';
  end if;

  v_user_id := auth.uid();

  if p_child_id is not null then
    if v_user_id is not null then
      select id into v_child_id
      from public.children
      where id = p_child_id and parent_id = v_user_id
      limit 1;
    else
      v_child_id := null;
    end if;
  else
    v_child_id := null;
  end if;

  if p_metadata is null or jsonb_typeof(p_metadata) <> 'object' then
    v_clean_metadata := '{}'::jsonb;
  else
    v_clean_metadata := p_metadata - array['ip', 'email', 'name', 'phone', 'address', 'password', 'child_name', 'raw_ip'];
  end if;

  insert into public.funnel_events (
    event_name,
    anonymous_id,
    user_id,
    child_id,
    session_id,
    path,
    referrer,
    utm_source,
    utm_medium,
    utm_campaign,
    utm_content,
    device_class,
    metadata
  ) values (
    p_event_name,
    trim(p_anonymous_id),
    v_user_id,
    v_child_id,
    nullif(trim(p_session_id), ''),
    nullif(trim(p_path), ''),
    nullif(trim(p_referrer), ''),
    nullif(trim(p_utm_source), ''),
    nullif(trim(p_utm_medium), ''),
    nullif(trim(p_utm_campaign), ''),
    nullif(trim(p_utm_content), ''),
    case when p_device_class in ('desktop', 'mobile', 'tablet') then p_device_class else 'unknown' end,
    v_clean_metadata
  )
  returning id into v_event_id;

  return v_event_id;
end;
$$;

revoke all on function public.record_funnel_event(
  text, text, text, text, text, text, text, text, text, jsonb, text, uuid
) from public;

grant execute on function public.record_funnel_event(
  text, text, text, text, text, text, text, text, text, jsonb, text, uuid
) to anon, authenticated, service_role;
