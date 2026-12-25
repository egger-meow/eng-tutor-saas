-- WS 5: Global non-PII dictionary cache for Web Reader tap/selection word lookup.
-- Stores only public dictionary entries (no child_id, parent_id, or lesson prose).
-- All reads/writes go through the service-role `word-lookup` Edge Function.

create table if not exists public.dictionary_cache (
  lookup_key text primary key check (char_length(lookup_key) between 1 and 40),
  headword text not null,
  lemma text,
  part_of_speech text,
  ipa text,
  audio_url text,
  meaning_zh text,
  definition_en text,
  source text not null,
  hit_count integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_dictionary_cache_updated_at
  on public.dictionary_cache (updated_at desc);

alter table public.dictionary_cache enable row level security;

revoke all on table public.dictionary_cache from public, anon, authenticated;
grant all on table public.dictionary_cache to service_role;
