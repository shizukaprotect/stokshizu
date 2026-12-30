/* Dükkân türü ve isteğe bağlı bölümler (www/js/sektor.js): varsayılanlar, eski verinin tanınması, hiçbir kaydın değişmemesi, ikonlar. */
'use strict';
const assert = require('assert');
const C = require('../www/js/core.js'), S = require('../www/js/sektor.js'), SV = require('../www/js/servis.js');
const eq = assert.strictEqual, copy = o => JSON.parse(JSON.stringify(o));

const eski = () => ({ ver: 4, cfg: { company: 'Eski Dükkân', vatDefault: 20 }, seq: { SAT: 3 },
  items: { A: { sku: 'A', model: 'Klasik 40', cat: 'Kol Saati', brand: 'X', unit: 'Adet', flex: true, floor: 100 }, B: { sku: 'B', model: 'Deri', cat: 'Kordon', unit: 'Top' }, C: { sku: 'C', model: 'Kutu', cat: 'Benim özel grubum' } },
  prices: { A: { buy: 50, sell: 0, cur: 'TRY' } }, parties: { T: { id: 'T', kind: 'sup', name: 'Toptancı' } },
  docs: { d1: { id: 'd1', kind: 'sale', no: 'SAT-1', ts: 5, chan: 'mezat', auction: { gross: 100, fee: 10 }, lines: [], status: 'posted' } },
  moves: [{ id: 'm1', ts: 1, ty: 'in', sku: 'A', q: 2, wh: 'WH1', rs: 'Açılış bakiyesi' }], cari: [], plan: [{ id: 'p1', party: 'T', amt: 10, due: 9 }] });

