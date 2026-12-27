/* QRder — Logika inti (dipakai bersama oleh server GAS dan mode demo peramban).
 * Berkas ini TIDAK boleh memakai API khusus GAS (SpreadsheetApp, Utilities, …) atau khusus peramban (window, document).
 * Semua akses luar lewat QR.env yang dipasang adaptor: Kode server (Inti.gs/Db.gs) atau demo (js/demo.js).
 */
var QR = QR || {};
QR.VERSI = '2.4.0';                 // naikkan bersama ?v= di index.html & VERSI di sw.js; dipakai untuk mendeteksi server yang tertinggal
QR.A = QR.A || {};

/* ------------------------------------------------------------------ registry aksi
 * opsi: { peran:[...], publik:bool, tulis:bool, cache:bool, bolehTerkunci:bool }
 */
QR.aksi = function (nama, opsi, fn) { opsi.fn = fn; QR.A[nama] = opsi; };

QR.galat = function (code, message, fields) {
  var e = new Error(message); e.code = code; if (fields) e.fields = fields; return e;
};

/* Menjalankan satu aksi. Mengembalikan { ok, data } atau { ok:false, error:{code,message,fields} }. */
QR.jalankan = function (req) {
  var a = QR.A[req.action];
  try {
    if (!a) throw QR.galat('NOT_FOUND', 'Aksi tidak dikenal: ' + req.action);
    var ctx = QR.konteks(req, a);
    var data = a.fn(ctx, req.payload || {});
    var res = { ok: true, data: data === undefined ? null : data };
    if (ctx.tokenBaru) res.tokenBaru = ctx.tokenBaru;
    return res;
  } catch (e) {
    if (!e.code && QR.env && QR.env.log) QR.env.log('ERROR ' + req.action + ': ' + (e.stack || e.message));
    return { ok: false, error: {
      code: e.code || 'SERVER',
      message: e.code ? e.message : 'Terjadi kesalahan di server. ' + String(e.message || '').slice(0, 160),
      fields: e.fields || null
    } };
  }
};

/* Konteks permintaan: sesi, RBAC, outlet aktif, status kunci outlet. */
QR.konteks = function (req, a) {
  var ctx = QR.ctxSistem(); ctx.req = req;
  if (a.publik) return ctx;
  var u = QR.sesi.verifikasi(req.token);
  if (!u) throw QR.galat('AUTH_REQUIRED', 'Sesi berakhir. Silakan masuk kembali.');
  if (a.peran && a.peran.indexOf(u.r) < 0) throw QR.galat('FORBIDDEN', 'Anda tidak memiliki akses ke fitur ini.');
  ctx.u = u;
  if (u.r !== 'superadmin') {
    var o = ctx.db.get('Outlet', u.o);
    if (!o) throw QR.galat('AUTH_REQUIRED', 'Outlet tidak ditemukan. Silakan masuk kembali.');
    QR.outlet.pakai(ctx, o);
    var st = QR.outlet.status(ctx, o);
    ctx.status = st;
    if (st.kode === 'terkunci' && !(a.bolehTerkunci && u.r === 'owner')) {
      throw QR.galat('OUTLET_TERKUNCI', u.r === 'owner'
        ? 'Outlet sedang terkunci. Buka menu Langganan untuk memperpanjang.'
        : 'Outlet sedang terkunci. Hubungi owner outlet.');
    }
  }
  var umur = ctx.now() - u.i;
  if (umur > QR.sesi.JAM * 1800000) ctx.tokenBaru = QR.sesi.buat(u);   // sliding session: lewat separuh masa berlaku
  return ctx;
};

/* Konteks tanpa pengguna (pemicu terjadwal, tugas sistem). */
QR.ctxSistem = function () {
  var env = QR.env, ctx = { env: env, db: env.db, u: null, outlet: null, req: null, tokenBaru: null, _set: null };
  ctx.kunci = function (fn) { return env.kunci(function () { ctx._set = null; return fn(); }); };   // baca ulang pengaturan terbaru di dalam kunci
  ctx.now = function () { return env.now().getTime(); };
  return ctx;
};

/* ------------------------------------------------------------------ sesi HMAC (tanpa penyimpanan) */
QR.sesi = {
  JAM: 12,
  buat: function (u) {
    var now = QR.env.now().getTime();
    var p = { u: u.u, r: u.r, o: u.o || '', n: u.n || '', i: now, x: now + QR.sesi.JAM * 3600000 };
    var body = QR.env.b64e(JSON.stringify(p));
    return body + '.' + QR.env.hmac(body);
  },
  verifikasi: function (t) {
    try {
      var parts = String(t || '').split('.');
      if (parts.length !== 2 || !QR.samaAman(QR.env.hmac(parts[0]), parts[1])) return null;
      var p = JSON.parse(QR.env.b64d(parts[0]));
      if (!p.x || p.x < QR.env.now().getTime()) return null;
      var rev = Number(QR.env.prop('REV_' + p.u) || 0);
      if (rev && p.i < rev) return null;                      // sesi dicabut (sandi diganti / akun dinonaktifkan)
      return p;
    } catch (e) { return null; }
  },
  cabut: function (idPengguna) { QR.env.setProp('REV_' + idPengguna, String(QR.env.now().getTime())); }
};

