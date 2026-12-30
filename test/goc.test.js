// Eski sürüm verisi, bozuk veri ve yedek denetimi: hiçbir eski kayıt açılamaz ya da sessizce yanlış hesaplanır hale gelmemeli.
'use strict';
const { assert, test, kopya, t, C, GUN } = require('./yardimci/dukkan.js'), S = require('../www/js/storage.js').SSStore;
const T = t(2026, 5, 10, 10), stok = D => C.buildIndex(D, T + 99 * GUN).tot;
const v2 = () => ({ items: { A: { sku: 'A', model: 'Eski', vat: 20, active: true } }, prices: { A: { buy: 100, sell: 240 } },   // v2: düz biçim, yeniden eskiye, çok depo, kullanıcılar
  cfg: { warehouses: [{ id: 'MRK', name: 'Merkez' }, { id: 'SB1', name: 'Şube' }], company: 'Dükkân', autoLockMin: 5 }, users: { ali: { pin: '1' } },
  moves: [{ id: 'm3', ts: T + 2 * GUN, ty: 'out', sku: 'A', wh: 'SB1', q: 1, rs: 'Satış', up: 240 }, { id: 'm2', ts: T + GUN, ty: 'xfer', sku: 'A', wh: 'MRK', to: 'SB1', q: 4, rs: 'Şube ikmali' }, { id: 'm1', ts: T, ty: 'in', sku: 'A', wh: 'MRK', q: 10, rs: 'Açılış bakiyesi', uc: 100 }] });

