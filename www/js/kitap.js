/* StokShizu — kitapçık görüntüleyici: sayfaları gerçek bir kitap gibi çevrilen tam ekran okuyucu.
 * SSKitap.open({ pages: [{ html, cls }], start, title, toc, onAct(act), onPage(i) })
 *  - Geniş ekranda (yatay, ≥ 900 px) çift sayfa: solda bir sayfa, sağda bir sayfa; kapak tek başına ortada durur.
 *    Dar ekranda (telefon) tek sayfa.
 *  - Ekranda yalnızca açık olan sayfa(lar) durur. Çevirme sırasında tek bir yaprak döner: önünde şimdiki sayfa,
 *    arkasında gelecek sayfa. Yaprak dönerken alttaki sayfa zaten yerindedir; çevrilmiş yapraklar birikmez,
 *    sayfalar üst üste görünmez.
 *  - Çevirme bitmeden gelen yeni istek sıraya alınır: art arda dokunmak sayfa atlatmaz, her dokunuş bir sayfa
 *    ilerletir. İçindekiler satırları [data-kb-go="sayfa"] o sayfaya tek bir çevirmeyle gider.
 *  - Çevirme: sağ yarıya dokun / → / sağdan sola kaydır = ileri; sol yarı / ← / soldan sağa kaydır = geri.
 *    Home: kapak, End: son sayfa, Esc: kapat. Sayfadaki [data-kb-act="…"] düğmesi kitabı kapatıp onAct(act)'i çağırır.
 *  - Sade modda çevirme anlıktır. Açıkken kök öğe data-awake taşır. */
