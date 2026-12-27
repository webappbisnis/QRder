/* QRder — Bayar online lewat payment gateway MILIK OUTLET (Midtrans atau Xendit). Uang masuk langsung ke akun outlet.
 *
 * Alur: pesanan dibuat dulu (order.create) → pay.start membuat halaman bayar di gateway → pelanggan membayar → status dipastikan
 * dengan BERTANYA ke gateway, lalu pesanan menjadi Lunas dan masuk dapur.
 * Aturan kunci:
 *   • Nominal selalu dari server. Kabar dari luar (webhook, alamat kembali, kiriman HP pelanggan) hanya pemicu; tidak pernah dipercaya isinya.
 *   • Uang yang masuk tetapi pesanannya tidak bisa dilunasi (sudah dibatalkan, sudah dibayar tunai, nominal beda) tidak pernah hilang diam-diam:
 *     barisnya berstatus "refund" dan tampil di layar kasir sampai ditandai sudah dikembalikan.
 *   • Kunci gateway ada di rahasia server PGKEY_<outlet>, tidak pernah dikirim balik ke browser.
 * Butuh QR.env.bayar { buat, cek, batal, uji } → hanya ada di server Supabase dan mode demo.
 */
var QR = QR || {};

QR.bayar = {
  ST: { TUNGGU: 'menunggu', LUNAS: 'lunas', GAGAL: 'gagal', REFUND: 'refund', KEMBALI: 'dikembalikan' },
  PENYEDIA: [
    { id: 'midtrans', nama: 'Midtrans', kunci: 'Server Key', contoh: 'Mid-server-…', dasbor: 'https://dashboard.midtrans.com',
      langkah: 'Dashboard Midtrans → Settings → Access Keys → Generate server key. Beri izin: Snap Checkout = Write, Core API = Read, Cancel transaction = Write. Kunci hanya tampil sekali, jadi langsung salin ke sini.' },
    { id: 'xendit', nama: 'Xendit', kunci: 'Secret API Key', contoh: 'xnd_production_…', dasbor: 'https://dashboard.xendit.co',
      langkah: 'Dashboard Xendit → Settings → API Keys → Generate Secret Key. Beri izin Write untuk Money-in, lalu salin ke sini.' }
  ],
  HIDUP_LAGI: 60 * 60000,          // pesanan yang telanjur kedaluwarsa masih dihidupkan bila uangnya diketahui masuk dalam 60 menit
  penyedia: function (id) { return QR.bayar.PENYEDIA.filter(function (x) { return x.id === id; })[0] || null; },
  tersedia: function () { return !!(QR.env && QR.env.bayar); },
  aktif: function (s) { return QR.bayar.tersedia() && QR.ya(s.bayar_online); },
  kunciProp: function (ctx) { return 'PGKEY_' + ctx.outlet.id_outlet; },
  gerbang: function (ctx) { var s = QR.set(ctx); return { penyedia: s.bayar_penyedia, mode: s.bayar_mode, key: QR.env.prop(QR.bayar.kunciProp(ctx)) || '' }; },
  /* Tabel BayarOnline baru dibaca setelah outlet pernah menyalakan bayar online, jadi outlet lain tidak terpengaruh. */
  pernah: function (ctx) { return QR.bayar.tersedia() && QR.ya(QR.set(ctx).bayar_pernah); },
  semua: function (ctx) { return QR.bayar.pernah(ctx) ? ctx.db.all('BayarOnline') : []; },
  tunggu: function (ctx, idPesanan) {
    return QR.bayar.semua(ctx).filter(function (b) { return b.status === QR.bayar.ST.TUNGGU && (!idPesanan || b.id_pesanan === idPesanan); });
  },
  versi: function (ctx) { return QR.bayar.pernah(ctx) ? '.' + ctx.db.versi('BayarOnline') : ''; },
  dto: function (ctx, b) {
    var r = ctx.db.get('Pesanan', b.id_pesanan);
    return { id: b.id_bayar, id_pesanan: b.id_pesanan, no: b.no_pesanan, nama: r ? r.nama_pelanggan || '' : '', meja: r ? r.nama_meja : '', jumlah: QR.int(b.jumlah), penyedia: (QR.bayar.penyedia(b.penyedia) || {}).nama || b.penyedia,
      uji: b.mode === 'uji', status: b.status, waktu: b.selesai_pada || b.dibuat_pada, alasan: b.keterangan || '' };
  },

  /* ---------------- bentuk permintaan & jawaban tiap gateway (murni, tanpa jaringan). op: buat | cek | batal | uji → daftar permintaan */
  permintaan: function (op, d) {
    var J = 'application/json';
    if (d.penyedia === 'midtrans') {
      var kotak = d.mode === 'produksi' ? '' : '.sandbox', snap = 'https://app' + kotak + '.midtrans.com/snap/v1/transactions', api = 'https://api' + kotak + '.midtrans.com/v2/';
      if (op === 'buat') {
        var kepala = { Accept: J }; if (d.webhook) kepala['X-Override-Notification'] = d.webhook;
        return [{ url: snap, metode: 'POST', kepala: kepala, isi: {
          transaction_details: { order_id: d.id, gross_amount: d.jumlah }, callbacks: { finish: d.kembali },
          expiry: { start_time: QR.t.str(d.kini, 'Asia/Jakarta') + ' +0700', unit: 'minutes', duration: d.menit }, page_expiry: { unit: 'minutes', duration: d.menit }, custom_field1: d.ket } }];
      }
      if (op === 'cek') return [{ url: api + encodeURIComponent(d.trx || d.id) + '/status', metode: 'GET', kepala: { Accept: J } }];
      if (op === 'batal') return [{ url: snap + '/' + encodeURIComponent(d.id_luar) + '/cancel', metode: 'POST', kepala: { Accept: J }, isi: {} }, { url: api + encodeURIComponent(d.id) + '/cancel', metode: 'POST', kepala: { Accept: J }, isi: {} }];
      return [{ url: snap, metode: 'POST', kepala: { Accept: J }, isi: {} }, { url: api + 'QRDER-CEK-KUNCI/status', metode: 'GET', kepala: { Accept: J } }];      // isian kosong: ditolak sebagai 400, jadi tidak membuat transaksi
    }
    var x = 'https://api.xendit.co/sessions';
    if (op === 'buat') return [{ url: x, metode: 'POST', kepala: { Accept: J }, isi: { reference_id: d.id, session_type: 'PAY', mode: 'PAYMENT_LINK', amount: d.jumlah, currency: 'IDR', country: 'ID',
      capture_method: 'AUTOMATIC', locale: 'id', description: d.ket, expires_at: new Date(d.kini + d.menit * 60000).toISOString(), success_return_url: d.kembali, cancel_return_url: d.kembali } }];
    if (op === 'cek') return [{ url: x + '/' + encodeURIComponent(d.id_luar), metode: 'GET', kepala: { Accept: J } }];
    if (op === 'batal') return [{ url: x + '/' + encodeURIComponent(d.id_luar) + '/cancel', metode: 'POST', kepala: { Accept: J }, isi: {} }];
    return [{ url: x, metode: 'POST', kepala: { Accept: J }, isi: {} }];
  },
  pesanGalat: function (j, status) {
    var p = j && (Array.isArray(j.error_messages) ? j.error_messages.join('; ') : j.status_message || j.message || j.error) || '';
    return ('HTTP ' + status + (p ? ': ' + p : '')).slice(0, 200);
  },
  bacaBuat: function (d, status, j) {
    var url = d.penyedia === 'midtrans' ? j.redirect_url : j.payment_link_url, luar = d.penyedia === 'midtrans' ? j.token : j.payment_session_id;
    if (status >= 200 && status < 300 && /^https:\/\//.test(url || '') && luar) return { ok: true, url: String(url), id_luar: String(luar) };
    return { ok: false, pesan: QR.bayar.pesanGalat(j, status) };
  },
  /* → { ok, status: lunas | tunggu | belum (pelanggan belum memilih cara bayar) | gagal, jumlah, kanal } atau { ok:false, pesan } bila tidak bisa dipastikan */
  bacaCek: function (d, status, j) {
    if (d.penyedia === 'midtrans') {
      var kode = String(j.status_code || status), t = j.transaction_status;
      if (status === 404 || kode === '404') return { ok: true, status: 'belum' };
      if (status >= 400 || !t) return { ok: false, pesan: QR.bayar.pesanGalat(j, status) };
      if (j.order_id !== d.id || (j.currency && j.currency !== 'IDR')) return { ok: false, pesan: 'Jawaban gateway bukan untuk transaksi ini' };
      var h = { ok: true, jumlah: Math.round(Number(j.gross_amount) || 0), kanal: String(j.payment_type || '') };
      if (t === 'settlement' || (t === 'capture' && (!j.fraud_status || j.fraud_status === 'accept'))) h.status = 'lunas';
      else if (t === 'expire' || t === 'cancel' || t === 'refund' || t === 'partial_refund' || t === 'chargeback') h.status = 'gagal';
      else h.status = 'tunggu';                                      // pending, authorize, challenge, juga deny: di halaman Snap pelanggan masih bisa mencoba cara lain
      return h;
    }
    if (status !== 200 || !j.status) return { ok: false, pesan: QR.bayar.pesanGalat(j, status) };
    if (j.reference_id !== d.id || (j.currency && j.currency !== 'IDR')) return { ok: false, pesan: 'Jawaban gateway bukan untuk transaksi ini' };
    return { ok: true, status: j.status === 'COMPLETED' ? 'lunas' : j.status === 'ACTIVE' ? 'tunggu' : 'gagal', jumlah: Math.round(Number(j.amount) || 0), kanal: '' };
  },

  /* ---------------- pelunasan */
  arg: function (ctx, b, g) { return { penyedia: b.penyedia, mode: b.mode, key: g.key, id: b.id_bayar, id_luar: b.id_luar, trx: b.id_trx || '' }; },
  /* Terapkan jawaban gateway pada satu baris. Dipanggil di dalam kunci. Aman dipanggil berkali-kali untuk pembayaran yang sama. */
  terapkan: function (ctx, idBayar, h) {
    var B = QR.bayar.ST, b = ctx.db.get('BayarOnline', idBayar);
    if (!b) return '';
    if (!h.ok || (b.status !== B.TUNGGU && b.status !== B.GAGAL)) return b.status;
    var kini = ctx.now(), tutup = function (st, ket) { ctx.db.update('BayarOnline', idBayar, { status: st, selesai_pada: QR.sekarangStr(ctx), kanal: h.kanal || b.kanal, keterangan: QR.bersih(ket, 200) }); return st; };
    if (h.status !== 'lunas') {
      if (b.status === B.TUNGGU && (h.status === 'gagal' || kini > QR.n(b.kedaluwarsa) + 15 * 60000)) return tutup(B.GAGAL, 'Tidak dibayar');
      return b.status;
    }
    var r = ctx.db.get('Pesanan', b.id_pesanan), st = r ? QR.pesanan.status(ctx, r) : '', total = r ? QR.int(r.total) : 0, sebab = '';
    if (!r) sebab = 'Pembayaran baru diketahui setelah pesanan diarsipkan.';
    else if (QR.ST_TRANSAKSI[st]) sebab = 'Pesanan sudah lunas lewat pembayaran lain (' + (r.metode_bayar || '-') + ').';
    else if (st === QR.ST.BATAL) sebab = 'Pesanan sudah dibatalkan sebelum pembayaran masuk.';
    else if (h.jumlah < QR.int(b.jumlah)) sebab = 'Nominal yang dibayar ' + QR.rp(h.jumlah) + ', kurang dari tagihan ' + QR.rp(b.jumlah) + '.';
    else if (QR.int(b.jumlah) !== total) sebab = 'Pesanan diubah setelah halaman bayar dibuka: dibayar ' + QR.rp(b.jumlah) + ', total sekarang ' + QR.rp(total) + '.';
    else if (st === QR.ST.KEDALUWARSA && kini - QR.pesanan.tenggat(ctx, r) > QR.bayar.HIDUP_LAGI) sebab = 'Pembayaran baru diketahui lama setelah pesanan kedaluwarsa.';
    if (sebab) { QR.catat(ctx, 'bayar_online_refund', b.id_pesanan, null, { id: idBayar, jumlah: h.jumlah, sebab: sebab }); return tutup(B.REFUND, sebab); }
    var kurang = QR.pesanan.kurangStok(ctx, QR.pesanan.detailDari(ctx, r.id_pesanan));
    QR.pesanan.lunasi(ctx, r, { metode: 'online', uang: total, ref: idBayar, kasir: { u: '', n: 'Bayar online' }, cetak: 0 });
    if (kurang.length) ctx.db.update('Pesanan', r.id_pesanan, { catatan_pesanan: QR.bersih((r.catatan_pesanan ? r.catatan_pesanan + ' · ' : '') + 'CEK STOK: ' + QR.pesanan.pesanStok(kurang), 200) });   // uang sudah masuk: tetap lunas, staf diberi tahu
    return tutup(B.LUNAS, '');
  },
  /* Tanya gateway untuk beberapa baris sekaligus, lalu terapkan. Mengembalikan { id_bayar: jawaban }. */
  periksa: function (ctx, baris) {
    var g = QR.bayar.gerbang(ctx), kini = ctx.now(), hasil = {};
    var bisa = baris.filter(function (b) { return b.penyedia === g.penyedia && b.mode === g.mode && g.key; });
    baris.forEach(function (b) { if (bisa.indexOf(b) < 0) hasil[b.id_bayar] = kini > QR.n(b.kedaluwarsa) + 86400000 ? { ok: true, status: 'gagal' } : { ok: false, pesan: 'Kunci gateway sudah diganti' }; });
    if (bisa.length) QR.env.bayar.cek(bisa.map(function (b) { return QR.bayar.arg(ctx, b, g); })).forEach(function (h, i) { hasil[bisa[i].id_bayar] = h; });
    if (baris.length) ctx.kunci(function () { baris.forEach(function (b) { QR.bayar.terapkan(ctx, b.id_bayar, hasil[b.id_bayar]); }); });
    return hasil;
  },
  /* Sebelum kasir menerima uang, mengubah, atau membatalkan pesanan: pastikan pelanggan belum membayar online, lalu tutup halaman bayarnya.
   * Gateway tidak bisa dihubungi → kasir tetap bisa bekerja; barisnya tetap dipantau, jadi bayar dobel akan ketahuan. */
  tutup: function (ctx, idPesanan) {
    var baris = QR.bayar.tunggu(ctx, idPesanan); if (!baris.length) return;
    var hasil = QR.bayar.periksa(ctx, baris), g = QR.bayar.gerbang(ctx), r = ctx.db.get('Pesanan', idPesanan);
    if (r && r.metode_bayar === 'online') throw QR.galat('SUDAH_DIBAYAR', 'Pesanan #' + r.no_pesanan + ' baru saja dibayar online oleh pelanggan. Layar diperbarui.');
    QR.bayar.tunggu(ctx, idPesanan).forEach(function (b) {
      if (!hasil[b.id_bayar] || !hasil[b.id_bayar].ok || !QR.env.bayar.batal(QR.bayar.arg(ctx, b, g)).ok) return;
      ctx.kunci(function () { ctx.db.update('BayarOnline', b.id_bayar, { status: QR.bayar.ST.GAGAL, selesai_pada: QR.sekarangStr(ctx), keterangan: 'Ditutup dari kasir' }); });
    });
  },
  /* Periksa pembayaran yang menggantung (webhook tidak sampai, pelanggan menutup browser). */
  sapu: function (ctx, maks) {
    var a = QR.bayar.tunggu(ctx); if (!a.length) return 0;
    var geser = a.length > maks ? Math.floor(ctx.now() / 10000) % a.length : 0;
    QR.bayar.periksa(ctx, a.slice(geser).concat(a.slice(0, geser)).slice(0, maks));
    return a.length;
  },
  /* Kabar dari gateway (webhook). Isinya hanya dipakai untuk tahu baris mana yang perlu diperiksa. */
  kabar: function (ctx, isi) {
    var id = String((isi && (isi.order_id || (isi.data && isi.data.reference_id))) || ''), b = /^[\w-]{10,60}$/.test(id) && QR.bayar.pernah(ctx) ? ctx.db.get('BayarOnline', id) : null;
    if (!b || (b.status !== QR.bayar.ST.TUNGGU && b.status !== QR.bayar.ST.GAGAL)) return { abaikan: true };
    var h = QR.bayar.periksa(ctx, [b])[id], trx = String((isi && isi.transaction_id) || '');
    if (h.ok && h.status === 'belum' && b.penyedia === 'midtrans' && /^[\w-]{10,60}$/.test(trx)) {       // beberapa cara bayar hanya bisa dicek lewat transaction_id
      h = QR.bayar.periksa(ctx, [Object.assign({}, b, { id_trx: trx })])[id];
      if (h.ok && h.status !== 'belum') ctx.kunci(function () { if (ctx.db.get('BayarOnline', id)) ctx.db.update('BayarOnline', id, { id_trx: trx }); });
    }
    return h.ok ? { status: ctx.db.get('BayarOnline', id).status } : { ulang: true };
  },
  /* Bersihkan catatan yang sudah selesai (dipanggil tugas harian). Uang yang belum dikembalikan tidak pernah dibuang. */
  rapikan: function (ctx) {
    var batas = QR.t.tambahHari(QR.hariIni(ctx), -2);
    QR.bayar.semua(ctx).forEach(function (b) { if (b.tanggal <= batas && b.status !== QR.bayar.ST.REFUND) ctx.db.remove('BayarOnline', b.id_bayar); });
  },
  config: function (ctx) {
    var s = QR.set(ctx), key = QR.bayar.tersedia() ? QR.env.prop(QR.bayar.kunciProp(ctx)) || '' : '', alamat = QR.bayar.tersedia() ? QR.env.prop('URL_API') || '' : '';
    return { tersedia: QR.bayar.tersedia(), aktif: QR.bayar.aktif(s), kasir: QR.ya(s.bayar_kasir), penyedia: s.bayar_penyedia, mode: key ? s.bayar_mode : '', kunci: { ada: !!key, samar: QR.samarkan(key) },
      webhook: alamat ? alamat + '/bayar/' + ctx.outlet.id_outlet : '', galat: QR.bayar.tersedia() ? QR.env.cache.get('pggalat_' + ctx.outlet.id_outlet) || '' : '', daftar: QR.bayar.PENYEDIA };
  }
};

/* ------------------------------------------------------------------ pelanggan */
QR.bayar.pesananMeja = function (ctx, p) {
  var meja = QR.meja.dariToken(ctx, p.m), r = ctx.db.get('Pesanan', String(p.id || ''));
  if (!r || r.id_meja !== meja.id_meja) throw QR.galat('NOT_FOUND', 'Pesanan tidak ditemukan.');
  return r;
};
QR.bayar.jawab = function (ctx, id, tambah) {
  var r = ctx.db.get('Pesanan', id), o = { sekarang: ctx.now(), pesanan: QR.pesanan.dto(ctx, r, QR.pesanan.detailDari(ctx, id), { publik: true }) };
  Object.keys(tambah || {}).forEach(function (k) { o[k] = tambah[k]; });
  return o;
};
/* Buka halaman bayar untuk satu pesanan. Halaman yang masih terbuka dipakai lagi, jadi satu pesanan tidak punya dua tagihan. */
QR.aksi('pay.start', { publik: true, tulis: true }, function (ctx, p) {
  var id = QR.bayar.pesananMeja(ctx, p).id_pesanan, s = QR.set(ctx), B = QR.bayar.ST;
  if (QR.outlet.status(ctx, ctx.outlet).kode === 'terkunci' || !QR.bayar.aktif(s)) throw QR.galat('TIDAK_TERSEDIA', 'Bayar online sedang tidak tersedia. Silakan bayar di kasir.');
  QR.bayar.periksa(ctx, QR.bayar.tunggu(ctx, id));
  var r = ctx.db.get('Pesanan', id), st = QR.pesanan.status(ctx, r), total = QR.int(r.total), kini = ctx.now(), g = QR.bayar.gerbang(ctx);
  if (QR.ST_TRANSAKSI[st]) return QR.bayar.jawab(ctx, id, { lunas: true });
  if (st === QR.ST.KEDALUWARSA) throw QR.galat('KEDALUWARSA', 'Batas waktu bayar pesanan ini sudah lewat. Silakan pesan lagi.');
  if (st !== QR.ST.MENUNGGU) throw QR.galat('VALIDATION', 'Pesanan ini sudah ' + QR.ST_LABEL[st].toLowerCase() + '.');
  if (total <= 0) throw QR.galat('VALIDATION', 'Pesanan ini tidak perlu dibayar online. Silakan ke kasir.');
  var buka = QR.bayar.tunggu(ctx, id), cocok = buka.filter(function (b) { return QR.int(b.jumlah) === total && b.penyedia === g.penyedia && b.mode === g.mode && QR.n(b.kedaluwarsa) - kini > 60000; })[0];
  if (cocok) return QR.bayar.jawab(ctx, id, { url: cocok.url });
  if (QR.bayar.semua(ctx).filter(function (b) { return b.id_pesanan === id; }).length >= 8) throw QR.galat('BATAS', 'Pesanan ini sudah terlalu sering dicoba dibayar online. Silakan bayar di kasir.');
  buka.forEach(function (b) { if (QR.env.bayar.batal(QR.bayar.arg(ctx, b, g)).ok) ctx.kunci(function () { ctx.db.update('BayarOnline', b.id_bayar, { status: B.GAGAL, selesai_pada: QR.sekarangStr(ctx), keterangan: 'Diganti halaman bayar baru' }); }); });

  var asal = QR.env.prop('FRONTEND_ORIGIN') || s.alamat_app, idBayar = 'QR' + String(r.tanggal).slice(2).replace(/-/g, '') + '-' + String(r.no_pesanan).replace(/[^A-Za-z0-9]/g, '') + '-' + QR.tokenAcak(10);
  if (!g.key || !asal) throw QR.galat('TIDAK_TERSEDIA', 'Bayar online belum siap di outlet ini. Silakan bayar di kasir.');
  var menit = Math.max(11, Math.ceil((QR.pesanan.tenggat(ctx, r) - kini) / 60000));                       // gateway mensyaratkan minimal 10 menit
  var h = QR.env.bayar.buat({ penyedia: g.penyedia, mode: g.mode, key: g.key, id: idBayar, jumlah: total, menit: menit, kini: kini,
    ket: QR.bersih((s.nama_usaha || ctx.outlet.nama) + ' - Pesanan ' + r.no_pesanan + ' - ' + r.nama_meja, 120),
    kembali: asal.replace(/\/+$/, '') + '/?m=' + encodeURIComponent(p.m) + '&bayar=' + encodeURIComponent(id), webhook: QR.bayar.config(ctx).webhook });
  if (!h.ok) {
    QR.env.cache.put('pggalat_' + ctx.outlet.id_outlet, QR.sekarangStr(ctx).slice(0, 16) + ' · ' + h.pesan, 86400);       // tampil di Pengaturan owner
    throw QR.galat('GERBANG_GAGAL', 'Halaman bayar belum bisa dibuka. Coba lagi' + (QR.ya(s.bayar_kasir) ? ' atau bayar di kasir.' : ', atau hubungi kasir.'));
  }
  return ctx.kunci(function () {
    var kini2 = ctx.db.get('Pesanan', id);
    if (QR.pesanan.status(ctx, kini2) !== QR.ST.MENUNGGU || QR.int(kini2.total) !== total) throw QR.galat('CONFLICT', 'Pesanan baru saja diubah di kasir. Coba lagi.');
    ctx.db.insert('BayarOnline', [{ id_bayar: idBayar, id_pesanan: id, no_pesanan: r.no_pesanan, tanggal: r.tanggal, penyedia: g.penyedia, mode: g.mode, jumlah: total, status: B.TUNGGU, id_luar: h.id_luar, id_trx: '', url: h.url,
      kedaluwarsa: kini + menit * 60000, dibuat_pada: QR.sekarangStr(ctx), selesai_pada: '', kanal: '', keterangan: '' }]);
    return QR.bayar.jawab(ctx, id, { url: h.url });
  });
});
/* Dipanggil halaman pelanggan sepulang dari gateway. Server yang bertanya ke gateway; paling sering tiap 3 detik per pesanan. */
QR.aksi('pay.check', { publik: true, tulis: true }, function (ctx, p) {
  var id = QR.bayar.pesananMeja(ctx, p).id_pesanan, a = QR.bayar.tunggu(ctx, id), k = 'pgcek_' + ctx.outlet.id_outlet + '_' + id;
  if (a.length && !QR.env.cache.get(k)) { QR.env.cache.put(k, '1', 3); QR.bayar.periksa(ctx, a); }
  var milik = QR.bayar.semua(ctx).filter(function (b) { return b.id_pesanan === id; }), akhir = milik[milik.length - 1];
  return QR.bayar.jawab(ctx, id, { bayar: akhir ? akhir.status : '' });
});

/* ------------------------------------------------------------------ staf */
QR.aksi('pay.sweep', { peran: ['owner', 'kasir', 'dapur'], tulis: true }, function (ctx) {
  var k = 'pgsapu_' + ctx.outlet.id_outlet;
  if (QR.env.cache.get(k)) return { lewati: true };
  QR.env.cache.put(k, '1', 8);
  return { diperiksa: QR.bayar.sapu(ctx, 8), sisa: QR.bayar.tunggu(ctx).length };
});
QR.aksi('pay.refunded', { peran: ['owner', 'kasir'], tulis: true }, function (ctx, p) {
  return ctx.kunci(function () {
    var b = QR.bayar.pernah(ctx) ? ctx.db.get('BayarOnline', String(p.id || '')) : null;
    if (!b || b.status !== QR.bayar.ST.REFUND) throw QR.galat('NOT_FOUND', 'Catatan ini sudah diselesaikan di perangkat lain.');
    ctx.db.update('BayarOnline', b.id_bayar, { status: QR.bayar.ST.KEMBALI, keterangan: QR.bersih(b.keterangan + ' Diselesaikan oleh ' + ctx.u.n + '.', 200) });
    QR.catat(ctx, 'bayar_online_selesai', b.id_pesanan, null, { id: b.id_bayar, jumlah: b.jumlah });
    return { ok: true };
  });
});

/* ------------------------------------------------------------------ pengaturan owner */
QR.aksi('pay.config', { peran: ['owner'] }, function (ctx) { return QR.bayar.config(ctx); });
QR.aksi('pay.saveConfig', { peran: ['owner'], tulis: true }, function (ctx, p) {
  if (!QR.bayar.tersedia()) throw QR.galat('TIDAK_TERSEDIA', 'Bayar online hanya tersedia di server Supabase.');
  var s = QR.set(ctx), k = QR.bayar.kunciProp(ctx), lama = QR.env.prop(k) || '', baru = String(p.kunci || '').trim(), hapus = QR.ya(p.hapus_kunci) && !baru;
  var pg = QR.bayar.penyedia(p.penyedia) || QR.bayar.penyedia(s.bayar_penyedia), aktif = QR.ya(p.aktif) && !hapus, mode = s.bayar_mode, ganti = !!pg && pg.id !== s.bayar_penyedia;
  if (!pg && !hapus) throw QR.galat('VALIDATION', 'Pilih payment gateway.', { penyedia: 'Wajib dipilih.' });
  if (baru && !/^[\x21-\x7e]{15,300}$/.test(baru)) throw QR.galat('VALIDATION', pg.kunci + ' tidak valid.', { kunci: 'Salin utuh dari dashboard ' + pg.nama + ', tanpa spasi.' });
  if (!baru && aktif && (!lama || ganti)) throw QR.galat('VALIDATION', 'Isi ' + pg.kunci + ' ' + pg.nama + ' dulu.', { kunci: 'Wajib diisi.' });
  if (aktif) ctx.db.all('BayarOnline');                                                                     // tabelnya harus sudah ada
  if (baru || hapus || (ganti && lama)) {
    var jalan = QR.bayar.tunggu(ctx).filter(function (b) { return QR.n(b.kedaluwarsa) > ctx.now(); }).length;
    if (jalan) throw QR.galat('VALIDATION', 'Masih ada ' + jalan + ' pelanggan yang sedang membayar online. Coba lagi beberapa menit lagi supaya pembayarannya tidak hilang.');
  }
  if (baru) {
    var kc = 'pguji_' + ctx.outlet.id_outlet, n = QR.n(QR.env.cache.get(kc));
    if (n >= 10) throw QR.galat('BATAS', 'Cek kunci dibatasi 10 kali per 10 menit. Coba lagi sebentar lagi.');
    QR.env.cache.put(kc, String(n + 1), 600);
    var u = QR.env.bayar.uji({ penyedia: pg.id, key: baru });
    if (!u.ok) throw QR.galat('KUNCI_DITOLAK', pg.nama + ': ' + u.pesan, { kunci: u.pesan });
    mode = u.mode; QR.env.setProp(k, baru);
  } else if (hapus || (ganti && lama)) QR.env.delProp(k);
  var asal = String(p.asal || '').trim(), d = { bayar_online: aktif ? 'Y' : 'N', bayar_kasir: p.kasir === undefined ? s.bayar_kasir : QR.yn(p.kasir), bayar_penyedia: hapus ? '' : pg.id, bayar_mode: hapus || (ganti && !baru) ? '' : mode };
  if (/^(https:\/\/[\w.-]+(:\d+)?|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)(\/[\w./-]*)?$/.test(asal) && asal.length <= 200) d.alamat_app = asal;      // alamat aplikasi untuk pulang dari halaman bayar; dari owner yang sudah masuk
  if (aktif) d.bayar_pernah = 'Y';
  ctx.kunci(function () {
    QR.simpanSet(ctx, d); QR.naikkanKatalog(ctx);
    if (baru) QR.env.cache.put('pggalat_' + ctx.outlet.id_outlet, '', 1);
    QR.catat(ctx, 'ubah_pengaturan', 'bayar_online', { aktif: s.bayar_online, penyedia: s.bayar_penyedia }, { aktif: d.bayar_online, penyedia: d.bayar_penyedia, mode: d.bayar_mode, kasir: d.bayar_kasir, kunci: baru ? QR.samarkan(baru) : hapus ? 'dihapus' : 'tetap' });
  });
  return QR.bayar.config(ctx);
});