QR.samaAman = function (a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  var r = 0; for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
};
QR.samarkan = function (v) { v = String(v || ''); return !v ? '' : v.length <= 8 ? '••••••' : v.slice(0, 4) + '••••••••' + v.slice(-4); };

/* ------------------------------------------------------------------ waktu (zona Indonesia tanpa DST, murni) */
QR.ZONA = { 'Asia/Jakarta': 7, 'Asia/Makassar': 8, 'Asia/Jayapura': 9 };
function qrP2_(n) { return (n < 10 ? '0' : '') + n; }
QR.t = {
  off: function (z) { return (QR.ZONA[z] || 7) * 3600000; },
  str: function (ms, z) {
    var d = new Date(ms + QR.t.off(z));
    return d.getUTCFullYear() + '-' + qrP2_(d.getUTCMonth() + 1) + '-' + qrP2_(d.getUTCDate()) + ' ' +
      qrP2_(d.getUTCHours()) + ':' + qrP2_(d.getUTCMinutes()) + ':' + qrP2_(d.getUTCSeconds());
  },
  ms: function (s, z) {
    if (!s) return 0;
    var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
    if (!m) return 0;
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) - QR.t.off(z);
  },
  hari: function (ms, z) { return QR.t.str(ms, z).slice(0, 10); },
  jam: function (ms, z) { return QR.t.str(ms, z).slice(11, 16); },
  tambahHari: function (tgl, n) {
    var d = new Date(Date.UTC(+tgl.slice(0, 4), +tgl.slice(5, 7) - 1, +tgl.slice(8, 10)) + n * 86400000);
    return d.getUTCFullYear() + '-' + qrP2_(d.getUTCMonth() + 1) + '-' + qrP2_(d.getUTCDate());
  },
  tambahBulan: function (tgl, n) {
    var y = +tgl.slice(0, 4), m = +tgl.slice(5, 7) - 1 + n, d = +tgl.slice(8, 10);
    y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    var maks = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return y + '-' + qrP2_(m + 1) + '-' + qrP2_(Math.min(d, maks));
  },
  selisihHari: function (a, b) { return Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86400000); },
  dow: function (tgl) { var w = new Date(Date.UTC(+tgl.slice(0, 4), +tgl.slice(5, 7) - 1, +tgl.slice(8, 10))).getUTCDay(); return (w + 6) % 7; }, // 0 = Senin
  menit: function (hhmm) { var m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})/); return m ? (+m[1]) * 60 + (+m[2]) : -1; }
};

/* ------------------------------------------------------------------ angka, teks, validasi */
QR.n = function (v) { var x = Number(v); return isFinite(x) ? x : 0; };
QR.int = function (v) { return Math.round(QR.n(v)); };
QR.yn = function (v) { return v === true || v === 'Y' || v === 'y' || v === 1 || v === '1' || v === 'true' ? 'Y' : 'N'; };
QR.ya = function (v) { return QR.yn(v) === 'Y'; };
QR.json = function (v, def) {
  if (v && typeof v === 'object') return v;
  if (v === '' || v === null || v === undefined) return def;
  try { return JSON.parse(v); } catch (e) { return def; }
};
QR.daftar = function (v) {          // "a, b, c" atau JSON array → array teks
  if (Array.isArray(v)) return v.map(String).filter(Boolean);
  var s = String(v || '').trim(); if (!s) return [];
  if (s.charAt(0) === '[') return QR.json(s, []).map(String);
  return s.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
};
QR.rp = function (n) { return 'Rp' + QR.int(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
QR.bersih = function (s, maks) { return String(s === null || s === undefined ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, maks || 500); };

QR.cek = {
  teks: function (v, label, min, max, kolom) {
    var s = QR.bersih(v, 2000);
    if (s.length < (min || 0)) throw QR.galat('VALIDATION', min > 1 ? label + ' minimal ' + min + ' karakter.' : label + ' wajib diisi.', kolom ? qrKolom_(kolom, label + ' wajib diisi.') : null);
    if (max && s.length > max) throw QR.galat('VALIDATION', label + ' maksimal ' + max + ' karakter.', kolom ? qrKolom_(kolom, 'Maksimal ' + max + ' karakter.') : null);
    return s;
  },
  angka: function (v, label, min, max, kolom) {
    if (v === '' || v === null || v === undefined || !isFinite(Number(v))) throw QR.galat('VALIDATION', label + ' harus berupa angka.', kolom ? qrKolom_(kolom, 'Harus angka.') : null);
    var x = Math.round(Number(v));
    if (min !== undefined && min !== null && x < min) throw QR.galat('VALIDATION', label + ' minimal ' + min + '.', kolom ? qrKolom_(kolom, 'Minimal ' + min + '.') : null);
    if (max !== undefined && max !== null && x > max) throw QR.galat('VALIDATION', label + ' maksimal ' + max + '.', kolom ? qrKolom_(kolom, 'Maksimal ' + max + '.') : null);
    return x;
  },
  pin: function (v) { var s = String(v || ''); if (!/^\d{6}$/.test(s)) throw QR.galat('VALIDATION', 'PIN harus 6 digit angka.', { pin: 'PIN harus 6 digit angka.' }); return s; },
  sandi: function (v) { var s = String(v || ''); if (s.length < 8) throw QR.galat('VALIDATION', 'Sandi minimal 8 karakter.', { sandi: 'Minimal 8 karakter.' }); return s; },
  username: function (v) {
    var s = String(v || '').trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,30}$/.test(s)) throw QR.galat('VALIDATION', 'Username 3–30 karakter: huruf kecil, angka, titik, garis bawah, atau tanda hubung.', { username: 'Format username tidak valid.' });
    return s;
  }
};
function qrKolom_(k, m) { var o = {}; o[k] = m; return o; }

