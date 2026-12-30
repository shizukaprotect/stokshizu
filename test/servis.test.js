// Servis takibi: stok, cari, dönem kilidi ve yedek davranışı
'use strict';
const assert = require('assert'), C = require('../www/js/core.js'), K = require('../www/js/cari.js'), S = require('../www/js/servis.js');
const eq = assert.strictEqual, DAY = 864e5, NOW = Date.now(), fmt = n => n + ' TL';
let D, I;
const idx = () => { I = C.buildIndex(D); };
function post(l) { const e = C.validateMoves(D, I, l, { now: Date.now() }); if (e) return e; l.forEach(m => C.stampMove(D, I, m)); D.moves.push(...l); D.moves.sort((a, b) => a.ts - b.ts); idx(); return null; }
function setup() {
  D = C.emptyD();
  D.items.PIL = { sku: 'PIL', model: 'Pil', unit: 'Adet', vat: 20, serial: false }; D.prices.PIL = { buy: 50, sell: 200, cur: 'TRY' };
  D.items.SAAT = { sku: 'SAAT', model: 'Presage', brand: 'Seiko', vat: 20, serial: true, warr: 24 }; D.prices.SAAT = { buy: 5000, sell: 9000, cur: 'TRY' };
  D.parties.P1 = { id: 'P1', kind: 'cus', name: 'Ayşe Işık', phone: '0532 111 22 33', term: 10 };
  idx();
  eq(post([{ id: 'a', ty: 'in', rs: 'Tedarikçiden mal kabul', sku: 'PIL', wh: 'MRK', q: 10, ts: NOW - 90 * DAY }, { id: 'b', ty: 'in', rs: 'Tedarikçiden mal kabul', sku: 'SAAT', wh: 'MRK', q: 2, sn: ['AB1', 'AB2'], ts: NOW - 90 * DAY }]), null);
  eq(post([{ id: 'c', ty: 'out', rs: 'Satış', sku: 'SAAT', wh: 'MRK', q: 1, sn: ['AB1'], up: 9000, pt: 'P1', ts: NOW - 60 * DAY }]), null);
}
const mk = o => { const r = S.create(D, I, Object.assign({ party: 'P1', brand: 'Seiko', model: '5', complaint: 'Durdu', now: NOW - 1000, by: 'Ali' }, o)); assert.ok(!r.err, r.err); return r.rec; };
const add = (r, o) => { const x = S.partMove(D, I, r, o); if (x.err) return x.err; const e = post([x.move]); if (e) return e; r.parts.push(x.part); return null; };
const bal = () => K.balances(D).P1.bal, sales = () => JSON.stringify([C.periodSum(D, I, 0, NOW + DAY), C.salesBySku(D, I, 0, NOW + DAY)]);

// seri no → satış ve garanti
setup();
let h = S.lookupSerial(D, I, ' ab1 ', NOW); assert.ok(h.sold && h.under && h.party === 'P1' && h.model === 'Presage');
assert.ok(!S.lookupSerial(D, I, 'ab1', NOW + 800 * DAY).under, 'süre dolunca garanti biter');
assert.ok(!S.lookupSerial(D, I, 'AB2', NOW).sold, 'stoktaki saat satılmış sayılmaz'); eq(S.lookupSerial(D, I, 'yok', NOW), null); eq(S.lookupSerial(D, I, '', NOW), null);
assert.ok(S.create(D, I, { party: 'X', model: 'a', complaint: 'b' }).err && S.create(D, I, { party: 'P1', model: '', complaint: 'b' }).err); eq(D.servis.length, 0); eq(D.seq.SRV, undefined);

