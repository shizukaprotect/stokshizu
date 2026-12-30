/* StokShizu — telefon köprüsü (SSTelefon).
 * Kendi Android uygulamamızda window.ShizuNative vardır (android-app/, belge: docs/android.md). Yoksa her işlev
 * tarayıcı karşılığına düşer; çağıran kodun ayrım yapması gerekmez.
 *
 * Telefonun çağırdıkları: ShizuBack() ShizuOpen(sekme) ShizuPause() ShizuVoice(metin) ShizuFile(no, json) ShizuNotify(durum)
 * Yeni bir tam ekran katman ekleyen modül: SSTelefon.onBack(() => açıksa kapat ve true döndür).
 */
(function (root) {
  'use strict';
  const N = () => root.ShizuNative || null, doc = root.document;
  const CHUNK = 3 * 131072;            // 3'ün katı: base64 parçaları uç uca eklenebilir
  const TABS = ['home', 'stock', 'tx', 'cari', 'report', 'set'];
  const errMsg = e => String((e && e.message) || e || 'bilinmeyen hata');
  const q = s => doc.querySelector(s);

  /* ---------- Dosya ---------- */
  const cleanName = n => String(n || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/^\.+/, '').slice(0, 120) || 'stokshizu';
  function b64(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return root.btoa(s);
  }
  const waiting = {};                  // no -> çözücü: telefon izin sorarken dosyanın sonucu sonradan gelir
  root.ShizuFile = (id, json) => { const f = waiting[id]; if (!f) return; delete waiting[id]; f(parse(json)); };
  function parse(j) {
    try { const o = typeof j === 'string' ? JSON.parse(j) : j; return o && typeof o === 'object' ? o : { ok: false, error: 'yanıt yok' }; }
    catch (e) { return { ok: false, error: 'yanıt okunamadı' }; }
  }
  async function send(name, blob, mode) {
    try {
      const n = N(), id = n.beginFile(cleanName(name), blob.type || 'application/octet-stream');
      if (!id) return { ok: false, error: 'telefonda dosya açılamadı' };
      // Dosya parça parça okunur: fotoğraflı yedek yüzlerce MB olabilir.
      for (let i = 0; i < blob.size; i += CHUNK) {
        const part = b64(new Uint8Array(await blob.slice(i, i + CHUNK).arrayBuffer()));
        if (n.appendFile(id, part) === false) return { ok: false, error: 'telefonda yer kalmamış olabilir' };
      }
      const later = new Promise(res => { waiting[id] = res; });
      const r = parse(n.endFile(id, mode));
      if (r.wait) return await later;
      delete waiting[id];
      return r;
    } catch (e) { return { ok: false, error: errMsg(e) }; }
  }
  function download(name, blob) {
    try {
      const a = doc.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; doc.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      return { ok: true, path: name };
    } catch (e) { return { ok: false, error: errMsg(e) }; }
  }
  /** Dosyayı kaydeder. Sonuç: {ok, path, error}. Telefonda yer: İndirilenler/StokShizu. */
  async function saveBlob(name, blob) { return N() ? send(name, blob, 'save') : download(name, blob); }
  /** Paylaşma penceresini açar; paylaşım yoksa dosyayı indirir ({ok, saved:true}). */
  async function shareBlob(name, blob) {
    if (N()) return send(name, blob, 'share');
    const nav = root.navigator || {};
    try {
      const f = new File([blob], name, { type: blob.type });
      if (nav.canShare && nav.canShare({ files: [f] })) { await nav.share({ files: [f], title: name }); return { ok: true }; }
    } catch (e) { if (e && e.name === 'AbortError') return { ok: false, aborted: true, error: '' }; }
    return Object.assign(download(name, blob), { saved: true });
  }

  /* ---------- Otomatik yedeğin yeri ---------- */
  const can = k => !!(N() && N()[k]);
  let picked = null, authed = null, listed = null, printed = null;
  const once = (get, set, start, none) => new Promise(res => { const o = get(); if (o) o(none); set(res); try { start(); } catch (e) { set(null); res(none); } });
  root.ShizuFolder = j => { const f = picked; picked = null; if (f) f(parse(j)); };
  const hasFolder = () => can('pickFolder');
  const folder = () => { try { return hasFolder() ? parse(N().folder()) : { ok: false }; } catch (e) { return { ok: false }; } };
  /** kind: 'klasor' | 'dosya'. Sonuç: {ok, kind, name}; vazgeçilirse {ok:false}. */
  const pickFolder = kind => hasFolder() ? once(() => picked, v => { picked = v; }, () => N().pickFolder(kind), { ok: false }) : Promise.resolve({ ok: false });
  const dropFolder = () => { try { N().dropFolder(); } catch (e) { } };
  const autoBlob = (name, blob) => send(name, blob, 'auto');

  /* ---------- Kilit: parmak izi ya da ekran kilidi ---------- */
  root.ShizuAuth = ok => { const f = authed; authed = null; if (f) f(ok === true); };
  const authState = () => { try { return can('authState') ? N().authState() : 'yok'; } catch (e) { return 'yok'; } };
  const askAuth = title => can('askAuth') ? once(() => authed, v => { authed = v; }, () => N().askAuth(title), false) : Promise.resolve(false);
  const setSecure = on => { try { if (can('setSecure')) N().setSecure(!!on); } catch (e) { } };

  /* ---------- Bluetooth fiş yazıcısı ---------- */
  root.ShizuPrinters = j => { const f = listed; listed = null; if (f) f(parse(j)); };
  root.ShizuPrint = j => { const f = printed; printed = null; if (f) f(parse(j)); };
  const hasPrinter = () => can('print') && can('askPrinters');
  const printers = () => hasPrinter() ? once(() => listed, v => { listed = v; }, () => N().askPrinters(), { ok: false }) : Promise.resolve({ ok: false });
  const print = (id, u8) => hasPrinter() ? once(() => printed, v => { printed = v; }, () => N().print(id, b64(u8)), { ok: false }) : Promise.resolve({ ok: false });

  /* ---------- Hatırlatmalar ---------- */
  /** Kurulu hatırlatmaların tamamını bu listeyle değiştirir: [{id, ts, title, body, tab}]. Telefonda değilse false. */
  function setReminders(list) {
    const n = N(); if (!n || !n.setReminders) return false;
    const l = (list || []).filter(r => r && r.id != null && r.ts > 0 && r.title).map(r => ({
      id: String(r.id), ts: Math.round(+r.ts), title: String(r.title), body: String(r.body || ''), tab: TABS.includes(r.tab) ? r.tab : 'home'
    }));
    try { n.setReminders(JSON.stringify(l)); return true; } catch (e) { return false; }
  }
  function notifyState() { try { return (N() && N().notifyState()) || 'unknown'; } catch (e) { return 'unknown'; } }
  let asked = [];
  root.ShizuNotify = s => { const l = asked; asked = []; l.forEach(f => f(s)); };
  /** İzni sorar; sonuç: "granted" | "denied" | "unknown". */
  function askNotify() {
    if (!N()) return Promise.resolve('unknown');
    if (notifyState() === 'granted') return Promise.resolve('granted');
    return new Promise(res => { asked.push(res); try { N().askNotify(); } catch (e) { root.ShizuNotify('unknown'); } });
  }

  /* ---------- Ses ---------- */
  let heard = null;
  root.ShizuVoice = t => { const f = heard; heard = null; if (f) f(String(t || '')); };
  /** Telefonun konuşma penceresi. Sonuç: söylenen metin; vazgeçilirse ''. */
  function startVoice(lang) {
    if (!N()) return Promise.resolve('');
    if (heard) root.ShizuVoice('');
    return new Promise(res => { heard = res; try { N().startVoice(lang || 'tr-TR'); } catch (e) { root.ShizuVoice(''); } });
  }

  /* ---------- Merkez adresi (kullanan: merkez.js) ---------- */
  const hasHub = () => !!(N() && N().setHub && N().hub);
  /** Adres "" ise bağlantı kesilir. Telefon onay sorar, onaylanırsa sayfayı yeniden açar. */
  function setHub(a) { if (!hasHub()) return false; try { N().setHub(String(a || '')); return true; } catch (e) { return false; } }

  /* ---------- Fotoğraf: kamera mı, galeri mi ---------- */
  let menu = null;
  function closeMenu() { if (!menu) return false; menu.remove(); menu = null; return true; }
  /** Dosya kutusunu açmadan önce sorar (telefonda galeri penceresinde kamera düğmesi yoktur). */
  function photoMenu(input) {
    if (!N()) { input.click(); return; }
    closeMenu();
    const el = menu = doc.createElement('div'); el.className = 'back tf-menu'; el.style.zIndex = 95;
    el.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-label="Fotoğraf ekle"><div class="grab"></div><h3 style="margin-bottom:14px">Fotoğraf ekle</h3>' +
      '<button class="btn primary block" type="button" data-tf="cam">Kamerayla çek</button>' +
      '<button class="btn block" type="button" data-tf="gal" style="margin-top:10px">Galeriden seç</button>' +
      '<button class="btn block" type="button" data-tf="x" style="margin-top:10px">Vazgeç</button></div>';
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-tf]'); if (!b && e.target !== el) return;
      const k = b ? b.dataset.tf : 'x'; closeMenu(); if (k === 'x') return;
      if (k === 'cam') input.setAttribute('capture', 'environment'); else input.removeAttribute('capture');
      input.click();
    });
    doc.body.appendChild(el); el.querySelector('[data-tf="cam"]').focus({ preventScroll: true });
  }

  /* ---------- Geri tuşu ---------- */
  const backs = [];
  /** fn: katman açıksa kapatıp true döndürür. En son eklenen önce sorulur. */
  function onBack(fn) { backs.push(fn); return () => { const i = backs.indexOf(fn); if (i >= 0) backs.splice(i, 1); }; }
  function tap(a, v) {                 // uygulamanın kendi düğme akışı: yetki denetimi atlanmaz
    const b = doc.createElement('button'); b.dataset.a = a; if (v) b.dataset.v = v; b.hidden = true;
    doc.body.appendChild(b); b.click(); b.remove();
  }
  const navHas = t => !!q('#nav [data-a="tab"][data-v="' + t + '"]');
  function openLayer(name) { const o = root[name]; return !!(o && o.isOpen && o.isOpen() && (o.close(), true)); }
  root.ShizuBack = () => {
    try {
      if (root.SSKilit && root.SSKilit.isOpen()) return false;    // kilit geri tuşuyla geçilmez
      if (closeMenu()) return true;
      for (let i = backs.length - 1; i >= 0; i--) { try { if (backs[i]()) return true; } catch (e) { } }
      if (q('.vt-full.in') && root.SSVitrin) { root.SSVitrin.close(); return true; }
      if (q('#login:not(.out)')) return false;                    // giriş ekranı geri tuşuyla geçilmez
      if (openLayer('SSKitap') || openLayer('SSHikaye')) return true;
      const cel = q('.cel.on [data-a]'); if (cel) { cel.click(); return true; }
      if (q('#lbx.on')) { tap('lbxclose'); return true; }
      const host = q('#sheetHost'); if (host && host.firstChild) { tap('close'); return true; }
      const cur = doc.body.dataset.tab;
      if (cur && cur !== 'home' && navHas('home')) { tap('tab', 'home'); return true; }
    } catch (e) { }
    return false;
  };
  /** Hatırlatmaya dokunuldu: açık pencereler kapanır, ilgili sekme açılır. */
  root.ShizuOpen = tab => {
    if (root.SSKilit && root.SSKilit.isOpen() || !TABS.includes(tab) || q('#login:not(.out)') || !navHas(tab)) return false;
    for (let i = 0; i < 6 && (q('#sheetHost > *') || q('#lbx.on') || q('.vt-full.in') || q('.kb.on') || q('.hk.on') || q('.cel.on')); i++) root.ShizuBack();
    tap('tab', tab); return true;
  };
  /** Uygulama arka plana geçiyor: app.js bekleyen kaydı hemen yazar. */
  root.ShizuPause = () => { root.dispatchEvent(new Event('shizu-pause')); };

  /* ---------- Sistem çubukları sayfanın rengine uyar ---------- */
  function bars() {
    const n = N(); if (!n || !n.setBars) return;
    const m = /(\d+)[, ]+(\d+)[, ]+(\d+)/.exec(root.getComputedStyle(doc.documentElement).backgroundColor); if (!m) return;
    const c = [+m[1], +m[2], +m[3]];
    try { n.setBars('#' + c.map(x => x.toString(16).padStart(2, '0')).join(''), c[0] * .299 + c[1] * .587 + c[2] * .114 > 150); } catch (e) { }
  }
  if (doc && N()) {
    const start = () => {
      bars(); new MutationObserver(bars).observe(doc.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-faz', 'class'] });
      root.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', bars);
    };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
  }

  root.SSTelefon = { get native() { return !!N(); }, version: () => { try { return N() ? N().version() : ''; } catch (e) { return ''; } },
    saveBlob, shareBlob, setReminders, notifyState, askNotify, startVoice, hasHub, setHub, photoMenu, onBack, cleanName,
    hasFolder, folder, pickFolder, dropFolder, autoBlob, authState, askAuth, setSecure, hasPrinter, printers, print };
})(typeof window !== 'undefined' ? window : globalThis);
