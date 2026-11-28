-- Adds a voter registration status to every member record.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run.
-- Existing records get '' (unknown). Safe to run more than once.

alter table public.members
  add column if not exists status text not null default '';

alter table public.members
  drop constraint if exists members_status_check;
alter table public.members
  add constraint members_status_check
  check (status in ('', 'registered', 'not_registered'));

create index if not exists members_ward_status_idx
  on public.members (ward, status);
