/* QRder — utilitas frontend: DOM, format Rupiah/tanggal, toast, modal/sheet/drawer, kompres foto, bunyi, wake lock, pemuat skrip. */
(function (W) {
  'use strict';
  var D = document;
  W.$ = function (s, r) { return (r || D).querySelector(s); };
  W.$$ = function (s, r) { return Array.prototype.slice.call((r || D).querySelectorAll(s)); };
  /* Escape semua teks pengguna sebelum masuk innerHTML (anti-XSS, PRD §5.12). */
  W.esc = function (s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  W.rp = function (n) { n = Math.round(Number(n) || 0); return (n < 0 ? '-' : '') + 'Rp' + Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  W.angka = function (n) { return Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  W.rpPendek = function (n) { n = Number(n) || 0; if (Math.abs(n) >= 1e9) return 'Rp' + (n / 1e9).toFixed(1).replace('.', ',') + 'M'; if (Math.abs(n) >= 1e6) return 'Rp' + (n / 1e6).toFixed(1).replace('.', ',') + 'jt'; if (Math.abs(n) >= 1e3) return 'Rp' + Math.round(n / 1e3) + 'rb'; return 'Rp' + n; };
  var BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'], HR = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  W.BULAN = BLN;
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  /* Waktu ditampilkan pada zona outlet (bawaan WIB). */
  W.ZONA_OFF = 7;
  function lokal(ms) { return new Date(ms + W.ZONA_OFF * 3600000); }
  W.jam = function (ms) { if (!ms) return '–'; var d = lokal(ms); return p2(d.getUTCHours()) + '.' + p2(d.getUTCMinutes()); };
  W.tgl = function (x) {                  // ms atau 'yyyy-MM-dd'
    if (!x) return '–';
    if (typeof x === 'string') { var m = x.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? (+m[3]) + ' ' + BLN[+m[2] - 1] + ' ' + m[1] : x; }
    var d = lokal(x); return d.getUTCDate() + ' ' + BLN[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
  };
  W.tglJam = function (ms) { return ms ? W.tgl(ms) + ' ' + W.jam(ms) : '–'; };
  W.hariStr = function (ms) { var d = lokal(ms === undefined ? Date.now() : ms); return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()); };
  W.namaHari = function (tglStr) { var d = new Date(tglStr + 'T00:00:00Z'); return HR[d.getUTCDay()]; };
  W.durasi = function (ms) { ms = Math.max(0, ms); var m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60; return p2(m) + ':' + p2(s); };
  W.menitLalu = function (ms) { var m = Math.max(0, Math.floor(ms / 60000)); return m < 1 ? 'baru saja' : m + ' mnt'; };
  W.debounce = function (fn, ms) { var t; return function () { var a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); }; };
  W.jeda = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
  W.uid = function (p) { var a = new Uint8Array(8); (W.crypto || W.msCrypto).getRandomValues(a); return (p || '') + Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); };
  W.lokal = {
    ambil: function (k, def) { try { var v = localStorage.getItem(k); return v === null ? def : JSON.parse(v); } catch (e) { return def; } },
    simpan: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } },
    hapus: function (k) { try { localStorage.removeItem(k); } catch (e) { } }
  };
  W.salin = function (teks) {
    var ok = function () { toast('Tersalin ke papan klip', 'ok'); };
    if (navigator.clipboard && W.isSecureContext) return navigator.clipboard.writeText(teks).then(ok, function () { W.prompt('Salin teks ini:', teks); });
    W.prompt('Salin teks ini:', teks);
  };
  W.unduh = function (blob, nama) {
    var a = D.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nama; D.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  };

  /* ---------------- pemuat skrip (lazy) */
  var dimuat = {};
  W.muatSkrip = function (daftar) {
    return daftar.reduce(function (p, src) {
      return p.then(function () {
        if (dimuat[src]) return dimuat[src];
        dimuat[src] = new Promise(function (ok, gagal) {
          var ke = 0;
          (function pasang() {                          // sinyal putus: ulangi sampai 3 kali sebelum menyerah
            var s = D.createElement('script'); s.src = src + (src.indexOf('?') < 0 ? '?v=' + W.QRDER_VERSI : ''); s.onload = ok;
            s.onerror = function () { s.remove(); if (++ke <= 3) return setTimeout(pasang, 400 * ke); delete dimuat[src]; gagal(new Error('Gagal memuat ' + src)); }; D.head.appendChild(s);
          })();
        });
        return dimuat[src];
      });
    }, Promise.resolve());
  };
  W.muatCss = function (href) {
    if ($('link[data-css="' + href + '"]')) return;
    var l = D.createElement('link'); l.rel = 'stylesheet'; l.href = href + '?v=' + W.QRDER_VERSI; l.setAttribute('data-css', href); W.pantauGaya(l); D.head.appendChild(l);
  };

  /* ---------------- toast & bilah muat */
  W.toast = function (pesan, jenis, ms) {
    var box = $('.toasts'); if (!box) { box = D.createElement('div'); box.className = 'toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); D.body.appendChild(box); }
    var t = D.createElement('div'); t.className = 'toast ' + (jenis || 'info');
    t.innerHTML = ik(jenis === 'ok' ? 'cekBulat' : jenis === 'galat' ? 'peringatan' : jenis === 'warn' ? 'peringatan' : 'info', 18) + '<span>' + esc(pesan) + '</span>';
    box.appendChild(t);
    setTimeout(function () { t.style.transition = 'opacity .25s'; t.style.opacity = '0'; setTimeout(function () { t.remove(); }, 260); }, ms || 3000);
  };
  var jmlMuat = 0;
  W.Muat = {
    mulai: function () { var b = $('#muat'); if (!b) return; jmlMuat++; b.classList.add('on'); b.style.width = '70%'; },
    selesai: function () { var b = $('#muat'); if (!b) return; jmlMuat = Math.max(0, jmlMuat - 1); if (!jmlMuat) { b.style.width = '100%'; setTimeout(function () { if (!jmlMuat) { b.classList.remove('on'); b.style.width = '0'; } }, 250); } }
  };

  /* ---------------- modal / sheet / drawer */
  var tumpuk = [];
  W.Modal = {
    /* o: { judul, isi (html), kaki (html), kelas:'sheet'|'drawer', lebar:'lebar'|'sempit', saatTutup, pasang(el) } */
    buka: function (o) {
      var lapis = D.createElement('div');
      lapis.className = 'lapis ' + (o.kelas || '');
      lapis.innerHTML = '<div class="modal ' + (o.lebar || '') + '" role="dialog" aria-modal="true" aria-label="' + esc(o.judul || 'Dialog') + '">' +
        (o.judul !== false ? '<div class="modal-h"><h2>' + esc(o.judul || '') + '</h2><button class="x-tutup" data-tutup aria-label="Tutup">' + ik('x', 18) + '</button></div>' : '') +
        '<div class="modal-b">' + (o.isi || '') + '</div>' + (o.kaki ? '<div class="modal-f">' + o.kaki + '</div>' : '') + '</div>';
      (o.wadah || D.body).appendChild(lapis);
      var m = { el: lapis, modal: $('.modal', lapis), b: $('.modal-b', lapis), f: $('.modal-f', lapis), terakhir: D.activeElement };
      m.tutup = function (hasil) {
        if (m.tertutup) return; m.tertutup = true;
        lapis.remove(); tumpuk = tumpuk.filter(function (x) { return x !== m; });
        if (o.saatTutup) o.saatTutup(hasil);
        if (m.terakhir && m.terakhir.focus) try { m.terakhir.focus(); } catch (e) { }
      };
      lapis.addEventListener('mousedown', function (e) { if (e.target === lapis && o.tutupLuar !== false) m.tutup(); });
      lapis.addEventListener('click', function (e) { if (e.target.closest('[data-tutup]')) m.tutup(); });
      tumpuk.push(m);
      if (o.pasang) o.pasang(m);
      var f = $('[autofocus]', lapis) || $('.modal-b input, .modal-b textarea, .modal-b select', lapis);
      if (f && !o.tanpaFokus && W.innerWidth > 767) setTimeout(function () { try { f.focus(); } catch (e) { } }, 50);
      return m;
    },
    tutupSemua: function () { tumpuk.slice().forEach(function (m) { m.tutup(); }); },
    /* Konfirmasi → Promise<boolean> */
    tanya: function (judul, pesan, o) {
      o = o || {};
      return new Promise(function (ok) {
        var m = Modal.buka({ judul: judul, lebar: 'sempit', isi: '<p>' + pesan + '</p>' + (o.isiTambah || ''),
          kaki: '<button class="btn btn-secondary" data-tutup>' + esc(o.batal || 'Batal') + '</button><button class="btn ' + (o.bahaya ? 'btn-danger' : 'btn-primary') + '" data-ya>' + esc(o.ya || 'Ya') + '</button>',
          saatTutup: function (h) { ok(h === true); } });
        $('[data-ya]', m.el).onclick = function () { m.tutup(true); };
      });
    }
  };
  D.addEventListener('keydown', function (e) { if (e.key === 'Escape' && tumpuk.length) tumpuk[tumpuk.length - 1].tutup(); });

  /* Tombol sibuk: tampilkan spinner & cegah klik ganda selama promise berjalan. */
  W.sibuk = function (btn, janji, teks) {
    if (!btn) return janji;
    var asli = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spin"></span>' + esc(teks || 'Memproses…');
    var pulih = function () { btn.disabled = false; btn.innerHTML = asli; };
    return Promise.resolve(janji).then(function (x) { pulih(); return x; }, function (e) { pulih(); throw e; });
  };
  /* Tampilkan galat validasi per kolom (fields dari server) pada form. */
  W.tampilGalat = function (form, er) {
    $$('.field.salah', form).forEach(function (f) { f.classList.remove('salah'); var g = $('.galat', f); if (g) g.remove(); });
    var fields = er && er.fields; if (!fields) return false;
    var ada = false;
    Object.keys(fields).forEach(function (k) {
      var inp = $('[name="' + k + '"]', form); if (!inp) return; var f = inp.closest('.field'); if (!f) return;
      f.classList.add('salah'); var g = D.createElement('span'); g.className = 'galat'; g.textContent = fields[k]; f.appendChild(g); ada = true;
    });
    return ada;
  };
  W.galatToast = function (er) { toast((er && er.message) || 'Terjadi kesalahan.', 'galat', 4500); };
  W.dataForm = function (form) {
    var o = {};
    $$('input[name], select[name], textarea[name]', form).forEach(function (el) {
      if (el.type === 'checkbox') o[el.name] = el.checked;
      else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
      else o[el.name] = el.value;
    });
    return o;
  };

  /* ---------------- foto: potong 4:3 tengah + kompres. maksKB = sasaran; o.kecil = lebar versi kecil untuk daftar menu */
  W.kompresGambar = function (file, o) {
    o = o || {};
    var lebar = o.lebar || 800, rasio = o.rasio === undefined ? 4 / 3 : o.rasio, maks = (o.maksKB || 300) * 1024, BATAS = 300 * 1024;
    return new Promise(function (ok, gagal) {
      if (!file || !/^image\//.test(file.type)) return gagal(new Error('Pilih berkas gambar (JPG, PNG, atau WebP).'));
      if (file.size > 5 * 1024 * 1024) return gagal(new Error('Ukuran foto maksimal 5 MB sebelum dikompres.'));
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var sw = img.naturalWidth, sh = img.naturalHeight, sx = 0, sy = 0;
        if (rasio) { if (sw / sh > rasio) { var nw = sh * rasio; sx = (sw - nw) / 2; sw = nw; } else { var nh = sw / rasio; sy = (sh - nh) / 2; sh = nh; } }
        var w = Math.min(lebar, sw), h = Math.round(w * sh / sw), c = D.createElement('canvas'); c.width = w; c.height = h;
        var webp = c.toDataURL('image/webp', .8).indexOf('data:image/webp') === 0, mime = webp ? 'image/webp' : 'image/jpeg', q = .82, data;
        var g = c.getContext('2d'); if (!(o.transparan && webp)) { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); } g.imageSmoothingQuality = 'high'; g.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);   // logo PNG tetap transparan (WebP)
        URL.revokeObjectURL(url);
        do { data = c.toDataURL(mime, q); q -= .1; } while (data.length * .75 > maks && q > .3);
        if (data.length * .75 > Math.max(maks, BATAS)) return gagal(new Error('Foto masih lebih dari 300 KB setelah dikompres. Pilih foto lain.'));
        var hasil = { dataUrl: data, base64: data.split(',')[1], mime: mime };
        if (o.kecil && w > o.kecil) {                                                  // diambil dari hasil 800 px, bukan foto asli, supaya halus
          var k = D.createElement('canvas'), gk = k.getContext('2d'); k.width = o.kecil; k.height = Math.round(o.kecil * h / w);
          gk.imageSmoothingQuality = 'high'; gk.drawImage(c, 0, 0, k.width, k.height); hasil.kecil = k.toDataURL(mime, .78).split(',')[1];
        }
        ok(hasil);
      };
      img.onerror = function () { URL.revokeObjectURL(url); gagal(new Error('Berkas gambar tidak bisa dibaca.')); };
      img.src = url;
    });
  };

  /* ---------------- placeholder foto produk (tanpa foto) */
  var EMO = [[/croissant|roti|bread|pastry/, '🥐'], [/nasi|rice|bowl/, '🍛'], [/mie|mi |noodle|ramen/, '🍜'], [/kentang|fries/, '🍟'], [/pisang|banana/, '🍌'], [/lemon|lime|jeruk/, '🍋'],
    [/cokelat|coklat|choco/, '🍫'], [/matcha|green tea/, '🍵'], [/teh|tea|lychee|leci/, '🧋'], [/tiramisu|cake|kue|muffin|dessert/, '🍰'], [/es krim|ice cream|gelato/, '🍨'], [/ayam|chicken/, '🍗'],
    [/burger/, '🍔'], [/pizza/, '🍕'], [/salad/, '🥗'], [/sate|satay/, '🍢'], [/jus|juice|smoothie/, '🥤'], [/kopi|coffee|latte|cappuccino|americano|espresso|macchiato|mocha/, '☕']];
  W.emojiProduk = function (p) { var n = String((p && p.nama) || '').toLowerCase(); for (var i = 0; i < EMO.length; i++) if (EMO[i][0].test(n)) return EMO[i][1]; return '🍽️'; };
  /* Daftar memakai foto kecil (480 px, ±20 KB). Bila kotaknya ternyata lebar (hero, tablet), otomatis diganti foto besar setelah yang kecil tampil.
   * besar = true (halaman detail): langsung foto besar, dengan foto kecil sebagai latar selama dimuat.
   * besar = 'lebar' (kartu selebar layar HP): di layar rapat langsung foto besar saja, supaya tidak memuat dua berkas. */
  W.FotoPas = function (i) { var b = i.getAttribute('data-b'); if (b && i.clientWidth * Math.min(2, W.devicePixelRatio || 1) > i.naturalWidth * 1.25) { i.removeAttribute('data-b'); i.src = b; } };
  W.FotoGagal = function (i) { var b = i.getAttribute('data-b'); if (b) { i.removeAttribute('data-b'); i.src = b; } else i.outerHTML = '<div class="ph">' + esc(i.getAttribute('data-e')) + '</div>'; };
  W.fotoHtml = function (p, besar) {
    if (p && p.foto) {
      var kecil = QR.ukuranFoto(p.foto, 480), dua = kecil !== p.foto;
      if (besar === 'lebar') { if ((W.devicePixelRatio || 1) > 1.5) { kecil = p.foto; dua = false; } besar = false; }
      return '<img src="' + esc(besar ? p.foto : kecil) + '"' + (dua && !besar ? ' data-b="' + esc(p.foto) + '" onload="FotoPas(this)"' : '') + (dua && besar ? ' style="background:url(\'' + esc(kecil) + '\') center/cover"' : '') +
        ' alt="' + esc(p.nama) + '" data-e="' + emojiProduk(p) + '" loading="lazy" decoding="async" onerror="FotoGagal(this)">';
    }
    return '<div class="ph" aria-hidden="true">' + emojiProduk(p) + '</div>';
  };

  /* ---------------- bunyi (WebAudio, 2 nada berbeda) & wake lock */
  var actx = null;
  W.Suara = {
    aktif: false,
    nyalakan: function () {
      try { actx = actx || new (W.AudioContext || W.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); Suara.aktif = true; Suara.mainkan('baru'); } catch (e) { Suara.aktif = false; }
      return Suara.aktif;
    },
    mainkan: function (jenis) {
      if (!Suara.aktif || !actx) return;
      var nada = jenis === 'siap' ? [[784, 0], [1047, .18], [1319, .36]] : jenis === 'dapur' ? [[660, 0], [660, .25]] : [[880, 0], [660, .2]];
      nada.forEach(function (x) {
        var o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + x[1];
        o.type = jenis === 'siap' ? 'triangle' : 'sine'; o.frequency.value = x[0];
        g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.35, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .22);
        o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + .25);
      });
    }
  };
  var kunciLayar = null;
  W.JagaLayar = {
    nyala: function () {
      if (!('wakeLock' in navigator)) return;
      navigator.wakeLock.request('screen').then(function (k) { kunciLayar = k; }).catch(function () { });
    },
    mati: function () { if (kunciLayar) { kunciLayar.release().catch(function () { }); kunciLayar = null; } }
  };
  D.addEventListener('visibilitychange', function () { if (D.visibilityState === 'visible' && kunciLayar !== null) JagaLayar.nyala(); });
})(window);
