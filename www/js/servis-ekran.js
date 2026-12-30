/* StokShizu — servis takibi ekranları (iş kuralları js/servis.js). app.js açılışta init(ctx) ile kendi yardımcılarını verir;
 * bütün düğmeler data-a="srv…" ile başlar ve act() içinde işlenir. */
(function (root) {
  'use strict';
  const S = root.SSServis, K = root.SSCari, C = root.SSCore;
  let X = null;                       // app.js'ten gelen yardımcılar (D ve IDX her zaman günceldir)
  const ui = { f: 'acik', st: '', q: '', lim: 40, id: '' };
  let F = null;                       // açık form taslağı (pencere yanlışlıkla kapanırsa durur)
  let P = null;                       // eklenen parça taslağı
  const $ = s => document.querySelector(s), val = s => { const e = $(s); return e ? String(e.value).trim() : ''; };
  const W = () => SSSektor.srv(X.D);   // servise gelen şeyin adı: ürün, cihaz, alet
  const D = () => X.D, I = () => X.IDX, esc = s => X.esc(s), money = n => X.cf2.format(n);
  const day = t => new Date(t).toLocaleDateString('tr-TR', Object.assign({ day: 'numeric', month: 'long' }, new Date(t).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }));
  const full = t => new Date(t).toLocaleDateString('tr-TR');
  const by = () => X.userName() || undefined;
  const PILL = { kabul: 'srv-k', onay: 'srv-o', tamir: 'srv-t', hazir: 'srv-h', teslim: 'off', iade: 'off' };
  const pill = st => '<span class="pill ' + PILL[st] + '">' + S.ST[st] + '</span>';
  const btn = (a, v, t, cls, ic) => '<button type="button" class="btn' + (cls ? ' ' + cls : '') + '" data-a="' + a + '" data-v="' + esc(v) + '">' + (ic ? X.phI(ic) + ' ' : '') + t + '</button>';
  const opt = '<span class="opt">isteğe bağlı</span>';
  const say = m => { const e = $('#srv-err'); if (e) { e.textContent = m; e.hidden = false; e.scrollIntoView({ block: 'nearest' }); } else X.toast(m, 5000); };
  const PAYL = { nakit: 'Nakit', kart: 'Kart', havale: 'Havale', acik: 'Veresiye' };
  const payBtns = (name, keys, on) => '<input type="hidden" id="' + name + '" value="' + on + '"><div class="paysel srv-pay">' + keys.map(m => '<button type="button" data-a="srvpm" data-v="' + m + '" data-for="' + name + '" aria-pressed="' + (m === on) + '">' + (PAYL[m] || 'Hesabında kalsın') + '</button>').join('') + '</div>';

  /* ---------- Liste ---------- */
  function row(r) {
    const p = D().parties[r.party] || {}, late = S.lateDays(r, Date.now()), m = S.money(D(), I(), r);
    const when = r.st === 'teslim' || r.st === 'iade' ? (r.dlv ? day(r.dlv.ts) : '') : late ? '<b class="overdue">' + late + ' gün gecikti</b>' : r.due ? day(r.due) + ' için söz verildi' : 'gün verilmedi';
    return '<button class="row srv-row' + (late ? ' late' : '') + '" data-a="srvopen" data-v="' + esc(r.id) + '"><div class="row-h"><div class="grow"><div class="row-t">' + esc(S.watchName(r)) + '</div><div class="row-s">' + esc(p.name) + ' · ' + esc(r.no) + '</div><div class="row-s srv-c">' + esc(r.complaint) + '</div><div class="row-s">' + when + '</div></div>' +
      '<div class="qty">' + pill(r.st) + (r.warr ? '<div class="row-s">garanti</div>' : m.total || m.rest ? '<div class="num srv-amt">' + money(r.st === 'teslim' && m.rest ? m.rest : m.total) + '</div>' + (r.st === 'teslim' && m.rest ? '<div class="row-s">kalan borç</div>' : '') : '') + '</div></div></button>';
  }
  function listHtml() {
    const L = S.list(D(), { f: ui.st || ui.f, q: ui.q });
    if (!L.length) return '<div class="card empty">' + (ui.q ? 'Aramaya uyan servis kaydı yok.' : (D().servis || []).length ? 'Bu filtreye uyan servis kaydı yok.' : 'Tamire gelen ilk ' + W().i + ' “' + W().Ad + ' teslim al” ile kaydedin.') + '</div>';
    return '<div class="list">' + L.slice(0, ui.lim).map(row).join('') + '</div>' + (L.length > ui.lim ? '<button class="btn block more" data-a="srvmore">Daha fazla göster</button>' : '');
  }
  function view() {
    const n = S.counts(D()), d = new Date(), inc = S.income(D(), I(), new Date(d.getFullYear(), d.getMonth(), 1).getTime(), Date.now());
    const chip = (k, l) => '<button class="chip" data-a="srvf" data-v="' + k + '" aria-pressed="' + (!ui.st && ui.f === k) + '">' + l + ' ' + n[k] + '</button>';
    return '<button class="btn primary block srv-new" data-a="srvnew">' + X.phI('wrench') + ' ' + W().Ad + ' teslim al</button>' +
      '<div class="chips srv-chips">' + chip('acik', 'Açık') + chip('geciken', 'Geciken') + chip('biten', 'Biten') + chip('hepsi', 'Hepsi') + '</div>' +
      '<div class="srv-find"><input type="search" id="srv-q" value="' + esc(ui.q) + '" placeholder="Müşteri, ' + W().ad + ', seri no" aria-label="Müşteri, ' + W().ad + ', seri ya da servis no ara" autocomplete="off">' +
      '<select id="srv-st" aria-label="Durum"><option value="">Her durum</option>' + Object.keys(S.ST).map(k => '<option value="' + k + '"' + (ui.st === k ? ' selected' : '') + '>' + S.ST[k] + ' (' + n[k] + ')</option>').join('') + '</select></div>' +
      '<div id="srv-list">' + listHtml() + '</div>' +
      (X.can('rapor') && inc.n ? '<p class="row-s srv-sum">Bu ay teslim edilen: <b>' + inc.n + '</b> · servis geliri <b>' + money(inc.fee) + '</b> · parça maliyeti <b>' + money(inc.cost) + '</b>. Servis geliri ürün satış raporlarına karışmaz.</p>' : '');
  }
  const refreshList = () => { const e = $('#srv-list'); if (e) e.innerHTML = listHtml(); };
  /** Panel kartı: yalnız açık tamir varken. */
  function card() {
    const n = S.counts(D()); if (!n.acik) return '';
    const L = S.list(D(), {}).slice(0, 3);
    return '<div class="card panel s6 srv-card"><div class="panel-h"><h4>Serviste ' + n.acik + ' ' + W().ad + '</h4>' + btn('srvgo', '', 'Hepsini gör') + '</div><div class="row-s">' + [n.geciken ? '<b class="overdue">' + n.geciken + ' geciken</b>' : '', n.hazir ? n.hazir + ' hazır, müşteri bekleniyor' : '', n.onay ? n.onay + ' onay bekliyor' : ''].filter(Boolean).join(' · ') + '</div><div class="list">' + L.map(row).join('') + '</div></div>';
  }

  /* ---------- Teslim alma formu ---------- */
  const blank = () => ({ id: '', party: '', cname: '', cphone: '', brand: '', model: '', serial: '', complaint: '', cond: '', photos: [], due: '', est: '', warr: false });
  const custs = () => Object.values(D().parties).filter(p => p.kind === 'cus').sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  function photosHtml() {
    return F.photos.map((id, i) => '<div class="fph">' + X.phImg(id) + '<button type="button" class="fph-x" data-a="srvphdel" data-v="' + i + '" aria-label="Fotoğrafı çıkar">×</button></div>').join('') +
      '<label class="fph-add">' + X.phI('plus-circle') + '<span>Kamera</span><input type="file" id="srv-cam" accept="image/*" capture="environment" hidden></label><label class="fph-add">' + X.phI('folder-open') + '<span>Galeri</span><input type="file" id="srv-gal" accept="image/*" multiple hidden></label>';
  }
  function serialHint() {
    const h = S.lookupSerial(D(), I(), F.serial);
    if (!F.serial) return 'Seri no yazılırsa ' + W().in + ' bizden alınıp alınmadığı ve garantisi bulunur.';
    if (!h) return 'Bu seri no kayıtlarımızda yok.';
    if (!h.sold) return h.inStock ? 'Bu ' + W().ad + ' şu an <b>stokta</b> görünüyor.' : 'Bu seri bizde kayıtlı ama satışı bulunamadı.';
    return '<b>Bizden alındı:</b> ' + full(h.saleTs) + (h.saleNo ? ' · ' + esc(h.saleNo) : '') + '. ' + (h.warrEnd ? (h.under ? 'Garanti ' + full(h.warrEnd) + ' gününe kadar sürüyor.' : 'Garanti ' + full(h.warrEnd) + ' günü bitti.') : 'Ürün kartında garanti süresi yazılı değil.');
  }
  function custHint() {
    if (F.party) { const b = (K.balances(D())[F.party] || { bal: 0 }).bal; return Math.abs(b) > .004 ? (b > 0 ? 'Eski borcu: ' : 'Bizden alacağı: ') + money(Math.abs(b)) : 'Kayıtlı müşteri.'; }
    const ex = X.custByPhone(F.cphone); return ex ? 'Bu telefon kayıtlı: <b>' + esc(ex.name) + '</b>. Kayıt ona açılır.' : 'Yeni müşteri kartı açılır.';
  }
  function form() {
    const t = (id, k, l, ph, extra) => '<label><span>' + l + '</span><input type="text" id="' + id + '" data-srv="' + k + '" value="' + esc(F[k]) + '"' + (ph ? ' placeholder="' + ph + '"' : '') + ' autocomplete="off"' + (extra || '') + '></label>';
    X.openSheet('<div class="srv"><h3>' + (F.id ? 'Servis kaydını düzenle' : W().Ad + ' teslim al') + '</h3><div class="form srv-form">' +
      (F.id ? '<div class="hint">Müşteri: <b>' + esc(X.partyName(F.party)) + '</b></div>' :
        '<label>Müşteri<select id="srv-party" data-srv="party"><option value="">Yeni müşteri</option>' + custs().map(p => '<option value="' + esc(p.id) + '"' + (p.id === F.party ? ' selected' : '') + '>' + esc(p.name) + (p.phone ? ' · ' + esc(p.phone) : '') + '</option>').join('') + '</select></label>' +
        '<div class="two" id="srv-newc"' + (F.party ? ' hidden' : '') + '>' + t('srv-cname', 'cname', 'Ad soyad') + '<label><span>Telefon</span><input type="tel" id="srv-cphone" data-srv="cphone" value="' + esc(F.cphone) + '" placeholder="05xx xxx xx xx" autocomplete="off"></label></div><div class="hint" id="srv-ch">' + custHint() + '</div>') +
      t('srv-serial', 'serial', 'Seri no ' + opt) + '<div class="hint" id="srv-sh">' + serialHint() + '</div>' +
      '<div class="two">' + t('srv-brand', 'brand', 'Marka') + t('srv-model', 'model', 'Model') + '</div>' +
      '<label class="srv-check"><input type="checkbox" id="srv-warr" data-srv="warr"' + (F.warr ? ' checked' : '') + '><span>Garanti kapsamında, ücret alınmayacak</span></label>' +
      '<label><span>Şikâyet</span><textarea id="srv-complaint" data-srv="complaint" rows="2" maxlength="500" placeholder="' + W().sik + '">' + esc(F.complaint) + '</textarea></label>' +
      '<label><span>' + W().In + ' durumu ' + opt + '</span><textarea id="srv-cond" data-srv="cond" rows="2" maxlength="500" placeholder="' + W().dur + '">' + esc(F.cond) + '</textarea></label>' +
      '<div><span class="row-s">Fotoğraflar ' + opt + '</span><div class="fphs" id="srv-phs">' + photosHtml() + '</div></div>' +
      '<div class="two"><label><span>Söz verilen gün</span><input type="date" id="srv-due" data-srv="due" value="' + esc(F.due) + '"></label><label id="srv-estw"' + (F.warr ? ' hidden' : '') + '><span>Tahmini ücret (₺)</span><input type="text" inputmode="decimal" id="srv-est" data-srv="est" value="' + esc(F.est) + '" placeholder="0,00" autocomplete="off"></label></div>' +
      '<div class="err" id="srv-err" role="alert" hidden></div><div class="btn-row">' + btn('srvsave', '', F.id ? 'Değişikliği kaydet' : 'Servis kaydını aç', 'primary') + btn('srvdrop', '', 'Vazgeç') + '</div></div></div>');
  }
  /** Seri no bulununca boş alanlar satış kaydından dolar. */
  function applySerial() {
    const h = S.lookupSerial(D(), I(), F.serial), put = (k, id, v) => { if (v && !F[k]) { F[k] = v; const e = $(id); if (e) e.value = v; } };
    if (h) { put('brand', '#srv-brand', h.brand); put('model', '#srv-model', h.model); if (!F.id && !F.cname && !F.cphone && h.party && (D().parties[h.party] || {}).kind === 'cus') { put('party', '#srv-party', h.party); syncCust(); } }
    if (!F.warrSet) { F.warr = !!(h && h.under); const c = $('#srv-warr'); if (c) c.checked = F.warr; const w = $('#srv-estw'); if (w) w.hidden = F.warr; }
    const e = $('#srv-sh'); if (e) e.innerHTML = serialHint();
  }
  function syncCust() { const w = $('#srv-newc'); if (w) w.hidden = !!F.party; const h = $('#srv-ch'); if (h) h.innerHTML = custHint(); }
  function saveForm() {
    const est = F.est === '' ? null : X.pnum(F.est); if (est != null && !(est >= 0)) return say('Tahmini ücret için sayı yazın.');
    const o = { party: F.party, brand: F.brand, model: F.model, serial: F.serial, warr: F.warr, complaint: F.complaint, cond: F.cond, photos: F.photos, due: F.due ? X.dayBounds(F.due)[0] + 12 * 36e5 : null, est: F.warr ? null : est, by: by() };
    if (F.id) {
      const r = S.find(D(), F.id); if (!r) return say('Kayıt bulunamadı.');
      const gone = r.photos.filter(id => !F.photos.includes(id)), x = S.edit(D(), I(), r, o); if (x.err) return say(x.err);
      gone.forEach(dropPhoto); X.audit('Servis kaydı düzenlendi', r.no, S.watchName(r)); F = null; X.changed(null); detail(r.id); X.toast('Değişiklik kaydedildi'); return;
    }
    let np = null;
    if (!o.party) {
      const name = F.cname.trim(), key = X.phoneKey(F.cphone), ex = key.length >= 10 ? X.custByPhone(F.cphone) : null;
      if (ex) o.party = ex.id;
      else {
        if (!name) return say('Müşteriyi seçin ya da adını yazın.');
        if (key.length < 10) return say('Telefon en az 10 hane olmalı (örn. 0532 123 45 67). ' + W().Ad + ' hazır olunca bu numaraya haber verilir.');
        np = { id: 'P' + C.uid(), kind: 'cus', name, phone: F.cphone.trim(), email: '', taxNo: '', note: '' }; o.party = np.id; D().parties[np.id] = np;
      }
    }
    const x = S.create(D(), I(), o);
    if (x.err) { if (np) delete D().parties[np.id]; return say(x.err); }
    if (np) X.audit('Cari eklendi', np.id, np.name);
    X.audit('Servis kaydı açıldı', x.rec.no, X.partyName(x.rec.party) + ' · ' + S.watchName(x.rec)); F = null; X.changed(null); detail(x.rec.id); X.toast(x.rec.no + ' açıldı');
  }
  const dropPhoto = id => { if (root.SSPhoto) SSPhoto.remove(id).catch(() => { }); };
  function dropForm() { if (F) { const r = F.id && S.find(D(), F.id), keep = r ? r.photos : []; F.photos.concat(F.gone || []).filter(id => !keep.includes(id)).forEach(dropPhoto); } const id = F && F.id; F = null; if (id) detail(id); else X.closeSheet(); }

  /* ---------- Kayıt ---------- */
  function detail(id) {
    const r = S.find(D(), id); if (!r) return; ui.id = id;
    const p = D().parties[r.party] || {}, m = S.money(D(), I(), r), open = S.isOpen(r), late = S.lateDays(r, Date.now()), kv = (k, v) => (v ? '<dt>' + k + '</dt><dd>' + v + '</dd>' : '');
    let h = '<div class="srv"><div class="row-h"><div class="grow"><h3>' + esc(S.watchName(r)) + '</h3><div class="row-s">' + esc(r.no) + ' · ' + full(r.ts) + '</div></div>' + pill(r.st) + '</div>';
    if (late) h += '<div class="err srv-late">Söz verilen gün ' + late + ' gün geçti.</div>';
    if (open) {
      h += '<div class="srv-steps" role="group" aria-label="Durum">' + S.OPEN.map(k => '<button type="button" class="chip" data-a="srvst" data-v="' + k + '" aria-pressed="' + (r.st === k) + '">' + S.ST[k] + '</button>').join('') + '</div>' +
        '<div class="btn-row">' + (r.st === 'hazir' ? btn('srvmsg', id, 'Hazır mesajını hazırla', '', 'chat-text') : '') + btn('srvdlv', id, W().I + ' teslim et', r.st === 'hazir' ? 'primary' : '', 'handshake') + '</div>';
    } else h += (r.st === 'teslim' && m.rest > 0 ? '<div class="btn-row">' + btn('srvpay', id, 'Kalan ' + money(m.rest) + ' ödemesini al', 'primary', 'hand-coins') + '</div>' : '');
    h += '<dl class="card kv">' + kv('Müşteri', X.canTab('cari') ? '<button class="linkbtn" data-a="cari" data-v="' + esc(r.party) + '">' + esc(p.name) + '</button>' : esc(p.name)) + kv('Telefon', esc(p.phone)) + kv('Seri no', esc(r.w.serial)) + kv('Bizden alındı', r.w.saleTs && full(r.w.saleTs)) +
      kv('Garanti', (r.warr ? 'Kapsamda, ücretsiz' : 'Kapsam dışı') + (r.w.warrEnd ? '<div class="row-s">bitiş ' + full(r.w.warrEnd) + '</div>' : '')) + kv('Söz verilen gün', r.due && full(r.due)) + '</dl>' +
      '<div class="card pad srv-txt"><b>Şikâyet</b><p>' + esc(r.complaint) + '</p>' + (r.cond ? '<b>' + W().In + ' durumu</b><p>' + esc(r.cond) + '</p>' : '') + '</div>';
    if (r.photos.length) h += '<div class="fphs">' + r.photos.map(x => '<button type="button" class="fph srv-ph" data-a="srvph" data-v="' + esc(x) + '" aria-label="Fotoğrafı büyüt">' + X.phImg(x) + '</button>').join('') + '</div>';
    h += '<h2>Kullanılan parçalar</h2>' + (r.parts.length ? '<div class="list">' + r.parts.map(q => { const live = S.partLive(I(), q); return '<div class="row' + (live ? '' : ' srv-void') + '"><div class="row-h"><div class="grow"><div class="row-t">' + esc(X.itemLabel(q.sku)) + '</div><div class="row-s">' + X.fq(q.q) + ' adet' + (q.sn ? ' · seri ' + esc(q.sn.join(', ')) : '') + (live ? r.warr ? ' · ücretsiz' : ' · ' + money(q.q * q.price) : ' · stoğa döndü') + '</div></div>' + (live && open ? btn('srvpback', q.id, 'Stoğa geri koy') : '') + '</div></div>'; }).join('') + '</div>' : '<div class="row-s">Henüz parça kullanılmadı.</div>');
    if (open && X.can('islem.depo')) h += '<div class="btn-row">' + btn('srvpart', id, 'Stoktan parça kullan', '', 'package') + '</div>';
    h += '<h2>Ücret</h2><dl class="card kv">' + (r.warr && !m.billed ? kv('Toplam', 'Garanti, ücretsiz') : (open || r.st === 'teslim' ? kv(r.labour == null ? 'İşçilik (tahmini)' : 'İşçilik', money(m.labour)) + kv('Parçalar', money(m.parts)) + kv(open ? 'Toplam (tahmini)' : 'Toplam', '<b>' + money(m.total) + '</b>') : kv('Toplam', 'Ücret alınmadı'))) + kv('Alınan', m.paid ? money(m.paid) : '') + (m.rest > 0 ? kv('Kalan', '<b>' + money(m.rest) + '</b>') : '') + (m.over > 0 ? kv('Müşterinin hesabında kalan', money(m.over)) : '') + '</dl>';
    if (r.st === 'teslim' && !r.warr && m.total === 0 && r.bills.length) h += '<div class="hint">Bu servisin ücret fişi Cari ekranından iptal edilmiş.</div>';
    h += '<div class="btn-row">' + (open && !r.warr ? btn('srvpay', id, 'Kapora al', '', 'hand-coins') : '') + btn('srvpdf', id, 'Teslim fişi (PDF)', '', 'file-pdf') + btn('srvtxt', id, 'Fişi yazı olarak kopyala', '', 'copy') + (open ? btn('srvedit', id, 'Bilgileri düzelt', '', 'pencil-simple') : '') + '</div>' +
      '<h2>Geçmiş</h2><ol class="srv-hist">' + r.hist.slice().reverse().map(x => '<li><b>' + S.ST[x.st] + '</b><span class="row-s">' + X.dtf.format(x.ts) + (x.by ? ' · ' + esc(x.by) : '') + (x.nt ? ' · ' + esc(x.nt) : '') + '</span></li>').join('') + '</ol>' + (open ? '' : '<div class="hint">' + (r.st === 'teslim' ? 'Teslimi geri alırsanız teslimde yazılan ücret ve ödeme iptal edilir, kayıt yeniden açılır.' : 'İadeyi geri alırsanız kayıt yeniden açılır. Stoğa dönen parçalar yeniden takılmaz.') + '</div>') + '<div class="btn-row">' +
      (open ? btn('srvback', id, 'Tamir edilmedi, iade et') : btn('srvreopen', id, r.st === 'teslim' ? 'Teslimi geri al' : 'İadeyi geri al', 'danger')) + '<button class="btn" data-a="close">Kapat</button></div></div>';
    X.openSheet(h);
  }
  const sheet = (r, t, body, act, l, cls) => X.openSheet('<div class="srv"><h3>' + t + '</h3><div class="row-s">' + esc(r.no) + ' · ' + esc(S.watchName(r)) + ' · ' + esc(X.partyName(r.party)) + '</div><div class="form srv-form">' + body + '<div class="err" id="srv-err" role="alert" hidden></div><div class="btn-row">' + btn(act, r.id, l, cls || 'primary') + (act === 'srvopen' ? '' : btn('srvopen', r.id, 'Vazgeç')) + '</div></div></div>');

  /* Parça */
  function partSheet(r) {
    const it = P && D().items[P.sku];
    sheet(r, 'Stoktan parça kullan', it ? '<div class="pick"><div><b>' + esc(X.itemLabel(P.sku)) + '</b><div class="row-s">' + esc(P.sku) + ' · stok ' + X.fq(I().tot[P.sku] || 0) + '</div></div>' + btn('srvpart', r.id, 'Değiştir') + '</div>' +
      '<div class="two">' + (it.serial ? '<label>Seri no<select id="srv-psn"><option value="">Seçin</option>' + C.serialsInStock(I(), P.sku).map(s => '<option>' + esc(s) + '</option>').join('') + '</select></label>' : '<label>Miktar<input type="text" inputmode="decimal" id="srv-pq" value="1" autocomplete="off"></label>') +
      (r.warr ? '' : '<label>Birim fiyat (₺, KDV dahil)<input type="text" inputmode="decimal" id="srv-pp" value="' + esc(X.numIn(C.listPriceTRY(D(), P.sku).sell)) + '" autocomplete="off"></label>') + '</div><div class="hint">Parça stoktan hemen düşer. Tamir yapılmazsa stoğa geri konur.' + (r.warr ? ' Garanti kapsamında olduğu için müşteriden ücret alınmaz.' : '') + '</div>'
      : '<label>Parça ara<input type="search" id="srv-pk" placeholder="Parça adı, marka ya da barkod" autocomplete="off"></label><div class="res" id="srv-pkres"></div><div class="hint">Yalnız ürünlerde kayıtlı parçalar seçilebilir.</div>', it ? 'srvpsave' : 'srvopen', it ? 'Parçayı stoktan düş' : 'Kayda dön', it ? 'primary' : '');
    if (!it) { const e = $('#srv-pk'); if (e) setTimeout(() => e.focus(), 60); }
  }
  function partSave(r) {
    const it = D().items[P && P.sku]; if (!it) return say('Parçayı seçin.');
    const price = r.warr ? 0 : X.pnum(val('#srv-pp')); if (!(price >= 0)) return say('Birim fiyat için sayı yazın.');
    const x = S.partMove(D(), I(), r, { sku: P.sku, q: it.serial ? 1 : X.pnum(val('#srv-pq')), sn: val('#srv-psn'), price, wh: root.SSSube.cur(D()) }); if (x.err) return say(x.err);
    const e = X.postMoves([x.move], { silent: true }); if (e) return say(e);
    r.parts.push(x.part); X.audit('Serviste parça kullanıldı', r.no, X.itemLabel(P.sku) + ' · ' + X.fq(x.part.q)); P = null; X.changed([X.todayStr()]); detail(r.id); X.toast('Parça stoktan düşüldü');
  }

  /* Ödeme ve teslim */
  function paySheet(r) {
    const m = S.money(D(), I(), r), open = S.isOpen(r);
    sheet(r, open ? 'Kapora al' : 'Kalan ödemeyi al', '<label>Alınan tutar (₺)<input type="text" inputmode="decimal" id="srv-amt" value="' + (open ? '' : esc(X.numIn(m.rest))) + '" placeholder="0,00" autocomplete="off"></label><div><span class="row-s">Ödeme şekli</span>' + payBtns('srv-pm', S.PAY, 'nakit') + '</div><div class="hint">' + (open ? 'Kapora müşterinin hesabına işlenir, teslimde ücretten düşülür.' : 'Kalan borç: <b>' + money(m.rest) + '</b>') + '</div>', 'srvpaysave', 'Ödemeyi kaydet');
  }
  function dlvSheet(r) {
    const m = S.money(D(), I(), r);
    sheet(r, W().I + ' teslim et', r.warr ? '<div class="hint">Tamir garanti kapsamında. Müşteriden ücret alınmaz, hesabına borç yazılmaz.</div><div id="srv-ds"></div>' :
      '<label>İşçilik ücreti (₺, KDV dahil)<input type="text" inputmode="decimal" id="srv-lab" value="' + esc(X.numIn(m.labour)) + '" autocomplete="off"></label><div id="srv-ds"></div>' +
      '<div id="srv-dp"><span class="row-s">Ödeme şekli</span>' + payBtns('srv-pm', S.PAY.concat('acik'), 'nakit') + '<label class="srv-amtl" id="srv-amtw">Şimdi alınan tutar (₺)<input type="text" inputmode="decimal" id="srv-amt" autocomplete="off"></label></div>', 'srvdlvsave', 'Teslimi kaydet');
    dlvSync(true);
  }
  function dlvSync(fill) {
    const r = S.find(D(), ui.id), box = $('#srv-ds'); if (!r || !box) return;
    const lab = r.warr ? 0 : X.pnum(val('#srv-lab') || '0'), m = S.money(D(), I(), Object.assign({}, r, { labour: lab >= 0 ? lab : 0 }));
    const a = $('#srv-amt'), dp = $('#srv-dp'), pm = val('#srv-pm'); if (dp) dp.hidden = !(m.rest > 0);
    if (a && fill && !a.dataset.own) a.value = X.numIn(m.rest);
    const aw = $('#srv-amtw'); if (aw) aw.hidden = pm === 'acik';
    const got = pm === 'acik' ? 0 : X.pnum(a ? a.value : '') || 0, left = Math.max(0, C.r2(m.rest - got)), lim = m.total > 0 ? K.limitCheck(D(), r.party, C.r2(m.total - got)) : null;
    const wasOver = $('#srv-rf'), rf = wasOver ? wasOver.value : 'nakit';
    box.innerHTML = '<dl class="card kv">' + (r.warr ? '' : '<dt>Parçalar</dt><dd>' + money(m.parts) + '</dd>') + '<dt>Toplam</dt><dd><b>' + money(m.total) + '</b></dd>' + (m.paid ? '<dt>Önceden alınan</dt><dd>' + money(m.paid) + '</dd>' : '') + (m.rest > 0 ? '<dt>Ödenecek</dt><dd><b>' + money(m.rest) + '</b></dd>' + (left > 0 ? '<dt>Veresiye kalacak</dt><dd class="overdue">' + money(left) + '</dd>' : '') : '') + '</dl>' +
      (left > 0 && lim && lim.over ? '<div class="err">Müşterinin borcu ' + money(lim.after) + ' olur; risk limiti ' + money(lim.limit) + '.</div>' : '') +
      (m.over > 0 ? '<div><span class="row-s">Fazla alınan ' + money(m.over) + ' nasıl geri verilecek?</span>' + payBtns('srv-rf', S.PAY.concat(''), rf) + '</div>' : '');
  }
  function dlvSave(r) {
    const lab = r.warr ? 0 : X.pnum(val('#srv-lab') || '0'); if (!(lab >= 0)) return say('İşçilik için sayı yazın.');
    const pm = val('#srv-pm'), x = S.deliver(D(), I(), r, { labour: lab, method: pm, amt: X.pnum(val('#srv-amt')), refund: val('#srv-rf'), by: by() }); if (x.err) return say(x.err);
    X.audit('Servis teslim edildi', r.no, X.partyName(r.party) + ' · ücret ' + money(x.total) + (x.got ? ' · alınan ' + money(x.got) : '') + (x.rest ? ' · veresiye ' + money(x.rest) : '')); X.changed(null); detail(r.id);
    X.toastAct(r.no + ' teslim edildi', 'Geri al', () => reopen(r));
  }
  function reopen(r) {
    if (!X.can('islem.iptal')) return X.toast(X.noPerm()); const was = r.st, x = S.reopen(D(), r, { by: by() }); if (x.err) return X.toast(x.err, 7000);
    X.audit(was === 'teslim' ? 'Servis teslimi geri alındı' : 'Servis iadesi geri alındı', r.no, x.voided + ' cari fişi iptal edildi'); X.changed(null); detail(r.id); X.toast(was === 'teslim' ? 'Teslim geri alındı' : 'İade geri alındı');
  }
  function backSheet(r) {
    const n = S.liveParts(I(), r).length, m = S.money(D(), I(), r);
    sheet(r, W().I + ' tamir etmeden iade et', '<div class="hint">Ücret yazılmaz.' + (n ? ' Kullanılan <b>' + n + ' parça</b> stoğa geri döner.' : '') + '</div>' + (m.paid > 0 ? '<div><span class="row-s">Alınan ' + money(m.paid) + ' kapora nasıl geri verilecek?</span>' + payBtns('srv-rf', S.PAY.concat(''), 'nakit') + '</div>' : '') + '<label><span>Neden ' + opt + '</span><input type="text" id="srv-nt" maxlength="200" placeholder="Örn. müşteri ücreti onaylamadı" autocomplete="off"></label>', 'srvbacksave', W().I + ' iade et', 'danger');
  }
  function backSave(r) {
    const x = S.giveBack(D(), I(), r, { refund: val('#srv-rf'), note: val('#srv-nt'), by: by() }); if (x.err) return say(x.err);
    if (x.moves.length) { const e = X.postMoves(x.moves, { silent: true }); if (e) return say(e); }
    x.done(); X.audit('Servis: tamir edilmeden iade edildi', r.no, x.moves.length + ' parça stoğa döndü' + (x.refund ? ' · geri ödenen ' + money(x.refund) : '')); X.changed([X.todayStr()]); detail(r.id); X.toast(r.no + ' iade edildi');
  }

  /* Mesaj ve fiş */
  function msgSheet(r) {
    const ph = S.waPhone((D().parties[r.party] || {}).phone);
    X.openSheet('<div class="srv"><h3>Hazır mesajı</h3><div class="form srv-form"><label>Mesaj<textarea id="srv-msg" rows="5">' + esc(S.readyText(D(), I(), r, money)) + '</textarea></label><div class="hint">' + (ph ? 'WhatsApp’ta mesaj yazılı olarak açılır. Göndermek için orada Gönder’e basmanız gerekir.' : 'Müşterinin geçerli bir telefonu yok. Metni kopyalayıp istediğiniz yerden gönderin.') + '</div><div class="btn-row">' +
      (ph ? '<a class="btn primary" id="srv-wa" target="_blank" rel="noopener noreferrer">' + X.phI('chat-text') + ' WhatsApp’ta aç</a>' : '') + btn('srvmsgcopy', r.id, 'Metni kopyala', ph ? '' : 'primary', 'copy') + btn('srvopen', r.id, 'Kayda dön') + '</div></div></div>');
    waLink(ph);
  }
  function waLink(ph) { const a = $('#srv-wa'), r = S.find(D(), ui.id); if (!a || !r) return; a.href = 'https://wa.me/' + (ph || S.waPhone((D().parties[r.party] || {}).phone)) + '?text=' + encodeURIComponent($('#srv-msg').value); }
  const plain = n => X.pdfSafe(money(n)).replace(/₺\s*/, '') + ' TL';
  function pdf(r) {
    const x = S.receipt(D(), I(), r, plain), dots = '..............................';
    const L = [{ t: D().cfg.company || 'StokShizu', b: 1, s: 16 }, { t: 'SERVİS TESLİM FİŞİ', b: 1, s: 12, gap: 4 }, { hr: 1 }].concat(x.rows.map(a => ({ t: a[0], r: a[1] })), [{ hr: 1 }, { t: 'Şikâyet', b: 1 }, { t: x.complaint }]);
    if (x.cond) L.push({ t: W().In + ' durumu', b: 1, gap: 6 }, { t: x.cond });
    L.push({ t: 'Yukarıdaki ' + W().ad + ' servis için teslim alınmıştır.', gap: 14 }, { t: 'Teslim eden (müşteri)', gap: 36, r: 'Teslim alan' }, { t: dots, r: dots });
    X.saveBlob(r.no + '.pdf', new Blob([X.pdfLetter(L)], { type: 'application/pdf' }));
  }
  function text(r) { const x = S.receipt(D(), I(), r, money); return [D().cfg.company, 'SERVİS TESLİM FİŞİ'].filter(Boolean).concat(x.rows.map(a => a[0] + ': ' + a[1]), 'Şikâyet: ' + x.complaint, x.cond ? W().In + ' durumu: ' + x.cond : []).join('\n'); }

  /* ---------- Olaylar ---------- */
  /** Her düğmenin yetkisi. Teslimde para alındığı için iki yetki birden gerekir. */
  const PERM = { srvpart: ['islem.depo'], srvppick: ['islem.depo'], srvpsave: ['islem.depo'], srvpback: ['islem.depo', 'islem.iptal'], srvpay: ['cari.tahsilat'], srvpaysave: ['cari.tahsilat'], srvdlv: ['islem.satis', 'cari.tahsilat'], srvdlvsave: ['islem.satis', 'cari.tahsilat'],
    srvback: ['islem.iptal'], srvbacksave: ['islem.iptal'], srvreopen: ['islem.iptal'] };
  async function act(a, v, el) {
    if (!X || !/^srv/.test(a)) return false;
    if (!(PERM[a] || ['islem.satis']).every(X.can)) { X.toast(X.noPerm()); return true; }
    const r = S.find(D(), v) || S.find(D(), ui.id);
    switch (a) {
      case 'srvgo': ui.f = 'acik'; ui.st = ui.q = ''; X.openTx('servis'); break;
      case 'srvf': ui.f = v; ui.st = ''; ui.lim = 40; X.render(); break;
      case 'srvmore': ui.lim += 40; refreshList(); break;
      case 'srvnew': if (!F || F.id) F = blank(); form(); break;
      case 'srvsave': if (F) saveForm(); break;
      case 'srvdrop': dropForm(); break;
      case 'srvphdel': if (F) { (F.gone = F.gone || []).push(F.photos.splice(+v, 1)[0]); $('#srv-phs').innerHTML = photosHtml(); } break;
      case 'srvpm': { const e = $('#' + el.dataset.for); if (e) e.value = v; el.parentNode.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === el))); dlvSync(true); break; }
      default: if (!r) { X.toast('Servis kaydı bulunamadı.'); return true; }
    }
    if (!r) return true;
    switch (a) {
      case 'srvopen': detail(r.id); break;
      case 'srvedit': F = Object.assign(blank(), { id: r.id, party: r.party, brand: r.w.brand, model: r.w.model, serial: r.w.serial, warr: r.warr, warrSet: 1, complaint: r.complaint, cond: r.cond, photos: r.photos.slice(), due: r.due ? C.dayKey(r.due) : '', est: r.est == null ? '' : X.numIn(r.est) }); form(); break;
      case 'srvst': { if (r.st === v) break; const x = S.setStatus(r, v, { by: by() }); if (x.err) { X.toast(x.err); break; } X.audit('Servis durumu', r.no, S.ST[v]); X.changed(null); detail(r.id); X.toast('Durum: ' + S.ST[v]); break; }
      case 'srvph': X.openSheet('<div class="srv"><div class="srv-big">' + X.phImg(v) + '</div><div class="btn-row">' + btn('srvopen', r.id, 'Kayda dön') + '</div></div>'); break;
      case 'srvpart': P = {}; partSheet(r); break;
      case 'srvppick': P = { sku: v }; partSheet(r); break;
      case 'srvpsave': partSave(r); break;
      case 'srvpback': { const x = S.partBack(D(), I(), r, v), e = x.err || X.postMoves([x.move], { silent: true }); if (e) { X.toast(e, 5000); break; } X.audit('Servis parçası stoğa döndü', r.no, X.itemLabel(x.move.sku)); X.changed([X.todayStr()]); detail(r.id); X.toast('Parça stoğa geri kondu'); break; }
      case 'srvpay': paySheet(r); break;
      case 'srvpaysave': { const x = S.pay(D(), I(), r, { amt: X.pnum(val('#srv-amt')), method: val('#srv-pm') }); if (x.err) { say(x.err); break; } X.audit('Servis ödemesi alındı', x.slip.no, r.no + ' · ' + money(x.slip.amt)); X.changed(null); detail(r.id); X.toastAct(x.slip.no + ' kaydedildi', 'Geri al', () => { X.undoVoid(x.slip.id, 'Kaydedildikten hemen sonra geri alındı'); detail(r.id); }); break; }
      case 'srvdlv': dlvSheet(r); break;
      case 'srvdlvsave': dlvSave(r); break;
      case 'srvback': backSheet(r); break;
      case 'srvbacksave': backSave(r); break;
      case 'srvreopen': reopen(r); break;
      case 'srvmsg': msgSheet(r); break;
      case 'srvmsgcopy': X.copyText($('#srv-msg').value); break;
      case 'srvpdf': pdf(r); break;
      case 'srvtxt': X.copyText(text(r)); break;
    }
    return true;
  }
  function onInput(e) {
    const t = e.target, k = t.dataset && t.dataset.srv;
    if (k && F) {
      F[k] = t.type === 'checkbox' ? t.checked : t.value;
      if (k === 'serial') applySerial(); else if (k === 'warr') { F.warrSet = 1; const w = $('#srv-estw'); if (w) w.hidden = F.warr; } else if (k === 'party' || k === 'cphone') syncCust();
    } else if (t.id === 'srv-q') { ui.q = t.value; ui.lim = 40; refreshList(); }
    else if (t.id === 'srv-pk') $('#srv-pkres').innerHTML = X.pickResults(t.value, 'srvppick');
    else if (t.id === 'srv-lab') dlvSync(true);
    else if (t.id === 'srv-amt') { t.dataset.own = '1'; dlvSync(false); }
    else if (t.id === 'srv-msg') waLink();
  }
  function onChange(e) {
    const t = e.target;
    if (t.id === 'srv-st') { ui.st = t.value; if (!t.value) ui.f = 'hepsi'; ui.lim = 40; X.render(); }
    else if ((t.id === 'srv-cam' || t.id === 'srv-gal') && t.files && t.files.length && F) {
      const fs = [...t.files], f = F; t.value = ''; X.toast('Fotoğraf kaydediliyor…');
      X.addPhotos(fs, ids => { if (F !== f) { ids.forEach(dropPhoto); return; } f.photos = f.photos.concat(ids); const w = $('#srv-phs'); if (w) w.innerHTML = photosHtml(); if (ids.length) X.toast(ids.length + ' fotoğraf eklendi'); });
    }
  }
  function init(ctx) { X = ctx; document.addEventListener('input', onInput); document.addEventListener('change', onChange); }
  root.SSServisUI = { init, act, view, card, open: detail };
})(window);
