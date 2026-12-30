// "Kaydedildi" yalnız yazım bitince söylenir (A04-5)
'use strict';
const A = require('assert'), K = require('../www/js/kayit.js'), w = ms => new Promise(r => setTimeout(r, ms));
let S = { dirty: false, chg: 0 }, out = []; K.init({ state: () => S, show: m => out.push(m) });
const toast = m => { if (!K.hold(m, () => out.push(m))) out.push(m); };
for (const m of ['SAT-000001 kaydedildi · 200 ₺ kâr', 'Ürün eklendi: A', 'Cari kaydedildi', 'SAT-1 iptal edildi', 'Geri alındı', '3 ürün içe aktarıldı', 'Yedek geri yüklendi', 'Gün kapatıldı', 'Kaydedildi']) A.ok(K.claims(m), m);
for (const m of ['Seri X stokta değil.', 'Dosya kaydedilemedi: yer yok', 'Son işleminiz kaydedilmedi; lütfen tekrarlayın.', 'İptal nedeni yazın.', 'Bu seri zaten fişte.']) A.ok(!K.claims(m), m);
(async () => {
  toast('Kaydedildi'); await w(1); A.deepStrictEqual(out, ['Kaydedildi'], 'bekleyen yazım yoksa hemen'); out = [];
  toast('Satış kaydedildi'); S = { dirty: true, chg: 5 }; await w(5); A.deepStrictEqual(out, [], 'yazılmadan söylenmez (toast, değişiklikten önce çağrılsa da)');
  toast('Seri stokta değil.'); A.deepStrictEqual(out, ['Seri stokta değil.'], 'uyarı beklemez'); out = [];
  K.done(4, { ok: true }); A.deepStrictEqual(out, [], 'eski yazım bu satışı içermez'); await w(230); A.deepStrictEqual(out, ['Kaydediliyor…']);
  K.done(5, { ok: true }); A.deepStrictEqual(out, ['Kaydediliyor…', 'Satış kaydedildi']); out = [];
  S.chg = 6; let bad = 0; toast('Satış kaydedildi'); K.after(() => A.fail(), () => bad++); await w(1); K.done(6, { ok: false, err: 'x' }); A.strictEqual(out.length, 1); A.match(out[0], /KAYDEDİLEMEDİ/); A.strictEqual(bad, 1);
  out = []; toast('Satış kaydedildi'); await w(1); K.done(6, { ok: false, conflict: true }); await w(230); A.deepStrictEqual(out, [], 'çakışmada app.js kendi metnini gösterir');
  console.log('tamam');
})();
