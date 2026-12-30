/* StokShizu — "Gök kadranı": uygulamanın arkasındaki canlı gökyüzü (yalnızca görünüm).
 * Türkiye'den (İstanbul enlemi) şu anda görülen gerçek gök: yıldızlar (Hipparcos, kadir ≤ 5,2), takımyıldız
 * çizgileri, Samanyolu, ekliptik ve Güneş. Zenit merkezli stereografik izdüşüm: bir gök haritası (planisfer) gibi;
 * ufuk halkası logodaki lila çerçevedir. Gök, yıldız zamanıyla gerçekten döner.
 * Çizim: gök büyük bir "levha" tuvaline dakikada bir çizilir. Levha, dönme merkezinden ekranın en uzak köşesine
 * kadar olan yarıçapı kaplar; böylece gök hangi açıyla dönerse dönsün ve imleçle kaysa da kenarda boşluk açılmaz.
 * Levha ekranda kendi katmanıdır: sekme değişince dönüşü, imleçle kayması ve parlak yıldızların pırıltısı
 * (levhayla birlikte dönen küçük öğeler) ekran kartında oynar — her karede tuvale yeniden çizim yapılmaz,
 * ana iş parçacığı boş kalır. Hareketleri azalt açıksa pırıltı, kayma ve dönüş geçişi durur.
 * Açık temada aynı harita gümüş kadrana kazınmış gibi çizilir.
 * Veri: sky-data.js (SSSkyData), hesap: astro.js (SSAstro). */
