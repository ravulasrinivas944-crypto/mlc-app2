/* App v2 service worker. Network first (always the latest version when online); falls back to the
   saved copy when offline or after 5 seconds on a slow connection. Every file the app loads is saved. */
const CACHE = 'mlc-v2';
const SHELL = ['./', './index.html', './manifest.json', './icons/icon-192.png', './offline.html'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('mlc-v2') && x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const net = fetch(e.request, { cache: 'no-cache' }).then((r) => { if (r && r.ok) cache.put(e.request, r.clone()); return r; });
    const saved = await cache.match(e.request, { ignoreSearch: e.request.mode === 'navigate' });
    if (!saved) return net.catch(async () => (e.request.mode === 'navigate' ? (await cache.match('./index.html')) || (await cache.match('./offline.html')) : Response.error()));
    const slow = new Promise((res) => setTimeout(() => res(saved), 5000));
    return Promise.race([net.then((r) => (r && r.ok ? r : saved), () => saved), slow]);
  })());
});
