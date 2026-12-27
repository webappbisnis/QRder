/* QRder — Outlet & langganan: status kunci outlet, panel Super admin, dan modul QRder Billing
 * (pola gas-tagihan-pembayaran: 1 baris tagihan = 1 outlet × 1 periode, 1 bukti untuk banyak tagihan, verifikasi semua-atau-tidak,
 *  kwitansi bernomor KW-yyyy-000001 dengan tanda tangan HMAC untuk QR verifikasi publik).
 */
var QR = QR || {};

QR.outlet = {
  pakai: function (ctx, o) { ctx.outlet = o; ctx._set = null; ctx.db.outlet(o); },
  hariIni: function (o, ms) { return QR.t.hari(ms, o.zona_waktu || 'Asia/Jakarta'); },
  /* Outlet yang dihapus permanen meninggalkan satu baris di PengaturanSistem ("hapus:OTL-003"): supaya ID-nya tidak pernah dipakai outlet baru
   * (sesi owner lama tidak bisa masuk ke sana) dan kwitansi lama tetap memuat nama outletnya. */
  JEJAK: 'hapus:',
  info: function (ctx, id) {
    var o = ctx.db.get('Outlet', id); if (o) return o;
    var h = ctx.db.get('PengaturanSistem', QR.outlet.JEJAK + id); if (!h) return {};
    var d = QR.json(h.nilai, {}) || {}; return { nama: (d.nama || id) + ' (dihapus)', nama_owner: d.nama_owner || '', alamat: '' };
  },
  idBaru: function (ctx) {
    var maks = 0, lihat = function (s) { var m = String(s || '').match(/OTL-(\d+)$/); if (m && +m[1] > maks) maks = +m[1]; };
    ctx.db.all('Outlet').forEach(function (o) { lihat(o.id_outlet); });
    ctx.db.all('PengaturanSistem').forEach(function (r) { if (String(r.kunci).indexOf(QR.outlet.JEJAK) === 0) lihat(r.kunci); });
    return 'OTL-' + ('00' + (maks + 1)).slice(-Math.max(3, String(maks + 1).length));
  },
  /* Status langganan. Terkunci mulai 00.00 sehari setelah aktif_sampai (OUT-04). */
  status: function (ctx, o) {
    var hari = QR.outlet.hariIni(o, ctx.now()), sampai = String(o.aktif_sampai || '').slice(0, 10), manual = String(o.status_manual || '');
    var sisa = sampai ? QR.t.selisihHari(hari, sampai) + 1 : 0;
    var kode = manual === 'kunci' ? 'terkunci' : manual === 'buka' ? 'aktif' : (!sampai || hari > sampai) ? 'terkunci'
      : (String(o.masa_coba_sampai || '').slice(0, 10) === sampai ? 'coba' : 'aktif');
    var label = kode === 'terkunci' ? 'Terkunci' : kode === 'coba' ? 'Masa coba · sisa ' + sisa + ' hari' : 'Aktif';
    return { kode: kode, label: label, aktif_sampai: sampai, sisa_hari: Math.max(0, sisa), pengingat: kode !== 'terkunci' && manual !== 'buka' && sisa <= 3, manual: manual };
  }
};

/* ------------------------------------------------------------------ pengaturan sistem (master) */
QR.EWALLET = ['DANA', 'OVO', 'GoPay', 'ShopeePay', 'LinkAja'];
QR.admin = {
  sistem: function (ctx) {
    var s = { harga_langganan: 299000, info_pembayaran: 'Silakan transfer sesuai jumlah tagihan ke salah satu tujuan di bawah, lalu unggah bukti transfer di halaman ini.', masa_coba_hari: 14, tujuan_pembayaran: '[]' };
    ctx.db.all('PengaturanSistem').forEach(function (r) { if (r.kunci && String(r.kunci).indexOf(':') < 0) s[r.kunci] = r.nilai; });
    s.harga_langganan = QR.int(s.harga_langganan) || 299000; s.masa_coba_hari = QR.int(s.masa_coba_hari) || 14;
    s.tujuan_pembayaran = QR.json(s.tujuan_pembayaran, []).filter(function (t) { return t && t.nomor; });
    return s;
  },
  /* "BCA 1234567890 a.n. PT QRder" / "DANA 081234567890 a.n. Rina" */
  teksTujuan: function (t) { return (t.penyedia + ' ' + t.nomor + (t.atas_nama ? ' a.n. ' + t.atas_nama : '')).trim(); },
  cekTujuan: function (daftar) {
    if (!Array.isArray(daftar)) return [];
    if (daftar.length > 5) throw QR.galat('VALIDATION', 'Maksimal 5 tujuan pembayaran.');
    return daftar.map(function (t, i) {
      var ke = ' (tujuan ke-' + (i + 1) + ')', jenis = t && t.jenis === 'ewallet' ? 'ewallet' : 'bank';
      var penyedia = QR.cek.teks(t.penyedia, jenis === 'bank' ? 'Nama bank' + ke : 'E-wallet' + ke, 2, 40);
      if (jenis === 'ewallet' && QR.EWALLET.indexOf(penyedia) < 0) throw QR.galat('VALIDATION', 'Pilih e-wallet' + ke + ': ' + QR.EWALLET.join(', ') + '.');
      var nomor = String(t.nomor || '').replace(/[^\d]/g, '');
      if (nomor.length < 6 || nomor.length > 20) throw QR.galat('VALIDATION', (jenis === 'bank' ? 'Nomor rekening' : 'Nomor tujuan') + ke + ' harus 6–20 digit angka.');
      return { jenis: jenis, penyedia: penyedia, nomor: nomor, atas_nama: QR.cek.teks(t.atas_nama, 'Atas nama' + ke, 2, 60) };
    });
  },
  harga: function (ctx) { return QR.admin.sistem(ctx).harga_langganan; },
  ringkasan: function (ctx) {
    var r = { total: 0, coba: 0, aktif: 0, terkunci: 0, menunggu_verifikasi: 0 };
    ctx.db.all('Outlet').forEach(function (o) { r.total++; r[QR.outlet.status(ctx, o).kode]++; });
    var grup = {}; ctx.db.all('Pembayaran').forEach(function (b) { if (b.status === 'Menunggu') grup[b.grup_bayar] = 1; });
    r.menunggu_verifikasi = Object.keys(grup).length;
    return r;
  }
};

