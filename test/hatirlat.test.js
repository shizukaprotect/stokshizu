// Hatırlatma planlayıcısı: vadeler, ay sonu, kısmi ödeme, döviz, erteleme, bildirim takvimi, mesaj
'use strict';
process.env.TZ = process.env.TZ || 'Europe/Istanbul';
const A = require('assert'), C = require('../www/js/core.js'), K = require('../www/js/cari.js'), G = require('../www/js/kasa.js'), H = require('../www/js/hatirlat.js');
const T = (s, h) => H.dateOf(s, h == null ? 12 : h).getTime();
function base() { const D = C.emptyD(); D.parties = { M: { id: 'M', kind: 'cus', name: 'Ayşe Demir', phone: '0532 123 45 67', term: 30 }, S: { id: 'S', kind: 'sup', name: 'Tedarik', term: 0 }, N: { id: 'N', kind: 'cus', name: 'Vadesiz' } }; D.cfg.rates.USD = 50; return D; }
const col = (D, now, o) => H.collect(D, C.buildIndex(D, now), Object.assign({ now }, o));
const slip = (D, o) => { const r = K.makeSlip(D, o); A.ok(!r.err, r.err); D.cari.push(r.slip); return r.slip; };
const ids = l => l.map(x => x.it ? x.it.id : x.id);
const sale = (D, id, day, amt, party) => { D.docs[id] = { id, kind: 'sale', no: id, ts: T(day), party: party || 'M', cur: 'TRY', fx: 1, pay: 'acik', status: 'posted', lines: [{ sku: 'A', q: 1, price: amt, vat: 20 }] }; };

