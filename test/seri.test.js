// Seri takibi sonradan açılan ürün (A01-5) ve eski geçmiş tarihli satıştan takılı kalan seriler
'use strict';
const A = require('assert'), C = require('../www/js/core.js');
const T0 = 1.7e12, H = 36e5;
function shop(serial) {
  const D = C.emptyD(); D.items.A = { sku: 'A', model: 'A', unit: 'Adet', vat: 20, active: true, serial };
  D.prices.A = { buy: 1000, sell: 2400, cur: 'TRY' }; D.parties.P1 = { id: 'P1', name: 'Ali', kind: 'cus' };
  return { D, now: T0, IDX: C.buildIndex(D, T0) };
}
function post(S, list) {
  S.now += H; list.forEach(m => Object.assign(m, { id: m.id || C.uid(), sku: 'A', wh: 'MRK', ts: m.ts || S.now }));
  const e = C.validateMoves(S.D, S.IDX, list, { now: S.now }); if (e) return e;
  list.forEach(m => C.stampMove(S.D, S.IDX, m)); S.D.moves.push(...list); S.D.moves.sort((a, b) => a.ts - b.ts); S.IDX = C.buildIndex(S.D, S.now); return null;
}
const ok = e => A.strictEqual(e, null), ret = (sn, pt) => ({ id: C.uid(), ts: 0, sku: 'A', wh: 'MRK', ty: 'ret', rs: 'Müşteri iadesi', q: sn.length, sn, up: 2400, pt });
const link = (S, m) => { m.ts = S.now + H; return C.linkSaleReturns(S.D, S.IDX, [m]); };

