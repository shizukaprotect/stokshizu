// Parolalı yedek: gidiş dönüş, yanlış parola, kurcalanmış ve eksik dosya
'use strict';
const { test, assert } = require('./yardimci/dukkan.js'), F = require('../www/js/sifre.js');
const bytes = async b => new Uint8Array(await b.arrayBuffer()), kod = async p => { try { await p; } catch (e) { return e.kod; } return 'açıldı'; };
let a; test('hazırlık', async () => { a = await F.anahtar('dükkân-Parolam 1', undefined, 1000); });
test('her boyda açılır, içerik düz görünmez', async () => {
  for (const n of [0, 1, F.PARCA - 1, F.PARCA, F.PARCA + 1, 2 * F.PARCA + 7]) {
    const u = new Uint8Array(n); for (let i = 0; i < n; i += 97) u[i] = i; const s = await F.kilitle(new Blob([u]), a), o = await bytes(await F.ac(s, a)); assert.ok(Buffer.from(o).equals(Buffer.from(u)), String(n));
  }
  const s = await (await F.kilitle(new Blob(['{"app":"hmstock","gizli":"Ayşe Demir"}']), a)).text(); assert.ok(!/Ayşe|hmstock/.test(s));
});
test('parolayla açılır; yanlış parola ayrı söylenir', async () => {
  const s = await F.kilitle(new Blob(['selam']), a); assert.strictEqual(await (await F.parolaIle(s, 'dükkân-Parolam 1')).text(), 'selam');
  assert.strictEqual(await (await F.parolaIle(s, 'dükkân-Parolam 1'.normalize('NFD'))).text(), 'selam', 'Türkçe harfin yazılış biçimi fark etmez');
  assert.strictEqual(await kod(F.parolaIle(s, 'baska parola')), 'parola');
});
test('kurcalanan, kısalan ve sırası değişen dosya açılmaz', async () => {
  const s = await bytes(await F.kilitle(new Blob([new Uint8Array(2 * F.PARCA + 5)]), a)), bas = s.length - (2 * F.PARCA + 5 + 48), P = F.PARCA + 16;
  const son = s.slice(); son[son.length - 1] ^= 1; assert.strictEqual(await kod(F.ac(new Blob([son]), a)), 'bozuk');
  assert.strictEqual(await kod(F.ac(new Blob([s.subarray(0, s.length - 21)]), a)), 'bozuk');
  assert.notStrictEqual(await kod(F.ac(new Blob([s.subarray(0, bas), s.subarray(bas + P, bas + 2 * P), s.subarray(bas, bas + P), s.subarray(bas + 2 * P)]), a)), 'açıldı');
  assert.strictEqual(await F.baslik(new Blob(['{"app":"hmstock"}'])), null, 'eski şifresiz yedek tanınır');
});
test('aynı veri iki kez aynı görünmez; zayıf parola istenmez', async () => {
  const [x, y] = [await bytes(await F.kilitle(new Blob(['aynı']), a)), await bytes(await F.kilitle(new Blob(['aynı']), a))]; assert.ok(!Buffer.from(x).equals(Buffer.from(y)));
  assert.match(F.denetle('kısa', 'kısa'), /en az/); assert.match(F.denetle('12345678', '12345678'), /kolay/); assert.match(F.denetle('uzunparola', 'uzunparolb'), /aynı değil/); assert.strictEqual(F.denetle('uzunparola', 'uzunparola'), '');
});
