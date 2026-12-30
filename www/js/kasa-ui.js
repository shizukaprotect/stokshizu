/* StokShizu — Kasa ve Giderler ekranları. Hesap kasa.js'te; app.js yardımcıları init() ile verilir (X). */
(function (root) {
  'use strict';
  const G = root.SSKasa; let X = null;
  const S = { ym: '', cat: '', pay: 'nakit', why: '', dir: 'sat', out: 'banka', tpl: null, day: '', lim: 30 };
  const q = s => document.querySelector(s), val = s => { const e = q(s); return e ? String(e.value).trim() : ''; };
  const e = s => X.esc(s), tl = n => X.cf2.format(n), D = () => X.D(), now = () => Date.now(), today = () => G.dayKey(now());
  const dayL = k => X.dfl.format(G.dayStart(k) + 432e5), ic = n => X.phI(n), full = () => X.can('rapor');
  const btn = (a, v, t, cls, x) => '<button type="button" class="btn' + (cls ? ' ' + cls : '') + '" data-a="' + a + '" data-v="' + e(v) + '"' + (x || '') + '>' + t + '</button>';
  const pick = (g, list, cur) => '<div class="ks-pick" data-g="' + g + '">' + list.map(o => '<button type="button" class="chip" data-a="ksset" data-g="' + g + '" data-v="' + e(o[0]) + '" aria-pressed="' + (o[0] === cur) + '">' + e(o[1]) + '</button>').join('') + '</div>';
  const line = (l, r, cls) => '<div class="ks-line' + (cls ? ' ' + cls : '') + '"><span>' + l + '</span><b class="num">' + r + '</b></div>';
  const err = m => { const x = q('#ks-err'); if (x) { x.textContent = m; x.hidden = false; x.scrollIntoView({ block: 'nearest' }); } else X.toast(m); };
  const errBox = '<div class="err" id="ks-err" role="alert" hidden></div>';
  const num = (id, l, ph, x) => '<label>' + l + '<input type="text" inputmode="decimal" autocomplete="off" id="' + id + '" placeholder="' + (ph || '0,00') + '"' + (x || '') + '></label>';
  const minDay = () => { const l = D().cfg.lockTs; return l ? G.dayKey(l + 864e5) : ''; };
  const dateIn = d => '<label>Tarih<input type="date" id="ks-date" value="' + e(d) + '" max="' + today() + '"' + (minDay() ? ' min="' + minDay() + '"' : '') + '></label>';
  const by = () => X.user() || undefined;
  const save = (list, r, pre) => { r.rec.no = G.takeNo(D(), pre); D()[list].push(r.rec); return r.rec; };

  /* ---------- Kasa ekranı ---------- */
  function view() {
    const d = D(), s = G.state(d, now());
    if (!s) return '<div class="card form ks-start"><div class="ks-hd">' + ic('wallet') + '<div><b>Kasayı başlatın</b><div class="row-s">Çekmecedeki parayı bir kez sayıp yazın. Sonrasını satış, tahsilat ve giderlerden program hesaplar.</div></div></div>' +
      num('ks-open', 'Çekmecede şu an kaç lira var?', '0,00') + errBox + btn('ksopen', '', 'Kasayı başlat', 'primary block') + '</div>' + (X.can('gider') ? dueHtml() + '<div class="btn-row">' + btn('ksgider', '', 'Gider ekle') + '</div>' : '') + history();
    const done = G.closedOn(d, today()), aDay = G.dayKey(s.openTs), yest = G.dayKey(G.dayStart(today()) - 432e5);
    let h = '<div class="card ks-hero"><div class="ks-l">Kasada olması gereken</div><div class="ks-big num">' + tl(s.exp) + '</div>' +
      '<div class="ks-tri"><div><small>' + (s.anchor.kind === 'kap' ? 'Son sayım' : 'Açılış') + '</small><b class="num">' + tl(s.open) + '</b></div><div><small>Giren</small><b class="num ks-in">+' + tl(s.in) + '</b></div><div><small>Çıkan</small><b class="num ks-out">−' + tl(s.out) + '</b></div></div>' +
      Object.keys(s.fx).map(c => line(c + ' kasası', X.cfx(s.fx[c].exp, c), s.fx[c].exp < 0 ? 'bad' : '')).join('') +
      '<div class="row-s">' + X.dtf.format(s.openTs) + ' saatinden beri</div></div>';
    if (Object.keys(s.fx).some(c => s.fx[c].exp < 0)) h += '<div class="hint">Döviz kasası eksiye düştü. Dövizli belgeyi TL ile ödediyseniz <b>Döviz bozdur / al</b> ile kaydedin.</div>';
    h += '<div class="ks-acts">' + (done ? '<div class="okmsg">Bugünün kasası kapatıldı. Bundan sonraki hareketler yarına yazılır.</div>' + btn('ksview', done.id, 'Bugünün özetini aç', 'block') : btn('kscount', today(), ic('money') + 'Kasayı say ve günü kapat', 'primary block'));
    if (!done && aDay < today() && G.preview(d, yest, now()).cash.length && !G.checkClose(d, yest, now())) h += btn('kscount', yest, 'Önce dünü kapat (' + dayL(yest) + ')', 'block');
    if (X.can('gider') || X.can('kasa.para')) h += '<div class="ks-two">' + (X.can('gider') ? btn('ksgider', '', 'Gider ekle') : '') + (X.can('kasa.para') ? btn('ksmove', 'cik', 'Bankaya yatır / para al') + btn('ksmove', 'gir', 'Kasaya para koy') + btn('ksmove', 'doviz', 'Döviz bozdur / al') : '') + '</div>';
    h += '</div>';
    if (X.can('gider')) h += dueHtml();
    const r = G.srcRows(s.src, full());
    if (r.in.length || r.out.length) h += '<h2>Para nereden geldi, nereye gitti</h2><div class="card ks-box">' + r.in.map(x => line(e(x[0]), '+' + tl(x[1]), 'in')).join('') + r.out.map(x => line(e(x[0]), '−' + tl(x[1]), 'out')).join('') + '</div>';
    if (full()) {
      const L = s.cash.slice().reverse(), sh = L.slice(0, S.lim);
      h += '<h2>Kasa hareketleri</h2>' + (sh.length ? '<div class="list">' + sh.map(moveRow).join('') + '</div>' + (L.length > sh.length ? btn('ksmore', '', 'Daha fazla göster (' + (L.length - sh.length) + ')', 'block more') : '') : '<div class="card empty">Son sayımdan beri nakit hareket yok.</div>');
    }
    return h + history();
  }
  const ACT = { satis: 'doc', iade: 'doc', malalim: 'doc', iptal: 'doc', tahsilat: 'slipview', odeme: 'slipview', gider: 'ksgview', giris: 'ksrec', cikis: 'ksrec', doviz: 'ksrec' };
  function moveRow(m) {
    const a = ACT[m.src], t = a ? 'button' : 'div';
    return '<' + t + ' class="row"' + (a ? ' data-a="' + a + '" data-v="' + e(m.ref) + '"' : '') + '><div class="row-h"><div class="grow"><div class="row-t">' + e(m.l) + '</div><div class="row-s">' + e(m.no) + ' · ' + X.dtf.format(m.ts) + (m.note ? ' · ' + e(m.note) : '') + '</div></div><b class="num ' + (m.amt < 0 ? 'ks-out' : 'ks-in') + '">' + (m.amt < 0 ? '−' : '+') + (m.cur === 'TRY' ? tl(Math.abs(m.amt)) : X.cfx(Math.abs(m.amt), m.cur)) + '</b></div></' + t + '>';
  }
  const diffPill = k => '<span class="pill ' + (Math.abs(k.diff) < 0.01 ? 'ok' : k.diff < 0 ? 'out' : 'low') + '">' + G.diffL(k.diff) + (Math.abs(k.diff) < 0.01 ? '' : ' ' + tl(Math.abs(k.diff))) + '</span>';
  function history() {
    const L = G.closings(D()).slice(0, 31); if (!L.length) return '';
    return '<h2>Kapanan günler</h2><div class="list">' + L.map(k => '<button class="row' + (k.status === 'void' ? ' off' : '') + '" data-a="ksview" data-v="' + e(k.id) + '"><div class="row-h"><div class="grow"><div class="row-t">' + dayL(k.day) + '</div><div class="row-s">' + (k.status === 'void' ? 'Geri alındı' : 'Sayılan ' + tl(k.cnt)) + (G.lateOf(D(), k) ? ' · sonradan değişti' : '') + '</div></div>' + (k.status === 'void' ? '' : diffPill(k)) + '</div></button>').join('') + '</div>';
  }

  /* ---------- Sayım ---------- */
  function countSheet(day) {
    const d = D(), bad = G.checkClose(d, day, now()); if (bad) return X.toast(bad);
    S.day = day; S.why = ''; const p = G.preview(d, day, now());
    const L = v => v >= 1 ? v + ' ₺' : Math.round(v * 100) + ' kr';
    X.openSheet('<h3>Kasayı say</h3><div class="row-s">' + dayL(day) + (day !== today() ? ' · bugünkü hareketler bu sayıma girmez' : '') + '</div><div class="form ks-form">' +
      '<div class="ks-den">' + G.DENOMS.map(v => '<div class="ks-d"><b class="num">' + L(v) + '</b><button type="button" data-a="ksstep" data-v="' + v + '" data-s="-1" aria-label="' + L(v) + ' bir azalt">−</button><input type="text" inputmode="numeric" data-den="' + v + '" placeholder="0" aria-label="' + L(v) + ' adedi" autocomplete="off"><button type="button" data-a="ksstep" data-v="' + v + '" data-s="1" aria-label="' + L(v) + ' bir artır">+</button><span class="num" data-dt="' + v + '"></span></div>').join('') + '</div>' +
      num('ks-total', 'Ya da toplamı elle yazın', 'küpürleri saymadan') +
      Object.keys(p.fx).map(c => num('ks-fx-' + c, 'Sayılan ' + c + ' <span class="opt">olması gereken ' + X.cfx(p.fx[c].exp, c) + '</span>', '0', ' data-fx="' + c + '"')).join('') +
      '<div class="ks-res" id="ks-res" aria-live="polite"></div>' +
      '<div id="ks-whyw" hidden><span class="row-s">Farkın nedeni</span>' + pick('why', G.REASONS.map(r => [r, r]), '') + '</div>' +
      '<label><span>Not <span class="opt">isteğe bağlı</span></span><input type="text" id="ks-note" maxlength="200" autocomplete="off"></label>' + errBox +
      '<div class="btn-row">' + btn('ksclose', day, 'Günü kapat', 'primary') + btn('close', '', 'Vazgeç') + '</div></div>');
    syncCount();
  }
  function readCount() {
    const c = {}; let any = false, bad = false;
    document.querySelectorAll('[data-den]').forEach(i => { const t = i.value.trim(); if (!t) return; any = true; if (!/^\d{1,6}$/.test(t)) bad = true; else c[i.dataset.den] = +t; });
    const t = val('#ks-total'), fx = {}; document.querySelectorAll('[data-fx]').forEach(i => { const v = X.pnum(i.value); if (i.value.trim()) { if (v >= 0) fx[i.dataset.fx] = v; else bad = true; } });
    const man = t ? X.pnum(t) : null; if (t && !(man >= 0)) bad = true;
    return { counts: c, any: any || !!t, bad, cnt: t ? man : undefined, sum: t ? man : G.countSum(c), fx };
  }
  function syncCount() {
    const b = q('#ks-res'); if (!b) return; const r = readCount(), p = G.preview(D(), S.day, now()), df = G.r2((r.sum || 0) - p.exp), off = r.any && !r.bad && Math.abs(df) >= 0.01;
    document.querySelectorAll('[data-dt]').forEach(x => { const n = r.counts[x.dataset.dt]; x.textContent = n ? X.nf.format(n * x.dataset.dt) : ''; });
    b.innerHTML = line('Olması gereken', tl(p.exp)) + line('Sayılan', r.any && !r.bad ? tl(r.sum) : '—') + (r.any && !r.bad ? line(G.diffL(df), Math.abs(df) < 0.01 ? tl(0) : tl(Math.abs(df)), 'dif ' + (Math.abs(df) < 0.01 ? 'in' : 'bad')) : '');
    const fd = Object.keys(p.fx).some(c => r.fx[c] != null && Math.abs(r.fx[c] - p.fx[c].exp) >= 0.01);
    q('#ks-whyw').hidden = !(off || fd);
  }
  function doClose(day) {
    const r = readCount(); if (r.bad) return err('Sayım kutularında geçersiz değer var.'); if (!r.any) return err('Sayım girilmedi. Kasa boşsa toplam kutusuna 0 yazın.');
    const x = G.makeClose(D(), { day, counts: r.counts, cnt: r.cnt, fx: r.fx, why: S.why, note: val('#ks-note'), by: by() }); if (x.err) return err(x.err);
    const k = save('kasa', x, 'KSA'); X.audit('Kasa kapatıldı', k.no, dayL(day) + ' · sayılan ' + tl(k.cnt) + ' · ' + G.diffL(k.diff) + (k.diff ? ' ' + tl(Math.abs(k.diff)) + ' (' + k.why + ')' : ''));
    X.changed(null); closeView(k.id); X.toast('Gün kapatıldı');
  }
  const fmt = () => ({ tl, day: dayL, time: t => X.dtf.format(t), fx: X.cfx });
  const lines = k => G.summaryLines(D(), k, fmt(), full());
  const kasaRec = id => D().kasa.find(x => x.id === id);
  function closeView(id) {
    const k = kasaRec(id); if (!k) return; const late = G.lateOf(D(), k), L = lines(k).slice(5);
    let h = '<div class="row-h"><div class="grow"><h3>' + dayL(k.day) + '</h3><div class="row-s">Gün sonu kasası · ' + e(k.no) + '</div></div>' + (k.status === 'void' ? '<span class="pill off">Geri alındı</span>' : diffPill(k)) + '</div><div class="card ks-box" style="margin-top:12px">' +
      L.map(x => x.hr ? '<hr>' : x.r ? line(e(x.t), e(x.r), x.b ? 'b' : '') : '<div class="row-s">' + e(x.t) + '</div>').join('') + '</div>';
    if (late) h += '<div class="hint" style="margin-top:10px">Kapanıştan sonra bu güne kayıt eklendi ya da iptal edildi (' + (late.d > 0 ? '+' : '−') + tl(Math.abs(late.d)) + '). Yeni hesapla olması gereken <b>' + tl(late.exp) + '</b>, ' + G.diffL(late.diff).toLocaleLowerCase('tr-TR') + (Math.abs(late.diff) < 0.01 ? '' : ' <b>' + tl(Math.abs(late.diff)) + '</b>') + '. Kapanış kaydı ve bugünkü kasa değişmez.</div>';
    h += '<div class="btn-row">' + btn('ksshare', id, 'Özeti paylaş', 'primary') + btn('kspdf', id, 'PDF kaydet') + btn('kscopy', id, 'Metni kopyala') + '</div>';
    if (k.status !== 'void' && X.can('kasa.para') && G.anchor(D()) === k) h += voidBox('ksvoid', id, 'Kapanışı geri al', 'Yanlış sayıldıysa geri alıp yeniden sayın. Kayıt silinmez, “geri alındı” olarak kalır.', 'Örn. küpür yanlış yazıldı');
    X.openSheet(h + '<div class="btn-row">' + btn('close', '', 'Kapat') + '</div>');
  }
  const voidBox = (a, id, t, hint, ph) => '<details class="card pad" style="margin-top:14px"><summary>' + t + '</summary><div class="form" style="padding:10px 0 0"><div class="hint">' + hint + '</div><label>Neden<input type="text" id="ks-vr" maxlength="200" placeholder="' + ph + '"></label>' + errBox + btn(a, id, t, 'danger') + '</div></details>';
  const clean = s => String(s).replace(/[\u00a0\u202f]/g, ' ');
  const pdfOf = k => new Blob([X.pdfLetter(lines(k).map(x => { const o = Object.assign({}, x, { t: x.t && clean(x.t) }); if (x.r) o.r = clean(x.r); return o; }))], { type: 'application/pdf' });
  async function share(k) {
    const text = clean(G.linesText(lines(k))), T = root.SSTelefon;
    try { if (navigator.share) { await navigator.share({ title: 'Gün sonu kasa özeti', text }); return; } } catch (x) { if (x && x.name === 'AbortError') return; }
    if (T && T.native && T.shareBlob) { const r = await T.shareBlob('kasa-' + k.day + '.pdf', pdfOf(k)); if (r && r.ok) return; }
    X.toast(await X.copyText(text, true) ? 'Özet kopyalandı. İstediğiniz yere yapıştırın.' : 'Paylaşılamadı. “PDF kaydet”i deneyin.');
  }

  /* ---------- Elle para hareketi ---------- */
  function moveSheet(kind) {
    S.out = 'banka'; S.dir = 'sat'; const s = G.state(D(), now()); if (!s) return X.toast('Önce kasayı başlatın.');
    const T = { cik: 'Kasadan para al', gir: 'Kasaya para koy', doviz: 'Döviz bozdur / al' }[kind], C = G.CURS;
    X.openSheet('<h3>' + T + '</h3><div class="row-s">Kasada olması gereken ' + tl(s.exp) + '</div><div class="form ks-form">' +
      (kind === 'cik' ? pick('out', Object.entries(G.OUT_WHY), 'banka') : '') + (kind === 'doviz' ? pick('dir', [['sat', 'Döviz verdim, TL aldım'], ['al', 'TL verdim, döviz aldım']], 'sat') + '<div class="two">' + num('ks-camt', 'Döviz tutarı') + '<label>Döviz<select id="ks-cur">' + C.map(c => '<option>' + c + '</option>').join('') + '</select></label></div>' : '') +
      (kind === 'doviz' ? num('ks-amt', 'TL tutarı') : '<div class="two">' + num('ks-amt', 'Tutar') + '<label>Para birimi<select id="ks-cur"><option value="TRY">TL</option>' + C.map(c => '<option>' + c + '</option>').join('') + '</select></label></div>') +
      (kind === 'cik' ? '<div class="hint">Kira, fatura gibi masraflar için <b>Gider ekle</b>’yi kullanın; buradan alınan para kârı değiştirmez.</div>' : '') + dateIn(today()) +
      '<label><span>Not <span class="opt">isteğe bağlı</span></span><input type="text" id="ks-note" maxlength="200" autocomplete="off"></label>' + errBox + '<div class="btn-row">' + btn('ksmsave', kind, 'Kaydet', 'primary') + btn('close', '', 'Vazgeç') + '</div></div>');
  }
  function saveMove(kind) {
    const r = G.makeMove(D(), { kind, amt: X.pnum(val('#ks-amt')), camt: X.pnum(val('#ks-camt')), cur: val('#ks-cur'), dir: S.dir, why: S.out, day: val('#ks-date'), note: val('#ks-note'), by: by() }); if (r.err) return err(r.err);
    const m = save('kasa', r, 'KSA'), l = m.kind === 'cik' ? G.OUT_WHY[m.why] : m.kind === 'gir' ? 'Kasaya para kondu' : 'Döviz işlemi';
    X.audit(l, m.no, X.cfx(m.amt, m.kind === 'doviz' ? 'TRY' : m.cur) + (m.camt ? ' · ' + X.cfx(m.camt, m.cur) : '')); X.closeSheet(); X.changed(null);
    X.toastAct(m.no + ' kaydedildi', 'Geri al', () => voidRec(m.id, 'Hemen geri alındı'));
  }
  function voidRec(id, why) { const r = G.voidKasa(D(), id, why); if (r.err) return err(r.err); X.audit(r.rec.kind === 'kap' ? 'Kasa kapanışı geri alındı' : 'Kasa kaydı iptal edildi', r.rec.no, why); X.closeSheet(); X.changed(null); X.toast(r.rec.no + (r.rec.kind === 'kap' ? ' geri alındı; yeniden sayabilirsiniz' : ' iptal edildi')); }
  function recView(id) {
    const m = kasaRec(id); if (!m) return;
    X.openSheet('<h3>' + e(m.no) + '</h3><div class="card ks-box" style="margin-top:12px">' + line('İşlem', e(m.kind === 'cik' ? G.OUT_WHY[m.why] : m.kind === 'gir' ? 'Kasaya para kondu' : m.dir === 'sat' ? 'Döviz bozduruldu' : 'Döviz alındı')) + line('Tutar', X.cfx(m.amt, m.kind === 'doviz' ? 'TRY' : m.cur)) + (m.camt ? line('Döviz', X.cfx(m.camt, m.cur)) : '') + line('Tarih', X.dtl.format(m.ts)) + (m.note ? line('Not', e(m.note)) : '') + (m.by ? line('Kaydeden', e(m.by)) : '') + '</div>' +
      (X.can('kasa.para') ? voidBox('ksvoid', id, 'Kaydı iptal et', 'Yanlış yazıldıysa iptal edin; kayıt silinmez.', 'Örn. yanlış tutar') : '') + '<div class="btn-row">' + btn('close', '', 'Kapat') + '</div>');
  }

  /* ---------- Gider ---------- */
  const catPick = () => pick('cat', G.cats(D()).map(c => [c.id, c.l]), S.cat);
  function giderSheet(p) {
    p = p || {}; S.cat = p.cat || ''; S.pay = p.pay || 'nakit'; S.tpl = p.tpl || null;
    const v = p.vat || 0;
    X.openSheet('<h3>' + (S.tpl ? 'Aylık gideri kaydet' : 'Gider ekle') + '</h3><div class="form ks-form"><div><span class="row-s">Ne için?</span><div id="ks-cats">' + catPick() + '</div>' +
      '<details class="ks-new"><summary>Yeni tür ekle</summary><div class="ks-inl"><input type="text" id="ks-cat" maxlength="40" placeholder="Örn. Reklam" aria-label="Yeni gider türü">' + btn('kscat', '', 'Türü ekle') + '</div></details></div>' +
      '<div class="two">' + num('ks-amt', 'Tutar (₺)', '0,00', ' value="' + (p.amt ? e(X.numIn(p.amt)) : '') + '"') + dateIn(p.day || today()) + '</div>' +
      '<div><span class="row-s">Nasıl ödendi?</span>' + pick('pay', Object.entries(G.PAYS), S.pay) + '</div>' +
      '<label><span>KDV <span class="opt">faturada varsa seçin; tutar KDV dahil yazılır</span></span><select id="ks-vat">' + [0, 1, 10, 20].concat([0, 1, 10, 20].includes(v) ? [] : [v]).map(r => '<option value="' + r + '"' + (r === v ? ' selected' : '') + '>' + (r ? '%' + r : 'KDV yok / bilmiyorum') + '</option>').join('') + '</select></label>' +
      '<label><span>Not <span class="opt">isteğe bağlı</span></span><input type="text" id="ks-note" maxlength="200" autocomplete="off" value="' + e(p.note || '') + '"></label>' +
      (S.tpl ? '' : '<label class="ks-chk"><input type="checkbox" id="ks-rep"><span><b>Her ay hatırlat</b><small>Aynı gün geldiğinde önerilir; siz onaylamadan yazılmaz.</small></span></label>') +
      '<div class="hint" id="ks-gh" hidden></div>' + errBox + '<div class="btn-row">' + btn('ksgsave', '', 'Gideri kaydet', 'primary') + btn('close', '', 'Vazgeç') + '</div></div>'); syncGider();
  }
  function syncGider() {
    const b = q('#ks-gh'); if (!b) return; const t = [], a = X.pnum(val('#ks-amt')), v = +val('#ks-vat'), d = val('#ks-date');
    if (a > 0 && v > 0) t.push('Kârdan KDV hariç <b>' + tl(G.netOf({ amt: a, vat: v })) + '</b> düşülür.');
    if (S.pay === 'nakit' && d && d !== today() && G.countedAt(D(), G.dayStart(d) + 432e5)) t.push('O günün kasası sayıldı: bu gider bugünkü kasadan düşmez. Parayı <b>bugün</b> verdiyseniz tarihi bugün yapın.');
    b.innerHTML = t.join('<br>'); b.hidden = !t.length;
  }
  function saveGider() {
    const rep = q('#ks-rep') && q('#ks-rep').checked, r = G.makeGider(D(), { cat: S.cat, amt: X.pnum(val('#ks-amt')), pay: S.pay, day: val('#ks-date'), vat: +val('#ks-vat') || 0, note: val('#ks-note'), tpl: S.tpl && S.tpl.id, tym: S.tpl && S.tpl.ym, by: by() });
    if (r.err) return err(r.err); const g = save('gider', r, 'GDR'); let t = null; if (rep) t = G.addTpl(D(), g);
    X.audit('Gider kaydedildi', g.no, G.catL(D(), g.cat) + ' · ' + tl(g.amt) + ' · ' + G.PAYS[g.pay] + (t ? ' · her ay hatırlatılır' : '')); X.closeSheet(); X.changed(null);
    X.toastAct(g.no + ' kaydedildi', 'Geri al', () => { if (t) G.stopTpl(D(), t.id); voidG(g.id, 'Hemen geri alındı'); });
  }
  function voidG(id, why) { const r = G.voidGider(D(), id, why); if (r.err) return err(r.err); X.audit('Gider iptal edildi', r.rec.no, why); X.closeSheet(); X.changed(null); X.toastAct(r.rec.no + ' iptal edildi', 'Geri al', () => backG(id)); }
  function backG(id) { const r = G.unvoidGider(D(), id); if (r.err) return X.toast(r.err); X.audit('Gider iptali geri alındı', r.rec.no, ''); X.closeSheet(); X.changed(null); X.toast(r.rec.no + ' yeniden geçerli'); }
  function giderView(id) {
    const g = D().gider.find(x => x.id === id); if (!g) return;
    X.openSheet('<div class="row-h"><div class="grow"><h3>' + e(G.catL(D(), g.cat)) + '</h3><div class="row-s">' + e(g.no) + ' · ' + X.dfl.format(g.ts) + '</div></div><span class="pill ' + (g.status === 'void' ? 'off">İptal' : 'ok">Kayıtlı') + '</span></div><div class="card ks-box" style="margin-top:12px">' + line('Tutar', tl(g.amt), 'b') + (g.vat ? line('KDV %' + X.nf.format(g.vat), tl(g.amt - G.netOf(g))) + line('KDV hariç', tl(G.netOf(g))) : '') + line('Ödeme', e(G.PAYS[g.pay])) + (g.note ? line('Not', e(g.note)) : '') + (g.by ? line('Kaydeden', e(g.by)) : '') + (g.voidReason ? line('İptal nedeni', e(g.voidReason)) : '') + '</div>' +
      (g.status === 'void' ? '<div class="btn-row">' + btn('ksgback', id, 'İptali geri al') + '</div>' : voidBox('ksgvoid', id, 'Gideri iptal et', 'Yanlışsa iptal edip doğrusunu yeniden girin; kayıt silinmez.', 'Örn. yanlış tutar')) + '<div class="btn-row">' + btn('close', '', 'Kapat') + '</div>');
  }
  function dueHtml() {
    const L = G.due(D(), now(), 5); if (!L.length) return '';
    return '<h2>Aylık giderler sizi bekliyor</h2><div class="list">' + L.map(x => '<div class="row"><div class="row-h"><div class="grow"><div class="row-t">' + e(G.catL(D(), x.t.cat)) + ' · ' + tl(x.amt) + '</div><div class="row-s">' + dayL(x.day) + (x.soon ? ' · yaklaşıyor' : '') + (x.t.note ? ' · ' + e(x.t.note) : '') + '</div></div></div><div class="ks-two">' + btn('ksduego', x.t.id + '|' + x.ym, 'Kontrol et ve kaydet') + btn('ksdueskip', x.t.id + '|' + x.ym, 'Bu ay atla') + '</div></div>').join('') + '</div>';
  }

  /* ---------- Raporlar ---------- */
  const profits = n => X.profitByMonth(n);
  const ymNow = () => today().slice(0, 7), ymRange = ym => { const p = ym.split('-').map(Number); return [new Date(p[0], p[1] - 1, 1).getTime(), new Date(p[0], p[1], 1).getTime() - 1]; };
  const kpi = (l, v, bad) => '<div class="card kpi"><div class="l">' + l + '</div><div class="v num"' + (bad ? ' style="color:var(--red)"' : '') + '>' + v + '</div></div>';
  /** Teslim edilen tamirlerden kalan (KDV hariç ücret − parça maliyeti). Servis modülü yoksa undefined. */
  const SRV_NOTE = v => v ? 'Net kâr = brüt kâr + servis geliri − giderler. Servis geliri: o ay teslim edilen tamirlerin KDV hariç ücreti − takılan parçaların maliyeti; ürün satışlarına karışmaz.' : 'Net kâr = brüt kâr − giderler.';
  const srv = root.SSServis ? ym => { const p = ymRange(ym); return root.SSServis.income(D(), X.idx(), p[0], p[1]).profit; } : undefined;
  const months = rows => G.netMonths(D(), rows, srv), hasS = N => N.some(r => r.servis);
  const netTable = N => '<div class="card scroll"><table class="tbl"><thead><tr><th>Ay</th><th class="r">Brüt kâr</th>' + (hasS(N) ? '<th class="r">Servis geliri</th>' : '') + '<th class="r">Gider</th><th class="r">Net kâr</th></tr></thead><tbody>' + N.slice().reverse().map(r => '<tr><td>' + X.ymLabel(r.ym) + '</td><td class="r num">' + X.cf0.format(r.brut) + '</td>' + (hasS(N) ? '<td class="r num">' + X.cf0.format(r.servis) + '</td>' : '') + '<td class="r num">' + X.cf0.format(r.gider) + '</td><td class="r num"' + (r.net < 0 ? ' style="color:var(--red)"' : '') + '><b>' + X.cf0.format(r.net) + '</b></td></tr>').join('') + '</tbody></table></div>';
  /** Kâr / zarar ekranına eklenen ek bölüm; üstteki brüt rakamlara dokunmaz. */
  function plHtml(rows) {
    const N = months(rows), a = k => G.r2(N.reduce((s, r) => s + r[k], 0)), sv = hasS(N);
    if (!sv && !D().gider.some(g => g.status !== 'void')) return '<h2>Net kâr</h2><div class="card pad"><div class="row-s">Kira, maaş gibi giderleri yazarsanız brüt kârdan düşülmüş net kâr burada görünür.</div><div class="btn-row">' + btn('ksgider', '', 'Gider ekle') + '</div></div>';
    return '<h2>Net kâr</h2><div class="kpis">' + (sv ? kpi('Servis geliri', X.cf0.format(a('servis')), a('servis') < 0) : '') + kpi('Giderler', X.cf0.format(a('gider'))) + kpi('Net kâr', X.cf0.format(a('net')), a('net') < 0) + '</div><div style="height:10px"></div>' + netTable(N) + '<p class="row-s" style="margin:10px 2px 0">' + SRV_NOTE(sv) + ' KDV’si yazılan giderler KDV hariç düşülür. Kasa ve stok sayım farkları dahil değildir.</p>' + X.exportBar('netkar');
  }
  function report() {
    const ym = S.ym || ymNow(), d = D(), [a, b] = ymRange(ym), s = G.giderSum(d, a, b), rows = profits(12), N = months(rows), n = N.find(r => r.ym === ym) || { brut: 0, net: -s.net };
    const L = d.gider.filter(g => g.ts >= a && g.ts <= b).sort((x, y) => y.ts - x.ts), T = G.tpls(d).filter(t => !t.off), mx = Math.max(1, ...Object.values(s.cat));
    let h = '<div class="tools ks-tools"><select id="ks-ym" aria-label="Ay">' + N.slice().reverse().map(r => '<option value="' + r.ym + '"' + (r.ym === ym ? ' selected' : '') + '>' + X.ymLabel(r.ym) + '</option>').join('') + '</select>' + btn('ksgider', '', 'Gider ekle', 'primary') + '</div>' + dueHtml();
    h += '<div class="kpis" style="margin-top:12px">' + kpi('Brüt kâr', X.cf0.format(n.brut), n.brut < 0) + (n.servis ? kpi('Servis geliri', X.cf0.format(n.servis), n.servis < 0) : '') + kpi('Giderler', X.cf0.format(s.net)) + kpi('Net kâr', X.cf0.format(n.net), n.net < 0) + kpi('Giderlerin KDV’si', X.cf0.format(s.vat)) + '</div>';
    const C = Object.entries(s.cat).sort((x, y) => y[1] - x[1]);
    if (C.length) h += '<h2>Türlere göre</h2><div class="card ks-box">' + C.map(c => '<div class="ks-bar">' + line(e(G.catL(d, c[0])), tl(c[1])) + '<i style="width:' + Math.max(2, c[1] / mx * 100).toFixed(1) + '%"></i></div>').join('') + '</div>';
    h += '<h2>Giderler (' + L.length + ')</h2>' + (L.length ? '<div class="list">' + L.map(g => '<button class="row' + (g.status === 'void' ? ' off' : '') + '" data-a="ksgview" data-v="' + e(g.id) + '"><div class="row-h"><div class="grow"><div class="row-t">' + e(G.catL(d, g.cat)) + '</div><div class="row-s">' + X.dfl.format(g.ts) + ' · ' + G.PAYS[g.pay] + (g.note ? ' · ' + e(g.note) : '') + (g.status === 'void' ? ' · iptal' : '') + '</div></div><b class="num"' + (g.status === 'void' ? ' style="text-decoration:line-through"' : '') + '>' + tl(g.amt) + '</b></div></button>').join('') + '</div>' : '<div class="card empty">Bu ay gider kaydı yok.</div>');
    if (T.length) h += '<h2>Her ay hatırlatılanlar</h2><div class="list">' + T.map(t => '<div class="row"><div class="row-h"><div class="grow"><div class="row-t">' + e(G.catL(d, t.cat)) + ' · ' + tl(t.amt) + '</div><div class="row-s">her ayın ' + t.day + '. günü' + (t.note ? ' · ' + e(t.note) : '') + '</div></div>' + btn('kststop', t.id, 'Kapat', '', ' aria-label="Aylık hatırlatmayı kapat"') + '</div></div>').join('') + '</div>';
    h += '<h2>Son 12 ay</h2>' + netTable(N);
    return h + '<p class="row-s" style="margin:10px 2px 0">Mal alımını buraya yazmayın: İşlemler → Mal kabul maliyete zaten eklenir.</p>' + X.exportBar('gider');
  }
  function tblGider() {
    const ym = S.ym || ymNow(), [a, b] = ymRange(ym);
    return { title: 'Giderler — ' + X.ymLabel(ym), head: ['Tarih', 'No', 'Tür', 'Ödeme', 'Tutar', 'KDV %', 'KDV hariç', 'Not'], rows: D().gider.filter(g => g.status !== 'void' && g.ts >= a && g.ts <= b).sort((x, y) => x.ts - y.ts).map(g => [new Date(g.ts).toLocaleDateString('tr-TR'), g.no || '', G.catL(D(), g.cat), G.PAYS[g.pay], g.amt, g.vat || 0, G.netOf(g), g.note || '']), w: [60, 70, 80, 70, 60, 40, 60, 160], right: i => i >= 4 && i <= 6 };
  }
  function tblNet() { const n = X.ui.pmonths || 12; return { title: 'Net kâr — son ' + n + ' ay', head: ['Ay', 'Brüt kâr', 'Servis geliri', 'Giderler', 'Net kâr'], rows: months(profits(n)).map(r => [X.ymLabel(r.ym), r.brut, r.servis || 0, r.gider, r.net]), w: [90, 70, 70, 70, 70], right: i => i >= 1 }; }

  /* ---------- olaylar ---------- */
  /** app.js tık dağıtıcısından çağrılır; yetki ACT_PERM ile orada denetlenmiştir. İşlendiyse true. */
  function act(a, v, el) {
    if (a.slice(0, 2) !== 'ks' || !X) return false;
    const tp = () => { const p = v.split('|'); return G.due(D(), now(), 5).find(x => x.t.id === p[0] && x.ym === p[1]); };
    switch (a) {
      case 'ksset': S[el.dataset.g] = v; el.parentNode.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === el))); syncGider(); break;
      case 'ksopen': { const r = G.makeOpen(D(), { amt: X.pnum(val('#ks-open')), by: by() }); if (r.err) { err(r.err); break; } const k = save('kasa', r, 'KSA'); X.audit('Kasa başlatıldı', k.no, tl(k.amt)); X.changed(null); X.toast('Kasa başlatıldı'); break; }
      case 'kscount': countSheet(v); break;
      case 'ksstep': { const i = q('[data-den="' + v + '"]'); i.value = Math.max(0, (parseInt(i.value, 10) || 0) + +el.dataset.s) || ''; syncCount(); break; }
      case 'ksclose': doClose(v); break;
      case 'ksview': closeView(v); break;
      case 'ksshare': { const k = kasaRec(v); if (k) share(k); break; }
      case 'kscopy': { const k = kasaRec(v); if (k) X.copyText(clean(G.linesText(lines(k)))); break; }
      case 'kspdf': { const k = kasaRec(v); if (k) X.saveBlob('kasa-' + k.day + '.pdf', pdfOf(k)); break; }
      case 'ksvoid': voidRec(v, val('#ks-vr')); break;
      case 'ksmove': moveSheet(v); break;
      case 'ksmsave': saveMove(v); break;
      case 'ksrec': recView(v); break;
      case 'ksmore': S.lim += 50; X.render(); break;
      case 'ksgider': giderSheet(); break;
      case 'ksgsave': saveGider(); break;
      case 'ksgview': giderView(v); break;
      case 'ksgvoid': voidG(v, val('#ks-vr')); break;
      case 'ksgback': backG(v); break;
      case 'kscat': { const r = G.addCat(D(), val('#ks-cat')); if (r.err) { err(r.err); break; } S.cat = r.cat.id; X.persist(); q('#ks-cats').innerHTML = catPick(); q('#ks-cat').value = ''; q('.ks-new').open = false; break; }
      case 'ksduego': { const x = tp(); if (x) giderSheet({ cat: x.t.cat, amt: x.amt, pay: x.t.pay, vat: x.t.vat, note: x.t.note, day: x.day > today() ? today() : x.day, tpl: { id: x.t.id, ym: x.ym } }); break; }
      case 'ksdueskip': { const x = tp(); if (!x) break; const t = G.skipTpl(D(), x.t.id, x.ym); X.audit('Aylık gider atlandı', '', G.catL(D(), t.cat) + ' · ' + x.ym); X.changed(null); X.toastAct('Bu ay atlandı', 'Geri al', () => { t.skip = t.skip.filter(m => m !== x.ym); X.changed(null); }); break; }
      case 'kststop': { const t = G.stopTpl(D(), v); if (!t) break; const f = t.from; X.audit('Aylık hatırlatma kapatıldı', '', G.catL(D(), t.cat)); X.changed(null); X.toastAct('Artık hatırlatılmayacak', 'Geri al', () => { G.stopTpl(D(), v, f); X.changed(null); }); break; }
    }
    return true;
  }
  document.addEventListener('input', ev => { const t = ev.target; if (!t.closest) return; if (t.closest('.ks-form')) { if (q('#ks-res')) syncCount(); else syncGider(); } });
  document.addEventListener('change', ev => { if (ev.target.id === 'ks-ym') { S.ym = ev.target.value; X.render(); } });
  root.SSKasaUI = { init: x => { X = x; }, view, report, plHtml, tblGider, tblNet, act };
})(window);
