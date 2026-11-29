-- Member ids are UUIDs, so tester_activity.member_id must be text (it was bigint, so the member was never saved).
-- Then copy each phone's saved Call/SMS/WhatsApp ticks (app_settings) into tester_activity as 'backfill'
-- rows, so contacts made before this fix show in the team view. Reports do not count backfill rows as new contacts.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run more than once.

alter table public.tester_activity alter column member_id type text using member_id::text;

insert into public.tester_activity (user_id, user_email, action, record_count, created_at, member_id, ward, detail)
select u.id, lower(u.email), 'contact_' || x.p[3], 1, (x.value ->> 'at')::timestamptz, m.id::text, m.ward, 'backfill'
from (
  select regexp_match(s.key, '^contact_status_([0-9a-f-]{36})_([0-9a-f-]{36})_(call|sms|whatsapp)$') as p, s.value
  from public.app_settings s
  where s.key like 'contact\_status\_%'
) x
join auth.users u on u.id::text = x.p[1]
join public.members m on m.id::text = x.p[2]
where x.p is not null
  and (x.value ->> 'at') is not null
  and (x.value ->> 'at')::timestamptz > now() - interval '60 days'
  and not exists (
    select 1 from public.tester_activity t
    where t.detail = 'backfill' and t.member_id = m.id::text and t.user_id = u.id
      and t.action = 'contact_' || x.p[3] and t.created_at = (x.value ->> 'at')::timestamptz
  );
