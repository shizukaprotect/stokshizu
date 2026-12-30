/* StokShizu — sayfa geçişinin ağırlığı ölçülerek seçilir (SSGecis).
 * Tam geçişte eski sayfanın kopyası bulanıklaşarak çekilir; yavaş telefonda bu, her sekmede yarım saniyeyi bulabilir.
 * Cihaz adına ya da modeline bakılmaz: geçiş sırasında çizilen kareler sayılır. Son üç geçişten ikisi takılırsa hafif geçişe
 * dönülür: aynı yön, aynı süre, aynı ışık şeridi; yalnız kopya ve bulanıklık yoktur. Sonuç bu cihazda 7 gün saklanır, sonra yeniden ölçülür. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.SSGecis = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const KEY = 'hmstock-gecis', SPAN = 550, WEEK = 7 * 864e5, MIN = 14;   // 550 ms'de 14 kareden az: saniyede ~25'in altı
  let last = [], lite = false;
  try { const t = +root.localStorage.getItem(KEY); lite = t > 0 && Date.now() - t < WEEK && t <= Date.now(); } catch (e) { }
  /** Bir ölçümü işler; hafife geçildiyse true. */
  function note(frames) {
    last = last.concat(frames < MIN).slice(-3);
    if (!lite && last.filter(Boolean).length >= 2) { lite = true; try { root.localStorage.setItem(KEY, String(Date.now())); } catch (e) { } }
    return lite;
  }
  /** Geçiş başlarken çağrılır: kareleri sayar. Arka plana geçilirse ölçüm sayılmaz. */
  function measure() {
    if (lite || !root.requestAnimationFrame) return;
    const t0 = performance.now(); let n = 0, hid = document.hidden;
    const f = () => { n++; hid = hid || document.hidden; if (performance.now() - t0 < SPAN) requestAnimationFrame(f); else if (!hid) note(n); };
    requestAnimationFrame(f);
  }
  /** Hafif geçiş: css/sihir.css'teki pgIn ve pgSweep ile aynı yön, süre ve eğri. Sınıf değiştirmediği için
   *  sayfanın biçemi baştan hesaplanmaz (yavaş telefonda asıl yük buydu); yalnız kayma ve saydamlık oynar. */
  function play(main, dir, band) {
    const k = dir === 'l' ? -1 : 1;
    main.animate([{ opacity: 0, transform: 'translateX(' + 7 * k + '%) scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 550, easing: 'cubic-bezier(.2,.9,.25,1)' });
    const a = 'translateX(-25vw)', b = 'translateX(105vw)';
    band.animate([{ opacity: 0, transform: k > 0 ? a : b }, { opacity: 1, offset: .2 }, { opacity: 0, transform: k > 0 ? b : a }], { duration: 600, easing: 'cubic-bezier(.3,.6,.3,1)' });
  }
  return { lite: () => lite, measure, note, play };
});
