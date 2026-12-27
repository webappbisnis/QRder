/* QRder — Siklus pesanan (PRD §5.2): Menunggu bayar → Lunas → Diproses → Siap → Diantar, plus Batal & Kedaluwarsa.
 * Aturan kunci: selalu bayar dulu, harga selalu dihitung ulang di server, stok dipotong saat LUNAS, nomor harian #023 per outlet.
 */
var QR = QR || {};

QR.pesanan = {
  batasMs: function (ctx) { return QR.set(ctx).batas_bayar_menit * 60000; },
  tenggat: function (ctx, r) { return QR.t.ms(r.waktu_masuk, QR.zona(ctx)) + QR.pesanan.batasMs(ctx); },
  status: function (ctx, r) {             // status efektif (kedaluwarsa dihitung seketika walau belum ditulis)
    if (r.status === QR.ST.MENUNGGU && ctx.now() > QR.pesanan.tenggat(ctx, r)) return QR.ST.KEDALUWARSA;
    return r.status;
  },
  petaDetail: function (ctx, rows) {
    var m = {}; (rows || ctx.db.all('DetailPesanan')).forEach(function (d) { if (d.status_item !== 'dihapus') (m[d.id_pesanan] = m[d.id_pesanan] || []).push(d); });
    return m;
  },
  dtoItem: function (d) {
    return { id: d.id_detail, id_produk: d.id_produk, nama: d.nama_produk, kat: d.id_kategori, harga: QR.int(d.harga_satuan), addon: QR.json(d.addon, []),
      harga_addon: QR.int(d.harga_addon), qty: QR.int(d.qty), catatan: d.catatan_item || '', subtotal: QR.int(d.subtotal), sumber: d.sumber_item || 'menu' };
  },
  dto: function (ctx, r, detail, opsi) {
    var z = QR.zona(ctx), st = QR.pesanan.status(ctx, r);
    var o = { id: r.id_pesanan, no: r.no_pesanan, tanggal: r.tanggal, id_meja: r.id_meja, meja: r.nama_meja, jenis: r.jenis, sumber: r.sumber, nama: r.nama_pelanggan || '',
      status: st, t_masuk: QR.t.ms(r.waktu_masuk, z), t_bayar: QR.t.ms(r.waktu_bayar, z), t_proses: QR.t.ms(r.waktu_proses, z), t_siap: QR.t.ms(r.waktu_siap, z),
      t_selesai: QR.t.ms(r.waktu_selesai, z), tenggat: r.status === QR.ST.MENUNGGU ? QR.pesanan.tenggat(ctx, r) : 0,
      subtotal: QR.int(r.subtotal), diskon: QR.int(r.diskon), ppn: QR.int(r.ppn), service: QR.int(r.service), total: QR.int(r.total),
      metode: r.metode_bayar || '', uang: QR.int(r.uang_diterima), kembalian: QR.int(r.kembalian), ref: r.no_referensi || '', kasir: r.nama_kasir || '',
      catatan: r.catatan_pesanan || '', revisi: QR.int(r.revisi), cetak: QR.int(r.jumlah_cetak), alasan_batal: r.alasan_batal || '',
      items: (detail || []).map(QR.pesanan.dtoItem) };
    if (opsi && opsi.publik) { delete o.kasir; delete o.ref; delete o.uang; delete o.kembalian; }
    return o;
  },
  /* Hitung semua baris dari katalog server. Produk habis/nonaktif ditolak. */
  hitungBaris: function (ctx, items, opsi) {
    opsi = opsi || {};
    if (!Array.isArray(items) || !items.length) throw QR.galat('VALIDATION', 'Keranjang masih kosong.');
    if (items.length > 30) throw QR.galat('VALIDATION', 'Maksimal 30 baris item per pesanan.');
    var kat = QR.menu.katalog(ctx, { staf: true }), tgl = QR.hariIni(ctx), peta = QR.harga.peta(kat);
    return items.map(function (it) {
      var p = peta.produk[it.id_produk];
      if (!p) throw QR.galat('PRODUK_HABIS', 'Ada produk yang sudah tidak tersedia. Keranjang diperbarui.', { id_produk: it.id_produk });
      if (p.status !== 'aktif' && !opsi.izinkanHabis) throw QR.galat('PRODUK_HABIS', p.nama + ' sudah habis.', { id_produk: p.id });
      var b = QR.harga.baris(kat, it, tgl);
      b.hpp_satuan = QR.int((ctx.db.get('Produk', p.id) || {}).hpp);
      if (it.id_detail) b.id_detail = String(it.id_detail);
      return b;
    });
  },
  /* Cek stok untuk produk yang dilacak. Mengembalikan daftar kekurangan [{nama, stok, butuh}]. */
  kurangStok: function (ctx, baris) {
    var butuh = {};
    baris.forEach(function (b) { butuh[b.id_produk] = (butuh[b.id_produk] || 0) + QR.int(b.qty); });
    var kurang = [];
    Object.keys(butuh).forEach(function (id) {
      var p = ctx.db.get('Produk', id);
      if (p && QR.ya(p.lacak_stok) && QR.int(p.stok) < butuh[id]) kurang.push({ id_produk: id, nama: p.nama, stok: QR.int(p.stok), butuh: butuh[id] });
    });
    return kurang;
  },
  pesanStok: function (k) {
    return k.map(function (x) { return 'Stok ' + x.nama + ' tersisa ' + x.stok + ', pesanan ' + x.butuh + '.'; }).join(' ');
  },
  ringkas: function (ctx, baris, diskon) {
    var sub = 0; baris.forEach(function (b) { sub += b.subtotal; });
    return QR.harga.total(sub, QR.menu.aturan(QR.set(ctx)), diskon || 0);
  },
  /* Simpan pesanan baru (di dalam kunci). */
  simpan: function (ctx, d) {
    var z = QR.zona(ctx), now = ctx.now(), tgl = QR.t.hari(now, z), yymmdd = tgl.slice(2).replace(/-/g, '');
    var hariIni = ctx.db.all('Pesanan').filter(function (r) { return r.tanggal === tgl; });
    var maksNo = 0, maksId = 0;
    hariIni.forEach(function (r) { maksNo = Math.max(maksNo, QR.int(String(r.no_pesanan).replace(/\D/g, ''))); var m = String(r.id_pesanan).match(/-(\d+)$/); if (m) maksId = Math.max(maksId, +m[1]); });
    var pre = String(QR.set(ctx).prefix_no_pesanan || '').trim().slice(0, 3);
    var no = pre + ('00' + (maksNo + 1)).slice(-3), id = 'PSN-' + yymmdd + '-' + ('000' + (maksId + 1)).slice(-4);
    var t = QR.pesanan.ringkas(ctx, d.baris, 0), wk = QR.t.str(now, z);
    var row = { id_pesanan: id, tanggal: tgl, no_pesanan: no, id_meja: d.meja ? d.meja.id_meja : '', nama_meja: d.meja ? d.meja.nama : 'Tanpa meja',
      jenis: d.jenis === 'take_away' ? 'take_away' : 'dine_in', sumber: d.sumber, nama_pelanggan: QR.bersih(d.nama, 40), status: QR.ST.MENUNGGU,
      waktu_masuk: wk, waktu_bayar: '', waktu_proses: '', waktu_siap: '', waktu_selesai: '', subtotal: t.subtotal, diskon: 0, alasan_diskon: '',
      ppn: t.ppn, service: t.service, total: t.total, metode_bayar: '', uang_diterima: '', kembalian: '', no_referensi: '',
      id_kasir: d.kasir ? d.kasir.u : '', nama_kasir: d.kasir ? d.kasir.n : '', catatan_pesanan: QR.bersih(d.catatan, 200), revisi: 0, alasan_batal: '', jumlah_cetak: 0, kunci_idem: d.kunci || '' };
    ctx.db.insert('Pesanan', [row]);
    ctx.db.insert('DetailPesanan', d.baris.map(function (b, i) { return QR.pesanan.barisDetail(row, b, i + 1); }));
    return row;
  },
  barisDetail: function (row, b, n) {
    return { id_detail: row.id_pesanan + '-' + ('0' + n).slice(-2), id_pesanan: row.id_pesanan, tanggal: row.tanggal, id_produk: b.id_produk, nama_produk: b.nama_produk,
      id_kategori: b.id_kategori, harga_satuan: b.harga_satuan, hpp_satuan: b.hpp_satuan, addon: JSON.stringify(b.addon), harga_addon: b.harga_addon,
      qty: b.qty, catatan_item: b.catatan_item, subtotal: b.subtotal, sumber_item: b.sumber_item, status_item: 'aktif' };
  },
  ambil: function (ctx, id) {
    var r = ctx.db.get('Pesanan', id);
    if (!r) throw QR.galat('NOT_FOUND', 'Pesanan tidak ditemukan atau sudah diarsipkan.');
    return r;
  },
  detailDari: function (ctx, id) { return ctx.db.all('DetailPesanan').filter(function (d) { return d.id_pesanan === id && d.status_item !== 'dihapus'; }); },
  /* Gerakkan stok untuk semua baris aktif. arah -1 = jual, +1 = kembalikan. */
  geserStok: function (ctx, r, arah) {
    var ubahKatalog = false;
    QR.pesanan.detailDari(ctx, r.id_pesanan).forEach(function (d) {
      var p = ctx.db.get('Produk', d.id_produk);
      if (!p || !QR.ya(p.lacak_stok)) return;
      var stok = QR.int(p.stok) + arah * QR.int(d.qty), patch = { stok: stok };
      if (stok <= 0 && p.status === 'aktif') { patch.status = 'habis'; ubahKatalog = true; }
      if (stok > 0 && p.status === 'habis' && arah > 0) { patch.status = 'aktif'; ubahKatalog = true; }
      ctx.db.update('Produk', p.id_produk, patch);
      QR.stok.mutasi(ctx, p, arah < 0 ? 'penjualan' : 'void', arah * QR.int(d.qty), stok, r.id_pesanan, arah < 0 ? 'Pesanan #' + r.no_pesanan : 'Batal #' + r.no_pesanan);
    });
    if (ubahKatalog) QR.naikkanKatalog(ctx);
  },
  /* Tandai lunas + potong stok (di dalam kunci). Dipakai kasir (order.pay) dan bayar online (bayar.js). */
  lunasi: function (ctx, r, o) {
    ctx.db.update('Pesanan', r.id_pesanan, { status: QR.ST.LUNAS, waktu_bayar: QR.sekarangStr(ctx), waktu_selesai: '', alasan_batal: '', metode_bayar: o.metode, uang_diterima: o.uang, kembalian: o.uang - QR.int(r.total),
      no_referensi: o.ref, id_kasir: o.kasir.u, nama_kasir: o.kasir.n, jumlah_cetak: o.cetak });
    QR.pesanan.geserStok(ctx, r, -1);
  },
  /* Tandai pesanan menunggu bayar yang lewat batas waktu sebagai kedaluwarsa (dipanggil di dalam kunci). */
  kedaluwarsakan: function (ctx) {
    var n = 0, z = QR.zona(ctx);
    ctx.db.all('Pesanan').forEach(function (r) {
      if (r.status === QR.ST.MENUNGGU && QR.pesanan.status(ctx, r) === QR.ST.KEDALUWARSA) {
        ctx.db.update('Pesanan', r.id_pesanan, { status: QR.ST.KEDALUWARSA, waktu_selesai: QR.t.str(QR.pesanan.tenggat(ctx, r), z), alasan_batal: 'Belum dibayar dalam ' + QR.set(ctx).batas_bayar_menit + ' menit' });
        n++;
      }
    });
    return n;
  },
  aktif: function (ctx) {
    var det = QR.pesanan.petaDetail(ctx), online = {};
    QR.bayar.tunggu(ctx).forEach(function (b) { online[b.id_pesanan] = 1; });
    return ctx.db.all('Pesanan').filter(function (r) { return QR.ST_AKTIF[QR.pesanan.status(ctx, r)]; })
      .map(function (r) { var o = QR.pesanan.dto(ctx, r, det[r.id_pesanan]); if (online[o.id]) o.online = 1; return o; })
      .sort(function (a, b) { return a.t_masuk - b.t_masuk; });
  }
};

