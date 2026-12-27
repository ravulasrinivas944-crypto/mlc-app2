import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isNetworkError } from './merge';

/* The real Supabase library on a made-up network. The app depends on how this library treats a login it cannot renew,
   so a library update that changes it must fail here and not on the team's phones. */
const HOUR = 3600;
const saved = (secondsLeft: number, token = 'old') => ({
  access_token: token, refresh_token: 'refresh-' + token, token_type: 'bearer', expires_in: HOUR, expires_at: Math.floor(Date.now() / 1000) + secondsLeft,
  user: { id: 'u1', email: 'a@b.test', aud: 'authenticated', app_metadata: {}, user_metadata: { name: 'Ramesh' }, created_at: '2026-01-01T00:00:00Z' },
});
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let login: 'works' | 'no signal' | 'refused' = 'works', data: 'works' | 'no signal' = 'works', online = true;
let sent: { path: string; auth: string | null }[] = [];
const serverFetch = async (input: unknown, init?: RequestInit) => {
  const path = new URL(String(input)).pathname, isLogin = path.startsWith('/auth/v1/');
  if ((isLogin ? login : data) === 'no signal') throw new TypeError('Failed to fetch');
  sent.push({ path, auth: new Headers(init?.headers).get('Authorization') });
  if (path === '/auth/v1/token') return login === 'refused' ? json(400, { code: 'refresh_token_not_found', message: 'Invalid Refresh Token: Refresh Token Not Found' }) : json(200, saved(HOUR, 'new'));
  return path === '/auth/v1/logout' ? new Response(null, { status: 204 }) : json(200, []);
};

/** Opens the app's client on a phone whose saved login has this many seconds left. */
async function open(secondsLeft: number) {
  vi.resetModules();
  const lib = await import('../lib/supabase');
  localStorage.setItem(lib.LOGIN_KEY, JSON.stringify(saved(secondsLeft)));
  return { ...lib, ...(await import('./login')) };
}
/** Runs a request while the clock moves on (the library tries a renewal for about 25 seconds). */
async function after<T>(ms: number, p: PromiseLike<T>) { const r = Promise.resolve(p); await vi.advanceTimersByTimeAsync(ms); return r; }

beforeEach(() => {
  login = data = 'works'; online = true; sent = []; localStorage.clear();
  vi.useFakeTimers(); vi.stubGlobal('fetch', serverFetch); vi.stubGlobal('BroadcastChannel', undefined);
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('login saved on the phone', () => {
  it('uses the name under which the library saved the login until now', async () => {
    expect((await open(HOUR)).LOGIN_KEY).toBe('sb-ggpxcjwuitnxvfamsust-auth-token');
  });

  it('is still there after the library gave up renewing it without signal', async () => {
    login = data = 'no signal';
    const app = await open(-2 * HOUR);
    const { data: d } = await after(40_000, app.sb.auth.getSession());
    expect(d.session).toBeNull(); // the library itself reports "no login"
    expect(app.savedLogin()?.user).toMatchObject({ id: 'u1', user_metadata: { name: 'Ramesh' } });
  });

  it('is gone when the server refuses it', async () => {
    login = 'refused';
    const app = await open(-2 * HOUR);
    await after(1000, app.sb.auth.getSession());
    expect(app.savedLogin()).toBeNull();
  });

  it('never lets a request out without the login', async () => {
    login = 'no signal';
    const app = await open(-2 * HOUR);
    const { error } = await after(60_000, app.sb.from('members').update({ status: 'registered' }).eq('id', 'x'));
    expect(sent).toHaveLength(0);
    expect(isNetworkError(error)).toBe(true); // so the edit is kept and sent again later
  });

  it('is renewed at once when signal is back', async () => {
    login = 'no signal';
    const app = await open(-2 * HOUR);
    await after(40_000, app.sb.auth.getSession());
    login = 'works';
    expect((await after(1000, app.sb.auth.getSession())).data.session).toBeNull(); // on its own the library waits a minute
    app.allowRenew();
    expect((await after(1000, app.sb.auth.getSession())).data.session?.access_token).toBe('new');
    await after(1000, app.sb.from('members').select('*'));
    expect(sent.at(-1)).toEqual({ path: '/rest/v1/members', auth: 'Bearer new' });
  });
});

describe('log out', () => {
  it('tells the server and removes the login', async () => {
    const app = await open(HOUR);
    await after(1000, app.logOut());
    expect(sent).toEqual([{ path: '/auth/v1/logout', auth: 'Bearer old' }]);
    expect(app.savedLogin()).toBeNull();
  });

  it.each([['no signal', false], ['weak signal', true]])('also works with %s', async (_, phoneSaysOnline) => {
    login = data = 'no signal'; online = phoneSaysOnline;
    const app = await open(-2 * HOUR);
    await after(5000, app.logOut());
    expect(app.savedLogin()).toBeNull();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(app.savedLogin()).toBeNull(); // and it does not come back
  });
});
