/* QRder — generator QR Code murni (mode byte, koreksi galat M/L/Q/H, versi 1–40, pemilihan mask otomatis).
 * Mengikuti spesifikasi ISO/IEC 18004 (struktur mengacu pustaka QR Code generator karya Project Nayuki, lisensi MIT).
 * Pakai: QRGen.buat('https://…', 'M') → { ukuran, modul(x,y) }; QRGen.svg(teks, px); QRGen.png(teks, px) → dataURL
 */
(function (W) {
  'use strict';
  var ECC = { L: [1, 0], M: [0, 1], Q: [3, 2], H: [2, 3] };            // [bit format, indeks tabel]
  var EC_BLOK = [
    [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30]];
  var JML_BLOK = [
    [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81]];

  function modulMentah(v) {
    var r = (16 * v + 128) * v + 64;
    if (v >= 2) { var n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
    return r;
  }
  function kodeData(v, e) { return Math.floor(modulMentah(v) / 8) - EC_BLOK[e][v] * JML_BLOK[e][v]; }

  /* Reed–Solomon GF(2^8), polinom 0x11D */
  function kali(x, y) { var z = 0; for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 0xff; }
  function pembagi(d) {
    var r = []; for (var i = 0; i < d - 1; i++) r.push(0); r.push(1);
    var akar = 1;
    for (i = 0; i < d; i++) { for (var j = 0; j < r.length; j++) { r[j] = kali(r[j], akar); if (j + 1 < r.length) r[j] ^= r[j + 1]; } akar = kali(akar, 0x02); }
    return r;
  }
  function sisaRS(data, div) {
    var r = div.map(function () { return 0; });
    data.forEach(function (b) { var f = b ^ r.shift(); r.push(0); div.forEach(function (c, i) { r[i] ^= kali(c, f); }); });
    return r;
  }

  function buat(teks, tingkat) {
    tingkat = ECC[tingkat] ? tingkat : 'M';
    var e = ECC[tingkat][1], bitF = ECC[tingkat][0];
    var byte = Array.from(new TextEncoder().encode(String(teks)));
    var v, bitButuh;
    for (v = 1; v <= 40; v++) { bitButuh = 4 + (v < 10 ? 8 : 16) + byte.length * 8; if (bitButuh <= kodeData(v, e) * 8) break; }
    if (v > 40) throw new Error('Teks terlalu panjang untuk QR.');
    /* bitstream */
    var bit = [], tambah = function (val, n) { for (var i = n - 1; i >= 0; i--) bit.push((val >>> i) & 1); };
    tambah(4, 4); tambah(byte.length, v < 10 ? 8 : 16); byte.forEach(function (b) { tambah(b, 8); });
    var kap = kodeData(v, e) * 8;
    tambah(0, Math.min(4, kap - bit.length)); tambah(0, (8 - bit.length % 8) % 8);
    for (var pad = 0xEC; bit.length < kap; pad ^= 0xEC ^ 0x11) tambah(pad, 8);
    var kata = []; for (var i = 0; i < bit.length; i += 8) { var x = 0; for (var j = 0; j < 8; j++) x = (x << 1) | bit[i + j]; kata.push(x); }
    /* blok + EC + selang-seling */
    var nb = JML_BLOK[e][v], ecl = EC_BLOK[e][v], mentah = Math.floor(modulMentah(v) / 8), pendek = nb - mentah % nb, panjangPendek = Math.floor(mentah / nb);
    var div = pembagi(ecl), blok = [], k = 0;
    for (i = 0; i < nb; i++) {
      var dat = kata.slice(k, k + panjangPendek - ecl + (i < pendek ? 0 : 1)); k += dat.length;
      var ec = sisaRS(dat, div); if (i < pendek) dat.push(0);
      blok.push(dat.concat(ec));
    }
    var akhir = [];
    for (i = 0; i < blok[0].length; i++) for (j = 0; j < blok.length; j++) if (i !== panjangPendek - ecl || j >= pendek) akhir.push(blok[j][i]);
    /* matriks */
    var n = v * 4 + 17, M = [], F = [];
    for (i = 0; i < n; i++) { M.push(new Array(n).fill(false)); F.push(new Array(n).fill(false)); }
    var set = function (x, y, d) { M[y][x] = d; F[y][x] = true; };
    for (i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    var finder = function (x, y) { for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) { var d = Math.max(Math.abs(dx), Math.abs(dy)), xx = x + dx, yy = y + dy; if (xx >= 0 && xx < n && yy >= 0 && yy < n) set(xx, yy, d !== 2 && d !== 4); } };
    finder(3, 3); finder(n - 4, 3); finder(3, n - 4);
    var pos = [];
    if (v > 1) { var na = Math.floor(v / 7) + 2, step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (na * 2 - 2)) * 2; pos = [6]; for (var p = v * 4 + 10; pos.length < na; p -= step) pos.splice(1, 0, p); }
    pos.forEach(function (a, ia) { pos.forEach(function (b, ib) { if ((ia === 0 && ib === 0) || (ia === 0 && ib === pos.length - 1) || (ia === pos.length - 1 && ib === 0)) return; for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) set(a + dx, b + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }); });
    var format = function (mask) {
      var d = bitF << 3 | mask, r = d; for (var q = 0; q < 10; q++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      var b = (d << 10 | r) ^ 0x5412;
      for (q = 0; q <= 5; q++) set(8, q, ((b >>> q) & 1) !== 0);
      set(8, 7, ((b >>> 6) & 1) !== 0); set(8, 8, ((b >>> 7) & 1) !== 0); set(7, 8, ((b >>> 8) & 1) !== 0);
      for (q = 9; q < 15; q++) set(14 - q, 8, ((b >>> q) & 1) !== 0);
      for (q = 0; q < 8; q++) set(n - 1 - q, 8, ((b >>> q) & 1) !== 0);
      for (q = 8; q < 15; q++) set(8, n - 15 + q, ((b >>> q) & 1) !== 0);
      set(8, n - 8, true);
    };
    format(0);
    if (v >= 7) {
      var r = v; for (var q = 0; q < 12; q++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
      var vb = v << 12 | r;
      for (q = 0; q < 18; q++) { var bt = ((vb >>> q) & 1) !== 0, a2 = n - 11 + q % 3, b2 = Math.floor(q / 3); set(a2, b2, bt); set(b2, a2, bt); }
    }
    /* isi data zig-zag */
    var ib2 = 0;
    for (var kanan = n - 1; kanan >= 1; kanan -= 2) {
      if (kanan === 6) kanan = 5;
      for (var vert = 0; vert < n; vert++) for (j = 0; j < 2; j++) {
        var xx = kanan - j, naik = ((kanan + 1) & 2) === 0, yy = naik ? n - 1 - vert : vert;
        if (!F[yy][xx] && ib2 < akhir.length * 8) { M[yy][xx] = ((akhir[ib2 >>> 3] >>> (7 - (ib2 & 7))) & 1) !== 0; ib2++; }
      }
    }
    /* mask terbaik */
    var terapkan = function (m) {
      for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
        if (F[y][x]) continue; var inv;
        switch (m) { case 0: inv = (x + y) % 2 === 0; break; case 1: inv = y % 2 === 0; break; case 2: inv = x % 3 === 0; break; case 3: inv = (x + y) % 3 === 0; break;
          case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break; case 5: inv = x * y % 2 + x * y % 3 === 0; break; case 6: inv = (x * y % 2 + x * y % 3) % 2 === 0; break; default: inv = ((x + y) % 2 + x * y % 3) % 2 === 0; }
        if (inv) M[y][x] = !M[y][x];
      }
    };
    var penalti = function () {
      var s = 0, y, x, run, warna, hitam = 0;
      var pola = function (arr) {
        var p = 0, rr = 0, c = false, hist = [0, 0, 0, 0, 0, 0, 0];
        var tambahH = function (len) { if (hist[0] === 0) len += n; hist.pop(); hist.unshift(len); };
        var cek = function () { var nn = hist[1], inti = nn > 0 && hist[2] === nn && hist[3] === nn * 3 && hist[4] === nn && hist[5] === nn; return (inti && hist[0] >= nn * 4 && hist[6] >= nn ? 1 : 0) + (inti && hist[6] >= nn * 4 && hist[0] >= nn ? 1 : 0); };
        for (var i2 = 0; i2 < n; i2++) {
          if (arr[i2] === c) { rr++; if (rr === 5) p += 3; else if (rr > 5) p++; }
          else { tambahH(rr); if (!c) p += cek() * 40; c = arr[i2]; rr = 1; }
        }
        if (c) { tambahH(rr); rr = 0; } tambahH(rr + n); p += cek() * 40;
        return p;
      };
      for (y = 0; y < n; y++) s += pola(M[y]);
      for (x = 0; x < n; x++) s += pola(M.map(function (row) { return row[x]; }));
      for (y = 0; y < n - 1; y++) for (x = 0; x < n - 1; x++) { warna = M[y][x]; if (warna === M[y][x + 1] && warna === M[y + 1][x] && warna === M[y + 1][x + 1]) s += 3; }
      for (y = 0; y < n; y++) for (x = 0; x < n; x++) if (M[y][x]) hitam++;
      var tot = n * n, kk = Math.ceil(Math.abs(hitam * 20 - tot * 10) / tot) - 1;
      return s + kk * 10;
    };
    var terbaik = 0, nilaiMin = Infinity;
    for (var m = 0; m < 8; m++) { terapkan(m); format(m); var pn = penalti(); if (pn < nilaiMin) { nilaiMin = pn; terbaik = m; } terapkan(m); }
    terapkan(terbaik); format(terbaik);
    return { ukuran: n, versi: v, mask: terbaik, matriks: M, modul: function (x, y) { return x >= 0 && x < n && y >= 0 && y < n && M[y][x]; } };
  }

  function svg(teks, px, o) {
    o = o || {}; var q = buat(teks, o.tingkat || 'M'), n = q.ukuran, b = o.batas === undefined ? 2 : o.batas, d = '';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (q.matriks[y][x]) d += 'M' + (x + b) + ',' + (y + b) + 'h1v1h-1z';
    var s = n + b * 2;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + s + ' ' + s + '" width="' + (px || 160) + '" height="' + (px || 160) + '" shape-rendering="crispEdges" role="img" aria-label="Kode QR"><rect width="100%" height="100%" fill="' + (o.latar || '#fff') + '"/><path d="' + d + '" fill="' + (o.warna || '#000') + '"/></svg>';
  }
  function png(teks, px, o) {
    o = o || {}; var q = buat(teks, o.tingkat || 'M'), n = q.ukuran, b = 2, s = n + b * 2, c = document.createElement('canvas'), skala = Math.max(1, Math.floor((px || 600) / s));
    c.width = c.height = s * skala; var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = o.warna || '#000';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (q.matriks[y][x]) g.fillRect((x + b) * skala, (y + b) * skala, skala, skala);
    return c.toDataURL('image/png');
  }
  W.QRGen = { buat: buat, svg: svg, png: png };
})(typeof window !== 'undefined' ? window : globalThis);
