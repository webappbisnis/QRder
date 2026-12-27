/* QRder — layar Kasir (Menunggu bayar + Siap antar + detail), Terima Pembayaran, Edit Pesanan, Pesanan Manual, Riwayat Transaksi,
 * Layar Dapur (kanban Antre → Diproses → Siap), Menu Habis, dan Pengaturan Printer. PRD §5.3, §5.4. */
(function (W) {
  'use strict';
  var pilihId = null;

  /* ------------------------------------------------------------------ KASIR */
  Router.daftar('kasir', {
    judul: 'Kasir', peran: ['owner', 'kasir'],
    render: function (ctx) {
      var me = Sesi.me, el = ctx.el;
      var gambarAtas = function () {
        el.innerHTML = kepala(me.peran === 'owner' ? 'Pesanan' : 'Kasir', tgl(Date.now()) + ' · ' + esc(me.nama),
          '<div class="row wrap">' + Ops.pilKoneksi() + Ops.tombolSuara() + '<a class="btn btn-secondary" href="#/manual">' + ik('plus', 18) + 'Pesanan Manual</a><a class="btn btn-secondary" href="#/riwayat">' + ik('riwayat', 18) + 'Riwayat</a></div>') +
          Ops.bannerSuara() + '<div id="lR"></div><div class="kasir"><section class="kolom-daftar" aria-label="Menunggu bayar"><header><h2>Menunggu bayar</h2><span class="jml" id="jM">0</span></header><div id="lM" class="col" style="gap:10px"></div></section>' +
          '<section class="kolom-daftar" aria-label="Siap antar"><header><h2>Siap antar</h2><span class="jml" id="jS">0</span></header><div id="lS" class="col" style="gap:10px"></div></section>' +
          '<aside class="detail-panel" id="dP" aria-live="polite"></aside></div>';
        gambar(Ops.data);
      };
      var gambar = function (data) {
        if (ctx.basi() || !$('#lM', el)) return;
        if (!data) { $('#lM', el).innerHTML = $('#lS', el).innerHTML = '<div class="sk" style="height:110px"></div><div class="sk" style="height:110px"></div>'; return; }
        var now = Ops.sekarang(), mb = data.filter(function (p) { return p.status === 'menunggu_bayar'; }).sort(function (a, b) { return a.t_masuk - b.t_masuk; });
        var sp = data.filter(function (p) { return p.status === 'siap'; }).sort(function (a, b) { return a.t_siap - b.t_siap; });
        $('#lR', el).innerHTML = Ops.refund.length ? '<section class="card col refund" aria-label="Uang yang harus dikembalikan"><div class="row">' + ik('peringatan', 20) + '<h2>Uang yang harus dikembalikan</h2><span class="jml">' + Ops.refund.length + '</span></div>' + Ops.refund.map(function (b) {
          return '<div class="refund-baris"><div class="grow"><b class="tnum">' + rp(b.jumlah) + '</b> · #' + esc(b.no) + (b.nama ? ' · ' + esc(b.nama) : '') + (b.meja ? ' · ' + esc(b.meja) : '') + (b.uji ? ' <span class="badge bd-info">Uji</span>' : '') + '<div class="kecil">' + esc(b.alasan) + '</div><div class="kecil muted">Kembalikan lewat dashboard ' + esc(b.penyedia) + ' (No. ' + esc(b.id) + ') atau tunai, lalu tandai.</div></div><button class="btn btn-secondary btn-sm" data-refund="' + esc(b.id) + '">Sudah dikembalikan</button></div>';
        }).join('') + '</section>' : '';
        $('#jM', el).textContent = mb.length; $('#jS', el).textContent = sp.length;
        if (!pilihId || !mb.some(function (p) { return p.id === pilihId; })) pilihId = mb.length ? mb[0].id : null;
        $('#lM', el).innerHTML = mb.length ? mb.map(function (p) {
          var sisa = p.tenggat - now, kelas = sisa < 5 * 60000 ? 'warn' : '';
          return '<button class="k-pesanan' + (p.id === pilihId ? ' pilih' : '') + (p._baru ? ' baru' : '') + '" data-pilih="' + p.id + '"><div class="row antara"><span class="no">#' + esc(p.no) + '</span>' + (p._baru ? '<span class="badge bd-oranye">Baru</span>' : '') + '<span class="kecil muted tnum">' + jam(p.t_masuk) + '</span></div>' + (p.nama ? '<div class="psn-nama">' + esc(p.nama) + '</div>' : '') +
            '<div class="kecil">' + esc(p.meja) + ' · ' + Komp.labelJenis(p.jenis) + (p.sumber === 'kasir' ? ' · manual' : '') + '</div><div class="row antara"><span class="kecil muted">' + p.items.reduce(function (n, i) { return n + i.qty; }, 0) + ' item</span><b class="tnum">' + rp(p.total) + '</b></div>' +
            (p.online ? '<span class="cd online">' + ik('hp', 14) + 'Sedang bayar online</span>' : '') + '<span class="cd ' + kelas + '">' + ik('timer', 14) + 'Batal otomatis ' + Math.max(0, Math.ceil(sisa / 60000)) + ' mnt</span></button>';
        }).join('') : '<div class="kosong">' + ilus('struk') + '<span>Belum ada pesanan menunggu bayar.</span></div>';
        $('#lS', el).innerHTML = sp.length ? sp.map(function (p) {
          var tunggu = now - p.t_siap, lama = tunggu > 5 * 60000;
          return '<div class="k-pesanan k-siap' + (p._baru ? ' baru' : '') + '"><div class="tujuan">' + (p.id_meja ? 'Siap antar → ' + esc(p.meja) : 'Siap diambil di kasir') + '</div>' + (p.nama ? '<div class="psn-nama">' + esc(p.nama) + '</div>' : '') +
            '<div class="kecil">#' + esc(p.no) + ' · ' + Komp.labelJenis(p.jenis) + ' · ' + p.items.reduce(function (n, i) { return n + i.qty; }, 0) + ' item</div>' +
            '<div class="row antara"><span class="cd ' + (lama ? 'bahaya' : '') + '">' + ik('jam', 14) + (lama ? '' : 'Menunggu ') + Math.floor(tunggu / 60000) + ' mnt</span>' +
            '<button class="btn btn-secondary btn-sm" data-lihat="' + p.id + '">Detail</button></div><button class="btn btn-primary btn-lg btn-blok" data-antar="' + p.id + '">' + ik('bel', 18) + 'Diantar</button></div>';
        }).join('') : '<div class="kosong">' + ilus('piring') + '<span>Belum ada pesanan yang siap diantar.</span></div>';
        gambarDetail(mb.filter(function (p) { return p.id === pilihId; })[0]);
      };
      var gambarDetail = function (p) {
        var d = $('#dP', el); if (!d) return;
        if (!p) { d.innerHTML = '<div class="kosong">' + ilus('struk') + '<span>Pilih pesanan untuk melihat detail.</span></div>'; return; }
        d.innerHTML = '<div class="row antara"><h2>#' + esc(p.no) + ' · ' + esc(p.meja) + '</h2><span class="badge bd-menunggu_bayar">Menunggu bayar</span></div>' +
          '<div class="seg"><button data-jenis="dine_in" class="' + (p.jenis !== 'take_away' ? 'on' : '') + '">' + ik('sendok', 16) + 'Makan di sini</button><button data-jenis="take_away" class="' + (p.jenis === 'take_away' ? 'on' : '') + '">' + ik('tas', 16) + 'Bawa pulang</button></div>' +
          (p.nama ? '<div class="atas-nama"><span>Atas nama</span><b>' + esc(p.nama) + '</b></div>' : '') + (p.catatan ? '<div class="catatan-teks">' + ik('pesan', 14) + esc(p.catatan) + '</div>' : '') +
          '<div>' + p.items.map(function (i) { return Komp.itemHtml(i); }).join('') + '</div>' + Komp.rincianHtml(p) +
          (p.revisi ? '<span class="badge bd-info">Revisi ke-' + p.revisi + '</span>' : '') +
          '<div class="col"><button class="btn btn-secondary" data-bill="' + p.id + '">' + ik('printer', 18) + 'Cetak Bill Sementara</button><button class="btn btn-secondary" data-edit="' + p.id + '">' + ik('edit', 18) + 'Edit Pesanan</button>' +
          '<button class="btn btn-ghost bahaya" data-batal="' + p.id + '">' + ik('larang', 18) + 'Batalkan</button><button class="btn btn-primary btn-lg" data-bayar="' + p.id + '">' + ik('uang', 18) + 'Terima Pembayaran</button></div>';
      };
      var cari = function (id) { return (Ops.data || []).filter(function (p) { return p.id === id; })[0]; };
      el.onclick = function (e) {
        var t;
        if ((t = e.target.closest('[data-pilih]'))) { pilihId = t.getAttribute('data-pilih'); var p0 = cari(pilihId); if (p0) delete p0._baru; gambar(Ops.data); if (W.innerWidth < 1200) $('#dP', el).scrollIntoView({ behavior: 'smooth' }); }
        else if ((t = e.target.closest('[data-refund]'))) { var idR = t.getAttribute('data-refund'), bR = Ops.refund.filter(function (x) { return x.id === idR; })[0]; if (bR) Modal.tanya('Uangnya sudah dikembalikan?', rp(bR.jumlah) + ' untuk pesanan #' + esc(bR.no) + '. Tandai hanya setelah uangnya benar-benar dikembalikan ke pelanggan.', { ya: 'Sudah dikembalikan' }).then(function (y) { if (y) T('pay.refunded', { id: idR }).then(function () { toast('Dicatat sudah dikembalikan.', 'ok'); Ops.tarik(true); }).catch(function (er) { galatToast(er); Ops.tarik(true); }); }); }
        else if ((t = e.target.closest('[data-antar]'))) { var id = t.getAttribute('data-antar'); sibuk(t, T('order.deliver', { id: id })).then(function () { toast('Pesanan diantar.', 'ok'); Ops.tarik(true); }).catch(galatToast); }
        else if ((t = e.target.closest('[data-bayar]'))) bayar(cari(t.getAttribute('data-bayar')));
        else if ((t = e.target.closest('[data-edit]'))) editPesanan(cari(t.getAttribute('data-edit')));
        else if ((t = e.target.closest('[data-batal]'))) batalkan(cari(t.getAttribute('data-batal')));
        else if ((t = e.target.closest('[data-bill]'))) { var pb = cari(t.getAttribute('data-bill')); Komp.struk().then(function (S) { S.pratinjau(pb, { jenis: 'bill' }); }); }
        else if ((t = e.target.closest('[data-lihat]'))) detailPesanan(cari(t.getAttribute('data-lihat')));
        else if ((t = e.target.closest('[data-jenis]'))) { var pj = cari(pilihId); if (pj && pj.jenis !== t.getAttribute('data-jenis')) T('order.update', { id: pj.id, revisi: pj.revisi, jenis: t.getAttribute('data-jenis'), items: barisDari(pj) }).then(function () { Ops.tarik(true); }).catch(galatBayar); }
      };
      Ops.pasangSuara(el, gambarAtas);
      gambarAtas();
      Ops.dengar(gambar); Ops.mulai();
      var detik = setInterval(function () { if (!ctx.basi()) gambar(Ops.data); }, 15000);
      ctx.pergi = function () { clearInterval(detik); Ops.henti(); };
    }
  });
  /* Pelanggan ternyata baru saja membayar online: bukan kesalahan kasir, cukup diberi tahu dan layar disegarkan. */
  function galatBayar(er) { if (er.code === 'SUDAH_DIBAYAR') { toast(er.message, 'ok', 6000); Ops.tarik(true); } else galatToast(er); }
  function barisDari(p) { return p.items.map(function (i) { return { id_detail: i.id, id_produk: i.id_produk, qty: i.qty, opsi: (i.addon || []).map(function (a) { return a.id; }).filter(Boolean), catatan: i.catatan }; }); }

  /* Terima Pembayaran: Tunai (uang diterima + tombol cepat + kembalian) / QRIS / Debit (EDC) */
  function bayar(p) {
    if (!p) return;
    var metode = 'tunai', total = p.total, s = Sesi.boot.set || {};
    var cepat = [total].concat([50000, 100000, 150000, 200000].filter(function (x) { return x > total; }).slice(0, 3));
    var m = Modal.buka({ judul: 'Terima Pembayaran · #' + p.no + (p.nama ? ' · ' + p.nama : ''), isi: '<div class="col" style="gap:16px"><div style="text-align:center"><div class="kecil muted">Total</div><div class="tnum" style="font-size:40px;line-height:48px;font-weight:800">' + rp(total) + '</div></div>' +
      (p.online ? '<div class="note info">' + ik('hp', 18) + '<span>Pelanggan ini sedang membuka halaman bayar online. Kalau uangnya diterima di sini, halaman itu ditutup otomatis.</span></div>' : '') + '<div id="peringatanStok"></div><div class="grid3" style="gap:10px">' + [['tunai', 'uang', 'Tunai', ''], ['qris', 'qr', 'QRIS', 'QRIS milik outlet'], ['edc', 'kartu', 'Debit (EDC)', '']].map(function (x) {
        return '<button class="btn btn-secondary" style="flex-direction:column;height:84px;border-radius:16px" data-m="' + x[0] + '">' + ik(x[1], 22) + x[2] + (x[3] ? '<small class="kecil muted" style="font-weight:400">' + x[3] + '</small>' : '') + '</button>';
      }).join('') + '</div><div id="areaMetode"></div>' +
      '<div class="field"><span class="label">Struk</span><div class="seg"><button type="button" data-struk="cetak">' + ik('printer', 16) + 'Cetak</button><button type="button" data-struk="wa">' + ik('pesan', 16) + 'Kirim WA</button></div></div>' +
      '<div class="field" id="areaWA" hidden><label for="inWA">Nomor WhatsApp pelanggan</label><input id="inWA" type="tel" inputmode="tel" autocomplete="off" placeholder="0812 3456 7890" style="font-size:18px;height:52px"><small id="stWA" class="muted">' +
      (s.struk_wa_mode === 'fonnte' ? 'Struk dikirim otomatis lewat Fonnte; Anda tetap di layar kasir.' : 'WhatsApp terbuka dengan struk terisi. Tekan Kirim, lalu kembali ke QRder.') + '</small></div></div>',
      kaki: '<button class="btn btn-secondary" data-tutup>Batal</button><button class="btn btn-primary btn-lg" data-lunas></button>' });
    var S = null; Komp.struk().then(function (x) { S = x; });                  // dimuat lebih awal: WhatsApp harus dibuka masih dalam ketukan kasir
    var pilihStruk = lokal.ambil('qrder_struk_pilih', 'cetak') === 'wa' ? 'wa' : 'cetak';
    var gambarStruk = function () {
      $$('[data-struk]', m.el).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-struk') === pilihStruk); });
      $('#areaWA', m.el).hidden = pilihStruk !== 'wa';
      $('[data-lunas]', m.el).innerHTML = pilihStruk === 'wa' ? ik('kirim', 18) + 'Lunas & Kirim WA' : ik('printer', 18) + 'Lunas & Cetak Struk';
    };
    gambarStruk();
    var gambar = function () {
      $$('[data-m]', m.el).forEach(function (b) { var on = b.getAttribute('data-m') === metode; b.style.background = on ? 'var(--accent-soft)' : ''; b.style.borderColor = on ? 'var(--accent)' : ''; b.style.borderWidth = on ? '2px' : ''; });
      $('#areaMetode', m.el).innerHTML = metode === 'tunai' ? '<div class="field"><label>Uang Diterima</label><input name="uang" inputmode="numeric" class="tnum" style="font-size:22px;height:56px" placeholder="0" autofocus></div>' +
        '<div class="row wrap">' + cepat.map(function (x, i) { return '<button class="chip" data-cepat="' + x + '">' + (i === 0 ? 'Uang Pas' : rp(x)) + '</button>'; }).join('') + '</div>' +
        '<div class="row antara"><span class="tebal">Kembalian</span><span id="kembali" class="tnum" style="font-size:24px;font-weight:800;color:var(--success)">Rp0</span></div>'
        : '<div class="field"><label>No. Referensi (opsional)</label><input name="ref" placeholder="Contoh: 1234 5678"></div>' + (metode === 'qris' && s.struk_qris ? '<img src="' + esc(s.struk_qris) + '" alt="QRIS outlet" style="max-width:220px;margin:0 auto;display:block;border-radius:12px">' : '');
      var u = $('[name=uang]', m.el); if (u) { u.addEventListener('input', hitung); setTimeout(function () { u.focus(); }, 30); }
    };
    var nilai = function () { return +String(($('[name=uang]', m.el) || {}).value || '').replace(/\D/g, ''); };
    var hitung = function () { var k = $('#kembali', m.el); if (!k) return; var v = nilai(); k.textContent = v >= total ? rp(v - total) : 'Kurang ' + rp(total - v); k.style.color = v >= total ? 'var(--success)' : 'var(--danger)'; };
    m.el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-m]'); if (b) { metode = b.getAttribute('data-m'); gambar(); }
      var c = e.target.closest('[data-cepat]'); if (c) { $('[name=uang]', m.el).value = angka(c.getAttribute('data-cepat')); hitung(); }
      var ps = e.target.closest('[data-struk]'); if (ps) { pilihStruk = ps.getAttribute('data-struk'); lokal.simpan('qrder_struk_pilih', pilihStruk); gambarStruk(); if (pilihStruk === 'wa') setTimeout(function () { $('#inWA', m.el).focus(); }, 30); }
      var l = e.target.closest('[data-lunas]'); if (!l) return;
      if (metode === 'tunai' && nilai() < total) { toast('Uang diterima kurang dari total.', 'galat'); return; }
      var nomor = '';
      if (pilihStruk === 'wa') {
        if (!S) { toast('Menyiapkan struk, tekan sekali lagi.', 'info', 2000); return; }
        nomor = S.nomorWA($('#inWA', m.el).value);
        var st = $('#stWA', m.el);
        if (!nomor) { st.textContent = 'Nomor WhatsApp belum benar. Contoh: 0812 3456 7890.'; st.style.color = 'var(--danger)'; $('#inWA', m.el).focus(); return; }
      }
      sibuk(l, T('order.pay', { id: p.id, metode: metode, uang_diterima: metode === 'tunai' ? nilai() : total, no_referensi: ($('[name=ref]', m.el) || {}).value || '' }), 'Memproses…').then(function (o) {
        m.tutup(); toast('Pembayaran #' + o.no + ' berhasil. Pesanan diteruskan ke dapur.', 'ok', 4000);
        Ops.tarik(true);
        if (pilihStruk === 'wa') S.kirimWA(o, nomor, { jenis: 'lunas' });
        else Komp.struk().then(function (x) { x.cetakOtomatis(o, { jenis: 'lunas' }); });
      }).catch(function (er) {
        if (er.code === 'STOK_TIDAK_CUKUP') $('#peringatanStok', m.el).innerHTML = '<div class="banner warn">' + ik('peringatan', 18) + esc(er.message) + '</div>';
        else galatBayar(er);
        if (er.code === 'KEDALUWARSA' || er.code === 'SUDAH_DIBAYAR') { m.tutup(); Ops.tarik(true); }
      });
    });
    $('#areaMetode', m.el).addEventListener('input', function (e) { if (e.target.name === 'uang') { var v = e.target.value.replace(/\D/g, ''); e.target.value = v ? angka(v) : ''; hitung(); } });
    gambar();
  }

  /* Edit pesanan sebelum lunas: tambah item, ubah jumlah/add-on/catatan, hapus. */
  function editPesanan(p) {
    if (!p) return;
    var items = barisDari(p), awal = JSON.stringify(items);
    var m = Modal.buka({ judul: 'Edit Pesanan #' + p.no + ' · ' + p.meja, lebar: 'lebar', isi: '<div class="grid2" style="align-items:start"><div id="ePil"></div><div class="col" style="gap:10px"><div class="row antara"><b>Isi pesanan</b><span class="badge bd-info">Revisi ke-' + (p.revisi + 1) + '</span></div><div id="eDaftar"></div><div id="eTotal"></div></div></div>',
      kaki: '<button class="btn btn-secondary" data-tutup>Batal</button><button class="btn btn-primary" data-simpan>Simpan Perubahan</button>' });
    var gambar = function () {
      var h = Komp.hitung(items);
      $('#eDaftar', m.el).innerHTML = items.length ? h.baris.map(function (b, i) {
        var diubah = !b.ref.id_detail || JSON.stringify(b.ref) !== JSON.stringify(JSON.parse(awal).filter(function (x) { return x.id_detail === b.ref.id_detail; })[0]);
        return '<div class="item-baris" style="' + (diubah ? 'background:var(--accent-soft);border-radius:10px;padding:8px' : '') + '"><div class="grow"><b>' + esc(b.nama_produk) + '</b>' + (b.addon && b.addon.length ? '<div class="addon-teks">' + esc(b.addon.map(function (a) { return a.opsi; }).join(', ')) + '</div>' : '') +
          (b.ref.catatan ? '<div class="catatan-teks">' + esc(b.ref.catatan) + '</div>' : '') + (b.galat ? '<div class="bahaya-teks kecil">' + esc(b.galat) + '</div>' : '') + '<span class="kecil tnum">' + rp(b.subtotal) + '</span></div>' +
          '<div class="col" style="align-items:flex-end;gap:4px"><div class="stepper kecil"><button data-q="' + i + '" data-d="-1">' + ik('minus', 14) + '</button><span>' + b.ref.qty + '</span><button data-q="' + i + '" data-d="1">' + ik('plus', 14) + '</button></div>' +
          '<div class="row"><button class="btn btn-ghost btn-sm" data-ubah="' + i + '">' + ik('edit', 14) + '</button><button class="btn btn-ghost btn-sm bahaya" data-hapus="' + i + '" aria-label="Hapus">' + ik('hapus', 14) + '</button></div></div></div>';
      }).join('') : '<div class="kosong kecil">Pesanan kosong. Tambahkan item atau batalkan pesanan.</div>';
      $('#eTotal', m.el).innerHTML = Komp.rincianHtml(h.total);
    };
    Komp.pemilih($('#ePil', m.el), function (x) { items.push(x); gambar(); });
    m.el.addEventListener('click', function (e) {
      var t;
      if ((t = e.target.closest('[data-q]'))) { var it = items[+t.getAttribute('data-q')]; it.qty = Math.max(1, Math.min(20, it.qty + +t.getAttribute('data-d'))); gambar(); }
      if ((t = e.target.closest('[data-hapus]'))) { items.splice(+t.getAttribute('data-hapus'), 1); gambar(); }
      if ((t = e.target.closest('[data-ubah]'))) {
        var i = +t.getAttribute('data-ubah'), x = items[i], pr = QR.harga.peta(Komp.katalog()).produk[x.id_produk];
        if (pr) Komp.pilihAddon(pr, x).then(function (y) { if (y) { y.id_detail = x.id_detail; items[i] = y; gambar(); } });
      }
      if ((t = e.target.closest('[data-simpan]'))) {
        if (!items.length) return toast('Pesanan tidak boleh kosong. Gunakan Batalkan.', 'warn');
        sibuk(t, T('order.update', { id: p.id, revisi: p.revisi, items: items })).then(function () { m.tutup(); toast('Pesanan #' + p.no + ' diperbarui.', 'ok'); Ops.tarik(true); })
          .catch(function (er) { galatBayar(er); if (er.code === 'CONFLICT' || er.code === 'SUDAH_DIBAYAR') { m.tutup(); Ops.tarik(true); } });
      }
    });
    gambar();
  }

  function batalkan(p) {
    if (!p) return;
    var m = Modal.buka({ judul: 'Batalkan pesanan #' + p.no + '?', lebar: 'sempit', isi: '<form class="col" style="gap:12px"><p class="muted">Pesanan belum dibayar. Stok tidak berubah.</p><div class="field"><label>Alasan (wajib)</label><textarea name="alasan" maxlength="200" placeholder="Contoh: pelanggan membatalkan"></textarea></div></form>',
      kaki: '<button class="btn btn-secondary" data-tutup>Kembali</button><button class="btn btn-danger" data-ok>Batalkan Pesanan</button>' });
    $('[data-ok]', m.el).onclick = function () {
      var f = $('form', m.el);
      sibuk(this, T('order.cancel', { id: p.id, alasan: f.alasan.value })).then(function () { m.tutup(); toast('Pesanan #' + p.no + ' dibatalkan.', 'ok'); Ops.tarik(true); }).catch(function (er) { if (er.code === 'SUDAH_DIBAYAR') m.tutup(); if (!tampilGalat(f, er)) galatBayar(er); });
    };
  }

  /* Batal setelah lunas: owner langsung; kasir wajib PIN owner. Stok dikembalikan. */
  W.batalLunas = function (p, selesai) {
    var kasir = Sesi.me.peran === 'kasir';
    var m = Modal.buka({ judul: 'Batalkan pesanan lunas #' + p.no + '?', lebar: 'sempit', isi: '<form class="col" style="gap:12px"><div class="note bahaya">' + ik('peringatan', 18) + '<span>' + (p.metode === 'online' ? 'Stok dikembalikan. Pesanan ini dibayar online, jadi uangnya dikembalikan dari dashboard payment gateway. Pengingatnya tampil di layar Kasir sampai ditandai selesai.' : 'Stok dikembalikan. Kembalikan uang pelanggan di kasir.') + '</span></div>' +
      '<div class="field"><label>Alasan (wajib)</label><textarea name="alasan" maxlength="200"></textarea></div>' + (kasir ? '<div class="field"><label>PIN Owner</label><input name="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></div>' : '') + '</form>',
      kaki: '<button class="btn btn-secondary" data-tutup>Kembali</button><button class="btn btn-danger" data-ok>Batalkan Pesanan</button>' });
    $('[data-ok]', m.el).onclick = function () {
      var f = $('form', m.el);
      sibuk(this, T('order.void', { id: p.id, alasan: f.alasan.value, pin: kasir ? f.pin.value : '' })).then(function () { m.tutup(); toast('Pesanan #' + p.no + ' dibatalkan. Stok dikembalikan.', 'ok'); if (selesai) selesai(); })
        .catch(function (er) { if (!tampilGalat(f, er)) galatToast(er); });
    };
  };

  function detailPesanan(p, opsi) {
    if (!p) return;
    opsi = opsi || {};
    var m = Modal.buka({ judul: '#' + p.no + ' · ' + p.meja, isi: '<div class="col" style="gap:12px"><div class="row wrap"><span class="badge bd-' + p.status + '">' + QR.ST_LABEL[p.status] + '</span><span class="kecil muted">' + tglJam(p.t_masuk) + ' · ' + Komp.labelJenis(p.jenis) + ' · ' + (p.sumber === 'kasir' ? 'Input kasir' : 'QR meja') + '</span></div>' +
      (p.nama ? '<div class="kecil">Atas nama: <b>' + esc(p.nama) + '</b></div>' : '') + '<div>' + p.items.map(function (i) { return Komp.itemHtml(i); }).join('') + '</div>' + Komp.rincianHtml(p) +
      (p.metode ? '<div class="rincian"><div><span>Metode</span><span>' + esc(({ tunai: 'Tunai', qris: 'QRIS', edc: 'Debit (EDC)', transfer: 'Transfer', online: 'Bayar online' })[p.metode] || p.metode) + '</span></div>' + (p.metode === 'tunai' ? '<div><span>Diterima</span><span>' + rp(p.uang) + '</span></div><div><span>Kembalian</span><span>' + rp(p.kembalian) + '</span></div>' : '') + (p.ref ? '<div><span>No. ref</span><span>' + esc(p.ref) + '</span></div>' : '') + '<div><span>Kasir</span><span>' + esc(p.kasir) + '</span></div></div>' : '') +
      (p.alasan_batal ? '<div class="note bahaya">' + esc(p.alasan_batal) + '</div>' : '') + '</div>',
      kaki: (QR.ST_TRANSAKSI[p.status] ? '<button class="btn btn-ghost bahaya" data-void>Batalkan</button><button class="btn btn-secondary" data-ulang>' + ik('printer', 18) + 'Cetak Ulang</button><button class="btn btn-secondary" data-kirimwa>' + ik('pesan', 18) + 'Kirim WA</button>' : '') + '<button class="btn btn-primary" data-tutup>Tutup</button>' });
    var v = $('[data-void]', m.el); if (v) v.onclick = function () { m.tutup(); batalLunas(p, opsi.selesai); };
    var u = $('[data-ulang]', m.el); if (u) u.onclick = function () { cetakUlang(p); };
    var w = $('[data-kirimwa]', m.el); if (w) w.onclick = function () { kirimStrukWA(p); };
  }
  /* Kirim struk pesanan lunas ke WhatsApp pelanggan (dari detail/riwayat): isi nomor → kirim. */
  function kirimStrukWA(p) {
    Komp.struk().then(function (S) {
      var fonnte = (Sesi.boot.set || {}).struk_wa_mode === 'fonnte';
      var m = Modal.buka({ judul: 'Kirim struk #' + p.no + ' ke WhatsApp', lebar: 'sempit',
        isi: '<div class="field"><label for="inWA2">Nomor WhatsApp pelanggan</label><input id="inWA2" type="tel" inputmode="tel" autocomplete="off" placeholder="0812 3456 7890" style="font-size:18px;height:52px"><small id="stWA2" class="muted">' +
          (fonnte ? 'Dikirim otomatis lewat Fonnte.' : 'WhatsApp terbuka dengan struk terisi. Tekan Kirim, lalu kembali ke QRder.') + '</small></div>',
        kaki: '<button class="btn btn-secondary" data-tutup>Batal</button><button class="btn btn-primary" data-ok>' + ik('kirim', 18) + 'Kirim</button>' });
      var inp = $('#inWA2', m.el); setTimeout(function () { inp.focus(); }, 30);
      var kirim = function () {
        var nomor = S.nomorWA(inp.value), st = $('#stWA2', m.el);
        if (!nomor) { st.textContent = 'Nomor WhatsApp belum benar. Contoh: 0812 3456 7890.'; st.style.color = 'var(--danger)'; inp.focus(); return; }
        m.tutup(); S.kirimWA(p, nomor, { jenis: 'lunas' });
      };
      $('[data-ok]', m.el).onclick = kirim;
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') kirim(); });
    });
  }
  W.detailPesanan = detailPesanan;
  function cetakUlang(p) {
    T('order.reprint', { id: p.id }).catch(function () { });
    Komp.struk().then(function (S) { S.pratinjau(p, { jenis: 'ulang' }); });
  }

  /* ------------------------------------------------------------------ PESANAN MANUAL */
  Router.daftar('manual', {
    judul: 'Pesanan Manual', peran: ['owner', 'kasir'],
    render: function (ctx) {
      var st = HST.manual = HST.manual || { items: [], id_meja: '', jenis: 'dine_in', nama: '' }, meja = Sesi.boot.meja || [];
      ctx.el.innerHTML = kepala('Pesanan Manual', 'Untuk pelanggan yang tidak scan QR atau pembeli bawa pulang.', '<a class="btn btn-secondary" href="#/kasir">' + ik('kiri', 18) + 'Kembali ke Kasir</a>') +
        '<div class="kasir" style="grid-template-columns:minmax(0,1.3fr) 380px"><div class="card" id="mPil"></div><aside class="detail-panel" id="mPanel"></aside></div>';
      var gambar = function () {
        var h = Komp.hitung(st.items);
        $('#mPanel', ctx.el).innerHTML = '<h2>Pesanan Baru</h2><div class="field"><label>Meja</label><select name="meja"><option value="">Tanpa meja (bawa pulang)</option>' + meja.map(function (x) { return '<option value="' + x.id + '"' + (st.id_meja === x.id ? ' selected' : '') + '>' + esc(x.nama) + (x.area ? ' · ' + esc(x.area) : '') + '</option>'; }).join('') + '</select></div>' +
          (st.id_meja ? '<div class="seg"><button data-j="dine_in" class="' + (st.jenis !== 'take_away' ? 'on' : '') + '">' + ik('sendok', 16) + 'Makan di sini</button><button data-j="take_away" class="' + (st.jenis === 'take_away' ? 'on' : '') + '">' + ik('tas', 16) + 'Bawa pulang</button></div>' : '<p class="kecil muted">Tanpa meja dicatat sebagai Bawa pulang; serahkan di kasir saat Siap.</p>') +
          '<div class="field"><label>Nama pemesan</label><input name="nama" maxlength="30" value="' + esc(st.nama) + '" placeholder="Contoh: Rina" required></div>' +
          '<div>' + (st.items.length ? h.baris.map(function (b, i) { return '<div class="item-baris"><div class="grow"><b>' + esc(b.nama_produk) + '</b>' + (b.addon && b.addon.length ? '<div class="addon-teks">' + esc(b.addon.map(function (a) { return a.opsi; }).join(', ')) + '</div>' : '') + (b.ref.catatan ? '<div class="catatan-teks">' + esc(b.ref.catatan) + '</div>' : '') + '<span class="kecil tnum">' + rp(b.subtotal) + '</span></div>' +
            '<div class="stepper kecil"><button data-q="' + i + '" data-d="-1">' + ik(b.ref.qty > 1 ? 'minus' : 'hapus', 14) + '</button><span>' + b.ref.qty + '</span><button data-q="' + i + '" data-d="1">' + ik('plus', 14) + '</button></div></div>'; }).join('') : '<div class="kosong kecil">' + ilus('cangkir') + 'Pilih produk di sebelah kiri.</div>') + '</div>' +
          Komp.rincianHtml(h.total) + '<button class="btn btn-primary btn-lg btn-blok" data-buat' + (st.items.length ? '' : ' disabled') + '>Buat Pesanan</button>';
      };
      Komp.pemilih($('#mPil', ctx.el), function (x) { st.items.push(x); gambar(); });
      ctx.el.addEventListener('click', function (e) {
        var t;
        if ((t = e.target.closest('[data-q]'))) { var it = st.items[+t.getAttribute('data-q')]; it.qty += +t.getAttribute('data-d'); if (it.qty <= 0) st.items.splice(+t.getAttribute('data-q'), 1); gambar(); }
        if ((t = e.target.closest('[data-j]'))) { st.jenis = t.getAttribute('data-j'); gambar(); }
        if ((t = e.target.closest('[data-buat]'))) {
          var nm = $('[name=nama]', ctx.el); st.nama = st.nama.replace(/\s+/g, ' ').trim();
          if (st.nama.length < 2) { nm.closest('.field').classList.add('salah'); nm.focus(); toast('Isi nama pemesan dulu.', 'warn'); return; }
          st.kunci = st.kunci || uid('mn-');
          sibuk(t, T('order.createManual', { id_meja: st.id_meja, jenis: st.jenis, nama: st.nama, items: st.items, kunci: st.kunci })).then(function (o) {
            HST.manual = null; pilihId = o.id; toast('Pesanan #' + o.no + ' masuk daftar Menunggu bayar.', 'ok'); Router.ke('kasir');
          }).catch(galatToast);
        }
      });
      ctx.el.addEventListener('change', function (e) { if (e.target.name === 'meja') { st.id_meja = e.target.value; if (!st.id_meja) st.jenis = 'take_away'; gambar(); } });
      ctx.el.addEventListener('input', function (e) { if (e.target.name === 'nama') { st.nama = e.target.value; e.target.closest('.field').classList.remove('salah'); } });
      gambar();
    }
  });

  /* ------------------------------------------------------------------ RIWAYAT TRANSAKSI */
  Router.daftar('riwayat', {
    judul: 'Riwayat Transaksi', peran: ['owner', 'kasir'], kerangka: 'tabel',
    muat: function (q) { var f = HST.riwayat || {}, h = hariStr(); return [['orders.history', { dari: f.dari || h, sampai: f.sampai || h }]]; },
    render: function (ctx) {
      var owner = Sesi.me.peran === 'owner', h = hariStr(), f = HST.riwayat = HST.riwayat || { dari: h, sampai: h, metode: '', status: '', q: '' };
      if (!owner) { f.dari = f.sampai = h; }
      var gambar = function (daftar) {
        if (ctx.basi()) return;
        var q = QR.normal(f.q), list = daftar.filter(function (o) { return (!f.metode || o.metode === f.metode) && (!f.status || o.status === f.status) && (!q || QR.normal('#' + o.no + ' ' + o.no + ' ' + o.meja + ' ' + (o.nama || '')).indexOf(q) >= 0); });
        var omzet = list.filter(function (o) { return QR.ST_TRANSAKSI[o.status]; }).reduce(function (n, o) { return n + o.total; }, 0);
        $('#tRiw', ctx.el).innerHTML = list.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>No. Pesanan</th><th>Waktu</th><th>Meja</th><th>Nama</th><th class="ang">Item</th><th class="ang">Total</th><th>Metode</th><th>Status</th><th>Kasir</th><th>Aksi</th></tr></thead><tbody>' +
          list.map(function (o) {
            return '<tr><td class="tebal">#' + esc(o.no) + '</td><td class="tnum">' + (f.dari !== f.sampai ? tgl(o.t_masuk) + ' ' : '') + jam(o.t_masuk) + '</td><td>' + esc(o.meja) + '</td><td>' + esc(o.nama || '–') + '</td><td class="ang">' + o.items.reduce(function (n, i) { return n + i.qty; }, 0) + '</td><td class="ang">' + rp(o.total) + '</td>' +
              '<td>' + esc(({ tunai: 'Tunai', qris: 'QRIS', edc: 'Debit', transfer: 'Transfer', online: 'Online' })[o.metode] || '–') + '</td><td><span class="badge bd-' + o.status + '">' + QR.ST_LABEL[o.status] + '</span></td><td>' + esc(o.kasir || '–') + '</td>' +
              '<td><div class="row">' + (QR.ST_TRANSAKSI[o.status] ? '<button class="btn btn-ghost btn-sm btn-ikon" data-cu="' + o.id + '" title="Cetak Ulang" aria-label="Cetak ulang">' + ik('printer', 16) + '</button>' : '') + '<button class="btn btn-ghost btn-sm btn-ikon" data-dt="' + o.id + '" title="Detail" aria-label="Detail">' + ik('mata', 16) + '</button></div></td></tr>';
          }).join('') + '</tbody></table></div><p class="kecil muted" style="margin-top:10px">' + list.length + ' pesanan · omzet ' + rp(omzet) + '</p>'
          : '<div class="card kosong">' + ilus('struk') + '<span>Tidak ada transaksi di rentang ini.</span></div>';
        ctx.daftar = list;
      };
      ctx.el.innerHTML = kepala('Riwayat Transaksi', owner ? 'Maksimal 31 hari per tampilan.' : 'Transaksi hari ini.', '<a class="btn btn-secondary" href="#/kasir">' + ik('kiri', 18) + 'Kasir</a>') +
        '<div class="card row wrap" style="margin-bottom:16px;gap:12px">' + (owner ? '<div class="field"><label>Dari</label><input type="date" name="dari" value="' + f.dari + '"></div><div class="field"><label>Sampai</label><input type="date" name="sampai" value="' + f.sampai + '"></div>' : '') +
        '<div class="field"><label>Metode</label><select name="metode"><option value="">Semua</option><option value="tunai">Tunai</option><option value="qris">QRIS</option><option value="edc">Debit</option><option value="online">Online</option></select></div>' +
        '<div class="field"><label>Status</label><select name="status"><option value="">Semua</option>' + ['lunas', 'diproses', 'siap', 'diantar', 'batal', 'kedaluwarsa', 'menunggu_bayar'].map(function (s) { return '<option value="' + s + '">' + QR.ST_LABEL[s] + '</option>'; }).join('') + '</select></div>' +
        '<div class="field grow"><label>Cari</label><input name="q" type="search" placeholder="Cari no. pesanan atau nama" value="' + esc(f.q) + '"></div></div><div id="tRiw"><div class="sk" style="height:240px"></div></div>';
      $('[name=metode]', ctx.el).value = f.metode; $('[name=status]', ctx.el).value = f.status;
      var muat = function (paksa) { return Q('orders.history', { dari: f.dari, sampai: f.sampai }, paksa ? { paksa: true } : {}).then(gambar).catch(function (er) { $('#tRiw', ctx.el).innerHTML = '<div class="note bahaya">' + esc(er.message) + '</div>'; }); };
      ctx.el.addEventListener('change', function (e) { if (e.target.name in f) { f[e.target.name] = e.target.value; if (e.target.name === 'dari' || e.target.name === 'sampai') muat(); else gambar(ctx.semua || []); } });
      ctx.el.addEventListener('input', debounce(function (e) { if (e.target.name === 'q') { f.q = e.target.value; Q('orders.history', { dari: f.dari, sampai: f.sampai }).then(gambar); } }, 200));
      ctx.el.addEventListener('click', function (e) {
        var t = e.target.closest('[data-dt],[data-cu]'); if (!t) return;
        var id = t.getAttribute('data-dt') || t.getAttribute('data-cu'), o = (ctx.daftar || []).filter(function (x) { return x.id === id; })[0];
        if (t.hasAttribute('data-cu')) cetakUlang(o); else detailPesanan(o, { selesai: function () { muat(true); } });
      });
      var asli = gambar; gambar = function (d) { ctx.semua = d; asli(d); };
      return muat();
    }
  });

  /* ------------------------------------------------------------------ LAYAR DAPUR */
  Router.daftar('dapur', {
    judul: 'Layar Dapur', peran: ['owner', 'kasir', 'dapur'],
    render: function (ctx) {
      var el = ctx.el, lihat = Sesi.me.peran === 'kasir', jamT;
      var atas = function () {
        el.innerHTML = '<div class="topbar"><button class="btn btn-secondary btn-ikon hamb" data-hamb aria-label="Menu">' + ik('hamburger', 20) + '</button><div class="judul"><h1>Layar Dapur</h1><p>' + esc(Sesi.boot.outlet.nama) + (lihat ? ' · mode lihat' : '') + '</p></div>' +
          '<span class="pil-koneksi" style="font-size:20px;height:48px">' + ik('jam', 20) + '<b id="jamDapur" class="tnum"></b></span>' + Ops.pilKoneksi() + Ops.tombolSuara() + '<button class="btn btn-secondary" data-habis>' + ik('larang', 18) + 'Menu Habis</button>' +
          '<button class="btn btn-secondary btn-ikon" data-layar aria-label="Layar penuh">' + ik('layar', 18) + '</button></div>' + Ops.bannerSuara() +
          '<div class="dapur"><section class="kolom-dapur kd-antre"><header>Antre <span id="nA">0</span></header><div id="kA" class="col" style="gap:12px"></div></section>' +
          '<section class="kolom-dapur kd-proses"><header>Diproses <span id="nP">0</span></header><div id="kP" class="col" style="gap:12px"></div></section>' +
          '<section class="kolom-dapur kd-siap"><header>Siap <span id="nS">0</span></header><div id="kS" class="col" style="gap:12px"></div><p class="kecil muted" style="text-align:center;margin-top:auto">Pesanan lain sudah diantar</p></section></div>';
        jalanJam(); gambar(Ops.data);
      };
      var jalanJam = function () { var j = $('#jamDapur', el); if (j) j.textContent = jam(Date.now()); };
      var tiket = function (p, kol) {
        var mulai = kol === 'A' ? p.t_bayar : kol === 'P' ? (p.t_proses || p.t_bayar) : p.t_siap, durasiMs = Ops.sekarang() - (p.t_bayar || p.t_masuk), merah = durasiMs > 10 * 60000;
        return '<article class="tiket' + (kol === 'A' && p._baruDapur ? ' baru' : '') + '"><div class="row antara"><span class="no">#' + esc(p.no) + '</span><span class="cd ' + (merah && kol !== 'S' ? 'bahaya' : '') + '" style="font-size:15px;height:30px">' + ik('timer', 16) + durasi(durasiMs) + '</span></div>' + (p.nama ? '<div class="psn-nama">' + esc(p.nama) + '</div>' : '') +
          '<div class="row wrap"><b>' + esc(p.meja) + '</b><span class="chip kecil' + (p.jenis === 'take_away' ? ' chip-bungkus' : '') + '" style="height:30px">' + ik(p.jenis === 'take_away' ? 'tas' : 'sendok', 16) + Komp.labelJenis(p.jenis) + '</span>' + '<span class="kecil muted">lunas ' + jam(p.t_bayar) + '</span></div><hr class="garis" style="margin:2px 0">' +
          p.items.map(function (i) { return '<div><div class="it">' + i.qty + '× ' + esc(i.nama) + '</div>' + (i.addon && i.addon.length ? '<div class="ao">' + esc(Komp.addonTeks(i)) + '</div>' : '') + (i.catatan ? '<div class="ct" style="margin-top:4px">' + esc(i.catatan) + '</div>' : '') + '</div>'; }).join('') +
          (p.catatan ? '<div class="ct">' + esc(p.catatan) + '</div>' : '') +
          (kol === 'S' ? '<div class="row" style="color:var(--text-muted);font-size:16px">' + ik('bel', 18) + (p.id_meja ? 'Menunggu diantar → ' + esc(p.meja) : 'Menunggu diambil di kasir') + '</div>'
            : lihat ? '' : kol === 'A' ? '<button class="btn btn-accent btn-blok" data-st="diproses" data-id="' + p.id + '">' + ik('putar', 20) + 'Mulai Proses</button>' : '<button class="btn btn-success btn-blok" data-st="siap" data-id="' + p.id + '">' + ik('cekBulat', 20) + 'Siap</button>') + '</article>';
      };
      var gambar = function (data) {
        if (ctx.basi() || !$('#kA', el)) return;
        if (!data) { ['kA', 'kP', 'kS'].forEach(function (k) { $('#' + k, el).innerHTML = '<div class="sk" style="height:160px"></div>'; }); return; }
        var kol = { A: data.filter(function (p) { return p.status === 'lunas'; }), P: data.filter(function (p) { return p.status === 'diproses'; }), S: data.filter(function (p) { return p.status === 'siap'; }) };
        kol.A.sort(function (a, b) { return a.t_bayar - b.t_bayar; }); kol.P.sort(function (a, b) { return a.t_proses - b.t_proses; }); kol.S.sort(function (a, b) { return a.t_siap - b.t_siap; });
        ['A', 'P', 'S'].forEach(function (k) {
          $('#n' + k, el).textContent = kol[k].length;
          $('#k' + k, el).innerHTML = kol[k].length ? kol[k].map(function (p) { return tiket(p, k); }).join('') : '<div class="kosong">' + ilus('piring') + '<span>Belum ada tiket</span></div>';
        });
      };
      el.onclick = function (e) {
        var b = e.target.closest('[data-st]');
        if (b) { b.disabled = true; T('kitchen.setStatus', { id: b.getAttribute('data-id'), status: b.getAttribute('data-st') }).then(function () { Ops.tarik(true); }).catch(function (er) { galatToast(er); Ops.tarik(true); }); }
        if (e.target.closest('[data-habis]')) bukaMenuHabis();
        if (e.target.closest('[data-layar]')) { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(function () { }); }
      };
      Ops.pasangSuara(el, atas);
      atas(); Ops.dengar(gambar); Ops.mulai();
      jamT = setInterval(function () { jalanJam(); gambar(Ops.data); }, 15000);
      ctx.pergi = function () { clearInterval(jamT); Ops.henti(); };
    }
  });

  /* ------------------------------------------------------------------ MENU HABIS (Kasir, Dapur, Owner) */
  function htmlHabis() {
    var k = Komp.katalog();
    // Menu yang stoknya dilacak owner sudah otomatis habis saat stok 0. Halaman ini untuk menu tanpa lacak stok
    // (mis. minuman racikan) atau bahan yang mendadak habis di tengah operasional (PRD KSR-15 / DPR-07).
    return '<div class="col" style="gap:8px"><div class="banner info">' + ik('info', 18) + '<span class="grow">Menu dengan <b>stok terlacak</b> otomatis habis saat stoknya 0 dan tersedia lagi setelah owner menambah stok. ' +
      'Pakai sakelar di sini untuk menu <b>tanpa lacak stok</b> atau saat bahan mendadak habis.</span></div>' + k.kategori.map(function (kat) {
      var ps = k.produk.filter(function (p) { return p.kat === kat.id; }); if (!ps.length) return '';
      return '<h3 style="margin-top:8px">' + esc(kat.nama) + '</h3>' + ps.map(function (p) {
        var stokNol = p.lacak && +p.stok <= 0, ket = p.lacak ? (stokNol ? 'Stok 0 · tambah stok di menu Stok (owner)' : 'Stok ' + p.stok + ' · otomatis habis saat 0') : 'Tanpa lacak stok';
        return '<label class="row antara card" style="padding:10px 14px' + (stokNol ? ';cursor:not-allowed' : '') + '"><span class="row grow" style="min-width:0"><span class="foto" style="width:44px;aspect-ratio:1;border-radius:10px">' + fotoHtml(p) + '</span><span class="grow" style="min-width:0"><b class="trunc" style="display:block">' + esc(p.nama) + '</b><span class="kecil muted trunc" style="display:block">' + esc(ket) + '</span></span></span>' +
          '<span class="badge ' + (p.status === 'aktif' ? 'bd-tersedia' : 'bd-habis') + '">' + (p.status === 'aktif' ? 'Tersedia' : 'Habis') + '</span><span class="saklar"><input type="checkbox" data-ket="' + p.id + '"' + (p.status === 'aktif' ? ' checked' : '') + (stokNol && p.status !== 'aktif' ? ' disabled' : '') + ' aria-label="' + esc(p.nama) + ' tersedia"><i></i></span></label>';
      }).join('');
    }).join('') + '</div>';
  }
  function pasangHabis(wadah, gambarUlang) {
    wadah.addEventListener('change', function (e) {
      var c = e.target.closest('[data-ket]'); if (!c) return;
      var id = c.getAttribute('data-ket'), status = c.checked ? 'aktif' : 'habis';
      T('product.setAvailability', { id: id, status: status }).then(function () {
        var p = QR.harga.peta(Komp.katalog()).produk[id]; if (p) p.status = status;
        toast((p ? p.nama : 'Produk') + (status === 'aktif' ? ' tersedia lagi' : ' ditandai habis'), 'ok'); gambarUlang();
      }).catch(function (er) { c.checked = !c.checked; galatToast(er); });
    });
  }
  function bukaMenuHabis() {
    var m = Modal.buka({ judul: 'Menu Habis', isi: '<div id="mh"></div>' });
    var g = function () { $('#mh', m.el).innerHTML = htmlHabis(); }; g(); pasangHabis(m.el, g);
  }
  Router.daftar('habis', {
    judul: 'Menu Habis', peran: ['owner', 'kasir', 'dapur'],
    render: function (ctx) {
      var g = function () { ctx.el.innerHTML = kepala('Menu Habis', 'Tandai menu habis atau tersedia. Pelanggan langsung melihat perubahan.') + '<div style="max-width:720px">' + htmlHabis() + '</div>'; };
      g(); pasangHabis(ctx.el, g);
    }
  });

  /* ------------------------------------------------------------------ PRINTER (per perangkat) */
  Router.daftar('printer', {
    judul: 'Printer', peran: ['owner', 'kasir'],
    render: function (ctx) {
      return Komp.struk().then(function (S) {
        var c = S.setelan();
        ctx.el.innerHTML = kepala('Pengaturan Printer', 'Disimpan di perangkat ini saja.') + '<div class="grid2" style="align-items:start"><div class="card col" style="gap:16px">' +
          '<div class="field"><span class="label">Cara cetak</span><div class="seg">' + [['bluetooth', 'Bluetooth'], ['rawbt', 'RawBT (Android)'], ['dialog', 'Dialog cetak']].map(function (x) { return '<button data-cara="' + x[0] + '" class="' + (c.cara === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>' +
          '<small>Bluetooth: Chrome Android/desktop. RawBT: pasang aplikasi RawBT di Android. Dialog cetak: printer USB/LAN di laptop.</small></div>' +
          '<div class="field"><span class="label">Lebar kertas</span><div class="seg">' + [[58, '58 mm'], [80, '80 mm']].map(function (x) { return '<button data-lebar="' + x[0] + '" class="' + (c.lebar === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div></div>' +
          '<p class="kecil muted">Saat menerima pembayaran, kasir memilih <b>Cetak</b> (langsung ke printer ini) atau <b>Kirim WA</b> (tidak mencetak).</p>' +
          '<div class="row wrap"><button class="btn btn-secondary" data-sambung>' + ik('bluetooth', 18) + 'Sambungkan Printer Bluetooth</button><button class="btn btn-primary" data-uji>' + ik('printer', 18) + 'Cetak Uji</button></div>' +
          '<p class="kecil" id="stPrinter">' + S.statusTeks() + '</p></div><div class="card"><h3>Pratinjau struk</h3><div id="pv" style="margin-top:12px"></div></div></div>';
        var pv = function () { $('#pv', ctx.el).innerHTML = S.htmlPratinjau(S.contoh(), { jenis: 'lunas' }); };
        pv();
        ctx.el.addEventListener('click', function (e) {
          var t;
          if ((t = e.target.closest('[data-cara]'))) { S.simpan({ cara: t.getAttribute('data-cara') }); Router.segarkan(); }
          if ((t = e.target.closest('[data-lebar]'))) { S.simpan({ lebar: +t.getAttribute('data-lebar') }); Router.segarkan(); }
          if (e.target.closest('[data-sambung]')) S.sambungBT().then(function () { $('#stPrinter', ctx.el).innerHTML = S.statusTeks(); }).catch(galatToast);
          if (e.target.closest('[data-uji]')) S.cetak(S.contoh(), { jenis: 'lunas', uji: true }).catch(galatToast);
        });
      });
    }
  });
})(window);
