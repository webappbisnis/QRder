/* QRder — MODE DEMO: adaptor QR.env di browser (gas-scale-turbo2 §3.11). Logika bisnis yang sama persis dengan server GAS,
 * data disimpan di localStorage perangkat ini. Dipakai saat GAS_URL kosong, untuk mencoba aplikasi tanpa deploy.
 * Akun demo: superadmin / demo12345 · owner / demo12345 · kasir / PIN 123456 · dapur / PIN 123456
 */
(function (W) {
  'use strict';
  var KUNCI = 'qrder-demo-v1';
  var S = null;                 // { tabel:{ 'M|Outlet':[…], '<ss>|Pesanan':[…] }, props:{}, versi:{} }
  var cache = {}, idx = {}, cur = null, dalamKunci = false;

  /* ---------------- SHA-256 & HMAC murni (sinkron) */
  var K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  function sha256(bytes) {
    var h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var l = bytes.length, n = ((l + 9 + 63) >> 6) << 6, m = new Uint8Array(n); m.set(bytes); m[l] = 0x80;
    var bits = l * 8; for (var i = 0; i < 8; i++) m[n - 1 - i] = (bits / Math.pow(2, 8 * i)) & 0xff;
    var w = new Int32Array(64);
    for (var o = 0; o < n; o += 64) {
      for (var t = 0; t < 16; t++) w[t] = (m[o + t * 4] << 24) | (m[o + t * 4 + 1] << 16) | (m[o + t * 4 + 2] << 8) | m[o + t * 4 + 3];
      for (t = 16; t < 64; t++) {
        var a0 = w[t - 15], a1 = w[t - 2];
        var s0 = ((a0 >>> 7) | (a0 << 25)) ^ ((a0 >>> 18) | (a0 << 14)) ^ (a0 >>> 3), s1 = ((a1 >>> 17) | (a1 << 15)) ^ ((a1 >>> 19) | (a1 << 13)) ^ (a1 >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
      }
      var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
      for (t = 0; t < 64; t++) {
        var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7)), ch = (e & f) ^ (~e & g);
        var t1 = (hh + S1 + ch + K[t] + w[t]) | 0, S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10)), mj = (a & b) ^ (a & c) ^ (b & c), t2 = (S0 + mj) | 0;
        hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h[0] = (h[0] + a) | 0; h[1] = (h[1] + b) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0; h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0; h[6] = (h[6] + g) | 0; h[7] = (h[7] + hh) | 0;
    }
    var out = new Uint8Array(32); for (i = 0; i < 8; i++) { out[i * 4] = h[i] >>> 24; out[i * 4 + 1] = (h[i] >>> 16) & 255; out[i * 4 + 2] = (h[i] >>> 8) & 255; out[i * 4 + 3] = h[i] & 255; }
    return out;
  }
  var enc = new TextEncoder();
  function hmac(key, msg) {
    var k = enc.encode(key); if (k.length > 64) k = sha256(k);
    var kp = new Uint8Array(64); kp.set(k);
    var ip = new Uint8Array(64), op = new Uint8Array(64); for (var i = 0; i < 64; i++) { ip[i] = kp[i] ^ 0x36; op[i] = kp[i] ^ 0x5c; }
    var mb = enc.encode(msg), a = new Uint8Array(64 + mb.length); a.set(ip); a.set(mb, 64);
    var ih = sha256(a), b = new Uint8Array(96); b.set(op); b.set(ih, 64);
    return sha256(b);
  }
  function b64(bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s); }
  function b64url(bytes) { return b64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function hex(bytes) { return Array.prototype.map.call(bytes, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function acak(n) { var h = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789', a = new Uint8Array(n), s = ''; crypto.getRandomValues(a); for (var i = 0; i < n; i++) s += h[a[i] % h.length]; return s; }

  /* ---------------- penyimpanan */
  function muatStore() { try { S = JSON.parse(localStorage.getItem(KUNCI) || 'null'); } catch (e) { S = null; } }
  function tulisStore() {
    try { localStorage.setItem(KUNCI, JSON.stringify(S)); }
    catch (e) { if (W.toast) toast('Penyimpanan demo di browser penuh. Klik "Reset demo" bila perlu.', 'warn', 6000); }
  }
  var simpanStore = debounce(tulisStore, 400);
  W.addEventListener('pagehide', function () { if (S && S.tabel) tulisStore(); });          // berpindah ke halaman bayar sebelum 400 ms: jangan sampai ada yang hilang
  function kunciTab(t) { var ns = QR.tabelMaster(t) ? 'M' : cur; if (!ns) throw new Error('Outlet belum dipilih (' + t + ')'); return ns + '|' + t; }
  function tab(t) { var k = kunciTab(t); return S.tabel[k] || (S.tabel[k] = []); }
  function naik(t) { var k = kunciTab(t); S.versi[k] = Math.random().toString(36).slice(2, 10); delete idx[k]; simpanStore(); }
  function indeks(t) {
    var k = kunciTab(t); if (idx[k]) return idx[k];
    var pk = QR.SKEMA[t].pk, m = {}; tab(t).forEach(function (r, i) { if (!r.__kosong) m[String(r[pk])] = i; }); idx[k] = m; return m;
  }
  function salinObj(o) { var x = {}; Object.keys(o).forEach(function (k) { x[k] = o[k]; }); return x; }

  var db = {
    outlet: function (o) { cur = o ? String(o.spreadsheet_id) : null; },
    all: function (t) { return tab(t).filter(function (r) { return !r.__kosong; }); },
    get: function (t, id) { var i = indeks(t)[String(id)]; return i === undefined ? null : tab(t)[i]; },
    insert: function (t, rows) { var a = tab(t); rows.forEach(function (r) { a.push(salinObj(r)); }); naik(t); },
    update: function (t, id, patch) {
      var i = indeks(t)[String(id)]; if (i === undefined) throw new Error('Baris ' + id + ' tidak ada di ' + t);
      var r = tab(t)[i]; Object.keys(patch).forEach(function (k) { r[k] = patch[k]; }); naik(t);
    },
    remove: function (t, id) { var i = indeks(t)[String(id)]; if (i === undefined) return; tab(t)[i] = { __kosong: true }; naik(t); },
    replaceAll: function (t, rows) { S.tabel[kunciTab(t)] = rows.map(salinObj); naik(t); },
    append: function (t, rows) { var a = tab(t); rows.forEach(function (r) { a.push(salinObj(r)); }); naik(t); },
    rentang: function (t, dari, sampai) { return tab(t).filter(function (r) { var v = String(r.tanggal || '').slice(0, 10); return v >= dari && v <= sampai; }); },
    versi: function (t) { return S.versi[kunciTab(t)] || '0'; }
  };

  /* ---------------- AI simulasi (tanpa internet) */
  var aiDemo = {
    daftarModel: function (d) {
      if (!/DEMO|VALID/.test(d.key)) return { ok: false, status: 401, pesan: 'Invalid API Key', models: [] };
      return { ok: true, status: 200, models: { groq: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'], gemini: ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-flash-latest'],
        openrouter: ['openrouter/free', 'google/gemma-4-31b-it:free', 'openai/gpt-oss-120b'], mistral: ['ministral-8b-latest', 'mistral-small-latest'] }[d.id].map(function (m) { return { id: m, gratis: /free$/.test(m) }; }) };
    },
    tanya: function (o) {
      var prod = [], kat = {}, d = o.daftar[0], ms = { groq: 600, gemini: 1400, openrouter: 2600, mistral: 1100 }[d.id] + Math.round(Math.random() * 200);
      if (d.id === 'mistral') return { ok: false, percobaan: [{ id: d.id, model: d.model, ok: false, jenis: 'kunci', status: 402, pesan: 'HTTP 402: Payment required', ms: 90 }] };
      String(o.system).split('\n').forEach(function (b) {
        var x = b.split('|'); if (x.length < 7 || !/^PRD-/.test(x[0])) return;
        kat[x[2]] = x[2];
        prod.push({ id: x[0], nama: x[1], kat: x[2], harga: +x[3], desk: x[4], label: x[5].split(',').filter(Boolean), tag: x[6].split(',').filter(Boolean), status: 'aktif' });
      });
      var c = QR.aiCadangan.jalankan({ produk: prod, kategori: Object.keys(kat).map(function (k) { return { id: k, nama: k }; }) }, o.teks, {});
      c.rekomendasi.forEach(function (r) { var p = prod.filter(function (x) { return x.id === r.id_produk; })[0]; if (p && p.desk) r.alasan = (r.alasan.replace(/\.$/, '') + ' — ' + p.desk.split('.')[0].toLowerCase() + '.').slice(0, 140); });
      if (!c.di_luar_topik) c.pesan_pembuka = c.pesan_pembuka.replace('Ini pilihan yang paling cocok dengan keinginanmu:', 'Siap! Ini yang paling pas buat kamu:');
      return { ok: true, json: c, id: d.id, model: d.model + ' (demo)', ms: ms, percobaan: [{ id: d.id, model: d.model, ok: true, status: 200, ms: ms }] };
    }
  };

  /* ---------------- payment gateway simulasi: "halaman bayar"-nya adalah layar pilihan di halaman ini juga (lihat halamanBayar) */
  function alamatApp() { return location.origin + location.pathname.replace(/[^/]*$/, ''); }
  var bayarDemo = {
    buat: function (d) { S.gerbang = S.gerbang || {}; S.gerbang[d.id] = { jumlah: d.jumlah, st: 'tunggu', kembali: d.kembali }; simpanStore(); return { ok: true, url: d.kembali.replace(/&bayar=.*$/, '') + '&demo_bayar=' + encodeURIComponent(d.id), id_luar: 'demo-' + d.id }; },
    cek: function (daftar) { return daftar.map(function (d) { var g = (S.gerbang || {})[d.id]; return g ? { ok: true, status: g.st, jumlah: g.jumlah, kanal: 'qris' } : { ok: true, status: 'gagal' }; }); },
    batal: function (d) { var g = (S.gerbang || {})[d.id]; if (!g || g.st === 'lunas') return { ok: false }; g.st = 'gagal'; simpanStore(); return { ok: true }; },
    uji: function (d) { return { ok: true, mode: /^SB-|development|DEMO/.test(d.key) ? 'uji' : 'produksi' }; }
  };
  function halamanBayar() {
    var id = new URLSearchParams(location.search).get('demo_bayar'), g = id && (S.gerbang || {})[id]; if (!g) return true;
    return new Promise(function () {                                   // halaman berpindah setelah memilih, jadi janji ini tidak pernah selesai
      var el = document.createElement('div'); el.className = 'lapis';
      el.innerHTML = '<div class="modal sempit" role="dialog" aria-modal="true" aria-label="Simulasi halaman bayar"><div class="modal-b"><div class="col" style="gap:14px;text-align:center;align-items:center;padding:8px 0"><span class="badge bd-warn">Simulasi</span><h2>Halaman bayar payment gateway</h2><div class="tnum" style="font-size:34px;font-weight:800">' + rp(g.jumlah) + '</div><p class="muted kecil">Di aplikasi sungguhan, di sini tampil halaman Midtrans atau Xendit milik outlet.</p></div></div>' +
        '<div class="modal-f"><button class="btn btn-secondary" data-d="batal">Kembali tanpa bayar</button><button class="btn btn-primary" data-d="lunas">Bayar</button></div></div>';
      document.body.appendChild(el);
      el.onclick = function (e) { var t = e.target.closest('[data-d]'); if (!t) return; if (t.getAttribute('data-d') === 'lunas' && g.st === 'tunggu') { g.st = 'lunas'; simpanStore(); } location.replace(g.kembali); };
    });
  }

  function pasangEnv() {
    var secret = S.props.SESSION_SECRET;
    QR.env = {
      _demo: true, db: db,
      now: function () { return new Date(); },
      uuid: function () { return crypto.randomUUID ? crypto.randomUUID() : uid(); },
      acak: acak,
      hmac: function (s) { return b64url(hmac(secret, String(s))); },
      sha256: function (s) { return hex(sha256(enc.encode(String(s)))); },
      hashSandi: function (p, salt) { var h = String(p); for (var i = 0; i < 20; i++) h = b64(hmac(salt, h + salt)); return h; },
      b64e: function (s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
      b64d: function (s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return decodeURIComponent(escape(atob(s))); },
      prop: function (k) { return S.props[k] || ''; },
      setProp: function (k, v) { S.props[k] = String(v); simpanStore(); },
      delProp: function (k) { delete S.props[k]; simpanStore(); },
      cache: {
        get: function (k) { var x = cache[k]; if (!x || x.exp < Date.now()) return null; return x.v; },
        put: function (k, v, ttl) { cache[k] = { v: String(v), exp: Date.now() + (ttl || 600) * 1000 }; },
        getJSON: function (k) { var x = cache[k]; if (!x || x.exp < Date.now()) return null; return JSON.parse(x.v); },
        putJSON: function (k, v, ttl) { cache[k] = { v: JSON.stringify(v), exp: Date.now() + (ttl || 600) * 1000 }; return true; }
      },
      kunci: function (fn) {
        if (dalamKunci) return fn();
        var snap = JSON.stringify({ t: S.tabel, v: S.versi }); dalamKunci = true;
        try { return fn(); }
        catch (e) { var x = JSON.parse(snap); S.tabel = x.t; S.versi = x.v; idx = {}; throw e; }   // gagal = tidak ada yang tertulis
        finally { dalamKunci = false; }
      },
      berkas: { simpan: function (o) { return 'data:' + (o.mime || 'image/jpeg') + ';base64,' + String(o.base64).replace(/^data:[^,]+,/, ''); }, url: function (id) { return id; }, dataUrl: function (id) { return id; } },
      ai: aiDemo, bayar: bayarDemo,
      wa: { kirim: function (o) { console.info('[demo] WA ke ' + o.target + ':\n' + o.pesan); return { ok: true, id: 'demo-' + acak(6) }; } },
      outletBaru: function () { return { spreadsheet_id: 'demo-' + acak(8), folder_id: 'demo-folder' }; },
      salinOutlet: function () { },
      kosongkanLog: function (o, batas) {
        var a = String(o.spreadsheet_id) + '|', mt = S.tabel[a + 'MutasiStok'] || [];
        ['ArsipPesanan', 'ArsipDetail', 'LogAI', 'LogAktivitas'].forEach(function (t) { S.tabel[a + t] = []; });
        S.tabel[a + 'MutasiStok'] = mt.filter(function (m) { return m.referensi !== 'hapus-data' && !((m.jenis === 'penjualan' || m.jenis === 'void') && String(m.waktu) <= batas); });
        simpanStore();
      },
      hapusOutlet: function (o) {
        var awalan = String(o.spreadsheet_id) + '|'; if (awalan === '|') return;
        [S.tabel, S.versi, idx].forEach(function (x) { Object.keys(x).forEach(function (k) { if (k.indexOf(awalan) === 0) delete x[k]; }); }); simpanStore();
      },
      log: function (s) { console.warn(s); }
    };
  }

  /* ---------------- data contoh: 30 hari transaksi + pesanan hari ini */
  function seed() {
    S = { tabel: {}, props: { SESSION_SECRET: acak(48) }, versi: {}, dibuat: Date.now() };
    pasangEnv();
    var ctx = QR.ctxSistem(), h = QR.auth.buatHash('demo12345');
    ctx.kunci(function () {
      ctx.db.insert('Admin', [{ id_admin: 'ADM-001', nama: 'Tim QRder', username: 'superadmin', hash: h.hash, salt: h.salt, aktif: 'Y', gagal_login: 0, terkunci_sampai: '', login_terakhir: '' }]);
      ctx.db.insert('PengaturanSistem', [{ kunci: 'harga_langganan', nilai: 299000 }, { kunci: 'masa_coba_hari', nilai: 14 },
        { kunci: 'info_pembayaran', nilai: 'Silakan transfer sesuai jumlah tagihan ke salah satu tujuan di bawah (contoh data demo), lalu unggah bukti transfer.' },
        { kunci: 'tujuan_pembayaran', nilai: JSON.stringify([{ jenis: 'bank', penyedia: 'BCA', nomor: '1234567890', atas_nama: 'PT QRder Indonesia' }, { jenis: 'ewallet', penyedia: 'DANA', nomor: '081234567890', atas_nama: 'QRder Official' }]) }]);
    });
    ctx.u = { u: 'ADM-001', r: 'superadmin', o: '', n: 'Tim QRder' };
    var o = QR.A['admin.outletCreate'].fn(ctx, { nama: 'Kopi Senja', alamat: 'Jl. Senja No. 5, Bandung', telepon: '0812-3456-7890', nama_owner: 'Rina (Owner)', username_owner: 'owner', sandi: 'demo12345', contoh: true });
    var row = ctx.db.get('Outlet', o.id); QR.outlet.pakai(ctx, row);
    var hari = QR.hariIni(ctx);
    ctx.kunci(function () {
      ctx.db.update('Outlet', o.id, { masa_coba_sampai: QR.t.tambahHari(hari, 8), aktif_sampai: QR.t.tambahHari(hari, 8), dibuat_pada: QR.t.tambahHari(hari, -40) + ' 09:00:00' });
      ctx.u = { u: 'USR-001', r: 'owner', o: o.id, n: 'Rina (Owner)' };
      [['Andi (Kasir)', 'kasir', 'kasir'], ['Dapur Utama', 'dapur', 'dapur']].forEach(function (x, i) {
        var hp = QR.auth.buatHash('123456'), id = 'USR-00' + (i + 2);
        ctx.db.insert('Pengguna', [{ id_pengguna: id, nama: x[0], username: x[1], peran: x[2], hash: hp.hash, salt: hp.salt, aktif: 'Y', gagal_login: 0, terkunci_sampai: '', login_terakhir: '' }]);
        ctx.db.insert('IndeksPengguna', [{ username: x[1], id_outlet: o.id, id_pengguna: id, peran: x[2] }]);
      });
      QR.env.setProp('GROQ_API_KEY_' + o.id, 'gsk_DEMO_simulasi_tanpa_internet_0000'); QR.env.setProp('GEMINI_API_KEY_' + o.id, 'AIzaDEMO_simulasi_tanpa_internet_0000');
      QR.env.setProp('PINOWNER_' + o.id, (function () { var s = 'salt-demo'; return s + ':' + QR.auth.hash('777777', s); })());
      QR.env.setProp('PGKEY_' + o.id, 'SB-Mid-server-DEMO-simulasi-0000'); ctx.db.insert('PengaturanSistem', [{ kunci: 'slug:kopi-senja', nilai: o.id }]);
      QR.simpanSet(ctx, { bayar_online: 'Y', bayar_kasir: 'Y', bayar_penyedia: 'midtrans', bayar_mode: 'uji', bayar_pernah: 'Y', alamat_app: alamatApp(), link_menu: 'kopi-senja', link_menu_aktif: 'Y', ai_aktif: 'Y', ai_nama: 'Asisten Kopi Senja', ppn_persen: 11, service_persen: 5, arsip_terakhir: QR.t.tambahHari(hari, -30),
        ai_produk_prioritas: '["PRD-0002"]', struk_header: 'Wi-Fi: KopiSenja / senja123', struk_footer: 'Terima kasih! Sampai jumpa lagi.' });
      riwayatContoh(ctx, hari);
    });
    pesananHariIni(ctx);
    simpanStore();
  }
  function pilih(a) { return a[Math.floor(Math.random() * a.length)]; }
  function riwayatContoh(ctx, hari) {
    var kat = QR.menu.katalog(ctx, { staf: true, hpp: true }), z = QR.zona(ctx), aturan = QR.menu.aturan(QR.set(ctx));
    var prod = kat.produk, bobot = { 'PRD-0002': 6, 'PRD-0001': 5, 'PRD-0005': 4, 'PRD-0009': 4, 'PRD-0003': 3, 'PRD-0012': 3, 'PRD-0006': 3, 'PRD-0004': 2, 'PRD-0013': 3, 'PRD-0007': 2, 'PRD-0010': 2, 'PRD-0015': 2, 'PRD-0011': 1, 'PRD-0014': 2, 'PRD-0008': 1, 'PRD-0016': 0 };
    var kolam = []; prod.forEach(function (p) { for (var i = 0; i < (bobot[p.id] === undefined ? 1 : bobot[p.id]); i++) kolam.push(p); });
    var jamB = [7, 8, 8, 9, 10, 11, 12, 12, 12, 13, 13, 14, 15, 15, 16, 16, 17, 17, 18, 19, 19, 20, 20, 21];
    var ps = [], dt = [], ai = [];
    for (var d = 30; d >= 1; d--) {
      var tgl = QR.t.tambahHari(hari, -d), wk = QR.t.dow(tgl) >= 4, n = 14 + Math.floor(Math.random() * 14) + (wk ? 10 : 0), yy = tgl.slice(2).replace(/-/g, '');
      for (var i = 1; i <= n; i++) {
        var j = pilih(jamB), m = Math.floor(Math.random() * 60), masuk = tgl + ' ' + ('0' + j).slice(-2) + ':' + ('0' + m).slice(-2) + ':00';
        var id = 'PSN-' + yy + '-' + ('000' + i).slice(-4), baris = [], jml = 1 + Math.floor(Math.random() * 3);
        for (var b = 0; b < jml; b++) { var p = pilih(kolam); try { var x = QR.harga.baris(kat, { id_produk: p.id, qty: Math.random() < .2 ? 2 : 1, opsi: QR.harga.opsiBawaan(kat, p), sumber: Math.random() < .05 ? 'ai' : 'menu' }, tgl); x.hpp_satuan = p.hpp; baris.push(x); } catch (e) { } }
        if (!baris.length) continue;
        var sub = baris.reduce(function (s, x) { return s + x.subtotal; }, 0), t = QR.harga.total(sub, aturan, 0), r = Math.random();
        var st = r < .04 ? 'batal' : r < .08 ? 'kedaluwarsa' : 'diantar', ms = QR.t.ms(masuk, z), met = pilih(['qris', 'qris', 'qris', 'tunai', 'tunai', 'edc']);
        var row = { id_pesanan: id, tanggal: tgl, no_pesanan: ('00' + i).slice(-3), id_meja: 'MJ-00' + (1 + Math.floor(Math.random() * 6)), nama_meja: 'Meja 0' + (1 + Math.floor(Math.random() * 6)),
          jenis: Math.random() < .2 ? 'take_away' : 'dine_in', sumber: Math.random() < .85 ? 'qr' : 'kasir', nama_pelanggan: pilih(['Rina', 'Dimas', 'Bu Ratna', 'Andre', 'Sinta', 'Pak Joko', 'Maya', 'Fajar']), status: st, waktu_masuk: masuk,
          waktu_bayar: st === 'diantar' ? QR.t.str(ms + 180000, z) : '', waktu_proses: st === 'diantar' ? QR.t.str(ms + 300000, z) : '', waktu_siap: st === 'diantar' ? QR.t.str(ms + 720000, z) : '',
          waktu_selesai: QR.t.str(ms + 900000, z), subtotal: t.subtotal, diskon: 0, alasan_diskon: '', ppn: t.ppn, service: t.service, total: t.total,
          metode_bayar: st === 'diantar' ? met : '', uang_diterima: st === 'diantar' ? t.total : '', kembalian: 0, no_referensi: '', id_kasir: 'USR-002', nama_kasir: 'Andi (Kasir)',
          catatan_pesanan: '', revisi: 0, alasan_batal: st === 'batal' ? 'Pelanggan batal' : st === 'kedaluwarsa' ? 'Belum dibayar dalam 30 menit' : '', jumlah_cetak: st === 'diantar' ? 1 : 0, kunci_idem: '' };
        ps.push(row);
        baris.forEach(function (x, k) { dt.push(QR.pesanan.barisDetail(row, x, k + 1)); });
      }
      for (var a = 0; a < 3 + Math.floor(Math.random() * 6); a++) ai.push({ waktu: tgl + ' 13:00:00', tanggal: tgl, id_meja: 'MJ-005', teks: pilih(['lagi galau pengen yang manis', 'capek pengen yang dingin', 'budget 30rb', 'bukan kopi tapi creamy']), hasil: '[]', sumber: pilih(['ai', 'cache', 'ai']), model: 'gemini-pro-latest (demo)', durasi_ms: 2100, status: 'ok' });
    }
    ctx.db.append('ArsipPesanan', ps); ctx.db.append('ArsipDetail', dt); ctx.db.append('LogAI', ai);
  }
  var NAMA_DEMO = { 'MJ-001': 'Dimas', 'MJ-002': 'Sinta', 'MJ-003': 'Bu Ratna', 'MJ-004': 'Andre', 'MJ-005': 'Maya' };
  function pesananHariIni(ctx) {
    var meja = ctx.db.all('Meja'), now = ctx.now(), z = QR.zona(ctx);
    var buat = function (mj, items, menitLalu, status) {
      ctx.kunci(function () {
        var baris = QR.pesanan.hitungBaris(ctx, items);
        var r = QR.pesanan.simpan(ctx, { meja: mj, jenis: 'dine_in', sumber: 'qr', nama: mj.id_meja in NAMA_DEMO ? NAMA_DEMO[mj.id_meja] : 'Rina', catatan: '', baris: baris, kunci: 'demo-' + uid() });
        var t = now - menitLalu * 60000, patch = { waktu_masuk: QR.t.str(t, z) };
        if (status !== 'menunggu_bayar') { patch.status = status; patch.waktu_bayar = QR.t.str(t + 120000, z); patch.metode_bayar = 'qris'; patch.uang_diterima = r.total; patch.kembalian = 0; patch.id_kasir = 'USR-002'; patch.nama_kasir = 'Andi (Kasir)'; patch.jumlah_cetak = 1; }
        if (status === 'diproses' || status === 'siap') patch.waktu_proses = QR.t.str(t + 240000, z);
        if (status === 'siap') patch.waktu_siap = QR.t.str(t + 600000, z);
        ctx.db.update('Pesanan', r.id_pesanan, patch);
      });
    };
    buat(meja[0], [{ id_produk: 'PRD-0002', qty: 2, opsi: ['OPS-0001'] }, { id_produk: 'PRD-0012', qty: 1, opsi: [] }], 14, 'siap');
    buat(meja[2], [{ id_produk: 'PRD-0009', qty: 1, opsi: ['OPS-0012'], catatan: 'Telur setengah matang' }, { id_produk: 'PRD-0006', qty: 1, opsi: ['OPS-0006'] }], 9, 'diproses');
    buat(meja[3], [{ id_produk: 'PRD-0001', qty: 1, opsi: ['OPS-0002', 'OPS-0003', 'OPS-0009'], catatan: 'Tanpa es' }], 5, 'lunas');
    buat(meja[4], [{ id_produk: 'PRD-0005', qty: 1, opsi: ['OPS-0001', 'OPS-0003'] }, { id_produk: 'PRD-0013', qty: 1, opsi: [] }], 3, 'menunggu_bayar');
    buat(meja[1], [{ id_produk: 'PRD-0004', qty: 2, opsi: ['OPS-0001', 'OPS-0004'] }], 1, 'menunggu_bayar');
  }

  /* ---------------- doPost versi demo (batch, _sesudah, ms) */
  function jalankan(req) { var r = QR.jalankan(req); return JSON.parse(JSON.stringify(r)); }
  function post(req) {
    var t0 = performance.now(), res;
    if (req.action === 'batch') {
      res = { ok: true, data: ((req.payload && req.payload.calls) || []).slice(0, 10).map(function (c) {
        var a = QR.A[c.action]; if (!a || a.tulis) return { ok: false, error: { code: 'VALIDATION', message: 'Batch hanya untuk aksi baca.' } };
        return jalankan({ action: c.action, token: req.token, payload: c.payload || {} });
      }) };
    } else {
      var sesudah = req.payload && req.payload._sesudah; if (sesudah) delete req.payload._sesudah;
      res = jalankan(req);
      if (res.ok && sesudah) {
        var token = res.tokenBaru || (res.data && res.data.token) || req.token;
        res.sesudah = sesudah.slice(0, 6).map(function (c) { var a = QR.A[c[0]]; return !a || a.tulis ? { ok: false, error: { code: 'VALIDATION', message: '_sesudah hanya baca.' } } : jalankan({ action: c[0], token: token, payload: c[1] || {} }); });
      }
    }
    res.ms = Math.round(performance.now() - t0); res.v = QR.VERSI + '-demo';
    var lat = req.action === 'ai.recommend' || req.action === 'ai.test' ? 900 + Math.random() * 700 : 84 + Math.random() * 56;
    return jeda(lat).then(function () { return res; });
  }

  W.QRDemo = {
    siap: function () {
      muatStore();
      if (!S || !S.tabel || S.versiDemo !== 4) { seed(); S.versiDemo = 4; simpanStore(); }
      else pasangEnv();
      return halamanBayar();
    },
    post: post,
    reset: function () { localStorage.removeItem(KUNCI); cache = {}; idx = {}; S = null; W.QRDemo.siap(); },
    info: function () {
      return (S.tabel['M|Outlet'] || []).filter(function (o) { return !o.__kosong; }).map(function (o) {
        return { id: o.id_outlet, nama: o.nama, meja: (S.tabel[o.spreadsheet_id + '|Meja'] || []).filter(function (m) { return !m.__kosong && m.aktif === 'Y'; }).map(function (m) { return { nama: m.nama, token: m.token }; }) };
      });
    }
  };
})(window);