/* ------------------------------------------------------------------ pelanggan */
QR.aksi('order.create', { publik: true, tulis: true }, function (ctx, p) {
  var meja = QR.meja.dariToken(ctx, p.m);
  if (QR.outlet.status(ctx, ctx.outlet).kode === 'terkunci') throw QR.galat('TIDAK_TERSEDIA', 'Pemesanan lewat QR sedang tidak tersedia. Silakan pesan langsung di kasir.');
  if (!QR.menu.buka(ctx)) { var s0 = QR.set(ctx); throw QR.galat('TUTUP', 'Kami sedang tutup. Pemesanan dibuka pukul ' + s0.jam_buka.replace(':', '.') + '–' + s0.jam_tutup.replace(':', '.') + '.'); }
  var kunci = String(p.kunci || '').replace(/[^\w-]/g, '').slice(0, 40);
  if (kunci.length < 8) throw QR.galat('VALIDATION', 'Permintaan tidak lengkap. Muat ulang halaman.');
  return ctx.kunci(function () {
    var ada = ctx.db.all('Pesanan').filter(function (r) { return r.kunci_idem === kunci; })[0];
    if (ada) return { pesanan: QR.pesanan.dto(ctx, ada, QR.pesanan.detailDari(ctx, ada.id_pesanan), { publik: true }), ulang: true };   // kiriman ganda → kembalikan yang sama
    var s = QR.set(ctx), now = ctx.now(), z = QR.zona(ctx);
    var dariMeja = ctx.db.all('Pesanan').filter(function (r) { return r.id_meja === meja.id_meja && r.sumber === 'qr'; });
    var terbuka = dariMeja.filter(function (r) { return QR.pesanan.status(ctx, r) === QR.ST.MENUNGGU; }).length;
    if (terbuka >= s.maks_pesanan_terbuka_per_meja) throw QR.galat('BATAS_PESANAN', 'Masih ada ' + terbuka + ' pesanan dari meja ini yang belum dibayar. ' + (QR.bayar.aktif(s) ? 'Selesaikan pembayarannya dulu.' : 'Silakan bayar di kasir dulu.'));
    var terakhir = 0; dariMeja.forEach(function (r) { terakhir = Math.max(terakhir, QR.t.ms(r.waktu_masuk, z)); });
    var jeda = s.jeda_kirim_detik * 1000 - (now - terakhir);
    if (terakhir && jeda > 0) throw QR.galat('JEDA', 'Tunggu ' + Math.ceil(jeda / 1000) + ' detik sebelum mengirim pesanan lagi.');
    var baris = QR.pesanan.hitungBaris(ctx, p.items);
    var kurang = QR.pesanan.kurangStok(ctx, baris);
    if (kurang.length) throw QR.galat('STOK_TIDAK_CUKUP', QR.pesanan.pesanStok(kurang), { kurang: kurang });
    var row = QR.pesanan.simpan(ctx, { meja: meja, jenis: p.jenis, sumber: 'qr', nama: p.nama, catatan: p.catatan, baris: baris, kunci: kunci });
    return { pesanan: QR.pesanan.dto(ctx, row, QR.pesanan.detailDari(ctx, row.id_pesanan), { publik: true }) };
  });
});

