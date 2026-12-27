/* QRder — Katalog menu, halaman pelanggan (menu.get), kelola produk/kategori/add-on, meja & QR, tema, pengaturan outlet. */
var QR = QR || {};

QR.menu = {
  /* Katalog. publik: hanya aktif+habis, tanpa HPP/stok. staf: + stok. hpp: + HPP (owner). */
  katalog: function (ctx, o) {
    o = o || {};
    var kat = ctx.db.all('Kategori').filter(function (k) { return QR.ya(k.aktif); })
      .map(function (k) { return { id: k.id_kategori, nama: k.nama, ikon: k.ikon || '', urutan: QR.n(k.urutan) }; })
      .sort(function (a, b) { return a.urutan - b.urutan; });
    var katAktif = {}; kat.forEach(function (k) { katAktif[k.id] = 1; });
    var grup = ctx.db.all('GrupAddOn').filter(function (g) { return QR.ya(g.aktif); })
      .map(function (g) { return { id: g.id_grup, nama: g.nama, tipe: g.tipe === 'banyak' ? 'banyak' : 'satu', wajib: QR.ya(g.wajib), maks: QR.int(g.maks_pilihan), urutan: QR.n(g.urutan), opsi: [] }; })
      .sort(function (a, b) { return a.urutan - b.urutan; });
    var gm = {}; grup.forEach(function (g) { gm[g.id] = g; });
    ctx.db.all('OpsiAddOn').filter(function (x) { return QR.ya(x.aktif) && gm[x.id_grup]; })
      .sort(function (a, b) { return QR.n(a.urutan) - QR.n(b.urutan); })
      .forEach(function (x) { gm[x.id_grup].opsi.push({ id: x.id_opsi, nama: x.nama, harga: QR.int(x.harga_tambahan), bawaan: QR.ya(x.bawaan) }); });
    var prod = ctx.db.all('Produk').filter(function (p) { return (p.status === 'aktif' || p.status === 'habis') && katAktif[p.id_kategori]; })
      .map(function (p) {
        var x = { id: p.id_produk, kat: p.id_kategori, nama: p.nama, desk: p.deskripsi || '', foto: QR.urlFoto(p.foto_file_id, 800),
          harga: QR.int(p.harga_jual), promo: QR.int(p.harga_promo), promo_mulai: String(p.promo_mulai || '').slice(0, 10), promo_selesai: String(p.promo_selesai || '').slice(0, 10),
          status: p.status, label: QR.daftar(p.label), tag: QR.daftar(p.tag_ai), grup: QR.daftar(p.grup_addon).filter(function (g) { return gm[g]; }), urutan: QR.n(p.urutan) };
        if (o.staf) { x.lacak = QR.ya(p.lacak_stok); x.stok = QR.int(p.stok); x.stok_min = QR.int(p.stok_minimum); }
        if (o.hpp) x.hpp = QR.int(p.hpp);
        return x;
      }).sort(function (a, b) { return a.urutan - b.urutan || (a.nama < b.nama ? -1 : 1); });
    var dipakai = {}; prod.forEach(function (p) { p.grup.forEach(function (g) { dipakai[g] = 1; }); });
    return { kategori: kat, produk: prod, grup: grup.filter(function (g) { return dipakai[g.id] || o.staf; }) };
  },
  buka: function (ctx) {
    var s = QR.set(ctx);
    if (QR.ya(s.pesan_di_luar_jam)) return true;
    var a = QR.t.menit(s.jam_buka), b = QR.t.menit(s.jam_tutup), j = QR.t.str(ctx.now(), QR.zona(ctx)).slice(11, 16), m = QR.t.menit(j);
    if (a < 0 || b < 0 || a === b) return true;
    return a < b ? (m >= a && m < b) : (m >= a || m < b);
  },
  aturan: function (s) {
    return { ppn_persen: s.ppn_persen, service_persen: s.service_persen, harga_termasuk_pajak: s.harga_termasuk_pajak, batas_bayar_menit: s.batas_bayar_menit,
      jam_buka: s.jam_buka, jam_tutup: s.jam_tutup, pesan_di_luar_jam: s.pesan_di_luar_jam, zona_waktu: s.zona_waktu,
      bayar_online: QR.bayar.aktif(s), bayar_kasir: !QR.bayar.aktif(s) || QR.ya(s.bayar_kasir), bayar_uji: QR.bayar.aktif(s) && s.bayar_mode === 'uji' };
  },
  aiPublik: function (s) {
    return { aktif: QR.ya(s.ai_aktif), nama: s.ai_nama, sapaan: s.ai_sapaan, avatar: QR.urlFoto(s.ai_avatar_file_id, 160),
      contoh: QR.json(s.ai_contoh_pertanyaan, []).slice(0, 6), prioritas: QR.json(s.ai_produk_prioritas, []), dikecualikan: QR.json(s.ai_produk_dikecualikan, []) };
  },
  tema: function (s, draf) {
    var t = QR.json(draf ? (s.tema_draf || s.tema_terbit) : s.tema_terbit, null) || {};
    var hasil = {}; Object.keys(QR.TEMA_BAWAAN).forEach(function (k) { hasil[k] = t[k] === undefined ? QR.TEMA_BAWAAN[k] : t[k]; });
    hasil.logo = QR.urlFoto(hasil.logo_file_id || s.logo_file_id, 200); hasil.banner = QR.urlFoto(hasil.banner_file_id, 1200);
    return hasil;
  },
  /* Paket katalog publik (di-cache server per katalog_versi). */
  caraBayar: function (s) { return !QR.bayar.aktif(s) ? 'kasir' : QR.ya(s.bayar_kasir) ? 'dua' : 'online'; },
  paket: function (ctx, draf) {
    var s = QR.set(ctx), kunci = 'kat_' + ctx.outlet.id_outlet + '_' + s.katalog_versi;
    var hit = !draf && QR.env.cache.getJSON(kunci);
    if (hit) return hit;
    var paket = { katalog_versi: s.katalog_versi,
      outlet: { nama: s.nama_usaha || ctx.outlet.nama, alamat: s.alamat, telepon: s.telepon, logo: QR.urlFoto(s.logo_file_id, 200) },
      tema: QR.menu.tema(s, draf), katalog: QR.menu.katalog(ctx, {}), aturan: QR.menu.aturan(s), ai: QR.menu.aiPublik(s) };
    if (!draf) QR.env.cache.putJSON(kunci, paket, 21600);
    return paket;
  },
  setStaf: function (ctx) {
    var s = QR.set(ctx);
    return { nama_usaha: s.nama_usaha, alamat: s.alamat, telepon: s.telepon, zona_waktu: s.zona_waktu, ppn_persen: s.ppn_persen, service_persen: s.service_persen,
      harga_termasuk_pajak: s.harga_termasuk_pajak, batas_bayar_menit: s.batas_bayar_menit, diskon_maks_persen_kasir: s.diskon_maks_persen_kasir,
      struk_lebar_mm: s.struk_lebar_mm, struk_header: s.struk_header, struk_footer: s.struk_footer, struk_qris: QR.urlFoto(s.struk_qris_file_id, 400),
      struk_template: s.struk_template, struk_wa_mode: s.struk_wa_mode === 'fonnte' ? 'fonnte' : 'kasir', logo: QR.urlFoto(s.logo_file_id, 200), katalog_versi: s.katalog_versi, ai_aktif: QR.ya(s.ai_aktif), ai_nama: s.ai_nama };
  }
};

