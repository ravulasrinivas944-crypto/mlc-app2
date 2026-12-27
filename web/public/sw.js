/* App v2 service worker: opens the app without signal, on the website and in the APK (which loads this site).
   - The app's page: the newest version if it is completely here within 3 seconds, otherwise the saved one.
   - A new version is saved with all the files it needs or not at all, so the saved one always opens.
   - Files in assets/ get a new name whenever they change: a saved one is always right and needs no network.
   - Other files (pictures, icons): the saved copy at once, renewed in the background. */
const CACHE = 'mlc-v2-2', PAGE = './index.html', APP = new URL('./', location).pathname;
const OTHERS = ['./manifest.json', './icons/icon-192.png', './offline.html', './brand/leader.webp', './brand/monuments.webp'];

/** Downloads a file and saves it. The app's page is saved only after the files it needs. */
async function load(cache, request, isApp) {
  const noSpace = (e) => { if (e.name !== 'QuotaExceededError') throw e; }; // full phone: use it without saving
  const r = await fetch(request, { cache: 'no-cache' });
  if (!r.ok) return r;
  const files = isApp ? (await r.clone().text()).match(/\.\/assets\/[^"]+/g) || [] : [];
  await Promise.all(files.map(async (f) => (await cache.match(f)) || cache.add(f).catch(noSpace)));
  await cache.put(isApp ? PAGE : request, r.clone()).catch(noSpace);
  return r;
}

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(OTHERS);
  // "Accept": on older phones the APK adds its phone functions only to a page that is asked for like this
  const page = await load(cache, new Request('./', { headers: { Accept: 'text/html' } }), true);
  if (!page.ok) throw new Error('The app could not be saved'); // tried again at the next visit
  await self.skipWaiting();
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('mlc-v2') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const request = e.request, url = new URL(request.url), isPage = request.mode === 'navigate';
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  const isApp = isPage && (url.pathname === APP || url.pathname === APP + 'index.html');
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), saved = await cache.match(isApp ? PAGE : request);
    if (saved && url.pathname.startsWith(APP + 'assets/')) return saved;
    const net = load(cache, request, isApp);
    e.waitUntil(net.catch(() => {})); // go on downloading after the saved copy was shown
    if (!saved) return net.catch(() => (isPage ? cache.match('./offline.html') : Response.error()));
    return Promise.race([net.then((r) => (r.ok ? r : saved), () => saved), new Promise((done) => setTimeout(() => done(saved), isPage ? 3000 : 0))]);
  })());
});