QR.aksi('admin.sistem.save', { peran: ['superadmin'], tulis: true }, function (ctx, p) {
  var data = { harga_langganan: QR.cek.angka(p.harga_langganan, 'Harga langganan', 0, 100000000), info_pembayaran: QR.cek.teks(p.info_pembayaran, 'Pesan pengantar', 0, 600),
    masa_coba_hari: QR.cek.angka(p.masa_coba_hari, 'Masa coba', 0, 90), tujuan_pembayaran: JSON.stringify(QR.admin.cekTujuan(p.tujuan_pembayaran || [])) };
  ctx.kunci(function () {
    var ada = {}; ctx.db.all('PengaturanSistem').forEach(function (r) { ada[r.kunci] = 1; });
    Object.keys(data).forEach(function (k) { if (ada[k]) ctx.db.update('PengaturanSistem', k, { nilai: data[k] }); else ctx.db.insert('PengaturanSistem', [{ kunci: k, nilai: data[k] }]); });
  });
  return QR.admin.sistem(ctx);
});

/* ------------------------------------------------------------------ Super admin: outlet */
QR.dtoOutlet = function (ctx, o) {
  var st = QR.outlet.status(ctx, o);
  return { id: o.id_outlet, nama: o.nama, alamat: o.alamat, telepon: o.telepon, owner: o.nama_owner, username_owner: o.username_owner,
    status: st, aktif_sampai: st.aktif_sampai, masa_coba_sampai: o.masa_coba_sampai, dibuat: String(o.dibuat_pada || '').slice(0, 10), zona_waktu: o.zona_waktu };
};

QR.aksi('admin.outlets', { peran: ['superadmin'], cache: true }, function (ctx) {
  return ctx.db.all('Outlet').map(function (o) { return QR.dtoOutlet(ctx, o); }).sort(function (a, b) { return a.dibuat < b.dibuat ? 1 : -1; });
});

QR.aksi('admin.outletDetail', { peran: ['superadmin'] }, function (ctx, p) {
  var o = ctx.db.get('Outlet', p.id); if (!o) throw QR.galat('NOT_FOUND', 'Outlet tidak ditemukan.');
  var riwayat = ctx.db.rentang('RiwayatOutlet', '2000-01-01', '2999-12-31').filter(function (r) { return r.id_outlet === o.id_outlet; }).slice(-30).reverse();
  var tagihan = ctx.db.all('Tagihan').filter(function (t) { return t.id_outlet === o.id_outlet; }).map(function (t) { return QR.tagihan.dto(ctx, t); });
  return { outlet: QR.dtoOutlet(ctx, o), riwayat: riwayat, tagihan: tagihan };
});

QR.aksi('admin.outletCreate', { peran: ['superadmin'], tulis: true }, function (ctx, p) {
  var nama = QR.cek.teks(p.nama, 'Nama outlet', 2, 60, 'nama');
  var alamat = QR.cek.teks(p.alamat, 'Alamat', 0, 200, 'alamat');
  var namaOwner = QR.cek.teks(p.nama_owner, 'Nama owner', 2, 60, 'nama_owner');
  var uname = QR.cek.username(p.username_owner);
  var sandi = QR.cek.sandi(p.sandi);
  var zona = QR.ZONA[p.zona_waktu] ? p.zona_waktu : 'Asia/Jakarta';
  if (QR.usernameDipakai(ctx, uname, null)) throw QR.galat('VALIDATION', 'Username owner sudah dipakai.', { username_owner: 'Sudah dipakai.' });
  var h = QR.auth.buatHash(sandi);
  var berkas = QR.env.outletBaru(nama);                 // buat spreadsheet + folder outlet (di luar kunci, lambat)
  var hasil = ctx.kunci(function () {
    if (QR.usernameDipakai(ctx, uname, null)) throw QR.galat('VALIDATION', 'Username owner sudah dipakai.', { username_owner: 'Sudah dipakai.' });
    var id = QR.outlet.idBaru(ctx), now = ctx.now(), hari = QR.t.hari(now, zona);
    var coba = QR.t.tambahHari(hari, QR.admin.sistem(ctx).masa_coba_hari - 1);
    var o = { id_outlet: id, nama: nama, alamat: alamat, telepon: QR.bersih(p.telepon, 30), nama_owner: namaOwner, username_owner: uname, id_owner: 'USR-001',
      spreadsheet_id: berkas.spreadsheet_id, folder_id: berkas.folder_id, zona_waktu: zona, status_manual: '', alasan_manual: '',
      masa_coba_sampai: coba, aktif_sampai: coba, dibuat_pada: QR.t.str(now, zona), diubah_pada: '' };
    ctx.db.insert('Outlet', [o]);
    ctx.db.insert('IndeksPengguna', [{ username: uname, id_outlet: id, id_pengguna: 'USR-001', peran: 'owner' }]);
    ctx.db.append('RiwayatOutlet', [{ waktu: QR.t.str(now, zona), tanggal: hari, id_outlet: id, aksi: 'dibuat', alasan: 'Masa coba sampai ' + coba, oleh: ctx.u.n }]);
    QR.outlet.pakai(ctx, o);
    ctx.db.insert('Pengguna', [{ id_pengguna: 'USR-001', nama: namaOwner, username: uname, peran: 'owner', hash: h.hash, salt: h.salt, aktif: 'Y', gagal_login: 0, terkunci_sampai: '', login_terakhir: '' }]);
    var setAwal = { nama_usaha: nama, alamat: alamat, telepon: QR.bersih(p.telepon, 30), zona_waktu: zona, katalog_versi: 1, arsip_terakhir: hari,
      tema_terbit: JSON.stringify(QR.TEMA_BAWAAN), tema_draf: JSON.stringify(QR.TEMA_BAWAAN), ai_nama: 'Asisten ' + nama };
    ctx.db.insert('Pengaturan', Object.keys(setAwal).map(function (k) { return { kunci: k, nilai: setAwal[k] }; }));
    if (p.contoh) QR.contoh.isiMenu(ctx);
    return QR.dtoOutlet(ctx, o);
  });
  return hasil;
});

