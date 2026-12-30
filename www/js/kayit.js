/* StokShizu — "kaydedildi" sözü yazım bitince söylenir (SSKayit).
 * Ekran hemen yenilenir; yalnız söz bekler: yazım 200 ms'de bitmezse "Kaydediliyor…", bitince asıl metin,
 * bitmezse ne olduğu yazılır. Yazım, IndexedDB işlemi tamamlanınca (ya da merkez onaylayınca) bitmiş sayılır.
 * app.js bağları: init(durum) · done(n, sonuç) her S.save sonunda · hold(metin, göster) toast içinde. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.SSKayit = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const WAIT = 200, LONG = 10000;
  let state = () => ({ dirty: false, chg: 0 }), show = () => { }, wait = [], t1 = 0, t2 = 0;
  const L = 'A-Za-zÇĞİÖŞÜçğıöşü';
  const DONE = new RegExp('[' + L + '][dt][ıiuü](?![' + L + '])|geçerli|atlandı|aktif', 'i'), NOT = /m[ae]d[ıi]|m[ıiuü]yor|değiş?mez/i;
  /** Metin bir işin bittiğini mi söylüyor? ("Stokta değil", "kaydedilemedi" gibi metinler beklemez.) */
  const claims = m => DONE.test(m) && !NOT.test(m);
  function clear() { clearTimeout(t1); clearTimeout(t2); }
  /** Yazım bekleyen değişiklik varsa ok yazım bitince, yoksa hemen çalışır. fail: yazılamadıysa. */
  function after(ok, fail) {
    Promise.resolve().then(() => {              // toast, changed()'den önce de çağrılabiliyor
      const s = state(); if (!s.dirty) return ok();
      wait.push({ n: s.chg, ok, fail }); clear();
      t1 = setTimeout(() => show('Kaydediliyor…', LONG), WAIT);
      t2 = setTimeout(() => show('Kayıt hâlâ sürüyor. Bitene kadar uygulamayı kapatmayın.', 60000), LONG);
    });
  }
  /** toast: metin bir "oldu" sözüyse üstlenir (true) ve zamanı gelince gösterir. */
  function hold(m, fn) { if (!claims(String(m))) return false; after(fn); return true; }
  /** n numaralı değişikliğe kadar olanların yazımı bitti. r: S.save sonucu. */
  function done(n, r) {
    if (typeof document !== 'undefined') document.documentElement.toggleAttribute('data-kayitsiz', !r.ok && !r.conflict);   // yazılamadıysa pencerede "Kayıtlı" rozeti görünmez
    const mine = wait.filter(w => w.n <= n); if (!mine.length) return;
    wait = wait.filter(w => w.n > n); if (!wait.length) clear();
    if (r.ok) return mine.forEach(w => w.ok());
    mine.forEach(w => w.fail && w.fail());
    if (!r.conflict) show('KAYDEDİLEMEDİ. Son işlem yalnız ekranda duruyor. Uygulamayı kapatmayın; üstteki “Tekrar dene”ye dokunun.', 12000);
  }
  return { init: o => { state = o.state; show = o.show; }, after, hold, done, claims };
});
