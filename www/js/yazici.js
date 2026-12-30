/* StokShizu — Bluetooth fiş yazıcısı (SSYazici). Satış bilgi fişini 58 ya da 80 mm rulo kâğıda basar.
 * Fiş resim olarak gönderilir (ESC/POS "GS v 0"): yazıcının Türkçe harf tablosuna bağlı kalınmaz.
 * İçerik SSBelge.receiptModel'dendir; "mali değeri yoktur" satırı her fişte basılır. Ayar bu cihaza özeldir. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(root); else root.SSYazici = f(root); })(typeof self !== 'undefined' ? self : globalThis, function (root) {
  'use strict';
  const KEY = 'stokshizu-yazici', EN = { 58: 384, 80: 576 }, SERIT = 128, doc = root.document;

  /* ---------- fiş -> satırlar ---------- */
  /** o: {W, w(metin, punto, kalın)} → {ops:[{s,x,y,z,b}|{line:y}], h} */
  function layout(m, o) {
    const wrap = root.SSBelge ? root.SSBelge.wrap : require('./belge.js').wrap, W = o.W, M = 4, ops = []; let y = 6;
    const T = (s, z, b, al) => { for (const l of wrap(s, W - 2 * M, t => o.w(t, z, b))) { y += z; ops.push({ s: l, x: al === 'c' ? (W - o.w(l, z, b)) / 2 : M, y, z, b: !!b }); y += Math.round(z * .32); } };
    const iki = (a, r, z, b) => { const rw = o.w(r, z, b), sol = wrap(a, Math.max(W * .3, W - 2 * M - rw - 10), t => o.w(t, z, b)); if (rw > W * .66) { T(a, z, b); for (const l of wrap(r, W - 2 * M, t => o.w(t, z, b))) { y += z; ops.push({ s: l, x: W - M - o.w(l, z, b), y, z, b: !!b }); y += Math.round(z * .32); } return; } sol.forEach((l, i) => { y += z; ops.push({ s: l, x: M, y, z, b: !!b }); if (i === sol.length - 1) ops.push({ s: r, x: W - M - rw, y, z, b: !!b }); y += Math.round(z * .32); }); };
    const cizgi = () => { y += 8; ops.push({ line: y }); y += 8; };
    if (m.shop.name) T(m.shop.name, 30, 1, 'c'); if (m.shop.addr) T(m.shop.addr, 20, 0, 'c'); if (m.shop.tel) T(m.shop.tel, 20, 0, 'c');
    y += 6; T(m.title, 26, 1, 'c'); if (m.bad) T(m.bad, 26, 1, 'c'); cizgi();
    for (const r of m.rows) iki(r[0], r[1], 22); cizgi();
    for (const l of m.lines) { T(l.t, 23, 1); iki(l.d, l.r, 22); if (l.sn) T(l.sn, 19); y += 5; } cizgi();
    for (const t of m.tot) iki(t[0], t[1], t[2] ? 30 : 22, t[2]);
    if (m.ret) T(m.ret, 20); cizgi();
    T(m.legal + '.', 20, 1, 'c'); if (m.shop.note) T(m.shop.note, 20, 0, 'c');
    return { ops, h: y + 6 };
  }
  /** 1 bit satırlar -> ESC/POS baytları. bits(x, y) siyah mı. */
  function escpos(W, H, bits, kes) {
    const bw = W >> 3, out = [0x1B, 0x40];
    for (let y0 = 0; y0 < H; y0 += SERIT) {
      const n = Math.min(SERIT, H - y0); out.push(0x1D, 0x76, 0x30, 0, bw & 255, bw >> 8, n & 255, n >> 8);
      for (let y = y0; y < y0 + n; y++) for (let b = 0; b < bw; b++) { let v = 0; for (let i = 0; i < 8; i++) if (bits(b * 8 + i, y)) v |= 128 >> i; out.push(v); }
    }
    out.push(0x1B, 0x64, 4); if (kes) out.push(0x1D, 0x56, 66, 0);
    return Uint8Array.from(out);
  }
  function resim(m, W) {
    const FONT = '"DM Sans","Geist",system-ui,sans-serif', cv = doc.createElement('canvas'); cv.width = W; let g = cv.getContext('2d', { willReadFrequently: true });
    const f = (z, b) => { g.font = (b ? '700 ' : '500 ') + z + 'px ' + FONT; }, L = layout(m, { W, w: (s, z, b) => { f(z, b); return g.measureText(s).width; } });
    cv.height = Math.ceil(L.h); g = cv.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, W, cv.height); g.fillStyle = '#000';
    for (const p of L.ops) if (p.line) g.fillRect(0, p.line, W, 2); else { f(p.z, p.b); g.fillText(p.s, p.x, p.y); }
    return cv;
  }

  /* ---------- ayar ve ekran ---------- */
  let X = null, l = null, surer = false; const T = () => root.SSTelefon, var_ = () => !!(T() && T().hasPrinter());
  const oku = () => { try { return JSON.parse(root.localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }, yaz = o => { try { root.localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { } };
  async function bas(m) {
    const s = oku(); if (!s.id) { sec(); return false; } if (surer) { X.toast('Önceki fiş basılıyor…'); return false; }
    surer = true; X.toast('Yazdırılıyor…', 15000);
    try {
      try { await Promise.all(['500', '700'].map(w => doc.fonts.load(w + ' 22px "DM Sans"', 'Şığ₺'))); } catch (e) { }
      const W = EN[s.mm] || EN[58], cv = resim(m, W), d = cv.getContext('2d').getImageData(0, 0, W, cv.height).data;
      const r = await T().print(s.id, escpos(W, cv.height, (x, y) => d[(y * W + x) * 4] < 150, s.kes)); X.toast(r.ok ? 'Fiş yazıcıya gönderildi' : r.error || 'Yazdırılamadı', r.ok ? 0 : 6000); return r.ok;
    } catch (e) { X.toast('Yazdırılamadı: ' + (e.message || e), 6000); return false; } finally { surer = false; }
  }
  function satis(id) { const m = X.model(id); if (m) return bas(m); }
  /** Satış kaydedilince çağrılır; ayar açıksa fişi basar. */
  function sonra(id) { if (var_() && oku().id && oku().oto) satis(id); }
  async function sec() {
    X.openSheet('<h3>Fiş yazıcısı</h3><div class="loading">Eşleştirilmiş cihazlar okunuyor…</div>'); const r = await T().printers(); l = r.ok ? r.list.slice().sort((a, b) => b.printer - a.printer) : [];
    X.openSheet('<h3>Fiş yazıcısı</h3>' + (r.ok ? '' : '<div class="err">' + X.esc(r.error || 'Yazıcılar okunamadı.') + '</div>') + (l.length ? '<div class="list" style="margin-top:12px">' + l.map((x, i) => '<button class="row" data-a="yzsec" data-v="' + i + '"><div class="row-t">' + X.esc(x.name) + '</div><div class="row-s">' + (x.printer ? 'Yazıcı' : 'Bluetooth cihazı') + ' · ' + X.esc(x.id) + '</div></button>').join('') + '</div>' : r.ok ? '<div class="card empty" style="margin-top:12px">Eşleştirilmiş cihaz yok.</div>' : '') +
      '<div class="hint" style="margin-top:12px">Yazıcınız listede yoksa önce telefonun Bluetooth ayarından eşleştirin (kod çoğu zaman 0000 ya da 1234), sonra listeyi yenileyin.</div><div class="btn-row"><button class="btn" data-a="yzliste">Listeyi yenile</button><button class="btn" data-a="close">Kapat</button></div>');
  }
  const sw = (id, on, t, d) => '<label class="sx-sw"><span><b>' + t + '</b><small>' + d + '</small></span><span class="switch-wrap"><input type="checkbox" role="switch" id="' + id + '"' + (on ? ' checked' : '') + '><i></i></span></label>';
  function settings() {
    if (!var_()) return ''; const s = oku();
    return '<div class="card form sx-card"><div class="sx-sub">' + X.phI('printer') + '<b>Bluetooth fiş yazıcısı</b></div>' + (s.id ? '<div class="row-s">Yazıcı: <b>' + X.esc(s.name) + '</b></div><label>Kâğıt genişliği<select id="yz-mm"><option value="58"' + (s.mm !== 80 ? ' selected' : '') + '>58 mm</option><option value="80"' + (s.mm === 80 ? ' selected' : '') + '>80 mm</option></select></label><div class="sx-sws">' +
      sw('yz-oto', s.oto, 'Her satıştan sonra bas', 'Satış kaydedilince bilgi fişi kendiliğinden basılır.') + sw('yz-kes', s.kes, 'Kâğıdı kes', 'Yazıcınızda otomatik kesici varsa açın.') + '</div><div class="btn-row"><button class="btn primary" data-a="yzdene">Deneme bas</button><button class="btn" data-a="yzliste">Yazıcıyı değiştir</button><button class="btn" data-a="yzkaldir">Kaldır</button></div>'
      : '<div class="hint">Satıştan sonra bilgi fişini rulo kâğıda basar. Bu fişin mali değeri yoktur.</div><button class="btn primary" data-a="yzliste">Yazıcı seç</button>') + '</div>';
  }
  const button = id => var_() ? '<button class="btn" data-a="yzfis" data-v="' + X.esc(id) + '">Yazıcıdan bas</button>' : '';
  function act(a, v) {
    if (a === 'yzliste') sec(); else if (a === 'yzfis') satis(v); else if (a === 'yzkaldir') { yaz({}); X.render(); }
    else if (a === 'yzsec') { const x = l && l[+v]; if (x) { yaz(Object.assign({ mm: 58, oto: false }, oku(), { id: x.id, name: x.name })); X.closeSheet(); X.render(); X.toast('Yazıcı seçildi: ' + x.name); } }
    else if (a === 'yzdene') bas({ shop: X.shop(), title: 'DENEME FİŞİ', rows: [['Tarih', new Date().toLocaleString('tr-TR')]], lines: [{ t: 'Türkçe harfler: ğüşıöç ĞÜŞİÖÇ ₺', d: '2 × 1.250,50 ₺', r: '2.501,00 ₺' }], tot: [['Toplam', '2.501,00 ₺', 1]], legal: 'Bilgi fişidir, mali değeri yoktur' });
    else return false; return true;
  }
  function init(ctx) { X = ctx; doc.addEventListener('change', e => { const k = { 'yz-mm': 'mm', 'yz-oto': 'oto', 'yz-kes': 'kes' }[e.target.id]; if (k) { yaz(Object.assign(oku(), { [k]: k === 'mm' ? +e.target.value : e.target.checked })); X.toast('Kaydedildi'); } }); }
  return { layout, escpos, init, act, settings, button, sonra, satis };
});
