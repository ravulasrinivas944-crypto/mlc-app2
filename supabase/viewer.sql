-- View-only logins (for people who only explore the app).
-- A viewer can read voters, families and wards, but cannot add, change or delete anything,
-- and only ever receives masked phone numbers (e.g. 98••••••21) from the server.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run more than once.
-- To add or remove a viewer later:  insert into public.app_viewers (email) values ('name@gmail.com');
--                                   delete from public.app_viewers where email = 'name@gmail.com';

create table if not exists public.app_viewers (
  email text primary key,
  added_at timestamptz not null default now()
);
alter table public.app_viewers enable row level security;
grant select on public.app_viewers to authenticated;
drop policy if exists "Users can see whether they are view-only" on public.app_viewers;
create policy "Users can see whether they are view-only" on public.app_viewers
  for select to authenticated using (lower(email) = lower(auth.jwt() ->> 'email'));

create or replace function public.is_viewer() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_viewers where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
grant execute on function public.is_viewer() to authenticated;

-- members: the team keeps full access; viewers get no direct access (they read the masked view below)
drop policy if exists "team all" on public.members;
drop policy if exists "team read" on public.members;
drop policy if exists "team insert" on public.members;
drop policy if exists "team update" on public.members;
drop policy if exists "team delete" on public.members;
create policy "team read" on public.members for select to authenticated using (not (select public.is_viewer()));
create policy "team insert" on public.members for insert to authenticated with check (not (select public.is_viewer()));
create policy "team update" on public.members for update to authenticated using (not (select public.is_viewer())) with check (not (select public.is_viewer()));
create policy "team delete" on public.members for delete to authenticated using (not (select public.is_viewer()));

-- app_settings (messages, contact ticks): read for everyone signed in, changes only for the team
drop policy if exists "team all" on public.app_settings;
drop policy if exists "team read" on public.app_settings;
drop policy if exists "team insert" on public.app_settings;
drop policy if exists "team update" on public.app_settings;
drop policy if exists "team delete" on public.app_settings;
create policy "team read" on public.app_settings for select to authenticated using (true);
create policy "team insert" on public.app_settings for insert to authenticated with check (not (select public.is_viewer()));
create policy "team update" on public.app_settings for update to authenticated using (not (select public.is_viewer())) with check (not (select public.is_viewer()));
create policy "team delete" on public.app_settings for delete to authenticated using (not (select public.is_viewer()));

-- members_masked: what viewers read. Runs as its owner (so it can see members) but returns rows
-- only to viewers, with the phone number masked on the server.
create or replace view public.members_masked as
select id, ward, name, rel_type, rel_name, house, street,
       case when coalesce(phone, '') = '' then phone
            else left(phone, 2) || repeat('•', greatest(length(phone) - 4, 0)) || right(phone, 2) end as phone,
       village, age, review, updated_at, status, ps_no, ps_name, serial_no, family_tag
from public.members
where (select public.is_viewer());
-- read-only: Supabase gives new views full rights by default, and edits through this view would skip the
-- members rules, so everything except reading is taken away
revoke all on public.members_masked from anon, authenticated, public;
grant select on public.members_masked to authenticated;

-- the explore login
insert into public.app_viewers (email) values ('brs@gmail.com') on conflict (email) do nothing;