QR.aksi('order.status', { publik: true }, function (ctx, p) {
  var meja = QR.meja.dariToken(ctx, p.m), ids = (p.ids || []).slice(0, 20).map(String), det = QR.pesanan.petaDetail(ctx);
  return { sekarang: ctx.now(), pesanan: ids.map(function (id) { return ctx.db.get('Pesanan', id); })
    .filter(function (r) { return r && r.id_meja === meja.id_meja; })
    .map(function (r) { return QR.pesanan.dto(ctx, r, det[r.id_pesanan], { publik: true }); }) };
});

/* ------------------------------------------------------------------ kasir & dapur: pembaruan tanpa refresh */
QR.aksi('ops.poll', { peran: ['owner', 'kasir', 'dapur'] }, function (ctx, p) {
  var versi = function () { return ctx.db.versi('Pesanan') + QR.bayar.versi(ctx); }, v = versi();
  if (p.v && p.v === v) return { v: v, sama: true, sekarang: ctx.now() };
  var perlu = ctx.db.all('Pesanan').some(function (r) { return r.status === QR.ST.MENUNGGU && QR.pesanan.status(ctx, r) === QR.ST.KEDALUWARSA; });
  if (perlu) { ctx.kunci(function () { QR.pesanan.kedaluwarsakan(ctx); }); v = versi(); }
  var hasil = { v: v, sekarang: ctx.now(), pesanan: QR.pesanan.aktif(ctx) };
  if (QR.bayar.pernah(ctx)) {
    hasil.online_tunggu = QR.bayar.tunggu(ctx).length;                                                      // > 0 → layar staf ikut memicu pengecekan (pay.sweep)
    hasil.refund = ctx.u.r === 'dapur' ? [] : QR.bayar.semua(ctx).filter(function (b) { return b.status === QR.bayar.ST.REFUND; }).map(function (b) { return QR.bayar.dto(ctx, b); });
  }
  if (ctx.db.versi('Produk') !== p.vp) { hasil.vp = ctx.db.versi('Produk'); hasil.stok = QR.menu.katalog(ctx, { staf: true }).produk.map(function (x) { return { id: x.id, status: x.status, stok: x.stok, lacak: x.lacak }; }); }
  return hasil;
});

