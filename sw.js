/* ToDoDeck Service Worker - cache-first for offline use */
const VERSION = 'v3';
const CACHE = `tododeck-${VERSION}`;
const ASSETS = [
  './', './index.html', './manifest.json',
  './css/style.css',
  './js/cards.js', './js/db.js', './js/svg.js', './js/app.js',
  './icons/icon-192.png', './icons/icon-512.png',
  './img/cards/TD001_front.png', './img/cards/TD001_back.png',
  './img/cards/TD002_front.png', './img/cards/TD002_back.png',
  './img/cards/TD003_front.png', './img/cards/TD003_back.png',
  './icons/icon-maskable-192.png', './icons/icon-maskable-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(e.request).then((res) => {
        if (res.ok && new URL(e.request.url).origin === location.origin) {
          const clone = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, clone));
        }
        return res;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