QR.aksi('admin.outletUpdate', { peran: ['superadmin'], tulis: true }, function (ctx, p) {
  var o = ctx.db.get('Outlet', p.id); if (!o) throw QR.galat('NOT_FOUND', 'Outlet tidak ditemukan.');
  var aksi = String(p.aksi || ''), alasan = QR.bersih(p.alasan, 200), now = ctx.now();
  if ((aksi === 'kunci' || aksi === 'buka' || aksi === 'otomatis' || aksi === 'perpanjang') && !alasan) throw QR.galat('VALIDATION', 'Alasan wajib diisi.', { alasan: 'Wajib diisi.' });
  return ctx.kunci(function () {
    var patch = { diubah_pada: QR.t.str(now, o.zona_waktu) };
    if (aksi === 'kunci' || aksi === 'buka') { patch.status_manual = aksi; patch.alasan_manual = alasan; }
    else if (aksi === 'otomatis') { patch.status_manual = ''; patch.alasan_manual = ''; }
    else if (aksi === 'perpanjang') {
      var hari = QR.cek.angka(p.hari, 'Jumlah hari', 1, 366), dasar = String(o.aktif_sampai || '').slice(0, 10), kini = QR.outlet.hariIni(o, now);
      if (!dasar || dasar < kini) dasar = QR.t.tambahHari(kini, -1);
      patch.aktif_sampai = QR.t.tambahHari(dasar, hari);
    } else if (aksi === 'ubah') {
      patch.nama = QR.cek.teks(p.nama, 'Nama outlet', 2, 60, 'nama'); patch.alamat = QR.cek.teks(p.alamat, 'Alamat', 0, 200); patch.telepon = QR.bersih(p.telepon, 30);
    } else throw QR.galat('VALIDATION', 'Aksi tidak dikenal.');
    ctx.db.update('Outlet', o.id_outlet, patch);
    ctx.db.append('RiwayatOutlet', [{ waktu: patch.diubah_pada, tanggal: patch.diubah_pada.slice(0, 10), id_outlet: o.id_outlet,
      aksi: aksi === 'perpanjang' ? 'perpanjang ' + p.hari + ' hari' : aksi, alasan: alasan, oleh: ctx.u.n }]);
    return QR.dtoOutlet(ctx, ctx.db.get('Outlet', o.id_outlet));
  });
});

/* Nama outlet yang diketik ulang harus sama (huruf besar-kecil & spasi ganda tidak dipermasalahkan). */
QR.outlet.cocokNama = function (o, nama) {
  var rapi = function (s) { return QR.bersih(s, 80).replace(/\s+/g, ' ').toLowerCase(); };
  if (rapi(nama) !== rapi(o.nama)) throw QR.galat('VALIDATION', 'Nama outlet tidak sama.', { nama: 'Ketik persis: ' + o.nama });
};

/* Hapus data: riwayat transaksi satu outlet dikosongkan, outletnya tetap jalan (menu, foto, meja & QR, akun, pengaturan, stok masuk, tagihan langganan).
 * 1. salinan disimpan dulu (QR.env.salinOutlet), 2. pesanan & rekap dihapus dan stok yang terpotong penjualan dikembalikan dalam satu simpan,
 * 3. arsip, catatan AI, catatan aktivitas, dan mutasi penjualan dikosongkan (QR.env.kosongkanLog).
 * Baris "penyesuaian" berreferensi hapus-data menjaga agar stok tidak dikembalikan dua kali bila langkah 3 gagal lalu diulang; langkah 3 ikut membuangnya. */
