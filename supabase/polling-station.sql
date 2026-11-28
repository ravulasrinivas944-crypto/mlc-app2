-- Polling station number, polling station name and serial number for each member.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run more than once.
-- All start empty; the team fills them in from the app.

alter table public.members add column if not exists ps_no text not null default '';
alter table public.members add column if not exists ps_name text not null default '';
alter table public.members add column if not exists serial_no text not null default '';

create index if not exists members_ps_no_idx on public.members (ps_no);
