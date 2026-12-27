import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/* Starts the app's provider like on a phone: real Supabase library, real sync engine, made-up network. */
let server: 'works' | 'no signal' | 'refuses the login' = 'works';
const HOUR = 3600, KEY = 'sb-ggpxcjwuitnxvfamsust-auth-token';
const login = (secondsLeft: number) => ({
  access_token: 'token', refresh_token: 'refresh', token_type: 'bearer', expires_in: HOUR, expires_at: Math.floor(Date.now() / 1000) + secondsLeft,
  user: { id: 'u1', email: 'ramesh@team.test', aud: 'authenticated', app_metadata: {}, user_metadata: { name: 'Ramesh' }, created_at: '2026-01-01T00:00:00Z' },
});
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const members = [1, 2, 3].map((n) => ({ id: 'm' + n, ward: '3', name: 'Member ' + n, updated_at: '2026-12-01T00:00:00Z' }));
const serverFetch = async (input: unknown) => {
  const path = new URL(String(input)).pathname;
  if (server === 'no signal') throw new TypeError('Failed to fetch');
  if (path === '/auth/v1/token') return server === 'works' ? json(200, login(HOUR)) : json(400, { code: 'refresh_token_not_found', message: 'Invalid Refresh Token' });
  return json(200, path === '/rest/v1/members' ? members : []);
};

let root: Root | null = null, screen: HTMLElement;
/** Lets saved data load and React draw, while the clock moves on. */
const pass = (ms: number) => act(async () => { for (let t = 0; t <= ms; t += 1000) { await vi.advanceTimersByTimeAsync(Math.min(ms, 1000)); for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); } });
/** Opens the app from scratch, as after Android closed it in the background. */
async function open() {
  vi.resetModules();
  const { AppProvider, useApp, useData } = await import('./context');
  const Screen = () => { const a = useApp(), d = useData(); return <p>{a.session === undefined ? 'starting' : a.session ? `${a.name}: ${d.members.length} members` : 'login page'}</p>; };
  screen = document.body.appendChild(document.createElement('div'));
  root = createRoot(screen);
  await act(async () => root!.render(<AppProvider><Screen /></AppProvider>));
}
const close = async () => { await act(async () => root?.unmount()); root = null; };

beforeEach(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  vi.stubGlobal('fetch', serverFetch); vi.stubGlobal('BroadcastChannel', undefined);
  vi.stubGlobal('WebSocket', class { close() {} send() {} });
  server = 'works'; localStorage.clear();
});
afterEach(async () => { await close(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('opening the app', () => {
  it('without signal, hours after the last use: the saved list, never the login page', async () => {
    localStorage.setItem(KEY, JSON.stringify(login(HOUR)));
    await open(); await pass(3000); // with signal: downloads the list and saves it on the phone
    expect(screen.textContent).toBe('Ramesh: 3 members');
    await close();

    vi.setSystemTime(Date.now() + 5 * HOUR * 1000); server = 'no signal';
    await open(); await pass(500);
    expect(screen.textContent).toBe('Ramesh: 3 members');
    await pass(90_000); // the library gives up after 25 seconds and reports "no login"
    expect(screen.textContent).toBe('Ramesh: 3 members');
  });

  it('shows the login page when the server refuses the saved login', async () => {
    localStorage.setItem(KEY, JSON.stringify(login(-HOUR))); server = 'refuses the login';
    await open(); await pass(2000);
    expect(screen.textContent).toBe('login page');
  });

  it('shows the login page on a phone nobody signed in on', async () => {
    await open(); await pass(500);
    expect(screen.textContent).toBe('login page');
  });
});
