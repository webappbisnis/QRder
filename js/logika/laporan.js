/* QRder — Stok, rekap harian, dashboard owner, laporan unduhan, dan tugas harian (rekap + arsip pesanan). */
var QR = QR || {};

/* ------------------------------------------------------------------ stok */
QR.stok = {
  mutasi: function (ctx, p, jenis, qty, stokAkhir, ref, ket) {
    ctx.db.append('MutasiStok', [{ waktu: QR.sekarangStr(ctx), tanggal: QR.hariIni(ctx), id_produk: p.id_produk, nama_produk: p.nama, jenis: jenis, qty: qty,
      stok_akhir: stokAkhir, referensi: ref || '', oleh: ctx.u ? ctx.u.n : 'Sistem', keterangan: QR.bersih(ket, 200) }]);
  }
};
QR.aksi('stock.in', { peran: ['owner'], tulis: true }, function (ctx, p) {
  var qty = QR.cek.angka(p.qty, 'Jumlah', 1, 100000, 'qty');
  return ctx.kunci(function () {
    var x = ctx.db.get('Produk', p.id_produk); if (!x) throw QR.galat('VALIDATION', 'Pilih produk.', { id_produk: 'Wajib dipilih.' });
    if (!QR.ya(x.lacak_stok)) throw QR.galat('VALIDATION', x.nama + ' tidak dilacak stoknya. Aktifkan "Lacak Stok" di form produk.');
    var stok = QR.int(x.stok) + qty, patch = { stok: stok };
    if (x.status === 'habis') { patch.status = 'aktif'; QR.naikkanKatalog(ctx); }
    ctx.db.update('Produk', x.id_produk, patch);
    QR.stok.mutasi(ctx, x, 'masuk', qty, stok, '', p.catatan || 'Stok masuk');
    QR.catat(ctx, 'ubah_stok', x.id_produk, { stok: x.stok }, { stok: stok });
    return { id: x.id_produk, stok: stok };
  });
});
QR.aksi('stock.adjust', { peran: ['owner'], tulis: true }, function (ctx, p) {
  var items = (p.items || []).filter(function (i) { return i && i.id_produk && i.fisik !== '' && i.fisik !== null && i.fisik !== undefined; });
  if (!items.length) throw QR.galat('VALIDATION', 'Isi minimal satu stok fisik.');
  return ctx.kunci(function () {
    var n = 0, katalog = false;
    items.forEach(function (i) {
      var x = ctx.db.get('Produk', i.id_produk); if (!x || !QR.ya(x.lacak_stok)) return;
      var fisik = QR.cek.angka(i.fisik, 'Stok fisik ' + x.nama, 0, 1000000), selisih = fisik - QR.int(x.stok);
      if (!selisih) return;
      var patch = { stok: fisik };
      if (fisik <= 0 && x.status === 'aktif') { patch.status = 'habis'; katalog = true; }
      if (fisik > 0 && x.status === 'habis') { patch.status = 'aktif'; katalog = true; }
      ctx.db.update('Produk', x.id_produk, patch);
      QR.stok.mutasi(ctx, x, 'penyesuaian', selisih, fisik, '', i.catatan || 'Stok opname');
      n++;
    });
    if (katalog) QR.naikkanKatalog(ctx);
    if (n) QR.catat(ctx, 'ubah_stok', 'opname', null, { produk: n });
    return { diubah: n };
  });
});
/* Stok Masuk (tabel): per menu bisa sekaligus mengatur "stok saat ini" (konfigurasi awal / koreksi) dan menambah stok masuk.
 * Setiap perubahan tercatat di MutasiStok: "penyesuaian" untuk stok saat ini, "masuk" untuk barang datang. */