QR.aksi('order.get', { peran: ['owner', 'kasir'] }, function (ctx, p) {
  var r = QR.pesanan.ambil(ctx, p.id);
  return QR.pesanan.dto(ctx, r, QR.pesanan.detailDari(ctx, r.id_pesanan));
});

QR.aksi('order.createManual', { peran: ['owner', 'kasir'], tulis: true }, function (ctx, p) {
  var kunci = String(p.kunci || '').replace(/[^\w-]/g, '').slice(0, 40);
  return ctx.kunci(function () {
    if (kunci) {                                    // ketukan/kiriman ganda dengan kunci sama → kembalikan pesanan yang sudah ada
      var ada = ctx.db.all('Pesanan').filter(function (r) { return r.kunci_idem === kunci; })[0];
      if (ada) return QR.pesanan.dto(ctx, ada, QR.pesanan.detailDari(ctx, ada.id_pesanan));
    }
    var meja = p.id_meja ? ctx.db.get('Meja', p.id_meja) : null;
    if (p.id_meja && !meja) throw QR.galat('VALIDATION', 'Meja tidak ditemukan.');
    var baris = QR.pesanan.hitungBaris(ctx, p.items);
    var row = QR.pesanan.simpan(ctx, { meja: meja, jenis: meja ? p.jenis : 'take_away', sumber: 'kasir', nama: p.nama, catatan: p.catatan, baris: baris, kasir: ctx.u, kunci: kunci });
    QR.catat(ctx, 'pesanan_manual', row.id_pesanan, null, { total: row.total });
    return QR.pesanan.dto(ctx, row, QR.pesanan.detailDari(ctx, row.id_pesanan));
  });
});

