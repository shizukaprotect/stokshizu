/* StokShizu — ikinci şube (SSSube). Belge: docs/sube.md
 * Şubeler D.cfg.warehouses'tadır; açılınca D.cfg.sube = true olur ve kayıt sürümü bir artar (eski uygulama şubeleri birleştirmesin).
 * Her hareketin ve belgenin wh alanı şubesidir. Bu cihazın şubesi localStorage'dadır. Müşteri hesapları, kasa ve maliyet ortaktır. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(root, require('./core.js')); else root.SSSube = f(root, root.SSCore); })(typeof self !== 'undefined' ? self : globalThis, function (root, C) {
  'use strict';
  const KEY = 'stokshizu-sube', EN = 10, REASON = 'Şube ikmali';
  const on = D => !!(D && D.cfg.sube === true), list = D => D.cfg.warehouses, has = (D, id) => list(D).some(w => w.id === id), name = (D, id) => (list(D).find(w => w.id === id) || { name: id }).name;
  const cur = D => { if (!on(D)) return C.MAIN_WH; let id = ''; try { id = root.localStorage.getItem(KEY) || ''; } catch (e) { } return has(D, id) ? id : C.MAIN_WH; };
  /** Bu şubedeki stok. Şube açık değilse toplam stoktur. */
  const here = (D, IDX, sku, wh) => on(D) ? ((IDX.bal[sku] || {})[wh || cur(D)] || 0) : (IDX.tot[sku] || 0);
  function add(D, ad) { ad = String(ad || '').trim().slice(0, 40); if (!ad) return { err: 'Şubenin adını yazın.' }; if (list(D).some(w => C.lc(w.name) === C.lc(ad))) return { err: 'Bu adda bir şube var.' }; if (list(D).length >= EN) return { err: 'En çok ' + EN + ' şube açılabilir.' }; let i = list(D).length + 1; while (has(D, 'S' + i)) i++; const w = { id: 'S' + i, name: ad }; D.cfg.warehouses = list(D).concat(w); D.cfg.sube = true; D.ver = C.VERSION + 1; return { w }; }
  /** Hiç kullanılmamış şube silinir. */
  function remove(D, id) { if (id === C.MAIN_WH) return 'Merkez silinemez.'; if (D.moves.some(m => m.wh === id || m.to === id) || Object.values(D.docs).some(d => d.wh === id)) return 'Bu şubede kayıt var; silinemez.'; D.cfg.warehouses = list(D).filter(w => w.id !== id); if (list(D).length === 1) { D.cfg.sube = false; D.ver = C.VERSION; } return ''; }
  function xfer(D, IDX, o) {
    const it = D.items[o.sku]; if (!it) return { err: 'Ürün bulunamadı.' }; if (!has(D, o.from) || !has(D, o.to) || o.from === o.to) return { err: 'İki farklı şube seçin.' };
    const m = { ty: 'xfer', sku: o.sku, wh: o.from, to: o.to, rs: REASON }; if (it.serial) { if (!o.sn || !o.sn.length) return { err: 'En az bir seri numarası seçin.' }; m.sn = o.sn.slice(); m.q = m.sn.length; } else { if (!(o.q > 0) || !isFinite(o.q)) return { err: 'Miktarı yazın.' }; m.q = o.q; }
    if (m.q > here(D, IDX, o.sku, o.from) + 1e-9) return { err: name(D, o.from) + ' şubesinde bu kadar yok (var olan: ' + here(D, IDX, o.sku, o.from) + ').' }; return { move: m };
  }

  /* ================= Ekran ================= */
  let X = null; const doc = root.document, $ = s => doc.querySelector(s), e = s => X.esc(s), opt = (sel, D) => list(D).map(w => '<option value="' + e(w.id) + '"' + (w.id === sel ? ' selected' : '') + '>' + e(w.name) + '</option>').join('');
  const err = m => { const h = $('#sb-err'); if (h) { h.textContent = m; h.hidden = false; } else X.toast(m); };
  function settings() {
    const D = X.D; if (!on(D)) return '<div class="card form sx-card"><div class="hint">İkinci bir dükkânınız ya da deponuz varsa ekleyin. Her şubenin stoğu ayrı tutulur, aralarında ürün aktarılır. Müşteri hesapları, kasa ve raporlar ortaktır.</div><label>Yeni şubenin adı<input type="text" id="sb-ad" maxlength="40" placeholder="Örn. Çarşı şubesi"></label><div class="err" id="sb-err" role="alert" hidden></div><button class="btn primary" data-a="sbekle">Şubeyi aç</button><div class="hint">Şu anki stoğunuzun hepsi “' + e(name(D, C.MAIN_WH)) + '” olarak kalır. Başka cihazlarınız varsa önce hepsinde uygulamayı güncelleyin.</div></div>';
    return '<div class="card form sx-card"><label>Bu cihaz hangi şubede?<select id="sb-cur">' + opt(cur(D), D) + '</select></label><div class="hint">Bu cihazda yapılan satış, mal kabul ve sayım bu şubenin stoğuna yazılır.</div>' + list(D).map(w => '<div class="scanrow"><input type="text" data-sbad="' + e(w.id) + '" maxlength="40" value="' + e(w.name) + '" aria-label="Şube adı"><button class="btn" data-a="sbsil" data-v="' + e(w.id) + '"' + (w.id === C.MAIN_WH ? ' disabled' : '') + '>Sil</button></div>').join('') + '<div class="scanrow"><input type="text" id="sb-ad" maxlength="40" placeholder="Yeni şube adı" aria-label="Yeni şube adı"><button class="btn" data-a="sbekle">Ekle</button></div><div class="err" id="sb-err" role="alert" hidden></div><div class="btn-row"><button class="btn" data-a="sbozet">Şube özeti</button></div></div>';
  }
  const chip = () => on(X.D) ? '<button class="chip" data-a="sbozet">Şube: ' + e(name(X.D, cur(X.D))) + '</button>' : '';
  function ozet() {
    const D = X.D, I = X.IDX, ay = new Date(); ay.setDate(1); ay.setHours(0, 0, 0, 0);
    X.openSheet('<h3>Şubeler</h3><div class="row-s">Satış rakamları bu ayındır.</div><div class="list" style="margin-top:12px">' + list(D).map(w => { let n = 0, val = 0; for (const s in I.bal) { const q = (I.bal[s] || {})[w.id] || 0; if (q > 0) { n++; val += q * C.avgCost(I, s); } } const p = C.periodSum(D, I, ay.getTime(), Date.now(), w.id); return '<div class="row"><div class="row-h"><div class="grow"><div class="row-t">' + e(w.name) + (w.id === cur(D) ? ' <span class="tag">bu cihaz</span>' : '') + '</div><div class="row-s">' + X.fq(n) + ' çeşit ürün' + (X.canCost() ? ' · stok değeri ' + X.cf0.format(val) : '') + '</div></div><div class="qty num"><b>' + X.cf0.format(p.gross) + '</b><br><span class="row-s">' + (X.canCost() ? 'kâr ' + X.cf0.format(p.profit) : 'satış') + '</span></div></div></div>'; }).join('') + '</div><div class="btn-row"><button class="btn" data-a="close">Kapat</button></div>');
  }
  /** Ürün kartındaki bölüm. */
  function block(sku) { const D = X.D; if (!on(D)) return ''; return '<h2>Şubelerdeki stok</h2><dl class="card kv">' + list(D).map(w => '<dt>' + e(w.name) + '</dt><dd class="num"><b>' + X.fq(here(D, X.IDX, sku, w.id)) + '</b></dd>').join('') + '</dl>' + (X.can('islem.depo') ? '<div class="btn-row"><button class="btn" data-a="sbaktar" data-v="' + e(sku) + '">Başka şubeye aktar</button></div>' : ''); }
  function form(sku, from) {
    const D = X.D, it = D.items[sku]; from = has(D, from) ? from : cur(D); const to = list(D).find(w => w.id !== from).id, sn = it.serial ? C.serialsInStock(X.IDX, sku, from) : [];
    X.openSheet('<h3>Şubeye aktar</h3><div class="row-s">' + e(X.itemLabel(sku)) + '</div><div class="form" style="padding:14px 0 0"><label>Çıkan şube<select id="sb-from" data-sku="' + e(sku) + '">' + opt(from, D) + '</select></label><label>Giden şube<select id="sb-to">' + opt(to, D) + '</select></label>' +
      (it.serial ? (sn.length ? '<div class="list">' + sn.slice(0, 300).map(s => '<label class="check"><input type="checkbox" data-sbsn="' + e(s) + '"><span>' + e(s) + '</span></label>').join('') + '</div>' : '<div class="card empty">Bu şubede seri yok.</div>') : '<label>Miktar <span class="opt">bu şubede ' + X.fq(here(D, X.IDX, sku, from)) + '</span><input type="text" inputmode="decimal" id="sb-q"></label>') + '<div class="err" id="sb-err" role="alert" hidden></div><button class="btn primary block" data-a="sbaktargo" data-v="' + e(sku) + '">Aktar</button></div><div class="btn-row"><button class="btn" data-a="open" data-v="' + e(sku) + '">Vazgeç</button></div>');
  }
  function act(a, v) {
    const D = X.D;
    if (a === 'sbozet') ozet(); else if (a === 'sbaktar') form(v);
    else if (a === 'sbekle') { const r = add(D, ($('#sb-ad') || {}).value); if (r.err) { err(r.err); return true; } X.audit('Şube eklendi', '', r.w.name); X.changed(null); X.toast(r.w.name + ' açıldı'); }
    else if (a === 'sbsil') { const n = name(D, v), m = remove(D, v); if (m) { err(m); return true; } X.audit('Şube silindi', '', n); X.reset(); X.changed(null); }
    else if (a === 'sbaktargo') { const r = xfer(D, X.IDX, { sku: v, from: $('#sb-from').value, to: $('#sb-to').value, q: $('#sb-q') ? X.pnum($('#sb-q').value) : 0, sn: [...doc.querySelectorAll('[data-sbsn]:checked')].map(i => i.dataset.sbsn) }); const m = r.err || X.postMoves([r.move]); if (m) { err(m); return true; } X.audit('Şubeler arası aktarma', v, X.fq(r.move.q) + ' adet · ' + name(D, r.move.wh) + ' → ' + name(D, r.move.to)); X.changed(null); X.detail(v); X.toast(X.fq(r.move.q) + ' adet ' + name(D, r.move.to) + ' şubesine aktarıldı'); }
    else return false; return true;
  }
  function init(c) {
    X = c; doc.addEventListener('change', ev => {
      const t = ev.target, D = X.D;
      if (t.id === 'sb-cur') { try { root.localStorage.setItem(KEY, t.value); } catch (x) { } X.reset(); X.render(); X.toast('Bu cihaz artık “' + name(D, t.value) + '” şubesinde'); }
      else if (t.id === 'sb-from') form(t.dataset.sku, t.value);
      else if (t.dataset && t.dataset.sbad && X.can('ayarlar')) { const w = list(D).find(x => x.id === t.dataset.sbad), ad = t.value.trim(); if (!w || !ad || list(D).some(x => x !== w && C.lc(x.name) === C.lc(ad))) { X.toast('Ad boş ya da başka bir şubeyle aynı olamaz.'); X.render(); return; } X.audit('Şube adı değişti', '', w.name + ' → ' + ad); w.name = ad; X.changed(null); }
    });
  }
  return { on, list, cur, here, name, has, add, remove, xfer, init, settings, chip, block, act };
});
