-- Let every signed-in team member see who contacted whom (Call / SMS / WhatsApp),
-- so the same person is not called twice. Other activity (sign-ins, edits) stays admin-only.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run more than once.

drop policy if exists "Team can read contact activity" on public.tester_activity;
create policy "Team can read contact activity"
  on public.tester_activity
  for select
  to authenticated
  using (action like 'contact\_%');

create index if not exists tester_activity_contact_idx
  on public.tester_activity (created_at desc)
  where action like 'contact\_%';

-- Live updates in the app when a teammate contacts someone
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tester_activity'
  ) then
    alter publication supabase_realtime add table public.tester_activity;
  end if;
end $$;
