// Garanti belgesi ve bilgi fişi: ay sonu tarihleri, iade / iptal, dövizli ve mezat satışı, PDF yapısı, eski veri
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const C = require('../www/js/core.js'), B = require('../www/js/belge.js');
// Gerçek uygulama kodu denenir: addMonths app.js'ten alınır
const app = fs.readFileSync(path.join(__dirname, '../www/js/app.js'), 'utf8');
const pick = re => { const m = app.match(re); assert.ok(m, 'app.js içinde bulunamadı: ' + re); return m[0]; };
const { addMonths } = new Function(pick(/^const addMonths=.*$/m) + '\nreturn {addMonths}')();
const ts = (y, m, d) => new Date(y, m - 1, d, 12).getTime(), day = t => C.dayKey(+t);
const nf = new Intl.NumberFormat('tr-TR'), F = { fq: n => nf.format(n), date: day, money: (v, c) => new Intl.NumberFormat('tr-TR', { style: 'currency', currency: c }).format(v) };

function shop(warr, serial = true) {
  const D = C.emptyD(); D.items.A = { sku: 'A', model: 'Bosch Matkap', brand: 'Bosch', unit: 'Adet', vat: 20, active: true, serial, warr };
  D.items.K = { sku: 'K', model: 'Kayış', unit: 'Adet', vat: 20, active: true, serial: false }; D.prices.A = { buy: 1000, sell: 2400, cur: 'TRY' };
  D.parties.P1 = { id: 'P1', kind: 'cus', name: 'Işıl Çağrı Şengül', phone: '0532 111 22 33' }; return D;
}
let n = 0;
const push = (D, l) => { l.forEach(m => { m.id = m.id || 'h' + (++n); m.wh = 'MRK'; D.moves.push(m); }); };
const stock = (D, sku, q, t, sn) => push(D, [{ ty: 'in', rs: 'Açılış bakiyesi', sku, q, uc: 1000, ts: t, sn }]);
function sale(D, t, lines, x) { const d = Object.assign({ id: 'D' + (++n), kind: 'sale', no: C.takeDocNo(D, 'sale'), ts: t, party: 'P1', wh: 'MRK', cur: 'TRY', fx: 1, lines, status: 'posted', pay: 'nakit' }, x); D.docs[d.id] = d; push(D, C.docMoves(D, d)); return d; }
const list = (D, d, now) => B.certs(D, C.buildIndex(D), B.saleMoves(D, d.id), addMonths, now || ts(2026, 6, 1));
const one = (D, sn, t) => sale(D, t, [{ sku: 'A', q: 1, price: 2400, vat: 20, sn: [sn] }]);

