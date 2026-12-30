// Çek ve senet: tahsil, ciro, karşılıksız, geri alma; cari ve kasa ile tutarlılık
'use strict';
const { test, assert, dukkan, K, t, GUN, kopya } = require('./yardimci/dukkan.js'), X = require('../www/js/cek.js'), G = require('../www/js/kasa.js'), H = require('../www/js/hatirlat.js');
const kur = () => { const s = dukkan(); s.kisi('M', 'cus').kisi('T', 'sup'); s.urun('A', 100, 240); s.fis('acl', 'M', 1000, { side: 'B' }); s.fis('acl', 'T', 5000, { side: 'A' }); s.ileri(); const c = s.fis('tah', 'M', 600, { method: 'cek', due: s.now + 10 * GUN, docNo: 'C1' }); s.ileri(); return { s, D: s.D, c }; };
const bal = (D, p) => K.balances(D)[p].bal;
test('bekleyen çek listelenir; bankaya geçince cari değişmez', () => {
  const { s, D, c } = kur(); assert.strictEqual(bal(D, 'M'), 400); assert.deepEqual(X.list(D).map(x => [x.s.id, x.st, x.al]), [[c.id, 'bekliyor', true]]); assert.strictEqual(X.sums(X.list(D), '2026-12-10').al, 600);
  assert.ok(X.settle(D, c.id, 'tamam', { how: 'banka', now: s.now }).ok); assert.strictEqual(bal(D, 'M'), 400); assert.match(X.settle(D, c.id, 'tamam', { now: s.now }).err, /önce geri alın/); assert.match(K.voidSlip(D, c.id, 'x').err, /çek/);
});
test('nakit tahsil kasaya girer, geri alınca çıkar; kasa başlamamışsa hiçbir şey yazılmaz', () => {
  const { s, D, c } = kur(); const once = kopya(D); assert.match(X.settle(D, c.id, 'tamam', { how: 'nakit', now: s.now }).err, /kasayı başlatın/); assert.deepEqual(D, once);
  const a = G.makeOpen(D, { now: s.now - 1000, amt: 100 }).rec; D.kasa.push(a); assert.ok(X.settle(D, c.id, 'tamam', { how: 'nakit', now: s.now }).ok); assert.strictEqual(D.kasa[1].amt, 600); assert.strictEqual(D.kasa[1].kind, 'gir');
  assert.ok(X.settle(D, c.id, 'geri', { now: s.now + 1 }).ok); assert.strictEqual(D.kasa[1].status, 'void'); assert.strictEqual(X.find(D, c.id).st, 'bekliyor');
});
test('karşılıksız: borç geri gelir; geri alınca yine düşer', () => {
  const { s, D, c } = kur(); assert.ok(X.settle(D, c.id, 'donuk', { now: s.now }).ok); assert.strictEqual(bal(D, 'M'), 1000); assert.match(K.voidSlip(D, D.cek[c.id].refs[0], 'x').err, /çek/); assert.ok(X.settle(D, c.id, 'geri', { now: s.now }).ok); assert.strictEqual(bal(D, 'M'), 400); assert.ok(K.voidSlip(D, c.id, 'x').slip);
});
test('ciro: tedarikçi borcu azalır; sonra karşılıksız çıkarsa iki cari de döner', () => {
  const { s, D, c } = kur(); assert.match(X.settle(D, c.id, 'ciro', { pid: 'M' }).err, /seçin/); assert.ok(X.settle(D, c.id, 'ciro', { pid: 'T', now: s.now }).ok); assert.strictEqual(bal(D, 'T'), -4400); assert.strictEqual(X.list(D).length, 1, 'karşı fiş ayrı çek sayılmaz');
  assert.ok(X.settle(D, c.id, 'donuk', { now: s.now }).ok); assert.deepEqual([bal(D, 'M'), bal(D, 'T')], [1000, -5000]); assert.ok(X.settle(D, c.id, 'geri', { now: s.now }).ok); assert.deepEqual([bal(D, 'M'), bal(D, 'T')], [400, -5000]); assert.deepEqual(Object.keys(D.cek), []);
});
test('hatırlatma iki gün önce başlar, sonuç yazılınca biter; çok eski ve sonuçsuz çek hatırlatılmaz', () => {
  const { s, D, c } = kur(), on = n => { const now = s.now + n * GUN; return H.today(H.collect(D, s.I, { now }).filter(i => i.src === 'cek'), now).list.length; };
  assert.deepEqual([on(5), on(8), on(12), on(80)], [0, 1, 1, 0]); X.settle(D, c.id, 'tamam', { how: 'banka', now: s.now }); assert.strictEqual(on(10), 0);
});
test('bozuk kayıt ayıklanır', () => { const { D, c } = kur(); D.cek = { yok: { st: 'tamam' }, [c.id]: { st: 'tamam', bank: 5, refs: ['yok'] } }; assert.strictEqual(X.repair(D), 1); assert.deepEqual(D.cek[c.id], { st: 'tamam', ts: 0, refs: [] }); D.cek = null; X.repair(D); assert.deepEqual(D.cek, {}); });
