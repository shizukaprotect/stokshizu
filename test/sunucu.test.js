// Sunucu: eşzamanlılık, rol sınırları, kurcalama denemeleri, maliyet gizleme, yazma sırasında çökme, HTTP güvenliği.
'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), cp = require('child_process');
const C = require('../www/js/core.js'), K = require('../www/js/cari.js'), Y = require('../sunucu/yetki.js'), { Depo } = require('../sunucu/depo.js');
const gecici = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ss-sunucu-')), kop = o => JSON.parse(JSON.stringify(o));

/* Çocuk süreç: durmadan kaydeder, diske yazılan her sürümü bildirir; ana süreç rastgele anda öldürür. */
if (process.argv[2] === 'yaz') {
  const d = new Depo(process.argv[3]).yukle(), D = d.D || Y.duzelt({});
  (async () => { for (;;) { D.cfg.sayac = d.rev + 1; await d.kaydet(kop(D)); fs.writeSync(1, d.rev + '\n'); } })();
  return;
}

/* ---- İstemcinin yaptığı işlemlerin aynısı (app.js: postMoves, saveDoc, voidDoc, saveSlip) ---- */
const id = () => C.uid() + Math.random().toString(36).slice(2, 5);
const audit = (D, by, act, det) => D.audit.unshift({ id: id(), ts: Date.now(), act, sku: '', det: det || '', by });
function post(D, by, l) { l.forEach(m => { m.id = m.id || id(); m.ts = m.ts || Date.now(); m.wh = m.wh || 'MRK'; m.by = by; }); const I = C.buildIndex(D), e = C.validateMoves(D, I, l); assert.ok(!e, e); l.forEach(m => C.stampMove(D, I, m)); D.moves.push(...l); }
function belge(D, by, kind, lines, o) {
  const d = Object.assign({ id: id(), kind, no: C.peekDocNo(D, kind), ts: Date.now(), party: '', wh: 'MRK', cur: 'TRY', fx: 1, lines, note: '', ext: '', status: kind === 'po' ? 'open' : 'posted', pay: 'nakit' }, o);
  if (kind !== 'po') { let m = C.docMoves(D, d); if (kind === 'sret') m = C.linkSaleReturns(D, C.buildIndex(D), m); post(D, by, m); }
  C.takeDocNo(D, kind); D.docs[d.id] = d; audit(D, by, C.DOC_KINDS[kind].l + ' kaydedildi', d.no); return d;
}
function iptal(D, by, did) { const I = C.buildIndex(D), l = D.moves.filter(m => m.doc === did && !m.rev && !I.revOf[m.id]).map(m => C.makeStorno(D, I, m.id, { reason: 'x' })).map(r => { assert.ok(!r.err, r.err); return r.move; }); post(D, by, l); const d = D.docs[did]; if (d.ts <= (D.cfg.lockTs || 0)) d.voidLate = true; Object.assign(d, { status: 'void', voidReason: 'yanlış', voidTs: Date.now() }); audit(D, by, 'Belge iptal edildi', d.no); }
function fis(D, by, kind, party, amt, o) { const r = K.makeSlip(D, Object.assign({ kind, party, amt, method: 'nakit' }, o)); assert.ok(!r.err, r.err); r.slip.no = K.takeNo(D, kind); D.cari.push(r.slip); if (kind === 'ode') K.fxClose(D, party, c => C.rate(D, c), r.slip.ts, r.slip.id); audit(D, by, K.KINDS[kind].l + ' kaydedildi', r.slip.no); return r.slip; }
let TEMEL = null; const temel = () => kop(TEMEL || (TEMEL = kur()));
function kur() {
  const D = Y.duzelt({}), g = 864e5, t = Date.now() - 20 * g; D.cfg.rates.USD = 40; D.cfg.lockTs = t - 5 * g;
  for (const [s, b, f, ser] of [['A', 1000, 2400], ['B', 500, 900], ['S', 3000, 6000, true]]) { D.items[s] = { sku: s, model: 'Saat ' + s, unit: 'Adet', vat: 20, active: true, serial: !!ser, min: 0, sup: 'T1' }; D.prices[s] = { buy: b, sell: f, cur: 'TRY' }; }
  D.parties.T1 = { id: 'T1', kind: 'sup', name: 'Tedarikçi' }; D.parties.M1 = { id: 'M1', kind: 'cus', name: 'Müşteri', phone: '05320000000' };
  belge(D, 'Yön', 'rcpt', [{ sku: 'A', q: 10, price: 1100, vat: 20 }, { sku: 'B', q: 5, price: 480, vat: 20 }, { sku: 'S', q: 2, price: 3000, vat: 20, sn: ['s1', 's2'] }], { party: 'T1', pay: 'acik', ts: t });
  belge(D, 'Yön', 'sale', [{ sku: 'A', q: 2, price: 2400, vat: 20 }], { party: 'M1', pay: 'acik', ts: t + g });
  D.plan.push({ id: id(), party: 'T1', due: Date.now(), amt: 500 });
  D.periods.push({ ym: '2020-01', end: D.cfg.lockTs, closedAt: 1, value: 9, profit: 7, units: 0, gross: 0, net: 0, cogs: 0, lines: {} });
  return kop(D);
}
const ADI = { yonetici: 'Yön', personel: 'Per', kasiyer: 'Kas' };
/** Rolün ekranında yapılan f değişikliğini sunucuya verir. */
function dene(role, f, o) { o = o || {}; const old = o.old || temel(), once = JSON.stringify(old), D = Y.duzelt(kop(Y.gor(old, role))); f(D, ADI[role], old); const r = Y.uygula(old, Y.duzelt(kop(D)), Object.assign({ role, names: [ADI[role]] }, o.ctx)); assert.strictEqual(JSON.stringify(old), once, 'sunucudaki veri yerinde değişti'); return r; }
let n = 0;
const izin = (role, ad, f, o) => { const r = dene(role, f, o); assert.ok(!r.err, role + ' / ' + ad + ': ' + r.err); n++; return r.D; };
const ret = (role, ad, f, re, o) => { const r = dene(role, f, o); assert.ok(r.err, role + ' / ' + ad + ': REDDEDİLMELİYDİ'); if (re) assert.ok(re.test(r.err), ad + ': beklenmeyen neden: ' + r.err); n++; };
const satir = (sku, q, price, sn) => ({ sku, q, price, vat: 20, sn });