QR.aksi('admin.outletReset', { peran: ['superadmin'], tulis: true }, function (ctx, p) {
  var o = ctx.db.get('Outlet', p.id); if (!o) throw QR.galat('NOT_FOUND', 'Outlet tidak ditemukan.');
  QR.outlet.cocokNama(o, p.nama);
  if (!QR.env.kosongkanLog) throw QR.galat('TIDAK_TERSEDIA', 'Hapus Data hanya tersedia di server Supabase.');
  QR.env.salinOutlet(o);
  QR.outlet.pakai(ctx, o);
  return ctx.kunci(function () {
    var kini = QR.sekarangStr(ctx), per = {}, n = 0, tanda = [];
    ctx.db.rentang('MutasiStok', '2000-01-01', '2999-12-31').forEach(function (m) {
      var x = per[m.id_produk] = per[m.id_produk] || { balik: 0, habis: false };
      if (m.jenis === 'penyesuaian') { x.balik = 0; x.habis = false; }                  // opname sudah mencatat stok sebenarnya
      else if (m.jenis === 'penjualan' || m.jenis === 'void') { x.balik -= QR.n(m.qty); if (QR.n(m.stok_akhir) <= 0) x.habis = true; }
    });
    Object.keys(per).forEach(function (id) {
      var x = per[id], pr = ctx.db.get('Produk', id); if (!pr || !x.balik) return;
      var stok = QR.n(pr.stok) + x.balik, patch = { stok: stok }; if (pr.status === 'habis' && x.habis && stok > 0) patch.status = 'aktif';
      ctx.db.update('Produk', id, patch);
      tanda.push({ waktu: kini, tanggal: kini.slice(0, 10), id_produk: id, nama_produk: pr.nama, jenis: 'penyesuaian', qty: x.balik, stok_akhir: stok, referensi: 'hapus-data', oleh: ctx.u.n, keterangan: 'Data transaksi dihapus' });
    });
    if (tanda.length) ctx.db.append('MutasiStok', tanda);
    ctx.db.all('DetailPesanan').forEach(function (r) { ctx.db.remove('DetailPesanan', r.id_detail); });
    ctx.db.all('Pesanan').forEach(function (r) { ctx.db.remove('Pesanan', r.id_pesanan); n++; });
    ctx.db.all('RekapHarian').forEach(function (r) { ctx.db.remove('RekapHarian', r.tanggal); });
    QR.bayar.semua(ctx).forEach(function (r) { ctx.db.remove('BayarOnline', r.id_bayar); });
    if (tanda.length) QR.naikkanKatalog(ctx);
    QR.env.delProp('AIHARI_' + o.id_outlet);
    ctx.db.append('RiwayatOutlet', [{ waktu: kini, tanggal: kini.slice(0, 10), id_outlet: o.id_outlet, aksi: 'data transaksi dihapus', alasan: '', oleh: ctx.u.n }]);
    QR.env.kosongkanLog(o, kini);                       // dijalankan setelah simpan berhasil
    return { dikosongkan: true };
  });
});

/* Hapus outlet permanen. Syarat: sudah terkunci, nama outlet diketik ulang, tidak ada bukti transfer yang menunggu.
 * Urutannya: foto + data outlet + cadangan (QR.env.hapusOutlet, aman diulang) → lalu akun, QR meja, rahasia, dan baris Outlet dalam satu simpan.
 * Bila terputus di tengah, outlet masih terlihat terkunci dan tombolnya tinggal ditekan lagi.
 * Yang disimpan: pembayaran langganan + tagihannya, nama outlet & owner untuk kwitansi itu, dan catatan status. */
QR.aksi('admin.outletDelete', { peran: ['superadmin'], tulis: true }, function (ctx, p) {
  var jejak = QR.outlet.JEJAK + String(p.id || '');
  var periksa = function () {
    var o = ctx.db.get('Outlet', p.id); if (!o) return null;
    if (QR.outlet.status(ctx, o).kode !== 'terkunci') throw QR.galat('VALIDATION', 'Outlet masih aktif. Klik "Kunci Manual" dulu, baru bisa dihapus.');
    if (ctx.db.all('Pembayaran').some(function (b) { return b.id_outlet === o.id_outlet && b.status === 'Menunggu'; }))
      throw QR.galat('VALIDATION', 'Masih ada bukti transfer yang menunggu verifikasi. Terima atau tolak dulu di menu Tagihan & Verifikasi.');
    return o;
  };
  var o = periksa();
  if (!o) { if (p.id && ctx.db.get('PengaturanSistem', jejak)) return { dihapus: true }; throw QR.galat('NOT_FOUND', 'Outlet tidak ditemukan.'); }   // diklik ulang setelah sambungan putus
  QR.outlet.cocokNama(o, p.nama);
  QR.env.hapusOutlet(o);                                // di luar kunci, lambat
  return ctx.kunci(function () {
    var x = periksa(); if (!x) return { dihapus: true };
    var id = x.id_outlet, milik = function (t) { return ctx.db.all(t).filter(function (r) { return r.id_outlet === id; }); }, bayar = {}, simpan = 0;
    milik('IndeksPengguna').forEach(function (r) { ctx.db.remove('IndeksPengguna', r.username); QR.env.delProp('REV_' + id + '_' + r.id_pengguna); });
    milik('IndeksMeja').forEach(function (r) { ctx.db.remove('IndeksMeja', r.token); });
    QR.tautan.milik(ctx, id).forEach(function (r) { ctx.db.remove('PengaturanSistem', r.kunci); });
    milik('Potongan').forEach(function (r) { ctx.db.remove('Potongan', r.id_potongan); });
    milik('Pembayaran').forEach(function (b) { bayar[b.id_tagihan] = 1; simpan++; });
    milik('Tagihan').forEach(function (t) {
      if (!bayar[t.id_tagihan]) ctx.db.remove('Tagihan', t.id_tagihan);
      else if (t.status !== 'Lunas') ctx.db.update('Tagihan', t.id_tagihan, { status: 'Batal', keterangan: 'Batal: outlet dihapus' });
    });
    QR.ai.PENYEDIA.map(function (x) { return x.prop; }).concat(['FONNTE_TOKEN_', 'PINOWNER_', 'AIHARI_', 'PGKEY_']).forEach(function (k) { QR.env.delProp(k + id); });
    var kini = QR.sekarangStrMaster(ctx);
    ctx.db.insert('PengaturanSistem', [{ kunci: jejak, nilai: JSON.stringify(simpan ? { pada: kini, nama: x.nama, nama_owner: x.nama_owner } : { pada: kini }) }]);
    ctx.db.append('RiwayatOutlet', [{ waktu: kini, tanggal: kini.slice(0, 10), id_outlet: id, aksi: 'dihapus permanen', alasan: '', oleh: ctx.u.n }]);
    ctx.db.remove('Outlet', id);
    return { dihapus: true, pembayaran_disimpan: simpan };
  });
});