test('v2: sıralama düzelir, depolar birleşir, stok toplamı aynı kalır', () => {
  const D = C.migrate(v2()); assert.equal(D.ver, C.VERSION); assert.deepEqual(D.moves.map(m => m.id), ['m1', 'm3']); assert.ok(D.moves.every(m => m.wh === C.MAIN_WH)); assert.equal(stok(D).A, 9);
  assert.equal(D.cfg.company, 'Dükkân'); assert.equal(D.cfg.autoLockMin, undefined); assert.equal(D.users, undefined); assert.equal(D.prices.A.cur, 'TRY'); assert.equal(D.items.A.serial, false); assert.ok(D._notes.some(n => /2 konum/.test(n)) && D._notes.some(n => /PIN/.test(n)));
});
test('v3: iade satışına bağlanır, cirosu satış gününe taşınır; kapalı döneme dokunulmaz', () => {
  const v3 = lock => ({ ver: 3, items: { A: { sku: 'A', model: 'A', vat: 0 } }, prices: { A: { buy: 100, sell: 200, cur: 'TRY' } }, cfg: { warehouses: [{ id: 'MRK', name: 'M' }], lockTs: lock },
    moves: [['m1', 0, 'in', 5, 'Açılış bakiyesi'], ['m2', 1, 'out', 2, 'Satış'], ['m3', 9, 'ret', 1, 'Müşteri iadesi']].map(([id, g, ty, q, rs]) => ({ id, ts: T + g * GUN, ty, sku: 'A', wh: 'MRK', q, rs, up: 200, uc: 100, vat: 0 })) });
  const D = C.migrate(v3(0)), I = C.buildIndex(D, T + 99 * GUN); assert.deepEqual([D.moves[2].os, D.moves[2].fts], ['m2', T + GUN]); assert.equal(C.periodSum(D, I, T + 5 * GUN, T + 20 * GUN).gross, 0); assert.equal(C.periodSum(D, I, 0, T + 5 * GUN).gross, 200);
  assert.equal(C.migrate(v3(T + 3 * GUN)).moves[2].fts, undefined);
});
test('sayımla girilmiş ilk stoğun 0 maliyeti bir kez düzeltilir', () => {
  const y = { ver: 4, items: { A: { sku: 'A', model: 'A' } }, prices: { A: { buy: 80, sell: 200 } }, moves: [{ id: 'm', ts: T, ty: 'adj', sku: 'A', wh: 'MRK', q: 5, uc: 0, rs: 'Periyodik sayım' }] };
  const D = C.migrate(kopya(y)); assert.equal(D.moves[0].uc, 80); D.moves[0].uc = 0; assert.equal(C.migrate(kopya(D)).moves[0].uc, 0);
});
test('eksik alanlar varsayılanla dolar; göç iki kez çalışınca değişiklik olmaz', () => {
  for (const x of [null, 5, {}, { items: {} }]) assert.deepEqual(Object.keys(C.migrate(x)).filter(k => k !== '_notes').sort(), Object.keys(C.emptyD()).sort());
  const bir = C.migrate(v2()); delete bir._notes; const iki = C.migrate(kopya(bir)); assert.equal(iki._notes, undefined); assert.deepEqual(kopya(iki), kopya(bir));
});
test('emptyD içindeki her alan yedek turundan aynen döner', () => {   // yeni alan ekleyip migrate() içinde unutmayı yakalar
  const D = C.emptyD(); for (const k in D) if (Array.isArray(D[k])) D[k] = [{ id: 'x1', ts: T, ym: '2026-05', amt: 1, due: T, sku: 'A', ty: 'in', q: 1, wh: 'MRK' }]; else if (k !== 'cfg' && k !== 'ver') D[k] = { A: k === 'seq' ? 3 : { sku: 'A', id: 'A', model: 'A', serial: false, cur: 'TRY' } };
  D.cfg.company = 'Ç'; D.cfg.uc0fix = 1; D.cfg.yeniAyar = 7; const G = C.migrate(S.unpack(S.pack(D)).raw); delete G._notes; assert.deepEqual(kopya(G), kopya(D));
});
test('onarım: bozuk kayıt ayıklanır, sağlam veri değişmez', () => {
  const D = C.migrate(v2()); delete D._notes; const once = JSON.stringify(D); assert.deepEqual(C.repair(D, []), { fixed: 0, dropped: 0 }); assert.equal(JSON.stringify(D), once);
  D.moves.push({ id: 'b1', ty: 'yok', sku: 'A', q: 1, ts: T }, { id: 'b2', ty: 'in', sku: 'A', q: 'abc', ts: T }, { id: 'b3', ty: 'in', sku: 'A', q: '2,5', ts: T, wh: 'MRK' }, { id: 'b4', ty: 'in', sku: 'SILINMIS', q: 1, ts: T, wh: 'MRK' }, kopya(D.moves[0]));
  D.items.A.lead = '<img>'; D.items.A.min = '3'; D.items.A.photos = 'f1'; D.cari.push({ amt: 'x' }); D.plan.push({ id: '"><img>', amt: 5, due: T }); D.docs.d = { cur: 'XXX<img>', lines: [null, { sku: 'A', q: 1, price: '9,5' }] }; D.periods = [{ ym: 'bozuk', closedAt: 1 }]; D.seq.SAT = '<b>'; D.prices.A.cur = 'zz';
  const n = [], r = C.repair(D, n), I = C.buildIndex(D, T + 9 * GUN); assert.ok(r.fixed && r.dropped && n.length); assert.deepEqual([I.tot.A, D.items.SILINMIS.active], [11.5, false]);
  assert.deepEqual([D.items.A.lead, D.items.A.min, D.items.A.photos, D.cari.length, D.periods.length, D.seq.SAT, D.prices.A.cur, D.docs.d.cur, D.docs.d.lines], [undefined, 3, ['f1'], 0, 0, 0, 'TRY', 'TRY', [{ sku: 'A', q: 1, price: 9.5 }]]); assert.match(D.plan[0].id, /^[\w-]+$/);
});
test('__proto__ anahtarı nesneleri kirletmez', () => {
  const D = C.migrate(JSON.parse('{"items":{"__proto__":{"model":"x"}},"moves":[{"id":"z","ts":1,"ty":"in","sku":"__proto__","wh":"MRK","q":7}]}')); C.repair(D, []); C.buildIndex(D, T); assert.equal(({}).MRK, undefined); assert.equal(D.moves.length, 0);
});
test('yedek denetimi: yabancı dosya ve daha yeni sürüm reddedilir', () => {
  const y = JSON.parse(S.pack(C.migrate(v2()))); assert.equal(S.checkBackup(y, C.VERSION), ''); assert.equal(S.checkBackup(v2(), C.VERSION), ''); assert.equal(y.app, 'hmstock');
  for (const x of [null, [], {}, { items: [{ id: 1 }] }, { items: { a: { x: 1 } } }, { items: { a: 5 }, moves: [] }, Object.assign({}, y, { app: 'baska' })]) assert.match(S.checkBackup(x, C.VERSION), /yedeği değil/);
  assert.match(S.checkBackup(Object.assign({}, y, { ver: C.VERSION + 1 }), C.VERSION), /daha yeni/); assert.equal(S.unpack('{bozuk'), null); assert.equal(S.unpack('{"order":5}'), null);
});
