/* StokShizu — ikinci hareket katmanı (yalnızca görünüm; uygulama koduna bağlı değildir).
 *  1) Kayarak beliren içerik: sekme açılınca kartlar sırayla gelir, aşağıda kalanlar kaydırdıkça belirir.
 *     Kasada her değişiklikte ekran yeniden çizildiğinde tekrar oynamaz (yalnızca sekme değişince / açılışta).
 *  2) 3B eğilme: katalog kartı, özet kutusu, tema kartı imleci izleyerek hafifçe eğilir; üstünde parlama gezer.
 *  3) Manyetik düğmeler: ana düğmeler imlece doğru birkaç piksel çekilir.
 *  4) Kaydırma hareketleri (dokunmatik): data-swipe-r / data-swipe-l taşıyan satır sağa / sola çekilince
 *     altından işlem etiketi çıkar; yeterince çekilirse o işlem (data-a) çalışır.
 *  5) Kutlama: ödeme / satış kaydı, borç düzeltme, hedef tamamlanınca bildirimden kayan yıldız ve parıltı patlaması.
 *  6) Sekme geçişinde yön: sağdaki sekmeye geçince içerik sağdan, soldakine geçince soldan gelir.
 *  7) Hızlı satış düğmesinde sepetteki adet rozeti.
 * Sade mod (html.calm) ya da sistemde hareket azaltma açıksa hiçbiri çalışmaz. */