/* ------------------------------------------------------------------ meja & token QR */
QR.meja = {
  dariToken: function (ctx, token) {
    var t = String(token || '').trim();
    var idx = /^[A-Za-z0-9]{8,20}$/.test(t) ? ctx.db.get('IndeksMeja', t) : null;
    if (!idx) throw QR.galat('QR_TIDAK_BERLAKU', 'QR tidak berlaku, silakan hubungi kasir.');
    var o = ctx.db.get('Outlet', idx.id_outlet);
    if (!o) throw QR.galat('QR_TIDAK_BERLAKU', 'QR tidak berlaku, silakan hubungi kasir.');
    QR.outlet.pakai(ctx, o);
    var m = ctx.db.get('Meja', idx.id_meja);
    if (!m || !QR.ya(m.aktif) || m.token !== t) throw QR.galat('QR_TIDAK_BERLAKU', 'QR tidak berlaku, silakan hubungi kasir.');
    return m;
  },
  dto: function (m) { return { id: m.id_meja, nama: m.nama, area: m.area, token: m.token, aktif: QR.ya(m.aktif) }; }
};

QR.aksi('menu.get', { publik: true }, function (ctx, p) {
  var m = QR.meja.dariToken(ctx, p.m), st = QR.outlet.status(ctx, ctx.outlet), s = QR.set(ctx);
  if (st.kode === 'terkunci') return { terkunci: true, outlet: { nama: s.nama_usaha || ctx.outlet.nama } };   // PEL-14: tanpa menyebut langganan
  var res = { katalog_versi: s.katalog_versi, meja: { id: m.id_meja, nama: m.nama, area: m.area }, buka: QR.menu.buka(ctx), sekarang: ctx.now() };
  if (p.v && QR.n(p.v) === s.katalog_versi) { res.sama = true; return res; }
  var paket = QR.menu.paket(ctx, false);
  Object.keys(paket).forEach(function (k) { res[k] = paket[k]; });
  return res;
});

QR.aksi('menu.preview', { peran: ['owner'] }, function (ctx) { return QR.menu.paket(ctx, true); });

