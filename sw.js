/* lelele-write / sw.js  离线缓存（增强项，注册失败静默降级） */
const CACHE_NAME = 'lelele-write-v21';

const PRECACHE_ASSETS = [
  './', './index.html', './404.html', './epub-preview.html', './reader.html', './privacy.html',
  './css/base.css', './css/layout.css',
  './js/db.js', './js/store.js', './js/autosave.js', './js/i18n.js',
  './js/theme.js', './js/stats.js', './js/check.js', './js/ai-bridge.js',
  './js/ui-helpers.js', './js/images.js', './js/panels.js', './js/graph.js',
  './js/templates.js', './js/bookshelf.js', './js/history.js', './js/annotations.js',
  './js/export.js', './js/import.js', './js/app.js',
  './assets/vendor/jszip.min.js', './assets/vendor/page-flip.browser.js',
  './manifest.webmanifest', './assets/icon.svg', './assets/icon-192.png', './assets/icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE_NAME).then(function (c) { return c.addAll(PRECACHE_ASSETS); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE_NAME; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

// 静态资源：stale-while-revalidate；导航：network-first，断网回退缓存
self.addEventListener('fetch', function (e) {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin !== self.location.origin) return; // 外部 SDK（小了）直通，不缓存

  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request).then(function (res) {
        const copy = res.clone();
        caches.open(CACHE_NAME).then(function (c) { c.put(e.request, copy); });
        return res;
      }).catch(function () { return caches.match(e.request).then(function (r) { return r || caches.match('./index.html'); }); })
    );
    return;
  }

  e.respondWith(
    caches.match(e.request).then(function (cached) {
      const network = fetch(e.request).then(function (res) {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(function (c) { c.put(e.request, copy); });
        }
        return res;
      }).catch(function () { return cached; });
      return cached || network;
    })
  );
});