// 1) ay sonu ve artık yıl
for (const [y, m, d, ay, want] of [[2027, 1, 31, 1, '2027-02-28'], [2028, 1, 31, 1, '2028-02-29'], [2028, 2, 29, 12, '2029-02-28'], [2024, 2, 29, 48, '2028-02-29'], [2026, 8, 31, 6, '2027-02-28'],
  [2026, 12, 31, 24, '2028-12-31'], [2026, 3, 31, 1, '2026-04-30'], [2026, 5, 15, 24, '2028-05-15']]) {
  const D = shop(ay); stock(D, 'A', 1, ts(y - 1, 1, 1), ['S1']); const c = list(D, one(D, 'S1', ts(y, m, d)), ts(y, m, d))[0];
  assert.strictEqual(day(c.end), want, y + '-' + m + '-' + d + ' + ' + ay); assert.ok(c.ok);
}
// 2) iade, yeniden satış, iptal, yeniden stoğa alma
{
  const D = shop(24); stock(D, 'A', 2, ts(2026, 1, 1), ['S1', 'S2']);
  const d1 = sale(D, ts(2026, 2, 1), [{ sku: 'A', q: 2, price: 2400, vat: 20, sn: ['S1', 'S2'] }, { sku: 'K', q: 1, price: 100, vat: 20 }]);
  let l = list(D, d1); assert.deepStrictEqual(l.map(c => [c.no, c.st]), [['GB-000001-1', 'ok'], ['GB-000001-2', 'ok']]);
  let ret = { ty: 'ret', rs: 'Müşteri iadesi', sku: 'A', q: 1, sn: ['s1'], ts: ts(2026, 3, 1) }; const linked = C.linkSaleReturns(D, C.buildIndex(D), [Object.assign({ id: 'r1', wh: 'MRK' }, ret)]); push(D, linked);
  l = list(D, d1); assert.deepStrictEqual(l.map(c => c.st), ['iade', 'ok']); assert.ok(!l[0].ok && l[0].why);
  assert.ok(/1 adet ürün iade/.test(B.receiptModel(D, C.buildIndex(D), d1, F).ret));
  const d2 = one(D, 'S1', ts(2026, 4, 1)); assert.deepStrictEqual([list(D, d1)[0].st, list(D, d2)[0].st, day(list(D, d2)[0].end)], ['iade', 'ok', '2028-04-01']);
  const I = C.buildIndex(D), s = C.makeStorno(D, I, B.saleMoves(D, d2.id)[0].id, { now: ts(2026, 4, 2) }); assert.ok(!s.err, s.err); push(D, [s.move]); d2.status = 'void';
  assert.strictEqual(list(D, d2)[0].st, 'iptal'); assert.strictEqual(list(D, d1)[0].st, 'iade');
  assert.ok(/İPTAL/.test(B.receiptModel(D, C.buildIndex(D), d2, F).bad));
  // müşteriden geri satın alındı: satış kaydı durur ama ürün bizde
  push(D, [{ ty: 'in', rs: 'Tedarikçiden mal kabul', sku: 'A', q: 1, sn: ['S2'], uc: 900, ts: ts(2026, 5, 1) }]); assert.strictEqual(list(D, d1)[1].st, 'stokta');
}
// 3) seri takipsiz ürün, garantisiz ürün, süresi bitmiş
{
  const D = shop(12, false); stock(D, 'A', 5, ts(2025, 1, 1)); const d = sale(D, ts(2025, 2, 1), [{ sku: 'A', q: 2, price: 10, vat: 20 }]);
  let c = list(D, d)[0]; assert.deepStrictEqual([c.q, c.ok, c.over, c.sn], [2, true, true, '']);
  { const m = B.certModel(D, c, F); assert.ok(m.qr.endsWith('Ürün kodu: A') && m.rows.some(r => r[0] === 'Ürün kodu') && !m.rows.some(r => r[0] === 'Seri no') && m.rows.some(r => r[0] === 'Adet' && r[1] === '2')); }
  push(D, [{ ty: 'ret', rs: 'Müşteri iadesi', sku: 'A', q: 1, os: c.mv.id, ts: ts(2025, 3, 1) }]); assert.strictEqual(list(D, d)[0].q, 1);
  push(D, [{ ty: 'ret', rs: 'Müşteri iadesi', sku: 'A', q: 1, os: c.mv.id, ts: ts(2025, 3, 2) }]); assert.strictEqual(list(D, d)[0].st, 'iade');
  const E = shop(0); stock(E, 'A', 1, ts(2026, 1, 1), ['S1']); assert.strictEqual(list(E, one(E, 'S1', ts(2026, 2, 1)))[0].st, 'suresiz');
}
// 4) verilen belgenin süresi sabit; yedekten geçince kalır; bozuk kayıt ayıklanır; eski veri açılır
{
  let D = shop(24); stock(D, 'A', 1, ts(2026, 1, 1), ['İ-1']); const d = one(D, 'İ-1', ts(2026, 2, 1)); let c = list(D, d)[0];
  D.garanti[c.key] = { no: c.no, ay: 24, ts: 5 }; D.items.A.warr = 6; D.cfg.belgeAdres = 'Çarşı 5'; D.garanti['x'] = 1; D.garanti['y|z'] = { no: 3, ay: 1 };
  D = C.migrate(JSON.parse(JSON.stringify(D))); assert.strictEqual(B.repair(D), 2); c = list(D, d)[0];
  assert.deepStrictEqual([c.ay, c.warr, c.given, day(c.end), D.cfg.belgeAdres], [24, 6, 5, '2028-02-01', 'Çarşı 5']);
  const old = C.emptyD(); delete old.garanti; ['belgeAdres', 'belgeTel', 'belgeNot', 'garantiMetin', 'garantiOnay'].forEach(k => delete old.cfg[k]);
  const M = C.migrate(JSON.parse(JSON.stringify(old))); assert.strictEqual(B.repair(M), 0); assert.deepStrictEqual([M.garanti, M.cfg.belgeAdres, M.cfg.garantiOnay], [{}, '', false]);
  M.garanti = [1]; M.cfg.belgeTel = { a: 1 }; M.cfg.garantiOnay = 'evet'; B.repair(M); assert.deepStrictEqual([M.garanti, M.cfg.belgeTel, M.cfg.garantiOnay], [{}, '', false]);
}
// 5) fiş tutarları: KDV, döviz, mezat (müşteri çekiç bedelini görür)
{
  const D = shop(24); stock(D, 'A', 9, ts(2026, 1, 1), ['a', 'b', 'c']); const I = () => C.buildIndex(D);
  let m = B.receiptModel(D, I(), one(D, 'a', ts(2026, 2, 1)), F); const tot = (m, k) => m.tot.find(x => x[0] === k)[1];
  assert.strictEqual(tot(m, 'Toplam'), F.money(2400, 'TRY')); assert.strictEqual(tot(m, 'KDV'), F.money(400, 'TRY')); assert.strictEqual(m.legal, 'Bilgi fişidir, mali değeri yoktur');
  m = B.receiptModel(D, I(), sale(D, ts(2026, 2, 2), [{ sku: 'A', q: 1, price: 150.5, vat: 0, sn: ['b'] }], { cur: 'EUR', fx: 50 }), F);
  assert.strictEqual(tot(m, 'Toplam'), F.money(150.5, 'EUR')); assert.strictEqual(tot(m, 'TL karşılığı'), F.money(7525, 'TRY')); assert.ok(!m.tot.some(x => x[0] === 'KDV'));
  m = B.receiptModel(D, I(), sale(D, ts(2026, 2, 3), [{ sku: 'A', q: 1, price: 900, hammer: 1000, vat: 0, sn: ['c'] }], { chan: 'mezat', auction: { fee: 100, gross: 1000 } }), F);
  assert.strictEqual(tot(m, 'Toplam'), F.money(1000, 'TRY')); assert.ok(!JSON.stringify(m).includes('900'), 'mezat masrafı müşteriye görünüyor');
}
// 6) yerleşim: hiçbir yazı sayfa dışına taşmaz; PDF çapraz başvurusu doğru
{
  const D = shop(24); D.items.A.model = 'Çok Uzun Şahane İğneli Kronograf Model Adı '.repeat(4) + 'X'.repeat(120); stock(D, 'A', 200, ts(2026, 1, 1), Array.from({ length: 60 }, (_, i) => 'SN' + i));
  D.parties.P1.name = 'Abdurrahmangazioğulları Müşerref Şükufe Nilgün '.repeat(3); D.cfg.garantiMetin = (B.KOSUL + '\n').repeat(12); D.cfg.belgeNot = 'Teşekkürler';
  const d = sale(D, ts(2026, 2, 1), [{ sku: 'A', q: 60, price: 1234567.89, vat: 20, sn: Array.from({ length: 60 }, (_, i) => 'SN' + i) }].concat(Array.from({ length: 70 }, () => ({ sku: 'K', q: 3, price: 99.9, vat: 20 }))));
  const w = (s, z, b) => [...s].length * z * (b ? .6 : .52), I = C.buildIndex(D);
  for (const m of [B.certModel(D, list(D, d)[0], F), B.receiptModel(D, I, d, F)]) for (const [W, H, M] of [[595.28, 841.89, 48], [400, Infinity, 22]]) {
    const L = B.layout(m, { W, H, M, w }); if (isFinite(H)) assert.ok(L.pages.length > 1);
    for (const p of L.pages) for (const o of p) { const r = o.x + (o.k === 't' ? w(o.s, o.z, o.b) : o.w); assert.ok(o.x >= -.01 && r <= W + .01, 'taşıyor: ' + o.s); if (o.k === 't') assert.ok(r <= W - M + .5, 'kenar boşluğuna taşıyor: ' + o.s); assert.ok((o.y + (o.h || 0)) <= L.h, 'alta taşıyor'); }
  }
  for (const k of [1, 3]) {
    const s = Buffer.from(B.pdfFile(Array.from({ length: k }, () => ({ w: 2, h: 2, bin: new Uint8Array([255, 216, 0, 255, 217]) })), 595.28, 841.89)).toString('latin1'), xo = +s.match(/startxref\n(\d+)/)[1];
    assert.strictEqual(s.slice(xo, xo + 4), 'xref'); const r = s.slice(xo).split('\n').filter(x => / n $/.test(x)); assert.strictEqual(r.length, 2 + 3 * k); r.forEach((x, i) => assert.ok(s.startsWith((i + 1) + ' 0 obj', +x.slice(0, 10)), 'xref ' + (i + 1)));
  }
  assert.ok(B.canText({ a: 'ĞÜŞİÖÇ ₺ € “x” —' })); assert.ok(!B.canText({ a: 'Иван' }));
  const q = B.qrRuns('GB-000001-1\nSeri: ŞĞ-1'); assert.ok(q.n >= 25 && q.runs.length > 50);
}
console.log('tamam');
