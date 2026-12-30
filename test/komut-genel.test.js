// Türkçe komut ayrıştırıcı: her türlü dükkândan cümleler, ölçü / model sayıları, tartı birimleri; eski saat cümleleri değişmez.
'use strict';
const assert = require('assert'), K = require('../www/js/komut.js');
const I = (sku, model, o) => Object.assign({ sku, model, brand: '' }, o);
const items = [
  I('ELMA', 'Elma', { unit: 'Kg', cat: 'Meyve' }), I('PEYNIR', 'Beyaz Peynir', { unit: 'Kg' }), I('KIYMA', 'Dana Kıyma', { unit: 'Kg' }),
  I('SU', 'Su 1,5 litre'), I('SUT', 'Süt 1 L'), I('MAKARNA', 'Makarna 500 gr', { unit: 'Paket' }), I('EKMEK', 'Ekmek'), I('CIKOLATA', 'Çikolata', { unit: 'Kutu' }),
  I('ZEYTIN', 'Zeytinyağı', { unit: 'Litre' }), I('KARPUZ', 'Karpuz'),
  I('AYK42', 'Spor Ayakkabı', { renk: 'Siyah', beden: '42' }), I('AYK43', 'Spor Ayakkabı', { renk: 'Siyah', beden: '43' }),
  I('GOMLEK', 'Keten Gömlek', { renk: 'Açık mavi' }), I('PANT', 'Kot Pantolon', { beden: '38' }), I('CORAP', 'Çorap', { unit: 'Çift' }), I('ELBISE', 'Takım Elbise'), I('TISORT', 'Tişört', { beden: 'XL' }),
  I('TEL', 'Telefon Nova 15', { brand: 'Deneme' }), I('HAFIZA', 'Hafıza Kartı 64 GB'), I('KABLO', 'Şarj Kablosu'), I('KULAK', 'Kablosuz Kulaklık'), I('TV', 'Televizyon 55 ekran'),
  I('CIVATA', 'Cıvata M8'), I('MATKAP', 'Matkap Ucu'), I('BOYA', 'Duvar Boyası', { unit: 'Kutu' }), I('HORTUM', 'Bahçe Hortumu', { unit: 'Metre' }), I('AMPUL', 'Ampul'), I('SATIR', 'Satır'),
  I('DEFTER', 'Defter'), I('KALEM', 'Kurşun Kalem'), I('KITAP', 'Hikâye Kitabı'), I('BARDAK', 'Çay Bardağı'), I('KREM', 'Yüz Kremi'), I('PARFUM', 'Parfüm'), I('SAMPUAN', 'Şampuan'),
  I('YUZUK', 'Altın Yüzük'), I('ALTIN', 'Gram Altın', { unit: 'Gram' }), I('BC', 'Cam Şişe', { code: '8690000000012' })
];
const parties = [{ id: 'P1', name: 'Ayşe Yılmaz', kind: 'cus' }, { id: 'P2', name: 'Mehmet Demir', kind: 'cus' }, { id: 'S1', name: 'Yıldız Toptan', kind: 'sup' }];
let n = 0, bad = [];
const chk = (t, want, ctx) => {
  n++; const r = K.parse(t, ctx || { items, parties }), l = r.lines[0] || {}, got = {};
  for (const k in want) got[k] = k in l ? l[k] : k in r ? r[k] : null;
  try { assert.deepStrictEqual(got, want); } catch (e) { bad.push(t + '\n   beklenen ' + JSON.stringify(want) + '\n   çıkan    ' + JSON.stringify(got) + ' ' + r.notes.join(' ')); }
};
const S = (t, sku, q, price, x) => chk(t, Object.assign({ kind: 'sale', sku, q, price }, x));

