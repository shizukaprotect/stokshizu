/* StokShizu — servis (tamir takibi) iş mantığı. DOM yok; tarayıcıda window.SSServis, Node testlerinde require.
 *
 * Kayıtlar D.servis dizisindedir ve silinmez. Bir kayıt:
 *   { id, no, ts, party, w:{brand, model, serial, sku, saleTs, warrEnd}, warr, complaint, cond, photos[], due, est,
 *     st, hist:[{st, ts, by, nt}], parts:[{id, sku, q, sn, price, mv}], labour, pays[], bills[], refunds[], dlv }
 *
 * Para ve stok burada tutulmaz, yalnız bağlanır; asıl kayıt her zaman stok hareketi ve cari fişidir:
 *  - Parça: "Serviste kullanılan parça" nedenli çıkış hareketi. Satış sayılmaz, ürün cirosuna girmez; maliyeti stoktan düşer.
 *    Parça geri alınınca ters kayıt (C.makeStorno) yazılır. Parçanın geçerli olup olmadığı hareketten okunur.
 *  - Ücret: teslimde borç dekontu; alınan para tahsilat fişi. Belge (satış fişi) açılmaz.
 *  - Fişler Cari ekranından da iptal edilebilir; alınan / kalan tutar her seferinde geçerli fişlerden hesaplanır.
 *  - Garanti kapsamındaki tamirde tutar 0'dır, fiş yazılmaz.
 * İşlemler ya tamamen yapılır ya hiç: önce bütün fiş ve hareketler hazırlanıp doğrulanır, sonra yazılır. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js'), require('./cari.js'), require('./sektor.js'));
  else root.SSServis = factory(root.SSCore, root.SSCari, root.SSSektor);
})(typeof self !== 'undefined' ? self : this, function (C, K, SK) {
  'use strict';
  const ST = { kabul: 'Kabul edildi', onay: 'Onay bekliyor', tamir: 'Tamirde', hazir: 'Hazır', teslim: 'Teslim edildi', iade: 'İade (tamir edilmedi)' };
  const OPEN = ['kabul', 'onay', 'tamir', 'hazir'];
  const REASON = 'Serviste kullanılan parça';
  const PAY = ['nakit', 'kart', 'havale'];
  const r2 = C.r2, EPS = 0.004;
  const isOpen = r => OPEN.includes(r.st);
  const find = (D, id) => (D.servis || []).find(r => r.id === id) || null;
  const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n || 500);
  const PRE = 'SRV';
  const peekNo = D => PRE + '-' + String((D.seq[PRE] || 0) + 1).padStart(6, '0');
  const takeNo = D => { const n = peekNo(D); D.seq[PRE] = (D.seq[PRE] || 0) + 1; return n; };

  /** Tarihe ay ekler; ayın son gününü aşmaz. */
  function addMonths(ts, n) { const d = new Date(ts), g = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(g, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return d.getTime(); }

  /** Seri no bizde kayıtlı mı, biz mi sattık, garantisi sürüyor mu? Kayıt yoksa null. */
  function lookupSerial(D, IDX, serial, now) {
    now = now || Date.now();
    const k = C.lc(C.normSn(serial)), sku = k && Object.prototype.hasOwnProperty.call(IDX.snIdx, k) ? IDX.snIdx[k] : null;
    const it = sku && D.items[sku], rec = it && (IDX.sn[sku] || {})[k];
    if (!rec) return null;
    const mv = rec.sale && IDX.byId[rec.sale.id], sold = !!(mv && !rec.inStock);
    const end = sold && +it.warr > 0 ? addMonths(mv.ts, +it.warr) : null;
    return { sku, serial: rec.sn, brand: it.brand || '', model: it.model || '', inStock: rec.inStock, sold, saleTs: sold ? mv.ts : null, saleNo: sold ? mv.rf || '' : '',
      party: sold && D.parties[mv.pt] ? mv.pt : '', warrEnd: end, under: !!(end && end >= now) };
  }

  /** Yeni servis kaydı (D'ye eklenir). Hata varsa {err}. */
  function create(D, IDX, o) {
    const now = o.now || Date.now();
    if (!o.party || !Object.prototype.hasOwnProperty.call(D.parties, o.party)) return { err: 'Müşteriyi seçin ya da adını yazın.' };
    const w = checkWatch(D, IDX, o, now); if (w.err) return w;
    const r = { id: 'S' + C.uid(), no: takeNo(D), ts: now, party: o.party, w: w.w, st: 'kabul', hist: [], parts: [], pays: [], bills: [], refunds: [], photos: (o.photos || []).slice(), labour: null };
    Object.assign(r, w.rest); log(r, 'kabul', now, o.by);
    (D.servis = D.servis || []).push(r);
    return { rec: r };
  }
  function checkWatch(D, IDX, o, now) {
    const model = str(o.model, 80), brand = str(o.brand, 60), complaint = str(o.complaint);
    if (!model && !brand) return { err: SK.srv(D).In + ' markasını ya da modelini yazın.' };
    if (!complaint) return { err: 'Müşterinin şikâyetini yazın.' };
    const est = o.est == null || o.est === '' ? null : +o.est;
    if (est != null && !(est >= 0 && isFinite(est))) return { err: 'Tahmini ücret geçersiz.' };
    const h = lookupSerial(D, IDX, o.serial, now), w = { brand, model, serial: str(o.serial, 60) };
    if (h && h.sold) { w.sku = h.sku; w.saleTs = h.saleTs; if (h.warrEnd) w.warrEnd = h.warrEnd; }
    return { w, rest: { warr: !!o.warr, complaint, cond: str(o.cond), due: +o.due > 0 ? +o.due : null, est: est == null ? null : r2(est) } };
  }
  /** Açık kaydın bilgilerini düzeltir. */
  function edit(D, IDX, r, o) {
    if (!isOpen(r)) return { err: 'Kapanmış servis kaydı düzenlenemez. Önce geri alın.' };
    const w = checkWatch(D, IDX, o, r.ts); if (w.err) return w;
    r.w = w.w; Object.assign(r, w.rest); if (o.photos) r.photos = o.photos.slice();
    return { rec: r };
  }
  function log(r, st, ts, by, nt) { const h = { st, ts }; if (by) h.by = by; if (nt) h.nt = str(nt, 200); r.st = st; r.hist.push(h); }
  /** Açık durumlar arasında geçiş. Teslim ve iade kendi işlemleriyle yapılır. */
  function setStatus(r, st, o) {
    o = o || {};
    if (!isOpen(r)) return { err: 'Bu kayıt kapanmış. Önce geri alın.' };
    if (!OPEN.includes(st)) return { err: 'Teslim ve iade için kendi düğmelerini kullanın.' };
    if (r.st === st) return { err: 'Kayıt zaten bu durumda.' };
    log(r, st, o.now || Date.now(), o.by, o.note);
    return { rec: r };
  }

  /* ---------- Parçalar ---------- */
  /** Parça geçerli mi: çıkış hareketi duruyor ve ters kaydı yok. */
  const partLive = (IDX, p) => !!IDX.byId[p.mv] && !IDX.revOf[p.mv];
  const liveParts = (IDX, r) => r.parts.filter(p => partLive(IDX, p));
  /** Parça çıkışı hazırlar: { move, part }. Hareketi çağıran postMoves ile yazar, sonra r.parts'a ekler. */
  function partMove(D, IDX, r, o) {
    if (!isOpen(r)) return { err: 'Kapanmış servis kaydına parça eklenemez.' };
    const it = D.items[o.sku]; if (!it) return { err: 'Parçayı seçin.' };
    const q = it.serial ? 1 : +o.q; if (!(q > 0) || !isFinite(q)) return { err: 'Miktar 0’dan büyük olmalı.' };
    const price = o.price == null || o.price === '' ? (r.warr ? 0 : C.listPriceTRY(D, o.sku).sell) : +o.price;
    if (!(price >= 0) || !isFinite(price)) return { err: 'Parça fiyatı geçersiz.' };
    if (it.serial && !o.sn) return { err: 'Bu ürün seri takipli; hangi serinin takıldığını seçin.' };
    const m = { id: C.uid(), ts: o.now || Date.now(), ty: 'out', rs: REASON, sku: o.sku, wh: o.wh || C.MAIN_WH, q, rf: r.no, pt: r.party, srv: r.id };
    if (it.serial) m.sn = [C.normSn(o.sn)];
    const p = { id: C.uid(), sku: o.sku, q, price: r2(price), mv: m.id }; if (m.sn) p.sn = m.sn.slice();
    return { move: m, part: p };
  }
  /** Parça iadesi: ters kayıt hareketi. */
  function partBack(D, IDX, r, partId, o) {
    o = o || {};
    if (!isOpen(r)) return { err: 'Kapanmış servis kaydından parça çıkarılamaz. Önce teslimi geri alın.' };
    const p = r.parts.find(x => x.id === partId);
    if (!p || !partLive(IDX, p)) return { err: 'Parça zaten stoğa dönmüş.' };
    return C.makeStorno(D, IDX, p.mv, { now: o.now, reason: r.no + ' ' + (o.reason || 'parça çıkarıldı') });
  }

  /* ---------- Para ---------- */
  const slips = (D, ids) => (ids || []).map(id => (D.cari || []).find(s => s.id === id)).filter(s => s && s.status !== 'void');
  const sum = a => r2(a.reduce((t, s) => t + s.amt, 0));
  /** Tutarlar. total: teslimden önce işçilik (yoksa tahmini ücretten kalan) + parçalar, sonra kesilen ücret.
   *  rest: bu servisten kalan. Teslimden sonra müşterinin cari borcundan fazla olamaz: borç Cari ekranından genel
   *  bir tahsilatla da kapanmış olabilir. */
  function money(D, IDX, r) {
    const parts = r2(liveParts(IDX, r).reduce((t, p) => t + p.q * p.price, 0));
    const labour = r.labour != null ? r.labour : r2(Math.max(0, (r.est || 0) - parts));
    const paid = r2(sum(slips(D, r.pays)) - sum(slips(D, r.refunds))), billed = sum(slips(D, r.bills));
    const total = r.st === 'iade' ? 0 : r.st === 'teslim' ? billed : r.warr ? 0 : r2(labour + parts);
    let rest = r2(total - paid);
    if (r.st === 'teslim' && rest > 0) rest = r2(Math.min(rest, Math.max(0, (K.balances(D)[r.party] || { bal: 0 }).bal)));
    return { parts, labour, paid, total, billed, rest: rest > EPS ? rest : 0, over: rest < -EPS ? -rest : 0 };
  }
  const noteOf = r => 'Servis · ' + watchName(r);
  const watchName = r => [r.w.brand, r.w.model].filter(Boolean).join(' ') || 'Ürün';
  function slip(D, r, kind, amt, o) {
    if (o.method && !PAY.includes(o.method)) return { err: 'Ödeme şeklini seçin.' };
    return K.makeSlip(D, { kind, party: r.party, amt, method: o.method, ts: o.now, due: o.due, docNo: r.no, note: noteOf(r) + (o.extra || '') });
  }
  function commit(D, s) { s.no = K.takeNo(D, s.kind); D.cari.push(s); return s; }

  /** Servise bağlı tahsilat: teslimden önce kapora, sonra kalan ödeme. */
  function pay(D, IDX, r, o) {
    if (r.st === 'iade') return { err: 'İade edilen servis için ödeme alınamaz.' };
    const amt = r2(+o.amt); if (!(amt > 0) || !isFinite(amt)) return { err: 'Tutar 0’dan büyük olmalı.' };
    const m = money(D, IDX, r);
    if (r.warr && isOpen(r)) return { err: 'Garanti kapsamındaki tamirden ücret alınmaz.' };
    if (r.st === 'teslim' && amt > m.rest + EPS) return { err: 'Tutar kalan borçtan fazla.' };
    if (!o.method) return { err: 'Ödeme şeklini seçin.' };
    const s = slip(D, r, 'tah', amt, { method: o.method, now: o.now || Date.now(), extra: isOpen(r) ? ' · kapora' : '' });
    if (s.err) return s;
    r.pays.push(commit(D, s.slip).id);
    return { slip: s.slip };
  }

  /** Teslim: ücreti müşterinin hesabına borç yazar, alınan parayı tahsilat olarak işler; kalan veresiye kalır.
   *  o: { labour, method: nakit|kart|havale|'acik', amt, refund (fazla kaporanın geri ödeme şekli), now, by }. */
  function deliver(D, IDX, r, o) {
    if (!isOpen(r)) return { err: 'Bu kayıt zaten kapanmış.' };
    const now = o.now || Date.now();
    const old = slips(D, r.bills); if (old.length) return { err: 'Bu servisin geçerli bir ücret fişi var (' + old[0].no + '). Önce Cari ekranından onu iptal edin.' };
    const labour = o.labour == null ? money(D, IDX, r).labour : r2(+o.labour);
    if (!(labour >= 0) || !isFinite(labour)) return { err: 'İşçilik ücreti geçersiz.' };
    const m = money(D, IDX, Object.assign({}, r, { labour })), amt = o.method && o.method !== 'acik' && m.rest > 0 ? r2(+o.amt) : 0;
    if (m.rest > 0) {
      if (!o.method) return { err: 'Ödeme şeklini seçin.' };
      if (o.method !== 'acik' && !(amt > 0)) return { err: 'Alınan tutarı yazın ya da “Veresiye”yi seçin.' };
      if (amt > m.rest + EPS) return { err: 'Alınan tutar kalan ücretten fazla.' };
    }
    if (D.cfg.lockTs && now <= D.cfg.lockTs) return { err: 'Bu tarih kapatılmış bir döneme ait.' };
    const term = +((D.parties[r.party] || {}).term) || 0, mk = [];
    if (m.total > 0) mk.push(['bills', slip(D, r, 'bdek', m.total, { now, due: m.rest - amt > EPS && term > 0 ? now + term * C.DAY : undefined })]);   // vade konuşulmadıysa yazılmaz: veresiye satışla aynı kural
    if (amt > 0) mk.push(['pays', slip(D, r, 'tah', amt, { method: o.method, now })]);
    if (m.over > 0 && o.refund) mk.push(['refunds', slip(D, r, 'ode', m.over, { method: o.refund, now, extra: ' · fazla kapora iadesi' })]);
    const bad = mk.find(x => x[1].err); if (bad) return bad[1];
    const ids = mk.map(x => { const s = commit(D, x[1].slip); r[x[0]].push(s.id); return s.id; });
    r.labour = labour; r.dlv = { ts: now, slips: ids }; log(r, 'teslim', now, o.by, o.note);
    return { rec: r, total: m.total, got: amt, rest: r2(Math.max(0, m.rest - amt)) };
  }

  /** İade (tamir edilmedi): takılan parçaların ters kayıtlarını hazırlar, isterse kaporayı geri öder.
   *  Dönen moves önce stoğa yazılmalı; yazım başarılıysa done() çağrılır. */
  function giveBack(D, IDX, r, o) {
    if (!isOpen(r)) return { err: 'Bu kayıt zaten kapanmış.' };
    const now = o.now || Date.now(), moves = [];
    if (D.cfg.lockTs && now <= D.cfg.lockTs) return { err: 'Bu tarih kapatılmış bir döneme ait.' };
    for (const p of liveParts(IDX, r)) { const x = partBack(D, IDX, r, p.id, { now, reason: 'iade edildi, tamir yapılmadı' }); if (x.err) return x; moves.push(x.move); }
    const paid = money(D, IDX, r).paid; let s = null;
    if (paid > 0 && o.refund) { s = slip(D, r, 'ode', paid, { method: o.refund, now, extra: ' · kapora iadesi' }); if (s.err) return s; }
    return { moves, refund: s ? paid : 0, done() {
      const ids = []; if (s) { commit(D, s.slip); r.refunds.push(s.slip.id); ids.push(s.slip.id); }
      r.dlv = { ts: now, slips: ids }; log(r, 'iade', now, o.by, o.note); return { rec: r }; } };
  }

  /** Teslimi ya da iadeyi geri alır: o anda yazılan fişler iptal edilir, kayıt yeniden açılır.
   *  Fişlerden biri kapatılmış dönemdeyse hiçbir şey değişmez. İadede stoğa dönen parçalar yeniden takılmaz. */
  function reopen(D, r, o) {
    if (isOpen(r)) return { err: 'Kayıt zaten açık.' };
    const live = slips(D, (r.dlv || {}).slips), lock = D.cfg.lockTs || 0;
    const bad = live.find(s => s.ts <= lock);
    if (bad || (r.dlv && r.dlv.ts <= lock)) return { err: 'Bu işlem kapatılmış bir dönemde' + (bad ? ' (' + bad.no + ')' : '') + '. Düzeltmeyi bugünün tarihiyle Cari ekranından yapın.' };
    const now = o.now || Date.now(), was = r.st;
    live.forEach(s => K.voidSlip(D, s.id, r.no + (was === 'teslim' ? ' teslimi' : ' iadesi') + ' geri alındı', now));
    delete r.dlv; log(r, was === 'teslim' ? 'hazir' : 'kabul', now, o.by, was === 'teslim' ? 'Teslim geri alındı' : 'İade geri alındı');
    return { rec: r, voided: live.length };
  }

  /* ---------- Liste, özet, metin ---------- */
  /** Söz verilen günü geçti ve ürün hâlâ hazır değil: kaç gün (yoksa 0). */
  function lateDays(r, now) {
    if (!isOpen(r) || r.st === 'hazir' || !r.due) return 0;
    const g = t => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / C.DAY; };
    return Math.max(0, g(now || Date.now()) - g(r.due));
  }
  const fold = s => C.lc(s).replace(/[çğıöşü]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' }[c])).replace(/[^a-z0-9]/g, '');
  /** f: acik | geciken | biten | hepsi | bir durum anahtarı. Geciken önce, sonra söz verilen gün. */
  function list(D, o) {
    o = o || {}; const now = o.now || Date.now(), f = o.f || 'acik', q = fold(o.q || '');
    const ok = r => f === 'hepsi' || (f === 'acik' ? isOpen(r) : f === 'geciken' ? lateDays(r, now) > 0 : f === 'biten' ? !isOpen(r) : r.st === f);
    const hit = r => { if (!q) return true; const p = D.parties[r.party] || {}; return fold([r.no, p.name, p.phone, r.w.brand, r.w.model, r.w.serial, r.complaint].join(' ')).includes(q); };
    const end = r => (r.dlv ? r.dlv.ts : r.ts);
    return (D.servis || []).filter(r => ok(r) && hit(r)).sort((a, b) => (isOpen(b) - isOpen(a)) || (isOpen(a) ? lateDays(b, now) - lateDays(a, now) || (a.due || Infinity) - (b.due || Infinity) || a.ts - b.ts : end(b) - end(a)) || 0);
  }
  function counts(D, now) {
    const o = { acik: 0, geciken: 0, biten: 0, hepsi: 0 }; for (const k in ST) o[k] = 0;
    for (const r of D.servis || []) { o.hepsi++; o[r.st]++; if (isOpen(r)) o.acik++; else o.biten++; if (lateDays(r, now) > 0) o.geciken++; }
    return o;
  }
  /** Aralıkta teslim edilenler: adet, kesilen ücret, kullanılan parçaların maliyeti. Ürün satış raporlarından ayrıdır.
   *  net: ücretin KDV hariç tutarı (satıştaki gibi yazılan fiyat KDV dahil sayılır: parça kendi oranı, işçilik genel oran);
   *  profit: net − parça maliyeti. Garantide ücret 0'dır, parça maliyeti kârdan düşer. */
  function income(D, IDX, from, to) {
    const o = { n: 0, fee: 0, cost: 0, net: 0, profit: 0 };
    for (const r of D.servis || []) {
      if (r.st !== 'teslim' || !r.dlv || r.dlv.ts < from || r.dlv.ts > to) continue;
      const fee = sum(slips(D, r.bills)), lab = r.labour || 0, base = lab + liveParts(IDX, r).reduce((t, p) => t + p.q * p.price, 0), ex = (v, k) => v / (1 + k / 100), gen = +D.cfg.vatDefault || 0;
      o.net += base > 0 ? fee / base * (ex(lab, gen) + liveParts(IDX, r).reduce((t, p) => t + ex(p.q * p.price, C.vatOf(D, p.sku)), 0)) : ex(fee, gen);
      o.n++; o.fee += fee; for (const p of liveParts(IDX, r)) o.cost += IDX.cogs[p.mv] || 0;
    }
    o.fee = r2(o.fee); o.cost = r2(o.cost); o.net = r2(o.net); o.profit = r2(o.net - o.cost); return o;
  }

  /** wa.me için telefon: 0532… → 90532… ; geçersizse ''. */
  function waPhone(p) {
    const plus = /^\s*(\+|00)/.test(p || ''); let d = String(p || '').replace(/\D/g, '');
    if (plus) d = d.replace(/^00/, ''); else if (/^0[1-9]\d{9}$/.test(d)) d = '90' + d.slice(1); else if (/^5\d{9}$/.test(d)) d = '90' + d;
    return d.length >= 11 && d.length <= 15 ? d : '';
  }
  function readyText(D, IDX, r, fmt) {
    const m = money(D, IDX, r), p = D.parties[r.party] || {};
    return 'Merhaba ' + (p.name || '') + ', ' + SK.srv(D).iz + ' hazır: ' + watchName(r) + ' (' + r.no + ').' + (r.warr ? ' Tamir garanti kapsamında, ücret yok.' : m.rest > 0 ? ' Ödenecek tutar: ' + fmt(m.rest) + '.' : '') +
      ' Teslim almak için mağazamıza bekleriz.' + (D.cfg.company ? ' ' + D.cfg.company : '');
  }
  /** Teslim alma fişi satırları: [başlık, değer]. PDF ve kopyalanan metin aynı satırları kullanır. */
  function receipt(D, IDX, r, fmt) {
    const p = D.parties[r.party] || {}, d = t => new Date(t).toLocaleDateString('tr-TR'), m = money(D, IDX, r), L = [['Servis no', r.no], ['Teslim alındı', d(r.ts)], ['Müşteri', p.name || '']];
    if (p.phone) L.push(['Telefon', p.phone]);
    L.push([SK.srv(D).Ad, watchName(r)]); if (r.w.serial) L.push(['Seri no', r.w.serial]);
    if (r.w.saleTs) L.push(['Bizden alındı', d(r.w.saleTs)]);
    L.push(['Garanti', r.warr ? 'Garanti kapsamında, ücretsiz' : 'Garanti dışı']);
    if (r.due) L.push(['Söz verilen gün', d(r.due)]);
    if (!r.warr && r.est != null) L.push(['Tahmini ücret', fmt(r.est)]);
    if (m.paid > 0) L.push(['Alınan ödeme', fmt(m.paid)]);
    return { rows: L, complaint: r.complaint, cond: r.cond };
  }

  /** Eski / bozuk / yedekten gelen veride servis kayıtlarını güvenli biçime getirir. */
  function repair(D, notes) {
    const isObj = x => x && typeof x === 'object' && !Array.isArray(x), ID = /^[\w-]{1,64}$/, src = Array.isArray(D.servis) ? D.servis : [], seen = new Set(), out = [];
    const num = v => (v != null && v !== '' && isFinite(+v) ? +v : null), ids = a => (Array.isArray(a) ? a.filter(x => typeof x === 'string' && ID.test(x)) : []);
    let drop = 0, top = 0;
    for (const x of src) {
      if (!isObj(x) || !ID.test(x.id) || seen.has(x.id) || typeof x.party !== 'string' || !Object.prototype.hasOwnProperty.call(D.parties, x.party)) { drop++; continue; }
      seen.add(x.id); const w = isObj(x.w) ? x.w : {};
      x.no = str(x.no, 30) || PRE; x.ts = num(x.ts) || Date.now();
      x.w = { brand: str(w.brand, 60), model: str(w.model, 80), serial: str(w.serial, 60) };
      if (typeof w.sku === 'string') x.w.sku = w.sku; if (num(w.saleTs)) x.w.saleTs = +w.saleTs; if (num(w.warrEnd)) x.w.warrEnd = +w.warrEnd;
      x.warr = !!x.warr; x.complaint = str(x.complaint); x.cond = str(x.cond); x.due = num(x.due); x.est = num(x.est); x.labour = num(x.labour);
      if (!Object.prototype.hasOwnProperty.call(ST, x.st)) x.st = 'kabul';
      x.hist = (Array.isArray(x.hist) ? x.hist : []).filter(h => isObj(h) && Object.prototype.hasOwnProperty.call(ST, h.st) && num(h.ts)).map(h => Object.assign({ st: h.st, ts: +h.ts }, h.by ? { by: str(h.by, 80) } : {}, h.nt ? { nt: str(h.nt, 200) } : {}));
      x.parts = (Array.isArray(x.parts) ? x.parts : []).filter(p => isObj(p) && ID.test(p.id) && ID.test(p.mv) && typeof p.sku === 'string' && num(p.q) > 0).map(p => Object.assign({ id: p.id, sku: p.sku, q: +p.q, price: num(p.price) || 0, mv: p.mv }, Array.isArray(p.sn) ? { sn: p.sn.map(String) } : {}));
      ['photos', 'pays', 'bills', 'refunds'].forEach(k => { x[k] = ids(x[k]); });
      if (isObj(x.dlv) && num(x.dlv.ts)) x.dlv = { ts: +x.dlv.ts, slips: ids(x.dlv.slips) }; else delete x.dlv;
      const n = /^SRV-(\d+)$/.exec(x.no); if (n) top = Math.max(top, +n[1]);
      out.push(x);
    }
    D.servis = out; if (top > (D.seq[PRE] || 0)) D.seq[PRE] = top;
    if (drop && notes) notes.push('Veri onarımı: ' + drop + ' bozuk servis kaydı ayıklandı');
    return drop;
  }
  const photoIds = D => (D.servis || []).flatMap(r => (Array.isArray(r && r.photos) ? r.photos : []));

  return { ST, OPEN, REASON, PAY, isOpen, find, peekNo, lookupSerial, create, edit, setStatus, partLive, liveParts, partMove, partBack, money, pay, deliver, giveBack, reopen,
    lateDays, list, counts, income, waPhone, readyText, receipt, watchName, repair, photoIds };
});
