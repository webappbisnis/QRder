/* QRder — Login, sesi, boot, dan pengelolaan pengguna outlet (Owner/Kasir/Dapur). Super admin ada di tab master Admin. */
var QR = QR || {};

QR.auth = {
  MAKS_GAGAL: 5, KUNCI_MENIT: 15,
  hash: function (sandi, salt) { return QR.env.hashSandi(String(sandi), String(salt)); },
  buatHash: function (sandi) { var salt = QR.env.uuid(); return { salt: salt, hash: QR.auth.hash(sandi, salt) }; },
  menuPeran: function (peran) {
    if (peran === 'superadmin') return ['admin-outlet', 'admin-tagihan'];
    if (peran === 'owner') return ['dashboard', 'kasir', 'dapur', 'laporan', 'produk', 'kustomisasi', 'asisten', 'meja', 'pengguna', 'langganan', 'pengaturan'];
    if (peran === 'kasir') return ['kasir', 'manual', 'riwayat', 'dapur', 'habis', 'printer'];
    return ['dapur', 'habis'];
  }
};

/* ------------------------------------------------------------------ login */
QR.aksi('auth.login', { publik: true, tulis: true }, function (ctx, p) {
  var uname = String(p.username || '').trim().toLowerCase(), sandi = String(p.sandi || '');
  if (!uname || !sandi) throw QR.galat('VALIDATION', 'Isi username dan sandi/PIN.');
  var now = ctx.now(), jenis, row, outlet = null, idx = null;

  var adm = ctx.db.all('Admin').filter(function (a) { return String(a.username).toLowerCase() === uname; })[0];
  if (adm) { jenis = 'Admin'; row = adm; }
  else {
    idx = ctx.db.get('IndeksPengguna', uname);
    if (!idx) throw QR.galat('LOGIN_GAGAL', 'Username atau sandi salah.');
    outlet = ctx.db.get('Outlet', idx.id_outlet);
    if (!outlet) throw QR.galat('LOGIN_GAGAL', 'Outlet akun ini tidak ditemukan.');
    QR.outlet.pakai(ctx, outlet);
    row = ctx.db.get('Pengguna', idx.id_pengguna);
    if (!row) throw QR.galat('LOGIN_GAGAL', 'Username atau sandi salah.');
    jenis = 'Pengguna';
  }
  var pk = jenis === 'Admin' ? row.id_admin : row.id_pengguna;
  var peran = jenis === 'Admin' ? 'superadmin' : row.peran;
  if (!QR.ya(row.aktif)) throw QR.galat('LOGIN_GAGAL', 'Akun ini sudah dinonaktifkan. Hubungi owner.');
  var kunciSampai = QR.n(row.terkunci_sampai);
  if (kunciSampai > now) throw QR.galat('AKUN_TERKUNCI', 'Akun terkunci selama ' + Math.ceil((kunciSampai - now) / 60000) + ' menit karena terlalu banyak percobaan gagal.');
  if ((peran === 'kasir' || peran === 'dapur') && !/^\d{6}$/.test(sandi)) throw QR.galat('VALIDATION', 'PIN harus 6 digit angka.');

  var cocok = QR.samaAman(QR.auth.hash(sandi, row.salt), row.hash);   // hash dihitung di luar kunci
  if (!cocok) {
    var gagal = QR.int(row.gagal_login) + 1, sisa = QR.auth.MAKS_GAGAL - gagal;
    ctx.kunci(function () {
      var patch = { gagal_login: sisa <= 0 ? 0 : gagal };
      if (sisa <= 0) patch.terkunci_sampai = now + QR.auth.KUNCI_MENIT * 60000;
      ctx.db.update(jenis, pk, patch);
    });
    if (sisa <= 0) throw QR.galat('AKUN_TERKUNCI', 'Akun terkunci selama 15 menit karena 5 kali gagal.');
    throw QR.galat('LOGIN_GAGAL', (peran === 'kasir' || peran === 'dapur' ? 'PIN salah.' : 'Username atau sandi salah.') + ' Sisa ' + sisa + ' percobaan.', { sisa: sisa });
  }
  if (outlet) {
    var st = QR.outlet.status(ctx, outlet);
    if (st.kode === 'terkunci' && peran !== 'owner') throw QR.galat('OUTLET_TERKUNCI', 'Outlet sedang terkunci. Hubungi owner outlet.');
  }
  ctx.kunci(function () { ctx.db.update(jenis, pk, { gagal_login: 0, terkunci_sampai: '', login_terakhir: QR.t.str(now, outlet ? outlet.zona_waktu : 'Asia/Jakarta') }); });
  var u = { u: pk, r: peran, o: outlet ? outlet.id_outlet : '', n: row.nama };
  return { token: QR.sesi.buat(u), me: { id: pk, nama: row.nama, peran: peran, username: uname, outlet: u.o } };
});

