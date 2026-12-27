// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import code from '../public/sw.js?raw';

/* Runs the real public/sw.js with a made-up website and browser cache. A mistake there means an empty screen on the phones. */
const SITE = 'https://site.test/app/';
const abs = (r: string | { url: string }) => new URL(typeof r === 'string' ? r : r.url, SITE).href;
const release = (n: number) => ({ '': `<script src="./assets/app-${n}.js"></script><link href="./assets/app-${n}.css">`, [`assets/app-${n}.js`]: 'code ' + n, [`assets/app-${n}.css`]: 'style ' + n });
const OTHERS = { 'manifest.json': '{}', 'icons/icon-192.png': 'icon', 'offline.html': 'offline page', 'brand/leader.webp': 'photo', 'brand/monuments.webp': 'picture' };

let site: Record<string, string>, network: (path: string) => 'up' | 'down' | 'hangs', phoneFull: boolean, asked: string[];
let store: Map<string, Map<string, Response>>, on: Record<string, (e: unknown) => void>;

const fakeFetch = async (r: string | { url: string }) => {
  const path = abs(r).slice(SITE.length); asked.push(path);
  const how = network(path);
  if (how === 'hangs') return new Promise<Response>(() => {});
  if (how === 'down') throw new TypeError('Failed to fetch');
  return path in site ? new Response(site[path]) : new Response('not found', { status: 404 });
};
const cacheOf = (m: Map<string, Response>) => {
  const put = async (r: string | { url: string }, res: Response) => { if (phoneFull) throw new DOMException('full', 'QuotaExceededError'); m.set(abs(r), res); };
  const add = async (r: string) => { const res = await fakeFetch(r); if (!res.ok) throw new TypeError('Request failed'); await put(r, res); };
  return { put, add, addAll: (l: string[]) => Promise.all(l.map(add)), match: async (r: string | { url: string }) => m.get(abs(r))?.clone() };
};
const caches = {
  open: async (n: string) => { if (!store.has(n)) store.set(n, new Map()); return cacheOf(store.get(n)!); },
  keys: async () => [...store.keys()], delete: async (n: string) => store.delete(n),
};

/** Sends an event to the worker; gives its answer and a promise for the work it finishes in the background. */
function send(type: string, request?: { url: string; method: string; mode: string }) {
  const work: Promise<unknown>[] = []; let answer: Promise<Response> | undefined;
  on[type]({ request, waitUntil: (p: Promise<unknown>) => work.push(p), respondWith: (p: Promise<Response>) => { answer = p; } });
  return { answer, done: async () => { await answer; await Promise.all(work); } };
}
const get = (path: string, mode = 'no-cors') => send('fetch', { url: SITE + path, method: 'GET', mode });
const text = async (path: string, mode?: string) => (await get(path, mode).answer!).text();
const openApp = () => text('', 'navigate');

beforeEach(async () => {
  site = { ...release(1), ...OTHERS }; network = () => 'up'; phoneFull = false; asked = []; store = new Map(); on = {};
  const self = { addEventListener: (t: string, f: (e: unknown) => void) => { on[t] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} } };
  class Req { url: string; constructor(u: string) { this.url = abs(u); } }
  new Function('self', 'caches', 'fetch', 'Request', 'location', code)(self, caches, fakeFetch, Req, new URL(SITE + 'sw.js'));
  await send('install').done(); await send('activate').done();
  asked = [];
});
afterEach(() => { vi.useRealTimers(); });

describe('opening the app without signal', () => {
  it('works from the first visit on, with all its files', async () => {
    network = () => 'down';
    expect(await openApp()).toContain('app-1.js');
    expect(await text('assets/app-1.js')).toBe('code 1');
    expect(await text('assets/app-1.css')).toBe('style 1');
    expect(await text('brand/leader.webp')).toBe('photo');
  });

  it('keeps the old version when a new one arrives only partly', async () => {
    site = { ...release(2), ...OTHERS };
    network = (p) => (p.endsWith('.js') ? 'down' : 'up');
    expect(await openApp()).toContain('app-1.js');
    network = () => 'down';
    expect(await openApp()).toContain('app-1.js');
    expect(await text('assets/app-1.js')).toBe('code 1');
  });

  it('shows the no-internet page when nothing was saved', async () => {
    store.get('mlc-v2-2')!.delete(SITE + 'index.html'); network = () => 'down';
    expect(await openApp()).toBe('offline page');
  });
});

describe('opening the app with signal', () => {
  it('uses a new version at once and saves it as a whole', async () => {
    site = { ...release(2), ...OTHERS };
    expect(await openApp()).toContain('app-2.js');
    network = () => 'down';
    expect(await openApp()).toContain('app-2.js');
    expect(await text('assets/app-2.js')).toBe('code 2');
  });

  it('waits 3 seconds at most on a line that does not answer, and never for saved files', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] }); network = () => 'hangs';
    let shown = ''; openApp().then((t) => { shown = t; });
    await vi.advanceTimersByTimeAsync(2900); expect(shown).toBe('');
    await vi.advanceTimersByTimeAsync(200); expect(shown).toContain('app-1.js');
    asked = [];
    expect(await text('assets/app-1.js')).toBe('code 1');
    expect(asked).toEqual([]);
  });

  it('still opens the newest version on a phone with no free space', async () => {
    site = { ...release(2), ...OTHERS }; phoneFull = true;
    expect(await openApp()).toContain('app-2.js');
    expect(await text('assets/app-2.js')).toBe('code 2');
  });

  it('leaves other pages alone', async () => {
    site['download.html'] = 'download page';
    expect(await text('download.html', 'navigate')).toBe('download page');
    expect(await openApp()).toContain('app-1.js');
  });
});

it('removes the files saved by the earlier worker', async () => {
  store.set('mlc-v2', new Map()); store.set('another-app', new Map());
  await send('activate').done();
  expect([...store.keys()].sort()).toEqual(['another-app', 'mlc-v2-2']);
});
