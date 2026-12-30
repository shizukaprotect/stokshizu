/* StokShizu — barkod üretimi (saf fonksiyonlar; tarayıcıda window.SSBarcode, Node testlerinde require).
 *
 *  - EAN-13, EAN-8, UPC-A: kontrol hanesi hesaplanır ve doğrulanır.
 *  - Harf ya da farklı uzunluk içeren kodlar Code 128 ile çizilir (yalnız rakam ve çift uzunlukta Code C).
 *  - Mağaza içi barkod: GS1'in mağaza içi kullanıma ayırdığı "20" önekiyle, benzersiz EAN-13 üretir.
 *  - encode() çubuk dizisini ('1' siyah, '0' beyaz modül) döndürür; svg() okutulabilir SVG çizer.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SSBarcode = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------------- EAN / UPC ---------------- */
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
  const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
  const R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
  const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

  /** Veri hanelerinin (kontrol hanesi hariç) GS1 kontrol hanesi: sağdan başlayarak 3,1,3,1… ağırlık. */
  function checkDigit(data) {
    let s = 0;
    for (let i = data.length - 1, w = 3; i >= 0; i--, w = 4 - w) s += (+data[i]) * w;
    return String((10 - s % 10) % 10);
  }
  const digits = s => /^\d+$/.test(s);
  /** EAN-13 / EAN-8 / UPC-A kodunun kontrol hanesi doğru mu? */
  function isValidGTIN(code) {
    code = String(code || '').trim();
    if (!digits(code) || ![8, 12, 13].includes(code.length)) return false;
    return checkDigit(code.slice(0, -1)) === code.slice(-1);
  }
  /** Girilen koda göre tür ve (varsa) doğrulama bilgisi. */
  function inspect(code) {
    code = String(code || '').trim();
    if (!code) return { type: null };
    if (digits(code) && [8, 12, 13].includes(code.length)) {
      const want = checkDigit(code.slice(0, -1)), ok = want === code.slice(-1);
      const type = code.length === 13 ? 'EAN-13' : code.length === 8 ? 'EAN-8' : 'UPC-A';
      const r = { type: ok ? type : 'Code 128', gtin: type, valid: ok, expected: ok ? null : code.slice(0, -1) + want };
      if (!ok && code.length === 12) r.complete = code + checkDigit(code);   // 12 hane: UPC-A değilse EAN-13'ün ilk 12 hanesi olabilir
      return r;
    }
    const r = { type: /^[\x20-\x7E]+$/.test(code) ? 'Code 128' : null };
    // 7 ya da 12 rakam: kontrol hanesi eksik olabilir → tamamlanmış EAN-8 / EAN-13 önerilir
    if (digits(code) && (code.length === 7 || code.length === 12)) r.complete = code + checkDigit(code);
    return r;
  }

  function ean13(code) {
    const f = +code[0], par = PARITY[f];
    let m = '101';
    for (let i = 1; i <= 6; i++) m += (par[i - 1] === 'L' ? L : G)[+code[i]];
    m += '01010';
    for (let i = 7; i <= 12; i++) m += R[+code[i]];
    return m + '101';
  }
  function ean8(code) {
    let m = '101';
    for (let i = 0; i < 4; i++) m += L[+code[i]];
    m += '01010';
    for (let i = 4; i < 8; i++) m += R[+code[i]];
    return m + '101';
  }

  /* ---------------- Code 128 ---------------- */
  const C128 = ['212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313', '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111', '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412', '211214', '211232'];
  const STOP = '2331112';
  const widths = w => { let m = ''; for (let i = 0; i < w.length; i++) m += (i % 2 ? '0' : '1').repeat(+w[i]); return m; };
  function code128(text) {
    const vals = [];
    if (digits(text) && text.length >= 4 && text.length % 2 === 0) {
      vals.push(105);                                        // Start C: rakam çiftleri
      for (let i = 0; i < text.length; i += 2) vals.push(+text.slice(i, i + 2));
    } else {
      vals.push(104);                                        // Start B: ASCII 32–126
      for (const ch of text) { const c = ch.charCodeAt(0); if (c < 32 || c > 126) throw new Error('Code 128 bu karakteri desteklemiyor: ' + ch); vals.push(c - 32); }
    }
    let sum = vals[0];
    for (let i = 1; i < vals.length; i++) sum += vals[i] * i;
    vals.push(sum % 103);
    return vals.map(v => widths(C128[v])).join('') + widths(STOP);
  }

  /** Koda uygun sembolojiyle çubukları üretir. */
  function encode(code) {
    code = String(code || '').trim();
    if (!code) throw new Error('Barkod boş.');
    if (digits(code) && code.length === 13 && isValidGTIN(code)) return { type: 'EAN-13', modules: ean13(code), text: code, quiet: 11 };
    if (digits(code) && code.length === 12 && isValidGTIN(code)) return { type: 'UPC-A', modules: ean13('0' + code), text: code, quiet: 11, upc: true };
    if (digits(code) && code.length === 8 && isValidGTIN(code)) return { type: 'EAN-8', modules: ean8(code), text: code, quiet: 7 };
    return { type: 'Code 128', modules: code128(code), text: code, quiet: 10 };
  }

  /** Çubuk dizisini dikdörtgen listesine çevirir: [{x, w, guard}] (modül biriminde). */
  function bars(enc) {
    const out = [], m = enc.modules, n = m.length;
    const guardAt = i => enc.type === 'Code 128' ? false :
      enc.type === 'EAN-8' ? (i < 3 || (i >= 31 && i < 36) || i >= 64) :
      enc.type === 'UPC-A' ? (i < 10 || (i >= 45 && i < 50) || i >= 85) :   // UPC-A: ilk ve son hanenin çubukları da uzun
      (i < 3 || (i >= 45 && i < 50) || i >= 92);
    for (let i = 0; i < n;) {
      if (m[i] === '1') { let j = i; while (j < n && m[j] === '1') j++; out.push({ x: i, w: j - i, guard: guardAt(i) }); i = j; } else i++;
    }
    return out;
  }

  /** Çubukların altındaki rakamların yeri (GS1 düzeni). x: sembolün sol kenarından (sessiz bölge dahil) modül cinsinden.
   *  Parçalar birleştirilince her zaman enc.text'in kendisidir; yani basılan rakamlar kodlanan rakamlarla aynıdır. */
  function textLayout(enc) {
    const q = enc.quiet, t = enc.text;
    if (enc.type === 'EAN-13') return [{ x: q - 2, s: t[0], a: 'end' }, { x: q + 24, s: t.slice(1, 7), a: 'middle' }, { x: q + 71, s: t.slice(7), a: 'middle' }];
    if (enc.type === 'UPC-A') return [{ x: q - 2, s: t[0], a: 'end', small: true }, { x: q + 27.5, s: t.slice(1, 6), a: 'middle' }, { x: q + 67.5, s: t.slice(6, 11), a: 'middle' }, { x: q + 97, s: t[11], a: 'start', small: true }];
    if (enc.type === 'EAN-8') return [{ x: q + 17, s: t.slice(0, 4), a: 'middle' }, { x: q + 50, s: t.slice(4), a: 'middle' }];
    return [{ x: (enc.modules.length + 2 * q) / 2, s: t, a: 'middle' }];
  }

  /** Okutulabilir SVG. opts: {module: modül genişliği, height: çubuk yüksekliği, font, color, bg} */
  function svg(code, opts) {
    const o = Object.assign({ module: 2, height: 64, font: 'ui-monospace,Consolas,monospace', color: '#000', bg: '#fff', text: true }, opts || {});
    const enc = encode(code), q = enc.quiet, mw = o.module, W = (enc.modules.length + q * 2) * mw;
    const th = o.text ? Math.round(mw * 9) : 0, H = o.height + th + mw * 2;
    let r = '';
    for (const b of bars(enc)) r += '<rect x="' + ((b.x + q) * mw) + '" y="' + mw + '" width="' + (b.w * mw) + '" height="' + (o.height + (b.guard && o.text ? th * 0.55 : 0)) + '"/>';
    let t = '';
    if (o.text) {
      const fs = mw * 8.2, ty = o.height + mw + th * 0.95;
      t = textLayout(enc).map(p => '<text x="' + (p.x * mw) + '" y="' + ty + '" font-size="' + (p.small ? fs * 0.8 : fs) + '" text-anchor="' + p.a + '">' + esc(p.s) + '</text>').join('');
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' + enc.type + ' barkod ' + esc(enc.text) + '">' +
      '<rect width="100%" height="100%" fill="' + o.bg + '"/><g fill="' + o.color + '">' + r + '</g><g fill="' + o.color + '" font-family="' + o.font + '">' + t + '</g></svg>';
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /** Mağaza içi benzersiz EAN-13: "20" + 10 hane + kontrol hanesi. taken(code) true dönerse yenisi denenir. */
  function internal(taken, rnd) {
    rnd = rnd || Math.random;
    for (let k = 0; k < 1000; k++) {
      let body = '20';
      for (let i = 0; i < 10; i++) body += Math.floor(rnd() * 10);
      const code = body + checkDigit(body);
      if (!taken || !taken(code)) return code;
    }
    throw new Error('Benzersiz barkod üretilemedi.');
  }

  return { checkDigit, isValidGTIN, inspect, encode, bars, textLayout, svg, internal };
});

