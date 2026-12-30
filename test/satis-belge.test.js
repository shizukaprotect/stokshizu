// Belgeler, KDV ve döviz. Satış fiyatı KDV dahil, alış fiyatı KDV hariçtir.
'use strict';
const { assert, test, dukkan, C, K, GUN } = require('./yardimci/dukkan.js'), B = require('../www/js/borc.js');
const satir = (...l) => l.map(x => ({ sku: 'A', q: x[0], price: x[1], vat: x[2] }));

test('satışta KDV fiyatın içindedir: 3 × 1.200, %20', () => assert.deepEqual(C.docTotals({ kind: 'sale', lines: satir([3, 1200, 20]) }), { gross: 3600, net: 3000, vat: 600, qty: 3 }));
test('alışta ve siparişte KDV fiyatın üstüne eklenir: 2 × 100, %20', () => { for (const kind of ['rcpt', 'po']) assert.deepEqual(C.docTotals({ kind, lines: satir([2, 100, 20]) }), { gross: 240, net: 200, vat: 40, qty: 2 }); });
test('satır başına farklı KDV: %20, %10, %0', () => assert.deepEqual(C.docTotals({ kind: 'sale', lines: satir([1, 120, 20], [1, 110, 10], [1, 100, 0]) }), { gross: 330, net: 300, vat: 30, qty: 3 }));
test('net + KDV her zaman brüte eşittir (kuruşlu tutarlar)', () => { for (let i = 1; i < 400; i++) { const o = C.docTotals({ kind: i % 2 ? 'sale' : 'rcpt', lines: satir([1 + i % 7, i * 3.33, [20, 10, 1][i % 3]]) }); assert.ok(Math.abs(o.net + o.vat - o.gross) < .011, JSON.stringify(o)); } });
test('belge numarası türüne göre artar; bakmak numara harcamaz', () => {
  const D = C.emptyD(); assert.equal(C.peekDocNo(D, 'sale'), 'SAT-000001'); assert.equal(C.peekDocNo(D, 'sale'), 'SAT-000001');
  assert.deepEqual([C.takeDocNo(D, 'sale'), C.takeDocNo(D, 'sale'), C.takeDocNo(D, 'rcpt'), C.takeDocNo(D, 'sret'), C.takeDocNo(D, 'po')], ['SAT-000001', 'SAT-000002', 'MKB-000001', 'IAD-000001', 'SIP-000001']);
});
test('dövizli mal kabul: maliyet kayıt anındaki kurla sabitlenir, yuvarlama birikmez', () => {
  const s = dukkan().urun('A', 0, 0); s.D.cfg.rates.USD = 42.1234; const d = s.belge('rcpt', [['A', 400, 0.33]], { cur: 'USD', fx: 42.1234, party: '' });
  assert.equal(s.maliyet('A').val, 5560.29);                                // 400 × 0,33 × 42,1234 = 5.560,2888
  s.D.cfg.rates.USD = 99; s.yenile(); assert.equal(s.maliyet('A').val, 5560.29); assert.equal(K.docGrossTRY(d), 6672.35);   // ×1,20
});
test('dövizli liste fiyatı: kur varsa çevrilir, yoksa ok:false', () => {
  const s = dukkan().urun('A', 10, 25); s.D.prices.A.cur = 'EUR'; assert.deepEqual(C.listPriceTRY(s.D, 'A'), { buy: 0, sell: 0, ok: false });
  s.D.cfg.rates.EUR = 50; assert.deepEqual(C.listPriceTRY(s.D, 'A'), { buy: 500, sell: 1250, ok: true, fx: 50, cur: 'EUR' });
});
test('sipariş: kısmi teslim, tamamlanma, iptal edilen teslim geri açılır', () => {
  const s = dukkan().urun('A', 100, 240).kisi('T', 'sup'), po = s.belge('po', [['A', 6, 100]], { party: 'T' }), dur = () => { const p = C.poProgress(s.D, s.I, po); return [p.status, p.got, p.open]; };
  assert.deepEqual(dur(), ['open', 0, 6]); assert.equal(s.stok('A'), 0); assert.deepEqual(C.openPoQty(s.D, s.I), { A: 6 });
  s.belge('rcpt', [['A', 2, 100]], { party: 'T', po: po.id }); assert.deepEqual(dur(), ['partial', 2, 4]); s.ileri(); const iki = s.belge('rcpt', [['A', 4, 100]], { party: 'T', po: po.id }); assert.deepEqual(dur(), ['closed', 6, 0]);
  s.ileri(); assert.equal(s.iptal(iki), null); assert.deepEqual(dur(), ['partial', 2, 4]); po.status = 'cancelled'; assert.deepEqual(C.openPoQty(s.D, s.I), {});
});
test('mezat masrafı satırlara dağılır, toplam kuruşu kuruşuna tutar', () => {
  for (const [l, masraf, net] of [[[{ q: 3, price: 1000 }], 100, 2900], [[{ q: 1, price: 999.99 }, { q: 2, price: 333.33 }], 77.77, 1588.88]]) {
    const r = B.applyAuctionFee(l, masraf); assert.equal(r.net, net); assert.equal(C.r2(r.lines.reduce((a, x) => a + x.q * x.price, 0)), net); assert.equal(r.lines[0].hammer, l[0].price); }
  assert.ok(B.applyAuctionFee([{ q: 1, price: 100 }], 100).err); assert.ok(B.applyAuctionFee([{ q: 1, price: 100 }], -1).err);
});
test('barkod: kontrol hanesi, eksik hane önerisi, mağaza içi kod', () => {
  const X = require('../www/js/barcode.js');
  assert.ok(X.isValidGTIN('4006381333931') && X.isValidGTIN('036000291452') && X.isValidGTIN('96385074')); assert.ok(!X.isValidGTIN('4006381333932'));
  assert.equal(X.inspect('400638133393').complete, '4006381333931'); assert.equal(X.encode('4006381333931').modules.length, 95); assert.equal(X.encode('ABC-1').type, 'Code 128');
  let n = 0; const k = X.internal(() => n++ < 3); assert.ok(/^20\d{11}$/.test(k) && X.isValidGTIN(k)); assert.equal(n, 4);
});
