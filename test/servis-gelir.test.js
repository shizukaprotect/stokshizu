// Net kârda ayrı "Servis geliri" satırı: KDV hariç ücret − parça maliyeti, ürün satışlarına karışmaz
'use strict';
const A = require('assert'), C = require('../www/js/core.js'), K = require('../www/js/cari.js'), S = require('../www/js/servis.js'), G = require('../www/js/kasa.js');
const now = Date.now(), ym = C.ymKey(now), D = C.emptyD(); let I;
D.items.PIL = { sku: 'PIL', model: 'Pil', unit: 'Adet', vat: 10, serial: false }; D.prices.PIL = { buy: 50, sell: 110, cur: 'TRY' }; D.parties.P = { id: 'P', kind: 'cus', name: 'A' };
const post = l => { A.strictEqual(C.validateMoves(D, I = C.buildIndex(D), l), null); l.forEach(m => C.stampMove(D, I, m)); D.moves.push(...l); I = C.buildIndex(D); };
post([{ id: 'a', ty: 'in', rs: 'Tedarikçiden mal kabul', sku: 'PIL', wh: 'MRK', q: 9, uc: 50, ts: now - 5000 }]); post([{ id: 'b', ty: 'out', rs: 'Satış', sku: 'PIL', wh: 'MRK', q: 1, up: 110, ts: now - 4000 }]);
const rows = () => C.profitByMonth(D, I, 1, Date.now()), r0 = JSON.stringify(rows());
const fix = (warr, labour) => { const r = S.create(D, I, { party: 'P', model: 'X', complaint: 'y', warr }).rec, p = S.partMove(D, I, r, { sku: 'PIL', q: 2, price: warr ? 0 : 110 }); post([p.move]); r.parts.push(p.part); const d = S.deliver(D, I, r, { labour, method: 'acik' }); A.ok(!d.err, d.err); return r; };
const inc = () => S.income(D, I, C.monthStart(ym), C.monthEnd(ym)), r = fix(false, 1200);
A.deepStrictEqual(inc(), { n: 1, fee: 1420, cost: 100, net: 1200, profit: 1100 }, 'işçilik %20, parça %10');
A.strictEqual(JSON.stringify(rows()), r0, 'ürün satış rakamı değişmez');
D.gider.push({ id: 'g', cat: 'kira', amt: 300, vat: 0, ts: now, status: 'posted' });
const m = G.netMonths(D, rows(), y => (y === ym ? inc().profit : 0))[0]; A.deepStrictEqual(m, { ym, brut: 50, gider: 300, servis: 1100, net: 850 });
A.strictEqual(G.netMonths(D, rows())[0].net, -250, 'servis verilmezse eski hesap');
fix(true, 0); A.strictEqual(inc().profit, 1000, 'garantide parça maliyeti düşer');
A.ok(!S.reopen(D, r, {}).err); A.strictEqual(inc().profit, -100, 'geri alınan teslim sayılmaz');
console.log('tamam');
