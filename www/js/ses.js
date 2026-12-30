/* StokShizu — duyu dili: mekanik saat sesleri ve telefonda dokunsal titreşim.
 * Sesler kayıttan değil, tarayıcının ses motorunda (Web Audio) o an üretilir; dosya yükü yoktur.
 *  - pano    : panodaki rakam dönerken minik çark tıkırtısı (rakam sayısınca, en çok 8)
 *  - kurma   : basılı tutarken taç kurulur gibi cırcır sesi; bırakınca durur
 *  - onay    : kurma tamamlanınca "tok" sesi
 *  - satis   : tik-tak            · titreşim: tek kısa
 *  - odeme   : iki tonlu çan      · titreşim: iki vuruş
 *  - uyari   : alçak iki ton      · titreşim: tek uzun
 *  - hedef   : üç notalı çan      · titreşim: kalp atışı
 *  - sayfa   : kitapçıkta sayfa çevrilirken kâğıt hışırtısı
 * Ayarlar (bu cihazda): ses varsayılan kapalı, titreşim açık. Sade modda ses çalmaz.
 * Olaylar: document üzerinde 'hm:duyu' (detail: {t, n}) ya da SSDuyu.ev(t, n). */
(function () {
  'use strict';
  if (typeof document === 'undefined') return;
  const KEY = 'hmstock-duyu', html = document.documentElement;
  let cfg = { ses: false, tit: true };
  try { cfg = Object.assign(cfg, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { } };

  /* ---------- Ses motoru ---------- */
  let ac = null, master = null, noiseBuf = null;
  function ctx() {
    if (ac) return ac;
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return null;
    try {
      ac = new A(); master = ac.createGain(); master.gain.value = .55; master.connect(ac.destination);
      // kısa beyaz gürültü: tıkırtıların "metal" dokusu
      noiseBuf = ac.createBuffer(1, Math.round(ac.sampleRate * .05), ac.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    } catch (e) { ac = null; }
    return ac;
  }
  const canPlay = () => cfg.ses && !html.classList.contains('calm') && !document.hidden && ctx() && ac.state !== 'closed';
  // tarayıcılar sesi ancak bir dokunuştan sonra açar
  ['pointerdown', 'keydown'].forEach(t => addEventListener(t, () => { if (cfg.ses && ctx() && ac.state === 'suspended') ac.resume().catch(() => { }); }, { passive: true, capture: true }));

  /** Metalik tık: bant geçiren süzgeçten gürültü + çok kısa yüksek ton. */
  function click(at, freq, vol, len) {
    const t = at || ac.currentTime, n = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
    n.buffer = noiseBuf; bp.type = 'bandpass'; bp.frequency.value = freq || 3800; bp.Q.value = 6;
    g.gain.setValueAtTime(vol || .5, t); g.gain.exponentialRampToValueAtTime(.0001, t + (len || .03));
    n.connect(bp); bp.connect(g); g.connect(master); n.start(t); n.stop(t + .06);
    const o = ac.createOscillator(), og = ac.createGain();
    o.type = 'triangle'; o.frequency.value = (freq || 3800) * .6;
    og.gain.setValueAtTime((vol || .5) * .25, t); og.gain.exponentialRampToValueAtTime(.0001, t + .018);
    o.connect(og); og.connect(master); o.start(t); o.stop(t + .03);
  }
  /** Çan: temel ton + uyumsuz kısmi tonlar, uzun sönüm. */
  function bell(at, f, vol, dur) {
    const t = at || ac.currentTime;
    [[1, 1], [2.76, .35], [5.4, .14], [8.93, .06]].forEach(([m, a]) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = f * m;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime((vol || .3) * a, t + .006);
      g.gain.exponentialRampToValueAtTime(.0001, t + (dur || 1.4) / Math.sqrt(m));
      o.connect(g); g.connect(master); o.start(t); o.stop(t + (dur || 1.4) + .05);
    });
  }
  function tone(at, f, vol, dur, type) {
    const t = at || ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + .05);
  }

  let ratchet = 0, lastPano = 0;
  const SOUNDS = {
    pano(n) {
      const now = performance.now(); if (now - lastPano < 250) return; lastPano = now;
      const t = ac.currentTime, k = Math.max(2, Math.min(8, n || 4));
      for (let i = 0; i < k; i++) click(t + i * .055, 4200 + (i % 2) * 500, .16, .02);
    },
    kurma() {
      clearInterval(ratchet); let i = 0;
      const step = () => { if (!ac) return; click(0, 2600 + (i % 3) * 300, .22 + Math.min(.2, i * .015), .025); i++; };
      step(); ratchet = setInterval(step, 70);
      setTimeout(() => clearInterval(ratchet), 1100);
    },
    birak() { clearInterval(ratchet); },
    onay() { clearInterval(ratchet); const t = ac.currentTime; click(t, 1500, .7, .06); tone(t, 180, .35, .12, 'sine'); },
    satis() { const t = ac.currentTime; click(t, 4300, .55, .035); click(t + .24, 3300, .5, .035); },
    odeme() { const t = ac.currentTime; bell(t, 1318.5, .26, 1.6); bell(t + .16, 1760, .2, 1.8); },
    uyari() { const t = ac.currentTime; tone(t, 330, .18, .16, 'triangle'); tone(t + .17, 247, .18, .26, 'triangle'); },
    sayfa() {   // kâğıt hışırtısı: yükselip alçalan süzgeçten geçen kısa gürültü
      const t = ac.currentTime, n = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
      const len = .32, buf = ac.createBuffer(1, Math.round(ac.sampleRate * len), ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) { const k = i / d.length; d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * k) * (1 - k * .5); }
      n.buffer = buf; bp.type = 'bandpass'; bp.Q.value = .9; bp.frequency.setValueAtTime(900, t); bp.frequency.exponentialRampToValueAtTime(3200, t + len * .7);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.28, t + .05); g.gain.exponentialRampToValueAtTime(.0001, t + len);
      n.connect(bp); bp.connect(g); g.connect(master); n.start(t); n.stop(t + len + .02);
    },
    hedef() { const t = ac.currentTime; bell(t, 1046.5, .22, 1.4); bell(t + .14, 1318.5, .22, 1.5); bell(t + .28, 1568, .24, 2.2); }
  };
  const VIB = {
    satis: [12], sayfa: [6], odeme: [10, 60, 10], uyari: [40], hedef: [15, 80, 15, 200, 15, 80, 15], onay: [10, 40, 18], kurma: [4]
  };

  function ev(t, n) {
    // titreşim yalnızca kullanıcı sayfaya dokunduktan sonra (tarayıcı kuralı; öncesinde uyarı yazar)
    const act = !navigator.userActivation || navigator.userActivation.hasBeenActive;
    if (cfg.tit && VIB[t] && navigator.vibrate && act) try { navigator.vibrate(VIB[t]); } catch (e) { }
    if (t === 'birak') { clearInterval(ratchet); return; }
    if (!SOUNDS[t] || !canPlay()) return;
    try { if (ac.state === 'suspended') ac.resume(); SOUNDS[t](n); } catch (e) { }
  }
  document.addEventListener('hm:duyu', e => { const d = e.detail || {}; ev(d.t, d.n); });

  window.SSDuyu = {
    ev,
    get: () => Object.assign({}, cfg),
    set(k, v) { cfg[k] = !!v; save(); if (k === 'ses' && v && ctx() && ac.state === 'suspended') ac.resume().catch(() => { }); },
    /** Ayarlardaki "Dinle" düğmesi: tüm sesleri sırayla çalar. */
    demo() {
      if (!ctx()) return false;
      ac.resume().catch(() => { });
      const seq = [['satis', 0], ['odeme', 700], ['uyari', 2200], ['onay', 2900], ['hedef', 3500]];
      seq.forEach(([t, d]) => setTimeout(() => { try { SOUNDS[t](); } catch (e) { } }, d));
      return true;
    }
  };
})();

