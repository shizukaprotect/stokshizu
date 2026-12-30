// Modüller arası: servis, kasa, gider, cari ve yedek aynı parayı ve aynı malı aynı görmeli.
'use strict';
const { assert, test, dukkan, kopya, t, C, K, GUN } = require('./yardimci/dukkan.js'), G = require('../www/js/kasa.js'), V = require('../www/js/servis.js'), S = require('../www/js/storage.js').SSStore;
const ok = r => { assert.ok(!r.err, r.err); return r; }, gun = d => t(2026, 11, d, 9);
/** 1.000 TL ile açılmış kasa, 10 pil, bir servis kaydı (tahmini 900) ve takılmış 1 pil (200). */
function kur() {
  const s = dukkan(gun(1)).urun('PIL', 50, 200).kisi('M', 'cus', { name: 'Ayşe Işık', phone: '05321112233' }).kisi('T', 'sup'); s.belge('rcpt', [['PIL', 10, 50]], { party: 'T', pay: 'acik' }); s.now = gun(2); s.yenile();
  s.kasa = (r, l) => { ok(r).rec.no = G.takeNo(s.D, l === 'gider' ? 'GDR' : 'KSA'); s.D[l || 'kasa'].push(r.rec); return r.rec; }; s.kasa(G.makeOpen(s.D, { now: s.now, amt: 1000 }));
  s.ileri(); s.r = ok(V.create(s.D, s.I, { party: 'M', brand: 'Seiko', model: '5', complaint: 'Durdu', est: 900, now: s.now })).rec; const p = ok(V.partMove(s.D, s.I, s.r, { sku: 'PIL', q: 1, now: s.now })); assert.equal(s.yaz(p.move), null); s.r.parts.push(p.part);
  s.beklenen = () => G.state(s.D, s.now + 1).exp; return s;
}

