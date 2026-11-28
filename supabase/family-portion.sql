-- Owner / Tenant marker for members who share a house number but are a different family (rent).
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run more than once.
-- Empty = the app works out the family automatically.

alter table public.members add column if not exists family_tag text not null default '';