QR.aksi('admin.resetOwner', { peran: ['superadmin'], tulis: true }, function (ctx, p) {
  var o = ctx.db.get('Outlet', p.id); if (!o) throw QR.galat('NOT_FOUND', 'Outlet tidak ditemukan.');
  var sandi = QR.cek.sandi(p.sandi), h = QR.auth.buatHash(sandi);
  QR.outlet.pakai(ctx, o);
  ctx.kunci(function () {
    var own = ctx.db.all('Pengguna').filter(function (u) { return u.peran === 'owner'; })[0];
    if (!own) throw QR.galat('NOT_FOUND', 'Akun owner tidak ditemukan.');
    ctx.db.update('Pengguna', own.id_pengguna, { hash: h.hash, salt: h.salt, gagal_login: 0, terkunci_sampai: '', aktif: 'Y' });
    ctx.db.append('RiwayatOutlet', [{ waktu: QR.t.str(ctx.now(), o.zona_waktu), tanggal: QR.t.hari(ctx.now(), o.zona_waktu), id_outlet: o.id_outlet, aksi: 'reset sandi owner', alasan: '', oleh: ctx.u.n }]);
    QR.sesi.cabut(own.id_pengguna);
  });
  return { ok: true };
});

/* ------------------------------------------------------------------ QRder Billing: tagihan langganan */
QR.tagihan = {
  status: function (ctx, t) {            // status virtual: Terlambat bila lewat jatuh tempo
    if (t.status === 'Belum Bayar') {
      var o = ctx.db.get('Outlet', t.id_outlet), hari = o ? QR.outlet.hariIni(o, ctx.now()) : '';
      if (t.jatuh_tempo && hari > String(t.jatuh_tempo).slice(0, 10)) return 'Terlambat';
    }
    return t.status;
  },
  dto: function (ctx, t) {
    var o = QR.outlet.info(ctx, t.id_outlet);
    return { id: t.id_tagihan, id_outlet: t.id_outlet, outlet: o.nama || t.id_outlet, periode: t.periode, kode: t.kode, nama: t.nama,
      jumlah_asal: QR.int(t.jumlah_asal), potongan: QR.int(t.potongan), jumlah: QR.int(t.jumlah), alasan_potongan: t.alasan_potongan,
      status: QR.tagihan.status(ctx, t), terbit: String(t.tanggal_terbit || '').slice(0, 10), jatuh_tempo: String(t.jatuh_tempo || '').slice(0, 10), lunas: String(t.tanggal_lunas || '').slice(0, 10) };
  },
  potongan: function (ctx, idOutlet, kode, harga, tgl) {
    var p = ctx.db.all('Potongan').filter(function (x) {
      return x.id_outlet === idOutlet && QR.ya(x.aktif) && (!x.mulai || tgl >= String(x.mulai).slice(0, 10)) && (!x.sampai || tgl <= String(x.sampai).slice(0, 10));
    })[0];
    if (!p) return { nilai: 0, alasan: '' };
    var n = p.tipe === 'Gratis' ? harga : p.tipe === 'Persen' ? Math.round(harga * QR.n(p.nilai) / 100) : QR.int(p.nilai);
    return { nilai: Math.min(harga, n), alasan: p.alasan || p.tipe };
  },
  /* Terbitkan n tagihan berikutnya untuk satu outlet, berurutan setelah tagihan terakhir (dipanggil di dalam kunci). */
  terbitkan: function (ctx, o, n, oleh) {
    var semua = ctx.db.all('Tagihan').filter(function (t) { return t.id_outlet === o.id_outlet && t.status !== 'Batal'; });
    var dasar = String(o.aktif_sampai || '').slice(0, 10), hari = QR.outlet.hariIni(o, ctx.now());
    semua.forEach(function (t) { if (t.status !== 'Lunas' && t.status !== 'Gratis' && String(t.keterangan || '') > dasar) dasar = String(t.keterangan); });
    if (!dasar || dasar < QR.t.tambahHari(hari, -1)) dasar = QR.t.tambahHari(hari, -1);
    var harga = QR.admin.harga(ctx), baru = [], sistem = QR.sekarangStrMaster(ctx);
    for (var i = 0; i < n; i++) {
      var mulai = QR.t.tambahHari(dasar, 1), akhir = QR.t.tambahBulan(dasar, 1), kode = mulai.slice(0, 7);
      if (semua.concat(baru).some(function (t) { return t.kode === kode; })) kode = mulai;            // satu bulan bisa punya dua siklus
      var pot = QR.tagihan.potongan(ctx, o.id_outlet, kode, harga, mulai);
      var id = QR.idBerikut(ctx, 'Tagihan', 'id_tagihan', 'TGH', 5);
      var row = { id_tagihan: id, id_outlet: o.id_outlet, jenis: 'Bulanan', periode: mulai.slice(0, 7), kode: kode,
        nama: 'Langganan QRder ' + QR.tglPendek(mulai) + ' – ' + QR.tglPendek(akhir), jumlah_asal: harga, potongan: pot.nilai, jumlah: harga - pot.nilai,
        alasan_potongan: pot.alasan, status: harga - pot.nilai <= 0 ? 'Gratis' : 'Belum Bayar', tanggal_terbit: sistem, jatuh_tempo: dasar,
        tanggal_lunas: '', diterbitkan_oleh: oleh || 'Sistem', keterangan: akhir };
      ctx.db.insert('Tagihan', [row]); baru.push(row);
      if (row.status === 'Gratis') { ctx.db.update('Outlet', o.id_outlet, { aktif_sampai: akhir }); o = ctx.db.get('Outlet', o.id_outlet); }
      dasar = akhir;
    }
    return baru;
  },
  /* Terbit otomatis: tagihan berikutnya muncul 7 hari sebelum aktif_sampai bila belum ada tagihan terbuka. */
  otomatis: function (ctx, o) {
    var st = QR.outlet.status(ctx, o);
    if (st.manual === 'buka') return false;
    var terbuka = ctx.db.all('Tagihan').some(function (t) { return t.id_outlet === o.id_outlet && (t.status === 'Belum Bayar' || t.status === 'Menunggu Verifikasi'); });
    if (terbuka || (st.kode !== 'terkunci' && st.sisa_hari > 7)) return false;
    QR.tagihan.terbitkan(ctx, o, 1, 'Sistem');
    return true;
  },
  tandaTangan: function (no) { return QR.env.hmac('KW:' + no).slice(0, 10); }
};
QR.sekarangStrMaster = function (ctx) { return QR.t.str(ctx.now(), 'Asia/Jakarta'); };
QR.BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
QR.tglPendek = function (tgl) { tgl = String(tgl || ''); return tgl ? (+tgl.slice(8, 10)) + ' ' + QR.BULAN[+tgl.slice(5, 7) - 1] + ' ' + tgl.slice(0, 4) : ''; };

