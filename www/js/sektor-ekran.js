/* StokShizu — dükkân türü ekranları: ilk açılıştaki soru, Ayarlar bölümü, ürün formundaki kategori önerileri.
 * Kurallar ve tablo js/sektor.js'tedir. app.js açılışta init(ctx) ile kendi yardımcılarını verir; düğmeler data-a="sk…". */
(function (root) {
  'use strict';
  const S = root.SSSektor;
  let X = null, memo = { i: null, m: null, v: {} };
  const D = () => X.D, esc = s => X.esc(s);
  /** Bölüm açık mı (indeks ya da ayar değişene kadar saklanır). */
  function on(k) {
    const m = D().cfg.modul; if (memo.i !== X.IDX || memo.m !== m) memo = { i: X.IDX, m, v: {} };
    return k in memo.v ? memo.v[k] : (memo.v[k] = S.on(D(), k));
  }
  /** Seçilmemiş ayarları sabitler. Ayar yetkisi olmayan kullanıcıda yazılmaz: sunucu ayar değişikliğini reddeder. */
  const pin = force => { if (X.can('ayarlar') && S.pin(D(), force)) memo.i = null; };
  function setKind(k) {
    if (!Object.prototype.hasOwnProperty.call(S.T, k)) return;
    pin(true); const was = S.of(D()).ad; D().cfg.sektor = k;
    if (was !== S.T[k].ad) X.audit('Dükkân türü değiştirildi', '', was + ' → ' + S.T[k].ad);
    X.changed(null); X.toast('Dükkân türü: ' + S.T[k].ad);
  }
  function setModul(k, v) {
    pin(true); D().cfg.modul = Object.assign({}, D().cfg.modul, { [k]: v });
    X.audit('Ek bölüm ' + (v ? 'açıldı' : 'kapatıldı'), '', S.MODUL[k][0]); X.changed(null); X.toast(S.MODUL[k][0] + (v ? ' açıldı' : ' kapatıldı. Kayıtlarınız duruyor.'));
  }
  /** İlk açılış ekranındaki soru. */
  function first() {
    if (!X.can('ayarlar')) return '';
    const k = S.key(D());
    return '<div class="sk-ilk"><b id="sk-h">Dükkânınız ne satıyor?</b><div class="row-s">Kategori ve örnekler buna göre önerilir. Sonra Ayarlar’dan değiştirebilirsiniz.</div>' +
      '<div class="sk-g" role="group" aria-labelledby="sk-h">' + Object.keys(S.T).map(x => '<button type="button" class="chip" data-a="skset" data-v="' + x + '" aria-pressed="' + (x === k) + '">' + S.T[x].ad + '</button>').join('') + '</div></div>' + vatAsk();
  }
  /** Yeni ürünlerde KDV: cfg.vatNew null = sorulmadı, true = açık gelir, false = kapalı gelir. Var olan ürünlere dokunmaz. */
  function vatAsk() {
    const v = D().cfg.vatNew, b = (k, t) => '<button type="button" class="chip" data-a="skvat" data-v="' + k + '" aria-pressed="' + (v === (k === '1')) + '">' + t + '</button>';
    return '<div class="sk-ilk"><b id="sk-vh">Satış fiyatlarınızda KDV var mı?</b><div class="row-s">Yeni ürünler buna göre açılır; üründe ayrıca değiştirebilirsiniz.</div>' +
      '<div class="sk-g" role="group" aria-labelledby="sk-vh">' + b('1', 'Evet, KDV %' + esc(D().cfg.vatDefault)) + b('0', 'Hayır, KDV yazmıyorum') + '</div></div>';
  }
  function setVat(on) { D().cfg.vatNew = on; X.audit('Yeni ürünlerde KDV', '', on ? '%' + D().cfg.vatDefault : 'kapalı'); X.changed(null); X.toast(on ? 'Yeni ürünler KDV %' + D().cfg.vatDefault + ' ile açılır' : 'Yeni ürünler KDV’siz açılır'); }
  function settings() {
    const k = S.key(D());
    return '<div class="card form sx-card"><label>Dükkân türü<select id="sk-tur">' + Object.keys(S.T).map(x => '<option value="' + x + '"' + (x === k ? ' selected' : '') + '>' + S.T[x].ad + '</option>').join('') + '</select></label>' +
      '<div class="hint">Yalnız önerileri değiştirir: kategori, alan adları, örnekler ve birim. Ürünleriniz ve kategorileriniz olduğu gibi kalır.</div><div class="sx-sws">' +
      Object.keys(S.MODUL).map(m => '<label class="sx-sw"><span><b>' + S.MODUL[m][0] + '</b><small>' + S.MODUL[m][1] + '</small></span><span class="switch-wrap"><input type="checkbox" role="switch" class="sk-m" id="sk-m-' + m + '" data-m="' + m + '"' + (on(m) ? ' checked' : '') + '><i></i></span></label>').join('') + '</div></div>';
  }
  /** Ürün formunda kategori önerileri (ikonlu). */
  function catChips(cur) {
    const L = S.cats(D(), X.IDX.cats); if (!L.length) return '';
    return '<div class="catchips sk-cats" role="group" aria-label="Kategori önerileri">' + L.map(c => '<button type="button" class="catchip" data-a="skcat" data-v="' + esc(c[0]) + '" data-u="' + esc(c[2]) + '" aria-pressed="' + (c[0] === cur) + '"><span class="cc-i">' + X.catIcon(c[0]) + '</span>' + esc(c[0]) + '</button>').join('') + '</div>';
  }
  const mark = v => document.querySelectorAll('[data-a="skcat"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
  function act(a, v, el) {
    if (a === 'skset') { if (X.can('ayarlar')) setKind(v); else X.toast(X.noPerm()); return true; }
    if (a === 'skvat') { if (X.can('ayarlar')) setVat(v === '1'); else X.toast(X.noPerm()); return true; }
    if (a === 'skcat') {
      const i = document.querySelector('#f-cat'), u = document.querySelector('#f-unit'); if (i) i.value = v; mark(v);
      if (u && !u.dataset.own) { const w = el.dataset.u || u.dataset.def; if (w) { u.value = w; u.dispatchEvent(new Event('input', { bubbles: true })); } }
      return true;
    }
    return false;
  }
  function init(ctx) {
    X = ctx;
    document.addEventListener('input', e => { if (e.target.id === 'f-cat') mark(e.target.value.trim()); });
    document.addEventListener('change', e => {
      const t = e.target; if (t.id === 'f-unit') t.dataset.own = '1';
      if (t.id !== 'sk-tur' && !(t.classList && t.classList.contains('sk-m'))) return;
      if (!X.can('ayarlar')) { X.toast(X.noPerm()); X.render(); return; }
      if (t.id === 'sk-tur') setKind(t.value); else setModul(t.dataset.m, t.checked);
    });
  }
  root.SSSektorUI = { init, act, on, pin, first, settings, catChips };
})(window);
