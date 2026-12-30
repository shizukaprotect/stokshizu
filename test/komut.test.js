// Türkçe komut tablosu: cümle → beklenen anlam. Beklenenler cümlenin anlamından yazıldı, programın çıktısından değil.
'use strict';
const { assert, test } = require('./yardimci/dukkan.js'), M = require('../www/js/komut.js'), Kurt = require('../www/js/kurt.js');
const items = [['PR', 'Presage', 'Seiko', 'mavi'], ['K38', 'Klasik 38', 'Mavera', ''], ['K40', 'Klasik 40', 'Mavera', ''], ['ED', 'Edifice', 'Casio', 'mavi'], ['F9', 'F91W', 'Casio', 'siyah'], ['BA', 'Bambino', 'Orient', 'krem'], ['MT', 'MTP 1302', 'Casio', ''], ['PX', 'PRX 80', 'Tissot', '']].map(([sku, model, brand, renk]) => ({ sku, model, brand, renk, code: '' }));
const parties = [['c1', 'Ahmet Yılmaz', 'cus'], ['c2', 'Ahmet Kaya', 'cus'], ['c3', 'Ayşe Demir', 'cus'], ['s1', 'Tan Saatçilik', 'sup'], ['s2', 'Mehmet Toptan', 'sup']].map(([id, name, kind]) => ({ id, name, kind }));
const oku = c => { const r = M.parse(c, { items, parties }), l = r.lines[0];
  if (r.kind === 'sale') return ['satış', l ? l.sku : null, l ? l.q : null, l ? l.price : null, r.pay];
  if (r.kind === 'payment' || r.kind === 'collect') return [r.kind === 'payment' ? 'ödeme' : 'tahsilat', r.party, r.amount, r.pay];
  return r.kind === 'query' ? ['soru', r.query, r.period, r.sku] : ['anlaşılmadı']; };

const SATIS = [   // cümle, ürün, adet, fiyat, ödeme
  ["Presage'ı 12 bine nakit sattım", 'PR', 1, 12000, 'nakit'], ["Presage'ı on iki bin beş yüze sattım", 'PR', 1, 12500, null], ['Presage’ı 12.500 liraya sattım', 'PR', 1, 12500, null], ['presage 12500 sattım', 'PR', 1, 12500, null],
  ["Presage'ı 12,5 bine sattım", 'PR', 1, 12500, null], ["Bambino'yu 12.500,50 TL'ye sattım", 'BA', 1, 12500.5, null], ['Bambino 12,500 liraya sattım', 'BA', 1, 12500, null], ['Orient Bambino krem 1.250.000 liraya sattım', 'BA', 1, 1250000, null],
  ["Bambino'yu yüz elli bine sattım", 'BA', 1, 150000, null], ['Presage mavi 1 milyon 250 bin sattım', 'PR', 1, 1250000, null], ["Bambino'yu dokuz bin dokuz yüz doksan dokuza sattım", 'BA', 1, 9999, null], ["Bambino'yu iki buçuk bine sattım", 'BA', 1, 2500, null],
  ['Klasik 38 9900 liraya sattım', 'K38', 1, 9900, null], ["Klasik 38'i 9900'e sattım", 'K38', 1, 9900, null], ["Klasik 40'ı on bine sattım", 'K40', 1, 10000, null], ["2 Klasik 38 9000'den sattım", 'K38', 2, 9000, null],
  ['Casio MTP 1302 1500 liraya sattım', 'MT', 1, 1500, null], ["Casio MTP 1302'yi 900 liraya sattım", 'MT', 1, 900, null], ['PRX 80 12 bine sattım', 'PX', 1, 12000, null], ['F91W 750 liraya sattım', 'F9', 1, 750, null],
  ['Edifice 4000 3 adet sattım', 'ED', 3, 4000, null], ['Edifice 5 bine 3 adet sattım', 'ED', 3, 5000, null], ["Bambino'dan üç tane sattım 4000'den", 'BA', 3, 4000, null], ['iki tane Presage sattım yirmi beş bine havaleyle', 'PR', 2, 25000, 'havale'], ['5 adet F91W sattım 800 liradan', 'F9', 5, 800, null],
  ["Bambino'yu 5000'e kredi kartıyla sattım", 'BA', 1, 5000, 'kart'], ["Bambino'yu 5000'e kartla sattım", 'BA', 1, 5000, 'kart'], ["Bambino'yu 5000'e pos ile sattım", 'BA', 1, 5000, 'kart'], ["Bambino'yu elden 5000'e sattım", 'BA', 1, 5000, 'nakit'], ['Edifice 4000 peşin satıldı', 'ED', 1, 4000, 'nakit'], ["Edifice'i 4000'e EFT ile sattım", 'ED', 1, 4000, 'havale'],
  ["Edifice'i açık hesap 4000'e sattım", 'ED', 1, 4000, 'acik'], ["dün Bambino'yu 5 bine sattım", 'BA', 1, 5000, null], ['Presage sattım', 'PR', 1, null, null], ['PRESAGE 12 BİNE NAKİT SATTIM', 'PR', 1, 12000, 'nakit'], ["Mavera Klasik 38'i mezatta 8 bine sattım", 'K38', 1, 8000, null]];
