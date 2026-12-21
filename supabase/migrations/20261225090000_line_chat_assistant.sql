-- LINE Official Account zero-LLM chat state (30-min human handoff mute) and unmatched message log.

create table public.line_chat_states (
  line_user_id text primary key,
  muted_until timestamptz,
  consecutive_fallbacks integer not null default 0 check (consecutive_fallbacks >= 0),
  last_fallback_at timestamptz,
  last_intent text,
  updated_at timestamptz not null default now()
);

create trigger line_chat_states_touch_updated_at
  before update on public.line_chat_states
  for each row execute function private_generation.touch_updated_at();

alter table public.line_chat_states enable row level security;

revoke all on table public.line_chat_states from public, anon, authenticated;
grant all on table public.line_chat_states to service_role;

create table public.line_unmatched_messages (
  id bigint generated always as identity primary key,
  line_user_id text not null,
  message_text text not null check (char_length(message_text) <= 500),
  reason text not null check (reason in ('fallback', 'handoff')),
  top_intent text,
  score numeric(6, 2) not null default 0,
  created_at timestamptz not null default now()
);

create index line_unmatched_messages_created_at_idx
  on public.line_unmatched_messages (created_at desc);

alter table public.line_unmatched_messages enable row level security;

revoke all on table public.line_unmatched_messages from public, anon, authenticated;
grant all on table public.line_unmatched_messages to service_role;

comment on table public.line_unmatched_messages is
  'LINE OA messages the zero-LLM assistant could not answer or that requested a human; used to extend line-intent-corpus. Retained 180 days.';
