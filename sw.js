/* QRder — service worker. Aset statis: cache dulu + segarkan di latar. Navigasi: jaringan dulu, cadangan offline.
 * Permintaan ke server (Supabase / Apps Script) TIDAK PERNAH di-cache. Naikkan VERSI setiap rilis. */
var VERSI = 'qrder-2.4.1';
var INTI = ['./', './index.html', './manifest.webmanifest', './css/app.css?v=2.4.1', './css/pelanggan.css?v=2.4.1', './css/templat.css?v=2.4.1',
  './js/config.js?v=2.4.1', './js/ikon.js?v=2.4.1', './js/dasar.js?v=2.4.1', './js/api.js?v=2.4.1', './js/kabar.js?v=2.4.1', './js/utama.js?v=2.4.1',
  './js/logika/skema.js?v=2.4.1', './js/logika/inti.js?v=2.4.1', './js/logika/harga.js?v=2.4.1', './js/logika/ai-cadangan.js?v=2.4.1',
  './js/templat.js?v=2.4.1', './js/pelanggan.js?v=2.4.1', './js/staf.js?v=2.4.1', './js/kasir.js?v=2.4.1', './icons/icon-192.png', './icons/icon.svg?v=2.4.1', './icons/logo.svg?v=2.4.1'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSI).then(function (c) { return Promise.all(INTI.map(function (u) { return c.add(u).catch(function () { }); })); }));
  self.skipWaiting();
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (x) { return x !== VERSI && x !== 'qrder-foto'; }).map(function (x) { return caches.delete(x); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (/script\.google(usercontent)?\.com$/.test(url.hostname) || /^\/(functions|rest|realtime)\/v1\//.test(url.pathname)) return;     // API: selalu jaringan
  if (/^\/storage\/v1\/object\/public\//.test(url.pathname)) {                                  // foto di Supabase Storage (nama berkas selalu unik): cache dulu
    e.respondWith(caches.open('qrder-foto').then(function (c) { return c.match(req.url).then(function (h) { return h || fetch(req.url, { mode: 'cors', credentials: 'omit' }).then(function (r) { if (r.ok) c.put(req.url, r.clone()); return r; }); }); }).catch(function () { return fetch(req); }));
    return;
  }
  if (url.hostname === 'drive.google.com' || /googleusercontent\.com$/.test(url.hostname)) {   // foto produk: cache dulu
    e.respondWith(caches.open(VERSI + '-foto').then(function (c) { return c.match(req).then(function (h) { return h || fetch(req).then(function (r) { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }); }); }));
    return;
  }
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(function (r) { if (r.ok) { var k = r.clone(); caches.open(VERSI).then(function (c) { c.put('./index.html', k); }); } return r; }).catch(function () { return caches.match('./index.html'); }));
    return;
  }
  if (url.origin === location.origin || /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.open(VERSI).then(function (c) {
      return c.match(req).then(function (h) {
        var jaringan = fetch(req).then(function (r) { if (r.ok) c.put(req, r.clone()); return r; });
        if (h) { jaringan.catch(function () { }); return h; }
        return jaringan.catch(function () {                        // putus: coba sekali lagi; khusus gaya, pakai versi sebelumnya bila masih tersimpan
          return new Promise(function (ok) { setTimeout(ok, 500); }).then(function () { return fetch(req); }).then(function (r) { if (r.ok) c.put(req, r.clone()); return r; })
            .catch(function (e) { return (/\.css$/.test(url.pathname) ? caches.match(req, { ignoreSearch: true }) : Promise.resolve()).then(function (lama) { if (lama) return lama; throw e; }); });
        });
      });
    }));
  }
});
