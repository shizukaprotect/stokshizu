/* StokShizu — kalıcılık katmanı.
 * NOT: 'hmstock' ile başlayan depolama anahtarları bilerek korunur; değişirse eski veriler ve yedekler okunamaz.
 *
 * Katmanlar (en güvenilirden en aza):
 *   1) Cihaz dosyası (Capacitor Filesystem, Android/data/<paket>/files/hmstock/)
 *      - Atomik yazım: önce .tmp dosyasına yazılır, geri okunup doğrulanır, sonra asıl dosyanın yerine geçer.
 *   2) IndexedDB aynası (tarayıcı deposu; localStorage'ın ~5 MB sınırı yoktur)
 *   3) Günlük otomatik yedekler (hmstock/yedekler/yedek-YYYY-AA-GG.json, son N gün saklanır)
 *   4) İsteğe bağlı: herkese açık Belgeler klasörüne yedek (uygulama silinse de kalır)
 *
 * Eşitleme modu (masaüstü programı ve yerel ağdaki telefonlar): asıl dosyanın sahibi programın içindeki
 * eşitleme merkezidir (hub). Kayıt, dayandığı sürüm numarasıyla gönderilir; o arada başka bir cihaz
 * kaydetmişse yazılmaz ({conflict:true}) — kimsenin değişikliği sessizce ezilmez.
 *
 * Açılışta tüm kaynaklar okunur ve "savedAt" damgası en yeni olan kullanılır.
 * Hiçbir hata sessizce yutulmaz: save() sonucu {ok, fileOk, idbOk, err} döner ve arayüz bunu gösterir.
 */
