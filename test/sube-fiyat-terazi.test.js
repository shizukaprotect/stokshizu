// İkinci şube, özel fiyat ve kampanya, terazi barkodu
'use strict';
const { test, assert, dukkan, C, kopya, GUN } = require('./yardimci/dukkan.js'), S = require('../www/js/sube.js'), F = require('../www/js/fiyat.js'), T = require('../www/js/terazi.js'), B = require('../www/js/barcode.js'), K = require('../www/js/cari.js');
const G = '2026-12-10';
test('şube açılınca kayıt yeniden yüklenince birleşmez; kapalıyken eski birleştirme sürer', () => {
  const s = dukkan(); s.urun('A', 10, 20); s.yaz({ ty: 'in', sku: 'A', q: 10, uc: 10 }); const w = S.add(s.D, 'Çarşı').w; assert.strictEqual(w.id, 'S2'); assert.match(S.add(s.D, 'çarşı').err, /var/); s.ileri();
  const x = S.xfer(s.D, s.I, { sku: 'A', from: 'MRK', to: 'S2', q: 4 }).move; Object.assign(x, { id: 'x', ts: s.now }); assert.strictEqual(C.validateMoves(s.D, s.I, [x], { now: s.now }), null); s.D.moves.push(x); s.yenile();
  assert.deepEqual([S.here(s.D, s.I, 'A', 'MRK'), S.here(s.D, s.I, 'A', 'S2'), s.I.tot.A], [6, 4, 10]); assert.strictEqual(s.I.cost.A.val, 100, 'aktarma maliyeti değiştirmez');
  const m = C.migrate(kopya(s.D)); C.repair(m, []); assert.strictEqual(m.ver, C.MAX_VER); assert.strictEqual(m.moves.length, 2); assert.strictEqual(C.buildIndex(m).bal.A.S2, 4);
  const e = kopya(s.D); e.cfg.sube = false; const y = C.migrate(e); assert.strictEqual(y.ver, C.VERSION); assert.strictEqual(y.cfg.warehouses.length, 1); assert.strictEqual(C.buildIndex(y).tot.A, 10);
  assert.match(S.xfer(s.D, s.I, { sku: 'A', from: 'S2', to: 'MRK', q: 5 }).err, /bu kadar yok/); assert.match(S.remove(s.D, 'S2'), /kayıt var/); assert.match(S.remove(s.D, 'MRK'), /Merkez/);
  const st = C.makeStorno(s.D, s.I, 'x', { now: s.now + 1, reason: 't' }); assert.ok(!st.err, st.err); s.D.moves.push(st.move); s.yenile(); assert.deepEqual([S.here(s.D, s.I, 'A', 'MRK'), S.here(s.D, s.I, 'A', 'S2')], [10, 0]);
});
test('bir şubede olmayan ürün orada satılamaz; seri numarası şubesiyle gider', () => {
  const s = dukkan(); s.urun('S', 10, 20, { serial: true }); s.yaz({ ty: 'in', sku: 'S', q: 2, sn: ['a1', 'a2'], uc: 10 }); S.add(s.D, 'Depo'); s.ileri(); const v = m => C.validateMoves(s.D, s.I, [Object.assign({ id: C.uid(), ts: s.now }, m)], { now: s.now });
  assert.ok(v({ ty: 'out', sku: 'S', wh: 'S2', q: 1, sn: ['a1'], rs: 'Satış' })); const x = Object.assign(S.xfer(s.D, s.I, { sku: 'S', from: 'MRK', to: 'S2', sn: ['a1'] }).move, { id: 'x', ts: s.now }); s.D.moves.push(x); s.ileri(); assert.strictEqual(v({ ty: 'out', sku: 'S', wh: 'S2', q: 1, sn: ['a1'], rs: 'Satış' }), null); assert.deepEqual(C.serialIssues(s.D, s.I), []);
});
test('özel fiyat ve kampanya: üst üste binmez, en ucuzu geçerli, özel fiyat hep geçerli', () => {
  const s = dukkan(); s.urun('A', 10, 100, { cat: 'Çanta', brand: 'X' }); s.urun('P', 10, 100, { flex: true, cat: 'Çanta' }); s.kisi('M', 'cus', { ozel: { pct: 5 } }); const p = (sku, m, g) => { const r = F.price(s.D, sku, m, g || G); return [r.v, !!r.why]; };
  assert.deepEqual(p('A'), [100, false]); assert.deepEqual(p('A', 'M'), [95, true]); s.D.kampanya = [{ id: 'k', ad: 'Kış', pct: 20, from: '2026-12-01', to: '2026-12-10', tur: 'cat', v: 'çanta' }];
  assert.deepEqual(p('A', 'M'), [80, true]); assert.deepEqual(p('A', 'M', '2026-12-11'), [95, true]); s.D.parties.M.ozel.f = { A: 97 }; assert.deepEqual(p('A', 'M'), [97, true]); s.D.kampanya[0].off = true; assert.deepEqual(p('A'), [100, false]); assert.deepEqual(p('P', 'M'), [100, false], 'pazarlıklı üründe öneri yok');
  assert.match(F.check({ ad: 'x', pct: 100, from: G, to: G, tur: 'hepsi' }), /arasında/); assert.match(F.check({ ad: 'x', pct: 5, from: G, to: '2026-12-01', tur: 'hepsi' }), /Bitiş/);
  s.D.kampanya.push({ id: 'z', pct: 'a' }, null); s.D.parties.M.ozel = { pct: 'x', f: { A: 'q' } }; assert.strictEqual(F.repair(s.D), 2); assert.strictEqual(s.D.parties.M.ozel, undefined);
});
test('terazi barkodu: ağırlık ve tutar, kapalıyken dokunulmaz', () => {
  const s = dukkan(); s.urun('PEYNIR', 100, 250, { plu: '00042', unit: 'Kg' }); const k = d => d + B.checkDigit(d), kod = k('270004201250'); assert.strictEqual(T.parse(s.D, kod), null); s.D.cfg.terazi = { on: true };
  assert.deepEqual(T.parse(s.D, kod), { sku: 'PEYNIR', q: 1.25, plu: '00042' }); assert.strictEqual(T.parse(s.D, kod.slice(0, 12) + (9 - kod[12])), null, 'kontrol hanesi'); assert.match(T.parse(s.D, k('270009901250')).err, /hiçbir üründe/); assert.strictEqual(T.parse(s.D, k('869000000000')), null);
  s.D.cfg.terazi.d = 'tl'; assert.strictEqual(T.parse(s.D, k('280004212500')).q, 0.5); assert.strictEqual(T.norm('42'), '00042'); assert.strictEqual(T.norm('123456'), ''); assert.strictEqual(T.taken(s.D, '42', 'X'), 'PEYNIR');
});