function roller() {
  const app = fs.readFileSync(path.join(__dirname, '../www/js/app.js'), 'utf8'), m = /const ROLE_PERMS=(\{[\s\S]*?\});/.exec(app);
  assert.deepStrictEqual(Y.ROLE_PERMS, new Function('return ' + m[1])(), 'ROLE_PERMS app.js ile aynı değil');

  const satis = (D, by) => belge(D, by, 'sale', [satir('A', 1, 2000)], { party: 'M1', pay: 'acik' });
  for (const r of ['yonetici', 'personel', 'kasiyer']) {
    izin(r, 'değişiklik yok', () => { });
    izin(r, 'satış', satis);
    izin(r, 'seri nolu satış', (D, by) => belge(D, by, 'sale', [satir('S', 1, 6000, ['s1'])], { party: 'M1' }));
    izin(r, 'yeni müşteriyle satış', (D, by) => { D.parties.P9 = { id: 'P9', kind: 'cus', name: 'Yeni', phone: '05330000000', email: '', taxNo: '', note: '' }; belge(D, by, 'sale', [satir('B', 1, 900)], { party: 'P9', pay: 'acik' }); });
    izin(r, 'müşteri iadesi', (D, by) => belge(D, by, 'sret', [satir('A', 1, 2400)], { party: 'M1' }));
    izin(r, 'tahsilat', (D, by) => fis(D, by, 'tah', 'M1', 300));
    izin(r, 'aynı anda iki satış', (D, by) => { satis(D, by); satis(D, by); });
    izin(r, 'geçmiş tarihli satış', (D, by) => { const e = D.moves[D.moves.length - 1].ts; belge(D, by, 'sale', [satir('B', 1, 900)], { ts: e - 36e5 }); D.moves.sort((a, b) => a.ts - b.ts); });
    // hiçbir rol
    ret(r, 'stoktan çok satış', (D, by) => { const d = belge(D, by, 'sale', [satir('A', 1, 2000)]); d.lines[0].q = 50; D.moves.find(x => x.doc === d.id).q = 50; }, /Yetersiz/);
    ret(r, 'eski hareketi değiştirme', D => { D.moves[0].q = 1; }, /değiştirilemez/);
    ret(r, 'hareket silme', D => { D.moves.pop(); }, /silinemez/);
    ret(r, 'belge silme', D => { delete D.docs[Object.keys(D.docs).find(k => D.docs[k].kind === 'sale')]; }, /silinemez/);
    ret(r, 'belge tutarını değiştirme', D => { Object.values(D.docs).find(d => d.kind === 'sale').lines[0].price = 1; }, /değiştirilemez/);
    ret(r, 'belge ile hareket farklı fiyat', (D, by) => { const d = satis(D, by); D.moves.find(x => x.doc === d.id).up = 1; }, /uyuşmuyor/);
    ret(r, 'belge hareketsiz', (D, by) => { const d = satis(D, by); D.moves = D.moves.filter(x => x.doc !== d.id); }, /hareketi yok/);
    ret(r, 'başkası adına hareket', (D, by) => { const d = satis(D, by); D.moves.find(x => x.doc === d.id).by = 'Başkası'; }, /başka bir kullanıcı/);
    ret(r, 'başkası adına denetim', (D, by) => { satis(D, by); D.audit[0].by = 'Başkası'; }, /oturumdaki/);
    ret(r, 'imzasız denetim', (D, by) => { satis(D, by); delete D.audit[0].by; }, /oturumdaki/);
    ret(r, 'denetimsiz satış', (D, by) => { satis(D, by); D.audit.shift(); }, /denetim/);
    ret(r, 'numara atlama', (D, by) => { satis(D, by); D.seq.SAT += 5; }, /sırayla/);
    ret(r, 'kapalı döneme satış', (D, by) => { const d = satis(D, by); d.ts = D.cfg.lockTs - 1; D.moves.find(x => x.doc === d.id).ts = d.ts; }, /kapatılmış/);
    ret(r, 'ileri tarih', (D, by) => { const d = satis(D, by); d.ts += 864e5; D.moves.find(x => x.doc === d.id).ts = d.ts; }, /ileri/);
    ret(r, 'kayıtlı belgeye hareket ekleme', (D, by) => { const d = Object.values(D.docs).find(x => x.kind === 'sale'); post(D, by, [{ ty: 'out', rs: 'Satış', sku: 'A', q: 1, up: 1, doc: d.id, rf: d.no }]); audit(D, by, 'x'); }, /eklenemez/);
    ret(r, 'satılandan çok iade', (D, by) => { const s = D.moves.find(x => C.isSale(x)), d = belge(D, by, 'sret', [satir('A', 2, 2400)], { party: 'M1' }); d.lines[0].q = 3; const m = D.moves.find(x => x.doc === d.id); m.q = 3; assert.strictEqual(m.os, s.id); }, /çok iade/);
    ret(r, 'fiş silme', D => { D.cari.pop(); }, /silinemez/, { old: (() => { const d = temel(); fis(d, 'Yön', 'tah', 'M1', 5); return kop(d); })() });
    ret(r, 'fiş tutarı değiştirme', D => { D.cari[0].amt = 1; }, /değiştirilemez/, { old: (() => { const d = temel(); fis(d, 'Yön', 'tah', 'M1', 5); return kop(d); })() });
  }
  // kasiyer yapamaz; personel ve yönetici yapar
  const alis = Y.gor(temel(), 'personel'), satisId = Object.values(alis.docs).find(d => d.kind === 'sale').id;
  const orta = {
    'ürün değiştirme': (D, by) => { D.items.A = Object.assign({}, D.items.A, { model: 'Yeni ad' }); audit(D, by, 'Ürün güncellendi'); },
    'satış fiyatı': (D, by) => { D.prices.A = Object.assign({}, D.prices.A, { sell: 1 }); audit(D, by, 'Ürün güncellendi'); },
    'yeni ürün': (D, by) => { D.items.Y = { sku: 'Y', model: 'Y', unit: 'Adet', vat: 20, active: true, serial: false }; D.prices.Y = { buy: 1, sell: 2, cur: 'TRY' }; audit(D, by, 'Ürün oluşturuldu'); },
    'mal kabul': (D, by) => { belge(D, by, 'rcpt', [satir('A', 3, 900)]); },
    'sipariş': (D, by) => { belge(D, by, 'po', [satir('A', 3, 900)]); },
    'sayım': (D, by) => { post(D, by, [{ ty: 'adj', sku: 'A', q: -1, rs: 'Periyodik sayım' }]); audit(D, by, 'Stok düzeltildi'); },
    'belge iptali': (D, by) => iptal(D, by, satisId),
    'satış ve hemen iptali': (D, by) => iptal(D, by, satis(D, by).id),
    'müşteri kartı değiştirme': (D, by) => { D.parties.M1 = Object.assign({}, D.parties.M1, { limit: 5 }); audit(D, by, 'Cari güncellendi'); },
    'tedarikçi açma': (D, by) => { D.parties.T9 = { id: 'T9', kind: 'sup', name: 'T9' }; audit(D, by, 'Cari eklendi'); },
    'limitli müşteri açma': (D, by) => { D.parties.P8 = { id: 'P8', kind: 'cus', name: 'P8', limit: 1e6 }; audit(D, by, 'Cari eklendi'); },
    'borç dekontu': (D, by) => { fis(D, by, 'bdek', 'M1', 10); }, 'ödeme': (D, by) => { fis(D, by, 'ode', 'M1', 10); },
    'ödeme planı': (D, by) => { D.plan.push({ id: id(), party: 'M1', due: Date.now(), amt: 5 }); audit(D, by, 'Ödeme planı eklendi'); }
  };
  for (const ad in orta) { ret('kasiyer', ad, orta[ad]); izin('personel', ad, orta[ad]); izin('yonetici', ad, orta[ad]); }
  // yalnızca yönetici
  const ust = {
    'ayar': (D, by) => { D.cfg.vatDefault = 1; audit(D, by, 'Ayar'); }, 'kur': (D, by) => { D.cfg.rates.USD = 1; audit(D, by, 'Kur'); },
    'dönem kilidini açma': (D, by) => { D.periods = []; D.cfg.lockTs = 0; audit(D, by, 'Dönem yeniden açıldı'); },
    'ürün silme': (D, by) => { delete D.items.B; delete D.prices.B; audit(D, by, 'Ürün silindi'); }, 'cari silme': (D, by) => { delete D.parties.M1; audit(D, by, 'x'); },
    'yedekten geri yükleme': (D, by) => { const e = C.emptyD(); for (const k in e) D[k] = e[k]; audit(D, by, 'Yedekten geri yüklendi'); }
  };
  for (const ad in ust) { ret('kasiyer', ad, ust[ad]); ret('personel', ad, ust[ad]); if (ad !== 'cari silme') izin('yonetici', ad, ust[ad]); }
  // iptal kuralları
  ret('personel', 'stok ters kaydı olmadan belge iptali', (D, by) => { Object.assign(D.docs[satisId], { status: 'void', voidReason: 'x', voidTs: Date.now() }); audit(D, by, 'x'); }, /ters kaydı/);
  ret('personel', 'nedensiz iptal', (D, by) => { iptal(D, by, satisId); D.docs[satisId].voidReason = ''; }, /neden/);
  ret('personel', 'iptalden geri dönme', (D, by) => { D.docs[satisId].status = 'posted'; audit(D, by, 'x'); }, /değiştirilemez/, { old: izin('yonetici', 'hazırlık', (D, by) => iptal(D, by, satisId)) });
  ret('personel', 'uydurma ters kayıt', (D, by) => { const o = D.moves.find(m => m.ty === 'in' && m.sku === 'B'); post(D, by, [{ ty: 'in', rs: o.rs, sku: 'B', q: -o.q, rev: o.id, rf: o.rf, uc: 1, vat: 20 }]); audit(D, by, 'x'); }, /uyuşmuyor/);
  const iadeli = izin('kasiyer', 'iade', (D, by) => belge(D, by, 'sret', [satir('A', 1, 2400)], { party: 'M1' }));
  ret('personel', 'iadesi olan satışı iptal', (D, by) => { const o = D.moves.find(m => m.doc === satisId), m = Object.assign({}, o, { id: id(), q: -o.q, rev: o.id, ts: Date.now(), by, fts: o.ts }); delete m.pt; D.moves.push(m); Object.assign(D.docs[satisId], { status: 'void', voidReason: 'x', voidTs: Date.now() }); audit(D, by, 'x'); }, /İadesi olan/, { old: iadeli });
  // kasiyer kendi tahsilatını hemen geri alabilir, başkasınınkini alamaz
  const f0 = temel(); const s0 = fis(f0, 'Yön', 'tah', 'M1', 50), geri = (D, by) => { K.voidSlip(D, s0.id, 'Geri alındı'); audit(D, by, 'Cari fişi iptal edildi'); };
  ret('kasiyer', 'başkasının tahsilatını iptal', geri, /fiş iptali/, { old: kop(f0) });
  izin('kasiyer', 'kendi tahsilatını geri alma', geri, { old: kop(f0), ctx: { kendiFisi: x => x === s0.id } });
  izin('personel', 'fiş iptali', geri, { old: kop(f0) });
  // döviz: kasiyer kur uyduramaz
  izin('kasiyer', 'dövizli tahsilat', (D, by) => fis(D, by, 'tah', 'M1', 10, { cur: 'USD', fx: 40 }));
  ret('kasiyer', 'uydurma kur', (D, by) => fis(D, by, 'tah', 'M1', 10, { cur: 'USD', fx: 400 }), /kuru/);
  izin('yonetici', 'kur farkı kapanışı', (D, by) => { D.cari.push(); fis(D, by, 'acl', 'T1', 100, { cur: 'USD', fx: 40, side: 'A' }); });
  // denetim kaydı
  const a0 = temel(); audit(a0, 'Yön', 'eski');
  for (const r of ['personel', 'yonetici']) { ret(r, 'denetim silme', D => { D.audit.pop(); }, /silinemez/, { old: kop(a0) }); ret(r, 'denetim değiştirme', D => { D.audit[0].det = 'x'; }, /değiştirilemez/, { old: kop(a0) }); }
  ret('personel', 'sahte toplu işlem', (D, by) => { D.moves = []; audit(D, 'Yön', 'Yedekten geri yüklendi'); });
}