QR.aksi('order.update', { peran: ['owner', 'kasir'], tulis: true }, function (ctx, p) {
  QR.bayar.tutup(ctx, String(p.id || ''));
  return ctx.kunci(function () {
    var r = QR.pesanan.ambil(ctx, p.id);
    if (QR.pesanan.status(ctx, r) !== QR.ST.MENUNGGU) throw QR.galat('VALIDATION', 'Hanya pesanan yang menunggu bayar yang bisa diedit.');
    if (p.revisi !== undefined && QR.int(p.revisi) !== QR.int(r.revisi)) throw QR.galat('CONFLICT', 'Pesanan baru saja diubah di perangkat lain. Muat ulang lalu ulangi.');
    var lama = QR.pesanan.detailDari(ctx, r.id_pesanan), baris = QR.pesanan.hitungBaris(ctx, p.items, { izinkanHabis: true });
    var semua = ctx.db.all('DetailPesanan').filter(function (d) { return d.id_pesanan === r.id_pesanan; });
    var maksN = 0; semua.forEach(function (d) { var m = String(d.id_detail).match(/-(\d+)$/); if (m) maksN = Math.max(maksN, +m[1]); });
    var dipakai = {};
    baris.forEach(function (b) {
      var ada = b.id_detail && lama.filter(function (d) { return d.id_detail === b.id_detail; })[0];
      if (ada) {
        dipakai[ada.id_detail] = 1;
        ctx.db.update('DetailPesanan', ada.id_detail, { harga_satuan: b.harga_satuan, hpp_satuan: b.hpp_satuan, addon: JSON.stringify(b.addon), harga_addon: b.harga_addon,
          qty: b.qty, catatan_item: b.catatan_item, subtotal: b.subtotal });
      } else { maksN++; ctx.db.insert('DetailPesanan', [QR.pesanan.barisDetail(r, b, maksN)]); }
    });
    lama.forEach(function (d) { if (!dipakai[d.id_detail]) ctx.db.update('DetailPesanan', d.id_detail, { status_item: 'dihapus' }); });
    var t = QR.pesanan.ringkas(ctx, baris, 0);
    var patch = { subtotal: t.subtotal, ppn: t.ppn, service: t.service, total: t.total, revisi: QR.int(r.revisi) + 1 };
    if (p.jenis) patch.jenis = p.jenis === 'take_away' ? 'take_away' : 'dine_in';
    if (p.catatan !== undefined) patch.catatan_pesanan = QR.bersih(p.catatan, 200);
    if (p.nama !== undefined) patch.nama_pelanggan = QR.bersih(p.nama, 40);
    QR.catat(ctx, 'edit_pesanan', r.id_pesanan, { total: r.total, item: lama.length, revisi: r.revisi }, { total: t.total, item: baris.length, revisi: patch.revisi });
    ctx.db.update('Pesanan', r.id_pesanan, patch);
    return QR.pesanan.dto(ctx, ctx.db.get('Pesanan', r.id_pesanan), QR.pesanan.detailDari(ctx, r.id_pesanan));
  });
});

QR.aksi('order.cancel', { peran: ['owner', 'kasir'], tulis: true }, function (ctx, p) {
  var alasan = QR.cek.teks(p.alasan, 'Alasan', 3, 200, 'alasan');
  QR.bayar.tutup(ctx, String(p.id || ''));
  return ctx.kunci(function () {
    var r = QR.pesanan.ambil(ctx, p.id);
    if (r.status !== QR.ST.MENUNGGU) throw QR.galat('VALIDATION', 'Pesanan ini tidak lagi menunggu bayar.');
    ctx.db.update('Pesanan', r.id_pesanan, { status: QR.ST.BATAL, alasan_batal: alasan, waktu_selesai: QR.sekarangStr(ctx), id_kasir: ctx.u.u, nama_kasir: ctx.u.n });
    QR.catat(ctx, 'batal', r.id_pesanan, { status: r.status }, { alasan: alasan });
    return { ok: true };
  });
});

