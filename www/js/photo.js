/* StokShizu — ürün fotoğrafları.
 * Hangi fotoğrafın hangi ürüne ait olduğu stok verisinde durur: D.items[sku].photos = [id, …] (ilki kapak).
 * Görüntüler veriye gömülmez (telefonun tarayıcı deposu birkaç MB ile sınırlı): her cihaz fotoğrafları
 * IndexedDB'de saklar; bilgisayara bağlıysa (merkez) /api/foto üzerinden yükler ve eksikleri oradan indirir.
 * Yüklenemeyen fotoğraf bekleyenler listesine girer, bağlantı gelince yeniden gönderilir. */
(function (root) {
  'use strict';
  const DB = 'hmstock-foto', ST = 'img', PEND = 'bekleyen';
  const MAXS = 1280, Q = 0.82;                      // uzun kenar en fazla 1280 px, JPEG kalite 0,82 (~120–250 KB)
  // Merkeze bağlı telefonda ayrı depo: telefonun kendi fotoğrafları ve bekleyen işleri merkeze karışmaz.
  const dbs = {};
  const db = () => { const s = S(); return dbOpen(s && s.hub && s.hub.base ? DB + '-merkez' : DB); };
  function dbOpen(name) {
    if (dbs[name]) return dbs[name];
    return dbs[name] = new Promise((res, rej) => {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains(ST)) d.createObjectStore(ST); if (!d.objectStoreNames.contains(PEND)) d.createObjectStore(PEND); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  /** Telefonun kendi deposundaki fotoğraf (merkeze bağlıyken de). */
  async function phoneBlob(id) { const d = await dbOpen(DB); return new Promise((res, rej) => { const q = d.transaction(ST, 'readonly').objectStore(ST).get(id); q.onsuccess = () => res(q.result || null); q.onerror = () => rej(q.error); }); }
  async function tx(store, mode, fn) {
    const d = await db();
    return new Promise((res, rej) => { const t = d.transaction(store, mode), s = t.objectStore(store), q = fn(s); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); });
  }
  const idbGet = id => tx(ST, 'readonly', s => s.get(id));
  const idbPut = (id, b) => tx(ST, 'readwrite', s => s.put(b, id));
  const idbDel = id => tx(ST, 'readwrite', s => s.delete(id));
  const pendAdd = (id, op) => tx(PEND, 'readwrite', s => s.put(op, id));
  const pendDel = id => tx(PEND, 'readwrite', s => s.delete(id));
  const pendAll = () => tx(PEND, 'readonly', s => s.getAllKeys()).then(async keys => { const out = []; for (const k of keys || []) out.push([k, await tx(PEND, 'readonly', s => s.get(k))]); return out; });

  const S = () => root.SSStore;
  const hubOn = () => !!(S() && S().hub && S().hub.on && S().authHeaders);
  const newId = () => 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  /** Dosyayı (kamera / galeri) yönünü düzelterek küçültür, JPEG Blob döner. */
  async function compress(file) {
    let bmp = null;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { }
    if (!bmp) bmp = await new Promise((res, rej) => { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => { URL.revokeObjectURL(u); res(im); }; im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Görüntü okunamadı.')); }; im.src = u; });
    const w0 = bmp.width, h0 = bmp.height, k = Math.min(1, MAXS / Math.max(w0, h0)), w = Math.round(w0 * k), h = Math.round(h0 * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, w, h);
    if (bmp.close) bmp.close();
    return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('Görüntü sıkıştırılamadı.')), 'image/jpeg', Q));
  }

  async function upload(id, blob) {
    const r = await fetch((S().hub.base || '') + '/api/foto/' + id, { method: 'PUT', headers: Object.assign({ 'Content-Type': 'image/jpeg' }, S().authHeaders()), body: blob });
    if (!r.ok) throw new Error('HTTP ' + r.status);
  }
  async function remoteDel(id) {
    const r = await fetch((S().hub.base || '') + '/api/foto/' + id, { method: 'DELETE', headers: S().authHeaders() });
    if (!r.ok && r.status !== 404) throw new Error('HTTP ' + r.status);
  }
  /** Yeni fotoğraf: sıkıştırır, cihaza kaydeder, merkeze gönderir. id döner. */
  async function add(file) {
    const blob = await compress(file), id = newId();
    await idbPut(id, blob);
    urls.set(id, URL.createObjectURL(blob));
    if (hubOn()) { try { await upload(id, blob); } catch (e) { await pendAdd(id, 'put'); } }
    else await pendAdd(id, 'put');
    return id;
  }
  async function remove(id) {
    try { await idbDel(id); } catch (e) { }
    const u = urls.get(id); if (u) { URL.revokeObjectURL(u); urls.delete(id); }
    if (hubOn()) { try { await remoteDel(id); await pendDel(id); } catch (e) { await pendAdd(id, 'del'); } }
    else await pendAdd(id, 'del');
  }
  /** Bekleyen yükleme ve silmeleri merkeze gönderir. */
  async function flush() {
    if (!hubOn()) return 0;
    let n = 0;
    for (const [id, op] of await pendAll()) {
      try {
        if (op === 'del') await remoteDel(id);
        else { const b = await idbGet(id); if (b) await upload(id, b); }
        await pendDel(id); n++;
      } catch (e) { break; }
    }
    return n;
  }

  const urls = new Map(), loading = new Map();
  /** Fotoğrafın adresi (blob: URL). Cihazda yoksa merkezden indirip saklar; bulunamazsa null. */
  function url(id) {
    if (!id) return Promise.resolve(null);
    if (urls.has(id)) return Promise.resolve(urls.get(id));
    if (loading.has(id)) return loading.get(id);
    const p = (async () => {
      let b = null;
      try { b = await idbGet(id); } catch (e) { }
      if (!b && hubOn()) {
        try { const r = await fetch((S().hub.base || '') + '/api/foto/' + id, { headers: S().authHeaders() }); if (r.ok) { b = await r.blob(); await idbPut(id, b); } } catch (e) { }
      }
      loading.delete(id);
      if (!b) return null;
      const u = URL.createObjectURL(b); urls.set(id, u); return u;
    })();
    loading.set(id, p);
    return p;
  }
  const cached = id => urls.get(id) || null;
  async function blob(id) { await url(id); let b = null; try { b = await idbGet(id); } catch (e) { } return b; }

  /** Kap içindeki <img data-ph="id"> öğelerini doldurur; yüklenince .on sınıfıyla belirir. */
  function hydrate(rootEl) {
    (rootEl || document).querySelectorAll('img[data-ph]:not([data-phok])').forEach(im => {
      im.dataset.phok = '1';
      const id = im.dataset.ph, done = () => { im.classList.add('on'); const f = im.closest('.ph-frame'); if (f) f.classList.add('has'); };
      im.addEventListener('load', done, { once: true });
      const c = cached(id);
      if (c) { im.src = c; if (im.complete) done(); return; }
      url(id).then(u => { if (u) im.src = u; else { const f = im.closest('.ph-frame'); if (f) f.classList.add('miss'); } });
    });
  }

  /** Yedekten gelen fotoğraf: aynı kimlikle saklanır, merkez varsa sonra yüklenir. */
  const put = async (id, b) => { await idbPut(id, b); await pendAdd(id, 'put'); };
  root.SSPhoto = { put, phoneBlob, add, remove, url, cached, blob, hydrate, flush, compress };
})(typeof self !== 'undefined' ? self : this);
/* Ekrana gelen fotoğraf kutularını kendiliğinden doldur (liste, kart, pencere ne olursa). */
(function () {
  if (typeof document === 'undefined') return;
  const go = () => {
    if (!self.SSPhoto) return;
    SSPhoto.hydrate(document);
    let q = 0;
    new MutationObserver(() => { if (q) return; q = requestAnimationFrame(() => { q = 0; SSPhoto.hydrate(document); }); })
      .observe(document.body, { childList: true, subtree: true });
    setTimeout(() => SSPhoto.flush().catch(() => { }), 4000);
    setInterval(() => SSPhoto.flush().catch(() => { }), 120000);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();