/* ------------------------------------------------------------------ produk */
QR.dtoProduk = function (p) {
  return { id: p.id_produk, kat: p.id_kategori, nama: p.nama, desk: p.deskripsi || '', foto_id: p.foto_file_id || '', foto: QR.urlFoto(p.foto_file_id, 400),
    hpp: QR.int(p.hpp), harga: QR.int(p.harga_jual), promo: QR.int(p.harga_promo) || '', promo_mulai: String(p.promo_mulai || '').slice(0, 10), promo_selesai: String(p.promo_selesai || '').slice(0, 10),
    lacak: QR.ya(p.lacak_stok), stok: QR.int(p.stok), stok_min: QR.int(p.stok_minimum), status: p.status || 'aktif', label: QR.daftar(p.label),
    tag: QR.daftar(p.tag_ai), grup: QR.daftar(p.grup_addon), urutan: QR.n(p.urutan), diubah: p.diubah_pada || '', oleh: p.diubah_oleh || '' };
};
QR.aksi('product.list', { peran: ['owner'], cache: true }, function (ctx) {
  return ctx.db.all('Produk').map(QR.dtoProduk).sort(function (a, b) { return a.urutan - b.urutan || (a.nama < b.nama ? -1 : 1); });
});

QR.aksi('product.save', { peran: ['owner'], tulis: true }, function (ctx, p) {
  var nama = QR.cek.teks(p.nama, 'Nama produk', 2, 60, 'nama');
  var desk = QR.cek.teks(p.desk, 'Deskripsi', 0, 300, 'desk');
  var harga = QR.cek.angka(p.harga, 'Harga jual', 0, 100000000, 'harga');
  var hpp = QR.cek.angka(p.hpp || 0, 'HPP', 0, 100000000, 'hpp');
  var promo = p.promo === '' || p.promo === null || p.promo === undefined || QR.n(p.promo) === 0 ? '' : QR.cek.angka(p.promo, 'Harga promo', 1, 100000000, 'promo');
  if (promo !== '' && promo >= harga) throw QR.galat('VALIDATION', 'Harga promo harus lebih kecil dari harga jual.', { promo: 'Harus lebih kecil dari harga jual.' });
  var pm = QR.bersih(p.promo_mulai, 10), ps = QR.bersih(p.promo_selesai, 10);
  if (pm && ps && ps < pm) throw QR.galat('VALIDATION', 'Tanggal selesai promo harus setelah tanggal mulai.', { promo_selesai: 'Harus ≥ tanggal mulai.' });
  var lacak = QR.yn(p.lacak), stok = lacak === 'Y' ? QR.cek.angka(p.stok || 0, 'Stok', 0, 1000000, 'stok') : 0;
  var stokMin = QR.cek.angka(p.stok_min || 0, 'Stok minimum', 0, 1000000, 'stok_min');
  var status = ['aktif', 'habis', 'nonaktif'].indexOf(p.status) >= 0 ? p.status : 'aktif';
  var label = QR.daftar(p.label).filter(function (l) { return QR.LABEL_PRODUK.indexOf(l) >= 0; });
  var semuaTag = []; Object.keys(QR.TAG_AI).forEach(function (k) { semuaTag = semuaTag.concat(QR.TAG_AI[k]); });
  var tag = QR.daftar(p.tag).filter(function (t) { return semuaTag.indexOf(t) >= 0; });
  return ctx.kunci(function () {
    if (!ctx.db.get('Kategori', p.kat)) throw QR.galat('VALIDATION', 'Pilih kategori.', { kat: 'Wajib dipilih.' });
    var lama = p.id ? ctx.db.get('Produk', p.id) : null;
    if (p.id && !lama) throw QR.galat('NOT_FOUND', 'Produk tidak ditemukan.');
    var kembar = ctx.db.all('Produk').some(function (x) { return x.id_kategori === p.kat && x.status !== 'nonaktif' && QR.normal(x.nama) === QR.normal(nama) && (!lama || x.id_produk !== lama.id_produk); });
    if (kembar) throw QR.galat('VALIDATION', 'Nama produk sudah ada di kategori ini.', { nama: 'Sudah ada di kategori ini.' });
    var grup = QR.daftar(p.grup).filter(function (g) { return ctx.db.get('GrupAddOn', g); });
    var row = { id_kategori: p.kat, nama: nama, deskripsi: desk, foto_file_id: QR.bersih(p.foto_id, 200), hpp: hpp, harga_jual: harga, harga_promo: promo,
      promo_mulai: pm, promo_selesai: ps, lacak_stok: lacak, stok_minimum: stokMin, status: status, label: label.join(', '), tag_ai: tag.join(', '),
      grup_addon: grup.join(', '), diubah_pada: QR.sekarangStr(ctx), diubah_oleh: ctx.u.n };
    if (lacak === 'Y' && status === 'aktif' && stok <= 0 && (!lama || QR.int(lama.stok) !== stok || !QR.ya(lama.lacak_stok))) row.status = 'habis';
    var id;
    if (lama) {
      id = lama.id_produk;
      if (lacak === 'Y' && QR.int(lama.stok) !== stok) {
        row.stok = stok;
        QR.stok.mutasi(ctx, lama, 'penyesuaian', stok - QR.int(lama.stok), stok, '', 'Diubah dari form produk');
      }
      if (QR.int(lama.harga_jual) !== harga || QR.int(lama.hpp) !== hpp) QR.catat(ctx, 'ubah_harga', id, { harga: lama.harga_jual, hpp: lama.hpp }, { harga: harga, hpp: hpp });
      ctx.db.update('Produk', id, row);
    } else {
      id = QR.idBerikut(ctx, 'Produk', 'id_produk', 'PRD', 4);
      row.id_produk = id; row.stok = stok; row.urutan = ctx.db.all('Produk').length + 1;
      ctx.db.insert('Produk', [row]);
      if (lacak === 'Y' && stok > 0) QR.stok.mutasi(ctx, row, 'masuk', stok, stok, '', 'Stok awal');
    }
    QR.naikkanKatalog(ctx);
    return QR.dtoProduk(ctx.db.get('Produk', id));
  });
});