QR.aksi('billing.list', { peran: ['superadmin'], cache: true }, function (ctx, p) {
  return ctx.db.all('Tagihan').map(function (t) { return QR.tagihan.dto(ctx, t); })
    .filter(function (t) { return (!p.status || t.status === p.status) && (!p.id_outlet || t.id_outlet === p.id_outlet); })
    .sort(function (a, b) { return a.terbit < b.terbit ? 1 : a.terbit > b.terbit ? -1 : (a.id < b.id ? 1 : -1); });
});

QR.aksi('billing.issue', { peran: ['superadmin'], tulis: true }, function (ctx, p) {
  var n = QR.cek.angka(p.jumlah_bulan || 1, 'Jumlah bulan', 1, 12);
  var ids = p.semua ? ctx.db.all('Outlet').map(function (o) { return o.id_outlet; }) : (p.outlets || []);
  if (!ids.length) throw QR.galat('VALIDATION', 'Pilih minimal satu outlet.');
  return ctx.kunci(function () {
    var total = 0;
    ids.forEach(function (id) { var o = ctx.db.get('Outlet', id); if (o) total += QR.tagihan.terbitkan(ctx, o, n, ctx.u.n).length; });
    return { diterbitkan: total };
  });
});

QR.aksi('billing.cancel', { peran: ['superadmin'], tulis: true }, function (ctx, p) {
  return ctx.kunci(function () {
    var t = ctx.db.get('Tagihan', p.id); if (!t) throw QR.galat('NOT_FOUND', 'Tagihan tidak ditemukan.');
    var aktif = ctx.db.all('Pembayaran').some(function (b) { return b.id_tagihan === t.id_tagihan && b.status !== 'Ditolak'; });
    if (aktif || ['Belum Bayar', 'Gratis'].indexOf(t.status) < 0) throw QR.galat('VALIDATION', 'Hanya tagihan yang belum dibayar dan tanpa bukti transfer yang bisa dibatalkan.');
    ctx.db.update('Tagihan', t.id_tagihan, { status: 'Batal', keterangan: 'Batal: ' + QR.bersih(p.alasan, 120) });
    return { ok: true };
  });
});

/* Owner: status langganan + tagihan + riwayat bayar (boleh saat terkunci). */
QR.aksi('sub.status', { peran: ['owner'], bolehTerkunci: true }, function (ctx) {
  var o = ctx.db.get('Outlet', ctx.outlet.id_outlet);
  if (!ctx.db.all('Tagihan').some(function (t) { return t.id_outlet === o.id_outlet && (t.status === 'Belum Bayar' || t.status === 'Menunggu Verifikasi'); })) {
    var st0 = QR.outlet.status(ctx, o);
    if (st0.kode === 'terkunci' || st0.sisa_hari <= 7) ctx.kunci(function () { QR.tagihan.otomatis(ctx, ctx.db.get('Outlet', o.id_outlet)); });
  }
  var tagihan = ctx.db.all('Tagihan').filter(function (t) { return t.id_outlet === o.id_outlet && t.status !== 'Batal'; }).map(function (t) { return QR.tagihan.dto(ctx, t); })
    .sort(function (a, b) { return a.jatuh_tempo < b.jatuh_tempo ? 1 : -1; });
  var bayar = {}; ctx.db.all('Pembayaran').forEach(function (b) {
    if (b.id_outlet !== o.id_outlet) return;
    var g = bayar[b.grup_bayar] = bayar[b.grup_bayar] || { grup: b.grup_bayar, tanggal: String(b.tanggal_bayar).slice(0, 10), status: b.status, jumlah: QR.int(b.jumlah_transfer), no_kwitansi: b.no_kwitansi, catatan: b.catatan, tagihan: [] };
    g.tagihan.push(b.id_tagihan);
  });
  var sys = QR.admin.sistem(ctx);
  return { outlet: QR.dtoOutlet(ctx, o), harga: sys.harga_langganan, info_pembayaran: sys.info_pembayaran, tujuan: sys.tujuan_pembayaran, tagihan: tagihan,
    pembayaran: Object.keys(bayar).map(function (k) { return bayar[k]; }).sort(function (a, b) { return a.tanggal < b.tanggal ? 1 : -1; }) };
});

