/* QRder — titik masuk: halaman pelanggan (?m=<token>) atau panel staf (#/…). Memuat modul sesuai kebutuhan (lazy),
 * mendaftarkan service worker PWA, dan menghangatkan backend GAS selagi halaman tampil. */
(function (W) {
  'use strict';
  var app = document.getElementById('app'), q = new URLSearchParams(location.search), m = q.get('m');
  var LOGIKA_UI = ['js/logika/skema.js', 'js/logika/inti.js', 'js/logika/harga.js', 'js/logika/ai-cadangan.js'];

  if (W.QRPutus) return;                                // skrip inti gagal terunduh: index.html sudah menampilkan layar "Sinyal terputus"
  /* Halaman baru digambar setelah skrip DAN berkas gaya siap (lihat pantauGaya di index.html). */
  function siap(skrip) { return Promise.all([muatSkrip(skrip), Promise.all(W.QRGaya).catch(function (e) { e.gaya = true; throw e; })]).then(function () { try { sessionStorage.removeItem('qrder_ulang'); } catch (e) { } }); }

  function galatMuat(e) {
    if (e.gaya || /^Gagal memuat /.test(e.message)) return W.layarPutus();
    app.innerHTML = '<div class="layar-tengah"><div class="kartu-login" style="text-align:center"><h2>Gagal memuat aplikasi</h2><p class="muted">' + esc(e.message) + '</p><button class="btn btn-primary" onclick="location.reload()">Muat ulang</button></div></div>';
  }

  if (m) {
    /* ---------------- pelanggan */
    document.body.classList.remove('ornamen');
    app.style.height = '100dvh';
    muatCss('css/pelanggan.css'); muatCss('css/templat.css');
    API.hangatkan('menu');
    siap(LOGIKA_UI.concat(['js/templat.js', 'js/pelanggan.js'])).then(function () {
      app.innerHTML = '';
      W.pelanggan = QRPelanggan.pasang(app, { token: m });
    }).catch(galatMuat);
  } else {
    /* ---------------- staf */
    API.hangatkan('staf');
    siap(LOGIKA_UI.concat(['js/staf.js', 'js/kasir.js'])).then(function () { Router.mulai(); }).catch(galatMuat);
  }

  /* PWA: service worker hanya untuk aset (API GAS tidak pernah di-cache). */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))) {
    W.addEventListener('load', function () { navigator.serviceWorker.register('./sw.js').catch(function () { }); });
  }
  W.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); W.promptPasang = e; document.dispatchEvent(new Event('qrder:bisa-pasang')); });
})(window);