/* ---- Çek sonucu ve son kullanma tarihi (EK_ALANLAR) ---- */
function ekAlanlar() {
  const CK = require('../www/js/cek.js'), SK = require('../www/js/skt.js'), old = temel(), c = fis(old, 'Yön', 'tah', 'M1', 400, { method: 'cek', due: Date.now() + 864e5 }); old.items.A.skt = true; SK.add(old, { sku: 'A', day: '2030-01-01', q: 3 }); CK.info(old, c.id, 'C-9', 'Banka'); const o = { old: Y.duzelt(kop(old)) };
  const D = izin('personel', 'çek karşılıksız', (D, by) => { assert.ok(CK.settle(D, c.id, 'donuk', { by }).ok); audit(D, by, 'Çek: karşılıksız'); }, o); assert.strictEqual(D.cek[c.id].st, 'donuk'); assert.strictEqual(K.balances(D).M1.bal, K.balances(o.old).M1.bal + 400);
  izin('personel', 'son kullanma ekleme', (D, by) => { SK.add(D, { sku: 'A', day: '2030-02-01', q: 1 }); audit(D, by, 'Son kullanma tarihi eklendi'); }, o);
  const v = Y.gor(o.old, 'kasiyer'); assert.deepStrictEqual([v.cek, v.skt], [{}, []], 'kasiyere gönderilmez');
  ret('kasiyer', 'çek sonucu yazma', D => { D.cek[c.id] = { st: 'tamam', ts: 1 }; }, null, o);
  const k = izin('kasiyer', 'satış çek ve tarih kayıtlarını silmez', (D, by) => belge(D, by, 'sale', [satir('B', 1, 900)], { party: 'M1' }), o); assert.strictEqual(k.cek[c.id].no, 'C-9'); assert.strictEqual(k.skt.length, 1);
}

