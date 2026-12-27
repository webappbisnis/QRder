/* QRder — 7 template menu pelanggan (PRD §5.7, §7.6). Setiap template = modul render terpisah dengan struktur HTML sendiri,
 * memakai data & fungsi yang sama (cari, filter, detail, keranjang, asisten). Aksi lewat atribut data-aksi:
 *   kat (pilih/lompat kategori) · detail · tambah (+data-detail = buka detail) · opsi · qty · sort
 */
(function (W) {
  'use strict';
  var EMO_KAT = { coffee: '☕', 'cup-soda': '🧋', utensils: '🍛', cookie: '🍟', cake: '🍰' };
  var IK_KAT = { coffee: 'kopi', 'cup-soda': 'gelas', utensils: 'sendok', cookie: 'camilan', cake: 'kue' };
  var PASTEL = ['#FFD6E0', '#C8F2E0', '#FFF1B8', '#E4D9FF', '#D6ECFF', '#FFE3C8'];
  function emoKat(k) { return EMO_KAT[k.ikon] || '🍽️'; }
  function perluDetail(c, p) { return (p.grup || []).length > 0; }
  function habis(p) { return p.status !== 'aktif'; }
  function kicker(p, kelas) { var l = (p.label || []).slice(0, 2); return l.length ? '<span class="' + kelas + '">' + l.map(esc).join(' · ') + '</span>' : ''; }
  function tombolPlus(c, p, kelas) {
    if (c.lihat) return '';                                // link menu untuk bio: hanya menampilkan
    return '<button class="' + (kelas || 'btn btn-ikon') + '" data-aksi="tambah" data-id="' + p.id + '"' + (perluDetail(c, p) ? ' data-detail' : '') + (habis(p) ? ' disabled' : '') + ' aria-label="Tambah ' + esc(p.nama) + '">' + ik('plus', 20) + '</button>';
  }
  function chips(c, semua) {
    return '<div class="chips" role="tablist">' + (semua !== false ? '<button class="chip' + (!c.aktif ? ' on' : '') + '" data-aksi="kat" data-id="">Semua</button>' : '') +
      c.kategori.map(function (k) { return '<button class="chip' + (c.aktif === k.id ? ' on' : '') + '" data-aksi="kat" data-id="' + k.id + '">' + esc(k.nama) + '</button>'; }).join('') + '</div>';
  }
  function bagian(c, fn) {                  // mode filter: kategori terpilih → satu grid; Semua/cari → dikelompokkan per kategori
    if (c.cari) return fn(c.produk, 'Hasil pencarian');
    if (c.aktif) return fn(c.dipilih, null);
    return c.perKat.map(function (x) { return fn(x.produk, x.k.nama, x.k); }).join('');
  }

  /* 1. MODERN CAFE — persis referensi: kartu putih, foto besar, pil ukuran, stepper + Tambah */
  function kartuModern(c, p) {
    var st = c.st(p), g = c.lihat ? null : c.grupPertama(p);
    return '<article class="mc-kartu' + (habis(p) ? ' habis-saja' : '') + '">' +
      '<div class="foto" data-aksi="detail" data-id="' + p.id + '" role="button" tabindex="0" aria-label="Detail ' + esc(p.nama) + '">' + c.labelHtml(p) + c.foto(p) + '</div>' +
      '<div class="mc-nama" data-aksi="detail" data-id="' + p.id + '"><h3 class="trunc">' + esc(p.nama) + '</h3><span class="mc-harga">' + c.hargaHtml(p) + '</span></div>' +
      '<p class="mc-desk dua-baris">' + esc(p.desk) + '</p>' +
      (g ? '<div class="mc-opsi">' + g.opsi.slice(0, 3).map(function (o) { return '<button class="opsi-pil' + (st.opsi === o.id ? ' on' : '') + '" data-aksi="opsi" data-id="' + p.id + '" data-opsi="' + o.id + '"' + (habis(p) ? ' disabled' : '') + '>' + esc(o.nama) + '</button>'; }).join('') + '</div>' : c.lihat ? '' : '<div class="mc-opsi"></div>') +
      (c.lihat ? '' : '<div class="mc-bawah"><div class="stepper kecil"><button data-aksi="qty" data-id="' + p.id + '" data-d="-1" aria-label="Kurangi"' + (habis(p) ? ' disabled' : '') + '>' + ik('minus', 16) + '</button><span>' + (habis(p) ? 0 : st.qty) + '</span>' +
      '<button data-aksi="qty" data-id="' + p.id + '" data-d="1" aria-label="Tambah jumlah"' + (habis(p) ? ' disabled' : '') + '>' + ik('plus', 16) + '</button></div>' +
      '<button class="btn btn-primary" data-aksi="tambah" data-id="' + p.id + '"' + (habis(p) ? ' disabled' : '') + '>' + (habis(p) ? 'Habis' : 'Tambah') + '</button></div>') +
      '<div class="mc-plus-wrap"><span class="mc-harga">' + c.hargaHtml(p) + '</span>' + tombolPlus(c, p) + '</div></article>';
  }
  function bannerSignature(c) {
    if (c.tema.banner) return '';                         // banner kustom sudah tampil di atas pencarian (pelanggan.js)
    var p = c.produk.filter(function (x) { return (x.label || []).indexOf('Signature') >= 0 && x.status === 'aktif'; })[0];
    if (!p) return '';
    return '<div class="c-banner mc-banner" data-aksi="detail" data-id="' + p.id + '" role="button"><div class="foto">' + c.foto(p) + '</div><div class="grow"><span class="lbl-s">Signature</span><b>' + esc(p.nama) + '</b><span class="kecil" style="opacity:.85">' + esc(String(p.desk).split('.')[0]) + '</span><div class="tebal" style="margin-top:6px">' + c.hargaHtml(p) + '</div></div></div>';
  }
  var modernCafe = {
    mode: 'filter',
    render: function (c) {
      return chips(c) + (!c.cari && !c.aktif && !c.filterAktif ? bannerSignature(c) : '') + bagian(c, function (list, judul) {
        return (judul ? '<h3 class="c-kat-judul">' + esc(judul) + '</h3>' : '') + '<div class="mc-grid">' + list.map(function (p) { return kartuModern(c, p); }).join('') + '</div>';
      });
    }
  };

  /* 2. MINIMALIST — tab teks bergaris bawah (sticky), daftar satu kolom, foto bulat 64 px di kanan */
  var minimalist = {
    mode: 'bab',
    render: function (c) {
      var tab = '<nav class="mn-tab">' + c.kategori.map(function (k, i) { return '<button data-aksi="kat" data-id="' + k.id + '" class="' + (i === 0 ? 'on' : '') + '">' + esc(k.nama) + '</button>'; }).join('') + '</nav>';
      var isi = (c.cari ? [{ k: { id: 'cari', nama: 'Hasil pencarian' }, produk: c.produk }] : c.perKat).map(function (x) {
        return '<section class="mn-bab" id="bab-' + x.k.id + '"><h2>' + esc(x.k.nama) + '</h2>' + x.produk.map(function (p) {
          return '<div class="mn-baris' + (habis(p) ? ' habis-saja' : '') + '"><div class="grow" data-aksi="detail" data-id="' + p.id + '">' + kicker(p, 't-kicker') + '<b>' + esc(p.nama) + (habis(p) ? ' <span class="badge bd-habis">Habis</span>' : '') + '</b>' +
            '<p class="t-desk dua-baris">' + esc(p.desk) + '</p><span class="mn-harga">' + c.hargaHtml(p) + '</span></div>' +
            '<div class="mn-foto" data-aksi="detail" data-id="' + p.id + '">' + c.foto(p) + '</div>' + tombolPlus(c, p, 'mn-plus') + '</div>';
        }).join('') + '</section>';
      }).join('');
      return tab + isi;
    }
  };

  /* 3. PREMIUM RESTAURANT — latar arang, aksen emas, bab kapital, satu hidangan per baris, foto 16:9, harga tanpa "Rp" */
  var premium = {
    mode: 'bab',
    judul: function (c) { return c.outlet.nama; },
    render: function (c) {
      var nav = '<nav class="pr-nav">' + c.kategori.map(function (k) { return '<button data-aksi="kat" data-id="' + k.id + '">' + esc(k.nama) + '</button>'; }).join('<span>·</span>') + '</nav>';
      return nav + (c.cari ? [{ k: { id: 'cari', nama: 'Hasil pencarian' }, produk: c.produk }] : c.perKat).map(function (x) {
        return '<section class="pr-bab" id="bab-' + x.k.id + '"><h2>' + esc(x.k.nama) + '</h2>' + x.produk.map(function (p) {
          return '<article class="pr-item' + (habis(p) ? ' habis-saja' : '') + '"><div class="foto pr-foto" data-aksi="detail" data-id="' + p.id + '">' + c.foto(p, true) + '</div>' +
            '<div class="pr-baris"><h3 data-aksi="detail" data-id="' + p.id + '">' + esc(p.nama) + '</h3><span class="pr-harga">' + c.hargaHtml(p, true) + '</span></div>' +
            '<p class="t-desk">' + esc(p.desk) + '</p><div class="row"><span class="pr-label">' + esc((p.label || []).join(' · ')) + (habis(p) ? 'Habis' : '') + '</span>' +
            (c.lihat ? '' : '<button class="pr-tambah" data-aksi="tambah" data-id="' + p.id + '"' + (perluDetail(c, p) ? ' data-detail' : '') + (habis(p) ? ' disabled' : '') + '>Tambah ' + ik('plus', 16) + '</button>') + '</div></article>';
        }).join('') + '</section>';
      }).join('');
    }
  };

  /* 4. COLORFUL — blok kategori pastel 2×N dengan emoji, kartu pastel, foto keluar bingkai, tombol + besar bulat */
  var colorful = {
    mode: 'filter',
    render: function (c) {
      var warna = {}; c.kategori.forEach(function (k, i) { warna[k.id] = PASTEL[i % PASTEL.length]; });
      var blok = '<div class="cf-blok"><button data-aksi="kat" data-id="" class="' + (!c.aktif ? 'on' : '') + '" style="background:#FFE3C8"><span>🌈</span>Semua</button>' + c.kategori.map(function (k) {
        return '<button data-aksi="kat" data-id="' + k.id + '" class="' + (c.aktif === k.id ? 'on' : '') + '" style="background:' + warna[k.id] + '"><span>' + emoKat(k) + '</span>' + esc(k.nama) + '</button>';
      }).join('') + '</div>';
      return blok + bagian(c, function (list, judul) {
        return (judul ? '<h3 class="c-kat-judul">' + esc(judul) + '</h3>' : '') + '<div class="cf-grid">' + list.map(function (p) {
          return '<article class="cf-kartu' + (habis(p) ? ' habis-saja' : '') + '" style="background:' + (warna[p.kat] || '#FFF1B8') + '"><div class="foto cf-foto" data-aksi="detail" data-id="' + p.id + '">' + c.foto(p) + '</div>' + c.labelHtml(p) +
            '<h3 data-aksi="detail" data-id="' + p.id + '">' + esc(p.nama) + '</h3><p class="t-desk dua-baris">' + esc(p.desk) + '</p><div class="row antara"><b class="tnum">' + c.hargaHtml(p) + '</b>' + tombolPlus(c, p, 'cf-plus') + '</div></article>';
        }).join('') + '</div>';
      });
    }
  };

  /* 5. CLASSIC DINING — buku menu cetak: judul berornamen di tengah, "Nama ........ Harga", deskripsi miring */
  var classic = {
    mode: 'bab',
    judul: function (c) { return c.outlet.nama; },
    render: function (c) {
      var nav = '<nav class="cl-nav">' + c.kategori.map(function (k) { return '<button data-aksi="kat" data-id="' + k.id + '">' + esc(k.nama) + '</button>'; }).join('<i>❦</i>') + '</nav>';
      return nav + (c.cari ? [{ k: { id: 'cari', nama: 'Hasil pencarian' }, produk: c.produk }] : c.perKat).map(function (x) {
        return '<section class="cl-bab" id="bab-' + x.k.id + '"><h2><span>~ ' + esc(x.k.nama) + ' ~</span></h2>' + x.produk.map(function (p) {
          return '<div class="cl-baris' + (habis(p) ? ' habis-saja' : '') + '">' + (p.foto ? '<div class="cl-foto" data-aksi="detail" data-id="' + p.id + '">' + c.foto(p) + '</div>' : '') +
            '<div class="grow">' + kicker(p, 't-kicker') + '<div class="cl-garis" data-aksi="detail" data-id="' + p.id + '"><b>' + esc(p.nama) + '</b><i></i><span class="tnum">' + c.hargaHtml(p) + '</span></div>' +
            '<p class="t-desk">' + esc(p.desk) + (habis(p) ? ' — <b>habis</b>' : '') + '</p></div>' + tombolPlus(c, p, 'cl-plus') + '</div>';
        }).join('') + '</section>';
      }).join('') + '<p class="cl-kaki">❦</p>';
    }
  };

  /* 6. GRID COMMERCE — grid padat ala marketplace, foto persegi, badge diskon %, pita Terlaris, + di pojok foto, urutkan */
  var grid = {
    mode: 'filter',
    render: function (c) {
      var urut = '<div class="gc-alat"><span class="kecil muted">' + (c.cari ? c.produk : c.dipilih).length + ' menu</span><label class="kecil">Urutkan: <select class="gc-sort" data-sort>' +
        [['populer', 'Terlaris'], ['murah', 'Termurah'], ['mahal', 'Termahal']].map(function (u) { return '<option value="' + u[0] + '"' + (c.urut === u[0] ? ' selected' : '') + '>' + u[1] + '</option>'; }).join('') + '</select></label></div>';
      return chips(c) + urut + '<div class="gc-grid">' + (c.cari ? c.produk : c.dipilih).map(function (p) {
        var h = c.harga(p), diskon = h.promo ? Math.round((1 - h.e / h.asli) * 100) : 0;
        return '<article class="gc-kartu' + (habis(p) ? ' habis-saja' : '') + '"><div class="foto gc-foto" data-aksi="detail" data-id="' + p.id + '">' + c.foto(p) +
          (diskon ? '<span class="gc-diskon">-' + diskon + '%</span>' : '') + ((p.label || []).indexOf('Best Seller') >= 0 ? '<span class="gc-pita">Terlaris</span>' : '') + (habis(p) ? '<span class="gc-pita habis">Habis</span>' : '') + '</div>' +
          tombolPlus(c, p, 'gc-plus') + '<h3 class="dua-baris" data-aksi="detail" data-id="' + p.id + '">' + esc(p.nama) + '</h3><div class="gc-harga">' + rp(h.e) + (h.promo ? '<span class="coret">' + rp(h.asli) + '</span>' : '') + '</div></article>';
      }).join('') + '</div>';
    }
  };

  /* 7. EDITORIAL — tata letak majalah: hero Signature, daftar isi bab, susunan asimetris foto besar/kecil, kutipan */
  var editorial = {
    mode: 'bab',
    judul: function (c) { return c.outlet.nama; },
    render: function (c) {
      var hero = c.produk.filter(function (p) { return (p.label || []).indexOf('Signature') >= 0; })[0] || c.produk[0];
      var heroHtml = !c.cari && hero ? '<article class="ed-hero" data-aksi="detail" data-id="' + hero.id + '"><div class="foto">' + c.foto(hero, true) + '</div><div class="ed-hero-teks"><span class="ed-kicker">Signature</span><h2>' + esc(hero.nama) + '</h2>' +
        '<p>' + esc(hero.desk) + '</p><span class="ed-harga">' + c.hargaHtml(hero) + '</span></div></article>' : '';
      var toc = '<nav class="ed-toc"><span>Daftar isi</span>' + c.kategori.map(function (k, i) { return '<button data-aksi="kat" data-id="' + k.id + '"><i>' + ('0' + (i + 1)).slice(-2) + '</i>' + esc(k.nama) + '</button>'; }).join('') + '</nav>';
      var bab = (c.cari ? [{ k: { id: 'cari', nama: 'Hasil pencarian' }, produk: c.produk }] : c.perKat).map(function (x, bi) {
        return '<section class="ed-bab" id="bab-' + x.k.id + '"><h2><i>Bab ' + (bi + 1) + '</i>' + esc(x.k.nama) + '</h2><div class="ed-susun">' + x.produk.map(function (p, i) {
          var besar = i % 3 === 0;
          return '<article class="ed-item ' + (besar ? 'besar' : 'kecil') + (habis(p) ? ' habis-saja' : '') + '"><div class="foto" data-aksi="detail" data-id="' + p.id + '">' + c.foto(p, besar) + '</div><div class="ed-teks">' + kicker(p, 'ed-kicker') +
            '<h3 data-aksi="detail" data-id="' + p.id + '">' + esc(p.nama) + '</h3><p class="t-desk">' + esc(p.desk) + '</p><div class="row antara"><span class="ed-harga">' + c.hargaHtml(p) + (habis(p) ? ' · Habis' : '') + '</span>' + tombolPlus(c, p, 'ed-plus') + '</div></div></article>';
        }).join('') + '</div></section>';
      }).join('');
      return heroHtml + toc + bab;
    }
  };

  W.QRTemplat = { 'modern-cafe': modernCafe, minimalist: minimalist, premium: premium, colorful: colorful, classic: classic, grid: grid, editorial: editorial };
})(window);