(function () {
  'use strict';
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  const calm = () => html.classList.contains('calm') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const fine = () => window.matchMedia && matchMedia('(pointer: fine)').matches;

  /* ---------- 1) Kayarak belirme ---------- */
  const RV = '#main .card, #main .tile, #main .pcard, #main button.row, #main .row.dl-r, #main .tx, #main .sec-min, #main [data-sec], #main h2';
  let io = null, entering = false, enterT = 0, pass = 0;
  function revealSetup() {
    if (calm() || !('IntersectionObserver' in window)) return;
    if (!io) io = new IntersectionObserver(es => {
      let k = 0;
      es.forEach(e => {
        if (!e.isIntersecting) return;
        const el = e.target; io.unobserve(el);
        el.style.setProperty('--rv', (k++ % 10) * 55 + 'ms');
        el.classList.add('rv-in');
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    const seen = new Set(), again = pass++ > 0;
    document.querySelectorAll(RV).forEach(el => {
      // iç içe seçilenlerde yalnız en dıştaki hareket etsin
      for (let p = el.parentElement; p && p.id !== 'main'; p = p.parentElement) if (seen.has(p)) return;
      seen.add(el);
      if (el.classList.contains('rv')) return;
      if (el.parentElement && el.parentElement.id === 'main') return;   // #main'in doğrudan çocuklarını motion.js canlandırır
      // Aynı geçişte ekran ikinci kez çizildiyse görünür alandakiler yeniden oynamasın (titreme olmasın)
      if (again) { const r = el.getBoundingClientRect(); if (r.top < innerHeight && r.bottom > 0) return; }
      el.classList.add('rv'); io.observe(el);
    });
  }
  // Güvenlik: gözlemci bir öğeyi kaçırırsa (gizli sekme vb.) ekranda kalan gizli öğeler 2,5 sn sonra yine görünür.
  function sweep() { document.querySelectorAll('.rv:not(.rv-in)').forEach(el => { const r = el.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) el.classList.add('rv-in'); }); }
  function enter() { setTimeout(sweep, 2500); entering = true; pass = 0; clearTimeout(enterT); enterT = setTimeout(() => { entering = false; }, 900); requestAnimationFrame(revealSetup); }

  /* ---------- 6) Sekme yönü ---------- */
  function tabIndex(v) { const b = [...document.querySelectorAll('#nav [data-a="tab"]')]; return b.findIndex(x => x.dataset.v === v); }
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-a="tab"]');
    if (!t) return;
    const cur = document.querySelector('#nav [aria-current="page"]'), from = cur ? tabIndex(cur.dataset.v) : -1, to = tabIndex(t.dataset.v);
    html.dataset.dir = to >= from ? 'r' : 'l';
    enter();
  }, true);

  /* ---------- 2) 3B eğilme ve 3) manyetik düğmeler ---------- */
  const TILT = '.pcard, .tile, .th-card, .ds-r, .gal-empty, .qs-cam';
  const MAG = '.btn.primary, .qs-fab, .lbx button';
  let tiltEl = null, magEl = null;
  function onMove(e) {
    if (calm() || e.pointerType === 'touch') return;
    const t = e.target.closest ? e.target.closest(TILT) : null;
    if (tiltEl && tiltEl !== t) { tiltEl.style.transform = ''; tiltEl.classList.remove('tilting'); tiltEl = null; }
    if (t) {
      const r = t.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      t.classList.add('tilting'); tiltEl = t;
      t.style.transform = 'perspective(800px) rotateX(' + (-y * 7).toFixed(2) + 'deg) rotateY(' + (x * 9).toFixed(2) + 'deg) translateY(-3px)';
      t.style.setProperty('--gx', ((x + .5) * 100).toFixed(1) + '%'); t.style.setProperty('--gy', ((y + .5) * 100).toFixed(1) + '%');
    }
    const m = e.target.closest ? e.target.closest(MAG) : null;
    if (magEl && magEl !== m) { magEl.style.translate = ''; magEl = null; }
    if (m && !m.disabled) {
      const r = m.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      m.style.translate = (dx * .14).toFixed(1) + 'px ' + (dy * .22).toFixed(1) + 'px'; magEl = m;
    }
  }
  function onLeave() { if (tiltEl) { tiltEl.style.transform = ''; tiltEl.classList.remove('tilting'); tiltEl = null; } if (magEl) { magEl.style.translate = ''; magEl = null; } }

  /* ---------- 4) Kaydırma hareketleri ---------- */
  let sw = null, swallow = false;
  function swStart(e) {
    if (e.pointerType === 'mouse') return;
    const el = e.target.closest && e.target.closest('[data-swipe-r],[data-swipe-l]');
    if (!el || e.target.closest('input,select,textarea')) return;
    sw = { el, x: e.clientX, y: e.clientY, dx: 0, on: false, id: e.pointerId };
  }
  function swMove(e) {
    if (!sw || e.pointerId !== sw.id) return;
    const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
    if (!sw.on) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; }   // dikey kaydırma: sayfa kaysın
      if (Math.abs(dx) < 14) return;
      const side = dx > 0 ? 'r' : 'l';
      if (!sw.el.dataset['swipe' + side.toUpperCase()] && !sw.el.getAttribute('data-swipe-' + side)) { sw = null; return; }
      sw.on = true; sw.el.classList.add('swiping');
      // Satırın arkasında, satırın eski yerinde duran işlem zemini (satır kaydıkça açılır)
      const r = sw.el.getBoundingClientRect(), lab = document.createElement('div');
      lab.className = 'sw-lab'; lab.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;border-radius:' + getComputedStyle(sw.el).borderRadius;
      sw.lab = lab; document.body.appendChild(lab);
    }
    const side = dx > 0 ? 'r' : 'l', act = sw.el.getAttribute('data-swipe-' + side);
    sw.dx = act ? dx : dx * .15;
    sw.el.style.transform = 'translateX(' + sw.dx + 'px)';
    const ok = Math.abs(sw.dx) > 90;
    sw.lab.textContent = act ? (sw.el.getAttribute('data-swipe-' + side + 'l') || '') : '';
    sw.lab.className = 'sw-lab ' + side + (ok ? ' ok' : '');
  }
  function swEnd(e) {
    if (!sw || (e && e.pointerId !== sw.id)) return;
    const s = sw; sw = null;
    if (!s.on) return;
    swallow = true; setTimeout(() => { swallow = false; }, 350);
    const side = s.dx > 0 ? 'r' : 'l', act = s.el.getAttribute('data-swipe-' + side), fire = act && Math.abs(s.dx) > 90;
    s.el.classList.remove('swiping'); s.el.classList.add('sw-back');
    s.el.style.transform = fire ? 'translateX(' + (side === 'r' ? 40 : -40) + 'px)' : '';
    setTimeout(() => { s.el.style.transform = ''; setTimeout(() => { s.el.classList.remove('sw-back'); if (s.lab) s.lab.remove(); }, 260); }, fire ? 120 : 0);
    if (fire) {
      if (navigator.vibrate) try { navigator.vibrate(12); } catch (x) { }
      const b = document.createElement('button'); b.hidden = true; b.dataset.a = act; b.dataset.v = s.el.dataset.v || '';
      document.body.appendChild(b); b.click(); b.remove();
    }
  }

  /* ---------- 5) Kutlama ---------- */
  let cv = null, parts = [], raf = 0;
  function burst(x, y, big) {
    if (calm()) return;
    if (!cv) { cv = document.createElement('canvas'); cv.className = 'fx-canvas'; cv.setAttribute('aria-hidden', 'true'); document.body.appendChild(cv); }
    const dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
    const cols = ['#8F82FF', '#ffffff', '#ffd76a', '#7fd4ff', '#b18cff'], n = big ? 90 : 46;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (big ? 5 : 3.6) + Math.random() * (big ? 7 : 4.5);
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (big ? 4 : 2.5), life: 1, d: .010 + Math.random() * .012, s: 1.4 + Math.random() * 2.8, c: cols[i % cols.length], star: i % 4 === 0, r: Math.random() * 6 });
    }
    // birkaç kayan yıldız
    for (let i = 0; i < (big ? 5 : 2); i++) parts.push({ x: x - 40 + Math.random() * 80, y, vx: -6 - Math.random() * 6, vy: -9 - Math.random() * 5, life: 1, d: .016, s: 2.6, c: '#ffffff', comet: true, tail: [] });
    if (!raf) raf = requestAnimationFrame(tick);
    function tick() {
      const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight);
      parts = parts.filter(p => p.life > 0);
      for (const p of parts) {
        p.x += p.vx; p.y += p.vy; p.vy += p.comet ? .25 : .16; p.vx *= .985; p.life -= p.d; p.r += .08;
        g.globalAlpha = Math.max(0, p.life);
        if (p.comet) {
          p.tail.push([p.x, p.y]); if (p.tail.length > 14) p.tail.shift();
          const t0 = p.tail[0], gr = g.createLinearGradient(t0[0], t0[1], p.x, p.y); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,.9)');
          g.strokeStyle = gr; g.lineWidth = 2.2; g.beginPath(); g.moveTo(t0[0], t0[1]); for (const q of p.tail) g.lineTo(q[0], q[1]); g.stroke();
          g.fillStyle = '#fff'; g.beginPath(); g.arc(p.x, p.y, 2.4, 0, 7); g.fill();
        } else if (p.star) {
          g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.beginPath();
          for (let k = 0; k < 4; k++) { g.rotate(Math.PI / 2); g.moveTo(0, 0); g.quadraticCurveTo(p.s * .35, p.s * .35, 0, p.s * 2.6); g.quadraticCurveTo(-p.s * .35, p.s * .35, 0, 0); }
          g.fill(); g.restore();
        } else { g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.s, 0, 7); g.fill(); }
      }
      g.globalAlpha = 1;
      if (parts.length) raf = requestAnimationFrame(tick); else { raf = 0; g.clearRect(0, 0, innerWidth, innerHeight); }
    }
  }
  const BIG = /^ODM-.*kaydedildi|Düzeltildi|Borç cariye işlendi|plana eklendi|hedefi tamam/i, SMALL = /^SAT-.*kaydedildi|fotoğraf eklendi|Ürün eklendi/i;
  function watchToast() {
    const t = document.getElementById('toast'); if (!t) return;
    let last = '';
    new MutationObserver(() => {
      if (!t.classList.contains('on')) { last = ''; return; }
      const txt = t.textContent; if (txt === last) return; last = txt;
      const big = BIG.test(txt); if (!big && !SMALL.test(txt)) return;
      const r = t.getBoundingClientRect(); burst(r.left + r.width / 2, r.top, big);
    }).observe(t, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  }
  window.SSFx = { burst };

  /* ---------- 7) Hızlı satış rozeti ---------- */
  function badge() {
    const f = document.getElementById('qsfab'); if (!f) return;
    const n = document.querySelectorAll('#main .dline, #qs .dline').length;
    let b = f.querySelector('.qs-n');
    if (!n) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('i'); b.className = 'qs-n'; f.appendChild(b); }
    if (b.textContent !== String(n)) { b.textContent = n; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
  }

  /* ---------- 8) Kaydırma katmanı: üst çubuk cama döner, paralaks için --sy ---------- */
  let sq = 0;
  function onScroll() {
    if (sq) return;
    sq = requestAnimationFrame(() => {
      sq = 0; const y = window.scrollY || 0;
      html.classList.toggle('k-scrolled', y > 8);
      if (!calm()) html.style.setProperty('--sy', Math.min(4000, y).toFixed(0));
    });
  }

  /* ---------- 9) Komuta kartındaki "Sat" görünürken yüzen "Sat" düğmesi çekilir (aynı düğme iki kez görünmesin) ---------- */
  let kio = null;
  function watchKmt() {
    if (!('IntersectionObserver' in window)) return;
    if (!kio) kio = new IntersectionObserver(es => es.forEach(e => html.classList.toggle('kmt-on', e.isIntersecting)), { threshold: 0.4 });
    kio.disconnect();
    const q = document.querySelector('#main .kmt-q');
    if (q) kio.observe(q); else html.classList.remove('kmt-on');
  }

  function boot() {
    addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave, true);
    document.addEventListener('pointerdown', swStart, { passive: true });
    document.addEventListener('pointermove', swMove, { passive: true });
    document.addEventListener('pointerup', swEnd, true);
    document.addEventListener('pointercancel', swEnd, true);
    document.addEventListener('click', e => { if (swallow && e.isTrusted) { swallow = false; e.preventDefault(); e.stopPropagation(); } }, true);
    const main = document.getElementById('main');
    if (main) new MutationObserver(() => { if (entering) requestAnimationFrame(revealSetup); badge(); watchKmt(); }).observe(main, { childList: true });
    watchKmt();
    const host = document.getElementById('sheetHost');
    if (host) new MutationObserver(badge).observe(host, { childList: true, subtree: true });
    watchToast();
    if (!document.querySelector('.aurora')) { const a = document.createElement('div'); a.className = 'aurora'; a.setAttribute('aria-hidden', 'true'); document.body.prepend(a); }
    enter();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

