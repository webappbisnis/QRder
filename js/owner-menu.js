/* QRder — panel Owner (2/2): Produk & Stok (produk, kategori, add-on, stok), Kustomisasi Menu (7 template + live preview),
 * Asisten AI (API Key Google AI Studio, Uji Koneksi, model, batas, uji coba), QR Meja (generator + cetak). */
(function (W) {
  'use strict';
  function segarkanBoot() { return Router.muatBoot().catch(function () { }); }
  function fotoKecil(p) { return '<span class="foto" style="width:48px;aspect-ratio:1;border-radius:10px;display:block">' + fotoHtml(p) + '</span>'; }
  var GRIP = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><g fill="currentColor"><circle cx="5" cy="3" r="1.5"/><circle cx="11" cy="3" r="1.5"/><circle cx="5" cy="8" r="1.5"/><circle cx="11" cy="8" r="1.5"/><circle cx="5" cy="13" r="1.5"/><circle cx="11" cy="13" r="1.5"/></g></svg>';
  /* Susun ulang daftar lokal: menu dalam ids bertukar posisi di antara slot miliknya (sama seperti server). */
  function urutkanLokal(arr, ids) { var set = {}, peta = {}, k = 0; ids.forEach(function (id) { set[id] = 1; }); arr.forEach(function (p) { if (set[p.id]) peta[p.id] = p; }); for (var i = 0; i < arr.length; i++) if (set[arr[i].id]) arr[i] = peta[ids[k++]]; }

  /* ================================================================== PRODUK & STOK */
  Router.daftar('produk', {
    judul: 'Produk & Stok', peran: ['owner'], kerangka: 'tabel',
    muat: function () { return [['product.list', {}], ['category.list', {}], ['addon.list', {}]]; },
    render: function (ctx) {
      var tab = ctx.q.tab || HST.produkTab || 'produk'; HST.produkTab = tab;
      var self = this;
      return Promise.all([Q('product.list', {}), Q('category.list', {}), Q('addon.list', {})]).then(function (h) {
        if (ctx.basi()) return;
        var d = { produk: h[0], kategori: h[1], grup: h[2] };
        ctx.el.innerHTML = kepala('Produk & Stok', 'Kelola menu, harga, add-on, dan stok.') + '<div class="tabs">' + [['produk', 'Produk'], ['kategori', 'Kategori & Add-on'], ['stok', 'Stok']].map(function (t) { return '<button data-tab="' + t[0] + '" class="' + (tab === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div><div id="tabIsi"></div>';
        ctx.el.onclick = function (e) { var t = e.target.closest('[data-tab]'); if (t) { HST.produkTab = t.getAttribute('data-tab'); Router.ke('produk', { tab: HST.produkTab }); } };
        var isi = $('#tabIsi', ctx.el), ulang = function () { Router.segarkan(); };
        if (tab === 'produk') tabProduk(isi, d, ulang); else if (tab === 'kategori') tabKategori(isi, d, ulang); else tabStok(isi, d, ctx.q.p, ulang);
      });
    }
  });

  function tabProduk(el, d, ulang) {
    var f = HST.produkF = HST.produkF || { q: '', kat: '', status: '' }, namaKat = {};
    d.kategori.forEach(function (k) { namaKat[k.id] = k.nama; });
    el.innerHTML = '<div class="row wrap" style="margin-bottom:16px;gap:10px"><label class="cari" style="max-width:360px">' + ik('search', 18) + '<input type="search" name="q" placeholder="Cari produk…" value="' + esc(f.q) + '"></label>' +
      '<select class="input" name="kat" style="width:auto"><option value="">Semua kategori</option>' + d.kategori.map(function (k) { return '<option value="' + k.id + '">' + esc(k.nama) + '</option>'; }).join('') + '</select>' +
      '<select class="input" name="status" style="width:auto"><option value="">Semua status</option><option value="aktif">Tersedia</option><option value="habis">Habis</option><option value="nonaktif">Nonaktif</option></select>' +
      '<button class="btn btn-primary kanan" data-baru>' + ik('plus', 18) + 'Tambah Produk</button></div><div id="tbl"></div>';
    $('[name=kat]', el).value = f.kat; $('[name=status]', el).value = f.status;
    var bisaGeser = function () { return !!f.kat && !f.q && !f.status; };
    var gambar = function () {
      var q = QR.normal(f.q), list = d.produk.filter(function (p) { return (!f.kat || p.kat === f.kat) && (!f.status || p.status === f.status) && (!q || QR.normal(p.nama).indexOf(q) >= 0); }), geser = bisaGeser();
      $('#tbl', el).innerHTML = !d.produk.length ? '<div class="card kosong">' + ilus('cangkir') + '<b>Belum ada produk.</b><span>Tambahkan menu pertamamu.</span><button class="btn btn-primary" data-baru>' + ik('plus', 18) + 'Tambah Produk</button></div>' :
        '<p class="kecil muted" style="margin:-6px 0 10px;display:flex;gap:6px;align-items:center">' + GRIP + (geser ? 'Seret pegangan ini untuk mengubah urutan. Menu paling atas tampil pertama di halaman pelanggan, cocok untuk menu promo.' : 'Pilih satu kategori untuk mengatur urutan menu dengan cara diseret.') + '</p>' +
        '<div class="tbl-wrap"><table class="tbl tbl-urut"><thead><tr><th class="sel-geser"><span class="sr">Urutan</span></th><th>Foto</th><th>Nama</th><th>Kategori</th><th class="ang">Harga Jual</th><th class="ang">HPP</th><th class="ang">Margin</th><th class="ang">Stok</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
        list.map(function (p) {
          var h = p.promo && p.promo < p.harga ? p.promo : p.harga, mg = h ? Math.round((h - p.hpp) / h * 100) : 0, wm = mg >= 50 ? 'var(--success)' : mg >= 30 ? 'var(--warning)' : 'var(--danger)';
          return '<tr data-id="' + p.id + '"><td class="sel-geser">' + (geser ? '<button type="button" class="pegangan" data-geser aria-label="Seret untuk mengubah urutan ' + esc(p.nama) + ' (atau tekan panah atas/bawah)">' + GRIP + '</button>' : '<span class="pegangan mati" title="Pilih satu kategori untuk mengatur urutan">' + GRIP + '</span>') + '</td><td>' + fotoKecil(p) + '</td><td><b>' + esc(p.nama) + '</b><div class="row wrap" style="gap:4px;margin-top:2px">' + p.label.map(function (l) { return '<span class="badge bd-netral">' + esc(l) + '</span>'; }).join('') + '</div></td><td>' + esc(namaKat[p.kat] || '–') + '</td>' +
            '<td class="ang">' + (p.promo ? '<span class="coret">' + rp(p.harga) + '</span><br>' + rp(p.promo) : rp(p.harga)) + '</td><td class="ang">' + rp(p.hpp) + '</td><td class="ang tebal" style="color:' + wm + '">' + mg + '%</td>' +
            '<td class="ang">' + (p.lacak ? (p.stok <= p.stok_min ? '<span style="color:var(--warning)">' + ik('peringatan', 14) + '</span> ' : '') + p.stok : '<span class="muted">–</span>') + '</td>' +
            '<td>' + (p.status === 'nonaktif' ? '<span class="badge bd-nonaktif">Nonaktif</span>' : '<label class="saklar"><input type="checkbox" data-ket="' + p.id + '"' + (p.status === 'aktif' ? ' checked' : '') + '><i></i><span class="kecil">' + (p.status === 'aktif' ? 'Tersedia' : 'Habis') + '</span></label>') + '</td>' +
            '<td><div class="row"><button class="btn btn-ghost btn-sm btn-ikon" data-ubah="' + p.id + '" aria-label="Ubah">' + ik('edit', 16) + '</button><button class="btn btn-ghost btn-sm btn-ikon" data-dup="' + p.id + '" aria-label="Duplikat" title="Duplikat">' + ik('salin', 16) + '</button></div></td></tr>';
        }).join('') + '</tbody></table></div><p class="kecil muted" style="margin-top:8px">' + list.length + ' dari ' + d.produk.length + ' produk</p>';
    };
    el.addEventListener('input', debounce(function (e) { if (e.target.name === 'q') { f.q = e.target.value; gambar(); } }, 150));
    el.addEventListener('change', function (e) {
      if (e.target.name === 'kat' || e.target.name === 'status') { f[e.target.name] = e.target.value; gambar(); }
      var c = e.target.closest('[data-ket]'); if (c) T('product.setAvailability', { id: c.getAttribute('data-ket'), status: c.checked ? 'aktif' : 'habis' }).then(function () { toast('Status diperbarui.', 'ok'); segarkanBoot(); ulang(); }).catch(function (er) { c.checked = !c.checked; galatToast(er); });
    });
    /* Seret urutan (mouse & sentuh) dengan pointer events; panah atas/bawah pada pegangan untuk keyboard. */
    var idsDom = function (tb) { return $$('tr[data-id]', tb).map(function (r) { return r.getAttribute('data-id'); }); };
    var simpanUrutan = function (ids) {
      urutkanLokal(d.produk, ids);
      T('product.reorder', { ids: ids }).then(function () { toast('Urutan menu disimpan.', 'ok', 1800); segarkanBoot(); }).catch(function (er) { galatToast(er); ulang(); });
    };
    var simpanTunda = debounce(function (tb) { simpanUrutan(idsDom(tb)); }, 700);
    /* Seret gaya Lynk: baris yang diseret melayang mengikuti jari/kursor, baris lain bergeser halus membuka celah
     * di posisi tujuan, lalu baris "mendarat" di celah itu. DOM baru diubah saat dilepas, jadi tidak ada lompatan. */
    var seret = null, LAJU = 'transform .22s cubic-bezier(.2, .8, .2, 1)';
    var aturGeser = function () {
      var s = seret, dy = s.yKini - s.yAwal, tengah = s.atas[s.i] + dy + s.tinggi[s.i] / 2, tuju = s.i;
      s.baris.forEach(function (r, j) {
        if (j === s.i) return;
        var c = s.atas[j] + s.tinggi[j] / 2, geser = 0;
        if (j > s.i && tengah > c) { geser = -s.tinggi[s.i]; tuju = Math.max(tuju, j); }
        else if (j < s.i && tengah < c) { geser = s.tinggi[s.i]; tuju = Math.min(tuju, j); }
        if (r._geser !== geser) { r._geser = geser; r.style.transform = geser ? 'translateY(' + geser + 'px)' : ''; }
      });
      s.tuju = tuju;
      s.tr.style.transform = 'translateY(' + dy + 'px) scale(1.015)';
    };
    var gulirTepi = function () {                       // gulir otomatis saat diseret mendekati tepi layar
      if (!seret) return;
      var y = seret.yLayar, v = y < 90 ? -Math.ceil((90 - y) / 5) : y > W.innerHeight - 90 ? Math.ceil((y - W.innerHeight + 90) / 5) : 0;
      if (v) { W.scrollBy(0, v); seret.yKini = seret.yLayar + W.scrollY; aturGeser(); }
      seret.raf = requestAnimationFrame(gulirTepi);
    };
    el.addEventListener('pointerdown', function (e) {
      var h = e.target.closest('[data-geser]'); if (!h || e.button > 0 || seret) return;
      e.preventDefault();
      var tr = h.closest('tr'), tb = tr.parentNode, baris = $$('tr[data-id]', tb), kotak = baris.map(function (r) { return r.getBoundingClientRect(); });
      seret = { tr: tr, tb: tb, id: e.pointerId, baris: baris, i: baris.indexOf(tr), yAwal: e.clientY + W.scrollY, yKini: e.clientY + W.scrollY, yLayar: e.clientY,
        atas: kotak.map(function (k) { return k.top + W.scrollY; }), tinggi: kotak.map(function (k) { return k.height; }) };
      seret.tuju = seret.i;
      baris.forEach(function (r) { r._geser = 0; r.style.transition = r === tr ? 'none' : LAJU; });
      tb.classList.add('sedang-seret'); tr.classList.add('diseret'); document.body.classList.add('menyeret');
      try { h.setPointerCapture(e.pointerId); } catch (x) { }
      seret.raf = requestAnimationFrame(gulirTepi);
    });
    el.addEventListener('pointermove', function (e) {
      if (!seret || e.pointerId !== seret.id) return;
      seret.yLayar = e.clientY; seret.yKini = e.clientY + W.scrollY; aturGeser();
    });
    var lepas = function (e) {
      if (!seret || e.pointerId !== seret.id) return;
      var s = seret, jarak = 0, k; seret = null; cancelAnimationFrame(s.raf);
      if (s.tuju > s.i) for (k = s.i + 1; k <= s.tuju; k++) jarak += s.tinggi[k];
      else for (k = s.tuju; k < s.i; k++) jarak -= s.tinggi[k];
      s.tr.style.transition = LAJU; s.tr.style.transform = 'translateY(' + jarak + 'px)';      // mendarat tepat di celah
      setTimeout(function () {
        s.baris.forEach(function (r) { r.style.transition = 'none'; r.style.transform = ''; r._geser = 0; });
        if (s.tuju !== s.i) s.tb.insertBefore(s.tr, s.tuju > s.i ? s.baris[s.tuju].nextElementSibling : s.baris[s.tuju]);
        s.tb.classList.remove('sedang-seret'); s.tr.classList.remove('diseret'); document.body.classList.remove('menyeret');
        void s.tb.offsetHeight; s.baris.forEach(function (r) { r.style.transition = ''; });
        if (s.tuju !== s.i) simpanUrutan(idsDom(s.tb));
      }, 220);
    };
    el.addEventListener('pointerup', lepas); el.addEventListener('pointercancel', lepas);
    el.addEventListener('keydown', function (e) {
      var h = e.target.closest('[data-geser]'); if (!h || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault();
      var tr = h.closest('tr'), tb = tr.parentNode, tuju = e.key === 'ArrowUp' ? tr.previousElementSibling : tr.nextElementSibling;
      if (!tuju) return;
      tb.insertBefore(tr, e.key === 'ArrowUp' ? tuju : tuju.nextElementSibling); h.focus(); simpanTunda(tb);
    });
    el.addEventListener('click', function (e) {
      var t;
      if (e.target.closest('[data-baru]')) formProduk(null, d, ulang);
      if ((t = e.target.closest('[data-ubah]'))) formProduk(d.produk.filter(function (p) { return p.id === t.getAttribute('data-ubah'); })[0], d, ulang);
      if ((t = e.target.closest('[data-dup]'))) T('product.duplicate', { id: t.getAttribute('data-dup') }).then(function (p) { toast('Disalin sebagai "' + p.nama + '" (nonaktif).', 'ok'); ulang(); }).catch(galatToast);
    });
    gambar();
  }

  function formProduk(p, d, ulang) {
    var x = p ? JSON.parse(JSON.stringify(p)) : { nama: '', kat: (d.kategori[0] || {}).id || '', desk: '', harga: '', promo: '', promo_mulai: '', promo_selesai: '', hpp: '', lacak: false, stok: 0, stok_min: 5, status: 'aktif', label: [], tag: [], grup: [], foto_id: '', foto: '' };
    var m = Modal.buka({ judul: p ? 'Ubah Produk' : 'Tambah Produk', kelas: 'drawer', isi: '<form class="col" style="gap:14px" id="fp">' +
      '<label class="drop" id="dropFoto">' + (x.foto ? '<img src="' + esc(x.foto) + '" alt="">' : ik('gambar', 28) + '<span>Pilih foto produk</span>') + '<small>Foto mendatar, maks 5 MB. Dipotong 4:3 dan diperkecil otomatis</small><input type="file" accept="image/jpeg,image/png,image/webp" hidden></label>' +
      '<div class="field"><label>Nama Produk</label><input name="nama" maxlength="60" value="' + esc(x.nama) + '"></div>' +
      '<div class="field"><label>Kategori</label><select name="kat">' + d.kategori.map(function (k) { return '<option value="' + k.id + '"' + (x.kat === k.id ? ' selected' : '') + '>' + esc(k.nama) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label>Deskripsi</label><textarea name="desk" maxlength="300">' + esc(x.desk) + '</textarea><small class="tnum" id="hitDesk">' + x.desk.length + '/300</small></div>' +
      '<div class="grid2"><div class="field"><label>Harga Jual</label><input name="harga" inputmode="numeric" value="' + x.harga + '"></div><div class="field"><label>HPP</label><input name="hpp" inputmode="numeric" value="' + x.hpp + '"></div></div>' +
      '<div class="card" style="box-shadow:none;background:var(--bg-panel)" id="kartuMargin"></div>' +
      '<div class="grid2"><div class="field"><label>Harga Promo</label><input name="promo" inputmode="numeric" value="' + (x.promo || '') + '" placeholder="Kosong = tidak promo"></div><div class="field"><label>Periode promo</label><div class="row"><input name="promo_mulai" type="date" value="' + x.promo_mulai + '"><input name="promo_selesai" type="date" value="' + x.promo_selesai + '"></div></div></div>' +
      '<label class="saklar"><input type="checkbox" name="lacak"' + (x.lacak ? ' checked' : '') + '><i></i>Lacak Stok</label>' +
      '<div class="grid2" id="areaStok"' + (x.lacak ? '' : ' hidden') + '><div class="field"><label>Stok' + (p ? ' (ubah = penyesuaian)' : ' awal') + '</label><input name="stok" type="number" min="0" value="' + x.stok + '"></div><div class="field"><label>Stok Minimum</label><input name="stok_min" type="number" min="0" value="' + x.stok_min + '"></div></div>' +
      '<div class="field"><span class="label">Label</span><div class="row wrap">' + QR.LABEL_PRODUK.map(function (l) { return '<button type="button" class="chip kecil' + (x.label.indexOf(l) >= 0 ? ' on' : '') + '" data-label="' + l + '">' + l + '</button>'; }).join('') + '</div></div>' +
      '<div class="field"><span class="label">Tag untuk Asisten AI</span>' + Object.keys(QR.TAG_AI).map(function (g) { return '<div class="row wrap" style="gap:6px"><span class="kecil muted" style="width:64px">' + g + '</span>' + QR.TAG_AI[g].map(function (t) { return '<button type="button" class="chip kecil' + (x.tag.indexOf(t) >= 0 ? ' on' : '') + '" data-tag="' + t + '">' + t + '</button>'; }).join('') + '</div>'; }).join('') + '</div>' +
      '<div class="field"><span class="label">Grup Add-on</span>' + (d.grup.length ? d.grup.map(function (g) { return '<label class="cek"><input type="checkbox" data-grup="' + g.id + '"' + (x.grup.indexOf(g.id) >= 0 ? ' checked' : '') + '>' + esc(g.nama) + ' <span class="kecil muted">· ' + (g.tipe === 'satu' ? 'Pilih satu' : 'Pilih banyak') + (g.wajib ? ' · Wajib' : '') + '</span></label>'; }).join('') : '<span class="kecil muted">Belum ada grup add-on.</span>') + '</div>' +
      '<div class="field"><label>Status</label><select name="status"><option value="aktif">Tersedia</option><option value="habis">Habis</option><option value="nonaktif">Nonaktif (disembunyikan)</option></select></div></form>',
      kaki: '<button class="btn btn-secondary" data-tutup>Batal</button><button class="btn btn-primary" data-simpan>Simpan Produk</button>' });
    var f = $('#fp', m.el); f.status.value = x.status;
    var margin = function () {
      var h = +f.promo.value || +f.harga.value || 0, hpp = +f.hpp.value || 0, mg = h ? Math.round((h - hpp) / h * 100) : 0, pr = +f.promo.value, hj = +f.harga.value;
      $('#kartuMargin', m.el).innerHTML = '<div class="row antara"><span>Margin</span><b class="tnum" style="color:' + (mg >= 50 ? 'var(--success)' : mg >= 30 ? 'var(--warning)' : 'var(--danger)') + '">' + rp(h - hpp) + ' · ' + mg + '%</b></div>' +
        (hpp && hj && hpp >= hj ? '<div class="bahaya-teks kecil">HPP lebih besar atau sama dengan harga jual.</div>' : '') + (pr && hj && pr >= hj ? '<div class="bahaya-teks kecil">Harga promo harus lebih kecil dari harga jual.</div>' : '');
    };
    margin();
    f.addEventListener('input', function (e) { if (/harga|hpp|promo/.test(e.target.name)) margin(); if (e.target.name === 'desk') $('#hitDesk', m.el).textContent = e.target.value.length + '/300'; });
    f.addEventListener('change', function (e) {
      if (e.target.name === 'lacak') $('#areaStok', m.el).hidden = !e.target.checked;
      if (e.target.type === 'file' && e.target.files[0]) {
        var drop = $('#dropFoto', m.el); drop.style.opacity = '.6';
        kompresGambar(e.target.files[0], { maksKB: 100, kecil: 480 }).then(function (g) { drop.innerHTML = '<img src="' + g.dataUrl + '" alt=""><small>Mengunggah…</small>'; return T('upload.photo', { base64: g.base64, kecil: g.kecil || '', mime: g.mime, jenis: 'produk' }); })
          .then(function (r) { x.foto_id = r.id; drop.style.opacity = '1'; $('small', drop).textContent = 'Foto siap'; })
          .catch(function (er) { drop.style.opacity = '1'; galatToast(er); });
      }
    });
    m.el.addEventListener('click', function (e) {
      var t;
      if ((t = e.target.closest('[data-label]'))) { var l = t.getAttribute('data-label'), i = x.label.indexOf(l); if (i >= 0) x.label.splice(i, 1); else x.label.push(l); t.classList.toggle('on'); }
      if ((t = e.target.closest('[data-tag]'))) { var g = t.getAttribute('data-tag'), j = x.tag.indexOf(g); if (j >= 0) x.tag.splice(j, 1); else x.tag.push(g); t.classList.toggle('on'); }
      if ((t = e.target.closest('[data-simpan]'))) {
        var v = dataForm(f);
        var kirim = { id: p ? p.id : '', nama: v.nama, kat: v.kat, desk: v.desk, harga: v.harga, hpp: v.hpp || 0, promo: v.promo, promo_mulai: v.promo_mulai, promo_selesai: v.promo_selesai, lacak: v.lacak, stok: v.stok, stok_min: v.stok_min, status: v.status,
          label: x.label, tag: x.tag, grup: $$('[data-grup]', m.el).filter(function (c) { return c.checked; }).map(function (c) { return c.getAttribute('data-grup'); }), foto_id: x.foto_id };
        sibuk(t, T('product.save', kirim)).then(function () { m.tutup(); toast('Produk disimpan.', 'ok'); segarkanBoot(); ulang(); }).catch(function (er) { if (!tampilGalat(f, er)) galatToast(er); });
      }
    });
  }

  function tabKategori(el, d, ulang) {
    el.innerHTML = '<div class="grid2" style="align-items:start"><div class="card"><div class="card-h"><div><h2>Kategori</h2><p>Urutan tampil di menu pelanggan</p></div><button class="btn btn-primary btn-sm" data-kat-baru>' + ik('plus', 16) + 'Tambah Kategori</button></div><div class="col" style="gap:6px">' +
      d.kategori.map(function (k, i) {
        return '<div class="row" style="padding:8px;border:1px solid var(--border);border-radius:12px"><span class="muted">' + ik('geser', 18) + '</span><span class="grow"><b>' + esc(k.nama) + '</b> <span class="kecil muted">· ' + k.produk + ' produk</span></span>' +
          '<button class="btn btn-ghost btn-sm btn-ikon" data-naik="' + i + '" aria-label="Naikkan"' + (i ? '' : ' disabled') + '>▲</button><button class="btn btn-ghost btn-sm btn-ikon" data-turun="' + i + '" aria-label="Turunkan"' + (i < d.kategori.length - 1 ? '' : ' disabled') + '>▼</button>' +
          '<label class="saklar"><input type="checkbox" data-kat-aktif="' + k.id + '"' + (k.aktif ? ' checked' : '') + '><i></i></label><button class="btn btn-ghost btn-sm btn-ikon" data-kat="' + k.id + '" aria-label="Ubah">' + ik('edit', 16) + '</button></div>';
      }).join('') + '</div></div>' +
      '<div class="card"><div class="card-h"><div><h2>Grup Add-on</h2><p>Ukuran, level gula, topping, dll.</p></div><button class="btn btn-primary btn-sm" data-grup-baru>' + ik('plus', 16) + 'Tambah Grup</button></div><div class="col" style="gap:10px">' +
      (d.grup.length ? d.grup.map(function (g) {
        return '<div style="padding:12px;border:1px solid var(--border);border-radius:14px' + (g.aktif ? '' : ';opacity:.55') + '"><div class="row antara"><b>' + esc(g.nama) + '</b><span class="kecil muted">' + (g.tipe === 'satu' ? 'Pilih satu' : 'Pilih banyak' + (g.maks ? ' (maks ' + g.maks + ')' : '')) + ' · ' + (g.wajib ? 'Wajib' : 'Opsional') + '</span></div>' +
          '<div class="row wrap" style="margin:8px 0">' + g.opsi.filter(function (o) { return o.aktif; }).map(function (o) { return '<span class="opsi-pil' + (o.bawaan ? ' on' : '') + '">' + esc(o.nama) + (o.harga ? ' +' + angka(o.harga) : '') + '</span>'; }).join('') + '</div>' +
          '<div class="row antara"><span class="kecil muted">Dipakai di ' + g.produk.length + ' produk</span><div class="row"><button class="btn btn-ghost btn-sm" data-pakai="' + g.id + '">Terapkan ke produk</button><button class="btn btn-ghost btn-sm" data-grup="' + g.id + '">' + ik('edit', 16) + 'Ubah</button></div></div></div>';
      }).join('') : '<p class="muted kecil">Belum ada grup add-on.</p>') + '</div></div></div>';
    var kat = function (id) { return d.kategori.filter(function (k) { return k.id === id; })[0]; }, grup = function (id) { return d.grup.filter(function (g) { return g.id === id; })[0]; };
    el.onclick = function (e) {
      var t;
      if (e.target.closest('[data-kat-baru]')) formKategori(null, ulang);
      if ((t = e.target.closest('[data-kat]'))) formKategori(kat(t.getAttribute('data-kat')), ulang);
      if ((t = e.target.closest('[data-naik],[data-turun]'))) {
        var i = +(t.getAttribute('data-naik') || t.getAttribute('data-turun')), j = t.hasAttribute('data-naik') ? i - 1 : i + 1, ids = d.kategori.map(function (k) { return k.id; });
        var s = ids[i]; ids[i] = ids[j]; ids[j] = s;
        T('category.reorder', { ids: ids }).then(function () { segarkanBoot(); ulang(); }).catch(galatToast);
      }
      if (e.target.closest('[data-grup-baru]')) formGrup(null, ulang);
      if ((t = e.target.closest('[data-grup]'))) formGrup(grup(t.getAttribute('data-grup')), ulang);
      if ((t = e.target.closest('[data-pakai]'))) terapkanGrup(grup(t.getAttribute('data-pakai')), d.produk, ulang);
    };
    el.onchange = function (e) { var c = e.target.closest('[data-kat-aktif]'); if (c) { var k = kat(c.getAttribute('data-kat-aktif')); T('category.save', { id: k.id, nama: k.nama, ikon: k.ikon, aktif: c.checked }).then(function () { segarkanBoot(); }).catch(galatToast); } };
  }
  function formKategori(k, ulang) {
    var m = Modal.buka({ judul: k ? 'Ubah Kategori' : 'Tambah Kategori', lebar: 'sempit', isi: '<form class="col" style="gap:12px"><div class="field"><label>Nama</label><input name="nama" maxlength="40" value="' + esc(k ? k.nama : '') + '"></div>' +
      '<div class="field"><label>Ikon</label><select name="ikon"><option value="coffee">☕ Kopi</option><option value="cup-soda">🧋 Minuman</option><option value="utensils">🍛 Makanan</option><option value="cookie">🍟 Camilan</option><option value="cake">🍰 Dessert</option></select></div></form>',
      kaki: '<button class="btn btn-secondary" data-tutup>Batal</button><button class="btn btn-primary" data-ok>Simpan</button>' });
    var f = $('form', m.el); if (k && k.ikon) f.ikon.value = k.ikon;
    $('[data-ok]', m.el).onclick = function () { sibuk(this, T('category.save', { id: k ? k.id : '', nama: f.nama.value, ikon: f.ikon.value, aktif: k ? k.aktif : true })).then(function () { m.tutup(); segarkanBoot(); ulang(); }).catch(function (er) { if (!tampilGalat(f, er)) galatToast(er); }); };
  }
  function formGrup(g, ulang) {
    var opsi = g ? g.opsi.filter(function (o) { return o.aktif; }).map(function (o) { return Object.assign({}, o); }) : [{ nama: '', harga: 0, bawaan: true }];
    var m = Modal.buka({ judul: g ? 'Ubah Grup Add-on' : 'Tambah Grup Add-on', kelas: 'drawer', isi: '<form class="col" style="gap:14px"><div class="field"><label>Nama grup</label><input name="nama" maxlength="40" value="' + esc(g ? g.nama : '') + '" placeholder="Contoh: Ukuran"></div>' +
      '<div class="field"><span class="label">Tipe</span><div class="seg"><button type="button" data-tipe="satu" class="' + (!g || g.tipe === 'satu' ? 'on' : '') + '">Pilih satu</button><button type="button" data-tipe="banyak" class="' + (g && g.tipe === 'banyak' ? 'on' : '') + '">Pilih banyak</button></div></div>' +
      '<div class="grid2"><label class="saklar"><input type="checkbox" name="wajib"' + (g && g.wajib ? ' checked' : '') + '><i></i>Wajib dipilih</label><div class="field" id="fMaks"' + (g && g.tipe === 'banyak' ? '' : ' hidden') + '><label>Maks pilihan</label><input name="maks" type="number" min="0" value="' + (g ? g.maks : 0) + '"></div></div>' +
      '<label class="saklar"><input type="checkbox" name="aktif"' + (!g || g.aktif ? ' checked' : '') + '><i></i>Aktif</label><div class="field"><span class="label">Pilihan</span><div id="dOpsi" class="col" style="gap:8px"></div><button type="button" class="btn btn-secondary btn-sm" data-opsi-baru style="align-self:flex-start">' + ik('plus', 16) + 'Tambah pilihan</button></div></form>',
      kaki: '<button class="btn btn-secondary" data-tutup>Batal</button><button class="btn btn-primary" data-ok>Simpan Grup</button>' });
    var tipe = g ? g.tipe : 'satu', f = $('form', m.el);
    var gambar = function () {
      $('#dOpsi', m.el).innerHTML = opsi.map(function (o, i) {
        return '<div class="row"><input class="input" data-on="' + i + '" value="' + esc(o.nama) + '" placeholder="Nama pilihan" style="flex:2"><input class="input" data-oh="' + i + '" inputmode="numeric" value="' + (o.harga || 0) + '" style="flex:1" aria-label="Harga tambahan">' +
          '<label class="cek kecil" title="Terpilih otomatis"><input type="checkbox" data-ob="' + i + '"' + (o.bawaan ? ' checked' : '') + '>Bawaan</label><button type="button" class="btn btn-ghost btn-sm btn-ikon bahaya" data-oh-x="' + i + '" aria-label="Hapus">' + ik('hapus', 16) + '</button></div>';
      }).join('');
    };
    gambar();
    m.el.addEventListener('input', function (e) { var t = e.target; if (t.hasAttribute('data-on')) opsi[+t.getAttribute('data-on')].nama = t.value; if (t.hasAttribute('data-oh')) opsi[+t.getAttribute('data-oh')].harga = +t.value.replace(/\D/g, '') || 0; });
    m.el.addEventListener('change', function (e) { var t = e.target; if (t.hasAttribute('data-ob')) { if (tipe === 'satu' && t.checked) opsi.forEach(function (o) { o.bawaan = false; }); opsi[+t.getAttribute('data-ob')].bawaan = t.checked; gambar(); } });
    m.el.addEventListener('click', function (e) {
      var t;
      if ((t = e.target.closest('[data-tipe]'))) { tipe = t.getAttribute('data-tipe'); $$('[data-tipe]', m.el).forEach(function (x) { x.classList.toggle('on', x === t); }); $('#fMaks', m.el).hidden = tipe !== 'banyak'; }
      if (e.target.closest('[data-opsi-baru]')) { opsi.push({ nama: '', harga: 0, bawaan: false }); gambar(); }
      if ((t = e.target.closest('[data-oh-x]'))) { opsi.splice(+t.getAttribute('data-oh-x'), 1); gambar(); }
      if ((t = e.target.closest('[data-ok]'))) sibuk(t, T('addon.saveGroup', { id: g ? g.id : '', nama: f.nama.value, tipe: tipe, wajib: f.wajib.checked, maks: f.maks.value, aktif: f.aktif.checked, opsi: opsi }))
        .then(function () { m.tutup(); toast('Grup add-on disimpan.', 'ok'); segarkanBoot(); ulang(); }).catch(function (er) { if (!tampilGalat(f, er)) galatToast(er); });
    });
  }
  function terapkanGrup(g, produk, ulang) {
    var m = Modal.buka({ judul: 'Terapkan "' + g.nama + '" ke produk', isi: '<div class="col" style="gap:6px">' + produk.filter(function (p) { return p.status !== 'nonaktif'; }).map(function (p) { return '<label class="cek"><input type="checkbox" value="' + p.id + '"' + (g.produk.indexOf(p.id) >= 0 ? ' checked' : '') + '>' + esc(p.nama) + '</label>'; }).join('') + '</div>',
      kaki: '<button class="btn btn-secondary" data-tutup>Batal</button><button class="btn btn-primary" data-ok>Simpan</button>' });
    $('[data-ok]', m.el).onclick = function () { sibuk(this, T('addon.assign', { id_grup: g.id, produk: $$('input:checked', m.el).map(function (c) { return c.value; }) })).then(function () { m.tutup(); toast('Diterapkan.', 'ok'); segarkanBoot(); ulang(); }).catch(galatToast); };
  }

  function tabStok(el, d, pilihAwal, ulang) {
    var sub = pilihAwal ? 'masuk' : (HST.stokTab || 'opname'), aktif = d.produk.filter(function (p) { return p.status !== 'nonaktif'; });
    var lacak = aktif.filter(function (p) { return p.lacak; }), bebas = aktif.filter(function (p) { return !p.lacak; }), namaKat = {};
    d.kategori.forEach(function (k) { namaKat[k.id] = k.nama; });
    el.innerHTML = '<div class="note info" style="margin-bottom:16px">' + ik('info', 18) + '<span><b>Stok di QRder dihitung per menu jadi</b> yang bisa dihitung satuannya, misalnya croissant, kue potong, atau minuman botol. ' +
      'Menu yang dibuat saat dipesan (kopi, teh, nasi goreng) tidak perlu dilacak; cukup tandai <b>Tersedia/Habis</b>. Stok bahan baku (biji kopi, susu, gula) belum didukung di versi ini.</span></div>' +
      '<div class="seg" style="max-width:600px;margin-bottom:16px">' + [['opname', 'Stok Saat Ini & Hitung Fisik'], ['masuk', 'Stok Masuk'], ['riwayat', 'Riwayat Mutasi']].map(function (x) { return '<button data-sub="' + x[0] + '" class="' + (sub === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div><div id="stokIsi"></div>';
    var isi = $('#stokIsi', el);
    var tabelBebas = function () {
      return bebas.length ? '<div class="card" style="margin-top:16px"><div class="card-h"><div><h3>Menu yang tidak dilacak stoknya (' + bebas.length + ')</h3><p>Ketersediaannya diatur lewat Tersedia/Habis. Aktifkan pelacakan bila menu ini punya jumlah tetap per hari.</p></div></div>' +
        '<div class="tbl-wrap" style="box-shadow:none"><table class="tbl"><thead><tr><th>Menu</th><th>Kategori</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' + bebas.map(function (p) {
          return '<tr><td class="tebal">' + esc(p.nama) + '</td><td>' + esc(namaKat[p.kat] || '–') + '</td><td><span class="badge ' + (p.status === 'aktif' ? 'bd-tersedia' : 'bd-habis') + '">' + (p.status === 'aktif' ? 'Tersedia' : 'Habis') + '</span></td>' +
            '<td><button class="btn btn-ghost btn-sm" data-lacak="' + p.id + '">' + ik('paket', 16) + 'Lacak stok</button></td></tr>';
        }).join('') + '</tbody></table></div></div>' : '';
    };
    el.onclick = function (e) {
      var t = e.target.closest('[data-sub]'); if (t) { HST.stokTab = t.getAttribute('data-sub'); tabStok(el, d, null, ulang); }
      var l = e.target.closest('[data-lacak]'); if (l) { var p = d.produk.filter(function (x) { return x.id === l.getAttribute('data-lacak'); })[0]; if (p) { toast('Nyalakan "Lacak Stok" lalu isi stok awal.', 'info'); formProduk(Object.assign({}, p, { lacak: true }), d, ulang); } }
    };
    if (!lacak.length && sub !== 'riwayat') { isi.innerHTML = '<div class="card kosong">' + ilus('cangkir') + '<b>Belum ada menu yang dilacak stoknya.</b><span>Pilih menu di bawah lalu tekan "Lacak stok".</span></div>' + tabelBebas(); return; }
    /* Keterangan stok: Habis = 0, Menipis = sampai batas minimum menu (atur di form produk, bawaan 5), Aman = di atasnya. */
    var ket = function (stok, min) { var k = stok <= 0 ? ['bd-habis', 'Habis'] : stok <= min ? ['bd-warn', 'Menipis'] : ['bd-ok', 'Aman']; return '<span class="badge ' + k[0] + '">' + k[1] + '</span>'; };
    var legenda = '<p class="kecil muted" style="margin-top:10px">Keterangan: <span class="badge bd-ok">Aman</span> di atas batas minimum · <span class="badge bd-warn">Menipis</span> sama dengan atau di bawah batas minimum (atur per menu di form produk, bawaan 5) · <span class="badge bd-habis">Habis</span> stok 0.</p>';
    var angkaAtauNull = function (v) { return v === '' || v === null || v === undefined || isNaN(+v) ? null : Math.max(0, Math.floor(+v)); };
    var selisihTeks = function (c, s) { c.textContent = s === null || !s ? (s === 0 ? '0' : '–') : (s > 0 ? '+' : '') + s; c.style.color = !s ? '' : s > 0 ? 'var(--success)' : 'var(--danger)'; };
    if (sub === 'masuk') {
      isi.innerHTML = '<div class="card"><div class="card-h"><div><h3>Stok Masuk</h3><p>Ubah <b>Stok Saat Ini</b> untuk mengatur stok awal atau koreksi. Isi <b>Stok Masuk</b> untuk barang yang baru datang. Kolom yang tidak diubah tidak disimpan.</p></div></div>' +
        '<div class="tbl-wrap" style="box-shadow:none"><table class="tbl"><thead><tr><th>Menu</th><th>Kategori</th><th>Stok Saat Ini</th><th>Stok Masuk (+)</th><th class="ang">Stok Akhir</th><th>Keterangan</th></tr></thead><tbody>' + lacak.map(function (p) {
          return '<tr data-baris="' + p.id + '"><td class="tebal">' + esc(p.nama) + '</td><td>' + esc(namaKat[p.kat] || '–') + '</td>' +
            '<td><input class="input" style="max-width:110px" type="number" min="0" inputmode="numeric" value="' + p.stok + '" aria-label="Stok saat ini ' + esc(p.nama) + '" data-awal="' + p.id + '" data-asli="' + p.stok + '" data-min="' + p.stok_min + '"></td>' +
            '<td><input class="input" style="max-width:110px" type="number" min="0" inputmode="numeric" placeholder="0" aria-label="Stok masuk ' + esc(p.nama) + '" data-masuk="' + p.id + '"></td>' +
            '<td class="ang tebal" data-akhir="' + p.id + '">' + p.stok + '</td><td data-ketm="' + p.id + '">' + ket(p.stok, p.stok_min) + '</td></tr>';
        }).join('') + '</tbody></table></div>' + legenda +
        '<div class="row wrap" style="gap:10px;margin-top:14px;align-items:flex-end"><div class="field" style="flex:1;min-width:220px;max-width:420px"><label for="ctMasuk">Catatan (opsional)</label><input id="ctMasuk" placeholder="Contoh: belanja pagi / stok awal"></div>' +
        '<button class="btn btn-primary" data-simpan-masuk>' + ik('cekBulat', 18) + 'Simpan Stok</button></div></div>' + tabelBebas();
      var hitungBaris = function (id) {
        var a = $('[data-awal="' + id + '"]', isi), m = $('[data-masuk="' + id + '"]', isi);
        var awal = angkaAtauNull(a.value), stok = awal === null ? +a.getAttribute('data-asli') : awal, akhir = stok + (angkaAtauNull(m.value) || 0);
        $('[data-akhir="' + id + '"]', isi).textContent = akhir;
        $('[data-ketm="' + id + '"]', isi).innerHTML = ket(akhir, +a.getAttribute('data-min'));
        $('[data-baris="' + id + '"]', isi).style.background = (awal !== null && awal !== +a.getAttribute('data-asli')) || angkaAtauNull(m.value) ? 'var(--accent-soft)' : '';
      };
      isi.addEventListener('input', function (e) { var id = e.target.getAttribute('data-awal') || e.target.getAttribute('data-masuk'); if (id) hitungBaris(id); });
      if (pilihAwal) { var mi = $('[data-masuk="' + pilihAwal + '"]', isi); if (mi) { mi.scrollIntoView({ block: 'center' }); setTimeout(function () { mi.focus(); }, 60); } }
      $('[data-simpan-masuk]', isi).onclick = function () {
        var items = lacak.map(function (p) {
          var a = $('[data-awal="' + p.id + '"]', isi), m = $('[data-masuk="' + p.id + '"]', isi), awal = angkaAtauNull(a.value), masuk = angkaAtauNull(m.value) || 0;
          var o = { id_produk: p.id };
          if (awal !== null && awal !== p.stok) o.awal = awal;
          if (masuk > 0) o.masuk = masuk;
          return o.awal !== undefined || o.masuk ? o : null;
        }).filter(Boolean);
        if (!items.length) { toast('Belum ada perubahan. Ubah Stok Saat Ini atau isi Stok Masuk.', 'info'); return; }
        sibuk(this, T('stock.receive', { items: items, catatan: $('#ctMasuk', isi).value })).then(function (r) { toast('Stok ' + r.diubah + ' menu disimpan.', 'ok'); segarkanBoot(); ulang(); }).catch(galatToast);
      };
    } else if (sub === 'opname') {
      isi.innerHTML = '<div class="card"><div class="card-h"><div><h3>Stok Saat Ini & Hitung Fisik (' + lacak.length + ' menu)</h3><p>Hitung barang yang ada, isi <b>Stok Fisik</b>, lalu simpan. Stok saat ini akan disamakan dengan hasil hitung. Kolom kosong tidak diubah.</p></div></div>' +
        '<div class="tbl-wrap" style="box-shadow:none"><table class="tbl"><thead><tr><th>Menu</th><th>Kategori</th><th class="ang">Stok Saat Ini</th><th>Stok Fisik</th><th class="ang">Selisih</th><th>Keterangan</th></tr></thead><tbody>' + lacak.map(function (p) {
          return '<tr><td class="tebal">' + esc(p.nama) + '</td><td>' + esc(namaKat[p.kat] || '–') + '</td><td class="ang tebal">' + p.stok + '</td>' +
            '<td><input class="input" style="max-width:110px" type="number" min="0" inputmode="numeric" placeholder="–" aria-label="Stok fisik ' + esc(p.nama) + '" data-fisik="' + p.id + '" data-sistem="' + p.stok + '" data-min="' + p.stok_min + '"></td>' +
            '<td class="ang tebal" data-selisih="' + p.id + '">–</td><td data-keto="' + p.id + '">' + ket(p.stok, p.stok_min) + '</td></tr>';
        }).join('') + '</tbody></table></div>' + legenda + '<button class="btn btn-primary" style="margin-top:14px" data-opname>Simpan Hasil Hitung</button></div>' + tabelBebas();
      isi.addEventListener('input', function (e) {
        var t = e.target; if (!t.hasAttribute('data-fisik')) return;
        var id = t.getAttribute('data-fisik'), fisik = angkaAtauNull(t.value), sistem = +t.getAttribute('data-sistem');
        selisihTeks($('[data-selisih="' + id + '"]', isi), fisik === null ? null : fisik - sistem);
        $('[data-keto="' + id + '"]', isi).innerHTML = ket(fisik === null ? sistem : fisik, +t.getAttribute('data-min'));
      });
      $('[data-opname]', isi).onclick = function () {
        var items = $$('[data-fisik]', isi).filter(function (i) { return i.value !== ''; }).map(function (i) { return { id_produk: i.getAttribute('data-fisik'), fisik: i.value }; });
        if (!items.length) { toast('Isi Stok Fisik minimal pada satu menu.', 'info'); return; }
        sibuk(this, T('stock.adjust', { items: items })).then(function (r) { toast(r.diubah ? r.diubah + ' menu disesuaikan.' : 'Stok fisik sama dengan stok saat ini.', 'ok'); segarkanBoot(); ulang(); }).catch(galatToast);
      };
    } else {
      isi.innerHTML = '<div class="sk" style="height:200px"></div>';
      Q('stock.history', {}).then(function (rows) {
        var warna = { penjualan: 'bd-netral', masuk: 'bd-ok', penyesuaian: 'bd-info', void: 'bd-bahaya' }, label = { penjualan: 'Penjualan', masuk: 'Masuk', penyesuaian: 'Penyesuaian', void: 'Batal' };
        isi.innerHTML = rows.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Waktu</th><th>Produk</th><th>Jenis</th><th class="ang">Qty</th><th class="ang">Stok Akhir</th><th>Referensi</th><th>Oleh</th></tr></thead><tbody>' + rows.slice(0, 300).map(function (r) {
          return '<tr><td class="kecil tnum">' + esc(r.waktu.slice(0, 16)) + '</td><td>' + esc(r.nama) + '</td><td><span class="badge ' + warna[r.jenis] + '">' + label[r.jenis] + '</span></td><td class="ang tebal" style="color:' + (r.qty > 0 ? 'var(--success)' : 'var(--danger)') + '">' + (r.qty > 0 ? '+' : '') + r.qty + '</td><td class="ang">' + r.stok_akhir + '</td><td class="kecil">' + esc(r.ket || r.ref) + '</td><td class="kecil">' + esc(r.oleh) + '</td></tr>';
        }).join('') + '</tbody></table></div><p class="kecil muted" style="margin-top:8px">30 hari terakhir.</p>' : '<div class="card kosong">' + ilus('struk') + '<span>Belum ada mutasi 30 hari terakhir.</span></div>';
      }).catch(galatToast);
    }
  }

  /* ================================================================== KUSTOMISASI MENU (Studio Template) */
  var WARNA = ['#F5903D', '#9A6340', '#C2412D', '#2F855A', '#3B6FB6', '#7A2E2E', '#C9A45C', '#E2557A', '#111111'];
  var PERANGKAT = { hp: [390, 760], tablet: [768, 900], desktop: [1280, 820] };
  Router.daftar('kustomisasi', {
    judul: 'Kustomisasi Menu', peran: ['owner'],
    render: function (ctx) {
      muatCss('css/pelanggan.css'); muatCss('css/templat.css');
      return Promise.all([Q('theme.get', {}, { paksa: true }), Q('menu.preview', {}, { paksa: true }), muatSkrip(['js/templat.js', 'js/pelanggan.js'])]).then(function (h) {
        if (ctx.basi()) return;
        var t = h[0].draf, terbit = h[0].terbit, paket = h[1], alat = HST.studioAlat || 'hp', pv = null, kotor = h[0].beda, naik = {};
        var urlGbr = function (o) { o.logo = o.logo_file_id ? QR.urlFoto(o.logo_file_id, 200) : (paket.outlet.logo || ''); o.banner = o.banner_file_id ? QR.urlFoto(o.banner_file_id, 1200) : ''; return o; };
        var tunggu = function () { var k = Object.keys(naik); if (k.length) toast('Menunggu gambar selesai diunggah…', 'info', 1500); return Promise.all(k.map(function (x) { return naik[x]; })); };
        paket.meja = { nama: 'Meja 05', area: 'Indoor' }; paket.buka = true;
        var sama = function () { return JSON.stringify(QR.cekTema(t)) === JSON.stringify(QR.cekTema(terbit)); };
        ctx.el.innerHTML = kepala('Kustomisasi Menu', 'Pilih template, atur tampilan, lihat langsung, lalu terbitkan.',
          '<span class="badge" id="stDraf"></span><button class="btn btn-ghost" data-kembali>Kembalikan</button><button class="btn btn-secondary" data-draf>Simpan Draf</button><button class="btn btn-primary" data-terbit>Terbitkan</button>') +
          '<div class="studio"><div class="col studio-galeri" style="gap:10px">' + QR.TEMPLATE.map(function (x) {
            return '<button class="studio-tpl" data-tpl="' + x.id + '"><span class="studio-mini mini-' + x.id + '"><i></i><i></i><i></i></span><span class="grow" style="text-align:left"><b>' + esc(x.nama) + '</b><small>' + esc(x.ket) + '</small></span><span class="badge bd-ok" data-aktif-tpl="' + x.id + '" hidden>Aktif</span></button>';
          }).join('') + '</div>' +
          '<div class="col" style="gap:10px;min-width:0"><div class="seg seg-alat">' + [['hp', 'HP', 'hp'], ['tablet', 'Tablet', 'tablet'], ['desktop', 'Desktop', 'monitor'], ['kartu', 'Kartu QR', 'qr']].map(function (x) { return '<button data-alat="' + x[0] + '" class="' + (alat === x[0] ? 'on' : '') + '">' + ik(x[2], 16) + x[1] + '</button>'; }).join('') + '</div><div class="studio-panggung" id="panggung"><div class="studio-bingkai" id="bingkai"><div id="pvRoot" style="width:100%;height:100%"></div></div><div class="studio-kartu" id="pvKartu" hidden></div></div></div>' +
          '<div class="card col studio-atur" style="gap:16px"><div class="field"><span class="label">Warna Aksen</span><div class="row wrap">' + WARNA.map(function (w) { return '<button class="swatch" data-warna="' + w + '" style="background:' + w + '" aria-label="Warna ' + w + '"></button>'; }).join('') + '</div><input class="input mono" name="warna_aksen" maxlength="7"></div>' +
          '<div class="field"><label>Font</label><select name="font">' + Object.keys(QR.FONT).map(function (k) { return '<option value="' + k + '">' + QR.FONT[k] + '</option>'; }).join('') + '</select></div>' +
          [['logo', 'Logo', 'Persegi, min. 200×200 px. PNG transparan didukung.'], ['banner', 'Banner', 'Rasio 16:6, mis. 1200×450 px. Tampil di atas menu, semua template.']].map(function (x) {
            return '<div class="field"><span class="label">' + x[1] + '</span><div class="up-gbr up-' + x[0] + '"><span class="up-pv" data-pv-gbr="' + x[0] + '"></span><div class="col" style="gap:6px;min-width:0"><div class="row wrap" style="gap:6px">' +
              '<label class="btn btn-secondary btn-sm">' + ik('unggah', 16) + '<span data-lbl-up="' + x[0] + '">Unggah</span><input type="file" accept="image/*" hidden data-up="' + x[0] + '"></label>' +
              '<button type="button" class="btn btn-ghost btn-sm" data-hapus-gbr="' + x[0] + '">Hapus</button></div><small class="up-ket" data-ket-gbr="' + x[0] + '">' + x[2] + '</small></div></div></div>';
          }).join('') +
          '<div class="field"><span class="label">Sudut</span><div class="seg"><button data-sudut="bulat">Bulat</button><button data-sudut="tegas">Tegas</button></div></div>' +
          '<div class="field"><span class="label">Ukuran Foto</span><div class="seg"><button data-foto="kecil">Kecil</button><button data-foto="sedang">Sedang</button><button data-foto="besar">Besar</button></div></div>' +
          '<label class="saklar"><input type="checkbox" name="tampilkan_deskripsi"><i></i>Tampilkan Deskripsi</label>' +
          '<div class="field"><label>Teks Sambutan</label><input name="teks_sambutan" maxlength="120" placeholder="Selamat datang di ' + esc(Sesi.boot.outlet.nama) + '"></div>' +
          (h[0].riwayat.length ? '<details><summary class="tebal" style="cursor:pointer">Riwayat terbit</summary><div class="col" style="gap:6px;margin-top:8px">' + h[0].riwayat.map(function (r, i) { return '<button class="btn btn-secondary btn-sm" data-riw="' + i + '">' + esc(r.waktu.slice(0, 16)) + ' · ' + esc((QR.TEMPLATE.filter(function (x) { return x.id === r.tema.template; })[0] || {}).nama || r.tema.template) + '</button>'; }).join('') + '</div></details>' : '') + '</div></div>';
        var gaya = document.getElementById('gayaStudio');
        if (!gaya) {
          gaya = document.createElement('style'); gaya.id = 'gayaStudio';
          gaya.textContent = '.studio{display:grid;grid-template-columns:260px minmax(0,1fr) 300px;gap:16px;align-items:start}.studio-tpl{display:flex;gap:10px;align-items:center;padding:10px;border-radius:14px;border:2px solid transparent;background:var(--surface);box-shadow:var(--sh-card);width:100%}.studio-tpl.on{border-color:var(--accent)}.studio-tpl small{display:block;font-size:12px;color:var(--text-muted);line-height:16px}' +
            '.studio-mini{width:46px;height:58px;border-radius:8px;flex-shrink:0;display:flex;flex-direction:column;gap:3px;padding:5px;background:#FBE3CF}.studio-mini i{flex:1;border-radius:3px;background:#fff}.mini-premium{background:#141210}.mini-premium i{background:#C9A45C}.mini-minimalist{background:#fff;border:1px solid #eee}.mini-minimalist i{background:#eee;height:3px;flex:0 0 6px}.mini-colorful{background:#FFF8F0}.mini-colorful i:nth-child(1){background:#FFD6E0}.mini-colorful i:nth-child(2){background:#C8F2E0}.mini-colorful i:nth-child(3){background:#FFF1B8}.mini-classic{background:#F7F0E3}.mini-classic i{background:none;border-bottom:2px dotted #7A2E2E}.mini-grid{background:#F5F5F5;flex-direction:row;flex-wrap:wrap}.mini-grid i{flex:0 0 45%;height:45%;}.mini-editorial{background:#fff;border:1px solid #111}.mini-editorial i:first-child{flex:2;background:#111}' +
            '.studio-panggung{background:var(--bg-panel);border-radius:var(--r-panel);padding:16px;display:flex;justify-content:center;overflow:hidden;min-height:560px}.studio-bingkai{border-radius:28px;border:10px solid #1E1A17;background:#1E1A17;overflow:hidden;transform-origin:top center;flex-shrink:0;box-shadow:var(--sh-panel)}.studio-atur{position:sticky;top:16px;max-height:calc(100dvh - 32px);overflow-y:auto}' +
            '.up-gbr{display:flex;gap:12px;align-items:center}.up-pv{flex-shrink:0;display:grid;place-items:center;overflow:hidden;background:var(--bg-panel) repeating-conic-gradient(#0000000a 0 25%,#0000 0 50%) 0 0/14px 14px;border:1px dashed var(--border);color:var(--text-muted)}.up-pv img{width:100%;height:100%;object-fit:cover}' +
            '.up-logo .up-pv{width:64px;height:64px;border-radius:14px}.up-banner{flex-direction:column;align-items:stretch}.up-banner .up-pv{width:100%;aspect-ratio:16/6;border-radius:12px}.up-ket{font-size:12px;line-height:16px;color:var(--text-muted)}.up-gbr.naik .up-pv{opacity:.6}' +
            '@media (max-width:1300px){.studio{grid-template-columns:220px minmax(0,1fr)}.studio-atur{grid-column:1/-1;position:static;max-height:none}}@media (max-width:900px){.studio{grid-template-columns:minmax(0,1fr)}.studio-galeri{flex-direction:row!important;overflow-x:auto}.studio-tpl{min-width:220px}}';
          document.head.appendChild(gaya);
        }
        var ukur = function () {
          var u = PERANGKAT[alat], b = $('#bingkai', ctx.el), pg = $('#panggung', ctx.el); if (!b) return;
          b.hidden = !u; $('#pvKartu', ctx.el).hidden = !!u; if (!u) { pg.style.height = ''; return; }
          b.style.width = (u[0] + 20) + 'px'; b.style.height = (u[1] + 20) + 'px';
          var skala = Math.min(1, (pg.clientWidth - 32) / (u[0] + 20)); b.style.transform = 'scale(' + skala + ')'; pg.style.height = ((u[1] + 20) * skala + 32) + 'px';
        };
        var gambarAtur = function () {
          $$('[data-tpl]', ctx.el).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tpl') === t.template); });
          $$('[data-aktif-tpl]', ctx.el).forEach(function (b) { b.hidden = b.getAttribute('data-aktif-tpl') !== terbit.template; });
          $$('[data-warna]', ctx.el).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-warna').toUpperCase() === String(t.warna_aksen).toUpperCase()); });
          var a = $('.studio-atur', ctx.el); a.querySelector('[name=warna_aksen]').value = t.warna_aksen; a.querySelector('[name=font]').value = t.font; a.querySelector('[name=tampilkan_deskripsi]').checked = t.tampilkan_deskripsi !== false; a.querySelector('[name=teks_sambutan]').value = t.teks_sambutan || '';
          $$('[data-sudut]', ctx.el).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-sudut') === t.sudut); });
          $$('[data-foto]', ctx.el).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-foto') === t.ukuran_foto); });
          var s = $('#stDraf', ctx.el), beda = !sama(); s.className = 'badge ' + (beda ? 'bd-warn' : 'bd-ok'); s.textContent = beda ? 'Draf belum diterbitkan' : 'Sama dengan yang terbit';
          ['logo', 'banner'].forEach(function (up) {
            var pvG = $('[data-pv-gbr="' + up + '"]', ctx.el), sendiri = !!(t[up + '_file_id'] || naik[up]), url = t[up] || (up === 'logo' ? paket.outlet.logo : '');
            if (pvG.getAttribute('data-src') !== (url || '')) { pvG.setAttribute('data-src', url || ''); pvG.innerHTML = url ? '<img src="' + esc(url) + '" alt="">' : ik(up === 'logo' ? 'kopi' : 'gambar', 22); }
            pvG.parentNode.classList.toggle('naik', !!naik[up]);
            $('[data-lbl-up="' + up + '"]', ctx.el).textContent = naik[up] ? 'Mengunggah…' : (sendiri ? 'Ganti' : 'Unggah');
            $('[data-hapus-gbr="' + up + '"]', ctx.el).hidden = !sendiri;
            if (up === 'logo') $('[data-ket-gbr="logo"]', ctx.el).textContent = sendiri ? 'Logo khusus tampilan menu.' : (paket.outlet.logo ? 'Memakai logo dari Pengaturan Outlet.' : 'Persegi, min. 200×200 px. PNG transparan didukung.');
          });
        };
        /* Kartu QR contoh untuk template yang sedang dipilih (belum tentu sudah terbit). */
        var gambarKartu = function () {
          if (alat !== 'kartu') return;
          var tm = Object.assign({}, t), url = t.logo || paket.outlet.logo || '', sah = gambarKartu.no = (gambarKartu.no || 0) + 1;
          KartuQR.siap(tm).then(function () {
            if (ctx.basi() || sah !== gambarKartu.no) return;
            var o = { tema: tm, usaha: paket.outlet.nama, logo: url, meja: 'Meja 05', area: 'Indoor', cara: !(paket.aturan || {}).bayar_online ? 'kasir' : paket.aturan.bayar_kasir ? 'dua' : 'online', url: location.origin + location.pathname + '?m=contoh-kartu' };
            $('#pvKartu', ctx.el).innerHTML = '<figure>' + KartuQR.svg(Object.assign({ jenis: 'a6' }, o)) + '<figcaption>Kartu A6</figcaption></figure><figure class="kecil-st">' + KartuQR.svg(Object.assign({ jenis: 'stiker' }, o)) + '<figcaption>Stiker 8×8 cm</figcaption></figure><p>Contoh tampilan. Cetak yang asli dari halaman <a href="#/meja">QR Meja</a> setelah template diterbitkan.</p>';
          });
        };
        var perbarui = function () { kotor = true; paket.tema = Object.assign({}, paket.tema, t); if (pv) pv.setTema(paket.tema); gambarAtur(); gambarKartu(); };
        pv = QRPelanggan.pasang($('#pvRoot', ctx.el), { pratinjau: true, paket: paket });
        paket.tema = Object.assign({}, paket.tema, t); pv.setTema(paket.tema);
        gambarAtur(); ukur(); gambarKartu();
        var ro = W.ResizeObserver ? new ResizeObserver(ukur) : null; if (ro) ro.observe($('#panggung', ctx.el));
        ctx.pergi = function () { if (ro) ro.disconnect(); };
        var bersih = function () { var o = {}; Object.keys(QR.TEMA_BAWAAN).forEach(function (k) { o[k] = t[k]; }); return o; };
        ctx.el.onclick = function (e) {
          var x;
          if ((x = e.target.closest('[data-tpl]'))) { t.template = x.getAttribute('data-tpl'); perbarui(); }
          if ((x = e.target.closest('[data-alat]'))) { alat = HST.studioAlat = x.getAttribute('data-alat'); $$('[data-alat]', ctx.el).forEach(function (b) { b.classList.toggle('on', b === x); }); ukur(); if (alat === 'kartu') gambarKartu(); else pv.render(); }
          if ((x = e.target.closest('[data-warna]'))) { t.warna_aksen = x.getAttribute('data-warna'); perbarui(); }
          if ((x = e.target.closest('[data-sudut]'))) { t.sudut = x.getAttribute('data-sudut'); perbarui(); }
          if ((x = e.target.closest('[data-foto]'))) { t.ukuran_foto = x.getAttribute('data-foto'); perbarui(); }
          if ((x = e.target.closest('[data-riw]'))) { naik = {}; t = urlGbr(Object.assign({}, h[0].riwayat[+x.getAttribute('data-riw')].tema)); perbarui(); toast('Versi lama dimuat ke draf. Terbitkan untuk memulihkan.', 'info'); }
          if ((x = e.target.closest('[data-hapus-gbr]'))) { var hg = x.getAttribute('data-hapus-gbr'); delete naik[hg]; t[hg + '_file_id'] = ''; t[hg] = hg === 'logo' ? (paket.outlet.logo || '') : ''; perbarui(); }
          if ((x = e.target.closest('[data-draf]'))) sibuk(x, tunggu().then(function () { return T('theme.saveDraft', { tema: bersih() }); })).then(function () { toast('Draf disimpan. Pelanggan belum melihat perubahan.', 'ok'); }).catch(galatToast);
          if ((x = e.target.closest('[data-kembali]'))) Modal.tanya('Kembalikan ke versi terbit?', 'Perubahan draf akan dibuang.', { ya: 'Kembalikan' }).then(function (y) { if (y) T('theme.revert', {}).then(function () { Router.segarkan(); }).catch(galatToast); });
          if ((x = e.target.closest('[data-terbit]'))) Modal.tanya('Terbitkan tampilan baru?', 'Pelanggan akan langsung melihat perubahan ini.', { ya: 'Terbitkan' }).then(function (y) {
            if (y) tunggu().then(function () { return T('theme.publish', { tema: bersih() }); }).then(function () { toast('Tampilan baru diterbitkan.', 'ok'); terbit = QR.cekTema(bersih()); kotor = false; gambarAtur(); }).catch(galatToast);
          });
        };
        ctx.el.oninput = debounce(function (e) {
          var n = e.target.name; if (!n) return;
          if (n === 'warna_aksen' && /^#[0-9a-fA-F]{6}$/.test(e.target.value)) { t.warna_aksen = e.target.value; perbarui(); }
          if (n === 'teks_sambutan') { t.teks_sambutan = e.target.value; perbarui(); }
        }, 200);
        ctx.el.onchange = function (e) {
          var n = e.target.name;
          if (n === 'font') { t.font = e.target.value; perbarui(); }
          if (n === 'tampilkan_deskripsi') { t.tampilkan_deskripsi = e.target.checked; perbarui(); }
          var up = e.target.getAttribute('data-up'), berkas = up && e.target.files[0];
          if (!berkas) return;
          e.target.value = '';                                    // file yang sama bisa dipilih lagi
          var lama = { url: t[up], id: t[up + '_file_id'] };
          // Pratinjau langsung dari hasil kompres; unggah ke server berjalan di latar.
          kompresGambar(berkas, { rasio: up === 'logo' ? 1 : 16 / 6, lebar: up === 'logo' ? 400 : 1200, transparan: up === 'logo' }).then(function (g) {
            if (ctx.basi()) return;
            t[up] = g.dataUrl;
            var janji = naik[up] = T('upload.photo', { base64: g.base64, mime: g.mime, jenis: up }).then(function (r) {
              if (naik[up] !== janji) return;
              delete naik[up]; t[up + '_file_id'] = r.id; if (!ctx.basi()) { perbarui(); toast((up === 'logo' ? 'Logo' : 'Banner') + ' siap. Simpan draf atau terbitkan.', 'ok'); }
            }, function (er) {
              if (naik[up] !== janji) return;
              delete naik[up]; t[up] = lama.url; t[up + '_file_id'] = lama.id; if (!ctx.basi()) { perbarui(); galatToast(er); }
            });
            perbarui();
          }).catch(galatToast);
        };
      });
    }
  });

  /* ================================================================== ASISTEN AI */
  Router.daftar('asisten', {
    judul: 'Asisten AI', peran: ['owner'],
    render: function (ctx) {
      var self = this;
      return Q('ai.settings.get', {}, { paksa: true }).then(function (s) {
        if (ctx.basi()) return;
        var kat = Komp.katalog(), kunciOk = s.key.ada, contoh = s.contoh.slice(), prio = s.prioritas.slice(), kec = s.dikecualikan.slice();
        /* ---- penyedia AI: urutan = urutan dicoba */
        var detik = function (ms) { return (Math.max(100, ms) / 1000).toFixed(1).replace('.', ',') + ' detik'; };
        var SEBAB = { kuota: 'kuota habis', kunci: 'kunci ditolak atau saldo kosong', model: 'model tidak tersedia', bentuk: 'pengaturan ditolak', server: 'server bermasalah', isi: 'jawaban tidak terbaca', lambat: 'terlalu lama menjawab' };
        var namaModel = function (m) { return m === 'openrouter/free' ? 'model gratis' : String(m || '').replace(/^[\w.-]+\//, '').replace(/:free/, ''); };
        var lencana = function (x) {
          if (!x.key.ada) return ['bd-netral', 'Kunci belum diisi'];
          if (!x.aktif) return ['bd-netral', 'Nonaktif'];
          if (x.status && x.status.kode === 'gagal') return ['bd-bahaya', 'Kunci ditolak'];
          if (x.jeda) return ['bd-warn', { kuota: 'Kuota habis', kunci: 'Ditolak', lambat: 'Sedang lambat' }[x.jeda.jenis] || 'Bermasalah'];
          if (x.status && x.status.kode === 'peringatan') return ['bd-warn', 'Perlu dicek'];
          return ['bd-ok', 'Siap'];
        };
        var kotakPenyedia = function (x, i, n) {
          var l = lencana(x), h = x.hari, ada = {}, opsi = '<option value="">Otomatis (' + esc(namaModel(x.auto)) + ')</option>';
          x.models.forEach(function (m) { ada[m.id] = 1; opsi += '<option value="' + esc(m.id) + '"' + (m.id === x.model ? ' selected' : '') + '>' + esc(namaModel(m.id)) + (m.gratis && m.id !== 'openrouter/free' ? ' · gratis' : '') + '</option>'; });
          if (x.model && !ada[x.model]) opsi += '<option value="' + esc(x.model) + '" selected>' + esc(namaModel(x.model)) + '</option>';
          return '<form class="prov' + (x.key.ada && x.aktif ? '' : ' redup') + '" data-prov="' + x.id + '"><div class="prov-atas"><span class="prov-no">' + (i + 1) + '</span><b>' + esc(x.nama) + '</b><span class="badge ' + l[0] + '">' + l[1] + '</span><span class="grow"></span>' +
            '<button type="button" class="btn btn-ghost btn-sm btn-ikon" data-prov-geser="-1" aria-label="Naikkan ' + esc(x.nama) + '"' + (i ? '' : ' disabled') + '><span class="putar-atas">' + ik('bawah', 16) + '</span></button>' +
            '<button type="button" class="btn btn-ghost btn-sm btn-ikon" data-prov-geser="1" aria-label="Turunkan ' + esc(x.nama) + '"' + (i < n - 1 ? '' : ' disabled') + '>' + ik('bawah', 16) + '</button>' +
            '<label class="saklar" title="Pakai penyedia ini"><input type="checkbox" data-prov-aktif aria-label="Pakai ' + esc(x.nama) + '"' + (x.key.ada ? (x.aktif ? ' checked' : '') : ' disabled') + '><i></i></label></div>' +
            '<small class="muted">' + esc(x.info) + '</small>' +
            (x.key.ada ? '<div class="prov-isi"><div class="field"><span class="label">API Key</span><span class="input mono trunc" style="background:var(--bg-panel);line-height:44px;padding-top:0;padding-bottom:0">' + esc(x.key.samar) + '</span></div>' +
              '<div class="field"><label>Model</label><select class="input" data-prov-model>' + opsi + '</select></div></div>' : '') +
            '<div class="field"' + (x.key.ada ? ' hidden' : '') + ' data-prov-baru><div class="row"><input class="input mono grow" name="key" placeholder="Tempel API Key' + (x.contoh ? ' (' + esc(x.contoh) + ')' : '') + '" autocomplete="off" spellcheck="false" aria-label="API Key ' + esc(x.nama) + '" style="min-width:0"><button class="btn btn-secondary">' + ik('petir', 18) + 'Simpan & Uji</button></div></div>' +
            (x.status && x.status.kode !== 'ok' ? '<div class="note ' + (x.status.kode === 'gagal' ? 'bahaya' : 'warn') + ' kecil">' + ik('peringatan', 16) + '<span>' + esc(x.status.pesan) + '</span></div>' : '') +
            (x.key.ada ? '<div class="prov-kaki kecil muted"><span>Hari ini: ' + h.ok + ' berhasil' + (h.ok ? ' · rata-rata ' + detik(h.rata_ms) : '') + (h.gagal ? ' · ' + h.gagal + ' gagal' : '') + '</span>' +
              (h.galat ? '<span title="' + esc(h.galat.pesan) + '">Terakhir gagal ' + esc(h.galat.jam) + ': ' + (SEBAB[h.galat.jenis] || 'bermasalah') + '</span>' : '') + '</div>' : '') +
            '<div class="prov-kaki prov-aksi kecil">' + (x.key.ada ? '<button type="button" class="btn btn-ghost btn-sm" data-prov-uji>' + ik('petir', 14) + 'Uji ulang</button><button type="button" class="btn btn-ghost btn-sm" data-prov-ganti>Ganti kunci</button><button type="button" class="btn btn-ghost btn-sm bahaya" data-prov-hapus>Hapus kunci</button>' : '') +
            '<a href="' + esc(x.tautan) + '" target="_blank" rel="noopener">' + (x.key.ada ? 'Buka ' + esc(x.nama) : 'Buat API Key di ' + esc(x.nama)) + '</a></div></form>';
        };
        var isiPenyedia = function () {
          if (!s.penyedia) return '<div class="note warn">' + ik('peringatan', 18) + '<span>Pilihan penyedia AI muncul setelah server QRder diperbarui ke versi terbaru.</span></div>';
          var siap = s.penyedia.filter(function (x) { return x.key.ada && x.aktif; }).length;
          return '<div><h2>Penyedia AI</h2><p class="kecil muted" style="margin-top:4px">Dicoba dari atas ke bawah. Bila yang di atas gagal, kuotanya habis, atau lambat, penyedia di bawahnya langsung menggantikan.</p></div>' +
            (siap === 1 ? '<div class="note info kecil">' + ik('info', 16) + '<span>Baru satu penyedia yang siap. Isi satu lagi supaya asisten tetap menjawab saat penyedia ini bermasalah.</span></div>' : '') +
            s.penyedia.map(function (x, i) { return kotakPenyedia(x, i, s.penyedia.length); }).join('');
        };
        var produkPilih = function (nama, arr) { return '<div class="row wrap" data-multi="' + nama + '">' + kat.produk.map(function (p) { return '<button type="button" class="chip kecil' + (arr.indexOf(p.id) >= 0 ? ' on' : '') + '" data-pid="' + p.id + '">' + esc(p.nama) + '</button>'; }).join('') + '</div>'; };
        ctx.el.innerHTML = kepala('Asisten AI', 'Memakai API Key milik usaha Anda. Biaya & kuota mengikuti akun Anda di tiap penyedia.') +
          (s.peringatan ? '<div class="banner warn" style="margin-bottom:16px">' + ik('peringatan', 18) + '<span class="grow">Beberapa pertanyaan pelanggan dalam 1 jam terakhir tidak terjawab AI. Tambahkan penyedia lain atau tekan Uji ulang untuk melihat sebabnya.</span><button class="btn btn-ghost btn-sm btn-ikon" data-tutup-warn aria-label="Tutup">' + ik('x', 16) + '</button></div>' : '') +
          '<div class="grid2 ai-dua"><div class="col" style="gap:16px"><div class="card col" style="gap:14px" id="kPenyedia">' + isiPenyedia() + '</div><form class="card col" style="gap:18px" id="fAI">' +
          '<label class="saklar"><input type="checkbox" name="aktif"' + (s.aktif ? ' checked' : '') + (kunciOk ? '' : ' disabled') + '><i></i><b>Aktifkan Asisten AI</b></label><small class="muted" style="margin-top:-12px" id="infoKunci"' + (kunciOk ? ' hidden' : '') + '>Isi minimal satu API Key di atas untuk mengaktifkan.</small>' +
          '<div class="grid2"><div class="field"><label>Nama Asisten</label><input name="nama" value="' + esc(s.nama) + '" maxlength="40"></div><div class="field"><span class="label">Avatar</span><div class="row"><span class="avatar" id="pvAva">' + (s.avatar ? '<img src="' + esc(s.avatar) + '">' : '☕') + '</span><label class="btn btn-secondary btn-sm">' + ik('unggah', 16) + 'Unggah<input type="file" accept="image/*" hidden data-ava></label></div></div></div>' +
          '<div class="field"><label>Sapaan Pembuka</label><input name="sapaan" value="' + esc(s.sapaan) + '" maxlength="160"></div>' +
          '<div class="field"><span class="label">Contoh Pertanyaan (maks 6)</span><div class="row wrap" id="contoh"></div><div class="row"><input class="input" id="contohBaru" placeholder="Tambah contoh…" maxlength="60"><button type="button" class="btn btn-secondary btn-sm" data-contoh-tambah>' + ik('plus', 16) + '</button></div></div>' +
          '<div class="field"><span class="label">Gaya Bahasa</span><div class="seg">' + [['santai', 'Santai'], ['sopan', 'Sopan'], ['formal', 'Formal']].map(function (g) { return '<button type="button" data-gaya="' + g[0] + '" class="' + (s.gaya === g[0] ? 'on' : '') + '">' + g[1] + '</button>'; }).join('') + '</div></div>' +
          '<details><summary class="tebal" style="cursor:pointer">Produk Prioritas & Dikecualikan</summary><div class="field" style="margin-top:10px"><span class="label">Prioritas</span>' + produkPilih('prio', prio) + '</div><div class="field" style="margin-top:10px"><span class="label">Dikecualikan</span>' + produkPilih('kec', kec) + '</div></details>' +
          '<div class="grid3"><div class="field"><label>Batas per meja</label><input name="batas_meja" type="number" min="1" value="' + s.batas_meja + '"><small>per 10 menit</small></div><div class="field"><label>Batas per menit</label><input name="batas_menit" type="number" min="1" value="' + s.batas_menit + '"><small>untuk seluruh outlet</small></div><div class="field"><label>Batas harian</label><input name="batas_harian" type="number" min="1" value="' + s.batas_harian + '"></div></div>' +
          '<div><div class="row antara kecil"><span>Hari ini</span><b class="tnum">' + s.pemakaian.hari_ini + ' / ' + s.batas_harian + '</b></div><div class="bar-h" style="margin-top:6px"><i style="width:' + Math.min(100, s.pemakaian.hari_ini / s.batas_harian * 100) + '%"></i></div></div>' +
          '<button type="button" class="btn btn-primary" data-simpan style="align-self:flex-start">Simpan Pengaturan</button></form></div>' +
          '<div class="col" style="gap:16px;position:sticky;top:16px"><div class="card col" style="gap:12px"><h2>Uji Coba</h2><p class="kecil muted">Tanya seperti pelanggan, lihat penyedia mana yang menjawab dan seberapa cepat.</p><form class="ai-input" id="fUji" style="position:static"><input name="teks" placeholder="Contoh: lagi capek pengen yang segar" maxlength="200"><button class="btn btn-ikon" style="background:var(--primary);color:#fff;border-radius:50%" aria-label="Uji">' + ik('kirim', 18) + '</button></form><div id="hasilUji" class="col" style="gap:10px"></div></div>' +
          '<div class="card"><b>Permintaan 7 hari: ' + angka(s.pemakaian.tujuh_hari) + '</b> · Dijawab dari cache ' + s.pemakaian.persen_cache + '%</div></div></div>';
        muatCss('css/pelanggan.css');
        var f = $('#fAI', ctx.el), gaya = s.gaya, avaId = s.avatar_id;
        var gambarContoh = function () { $('#contoh', ctx.el).innerHTML = contoh.map(function (c, i) { return '<span class="chip kecil">' + esc(c) + '<button type="button" class="btn-ghost" style="border:0;background:none;padding:0 0 0 4px" data-contoh-x="' + i + '" aria-label="Hapus">' + ik('x', 14) + '</button></span>'; }).join(''); };
        gambarContoh();
        var simpan = function (btn, ekstra) {
          var d = dataForm(f);
          return sibuk(btn, T('ai.settings.save', Object.assign({ aktif: d.aktif, nama: d.nama, avatar_id: avaId, sapaan: d.sapaan, contoh: contoh, gaya: gaya, prioritas: prio, dikecualikan: kec, model: s.model, batas_meja: d.batas_meja, batas_menit: d.batas_menit, batas_harian: d.batas_harian }, ekstra || {})))
            .then(function () { toast('Pengaturan asisten disimpan.', 'ok'); segarkanBoot(); }).catch(function (er) { if (!tampilGalat(f, er)) galatToast(er); throw er; });
        };
        /* Hanya kartu penyedia yang digambar ulang, isian lain di halaman tidak hilang. */
        var segarkanPenyedia = function () {
          return T('ai.settings.get', {}).then(function (b) {
            if (ctx.basi()) return;
            s.penyedia = b.penyedia; $('#kPenyedia', ctx.el).innerHTML = isiPenyedia();
            f.aktif.disabled = !b.key.ada; $('#infoKunci', ctx.el).hidden = b.key.ada; if (!b.key.ada) f.aktif.checked = false;
          });
        };
        var simpanPenyedia = function () {
          $('#kPenyedia', ctx.el).innerHTML = isiPenyedia();
          return T('ai.provider.save', { penyedia: s.penyedia.map(function (x) { return { id: x.id, aktif: x.aktif, model: x.model }; }) })
            .then(function () { toast('Penyedia AI disimpan.', 'ok'); }, function (er) { galatToast(er); return segarkanPenyedia(); });
        };
        var provDari = function (el) { var id = el.closest('[data-prov]').getAttribute('data-prov'); return s.penyedia.filter(function (x) { return x.id === id; })[0]; };
        var ujiPenyedia = function (btn, x, key) {
          var fp = btn.closest('form');
          return sibuk(btn, T('ai.key.test', { penyedia: x.id, key: key || '' }), 'Menguji…').then(function (r) {
            toast(x.nama + ': ' + r.pesan, r.kode === 'ok' ? 'ok' : r.kode === 'gagal' ? 'galat' : 'warn');
            if (r.kode === 'gagal' && key) { tampilGalat(fp, { fields: { key: r.pesan } }); return; }
            var pertama = key && !kunciOk; kunciOk = true;
            return segarkanPenyedia().then(function () { if (pertama && !f.aktif.checked) toast('Nyalakan "Aktifkan Asisten AI" lalu Simpan Pengaturan supaya pelanggan bisa memakainya.', 'info'); });
          }).catch(function (er) { if (!tampilGalat(fp, er)) galatToast(er); });
        };
        $('#kPenyedia', ctx.el).onsubmit = function (e) { e.preventDefault(); ujiPenyedia($('[data-prov-baru] button', e.target), provDari(e.target), e.target.key.value); };
        $('#kPenyedia', ctx.el).onchange = function (e) {
          var t = e.target;
          if (t.hasAttribute('data-prov-aktif')) { provDari(t).aktif = t.checked; simpanPenyedia(); }
          if (t.hasAttribute('data-prov-model')) { provDari(t).model = t.value; simpanPenyedia(); }
        };
        ctx.el.onclick = function (e) {
          var t;
          if ((t = e.target.closest('[data-prov-geser]'))) {
            var px = provDari(t), dari = s.penyedia.indexOf(px), arah = +t.getAttribute('data-prov-geser'); s.penyedia.splice(dari, 1); s.penyedia.splice(dari + arah, 0, px); simpanPenyedia();
            var tj = $('[data-prov="' + px.id + '"] [data-prov-geser="' + arah + '"]', ctx.el); if (tj && tj.disabled) tj = $('[data-prov="' + px.id + '"] [data-prov-geser="' + -arah + '"]', ctx.el); if (tj) tj.focus();
          }
          if ((t = e.target.closest('[data-prov-uji]'))) ujiPenyedia(t, provDari(t), '');
          if ((t = e.target.closest('[data-prov-ganti]'))) { var bk = $('[data-prov-baru]', t.closest('form')); bk.hidden = !bk.hidden; if (!bk.hidden) $('input', bk).focus(); }
          if ((t = e.target.closest('[data-prov-hapus]'))) {
            var ph = provDari(t), lain = s.penyedia.some(function (x) { return x.id !== ph.id && x.key.ada; });
            Modal.tanya('Hapus API Key ' + ph.nama + '?', lain ? 'Asisten tetap berjalan memakai penyedia lain.' : 'Ini kunci terakhir. Asisten AI akan dinonaktifkan dan pelanggan mendapat rekomendasi cadangan.', { ya: 'Hapus', bahaya: true })
              .then(function (y) { if (y) T('ai.key.delete', { penyedia: ph.id }).then(function () { kunciOk = lain; segarkanBoot(); return segarkanPenyedia(); }).catch(galatToast); });
          }
          if ((t = e.target.closest('[data-gaya]'))) { gaya = t.getAttribute('data-gaya'); $$('[data-gaya]', ctx.el).forEach(function (b) { b.classList.toggle('on', b === t); }); }
          if ((t = e.target.closest('[data-pid]'))) { var arr = t.closest('[data-multi]').getAttribute('data-multi') === 'prio' ? prio : kec, id = t.getAttribute('data-pid'), i = arr.indexOf(id); if (i >= 0) arr.splice(i, 1); else arr.push(id); t.classList.toggle('on'); }
          if (e.target.closest('[data-contoh-tambah]')) { var v = $('#contohBaru', ctx.el).value.trim(); if (v && contoh.length < 6) { contoh.push(v); $('#contohBaru', ctx.el).value = ''; gambarContoh(); } else if (contoh.length >= 6) toast('Maksimal 6 contoh.', 'warn'); }
          if ((t = e.target.closest('[data-contoh-x]'))) { contoh.splice(+t.getAttribute('data-contoh-x'), 1); gambarContoh(); }
          if ((t = e.target.closest('[data-simpan]'))) simpan(t);
          if (e.target.closest('[data-tutup-warn]')) T('ai.warning.dismiss', {}).then(function () { self.render(ctx); });
        };
        f.addEventListener('change', function (e) {
          if (e.target.hasAttribute('data-ava') && e.target.files[0]) kompresGambar(e.target.files[0], { rasio: 1, lebar: 240 }).then(function (g) {
            return T('upload.photo', { base64: g.base64, mime: g.mime, jenis: 'avatar' }).then(function (r) { avaId = r.id; $('#pvAva', ctx.el).innerHTML = '<img src="' + g.dataUrl + '">'; });
          }).catch(galatToast);
        });
        $('#fUji', ctx.el).onsubmit = function (e) {
          e.preventDefault(); var teks = this.teks.value.trim(), out = $('#hasilUji', ctx.el);
          out.innerHTML = '<div class="gelembung saya">' + esc(teks) + '</div><div class="gelembung"><span class="row">Sedang memilihkan <span class="titik3"><i></i><i></i><i></i></span></span></div>';
          T('ai.test', { teks: teks }).then(function (h) {
            out.innerHTML = '<div class="gelembung saya">' + esc(teks) + '</div><div class="gelembung' + (h.di_luar_topik ? ' info' : '') + '">' + esc(h.pesan_pembuka) + (h.budget ? ' <b>(budget ≤ ' + rp(h.budget) + ')</b>' : '') + '</div>' +
              h.kartu.map(function (k) { return '<div class="ai-kartu"><div class="foto">' + fotoHtml(k.produk) + '</div><div class="col" style="gap:4px"><div class="row antara"><b>' + esc(k.produk.nama) + '</b><span class="tnum kecil tebal">' + rp(QR.harga.efektif(k.produk, hariStr())) + '</span></div><div class="alasan">' + ik('sparkles', 14) + '<span>' + esc(k.alasan) + '</span></div></div></div>'; }).join('') +
              '<div class="col kecil" style="gap:6px"><span class="badge ' + (h.sumber === 'ai' ? 'bd-ok' : 'bd-warn') + '" style="align-self:flex-start">' + (h.uji && h.uji.penyedia ? esc(h.uji.penyedia) + ' · ' + detik(h.uji.ms) : h.sumber === 'ai' ? 'Sumber: AI' : 'Sumber: Cadangan (tanpa AI)') + '</span>' +
                (h.uji && h.uji.penyedia ? '<span class="muted">Model: ' + esc(namaModel(h.uji.model)) + '</span>' : '') +
                ((h.uji || {}).percobaan || []).filter(function (x) { return !x.ok; }).map(function (x) { return '<span class="muted" title="' + esc(x.pesan) + '">' + esc(x.nama) + ' dilewati: ' + (SEBAB[x.jenis] || 'bermasalah') + '</span>'; }).join('') + '</div>';
            if (s.penyedia) segarkanPenyedia();
          }).catch(function (er) { out.innerHTML = '<div class="note bahaya">' + esc(er.message) + '</div>'; });
        };
      });
    }
  });

  /* ================================================================== QR MEJA */
  Router.daftar('meja', {
    judul: 'QR Meja', peran: ['owner'],
    muat: function () { return [['table.list', {}], ['theme.get', {}]]; },
    render: function (ctx) {
      var self = this;
      return Promise.all([Q('table.list', {}), Q('theme.get', {})]).then(function (h) {
        var d = h[0], tema = h[1].terbit, b = Sesi.boot, s = b.set || {}, logoUrl = tema.logo || s.logo || '';
        if (ctx.basi()) return;
        var basis = (d.frontend || (location.origin + location.pathname)).replace(/[?#].*$/, '');
        var url = function (m) { return basis + '?m=' + encodeURIComponent(m.token); };
        var data = function (m) { return { tema: tema, usaha: s.nama_usaha || b.outlet.nama, logo: data.logo || logoUrl, meja: m.nama, area: m.area, url: url(m), cara: d.cara, jenis: 'a6' }; };
        var nmTpl = (QR.TEMPLATE.filter(function (x) { return x.id === tema.template; })[0] || QR.TEMPLATE[0]).nama;
        ctx.el.innerHTML = kepala('Meja & QR', 'Desain kartu mengikuti template menu yang terbit: ' + esc(nmTpl) + '.', '<button class="btn btn-primary" data-tambah>' + ik('plus', 18) + 'Tambah Meja</button><button class="btn btn-secondary" data-massal>Tambah Massal</button><button class="btn btn-accent" data-cetak' + (d.meja.length ? '' : ' disabled') + '>' + ik('printer', 18) + 'Cetak Semua QR</button>') +
          (d.link ? '<section class="card col link-menu" id="linkMenu"></section>' : '') +
          (d.meja.length ? '<div class="note" style="margin-bottom:16px">' + ik('palet', 18) + '<span>Ingin desain lain? Ganti template di <a href="#/kustomisasi">Kustomisasi Menu</a>, lalu cetak ulang. Kartu yang sudah tertempel tetap bisa dipindai selama tokennya tidak diganti.</span></div><div class="grid4">' + d.meja.map(function (m) {
            return '<div class="card col" style="gap:10px;align-items:center;text-align:center' + (m.aktif ? '' : ';opacity:.6') + '"><button type="button" class="kartu-mini" data-lihat="' + m.id + '" aria-label="Lihat kartu ' + esc(m.nama) + '"></button><b style="font-size:18px">' + esc(m.nama) + '</b>' + (m.area ? '<span class="chip kecil">' + esc(m.area) + '</span>' : '') +
              '<label class="saklar kecil"><input type="checkbox" data-aktif="' + m.id + '"' + (m.aktif ? ' checked' : '') + '><i></i>' + (m.aktif ? 'Aktif' : 'Nonaktif') + '</label>' +
              '<div class="row wrap" style="justify-content:center"><button class="btn btn-secondary btn-sm" data-png="' + m.id + '">' + ik('unduh', 16) + 'Unduh Kartu</button><button class="btn btn-ghost btn-sm" data-ubah="' + m.id + '">' + ik('edit', 16) + '</button><button class="btn btn-ghost btn-sm" data-buka="' + m.id + '" title="Buka menu">' + ik('luar', 16) + '</button></div>' +
              '<button class="btn btn-ghost btn-sm bahaya" data-token="' + m.id + '">' + ik('segar', 16) + 'Ganti Token</button></div>';
          }).join('') + '</div>' : '<div class="card kosong">' + ilus('qr') + '<b>Belum ada meja.</b><span>Tambahkan meja lalu cetak QR-nya.</span><button class="btn btn-primary" data-massal>Tambah Massal</button></div>');
        if (d.link) pasangLink($('#linkMenu', ctx.el), d.link, basis, s.nama_usaha || b.outlet.nama);
        var cari = function (id) { return d.meja.filter(function (m) { return m.id === id; })[0]; };
        var gambarKartu = function () { if (!ctx.basi()) $$('[data-lihat]', ctx.el).forEach(function (x) { x.innerHTML = KartuQR.svg(data(cari(x.getAttribute('data-lihat')))); }); };
        KartuQR.siap(tema).then(gambarKartu);
        if (logoUrl) KartuQR.siapkanLogo(logoUrl).then(function (u) { data.logo = u; });
        ctx.el.onclick = function (e) {
          var t;
          if (e.target.closest('[data-tambah]')) formMeja(null, function () { self.render(ctx); });
          if ((t = e.target.closest('[data-ubah]'))) formMeja(cari(t.getAttribute('data-ubah')), function () { self.render(ctx); });
          if (e.target.closest('[data-massal]')) massal(function () { self.render(ctx); });
          if ((t = e.target.closest('[data-png]'))) { var m = cari(t.getAttribute('data-png')); sibuk(t, KartuQR.png(data(m)), 'Menyiapkan…').then(function (g) { unduhBerkas(g, 'Kartu QR ' + m.nama + '.png'); }).catch(galatToast); }
          if ((t = e.target.closest('[data-lihat]'))) cetakQR([cari(t.getAttribute('data-lihat'))], data, nmTpl);
          if ((t = e.target.closest('[data-buka]'))) W.open(url(cari(t.getAttribute('data-buka'))), '_blank', 'noopener');
          if ((t = e.target.closest('[data-token]'))) { var mm = cari(t.getAttribute('data-token')); Modal.tanya('Ganti token ' + mm.nama + '?', 'QR lama langsung tidak berlaku. Cetak dan tempel QR baru setelah ini.', { ya: 'Ganti Token', bahaya: true }).then(function (y) { if (y) T('table.regenerateToken', { id: mm.id }).then(function () { toast('Token diganti. Cetak ulang QR ' + mm.nama + '.', 'ok'); self.render(ctx); }).catch(galatToast); }); }
          if (e.target.closest('[data-cetak]')) cetakQR(d.meja.filter(function (m) { return m.aktif; }), data, nmTpl);
        };
        ctx.el.onchange = function (e) { var c = e.target.closest('[data-aktif]'); if (c) { var m = cari(c.getAttribute('data-aktif')); T('table.save', { id: m.id, nama: m.nama, area: m.area, aktif: c.checked }).then(function () { self.render(ctx); }).catch(galatToast); } };
      });
    }
  });
  /* Link menu untuk bio: alamat pendek yang hanya menampilkan menu. Bentuknya <aplikasi>/<alamat>; bila hosting tidak mendukungnya, dipakai <aplikasi>/?o=<alamat>. */
  function pasangLink(el, link, basis, usaha) {
    var dasar = new URL('./', basis).href, pendek = false, penuh = function () { return dasar + (pendek ? '' : '?o=') + link.slug; }, tampil = function (u) { return u.replace(/^https?:\/\//, ''); };
    var simpan = function (btn, d) { return sibuk(btn, T('link.save', d)).then(function (r) { link = r; gambar(); return r; }); };
    var gambar = function () {
      var kepalaL = '<div class="row antara wrap"><div class="grow"><h2>Link menu untuk bio</h2><p class="muted kecil">Hanya menampilkan menu, tanpa meja dan tanpa tombol pesan. Cocok untuk bio Instagram, TikTok, atau WhatsApp.</p></div>' + (link.slug ? '<label class="saklar kecil"><input type="checkbox" data-link-aktif' + (link.aktif ? ' checked' : '') + '><i></i>' + (link.aktif ? 'Tampil' : 'Disembunyikan') + '</label>' : '') + '</div>';
      el.innerHTML = kepalaL + (link.slug ? '<div class="link-kotak' + (link.aktif ? '' : ' redup') + '"><span class="mono" title="' + esc(penuh()) + '">' + esc(tampil(penuh())) + '</span><button class="btn btn-primary btn-sm" data-link="salin">' + ik('salin', 16) + 'Salin</button></div>' +
        '<div class="row wrap"><button class="btn btn-secondary btn-sm" data-link="bagikan">' + ik('kirim', 16) + 'Bagikan</button><button class="btn btn-secondary btn-sm" data-link="ubah">' + ik('edit', 16) + 'Ubah alamat</button><button class="btn btn-ghost btn-sm" data-link="lihat">' + ik('luar', 16) + 'Lihat</button></div>'
        : '<div class="row wrap"><button class="btn btn-primary" data-link="ubah">' + ik('plus', 18) + 'Buat link menu</button></div>');
    };
    gambar();
    if (new URL(dasar).origin === location.origin) fetch(dasar + (link.slug || link.saran || 'kopi-senja'), { method: 'HEAD', cache: 'no-store' }).then(function (r) { if (r.ok) { pendek = true; gambar(); } }).catch(function () { });
    el.onclick = function (e) {
      var t = e.target.closest('[data-link]'); if (!t) return; e.stopPropagation(); var a = t.getAttribute('data-link');
      if (a === 'salin') salin(penuh());
      else if (a === 'lihat') W.open(penuh(), '_blank', 'noopener');
      else if (a === 'bagikan') { if (navigator.share) navigator.share({ title: 'Menu ' + usaha, text: 'Lihat menu ' + usaha, url: penuh() }).catch(function () { }); else salin(penuh()); }
      else {
        var rapi = function (v) { return v.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-{2,}/g, '-').slice(0, 30); };
        var md = Modal.buka({ judul: link.slug ? 'Ubah alamat link' : 'Buat link menu', lebar: 'sempit', isi: '<form class="col" style="gap:12px"><div class="field"><label>Alamat</label><div class="link-isi"><span class="mono">' + esc(tampil(dasar + (pendek ? '' : '?o='))) + '</span><input name="slug" maxlength="30" autocapitalize="none" autocomplete="off" spellcheck="false" value="' + esc(link.slug || link.saran) + '"></div><small>3–30 karakter: huruf kecil, angka, dan tanda hubung.</small></div>' +
          (link.slug ? '<div class="note">' + ik('info', 18) + '<span>Alamat lama tetap bisa dibuka, jadi link yang sudah tersebar tidak mati.</span></div>' : '') + '</form>', kaki: '<button class="btn btn-secondary" data-tutup>Batal</button><button class="btn btn-primary" data-ok>Simpan</button>' });
        var f = $('form', md.el), kirim = function () { simpan($('[data-ok]', md.el), { slug: f.slug.value.replace(/^-+|-+$/g, ''), aktif: true }).then(function () { md.tutup(); toast('Link menu siap. Tekan Salin, lalu tempel di bio.', 'ok', 4000); }).catch(function (er) { if (!tampilGalat(f, er)) galatToast(er); }); };
        f.slug.addEventListener('input', function () { var v = rapi(f.slug.value); if (v !== f.slug.value) f.slug.value = v; });
        f.onsubmit = function (ev) { ev.preventDefault(); kirim(); }; $('[data-ok]', md.el).onclick = kirim;
      }
    };
    el.onchange = function (e) { if (!e.target.hasAttribute('data-link-aktif')) return; e.stopPropagation(); T('link.save', { aktif: e.target.checked }).then(function (r) { link = r; gambar(); toast(r.aktif ? 'Link menu tampil lagi.' : 'Link menu disembunyikan.', 'ok'); }).catch(function (er) { gambar(); galatToast(er); }); };
  }
  function formMeja(m, selesai) {
    var md = Modal.buka({ judul: m ? 'Ubah Meja' : 'Tambah Meja', lebar: 'sempit', isi: '<form class="col" style="gap:12px"><div class="field"><label>Nama meja</label><input name="nama" value="' + esc(m ? m.nama : '') + '" placeholder="Meja 05"></div><div class="field"><label>Area</label><input name="area" value="' + esc(m ? m.area : '') + '" placeholder="Indoor, Outdoor, Lantai 2"></div></form>',
      kaki: '<button class="btn btn-secondary" data-tutup>Batal</button><button class="btn btn-primary" data-ok>Simpan</button>' });
    $('[data-ok]', md.el).onclick = function () { var f = $('form', md.el); sibuk(this, T('table.save', { id: m ? m.id : '', nama: f.nama.value, area: f.area.value, aktif: m ? m.aktif : true })).then(function () { md.tutup(); segarkanBoot(); selesai(); }).catch(function (er) { if (!tampilGalat(f, er)) galatToast(er); }); };
  }
  function massal(selesai) {
    var md = Modal.buka({ judul: 'Tambah Meja Massal', lebar: 'sempit', isi: '<form class="col" style="gap:12px"><div class="field"><label>Awalan nama</label><input name="prefix" value="Meja"></div><div class="grid2"><div class="field"><label>Dari nomor</label><input name="dari" type="number" min="1" value="1"></div><div class="field"><label>Sampai nomor</label><input name="sampai" type="number" min="1" value="20"></div></div><div class="field"><label>Area</label><input name="area" placeholder="Indoor"></div></form>',
      kaki: '<button class="btn btn-secondary" data-tutup>Batal</button><button class="btn btn-primary" data-ok>Tambah</button>' });
    $('[data-ok]', md.el).onclick = function () { var f = $('form', md.el); sibuk(this, T('table.bulk', dataForm(f))).then(function (r) { md.tutup(); toast(r.dibuat + ' meja ditambahkan.', 'ok'); segarkanBoot(); selesai(); }).catch(function (er) { if (!tampilGalat(f, er)) galatToast(er); }); };
  }
  function unduhBerkas(isi, nama) { var u = URL.createObjectURL(isi), a = document.createElement('a'); a.href = u; a.download = nama; a.click(); setTimeout(function () { URL.revokeObjectURL(u); }, 5000); }
  /* Cetak kartu QR: A6 tegak, stiker 8×8 cm (6 per A4), atau 4 kartu per A4. Desain dari js/kartu-qr.js. */
  function cetakQR(meja, data, nmTpl) {
    if (!meja.length) { toast('Belum ada meja yang aktif.', 'warn'); return; }
    var tata = lokal.ambil('qrder_tata_qr', 'a6'), KET = { a6: 'Satu kartu per lembar A6 (10,5 × 14,8 cm).', stiker: 'Enam stiker per lembar A4. Gunting di garis putus-putus.', a4: 'Empat kartu per lembar A4. Gunting di garis putus-putus.' };
    var md = Modal.buka({ judul: meja.length > 1 ? 'Cetak QR Meja (' + meja.length + ')' : 'Kartu QR ' + meja[0].nama, lebar: 'lebar', isi: '<div class="seg" style="max-width:460px;margin-bottom:10px">' + [['a6', 'Kartu A6'], ['stiker', 'Stiker 8×8 cm'], ['a4', '4 per A4']].map(function (x) { return '<button data-tata="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div><p class="kecil muted" id="ketQR"></p><div id="pvQR" class="kartu-pratinjau"></div>' +
      '<p class="kecil muted" style="margin-top:10px">Desain <b>' + esc(nmTpl) + '</b>, sama dengan template menu. Di jendela cetak pilih skala 100% dan nyalakan <b>Grafis latar belakang</b> bila warnanya tidak ikut tercetak.</p>',
      kaki: '<button class="btn btn-secondary" data-tutup>Tutup</button><button class="btn btn-secondary" data-polos>' + ik('qr', 18) + 'QR Polos</button><button class="btn btn-primary" data-cetak>' + ik('printer', 18) + 'Cetak</button>' });
    $('[data-polos]', md.el).hidden = meja.length > 1;                                                               // QR tanpa desain, untuk dipakai di desain sendiri
    var pv = function () {
      $$('[data-tata]', md.el).forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-tata') === tata); });
      $('#ketQR', md.el).textContent = KET[tata];
      $('#pvQR', md.el).innerHTML = KartuQR.svg(Object.assign({}, data(meja[0]), { jenis: tata === 'stiker' ? 'stiker' : 'a6' }));
    };
    md.el.addEventListener('click', function (e) {
      var t = e.target.closest('[data-tata]'); if (t) { tata = t.getAttribute('data-tata'); lokal.simpan('qrder_tata_qr', tata); pv(); }
      if ((t = e.target.closest('[data-polos]'))) { var a = document.createElement('a'); a.href = QRGen.png(data(meja[0]).url, 1200); a.download = 'QR polos ' + meja[0].nama + '.png'; a.click(); }
      if ((t = e.target.closest('[data-cetak]'))) sibuk(t, KartuQR.cetak(meja.map(data), tata), 'Menyiapkan…').catch(galatToast);
    });
    pv();
  }
})(window);