QR.aksi('product.setAvailability', { peran: ['owner', 'kasir', 'dapur'], tulis: true }, function (ctx, p) {
  var status = p.status === 'habis' ? 'habis' : 'aktif';
  return ctx.kunci(function () {
    var x = ctx.db.get('Produk', p.id); if (!x || x.status === 'nonaktif') throw QR.galat('NOT_FOUND', 'Produk tidak ditemukan.');
    if (status === 'aktif' && QR.ya(x.lacak_stok) && QR.int(x.stok) <= 0) throw QR.galat('VALIDATION', 'Stok ' + x.nama + ' masih 0. Tambah stok dulu di menu Stok.');
    ctx.db.update('Produk', x.id_produk, { status: status, diubah_pada: QR.sekarangStr(ctx), diubah_oleh: ctx.u.n });
    QR.naikkanKatalog(ctx);
    return { id: x.id_produk, status: status };
  });
});

QR.aksi('product.duplicate', { peran: ['owner'], tulis: true }, function (ctx, p) {
  return ctx.kunci(function () {
    var x = ctx.db.get('Produk', p.id); if (!x) throw QR.galat('NOT_FOUND', 'Produk tidak ditemukan.');
    var row = {}; Object.keys(x).forEach(function (k) { row[k] = x[k]; });
    row.id_produk = QR.idBerikut(ctx, 'Produk', 'id_produk', 'PRD', 4); row.nama = (x.nama + ' (salinan)').slice(0, 60); row.status = 'nonaktif';
    row.stok = 0; row.urutan = ctx.db.all('Produk').length + 1; row.diubah_pada = QR.sekarangStr(ctx); row.diubah_oleh = ctx.u.n;
    ctx.db.insert('Produk', [row]);
    return QR.dtoProduk(row);
  });
});

/* ------------------------------------------------------------------ kategori & add-on */
QR.aksi('category.list', { peran: ['owner'], cache: true }, function (ctx) {
  var jml = {}; ctx.db.all('Produk').forEach(function (p) { if (p.status !== 'nonaktif') jml[p.id_kategori] = (jml[p.id_kategori] || 0) + 1; });
  return ctx.db.all('Kategori').map(function (k) { return { id: k.id_kategori, nama: k.nama, ikon: k.ikon, urutan: QR.n(k.urutan), aktif: QR.ya(k.aktif), produk: jml[k.id_kategori] || 0 }; })
    .sort(function (a, b) { return a.urutan - b.urutan; });
});
QR.aksi('category.save', { peran: ['owner'], tulis: true }, function (ctx, p) {
  var nama = QR.cek.teks(p.nama, 'Nama kategori', 2, 40, 'nama');
  return ctx.kunci(function () {
    if (ctx.db.all('Kategori').some(function (k) { return QR.normal(k.nama) === QR.normal(nama) && k.id_kategori !== p.id; })) throw QR.galat('VALIDATION', 'Nama kategori sudah ada.', { nama: 'Sudah ada.' });
    var row = { nama: nama, ikon: QR.bersih(p.ikon, 30), aktif: QR.yn(p.aktif === undefined ? true : p.aktif) };
    if (p.id && ctx.db.get('Kategori', p.id)) ctx.db.update('Kategori', p.id, row);
    else { row.id_kategori = QR.idBerikut(ctx, 'Kategori', 'id_kategori', 'KAT', 3); row.urutan = ctx.db.all('Kategori').length + 1; ctx.db.insert('Kategori', [row]); p.id = row.id_kategori; }
    QR.naikkanKatalog(ctx);
    return { id: p.id };
  });
});
QR.aksi('category.reorder', { peran: ['owner'], tulis: true }, function (ctx, p) {
  return ctx.kunci(function () {
    (p.ids || []).forEach(function (id, i) { if (ctx.db.get('Kategori', id)) ctx.db.update('Kategori', id, { urutan: i + 1 }); });
    QR.naikkanKatalog(ctx); return { ok: true };
  });
});
/* Urutan menu (seret di tabel Produk). ids = menu satu kategori dalam urutan baru; menu itu bertukar posisi di antara
 * slot miliknya sendiri, menu lain tidak bergeser. Seluruh urutan dinomori ulang 1..N agar tidak ada nilai kembar. */
