/* StokShizu — hikâye oynatıcısı (ay sonu hikâyesi gibi tam ekran, kendiliğinden geçen sayfalar).
 * SSHikaye.open({ slides: [{ html, cls, dur }], label, onEnd })
 *  - Üstte sayfa sayısı kadar ilerleme çubuğu; her sayfa dur ms (varsayılan 6500) sonra geçer.
 *  - Ekranın sol üçte birine dokun: geri · sağına dokun: ileri · basılı tut: durakla (bırakınca sürer).
 *  - Klavye: ← → boşluk (durakla) Esc (kapat). Sade modda geçiş animasyonları kapalı, otomatik geçiş sürer.
 *  - Sayfanın içindeki [data-hk-act] düğmeleri dokunma gezintisini tetiklemez (kendi işini yapar).
 * Açıkken kök öğe data-awake taşır: hafif.js "dinlenme" moduna geçmez. */
(function () {
  'use strict';
  if (typeof document === 'undefined') return;
  let st = null;

  function close() {
    if (!st) return;
    const s = st; st = null;
    clearTimeout(s.timer); cancelAnimationFrame(s.raf);
    document.removeEventListener('keydown', s.onKey, true);
    s.el.classList.remove('on'); s.el.classList.add('out');
    setTimeout(() => s.el.remove(), 380);
    if (s.onClose) try { s.onClose(); } catch (e) { }
  }
  function show(i) {
    const s = st; if (!s) return;
    if (i < 0) i = 0;
    if (i >= s.slides.length) { if (s.onEnd) try { s.onEnd(); } catch (e) { } s.paused = true; s.i = s.slides.length - 1; bars(1); return; }
    const prev = s.i; s.i = i; s.t0 = performance.now(); s.acc = 0;
    const sl = s.slides[i], box = s.el.querySelector('.hk-stage');
    const page = document.createElement('section');
    page.className = 'hk-page ' + (sl.cls || '') + (i < prev ? ' back' : '');
    page.setAttribute('aria-label', (i + 1) + '. sayfa');
    page.innerHTML = sl.html;
    const old = box.querySelector('.hk-page:not(.leave)');
    if (old) { old.classList.add('leave'); setTimeout(() => old.remove(), 600); }
    box.appendChild(page);
    requestAnimationFrame(() => page.classList.add('in'));
    if (window.SSFlip) try { SSFlip.scan(page); } catch (e) { }
    if (window.SSDuyu && i > 0) SSDuyu.ev('pano', 3);
    s.el.querySelector('.hk-n').textContent = (i + 1) + ' / ' + s.slides.length;
    s.paused = false; tick();
  }
  function bars(force) {
    const s = st; if (!s) return;
    const sl = s.slides[s.i], dur = sl.dur || 6500, k = force != null ? force : Math.min(1, (s.acc + (s.paused ? 0 : performance.now() - s.t0)) / dur);
    s.el.querySelectorAll('.hk-bar i').forEach((b, j) => { b.style.transform = 'scaleX(' + (j < s.i ? 1 : j > s.i ? 0 : k) + ')'; });
    return k;
  }
  function tick() {
    const s = st; if (!s) return;
    cancelAnimationFrame(s.raf);
    const loop = () => {
      if (!st || st !== s) return;
      if (!s.paused && !document.hidden) { const k = bars(); if (k >= 1) { show(s.i + 1); return; } }
      s.raf = requestAnimationFrame(loop);
    };
    s.raf = requestAnimationFrame(loop);
  }
  function pause(on) {
    const s = st; if (!s || s.paused === on) return;
    if (on) { s.acc += performance.now() - s.t0; } else { s.t0 = performance.now(); }
    s.paused = on; s.el.classList.toggle('paused', on);
  }

  function open(o) {
    close();
    const slides = (o && o.slides || []).filter(Boolean); if (!slides.length) return;
    const el = document.createElement('div');
    el.className = 'hk'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', o.label || 'Hikâye');
    el.setAttribute('data-awake', '');
    el.innerHTML = '<div class="hk-bg" aria-hidden="true"></div><div class="hk-top"><div class="hk-bars">' + slides.map(() => '<span class="hk-bar"><i></i></span>').join('') + '</div>' +
      '<div class="hk-hd"><b>' + (o.title || '') + '</b><span class="hk-n"></span><button class="hk-x" type="button" aria-label="Kapat" data-hk-act="x">✕</button></div></div>' +
      '<div class="hk-stage"></div><div class="hk-hint" aria-hidden="true">Geri ‹ dokun › ileri · basılı tut: durakla</div>';
    document.body.appendChild(el);
    st = { el, slides, i: -1, paused: false, acc: 0, t0: 0, raf: 0, onEnd: o.onEnd, onClose: o.onClose };
    let down = 0, held = false, ht = 0;
    el.addEventListener('pointerdown', e => {
      if (e.target.closest('[data-hk-act],a,button,input')) return;
      down = performance.now(); held = false; clearTimeout(ht); ht = setTimeout(() => { held = true; pause(true); }, 220);
    });
    const up = e => {
      clearTimeout(ht);
      if (!down) return; down = 0;
      if (held) { pause(false); return; }
      if (e.type !== 'pointerup' || e.target.closest('[data-hk-act],a,button,input')) return;
      const x = e.clientX / innerWidth;
      if (x < .33) show(st.i - 1); else show(st.i + 1);
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('click', e => { const b = e.target.closest('[data-hk-act="x"]'); if (b) close(); });
    st.onKey = e => {
      if (!st) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); show(st.i + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); show(st.i - 1); }
      else if (e.key === ' ') { e.preventDefault(); pause(!st.paused); }
    };
    document.addEventListener('keydown', st.onKey, true);
    requestAnimationFrame(() => el.classList.add('on'));
    show(o.start || 0);
  }
  window.SSHikaye = { open, close, isOpen: () => !!st, go: i => st && show(i), pause };
})();

