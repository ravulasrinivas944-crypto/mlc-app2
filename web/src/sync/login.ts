/* The login saved on this phone.
   The Supabase library needs the server to renew a login older than an hour, and reports "no login" while it cannot reach it.
   The team works in places without signal, so the app keeps using the saved login. The library deletes it only on a real
   log out or when the server refuses it (access disabled, password changed). */
import type { Session } from '@supabase/supabase-js';
import { ls } from '../lib/ls';
import { LOGIN_KEY, sb } from '../lib/supabase';

/** The saved login, read without the network. null: never signed in, logged out, or refused by the server. */
export function savedLogin(): Session | null {
  try { const s = JSON.parse(ls.get(LOGIN_KEY) || 'null') as Session | null; return s?.user?.id && s.refresh_token ? s : null; } catch { return null; }
}

/** Lets the library try to renew the login now. For a minute after a failed try it would only repeat that failure, even with signal. */
export function allowRenew() { (sb.auth as unknown as { lastRefreshFailure: unknown }).lastRefreshFailure = null; }

/** Logs out on this phone. Without signal the library cannot tell the server and would keep the login, so it is deleted here. */
export async function logOut() {
  if (navigator.onLine) await Promise.race([sb.auth.signOut().catch(() => {}), new Promise((r) => setTimeout(r, 5000))]);
  if (savedLogin()) ls.set(LOGIN_KEY, null);
}
