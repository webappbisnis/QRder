/* QRder — kabar realtime (Supabase Realtime Broadcast). Server mengirim penanda "ada perubahan", layar lalu mengambil data terbaru
 * lewat API seperti biasa. Isi pesanan tidak pernah lewat jalur ini.
 * Bila sambungan putus atau servernya Apps Script, layar otomatis kembali memakai pengecekan berkala. */
(function (W) {
  'use strict';
  var info = null, ws = null, siap = false, fn = null, ref = 0, detak = null, ulang = null, jedaUlang = 1500, tunda = null, balasan = true;
  function kirim(topik, acara, isi) { try { ws.send(JSON.stringify({ topic: topik, event: acara, payload: isi || {}, ref: String(++ref), join_ref: '1' })); } catch (e) { } }
  function kabari() { clearTimeout(tunda); tunda = setTimeout(function () { if (fn) fn(); }, 120); }   // beberapa kabar beruntun → 1 pengambilan
  function tutup() { clearInterval(detak); clearTimeout(ulang); siap = false; var s = ws; ws = null; if (s) { s.onclose = s.onmessage = s.onopen = null; try { s.close(); } catch (e) { } } }
  function buka() {
    clearTimeout(ulang);
    if (!info || !fn || ws || !W.WebSocket) return;
    var s, topik = 'realtime:' + info.t;
    try { s = ws = new WebSocket(info.u.replace(/^http/, 'ws') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(info.k) + '&vsn=1.0.0'); } catch (e) { ws = null; return; }
    s.onopen = function () {
      kirim(topik, 'phx_join', { config: { broadcast: { ack: false, self: false }, presence: { enabled: false }, private: false } });
      balasan = true;
      detak = setInterval(function () { if (!balasan) { s.close(); return; } balasan = false; kirim('phoenix', 'heartbeat', {}); }, 25000);
    };
    s.onmessage = function (e) {
      var m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (Array.isArray(m)) m = { ref: m[1], topic: m[2], event: m[3], payload: m[4] };
      var p = m.payload || {};
      if (m.topic === 'phoenix') balasan = true;
      else if (m.topic !== topik) return;
      else if (m.event === 'phx_reply') { if (p.status === 'ok') { if (!siap) { siap = true; jedaUlang = 1500; kabari(); } } else s.close(); }   // baru tersambung → susul yang terlewat
      else if (m.event === 'broadcast') { if (p.event === 'ubah') kabari(); }
      else if (m.event === 'phx_error' || m.event === 'phx_close') s.close();
    };
    s.onclose = function () {
      if (ws !== s) return;
      clearInterval(detak); ws = null; siap = false;
      if (fn) { ulang = setTimeout(buka, jedaUlang + Math.random() * 1000); jedaUlang = Math.min(60000, jedaUlang * 2); }
    };
  }
  W.Kabar = {
    /* alamat dikirim server bersama auth.boot / menu.get */
    atur: function (rt) {
      if (!rt || !rt.u || !rt.k || !rt.t) return;
      if (info && info.t === rt.t && info.u === rt.u && info.k === rt.k) return;
      info = rt; tutup(); jedaUlang = 1500; buka();
    },
    simpan: function (rt) { if (rt) { lokal.simpan('qrder_rt', { api: API.url, rt: rt }); } },
    pulihkan: function () { if (info) return; var s = lokal.ambil('qrder_rt', null); if (s && s.api === API.url) Kabar.atur(s.rt); },
    sambung: function (f) { fn = f; buka(); },
    putus: function () { fn = null; clearTimeout(tunda); tutup(); },
    lupa: function () { Kabar.putus(); info = null; lokal.hapus('qrder_rt'); },
    get ada() { return !!info; },
    get tersambung() { return siap; }
  };
  W.addEventListener('online', function () { if (fn && !ws) { jedaUlang = 1500; buka(); } });
})(window);
