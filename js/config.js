/* QRder — konfigurasi frontend. Tidak ada rahasia di berkas ini.
 *   API_URL : alamat Edge Function Supabase, contoh https://xxxx.supabase.co/functions/v1/api
 *   GAS_URL : alamat Web App Apps Script lama (berakhiran /exec), dipakai hanya bila API_URL kosong.
 * Ingin kembali ke Apps Script? Kosongkan API_URL ('') lalu push. Keduanya kosong = MODE DEMO (data contoh di browser). */
window.QRDER_CONFIG = {
  API_URL: 'https://fytuuyvteuufvaiowwqr.supabase.co/functions/v1/api',
  GAS_URL: 'https://script.google.com/macros/s/AKfycbw1rSS_leoPqSrHfc42IOrzIgQBaWT2uiT2h9tTP0j-lLj-ofq_4L8Wkg8RzET4HSDl4w/exec'
};
