/* QRder — klien REST API + lapisan data (gas-scale-turbo2 §4.1–4.3).
 * POST text/plain (tanpa preflight CORS) · batas waktu · ulang otomatis hanya untuk BACA & SERVER_BUSY ·
 * cache SWR 30 dtk · dedupe permintaan identik · gabung baca pada tik yang sama menjadi 1 batch · _sesudah untuk tulis+baca.
 * Server: API_URL (Supabase) bila diisi, selain itu GAS_URL (Apps Script). Kontraknya sama persis, jadi pindah atau kembali cukup lewat config.js.
 * Mode demo (keduanya kosong): permintaan dijalankan oleh logika yang sama di browser (js/demo.js).
 */
(function (W) {
  'use strict';
  var CFG = W.QRDER_CONFIG || {};
  var ALAMAT = String(CFG.API_URL || CFG.GAS_URL || '').trim();
  W.MODE_DEMO = !ALAMAT;
  W.SERVER_SUPABASE = !!ALAMAT && !/script\.google\.com|\/exec(\?|$)/.test(ALAMAT);
  var BACA = {};
  W.aksiBaca = function (d) { d.split(/\s+/).forEach(function (a) { if (a) BACA[a] = 1; }); };
  aksiBaca('ping menu.get order.status auth.boot ops.poll order.get orders.history user.list product.list category.list addon.list table.list theme.get settings.get ' +
    'dash.data report.data stock.history ai.settings.get sub.status billing.receipt kwitansi.verify admin.outlets admin.outletDetail billing.list billing.pending billing.proof discount.list menu.preview menu.publik pay.config pay.check pay.sweep');

  function ApiError(code, message, fields) { this.code = code || 'SERVER'; this.message = message || 'Terjadi kesalahan.'; this.fields = fields || null; }
  ApiError.prototype = Object.create(Error.prototype);
  W.ApiError = ApiError;

  W.API = {
    url: ALAMAT, token: '', putus: false, lastMs: 0,
    panggil: function (action, payload, o) {
      o = o || {};
      var self = this, req = { action: action, token: o.tanpaToken ? '' : this.token, payload: payload || {} };
      if (o.sesudah) req.payload._sesudah = o.sesudah;
      if (!o.diam) Muat.mulai();
      return this._kirim(req, o, 0).then(function (res) {
        if (!o.diam) Muat.selesai();
        if (res.tokenBaru) { self.token = res.tokenBaru; Sesi.simpanToken(res.tokenBaru); }
        if (res.ms != null) self.lastMs = res.ms;
        if (res.rt && W.Kabar) { Kabar.atur(res.rt); if (Sesi.me || action === 'auth.login') Kabar.simpan(res.rt); }
        if (!res.ok) {
          var er = res.error || {};
          if (er.code === 'AUTH_REQUIRED' && action !== 'auth.login' && !o.tanpaToken) Sesi.berakhir(er.message);
          throw new ApiError(er.code, er.message, er.fields);
        }
        if (!BACA[action] && action !== 'batch') Data.setelahTulis(o.sesudah, res.sesudah);
        return o.lengkap ? res : res.data;
      }, function (err) {
        if (!o.diam) Muat.selesai();
        throw err instanceof ApiError ? err : new ApiError('JARINGAN', (err && err.message) || 'Koneksi gagal.');
      });
    },
    _kirim: function (req, o, coba) {
      var self = this, bolehUlang = BACA[req.action] || req.action === 'batch';
      var janji;
      if (W.MODE_DEMO) janji = W.muatDemo().then(function () { return QRDemo.post(req); });
      else {
        var ctrl = W.AbortController ? new AbortController() : null;
        var batas = setTimeout(function () { if (ctrl) ctrl.abort(); }, o.batasMs || 45000);
        janji = fetch(ALAMAT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(req), redirect: 'follow', signal: ctrl ? ctrl.signal : undefined })
          .then(function (r) { clearTimeout(batas); if (!r.ok) { if (r.status === 401) self.alasan = 'jwt'; throw new Error('HTTP ' + r.status); } self.alasan = ''; return r.text(); }, function (e) { clearTimeout(batas); throw e; })
          .then(function (t) { try { return JSON.parse(t); } catch (e) { throw new Error('Server membalas tidak valid. Periksa alamat server di js/config.js.'); } });
      }
      return janji.then(function (res) {
        self.putus = false; W.dispatchEvent(new Event('qrder:online'));
        if (!res.ok && res.error && res.error.code === 'SERVER_BUSY' && coba < 2) return jeda(700 * (coba + 1)).then(function () { return self._kirim(req, o, coba + 1); });
        return res;
      }, function (err) {
        if (bolehUlang && coba < 2 && !o.tanpaUlang) return jeda(600 * (coba + 1)).then(function () { return self._kirim(req, o, coba + 1); });
        self.putus = true; W.dispatchEvent(new Event('qrder:offline'));            // TULIS tidak pernah diulang saat jaringan putus
        throw new ApiError('JARINGAN', err && err.name === 'AbortError' ? 'Server tidak merespons. Coba lagi.' : self.alasan === 'jwt' ? 'Server menolak sambungan. Matikan "Verify JWT" pada Edge Function di Supabase.' : 'Tidak dapat terhubung ke server. Periksa koneksi internet.');
      });
    },
    hangatkan: function (lingkup) {
      if (W.MODE_DEMO || W.SERVER_SUPABASE) return;                                  // Supabase tidak perlu dihangatkan
      try { var k = 'warm_' + lingkup, t = +sessionStorage.getItem(k) || 0; if (Date.now() - t < 240000) return; sessionStorage.setItem(k, Date.now()); fetch(ALAMAT + '?w=' + lingkup, { mode: 'no-cors' }).catch(function () { }); } catch (e) { }
    }
  };

  function hashData(d) { var s = JSON.stringify(d), h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return h; }
  W.hashData = hashData;
  W.Data = {
    c: {}, inflight: {}, epoch: 0, antre: null, SEGAR: 30000, pendengar: [],
    kunci: function (a, p) { return a + '|' + JSON.stringify(p || {}); },
    /* BACA: cache seketika, revalidasi di latar bila basi. Setelah TULIS: wajib ambil baru. */
    ambil: function (a, p, o) {
      o = o || {}; var k = this.kunci(a, p), e = this.c[k], segar = o.ttl == null ? this.SEGAR : o.ttl;
      if (e && !o.paksa && !e.tulis) { if (e.basi || Date.now() - e.t > segar) this._jaringan(a, p, k, true); return Promise.resolve(e.d); }
      return this._jaringan(a, p, k, false);
    },
    ada: function (a, p) { var e = this.c[this.kunci(a, p)]; return e && !e.tulis ? e.d : null; },
    _jaringan: function (a, p, k, latar) {
      var self = this, ep = this.epoch;
      if (this.inflight[k]) return this.inflight[k];
      var pr = this._antre(a, p, latar).then(function (d) {
        delete self.inflight[k];
        if (ep !== self.epoch && latar) return d;
        var lama = self.c[k], h = hashData(d);
        self.c[k] = { d: d, t: Date.now(), h: h };
        self.simpanSesi();
        if (latar && lama && lama.h !== h) self.pendengar.forEach(function (f) { f(a, d); });   // render ulang diam-diam bila berubah
        return d;
      }, function (er) { delete self.inflight[k]; if (latar) return null; throw er; });
      this.inflight[k] = pr; return pr;
    },
    _antre: function (a, p, diam) {
      var self = this;
      return new Promise(function (ok, gagal) {
        if (!self.antre) { self.antre = []; setTimeout(function () { self._kirimAntre(); }, 0); }
        self.antre.push({ a: a, p: p, ok: ok, gagal: gagal, diam: diam });
      });
    },
    _kirimAntre: function () {
      var q = this.antre; this.antre = null;
      while (q && q.length) {
        var paket = q.splice(0, 10);
        if (paket.length === 1) { var j = paket[0]; API.panggil(j.a, j.p, { diam: j.diam }).then(j.ok, j.gagal); continue; }
        (function (paket) {
          API.panggil('batch', { calls: paket.map(function (j) { return { action: j.a, payload: j.p }; }) }, { diam: paket.every(function (j) { return j.diam; }) })
            .then(function (hasil) {
              paket.forEach(function (j, i) {
                var r = hasil[i] || {};
                if (r.tokenBaru) { API.token = r.tokenBaru; Sesi.simpanToken(r.tokenBaru); }
                if (r.ok) j.ok(r.data);
                else { if (r.error && r.error.code === 'AUTH_REQUIRED') Sesi.berakhir(r.error.message); j.gagal(new ApiError((r.error || {}).code, (r.error || {}).message, (r.error || {}).fields)); }
              });
            }, function (er) { paket.forEach(function (j) { j.gagal(er); }); });
        })(paket);
      }
    },
    setelahTulis: function (minta, hasil) {
      this.epoch++; var c = this.c, self = this;
      Object.keys(c).forEach(function (k) { c[k].basi = true; c[k].tulis = true; });
      try { sessionStorage.removeItem('swr_' + Sesi.uid()); } catch (e) { }                    // salinan sebelum TULIS tidak boleh muncul lagi saat halaman dimuat ulang
      (hasil || []).forEach(function (r, i) { var q = minta && minta[i]; if (r && r.ok && q) self.c[self.kunci(q[0], q[1])] = { d: r.data, t: Date.now(), h: hashData(r.data) }; });
    },
    hapusSemua: function () { this.c = {}; this.inflight = {}; this.epoch++; try { sessionStorage.removeItem('swr_' + Sesi.uid()); } catch (e) { } },
    prefetch: function (daftar, segera) {
      var self = this, f = function () { daftar.forEach(function (x) { var k = self.kunci(x[0], x[1]); if (!self.c[k] && !self.inflight[k]) self._jaringan(x[0], x[1] || {}, k, true); }); };
      if (segera) f(); else if (W.requestIdleCallback) requestIdleCallback(f, { timeout: 2500 }); else setTimeout(f, 900);
    },
    simpanSesi: debounce(function () { try { var o = {}; Object.keys(Data.c).sort(function (a, b) { return Data.c[b].t - Data.c[a].t; }).slice(0, 30).forEach(function (k) { if (!Data.c[k].tulis) o[k] = Data.c[k]; }); sessionStorage.setItem('swr_' + Sesi.uid(), JSON.stringify(o)); } catch (e) { } }, 1200),
    pulihkanSesi: function () { try { var o = JSON.parse(sessionStorage.getItem('swr_' + Sesi.uid()) || '{}'); Object.keys(o).forEach(function (k) { o[k].basi = true; Data.c[k] = o[k]; }); } catch (e) { } }
  };
  W.Q = function (a, p, o) { return Data.ambil(a, p, o); };
  W.T = function (a, p, o) { return API.panggil(a, p, o); };

  /* ---------------- sesi staf (token disimpan di perangkat agar tablet kasir tidak perlu masuk ulang tiap tab ditutup) */
  W.Sesi = {
    me: null, boot: null,
    uid: function () { return (Sesi.me && Sesi.me.id) || 'anon'; },
    pulihkan: function () { var s = lokal.ambil('qrder_sesi', null); if (s && s.token) { API.token = s.token; Sesi.me = s.me; return true; } return false; },
    simpan: function (token, me) { API.token = token; Sesi.me = me; lokal.simpan('qrder_sesi', { token: token, me: me }); },
    simpanToken: function (t) { var s = lokal.ambil('qrder_sesi', null); if (s) { s.token = t; lokal.simpan('qrder_sesi', s); } },
    terapkanBoot: function (b) { Sesi.boot = b; Sesi.me = Object.assign({}, Sesi.me || {}, b.me); try { sessionStorage.setItem('boot_' + Sesi.uid(), JSON.stringify(b)); } catch (e) { } },
    bootTersimpan: function () { try { return JSON.parse(sessionStorage.getItem('boot_' + Sesi.uid()) || 'null'); } catch (e) { return null; } },
    hapus: function () { try { sessionStorage.removeItem('boot_' + Sesi.uid()); } catch (e) { } Data.hapusSemua(); lokal.hapus('qrder_sesi'); if (W.Kabar) Kabar.lupa(); API.token = ''; Sesi.me = null; Sesi.boot = null; },
    berakhir: function (pesan) {
      if (!Sesi.me && !API.token) return;
      Sesi.hapus(); toast(pesan || 'Sesi berakhir. Silakan masuk kembali.', 'warn');
      if (W.Router) location.hash = '#/masuk';
    }
  };

  /* Mode demo: muat logika + adaptor peramban hanya bila diperlukan. */
  var janjiDemo = null;
  W.muatDemo = function () {
    if (!janjiDemo) janjiDemo = muatSkrip(['js/logika/skema.js', 'js/logika/inti.js', 'js/logika/harga.js', 'js/logika/ai-cadangan.js', 'js/logika/auth.js', 'js/logika/outlet.js',
      'js/logika/menu.js', 'js/logika/pesanan.js', 'js/logika/bayar.js', 'js/logika/tautan.js', 'js/logika/laporan.js', 'js/logika/ai.js', 'js/logika/contoh.js', 'js/demo.js']).then(function () { return QRDemo.siap(); });
    return janjiDemo;
  };
})(window);
