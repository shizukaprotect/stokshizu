/* StokShizu — sesli (ya da yazılı) Türkçe komut ayrıştırıcı. DOM yok; tarayıcıda window.SSKomut, Node testlerinde require.
 * parse(metin, { items:[{sku, brand, model, renk, code, beden?, cat?, unit?}], parties:[{id, name, kind}] }) →
 *   { kind: 'sale' | 'payment' | 'collect' | 'query' | 'unknown',
 *     lines: [{ sku, q, price, tie, unit?, total? }]  (satış; price her zaman BİRİM fiyattır. Tartılan malda söylenen
 *       toplam birime bölünür: "3 kg elma 90 liraya" → q 3, price 30, total 90; "kilosu 30 liradan" → price 30), pay: 'nakit'|'kart'|'havale'|'acik'|null, chan: 'mezat'|null,
 *     party: id|null, partyName, amount (ödeme / tahsilat), query: 'kar'|'ciro'|'borc'|'stok'|'satis'|'hedef', period: 'bugun'|'ay'|'hafta',
 *     sku (stok sorusu), text, notes: [] }
 * Sayılar yazıyla da anlaşılır: "on iki bin beş yüz" = 12500, "12 bin", "12,5 bin", "12.500", "yüz elli bin".
 * Ölçü ve model sayıları ("42 numara", "36 beden", "500 gb", "10'luk", "2 kutu 500 gr") miktar ya da fiyat sayılmaz. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SSKomut = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const low = s => String(s || '').toLocaleLowerCase('tr-TR');
  /** Eşleştirme için sadeleştirme: küçük harf, Türkçe harfler Latin'e, noktalama boşluğa. */
  const SFX = /(['’‘`´])(?:[yns]?[ıiuüae]|[yns]?[ıiuü]n|[dt][ae]n?|y?l[ae]|[yns]?[ıiuü]n[dae]+n?)(?![a-zçğıöşü0-9])/g;   // Presage'ı, Bambino'yu, TL'ye
  const norm = s => low(s).replace(SFX, '').replace(/[çğıöşü]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' }[c])).replace(/â/g, 'a').replace(/[^a-z0-9.,]+/g, ' ').trim();

  const ONES = { sifir: 0, bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9 };
  const TENS = { on: 10, yirmi: 20, otuz: 30, kirk: 40, elli: 50, altmis: 60, yetmis: 70, seksen: 80, doksan: 90 };
  const MULT = { yuz: 100, bin: 1000, milyon: 1e6 };
  const LONG = /^\d{10,}$/;   // barkod, telefon: sayı değil kod
  const GROUP = /^\d{1,3}([.,]\d{3})+([.,]\d{1,2})?$/;   // 12.500 · 12,500 · 1.250.000 · 12.500,50
  const grouped = w => GROUP.test(w) && w[0] !== '0';   // 0,500 binlik değil ondalıktır
  const isNumWord = w => w in ONES || w in TENS || w in MULT || (/^\d+([.,]\d+)?$/.test(w) && !LONG.test(w)) || grouped(w) || w === 'bucuk';
  /** Bir sözcük dizisini sayıya çevirir ("on iki bin beş yüz", "12 bin", "12,5 bin", "iki buçuk milyon"). */
  function wordsToNum(ws) {
    let total = 0, cur = 0, any = false, last = 0;
    for (const w of ws) {
      if (grouped(w)) { const c = /[.,](\d{1,2})$/.exec(w); cur += +(c ? w.slice(0, c.index) : w).replace(/[.,]/g, '') + (c ? +('.' + c[1]) : 0); any = true; last = 0; continue; }   // 12.500
      if (/^\d+([.,]\d+)?$/.test(w)) { cur += parseFloat(w.replace(',', '.')); any = true; last = 0; continue; }
      if (w in ONES) { cur += ONES[w]; any = true; last = 0; continue; }
      if (w in TENS) { cur += TENS[w]; any = true; last = 0; continue; }
      if (w === 'bucuk') { last = .5; continue; }
      if (w === 'yuz') { cur = (cur || 1) * 100; any = true; continue; }
      if (w === 'bin' || w === 'milyon') { const m = MULT[w]; total += ((cur || 1) + last) * m; cur = 0; last = 0; any = true; continue; }
    }
    return any ? total + cur + last : null;
  }
  /* ---------- Birimler ve ölçüler ---------- */
  const COUNT = ['tane', 'adet', 'kutu', 'paket', 'cift', 'set', 'koli', 'kasa', 'sise', 'kavanoz', 'teneke', 'cuval', 'torba', 'poset', 'rulo', 'top', 'tabaka', 'demet', 'deste', 'tepsi', 'dilim', 'porsiyon', 'bidon', 'tup', 'karton', 'kalip', 'takim', 'makara', 'kova', 'balya', 'parca'];
  const MEAS = { kg: 'kg', kilo: 'kg', kilogram: 'kg', g: 'g', gr: 'g', gram: 'g', l: 'l', lt: 'l', litre: 'l', m: 'm', mt: 'm', metre: 'm', m2: 'm2', metrekare: 'm2', duzine: 'duzine' };
  const SUBS = { ml: 'ml', cm: 'cm' };                          // yalnız ürün litre / metre ile satılıyorsa miktardır
  const BASE = { kg: ['kg', 1], g: ['kg', .001], l: ['l', 1], ml: ['l', .001], m: ['m', 1], cm: ['m', .01], m2: ['m2', 1], duzine: ['adet', 12] };
  const UEND = /^(y?[iu]|s[iu]|s?[iu]n[iu]|s?[iu]nden|s?[iu]ndan|den|dan|ten|tan)$/;
  /** Birim sözcüğü → { u, meas, poss } ya da null ("kutusu", "kilosu", "adedi" gibi ekli hâller dahil). */
  function unitOf(w) {
    if (w in MEAS) return { u: MEAS[w], meas: true, poss: false };
    if (/^aded/.test(w)) w = 'adet' + w.slice(4);
    if (COUNT.includes(w)) return { u: w, meas: false, poss: false };
    for (const k of COUNT) if (w.startsWith(k) && UEND.test(w.slice(k.length))) return { u: k, meas: false, poss: /^s?[iu]/.test(w.slice(k.length)) };
    for (const k in MEAS) if (k.length > 3 && w.startsWith(k) && UEND.test(w.slice(k.length))) return { u: MEAS[k], meas: true, poss: /^s?[iu]/.test(w.slice(k.length)) };
    return null;
  }
  /** Sayıdan sonra gelince onu ölçü / model bilgisi yapan sözcükler. */
  const ATTR = /^(numara(?!$)[a-z]*|numara|nolu|no|beden[a-z]*|boy|yas|yasinda|mm|milim[a-z]*|cm|santim[a-z]*|inc|inch|ekran|gb|tb|mb|mah|w|watt[a-z]*|v|volt[a-z]*|amper[a-z]*|ml|cl|cc|ayar[a-z]*|karat[a-z]*|model|hp|derece[a-z]*|jant[a-z]*|kisilik|sayfa[a-z]*|yaprak[a-z]*|cekirdek[a-z]*|taksit[a-z]*|ay|aylik|yil|yillik|gun|gunluk|li|lu|lik|luk|gramlik|kiloluk|litrelik|metrelik|dakika|k)$/;
  const PREATTR = /^(numara|no|beden|model|seri|kod|tip|yuzde)$/;
  const CASH = /^(tl|lira|kurus)/, FX = /^(dolar|usd|euro|eur|avro|sterlin)/;
  const sufOf = x => /^(e|a|ye|ya)$/.test(x) ? 'dat' : /^[dt][ae]n$/.test(x) ? 'abl' : /^y?[iu]$/.test(x) ? 'acc' : /^l[iu]k?$/.test(x) ? 'attr' : '';
  /** Metni ekleri kaybetmeden sözcüklere ayırır: [{ w, suf }]. suf: dat ("9000'e"), abl ("30'dan"), acc ("1302'yi"), attr ("10'luk"). */
  function lex(text) {
    const out = [];
    const t = low(text).replace(/₺\s*(\d[\d.,]*)/g, '$1 tl ').replace(/₺/g, ' tl ').replace(/%/g, ' yuzde ');
    for (const ch of t.split(/\s+/)) {
      if (/^\d+([-/x×*]\d+)+/.test(ch)) { out.push({ w: norm(ch).replace(/ /g, 'x').replace(/^(\d+)$/, '$1x'), suf: '' }); continue; }   // 36-38, 40x60, 3/12
      const ap = /['’‘`´]([a-zçğıöşü]+)[^a-zçğıöşü0-9]*$/.exec(ch), n0 = out.length;
      for (let w of norm(ch).split(' ')) {
        w = w.replace(/^[.,]+|[.,]+$/g, ''); if (!w) continue;
        const d = /^(\d[\d.,]*\d|\d)([a-z]+)$/.exec(w);
        if (d && !(d[2] === 'g' && /^[345]$/.test(d[1])) && (unitOf(d[2]) || d[2] in SUBS || (ATTR.test(d[2]) && !sufOf(d[2])))) { out.push({ w: d[1], suf: '' }, { w: d[2], suf: '' }); continue; }
        if (d && d[2] === 'g') { out.push({ w, suf: '' }); continue; }   // 5g
        if (d) { out.push({ w: d[1], suf: sufOf(d[2]) }); continue; }
        if (!isNumWord(w)) { const m = SUF.exec(w); if (m && (m[1] in ONES || m[1] in TENS || m[1] in MULT)) { out.push({ w: m[1], suf: sufOf(m[2]) }); continue; } }
        const c = /^(?:lira|tl|kurus|dolar|euro|avro)([a-z]+)$/.exec(w);
        out.push({ w, suf: c ? sufOf(c[1]) : '' });
      }
      const last = out[out.length - 1];
      if (ap && out.length > n0) { const x = sufOf(norm(ap[1])); if (x && last.w !== norm(ap[1])) last.suf = x; }
    }
    // "yarım kilo", "çeyrek metre", "yarım düzine"
    out.forEach((x, i) => { const u = out[i + 1] && unitOf(out[i + 1].w); if (u && u.meas) { if (x.w === 'yarim') x.w = '0.5'; else if (x.w === 'ceyrek') x.w = '0.25'; } });
    return out;
  }
  /** w, p'nin devamı olabilir mi (Türkçe sayı dizimi)? "38 9900", "80 12 bin", "5 on bin" ayrı sayılardır. */
  function joins(p, w, next) {
    if (w === 'bucuk') return true;
    const dig = x => /^\d/.test(x), mul = x => x in MULT, big = x => x === 'bin' || x === 'milyon';
    if ((dig(w) || w in ONES) && next && unitOf(next) && mul(p)) return false;   // "12 bine 3 adet"
    if (big(w)) return !(p === w || (w === 'milyon' && p === 'bin'));
    if (w === 'yuz') return p in ONES || big(p) || (dig(p) && +p < 10);
    if (dig(w)) return mul(p) && +w < MULT[p];
    if (w in TENS) return mul(p);
    return p in TENS || mul(p);   // birler
  }
  /** Metindeki sayı öbeklerini sırayla çıkarır: [{ v, start, end }] (sözcük dizinleriyle). */
  function numbers(ws) {
    const out = []; let i = 0;
    while (i < ws.length) {
      if (isNumWord(ws[i]) && ws[i] !== 'bucuk') {
        let j = i + 1; while (j < ws.length && isNumWord(ws[j]) && joins(ws[j - 1], ws[j], ws[j + 1])) j++;
        const v = wordsToNum(ws.slice(i, j)); if (v != null) out.push({ v, start: i, end: j });
        i = j;
      } else i++;
    }
    return out;
  }
  const PAY = [['acik', /\b(veresiye|veresiyeye|acik hesap|acik|borca yaz|hesaba yaz|deftere yaz)\b/], ['kart', /\b(kart|karti|kartla|kartiyla|karttan|kartindan|pos|postan)\b/], ['havale', /\b(havale|havaleyle|havaleden|eft|eftyle|fast|iban|banka)\b/], ['nakit', /\b(nakit|pesin|elden|cash)\b/]];
  // Ödeme sözü gibi görünen ürün sözcükleri: "açık mavi gömlek", "hafıza kartı"
  const NOTPAY = /\bacik (?=(mavi|yesil|gri|pembe|mor|sari|kirmizi|krem|bej|lacivert|turuncu|kahve|kahverengi|renk|renkli|ton|tonlu|cay|sut|zeytin|parfum|peynir)\b)|\b(hafiza|hediye|sim|bellek|ekran|oyun|tebrik|davetiye|ses|ag) kart(i|ini|ina)?\b/g;
  const STOP = new Set(['dun', 'bugun', 'kredi', 'karti', 'kartiyla', 'karttan', 'havaleyle', 'havaleden', 'veresiyeye', 'yu', 'ye', 'ya', 'den', 'dan', 'saat', 'saati', 'saatini', 'saatı', 'adet', 'tane', 'tl', 'lira', 'liraya', 'tlye', 'bine', 'binden', 'sattim', 'sat', 'satis', 'satildi', 'nakit', 'kart', 'kartla', 'pesin', 'havale', 'veresiye', 'ile', 've', 'bir', 'olarak', 'acik', 'hesap', 'mezat', 'mezatta', 'model', 'marka', 'yi', 'u', 'i', 'a', 'e', 'de', 'da',
    'liradan', 'tlden', 'kurus', 'kurusa', 'kurustan', 'sattik', 'verdim', 'verdik', 'gitti', 'toplam', 'toplamda', 'hepsi', 'hepsini', 'fiyat', 'fiyati', 'bana', 'bey', 'hanim', 'musteri', 'yuzde', 'az', 'once', 'simdi', 'sabah', 'aksam', 'kisi', 'para', 'er', 'ar', 'ser', 'sar', 'dolar', 'dolara', 'euro', 'euroya', 'birim']);

  const SOFT = { k: 'g', p: 'b', t: 'd', c: 'c' };
  /** Söylenen sözcük (w) ürünün sözcüğüyle (t) ne kadar uyuyor: 1 aynı, .8 ekli ("elmayı", "gömleği", "suyu"), 0 başka. */
  function hit(w, t) {
    if (t === w) return 1;
    if (/^\d+$/.test(w)) return t.startsWith(w) && /^[a-z]+$/.test(t.slice(w.length)) ? 1 : 0;   // 500 ↔ 500gr
    if (t.length >= 3 && w.length >= 3 && (t.startsWith(w) || w.startsWith(t))) return .8;
    if (t.length >= 4 && t.slice(-1) in SOFT && w.startsWith(t.slice(0, -1) + SOFT[t.slice(-1)])) return .8;
    if (t.length === 2 && w.startsWith(t) && /^(y?[iu]|[dt][ae]n|lar|ler)$/.test(w.slice(2))) return .8;
    return 0;
  }
  const toksOf = it => norm([it.brand, it.model, it.renk, it.beden, it.code, it.sku].filter(Boolean).join(' ')).split(' ').filter(Boolean);
  /** Ürün eşleştirme: söylenen sözcükler ürünün marka / model / renk / beden sözcükleriyle karşılaştırılır.
   *  lo: satış ve stok sorusunda eşik düşer (cümlede ürün dışı sözcük çok olur); o zaman yalnız renk tutması yetmez. */
  function matchItem(ws, items, lo) {
    const all = {}; for (const it of items || []) for (const t of norm([it.brand, it.model, it.beden].filter(Boolean).join(' ')).split(' ')) { all[t] = 1; const d = /^(\d+)[a-z]+$/.exec(t); if (d) all[d[1]] = 1; }
    const words = ws.filter((w, i) => !STOP.has(w) && (isNumWord(w) ? /^\d+$/.test(w) && all[w] : w.length > 1 || (all[w] && ws[i + 1] === 'beden')));   // "Klasik 38": model numarası da ayırt eder
    if (!words.some(w => !isNumWord(w) || (/^\d{3,}$/.test(w) && all[w]))) return null;
    let best = null, tie = [];
    for (const it of items || []) {
      const toks = toksOf(it), col = norm(it.renk || '').split(' '), cat = it.cat ? norm(it.cat).split(' ') : [];
      if (!toks.length) continue;
      let sc = 0, miss = 0, solid = false;
      for (const w of words) {
        let m = 0;
        if (lo && !solid) solid = (!isNumWord(w) || !words.some(x => !isNumWord(x))) && toks.some(t => !col.includes(t) && hit(w, t)) || cat.some(t => t.length > 2 && hit(w, t));
        for (const t of toks) m = Math.max(m, hit(w, t));
        if (!m && cat.some(t => t.length > 2 && hit(w, t))) m = .6;   // "ayakkabı" yalnız kategoride yazıyor olabilir
        sc += m; if (!m) miss++;
      }
      if (!sc || (lo && !solid && miss)) continue;
      const score = sc / Math.max(2, Math.min(words.length, toks.length) + .5);
      if (best && Math.abs(score - best.score) < 1e-9) tie.push(it.sku); else if (!best || score > best.score) tie = [it.sku];
      if (!best || score > best.score || (score === best.score && toks.length < best.len)) best = { sku: it.sku, score, len: toks.length, miss };
    }
    return best && best.score >= (lo ? .15 : .35) ? Object.assign(best, { tie }) : null;
  }
  function matchParty(ws, parties, kinds) {
    let best = null, tie = [];
    for (const p of parties || []) {
      if (kinds && !kinds.includes(p.kind)) continue;
      const toks = norm(p.name).split(' ').filter(t => t.length > 1);
      let sc = 0; for (const t of toks) if (ws.some(w => w === t || (t.length >= 4 && w.startsWith(t)) || (w.length >= 4 && t.startsWith(w)))) sc++;
      const s = sc / (toks.length || 1);
      if (sc && best && Math.abs(s - best.score) < 1e-9) tie.push(p); else if (sc && (!best || s > best.score)) tie = [p];
      if (sc && (!best || sc / toks.length > best.score)) best = { id: p.id, name: p.name, score: sc / toks.length };
    }
    if (!best) return best;
    if (kinds && tie.some(p => p.kind === kinds[0])) tie = tie.filter(p => p.kind === kinds[0]);
    return { id: tie[0].id, name: tie[0].name, score: best.score, tie: tie.map(p => p.id) };
  }

  const SUF = /^(.+?)(e|a|ye|ya|de|da|den|dan|ten|tan|lik|luk|lık|ye|ya)$/;
  /** Sözcüklere ayırır; sayılara gelen ekleri atar: "bine" → bin, "1500den" → 1500, "12.500," → 12.500. */
  function tokens(text) {
    return norm(text).split(' ').filter(Boolean).map(w => {
      w = w.replace(/^[.,]+|[.,]+$/g, '');
      const d = /^(\d[\d.,]*\d|\d)([a-z]+)$/.exec(w); if (d) return d[1];
      if (!isNumWord(w)) { const m = SUF.exec(w); if (m && (m[1] in ONES || m[1] in TENS || m[1] in MULT)) return m[1]; }
      return w;
    }).filter(Boolean);
  }
  const PER = w => { const u = unitOf(w); return w === 'birim' || w === 'birimi' ? { u: '' } : u && u.poss ? u : null; };
  const TOTAL = /\b(toplam|toplamda|toplami|hepsi|hepsini|hepsine|tamami|tamamini|topluca|ikisi|ikisini|ikisine|ucunu|ucune|besini)\b/;
  const r6 = n => Math.round(n * 1e6) / 1e6;
  /** Satış cümlesinden tek satır: ürün, miktar, birim fiyat. Ürün bulunamazsa null. */
  function saleLine(L, ws, nums, ctx, res) {
    const items = ctx.items || [], W = i => ws[i] || '';
    // "2 lira 50 kuruş" ve "1 kilo 250 gram" tek sayıdır
    for (let i = 0; i < nums.length; i++) {
      const x = nums[i], y = nums[i + 1];
      if (/^kurus/.test(W(x.end))) x.v /= 100;
      else if (y && y.start === x.end + 1 && /^(lira|tl)$/.test(W(x.end)) && /^kurus/.test(W(y.end))) { x.v += y.v / 100; x.end2 = y.end; nums.splice(i + 1, 1); }
      else if (y && y.start === x.end + 1 && (unitOf(W(x.end)) || {}).u === 'kg' && (unitOf(W(y.end)) || {}).u === 'g') { x.v += y.v / 1000; x.end2 = y.end; nums.splice(i + 1, 1); }
    }
    const clean = w => w.filter((x, i) => !((PER(x) || (i && isNumWord(w[i - 1]) && (unitOf(x) || ATTR.test(x)))) && !items.some(it => toksOf(it).includes(x))));
    const m0 = matchItem(clean(ws), items, true), it0 = m0 && items.find(i => i.sku === m0.sku);
    const own = it0 ? lex([it0.brand, it0.model, it0.beden].filter(Boolean).join(' ')).map(x => x.w) : [];
    const iu = it0 && it0.unit ? norm(it0.unit) : '', iUnit = MEAS[iu] || SUBS[iu] || iu;
    /** Ürünün adında yazan ölçü ("Süt 1 L"): miktar değildir. */
    const inName = (v, u) => own.some((w, i) => /^\d/.test(w) && parseFloat(w.replace(',', '.')) === v && BASE[u] && ((MEAS[own[i + 1]] || SUBS[own[i + 1]]) === u));

    for (const x of nums) {
      const nw = W(x.end), u = unitOf(nw), pv = W(x.start - 1), after = L[x.end];
      x.suf = L[x.end - 1].suf;
      x.cash = CASH.test(nw) && !x.isQ; x.fx = FX.test(nw);
      if (x.cash || x.fx) x.suf = after.suf || x.suf;
      else if (!x.suf && !u && /^(e|a|ye|ya|den|dan|ten|tan)$/.test(nw)) x.suf = sufOf(nw);
      if (x.suf === 'attr' || (!x.cash && (ATTR.test(nw) || nw in SUBS))) { x.attr = true; if (SUBS[nw] && BASE[iUnit] && BASE[iUnit][0] === BASE[SUBS[nw]][0]) { x.attr = false; x.u = { u: SUBS[nw], meas: true }; } }
      else if (u && !x.cash) x.u = u;
      else if (!x.cash && !x.suf && x.v < 1000 && PREATTR.test(pv) && !isNumWord(W(x.start - 2)) && (pv === 'yuzde' || nums.length > 1)) x.attr = true;
      if (x.u && x.u.meas) {
        if (x.end - x.start === 1 && /^\d{1,3}[.,]\d{3}$/.test(ws[x.start]) && ['kg', 'l', 'm'].includes(x.u.u)) x.v = parseFloat(ws[x.start].replace(',', '.'));   // tartıda 1.250 kg
        if (inName(x.v, x.u.u)) { x.attr = true; x.u = null; }
      }
      x.mark = x.cash || x.fx ? 2 : x.suf === 'dat' || x.suf === 'abl' || PER(pv) && !isNumWord(W(x.start - 2)) || /^(fiyat|fiyati|toplam)$/.test(pv) ? 1 : x.suf === 'acc' ? -1 : 0;
    }
    const free = nums.filter(x => !x.attr && !x.u), isInt = x => Number.isInteger(x.v) && x.v >= 1;
    const nameNum = x => own.includes(String(x.v));
    const word = w => !!w && !isNumWord(w) && !STOP.has(w) && !CASH.test(w);
    // miktar: önce sayılan birim ("2 kutu"), sonra çıplak sayı ("2 gömlek"), en son tartı ("3 kg")
    let Q = nums.filter(x => x.u && /^(tane|adet)$/.test(x.u.u)).pop() || nums.find(x => x.u && !x.u.meas) || null;
    if (!Q && free.length) {
      const x = free[0], start = x.start === 0, small = isInt(x) && x.v <= 20 && x.mark <= 0;
      const price = free.slice(1).find(y => y.mark > 0);
      if (start && small && (free.length > 1 || word(W(x.end)))) Q = x;   // "2 Klasik 9000'den", "3 çorap sattım"
      else if (start && isInt(x) && x.v <= 1000 && !x.mark && !nameNum(x) && word(W(x.end)) && price && price.suf === 'abl' && price.v <= (x.v >= 34 && x.v <= 46 ? 100 : 1000)) Q = x;   // "50 cıvata 3 liradan"
      else if (it0) Q = free.find(y => isInt(y) && y.v <= 20 && y.mark <= 0 && !nameNum(y) && word(W(y.end)) && toksOf(it0).concat(norm(it0.cat || '')).some(t => t && hit(W(y.end), t)) &&
        !toksOf(it0).some(t => hit(W(y.start - 1), t)) && (free.length === 1 || free.some(z => z !== y && (z.v > y.v || z.mark > 0)))) || null;   // "bugün 3 gömlek sattım"
    }
    if (!Q) Q = nums.find(x => x.u && x.u.meas) || null;
    // fiyat: para sözü, sonra "-e / -den" eki, sonra en büyük sayı; ürünün kendi model numarası en sona kalır
    const rank = x => x.mark > 0 ? x.mark : x.mark < 0 ? -1 : nameNum(x) ? -.5 : 0;
    let P = free.filter(x => x !== Q).sort((a, b) => rank(b) - rank(a) || b.v - a.v)[0] || null;
    if (P && P.mark <= 0 && P.v <= 20 && word(W(P.end))) P = null;   // "2 gömlek 3 çorap": 3 fiyat değildir
    if (P && P.fx) { res.notes.push('Dövizli fiyat sesle kaydedilmez; fişte girin.'); }

    const used = new Set(), mark = (x, unit) => { for (let i = x.start; i < x.end + (unit ? 1 : 0); i++) used.add(i); if (x.end2) used.add(x.end2 - 1), used.add(x.end2); };
    if (P) mark(P); if (Q) mark(Q, Q.u && !items.some(it => toksOf(it).includes(W(Q.end))));
    const rest = clean(ws.map((w, i) => used.has(i) ? '' : w)).filter(Boolean);
    const m = matchItem(rest.concat(P && !P.mark && P.v < 1000 ? ws.filter((w, i) => i >= P.start && i < P.end && /^\d+$/.test(w)) : []), items, true) || matchItem(rest, items, true);
    if (!m) return null;
    const it = items.find(i => i.sku === m.sku);
    // Söylenen numara / beden üründe yoksa başka bedeni satma
    const size = nums.find(x => x.attr && /^(numara|no|beden)/.test(W(x.end)));
    if (size && /^\D*\d+\D*$/.test(String(it.beden || '')) && !(m.tie || []).some(k => toksOf(items.find(i => i.sku === k)).some(t => hit(String(size.v), t)))) { res.notes.push(size.v + ' ' + W(size.end) + ' stok kartlarında yok.'); return null; }

    const line = { sku: m.sku, q: Q ? Q.v : 1, price: P && !P.fx ? P.v : null, tie: m.tie };
    const total = TOTAL.test(' ' + ws.join(' ') + ' '), per = ws.map((w, i) => i && isNumWord(ws[i - 1]) ? null : PER(w)).find(Boolean);
    const u = Q && Q.u && Q.u.meas ? Q.u.u : '';
    if (u) {
      const base = BASE[u], gold = /\b(altin|gumus|ayar)/.test(' ' + ws.join(' '));
      const itemU = it.unit ? MEAS[norm(it.unit)] || SUBS[norm(it.unit)] || '' : '';
      const out = BASE[itemU] && BASE[itemU][0] === base[0] ? itemU : u === 'g' && (gold || Q.v < 50) ? 'g' : base[0];
      const f = BASE[out] ? BASE[out][1] : 1;
      line.q = r6(Q.v * base[1] / f); line.unit = out;
      if (P && !P.fx) {
        if (per || (P.suf === 'abl' && !total)) {   // birim fiyat: "kilosu 30 lira", "30 liradan"
          const pu = per ? per.u : u === 'g' && out !== 'g' ? 'kg' : u, b = BASE[pu];
          line.price = b && b[0] === base[0] ? r6(P.v * f / b[1]) : P.v;
        } else { line.total = P.v; line.price = r6(P.v / line.q); }
      }
    } else if (P && !P.fx && total && !per && line.q > 1) { line.total = P.v; line.price = r6(P.v / line.q); }
    return line;
  }
  /** Satışta söylenen müşteri. Ad birden çok müşteriye uyuyorsa ya da soyadı tutmuyorsa seçilmez: party boş kalır,
   *  partyTie adayları, partyName söylenen adı verir; soran ekrandır. */
  function saleParty(L, ws, it, ctx, res) {
    const T = it ? toksOf(it) : [], free = ws.map(w => (isNumWord(w) || STOP.has(w) || T.some(t => hit(w, t)) ? '' : w));
    const p = matchParty(free, ctx.parties, ['cus']); if (!p) return;
    const cus = (ctx.parties || []).find(x => x.id === p.id), toks = norm(cus.name).split(' ');
    const isTok = w => !!w && toks.some(t => w === t || (t.length >= 4 && w.startsWith(t)) || (w.length >= 4 && t.startsWith(w)));
    const at = free.map((w, i) => (isTok(w) ? i : -1)).filter(i => i >= 0), last = at[at.length - 1], next = free[last + 1];
    const ended = L[last].suf === 'dat' || (toks.every(t => t !== ws[last]) && toks.some(t => ws[last].startsWith(t)));   // "Ayşe'ye", "ahmete": ad burada bitti
    const other = p.score < 1 && !ended && next && !/^(veresiye|veresiyeye|borca|hesaba|deftere|yaz|yazdim|abi|abla|usta|hoca|teyze|amca|icin|adina|musterisi|satildi|elden)/.test(next) ? next : '';
    if ((p.tie || []).length > 1 || other) {
      res.partyName = at.map(i => ws[i]).concat(other || []).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
      if (!other) res.partyTie = p.tie;
      res.notes.push(other ? 'Müşteri kayıtlarda bulunamadı: ' + res.partyName + '.' : 'Bu ada birden çok müşteri uyuyor; hangisi?');
    } else { res.party = p.id; res.partyName = p.name; }
  }
  function parse(text, ctx) {
    ctx = ctx || {};
    const raw = String(text || '').trim(), n = ' ' + norm(raw) + ' ', L = lex(raw), ws = L.map(x => x.w);
    const res = { kind: 'unknown', lines: [], pay: null, chan: null, party: null, partyName: null, amount: null, query: null, period: null, sku: null, text: raw, notes: [] };
    if (!ws.length) return res;
    const setPay = t => { res.pay = null; for (const [k, re] of PAY) if (re.test(t)) { res.pay = k; break; } };
    setPay(n.replace(NOTPAY, ' '));
    const sold = /\bsat(?!en|ir\b|iri|irla|ranc)/.test(n) && !/\bsatin al/.test(n);   // saten, satır, satranç, "satın aldım" satış değildir
    if (/\bmezat/.test(n)) res.chan = 'mezat';
    const isQ = /\b(ne kadar|kac|nedir|ne durumda|soyle|goster|kaldi mi|var mi|bitti mi)\b/.test(n) || /\?\s*$/.test(raw);
    // 1) soru
    if (isQ) {
      res.kind = 'query';
      res.period = /\bbugun/.test(n) ? 'bugun' : /\bhafta/.test(n) ? 'hafta' : 'ay';
      if (/\bborc(?!am)/.test(n)) res.query = 'borc';
      else if (/\b(kar|karim|karimiz|kari|karda|kardayim|karli|kazanc[a-z]*|kazandim|kazandik)\b/.test(n)) res.query = 'kar';
      else if (/\b(ciro|hasilat)/.test(n)) res.query = 'ciro';
      else if (/\b(hedef)/.test(n)) res.query = 'hedef';
      else if (/\b(stok|stokta|stogu|stogum|var mi|kaldi mi|bitti mi)\b/.test(n) || (!sold && ws.some((w, i) => (w === 'kac' && unitOf(ws[i + 1] || '')) || /^kald/.test(w)))) { res.query = 'stok'; const m = matchItem(ws.filter(w => !/^(stok|stokta|kac|var|kaldi|bitti|ne|kadar)$/.test(w) && !unitOf(w)), ctx.items, true); if (m) res.sku = m.sku; }
      else if (sold) res.query = 'satis';
      else res.query = 'ozet';
      return res;
    }
    const nums = numbers(ws);
    // 2) ödeme (tedarikçiye) ve tahsilat (müşteriden)
    // Tahsilat önce sınanır: "ödeme aldım / ödeme yaptı" para GELDİ demektir. Yalın "aldım" ürün ya da adet geçiyorsa alıştır.
    const got = /\b(tahsil|tahsilat|para aldim|odeme aldim|odedi|odeme yapti|getirdi|gonderdi|yatirdi)\b/.test(n) && !sold;
    const nx = x => ws[x.end] || '', cashy = x => CASH.test(nx(x)) ? 1 : 0;
    const buy = !got && /\b(aldim|aldik)\b/.test(n) && !sold && (/\bsatin al/.test(n) || nums.some(x => unitOf(nx(x))) || !!matchItem(ws, ctx.items));
    if (buy) { res.notes.push('Alış (mal kabul) sesle kaydedilmez; İşlemler → Mal kabul.'); return res; }
    const pay = !got && /\b(odedim|odeme yaptim|odeme|yatirdim|gonderdim|havale ettim)\b/.test(n);
    const col = got || (!pay && /\b(aldim|aldik)\b/.test(n) && !sold);
    if (pay || col) {
      res.kind = pay ? 'payment' : 'collect';
      const p = matchParty(ws, ctx.parties, pay ? ['sup', 'cus'] : ['cus', 'sup']);
      if (p) { res.party = p.id; res.partyName = p.name; res.partyTie = p.tie; }
      const big = nums.slice().sort((a, b) => cashy(b) - cashy(a) || b.v - a.v)[0];
      if (big && FX.test(nx(big))) res.notes.push('Dövizli tutar sesle kaydedilmez; formdan girin.');
      else if (big) res.amount = big.v; else res.notes.push('Tutar anlaşılamadı.');
      if (!p) res.notes.push(pay ? 'Kime ödendiği anlaşılamadı.' : 'Kimden alındığı anlaşılamadı.');
      return res;
    }
    // 3) satış: "X saati 12 bine sattım", "2 tane defter 1500'den nakit", "3 kg elma 90 liraya"
    if (sold || /\b(verdim|verdik|gitti)/.test(n) || nums.length) {
      res.kind = 'sale';
      const m = saleLine(L, ws, nums, ctx, res);
      if (!m) res.notes.push('Hangi ürün olduğu anlaşılamadı.');
      if (!m || m.price == null) res.notes.push('Fiyat söylenmedi; liste fiyatı kullanılır.');
      if (m) {
        res.lines.push(m);
        // ürünün adında geçen "kart", "açık" gibi sözcükler ödeme şekli değildir
        const it = (ctx.items || []).find(x => x.sku === m.sku), T = it ? toksOf(it) : [];
        const own = w => T.some(t => /^(acik|kart|karti|banka|pos|havale)$/.test(t) && (w === t || (w.startsWith(t) && /^(n?[iu]|y[iu])$/.test(w.slice(t.length)))));
        if (T.some(own)) setPay((' ' + ws.filter(w => !own(w)).join(' ') + ' ').replace(NOTPAY, ' '));
      }
      if (res.pay === 'acik' || /\b(musteri|kime|adina)\b/.test(n)) saleParty(L, ws, m && (ctx.items || []).find(x => x.sku === m.sku), ctx, res);
      return res;
    }
    res.notes.push('Komut anlaşılamadı.');
    return res;
  }
  return { parse, wordsToNum, numbers, matchItem, norm, tokens };
});