// tartı ve ölçü: söylenen tutar toplamdır, "kilosu / -den" birim fiyattır
S('3 kg elma 90 liraya sattım', 'ELMA', 3, 30, { total: 90, unit: 'kg' });
S('3kg elma 90 liraya sattım', 'ELMA', 3, 30);
S('Yarım kilo elma 15 liraya sattım', 'ELMA', .5, 30, { total: 15 });
S('yarım kilo peynir sattım 120 lira nakit', 'PEYNIR', .5, 240, { pay: 'nakit' });
S('iki buçuk kilo elma 75 lira', 'ELMA', 2.5, 30);
S('bir buçuk kilo kıyma 900 liraya kartla sattım', 'KIYMA', 1.5, 600, { pay: 'kart' });
S('500 gram kıyma 300 liraya sattım', 'KIYMA', .5, 600);
S('iki yüz elli gram peynir 60 liraya sattım', 'PEYNIR', .25, 240);
S('1 kilo 250 gram elma 50 liraya sattım', 'ELMA', 1.25, 40);
S('1,250 kg elma 50 liraya sattım', 'ELMA', 1.25, 40);
S('elmanın kilosu 30 liradan 4 kilo sattım', 'ELMA', 4, 30);
S('kilosu 600 liradan 500 gram kıyma sattım', 'KIYMA', .5, 600);
S('4 kilo elmayı 30 liradan sattım', 'ELMA', 4, 30);
S('5 metre hortum 250 liraya sattım', 'HORTUM', 5, 50, { unit: 'm' });
S('hortumun metresi 45 liradan 10 metre verdim', 'HORTUM', 10, 45);
S('2 litre zeytinyağı 700 liraya sattım', 'ZEYTIN', 2, 350, { unit: 'l' });
S('750 ml zeytinyağı 300 liraya sattım', 'ZEYTIN', .75, 400);
S('5 gram altın 25000 liraya sattım', 'ALTIN', 5, 5000, { unit: 'g' });
S('yarım düzine kalem 60 liraya sattım', 'KALEM', 6, 10);
S('2 düzine kalem düzinesi 120 liradan', 'KALEM', 24, 10);
// sayılan birimler: söylenen fiyat birim fiyattır; "toplam / hepsi" denirse bölünür
S('2 kutu çikolata 300 liradan sattım', 'CIKOLATA', 2, 300);
S('2 kutu çikolata sattım', 'CIKOLATA', 2, null);
S('3 paket makarna 25 liradan', 'MAKARNA', 3, 25);
S('2 paket 500 gr makarna 25 liradan sattım', 'MAKARNA', 2, 25);
S('500 gr makarna 25 liraya sattım', 'MAKARNA', 1, 25);
S('1 litre süt 40 liraya sattım', 'SUT', 1, 40);
S('6 şişe 1,5 litre su 10 liradan sattım', 'SU', 6, 10);
S('üç kutu duvar boyası bin iki yüz liradan sattım', 'BOYA', 3, 1200);
S('5 çift çorap 40 liradan nakit', 'CORAP', 5, 40, { pay: 'nakit' });
S('4 çift çorap toplam 160 liraya sattım', 'CORAP', 4, 40, { total: 160 });
S('3 defter hepsi 120 lira', 'DEFTER', 3, 40);
S('tanesi 7 liradan 10 ekmek sattım', 'EKMEK', 10, 7);
S('10 adet ampul 45 liradan havale', 'AMPUL', 10, 45, { pay: 'havale' });
S('12 bine 3 adet telefon sattım', 'TEL', 3, 12000);
S('12 bine 3 kutu çikolata sattım', 'CIKOLATA', 3, 12000);
// çıplak miktar
S('3 çorap sattım', 'CORAP', 3, null);
S('2 gömlek 800 liradan sattım', 'GOMLEK', 2, 800);
S('bugün 3 ekmek sattım 10 liradan', 'EKMEK', 3, 10);
S('50 cıvata 3 liradan sattım', 'CIVATA', 50, 3);
S('ekmek 10 lira', 'EKMEK', 1, 10);
// numara, beden ve model sayısı miktar ya da fiyat değildir
S('42 numara siyah ayakkabı 1200 liraya sattım', 'AYK42', 1, 1200);
S('43 numara siyah ayakkabıyı 1250’ye kartla sattım', 'AYK43', 1, 1250, { pay: 'kart' });
S('siyah ayakkabı 42 numara sattım', 'AYK42', 1, null);
S('2 tane 42 numara ayakkabı bin liradan', 'AYK42', 2, 1000);
S('38 beden pantolon 900 liraya sattım', 'PANT', 1, 900);
S('beden 38 pantolon 900 sattım', 'PANT', 1, 900);
S('XL tişört 350 liraya sattım', 'TISORT', 1, 350);
S('Nova 15 telefon 24 bine sattım', 'TEL', 1, 24000);
S('Nova 15 telefonu 900’e sattım', 'TEL', 1, 900);
S('64 gb hafıza kartı 300 liraya sattım', 'HAFIZA', 1, 300, { pay: null });
S('55 ekran televizyon on sekiz bin liraya 6 taksitle sattım', 'TV', 1, 18000);
S('2 tane 8 mm matkap ucu 75 liradan', 'MATKAP', 2, 75);
S("10'luk matkap ucu 90 liraya sattım", 'MATKAP', 1, 90);
S('60 watt ampul 40 liraya sattım', 'AMPUL', 1, 40);
S('80 yaprak defter 55 liraya sattım', 'DEFTER', 1, 55);
S('50 ml parfüm 1500 liraya sattım', 'PARFUM', 1, 1500);
S('22 ayar altın yüzük 38 bin liraya sattım', 'YUZUK', 1, 38000);
S("12'li kurşun kalem 85 liraya sattım", 'KALEM', 1, 85);
S('36-38 beden pantolon 700 liraya sattım', 'PANT', 1, 700);
S('%10 indirimle şampuan 90 liraya sattım', 'SAMPUAN', 1, 90);
S('2 metre şarj kablosu 150 liradan 3 tane', 'KABLO', 3, 150);
// ekli sözcükler, para biçimleri, ödeme sözü gibi görünen ürün adları
S('açık mavi gömleği 750 liraya sattım', 'GOMLEK', 1, 750, { pay: null });
S('hikâye kitabını yüz elli liraya sattım', 'KITAP', 1, 150);
S('takım elbise 4.500 liraya kartla sattım', 'ELBISE', 1, 4500, { pay: 'kart' });
S('kurşun kalem 7 lira 50 kuruşa sattım', 'KALEM', 1, 7.5);
S('şampuan ₺89,90 nakit', 'SAMPUAN', 1, 89.9);
S('90₺ şampuan sattım', 'SAMPUAN', 1, 90);
S('yüz kremi 250 liraya sattım', 'KREM', 1, 250);
S('satırı 400 liraya sattım', 'SATIR', 1, 400);
S('8690000000012 60 liraya sattım', 'BC', 1, 60);
S('3 kg elma 90 liraya veresiye sattım müşteri Ayşe Yılmaz', 'ELMA', 3, 30, { pay: 'acik', party: 'P1' });
chk('telefonu 500 dolara sattım', { kind: 'sale', sku: 'TEL', price: null });
chk('44 numara siyah ayakkabı 1200 liraya sattım', { kind: 'sale', lines: [] });
// alış, tahsilat, ödeme, soru
chk('3 kg elma aldım', { kind: 'unknown' });
chk('10 kutu boya satın aldım', { kind: 'unknown' });
chk("Ayşe Yılmaz'dan 500 lira aldım", { kind: 'collect', party: 'P1', amount: 500 });
chk('Mehmet Demir 3 kutu boya için 900 lira ödedi', { kind: 'collect', party: 'P2', amount: 900 });
chk("Yıldız Toptan'a 12 bin lira havale ile ödedim", { kind: 'payment', party: 'S1', amount: 12000, pay: 'havale' });
chk('Kaç kilo elma kaldı?', { kind: 'query', query: 'stok', sku: 'ELMA' });
chk('Karpuz var mı?', { kind: 'query', query: 'stok', sku: 'KARPUZ' });
chk('Çay bardağı bitti mi?', { kind: 'query', query: 'stok', sku: 'BARDAK' });
chk('Bugün kaç tane sattım?', { kind: 'query', query: 'satis', period: 'bugun' });
chk('Bu ay ne kadar kâr ettim?', { kind: 'query', query: 'kar', period: 'ay' });

