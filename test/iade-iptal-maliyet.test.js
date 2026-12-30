// Malı yeniden satılmış iadenin iptali: kalan stoğun ortalaması alış maliyetlerinin dışına çıkmaz; kapalı dönem değişmez.
'use strict';
const A = require('assert'), C = require('../www/js/core.js');
const T = (a, g, s) => new Date(2026, a - 1, g, s || 10).getTime();
function kur() {
  const D = C.emptyD(); D.items.A = { sku: 'A', model: 'A', unit: 'Adet', vat: 20, active: true, serial: false }; D.prices.A = { buy: 100, sell: 240, cur: 'TRY' };
  const s = { D, I: C.buildIndex(D, 1) };
  s.yaz = (l, now) => { l = [].concat(l); l.forEach(m => Object.assign(m, { id: m.id || C.uid(), sku: 'A', wh: C.MAIN_WH, ts: m.ts || now })); if (l[0].ty === 'ret' && !l[0].rev) l = C.linkSaleReturns(D, s.I, l);
    const e = C.validateMoves(D, s.I, l, { now }); A.equal(e, null); l.forEach(m => C.stampMove(D, s.I, m)); D.moves.push(...l); D.moves.sort((a, b) => a.ts - b.ts); s.I = C.buildIndex(D, now); return l[0]; };
  s.al = (q, uc, t) => s.yaz({ ty: 'in', rs: 'Tedarikçiden mal kabul', q, uc }, t); s.sat = (q, t) => s.yaz({ ty: 'out', rs: 'Satış', q, up: 240 }, t); s.iade = (q, t) => s.yaz({ ty: 'ret', rs: 'Müşteri iadesi', q, up: 240 }, t);
  s.iptal = (m, t) => { const r = C.makeStorno(D, s.I, m.id, { now: t }); A.ok(!r.err, r.err); return s.yaz(r.move, t); };
  return s;
}
{ // iade 5@100, hepsi satıldı, 7@200 alındı, iade iptal: kalan 2 adet 450 değil 200
  const s = kur(); s.al(3, 100, T(12, 1)); const r = s.iade(5, T(12, 2)); s.sat(8, T(12, 3)); s.al(7, 200, T(12, 4)); s.iptal(r, T(12, 5));
  A.deepEqual(s.I.cost.A, { qty: 2, val: 400, avg: 200 }); }
{ // ters yön: pahalı iade, sonra ucuz alış → ortalama en ucuz alışın altına inmez
  const s = kur(); s.al(3, 300, T(12, 1)); s.sat(3, T(12, 1, 11)); const r = s.iade(3, T(12, 2)); s.sat(3, T(12, 3)); s.al(12, 100, T(12, 4)); s.iptal(r, T(12, 5)); A.equal(s.I.cost.A.avg, 100); }
{ // iade edilen mal hâlâ raftaysa iptal eskisi gibi: 3@100 + 7@200 = 1700
  const s = kur(); s.al(3, 100, T(12, 1)); const r = s.iade(5, T(12, 2)); s.al(7, 200, T(12, 4)); s.iptal(r, T(12, 5)); A.equal(s.I.cost.A.val, 1700); A.equal(s.I.cost.A.qty, 10); }
{ // kapalı ay: aralıktaki iptal kasımın özetini ve kârını değiştirmez
  const s = kur(); s.al(3, 100, T(11, 1)); const r = s.iade(5, T(11, 2)); s.sat(8, T(11, 3)); s.al(7, 200, T(11, 4)); s.I = C.buildIndex(s.D, T(12, 1));
  const once = JSON.stringify(C.periodSnapshot(s.D, s.I, '2026-11')); s.D.cfg.lockTs = C.monthEnd('2026-11'); s.iptal(r, T(12, 5));
  A.equal(JSON.stringify(C.periodSnapshot(s.D, s.I, '2026-11')), once); A.equal(s.I.cost.A.avg, 200); }
console.log('tamam');
