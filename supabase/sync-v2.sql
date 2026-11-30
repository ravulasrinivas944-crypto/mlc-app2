-- Faster sync for app v2: phones download only members changed since their last sync.
-- 1) members.updated_at is always set (on insert and on every update, by any app version)
-- 2) member_deletions remembers removed members so phones can drop them
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run more than once.

alter table public.members alter column updated_at set default now();
update public.members set updated_at = now() where updated_at is null;

create or replace function public.members_touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists members_touch_updated_at on public.members;
create trigger members_touch_updated_at
  before insert or update on public.members
  for each row execute function public.members_touch_updated_at();

create index if not exists members_updated_at_idx on public.members (updated_at, id);

create table if not exists public.member_deletions (
  member_id text primary key,
  deleted_at timestamptz not null default now()
);
create index if not exists member_deletions_deleted_at_idx on public.member_deletions (deleted_at);
alter table public.member_deletions enable row level security;
grant select on public.member_deletions to authenticated;
drop policy if exists "Signed-in users can read deletions" on public.member_deletions;
create policy "Signed-in users can read deletions" on public.member_deletions for select to authenticated using (true);

create or replace function public.members_remember_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.member_deletions (member_id, deleted_at) values (old.id::text, now())
  on conflict (member_id) do update set deleted_at = excluded.deleted_at;
  return old;
end $$;

drop trigger if exists members_remember_delete on public.members;
create trigger members_remember_delete
  after delete on public.members
  for each row execute function public.members_remember_delete();