QR.aksi('stock.receive', { peran: ['owner'], tulis: true }, function (ctx, p) {
  var items = (p.items || []).filter(function (i) { return i && i.id_produk; }), catatan = QR.bersih(p.catatan, 200);
  var kosong = function (v) { return v === '' || v === null || v === undefined; };
  if (!items.length) throw QR.galat('VALIDATION', 'Isi stok saat ini atau jumlah masuk minimal pada satu menu.');
  return ctx.kunci(function () {
    var n = 0, katalog = false;
    items.forEach(function (i) {
      var x = ctx.db.get('Produk', i.id_produk); if (!x || !QR.ya(x.lacak_stok)) return;
      var stok = QR.int(x.stok), akhir = stok;
      var awal = kosong(i.awal) ? null : QR.cek.angka(i.awal, 'Stok saat ini ' + x.nama, 0, 1000000);
      var masuk = kosong(i.masuk) ? 0 : QR.cek.angka(i.masuk, 'Stok masuk ' + x.nama, 0, 100000);
      if (awal !== null && awal !== stok) { akhir = awal; QR.stok.mutasi(ctx, x, 'penyesuaian', awal - stok, akhir, '', catatan || 'Atur stok saat ini'); }
      if (masuk > 0) { akhir += masuk; QR.stok.mutasi(ctx, x, 'masuk', masuk, akhir, '', catatan || 'Stok masuk'); }
      if (akhir === stok) return;
      var patch = { stok: akhir };
      if (akhir <= 0 && x.status === 'aktif') { patch.status = 'habis'; katalog = true; }
      if (akhir > 0 && x.status === 'habis') { patch.status = 'aktif'; katalog = true; }
      ctx.db.update('Produk', x.id_produk, patch); n++;
    });
    if (!n) throw QR.galat('VALIDATION', 'Tidak ada perubahan stok.');
    if (katalog) QR.naikkanKatalog(ctx);
    QR.catat(ctx, 'ubah_stok', 'stok_masuk', null, { produk: n });
    return { diubah: n };
  });
});
QR.aksi('stock.history', { peran: ['owner'], cache: true }, function (ctx, p) {
  var hari = QR.hariIni(ctx), dari = String(p.dari || QR.t.tambahHari(hari, -30)).slice(0, 10), sampai = String(p.sampai || hari).slice(0, 10);
  return ctx.db.rentang('MutasiStok', dari, sampai).filter(function (m) { return !p.id_produk || m.id_produk === p.id_produk; })
    .map(function (m) { return { waktu: m.waktu, id_produk: m.id_produk, nama: m.nama_produk, jenis: m.jenis, qty: QR.int(m.qty), stok_akhir: QR.int(m.stok_akhir), ref: m.referensi, oleh: m.oleh, ket: m.keterangan }; })
    .reverse();
});