(function (root) {
  'use strict';
  const A = root.SSAstro, SD = root.SSSkyData;
  if (!A || !SD || typeof document === 'undefined') return;
  const RAD = Math.PI / 180;
  let cvs, ctx, plate, pctx, rot, glw, W = 0, H = 0, dpr = 1, pdpr = 1, geo = null, Rc = 0, glints = [], timer = 0, last = null;
  let view = 0, mx = 0, my = 0;
  const lat = 41.0082, lon = 28.9784;   // gözlem yeri: İstanbul enlemi (Türkiye'nin her yerinden gök neredeyse aynı görünür)
  const reduce = () => document.documentElement.classList.contains('calm') || (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const dark = () => { const t = document.documentElement.getAttribute('data-theme'); return t ? t === 'dark' : !(root.matchMedia && root.matchMedia('(prefers-color-scheme: light)').matches); };

  function layout() {
    W = innerWidth; H = innerHeight; dpr = Math.min(2, root.devicePixelRatio || 1);
    const narrow = W < 760;
    const R = narrow ? Math.max(W, H) * 0.62 : Math.max(W * 0.56, H * 0.82);
    geo = { cx: narrow ? W * 0.5 : W * 0.74, cy: narrow ? H * 0.2 : H * 0.44, R };
    // levha: dönme merkezinden en uzak köşeye + imleç kayması payı; tek kenarı en çok 4096 piksel
    Rc = Math.ceil(Math.max(Math.hypot(geo.cx, geo.cy), Math.hypot(W - geo.cx, geo.cy), Math.hypot(geo.cx, H - geo.cy), Math.hypot(W - geo.cx, H - geo.cy)) + 24);
    pdpr = Math.min(dpr, 1.5, 4096 / (2 * Rc));   // arka plan: 1,5 kat yeterli, telefonda bellek az kalır
    plate.width = plate.height = Math.round(2 * Rc * pdpr);
    // dönen katman: merkezi (cx, cy) üzerinde, 2·Rc kare
    rot.style.left = (geo.cx - Rc) + 'px'; rot.style.top = (geo.cy - Rc) + 'px';
    rot.style.width = rot.style.height = (2 * Rc) + 'px';
  }
  /** alt/az → ekran; ufkun altı için r > R (çizim ufuk halkasıyla kırpılır). */
  function proj(alt, az) {
    const z = (90 - alt) * RAD, r = geo.R * Math.tan(z / 2);
    return [geo.cx - r * Math.sin(az * RAD), geo.cy - r * Math.cos(az * RAD)];
  }
  function eqProj(ra, dec, L) { const h = A.altAz(ra, dec, lat, L); return { h: h.alt, p: h.alt > -40 ? proj(h.alt, h.az) : null }; }
  /** Çokgenler için: ufkun altındaki nokta atılmaz, ufkun dışına (−70°'ye) sıkıştırılır; ufuk kırpması gizler, şekil bozulmaz. */
  function eqProjC(ra, dec, L) { const h = A.altAz(ra, dec, lat, L); return proj(Math.max(-70, h.alt), h.az); }
  /** B−V renk ölçüsü → hafif yıldız tonu (mavi-beyazdan turuncuya). */
  function tint(bv, a) {
    const t = Math.max(0, Math.min(1, (bv + 0.3) / 2));
    const r = Math.round(200 + 55 * Math.min(1, t * 1.6)), g = Math.round(215 + 30 * (1 - Math.abs(t - 0.45) * 2)), b = Math.round(255 - 95 * t);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a.toFixed(3) + ')';
  }

  function draw() {
    if (!ctx) return;
    const now = Date.now(), L = A.lst(now, lon), sk = A.sky(now, lat, lon), D = dark();
    const { cx, cy, R } = geo, c = pctx;
    // levhaya ekran koordinatlarıyla çizilir: (cx, cy) levhanın ortasına düşer
    c.setTransform(pdpr, 0, 0, pdpr, pdpr * (Rc - cx), pdpr * (Rc - cy)); c.clearRect(cx - Rc, cy - Rc, 2 * Rc, 2 * Rc);
    // gökyüzü rengi: gece mavisi; alacakaranlıkta ve gündüz ufka doğru açılır (gerçek Güneş yüksekliğiyle)
    const glow = { gunduz: 0.5, sivil: 0.34, denizci: 0.2, astronomik: 0.1, gece: 0 }[sk.state];
    let g = c.createRadialGradient(cx, cy, 0, cx, cy, R * 1.25);
    if (D) {
      g.addColorStop(0, 'rgb(' + Math.round(12 + 20 * glow) + ',' + Math.round(17 + 26 * glow) + ',' + Math.round(38 + 50 * glow) + ')');
      g.addColorStop(0.72, 'rgb(' + Math.round(8 + 10 * glow) + ',' + Math.round(10 + 14 * glow) + ',' + Math.round(22 + 30 * glow) + ')');
      g.addColorStop(1, '#07080B');
    } else { g.addColorStop(0, '#F1F3F8'); g.addColorStop(0.75, '#E6E9F1'); g.addColorStop(1, '#D8DCE7'); }
    c.fillStyle = g; c.fillRect(cx - Rc, cy - Rc, 2 * Rc, 2 * Rc);
    const ink = D ? (a => 'rgba(255,255,255,' + a + ')') : (a => 'rgba(11,11,15,' + (a * 0.9) + ')');
    const lime = a => (D ? 'rgba(143,130,255,' : 'rgba(90,80,223,') + a + ')';

    // kadran halkaları: ufuk (logodaki çerçeve), azimut derecelendirmesi, yön harfleri, saat açısı halkası
    c.lineWidth = 1.4; c.strokeStyle = lime(D ? 0.42 : 0.5); c.beginPath(); c.arc(cx, cy, R, 0, 7); c.stroke();
    c.lineWidth = 1; c.strokeStyle = ink(0.07); c.beginPath(); c.arc(cx, cy, R * 1.075, 0, 7); c.stroke();
    c.beginPath(); c.arc(cx, cy, R * 1.15, 0, 7); c.stroke();
    for (let a = 0; a < 360; a += 1) {
      const len = a % 10 === 0 ? 0.03 : a % 5 === 0 ? 0.02 : 0.011, s = Math.sin(a * RAD), co = Math.cos(a * RAD);
      c.strokeStyle = ink(a % 10 === 0 ? 0.24 : 0.1); c.lineWidth = a % 10 === 0 ? 1.2 : 0.8;
      c.beginPath(); c.moveTo(cx - R * 1.006 * s, cy - R * 1.006 * co); c.lineTo(cx - R * (1.006 + len) * s, cy - R * (1.006 + len) * co); c.stroke();
    }
    c.font = '600 11px "Geist Mono", monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
    [['K', 0], ['D', 90], ['G', 180], ['B', 270]].forEach(([t, a]) => { c.fillStyle = a === 0 ? lime(0.8) : ink(0.45); c.fillText(t, cx - R * 1.055 * Math.sin(a * RAD), cy - R * 1.055 * Math.cos(a * RAD)); });
    c.font = '500 10px "Geist Mono", monospace';
    for (let hr = 0; hr < 24; hr++) {   // sağ açıklık saatleri gökle birlikte döner
      const az = A.norm(180 + (L - hr * 15)), x = cx - R * 1.112 * Math.sin(az * RAD), y = cy - R * 1.112 * Math.cos(az * RAD);
      c.fillStyle = ink(hr % 6 === 0 ? 0.34 : 0.16); c.fillText(hr + 'ʰ', x, y);
    }
    c.save(); c.beginPath(); c.arc(cx, cy, R, 0, 7); c.clip();
    // yükseklik çemberleri ve meridyen
    c.setLineDash([2, 6]); c.strokeStyle = ink(0.06);
    [30, 60].forEach(alt => { const r = R * Math.tan((90 - alt) * RAD / 2); c.beginPath(); c.arc(cx, cy, r, 0, 7); c.stroke(); });
    c.beginPath(); c.moveTo(cx, cy - R); c.lineTo(cx, cy + R); c.stroke(); c.setLineDash([]);
    // Samanyolu: üç seviye, even-odd dolgu
    SD.mw.forEach(([lvl, rings]) => {
      c.beginPath();
      rings.forEach(pts => {
        for (let i = 0; i < pts.length; i += 2) { const q = eqProjC(pts[i], pts[i + 1], L); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); }
        c.closePath();
      });
      c.fillStyle = D ? 'rgba(170,190,255,' + (0.022 + lvl * 0.012) + ')' : 'rgba(11,11,15,' + (0.012 + lvl * 0.008) + ')';
      c.fill('evenodd');
    });
    // ekliptik (Güneş'in yolu): kesik lila
    c.setLineDash([3, 7]); c.strokeStyle = lime(D ? 0.22 : 0.3); c.lineWidth = 1; c.beginPath();
    let on = false;
    for (let l = 0; l <= 360; l += 3) { const e = A.eclToEq(l, 0, now), q = eqProj(e.ra, e.dec, L); if (!q.p || q.h < -30) { on = false; continue; } if (!on) { c.moveTo(q.p[0], q.p[1]); on = true; } else c.lineTo(q.p[0], q.p[1]); }
    c.stroke(); c.setLineDash([]);
    // takımyıldız çizgileri
    c.strokeStyle = ink(D ? 0.085 : 0.11); c.lineWidth = 0.8; c.beginPath();
    SD.lines.forEach(seg => { let pen = false; seg.forEach(([ra, dec]) => { const q = eqProj(ra, dec, L); if (!q.p || q.h < -5) { pen = false; return; } if (!pen) { c.moveTo(q.p[0], q.p[1]); pen = true; } else c.lineTo(q.p[0], q.p[1]); }); });
    c.stroke();
    // yıldızlar: kadir → büyüklük, B−V → ton; ufka yakın sönükleşir
    const S = SD.stars, cand = [];
    for (let i = 0; i < S.length; i += 4) {
      const q = eqProj(S[i], S[i + 1], L); if (!q.p || q.h < 0) continue;
      const m = S[i + 2], ext = Math.min(1, q.h / 12 + 0.25), r = Math.max(0.45, (5.6 - m) * 0.5), a = Math.min(1, (0.25 + (5.4 - m) * 0.2)) * ext;
      c.fillStyle = D ? tint(S[i + 3], a) : 'rgba(11,11,15,' + (a * 0.55).toFixed(3) + ')';
      c.beginPath(); c.arc(q.p[0], q.p[1], r, 0, 7); c.fill();
      if (m < 2.2 && D) cand.push([q.p[0], q.p[1], r, S[i + 3]]);
    }
    glints = cand.slice(0, 48).map((s, k) => ({ x: s[0], y: s[1], r: s[2], bv: s[3], ph: k * 1.7, sp: 0.6 + (k % 5) * 0.17 }));
    // adlar: takımyıldızlar ve parlak yıldızlar
    c.font = '600 9.5px "Geist Mono", monospace'; c.fillStyle = ink(D ? 0.15 : 0.24);
    SD.names.forEach(([n, ra, dec]) => { const q = eqProj(ra, dec, L); if (q.p && q.h > 8) c.fillText(n.toLocaleUpperCase('tr-TR').split('').join(' '), q.p[0], q.p[1]); });
    c.font = '500 10.5px "DM Sans", Geist, sans-serif'; c.textAlign = 'left'; c.fillStyle = ink(D ? 0.42 : 0.5);
    SD.bright.forEach(([n, ra, dec]) => { const q = eqProj(ra, dec, L); if (q.p && q.h > 4) c.fillText(n, q.p[0] + 6, q.p[1] - 5); });
    const so = A.sun(now), sq = eqProj(so.ra, so.dec, L);
    if (sq.p && sq.h > -2) {
      const sg = c.createRadialGradient(sq.p[0], sq.p[1], 0, sq.p[0], sq.p[1], 60);
      sg.addColorStop(0, D ? 'rgba(255,250,225,.55)' : 'rgba(160,120,0,.25)'); sg.addColorStop(1, 'rgba(255,250,225,0)');
      c.fillStyle = sg; c.beginPath(); c.arc(sq.p[0], sq.p[1], 60, 0, 7); c.fill();
      c.fillStyle = D ? '#FFF8E0' : '#8A6A00'; c.beginPath(); c.arc(sq.p[0], sq.p[1], 6, 0, 7); c.fill();
    }
    c.restore();
    last = { ts: now, sky: sk, lat, lon, lst: L };
    placeGlints();
  }

  /** Pırıltılar: parlak yıldızların üstünde, levhayla birlikte dönen küçük öğeler. Parlama (eski sin⁶ darbesi)
   *  CSS anahtar karesiyle; süre ve evre her yıldıza özgü. */
  function placeGlints() {
    if (!glw) return;
    if (!dark()) { glw.innerHTML = ''; return; }
    const { cx, cy } = geo;
    glw.innerHTML = glints.map(g => {
      const T = 2 * Math.PI / g.sp, sz = g.r * 16;
      // tepe anı: sin(s·sp + ph) = 1 → s = (π/2 − ph) / sp ; anahtar karede tepe %25'te
      const delay = ((Math.PI / 2 - g.ph) / g.sp - T * .25) % T;
      return '<i style="left:' + (g.x - cx + Rc - sz / 2).toFixed(1) + 'px;top:' + (g.y - cy + Rc - sz / 2).toFixed(1) + 'px;width:' + sz.toFixed(1) + 'px;--c:' + tint(g.bv, .55) + ';--hc:' + tint(g.bv, .5) + ';--h:' + (g.r * 3 / (sz / 2) * 100).toFixed(1) + '%;animation-duration:' + T.toFixed(2) + 's;animation-delay:' + delay.toFixed(2) + 's"></i>';
    }).join('');
  }
  function frame() { apply(); }
  function kick() { apply(); }
  /** Dönüş ve kayma CSS ile (geçişler stil dosyasında): ekran kartı oynatır. */
  function apply() {
    if (!rot) return;
    const still = reduce();
    rot.classList.toggle('still', still);
    rot.style.rotate = view + 'deg';
    rot.style.translate = (still ? 0 : mx) + 'px ' + (still ? 0 : my) + 'px';
  }

  /** Sekme değişince gök birkaç derece döner (yumuşak geçişle; hareketleri azalt açıksa hemen). */
  function turn(deg) { view = deg; apply(); }

  function init() {
    if (cvs) return;
    const wrap = document.createElement('div'); wrap.className = 'sky'; wrap.setAttribute('aria-hidden', 'true');
    rot = document.createElement('div'); rot.className = 'sky-rot';
    plate = document.createElement('canvas'); plate.className = 'sky-plate'; cvs = plate;
    glw = document.createElement('div'); glw.className = 'sky-gl';
    rot.appendChild(plate); rot.appendChild(glw); wrap.appendChild(rot);
    document.body.insertBefore(wrap, document.body.firstChild);
    ctx = pctx = plate.getContext('2d');
    layout(); draw(); apply();
    let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { layout(); draw(); }, 120); });
    timer = setInterval(draw, 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) draw(); });
    let pq = 0;
    addEventListener('pointermove', e => {
      if (reduce()) return;
      mx = (e.clientX / W - 0.5) * -14; my = (e.clientY / H - 0.5) * -10;
      if (!pq) pq = requestAnimationFrame(() => { pq = 0; apply(); });
    }, { passive: true });
    new MutationObserver(() => { draw(); apply(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    // sade mod açılıp kapanınca yalnızca geçişler değişir (yeniden çizim yok)
    let wasStill = reduce();
    new MutationObserver(() => { const st = reduce(); if (st !== wasStill) { wasStill = st; apply(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    if (root.matchMedia) root.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { draw(); });
  }

  root.SSSky = { init, draw, turn, kick, state: () => last };
})(typeof self !== 'undefined' ? self : this);