const PARA = [   // cümle, tür, cari, tutar, ödeme şekli
  ["Tan Saatçilik'e 50 bin ödedim", 'ödeme', 's1', 50000, null], ['Tan Saatçilik’e elli bin havale ile ödedim', 'ödeme', 's1', 50000, 'havale'], ["Tan'a 5000 ödeme", 'ödeme', 's1', 5000, null], ["Tan'a 5000 ödeme yaptım", 'ödeme', 's1', 5000, null], ["Mehmet Toptan'a 3.750 lira nakit ödeme yaptım", 'ödeme', 's2', 3750, 'nakit'], ["Tan Saatçilik'e yirmi beş bin gönderdim", 'ödeme', 's1', 25000, null], ["Mehmet Toptan'a 10 bin yatırdım", 'ödeme', 's2', 10000, null],
  ["Ayşe Demir'den 5000 ödeme aldım", 'tahsilat', 'c3', 5000, null], ['Ayşe Demir ödeme yaptı 5000', 'tahsilat', 'c3', 5000, null], ["Ayşe Demir'den 5000 aldım", 'tahsilat', 'c3', 5000, null], ['Ayşe Demir 5000 ödedi', 'tahsilat', 'c3', 5000, null], ["Ayşe Demir'den 2.500 lira nakit tahsilat", 'tahsilat', 'c3', 2500, 'nakit'], ['Ahmet Kaya bin beş yüz getirdi', 'tahsilat', 'c2', 1500, null], ['Ahmet Yılmaz 3 bin havale gönderdi', 'tahsilat', 'c1', 3000, 'havale'], ['Ahmet Kaya kartla 1200 ödedi', 'tahsilat', 'c2', 1200, 'kart'], ['Ayşe Demir borcunun 1000 lirasını yatırdı', 'tahsilat', 'c3', 1000, null]];
const SORU = [   // cümle, konu, dönem, ürün
  ['Bugün ne kadar kazandım?', 'kar', 'bugun', null], ['Bu ay kâr ne kadar', 'kar', 'ay', null], ['Bugünkü ciro nedir', 'ciro', 'bugun', null], ['Bu hafta ciro ne kadar', 'ciro', 'hafta', null], ['Ne kadar borcum kaldı?', 'borc', 'ay', null], ['Presage kaç adet', 'stok', 'ay', 'PR'], ['Seiko Presage kaç tane var', 'stok', 'ay', 'PR'], ['Bugün kaç saat sattım?', 'satis', 'bugun', null], ['Hedef ne durumda', 'hedef', 'ay', null], ['Klasik 40 kaldı mı', 'stok', 'ay', 'K40']];
