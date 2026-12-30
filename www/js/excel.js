/* StokShizu — Excel ve CSV (SSExcel). Dış kütüphane yoktur.
 * Okur : .xlsx dosyasının ilk sayfası ve CSV/TSV metni (UTF-8, UTF-16, Windows-1254). Eski .xls okunmaz.
 * Yazar: tek sayfalı .xlsx; metin hücreleri metin olarak yazılır, formül hiç üretilmez.
 * Dosya güvenilmez sayılır: boyut, sayfa ve hücre sınırları vardır, satırlar prototipsiz nesnedir. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.SSExcel = f(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MAX_OUT = 80 * 1048576, MAX_ROWS = 100000, MAX_COLS = 256;
  const fail = m => { throw new Error(m); };
  const BAD = 'Dosya bozuk ya da Excel dosyası değil.';

  /* ---------- deflate açma (RFC 1951) ---------- */
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  const ORD = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  function tree(len) {
    const count = new Uint16Array(16), off = new Uint16Array(16), sym = new Uint16Array(len.length);
    for (const l of len) count[l]++; count[0] = 0;
    for (let i = 1; i < 16; i++) off[i] = off[i - 1] + count[i - 1];
    for (let i = 0; i < len.length; i++) if (len[i]) sym[off[len[i]]++] = i;
    return { count, sym };
  }
  let FIX = null;
  function inflate(src, size) {
    if (size > MAX_OUT) fail('Dosya çok büyük.');
    const out = new Uint8Array(size); let p = 0, o = 0, hold = 0, n = 0;
    const bits = k => { while (n < k) { if (p >= src.length) fail(BAD); hold |= src[p++] << n; n += 8; } const v = hold & ((1 << k) - 1); hold >>>= k; n -= k; return v; };
    const dec = t => { let c = 0, first = 0, idx = 0; for (let l = 1; l < 16; l++) { c |= bits(1); const k = t.count[l]; if (c - k < first) return t.sym[idx + (c - first)]; idx += k; first = (first + k) << 1; c <<= 1; } fail(BAD); };
    let last;
    do {
      last = bits(1); const ty = bits(2);
      if (ty === 0) {
        hold = 0; n = 0; const l = src[p] | src[p + 1] << 8; p += 4; if (p + l > src.length || o + l > size) fail(BAD);
        out.set(src.subarray(p, p + l), o); p += l; o += l; continue;
      }
      if (ty === 3) fail(BAD);
      let lt, dt;
      if (ty === 1) {
        if (!FIX) { const a = new Uint8Array(288); a.fill(8, 0, 144); a.fill(9, 144, 256); a.fill(7, 256, 280); a.fill(8, 280, 288); FIX = [tree(a), tree(new Uint8Array(30).fill(5))]; }
        [lt, dt] = FIX;
      } else {
        const hl = bits(5) + 257, hd = bits(5) + 1, hc = bits(4) + 4, cl = new Uint8Array(19);
        for (let i = 0; i < hc; i++) cl[ORD[i]] = bits(3);
        const ct = tree(cl), a = new Uint8Array(hl + hd);
        for (let i = 0; i < a.length;) {
          const s = dec(ct); if (s < 16) { a[i++] = s; continue; }
          const v = s === 16 ? (i ? a[i - 1] : fail(BAD)) : 0; let r = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7);
          if (i + r > a.length) fail(BAD); while (r--) a[i++] = v;
        }
        lt = tree(a.subarray(0, hl)); dt = tree(a.subarray(hl));
      }
      for (; ;) {
        const s = dec(lt); if (s === 256) break;
        if (s < 256) { if (o >= size) fail(BAD); out[o++] = s; continue; }
        if (s > 285) fail(BAD);
        const l = LB[s - 257] + bits(LE[s - 257]), d = dec(dt); if (d > 29) fail(BAD);
        const back = DB[d] + bits(DE[d]); if (back > o || o + l > size) fail(BAD);
        for (let i = 0; i < l; i++, o++) out[o] = out[o - back];
      }
    } while (!last);
    return o === size ? out : out.subarray(0, o);
  }

  /* ---------- zip ---------- */
  function unzip(u) {
    const v = new DataView(u.buffer, u.byteOffset, u.byteLength), files = new Map(), td = new TextDecoder();
    let e = u.length - 22; while (e >= 0 && e > u.length - 65600 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0 || v.getUint32(e, true) !== 0x06054b50) fail(BAD);
    let at = v.getUint32(e + 16, true), total = 0; const n = v.getUint16(e + 10, true); if (n > 2000) fail(BAD);
    for (let i = 0; i < n; i++) {
      if (at + 46 > u.length || v.getUint32(at, true) !== 0x02014b50) fail(BAD);
      const m = v.getUint16(at + 10, true), cs = v.getUint32(at + 20, true), us = v.getUint32(at + 24, true), nl = v.getUint16(at + 28, true), h = v.getUint32(at + 42, true);
      const name = td.decode(u.subarray(at + 46, at + 46 + nl)).replace(/\\/g, '/').replace(/^\//, ''), enc = v.getUint16(at + 8, true) & 1;
      files.set(name.toLowerCase(), () => {
        if (enc) fail('Dosya parolalı. Parolasını kaldırıp yeniden kaydedin.');
        if (h + 30 > u.length) fail(BAD);
        total += us; if (total > MAX_OUT) fail('Dosya çok büyük.');
        const s = h + 30 + v.getUint16(h + 26, true) + v.getUint16(h + 28, true), d = u.subarray(s, s + cs); if (d.length !== cs) fail(BAD);
        return td.decode(m === 0 ? d : m === 8 ? inflate(d, us) : fail(BAD));
      });
      at += 46 + nl + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    }
    return files;
  }

  /* ---------- xlsx okuma ---------- */
  const ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
  const chr = c => c > 0 && c <= 0x10FFFF ? String.fromCodePoint(c) : '';
  const unx = s => s.indexOf('&') < 0 ? s : s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (m, h, d, n) => h ? chr(parseInt(h, 16)) : d ? chr(+d) : ENT[n] || m);
  const attr = (s, k) => { const m = new RegExp('(?:^|\\s)(?:\\w+:)?' + k + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')').exec(s); return m ? unx(m[1] == null ? m[2] : m[1]) : ''; };
  /** <t> metinleri; Japonca okunuş (<rPh>) atlanır, _x000D_ kaçışı açılır. */
  function texts(x) {
    let o = ''; x = x.replace(/<(?:\w+:)?rPh[\s>][\s\S]*?<\/(?:\w+:)?rPh>/g, '');
    for (const m of x.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([^<]*)<\/(?:\w+:)?t>/g)) o += unx(m[1]);
    return o.replace(/_x([0-9A-Fa-f]{4})_/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
  }
  const colNo = r => { let n = 0; for (const c of r) { const k = c.charCodeAt(0) & 95; if (k < 65 || k > 90) break; n = n * 26 + k - 64; } return n - 1; };
  function readXlsx(u) {
    const z = unzip(u), get = n => { const f = z.get(n.toLowerCase()); return f ? f() : ''; };
    const wb = get('xl/workbook.xml'); if (!wb) fail(z.has('mimetype') ? 'Bu bir OpenDocument dosyası. Excel’de .xlsx olarak kaydedin.' : BAD);
    const sh = /<(?:\w+:)?sheet\s([^>]*)>/.exec(wb), rid = sh ? attr(sh[1], 'id') : ''; let path = 'xl/worksheets/sheet1.xml';
    for (const m of get('xl/_rels/workbook.xml.rels').matchAll(/<(?:\w+:)?Relationship\s([^>]*)>/g)) if (rid && attr(m[1], 'Id') === rid) { const t = attr(m[1], 'Target'); path = t[0] === '/' ? t.slice(1) : 'xl/' + t.replace(/^\.\//, ''); }
    const xml = get(path); if (!xml) fail(BAD);
    const ss = []; for (const m of get('xl/sharedStrings.xml').matchAll(/<(?:\w+:)?si(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g)) ss.push(texts(m[1] || ''));
    const rows = []; let next = 0;
    for (const r of xml.matchAll(/<(?:\w+:)?row(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
      const i = (+attr(r[1] || '', 'r') || next + 1) - 1; next = i + 1; if (!r[2]) continue; if (i >= MAX_ROWS) fail('Dosyada çok fazla satır var (en çok ' + MAX_ROWS + ').');
      const row = []; let c = -1;
      for (const m of r[2].matchAll(/<(?:\w+:)?c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
        const a = m[1] || '', ref = attr(a, 'r'); c = ref ? colNo(ref) : c + 1; if (c < 0 || c >= MAX_COLS || m[2] == null) continue;
        const t = attr(a, 't'), vm = /<(?:\w+:)?v(?:\s[^>]*)?>([^<]*)<\/(?:\w+:)?v>/.exec(m[2]), v = vm ? unx(vm[1]) : '';
        row[c] = t === 's' ? ss[+v] || '' : t === 'inlineStr' ? texts(m[2]) : t === 'e' ? '' : t === 'b' ? (v === '1' ? 'evet' : 'hayır') : t === 'str' || t === 'd' ? v : v === '' ? '' : isFinite(+v) ? +v : v;
      }
      rows[i] = row;
    }
    return rows;
  }

  /* ---------- CSV ---------- */
  function decode(u) {
    let t; if (u[0] === 0xFF && u[1] === 0xFE) t = new TextDecoder('utf-16le').decode(u); else if (u[0] === 0xFE && u[1] === 0xFF) t = new TextDecoder('utf-16be').decode(u);
    else try { t = new TextDecoder('utf-8', { fatal: true }).decode(u); } catch (e) { t = new TextDecoder('windows-1254').decode(u); }
    return t.replace(/^\uFEFF/, '');
  }
  function readCsv(t) {
    let sep = ''; const s0 = /^sep=(.)\r?\n/i.exec(t); if (s0) { sep = s0[1]; t = t.slice(s0[0].length); }
    if (!sep) { const n = { ';': 0, ',': 0, '\t': 0 }; let q = false; for (const c of t) { if (c === '"') q = !q; else if (!q) { if (c === '\n') break; if (c in n) n[c]++; } } sep = Object.keys(n).sort((a, b) => n[b] - n[a])[0]; }
    const rows = []; let row = [], cur = '', q = false, was = false;
    const cell = () => { row.push(cur); cur = ''; was = false; }, line = () => { cell(); rows.push(row); row = []; if (rows.length > MAX_ROWS) fail('Dosyada çok fazla satır var (en çok ' + MAX_ROWS + ').'); };
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"' && !cur && !was) { q = true; was = true; } else if (c === sep) cell(); else if (c === '\n') line(); else if (c === '\r') { if (t[i + 1] !== '\n') line(); } else cur += c;
    }
    if (cur || row.length) line();
    return rows;
  }

  /** Dosya baytları -> satır dizileri. */
  function read(u) {
    if (u[0] === 0x50 && u[1] === 0x4B) return readXlsx(u);
    if (u[0] === 0xD0 && u[1] === 0xCF) fail('Bu eski (.xls) ya da parolalı bir Excel dosyası. Excel’de “Farklı kaydet → .xlsx” deyin.');
    const t = decode(u); if (/^\s*</.test(t)) fail('Bu bir web sayfası ya da XML dosyası. Excel’de açıp .xlsx olarak kaydedin.');
    return readCsv(t);
  }
  /** İlk satır başlık. Boş hücre '' olur, tümü boş satırlar atlanır; adsız sütun __EMPTY adını alır. */
  function toRows(aoa) {
    const L = []; for (const r of aoa) if (r && r.some(x => x != null && x !== '')) L.push(r);
    if (!L.length) return [];
    let w = 0; for (const r of L) w = Math.max(w, r.length);
    const used = new Set(), head = Array.from({ length: Math.min(w, MAX_COLS) }, (_, i) => { const b = L[0][i] == null || L[0][i] === '' ? '__EMPTY' : String(L[0][i]); let k = b, n = 0; while (used.has(k)) k = b + '_' + (++n); used.add(k); return k; });
    return L.slice(1).map(r => { const o = Object.create(null); head.forEach((k, i) => { o[k] = r[i] == null ? '' : r[i]; }); return o; });
  }

  /* ---------- xlsx yazma ---------- */
  const X = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const colName = i => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
  let CT = null;
  function crc(u) { if (!CT) { CT = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? c >>> 1 ^ 0xEDB88320 : c >>> 1; CT[i] = c; } } let c = -1; for (let i = 0; i < u.length; i++) c = CT[(c ^ u[i]) & 255] ^ c >>> 8; return (c ^ -1) >>> 0; }
  function zip(files) {
    const te = new TextEncoder(), L = files.map(([n, t]) => ({ n: te.encode(n), d: te.encode(t) })); let size = 22; for (const f of L) size += 76 + 2 * f.n.length + f.d.length;
    const u = new Uint8Array(size), v = new DataView(u.buffer); let p = 0; const w2 = x => { v.setUint16(p, x, true); p += 2; }, w4 = x => { v.setUint32(p, x, true); p += 4; }, wb = b => { u.set(b, p); p += b.length; };
    const head = f => { w2(20); w2(0x800); w2(0); w2(0); w2(33); w4(f.c); w4(f.d.length); w4(f.d.length); w2(f.n.length); w2(0); };
    for (const f of L) { f.c = crc(f.d); f.at = p; w4(0x04034b50); head(f); wb(f.n); wb(f.d); }
    const cd = p; for (const f of L) { w4(0x02014b50); w2(20); head(f); w2(0); w2(0); w2(0); w4(0); w4(f.at); wb(f.n); }
    const cs = p - cd; w4(0x06054b50); w2(0); w2(0); w2(L.length); w2(L.length); w4(cs); w4(cd); w2(0);
    return u;
  }
  /** rows: hücre dizileri (sayı sayı, gerisi metin); widths: karakter genişlikleri. Dönen: Uint8Array */
  function write(rows, sheet, widths) {
    const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/', PK = NS + 'package/2006/', OD = NS + 'officeDocument/2006/relationships', M = NS + 'spreadsheetml/2006/main';
    let b = ''; rows.forEach((r, i) => {
      b += '<row r="' + (i + 1) + '">'; (r || []).forEach((v, j) => {
        if (v == null || v === '') return; const a = '<c r="' + colName(j) + (i + 1) + '"';
        b += typeof v === 'number' && isFinite(v) ? a + '><v>' + v + '</v></c>' : a + ' t="inlineStr"><is><t xml:space="preserve">' + X(v).slice(0, 32767) + '</t></is></c>';
      }); b += '</row>';
    });
    const cols = widths && widths.length ? '<cols>' + widths.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + Math.max(1, Math.min(255, +w || 10)) + '" customWidth="1"/>').join('') + '</cols>' : '';
    const nm = X(String(sheet || 'Sayfa1').replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 31));
    return zip([
      ['[Content_Types].xml', H + '<Types xmlns="' + PK + 'content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
      ['_rels/.rels', H + '<Relationships xmlns="' + PK + 'relationships"><Relationship Id="rId1" Type="' + OD + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', H + '<workbook xmlns="' + M + '" xmlns:r="' + OD + '"><sheets><sheet name="' + nm + '" sheetId="1" r:id="rId1"/></sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', H + '<Relationships xmlns="' + PK + 'relationships"><Relationship Id="rId1" Type="' + OD + '/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],
      ['xl/worksheets/sheet1.xml', H + '<worksheet xmlns="' + M + '">' + cols + '<sheetData>' + b + '</sheetData></worksheet>']
    ]);
  }
  return { read, toRows, readCsv, write, inflate };
});