{ // müşteri vadesi: gününden önce yok, gününde "bugün", sonra gecikmiş; ödeyince kaybolur
  const D = base(); sale(D, 'D1', '2026-01-31', 1000);   // +30 gün = 2 Mart
  A.deepStrictEqual(ids(H.today(col(D, T('2026-03-01')), T('2026-03-01')).list), []);
  let l = H.today(col(D, T('2026-03-02', 0)), T('2026-03-02', 0)).list; A.deepStrictEqual(ids(l), ['alacak:M']); A.strictEqual(l[0].late, 0);
  l = H.today(col(D, T('2026-03-05', 23)), T('2026-03-05', 23)).list; A.strictEqual(l[0].late, 3); A.strictEqual(l[0].amt, 1000);
  const s = slip(D, { kind: 'tah', party: 'M', amt: 400, ts: T('2026-03-03') });
  A.strictEqual(H.today(col(D, T('2026-03-05')), T('2026-03-05')).list[0].amt, 600);
  slip(D, { kind: 'tah', party: 'M', amt: 600, ts: T('2026-03-04') }); A.strictEqual(col(D, T('2026-03-05')).length, 0);
  A.strictEqual(H.schedule(col(D, T('2026-03-05')), { now: T('2026-03-05'), hour: 10 }).length, 0);
  K.voidSlip(D, s.id, 'x', T('2026-03-05')); A.strictEqual(H.today(col(D, T('2026-03-05')), T('2026-03-05')).list[0].amt, 400);
}
{ // vadesi konuşulmamış veresiye 7 gün sonra, "tarihli" diye yazılır
  const D = base(); sale(D, 'D1', '2026-05-01', 500, 'N');
  A.strictEqual(H.today(col(D, T('2026-05-07')), T('2026-05-07')).list.length, 0);
  const x = H.today(col(D, T('2026-05-08')), T('2026-05-08')).list[0]; A.ok(x.free); A.strictEqual(H.vadeText(x), '1 Mayıs 2026 tarihli');
}
{ // dövizli borç: aynı dövizle kısmi ödeme, kur değişse de kalan döviz doğru; tamamı ödenince TL kur farkı hatırlatılmaz
  const D = base(); slip(D, { kind: 'acl', side: 'B', party: 'N', amt: 1000, cur: 'USD', fx: 40, ts: T('2026-02-01'), due: T('2026-02-10') });
  slip(D, { kind: 'tah', party: 'N', amt: 250, cur: 'USD', fx: 45, ts: T('2026-02-05') });
  const x = H.today(col(D, T('2026-02-12')), T('2026-02-12')).list[0]; A.strictEqual(x.camt, 750); A.strictEqual(x.it.cur, 'USD'); A.strictEqual(x.amt, 37500);
  slip(D, { kind: 'tah', party: 'N', amt: 750, cur: 'USD', fx: 38, ts: T('2026-02-12') }); A.ok(K.balances(D).N.bal !== 0); A.strictEqual(col(D, T('2026-02-12')).length, 0);
}
{ // taksit: ay sonu, kısmi ödeme, ödeme iptali, bağlanmadan ödenmiş borç
  const D = base(); slip(D, { kind: 'acl', side: 'A', party: 'S', amt: 3000, ts: T('2026-01-01') });
  D.plan = K.makeSchedule(D, { party: 'S', total: 3000, count: 3, first: T('2026-01-31') }).items;
  A.deepStrictEqual(D.plan.map(p => C.dayKey(p.due)), ['2026-01-31', '2026-02-28', '2026-03-31']);
  const now = T('2026-02-28', 9); let r = H.today(col(D, now), now);
  A.deepStrictEqual(r.list.map(x => x.late), [28, 0]); A.strictEqual(r.list.length, 2, 'plan varken borç ayrıca yazılmaz');
  const p = D.plan[0], s = slip(D, { kind: 'ode', party: 'S', amt: 400, ts: now }); D.plan.push(Object.assign({}, p, { id: 'kalan', amt: 600 })); p.amt = 400; p.slip = s.id;
  r = H.today(col(D, now), now); A.deepStrictEqual(r.list.map(x => x.amt), [600, 1000]);
  slip(D, { kind: 'ode', party: 'S', amt: 2600, ts: now }); r = col(D, now); A.ok(r.every(x => x.done)); A.strictEqual(H.schedule(r, { now, hour: 10 }).length, 0);
  A.strictEqual(H.today(col(base(), now), now).soon.length, 0);
}
{ // yaklaşan taksit ayrı listede
  const D = base(); D.plan = [{ id: 'p', party: 'S', due: T('2026-04-05'), amt: 10 }]; const r = H.today(col(D, T('2026-04-01')), T('2026-04-01'));
  A.strictEqual(r.list.length, 0); A.strictEqual(r.soon[0].in, 4);
}
{ // erteleme: gününe kadar gizli, o gün geri gelir ve bildirilir
  const D = base(); sale(D, 'D1', '2026-01-31', 1000); const now = T('2026-03-04', 9), it = col(D, now), sn = { 'alacak:M': H.addDays('2026-03-04', 1) };   // çarşamba
  A.strictEqual(H.today(it, now, sn).list.length, 0); A.strictEqual(H.today(it, now, sn).later.length, 1); A.strictEqual(H.today(it, T('2026-03-05'), sn).list.length, 1);
  A.deepStrictEqual(H.schedule(it, { now, hour: 10, snooze: sn }).map(x => x.id), ['gun-2026-03-05', 'gun-2026-03-09', 'gun-2026-03-16']);
  A.strictEqual(H.addDays('2026-12-31', 1), '2027-01-01'); A.strictEqual(H.addDays('2028-02-28', 1), '2028-02-29');
}
{ // bildirim: vade gününde seçilen saatte; saat geçtiyse o gün yok; ad ve tutar yalnız istenirse
  const D = base(); sale(D, 'D1', '2026-01-31', 1000); const o = { now: T('2026-03-02', 9), hour: 10, name: p => D.parties[p].name, money: v => v + ' TL' }, it = col(D, o.now);
  let l = H.schedule(it, o); A.strictEqual(l[0].ts, T('2026-03-02', 10)); A.ok(!/Ayşe|1000/.test(JSON.stringify(l)));
  A.ok(/Ayşe Demir 1000 TL/.test(H.schedule(it, Object.assign({ detail: true }, o))[0].body));
  l = H.schedule(it, Object.assign({}, o, { now: T('2026-03-02', 10) })); A.strictEqual(l[0].id, 'gun-2026-03-09');
  A.strictEqual(H.schedule(col(D, T('2026-02-20', 9)), { now: T('2026-02-20', 9), hour: 10 })[0].id, 'gun-2026-03-02', 'ilerideki vade önceden kurulur');
}
{ // stok, sipariş, servis, gider, kasa, yedek, yetki
  const D = base(), now = T('2026-06-10', 9); D.items.A = { sku: 'A', model: 'A', min: 2, active: true }; D.items.B = { sku: 'B', model: 'B', min: 0, active: true };
  D.docs.P = { id: 'P', kind: 'po', no: 'SIP-1', ts: T('2026-06-01'), party: 'S', exp: '2026-06-10', status: 'open', cur: 'TRY', lines: [{ sku: 'A', q: 3, price: 1, vat: 20 }] };
  D.servis = [{ id: 'V1', no: 'SRV-1', st: 'tamir', due: T('2026-06-08'), party: 'M', w: { brand: 'Seiko', model: '5' } }, { id: 'V2', st: 'teslim', due: T('2026-06-08'), party: 'M', w: {} }, { id: 'V3', st: 'hazir', due: T('2026-06-08'), party: 'M', w: {} }];
  D.cfg.giderSablon = [{ id: 't1', cat: 'kira', amt: 9000, pay: 'havale', day: 31, from: '2026-06', skip: [] }];
  D.kasa = [{ id: 'k', kind: 'acl', ts: T('2026-06-08', 8), amt: 0, status: 'posted' }]; D.cari = [{ id: 'c', no: 'x', kind: 'tah', party: 'M', amt: 5, method: 'nakit', ts: T('2026-06-09'), status: 'posted' }];
  D.moves = Array(20).fill(0).map((_, i) => ({ id: 'm' + i, ty: 'adj', sku: 'B', q: 1, ts: T('2026-06-01'), wh: 'MRK' })); D.cfg.lastBackup = T('2026-06-01', 23);
  const it = col(D, now); A.deepStrictEqual(ids(H.today(it, now).list), ['servis:V1', 'siparis:P', 'kasa:2026-06-09', 'yedek:al', 'stok:uyari']); A.strictEqual(it.find(x => x.src === 'stok').n, 1);
  A.strictEqual(it.find(x => x.src === 'gider'), undefined); const late = T('2026-06-25'); A.strictEqual(col(D, late).find(x => x.src === 'gider').parts[0].day, '2026-06-30');
  D.docs.R = { id: 'R', kind: 'rcpt', po: 'P', ts: now, lines: [{ sku: 'A', q: 3 }], status: 'posted' }; A.ok(!col(D, now).some(x => x.src === 'siparis'));
  D.cfg.lastBackup = now; A.strictEqual(col(D, now).find(x => x.src === 'yedek').parts[0].from, '2026-06-17'); A.ok(!H.today(col(D, now), now).list.some(x => x.it.src === 'yedek'));
  A.ok(!col(D, now, { remote: true }).some(x => x.src === 'yedek')); A.strictEqual(col(D, now, { can: () => false }).length, 0);
  D.cfg.hat = { stok: false }; A.ok(!col(D, now).some(x => x.src === 'stok'));
}
{ // ayarlar: bozuk veri, yedek turu, eski veri
  const S = H.settings({ cfg: { hat: { gun: 'x', ton: '__proto__', tpl: { nazik: 5, kisa: ' ' } } } }); A.strictEqual(S.gun, 7); A.strictEqual(S.ton, 'nazik'); A.deepStrictEqual(S.tpl, {});
  const D = base(); D.cfg.hat = { gun: 3, tpl: { kisa: 'Selam {ad}' } }; D.parties.M.remindTs = 5; const E = C.migrate(JSON.parse(JSON.stringify({ D }))); C.repair(E, []);
  A.strictEqual(H.settings(E).gun, 3); A.strictEqual(E.parties.M.remindTs, 5); A.deepStrictEqual(C.migrate({ items: {}, cfg: {} }).cfg.hat, {}); A.deepStrictEqual(C.migrate({ items: {}, cfg: { hat: 'x' } }).cfg.hat, {});
}
{ // telefon ve metin
  for (const [a, b] of [['0532 123 45 67', '905321234567'], ['5321234567', '905321234567'], ['+90 (532) 123 45 67', '905321234567'], ['0090 532 123 45 67', '905321234567'], ['+49 1512 3456789', '4915123456789'], ['123', ''], ['', ''], [null, '']]) A.strictEqual(H.waPhone(a), b, String(a));
  A.strictEqual(H.message('{ad}: {vade} {tutar} {magaza} {x}', { ad: '$& {tutar}', vade: 'v', tutar: '5' }), '$& {tutar}: v 5 {x}');
}
console.log('hatirlat: tamam');
