// Asistan yönergesi ve fotoğraf tanıma: her dükkâna uyar, eski araç ve alan adları durur
'use strict';
const assert = require('assert'), K = require('../www/js/kurt.js'), T = require('../www/js/tanima.js'), G = require('../www/js/kilavuz.js');
const say = K.system({ sektor: 'market', modul: { mezat: false, borc: false } });
assert.ok(/bir market/.test(say) && !/mezat masraf|mezat ürün|borç kapanışı/i.test(say), 'mezat kapalıyken anlatılıyor');
assert.ok(/42 numara/.test(K.system({ sektor: 'giyim' })) && /saat ve takı/.test(K.system({ sektor: 'taki' })));
assert.equal(K.system({ sektor: 'constructor' }), K.SYSTEM); assert.equal(K.system(), K.SYSTEM); assert.ok(!/saat dükkânı|saatçi programı/.test(K.SYSTEM));
// araç adları ve alanları geriye uyumlu
const tool = n => K.TOOLS.find(t => t.name === n).input_schema.properties;
assert.deepStrictEqual(K.TOOLS.map(t => t.name), ['borc_durumu', 'hedef', 'akilli_fiyat', 'satis_zamanlari', 'raf_onerileri', 'simulasyon', 'ay_ozeti', 'ayarlar', 'satis_yap', 'odeme_yap', 'tahsilat_al', 'urun_ekle', 'urun_guncelle', 'stok_duzelt', 'belge_iptal', 'odeme_plani_ekle', 'ayar_degistir', 'ekran_ac']);
assert.ok(tool('simulasyon').ayda_saat && tool('urun_ekle').cap && tool('urun_ekle').mezat && tool('satis_yap').mezat_masrafi);
// fotoğraf: genel şemada saat alanı yok, takıda var
const sc = s => T.request('x', '', s).output_config.format.schema;
assert.ok(!sc('giyim').properties.kadran_rengi && !sc().properties.kordon && sc('taki').properties.kadran_rengi && sc('market').properties.barkod);
for (const s of [undefined, 'taki']) assert.deepStrictEqual(sc(s).required, Object.keys(sc(s).properties));
const read = o => T.parse(200, { content: [{ type: 'text', text: JSON.stringify(o) }] }).guess;
let g = read({ urun_mu: true, ad: 'Kareli gömlek', marka: 'Deneme', model: '', renk: 'mavi', olcu: 'L', kategori: 'Gömlek', barkod: '4006381333931', guven: .8, not: '' });
assert.deepStrictEqual(T.fields(g), { model: 'Kareli gömlek', brand: 'Deneme', cat: 'Gömlek', renk: 'mavi', beden: 'L', barcode: '4006381333931' });
assert.deepStrictEqual(T.summary(g), ['Gömlek', 'mavi', 'L', 'barkod 4006381333931']); assert.ok(!T.TYPE_L[g.tur]);
assert.equal(read({ urun_mu: true, barkod: '4006381333932' }).barkod, '', 'yanlış okunan barkod alınmaz'); assert.equal(read({ urun_mu: false }).saat_mi, false);
g = read({ urun_mu: true, saat_mi: true, ad: '', marka: 'Deneme', model: 'Klasik', tur: 'dalgic', kadran_rengi: 'mavi', kasa: 'çelik', kordon: 'deri', mekanizma: 'otomatik', cinsiyet: 'erkek', cap_mm: '40 mm', guven: 1, not: '' });
assert.deepStrictEqual(T.fields(g), { model: 'Klasik', brand: 'Deneme', cat: 'Saat', renk: 'mavi · deri', beden: '40 mm', barcode: '' });
g = read({ urun_mu: true, saat_mi: false, ad: 'Gümüş kolye', tur: 'diger', kategori: 'Kolye', kasa: 'gümüş', mekanizma: 'bilinmiyor' }); assert.equal(T.fields(g).cat, 'Kolye'); assert.equal(g.kadran_rengi, '');
// kılavuz: genel dükkân, gerçek marka yok, bölüm göndermeleri geçerli
const ch = G.chapters(null), all = G.pages({}).map(p => p.html).join('\n');
assert.ok(!/seiko|casio|tissot|orient|edifice|bambino|presage|citizen|rolex|instagram/i.test(all), 'gerçek marka');
for (const t of ['Servis', 'Kasa ve giderler', 'Garanti belgesi ve bilgi fişi', 'Hatırlatmalar', 'Eski kayıtları düzelt', 'Merkeze bağlan', 'Telefon uygulaması']) assert.ok(ch.some(c => c.t === t), t + ' bölümü yok');
assert.ok(!/\[\[|undefined|NaN/.test(all));
// her gönderme gerçek bir bölüme gider, her düğme bilinen bir eylemdir
const refs = [...all.matchAll(/\(Bölüm (\d+)\)/g)]; assert.ok(refs.length > 10 && refs.every(m => +m[1] >= 1 && +m[1] <= ch.length));
const app = require('fs').readFileSync(require('path').join(__dirname, '../www/js/app.js'), 'utf8');
for (const c of ch) { const [k, v] = c.act[0].split(':'); assert.ok(/^(tab|set|slip|story|vitrin)$/.test(k) || app.includes("case '" + k + "'") || k === 'srvgo', c.act[0]); if (k === 'tab') assert.ok(['home', 'stock', 'tx', 'cari', 'report', 'set'].includes(v)); }
console.log('tamam');