QR.aksi('billing.submitProof', { peran: ['owner'], tulis: true, bolehTerkunci: true }, function (ctx, p) {
  var ids = (p.ids || []).map(String);
  if (!ids.length) throw QR.galat('VALIDATION', 'Pilih tagihan yang dibayar.');
  var tagihan = ids.map(function (id) { return ctx.db.get('Tagihan', id); });
  var total = 0;
  tagihan.forEach(function (t) {
    if (!t || t.id_outlet !== ctx.outlet.id_outlet) throw QR.galat('FORBIDDEN', 'Tagihan bukan milik outlet ini.');
    if (t.status !== 'Belum Bayar') throw QR.galat('VALIDATION', 'Tagihan ' + t.nama + ' tidak dalam status Belum Bayar.');
    total += QR.int(t.jumlah);
  });
  var transfer = QR.cek.angka(p.jumlah_transfer, 'Jumlah transfer', 1, 1000000000, 'jumlah_transfer');
  if (transfer < total) throw QR.galat('VALIDATION', 'Jumlah transfer kurang dari total tagihan (' + QR.rp(total) + ').', { jumlah_transfer: 'Kurang dari total tagihan.' });
  if (!p.bukti || !p.bukti.base64) throw QR.galat('VALIDATION', 'Unggah foto bukti transfer.', { bukti: 'Wajib diunggah.' });
  var fileId = QR.env.berkas.simpan({ folder: 'bukti', nama: 'Bukti-' + ctx.outlet.id_outlet + '-' + ctx.now(), mime: p.bukti.mime || 'image/jpeg', base64: p.bukti.base64, publik: false });
  return ctx.kunci(function () {
    var grup = null, sisa = transfer, sekarang = QR.sekarangStrMaster(ctx);
    tagihan.sort(function (a, b) { return a.jatuh_tempo < b.jatuh_tempo ? -1 : 1; }).forEach(function (t, i) {
      var cek = ctx.db.get('Tagihan', t.id_tagihan);
      if (cek.status !== 'Belum Bayar') throw QR.galat('CONFLICT', 'Status tagihan berubah. Muat ulang halaman.');
      var id = QR.idBerikut(ctx, 'Pembayaran', 'id_pembayaran', 'PBY', 5);
      if (!grup) grup = id;
      var porsi = i === tagihan.length - 1 ? sisa : QR.int(t.jumlah); sisa -= porsi;    // kelebihan dicatat di tagihan terakhir
      ctx.db.insert('Pembayaran', [{ id_pembayaran: id, id_tagihan: t.id_tagihan, id_outlet: t.id_outlet, jumlah: porsi, jumlah_transfer: transfer,
        metode: QR.bersih(p.metode, 120) || 'Transfer', no_referensi: QR.bersih(p.no_referensi, 60), bukti_file_id: fileId, status: 'Menunggu',
        tanggal_bayar: sekarang, diverifikasi_oleh: '', diverifikasi_pada: '', catatan: QR.bersih(p.catatan, 200), grup_bayar: grup, no_kwitansi: '' }]);
      ctx.db.update('Tagihan', t.id_tagihan, { status: 'Menunggu Verifikasi' });
    });
    return { grup: grup };
  });
});

QR.aksi('billing.pending', { peran: ['superadmin'] }, function (ctx) {
  var g = {};
  ctx.db.all('Pembayaran').forEach(function (b) {
    if (b.status !== 'Menunggu') return;
    var o = ctx.db.get('Outlet', b.id_outlet) || {}, t = ctx.db.get('Tagihan', b.id_tagihan) || {};
    var x = g[b.grup_bayar] = g[b.grup_bayar] || { grup: b.grup_bayar, outlet: o.nama, id_outlet: b.id_outlet, tanggal: b.tanggal_bayar, jumlah_transfer: QR.int(b.jumlah_transfer),
      metode: b.metode, no_referensi: b.no_referensi, catatan: b.catatan, tagihan: [], total_tagihan: 0 };
    x.tagihan.push({ id: t.id_tagihan, nama: t.nama, jumlah: QR.int(t.jumlah) }); x.total_tagihan += QR.int(t.jumlah);
  });
  return Object.keys(g).map(function (k) { return g[k]; }).sort(function (a, b) { return a.tanggal < b.tanggal ? -1 : 1; });
});

/* Bukti transfer disimpan privat di Drive; ditampilkan ke Super admin lewat endpoint ber-RBAC (data URL). */
QR.aksi('billing.proof', { peran: ['superadmin'] }, function (ctx, p) {
  var b = ctx.db.all('Pembayaran').filter(function (x) { return x.grup_bayar === p.grup; })[0];
  if (!b || !b.bukti_file_id) throw QR.galat('NOT_FOUND', 'Bukti tidak ditemukan.');
  return { dataUrl: QR.env.berkas.dataUrl(b.bukti_file_id) };
});

QR.aksi('billing.verify', { peran: ['superadmin'], tulis: true }, function (ctx, p) {
  var terima = !!p.terima, catatan = QR.bersih(p.catatan, 200);
  if (!terima && !catatan) throw QR.galat('VALIDATION', 'Tulis alasan penolakan.', { catatan: 'Wajib diisi saat menolak.' });
  return ctx.kunci(function () {
    var baris = ctx.db.all('Pembayaran').filter(function (b) { return b.grup_bayar === p.grup && b.status === 'Menunggu'; });
    if (!baris.length) throw QR.galat('CONFLICT', 'Bukti ini sudah diproses.');
    var sekarang = QR.sekarangStrMaster(ctx), no = '';
    if (terima) {
      var thn = sekarang.slice(0, 4), maks = 0, re = new RegExp('^KW-' + thn + '-(\\d+)$');
      ctx.db.all('Pembayaran').forEach(function (b) { var m = String(b.no_kwitansi || '').match(re); if (m && +m[1] > maks) maks = +m[1]; });
      no = 'KW-' + thn + '-' + ('00000' + (maks + 1)).slice(-6);
    }
    var o = ctx.db.get('Outlet', baris[0].id_outlet), bulan = 0;
    baris.forEach(function (b) {
      ctx.db.update('Pembayaran', b.id_pembayaran, { status: terima ? 'Terverifikasi' : 'Ditolak', diverifikasi_oleh: ctx.u.n, diverifikasi_pada: sekarang, catatan: catatan || b.catatan, no_kwitansi: no });
      ctx.db.update('Tagihan', b.id_tagihan, terima ? { status: 'Lunas', tanggal_lunas: sekarang } : { status: 'Belum Bayar' });
      bulan++;
    });
    if (terima && o) {        // perpanjang masa aktif: 1 bulan per tagihan lunas, dihitung dari aktif_sampai (atau kemarin bila sudah lewat)
      var kini = QR.outlet.hariIni(o, ctx.now()), dasar = String(o.aktif_sampai || '').slice(0, 10);
      if (!dasar || dasar < QR.t.tambahHari(kini, -1)) dasar = QR.t.tambahHari(kini, -1);
      var baru = QR.t.tambahBulan(dasar, bulan);
      ctx.db.update('Outlet', o.id_outlet, { aktif_sampai: baru, diubah_pada: sekarang });
      ctx.db.append('RiwayatOutlet', [{ waktu: sekarang, tanggal: sekarang.slice(0, 10), id_outlet: o.id_outlet, aksi: 'diperpanjang sampai ' + baru, alasan: 'Pembayaran ' + no, oleh: ctx.u.n }]);
    }
    return { no_kwitansi: no, diterima: terima };
  });
});

