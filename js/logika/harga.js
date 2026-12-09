/* QRder — Perhitungan harga, add-on, dan total (dipakai bersama: server = sumber kebenaran, HP pelanggan = estimasi).
 * Bentuk katalog publik (dibangun di menu.js):
 *   { kategori:[{id,nama,ikon,urutan}], produk:[{id,kat,nama,desk,foto,harga,promo,promo_mulai,promo_selesai,status,label[],tag[],grup[],urutan}],
 *     grup:[{id,nama,tipe:'satu'|'banyak',wajib:bool,maks,opsi:[{id,nama,harga,bawaan}]}] }
 */
var QR = QR || {};

QR.harga = {
  /* Harga efektif: harga promo bila terisi, lebih kecil dari harga jual, dan tanggal hari ini di dalam rentang promo. */
  efektif: function (p, tglHariIni) {
    var h = QR.int(p.harga), pr = QR.int(p.promo);
    if (pr > 0 && pr < h) {
      var t = tglHariIni || '';
      if ((!p.promo_mulai || !t || t >= String(p.promo_mulai).slice(0, 10)) && (!p.promo_selesai || !t || t <= String(p.promo_selesai).slice(0, 10))) return pr;
    }
    return h;
  },
  promoAktif: function (p, tgl) { return QR.harga.efektif(p, tgl) < QR.int(p.harga); },

  peta: function (katalog) {
    if (katalog._peta) return katalog._peta;
    var m = { produk: {}, grup: {}, opsi: {} };
    (katalog.produk || []).forEach(function (p) { m.produk[p.id] = p; });
    (katalog.grup || []).forEach(function (g) { m.grup[g.id] = g; (g.opsi || []).forEach(function (o) { m.opsi[o.id] = { o: o, g: g }; }); });
    try { Object.defineProperty(katalog, '_peta', { value: m, enumerable: false, configurable: true }); } catch (e) { }
    return m;
  },

  /* Validasi pilihan add-on satu produk. Mengembalikan { addon:[{id,grup,opsi,harga}], harga_addon } atau melempar VALIDATION. */
  addon: function (katalog, produk, opsiIds) {
    var peta = QR.harga.peta(katalog), dipilih = {}, hasil = [], total = 0;
    (opsiIds || []).forEach(function (id) {
      var x = peta.opsi[id];
      if (!x || (produk.grup || []).indexOf(x.g.id) < 0) throw QR.galat('VALIDATION', 'Pilihan add-on tidak berlaku untuk ' + produk.nama + '.');
      (dipilih[x.g.id] = dipilih[x.g.id] || []).push(x.o);
    });
    (produk.grup || []).forEach(function (gid) {
      var g = peta.grup[gid]; if (!g) return;
      var n = (dipilih[gid] || []).length;
      if (g.wajib && n === 0) throw QR.galat('VALIDATION', 'Pilih ' + g.nama.toLowerCase() + ' terlebih dahulu.', { grup: gid });
      if (g.tipe === 'satu' && n > 1) throw QR.galat('VALIDATION', g.nama + ' hanya boleh satu pilihan.', { grup: gid });
      if (g.tipe === 'banyak' && g.maks > 0 && n > g.maks) throw QR.galat('VALIDATION', g.nama + ' maksimal ' + g.maks + ' pilihan.', { grup: gid });
      (dipilih[gid] || []).forEach(function (o) { hasil.push({ id: o.id, grup: g.nama, opsi: o.nama, harga: QR.int(o.harga) }); total += QR.int(o.harga); });
    });
    return { addon: hasil, harga_addon: total };
  },

  /* Satu baris pesanan → harga satuan (efektif), add-on, subtotal. */
  baris: function (katalog, item, tgl) {
    var p = QR.harga.peta(katalog).produk[item.id_produk];
    if (!p) throw QR.galat('PRODUK_TIDAK_ADA', 'Ada produk di keranjang yang sudah tidak tersedia.', { id_produk: item.id_produk });
    var qty = QR.int(item.qty);
    if (qty < 1 || qty > 20) throw QR.galat('VALIDATION', 'Jumlah ' + p.nama + ' harus 1–20.');
    var a = QR.harga.addon(katalog, p, item.opsi || []);
    var hs = QR.harga.efektif(p, tgl);
    return {
      id_produk: p.id, nama_produk: p.nama, id_kategori: p.kat, harga_satuan: hs, addon: a.addon, harga_addon: a.harga_addon, qty: qty,
      catatan_item: QR.bersih(item.catatan, 120), subtotal: (hs + a.harga_addon) * qty, sumber_item: item.sumber === 'ai' ? 'ai' : 'menu'
    };
  },

  /* Ringkasan biaya. aturan = { ppn_persen, service_persen, harga_termasuk_pajak } */
  total: function (subtotal, aturan, diskon) {
    subtotal = QR.int(subtotal); diskon = Math.min(QR.int(diskon), subtotal);
    var dasar = subtotal - diskon, ppnP = QR.n(aturan.ppn_persen), svcP = QR.n(aturan.service_persen);
    var service = Math.round(dasar * svcP / 100), ppn, total;
    if (QR.ya(aturan.harga_termasuk_pajak)) { ppn = Math.round(dasar - dasar / (1 + ppnP / 100)); total = dasar + service; }
    else { ppn = Math.round(dasar * ppnP / 100); total = dasar + service + ppn; }
    return { subtotal: subtotal, diskon: diskon, ppn: ppn, service: service, total: total, termasuk_pajak: QR.ya(aturan.harga_termasuk_pajak) };
  },

  /* Label opsi bawaan untuk produk (dipakai kartu menu). */
  opsiBawaan: function (katalog, produk) {
    var peta = QR.harga.peta(katalog), ids = [];
    (produk.grup || []).forEach(function (gid) {
      var g = peta.grup[gid]; if (!g) return;
      var b = (g.opsi || []).filter(function (o) { return o.bawaan; });
      if (g.tipe === 'satu' && !b.length && g.wajib && g.opsi && g.opsi.length) b = [g.opsi[0]];
      b.forEach(function (o) { ids.push(o.id); });
    });
    return ids;
  },
  punyaWajibTanpaBawaan: function (katalog, produk) {
    var peta = QR.harga.peta(katalog);
    return (produk.grup || []).some(function (gid) { var g = peta.grup[gid]; return g && g.wajib && !(g.opsi || []).some(function (o) { return o.bawaan; }); });
  }
};
