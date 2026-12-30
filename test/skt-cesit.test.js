// Son kullanma tarihi ve beden/renk çeşitleri
'use strict';
const { test, assert, dukkan, C, GUN } = require('./yardimci/dukkan.js'), S = require('../www/js/skt.js'), V = require('../www/js/cesit.js'), H = require('../www/js/hatirlat.js');
test('önce tarihi yakın olan satılır; kalan partiler stokla tutar', () => {
  const s = dukkan(); s.urun('SÜT', 10, 20, { skt: true }); s.yaz({ ty: 'in', sku: 'SÜT', q: 15, uc: 10 }); S.add(s.D, { sku: 'SÜT', day: '2027-01-05', q: 10 }); S.add(s.D, { sku: 'SÜT', day: '2027-03-01', q: 5 });
  const L = () => S.lots(s.D, s.I).map(x => [x.day, x.left]); assert.deepEqual(L(), [['2027-01-05', 10], ['2027-03-01', 5]]); s.ileri(); s.yaz({ ty: 'out', sku: 'SÜT', q: 8, up: 20, rs: 'Satış' }); assert.deepEqual(L(), [['2027-01-05', 2], ['2027-03-01', 5]]); s.ileri(); s.yaz({ ty: 'out', sku: 'SÜT', q: 4, up: 20, rs: 'Satış' }); assert.deepEqual(L(), [['2027-03-01', 3]]);
  assert.match(S.add(s.D, { sku: 'SÜT', day: '2027-02-31', q: 1 }).err, /tarih/);
});
test('hatırlatma ayarlanan günden önce çıkmaz; iptal edilen mal kabulün partisi sayılmaz', () => {
  const s = dukkan(); s.urun('A', 10, 20, { skt: true }); s.kisi('T', 'sup'); const d = s.belge('rcpt', [['A', 5, 10]], { party: 'T' }); S.add(s.D, { sku: 'A', day: '2027-01-29', q: 5, doc: d.id });
  const n = k => H.today(H.collect(s.D, s.I, { now: s.now + k * GUN }).filter(i => i.src === 'skt'), s.now + k * GUN).list.length; assert.deepEqual([n(10), n(21), n(60)], [0, 1, 1]); s.D.cfg.sktGun = 60; assert.strictEqual(n(0), 1); s.ileri(); assert.strictEqual(s.iptal(d), null); assert.strictEqual(S.lots(s.D, s.I).length, 0);
});
test('beden aralığı ve listesi', () => { assert.deepEqual(V.parse('36-39, 41'), ['36', '37', '38', '39', '41']); assert.deepEqual(V.parse(' S, m ;S'), ['S', 'm']); assert.deepEqual(V.parse('44-36'), ['44-36']); });
test('çeşitler ayrı stok kodu alır, var olan atlanır, çakışan kod numaralanır', () => {
  const s = dukkan(); s.urun('TSHIRT', 50, 100, { beden: 'S', renk: 'Siyah', cat: 'Giyim' }); s.urun('TSHIRT-BEYAZ-M', 1, 2); let p = V.plan(s.D, s.I, 'TSHIRT', ['S', 'M'], ['Siyah', 'Beyaz']); assert.deepEqual(p.list.map(x => x.sku), ['TSHIRT-SIYAH-M', 'TSHIRT-BEYAZ-S', 'TSHIRT-BEYAZ-M-2']);
  V.create(s.D, 'TSHIRT', p.list); s.yenile(); assert.strictEqual(V.group(s.D, 'TSHIRT-SIYAH-M').length, 4); assert.deepEqual([s.D.items['TSHIRT-SIYAH-M'].cat, s.D.items['TSHIRT-SIYAH-M'].barcode, s.D.prices['TSHIRT-BEYAZ-S'].sell], ['Giyim', '', 100]); s.D.prices['TSHIRT-BEYAZ-S'].sell = 5; assert.strictEqual(s.D.prices.TSHIRT.sell, 100, 'fiyat nesnesi paylaşılmaz');
  assert.match(V.plan(s.D, s.I, 'TSHIRT', ['s', 'M'], ['siyah']).err, /zaten/); const r = V.rows(s.I.list); assert.strictEqual(r.filter(x => x.g).length, 1); assert.strictEqual(r.filter(x => x.it).length, 1); assert.ok(C.repair(JSON.parse(JSON.stringify(s.D)), []).fixed === 0);
});
