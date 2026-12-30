/* StokShizu — son kullanma tarihi (SSSkt). Ürün kartında "Son kullanma tarihini takip et" açıksa (item.skt) çalışır.
 * D.skt = [{id, sku, day:'YYYY-AA-GG', q, ts, doc?, off?}]: her giriş bir partidir. Satışta parti sorulmaz;
 * önce tarihi yakın olanın satıldığı kabul edilir. Elde kalan stoktan fazlası satılmış sayılır, kayıt silinmez.
 * İptal edilen mal kabulün partisi sayılmaz. off: kullanıcı "rafta kalmadı" dedi. Üst yarı DOM kullanmaz. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(root, require('./core.js')); else root.SSSkt = f(root, root.SSCore); })(typeof self !== 'undefined' ? self : globalThis, function (root, C) {
  'use strict';
  const isDay = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return !!m && +m[1] > 1999 && C.dayKey(new Date(+m[1], m[2] - 1, +m[3], 12).getTime()) === s; };
  const gunOf = D => { const g = Math.round(+D.cfg.sktGun); return g >= 1 && g <= 365 ? g : 30; }, plus = (k, n) => { const p = k.split('-').map(Number); return C.dayKey(new Date(p[0], p[1] - 1, p[2] + n, 12).getTime()); };
  /** Rafta kaldığı sayılan partiler, tarihe göre: [{l, sku, day, left}] */
  function lots(D, IDX, sku) {
    const g = {}, out = [];
    for (const l of D.skt || []) { if (l.off || (sku && l.sku !== sku) || !D.items[l.sku] || !D.items[l.sku].skt || (l.doc && D.docs[l.doc] && D.docs[l.doc].status === 'void')) continue; (g[l.sku] = g[l.sku] || []).push(l); }
    for (const s in g) { let rem = Math.max(0, IDX.tot[s] || 0); g[s].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.ts - a.ts)); for (const l of g[s]) { const left = Math.min(l.q, rem); rem = C.r2(rem - left); if (left > 1e-9) out.push({ l, sku: s, day: l.day, left: C.r2(left) }); } }
    return out.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  }
  function near(D, IDX, today) { const lim = plus(today, gunOf(D)), L = lots(D, IDX).filter(x => x.day <= lim); return { L, late: L.filter(x => x.day < today).length }; }
  function add(D, o) { if (!D.items[o.sku]) return { err: 'Ürün bulunamadı.' }; if (!isDay(o.day)) return { err: 'Son kullanma tarihini seçin.' }; if (!(o.q > 0) || !isFinite(o.q)) return { err: 'Adedi yazın.' }; const l = { id: C.uid(), sku: o.sku, day: o.day, q: +o.q, ts: o.now || Date.now() }; if (o.doc) l.doc = o.doc; (D.skt = D.skt || []).push(l); return { lot: l }; }
  function repair(D) {
    let n = 0; const seen = new Set(), g = Math.round(+D.cfg.sktGun); if (D.cfg.sktGun != null && !(g >= 1 && g <= 365)) delete D.cfg.sktGun;
    D.skt = (Array.isArray(D.skt) ? D.skt : []).filter(l => { const ok = l && typeof l === 'object' && typeof l.id === 'string' && !seen.has(l.id) && typeof l.sku === 'string' && isDay(l.day) && +l.q > 0 && isFinite(+l.q); if (!ok) { n++; return false; } seen.add(l.id); return true; }).map(l => { const o = { id: l.id, sku: l.sku, day: l.day, q: +l.q, ts: +l.ts || 0 }; if (typeof l.doc === 'string') o.doc = l.doc; if (l.off === true) o.off = true; return o; }); return n;
  }

  /* ================= Ekran ================= */
  let X = null; const doc = root.document, $ = s => doc.querySelector(s), e = s => X.esc(s);
  const say = day => { const n = Math.round((new Date(day + 'T12:00') - new Date(X.todayStr() + 'T12:00')) / 864e5); return n < 0 ? '<span class="pill out">' + -n + ' gün geçti</span>' : n === 0 ? '<span class="pill out">son gün</span>' : '<span class="pill ' + (n <= gunOf(X.D) ? 'low' : 'ok') + '">' + n + ' gün</span>'; };
  const any = () => X.IDX.list.some(i => i.skt);
  /** Ürün kartındaki bölüm. */
  function block(sku) {
    const it = X.D.items[sku]; if (!it.skt) return ''; const L = lots(X.D, X.IDX, sku), t = L.reduce((a, x) => a + x.left, 0), stok = X.IDX.tot[sku] || 0;
    return '<h2>Son kullanma tarihleri</h2>' + (L.length ? '<div class="list">' + L.map(x => '<div class="row"><div class="row-h"><div class="grow"><div class="row-t">' + X.fmtDate(x.day) + '</div><div class="row-s">yaklaşık ' + X.fq(x.left) + ' ' + e(it.unit || 'Adet') + '</div></div><div class="qty">' + say(x.day) + '<br><button class="linkbtn" data-a="sktoff" data-v="' + e(x.l.id) + '">Rafta kalmadı</button></div></div></div>').join('') + '</div>' : '') +
      (stok > t + 1e-9 ? '<div class="hint" style="margin-top:8px">' + X.fq(C.r2(stok - t)) + ' ' + e(it.unit || 'Adet') + ' ürünün tarihi yazılmamış.</div>' : '') +
      (X.can('urun') ? '<div class="two" style="margin-top:10px"><label>Tarih<input type="date" id="skt-day"></label><label>Adet<input type="text" inputmode="decimal" id="skt-q" value="' + (stok > t ? X.numIn(C.r2(stok - t)) : '') + '"></label></div><div class="btn-row"><button class="btn" data-a="sktadd" data-v="' + e(sku) + '">Tarih ekle</button></div>' : '');
  }
  function sheet() {
    const L = lots(X.D, X.IDX), g = gunOf(X.D);
    X.openSheet('<h3>Son kullanma tarihleri</h3><div class="row-s">Önce tarihi yakın olanın satıldığı kabul edilir; adetler bu yüzden yaklaşıktır.</div>' + (L.length ? '<div class="list" style="margin-top:12px">' + L.slice(0, 200).map(x => '<button class="row" data-a="open" data-v="' + e(x.sku) + '"><div class="row-h"><div class="grow"><div class="row-t">' + e(X.itemLabel(x.sku)) + '</div><div class="row-s">' + X.fmtDate(x.day) + ' · ' + X.fq(x.left) + ' ' + e(X.D.items[x.sku].unit || 'Adet') + '</div></div><div class="qty">' + say(x.day) + '</div></div></button>').join('') + '</div>' : '<div class="card empty" style="margin-top:12px">Tarihi yazılmış ürün yok.</div>') +
      (X.can('ayarlar') ? '<label style="display:block;margin-top:14px">Kaç gün önceden uyarılsın<select id="skt-gun">' + [...new Set([7, 15, 30, 60, 90, g])].sort((a, b) => a - b).map(n => '<option value="' + n + '"' + (n === g ? ' selected' : '') + '>' + n + ' gün</option>').join('') + '</select></label>' : '') + '<div class="btn-row"><button class="btn" data-a="close">Kapat</button></div>');
  }
  /** Ürünler sekmesindeki yonga. */
  function chip() { if (!any()) return ''; const n = near(X.D, X.IDX, X.todayStr()).L.length; return '<button class="chip" data-a="sktler">Son kullanma' + (n ? ' (' + n + ')' : '') + '</button>'; }
  const lineHtml = (l, i) => (X.D.items[l.sku] || {}).skt ? '<label style="margin-top:8px;display:block">Son kullanma tarihi<input type="date" data-l="' + i + '" data-k="skt" value="' + e(l.skt || '') + '"></label>' : '';
  function act(a, v) {
    if (a === 'sktler') { sheet(); return true; }
    if (a === 'sktadd') { const r = add(X.D, { sku: v, day: $('#skt-day').value, q: X.pnum($('#skt-q').value) }); if (r.err) { X.toast(r.err); return true; } X.audit('Son kullanma tarihi eklendi', v, r.lot.day + ' · ' + r.lot.q); X.changed(null); X.detail(v); return true; }
    if (a === 'sktoff') { const l = X.D.skt.find(x => x.id === v); if (l) { l.off = true; X.audit('Son kullanma partisi kapatıldı', l.sku, l.day); X.changed(null); X.detail(l.sku); X.toastAct('Tarih listeden çıkarıldı; stok değişmedi', 'Geri al', () => { delete l.off; X.changed(null); X.detail(l.sku); }); } return true; }
    return false;
  }
  function init(c) { X = c; doc.addEventListener('change', ev => { if (ev.target.id === 'skt-gun' && X.can('ayarlar')) { X.D.cfg.sktGun = +ev.target.value; X.changed(null); X.toast('Kaydedildi'); } }); }
  return { isDay, gunOf, plus, lots, near, add, repair, init, block, chip, lineHtml, act };
});
