/* StokShizu — beden ve renk çeşitleri (SSCesit). Her çeşit kendi stok kodu, barkodu ve stoğu olan ayrı bir üründür;
 * aynı item.grp değerini taşıyanlar Ürünler listesinde tek satırda toplanır. Kayıt biçimi değişmediği için satış, sayım,
 * rapor, Excel ve eski sürümler etkilenmez. Üst yarı DOM kullanmaz. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(root, require('./core.js')); else root.SSCesit = f(root, root.SSCore); })(typeof self !== 'undefined' ? self : globalThis, function (root, C) {
  'use strict';
  const EN = 120, ALAN = ['model', 'brand', 'cat', 'unit', 'min', 'serial', 'vat', 'warr', 'lead', 'sup', 'flex', 'floor', 'skt'];
  /** "S, M, L" ya da "36-42" -> liste. Aralık yalnız tam sayılarda açılır. */
  function parse(s) {
    const out = [], seen = new Set(), put = v => { v = String(v).trim().slice(0, 40); const k = C.lc(v); if (v && !seen.has(k)) { seen.add(k); out.push(v); } };
    for (const p of String(s || '').split(/[,;\n]+/)) { const m = /^\s*(\d{1,3})\s*[-–]\s*(\d{1,3})\s*$/.exec(p); if (m && +m[2] > +m[1] && m[2] - m[1] <= 60) for (let i = +m[1]; i <= +m[2]; i++) put(i); else put(p); }
    return out;
  }
  const TR = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' }, ek = s => C.lc(s).replace(/[çğıöşü]/g, c => TR[c]).toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 8);
  const group = (D, sku) => { const g = (D.items[sku] || {}).grp; return g ? Object.values(D.items).filter(i => i.grp === g) : D.items[sku] ? [D.items[sku]] : []; };
  const key = (b, r) => C.lc(b || '') + '|' + C.lc(r || '');
  /** Eklenecek çeşitler: var olanlar atlanır. [{beden, renk, sku}] */
  function plan(D, IDX, sku, bedenler, renkler) {
    const it = D.items[sku]; if (!it) return { err: 'Ürün bulunamadı.' }; const B = bedenler.length ? bedenler : [it.beden || ''], R = renkler.length ? renkler : [it.renk || ''];
    if (!bedenler.length && !renkler.length) return { err: 'En az bir beden ya da renk yazın.' }; if (B.length * R.length > EN) return { err: 'Bir seferde en çok ' + EN + ' çeşit eklenebilir.' };
    const have = new Set(group(D, sku).map(i => key(i.beden, i.renk))), used = new Set(), out = [], kok = it.grp && D.items[it.grp] ? it.grp : sku;
    for (const r of R) for (const b of B) {
      if (have.has(key(b, r))) continue; have.add(key(b, r)); const base = (kok + '-' + [ek(r), ek(b)].filter(Boolean).join('-')).slice(0, 60); let k = base, n = 2; while (IDX.byCode[C.lc(k)] || used.has(C.lc(k))) k = base + '-' + n++; used.add(C.lc(k)); out.push({ beden: b, renk: r, sku: k });
    }
    return out.length ? { list: out } : { err: 'Bu bedenlerin ve renklerin hepsi zaten var.' };
  }
  function create(D, sku, list) {
    const it = D.items[sku], g = it.grp || (it.grp = sku), p = D.prices[sku] || { buy: 0, sell: 0, cur: 'TRY' };
    for (const x of list) { const o = { sku: x.sku, barcode: '', beden: x.beden, renk: x.renk, active: true, grp: g }; for (const f of ALAN) if (it[f] !== undefined) o[f] = it[f]; D.items[x.sku] = o; D.prices[x.sku] = Object.assign({}, p); }
  }
  /** Ürün listesini gruplar: aynı gruptan birden çok ürün varsa ilkinin yerinde {g, items}. */
  function rows(list) { const by = {}, out = []; for (const it of list) if (it.grp) (by[it.grp] = by[it.grp] || []).push(it); const done = new Set(); for (const it of list) { if (!it.grp || by[it.grp].length < 2) { out.push({ it }); continue; } if (done.has(it.grp)) continue; done.add(it.grp); out.push({ g: it.grp, items: by[it.grp] }); } return out; }

  /* ================= Ekran ================= */
  let X = null, son = null; const doc = root.document, $ = s => doc.querySelector(s), e = s => X.esc(s), ad = i => [i.renk, i.beden].filter(Boolean).join(' · ') || 'Çeşitsiz';
  const SIRA = ['xxs', 'xs', 's', 'm', 'l', 'xl', 'xxl', '2xl', '3xl', '4xl', '5xl'], no = v => { const n = parseFloat(String(v).replace(',', '.')), i = SIRA.indexOf(C.lc(v || '')); return i >= 0 ? i : isNaN(n) ? 1e6 : 1e3 + n; };
  const sirala = L => L.slice().sort((a, b) => String(a.renk || '').localeCompare(b.renk || '', 'tr') || no(a.beden) - no(b.beden) || String(a.beden || '').localeCompare(b.beden || '', 'tr'));
  function row(r) {
    const it = r.items[0], t = r.items.reduce((a, i) => a + (X.IDX.tot[i.sku] || 0), 0), yok = r.items.filter(i => !((X.IDX.tot[i.sku] || 0) > 0)).length;
    return '<button class="row" data-a="cesitac" data-v="' + e(it.sku) + '"><div class="row-h"><span class="av" aria-hidden="true">' + X.catSvg(it) + '</span><div class="grow"><div class="row-t">' + e(it.model) + ' <span class="tag">' + r.items.length + ' çeşit</span></div><div class="row-s">' + e([...new Set(sirala(r.items).map(i => i.beden).filter(Boolean))].slice(0, 8).join(', ') || [...new Set(r.items.map(i => i.renk).filter(Boolean))].slice(0, 5).join(', ')) + (it.brand ? ' · ' + e(it.brand) : '') + '</div></div><div class="qty num"><b>' + X.fq(t) + '</b><span class="u">' + e(it.unit || 'Adet') + '</span>' + (yok ? '<br><span class="pill ' + (yok === r.items.length ? 'out' : 'low') + '">' + yok + ' çeşit yok</span>' : '') + '</div></div></button>';
  }
  function sheet(sku) {
    const L = sirala(group(X.D, sku)), it = X.D.items[sku], t = L.reduce((a, i) => a + (X.IDX.tot[i.sku] || 0), 0);
    X.openSheet('<h3>' + e(it.model) + '</h3><div class="row-s">' + L.length + ' çeşit · toplam ' + X.fq(t) + ' ' + e(it.unit || 'Adet') + '</div><div class="list" style="margin-top:12px">' + L.map(i => '<button class="row' + (i.active === false ? ' off' : '') + '" data-a="open" data-v="' + e(i.sku) + '"><div class="row-h"><div class="grow"><div class="row-t">' + e(ad(i)) + '</div><div class="row-s">' + e(i.sku) + '</div></div><div class="qty num"><b>' + X.fq(X.IDX.tot[i.sku] || 0) + '</b><br>' + X.pill(i) + '</div></div></button>').join('') + '</div><div class="btn-row">' + (X.can('urun') ? '<button class="btn primary" data-a="cesitekle" data-v="' + e(sku) + '">Beden / renk ekle</button>' : '') + '<button class="btn" data-a="close">Kapat</button></div>');
  }
  /** Ürün kartındaki bölüm. */
  function block(sku) {
    const L = sirala(group(X.D, sku)); if (L.length < 2) return X.can('urun') ? '<div class="btn-row"><button class="btn" data-a="cesitekle" data-v="' + e(sku) + '">Beden / renk çeşidi ekle</button></div>' : '';
    return '<h2>Çeşitler (' + L.length + ')</h2><div class="chips cs-ch">' + L.map(i => '<button class="chip" data-a="open" data-v="' + e(i.sku) + '" aria-pressed="' + (i.sku === sku) + '">' + e(ad(i)) + ' <b class="num">' + X.fq(X.IDX.tot[i.sku] || 0) + '</b></button>').join('') + '</div>' + (X.can('urun') ? '<div class="btn-row"><button class="btn" data-a="cesitekle" data-v="' + e(sku) + '">Beden / renk ekle</button><button class="btn" data-a="cesitfiyat" data-v="' + e(sku) + '">Bu fiyatı hepsine yaz</button></div>' : '');
  }
  function form(sku) {
    const it = X.D.items[sku]; son = null;
    X.openSheet('<h3>Beden ve renk ekle</h3><div class="row-s">' + e(it.model) + '</div><div class="form" style="padding:14px 0 0"><label>Bedenler<input type="text" id="cs-b" autocomplete="off" placeholder="S, M, L, XL ya da 36-42"></label><label>Renkler<input type="text" id="cs-r" autocomplete="off" placeholder="Siyah, Beyaz"></label><div class="hint">Virgülle ayırın. Yazdığınız her beden ve renk için ayrı stok tutulur; fiyat, KDV ve öteki bilgiler bu üründen gelir. Boş bıraktığınız alan bu ürününkiyle aynı kalır.</div><button class="btn primary block" data-a="cesitliste" data-v="' + e(sku) + '">Listeyi gör</button><div id="cs-out"></div></div><div class="btn-row"><button class="btn" data-a="open" data-v="' + e(sku) + '">Vazgeç</button></div>');
  }
  function liste(sku) {
    const p = plan(X.D, X.IDX, sku, parse($('#cs-b').value), parse($('#cs-r').value)), o = $('#cs-out'); son = null; if (p.err) { o.innerHTML = '<div class="err" role="alert" style="margin-top:12px">' + e(p.err) + '</div>'; return; }
    son = p.list; const sn = X.D.items[sku].serial;
    o.innerHTML = '<div class="hint" style="margin-top:12px">' + (sn ? 'Bu ürün seri numaralı: stoğu sonra mal kabulde seri okutarak girin.' : 'Elinizdeki adetleri yazın; boş bırakırsanız 0 olur. Açılış stoğu olarak kaydedilir.') + '</div><div class="cs-g">' + p.list.map((x, i) => '<label><span>' + e([x.renk, x.beden].filter(Boolean).join(' · ')) + '</span>' + (sn ? '' : '<input type="text" inputmode="decimal" data-cs="' + i + '" placeholder="0">') + '</label>').join('') + '</div><div class="err" id="cs-err" role="alert" hidden></div><button class="btn primary block" data-a="cesitkaydet" data-v="' + e(sku) + '">' + p.list.length + ' çeşidi ekle</button>';
  }
  function kaydet(sku) {
    if (!son) return; const D = X.D, q = [...doc.querySelectorAll('[data-cs]')].map(i => (i.value.trim() === '' ? 0 : X.pnum(i.value))), h = $('#cs-err'), err = m => { h.textContent = m; h.hidden = false; };
    if (q.some(n => !(n >= 0) || !isFinite(n))) return err('Adet 0 ya da daha büyük bir sayı olmalı.'); if (son.some(x => X.IDX.byCode[C.lc(x.sku)])) { liste(sku); return X.toast('Ürünler bu arada değişmiş; liste yenilendi.'); }
    const it = D.items[sku], grp = it.grp; create(D, sku, son); X.reindex(); const mv = son.map((x, i) => (q[i] > 0 ? { ty: 'in', sku: x.sku, q: q[i], rs: 'Açılış bakiyesi' } : null)).filter(Boolean), m = mv.length ? X.postMoves(mv) : null;
    if (m) { for (const x of son) { delete D.items[x.sku]; delete D.prices[x.sku]; } if (grp) it.grp = grp; else delete it.grp; X.reindex(); return err(m); }
    X.audit('Çeşit eklendi', sku, son.length + ' çeşit: ' + son.map(x => x.sku).join(', ').slice(0, 300)); const n = son.length; son = null; X.changed(null); sheet(sku); X.toast(n + ' çeşit eklendi');
  }
  function act(a, v, el) {
    if (a === 'cesitac') sheet(v); else if (a === 'cesitekle') form(v); else if (a === 'cesitliste') liste(v); else if (a === 'cesitkaydet') kaydet(v);
    else if (a === 'cesitfiyat') { const L = group(X.D, v).filter(i => i.sku !== v), p = X.D.prices[v]; if (!X.arm('cesitfiyat' + v, el, L.length + ' çeşidin fiyatı değişecek; tekrar dokunun')) return true; const old = L.map(i => [i.sku, X.D.prices[i.sku]]); L.forEach(i => { X.D.prices[i.sku] = Object.assign({}, p); }); X.audit('Çeşitlerin fiyatı eşitlendi', v, L.length + ' ürün · satış ' + p.sell); X.changed(null); X.detail(v); X.toastAct(L.length + ' çeşidin fiyatı eşitlendi', 'Geri al', () => { old.forEach(o => { X.D.prices[o[0]] = o[1]; }); X.changed(null); X.detail(v); }); }
    else return false; return true;
  }
  return { parse, plan, create, group, rows, init: c => { X = c; }, row, block, act };
});