// parça, kapora, kısmi ödeme, kalan
let before = sales(), r = mk({ est: 1000 });
eq(r.no, 'SRV-000001'); eq(add(r, { sku: 'PIL', q: 2 }), null); eq(I.tot.PIL, 8); eq(D.moves[D.moves.length - 1].rs, S.REASON);
assert.ok(add(r, { sku: 'PIL', q: 99 }).includes('Yetersiz')); eq(r.parts.length, 1); assert.ok(add(r, { sku: 'SAAT' }).includes('seri'));
eq(S.money(D, I, r).total, 1000); eq(S.money(D, I, r).labour, 600);
assert.ok(!S.pay(D, I, r, { amt: 200, method: 'kart' }).err); eq(bal(), -200); eq(S.money(D, I, r).rest, 800);
assert.ok(S.setStatus(r, 'teslim').err); assert.ok(!S.setStatus(r, 'tamir', { by: 'Veli' }).err); eq(r.hist[1].by, 'Veli');
let n = D.cari.length;
assert.ok(S.deliver(D, I, r, { labour: 1100, method: 'nakit', amt: 5000 }).err); assert.ok(S.deliver(D, I, r, { labour: 1100, method: 'nakit', amt: 0 }).err); eq(D.cari.length, n); eq(r.st, 'tamir');
let x = S.deliver(D, I, r, { labour: 1100, method: 'nakit', amt: 500, by: 'Ali' }); assert.ok(!x.err, x.err);
eq(x.total, 1500); eq(x.rest, 800); eq(bal(), 800); eq(S.money(D, I, r).rest, 800);
eq(K.byMethod(D, 0, Date.now() + DAY).nakit.in, 500); eq(K.byMethod(D, 0, Date.now() + DAY).kart.in, 200); eq(sales(), before, 'ürün satış raporu değişmez');
eq(K.openItems(D, 'P1', Date.now()).overdue, 0, 'vade müşterinin süresine göre');
assert.ok(S.pay(D, I, r, { amt: 900, method: 'nakit' }).err); assert.ok(!S.pay(D, I, r, { amt: 300, method: 'havale' }).err); eq(S.money(D, I, r).rest, 500);
D.cari.push(K.makeSlip(D, { kind: 'tah', party: 'P1', amt: 500, method: 'nakit' }).slip); eq(S.money(D, I, r).rest, 0, 'Cari ekranından kapanan borç yeniden istenmez');
eq(S.income(D, I, 0, Date.now() + DAY).fee, 1500); eq(S.income(D, I, 0, Date.now() + DAY).cost, 100);

// teslimi geri al: yalnız o andaki fişler iptal, sonra yeniden teslim
setup(); r = mk({ est: 1000 }); S.pay(D, I, r, { amt: 200, method: 'kart' }); S.deliver(D, I, r, { labour: 1000, method: 'nakit', amt: 800 }); eq(bal(), 0);
assert.ok(S.partBack(D, I, r, 'x').err); eq(S.reopen(D, r, {}).voided, 2); eq(bal(), -200); eq(r.st, 'hazir');
let v = D.cari.find(s => s.id === r.bills[0]); K.unvoidSlip(D, v.id); assert.ok(S.deliver(D, I, r, { labour: 1000, method: 'acik' }).err, 'çift ücret yazılmaz'); K.voidSlip(D, v.id, 'x');
assert.ok(!S.deliver(D, I, r, { labour: 100, method: 'nakit', amt: 0, refund: 'nakit' }).err, 'kapora ücretten fazla'); eq(bal(), 0);

// garanti: parça stoktan düşer, ücret ve fiş yok
setup(); before = sales(); r = mk({ serial: 'AB1', warr: true, est: 700 }); eq(r.w.sku, 'SAAT'); eq(add(r, { sku: 'PIL', q: 1 }), null); eq(r.parts[0].price, 0);
assert.ok(S.pay(D, I, r, { amt: 5, method: 'nakit' }).err); x = S.deliver(D, I, r, { labour: 0 }); assert.ok(!x.err, x.err); eq(x.total, 0); eq(D.cari.length, 0); eq(I.tot.PIL, 9); eq(bal(), 9000 - 9000); eq(sales(), before);
assert.ok(S.readyText(D, I, r, fmt).includes('ücret yok'));

