/* QRder — Rekomendasi cadangan tanpa AI (PRD §5.8.5).
 * Dijalankan di server (AI nonaktif, key belum ada, batas tercapai, semua penyedia AI gagal, hasil < 3) DAN di HP pelanggan
 * (server belum menjawab 14 detik atau gagal seketika). Hanya memakai katalog yang tersedia.
 */
var QR = QR || {};

QR.aiCadangan = {
  PETA: [
    [/galau|sedih|bete|sumpek|stres|stress|patah hati|mood|manis|sweet/, ['manis']],
    [/capek|capai|haus|gerah|kepanasan|panas banget|lelah|segar|seger|dingin|adem|es\b|iced/, ['dingin', 'segar']],
    [/lapar|laper|kenyang|makan berat|nasi|porsi besar|belum makan/, ['porsi-berat']],
    [/ngemil|camil|cemil|snack|kerja|nugas|wfc|meeting|laptop/, ['camilan', 'teman-kerja']],
    [/(tidak|nggak|gak|ga|enggak|bukan|ndak|tanpa) ?(suka )?kopi|non ?kopi|no coffee/, ['non-kopi']],
    [/creamy|krimi|susu|milky|milk/, ['creamy', 'susu']],
    [/pedas|pedes|spicy|cabe|cabai/, ['pedas']],
    [/\bkopi\b|ngopi|espresso|kafein|ngantuk|melek|coffee/, ['kopi']],
    [/\bteh\b|\btea\b/, ['teh']], [/cokelat|coklat|choco/, ['cokelat']], [/matcha|green tea/, ['matcha']], [/buah|fruit|\bjus\b|juice/, ['buah']],
    [/sarapan|pagi|breakfast/, ['sarapan']], [/penutup|dessert|pencuci mulut|kue|cake/, ['penutup']],
    [/berdua|rame|ramai|berbagi|sharing|share|bareng/, ['untuk-berbagi']],
    [/hangat|anget|minuman panas|\bhot\b/, ['panas']], [/vegetarian|vegan|tanpa daging/, ['vegetarian']],
    [/diet|rendah gula|less sugar|sehat|gak manis|tidak manis/, ['rendah-gula']],
    [/gurih|asin|savory/, ['gurih']], [/renyah|crispy|kriuk|garing/, ['renyah']], [/asam|kecut|lemon/, ['asam']], [/pahit|strong|kuat|bold/, ['pahit']],
    [/ringan|light|dikit/, ['porsi-ringan']], [/lembut|soft/, ['lembut']], [/kuah|soup|sup\b/, ['berkuah']]
  ],
  LUAR: /wifi|wi-fi|password|sandi|toilet|wc\b|parkir|komplain|keluhan|lama banget|kecewa|alamat|jam buka|kasir|nomor hp|politik|cuaca/,

  budget: function (teks) {
    var s = String(teks || '').toLowerCase().replace(/rp\.?\s?/g, 'rp');
    var m = s.match(/(\d+(?:[.,]\d+)?)\s*(rb|ribu|k)\b/);
    if (m) return Math.round(parseFloat(m[1].replace(',', '.')) * 1000);
    m = s.match(/rp(\d{1,3}(?:[.,]\d{3})+|\d{4,7})/);
    if (m) return parseInt(m[1].replace(/[.,]/g, ''), 10);
    m = s.match(/(?:budget|bujet|maks|max|di bawah|dibawah|kurang dari)\D{0,6}(\d{1,3}(?:[.,]\d{3})+|\d{4,7})/);
    if (m) return parseInt(m[1].replace(/[.,]/g, ''), 10);
    return 0;
  },

  tag: function (teks) {
    var s = QR.normal(teks), t = [];
    QR.aiCadangan.PETA.forEach(function (x) { if (x[0].test(s)) x[1].forEach(function (g) { if (t.indexOf(g) < 0) t.push(g); }); });
    if (t.indexOf('non-kopi') >= 0) t = t.filter(function (g) { return g !== 'kopi'; });
    return t;
  },

  /* opsi: { prioritas:[id], dikecualikan:[id], tgl, maks, jumlah } → { pesan_pembuka, rekomendasi:[{id_produk, alasan}], budget_terdeteksi, di_luar_topik } */
  jalankan: function (katalog, teks, opsi) {
    opsi = opsi || {};
    var s = QR.normal(teks), luar = QR.aiCadangan.LUAR.test(s) && QR.aiCadangan.tag(teks).length === 0;
    if (luar) return { pesan_pembuka: 'Aku cuma bisa bantu soal menu ya. Untuk hal lain, silakan tanya kasir.', rekomendasi: [], budget_terdeteksi: 0, di_luar_topik: true };
    var tags = QR.aiCadangan.tag(teks), budget = QR.aiCadangan.budget(teks);
    var prio = opsi.prioritas || [], kecuali = opsi.dikecualikan || [], tgl = opsi.tgl || '';
    var katNama = {}; (katalog.kategori || []).forEach(function (k) { katNama[k.id] = QR.normal(k.nama); });
    var mauMakan = /\bmakan(an)?\b|lapar|laper/.test(s), mauMinum = /\bminum(an)?\b|haus/.test(s);
    var kandidat = (katalog.produk || []).filter(function (p) {
      if (p.status !== 'aktif' || kecuali.indexOf(p.id) >= 0) return false;
      if (budget && QR.harga.efektif(p, tgl) > budget) return false;
      return true;
    }).map(function (p) {
      var cocok = (p.tag || []).filter(function (g) { return tags.indexOf(g) >= 0; });
      var skor = cocok.length * 3, kn = katNama[p.kat] || '';
      if (kn && s.indexOf(kn) >= 0) skor += 4;
      if (mauMakan && /makan|snack|camil|dessert|roti|kue|pastry/.test(kn)) skor += 3;
      if (mauMinum && /kopi|minum|teh|jus|non/.test(kn)) skor += 2;
      if (mauMakan && /kopi|minum|teh|jus|non/.test(kn) && !mauMinum) skor -= 3;
      if ((p.label || []).indexOf('Signature') >= 0 || (p.label || []).indexOf('Best Seller') >= 0) skor += 1;
      if (prio.indexOf(p.id) >= 0) skor += 2;
      return { p: p, skor: skor, cocok: cocok };
    }).sort(function (a, b) { return b.skor - a.skor || (a.p.urutan || 0) - (b.p.urutan || 0); });
    var maks = opsi.maks || 5, ada = tags.length > 0;
    var pilih = kandidat.filter(function (x) { return !ada || x.skor > 0; }).slice(0, maks);
    if (pilih.length < 3) kandidat.forEach(function (x) { if (pilih.length < 3 && pilih.indexOf(x) < 0) pilih.push(x); });
    var rek = pilih.map(function (x) { return { id_produk: x.p.id, alasan: QR.aiCadangan.alasan(x) }; });
    var pembuka = budget ? 'Ini pilihan yang pas di bawah ' + QR.rp(budget) + ':'
      : ada ? 'Ini pilihan yang paling cocok dengan keinginanmu:' : 'Ini beberapa menu favorit yang bisa kamu coba:';
    if (!rek.length) pembuka = budget ? 'Maaf, belum ada menu tersedia di bawah ' + QR.rp(budget) + '. Coba naikkan budget sedikit ya.' : 'Maaf, menu sedang tidak tersedia. Silakan tanya kasir ya.';
    return { pesan_pembuka: pembuka, rekomendasi: rek, budget_terdeteksi: budget, di_luar_topik: false };
  },

  alasan: function (x) {
    var p = x.p, c = x.cocok.slice(0, 3);
    if (c.length) {
      var t = c.map(function (g) { return g.replace(/-/g, ' '); });
      var kal = t.length > 1 ? t.slice(0, -1).join(', ') + ' dan ' + t[t.length - 1] : t[0];
      return (kal.charAt(0).toUpperCase() + kal.slice(1) + ', sesuai yang kamu cari.').slice(0, 140);
    }
    if ((p.label || []).indexOf('Signature') >= 0) return 'Menu andalan di sini, wajib dicoba.';
    if ((p.label || []).indexOf('Best Seller') >= 0) return 'Paling sering dipesan pelanggan lain.';
    var d = String(p.desk || '').split(/[.!]/)[0];
    return d ? d.slice(0, 120) + '.' : 'Tersedia hari ini dan cocok untuk dicoba.';
  }
};
