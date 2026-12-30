// Rapor ve öneri rakamları. Her beklenen değer elle hesaplanmıştır.
'use strict';
const { assert, test, dukkan, t, C, K, GUN, SAAT } = require('./yardimci/dukkan.js'), B = require('../www/js/borc.js'), I = require('../www/js/insight.js');
const NOW = t(2026, 12, 15, 12);
/** Her gün saat 11'de `adet` satan dükkân; gun kadar geriye gider. */
function duzenli(gun, adet, giris) { const s = dukkan(NOW).urun('A', 100, 240, { min: 2 }); s.yaz({ ty: 'in', sku: 'A', q: giris, uc: 100, rs: 'Diğer', ts: NOW - gun * GUN }); const l = []; for (let i = gun - 1; i >= 0; i--) l.push({ ty: 'out', sku: 'A', q: typeof adet === 'function' ? adet(i) : adet, up: 240, rs: 'Satış', ts: NOW - i * GUN - SAAT }); assert.equal(s.yaz(l), null); return s; }

test('ay kârı, günlük seri ve ay kadranı aynı rakamı verir', () => {
  const s = dukkan(t(2026, 11, 1, 10)).urun('A', 100, 360); s.belge('rcpt', [['A', 10, 100]]); s.ileri(); s.belge('rcpt', [['A', 10, 200]]); s.now = t(2026, 11, 10, 10); s.yenile(); s.belge('sale', [['A', 4, 360]]); s.now = t(2026, 12, 2, 10); s.yenile(); s.belge('sret', [['A', 1, 360]]);
  s.ileri(); s.belge('sale', [['A', 2, 360]]); s.ileri(); const v = s.belge('sale', [['A', 5, 360]]); s.ileri(); assert.equal(s.iptal(v), null); s.now = NOW; s.yenile();
  const [kas, ara] = C.profitByMonth(s.D, s.I, 2, NOW), al = r => [r.gross, r.net, r.cogs, r.profit, r.qty]; assert.deepEqual(al(kas), [1080, 900, 450, 450, 3]); assert.deepEqual(al(ara), [720, 600, 300, 300, 2]); assert.equal(kas.margin, 50);
  const k = C.monthDaily(s.D, s.I, '2026-12', NOW); assert.deepEqual([k.total, k.profit, k.best, k.elapsed, k.projection, k.prev], [720, 300, { d: 2, gross: 720 }, 15, 1488, 1080]);
  assert.equal(C.revenueDaily(s.D, s.I, 15, NOW).reduce((a, x) => a + x.v, 0), 720); assert.equal(s.toplam(t(2026, 12, 1), NOW).gross, 720);
});
test('ABC: tek başına %80’i geçen ilk ürün A, satmayan C', () => {
  const s = dukkan(NOW); [['A', 900], ['B', 60], ['X', 40], ['Y', 0]].forEach(([k, p]) => { s.urun(k, 1, 1, { vat: 0 }); s.belge('rcpt', [[k, 5, 1]]); if (p) s.belge('sale', [[k, 1, p, , 0]]); }); s.ileri();
  const a = C.abc(s.D, s.I, 30, s.now); assert.deepEqual(a.rows.map(r => [r.it.sku, r.cls, r.share]), [['A', 'A', 90], ['B', 'C', 6], ['X', 'C', 4], ['Y', 'C', 0]]);   // B'de birikim %96, sınır %95
  assert.equal(a.total, 1000);
});
test('stok yaşı: kalan mal en yeni girişlerden; seride gerçek giriş günü', () => {
  const s = dukkan(NOW).urun('A', 10, 20).urun('S', 10, 20, { serial: true }); const g = (sku, q, gun, sn) => s.yaz({ ty: 'in', sku, q, sn, rs: 'Diğer', uc: 10, ts: NOW - gun * GUN }); g('A', 5, 200); g('A', 3, 40); g('A', 2, 5); s.belge('sale', [['A', 4, 20]]); g('S', 1, 100, ['e']); g('S', 1, 10, ['y']); s.belge('sale', [['S', 1, 20, ['y']]]);
  const r = Object.fromEntries(C.aging(s.D, s.I, NOW).rows.map(x => [x.it.sku, x])); assert.deepEqual(r.A.buckets, [2, 3, 0, 1, 0]); assert.equal(r.A.maxAge, 200); assert.equal(r.A.avgAge, 55); assert.deepEqual(r.S.buckets, [0, 0, 1, 0, 0]);
});
test('ölü stok: bugün gelen mal girmez, 181 gün bekleyen girer', () => {
  const s = dukkan(NOW).urun('Y', 100, 240).urun('E', 100, 240); s.belge('rcpt', [['Y', 2, 100]]); s.yaz({ ty: 'in', sku: 'E', q: 3, uc: 100, rs: 'Diğer', ts: NOW - 181 * GUN });
  assert.deepEqual(C.deadStock(s.D, s.I, 180, NOW).map(r => [r.it.sku, r.val, r.idle]), [['E', 300, 181]]); assert.deepEqual(B.idleMoney(C, s.D, s.I, 1000, NOW, 90).rows.map(r => [r.it.sku, r.minPrice]), [['E', 120]]); assert.equal(B.idleMoney(C, s.D, s.I, 1000, NOW, 90).pct, .3);
});
test('yeni ürünün hızı 90 güne değil satıldığı süreye bölünür', () => {
  const s = duzenli(20, 2, 46); assert.deepEqual(C.coverage(s.D, s.I, NOW).map(r => [r.stock, r.daily, r.days, r.level]), [[6, 2, 3, 'kritik']]);
  const [r] = C.reorder(s.D, s.I, NOW); assert.deepEqual([r.daily, r.rop, r.sug], [2, 30, 84]);                // 2×14+2; 30+2×30−6
  const f = I.forecast(C, s.D, s.I, NOW).items.A; assert.ok(Math.abs(f.rate - 2) < .11, 'hız ' + f.rate); assert.ok(f.left >= 3 && f.left <= 4);
});
test('sabit satışta son 30 = önceki 30 gün; hızlanınca kart çıkar', () => {
  const s = duzenli(80, 2, 900), f = I.forecast(C, s.D, s.I, NOW).items.A; assert.deepEqual([f.sold30, f.prev30], [60, 60]); assert.ok(!I.insights(C, s.D, s.I, NOW, K).cards.some(c => /^(up|down):/.test(c.key)));
  const h = duzenli(80, i => i < 30 ? 4 : 2, 900); assert.ok(I.insights(C, h.D, h.I, NOW, K).cards.some(c => c.key === 'up:A'));
});
test('hafta günü ortalaması görülen hafta sayısına bölünür', () => { const s = duzenli(28, 1, 99), w = I.weekday(C, s.D, s.I, NOW); assert.deepEqual(w.avg, Array(7).fill(240)); assert.ok(w.enough); });
test('devir hızı: 90 günde SMM 200, stok 100 → yılda 8,11 kez, 45 günlük mal', () => { const s = dukkan(NOW).urun('A', 100, 240); s.yaz({ ty: 'in', sku: 'A', q: 3, rs: 'Diğer', ts: NOW - 50 * GUN }); s.belge('sale', [['A', 2, 240]]); const r = C.turnover(s.D, s.I, 90, NOW); assert.deepEqual([r.cogs, r.val, r.turns, r.dos], [200, 100, 8.11, 45]); });
test('öneri kartları: zararına satış, maliyet altı fiyat, geciken alacak ve taksit; iptal edilen satış uyarı vermez', () => {
  const s = dukkan(NOW).urun('Z', 1000, 600).kisi('M', 'cus').kisi('T', 'sup'); s.belge('rcpt', [['Z', 5, 1000]]); s.ileri(); const d = s.belge('sale', [['Z', 1, 600]], { party: 'M', pay: 'acik' }); s.D.plan = [{ id: 'p', party: 'T', due: NOW - 5 * GUN, amt: 750 }];
  const k = () => I.insights(C, s.D, s.I, s.now, K).cards.map(c => c.key); assert.ok(['loss:Z', 'price:Z', 'planLate'].every(x => k().includes(x))); assert.ok(!k().includes('overdue'));
  assert.ok(I.insights(C, s.D, s.I, s.now + 2 * GUN, K).cards.some(c => c.key === 'overdue' && /600/.test(c.title))); s.ileri(); s.iptal(d); assert.ok(!k().includes('loss:Z'));
});
test('ay hikâyesi: tamamen iade edilen satış en iyi satış sayılmaz', () => {
  const s = dukkan(t(2026, 12, 5, 9)).urun('S1', 10, 60).urun('S2', 1000, 9000); s.belge('rcpt', [['S1', 5, 10], ['S2', 5, 1000]]); s.ileri(); s.belge('sale', [['S1', 2, 60]]); s.ileri(GUN); s.belge('sale', [['S2', 4, 9000]]); s.ileri(GUN); s.belge('sret', [['S2', 4, 9000]]); s.ileri();
  const h = B.monthStory(C, K, s.D, s.I, '2026-12', s.now); assert.deepEqual([h.sales.gross, h.sales.profit, h.sales.cnt, h.top.sku, h.best.amt, h.bestDay], [120, 80, 2, 'S1', 120, { day: 5, amt: 120 }]); assert.equal(B.monthStory(C, K, s.D, s.I, '2027-05', s.now), null);
});
test('borcu satışla kapatma: hedef adet, tek satışın payı, simülatör', () => {
  const s = dukkan(NOW).urun('A', 1000, 2400).kisi('T', 'sup'); s.belge('rcpt', [['A', 9, 1000]], { party: 'T', pay: 'acik' }); s.ileri(); s.belge('sale', [['A', 1, 2400]]); s.D.plan = [{ id: 'p', party: 'T', due: t(2026, 12, 20), amt: 4500 }];
  const h = B.salesTarget(C, K, s.D, s.I, s.now); assert.deepEqual([h.target, h.unit.v, h.units, h.sold, h.left, h.profitLeft], [4500, 1000, 5, 1, 4, 3500]); assert.equal(B.itemImpact(C, s.D, s.I, 'A', 10000).pctProfit, .1); assert.equal(B.breakEven(C, s.D, s.I, 'A'), 1200);
  const m = B.simulate(10000, { units: 3, profit: 1000, extra: 500 }, NOW); assert.deepEqual([m.monthly, m.months, m.series.at(-1).rem], [3500, 3, 0]); assert.equal(B.simulate(1, {}, NOW).months, null);
});