// iade: parçalar maliyetiyle döner, kapora geri ödenir; bir parça elle iptal edilmişse iki kez dönmez
setup(); const c0 = I.cost.PIL.val; r = mk({}); add(r, { sku: 'PIL', q: 2 }); add(r, { sku: 'PIL', q: 1 }); add(r, { sku: 'SAAT', sn: 'AB2' }); S.pay(D, I, r, { amt: 300, method: 'nakit' });
eq(post([C.makeStorno(D, I, r.parts[1].mv, { reason: 'elle' }).move]), null); eq(S.liveParts(I, r).length, 2);
x = S.giveBack(D, I, r, { refund: 'nakit' }); assert.ok(!x.err, x.err); eq(x.moves.length, 2); eq(r.st, 'kabul', 'yazılmadan durum değişmez'); eq(post(x.moves), null); x.done();
eq(I.tot.PIL, 10); eq(I.cost.PIL.val, c0); assert.ok(I.sn.SAAT.ab2.inStock); eq(bal(), 0); eq(r.st, 'iade'); eq(S.money(D, I, r).rest, 0); assert.ok(S.giveBack(D, I, r, {}).err);
S.reopen(D, r, {}); eq(r.st, 'kabul'); eq(bal(), -300); eq(S.liveParts(I, r).length, 0);

// kapalı dönem
setup(); r = mk({ now: NOW - 50 * DAY }); { const p = S.partMove(D, I, r, { sku: 'PIL', q: 1, now: NOW - 40 * DAY }); eq(post([p.move]), null); r.parts.push(p.part); }
const r3 = mk({ now: NOW - 50 * DAY }); assert.ok(!S.deliver(D, I, r3, { labour: 400, method: 'acik', now: NOW - 40 * DAY }).err);
D.cfg.lockTs = NOW - 30 * DAY; const snap = JSON.stringify(D);
assert.ok(S.reopen(D, r3, {}).err.includes('kapatılmış')); assert.ok(S.deliver(D, I, r, { labour: 10, method: 'nakit', amt: 210, now: NOW - 35 * DAY }).err); assert.ok(S.giveBack(D, I, r, { now: NOW - 35 * DAY }).err);
{ const p = S.partMove(D, I, r, { sku: 'PIL', q: 1, now: NOW - 35 * DAY }); assert.ok(post([p.move])); }
eq(JSON.stringify(D), snap, 'reddedilen işlem veriyi değiştirmez');
x = S.giveBack(D, I, r, {}); eq(post(x.moves), null); x.done(); assert.ok(D.moves[D.moves.length - 1].ts > D.cfg.lockTs, 'parça bugünün tarihiyle döner'); eq(I.tot.PIL, 10);
assert.ok(!S.pay(D, I, r3, { amt: 400, method: 'nakit' }).err, 'kapanan aydaki servisin ödemesi bugün alınır');

// liste ve gecikme
setup(); const a = mk({ due: NOW - 3 * DAY }), b = mk({ due: NOW + DAY, serial: 'ZX-9' }), c = mk({}); eq(S.lateDays(a, NOW), 3); eq(S.list(D, { f: 'geciken', now: NOW }).length, 1);
assert.deepStrictEqual(S.list(D, { now: NOW }).map(q => q.id), [a.id, b.id, c.id]); S.setStatus(a, 'hazir'); eq(S.lateDays(a, NOW), 0); eq(S.list(D, { q: 'isik', now: NOW }).length, 3); eq(S.list(D, { q: 'zx9' }).length, 1); eq(S.counts(D, NOW).hazir, 1);
eq(S.lateDays({ st: 'kabul', due: NOW }, NOW), 0);

// telefon, yedek, eski veri, bozuk veri
eq(S.waPhone('0532 111 22 33'), '905321112233'); eq(S.waPhone('5321112233'), '905321112233'); eq(S.waPhone('+49 151 23456789'), '4915123456789'); eq(S.waPhone('123'), '');
const D2 = C.migrate(JSON.parse(JSON.stringify({ app: 'hmstock', ver: D.ver, D }))); C.repair(D2, []); eq(S.repair(D2, []), 0); assert.deepStrictEqual(D2.servis, D.servis);
const eski = JSON.parse(JSON.stringify(D)); delete eski.servis; assert.deepStrictEqual(C.migrate(eski).servis, []);
D2.servis.push(null, { id: 'a"b', party: 'P1' }, { id: 'ok1', party: 'P1', no: 'SRV-000050', st: '<b>', parts: 'x', photos: [1, 'f1'], est: 'abc' }); const nt = []; eq(S.repair(D2, nt), 2); eq(nt.length, 1);
const o = D2.servis.pop(); eq(o.st, 'kabul'); assert.deepStrictEqual([o.parts, o.photos, o.est, D2.seq.SRV], [[], ['f1'], null, 50]);
console.log('servis: tamam');