// eski saat cümleleri: 3.14 ayrıştırıcısının doğru çıktıları (değişmemeli)
const SI = [['PRE', 'Seiko', 'Presage Cocktail Time', 'Mavi'], ['K38', 'Hanedan', 'Klasik 38', 'Siyah'], ['K40', 'Hanedan', 'Klasik 40', 'Gümüş'], ['PRX', 'Tissot', 'PRX Powermatic 80', 'Mavi'], ['EDI', 'Casio', 'Edifice', 'Siyah'], ['C1302', 'Casio', '1302', 'Gümüş'], ['BAM', 'Orient', 'Bambino', 'Krem']]
  .map(a => ({ sku: a[0], brand: a[1], model: a[2], renk: a[3] }));
const sc = { items: SI, parties: [{ id: 'T', name: 'Tan Saatçilik', kind: 'sup' }, { id: 'A', name: 'Ayşe Yılmaz', kind: 'cus' }] };
const W = (t, sku, q, price, x) => chk(t, Object.assign({ kind: 'sale', sku, q, price }, x), sc);
W("Presage'ı 12 bine sattım", 'PRE', 1, 12000, { pay: null, chan: null });
W('Dün gelen Seiko’yu on iki bine kartla sattım, müşteri Ayşe Yılmaz', 'PRE', 1, 12000, { pay: 'kart', party: 'A' });
W("2 Klasik 38 9000'den nakit", 'K38', 2, 9000, { pay: 'nakit' });
W('Klasik 40 9500 sattım', 'K40', 1, 9500);
W('Klasik 38 9900 liraya sattım', 'K38', 1, 9900);
W('PRX 80 12 bin beş yüze havale', 'PRX', 1, 12500, { pay: 'havale' });
W("2 tane Edifice 1500'den nakit", 'EDI', 2, 1500);
W("1302'yi 900 liraya sattım", 'C1302', 1, 900);
W('iki tane Bambino on bin beş yüz liradan', 'BAM', 2, 10500);
W('12 bine 3 adet Bambino', 'BAM', 3, 12000);
W("Bambino'yu 12,5 bine mezatta sattım", 'BAM', 1, 12500, { chan: 'mezat' });
W('Edifice üç bin yedi yüz elliye kartla sattım', 'EDI', 1, 3750, { pay: 'kart' });
W('mavi PRX 39.500 veresiye', 'PRX', 1, 39500, { pay: 'acik' });
W('Bambino sattım', 'BAM', 1, null);
chk("Tan Saatçilik'e 50 bin havale ile ödedim", { kind: 'payment', party: 'T', amount: 50000, pay: 'havale' }, sc);
chk('Ayşe Yılmaz 2.500 lira ödeme yaptı', { kind: 'collect', party: 'A', amount: 2500 }, sc);
chk('Kalan borcum ne kadar?', { kind: 'query', query: 'borc' }, sc);
chk('Presage stokta var mı?', { kind: 'query', query: 'stok', sku: 'PRE' }, sc);
chk('Bugün kaç saat sattım?', { kind: 'query', query: 'satis' }, sc);
for (const t of ['Presage kaç tane var', 'Presage stokta var mı', 'Presage kaç adet kaldı']) chk(t, { kind: 'query', query: 'stok', sku: 'PRE' }, sc);
// veresiyede müşteri: bir kişiye uyuyorsa seçilir; birden çok kişiye uyuyorsa ya da soyadı başkaysa sorulur
const vc = { items: SI, parties: [['c1', 'Ahmet Yılmaz'], ['c2', 'Ahmet Kaya'], ['c3', 'Ayşe Demir'], ['s1', 'Yıldız Toptan', 'sup']].map(a => ({ id: a[0], name: a[1], kind: a[2] || 'cus' })) };
W2("Ayşe Demir'e bir Presage verdim 13 bine veresiye", 'c3', 13000); W2("Edifice'i Ayşe Demir'e veresiye 4000'e sattım", 'c3', 4000); W2("Ayşe'ye Bambino verdim 9000'e veresiye", 'c3', 9000);
W2("Ahmet'e Bambino'yu 9000'e veresiye sattım", null, 9000, ['c1', 'c2']); W2("Ahmet Kaya'ya Bambino'yu 9000'e veresiye sattım", 'c2', 9000);
W2("Ayşe Çelik'e Bambino'yu 9000'e veresiye sattım", null, 9000); W2("Zeynep'e Bambino'yu 9000'e veresiye sattım", null, 9000); W2("Bambino 9000 veresiye", null, 9000);
function W2(t, party, price, partyTie) { chk(t, Object.assign({ kind: 'sale', pay: 'acik', party, price }, partyTie ? { partyTie } : {}), vc); }
assert.ok(!/saat/i.test(K.parse('sattım', { items }).notes.join(' ')), 'ileti yalnız saatten söz ediyor');

if (bad.length) { console.error(bad.join('\n')); console.error(bad.length + ' / ' + n + ' cümle yanlış'); process.exit(1); }
console.log('tamam (' + n + ' cümle)');
