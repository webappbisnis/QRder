/* QRder — Skema database Google Sheets.
 * master:true  → tab di spreadsheet MASTER (satu untuk seluruh sistem).
 * master:false → tab di spreadsheet milik tiap OUTLET (dibuat saat outlet baru).
 * log:true     → tabel hanya-tambah (tidak dimuat utuh ke memori; dibaca per rentang tanggal lewat kolom `tanggal`).
 * Server membaca kolom berdasarkan NAMA header, jadi urutan kolom aman diubah. Kolom baru cukup ditambahkan di sini
 * lalu jalankan setup()/perbaikiSkema() — header yang belum ada ditambahkan di ujung kanan.
 */
var QR = QR || {};
QR.SKEMA = {
  /* ===================== MASTER ===================== */
  Outlet: { master: true, pk: 'id_outlet', kolom: ['id_outlet', 'nama', 'alamat', 'telepon', 'nama_owner', 'username_owner', 'id_owner',
    'spreadsheet_id', 'folder_id', 'zona_waktu', 'status_manual', 'alasan_manual', 'masa_coba_sampai', 'aktif_sampai', 'dibuat_pada', 'diubah_pada'] },
  Admin: { master: true, pk: 'id_admin', kolom: ['id_admin', 'nama', 'username', 'hash', 'salt', 'aktif', 'gagal_login', 'terkunci_sampai', 'login_terakhir'] },
  IndeksPengguna: { master: true, pk: 'username', kolom: ['username', 'id_outlet', 'id_pengguna', 'peran'] },
  IndeksMeja: { master: true, pk: 'token', kolom: ['token', 'id_outlet', 'id_meja'] },
  Tagihan: { master: true, pk: 'id_tagihan', kolom: ['id_tagihan', 'id_outlet', 'jenis', 'periode', 'kode', 'nama', 'jumlah_asal', 'potongan', 'jumlah',
    'alasan_potongan', 'status', 'tanggal_terbit', 'jatuh_tempo', 'tanggal_lunas', 'diterbitkan_oleh', 'keterangan'] },
  Pembayaran: { master: true, pk: 'id_pembayaran', kolom: ['id_pembayaran', 'id_tagihan', 'id_outlet', 'jumlah', 'jumlah_transfer', 'metode', 'no_referensi',
    'bukti_file_id', 'status', 'tanggal_bayar', 'diverifikasi_oleh', 'diverifikasi_pada', 'catatan', 'grup_bayar', 'no_kwitansi'] },
  Potongan: { master: true, pk: 'id_potongan', kolom: ['id_potongan', 'id_outlet', 'tipe', 'nilai', 'mulai', 'sampai', 'alasan', 'aktif', 'dibuat_oleh', 'dibuat_pada'] },
  RiwayatOutlet: { master: true, log: true, kolom: ['waktu', 'tanggal', 'id_outlet', 'aksi', 'alasan', 'oleh'] },
  PengaturanSistem: { master: true, pk: 'kunci', kolom: ['kunci', 'nilai'] },

  /* ===================== PER OUTLET ===================== */
  Pengaturan: { pk: 'kunci', kolom: ['kunci', 'nilai'] },
  Kategori: { pk: 'id_kategori', kolom: ['id_kategori', 'nama', 'ikon', 'urutan', 'aktif'] },
  Produk: { pk: 'id_produk', kolom: ['id_produk', 'id_kategori', 'nama', 'deskripsi', 'foto_file_id', 'hpp', 'harga_jual', 'harga_promo', 'promo_mulai', 'promo_selesai',
    'lacak_stok', 'stok', 'stok_minimum', 'status', 'label', 'tag_ai', 'grup_addon', 'urutan', 'diubah_pada', 'diubah_oleh'] },
  GrupAddOn: { pk: 'id_grup', kolom: ['id_grup', 'nama', 'tipe', 'wajib', 'maks_pilihan', 'urutan', 'aktif'] },
  OpsiAddOn: { pk: 'id_opsi', kolom: ['id_opsi', 'id_grup', 'nama', 'harga_tambahan', 'bawaan', 'urutan', 'aktif'] },
  Meja: { pk: 'id_meja', kolom: ['id_meja', 'nama', 'area', 'token', 'aktif', 'dibuat_pada'] },
  Pengguna: { pk: 'id_pengguna', kolom: ['id_pengguna', 'nama', 'username', 'peran', 'hash', 'salt', 'aktif', 'gagal_login', 'terkunci_sampai', 'login_terakhir'] },
  Pesanan: { pk: 'id_pesanan', kolom: ['id_pesanan', 'tanggal', 'no_pesanan', 'id_meja', 'nama_meja', 'jenis', 'sumber', 'nama_pelanggan', 'status',
    'waktu_masuk', 'waktu_bayar', 'waktu_proses', 'waktu_siap', 'waktu_selesai', 'subtotal', 'diskon', 'alasan_diskon', 'ppn', 'service', 'total',
    'metode_bayar', 'uang_diterima', 'kembalian', 'no_referensi', 'id_kasir', 'nama_kasir', 'catatan_pesanan', 'revisi', 'alasan_batal', 'jumlah_cetak', 'kunci_idem'] },
  DetailPesanan: { pk: 'id_detail', kolom: ['id_detail', 'id_pesanan', 'tanggal', 'id_produk', 'nama_produk', 'id_kategori', 'harga_satuan', 'hpp_satuan', 'addon', 'harga_addon',
    'qty', 'catatan_item', 'subtotal', 'sumber_item', 'status_item'] },
  /* Satu baris per halaman bayar yang dibuka di payment gateway outlet (lihat bayar.js). */
  BayarOnline: { pk: 'id_bayar', kolom: ['id_bayar', 'id_pesanan', 'no_pesanan', 'tanggal', 'penyedia', 'mode', 'jumlah', 'status', 'id_luar', 'id_trx', 'url', 'kedaluwarsa', 'dibuat_pada', 'selesai_pada', 'kanal', 'keterangan'] },
  ArsipPesanan: { log: true, kolom: null },        // kolom = sama dengan Pesanan
  ArsipDetail: { log: true, kolom: null },         // kolom = sama dengan DetailPesanan
  MutasiStok: { log: true, kolom: ['waktu', 'tanggal', 'id_produk', 'nama_produk', 'jenis', 'qty', 'stok_akhir', 'referensi', 'oleh', 'keterangan'] },
  RekapHarian: { pk: 'tanggal', kolom: ['tanggal', 'jumlah_transaksi', 'omzet_bersih', 'total_hpp', 'laba_kotor', 'ppn', 'service', 'per_produk', 'per_kategori',
    'per_jam', 'per_metode', 'jumlah_batal', 'jumlah_kedaluwarsa', 'ai_permintaan', 'ai_item_terjual', 'dihitung_pada'] },
  LogAI: { log: true, kolom: ['waktu', 'tanggal', 'id_meja', 'teks', 'hasil', 'sumber', 'model', 'durasi_ms', 'status'] },
  LogAktivitas: { log: true, kolom: ['waktu', 'tanggal', 'id_pengguna', 'nama', 'aksi', 'referensi', 'sebelum', 'sesudah'] }
};
QR.SKEMA.ArsipPesanan.kolom = QR.SKEMA.Pesanan.kolom;
QR.SKEMA.ArsipDetail.kolom = QR.SKEMA.DetailPesanan.kolom;