/* ID berurutan: PREFIX-0001 (dicari dari nilai terbesar di tabel; dipanggil di dalam kunci). */
QR.idBerikut = function (ctx, tabel, kolom, prefix, lebar) {
  var maks = 0, re = new RegExp('^' + prefix + '-(\\d+)$');
  ctx.db.all(tabel).forEach(function (r) { var m = String(r[kolom] || '').match(re); if (m && +m[1] > maks) maks = +m[1]; });
  var s = String(maks + 1); while (s.length < lebar) s = '0' + s;
  return prefix + '-' + s;
};
QR.tokenAcak = function (n) { return QR.env.acak(n || 12); };

/* ------------------------------------------------------------------ pengaturan outlet (tab Pengaturan, kunci–nilai) */
QR.DEF_SET = {
  nama_usaha: '', alamat: '', telepon: '', logo_file_id: '', zona_waktu: 'Asia/Jakarta',
  ppn_persen: 0, service_persen: 0, harga_termasuk_pajak: 'N', prefix_no_pesanan: '',
  jam_buka: '08:00', jam_tutup: '22:00', pesan_di_luar_jam: 'Y',
  maks_pesanan_terbuka_per_meja: 3, jeda_kirim_detik: 30, batas_bayar_menit: 30, diskon_maks_persen_kasir: 10,
  struk_lebar_mm: 58, struk_header: '', struk_footer: 'Terima kasih!', struk_qris_file_id: '', struk_template: '', struk_wa_mode: 'kasir',
  email_rekap: '', rekap_email_aktif: 'N',
  tema_draf: '', tema_terbit: '', tema_riwayat: '[]', katalog_versi: 1,
  ai_aktif: 'N', ai_penyedia: '', ai_nama: 'Asisten QRder', ai_avatar_file_id: '',
  ai_sapaan: 'Hai! Lagi pengen yang kayak gimana hari ini?',
  ai_contoh_pertanyaan: '["Lagi galau, pengen yang manis","Capek, pengen yang dingin segar","Bukan kopi tapi creamy","Budget Rp30.000"]',
  ai_gaya_bahasa: 'santai', ai_produk_prioritas: '[]', ai_produk_dikecualikan: '[]',
  ai_batas_per_meja: 10, ai_batas_per_menit: 10, ai_batas_harian: 500,
  bayar_online: 'N', bayar_kasir: 'Y', bayar_penyedia: '', bayar_mode: '', bayar_pernah: 'N', alamat_app: '',
  link_menu: '', link_menu_aktif: 'N',
  arsip_terakhir: ''
};
QR.TEMA_BAWAAN = {
  template: 'modern-cafe', warna_aksen: '#F5903D', font: 'inter', logo_file_id: '', banner_file_id: '',
  sudut: 'bulat', tampilkan_deskripsi: true, ukuran_foto: 'sedang', teks_sambutan: ''
};
/* Rapikan tema dari pengguna (dipakai server saat menyimpan dan Studio di browser untuk membandingkan draf). */
QR.cekTema = function (t) {
  t = t || {};
  var ids = QR.TEMPLATE.map(function (x) { return x.id; });
  return {
    template: ids.indexOf(t.template) >= 0 ? t.template : 'modern-cafe',
    warna_aksen: /^#[0-9a-fA-F]{6}$/.test(t.warna_aksen || '') ? t.warna_aksen.toUpperCase() : '#F5903D',
    font: QR.FONT[t.font] ? t.font : 'inter',
    logo_file_id: QR.bersih(t.logo_file_id, 200), banner_file_id: QR.bersih(t.banner_file_id, 200),
    sudut: t.sudut === 'tegas' ? 'tegas' : 'bulat', tampilkan_deskripsi: t.tampilkan_deskripsi !== false,
    ukuran_foto: ['kecil', 'sedang', 'besar'].indexOf(t.ukuran_foto) >= 0 ? t.ukuran_foto : 'sedang',
    teks_sambutan: QR.bersih(t.teks_sambutan, 120)
  };
};
QR.set = function (ctx) {
  if (ctx._set) return ctx._set;
  var s = {}; Object.keys(QR.DEF_SET).forEach(function (k) { s[k] = QR.DEF_SET[k]; });
  ctx.db.all('Pengaturan').forEach(function (r) { if (r.kunci) s[r.kunci] = r.nilai === undefined ? '' : r.nilai; });
  ['ppn_persen', 'service_persen', 'maks_pesanan_terbuka_per_meja', 'jeda_kirim_detik', 'batas_bayar_menit', 'diskon_maks_persen_kasir',
    'struk_lebar_mm', 'katalog_versi', 'ai_batas_per_meja', 'ai_batas_per_menit', 'ai_batas_harian'].forEach(function (k) { s[k] = QR.n(s[k]); });
  ctx._set = s; return s;
};
/* Simpan beberapa pengaturan (dipanggil di dalam kunci). */
QR.simpanSet = function (ctx, obj) {
  var ada = {}; ctx.db.all('Pengaturan').forEach(function (r) { ada[r.kunci] = 1; });
  var baru = [];
  Object.keys(obj).forEach(function (k) {
    var v = obj[k]; if (v && typeof v === 'object') v = JSON.stringify(v);
    if (ada[k]) ctx.db.update('Pengaturan', k, { nilai: v }); else baru.push({ kunci: k, nilai: v });
  });
  if (baru.length) ctx.db.insert('Pengaturan', baru);
  ctx._set = null;
};
QR.naikkanKatalog = function (ctx) { QR.simpanSet(ctx, { katalog_versi: QR.set(ctx).katalog_versi + 1 }); };
QR.zona = function (ctx) { return QR.set(ctx).zona_waktu || 'Asia/Jakarta'; };
QR.sekarangStr = function (ctx) { return QR.t.str(ctx.now(), QR.zona(ctx)); };
QR.hariIni = function (ctx) { return QR.t.hari(ctx.now(), QR.zona(ctx)); };