/* ------------------------------------------------------------------ rekap (murni) */
QR.rekap = {
  kosong: function (tgl) { return { tanggal: tgl, jumlah_transaksi: 0, omzet_bersih: 0, total_hpp: 0, laba_kotor: 0, ppn: 0, service: 0, per_produk: {}, per_kategori: {}, per_jam: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], per_metode: {}, jumlah_batal: 0, jumlah_kedaluwarsa: 0, ai_permintaan: 0, ai_item_terjual: 0 }; },
  /* Kelompokkan pesanan + detail per tanggal → objek rekap per tanggal. */
  hitung: function (ctx, pesanan, detail, kategori) {
    var per = {}, det = {}, namaKat = {};
    (kategori || ctx.db.all('Kategori')).forEach(function (k) { namaKat[k.id_kategori] = k.nama; });
    detail.forEach(function (d) { if (d.status_item !== 'dihapus') (det[d.id_pesanan] = det[d.id_pesanan] || []).push(d); });
    pesanan.forEach(function (r) {
      var tgl = r.tanggal, x = per[tgl] = per[tgl] || QR.rekap.kosong(tgl), st = QR.pesanan.status(ctx, r);
      if (st === QR.ST.BATAL) { x.jumlah_batal++; return; }
      if (st === QR.ST.KEDALUWARSA) { x.jumlah_kedaluwarsa++; return; }
      if (!QR.ST_TRANSAKSI[st]) return;
      var omzet = QR.int(r.subtotal) - QR.int(r.diskon);
      x.jumlah_transaksi++; x.omzet_bersih += omzet; x.ppn += QR.int(r.ppn); x.service += QR.int(r.service);
      var jam = +String(r.waktu_masuk).slice(11, 13); if (jam >= 0 && jam < 24) x.per_jam[jam]++;
      var mt = r.metode_bayar || 'lain', pm = x.per_metode[mt] = x.per_metode[mt] || { q: 0, o: 0 }; pm.q++; pm.o += QR.int(r.total);
      (det[r.id_pesanan] || []).forEach(function (d) {
        var q = QR.int(d.qty), o = QR.int(d.subtotal), h = QR.int(d.hpp_satuan) * q;
        x.total_hpp += h;
        var pp = x.per_produk[d.id_produk] = x.per_produk[d.id_produk] || { n: d.nama_produk, k: d.id_kategori, q: 0, o: 0, h: 0 }; pp.q += q; pp.o += o; pp.h += h;
        var pk = x.per_kategori[d.id_kategori] = x.per_kategori[d.id_kategori] || { n: namaKat[d.id_kategori] || d.id_kategori, q: 0, o: 0 }; pk.q += q; pk.o += o;
        if (d.sumber_item === 'ai') x.ai_item_terjual += q;
      });
    });
    Object.keys(per).forEach(function (t) { per[t].laba_kotor = per[t].omzet_bersih - per[t].total_hpp; });
    return per;
  },
  dariBaris: function (r) {
    var x = QR.rekap.kosong(r.tanggal);
    ['jumlah_transaksi', 'omzet_bersih', 'total_hpp', 'laba_kotor', 'ppn', 'service', 'jumlah_batal', 'jumlah_kedaluwarsa', 'ai_permintaan', 'ai_item_terjual'].forEach(function (k) { x[k] = QR.int(r[k]); });
    x.per_produk = QR.json(r.per_produk, {}); x.per_kategori = QR.json(r.per_kategori, {}); x.per_metode = QR.json(r.per_metode, {});
    var j = QR.json(r.per_jam, null); if (Array.isArray(j) && j.length === 24) x.per_jam = j.map(QR.int);
    return x;
  },
  keBaris: function (x, waktu) {
    return { tanggal: x.tanggal, jumlah_transaksi: x.jumlah_transaksi, omzet_bersih: x.omzet_bersih, total_hpp: x.total_hpp, laba_kotor: x.laba_kotor, ppn: x.ppn, service: x.service,
      per_produk: JSON.stringify(x.per_produk), per_kategori: JSON.stringify(x.per_kategori), per_jam: JSON.stringify(x.per_jam), per_metode: JSON.stringify(x.per_metode),
      jumlah_batal: x.jumlah_batal, jumlah_kedaluwarsa: x.jumlah_kedaluwarsa, ai_permintaan: x.ai_permintaan, ai_item_terjual: x.ai_item_terjual, dihitung_pada: waktu };
  },
  /* Rekap per hari untuk rentang: hari lalu dari tab RekapHarian, hari ini dihitung langsung dari Pesanan. */
  rentang: function (ctx, dari, sampai) {
    var hari = QR.hariIni(ctx), m = {};
    ctx.db.all('RekapHarian').forEach(function (r) { if (r.tanggal >= dari && r.tanggal <= sampai && r.tanggal < hari) m[r.tanggal] = QR.rekap.dariBaris(r); });
    var belum = [];
    for (var t = dari; t <= sampai && t < hari; t = QR.t.tambahHari(t, 1)) if (!m[t]) belum.push(t);
    if (sampai >= hari || belum.length) {
      var a = belum.length ? belum[0] : hari, b = sampai >= hari ? hari : belum[belum.length - 1];
      var d = QR.pesanan.rentang(ctx, a, b), live = QR.rekap.hitung(ctx, d.pesanan, d.detail);
      Object.keys(live).forEach(function (t) { if (!m[t] && t >= dari && t <= sampai) m[t] = live[t]; });
      if (sampai >= hari) {
        var ai = ctx.db.rentang('LogAI', hari, hari).length;
        m[hari] = m[hari] || QR.rekap.kosong(hari); m[hari].ai_permintaan = ai;
      }
    }
    var hasil = [];
    for (var u = dari; u <= sampai; u = QR.t.tambahHari(u, 1)) { hasil.push(m[u] || QR.rekap.kosong(u)); if (hasil.length > 800) break; }
    return hasil;
  },
  jumlahkan: function (rows) {
    var t = QR.rekap.kosong('');
    rows.forEach(function (x) {
      ['jumlah_transaksi', 'omzet_bersih', 'total_hpp', 'laba_kotor', 'ppn', 'service', 'jumlah_batal', 'jumlah_kedaluwarsa', 'ai_permintaan', 'ai_item_terjual'].forEach(function (k) { t[k] += x[k]; });
      Object.keys(x.per_produk).forEach(function (id) { var a = x.per_produk[id], b = t.per_produk[id] = t.per_produk[id] || { n: a.n, k: a.k, q: 0, o: 0, h: 0 }; b.q += a.q; b.o += a.o; b.h += a.h || 0; });
      Object.keys(x.per_kategori).forEach(function (id) { var a = x.per_kategori[id], b = t.per_kategori[id] = t.per_kategori[id] || { n: a.n, q: 0, o: 0 }; b.q += a.q; b.o += a.o; });
      Object.keys(x.per_metode).forEach(function (id) { var a = x.per_metode[id], b = t.per_metode[id] = t.per_metode[id] || { q: 0, o: 0 }; b.q += a.q; b.o += a.o; });
      for (var j = 0; j < 24; j++) t.per_jam[j] += x.per_jam[j] || 0;
    });
    return t;
  }
};

