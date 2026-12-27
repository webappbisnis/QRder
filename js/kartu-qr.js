/* QRder — kartu QR meja: 7 desain, satu untuk tiap template menu, dipilih otomatis dari tema yang terbit.
 * Satu gambar SVG dipakai untuk pratinjau, cetak, dan unduh PNG, jadi hasilnya selalu sama.
 * Satuan gambar = 0,1 mm: kartu A6 1050×1480, stiker 800×800. Area tenang QR selalu 4 modul (syarat agar mudah dipindai).
 */
(function (W) {
  'use strict';
  var FONT = {
    inter: ['Inter', 'Inter:wght@300;400;500;600;700;800'], poppins: ['Poppins', 'Poppins:wght@300;400;500;600;700;800'],
    nunito: ['Nunito', 'Nunito:wght@400;600;700;800;900'], playfair: ['Playfair Display', 'Playfair+Display:ital,wght@0,500;0,600;0,700;1,500'],
    lora: ['Lora', 'Lora:ital,wght@0,400;0,600;0,700;1,400'], fraunces: ['Fraunces', 'Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,700;1,9..144,400']
  };
  var BADAN = { colorful: 'nunito', classic: 'lora' }, JUDUL = { premium: 'playfair', classic: 'lora', editorial: 'fraunces' };
  var LANGKAH = ['Scan & pilih menu', 'Bayar di kasir', 'Pesanan diantar ke meja'], CARA = { kasir: 'Bayar di kasir', online: 'Bayar dari HP', dua: 'Bayar dari HP / kasir' };
  var AJAK = 'Scan untuk pesan';

  /* ------------------------------------------------------------------ alat gambar */
  var kuas = document.createElement('canvas').getContext('2d'), urut = 0;
  function rgb(h) { var n = parseInt(String(h).replace('#', ''), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function hex(a) { return '#' + a.map(function (v) { return ('0' + Math.round(Math.max(0, Math.min(255, v))).toString(16)).slice(-2); }).join(''); }
  function campur(a, b, f) { var x = rgb(a), y = rgb(b); return hex(x.map(function (v, i) { return v * (1 - f) + y[i] * f; })); }
  function terang(h) { var c = rgb(h).map(function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }
  function kontras(a, b) { var x = terang(a), y = terang(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
  function tintaDi(latar, gelap) { return kontras(latar, gelap) >= 4.5 || kontras(latar, gelap) > kontras(latar, '#FFFFFF') ? gelap : '#FFFFFF'; }
  function digelapkan(warna, latar) { var c = warna; for (var i = 0; i < 12 && kontras(c, latar) < 4.5; i++) c = campur(c, '#000000', .12); return c; }

  /* Lebar diukur pada 100px; Fraunces dikunci di ukuran optik 100 supaya hasil ukur = hasil gambar di ukuran apa pun. */
  function lebar(teks, o) { kuas.font = (o.i ? 'italic ' : '') + (o.w || 400) + ' 100px "' + FONT[o.f][0] + '", sans-serif'; return kuas.measureText(teks).width * o.s / 100 + (o.sp || 0) * teks.length; }
  function teks(x, y, isi, o) {
    if (o.a === 'middle' && o.sp) x += o.sp / 2;                                       // jarak huruf terakhir tidak ikut menggeser titik tengah
    return '<text x="' + x + '" y="' + y + '" font-family="\'' + FONT[o.f][0] + '\', sans-serif" font-size="' + o.s + '" font-weight="' + (o.w || 400) + '" fill="' + o.c + '"' +
      (o.a ? ' text-anchor="' + o.a + '"' : '') + (o.sp ? ' letter-spacing="' + o.sp + '"' : '') + (o.i ? ' font-style="italic"' : '') + (o.f === 'fraunces' ? ' style="font-variation-settings:\'opsz\' 100"' : '') + '>' + esc(isi) + '</text>';
  }
  /* Kecilkan huruf sampai muat (boleh pecah jadi beberapa baris), terakhir dipotong dengan … . utuh = jangan sampai terpotong, dipakai nama meja. */
  function muat(isi, l, o) {
    var maksBaris = o.baris || 1, s = o.s, min = o.min || o.s * (o.utuh ? .22 : .5), kata = String(isi).trim().split(/\s+/);
    var pecah = function () {
      var out = [''], oo = Object.assign({}, o, { s: s });
      kata.forEach(function (k) { var coba = (out[out.length - 1] + ' ' + k).trim(); if (lebar(coba, oo) <= l || !out[out.length - 1]) out[out.length - 1] = coba; else out.push(k); });
      return out.length <= maksBaris && out.every(function (b) { return lebar(b, oo) <= l; }) ? out : null;
    };
    for (; s >= min; s *= .95) { var r = pecah(); if (r) return { s: s, baris: r }; }
    var t = String(isi).trim(), o2 = Object.assign({}, o, { s: min }); while (t.length > 1 && lebar(t + '…', o2) > l) t = t.slice(0, -1);
    return { s: min, baris: [t === String(isi).trim() ? t : t.trim() + '…'] };
  }
  /* Tulis teks yang sudah dimuatkan. dasar = garis dasar baris terakhir. */
  function tulis(x, dasar, isi, l, o) {
    var m = muat(isi, l, o), tinggi = m.s * (o.lh || 1.05);
    return m.baris.map(function (b, i) { return teks(x, Math.round(dasar - (m.baris.length - 1 - i) * tinggi), b, Object.assign({}, o, { s: +m.s.toFixed(1) })); }).join('');
  }
  /* Tiga langkah dengan ukuran huruf yang sama, maksimal dua baris masing-masing. */
  function tigaLangkah(l, o) {
    var s = Math.min.apply(null, LANGKAH.map(function (t) { return muat(t, l, Object.assign({ baris: 2 }, o)).s; }));
    return LANGKAH.map(function (t) { return { s: +s.toFixed(1), baris: muat(t, l, Object.assign({}, o, { baris: 2, s: s, min: s })).baris }; });
  }
  function kotak(x, y, w, h, r, isi, lain) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"' + (r ? ' rx="' + r + '"' : '') + ' fill="' + (isi || 'none') + '"' + (lain ? ' ' + lain : '') + '/>'; }
  function garis(x1, y1, x2, y2, warna, tebal, lain) { return '<path d="M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2 + '" stroke="' + warna + '" stroke-width="' + (tebal || 2) + '" fill="none"' + (lain ? ' ' + lain : '') + '/>'; }
  function ikon(nama, x, y, s, warna, tebal) { return ik(nama, s).replace('<svg ', '<svg x="' + x + '" y="' + y + '" ').replace(/currentColor/g, warna).replace(/stroke-width="[^"]*"/, 'stroke-width="' + (tebal || 1.75) + '"'); }
  function belah(x, y, r, warna) { return '<path d="M' + x + ' ' + (y - r) + 'L' + (x + r) + ' ' + y + 'L' + x + ' ' + (y + r) + 'L' + (x - r) + ' ' + y + 'Z" fill="' + warna + '"/>'; }

  function kode(url) {
    var q = QRGen.buat(url, 'M'), n = q.ukuran, d = '';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (q.matriks[y][x]) { var p = 1; while (x + p < n && q.matriks[y][x + p]) p++; d += 'M' + x + ' ' + y + 'h' + p + 'v1h-' + p + 'z'; x += p; }
    return { n: n, d: d };
  }
  /* sisi = ukuran penuh termasuk area tenang 4 modul di tiap sisi. Balikan .tepi dipakai untuk meratakan modul dengan teks. */
  function qr(k, x, y, sisi, o) {
    var m = sisi / (k.n + 8);
    return kotak(x, y, sisi, sisi, o.r || 0, o.latar || '#FFFFFF') + '<path transform="translate(' + (x + 4 * m).toFixed(2) + ' ' + (y + 4 * m).toFixed(2) + ') scale(' + m.toFixed(4) + ')" d="' + k.d + '" fill="' + o.c + '" shape-rendering="crispEdges"/>';
  }
  function tepi(k, sisi) { return 4 * sisi / (k.n + 8); }

  function logo(d, x, y, s, r, o) {
    if (!d.logo) return kotak(x, y, s, s, r, o.latar) + ikon('kopi', x + s * .22, y + s * .22, s * .56, o.c, 1.9);
    var id = 'kq' + (++urut);
    return '<clipPath id="' + id + '">' + kotak(x, y, s, s, r, '#000') + '</clipPath>' + kotak(x, y, s, s, r, o.alas || '#FFFFFF') + '<image href="' + esc(d.logo) + '" x="' + x + '" y="' + y + '" width="' + s + '" height="' + s + '" preserveAspectRatio="xMidYMid slice" clip-path="url(#' + id + ')"/>';
  }
  /* Baris merek rata tengah: logo + nama usaha, lebarnya dihitung supaya benar-benar di tengah. */
  function merekTengah(d, cx, y, sLogo, r, l, o, w) {
    var m = muat(d.usaha, l - sLogo - 22, o), oo = Object.assign({}, o, { s: +m.s.toFixed(1) }), tot = sLogo + 22 + lebar(m.baris[0], oo), x = cx - tot / 2;
    return logo(d, x, y, sLogo, r, w) + teks(x + sLogo + 22, y + sLogo / 2 + m.s * .35, m.baris[0], oo);
  }

  /* ------------------------------------------------------------------ 7 desain. d = { usaha, meja, area, logo, kode, aksen, badan, judul, tegas }; st = stiker 8×8 cm */
  var DESAIN = {
    /* Kartu produk Modern Cafe: kanvas peach, kartu putih bersudut besar, pil oranye. */
    'modern-cafe': function (d, st) {
      var B = d.badan, r = d.tegas ? .3 : 1, coklat = '#9A6340', tinta = '#1E1A17', redup = '#6E625A', diAksen = tintaDi(d.aksen, '#2B1709');
      if (st) return kotak(0, 0, 800, 800, 0, '#FBE3CF') + logo(d, 44, 36, 84, 22 * r, { latar: coklat, c: '#FFF' }) +
        tulis(146, 92, d.usaha, 610, { f: B, s: 40, w: 700, c: tinta }) +
        kotak(44, 144, 712, 620, 44 * r, '#FFFFFF') + qr(d.kode, 160, 152, 480, { c: '#2A1B12' }) +
        tulis(80, 726, d.meja, 306, { f: B, utuh: 1, s: 70, w: 800, c: tinta, baris: 2 }) + kotak(400, 660, 320, 78, 39 * r, d.aksen) + teks(560, 710, AJAK, { f: B, s: 32, w: 700, c: diAksen, a: 'middle' });
      return kotak(0, 0, 1050, 1480, 0, '#FBE3CF') + logo(d, 66, 62, 116, 30 * r, { latar: coklat, c: '#FFF' }) +
        tulis(206, 120, d.usaha, 770, { f: B, s: 54, w: 700, c: tinta }) + teks(206, 162, 'Menu digital', { f: B, s: 30, c: redup }) +
        kotak(66, 222, 918, 1010, 56 * r, '#FFFFFF') + qr(d.kode, 165, 232, 720, { c: '#2A1B12' }) +
        tulis(122, d.area ? 1010 : 1040, d.meja, 806, { f: B, utuh: 1, s: 104, w: 800, c: tinta }) + (d.area ? tulis(124, 1062, d.area, 800, { f: B, s: 34, w: 500, c: redup }) : '') +
        kotak(106, 1102, 838, 96, 48 * r, d.aksen) + teks(525, 1164, AJAK, { f: B, s: 42, w: 700, c: diAksen, a: 'middle' }) +
        tigaLangkah(214, { f: B, s: 31, w: 500 }).map(function (m, i) {
          var x = 72 + i * 312;
          return '<circle cx="' + (x + 30) + '" cy="1342" r="30" fill="' + coklat + '"/>' + teks(x + 30, 1353, String(i + 1), { f: B, s: 32, w: 700, c: '#FFF', a: 'middle' }) +
            m.baris.map(function (b, j) { return teks(x + 76, (m.baris.length > 1 ? 1334 : 1352) + j * 38, b, { f: B, s: m.s, w: 500, c: tinta }); }).join('');
        }).join('');
    },

    /* Minimalist: putih, huruf tipis besar, garis rambut, QR rata kiri dengan teks. */
    minimalist: function (d, st) {
      var B = d.badan, t = '#111111', redup = '#6B6B6B', g = '#DADADA';
      if (st) { var q1 = 540, e1 = tepi(d.kode, q1);
        return kotak(0, 0, 800, 800, 0, '#FFFFFF') + tulis(64, 90, d.usaha, 660, { f: B, s: 30, w: 500, c: redup }) + tulis(60, 192, d.meja, 670, { f: B, utuh: 1, s: 100, w: 300, c: t, sp: -2 }) +
          qr(d.kode, 64 - e1, 226 - e1 * .4, q1, { c: t }) + '<g transform="translate(704 706) rotate(-90)">' + teks(0, 0, AJAK, { f: B, s: 38, w: 600, c: t }) + '</g>' + kotak(724, 226, 4, 480, 0, d.aksen); }
      var q = 680, e = tepi(d.kode, q);
      return kotak(0, 0, 1050, 1480, 0, '#FFFFFF') + logo(d, 84, 74, 84, 42, { latar: '#F2F2F2', c: t }) + tulis(192, 130, d.usaha, 770, { f: B, s: 40, w: 500, c: t }) + garis(84, 196, 966, 196, g, 2) +
        tulis(78, 352, d.meja, 890, { f: B, utuh: 1, s: 150, w: 300, c: t, sp: -4 }) + (d.area ? teks(84, 408, d.area.toUpperCase(), { f: B, s: 26, w: 500, c: redup, sp: 4 }) : '') +
        qr(d.kode, 84 - e, 448 - e * .5, q, { c: t }) + teks(84, 1150, AJAK, { f: B, s: 46, w: 600, c: t }) + kotak(84, 1168, lebar(AJAK, { f: B, s: 46, w: 600 }), 6, 0, d.aksen) +
        LANGKAH.map(function (x, i) { var y = 1258 + i * 66; return tulis(84, y, x, 780, { f: B, s: 31, c: redup }) + teks(966, y, String(i + 1), { f: B, s: 31, c: redup, a: 'end' }) + (i < 2 ? garis(84, y + 22, 966, y + 22, g, 2) : ''); }).join('');
    },

    /* Premium: arang, bingkai emas ganda, serif, QR di atas kertas gading. */
    premium: function (d, st) {
      var J = d.judul, B = d.badan, emas = '#C9A45C', gading = '#F4EDE4', redup = '#A89F94', arang = '#141210';
      var bingkai = function (w, h) { return kotak(0, 0, w, h, 0, arang) + kotak(32, 32, w - 64, h - 64, 4, '', 'stroke="' + emas + '" stroke-width="3"') + kotak(44, 44, w - 88, h - 88, 2, '', 'stroke="#4A4034" stroke-width="2"'); };
      var hias = function (cx, y, l) { return garis(cx - l, y, cx - 22, y, emas, 2) + garis(cx + 22, y, cx + l, y, emas, 2) + belah(cx, y, 9, emas); };
      if (st) return bingkai(800, 800) + tulis(400, 104, d.usaha, 620, { f: J, s: 38, w: 600, c: gading, a: 'middle', sp: 1 }) + tulis(400, 190, d.meja, 600, { f: J, utuh: 1, s: 78, w: 500, c: emas, a: 'middle' }) +
        qr(d.kode, 160, 218, 480, { c: arang, latar: '#FBF7EF', r: 6 }) + teks(400, 742, 'Scan untuk memesan', { f: J, s: 32, w: 500, c: gading, a: 'middle', i: 1 });
      return bingkai(1050, 1480) + kotak(463, 87, 124, 124, 62, '', 'stroke="' + emas + '" stroke-width="3"') + logo(d, 470, 94, 110, 55, { latar: '#26221E', c: emas }) +
        tulis(525, 284, d.usaha, 830, { f: J, s: 56, w: 600, c: gading, a: 'middle', sp: 1.5 }) + hias(525, 326, 190) +
        tulis(525, 442, d.meja, 830, { f: J, utuh: 1, s: 112, w: 500, c: emas, a: 'middle' }) + (d.area ? teks(525, 498, d.area.toUpperCase(), { f: B, s: 24, w: 500, c: redup, a: 'middle', sp: 6 }) : '') +
        kotak(199, 522, 652, 652, 8, '', 'stroke="' + emas + '" stroke-width="2"') + qr(d.kode, 213, 536, 624, { c: arang, latar: '#FBF7EF', r: 4 }) +
        teks(525, 1280, 'Scan untuk memesan', { f: J, s: 56, w: 500, c: gading, a: 'middle', i: 1 }) +
        tulis(525, 1352, 'PILIH MENU  ·  ' + LANGKAH[1].toUpperCase() + '  ·  DIANTAR', 850, { f: B, s: 25, w: 500, c: emas, a: 'middle', sp: 3 });
    },

    /* Colorful: blok pastel, huruf bulat tebal, stiker nama meja yang sedikit miring. */
    colorful: function (d, st) {
      var B = d.badan, r = d.tegas ? .3 : 1, prem = '#3B2A33', pink = '#E2557A';
      var stiker = function (cx, cy, l, s) {
        var o = { f: B, utuh: 1, s: s, w: 900, c: '#FFFFFF', a: 'middle' }, m = muat(d.meja, l, o), w = lebar(m.baris[0], Object.assign({}, o, { s: m.s })) + s * .9, h = s * 1.45;
        return '<g transform="rotate(-3 ' + cx + ' ' + cy + ')">' + kotak(cx - w / 2, cy - h / 2 + 10, w, h, h * .34 * r, campur(pink, '#000000', .25)) + kotak(cx - w / 2, cy - h / 2, w, h, h * .34 * r, pink) + teks(cx, cy + m.s * .35, m.baris[0], Object.assign({}, o, { s: +m.s.toFixed(1) })) + '</g>';
      };
      if (st) return kotak(0, 0, 800, 800, 0, '#FFE0EA') + '<circle cx="760" cy="40" r="130" fill="#FFF1B8"/><circle cx="30" cy="770" r="150" fill="#C8F2E0"/>' +
        merekTengah(d, 400, 24, 70, 35, 620, { f: B, s: 38, w: 800, c: prem }, { latar: '#FFFFFF', c: pink }) +
        kotak(140, 124, 520, 520, 52 * r, '#F3C3D1') + kotak(140, 112, 520, 520, 52 * r, '#FFFFFF') + qr(d.kode, 160, 116, 480, { c: prem, r: 40 * r }) +
        stiker(400, 644, 460, 62) + teks(400, 754, AJAK, { f: B, s: 38, w: 800, c: prem, a: 'middle' });
      return kotak(0, 0, 1050, 1480, 0, '#FFF8F0') + '<path d="M0 0H1050V560Q525 700 0 560Z" fill="#FFD6E0"/><circle cx="985" cy="70" r="150" fill="#FFF1B8"/><circle cx="40" cy="470" r="110" fill="#E4D9FF"/>' +
        merekTengah(d, 525, 66, 104, 52, 800, { f: B, s: 54, w: 800, c: prem }, { latar: '#FFFFFF', c: pink }) +
        stiker(525, 276, 700, 100) + kotak(160, 390, 730, 730, 70 * r, '#E9DCE0') + kotak(160, 372, 730, 730, 70 * r, '#FFFFFF') + qr(d.kode, 177, 389, 696, { c: prem, r: 53 * r }) +
        teks(525, 1194, AJAK, { f: B, s: 58, w: 900, c: prem, a: 'middle' }) +
        tigaLangkah(256, { f: B, s: 31, w: 800 }).map(function (m, i) {
          var kx = 60 + i * 316, x = [['#C8F2E0', 'hp'], ['#FFF1B8', 'uang'], ['#E4D9FF', 'sendok']][i];
          return kotak(kx, 1236, 298, 186, 44 * r, x[0]) + ikon(x[1], kx + 119, 1254, 60, prem, 2) + m.baris.map(function (b, j) { return teks(kx + 149, (m.baris.length > 1 ? 1356 : 1374) + j * 36, b, { f: B, s: +m.s.toFixed(1), w: 800, c: prem, a: 'middle' }); }).join('');
        }).join('');
    },

    /* Classic Dining: kertas krem, garis ganda burgundi, baris titik-titik seperti buku menu. */
    classic: function (d, st) {
      var J = d.judul, B = d.badan, tinta = '#2A2118', burgundi = '#7A2E2E', redup = '#6B5A45', krem = '#CDB890';
      var bingkai = function (w, h) { return kotak(0, 0, w, h, 0, '#F7F0E3') + kotak(34, 34, w - 68, h - 68, 0, '', 'stroke="' + burgundi + '" stroke-width="4"') + kotak(46, 46, w - 92, h - 92, 0, '', 'stroke="' + burgundi + '" stroke-width="1.5"'); };
      var bab = function (cx, y, l, s, tep) {
        var o = { f: J, utuh: 1, s: s, w: 700, c: burgundi, a: 'middle' }, m = muat(d.meja, l - 160, o), w = lebar(m.baris[0], Object.assign({}, o, { s: m.s })) / 2 + 28, t = y - m.s * .32;
        return garis(cx - tep, t, cx - w, t, krem, 3) + garis(cx + w, t, cx + tep, t, krem, 3) + teks(cx, y, m.baris[0], Object.assign({}, o, { s: +m.s.toFixed(1) }));
      };
      if (st) return bingkai(800, 800) + tulis(400, 108, d.usaha, 640, { f: J, s: 42, w: 700, c: tinta, a: 'middle' }) + bab(400, 190, 640, 68, 320) +
        kotak(156, 216, 488, 488, 0, '', 'stroke="' + krem + '" stroke-width="3"') + qr(d.kode, 160, 220, 480, { c: '#2A1414', latar: '#FFFCF5' }) + teks(400, 742, AJAK, { f: B, s: 32, w: 600, c: burgundi, a: 'middle', i: 0 });
      return bingkai(1050, 1480) + logo(d, 470, 84, 110, 55, { latar: '#EADFCB', c: burgundi, alas: '#FFFCF5' }) + tulis(525, 262, d.usaha, 840, { f: J, s: 62, w: 700, c: tinta, a: 'middle' }) +
        (d.area ? teks(525, 306, d.area, { f: B, s: 30, c: redup, a: 'middle', i: 1 }) : teks(525, 306, 'Daftar menu', { f: B, s: 30, c: redup, a: 'middle', i: 1 })) +
        garis(96, 334, 954, 334, krem, 2) + garis(96, 342, 954, 342, krem, 2) + bab(525, 450, 858, 98, 429) +
        kotak(219, 486, 612, 612, 0, '', 'stroke="' + krem + '" stroke-width="4"') + qr(d.kode, 225, 492, 600, { c: '#2A1414', latar: '#FFFCF5' }) +
        teks(525, 1176, AJAK, { f: J, s: 54, w: 700, c: burgundi, a: 'middle' }) +
        LANGKAH.map(function (x, i) {
          var y = 1256 + i * 62, o = { f: B, s: 36, w: 600, c: tinta }, l = lebar(x, o);
          return teks(110, y, x, o) + garis(110 + l + 16, y - 4, 900, y - 4, redup, 4, 'stroke-dasharray="0 12" stroke-linecap="round"') + teks(940, y, String(i + 1), { f: B, s: 36, w: 700, c: burgundi, a: 'end' });
        }).join('') + belah(525, 1433, 10, burgundi) + kotak(490, 1425, 22, 16, 0, '#F7F0E3') + kotak(538, 1425, 22, 16, 0, '#F7F0E3');
    },

    /* Grid Commerce: kartu produk marketplace, bar merah, pita kuning, harga merah. */
    grid: function (d, st) {
      var B = d.badan, r = d.tegas ? .4 : 1, merah = '#D32F2F', tinta = '#1E1A17';
      var pita = function (x, y, isi, s) { var o = { f: B, s: s, w: 800, c: '#3E2700' }, w = lebar(isi, o) + s * 1.1; return kotak(x, y, w, s * 1.65, 8 * r, '#FFB300') + teks(x + s * .55, y + s * 1.18, isi, o); };
      if (st) return kotak(0, 0, 800, 800, 0, '#F1F1F1') + kotak(0, 0, 800, 124, 0, merah) + logo(d, 32, 24, 76, 16 * r, { latar: '#FFFFFF', c: merah }) + tulis(126, 76, d.usaha, 640, { f: B, s: 40, w: 800, c: '#FFFFFF' }) +
        kotak(28, 148, 744, 624, 20 * r, '#FFFFFF') + qr(d.kode, 165, 152, 470, { c: '#1A1A1A' }) + tulis(58, 692, d.meja, 560, { f: B, utuh: 1, s: 70, w: 800, c: tinta }) + teks(60, 742, AJAK, { f: B, s: 34, w: 800, c: merah }) +
        kotak(644, 644, 100, 100, 22 * r, merah) + ikon('hp', 666, 666, 56, '#FFFFFF', 2);
      return kotak(0, 0, 1050, 1480, 0, '#F1F1F1') + kotak(0, 0, 1050, 196, 0, merah) + logo(d, 54, 42, 112, 22 * r, { latar: '#FFFFFF', c: merah }) + tulis(192, 100, d.usaha, 800, { f: B, s: 56, w: 800, c: '#FFFFFF' }) + teks(192, 144, 'Pesan dari meja, tanpa antre', { f: B, s: 30, w: 500, c: '#FFE3E3' }) +
        kotak(46, 236, 958, 976, 28 * r, '#FFFFFF') + qr(d.kode, 155, 244, 740, { c: '#1A1A1A' }) + (d.area ? pita(86, 984, d.area, 30) : '') +
        tulis(84, d.area ? 1124 : 1106, d.meja, 720, { f: B, utuh: 1, s: 100, w: 800, c: tinta }) + teks(86, d.area ? 1186 : 1168, AJAK, { f: B, s: 44, w: 800, c: merah }) +
        kotak(826, 1040, 138, 138, 30 * r, merah) + ikon('hp', 857, 1071, 76, '#FFFFFF', 2) +
        tigaLangkah(206, { f: B, s: 30, w: 600 }).map(function (m, i) {
          var x = 46 + i * 326;
          return kotak(x, 1244, 306, 186, 20 * r, '#FFFFFF') + teks(x + 26, 1360, String(i + 1), { f: B, s: 68, w: 800, c: merah }) + m.baris.map(function (b, j) { return teks(x + 86, (m.baris.length > 1 ? 1330 : 1348) + j * 37, b, { f: B, s: +m.s.toFixed(1), w: 600, c: tinta }); }).join('');
        }).join('');
    },

    /* Editorial: putih, garis hitam tebal, angka meja raksasa, tata letak asimetris seperti majalah. */
    editorial: function (d, st) {
      var J = d.judul, B = d.badan, t = '#111111', redup = '#5E5E5A', aks = digelapkan(d.aksen, '#FFFFFF'), p = String(d.meja).match(/^(.*\S)\s+(\d{1,3})$/);
      if (st) { var q1 = 500, e1 = tepi(d.kode, q1);
        return kotak(0, 0, 800, 800, 0, '#FFFFFF') + kotak(50, 44, 700, 12, 0, t) + tulis(50, 102, d.usaha.toUpperCase(), 700, { f: B, s: 25, w: 700, c: aks, sp: 4 }) +
          (p ? tulis(48, 190, p[1], 700, { f: J, utuh: 1, s: 68, w: 700, c: t, sp: -1 }) + tulis(44, 372, p[2], 250, { f: J, utuh: 1, s: 200, w: 700, c: t, sp: -6 }) : tulis(48, 220, d.meja, 700, { f: J, utuh: 1, s: 100, w: 700, c: t, sp: -2 })) +
          qr(d.kode, 750 + e1 - q1, 750 + e1 - q1, q1, { c: t }) + ['Scan', 'untuk', 'pesan'].map(function (x, i) { return teks(50, 656 + i * 46, x, { f: J, s: 46, w: 700, c: t }); }).join('') + kotak(50, 590, 60, 8, 0, d.aksen); }
      var q = 660, e = tepi(d.kode, q), qx = 980 + e - q, qy = 540;
      return kotak(0, 0, 1050, 1480, 0, '#FFFFFF') + kotak(70, 66, 910, 16, 0, t) + tulis(70, 146, d.usaha.toUpperCase(), d.logo ? 760 : 900, { f: B, s: 30, w: 700, c: aks, sp: 6 }) + (d.logo ? logo(d, 870, 110, 110, 0, { latar: '#F0EFEA', c: t }) : '') +
        (p ? tulis(66, 254, p[1], 700, { f: J, utuh: 1, s: 112, w: 700, c: t, sp: -2 }) + tulis(58, 522, p[2], 900, { f: J, utuh: 1, s: 308, w: 700, c: t, sp: -10 }) + (d.area ? teks(980, 520, d.area.toUpperCase(), { f: B, s: 25, w: 700, c: redup, a: 'end', sp: 4 }) : '')
          : tulis(66, 480, d.meja, 780, { f: J, utuh: 1, s: 150, w: 700, c: t, sp: -3, baris: 2, lh: 1 }) + (d.area ? teks(70, 530, d.area.toUpperCase(), { f: B, s: 25, w: 700, c: redup, sp: 4 }) : '')) +
        qr(d.kode, qx, qy, q, { c: t }) +
        ['Scan', 'Pilih', 'Bayar'].map(function (x, i) { var y = 660 + i * 170; return kotak(70, y - 64, 220, i ? 2 : 5, 0, t) + teks(70, y - 24, '0' + (i + 1), { f: B, s: 24, w: 700, c: aks }) + teks(70, y + 36, x, { f: J, s: 56, w: 700, c: t }); }).join('') +
        kotak(70, 1252, 8, 148, 0, d.aksen) + teks(104, 1312, AJAK + '.', { f: J, s: 64, w: 700, c: t, sp: -1 }) + tulis(104, 1380, LANGKAH[1] + ', pesanan diantar.', 870, { f: J, s: 44, w: 400, c: redup, i: 1 });
    }
  };

  /* ------------------------------------------------------------------ dipakai halaman lain */
  function hurufTema(t) { var b = t.font && t.font !== 'inter' && FONT[t.font] ? t.font : (BADAN[t.template] || 'inter'); return { badan: b, judul: JUDUL[t.template] || b }; }
  function data(o) {
    var t = o.tema || {}, h = hurufTema(t);
    return { usaha: String(o.usaha || 'QRder').trim(), meja: String(o.meja || '').trim() || 'Meja', area: String(o.area || '').trim(), logo: o.logo || '', kode: kode(o.url), aksen: /^#[0-9a-f]{6}$/i.test(t.warna_aksen) ? t.warna_aksen : '#F5903D',
      badan: h.badan, judul: h.judul, tegas: t.sudut === 'tegas' };
  }
  /* o = { tema, usaha, logo, meja, area, url, jenis: 'a6'|'stiker' } */
  function svg(o, lain) {
    LANGKAH[1] = CARA[o.cara] || CARA.kasir; // mengikuti pengaturan Bayar Online outlet
    var st = o.jenis === 'stiker', w = st ? 800 : 1050, h = st ? 800 : 1480, f = DESAIN[(o.tema || {}).template] || DESAIN['modern-cafe'];
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="Kartu QR ' + esc(o.meja) + '" ' + (lain || '') + '>' + f(data(o), st) + '</svg>';
  }

  /* Huruf harus siap sebelum digambar, karena ukuran teks dihitung dari lebar hurufnya. */
  function siap(tema) {
    var h = hurufTema(tema || {}), pakai = [h.badan, h.judul].filter(function (x, i, a) { return a.indexOf(x) === i; });
    var muatSemua = pakai.map(function (f) {
      var id = 'font-kartu-' + f, l = document.getElementById(id);
      var ada = l ? Promise.resolve() : new Promise(function (ok) { l = document.createElement('link'); l.id = id; l.rel = 'stylesheet'; l.onload = l.onerror = ok; l.href = 'https://fonts.googleapis.com/css2?family=' + FONT[f][1] + '&display=swap'; document.head.appendChild(l); });
      return ada.then(function () { return Promise.all([300, 400, 500, 600, 700, 800, 900].map(function (w) { return document.fonts.load(w + ' 20px "' + FONT[f][0] + '"').catch(function () { }); }).concat(document.fonts.load('italic 500 20px "' + FONT[f][0] + '"').catch(function () { }))); });
    });
    return Promise.race([Promise.all(muatSemua), new Promise(function (ok) { setTimeout(ok, 4000); })]);
  }

  var simpan = {};
  function keDataUrl(url) {
    if (!url || /^data:/.test(url)) return Promise.resolve(url || '');
    return simpan[url] = simpan[url] || fetch(url, { mode: 'cors', credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); })
      .then(function (b) { return new Promise(function (ok, gagal) { var f = new FileReader(); f.onload = function () { ok(f.result); }; f.onerror = gagal; f.readAsDataURL(b); }); });
  }
  /* CSS huruf dengan isi tertanam: gambar SVG dan halaman cetak tidak bisa memakai huruf milik halaman utama. */
  function cssHuruf(tema) {
    var h = hurufTema(tema || {}), pakai = [h.badan, h.judul].filter(function (x, i, a) { return a.indexOf(x) === i; });
    return Promise.all(pakai.map(function (f) {
      var alamat = 'https://fonts.googleapis.com/css2?family=' + FONT[f][1] + '&display=block';
      return simpan['css-' + f] = simpan['css-' + f] || fetch(alamat).then(function (r) { return r.text(); }).then(function (css) {
        var latin = (css.match(/\/\* latin \*\/\s*@font-face\s*{[^}]*}/g) || css.match(/@font-face\s*{[^}]*}/g) || []).join('\n');
        var url = (latin.match(/https:\/\/[^)'"]+/g) || []).filter(function (x, i, a) { return a.indexOf(x) === i; });
        return Promise.all(url.map(keDataUrl)).then(function (isi) { url.forEach(function (u, i) { latin = latin.split(u).join(isi[i]); }); return latin; });
      }).catch(function () { delete simpan['css-' + f]; return ''; });                                                 // tanpa internet: memakai huruf bawaan perangkat
    })).then(function (x) { return x.join('\n'); });
  }
  /* logo → data URL. Bila server gambar menolak, alamat aslinya dipakai untuk layar & cetak, dan PNG memakai ikon cangkir. */
  function siapkanLogo(url) { return keDataUrl(url).catch(function () { delete simpan[url]; return url; }); }

  function png(o, lebarPx) {
    return Promise.all([siap(o.tema), cssHuruf(o.tema), keDataUrl(o.logo).catch(function () { return ''; })]).then(function (h) {
      var st = o.jenis === 'stiker', w = lebarPx || (st ? 1200 : 1240), t = Math.round(w * (st ? 1 : 1480 / 1050));
      var isi = svg(Object.assign({}, o, { logo: h[2] }), 'width="' + w + '" height="' + t + '"').replace(/(<svg [^>]*>)/, '$1<style>' + h[1].replace(/&/g, '&amp;') + '</style>');
      return new Promise(function (ok, gagal) {
        var g = new Image(), u = URL.createObjectURL(new Blob([isi], { type: 'image/svg+xml' }));
        g.onerror = function () { URL.revokeObjectURL(u); gagal(new Error('Kartu gagal dibuat. Coba lagi, atau pakai tombol Cetak.')); };
        g.onload = function () {
          setTimeout(function () {                                                                                  // beri waktu huruf tertanam diurai
            var c = document.createElement('canvas'); c.width = w; c.height = t; c.getContext('2d').drawImage(g, 0, 0, w, t); URL.revokeObjectURL(u);
            c.toBlob(function (b) { b ? ok(b) : gagal(new Error('Kartu gagal dibuat.')); }, 'image/png');
          }, 120);
        };
        g.src = u;
      });
    });
  }

  /* Susun halaman cetak. tata: a6 = 1 kartu per lembar A6; a4 = 4 kartu per A4; stiker = 6 stiker 8×8 cm per A4. */
  function halaman(kartu, tata) {
    var per = tata === 'a6' ? 1 : tata === 'a4' ? 4 : 6, uk = tata === 'a6' ? ['105mm', '148mm'] : tata === 'a4' ? ['95mm', '133.9mm'] : ['80mm', '80mm'], hal = [];
    for (var i = 0; i < kartu.length; i += per) hal.push(kartu.slice(i, i + per));
    return {
      css: '@page{size:' + (tata === 'a6' ? '105mm 148mm' : 'A4 portrait') + ';margin:0}.hal{box-sizing:border-box;overflow:hidden;break-after:page;' + (tata === 'a6' ? 'width:105mm;height:147.8mm' : 'width:210mm;height:296.5mm;display:grid;grid-template-columns:' + uk[0] + ' ' + uk[0] + ';grid-auto-rows:' + uk[1] + ';gap:8mm;justify-content:center;align-content:' + (tata === 'a4' ? 'center' : 'start;padding-top:20mm')) + '}' +
        '.hal:last-child{break-after:auto}.hal svg{display:block;width:' + uk[0] + ';height:' + uk[1] + '}' + (tata === 'a6' ? '' : '.hal .krt{outline:.2mm dashed #B5B5B5;outline-offset:0}'),
      html: hal.map(function (h) { return '<div class="hal">' + h.map(function (o) { return '<div class="krt">' + svg(Object.assign({}, o, { jenis: tata === 'stiker' ? 'stiker' : 'a6' })) + '</div>'; }).join('') + '</div>'; }).join('')
    };
  }
  function cetak(kartu, tata) { return Promise.all([siap(kartu[0].tema), cssHuruf(kartu[0].tema)]).then(function (h) { var x = halaman(kartu, tata); cetakHalaman(x.html, '', h[1] + x.css); }); }

  W.KartuQR = { svg: svg, siap: siap, png: png, cetak: cetak, halaman: halaman, cssHuruf: cssHuruf, siapkanLogo: siapkanLogo, desain: Object.keys(DESAIN) };
})(window);
