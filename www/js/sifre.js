/* StokShizu — parolalı yedek (SSSifre). Yalnız WebCrypto kullanılır; kendi yazdığımız şifreleme yoktur.
 * Parola -> PBKDF2-SHA256 (TUR tekrar) -> ana anahtar -> HKDF ile dosyaya özel AES-256-GCM anahtarı.
 * Dosya: "SHZSIFRE1\n" + bir satır JSON {it, tuz, dtuz, boy} + parçalar. Her parça (en çok PARCA bayt + 16 etiket)
 * sırasını ve son olup olmadığını doğrulamaya katar: parça eksiltilemez, yer değiştiremez.
 * Cihazda parola saklanmaz; dışarı alınamayan (extractable: false) ana anahtar saklanır. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(root); else root.SSSifre = f(root); })(typeof self !== 'undefined' ? self : globalThis, function (root) {
  'use strict';
  const IM = 'SHZSIFRE1\n', TUR = 600000, MAX_TUR = 5000000, PARCA = 4 * 1048576, ET = 16, KUTU = 'yedek-anahtari', EN_AZ = 8;
  const te = new TextEncoder(), td = new TextDecoder(), sub = () => (root.crypto && root.crypto.subtle) || null;
  const b64 = u => { let s = ''; for (const b of u) s += String.fromCharCode(b); return btoa(s); }, un = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const rnd = n => root.crypto.getRandomValues(new Uint8Array(n));
  const err = (kod, m) => Object.assign(new Error(m), { kod });
  const YOK = 'Bu tarayıcı adresinde şifreleme çalışmıyor. Uygulamayı telefondaki sürümden ya da https adresinden açın.';
  const var_ = () => !!sub();

  /** Parolayı ana anahtara çevirir: {it, tuz, key}. Aynı tuz ve tekrar sayısı aynı anahtarı verir. */
  async function anahtar(parola, tuz, it) {
    if (!sub()) throw err('yok', YOK);
    tuz = tuz || rnd(16); it = it || TUR;
    const p = await sub().importKey('raw', te.encode(String(parola).normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
    const bits = await sub().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: tuz, iterations: it }, p, 256);
    return { it, tuz: b64(tuz), key: await sub().importKey('raw', bits, 'HKDF', false, ['deriveKey']) };
  }
  const dosyaKey = (a, dtuz, use) => sub().deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: dtuz, info: te.encode('stokshizu-yedek') }, a.key, { name: 'AES-GCM', length: 256 }, false, use);
  const par = (bas, i, son) => { const iv = new Uint8Array(12), n = new Uint8Array(5); new DataView(iv.buffer).setUint32(8, i); new DataView(n.buffer).setUint32(0, i); n[4] = son ? 1 : 0; const a = new Uint8Array(bas.length + 5); a.set(bas); a.set(n, bas.length); return { name: 'AES-GCM', iv, additionalData: a, tagLength: ET * 8 }; };

  /** Blob -> şifreli Blob. Parça parça okunur: fotoğraflı yedek yüzlerce MB olabilir. */
  async function kilitle(blob, a) {
    if (!sub()) throw err('yok', YOK);
    const dtuz = rnd(16), bas = te.encode(IM + JSON.stringify({ it: a.it, tuz: a.tuz, dtuz: b64(dtuz), boy: blob.size }) + '\n'), k = await dosyaKey(a, dtuz, ['encrypt']), out = [bas], n = Math.max(1, Math.ceil(blob.size / PARCA));
    for (let i = 0; i < n; i++) out.push(new Blob([await sub().encrypt(par(bas, i, i === n - 1), k, await blob.slice(i * PARCA, (i + 1) * PARCA).arrayBuffer())]));
    return new Blob(out, { type: 'application/octet-stream' });
  }
  /** Şifreli dosyanın başlığı ya da null (şifresiz dosya). */
  async function baslik(blob) {
    const u = new Uint8Array(await blob.slice(0, 400).arrayBuffer()); if (td.decode(u.subarray(0, IM.length)) !== IM) return null;
    const e = u.indexOf(10, IM.length); let h = null; try { h = JSON.parse(td.decode(u.subarray(IM.length, e))); } catch (x) { }
    if (e < 0 || !h || !(h.it >= 1000 && h.it <= MAX_TUR) || !(h.boy >= 0) || typeof h.tuz !== 'string' || typeof h.dtuz !== 'string') throw err('bozuk', 'Şifreli yedeğin başı bozuk.');
    return { h, bas: u.slice(0, e + 1) };
  }
  async function ac(blob, a) {
    const b = await baslik(blob); if (!b) return blob; if (!sub()) throw err('yok', YOK);
    const n = Math.max(1, Math.ceil(b.h.boy / PARCA)), out = [];
    if (blob.size !== b.bas.length + b.h.boy + n * ET) throw err('bozuk', 'Şifreli yedek eksik ya da bozuk; dosyanın tamamı inmemiş olabilir.');
    const k = await dosyaKey(a, un(b.h.dtuz), ['decrypt']);
    for (let i = 0, p = b.bas.length; i < n; i++, p += PARCA + ET) {
      try { out.push(new Blob([await sub().decrypt(par(b.bas, i, i === n - 1), k, await blob.slice(p, p + PARCA + ET).arrayBuffer())])); }
      catch (e) { throw i ? err('bozuk', 'Şifreli yedek bozulmuş.') : err('parola', 'Parola yanlış ya da dosya bozulmuş.'); }
    }
    return new Blob(out);
  }
  /** Parolayla açar. */
  async function parolaIle(blob, parola) { const b = await baslik(blob); return b ? ac(blob, await anahtar(parola, un(b.h.tuz), b.h.it)) : blob; }
  /** Bu cihazda saklı anahtarla açmayı dener; başka parolayla kilitlenmişse null. */
  async function sakliIle(blob) { const b = await baslik(blob); if (!b) return blob; const a = await oku(); return a && a.tuz === b.h.tuz && a.it === b.h.it ? ac(blob, a) : null; }

  /* ---------- bu cihazdaki anahtar ---------- */
  const S = () => root.SSStore; let memo;
  async function oku() { if (memo === undefined) { const x = S() ? await S().kvGet(KUTU) : null; memo = x && x.key ? x : null; } return memo; }
  async function koy(parola) { const a = await anahtar(parola); await S().kvPut(a, KUTU); memo = a; return a; }
  async function kaldir() { await S().kvDel(KUTU); memo = null; }
  /** Yedek alınırken: parola kuruluysa kilitler, değilse aynısını verir. */
  async function yedek(blob) { const a = await oku(); return a ? kilitle(blob, a) : blob; }
  const denetle = (p, q) => { p = String(p || ''); return p.trim().length < EN_AZ ? 'Parola en az ' + EN_AZ + ' karakter olmalı.' : /^(.)\1+$/.test(p) || /^(12345678|123456789|1234567890)$/.test(p) ? 'Bu parola çok kolay; başka bir parola yazın.' : p !== q ? 'İki parola aynı değil.' : ''; };
  return { TUR, PARCA, EN_AZ, var: var_, anahtar, kilitle, baslik, ac, parolaIle, sakliIle, oku, koy, kaldir, yedek, denetle, acikMi: () => !!memo };
});
