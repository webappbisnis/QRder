/* QRder — panel staf: router instan, shell (sidebar per peran), login 1 panggilan, F5 tanpa menunggu, pembaruan pesanan
 * tanpa refresh (polling adaptif berbasis versi), dan komponen bersama (pemilih produk, dialog add-on, detail pesanan).
 */
(function (W) {
  'use strict';
  var MENU = {
    dashboard: ['Dashboard', 'dashboard'], kasir: ['Kasir', 'struk'], manual: ['Pesanan Manual', 'plus'], riwayat: ['Riwayat', 'riwayat'],
    dapur: ['Layar Dapur', 'koki'], habis: ['Menu Habis', 'larang'], printer: ['Printer', 'printer'], laporan: ['Laporan', 'grafik'],
    produk: ['Produk & Stok', 'paket'], kustomisasi: ['Kustomisasi Menu', 'palet'], asisten: ['Asisten AI', 'sparkles'], meja: ['QR Meja', 'qr'],
    pengguna: ['Pengguna', 'pengguna'], langganan: ['Langganan', 'kartu'], pengaturan: ['Pengaturan', 'settings'],
    'admin-outlet': ['Outlet', 'toko'], 'admin-tagihan': ['Tagihan & Verifikasi', 'tagihan'], 'admin-sistem': ['Pengaturan Sistem', 'settings']
  };
  var MODUL = { owner: ['js/xlsx.js', 'js/qr.js', 'js/kartu-qr.js', 'js/owner.js', 'js/owner-menu.js'], admin: ['js/qr.js', 'js/owner.js', 'js/admin.js'] };
  var R = {}, seq = 0, aktif = null;
  W.HST = {};                                                     // state filter/tab per halaman

  W.Router = {
    daftar: function (id, def) { R[id] = def; },
    rute: function () { var h = location.hash.replace(/^#\/?/, ''), i = h.indexOf('?'); return { id: (i < 0 ? h : h.slice(0, i)).split('/')[0], q: Object.fromEntries(new URLSearchParams(i < 0 ? '' : h.slice(i + 1))) }; },
    ke: function (id, q) { var s = '#/' + id + (q ? '?' + new URLSearchParams(q).toString() : ''); if (location.hash === s) Router.tampilkan(); else location.hash = s; },
    beranda: function () {
      var me = Sesi.me; if (!me) return 'masuk';
      var menu = (Sesi.boot && Sesi.boot.menu) || [];
      if (me.peran === 'superadmin') return 'admin-outlet';
      if (me.peran === 'dapur') return 'dapur';
      if (me.peran === 'kasir') return 'kasir';
      return menu.indexOf('dashboard') >= 0 ? 'dashboard' : 'langganan';
    },
    mulai: function () {
      W.addEventListener('hashchange', function () { Router.tampilkan(); });
      if (Sesi.pulihkan()) {
        var lama = Sesi.bootTersimpan();
        if (lama) {                                                // F5 tanpa menunggu: kerangka dari boot tersimpan, segarkan diam-diam
          Sesi.terapkanBoot(lama); Data.pulihkanSesi(); Router.tampilkan();
          API.panggil('auth.boot', {}, { diam: true }).then(function (b) { if (hashData(b) !== hashData(lama)) { Sesi.terapkanBoot(b); Shell.gambar(true); Router.tampilkan(); } }).catch(function () { });
          return;
        }
        return Router.muatBoot().then(function () { Router.tampilkan(); }, function () { Router.tampilkan(); });
      }
      Router.tampilkan();
    },
    muatBoot: function () { return API.panggil('auth.boot', {}).then(function (b) { Sesi.terapkanBoot(b); return b; }); },
    tampilkan: function () {
      var r = Router.rute(), id = r.id || '';
      if (!id) return Router.ke(Router.beranda());
      var def = R[id];
      if (!def) return Router.ke(Router.beranda());
      if (def.publik) { Shell.lepas(); return Router.jalankan(id, def, r.q, app()); }
      if (!Sesi.me || !Sesi.boot) { if (Sesi.me && !Sesi.boot) return Router.muatBoot().then(Router.tampilkan, function () { Sesi.hapus(); Router.ke('masuk'); }); return Router.ke('masuk'); }
      var me = Sesi.me, b = Sesi.boot;
      if (def.peran && def.peran.indexOf(me.peran) < 0) return Router.ke(Router.beranda());
      if (b.outlet && b.outlet.status && b.outlet.status.kode === 'terkunci' && id !== 'langganan') return Router.ke('langganan');
      var modul = def.modul ? MODUL[def.modul] : null;
      var siap = modul ? muatSkrip(modul) : Promise.resolve();
      siap.then(function () {
        def = R[id];
        Shell.gambar(); Shell.aktifkan(id);
        Router.jalankan(id, def, r.q, $('#konten'));
      }).catch(function (e) { toast(e.message, 'galat'); });
    },
    /* Setiap navigasi memakai elemen halaman BARU (ctx.el). Pendengar event yang dipasang halaman ikut hilang bersama elemennya,
     * jadi membuka halaman yang sama berkali-kali tidak menumpuk pendengar (penyebab login & pesanan dobel di v1.0.0).
     * Isi lama tetap tampil sampai halaman baru siap atau 90 ms berlalu (lalu kerangka loading). */
    jalankan: function (id, def, q, wadah) {
      var s = ++seq;
      if (aktif && aktif.pergi) try { aktif.pergi(); } catch (e) { }
      var el = document.createElement('div'); el.className = 'hal';
      var ctx = { id: id, q: q || {}, el: el, basi: function () { return s !== seq; }, pergi: null };
      aktif = ctx;
      document.title = (def.judul ? def.judul + ' · ' : '') + 'QRder';
      var pasang = function () { if (!ctx.basi() && el.parentNode !== wadah) { wadah.replaceChildren(el); if (wadah.id === 'konten') W.scrollTo(0, 0); } };
      var t = setTimeout(function () { if (ctx.basi()) return; if (!el.firstChild) el.innerHTML = kerangka(def.kerangka); pasang(); }, 90);
      Promise.resolve().then(function () { return def.render(ctx); }).then(function () {
        clearTimeout(t); pasang();
        if (!W.QRDER_METRIK) W.QRDER_METRIK = { tampilPertama: Math.round(performance.now()) };
      }, function (er) {
        clearTimeout(t); if (ctx.basi()) return;
        el.innerHTML = '<div class="kosong">' + ilus('cangkir') + '<b>Gagal memuat halaman</b><span>' + esc(er.message) + '</span><button class="btn btn-primary" onclick="Router.tampilkan()">' + ik('segar', 18) + 'Coba lagi</button></div>';
        pasang();
      });
    },
    segarkan: function () { Router.tampilkan(); }
  };
  function app() { return document.getElementById('app'); }
  function kerangka(jenis) {
    if (jenis === 'tabel') return '<div class="sk" style="height:40px;width:240px;margin-bottom:18px"></div><div class="card col">' + [1, 2, 3, 4, 5, 6].map(function () { return '<div class="sk" style="height:38px"></div>'; }).join('') + '</div>';
    return '<div class="sk" style="height:40px;width:220px;margin-bottom:18px"></div><div class="grid4">' + [1, 2, 3, 4].map(function () { return '<div class="sk" style="height:110px;border-radius:16px"></div>'; }).join('') + '</div><div class="sk" style="height:300px;margin-top:16px;border-radius:16px"></div>';
  }

  /* ------------------------------------------------------------------ shell */
  W.Shell = {
    sudah: null,
    lepas: function () { Shell.sudah = null; },
    gambar: function (paksa) {
      var me = Sesi.me, b = Sesi.boot, kunci = me.id + '|' + (b.menu || []).join(',');
      if (!paksa && Shell.sudah === kunci && $('#konten')) return;
      Shell.sudah = kunci;
      var out = b.outlet || {}, admin = me.peran === 'superadmin';
      W.ZONA_OFF = ({ 'Asia/Makassar': 8, 'Asia/Jayapura': 9 })[(b.set || {}).zona_waktu] || 7;
      var menu = (b.menu || []).filter(function (x) { return x !== 'pengaturan'; });
      if (admin) menu = ['admin-outlet', 'admin-tagihan', 'admin-sistem'];
      var label = function (id) { return id === 'kasir' && me.peran === 'owner' ? 'Pesanan' : MENU[id][0]; };
      var st = out.status || {};
      app().innerHTML = '<div class="shell" id="shell"><aside class="sidebar" aria-label="Navigasi">' +
        '<div class="sb-logo"><span class="lg">' + (out.logo ? '<img src="' + esc(out.logo) + '" alt="">' : admin ? '<img src="./icons/icon.svg?v=' + W.QRDER_VERSI + '" alt="">' : ik('kopi', 22)) + '</span><div><b>' + esc(admin ? 'QRder Admin' : out.nama || 'QRder') + '</b><small>' + esc(admin ? 'Panel Super admin' : 'QRder · ' + ({ owner: 'Owner', kasir: 'Kasir', dapur: 'Dapur' })[me.peran]) + '</small></div></div>' +
        '<nav class="nav">' + menu.map(function (id) { return '<a href="#/' + id + '" data-nav="' + id + '" title="' + esc(label(id)) + '">' + ik(MENU[id][1], 20) + '<span>' + esc(label(id)) + '</span>' + (id === 'kasir' || id === 'dapur' ? '<b class="bdg" data-bdg="' + id + '" hidden></b>' : '') + '</a>'; }).join('') + '</nav>' +
        '<div class="sb-bawah nav">' + ((b.menu || []).indexOf('pengaturan') >= 0 ? '<a href="#/pengaturan" data-nav="pengaturan" title="Pengaturan">' + ik('settings', 20) + '<span>Pengaturan</span></a>' : '') +
        '<a href="#" data-akun title="Akun">' + ik('orang', 20) + '<span class="trunc">' + esc(me.nama) + '</span></a>' +
        '<a href="#" class="keluar" data-keluar title="Keluar">' + ik('keluar', 20) + '<span>Keluar</span></a></div></aside>' +
        '<main class="utama"><div class="row noprint" id="pitaAtas" style="margin-bottom:0"></div><div id="konten"></div></main></div>';
      var shell = $('#shell');
      shell.addEventListener('click', function (e) {
        if (e.target.closest('[data-keluar]')) { e.preventDefault(); Modal.tanya('Keluar dari QRder?', 'Anda perlu masuk lagi untuk membuka panel ini.', { ya: 'Keluar' }).then(function (y) { if (y) { Ops.henti(); Sesi.hapus(); Shell.lepas(); Router.ke('masuk'); } }); }
        if (e.target.closest('[data-akun]')) { e.preventDefault(); gantiSandi(); }
        if (e.target.closest('[data-hamb]')) shell.classList.toggle('laci');
        else if (e.target.closest('.nav a')) shell.classList.remove('laci');
      });
      /* prefetch per niat: kursor/jari mendekati tautan menu → ambil data halaman itu lebih dulu */
      var niat = {};
      ['mouseover', 'touchstart', 'focusin'].forEach(function (ev) {
        shell.addEventListener(ev, function (e) {
          var a = e.target.closest && e.target.closest('a[data-nav]'); if (!a) return;
          var id = a.getAttribute('data-nav'), d = R[id];
          if (!d || !d.muat || Date.now() - (niat[id] || 0) < 30000) return;
          niat[id] = Date.now(); Data.prefetch(d.muat({}), true);
        }, { passive: true });
      });
      Shell.pita();
    },
    pita: function () {
      var b = Sesi.boot, st = b && b.outlet && b.outlet.status, el = $('#pitaAtas'); if (!el) return;
      var h = '';
      if (st && st.pengingat && Sesi.me.peran === 'owner') h += '<div class="banner warn" style="width:100%;margin-bottom:16px">' + ik('kalender', 18) + '<span class="grow">Langganan outlet berakhir ' + tgl(st.aktif_sampai) + '. Bayar di QRder Billing agar layanan tidak terkunci.</span><a class="btn btn-secondary btn-sm" href="#/langganan">Bayar Sekarang</a></div>';
      if (!W.MODE_DEMO && b && (Sesi.me.peran === 'owner' || Sesi.me.peran === 'superadmin') && (b.server_versi || '') !== QR.VERSI)      // kode server tertinggal dari frontend
        h += '<div class="banner warn" style="width:100%;margin-bottom:16px">' + ik('peringatan', 18) + '<span class="grow"><b>Kode server belum diperbarui.</b> Server masih versi ' + esc(b.server_versi || 'lama') + ', aplikasi versi ' + esc(QR.VERSI) + '. ' + (W.SERVER_SUPABASE ? 'Di Supabase buka <b>Edge Functions → api → Code</b>, tempel <code>index.ts</code> terbaru, lalu <b>Deploy updates</b>.' : 'Tempel berkas backend terbaru, lalu <b>Deploy → Kelola deployment → Versi baru</b>.') + '</span></div>';
      if (W.MODE_DEMO) h += '<div class="banner info" style="width:100%;margin-bottom:16px">' + ik('info', 18) + '<span class="grow"><b>Mode demo.</b> Data contoh tersimpan di browser ini. AI disimulasikan tanpa internet.</span><button class="btn btn-secondary btn-sm" data-reset-demo>Reset demo</button></div>';
      el.innerHTML = h;
      var r = $('[data-reset-demo]', el); if (r) r.onclick = function () { Modal.tanya('Reset data demo?', 'Semua data contoh dikembalikan ke awal.', { ya: 'Reset', bahaya: true }).then(function (y) { if (y) { QRDemo.reset(); Sesi.hapus(); location.hash = '#/masuk'; location.reload(); } }); };
    },
    aktifkan: function (id) {
      $$('.nav a[data-nav]').forEach(function (a) { var on = a.getAttribute('data-nav') === id || (id === 'manual' || id === 'riwayat') && a.getAttribute('data-nav') === 'kasir' && !$('[data-nav="' + id + '"]'); a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    },
    badge: function (id, n) { var b = $('[data-bdg="' + id + '"]'); if (b) { b.hidden = !n; b.textContent = n; } }
  };
  /* Kepala halaman standar: judul + subjudul + aksi (+ tombol laci di HP). */
  W.kepala = function (judul, sub, aksi) {
    return '<div class="topbar"><button class="btn btn-secondary btn-ikon hamb" data-hamb aria-label="Menu">' + ik('hamburger', 20) + '</button><div class="judul"><h1>' + esc(judul) + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' + (aksi || '') + '</div>';
  };

  function gantiSandi() {
    var me = Sesi.me, pin = me.peran === 'kasir' || me.peran === 'dapur';
    var m = Modal.buka({ judul: 'Akun · ' + me.nama, lebar: 'sempit', isi: '<form class="col" style="gap:14px"><p class="muted kecil">Peran: ' + esc(me.peran) + '</p>' +
      '<div class="field"><label>' + (pin ? 'PIN lama' : 'Sandi lama') + '</label><input name="lama" type="password" autocomplete="current-password"' + (pin ? ' inputmode="numeric" maxlength="6"' : '') + '></div>' +
      '<div class="field"><label>' + (pin ? 'PIN baru (6 digit)' : 'Sandi baru (min. 8 karakter)') + '</label><input name="baru" type="password" autocomplete="new-password"' + (pin ? ' inputmode="numeric" maxlength="6"' : '') + '></div></form>',
      kaki: '<button class="btn btn-secondary" data-tutup>Tutup</button><button class="btn btn-primary" data-ok>Simpan</button>' });
    $('[data-ok]', m.el).onclick = function () {
      var f = $('form', m.el);
      sibuk(this, T('auth.gantiSandi', dataForm(f))).then(function (d) { Sesi.simpan(d.token, Sesi.me); toast('Berhasil diganti. Sesi di perangkat lain berakhir.', 'ok'); m.tutup(); })
        .catch(function (er) { if (!tampilGalat(f, er)) galatToast(er); });
    };
  }

  /* ------------------------------------------------------------------ halaman masuk (staf, owner, super admin) */
  Router.daftar('masuk', {
    publik: true, judul: 'Masuk Staf',
    render: function (ctx) {
      if (Sesi.me && Sesi.boot) return Router.ke(Router.beranda());
      var modeSandi = HST.masukSandi || false, pin = '';
      var demo = W.MODE_DEMO ? '<div class="note info col" style="gap:8px"><b>Mode demo — akun contoh</b><div class="row wrap">' +
        [['owner', 'demo12345', 'Owner'], ['kasir', '123456', 'Kasir'], ['dapur', '123456', 'Dapur'], ['superadmin', 'demo12345', 'Super admin']].map(function (a) { return '<button class="btn btn-secondary btn-sm" data-demo="' + a[0] + '|' + a[1] + '">' + a[2] + '</button>'; }).join('') +
        '</div><div id="demoMeja" class="kecil"></div></div>' : '';
      ctx.el.innerHTML = '<div class="layar-tengah"><form class="kartu-login" autocomplete="on" novalidate><div class="merek-login"><img src="./icons/logo.svg?v=' + W.QRDER_VERSI + '" alt="QRder" width="200" height="54"><p>QR untuk Order</p></div><h1 class="judul-login">Masuk Staf</h1>' +
        '<div class="field"><label for="un">Username</label><input id="un" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" value="' + esc(lokal.ambil('qrder_un', '')) + '" required></div>' +
        '<div id="areaSandi"></div><div class="galat kecil bahaya-teks" id="galatMasuk" role="alert"></div>' +
        '<button class="btn btn-primary btn-lg btn-blok" type="submit">' + ik('masuk', 18) + 'Masuk</button>' +
        '<button type="button" class="btn btn-ghost" id="gantiMode"></button>' + demo + '</form></div>';
      var f = $('form', ctx.el), area = $('#areaSandi', ctx.el), galat = $('#galatMasuk', ctx.el);
      var gambar = function () {
        $('#gantiMode', ctx.el).textContent = modeSandi ? 'Masuk dengan PIN (Kasir/Dapur)' : 'Masuk sebagai Owner / Super admin';
        area.innerHTML = modeSandi ? '<div class="field"><label for="sd">Sandi</label><input id="sd" name="sandi" type="password" autocomplete="current-password" required></div>'
          : '<div class="field" style="align-items:center"><span class="label">PIN 6 digit</span><div class="pin-dot" id="dot">' + [0, 1, 2, 3, 4, 5].map(function (i) { return '<i class="' + (i < pin.length ? 'isi' : '') + '"></i>'; }).join('') + '</div>' +
            '<input class="sr" id="pinIn" inputmode="numeric" autocomplete="one-time-code" aria-label="PIN" maxlength="6"></div><div class="keypad">' +
            [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return '<button type="button" data-k="' + n + '">' + n + '</button>'; }).join('') + '<button type="button" data-k="x" aria-label="Hapus">' + ik('backspace', 22) + '</button><button type="button" data-k="0">0</button><button type="button" data-k="ok" aria-label="Masuk" style="background:var(--primary);color:#fff">' + ik('cek', 22) + '</button></div>';
      };
      var titik = function () { $$('#dot i', ctx.el).forEach(function (i, j) { i.classList.toggle('isi', j < pin.length); }); };
      gambar();
      $('#gantiMode', ctx.el).onclick = function () { modeSandi = !modeSandi; HST.masukSandi = modeSandi; pin = ''; gambar(); };
      var kirim = function () {
        var un = f.username.value.trim(), sandi = modeSandi ? (f.sandi && f.sandi.value) : pin;
        if (!un) { galat.textContent = 'Isi username.'; return; }
        if (!modeSandi && pin.length !== 6) { galat.textContent = 'PIN harus 6 digit.'; return; }
        galat.textContent = ''; lokal.simpan('qrder_un', un);
        masuk(un, sandi, $('button[type=submit]', f)).catch(function (er) {
          galat.textContent = er.message; pin = ''; if (!modeSandi) { titik(); var d = $('#dot', ctx.el); d.classList.remove('goyang'); void d.offsetWidth; d.classList.add('goyang'); }
        });
      };
      f.addEventListener('submit', function (e) { e.preventDefault(); kirim(); });
      ctx.el.addEventListener('click', function (e) {
        var k = e.target.closest('[data-k]'); if (k) { var v = k.getAttribute('data-k'); if (v === 'x') pin = pin.slice(0, -1); else if (v === 'ok') return kirim(); else if (pin.length < 6) pin += v; titik(); if (pin.length === 6) kirim(); }
        var d = e.target.closest('[data-demo]'); if (d) { var x = d.getAttribute('data-demo').split('|'); f.username.value = x[0]; modeSandi = x[1].length > 6; pin = modeSandi ? '' : x[1]; gambar(); if (modeSandi) f.sandi.value = x[1]; titik(); kirim(); }
      });
      document.addEventListener('keydown', ctx.pergi = function (e) {
        if (modeSandi || !$('.keypad', ctx.el) || e.target.matches('input#un')) return;
        if (/^\d$/.test(e.key) && pin.length < 6) { pin += e.key; titik(); if (pin.length === 6) kirim(); } else if (e.key === 'Backspace') { pin = pin.slice(0, -1); titik(); }
      });
      var lepas = ctx.pergi; ctx.pergi = function () { document.removeEventListener('keydown', lepas); };
      if (W.MODE_DEMO) muatDemo().then(function () {
        var o = QRDemo.info()[0]; if (!o) return;
        $('#demoMeja', ctx.el).innerHTML = 'Coba sebagai pelanggan: ' + o.meja.slice(0, 6).map(function (m) { return '<a href="?m=' + encodeURIComponent(m.token) + '" target="_blank" rel="noopener">' + esc(m.nama) + '</a>'; }).join(' · ');
      });
    }
  });
  /* Login → boot → halaman awal dalam 1 panggilan (_sesudah). */
  function masuk(username, sandi, btn) {
    Data.hapusSemua();
    /* halaman awal owner (dashboard) ikut diambil di eksekusi yang sama; untuk peran lain baris ini ditolak RBAC tanpa biaya berarti */
    var dash = R.dashboard && R.dashboard.muat ? R.dashboard.muat({}) : [['dash.data', { periode: (HST.dash || {}).periode || '7' }]];
    return sibuk(btn, API.panggil('auth.login', { username: username, sandi: sandi }, { lengkap: true, tanpaToken: true, sesudah: [['auth.boot', {}]].concat(dash) }), 'Masuk…').then(function (res) {
      Sesi.simpan(res.data.token, res.data.me);
      var boot = res.sesudah && res.sesudah[0];
      var lanjut = boot && boot.ok ? Promise.resolve(boot.data) : Router.muatBoot();
      return lanjut.then(function (b) { Sesi.terapkanBoot(b); Shell.lepas(); toast('Selamat datang, ' + res.data.me.nama, 'ok'); Router.ke(Router.beranda()); });
    });
  }

  /* ------------------------------------------------------------------ verifikasi kwitansi langganan (publik, dari QR) */
  Router.daftar('kwitansi', {
    publik: true, judul: 'Verifikasi Kwitansi',
    render: function (ctx) {
      ctx.el.innerHTML = '<div class="layar-tengah"><div class="kartu-login"><div class="merek-login"><img src="./icons/logo.svg?v=' + W.QRDER_VERSI + '" alt="QRder" width="200" height="54"><p>QR untuk Order</p></div><div class="col" style="gap:16px" id="kw"><div class="sk" style="height:120px"></div></div></div></div>';
      return API.panggil('kwitansi.verify', { kode: ctx.q.k || '' }, { tanpaToken: true }).then(function (d) {
        $('#kw', ctx.el).innerHTML = d.valid ? '<span style="color:var(--success);text-align:center">' + ik('perisai', 56) + '</span><h1 style="text-align:center;font-size:24px">Kwitansi asli</h1>' +
          '<div class="rincian"><div><span>Nomor</span><b>' + esc(d.no) + '</b></div><div><span>Outlet</span><span>' + esc(d.outlet) + '</span></div><div><span>Tanggal</span><span>' + tgl(d.tanggal) + '</span></div><div><span>Jumlah</span><b>' + rp(d.jumlah) + '</b></div><div><span>Tagihan</span><span>' + d.jumlah_tagihan + ' bulan</span></div></div>'
          : '<span style="color:var(--danger);text-align:center">' + ik('peringatan', 56) + '</span><h1 style="text-align:center;font-size:24px">Kwitansi tidak valid</h1><p class="muted" style="text-align:center">Kode tidak cocok dengan catatan QRder Billing.</p>';
      });
    }
  });

  /* ------------------------------------------------------------------ pembaruan pesanan tanpa refresh (kasir/dapur) */
  W.Ops = {
    data: null, v: '', vp: '', online: 0, refund: [], timer: null, pendengar: [], putus: false, kenal: null, gagal: 0, hidup: false, sibuk: false, lagi: false,
    mulai: function () {
      if (Ops.hidup) return;
      Ops.hidup = true;
      JagaLayar.nyala();
      Kabar.pulihkan(); Kabar.sambung(Ops.dikabari);
      Ops.tarik();
      document.addEventListener('visibilitychange', Ops._vis);
    },
    _vis: function () { if (document.visibilityState === 'visible') Ops.tarik(); },
    dikabari: function () { if (Ops.sibuk) Ops.lagi = true; else Ops.tarik(); },                 // realtime: ada perubahan → ambil sekarang
    henti: function () { Ops.hidup = false; Kabar.putus(); clearTimeout(Ops.timer); Ops.timer = null; Ops.pendengar = []; JagaLayar.mati(); document.removeEventListener('visibilitychange', Ops._vis); },
    jadwal: function () {
      clearTimeout(Ops.timer); if (!Ops.hidup) return;
      if (Ops.lagi) { Ops.lagi = false; Ops.tarik(); return; }
      /* realtime tersambung: cukup cek cadangan tiap 60 dtk · realtime putus: 8 dtk · Apps Script: 5 dtk */
      var tampil = document.visibilityState === 'visible', biasa = Kabar.tersambung ? (tampil ? 60000 : 120000) : !tampil ? 30000 : Kabar.ada ? 8000 : 5000;
      if (tampil && Ops.online) biasa = Math.min(biasa, 20000);                                  // ada pelanggan yang sedang membayar online
      var ms = tampil && Ops.putus ? Math.min(30000, 3000 * Math.pow(2, Ops.gagal)) : biasa;
      Ops.timer = setTimeout(Ops.tarik, ms);
    },
    tarik: function (paksa) {
      clearTimeout(Ops.timer); Ops.timer = Ops.timer || 1; Ops.sibuk = true;
      return API.panggil('ops.poll', { v: paksa ? '' : Ops.v, vp: Ops.vp }, { diam: true, tanpaUlang: true }).then(function (d) {
        Ops.sibuk = false;
        var dulu = Ops.putus; Ops.putus = false; Ops.gagal = 0; Ops.sekarangOff = d.sekarang - Date.now();
        if (d.stok) { Ops.vp = d.vp; Ops.terapkanStok(d.stok); }
        if (!d.sama) { Ops.v = d.v; Ops.online = d.online_tunggu || 0; Ops.refund = d.refund || []; Ops.terima(d.pesanan); }
        else if (dulu) Ops.beri();
        Ops.jadwal(); Ops.sapu();
      }, function (er) {
        Ops.sibuk = false;
        if (er.code === 'AUTH_REQUIRED' || er.code === 'OUTLET_TERKUNCI') { Ops.henti(); return; }
        Ops.putus = true; Ops.gagal++; Ops.beri(); Ops.jadwal();
      });
    },
    /* Selama ada pembayaran online yang menggantung, layar staf ikut meminta server memeriksanya ke gateway. Jadi pesanan tetap lunas
     * walau kabar dari gateway tidak sampai dan pelanggan sudah menutup browsernya. */
    sapu: function () {
      if (!Ops.online || document.visibilityState !== 'visible' || Date.now() - (Ops._sapu || 0) < 19000) return;
      Ops._sapu = Date.now();
      API.panggil('pay.sweep', {}, { diam: true, tanpaUlang: true }).then(function (d) { if (Ops.hidup && !d.lewati && d.sisa !== Ops.online) Ops.dikabari(); }, function () { });
    },
    terima: function (daftar) {
      var lama = Ops.kenal, baru = { menunggu: {}, siap: {}, lunas: {} }, bunyi = {};
      daftar.forEach(function (p) {
        if (p.status === 'menunggu_bayar') { baru.menunggu[p.id] = 1; if (lama && !lama.menunggu[p.id]) { bunyi.baru = 1; p._baru = 1; } }
        if (p.status === 'siap') { baru.siap[p.id] = 1; if (lama && !lama.siap[p.id]) { bunyi.siap = 1; p._baru = 1; } }
        if (p.status === 'lunas') { baru.lunas[p.id] = 1; if (lama && !lama.lunas[p.id] && !lama.menunggu[p.id]) bunyi.dapur = 1; if (lama && !lama.lunas[p.id]) p._baruDapur = 1; }
      });
      Ops.kenal = baru; Ops.data = daftar;
      var me = Sesi.me && Sesi.me.peran;
      if (me === 'dapur') { if (bunyi.dapur || Object.keys(baru.lunas).some(function (id) { return lama && !lama.lunas[id]; })) Suara.mainkan('dapur'); }
      else { if (bunyi.baru) Suara.mainkan('baru'); if (bunyi.siap) setTimeout(function () { Suara.mainkan('siap'); }, bunyi.baru ? 700 : 0); }
      Shell.badge('kasir', daftar.filter(function (p) { return p.status === 'menunggu_bayar' || p.status === 'siap'; }).length);
      Shell.badge('dapur', daftar.filter(function (p) { return p.status === 'lunas'; }).length);
      Ops.beri();
    },
    terapkanStok: function (stok) {
      var k = Sesi.boot && Sesi.boot.katalog; if (!k) return;
      var m = {}; stok.forEach(function (x) { m[x.id] = x; });
      k.produk.forEach(function (p) { var x = m[p.id]; if (x) { p.status = x.status; p.stok = x.stok; } });
    },
    beri: function () { Ops.pendengar.forEach(function (f) { try { f(Ops.data); } catch (e) { console.error(e); } }); $$('[data-koneksi]').forEach(Ops.gambarKoneksi); },
    dengar: function (f) { Ops.pendengar.push(f); if (Ops.data) f(Ops.data); },
    gambarKoneksi: function (el) { el.classList.toggle('putus', Ops.putus); el.innerHTML = '<i></i>' + (Ops.putus ? 'Menyambung ulang…' : 'Terhubung'); },
    sekarang: function () { return Date.now() + (Ops.sekarangOff || 0); },
    pilKoneksi: function () { return '<span class="pil-koneksi' + (Ops.putus ? ' putus' : '') + '" data-koneksi role="status"><i></i>' + (Ops.putus ? 'Menyambung ulang…' : 'Terhubung') + '</span>'; },
    tombolSuara: function () { return '<button class="btn ' + (Suara.aktif ? 'btn-accent' : 'btn-secondary') + '" data-suara>' + ik(Suara.aktif ? 'suara' : 'bisu', 18) + 'Suara Aktif</button>'; },
    bannerSuara: function () { return Suara.aktif ? '' : '<button class="banner-suara" data-suara>' + ik('bisu', 20) + 'Suara belum aktif. Ketuk untuk mengaktifkan.</button>'; },
    pasangSuara: function (el, gambarUlang) {
      el.addEventListener('click', function (e) { if (e.target.closest('[data-suara]')) { if (Suara.nyalakan()) toast('Suara aktif. Pesanan baru akan berbunyi.', 'ok'); gambarUlang(); } });
    }
  };

  /* ------------------------------------------------------------------ komponen bersama */
  W.Komp = {
    katalog: function () { return (Sesi.boot && Sesi.boot.katalog) || { kategori: [], produk: [], grup: [] }; },
    aturan: function () { var s = Sesi.boot.set || {}; return { ppn_persen: s.ppn_persen, service_persen: s.service_persen, harga_termasuk_pajak: s.harga_termasuk_pajak }; },
    labelJenis: function (j) { return j === 'take_away' ? 'Bawa pulang' : 'Makan di sini'; },
    addonTeks: function (it) { return (it.addon || []).map(function (a) { return a.opsi; }).join(', '); },
    itemHtml: function (it, besar) {
      return '<div class="item-baris"><span class="qty">' + it.qty + '×</span><div class="grow"><div class="tebal">' + esc(it.nama || it.nama_produk) + '</div>' +
        (it.addon && it.addon.length ? '<div class="addon-teks">' + esc(Komp.addonTeks(it)) + '</div>' : '') +
        (it.catatan ? '<div class="catatan-teks">' + ik('pesan', 14) + esc(it.catatan) + '</div>' : '') + '</div>' + (besar === false ? '' : '<span class="tnum">' + rp(it.subtotal) + '</span>') + '</div>';
    },
    rincianHtml: function (o) {
      var s = Sesi.boot.set || {};
      return '<div class="rincian"><div><span>Subtotal</span><span>' + rp(o.subtotal) + '</span></div>' + (o.diskon ? '<div><span>Diskon</span><span>-' + rp(o.diskon) + '</span></div>' : '') +
        (+s.ppn_persen || o.ppn ? '<div><span>PPN ' + (s.ppn_persen || 0) + '%</span><span>' + rp(o.ppn) + '</span></div>' : '') + (+s.service_persen || o.service ? '<div><span>Service ' + (s.service_persen || 0) + '%</span><span>' + rp(o.service) + '</span></div>' : '') +
        '<div class="total"><span>Total</span><span>' + rp(o.total) + '</span></div></div>';
    },
    /* Dialog pilih add-on/jumlah/catatan untuk satu produk. Mengembalikan Promise<{id_produk, opsi, qty, catatan}|null>. */
    pilihAddon: function (p, awal) {
      var kat = Komp.katalog(), peta = QR.harga.peta(kat), pilih = awal ? awal.opsi.slice() : QR.harga.opsiBawaan(kat, p), qty = awal ? awal.qty : 1;
      return new Promise(function (ok) {
        var isi = (p.grup || []).map(function (gid) {
          var g = peta.grup[gid]; if (!g) return '';
          return '<div class="grup-addon" data-grup="' + g.id + '"><div class="gh"><b>' + esc(g.nama) + '</b><span class="badge ' + (g.wajib ? 'bd-warn' : 'bd-netral') + '">' + (g.wajib ? 'Wajib' : 'Opsional') + '</span></div><div class="row wrap">' +
            g.opsi.map(function (o) { return '<button type="button" class="opsi-pil' + (pilih.indexOf(o.id) >= 0 ? ' on' : '') + '" data-o="' + o.id + '" data-g="' + g.id + '">' + esc(o.nama) + (o.harga ? ' +' + angka(o.harga) : '') + '</button>'; }).join('') + '</div></div>';
        }).join('');
        var m = Modal.buka({ judul: p.nama, lebar: 'sempit', isi: '<div class="col" style="gap:12px">' + isi + '<div class="field"><label>Catatan</label><input name="ct" maxlength="120" value="' + esc(awal ? awal.catatan : '') + '" placeholder="Contoh: tanpa es"></div>' +
          '<div class="row antara"><span class="label">Jumlah</span><div class="stepper"><button type="button" data-q="-1">' + ik('minus', 16) + '</button><span id="aq">' + qty + '</span><button type="button" data-q="1">' + ik('plus', 16) + '</button></div></div></div>',
          kaki: '<button class="btn btn-secondary" data-tutup>Batal</button><button class="btn btn-primary" data-ok>' + (awal ? 'Simpan' : 'Tambah') + '</button>', saatTutup: function (h) { ok(h || null); } });
        m.el.addEventListener('click', function (e) {
          var b = e.target.closest('[data-o]');
          if (b) {
            var g = peta.grup[b.getAttribute('data-g')], oid = b.getAttribute('data-o'), on = pilih.indexOf(oid) >= 0;
            if (g.tipe === 'satu') { pilih = pilih.filter(function (x) { return !g.opsi.some(function (y) { return y.id === x; }); }); pilih.push(oid); }
            else if (on) pilih = pilih.filter(function (x) { return x !== oid; });
            else { if (g.maks && pilih.filter(function (x) { return g.opsi.some(function (y) { return y.id === x; }); }).length >= g.maks) return toast(g.nama + ' maksimal ' + g.maks, 'warn'); pilih.push(oid); }
            $$('[data-g="' + g.id + '"]', m.el).forEach(function (x) { x.classList.toggle('on', pilih.indexOf(x.getAttribute('data-o')) >= 0); });
          }
          var q = e.target.closest('[data-q]'); if (q) { qty = Math.max(1, Math.min(20, qty + +q.getAttribute('data-q'))); $('#aq', m.el).textContent = qty; }
          if (e.target.closest('[data-ok]')) {
            try { QR.harga.addon(kat, p, pilih); } catch (er) { toast(er.message, 'galat'); var gw = er.fields && $('[data-grup="' + er.fields.grup + '"]', m.el); if (gw) gw.classList.add('salah'); return; }
            m.tutup({ id_produk: p.id, opsi: pilih, qty: qty, catatan: $('[name=ct]', m.el).value.slice(0, 120) });
          }
        });
      });
    },
    /* Pemilih produk ringkas (pesanan manual & edit pesanan). saatPilih(baris) */
    pemilih: function (wadah, saatPilih) {
      var kat = Komp.katalog(), aktifKat = '', cari = '';
      var gambar = function () {
        var q = QR.normal(cari), list = kat.produk.filter(function (p) { return (!aktifKat || p.kat === aktifKat) && (!q || QR.normal(p.nama).indexOf(q) >= 0); });
        $('.pm-daftar', wadah).innerHTML = list.length ? list.map(function (p) {
          var habis = p.status !== 'aktif';
          return '<button class="pm-baris' + (habis ? ' habis-saja' : '') + '" data-p="' + p.id + '"' + (habis ? ' disabled' : '') + '><span class="foto" style="width:44px;aspect-ratio:1;border-radius:10px">' + fotoHtml(p) + '</span>' +
            '<span class="grow" style="text-align:left;min-width:0"><b class="trunc" style="display:block">' + esc(p.nama) + '</b><span class="kecil muted">' + rp(QR.harga.efektif(p, hariStr())) + (habis ? ' · Habis' : p.lacak ? ' · stok ' + p.stok : '') + '</span></span><span class="btn btn-ikon btn-sm btn-primary" aria-hidden="true">' + ik('plus', 16) + '</span></button>';
        }).join('') : '<div class="kosong kecil">Tidak ada produk.</div>';
      };
      wadah.innerHTML = '<label class="cari">' + ik('search', 18) + '<input type="search" placeholder="Cari produk…" aria-label="Cari produk"></label><div class="chips" style="margin:10px 0"><button class="chip kecil on" data-k="">Semua</button>' +
        kat.kategori.map(function (k) { return '<button class="chip kecil" data-k="' + k.id + '">' + esc(k.nama) + '</button>'; }).join('') + '</div><div class="pm-daftar col" style="gap:6px"></div>';
      $('input', wadah).addEventListener('input', function () { cari = this.value; gambar(); });
      wadah.addEventListener('click', function (e) {
        var k = e.target.closest('[data-k]'); if (k) { aktifKat = k.getAttribute('data-k'); $$('[data-k]', wadah).forEach(function (x) { x.classList.toggle('on', x === k); }); gambar(); }
        var b = e.target.closest('[data-p]'); if (b) {
          var p = QR.harga.peta(kat).produk[b.getAttribute('data-p')];
          if ((p.grup || []).length) Komp.pilihAddon(p).then(function (x) { if (x) saatPilih(x); });
          else saatPilih({ id_produk: p.id, opsi: [], qty: 1, catatan: '' });
        }
      });
      gambar();
    },
    /* Hitung baris & total dari katalog lokal (perkiraan; angka akhir tetap dari server). */
    hitung: function (items) {
      var kat = Komp.katalog(), baris = items.map(function (it) { try { var b = QR.harga.baris(kat, it, hariStr()); b.ref = it; return b; } catch (e) { return { ref: it, galat: e.message, subtotal: 0, nama_produk: (QR.harga.peta(kat).produk[it.id_produk] || {}).nama || it.id_produk, qty: it.qty, addon: [] }; } });
      var sub = baris.reduce(function (n, b) { return n + b.subtotal; }, 0);
      return { baris: baris, total: QR.harga.total(sub, Komp.aturan(), 0) };
    },
    struk: function () { return muatSkrip(['js/qr.js', 'js/struk.js']).then(function () { return W.Struk; }); }
  };
  var gaya = document.createElement('style');
  gaya.textContent = '.pm-baris{display:flex;align-items:center;gap:10px;padding:6px;border:1px solid var(--border);border-radius:12px;background:var(--surface);width:100%}.pm-baris:hover{border-color:var(--ornament)}.pm-daftar{max-height:58vh;overflow-y:auto}';
  document.head.appendChild(gaya);

  /* Rute modul owner/admin dimuat saat pertama dibuka (lazy). */
  ['dashboard', 'laporan', 'produk', 'kustomisasi', 'asisten', 'meja', 'pengguna', 'langganan', 'pengaturan'].forEach(function (id) {
    Router.daftar(id, { modul: 'owner', peran: ['owner'], judul: MENU[id][0], render: function () { } });
  });
  ['admin-outlet', 'admin-tagihan', 'admin-sistem'].forEach(function (id) { Router.daftar(id, { modul: 'admin', peran: ['superadmin'], judul: MENU[id][0], render: function () { } }); });
})(window);
