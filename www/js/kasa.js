/* StokShizu — giderler ve gün sonu kasası. Saf mantık, DOM yok; tarayıcıda window.SSKasa, Node'da require.
 *
 * Kasa = çekmecedeki para. Satış, iade, mal kabul, cari fişi, gider ve servis kayıtlarından TÜRETİLİR; ayrıca yazılmaz.
 * Elle yazılan yalnızca şunlardır (D.kasa):
 *   acl açılış parası · gir para koyma · cik para alma (bankaya yatırma dahil) · doviz bozdurma/alma · kap gün sonu sayımı
 * Her sayım (ve açılış) bir ÇAPA'dır: beklenen = son çapada sayılan + çapadan sonraki nakit hareketler.
 *   Bu yüzden sayılmış güne sonradan yazılan geçmiş tarihli kayıt bugünkü beklentiyi değiştirmez;
 *   o günün kapanışında "sonradan eklenen" olarak görünür (lateOf).
 * İptaller: belge (satış/iade/mal kabul) iptalinde para iptal anında geri verilmiş sayılır (ters hareket, voidTs).
 *   Fiş, gider ve elle kayıt iptali yazım düzeltmesidir: kayıt hiç olmamış sayılır.
 * Dövizli nakit TL kasasına karışmaz; her döviz kendi tutarıyla ayrı izlenir.
 */
