/* QRder — Menu contoh (dipakai saat Super admin mencentang "Isi menu contoh" dan oleh mode demo). Dipanggil di dalam kunci. */
var QR = QR || {};

QR.contoh = {
  KATEGORI: [['KAT-001', 'Kopi', 'coffee'], ['KAT-002', 'Non Kopi', 'cup-soda'], ['KAT-003', 'Makanan', 'utensils'], ['KAT-004', 'Camilan', 'cookie'], ['KAT-005', 'Dessert', 'cake']],
  GRUP: [
    ['GRP-001', 'Ukuran', 'satu', 'Y', 1, [['OPS-0001', 'Regular', 0, 'Y'], ['OPS-0002', 'Large', 5000, 'N']]],
    ['GRP-002', 'Suhu', 'satu', 'Y', 1, [['OPS-0003', 'Iced', 0, 'Y'], ['OPS-0004', 'Hot', 0, 'N']]],
    ['GRP-003', 'Level Gula', 'satu', 'N', 1, [['OPS-0005', 'Normal', 0, 'Y'], ['OPS-0006', 'Less Sugar', 0, 'N'], ['OPS-0007', 'No Sugar', 0, 'N']]],
    ['GRP-004', 'Topping', 'banyak', 'N', 2, [['OPS-0008', 'Extra Shot', 6000, 'N'], ['OPS-0009', 'Oat Milk', 8000, 'N'], ['OPS-0010', 'Boba', 5000, 'N']]],
    ['GRP-005', 'Level Pedas', 'satu', 'Y', 1, [['OPS-0011', 'Tidak Pedas', 0, 'N'], ['OPS-0012', 'Sedang', 0, 'Y'], ['OPS-0013', 'Pedas', 0, 'N']]]
  ],
  /* id, kat, nama, deskripsi, hpp, harga, promo, lacak, stok, label, tag, grup */
  PRODUK: [
    ['PRD-0001', 'KAT-001', 'Cappuccino', 'Espresso dobel dengan susu steamed lembut dan busa tebal di atasnya.', 9000, 28000, '', 'N', 0, 'Best Seller', 'kopi, susu, creamy, panas', 'GRP-001, GRP-002, GRP-004'],
    ['PRD-0002', 'KAT-001', 'Kopi Susu Gula Aren', 'Espresso house blend dipadu susu segar dan gula aren asli.', 8000, 25000, '', 'N', 0, 'Signature', 'kopi, susu, manis, creamy, dingin', 'GRP-001, GRP-003, GRP-004'],
    ['PRD-0003', 'KAT-001', 'Americano', 'Ekstraksi espresso murni dengan air mineral, ringan dan bersih.', 6000, 22000, '', 'N', 0, '', 'kopi, pahit, segar', 'GRP-001, GRP-002'],
    ['PRD-0004', 'KAT-001', 'Caramel Macchiato', 'Susu vanila, espresso, dan saus karamel yang meleleh di atasnya.', 10000, 32000, '', 'N', 0, 'Favorit', 'kopi, manis, creamy, susu', 'GRP-001, GRP-002'],
    ['PRD-0005', 'KAT-002', 'Matcha Latte', 'Bubuk matcha Uji Jepang autentik berpadu susu segar.', 11000, 35000, 30000, 'N', 0, 'Promo', 'matcha, non-kopi, creamy, susu', 'GRP-001, GRP-002, GRP-003'],
    ['PRD-0006', 'KAT-002', 'Es Lemon Tea', 'Seduhan teh hitam aromatik dengan perasan lemon segar.', 4000, 20000, '', 'N', 0, 'Baru', 'teh, asam, segar, dingin, non-kopi', 'GRP-003'],
    ['PRD-0007', 'KAT-002', 'Signature Chocolate', 'Cokelat Belgia pekat dengan susu, manis dan lembut.', 9000, 30000, '', 'N', 0, '', 'cokelat, manis, creamy, non-kopi, susu', 'GRP-001, GRP-002'],
    ['PRD-0008', 'KAT-002', 'Lychee Tea', 'Teh melati dingin dengan buah leci utuh, segar dan wangi.', 5000, 24000, '', 'N', 0, '', 'teh, buah, segar, dingin, non-kopi, manis', 'GRP-003'],
    ['PRD-0009', 'KAT-003', 'Nasi Goreng Senja', 'Nasi goreng kampung, telur mata sapi, ayam suwir, dan kerupuk.', 12000, 35000, '', 'Y', 25, 'Best Seller', 'gurih, porsi-berat, pedas', 'GRP-005'],
    ['PRD-0010', 'KAT-003', 'Mie Goreng Jawa', 'Mie goreng bumbu jawa dengan sayur dan bakso, gurih manis.', 11000, 32000, '', 'Y', 20, '', 'gurih, porsi-berat, manis', 'GRP-005'],
    ['PRD-0011', 'KAT-003', 'Chicken Rice Bowl', 'Ayam crispy saus teriyaki di atas nasi hangat dan salad.', 13000, 38000, '', 'Y', 15, 'Baru', 'gurih, porsi-berat, renyah', ''],
    ['PRD-0012', 'KAT-004', 'Croissant Butter', 'Pastry renyah berlapis dengan mentega Prancis.', 8000, 24000, '', 'Y', 12, '', 'camilan, renyah, gurih, teman-kerja, sarapan', ''],
    ['PRD-0013', 'KAT-004', 'Kentang Goreng', 'Kentang goreng renyah dengan saus sambal dan mayones.', 6000, 22000, '', 'Y', 30, '', 'camilan, renyah, gurih, untuk-berbagi, teman-kerja', ''],
    ['PRD-0014', 'KAT-004', 'Pisang Goreng Keju', 'Pisang kepok goreng dengan parutan keju dan susu kental manis.', 5000, 20000, '', 'Y', 20, 'Favorit', 'camilan, manis, untuk-berbagi', ''],
    ['PRD-0015', 'KAT-005', 'Tiramisu Klasik', 'Lapisan savoiardi, kopi, dan krim mascarpone yang lembut.', 12000, 34000, '', 'Y', 10, 'Signature', 'penutup, manis, lembut, creamy, kopi', ''],
    ['PRD-0016', 'KAT-005', 'Banana Walnut Muffin', 'Muffin pisang lembut dengan taburan kenari panggang.', 6000, 22000, '', 'Y', 0, '', 'penutup, manis, lembut, camilan', '']
  ],
  isiMenu: function (ctx) {
    var now = QR.sekarangStr(ctx);
    ctx.db.insert('Kategori', QR.contoh.KATEGORI.map(function (k, i) { return { id_kategori: k[0], nama: k[1], ikon: k[2], urutan: i + 1, aktif: 'Y' }; }));
    var opsi = [];
    ctx.db.insert('GrupAddOn', QR.contoh.GRUP.map(function (g, i) {
      g[5].forEach(function (o, j) { opsi.push({ id_opsi: o[0], id_grup: g[0], nama: o[1], harga_tambahan: o[2], bawaan: o[3], urutan: j + 1, aktif: 'Y' }); });
      return { id_grup: g[0], nama: g[1], tipe: g[2], wajib: g[3], maks_pilihan: g[4], urutan: i + 1, aktif: 'Y' };
    }));
    ctx.db.insert('OpsiAddOn', opsi);
    ctx.db.insert('Produk', QR.contoh.PRODUK.map(function (p, i) {
      return { id_produk: p[0], id_kategori: p[1], nama: p[2], deskripsi: p[3], foto_file_id: '', hpp: p[4], harga_jual: p[5], harga_promo: p[6], promo_mulai: '', promo_selesai: '',
        lacak_stok: p[7], stok: p[8], stok_minimum: p[7] === 'Y' ? 5 : 0, status: p[7] === 'Y' && p[8] <= 0 ? 'habis' : 'aktif', label: p[9], tag_ai: p[10], grup_addon: p[11],
        urutan: i + 1, diubah_pada: now, diubah_oleh: 'Sistem' };
    }));
    ['Meja 01', 'Meja 02', 'Meja 03', 'Meja 04', 'Meja 05', 'Meja 06'].forEach(function (n, i) { QR.meja.buat(ctx, n, i < 4 ? 'Indoor' : 'Outdoor'); });
    QR.naikkanKatalog(ctx);
  }
};