const BOS = ['', '   ', 'merhaba', 'nasılsın', "Mehmet Toptan'dan 3 tane Casio 5000'e aldım"];   // sonuncusu alış: sesle kaydedilmez

test('tabloda en az 60 cümle var', () => assert.ok(SATIS.length + PARA.length + SORU.length + BOS.length >= 60));
for (const [c, ...b] of SATIS) test('satış: ' + c, () => assert.deepEqual(oku(c), ['satış', ...b]));
for (const [c, tur, ...b] of PARA) test(tur + ': ' + c, () => assert.deepEqual(oku(c), [tur, ...b]));
for (const [c, ...b] of SORU) test('soru: ' + c, () => assert.deepEqual(oku(c), ['soru', ...b]));
for (const c of BOS) test('kayda dönüşmez: “' + c + '”', () => assert.deepEqual(oku(c), ['anlaşılmadı']));

test('belirsiz ad: adaylar bildirilir, sessizce biri seçilmez', () => {
  const s = c => M.parse(c, { items, parties }); assert.deepEqual(s("Klasik'i 9900 liraya sattım").lines[0].tie.sort(), ['K38', 'K40']); assert.ok(s("Casio'yu 2 bine sattım").lines[0].tie.length >= 2); assert.deepEqual(s('Ahmet 5000 ödedi').partyTie, ['c1', 'c2']); assert.deepEqual(s('Ahmet Kaya 5000 ödedi').partyTie, ['c2']);
});
test('eksik bilgi not olarak döner', () => { const n = c => M.parse(c, { items, parties }).notes.join(' '); assert.match(n("Tan'a ödeme yaptım"), /Tutar anlaşılamadı/); assert.match(n('5000 ödedim'), /Kime ödendiği/); assert.match(n('Presage sattım'), /liste fiyatı/); assert.match(n('Rolex 5000 liraya sattım'), /Hangi ürün/); });
test('mezat satışı kanal olarak işaretlenir', () => assert.equal(M.parse("Klasik 38'i mezatta 8 bine sattım", { items, parties }).chan, 'mezat'));
test('yazıyla sayılar', () => { for (const [y, v] of [['sıfır', 0], ['on iki', 12], ['yüz', 100], ['iki yüz elli', 250], ['bin', 1000], ['bin yüz', 1100], ['on iki bin beş yüz', 12500], ['yüz elli bin', 150000], ['iki milyon üç yüz bin kırk beş', 2300045], ['iki buçuk milyon', 2.5e6], ['12,5 bin', 12500], ['1.250.000', 1250000], ['12.500,50', 12500.5]]) assert.equal(M.wordsToNum(M.tokens(y)), v, y); });
test('onay sözcükleri: “kes” onay sayılmaz', () => { for (const e of ['evet', 'tamam kaydet', 'onaylıyorum']) assert.equal(Kurt.yesNo(e), 'yes', e); for (const h of ['hayır', 'vazgeç']) assert.equal(Kurt.yesNo(h), 'no', h); for (const b of ['kes', 'hayır kes', 'tamam mı', 'olur mu', 'evet ama']) assert.notEqual(Kurt.yesNo(b), 'yes', b); });

for (const [c, sku] of [['Presage kaç tane var', 'PR'], ['Bambino stokta var mı', 'BA'], ['Bambino kaç adet kaldı', 'BA']]) test('stok sorusunda ürün bulunamıyor: ' + c, () => assert.deepEqual(oku(c), ['soru', 'stok', 'ay', sku]));
test("müşteri adı geçen satışta ürün bulunamıyor: Ayşe Demir'e bir Presage verdim 13 bine veresiye", () => assert.deepEqual(oku("Ayşe Demir'e bir Presage verdim 13 bine veresiye"), ['satış', 'PR', 1, 13000, 'acik']));
test('veresiye satışta söylenen müşteri kaydedilmiyor', () => assert.equal(M.parse("Edifice'i Ayşe Demir'e veresiye 4000'e sattım", { items, parties }).party, 'c3'));