QR.aksi('order.pay', { peran: ['owner', 'kasir'], tulis: true }, function (ctx, p) {
  var metode = ['tunai', 'qris', 'edc', 'transfer'].indexOf(p.metode) >= 0 ? p.metode : '';
  if (!metode) throw QR.galat('VALIDATION', 'Pilih metode pembayaran.');
  QR.bayar.tutup(ctx, String(p.id || ''));
  return ctx.kunci(function () {
    var r = QR.pesanan.ambil(ctx, p.id), st = QR.pesanan.status(ctx, r);
    if (st === QR.ST.KEDALUWARSA) throw QR.galat('KEDALUWARSA', 'Pesanan sudah kedaluwarsa karena belum dibayar dalam ' + QR.set(ctx).batas_bayar_menit + ' menit. Buat pesanan baru.');
    if (st !== QR.ST.MENUNGGU) throw QR.galat('VALIDATION', 'Pesanan ini sudah ' + QR.ST_LABEL[st].toLowerCase() + '.');
    var total = QR.int(r.total), uang = metode === 'tunai' ? QR.int(p.uang_diterima) : total;
    if (metode === 'tunai' && uang < total) throw QR.galat('VALIDATION', 'Uang diterima kurang dari total.', { uang_diterima: 'Kurang dari total.' });
    var detail = QR.pesanan.detailDari(ctx, r.id_pesanan);
    var kurang = QR.pesanan.kurangStok(ctx, detail.map(function (d) { return { id_produk: d.id_produk, qty: d.qty }; }));
    if (kurang.length) throw QR.galat('STOK_TIDAK_CUKUP', QR.pesanan.pesanStok(kurang) + ' Edit pesanan terlebih dahulu.', { kurang: kurang });
    QR.pesanan.lunasi(ctx, r, { metode: metode, uang: uang, ref: QR.bersih(p.no_referensi, 60), kasir: ctx.u, cetak: p.cetak === false ? 0 : 1 });
    return QR.pesanan.dto(ctx, ctx.db.get('Pesanan', r.id_pesanan), detail);
  });
});

QR.aksi('order.reprint', { peran: ['owner', 'kasir'], tulis: true }, function (ctx, p) {
  return ctx.kunci(function () {
    var r = ctx.db.get('Pesanan', p.id);
    if (r) ctx.db.update('Pesanan', r.id_pesanan, { jumlah_cetak: QR.int(r.jumlah_cetak) + 1 });
    QR.catat(ctx, 'cetak_ulang', p.id, null, null);
    return { ok: true };
  });
});

QR.aksi('order.void', { peran: ['owner', 'kasir'], tulis: true }, function (ctx, p) {
  var alasan = QR.cek.teks(p.alasan, 'Alasan', 3, 200, 'alasan');
  if (ctx.u.r === 'kasir') QR.cekPinOwner(ctx, p.pin);
  return ctx.kunci(function () {
    var r = ctx.db.get('Pesanan', p.id);
    if (!r) throw QR.galat('NOT_FOUND', 'Pesanan lama yang sudah diarsipkan tidak bisa dibatalkan dari aplikasi.');
    if (!QR.ST_TRANSAKSI[r.status]) throw QR.galat('VALIDATION', 'Hanya pesanan yang sudah lunas yang bisa dibatalkan di sini.');
    ctx.db.update('Pesanan', r.id_pesanan, { status: QR.ST.BATAL, alasan_batal: alasan + ' (setelah lunas, oleh ' + ctx.u.n + ')', waktu_selesai: QR.sekarangStr(ctx) });
    QR.pesanan.geserStok(ctx, r, +1);
    var bo = r.metode_bayar === 'online' && QR.bayar.pernah(ctx) ? ctx.db.get('BayarOnline', r.no_referensi) : null;
    if (bo) ctx.db.update('BayarOnline', bo.id_bayar, { status: QR.bayar.ST.REFUND, selesai_pada: QR.sekarangStr(ctx), keterangan: QR.bersih('Dibatalkan setelah lunas: ' + alasan, 200) });   // uangnya ada di gateway, jadi harus dikembalikan dari sana
    QR.catat(ctx, 'void', r.id_pesanan, { status: r.status, total: r.total }, { alasan: alasan });
    return { ok: true };
  });
});

QR.aksi('order.deliver', { peran: ['owner', 'kasir'], tulis: true }, function (ctx, p) {
  return ctx.kunci(function () {
    var r = QR.pesanan.ambil(ctx, p.id);
    if (r.status !== QR.ST.SIAP) throw QR.galat('VALIDATION', 'Pesanan belum siap atau sudah diantar.');
    ctx.db.update('Pesanan', r.id_pesanan, { status: QR.ST.ANTAR, waktu_selesai: QR.sekarangStr(ctx) });
    return { ok: true };
  });
});