(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./cari.js') : root.SSCari);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.SSKasa = api;
})(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';
  const r2 = n => { const x = Math.round((n + (n < 0 ? -1e-9 : 1e-9)) * 100) / 100; return x === 0 ? 0 : x; };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const pad = n => String(n).padStart(2, '0');
  const dayKey = ts => { const d = new Date(ts); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const ymKey = ts => dayKey(ts).slice(0, 7);
  const dayStart = k => { const p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]).getTime(); };
  const dayEnd = k => { const p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2] + 1).getTime() - 1; };
  const isDay = k => /^\d{4}-\d{2}-\d{2}$/.test(k || '') && dayKey(dayStart(k)) === k;
  const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
  const live = e => isObj(e) && e.status !== 'void';
  const MAX = 1e9;

  const CATS = [['kira', 'Kira'], ['maas', 'Maaş'], ['kargo', 'Kargo'], ['fatura', 'Faturalar'], ['diger', 'Diğer']];
  const PAYS = { nakit: 'Nakit', kart: 'Kart', havale: 'Havale / EFT' };
  const CURS = ['USD', 'EUR', 'CHF', 'GBP'];
  const DENOMS = [200, 100, 50, 20, 10, 5, 1, 0.5, 0.25];
  const REASONS = ['Para üstü hatası', 'Yazılmayan satış', 'Yazılmayan gider', 'Yazılmayan para alma / koyma', 'Nedeni bulunamadı'];
  const OUT_WHY = { banka: 'Bankaya yatırıldı', sahip: 'Mağaza sahibi aldı', diger: 'Kasadan alındı' };
  const SRC = { satis: 'Nakit satış', tahsilat: 'Nakit tahsilat', servis: 'Servis ödemesi', giris: 'Kasaya konan', doviz: 'Döviz bozdurma / alma', iptal: 'İptal edilen belgeler',
    iade: 'Nakit iade', malalim: 'Mal alımı', odeme: 'Cariye ödeme', gider: 'Giderler', cikis: 'Kasadan alınan' };

  /* ---------- numara, kilit ---------- */
  const peek = (D, p) => p + '-' + String(((D.seq || {})[p] || 0) + 1).padStart(6, '0');
  function takeNo(D, p) { D.seq = D.seq || {}; const n = peek(D, p); D.seq[p] = (D.seq[p] || 0) + 1; return n; }
  const locked = (D, ts) => !!(D.cfg && D.cfg.lockTs && ts <= D.cfg.lockTs);
  const LOCK = 'Bu tarih kapatılmış bir döneme ait.';
  /** Form tarihinden zaman: bugünse şu an, geçmişse o günün öğlesi. */
  function tsOf(day, now) { return !day || day === dayKey(now) ? now : dayStart(day) + 12 * 36e5; }
  const amtOk = v => typeof v === 'number' && isFinite(v) && v > 0 && v <= MAX;

  /* ---------- nakit ve diğer para hareketleri ---------- */
  const rawGross = d => K.docGrossTRY(Object.assign({}, d, { cur: 'TRY' }));   // belgenin kendi para birimindeki tutarı
  /** Servis modülü ayrı geliştiriliyor: ödeme listesi hangi adla gelirse okunur, yoksa hiçbir şey olmaz. */
  function servisEvents(D) {
    const out = [], S = D.servis, list = Array.isArray(S) ? S : isObj(S) ? (Array.isArray(S.list) ? S.list : Object.values(S)) : [];
    for (const s of list) {
      if (!isObj(s)) continue;
      const ps = [s.pays, s.payments, s.odemeler].find(Array.isArray) || [];
      for (const p of ps) {
        if (!live(p)) continue;
        const cur = CURS.includes(p.cur) ? p.cur : 'TRY', v = +(cur !== 'TRY' && p.camt != null ? p.camt : p.amt), ts = +p.ts;
        if (!isFinite(v) || !v || !(ts > 0)) continue;
        out.push({ ts, amt: v, cur, tl: +p.amt || v, m: p.method || p.pay || 'nakit', src: 'servis', l: SRC.servis, no: String(s.no || ''), ref: s.id });
      }
    }
    return out;
  }
  /** Bütün para hareketleri: {ts, amt (+giren −çıkan, kendi para birimi), cur, tl, m (ödeme şekli), src, l, no, ref}. */
  function allEvents(D, sayim) {   // sayim: sayımlar başka yerdeyse (sunucunun süzülmüş verisi)
    const out = [];
    const add = (ts, amt, cur, tl, m, src, l, no, ref, x) => out.push(Object.assign({ ts, amt: r2(amt), cur, tl: r2(tl), m, src, l, no: no || '', ref }, x));
    for (const id in D.docs || {}) {
      const d = D.docs[id]; if (!isObj(d)) continue;
      const src = { sale: 'satis', sret: 'iade', rcpt: 'malalim' }[d.kind]; if (!src) continue;
      let m = K.payOf(d); if (m === 'pesin') m = 'nakit';           // ödeme şekli yazılmamış eski belge
      const cur = d.cur && d.cur !== 'TRY' ? d.cur : 'TRY', s = d.kind === 'sale' ? 1 : -1, v = s * rawGross(d), tl = s * K.docGrossTRY(d);
      if (!v) continue;
      if (d.status === 'void' && !(d.voidTs > 0)) continue;
      // Sayılmış güne sonradan yazılıp iptal edilen belge: girişi hiçbir beklentiye katılmadı, iptali de bugünden düşmez.
      if (d.status === 'void' && d.cts > d.ts && (sayim || D.kasa || []).some(a => isAnchor(a) && a.ts >= d.ts && a.ts < d.cts)) continue;
      add(d.ts, v, cur, tl, m, src, SRC[src], d.no, id, d.status === 'void' ? { gone: d.voidTs } : null);
      if (d.status === 'void') add(d.voidTs, -v, cur, -tl, m, 'iptal', { sale: 'Satış', sret: 'İade', rcpt: 'Mal kabul' }[d.kind] + ' iptali', d.no, id, { born: d.ts, of: src });
    }
    for (const s of D.cari || []) {
      if (!live(s) || (s.kind !== 'tah' && s.kind !== 'ode')) continue;
      const g = s.kind === 'tah' ? 1 : -1, fx = s.cur && s.cur !== 'TRY';
      add(s.ts, g * (fx ? +s.camt || 0 : s.amt), fx ? s.cur : 'TRY', g * s.amt, s.method || 'nakit', g > 0 ? 'tahsilat' : 'odeme', g > 0 ? SRC.tahsilat : SRC.odeme, s.no, s.id);
    }
    for (const e of D.gider || []) if (live(e)) add(e.ts, -e.amt, 'TRY', -e.amt, e.pay, 'gider', 'Gider · ' + catL(D, e.cat), e.no, e.id);
    for (const e of D.kasa || []) {
      if (!live(e)) continue;
      if (e.kind === 'gir') add(e.ts, e.amt, e.cur || 'TRY', e.amt, 'nakit', 'giris', SRC.giris, e.no, e.id, { note: e.note });
      else if (e.kind === 'cik') add(e.ts, -e.amt, e.cur || 'TRY', -e.amt, 'nakit', 'cikis', OUT_WHY[e.why] || OUT_WHY.diger, e.no, e.id, { note: e.note });
      else if (e.kind === 'doviz') {
        const g = e.dir === 'sat' ? 1 : -1, l = g > 0 ? e.cur + ' bozduruldu' : e.cur + ' alındı';
        add(e.ts, -g * e.camt, e.cur, -g * e.amt, 'nakit', 'doviz', l, e.no, e.id); add(e.ts, g * e.amt, 'TRY', g * e.amt, 'nakit', 'doviz', l, e.no, e.id);
      }
    }
    for (const e of servisEvents(D)) out.push(e);
    return out.sort((a, b) => a.ts - b.ts);
  }
  /** (from, to] aralığı. Aynı aralıkta hem kaydedilip hem iptal edilen belge iki satır değil, hiç görünmez. */
  function between(ev, from, to) {
    return ev.filter(e => e.ts > from && e.ts <= to && !(e.gone != null && e.gone > from && e.gone <= to) && !(e.born != null && e.born > from && e.born <= to));
  }

  /* ---------- çapa ve beklenen ---------- */
  const isAnchor = e => live(e) && (e.kind === 'acl' || e.kind === 'kap');
  /** ts'den önceki (dahil değil) son geçerli açılış/sayım. */
  function anchor(D, ts) { let a = null; for (const e of D.kasa || []) if (isAnchor(e) && (ts == null || e.ts < ts) && (!a || e.ts > a.ts)) a = e; return a; }
  const counted = a => a.kind === 'kap' ? a.cnt : a.amt;
  function calc(D, a, to) {
    const ev = between(allEvents(D), a.ts, to), cash = ev.filter(e => e.m === 'nakit');
    const o = { open: counted(a), openTs: a.ts, to, in: 0, out: 0, exp: 0, src: {}, fx: {}, sales: {}, rets: {}, cash };
    for (const c in a.fxc || {}) o.fx[c] = { open: a.fxc[c], in: 0, out: 0, exp: 0 };
    for (const e of cash) {
      if (e.cur === 'TRY') {
        if (e.amt > 0) o.in += e.amt; else o.out -= e.amt;
        const x = o.src[e.src] || (o.src[e.src] = { in: 0, out: 0 }); if (e.amt > 0) x.in = r2(x.in + e.amt); else x.out = r2(x.out - e.amt);
      } else { const x = o.fx[e.cur] || (o.fx[e.cur] = { open: 0, in: 0, out: 0, exp: 0 }); if (e.amt > 0) x.in += e.amt; else x.out -= e.amt; }
    }
    for (const e of ev) {   // satış özeti: bütün ödeme şekilleri, TL karşılığı
      const s = e.src === 'satis' ? o.sales : e.src === 'iade' ? o.rets : null; if (s) s[e.m] = r2((s[e.m] || 0) + Math.abs(e.tl));
    }
    o.in = r2(o.in); o.out = r2(o.out); o.exp = r2(o.open + o.in - o.out);
    for (const c in o.fx) { const x = o.fx[c]; x.in = r2(x.in); x.out = r2(x.out); x.exp = r2(x.open + x.in - x.out); if (!x.open && !x.in && !x.out) delete o.fx[c]; }
    return o;
  }
  /** Şu anki kasa. Açılış girilmemişse null. */
  function state(D, now) { const a = anchor(D); return a ? Object.assign(calc(D, a, now || Date.now()), { anchor: a }) : null; }
  const closings = D => (D.kasa || []).filter(e => isObj(e) && e.kind === 'kap').sort((a, b) => b.ts - a.ts || b.cts - a.cts);
  const closedOn = (D, day) => (D.kasa || []).find(e => live(e) && e.kind === 'kap' && e.day === day) || null;
  /** Verilen zamana yazılacak kayıt sayılmış bir güne mi düşüyor? O kapanışı döner. */
  const countedAt = (D, ts) => { const a = anchor(D); return a && ts <= a.ts ? a : null; };

  /* ---------- kasa kayıtları ---------- */
  const stamp = (o, D, pre, by) => { o.id = uid(); o.no = peek(D, pre); o.status = 'posted'; if (by) o.by = by; return o; };
  function fxClean(o) { const r = {}; for (const c of CURS) { const v = o && o[c]; if (typeof v === 'number' && isFinite(v) && v >= 0) r[c] = r2(v); } return r; }
  function makeOpen(D, o) {
    const now = o.now || Date.now();
    if (anchor(D)) return { err: 'Kasa zaten başlatılmış.' };
    if (typeof o.amt !== 'number' || !isFinite(o.amt) || o.amt < 0 || o.amt > MAX) return { err: 'Çekmecedeki parayı yazın (boşsa 0).' };
    return { rec: stamp({ kind: 'acl', ts: now, amt: r2(o.amt), fxc: fxClean(o.fx) }, D, 'KSA', o.by) };
  }
  /** Elle kayıt: kind gir | cik | doviz. Döviz: dir 'sat' (döviz verip TL aldık) | 'al'. */
  function makeMove(D, o) {
    const now = o.now || Date.now();
    if (!['gir', 'cik', 'doviz'].includes(o.kind)) return { err: 'Geçersiz işlem.' };
    const a = anchor(D); if (!a) return { err: 'Önce kasayı başlatın.' };
    if (!amtOk(o.amt)) return { err: 'Tutar 0’dan büyük olmalı.' };
    if (o.day && (!isDay(o.day) || o.day > dayKey(now))) return { err: 'İleri tarihli kayıt girilemez.' };
    let ts = tsOf(o.day, now);
    if (locked(D, ts)) return { err: LOCK };
    if (ts <= a.ts) return { err: 'O günün kasası sayıldı. Kaydı bugünün tarihiyle girin.' };
    const e = { kind: o.kind, ts, amt: r2(o.amt) };
    if (o.kind === 'doviz') {
      if (!CURS.includes(o.cur)) return { err: 'Döviz seçin.' };
      if (!amtOk(o.camt)) return { err: 'Döviz tutarını yazın.' };
      e.cur = o.cur; e.camt = r2(o.camt); e.dir = o.dir === 'al' ? 'al' : 'sat';
    } else if (CURS.includes(o.cur)) e.cur = o.cur;
    if (o.kind === 'cik') e.why = OUT_WHY[o.why] ? o.why : 'diger';
    if (o.note) e.note = String(o.note).slice(0, 200);
    return { rec: stamp(e, D, 'KSA', o.by) };
  }
  const countSum = c => { let t = 0; for (const d of DENOMS) { const n = +(c || {})[d]; if (n > 0 && isFinite(n)) t += d * Math.floor(n); } return r2(t); };
  /** Sayımın bitiş anı: bugünse şu an, geçmiş günse gün sonu. */
  const cutOf = (day, now) => day === dayKey(now) ? now : dayEnd(day);
  function checkClose(D, day, now) {
    const a = anchor(D); if (!a) return 'Önce kasayı başlatın.';
    if (!isDay(day) || day > dayKey(now)) return 'İleri tarihli gün kapatılamaz.';
    if (closedOn(D, day)) return 'Bu günün kasası zaten kapatılmış.';
    const cut = cutOf(day, now); if (cut <= a.ts) return 'Bu günden sonra sayım yapılmış; eski gün kapatılamaz.';
    return locked(D, cut) ? LOCK : null;
  }
  const preview = (D, day, now) => calc(D, anchor(D), cutOf(day, now));
  /** Gün sonu: {day, cnt, counts, fx:{USD:n}, why, note}. Fark varsa neden zorunlu. Beklenen rakam kayda sabitlenir. */
  function makeClose(D, o) {
    const now = o.now || Date.now(), day = o.day || dayKey(now), bad = checkClose(D, day, now);
    if (bad) return { err: bad };
    const cnt = o.cnt != null ? o.cnt : countSum(o.counts);
    if (typeof cnt !== 'number' || !isFinite(cnt) || cnt < 0 || cnt > MAX) return { err: 'Sayılan tutar geçersiz.' };
    const c = preview(D, day, now), fxc = fxClean(o.fx), fxd = {};
    for (const k in c.fx) { if (fxc[k] == null) return { err: k + ' tutarını da sayın (yoksa 0).' }; fxd[k] = { exp: c.fx[k].exp, cnt: fxc[k] }; }
    const diff = r2(cnt - c.exp), fdiff = Object.keys(fxd).some(k => Math.abs(fxd[k].cnt - fxd[k].exp) >= 0.01);
    if ((Math.abs(diff) >= 0.01 || fdiff) && !o.why) return { err: 'Fark var: nedenini seçin.' };
    const e = { kind: 'kap', ts: c.to, cts: now, day, from: c.openTs, open: c.open, in: c.in, out: c.out, exp: c.exp, cnt: r2(cnt), diff, src: c.src, sales: c.sales, rets: c.rets, fxc, fxd };
    if (o.counts && o.cnt == null) { e.counts = {}; for (const d of DENOMS) if (+o.counts[d] > 0) e.counts[d] = Math.floor(+o.counts[d]); }
    if (Math.abs(diff) >= 0.01 || fdiff) e.why = String(o.why).slice(0, 80);
    if (o.note) e.note = String(o.note).slice(0, 200);
    return { rec: stamp(e, D, 'KSA', o.by) };
  }
  /** Kapanıştan sonra o döneme yazılan/iptal edilen kayıtların etkisi: {d, exp, diff}; yoksa null. Kapanış kaydı değişmez. */
  function lateOf(D, k) {
    if (!live(k)) return null;
    const a = (D.kasa || []).filter(e => isAnchor(e) && e.ts < k.ts).sort((x, y) => y.ts - x.ts)[0]; if (!a) return null;
    const c = calc(D, a, k.ts), d = r2(c.exp - k.exp);
    return Math.abs(d) < 0.01 ? null : { d, exp: c.exp, diff: r2(k.cnt - c.exp) };
  }
  function voidKasa(D, id, reason, now) {
    const e = (D.kasa || []).find(x => x.id === id);
    if (!e) return { err: 'Kayıt bulunamadı.' };
    if (e.status === 'void') return { err: 'Zaten iptal edilmiş.' };
    if (!reason) return { err: 'İptal nedeni yazın.' };
    if (locked(D, e.ts)) return { err: LOCK };
    if (isAnchor(e)) {
      if (anchor(D) !== e) return { err: 'Yalnız son sayım geri alınabilir.' };
      if (e.kind === 'acl' && (D.kasa || []).some(x => live(x) && x !== e)) return { err: 'Kasada başka kayıtlar var; açılış iptal edilemez.' };
    }
    e.status = 'void'; e.voidReason = String(reason).slice(0, 200); e.voidTs = now || Date.now();
    return { rec: e };
  }

  /* ---------- giderler ---------- */
  const cats = (D, all) => CATS.map(c => ({ id: c[0], l: c[1] })).concat(((D.cfg || {}).giderCats || []).filter(c => all || !c.off));
  function catL(D, id) { const c = cats(D, true).find(x => x.id === id); return c ? c.l : 'Diğer'; }
  const lc = s => String(s).trim().toLocaleLowerCase('tr-TR');
  function addCat(D, name) {
    const l = String(name || '').trim().slice(0, 40); if (!l) return { err: 'Tür adını yazın.' };
    const ex = cats(D, true).find(c => lc(c.l) === lc(l)); if (ex) { if (ex.off) delete ex.off; return { cat: ex }; }
    const c = { id: 'k' + uid(), l }; D.cfg.giderCats = (D.cfg.giderCats || []).concat(c); return { cat: c };
  }
  const netOf = e => e.vat > 0 ? r2(e.amt / (1 + e.vat / 100)) : e.amt;
  function makeGider(D, o) {
    const now = o.now || Date.now();
    if (!cats(D, true).some(c => c.id === o.cat)) return { err: 'Gider türünü seçin.' };
    if (!amtOk(o.amt)) return { err: 'Tutar 0’dan büyük olmalı.' };
    if (!PAYS[o.pay]) return { err: 'Ödeme şeklini seçin.' };
    if (o.vat != null && !(o.vat >= 0 && o.vat < 100)) return { err: 'KDV oranı geçersiz.' };
    if (o.day && (!isDay(o.day) || o.day > dayKey(now))) return { err: 'İleri tarihli gider girilemez.' };
    const ts = tsOf(o.day, now); if (locked(D, ts)) return { err: LOCK };
    if (o.tpl && postedFor(D, o.tpl, o.tym)) return { err: 'Bu ayın kaydı zaten girilmiş.' };
    const e = { ts, cts: now, cat: o.cat, amt: r2(o.amt), pay: o.pay };
    if (o.vat > 0) e.vat = +o.vat;
    if (o.note) e.note = String(o.note).slice(0, 200);
    if (o.tpl) { e.tpl = o.tpl; e.tym = o.tym || ymKey(ts); }
    return { rec: stamp(e, D, 'GDR', o.by) };
  }
  function voidGider(D, id, reason, now) {
    const e = (D.gider || []).find(x => x.id === id);
    if (!e) return { err: 'Kayıt bulunamadı.' };
    if (e.status === 'void') return { err: 'Zaten iptal edilmiş.' };
    if (!reason) return { err: 'İptal nedeni yazın.' };
    if (locked(D, e.ts)) return { err: 'Kapatılmış döneme ait gider iptal edilemez.' };
    e.status = 'void'; e.voidReason = String(reason).slice(0, 200); e.voidTs = now || Date.now();
    return { rec: e };
  }
  function unvoidGider(D, id) {
    const e = (D.gider || []).find(x => x.id === id);
    if (!e || e.status !== 'void') return { err: 'Kayıt zaten geçerli.' };
    if (locked(D, e.ts)) return { err: LOCK };
    if (e.tpl && postedFor(D, e.tpl, e.tym)) return { err: 'Bu ay için başka bir kayıt girilmiş.' };
    e.status = 'posted'; delete e.voidReason; delete e.voidTs; return { rec: e };
  }
  function giderSum(D, from, to) {
    const o = { amt: 0, net: 0, vat: 0, n: 0, cat: {}, pay: {} };
    for (const e of D.gider || []) {
      if (!live(e) || e.ts < from || e.ts > to) continue;
      const n = netOf(e); o.amt += e.amt; o.net += n; o.n++;
      o.cat[e.cat] = r2((o.cat[e.cat] || 0) + n); o.pay[e.pay] = r2((o.pay[e.pay] || 0) + e.amt);
    }
    o.amt = r2(o.amt); o.net = r2(o.net); o.vat = r2(o.amt - o.net); return o;
  }
  /** Net kâr = brüt kâr − giderler (KDV yazıldıysa KDV hariç; brüt kâr da KDV hariçtir). rows: C.profitByMonth çıktısı, değişmez.
   *  servis(ym) verilirse o ayın servis geliri (SSServis.income().profit) ayrı satır olarak eklenir; ürün satışının brüt kârına karışmaz. */
  function netMonths(D, rows, servis) {
    const g = {}; for (const e of D.gider || []) if (live(e)) { const k = ymKey(e.ts); g[k] = (g[k] || 0) + netOf(e); }
    return rows.map(r => { const o = { ym: r.ym, brut: r.profit, gider: r2(g[r.ym] || 0) }, v = servis ? r2(servis(r.ym) || 0) : 0; if (servis) o.servis = v; o.net = r2(r.profit + v - o.gider); return o; });
  }

  /* ---------- her ay tekrarlayan giderler: yalnız önerilir, kendiliğinden yazılmaz ---------- */
  const tpls = D => (D.cfg || {}).giderSablon || [];
  function postedFor(D, id, ym) { return (D.gider || []).find(e => live(e) && e.tpl === id && e.tym === ym) || null; }
  function addTpl(D, e) {
    const t = { id: 't' + uid(), cat: e.cat, amt: e.amt, pay: e.pay, day: new Date(e.ts).getDate(), from: ymKey(e.ts), skip: [] };
    if (e.vat) t.vat = e.vat; if (e.note) t.note = e.note;
    D.cfg.giderSablon = tpls(D).concat(t); e.tpl = t.id; e.tym = t.from; return t;
  }
  function stopTpl(D, id, on) { const t = tpls(D).find(x => x.id === id); if (!t) return null; if (on) { delete t.off; t.from = on; } else t.off = true; return t; }
  function skipTpl(D, id, ym) { const t = tpls(D).find(x => x.id === id); if (t && !t.skip.includes(ym)) t.skip.push(ym); return t; }
  /** Bekleyen öneriler (en fazla son 12 ay; kapalı dönemler hariç). ahead gün içinde gelecek olanlar soon:true ile. */
  function due(D, now, ahead) {
    const out = [], n = new Date(now);
    for (const t of tpls(D)) {
      if (t.off) continue;
      const last = (D.gider || []).filter(e => live(e) && e.tpl === t.id).sort((a, b) => b.ts - a.ts)[0];
      for (let i = 11; i >= -1; i--) {
        const y = n.getFullYear(), m = n.getMonth() - i, ld = new Date(y, m + 1, 0).getDate(), ts = new Date(y, m, Math.min(t.day, ld), 12).getTime(), ym = ymKey(ts);
        const st = dayStart(dayKey(ts));
        if (ym < t.from || t.skip.includes(ym) || locked(D, ts) || st > now + (ahead || 0) * 864e5 || postedFor(D, t.id, ym)) continue;
        out.push({ t, ym, ts, day: dayKey(ts), amt: last ? last.amt : t.amt, soon: st > now });
      }
    }
    return out.sort((a, b) => a.ts - b.ts);
  }

  /* ---------- gün özeti ---------- */
  /** Kasiyer (full=false) ödeme ve giderleri ayrı ayrı görmez, tek satırda toplanır. */
  function srcRows(src, full) {
    const I = [], O = []; let mix = 0;
    for (const k in SRC) {
      const x = (src || {})[k]; if (!x) continue;
      if (x.in) I.push([SRC[k], x.in]);
      if (x.out) { if (!full && ['malalim', 'odeme', 'gider'].includes(k)) mix = r2(mix + x.out); else O.push([SRC[k], x.out]); }
    }
    if (mix) O.push(['Ödemeler ve giderler', mix]);
    return { in: I, out: O };
  }
  const diffL = d => Math.abs(d) < 0.01 ? 'Fark yok' : d > 0 ? 'Fazla' : 'Eksik';
  const ML = m => ({ nakit: 'Nakit', kart: 'Kart', havale: 'Havale / EFT', acik: 'Veresiye' })[m] || m;
  /** Paylaşılan özet: [{t, r?, b?, hr?}]. Kâr hiçbir zaman yazılmaz. f: {tl(n), day(k), time(ts), fx(n,cur)} */
  function summaryLines(D, k, f, full) {
    const L = [{ t: (D.cfg && D.cfg.company) || 'StokShizu', b: 1, s: 16 }, { t: 'Gün sonu kasa özeti' + (k.status === 'void' ? ' (geri alındı)' : ''), b: 1, s: 12 }, { t: f.day(k.day) + ' · ' + k.no }, { t: f.time(k.from) + ' – ' + f.time(k.ts) + ' arası' }, { hr: 1 }];
    const S = Object.keys(k.sales || {}), R = Object.keys(k.rets || {});
    if (S.length) { L.push({ t: 'Satışlar', r: f.tl(r2(S.reduce((a, m) => a + k.sales[m], 0))), b: 1 }); S.forEach(m => L.push({ t: '  ' + ML(m), r: f.tl(k.sales[m]) })); }
    if (R.length) { L.push({ t: 'İadeler', r: f.tl(r2(R.reduce((a, m) => a + k.rets[m], 0))), b: 1 }); R.forEach(m => L.push({ t: '  ' + ML(m), r: f.tl(k.rets[m]) })); }
    if (S.length || R.length) L.push({ hr: 1 });
    const s = srcRows(k.src, full);
    L.push({ t: 'Açılış', r: f.tl(k.open) }); s.in.forEach(x => L.push({ t: '+ ' + x[0], r: f.tl(x[1]) })); s.out.forEach(x => L.push({ t: '- ' + x[0], r: f.tl(x[1]) }));
    L.push({ t: 'Kasada olması gereken', r: f.tl(k.exp), b: 1 }, { t: 'Sayılan', r: f.tl(k.cnt), b: 1 }, { t: diffL(k.diff), r: f.tl(Math.abs(k.diff)), b: 1 });
    for (const c in k.fxd || {}) L.push({ t: c + ': olması gereken ' + f.fx(k.fxd[c].exp, c), r: 'sayılan ' + f.fx(k.fxd[c].cnt, c) });
    if (k.why) L.push({ t: 'Farkın nedeni: ' + k.why }); if (k.note) L.push({ t: 'Not: ' + k.note }); if (k.by) L.push({ t: 'Sayan: ' + k.by });
    return L;
  }
  const linesText = L => L.map(x => x.hr ? '' : x.t + (x.r ? ': ' + x.r : '')).join('\n');

  /* ---------- eski / bozuk veri ---------- */
  function clean(D) {
    let bad = 0; const num = v => typeof v === 'string' && v.trim() !== '' ? Number(v.replace(',', '.')) : v;
    const fin = v => typeof v === 'number' && isFinite(v), ID = /^[\w-]{1,64}$/;
    const base = (L, fs) => (Array.isArray(L) ? L : []).filter(e => {
      if (!isObj(e)) { bad++; return false; }
      for (const f of fs) { e[f] = num(e[f]); if (!fin(e[f])) { bad++; return false; } }
      if (!ID.test(e.id)) e.id = uid();
      ['no', 'note', 'by', 'why', 'voidReason'].forEach(f => { if (e[f] != null && typeof e[f] !== 'string') e[f] = isObj(e[f]) ? '' : String(e[f]); });
      if (e.status !== 'void') e.status = 'posted'; return true;
    });
    D.gider = base(D.gider, ['ts', 'amt']);
    for (const e of D.gider) { if (!PAYS[e.pay]) e.pay = 'havale'; if (e.vat != null) { e.vat = num(e.vat); if (!(e.vat > 0 && e.vat < 100)) delete e.vat; } if (typeof e.cat !== 'string') e.cat = 'diger'; }
    const nums = o => { const r = {}; if (isObj(o)) for (const c in o) if (fin(num(o[c]))) r[c] = num(o[c]); return r; };
    D.kasa = base(D.kasa, ['ts']).filter(e => {
      const ok = e.kind === 'kap' ? ['cnt', 'exp', 'open', 'in', 'out', 'diff', 'from'].every(f => fin(e[f] = num(e[f]))) && isDay(e.day)
        : ['acl', 'gir', 'cik', 'doviz'].includes(e.kind) && fin(e.amt = num(e.amt)) && (e.kind !== 'doviz' || (CURS.includes(e.cur) && fin(e.camt = num(e.camt))));
      if (!ok) { bad++; return false; }
      if (e.cur != null && !CURS.includes(e.cur)) delete e.cur;
      if (e.kind === 'kap' || e.kind === 'acl') e.fxc = fxClean(nums(e.fxc));
      if (e.kind === 'kap') {
        e.sales = nums(e.sales); e.rets = nums(e.rets); if (e.counts) e.counts = nums(e.counts);
        const s = {}, x = {}; for (const k in SRC) if (isObj(e.src) && isObj(e.src[k])) s[k] = Object.assign({ in: 0, out: 0 }, nums(e.src[k]));
        for (const c of CURS) if (isObj(e.fxd) && isObj(e.fxd[c])) x[c] = Object.assign({ exp: 0, cnt: 0 }, nums(e.fxd[c]));
        e.src = s; e.fxd = x; if (!fin(e.cts)) e.cts = e.ts;
      }
      return true;
    });
    const c = D.cfg;
    c.giderCats = (Array.isArray(c.giderCats) ? c.giderCats : []).filter(x => isObj(x) && ID.test(x.id) && typeof x.l === 'string');
    c.giderSablon = (Array.isArray(c.giderSablon) ? c.giderSablon : []).filter(t => isObj(t) && ID.test(t.id) && fin(t.amt = num(t.amt)) && /^\d{4}-\d{2}$/.test(t.from) && (t.day = num(t.day)) >= 1 && t.day <= 31);
    c.giderSablon.forEach(t => { t.skip = Array.isArray(t.skip) ? t.skip.filter(x => typeof x === 'string') : []; if (!PAYS[t.pay]) t.pay = 'havale'; if (typeof t.cat !== 'string') t.cat = 'diger'; if (t.note != null) t.note = String(t.note); });
    return bad;
  }

  return { CATS, PAYS, CURS, DENOMS, REASONS, OUT_WHY, SRC, r2, dayKey, dayStart, dayEnd, takeNo, allEvents, between, anchor, state, preview, closings, closedOn, countedAt, checkClose,
    makeOpen, makeMove, makeClose, lateOf, voidKasa, countSum, cats, catL, addCat, netOf, makeGider, voidGider, unvoidGider, giderSum, netMonths,
    tpls, addTpl, stopTpl, skipTpl, due, srcRows, diffL, ML, summaryLines, linesText, clean };
});
