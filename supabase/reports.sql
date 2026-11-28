-- Richer activity data for the admin Reports screen.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run more than once.
-- Adds which member and ward each action was for, and a "status_change" action.

alter table public.tester_activity add column if not exists member_id bigint;
alter table public.tester_activity add column if not exists ward text;
alter table public.tester_activity add column if not exists detail text;

alter table public.tester_activity drop constraint if exists tester_activity_action_check;
alter table public.tester_activity add constraint tester_activity_action_check check (action in (
  'sign_in','member_add','member_edit','member_delete',
  'contact_call','contact_sms','contact_whatsapp','status_change'
));

create index if not exists tester_activity_member_idx on public.tester_activity (member_id);
