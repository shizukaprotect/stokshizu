/* StokShizu — alışılmadık hareketler (yalnızca görünüm; uygulama koduna şu kadarıyla bağlı: data-flip, SSStars.set).
 *  1) Pano rakamları: data-flip="anahtar" taşıyan sayılar, eski havalimanı panoları gibi hane hane döner.
 *  2) Güneşe göre gölge: kartların gölgesi gerçek güneşin (gece Ay'ın) o anki yönüne ve yüksekliğine göre düşer.
 *     Sabah gölge sağa uzun, öğlen kısa, akşam sola uzun; gece soluk ve mavimsi. (Konum: İstanbul.)
 *  3) Hologram: katalog kartlarında fare ya da telefonun eğimi (jiroskop) ile kayan gökkuşağı parıltısı.
 *  4) Sayfa geçişi: sekme değişince sayfalar yöne göre kayarak ve netleşerek yer değiştirir, ince bir ışık şeridi geçer.
 *  5) Kurmalı onay: tehlikeli düğmeler (iptal, sil…) bir kez basınca değil, basılı tutunca çalışır;
 *     basılı tutarken düğme dolar ve kurma kolu döner. Klavyeyle (Enter) çalışma aynen sürer.
 *  6) Satış takımyıldızları: arka plandaki gökte her satış bir yıldız; ayın satışları birbirine bağlanır,
 *     geçmiş ayların takımyıldızları silik kalır. Yeni satışta yeni yıldız kayarak yerine düşer.
 * Sade mod (html.calm) ya da hareket azaltma açıksa hareketler durur; kurmalı onay yine ister. */
