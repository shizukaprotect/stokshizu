/* StokShizu — çizimler (saf SVG üreticiler; DOM yok, Node testleri de kullanır; tarayıcıda window.SSArt).
 * Hepsi ince çizgi (line-art): renk CSS'ten gelir — .cz-l çizgi (currentColor), .cz-a vurgu (lila),
 * .cz-g silik (henüz tamamlanmamış parça). Hareketler css/cizim.css'te; sade modda durur.
 *  mechanism(pct)  saat mekanizması: borç kapandıkça parçalar yerine oturur ve dönmeye başlar (8 parça)
 *  moon(pct)       Ay evresi: borç kapandıkça hilalden dolunaya; çevresinde %25/50/75/100 işaretleri
 *  watchType(it) / watchSvg(type)   fotoğrafsız saatler için türüne göre siluet
 *  dayScene(hour)  komuta kartının üst şeridi: gün doğumu, gündüz, alacakaranlık, gece (saat kulesiyle)
 *  status(kind)    durum çizimleri: kopuk bağlantı, yedek, boş sepet, plan yok, iş yok */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SSArt = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const f = n => (Math.round(n * 10) / 10).toString();
  const P = (cx, cy, r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  let uid = 0;
  const id = p => p + (++uid).toString(36);

  /** Dişli yolu: teeth diş, r gövde yarıçapı, h diş boyu. sharp: eşapman çarkı gibi sivri diş. */
  function gearPath(cx, cy, r, teeth, h, sharp) {
    const pts = [], n = teeth * 4;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, k = i % 4;
      const rr = sharp ? (k === 1 ? r + h : r) : (k === 1 || k === 2 ? r + h : r);
      pts.push(P(cx, cy, rr, a));
    }
    return 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
  }
  function spokes(cx, cy, r, n) {
    let d = '';
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + .3, p = P(cx, cy, r, a); d += 'M' + f(cx) + ' ' + f(cy) + 'L' + f(p[0]) + ' ' + f(p[1]); }
    return d;
  }
  function spiral(cx, cy, r0, r1, turns) {
    let d = '', n = turns * 40;
    for (let i = 0; i <= n; i++) { const t = i / n, a = t * turns * Math.PI * 2, r = r0 + (r1 - r0) * t, p = P(cx, cy, r, a); d += (i ? 'L' : 'M') + f(p[0]) + ' ' + f(p[1]); }
    return d;
  }

  /* ---------- 1) Saat mekanizması ---------- */
  const MECH = [
    { n: 'Platin', draw: () => '<circle cx="120" cy="82" r="76" class="cz-l" stroke-dasharray="2 5"/><circle cx="120" cy="82" r="70" class="cz-l" opacity=".35"/>' + [[48, 40], [192, 40], [48, 124], [192, 124]].map(p => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3"/><path d="M' + (p[0] - 2) + ' ' + p[1] + 'h4"/>').join('') },
    { n: 'Zemberek', spin: 'cz-sp4', c: [64, 100], draw: () => '<path d="' + gearPath(64, 100, 30, 40, 3) + '"/><circle cx="64" cy="100" r="22"/><path d="' + spiral(64, 100, 4, 19, 3.2) + '" class="cz-thin"/>' },
    { n: 'Merkez çarkı', spin: 'cz-sp3r', c: [116, 66], draw: () => '<path d="' + gearPath(116, 66, 21, 30, 2.6) + '"/><circle cx="116" cy="66" r="16"/><path d="' + spokes(116, 66, 16, 5) + '" class="cz-thin"/>' },
    { n: 'Üçüncü çark', spin: 'cz-sp2', c: [150, 104], draw: () => '<path d="' + gearPath(150, 104, 15, 24, 2.2) + '"/><circle cx="150" cy="104" r="11"/><path d="' + spokes(150, 104, 11, 4) + '" class="cz-thin"/>' },
    { n: 'Dördüncü çark', spin: 'cz-sp2r', c: [172, 70], draw: () => '<path d="' + gearPath(172, 70, 12, 20, 2) + '"/><circle cx="172" cy="70" r="8"/><path d="' + spokes(172, 70, 8, 4) + '" class="cz-thin"/>' },
    { n: 'Eşapman çarkı', spin: 'cz-sp1', c: [190, 104], draw: () => '<path d="' + gearPath(190, 104, 8, 15, 3.4, true) + '"/><circle cx="190" cy="104" r="3"/>' },
    { n: 'Çatal', draw: () => '<path d="M192 92 L205 74 M205 74 L200 66 M205 74 L212 70" class="cz-thick"/><circle cx="205" cy="74" r="2.4"/>' },
    { n: 'Balans', spin: 'cz-osc', c: [206, 44], draw: () => '<circle cx="206" cy="44" r="20"/><circle cx="206" cy="44" r="17" class="cz-thin"/><path d="' + spokes(206, 44, 17, 3) + '" class="cz-thin"/><path d="' + spiral(206, 44, 2, 12, 4) + '" class="cz-thin"/>' + [0, 1, 2, 3, 4, 5, 6, 7].map(i => { const p = P(206, 44, 20, i * Math.PI / 4); return '<circle cx="' + f(p[0]) + '" cy="' + f(p[1]) + '" r="1.4"/>'; }).join('') }
  ];
  /** pct 0…1: kaç parçanın yerine oturduğu. Tamamlanan parça vurgu renginde döner, kalanlar silik kesik çizgi.
   *  Katmanlı çizim: duran parçalar tek bir SVG'de; dönen her çark kendi SVG katmanında (aynı viewBox, üst üste)
   *  döner. Dönüş böylece SVG'nin içinde değil katmanın kendisinde olur — ekran kartı döndürür, her karede
   *  yeniden çizim gerekmez; görüntü birebir aynıdır. */
  const VB = [240, 164];
  function mechanism(pct, label) {
    pct = Math.max(0, Math.min(1, +pct || 0));
    const done = Math.floor(pct * MECH.length + 1e-9);
    let base = '', layers = '';
    MECH.forEach((m, i) => {
      const on = i < done, cls = on ? 'cz-on' : 'cz-g';
      const part = '<g class="cz-part ' + cls + '" style="--i:' + i + '">' + m.draw() + (on && m.c ? '<circle cx="' + m.c[0] + '" cy="' + m.c[1] + '" r="2.2" class="cz-jewel"/>' : '') + '</g>';
      if (on && m.spin) {
        const ox = f(m.c[0] / VB[0] * 100), oy = f(m.c[1] / VB[1] * 100);
        layers += '<i class="cz-ly cz-ly-spin ' + m.spin + '" style="transform-origin:' + ox + '% ' + oy + '%" aria-hidden="true"><svg viewBox="0 0 ' + VB[0] + ' ' + VB[1] + '">' + part + '</svg></i>';
      } else base += part;
    });
    return '<span class="cz cz-mech cz-stack" role="img" aria-label="' + (label || ('Borç mekanizması: ' + done + ' / ' + MECH.length + ' parça yerinde')) + '">' +
      '<svg class="cz-ly" viewBox="0 0 ' + VB[0] + ' ' + VB[1] + '" aria-hidden="true">' + base + '</svg>' + layers + '</span>';
  }

  /* ---------- 2) Ay evresi ---------- */
  /** Aydınlık kısmın yolu (büyüyen ay; sağdan dolar). p 0 = yeni ay, 1 = dolunay. */
  function moonLit(cx, cy, r, p) {
    p = Math.max(0, Math.min(1, p));
    if (p >= .999) return 'M' + f(cx) + ' ' + f(cy - r) + 'A' + r + ' ' + r + ' 0 1 1 ' + f(cx) + ' ' + f(cy + r) + 'A' + r + ' ' + r + ' 0 1 1 ' + f(cx) + ' ' + f(cy - r) + 'Z';
    if (p <= .001) return '';
    const rx = f(Math.abs(1 - 2 * p) * r);
    // sağ yarım daire (üstten alta), sonra ayırıcı elips ile yukarı dönüş: hilalde içe, şişkinde dışa
    return 'M' + f(cx) + ' ' + f(cy - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + f(cx) + ' ' + f(cy + r) + 'A' + rx + ' ' + r + ' 0 0 ' + (p < .5 ? 0 : 1) + ' ' + f(cx) + ' ' + f(cy - r) + 'Z';
  }
  function moon(pct, label) {
    pct = Math.max(0, Math.min(1, +pct || 0));
    const cx = 60, cy = 60, r = 34, gid = id('mg');
    const craters = [[50, 48, 5], [70, 66, 7], [55, 74, 4], [72, 44, 3], [44, 62, 3]].map(c => '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + c[2] + '" class="cz-crater"/>').join('');
    const marks = [.25, .5, .75, 1].map(m => { const a = -Math.PI / 2 + m * Math.PI * 2, p = P(cx, cy, 48, a), q = P(cx, cy, 54, a); return '<path d="M' + f(p[0]) + ' ' + f(p[1]) + 'L' + f(q[0]) + ' ' + f(q[1]) + '" class="' + (pct >= m - 1e-9 ? 'cz-mk on' : 'cz-mk') + '"/>'; }).join('');
    const arcEnd = P(cx, cy, 48, -Math.PI / 2 + pct * Math.PI * 2);
    const arc = pct > 0 ? (pct >= .999 ? '<circle cx="60" cy="60" r="48" class="cz-ring on"/>' : '<path d="M60 12A48 48 0 ' + (pct > .5 ? 1 : 0) + ' 1 ' + f(arcEnd[0]) + ' ' + f(arcEnd[1]) + '" class="cz-ring on"/>') : '';
    // süzülme hareketi HTML kabukta (cz-mw) oynar: ekran kartı taşır, SVG her kare yeniden boyanmaz
    return '<span class="cz-mw"><svg class="cz cz-moon" viewBox="0 0 120 120" role="img" aria-label="' + (label || ('Ay %' + Math.round(pct * 100) + ' dolu')) + '">' +
      '<defs><radialGradient id="' + gid + '" cx="40%" cy="38%" r="70%"><stop offset="0" stop-color="#F4F2FF"/><stop offset=".7" stop-color="#DCD7FF"/><stop offset="1" stop-color="#A39BD8"/></radialGradient>' +
      '<clipPath id="' + gid + 'c"><path d="' + (moonLit(cx, cy, r, pct) || 'M0 0') + '"/></clipPath></defs>' +
      '<circle cx="60" cy="60" r="48" class="cz-ring"/>' + arc + marks +
      '<circle cx="60" cy="60" r="' + (r + 6) + '" class="cz-halo" style="opacity:' + f(.15 + pct * .55) + '"/>' +
      '<circle cx="60" cy="60" r="' + r + '" class="cz-dark"/>' +
      '<g clip-path="url(#' + gid + 'c)"><circle cx="60" cy="60" r="' + r + '" fill="url(#' + gid + ')"/>' + craters + '</g>' +
      '<circle cx="60" cy="60" r="' + r + '" class="cz-l" opacity=".45"/></svg>';
  }
  const MILESTONES = [.25, .5, .75, 1];
  /** Bir önceki görülen orandan bu orana geçerken aşılan en büyük eşik (yoksa null). */
  function milestone(prev, now) { let m = null; for (const x of MILESTONES) if ((+prev || 0) < x - 1e-9 && now >= x - 1e-9) m = x; return m; }

  /* ---------- 3) Saat siluetleri ---------- */
  const TYPES = { klasik: 'Klasik', dalgic: 'Dalgıç', krono: 'Kronograf', pilot: 'Pilot', akilli: 'Akıllı saat', cep: 'Cep saati', kadin: 'Kadın saati', kordon: 'Kordon' };
  const RULES = [
    [/akıllı|akilli|smart|bileklik/, 'akilli'], [/\bcep\b|pocket/, 'cep'], [/kordon|kayış|kayis|strap|örgü kay/, 'kordon'],
    [/dalgıç|dalgic|diver|submariner|denizci|seamaster|\bsub\b/, 'dalgic'], [/kronograf|chrono|kronometre/, 'krono'],
    [/pilot|flieger|aviator|havacı|havaci/, 'pilot'], [/kadın|kadin|bayan|lady|ladies|women/, 'kadin']
  ];
  /** Ürünün saat türü; saat değilse null. */
  function watchType(it) {
    if (!it) return null;
    const t = ((it.model || '') + ' ' + (it.cat || '') + ' ' + (it.brand || '') + ' ' + (it.renk || '')).toLocaleLowerCase('tr-TR');
    const isW = /saat|watch|kronograf|chrono|kordon|kayış|kayis|strap|bileklik/.test(t);
    if (!isW) return null;
    for (const [re, k] of RULES) if (re.test(t)) return k;
    return 'klasik';
  }
  function hands(cx, cy, r) {   // 10:10 pozu (vitrin saati duruşu)
    const hh = P(cx, cy, r * .5, Math.PI * 2 * (10 / 12) - Math.PI / 2), mm = P(cx, cy, r * .78, Math.PI * 2 * (2 / 12) - Math.PI / 2);
    return '<path d="M' + cx + ' ' + cy + 'L' + f(hh[0]) + ' ' + f(hh[1]) + '" class="cz-thick"/><path d="M' + cx + ' ' + cy + 'L' + f(mm[0]) + ' ' + f(mm[1]) + '" class="cz-thick"/><circle cx="' + cx + '" cy="' + cy + '" r="2.4" class="cz-a cz-fill"/>';
  }
  function ticks(cx, cy, r, n, len, every, cls) {
    let d = '';
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, L = every && i % every === 0 ? len * 1.8 : len, p = P(cx, cy, r, a), q = P(cx, cy, r - L, a); d += 'M' + f(p[0]) + ' ' + f(p[1]) + 'L' + f(q[0]) + ' ' + f(q[1]); }
    return '<path d="' + d + '" class="' + (cls || 'cz-thin') + '"/>';
  }
  const strap = (w, rTop, rBot, links) => {
    const x = 60 - w / 2;
    let s = '<path d="M' + x + ' ' + rTop + 'L' + (x + 3) + ' 8H' + (x + w - 3) + 'L' + (x + w) + ' ' + rTop + '"/><path d="M' + x + ' ' + rBot + 'L' + (x + 3) + ' 142H' + (x + w - 3) + 'L' + (x + w) + ' ' + rBot + '"/>';
    if (links) for (let y = 14; y < rTop; y += 9) s += '<path d="M' + (x + 2) + ' ' + y + 'H' + (x + w - 2) + '" class="cz-thin"/>';
    if (links) for (let y = rBot + 8; y < 142; y += 9) s += '<path d="M' + (x + 2) + ' ' + y + 'H' + (x + w - 2) + '" class="cz-thin"/>';
    return s;
  };
  const WATCH = {
    klasik: () => strap(26, 40, 110) + '<circle cx="60" cy="75" r="36"/><circle cx="60" cy="75" r="32" class="cz-thin"/>' + ticks(60, 75, 30, 12, 4, 3) + hands(60, 75, 28) + '<path d="M96 72h5v6h-5" />',
    dalgic: () => strap(30, 36, 114, true) + '<circle cx="60" cy="75" r="40"/>' + ticks(60, 75, 40, 60, 3, 5) + '<circle cx="60" cy="75" r="31"/><path d="M60 38l-4 6h8z" class="cz-a cz-fill"/>' + ticks(60, 75, 29, 12, 5, 0, 'cz-thick') + hands(60, 75, 25) + '<path d="M100 69h5v12h-5M98 64l4 3M98 86l4-3"/>',
    krono: () => strap(28, 38, 112) + '<circle cx="60" cy="75" r="38"/><circle cx="60" cy="75" r="33" class="cz-thin"/>' + ticks(60, 75, 33, 60, 2, 5) + '<circle cx="47" cy="75" r="8" class="cz-thin"/><circle cx="73" cy="75" r="8" class="cz-thin"/><circle cx="60" cy="90" r="8" class="cz-thin"/>' + hands(60, 75, 28) + '<path d="M95 62l7-4M95 88l7 4M98 72h5v6h-5"/>',
    pilot: () => strap(30, 34, 116) + '<circle cx="60" cy="75" r="42"/><circle cx="60" cy="75" r="38" class="cz-thin"/>' + ticks(60, 75, 37, 12, 6, 0, 'cz-thick') + '<path d="M60 40l-5 9h10z" class="cz-a cz-fill"/><circle cx="52" cy="44" r="1.4" class="cz-a cz-fill"/><circle cx="68" cy="44" r="1.4" class="cz-a cz-fill"/>' + hands(60, 75, 32) + '<path d="M102 69h6v12h-6"/><path d="M108 70v10" class="cz-thin"/>',
    akilli: () => '<path d="M45 34L47 8H73L75 34"/><path d="M45 116L47 142H73L75 116"/>' + [0, 1, 2].map(i => '<circle cx="60" cy="' + (126 + i * 6) + '" r="1.2"/>').join('') + '<rect x="34" y="34" width="52" height="82" rx="16"/><rect x="40" y="42" width="40" height="66" rx="10" class="cz-thin"/><path d="M44 80h8l4-10 6 18 4-8h10" class="cz-a"/><circle cx="60" cy="60" r="8" class="cz-thin"/><path d="M86 62h4v14h-4"/>',
    cep: () => '<circle cx="60" cy="86" r="40"/><circle cx="60" cy="86" r="35" class="cz-thin"/>' + ticks(60, 86, 33, 12, 4, 3) + '<circle cx="60" cy="104" r="7" class="cz-thin"/>' + hands(60, 86, 28) + '<path d="M55 46h10v-6h-10z"/><circle cx="60" cy="31" r="9"/><path d="M69 31c22 2 32 18 38 40" class="cz-thin" stroke-dasharray="3 3"/>',
    kadin: () => '<path d="M50 50L52 8H68L70 50M50 100L52 142H68L70 100" class="cz-thin"/>' + [16, 26, 36, 114, 124, 134].map(y => '<ellipse cx="60" cy="' + y + '" rx="8" ry="3.6" class="cz-thin"/>').join('') + '<ellipse cx="60" cy="75" rx="22" ry="26"/><ellipse cx="60" cy="75" rx="18" ry="22" class="cz-thin"/>' + [[60, 49], [60, 101], [38, 75], [82, 75]].map(p => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="1.8" class="cz-a cz-fill"/>').join('') + hands(60, 75, 16),
    kordon: () => '<path d="M46 10h28v60H46z"/><path d="M46 80h28v60H46z"/>' + [30, 40, 50].map(y => '<circle cx="60" cy="' + (y + 70) + '" r="2"/>').join('') + '<rect x="42" y="56" width="36" height="16" rx="4"/><path d="M60 56v16" class="cz-thick"/><path d="M50 18h20M50 26h20" class="cz-thin"/>'
  };
  function watchSvg(type, label) {
    const k = WATCH[type] ? type : 'klasik';
    return '<svg class="cz cz-watch cz-' + k + '" viewBox="0 0 120 150" role="img" aria-label="' + (label || TYPES[k]) + '"><g class="cz-l">' + WATCH[k]() + '</g></svg>';
  }

  /* ---------- 4) Günün saatine göre sahne ---------- */
  const PHASES = {
    sabah: { top: '#ffcf9a', mid: '#f3a6b6', bot: '#7e86d6', sun: '#ffe7a6', l: 'Gün doğuyor' },
    gunduz: { top: '#9fd3ff', mid: '#cbe8ff', bot: '#eaf6ff', sun: '#fff6c4', l: 'Gündüz' },
    aksam: { top: '#2a2d6a', mid: '#b4527a', bot: '#ffb36b', sun: '#ffcc80', l: 'Alacakaranlık' },
    gece: { top: '#050816', mid: '#0d1638', bot: '#1d2a5c', sun: '#f2f6ff', l: 'Gece' }
  };
  const phaseOf = h => h >= 5 && h < 9 ? 'sabah' : h >= 9 && h < 17 ? 'gunduz' : h >= 17 && h < 20 ? 'aksam' : 'gece';
  function dayScene(hour, w) {
    w = w || 600; const H = 96, ph = phaseOf(hour), c = PHASES[ph], gid = id('sk');
    // güneş / ay yayı: 6 → 20 arası soldan sağa
    const t = Math.max(0, Math.min(1, ((hour + 24 - 6) % 24) / 14)), sx = 40 + t * (w - 80), sy = H - 18 - Math.sin(t * Math.PI) * (H - 44);
    // Katmanlı sahne: gökyüzü ve ufuk duran SVG'lerde; güneş/ay, her bulut ve her yıldız ayrı katmanda
    // hareket eder (ekran kartında). Hepsi viewBox oranındaki bir "kapak" kutusunda üst üste durur.
    // (hareket eden katman HTML kabuğunda oynar: SVG kökündeki animasyon ekran kartına gitmez, her kare boyanır)
    const VBX = '0 0 ' + w + ' ' + H, ly = (cls, inner, st) => cls ? '<i class="cz-ly ' + cls + '"' + (st ? ' style="' + st + '"' : '') + ' aria-hidden="true"><svg viewBox="' + VBX + '">' + inner + '</svg></i>' : '<svg class="cz-ly" viewBox="' + VBX + '" aria-hidden="true">' + inner + '</svg></span>';
    let stars = '';
    if (ph === 'gece' || ph === 'aksam') { let s = 11; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; for (let i = 0; i < 46; i++) { const x = rnd() * w, y = rnd() * (H - 34), r = .4 + rnd() * 1.2, d = rnd() * 4; stars += '<i class="cz-star" style="left:' + f((x - r) / w * 100) + '%;top:' + f((y - r) / H * 100) + '%;width:' + (Math.round(2 * r / w * 10000) / 100) + '%;--d:' + f(d) + 's"></i>'; } }
    const body = ph === 'gece'
      ? '<circle cx="' + f(w * .78) + '" cy="28" r="12" fill="' + c.sun + '"/><circle cx="' + f(w * .78 + 6) + '" cy="24" r="11" fill="' + c.top + '"/>'
      : '<circle cx="' + f(sx) + '" cy="' + f(sy) + '" r="26" fill="' + c.sun + '" opacity=".25"/><circle cx="' + f(sx) + '" cy="' + f(sy) + '" r="14" fill="' + c.sun + '"/>';
    const clouds = ph === 'gunduz' || ph === 'sabah' ? [[.2, 30, 1], [.55, 20, .8], [.85, 36, .9]].map(k => ly('cz-cloud', '<ellipse cx="' + f(w * k[0]) + '" cy="' + k[1] + '" rx="' + f(28 * k[2]) + '" ry="' + f(8 * k[2]) + '"/><ellipse cx="' + f(w * k[0] + 14 * k[2]) + '" cy="' + (k[1] - 5) + '" rx="' + f(16 * k[2]) + '" ry="' + f(7 * k[2]) + '"/>', '--d:' + f(k[0] * 20) + 's;--dx0:' + f(-40 / w * 100) + '%;--dx1:' + f(60 / w * 100) + '%')).join('') : '';
    // ufuk: tepeler + saat kulesi (kadranı şimdiki saati gösterir)
    const tx = w * .16, ang = (hour % 12) / 12 * Math.PI * 2 - Math.PI / 2;
    const hill = 'M0 ' + (H - 12) + ' Q' + f(w * .2) + ' ' + (H - 30) + ' ' + f(w * .42) + ' ' + (H - 16) + ' T' + f(w * .8) + ' ' + (H - 20) + ' T' + w + ' ' + (H - 14) + ' V' + H + ' H0Z';
    const tower = '<path d="M' + f(tx - 9) + ' ' + H + 'V' + (H - 44) + 'L' + f(tx) + ' ' + (H - 58) + 'L' + f(tx + 9) + ' ' + (H - 44) + 'V' + H + 'Z" class="cz-sil"/><circle cx="' + f(tx) + '" cy="' + (H - 36) + '" r="5.2" class="cz-tdial"/><path d="M' + f(tx) + ' ' + (H - 36) + 'L' + f(tx + Math.cos(ang) * 3.6) + ' ' + f(H - 36 + Math.sin(ang) * 3.6) + '" class="cz-thand"/>';
    return '<span class="cz cz-scene cz-' + ph + '" role="img" aria-label="' + c.l + '" style="--ar:' + f(w / H) + '"><span class="cz-cover">' +
      ly('', '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c.top + '"/><stop offset=".6" stop-color="' + c.mid + '"/><stop offset="1" stop-color="' + c.bot + '"/></linearGradient></defs><rect width="' + w + '" height="' + H + '" fill="url(#' + gid + ')"/>') +
      stars + ly('cz-sun', body) + clouds + ly('', '<path d="' + hill + '" class="cz-sil"/>' + tower) + '</span></span>';
  }

  /* ---------- 5) Durum çizimleri ---------- */
  const STATUS = {
    kopuk: '<path d="M20 62h34"/><rect x="54" y="50" width="22" height="24" rx="5"/><path d="M76 56h8M76 68h8"/><path d="M140 62h-34"/><rect x="84" y="50" width="22" height="24" rx="5" transform="translate(16 0)"/><path d="M98 56h-6M98 68h-6" transform="translate(16 0)"/><path d="M88 40l4 8-6 2 5 9" class="cz-a"/><path d="M70 34l-3 6M94 88l3 6M74 92l-2 5" class="cz-thin"/>',
    yedek: '<path d="M36 40h30l8 8h50v52H36z"/><path d="M36 56h88" class="cz-thin"/><circle cx="80" cy="76" r="15" class="cz-a"/><path d="M80 68v8l6 4" class="cz-a"/><path d="M95 66a18 18 0 0 1 2 18" class="cz-thin"/><path d="M98 82l-1 4-4-1" class="cz-thin"/>',
    sepet: '<path d="M30 36h14l12 46h56l10-34H50"/><circle cx="62" cy="94" r="5"/><circle cx="104" cy="94" r="5"/><g class="cz-float"><path d="M74 24l12-6 12 6v14l-12 6-12-6zM74 24l12 6 12-6M86 30v14" class="cz-a"/></g>',
    plan: '<rect x="40" y="34" width="80" height="66" rx="8"/><path d="M40 52h80" /><path d="M58 28v12M102 28v12"/>' + [0, 1, 2, 3].map(i => [0, 1, 2].map(j => '<rect x="' + (50 + i * 16) + '" y="' + (60 + j * 12) + '" width="10" height="7" rx="1.5" class="cz-thin"/>').join('')).join('') + '<path d="M100 84l5 5 9-11" class="cz-a"/>',
    rahat: '<path d="M30 92c20 14 80 14 100 0" /><path d="M30 92l-6-30M130 92l6-30" class="cz-thin"/><circle cx="80" cy="80" r="16"/><path d="M80 72v8l-6 3" class="cz-thin"/><path d="M98 50h10l-10 10h10M112 36h7l-7 7h7" class="cz-a"/>'
  };
  function status(kind, label) {
    const k = STATUS[kind] ? kind : 'rahat';
    return '<svg class="cz cz-status cz-st-' + k + '" viewBox="0 0 160 120" role="img" aria-label="' + (label || k) + '"><g class="cz-l">' + STATUS[k] + '</g></svg>';
  }


  /* ---------- 6) Tourbillon: yükleniyor işareti ---------- */
  function tourbillon(label) {
    const cage = [0, 1, 2].map(i => { const a = i * Math.PI * 2 / 3 - Math.PI / 2, p = P(32, 32, 26, a), q = P(32, 32, 9, a); return 'M' + f(q[0]) + ' ' + f(q[1]) + 'L' + f(p[0]) + ' ' + f(p[1]); }).join('');
    return '<svg class="cz cz-tb" viewBox="0 0 64 64" role="img" aria-label="' + (label || 'Yükleniyor') + '">' +
      '<g class="cz-tb-cage"><circle cx="32" cy="32" r="26" class="cz-tb-r"/><path d="' + cage + '" class="cz-tb-r"/>' + [0, 1, 2].map(i => { const p = P(32, 32, 26, i * Math.PI * 2 / 3 - Math.PI / 2); return '<circle cx="' + f(p[0]) + '" cy="' + f(p[1]) + '" r="2.4" class="cz-tb-j"/>'; }).join('') +
      '<g class="cz-tb-esc"><path d="' + gearPath(44, 40, 5, 12, 2.4, true) + '" class="cz-tb-r"/></g></g>' +
      '<g class="cz-tb-bal"><circle cx="32" cy="32" r="12" class="cz-tb-a"/><path d="' + spokes(32, 32, 12, 3) + '" class="cz-tb-a"/><path d="' + spiral(32, 32, 1.5, 8, 3) + '" class="cz-tb-t"/></g>' +
      '<circle cx="32" cy="32" r="2" class="cz-tb-j"/></svg>';
  }

  /* ---------- 7) Kum saati: üstteki kum ayın kalan günleri, alttaki kum hedefin tamamlanan kısmı ---------- */
  function hourglass(timeLeft, done, label) {
    timeLeft = Math.max(0, Math.min(1, +timeLeft || 0)); done = Math.max(0, Math.min(1, +done || 0));
    const g = id('hg'), top = 'M18 14 H62 C62 40 44 50 41 60 H39 C36 50 18 40 18 14Z', bot = 'M39 60 H41 C44 70 62 80 62 106 H18 C18 80 36 70 39 60Z';
    const th = timeLeft * 44, bh = done * 44;
    const flowing = timeLeft > 0.001 && done < 0.999;
    return '<svg class="cz cz-hg' + (flowing ? ' flow' : '') + '" viewBox="0 0 80 120" role="img" aria-label="' + (label || ('Ayın kalan kısmı %' + Math.round(timeLeft * 100) + ', hedefin %' + Math.round(done * 100) + '’i tamam')) + '">' +
      '<defs><clipPath id="' + g + 't"><path d="' + top + '"/></clipPath><clipPath id="' + g + 'b"><path d="' + bot + '"/></clipPath></defs>' +
      '<rect x="12" y="8" width="56" height="6" rx="3" class="cz-hg-cap"/><rect x="12" y="106" width="56" height="6" rx="3" class="cz-hg-cap"/>' +
      '<path d="M15 14V106M65 14V106" class="cz-hg-post"/>' +
      '<g clip-path="url(#' + g + 't)"><rect x="10" y="' + f(60 - th) + '" width="60" height="' + f(th) + '" class="cz-hg-sand"/></g>' +
      '<g clip-path="url(#' + g + 'b)"><path d="M10 106 V' + f(106 - bh) + ' Q40 ' + f(106 - bh - (bh > 2 ? 7 : 0)) + ' 70 ' + f(106 - bh) + ' V106Z" class="cz-hg-sand done"/></g>' +
      (flowing ? '<path d="M40 60 V' + f(105 - bh) + '" class="cz-hg-stream"/>' : '') +
      '<path d="' + top + '" class="cz-hg-glass"/><path d="' + bot + '" class="cz-hg-glass"/></svg>';
  }

  /* ---------- 8) Takımyıldız: ayın satışları; her satış bir yıldız, sırayla birbirine bağlanır ---------- */
  /** Kimlikten 0…1 arası kararlı iki sayı. */
  function hash2(s) {
    // FNV-1a + murmur3 son karıştırması; ardışık kimlikler (SAT-000001, SAT-000002…) de göğe dağılır
    const mix = h => { h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b) >>> 0; h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0; h ^= h >>> 16; return h >>> 0; };
    let a = 2166136261;
    for (const ch of String(s)) a = Math.imul(a ^ ch.charCodeAt(0), 16777619) >>> 0;
    const x = mix(a), y = mix(a ^ 0x9e3779b9);
    return [x / 4294967296, y / 4294967296];
  }
  /** Satışları yıldız konumlarına çevirir: [{id, ts, amt}] → [{x, y, r, id}] (0…1). Birbirine çok yakın düşenler itilir. */
  function starsOf(sales, maxAmt) {
    const m = maxAmt || Math.max(1, ...sales.map(s => s.amt || 0));
    const pts = sales.map(s => { const h = hash2(s.id); return { id: s.id, ts: s.ts, x: .08 + h[0] * .84, y: .1 + h[1] * .8, r: .45 + .55 * Math.sqrt(Math.max(0, s.amt || 0) / m) }; });
    for (let k = 0; k < 3; k++) for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const a = pts[i], b = pts[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d < .07 && d > 0) { const push = (.07 - d) / 2, ux = dx / d, uy = dy / d; a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push; }
    }
    pts.forEach(p => { p.x = Math.max(.05, Math.min(.95, p.x)); p.y = Math.max(.06, Math.min(.94, p.y)); });
    return pts;
  }
  /** Takımyıldız çizgileri: en kısa bağlantı ağacı (Prim). Çizgiler kesişmez, gerçek takımyıldızlar gibi dallanır. [[i, j], …] */
  function mstEdges(pts, sx, sy) {
    sx = sx || 1; sy = sy || 1;
    const n = pts.length, inT = new Array(n).fill(false), best = new Array(n).fill(Infinity), from = new Array(n).fill(-1), out = [];
    if (!n) return out;
    best[0] = 0;
    for (let it = 0; it < n; it++) {
      let u = -1; for (let i = 0; i < n; i++) if (!inT[i] && (u < 0 || best[i] < best[u])) u = i;
      inT[u] = true; if (from[u] >= 0) out.push([from[u], u]);
      for (let v = 0; v < n; v++) if (!inT[v]) { const d = Math.hypot((pts[u].x - pts[v].x) * sx, (pts[u].y - pts[v].y) * sy); if (d < best[v]) { best[v] = d; from[v] = u; } }
    }
    return out;
  }
  function sparkle(x, y, r) { const k = r * .32; return 'M' + f(x) + ' ' + f(y - r) + 'Q' + f(x + k) + ' ' + f(y - k) + ' ' + f(x + r) + ' ' + f(y) + 'Q' + f(x + k) + ' ' + f(y + k) + ' ' + f(x) + ' ' + f(y + r) + 'Q' + f(x - k) + ' ' + f(y + k) + ' ' + f(x - r) + ' ' + f(y) + 'Q' + f(x - k) + ' ' + f(y - k) + ' ' + f(x) + ' ' + f(y - r) + 'Z'; }
  function constellation(sales, o) {
    o = o || {}; const W = o.w || 520, H = o.h || 220, pts = starsOf(sales.slice().sort((a, b) => a.ts - b.ts), o.maxAmt);
    const X = p => p.x * W, Y = p => p.y * H;
    let lines = '';
    mstEdges(pts, W, H).forEach(([a, b], i) => { lines += '<path d="M' + f(X(pts[a])) + ' ' + f(Y(pts[a])) + 'L' + f(X(pts[b])) + ' ' + f(Y(pts[b])) + '" class="cz-cl-line" style="--i:' + (i + 1) + '" pathLength="1"/>'; });
    const stars = pts.map((p, i) => { const R = 4 + p.r * 9, last = i === pts.length - 1; return '<g class="cz-cl-star' + (last ? ' new' : '') + '" style="--i:' + i + ';transform-origin:' + f(X(p)) + 'px ' + f(Y(p)) + 'px"><circle cx="' + f(X(p)) + '" cy="' + f(Y(p)) + '" r="' + f(R * 1.6) + '" class="cz-cl-glow"/><path d="' + sparkle(X(p), Y(p), R) + '" class="cz-cl-sp"/><circle cx="' + f(X(p)) + '" cy="' + f(Y(p)) + '" r="' + f(R * .28) + '" class="cz-cl-core"/></g>'; }).join('');
    let dust = '', s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 60; i++) dust += '<circle cx="' + f(rnd() * W) + '" cy="' + f(rnd() * H) + '" r="' + f(.3 + rnd() * .8) + '" class="cz-cl-dust"/>';
    return '<svg class="cz cz-cl" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + (o.label || (pts.length + ' satışın takımyıldızı')) + '">' + dust + lines + stars + '</svg>';
  }

  return { gearPath, mechanism, MECH, moon, moonLit, milestone, MILESTONES, watchType, watchSvg, TYPES, dayScene, phaseOf, status, STATUS, tourbillon, hourglass, hash2, starsOf, mstEdges, constellation };
});