// --- takip açılmadan önce 3 adet alındı ve satıldı (ikisi Ali'ye), sonra takip açıldı
function before() {
  const S = shop(false);
  ok(post(S, [{ ty: 'in', rs: 'Tedarikçiden mal kabul', q: 3, uc: 900 }]));
  ok(post(S, [{ id: 'S1', ty: 'out', rs: 'Satış', q: 2, up: 2400, pt: 'P1' }])); ok(post(S, [{ id: 'S2', ty: 'out', rs: 'Satış', q: 1, up: 3000 }]));
  S.D.items.A.serial = true; S.D.prices.A.buy = 5000; S.IDX = C.buildIndex(S.D); return S;
}
{
  const S = before(); A.strictEqual(C.untrackedSales(S.D, S.IDX, 'A').reduce((a, x) => a + x.left, 0), 3);
  A.match(post(S, [ret(['X1'])]), /çıkmış görünmüyor/, 'bağsız iade kabul edilmez');
  const l = link(S, ret(['X1'], 'P1')); A.deepStrictEqual(l.map(m => [m.os, m.q, m.sn]), [['S1', 1, ['X1']]], 'müşterinin kendi satışına bağlanır'); ok(post(S, l));
  A.deepStrictEqual(C.serialsInStock(S.IDX, 'A'), ['X1']); A.strictEqual(S.IDX.tot.A, 1); A.strictEqual(S.IDX.cost.A.avg, 900, 'satıldığı maliyetle döner');
  A.strictEqual(C.moveFin(S.D, S.IDX, S.IDX.byId[l[0].id]).cogs, -900); A.deepStrictEqual(C.serialIssues(S.D, S.IDX), []);
  // iadenin iptali, yeniden iade, satış
  const v = C.makeStorno(S.D, S.IDX, l[0].id, { now: S.now + 1 }); A.ok(v.move, v.err); ok(post(S, [v.move])); A.deepStrictEqual(C.serialsInStock(S.IDX, 'A'), []);
  const l2 = link(S, ret(['X1'])); A.strictEqual(l2[0].os, 'S1'); ok(post(S, l2)); ok(post(S, [{ ty: 'out', rs: 'Satış', q: 1, up: 2500, sn: ['X1'] }]));
  // kalan 2 serisiz satıştan fazlası alınmaz
  const l3 = link(S, ret(['Y1', 'Y2', 'Y3'], 'P1')); A.deepStrictEqual(l3.map(m => m.os || null), ['S1', 'S2', null]); A.match(post(S, l3), /çıkmış görünmüyor/);
  ok(post(S, link(S, ret(['Y1', 'Y2'], 'P1')))); A.match(post(S, link(S, ret(['Y3']))), /çıkmış görünmüyor/);
}
{ // satışın iptali: seri yazılmadan olmaz, yazılınca olur
  const S = before(); A.strictEqual(C.needSn(S.D, S.IDX, 'S1'), 2);
  A.match(C.makeStorno(S.D, S.IDX, 'S1', { now: S.now }).err, /2 seri no gerekli/); A.match(C.makeStorno(S.D, S.IDX, 'S1', { now: S.now, sn: ['a'] }).err, /2 seri no/);
  const v = C.makeStorno(S.D, S.IDX, 'S1', { now: S.now, sn: ['a', 'b'] }); ok(post(S, [v.move])); A.deepStrictEqual(C.serialsInStock(S.IDX, 'A'), ['a', 'b']); A.strictEqual(S.IDX.cost.A.avg, 900);
}
{ // takılı seri: satış, girişten önceki saate yazılmış (eski sürüm denetlemiyordu)
  const S = shop(true); S.D.moves = [
    { id: 'o', ts: T0, ty: 'out', rs: 'Satış', sku: 'A', wh: 'MRK', q: 1, up: 2400, uc: 1000, sn: ['SR1'] },
    { id: 'i', ts: T0 + H, ty: 'in', rs: 'Tedarikçiden mal kabul', sku: 'A', wh: 'MRK', q: 2, uc: 1000, sn: ['SR1', 'SR2'] }];
  S.now = T0 + 2 * H; S.IDX = C.buildIndex(S.D);
  const is = C.serialIssues(S.D, S.IDX); A.deepStrictEqual(is, [{ sku: 'A', stock: 1, listed: 2, fix: [{ sn: 'SR1', to: 'out' }], ok: true }]);
  const fin0 = JSON.stringify([S.IDX.tot, S.IDX.cost, C.periodSum(S.D, S.IDX, 0, 9e15)]), mv = C.serialFixMoves(S.D, is[0], S.now); ok(post(S, mv));
  A.strictEqual(JSON.stringify([S.IDX.tot, S.IDX.cost, C.periodSum(S.D, S.IDX, 0, 9e15)]), fin0, 'stok, maliyet, ciro değişmez');
  A.deepStrictEqual(C.serialsInStock(S.IDX, 'A'), ['SR2']); A.deepStrictEqual(C.serialIssues(S.D, S.IDX), []);
  // yedekten geçer
  const D2 = C.migrate(JSON.parse(JSON.stringify(S.D))); C.repair(D2, []); A.deepStrictEqual(C.serialsInStock(C.buildIndex(D2), 'A'), ['SR2']);
  // geri al → aynı durum; yeniden düzelt → iade artık yapılabilir ve satışa bağlanır
  const v = C.makeStorno(S.D, S.IDX, mv[0].id, { now: S.now + 1 }); A.ok(v.move, v.err); ok(post(S, [v.move])); A.strictEqual(C.serialIssues(S.D, S.IDX).length, 1);
  ok(post(S, C.serialFixMoves(S.D, C.serialIssues(S.D, S.IDX)[0], S.now + 1)));
  const l = link(S, ret(['SR1'])); A.strictEqual(l[0].os, 'o'); ok(post(S, l)); A.deepStrictEqual(C.serialsInStock(S.IDX, 'A'), ['SR1', 'SR2']); A.deepStrictEqual(C.serialIssues(S.D, S.IDX), []);
  ok(post(S, [{ ty: 'out', rs: 'Satış', q: 1, up: 1, sn: ['SR1'] }])); A.deepStrictEqual(C.serialIssues(S.D, S.IDX), []);
}
{ // ters durum: iade, satıştan önceye yazılmış → seri kayıp görünür
  const S = shop(true), b = { sku: 'A', wh: 'MRK', q: 1, sn: ['K'] }; S.D.moves = [Object.assign({ id: '1', ts: T0, ty: 'in', uc: 1000 }, b), Object.assign({ id: '2', ts: T0 + 1, ty: 'ret', rs: 'Müşteri iadesi' }, b), Object.assign({ id: '3', ts: T0 + 2, ty: 'out', rs: 'Satış' }, b)];
  S.now = T0 + H; S.IDX = C.buildIndex(S.D); const is = C.serialIssues(S.D, S.IDX); A.deepStrictEqual(is[0].fix, [{ sn: 'K', to: 'in' }]); ok(post(S, C.serialFixMoves(S.D, is[0], S.now))); A.deepStrictEqual(C.serialsInStock(S.IDX, 'A'), ['K']);
}
{ // seri sayısı düzeltmeyle de tutmuyorsa otomatik öneri yok
  const S = shop(true); S.D.moves = [{ id: '1', ts: T0, ty: 'in', sku: 'A', wh: 'MRK', q: 2, uc: 1, sn: ['K'] }]; S.IDX = C.buildIndex(S.D);
  A.deepStrictEqual(C.serialIssues(S.D, S.IDX), [{ sku: 'A', stock: 2, listed: 1, fix: [], ok: false }]);
}
console.log('tamam');
