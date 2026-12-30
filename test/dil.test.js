// İngilizce arayüz: sözlük tutarlı, sayılar kaybolmaz, bilinmeyen metne dokunulmaz
'use strict';
const { test, assert } = require('./yardimci/dukkan.js'), W = require('../www/js/dil-en.js'), { cevir } = require('../www/js/dil.js');
test('her satırda sayı yeri aynı adette; HTML yok', () => { for (const k in W) { assert.strictEqual((k.match(/#/g) || []).length, (W[k].match(/#/g) || []).length, k); assert.ok(!/[<>]/.test(W[k]), k); assert.ok(W[k].trim(), k); assert.ok(!/\d/.test(k), 'anahtarda rakam: ' + k); } });
test('metin, sayı, tarih, birleşik satır', () => {
  assert.strictEqual(cevir('Satışı kaydet'), 'Save sale'); assert.strictEqual(cevir('  Kapat\n'), '  Close\n'); assert.strictEqual(cevir('Son 1.250 ay'), 'Last 1.250 months'); assert.strictEqual(cevir('30 Aralık 2026'), '30 December 2026'); assert.strictEqual(cevir('SAT-000001 kaydedildi'), 'SAT-000001 saved');
  assert.strictEqual(cevir('Ara'), 'Search'); assert.strictEqual(cevir('Ara', true), 'Dec');
  assert.strictEqual(cevir('SAAT1 · stok 10 · KDV %20'), 'SAAT1 · stock 10 · VAT %20'); for (const s of ['Ayşe Demir', '1.250,50', '₺', 'constructor', '__proto__']) assert.strictEqual(cevir(s), null, s);
});