(function () {
  'use strict';
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  const calm = () => html.classList.contains('calm') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const DUR = 720, EASE = 'cubic-bezier(.645,.045,.355,1)';
  let st = null;

  const spreadMode = () => innerWidth >= 900 && innerWidth > innerHeight * 1.1;
  /** Görünüm sayısı: çift sayfada 0 = kapak (sağda), k ≥ 1 → sol 2k-1, sağ 2k; tek sayfada her sayfa bir görünüm. */
  const lastView = () => st.spread ? Math.floor(st.pages.length / 2) : st.pages.length - 1;
  const viewOf = page => st.spread ? Math.ceil(page / 2) : page;
  const pagesOf = v => st.spread ? { l: v > 0 ? 2 * v - 1 : -1, r: 2 * v < st.pages.length ? 2 * v : -1 } : { l: -1, r: v };
  function face(i, left, extra) {
    const p = st.pages[i];
    if (!p) return '';
    return '<section class="kb-face' + (left ? ' kb-pl' : '') + (extra ? ' ' + extra : '') + (p.cls ? ' ' + p.cls : '') + '">' + p.html + '</section>';
  }
  const blank = left => '<section class="kb-face kb-blank' + (left ? ' kb-pl' : '') + '"></section>';

  /** Sığdırma: taşan sayfanın yazısı en çok %21 küçülür; yine taşarsa sayfa kendi içinde kaydırılır (yazı kesilmez). */
  function fit(root) {
    (root || st.el).querySelectorAll('.kp').forEach(k => {
      k.style.removeProperty('--kfit'); k.classList.remove('kp-scroll', 'kp-tight');
      if (k.scrollHeight > k.clientHeight + 2) k.classList.add('kp-tight');
      let f = 1;
      while (k.scrollHeight > k.clientHeight + 2 && f > .79) { f -= .03; k.style.setProperty('--kfit', f.toFixed(2)); }
      if (k.scrollHeight > k.clientHeight + 2) k.classList.add('kp-scroll');
    });
  }
  /** Açık sayfaları yerine koyar (animasyonsuz). */
  function paint(v) {
    const s = st, pg = pagesOf(v), book = s.book;
    s.L.innerHTML = s.spread ? face(pg.l, true) : '';
    s.R.innerHTML = face(pg.r, false);
    book.dataset.pos = !s.spread ? 'acik' : pg.l < 0 ? 'kapak' : pg.r < 0 ? 'son' : 'acik';
    fit(s.L); fit(s.R);
  }
  function label(v) {
    const s = st, pg = pagesOf(v), tot = s.pages.length;
    const a = pg.l >= 0 ? pg.l + 1 : pg.r + 1, b = pg.r >= 0 ? pg.r + 1 : pg.l + 1;
    s.el.querySelector('.kb-n').textContent = (a === b ? a : a + '–' + b) + ' / ' + tot;
    s.el.querySelector('[data-kb="prev"]').disabled = v <= 0;
    s.el.querySelector('[data-kb="next"]').disabled = v >= lastView();
    if (s.onPage) try { s.onPage(pg.l >= 0 ? pg.l : pg.r); } catch (e) { }
  }
  function build() {
    const s = st;
    s.spread = spreadMode();
    s.book.classList.toggle('spread', s.spread);
    s.book.innerHTML = '<div class="kb-spine" aria-hidden="true"></div><div class="kb-slot kb-l"></div><div class="kb-slot kb-r"></div>';
    s.L = s.book.querySelector('.kb-l'); s.R = s.book.querySelector('.kb-r');
  }

  /** v'den to'ya tek bir yaprak çevirir (to bir sonraki ya da uzak bir görünüm olabilir). */
  function flip(to) {
    const s = st, from = s.view;
    if (to === from) return;
    s.view = to; label(to);
    if (window.SSDuyu) SSDuyu.ev('sayfa');
    if (calm() || !s.book.animate) { paint(to); return done(); }
    const fwd = to > from, a = pagesOf(from), b = pagesOf(to);
    const leaf = document.createElement('div');
    leaf.className = 'kb-turn ' + (s.spread ? (fwd ? 'kb-tr' : 'kb-tl') : 'kb-ts');
    leaf.setAttribute('aria-hidden', 'true');
    let k0, k1;
    if (s.spread) {
      // ileri: sağ yaprak kalkar (önü şimdiki sağ, arkası gelecek sol); geri: sol yaprak kalkar (önü şimdiki sol, arkası önceki sağ)
      leaf.innerHTML = fwd ? (face(a.r, false) || blank(false)) + (face(b.l, true, 'kb-bk') || blank(true).replace('kb-face', 'kb-face kb-bk'))
                           : (face(a.l, true) || blank(true)) + (face(b.r, false, 'kb-bk') || blank(false).replace('kb-face', 'kb-face kb-bk'));
      // alttakiler: yaprağın kalktığı tarafta hedefin sayfası hemen görünür; öbür taraf yaprak inince değişir
      if (fwd) s.R.innerHTML = face(b.r, false); else s.L.innerHTML = face(b.l, true);
      fit(fwd ? s.R : s.L);
      k0 = 'rotateY(0deg)'; k1 = fwd ? 'rotateY(-180deg)' : 'rotateY(180deg)';
    } else {
      // tek sayfa: ileri = şimdiki sayfa sola kalkar, altında yenisi; geri = önceki sayfa soldan gelip üstüne iner
      leaf.innerHTML = (fwd ? face(a.r, false) : face(b.r, false)) + blank(true).replace('kb-face', 'kb-face kb-bk');
      if (fwd) { s.R.innerHTML = face(b.r, false); fit(s.R); }
      k0 = fwd ? 'rotateY(0deg)' : 'rotateY(-180deg)'; k1 = fwd ? 'rotateY(-180deg)' : 'rotateY(0deg)';
    }
    s.book.appendChild(leaf); fit(leaf);
    s.busy = true;
    const anim = leaf.animate([{ transform: k0 }, { transform: k1 }], { duration: DUR, easing: EASE, fill: 'forwards' });
    const shade = document.createElement('i'); shade.className = 'kb-shade'; leaf.appendChild(shade);
    const end = () => { if (!st || st !== s) return; paint(s.view); leaf.remove(); done(); };
    anim.onfinish = end; anim.oncancel = end;
  }
  function done() {
    const s = st; if (!s) return;
    s.busy = false;
    if (s.queue != null) { const q = s.queue; s.queue = null; if (q !== s.view) flip(q); }
  }
  /** Görünümü değiştir: çevirme sürüyorsa hedef sıraya alınır (art arda dokunuşlar birikir, atlanmaz). */
  function go(v) {
    const s = st; if (!s) return;
    v = Math.max(0, Math.min(lastView(), v));
    const base = s.busy ? (s.queue != null ? s.queue : s.view) : s.view;
    if (v === base) { if (!s.busy) nudge(); return; }
    if (s.busy) { s.queue = v; return; }
    flip(v);
  }
  const step = d => { if (!st) return; const base = st.busy && st.queue != null ? st.queue : st.view; go(base + d); };
  const goPage = page => { if (st) go(viewOf(page)); };
  function nudge() { const b = st.book; b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge'); }

  function close() {
    if (!st) return;
    const s = st; st = null;
    document.removeEventListener('keydown', s.onKey, true);
    removeEventListener('resize', s.onResize);
    s.el.classList.remove('on'); s.el.classList.add('out');
    setTimeout(() => s.el.remove(), 420);
  }

  function open(o) {
    close();
    const pages = (o && o.pages || []).filter(Boolean); if (!pages.length) return;
    const el = document.createElement('div');
    el.className = 'kb'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', o.title || 'Kitapçık');
    el.setAttribute('data-awake', '');
    el.innerHTML = '<div class="kb-bg" aria-hidden="true"></div>' +
      '<div class="kb-bar"><b>' + (o.title || '') + '</b><span class="kb-n"></span>' +
      '<button class="kb-b" type="button" data-kb="toc" title="İçindekiler">İçindekiler</button><button class="kb-x" type="button" data-kb="x" aria-label="Kapat">✕</button></div>' +
      '<div class="kb-stage"><div class="kb-book"></div></div>' +
      '<div class="kb-nav"><button class="kb-arrow" type="button" data-kb="prev" aria-label="Önceki sayfa">‹</button>' +
      '<span class="kb-hint">Sayfayı çevirmek için kenarına dokunun ya da kaydırın</span>' +
      '<button class="kb-arrow" type="button" data-kb="next" aria-label="Sonraki sayfa">›</button></div>';
    document.body.appendChild(el);
    st = { el, pages, book: el.querySelector('.kb-book'), view: 0, busy: false, queue: null, onAct: o.onAct, onPage: o.onPage, toc: o.toc || 2 };
    build();
    st.view = Math.max(0, Math.min(lastView(), viewOf(o.start || 0)));
    paint(st.view); label(st.view);
    // dokunma / kaydırma
    let sx = 0, sy = 0, down = false;
    const stage = el.querySelector('.kb-stage');
    stage.addEventListener('pointerdown', e => { if (e.target.closest('button,a,[data-kb-go],[data-kb-act],.kp-scroll')) return; down = true; sx = e.clientX; sy = e.clientY; });
    stage.addEventListener('pointerup', e => {
      if (!down) return; down = false;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { step(dx < 0 ? 1 : -1); return; }
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
        const r = st.book.getBoundingClientRect(), mid = r.left + r.width / 2;
        step(e.clientX >= mid ? 1 : -1);
      }
    });
    stage.addEventListener('pointercancel', () => { down = false; });
    el.addEventListener('click', e => {
      const g = e.target.closest('[data-kb-go]'); if (g) { e.preventDefault(); goPage(+g.dataset.kbGo); return; }
      const a = e.target.closest('[data-kb-act]'); if (a) { e.preventDefault(); const act = a.dataset.kbAct, cb = st && st.onAct; close(); if (cb) setTimeout(() => cb(act), 380); return; }
      const b = e.target.closest('[data-kb]'); if (!b) return;
      const k = b.dataset.kb;
      if (k === 'x') close(); else if (k === 'prev') step(-1); else if (k === 'next') step(1); else if (k === 'toc') goPage(st.toc);
    });
    st.onKey = e => {
      if (!st) return;
      const k = e.key;
      if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      else if (k === 'ArrowRight' || k === 'PageDown') { e.preventDefault(); step(1); }
      else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); step(-1); }
      else if (k === 'Home') { e.preventDefault(); go(0); }
      else if (k === 'End') { e.preventDefault(); go(lastView()); }
    };
    document.addEventListener('keydown', st.onKey, true);
    // ekran yönü / boyut değişince çift ↔ tek sayfa
    let rt = 0;
    st.onResize = () => { clearTimeout(rt); rt = setTimeout(() => {
      if (!st) return;
      const pg = pagesOf(st.view), page = pg.l >= 0 ? pg.l : pg.r;
      if (spreadMode() !== st.spread) { st.book.querySelectorAll('.kb-turn').forEach(x => x.remove()); st.busy = false; st.queue = null; build(); st.view = Math.min(lastView(), viewOf(page)); paint(st.view); label(st.view); }
      else fit();
    }, 150); };
    addEventListener('resize', st.onResize);
    requestAnimationFrame(() => el.classList.add('on'));
    setTimeout(() => { const b = el.querySelector('[data-kb="next"]'); if (b && !b.disabled) b.focus({ preventScroll: true }); }, 50);
  }
  window.SSKitap = { open, close, isOpen: () => !!st, go: goPage };
})();