QR.aksi('billing.receipt', { peran: ['superadmin', 'owner'], bolehTerkunci: true }, function (ctx, p) {
  var baris = ctx.db.all('Pembayaran').filter(function (b) { return b.grup_bayar === p.grup; });
  if (!baris.length) throw QR.galat('NOT_FOUND', 'Pembayaran tidak ditemukan.');
  if (ctx.u.r === 'owner' && baris[0].id_outlet !== ctx.outlet.id_outlet) throw QR.galat('FORBIDDEN', 'Bukan milik outlet ini.');
  if (baris[0].status !== 'Terverifikasi') throw QR.galat('VALIDATION', 'Kwitansi tersedia setelah pembayaran diverifikasi.');
  var o = QR.outlet.info(ctx, baris[0].id_outlet), no = baris[0].no_kwitansi;
  return { no: no, kode: no + '.' + QR.tagihan.tandaTangan(no), outlet: o.nama, alamat: o.alamat, owner: o.nama_owner, tanggal: String(baris[0].diverifikasi_pada).slice(0, 10),
    metode: baris[0].metode, no_referensi: baris[0].no_referensi, jumlah: QR.int(baris[0].jumlah_transfer), verifikator: baris[0].diverifikasi_oleh,
    rincian: baris.map(function (b) { var t = ctx.db.get('Tagihan', b.id_tagihan) || {}; return { nama: t.nama, jumlah: QR.int(t.jumlah), potongan: QR.int(t.potongan) }; }) };
});

/* Endpoint publik: verifikasi QR kwitansi (identitas disamarkan). */
QR.aksi('kwitansi.verify', { publik: true }, function (ctx, p) {
  var kode = String(p.kode || ''), i = kode.lastIndexOf('.'), no = kode.slice(0, i), sig = kode.slice(i + 1);
  if (i < 0 || !QR.samaAman(QR.tagihan.tandaTangan(no), sig)) return { valid: false };
  var b = ctx.db.all('Pembayaran').filter(function (x) { return x.no_kwitansi === no && x.status === 'Terverifikasi'; });
  if (!b.length) return { valid: false };
  var o = QR.outlet.info(ctx, b[0].id_outlet);
  var samar = String(o.nama || '').split(' ').map(function (w) { return w.charAt(0) + '***'; }).join(' ');
  return { valid: true, no: no, outlet: samar, tanggal: String(b[0].diverifikasi_pada).slice(0, 10), jumlah: QR.int(b[0].jumlah_transfer), jumlah_tagihan: b.length };
});

/* Potongan / promo langganan per outlet */
QR.aksi('discount.list', { peran: ['superadmin'] }, function (ctx) {
  return ctx.db.all('Potongan').map(function (x) { var o = ctx.db.get('Outlet', x.id_outlet) || {}; return { id: x.id_potongan, id_outlet: x.id_outlet, outlet: o.nama, tipe: x.tipe, nilai: QR.n(x.nilai), mulai: x.mulai, sampai: x.sampai, alasan: x.alasan, aktif: QR.ya(x.aktif) }; });
});
QR.aksi('discount.save', { peran: ['superadmin'], tulis: true }, function (ctx, p) {
  if (!ctx.db.get('Outlet', p.id_outlet)) throw QR.galat('VALIDATION', 'Pilih outlet.', { id_outlet: 'Wajib.' });
  var tipe = ['Persen', 'Nominal', 'Gratis'].indexOf(p.tipe) >= 0 ? p.tipe : 'Persen';
  var row = { id_outlet: p.id_outlet, tipe: tipe, nilai: tipe === 'Gratis' ? 0 : QR.cek.angka(p.nilai, 'Nilai', 0, tipe === 'Persen' ? 100 : 100000000),
    mulai: QR.bersih(p.mulai, 10), sampai: QR.bersih(p.sampai, 10), alasan: QR.cek.teks(p.alasan, 'Alasan', 2, 120, 'alasan'), aktif: QR.yn(p.aktif === undefined ? true : p.aktif) };
  return ctx.kunci(function () {
    if (p.id && ctx.db.get('Potongan', p.id)) { ctx.db.update('Potongan', p.id, row); return { id: p.id }; }
    row.id_potongan = QR.idBerikut(ctx, 'Potongan', 'id_potongan', 'POT', 3); row.dibuat_oleh = ctx.u.n; row.dibuat_pada = QR.sekarangStrMaster(ctx);
    ctx.db.insert('Potongan', [row]); return { id: row.id_potongan };
  });
});