(function (root) {
  'use strict';
  const DIR = 'hmstock';
  const MAIN = DIR + '/stok-verisi.json';
  const TMP = DIR + '/stok-verisi.tmp';
  const BK_DIR = DIR + '/yedekler';
  const DOC_DIR = 'StokShizu';
  const LEGACY_KEYS = ['saat-stok-v2'];
  const LS_KEY = 'hmstock-veri';   // IndexedDB'nin kapalı olduğu web görünümlerinde (bazı HTML-to-APK araçları) yedek yer
  const IDB_NAME = 'hmstock', IDB_STORE = 'kv', IDB_KEY = 'state';

  const plug = () => (root.Capacitor && root.Capacitor.Plugins && root.Capacitor.Plugins.Filesystem) || null;
  const fsAvailable = () => !!plug();
  const errMsg = e => (e && (e.message || e.code)) || String(e || 'bilinmeyen hata');

  /* ---------- Dosya yardımcıları (hata fırlatır) ---------- */
  async function mkdir(path, directory) { try { await plug().mkdir({ path, directory: directory || 'EXTERNAL', recursive: true }); } catch (e) { /* zaten var */ } }
  async function writeText(path, text, directory) {
    const dir = path.split('/').slice(0, -1).join('/');
    if (dir) await mkdir(dir, directory);
    await plug().writeFile({ path, directory: directory || 'EXTERNAL', data: text, encoding: 'utf8' });
  }
  async function writeBase64(path, b64, directory) {
    const dir = path.split('/').slice(0, -1).join('/');
    if (dir) await mkdir(dir, directory);
    await plug().writeFile({ path, directory: directory || 'EXTERNAL', data: b64 });
  }
  async function readText(path, directory) { const r = await plug().readFile({ path, directory: directory || 'EXTERNAL', encoding: 'utf8' }); return r.data; }
  async function del(path, directory) { await plug().deleteFile({ path, directory: directory || 'EXTERNAL' }); }
  async function list(path, directory) {
    try { const r = await plug().readdir({ path, directory: directory || 'EXTERNAL' }); return (r.files || []).map(f => typeof f === 'string' ? f : f.name); }
    catch (e) { return []; }
  }
  async function exists(path) { try { await plug().stat({ path, directory: 'EXTERNAL' }); return true; } catch (e) { return false; } }

  /* ---------- IndexedDB ---------- */
  let idbP = null, idbErr = '';   // idbErr: depo VAR ama okunamadı ("veri yok" ile karıştırılmaz)
  const MARK = 'hmstock-idb-ts';   // bu cihazda IndexedDB'ye yapılan son başarılı kaydın zamanı
  const markTs = () => { try { return +root.localStorage.getItem(MARK) || 0; } catch (e) { return 0; } };
  function idb() {
    if (idbP) return idbP;
    idbP = new Promise((res) => {
      try {
        if (!root.indexedDB) { if (markTs()) idbErr = 'tarayıcı deposu kapalı'; return res(null); }
        const fail = m => { idbErr = m; idbP = null; res(null); }, late = setTimeout(() => fail('yanıt vermiyor'), 10000);   // bazı web görünümlerinde yok ya da erişim hata fırlatır
        const rq = root.indexedDB.open(IDB_NAME, 1);
        rq.onupgradeneeded = () => rq.result.createObjectStore(IDB_STORE);
        rq.onsuccess = () => { clearTimeout(late); res(rq.result); };
        rq.onerror = () => { clearTimeout(late); fail(errMsg(rq.error)); };
      } catch (e) { idbErr = errMsg(e); idbP = null; res(null); }
    });
    return idbP;
  }
  async function idbGet(key) {
    const db = await idb(); if (!db) return null;
    return new Promise(res => {
      try { const rq = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(key || IDB_KEY); rq.onsuccess = () => res(rq.result || null); rq.onerror = () => { idbErr = errMsg(rq.error); res(null); }; }
      catch (e) { idbErr = errMsg(e); idbP = null; res(null); }
    });
  }
  /** Bağlantı kapanmışsa (InvalidStateError) bir kez yeniden açıp dener. */
  async function idbPut(text, key) {
    try { return await idbPutOnce(text, key); }
    catch (e) { if (!e || e.name !== 'InvalidStateError') throw e; idbP = null; return idbPutOnce(text, key); }
  }
  async function idbPutOnce(text, key) {
    const db = await idb(); if (!db) { idbP = null; throw new Error('IndexedDB kullanılamıyor'); }
    return new Promise((res, rej) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite', { durability: 'strict' });   // tamamlandı = diske yazıldı
        tx.objectStore(IDB_STORE).put(text, key || IDB_KEY);
        tx.oncomplete = () => res(true);
        tx.onerror = () => rej(tx.error || new Error('IndexedDB yazma hatası'));
        tx.onabort = () => rej(tx.error || new Error('IndexedDB yazma iptal (kota dolmuş olabilir)'));
      } catch (e) { rej(e); }
    });
  }

  async function idbKeys() {
    const db = await idb(); if (!db) return [];
    return new Promise(res => {
      try { const rq = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).getAllKeys(); rq.onsuccess = () => res((rq.result || []).map(String)); rq.onerror = () => res([]); }
      catch (e) { res([]); }
    });
  }
  async function idbDel(key) {
    const db = await idb(); if (!db) return;
    return new Promise(res => { try { const tx = db.transaction(IDB_STORE, 'readwrite'); tx.objectStore(IDB_STORE).delete(key); tx.oncomplete = () => res(); tx.onerror = () => res(); } catch (e) { res(); } });
  }

  /* ---------- Paketleme ---------- */
  function pack(D) { return JSON.stringify({ app: 'hmstock', ver: D.ver, savedAt: Date.now(), D }); }
  function unpack(text) {
    if (!text) return null;
    try {
      const o = typeof text === 'string' ? JSON.parse(text) : text;
      if (!o || typeof o !== 'object') return null;
      if (o.D && o.D.items) return { savedAt: o.savedAt || 0, raw: o };
      if (o.items) return { savedAt: o.savedAt || 0, raw: o };      // eski düz biçim (v2 fsSnapshot / yedek)
      return null;
    } catch (e) { return null; }
  }

  /* ---------- Eşitleme merkezi (hub) ---------- */
  const hub = { on: false, remote: false, token: '', rev: 0, session: '', base: '' };   // base: telefondaki uygulamada merkezin adresi; tarayıcıda boş (aynı adres)
  try { const b = String(root.ShizuNative.hub() || ''); if (/^https:\/\/[^\s\/]+$/.test(b)) hub.base = b; } catch (e) { }
  /* Kullanıcı oturumu (merkezde kullanıcı girişi açıksa): anahtar bu cihazda saklanır, her istekte gönderilir. */
  const SESSION_KEY = 'hmstock-oturum';
  try { hub.session = root.sessionStorage.getItem(SESSION_KEY) || root.localStorage.getItem(SESSION_KEY) || ''; } catch (e) { }
  /** brief: "Beni hatırla" işaretli değil → oturum tarayıcı kapanınca unutulur. */
  function setSession(tok, brief) {
    hub.session = tok || '';
    for (const st of ['localStorage', 'sessionStorage']) { try { if (tok && (st === 'sessionStorage') === !!brief) root[st].setItem(SESSION_KEY, tok); else root[st].removeItem(SESSION_KEY); } catch (e) { } }
  }
  async function hubFetch(path, opt, ms) {
    const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), ms || 15000);
    try {
      const headers = Object.assign({ 'X-HM-Token': hub.token }, hub.session ? { 'X-HM-Session': hub.session } : {}, (opt && opt.headers) || {});
      const r = await fetch(hub.base + path, Object.assign({ cache: 'no-store', signal: ctrl.signal }, opt || {}, { headers }));
      let j = null; try { j = await r.json(); } catch (e) { }
      // Oturum kapandıysa (süre doldu, parola değişti, hesap pasif yapıldı) arayüz giriş ekranını açar.
      if (r.status === 401 && j && j.login && root.dispatchEvent) root.dispatchEvent(new CustomEvent('hm-login-required'));
      return { status: r.status, json: j };
    } finally { clearTimeout(t); }
  }
  /** Merkeze doğrudan istek atan modüller (fotoğraflar) için kimlik başlıkları. */
  const authHeaders = () => Object.assign({ 'X-HM-Token': hub.token }, hub.session ? { 'X-HM-Session': hub.session } : {});
  const postJSON = (path, body, method) => hubFetch(path, { method: method || 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  /** Kullanıcı adı + parola ile giriş. Sonuç: {ok, user, err, status}. */
  async function login(username, password, remember) {
    const r = await postJSON('/api/login', { username, password, remember: !!remember });
    if (r.status === 200 && r.json && r.json.session) { setSession(r.json.session, !remember); return { ok: true, user: r.json.user }; }
    return { ok: false, status: r.status, err: (r.json && r.json.error) || ('HTTP ' + r.status) };
  }
  /** İlk yönetici hesabı (yalnızca bu bilgisayardaki programdan). */
  async function setupAccounts(username, name, password) {
    const r = await postJSON('/api/setup', { username, name, password });
    if (r.status === 200 && r.json && r.json.session) { setSession(r.json.session); return { ok: true, user: r.json.user }; }
    return { ok: false, err: (r.json && r.json.error) || ('HTTP ' + r.status) };
  }
  async function logout() { try { await postJSON('/api/logout', {}); } catch (e) { } setSession(''); }
  /** Hesap uçları için genel çağrı: {status, json}. */
  const account = (method, path, body) => method === 'GET' ? hubFetch(path) : postJSON(path, body, method);
  /** Eşitleme modunu açar. remote: telefon (yalnızca merkezden okur/yazar, cihaz dosyası yok). */
  function useHub(token, remote) { hub.on = true; hub.remote = !!remote; hub.token = token; }
  async function hubState() {
    const r = await hubFetch('/api/state');
    if (r.status !== 200) throw new Error((r.json && r.json.error) || ('HTTP ' + r.status));
    hub.rev = r.json.rev || 0;
    return r.json.data;
  }
  /** Başka cihazın kaydını bekler; değişince onChange(rev) çağrılır. Kendi kayıtlarımız sayılmaz. */
  function watch(onChange) {
    let stop = false, wait = 1000;
    (async function loop() {
      while (!stop) {
        try {
          const r = await hubFetch('/api/rev?since=' + hub.rev, null, 30000);
          if (r.status === 200) { wait = 1000; if (r.json.rev !== hub.rev) await onChange(r.json.rev); }
          else await sleep(wait = Math.min(wait * 2, 15000));
        } catch (e) { await sleep(wait = Math.min(wait * 2, 15000)); }
      }
    })();
    return () => { stop = true; };
  }
  /** Telefondan gelen barkodları dinler (masaüstü). */
  function scans(onScan) {
    let stop = false, last = -1, wait = 1000;
    (async function loop() {
      while (!stop) {
        try {
          const r = await hubFetch('/api/scan?after=' + Math.max(0, last) + (last < 0 ? '&wait=0' : ''), null, 30000);
          if (r.status === 200) { wait = 1000; const first = last < 0; last = r.json.last; if (!first) for (const s of r.json.items) onScan(s); }
          else await sleep(wait = Math.min(wait * 2, 15000));
        } catch (e) { await sleep(wait = Math.min(wait * 2, 15000)); }
      }
    })();
    return () => { stop = true; };
  }
  const sendScan = (code, from) => hubFetch('/api/scan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, from: from || 'Telefon' }) });
  const hubInfo = ms => hubFetch('/api/info', null, ms || 5000);
  const ai = (body, ms) => hubFetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, ms || 190000);
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  /* ---------- Aynı tarayıcıda ikinci sekme ----------
   * Her kayıt localStorage'a bir damga bırakır. Damga bu sekmenin son gördüğü değilse başka bir sekme kaydetmiştir:
   * üstüne yazılmaz ({conflict:true}). '~' ile başlayan damga: yazım sürüyor. Merkez varken sürümü merkez denetler. */
  const TOK = 'hmstock-damga';
  let seenTok = null;
  const readTok = () => { try { return root.localStorage.getItem(TOK) || ''; } catch (e) { return ''; } };
  const markTok = busy => { try { root.localStorage.setItem(TOK, (busy ? '~' : '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)); } catch (e) { } seenTok = readTok(); };
  const seen = v => { seenTok = v; };
  function onOther(cb) { if (root.addEventListener) root.addEventListener('storage', e => { if (e.key === TOK && e.newValue && e.newValue[0] !== '~' && e.newValue !== seenTok) cb(); }); }

  /* ---------- Kaydet ---------- */
  let queue = Promise.resolve();
  let last = { ok: true, fileOk: null, idbOk: null, err: '', ts: 0 };
  function save(D) {
    const run = async () => {
      const text = pack(D);
      const r = { ok: false, fileOk: null, idbOk: false, err: '', ts: Date.now(), bytes: text.length };
      const solo = !hub.on && !fsAvailable();
      if (solo) {
        const t = readTok();
        if (seenTok != null && t && t !== seenTok) { r.conflict = true; r.err = 'Başka bir sekme veriyi değiştirdi; son işleminiz kaydedilmedi.'; last = r; return r; }
        markTok(true);
      }
      if (!hub.remote) { try { await idbPut(text); r.idbOk = true; try { root.localStorage.setItem(MARK, String(Date.now())); } catch (e) { } } catch (e) { r.err = 'Tarayıcı deposu: ' + errMsg(e); } }
      if (r.idbOk) { try { root.localStorage.removeItem(LS_KEY); } catch (e) { } }   // asıl depo güncel: eski yedek kopya açılışta öne geçmesin
      // IndexedDB yoksa (ya da yazamıyorsa) localStorage'a yazılır; sığmazsa hata açıkça gösterilir.
      if (!hub.remote && !r.idbOk && !fsAvailable()) {
        try { root.localStorage.setItem(LS_KEY, text); r.idbOk = true; r.err = ''; r.ls = true; }
        catch (e) { r.err += ' · Yedek depo: ' + (/quota/i.test(errMsg(e)) ? 'yer yetersiz (' + Math.round(text.length / 1024) + ' KB)' : errMsg(e)); }
      }
      if (hub.on) {
        try {
          const x = await hubFetch('/api/state?base=' + hub.rev, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: text }, 30000);
          if (x.status === 200) { hub.rev = x.json.rev; r.fileOk = true; r.ok = true; r.rev = hub.rev; last = r; return r; }
          if (x.status === 409) { r.conflict = true; r.err = 'Başka bir cihaz aynı anda veriyi değiştirdi; son işleminiz kaydedilmedi.'; last = r; return r; }
          if (x.status === 403) { r.conflict = r.refused = true; r.err = (x.json && x.json.error) || 'Sunucu bu kaydı kabul etmedi.'; last = r; return r; }   // yetki / kural: yeniden denemek işe yaramaz
          r.err = (r.err ? r.err + ' · ' : '') + 'Eşitleme: ' + ((x.json && x.json.error) || ('HTTP ' + x.status));
        } catch (e) { r.err = (r.err ? r.err + ' · ' : '') + (hub.remote ? 'Bilgisayara ulaşılamadı' : 'Eşitleme') + ': ' + errMsg(e); }
        if (hub.remote) { r.fileOk = false; last = r; return r; }
      }
      if (fsAvailable()) {
        try {
          await writeText(TMP, text);
          const back = await readText(TMP);
          if (back.length !== text.length) throw new Error('doğrulama başarısız (boyut uyuşmuyor)');
          JSON.parse(back);
          try { await del(MAIN); } catch (e) { /* ilk kayıt */ }
          try { await plug().rename({ from: TMP, to: MAIN, directory: 'EXTERNAL', toDirectory: 'EXTERNAL' }); }
          catch (e) { await writeText(MAIN, text); try { await del(TMP); } catch (x) { } }
          r.fileOk = true;
        } catch (e) { r.fileOk = false; r.err = (r.err ? r.err + ' · ' : '') + 'Cihaz dosyası: ' + errMsg(e); }
      }
      r.ok = fsAvailable() ? r.fileOk === true : r.idbOk;
      if (solo) markTok(false);
      last = r;
      return r;
    };
    queue = queue.then(run, run);
    return queue;
  }
  const lastResult = () => last;

  /* ---------- Yükle ---------- */
  async function load() {
    const cands = [], tok = readTok();
    if (seenTok == null) seenTok = tok;
    let hubOk = false;
    if (hub.on) {
      try { const d = await hubState(); hubOk = true; const u = d && unpack(d); if (u) cands.push(Object.assign(u, { src: hub.remote ? 'bilgisayar (yerel ağ)' : 'dosya' })); }
      catch (e) { if (hub.remote) throw e; }
      // Merkezde veri varsa esas odur: cihaz saatleri farklı olabileceği için "savedAt" karşılaştırılmaz;
      // yoksa eski bir yerel kopya, başka cihazın daha yeni kaydının üstüne yazılabilirdi.
      if (hub.remote || (hubOk && cands.length)) return cands.length ? { raw: cands[0].raw, src: cands[0].src, savedAt: cands[0].savedAt, sources: [cands[0].src] } : null;
    }
    if (fsAvailable()) {
      // Eşitleme merkezi asıl dosyayı zaten okudu; yarım kalmış eski bir kaydın geçici dosyasına yine de bakılır.
      for (const [p, src] of (hubOk ? [[TMP, 'geçici dosya']] : [[MAIN, 'dosya'], [TMP, 'geçici dosya']])) {
        try { const u = unpack(await readText(p)); if (u) cands.push(Object.assign(u, { src })); } catch (e) { }
      }
    }
    let idbText = null;
    for (let i = 0; i < 3; i++) { idbErr = ''; idbText = await idbGet(); if (!idbErr) break; await sleep(300); }
    { const u = unpack(idbText); if (u) cands.push(Object.assign(u, { src: 'tarayıcı deposu' })); else if (idbText) idbErr = 'kayıt bozuk'; }
    try { const u = unpack(root.localStorage && root.localStorage.getItem(LS_KEY)); if (u) cands.push(Object.assign(u, { src: 'tarayıcı deposu (yedek)' })); } catch (e) { }
    for (const k of LEGACY_KEYS) {
      try { const t = root.localStorage && root.localStorage.getItem(k); const u = unpack(t); if (u) cands.push(Object.assign(u, { src: 'eski sürüm (localStorage)', savedAt: u.savedAt || 1 })); } catch (e) { }
    }
    if (!cands.length && fsAvailable()) {
      const bks = (await list(BK_DIR)).filter(f => /^yedek-.*\.json$/.test(f)).sort().reverse();
      for (const f of bks) { try { const u = unpack(await readText(BK_DIR + '/' + f)); if (u) { cands.push(Object.assign(u, { src: 'otomatik yedek (' + f + ')' })); break; } } catch (e) { } }
    }
    // Depo okunamadıysa ve elde ondan yeni bir kopya yoksa "boş" sayılmaz: hata verilir, hiçbir şey yazılmaz.
    if (idbErr && !(fsAvailable() && cands.length) && !cands.some(c => c.savedAt >= (markTs() || 1))) {
      let skip = ''; try { skip = root.sessionStorage.getItem('hmstock-bos'); } catch (e) { }
      if (!skip) throw new Error(idbErr);
    }
    if (!cands.length) return null;
    cands.sort((a, b) => b.savedAt - a.savedAt);
    // Yeni kopya, depodaki dolu kaydın yerine geçecekse önce o kayıt ayrı saklanır.
    if (idbText && !/^(tarayıcı deposu|dosya)$/.test(cands[0].src)) await undoCopy(idbText);
    return { raw: cands[0].raw, src: cands[0].src, savedAt: cands[0].savedAt, sources: cands.map(c => c.src), tok };
  }

  /** Merkeze bağlıyken telefonun kendi kaydını okur (yazmaz). */
  async function loadLocal() { const h = [hub.on, hub.remote]; hub.on = hub.remote = false; try { return await load(); } finally { [hub.on, hub.remote] = h; } }

  /* ---------- Yedekler ---------- */
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const stamp = () => { const d = new Date(); return today().replace(/-/g, '') + '-' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0'); };
  /* Dosya sistemi yoksa (htmltoapk vb.) günlük anlık görüntüler IndexedDB'de tutulur.
     Uygulama silinmesine karşı korumaz, ama yanlış geri yükleme / yanlışlıkla silme gibi durumlara karşı korur. */
  async function idbDailyBackup(D, keep, force) {
    const name = 'yedek-' + today() + '.json';
    const keys = (await idbKeys()).filter(k => /^yedek-.*\.json$/.test(k)).sort();
    if (!force && keys.includes(name)) return { ok: true, skipped: true };
    try { await idbPut(pack(D), name); } catch (e) { return { ok: false, reason: errMsg(e) }; }
    const all = keys.includes(name) ? keys : keys.concat([name]).sort();
    const n = Math.max(1, keep || 14);
    for (const k of all.slice(0, Math.max(0, all.length - n))) await idbDel(k);
    return { ok: true, name, where: 'idb' };
  }
  async function dailyBackup(D, keep, force) {
    if (!fsAvailable()) return idbDailyBackup(D, keep, force);
    const name = 'yedek-' + today() + '.json';
    const files = (await list(BK_DIR)).filter(f => /^yedek-.*\.json$/.test(f)).sort();
    if (!force && files.includes(name)) return { ok: true, skipped: true };
    try { await writeText(BK_DIR + '/' + name, pack(D)); }
    catch (e) { return { ok: false, reason: errMsg(e) }; }
    const all = files.includes(name) ? files : files.concat([name]).sort();
    const n = Math.max(1, keep || 14);
    for (const f of all.slice(0, Math.max(0, all.length - n))) { try { await del(BK_DIR + '/' + f); } catch (e) { } }
    return { ok: true, name };
  }
  /** Geri yükleme öncesi kopya: her seferinde ayrı ad, günlük yedekle karışmaz; son 10 tanesi saklanır. text yoksa depodaki ham kayıt kopyalanır. */
  async function undoCopy(text) {
    try {
      if (!text) text = await idbGet(); if (!text) return { ok: true, skipped: true };
      const d = new Date(), name = 'geri-' + today() + '-' + [d.getHours(), d.getMinutes(), d.getSeconds()].map(x => String(x).padStart(2, '0')).join('') + String(d.getMilliseconds()).padStart(3, '0') + '.json';
      if (fsAvailable()) await writeText(BK_DIR + '/' + name, text); else await idbPut(text, name);
      const old = (fsAvailable() ? await list(BK_DIR) : await idbKeys()).filter(f => /^geri-.*\.json$/.test(f)).sort();
      for (const f of old.slice(0, Math.max(0, old.length - 10))) { try { if (fsAvailable()) await del(BK_DIR + '/' + f); else await idbDel(f); } catch (e) { } }
      return { ok: true, name };
    } catch (e) { return { ok: false, reason: errMsg(e) }; }
  }
  /** Yedek mi? Uygunsa '' , değilse nedeni. Geri yükleme bu denetimden geçmeden veriye dokunmaz. */
  function checkBackup(o, ver) {
    const obj = x => !!x && typeof x === 'object' && !Array.isArray(x), d = o && o.D ? o.D : o, bad = 'Bu dosya bir StokShizu yedeği değil.';
    if (!obj(o) || !obj(d) || (o.app && o.app !== 'hmstock') || !obj(d.items) || !Array.isArray(d.moves)) return bad;
    if (Object.values(d.items).some(x => !obj(x))) return bad;
    if (Math.max(+o.ver || 0, +d.ver || 0) > ver) return 'Bu yedek daha yeni bir sürümden. Önce uygulamayı güncelleyin.';
    return '';
  }
  async function listBackups() {
    const day = f => f.replace(/^(yedek|geri)-/, '');
    return (fsAvailable() ? await list(BK_DIR) : await idbKeys()).filter(f => /^(yedek|geri)-.*\.json$/.test(f)).sort((a, b) => day(a) < day(b) ? 1 : -1);
  }
  async function readBackup(name) {
    const u = unpack(fsAvailable() ? await readText(BK_DIR + '/' + name) : await idbGet(name));
    return u ? u.raw : null;
  }
  /** Herkese açık Belgeler/StokShizu klasörüne yedek — uygulama kaldırılsa da silinmez. */
  async function exportToDocuments(D) {
    if (!fsAvailable()) return { ok: false, reason: 'no-fs' };
    const name = 'stokshizu-yedek-' + stamp() + '.json';
    try { await writeText(DOC_DIR + '/' + name, pack(D), 'DOCUMENTS'); return { ok: true, path: 'Belgeler/' + DOC_DIR + '/' + name }; }
    catch (e) { return { ok: false, reason: errMsg(e) }; }
  }
  async function test() {
    if (!fsAvailable()) return { ok: false, reason: 'no-bridge' };
    try {
      const s = String(Date.now());
      await writeText(DIR + '/test.txt', s);
      const r = await readText(DIR + '/test.txt');
      return { ok: r === s, reason: r === s ? 'ok' : 'mismatch' };
    } catch (e) { return { ok: false, reason: errMsg(e) }; }
  }
  function clearLegacy() { for (const k of LEGACY_KEYS) { try { root.localStorage.removeItem(k); } catch (e) { } } }

  root.SSStore = {
    DIR, MAIN, BK_DIR, DOC_DIR, fsAvailable, save, load, loadLocal, hub, useHub, seen, onOther, watch, scans, sendScan, hubInfo, hubState, ai, lastResult, dailyBackup, undoCopy, checkBackup, listBackups, readBackup,
    login, logout, setupAccounts, setSession, account, authHeaders,
    exportToDocuments, test, clearLegacy, pack, unpack,
    kvGet: idbGet, kvPut: idbPut, kvDel: idbDel,   // bu cihaza özel küçük kayıtlar (yedek anahtarı); yedeğe girmez
    fs: { mkdir, writeText, writeBase64, readText, del, list, exists }
  };
})(typeof self !== 'undefined' ? self : this);