/* ------------------------------------------------------------------ boot: satu panggilan untuk seluruh kerangka */
QR.aksi('auth.boot', { peran: ['superadmin', 'owner', 'kasir', 'dapur'], bolehTerkunci: true }, function (ctx) {
  var u = ctx.u, me = { id: u.u, nama: u.n, peran: u.r, outlet: u.o };
  if (u.r === 'superadmin') {
    return { me: me, menu: QR.auth.menuPeran('superadmin'), ringkasan: QR.admin.ringkasan(ctx), sistem: QR.admin.sistem(ctx), server_versi: QR.VERSI };
  }
  var o = ctx.outlet, s = QR.set(ctx), st = ctx.status;
  if (st.kode !== 'terkunci') QR.tugas.harianBila(ctx);       // cadangan bila pemicu malam belum berjalan
  var hasil = {
    me: me,
    menu: st.kode === 'terkunci' ? ['langganan'] : QR.auth.menuPeran(u.r),
    outlet: { id: o.id_outlet, nama: s.nama_usaha || o.nama, alamat: s.alamat || o.alamat, telepon: s.telepon || o.telepon, logo: QR.urlFoto(s.logo_file_id, 200), status: st },
    set: QR.menu.setStaf(ctx),
    sistem: { harga: QR.admin.harga(ctx), nama_layanan: 'QRder' },
    server_versi: QR.VERSI
  };
  if (st.kode === 'terkunci') return hasil;
  hasil.katalog = QR.menu.katalog(ctx, { staf: true, hpp: u.r === 'owner' });
  hasil.meja = ctx.db.all('Meja').filter(function (m) { return QR.ya(m.aktif); }).map(function (m) { return { id: m.id_meja, nama: m.nama, area: m.area }; });
  if (u.r === 'owner') {
    hasil.ai_peringatan = QR.ai.peringatanKuota(ctx);
    hasil.punya_pin_owner = !!QR.env.prop('PINOWNER_' + o.id_outlet);
  }
  return hasil;
});

QR.aksi('auth.gantiSandi', { peran: ['superadmin', 'owner', 'kasir', 'dapur'], tulis: true, bolehTerkunci: true }, function (ctx, p) {
  var admin = ctx.u.r === 'superadmin', tabel = admin ? 'Admin' : 'Pengguna', row = ctx.db.get(tabel, ctx.u.u);
  if (!row) throw QR.galat('NOT_FOUND', 'Akun tidak ditemukan.');
  if (!QR.samaAman(QR.auth.hash(p.lama, row.salt), row.hash)) throw QR.galat('VALIDATION', 'Sandi/PIN lama salah.', { lama: 'Tidak cocok.' });
  var baru = (ctx.u.r === 'kasir' || ctx.u.r === 'dapur') ? QR.cek.pin(p.baru) : QR.cek.sandi(p.baru);
  var h = QR.auth.buatHash(baru);
  ctx.kunci(function () { ctx.db.update(tabel, ctx.u.u, { hash: h.hash, salt: h.salt }); });
  QR.sesi.cabut(ctx.u.u);
  return { token: QR.sesi.buat({ u: ctx.u.u, r: ctx.u.r, o: ctx.u.o, n: ctx.u.n }) };
});

/* ------------------------------------------------------------------ pengguna outlet (Owner) */
QR.aksi('user.list', { peran: ['owner'], cache: true }, function (ctx) {
  return ctx.db.all('Pengguna').map(function (r) {
    return { id: r.id_pengguna, nama: r.nama, username: r.username, peran: r.peran, aktif: QR.ya(r.aktif), login_terakhir: r.login_terakhir || '', terkunci: QR.n(r.terkunci_sampai) > ctx.now() };
  });
});

QR.usernameDipakai = function (ctx, uname, kecualiId) {
  var idx = ctx.db.get('IndeksPengguna', uname);
  if (idx && idx.id_pengguna !== kecualiId) return true;
  return ctx.db.all('Admin').some(function (a) { return String(a.username).toLowerCase() === uname; });
};