/* ---- İkinci şube ---- */
function subeler() {
  const SB = require('../www/js/sube.js'), old = temel(); SB.add(old, 'Çarşı'); const o = { old: Y.duzelt(kop(old)) }, akt = q => (D, by) => { const r = SB.xfer(D, C.buildIndex(D), { sku: 'A', from: 'MRK', to: 'S2', q }); assert.ok(!r.err, r.err); post(D, by, [r.move]); audit(D, by, 'Şubeler arası aktarma'); };
  const D = izin('personel', 'şubeye aktarma', akt(3), o); assert.strictEqual(C.buildIndex(D).bal.A.S2, 3); const o2 = { old: D };
  izin('kasiyer', 'öteki şubeden satış', (D, by) => belge(D, by, 'sale', [satir('A', 2, 2400)], { party: 'M1', wh: 'S2' }), o2);
  ret('kasiyer', 'şubede olmayan ürünü satma', (D, by) => { const d = belge(D, by, 'sale', [satir('A', 1, 2400)], { party: 'M1', wh: 'S2' }); d.lines[0].q = 5; D.moves.find(m => m.doc === d.id).q = 5; }, /Yetersiz/, o2);
  ret('kasiyer', 'şubeye aktarma', akt(1), /./, o);
  ret('personel', 'şube ekleme', D => { SB.add(D, 'Yeni'); }, null, o);
}

