// Fiş yazıcısı: satırlar kâğıda sığar, yazıcıya giden baytlar doğru sırada
'use strict';
const { test, assert } = require('./yardimci/dukkan.js'), Y = require('../www/js/yazici.js');
const w = (s, z) => [...s].length * z * .55, m = { shop: { name: 'Çok Uzun Adlı Bir Dükkân Ticaret Limited Şirketi', addr: 'Adres', tel: '0212', note: 'Teşekkürler' }, title: 'SATIŞ BİLGİ FİŞİ', rows: [['Belge no', 'SAT-000001'], ['Müşteri', 'Uzun İsimli Bir Müşteri Adı Soyadı Hanımefendi']], lines: [{ t: 'Çok uzun ürün adı '.repeat(6), d: '1.000 × 125.000,00 ₺', r: '125.000.000,00 ₺', sn: 'Seri: A1' }], tot: [['Toplam', '125.000.000,00 ₺', 1]], legal: 'Bilgi fişidir, mali değeri yoktur' };
test('58 ve 80 mm: hiçbir yazı kâğıttan taşmaz, mali değer uyarısı vardır', () => { for (const W of [384, 576]) { const L = Y.layout(m, { W, w }); for (const p of L.ops) if (p.s) assert.ok(p.x >= 0 && p.x + w(p.s, p.z) <= W + 1, W + ': ' + p.s); assert.ok(L.ops.map(p => p.s).join(' ').includes('mali değeri yoktur')); assert.ok(L.h > 200); } });
test('ESC/POS: başlangıç, 128 satırlık şeritler, besleme ve kesme', () => {
  const b = Y.escpos(384, 130, (x, y) => x === 0 && y === 0, true); assert.deepEqual([...b.slice(0, 11)], [27, 64, 29, 118, 48, 0, 48, 0, 128, 0, 128]); const i2 = 2 + 8 + 48 * 128; assert.deepEqual([...b.slice(i2, i2 + 8)], [29, 118, 48, 0, 48, 0, 2, 0]); assert.deepEqual([...b.slice(-7)], [27, 100, 4, 29, 86, 66, 0]); assert.strictEqual(b.length, 2 + 16 + 48 * 130 + 7);
});
