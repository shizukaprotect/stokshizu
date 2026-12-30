// PDF yazısı: Türkçe harfler gömülü yazı tipinde var, genişlik / kısaltma / satır bölme doğru, dosya yapısı sağlam
'use strict';
const assert = require('assert'), zlib = require('zlib'), Y = require('../www/js/pdf-yazi.js'), V = require('../www/js/pdf-yazi-veri.js');
const TR = 'ğĞşŞıİöÖüÜçÇâîû';
assert.strictEqual(Y.clean(TR), TR); assert.ok(Y.can(TR + '₺€−→')); assert.ok(!Y.can('Иван')); assert.strictEqual(Y.clean('И'), '?');
assert.strictEqual(Y.clean('₺1.234,50\u00a0x\n€'), 'TL 1.234,50 x EUR '); assert.strictEqual(Y.clean('g\u0306'), 'ğ');
assert.ok(Y.w('ŞŞ', 10) > Y.w('ıı', 10)); assert.ok(Math.abs(Y.w('ab', 20) - 2 * Y.w('ab', 10)) < 1e-9);
const f = Y.fit('Çok uzun bir ürün adı', 40, 8); assert.ok(f.endsWith('…') && Y.w(f, 8) <= 40); assert.strictEqual(Y.fit('Kısa', 100, 8), 'Kısa');
for (const s of ['Şükrü '.repeat(30), 'Ğ'.repeat(200)]) { const l = Y.wrap(s, 120, 10, 1); assert.ok(l.length > 1 && l.every(x => Y.w(x, 10, 1) <= 120)); assert.strictEqual(l.join('').replace(/\s/g, ''), s.replace(/\s/g, '')); }
V.faces.forEach(x => { const t = zlib.inflateSync(Buffer.from(x.z, 'base64')); assert.strictEqual(t.length, x.len); assert.strictEqual(t.readUInt32BE(0), 0x10000); });
const s = Buffer.from(Y.file([Y.text(10, 10, 9, 'F1', 'Iğdır (a\\b)'), Y.text(1, 1, 9, 'F2', '')], 100, 100)).toString('latin1'), xo = +s.match(/startxref\n(\d+)/)[1];
const r = s.slice(xo).split('\n').filter(x => / n $/.test(x)); assert.strictEqual(r.length, 15); r.forEach((x, i) => assert.ok(s.startsWith((i + 1) + ' 0 obj', +x.slice(0, 10)), 'xref ' + (i + 1)));
console.log('tamam');
