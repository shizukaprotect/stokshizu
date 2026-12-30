// Kendi stok raporumuzu yeniden içe aktarma modeli yeniden adlandırmaz (A11-3); app.js'teki gerçek işlevler çalıştırılır
'use strict';
const A = require('assert'), fs = require('fs'), path = require('path'), C = require('../www/js/core.js');
const src = fs.readFileSync(path.join(__dirname, '../www/js/app.js'), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); A.ok(i >= 0 && j > i, a); return src.slice(i, j); };
const code = ['const norm=', 'const pnum=', 'const vtxt=', 'const label='].map(k => cut(k, '\n')).join('\n') + cut('function tblStock()', 'function tblPL()') + cut('const FIELD_ALIAS=', 'async function readFile(') +
  '\nreturn {tblStock,parseImport}';
const D = C.emptyD(); const add = (sku, o) => { D.items[sku] = Object.assign({ sku, unit: 'Adet', vat: 20, active: true, serial: false }, o); D.prices[sku] = { buy: 1, sell: 2, cur: 'TRY' }; };
add('A', { model: 'Presage', renk: 'mavi', beden: '40 mm', brand: 'Seiko' }); add('B', { model: 'F-91W' }); add('C', { model: 'Tank — Must', renk: 'siyah' });
D.moves = ['A', 'B', 'C'].map((s, i) => ({ id: s, ts: 1.7e12 + i, ty: 'in', sku: s, wh: 'MRK', q: 3, uc: 100 }));
const make = (D, IDX) => new Function('D', 'IDX', 'C', 'SSCore', 'lc', 'r2', 'CURS', 'WH', 'active', code)(D, IDX, C, C, C.lc, C.r2, C.CURS, () => C.MAIN_WH, () => IDX.list);
const F = make(D, C.buildIndex(D)), t = F.tblStock(), obj = (h, rows) => rows.map(r => Object.fromEntries(h.map((k, i) => [k, r[i]])));
A.ok(t.head.includes('Renk')); A.strictEqual(t.head.length, t.w.length);
const same = p => { A.deepStrictEqual(p.err, []); for (const r of p.ok) { const x = D.items[r.sku]; A.strictEqual(r.model, x.model); A.ok(!r.renk || r.renk === x.renk); A.deepStrictEqual(r.qty, { MRK: 3 }); } A.strictEqual(p.ok.length, 3); };
same(F.parseImport(obj(t.head, t.rows)));
// Yayım öncesi sürümlerin raporu: Ürün = "model — renk · ölçü"
const H = ['SKU', 'Barkod', 'Ürün', 'Marka', 'Kategori', 'Stok', 'Ort. maliyet', 'Stok değeri', 'Liste satış (TL)', 'Satış değeri'], old = [['A', '', 'Presage — mavi · 40 mm', 'Seiko', '', 3, 1, 3, 2, 6], ['B', '', 'F-91W', '', '', 3, 1, 3, 2, 6], ['C', '', 'Tank — Must — siyah', '', '', 3, 1, 3, 2, 6]];
same(F.parseImport(obj(H, old)));
D.items.A.renk = 'lacivert'; A.strictEqual(F.parseImport(obj(H, old)).ok[0].model, 'Presage', 'rapordan sonra rengi değişmiş ürün');
// başka telefona (boş veri) aktarım: ayrılır
const E0 = C.emptyD(), N = make(E0, C.buildIndex(E0)).parseImport(obj(H, old)).ok.map(r => [r.model, r.renk, r.beden]); A.deepStrictEqual(N, [['Presage', 'mavi', '40 mm'], ['F-91W', '', ''], ['Tank — Must', 'siyah', '']]);
// başka bir listede tireli ad bilerek değiştirilebilir
A.strictEqual(F.parseImport([{ SKU: 'B', 'Ürün': 'F-91W — yeni' }]).ok[0].model, 'F-91W — yeni');
// seri takipli ürün: stok aynıysa hata değil, farklıysa reddedilir
D.items.B.serial = true; A.strictEqual(F.parseImport(obj(t.head, t.rows)).bad, 0); A.strictEqual(F.parseImport([{ SKU: 'B', 'Ürün': 'F-91W', Stok: 4 }]).bad, 1);
console.log('tamam');
