/* QRder — mesin struk thermal 58/80 mm (pola gas-struk-resi-printer). Render di perangkat: template teks berdirektif
 * ([C] [L] [R] [B] [2] [H] [LR]kiri||kanan [-] [=] [BOX] [QR] [LOGO] [FEED] [CUT], {{KUNCI|mod}}, {{#ITEM}}…{{/ITEM}}, {{?KUNCI}}…{{/KUNCI}})
 * → satu daftar baris → pratinjau HTML, byte ESC/POS (Web Bluetooth / RawBT), atau dialog cetak browser (fallback otomatis).
 */
(function (W) {
  'use strict';
  var TEMPLATE_BAWAAN = [
    '[C][B]{{TOKO_NAMA}}',
    '{{?TOKO_ALAMAT}}[C]{{TOKO_ALAMAT}}{{/TOKO_ALAMAT}}',
    '{{?TOKO_TELP}}[C]{{TOKO_TELP}}{{/TOKO_TELP}}',
    '{{?HEADER}}[C]{{HEADER}}{{/HEADER}}',
    '{{?BOX}}[FEED]',
    '[C][BOX]{{BOX}}{{/BOX}}',
    '[=]',
    '[LR]No: #{{NO}}||{{TANGGAL}} {{JAM}}',
    '[LR]{{MEJA}}||{{JENIS}}',
    '{{?NAMA}}[L]Atas nama: {{NAMA}}{{/NAMA}}',
    '[L]Kasir: {{KASIR}}',
    '[-]',
    '{{#ITEM}}',
    '[LR]{{QTY}} x {{NAMA}}||{{SUB|angka}}',
    '{{?ADDON}}[L]{{ADDON}}{{/ADDON}}',
    '{{?CATATAN}}[L]  * {{CATATAN}}{{/CATATAN}}',
    '{{/ITEM}}',
    '[-]',
    '[LR]Subtotal||{{SUBTOTAL|angka}}',
    '{{?DISKON}}[LR]Diskon||-{{DISKON|angka}}{{/DISKON}}',
    '{{?PPN}}[LR]PPN {{PPN_P}}%||{{PPN|angka}}{{/PPN}}',
    '{{?SERVICE}}[LR]Service {{SERVICE_P}}%||{{SERVICE|angka}}{{/SERVICE}}',
    '[B][LR]TOTAL||{{TOTAL|rp}}',
    '{{?METODE}}[-]',
    '[LR]{{METODE}}||{{DITERIMA|rp}}',
    '{{?KEMBALI}}[LR]Kembalian||{{KEMBALI|rp}}{{/KEMBALI}}',
    '{{?REF}}[L]Ref: {{REF}}{{/REF}}{{/METODE}}',
    '[=]',
    '{{?FOOTER}}[C]{{FOOTER}}{{/FOOTER}}',
    '[C]Dipesan lewat QRder',
    '[FEED]',
    '[CUT]'
  ].join('\n');

  var KUNCI_SET = 'qrder_printer';
  var bt = { dev: null, char: null };
  function setelan() { var s = lokal.ambil(KUNCI_SET, {}), b = (Sesi.boot && Sesi.boot.set) || {}; return { cara: s.cara || 'dialog', lebar: +(s.lebar || b.struk_lebar_mm) === 80 ? 80 : 58, otomatis: s.otomatis !== false, nama: s.nama || '' }; }
  function simpan(o) { var s = lokal.ambil(KUNCI_SET, {}); Object.keys(o).forEach(function (k) { s[k] = o[k]; }); lokal.simpan(KUNCI_SET, s); }

  /* ------------------------------------------------------------------ data struk dari pesanan */
  var METODE = { tunai: 'Tunai', qris: 'QRIS', edc: 'Debit (EDC)', transfer: 'Transfer', online: 'Bayar online' };
  function dataStruk(o, opsi) {
    var b = Sesi.boot || {}, s = b.set || {}, out = b.outlet || {}, jenis = opsi.jenis;
    return {
      TOKO_NAMA: s.nama_usaha || out.nama || 'QRder', TOKO_ALAMAT: s.alamat || out.alamat || '', TOKO_TELP: s.telepon || out.telepon || '',
      HEADER: s.struk_header || '', FOOTER: s.struk_footer || 'Terima kasih!',
      BOX: jenis === 'bill' ? 'BILL SEMENTARA - BELUM LUNAS' : jenis === 'ulang' ? 'CETAK ULANG' : '',
      NO: o.no, TANGGAL: tgl(o.t_bayar || o.t_masuk), JAM: jam(o.t_bayar || o.t_masuk), MEJA: o.meja || 'Tanpa meja', JENIS: o.jenis === 'take_away' ? 'Bawa pulang' : 'Makan di sini',
      NAMA: o.nama || '', KASIR: o.kasir || (Sesi.me && Sesi.me.nama) || '-',
      ITEM: (o.items || []).map(function (i) {
        return { QTY: i.qty, NAMA: i.nama, SUB: i.subtotal, CATATAN: i.catatan || '',
          ADDON: (i.addon || []).map(function (a) { return '  + ' + a.opsi + (a.harga ? '  ' + angka(a.harga) : ''); }).join('\n') };
      }),
      SUBTOTAL: o.subtotal, DISKON: o.diskon || 0, PPN: o.ppn || 0, PPN_P: s.ppn_persen || 0, SERVICE: o.service || 0, SERVICE_P: s.service_persen || 0, TOTAL: o.total,
      METODE: jenis === 'bill' ? '' : (METODE[o.metode] || ''), DITERIMA: o.metode === 'tunai' ? o.uang : o.total, KEMBALI: o.metode === 'tunai' ? o.kembalian : 0, REF: o.ref || '',
      QRIS: s.struk_qris || ''
    };
  }
  function contoh() {                    // angka contoh dihitung dari PPN & service outlet agar konsisten dengan struk asli
    var items = [{ qty: 2, nama: 'Kopi Susu Gula Aren', subtotal: 50000, addon: [{ opsi: 'Regular' }], catatan: 'Tanpa es' }, { qty: 1, nama: 'Croissant Butter', subtotal: 24000, addon: [] }];
    var h = QR.harga.total(74000, (Sesi.boot && Sesi.boot.set) || {}, 0), uang = Math.ceil(h.total / 50000) * 50000;
    return { no: '023', t_masuk: Date.now(), t_bayar: Date.now(), meja: 'Meja 05', nama: 'Rina', jenis: 'dine_in', kasir: (Sesi.me && Sesi.me.nama) || 'Kasir', metode: 'tunai', uang: uang, kembalian: uang - h.total, total: h.total,
      subtotal: h.subtotal, ppn: h.ppn, service: h.service, items: items };
  }

  /* ------------------------------------------------------------------ mesin template */
  function mod(v, m) {
    if (m === 'rp') return rp(v); if (m === 'angka') return angka(v); if (m === 'kapital') return String(v).toUpperCase(); if (m === 'kecil') return String(v).toLowerCase();
    if (m === 'tgl') return tgl(v); if (m === 'kosong0') return +v ? v : ''; return v;
  }
  function isiVar(teks, d) {
    return teks.replace(/\{\{([A-Z_]+)((?:\|[a-z0-9]+)*)\}\}/g, function (_, k, mods) {
      var v = d[k] === undefined || d[k] === null ? '' : d[k];
      mods.split('|').filter(Boolean).forEach(function (m) { v = mod(v, m); });
      return v;
    });
  }
  function kosong(v) { return v === '' || v === null || v === undefined || v === 0 || v === '0' || (Array.isArray(v) && !v.length); }
  function blok(teks, d) {
    teks = teks.replace(/\{\{#([A-Z_]+)\}\}\n?([\s\S]*?)\{\{\/\1\}\}\n?/g, function (_, k, isi) { return (d[k] || []).map(function (it) { var x = Object.assign({}, d, it); return blok(isi, x); }).join(''); });
    var lama; do { lama = teks; teks = teks.replace(/\{\{\?([A-Z_]+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, function (_, k, isi) { return kosong(d[k]) ? '' : isi; }); } while (teks !== lama);
    return isiVar(teks, d);
  }
  function asci(s) { return String(s).replace(/[–—]/g, '-').replace(/[→]/g, '->').replace(/[•·]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\x20-\x7E\n]/g, ''); }
  function bungkus(s, w) {
    var out = [], kata = String(s).split(' '), b = '';
    kata.forEach(function (k) { while (k.length > w) { if (b) { out.push(b); b = ''; } out.push(k.slice(0, w)); k = k.slice(w); } if ((b + (b ? ' ' : '') + k).length > w) { out.push(b); b = k; } else b += (b ? ' ' : '') + k; });
    if (b || !out.length) out.push(b);
    return out;
  }
  /* Teks template → daftar baris { t, rata, tebal, besar, tinggi, jenis } */
  function render(template, d, lebar) {
    var W0 = lebar === 80 ? 48 : 32, hasil = [];
    blok(template, d).split('\n').forEach(function (raw) {
      if (/^\s*\/\//.test(raw) || raw === '') return;
      var g = { rata: 'L', tebal: false, besar: false, tinggi: false, jenis: 'teks' }, m, s = raw, lr = false;
      while ((m = s.match(/^\[(C|L|R|B|2|H|LR|-|=|BOX|QR|BAR|LOGO|FEED|CUT)\]/))) {
        var k = m[1]; s = s.slice(m[0].length);
        if (k === 'C' || k === 'L' || k === 'R') g.rata = k; else if (k === 'B') g.tebal = true; else if (k === '2') g.besar = true; else if (k === 'H') g.tinggi = true;
        else if (k === 'LR') lr = true; else if (k === '-') g.jenis = 'garis'; else if (k === '=') g.jenis = 'garis2'; else if (k === 'BOX') g.jenis = 'box';
        else if (k === 'QR') g.jenis = 'qr'; else if (k === 'BAR') g.jenis = 'bar'; else if (k === 'LOGO') g.jenis = 'logo'; else if (k === 'FEED') g.jenis = 'feed'; else if (k === 'CUT') g.jenis = 'cut';
      }
      var w = g.besar ? Math.floor(W0 / 2) : W0;
      if (g.jenis === 'garis' || g.jenis === 'garis2') { hasil.push(Object.assign({}, g, { t: new Array(W0 + 1).join(g.jenis === 'garis' ? '-' : '=') })); return; }
      if (g.jenis !== 'teks' && g.jenis !== 'box') { hasil.push(Object.assign({}, g, { t: s })); return; }
      s = asci(s);
      if (lr) {
        var p = s.split('||'), kiri = p[0] || '', kanan = p[1] || '';
        if (kiri.length + kanan.length + 1 <= w) { hasil.push(Object.assign({}, g, { t: kiri + new Array(w - kiri.length - kanan.length + 1).join(' ') + kanan })); return; }
        var bk = bungkus(kiri, w - kanan.length - 1);
        bk.forEach(function (x, i) { hasil.push(Object.assign({}, g, { t: i === bk.length - 1 ? x + new Array(w - x.length - kanan.length + 1).join(' ') + kanan : x })); });
        return;
      }
      bungkus(s, w).forEach(function (x) { hasil.push(Object.assign({}, g, { t: x })); });
    });
    return hasil;
  }
  function template() { var t = (Sesi.boot && Sesi.boot.set && Sesi.boot.set.struk_template) || ''; return String(t).trim() ? t : TEMPLATE_BAWAAN; }

  /* ------------------------------------------------------------------ keluaran: HTML, ESC/POS */
  function htmlBaris(baris, lebar, d) {
    var W0 = lebar === 80 ? 48 : 32;
    return baris.map(function (b) {
      if (b.jenis === 'cut') return '<div style="border-top:1px dashed #bbb;margin:8px -10px;text-align:center;font-size:9px;color:#999">✂</div>';
      if (b.jenis === 'feed') return '<div style="height:12px"></div>';
      if (b.jenis === 'logo') return (Sesi.boot && Sesi.boot.set && Sesi.boot.set.logo) ? '<div style="text-align:center"><img src="' + esc(Sesi.boot.set.logo) + '" style="width:64px;filter:grayscale(1)"></div>' : '';
      if (b.jenis === 'qr') return d && W.QRGen ? '<div style="text-align:center">' + QRGen.svg(b.t || '', 120) + '</div>' : '';
      var gaya = 'text-align:' + ({ L: 'left', C: 'center', R: 'right' })[b.rata] + ';' + (b.tebal ? 'font-weight:700;' : '') + (b.besar ? 'font-size:2em;line-height:1.1;' : b.tinggi ? 'transform:scaleY(1.8);margin:4px 0;' : '');
      if (b.jenis === 'box') return '<div style="' + gaya + '"><span style="background:#111;color:#fff;padding:1px 6px;font-weight:700">' + esc(b.t) + '</span></div>';
      return '<div style="' + gaya + 'white-space:pre">' + esc(b.t) + '</div>';
    }).join('') + (d && d.QRIS && d.METODE === 'QRIS' ? '' : '');
  }
  function htmlPratinjau(o, opsi) {
    opsi = opsi || {}; var c = setelan(), lebar = opsi.lebar || c.lebar, d = dataStruk(o, opsi), baris = render(opsi.template || template(), d, lebar);
    return '<div style="display:flex;justify-content:center"><div class="kertas-struk" style="width:calc(' + (lebar === 80 ? 48 : 32) + 'ch + 24px);max-width:100%;overflow-x:auto;box-sizing:border-box;background:#fff;padding:14px 12px;font:12px/1.45 var(--mono);color:#111;box-shadow:var(--sh-card);' +
      '-webkit-mask:conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg) 50%/10px 100%;mask:conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg) 50%/10px 100%">' + htmlBaris(baris, lebar, d) + '</div></div>';
  }
  function escpos(baris, lebar) {
    var b = [27, 64], enc = function (s) { for (var i = 0; i < s.length; i++) b.push(s.charCodeAt(i) & 0x7f); };
    var W0 = lebar === 80 ? 48 : 32;
    baris.forEach(function (x) {
      if (x.jenis === 'cut') { b.push(10, 10, 10, 29, 86, 66, 0); return; }
      if (x.jenis === 'feed') { b.push(10); return; }
      if (x.jenis === 'logo' || x.jenis === 'bar') return;
      b.push(27, 97, ({ L: 0, C: 1, R: 2 })[x.rata]);
      if (x.jenis === 'qr') {
        var data = asci(x.t), n = data.length + 3;
        b.push(29, 40, 107, 4, 0, 49, 65, 50, 0, 29, 40, 107, 3, 0, 49, 67, 6, 29, 40, 107, 3, 0, 49, 69, 49, 29, 40, 107, n & 255, n >> 8, 49, 80, 48); enc(data); b.push(29, 40, 107, 3, 0, 49, 81, 48, 10); return;
      }
      b.push(27, 69, x.tebal || x.jenis === 'box' ? 1 : 0, 29, 33, x.besar ? 0x11 : x.tinggi ? 0x01 : 0);
      if (x.jenis === 'box') b.push(29, 66, 1);
      enc(x.t.slice(0, W0)); if (x.jenis === 'box') b.push(29, 66, 0);
      b.push(10);
    });
    b.push(27, 69, 0, 29, 33, 0, 27, 97, 0);
    return new Uint8Array(b);
  }

  /* ------------------------------------------------------------------ cetak: Bluetooth / RawBT / dialog */
  var LAYANAN = ['000018f0-0000-1000-8000-00805f9b34fb', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2', '49535343-fe7d-4ae5-8fa9-9fafd205e455', '0000ff00-0000-1000-8000-00805f9b34fb', '0000fee7-0000-1000-8000-00805f9b34fb'];
  function sambungBT() {
    if (!navigator.bluetooth) return Promise.reject(new Error('Browser ini tidak mendukung Web Bluetooth. Pakai Chrome di Android/desktop, atau pilih RawBT / Dialog cetak.'));
    return navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: LAYANAN }).then(function (dev) {
      bt.dev = dev; simpan({ nama: dev.name || 'Printer', cara: 'bluetooth' });
      return dev.gatt.connect();
    }).then(cariKarakter);
  }
  function cariKarakter(server) {
    return server.getPrimaryServices().then(function (svcs) {
      return svcs.reduce(function (p, s) {
        return p.then(function (ada) { if (ada) return ada; return s.getCharacteristics().then(function (cs) { return cs.filter(function (c) { return c.properties.write || c.properties.writeWithoutResponse; })[0] || null; }); });
      }, Promise.resolve(null));
    }).then(function (c) { if (!c) throw new Error('Printer tidak menyediakan kanal tulis. Coba RawBT.'); bt.char = c; return c; });
  }
  function kirimBT(bytes) {
    var jalan = bt.char && bt.dev && bt.dev.gatt.connected ? Promise.resolve(bt.char) : bt.dev ? bt.dev.gatt.connect().then(cariKarakter) : Promise.reject(new Error('Printer Bluetooth belum tersambung. Buka menu Printer.'));
    return jalan.then(function (c) {
      var p = Promise.resolve();
      for (var i = 0; i < bytes.length; i += 180) (function (pot) { p = p.then(function () { return c.writeValueWithoutResponse ? c.writeValueWithoutResponse(pot) : c.writeValue(pot); }).then(function () { return jeda(20); }); })(bytes.slice(i, i + 180));
      return p;
    });
  }
  function rawbt(bytes) {
    var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    W.location.href = 'rawbt:base64,' + btoa(s);
    return Promise.resolve();
  }
  function dialogCetak(o, opsi, lebar) {
    var d = dataStruk(o, opsi), baris = render(template(), d, lebar), f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0'; document.body.appendChild(f);
    var doc = f.contentDocument;
    var cetakMm = lebar === 80 ? 72 : 48, kolom = lebar === 80 ? 48 : 32, hurufMm = (cetakMm / (kolom * 0.6)).toFixed(2);   // lebar 1 huruf mono ≈ 0,6 em
    doc.open(); doc.write('<!doctype html><html><head><meta charset="utf-8"><style>@page{size:' + lebar + 'mm auto;margin:0}html,body{margin:0;padding:0}' +
      'body{padding:2mm ' + ((lebar - cetakMm) / 2) + 'mm;width:' + cetakMm + 'mm;font:' + hurufMm + 'mm/1.3 "Courier New",Consolas,"DejaVu Sans Mono",monospace;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      'div{max-width:100%}svg,img{max-width:100%;height:auto}</style></head><body>' + htmlBaris(baris, lebar, d) + '</body></html>'); doc.close();
    // pengaman: bila font cadangan lebih lebar dari perkiraan, kecilkan sampai tidak ada baris yang terpotong
    var b = doc.body, uk = +hurufMm, lebih = function () { return [].some.call(b.children, function (c) { return c.scrollWidth > c.clientWidth + 1; }); };
    for (var i = 0; i < 6 && lebih(); i++) { uk *= 0.95; b.style.fontSize = uk.toFixed(2) + 'mm'; }
    return new Promise(function (ok) { setTimeout(function () { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { } setTimeout(function () { f.remove(); ok(); }, 1500); }, 250); });
  }
  function cetak(o, opsi) {
    opsi = opsi || {}; var c = setelan(), lebar = opsi.lebar || c.lebar;
    var bytes = function () { return escpos(render(template(), dataStruk(o, opsi), lebar), lebar); };
    var jalan = c.cara === 'bluetooth' ? kirimBT(bytes()) : c.cara === 'rawbt' ? rawbt(bytes()) : dialogCetak(o, opsi, lebar);
    return jalan.catch(function (er) { toast((er && er.message ? er.message + ' ' : '') + 'Beralih ke dialog cetak.', 'warn', 5000); return dialogCetak(o, opsi, lebar); });   // fallback otomatis
  }
  function statusTeks() {
    var c = setelan();
    if (c.cara === 'bluetooth') return bt.dev && bt.dev.gatt.connected ? '<span class="badge bd-ok">● Terhubung</span> ' + esc(bt.dev.name || c.nama) : '<span class="badge bd-warn">Belum tersambung</span> Tekan "Sambungkan Printer Bluetooth".';
    if (c.cara === 'rawbt') return '<span class="badge bd-info">RawBT</span> Pastikan aplikasi RawBT terpasang dan printer dipilih di dalamnya.';
    return '<span class="badge bd-netral">Dialog cetak</span> Pilih printer kasir di jendela cetak browser.';
  }
  function pratinjau(o, opsi) {
    opsi = opsi || {}; var c = setelan(), lebar = c.lebar;
    var m = Modal.buka({ judul: opsi.jenis === 'bill' ? 'Bill Sementara #' + o.no : 'Struk #' + o.no, lebar: 'lebar',
      isi: '<div class="row wrap" style="justify-content:center;gap:12px;margin-bottom:12px"><div class="seg" style="width:220px"><button data-l="58" class="' + (lebar === 58 ? 'on' : '') + '">58 mm</button><button data-l="80" class="' + (lebar === 80 ? 'on' : '') + '">80 mm</button></div>' +
        '<span class="pil-koneksi">' + ik('printer', 16) + statusTeks() + '</span></div><div id="pvStruk"></div>',
      kaki: '<a class="btn btn-secondary" href="#/printer" data-tutup>Ganti Printer</a><button class="btn btn-primary" data-cetak>' + ik('printer', 18) + 'Cetak</button>' });
    var gambar = function () { $('#pvStruk', m.el).innerHTML = htmlPratinjau(o, { jenis: opsi.jenis, lebar: lebar }); };
    m.el.addEventListener('click', function (e) {
      var l = e.target.closest('[data-l]'); if (l) { lebar = +l.getAttribute('data-l'); $$('[data-l]', m.el).forEach(function (x) { x.classList.toggle('on', x === l); }); gambar(); }
      var b = e.target.closest('[data-cetak]'); if (b) sibuk(b, cetak(o, { jenis: opsi.jenis, lebar: lebar }), 'Mencetak…').then(function () { m.tutup(); });
    });
    gambar();
    return m;
  }
  /* Dipanggil saat kasir memilih "Cetak": langsung ke printer yang tersambung; Bluetooth yang belum tersambung butuh ketukan → pratinjau. */
  function cetakOtomatis(o, opsi) {
    var c = setelan();
    if (c.cara === 'bluetooth' && !(bt.dev && bt.dev.gatt.connected)) return pratinjau(o, opsi);       // perlu ketukan pengguna untuk menyambung
    return cetak(o, opsi).catch(function () { pratinjau(o, opsi); });
  }

  /* ------------------------------------------------------------------ struk WhatsApp (teks, tanpa API/biaya)
   * Templat struk yang sama dengan versi cetak (32 kolom) dibungkus blok huruf mono WhatsApp (```), lalu dibuka lewat
   * wa.me (HP/tablet) atau WhatsApp Web di satu tab tetap (laptop). Kasir tinggal menekan Kirim di WhatsApp. */
  function nomorWA(s) {
    var raw = String(s || '').trim(), d = raw.replace(/\D/g, '');
    if (/^\+/.test(raw) && d.indexOf('62') !== 0) return /^\d{8,15}$/.test(d) ? d : '';    // nomor luar negeri: +kode negara
    if (d.indexOf('0') === 0) d = '62' + d.slice(1); else if (d.indexOf('8') === 0) d = '62' + d;
    return /^628\d{7,11}$/.test(d) ? d : '';
  }
  function teksWA(o, opsi) {
    var d = dataStruk(o, opsi || { jenis: 'lunas' }), W0 = 32, isi = [];
    render(template(), d, 58).forEach(function (b) {
      if (b.jenis === 'feed') { if (isi.length && isi[isi.length - 1] !== '') isi.push(''); return; }
      if (b.jenis !== 'teks' && b.jenis !== 'box' && b.jenis !== 'garis' && b.jenis !== 'garis2') return;   // QR, logo, barcode, potong: tidak relevan di chat
      var t = String(b.t).replace(/\s+$/, '').replace(/`/g, "'");
      if (b.rata === 'C') t = new Array(Math.max(0, Math.floor((W0 - t.length) / 2)) + 1).join(' ') + t;
      else if (b.rata === 'R') t = new Array(Math.max(0, W0 - t.length) + 1).join(' ') + t;
      isi.push(t);
    });
    while (isi.length && isi[isi.length - 1] === '') isi.pop();
    var pagar = '```';                                                   // blok huruf mono WhatsApp
    return 'Struk *' + String(d.TOKO_NAMA).replace(/[*_~`]/g, '') + '* #' + d.NO + '\n' + pagar + '\n' + isi.join('\n') + '\n' + pagar;
  }
  function diHP() { var n = navigator; return /Android|iPhone|iPad|iPod/i.test(n.userAgent) || (n.maxTouchPoints > 1 && /Mac/.test(n.platform || '')); }
  /* true = WhatsApp dibuka. false = butuh ketukan kasir (izin browser kedaluwarsa karena proses bayar lama, atau popup diblokir). */
  function bukaWA(nomor, teks) {
    var ua = navigator.userActivation, t = encodeURIComponent(teks);
    if (ua && !ua.isActive) return false;
    if (diHP()) { W.location.href = 'https://wa.me/' + nomor + '?text=' + t; return true; }
    var w = W.open('https://web.whatsapp.com/send?phone=' + nomor + '&text=' + t, 'qrder-wa');     // satu tab WhatsApp Web yang dipakai ulang
    if (!w) return false;
    try { w.focus(); } catch (e) { }
    return true;
  }
  function tampilNomor(n) { return n.indexOf('62') === 0 ? '0' + n.slice(2).replace(/(\d{3})(\d{4})(\d+)/, '$1-$2-$3') : '+' + n; }
  /* Mode "kasir": buka WhatsApp perangkat ini; bila browser butuh ketukan baru, tampilkan satu tombol "Buka WhatsApp". */
  function lewatKasir(o, nomor, teks, judul, isi) {
    var lanjut = function () { toast('Struk #' + o.no + ' dibuka di WhatsApp. Tekan Kirim, lalu kembali ke QRder.', 'ok', 5000); };
    if (!judul && bukaWA(nomor, teks)) return lanjut();
    var m = Modal.buka({ judul: judul || 'Kirim struk #' + o.no, lebar: 'sempit', isi: isi || '<p>Struk siap dikirim ke <b class="tnum">' + esc(tampilNomor(nomor)) + '</b>.</p>',
      kaki: '<button class="btn btn-secondary" data-tutup>Nanti</button><button class="btn btn-primary btn-lg" data-buka-wa>' + ik('kirim', 18) + 'Buka WhatsApp</button>' });
    $('[data-buka-wa]', m.el).onclick = function () {
      if (!bukaWA(nomor, teks)) { toast('Browser memblokir jendela baru. Izinkan pop-up untuk situs ini, lalu coba lagi.', 'galat', 6000); return; }
      m.tutup(); lanjut();
    };
  }
  /* Kirim struk sesuai pengaturan outlet: "fonnte" = server mengirim, kasir tetap di layar; gagal → tawarkan WhatsApp kasir. */
  function kirimWA(o, nomor, opsi) {
    var teks = teksWA(o, opsi), mode = ((Sesi.boot && Sesi.boot.set) || {}).struk_wa_mode;
    if (mode !== 'fonnte') return lewatKasir(o, nomor, teks);
    toast('Mengirim struk #' + o.no + ' ke ' + tampilNomor(nomor) + '…', 'info', 2500);
    return T('receipt.sendWA', { id: o.id, nomor: nomor, teks: teks }).then(function () {
      toast('Struk #' + o.no + ' terkirim ke WhatsApp ' + tampilNomor(nomor) + '.', 'ok', 4000);
    }, function (er) {
      lewatKasir(o, nomor, teks, 'Struk #' + o.no + ' belum terkirim', '<p>' + esc((er && er.message) || 'Pengiriman lewat Fonnte gagal.') + '</p><p class="kecil muted">Kirim dari WhatsApp di perangkat ini sebagai gantinya?</p>');
    });
  }

  W.Struk = { TEMPLATE_BAWAAN: TEMPLATE_BAWAAN, setelan: setelan, simpan: simpan, render: render, data: dataStruk, contoh: contoh, htmlPratinjau: htmlPratinjau, escpos: escpos,
    cetak: cetak, cetakOtomatis: cetakOtomatis, pratinjau: pratinjau, sambungBT: sambungBT, statusTeks: statusTeks,
    nomorWA: nomorWA, teksWA: teksWA, kirimWA: kirimWA, tampilNomor: tampilNomor };
})(window);