QR.aksi('user.save', { peran: ['owner'], tulis: true }, function (ctx, p) {
  var nama = QR.cek.teks(p.nama, 'Nama', 2, 60, 'nama'), uname = QR.cek.username(p.username);
  var peran = p.peran === 'dapur' ? 'dapur' : 'kasir';
  var lama = p.id ? ctx.db.get('Pengguna', p.id) : null;
  if (p.id && !lama) throw QR.galat('NOT_FOUND', 'Pengguna tidak ditemukan.');
  if (lama && lama.peran === 'owner') peran = 'owner';
  var pin = null;
  if (!lama || p.pin) pin = lama && lama.peran === 'owner' ? QR.cek.sandi(p.pin) : QR.cek.pin(p.pin);
  var h = pin ? QR.auth.buatHash(pin) : null;
  var id = ctx.kunci(function () {
    if (QR.usernameDipakai(ctx, uname, lama ? lama.id_pengguna : null)) throw QR.galat('VALIDATION', 'Username sudah dipakai.', { username: 'Sudah dipakai, pilih yang lain.' });
    var aktif = p.aktif === undefined ? 'Y' : QR.yn(p.aktif);
    if (lama) {
      if (lama.peran === 'owner') aktif = 'Y';
      var patch = { nama: nama, username: uname, aktif: aktif };
      if (h) { patch.hash = h.hash; patch.salt = h.salt; patch.gagal_login = 0; patch.terkunci_sampai = ''; }
      ctx.db.update('Pengguna', lama.id_pengguna, patch);
      if (lama.username !== uname) {
        ctx.db.remove('IndeksPengguna', lama.username);
        ctx.db.insert('IndeksPengguna', [{ username: uname, id_outlet: ctx.outlet.id_outlet, id_pengguna: lama.id_pengguna, peran: lama.peran }]);
      }
      return lama.id_pengguna;
    }
    var idb = QR.idBerikut(ctx, 'Pengguna', 'id_pengguna', 'USR', 3);
    ctx.db.insert('Pengguna', [{ id_pengguna: idb, nama: nama, username: uname, peran: peran, hash: h.hash, salt: h.salt, aktif: aktif, gagal_login: 0, terkunci_sampai: '', login_terakhir: '' }]);
    ctx.db.insert('IndeksPengguna', [{ username: uname, id_outlet: ctx.outlet.id_outlet, id_pengguna: idb, peran: peran }]);
    QR.catat(ctx, 'ubah_pengguna', idb, null, { nama: nama, username: uname, peran: peran });
    return idb;
  });
  if (lama && (h || p.aktif === false || p.aktif === 'N')) QR.sesi.cabut(lama.id_pengguna);
  return { id: id };
});

/* PIN otorisasi owner (dipakai kasir untuk membatalkan pesanan yang sudah lunas). Disimpan sebagai hash di Script Properties. */
QR.aksi('owner.setPin', { peran: ['owner'], tulis: true }, function (ctx, p) {
  var row = ctx.db.get('Pengguna', ctx.u.u);
  if (!row || !QR.samaAman(QR.auth.hash(p.sandi, row.salt), row.hash)) throw QR.galat('VALIDATION', 'Sandi owner salah.', { sandi: 'Tidak cocok.' });
  var pin = QR.cek.pin(p.pin), salt = QR.env.uuid();
  QR.env.setProp('PINOWNER_' + ctx.outlet.id_outlet, salt + ':' + QR.auth.hash(pin, salt));
  ctx.kunci(function () { QR.catat(ctx, 'ubah_pengaturan', 'pin_owner', null, { pin: 'diganti' }); });
  return { ok: true };
});
QR.cekPinOwner = function (ctx, pin) {
  var v = String(QR.env.prop('PINOWNER_' + ctx.outlet.id_outlet) || ''), i = v.indexOf(':');
  if (i < 0) throw QR.galat('PIN_BELUM_ADA', 'Owner belum mengatur PIN otorisasi. Minta owner mengaturnya di Pengaturan → Keamanan.');
  var kunci = 'pin_gagal_' + ctx.outlet.id_outlet, gagal = QR.n(QR.env.cache.get(kunci));
  if (gagal >= 5) throw QR.galat('AKUN_TERKUNCI', 'Terlalu banyak PIN salah. Coba lagi 15 menit lagi.');
  if (!QR.samaAman(QR.auth.hash(String(pin || ''), v.slice(0, i)), v.slice(i + 1))) {
    QR.env.cache.put(kunci, String(gagal + 1), 900);
    throw QR.galat('PIN_SALAH', 'PIN owner salah.', { pin: 'PIN salah.' });
  }
  return true;
};
