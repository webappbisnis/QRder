/* QRder — service worker. Aset statis: cache dulu + segarkan di latar. Navigasi: jaringan dulu, cadangan offline.
 * Permintaan ke Google Apps Script (API) TIDAK PERNAH di-cache. Naikkan VERSI setiap rilis. */
var VERSI = 'qrder-1.0.5';
var INTI = ['./', './index.html', './manifest.webmanifest', './css/app.css?v=1.0.5', './css/pelanggan.css?v=1.0.5', './css/templat.css?v=1.0.5',
  './js/config.js?v=1.0.5', './js/ikon.js?v=1.0.5', './js/dasar.js?v=1.0.5', './js/api.js?v=1.0.5', './js/utama.js?v=1.0.5',
  './js/logika/skema.js?v=1.0.5', './js/logika/inti.js?v=1.0.5', './js/logika/harga.js?v=1.0.5', './js/logika/ai-cadangan.js?v=1.0.5',
  './js/templat.js?v=1.0.5', './js/pelanggan.js?v=1.0.5', './js/staf.js?v=1.0.5', './js/kasir.js?v=1.0.5', './icons/icon-192.png', './icons/icon.svg'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSI).then(function (c) { return Promise.all(INTI.map(function (u) { return c.add(u).catch(function () { }); })); }));
  self.skipWaiting();
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (x) { return x !== VERSI; }).map(function (x) { return caches.delete(x); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (/script\.google(usercontent)?\.com$/.test(url.hostname)) return;                 // API GAS: selalu jaringan
  if (url.hostname === 'drive.google.com' || /googleusercontent\.com$/.test(url.hostname)) {   // foto produk: cache dulu
    e.respondWith(caches.open(VERSI + '-foto').then(function (c) { return c.match(req).then(function (h) { return h || fetch(req).then(function (r) { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }); }); }));
    return;
  }
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(function (r) { var k = r.clone(); caches.open(VERSI).then(function (c) { c.put('./index.html', k); }); return r; }).catch(function () { return caches.match('./index.html'); }));
    return;
  }
  if (url.origin === location.origin || /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.open(VERSI).then(function (c) {
      return c.match(req).then(function (h) {
        var jaringan = fetch(req).then(function (r) { if (r.ok) c.put(req, r.clone()); return r; }).catch(function () { return h; });
        return h || jaringan;
      });
    }));
  }
});
