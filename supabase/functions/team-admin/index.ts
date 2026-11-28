// Supabase Edge Function "team-admin": lets the admin account add, list, disable and reset team members.
// The service role key stays on Supabase's server; the app only sends the signed-in admin's token.
// Deploy: Supabase Dashboard > Edge Functions > Deploy a new function > Via editor > name "team-admin" > paste this file.
import { createClient } from 'npm:@supabase/supabase-js@2';

const ADMIN_EMAIL = 'ravulasrinivas994@gmail.com';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: who, error: whoError } = await admin.auth.getUser(token);
    if (whoError || !who.user || (who.user.email || '').toLowerCase() !== ADMIN_EMAIL) {
      return json({ error: 'Only the admin can manage team members.' }, 403);
    }
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '');

    if (action === 'list') {
      const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (error) throw error;
      const now = Date.now();
      return json({
        users: data.users.map((u) => ({
          id: u.id,
          email: u.email,
          name: (u.user_metadata && u.user_metadata.name) || '',
          created_at: u.created_at,
          last_sign_in_at: u.last_sign_in_at,
          disabled: !!(u.banned_until && Date.parse(u.banned_until) > now),
          admin: (u.email || '').toLowerCase() === ADMIN_EMAIL,
        })),
      });
    }

    if (action === 'create') {
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const name = String(body.name || '').trim();
      if (!/^\S+@\S+\.\S+$/.test(email)) return json({ error: 'Enter a valid email address.' }, 400);
      if (password.length < 8) return json({ error: 'Password must be at least 8 characters.' }, 400);
      const { data, error } = await admin.auth.admin.createUser({
        email, password, email_confirm: true, user_metadata: { name },
      });
      if (error) return json({ error: error.message }, 400);
      return json({ user: { id: data.user.id, email, name } });
    }

    const id = String(body.id || '');
    if (!id) return json({ error: 'Missing team member.' }, 400);
    if (id === who.user.id && action !== 'password') return json({ error: 'You cannot change your own admin account here.' }, 400);

    if (action === 'disable' || action === 'enable') {
      const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: action === 'disable' ? '876000h' : 'none' });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    if (action === 'password') {
      const password = String(body.password || '');
      if (password.length < 8) return json({ error: 'Password must be at least 8 characters.' }, 400);
      const { error } = await admin.auth.admin.updateUserById(id, { password });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    if (action === 'rename') {
      const { error } = await admin.auth.admin.updateUserById(id, { user_metadata: { name: String(body.name || '').trim() } });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    return json({ error: 'Unknown action.' }, 400);
  } catch (e) {
    return json({ error: String((e && (e as Error).message) || e) }, 500);
  }
});
