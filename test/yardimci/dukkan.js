/* Node testlerinin ortak parçaları. Uygulama kodunun kendisi (www/js) kullanılır; burada yalnız kurulum vardır.
 * Saat dilimi sabitlenir: gün ve ay sınırları her makinede aynı olsun. */
'use strict';
process.env.TZ = 'Europe/Istanbul';
const assert = require('assert'), test = require('node:test');
const C = require('../../www/js/core.js'), K = require('../../www/js/cari.js');
const SAAT = 36e5, GUN = 864e5;
const t = (y, a, g, s, d) => new Date(y, a - 1, g, s || 0, d || 0).getTime();   // ay 1'den başlar

/** Bilinen hata: gövde BAŞARISIZ olmalıdır. Hata giderilince bu test kırılır; o zaman bilinenHata yerine test yazın. */
function bilinenHata(ad, govde) {
  test('[bilinen hata] ' + ad, () => {
    let dustu = false; try { govde(); } catch (e) { if (e.code !== 'ERR_ASSERTION') throw e; dustu = true; }
    assert.ok(dustu, 'Hata giderilmiş: bilinenHata işaretini kaldırıp normal teste çevirin.');
  });
}

/** Küçük dükkân: app.js'in postMoves / saveDoc / voidDoc adımlarını çekirdek fonksiyonlarıyla aynı sırada yürütür. */
function dukkan(now) {
  const D = C.emptyD(), S = { D, now: now || t(2026, 12, 10, 10), I: null };
  S.yenile = () => { S.I = C.buildIndex(D, S.now); return S; };
  S.ileri = ms => { S.now += ms == null ? SAAT : ms; return S.yenile(); };
  S.urun = (sku, alis, satis, x) => { D.items[sku] = Object.assign({ sku, model: sku, unit: 'Adet', vat: 20, min: 0, active: true, serial: false }, x); D.prices[sku] = { buy: alis, sell: satis, cur: 'TRY' }; return S.yenile(); };
  S.kisi = (id, kind, x) => { D.parties[id] = Object.assign({ id, name: id, kind }, x); return S; };
  /** Hata metni ya da null */
  S.yaz = list => {
    list = [].concat(list); list.forEach(m => { m.id = m.id || C.uid(); m.ts = m.ts || S.now; m.wh = C.MAIN_WH; });
    const e = C.validateMoves(D, S.I, list, { now: S.now }); if (e) return e;
    list.forEach(m => C.stampMove(D, S.I, m)); D.moves.push(...list); D.moves.sort((a, b) => a.ts - b.ts); S.yenile(); return null;
  };
  /** satirlar: [[sku, adet, fiyat, seriler?, kdv?]]. Belge ya da {err} döner. */
  S.belge = (kind, satirlar, x) => {
    const d = Object.assign({ id: C.uid(), kind, ts: S.now, party: '', wh: C.MAIN_WH, cur: 'TRY', fx: 1, status: kind === 'po' ? 'open' : 'posted', pay: 'nakit',
      lines: satirlar.map(l => ({ sku: l[0], q: l[1], price: l[2], sn: l[3], vat: l[4] == null ? 20 : l[4] })) }, x);
    d.no = C.peekDocNo(D, kind);
    if (kind !== 'po') { let m = C.docMoves(D, d); if (kind === 'sret') m = C.linkSaleReturns(D, S.I, m); const err = S.yaz(m); if (err) return { err }; }
    C.takeDocNo(D, kind); D.docs[d.id] = d; return d;
  };
  S.iptal = d => {
    const l = [];
    for (const m of D.moves) if (m.doc === d.id && !m.rev && !S.I.revOf[m.id]) { const r = C.makeStorno(D, S.I, m.id, { now: S.now, reason: 'test' }); if (r.err) return r.err; l.push(r.move); }
    const e = S.yaz(l); if (e) return e;
    if (d.ts <= (D.cfg.lockTs || 0)) d.voidLate = true;
    d.status = 'void'; d.voidTs = S.now; return null;
  };
  S.fis = (kind, party, amt, x) => { const r = K.makeSlip(D, Object.assign({ kind, party, amt, ts: S.now }, x)); assert.ok(!r.err, r.err); r.slip.no = K.takeNo(D, kind); D.cari.push(r.slip); return r.slip; };
  S.kar = d => { const o = { gross: 0, cogs: 0, profit: 0 }; for (const m of D.moves) if (m.doc === d.id && !m.rev) { const f = C.moveFin(D, S.I, m); for (const k in o) o[k] = C.r2(o[k] + f[k]); } return o; };
  S.stok = sku => S.I.tot[sku] || 0;
  S.maliyet = sku => ({ qty: S.I.cost[sku].qty, val: S.I.cost[sku].val });
  S.toplam = (a, b) => C.periodSum(D, S.I, a || 0, b || 9e15);
  return S.yenile();
}
const kopya = o => JSON.parse(JSON.stringify(o));
module.exports = { assert, test, bilinenHata, dukkan, kopya, t, C, K, SAAT, GUN };
