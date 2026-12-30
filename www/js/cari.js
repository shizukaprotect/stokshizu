/* StokShizu — cari hesap (müşteri / tedarikçi borç-alacak) iş mantığı. Saf fonksiyonlar;
 * tarayıcıda window.SSCari, Node testlerinde require ile çalışır.
 *
 * İşaret kuralı (işletmenin defterinden, carinin hesabı):
 *   Borç   = cari bize borçlandı (satış, bizim yaptığımız ödeme, borç dekontu)
 *   Alacak = cari alacaklandı   (tahsilat, mal kabul, müşteri iadesi, alacak dekontu)
 *   Bakiye = Borç − Alacak.  > 0 "Borçlu" (bize borcu var) · < 0 "Alacaklı" (bizim ona borcumuz var)
 *
 * Kaynaklar:
 *  1) Belgeler (D.docs): satış → borç, müşteri iadesi → alacak, mal kabul → alacak.
 *     Belgenin ödeme şekli (doc.pay) açık hesap ("acik") değilse aynı anda karşı kayıt oluşur:
 *     peşin satışta tahsilat, peşin mal kabulde ödeme, nakit iadede ödeme. Böylece bakiye değişmez
 *     ama ekstrede hem fatura hem ödemesi görünür. Ödeme şekli yazılmamış eski belgeler peşin sayılır.
 *     Carisiz belge (perakende müşteri) cari hesaba yazılmaz. İptal edilen belge hiç sayılmaz.
 *  2) Cari fişleri (D.cari): tahsilat, ödeme, borç/alacak dekontu, açılış bakiyesi.
 *     Fişler silinmez; iptal edilir (status: 'void').
 * Tutarlar TL'dir; dövizli belge ve fişler kaydedildiği andaki kurla çevrilir, döviz tutarı ayrıca saklanır.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SSCari = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DAY = 864e5;
  const r2 = n => Math.round(n * 100) / 100;

  const METHODS = { nakit: 'Nakit', kart: 'Kredi kartı', havale: 'Havale / EFT', cek: 'Çek', senet: 'Senet', mahsup: 'Mahsup' };
  const PAY_SALE = ['nakit', 'kart', 'havale', 'acik'];
  const PAY_RCPT = ['acik', 'nakit', 'kart', 'havale'];
  const PAY_SRET = ['nakit', 'kart', 'havale', 'acik'];
  const PAY_L = { nakit: 'Nakit', kart: 'Kredi kartı', havale: 'Havale / EFT', acik: 'Açık hesap (veresiye)', pesin: 'Peşin' };

  /** Cari fiş türleri. side: 'B' borç, 'A' alacak, null = kayıtta seçilir (açılış bakiyesi). */
  const KINDS = {
    tah: { l: 'Tahsilat', pre: 'THS', side: 'A' },
    ode: { l: 'Ödeme', pre: 'ODM', side: 'B' },
    bdek: { l: 'Borç dekontu', pre: 'DEK', side: 'B' },
    adek: { l: 'Alacak dekontu', pre: 'DEK', side: 'A' },
    acl: { l: 'Açılış bakiyesi', pre: 'ACL', side: null },
    kfark: { l: 'Kur farkı', pre: 'KFD', side: null }
  };
  const AGE = [{ l: '0–30 gün', max: 30 }, { l: '31–60 gün', max: 60 }, { l: '61–90 gün', max: 90 }, { l: '90+ gün', max: Infinity }];

  function peekNo(D, kind) { const p = KINDS[kind].pre; return p + '-' + String(((D.seq || {})[p] || 0) + 1).padStart(6, '0'); }
  function takeNo(D, kind) { const p = KINDS[kind].pre; D.seq = D.seq || {}; D.seq[p] = (D.seq[p] || 0) + 1; return p + '-' + String(D.seq[p]).padStart(6, '0'); }

  function docGrossTRY(doc) {
    let g = 0;
    for (const l of doc.lines || []) {
      const line = l.q * l.price;
      g += (doc.kind === 'rcpt') ? line * (1 + (l.vat || 0) / 100) : line;
    }
    const fx = doc.cur && doc.cur !== 'TRY' ? (doc.fx || 1) : 1;
    return r2(g * fx);
  }
  const DOC_L = { sale: 'Satış', sret: 'Müşteri iadesi', rcpt: 'Mal kabul' };
  const payOf = doc => doc.pay || 'pesin';

  /** Bir belgenin cari satırları. Belge türü desteklenmiyorsa, carisi yoksa ya da iptalse boş liste. */
  function docEntries(D, doc, termDays) {
    if (!doc || !doc.party || (doc.status === 'void' && !doc.voidLate) || !DOC_L[doc.kind]) return [];
    const amt = docGrossTRY(doc);
    if (!amt) return [];
    const pay = payOf(doc), out = [];
    const base = { ts: doc.ts, party: doc.party, no: doc.no, src: 'doc', ref: doc.id, dk: doc.kind };
    const due = pay === 'acik' ? doc.ts + (termDays || 0) * DAY : doc.ts;
    if (doc.kind === 'sale') {
      out.push(Object.assign({}, base, { l: 'Satış fişi', b: amt, a: 0, due }));
      if (pay !== 'acik') out.push(Object.assign({}, base, { l: 'Peşin tahsilat · ' + (PAY_L[pay] || pay), b: 0, a: amt, pay }));
    } else if (doc.kind === 'rcpt') {
      out.push(Object.assign({}, base, { l: 'Mal kabul', b: 0, a: amt, due }));
      if (pay !== 'acik') out.push(Object.assign({}, base, { l: 'Peşin ödeme · ' + (PAY_L[pay] || pay), b: amt, a: 0, pay }));
    } else if (doc.kind === 'sret') {
      out.push(Object.assign({}, base, { l: 'Müşteri iadesi', b: 0, a: amt, due }));
      if (pay !== 'acik') out.push(Object.assign({}, base, { l: 'İade ödemesi · ' + (PAY_L[pay] || pay), b: amt, a: 0, pay }));
    }
    if (doc.status === 'void') return out.concat(out.map(e => Object.assign({}, e, { ts: doc.voidTs, due: doc.voidTs, l: e.l + ' (iptal)', b: e.a, a: e.b })));
    return out;
  }
  /** Cari fişinin satırı. */
  function slipEntry(e) {
    if (!e || e.status === 'void') return null;
    const side = KINDS[e.kind] ? (KINDS[e.kind].side || e.side) : null;
    if (!side) return null;
    const m = e.method ? ' · ' + (METHODS[e.method] || e.method) : '';
    return { ts: e.ts, party: e.party, no: e.no, src: 'cari', ref: e.id, kind: e.kind, l: KINDS[e.kind].l + m + (e.note ? ' · ' + e.note : ''),
      b: side === 'B' ? e.amt : 0, a: side === 'A' ? e.amt : 0,
      // Tahsilat ve ödemenin kendi vadesi yoktur (çek/senette yazılan vade hariç); dekont ve açılış bakiyesi hemen muaccel.
      due: (e.kind === 'tah' || e.kind === 'ode') ? (e.due || null) : (e.due || e.ts), pay: e.method };
  }
  const termOf = (D, pid) => { const p = D.parties && D.parties[pid]; return p && +p.term > 0 ? +p.term : 0; };

  /** Tüm carilerin tüm satırları (kronolojik). pid verilirse yalnız o cari. */
  function entries(D, pid) {
    const out = [];
    for (const id in D.docs || {}) {
      const d = D.docs[id];
      if (pid && d.party !== pid) continue;
      for (const e of docEntries(D, d, termOf(D, d.party))) out.push(e);
    }
    for (const s of D.cari || []) {
      if (pid && s.party !== pid) continue;
      const e = slipEntry(s); if (e) out.push(e);
    }
    out.sort((x, y) => x.ts - y.ts);   // kararlı sıralama: aynı anda önce belge, sonra onun ödemesi
    return out;
  }

  /** Ekstre: tarih aralığındaki satırlar, yürüyen bakiye ve devreden bakiye. */
  function statement(D, pid, fromTs, toTs) {
    const all = entries(D, pid);
    let open = 0, bal = 0, tb = 0, ta = 0;
    const rows = [];
    for (const e of all) {
      if (fromTs != null && e.ts < fromTs) { open += e.b - e.a; continue; }
      if (toTs != null && e.ts > toTs) continue;
      if (!rows.length) bal = open;
      bal = r2(bal + e.b - e.a); tb += e.b; ta += e.a;
      rows.push(Object.assign({}, e, { bal }));
    }
    if (!rows.length) bal = open;
    return { open: r2(open), rows, borc: r2(tb), alacak: r2(ta), close: r2(bal) };
  }

  /** Açık kalemler (FIFO): bakiyenin hangi faturalardan kaldığı, vadesi ve yaşı. */
  function openItems(D, pid, now) {
    now = now || Date.now();
    // Peşin belgelerin fatura + ödeme çifti kendi içinde kapanır; FIFO havuzuna girmez (bakiyeyi değiştirmez).
    const docs = D.docs || {}, all = entries(D, pid).filter(e => !(e.src === 'doc' && docs[e.ref] && payOf(docs[e.ref]) !== 'acik'));
    let net = 0; for (const e of all) net += e.b - e.a;
    net = r2(net);
    const side = net > 0 ? 'b' : net < 0 ? 'a' : null;
    const res = { bal: net, side: side === 'b' ? 'B' : side === 'a' ? 'A' : null, items: [], overdue: 0, buckets: AGE.map(x => ({ l: x.l, v: 0 })), nextDue: null, oldest: null };
    if (!side) return res;
    const other = side === 'b' ? 'a' : 'b';
    // Bakiye tarafındaki kalemler, karşı taraftaki toplamla en eskiden başlayarak kapatılır.
    let pay = 0; for (const e of all) pay += e[other];
    const items = all.filter(e => e[side] > 0).sort((x, y) => (x.due || x.ts) - (y.due || y.ts) || x.ts - y.ts);
    for (const e of items) {
      const amt = e[side];
      const used = Math.min(amt, pay); pay = r2(pay - used);
      const rest = r2(amt - used);
      if (rest <= 0) continue;
      const hasDue = e.due != null, due = hasDue ? e.due : e.ts, age = Math.max(0, Math.floor((now - e.ts) / DAY)), late = hasDue ? Math.max(0, Math.floor((now - due) / DAY)) : 0;
      res.items.push({ no: e.no, l: e.l, ts: e.ts, due, amt, rest, age, late, ref: e.ref, src: e.src });
      if (hasDue && due < now && late > 0) res.overdue = r2(res.overdue + rest);
      if (hasDue && due >= now && (res.nextDue == null || due < res.nextDue)) res.nextDue = due;
      const bi = AGE.findIndex(x => age <= x.max);
      res.buckets[bi].v = r2(res.buckets[bi].v + rest);
      if (res.oldest == null || e.ts < res.oldest) res.oldest = e.ts;
    }
    return res;
  }

  /** Bütün carilerin bakiyeleri: {pid: {borc, alacak, bal, last, n}} */
  function balances(D) {
    const o = {};
    for (const pid in D.parties || {}) o[pid] = { borc: 0, alacak: 0, bal: 0, last: 0, n: 0 };
    for (const e of entries(D)) {
      const x = o[e.party] || (o[e.party] = { borc: 0, alacak: 0, bal: 0, last: 0, n: 0 });
      x.borc += e.b; x.alacak += e.a; x.n++; if (e.ts > x.last) x.last = e.ts;
    }
    for (const k in o) { const x = o[k]; x.borc = r2(x.borc); x.alacak = r2(x.alacak); x.bal = r2(x.borc - x.alacak); }
    return o;
  }

  /** Belgeleri ve fişleri bir kez cariye göre ayırır; dönen fonksiyon openItems'a yalnız o carinin kayıtlarını verir. */
  function byParty(D) {
    const g = {}, of = p => g[p] || (g[p] = { docs: {}, cari: [] });
    for (const id in D.docs || {}) { const d = D.docs[id]; if (d && d.party) of(d.party).docs[id] = d; }
    for (const s of D.cari || []) if (s) of(s.party).cari.push(s);
    return pid => Object.assign({}, D, g[pid] || { docs: {}, cari: [] });
  }

  /** Genel özet: toplam alacağımız (borçlu cariler), toplam borcumuz (alacaklı cariler), vadesi geçen. */
  function summary(D, now) {
    const bs = balances(D), sub = byParty(D);
    let recv = 0, pay = 0, nr = 0, np = 0, overdue = 0, overduePay = 0, nOver = 0;
    const buckets = AGE.map(x => ({ l: x.l, v: 0 }));
    for (const pid in bs) {
      const b = bs[pid].bal;
      if (b > 0) { recv += b; nr++; } else if (b < 0) { pay += -b; np++; }
      if (b !== 0) {
        const oi = openItems(sub(pid), pid, now);
        if (b > 0) { overdue += oi.overdue; if (oi.overdue > 0) nOver++; oi.buckets.forEach((x, i) => { buckets[i].v += x.v; }); }
        else overduePay += oi.overdue;
      }
    }
    return { recv: r2(recv), pay: r2(pay), net: r2(recv - pay), nRecv: nr, nPay: np, overdue: r2(overdue), overduePay: r2(overduePay), nOver, buckets: buckets.map(x => ({ l: x.l, v: r2(x.v) })) };
  }

  const ymOf = ts => { const d = new Date(ts); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  /** Son n ayın nakit akışı: cariden tahsil edilen (giren) ve cariye ödenen (çıkan) tutarlar. */
  function cashFlow(D, months, now) {
    now = now || Date.now();
    const d = new Date(now), keys = [];
    for (let i = months - 1; i >= 0; i--) keys.push(ymOf(new Date(d.getFullYear(), d.getMonth() - i, 1).getTime()));
    const o = {}; keys.forEach(k => { o[k] = { ym: k, in: 0, out: 0 }; });
    for (const e of entries(D)) {
      const isPay = e.src === 'cari' ? (e.kind === 'tah' || e.kind === 'ode') : !!e.pay;
      if (!isPay) continue;
      const k = ymOf(e.ts); if (!o[k]) continue;
      o[k].in += e.a; o[k].out += e.b;
    }
    return keys.map(k => ({ ym: k, in: r2(o[k].in), out: r2(o[k].out) }));
  }
  /** Tarih aralığında ödeme şekline göre giren/çıkan (kasa özeti). */
  function byMethod(D, fromTs, toTs) {
    const o = {};
    for (const e of entries(D)) {
      if (e.ts < fromTs || e.ts > toTs) continue;
      const isPay = e.src === 'cari' ? (e.kind === 'tah' || e.kind === 'ode') : !!e.pay;
      if (!isPay) continue;
      const m = e.pay || 'nakit', x = o[m] || (o[m] = { in: 0, out: 0 });
      x.in += e.a; x.out += e.b;
    }
    // Müşterisiz (perakende) peşin belgeler cari hesaba yazılmaz ama kasaya girer / kasadan çıkar.
    for (const id in D.docs || {}) {
      const d = D.docs[id];
      if (d.party || (d.status === 'void' && !d.voidLate) || !DOC_L[d.kind] || payOf(d) === 'acik') continue;
      const m = payOf(d), v = docGrossTRY(d), add = (ts, k) => { if (ts < fromTs || ts > toTs) return; const x = o[m] || (o[m] = { in: 0, out: 0 }); x[k] += v; }, s = d.kind === 'sale';
      add(d.ts, s ? 'in' : 'out'); if (d.status === 'void') add(d.voidTs, s ? 'out' : 'in');   // kapalı aydaki satışın iptali iptal gününe yazılır
    }
    for (const k in o) { o[k].in = r2(o[k].in); o[k].out = r2(o[k].out); }
    return o;
  }

  /** Yeni cari fişini doğrular ve oluşturur (D'ye eklemez). Hata varsa {err}. */
  function makeSlip(D, o) {
    const K = KINDS[o.kind];
    if (!K) return { err: 'Geçersiz işlem türü.' };
    if (!o.party || !(D.parties || {})[o.party]) return { err: 'Cari seçin.' };
    const cur = o.cur || 'TRY', fx = cur === 'TRY' ? 1 : +o.fx;
    const camt = +o.amt;
    if (!(camt > 0) || !isFinite(camt)) return { err: 'Tutar 0’dan büyük olmalı.' };
    if (cur !== 'TRY' && !(fx > 0)) return { err: cur + ' kuru yok.' };
    const side = K.side || o.side;
    if (side !== 'B' && side !== 'A') return { err: 'Açılış bakiyesinin yönünü seçin (borçlu / alacaklı).' };
    const ts = o.ts || Date.now();
    if (D.cfg && D.cfg.lockTs && ts <= D.cfg.lockTs) return { err: 'Bu tarih kapatılmış bir döneme ait.' };
    if (o.kind === 'acl' && (D.cari || []).some(s => s.party === o.party && s.kind === 'acl' && s.status !== 'void')) return { err: 'Bu carinin açılış bakiyesi zaten var. Önce eskisini iptal edin.' };
    if ((o.method === 'cek' || o.method === 'senet') && !o.due) return { err: (METHODS[o.method]) + ' için vade tarihi girin.' };
    const e = { id: o.id || (Date.now().toString(36) + Math.random().toString(36).slice(2, 7)), no: peekNo(D, o.kind), kind: o.kind, ts, party: o.party,
      amt: r2(camt * fx), cur, status: 'posted' };
    if (cur !== 'TRY') { e.fx = fx; e.camt = r2(camt); }
    if (!K.side) e.side = side;
    if (o.method) e.method = o.method;
    if (o.due) e.due = o.due;
    if (+o.dfx > 0 && o.dcur && o.dcur !== cur) { e.dfx = +o.dfx; e.dcur = o.dcur; }   // dövizli borca TL ödeme: o günün kuru
    if (o.docNo) e.docNo = String(o.docNo);
    if (o.note) e.note = String(o.note);
    return { slip: e };
  }
  function voidSlip(D, id, reason, now) {
    const s = (D.cari || []).find(x => x.id === id);
    if (!s) return { err: 'Kayıt bulunamadı.' };
    if (s.status === 'void') return { err: 'Zaten iptal edilmiş.' };
    if (!reason) return { err: 'İptal nedeni yazın.' };
    const ck = D.cek || {}, own = Object.prototype.hasOwnProperty.call(ck, id) ? ck[id] : null;   // sonucu yazılmış çek ya da onun yazdırdığı dekont tek başına iptal edilemez
    if ((own && own.st !== 'bekliyor') || Object.values(ck).some(r => r.refs && r.refs.includes(id))) return { err: 'Bu fiş bir çek ya da senedin sonucuna bağlı. Önce Cari → Çek ve senet’ten sonucu geri alın.' };
    if (D.cfg && D.cfg.lockTs && s.ts <= D.cfg.lockTs) return { err: 'Kapatılmış döneme ait kayıt iptal edilemez.' };
    s.status = 'void'; s.voidReason = reason; s.voidTs = now || Date.now();
    for (const k of D.cari) if (k.kind === 'kfark' && k.of === id && k.status !== 'void') { k.status = 'void'; k.voidReason = reason; k.voidTs = s.voidTs; }
    return { slip: s };
  }
  /** Dövizli borç bu ödemeyle kapandıysa defterde kalan TL farkı kur farkı fişiyle kapatır. Yalnız bütün borçlanması aynı dövizde olan carilerde. */
  function fxClose(D, pid, rate, now, ofId) {
    const cur = debtCur(D, pid); if (!cur || !(+rate(cur) > 0)) return null;
    const x = debtOverview(D, now, 1, { rate }).parties.find(p => p.pid === pid);
    if (!x || x.cur !== cur || x.remCur > 0.01) return null;
    const docs = D.docs || {}, slips = {}; for (const s of D.cari || []) slips[s.id] = s;
    if (debtEntries(D).out.some(e => e.party === pid && e.a > 0 && e.kind !== 'kfark' && (e.src === 'cari' ? slips[e.ref] : docs[e.ref] || {}).cur !== cur)) return null;
    const diff = r2(-(balances(D)[pid] || { bal: 0 }).bal + (x.overCur || 0) * rate(cur));
    if (Math.abs(diff) < 0.01) return null;
    const r = makeSlip(D, { kind: 'kfark', side: diff > 0 ? 'B' : 'A', party: pid, amt: Math.abs(diff), ts: now, note: cur + ' borcu kapanışı' });
    if (r.err) return r;
    r.slip.id += 'k'; r.slip.no = takeNo(D, 'kfark'); if (ofId) r.slip.of = ofId; D.cari.push(r.slip);
    return r;
  }

  /** Düzeltmeden önce kapanmış dövizli hesaplar: her cari için fxClose'un bir kopya üzerindeki sonucu (hiçbir şey yazılmaz).
   *  ok: kesin olanlar. why: elle bakılması gerekenler; bunlar için kayıt önerilmez. */
  function fxOldList(D, rate, now) {
    const out = [], bs = balances(D), slips = {}; for (const s of D.cari || []) slips[s.id] = s;
    const ov = {}, part = byParty(D); for (const x of debtOverview(D, now, 1, { rate }).parties) ov[x.pid] = x;
    for (const pid in D.parties || {}) {
      const x = ov[pid], bal = (bs[pid] || { bal: 0 }).bal; if (Math.abs(bal) < 0.01) continue;   // önce ucuz eleme
      const one = Object.assign(part(pid), { parties: { [pid]: D.parties[pid] } }), cur = debtCur(one, pid); if (!cur) continue;   // yalnız bu carinin kayıtları: hesap sayısı arttıkça yavaşlamasın
      const row = { pid, cur, bal, ok: false };
      if (!(+rate(cur) > 0)) { out.push(Object.assign(row, { why: 'kur' })); continue; }
      if (!x || x.cur !== cur) continue;
      // Kuru yazılmamış TL ödeme ya da belge bugünkü kurla çevrilir: borcun gerçekten kapandığı kesin değildir.
      const vague = entries(one, pid).some(e => {
        if (e.kind === 'kfark') return false;
        if (e.src === 'cari') { const s = slips[e.ref] || {}; return !((s.cur === cur && s.camt) || +s.dfx > 0); }
        const d = (D.docs || {})[e.ref] || {}; return payOf(d) === 'acik' && !(d.cur === cur && d.fx > 0);
      });
      if (x.remCur > 0.01) continue;                       // borç açık: kur farkı kapanınca yazılır
      if (vague) { out.push(Object.assign(row, { why: 'karisik' })); continue; }
      if (x.overCur > 0.01) { out.push(Object.assign(row, { why: 'fazla', over: x.overCur })); continue; }
      const cp = Object.assign(one, { cari: one.cari.slice(), seq: Object.assign({}, D.seq) }), r = fxClose(cp, pid, rate, now);
      if (!r || r.err) { if (r) out.push(Object.assign(row, { why: 'hata', err: r.err })); continue; }
      out.push(Object.assign(row, { ok: true, side: r.slip.side, amt: r.slip.amt, after: balances(cp)[pid].bal, last: x.last || 0 }));
    }
    return out.sort((a, b) => b.ok - a.ok || Math.abs(b.bal) - Math.abs(a.bal));
  }

  /** İptal edilen fişi geri alır (yeniden geçerli yapar). Açılış bakiyesinde başka geçerli açılış varsa olmaz. */
  function unvoidSlip(D, id, now) {
    const s = (D.cari || []).find(x => x.id === id);
    if (!s) return { err: 'Kayıt bulunamadı.' };
    if (s.status !== 'void') return { err: 'Kayıt zaten geçerli.' };
    if (D.cfg && D.cfg.lockTs && s.ts <= D.cfg.lockTs) return { err: 'Kapatılmış döneme ait kayıt geri alınamaz.' };
    if (s.kind === 'acl' && (D.cari || []).some(x => x !== s && x.party === s.party && x.kind === 'acl' && x.status !== 'void'))
      return { err: 'Bu carinin geçerli bir açılış bakiyesi var. Önce onu iptal edin.' };
    s.status = 'posted'; s.restoredTs = now || Date.now(); s.lastVoidReason = s.voidReason; delete s.voidReason; delete s.voidTs;
    for (const k of D.cari) if (k.kind === 'kfark' && k.of === id && k.status === 'void') { k.status = 'posted'; delete k.voidReason; delete k.voidTs; }
    return { slip: s };
  }

  /** Risk limiti kontrolü: satıştan sonra bakiye limiti aşıyor mu? */
  function limitCheck(D, pid, extra) {
    const p = D.parties && D.parties[pid];
    if (!p || !(+p.limit > 0)) return null;
    const b = (balances(D)[pid] || { bal: 0 }).bal + (extra || 0);
    return { limit: +p.limit, after: r2(b), over: b > +p.limit, use: +p.limit ? Math.max(0, b) / +p.limit : 0 };
  }

  /* ---------- Borç takibi (işletmenin borçlu olduğu cariler: tedarikçiler, borç veren kişiler) ----------
   * Peşin belgelerin fatura+ödeme çifti borç sayılmaz (hiç borçlanılmadı). Borçlanma = alacak satırları
   * (açık hesap mal kabul, açılış bakiyesi "biz borçluyuz", alacak dekontu); azalma = borç satırları
   * (ödeme, borç dekontu). Kalan borç = max(0, borçlanma − azalma). */
  const MDAY = 30.4375 * DAY;
  function debtEntries(D) {
    const bs = balances(D), ids = {};
    // Tedarikçiler her zaman; müşteri kartındaki biri ancak açıkça borç girildiyse (açılış "biz borçluyuz" / alacak dekontu)
    // — böylece peşinat veren müşteri borç listesine girmez.
    const expl = {}, paidTo = {};
    for (const sl of D.cari || []) if (sl.status !== 'void' && sl.kind === 'ode') paidTo[sl.party] = 1;
    for (const sl of D.cari || []) if (sl.status !== 'void' && ((sl.kind === 'acl' && sl.side === 'A') || sl.kind === 'adek')) expl[sl.party] = 1;
    for (const pid in D.parties || {}) if (D.parties[pid].kind === 'sup' || (expl[pid] && (paidTo[pid] || (bs[pid] && bs[pid].bal < 0)))) ids[pid] = 1;
    for (const pid in bs) if (bs[pid].bal < 0 && expl[pid]) ids[pid] = 1;
    for (const p of D.plan || []) if (p.party) ids[p.party] = 1;   // ödeme planı girilen cari borç verendir
    const docs = D.docs || {};
    const out = entries(D).filter(e => ids[e.party] && !(e.src === 'doc' && docs[e.ref] && payOf(docs[e.ref]) !== 'acik'));
    return { ids, out };
  }
  const monthEnd = (y, m) => new Date(y, m + 1, 1).getTime() - 1;
  /** Borç kapanış özeti: toplam/ödenen/kalan, cari bazında ilerleme, aylık ödemeler, kalan borç eğrisi, tahmini bitiş. */
  /** Carinin borç para birimi: dövizli girilen borç kayıtlarından (açılış bakiyesi, alacak dekontu, açık hesap mal kabul)
   *  en büyük tutarlı döviz; hepsi TL ise null. */
  function debtCur(D, pid) {
    const w = {};
    for (const s of D.cari || []) {
      if (s.party !== pid || s.status === 'void' || !s.cur || s.cur === 'TRY') continue;
      if ((s.kind === 'acl' && s.side === 'A') || s.kind === 'adek') w[s.cur] = (w[s.cur] || 0) + s.amt;
    }
    for (const id in D.docs || {}) {
      const d = D.docs[id];
      if (d.party !== pid || d.kind !== 'rcpt' || d.status === 'void' || payOf(d) !== 'acik' || !d.cur || d.cur === 'TRY') continue;
      w[d.cur] = (w[d.cur] || 0) + docGrossTRY(d);
    }
    let best = null; for (const c in w) if (best == null || w[c] > w[best]) best = c;
    return best;
  }
  /** opts.rate(cur) → bugünkü kur. Verilirse dövizli borçlar döviz cinsinden izlenir: kalan borç bugünkü kurla TL'ye çevrilir,
   *  kayıtlı (kayıt anındaki kurla) TL bakiyesinden farkı kur farkıdır. TL ödemeler, fişe yazılan kurla (dfx) dövize çevrilir. */
  function debtOverview(D, now, months, opts) {
    now = now || Date.now(); months = months || 12; opts = opts || {};
    const { ids, out } = debtEntries(D);
    const per = {};
    for (const pid in ids) per[pid] = { pid, incurred: 0, reduced: 0, paid: 0, last: 0, first: null };
    for (const e of out) {
      const x = per[e.party];
      x.incurred += e.a; x.reduced += e.b;
      if (e.src === 'cari' && e.kind === 'ode') { x.paid += e.b; if (e.ts > x.last) x.last = e.ts; }
      if (e.a > 0 && (x.first == null || e.ts < x.first)) x.first = e.ts;
    }
    // Cari hesapta "bizim borcumuz" olarak kayıt yoksa ama ödeme planı varsa borç plandan alınır
    // (kullanıcı borcu yalnızca taksit olarak girmiş ya da açılış bakiyesini ters yönde girmiş olabilir).
    const planTot = {};
    for (const p of D.plan || []) if (per[p.party]) planTot[p.party] = (planTot[p.party] || 0) + (+p.amt || 0);
    const parties = [], slipMap = {};
    for (const sl of D.cari || []) slipMap[sl.id] = sl;
    let incurred = 0, remaining = 0, paid = 0, fxDiff = 0, wpct = 0;
    for (const pid in per) {
      const x = per[pid];
      if (!(x.incurred > 0.004) && planTot[pid] > 0) { x.fromPlan = true; x.incurred = planTot[pid]; x.reduced = x.paid; }
      if (!(x.incurred > 0) && !(x.paid > 0)) continue;
      x.incurred = r2(x.incurred); x.reduced = r2(x.reduced); x.paid = r2(x.paid);
      x.remaining = r2(Math.max(0, x.incurred - x.reduced));
      x.pct = x.incurred > 0 ? Math.min(1, Math.max(0, (x.incurred - x.remaining) / x.incurred)) : 1;
      const cur = !x.fromPlan && opts.rate ? debtCur(D, pid) : null, rn = cur ? +opts.rate(cur) : 0;
      if (cur && rn > 0) {
        let inc = 0, red = 0, pd = 0;
        for (const e of out) {
          if (e.party !== pid || e.kind === 'kfark') continue;   // kur farkı yalnız TL defteri düzeltir
          for (const side of ['a', 'b']) {
            const v = e[side]; if (!v) continue;
            let c;
            if (e.src === 'cari') { const sl = slipMap[e.ref] || {}; c = sl.cur === cur && sl.camt ? sl.camt : sl.dfx > 0 ? v / sl.dfx : v / rn; }
            else { const dc = (D.docs || {})[e.ref] || {}; c = dc.cur === cur && dc.fx > 0 ? v / dc.fx : v / rn; }
            if (side === 'a') inc += c; else { red += c; if (e.src === 'cari' && e.kind === 'ode') pd += c; }
          }
        }
        x.cur = cur; x.rate = rn; x.incCur = r2(inc); x.paidCur = r2(pd); x.remCur = r2(Math.max(0, inc - red)); x.overCur = r2(Math.max(0, red - inc));
        x.remainingBook = x.remaining; x.remaining = r2(x.remCur * rn); x.fxDiff = r2(x.remaining - x.remainingBook);
        x.pct = inc > 0 ? Math.min(1, Math.max(0, 1 - x.remCur / inc)) : 1;
        fxDiff += x.fxDiff;
      }
      incurred += x.incurred; remaining += x.remaining; paid += x.paid; wpct += x.incurred * x.pct;
      parties.push(x);
    }
    parties.sort((a, b) => b.remaining - a.remaining || b.incurred - a.incurred);
    // Aylık ödemeler ve ay sonlarındaki kalan borç
    const d = new Date(now), keys = [];
    for (let i = months - 1; i >= 0; i--) { const t = new Date(d.getFullYear(), d.getMonth() - i, 1); keys.push({ ym: ymOf(t.getTime()), end: Math.min(now, monthEnd(t.getFullYear(), t.getMonth())) }); }
    const pay = {}; keys.forEach(k => { pay[k.ym] = 0; });
    for (const e of out) if (e.src === 'cari' && e.kind === 'ode') { const k = ymOf(e.ts); if (k in pay) pay[k] += e.b; }
    const series = keys.map(k => {
      const net = {};
      for (const e of out) { if (e.ts > k.end) break; if (!(per[e.party] && per[e.party].fromPlan)) net[e.party] = (net[e.party] || 0) + e.a - e.b; }
      for (const x of parties) if (x.fromPlan) {
        let pd = 0; for (const e of out) { if (e.ts > k.end) break; if (e.party === x.pid && e.src === 'cari' && e.kind === 'ode') pd += e.b; }
        // Borcun başlangıcı bilinmiyor: ilk ödemenin ayından (ödeme yoksa bu aydan) itibaren gösterilir.
        const firstPay = out.find(e => e.party === x.pid && e.src === 'cari' && e.kind === 'ode'), st = new Date(firstPay ? Math.min(firstPay.ts, now) : now);
        if (k.end >= new Date(st.getFullYear(), st.getMonth(), 1).getTime()) net[x.pid] = x.incurred - pd;
      }
      let rem = 0; for (const p in net) rem += Math.max(0, net[p]);
      return { ym: k.ym, paid: r2(pay[k.ym]), remaining: r2(rem) };
    });
    // Ödeme hızı: son 90 gün; yoksa son 12 ay ortalaması
    let p90 = 0, p365 = 0;
    for (const e of out) if (e.src === 'cari' && e.kind === 'ode' && e.ts <= now) { if (e.ts > now - 90 * DAY) p90 += e.b; if (e.ts > now - 365 * DAY) p365 += e.b; }
    const pace = r2(p90 > 0 ? p90 / 3 : p365 / 12);
    remaining = r2(remaining);
    if (series.length) series[series.length - 1].remaining = remaining;   // son nokta panelle aynı: dövizli borç bugünkü kurla
    const monthsLeft = remaining > 0 && pace > 0 ? remaining / pace : remaining > 0 ? null : 0;
    const payoff = monthsLeft == null ? null : now + monthsLeft * MDAY;
    const thisMonth = r2(pay[ymOf(now)] || 0);
    // Ters yönde girilmiş olabilecek kayıtlar: borç verdiğimiz cariye "cari bize borçlu" açılış bakiyesi ya da borç dekontu
    const suspect = [];
    for (const sl of D.cari || []) {
      if (sl.status === 'void' || !ids[sl.party]) continue;
      const pt = (D.parties || {})[sl.party] || {};
      if (pt.kind !== 'sup' && !(planTot[sl.party] > 0)) continue;
      if ((sl.kind === 'acl' && sl.side === 'B') || sl.kind === 'bdek') suspect.push({ id: sl.id, no: sl.no, party: sl.party, kind: sl.kind, amt: sl.amt, ts: sl.ts });
    }
    return { incurred: r2(incurred), paid: r2(paid), remaining, pct: incurred > 0 ? Math.min(1, Math.max(0, wpct / incurred)) : (paid > 0 ? 1 : 0), fxDiff: r2(fxDiff),
      parties, series, pace, monthsLeft, payoff, thisMonth, suspect, fromPlan: parties.some(x => x.fromPlan) };
  }

  /** Ters yönde girilmiş fişi düzeltir: eskisini iptal eder, aynı tutar/tarihle karşı yönde yenisini oluşturur
   *  (açılış bakiyesi B→A, borç dekontu → alacak dekontu). Yeni fiş D.cari'ye eklenmiş olarak döner. */
  function flipSlip(D, id, now) {
    const s = (D.cari || []).find(x => x.id === id);
    if (!s || s.status === 'void') return { err: 'Kayıt bulunamadı.' };
    if (!((s.kind === 'acl' && s.side === 'B') || s.kind === 'bdek')) return { err: 'Bu kayıt çevrilemez.' };
    const v = voidSlip(D, id, 'Yön düzeltildi (bizim borcumuz)', now);
    if (v.err) return v;
    const kind = s.kind === 'acl' ? 'acl' : 'adek';
    const r = makeSlip(D, { kind, side: 'A', party: s.party, amt: s.cur && s.cur !== 'TRY' ? s.camt : s.amt, cur: s.cur, fx: s.fx, ts: s.ts, due: s.due, docNo: s.docNo, note: s.note });
    if (r.err) { s.status = 'posted'; delete s.voidReason; delete s.voidTs; return r; }
    r.slip.no = takeNo(D, kind); D.cari.push(r.slip);
    return { slip: r.slip, old: s };
  }

  /* Ödeme planı (D.plan): [{id, party, due, amt, note, slip}] — slip: bu taksidi kapatan ödeme fişinin id'si. */
  const uidP = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  function makePlan(D, o) {
    if (!o.party || !(D.parties || {})[o.party]) return { err: 'Borçlu olduğunuz cariyi seçin.' };
    const amt = +o.amt;
    if (!(amt > 0) || !isFinite(amt)) return { err: 'Tutar 0’dan büyük olmalı.' };
    if (!(o.due > 0)) return { err: 'Ödeme tarihini girin.' };
    const it = { id: o.id || uidP(), party: o.party, due: o.due, amt: r2(amt) };
    if (o.note) it.note = String(o.note);
    return { item: it };
  }
  /** Taksit planı: toplam tutar count taksite bölünür (kuruş farkı son taksitte), ilk tarihten every ay arayla. */
  function makeSchedule(D, o) {
    const n = Math.floor(+o.count), total = +o.total, every = Math.max(1, Math.floor(+o.every || 1));
    if (!(n >= 1 && n <= 120)) return { err: 'Taksit sayısı 1 ile 120 arasında olmalı.' };
    if (!(total > 0) || !isFinite(total)) return { err: 'Toplam tutar 0’dan büyük olmalı.' };
    if (!(o.first > 0)) return { err: 'İlk ödeme tarihini girin.' };
    const each = Math.floor(total / n * 100) / 100, f = new Date(o.first), items = [];
    for (let i = 0; i < n; i++) {
      // Ayın günü korunur; kısa aylarda ayın son gününe çekilir (31 Ocak → 28/29 Şubat).
      const y = f.getFullYear(), m = f.getMonth() + i * every, last = new Date(y, m + 1, 0).getDate();
      const due = new Date(y, m, Math.min(f.getDate(), last), f.getHours(), f.getMinutes()).getTime();
      const amt = i === n - 1 ? r2(total - each * (n - 1)) : each;
      const r = makePlan(D, { party: o.party, amt, due, note: (o.note ? o.note + ' · ' : '') + (i + 1) + '/' + n + '. taksit' });
      if (r.err) return r;
      items.push(r.item);
    }
    return { items };
  }
  /** Plan kalemleri durumlarıyla, vadeye göre: odendi | gecikti | yakin (7 gün) | bekliyor. */
  function planList(D, now) {
    now = now || Date.now();
    const t0 = new Date(now); t0.setHours(0, 0, 0, 0);
    const today = t0.getTime(), slips = {};
    for (const s of D.cari || []) slips[s.id] = s;
    return (D.plan || []).map(p => {
      const s = p.slip && slips[p.slip], paid = !!(s && s.status !== 'void');
      const dd = new Date(p.due); dd.setHours(0, 0, 0, 0);
      const days = Math.round((dd.getTime() - today) / DAY), late = -days;
      const st = paid ? 'odendi' : p.due < today ? 'gecikti' : p.due < today + 8 * DAY ? 'yakin' : 'bekliyor';
      return Object.assign({}, p, { st, late: st === 'gecikti' ? late : 0, days, paidTs: paid ? s.ts : null });
    }).sort((a, b) => a.due - b.due);
  }
  /** Planın özeti: bekleyen toplam, geciken, bu ay vadesi gelen, planın bittiği tarih. */
  function planSummary(D, now) {
    now = now || Date.now();
    const L = planList(D, now), d = new Date(now), mEnd = monthEnd(d.getFullYear(), d.getMonth());
    let open = 0, late = 0, nLate = 0, month = 0, end = null, next = null;
    for (const p of L) {
      if (p.st === 'odendi') continue;
      open += p.amt; if (p.st === 'gecikti') { late += p.amt; nLate++; }
      if (p.due <= mEnd) month += p.amt;
      if (end == null || p.due > end) end = p.due;
      if (p.st !== 'gecikti' && next == null) next = p;
    }
    return { list: L, open: r2(open), late: r2(late), nLate, month: r2(month), end, next };
  }

  return { METHODS, PAY_SALE, PAY_RCPT, PAY_SRET, PAY_L, KINDS, AGE, DOC_L,
    peekNo, takeNo, docGrossTRY, docEntries, slipEntry, entries, statement, openItems, byParty, balances, summary,
    cashFlow, byMethod, makeSlip, fxClose, fxOldList, voidSlip, unvoidSlip, limitCheck, payOf, debtCur,
    debtOverview, flipSlip, makePlan, makeSchedule, planList, planSummary };
});