/* ---- Servis, kasa, gider, garanti, hatırlatma ---- */
const S = require('../www/js/servis.js'), G = require('../www/js/kasa.js');
const ix = D => C.buildIndex(D);
function svAc(D, by, o) { const x = S.create(D, ix(D), Object.assign({ party: 'M1', model: 'Ütü', complaint: 'Çalışmıyor', est: 300, by }, o)); assert.ok(!x.err, x.err); audit(D, by, 'Servis kaydı açıldı'); return x.rec; }
function svParca(D, by, r, sku, price) { const x = S.partMove(D, ix(D), r, { sku, q: 1, price }); assert.ok(!x.err, x.err); post(D, by, [x.move]); r.parts.push(x.part); audit(D, by, 'Serviste parça kullanıldı'); return x.part; }
function svTeslim(D, by, r, o) { const x = S.deliver(D, ix(D), r, Object.assign({ labour: 200, method: 'nakit', amt: 200, by }, o)); assert.ok(!x.err, x.err); audit(D, by, 'Teslim edildi'); }
function koy(D, by, l, r, pre) { assert.ok(!r.err, r.err); r.rec.no = G.takeNo(D, pre); D[l].push(r.rec); audit(D, by, l); return r.rec; }
const kapat = (D, by, fark) => { const st = G.state(D, Date.now()); return koy(D, by, 'kasa', G.makeClose(D, { cnt: st.exp + (fark || 0), fx: Object.fromEntries(Object.keys(st.fx).map(c => [c, st.fx[c].exp])), why: fark ? 'Nedeni bulunamadı' : '', by }), 'KSA'); };
const gdr = (D, by, o) => koy(D, by, 'gider', G.makeGider(D, Object.assign({ cat: 'kira', amt: 750, pay: 'nakit', by }, o)), 'GDR');
const cik = (D, by, o) => koy(D, by, 'kasa', G.makeMove(D, Object.assign({ kind: 'cik', amt: 100, why: 'banka', by }, o)), 'KSA');
function yeniler() {
  const old = temel(), H = ['yonetici', 'personel', 'kasiyer'], UST = ['yonetici', 'personel'], kur2 = f => { const d = temel(); f(d); return kop(d); };
  for (const r of H) {
    izin(r, 'servis kaydı', (D, by) => svAc(D, by));
    izin(r, 'yeni müşteriyle servis', (D, by) => { D.parties.P7 = { id: 'P7', kind: 'cus', name: 'Yeni', phone: '', email: '', taxNo: '', note: '' }; svAc(D, by, { party: 'P7' }); });
    izin(r, 'servis kaporası ve teslim', (D, by) => { const x = svAc(D, by), p = S.pay(D, ix(D), x, { amt: 50, method: 'nakit' }); assert.ok(!p.err); audit(D, by, 'Servis ödemesi'); svTeslim(D, by, x, { amt: 100 }); });
    izin(r, 'fazla kapora iadesiyle teslim', (D, by) => { const x = svAc(D, by); S.pay(D, ix(D), x, { amt: 300, method: 'nakit' }); svTeslim(D, by, x, { labour: 200, amt: 0, refund: 'nakit' }); assert.strictEqual(x.refunds.length, 1); });
    izin(r, 'garanti belgesi', (D, by, o) => { const m = D.moves.find(C.isSale); D.garanti[m.id + '|'] = { no: 'GB-1', ay: 24, ts: Date.now() }; audit(D, by, 'Garanti belgesi verildi'); }, { old: kur2(d => { d.items.A.warr = 24; }) });
    ret(r, 'uydurma garanti süresi', (D, by) => { const m = D.moves.find(C.isSale); D.garanti[m.id + '|'] = { no: 'GB-1', ay: 99, ts: Date.now() }; audit(D, by, 'x'); }, /ürün kartı/, { old: kur2(d => { d.items.A.warr = 24; }) });
    ret(r, 'servis ücretini fişten düşük yazma', (D, by) => { const x = svAc(D, by); svTeslim(D, by, x); D.cari.find(s => s.kind === 'bdek').amt = 1; }, /uyuşmuyor|çok iade/);
    ret(r, 'servise bağlı olmayan geri ödeme', (D, by) => { const x = svAc(D, by), f = K.makeSlip(D, { kind: 'ode', party: 'M1', amt: 500, method: 'nakit', docNo: x.no }).slip; f.no = K.takeNo(D, 'ode'); D.cari.push(f); x.refunds.push(f.id); audit(D, by, 'x'); }, /Servis ödemesi/);
    ret(r, 'servis geçmişini silme', D => { D.servis[0].hist.shift(); }, /geçmişi/, { old: kur2(d => { const x = svAc(d, 'Yön'); S.setStatus(x, 'tamir', { by: 'Yön' }); }) });
    ret(r, 'başkası adına servis durumu', (D, by) => { S.setStatus(D.servis[0], 'tamir', { by: 'Başkası' }); audit(D, by, 'x'); }, /başka bir kullanıcı/, { old: kur2(d => svAc(d, 'Yön')) });
    ret(r, 'kapanmış servisi değiştirme', (D, by) => { D.servis[0].labour = 1; audit(D, by, 'x'); }, /Kapanmış/, { old: kur2(d => svTeslim(d, 'Yön', svAc(d, 'Yön'))) });
    ret(r, 'servis silme', D => { D.servis = []; }, /silinemez/, { old: kur2(d => svAc(d, 'Yön')) });
    izin(r, 'kasa açılışı', (D, by) => koy(D, by, 'kasa', G.makeOpen(D, { amt: 500, by }), 'KSA'));
  }
  const parca = (D, by) => svParca(D, by, svAc(D, by), 'B', 900), iadeEt = (D, by) => { const x = D.servis[0], y = S.giveBack(D, ix(D), x, { by, refund: 'nakit' }); assert.ok(!y.err, y.err); post(D, by, y.moves); y.done(); audit(D, by, 'iade'); };
  const parcali = kur2(d => { const x = svAc(d, 'Yön'); svParca(d, 'Yön', x, 'B', 900); S.pay(d, ix(d), x, { amt: 100, method: 'nakit' }); });
  const teslimli = kur2(d => svTeslim(d, 'Yön', svAc(d, 'Yön'))), geriAl = (D, by) => { const y = S.reopen(D, D.servis[0], { by }); assert.ok(!y.err, y.err); audit(D, by, 'geri'); };
  const garantili = kur2(d => { d.items.A.warr = 12; d.garanti[d.moves.find(C.isSale).id + '|'] = { no: 'GB-1', ay: 24, ts: 1 }; });
  for (const [ad, f, o] of [['parça takma', parca], ['parça geri', (D, by) => { const r = D.servis[0], y = S.partBack(D, ix(D), r, r.parts[0].id); assert.ok(!y.err); post(D, by, [y.move]); audit(D, by, 'x'); }, parcali], ['tamirsiz iade', iadeEt, parcali], ['teslimi geri alma', geriAl, teslimli],
    ['gider', (D, by) => gdr(D, by)], ['aylık gider', (D, by) => { const g = gdr(D, by); G.addTpl(D, g); }], ['gider türü', D => { G.addCat(D, 'Reklam'); }], ['garanti süresini değiştirme', (D, by) => { D.garanti[Object.keys(D.garanti)[0]].ay = 12; audit(D, by, 'x'); }, garantili],
    ['hatırlatma damgası', D => { D.parties.M1.remindTs = Date.now(); D.parties.M1.remindBy = 'wa'; }]]) { for (const r of UST) izin(r, ad, f, { old: o }); ret('kasiyer', ad, f, null, { old: o }); }
  ret('personel', 'parça stoktan düşmeden', (D, by) => { const p = parca(D, by); D.moves = D.moves.filter(m => m.id !== p.mv); }, /stok çıkışı/);
  ret('personel', 'servissiz parça çıkışı', (D, by) => { post(D, by, [{ ty: 'out', rs: S.REASON, sku: 'B', q: 1, srv: 'Syok' }]); audit(D, by, 'x'); }, /servis kaydıyla/);
  ret('personel', 'fişleri iptal etmeden teslimi geri alma', (D, by) => { geriAl(D, by); D.cari.forEach(s => { s.status = 'posted'; delete s.voidReason; delete s.voidTs; }); }, /iptal edilmemiş/, { old: teslimli });
  ret('personel', 'hatırlatma ayarı', (D, by) => { D.cfg.hat = { gun: 9 }; audit(D, by, 'x'); }, /ayar/); izin('yonetici', 'hatırlatma ve belge ayarı', (D, by) => { D.cfg.hat = { gun: 9 }; D.cfg.belgeAdres = 'Çarşı'; audit(D, by, 'x'); });
  ret('personel', 'belge ayarı', (D, by) => { D.cfg.belgeAdres = 'x'; audit(D, by, 'x'); }, /ayar/);

  // Kasa: açılıştan sonra gider, nakit mal alımı, dövizli tedarikçi ödemesi, satış. Kasiyer ayrıntı görmez ama aynı tutarı sayar.
  let D = kur2(d => { koy(d, 'Yön', 'kasa', G.makeOpen(d, { amt: 1000, by: 'Yön', now: Date.now() - 6e4, fx: { USD: 50 } }), 'KSA'); d.cfg.giderSablon = [{ id: 't1', cat: 'maas', amt: 30000, pay: 'nakit', day: 1, from: '2020-01', skip: [] }]; belge(d, 'Yön', 'sale', [satir('B', 1, 900)]); gdr(d, 'Yön', { note: 'Dükkân kirası' }); belge(d, 'Yön', 'rcpt', [satir('A', 1, 100)], { party: 'T1' }); fis(d, 'Yön', 'ode', 'T1', 5, { cur: 'USD', fx: 40 }); });
  const V = Y.duzelt(kop(Y.gor(D, 'kasiyer'))), a = G.state(D, Date.now() + 1), b = G.state(V, Date.now() + 1), t = JSON.stringify(V); assert.strictEqual(b.exp, a.exp); assert.strictEqual(b.exp, 1030); assert.strictEqual(b.fx.USD.exp, a.fx.USD.exp); assert.ok(!/kira|maas|"amt":30000|"name":"Tedarikçi|"amt":750/.test(t), 'gider ya da alış ayrıntısı sızdı');
  const S1 = izin('kasiyer', 'gün sonu', (d, by) => { kapat(d, by); }, { old: D }), k1 = S1.kasa[S1.kasa.length - 1]; assert.strictEqual(k1.src.gider.out, 750); assert.strictEqual(k1.src.malalim.out, 120); assert.deepStrictEqual(S1.gider, D.gider);
  // kasiyer kapattıktan sonra kendi yerel kopyasıyla satış yapabilir
  { const L = Y.duzelt(kop(Y.gor(D, 'kasiyer'))); kapat(L, 'Kas'); const x = { role: 'kasiyer', names: ['Kas'] }, r1 = Y.uygula(D, Y.duzelt(kop(L)), x); assert.ok(!r1.err, r1.err); belge(L, 'Kas', 'sale', [satir('A', 1, 5)]); const r2 = Y.uygula(kop(r1.D), Y.duzelt(kop(L)), x); assert.ok(!r2.err, r2.err); assert.deepStrictEqual(r2.D.kasa, r1.D.kasa); }
  const S2 = izin('kasiyer', 'beklenen tutarla oynama', (d, by) => { const k = kapat(d, by, -100); k.exp -= 100; k.diff = 0; }, { old: D }); assert.strictEqual(S2.kasa[S2.kasa.length - 1].diff, -100, 'farkı sunucu yazmalı');
  ret('kasiyer', 'farkı nedensiz gizleme', (d, by) => { const k = kapat(d, by, -100); k.exp = k.cnt; k.diff = 0; delete k.why; }, /Fark var/, { old: D });
  const kapali = kop(S1); for (const r of H) { ret(r, 'sayılmış günü değiştirme', (d, by) => { d.kasa.find(k => k.kind === 'kap').cnt = 1; audit(d, by, 'x'); }, /değiştirilemez/, { old: kapali }); ret(r, 'kasa kaydı silme', d => { d.kasa = d.kasa.filter(k => k.kind !== 'kap'); }, /silinemez/, { old: kapali }); ret(r, 'başkası adına kasa', (d, by) => { kapat(d, by).by = 'Yok'; }, /başka bir kullanıcı/, { old: D }); }
  for (const r of UST) {
    izin(r, 'kasadan para alma', (d, by) => { cik(d, by); }, { old: D }); izin(r, 'döviz bozdurma', (d, by) => { cik(d, by, { kind: 'doviz', cur: 'USD', camt: 10, amt: 400, dir: 'sat' }); }, { old: D });
    ret(r, 'sayılmış güne para hareketi', (d, by) => { const e = cik(d, by); e.ts = d.kasa.find(k => k.kind === 'kap').ts - 1; }, /sayıldı/, { old: kapali });
    izin(r, 'son sayımı geri alma', (d, by) => { const k = d.kasa.find(x => x.kind === 'kap'); assert.ok(!G.voidKasa(d, k.id, 'yanlış').err); audit(d, by, 'x'); kapat(d, by); }, { old: kapali });
    ret(r, 'açılışı iptal', (d, by) => { Object.assign(d.kasa[0], { status: 'void', voidReason: 'x', voidTs: Date.now() }); audit(d, by, 'x'); }, /Yalnız son/, { old: kapali });
    ret(r, 'gider tutarı değiştirme', (d, by) => { d.gider[0].amt = 1; audit(d, by, 'x'); }, /değiştirilemez/, { old: D }); ret(r, 'başkası adına gider', (d, by) => { gdr(d, by).by = 'Yok'; }, /başka bir kullanıcı/); ret(r, 'gider silme', d => { d.gider = []; }, /silinemez/, { old: D });
    izin(r, 'gider iptali', (d, by) => { assert.ok(!G.voidGider(d, d.gider[0].id, 'x').err); audit(d, by, 'x'); }, { old: D });
  }
  ret('kasiyer', 'kasadan para alma', (d, by) => { cik(d, by); }, /Yetkiniz yok/, { old: D }); ret('kasiyer', 'kasiyer sayımı geri alma', (d, by) => { G.voidKasa(d, d.kasa.find(x => x.kind === 'kap').id, 'x'); audit(d, by, 'x'); }, /Yetkiniz yok/, { old: kapali });
}

function maliyet() {
  const old = temel(), V = Y.gor(old, 'kasiyer'), t = JSON.stringify(V);
  assert.ok(!/"uc"|"buy"|"profit"|"cogs"|"value"/.test(t), 'maliyet sızdı'); assert.ok(!Object.values(V.docs).some(d => d.kind === 'rcpt' || d.kind === 'po')); assert.ok(!V.parties.T1 && !V.plan.length && !V.audit.length);
  assert.strictEqual(Y.gor(old, 'personel'), old);
  // Aynı satış kasiyer ekranından ve yönetici ekranından: gizli alanlar korunur, maliyet ve kâr aynı çıkar.
  let D = old; for (let i = 0; i < 5; i++) D = kop(izin('kasiyer', 'art arda satış ' + i, (d, by) => belge(d, by, i === 3 ? 'sret' : 'sale', [satir('A', 1, 2000 + i)], { party: 'M1' }), { old: D }));
  for (const k of ['prices', 'items', 'plan', 'periods', 'cfg']) assert.deepStrictEqual(D[k], old[k], k + ' bozuldu');
  assert.deepStrictEqual(D.moves.slice(0, old.moves.length), old.moves); assert.ok(D.parties.T1); for (const k in old.docs) assert.deepStrictEqual(D.docs[k], old.docs[k]);
  const I = C.buildIndex(D); for (const m of D.moves.slice(old.moves.length)) { assert.strictEqual(m.uc, 1100, 'satış maliyeti sunucuda yazılmadı'); assert.strictEqual(I.unit[m.id], 1100); }
  assert.strictEqual(I.cost.A.avg, 1100);
  // Kasiyer kendi kaydından sonra yerel kopyasıyla (uc:0) ikinci kaydı gönderir
  const L = Y.duzelt(kop(V)); belge(L, 'Kas', 'sale', [satir('B', 1, 900)]); const r1 = Y.uygula(old, Y.duzelt(kop(L)), { role: 'kasiyer', names: ['Kas'] }); assert.ok(!r1.err, r1.err);
  belge(L, 'Kas', 'sale', [satir('B', 1, 900)]); const r2 = Y.uygula(kop(r1.D), Y.duzelt(kop(L)), { role: 'kasiyer', names: ['Kas'] }); assert.ok(!r2.err, r2.err); assert.strictEqual(r2.D.moves.length, old.moves.length + 2); assert.strictEqual(r2.D.prices.B.buy, 500);
  ret('kasiyer', 'gizli belgeyi ezme', d => { const k = Object.keys(old.docs).find(x => old.docs[x].kind === 'rcpt'); d.docs[k] = Object.assign({}, old.docs[k], { status: 'void' }); }, null, { old });
}

/* ---- HTTP ---- */
function iste(port, m, p, o) {
  o = o || {}; const b = o.ham || (o.b ? JSON.stringify(o.b) : null);
  return new Promise((ok, no) => { const q = http.request({ port, host: '127.0.0.1', method: m, path: p, headers: Object.assign(o.ag ? { 'x-forwarded-for': '10.0.0.9' } : {}, b ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(b) } : {}, o.token ? { 'x-hm-token': o.token } : {}, o.s ? { 'x-hm-session': o.s } : {}, o.h) }, r => { const l = []; r.on('data', c => l.push(c)); r.on('end', () => { const t = Buffer.concat(l); let j = null; try { j = JSON.parse(t); } catch (e) { } ok({ s: r.statusCode, j, t, h: r.headers }); }); }); q.on('error', no); q.end(b || undefined); });
}
async function ag() {
  const { baslat } = require('../sunucu/sunucu.js'), dir = gecici(), html = path.join(dir, 'i.html'); fs.writeFileSync(html, '<p>tamam</p>');
  const S = baslat({ veri: dir, httpPort: 0, html, yoklama: 400 }), P = (await S.ac()).http, q = (m, p, o) => iste(P, m, p, o), T = S.hesap.d.token, uzak = { ag: true, token: T };
  // kurulumdan önce ağdan erişim yok; kurulum yalnızca bu bilgisayardan
  assert.strictEqual((await q('GET', '/api/info', uzak)).j.paired, false); assert.strictEqual((await q('GET', '/api/state', uzak)).s, 403);
  assert.strictEqual((await q('POST', '/api/setup', Object.assign({ b: { username: 'x1', name: 'X', password: '12345678' } }, uzak))).s, 403);
  let i = (await q('GET', '/api/info')).j; assert.ok(i.app === 'hmstock' && i.remote && i.paired && i.setup && !i.accounts);
  const y = await q('POST', '/api/setup', { b: { username: 'ayse', name: 'Yön', password: 'parola-1234' } }); assert.strictEqual(y.s, 200); assert.strictEqual(y.j.user.role, 'yonetici'); const YS = y.j.session;
  assert.strictEqual((await q('POST', '/api/setup', { b: { username: 'x2', name: 'X2', password: '12345678' } })).s, 403);
  const dosya = fs.readFileSync(path.join(dir, 'kullanicilar.json'), 'utf8'); assert.ok(!dosya.includes(YS) && !dosya.includes('parola-1234'), 'parola ya da oturum açık yazıldı');
  // kimlik
  for (const p of ['/api/state', '/api/rev?since=0', '/api/users', '/api/foto/f1', '/api/scan?after=0&wait=0']) { const r = await q('GET', p); assert.ok(r.s === 401 && r.j.login, p); assert.strictEqual((await q('GET', p, { ag: true, token: 'yanlis', s: YS })).s, 401, p + ' eşleşmemiş'); }
  for (const [u, r, a] of [['per', 'personel', 'Per'], ['kas', 'kasiyer', 'Kas']]) assert.strictEqual((await q('POST', '/api/users', { s: YS, b: { username: u, name: a, role: r, password: 'gizli-' + u + '-1' } })).s, 201);
  assert.strictEqual((await q('POST', '/api/users', { s: YS, b: { username: 'kas2', name: 'KAS', role: 'kasiyer', password: '12345678' } })).s, 409);
  const gir = async (u, p, o) => q('POST', '/api/login', Object.assign({ b: { username: u, password: p } }, o)), PS = (await gir('per', 'gizli-per-1', uzak)).j.session, KS = (await gir('KAS', 'gizli-kas-1', uzak)).j.session;
  for (const s of [PS, KS]) { assert.strictEqual((await q('GET', '/api/users', { s })).s, 403); assert.strictEqual((await q('POST', '/api/users', { s, b: { username: 'zz', name: 'zz', role: 'yonetici', password: '12345678' } })).s, 403); assert.strictEqual((await q('PATCH', '/api/users/kas', { s, b: { role: 'yonetici' } })).s, 403); assert.strictEqual((await q('POST', '/api/accounts', { s, b: { enabled: false } })).s, 403); }
  assert.strictEqual((await q('PATCH', '/api/users/ayse', { s: YS, b: { role: 'kasiyer' } })).s, 409);
  // CSRF / köken / alan adı / gövde
  assert.strictEqual((await q('GET', '/api/info', { h: { host: 'kotu.example' } })).s, 421);
  assert.strictEqual((await q('POST', '/api/logout', { s: YS, b: {}, h: { origin: 'http://kotu.example' } })).s, 403);
  assert.strictEqual((await q('GET', '/api/state', { s: YS, h: { 'sec-fetch-site': 'cross-site' } })).s, 403);
  assert.strictEqual((await q('POST', '/api/logout', { s: YS, ham: '{}', h: { 'content-type': 'text/plain' } })).s, 415);
  assert.strictEqual((await q('POST', '/api/login', { ham: '{"username":"' + 'a'.repeat(70000) + '"}' })).s, 413);
  const pg = await q('GET', '/'); assert.ok(pg.s === 200 && /frame-ancestors 'none'/.test(pg.h['content-security-policy']) && pg.h['x-content-type-options'] === 'nosniff');
  for (const p of ['/../sunucu/sunucu.js', '/kullanicilar.json', '/%2e%2e/x']) assert.strictEqual((await q('GET', p)).s, 404); assert.strictEqual((await q('GET', '/bagla', { ag: true })).s, 403);
  // telefondaki uygulama: yalnızca kendi kökeni, yine anahtar ve oturumla
  const UY = 'https://appassets.androidplatform.net', cx = { origin: UY, 'sec-fetch-site': 'cross-site' };
  const pf = await q('OPTIONS', '/api/state', { ag: true, h: Object.assign({ 'access-control-request-method': 'POST', 'access-control-request-private-network': 'true' }, cx) }); assert.ok(pf.s === 204 && pf.h['access-control-allow-origin'] === UY && /X-HM-Session/.test(pf.h['access-control-allow-headers']) && !pf.h['access-control-allow-credentials'] && pf.h['access-control-allow-private-network'] === 'true');
  const uy = await q('GET', '/api/state', { ag: true, token: T, s: YS, h: cx }); assert.ok(uy.s === 200 && uy.h['access-control-allow-origin'] === UY); const uk = await q('GET', '/api/state', { ag: true, h: cx }); assert.ok(uk.s === 401 && uk.h['access-control-allow-origin'] === UY, 'hata da okunabilmeli');
  for (const o of ['https://kotu.example', 'https://appassets.androidplatform.net.kotu.example', 'http://appassets.androidplatform.net', 'null', UY + ':444']) { const r = await q('GET', '/api/state', { ag: true, token: T, s: YS, h: { origin: o } }); assert.ok(r.s === 403 && !r.h['access-control-allow-origin'], o); assert.strictEqual((await q('OPTIONS', '/api/state', { h: { origin: o } })).h['access-control-allow-origin'], undefined); }
  // durum, sürüm, çakışma
  assert.deepStrictEqual((await q('GET', '/api/state', { s: YS })).j, { rev: 0, data: null });
  const yaz = (s, base, D) => q('POST', '/api/state?base=' + base, { s, b: { app: 'hmstock', ver: D.ver, savedAt: Date.now(), D } }), oku = async s => { const r = (await q('GET', '/api/state', { s })).j; return { rev: r.rev, D: Y.duzelt(r.data) }; };
  const D0 = temel(); D0.items.A.photos = ['f1']; audit(D0, 'Yön', 'Yedekten geri yüklendi'); assert.strictEqual((await yaz(YS, 0, D0)).j.rev, 1);
  assert.strictEqual((await q('POST', '/api/state?base=1', { s: YS, ham: '{"D":{"items":{},"moves":[],"__proto__":{"a":1}}}' })).s, 400);
  const bekle = q('GET', '/api/rev?since=1', { s: YS });
  const es = await Promise.all(Array.from({ length: 12 }, async (_, k) => { const s = k % 2 ? KS : PS, by = k % 2 ? 'Kas' : 'Per', x = await oku(s); belge(x.D, by, 'sale', [satir('A', 1, 2000)]); return (await yaz(s, 1, x.D)).s; }));
  assert.deepStrictEqual(es.sort(), [200, ...Array(11).fill(409)]); assert.strictEqual((await bekle).j.rev, 2); assert.strictEqual((await q('GET', '/api/rev?since=2', { s: YS })).j.rev, 2);
  let kabul = 0; await Promise.all(['Per', 'Kas', 'Yön'].map(async by => { const s = { Per: PS, Kas: KS, 'Yön': YS }[by]; for (let k = 0; k < 2;) { const x = await oku(s); belge(x.D, by, 'sale', [satir('A', 1, 2000)]); const r = await yaz(s, x.rev, x.D); assert.ok([200, 409].includes(r.s), r.j.error); if (r.s === 200) { k++; kabul++; } } }));
  const son = await oku(YS); assert.strictEqual(kabul, 6); assert.strictEqual(C.buildIndex(son.D).tot.A, 1, 'kayıp ya da çift satış'); assert.strictEqual(new Set(Object.values(son.D.docs).map(d => d.no)).size, Object.keys(son.D.docs).length);
  // yanıt kaybolursa: aynı cihaz eski sürüm noyla yeniden gönderir, satış çift yazılmaz ve çakışma sayılmaz
  const kx = await oku(KS); belge(kx.D, 'Kas', 'sale', [satir('B', 1, 900)]); assert.strictEqual((await yaz(KS, kx.rev, kx.D)).s, 200);
  const tk = await yaz(KS, kx.rev, kx.D); assert.strictEqual(tk.s, 200); assert.strictEqual(tk.j.rev, kx.rev + 1); assert.strictEqual((await yaz(PS, kx.rev, son.D)).s, 409);
  // kasiyer: maliyet yok, yetkisiz yazım 403, veri değişmez
  const kd = await q('GET', '/api/state', { s: KS }); assert.ok(!/"uc"|"buy"/.test(kd.t.toString())); const kD = Y.duzelt(kop(kd.j.data)); kD.prices.A.sell = 1; audit(kD, 'Kas', 'x'); assert.strictEqual((await yaz(KS, kd.j.rev, kD)).s, 403); assert.strictEqual((await oku(YS)).rev, kd.j.rev);
  // fotoğraf
  const jpg = Buffer.from([255, 216, 255, 224, 1, 2, 3]), fp = (s, p, b, m) => q(m || 'PUT', p, { s, ham: b, h: { 'content-type': 'image/jpeg' } });
  assert.strictEqual((await fp(KS, '/api/foto/f1', jpg)).s, 403); assert.strictEqual((await fp(KS, '/api/foto/s1', jpg)).s, 200); assert.strictEqual((await q('DELETE', '/api/foto/s1', { s: KS })).s, 200); assert.strictEqual((await fp(PS, '/api/foto/f1', jpg)).s, 200); assert.ok((await q('GET', '/api/foto/f1', { s: KS })).t.equals(jpg));
  assert.strictEqual((await fp(PS, '/api/foto/f2', Buffer.from('<script>'))).s, 415); for (const p of ['..%2f..%2fx', '../kullanicilar', '..%5cx', 'a.b', 'a/b']) assert.ok([400, 404].includes((await fp(PS, '/api/foto/' + p, jpg)).s), p);
  assert.strictEqual((await q('DELETE', '/api/foto/f1', { s: KS })).s, 403); assert.strictEqual((await q('DELETE', '/api/foto/f1', { s: PS })).s, 200); assert.strictEqual((await q('GET', '/api/foto/f1', { s: PS })).s, 404); assert.strictEqual(fs.readdirSync(path.join(dir, 'foto', 'silinen')).length, 2);
  // barkod: aynı kullanıcının dinleyen ekranına gider
  const din = q('GET', '/api/scan?after=0', { s: KS }); await q('POST', '/api/scan', { s: PS, b: { code: '1' } }); await q('POST', '/api/scan', { s: KS, b: { code: '869', from: 'Android' } }); assert.deepStrictEqual((await din).j.items.map(x => x.code), ['869']);
  assert.strictEqual((await q('POST', '/api/ai', { s: PS, b: {} })).s, 501);
  // parola, pasif hesap, deneme sınırı
  const KS2 = (await gir('kas', 'gizli-kas-1')).j.session; assert.strictEqual((await q('POST', '/api/password', { s: KS, b: { current: 'yanlis', new: 'yeni-parola' } })).s, 403); assert.strictEqual((await q('POST', '/api/password', { s: KS, b: { current: 'gizli-kas-1', new: 'yeni-parola' } })).s, 200); assert.strictEqual((await q('GET', '/api/state', { s: KS2 })).s, 401); assert.strictEqual((await q('GET', '/api/state', { s: KS })).s, 200);
  assert.strictEqual((await q('PATCH', '/api/users/kas', { s: YS, b: { active: false } })).s, 200); assert.strictEqual((await q('GET', '/api/state', { s: KS })).s, 401); assert.strictEqual((await gir('kas', 'yeni-parola')).s, 401);
  const h = await Promise.all(Array.from({ length: 9 }, () => gir('per', 'yanlis'))); assert.ok(h.filter(x => x.s === 401).length <= 5 && h.some(x => x.s === 429)); assert.strictEqual((await gir('per', 'gizli-per-1')).s, 429, 'kilitliyken doğru parola da beklemeli');
  await S.kapat();
  // yeniden başlatma: veri, sürüm ve oturum yerinde
  const S2 = baslat({ veri: dir, httpPort: 0, html }), P2 = (await S2.ac()).http, r2 = await iste(P2, 'GET', '/api/state', { s: YS }); assert.strictEqual(r2.s, 200); assert.strictEqual(r2.j.rev, kd.j.rev); await S2.kapat(); fs.rmSync(dir, { recursive: true });
}

