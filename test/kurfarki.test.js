// Düzeltmeden önce kapanmış dövizli hesapların kur farkı (A03-2)
'use strict';
const A = require('assert'), C = require('../www/js/core.js'), K = require('../www/js/cari.js');
const N = Date.now(), G = 864e5, rate = c => ({ USD: 44, EUR: 50 }[c] || 1);
const D = C.emptyD(); for (const i of ['a', 'b', 'c', 'd', 'e', 'f']) D.parties[i] = { id: i, name: i.toUpperCase(), kind: 'sup' };
const sl = (party, o) => { const r = K.makeSlip(D, Object.assign({ party, ts: N - 9 * G }, o)); A.ok(r.slip, r.err); r.slip.no = K.takeNo(D, r.slip.kind); D.cari.push(r.slip); return r.slip; };
const usd = (p, amt, fx, kind) => sl(p, { kind, amt, cur: 'USD', fx, side: 'A', ts: N - (kind === 'acl' ? 90 : 9) * G, method: kind === 'ode' ? 'nakit' : undefined });
usd('a', 500, 39.6, 'acl'); usd('a', 500, 44, 'ode');              // kapandı, defterde 2200 kaldı
usd('b', 500, 39.6, 'acl'); usd('b', 200, 44, 'ode');              // borç açık
usd('c', 100, 40, 'acl'); sl('c', { kind: 'ode', amt: 5000, method: 'nakit' });   // kuru yazılmamış TL ödeme
usd('d', 100, 40, 'acl'); usd('d', 150, 40, 'ode');                // fazla ödeme
sl('e', { kind: 'acl', side: 'A', amt: 1000 }); sl('e', { kind: 'ode', amt: 1000, method: 'nakit' });   // TL
usd('f', 100, 40, 'acl'); sl('f', { kind: 'ode', amt: 4200, method: 'nakit', dfx: 42, dcur: 'USD' });    // TL ödeme, kuru yazılı
const before = JSON.stringify(D), L = K.fxOldList(D, rate, N); A.strictEqual(JSON.stringify(D), before, 'önizleme hiçbir şey yazmaz');
A.deepStrictEqual(L.map(x => [x.pid, x.ok, x.why || x.amt, x.ok ? x.after : null]), [['a', true, 2200, 0], ['f', true, 200, 0], ['d', false, 'fazla', null], ['c', false, 'karisik', null]]);
const r = K.fxClose(D, 'a', rate, N); A.strictEqual(r.slip.kind, 'kfark'); A.strictEqual(K.balances(D).a.bal, 0);
A.deepStrictEqual(K.fxOldList(D, rate, N).filter(x => x.ok).map(x => x.pid), ['f'], 'ikinci kez önerilmez');
A.ok(K.voidSlip(D, r.slip.id, 'geri').slip); A.strictEqual(K.balances(D).a.bal, 2200); A.strictEqual(K.fxOldList(D, rate, N).filter(x => x.ok).length, 2, 'iptal edilince yeniden önerilir');
A.deepStrictEqual(K.fxOldList(D, () => 0, N).map(x => x.why), ['kur', 'kur', 'kur', 'kur', 'kur'], 'kur yoksa öneri yok');
console.log('tamam');
