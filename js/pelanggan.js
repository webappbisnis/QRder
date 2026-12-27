/* QRder — Halaman pelanggan (PRD §5.1, §5.8): menu bertemplate, detail + add-on, keranjang, kirim pesanan, Pesanan Saya,
 * Asisten AI, bayar online (bila outlet punya payment gateway), dan mode tampil saja untuk link menu di bio (opsi.slug, tanpa pemesanan).
 * Bisa dipasang di halaman penuh (?m=<token> atau /<alamat-link>) atau di bingkai live preview Studio (opsi.pratinjau).
 * Katalog disimpan di perangkat (localStorage, divalidasi dengan katalog_versi) → menu dibuka ulang ≤ 1 detik.
 */
(function (W) {
  'use strict';
  var TPL_FONT = { premium: 'playfair', classic: 'lora', colorful: 'nunito', editorial: 'fraunces' };
  var URL_FONT = { inter: 'Inter:wght@400;500;600;700', poppins: 'Poppins:wght@400;500;600;700', nunito: 'Nunito:wght@400;600;700;800', playfair: 'Playfair+Display:wght@500;600;700',
    lora: 'Lora:ital,wght@0,400;0,600;0,700;1,400', fraunces: 'Fraunces:opsz,wght@9..144,500;9..144,700' };
  function muatFont(f) {
    if (!URL_FONT[f] || f === 'inter') return;
    var id = 'font-' + f; if (document.getElementById(id)) return;
    var l = document.createElement('link'); l.id = id; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=' + URL_FONT[f] + '&display=swap'; document.head.appendChild(l);
  }
  var ST_URUT = ['menunggu_bayar', 'lunas', 'diproses', 'siap', 'diantar'];
  var ST_AKHIR = { diantar: 1, batal: 1, kedaluwarsa: 1 };

  function Pelanggan(root, o) {
    var s = this; this.root = root; this.o = o || {}; this.slug = o.slug || ''; this.m = o.token || (this.slug ? 'lihat-' + this.slug : '');
    this.kat = ''; this.cari = ''; this.filter = { label: [], min: '', maks: '', tersedia: false }; this.urut = 'populer';
    this.view = 'menu'; this.kartuSt = {}; this.statusPsn = {};
    this.cart = o.pratinjau ? [] : lokal.ambil('qrder_cart_' + this.m, []);
    this.jenis = lokal.ambil('qrder_jenis_' + this.m, 'dine_in');
    this.nama = o.pratinjau ? '' : String(lokal.ambil('qrder_nama', '') || '');      // nama pemesan terakhir di HP ini
    this.psn = o.pratinjau ? [] : (lokal.ambil('qrder_psn_' + this.m, []) || []).filter(function (x) { return x.tgl === hariStr(); });
    root.classList.add('cust-wadah');
    root.addEventListener('click', function (e) { s.klik(e); });
    root.addEventListener('input', function (e) { if (e.target.matches('[data-cari]')) { s.cari = e.target.value; s.renderTpl(); } if (e.target.matches('[data-nama]')) { s.nama = e.target.value; s.galatNama(false); } });
    root.addEventListener('change', function (e) { if (e.target.matches('[data-sort]')) { s.urut = e.target.value; s.renderTpl(); } });
    root.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.matches('[role=button][data-aksi]')) { e.preventDefault(); e.target.click(); } });
    if (o.paket) { this.terapkan(o.paket); this.render(); }
    /* Kembali dari halaman gateway lewat tombol Back: halaman ini dihidupkan lagi apa adanya, jadi status bayarnya diperiksa. */
    if (!o.pratinjau) W.addEventListener('pageshow', function (e) { if (e.persisted && s.byr) s.pantauBayar(s.byr.id); });
  }
  var P = Pelanggan.prototype;

  /* ------------------------------------------------------------------ data */
  P.mulai = function () {
    var s = this, simpan = lokal.ambil('qrder_menu_' + this.m, null);
    if (simpan && simpan.katalog) { this.terapkan(simpan); this.render(); }
    else this.renderKerangka();
    var v = simpan && simpan.katalog ? simpan.katalog_versi : 0;
    return (this.slug ? T('menu.publik', { s: this.slug, v: v }, { diam: !!simpan }) : T('menu.get', { m: this.m, v: v }, { diam: !!simpan })).then(function (d) {
      if (d.terkunci) { lokal.hapus('qrder_menu_' + s.m); return s.renderStatus('kunci', d.outlet && d.outlet.nama); }
      if (d.sama && simpan) { s.paket.meja = d.meja; s.paket.buka = d.buka; s.lemah = false; s.render(); }
      else { lokal.simpan('qrder_menu_' + s.m, d); s.terapkan(d); s.lemah = false; s.render(); }
      if (s.lihat()) return;
      s.segarkanPesanan(); s.pulangBayar();
    }).catch(function (er) {
      if (er.code === 'QR_TIDAK_BERLAKU' || er.code === 'LINK_TIDAK_BERLAKU') { lokal.hapus('qrder_menu_' + s.m); return s.renderStatus(s.slug ? 'link' : 'qr'); }
      if (simpan) { s.lemah = true; s.render(); }
      else s.renderStatus('putus', er.message);
    });
  };
  P.terapkan = function (d) {
    this.paket = d; this.katalog = d.katalog; this.tema = d.tema || QR_TEMA_BAWAAN();
    W.ZONA_OFF = ({ 'Asia/Makassar': 8, 'Asia/Jayapura': 9 })[(d.aturan || {}).zona_waktu] || 7;
    if (!this.katalog.kategori.some(function (k) { return k.id === this.kat; }, this)) this.kat = '';
    var ada = {}; this.katalog.produk.forEach(function (p) { ada[p.id] = p; });
    this.cart = this.cart.filter(function (c) { return ada[c.id_produk]; });
  };
  function QR_TEMA_BAWAAN() { return { template: 'modern-cafe', warna_aksen: '#F5903D', font: 'inter', sudut: 'bulat', tampilkan_deskripsi: true, ukuran_foto: 'sedang', teks_sambutan: '' }; }
  P.setTema = function (t) { this.tema = t; if (this.paket) { this.paket.tema = t; this.render(); } };
  P.lihat = function () { return !!(this.slug || (this.paket && this.paket.lihat)); };         // hanya menampilkan menu, tanpa pemesanan
  P.bisaOnline = function () { return !!this.paket.aturan.bayar_online; };
  P.bisaKasir = function () { return !this.bisaOnline() || this.paket.aturan.bayar_kasir !== false; };
  P.online = function () { return this.bisaOnline() && (!this.bisaKasir() || this.cara !== 'kasir'); };      // cara bayar yang sedang dipilih di keranjang
  P.peta = function () { return QR.harga.peta(this.katalog); };
  P.tgl = function () { return hariStr(); };
  P.simpanCart = function () { if (!this.o.pratinjau) lokal.simpan('qrder_cart_' + this.m, this.cart); };

  /* ------------------------------------------------------------------ kerangka & status */
  P.renderKerangka = function () {
    var kartu = ''; for (var i = 0; i < 6; i++) kartu += '<div class="mc-kartu"><div class="sk" style="aspect-ratio:4/3"></div><div class="sk" style="height:16px;width:70%"></div><div class="sk" style="height:14px;width:40%"></div></div>';
    this.root.innerHTML = '<div class="cust polos"><div class="c-main"><div class="c-isi" style="padding-top:20px"><div class="sk" style="height:48px;border-radius:24px"></div><div class="row">' +
      '<div class="sk" style="height:40px;width:80px;border-radius:20px"></div><div class="sk" style="height:40px;width:100px;border-radius:20px"></div><div class="sk" style="height:40px;width:90px;border-radius:20px"></div></div><div class="mc-grid">' + kartu + '</div></div></div></div>';
  };
  P.renderStatus = function (jenis, info) {
    var isi = {
      qr: [ilus('qr'), 'QR tidak berlaku', 'Silakan hubungi kasir untuk bantuan.'],
      kunci: this.slug ? [ilus('cangkir'), 'Menu sedang tidak ditampilkan', esc(info || 'Outlet ini') + ' sedang menutup link menunya. Silakan datang langsung atau coba lagi nanti.'] : [ilus('cangkir'), 'Pemesanan lewat QR sedang tidak tersedia', 'Silakan pesan langsung di kasir.'],
      link: [ilus('cangkir'), 'Link menu tidak ditemukan', 'Periksa lagi alamatnya, atau minta link terbaru dari kafe/restonya.'],
      putus: [ilus('cangkir'), 'Menu belum bisa dimuat', esc(info || 'Periksa koneksi internet, lalu coba lagi.') + '<br><button class="btn btn-primary" data-aksi="ulang" style="margin-top:14px">' + ik('segar', 18) + 'Coba lagi</button>']
    }[jenis];
    this.root.innerHTML = '<div class="cust polos"><div class="c-main"><div class="c-status">' + isi[0] + '<h1 style="font-size:24px;line-height:32px">' + isi[1] + '</h1><p class="muted">' + isi[2] + '</p></div></div></div>';
  };

  /* ------------------------------------------------------------------ shell */
  P.render = function () {
    var s = this, t = this.tema || QR_TEMA_BAWAAN(), pk = this.paket, nama = esc(pk.outlet.nama), logo = t.logo || pk.outlet.logo;
    var font = t.font && t.font !== 'inter' ? t.font : (TPL_FONT[t.template] || 'inter'); muatFont(font); muatFont(t.font);
    var gaya = '--accent:' + t.warna_aksen + ';--accent-strong:' + gelap(t.warna_aksen, .1) + ';--accent-soft:' + campur(t.warna_aksen, '#ffffff', .78) + ';' +
      (t.font && t.font !== 'inter' ? '--font-tpl:\'' + QR.FONT[t.font] + '\', var(--font);' : '');
    var jmlAktif = this.psn.filter(function (x) { var st = s.statusPsn[x.id]; return !st || !ST_AKHIR[st.status]; }).length;
    var nav = [['menu', 'menu', 'Menu'], ['pesanan', 'tas', 'Pesanan Saya'], ['riwayat', 'riwayat', 'Riwayat']];
    var ai = pk.ai && pk.ai.aktif, lihat = this.lihat(), a = pk.aturan || {}, jam2 = function (x) { return esc(String(x || '').replace(':', '.')); };
    if (this.slug) document.title = 'Menu ' + pk.outlet.nama;
    var lapisan = $$('.cust > .lapis', this.root);                     // sheet yang sedang terbuka tetap dipertahankan saat render ulang
    this.root.innerHTML = '<div class="cust tpl-' + t.template + ' sudut-' + t.sudut + ' foto-' + t.ukuran_foto + (t.tampilkan_deskripsi === false ? ' tanpa-desk' : '') + (lihat ? ' lihat' : '') + '" style="' + gaya + '">' +
      '<aside class="c-side"><div class="sb-logo"><span class="lg">' + (logo ? '<img src="' + esc(logo) + '" alt="" onerror="this.remove()">' : ik('kopi', 22)) + '</span><div><b>' + nama + '</b><small>QRder · Menu digital</small></div></div>' +
      (lihat ? '</aside>' : '<nav class="nav">' + nav.map(function (n) { return '<button data-view="' + n[0] + '" class="' + (s.view === n[0] ? 'on' : '') + '">' + ik(n[1], 20) + '<span>' + n[2] + '</span>' + (n[0] === 'pesanan' && jmlAktif ? '<b class="bdg">' + jmlAktif + '</b>' : '') + '</button>'; }).join('') +
      (ai ? '<button data-aksi="ai">' + ik('sparkles', 20) + '<span>Asisten AI</span></button>' : '') + '</nav>' +
      '<span class="pil-meja">' + ik('pin', 18) + '<span>' + esc(pk.meja.nama) + (pk.meja.area ? ' · ' + esc(pk.meja.area) : '') + '</span></span></aside>') +
      '<div class="c-main" id="cMain"><header class="c-top"><span class="c-logo">' + (logo ? '<img src="' + esc(logo) + '" alt="" onerror="this.remove()">' : ik('kopi', 20)) + '</span><div class="grow"><b class="trunc">' + nama + '</b><small>Menu digital</small></div>' +
      '<span class="pil-meja">' + (lihat ? ik('jam', 16) + (pk.buka ? 'Buka' : 'Tutup') : ik('pin', 16) + esc(pk.meja.nama)) + '</span></header>' +
      (this.lemah ? '<div class="banner warn koneksi-lemah">' + ik('wifi', 18) + 'Koneksi lemah — menampilkan menu tersimpan</div>' : '') +
      '<div class="c-isi" id="cIsi"></div>' +
      (lihat ? '<footer class="c-info"><b>Mau pesan?</b><span>Datang ke ' + nama + ', lalu scan QR di meja.</span><ul>' + (pk.outlet.alamat ? '<li>' + ik('pin', 18) + '<span>' + esc(pk.outlet.alamat) + '</span></li>' : '') +
        '<li>' + ik('jam', 18) + '<span>Buka ' + jam2(a.jam_buka) + '–' + jam2(a.jam_tutup) + '</span></li>' + (pk.outlet.telepon ? '<li>' + ik('hp', 18) + '<a href="tel:' + esc(String(pk.outlet.telepon).replace(/[^\d+]/g, '')) + '">' + esc(pk.outlet.telepon) + '</a></li>' : '') + '</ul><small>Menu digital oleh QRder</small></footer>' : '') +
      (ai ? '<button class="c-ai-fab" data-aksi="ai">' + ik('sparkles', 18) + 'Tanya ' + esc(/^asisten/i.test(pk.ai.nama || '') || !pk.ai.nama ? 'Asisten' : pk.ai.nama) + '</button>' : '') +
      (lihat ? '' : '<button class="c-cartbar" data-aksi="keranjang" hidden></button>' +
      '<nav class="c-bnav">' + [['menu', 'menu', 'Menu'], ['ai', 'sparkles', 'Asisten'], ['pesanan', 'tas', 'Pesanan Saya'], ['riwayat', 'riwayat', 'Riwayat']].map(function (n) {
        if (n[0] === 'ai' && !ai) return '<button disabled style="opacity:.35">' + '<span class="ik-w">' + ik(n[1], 20) + '</span>' + n[2] + '</button>';
        return '<button ' + (n[0] === 'ai' ? 'data-aksi="ai"' : 'data-view="' + n[0] + '"') + ' class="' + (s.view === n[0] ? 'on' : '') + '"><span class="ik-w">' + ik(n[1], 20) + '</span>' + n[2] + (n[0] === 'pesanan' && jmlAktif ? '<b class="bdg">' + jmlAktif + '</b>' : '') + '</button>';
      }).join('') + '</nav>') + '</div>' +
      (lihat ? '' : '<aside class="c-sum" id="cSum"></aside>') + '</div>';
    lapisan.forEach(function (l) { s.root.firstChild.appendChild(l); });
    /* Saat menggulir: tab kategori ikut menyorot bagian yang sedang dibaca, dan tombol Asisten menyingkir ketika
     * pelanggan menggulir ke bawah (muncul lagi saat menggulir ke atas) agar tidak menutupi menu. */
    var utama = $('#cMain', this.root), yLalu = 0, jadwal = false;
    if (utama) utama.addEventListener('scroll', function () {
      if (jadwal) return; jadwal = true;
      requestAnimationFrame(function () {
        jadwal = false; var y = utama.scrollTop, fab = $('.c-ai-fab', s.root);
        if (fab) { if (y > yLalu + 6 && y > 160) fab.classList.add('ciut'); else if (y < yLalu - 6 || y <= 160) fab.classList.remove('ciut'); }
        yLalu = y; s.sorotBab();
      });
    }, { passive: true });
    this.renderView(); this.renderCart();
  };
  P.sorotBab = function () {
    var area = $('#tplArea', this.root), utama = $('#cMain', this.root); if (!area || !utama || area.getAttribute('data-mode') !== 'bab') return;
    var batas = utama.getBoundingClientRect().top + 140, bab = $$('[id^="bab-"]', area), aktif = bab.length ? bab[0].id.slice(4) : null;
    bab.forEach(function (b) { if (b.getBoundingClientRect().top <= batas) aktif = b.id.slice(4); });
    if (aktif === this._babAktif) return; this._babAktif = aktif;
    $$('[data-aksi="kat"]', this.root).forEach(function (btn) {
      var on = btn.getAttribute('data-id') === aktif; btn.classList.toggle('on', on);
      var bar = btn.parentNode; if (on && bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: Math.max(0, btn.offsetLeft - 24), behavior: 'smooth' });
    });
  };
  function hexRgb(h) { h = String(h || '#F5903D').replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  function rgbHex(a) { return '#' + a.map(function (x) { return ('0' + Math.max(0, Math.min(255, Math.round(x))).toString(16)).slice(-2); }).join(''); }
  function gelap(h, f) { return rgbHex(hexRgb(h).map(function (x) { return x * (1 - f); })); }
  function campur(a, b, f) { var x = hexRgb(a), y = hexRgb(b); return rgbHex(x.map(function (v, i) { return v * (1 - f) + y[i] * f; })); }

  P.renderView = function () {
    var isi = $('#cIsi', this.root); if (!isi) return;
    $$('[data-view]', this.root).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-view') === this.view); }, this);
    if (this.view === 'menu') this.renderMenu(isi);
    else this.renderPesanan(isi);
    var fab = $('.c-ai-fab', this.root); if (fab) fab.hidden = this.view !== 'menu';
  };

  /* ------------------------------------------------------------------ menu */
  P.produkTampil = function () {
    var s = this, q = QR.normal(this.cari), f = this.filter, tgl = this.tgl();
    var hasil = this.katalog.produk.filter(function (p) {
      if (q && QR.normal(p.nama + ' ' + p.desk).indexOf(q) < 0) return false;
      if (f.tersedia && p.status !== 'aktif') return false;
      if (f.label.length && !f.label.some(function (l) { return (p.label || []).indexOf(l) >= 0 || (l === 'Promo' && QR.harga.promoAktif(p, tgl)); })) return false;
      var h = QR.harga.efektif(p, tgl);
      if (f.min && h < +f.min) return false;
      if (f.maks && h > +f.maks) return false;
      return true;
    });
    if (this.urut === 'murah') hasil.sort(function (a, b) { return QR.harga.efektif(a, tgl) - QR.harga.efektif(b, tgl); });
    else if (this.urut === 'mahal') hasil.sort(function (a, b) { return QR.harga.efektif(b, tgl) - QR.harga.efektif(a, tgl); });
    else if (this.urut === 'populer') hasil.sort(function (a, b) { var x = (a.label || []).indexOf('Best Seller') >= 0 ? 0 : 1, y = (b.label || []).indexOf('Best Seller') >= 0 ? 0 : 1; return x - y || a.urutan - b.urutan; });
    return hasil;
  };
  P.konteksTpl = function () {
    var s = this, produk = this.produkTampil(), tgl = this.tgl(), kat = this.katalog.kategori;
    var perKat = kat.map(function (k) { return { k: k, produk: produk.filter(function (p) { return p.kat === k.id; }) }; }).filter(function (x) { return x.produk.length; });
    return {
      s: s, lihat: this.lihat(), tema: this.tema, outlet: this.paket.outlet, kategori: kat, aktif: this.kat, cari: this.cari, produk: produk, perKat: perKat, urut: this.urut,
      filterAktif: !!(this.filter.label.length || this.filter.min || this.filter.maks || this.filter.tersedia),
      dipilih: this.kat ? produk.filter(function (p) { return p.kat === s.kat; }) : produk,
      harga: function (p) { var e = QR.harga.efektif(p, tgl); return { e: e, asli: p.harga, promo: e < p.harga }; },
      hargaHtml: function (p, tanpaRp) { var e = QR.harga.efektif(p, tgl), f = tanpaRp ? function (n) { return angka(Math.round(n / 1000)); } : rp; return (e < p.harga ? '<span class="coret">' + f(p.harga) + '</span>' : '') + f(e); },
      st: function (p) { return s.kartuSt[p.id] || (s.kartuSt[p.id] = { opsi: (QR.harga.opsiBawaan(s.katalog, p))[0] || '', qty: 1 }); },
      grupPertama: function (p) { var g = s.peta().grup[(p.grup || [])[0]]; return g && g.tipe === 'satu' ? g : null; },
      diCart: function (id) { return s.cart.filter(function (c) { return c.id_produk === id; }).reduce(function (n, c) { return n + c.qty; }, 0); },
      labelHtml: function (p) { var l = (p.label || []).slice(0, 2); if (p.status === 'habis') l = ['Habis']; return l.length ? '<div class="lbl">' + l.map(function (x) { return '<span class="l-' + esc(x.replace(/\s/g, '')) + '">' + esc(x) + '</span>'; }).join('') + '</div>' : ''; },
      foto: function (p, lebar) { return fotoHtml(p, lebar && 'lebar'); }
    };
  };
  P.renderMenu = function (isi) {
    var pk = this.paket, t = this.tema, f = this.filter;
    var tutup = !pk.buka && !this.o.pratinjau ? '<div class="banner warn">' + ik('jam', 18) + 'Kami sedang tutup. ' + (this.lihat() ? 'Buka' : 'Pemesanan dibuka') + ' pukul ' + esc(String(pk.aturan.jam_buka).replace(':', '.')) + '–' + esc(String(pk.aturan.jam_tutup).replace(':', '.')) + '.' + (this.lihat() ? '' : ' Menu tetap bisa dilihat.') + '</div>' : '';
    var banner = t.banner ? '<div class="c-banner-img c-banner-kustom"><img src="' + esc(t.banner) + '" alt="Banner ' + esc(pk.outlet.nama) + '" onerror="this.parentNode.remove()"></div>' : '';   // banner kustom: semua template
    isi.innerHTML = tutup + banner + '<div class="c-cari"><label class="cari"><span class="sr">Cari menu</span>' + ik('search', 20) + '<input data-cari type="search" placeholder="Cari menu…" value="' + esc(this.cari) + '" autocomplete="off"></label>' +
      '<button class="btn-filter" data-aksi="filter" aria-label="Filter">' + ik('filter', 18) + '<span class="hide-xs">Filter</span>' + (f.label.length || f.min || f.maks || f.tersedia ? '<i class="titik"></i>' : '') + '</button></div>' +
      '<div class="tpl-area" id="tplArea"></div>';
    this.renderTpl();
  };
  P.renderTpl = function () {
    var area = $('#tplArea', this.root); if (!area) return;
    var t = (W.QRTemplat || {})[this.tema.template] || W.QRTemplat['modern-cafe'];
    var c = this.konteksTpl();
    area.setAttribute('data-mode', t.mode || 'filter');
    area.innerHTML = '<h1 class="c-judul">' + esc(t.judul ? t.judul(c) : 'Menu ' + this.paket.outlet.nama) + '</h1>' + (this.tema.teks_sambutan ? '<p class="c-sambut">' + esc(this.tema.teks_sambutan) + '</p>' : '') +
      (c.produk.length ? t.render(c) : '<div class="kosong c-kosong">' + ilus('cangkir') + '<b>Menu tidak ditemukan.</b><span>Coba kata lain' + (this.paket.ai && this.paket.ai.aktif ? ' atau tanya Asisten.' : '.') + '</span>' +
        (this.paket.ai && this.paket.ai.aktif ? '<button class="btn btn-accent" data-aksi="ai">' + ik('sparkles', 18) + 'Tanya Asisten</button>' : '') + '</div>');
  };

  /* ------------------------------------------------------------------ keranjang */
  P.barisCart = function (c) {
    var p = this.peta().produk[c.id_produk];
    if (!p) return null;
    try { var b = QR.harga.baris(this.katalog, c, this.tgl()); b.p = p; b.c = c; return b; }
    catch (e) { return { p: p, c: c, galat: e.message, subtotal: 0, addon: [], qty: c.qty }; }
  };
  P.ringkas = function () {
    var s = this, baris = this.cart.map(function (c) { return s.barisCart(c); }).filter(Boolean);
    var sub = baris.reduce(function (n, b) { return n + (b.p.status === 'aktif' && !b.galat ? b.subtotal : 0); }, 0);
    return { baris: baris, total: QR.harga.total(sub, this.paket.aturan, 0), jml: this.cart.reduce(function (n, c) { return n + c.qty; }, 0),
      masalah: baris.some(function (b) { return b.p.status !== 'aktif' || b.galat; }) };
  };
  P.tambah = function (id_produk, opsi, qty, catatan, sumber) {
    opsi = (opsi || []).slice().sort(); catatan = String(catatan || '').slice(0, 120);
    var kunci = id_produk + '|' + opsi.join(',') + '|' + catatan, ada = this.cart.filter(function (c) { return c.k === kunci; })[0];
    if (ada) ada.qty = Math.min(20, ada.qty + qty);
    else { if (this.cart.length >= 30) { toast('Maksimal 30 baris item per pesanan.', 'warn'); return; } this.cart.push({ k: kunci, id_produk: id_produk, opsi: opsi, qty: Math.min(20, qty), catatan: catatan, sumber: sumber || 'menu' }); }
    this.simpanCart(); this.renderCart(true);
    var p = this.peta().produk[id_produk]; toast((p ? p.nama : 'Item') + ' masuk keranjang', 'ok', 1800);
  };
  /* Tambah cepat dari kartu: pakai opsi kartu + bawaan. Bila masih ada grup wajib tanpa pilihan → buka detail. */
  P.tambahCepat = function (id, sumber, paksaDetail) {
    var p = this.peta().produk[id]; if (!p || p.status !== 'aktif' || this.lihat()) return;
    var st = this.kartuSt[id] || {}, opsi = QR.harga.opsiBawaan(this.katalog, p), g1 = this.peta().grup[(p.grup || [])[0]];
    if (st.opsi && g1) { opsi = opsi.filter(function (o) { return !g1.opsi.some(function (x) { return x.id === o; }); }); opsi.push(st.opsi); }
    if (paksaDetail) return this.detail(id, sumber);
    try { QR.harga.addon(this.katalog, p, opsi); } catch (e) { return this.detail(id, sumber); }
    this.tambah(id, opsi, st.qty || 1, '', sumber);
    if (st.qty) st.qty = 1;
    this.renderTpl();
  };
  P.htmlKeranjang = function (r, desktop) {
    var s = this;
    if (!r.baris.length) return '<div class="kosong" style="padding:24px 8px">' + ilus('cangkir') + '<b>Keranjang masih kosong</b><span>Pilih menu favoritmu dulu ya.</span>' + (desktop ? '' : '<div class="row"><button class="btn btn-secondary" data-aksi="tutup-lihat-menu">Lihat Menu</button>' + (this.paket.ai && this.paket.ai.aktif ? '<button class="btn btn-accent" data-aksi="ai">' + ik('sparkles', 18) + 'Tanya Asisten</button>' : '') + '</div>') + '</div>';
    return r.baris.map(function (b, i) {
      var habis = b.p.status !== 'aktif';
      return '<div class="ki-baris' + (habis ? ' ki-habis' : '') + '"><div class="foto">' + fotoHtml(b.p) + '</div><div style="min-width:0"><b class="trunc">' + esc(b.p.nama) + '</b>' +
        (b.addon && b.addon.length ? '<small class="trunc">' + esc(b.addon.map(function (a) { return a.opsi; }).join(', ')) + '</small>' : '') +
        (b.c.catatan ? '<i class="ct trunc">"' + esc(b.c.catatan) + '"</i>' : '') +
        (habis ? '<small class="bahaya-teks">Habis — hapus dari keranjang</small>' : b.galat ? '<small class="bahaya-teks">' + esc(b.galat) + '</small>' : '<span class="harga">' + rp(b.subtotal) + '</span>') + '</div>' +
        '<div class="col" style="align-items:flex-end;gap:6px"><div class="stepper kecil"><button data-aksi="cq" data-i="' + i + '" data-d="-1" aria-label="Kurangi">' + ik(b.c.qty > 1 ? 'minus' : 'hapus', 16) + '</button><span>' + b.c.qty + '</span>' +
        '<button data-aksi="cq" data-i="' + i + '" data-d="1" aria-label="Tambah"' + (b.c.qty >= 20 || habis ? ' disabled' : '') + '>' + ik('plus', 16) + '</button></div>' +
        (desktop ? '' : '<button class="btn btn-ghost btn-sm" data-aksi="ccat" data-i="' + i + '">' + ik('edit', 14) + 'Catatan</button>') + '</div></div>';
    }).join('');
  };
  P.htmlTotal = function (t) {
    var a = this.paket.aturan;
    return '<div class="rincian"><div><span>Subtotal</span><span>' + rp(t.subtotal) + '</span></div><div><span>Diskon</span><span>-' + rp(0) + '</span></div>' +
      (+a.ppn_persen ? '<div><span>PPN ' + a.ppn_persen + '%' + (t.termasuk_pajak ? ' (termasuk)' : '') + '</span><span>' + rp(t.ppn) + '</span></div>' : '') +
      (+a.service_persen ? '<div><span>Service ' + a.service_persen + '%</span><span>' + rp(t.service) + '</span></div>' : '') +
      '<div class="total"><span>Total</span><span>' + rp(t.total) + '</span></div></div>';
  };
  P.htmlJenis = function () {
    return '<div class="seg" role="radiogroup" aria-label="Jenis pesanan"><button data-aksi="jenis" data-v="dine_in" class="' + (this.jenis === 'dine_in' ? 'on' : '') + '" role="radio" aria-checked="' + (this.jenis === 'dine_in') + '">' + ik('sendok', 18) + 'Makan di sini</button>' +
      '<button data-aksi="jenis" data-v="take_away" class="' + (this.jenis === 'take_away' ? 'on' : '') + '" role="radio" aria-checked="' + (this.jenis === 'take_away') + '">' + ik('tas', 18) + 'Bawa pulang</button></div>';
  };
  /* Cara bayar: hanya tampil bila outlet menyalakan bayar online. Bawaannya online, supaya pelanggan tidak perlu ke kasir. */
  P.htmlCara = function () {
    if (!this.bisaOnline()) return '';
    var on = this.online(), kartu = function (v, ikon, judul, ket, aktif) { return '<button class="cara' + (aktif ? ' on' : '') + '" data-aksi="cara" data-v="' + v + '" role="radio" aria-checked="' + aktif + '">' + ik(ikon, 20) + '<span><b>' + judul + '</b><small>' + ket + '</small></span></button>'; };
    return '<div class="cara-bayar"><span class="label">Cara bayar</span>' + (this.bisaKasir() ? '<div class="cara-grid" role="radiogroup" aria-label="Cara bayar">' + kartu('online', 'hp', 'Bayar sekarang', 'QRIS, e-wallet, atau transfer dari HP ini', on) + kartu('kasir', 'uang', 'Bayar di kasir', 'Tunai atau QRIS di kasir', !on) + '</div>' :
      '<div class="note">' + ik('hp', 18) + '<span>Bayar langsung dari HP ini lewat QRIS, e-wallet, atau transfer.</span></div>') + (on && this.paket.aturan.bayar_uji ? '<div class="note info">' + ik('info', 18) + '<span>Mode uji: pembayaran ini hanya percobaan, tidak memakai uang asli.</span></div>' : '') + '</div>';
  };
  /* Nama pemesan: wajib, supaya kasir dan dapur tidak tertukar saat satu meja memesan lebih dari sekali. */
  P.ketNama = function () { return this.online() ? 'Supaya pesanan kamu tidak tertukar saat diantar.' : 'Sebutkan nama ini saat bayar di kasir.'; };
  var SALAH_NAMA = 'Isi nama pemesan dulu, minimal 2 huruf.';
  P.htmlNama = function () {
    var salah = this.namaSalah;
    return '<div class="field nama-psn' + (salah ? ' salah' : '') + '"><label><span>Nama pemesan <b class="bahaya-teks" aria-hidden="true">*</b></span><input data-nama name="nama" maxlength="30" autocomplete="given-name" autocapitalize="words" enterkeyhint="done" required value="' + esc(this.nama) + '" placeholder="Contoh: Rina"></label>' +
      '<small class="' + (salah ? 'galat' : '') + '">' + (salah ? SALAH_NAMA : this.ketNama()) + '</small></div>';
  };
  P.galatNama = function (salah) {
    if (!!this.namaSalah === !!salah) return;
    this.namaSalah = salah; var ket = this.ketNama();
    $$('.nama-psn', this.root).forEach(function (f) { var k = $('small', f); f.classList.toggle('salah', salah); k.className = salah ? 'galat' : ''; k.textContent = salah ? SALAH_NAMA : ket; });
  };
  P.mintaNama = function () {
    this.galatNama(true);
    var i = $$('[data-nama]', this.root).filter(function (x) { return x.offsetWidth; }).pop();
    if (!i) { this.bukaKeranjang(); i = $('[data-nama]', this.mKeranjang.el); }
    i.scrollIntoView({ block: 'center', behavior: 'smooth' }); i.focus({ preventScroll: true });
  };
  /* Keranjang digambar ulang setiap ada perubahan: kursor di kolom nama dipertahankan. */
  P.renderCart = function (mantul) {
    if (this.lihat()) return;
    var ak = document.activeElement, ketik = ak && ak.matches && ak.matches('[data-nama]') && this.root.contains(ak) ? { sheet: !ak.closest('#cSum'), a: ak.selectionStart, b: ak.selectionEnd } : null;
    this.gambarCart(mantul);
    if (!ketik) return;
    var i = $$('[data-nama]', this.root).filter(function (x) { return !x.closest('#cSum') === ketik.sheet; })[0];
    if (i && i !== document.activeElement) { i.focus({ preventScroll: true }); try { i.setSelectionRange(ketik.a, ketik.b); } catch (e) { } }
  };
  P.gambarCart = function (mantul) {
    var r = this.ringkas(), sum = $('#cSum', this.root), bar = $('.c-cartbar', this.root), fab = $('.c-ai-fab', this.root);
    if (sum) {
      sum.innerHTML = '<div class="c-sum-isi"><h2>Ringkasan Pesanan</h2>' + (r.baris.length ? this.htmlNama() : '') + this.htmlJenis() + this.htmlKeranjang(r, true) + (r.baris.length ? this.htmlCara() : '') + '</div>' +
        '<div class="c-sum-kaki">' + this.htmlTotal(r.total) + '<button class="btn btn-primary btn-lg btn-blok" data-aksi="pesan"' + (!r.baris.length ? ' disabled' : '') + '>' + (this.online() ? 'Pesan & Bayar' : 'Pesan Sekarang') + '</button></div>';
    }
    if (bar) {
      bar.hidden = !r.jml || this.view !== 'menu';
      bar.innerHTML = '<span>' + r.jml + ' item · ' + rp(r.total.total) + '</span><span class="kanan">Lihat Keranjang ' + ik('panah', 18) + '</span>';
      if (mantul) { bar.classList.remove('mantul'); void bar.offsetWidth; bar.classList.add('mantul'); }
    }
    if (fab) fab.classList.toggle('tanpa-cart', !r.jml);
    if (this.mKeranjang && !this.mKeranjang.tertutup) this.isiSheetKeranjang();
  };
  P.bukaKeranjang = function () {
    var s = this;
    this.mKeranjang = Modal.buka({ wadah: this.root.firstChild, kelas: 'sheet', judul: 'Keranjang', isi: '<div id="kIsi"></div>', kaki: '<div id="kKaki" style="width:100%"></div>' });
    this.isiSheetKeranjang();
  };
  P.isiSheetKeranjang = function () {
    var r = this.ringkas(), m = this.mKeranjang;
    $('#kIsi', m.el).innerHTML = '<div class="col" style="gap:14px"><div class="row antara"><span class="pil-meja">' + ik('pin', 16) + esc(this.paket.meja.nama) + '</span></div>' + (r.baris.length ? this.htmlNama() : '') + this.htmlJenis() +
      '<p class="kecil muted" style="margin-top:-8px">Pesanan tetap diantar ke meja kamu.</p>' + this.htmlKeranjang(r, false) +
      (r.baris.length ? '<div class="card" style="box-shadow:none;border:1px solid var(--border)">' + this.htmlTotal(r.total) + '</div>' + this.htmlCara() + (this.online() ? '' : '<div class="note">' + ik('info', 18) + '<span>Setelah pesanan dikirim, silakan bayar di kasir. Pesanan diantar ke meja setelah lunas.</span></div>') : '') + '</div>';
    $('#kKaki', m.el).innerHTML = r.baris.length ? '<button class="btn btn-primary btn-lg btn-blok" data-aksi="pesan">' + (this.online() ? 'Pesan & Bayar' : 'Pesan Sekarang') + ' · ' + rp(r.total.total) + '</button>' : '';
  };

  /* ------------------------------------------------------------------ detail produk */
  P.detail = function (id, sumber) {
    var s = this, p = this.peta().produk[id]; if (!p) return;
    var peta = this.peta(), pilih = QR.harga.opsiBawaan(this.katalog, p), qty = 1, st = this.kartuSt[id];
    var g1 = peta.grup[(p.grup || [])[0]];
    if (st && st.opsi && g1) { pilih = pilih.filter(function (o) { return !g1.opsi.some(function (x) { return x.id === o; }); }); pilih.push(st.opsi); }
    var h = QR.harga.efektif(p, this.tgl()), habis = p.status !== 'aktif', lihat = this.lihat();
    var grupHtml = (p.grup || []).map(function (gid) {
      var g = peta.grup[gid]; if (!g) return '';
      if (lihat) return '<div class="grup-addon"><div class="gh"><b>' + esc(g.nama) + '</b></div><div class="kecil muted">' + g.opsi.map(function (o) { return esc(o.nama) + (o.harga ? ' <span class="tnum">+' + rp(o.harga) + '</span>' : ''); }).join(' · ') + '</div></div>';
      return '<div class="grup-addon" data-grup="' + g.id + '"><div class="gh"><b>' + esc(g.nama) + '</b><span class="badge ' + (g.wajib ? 'bd-warn' : 'bd-netral') + '">' + (g.wajib ? 'Wajib' : 'Opsional') + '</span>' +
        (g.tipe === 'banyak' && g.maks ? '<span class="kecil muted">maks ' + g.maks + '</span>' : '') + '</div>' +
        (g.tipe === 'satu' ? '<div class="mc-opsi">' + g.opsi.map(function (o) { return '<button type="button" class="opsi-pil' + (pilih.indexOf(o.id) >= 0 ? ' on' : '') + '" data-opsi="' + o.id + '" data-g="' + g.id + '" aria-pressed="' + (pilih.indexOf(o.id) >= 0) + '">' + esc(o.nama) + (o.harga ? ' +' + rp(o.harga) : '') + '</button>'; }).join('') + '</div>'
          : g.opsi.map(function (o) { return '<label class="opsi-baris"><input type="checkbox" data-opsi="' + o.id + '" data-g="' + g.id + '"' + (pilih.indexOf(o.id) >= 0 ? ' checked' : '') + '><span>' + esc(o.nama) + '</span><span class="muted tnum">' + (o.harga ? '+' + rp(o.harga) : 'Gratis') + '</span></label>'; }).join('')) +
        '<span class="galat kecil bahaya-teks" hidden></span></div>';
    }).join('');
    var m = Modal.buka({
      wadah: this.root.firstChild, kelas: 'sheet', judul: false,
      isi: '<div class="col" style="gap:14px"><div class="foto dp-foto">' + fotoHtml(p, true) + (p.label && p.label.length ? '<div class="lbl">' + p.label.map(function (l) { return '<span class="l-' + esc(l.replace(/\s/g, '')) + '">' + esc(l) + '</span>'; }).join('') + '</div>' : '') +
        '<button class="x-tutup" data-tutup aria-label="Tutup" style="position:absolute;top:12px;right:12px;z-index:2">' + ik('x', 18) + '</button></div>' +
        '<div><h2 style="font-size:22px">' + esc(p.nama) + '</h2><div class="harga tebal" style="font-size:18px;margin-top:4px">' + (h < p.harga ? '<span class="coret">' + rp(p.harga) + '</span>' : '') + rp(h) + '</div>' +
        (p.desk ? '<p class="muted" style="margin-top:6px">' + esc(p.desk) + '</p>' : '') + '</div>' + grupHtml +
        (lihat ? (habis ? '<div class="note warn">' + ik('info', 18) + '<span>Sedang habis.</span></div>' : '') : '<div class="field"><label for="dpCat">Catatan khusus</label><textarea id="dpCat" maxlength="120" placeholder="Contoh: tanpa es, gula dipisah"></textarea><small class="tnum" id="dpHit">0/120</small></div>') + '</div>',
      kaki: lihat ? '<button class="btn btn-secondary btn-lg btn-blok" data-tutup>Kembali ke menu</button>' : habis ? '<button class="btn btn-secondary btn-lg btn-blok" disabled>Habis</button>' : '<div class="dp-kaki"><div class="stepper"><button data-q="-1" aria-label="Kurangi">' + ik('minus', 18) + '</button><span id="dpQ">1</span><button data-q="1" aria-label="Tambah">' + ik('plus', 18) + '</button></div>' +
        '<button class="btn btn-primary btn-lg" id="dpTambah">Tambah ke Keranjang</button></div>'
    });
    if (lihat) return;
    var hitung = function () {
      var b; try { b = QR.harga.baris(s.katalog, { id_produk: id, qty: qty, opsi: pilih }, s.tgl()); } catch (e) { b = null; }
      var harga = b ? b.subtotal : (h + pilih.reduce(function (n, o) { return n + ((peta.opsi[o] || {}).o || {}).harga || 0; }, 0)) * qty;
      var btn = $('#dpTambah', m.el); if (btn) btn.textContent = 'Tambah ke Keranjang · ' + rp(harga);
      $('#dpQ', m.el) && ($('#dpQ', m.el).textContent = qty);
    };
    m.el.addEventListener('click', function (e) {
      var o = e.target.closest('button[data-opsi]');
      if (o) {
        var g = peta.grup[o.getAttribute('data-g')], oid = o.getAttribute('data-opsi');
        pilih = pilih.filter(function (x) { return !g.opsi.some(function (y) { return y.id === x; }); }); pilih.push(oid);
        $$('button[data-g="' + g.id + '"]', m.el).forEach(function (b) { var on = b.getAttribute('data-opsi') === oid; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
        var gw = $('[data-grup="' + g.id + '"]', m.el); gw.classList.remove('salah'); $('.galat', gw).hidden = true; hitung();
      }
      var q = e.target.closest('[data-q]'); if (q) { qty = Math.max(1, Math.min(20, qty + +q.getAttribute('data-q'))); hitung(); }
      if (e.target.closest('#dpTambah')) {
        try { QR.harga.addon(s.katalog, p, pilih); }
        catch (er) {
          var gw2 = er.fields && er.fields.grup && $('[data-grup="' + er.fields.grup + '"]', m.el);
          if (gw2) { gw2.classList.add('salah'); var gl = $('.galat', gw2); gl.textContent = er.message; gl.hidden = false; gw2.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
          else toast(er.message, 'galat');
          return;
        }
        s.tambah(id, pilih, qty, $('#dpCat', m.el).value, sumber); m.tutup();
      }
    });
    m.el.addEventListener('change', function (e) {
      var c = e.target.closest('input[data-opsi]'); if (!c) return;
      var g = peta.grup[c.getAttribute('data-g')], oid = c.getAttribute('data-opsi');
      if (c.checked) {
        var n = pilih.filter(function (x) { return g.opsi.some(function (y) { return y.id === x; }); }).length;
        if (g.maks && n >= g.maks) { c.checked = false; toast(g.nama + ' maksimal ' + g.maks + ' pilihan.', 'warn'); return; }
        pilih.push(oid);
      } else pilih = pilih.filter(function (x) { return x !== oid; });
      hitung();
    });
    $('#dpCat', m.el).addEventListener('input', function () { $('#dpHit', m.el).textContent = this.value.length + '/120'; });
    hitung();
  };

  /* ------------------------------------------------------------------ kirim pesanan */
  P.pesan = function (btn) {
    var s = this, r = this.ringkas();
    if (!r.baris.length || this.lihat()) return;
    if (this.o.pratinjau) { toast('Mode pratinjau: pesanan tidak dikirim.', 'info'); return; }
    if (!this.paket.buka) { toast('Kami sedang tutup. Pemesanan belum bisa dikirim.', 'warn'); return; }
    if (r.masalah) { toast('Ada item yang habis atau belum lengkap. Periksa keranjang.', 'warn'); if (!this.mKeranjang || this.mKeranjang.tertutup) this.bukaKeranjang(); return; }
    var nama = this.nama.replace(/\s+/g, ' ').trim(), online = this.online();
    if (nama.length < 2) return this.mintaNama();
    this.kunciKirim = this.kunciKirim || uid('k-');                     // sama untuk kiriman ulang → tidak ada pesanan ganda (UJI-26)
    var items = this.cart.map(function (c) { return { id_produk: c.id_produk, qty: c.qty, opsi: c.opsi, catatan: c.catatan, sumber: c.sumber }; });
    sibuk(btn, T('order.create', { m: this.m, kunci: this.kunciKirim, jenis: this.jenis, nama: nama, items: items }), 'Mengirim…').then(function (d) {
      s.cara = '';
      s.kunciKirim = null; s.nama = nama; lokal.simpan('qrder_nama', nama);
      var o = d.pesanan; s.statusPsn[o.id] = o;
      s.psn.push({ id: o.id, tgl: hariStr() }); lokal.simpan('qrder_psn_' + s.m, s.psn);
      lokal.simpan('qrder_ulang_' + o.id, s.cart);
      s.cart = []; s.simpanCart(); s.renderCart();
      if (s.mKeranjang) s.mKeranjang.tutup();
      s.render(); s.mulaiPantau();
      if (online) s.bayar(o.id); else s.konfirmasi(o);
    }).catch(function (er) {
      if (er.code === 'PRODUK_HABIS' || er.code === 'PRODUK_TIDAK_ADA') {
        s.kunciKirim = null; toast(er.message, 'galat', 5000);
        lokal.hapus('qrder_menu_' + s.m); s.mulai();
      } else if (er.code === 'JARINGAN') toast('Gagal mengirim karena koneksi. Tekan Pesan lagi — pesanan tidak akan dobel.', 'galat', 6000);
      else { s.kunciKirim = null; toast(er.message, 'galat', 6000); }
    });
  };
  /* ------------------------------------------------------------------ bayar online
   * Halaman ini tidak pernah memutuskan "lunas" sendiri: ia hanya meminta server bertanya ke gateway (pay.check) dan menampilkan jawabannya. */
  P.bayar = function (id, btn) {
    var s = this, o = this.statusPsn[id];
    if (!btn) this.layarBayar(id, 'buka');
    var janji = T('pay.start', { m: this.m, id: id });
    (btn ? sibuk(btn, janji, 'Membuka…') : janji).then(function (d) {
      if (d.pesanan) s.statusPsn[id] = d.pesanan;
      if (d.lunas) { s.layarBayar(id, 'lunas'); return s.segarkanPesanan(); }
      lokal.simpan('qrder_bayar_' + s.m, { id: id, t: Date.now() });
      s.layarBayar(id, 'buka'); location.assign(d.url);
    }).catch(function (er) {
      if (s.byr && s.byr.modal && !btn) s.byr.modal.tutup();
      if (er.code === 'KEDALUWARSA' || er.code === 'CONFLICT' || er.code === 'VALIDATION') s.segarkanPesanan();
      toast(er.code === 'JARINGAN' ? 'Koneksi terputus. Pesanan kamu sudah tersimpan, tekan Bayar sekarang untuk mencoba lagi.' : er.message, 'galat', 7000);
      if (!btn && o) s.konfirmasi(o);
    });
  };
  /* Baru pulang dari gateway (?bayar=<id>) atau menutup halaman bayar tanpa menyelesaikannya. */
  P.pulangBayar = function () {
    if (this.byr || this.o.pratinjau) return;
    var ingat = lokal.ambil('qrder_bayar_' + this.m, null), id = this.o.bayar || (ingat && Date.now() - ingat.t < 3600000 ? ingat.id : '');
    this.o.bayar = ''; if (!id) return;
    if (!this.psn.some(function (x) { return x.id === id; })) { this.psn.push({ id: id, tgl: hariStr() }); lokal.simpan('qrder_psn_' + this.m, this.psn); }     // pulang ke browser lain
    this.pantauBayar(id);
  };
  P.pantauBayar = function (id) {
    var s = this, mulai = Date.now();
    this.layarBayar(id, 'periksa');
    var tanya = function () {
      var b = s.byr; if (!b || b.id !== id) return;
      if (document.visibilityState !== 'visible') { b.timer = setTimeout(tanya, 2000); return; }
      T('pay.check', { m: s.m, id: id }, { diam: true }).then(function (d) {
        if (s.byr !== b || b.st === 'buka') return;
        var lama = Date.now() - mulai, st = d.pesanan.status; s.statusPsn[id] = d.pesanan; if (s.view !== 'menu') s.renderView();
        var jadi = d.bayar === 'refund' ? 'refund' : ST_AKHIR[st] && st !== 'diantar' ? 'gugur' : st !== 'menunggu_bayar' ? 'lunas' : lama > 9000 || d.bayar !== 'menunggu' ? 'belum' : 'periksa';
        if (b.st !== jadi) s.layarBayar(id, jadi);
        if (jadi === 'periksa' || jadi === 'belum') { if (lama < 1800000) s.byr.timer = setTimeout(tanya, lama < 120000 ? 4000 : 15000); }
        else { lokal.hapus('qrder_bayar_' + s.m); s.segarkanPesanan(); }
      }).catch(function (er) {
        if (s.byr !== b) return;
        if (er.code === 'NOT_FOUND' || er.code === 'QR_TIDAK_BERLAKU') { lokal.hapus('qrder_bayar_' + s.m); return b.modal.tutup(); }
        b.timer = setTimeout(tanya, 6000);
      });
    };
    tanya();
  };
  P.layarBayar = function (id, st) {
    var s = this, o = this.statusPsn[id] || {}, b = this.byr;
    if (!b || b.id !== id || b.modal.tertutup) {
      if (b) { clearTimeout(b.timer); if (!b.modal.tertutup) b.modal.tutup(); }
      Modal.tutupSemua();
      b = this.byr = { id: id };
      b.modal = Modal.buka({ wadah: this.root.firstChild, kelas: 'sheet', judul: false, tutupLuar: false, isi: '<div data-byr></div>', kaki: '<div data-byr-kaki class="byr-kaki"></div>', saatTutup: function () { clearTimeout(b.timer); if (s.byr === b) s.byr = null; } });
      b.modal.el.addEventListener('click', function (e) {
        var t = e.target.closest('[data-byr-aksi]'); if (!t) return; var a = t.getAttribute('data-byr-aksi');
        if (a === 'bayar') return s.bayar(id, t);
        lokal.hapus('qrder_bayar_' + s.m); b.modal.tutup();
        if (a === 'kasir' && s.statusPsn[id]) return s.konfirmasi(s.statusPsn[id], true);
        if (a === 'ulang') return s.pesanUlang(id);
        s.view = a === 'menu' ? 'menu' : 'pesanan'; s.renderView(); s.renderCart();
      });
    }
    b.st = st; if (st === 'buka') clearTimeout(b.timer);
    var putar = '<span class="byr-putar" aria-hidden="true"></span>', tiket = o.no ? '<div class="tiket-no" style="width:100%"><div class="kecil muted">Nomor pesanan</div><div class="no-besar">#' + esc(o.no) + '</div>' + (o.nama ? '<div class="nama-besar">' + esc(o.nama) + '</div>' : '') + '<div class="tebal tnum" style="font-size:20px">' + rp(o.total) + '</div></div>' : '';
    var tombol = function (a, teks, k) { return '<button class="btn btn-' + (k || 'primary') + '" data-byr-aksi="' + a + '">' + teks + '</button>'; }, kasir = this.bisaKasir();
    var x = {
      buka: [putar, 'Membuka halaman bayar…', 'Pesanan kamu sudah tersimpan. Setelah membayar, kamu kembali ke sini.', ''],
      periksa: [putar, 'Memeriksa pembayaran…', 'Tunggu sebentar, biasanya hanya beberapa detik.', ''],
      belum: [ilus('struk'), 'Pembayaran belum kami terima', 'Kalau sudah membayar, tunggu di sini: halaman ini berubah sendiri begitu pembayaran masuk.' + (o.tenggat ? ' Kalau belum, bayar sebelum ' + jam(o.tenggat) + '.' : ''), (kasir ? tombol('kasir', 'Bayar di kasir', 'secondary') : tombol('lihat', 'Nanti dulu', 'secondary')) + (this.bisaOnline() ? tombol('bayar', 'Bayar sekarang') : '')],
      lunas: ['<span style="color:var(--success)">' + ik('cekBulat', 56) + '</span>', 'Pembayaran diterima!', 'Pesanan kamu langsung masuk dapur dan akan diantar ke meja. Tidak perlu ke kasir.', tombol('menu', 'Pesan Lagi', 'secondary') + tombol('lihat', 'Lihat Status')],
      refund: [ilus('struk'), 'Pembayaran masuk, tapi pesanan tidak bisa diproses', 'Tunjukkan layar ini ke kasir. Uang kamu tercatat dan akan dikembalikan.', tombol('lihat', 'Lihat Pesanan')],
      gugur: [ilus('struk'), o.status === 'batal' ? 'Pesanan dibatalkan' : 'Batas waktu bayar sudah lewat', 'Belum ada pembayaran yang kami terima. Kalau uang kamu sudah terpotong, tunjukkan layar ini ke kasir.', tombol('lihat', 'Tutup', 'secondary') + tombol('ulang', 'Pesan Ulang')]
    }[st];
    $('[data-byr]', b.modal.el).innerHTML = '<div class="col byr" role="status" aria-live="polite">' + x[0] + '<h1>' + x[1] + '</h1>' + (st === 'buka' ? '' : tiket) + '<p class="muted">' + x[2] + '</p></div>';
    $('[data-byr-kaki]', b.modal.el).innerHTML = x[3];
  };
  P.konfirmasi = function (o, sudah) {
    var s = this, online = this.bisaOnline(), kasir = this.bisaKasir();
    var m = Modal.buka({ wadah: this.root.firstChild, kelas: 'sheet', judul: false, tutupLuar: false,
      isi: '<div class="col" style="align-items:center;text-align:center;gap:14px;padding-top:10px"><span style="color:var(--success)">' + ik('cekBulat', 56) + '</span><h1 style="font-size:26px;line-height:32px">' + (sudah ? 'Pesanan kamu tersimpan' : 'Pesanan terkirim!') + '</h1>' +
        '<div class="tiket-no" style="width:100%"><div class="kecil muted">Nomor pesanan</div><div class="no-besar">#' + esc(o.no) + '</div>' + (o.nama ? '<div class="kecil muted">atas nama</div><div class="nama-besar">' + esc(o.nama) + '</div>' : '') + '<div class="tebal tnum" style="font-size:20px">' + rp(o.total) + '</div></div>' +
        '<h2>' + (kasir ? 'Silakan bayar di kasir' : 'Selesaikan pembayaran') + '</h2><span class="badge bd-menunggu_bayar">Menunggu bayar</span>' +
        '<p class="muted kecil">Bayar sebelum ' + jam(o.tenggat) + ' agar pesanan tidak dibatalkan otomatis.</p>' +
        '<p class="kecil">' + o.items.reduce(function (n, i) { return n + i.qty; }, 0) + ' item · ' + (o.jenis === 'take_away' ? 'Bawa pulang' : 'Makan di sini') + '</p></div>',
      kaki: online ? '<div class="byr-kaki">' + (kasir ? '<button class="btn btn-secondary" data-bayar>Bayar online saja</button><button class="btn btn-primary" data-lihat>Lihat Status</button>' : '<button class="btn btn-secondary" data-lihat>Lihat Status</button><button class="btn btn-primary" data-bayar>Bayar sekarang</button>') + '</div>'
        : '<button class="btn btn-secondary" data-tutup>Pesan Lagi</button><button class="btn btn-primary" data-lihat>Lihat Status Pesanan</button>' });
    if (online) $('[data-bayar]', m.el).onclick = function () { s.bayar(o.id, this); };
    $('[data-lihat]', m.el).onclick = function () { m.tutup(); s.view = 'pesanan'; s.renderView(); s.renderCart(); };
  };

  /* ------------------------------------------------------------------ Pesanan Saya & Riwayat (perangkat ini, hari ini) */
  P.renderPesanan = function (isi) {
    var s = this, riwayat = this.view === 'riwayat';
    var daftar = this.psn.slice().reverse().map(function (x) { return s.statusPsn[x.id]; }).filter(Boolean)
      .filter(function (o) { return riwayat ? ST_AKHIR[o.status] : !ST_AKHIR[o.status] || o.status === 'diantar' || o.status === 'kedaluwarsa' || o.status === 'batal'; });
    if (riwayat) daftar = daftar.filter(function (o) { return ST_AKHIR[o.status]; });
    else daftar = daftar.filter(function (o) { return !ST_AKHIR[o.status] || (Date.now() - (o.t_selesai || o.t_masuk)) < 3600000; });
    var belum = this.psn.length && !Object.keys(this.statusPsn).length;
    isi.innerHTML = '<h1 class="c-judul" style="margin-top:8px">' + (riwayat ? 'Riwayat' : 'Pesanan Saya') + '</h1><p class="muted kecil" style="margin-top:-8px">' + (riwayat ? 'Pesanan selesai hari ini dari perangkat ini.' : 'Status diperbarui otomatis.') + '</p>' +
      (belum ? '<div class="card"><div class="sk" style="height:20px;width:40%"></div><div class="sk" style="height:80px;margin-top:12px"></div></div>' :
        !daftar.length ? '<div class="kosong">' + ilus('struk') + '<b>' + (riwayat ? 'Belum ada riwayat hari ini' : 'Belum ada pesanan hari ini') + '</b><button class="btn btn-primary" data-view="menu">Lihat Menu</button></div>' :
          daftar.map(function (o) { return s.kartuPesanan(o); }).join(''));
  };
  P.kartuPesanan = function (o) {
    var i = ST_URUT.indexOf(o.status), akhirBuruk = o.status === 'batal' || o.status === 'kedaluwarsa';
    var lini = akhirBuruk ? '' : '<div class="lini">' + ST_URUT.map(function (st, j) { return '<div class="' + (j < i || o.status === 'diantar' ? 'lewat' : j === i ? 'kini' : '') + '">' + QR_LABEL[st] + '</div>'; }).join('') + '</div>';
    return '<div class="card col" style="gap:10px"><div class="row antara"><div><b style="font-size:20px">#' + esc(o.no) + '</b> <span class="muted kecil">' + jam(o.t_masuk) + (o.nama ? ' · ' + esc(o.nama) : '') + '</span></div><span class="badge bd-' + o.status + '">' + QR_LABEL[o.status] + '</span></div>' +
      (o.status === 'siap' ? '<div class="banner ok">' + ik('bel', 18) + 'Pesanan kamu siap dan sedang diantar ke meja.</div>' : '') +
      (o.status === 'menunggu_bayar' ? '<div class="banner warn">' + ik(this.bisaOnline() ? 'hp' : 'uang', 18) + '<span class="grow">' + (!this.bisaOnline() ? 'Silakan bayar di kasir sebelum ' : this.bisaKasir() ? 'Bayar dari HP ini atau di kasir sebelum ' : 'Selesaikan pembayaran sebelum ') + jam(o.tenggat) + '.</span></div>' : '') +
      (o.status === 'kedaluwarsa' ? '<p class="bahaya-teks kecil">Pesanan dibatalkan karena belum dibayar dalam ' + Math.round((o.tenggat - o.t_masuk) / 60000 || 30) + ' menit.</p>' : '') +
      (o.status === 'batal' ? '<p class="bahaya-teks kecil">Pesanan dibatalkan' + (o.alasan_batal ? ': ' + esc(o.alasan_batal) : '') + '.</p>' : '') +
      lini + '<div class="kecil muted">' + o.items.map(function (x) { return x.qty + '× ' + esc(x.nama); }).join(', ') + '</div>' +
      '<div class="row antara"><b class="tnum">' + rp(o.total) + '</b>' + (o.status === 'menunggu_bayar' && this.bisaOnline() ? '<button class="btn btn-primary btn-sm" data-aksi="bayar" data-id="' + o.id + '">Bayar sekarang</button>' : '') + (o.status === 'kedaluwarsa' || o.status === 'batal' ? '<button class="btn btn-primary btn-sm" data-aksi="ulang-pesan" data-id="' + o.id + '">Pesan Ulang</button>' : '') + '</div></div>';
  };
  var QR_LABEL = { menunggu_bayar: 'Menunggu bayar', lunas: 'Lunas', diproses: 'Diproses', siap: 'Siap', diantar: 'Diantar', batal: 'Batal', kedaluwarsa: 'Kedaluwarsa' };
  P.segarkanPesanan = function () {
    var s = this; if (!this.psn.length || this.o.pratinjau) return Promise.resolve();
    return T('order.status', { m: this.m, ids: this.psn.map(function (x) { return x.id; }) }, { diam: true }).then(function (d) {
      var lama = s.statusPsn; s.statusPsn = {};
      d.pesanan.forEach(function (o) {
        s.statusPsn[o.id] = o;
        if (lama[o.id] && lama[o.id].status !== o.status && o.status === 'siap') toast('Pesanan #' + o.no + ' siap dan sedang diantar ke meja!', 'ok', 5000);
      });
      if (s.view !== 'menu') s.renderView();
      var by = s.byr, bo = by && s.statusPsn[by.id]; if (bo && (by.st === 'periksa' || by.st === 'belum') && bo.status !== 'menunggu_bayar' && !(ST_AKHIR[bo.status] && bo.status !== 'diantar')) { clearTimeout(by.timer); lokal.hapus('qrder_bayar_' + s.m); s.layarBayar(by.id, 'lunas'); }      // kabar realtime lebih dulu dari pengecekan
      var bdg = s.psn.filter(function (x) { var st = s.statusPsn[x.id]; return st && !ST_AKHIR[st.status]; }).length;
      $$('[data-view="pesanan"]', s.root).forEach(function (b) { var x = $('.bdg', b); if (bdg) { if (!x) { x = document.createElement('b'); x.className = 'bdg'; b.appendChild(x); } x.textContent = bdg; } else if (x) x.remove(); });
      if (!bdg) s.hentiPantau(); else s.mulaiPantau();
    }).catch(function () { });
  };
  P.mulaiPantau = function () {
    var s = this; if (this.pantau || this.o.pratinjau) return;
    var n = 0, tampil = function () { return document.visibilityState === 'visible'; };
    this._lihat = function () { if (tampil()) s.segarkanPesanan(); };
    Kabar.sambung(this._lihat); document.addEventListener('visibilitychange', this._lihat);      // realtime: status berubah → langsung tampil
    this.pantau = setInterval(function () { if (tampil() && (!Kabar.tersambung || ++n % 6 === 0)) s.segarkanPesanan(); }, 10000);
  };
  P.hentiPantau = function () { if (!this.pantau) return; clearInterval(this.pantau); this.pantau = null; Kabar.putus(); document.removeEventListener('visibilitychange', this._lihat); };
  P.pesanUlang = function (id) {
    var o = this.statusPsn[id], s = this, simpan = lokal.ambil('qrder_ulang_' + id, null);
    var items = simpan || (o ? o.items.map(function (x) { return { id_produk: x.id_produk, qty: x.qty, opsi: (x.addon || []).map(function (a) { return a.id; }).filter(Boolean), catatan: x.catatan, sumber: x.sumber }; }) : []);
    items.forEach(function (c) { s.tambah(c.id_produk, c.opsi, c.qty, c.catatan, c.sumber); });
    this.view = 'menu'; this.renderView(); this.renderCart(); this.bukaKeranjangBila();
  };
  P.bukaKeranjangBila = function () { if (this.root.firstChild && this.root.offsetWidth < 1200) this.bukaKeranjang(); };

  /* ------------------------------------------------------------------ filter */
  P.bukaFilter = function () {
    var s = this, f = this.filter;
    var m = Modal.buka({ wadah: this.root.firstChild, kelas: 'sheet', judul: 'Filter menu',
      isi: '<div class="col" style="gap:16px"><div class="field"><span class="label">Label</span><div class="row wrap">' + QR.LABEL_PRODUK.map(function (l) { return '<button class="chip kecil' + (f.label.indexOf(l) >= 0 ? ' on' : '') + '" data-l="' + l + '">' + l + '</button>'; }).join('') + '</div></div>' +
        '<div class="grid2"><div class="field"><label>Harga minimal</label><input type="number" inputmode="numeric" name="min" value="' + esc(f.min) + '" placeholder="0"></div><div class="field"><label>Harga maksimal</label><input type="number" inputmode="numeric" name="maks" value="' + esc(f.maks) + '" placeholder="100000"></div></div>' +
        '<label class="saklar"><input type="checkbox" name="tersedia"' + (f.tersedia ? ' checked' : '') + '><i></i>Tampilkan yang tersedia saja</label>' +
        '<div class="field"><span class="label">Urutkan</span><div class="seg">' + [['populer', 'Terlaris'], ['murah', 'Termurah'], ['mahal', 'Termahal']].map(function (u) { return '<button data-u="' + u[0] + '" class="' + (s.urut === u[0] ? 'on' : '') + '">' + u[1] + '</button>'; }).join('') + '</div></div></div>',
      kaki: '<button class="btn btn-ghost" data-reset>Atur ulang</button><button class="btn btn-primary" data-ok>Terapkan</button>' });
    var urut = this.urut, lab = f.label.slice();
    m.el.addEventListener('click', function (e) {
      var l = e.target.closest('[data-l]'); if (l) { var v = l.getAttribute('data-l'), i = lab.indexOf(v); if (i >= 0) lab.splice(i, 1); else lab.push(v); l.classList.toggle('on'); }
      var u = e.target.closest('[data-u]'); if (u) { urut = u.getAttribute('data-u'); $$('[data-u]', m.el).forEach(function (b) { b.classList.toggle('on', b === u); }); }
      if (e.target.closest('[data-reset]')) { s.filter = { label: [], min: '', maks: '', tersedia: false }; s.urut = 'populer'; m.tutup(); s.renderView(); }
      if (e.target.closest('[data-ok]')) { s.filter = { label: lab, min: $('[name=min]', m.el).value, maks: $('[name=maks]', m.el).value, tersedia: $('[name=tersedia]', m.el).checked }; s.urut = urut; m.tutup(); s.renderView(); }
    });
  };

  /* ------------------------------------------------------------------ Asisten AI */
  P.bukaAI = function () {
    var s = this, ai = this.paket.ai || {}, lebar = this.root.offsetWidth >= 1000;
    var m = Modal.buka({ wadah: this.root.firstChild, kelas: lebar ? 'drawer' : 'sheet', judul: false,
      isi: '<div class="ai-head"><span class="ai-ava">' + (ai.avatar ? '<img src="' + esc(ai.avatar) + '" alt="">' : '☕') + '</span><div class="grow"><b>' + esc(ai.nama || 'Asisten') + '</b><div class="kecil muted">Bantu pilihkan menu sesuai mood kamu</div></div><button class="x-tutup" data-tutup aria-label="Tutup">' + ik('x', 18) + '</button></div>' +
        '<div class="ai-isi" id="aiIsi" style="margin-top:14px"><div class="gelembung">' + esc(ai.sapaan || 'Hai! Lagi pengen yang kayak gimana hari ini?') + '</div>' +
        '<div class="chips" style="flex-wrap:wrap">' + (ai.contoh || []).map(function (c) { return '<button class="chip kecil" data-contoh>' + esc(c) + '</button>'; }).join('') + '</div></div>',
      kaki: '<form class="ai-input" style="width:100%"><input name="t" maxlength="200" placeholder="Ceritakan keinginanmu…" autocomplete="off" aria-label="Pertanyaan untuk asisten"><span class="kecil muted tnum" id="aiHit">0/200</span><button class="btn btn-ikon" aria-label="Kirim">' + ik('kirim', 18) + '</button></form>' });
    var form = $('form', m.el), inp = $('input', form);
    inp.addEventListener('input', function () { $('#aiHit', m.el).textContent = inp.value.length + '/200'; });
    form.addEventListener('submit', function (e) { e.preventDefault(); s.tanyaAI(m, inp.value.trim()); inp.value = ''; $('#aiHit', m.el).textContent = '0/200'; });
    m.el.addEventListener('click', function (e) {
      var c = e.target.closest('[data-contoh]'); if (c) s.tanyaAI(m, c.textContent);
      var b = e.target.closest('[data-ai-tambah]'); if (b) { var id = b.getAttribute('data-ai-tambah'), p = s.peta().produk[id]; if (p && QR.harga.punyaWajibTanpaBawaan(s.katalog, p)) { m.tutup(); s.detail(id, 'ai'); } else s.tambahCepat(id, 'ai'); }
      var d = e.target.closest('[data-ai-detail]'); if (d) { m.tutup(); s.detail(d.getAttribute('data-ai-detail'), 'ai'); }
    });
  };
  P.tanyaAI = function (m, teks) {
    var s = this, isi = $('#aiIsi', m.el);
    if (teks.length < 3) { toast('Ceritakan keinginanmu minimal 3 huruf ya.', 'warn'); return; }
    if (teks.length > 200) { toast('Maksimal 200 karakter ya.', 'warn'); return; }
    var blok = document.createElement('div'); blok.className = 'ai-isi';
    blok.innerHTML = '<div class="gelembung saya">' + esc(teks) + '</div><div class="gelembung"><span class="row">Sedang memilihkan <span class="titik3"><i></i><i></i><i></i></span></span></div>' +
      [1, 2, 3].map(function () { return '<div class="ai-kartu"><div class="sk" style="width:72px;height:72px"></div><div class="col"><div class="sk" style="height:14px;width:60%"></div><div class="sk" style="height:12px;width:90%"></div></div></div>'; }).join('');
    isi.appendChild(blok); blok.scrollIntoView({ behavior: 'smooth', block: 'start' });
    var selesai = false;
    var tampil = function (h) {
      if (selesai) return; selesai = true;
      var kartu = (h.kartu || []).map(function (k) {
        var p = s.peta().produk[k.produk.id] || k.produk;
        return '<div class="ai-kartu"><div class="foto">' + fotoHtml(p) + '</div><div class="col" style="gap:4px;min-width:0"><div class="row antara"><b class="trunc">' + esc(p.nama) + '</b><span class="tnum tebal kecil">' + rp(QR.harga.efektif(p, s.tgl())) + '</span></div>' +
          '<div class="alasan">' + ik('sparkles', 14) + '<span>' + esc(k.alasan) + '</span></div><div class="row"><button class="btn btn-primary btn-sm" data-ai-tambah="' + p.id + '"' + (p.status !== 'aktif' ? ' disabled' : '') + '>+ Keranjang</button><button class="btn btn-ghost btn-sm" data-ai-detail="' + p.id + '">Detail</button></div></div></div>';
      }).join('');
      blok.innerHTML = '<div class="gelembung saya">' + esc(teks) + '</div>' +
        (h.dibatasi ? '<div class="gelembung warn">Coba lagi beberapa menit lagi ya.</div>' : '') +
        '<div class="gelembung' + (h.di_luar_topik ? ' info' : '') + '">' + esc(h.di_luar_topik ? 'Aku cuma bisa bantu soal menu ya. Untuk hal lain, silakan tanya kasir.' : h.pesan_pembuka) +
        (h.budget ? ' <span class="badge bd-oranye" style="background:var(--accent-soft);color:var(--label-ink)">Budget ≤ ' + rp(h.budget) + '</span>' : '') + '</div>' + kartu +
        (s.o.pratinjau && h.sumber ? '<span class="kecil muted">Sumber: ' + (h.sumber === 'cadangan' ? 'Cadangan' : h.sumber === 'cache' ? 'Cache' : 'AI') + '</span>' : '');
    };
    var cadangan = function () {
      var ai = s.paket.ai || {}, c = QR.aiCadangan.jalankan(s.katalog, teks, { prioritas: ai.prioritas, dikecualikan: ai.dikecualikan, tgl: s.tgl() });
      var peta = s.peta().produk;
      tampil({ pesan_pembuka: c.pesan_pembuka, di_luar_topik: c.di_luar_topik, budget: c.budget_terdeteksi, sumber: 'cadangan', kartu: c.rekomendasi.map(function (r) { return { produk: peta[r.id_produk], alasan: r.alasan }; }).filter(function (k) { return k.produk; }) });
    };
    if (this.o.pratinjau && !this.o.ujiAI) return setTimeout(cadangan, 500);
    var batas = setTimeout(cadangan, 14000);                                   // UJI-30: > 14 detik → cadangan di perangkat (server sendiri menyerah di 12 detik)
    var panggil = this.o.ujiAI ? this.o.ujiAI(teks) : T('ai.recommend', { m: this.m, teks: teks }, { diam: true, batasMs: 18000 });
    panggil.then(function (h) { clearTimeout(batas); tampil(h); }).catch(function (er) {
      clearTimeout(batas);
      if (er.code === 'VALIDATION') { selesai = true; blok.innerHTML = '<div class="gelembung warn">' + esc(er.message) + '</div>'; return; }
      cadangan();                                                               // UJI-35: gagal seketika → cadangan tanpa pesan error
    });
  };

  /* ------------------------------------------------------------------ peristiwa */
  P.klik = function (e) {
    var s = this, v = e.target.closest('[data-view]');
    if (v && !e.target.closest('.lapis')) { this.view = v.getAttribute('data-view'); this.renderView(); this.renderCart(); var mn = $('#cMain', this.root); if (mn) mn.scrollTop = 0; if (this.view !== 'menu') this.segarkanPesanan(); return; }
    var a = e.target.closest('[data-aksi]'); if (!a) return;
    var aksi = a.getAttribute('data-aksi'), id = a.getAttribute('data-id');
    if (aksi === 'kat') {
      var area = $('#tplArea', this.root);
      if (area && area.getAttribute('data-mode') === 'bab') {
        var sec = id ? $('#bab-' + id, this.root) : $('#tplArea', this.root); if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
        $$('[data-aksi="kat"]', this.root).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-id') === id); });
      } else { this.kat = id || ''; this.renderTpl(); }
    }
    else if (aksi === 'detail') this.detail(id);
    else if (aksi === 'tambah') this.tambahCepat(id, 'menu', a.hasAttribute('data-detail'));
    else if (aksi === 'opsi') { var st = this.kartuSt[id] || (this.kartuSt[id] = { qty: 1 }); st.opsi = a.getAttribute('data-opsi'); this.renderTpl(); }
    else if (aksi === 'qty') { var st2 = this.kartuSt[id] || (this.kartuSt[id] = { qty: 1 }); st2.qty = Math.max(1, Math.min(20, (st2.qty || 1) + +a.getAttribute('data-d'))); this.renderTpl(); }
    else if (aksi === 'sort') { this.urut = a.getAttribute('data-v'); this.renderTpl(); }
    else if (aksi === 'filter') this.bukaFilter();
    else if (aksi === 'keranjang') this.bukaKeranjang();
    else if (aksi === 'ai') this.bukaAI();
    else if (aksi === 'jenis') { this.jenis = a.getAttribute('data-v'); lokal.simpan('qrder_jenis_' + this.m, this.jenis); this.renderCart(); }
    else if (aksi === 'cara') { this.cara = a.getAttribute('data-v'); this.renderCart(); }
    else if (aksi === 'bayar') this.bayar(id, a);
    else if (aksi === 'cq') {
      var c = this.cart[+a.getAttribute('data-i')]; if (!c) return;
      c.qty += +a.getAttribute('data-d'); if (c.qty <= 0) this.cart.splice(+a.getAttribute('data-i'), 1); else c.qty = Math.min(20, c.qty);
      this.simpanCart(); this.renderCart();
    }
    else if (aksi === 'ccat') {
      var ci = this.cart[+a.getAttribute('data-i')]; if (!ci) return;
      var m = Modal.buka({ wadah: this.root.firstChild, judul: 'Catatan item', lebar: 'sempit', isi: '<div class="field"><textarea maxlength="120" placeholder="Contoh: tanpa es, gula dipisah">' + esc(ci.catatan) + '</textarea></div>', kaki: '<button class="btn btn-primary" data-ok>Simpan</button>' });
      $('[data-ok]', m.el).onclick = function () { ci.catatan = $('textarea', m.el).value.slice(0, 120); ci.k = ci.id_produk + '|' + ci.opsi.join(',') + '|' + ci.catatan; s.simpanCart(); s.renderCart(); m.tutup(); };
    }
    else if (aksi === 'pesan') this.pesan(a);
    else if (aksi === 'tutup-lihat-menu') { Modal.tutupSemua(); this.view = 'menu'; this.renderView(); }
    else if (aksi === 'ulang-pesan') this.pesanUlang(id);
    else if (aksi === 'ulang') this.mulai();
  };

  W.QRPelanggan = {
    pasang: function (root, o) { var p = new Pelanggan(root, o); if (!o.pratinjau) { p.mulai(); } return p; }
  };
})(window);
