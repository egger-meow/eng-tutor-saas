-- One private, single-use approval for a synthetic first packet across re-registration.
create table private_generation.reviewer_trial (
  singleton boolean primary key default true check(singleton),
  identity_hash bytea not null check(octet_length(identity_hash)=32),
  expires_at timestamptz not null
);
alter table private_generation.reviewer_trial enable row level security;
revoke all on private_generation.reviewer_trial from public, anon, authenticated, service_role;

create or replace function private_generation.enqueue_submission_review() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select from private_generation.reviewer_heartbeat where seen_at>now()-interval '20 minutes')
    then return new; end if;
  delete from private_generation.reviewer_trial t
    using public.children c, public.parent_line_bindings b, public.materials m
    where c.id=new.child_id and c.is_active and b.parent_id=c.parent_id
      and m.id=new.material_id and m.child_id=c.id
      and m.material_week=(select min(first_packet.material_week)
        from public.materials first_packet where first_packet.child_id=c.id)
      and t.expires_at>now()
      and t.identity_hash=sha256(convert_to(b.line_user_id||':'||c.display_name,'UTF8'));
  if found then
    insert into private_generation.submission_reviews(material_id) values(new.material_id);
  end if;
  return new;
exception when others then
  raise warning 'REVIEW_ENQUEUE_FAILED';
  return new;
end $$;