(function () {
  'use strict';
  if (typeof document === 'undefined') return;
  const html = document.documentElement, rs = html.style;
  const calm = () => html.classList.contains('calm') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const duyu = (t, n) => { try { document.dispatchEvent(new CustomEvent('hm:duyu', { detail: { t, n } })); } catch (e) { } };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- 1) Pano rakamları ---------- */
  const mem = new Map();
  function rollSeq(a, b) {
    const out = [a], down = b < a;
    let x = a;
    while (x !== b) { x = down ? x - 1 : x + 1; out.push(x); }
    return out.map(String);
  }
  function flipRun(el, from, to) {
    const n = Math.max(from.length, to.length);
    from = from.padStart(n, ' '); to = to.padStart(n, ' ');
    let h = '', k = 0;
    for (let i = 0; i < n; i++) {
      const a = from[i], b = to[i];
      if (a === b && !/\d/.test(b)) { h += '<span class="sf-s">' + esc(b === ' ' ? '' : b) + '</span>'; continue; }
      const seq = /\d/.test(a) && /\d/.test(b) ? rollSeq(+a, +b) : [a, b];
      if (seq.length === 1) { h += '<span class="sf-s">' + esc(b) + '</span>'; continue; }
      h += '<span class="sf"><span class="sf-c" style="--n:' + (seq.length - 1) + ';--d:' + (k++ * 55) + 'ms">' + seq.map(c => '<i>' + esc(c === ' ' ? ' ' : c) + '</i>').join('') + '</span></span>';
    }
    el.setAttribute('aria-label', to.trim());
    el.innerHTML = h;
    if (k) duyu('pano', k);
    setTimeout(() => { if (el.isConnected && el.getAttribute('aria-label') === to.trim()) { el.textContent = to.trim(); el.removeAttribute('aria-label'); } }, 1700);
  }
  function flipScan(root) {
    (root || document).querySelectorAll('[data-flip]:not([data-fl])').forEach(el => {
      el.dataset.fl = '1';
      const k = el.dataset.flip, to = el.textContent;
      const from = mem.has(k) ? mem.get(k) : to.replace(/\d/g, '0');
      mem.set(k, to);
      if (from === to || calm()) return;
      flipRun(el, from, to);
    });
  }

  /* ---------- 2) Güneşe göre gölge ---------- */
  const LAT = 41.01, LON = 28.98;
  function sunShadow() {
    const A = window.SSAstro; if (!A) return;
    const now = Date.now(), L = A.lst(now, LON), s = A.sun(now), h = A.altAz(s.ra, s.dec, LAT, L);
    let alt = h.alt, az = h.az, alpha = .6, tint = '0,0,0', night = false;
    if (alt <= 0) {
      night = true; const m = A.moon(now), mh = A.altAz(m.ra, m.dec, LAT, L);
      if (mh.alt > 0) { alt = mh.alt; az = mh.az; alpha = .45; } else { alt = 60; az = 180; alpha = .4; }
      tint = '6,12,40';
    }
    // Güneye bakan biri gibi: doğu solda, batı sağda. Işık soldan gelirse gölge sağa düşer.
    const len = Math.max(4, Math.min(34, 14 / Math.tan(Math.max(5, alt) * Math.PI / 180)));
    const x = Math.sin(az * Math.PI / 180) * len * .9, y = 6 + len * .38, blur = 18 + len * 1.1;
    rs.setProperty('--shx', x.toFixed(1) + 'px'); rs.setProperty('--shy', y.toFixed(1) + 'px');
    rs.setProperty('--shb', blur.toFixed(0) + 'px'); rs.setProperty('--sha', 'rgba(' + tint + ',' + alpha + ')');
    html.dataset.light = night ? 'ay' : alt < 15 ? 'alcak' : 'gunes';
  }

  /* ---------- 2b) Saate göre renk: vurgu rengi günün evresine göre değişir ----------
   * sabah altın · öğlen gümüş-mavi · akşam mor · gece lila (marka rengi).
   * Güneşin ufka göre yüksekliği (İstanbul) ile saat birlikte kullanılır; kapatılabilir (bu cihazda). */
  const FAZ_KEY = 'hmstock-saat-renk';
  const fazOn = () => { try { return localStorage.getItem(FAZ_KEY) === '1'; } catch (e) { return true; } };
  function fazOf(now) {
    const d = new Date(now), hr = d.getHours() + d.getMinutes() / 60, A = window.SSAstro;
    let alt = null;
    try { if (A) { const s = A.sun(now); alt = A.altAz(s.ra, s.dec, LAT, A.lst(now, LON)).alt; } } catch (e) { }
    if (alt != null ? alt <= -8 : (hr < 5.5 || hr >= 21)) return 'gece';
    if (hr < 11) return 'sabah';
    if (hr < 17 && (alt == null || alt > 6)) return 'gunduz';
    return 'aksam';
  }
  function faz() {
    const f = fazOn() ? fazOf(Date.now()) : null;
    if ((html.dataset.faz || null) === f) return;
    if (f) html.dataset.faz = f; else delete html.dataset.faz;
    if (window.SSStars) SSStars.kick();
  }
  window.SSFaz = { on: fazOn, of: fazOf, now: faz, set(v) { try { if (v) localStorage.setItem(FAZ_KEY, '1'); else localStorage.removeItem(FAZ_KEY); } catch (e) { } faz(); } };

  /* ---------- 3) Hologram: jiroskop ---------- */
  let gyroOn = false;
  function onTilt(e) {
    if (calm() || e.gamma == null) return;
    const gx = Math.max(-30, Math.min(30, e.gamma)), gy = Math.max(-30, Math.min(30, (e.beta || 0) - 40));
    rs.setProperty('--gyx', (50 + gx * 1.6).toFixed(0) + '%'); rs.setProperty('--gyy', (50 + gy * 1.6).toFixed(0) + '%');
    if (!gyroOn) { gyroOn = true; html.classList.add('gyro'); }
  }

  /* ---------- 4) Sayfa geçişi ----------
   * Sekme değişince eski sayfanın görünen kısmının bir kopyası (hayalet) gidilen yönün tersine hafifçe kayıp
   * derinliğe çekilerek söner; yeni sayfa diğer yandan süzülerek netleşir; arada ince bir ışık şeridi (saniye
   * ibresinin süpürmesi gibi) ekranı geçer. Üst çubuk, gezinme ve arka plandaki gök yerinde kalır.
   * Hareketlerin hepsi kayma, ölçek ve saydamlıktır: ekran kartında oynar, her web görünümünde aynı çalışır. */
  function pageTurn(run) {
    const dir = html.dataset.dir === 'l' ? 'l' : 'r', main = document.getElementById('main');
    if (calm() || !main) { run(); return; }
    const G = window.SSGecis;
    if (G && G.lite() && main.animate) { run(); G.play(main, dir, document.querySelector('.pg-sweep') || sweepEl()); return; }
    if (G) G.measure();
    let ghost = null;
    try {
      const r = main.getBoundingClientRect(), vh = innerHeight;
      // yalnızca ekranda görünen bölümler kopyalanır; ötekilerin yerine aynı yer kaplayan görünmez boşluk
      // (ızgara düzeni bozulmasın diye sınıfı korunur). Uzun kapsayıcıların (panel ızgarası) içine de inilir.
      const copy = (src, depth) => {
        const out = src.cloneNode(false);
        for (const c of src.children) {
          const cr = c.getBoundingClientRect();
          if (cr.bottom < -40 || cr.top > vh + 40) { const sp = document.createElement(c.tagName === 'SECTION' ? 'section' : 'div'); sp.className = c.className; sp.style.cssText = 'height:' + cr.height + 'px;visibility:hidden;padding:0;margin-top:' + getComputedStyle(c).marginTop; out.appendChild(sp); }
          else if (depth < 2 && cr.height > vh * 1.5 && c.children.length > 1) out.appendChild(copy(c, depth + 1));
          else out.appendChild(c.cloneNode(true));
        }
        return out;
      };
      ghost = copy(main, 0); ghost.removeAttribute('id');
      // kimlikler kaldırılır (SVG içindekiler hariç: degrade / kırpma başvuruları kopyada da çalışsın)
      ghost.querySelectorAll('[id]').forEach(e => { if (!e.closest('svg')) e.removeAttribute('id'); });
      ghost.classList.remove('fade', 'pg-in', 'pg-l'); ghost.classList.add('pg-ghost');
      if (dir === 'l') ghost.classList.add('l');
      ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true;
      ghost.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px';
      document.body.appendChild(ghost);
    } catch (e) { if (ghost) ghost.remove(); ghost = null; }
    run();
    sweep(dir);
    main.classList.remove('pg-in', 'pg-l'); void main.offsetWidth; main.classList.add('pg-in'); if (dir === 'l') main.classList.add('pg-l');
    setTimeout(() => main.classList.remove('pg-in', 'pg-l'), 700);
    if (ghost) { requestAnimationFrame(() => ghost.classList.add('go')); setTimeout(() => ghost.remove(), 520); }
  }
  function sweepEl() { const el = document.createElement('i'); el.className = 'pg-sweep'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); return el; }
  function sweep(dir) {
    const el = document.querySelector('.pg-sweep') || sweepEl();
    el.classList.remove('go', 'l'); void el.offsetWidth; el.classList.add('go'); if (dir === 'l') el.classList.add('l');
  }
  window.SSPage = { turn: pageTurn };

  /* ---------- 5) Kurmalı onay ---------- */
  const HOLD = '.btn.danger:not([data-a="logout"]),[data-hold]';
  const HOLD_MS = 950;
  let hold = null, armed = null;
  const crown = '<i class="hold-crown" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="6" y="5" width="12" height="14" rx="3"/><path d="M9 5v14M12 5v14M15 5v14"/><rect x="9" y="19" width="6" height="3" rx="1"/></svg></i>';
  function holdStart(e) {
    if (e.button > 0) return;
    const el = e.target.closest && e.target.closest(HOLD);
    if (!el || el.disabled) return;
    holdCancel();
    if (!el.querySelector('.hold-crown')) el.insertAdjacentHTML('beforeend', crown);
    el.classList.add('holding');
    hold = { el, t0: performance.now(), timer: setTimeout(() => holdFire(el), HOLD_MS) };
    duyu('kurma');
  }
  function holdFire(el) {
    hold = null; el.classList.remove('holding'); el.classList.add('held');
    duyu('onay');
    armed = el; el.click(); armed = null;
    setTimeout(() => el.classList.remove('held'), 500);
  }
  function holdCancel(e) {
    if (!hold) return;
    const h = hold; hold = null; clearTimeout(h.timer); h.el.classList.remove('holding');
    duyu('birak');
    if (e && performance.now() - h.t0 < HOLD_MS) tip(h.el);
  }
  /** Parmak / imleç düğmenin dışına çıkarsa kurma bırakılır. */
  function holdMove(e) {
    if (!hold) return;
    const r = hold.el.getBoundingClientRect(), m = 12;
    if (e.clientX < r.left - m || e.clientX > r.right + m || e.clientY < r.top - m || e.clientY > r.bottom + m) holdCancel();
  }
  function tip(el) {
    const r = el.getBoundingClientRect(), t = document.createElement('div');
    t.className = 'hold-tip'; t.textContent = 'Onaylamak için basılı tutun';
    t.style.left = (r.left + r.width / 2) + 'px'; t.style.top = (r.top - 8) + 'px';
    document.body.appendChild(t); setTimeout(() => t.remove(), 1800);
  }
  function holdClick(e) {
    const el = e.target.closest && e.target.closest(HOLD);
    if (!el || !e.isTrusted || e.detail === 0 || armed === el) return;   // klavye (detail 0) ve kod tıklaması geçer
    e.preventDefault(); e.stopImmediatePropagation();
  }

  /* ---------- 6) Satış takımyıldızları (arka plan) ---------- */
  let cv = null, months = [], lastCount = -1, fall = null;
  const CENTERS = [[.72, .3, .24], [.3, .22, .15], [.5, .1, .12], [.24, .76, .14], [.86, .78, .13], [.55, .9, .11]];
  let lay = null;
  function layout() {
    const W = innerWidth, H = innerHeight, S = window.SSArt; if (!S) return [];
    // yerleşim (yıldız konumları + çizgiler) yalnızca veri ya da ekran boyutu değişince yeniden hesaplanır
    if (lay && lay.m === months && lay.W === W && lay.H === H) return lay.v;
    const v = months.map((m, k) => {
      const c = CENTERS[k % CENTERS.length], R = Math.min(W, H) * c[2], cx = W * c[0], cy = H * c[1];
      // geçmiş aylarda en büyük 24 satış, bu ayda en fazla 90 yıldız (kalabalık yığın olmasın)
      const lim = k === 0 ? 90 : 24, sales = m.sales.length > lim ? m.sales.slice().sort((a, b) => b.amt - a.amt).slice(0, lim) : m.sales;
      const pts = S.starsOf(sales.slice().sort((a, b) => a.ts - b.ts), m.max).map(p => ({ x: cx + (p.x - .5) * 2 * R, y: cy + (p.y - .5) * 1.5 * R, r: p.r, id: p.id }));
      return { k, label: m.label, pts, cx, cy, R, edges: S.mstEdges(pts) };
    });
    lay = { m: months, W, H, v }; return v;
  }
  /* Durağan katman (çizgiler, ay adları) yalnızca veri / boyut / tema değişince bir kez çizilir. */
  let base = null, baseKey = '';
  function star(g, p, R) {
    g.beginPath(); g.moveTo(p.x, p.y - R * 1.8); g.quadraticCurveTo(p.x + R * .3, p.y - R * .3, p.x + R * 1.8, p.y); g.quadraticCurveTo(p.x + R * .3, p.y + R * .3, p.x, p.y + R * 1.8);
    g.quadraticCurveTo(p.x - R * .3, p.y + R * .3, p.x - R * 1.8, p.y); g.quadraticCurveTo(p.x - R * .3, p.y - R * .3, p.x, p.y - R * 1.8); g.fill();
  }
  /** Vurgu renginin (saate göre değişir) r,g,b karşılığı. */
  function limeRgb() {
    const v = getComputedStyle(html).getPropertyValue('--lime').trim(), m = /^#([0-9a-f]{6})$/i.exec(v);
    if (!m) return '200,240,49';
    const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].join(',');
  }
  /** Yıldız resimleri (dört köşeli parıltı + hale), tema / renk değişince yeniden üretilir. */
  let spCache = null;
  function sprites(dark) {
    const key = (dark ? 'd' : 'l') + (html.dataset.faz || '');
    if (spCache && spCache.key === key) return spCache;
    const mk = col => {
      const c = document.createElement('canvas'), N = 64; c.width = c.height = N;
      const g = c.getContext('2d'), p = { x: N / 2, y: N / 2 }, R = N / 2 / 2.6;
      g.fillStyle = col; g.globalAlpha = .2; g.beginPath(); g.arc(p.x, p.y, R * 2.6, 0, 7); g.fill();
      g.globalAlpha = .85 / .85; star(g, p, R); return c;
    };
    const cur = dark ? 'rgb(' + limeRgb().split(',').map(x => Math.round(+x + (255 - x) * .55)).join(',') + ')' : '#4A4480';
    const c0 = mk(cur), c1 = mk(dark ? '#ffffff' : '#4A4480');
    spCache = { key, cur: c0, old: c1, curU: c0.toDataURL(), oldU: c1.toDataURL() };
    return spCache;
  }
  const alphaOf = k => k === 0 ? .9 : Math.max(.14, .4 - k * .06);
  const radOf = (c, p) => (1.4 + p.r * 3) * (c.k === 0 ? 1 : .7);
  function drawBase(L, W, H, dpr, dark, hideLast) {
    const key = W + 'x' + H + '@' + dpr + (dark ? 'd' : 'l') + (hideLast ? 'h' : '') + (html.dataset.faz || '');
    if (base && baseKey === key && base.L === L) return base;
    const c = base && base.cv || document.createElement('canvas');
    c.style.width = W + 'px'; c.style.height = H + 'px';
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    L.forEach(cl => {
      const al = alphaOf(cl.k), last = cl.pts.length - 1, hide = hideLast && cl.k === 0;
      g.lineWidth = cl.k === 0 ? 1.1 : .8;
      g.strokeStyle = dark ? 'rgba(' + limeRgb() + ',' + (.32 * al) + ')' : 'rgba(60,50,140,' + (.3 * al) + ')';
      g.beginPath(); (cl.edges || []).forEach(([a, b]) => { if (hide && (a === last || b === last)) return; g.moveTo(cl.pts[a].x, cl.pts[a].y); g.lineTo(cl.pts[b].x, cl.pts[b].y); }); g.stroke();
      g.globalAlpha = al * .7; g.fillStyle = dark ? 'rgba(220,230,255,.75)' : 'rgba(40,50,70,.7)';
      g.font = (cl.k === 0 ? '600 12px ' : '500 10px ') + 'Geist, system-ui, sans-serif'; g.textAlign = 'center';
      if (cl.pts.length) g.fillText(cl.label, cl.cx, cl.cy + cl.R * .95 + 14);
      g.globalAlpha = 1;
    });
    base = { cv: c, L }; baseKey = key; return base;
  }
  /* Ekrana yerleşim: çizgiler ve ay adları tuvalde (yalnızca veri / boyut / tema / renk değişince çizilir);
   * her yıldız ayrı bir küçük öğe — pırıltısı CSS anahtar karesiyle ekran kartında oynar (her yıldız kendi evresinde,
   * eskisiyle aynı: .7 + .3·sin(1,7·t + φ)). Yeni satışta kayan yıldız da ekran kartında uçar. Ana iş parçacığı
   * yıldızlar için hiç kare çizmez. */
  let host = null, stl = null, stKey = '';
  const TW = 2 * Math.PI / 1.7;
  function render() {
    if (!host) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight;
    const dark = html.getAttribute('data-theme') !== 'light', L = layout(), hideLast = !!fall;
    // durağan katman doğrudan görünen tuvale
    if (!base || base.cv !== cv) base = { cv, L: null };
    drawBase(L, W, H, dpr, dark, hideLast);
    const key = baseKey + '|' + (calm() ? 'c' : '');
    if (key === stKey) return;
    stKey = key;
    const spr = sprites(dark), still = calm();
    stl.style.setProperty('--s0', 'url(' + spr.curU + ')'); stl.style.setProperty('--s1', 'url(' + spr.oldU + ')');
    stl.classList.toggle('still', still);
    stl.innerHTML = L.map(cl => {
      const last = cl.pts.length - 1;
      return '<div class="stg" style="opacity:' + alphaOf(cl.k).toFixed(3) + ';--s:var(--s' + (cl.k === 0 ? 0 : 1) + ')">' + cl.pts.map((p, i) => {
        const R = radOf(cl, p), S = R * 2.6 * 2, ph = i * 2.1 + cl.k, tp = ((Math.PI / 2 - ph) / 1.7 % TW + TW) % TW;
        return '<i' + (hideLast && cl.k === 0 && i === last ? ' class="h"' : '') + ' style="left:' + (p.x - S / 2).toFixed(1) + 'px;top:' + (p.y - S / 2).toFixed(1) + 'px;width:' + S.toFixed(1) + 'px;animation-delay:' + (-((TW - tp) % TW)).toFixed(2) + 's"></i>';
      }).join('') + '</div>';
    }).join('');
  }
  /** Yeni satış: kayan yıldız ekranın üst kısmından yeni yerine iner, sonra yıldız yanar ve parıltı saçılır. */
  function fallStar() {
    const L = layout(), cl = L[0]; if (!cl || !cl.pts.length) { fall = null; render(); return; }
    const p = cl.pts[cl.pts.length - 1], W = innerWidth, H = innerHeight, dx = W * .35, dy = H * .4, len = Math.hypot(dx, dy) * .25;
    const dark = html.getAttribute('data-theme') !== 'light', ang = Math.atan2(dy, dx) * 180 / Math.PI;
    const el = document.createElement('i'); el.className = 'st-fall' + (dark ? '' : ' lt');
    el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; el.style.setProperty('--len', len.toFixed(1) + 'px'); el.style.setProperty('--ang', ang.toFixed(1) + 'deg');
    host.appendChild(el);
    const an = el.animate([{ transform: 'translate(' + (-dx) + 'px,' + (-dy) + 'px)' }, { transform: 'translate(0,0)' }], { duration: 1300, easing: 'cubic-bezier(.33,1,.68,1)', fill: 'forwards' });
    an.onfinish = () => { el.remove(); fall = null; render(); if (window.SSFx) SSFx.burst(p.x, p.y, false); };
  }
  function kick() { render(); }
  /** Uygulama ayları verir: [{label, sales:[{id, ts, amt}], max}] (0: bu ay). */
  function setStars(list) {
    months = list || [];
    if (!host) {
      host = document.createElement('div'); host.className = 'stars-l'; host.setAttribute('aria-hidden', 'true');
      cv = document.createElement('canvas'); cv.className = 'stars-cv';
      stl = document.createElement('div'); stl.className = 'stars-st';
      host.appendChild(cv); host.appendChild(stl); document.body.prepend(host);
      let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(render, 150); }, { passive: true });
      new MutationObserver(render).observe(html, { attributes: true, attributeFilter: ['data-theme', 'data-faz'] });
      let wasCalm = calm();
      new MutationObserver(() => { if (calm() !== wasCalm) { wasCalm = calm(); render(); } }).observe(html, { attributes: true, attributeFilter: ['class'] });
    }
    const n = months[0] ? months[0].sales.length : 0;
    const isNew = lastCount >= 0 && n > lastCount && !calm();
    lastCount = n;
    if (isNew) { fall = { t0: performance.now() }; render(); fallStar(); } else render();
  }
  window.SSFlip = { scan: flipScan };
  window.SSStars = { set: setStars, kick };

  function boot() {
    const main = document.getElementById('main');
    if (main) new MutationObserver(() => flipScan(main)).observe(main, { childList: true, subtree: true });
    flipScan(document);
    sunShadow(); faz(); setInterval(() => { sunShadow(); faz(); }, 5 * 60 * 1000);
    addEventListener('deviceorientation', onTilt, { passive: true });
    document.addEventListener('pointerdown', holdStart, true);
    ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, holdCancel, true));
    document.addEventListener('pointermove', holdMove, { passive: true, capture: true });
    document.addEventListener('click', holdClick, true);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });
    addEventListener('resize', kick, { passive: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

