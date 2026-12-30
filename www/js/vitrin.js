/* StokShizu — ana ekran vitrini (yalnızca görünüm ve oynatma; veriyi değiştirmez).
 * Panelin tepesinde: solda vitrin videosu (sessiz, otomatik, döngüde), sağda saat komplikasyonları:
 * logo biçiminde canlı saat, gün doğumu/batımı, yıldız zamanı ve bugünün cirosu.
 * Video kaynağı sırası: bu cihazda seçilen video (IndexedDB) → sunucudaki vitrin.mp4 (/vitrin/video)
 * → yoksa video yerine canlı bir gök kadranı (planetaryum) döner.
 * Ekran her yenilendiğinde video baştan başlamasın diye tek bir <video> öğesi saklanır ve yerine taşınır.
 * Vitrin modu: tam ekran video + saat; Ayarlar'dan "boşta kalınca aç" seçilebilir (mağaza camındaki ekran için).
 * Bağımlılık: SSAstro (astro.js). */
(function (root) {
  'use strict';
  const A = root.SSAstro;
  const DB = 'hmstock-medya', ST = 'dosya', KEY = 'vitrin';
  let video = null, src = null, srcKind = 'yok', srcName = '', probing = null, tick = 0, idleT = 0, full = null, sound = false;
  const pad = n => String(n).padStart(2, '0');
  const reduce = () => root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- bu cihazda seçilen video: IndexedDB ---------- */
  function idb() {
    return new Promise((ok, no) => {
      if (!root.indexedDB) return no(new Error('IndexedDB yok'));
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(ST);
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    });
  }
  async function dbGet() { try { const d = await idb(); return await new Promise(ok => { const q = d.transaction(ST).objectStore(ST).get(KEY); q.onsuccess = () => ok(q.result || null); q.onerror = () => ok(null); }); } catch (e) { return null; } }
  async function dbPut(v) { const d = await idb(); return new Promise((ok, no) => { const t = d.transaction(ST, 'readwrite'); v ? t.objectStore(ST).put(v, KEY) : t.objectStore(ST).delete(KEY); t.oncomplete = () => ok(); t.onerror = () => no(t.error); }); }

  /** Video kaynağını bulur (bir kez; değişince yeniden). */
  function probe(force) {
    if (probing && !force) return probing;
    probing = (async () => {
      if (src && src.startsWith('blob:')) URL.revokeObjectURL(src);
      src = null; srcKind = 'yok'; srcName = '';
      const rec = await dbGet();
      if (rec && rec.blob) { src = URL.createObjectURL(rec.blob); srcKind = 'cihaz'; srcName = rec.name || 'video'; return src; }
      if (/^https?:$/.test(location.protocol)) {
        try { const r = await fetch('vitrin/video', { method: 'HEAD', cache: 'no-store' }); if (r.ok) { src = 'vitrin/video'; srcKind = 'sunucu'; srcName = 'vitrin.mp4'; return src; } } catch (e) { }
      }
      return null;
    })();
    return probing;
  }
  function getVideo() {
    if (video) return video;
    video = document.createElement('video');
    video.className = 'vt-video'; video.muted = true; video.loop = true; video.autoplay = true; video.playsInline = true;
    video.setAttribute('playsinline', ''); video.setAttribute('muted', ''); video.preload = 'auto';
    video.addEventListener('playing', () => document.querySelectorAll('.vitrin').forEach(v => v.classList.add('vt-on')));
    video.addEventListener('loadedmetadata', () => { if (video.videoWidth && video.videoHeight) applyRatio(video.videoWidth / video.videoHeight); });
    video.addEventListener('error', () => document.querySelectorAll('.vitrin').forEach(v => v.classList.remove('vt-on')));
    return video;
  }

  /* ---------- gök hesapları ---------- */
  const LAT = 41.0082, LON = 28.9784;   // gün doğumu/batımı ve yıldız zamanı: İstanbul (sky.js ile aynı yer)
  const hm = ts => ts ? pad(new Date(ts).getHours()) + ':' + pad(new Date(ts).getMinutes()) : '—';
  const STATE = { gunduz: 'Gündüz', sivil: 'Alacakaranlık', denizci: 'Alacakaranlık', astronomik: 'Gece başlıyor', gece: 'Gece' };
  function skyFacts(now) {
    const st = A.sunTimes(now, LAT, LON), sk = A.sky(now, LAT, LON);
    const L = A.lst(now, LON) / 15, lh = Math.floor(L), lm = Math.floor((L - lh) * 60);
    return { st, sk, lst: pad(lh) + 'ʰ' + pad(lm) + 'ᵐ' };
  }

  /* ---------- işaretleme ---------- */
  /** Videosuz vitrin: dönen gök kadranı (gezegen yörüngeleri ve burç halkası). */
  function orrery() {
    let ticks = '';
    for (let i = 0; i < 72; i++) { const a = i * 5 * Math.PI / 180, r1 = i % 6 ? 186 : 180; ticks += '<line x1="' + (200 + r1 * Math.sin(a)).toFixed(1) + '" y1="' + (200 - r1 * Math.cos(a)).toFixed(1) + '" x2="' + (200 + 192 * Math.sin(a)).toFixed(1) + '" y2="' + (200 - 192 * Math.cos(a)).toFixed(1) + '"/>'; }
    const zod = ['KOÇ', 'BOĞA', 'İKİZLER', 'YENGEÇ', 'ASLAN', 'BAŞAK', 'TERAZİ', 'AKREP', 'YAY', 'OĞLAK', 'KOVA', 'BALIK'];
    let zt = ''; zod.forEach((z, i) => { const a = (i * 30 + 15) * Math.PI / 180; zt += '<text x="' + (200 + 168 * Math.sin(a)).toFixed(1) + '" y="' + (200 - 168 * Math.cos(a) + 3).toFixed(1) + '" transform="rotate(' + (i * 30 + 15) + ' ' + (200 + 168 * Math.sin(a)).toFixed(1) + ' ' + (200 - 168 * Math.cos(a) + 3).toFixed(1) + ')">' + z + '</text>'; });
    // Yıldızlar üç gruba ayrılır (her grup aynı anda pırıldar, eskisiyle birebir); her grup ve her dönen halka
    // ayrı SVG katmanındadır: katmanın kendisi döner / solar, ekran kartı yapar, her karede yeniden çizim olmaz.
    const st = ['', '', '']; for (let i = 0; i < 90; i++) { const a = i * 2.39996, r = 20 + (i * 37 % 130); st[(i + 1) % 3] += '<circle cx="' + (200 + r * Math.cos(a)).toFixed(1) + '" cy="' + (200 + r * Math.sin(a)).toFixed(1) + '" r="' + (0.5 + (i % 7) * 0.18).toFixed(2) + '"/>'; }
    const L = (cls, inner) => '<i class="o-ly ' + cls + '"><svg viewBox="0 0 400 400">' + inner + '</svg></i>';
    return '<span class="vt-orr" aria-hidden="true">' +
      L('o-ring', ticks + '<circle cx="200" cy="200" r="192"/><circle cx="200" cy="200" r="156"/>') +
      L('o-zod', zt) + L('o-stars s0', st[0]) + L('o-stars s1', st[1]) + L('o-stars s2', st[2]) +
      L('o-orbit o1', '<circle cx="200" cy="200" r="62"/><circle class="pl" cx="200" cy="138" r="4"/>') +
      L('o-orbit o2', '<circle cx="200" cy="200" r="96"/><circle class="pl w" cx="296" cy="200" r="5.5"/>') +
      L('o-orbit o3', '<circle cx="200" cy="200" r="130"/><circle class="pl" cx="200" cy="330" r="3.4"/><circle class="pl w" cx="200" cy="330" r="7" fill="none"/>') +
      L('o-core', '<circle class="o-sun" cx="200" cy="200" r="16"/>') + L('o-sun2', '<circle cx="200" cy="200" r="28"/>') + '</span>';
  }
  /** Kutunun en-boy oranı: videonun kendi oranı (son bilinen hatırlanır; video yokken 16:9). */
  function ratio() { try { const r = +localStorage.getItem('hmstock-vitrin-oran'); return r > 0.3 && r < 4 ? r : 16 / 9; } catch (e) { return 16 / 9; } }
  function applyRatio(r) {
    if (!(r > 0.3 && r < 4)) return;
    try { localStorage.setItem('hmstock-vitrin-oran', String(r)); } catch (e) { }
    document.querySelectorAll('.vitrin .vt-stage').forEach(el => el.style.setProperty('--r', r.toFixed(4)));
  }
  /** Panelin tepesindeki vitrin: video kendi boyutunda (kırpılmaz), saat üstünde; altta komplikasyon şeridi.
   *  biz = {today, chg (HTML), health (HTML)} — app.js verir. */
  function html(biz) {
    const now = Date.now(), f = skyFacts(now), d = new Date(now);
    const date = d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }), wd = d.toLocaleDateString('tr-TR', { weekday: 'long' });
    return '<section class="vitrin card" aria-label="Vitrin">' +
      '<div class="vt-stage" style="--r:' + ratio().toFixed(4) + '"><div class="vt-slot"></div>' + orrery() + '<div class="vt-veil"></div>' +
      '<div class="vt-tag"><i></i>VİTRİN</div>' +
      '<div class="vt-ctrl">' +
      '<button class="vt-btn" data-vt="ses" aria-label="Sesi aç" title="Sesi aç / kapat"><svg viewBox="0 0 24 24"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"/><path class="vt-on1" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/><path class="vt-off1" d="m16 9.5 5 5m0-5-5 5"/></svg></button>' +
      '<button class="vt-btn" data-vt="tam" aria-label="Vitrin modu (tam ekran)" title="Vitrin modu: tam ekran"><svg viewBox="0 0 24 24"><path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"/></svg></button>' +
      '</div>' +
      '<div class="vt-time"><div class="vt-clock" aria-label="Saat"><span class="vt-h">' + pad(d.getHours()) + '</span><span class="vt-colon"><i></i><i></i></span><span class="vt-m">' + pad(d.getMinutes()) + '</span><span class="vt-s">' + pad(d.getSeconds()) + '</span></div>' +
      '<svg class="vt-sec" viewBox="0 0 200 6" preserveAspectRatio="none" aria-hidden="true"><rect x="0" y="2" width="200" height="2" rx="1" class="t"/><rect x="0" y="2" width="' + (d.getSeconds() / 59 * 200).toFixed(1) + '" height="2" rx="1" class="p"/></svg>' +
      '<div class="vt-date">' + esc(date) + ' · <span>' + esc(wd) + '</span></div></div>' +
      '</div>' +
      '<div class="vt-band">' +
      '<div class="vt-cell vt-sun"><div><small>Güneş doğar</small><b class="vt-sr">' + hm(f.st.rise) + '</b></div><div><small>Güneş batar</small><b class="vt-ss">' + hm(f.st.set) + '</b></div></div>' +
      '<div class="vt-cell vt-skyc"><div><small>Yıldız zamanı</small><b class="vt-lst">' + f.lst + '</b><em><span class="vt-st">' + STATE[f.sk.state] + '</span></em></div></div>' +
      (biz ? '<div class="vt-cell vt-biz"><div><small>Bugünkü ciro · KDV dahil</small><div class="vt-ciro num">' + biz.today + '</div><div class="vt-chg">' + biz.chg + '</div></div></div>' : '') +
      '</div>' + (biz && biz.health ? '<div class="vt-health">' + biz.health + '</div>' : '') + '</section>';
  }

  /** Render sonrası: videoyu yerine taşı, saati ve Ay diskini canlandır. */
  async function mount() {
    const el = document.querySelector('#main .vitrin'); if (!el) return;
    const s = await probe();
    if (!document.body.contains(el)) return;
    el.classList.toggle('vt-has', !!s);
    const slot = el.querySelector('.vt-slot');
    if (s && slot) {
      const v = getVideo();
      if (v.getAttribute('src') !== s) v.src = s;
      v.muted = !sound; slot.appendChild(v);
      if (v.videoWidth && v.videoHeight) applyRatio(v.videoWidth / v.videoHeight);
      const p = v.play(); if (p && p.catch) p.catch(() => { v.muted = true; sound = false; v.play().catch(() => { }); syncBtns(); });
    }
    syncBtns(); startTick();
  }
  function syncBtns() {
    document.querySelectorAll('[data-vt="ses"]').forEach(b => { b.classList.toggle('on', sound); b.setAttribute('aria-label', sound ? 'Sesi kapat' : 'Sesi aç'); b.setAttribute('aria-pressed', String(sound)); });
  }
  function startTick() {
    if (tick) return;
    tick = setInterval(() => {
      const els = document.querySelectorAll('.vitrin, .vt-full');
      if (!els.length) { clearInterval(tick); tick = 0; return; }
      const d = new Date(), sec = d.getSeconds();
      els.forEach(el => {
        const q = k => el.querySelector(k);
        if (q('.vt-h')) q('.vt-h').textContent = pad(d.getHours());
        if (q('.vt-m')) q('.vt-m').textContent = pad(d.getMinutes());
        if (q('.vt-s')) q('.vt-s').textContent = pad(sec);
        const p = q('.vt-sec .p'); if (p) p.setAttribute('width', (sec / 59 * 200).toFixed(1));
        if (sec === 0) {   // dakikada bir: gök bilgileri
          const f = skyFacts(d.getTime());
          if (q('.vt-lst')) q('.vt-lst').textContent = f.lst;
          if (q('.vt-st')) q('.vt-st').textContent = STATE[f.sk.state];
          if (q('.vt-sr')) q('.vt-sr').textContent = hm(f.st.rise);
          if (q('.vt-ss')) q('.vt-ss').textContent = hm(f.st.set);
        }
      });
    }, 1000);
  }

  /* ---------- vitrin slayt gösterisi: stoktaki ürünlerin fotoğrafları ilan kartı düzeninde ----------
   * Uygulama setSlides(fn) ile listeyi verir: fn() → [{ph, brand, model, line, badges:[], price}].
   * Her fotoğraf yavaşça yakınlaşır (Ken Burns), alt bantta marka/model, rozetler ve (isteğe bağlı) fiyat.
   * Video varsa her 4 saatte bir slaytlar çekilip video görünür. Ayar: hmstock-vitrin-slayt {on, price, sec}. */
  const SL_KEY = 'hmstock-vitrin-slayt';
  let slidesFn = null, show = null;
  function slCfg() { let c = { on: true, price: false, sec: 8 }; try { c = Object.assign(c, JSON.parse(localStorage.getItem(SL_KEY) || '{}')); } catch (e) { } c.sec = Math.max(4, Math.min(30, +c.sec || 8)); return c; }
  function setSl(k, v) { const c = slCfg(); c[k] = v; try { localStorage.setItem(SL_KEY, JSON.stringify(c)); } catch (e) { } }
  async function slideUrl(id) { try { return window.SSPhoto ? await SSPhoto.url(id) : null; } catch (e) { return null; } }
  function startShow(host) {
    stopShow();
    const c = slCfg(); if (!c.on || !slidesFn) return;
    let list = []; try { list = (slidesFn() || []).filter(x => x && x.ph); } catch (e) { list = []; }
    if (!list.length) return;
    // karışık sıra, her açılışta farklı
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    const layer = document.createElement('div'); layer.className = 'vtf-show'; host.insertBefore(layer, host.querySelector('.vt-veil'));
    host.classList.add('vt-slides');
    show = { layer, list, i: 0, n: 0, t: 0, host };
    const step = async () => {
      if (!show || show.layer !== layer) return;
      // video varsa her 4 slayttan sonra bir tur video
      if (src && show.n > 0 && show.n % 4 === 0 && !show.vid) { show.vid = true; layer.classList.add('rest'); host.classList.remove('vt-slides'); show.t = setTimeout(step, c.sec * 2000); return; }
      show.vid = false; layer.classList.remove('rest'); host.classList.add('vt-slides');
      const x = show.list[show.i % show.list.length]; show.i++; show.n++;
      const u = await slideUrl(x.ph);
      if (!show || show.layer !== layer) return;
      if (!u) { show.t = setTimeout(step, 50); return; }
      const el = document.createElement('figure'); el.className = 'vtf-sl';
      const ox = Math.round(20 + Math.random() * 60), oy = Math.round(25 + Math.random() * 50);
      el.innerHTML = '<div class="vtf-ph" style="background-image:url(\'' + u + '\');transform-origin:' + ox + '% ' + oy + '%;animation-duration:' + (c.sec + 2) + 's"></div>' +
        '<div class="vtf-ph vtf-blur" style="background-image:url(\'' + u + '\')"></div>' +
        '<figcaption>' + (x.badges && x.badges.length ? '<div class="vtf-bd">' + x.badges.map(b => '<span>' + esc(b) + '</span>').join('') + '</div>' : '') +
        (x.brand ? '<small>' + esc(String(x.brand).toUpperCase()) + '</small>' : '') + '<b>' + esc(x.model || '') + '</b>' + (x.line ? '<em>' + esc(x.line) + '</em>' : '') +
        (c.price && x.price ? '<div class="vtf-pr">' + esc(x.price) + '</div>' : '') + '</figcaption>';
      layer.appendChild(el);
      requestAnimationFrame(() => el.classList.add('on'));
      const olds = layer.querySelectorAll('.vtf-sl.on'); olds.forEach(o => { if (o !== el) { o.classList.add('off'); setTimeout(() => o.remove(), 1600); } });
      show.t = setTimeout(step, c.sec * 1000);
    };
    step();
  }
  function stopShow() { if (!show) return; clearTimeout(show.t); show.host.classList.remove('vt-slides'); show.layer.remove(); show = null; }

  /* ---------- vitrin modu (tam ekran) ---------- */
  function openFull() {
    if (full) return;
    const d = new Date();
    full = document.createElement('div'); full.className = 'vt-full'; full.setAttribute('role', 'dialog'); full.setAttribute('aria-label', 'Vitrin modu');
    full.setAttribute('data-awake', '');
    full.innerHTML = '<div class="vt-slot"></div>' + orrery() + '<div class="vt-veil"></div>' +
      '<div class="vtf-brand"><i class="shizu-ikon"></i><span>StokShizu</span></div>' +
      '<div class="vtf-time"><div class="vt-clock"><span class="vt-h">' + pad(d.getHours()) + '</span><span class="vt-colon"><i></i><i></i></span><span class="vt-m">' + pad(d.getMinutes()) + '</span><span class="vt-s">' + pad(d.getSeconds()) + '</span></div>' +
      '<div class="vt-date">' + esc(d.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })) + '</div>' +
      '</div>' +
      '<div class="vtf-hint">Çıkmak için dokunun ya da bir tuşa basın</div>';
    document.body.appendChild(full);
    full.classList.toggle('vt-has', !!src);
    if (src) { const v = getVideo(); full.querySelector('.vt-slot').appendChild(v); v.play().catch(() => { }); }
    requestAnimationFrame(() => full && full.classList.add('in'));
    startShow(full);
    if (full.requestFullscreen) full.requestFullscreen().catch(() => { });
    const close = e => { if (e && e.type === 'keydown' && e.key === 'Tab') return; closeFull(); };
    full.addEventListener('click', close); full._k = close; document.addEventListener('keydown', close, true);
    startTick();
  }
  function closeFull() {
    if (!full) return;
    const f = full; full = null;
    stopShow();
    document.removeEventListener('keydown', f._k, true);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => { });
    f.classList.remove('in'); setTimeout(() => { f.remove(); mount(); }, 450);
    armIdle();
  }
  /* boşta kalınca vitrin modu (Ayarlar: hmstock-vitrin-bosta dakika; 0 = kapalı) */
  function idleMin() { try { return +localStorage.getItem('hmstock-vitrin-bosta') || 0; } catch (e) { return 0; } }
  function armIdle() {
    clearTimeout(idleT); const m = idleMin(); if (!m) return;
    idleT = setTimeout(() => { if (!full && !document.querySelector('.login') && !document.querySelector('#sheetHost .sheet')) openFull(); }, m * 60000);
  }
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(ev => addEventListener(ev, () => { if (!full) armIdle(); }, { passive: true, capture: true }));

  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-vt]'); if (!b) return;
    e.stopPropagation();
    if (b.dataset.vt === 'ses') { sound = !sound; const v = getVideo(); v.muted = !sound; if (sound) v.play().catch(() => { }); syncBtns(); }
    if (b.dataset.vt === 'tam') openFull();
  }, true);
  document.addEventListener('visibilitychange', () => { if (video && !document.hidden && document.body.contains(video)) video.play().catch(() => { }); });

  /* ---------- Ayarlar ---------- */
  async function info() { await probe(); return { kind: srcKind, name: srcName }; }
  async function choose(file) {
    if (!file) return;
    if (!/^video\//.test(file.type) && !/\.(mp4|webm|m4v|mov)$/i.test(file.name)) throw new Error('Bu bir video dosyası değil.');
    if (file.size > 400 * 1024 * 1024) throw new Error('Video 400 MB\'tan büyük olamaz.');
    await dbPut({ blob: file, name: file.name, size: file.size, ts: Date.now() });
    await probe(true);
  }
  async function clear() { await dbPut(null); await probe(true); }
  function setIdle(min) { try { localStorage.setItem('hmstock-vitrin-bosta', String(min || 0)); } catch (e) { } armIdle(); }
  armIdle();

  root.SSVitrin = { html, mount, open: openFull, close: closeFull, info, choose, clear, setIdle, idleMin, reprobe: () => probe(true), setSlides: fn => { slidesFn = fn; }, slides: slCfg, setSlide: setSl };
})(typeof self !== 'undefined' ? self : this);

