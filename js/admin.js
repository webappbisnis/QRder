/* QRder — panel Super admin (tim QRder): daftar & kelola outlet, QRder Billing (terbitkan tagihan, verifikasi bukti transfer
 * semua-atau-tidak, kwitansi, potongan), dan pengaturan sistem. Super admin tidak melihat data transaksi outlet. */
(function (W) {
  'use strict';
  var ST_BADGE = { coba: 'bd-coba', aktif: 'bd-aktif', terkunci: 'bd-terkunci' };
  function sandiAcak() { var h = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789', a = new Uint8Array(12), s = ''; crypto.getRandomValues(a); for (var i = 0; i < 12; i++) s += h[a[i] % h.length]; return /\d/.test(s) ? s : s.slice(0, 11) + '7'; }

  /* ------------------------------------------------------------------ OUTLET */
  Router.daftar('admin-outlet', {
    judul: 'Outlet', peran: ['superadmin'], kerangka: 'tabel',
    muat: function () { return [['admin.outlets', {}]]; },
    render: function (ctx) {
      var f = HST.adminOutlet = HST.adminOutlet || { q: '', st: '' }, self = this, r = Sesi.boot.ringkasan || {};
      return Q('admin.outlets', {}).then(function (list) {
        if (ctx.basi()) return;
        var hitung = { coba: 0, aktif: 0, terkunci: 0 }; list.forEach(function (o) { hitung[o.status.kode]++; });
        ctx.el.innerHTML = kepala('Outlet', 'Semua outlet QRder dan status langganannya.', '<button class="btn btn-primary" data-tambah>' + ik('plus', 18) + 'Tambah Outlet</button>') +
          '<div class="grid4" style="margin-bottom:16px"><div class="stat"><span class="muted">Total outlet</span><span class="nilai">' + list.length + '</span></div><div class="stat"><span class="muted">Masa coba</span><span class="nilai">' + hitung.coba + '</span></div>' +
          '<div class="stat"><span class="muted">Aktif</span><span class="nilai">' + hitung.aktif + '</span></div><div class="stat"><span class="muted">Terkunci</span><span class="nilai">' + hitung.terkunci + '</span>' + (r.menunggu_verifikasi ? '<a class="kecil" href="#/admin-tagihan">' + r.menunggu_verifikasi + ' bukti menunggu verifikasi →</a>' : '') + '</div></div>' +
          '<div class="row wrap" style="gap:10px;margin-bottom:14px"><label class="cari" style="max-width:360px">' + ik('search', 18) + '<input type="search" name="q" placeholder="Cari outlet atau owner" value="' + esc(f.q) + '"></label><div class="chips">' +
          [['', 'Semua'], ['coba', 'Masa coba'], ['aktif', 'Aktif'], ['terkunci', 'Terkunci']].map(function (x) { return '<button class="chip kecil' + (f.st === x[0] ? ' on' : '') + '" data-st="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div></div><div id="tblO"></div>';
        var gambar = function () {
          var q = QR.normal(f.q), d = list.filter(function (o) { return (!f.st || o.status.kode === f.st) && (!q || QR.normal(o.nama + ' ' + o.owner + ' ' + o.username_owner).indexOf(q) >= 0); });
          $('#tblO', ctx.el).innerHTML = !list.length ? '<div class="card kosong">' + ilus('cangkir') + '<b>Belum ada outlet.</b><span>Tambahkan outlet pertama.</span><button class="btn btn-primary" data-tambah>Tambah Outlet</button></div>' :
            '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Outlet</th><th>Owner</th><th>Status</th><th>Aktif Sampai</th><th>Dibuat</th><th>Aksi</th></tr></thead><tbody>' + d.map(function (o) {
              return '<tr class="klik" data-detail="' + o.id + '"><td><b>' + esc(o.nama) + '</b><div class="kecil muted">' + esc(o.id) + '</div></td><td>' + esc(o.owner) + '<div class="kecil muted mono">' + esc(o.username_owner) + '</div></td>' +
                '<td><span class="badge ' + ST_BADGE[o.status.kode] + '">' + esc(o.status.label) + '</span>' + (o.status.manual ? ' <span class="badge bd-netral">manual</span>' : '') + '</td>' +
                '<td class="tnum" style="' + (o.status.pengingat ? 'color:var(--warning);font-weight:600' : '') + '">' + tgl(o.aktif_sampai) + '</td><td>' + tgl(o.dibuat) + '</td><td><button class="btn btn-ghost btn-sm">Detail</button></td></tr>';
            }).join('') + '</tbody></table></div>';
        };
        ctx.el.onclick = function (e) {
          var t;
          if (e.target.closest('[data-tambah]')) tambahOutlet(function () { self.render(ctx); });
          if ((t = e.target.closest('[data-st]'))) { f.st = t.getAttribute('data-st'); $$('[data-st]', ctx.el).forEach(function (x) { x.classList.toggle('on', x === t); }); gambar(); }
          if ((t = e.target.closest('[data-detail]'))) detailOutlet(t.getAttribute('data-detail'), function () { self.render(ctx); });
        };
        ctx.el.oninput = debounce(function (e) { if (e.target.name === 'q') { f.q = e.target.value; gambar(); } }, 150);
        gambar();
      });
    }
  });
  function tambahOutlet(selesai) {
    var sandi = sandiAcak();
    var m = Modal.buka({ judul: 'Tambah Outlet', kelas: 'drawer', isi: '<form class="col" style="gap:14px"><div class="field"><label>Nama Outlet</label><input name="nama" maxlength="60"></div><div class="field"><label>Alamat</label><input name="alamat"></div>' +
      '<div class="grid2"><div class="field"><label>Telepon</label><input name="telepon"></div><div class="field"><label>Zona waktu</label><select name="zona_waktu"><option value="Asia/Jakarta">WIB</option><option value="Asia/Makassar">WITA</option><option value="Asia/Jayapura">WIT</option></select></div></div><hr class="garis">' +
      '<div class="field"><label>Nama Owner</label><input name="nama_owner"></div><div class="field"><label>Username Owner</label><input name="username_owner" autocapitalize="none" spellcheck="false"></div>' +
      '<div class="field"><label>Sandi Sementara</label><div class="row"><input name="sandi" value="' + sandi + '" class="mono"><button type="button" class="btn btn-secondary btn-ikon" data-salin aria-label="Salin sandi">' + ik('salin', 18) + '</button></div><small>Berikan ke owner; owner bisa menggantinya setelah masuk.</small></div>' +
      '<label class="cek"><input type="checkbox" name="contoh" checked>Isi menu contoh (5 kategori, 16 produk, 6 meja)</label><div class="note">' + ik('info', 18) + 'Masa coba ' + ((Sesi.boot.sistem || {}).masa_coba_hari || 14) + ' hari dimulai saat outlet dibuat. Spreadsheet & folder Drive outlet dibuat otomatis.</div></form>',
      kaki: '<button class="btn btn-secondary" data-tutup>Batal</button><button class="btn btn-primary" data-ok>Buat Outlet</button>' });
    var f = $('form', m.el);
    $('[data-salin]', m.el).onclick = function () { salin(f.sandi.value); };
    $('[data-ok]', m.el).onclick = function () {
      sibuk(this, T('admin.outletCreate', dataForm(f)), 'Membuat outlet…').then(function (o) {
        m.tutup(); toast('Outlet ' + o.nama + ' dibuat. Masa coba sampai ' + tgl(o.aktif_sampai) + '.', 'ok', 5000);
        Modal.buka({ judul: 'Akun owner siap', lebar: 'sempit', isi: '<div class="col" style="gap:10px"><p>Berikan data masuk ini ke owner <b>' + esc(o.owner) + '</b>:</p><div class="card mono" style="box-shadow:none;background:var(--bg-panel)">Username: ' + esc(o.username_owner) + '<br>Sandi: ' + esc(f.sandi.value) + '</div><p class="kecil muted">Sandi tidak bisa dilihat lagi setelah jendela ini ditutup.</p></div>', kaki: '<button class="btn btn-primary" data-tutup>Selesai</button>' });
        selesai();
      }).catch(function (er) { if (!tampilGalat(f, er)) galatToast(er); });
    };
  }
  function detailOutlet(id, selesai) {
    T('admin.outletDetail', { id: id }).then(function (d) {
      var o = d.outlet;
      var m = Modal.buka({ judul: o.nama, kelas: 'drawer', isi: '<div class="col" style="gap:14px"><div class="row wrap"><span class="badge ' + ST_BADGE[o.status.kode] + '">' + esc(o.status.label) + '</span>' + (o.status.manual ? '<span class="badge bd-netral">Mode manual: ' + esc(o.status.manual) + '</span>' : '') + '</div>' +
        '<div class="rincian"><div><span>Aktif sampai</span><b>' + tgl(o.aktif_sampai) + '</b></div><div><span>Masa coba sampai</span><span>' + tgl(o.masa_coba_sampai) + '</span></div><div><span>Owner</span><span>' + esc(o.owner) + ' (' + esc(o.username_owner) + ')</span></div><div><span>Dibuat</span><span>' + tgl(o.dibuat) + '</span></div><div><span>Alamat</span><span>' + esc(o.alamat || '–') + '</span></div></div>' +
        '<div class="card col" style="box-shadow:none;border:1px solid var(--border);gap:10px"><b>Tindakan</b><div class="field"><label>Alasan (wajib)</label><input name="alasan" placeholder="Contoh: pembayaran tunai di kantor"></div>' +
        '<div class="row wrap"><button class="btn btn-secondary btn-sm" data-aksi="kunci">' + ik('kunci', 16) + 'Kunci Manual</button><button class="btn btn-secondary btn-sm" data-aksi="buka">' + ik('buka', 16) + 'Buka Manual</button><button class="btn btn-secondary btn-sm" data-aksi="otomatis">Kembali Otomatis</button></div>' +
        '<div class="row"><input class="input" name="hari" type="number" min="1" value="30" style="max-width:110px" aria-label="Jumlah hari"><button class="btn btn-secondary btn-sm" data-aksi="perpanjang">Perpanjang (hari)</button></div>' +
        '<button class="btn btn-ghost btn-sm" data-reset style="align-self:flex-start">' + ik('kunciKey', 16) + 'Reset sandi owner</button></div>' +
        '<div><b>Tagihan</b>' + (d.tagihan.length ? d.tagihan.map(function (t) { return '<div class="row antara kecil" style="padding:6px 0;border-bottom:1px solid var(--border)"><span>' + esc(t.nama) + '</span><span><b class="tnum">' + rp(t.jumlah) + '</b> · ' + esc(t.status) + '</span></div>'; }).join('') : '<p class="kecil muted">Belum ada tagihan.</p>') + '</div>' +
        '<div><b>Riwayat status</b>' + (d.riwayat.length ? d.riwayat.map(function (r) { return '<div class="kecil" style="padding:6px 0;border-bottom:1px dashed var(--border)"><b>' + esc(r.aksi) + '</b> · ' + esc(String(r.waktu).slice(0, 16)) + ' · ' + esc(r.oleh) + (r.alasan ? '<br><span class="muted">' + esc(r.alasan) + '</span>' : '') + '</div>'; }).join('') : '<p class="kecil muted">–</p>') + '</div>' +
        '<div class="card col" style="box-shadow:none;border:1px solid var(--danger);gap:14px"><b style="color:var(--danger)">Hapus</b>' +
        '<div class="col" style="gap:6px"><b>Hapus Data</b><p class="kecil muted">Mengosongkan riwayat pesanan dan laporan. Outlet tetap jalan: menu, QR meja, dan akun tidak berubah. Cocok setelah selesai uji coba.</p>' +
        '<button class="btn btn-secondary btn-sm" data-kosong style="align-self:flex-start;color:var(--danger)">' + ik('hapus', 16) + 'Hapus Data</button></div><hr class="garis">' +
        '<div class="col" style="gap:6px"><b>Hapus Permanen</b><p class="kecil muted">Menghapus outlet beserta semua isinya. ' +
        (o.status.kode === 'terkunci' ? 'Untuk pelanggan yang berhenti sementara, cukup dikunci saja.' : 'Outlet ini masih aktif: klik <b>Kunci Manual</b> di atas dulu.') + '</p>' +
        '<button class="btn btn-danger btn-sm" data-hapus style="align-self:flex-start"' + (o.status.kode === 'terkunci' ? '' : ' disabled') + '>' + ik('hapus', 16) + 'Hapus Permanen</button></div></div></div>' });
      m.el.addEventListener('click', function (e) {
        var t = e.target.closest('[data-aksi]');
        if (t) sibuk(t, T('admin.outletUpdate', { id: id, aksi: t.getAttribute('data-aksi'), alasan: $('[name=alasan]', m.el).value, hari: $('[name=hari]', m.el).value })).then(function () { m.tutup(); toast('Outlet diperbarui.', 'ok'); selesai(); }).catch(galatToast);
        if (e.target.closest('[data-kosong]')) hapusDenganNama(o, HAPUS_DATA, function () { m.tutup(); selesai(); });
        if (e.target.closest('[data-hapus]')) hapusDenganNama(o, HAPUS_PERMANEN, function () { m.tutup(); selesai(); });
        if (e.target.closest('[data-reset]')) {
          var s = sandiAcak();
          Modal.tanya('Reset sandi owner?', 'Sandi baru: <b class="mono">' + s + '</b><br>Semua sesi owner akan berakhir.', { ya: 'Reset' }).then(function (y) { if (y) T('admin.resetOwner', { id: id, sandi: s }).then(function () { salin(s); toast('Sandi owner direset dan disalin.', 'ok'); }).catch(galatToast); });
        }
      });
    }).catch(galatToast);
  }

  /* Dua jenis hapus. Keduanya minta nama outlet diketik ulang; server memeriksa syaratnya sekali lagi. */
  var HAPUS_DATA = { aksi: 'admin.outletReset', judul: 'Hapus data', tombol: 'Hapus Data', selesai: 'Data transaksi {O} sudah dikosongkan.',
    isi: '<p>Riwayat transaksi outlet ini dikosongkan. Lakukan saat tidak ada pesanan yang sedang berjalan.</p><div class="kecil" style="line-height:1.7"><b>Dihapus</b><ul style="margin:0 0 8px;padding-left:18px"><li>Semua pesanan, termasuk yang sedang berjalan</li>' +
      '<li>Riwayat transaksi, laporan, dan omzet</li><li>Catatan Asisten AI dan catatan aktivitas</li></ul><b>Tetap ada</b><ul style="margin:0;padding-left:18px"><li>Menu, foto, tampilan, dan pengaturan</li><li>Meja &amp; kode QR yang sudah dicetak</li>' +
      '<li>Akun dan PIN</li><li>Stok: yang terpotong penjualan dikembalikan</li><li>Tagihan langganan</li></ul></div>' };
  var HAPUS_PERMANEN = { aksi: 'admin.outletDelete', judul: 'Hapus permanen', tombol: 'Hapus Permanen', selesai: 'Outlet {O} sudah dihapus.',
    isi: '<p><b>Tidak bisa dibatalkan.</b> Yang dihapus sekarang juga:</p><ul class="kecil" style="margin:0;padding-left:18px;line-height:1.7"><li>Menu, foto, stok, dan tampilan</li><li>Meja &amp; kode QR (yang sudah dicetak tidak berlaku lagi)</li>' +
      '<li>Semua pesanan, riwayat, dan laporan</li><li>Akun owner, kasir, dan dapur</li><li>API Key Gemini, token WhatsApp, PIN owner, dan cadangan data</li></ul><p class="kecil muted">Riwayat pembayaran langganan tetap disimpan untuk pembukuanmu.</p>' };
  function hapusDenganNama(o, j, selesai) {
    var rapi = function (s) { return String(s).trim().replace(/\s+/g, ' ').toLowerCase(); };
    var m = Modal.buka({ judul: j.judul + ' ' + o.nama + '?', lebar: 'sempit', tutupLuar: false, isi: '<form class="col" style="gap:12px">' + j.isi +
      '<div class="field"><label>Ketik <b>' + esc(o.nama) + '</b> untuk melanjutkan</label><input name="nama" autocomplete="off" autocapitalize="none" spellcheck="false"></div></form>',
      kaki: '<button class="btn btn-secondary" data-tutup>Batal</button><button class="btn btn-danger" data-ok disabled>' + j.tombol + '</button>' });
    var f = $('form', m.el), inp = $('[name=nama]', f), ok = $('[data-ok]', m.el), jalan = false, cocok = function () { return rapi(inp.value) === rapi(o.nama); };
    inp.oninput = function () { if (!jalan) ok.disabled = !cocok(); };
    f.onsubmit = function (e) { e.preventDefault(); if (!ok.disabled) ok.click(); };
    ok.onclick = function () {
      if (jalan || !cocok()) return; jalan = true;
      sibuk(ok, T(j.aksi, { id: o.id, nama: inp.value }, { batasMs: 150000 }), 'Menghapus…').then(function () {
        m.tutup(); toast(j.selesai.replace('{O}', function () { return o.nama; }), 'ok', 5000); selesai();
      }, function (er) { jalan = false; if (!tampilGalat(f, er)) galatToast(er); });
    };
  }

  /* ------------------------------------------------------------------ TAGIHAN & VERIFIKASI (QRder Billing) */
  Router.daftar('admin-tagihan', {
    judul: 'Tagihan & Verifikasi', peran: ['superadmin'], kerangka: 'tabel',
    muat: function () { return [['billing.pending', {}], ['billing.list', {}]]; },
    render: function (ctx) {
      var tab = HST.adminTab || 'verifikasi', self = this;
      ctx.el.innerHTML = kepala('QRder Billing', 'Tagihan langganan ' + rp((Sesi.boot.sistem || {}).harga_langganan || 299000) + '/outlet/bulan · 1 bukti untuk banyak tagihan · verifikasi semua-atau-tidak.', '<button class="btn btn-primary" data-terbit>' + ik('tagihan', 18) + 'Terbitkan Tagihan</button>') +
        '<div class="tabs">' + [['verifikasi', 'Antrean Verifikasi'], ['semua', 'Semua Tagihan'], ['potongan', 'Potongan']].map(function (t) { return '<button data-tab="' + t[0] + '" class="' + (tab === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div><div id="isiT"><div class="sk" style="height:200px"></div></div>';
      ctx.el.onclick = function (e) {
        var t = e.target.closest('[data-tab]'); if (t) { HST.adminTab = t.getAttribute('data-tab'); self.render(ctx); }
        if (e.target.closest('[data-terbit]')) terbitkan(function () { self.render(ctx); });
      };
      var isi = $('#isiT', ctx.el), ulang = function () { self.render(ctx); };
      if (tab === 'verifikasi') return Q('billing.pending', {}, { ttl: 0 }).then(function (list) { if (!ctx.basi()) antrean(isi, list, ulang); });
      if (tab === 'semua') return Q('billing.list', {}).then(function (list) { if (!ctx.basi()) semuaTagihan(isi, list, ulang); });
      return Promise.all([Q('discount.list', {}), Q('admin.outlets', {})]).then(function (h) { if (!ctx.basi()) potongan(isi, h[0], h[1], ulang); });
    }
  });
  function antrean(el, list, ulang) {
    el.innerHTML = list.length ? '<div class="col" style="gap:12px">' + list.map(function (g) {
      var cocok = g.jumlah_transfer >= g.total_tagihan;
      return '<div class="card row wrap" style="gap:16px;align-items:flex-start"><div class="grow col" style="gap:6px;min-width:240px"><div class="row antara"><b style="font-size:17px">' + esc(g.outlet) + '</b><span class="kecil muted">' + esc(String(g.tanggal).slice(0, 16)) + '</span></div>' +
        g.tagihan.map(function (t) { return '<div class="row antara kecil"><span>' + esc(t.nama) + '</span><span class="tnum">' + rp(t.jumlah) + '</span></div>'; }).join('') +
        '<div class="rincian"><div><span>Total tagihan</span><b>' + rp(g.total_tagihan) + '</b></div><div><span>Ditransfer</span><b style="color:' + (cocok ? 'var(--success)' : 'var(--danger)') + '">' + rp(g.jumlah_transfer) + '</b></div><div><span>Metode</span><span>' + esc(g.metode) + (g.no_referensi ? ' · ' + esc(g.no_referensi) : '') + '</span></div></div>' + (g.catatan ? '<p class="kecil muted">' + esc(g.catatan) + '</p>' : '') + '</div>' +
        '<div class="col" style="gap:8px;min-width:200px"><button class="btn btn-secondary" data-bukti="' + g.grup + '">' + ik('gambar', 18) + 'Lihat Bukti</button><button class="btn btn-success" data-terima="' + g.grup + '">' + ik('cekBulat', 18) + 'Terima & Perpanjang</button><button class="btn btn-ghost bahaya" data-tolak="' + g.grup + '">Tolak</button></div></div>';
    }).join('') + '</div>' : '<div class="card kosong">' + ilus('struk') + '<b>Tidak ada bukti yang menunggu verifikasi.</b></div>';
    el.onclick = function (e) {
      var t;
      if ((t = e.target.closest('[data-bukti]'))) T('billing.proof', { grup: t.getAttribute('data-bukti') }).then(function (r) {
        var lapis = document.createElement('div'); lapis.className = 'lapis'; lapis.style.zIndex = 80; lapis.innerHTML = '<img src="' + esc(r.dataUrl) + '" alt="Bukti transfer" style="max-width:92vw;max-height:88vh;border-radius:12px;background:#fff">';
        lapis.onclick = function () { lapis.remove(); }; document.body.appendChild(lapis);              // popup bukti langsung di <body>, bukan di modal bertingkat
      }).catch(galatToast);
      if ((t = e.target.closest('[data-terima]'))) { var g = t.getAttribute('data-terima'); Modal.tanya('Terima pembayaran ini?', 'Semua tagihan di bukti ini ditandai Lunas, kwitansi terbit, dan masa aktif outlet diperpanjang.', { ya: 'Terima' }).then(function (y) { if (y) T('billing.verify', { grup: g, terima: true }).then(function (r) { toast('Terverifikasi. Kwitansi ' + r.no_kwitansi + '.', 'ok', 5000); Q('billing.receipt', { grup: g }).then(function (k) { if (W.kwitansi) kwitansi(k); }); ulang(); }).catch(galatToast); }); }
      if ((t = e.target.closest('[data-tolak]'))) { var gr = t.getAttribute('data-tolak'), m = Modal.buka({ judul: 'Tolak bukti', lebar: 'sempit', isi: '<div class="field"><label>Alasan penolakan (dilihat owner)</label><textarea name="catatan"></textarea></div>', kaki: '<button class="btn btn-secondary" data-tutup>Batal</button><button class="btn btn-danger" data-ok>Tolak</button>' });
        $('[data-ok]', m.el).onclick = function () { sibuk(this, T('billing.verify', { grup: gr, terima: false, catatan: $('textarea', m.el).value })).then(function () { m.tutup(); toast('Bukti ditolak. Tagihan kembali Belum Bayar.', 'ok'); ulang(); }).catch(galatToast); }; }
    };
  }
  function semuaTagihan(el, list, ulang) {
    var f = HST.tagF = HST.tagF || { status: '' };
    el.innerHTML = '<div class="chips" style="margin-bottom:14px">' + ['', 'Belum Bayar', 'Terlambat', 'Menunggu Verifikasi', 'Lunas', 'Gratis', 'Batal'].map(function (s) { return '<button class="chip kecil' + (f.status === s ? ' on' : '') + '" data-fs="' + s + '">' + (s || 'Semua') + '</button>'; }).join('') + '</div>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Outlet</th><th>Tagihan</th><th class="ang">Jumlah</th><th>Jatuh Tempo</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
      list.filter(function (t) { return !f.status || t.status === f.status; }).map(function (t) {
        return '<tr><td class="tebal">' + esc(t.outlet) + '</td><td>' + esc(t.nama) + (t.potongan ? '<div class="kecil muted">potongan ' + rp(t.potongan) + ' · ' + esc(t.alasan_potongan) + '</div>' : '') + '</td><td class="ang">' + rp(t.jumlah) + '</td><td>' + tgl(t.jatuh_tempo) + '</td>' +
          '<td><span class="badge ' + ({ 'Lunas': 'bd-ok', 'Gratis': 'bd-ok', 'Menunggu Verifikasi': 'bd-info', 'Terlambat': 'bd-bahaya', 'Batal': 'bd-netral' }[t.status] || 'bd-warn') + '">' + esc(t.status) + '</span></td>' +
          '<td>' + (t.status === 'Belum Bayar' || t.status === 'Terlambat' || t.status === 'Gratis' ? '<button class="btn btn-ghost btn-sm bahaya" data-batal="' + t.id + '">Batalkan</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    el.onclick = function (e) {
      var t;
      if ((t = e.target.closest('[data-fs]'))) { f.status = t.getAttribute('data-fs'); semuaTagihan(el, list, ulang); }
      if ((t = e.target.closest('[data-batal]'))) { var id = t.getAttribute('data-batal'); Modal.tanya('Batalkan tagihan?', 'Hanya tagihan tanpa bukti transfer yang bisa dibatalkan.', { ya: 'Batalkan', bahaya: true }).then(function (y) { if (y) T('billing.cancel', { id: id, alasan: 'Dibatalkan super admin' }).then(ulang).catch(galatToast); }); }
    };
  }
  function terbitkan(selesai) {
    Q('admin.outlets', {}).then(function (outlets) {
      var m = Modal.buka({ judul: 'Terbitkan Tagihan', isi: '<form class="col" style="gap:14px"><div class="note">' + ik('info', 18) + '<span>Tagihan terbit otomatis 7 hari sebelum masa aktif berakhir. Gunakan ini untuk menerbitkan lebih awal atau beberapa bulan sekaligus (tetap 1 baris per bulan).</span></div>' +
        '<div class="field" style="max-width:200px"><label>Jumlah bulan</label><input name="jumlah_bulan" type="number" min="1" max="12" value="1"></div><label class="cek"><input type="checkbox" name="semua">Semua outlet</label>' +
        '<div class="col" style="gap:6px;max-height:300px;overflow:auto" id="daftarO">' + outlets.map(function (o) { return '<label class="cek"><input type="checkbox" value="' + o.id + '">' + esc(o.nama) + ' <span class="kecil muted">· aktif sampai ' + tgl(o.aktif_sampai) + '</span></label>'; }).join('') + '</div></form>',
        kaki: '<button class="btn btn-secondary" data-tutup>Batal</button><button class="btn btn-primary" data-ok>Terbitkan</button>' });
      var f = $('form', m.el);
      f.semua.onchange = function () { $('#daftarO', m.el).style.opacity = this.checked ? .4 : 1; };
      $('[data-ok]', m.el).onclick = function () {
        sibuk(this, T('billing.issue', { jumlah_bulan: f.jumlah_bulan.value, semua: f.semua.checked, outlets: $$('#daftarO input:checked', m.el).map(function (c) { return c.value; }) }))
          .then(function (r) { m.tutup(); toast(r.diterbitkan + ' tagihan diterbitkan.', 'ok'); selesai(); }).catch(galatToast);
      };
    }).catch(galatToast);
  }
  function potongan(el, list, outlets, ulang) {
    el.innerHTML = '<button class="btn btn-primary" data-pot-baru style="margin-bottom:14px">' + ik('plus', 18) + 'Tambah Potongan</button>' + (list.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Outlet</th><th>Tipe</th><th class="ang">Nilai</th><th>Berlaku</th><th>Alasan</th><th>Status</th></tr></thead><tbody>' +
      list.map(function (p) { return '<tr class="klik" data-pot="' + p.id + '"><td>' + esc(p.outlet) + '</td><td>' + esc(p.tipe) + '</td><td class="ang">' + (p.tipe === 'Persen' ? p.nilai + '%' : p.tipe === 'Gratis' ? '–' : rp(p.nilai)) + '</td><td class="kecil">' + (p.mulai ? tgl(p.mulai) : '…') + ' – ' + (p.sampai ? tgl(p.sampai) : '…') + '</td><td>' + esc(p.alasan) + '</td><td><span class="badge ' + (p.aktif ? 'bd-ok' : 'bd-netral') + '">' + (p.aktif ? 'Aktif' : 'Nonaktif') + '</span></td></tr>'; }).join('') + '</tbody></table></div>'
      : '<div class="card kosong"><span>Belum ada potongan langganan.</span></div>');
    el.onclick = function (e) {
      var t = e.target.closest('[data-pot]');
      if (e.target.closest('[data-pot-baru]') || t) {
        var p = t ? list.filter(function (x) { return x.id === t.getAttribute('data-pot'); })[0] : null;
        var m = Modal.buka({ judul: p ? 'Ubah Potongan' : 'Tambah Potongan', lebar: 'sempit', isi: '<form class="col" style="gap:12px"><div class="field"><label>Outlet</label><select name="id_outlet">' + outlets.map(function (o) { return '<option value="' + o.id + '">' + esc(o.nama) + '</option>'; }).join('') + '</select></div>' +
          '<div class="grid2"><div class="field"><label>Tipe</label><select name="tipe"><option>Persen</option><option>Nominal</option><option>Gratis</option></select></div><div class="field"><label>Nilai</label><input name="nilai" type="number" min="0" value="' + (p ? p.nilai : 10) + '"></div></div>' +
          '<div class="grid2"><div class="field"><label>Mulai</label><input name="mulai" type="date" value="' + (p ? p.mulai : '') + '"></div><div class="field"><label>Sampai</label><input name="sampai" type="date" value="' + (p ? p.sampai : '') + '"></div></div>' +
          '<div class="field"><label>Alasan</label><input name="alasan" value="' + esc(p ? p.alasan : '') + '"></div><label class="cek"><input type="checkbox" name="aktif"' + (!p || p.aktif ? ' checked' : '') + '>Aktif</label></form>',
          kaki: '<button class="btn btn-secondary" data-tutup>Batal</button><button class="btn btn-primary" data-ok>Simpan</button>' });
        var f = $('form', m.el); if (p) { f.id_outlet.value = p.id_outlet; f.tipe.value = p.tipe; }
        $('[data-ok]', m.el).onclick = function () { var d = dataForm(f); d.id = p ? p.id : ''; sibuk(this, T('discount.save', d)).then(function () { m.tutup(); ulang(); }).catch(function (er) { if (!tampilGalat(f, er)) galatToast(er); }); };
      }
    };
  }

  /* ------------------------------------------------------------------ PENGATURAN SISTEM */
  Router.daftar('admin-sistem', {
    judul: 'Pengaturan Sistem', peran: ['superadmin'],
    render: function (ctx) {
      var s = Sesi.boot.sistem || {}, tujuan = (s.tujuan_pembayaran || []).map(function (t) { return Object.assign({}, t); });
      ctx.el.innerHTML = kepala('Pengaturan Sistem', 'Berlaku untuk semua outlet.') +
        '<div class="grid2" style="align-items:start"><form class="card col" style="gap:16px" id="fSis"><div class="grid2"><div class="field"><label>Harga langganan / outlet / bulan</label><input name="harga_langganan" type="number" min="0" value="' + (s.harga_langganan || 299000) + '"><small>Berlaku untuk tagihan yang terbit berikutnya.</small></div>' +
        '<div class="field"><label>Masa coba (hari)</label><input name="masa_coba_hari" type="number" min="0" max="90" value="' + (s.masa_coba_hari || 14) + '"><small>Untuk outlet yang dibuat setelah ini.</small></div></div>' +
        '<div class="field"><span class="label">Tujuan pembayaran</span><small>Rekening bank atau e-wallet yang dipakai owner untuk membayar langganan. Maksimal 5.</small><div id="dTujuan" class="col" style="gap:10px;margin-top:6px"></div>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-tambah-tujuan style="align-self:flex-start">' + ik('plus', 16) + 'Tambah tujuan</button></div>' +
        '<div class="field"><label>Pesan pengantar</label><textarea name="info_pembayaran" maxlength="600">' + esc(s.info_pembayaran || '') + '</textarea><small>Tampil di atas daftar tujuan pembayaran.</small></div>' +
        '<button class="btn btn-primary" style="align-self:flex-start">Simpan</button></form>' +
        '<div class="col" style="gap:16px"><div class="card"><h3>Yang dilihat owner di halaman Langganan</h3><div id="pvTujuan" style="margin-top:12px"></div></div>' +
        '<div class="card"><h3>Catatan keamanan</h3><ul class="kecil muted">' + (W.SERVER_SUPABASE
          ? '<li>Semua tabel di Supabase tertutup dari browser. Data hanya bisa dibaca dan diubah lewat server QRder.</li><li>Rahasia (kunci sesi, API Key Gemini tiap outlet, PIN owner) tersimpan di skema privat <code>qrder_privat</code>.</li><li>Lupa sandi Super admin: di SQL Editor Supabase jalankan <code>select qrder_privat.reset_superadmin();</code></li><li>Cadangan mingguan ada di Storage → <code>qrder-cadangan</code>, 4 minggu terakhir.</li>'
          : '<li>Rahasia (kunci sesi, API Key Gemini tiap outlet, PIN owner) tersimpan di Script Properties, bukan di Sheets.</li><li>Lupa sandi Super admin: jalankan <code>resetSandiSuperAdmin()</code> di editor Apps Script.</li><li>Setelah mengedit data langsung di Google Sheets, jalankan <code>bersihkanCache()</code>.</li>') + '</ul></div></div></div>' +
        '<datalist id="daftarBank">' + ['BCA', 'BRI', 'BNI', 'Mandiri', 'BSI', 'CIMB Niaga', 'Permata', 'BTN', 'Danamon', 'OCBC', 'Bank Jago', 'SeaBank', 'blu by BCA Digital'].map(function (b) { return '<option value="' + b + '">'; }).join('') + '</datalist>';
      var f = $('#fSis', ctx.el), EW = ['DANA', 'OVO', 'GoPay', 'ShopeePay', 'LinkAja'];
      var pratinjau = function () { $('#pvTujuan', ctx.el).innerHTML = htmlTujuan(tujuan.filter(function (t) { return t.nomor; }), f.info_pembayaran.value); };
      var gambar = function () {
        $('#dTujuan', ctx.el).innerHTML = tujuan.length ? tujuan.map(function (t, i) {
          var bank = t.jenis !== 'ewallet';
          return '<div class="card col" style="box-shadow:none;border:1px solid var(--border);gap:10px;padding:14px"><div class="row antara"><div class="seg" style="flex:1;max-width:320px"><button type="button" data-jenis="bank" data-i="' + i + '" class="' + (bank ? 'on' : '') + '">' + ik('kartu', 16) + 'Rekening bank</button><button type="button" data-jenis="ewallet" data-i="' + i + '" class="' + (!bank ? 'on' : '') + '">' + ik('hp', 16) + 'E-wallet</button></div>' +
            '<button type="button" class="btn btn-ghost btn-sm btn-ikon bahaya" data-hapus-tujuan="' + i + '" aria-label="Hapus tujuan">' + ik('hapus', 16) + '</button></div>' +
            '<div class="grid3"><div class="field"><label>' + (bank ? 'Bank' : 'E-wallet') + '</label>' + (bank ? '<input data-k="penyedia" data-i="' + i + '" list="daftarBank" value="' + esc(t.penyedia || '') + '" placeholder="BCA">'
              : '<select data-k="penyedia" data-i="' + i + '">' + EW.map(function (e) { return '<option' + (t.penyedia === e ? ' selected' : '') + '>' + e + '</option>'; }).join('') + '</select>') + '</div>' +
            '<div class="field"><label>' + (bank ? 'Nomor rekening' : 'Nomor tujuan') + '</label><input data-k="nomor" data-i="' + i + '" inputmode="numeric" value="' + esc(t.nomor || '') + '" placeholder="' + (bank ? '1234567890' : '0812xxxxxxxx') + '"></div>' +
            '<div class="field"><label>Atas nama</label><input data-k="atas_nama" data-i="' + i + '" value="' + esc(t.atas_nama || '') + '"></div></div></div>';
        }).join('') : '<p class="kecil muted">Belum ada tujuan pembayaran.</p>';
        $('[data-tambah-tujuan]', ctx.el).hidden = tujuan.length >= 5;
        pratinjau();
      };
      ctx.el.onclick = function (e) {
        var t;
        if (e.target.closest('[data-tambah-tujuan]')) { tujuan.push({ jenis: 'bank', penyedia: '', nomor: '', atas_nama: '' }); gambar(); }
        if ((t = e.target.closest('[data-hapus-tujuan]'))) { tujuan.splice(+t.getAttribute('data-hapus-tujuan'), 1); gambar(); }
        if ((t = e.target.closest('[data-jenis]'))) { var x = tujuan[+t.getAttribute('data-i')], j = t.getAttribute('data-jenis'); if (x.jenis !== j) { x.jenis = j; x.penyedia = j === 'ewallet' ? EW[0] : ''; gambar(); } }
      };
      var simpanKolom = function (e) { var k = e.target.getAttribute('data-k'); if (k) { tujuan[+e.target.getAttribute('data-i')][k] = e.target.value; pratinjau(); } else if (e.target.name === 'info_pembayaran') pratinjau(); };
      ctx.el.oninput = simpanKolom; ctx.el.onchange = simpanKolom;
      f.onsubmit = function (e) {
        e.preventDefault(); var d = dataForm(f);
        sibuk($('button[type=submit], button:not([type])', f), T('admin.sistem.save', { harga_langganan: d.harga_langganan, masa_coba_hari: d.masa_coba_hari, info_pembayaran: d.info_pembayaran, tujuan_pembayaran: tujuan }))
          .then(function (r) { Sesi.boot.sistem = r; Sesi.terapkanBoot(Sesi.boot); tujuan = r.tujuan_pembayaran.map(function (x) { return Object.assign({}, x); }); gambar(); toast('Pengaturan sistem disimpan.', 'ok'); })
          .catch(function (er) { if (!tampilGalat(f, er)) galatToast(er); });
      };
      gambar();
    }
  });
})(window);
