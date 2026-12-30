/* StokShizu — İngilizce arayüz, deneme (SSDil). Uygulama Türkçe yazılır; İngilizce seçilince EKRANDAKİ metin sözlükten çevrilir.
 * Kayıtlara hiç dokunulmaz: kutuların içi, yazılan mesajlar, yedek kodu ve belgeler çevrilmez; seçeneklerin saklanan değeri Türkçe kalır.
 * Sözlük: dil-en.js {Türkçe: İngilizce}; sayılar # ile tutulur. Sözlükte olmayan metin Türkçe görünür. Kılavuz, asistan, PDF ve Excel Türkçedir. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(root, require('./dil-en.js')); else root.SSDil = f(root, root.SSDilEN); })(typeof self !== 'undefined' ? self : globalThis, function (root, W) {
  'use strict';
  const KEY = 'stokshizu-dil', NUM = /\d[\d.,:]*/g, H = Object.prototype.hasOwnProperty, get = k => (H.call(W, k) ? W[k] : null);
  const AY = { Ocak: 'January', Şubat: 'February', Mart: 'March', Nisan: 'April', Mayıs: 'May', Haziran: 'June', Temmuz: 'July', Ağustos: 'August', Eylül: 'September', Ekim: 'October', Kasım: 'November', Aralık: 'December', Oca: 'Jan', Şub: 'Feb', Mar: 'Mar', Nis: 'Apr', May: 'May', Haz: 'Jun', Tem: 'Jul', Ağu: 'Aug', Eyl: 'Sep', Eki: 'Oct', Kas: 'Nov', Ara: 'Dec' }, GUN = { Pazartesi: 'Monday', Salı: 'Tuesday', Çarşamba: 'Wednesday', Perşembe: 'Thursday', Cuma: 'Friday', Cumartesi: 'Saturday', Pazar: 'Sunday', Pzt: 'Mon', Sal: 'Tue', Çar: 'Wed', Per: 'Thu', Cum: 'Fri', Cmt: 'Sat', Paz: 'Sun' };
  const TARIH = new RegExp('^(\\d{1,2} )?(' + Object.keys(AY).join('|') + ')( \\d{4})?( (' + Object.keys(GUN).join('|') + '))?( \\d{1,2}:\\d{2})?$');
  const KALIP = [[/^(.+) kaydedildi$/, '$1 saved'], [/^(.+) kopyalandı$/, '$1 copied'], [/^Kaydedildi: (.+)$/, 'Saved: $1'], [/^stok (-?[\d.,]+)$/, 'stock $1'], [/^KDV %([\d.,]+)$/, 'VAT %$1'], [/^(\d+) gün gecikti$/, '$1 days late'], [/^(\d+) gün gecikti, /, '$1 days late, '], [/^(\d+) gün var$/, 'in $1 days'], [/^(\d+) gün geçti$/, '$1 days ago'], [/^(\d+) çeşit$/, '$1 variants'], [/^(\d+) ay$/, '$1 months'], [/^liste (.+)$/, 'list $1'], [/^kâr (.+)$/, 'profit $1'], [/^Kâr (.+)$/, 'Profit $1'], [/^Zarar (.+)$/, 'Loss $1'], [/^Şube: (.+)$/, 'Branch: $1'], [/^İyi akşamlar$/, 'Good evening'], [/^İyi geceler$/, 'Good night'], [/^Günaydın$/, 'Good morning'], [/^İyi günler$/, 'Good afternoon']];
  /** Çevirisi yoksa null. */
  function tek(s, cizim) {
    if (s === 'Ara') return cizim ? 'Dec' : 'Search';   // düğmede "ara", grafikte Aralık
    const w = get(s); if (w != null) return w; const d = TARIH.exec(s); if (d) return (d[1] || '') + AY[d[2]] + (d[3] || '') + (d[5] ? ', ' + GUN[d[5]] : '') + (d[6] || ''); if (H.call(GUN, s)) return GUN[s];
    const n = s.match(NUM); if (n) { const t = get(s.replace(NUM, '#')); if (t != null) { if ((t.match(/#/g) || []).length !== n.length) return null; let i = 0; return t.replace(/#/g, () => n[i++]); } }
    for (const [re, t] of KALIP) if (re.test(s)) return s.replace(re, t); return null;
  }
  function cevir(ham, cizim) {
    const s = ham.replace(/\s+/g, ' ').trim(); if (s.length < 2 || !/[A-Za-zçğıöşüÇĞİÖŞÜ]{2}/.test(s)) return null;
    let r = tek(s, cizim); if (r == null && s.includes(' · ')) { let any = false; const p = s.split(' · ').map(x => { const t = tek(x); if (t != null) any = true; return t == null ? x : t; }); if (any) r = p.join(' · '); } if (r == null) return null;
    return /^\s*/.exec(ham)[0] + r + /\s*$/.exec(ham)[0];
  }

  /* ---------- sayfa ---------- */
  const doc = root.document, ATLA = 'script,style,textarea,pre,datalist,.kitap,.kb,[data-dil="yok"],[contenteditable="true"]', AD = ['placeholder', 'aria-label', 'title'];
  const secili = () => { try { return root.localStorage.getItem(KEY) === 'en' ? 'en' : 'tr'; } catch (e) { return 'tr'; } };
  function yazi(n) {
    const p = n.parentElement; if (!p || p.closest(ATLA)) return; const t = cevir(n.data, !!p.closest('svg')); if (t == null || t === n.data) return;
    if (p.tagName === 'OPTION' && !p.hasAttribute('value')) p.setAttribute('value', p.textContent.trim());   // seçilen değer kayda Türkçe hâliyle gider
    n.data = t;
  }
  function oge(e) { if (e.closest(ATLA) && !e.matches('textarea')) return; for (const a of AD) { const v = e.getAttribute(a); if (v) { const t = cevir(v); if (t != null && t !== v) e.setAttribute(a, t); } } }
  function gez(k) { if (k.nodeType === 3) return yazi(k); if (k.nodeType !== 1) return; oge(k); k.querySelectorAll('[placeholder],[aria-label],[title]').forEach(oge); const w = doc.createTreeWalker(k, 4), l = []; while (w.nextNode()) l.push(w.currentNode); l.forEach(yazi); }
  function basla() {
    if (secili() !== 'en') return; doc.documentElement.lang = 'en'; gez(doc.body);
    new MutationObserver(ms => { for (const m of ms) { if (m.type === 'childList') m.addedNodes.forEach(gez); else if (m.type === 'characterData') yazi(m.target); else oge(m.target); } }).observe(doc.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: AD });
  }
  function sec(v) { try { if (v === 'en') root.localStorage.setItem(KEY, 'en'); else root.localStorage.removeItem(KEY); } catch (e) { } root.location.reload(); }
  const settings = () => '<label data-dil="yok">Dil / Language<select id="dil-sec"><option value="tr"' + (secili() === 'tr' ? ' selected' : '') + '>Türkçe</option><option value="en"' + (secili() === 'en' ? ' selected' : '') + '>English (beta)</option></select><small class="row-s">' + (secili() === 'en' ? 'Beta: some messages, the guide, the assistant, PDF and Excel files stay in Turkish.' : 'İngilizce denemedir: kılavuz, asistan, PDF ve Excel Türkçe kalır.') + '</small></label>';
  return { cevir, secili, basla, sec, settings };
});