QR.periode = function (ctx, p) {
  var h = QR.hariIni(ctx), kode = p.periode || '7', dari, sampai = h;
  if (kode === 'hari') dari = h;
  else if (kode === 'kemarin') { dari = sampai = QR.t.tambahHari(h, -1); }
  else if (kode === '30') dari = QR.t.tambahHari(h, -29);
  else if (kode === 'bulan') dari = h.slice(0, 8) + '01';
  else if (kode === 'bulanlalu') { var awal = QR.t.tambahBulan(h.slice(0, 8) + '01', -1); dari = awal; sampai = QR.t.tambahHari(h.slice(0, 8) + '01', -1); }
  else if (kode === 'kustom') { dari = String(p.dari || h).slice(0, 10); sampai = String(p.sampai || h).slice(0, 10); if (sampai < dari) { var x = dari; dari = sampai; sampai = x; } }
  else dari = QR.t.tambahHari(h, -6);
  if (sampai > h) sampai = h;
  if (QR.t.selisihHari(dari, sampai) > 731) dari = QR.t.tambahHari(sampai, -731);
  var n = QR.t.selisihHari(dari, sampai) + 1;
  return { kode: kode, dari: dari, sampai: sampai, hari: n, lalu_dari: QR.t.tambahHari(dari, -n), lalu_sampai: QR.t.tambahHari(dari, -1) };
};

