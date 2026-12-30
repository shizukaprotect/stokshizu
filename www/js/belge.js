/* StokShizu — müşteri belgeleri (SSBelge): garanti belgesi ve satış bilgi fişi. Belge: docs/belge.md
 * Üst yarı DOM kullanmaz (Node testleri): kayıt → içerik modeli → çizim listesi (sayfalar).
 * Aynı çizim listesi hem tek uzun görsele hem A4 PDF sayfalarına basılır. Alt yarı pencereler, düğmeler ve ayarlardır.
 * Verilen garanti belgesinin süresi D.garanti[hareket|seri] = {no, ay, ts} içinde saklanır; ürün kartı sonradan
 * değişse de verilmiş belge aynı kalır. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SSBelge = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const CORE = () => root.SSCore || (typeof require === 'function' ? require('./core.js') : null);
  const CARI = () => root.SSCari || (typeof require === 'function' ? require('./cari.js') : null);
  const str = (v, n) => String(v == null ? '' : v).normalize('NFC').trim().slice(0, n || 4000);
  const lc = s => CORE().lc(s);

  /** Tarafsız başlangıç metni. Hukuki metin değildir: mağaza kontrol edip Ayarlar'da onaylayana kadar uyarı gösterilir. */
  const KOSUL = [
    '1. Garanti, satış tarihinde başlar ve bu belgede yazan bitiş tarihinde sona erer.',
    '2. Garanti, üretimden kaynaklanan arızaları kapsar.',
    '3. Düşme, çarpma, su alma, yanlış kullanım ve yetkisiz müdahaleden doğan hasarlar kapsam dışındadır.',
    '4. Pil, kayış ve cam gibi zamanla yıpranan parçalar kapsam dışındadır.',
    '5. Başvururken bu belgeyi ürünle birlikte getirin.',
    '6. Müşterinin yasadan doğan hakları saklıdır.'
  ].join('\n');
  const FIS_NOT = 'Bilgi fişidir, mali değeri yoktur';

  /* ================= Kayıttan içeriğe ================= */
  const store = D => (D.garanti && typeof D.garanti === 'object' ? D.garanti : (D.garanti = {}));
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const WHY = {
    iptal: 'Bu satış iptal edildi. Garanti belgesi verilemez.',
    iade: 'Bu satış artık geçerli değil: ürün iade alınmış ya da yeniden satılmış. Garanti belgesi verilemez.',
    stokta: 'Bu ürün şu an stokta görünüyor. Garanti belgesi verilemez.',
    suresiz: 'Ürün kartında garanti süresi yazılı değil. Ürünü düzenleyip “Garanti (ay)” alanını doldurun.'
  };
  /** Bir satışın (belge ya da tek hareket) garanti verilebilecek ürünleri. ok:false ise why nedenini söyler. */
  function certs(D, IDX, moves, addMonths, now) {
    const C = CORE(), out = [], back = C.returnedBySale(D, IDX), kept = store(D); let k = 0;
    for (const m of moves) {
      if (!C.isSale(m) || m.rev || !(m.q > 0)) continue;
      const it = D.items[m.sku] || { sku: m.sku, model: m.sku }, d = m.doc ? D.docs[m.doc] : null;
      for (const sn of m.sn && m.sn.length ? m.sn : ['']) {
        k++;
        const key = m.id + '|' + lc(sn), old = has(kept, key) ? kept[key] : null, warr = +it.warr > 0 ? Math.round(+it.warr) : 0;
        const left = m.q - (back[m.id] || 0);
        let st = 'ok';
        if (IDX.revOf[m.id] || (d && d.status === 'void')) st = 'iptal';
        else if (sn) {
          const r = (IDX.sn[m.sku] || {})[lc(sn)];
          if (!r || !r.sale || r.sale.id !== m.id) st = 'iade'; else if (r.inStock) st = 'stokta';
        } else if (left <= 1e-9) st = 'iade';
        const ay = old ? old.ay : warr;
        if (st === 'ok' && !ay) st = 'suresiz';
        if (!sn && !ay) continue;                       // seri takipsiz ve garantisiz (kayış, pil): listede yer tutmaz
        const base = d ? str(d.no).replace(/^SAT-/, '') : 'H' + String(m.id).slice(-6).toUpperCase();
        const end = ay ? +addMonths(m.ts, ay) : null;
        out.push({ key, mv: m, doc: d, it, sn, q: sn ? 1 : left, no: old ? old.no : 'GB-' + base + '-' + k, ay, warr, given: old ? old.ts : 0,
          end, over: !!(end && end < now), st, ok: st === 'ok', why: WHY[st] || '' });
      }
    }
    return out;
  }
  const saleMoves = (D, id) => D.moves.filter(m => m.doc === id && !m.rev);
  const shop = D => ({ name: str(D.cfg.company, 200), addr: str(D.cfg.belgeAdres, 400), tel: str(D.cfg.belgeTel, 60), note: str(D.cfg.belgeNot, 300) });
  const ident = c => (c.sn ? 'Seri: ' + c.sn : 'Ürün kodu: ' + c.mv.sku);     // seri takipsiz üründe ürün kodu yazılır
  const qrText = c => c.no + '\n' + ident(c);
  const variant = it => [it.renk, it.beden].filter(Boolean).join(' · ');

  function certModel(D, c, F) {
    const p = D.parties[c.mv.pt] || {}, rows = [['Müşteri', str(p.name) || '—']];
    if (str(c.it.brand)) rows.push(['Marka', str(c.it.brand)]);
    rows.push(['Model', str(c.it.model)]);
    if (variant(c.it)) rows.push(['Renk / beden', variant(c.it)]);
    rows.push(c.sn ? ['Seri no', c.sn] : ['Ürün kodu', str(c.mv.sku)]);
    if (c.q !== 1) rows.push(['Adet', F.fq(c.q)]);
    if (c.mv.rf) rows.push(['Satış belgesi', str(c.mv.rf)]);
    return { kind: 'gb', shop: shop(D), title: 'GARANTİ BELGESİ', no: c.no, start: F.date(c.mv.ts), end: F.date(c.end), ay: c.ay + ' ay', rows,
      kosul: str(D.cfg.garantiMetin) || KOSUL, qr: qrText(c), ident: ident(c) };
  }
  function receiptModel(D, IDX, d, F) {
    const C = CORE(), K = CARI(), p = D.parties[d.party] || {}, cur = d.cur || 'TRY';
    // Mezatta müşterinin ödediği tutar çekiç bedelidir; masraf düşülmüş fiyat mağazanın iç bilgisidir.
    const lines = d.lines.map(l => Object.assign({}, l, { price: l.hammer != null ? l.hammer : l.price }));
    const t = C.docTotals({ kind: 'sale', lines }), back = C.returnedBySale(D, IDX), mv = saleMoves(D, d.id), money = v => F.money(v, cur);
    const live = mv.filter(m => !IDX.revOf[m.id]), ret = live.reduce((a, m) => a + (back[m.id] || 0), 0), same = mv.length === lines.length;
    const rows = [['Belge no', str(d.no)], ['Tarih', F.date(d.ts)]];
    if (str(p.name)) rows.push(['Müşteri', str(p.name)]);
    const pay = K.payOf(d); if (K.PAY_L[pay]) rows.push(['Ödeme', K.PAY_L[pay]]);
    if (cur !== 'TRY') rows.push(['Para birimi', cur + (d.fx > 0 ? ' · 1 ' + cur + ' = ' + F.fq(d.fx) + ' TL' : '')]);
    const tot = [];
    if (Math.abs(t.vat) > 0.004) tot.push(['KDV hariç', money(t.net)], ['KDV', money(t.vat)]);
    tot.push(['Toplam', money(t.gross), 1]);
    if (cur !== 'TRY' && d.fx > 0) tot.push(['TL karşılığı', F.money(C.r2(t.gross * d.fx), 'TRY')]);
    return { kind: 'fis', shop: shop(D), title: 'SATIŞ BİLGİ FİŞİ', no: str(d.no), rows, tot, legal: FIS_NOT,
      bad: d.status === 'void' ? 'BU SATIŞ İPTAL EDİLDİ' : '', ret: d.status !== 'void' && ret > 0 ? 'Bu satıştan ' + F.fq(ret) + ' adet ürün iade alındı. Tutarlar satış günündeki tutarlardır.' : '',
      lines: lines.map((l, i) => {
        const it = D.items[l.sku] || { model: l.sku }, r = same && d.status !== 'void' ? back[mv[i].id] || 0 : 0, b = str(it.brand), m = str(it.model);
        return { t: (b && !lc(m).startsWith(lc(b)) ? b + ' ' : '') + m + (variant(it) ? ' — ' + variant(it) : ''), d: F.fq(l.q) + ' × ' + money(l.price) + (r ? ' · ' + F.fq(r) + ' adet iade' : ''),
          sn: l.sn && l.sn.length ? 'Seri: ' + l.sn.join(', ') : '', r: money(l.q * l.price) };
      }) };
  }

  /* ================= Yerleşim: içerik → çizim listesi =================
   * o = {W, H, M, w(metin, punto, kalın)}. H sonsuzsa tek uzun sayfa (görsel). Koordinat sol üstten, y taban çizgisi. */
  const INK = '#121724', MUT = '#5A6476', LILA = '#5A50DF', TINT = '#EBE9FD', EDGE = '#AAA4EC', LINE = '#D7DCE5', RED = '#C81E3A';
  function wrap(s, max, w) {
    const out = [];
    for (const para of String(s).split('\n')) {
      let line = '';
      for (let word of para.trim().split(/\s+/)) {
        const t = line ? line + ' ' + word : word;
        if (w(t) <= max) { line = t; continue; }
        if (line) out.push(line);
        while (w(word) > max && [...word].length > 1) { const ch = [...word]; let n = ch.length - 1; while (n > 1 && w(ch.slice(0, n).join('')) > max) n--; out.push(ch.slice(0, n).join('')); word = ch.slice(n).join(''); }
        line = word;
      }
      out.push(line);
    }
    return out;
  }
  function layout(m, o) {
    const { W, H, M } = o, X = W - M, IW = W - 2 * M, pages = [[]]; let y = 0;
    const ops = () => pages[pages.length - 1];
    const T = (s, x, yy, z, b, c, al) => ops().push({ k: 't', s, x: al === 'r' ? x - o.w(s, z, b) : al === 'c' ? x - o.w(s, z, b) / 2 : x, y: yy, z, b: !!b, c: c || INK });
    const R = (x, yy, w, h, f, st, rad) => ops().push({ k: 'r', x, y: yy, w, h, f, st, rad: rad || 0 });
    const FOOT = isFinite(H) ? 34 : 0;
    const band = () => { R(0, 0, W, 7, LILA); y = 7 + (isFinite(H) ? 33 : 21); };
    const need = h => { if (y + h > H - M - FOOT && y > 60) { pages.push([]); band(); return true; } return false; };
    const para = (s, z, b, c, x, w, gap) => { x = x == null ? M : x; w = w || IW; for (const l of wrap(s, w, t => o.w(t, z, b))) { need(z * 1.4); y += z * 1.02; T(l, x, y, z, b, c); y += z * .36; } y += gap || 0; };
    const rule = () => { R(M, y, IW, .8, LINE); y += .8; };
    band();
    // başlık
    if (m.shop.name) para(m.shop.name, 17, 1, INK, M, IW, 2);
    if (m.shop.addr) para(m.shop.addr, 9.5, 0, MUT);
    if (m.shop.tel) para(m.shop.tel, 9.5, 0, MUT);
    if (m.shop.name || m.shop.addr || m.shop.tel) { y += 9; rule(); y += 12; }
    para(m.title, 19, 1, LILA, M, IW, 1);
    if (m.kind === 'gb') para('Belge no: ' + m.no, 10.5, 1, INK, M, IW, 0);
    y += 8;
    if (m.bad) { R(M, y, IW, 30, '#FDECEF', RED, 6); T(m.bad, W / 2, y + 19.6, 13, 1, RED, 'c'); y += 40; }
    const LW = 88;
    const kv = l => { const ls = wrap(l[1], IW - LW, t => o.w(t, 10.5, 1)), h = Math.max(1, ls.length) * 14.5 + 6; need(Math.min(h, 200)); y += 12.5; T(l[0], M, y, 10, 0, MUT); ls.forEach((s, i) => { if (i) { y += 14.5; if (need(14.5)) y += 12; } T(s, M + LW, y, 10.5, 1); }); y += 7; rule(); };
    if (m.kind === 'gb') {
      R(M, y, IW, 50, TINT, EDGE, 8);
      [['Başlangıç', m.start], ['Bitiş', m.end], ['Süre', m.ay]].forEach((c, i) => { const x = M + 12 + [0, .39, .78][i] * (IW - 12); T(c[0], x, y + 19, 9, 0, MUT); T(c[1], x, y + 36, 11.5, 1, INK); });
      y += 58;
      m.rows.forEach(kv);
      y += 12; need(40); para('Garanti koşulları', 11.5, 1, INK, M, IW, 3);
      para(m.kosul, 9.5, 0, INK);
      y += 12; need(104);
      const q = 88; ops().push({ k: 'q', s: m.qr, x: M, y, w: q });
      const x = M + q + 14; T(m.no, x, y + 12, 10, 1);
      let yy = y + 26; wrap(m.ident, X - x, t => o.w(t, 9, 0)).slice(0, 2).forEach(l => { T(l, x, yy, 9, 0, MUT); yy += 12; });
      R(x, y + 74, X - x, .8, INK); T('Mağaza kaşe / imza', x, y + 86, 9, 0, MUT); y += q + 6;
    } else {
      m.rows.forEach(kv); y += 10;
      m.lines.forEach(l => {
        const rw = o.w(l.r, 10.5, 1), a = wrap(l.t, IW - rw - 14, t => o.w(t, 10.5, 1)), s = l.sn ? wrap(l.sn, IW, t => o.w(t, 9, 0)) : [];
        need(Math.min(a.length * 14 + 14 + s.length * 12 + 12, 300)); y += 12;
        T(l.r, X, y, 10.5, 1, INK, 'r'); a.forEach((t, i) => { if (i) y += 14; T(t, M, y, 10.5, 1); });
        y += 13; T(l.d, M, y, 9.5, 0, MUT); s.forEach(t => { if (need(12)) y += 9; y += 12; T(t, M, y, 9, 0, MUT); });
        y += 7; rule(); y += 3;
      });
      need(m.tot.length * 17 + 20); y += 4;
      m.tot.forEach(t => { const z = t[2] ? 15 : 10.5; y += z * 1.15 + (t[2] ? 4 : 0); T(t[0], M, y, t[2] ? 13 : 10, t[2], t[2] ? INK : MUT); T(t[1], X, y, z, 1, t[2] ? LILA : INK, 'r'); y += 5; });
      y += 8; if (m.ret) para(m.ret, 9.5, 1, RED, M, IW, 6);
      need(34); R(M, y, IW, 28, '#F3F5F9', LINE, 6); T(m.legal, W / 2, y + 18, 10.5, 1, INK, 'c'); y += 36;
    }
    if (m.shop.note) { y += 4; para(m.shop.note, 9.5, 0, MUT); }
    y += isFinite(H) ? 0 : 18;
    if (isFinite(H)) pages.forEach((p, i) => { const s = [m.shop.name, m.no, pages.length > 1 ? 'Sayfa ' + (i + 1) + ' / ' + pages.length : ''].filter(Boolean).join(' - '); let z = 8; while (z > 5 && o.w(s, z, 0) > IW) z -= .5; p.push({ k: 't', s, x: M, y: H - 26, z, b: false, c: MUT }); });
    return { pages, W, h: isFinite(H) ? H : Math.ceil(y) };
  }

  /* ================= QR ================= */
  const utf8 = s => unescape(encodeURIComponent(s));     // kütüphane her karakteri tek bayt yazar
  function qrGrid(text) {
    const Q = root.qrcode || (typeof require === 'function' ? require('../vendor/qrcode.js') : null); if (!Q) return null;
    try { const q = Q(0, 'M'); q.addData(utf8(text)); q.make(); const n = q.getModuleCount(); return { n, on: (r, c) => q.isDark(r, c) }; } catch (e) { return null; }
  }
  /** Yan yana koyu kareleri tek şerit yapar: [x, y, w] (kare biriminde). 2 karelik beyaz kenar dahil. */
  function qrRuns(text) {
    const g = qrGrid(text); if (!g) return null; const runs = [];
    for (let r = 0; r < g.n; r++) for (let c = 0; c < g.n; c++) if (g.on(r, c)) { let e = c; while (e + 1 < g.n && g.on(r, e + 1)) e++; runs.push([c + 2, r + 2, e - c + 1]); c = e; }
    return { n: g.n + 4, runs };
  }

  /* ================= PDF =================
   * Yazılar gömülü yazı tipiyle basılır (pdf-yazi.js): seçilebilir ve küçüktür. Yazı tipinde olmayan harf varsa
   * (Kiril, Arap harfleri vb.) sayfa resim olarak gömülür; müşterinin adı soru işareti olmasın. */
  const YAZI = () => root.SSPdfYazi || (typeof require === 'function' ? require('./pdf-yazi.js') : null);
  const canText = m => YAZI().can(JSON.stringify(m));
  const rgb = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
  function pdfVector(m) {
    const Y = YAZI(), H = A4.H, f = n => n.toFixed(2);
    return Y.file(layout(m, Object.assign({ w: Y.w }, A4)).pages.map(ops => ops.map(p => {
      if (p.k === 't') return rgb(p.c) + ' rg ' + Y.text(p.x, H - p.y, p.z, p.b ? 'F2' : 'F1', p.s);
      if (p.k === 'r') return rgb(p.f) + ' rg ' + (p.st ? rgb(p.st) + ' RG 0.8 w ' : '') + f(p.x) + ' ' + f(H - p.y - p.h) + ' ' + f(p.w) + ' ' + f(p.h) + ' re ' + (p.st ? 'B' : 'f') + '\n';
      const q = qrRuns(p.s); if (!q) return ''; const u = p.w / q.n;
      return '0 0 0 rg ' + q.runs.map(r => f(p.x + r[0] * u) + ' ' + f(H - p.y - (r[1] + 1) * u) + ' ' + f(r[2] * u) + ' ' + f(u) + ' re').join(' ') + ' f\n';
    }).join('')), A4.W, H);
  }
  /** pages: [{w, h, bin}] (JPEG) → PDF baytları; her resim bir sayfayı kaplar. */
  function pdfFile(pages, W, H) {
    const parts = [], off = []; let len = 0;
    const put = s => { let u = s; if (typeof s === 'string') { u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; } parts.push(u); len += u.length; };
    const obj = (id, ...b) => { off[id] = len; put(id + ' 0 obj\n'); b.forEach(put); put('\nendobj\n'); };
    put('%PDF-1.4\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [' + pages.map((p, i) => (3 + i * 3) + ' 0 R').join(' ') + '] /Count ' + pages.length + ' >>');
    const c = 'q ' + W + ' 0 0 ' + H + ' 0 0 cm /I Do Q';
    pages.forEach((p, i) => {
      const n = 3 + i * 3;
      obj(n, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /XObject << /I ' + (n + 2) + ' 0 R >> >> /Contents ' + (n + 1) + ' 0 R >>');
      obj(n + 1, '<< /Length ' + c.length + ' >>\nstream\n' + c + '\nendstream');
      obj(n + 2, '<< /Type /XObject /Subtype /Image /Width ' + p.w + ' /Height ' + p.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + p.bin.length + ' >>\nstream\n', p.bin, '\nendstream');
    });
    const size = 3 + pages.length * 3, xo = len;
    put('xref\n0 ' + size + '\n0000000000 65535 f \n' + off.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + size + ' /Root 1 0 R >>\nstartxref\n' + xo + '\n%%EOF');
    const u = new Uint8Array(len); let p = 0; for (const x of parts) { u.set(x, p); p += x.length; }
    return u;
  }
  const A4 = { W: 595.28, H: 841.89, M: 48 };
  /** Bozuk yedekten gelen alanları temizler (yerinde). Döner: atılan kayıt sayısı. */
  function repair(D) {
    let n = 0; const g = D.garanti, out = {};
    ['belgeAdres', 'belgeTel', 'belgeNot', 'garantiMetin'].forEach(k => { if (typeof D.cfg[k] !== 'string') D.cfg[k] = ''; });
    D.cfg.garantiOnay = D.cfg.garantiOnay === true;
    if (g && typeof g === 'object' && !Array.isArray(g)) for (const k of Object.keys(g)) {
      const x = g[k];
      if (k.indexOf('|') > 0 && x && typeof x.no === 'string' && +x.ay > 0 && isFinite(+x.ay)) out[k] = { no: x.no.slice(0, 60), ay: Math.round(+x.ay), ts: +x.ts || 0 }; else n++;
    }
    D.garanti = out; return n;
  }

  /* ================= Canvas ================= */
  const FONT = '"DM Sans","Geist",system-ui,sans-serif', doc = root.document;
  const IMG = { W: 400, H: Infinity, M: 22 }, SCALE = 2.7, TALL = 1300;   // TALL: bundan uzun fiş sohbette okunmaz, PDF paylaşılır
  const setF = (g, z, b) => { g.font = (b ? '700 ' : '400 ') + z + 'px ' + FONT; };
  async function fonts() { try { await Promise.all(['400', '700'].flatMap(w => ['"DM Sans"', '"Geist"'].map(f => doc.fonts.load(w + ' 20px ' + f, 'Şığ₺')))); } catch (e) { } }
  const measure = () => { const g = doc.createElement('canvas').getContext('2d'); return (s, z, b) => { setF(g, z, b); return g.measureText(s).width; }; };
  function draw(ops, W, H, k) {
    const cv = doc.createElement('canvas'); cv.width = Math.round(W * k); cv.height = Math.round(H * k);
    const g = cv.getContext('2d'); g.scale(k, k); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, W, H); g.textBaseline = 'alphabetic';
    for (const p of ops) {
      if (p.k === 't') { setF(g, p.z, p.b); g.fillStyle = p.c; g.fillText(p.s, p.x, p.y); }
      else if (p.k === 'r') {
        g.beginPath(); if (p.rad && g.roundRect) g.roundRect(p.x, p.y, p.w, p.h, p.rad); else g.rect(p.x, p.y, p.w, p.h);
        g.fillStyle = p.f; g.fill(); if (p.st) { g.strokeStyle = p.st; g.lineWidth = 1; g.stroke(); }
      } else {
        const q = qrRuns(p.s); if (!q) continue;
        g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000';   // tam piksele oturur: bulanık kenar okumayı zorlaştırır
        const u = Math.floor(p.w * k / q.n), x = Math.round(p.x * k), y = Math.round(p.y * k); q.runs.forEach(r => g.fillRect(x + r[0] * u, y + r[1] * u, r[2] * u, u)); g.restore();
      }
    }
    return cv;
  }
  const toBlob = (cv, type, q) => new Promise((ok, no) => cv.toBlob(b => (b ? ok(b) : no(new Error('görsel oluşturulamadı'))), type, q));
  async function files(m) {
    await fonts();
    const w = measure(), L = layout(m, Object.assign({ w }, IMG)), tall = L.h > TALL, pg = [];
    const png = await toBlob(draw(L.pages[0], L.W, L.h, Math.min(SCALE, 12000 / L.h)), 'image/png');
    if (canText(m)) return { png, pdf: new Blob([pdfVector(m)], { type: 'application/pdf' }), tall };
    for (const ops of layout(m, Object.assign({ w }, A4)).pages) {
      const cv = draw(ops, A4.W, A4.H, 3), b = await toBlob(cv, 'image/jpeg', .92);
      pg.push({ w: cv.width, h: cv.height, bin: new Uint8Array(await b.arrayBuffer()) }); cv.width = cv.height = 0;   // bellek hemen boşalsın
    }
    return { png, pdf: new Blob([pdfFile(pg, A4.W, A4.H)], { type: 'application/pdf' }), tall };
  }

  /* ================= Ekran ================= */
  let U = null, cur = null, seq = 0;      // cur: {kind, id/key, model, files, name, party}
  const init = u => { U = u; };
  const F = { fq: n => U.fq(n), date: ts => U.dfl.format(ts), money: (v, c) => U.cfx(v, c) };
  const $ = s => doc.querySelector(s);
  const btn = (a, v, t, c) => '<button class="btn' + (c || '') + '" data-a="' + a + '" data-v="' + U.esc(v) + '">' + t + '</button>';
  const list = moves => certs(U.D, U.IDX, moves, U.addMonths, Date.now());
  const byKey = key => { const m = U.IDX.byId[key.slice(0, key.indexOf('|'))]; if (!m) return null; return list(m.doc ? saleMoves(U.D, m.doc) : [m]).find(c => c.key === key) || null; };

  /** Satış belgesi penceresindeki düğmeler. */
  function docButtons(d) {
    if (d.kind !== 'sale') return '';
    const n = d.status === 'void' ? 0 : list(saleMoves(U.D, d.id)).length;
    return '<div class="btn-row">' + btn('blfis', d.id, 'Bilgi fişi hazırla') + (root.SSYazici ? root.SSYazici.button(d.id) : '') + (n ? btn('blgarl', d.id, 'Garanti belgesi hazırla') : '') + '</div>';
  }
  /** Seri numarası kartındaki düğmeler (r: IDX.sn kaydı). */
  function serialButtons(r) {
    const m = r.sale && U.IDX.byId[r.sale.id]; if (!m || r.inStock) return '';
    return '<div class="btn-row">' + btn('blgar', m.id + '|' + lc(r.sn), 'Garanti belgesi hazırla', ' primary') + (m.doc && U.D.docs[m.doc] ? btn('blfis', m.doc, 'Bilgi fişi hazırla') : '') + '</div>';
  }
  const label = c => U.itemLabel(c.mv.sku) + (c.sn ? ' · ' + c.sn : '');
  function openList(id) {
    const l = list(saleMoves(U.D, id)), d = U.D.docs[id];
    if (!l.length) { U.toast('Bu satışta garanti süresi olan ürün yok.'); return; }
    if (l.length === 1) { openCert(l[0].key); return; }
    U.openSheet('<h3>Hangi ürünün garanti belgesi?</h3><div class="row-s">' + U.esc(d.no) + ' · ' + l.length + ' ürün</div><div class="list" style="margin-top:12px">' + l.map(c =>
      '<button class="row" data-a="blgar" data-v="' + U.esc(c.key) + '"><div class="row-h"><div class="grow"><div class="row-t">' + U.esc(U.itemLabel(c.mv.sku)) + '</div><div class="row-s">' + (c.sn ? 'Seri ' + U.esc(c.sn) : U.fq(c.q) + ' adet') + (c.ok ? ' · bitiş ' + U.dfl.format(c.end) : '') + '</div></div><div class="qty">' +
      (c.ok ? '<span class="pill ' + (c.over ? 'off">Süresi bitti' : 'ok">' + c.ay + ' ay') : '<span class="pill off">' + ({ iptal: 'İptal', iade: 'İade', stokta: 'Stokta', suresiz: 'Süre yok' })[c.st]) + '</span></div></div></button>').join('') +
      '</div><div class="btn-row">' + btn('doc', id, 'Belgeye dön') + '<button class="btn" data-a="close">Kapat</button></div>');
  }
  const note = (t, extra) => '<div class="hint bl-n">' + t + (extra || '') + '</div>';
  function shopNotes() {
    const s = shop(U.D), miss = [!s.name && 'mağaza adı', !s.addr && 'adres', !s.tel && 'telefon'].filter(Boolean);
    return miss.length ? note('Belgede ' + miss.join(', ') + ' yazmıyor.', U.can('ayarlar') ? ' <button class="linkbtn" data-a="blgoset">Ayarlarda doldur</button>' : '') : '';
  }
  function certMsg(c) {
    const p = U.partyName(c.mv.pt), s = shop(U.D);
    return 'Merhaba' + (p ? ' ' + p : '') + ', ürününüzün garanti bilgileri:\n' + [c.it.brand, c.it.model].filter(Boolean).join(' ') + (c.sn ? '\nSeri no: ' + c.sn : '') + '\nBelge no: ' + c.no +
      '\nGaranti: ' + U.dfl.format(c.mv.ts) + ' – ' + U.dfl.format(c.end) + (s.name ? '\n' + s.name : '');
  }
  function fisMsg(d, m) {
    const p = U.partyName(d.party), t = m.tot.find(x => x[2]);
    return 'Merhaba' + (p ? ' ' + p : '') + ', ' + U.dfl.format(d.ts) + ' tarihli alışverişinizin bilgileri:\nBelge no: ' + d.no + '\nToplam: ' + t[1] + (m.bad ? '\nBu satış iptal edildi.' : '') + '\n' + FIS_NOT + '.' + (m.shop.name ? '\n' + m.shop.name : '');
  }
  function openCert(key) {
    const c = byKey(key); if (!c) { U.toast('Satış kaydı bulunamadı.'); return; }
    if (!c.ok) {
      cur = null;
      U.openSheet('<h3>Garanti belgesi verilemiyor</h3><div class="row-s">' + U.esc(label(c)) + '</div><div class="card warn" style="margin-top:12px"><b>' + U.esc(c.why) + '</b>' + (c.given ? '<div class="row-s">Daha önce verilen ' + U.esc(c.no) + ' numaralı belge artık geçersizdir.</div>' : '') + '</div>' +
        '<div class="btn-row">' + (c.st === 'suresiz' && U.can('urun') ? btn('edit', c.mv.sku, 'Ürünü düzenle', ' primary') : '') + (c.doc ? btn('doc', c.doc.id, 'Belgeyi aç') : '') + '<button class="btn" data-a="close">Kapat</button></div>');
      return;
    }
    const D = U.D, warn = (D.cfg.garantiOnay ? '' : note('<b>Koşullar metni şablondur.</b> Yasal metin değildir; müşteriye vermeden önce mağazanıza uyduğunu kontrol edin.', U.can('ayarlar') ? ' <button class="linkbtn" data-a="blgoset">Metni aç</button>' : '')) +
      (c.over ? note('Bu ürünün garantisi ' + U.dfl.format(c.end) + ' günü bitti.') : '') +
      (c.given && c.warr && c.warr !== c.ay ? note('Bu belge ' + c.ay + ' ay olarak verildi; ürün kartında şimdi ' + c.warr + ' ay yazıyor.', U.can('urun') ? ' <button class="linkbtn" data-a="blyeni" data-v="' + U.esc(key) + '">Belgeyi ' + c.warr + ' aya çevir</button>' : '') : '');
    show({ kind: 'gb', key, id: c.doc && c.doc.id, model: certModel(D, c, F), name: 'garanti-' + c.no, party: c.mv.pt, title: 'Garanti belgesi', sub: c.no + ' · ' + label(c), msg: certMsg(c) }, warn + shopNotes());
  }
  function openReceipt(id) {
    const d = U.D.docs[id]; if (!d || d.kind !== 'sale') { U.toast('Satış belgesi bulunamadı.'); return; }
    const m = receiptModel(U.D, U.IDX, d, F);
    show({ kind: 'fis', id, model: m, name: 'bilgi-fisi-' + d.no, party: d.party, title: 'Bilgi fişi', sub: d.no + ' · ' + FIS_NOT, msg: fisMsg(d, m) }, (m.bad ? note('Bu satış iptal edildi; fişin üstünde yazar.') : '') + shopNotes());
  }
  const waHref = () => { const S = root.SSServis, ph = S ? S.waPhone((U.D.parties[cur.party] || {}).phone) : ''; return 'https://wa.me/' + ph + '?text=' + encodeURIComponent(($('#bl-msg') || {}).value || cur.msg); };
  async function show(c, notes) {
    if (cur && cur.url) URL.revokeObjectURL(cur.url);
    cur = c; const my = c.no = ++seq;
    U.openSheet('<h3>' + c.title + '</h3><div class="row-s">' + U.esc(c.sub) + '</div>' + notes + '<div class="bl-on" id="bl-on" aria-live="polite">Hazırlanıyor…</div><div id="bl-tall"></div>' +
      '<div class="btn-row"><button class="btn primary" data-a="blpay" disabled>Paylaş</button><button class="btn" data-a="blpdf" disabled>PDF kaydet</button><button class="btn" data-a="blpng" disabled>Görseli kaydet</button></div>' +
      '<label class="bl-m">WhatsApp mesajı<textarea id="bl-msg" rows="5" maxlength="1500">' + U.esc(c.msg) + '</textarea></label>' +
      '<div class="btn-row"><a class="btn" id="bl-wa" data-a="blwa" target="_blank" rel="noopener">WhatsApp taslağı aç</a></div>' +
      '<div class="row-s bl-h">Taslakta yalnız yazı olur. Belgeyi eklemek için önce “Görseli kaydet”e dokunun, sonra sohbette kendiniz ekleyip gönderin.</div>' +
      '<div class="btn-row">' + (c.id ? btn('doc', c.id, 'Satış belgesine dön') : '') + '<button class="btn" data-a="close">Kapat</button></div>');
    $('#bl-wa').href = waHref(); $('#bl-msg').addEventListener('input', () => { const a = $('#bl-wa'); if (a) a.href = waHref(); });
    let f; try { f = await files(c.model); } catch (e) { if (seq === my && $('#bl-on')) $('#bl-on').textContent = 'Belge hazırlanamadı: ' + (e.message || e); return; }
    if (seq !== my || !$('#bl-on')) return;
    c.files = f; c.url = URL.createObjectURL(f.png);
    const im = doc.createElement('img'); im.alt = c.title + ' önizlemesi'; im.src = c.url; $('#bl-on').replaceChildren(im);
    if (f.tall) $('#bl-tall').innerHTML = note('Fiş uzun olduğu için “Paylaş” PDF gönderir; görsel sohbette okunmayabilir.');
    ['blpay', 'blpdf', 'blpng'].forEach(a => { const b = $('#sheetHost [data-a="' + a + '"]'); if (b) b.disabled = false; });
  }
  /** Belge dışarı verilirken: kayıt hâlâ geçerli mi bakılır (başka cihaz satışı iptal etmiş olabilir), garanti süresi sabitlenir. */
  function give() {
    if (cur.kind !== 'gb') {
      const d = U.D.docs[cur.id], ok = d && JSON.stringify(receiptModel(U.D, U.IDX, d, F)) === JSON.stringify(cur.model);
      if (!ok) { U.toast('Satış kaydı değişti; fiş yenilendi.'); if (d) openReceipt(cur.id); return false; } return true;
    }
    const c = byKey(cur.key);
    if (!c || !c.ok || JSON.stringify(certModel(U.D, c, F)) !== JSON.stringify(cur.model)) { U.toast('Satış kaydı değişti; belge yenilendi.'); openCert(cur.key); return false; }
    if (!c.given) { store(U.D)[c.key] = { no: c.no, ay: c.ay, ts: Date.now() }; U.audit('Garanti belgesi verildi', c.mv.sku, c.no + (c.sn ? ' · seri ' + c.sn : '') + ' · ' + c.ay + ' ay'); U.changed(null); }
    return true;
  }
  const T = () => root.SSTelefon;
  async function save(name, blob) { if (T() && T().native) { const r = await T().saveBlob(name, blob); U.toast(r.ok ? 'Kaydedildi: ' + (r.path || name) : 'Kaydedilemedi: ' + (r.error || 'bilinmeyen hata')); } else await U.saveBlob(name, blob); }
  async function share() {
    const pdf = cur.files.tall, name = cur.name + (pdf ? '.pdf' : '.png'), blob = pdf ? cur.files.pdf : cur.files.png;
    if (T()) { const r = await T().shareBlob(name, blob); if (r.saved) U.toast('Paylaşma bu cihazda yok; dosya indirildi.'); else if (!r.ok && !r.aborted) U.toast('Paylaşılamadı: ' + (r.error || 'bilinmeyen hata')); return; }
    await U.saveBlob(name, blob);
  }

  /* ---------- Ayarlar ---------- */
  function settings() {
    const c = U.D.cfg, e = U.esc;
    return '<div class="card form sx-card"><div class="hint">Mağaza adı “Mağaza” bölümünden gelir. Buradakiler garanti belgesinde ve bilgi fişinde görünür.</div>' +
      '<label>Mağaza adresi<textarea id="bl-adres" rows="2" maxlength="400" placeholder="Sokak, no, ilçe / il">' + e(c.belgeAdres) + '</textarea></label>' +
      '<label>Müşteriye görünen telefon<input type="tel" id="bl-tel" maxlength="60" value="' + e(c.belgeTel) + '" placeholder="0212 xxx xx xx"></label>' +
      '<label><span>Alt not <span class="opt">isteğe bağlı</span></span><input type="text" id="bl-not" maxlength="300" value="' + e(c.belgeNot) + '" placeholder="Örn. Bizi tercih ettiğiniz için teşekkürler"></label>' +
      '<label>Garanti koşulları<textarea id="bl-kosul" rows="9" maxlength="3000">' + e(c.garantiMetin || KOSUL) + '</textarea></label>' +
      '<div class="hint"><b>Bu metin şablondur, yasal metin değildir.</b> Kendi garanti koşullarınıza ve mevzuata uyduğunu siz kontrol edin; emin değilseniz bir uzmana danışın.</div>' +
      '<label class="check"><input type="checkbox" id="bl-onay"' + (c.garantiOnay ? ' checked' : '') + '><span>Metni kontrol ettim, mağazama uygun<small>İşaretleyince belge hazırlarken uyarı çıkmaz.</small></span></label>' +
      '<div class="btn-row"><button class="btn primary" data-a="blset">Belge ayarlarını kaydet</button><button class="btn" data-a="bldef">Şablon metne dön</button></div></div>';
  }
  function saveSettings() {
    const v = id => str($(id).value), c = U.D.cfg, t = v('#bl-kosul'), m = !t || t === KOSUL ? '' : t;
    Object.assign(c, { belgeAdres: v('#bl-adres'), belgeTel: v('#bl-tel'), belgeNot: v('#bl-not'), garantiMetin: m, garantiOnay: $('#bl-onay').checked });
    U.audit('Belge ayarları güncellendi', '', 'garanti metni ' + (m ? 'mağazanın' : 'şablon') + (c.garantiOnay ? ', kontrol edildi' : '')); U.changed(null); U.toast('Belge ayarları kaydedildi');
  }

  /** Düğmeler. İşlediyse true. Yetki denetimi app.js'teki ACT_PERM'dedir. */
  async function act(a, v) {
    if (!U || a.slice(0, 2) !== 'bl') return false;
    switch (a) {
      case 'blfis': openReceipt(v); return true;
      case 'blgarl': openList(v); return true;
      case 'blgar': openCert(v); return true;
      case 'blpay': if (cur && cur.files && give()) await share(); return true;
      case 'blpdf': if (cur && cur.files && give()) await save(cur.name + '.pdf', cur.files.pdf); return true;
      case 'blpng': if (cur && cur.files && give()) await save(cur.name + '.png', cur.files.png); return true;
      case 'blwa': return true;
      case 'blyeni': { const c = byKey(v); if (!c || !c.ok || !c.given || !c.warr) return true; const eski = c.ay; store(U.D)[v].ay = c.warr; U.audit('Garanti süresi değişti', c.mv.sku, c.no + ' · ' + eski + ' → ' + c.warr + ' ay'); U.changed(null); openCert(v); return true; }
      case 'blgoset': U.closeSheet(); U.go('set'); setTimeout(() => { const e = $('#sx-belge'); if (e) e.scrollIntoView({ block: 'start' }); }, 400); return true;
      case 'blset': saveSettings(); return true;
      case 'bldef': $('#bl-kosul').value = KOSUL; $('#bl-onay').checked = false; U.toast('Şablon metin geldi. Kalıcı olması için kaydedin.'); return true;
    }
    return false;
  }
  // WhatsApp bağlantısı: geçersizleşmiş belge için taslak açılmasın (dokunma, bağlantı açılmadan önce yakalanır)
  if (doc) doc.addEventListener('click', e => { const a = e.target.closest && e.target.closest('#bl-wa'); if (a && cur && U.can('islem.satis') && !give()) e.preventDefault(); }, true);

  return { KOSUL, FIS_NOT, certs, saleMoves, certModel, receiptModel, layout, wrap, pdfFile, pdfVector, canText, qrRuns, qrText, repair, init, act, settings, docButtons, serialButtons, files };
});
