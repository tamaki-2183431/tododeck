/* ToDoDeck Service Worker - cache-first for offline use */
const VERSION = 'v5';
const CACHE = `tododeck-${VERSION}`;
const ASSETS = [
  './', './index.html', './manifest.json',
  './css/style.css', './img/brand/logo.png',
  './js/cards.js', './js/db.js', './js/svg.js', './js/app.js',
  './icons/icon-192.png', './icons/icon-512.png',
  './img/cards/38218a8809164d40455b.png', './img/cards/919dde45c9263fc0faf5.png',
  './img/cards/55c66f5e9724e875eba2.png', './img/cards/b2fe1029b9bac7d3e82f.png',
  './img/cards/64e6c52513c84e19aee6.png', './img/cards/5f27b7719e20caa8e381.png',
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
