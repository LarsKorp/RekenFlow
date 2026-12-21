const prefix = 'rekenflow:' + self.registration.scope + ':';
const name = prefix + 'v2';
const files = ['./','./index.html','./css/app.css','./js/app.js','./js/views.js','./js/settings.js',
  './js/statistics.js','./js/game.js','./js/practice.js','./js/arithmetic.js','./js/database.js',
  './manifest.webmanifest','./assets/icons/icon.svg','./assets/icons/apple-touch-icon.png',
  './assets/icons/icon-192.png','./assets/icons/icon-512.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(name).then(cache => cache.addAll(files.map(path => new Request(new URL(path,self.registration.scope), { cache:'reload' })))));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith(prefix) && key !== name) await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(name);
    const url = new URL(req.url);
    const base = new URL(self.registration.scope);
    const entry = req.mode === 'navigate' && [base.pathname,base.pathname + 'index.html'].includes(url.pathname);
    return await cache.match(entry ? base.href : req) || fetch(req);
  })());
});
