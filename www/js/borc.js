/* StokShizu — borcu satışla kapatma hesapları (saf fonksiyonlar; tarayıcıda window.SSBorc, Node testlerinde require).
 * core.js (C) ve cari.js (K) dışarıdan verilir; bu dosya veri değiştirmez.
 *  - unitProfit : ürün başına ortalama brüt kâr (son 90 günün net satışından; satış yoksa liste fiyatlarından)
 *  - salesTarget: "bu ay kaç ürün satmalıyım" — bu ayın taksitleri (+ geciken taksitler) ÷ ürün başı kâr
 *  - itemImpact : bir ürün satılırsa borcun yüzde kaçı kapanır
 *  - idleMoney  : uzun süredir satılmayan stokta bekleyen para ve zararsız en düşük satış fiyatı
 *  - expectedPrice / saleHistory: fiyatı mezatta ya da pazarlıkla belirlenen (item.flex) ürünlerde beklenen fiyat */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SSBorc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DAY = 864e5;
  const r2 = n => Math.round(n * 100) / 100;
  const monthStart = ts => { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); };
  const monthEndTs = ts => { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime() - 1; };

  /** Ürünün gerçekleşen satış fiyatları (birim, TL, KDV dahil), en yeniden eskiye. İptal/ters kayıtla geri alınanlar hariç.
   *  Mezat satışında hammer = masraf düşülmeden önceki satış bedeli. */
  const HC = new WeakMap(), LOW = new Map();   // IDX başına ürün → hareketler; metin → küçük harf
  const lowTr = s => { s = String(s || ''); let v = LOW.get(s); if (v == null) { if (LOW.size > 5000) LOW.clear(); v = s.toLocaleLowerCase('tr-TR').trim(); LOW.set(s, v); } return v; };
  function movesOf(D, IDX, sku) {
    const all = D.moves || []; let c = HC.get(IDX);
    if (!c || c.all !== all || c.n !== all.length) { c = { all, n: all.length, by: new Map() }; for (const m of all) { const l = c.by.get(m.sku); if (l) l.push(m); else c.by.set(m.sku, [m]); } HC.set(IDX, c); }
    return c.by.get(sku) || [];
  }
  function saleHistory(C, D, IDX, sku, n) {
    const out = [], mv = movesOf(D, IDX, sku);
    for (let i = mv.length - 1; i >= 0 && out.length < (n || 20); i--) {
      const m = mv[i];
      if (m.sku !== sku || !C.isSale(m) || !(m.q > 0) || m.up == null || m.rev || (IDX.revOf && IDX.revOf[m.id])) continue;
      const d = m.doc && D.docs ? D.docs[m.doc] : null;
      if (d && d.status === 'void') continue;
      const ln = d && d.lines ? d.lines.find(l => l.sku === sku && l.hammer != null) : null;
      out.push({ ts: m.ts, up: m.up, q: m.q, no: m.rf || '', chan: (d && d.chan) || 'magaza', hammer: ln ? ln.hammer : null });
    }
    return out;
  }
  /** Beklenen satış fiyatı (TL, KDV dahil). Sabit fiyatlı üründe liste fiyatı; mezat / pazarlık ürününde son 5 satışın
   *  ortalaması, satış yoksa girilen tahmini fiyat. src: liste | gecmis | tahmin | yok */
  function expectedPrice(C, D, IDX, sku) {
    const it = (D.items || {})[sku], lp = C.listPriceTRY(D, sku);
    if (!it || !it.flex) return { v: lp.sell || 0, src: lp.sell > 0 ? 'liste' : 'yok', n: 0 };
    const h = saleHistory(C, D, IDX, sku, 5);
    if (h.length) { let t = 0, q = 0; for (const x of h) { t += x.up * x.q; q += x.q; } return { v: r2(t / q), src: 'gecmis', n: h.length, min: Math.min(...h.map(x => x.up)), max: Math.max(...h.map(x => x.up)) }; }
    return lp.sell > 0 ? { v: lp.sell, src: 'tahmin', n: 0 } : { v: 0, src: 'yok', n: 0 };
  }
  /** Zararsız en düşük satış fiyatı (maliyet + KDV, yukarı yuvarlanmış). */
  const breakEven = (C, D, IDX, sku) => Math.ceil(C.avgCost(IDX, sku) * (1 + C.vatOf(D, sku) / 100));

  /** Bir ürünün tek adet satışından beklenen brüt kâr (KDV hariç beklenen fiyat − ortalama maliyet). */
  function itemProfit(C, D, IDX, sku) {
    const ep = expectedPrice(C, D, IDX, sku), vat = C.vatOf(D, sku);
    const net = (ep.v || 0) / (1 + vat / 100);
    return r2(net - C.avgCost(IDX, sku));
  }
  /** Ürün başına ortalama brüt kâr. */
  function unitProfit(C, D, IDX, now, days) {
    now = now || Date.now(); days = days || 90;
    const s = C.periodSum(D, IDX, now - days * DAY, now);
    if (s.cnt >= 1 && s.profit > 0) return { v: r2(s.profit / s.cnt), src: 'satis', n: s.cnt, days };
    // Satış yoksa: stoktaki ürünlerin liste fiyatına göre ortalaması
    let t = 0, n = 0;
    for (const it of IDX.list) {
      if (it.active === false || !((IDX.tot[it.sku] || 0) > 0)) continue;
      const p = itemProfit(C, D, IDX, it.sku); if (p > 0) { t += p; n++; }
    }
    return n ? { v: r2(t / n), src: 'fiyat', n: 0, days } : { v: 0, src: 'yok', n: 0, days };
  }

  /** Bu ayın satış hedefi. Hedef kâr = bu ay vadesi gelen taksitler (ödenmiş olsa da) + önceki aylardan geciken taksitler;
   *  plan yoksa son aylardaki ortalama aylık ödeme. Adet hedefi = hedef kâr ÷ ürün başı kâr (yukarı yuvarlanır). */
  function salesTarget(C, K, D, IDX, now) {
    now = now || Date.now();
    const m0 = monthStart(now), m1 = monthEndTs(now);
    const ps = K.planSummary(D, now);
    let target = 0, src = 'plan', nInst = 0;
    for (const p of ps.list) {
      if (p.due >= m0 && p.due <= m1) { target += p.amt; nInst++; }
      else if (p.due < m0 && p.st === 'gecikti') { target += p.amt; nInst++; }
    }
    if (!nInst) {
      const o = K.debtOverview(D, now);
      if (!(o.remaining > 0)) return null;
      target = Math.min(o.pace, o.remaining); src = 'hiz';
      if (!(target > 0)) return null;
    }
    target = r2(target);
    const up = unitProfit(C, D, IDX, now), mo = C.periodSum(D, IDX, m0, now);
    const sold = Math.max(0, Math.round(mo.cnt)), earned = r2(mo.profit);
    const units = up.v > 0 ? Math.ceil(target / up.v) : null;
    const left = units == null ? null : Math.max(0, units - sold);
    const t0 = new Date(now); t0.setHours(0, 0, 0, 0);
    const daysLeft = Math.max(1, Math.round((m1 + 1 - t0.getTime()) / DAY));
    return { target, src, nInst, unit: up, units, sold, left, earned, profitLeft: r2(Math.max(0, target - earned)), daysLeft,
      perWeek: left == null ? null : Math.ceil(left / Math.max(1, daysLeft / 7)), done: earned >= target };
  }

  /** Bir ürün satılırsa borca katkısı. */
  function itemImpact(C, D, IDX, sku, remaining) {
    const p = itemProfit(C, D, IDX, sku), ep = expectedPrice(C, D, IDX, sku);
    return { profit: p, price: ep.v || 0, src: ep.src, n: ep.n, pctProfit: remaining > 0 ? Math.max(0, p) / remaining : 0, pctPrice: remaining > 0 ? (ep.v || 0) / remaining : 0 };
  }

  /** Uzun süredir satılmayan stok (son satıştan ya da son girişten bu yana days gün geçmiş). */
  function idleMoney(C, D, IDX, remaining, now, days) {
    now = now || Date.now(); days = days || 90;
    const lim = now - days * DAY, rows = [];
    let val = 0, q = 0;
    for (const it of IDX.list) {
      const n = IDX.tot[it.sku] || 0;
      if (it.active === false || !(n > 0)) continue;
      const ls = IDX.lastSale[it.sku] || 0, li = IDX.lastIn[it.sku] || 0, since = Math.max(ls, li);
      if (!since || since >= lim) continue;
      const c = C.avgCost(IDX, it.sku), vat = C.vatOf(D, it.sku), ep = expectedPrice(C, D, IDX, it.sku);
      const v = r2(n * c);
      rows.push({ it, q: n, cost: r2(c), val: v, idle: Math.floor((now - since) / DAY), lastSale: ls || null,
        minPrice: Math.ceil(c * (1 + vat / 100)), price: ep.v || 0, psrc: ep.src, flex: !!it.flex, floor: +it.floor || 0 });
      val += v; q += n;
    }
    rows.sort((a, b) => b.val - a.val || b.idle - a.idle);
    return { rows, val: r2(val), q, days, pct: remaining > 0 ? val / remaining : 0 };
  }

  /** Mezat masrafını (komisyon vb.) satış satırlarına tutarları oranında dağıtır: fiyat = eline geçen birim tutar,
   *  hammer = mezattaki satış bedeli. Kuruş farkı son satıra yazılır. lines: [{q, price}] (kopyası döner). */
  function applyAuctionFee(lines, fee) {
    fee = +fee || 0;
    const out = lines.map(l => Object.assign({}, l));
    if (!fee) return { lines: out };
    const gross = out.reduce((a, l) => a + l.q * l.price, 0);
    if (fee < 0) return { err: 'Mezat masrafı eksi olamaz.' };
    if (!(gross > 0) || fee >= gross) return { err: 'Mezat masrafı satış bedelinden küçük olmalı.' };
    const f = (gross - fee) / gross;
    let sum = 0;
    out.forEach(l => { l.hammer = l.price; l.price = Math.round(l.price * f * 1e6) / 1e6; sum += l.q * l.price; });
    const last = out[out.length - 1], diff = r2(gross - fee - sum);
    if (diff) last.price = r2(last.price + diff / last.q);
    return { lines: out, net: r2(gross - fee), gross: r2(gross) };
  }

  /** Ay sonu hikâyesi verisi (ym: 'YYYY-AA'). Satış özeti ve önceki ayla kıyas, her satış belgesi (takımyıldız için),
   *  en çok satan ürün (adet), en yüksek satış belgesi, en iyi gün, borçta bu ay ödenen ve kapanma oranı (ay başı → ay sonu),
   *  gelecek ayın taksitleri. Gelecekteki ay için null. opts.rate: döviz kuru (K.debtOverview'a geçer). */
  function monthStory(C, K, D, IDX, ym, now, opts) {
    now = now || Date.now(); opts = opts || {};
    const [y, mo] = String(ym).split('-').map(Number);
    if (!(y > 0 && mo >= 1 && mo <= 12)) return null;
    const from = new Date(y, mo - 1, 1).getTime(), end = new Date(y, mo, 1).getTime() - 1;
    if (from > now) return null;
    const to = Math.min(end, now), pFrom = new Date(y, mo - 2, 1).getTime(), pTo = from - 1;
    const sum = C.periodSum(D, IDX, from, to), prev = C.periodSum(D, IDX, pFrom, Math.min(pTo, pFrom + (to - from)));
    const docs = {}, items = {}, days = {}, back = {};
    for (const r of D.moves || []) if (r.os && C.isSaleRet(r) && !r.rev && !IDX.revOf[r.id] && C.finTs(r) <= to) { const b = back[r.os] || (back[r.os] = { q: 0, amt: 0 }); b.q += r.q; b.amt += r.q * (r.up || 0); }
    for (const m of D.moves || []) {
      if (m.ts < from || m.ts > to || !C.isSale(m) || !(m.q > 0) || m.up == null || m.rev || (IDX.revOf && IDX.revOf[m.id])) continue;
      const d = m.doc && D.docs ? D.docs[m.doc] : null;
      if (d && d.status === 'void') continue;
      const bk = back[m.id] || { q: 0, amt: 0 }, nq = m.q - bk.q; if (nq <= 1e-9) continue;
      const id = m.doc || m.id, amt = m.q * m.up - bk.amt;
      const x = docs[id] || (docs[id] = { id, no: (d && d.no) || m.rf || '', ts: m.ts, amt: 0, q: 0, skus: [] });
      x.amt += amt; x.q += nq; if (m.ts < x.ts) x.ts = m.ts; if (x.skus.indexOf(m.sku) < 0) x.skus.push(m.sku);
      const it = items[m.sku] || (items[m.sku] = { sku: m.sku, q: 0, gross: 0 }); it.q += nq; it.gross += amt;
      const dk = new Date(m.ts).getDate(); days[dk] = (days[dk] || 0) + amt;
    }
    const list = Object.values(docs).map(x => Object.assign(x, { amt: r2(x.amt) })).sort((a, b) => a.ts - b.ts);
    const top = Object.values(items).sort((a, b) => b.q - a.q || b.gross - a.gross)[0] || null;
    if (top) top.gross = r2(top.gross);
    const best = list.slice().sort((a, b) => b.amt - a.amt)[0] || null;
    let bestDay = null; for (const k in days) if (!bestDay || days[k] > bestDay.amt) bestDay = { day: +k, amt: r2(days[k]) };
    // Borç: ay başındaki ve ay sonundaki durum
    let debt = null;
    if (K && K.debtOverview) {
      const ro = opts.rate ? { rate: opts.rate } : {};
      // Kalan borç eğrisinden: önceki ayın sonu → bu ayın sonu (ödemeler tarihine göre)
      const b = K.debtOverview(D, to, 12, ro), ser = b.series || [], i = ser.findIndex(x => x.ym === ym);
      const s = ser[i], p = i > 0 ? ser[i - 1] : null, inc = b.incurred;
      const pc = rem => inc > 0 ? Math.round(Math.min(1, Math.max(0, 1 - rem / inc)) * 1e4) / 1e4 : 0;
      if (inc > 0 && s) debt = { paid: r2(s.paid), pctStart: p ? pc(p.remaining) : 0, pctEnd: Math.round(b.pct * 1e4) / 1e4, remaining: s.remaining, incurred: inc };
    }
    // Gelecek ayın taksitleri (henüz ödenmemiş)
    let next = null;
    if (K && K.planSummary) {
      const n0 = new Date(y, mo, 1).getTime(), n1 = new Date(y, mo + 1, 1).getTime() - 1;
      const ps = K.planSummary(D, now), l = (ps.list || []).filter(p => p.due >= n0 && p.due <= n1 && p.st !== 'odendi');
      if (l.length) next = { n: l.length, amt: r2(l.reduce((t, p) => t + p.amt, 0)), first: Math.min(...l.map(p => p.due)) };
    }
    const pct = (a, b) => b > 0 ? (a - b) / b : null;
    return { ym, from, to, partial: to < end, sales: { gross: sum.gross, profit: sum.profit, cnt: Math.round(sum.cnt), docs: list.length },
      prev: { gross: prev.gross, profit: prev.profit, cnt: Math.round(prev.cnt) }, change: { gross: pct(sum.gross, prev.gross), profit: pct(sum.profit, prev.profit) },
      list, top, best, bestDay, debt, next };
  }

  /* ---------- Akıllı fiyat ve zamanlama ---------- */
  const quant = (arr, q) => { if (!arr.length) return 0; const a = arr.slice().sort((x, y) => x - y), i = (a.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return a[lo] + (a[hi] - a[lo]) * (i - lo); };
  /** Satış fiyatı aralığı (TL, KDV dahil, birim). Önce ürünün kendi satışları; 3'ten azsa aynı markanın, o da yoksa
   *  aynı türün (opts.typeOf) son satışları; hiçbiri yoksa liste fiyatı. lo / hi = alt ve üst çeyrek, mid = ortanca.
   *  floor = zararsız en düşük fiyat; under = aralığın altı zarar ettiriyorsa true. */
  function priceBand(C, D, IDX, sku, opts) {
    opts = opts || {};
    const it = (D.items || {})[sku]; if (!it) return null;
    const floor = breakEven(C, D, IDX, sku), lp = C.listPriceTRY(D, sku).sell || 0;
    const prices = (list) => list.map(x => x.up);
    let src = 'urun', h = saleHistory(C, D, IDX, sku, 12);
    if (h.length < 3) {
      const norm = lowTr;
      const sameBrand = it.brand ? Object.keys(D.items).filter(k => k !== sku && norm(D.items[k].brand) === norm(it.brand)) : [];
      let pool = [];
      sameBrand.forEach(k => { pool = pool.concat(saleHistory(C, D, IDX, k, 6)); });
      if (pool.length + h.length >= 3) { h = h.concat(pool); src = h.length && pool.length ? 'marka' : src; }
      else if (opts.typeOf) {
        const t = opts.typeOf(it); let tp = [];
        if (t) Object.keys(D.items).forEach(k => { if (k !== sku && opts.typeOf(D.items[k]) === t) tp = tp.concat(saleHistory(C, D, IDX, k, 4)); });
        if (tp.length + h.length >= 3) { h = h.concat(tp); src = 'tur'; }
      }
    }
    if (!h.length) return lp > 0 ? { lo: lp, mid: lp, hi: lp, n: 0, src: 'liste', floor, under: false } : { lo: 0, mid: 0, hi: 0, n: 0, src: 'yok', floor, under: false };
    const ps = prices(h), lo = Math.round(quant(ps, .25)), mid = Math.round(quant(ps, .5)), hi = Math.round(quant(ps, .75));
    return { lo, mid, hi, n: h.length, src, floor, under: lo < floor };
  }
  const GUN = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const DILIM = [['sabah', 'sabah', 0, 12], ['ogle', 'öğleden sonra', 12, 17], ['aksam', 'akşam', 17, 24]];
  /** Ne zaman satıyorsunuz: son days günün satış belgeleri gün ve gün dilimine göre (adet ve tutar).
   *  best: en çok satış yapılan gün + dilim; enough: en az 8 satış varsa öneri güvenilir sayılır. */
  function bestTimes(C, D, IDX, now, days) {
    now = now || Date.now(); days = days || 180;
    const since = now - days * DAY, docs = {};
    for (const m of D.moves || []) {
      if (m.ts < since || m.ts > now || !C.isSale(m) || !(m.q > 0) || m.up == null || m.rev || (IDX.revOf && IDX.revOf[m.id])) continue;
      const d = m.doc && D.docs ? D.docs[m.doc] : null; if (d && d.status === 'void') continue;
      const id = m.doc || m.id, x = docs[id] || (docs[id] = { ts: m.ts, amt: 0 }); x.amt += m.q * m.up;
    }
    const day = GUN.map((l, i) => ({ d: i, l, n: 0, amt: 0 })), slot = DILIM.map(s => ({ k: s[0], l: s[1], n: 0, amt: 0 })), grid = {};
    let n = 0;
    Object.values(docs).forEach(x => {
      const t = new Date(x.ts), wd = t.getDay(), hr = t.getHours(), si = DILIM.findIndex(s => hr >= s[2] && hr < s[3]);
      day[wd].n++; day[wd].amt += x.amt; slot[si].n++; slot[si].amt += x.amt; n++;
      const k = wd + '-' + si; grid[k] = (grid[k] || 0) + 1;
    });
    let best = null; for (const k in grid) if (!best || grid[k] > best.n) { const [w, si] = k.split('-').map(Number); best = { d: w, day: GUN[w], slot: DILIM[si][1], n: grid[k] }; }
    const topDay = day.slice().sort((a, b) => b.n - a.n || b.amt - a.amt)[0], lowDay = day.slice().sort((a, b) => a.n - b.n || a.amt - b.amt)[0];
    return { n, days, day: day.map(x => Object.assign(x, { amt: r2(x.amt) })), slot: slot.map(x => Object.assign(x, { amt: r2(x.amt) })), best, topDay: n ? topDay : null, lowDay: n ? lowDay : null, enough: n >= 8 };
  }
  /** Rafta bekleyen ürünler için öneri: 180+ gün → mezata koy, 120+ gün → fiyatı aralığın altına çek
   *  (zararsız fiyatın altına inmeden), 60+ gün → öne çıkar (vitrin / ilan kartı). Bağlı paraya göre sıralı. */
  function agingAdvice(C, D, IDX, now, opts) {
    now = now || Date.now();
    const im = idleMoney(C, D, IDX, 0, now, 60), out = [];
    im.rows.forEach(r => {
      const b = priceBand(C, D, IDX, r.it.sku, opts) || {}, idle = r.idle;
      let act, text, price = null;
      if (idle >= 180 && !r.flex && !(opts && opts.mezat === false)) { act = 'mezat'; text = idle + ' gündür satılmadı: mezata koymayı deneyin'; }
      else if (idle >= 120) { price = Math.max(r.minPrice, Math.round((b.lo || r.price || r.minPrice) * .95 / 50) * 50); act = 'indir'; text = idle + ' gündür rafta: ' + price.toLocaleString('tr-TR') + ' ₺ civarına çekmeyi düşünün'; }
      else { act = 'one'; text = idle + ' gündür rafta: vitrine ya da ilana çıkarın'; }
      out.push({ it: r.it, idle, val: r.val, q: r.q, act, text, price, floor: r.minPrice, band: b });
    });
    return out.sort((a, b) => b.val - a.val);
  }

  /* ---------- "Ya şöyle olursa?" borç simülatörü ---------- */
  /** remaining borcu aylık ödemeyle kapatma. s = { units (ayda satılan ürün), profit (ürün başı brüt kâr),
   *  priceDelta (ürün başı fiyat değişimi, KDV dahil), vat (%), share (kârın borca ayrılan payı 0…1), extra (ek aylık ödeme) }.
   *  Döner: aylık ödeme, kaç ay, bitiş tarihi, ay ay kalan borç (en çok 240 ay). Ödeme sıfırsa months null. */
  function simulate(remaining, s, now) {
    now = now || Date.now(); s = s || {};
    const vat = s.vat != null ? s.vat : 20, perUnit = Math.max(0, (s.profit || 0) + (s.priceDelta || 0) / (1 + vat / 100));
    const monthly = r2(Math.max(0, (s.units || 0) * perUnit * (s.share != null ? s.share : 1) + (s.extra || 0)));
    const series = [];
    let rem = Math.max(0, remaining || 0), m = 0;
    series.push({ m: 0, rem: r2(rem) });
    if (monthly > 0) while (rem > 0.005 && m < 240) { rem = Math.max(0, rem - monthly); m++; series.push({ m, rem: r2(rem) }); }
    const months = remaining > 0 ? (monthly > 0 && rem <= 0.005 ? m : null) : 0;
    const d = new Date(now), end = months == null ? null : new Date(d.getFullYear(), d.getMonth() + months, 1).getTime();
    return { monthly, perUnit: r2(perUnit), months, end, series };
  }

  return { priceBand, bestTimes, agingAdvice, simulate, GUN, monthStory, applyAuctionFee, saleHistory, expectedPrice, breakEven, itemProfit, unitProfit, salesTarget, itemImpact, idleMoney };
});

