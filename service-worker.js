const prefix = 'rekenflow:' + self.registration.scope + ':';
const version = prefix + '1.0.0';
const paths = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './js/app.js',
  './js/ui.js',
  './js/core/config.js',
  './js/core/questions.js',
  './js/core/game.js',
  './js/core/statistics.js',
  './js/storage/database.js',
  './js/views/home.js',
  './js/views/game.js',
  './js/views/results.js',
  './js/views/settings.js',
  './js/views/statistics.js',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/maskable-512.png',
  './assets/icons/apple-touch-icon.png',
];
const entry = new URL('./index.html', self.registration.scope).href;
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(version);
      await cache.addAll(
        paths.map((path) => new Request(new URL(path, self.registration.scope), { cache: 'reload' })),
      );
    })(),
  ),
);
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== version) await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope)) return;
  event.respondWith(
    (async () => {
      const cached = await caches.open(version);
      const hit = await cached.match(req.mode === 'navigate' ? entry : req);
      return hit ?? fetch(req);
    })(),
  );
});