QR.aksi('product.reorder', { peran: ['owner'], tulis: true }, function (ctx, p) {
  var ids = [], dipilih = {};
  (p.ids || []).forEach(function (id) { id = String(id); if (!dipilih[id]) { dipilih[id] = 1; ids.push(id); } });
  if (ids.length < 2 || ids.length > 500) throw QR.galat('VALIDATION', 'Urutan menu tidak valid.');
  return ctx.kunci(function () {
    var semua = ctx.db.all('Produk').slice().sort(function (a, b) { return QR.n(a.urutan) - QR.n(b.urutan) || (a.nama < b.nama ? -1 : 1); }), peta = {};
    semua.forEach(function (x) { peta[x.id_produk] = x; });
    if (ids.some(function (id) { return !peta[id]; })) throw QR.galat('NOT_FOUND', 'Ada menu yang tidak ditemukan. Muat ulang halaman.');
    var k = 0, n = 0, baru = semua.map(function (x) { return dipilih[x.id_produk] ? peta[ids[k++]] : x; });
    baru.forEach(function (x, i) { if (QR.n(x.urutan) !== i + 1) { ctx.db.update('Produk', x.id_produk, { urutan: i + 1 }); n++; } });
    if (n) { QR.naikkanKatalog(ctx); QR.catat(ctx, 'ubah_menu', 'urutan', null, { menu: ids.length }); }
    return { diubah: n };
  });
});
QR.aksi('addon.list', { peran: ['owner'], cache: true }, function (ctx) {
  var pakai = {}; ctx.db.all('Produk').forEach(function (p) { if (p.status !== 'nonaktif') QR.daftar(p.grup_addon).forEach(function (g) { (pakai[g] = pakai[g] || []).push(p.id_produk); }); });
  var opsi = ctx.db.all('OpsiAddOn');
  return ctx.db.all('GrupAddOn').map(function (g) {
    return { id: g.id_grup, nama: g.nama, tipe: g.tipe, wajib: QR.ya(g.wajib), maks: QR.int(g.maks_pilihan), urutan: QR.n(g.urutan), aktif: QR.ya(g.aktif), produk: pakai[g.id_grup] || [],
      opsi: opsi.filter(function (o) { return o.id_grup === g.id_grup; }).sort(function (a, b) { return QR.n(a.urutan) - QR.n(b.urutan); })
        .map(function (o) { return { id: o.id_opsi, nama: o.nama, harga: QR.int(o.harga_tambahan), bawaan: QR.ya(o.bawaan), aktif: QR.ya(o.aktif) }; }) };
  }).sort(function (a, b) { return a.urutan - b.urutan; });
});
QR.aksi('addon.saveGroup', { peran: ['owner'], tulis: true }, function (ctx, p) {
  var nama = QR.cek.teks(p.nama, 'Nama grup', 2, 40, 'nama'), tipe = p.tipe === 'banyak' ? 'banyak' : 'satu';
  var opsi = (p.opsi || []).filter(function (o) { return o && String(o.nama || '').trim(); });
  if (!opsi.length) throw QR.galat('VALIDATION', 'Tambahkan minimal satu pilihan.');
  opsi.forEach(function (o, i) { QR.cek.teks(o.nama, 'Nama pilihan ke-' + (i + 1), 1, 40); QR.cek.angka(o.harga || 0, 'Harga tambahan ' + o.nama, 0, 10000000); });
  return ctx.kunci(function () {
    var g = { nama: nama, tipe: tipe, wajib: QR.yn(p.wajib), maks_pilihan: tipe === 'banyak' ? QR.int(p.maks) : 1, aktif: QR.yn(p.aktif === undefined ? true : p.aktif) };
    var id = p.id;
    if (id && ctx.db.get('GrupAddOn', id)) ctx.db.update('GrupAddOn', id, g);
    else { id = QR.idBerikut(ctx, 'GrupAddOn', 'id_grup', 'GRP', 3); g.id_grup = id; g.urutan = ctx.db.all('GrupAddOn').length + 1; ctx.db.insert('GrupAddOn', [g]); }
    var lamaIds = {}; ctx.db.all('OpsiAddOn').forEach(function (o) { if (o.id_grup === id) lamaIds[o.id_opsi] = 1; });
    var bawaanSatu = false;
    opsi.forEach(function (o, i) {
      var bawaan = QR.ya(o.bawaan) && !(tipe === 'satu' && bawaanSatu); if (bawaan && tipe === 'satu') bawaanSatu = true;
      var row = { id_grup: id, nama: QR.bersih(o.nama, 40), harga_tambahan: QR.int(o.harga), bawaan: bawaan ? 'Y' : 'N', urutan: i + 1, aktif: QR.yn(o.aktif === undefined ? true : o.aktif) };
      if (o.id && lamaIds[o.id]) { ctx.db.update('OpsiAddOn', o.id, row); delete lamaIds[o.id]; }
      else { row.id_opsi = QR.idBerikut(ctx, 'OpsiAddOn', 'id_opsi', 'OPS', 4); ctx.db.insert('OpsiAddOn', [row]); }
    });
    Object.keys(lamaIds).forEach(function (oid) { ctx.db.update('OpsiAddOn', oid, { aktif: 'N' }); });   // opsi yang dihapus → nonaktif (riwayat tetap utuh)
    QR.naikkanKatalog(ctx);
    return { id: id };
  });
});
QR.aksi('addon.assign', { peran: ['owner'], tulis: true }, function (ctx, p) {
  return ctx.kunci(function () {
    if (!ctx.db.get('GrupAddOn', p.id_grup)) throw QR.galat('NOT_FOUND', 'Grup tidak ditemukan.');
    var mau = {}; (p.produk || []).forEach(function (id) { mau[id] = 1; });
    ctx.db.all('Produk').forEach(function (x) {
      var g = QR.daftar(x.grup_addon), ada = g.indexOf(p.id_grup) >= 0;
      if (mau[x.id_produk] && !ada) ctx.db.update('Produk', x.id_produk, { grup_addon: g.concat([p.id_grup]).join(', ') });
      if (!mau[x.id_produk] && ada) ctx.db.update('Produk', x.id_produk, { grup_addon: g.filter(function (y) { return y !== p.id_grup; }).join(', ') });
    });
    QR.naikkanKatalog(ctx);
    return { ok: true };
  });
});

