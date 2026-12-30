/* StokShizu — imlecin arkasındaki kayan yıldız izi (yalnızca görünüm).
 * Fare hareket ettikçe son ~350 ms'lik yol, incelerek ve sönerek liladan beyaza ışıyan bir kuyruk olarak
 * çizilir; hızlı harekette kuyruktan küçük parıltılar dökülür ve süzülerek kaybolur. Fare durunca iz söner ve
 * çizim tamamen durur (boşta işlemci harcanmaz). Dokunmatik ekranda, "hareketleri azalt" açıkken ya da
 * Ayarlar'dan kapatılınca hiç çalışmaz. Tuval tıklamaları engellemez (pointer-events: none). */
(function (root) {
  'use strict';
  if (typeof document === 'undefined' || !root.matchMedia) return;
  const KEY = 'hmstock-iz', LIFE = 350, MAXP = 60;
  let cvs, ctx, W = 0, H = 0, dpr = 1, pts = [], sparks = [], raf = 0;
  const fine = root.matchMedia('(pointer: fine)'), still = root.matchMedia('(prefers-reduced-motion: reduce)');
  const on = () => { try { return localStorage.getItem(KEY) !== 'kapali'; } catch (e) { return true; } };
  const dark = () => { const t = document.documentElement.getAttribute('data-theme'); return t ? t === 'dark' : !root.matchMedia('(prefers-color-scheme: light)').matches; };
  const active = () => on() && fine.matches && !still.matches && !document.documentElement.classList.contains('sys-cursor') && !document.documentElement.classList.contains('calm');

  function size() { W = innerWidth; H = innerHeight; dpr = Math.min(2, root.devicePixelRatio || 1); cvs.width = W * dpr; cvs.height = H * dpr; cvs.style.width = W + 'px'; cvs.style.height = H + 'px'; }
  function ensure() {
    if (cvs) return;
    cvs = document.createElement('canvas'); cvs.className = 'trail'; cvs.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cvs); ctx = cvs.getContext('2d'); size();
    addEventListener('resize', size);
  }
  function move(e) {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    if (!active()) { if (pts.length) { pts = []; sparks = []; } return; }
    ensure();
    const t = performance.now(), last = pts[pts.length - 1];
    pts.push({ x: e.clientX, y: e.clientY, t });
    if (pts.length > MAXP) pts.shift();
    // hızlı harekette kuyruktan parıltı dök
    if (last) {
      const v = Math.hypot(e.clientX - last.x, e.clientY - last.y) / Math.max(1, t - last.t);
      if (v > 0.8 && Math.random() < Math.min(0.9, v * 0.25)) sparks.push({ x: e.clientX, y: e.clientY, vx: (Math.random() - 0.5) * 0.06 - (e.clientX - last.x) * 0.004, vy: (Math.random() - 0.2) * 0.06, t, life: 500 + Math.random() * 500, r: 1 + Math.random() * 1.6 });
      if (sparks.length > 40) sparks.shift();
    }
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function frame(t) {
    raf = 0;
    const D = dark(), c = ctx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    pts = pts.filter(p => t - p.t < LIFE);
    sparks = sparks.filter(s => t - s.t < s.life);
    // kuyruk: noktalar arasını, yaşa göre incelen ve sönen parçalarla çiz (baş tarafı kalın ve beyaz)
    if (pts.length > 1) {
      c.lineCap = 'round'; c.lineJoin = 'round';
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], k = 1 - (t - b.t) / LIFE;   // 1 = en yeni
        if (k <= 0) continue;
        const head = k * k;
        c.strokeStyle = D ? 'rgba(143,130,255,' + (0.55 * head).toFixed(3) + ')' : 'rgba(90,80,223,' + (0.5 * head).toFixed(3) + ')';
        c.lineWidth = 0.6 + 4.2 * head;
        c.shadowColor = D ? 'rgba(143,130,255,.8)' : 'rgba(116,102,240,.6)'; c.shadowBlur = 10 * head;
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
        if (head > 0.55) { c.strokeStyle = 'rgba(255,255,255,' + (0.85 * (head - 0.55) / 0.45).toFixed(3) + ')'; c.lineWidth = 1.4 * head; c.shadowBlur = 0; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
      }
      c.shadowBlur = 0;
    }
    // parıltılar: dört köşeli küçük yıldızlar, süzülüp söner
    sparks.forEach(s => {
      const age = (t - s.t) / s.life, a = 1 - age, x = s.x + s.vx * (t - s.t), y = s.y + s.vy * (t - s.t), r = s.r * (1 + age * 0.6);
      c.fillStyle = D ? 'rgba(255,255,255,' + (0.9 * a).toFixed(3) + ')' : 'rgba(90,80,223,' + (0.8 * a).toFixed(3) + ')';
      c.beginPath(); c.moveTo(x, y - r * 2.2); c.lineTo(x + r * .5, y - r * .5); c.lineTo(x + r * 2.2, y); c.lineTo(x + r * .5, y + r * .5);
      c.lineTo(x, y + r * 2.2); c.lineTo(x - r * .5, y + r * .5); c.lineTo(x - r * 2.2, y); c.lineTo(x - r * .5, y - r * .5); c.closePath(); c.fill();
    });
    if (pts.length > 1 || sparks.length) raf = requestAnimationFrame(frame);
    else c.clearRect(0, 0, W, H);
  }
  addEventListener('pointermove', move, { passive: true });
  document.addEventListener('mouseleave', () => { pts = []; });
  root.SSTrail = {
    enabled: on,
    set(v) { try { if (v) localStorage.removeItem(KEY); else localStorage.setItem(KEY, 'kapali'); } catch (e) { } if (!v) { pts = []; sparks = []; if (ctx) ctx.clearRect(0, 0, W, H); } }
  };
})(typeof self !== 'undefined' ? self : this);

