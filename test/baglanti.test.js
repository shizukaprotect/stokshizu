// Modüller arası para tutarlılığı (servis, kasa, cari, hatırlatma). Beklenenler elle hesaplanmıştır.
'use strict';
const A = require('assert'), C = require('../www/js/core.js'), K = require('../www/js/cari.js'), G = require('../www/js/kasa.js'), S = require('../www/js/servis.js'), H = require('../www/js/hatirlat.js');
const T = (g, s, a) => new Date(2026, (a || 12) - 1, g, s || 10).getTime();
const yeni = () => { const D = C.emptyD(); D.parties.P1 = { id: 'P1', name: 'Veli', kind: 'cus' }; D.parties.P2 = { id: 'P2', name: 'Vadeli', kind: 'cus', term: 30 };
  D.kasa.push(Object.assign(G.makeOpen(D, { now: T(14, 9), amt: 1000 }).rec, { no: G.takeNo(D, 'KSA') })); return D; };
const belge = (D, x) => { const d = Object.assign({ id: C.uid(), kind: 'sale', no: 'SAT-1', ts: T(14), party: '', cur: 'TRY', fx: 1, lines: [{ sku: 'A', q: 1, price: 2400, vat: 20 }], status: 'posted', pay: 'nakit' }, x); D.docs[d.id] = d; return d; };
const kapat = (D, now, cnt) => { const r = G.makeClose(D, { now, cnt, why: 'x' }); A.ok(!r.err, r.err); r.rec.no = G.takeNo(D, 'KSA'); D.kasa.push(r.rec); return r.rec; };
const kasa = (D, t) => G.state(D, t).exp;

{ // sayılmış güne sonradan yazılan satışın iptali bugünkü kasadan para düşürmez
  const D = yeni(), k = kapat(D, T(14, 20), 1000), d = belge(D, { ts: T(14, 12), cts: T(15, 10) });
  A.equal(kasa(D, T(15, 11)), 1000); A.equal(G.lateOf(D, k).d, 2400);
  Object.assign(d, { status: 'void', voidTs: T(15, 12) }); A.equal(kasa(D, T(15, 13)), 1000, 'iptalden sonra'); A.equal(G.lateOf(D, k), null); }
{ // aynı gün girilip sayılan satışın ertesi gün iptali eskisi gibi iptal günü düşer
  const D = yeni(), d = belge(D, { ts: T(14, 12) }); kapat(D, T(14, 20), 3400); Object.assign(d, { status: 'void', voidTs: T(15, 12) }); A.equal(kasa(D, T(15, 13)), 1000); }
{ // geçmiş tarihli ama sayımdan önce girilen belge sayıma girmiştir: iptali düşer
  const D = yeni(), d = belge(D, { ts: T(15, 12), cts: T(16, 10) }); kapat(D, T(16, 20), 3400); Object.assign(d, { status: 'void', voidTs: T(17, 12) }); A.equal(kasa(D, T(17, 13)), 1000); }
{ // iptal edilmiş satıştan başka hareketi olmayan gün için "kasa sayılmadı" denmez
  const D = yeni(); belge(D, { ts: T(14, 12), status: 'void', voidTs: T(14, 13) }); const I = C.buildIndex(D, T(15)), n = () => H.collect(D, I, { now: T(15), can: p => p === 'kasa' }).length;
  A.equal(n(), 0); belge(D, { ts: T(14, 14) }); A.equal(n(), 1); }
{ // servis veresiyesi: vade konuşulmadıysa satış gibi 7 gün beklenir; müşterinin vadesi varsa o gün
  for (const [p, ilk, son] of [['P1', T(22), T(23)], ['P2', T(14, 10, 1) - 0, T(15, 10, 1)]]) {
    const D = yeni(), I = C.buildIndex(D), now = T(16), w = { party: p, brand: 'Seiko', model: '5', complaint: 'durdu', now }; const r = S.create(D, I, w).rec; A.ok(r);
    if (!D.servis.includes(r)) D.servis.push(r);
    const x = S.deliver(D, I, r, { labour: 1000, method: 'nakit', amt: 600, now }); A.ok(!x.err, x.err); A.equal(K.balances(D)[p].bal, 400); A.equal(kasa(D, now + 1), 1600);
    const yil = p === 'P2' ? t => new Date(2027, 0, new Date(t).getDate(), 10).getTime() : t => t, var_ = t => H.collect(D, C.buildIndex(D), { now: t, can: q => q === 'cari.tahsilat' }).filter(i => H.at(i, C.dayKey(t))).length;
    A.equal(var_(yil(ilk)), 0, p + ' erken'); A.equal(var_(yil(son)), 1, p + ' günü'); A.equal(var_(now), 0, p + ' teslim günü'); } }
{ // kapalı aydaki satışın iptali ödeme şekli özetinde müşterili ve müşterisiz satışta aynı yere yazılır
  for (const party of ['', 'P1']) { const D = yeni(); belge(D, { party, ts: T(20, 10, 11), status: 'void', voidTs: T(5), voidLate: true });
    A.deepEqual(K.byMethod(D, T(1, 0, 12), T(31)), { nakit: { in: 0, out: 2400 } }, 'müşteri: ' + party); A.deepEqual(K.byMethod(D, T(1, 0, 11), T(30, 0, 11)), { nakit: { in: 2400, out: 0 } }); }
  const D = yeni(); belge(D, { status: 'void', voidTs: T(15) }); A.deepEqual(K.byMethod(D, 0, T(31)), {}); }
console.log('baglanti: tamam');