async function cokme() {
  const dir = gecici(); let enSon = 0, yarim = 0;
  for (let i = 0; i < 15; i++) {
    const c = cp.spawn(process.execPath, [__filename, 'yaz', dir], { stdio: ['ignore', 'pipe', 'inherit'] }); let o = '';
    await new Promise(ok => { c.stdout.on('data', d => { if (!o) setTimeout(() => c.kill('SIGKILL'), 5 + Math.random() * 60); o += d; }); c.on('close', ok); });
    enSon = Math.max(enSon, ...o.split('\n').slice(0, -1).map(Number)); if (fs.existsSync(path.join(dir, 'stok-verisi.json.tmp'))) yarim++;
    const d = new Depo(dir).yukle(); assert.ok(!d.uyari, d.uyari); assert.ok(d.rev >= enSon, 'onaylanan kayıt kayboldu'); assert.strictEqual(d.D.cfg.sayac, d.rev);
  }
  // bozuk ana dosya: kenara ayrılır, önceki sürümden devam edilir, sürüm no ileri alınır
  const f = path.join(dir, 'stok-verisi.json'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').slice(0, 200));
  const d = new Depo(dir).yukle(); assert.ok(d.uyari && d.rev > enSon && fs.readdirSync(dir).some(x => /^bozuk-/.test(x)));
  // hepsi bozuk: boş başlamaz
  for (const x of [d.ana, d.onceki, ...d.yedekler()]) fs.writeFileSync(x, '{'); assert.throws(() => new Depo(dir).yukle(), /Boş veriyle başlanmadı/);
  fs.rmSync(dir, { recursive: true }); return yarim;
}
async function aktarma() {
  const { yedekYukle } = require('../sunucu/sunucu.js'), dir = gecici(), f = path.join(dir, 'y.json'), d = new Depo(dir).yukle();
  fs.writeFileSync(f, JSON.stringify({ app: 'hmstock', ver: 4, savedAt: 1, D: temel(), photos: { f1: 'data:image/jpeg;base64,' + Buffer.from([255, 216, 255, 1]).toString('base64'), '../x': 'data:image/jpeg;base64,/9j/' } }));
  assert.ok(/^3 ürün.*1 fotoğraf$/.test(await yedekYukle(d, f))); const e = new Depo(dir).yukle(); assert.strictEqual(e.D.moves.length, temel().moves.length); assert.ok(await e.fotoOku('f1'));
  fs.writeFileSync(f, '{"a":1}'); await assert.rejects(yedekYukle(e, f), /yedeği değil/); fs.rmSync(dir, { recursive: true });
}
(async () => { roller(); ekAlanlar(); subeler(); yeniler(); maliyet(); await ag(); await aktarma(); const y = await cokme(); console.log('sunucu: ' + n + ' rol denemesi, HTTP ve 15 ani kapatma tamam (yarım kalan geçici dosya: ' + y + ')'); process.exit(0); })().catch(e => { console.error(e); process.exit(1); });
