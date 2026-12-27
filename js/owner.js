/* QRder — panel Owner (1/2): Dashboard, Laporan & Unduh, Status Langganan (QRder Billing), Pengguna, Pengaturan outlet.
 * Grafik digambar sebagai SVG buatan sendiri (tanpa pustaka chart). */
(function (W) {
  'use strict';
  /* ------------------------------------------------------------------ grafik SVG */
  var tip = null;
  function tooltip(e, teks) { if (!tip) { tip = document.createElement('div'); tip.className = 'tip'; document.body.appendChild(tip); } tip.textContent = teks; tip.style.left = (e.clientX + 12) + 'px'; tip.style.top = (e.clientY - 34) + 'px'; tip.hidden = false; }
  function tutupTip() { if (tip) tip.hidden = true; }
  document.addEventListener('mousemove', function (e) { var t = e.target.closest && e.target.closest('[data-tip]'); if (t) tooltip(e, t.getAttribute('data-tip')); else tutupTip(); });
  W.Grafik = {
    area: function (data) {
      var w = 640, h = 220, pl = 52, pr = 12, pt = 12, pb = 28, n = data.length;
      var maks = Math.max(1, Math.max.apply(null, data.map(function (d) { return Math.max(d.omzet, d.lalu || 0); }))) * 1.1;
      var x = function (i) { return pl + (n <= 1 ? (w - pl - pr) / 2 : i * (w - pl - pr) / (n - 1)); }, y = function (v) { return pt + (h - pt - pb) * (1 - v / maks); };
      var garis = function (k) { return data.map(function (d, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(d[k] || 0).toFixed(1); }).join(''); };
      var grid = [0, .25, .5, .75, 1].map(function (f) { var v = maks * f / 1.1; return '<line x1="' + pl + '" x2="' + (w - pr) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#F0DCCB"/><text x="' + (pl - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + rpPendek(v) + '</text>'; }).join('');
      var langkah = Math.ceil(n / 8), lbl = data.map(function (d, i) { if (i % langkah && i !== n - 1) return ''; var t = d.label.length === 10 ? (n > 8 ? (+d.label.slice(8, 10)) + ' ' + BULAN[+d.label.slice(5, 7) - 1] : namaHari(d.label)) : BULAN[+d.label.slice(5, 7) - 1] + ' ' + d.label.slice(2, 4); return '<text x="' + x(i) + '" y="' + (h - 8) + '" text-anchor="middle">' + t + '</text>'; }).join('');
      var titik = data.map(function (d, i) { return '<circle cx="' + x(i) + '" cy="' + y(d.omzet) + '" r="' + (n > 40 ? 0 : 3.5) + '" fill="#fff" stroke="#F5903D" stroke-width="2"/><rect x="' + (x(i) - (w - pl - pr) / n / 2) + '" y="' + pt + '" width="' + Math.max(4, (w - pl - pr) / n) + '" height="' + (h - pt - pb) + '" fill="transparent" data-tip="' + esc((d.label.length === 10 ? tgl(d.label) : d.label) + ': ' + rp(d.omzet) + ' · ' + d.transaksi + ' transaksi' + (d.lalu !== undefined ? ' (lalu ' + rp(d.lalu) + ')' : '')) + '"/>'; }).join('');
      return '<div class="grafik"><svg viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="Grafik tren penjualan"><defs><linearGradient id="gArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F5903D" stop-opacity=".28"/><stop offset="1" stop-color="#F5903D" stop-opacity="0"/></linearGradient></defs>' + grid +
        (data.some(function (d) { return d.lalu; }) ? '<path d="' + garis('lalu') + '" fill="none" stroke="#EBC6A6" stroke-width="2" stroke-dasharray="5 5"/>' : '') +
        '<path d="' + garis('omzet') + 'L' + x(n - 1) + ',' + y(0) + 'L' + x(0) + ',' + y(0) + 'Z" fill="url(#gArea)"/><path d="' + garis('omzet') + '" fill="none" stroke="#F5903D" stroke-width="2.5" stroke-linejoin="round"/>' + titik + lbl + '</svg></div>';
    },
    barH: function (list, nilai, label, warna) {
      var maks = Math.max(1, Math.max.apply(null, list.map(nilai)));
      return '<div class="col" style="gap:12px">' + list.map(function (d, i) {
        return '<div><div class="row antara kecil"><span class="tebal trunc">' + label(d) + '</span><span class="tnum">' + (d._teks || angka(nilai(d))) + '</span></div><div class="bar-h" data-tip="' + esc(label(d).replace(/<[^>]+>/g, '') + ': ' + (d._teks || angka(nilai(d)))) + '"><i style="width:' + (nilai(d) / maks * 100).toFixed(1) + '%;background:' + (warna ? warna(i) : i % 2 ? '#9A6340' : '#F5903D') + '"></i></div></div>';
      }).join('') + '</div>';
    }
  };
  var WARNA_BAR = ['#9A6340', '#F5903D', '#84522F', '#F7AE6E', '#C98B5E', '#E8782A', '#B98864'];

  /* ------------------------------------------------------------------ DASHBOARD */
  var PERIODE = [['hari', 'Hari Ini'], ['kemarin', 'Kemarin'], ['7', '7 Hari'], ['30', '30 Hari'], ['bulan', 'Bulan Ini'], ['bulanlalu', 'Bulan Lalu'], ['kustom', 'Kustom']];
  function filterPeriode(f) {
    return '<div class="chips" role="tablist" aria-label="Periode">' + PERIODE.map(function (p) { return '<button class="chip kecil' + (f.periode === p[0] ? ' on' : '') + '" data-per="' + p[0] + '">' + p[1] + '</button>'; }).join('') + '</div>' +
      (f.periode === 'kustom' ? '<div class="row" style="margin-top:10px"><input class="input" type="date" name="dari" value="' + (f.dari || '') + '" style="width:auto"><span>–</span><input class="input" type="date" name="sampai" value="' + (f.sampai || '') + '" style="width:auto"></div>' : '');
  }
  Router.daftar('dashboard', {
    judul: 'Dashboard', peran: ['owner'],
    muat: function () { var f = HST.dash || { periode: '7' }; return [['dash.data', { periode: f.periode, dari: f.dari, sampai: f.sampai }]]; },
    render: function (ctx) {
      var f = HST.dash = HST.dash || { periode: '7' }, self = this;
      return Q('dash.data', { periode: f.periode, dari: f.dari, sampai: f.sampai }).then(function (d) {
        if (ctx.basi()) return;
        var k = d.kartu, ubah = function (v) { return '<span class="ubah ' + (v >= 0 ? 'naik' : 'turun') + '">' + (v >= 0 ? '▲' : '▼') + ' ' + Math.abs(v).toString().replace('.', ',') + '%</span> <span class="kecil muted">vs periode lalu</span>'; };
        var maksHeat = Math.max(1, Math.max.apply(null, d.heatmap.map(function (r) { return Math.max.apply(null, r); })));
        var warnaHeat = function (v) { if (!v) return '#FEF3EA'; var t = v / maksHeat; return 'rgba(232,120,42,' + (0.15 + t * 0.85).toFixed(2) + ')'; };
        var totMet = d.metode.reduce(function (n, x) { return n + x.qty; }, 0) || 1, METN = { tunai: 'Tunai', qris: 'QRIS', edc: 'Debit', transfer: 'Transfer', online: 'Online' }, WM = ['#F5903D', '#9A6340', '#D9BFA6', '#3B6FB6'];
        ctx.el.innerHTML = kepala('Dashboard', 'Halo, ' + esc(Sesi.me.nama) + ' — ringkasan ' + esc(Sesi.boot.outlet.nama), '<button class="btn btn-secondary btn-ikon" data-segar aria-label="Segarkan">' + ik('segar', 18) + '</button>') +
          (d.peringatan_ai ? '<div class="banner warn" style="margin-bottom:16px">' + ik('peringatan', 18) + '<span class="grow">Beberapa pertanyaan pelanggan dalam 1 jam terakhir tidak terjawab AI. Tambahkan penyedia AI lain supaya asisten selalu menjawab.</span><a class="btn btn-secondary btn-sm" href="#/asisten">Atur Asisten</a></div>' : '') +
          '<div style="margin-bottom:16px">' + filterPeriode(f) + '<p class="kecil muted" style="margin-top:8px">' + tgl(d.periode.dari) + (d.periode.dari !== d.periode.sampai ? ' – ' + tgl(d.periode.sampai) : '') + '</p></div>' +
          '<div class="grid4"><div class="stat"><span class="muted">Omzet Bersih</span><span class="nilai">' + rp(k.omzet) + '</span><div>' + ubah(k.banding.omzet) + '</div></div>' +
          '<div class="stat"><span class="muted">Transaksi</span><span class="nilai">' + angka(k.transaksi) + '</span><div>' + ubah(k.banding.transaksi) + '</div></div>' +
          '<div class="stat"><span class="muted">Rata-rata Transaksi</span><span class="nilai">' + rp(k.rata) + '</span><div>' + ubah(k.banding.rata) + '</div></div>' +
          '<div class="stat"><span class="muted">Laba Kotor</span><span class="nilai">' + rp(k.laba) + '</span><div><span class="badge bd-ok">Margin ' + k.margin + '%</span> ' + ubah(k.banding.laba) + '</div></div></div>' +
          (!k.transaksi ? '<div class="note" style="margin-top:16px">' + ik('info', 18) + 'Belum ada transaksi di periode ini.</div>' : '') +
          '<div style="display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:16px;margin-top:16px" class="dash-r1"><div class="card"><div class="card-h"><div><h2>Tren Penjualan</h2><p>Omzet per ' + (d.tren.length && d.tren[0].label.length === 7 ? 'bulan' : 'hari') + '</p></div><span class="kecil"><b style="color:#F5903D">━</b> Periode ini <b style="color:#EBC6A6">┅</b> Periode lalu</span></div>' + Grafik.area(d.tren) + '</div>' +
          '<div class="card"><div class="card-h"><div><h2>Penjualan per Kategori</h2><p>Kontribusi omzet</p></div></div>' + (d.kategori.length ? Grafik.barH(d.kategori.map(function (x) { x._teks = rp(x.omzet); return x; }), function (x) { return x.omzet; }, function (x) { return esc(x.nama); }, function (i) { return WARNA_BAR[i % WARNA_BAR.length]; }) : '<p class="muted kecil">Belum ada data.</p>') + '</div></div>' +
          '<div class="grid2" style="margin-top:16px"><div class="card"><div class="card-h"><div><h2>Produk Terlaris</h2><p>10 teratas berdasarkan jumlah</p></div><span class="badge bd-netral">Top 10</span></div>' +
          (d.terlaris.length ? Grafik.barH(d.terlaris, function (x) { return x.qty; }, function (x) { return esc(x.nama); }) : '<p class="muted kecil">Belum ada penjualan.</p>') + '</div>' +
          '<div class="card"><div class="card-h"><div><h2>Produk Kurang Diminati</h2><p>Penjualan terendah periode ini</p></div><span class="badge bd-bahaya">Perlu evaluasi</span></div><div class="tbl-wrap" style="box-shadow:none"><table class="tbl"><thead><tr><th>Produk</th><th>Kategori</th><th class="ang">Terjual</th><th class="ang">Omzet</th></tr></thead><tbody>' +
          d.kurang.map(function (x) { return '<tr><td class="tebal">' + esc(x.nama) + '</td><td>' + esc(x.kategori) + '</td><td class="ang">' + (x.qty ? x.qty : '<span class="badge bd-bahaya">0 terjual</span>') + '</td><td class="ang">' + rp(x.omzet) + '</td></tr>'; }).join('') + '</tbody></table></div></div></div>' +
          '<div style="display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:16px;margin-top:16px" class="dash-r1"><div class="card"><div class="card-h"><div><h2>Jam Ramai</h2><p>Jumlah transaksi per hari & jam (00–23)</p></div></div><div class="heat">' +
          d.heatmap.map(function (r, i) { return '<span>' + ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'][i] + '</span>' + r.map(function (v, j) { return '<i style="background:' + warnaHeat(v) + '" data-tip="' + ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'][i] + ' ' + ('0' + j).slice(-2) + '.00 · ' + v + ' transaksi"></i>'; }).join(''); }).join('') +
          '<span></span>' + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23].map(function (j) { return '<span style="text-align:center;font-size:9px">' + (j % 3 === 0 ? ('0' + j).slice(-2) : '') + '</span>'; }).join('') + '</div></div>' +
          '<div class="col" style="gap:16px"><div class="card"><h2>Metode Pembayaran</h2><div style="display:flex;height:14px;border-radius:7px;overflow:hidden;margin:14px 0">' + d.metode.map(function (x, i) { return '<i style="width:' + (x.qty / totMet * 100) + '%;background:' + WM[i % 4] + '" data-tip="' + (METN[x.metode] || x.metode) + ': ' + x.qty + '"></i>'; }).join('') + '</div>' +
          d.metode.map(function (x, i) { return '<div class="row antara kecil" style="padding:3px 0"><span class="row"><i style="width:10px;height:10px;border-radius:50%;background:' + WM[i % 4] + ';display:inline-block"></i>' + (METN[x.metode] || x.metode) + '</span><b class="tnum">' + Math.round(x.qty / totMet * 100) + '% · ' + rp(x.omzet) + '</b></div>'; }).join('') + '</div>' +
          '<div class="card"><div class="card-h"><h2>Stok Menipis</h2><span class="kecil bahaya-teks tebal">' + d.stok_menipis.length + ' item</span></div>' + (d.stok_menipis.length ? d.stok_menipis.slice(0, 6).map(function (x) {
            return '<div class="row antara" style="padding:6px 0"><div><div class="tebal">' + esc(x.nama) + '</div><span class="badge ' + (x.stok <= 0 ? 'bd-habis' : 'bd-warn') + '">' + (x.stok <= 0 ? 'Habis' : 'Sisa ' + x.stok) + '</span></div><a class="btn btn-ghost btn-sm" href="#/produk?tab=stok&p=' + x.id + '">Tambah Stok</a></div>';
          }).join('') : '<p class="muted kecil">Semua stok aman.</p>') + '</div>' +
          '<div class="card"><h2>Asisten AI</h2><div class="rincian" style="margin-top:10px"><div><span>Permintaan</span><b>' + angka(d.ai.permintaan) + '</b></div><div><span>Item dari AI terjual</span><b>' + angka(d.ai.item) + '</b></div><div><span>Konversi</span><b>' + d.ai.konversi + '%</b></div></div></div></div></div>';
        var gaya = document.getElementById('gayaDash');
        if (!gaya) { gaya = document.createElement('style'); gaya.id = 'gayaDash'; gaya.textContent = '@media (max-width:1199px){.dash-r1{grid-template-columns:minmax(0,1fr)!important}}'; document.head.appendChild(gaya); }
        ctx.el.onclick = function (e) {
          var p = e.target.closest('[data-per]'); if (p) { f.periode = p.getAttribute('data-per'); if (f.periode === 'kustom' && !f.dari) { f.sampai = hariStr(); f.dari = hariStr(Date.now() - 13 * 864e5); } self.render(ctx); }
          if (e.target.closest('[data-segar]')) Q('dash.data', { periode: f.periode, dari: f.dari, sampai: f.sampai, _fresh: true }, { paksa: true }).then(function () { self.render(ctx); });
        };
        ctx.el.onchange = function (e) { if (e.target.name === 'dari' || e.target.name === 'sampai') { f[e.target.name] = e.target.value; self.render(ctx); } };
      });
    }
  });

  /* ------------------------------------------------------------------ LAPORAN & UNDUH */
  var JENIS_LAP = [['ringkasan', 'Ringkasan Penjualan'], ['detail', 'Detail Transaksi'], ['produk', 'Per Produk'], ['kategori', 'Per Kategori'], ['mutasi', 'Mutasi Stok'], ['ai', 'Pemakaian AI']];
  var KOLOM = {
    ringkasan: [['tanggal', 'Tanggal', 't'], ['transaksi', 'Transaksi', 'n'], ['omzet', 'Omzet Bersih', 'rp'], ['hpp', 'HPP', 'rp'], ['laba', 'Laba Kotor', 'rp'], ['ppn', 'PPN', 'rp'], ['service', 'Service', 'rp'], ['batal', 'Batal', 'n'], ['kedaluwarsa', 'Kedaluwarsa', 'n']],
    detail: [['tanggal', 'Tanggal', 't'], ['jam', 'Jam'], ['no', 'No.'], ['meja', 'Meja'], ['jenis', 'Jenis'], ['status', 'Status'], ['metode', 'Metode'], ['kasir', 'Kasir'], ['produk', 'Produk'], ['kategori', 'Kategori'], ['addon', 'Add-on'], ['qty', 'Qty', 'n'], ['harga', 'Harga', 'rp'], ['subtotal', 'Subtotal', 'rp'], ['hpp', 'HPP', 'rp'], ['total_pesanan', 'Total Pesanan', 'rp'], ['sumber', 'Sumber']],
    produk: [['produk', 'Produk'], ['kategori', 'Kategori'], ['qty', 'Qty', 'n'], ['omzet', 'Omzet', 'rp'], ['hpp', 'HPP', 'rp'], ['laba', 'Laba', 'rp'], ['margin', 'Margin %', 'n']],
    kategori: [['kategori', 'Kategori'], ['qty', 'Qty', 'n'], ['omzet', 'Omzet', 'rp'], ['persen', 'Kontribusi %', 'n']],
    mutasi: [['waktu', 'Waktu'], ['produk', 'Produk'], ['jenis', 'Jenis'], ['qty', 'Qty', 'n'], ['stok_akhir', 'Stok Akhir', 'n'], ['referensi', 'Referensi'], ['oleh', 'Oleh'], ['keterangan', 'Keterangan']],
    ai: [['waktu', 'Waktu'], ['meja', 'Meja'], ['teks', 'Permintaan'], ['sumber', 'Sumber'], ['model', 'Model'], ['durasi_ms', 'Durasi (ms)', 'n'], ['status', 'Status'], ['hasil', 'Jumlah Rekomendasi', 'n']]
  };
  function nilaiSel(v, t) { return t === 'rp' ? rp(v) : t === 'n' ? angka(v) : t === 't' ? tgl(v) : esc(v); }
  Router.daftar('laporan', {
    judul: 'Laporan', peran: ['owner'], kerangka: 'tabel',
    render: function (ctx) {
      var f = HST.lap = HST.lap || { jenis: 'ringkasan', periode: '7', filter: {} }, self = this, kat = Komp.katalog().kategori;
      ctx.el.innerHTML = kepala('Laporan & Unduh', 'Excel dibuat di browser. PDF lewat dialog cetak → "Simpan sebagai PDF".',
        '<button class="btn btn-secondary" data-xlsx>' + ik('excel', 18) + 'Unduh Excel</button><button class="btn btn-secondary" data-pdf>' + ik('dokumen', 18) + 'Unduh PDF</button>') +
        '<div class="tabs">' + JENIS_LAP.map(function (j) { return '<button data-j="' + j[0] + '" class="' + (f.jenis === j[0] ? 'on' : '') + '">' + j[1] + '</button>'; }).join('') + '</div>' +
        '<div class="card col" style="gap:12px;margin-bottom:16px">' + filterPeriode(f) + '<div class="row wrap" style="gap:12px">' +
        (f.jenis !== 'mutasi' && f.jenis !== 'ai' ? '<div class="field"><label>Kategori</label><select name="kategori"><option value="">Semua</option>' + kat.map(function (k) { return '<option value="' + k.id + '">' + esc(k.nama) + '</option>'; }).join('') + '</select></div>' +
          '<div class="field"><label>Metode Bayar</label><select name="metode"><option value="">Semua</option><option value="tunai">Tunai</option><option value="qris">QRIS</option><option value="edc">Debit</option><option value="online">Online</option></select></div>' +
          '<div class="field"><label>Status</label><select name="status"><option value="">Semua</option>' + ['lunas', 'diproses', 'siap', 'diantar', 'batal', 'kedaluwarsa'].map(function (s) { return '<option value="' + s + '">' + QR.ST_LABEL[s] + '</option>'; }).join('') + '</select></div>' +
          '<div class="field"><label>Kasir</label><select name="kasir" id="fKasir"><option value="">Semua</option></select></div>' : '') + '</div>' +
        (['detail', 'mutasi', 'ai'].indexOf(f.jenis) >= 0 ? '<p class="kecil muted">Laporan ini maksimal 31 hari per unduhan.</p>' : '') + '</div><div id="lapIsi"><div class="sk" style="height:300px"></div></div>';
      ['kategori', 'metode', 'status', 'kasir'].forEach(function (k) { var s = $('[name=' + k + ']', ctx.el); if (s) s.value = f.filter[k] || ''; });
      Q('user.list', {}).then(function (us) { var s = $('#fKasir', ctx.el); if (!s) return; s.innerHTML = '<option value="">Semua</option>' + us.filter(function (u) { return u.peran !== 'dapur'; }).map(function (u) { return '<option value="' + u.id + '">' + esc(u.nama) + '</option>'; }).join(''); s.value = f.filter.kasir || ''; }).catch(function () { });
      var payload = function () { return { jenis: f.jenis, periode: f.periode, dari: f.dari, sampai: f.sampai, filter: f.filter }; };
      var data = null;
      var gambar = function () {
        Q('report.data', payload()).then(function (d) {
          if (ctx.basi()) return; data = d;
          var kol = KOLOM[d.jenis], total = d.total;
          $('#lapIsi', ctx.el).innerHTML = (total ? '<div class="grid4" style="margin-bottom:16px"><div class="stat"><span class="muted">Transaksi</span><span class="nilai">' + angka(total.transaksi) + '</span></div><div class="stat"><span class="muted">Omzet Bersih</span><span class="nilai">' + rp(total.omzet) + '</span></div><div class="stat"><span class="muted">Laba Kotor</span><span class="nilai">' + rp(total.laba) + '</span></div><div class="stat"><span class="muted">PPN + Service</span><span class="nilai">' + rp(total.ppn + total.service) + '</span></div></div>' +
            '<div class="card" style="margin-bottom:16px"><h3>Rekap per metode bayar (tutup kasir)</h3><div class="row wrap" style="gap:20px;margin-top:8px">' + (total.metode || []).map(function (m) { return '<div><div class="kecil muted">' + esc(({ tunai: 'Tunai', qris: 'QRIS', edc: 'Debit', online: 'Online' })[m.metode] || m.metode) + '</div><b class="tnum">' + rp(m.omzet) + '</b> <span class="kecil muted">(' + m.qty + ')</span></div>'; }).join('') + '</div></div>' : '') +
            (d.baris.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr>' + kol.map(function (k) { return '<th class="' + (k[2] && k[2] !== 't' ? 'ang' : '') + '">' + k[1] + '</th>'; }).join('') + '</tr></thead><tbody>' +
              d.baris.slice(0, 300).map(function (r) { return '<tr>' + kol.map(function (k) { return '<td class="' + (k[2] && k[2] !== 't' ? 'ang' : '') + '">' + nilaiSel(r[k[0]], k[2]) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' +
              (d.baris.length > 300 ? '<p class="kecil muted" style="margin-top:8px">Pratinjau 300 baris pertama dari ' + d.baris.length + '. Unduh Excel untuk semua baris.</p>' : '')
              : '<div class="card kosong">' + ilus('struk') + '<span>Belum ada data di periode ini.</span></div>');
        }).catch(function (er) { $('#lapIsi', ctx.el).innerHTML = '<div class="note bahaya">' + ik('peringatan', 18) + esc(er.message) + '</div>'; });
      };
      ctx.el.onclick = function (e) {
        var t;
        if ((t = e.target.closest('[data-j]'))) { f.jenis = t.getAttribute('data-j'); self.render(ctx); }
        if ((t = e.target.closest('[data-per]'))) { f.periode = t.getAttribute('data-per'); if (f.periode === 'kustom' && !f.dari) { f.sampai = hariStr(); f.dari = hariStr(Date.now() - 6 * 864e5); } self.render(ctx); }
        if (e.target.closest('[data-xlsx]') && data) {
          var kol = KOLOM[data.jenis], nama = JENIS_LAP.filter(function (j) { return j[0] === data.jenis; })[0][1];
          var lembar = [{ nama: nama, kolom: kol.map(function (k) { return k[1]; }), baris: data.baris.map(function (r) { return kol.map(function (k) { var v = r[k[0]]; return k[2] === 'rp' || k[2] === 'n' ? Number(v) || 0 : v === undefined ? '' : v; }); }) }];
          if (data.total) lembar.push({ nama: 'Per Metode', kolom: ['Metode', 'Transaksi', 'Omzet'], baris: (data.total.metode || []).map(function (m) { return [m.metode, m.qty, m.omzet]; }) });
          XLSX.unduh('QRder ' + nama + ' ' + data.periode.dari + ' sd ' + data.periode.sampai + '.xlsx', lembar);
        }
        if (e.target.closest('[data-pdf]') && data) cetakA4(data);
      };
      ctx.el.onchange = function (e) { var n = e.target.name; if (n === 'dari' || n === 'sampai') { f[n] = e.target.value; gambar(); } else if (n) { f.filter[n] = e.target.value; gambar(); } };
      gambar();
    }
  });
  function cetakA4(d) {
    var b = Sesi.boot, s = b.set || {}, kol = KOLOM[d.jenis], nama = JENIS_LAP.filter(function (j) { return j[0] === d.jenis; })[0][1];
    var html = '<div class="a4"><div style="display:flex;gap:14px;align-items:center;border-bottom:2px solid #9A6340;padding-bottom:10px;margin-bottom:14px">' + (s.logo ? '<img src="' + esc(s.logo) + '" style="width:54px;height:54px;object-fit:cover;border-radius:10px">' : '') +
      '<div><div style="font-size:20px;font-weight:700">' + esc(s.nama_usaha || b.outlet.nama) + '</div><div style="font-size:12px;color:#555">' + esc(s.alamat || '') + (s.telepon ? ' · ' + esc(s.telepon) : '') + '</div></div></div>' +
      '<h2 style="margin:0 0 4px">' + nama + '</h2><p style="margin:0 0 12px;color:#555;font-size:12px">Periode ' + tgl(d.periode.dari) + ' – ' + tgl(d.periode.sampai) + ' · dicetak ' + tglJam(Date.now()) + '</p>' +
      (d.total ? '<p style="font-size:13px">Transaksi <b>' + angka(d.total.transaksi) + '</b> · Omzet bersih <b>' + rp(d.total.omzet) + '</b> · Laba kotor <b>' + rp(d.total.laba) + '</b></p>' : '') +
      '<table style="width:100%;border-collapse:collapse;font-size:11px"><thead><tr>' + kol.map(function (k) { return '<th style="text-align:' + (k[2] && k[2] !== 't' ? 'right' : 'left') + ';border-bottom:1px solid #999;padding:4px">' + k[1] + '</th>'; }).join('') + '</tr></thead><tbody>' +
      d.baris.map(function (r) { return '<tr>' + kol.map(function (k) { return '<td style="text-align:' + (k[2] && k[2] !== 't' ? 'right' : 'left') + ';border-bottom:1px solid #eee;padding:4px">' + nilaiSel(r[k[0]], k[2]) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
    cetakHalaman(html, 'A4');
  }
  /* Cetak isi HTML lewat iframe tersembunyi (A4 / kartu QR). */
  W.cetakHalaman = function (html, ukuran, css) {
    var f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0'; document.body.appendChild(f);
    var d = f.contentDocument; d.open();
    d.write('<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap"><style>@page{size:' + (ukuran || 'A4') + ';margin:12mm}body{font-family:Inter,system-ui,sans-serif;color:#1E1A17;margin:0}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}' + (css || '') + '</style></head><body>' + html + '</body></html>');
    d.close();
    var gbr = [].slice.call(d.images).map(function (g) { return g.decode ? g.decode().catch(function () { }) : null; });
    var siap = Promise.all(gbr.concat(d.fonts ? d.fonts.ready : null, new Promise(function (ok) { setTimeout(ok, 700); })));
    Promise.race([siap, new Promise(function (ok) { setTimeout(ok, 5000); })]).then(function () { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { } setTimeout(function () { f.remove(); }, 2000); });
  };

  /* ------------------------------------------------------------------ tujuan pembayaran langganan (rekening / e-wallet) */
  W.teksTujuan = function (t) { return t.penyedia + ' ' + t.nomor + (t.atas_nama ? ' a.n. ' + t.atas_nama : ''); };
  W.htmlTujuan = function (list, pesan) {
    var nomor = function (n) { return String(n).replace(/(\d{4})(?=\d)/g, '$1 '); };
    return (pesan ? '<p style="margin-bottom:10px">' + esc(pesan) + '</p>' : '') + (list.length ? '<div class="col" style="gap:8px">' + list.map(function (t) {
      return '<div class="row" style="border:1px solid var(--border);border-radius:14px;padding:10px 12px;background:var(--surface)"><span class="avatar" style="border-radius:12px">' + ik(t.jenis === 'ewallet' ? 'hp' : 'kartu', 20) + '</span>' +
        '<div class="grow" style="min-width:0"><div class="kecil muted">' + (t.jenis === 'ewallet' ? 'E-wallet ' : 'Rekening ') + esc(t.penyedia) + '</div><b class="mono" style="font-size:17px">' + esc(nomor(t.nomor)) + '</b><div class="kecil">a.n. ' + esc(t.atas_nama) + '</div></div>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-salin-nomor="' + esc(t.nomor) + '">' + ik('salin', 16) + 'Salin</button></div>';
    }).join('') + '</div>' : '<p class="kecil muted">Tujuan pembayaran belum diatur oleh tim QRder.</p>');
  };
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-salin-nomor]'); if (b) salin(b.getAttribute('data-salin-nomor')); });

  /* ------------------------------------------------------------------ LANGGANAN (QRder Billing) */
  Router.daftar('langganan', {
    judul: 'Langganan', peran: ['owner'],
    render: function (ctx) {
      var self = this;
      return Q('sub.status', {}, { paksa: true }).then(function (d) {
        if (ctx.basi()) return;
        var o = d.outlet, st = o.status, kunci = st.kode === 'terkunci';
        var belum = d.tagihan.filter(function (t) { return t.status === 'Belum Bayar' || t.status === 'Terlambat'; });
        ctx.el.innerHTML = kepala('Status Langganan', 'QRder Billing · ' + esc(o.nama)) +
          (kunci ? '<div class="card col" style="align-items:center;text-align:center;padding:32px;gap:12px;margin-bottom:16px">' + ilus('gembok') + '<h1 style="font-size:26px">Outlet terkunci</h1><p class="muted">Langganan sudah lewat jatuh tempo. Data outlet aman dan tidak dihapus.</p>' +
            (belum.length ? '<button class="btn btn-primary btn-lg" data-bayar>' + ik('unggah', 18) + 'Bayar & Unggah Bukti</button>' : '') + '<p class="kecil muted">Outlet terbuka otomatis setelah pembayaran diverifikasi.</p></div>' : '') +
          '<div class="grid2" style="align-items:start"><div class="card col" style="gap:14px"><div class="row antara"><h2>' + esc(o.nama) + '</h2><span class="badge bd-' + st.kode + '">' + esc(st.label) + '</span></div>' +
          '<div class="rincian"><div><span>Aktif sampai</span><b>' + tgl(st.aktif_sampai) + '</b></div><div><span>Harga</span><b>' + rp(d.harga) + ' / outlet / bulan</b></div><div><span>Dibuat</span><span>' + tgl(o.dibuat) + '</span></div></div>' +
          (belum.length ? '<button class="btn btn-primary btn-lg" data-bayar>' + ik('unggah', 18) + 'Bayar di QRder Billing</button>' : '<div class="note ok">' + ik('cekBulat', 18) + 'Tidak ada tagihan yang perlu dibayar.</div>') +
          '<div><b>Cara membayar</b><div style="margin-top:8px">' + htmlTujuan(d.tujuan || [], d.info_pembayaran) + '</div></div>' +
          '<div class="note">' + ik('info', 18) + '<span>Setelah bukti transfer diverifikasi, masa aktif diperpanjang otomatis.</span></div></div>' +
          '<div class="card"><h2>Tagihan</h2><div class="col" style="gap:8px;margin-top:12px">' + (d.tagihan.length ? d.tagihan.map(function (t) {
            return '<div class="row antara" style="padding:10px 0;border-bottom:1px solid var(--border)"><div><div class="tebal">' + esc(t.nama) + '</div><div class="kecil muted">Jatuh tempo ' + tgl(t.jatuh_tempo) + (t.potongan ? ' · potongan ' + rp(t.potongan) : '') + '</div></div>' +
              '<div style="text-align:right"><b class="tnum">' + rp(t.jumlah) + '</b><br><span class="badge ' + ({ 'Lunas': 'bd-ok', 'Gratis': 'bd-ok', 'Menunggu Verifikasi': 'bd-info', 'Terlambat': 'bd-bahaya' })[t.status] + ' ' + (t.status === 'Belum Bayar' ? 'bd-warn' : '') + '">' + esc(t.status) + '</span></div></div>';
          }).join('') : '<p class="muted kecil">Belum ada tagihan. Tagihan berikutnya terbit otomatis 7 hari sebelum masa aktif berakhir.</p>') + '</div>' +
          (d.pembayaran.length ? '<h3 style="margin-top:18px">Riwayat pembayaran</h3>' + d.pembayaran.map(function (b) {
            return '<div class="row antara" style="padding:8px 0"><div class="kecil"><b>' + tgl(b.tanggal) + '</b> · ' + rp(b.jumlah) + ' · ' + b.tagihan.length + ' tagihan' + (b.status === 'Ditolak' && b.catatan ? '<br><span class="bahaya-teks">Ditolak: ' + esc(b.catatan) + '</span>' : '') + '</div>' +
              (b.status === 'Terverifikasi' ? '<button class="btn btn-ghost btn-sm" data-kw="' + b.grup + '">' + ik('struk', 16) + 'Kwitansi</button>' : '<span class="badge ' + (b.status === 'Ditolak' ? 'bd-bahaya' : 'bd-info') + '">' + (b.status === 'Menunggu' ? 'Menunggu verifikasi' : b.status) + '</span>') + '</div>';
          }).join('') : '') + '</div></div>';
        ctx.el.onclick = function (e) {
          if (e.target.closest('[data-bayar]')) unggahBukti(d, function () { Data.setelahTulis(); self.render(ctx); });
          var k = e.target.closest('[data-kw]'); if (k) Q('billing.receipt', { grup: k.getAttribute('data-kw') }).then(kwitansi).catch(galatToast);
        };
      });
    }
  });
  function unggahBukti(d, selesai) {
    var belum = d.tagihan.filter(function (t) { return t.status === 'Belum Bayar' || t.status === 'Terlambat'; }), bukti = null;
    var m = Modal.buka({ judul: 'Bayar Langganan', isi: '<form class="col" style="gap:14px">' + htmlTujuan(d.tujuan || [], d.info_pembayaran) + '<div class="field"><span class="label">Pilih tagihan yang dibayar (1 bukti untuk banyak tagihan)</span>' +
      belum.map(function (t) { return '<label class="cek card" style="padding:10px 14px;box-shadow:none;border:1px solid var(--border)"><input type="checkbox" name="t" value="' + t.id + '" data-j="' + t.jumlah + '" checked><span class="grow">' + esc(t.nama) + '<br><span class="kecil muted">jatuh tempo ' + tgl(t.jatuh_tempo) + '</span></span><b class="tnum">' + rp(t.jumlah) + '</b></label>'; }).join('') + '</div>' +
      '<div class="grid2"><div class="field"><label>Jumlah ditransfer</label><input name="jumlah_transfer" inputmode="numeric"></div><div class="field"><label>Dibayar ke</label>' +
      ((d.tujuan || []).length ? '<select name="metode">' + d.tujuan.map(function (t) { return '<option>' + esc(teksTujuan(t)) + '</option>'; }).join('') + '</select>' : '<input name="metode" value="Transfer bank">') + '</div></div>' +
      '<div class="field"><label>No. referensi (opsional)</label><input name="no_referensi"></div><div class="field"><span class="label">Foto bukti transfer</span><label class="drop" id="dropBukti">' + ik('unggah', 24) + '<span>Pilih foto bukti (JPG/PNG)</span><input type="file" accept="image/*" hidden></label></div></form>',
      kaki: '<button class="btn btn-secondary" data-tutup>Batal</button><button class="btn btn-primary" data-kirim>Kirim Bukti</button>' });
    var f = $('form', m.el), total = function () { return $$('[name=t]:checked', f).reduce(function (n, c) { return n + +c.getAttribute('data-j'); }, 0); };
    var isiTotal = function () { f.jumlah_transfer.value = angka(total()); }; isiTotal();
    f.addEventListener('change', function (e) {
      if (e.target.name === 't') isiTotal();
      if (e.target.type === 'file' && e.target.files[0]) kompresGambar(e.target.files[0], { rasio: 0, lebar: 1200, maksKB: 300 }).then(function (g) { bukti = g; $('#dropBukti', m.el).innerHTML = '<img src="' + g.dataUrl + '" alt="Bukti" style="aspect-ratio:auto;max-height:220px">'; }).catch(galatToast);
    });
    $('[data-kirim]', m.el).onclick = function () {
      var ids = $$('[name=t]:checked', f).map(function (c) { return c.value; });
      sibuk(this, T('billing.submitProof', { ids: ids, jumlah_transfer: f.jumlah_transfer.value.replace(/\D/g, ''), metode: f.metode.value, no_referensi: f.no_referensi.value, bukti: bukti ? { base64: bukti.base64, mime: bukti.mime } : null }), 'Mengunggah…')
        .then(function () { m.tutup(); toast('Bukti terkirim. Menunggu verifikasi tim QRder.', 'ok', 4500); selesai(); }).catch(function (er) { if (!tampilGalat(f, er)) galatToast(er); });
    };
  }
  /* Kwitansi A5 dengan QR verifikasi publik (HMAC). */
  W.kwitansi = function (k) {
    var url = location.origin + location.pathname + '#/kwitansi?k=' + encodeURIComponent(k.kode);
    var qr = W.QRGen ? QRGen.svg(url, 110) : '';
    var logo = location.href.split('#')[0].replace(/[^\/]*$/, '') + 'icons/logo.svg?v=' + W.QRDER_VERSI;   // alamat penuh: dokumen cetak ada di iframe kosong
    cetakHalaman('<div style="border:2px solid #9A6340;border-radius:14px;padding:22px;max-width:560px"><div style="display:flex;justify-content:space-between;align-items:flex-start"><div><img src="' + logo + '" alt="QRder" style="height:30px;width:auto;display:block;margin-bottom:10px"><div style="font-size:12px;letter-spacing:.2em;color:#9A6340;font-weight:700">BILLING</div><div style="font-size:24px;font-weight:800">KWITANSI</div><div style="font-size:13px">No. ' + esc(k.no) + '</div></div>' + qr + '</div>' +
      '<table style="width:100%;font-size:13px;margin:14px 0;border-collapse:collapse"><tr><td style="padding:4px 0;color:#555">Telah diterima dari</td><td><b>' + esc(k.owner) + ' · ' + esc(k.outlet) + '</b></td></tr><tr><td style="padding:4px 0;color:#555">Tanggal</td><td>' + tgl(k.tanggal) + '</td></tr><tr><td style="padding:4px 0;color:#555">Metode</td><td>' + esc(k.metode) + (k.no_referensi ? ' · ' + esc(k.no_referensi) : '') + '</td></tr></table>' +
      '<table style="width:100%;font-size:13px;border-collapse:collapse">' + k.rincian.map(function (r) { return '<tr><td style="padding:6px 0;border-bottom:1px solid #eee">' + esc(r.nama) + '</td><td style="text-align:right;border-bottom:1px solid #eee">' + rp(r.jumlah) + '</td></tr>'; }).join('') +
      '<tr><td style="padding:8px 0;font-weight:800">Total diterima</td><td style="text-align:right;font-weight:800">' + rp(k.jumlah) + '</td></tr></table><p style="font-size:11px;color:#777;margin-top:14px">Diverifikasi oleh ' + esc(k.verifikator) + '. Pindai QR untuk memeriksa keaslian kwitansi.</p></div>', 'A5');
  };

  /* ------------------------------------------------------------------ PENGGUNA */
  Router.daftar('pengguna', {
    judul: 'Pengguna', peran: ['owner'], kerangka: 'tabel',
    muat: function () { return [['user.list', {}]]; },
    render: function (ctx) {
      var self = this;
      return Q('user.list', {}).then(function (us) {
        if (ctx.basi()) return;
        ctx.el.innerHTML = kepala('Pengguna', 'Kelola akun Kasir dan Dapur.', '<button class="btn btn-primary" data-tambah>' + ik('plus', 18) + 'Tambah Pengguna</button>') +
          '<div class="note" style="margin-bottom:16px">' + ik('info', 18) + 'Pelayan tidak memerlukan akun. Kasir yang menekan Diantar setelah pesanan diantar.</div>' +
          '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Nama</th><th>Username</th><th>Peran</th><th>Status</th><th>Login Terakhir</th><th>Aksi</th></tr></thead><tbody>' + us.map(function (u) {
            var warna = { owner: 'background:#9A6340;color:#fff', kasir: 'background:#FCE0C8;color:#9A4A12', dapur: 'background:#DBEAFE;color:#1D4ED8' }[u.peran];
            return '<tr><td class="tebal">' + esc(u.nama) + '</td><td class="mono">' + esc(u.username) + '</td><td><span class="badge" style="' + warna + '">' + ({ owner: 'Owner', kasir: 'Kasir', dapur: 'Dapur' })[u.peran] + '</span></td>' +
              '<td><span class="badge ' + (u.aktif ? 'bd-ok' : 'bd-netral') + '">' + (u.aktif ? 'Aktif' : 'Nonaktif') + '</span>' + (u.terkunci ? ' <span class="badge bd-bahaya">Terkunci</span>' : '') + '</td><td class="kecil">' + esc(u.login_terakhir ? u.login_terakhir.slice(0, 16).replace(' ', ' · ') : '–') + '</td>' +
              '<td><div class="row">' + (u.peran !== 'owner' ? '<button class="btn btn-ghost btn-sm" data-edit="' + u.id + '">' + ik('edit', 16) + 'Ubah</button><button class="btn btn-ghost btn-sm" data-pin="' + u.id + '">' + ik('kunciKey', 16) + 'Reset PIN</button><button class="btn btn-ghost btn-sm ' + (u.aktif ? 'bahaya' : '') + '" data-aktif="' + u.id + '">' + (u.aktif ? 'Nonaktifkan' : 'Aktifkan') + '</button>' : '<span class="kecil muted">Akun Anda</span>') + '</div></td></tr>';
          }).join('') + '</tbody></table></div>';
        var cari = function (id) { return us.filter(function (u) { return u.id === id; })[0]; };
        ctx.el.onclick = function (e) {
          var t;
          if (e.target.closest('[data-tambah]')) formPengguna(null, selesai);
          if ((t = e.target.closest('[data-edit]'))) formPengguna(cari(t.getAttribute('data-edit')), selesai);
          if ((t = e.target.closest('[data-pin]'))) formPengguna(cari(t.getAttribute('data-pin')), selesai, true);
          if ((t = e.target.closest('[data-aktif]'))) { var u = cari(t.getAttribute('data-aktif')); sibuk(t, T('user.save', { id: u.id, nama: u.nama, username: u.username, peran: u.peran, aktif: !u.aktif })).then(selesai).catch(galatToast); }
        };
        function selesai() { self.render(ctx); }
      });
    }
  });
  function formPengguna(u, selesai, pinSaja) {
    var m = Modal.buka({ judul: pinSaja ? 'Reset PIN · ' + u.nama : u ? 'Ubah Pengguna' : 'Tambah Pengguna', kelas: 'drawer', isi: '<form class="col" style="gap:14px">' +
      (pinSaja ? '' : '<div class="field"><label>Nama</label><input name="nama" value="' + esc(u ? u.nama : '') + '" maxlength="60"></div><div class="field"><label>Username</label><input name="username" value="' + esc(u ? u.username : '') + '" autocapitalize="none" spellcheck="false"><small>3–30 karakter: huruf kecil, angka, titik, garis bawah.</small></div>' +
        '<div class="field"><span class="label">Peran</span><div class="seg"><button type="button" data-p="kasir" class="' + (!u || u.peran === 'kasir' ? 'on' : '') + '">Kasir</button><button type="button" data-p="dapur" class="' + (u && u.peran === 'dapur' ? 'on' : '') + '">Dapur</button></div></div>') +
      '<div class="field"><label>' + (u && !pinSaja ? 'PIN baru (kosongkan bila tidak diganti)' : 'PIN 6 digit') + '</label><input name="pin" inputmode="numeric" maxlength="6" autocomplete="off"></div></form>',
      kaki: '<button class="btn btn-secondary" data-tutup>Batal</button><button class="btn btn-primary" data-ok>Simpan</button>' });
    var peran = u ? u.peran : 'kasir', f = $('form', m.el);
    m.el.addEventListener('click', function (e) { var p = e.target.closest('[data-p]'); if (p) { peran = p.getAttribute('data-p'); $$('[data-p]', m.el).forEach(function (x) { x.classList.toggle('on', x === p); }); } });
    $('[data-ok]', m.el).onclick = function () {
      var d = dataForm(f), kirim = { id: u ? u.id : '', nama: d.nama || u.nama, username: d.username || u.username, peran: peran, pin: d.pin, aktif: u ? u.aktif : true };
      if (pinSaja && !/^\d{6}$/.test(d.pin)) return tampilGalat(f, { fields: { pin: 'PIN harus 6 digit angka.' } });
      sibuk(this, T('user.save', kirim)).then(function () { m.tutup(); toast('Pengguna disimpan.', 'ok'); selesai(); }).catch(function (er) { if (!tampilGalat(f, er)) galatToast(er); });
    };
  }

  /* ------------------------------------------------------------------ PENGATURAN OUTLET */
  Router.daftar('pengaturan', {
    judul: 'Pengaturan', peran: ['owner'],
    render: function (ctx) {
      var self = this;
      return Promise.all([Q('settings.get', {}, { paksa: true }), Q('wa.config', {}, { paksa: true }), Q('pay.config', {}, { paksa: true }).catch(function () { return { tersedia: false }; })]).then(function (hs) {
        if (ctx.basi()) return;
        var s = hs[0], wa = hs[1], modeWA = wa.mode, pg = hs[2], pgPilih = pg.penyedia || 'midtrans', caraDari = function (c) { return !c.aktif ? 'kasir' : c.kasir ? 'dua' : 'online'; }, pgCara = caraDari(pg), pgKetik = '';
        var bagian = [['profil', 'Profil Outlet'], ['pajak', 'Pajak & Biaya'], ['struk', 'Struk'], ['wa', 'Struk WhatsApp'], ['jam', 'Jam Operasional']].concat(pg.tersedia ? [['pg', 'Cara Bayar']] : [], [['bayar', 'Batas Waktu Bayar'], ['spam', 'Anti-spam'], ['keamanan', 'Keamanan']]);
        var yn = function (k) { return s[k] === 'Y' ? ' checked' : ''; };
        ctx.el.innerHTML = kepala('Pengaturan', 'Alur bayar, cara penyajian, dan stasiun dapur baku untuk semua outlet: bayar dulu, diantar ke meja, satu layar dapur.') +
          '<div style="display:grid;grid-template-columns:200px minmax(0,1fr);gap:20px;align-items:start" class="set-grid"><nav class="nav card" style="position:sticky;top:16px;padding:8px">' + bagian.map(function (b) { return '<a href="javascript:void 0" data-ke="' + b[0] + '">' + esc(b[1]) + '</a>'; }).join('') + '</nav>' +
          '<form class="col" style="gap:16px" id="fSet">' +
          '<section class="card col" id="s-profil" style="gap:14px"><h2>Profil Outlet</h2><div class="row" style="gap:16px;align-items:center"><span class="avatar" style="width:72px;height:72px;border-radius:18px" id="pvLogo">' + (s.logo ? '<img src="' + esc(s.logo) + '">' : ik('kopi', 28)) + '</span><label class="btn btn-secondary">' + ik('unggah', 18) + 'Ganti Logo<input type="file" accept="image/*" hidden data-unggah="logo"></label><input type="hidden" name="logo_file_id" value="' + esc(s.logo_file_id) + '"></div>' +
          '<div class="grid2"><div class="field"><label>Nama usaha</label><input name="nama_usaha" value="' + esc(s.nama_usaha) + '"></div><div class="field"><label>Telepon</label><input name="telepon" value="' + esc(s.telepon) + '"></div></div><div class="field"><label>Alamat</label><input name="alamat" value="' + esc(s.alamat) + '"></div>' +
          '<div class="field"><label>Zona waktu</label><select name="zona_waktu"><option value="Asia/Jakarta">WIB (Asia/Jakarta)</option><option value="Asia/Makassar">WITA (Asia/Makassar)</option><option value="Asia/Jayapura">WIT (Asia/Jayapura)</option></select></div></section>' +
          '<section class="card col" id="s-pajak" style="gap:14px"><h2>Pajak & Biaya</h2><div class="grid2"><div class="field"><label>PPN (%)</label><input name="ppn_persen" type="number" min="0" max="30" value="' + s.ppn_persen + '"></div><div class="field"><label>Service (%)</label><input name="service_persen" type="number" min="0" max="30" value="' + s.service_persen + '"></div></div>' +
          '<label class="saklar"><input type="checkbox" name="harga_termasuk_pajak"' + yn('harga_termasuk_pajak') + '><i></i>Harga menu sudah termasuk PPN</label></section>' +
          '<section class="card col" id="s-struk" style="gap:14px"><h2>Struk</h2><div class="grid2" style="align-items:start"><div class="col" style="gap:12px"><div class="field"><span class="label">Lebar kertas bawaan</span><div class="seg"><button type="button" data-lebar="58" class="' + (+s.struk_lebar_mm !== 80 ? 'on' : '') + '">58 mm</button><button type="button" data-lebar="80" class="' + (+s.struk_lebar_mm === 80 ? 'on' : '') + '">80 mm</button></div><input type="hidden" name="struk_lebar_mm" value="' + (+s.struk_lebar_mm === 80 ? 80 : 58) + '"></div>' +
          '<div class="field"><label>Header</label><input name="struk_header" value="' + esc(s.struk_header) + '" placeholder="Contoh: Wi-Fi: KopiSenja"></div><div class="field"><label>Footer</label><input name="struk_footer" value="' + esc(s.struk_footer) + '"></div>' +
          '<div class="field"><span class="label">QRIS milik outlet (opsional)</span><div class="row"><span class="avatar" style="width:56px;height:56px;border-radius:10px" id="pvQris">' + (s.struk_qris ? '<img src="' + esc(s.struk_qris) + '">' : ik('qr', 22)) + '</span><label class="btn btn-secondary btn-sm">' + ik('unggah', 16) + 'Unggah QRIS<input type="file" accept="image/*" hidden data-unggah="qris"></label></div><input type="hidden" name="struk_qris_file_id" value="' + esc(s.struk_qris_file_id) + '"></div>' +
          '<details><summary class="tebal" style="cursor:pointer">Ubah template struk (lanjutan)</summary><p class="kecil muted" style="margin:8px 0">Direktif: [C] [L] [R] [B] [2] [LR]kiri||kanan [-] [=] [BOX] [FEED] [CUT]. Variabel {{TOTAL|rp}}, blok {{#ITEM}}…{{/ITEM}}, kondisi {{?KUNCI}}…{{/KUNCI}}. Kosongkan untuk template bawaan.</p><textarea name="struk_template" class="input mono" style="min-height:220px;font-size:12px">' + esc(s.struk_template) + '</textarea></details></div>' +
          '<div><span class="label">Pratinjau</span><div id="pvStruk" style="margin-top:8px"></div></div></div></section>' +
          '<section class="card col" id="s-wa" style="gap:14px"><h2>Struk WhatsApp</h2><p class="muted kecil">Saat menerima pembayaran, kasir memilih <b>Cetak</b> atau <b>Kirim WA</b>. Pilih cara struk WA dikirim:</p>' +
          '<div class="grid2" style="gap:12px">' + [['kasir', 'WhatsApp kasir', 'Gratis. WhatsApp di perangkat kasir terbuka dengan struk terisi; kasir menekan Kirim lalu kembali ke QRder.'],
            ['fonnte', 'Fonnte otomatis', 'Dikirim server lewat akun Fonnte outlet (berbayar sesuai paket Fonnte). Kasir tetap di layar kasir.']].map(function (x) {
            return '<button type="button" class="card col" data-wamode="' + x[0] + '" style="gap:6px;text-align:left;box-shadow:none;border:2px solid var(--border);padding:14px"><b>' + x[1] + '</b><span class="kecil muted">' + x[2] + '</span></button>';
          }).join('') + '</div>' +
          '<div class="col" id="waFonnte" style="gap:12px"><div class="field"><label for="waToken">Token Fonnte</label><input id="waToken" type="password" autocomplete="off" spellcheck="false" placeholder="' +
          (wa.token.ada ? 'Tersimpan: ' + esc(wa.token.samar) + ' · isi untuk mengganti' : 'Tempel token dari dashboard Fonnte') + '"><small>Ambil di dashboard Fonnte, menu <b>Device</b> → <b>Token</b>. Disimpan di server dan tidak terlihat oleh kasir.</small></div>' +
          '<div class="field"><label for="waUji">Uji kirim ke nomor</label><div class="row"><input id="waUji" type="tel" inputmode="tel" placeholder="0812 3456 7890" style="max-width:240px"><button type="button" class="btn btn-secondary" data-wa-uji>' + ik('kirim', 16) + 'Uji Kirim</button></div></div></div>' +
          '<p class="note">' + ik('info', 18) + '<span>Nomor pelanggan hanya dipakai untuk mengirim struk dan tidak disimpan QRder. Pada mode Fonnte, nomor dan isi struk diteruskan ke Fonnte.</span></p>' +
          '<div class="row wrap"><button type="button" class="btn btn-primary" data-wa-simpan>Simpan Struk WhatsApp</button><button type="button" class="btn btn-ghost bahaya" data-wa-hapus hidden>Hapus token</button></div></section>' +
          '<section class="card col" id="s-jam" style="gap:14px"><h2>Jam Operasional</h2><div class="grid2"><div class="field"><label>Buka</label><input name="jam_buka" type="time" value="' + esc(s.jam_buka) + '"></div><div class="field"><label>Tutup</label><input name="jam_tutup" type="time" value="' + esc(s.jam_tutup) + '"></div></div>' +
          '<label class="saklar"><input type="checkbox" name="pesan_di_luar_jam"' + yn('pesan_di_luar_jam') + '><i></i>Tetap terima pesanan QR di luar jam operasional</label><small class="muted">Bila dimatikan, menu tetap bisa dilihat tetapi tombol Pesan nonaktif di luar jam.</small></section>' +
          (pg.tersedia ? '<section class="card col" id="s-pg" style="gap:14px"></section>' : '') +
          '<section class="card col" id="s-bayar" style="gap:14px"><h2>Batas Waktu Bayar</h2><div class="field" style="max-width:240px"><label>Menit</label><input name="batas_bayar_menit" type="number" min="10" max="120" value="' + s.batas_bayar_menit + '"><small>Pesanan yang belum dibayar otomatis batal setelah waktu ini (10–120).</small></div></section>' +
          '<section class="card col" id="s-spam" style="gap:14px"><h2>Anti-spam</h2><div class="grid2"><div class="field"><label>Maks pesanan terbuka per meja</label><input name="maks_pesanan_terbuka_per_meja" type="number" min="1" max="20" value="' + s.maks_pesanan_terbuka_per_meja + '"></div><div class="field"><label>Jeda kirim (detik)</label><input name="jeda_kirim_detik" type="number" min="0" max="600" value="' + s.jeda_kirim_detik + '"></div></div></section>' +
          '<section class="card col" id="s-keamanan" style="gap:14px"><h2>Keamanan</h2><p class="muted kecil">PIN otorisasi owner dipakai kasir untuk membatalkan pesanan yang sudah lunas. ' + (s.punya_pin_owner ? '<span class="badge bd-ok">Sudah diatur</span>' : '<span class="badge bd-warn">Belum diatur</span>') + '</p><button type="button" class="btn btn-secondary" data-pinowner style="align-self:flex-start">' + ik('kunciKey', 18) + 'Atur PIN Otorisasi</button></section>' +
          '<div class="kotak-simpan" id="barSimpan" hidden><span class="grow">Ada perubahan yang belum disimpan</span><button type="button" class="btn btn-primary" data-simpan>Simpan</button></div></form></div>';
        var gaya = document.getElementById('gayaSet'); if (!gaya) { gaya = document.createElement('style'); gaya.id = 'gayaSet'; gaya.textContent = '@media (max-width:900px){.set-grid{grid-template-columns:minmax(0,1fr)!important}.set-grid>nav{position:static!important;flex-direction:row;overflow-x:auto}}'; document.head.appendChild(gaya); }
        var f = $('#fSet', ctx.el); f.zona_waktu.value = s.zona_waktu || 'Asia/Jakarta';
        var pv = function () { Komp.struk().then(function (S) { var lama = Sesi.boot.set.struk_template, lamaH = Sesi.boot.set.struk_header, lamaF = Sesi.boot.set.struk_footer; Sesi.boot.set.struk_template = f.struk_template.value; Sesi.boot.set.struk_header = f.struk_header.value; Sesi.boot.set.struk_footer = f.struk_footer.value; $('#pvStruk', ctx.el).innerHTML = S.htmlPratinjau(S.contoh(), { jenis: 'lunas', lebar: +f.struk_lebar_mm.value }); Sesi.boot.set.struk_template = lama; Sesi.boot.set.struk_header = lamaH; Sesi.boot.set.struk_footer = lamaF; }); };
        pv();
        var kotor = function () { $('#barSimpan', ctx.el).hidden = false; };
        var gambarWA = function () {
          $$('[data-wamode]', ctx.el).forEach(function (b) { var on = b.getAttribute('data-wamode') === modeWA; b.style.borderColor = on ? 'var(--accent)' : ''; b.style.background = on ? 'var(--accent-soft)' : ''; });
          $('#waFonnte', ctx.el).hidden = modeWA !== 'fonnte';
          $('[data-wa-hapus]', ctx.el).hidden = !wa.token.ada;
        };
        gambarWA();
        var simpanWA = function (tombol, tambahan) {
          var d = Object.assign({ mode: modeWA, token: $('#waToken', ctx.el).value.trim() }, tambahan || {});
          return sibuk(tombol, T('wa.saveConfig', d)).then(function (r) {
            Sesi.boot.set.struk_wa_mode = r.mode; wa = r; modeWA = r.mode; $('#waToken', ctx.el).value = '';
            $('#waToken', ctx.el).placeholder = r.token.ada ? 'Tersimpan: ' + r.token.samar + ' · isi untuk mengganti' : 'Tempel token dari dashboard Fonnte';
            gambarWA(); return r;
          });
        };
        /* Bayar online: outlet memakai akun payment gateway miliknya sendiri. Kuncinya hanya dikirim sekali ke server, tidak pernah ditampilkan lagi. */
        var gambarPG = function () {
          var el = $('#s-pg', ctx.el); if (!el) return;
          var x = pg.daftar.filter(function (a) { return a.id === pgPilih; })[0], ada = pg.kunci.ada && pg.penyedia === pgPilih, uji = pg.mode === 'uji', tersimpan = caraDari(pg); if ($('#pgKunci', el)) pgKetik = $('#pgKunci', el).value;                 // kunci yang sudah ditempel tidak hilang saat pilihan diganti
          var NAMA = { kasir: 'Di kasir saja', online: 'Online saja', dua: 'Online dan kasir' };
          var kepalaPG = '<div class="row antara wrap"><h2>Cara Bayar Pelanggan</h2><span class="badge ' + (pgCara !== tersimpan ? 'bd-warn' : !pg.aktif ? 'bd-netral' : uji ? 'bd-warn' : 'bd-ok') + '">' + (pgCara !== tersimpan ? 'Belum disimpan' : NAMA[tersimpan] + (pg.aktif && uji ? ' · mode uji' : '')) + '</span></div>' +
            '<div role="radiogroup" aria-label="Cara bayar pelanggan" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px">' + [
              ['kasir', 'Di kasir saja (manual)', 'Pelanggan pesan dari HP, lalu bayar tunai atau QRIS di kasir. Tidak perlu payment gateway.'],
              ['online', 'Online saja (cashless)', 'Pelanggan langsung bayar dari HP saat memesan. Perlu akun payment gateway.'],
              ['dua', 'Online dan kasir', 'Pelanggan memilih sendiri: bayar dari HP atau di kasir. Perlu akun payment gateway.']
            ].map(function (c) { var on = c[0] === pgCara; return '<button type="button" class="card col" role="radio" aria-checked="' + on + '" data-pgcara="' + c[0] + '" style="gap:6px;text-align:left;box-shadow:none;padding:14px;border:2px solid ' + (on ? 'var(--accent);background:var(--accent-soft)' : 'var(--border)') + '"><b>' + c[1] + '</b><span class="kecil muted">' + c[2] + '</span></button>'; }).join('') + '</div>';
          if (pgCara === 'kasir') {
            el.innerHTML = kepalaPG + (pg.kunci.ada ? '<p class="note">' + ik('info', 18) + '<span>Kunci gateway tetap tersimpan, jadi bayar online bisa dinyalakan lagi kapan saja.</span></p>' : '') +
              '<div class="row wrap"><button type="button" class="btn btn-primary" data-pg-simpan>Simpan Cara Bayar</button>' + (pg.kunci.ada ? '<button type="button" class="btn btn-ghost bahaya" data-pg-hapus>Hapus kunci</button>' : '') + '</div>';
            return;
          }
          el.innerHTML = kepalaPG +
            '<p class="muted kecil">Pesanan yang sudah dibayar otomatis masuk dapur. Uangnya masuk ke akun gateway Anda sendiri, bukan ke QRder.' + (pgCara === 'online' ? ' Kalau ada pelanggan yang tidak bisa bayar online, kasir tetap bisa menerima pembayarannya dari layar Pesanan.' : '') + '</p>' +
            (pg.galat ? '<div class="note warn">' + ik('peringatan', 18) + '<span>Terakhir kali halaman bayar gagal dibuka: ' + esc(pg.galat) + '</span></div>' : '') +
            '<div class="field"><span class="label">Payment gateway</span><div class="seg" style="max-width:360px">' + pg.daftar.map(function (a) { return '<button type="button" data-pg="' + a.id + '" class="' + (a.id === pgPilih ? 'on' : '') + '">' + esc(a.nama) + '</button>'; }).join('') + '</div></div>' +
            '<div class="field"><label for="pgKunci">' + esc(x.kunci) + ' ' + esc(x.nama) + '</label><input id="pgKunci" type="password" autocomplete="off" spellcheck="false" placeholder="' + (ada ? 'Tersimpan: ' + esc(pg.kunci.samar) + ' · isi untuk mengganti' : 'Contoh: ' + esc(x.contoh)) + '"><small>' + esc(x.langkah) + ' <a href="' + esc(x.dasbor) + '" target="_blank" rel="noopener">Buka dashboard</a></small></div>' +
            (ada && uji ? '<div class="note info">' + ik('info', 18) + '<span>Ini kunci uji: pembayaran pelanggan hanya percobaan dan tidak ada uang yang masuk. Ganti dengan kunci produksi sebelum dipakai jualan.</span></div>' : '') +
            (pgPilih === 'xendit' && pg.webhook ? '<div class="field"><label for="pgHook">Alamat webhook (disarankan)</label><div class="row"><input id="pgHook" readonly value="' + esc(pg.webhook) + '" style="min-width:0"><button type="button" class="btn btn-secondary" data-pg-salin>' + ik('salin', 16) + 'Salin</button></div><small>Tempel di dashboard Xendit, menu Settings → Webhooks, bagian Payment Session. Tanpa ini pembayaran tetap terdeteksi, hanya bisa lebih lambat beberapa detik.</small></div>' : '') +
            '<p class="note">' + ik('info', 18) + '<span>' + (pgPilih === 'midtrans' ? 'Tidak ada yang perlu diatur lagi di Midtrans selain kunci. ' : '') + 'Biaya transaksi mengikuti akun gateway Anda. Pengembalian uang (refund) dilakukan dari dashboard gateway.</span></p>' +
            '<div class="row wrap"><button type="button" class="btn btn-primary" data-pg-simpan>Simpan Cara Bayar</button>' + (pg.kunci.ada ? '<button type="button" class="btn btn-ghost bahaya" data-pg-hapus>Hapus kunci</button>' : '') + '</div>';
          $('#pgKunci', el).value = pgKetik;
        };
        gambarPG();
        var simpanPG = function (tombol, tambahan) {
          var manual = pgCara === 'kasir', kunci = manual ? '' : $('#pgKunci', ctx.el).value.trim();          // manual: penyedia lama dipertahankan supaya kuncinya tidak ikut terhapus
          return sibuk(tombol, T('pay.saveConfig', Object.assign({ penyedia: manual ? pg.penyedia || pgPilih : pgPilih, kunci: kunci, aktif: !manual, kasir: pgCara !== 'online', asal: location.origin + location.pathname }, tambahan || {})), 'Mengecek…')
            .then(function (r) { pg = r; pgPilih = r.penyedia || pgPilih; pgCara = caraDari(r); pgKetik = ''; if ($('#pgKunci', ctx.el)) $('#pgKunci', ctx.el).value = ''; gambarPG(); return r; });
        };
        f.addEventListener('input', debounce(function (e) { if (e && e.target && e.target.closest('#s-wa, #s-pg')) return; kotor(); pv(); }, 250));
        f.addEventListener('change', function (e) {
          if (e.target.closest('#s-wa, #s-pg')) return;
          kotor();
          var u = e.target.getAttribute('data-unggah'); if (!u || !e.target.files[0]) return;
          kompresGambar(e.target.files[0], { rasio: u === 'logo' ? 1 : 0, lebar: u === 'logo' ? 400 : 600 }).then(function (g) {
            return T('upload.photo', { base64: g.base64, mime: g.mime, jenis: u }).then(function (r) {
              if (u === 'logo') { f.logo_file_id.value = r.id; $('#pvLogo', ctx.el).innerHTML = '<img src="' + g.dataUrl + '">'; } else { f.struk_qris_file_id.value = r.id; $('#pvQris', ctx.el).innerHTML = '<img src="' + g.dataUrl + '">'; }
              toast('Gambar diunggah. Tekan Simpan.', 'ok');
            });
          }).catch(galatToast);
        });
        ctx.el.onclick = function (e) {
          var t;
          if ((t = e.target.closest('[data-ke]'))) $('#s-' + t.getAttribute('data-ke'), ctx.el).scrollIntoView({ behavior: 'smooth', block: 'start' });
          if ((t = e.target.closest('[data-lebar]'))) { f.struk_lebar_mm.value = t.getAttribute('data-lebar'); $$('[data-lebar]', ctx.el).forEach(function (x) { x.classList.toggle('on', x === t); }); kotor(); pv(); }
          if ((t = e.target.closest('[data-pg]'))) { pgPilih = t.getAttribute('data-pg'); $('#pgKunci', ctx.el).value = ''; gambarPG(); }
          if ((t = e.target.closest('[data-pgcara]'))) { pgCara = t.getAttribute('data-pgcara'); gambarPG(); }
          if (e.target.closest('[data-pg-salin]')) salin(pg.webhook);
          if ((t = e.target.closest('[data-pg-simpan]'))) simpanPG(t).then(function (r) { toast(!r.aktif ? 'Tersimpan. Pelanggan membayar di kasir.' : (r.kasir ? 'Tersimpan. Pelanggan bisa memilih online atau kasir.' : 'Tersimpan. Pelanggan membayar online (cashless).') + (r.mode === 'uji' ? ' Masih mode uji: tidak ada uang asli yang masuk.' : ''), 'ok', 6000); }).catch(galatToast);
          if ((t = e.target.closest('[data-pg-hapus]'))) Modal.tanya('Hapus kunci gateway?', 'Pelanggan kembali membayar di kasir. Riwayat pesanan tidak berubah.', { ya: 'Hapus kunci', bahaya: true }).then(function (y) { if (y) simpanPG(t, { hapus_kunci: true, kunci: '' }).then(function () { toast('Kunci gateway dihapus.', 'ok'); }).catch(galatToast); });
          if (e.target.closest('[data-pinowner]')) aturPinOwner(function () { self.render(ctx); });
          if ((t = e.target.closest('[data-wamode]'))) { modeWA = t.getAttribute('data-wamode'); gambarWA(); }
          if ((t = e.target.closest('[data-wa-simpan]'))) simpanWA(t).then(function (r) { toast(r.mode === 'fonnte' ? 'Mode Fonnte aktif. Kasir akan mengirim struk otomatis.' : 'Mode WhatsApp kasir aktif.', 'ok'); }).catch(galatToast);
          if ((t = e.target.closest('[data-wa-hapus]'))) Modal.tanya('Hapus token Fonnte?', 'Struk WA kembali memakai WhatsApp di perangkat kasir.', { ya: 'Hapus token' }).then(function (y) {
            if (y) { modeWA = 'kasir'; simpanWA(t, { hapus_token: true, token: '' }).then(function () { toast('Token Fonnte dihapus. Struk WA memakai WhatsApp kasir.', 'ok'); }).catch(galatToast); }
          });
          if ((t = e.target.closest('[data-wa-uji]'))) {
            var btn = t, nomor = $('#waUji', ctx.el).value;
            (($('#waToken', ctx.el).value.trim() || wa.mode !== modeWA) ? simpanWA(btn) : Promise.resolve())
              .then(function () { return sibuk(btn, T('wa.test', { nomor: nomor }), 'Mengirim…'); })
              .then(function (r) { toast('Pesan uji terkirim ke ' + r.nomor + '. Cek WhatsApp nomor tersebut.', 'ok', 5000); }).catch(galatToast);
          }
          if ((t = e.target.closest('[data-simpan]'))) {
            var d = dataForm(f); ['harga_termasuk_pajak', 'pesan_di_luar_jam'].forEach(function (k) { d[k] = d[k] ? 'Y' : 'N'; });
            sibuk(t, T('settings.save', d, { lengkap: true, sesudah: [['auth.boot', {}]] })).then(function (res) {
              var b = res.sesudah && res.sesudah[0]; if (b && b.ok) Sesi.terapkanBoot(b.data);
              toast('Pengaturan disimpan.', 'ok'); Shell.gambar(true); Router.segarkan();
            })
              .catch(function (er) { if (!tampilGalat(f, er)) galatToast(er); });
          }
        };
      });
    }
  });
  function aturPinOwner(selesai) {
    var m = Modal.buka({ judul: 'PIN Otorisasi Owner', lebar: 'sempit', isi: '<form class="col" style="gap:12px"><div class="field"><label>Sandi owner (konfirmasi)</label><input name="sandi" type="password" autocomplete="current-password"></div><div class="field"><label>PIN baru 6 digit</label><input name="pin" inputmode="numeric" maxlength="6" autocomplete="off"></div></form>',
      kaki: '<button class="btn btn-secondary" data-tutup>Batal</button><button class="btn btn-primary" data-ok>Simpan PIN</button>' });
    $('[data-ok]', m.el).onclick = function () { var f = $('form', m.el); sibuk(this, T('owner.setPin', dataForm(f))).then(function () { m.tutup(); toast('PIN otorisasi disimpan.', 'ok'); selesai(); }).catch(function (er) { if (!tampilGalat(f, er)) galatToast(er); }); };
  }
})(window);
