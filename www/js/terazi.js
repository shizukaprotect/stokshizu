/* StokShizu — terazi barkodu (SSTerazi). Etiketli terazinin bastığı EAN-13: 2 hane önek + 5 hane ürün kodu + 5 hane değer + kontrol hanesi.
 * Değer gram ya da kuruştur (cfg.terazi.d: 'kg' | 'tl'). Ürün, kartındaki "Terazi kodu" (item.plu) ile bulunur.
 * Ayar kapalıyken hiçbir barkoda dokunulmaz; aynı barkodla kayıtlı ürün varsa her zaman o ürün geçerlidir. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(require('./core.js'), require('./barcode.js')); else root.SSTerazi = f(root.SSCore, root.SSBarcode); })(typeof self !== 'undefined' ? self : this, function (C, B) {
  'use strict';
  const ayar = D => { const t = D.cfg.terazi || {}; return { on: t.on === true, d: t.d === 'tl' ? 'tl' : 'kg', on2: Array.isArray(t.on2) && t.on2.length ? t.on2 : ['27', '28', '29'] }; };
  const norm = v => { const s = String(v == null ? '' : v).replace(/\D/g, ''); return s && s.length <= 5 && +s > 0 ? s.padStart(5, '0') : ''; };
  /** null: terazi barkodu değil · {err} · {sku, q, plu} */
  function parse(D, code) {
    const a = ayar(D), s = String(code || '').trim(); if (!a.on || !/^\d{13}$/.test(s) || !a.on2.includes(s.slice(0, 2)) || !B.isValidGTIN(s)) return null;
    const plu = s.slice(2, 7), v = +s.slice(7, 12), it = Object.values(D.items).find(i => i.active !== false && norm(i.plu) === plu); if (!it) return { err: 'Terazi kodu ' + +plu + ' hiçbir üründe yazmıyor.' }; if (it.serial) return { err: 'Seri takipli ürün tartıyla satılamaz.' }; if (!v) return { err: 'Etikette ağırlık yok.' };
    if (a.d === 'kg') return { sku: it.sku, q: v / 1000, plu }; const p = C.listPriceTRY(D, it.sku).sell; if (!(p > 0)) return { err: 'Ürünün kilo fiyatı yazılı değil.' }; return { sku: it.sku, q: Math.round(v / 100 / p * 1000) / 1000, plu };
  }
  /** Kod başka üründe kullanılıyorsa onun stok kodu. */
  const taken = (D, plu, sku) => { const k = norm(plu), it = k && Object.values(D.items).find(i => i.sku !== sku && norm(i.plu) === k); return it ? it.sku : ''; };
  function settings(D) { const a = ayar(D); return '<div class="card form sx-card"><label class="check"><input type="checkbox" id="tz-on"' + (a.on ? ' checked' : '') + '><span>Terazi etiketlerini oku<small>Tartıda basılan barkodu okutunca ürün ve kilosu fişe kendiliğinden gelir. Ürün kartına terazi kodunu (PLU) yazın.</small></span></label>' + (a.on ? '<label>Etiketteki sayı<select id="tz-d"><option value="kg"' + (a.d === 'kg' ? ' selected' : '') + '>Ağırlık (gram)</option><option value="tl"' + (a.d === 'tl' ? ' selected' : '') + '>Tutar (kuruş)</option></select></label><label>Barkod nasıl başlıyor<select id="tz-p">' + [['27,28,29', '27, 28 ya da 29'], ['20,21,22,23,24,25,26,27,28,29', '20–29 arası'], ['27', 'Yalnız 27'], ['28', 'Yalnız 28'], ['29', 'Yalnız 29']].map(p => '<option value="' + p[0] + '"' + (a.on2.join() === p[0] ? ' selected' : '') + '>' + p[1] + '</option>').join('') + '</select></label><div class="hint">Hangisi olduğunu bilmiyorsanız bir etiket okutup fişteki kiloyu tartıyla karşılaştırın.</div>' : '') + '</div>'; }
  function change(D, id, el) { const t = D.cfg.terazi = Object.assign({}, D.cfg.terazi); if (id === 'tz-on') t.on = el.checked; else if (id === 'tz-d') t.d = el.value; else if (id === 'tz-p') t.on2 = el.value.split(','); else return false; return true; }
  return { ayar, norm, parse, taken, settings, change };
});
