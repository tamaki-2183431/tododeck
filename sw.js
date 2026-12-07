/* ToDoDeck Service Worker - cache-first for offline use */
const VERSION = 'v40';
const CACHE = `tododeck-${VERSION}`;
const ASSETS = [
  './', './index.html', './manifest.json',
  './css/style.css', './img/brand/logo.png',
  './img/packs/pack_chores.png', './img/packs/pack_study.png', './img/packs/pack_work.png', './img/packs/pack_health.png', './img/packs/pack_selfcare.png', './img/packs/pack_hobby.png', './img/packs/pack_kids.png',
  './img/cards/a693855e1ff317c33368.png',
  './img/cards/d29c5545db7e37d6ede1.png',
  './img/cards/7c677072b06ec14dc0f3.png',
  './img/cards/f24f722788576c5c2ced.png',
  './img/cards/2315bf1fda7f41f836da.png',
  './img/cards/c187ca368361680d2dfb.png',
  './img/cards/bb4e96aa4cc08d9d2aab.png',
  './img/cards/ae6eee9f4b476ea8bbe0.png',
  './img/cards/3cdc21b4067167d0d5cc.png',
  './img/cards/a5f552b3832bc325ba27.png',
  './img/cards/21d3e65b43ee59d9aafb.png',
  './img/cards/cf40f214f84c3ba007e1.png',
  './img/cards/a8617e23d06fb596e0a1.png',
  './img/cards/48841278b8f2f0213deb.png',
  './img/cards/42b0933b9073465fd76c.png',
  './img/cards/42b32ce3667414940c00.png',
  './img/cards/1f4a7055949cece7585c.png',
  './img/cards/b06ed892a954798b7836.png',
  './img/cards/eda25301f226184f2a94.png',
  './img/cards/60c8d493c22f643b381b.png',
  './img/cards/aa52295f4440098f9524.png',
  './img/cards/9b9f2afb46299170de62.png',
  './img/cards/e4786fdff8d116e4b682.png',
  './img/cards/6b7b6870b01360ad2096.png',
  './img/cards/f9b52e9673428ee66867.png',
  './img/cards/29a8fc5df5cf561b4753.png',
  './img/cards/6a969eb62cbd3b2f2eef.png',
  './img/cards/a3c32a5c18e5b6c7146b.png',
  './img/cards/0e5db2999989b84e4ba7.png',
  './img/cards/a8c42675f289a27a3941.png',
  './img/cards/279673fee520596a1d62.png',
  './img/cards/a55b2bcb47efe5f37026.png',
  './img/cards/233a9602e98e281fd0c5.png',
  './img/cards/25dcc287daba27f1a084.png',
  './img/cards/7dc01cbff20b7762c9ee.png',
  './img/cards/cbed3d60a22ea8d242c2.png',
  './img/cards/9695800793fde1a38209.png',
  './img/cards/029aef05451419f659d6.png',
  './img/cards/b6f7ee69d4065eb79de7.png',
  './img/cards/295bc475f16e4c0cc678.png',
  './img/cards/00dd5ba233b5d08f02c6.png',
  './img/cards/0172d8322b0e25a86cb0.png',
  './img/cards/036b85b46e7f03a113e9.png',
  './img/cards/9507f953624e96b929d0.png',
  './img/cards/fa8772edf0b148b1a024.png',
  './img/cards/6ff8c6069b36a188e399.png',
  './img/cards/688e12aec9b54fd6bca0.png',
  './img/cards/77372855f02b67e6b58b.png',
  './img/cards/1f375eadf36c89451b2b.png',
  './img/cards/5a5684d01650362c083f.png',
  './img/cards/5e2cb2915ab7efb7b8df.png',
  './img/cards/b30a9fb7058028a0b32e.png',
  './img/cards/f92615c6efa75d16af65.png',
  './img/cards/1a6603a44150b1d2f1aa.png',
  './img/cards/20bfa1fb1d1bb8442cca.png',
  './img/cards/a092be1d87882548b2cd.png',
  './img/cards/e421b04c5b85d7b599e5.png',
  './img/cards/c5a45c24ee91b5202aa5.png',
  './img/cards/0dc980ec46999e3aff46.png',
  './img/cards/529b753ed53e55103a4c.png',
  './img/cards/4355b97c47a816439a6d.png',
  './img/cards/f6d108b1cb67092c5a2d.png',
  './img/cards/c0eb33ebc4e4cfc6b225.png',
  './img/cards/22f5bdc78a8b057f09ad.png',
  './img/cards/a9aec9b6eedb55488c87.png',
  './img/cards/2fa29bc522ac37464fb8.png',
  './img/cards/5ff03885116169d4113f.png',
  './img/cards/c81645e599590f7b0529.png',
  './img/cards/093460f32a0a9e7b40e0.png',
  './img/cards/ff673fdac3890b08d82c.png',
  './img/cards/c21de6821fbe9d6b1102.png',
  './img/cards/ba460b84be1b614822e6.png',
  './img/cards/ff07d256b493a2926abb.png',
  './img/cards/725b10499be1751c28e8.png',
  './img/cards/bac7de8282bb752bdaf0.png',
  './img/cards/864fad0e3cc4a6f0ed4a.png',
  './img/cards/501237dc6aab675f598c.png',
  './img/cards/63f4a4daf3f58e54e574.png',
  './img/cards/ec6f7f0dde9601f4edf5.png',
  './img/cards/e1b8b6f08b4c0953663f.png',
  './img/cards/c9e012178d82fd65bf78.png',
  './img/cards/7703765a6f03fb942983.png',
  './img/cards/c7e589d1b997c5702a18.png',
  './img/cards/ec1e7a47a9e0e10be49f.png',
  './img/cards/d1c8015a12690bac43dc.png',
  './img/cards/22d69ebf1212515322a6.png',
  './img/cards/1814551089e49052ce53.png',
  './img/cards/0a4af356cda2c5c81e39.png',
  './img/cards/19d4d22679b8f93975e0.png',
  './img/cards/2cc0c780a9673b72e40a.png',
  './img/cards/b89cb016a2cdf9f83ffe.png',
  './img/cards/864114eaf9dc46a79bcc.png',
  './img/cards/0940e5fa9d37806967b9.png',
  './img/cards/fadefa5cd0f8323436cb.png',
  './img/cards/79053be7d9f9e4c59849.png',
  './img/cards/790e05663345f63d1d06.png',
  './img/cards/8e8cf9b7e783ee7524cd.png',
  './img/cards/b93ecd3ec316f9c4f267.png',
  './img/cards/d7b0f6863f40cfe72e4f.png',
  './img/cards/00111035d2480796d671.png',
  './img/cards/8a5faa5939c6d667589d.png',
  './img/cards/1f5beb464272195a4fab.png',
  './img/cards/25d399235eb14c055d47.png',
  './img/cards/ac6c4e78e56693abb891.png',
  './img/cards/8fba0f113703f22bb3b1.png',
  './img/cards/4f448c72a133126eb8a1.png',
  './img/cards/723b0ab3b28170dc8aa6.png',
  './img/cards/f4d371a584d463d1ecbe.png',
  './img/cards/9c36c510daacf4676ef0.png',
  './img/cards/059718aa5e8f9fee29c3.png',
  './img/cards/fb53fec1a19e41db25e0.png',
  './img/cards/730bd0b3f9b028cbf442.png',
  './img/cards/6705ec595d3e7091b163.png',
  './img/cards/9456a94ab04016ac8968.png',
  './img/cards/d01ec79cd5998f25b88b.png',
  './img/cards/4e2a4874c18ebecd6983.png',
  './img/cards/35c5cc872446f571a1c4.png',
  './img/cards/723274598ee6b14495b3.png',
  './img/cards/9e99f90155d70079f0ef.png',
  './img/cards/80a4c34c716f811aa6be.png',
  './img/cards/66b0d5f45b6eaf989182.png',
  './img/cards/344901f3aae6c0206021.png',
  './img/cards/a3cbeb79d496c7a2f8cb.png',
  './img/cards/e9b1d58700f979234e9f.png',
  './img/cards/ffe143b66071b484bfde.png',
  './img/cards/310b4495258b199e9d0f.png',
  './img/cards/1c37fd2b6a5dec8ffd9d.png',
  './img/cards/b2dd2265642b3b377c37.png',
  './img/cards/28e50da4d6bff39d509f.png',
  './img/cards/a3ef21b4f508ffc30438.png',
  './img/cards/9d048ffc559424ef2d31.png',
  './img/cards/81f43e1edb39293782da.png',
  './img/cards/8482e06dcae49d0258de.png',
  './img/cards/09b1634a7e245dc75ce4.png',
  './img/cards/5980f426b715cc9f84de.png',
  './img/cards/45d4946edfc99f3b154a.png',
  './img/cards/296cd723aaba89feeb4e.png',
  './img/cards/575597f424879844570a.png',
  './img/cards/63a69d1149743e85bb54.png',
  './img/cards/59ce79135cace490e624.png',
  '''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''''./js/cards.js?v=40', './js/db.js', './js/svg.js', './js/app.js',
  './icons/icon-192.png', './icons/icon-512.png',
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
  const req = e.request;
  // ナビゲーション(index.html)は必ずネットワーク優先——古いSWキャッシュを新鮮化
  if (req.mode === 'navigate' || new URL(req.url).pathname.endsWith('index.html')) {
    e.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match(req, { ignoreSearch: true }).then((h) => h || caches.match('./index.html')))
    );
    return;
  }
  if (req.method !== 'GET') return;
  // アセットは完全URL一致（?v=XX違いは別物扱い）でキャッシュ優先
  e.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res.ok && new URL(req.url).origin === location.origin) {
          const clone = res.clone();
          caches.open(CACHE).then((c) => c.put(req, clone)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match(req, { ignoreSearch: true }));
    })
  );
});