/* ------------------------------------------------------------------ unggah foto (dikompres di browser ≤ 300 KB) */
QR.aksi('upload.photo', { peran: ['owner'], tulis: true }, function (ctx, p) {
  var mime = String(p.mime || ''), b64 = String(p.base64 || ''), kecil = p.jenis === 'produk' ? String(p.kecil || '') : '';
  if (!/^image\/(jpeg|png|webp)$/.test(mime)) throw QR.galat('VALIDATION', 'Format foto harus JPG, PNG, atau WebP.');
  if (b64.length > 420000) throw QR.galat('VALIDATION', 'Ukuran foto setelah kompres maksimal 300 KB.');
  if (kecil.length > 140000) kecil = '';                                             // tidak wajar untuk 480 px: cukup simpan foto besar
  var folder = ({ produk: 'foto', logo: 'aset', banner: 'aset', avatar: 'aset', qris: 'aset' })[p.jenis] || 'foto';
  var id = QR.env.berkas.simpan({ folder: folder, nama: (p.jenis || 'foto') + '-' + ctx.now(), mime: mime, base64: b64, kecil: kecil, publik: true, outlet: ctx.outlet });
  return { id: id, url: QR.urlFoto(id, 800) };
});

/* ------------------------------------------------------------------ meja & QR */
QR.aksi('table.list', { peran: ['owner'], cache: true }, function (ctx) {
  return { meja: ctx.db.all('Meja').map(QR.meja.dto).sort(function (a, b) { return a.id < b.id ? -1 : 1; }), frontend: QR.env.prop('FRONTEND_ORIGIN') || '', link: QR.tautan.info(ctx), cara: QR.menu.caraBayar(QR.set(ctx)) };
});
QR.meja.buat = function (ctx, nama, area) {
  var id = QR.idBerikut(ctx, 'Meja', 'id_meja', 'MJ', 3), token = QR.tokenAcak(12);
  ctx.db.insert('Meja', [{ id_meja: id, nama: nama, area: area, token: token, aktif: 'Y', dibuat_pada: QR.sekarangStr(ctx) }]);
  ctx.db.insert('IndeksMeja', [{ token: token, id_outlet: ctx.outlet.id_outlet, id_meja: id }]);
  return id;
};
QR.aksi('table.save', { peran: ['owner'], tulis: true }, function (ctx, p) {
  var nama = QR.cek.teks(p.nama, 'Nama meja', 1, 30, 'nama'), area = QR.cek.teks(p.area, 'Area', 0, 30, 'area');
  return ctx.kunci(function () {
    if (ctx.db.all('Meja').some(function (m) { return QR.normal(m.nama) === QR.normal(nama) && m.id_meja !== p.id; })) throw QR.galat('VALIDATION', 'Nama meja sudah dipakai.', { nama: 'Sudah dipakai.' });
    if (p.id && ctx.db.get('Meja', p.id)) { ctx.db.update('Meja', p.id, { nama: nama, area: area, aktif: QR.yn(p.aktif === undefined ? true : p.aktif) }); return QR.meja.dto(ctx.db.get('Meja', p.id)); }
    return QR.meja.dto(ctx.db.get('Meja', QR.meja.buat(ctx, nama, area)));
  });
});
QR.aksi('table.bulk', { peran: ['owner'], tulis: true }, function (ctx, p) {
  var prefix = QR.cek.teks(p.prefix || 'Meja', 'Awalan', 1, 20), dari = QR.cek.angka(p.dari, 'Nomor awal', 1, 999), sampai = QR.cek.angka(p.sampai, 'Nomor akhir', dari, 999);
  if (sampai - dari > 99) throw QR.galat('VALIDATION', 'Maksimal 100 meja sekali tambah.');
  var area = QR.bersih(p.area, 30);
  return ctx.kunci(function () {
    var ada = {}; ctx.db.all('Meja').forEach(function (m) { ada[QR.normal(m.nama)] = 1; });
    var n = 0;
    for (var i = dari; i <= sampai; i++) { var nama = prefix + ' ' + (i < 10 ? '0' + i : i); if (!ada[QR.normal(nama)]) { QR.meja.buat(ctx, nama, area); n++; } }
    return { dibuat: n };
  });
});
QR.aksi('table.regenerateToken', { peran: ['owner'], tulis: true }, function (ctx, p) {
  return ctx.kunci(function () {
    var m = ctx.db.get('Meja', p.id); if (!m) throw QR.galat('NOT_FOUND', 'Meja tidak ditemukan.');
    var token = QR.tokenAcak(12);
    if (m.token) ctx.db.remove('IndeksMeja', m.token);
    ctx.db.insert('IndeksMeja', [{ token: token, id_outlet: ctx.outlet.id_outlet, id_meja: m.id_meja }]);
    ctx.db.update('Meja', m.id_meja, { token: token });
    QR.catat(ctx, 'ganti_token', m.id_meja, null, null);
    return QR.meja.dto(ctx.db.get('Meja', m.id_meja));
  });
});