/* Foto menu disimpan dua ukuran: ..._b.webp (800×600) dan ..._k.webp (480×360). Drive membuat ukuran lain sendiri lewat sz=w. */
QR.ukuranFoto = function (url, lebar) {
  if (!lebar || /^data:/.test(url)) return url;
  if (/^https:\/\/drive\.google\.com\/thumbnail/.test(url)) return url.replace(/([?&]sz=w)\d+/, '$1' + lebar);
  return lebar <= 480 ? url.replace(/_b(\.\w+)$/, '_k$1') : url;
};
/* URL foto dari ID berkas Drive (atau data URL / URL penuh untuk mode demo). */
QR.urlFoto = function (id, lebar) {
  if (!id) return '';
  if (/^(https?:|data:)/.test(id)) return QR.ukuranFoto(id, lebar);
  return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w' + (lebar || 800);
};

/* ------------------------------------------------------------------ log aktivitas staf */
QR.catat = function (ctx, aksi, referensi, sebelum, sesudah) {
  ctx.db.append('LogAktivitas', [{
    waktu: QR.sekarangStr(ctx), tanggal: QR.hariIni(ctx), id_pengguna: ctx.u ? ctx.u.u : '', nama: ctx.u ? ctx.u.n : '',
    aksi: aksi, referensi: referensi || '', sebelum: sebelum ? JSON.stringify(sebelum).slice(0, 2000) : '', sesudah: sesudah ? JSON.stringify(sesudah).slice(0, 2000) : ''
  }]);
};

/* Normalisasi teks (huruf kecil, spasi & tanda baca dirapikan) — untuk kunci cache AI & pencarian. */
QR.normal = function (s) { return String(s || '').toLowerCase().replace(/[^a-z0-9à-ÿ\s]/g, ' ').replace(/\s+/g, ' ').trim(); };

QR.aksi('ping', { publik: true }, function () { return { versi: QR.VERSI }; });