{ // yeni dükkân: Genel, bütün ek bölümler kapalı, ilk açılışta sorulsun diye kendiliğinden yazılmaz
  const D = C.emptyD();
  eq(D.cfg.sektor, ''); assert.deepStrictEqual(D.cfg.modul, {}); eq(S.key(D), 'genel');
  for (const k in S.MODUL) eq(S.on(D, k), false, k);
  eq(S.pin(D), false); eq(S.chosen(D), false);
  eq(S.pin(D, true), true); eq(D.cfg.sektor, 'genel'); assert.deepStrictEqual(D.cfg.modul, { mezat: false, borc: false, saat: false });
  // sabitlendikten sonra eklenen ürün ekranı kendiliğinden değiştirmez
  D.items.S = { sku: 'S', model: 'Akıllı saat', cat: 'Elektronik' }; eq(S.pin(D), false); eq(S.key(D), 'genel'); eq(S.on(D, 'saat'), false);
}
{ // eski saatçi verisi: tür ve bölümler kendiliğinden; ürün, kategori, fiyat, belge, hareket aynı kalır
  const ham = eski(), D = C.migrate(copy(ham)); C.repair(D, []); delete D._notes;
  eq(S.key(D), 'taki'); for (const k in S.MODUL) eq(S.on(D, k), true, k);
  const once = copy(D); eq(S.pin(D), true); eq(D.cfg.sektor, 'taki');
  for (const k of Object.keys(once)) if (k !== 'cfg') assert.deepStrictEqual(copy(D[k]), once[k], k);
  for (const s in ham.items) for (const f of ['cat', 'model', 'unit', 'brand', 'flex', 'floor']) eq(D.items[s][f], ham.items[s][f], s + '.' + f);
  eq(D.cfg.company, 'Eski Dükkân'); eq(D.docs.d1.auction.fee, 10);
  // tür değişince de kayıtlar aynı
  D.cfg.sektor = 'market'; for (const k of Object.keys(once)) if (k !== 'cfg') assert.deepStrictEqual(copy(D[k]), once[k], k);
  // yedekten dönüş
  D.cfg.modul.borc = false; const D2 = C.migrate(copy(D)); eq(D2.cfg.sektor, 'market'); eq(S.on(D2, 'borc'), false); eq(S.on(D2, 'mezat'), true); eq(S.pin(D2), false);
}
{ // saatle ilgisi olmayan eski veri "Genel"; bozuk ayar zarar vermez
  const h = eski(); h.items = { C: h.items.C }; h.docs = {}; h.plan = [];
  h.cfg.sektor = 'yok-boyle'; h.cfg.modul = ['x']; const D = C.migrate(h); eq(S.key(D), 'genel'); eq(S.on(D, 'mezat'), false); S.pin(D); eq(D.cfg.sektor, 'genel');
  D.cfg.sektor = 'constructor'; eq(S.key(D), 'genel'); D.cfg.sektor = 5; eq(C.migrate(D).cfg.sektor, '');
  assert.ok(!S.uses({ items: { a: { cat: 'Ev', model: 'Masaüstü lamba' } } }, 'saat'));
}
{ // borç bölümü: ödeme planı, borç açılışı ya da açık hesap alış
  const D = C.emptyD(), u = () => S.uses(D, 'borc');
  D.cari = [{ id: '1', kind: 'tah', party: 'T' }, { id: '2', kind: 'adek', status: 'void' }]; eq(u(), false);
  D.cari.push({ id: '3', kind: 'acl', side: 'A' }); eq(u(), true); D.cari = [];
  D.docs.r = { kind: 'rcpt', pay: 'nakit', party: 'T' }; eq(u(), false); D.docs.r.pay = 'acik'; eq(u(), true); D.docs.r.status = 'void'; eq(u(), false);
}
{ // alanlar, birimler, öneriler
  const D = C.emptyD(); D.cfg.sektor = 'elektronik';
  eq(S.fields(D).beden[0], 'Kapasite'); eq(S.srv(D).I, 'Cihazı'); eq(S.srv(D).iz, 'cihazınız');
  D.cfg.modul = { saat: true }; eq(S.fields(D).beden[0], 'Kasa çapı');
  D.cfg.sektor = 'genel'; eq(S.srv(D).Ad, 'Ürün'); eq(S.srv(D).In, 'Ürünün');
  assert.deepStrictEqual(S.units('Top')[0], 'Top'); eq(S.units('Adet').length, S.BIRIM.length);
  const L = S.cats(D, ['Benim özel grubum', 'giyim']); eq(L[0][0], 'Benim özel grubum'); eq(L.filter(x => x[0].toLocaleLowerCase('tr-TR') === 'giyim').length, 1);
  for (const k in S.T) { const t = S.T[k]; for (const f of ['ad', 'model', 'sik', 'dur', 'soz', 'birim']) assert.ok(t[f], k + '.' + f); for (const f of ['beden', 'renk', 'seri']) assert.ok(t[f][0], k + '.' + f); assert.ok(S.BIRIM.includes(t.birim)); eq(t.srv.length, 4); t.kat.forEach(c => assert.ok(!c[2] || S.BIRIM.includes(c[2]))); }
}
{ // servis sözcükleri dükkân türünden gelir
  const D = C.emptyD(); D.cfg.sektor = 'hirdavat'; D.parties.M = { id: 'M', kind: 'cus', name: 'Ali', phone: '05321234567' };
  const I = C.buildIndex(D); assert.ok(/^Aletin /.test(SV.create(D, I, { party: 'M', complaint: 'x' }).err));
  const r = SV.create(D, I, { party: 'M', brand: 'Örnek', complaint: 'x' }).rec;
  assert.ok(SV.readyText(D, I, r, String).includes('aletiniz hazır')); assert.ok(SV.receipt(D, I, r, String).rows.some(x => x[0] === 'Alet'));
}
{ // önerilen her kategorinin ikonu eşlemeden de aynı çıkar; bilinmeyen kategori nötr kutu
  global.self = global; require('../www/js/icon-pack.js'); require('../www/js/ikon-ek.js'); require('../www/js/icons.js');
  const I = global.SSIcons;
  for (const k in I.CAT) assert.ok(global.SSPh[I.CAT[k]], 'ikon çizimi yok: ' + k);
  for (const k in S.T) for (const c of S.T[k].kat) eq(I.catKey(c[0], ''), c[1], S.T[k].ad + ' / ' + c[0]);
  eq(I.catKey('Bambaşka', 'şey'), 'box'); eq(I.CAT.box, 'package');
  eq(I.catKey('Kol Saati', 'Klasik'), 'watch'); eq(I.catKey('Kitap', 'Boyama'), 'book'); eq(I.catKey('Tekstil', 'Gömlek'), 'shirt');
}
console.log('sektor.test.js: tamam');