/* ------------------------------------------------------------------ tema (7 template, draf → terbit). QR.cekTema ada di inti.js (dipakai juga Studio di browser). */
QR.aksi('theme.get', { peran: ['owner'] }, function (ctx) {
  var s = QR.set(ctx);
  return { draf: QR.menu.tema(s, true), terbit: QR.menu.tema(s, false), beda: (s.tema_draf || '') !== (s.tema_terbit || '') && !!s.tema_draf, riwayat: QR.json(s.tema_riwayat, []) };
});
QR.aksi('theme.saveDraft', { peran: ['owner'], tulis: true }, function (ctx, p) {
  var t = QR.cekTema(p.tema);
  ctx.kunci(function () { QR.simpanSet(ctx, { tema_draf: JSON.stringify(t) }); });
  return { ok: true };
});
QR.aksi('theme.publish', { peran: ['owner'], tulis: true }, function (ctx, p) {
  var t = QR.cekTema(p.tema);
  ctx.kunci(function () {
    var s = QR.set(ctx), riw = QR.json(s.tema_riwayat, []);
    if (s.tema_terbit) riw.unshift({ waktu: QR.sekarangStr(ctx), tema: QR.json(s.tema_terbit, {}) });
    QR.simpanSet(ctx, { tema_draf: JSON.stringify(t), tema_terbit: JSON.stringify(t), tema_riwayat: JSON.stringify(riw.slice(0, 5)) });
    QR.naikkanKatalog(ctx);
    QR.catat(ctx, 'terbitkan_tema', t.template, null, t);
  });
  return { ok: true };
});
QR.aksi('theme.revert', { peran: ['owner'], tulis: true }, function (ctx) {
  ctx.kunci(function () { var s = QR.set(ctx); QR.simpanSet(ctx, { tema_draf: s.tema_terbit }); });
  return { ok: true };
});

/* ------------------------------------------------------------------ pengaturan outlet */
QR.SET_BOLEH = ['nama_usaha', 'alamat', 'telepon', 'logo_file_id', 'zona_waktu', 'ppn_persen', 'service_persen', 'harga_termasuk_pajak', 'jam_buka', 'jam_tutup',
  'pesan_di_luar_jam', 'maks_pesanan_terbuka_per_meja', 'jeda_kirim_detik', 'batas_bayar_menit', 'diskon_maks_persen_kasir', 'struk_lebar_mm', 'struk_header',
  'struk_footer', 'struk_qris_file_id', 'struk_template', 'email_rekap', 'rekap_email_aktif'];
