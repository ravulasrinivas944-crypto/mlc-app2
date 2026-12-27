-- MLA voters: the Assembly electoral roll of Nalgonda (AC 92), kept apart from the MLC list (public.members).
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run more than once.
-- The team can read it, only the admin can add to it, and view-only logins do not see it.
-- It changes nothing in the MLC tables.

create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;
set search_path = public, extensions;

create table if not exists public.mla_parts (
  part_no integer primary key,
  name text not null default '',
  voters integer not null default 0,
  male integer not null default 0,
  female integer not null default 0,
  phones integer not null default 0 -- how many phone numbers the team has collected
);

create table if not exists public.mla_voters (
  part_no integer not null references public.mla_parts (part_no) on delete cascade,
  serial integer not null,
  name text not null,
  rel_type text not null default '',
  rel_name text not null default '',
  house text not null default '',
  age smallint,
  gender text not null default '',
  epic text not null default '',
  phone text not null default '', -- not in the roll: collected by the team, kept when the roll is imported again
  search text generated always as (lower(name || ' ' || rel_name || ' ' || house || ' ' || epic)) stored,
  primary key (part_no, serial)
);
-- finds any part of a name, house number or voter ID quickly among 2 lakh voters
create index if not exists mla_voters_search_idx on public.mla_voters using gin (search gin_trgm_ops);

alter table public.mla_parts enable row level security;
alter table public.mla_voters enable row level security;
revoke all on public.mla_parts, public.mla_voters from anon, authenticated;
grant select, insert, update, delete on public.mla_parts, public.mla_voters to authenticated;

drop policy if exists "team read" on public.mla_parts;
drop policy if exists "team read" on public.mla_voters;
create policy "team read" on public.mla_parts for select to authenticated using (not (select public.is_viewer()));
create policy "team read" on public.mla_voters for select to authenticated using (not (select public.is_viewer()));

drop policy if exists "admin write" on public.mla_parts;
drop policy if exists "admin write" on public.mla_voters;
create policy "admin write" on public.mla_parts for all to authenticated
  using ((select lower(auth.jwt() ->> 'email')) = 'ravulasrinivas994@gmail.com')
  with check ((select lower(auth.jwt() ->> 'email')) = 'ravulasrinivas994@gmail.com');
create policy "admin write" on public.mla_voters for all to authenticated
  using ((select lower(auth.jwt() ->> 'email')) = 'ravulasrinivas994@gmail.com')
  with check ((select lower(auth.jwt() ->> 'email')) = 'ravulasrinivas994@gmail.com');

-- Search used by the app: every word must appear in the name, relation, house number or voter ID.
-- It runs as its owner because the row rules above would stop the search index from being used; so it checks the login itself.
create or replace function public.mla_search(q text)
returns table (part_no integer, serial integer, name text, rel_type text, rel_name text, house text, age smallint, gender text, epic text, phone text)
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  pats text[];
  longest text;
begin
  if auth.uid() is null or public.is_viewer() or length(trim(q)) < 3 then return; end if;
  select array_agg('%' || replace(replace(replace(w, '\', '\\'), '%', '\%'), '_', '\_') || '%' order by length(w) desc)
    into pats from regexp_split_to_table(lower(trim(q)), '\s+') as w where w <> '';
  longest := pats[1];
  return query
    select v.part_no, v.serial, v.name, v.rel_type, v.rel_name, v.house, v.age, v.gender, v.epic, v.phone
    from public.mla_voters v
    where v.search like longest and v.search like all (pats)
    order by v.part_no, v.serial limit 60;
end $$;
revoke all on function public.mla_search(text) from public, anon;
grant execute on function public.mla_search(text) to authenticated;

-- The team may change only one thing in the roll: a voter's phone number (empty removes it).
create or replace function public.mla_set_phone(p_part integer, p_serial integer, p_phone text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_viewer() then raise exception 'Not allowed'; end if;
  if p_phone <> '' and p_phone !~ '^[6-9][0-9]{9}$' then raise exception 'Not a valid mobile number'; end if;
  update public.mla_voters set phone = p_phone where part_no = p_part and serial = p_serial;
  if not found then raise exception 'This voter is not in the list'; end if;
  update public.mla_parts set phones = (select count(*) from public.mla_voters where part_no = p_part and phone <> '') where part_no = p_part;
end $$;
revoke all on function public.mla_set_phone(integer, integer, text) from public, anon;
grant execute on function public.mla_set_phone(integer, integer, text) to authenticated;