QR.aksi('kitchen.setStatus', { peran: ['owner', 'dapur'], tulis: true }, function (ctx, p) {
  return ctx.kunci(function () {
    var r = QR.pesanan.ambil(ctx, p.id), ke = p.status;
    if (ke === QR.ST.PROSES && r.status === QR.ST.LUNAS) ctx.db.update('Pesanan', r.id_pesanan, { status: ke, waktu_proses: QR.sekarangStr(ctx) });
    else if (ke === QR.ST.SIAP && (r.status === QR.ST.PROSES || r.status === QR.ST.LUNAS)) ctx.db.update('Pesanan', r.id_pesanan, { status: ke, waktu_siap: QR.sekarangStr(ctx), waktu_proses: r.waktu_proses || QR.sekarangStr(ctx) });
    else throw QR.galat('CONFLICT', 'Status pesanan sudah berubah. Layar diperbarui.');
    return { ok: true };
  });
});

/* ------------------------------------------------------------------ riwayat transaksi (operasional + arsip) */
QR.pesanan.rentang = function (ctx, dari, sampai) {
  var op = ctx.db.all('Pesanan').filter(function (r) { return r.tanggal >= dari && r.tanggal <= sampai; });
  var opDet = ctx.db.all('DetailPesanan').filter(function (d) { return d.tanggal >= dari && d.tanggal <= sampai; });
  var ar = ctx.db.rentang('ArsipPesanan', dari, sampai), arDet = ctx.db.rentang('ArsipDetail', dari, sampai);
  var ada = {}; op.forEach(function (r) { ada[r.id_pesanan] = 1; });
  return { pesanan: op.concat(ar.filter(function (r) { return !ada[r.id_pesanan]; })), detail: opDet.concat(arDet.filter(function (d) { return !ada[d.id_pesanan]; })) };
};

QR.aksi('orders.history', { peran: ['owner', 'kasir'], cache: true }, function (ctx, p) {
  var hari = QR.hariIni(ctx), dari = String(p.dari || hari).slice(0, 10), sampai = String(p.sampai || hari).slice(0, 10);
  if (ctx.u.r === 'kasir') { dari = hari; sampai = hari; }
  if (sampai < dari) { var x = dari; dari = sampai; sampai = x; }
  if (QR.t.selisihHari(dari, sampai) > 31) throw QR.galat('VALIDATION', 'Rentang riwayat maksimal 31 hari.');
  var d = QR.pesanan.rentang(ctx, dari, sampai), det = QR.pesanan.petaDetail(ctx, d.detail), q = QR.normal(p.q || '');
  return d.pesanan.map(function (r) { return QR.pesanan.dto(ctx, r, det[r.id_pesanan]); })
    .filter(function (o) {
      if (p.metode && o.metode !== p.metode) return false;
      if (p.status && o.status !== p.status) return false;
      if (q && QR.normal('#' + o.no + ' ' + o.no + ' ' + o.meja + ' ' + o.nama).indexOf(q) < 0) return false;
      return true;
    }).sort(function (a, b) { return b.t_masuk - a.t_masuk; });
});

/* ------------------------------------------------------------------ struk WhatsApp: mode "kasir" (wa.me di perangkat kasir, gratis)
 * atau "fonnte" (dikirim server lewat token Fonnte milik outlet). Token disimpan di Script Properties FONNTE_TOKEN_<outlet>,
 * tidak pernah dikirim balik ke browser (hanya versi tersamar). Struk dikirim langsung (bukan antrean) agar kasir langsung tahu hasilnya. */