QR.aksi('settings.get', { peran: ['owner'] }, function (ctx) {
  var s = QR.set(ctx), o = {};
  QR.SET_BOLEH.forEach(function (k) { o[k] = s[k]; });
  o.logo = QR.urlFoto(s.logo_file_id, 200); o.struk_qris = QR.urlFoto(s.struk_qris_file_id, 400);
  o.punya_pin_owner = !!QR.env.prop('PINOWNER_' + ctx.outlet.id_outlet);
  return o;
});
QR.aksi('settings.save', { peran: ['owner'], tulis: true }, function (ctx, p) {
  var d = {}, f = {};
  QR.SET_BOLEH.forEach(function (k) { if (p[k] !== undefined) d[k] = p[k]; });
  if (d.nama_usaha !== undefined) d.nama_usaha = QR.cek.teks(d.nama_usaha, 'Nama usaha', 2, 60, 'nama_usaha');
  if (d.alamat !== undefined) d.alamat = QR.cek.teks(d.alamat, 'Alamat', 0, 200, 'alamat');
  if (d.telepon !== undefined) d.telepon = QR.cek.teks(d.telepon, 'Telepon', 0, 30, 'telepon');
  if (d.zona_waktu !== undefined && !QR.ZONA[d.zona_waktu]) d.zona_waktu = 'Asia/Jakarta';
  ['ppn_persen', 'service_persen'].forEach(function (k) { if (d[k] !== undefined) d[k] = QR.cek.angka(d[k], k === 'ppn_persen' ? 'PPN' : 'Service', 0, 30, k); });
  ['harga_termasuk_pajak', 'pesan_di_luar_jam', 'rekap_email_aktif'].forEach(function (k) { if (d[k] !== undefined) d[k] = QR.yn(d[k]); });
  ['jam_buka', 'jam_tutup'].forEach(function (k) { if (d[k] !== undefined && !/^\d{2}:\d{2}$/.test(d[k])) f[k] = 'Format JJ:MM.'; });
  if (d.maks_pesanan_terbuka_per_meja !== undefined) d.maks_pesanan_terbuka_per_meja = QR.cek.angka(d.maks_pesanan_terbuka_per_meja, 'Maks pesanan terbuka', 1, 20, 'maks_pesanan_terbuka_per_meja');
  if (d.jeda_kirim_detik !== undefined) d.jeda_kirim_detik = QR.cek.angka(d.jeda_kirim_detik, 'Jeda kirim', 0, 600, 'jeda_kirim_detik');
  if (d.batas_bayar_menit !== undefined) d.batas_bayar_menit = QR.cek.angka(d.batas_bayar_menit, 'Batas waktu bayar', 10, 120, 'batas_bayar_menit');
  if (d.diskon_maks_persen_kasir !== undefined) d.diskon_maks_persen_kasir = QR.cek.angka(d.diskon_maks_persen_kasir, 'Diskon maks kasir', 0, 100);
  if (d.struk_lebar_mm !== undefined) d.struk_lebar_mm = QR.int(d.struk_lebar_mm) === 80 ? 80 : 58;
  ['struk_header', 'struk_footer'].forEach(function (k) { if (d[k] !== undefined) d[k] = QR.cek.teks(d[k], k === 'struk_header' ? 'Header struk' : 'Footer struk', 0, 200); });
  if (d.struk_template !== undefined) d.struk_template = QR.cek.teks(d.struk_template, 'Template struk', 0, 6000);
  if (d.email_rekap !== undefined && d.email_rekap && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email_rekap)) f.email_rekap = 'Format email tidak valid.';
  if (Object.keys(f).length) throw QR.galat('VALIDATION', 'Periksa kembali isian yang ditandai.', f);
  ctx.kunci(function () {
    var s = QR.set(ctx), sebelum = {};
    Object.keys(d).forEach(function (k) { sebelum[k] = s[k]; });
    QR.simpanSet(ctx, d);
    if (d.zona_waktu && d.zona_waktu !== ctx.outlet.zona_waktu) ctx.db.update('Outlet', ctx.outlet.id_outlet, { zona_waktu: d.zona_waktu });
    if (d.nama_usaha && d.nama_usaha !== ctx.outlet.nama) ctx.db.update('Outlet', ctx.outlet.id_outlet, { nama: d.nama_usaha });
    QR.naikkanKatalog(ctx);
    QR.catat(ctx, 'ubah_pengaturan', Object.keys(d).join(','), sebelum, d);
  });
  return { ok: true };
});
