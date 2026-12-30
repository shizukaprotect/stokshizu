/* StokShizu — hatırlatma planlayıcısı (saf mantık, DOM yok). Tarayıcıda window.SSHatirlat, Node testlerinde require.
 *
 * collect() verinin o anki hâlinden bekleyen işleri çıkarır; hiçbir şey saklanmaz. Para alınınca, taksit ödenince ya da
 * yedek alınınca iş kendiliğinden listeden düşer. Bir iş:
 *   { id, src, parts:[{from, day, amt, camt?}], ... }   from: işin listeye girdiği gün, day: asıl vade ("YYYY-AA-GG")
 * Günler hep yerel takvim günüdür; gün farkı saat değil takvim üzerinden hesaplanır.
 *
 * Ayarlar: D.cfg.hat (kaynaklar, yedek aralığı, mesaj metinleri; yedekle taşınır).
 * Bu cihaza ait olanlar (bildirim açık mı, saat, ad gösterme, ertelemeler) localStorage'dadır: hatirlat-ui.js. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js'), require('./cari.js'), require('./kasa.js'), require('./servis.js'), require('./cek.js'), require('./skt.js'));
  else root.SSHatirlat = factory(root.SSCore, root.SSCari, root.SSKasa, root.SSServis, root.SSCek, root.SSSkt);
})(typeof self !== 'undefined' ? self : this, function (C, K, G, V, CK, SK) {
  'use strict';
  const r2 = C.r2, dayKey = C.dayKey, EPS = 0.004;
  const SRC = {
    alacak: { l: 'Müşteri ödemeleri', d: 'Vadesi gelen ve geciken alacaklar', perm: 'cari.tahsilat' },
    borc: { l: 'Bizim ödemelerimiz', d: 'Taksitler ve vadeli tedarikçi borçları', perm: 'cari' },
    cek: { l: 'Çek ve senet', d: 'Vadesi iki gün içinde gelen ve sonucu yazılmayanlar', perm: 'cari' },
    skt: { l: 'Son kullanma tarihi', d: 'Tarihi yaklaşan ya da geçen ürünler', perm: 'urun' },
    stok: { l: 'Azalan stok', d: 'Uyarı sınırına inen ürünler', perm: 'urun' },
    siparis: { l: 'Beklenen siparişler', d: 'Teslim günü gelen tedarikçi siparişleri', perm: 'islem.depo' },
    servis: { l: 'Servis sözleri', d: 'Söz verilen günü gelen tamirler', perm: 'islem.satis' },
    gider: { l: 'Aylık giderler', d: 'Kira, maaş gibi günü gelen giderler', perm: 'gider' },
    kasa: { l: 'Sayılmayan kasa', d: 'Hareket olup gün sonu yapılmayan günler', perm: 'kasa' },
    yedek: { l: 'Yedek', d: 'Uzun süredir yedek alınmadıysa', perm: 'ayarlar' }
  };
  const FREE_DAYS = 7;   // vadesi hiç konuşulmamış veresiye bu kadar gün sonra listeye girer
  const SOON = 7, DAYS = 14;
  const TONES = {
    nazik: { l: 'Nazik', t: 'Merhaba {ad}, nasılsınız? {vade} {tutar} ödemenizi hatırlatmak istedik. Ödediyseniz bu mesajı dikkate almayın. Teşekkür ederiz. {magaza}' },
    kisa: { l: 'Kısa', t: 'Merhaba {ad}, {vade} {tutar} ödemeniz açık görünüyor. Ne zaman uygun olursunuz? {magaza}' },
    resmi: { l: 'Resmî', t: 'Sayın {ad}, kayıtlarımıza göre {vade} {tutar} tutarındaki ödemeniz beklenmektedir. Ödeme gününü bildirmenizi rica ederiz. {magaza}' }
  };

  /* ---------- takvim ---------- */
  const isDay = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return !!m && dayKey(new Date(+m[1], m[2] - 1, +m[3]).getTime()) === s; };
  const dateOf = (k, h) => { const p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2], h || 0); };
  const addDays = (k, n) => { const d = dateOf(k, 12); d.setDate(d.getDate() + n); return dayKey(d.getTime()); };
  const diffDays = (a, b) => { const x = a.split('-').map(Number), y = b.split('-').map(Number); return Math.round((Date.UTC(y[0], y[1] - 1, y[2]) - Date.UTC(x[0], x[1] - 1, x[2])) / 864e5); };
  const isMonday = k => dateOf(k, 12).getDay() === 1;

  /* ---------- ayarlar ---------- */
  function defaults() { const o = { gun: 7, ton: 'nazik', tpl: {} }; for (const s in SRC) o[s] = true; return o; }
  /** Yedekten gelen ayar da olsa her alan geçerli türde döner. */
  function settings(D) {
    const h = (D.cfg && D.cfg.hat) || {}, o = defaults(), g = Math.round(+h.gun);
    for (const s in SRC) if (h[s] === false) o[s] = false;
    if (g >= 1 && g <= 90) o.gun = g;
    if (Object.prototype.hasOwnProperty.call(TONES, h.ton)) o.ton = h.ton;
    for (const t in TONES) { const v = h.tpl && h.tpl[t]; if (typeof v === 'string' && v.trim()) o.tpl[t] = v.slice(0, 600); }
    return o;
  }
  const tplOf = (s, t) => s.tpl[t] || TONES[t].t;

  /* ---------- cari kalemleri ---------- */
  /** Bütün açık hesabı tek bir dövizdeyse kalemler o dövizle hesaplanır (kur değişse de borç dövizdir);
   *  karışıksa defterdeki TL geçerlidir. */
  function openOf(D, sub, pid, now) {
    const docs = Object.values(sub.docs).filter(d => d.kind !== 'po' && (d.status !== 'void' || d.voidLate) && K.payOf(d) === 'acik'), slips = sub.cari.filter(s => s.status !== 'void' && s.kind !== 'kfark');
    const curs = new Set(docs.concat(slips).map(x => x.cur || 'TRY')), cur = curs.size === 1 ? [...curs][0] : 'TRY';
    if (cur === 'TRY' || slips.some(s => !(s.camt > 0))) return { cur: 'TRY', fx: 1, oi: K.openItems(sub, pid, now) };
    const dd = {}; docs.forEach(d => { dd[d.id] = Object.assign({}, d, { cur: 'TRY', fx: 1 }); });
    const last = docs.concat(slips).reduce((a, b) => (b.ts > a.ts ? b : a));
    return { cur, fx: C.rate(D, cur) || +last.fx || 0, oi: K.openItems(Object.assign({}, sub, { docs: dd, cari: slips.map(s => Object.assign({}, s, { cur: 'TRY', amt: s.camt })) }), pid, now) };
  }
  function partyParts(D, sub, pid, side, now) {
    const p = D.parties[pid], x = openOf(D, sub, pid, now), slips = {}, parts = [];
    if (x.oi.side !== side) return null;
    for (const s of sub.cari) slips[s.id] = s;
    const ours = side === 'B' ? 'cus' : 'sup';
    for (const i of x.oi.items) {
      const s = i.src === 'cari' ? slips[i.ref] : null, d = i.src === 'doc' ? sub.docs[i.ref] : null;
      if (d && d.kind === 'sret') continue;
      const explicit = s ? !!s.due : p.kind === ours && +p.term > 0;
      if (!explicit && (p.kind !== ours || side === 'A' || (s && (s.kind === 'tah' || s.kind === 'ode')))) continue;
      const day = dayKey(i.due);
      const q = { day, from: explicit ? day : addDays(day, FREE_DAYS), amt: x.cur === 'TRY' ? i.rest : r2(i.rest * x.fx) };
      if (x.cur !== 'TRY') q.camt = i.rest;
      if (!explicit) q.free = true;
      parts.push(q);
    }
    return parts.length ? { cur: x.cur, parts } : null;
  }

  /* ---------- iş listesi ---------- */
  /** o: {now, can(yetki), remote}. Yetkisi olmayan kullanıcıya o kaynak hiç hesaplanmaz. */
  function collect(D, IDX, o) {
    o = o || {}; const now = o.now || Date.now(), today = dayKey(now), S = settings(D), out = [];
    const on = s => S[s] && (!o.can || o.can(SRC[s].perm));
    const one = (id, src, day, x, from) => out.push(Object.assign({ id: src + ':' + id, src, parts: [{ day, from: from || day, amt: (x && x.amt) || 0 }] }, x));
    if (on('alacak') || on('borc')) {
      const sub = K.byParty(D), unpaid = K.planList(D, now).filter(p => p.st !== 'odendi'), planned = {};
      unpaid.forEach(p => { planned[p.party] = 1; });
      if (on('borc') && unpaid.length) {
        const left = {}; K.debtOverview(D, now, 1, { rate: c => C.rate(D, c) }).parties.forEach(x => { left[x.pid] = x.remaining; });
        // Taksit bağlanmadan ödenmiş olabilir: cariye borç kalmadıysa bildirim gitmez, listede "kontrol edin" yazar.
        unpaid.forEach(p => one(p.id, 'borc', dayKey(p.due), { pid: p.party, amt: p.amt, cur: 'TRY', plan: p.id, note: p.note || '', done: !(left[p.party] > EPS) }));
      }
      for (const pid in D.parties) {
        const s = sub(pid); if (!s.cari.length && !Object.keys(s.docs).length) continue;
        if (on('alacak')) { const r = partyParts(D, s, pid, 'B', now); if (r) out.push({ id: 'alacak:' + pid, src: 'alacak', pid, cur: r.cur, parts: r.parts }); }
        if (on('borc') && !planned[pid]) { const r = partyParts(D, s, pid, 'A', now); if (r) out.push({ id: 'borc:' + pid, src: 'borc', pid, cur: r.cur, parts: r.parts }); }
      }
    }
    if (on('stok')) {
      let low = 0, zero = 0;
      for (const it of IDX.list) { if (it.active === false || !(it.min > 0)) continue; const q = IDX.tot[it.sku] || 0; if (q <= 0) zero++; else if (q <= it.min) low++; }
      if (low + zero) one('uyari', 'stok', today, { n: low + zero, zero, standing: true }, '0000-00-00');
    }
    // Bu özellikten önce girilmiş, günü çoktan geçmiş çekler sonucu hiç yazılmadıysa hatırlatılmaz; listede durur.
    if (on('cek') && CK) for (const x of CK.list(D)) if (x.st === 'bekliyor' && (x.seen || diffDays(x.day, today) <= 45)) one(x.s.id, 'cek', x.day, { ref: x.s.id, pid: x.s.party, amt: x.s.amt, cur: 'TRY', al: x.al, senet: x.s.method === 'senet' }, addDays(x.day, -2));
    if (on('skt') && SK) { const g = SK.gunOf(D), L = SK.lots(D, IDX); if (L.length) out.push({ id: 'skt:liste', src: 'skt', standing: true, parts: L.map(x => ({ day: x.day, from: addDays(x.day, -g), amt: 0 })) }); }
    if (on('siparis')) for (const id in D.docs) {
      const d = D.docs[id]; if (d.kind !== 'po' || !isDay(d.exp)) continue;
      const p = C.poProgress(D, IDX, d); if (p.open > 0 && p.status !== 'cancelled') one(id, 'siparis', d.exp, { ref: id, no: d.no, pid: d.party, n: p.open });
    }
    if (on('servis') && V) for (const r of D.servis || []) if (['kabul', 'onay', 'tamir'].includes(r.st) && r.due > 0)
      one(r.id, 'servis', dayKey(r.due), { ref: r.id, no: r.no, pid: r.party, name: [r.w && r.w.brand, r.w && r.w.model].filter(Boolean).join(' ') });
    if (on('gider') && G) for (const x of G.due(D, now, DAYS)) one(x.t.id + '|' + x.ym, 'gider', x.day, { ref: x.t.id + '|' + x.ym, name: x.t.note || G.catL(D, x.t.cat), amt: x.amt, cur: 'TRY' });
    if (on('kasa') && G) {
      const a = G.anchor(D);
      // Önceki günlerden sayılmayan varsa o, yoksa bugünün hareketleri için yarın.
      let old = '', cur = false;
      if (a) for (const e of G.between(G.allEvents(D), a.ts, now)) if (e.m === 'nakit') { const k = dayKey(e.ts); if (k === today) cur = true; else if (k > old) old = k; }
      const d = old && !G.checkClose(D, old, now) ? old : cur && !G.checkClose(D, today, now) ? today : '';
      if (d) one(d, 'kasa', d, { ref: d }, addDays(d, 1));
    }
    if (on('yedek') && !o.remote && (D.moves.length >= 20 || IDX.list.length >= 10 || D.cari.length >= 10)) {
      const lb = +D.cfg.lastBackup > 0 ? dayKey(D.cfg.lastBackup) : null, dd = lb ? addDays(lb, S.gun) : today;
      one('al', 'yedek', dd, { last: lb });
    }
    return out;
  }

  /** İşin verilen gündeki hâli; o gün listede yoksa null. */
  function at(it, day) {
    const ps = it.parts.filter(p => p.from <= day); if (!ps.length) return null;
    const f = ps.reduce((a, b) => (b.day < a.day ? b : a)), x = { day: f.day, free: !!f.free, n: ps.length, late: Math.max(0, diffDays(f.day, day)), amt: r2(ps.reduce((s, p) => s + p.amt, 0)) };
    if (it.cur && it.cur !== 'TRY') x.camt = r2(ps.reduce((s, p) => s + p.camt, 0));
    return x;
  }
  const snoozed = (sn, id, day) => !!(sn && sn[id] > day);
  /** Bugünün listesi: gecikenler önce. snooze: {id: "tekrar görüneceği gün"}. soon: yaklaşan taksitler (7 gün). */
  function today(items, now, snooze) {
    const k = dayKey(now), list = [], later = [], soon = [];
    for (const it of items) {
      const x = at(it, k);
      if (!x) { if (it.src === 'borc') { const p = it.parts.reduce((a, b) => (b.from < a.from ? b : a)), n = diffDays(k, p.from); if (n <= SOON) soon.push(Object.assign({ it, in: n }, at(it, p.from), { late: 0 })); } continue; }
      (snoozed(snooze, it.id, k) ? later : list).push(Object.assign({ it }, x));
    }
    const W = { alacak: 1, borc: 0, cek: 0.5, skt: 1.5, servis: 2, siparis: 3, gider: 4, kasa: 5, yedek: 6, stok: 7 };
    const w = x => (x.late > 0 && !x.it.standing && x.it.src !== 'yedek' && x.it.src !== 'kasa' ? 0 : 10) + W[x.it.src];
    list.sort((a, b) => w(a) - w(b) || b.late - a.late || b.amt - a.amt);
    soon.sort((a, b) => a.in - b.in);
    return { list, later, soon };
  }

  /* ---------- telefon bildirimleri ---------- */
  const SHORT = { cek: n => n + ' çek / senet', skt: () => 'son kullanma tarihi', alacak: n => n + ' müşteri ödemesi', borc: n => n + ' ödememiz', stok: n => 'azalan stok', siparis: n => n + ' sipariş teslimi', servis: n => n + ' servis sözü', gider: n => n + ' aylık gider', kasa: () => 'sayılmayan kasa', yedek: () => 'yedek zamanı' };
  /** Önümüzdeki 14 gün için günde en fazla bir bildirim. Bir iş yalnız vade gününde, ertelemesi bittiği gün ve
   *  sürüyorsa pazartesileri bildirilir; öyle bir iş olmayan gün bildirim yoktur.
   *  o: {now, hour, snooze, detail, name(pid), money(tutar, döviz), tab} — detail kapalıyken ad ve tutar yazılmaz. */
  function schedule(items, o) {
    const now = o.now, k0 = dayKey(now), i0 = dateOf(k0, o.hour).getTime() > now ? 0 : 1, out = [];   // bugünün saati geçtiyse yarından
    for (let i = i0; i < i0 + DAYS; i++) {
      const k = addDays(k0, i), ts = dateOf(k, o.hour).getTime();
      const by = {}, det = []; let n = 0;
      for (const it of items) {
        if (it.done || snoozed(o.snooze, it.id, k)) continue;
        const x = at(it, k); if (!x || !((o.snooze && o.snooze[it.id] === k) || isMonday(k) || it.parts.some(p => p.from === k))) continue;
        n++; by[it.src] = (by[it.src] || 0) + 1;
        if (o.detail && (it.pid || it.name)) det.push([it.pid ? o.name(it.pid) : it.name, x.amt ? o.money(x.camt || x.amt, it.cur) : it.no].filter(Boolean).join(' '));
      }
      if (!n) continue;
      const body = Object.keys(SRC).filter(s => by[s]).map(s => SHORT[s](by[s])).join(' · ');
      out.push({ id: 'gun-' + k, ts, title: 'Bugün ' + n + ' iş var', body: det.length ? body + '\n' + det.slice(0, 4).join('\n') + (det.length > 4 ? '\n+' + (det.length - 4) + ' kayıt daha' : '') : body, tab: o.tab || 'home' });
    }
    return out;
  }

  /* ---------- mesaj ---------- */
  /** wa.me için ülke kodlu numara; tanınmayan numarada ''. Alan kodu yazılmamış yabancı numara tahmin edilmez. */
  function waPhone(p) {
    const s = String(p || '').trim(); let d = s.replace(/\D/g, '');
    if (s[0] === '+') return d.length >= 8 && d.length <= 15 ? d.replace(/^900(?=\d{10}$)/, '90') : '';
    if (d.slice(0, 2) === '00') { d = d.slice(2); return d.length >= 8 && d.length <= 15 ? d : ''; }
    if (/^0[1-9]\d{9}$/.test(d)) return '9' + d;
    if (/^[1-9]\d{9}$/.test(d)) return '90' + d;
    return /^90[1-9]\d{9}$/.test(d) ? d : '';
  }
  const fmtDay = k => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }).format(dateOf(k, 12));
  /** x: at() sonucu. Vadesi konuşulmamış borçta "vadeli" değil "tarihli" yazar. */
  function vadeText(x) { const t = fmtDay(x.day) + (x.free ? ' tarihli' : ' vadeli'); return x.n > 1 ? 'en eskisi ' + t + ', toplam' : t; }
  function message(tpl, v) {
    return tpl.replace(/\{(ad|vade|tutar|magaza)\}/g, (_, k) => String(v[k] == null ? '' : v[k])).replace(/[ \t]{2,}/g, ' ').trim();
  }

  return { SRC, TONES, DAYS, FREE_DAYS, defaults, settings, tplOf, collect, at, today, schedule, waPhone, vadeText, fmtDay, message, isDay, addDays, diffDays, dateOf };
});
