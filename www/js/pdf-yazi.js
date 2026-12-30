/* StokShizu — PDF yazısı ve dosyası (SSPdfYazi). DOM kullanmaz.
 * Yazı tipi (DM Sans, pdf-yazi-veri.js) PDF'e gömülür: gömülmemiş Helvetica'da pdfium (Chrome, Android) ğ, ş, İ
 * harflerini boş bırakıyordu. Yazı seçilebilir ve aranabilir (ToUnicode). Genişlikler yazı tipinin kendi ölçüleridir.
 *   text(x, y, punto, 'F1'|'F2', metin)  içerik akışına yazı (F2 kalın; x, y sol alttan, taban çizgisi)
 *   w(metin, punto, kalın)  fit(metin, genişlik, punto, kalın)  wrap(metin, genişlik, punto, kalın)
 *   file([içerik akışı], W, H) → Uint8Array */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SSPdfYazi = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  let V = null, G = null;                 // G: karakter kodu → harf şekli
  function data() {
    if (V) return V;
    V = root.SSPdfYaziVeri || (typeof require === 'function' ? require('./pdf-yazi-veri.js') : null);
    if (!V) throw new Error('PDF yazı tipi yüklenemedi');
    G = new Map(); for (const [u, g, n] of V.cmap) for (let i = 0; i < n; i++) G.set(u + i, g + i);
    return V;
  }
  // Yazı tipinde olmayan işaretlerin okunur karşılığı
  const SUB = { '₺': 'TL ', '€': 'EUR ', '−': '-', '→': '->', '⇄': '<>', '▲': '+', '▼': '-', '✓': '+', '⟲': '', '\u202f': ' ', '\u00a0': ' ', '\ufe0f': '' };
  const one = ch => { const c = ch.codePointAt(0); if (c < 32) return ' '; if (G.has(c)) return ch; const b = ch.normalize('NFD'); return b !== ch && G.has(b.codePointAt(0)) ? b[0] : null; };
  /** Metni yazı tipinin yazabildiği biçime çevirir; yazılamayan harf (Kiril, Arap…) '?' olur. */
  function clean(s) {
    data(); let o = '';
    for (const ch of String(s == null ? '' : s).normalize('NFC').replace(/[\r\n\t]+/g, ' ')) { const x = SUB[ch] !== undefined ? SUB[ch] : one(ch); o += x == null ? '?' : x; }
    return o;
  }
  /** Metnin tamamı bu yazı tipiyle yazılabilir mi? */
  function can(s) { data(); for (const ch of new Set(String(s).normalize('NFC'))) if (SUB[ch] === undefined && one(ch) == null) return false; return true; }
  const gids = s => Array.from(clean(s), ch => G.get(ch.codePointAt(0)) || 0);
  function w(s, z, b) { const a = data().faces[b ? 1 : 0].w; let n = 0; for (const g of gids(s)) n += a[g]; return n * z / 1000; }
  const hex4 = n => n.toString(16).padStart(4, '0');
  const text = (x, y, z, f, s) => 'BT /' + f + ' ' + (+z.toFixed(2)) + ' Tf ' + x.toFixed(2) + ' ' + y.toFixed(2) + ' Td <' + gids(s).map(hex4).join('') + '> Tj ET\n';
  function fit(s, max, z, b) {
    s = String(s == null ? '' : s); if (w(s, z, b) <= max) return s;
    const ch = [...s]; while (ch.length > 1 && w(ch.join('') + '…', z, b) > max) ch.pop();
    return ch.join('').trimEnd() + '…';
  }
  function wrap(s, max, z, b) {
    s = String(s == null ? '' : s); if (w(s, z, b) <= max) return s ? [s] : [];
    const out = []; let line = '';
    for (let word of s.split(/\s+/)) {
      const t = line ? line + ' ' + word : word;
      if (w(t, z, b) <= max) { line = t; continue; }
      if (line) out.push(line);
      while (w(word, z, b) > max && [...word].length > 1) { const ch = [...word]; let n = ch.length - 1; while (n > 1 && w(ch.slice(0, n).join(''), z, b) > max) n--; out.push(ch.slice(0, n).join('')); word = ch.slice(n).join(''); }
      line = word;
    }
    if (line) out.push(line);
    return out;
  }
  function toUnicode() {
    const seen = new Map(); G.forEach((g, u) => { if (!seen.has(g)) seen.set(g, u); });
    const l = [...seen].filter(x => x[0]).sort((a, b) => a[0] - b[0]).map(([g, u]) => '<' + hex4(g) + '> <' + hex4(u) + '>');
    let s = '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <ffff>\nendcodespacerange\n';
    for (let i = 0; i < l.length; i += 100) { const p = l.slice(i, i + 100); s += p.length + ' beginbfchar\n' + p.join('\n') + '\nendbfchar\n'; }
    return s + 'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend';
  }
  const bin = b => (root.atob ? root.atob(b) : Buffer.from(b, 'base64').toString('latin1'));
  /** Sayfa içeriklerinden PDF. Nesneler: 1 katalog, 2 sayfalar, 3 F1, 4 F2, 5 ToUnicode, 6-11 yazı tipi parçaları, 12+ sayfalar. */
  function file(pages, W, H) {
    const v = data(), parts = [], off = []; let len = 0;
    const put = s => { parts.push(s); len += s.length; };
    const add = (id, body) => { off[id] = len; put(id + ' 0 obj\n' + body + '\nendobj\n'); };
    const stream = (d, s) => '<< ' + d + '/Length ' + s.length + ' >>\nstream\n' + s + '\nendstream';
    put('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
    add(1, '<< /Type /Catalog /Pages 2 0 R /Lang (tr-TR) >>');
    add(2, '<< /Type /Pages /Kids [' + pages.map((_, i) => (12 + i * 2) + ' 0 R').join(' ') + '] /Count ' + pages.length + ' >>');
    v.faces.forEach((f, i) => {
      const n = 'SHIZU' + 'AB'[i] + '+DMSans-' + (i ? 'Bold' : 'Regular'), k = 6 + i * 3;
      add(3 + i, '<< /Type /Font /Subtype /Type0 /BaseFont /' + n + ' /Encoding /Identity-H /DescendantFonts [' + k + ' 0 R] /ToUnicode 5 0 R >>');
      add(k, '<< /Type /Font /Subtype /CIDFontType2 /BaseFont /' + n + ' /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ' + (k + 1) + ' 0 R /DW 500 /W [0 [' + f.w.join(' ') + ']] /CIDToGIDMap /Identity >>');
      add(k + 1, '<< /Type /FontDescriptor /FontName /' + n + ' /Flags 4 /FontBBox [' + f.box.join(' ') + '] /ItalicAngle 0 /Ascent ' + f.asc + ' /Descent ' + f.desc + ' /CapHeight 700 /StemV ' + (i ? 140 : 80) + ' /FontFile2 ' + (k + 2) + ' 0 R >>');
      add(k + 2, stream('/Filter /FlateDecode /Length1 ' + f.len + ' ', bin(f.z)));
    });
    add(5, stream('', toUnicode()));
    pages.forEach((c, i) => {
      add(12 + i * 2, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + (13 + i * 2) + ' 0 R >>');
      add(13 + i * 2, stream('', c));
    });
    const size = 12 + pages.length * 2, xo = len;
    put('xref\n0 ' + size + '\n0000000000 65535 f \n'); for (let i = 1; i < size; i++) put(String(off[i]).padStart(10, '0') + ' 00000 n \n');
    put('trailer\n<< /Size ' + size + ' /Root 1 0 R >>\nstartxref\n' + xo + '\n%%EOF');
    const u = new Uint8Array(len); let p = 0; for (const s of parts) for (let i = 0; i < s.length; i++) u[p++] = s.charCodeAt(i) & 255;
    return u;
  }
  return { clean, can, w, text, fit, wrap, file };
});