QR.aksi('dash.data', { peran: ['owner'], cache: true }, function (ctx, p) {
  var per = QR.periode(ctx, p), rows = QR.rekap.rentang(ctx, per.dari, per.sampai), lalu = QR.rekap.rentang(ctx, per.lalu_dari, per.lalu_sampai);
  var t = QR.rekap.jumlahkan(rows), l = QR.rekap.jumlahkan(lalu);
  var pct = function (a, b) { return b ? Math.round((a - b) / b * 1000) / 10 : (a ? 100 : 0); };
  var rata = t.jumlah_transaksi ? Math.round(t.omzet_bersih / t.jumlah_transaksi) : 0, rataL = l.jumlah_transaksi ? Math.round(l.omzet_bersih / l.jumlah_transaksi) : 0;
  var tren;
  if (rows.length <= 62) tren = rows.map(function (x, i) { return { label: x.tanggal, omzet: x.omzet_bersih, transaksi: x.jumlah_transaksi, lalu: lalu[i] ? lalu[i].omzet_bersih : 0 }; });
  else {
    var bln = {}; rows.forEach(function (x) { var k = x.tanggal.slice(0, 7); bln[k] = bln[k] || { label: k, omzet: 0, transaksi: 0, lalu: 0 }; bln[k].omzet += x.omzet_bersih; bln[k].transaksi += x.jumlah_transaksi; });
    tren = Object.keys(bln).sort().map(function (k) { return bln[k]; });
  }
  var produk = ctx.db.all('Produk').filter(function (x) { return x.status !== 'nonaktif'; });
  var foto = {}; produk.forEach(function (x) { foto[x.id_produk] = QR.urlFoto(x.foto_file_id, 120); });
  var semua = produk.map(function (x) { var a = t.per_produk[x.id_produk] || { q: 0, o: 0 }; return { id: x.id_produk, nama: x.nama, kat: x.id_kategori, qty: a.q, omzet: a.o, foto: foto[x.id_produk] }; });
  var namaKat = {}; ctx.db.all('Kategori').forEach(function (k) { namaKat[k.id_kategori] = k.nama; });
  var heat = [0, 1, 2, 3, 4, 5, 6].map(function () { return [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; });
  rows.forEach(function (x) { var d = QR.t.dow(x.tanggal); for (var j = 0; j < 24; j++) heat[d][j] += x.per_jam[j] || 0; });
  return {
    periode: per,
    kartu: { omzet: t.omzet_bersih, transaksi: t.jumlah_transaksi, rata: rata, laba: t.laba_kotor, margin: t.omzet_bersih ? Math.round(t.laba_kotor / t.omzet_bersih * 100) : 0,
      banding: { omzet: pct(t.omzet_bersih, l.omzet_bersih), transaksi: pct(t.jumlah_transaksi, l.jumlah_transaksi), rata: pct(rata, rataL), laba: pct(t.laba_kotor, l.laba_kotor) },
      batal: t.jumlah_batal, kedaluwarsa: t.jumlah_kedaluwarsa, ppn: t.ppn, service: t.service },
    tren: tren,
    kategori: Object.keys(t.per_kategori).map(function (k) { return { id: k, nama: namaKat[k] || t.per_kategori[k].n, omzet: t.per_kategori[k].o, qty: t.per_kategori[k].q }; }).sort(function (a, b) { return b.omzet - a.omzet; }),
    terlaris: semua.filter(function (x) { return x.qty > 0; }).sort(function (a, b) { return b.qty - a.qty || b.omzet - a.omzet; }).slice(0, 10),
    kurang: semua.slice().sort(function (a, b) { return a.qty - b.qty || a.omzet - b.omzet; }).slice(0, 10).map(function (x) { x.kategori = namaKat[x.kat] || ''; return x; }),
    heatmap: heat,
    metode: Object.keys(t.per_metode).map(function (k) { return { metode: k, qty: t.per_metode[k].q, omzet: t.per_metode[k].o }; }).sort(function (a, b) { return b.qty - a.qty; }),
    stok_menipis: produk.filter(function (x) { return QR.ya(x.lacak_stok) && QR.int(x.stok) <= QR.int(x.stok_minimum); })
      .map(function (x) { return { id: x.id_produk, nama: x.nama, stok: QR.int(x.stok), min: QR.int(x.stok_minimum), status: x.status }; }).sort(function (a, b) { return a.stok - b.stok; }),
    ai: { permintaan: t.ai_permintaan, item: t.ai_item_terjual, konversi: t.ai_permintaan ? Math.round(t.ai_item_terjual / t.ai_permintaan * 100) : 0 },
    peringatan_ai: QR.ai.peringatanKuota(ctx)
  };
});

/* ------------------------------------------------------------------ laporan unduhan (Excel dibuat di browser) */
QR.aksi('report.data', { peran: ['owner'], cache: true }, function (ctx, p) {
  var per = QR.periode(ctx, p), jenis = p.jenis || 'ringkasan', f = p.filter || {};
  var pakaiPesanan = jenis === 'detail' || ((jenis === 'produk' || jenis === 'kategori' || jenis === 'ringkasan') && (f.kasir || f.metode || f.status));
  if ((pakaiPesanan || jenis === 'mutasi' || jenis === 'ai') && per.hari > 31) throw QR.galat('VALIDATION', 'Laporan ini maksimal 31 hari per unduhan. Persempit periodenya.');
  var namaKat = {}; ctx.db.all('Kategori').forEach(function (k) { namaKat[k.id_kategori] = k.nama; });
  var out = { periode: per, jenis: jenis, baris: [] };
  if (jenis === 'mutasi') {
    out.baris = ctx.db.rentang('MutasiStok', per.dari, per.sampai).map(function (m) { return { waktu: m.waktu, produk: m.nama_produk, jenis: m.jenis, qty: QR.int(m.qty), stok_akhir: QR.int(m.stok_akhir), referensi: m.referensi, oleh: m.oleh, keterangan: m.keterangan }; });
    return out;
  }
  if (jenis === 'ai') {
    out.baris = ctx.db.rentang('LogAI', per.dari, per.sampai).map(function (l) { return { waktu: l.waktu, meja: l.id_meja, teks: l.teks, sumber: l.sumber, model: l.model, durasi_ms: QR.int(l.durasi_ms), status: l.status, hasil: QR.json(l.hasil, []).length }; });
    return out;
  }
  var rows;
  if (pakaiPesanan) {
    var d = QR.pesanan.rentang(ctx, per.dari, per.sampai);
    var pes = d.pesanan.filter(function (r) {
      var st = QR.pesanan.status(ctx, r);
      return (!f.kasir || r.id_kasir === f.kasir) && (!f.metode || r.metode_bayar === f.metode) && (!f.status || st === f.status);
    });
    if (jenis === 'detail') {
      var det = QR.pesanan.petaDetail(ctx, d.detail);
      pes.forEach(function (r) {
        var st = QR.pesanan.status(ctx, r);
        (det[r.id_pesanan] || []).forEach(function (x) {
          if (f.kategori && x.id_kategori !== f.kategori) return;
          out.baris.push({ tanggal: r.tanggal, jam: String(r.waktu_masuk).slice(11, 16), no: '#' + r.no_pesanan, meja: r.nama_meja, jenis: r.jenis === 'take_away' ? 'Bawa pulang' : 'Makan di sini',
            status: QR.ST_LABEL[st], metode: r.metode_bayar, kasir: r.nama_kasir, produk: x.nama_produk, kategori: namaKat[x.id_kategori] || '',
            addon: QR.json(x.addon, []).map(function (a) { return a.opsi; }).join(', '), qty: QR.int(x.qty), harga: QR.int(x.harga_satuan) + QR.int(x.harga_addon), subtotal: QR.int(x.subtotal),
            hpp: QR.int(x.hpp_satuan) * QR.int(x.qty), total_pesanan: QR.int(r.total), sumber: x.sumber_item });
        });
      });
      return out;
    }
    var map = QR.rekap.hitung(ctx, pes, d.detail);
    rows = Object.keys(map).sort().map(function (k) { return map[k]; });
  } else rows = QR.rekap.rentang(ctx, per.dari, per.sampai);
  var t = QR.rekap.jumlahkan(rows);
  if (jenis === 'ringkasan') {
    out.baris = rows.map(function (x) { return { tanggal: x.tanggal, transaksi: x.jumlah_transaksi, omzet: x.omzet_bersih, hpp: x.total_hpp, laba: x.laba_kotor, ppn: x.ppn, service: x.service, batal: x.jumlah_batal, kedaluwarsa: x.jumlah_kedaluwarsa }; });
    out.total = { transaksi: t.jumlah_transaksi, omzet: t.omzet_bersih, hpp: t.total_hpp, laba: t.laba_kotor, ppn: t.ppn, service: t.service, batal: t.jumlah_batal, kedaluwarsa: t.jumlah_kedaluwarsa,
      metode: Object.keys(t.per_metode).map(function (k) { return { metode: k, qty: t.per_metode[k].q, omzet: t.per_metode[k].o }; }) };
  } else if (jenis === 'produk') {
    out.baris = Object.keys(t.per_produk).map(function (k) { var a = t.per_produk[k]; return { produk: a.n, kategori: namaKat[a.k] || '', qty: a.q, omzet: a.o, hpp: a.h, laba: a.o - a.h, margin: a.o ? Math.round((a.o - a.h) / a.o * 100) : 0 }; })
      .filter(function (x) { return !f.kategori || x.kategori === namaKat[f.kategori]; }).sort(function (a, b) { return b.omzet - a.omzet; });
  } else if (jenis === 'kategori') {
    out.baris = Object.keys(t.per_kategori).map(function (k) { var a = t.per_kategori[k]; return { kategori: namaKat[k] || a.n, qty: a.q, omzet: a.o, persen: t.omzet_bersih ? Math.round(a.o / t.omzet_bersih * 1000) / 10 : 0 }; })
      .sort(function (a, b) { return b.omzet - a.omzet; });
  }
  return out;
});

/* ------------------------------------------------------------------ tugas harian: kedaluwarsa, rekap, arsip */
QR.tugas = {
  harianBila: function (ctx) {
    var s = QR.set(ctx), h = QR.hariIni(ctx);
    if (s.arsip_terakhir && s.arsip_terakhir >= h) return false;
    ctx.kunci(function () { QR.tugas.harian(ctx); });
    return true;
  },
  /* Dipanggil di dalam kunci (pemicu malam atau boot pertama hari itu). */
  harian: function (ctx) {
    ctx._set = null;
    var s = QR.set(ctx), h = QR.hariIni(ctx), kemarin = QR.t.tambahHari(h, -1);
    if (s.arsip_terakhir && s.arsip_terakhir >= h) return { lewati: true };
    QR.pesanan.kedaluwarsakan(ctx);
    var z = QR.zona(ctx), now = ctx.now(), batasLama = QR.t.tambahHari(h, -2);
    ctx.db.all('Pesanan').forEach(function (r) {          // pesanan lunas yang tertinggal > 2 hari dianggap sudah diantar
      if (r.tanggal <= batasLama && (r.status === QR.ST.LUNAS || r.status === QR.ST.PROSES || r.status === QR.ST.SIAP))
        ctx.db.update('Pesanan', r.id_pesanan, { status: QR.ST.ANTAR, waktu_selesai: QR.t.str(now, z) });
    });
    /* rekap hari-hari yang belum direkap (maks 62 hari ke belakang) */
    var mulai = s.arsip_terakhir ? QR.t.tambahHari(String(s.arsip_terakhir).slice(0, 10), 0) : kemarin;
    if (QR.t.selisihHari(mulai, kemarin) > 62) mulai = QR.t.tambahHari(kemarin, -62);
    var ada = {}; ctx.db.all('RekapHarian').forEach(function (r) { ada[r.tanggal] = 1; });
    if (mulai <= kemarin) {
      var d = QR.pesanan.rentang(ctx, mulai, kemarin), per = QR.rekap.hitung(ctx, d.pesanan, d.detail);
      var ai = {}; ctx.db.rentang('LogAI', mulai, kemarin).forEach(function (l) { ai[l.tanggal] = (ai[l.tanggal] || 0) + 1; });
      var baru = [], waktu = QR.t.str(now, z);
      for (var t = mulai; t <= kemarin; t = QR.t.tambahHari(t, 1)) {
        var x = per[t] || QR.rekap.kosong(t); x.ai_permintaan = ai[t] || 0;
        if (ada[t]) ctx.db.update('RekapHarian', t, QR.rekap.keBaris(x, waktu)); else baru.push(QR.rekap.keBaris(x, waktu));
      }
      if (baru.length) ctx.db.insert('RekapHarian', baru);
    }
    /* arsipkan pesanan selesai dari hari sebelumnya */
    var semua = ctx.db.all('Pesanan'), pindah = {}, tetap = [];
    semua.forEach(function (r) { if (r.tanggal < h && !QR.ST_AKTIF[r.status]) pindah[r.id_pesanan] = 1; else tetap.push(r); });
    var ids = Object.keys(pindah);
    if (ids.length) {
      var detail = ctx.db.all('DetailPesanan');
      ctx.db.append('ArsipPesanan', semua.filter(function (r) { return pindah[r.id_pesanan]; }));
      ctx.db.append('ArsipDetail', detail.filter(function (dd) { return pindah[dd.id_pesanan]; }));
      ctx.db.replaceAll('Pesanan', tetap);
      ctx.db.replaceAll('DetailPesanan', detail.filter(function (dd) { return !pindah[dd.id_pesanan]; }));
    }
    QR.bayar.rapikan(ctx);
    QR.simpanSet(ctx, { arsip_terakhir: h });
    return { diarsipkan: ids.length };
  }
};
