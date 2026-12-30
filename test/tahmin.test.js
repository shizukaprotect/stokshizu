// Az satış geçmişi olan ürüne "Acil" denmez; yeterli geçmişte uyarı eskisi gibidir
'use strict';
const { test, assert, dukkan, C, K, GUN } = require('./yardimci/dukkan.js'), I = require('../www/js/insight.js');
const kart = (gun, satis) => {
  const s = dukkan(); s.urun('A', 10, 20); s.now -= gun * GUN; s.yenile(); assert.ok(!s.yaz({ ty: 'in', sku: 'A', q: 40, uc: 10 }));
  for (let i = 0; i < gun; i++) { s.ileri(GUN); if (i >= gun - satis) assert.ok(!s.yaz({ ty: 'out', sku: 'A', q: 30 / satis, up: 20, rs: 'Satış' })); }
  return I.insights(C, s.D, s.I, s.now, K).cards.find(c => c.key === 'stockout:A');
};
test('bir günlük satıştan acil çıkmaz', () => { const c = kart(1, 1); assert.strictEqual(c.lvl, 'bilgi'); assert.match(c.text, /kesin değil/); });
test('iki haftadan uzun geçmişte uyarı kalır', () => { assert.strictEqual(kart(20, 15).lvl, 'kritik'); });