QR.wa = {
  kunciToken: function (ctx) { return 'FONNTE_TOKEN_' + ctx.outlet.id_outlet; },
  token: function (ctx) { return QR.env.prop(QR.wa.kunciToken(ctx)) || ''; },
  mode: function (ctx) { return QR.set(ctx).struk_wa_mode === 'fonnte' ? 'fonnte' : 'kasir'; },
  /* 08xx / 8xx / 62xx / +62xx → 62xx; +kode negara lain dibiarkan. '' bila tidak valid. */
  nomor: function (s) {
    var raw = String(s || '').trim(), d = raw.replace(/\D/g, '');
    if (/^\+/.test(raw) && d.indexOf('62') !== 0) return /^\d{8,15}$/.test(d) ? d : '';
    if (d.indexOf('0') === 0) d = '62' + d.slice(1); else if (d.indexOf('8') === 0) d = '62' + d;
    return /^628\d{7,11}$/.test(d) ? d : '';
  },
  kirim: function (ctx, nomor, pesan) {
    var token = QR.wa.token(ctx);
    if (!token) throw QR.galat('VALIDATION', 'Token Fonnte belum diisi. Owner dapat mengisinya di Pengaturan → Struk WhatsApp.');
    if (!QR.env.wa) throw QR.galat('TIDAK_TERSEDIA', 'Pengiriman WhatsApp tidak tersedia di lingkungan ini.');
    var r = QR.env.wa.kirim({ token: token, target: nomor, pesan: pesan });
    if (!r || !r.ok) throw QR.galat('WA_GAGAL', 'Fonnte belum bisa mengirim: ' + ((r && r.alasan) || 'tanpa keterangan') + '.');
    return r;
  },
  config: function (ctx) { var t = QR.wa.token(ctx); return { mode: QR.wa.mode(ctx), token: { ada: !!t, samar: QR.samarkan(t) } }; }
};
QR.aksi('wa.config', { peran: ['owner'] }, function (ctx) { return QR.wa.config(ctx); });
QR.aksi('wa.saveConfig', { peran: ['owner'], tulis: true }, function (ctx, p) {
  var mode = p.mode === 'fonnte' ? 'fonnte' : 'kasir', token = String(p.token || '').trim(), kunci = QR.wa.kunciToken(ctx);
  if (token && !/^\S{8,200}$/.test(token)) throw QR.galat('VALIDATION', 'Token Fonnte tidak valid.', { token: 'Salin token dari menu Device di dashboard Fonnte, tanpa spasi.' });
  if (mode === 'fonnte' && !token && (p.hapus_token || !QR.wa.token(ctx))) throw QR.galat('VALIDATION', 'Isi token Fonnte dulu untuk memakai mode Fonnte.', { token: 'Wajib untuk mode Fonnte.' });
  if (token) QR.env.setProp(kunci, token); else if (p.hapus_token) QR.env.delProp(kunci);
  ctx.kunci(function () {
    QR.simpanSet(ctx, { struk_wa_mode: mode });
    QR.catat(ctx, 'ubah_pengaturan', 'struk_wa', null, { mode: mode, token: token ? QR.samarkan(token) : p.hapus_token ? 'dihapus' : 'tetap' });
  });
  return QR.wa.config(ctx);
});
QR.aksi('wa.test', { peran: ['owner'] }, function (ctx, p) {
  var nomor = QR.wa.nomor(p.nomor);
  if (!nomor) throw QR.galat('VALIDATION', 'Nomor WhatsApp tidak valid.', { nomor: 'Contoh: 0812 3456 7890.' });
  var k = 'watest_' + ctx.outlet.id_outlet, n = QR.n(QR.env.cache.get(k));
  if (n >= 5) throw QR.galat('BATAS', 'Uji kirim dibatasi 5 kali per 10 menit. Coba lagi sebentar lagi.');
  QR.env.cache.put(k, String(n + 1), 600);
  QR.wa.kirim(ctx, nomor, 'Tes struk WhatsApp dari *' + (QR.set(ctx).nama_usaha || ctx.outlet.nama) + '* (QRder). Bila pesan ini masuk, mode Fonnte siap dipakai kasir.');
  return { ok: true, nomor: nomor };
});
/* Teks struk dirender di perangkat kasir dengan templat yang sama dengan struk cetak; server memeriksa pesanan,
 * nomor, panjang teks, dan membatasi 3 kiriman per pesanan per 10 menit agar token outlet tidak disalahgunakan. */
QR.aksi('receipt.sendWA', { peran: ['owner', 'kasir'] }, function (ctx, p) {
  if (QR.wa.mode(ctx) !== 'fonnte') throw QR.galat('VALIDATION', 'Outlet ini memakai mode WhatsApp kasir, bukan Fonnte.');
  var nomor = QR.wa.nomor(p.nomor), teks = String(p.teks || '');
  if (!nomor) throw QR.galat('VALIDATION', 'Nomor WhatsApp pelanggan tidak valid.', { nomor: 'Contoh: 0812 3456 7890.' });
  var r = ctx.db.get('Pesanan', p.id);
  if (!r) throw QR.galat('NOT_FOUND', 'Pesanan tidak ditemukan.');
  if (!QR.ST_TRANSAKSI[r.status]) throw QR.galat('VALIDATION', 'Struk WhatsApp hanya untuk pesanan yang sudah lunas.');
  if (!teks || teks.length > 4000 || teks.indexOf('#' + r.no_pesanan) < 0) throw QR.galat('VALIDATION', 'Isi struk tidak valid.');
  var k = 'wastruk_' + ctx.outlet.id_outlet + '_' + r.id_pesanan, n = QR.n(QR.env.cache.get(k));
  if (n >= 3) throw QR.galat('BATAS', 'Struk #' + r.no_pesanan + ' sudah dikirim 3 kali. Coba lagi 10 menit lagi.');
  QR.env.cache.put(k, String(n + 1), 600);
  QR.wa.kirim(ctx, nomor, teks);
  return { ok: true, nomor: nomor, no: r.no_pesanan };
});
