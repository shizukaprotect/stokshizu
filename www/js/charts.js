/* StokShizu — grafik katmanı (yalnızca görünüm). SVG/HTML dizesi üretir; veriyi değiştirmez.
 * Renkler viz.css'teki --c1…--c5 (kategori), --cx (diğer), --neg (eksi yön), --q1…--q4 (sıralı) değişkenlerinden gelir.
 * Her işaretin üzerine gelince / odaklanınca ipucu balonu açılır (data-tip). Balon içeriği
 * textContent ile yazılır; ürün ve cari adları HTML olarak yorumlanmaz.
 * Kurallar: tek eksen, ince çizgi (2px), 4px yuvarlak uçlu çubuklar, 2px yüzey boşluğu,
 * iki ve daha fazla seride her zaman gösterge (legend). */
(function (root) {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tipAttr = o => ' data-tip="' + esc(JSON.stringify(o)) + '"';
  const f1 = n => (Math.round(n * 10) / 10).toFixed(1);

  /** Telefonda çizim alanı ekrana göre daralır; yoksa eksen yazıları küçülüp okunmaz oluyordu. */
  const dar = () => typeof innerWidth === 'number' && innerWidth < 600, en = w => dar() ? Math.min(w, Math.max(280, innerWidth - 70)) : w;

  /** Okunaklı eksen adımları: 0 / 1.000 / 2.000 gibi. */
  function ticks(min, max, n) {
    if (max - min < 4 && Math.abs(max) < 4 && Math.abs(min) < 4) { max = Math.max(max, min + 4); }
    const span = max - min, raw = span / (n || 4), mag = Math.pow(10, Math.floor(Math.log10(raw))), r = raw / mag;
    const step = (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * mag;
    const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step, out = [];
    for (let v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v * 1e6) / 1e6);
    return out;
  }
  const compact = v => {
    const a = Math.abs(v), s = v < 0 ? '−' : '';
    if (a >= 1e6) return s + (a / 1e6).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ' Mn';
    if (a >= 1e3) return s + (a / 1e3).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ' B';
    return s + a.toLocaleString('tr-TR', { maximumFractionDigits: 0 });
  };
  function legend(items, kind) {
    return '<div class="lg">' + items.map(i => '<span><i class="' + (kind === 'line' ? 'ln' : 'sw') + '" style="--k:' + i.color + '"></i>' + esc(i.label) + '</span>').join('') + '</div>';
  }

  /** Alan grafiği (zaman serisi). o = {data:[{x, t, v:{key:num}}], series:[{key,label,color}], fmt, h, id} */
  function area(o) {
    const W = en(o.w || 680), H = o.h || 220, L = 46, R = 12, T = 12, B = 26, n = o.data.length, S = o.series;
    const all = []; o.data.forEach(d => S.forEach(s => all.push(d.v[s.key] || 0)));
    const tk = ticks(Math.min(0, ...all), Math.max(0, ...all), 4), lo = tk[0], hi = tk[tk.length - 1];
    const x = i => L + (n <= 1 ? (W - L - R) / 2 : i * (W - L - R) / (n - 1)), y = v => T + (hi - v) / (hi - lo) * (H - T - B);
    let g = '';
    tk.forEach(v => { g += '<line class="gl" x1="' + L + '" x2="' + (W - R) + '" y1="' + f1(y(v)) + '" y2="' + f1(y(v)) + '"/><text class="ax" x="' + (L - 8) + '" y="' + f1(y(v) + 3.5) + '" text-anchor="end">' + compact(v) + '</text>'; });
    if (lo < 0) g += '<line class="zl" x1="' + L + '" x2="' + (W - R) + '" y1="' + f1(y(0)) + '" y2="' + f1(y(0)) + '"/>';
    const every = Math.max(1, Math.ceil(n / (dar() ? 5 : 7)));
    o.data.forEach((d, i) => { if (i % every === 0 || i === n - 1) g += '<text class="ax" x="' + f1(x(i)) + '" y="' + (H - 8) + '" text-anchor="' + (i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle') + '">' + esc(d.x) + '</text>'; });
    let marks = '';
    S.forEach(s => {
      const pts = o.data.map((d, i) => [x(i), y(d.v[s.key] || 0)]);
      const line = pts.map((p, i) => (i ? 'L' : 'M') + f1(p[0]) + ' ' + f1(p[1])).join(' ');
      if (!s.noFill) marks += '<path class="wash" d="' + line + ' L' + f1(pts[n - 1][0]) + ' ' + f1(y(Math.max(lo, 0))) + ' L' + f1(pts[0][0]) + ' ' + f1(y(Math.max(lo, 0))) + ' Z" style="fill:' + s.color + '"/>';
      marks += '<path class="ln2 draw" d="' + line + '" style="stroke:' + s.color + '" pathLength="1"/>';
      const lp = pts[n - 1];
      marks += '<circle class="dot" cx="' + f1(lp[0]) + '" cy="' + f1(lp[1]) + '" r="4" style="fill:' + s.color + '"/>';
    });
    let hit = '', bw = n > 1 ? (W - L - R) / (n - 1) : W - L - R;
    o.data.forEach((d, i) => {
      hit += '<rect class="hit" x="' + f1(x(i) - bw / 2) + '" y="' + T + '" width="' + f1(bw) + '" height="' + (H - T - B) + '" data-x="' + f1(x(i)) + '"' +
        tipAttr({ t: d.t || d.x, r: S.map(s => [s.color, s.label, o.fmt(d.v[s.key] || 0)]) }) + '/>';
    });
    return (S.length > 1 ? legend(S, 'line') : '') +
      '<svg class="ch" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || 'Grafik') + '">' + g + marks +
      '<line class="xh" x1="0" x2="0" y1="' + T + '" y2="' + (H - B) + '"/>' + hit + '</svg>';
  }

  /** Sütun grafiği; bir ya da iki seri, eksi değer destekli. o = {data:[{x,t,v:{key}}], series, fmt, h} */
  function columns(o) {
    const W = en(o.w || 680), H = o.h || 220, L = 46, R = 8, T = 12, B = 26, n = o.data.length, S = o.series;
    const all = []; o.data.forEach(d => S.forEach(s => all.push(d.v[s.key] || 0)));
    const tk = ticks(Math.min(0, ...all), Math.max(0, ...all), 4), lo = tk[0], hi = tk[tk.length - 1];
    const y = v => T + (hi - v) / (hi - lo) * (H - T - B), z = y(0);
    const band = (W - L - R) / n, gw = Math.min(band * 0.72, S.length * 24 + (S.length - 1) * 2), bw = (gw - (S.length - 1) * 2) / S.length;
    let g = '';
    tk.forEach(v => { g += '<line class="' + (v === 0 ? 'zl' : 'gl') + '" x1="' + L + '" x2="' + (W - R) + '" y1="' + f1(y(v)) + '" y2="' + f1(y(v)) + '"/><text class="ax" x="' + (L - 8) + '" y="' + f1(y(v) + 3.5) + '" text-anchor="end">' + compact(v) + '</text>'; });
    const every = Math.max(1, Math.ceil(n / (dar() ? 6 : 12)));
    let marks = '';
    o.data.forEach((d, i) => {
      const cx = L + band * i + band / 2;
      if (i % every === 0) g += '<text class="ax" x="' + f1(cx) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(d.x) + '</text>';
      S.forEach((s, k) => {
        const v = d.v[s.key] || 0, x0 = cx - gw / 2 + k * (bw + 2), top = y(Math.max(v, 0)), bot = y(Math.min(v, 0)), h = Math.max(1, bot - top), r = Math.min(4, bw / 2, h);
        const p = v >= 0
          ? 'M' + f1(x0) + ' ' + f1(bot) + 'V' + f1(top + r) + 'Q' + f1(x0) + ' ' + f1(top) + ' ' + f1(x0 + r) + ' ' + f1(top) + 'H' + f1(x0 + bw - r) + 'Q' + f1(x0 + bw) + ' ' + f1(top) + ' ' + f1(x0 + bw) + ' ' + f1(top + r) + 'V' + f1(bot) + 'Z'
          : 'M' + f1(x0) + ' ' + f1(top) + 'V' + f1(bot - r) + 'Q' + f1(x0) + ' ' + f1(bot) + ' ' + f1(x0 + r) + ' ' + f1(bot) + 'H' + f1(x0 + bw - r) + 'Q' + f1(x0 + bw) + ' ' + f1(bot) + ' ' + f1(x0 + bw) + ' ' + f1(bot - r) + 'V' + f1(top) + 'Z';
        marks += '<path class="bar grow" d="' + p + '" style="fill:' + (v < 0 && s.neg ? s.neg : s.color) + ';transform-origin:0 ' + f1(z) + 'px;animation-delay:' + (i * 25) + 'ms" tabindex="0"' +
          tipAttr({ t: d.t || d.x, r: S.map(q => [q.color, q.label, o.fmt(d.v[q.key] || 0)]) }) + '/>';
      });
    });
    return (S.length > 1 ? legend(S, 'bar') : '') + '<svg class="ch" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || 'Grafik') + '">' + g + marks + '</svg>';
  }

  /** Halka (parça-bütün, en fazla 6 dilim). o = {items:[{label,value,color}], center, sub, fmt} */
  function donut(o) {
    const tot = o.items.reduce((s, i) => s + Math.max(0, i.value), 0), R = 70, SW = 22, C = 2 * Math.PI * R;
    let off = 0, arcs = '';
    if (!tot) arcs = '<circle cx="100" cy="100" r="' + R + '" class="track" stroke-width="' + SW + '"/>';
    else o.items.forEach((it, i) => {
      const v = Math.max(0, it.value); if (!v) return;
      const len = v / tot * C, gap = o.items.filter(x => x.value > 0).length > 1 ? Math.min(2.5, len / 3) : 0;
      arcs += '<circle class="arc" cx="100" cy="100" r="' + R + '" stroke-width="' + SW + '" style="stroke:' + it.color + ';stroke-dasharray:' + f1(Math.max(0.1, len - gap)) + ' ' + f1(C) + ';stroke-dashoffset:' + f1(-off) + ';animation-delay:' + (i * 70) + 'ms" transform="rotate(-90 100 100)" tabindex="0"' +
        tipAttr({ t: it.label, r: [[it.color, '%' + (v / tot * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 }), o.fmt(v)]] }) + '/>';
      off += len;
    });
    const lg = '<div class="dlg">' + o.items.map(it => '<div><i class="sw" style="--k:' + it.color + '"></i><span class="grow">' + esc(it.label) + '</span><b class="num">' + (tot ? '%' + Math.round(Math.max(0, it.value) / tot * 100) : '—') + '</b></div>').join('') + '</div>';
    return '<div class="donut"><svg viewBox="0 0 200 200" role="img" aria-label="' + esc(o.label || 'Dağılım') + '">' + arcs +
      '<text x="100" y="98" text-anchor="middle" class="dc">' + esc(o.center) + '</text><text x="100" y="118" text-anchor="middle" class="ds">' + esc(o.sub || '') + '</text></svg>' + lg + '</div>';
  }

  /** Yatay çubuklar (sıralama). rows = [{label, sub, value, text, color, act, v}] */
  function hbars(rows, o) {
    o = o || {};
    const max = Math.max(1e-9, ...rows.map(r => Math.abs(r.value)));
    return '<div class="hb">' + rows.map((r, i) => '<' + (r.act ? 'button data-a="' + esc(r.act) + '" data-v="' + esc(r.v) + '"' : 'div') + ' class="hb-r"' + tipAttr({ t: r.label, r: [[r.color || 'var(--c1)', o.name || '', r.text]] }) + '>' +
      '<span class="hb-l"><b>' + esc(r.label) + '</b>' + (r.sub ? '<small>' + esc(r.sub) + '</small>' : '') + '</span>' +
      '<span class="hb-t"><i style="width:' + Math.max(1.5, Math.abs(r.value) / max * 100).toFixed(1) + '%;background:' + (r.color || 'var(--c1)') + ';animation-delay:' + (i * 50) + 'ms"></i></span>' +
      '<span class="hb-v num">' + esc(r.text) + '</span></' + (r.act ? 'button' : 'div') + '>').join('') + '</div>';
  }

  /** Karşılıklı çubuk: sağda alacak (bize borçlu), solda borç (bizim borcumuz). rows = [{label, value (+/−), text, act, v}] */
  function diverge(rows, o) {
    const max = Math.max(1e-9, ...rows.map(r => Math.abs(r.value)));
    return legend([{ label: o.pos, color: 'var(--c1)' }, { label: o.neg, color: 'var(--neg)' }], 'bar') +
      '<div class="dv">' + rows.map((r, i) => {
        const w = (Math.abs(r.value) / max * 50).toFixed(1), pos = r.value >= 0, col = pos ? 'var(--c1)' : 'var(--neg)';
        return '<button class="dv-r" data-a="' + esc(r.act || '') + '" data-v="' + esc(r.v || '') + '"' + tipAttr({ t: r.label, r: [[col, pos ? o.pos : o.neg, r.text]] }) + '>' +
          '<span class="dv-l">' + esc(r.label) + '</span><span class="dv-t"><i class="' + (pos ? 'p' : 'n') + '" style="width:' + w + '%;background:' + col + ';animation-delay:' + (i * 50) + 'ms"></i></span><span class="dv-v num">' + esc(r.text) + '</span></button>';
      }).join('') + '</div>';
  }

  /** Yığılmış tek çubuk (sıralı gruplar: yaşlandırma gibi). items = [{label,value,color}] */
  function stack(items, o) {
    const tot = items.reduce((s, i) => s + Math.max(0, i.value), 0);
    const segs = tot ? items.filter(i => i.value > 0).map(i => '<i style="flex:' + (i.value / tot).toFixed(4) + ';background:' + i.color + '"' + tipAttr({ t: i.label, r: [[i.color, '%' + Math.round(i.value / tot * 100), o.fmt(i.value)]] }) + ' tabindex="0"></i>').join('') : '<i class="empty" style="flex:1"></i>';
    return '<div class="stk">' + segs + '</div><div class="stk-l">' + items.map(i => '<div><i class="sw" style="--k:' + i.color + '"></i><span>' + esc(i.label) + '</span><b class="num">' + esc(o.fmt(i.value)) + '</b></div>').join('') + '</div>';
  }

  /** Isı takvimi: son N hafta, gün başına değer. days = [{k:'YYYY-AA-GG', v, t}] eskiden yeniye, Pazartesi başlar. */
  function heat(days, o) {
    const cell = 13, gap = 3, first = new Date(days[0].k + 'T12:00:00'), off = (first.getDay() + 6) % 7;
    const weeks = Math.ceil((days.length + off) / 7), W = 30 + weeks * (cell + gap), H = 7 * (cell + gap) + 18;
    const vals = days.map(d => d.v).filter(v => v > 0).sort((a, b) => a - b);
    const q = p => vals.length ? vals[Math.min(vals.length - 1, Math.floor(p * vals.length))] : 0, cut = [q(.25), q(.5), q(.75)];
    const lvl = v => v <= 0 ? 0 : v <= cut[0] ? 1 : v <= cut[1] ? 2 : v <= cut[2] ? 3 : 4;
    let s = '', lastM = -1;
    days.forEach((d, i) => {
      const j = i + off, wx = Math.floor(j / 7), wy = j % 7, dt = new Date(d.k + 'T12:00:00');
      if (wy === 0 || i === 0) { const m = dt.getMonth(); if (m !== lastM && wx < weeks - 1) { s += '<text class="ax" x="' + (30 + wx * (cell + gap)) + '" y="9">' + dt.toLocaleDateString('tr-TR', { month: 'short' }) + '</text>'; lastM = m; } }
      s += '<rect class="hc l' + lvl(d.v) + '" x="' + (30 + wx * (cell + gap)) + '" y="' + (16 + wy * (cell + gap)) + '" width="' + cell + '" height="' + cell + '" rx="3" style="animation-delay:' + (wx * 18) + 'ms"' +
        tipAttr({ t: d.t, r: [['var(--q3)', o.name, o.fmt(d.v)]] }) + '/>';
    });
    ['Pzt', 'Çar', 'Cum'].forEach((l, i) => { s += '<text class="ax" x="0" y="' + (16 + (i * 2) * (cell + gap) + 10) + '">' + l + '</text>'; });
    return '<svg class="ch heat" viewBox="0 0 ' + W + ' ' + H + '" style="max-width:' + Math.round(W * 1.45) + 'px" role="img" aria-label="' + esc(o.label) + '">' + s + '</svg>' +
      '<div class="hl"><span>Az</span>' + [0, 1, 2, 3, 4].map(l => '<i class="hc l' + l + '"></i>').join('') + '<span>Çok</span></div>';
  }

  /** Küçük çizgi (stat kartı eğilimi). */
  function spark(vals, color) {
    const W = 120, H = 34, n = vals.length;
    if (n < 2) return '';
    let mx = Math.max(...vals), mn = Math.min(...vals); if (mx === mn) { mx += 1; mn -= 1; }
    const x = i => 2 + i * (W - 4) / (n - 1), y = v => H - 4 - (v - mn) / (mx - mn) * (H - 8);
    const d = vals.map((v, i) => (i ? 'L' : 'M') + f1(x(i)) + ' ' + f1(y(v))).join(' ');
    return '<svg class="sp" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true"><path d="' + d + ' L' + (W - 2) + ' ' + H + ' L2 ' + H + ' Z" style="fill:' + color + '" class="wash"/><path d="' + d + '" class="ln2" style="stroke:' + color + '"/><circle cx="' + f1(x(n - 1)) + '" cy="' + f1(y(vals[n - 1])) + '" r="3" style="fill:' + color + '" class="dot"/></svg>';
  }

  /** Doluluk göstergesi (risk limiti gibi). p = 0…1+ */
  function meter(p, label) {
    const cls = p >= 1 ? 'bad' : p >= 0.8 ? 'warn' : 'ok';
    return '<div class="mt ' + cls + '" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(p * 100) + '" aria-label="' + esc(label) + '"><i style="width:' + Math.min(100, p * 100).toFixed(1) + '%"></i></div>';
  }

  /** Ay kadranı: bir ayın günleri saat kadranı gibi dizilir; 1. gün tepenin hemen sağında, saat yönünde.
   *  Her dilim o günün cirosu (içten dışa parlayan lila), kesik halka günlük ortalama, ibre bugün.
   *  Kadran her temada logonun rozeti gibi gece siyahıdır. Ortadaki pencere günü logodaki gibi GG:AA yazar;
   *  üzerine gelinen ya da odaklanılan gün pencerede gösterilir (app.js: mdialHover).
   *  o = {days:[{d, gross, future, tip, sub, val}], len, today|null, best|null, avg, mm, def:{d, val, sub},
   *       anim: true → giriş hareketleri, a0: ibrenin başlayacağı açı (derece), label} */
  function monthDial(o) {
    const S = 320, c = S / 2, R = 156, r0 = 64, r1 = 124, n = o.len, step = 2 * Math.PI / n;
    const max = Math.max(1e-9, ...o.days.map(d => d.gross)), pad = 1.7 / ((r0 + r1) / 2);
    const P = (r, a) => f1(c + r * Math.sin(a)) + ' ' + f1(c - r * Math.cos(a)), XY = (r, a) => [c + r * Math.sin(a), c - r * Math.cos(a)];
    const dd = v => String(v).padStart(2, '0');
    const defs = '<defs>' +
      '<radialGradient id="mdCase" cx="50%" cy="38%" r="70%"><stop offset="0" stop-color="#1C1D23"/><stop offset=".62" stop-color="#101115"/><stop offset="1" stop-color="#0B0B0F"/></radialGradient>' +
      '<radialGradient id="mdBar" gradientUnits="userSpaceOnUse" cx="' + c + '" cy="' + c + '" r="' + r1 + '"><stop offset="' + f1(r0 / r1) + '" stop-color="#5A50DF"/><stop offset=".8" stop-color="#8F82FF"/><stop offset="1" stop-color="#B3AAFF"/></radialGradient>' +
      '<radialGradient id="mdSheen" cx="50%" cy="0%" r="75%"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".07"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>' +
      '<filter id="mdGlow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
      '</defs>';
    // kasa: gece siyahı, logodaki gibi lila ince çerçeve, üstte hafif ışık
    let g = '<g class="md-case"><circle cx="' + c + '" cy="' + c + '" r="' + R + '" fill="url(#mdCase)"/>' +
      '<circle cx="' + c + '" cy="' + c + '" r="' + R + '" fill="url(#mdSheen)"/>' +
      '<circle class="md-frame" cx="' + c + '" cy="' + c + '" r="' + (R - 1.2) + '"/>' +
      '<circle class="md-hair" cx="' + c + '" cy="' + c + '" r="' + (R - 7) + '"/></g>';
    // gün çizgileri ve rakamlar (1, 5, 10 … ve bugün)
    let tk = '';
    for (let d = 1; d <= n; d++) {
      const a = (d - 0.5) * step, major = d === 1 || d % 5 === 0, isT = d === o.today;
      const ri = major ? 139 : 142.5, ro = major ? 149 : 147.5;
      tk += '<line class="md-tick' + (major ? ' mj' : '') + (isT ? ' td' : '') + '" x1="' + P(ri, a).replace(' ', '" y1="') + '" x2="' + P(ro, a).replace(' ', '" y2="') + '" style="--i:' + d + '"/>';
      if (major || isT) { const [x, y] = XY(132, a); tk += '<text class="md-num' + (isT ? ' td' : '') + '" x="' + f1(x) + '" y="' + f1(y + 3.6) + '" text-anchor="middle" style="--i:' + d + '">' + d + '</text>'; }
    }
    // dilimler: geçmiş günler ışıldar, gelecek günler hayalet, satışsız gün küçük nokta
    const wedge = (ra, rb, a0, a1) => 'M' + P(ra, a0) + 'L' + P(rb, a0) + 'A' + rb + ' ' + rb + ' 0 0 1 ' + P(rb, a1) + 'L' + P(ra, a1) + 'A' + ra + ' ' + ra + ' 0 0 0 ' + P(ra, a0) + 'Z';
    let bars = '', ghosts = '', hits = '';
    o.days.forEach(x => {
      const a0 = (x.d - 1) * step + pad, a1 = x.d * step - pad, mid = (x.d - 0.5) * step;
      if (x.future) ghosts += '<path class="md-ghost" d="' + wedge(r0, r1, a0, a1) + '"/>';
      else if (x.gross > 0) {
        const len = Math.max(4, x.gross / max * (r1 - r0));
        bars += '<path class="md-bar' + (x.d === o.today ? ' td' : '') + '" data-d="' + x.d + '" d="' + wedge(r0, r0 + len, a0, a1) + '" style="--i:' + x.d + '"/>';
      } else { const [zx, zy] = XY(r0 + 4, mid); bars += '<circle class="md-zero" data-d="' + x.d + '" cx="' + f1(zx) + '" cy="' + f1(zy) + '" r="1.7" style="--i:' + x.d + '"/>'; }
      hits += '<path class="md-hit" d="' + wedge(r0 - 6, 151, (x.d - 1) * step, x.d * step) + '" tabindex="0" data-day="' + x.d + '" data-dd="' + dd(x.d) + '" data-val="' + esc(x.val) + '" data-sub="' + esc(x.sub) + '" aria-label="' + esc(x.tip) + '"/>';
    });
    // en iyi gün: gün çizgilerinin hizasında, içeri bakan lila üçgen
    let best = '';
    if (o.best) { const a = (o.best - 0.5) * step, [x1, y1] = XY(138.5, a), [x2, y2] = XY(149, a - 0.036), [x3, y3] = XY(149, a + 0.036);
      best = '<path class="md-best" d="M' + f1(x1) + ' ' + f1(y1) + 'L' + f1(x2) + ' ' + f1(y2) + 'L' + f1(x3) + ' ' + f1(y3) + 'Z"/>'; }
    // günlük ortalama halkası
    let avg = '';
    if (o.avg > 0) { const ra = r0 + Math.min(1, o.avg / max) * (r1 - r0); avg = '<circle class="md-avg" cx="' + c + '" cy="' + c + '" r="' + f1(ra) + '"/><text class="md-avgl" x="' + (c + 3) + '" y="' + f1(c - ra - 3) + '">ORT</text>'; }
    // merkez: guilloşe dokulu kadran ve logo biçiminde tarih penceresi (GG:AA)
    let guil = '<circle cx="' + c + '" cy="' + c + '" r="59" class="md-core"/>';
    for (let r = 8; r <= 56; r += 4) guil += '<circle cx="' + c + '" cy="' + c + '" r="' + r + '" class="md-guil"/>';
    const df = o.def;
    const win = '<g class="md-win"><rect x="' + (c - 44) + '" y="' + (c - 37) + '" width="88" height="34" rx="10" class="md-winbox"/>' +
      '<text class="md-dig md-dd" x="' + (c - 6.5) + '" y="' + (c - 12.5) + '" text-anchor="end">' + dd(df.d) + '</text>' +
      '<rect class="md-colon" x="' + (c - 2.4) + '" y="' + (c - 27.6) + '" width="4.8" height="4.8"/><rect class="md-colon" x="' + (c - 2.4) + '" y="' + (c - 17.6) + '" width="4.8" height="4.8"/>' +
      '<text class="md-dig md-mm" x="' + (c + 6.5) + '" y="' + (c - 12.5) + '" text-anchor="start">' + esc(o.mm) + '</text></g>' +
      '<text class="md-val" x="' + c + '" y="' + (c + 19) + '" text-anchor="middle">' + esc(df.val) + '</text>' +
      '<text class="md-sub" x="' + c + '" y="' + (c + 34) + '" text-anchor="middle">' + esc(df.sub) + '</text>';
    // ibre: siyah kılıflı beyaz kıl çizgisi, ucunda lila baklava; bugünün ortasını gösterir
    let hand = '';
    if (o.today) {
      const deg = ((o.today - 0.5) / n) * 360;
      hand = '<g class="md-hand" style="--a0:' + f1(o.a0 == null ? 0 : o.a0) + 'deg;--a1:' + f1(deg) + 'deg;transform:rotate(' + f1(deg) + 'deg)">' +
        '<line x1="' + c + '" y1="' + (c - r0 + 4) + '" x2="' + c + '" y2="' + (c - 143) + '" class="md-hand-c"/>' +
        '<line x1="' + c + '" y1="' + (c - r0 + 4) + '" x2="' + c + '" y2="' + (c - 143) + '" class="md-hand-l"/>' +
        '<circle cx="' + c + '" cy="' + (c - r0 + 4) + '" r="2.6" class="md-hand-e"/>' +
        '<path d="M' + c + ' ' + (c - 157) + 'L' + (c + 4.6) + ' ' + (c - 149) + 'L' + c + ' ' + (c - 141) + 'L' + (c - 4.6) + ' ' + (c - 149) + 'Z" class="md-pip"/></g>';
    }
    return '<svg class="ch mdial' + (o.anim ? ' in' : '') + '" viewBox="0 0 ' + S + ' ' + S + '" role="img" aria-label="' + esc(o.label || 'Ay kadranı') + '"' +
      ' data-def-dd="' + dd(df.d) + '" data-def-val="' + esc(df.val) + '" data-def-sub="' + esc(df.sub) + '">' + defs + g +
      '<g class="md-ticks">' + tk + '</g>' + ghosts + '<g class="md-bars">' + bars + '</g>' + avg + best + guil + win + hand + hits + '</svg>';
  }

  /** Stok yörüngesi: merkez = bugün; her ürün, stoğunun yeteceği gün kadar uzakta döner (logaritmik ölçek,
   *  halkalar 7 / 30 / 90 gün). En dış kuşak: 90 günde hiç satılmamış ürünler. Açı kategoriyi gösterir
   *  (her kategoriye bir dilim), büyüklük stok değerini, renk durumu (tedarik süresine göre).
   *  o = {items:[{label, days, value, color, level, cat, tip, act, v}], cats:[ad], label} — items acil olandan başlar.
   *  Durum yalnızca renkle verilmez: kritik ürünün çevresinde kesik halka, satılmayanın içi boştur; uzaklık da aynı bilgiyi taşır. */
  function orbit(o) {
    const S = 400, c = S / 2, rs = 26, rMax = 150, belt = 168, dMax = 180;
    const rad = d => d === Infinity ? belt : rs + 10 + (rMax - rs - 10) * Math.log1p(Math.min(d, dMax)) / Math.log1p(dMax);
    const cats = o.cats.length ? o.cats : [''], sw = 2 * Math.PI / cats.length, vmax = Math.max(1e-9, ...o.items.map(i => i.value));
    let g = '', rl = '';
    [[7, '7 gün'], [30, '30 gün'], [90, '90 gün']].forEach(([d, l]) => {
      const r = rad(d); g += '<circle class="orb-ring" cx="' + c + '" cy="' + c + '" r="' + f1(r) + '"/>';
      rl += '<text class="ax orb-rl" x="' + (c + 4) + '" y="' + f1(c - r - 3) + '">' + l + '</text>';   // ürünlerin üstünde, yüzey haleli
    });
    g += '<circle class="orb-belt" cx="' + c + '" cy="' + c + '" r="' + belt + '"/>';
    if (cats.length > 1) cats.forEach((name, k) => {
      const a = k * sw;
      g += '<line class="orb-sec" x1="' + f1(c + (rs + 6) * Math.sin(a)) + '" y1="' + f1(c - (rs + 6) * Math.cos(a)) + '" x2="' + f1(c + (belt + 10) * Math.sin(a)) + '" y2="' + f1(c - (belt + 10) * Math.cos(a)) + '"/>';
      const m = a + sw / 2, rl = belt + 18, x = c + rl * Math.sin(m), y = c - rl * Math.cos(m) + 4, sn = Math.sin(m);
      const nm = name.length > 14 ? name.slice(0, 13) + '…' : name;
      g += '<text class="ax orb-cat" x="' + f1(x) + '" y="' + f1(y) + '" text-anchor="' + (sn > 0.25 ? 'start' : sn < -0.25 ? 'end' : 'middle') + '">' + esc(nm) + '</text>';
    });
    const per = {}; o.items.forEach(it => { const k = Math.max(0, cats.indexOf(it.cat)); (per[k] = per[k] || []).push(it); });
    let marks = '';
    Object.keys(per).forEach(k => {
      const list = per[k], n = list.length;
      list.forEach((it, i) => {
        const a = k * sw + (i + 0.5) / n * sw, r = rad(it.days), pr = 4 + 7 * Math.sqrt(Math.max(0, it.value) / vmax);
        const x = c + r * Math.sin(a), y = c - r * Math.cos(a);
        marks += '<g class="orb-p lv-' + esc(it.level || 'rahat') + '"' + (it.act ? ' data-a="' + esc(it.act) + '" data-v="' + esc(it.v) + '"' : '') + ' tabindex="0" style="--dx:' + f1(c - x) + 'px;--dy:' + f1(c - y) + 'px;animation-delay:' + Math.min(900, i * 30 + k * 60) + 'ms"' + tipAttr(it.tip) + '>' +
          '<circle class="orb-hit" cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + f1(pr + 6) + '"/>' +
          (it.level === 'kritik' ? '<circle class="orb-halo" cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + f1(pr + 4) + '"/>' : '') + '<circle class="orb-dot" cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + f1(pr) + '" style="fill:' + it.color + '"/></g>';
      });
    });
    const sun = '<circle class="orb-glow" cx="' + c + '" cy="' + c + '" r="' + (rs + 10) + '"/><circle class="orb-sun" cx="' + c + '" cy="' + c + '" r="' + rs + '"/><text class="orb-st" x="' + c + '" y="' + (c + 4) + '" text-anchor="middle">Bugün</text>';
    return '<svg class="ch orbit" viewBox="-30 0 ' + (S + 60) + ' ' + S + '" role="img" aria-label="' + esc(o.label || 'Stok yörüngesi') + '">' + g + sun + marks + rl + '</svg>';
  }

  /* ---------- İpucu balonu ---------- */
  let tipEl = null, cur = null;
  function tipBox() {
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'ctip'; tipEl.setAttribute('role', 'tooltip'); document.body.appendChild(tipEl); }
    return tipEl;
  }
  function fill(el, data) {
    el.textContent = '';
    let o; try { o = JSON.parse(data); } catch (e) { o = { t: String(data), r: [] }; }
    const t = document.createElement('div'); t.className = 'tt'; t.textContent = o.t || ''; el.appendChild(t);
    (o.r || []).forEach(r => {
      const row = document.createElement('div'); row.className = 'tr';
      const k = document.createElement('i'); k.style.setProperty('--k', r[0]); row.appendChild(k);
      const v = document.createElement('b'); v.textContent = r[2]; row.appendChild(v);
      const l = document.createElement('span'); l.textContent = r[1]; row.appendChild(l);
      el.appendChild(row);
    });
  }
  function show(target, cx, cy) {
    const el = tipBox();
    if (cur !== target) { fill(el, target.getAttribute('data-tip')); cur = target; }
    el.classList.add('on');
    const r = el.getBoundingClientRect(), vw = window.innerWidth;
    let x = cx + 14, y = cy - r.height - 12;
    if (x + r.width > vw - 8) x = cx - r.width - 14;
    if (y < 8) y = cy + 16;
    el.style.transform = 'translate(' + Math.max(8, x) + 'px,' + y + 'px)';
    const svg = target.ownerSVGElement, xh = svg && svg.querySelector('.xh'), xv = target.getAttribute('data-x');
    if (xh && xv) { xh.setAttribute('x1', xv); xh.setAttribute('x2', xv); xh.classList.add('on'); }
  }
  function hide() {
    if (tipEl) tipEl.classList.remove('on');
    document.querySelectorAll('.xh.on').forEach(l => l.classList.remove('on'));
    cur = null;
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('pointermove', e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t) show(t, e.clientX, e.clientY); else if (cur) hide(); }, { passive: true });
    document.addEventListener('pointerleave', hide);
    document.addEventListener('scroll', hide, { passive: true, capture: true });
    document.addEventListener('focusin', e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t) { const r = t.getBoundingClientRect(); show(t, r.left + r.width / 2, r.top); } });
    document.addEventListener('focusout', hide);
  }

  root.SSCharts = { area, columns, donut, hbars, diverge, stack, heat, spark, meter, monthDial, orbit, legend, ticks, compact };
})(typeof self !== 'undefined' ? self : this);