test('servis kaporası ve kalan ödeme kasaya birer kez girer', () => {
  const s = kur(); assert.equal(s.beklenen(), 1000); s.ileri(); ok(V.pay(s.D, s.I, s.r, { amt: 300, method: 'nakit', now: s.now })); assert.equal(s.beklenen(), 1300);
  s.ileri(); ok(V.deliver(s.D, s.I, s.r, { labour: 700, method: 'nakit', amt: 600, now: s.now })); const k = G.state(s.D, s.now + 1); assert.equal(k.exp, 1900); assert.equal(k.cash.length, 2);   // 700 + 200 pil = 900
  assert.deepEqual(K.byMethod(s.D, gun(2), s.now + 1), { nakit: { in: 900, out: 0 } }); assert.equal(K.balances(s.D).M.bal, 0);
});
test('kartla ve veresiye alınan servis ücreti çekmeceye girmez', () => {
  const s = kur(); s.ileri(); ok(V.pay(s.D, s.I, s.r, { amt: 300, method: 'kart', now: s.now })); s.ileri(); ok(V.deliver(s.D, s.I, s.r, { labour: 700, method: 'acik', now: s.now })); assert.equal(s.beklenen(), 1000); assert.equal(K.balances(s.D).M.bal, 600);
  s.ileri(); s.fis('tah', 'M', 600, { method: 'nakit' }); assert.equal(s.beklenen(), 1600); assert.equal(V.money(s.D, s.I, s.r).rest, 0);
});
test('teslimi geri almak ve kaporayı iade etmek parayı bir kez geri çıkarır', () => {
  const s = kur(); s.ileri(); ok(V.pay(s.D, s.I, s.r, { amt: 300, method: 'nakit', now: s.now })); s.ileri(); ok(V.deliver(s.D, s.I, s.r, { labour: 700, method: 'nakit', amt: 600, now: s.now })); s.ileri(); ok(V.reopen(s.D, s.r, { now: s.now })); assert.equal(s.beklenen(), 1300);
  s.ileri(); const g = ok(V.giveBack(s.D, s.I, s.r, { refund: 'nakit', now: s.now })); assert.equal(s.yaz(g.moves), null); g.done(); assert.equal(s.beklenen(), 1000); assert.equal(s.stok('PIL'), 10); assert.equal(K.balances(s.D).M.bal, 0);
});
test('serviste kullanılan parça satış cirosu değildir; stoktan düşer, maliyeti servis gelirindedir', () => {
  const s = kur(); assert.equal(s.stok('PIL'), 9); assert.equal(s.toplam().gross, 0); assert.equal(s.I.lastSale.PIL, undefined); s.ileri(); ok(V.deliver(s.D, s.I, s.r, { labour: 700, method: 'nakit', amt: 900, now: s.now })); assert.deepEqual(V.income(s.D, s.I, 0, s.now), { n: 1, fee: 900, cost: 50, net: 750, profit: 700 });
});
test('gün sonu: satış + servis + gider + tedarikçi ödemesi elle hesapla tutar', () => {
  const s = kur(); s.ileri(); s.belge('sale', [['PIL', 2, 200]]); s.belge('sale', [['PIL', 1, 200]], { pay: 'kart' }); ok(V.deliver(s.D, s.I, s.r, { labour: 700, method: 'nakit', amt: 900, now: s.now }));
  s.kasa(G.makeGider(s.D, { now: s.now, cat: 'kargo', pay: 'nakit', amt: 150 }), 'gider'); s.fis('ode', 'T', 600, { method: 'nakit' }); assert.equal(s.beklenen(), 1550);   // 1000+400+900−150−600
  assert.equal(K.balances(s.D).T.bal, 0); s.ileri(); const k = s.kasa(G.makeClose(s.D, { now: s.now, cnt: 1550 })); assert.equal(k.diff, 0); s.ileri(GUN); assert.equal(s.beklenen(), 1550);
});
test('yedek turu: servis, gider ve kasa kayıtları ile bütün rakamlar aynı döner', () => {
  const s = kur(); s.ileri(); ok(V.pay(s.D, s.I, s.r, { amt: 300, method: 'nakit', now: s.now })); s.r.photos = ['f1a']; const g = s.kasa(G.makeGider(s.D, { now: s.now, cat: 'kira', pay: 'nakit', amt: 120, vat: 20 }), 'gider'); ok(G.addCat(s.D, 'Reklam')); G.addTpl(s.D, g); s.ileri(); s.kasa(G.makeClose(s.D, { now: s.now, cnt: 1170, why: 'Para üstü hatası' })); s.ileri(); ok(V.deliver(s.D, s.I, s.r, { labour: 700, method: 'nakit', amt: 600, now: s.now }));
  const ozet = D => { const I = C.buildIndex(D, s.now); return kopya([I.tot, I.cost, K.balances(D), G.state(D, s.now + 1), V.money(D, I, D.servis[0]), V.income(D, I, 0, 9e15), G.giderSum(D, 0, 9e15), D.seq, D.cfg.giderCats, D.cfg.giderSablon]); }, once = ozet(s.D);
  const metin = S.pack(s.D); assert.equal(S.checkBackup(JSON.parse(metin), C.VERSION), ''); const Y = C.migrate(S.unpack(metin).raw), n = []; assert.deepEqual(C.repair(Y, n), { fixed: 0, dropped: 0 }); V.repair(Y, n); assert.equal(G.clean(Y), 0); assert.deepEqual(n, []);
  assert.deepEqual(ozet(Y), once); assert.deepEqual(Y.servis[0].photos, ['f1a']); assert.equal(G.state(Y, s.now + 1).exp, 1770);
});
test('servis ve kasa modülünden önceki yedek boş listelerle açılır', () => { const e = C.emptyD(); delete e.servis; delete e.gider; delete e.kasa; const Y = C.migrate(kopya({ D: e })); V.repair(Y, []); assert.equal(G.clean(Y), 0); assert.deepEqual([Y.servis, Y.gider, Y.kasa, G.state(Y, gun(1))], [[], [], [], null]); });
