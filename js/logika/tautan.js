/* QRder — Link menu untuk bio (Instagram, TikTok, WhatsApp): alamat pendek yang hanya MENAMPILKAN menu, tanpa meja dan tanpa pemesanan.
 * Alamat disimpan di data pusat (PengaturanSistem, kunci "slug:<alamat>" → id_outlet) supaya unik untuk semua outlet.
 * Alamat lama tetap milik outlet itu setelah diganti, jadi link yang sudah tersebar tidak mati dan tidak bisa diambil outlet lain.
 */
var QR = QR || {};

QR.tautan = {
  AWAL: 'slug:', MAKS: 10,
  LARANG: ('admin api app apps asset assets auth bantuan billing blog css daftar dapur demo docs favicon font fonts foto functions help home icon icons image images img index index-html info js kasir ' +
    'kebijakan kontak kwitansi laporan login logo manifest masuk menu meja offline order owner pesan pesanan public qr qrder robots root sitemap static staf status storage superadmin support sw syarat test tes uji www').split(' '),
  rapi: function (s) {
    return String(s || '').toLowerCase().replace(/[àáâãä]/g, 'a').replace(/[èéêë]/g, 'e').replace(/[ìíîï]/g, 'i').replace(/[òóôõö]/g, 'o').replace(/[ùúûü]/g, 'u').replace(/ñ/g, 'n').replace(/ç/g, 'c')
      .replace(/&/g, ' dan ').replace(/['’`.]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30).replace(/-+$/, '');
  },
  sah: function (s) { return /^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/.test(s) && s.indexOf('--') < 0; },
  pemilik: function (ctx, slug) { var r = ctx.db.get('PengaturanSistem', QR.tautan.AWAL + slug); return r ? String(r.nilai) : ''; },
  milik: function (ctx, id) { return ctx.db.all('PengaturanSistem').filter(function (r) { return String(r.kunci).indexOf(QR.tautan.AWAL) === 0 && String(r.nilai) === id; }); },
  bebas: function (ctx, slug) { var o = QR.tautan.pemilik(ctx, slug); return QR.tautan.LARANG.indexOf(slug) < 0 && (!o || o === ctx.outlet.id_outlet); },
  /* Usul alamat dari nama usaha; diberi angka bila sudah dipakai outlet lain. */
  saran: function (ctx) {
    var d = QR.tautan.rapi(QR.set(ctx).nama_usaha || ctx.outlet.nama); if (d.length < 3) d = ('menu-' + d).replace(/-+$/, '');
    for (var i = 1; i < 100; i++) { var s = i === 1 ? d : d.slice(0, 27).replace(/-+$/, '') + '-' + i; if (QR.tautan.sah(s) && QR.tautan.bebas(ctx, s)) return s; }
    return '';
  },
  info: function (ctx) { var s = QR.set(ctx); return { slug: s.link_menu || '', aktif: !!s.link_menu && QR.ya(s.link_menu_aktif), saran: s.link_menu ? '' : QR.tautan.saran(ctx) }; }
};

QR.aksi('link.save', { peran: ['owner'], tulis: true }, function (ctx, p) {
  var slug = p.slug === undefined ? QR.set(ctx).link_menu : QR.tautan.rapi(p.slug), aktif = p.aktif === undefined ? true : QR.ya(p.aktif);
  if (!QR.tautan.sah(slug)) throw QR.galat('VALIDATION', 'Alamat link 3–30 karakter: huruf, angka, dan tanda hubung.', { slug: '3–30 karakter, contoh: kopi-senja.' });
  return ctx.kunci(function () {
    var id = ctx.outlet.id_outlet, s = QR.set(ctx);
    if (!QR.tautan.bebas(ctx, slug)) throw QR.galat('VALIDATION', 'Alamat "' + slug + '" sudah dipakai. Coba yang lain.', { slug: 'Sudah dipakai.' });
    if (!QR.tautan.pemilik(ctx, slug)) {
      if (QR.tautan.milik(ctx, id).length >= QR.tautan.MAKS) throw QR.galat('BATAS', 'Alamat link sudah diganti ' + QR.tautan.MAKS + ' kali. Pakai salah satu alamat lama.', { slug: 'Batas ganti alamat tercapai.' });
      ctx.db.insert('PengaturanSistem', [{ kunci: QR.tautan.AWAL + slug, nilai: id }]);
    }
    QR.catat(ctx, 'ubah_pengaturan', 'link_menu', { slug: s.link_menu, aktif: s.link_menu_aktif }, { slug: slug, aktif: aktif });
    QR.simpanSet(ctx, { link_menu: slug, link_menu_aktif: aktif ? 'Y' : 'N' });
    return QR.tautan.info(ctx);
  });
});

/* Menu publik tanpa meja. Tidak memuat token meja, dan tidak ada aksi pemesanan yang bisa dipakai dari sini. */
QR.aksi('menu.publik', { publik: true }, function (ctx, p) {
  var slug = String(p.s || '').toLowerCase().slice(0, 40), id = QR.tautan.sah(slug) ? QR.tautan.pemilik(ctx, slug) : '', o = id ? ctx.db.get('Outlet', id) : null;
  if (!o) throw QR.galat('LINK_TIDAK_BERLAKU', 'Link menu ini tidak ditemukan.');
  QR.outlet.pakai(ctx, o);
  var s = QR.set(ctx), nama = s.nama_usaha || o.nama;
  if (QR.outlet.status(ctx, o).kode === 'terkunci' || !QR.ya(s.link_menu_aktif)) return { terkunci: true, outlet: { nama: nama } };
  var res = { katalog_versi: s.katalog_versi, lihat: true, buka: QR.menu.buka(ctx), sekarang: ctx.now() };
  if (p.v && QR.n(p.v) === s.katalog_versi) { res.sama = true; return res; }
  var paket = QR.menu.paket(ctx, false);
  Object.keys(paket).forEach(function (k) { res[k] = paket[k]; });
  res.ai = { aktif: false };
  return res;
});
