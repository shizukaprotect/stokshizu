// Cari hesap: bakiye, vade ve yaşlandırma (FIFO), taksit planı, dövizli borç.
'use strict';
const { assert, test, dukkan, t, C, K, GUN } = require('./yardimci/dukkan.js');
const NOW = t(2026, 12, 29, 15);
const kur = () => { const s = dukkan(NOW).urun('A', 0, 0, { vat: 0 }).kisi('M', 'cus').kisi('T', 'sup').kisi('L', 'cus'); s.yaz({ ty: 'in', sku: 'A', q: 999, rs: 'Diğer', uc: 0, ts: NOW - 300 * GUN });
  s.sat = (gun, tutar, pay, party) => s.belge('sale', [['A', 1, tutar, , 0]], { party: party == null ? 'M' : party, pay, ts: NOW - gun * GUN });
  s.bak = p => K.balances(s.D)[p].bal; s.ac = p => K.openItems(s.D, p, NOW); return s; };

test('veresiye, tahsilat, iade, iptal: bakiye = borç − alacak', () => {
  const s = kur(), d = s.sat(10, 1000, 'acik'); s.sat(9, 400, 'nakit'); assert.equal(s.bak('M'), 1000);
  s.fis('tah', 'M', 300, { method: 'nakit' }); assert.equal(s.bak('M'), 700); s.belge('sret', [['A', 1, 200, , 0]], { party: 'M', pay: 'acik' }); assert.equal(s.bak('M'), 500);
  const f = s.fis('bdek', 'M', 50); assert.equal(s.bak('M'), 550); assert.ok(K.voidSlip(s.D, f.id, '').err); K.voidSlip(s.D, f.id, 'yanlış'); assert.equal(s.bak('M'), 500); assert.ok(K.voidSlip(s.D, f.id, 'x').err); K.unvoidSlip(s.D, f.id); assert.equal(s.bak('M'), 550);
  assert.equal(K.statement(s.D, 'M').close, 550); assert.equal(d.pay, 'acik');
});
test('ekstre: devreden bakiye + aralık = kapanış', () => {
  const s = kur(); s.sat(40, 1000, 'acik'); s.sat(10, 500, 'acik'); s.fis('tah', 'M', 200, { ts: NOW - 5 * GUN, method: 'nakit' }); const e = K.statement(s.D, 'M', NOW - 20 * GUN, NOW);
  assert.deepEqual([e.open, e.borc, e.alacak, e.close, e.rows.map(r => r.bal)], [1000, 500, 200, 1300, [1500, 1300]]);
});
test('FIFO: ödeme en eski borcu kapatır; vade ve yaş kalan kalemden', () => {
  const s = kur(); s.D.parties.M.term = 30; s.sat(100, 1000, 'acik'); s.sat(50, 2000, 'acik'); s.sat(5, 3000, 'acik'); s.fis('tah', 'M', 1500, { method: 'nakit' }); const o = s.ac('M');
  assert.equal(o.bal, 4500); assert.deepEqual(o.items.map(x => [x.rest, x.age, x.late]), [[1500, 50, 20], [3000, 5, 0]]); assert.equal(o.overdue, 1500); assert.deepEqual(o.buckets.map(b => b.v), [3000, 1500, 0, 0]);
  assert.equal(o.nextDue, NOW + 25 * GUN);
});
test('peşin satış gecikmiş alacağı gizlemez', () => { const s = kur(); s.D.parties.M.term = 30; s.sat(75, 7500, 'acik'); s.sat(2, 4000, 'kart'); const o = s.ac('M'); assert.deepEqual([o.bal, o.overdue, o.items.map(x => x.rest)], [7500, 7500, [7500]]); assert.equal(K.summary(s.D, NOW).overdue, 7500); });
test('açık kalemlerin toplamı bakiyeye, özet carilerin toplamına eşittir (200 rastgele defter)', () => {
  let x = 7; const R = n => (x = (x * 1103515245 + 12345) & 0x7fffffff) % n;
  for (let k = 0; k < 200; k++) { const s = kur(); for (let i = 0; i < 8; i++) R(2) ? s.sat(R(200), 100 + R(9000) / 10, ['acik', 'nakit'][R(2)]) : s.fis(['tah', 'ode'][R(2)], ['M', 'T'][R(2)], 50 + R(9000) / 10, { ts: NOW - R(200) * GUN, method: 'nakit' });
    let alacak = 0, borc = 0; for (const p of ['M', 'T']) { const o = s.ac(p); assert.ok(Math.abs(o.items.reduce((a, i) => a + i.rest, 0) - Math.abs(s.bak(p))) < .02); if (s.bak(p) > 0) alacak += s.bak(p); else borc -= s.bak(p); }
    const z = K.summary(s.D, NOW); assert.ok(Math.abs(z.recv - alacak) < .02 && Math.abs(z.pay - borc) < .02); }
});
test('kasa özeti müşterisiz nakit satışı da sayar', () => { const s = kur(); s.sat(0, 3000, 'nakit', ''); s.sat(0, 700, 'nakit'); s.sat(0, 50, 'kart', ''); assert.deepEqual(K.byMethod(s.D, NOW - GUN, NOW), { nakit: { in: 3700, out: 0 }, kart: { in: 50, out: 0 } }); });
test('kapalı ayın satışı iptal edilince o ayın bakiyesi değişmez', () => {
  const s = kur(), d = s.sat(60, 240, 'acik'); s.D.cfg.lockTs = C.monthEnd('2026-10'); s.yenile(); assert.equal(s.iptal(d), null);
  assert.equal(K.statement(s.D, 'M', null, s.D.cfg.lockTs).close, 240); assert.equal(s.bak('M'), 0);
});
test('fiş kuralları: tutar, cari, çek vadesi, ikinci açılış, kapalı dönem, risk limiti', () => {
  const s = kur(), h = o => (K.makeSlip(s.D, Object.assign({ kind: 'tah', party: 'M', amt: 5, ts: NOW }, o)).err || '');
  assert.match(h({ amt: 0 }), /0’dan büyük/); assert.match(h({ party: 'yok' }), /Cari seçin/); assert.match(h({ method: 'cek' }), /vade/); assert.match(h({ cur: 'USD' }), /kuru yok/); assert.match(h({ kind: 'acl' }), /yönünü/); assert.equal(h({}), '');
  s.fis('acl', 'M', 100, { side: 'B' }); assert.match(h({ kind: 'acl', side: 'B' }), /zaten var/); s.D.cfg.lockTs = NOW; assert.match(h({}), /kapatılmış/);
  s.D.parties.M.limit = 1000; assert.deepEqual([K.limitCheck(s.D, 'M', 900).over, K.limitCheck(s.D, 'M', 901).over], [false, true]);
});
test('taksit planı: kuruş farkı sonda, ay sonu kısalır, ödenen taksit fişe bağlıdır', () => {
  const s = kur(), p = K.makeSchedule(s.D, { party: 'T', total: 1000, count: 3, first: t(2027, 1, 31, 12) }); assert.deepEqual(p.items.map(i => [i.amt, C.dayKey(i.due)]), [[333.33, '2027-01-31'], [333.33, '2027-02-28'], [333.34, '2027-03-31']]);
  s.D.plan = [-40, -10, 3, 60].map((g, i) => ({ id: 'p' + i, party: 'T', due: NOW + g * GUN, amt: 9000 })); const f = s.fis('ode', 'T', 9000, { method: 'nakit' }); s.D.plan[0].slip = f.id;
  const z = K.planSummary(s.D, NOW); assert.deepEqual(z.list.map(i => [i.st, i.late]), [['odendi', 0], ['gecikti', 10], ['yakin', 0], ['bekliyor', 0]]); assert.deepEqual([z.open, z.late, z.nLate], [27000, 9000, 1]);
  K.voidSlip(s.D, f.id, 'x'); assert.equal(K.planSummary(s.D, NOW).open, 36000);
  assert.ok(K.makeSchedule(s.D, { party: 'T', total: 1, count: 0, first: NOW }).err); assert.ok(K.makePlan(s.D, { party: 'T', amt: -1, due: NOW }).err);
});
test('dövizli borç kapanınca kur farkı fişi defteri sıfırlar; ödeme iptaliyle birlikte gider', () => {
  const s = kur(), kurlar = c => ({ USD: 44 }[c]); s.fis('acl', 'T', 500, { side: 'A', cur: 'USD', fx: 40, ts: NOW - 60 * GUN }); const o = s.fis('ode', 'T', 500, { cur: 'USD', fx: 44, ts: NOW - GUN, method: 'havale' });
  assert.equal(s.bak('T'), 2000); assert.equal(K.debtOverview(s.D, NOW, 12, { rate: kurlar }).remaining, 0);
  const f = K.fxClose(s.D, 'T', kurlar, NOW, o.id); assert.deepEqual([f.slip.kind, f.slip.side, f.slip.amt], ['kfark', 'A', 2000]); assert.equal(s.bak('T'), 0); assert.equal(K.fxClose(s.D, 'T', kurlar, NOW), null);
  K.voidSlip(s.D, o.id, 'x'); assert.equal(s.bak('T'), -20000); K.unvoidSlip(s.D, o.id); assert.equal(s.bak('T'), 0);
});
test('dövizli borç bugünkü kurla; başka dövizle ödeme o günün kuruyla sabittir', () => {
  const s = kur(); s.fis('acl', 'T', 1000, { side: 'A', cur: 'USD', fx: 40, ts: NOW - 60 * GUN }); const o = r => K.debtOverview(s.D, NOW, 12, { rate: c => c === 'USD' ? r : 46 }); assert.deepEqual([o(44).remaining, o(44).fxDiff, o(44).series.at(-1).remaining], [44000, 4000, 44000]);
  s.fis('ode', 'T', 400, { cur: 'EUR', fx: 46, dcur: 'USD', dfx: 40, ts: NOW - 30 * GUN, method: 'havale' }); assert.deepEqual([40, 44, 50].map(r => o(r).parties[0].remCur), [540, 540, 540]);   // 400×46/40 = 460 USD
});
test('müşteri kartındaki borç veren tamamen ödenince özetten kaybolmaz', () => {
  const s = kur(); s.fis('acl', 'L', 6000, { side: 'A', ts: NOW - 90 * GUN }); s.fis('ode', 'L', 6000, { ts: NOW - GUN, method: 'nakit' }); const o = K.debtOverview(s.D, NOW, 12); assert.deepEqual([o.incurred, o.paid, o.remaining, o.pct], [6000, 6000, 0, 1]);
});