/* Kolom yang wajib berformat teks (@) agar tidak diubah otomatis oleh Sheets (tanggal, nomor, kode berawalan nol). */
QR.KOLOM_TEKS = ['tanggal', 'waktu', 'waktu_masuk', 'waktu_bayar', 'waktu_proses', 'waktu_siap', 'waktu_selesai', 'dibuat_pada', 'diubah_pada', 'login_terakhir',
  'terkunci_sampai', 'promo_mulai', 'promo_selesai', 'masa_coba_sampai', 'aktif_sampai', 'tanggal_terbit', 'jatuh_tempo', 'tanggal_lunas', 'tanggal_bayar',
  'diverifikasi_pada', 'selesai_pada', 'id_luar', 'id_trx', 'periode', 'no_pesanan', 'jam_buka', 'jam_tutup', 'telepon', 'token', 'nilai', 'no_referensi', 'username', 'kode', 'mulai', 'sampai', 'dihitung_pada'];

QR.tabelMaster = function (t) { return !!(QR.SKEMA[t] && QR.SKEMA[t].master); };

/* Status pesanan */
QR.ST = { MENUNGGU: 'menunggu_bayar', LUNAS: 'lunas', PROSES: 'diproses', SIAP: 'siap', ANTAR: 'diantar', BATAL: 'batal', KEDALUWARSA: 'kedaluwarsa' };
QR.ST_LABEL = { menunggu_bayar: 'Menunggu bayar', lunas: 'Lunas', diproses: 'Diproses', siap: 'Siap', diantar: 'Diantar', batal: 'Batal', kedaluwarsa: 'Kedaluwarsa' };
QR.ST_TRANSAKSI = { lunas: 1, diproses: 1, siap: 1, diantar: 1 };      // dihitung sebagai transaksi di laporan
QR.ST_AKTIF = { menunggu_bayar: 1, lunas: 1, diproses: 1, siap: 1 };   // tampil di layar kasir/dapur

QR.LABEL_PRODUK = ['Best Seller', 'Signature', 'Promo', 'Baru', 'Pedas', 'Favorit'];
QR.TAG_AI = {
  Rasa: ['manis', 'asam', 'gurih', 'pedas', 'pahit'],
  Tekstur: ['creamy', 'renyah', 'lembut', 'berkuah', 'segar'],
  Suhu: ['dingin', 'panas'],
  Jenis: ['kopi', 'non-kopi', 'teh', 'susu', 'cokelat', 'buah', 'matcha'],
  Porsi: ['camilan', 'porsi-ringan', 'porsi-berat', 'untuk-berbagi'],
  Momen: ['sarapan', 'teman-kerja', 'penutup'],
  Diet: ['vegetarian', 'rendah-gula']
};
QR.TEMPLATE = [
  { id: 'modern-cafe', nama: 'Modern Cafe', ket: 'Kartu putih, foto besar, pil ukuran. Persis referensi.' },
  { id: 'minimalist', nama: 'Minimalist', ket: 'Daftar satu kolom, foto bulat kecil, banyak ruang.' },
  { id: 'premium', nama: 'Premium Restaurant', ket: 'Latar arang, aksen emas, foto 16:9, serif.' },
  { id: 'colorful', nama: 'Colorful', ket: 'Blok kategori pastel, tombol + besar, ceria.' },
  { id: 'classic', nama: 'Classic Dining', ket: 'Buku menu cetak dengan garis titik.' },
  { id: 'grid', nama: 'Grid Commerce', ket: 'Grid padat ala marketplace, badge diskon.' },
  { id: 'editorial', nama: 'Editorial', ket: 'Tata letak majalah, hero Signature.' }
];
QR.FONT = { inter: 'Inter', poppins: 'Poppins', nunito: 'Nunito', playfair: 'Playfair Display', lora: 'Lora', fraunces: 'Fraunces' };
