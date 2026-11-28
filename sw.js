/* Network first: always show the latest version when online; fall back to the saved copy when offline or very slow. */
const V='mlc-v14',F=['./','index.html','style.css','app.js','config.js','manifest.json','vendor/react.production.min.js','vendor/react-dom.production.min.js','vendor/htm.umd.js','vendor/supabase.js','icons/icon-192.png','icons/icon-512.png','icons/splash.png'];
const WAIT=5000;
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(F)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith((async()=>{const cache=await caches.open(V);
    const net=fetch(e.request,{cache:'no-cache'}).then(r=>{if(r&&r.ok)cache.put(e.request,r.clone());return r});
    const saved=await cache.match(e.request,{ignoreSearch:u.pathname.endsWith('/')||u.pathname.endsWith('.html')});
    if(!saved)return net;
    const slow=new Promise(res=>setTimeout(()=>res(saved),WAIT));
    try{return await Promise.race([net.then(r=>r&&r.ok?r:saved,()=>saved),slow])}catch(x){return saved}})())});
