/* StokShizu — hatırlatmaların ekranları: Panel'deki "Bugün yapılacaklar", erteleme, müşteriye mesaj taslağı,
 * Ayarlar bölümü ve telefon bildirimlerinin kurulması. Hesap hatirlat.js'te (SSHatirlat). app.js init() ile bağlar.
 * Hiçbir mesaj kendiliğinden gitmez: WhatsApp / SMS taslağı açılır, kullanıcı gönderir. */
(function () {
  'use strict';
  const H = window.SSHatirlat, KEY = 'hmstock-hatirlat', SKEY = 'hmstock-hatirlat-ertele';
  let X = null, memo = { k: '', idx: null, d: null, v: null }, extra = [], snoozeFor = '', msg = null, timer = 0, sent = null;
  const $ = s => document.querySelector(s), T = () => window.SSTelefon && window.SSTelefon.native ? window.SSTelefon : null;
  const read = (k, d) => { try { const o = JSON.parse(localStorage.getItem(k)); return o && typeof o === 'object' ? o : d; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const today = () => X.C.dayKey(Date.now());
  const money = (v, cur) => new Intl.NumberFormat('tr-TR', { style: 'currency', currency: cur || 'TRY', minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(v);
  const nameOf = pid => (X.D.parties[pid] || {}).name || 'Silinmiş cari';

  /* ---------- bu cihazın ayarları ---------- */
  function dev() { const o = read(KEY, {}), s = Math.round(+o.saat); return { on: o.on === true, saat: o.saat != null && s >= 0 && s <= 23 ? s : 10, ad: o.ad === true }; }
  function setDev(p) { write(KEY, Object.assign(dev(), p)); sync(true); }
  function snoozes() {
    const o = read(SKEY, {}), k = today(), r = {}; for (const id in o) if (H.isDay(o[id]) && o[id] >= k) r[id] = o[id];
    return r;                          // günü bugün olan kalır: "ertelemesi bugün bitti" bildirimi için
  }
  function snooze(id, day) { const o = snoozes(); if (day) o[id] = day; else delete o[id]; write(SKEY, o); snoozeFor = ''; refresh(); sync(true); }

  function items() {
    const D = X.D, now = Date.now(), k = [Math.floor(now / 6e4), JSON.stringify(D.cfg.hat || 0), D.cfg.lastBackup, JSON.stringify(D.cfg.rates || 0), X.user()].join('|');
    if (memo.k === k && memo.idx === X.IDX && memo.d === D) return memo.v;
    const v = H.collect(D, X.IDX, { now, can: X.can, remote: X.remote() });
    memo = { k, idx: X.IDX, d: D, v }; return v;
  }
  const state = () => H.today(items(), Date.now(), snoozes());

  /* ---------- satırlar ---------- */
  const when = x => x.free ? H.diffDays(x.day, today()) + ' gündür açık' : x.late ? x.late + ' gün gecikti' : 'bugün';
  function asked(pid) {
    const t = +(X.D.parties[pid] || {}).remindTs; if (!(t > 0)) return '';
    const n = H.diffDays(X.C.dayKey(t), today()); return n <= 0 ? 'bugün hatırlatıldı' : n === 1 ? 'dün hatırlatıldı' : n + ' gün önce hatırlatıldı';
  }
  /** {cls, ic, t (html), s (metin), acts:[[data-a, data-v, yazı, ek, ana düğme]]} */
  function rowOf(x) {
    const it = x.it, amt = x.amt ? '<b class="num">' + X.esc(money(x.camt || x.amt, it.cur)) + '</b>' : '', cls = x.in ? '' : x.late ? 'bad' : 'warn', P = X.can;
    const link = pid => X.D.parties[pid] ? '<button class="linkbtn" data-a="cari" data-v="' + X.esc(pid) + '">' + X.esc(nameOf(pid)) + '</button>' : X.esc(nameOf(pid));
    if (it.src === 'alacak') return { cls, ic: 'hand-coins', t: link(it.pid) + ' ' + amt, s: ['bize ödeyecek', when(x), asked(it.pid)].filter(Boolean).join(' · '),
      acts: [['slip', 'tah', 'Para aldım', ' data-p="' + X.esc(it.pid) + '"', 1]].concat(P('cari') ? [['hatmsg', it.pid, 'Hatırlat']] : []) };
    if (it.src === 'borc') {
      const w = x.in ? (x.in === 1 ? 'yarın' : x.in + ' gün sonra') : when(x);
      return { cls: it.done ? '' : cls, ic: 'calendar-check', t: link(it.pid) + ' ' + amt, s: it.done ? 'bu cariye borcunuz görünmüyor; ödendiyse taksidi silin' : (it.plan ? 'taksit · ' : 'borcumuz · ') + w + (it.note ? ' · ' + it.note : ''),
        acts: [it.done ? ['planall', '', 'Plana bak'] : it.plan ? ['planpay', it.plan, 'Öde', '', 1] : ['slip', 'ode', 'Öde', ' data-p="' + X.esc(it.pid) + '"', 1]] };
    }
    if (it.src === 'cek') { const n = H.diffDays(today(), x.day); return { cls: x.late ? 'bad' : 'warn', ic: 'calendar-check', t: link(it.pid) + ' ' + amt, s: (it.al ? 'aldığımız ' : 'verdiğimiz ') + (it.senet ? 'senet' : 'çek') + ' · ' + (n > 0 ? 'vadesine ' + n + ' gün' : n === 0 ? 'vadesi bugün' : 'vadesi ' + -n + ' gün geçti'), acts: [['cekac', it.ref, 'Sonucu yaz', '', 1]] }; }
    if (it.src === 'skt') return { cls: x.late ? 'bad' : 'warn', ic: 'package', t: '<b>' + x.n + '</b> partinin tarihi ' + (x.late ? 'geçti ya da yaklaşıyor' : 'yaklaşıyor'), s: 'en yakını ' + H.fmtDay(x.day), acts: [['sktler', '', 'Gör']] };
    if (it.src === 'stok') return { cls: it.zero ? 'warn' : '', ic: 'package', t: '<b>' + it.n + '</b> ürün azaldı', s: it.zero ? it.zero + ' tanesi tükendi' : 'uyarı sınırında', acts: [['bell', '', 'Gör']] };
    if (it.src === 'siparis') return { cls, ic: 'truck', t: 'Sipariş ' + X.esc(it.no), s: [it.pid ? nameOf(it.pid) : '', x.late ? x.late + ' gün gecikti' : 'bugün bekleniyor'].filter(Boolean).join(' · '), acts: [['doc', it.ref, 'Siparişi aç']] };
    if (it.src === 'servis') return { cls, ic: 'wrench', t: 'Servis: ' + X.esc(it.name || it.no), s: nameOf(it.pid) + ' · ' + (x.late ? 'söz verilen gün ' + x.late + ' gün geçti' : 'söz verilen gün bugün'), acts: [['srvopen', it.ref, 'Servisi aç']] };
    if (it.src === 'gider') return { cls: x.late ? 'warn' : '', ic: 'money', t: X.esc(it.name) + ' ' + amt, s: 'aylık gider · ' + (x.late ? x.late + ' gün önceydi' : 'bugün'), acts: [['ksduego', it.ref, 'Gideri gir']] };
    if (it.src === 'kasa') return { cls: '', ic: 'database', t: 'Kasa sayılmadı', s: H.fmtDay(it.ref), acts: [['kscount', it.ref, 'Kasayı say']] };
    return { cls: 'warn', ic: 'cloud-arrow-up', t: it.last ? 'Son yedek <b>' + H.diffDays(it.last, today()) + '</b> gün önce' : 'Hiç yedek alınmadı', s: 'telefon kaybolursa kayıtlar da gider', acts: [['bkcode', '', 'Yedek al']] };
  }
  const btn = (a, v, l, ex, main) => '<button class="btn' + (main ? ' primary' : '') + '" data-a="' + a + '" data-v="' + X.esc(v) + '"' + (ex || '') + '>' + l + '</button>';
  function rowHtml(r, id) {
    const open = id && snoozeFor === id;
    return '<div class="kmt-r ht-r ' + r.cls + '">' + X.phI(r.ic) + '<div class="grow"><div class="ht-t">' + r.t + '</div><small>' + X.esc(r.s) + '</small></div><div class="ht-a">' +
      (open ? btn('hatsn', id, '1 gün', ' data-n="1"') + btn('hatsn', id, '1 hafta', ' data-n="7"') + btn('hatertele', '', 'Vazgeç') : r.acts.map(a => btn(a[0], a[1], a[2], a[3], a[4])).join('') + (id ? btn('hatertele', id, 'Ertele') : '')) + '</div></div>';
  }
  /** Çok müşteri gecikmişse Panel'de tek satırda toplanır; tamamı "Hepsini gör"dedir. */
  function rows() {
    const st = state(), al = st.list.filter(x => x.it.src === 'alacak'), out = []; let grouped = false;
    const list = st.list.filter(x => !(x.it.src === 'yedek' && !x.it.last && X.bkCard()));   // hiç yedek yoksa Panel'de ayrı uyarı kartı var
    for (const x of list) {
      if (x.it.src === 'alacak' && al.length > 3) {
        if (grouped) continue; grouped = true;
        out.push([{ cls: 'bad', ic: 'hand-coins', t: '<b>' + al.length + '</b> müşteri ödeyecek <b class="num">' + X.esc(money(Math.round(al.reduce((s, y) => s + y.amt, 0)))) + '</b>', s: 'vadesi gelen ve geciken', acts: [['hatall', '', 'Listeyi aç', '', 1]].concat(X.can('cari') ? [['hatsira', '', 'Sırayla hatırlat']] : []) }, '']);
      } else out.push([rowOf(x), x.it.id]);
    }
    if (st.soon.length && !st.list.some(x => x.it.src === 'borc')) out.push([rowOf(st.soon[0]), '']);
    return { out, st };
  }
  /** extras: app.js'in öteki işleri (hedef, hikâye, ters kayıt): {cls, ic, t, s, a, v, l}. */
  function listHtml(extras) {
    if (extras) extra = extras;
    const { out, st } = rows(), all = out.map(r => rowHtml(r[0], r[1])).concat(extra.map(e => rowHtml({ cls: e.cls, ic: e.ic, t: e.t, s: e.s, acts: e.a ? [[e.a, e.v, e.l, '', e.cls === 'bad']] : [] })));
    const more = all.length > 5 || st.later.length || st.list.length > out.length;
    return '<div class="kmt-tt">Bugün yapılacaklar</div>' + (all.length ? all.slice(0, 5).join('') :
      '<div class="kmt-r ok kmt-rahat">' + (window.SSArt ? window.SSArt.status('rahat', 'Bekleyen iş yok') : X.phI('check-circle')) + '<div class="grow">Bekleyen iş yok<small>keyfinize bakın</small></div></div>') +
      (more ? '<button class="btn block ht-more" data-a="hatall">Hepsini gör' + (st.later.length ? ' (' + st.later.length + ' ertelenmiş)' : '') + '</button>' : '');
  }
  const EMPTY = '<div class="hint">Bekleyen iş yok.</div>';
  function allHtml() {
    const st = state(), over = st.list.filter(x => x.it.src === 'alacak').length;
    return '<h3>Bekleyen işler</h3>' + (over > 1 && X.can('cari') ? '<div class="btn-row">' + btn('hatsira', '', 'Müşterilere sırayla hatırlat (' + over + ')') + '</div>' : '') +
      (st.list.length ? st.list.map(x => rowHtml(rowOf(x), x.it.id)).join('') : EMPTY) +
      (st.soon.length ? '<h2>Yaklaşan ödemeler</h2>' + st.soon.map(x => rowHtml(rowOf(x), '')).join('') : '') +
      (st.later.length ? '<h2>Ertelenenler</h2>' + st.later.map(x => { const r = rowOf(x); r.cls = ''; r.s = H.fmtDay(snoozes()[x.it.id]) + ' günü yeniden görünür'; r.acts = [['hatgeri', x.it.id, 'Şimdi göster']]; return rowHtml(r, ''); }).join('') : '') +
      '<div class="btn-row"><button class="btn" data-a="close">Kapat</button></div>';
  }
  /** Sayfa baştan çizilmeden yalnız liste tazelenir. */
  function refresh() {
    const a = $('#hatList'); if (a) { const h = listHtml(); if (a._h !== h) { a.innerHTML = h; a._h = h; } }
    const b = $('#hatAll'); if (b) b.innerHTML = allHtml();
  }

  /* ---------- müşteriye mesaj ---------- */
  function msgText(pid, ton) {
    const D = X.D, S = H.settings(D), it = items().find(i => i.id === 'alacak:' + pid), x = it && H.at(it, today());
    if (!x) return X.oldText(pid);     // vadesi gelmiş borç yok: bakiye bilgisi
    return H.message(H.tplOf(S, ton), { ad: nameOf(pid), tutar: money(x.camt || x.amt, it.cur), vade: H.vadeText(x), magaza: D.cfg.company || '' });
  }
  function openMsg(list) {
    if (!X.can('cari')) { X.toast(X.noPerm()); return; }
    list = list.filter(p => X.D.parties[p]); if (!list.length) { X.toast('Hatırlatılacak müşteri yok.'); return; }
    msg = { list, i: 0, ton: H.settings(X.D).ton }; drawMsg();
  }
  function links(text) {
    const pid = msg.list[msg.i], ph = H.waPhone(X.D.parties[pid].phone), w = $('#hat-wa'), s = $('#hat-sms');
    if (ph && w && s) { w.href = 'https://wa.me/' + ph + '?text=' + encodeURIComponent(text); s.href = 'sms:+' + ph + '?body=' + encodeURIComponent(text); }
  }
  function drawMsg() {
    const pid = msg.list[msg.i], p = X.D.parties[pid], n = msg.list.length, ph = H.waPhone(p.phone), t = +p.remindTs, HOW = { wa: 'WhatsApp', sms: 'SMS', kopya: 'kopyalandı' };
    X.openSheet('<h3>' + X.esc(p.name) + '</h3><div class="row-s">' + (n > 1 ? (msg.i + 1) + ' / ' + n + ' · ' : '') + (p.phone ? X.esc(p.phone) : 'telefon kayıtlı değil') + '</div>' +
      '<div class="hint" id="hat-last">' + (t > 0 ? 'Son taslak: ' + X.dtl.format(t) + (HOW[p.remindBy] ? ' (' + HOW[p.remindBy] + ')' : '') : 'Bu müşteriye buradan daha önce hatırlatma hazırlanmadı.') + '</div>' +
      '<div class="chips ht-ton" role="group" aria-label="Mesajın dili">' + Object.keys(H.TONES).map(k => '<button class="chip" data-a="hatton" data-v="' + k + '" aria-pressed="' + (msg.ton === k) + '">' + H.TONES[k].l + '</button>').join('') + '</div>' +
      '<div class="form ht-form"><label>Mesaj<textarea id="hat-text" rows="6">' + X.esc(msgText(pid, msg.ton)) + '</textarea></label></div>' +
      (ph ? '<div class="btn-row"><a class="btn primary" id="hat-wa" target="_blank" rel="noopener noreferrer">WhatsApp’ta aç</a><a class="btn" id="hat-sms">SMS olarak aç</a></div>' :
        '<div class="hint">' + (p.phone ? 'Telefon numarası tanınmadı; ülke koduyla yazın (örn. +90 532 …).' : 'WhatsApp ve SMS için telefon numarası ekleyin.') + '</div>') +
      '<div class="btn-row">' + btn('hatkopya', '', 'Metni kopyala') + (ph ? '' : btn('partyedit', pid, 'Numara ekle')) + '</div>' +
      '<div class="row-s">Mesaj hazır açılır, siz gönderirsiniz.</div>' +
      '<div class="btn-row">' + (n > 1 && msg.i ? btn('hatgit', '-1', 'Önceki') : '') + (msg.i < n - 1 ? btn('hatgit', '1', 'Sonraki müşteri') : '') + btn('close', '', n > 1 ? 'Bitir' : 'Kapat') + '</div>');
    links($('#hat-text').value);
  }
  /** Taslağın açıldığı an yazılır; gönderilip gönderilmediğini program bilemez. */
  function mark(how) {
    const p = X.D.parties[msg.list[msg.i]]; if (!p) return;
    const again = p.remindBy === how && Date.now() - p.remindTs < 6e4; p.remindTs = Date.now(); p.remindBy = how;
    if (!again) X.audit('Ödeme hatırlatma taslağı', p.id, p.name + ' · ' + { wa: 'WhatsApp', sms: 'SMS', kopya: 'kopyalandı' }[how]);
    X.persist(); refresh(); const e = $('#hat-last'); if (e) e.textContent = 'Son taslak: ' + X.dtl.format(p.remindTs);
  }

  /* ---------- ayarlar ---------- */
  function settingsHtml() {
    const S = H.settings(X.D), d = dev(), t = T();
    const sw = (id, on, b, s) => '<label class="sx-sw"><span><b>' + b + '</b><small>' + s + '</small></span><span class="switch-wrap"><input type="checkbox" role="switch" id="' + id + '"' + (on ? ' checked' : '') + '><i></i></span></label>';
    const st = t ? t.notifyState() : '';
    return '<div class="card form sx-card"><b>Neler hatırlatılsın</b><div class="sx-sws">' + Object.keys(H.SRC).map(k => sw('hat-src-' + k, S[k], H.SRC[k].l, H.SRC[k].d)).join('') + '</div>' +
      '<label>Yedek kaç günde bir hatırlatılsın<select id="hat-gun">' + [...new Set([1, 3, 7, 14, 30, S.gun])].sort((a, b) => a - b).map(n => '<option value="' + n + '"' + (n === S.gun ? ' selected' : '') + '>' + n + ' gün</option>').join('') + '</select></label></div>' +
      '<div class="card form sx-card"><b>Telefon bildirimi</b>' + (t ? '<div class="sx-sws">' + sw('hat-on', d.on, 'Bildirim gönder', 'Günde en fazla bir kez; o gün iş yoksa bildirim gelmez.') + sw('hat-ad', d.ad, 'Bildirimde ad ve tutar göster', 'Açıkken müşteri adı ve tutar kilit ekranında görünebilir.') + '</div>' +
        '<label>Saat<select id="hat-saat">' + Array.from({ length: 24 }, (_, i) => '<option value="' + i + '"' + (i === d.saat ? ' selected' : '') + '>' + String(i).padStart(2, '0') + ':00</option>').join('') + '</select></label>' +
        (d.on && st === 'denied' ? '<div class="err">Telefon bildirimlere izin vermiyor. Telefonun Ayarlar → Uygulamalar → StokShizu → Bildirimler bölümünden açın.</div>' : '') +
        '<div class="hint">Önümüzdeki 14 gün için kurulur; uygulamayı açtıkça yenilenir. Geciken işler pazartesileri yeniden bildirilir.</div>' :
        '<div class="hint">Telefon bildirimi için StokShizu APK’sı gerekir. Burada hatırlatmalar yalnız Panel’deki “Bugün yapılacaklar” listesinde görünür.</div>') + '</div>' +
      '<div class="card form sx-card"><b>Müşteriye mesaj</b><label>İlk açılan mesaj dili<select id="hat-ton">' + Object.keys(H.TONES).map(k => '<option value="' + k + '"' + (S.ton === k ? ' selected' : '') + '>' + H.TONES[k].l + '</option>').join('') + '</select></label>' +
      Object.keys(H.TONES).map(k => '<label>' + H.TONES[k].l + ' mesaj<textarea rows="4" maxlength="600" id="hat-tpl-' + k + '">' + X.esc(H.tplOf(S, k)) + '</textarea></label>').join('') +
      '<div class="hint">{ad}, {tutar}, {vade} ve {magaza} yerine müşterinin bilgileri yazılır.</div><div class="btn-row">' + btn('hattplkaydet', '', 'Mesajları kaydet', '', 1) + btn('hattplilk', '', 'İlk metinlere dön') + '</div></div>';
  }
  /** Yalnız ilk hâlinden farklı olan ayar saklanır. */
  function setCfg(p) { X.D.cfg.hat = Object.assign({}, X.D.cfg.hat, p); X.persist(); refresh(); }

  /* ---------- telefon ---------- */
  /** Bildirimleri güncel veriye göre baştan kurar. Aynı liste ikinci kez gönderilmez. */
  function sync(now) { clearTimeout(timer); if (now) push(); else timer = setTimeout(push, 1200); }
  function push() {
    clearTimeout(timer); if (!X || !X.ready) return;        // veri yüklenmeden kurulu bildirimler silinmez
    refresh();
    const t = T(); if (!t) return;
    const d = dev(), tab = X.canTab('home') ? 'home' : 'cari', l = d.on ? H.schedule(items(), { now: Date.now(), hour: d.saat, snooze: snoozes(), detail: d.ad, name: nameOf, money, tab }) : [], j = JSON.stringify(l);
    if (j !== sent && t.setReminders(l) !== false) sent = j;
  }

  /* ---------- olaylar ---------- */
  document.addEventListener('click', async e => {
    const el = e.target.closest('[data-a^="hat"],#hat-wa,#hat-sms'); if (!el || !X) return;
    if (el.id) { links($('#hat-text').value); mark(el.id === 'hat-wa' ? 'wa' : 'sms'); return; }
    const a = el.dataset.a, v = el.dataset.v || '';
    if (a === 'hatertele') { snoozeFor = v; refresh(); const n = document.querySelector((el.closest && $('#hatAll') ? '#hatAll' : '#hatList') + ' [data-a="hatsn"]'); if (n) n.focus({ preventScroll: true }); }
    else if (a === 'hatsn') { const day = H.addDays(today(), +el.dataset.n); snooze(v, day); X.toastAct(H.fmtDay(day) + ' gününe ertelendi', 'Geri al', () => { snooze(v, ''); X.toast('Yeniden listede'); }); }
    else if (a === 'hatgeri') snooze(v, '');
    else if (a === 'hatall') { snoozeFor = ''; X.openSheet('<div id="hatAll">' + allHtml() + '</div>'); }
    else if (a === 'hatmsg') openMsg([v]);
    else if (a === 'hatsira') openMsg(state().list.filter(x => x.it.src === 'alacak').map(x => x.it.pid));
    else if (a === 'hatton' && msg) { msg.ton = v; drawMsg(); }
    else if (a === 'hatgit' && msg) { msg.i = Math.max(0, Math.min(msg.list.length - 1, msg.i + +v)); drawMsg(); }
    else if (a === 'hatkopya' && msg) { if (await X.copyText($('#hat-text').value)) mark('kopya'); }
    else if (a === 'hattplkaydet' || a === 'hattplilk') {
      if (!X.can('ayarlar')) { X.toast(X.noPerm()); return; }
      const tpl = {}; if (a === 'hattplkaydet') for (const k in H.TONES) { const t = $('#hat-tpl-' + k).value.trim(); if (t && t !== H.TONES[k].t) tpl[k] = t; }
      setCfg({ tpl }); for (const k in H.TONES) $('#hat-tpl-' + k).value = tpl[k] || H.TONES[k].t;
      X.toast(a === 'hattplilk' ? 'İlk metinlere dönüldü' : 'Mesajlar kaydedildi');
    }
  });
  document.addEventListener('input', e => { if (e.target.id === 'hat-text') links(e.target.value); });
  document.addEventListener('change', async e => {
    const t = e.target, id = t.id || ''; if (id.slice(0, 4) !== 'hat-' || !X) return;
    if (id === 'hat-on') {
      const ok = t.checked && T() ? await T().askNotify() : '';
      setDev({ on: t.checked }); X.toast(!t.checked ? 'Telefon bildirimi kapalı' : ok === 'denied' ? 'Telefon bildirime izin vermedi' : 'Telefon bildirimi açık'); X.render(); return;
    }
    if (id === 'hat-ad') { setDev({ ad: t.checked }); X.toast(t.checked ? 'Bildirimde ad ve tutar görünecek' : 'Bildirimde ad ve tutar yok'); return; }
    if (id === 'hat-saat') { setDev({ saat: +t.value }); X.toast('Bildirim saati ' + String(t.value).padStart(2, '0') + ':00'); return; }
    if (!X.can('ayarlar')) return;
    if (id.slice(0, 8) === 'hat-src-') setCfg({ [id.slice(8)]: t.checked });
    else if (id === 'hat-gun') setCfg({ gun: +t.value });
    else if (id === 'hat-ton') setCfg({ ton: t.value });
    else return;
    X.toast('Kaydedildi');
  });
  // Uygulama gece açık kalıp sabah öne gelirse liste ve bildirimler yeni güne göre kurulur.
  document.addEventListener('visibilitychange', () => sync(true));
  window.addEventListener('shizu-pause', () => sync(true));

  window.SSHatirlatUI = { init(x) { X = x; }, listHtml, settingsHtml, sync, openMsg, items, state };
})();
