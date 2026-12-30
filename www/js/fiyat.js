/* StokShizu — müşteriye özel fiyat ve kampanya (SSFiyat).
 * parties[id].ozel = {pct, f:{stok kodu: fiyat}}  ·  D.kampanya = [{id, ad, from, to, tur:'hepsi'|'cat'|'brand'|'sku', v, pct, off?}]
 * İndirimler üst üste binmez: müşteriye en ucuz gelen tek kural uygulanır. Ürüne yazılan özel fiyat her zaman geçerlidir.
 * Yalnız satışta önerilen fiyatı belirler; kasadaki kişi fiyatı değiştirebilir, kaydedilen fiyat satışta yazandır. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(root, require('./core.js')); else root.SSFiyat = f(root, root.SSCore); })(typeof self !== 'undefined' ? self : globalThis, function (root, C) {
  'use strict';
  const TUR = { hepsi: 'Bütün ürünler', cat: 'Kategori', brand: 'Marka', sku: 'Tek ürün' }, has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k), isObj = o => !!o && typeof o === 'object' && !Array.isArray(o), pct = v => +v > 0 && +v < 100;
  const isDay = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !isNaN(new Date(s + 'T12:00').getTime());
  const uyar = (k, it) => k.tur === 'hepsi' || (k.tur === 'sku' ? it.sku === k.v : C.lc(it[k.tur] || '') === C.lc(k.v));
  const acik = (k, day) => !k.off && k.from <= day && day <= k.to;
  /** {v: fiyat, list: liste fiyatı, why} ; kural yoksa why boş. */
  function price(D, sku, pid, day) {
    const it = D.items[sku], lp = C.listPriceTRY(D, sku).sell || 0, o = pid && D.parties[pid] && D.parties[pid].ozel; let r = { v: lp, list: lp, why: '' }; if (!it || it.flex) return r;
    if (o && has(o.f, sku) && +o.f[sku] >= 0) return { v: +o.f[sku], list: lp, why: 'Müşteriye özel fiyat' };
    const dene = (p, why) => { const v = C.r2(lp * (1 - p / 100)); if (v < r.v) r = { v, list: lp, why }; };
    if (o && pct(o.pct)) dene(+o.pct, 'Müşteri indirimi %' + o.pct); for (const k of D.kampanya || []) if (acik(k, day) && uyar(k, it)) dene(+k.pct, k.ad + ' %' + k.pct); return r;
  }
  function check(o) { if (!String(o.ad || '').trim()) return 'Kampanyaya bir ad yazın.'; if (!pct(o.pct)) return 'İndirim 0 ile 100 arasında olmalı.'; if (!isDay(o.from) || !isDay(o.to)) return 'Başlangıç ve bitiş tarihini seçin.'; if (o.to < o.from) return 'Bitiş, başlangıçtan önce olamaz.'; if (!has(TUR, o.tur)) return 'Kampanyanın neyi kapsadığını seçin.'; if (o.tur !== 'hepsi' && !String(o.v || '').trim()) return TUR[o.tur] + ' seçin.'; return ''; }
  function repair(D) {
    let n = 0; const seen = new Set();
    D.kampanya = (Array.isArray(D.kampanya) ? D.kampanya : []).filter(k => { const ok = isObj(k) && typeof k.id === 'string' && !seen.has(k.id) && !check(k); if (!ok) { n++; return false; } seen.add(k.id); return true; }).map(k => { const o = { id: k.id, ad: String(k.ad).slice(0, 60), from: k.from, to: k.to, tur: k.tur, v: k.tur === 'hepsi' ? '' : String(k.v).slice(0, 120), pct: +k.pct }; if (k.off === true) o.off = true; return o; });
    for (const id in D.parties) { const p = D.parties[id]; if (!isObj(p) || p.ozel === undefined) continue; const o = {}, s = isObj(p.ozel) ? p.ozel : {}; if (pct(s.pct)) o.pct = +s.pct; if (isObj(s.f)) for (const k of Object.keys(s.f)) if (k !== '__proto__' && isFinite(+s.f[k]) && +s.f[k] >= 0) (o.f = o.f || {})[k] = +s.f[k]; if (o.pct || o.f) p.ozel = o; else delete p.ozel; } return n;
  }

  /* ================= Ekran ================= */
  let X = null; const doc = root.document, $ = s => doc.querySelector(s), e = s => X.esc(s), g = s => (($(s) || {}).value || '').trim();
  const hata = m => { const h = $('#fy-err'); if (h) { h.textContent = m; h.hidden = !m; } };
  const kapsam = k => k.tur === 'hepsi' ? 'bütün ürünler' : k.tur === 'sku' ? X.itemLabel(k.v) : k.v;
  function sheet() {
    const t = X.todayStr(), L = X.D.kampanya.slice().sort((a, b) => (b.to < a.to ? -1 : 1));
    X.openSheet('<h3>Kampanyalar</h3><div class="row-s">Satış ekranında fiyat kendiliğinden indirimli gelir.</div>' + (L.length ? '<div class="list" style="margin-top:12px">' + L.map(k => '<div class="row"><div class="row-h"><div class="grow"><div class="row-t">' + e(k.ad) + ' · %' + X.fq(k.pct) + '</div><div class="row-s">' + e(kapsam(k)) + ' · ' + X.fmtDate(k.from) + ' – ' + X.fmtDate(k.to) + '</div></div><div class="qty"><span class="pill ' + (acik(k, t) ? 'ok">Sürüyor' : k.off ? 'off">Durduruldu' : k.to < t ? 'off">Bitti' : 'low">Başlayacak') + '</span>' + (k.to >= t ? '<br><button class="linkbtn" data-a="fydur" data-v="' + e(k.id) + '">' + (k.off ? 'Başlat' : 'Durdur') + '</button>' : '') + '</div></div></div>').join('') + '</div>' : '<div class="card empty" style="margin-top:12px">Henüz kampanya yok.</div>') +
      '<div class="btn-row"><button class="btn primary" data-a="fyyeni">Yeni kampanya</button><button class="btn" data-a="close">Kapat</button></div>');
  }
  function form() {
    const L = X.IDX.list, u = f => [...new Set(L.map(i => i[f]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr')), dl = (id, a) => '<datalist id="' + id + '">' + a.slice(0, 500).map(x => '<option value="' + e(x) + '"></option>').join('') + '</datalist>', t = X.todayStr();
    X.openSheet('<h3>Yeni kampanya</h3><div class="form" style="padding:14px 0 0"><label>Adı<input type="text" id="fy-ad" maxlength="60" placeholder="Örn. Hafta sonu indirimi"></label><label>İndirim %<input type="text" inputmode="decimal" id="fy-pct" placeholder="10"></label><div class="two"><label>Başlangıç<input type="date" id="fy-from" value="' + t + '"></label><label>Bitiş<input type="date" id="fy-to" value="' + t + '"></label></div>' +
      '<label>Kapsam<select id="fy-tur">' + Object.keys(TUR).map(k => '<option value="' + k + '">' + TUR[k] + '</option>').join('') + '</select></label><label id="fy-vw" hidden><span id="fy-vl"></span><input type="text" id="fy-v" list="fy-l-cat" autocomplete="off"></label>' + dl('fy-l-cat', u('cat')) + dl('fy-l-brand', u('brand')) + dl('fy-l-sku', L.map(i => i.sku)) +
      '<div class="err" id="fy-err" role="alert" hidden></div><button class="btn primary block" data-a="fykaydet">Kampanyayı kaydet</button></div><div class="btn-row"><button class="btn" data-a="fyler">Vazgeç</button></div>');
  }
  /** Cari kartındaki bölüm (yalnız müşteri). */
  function block(pid) {
    const p = X.D.parties[pid]; if (!p || p.kind !== 'cus') return ''; const o = p.ozel || {}, f = Object.keys(o.f || {}).filter(s => X.D.items[s]);
    return '<details class="card pad" style="margin-top:14px"' + (o.pct || f.length ? ' open' : '') + '><summary>Özel fiyat ve indirim</summary>' + (o.pct ? '<div class="row-s" style="margin-top:8px">Bütün alışverişlerinde <b>%' + X.fq(o.pct) + '</b> indirim</div>' : '') +
      (f.length ? '<div class="list" style="margin-top:8px">' + f.map(s => '<div class="row"><div class="row-h"><div class="grow"><div class="row-t">' + e(X.itemLabel(s)) + '</div><div class="row-s">liste ' + X.cf2.format(C.listPriceTRY(X.D, s).sell || 0) + '</div></div><div class="qty num"><b>' + X.cf2.format(o.f[s]) + '</b>' + (X.can('cari') ? '<br><button class="linkbtn" data-a="fysil" data-v="' + e(pid) + '" data-s="' + e(s) + '">Kaldır</button>' : '') + '</div></div></div>').join('') + '</div>' : '') +
      (X.can('cari') ? '<div class="form" style="padding:10px 0 0"><label>Her üründe indirim % <input type="text" inputmode="decimal" id="fy-opct" value="' + (o.pct ? X.numIn(o.pct) : '') + '" placeholder="yok"></label><button class="btn" data-a="fypct" data-v="' + e(pid) + '">İndirimi kaydet</button><div class="two"><label>Stok kodu ya da barkod<input type="text" id="fy-sku" list="fy-l-sku2" autocomplete="off"></label><label>Özel fiyat (TL)<input type="text" inputmode="decimal" id="fy-fiyat"></label></div><datalist id="fy-l-sku2">' + X.IDX.list.slice(0, 500).map(i => '<option value="' + e(i.sku) + '">' + e(i.model) + '</option>').join('') + '</datalist><div class="err" id="fy-err" role="alert" hidden></div><button class="btn" data-a="fyekle" data-v="' + e(pid) + '">Özel fiyat ekle</button></div>' : '') + '</details>';
  }
  const chip = () => X.can('urun') ? '<button class="chip" data-a="fyler">Kampanyalar' + (n => n ? ' (' + n + ')' : '')(X.D.kampanya.filter(k => acik(k, X.todayStr())).length) + '</button>' : '';
  const son = (pid, act, det) => { const o = X.D.parties[pid].ozel || {}; if (!o.pct && !(o.f && Object.keys(o.f).length)) delete X.D.parties[pid].ozel; X.audit(act, pid, det); X.changed(null); X.cari(pid); X.toast('Kaydedildi'); };
  function act(a, v, el) {
    if (a === 'fyler') sheet(); else if (a === 'fyyeni') form();
    else if (a === 'fykaydet') { const k = { ad: g('#fy-ad'), pct: X.pnum(g('#fy-pct')), from: g('#fy-from'), to: g('#fy-to'), tur: g('#fy-tur'), v: g('#fy-v') }; let m = check(k); if (!m && k.tur === 'sku') { const s = X.IDX.byCode[C.lc(k.v)]; if (s) k.v = s; else m = 'Bu stok kodu bulunamadı.'; } if (!m && (k.tur === 'cat' || k.tur === 'brand') && !X.IDX.list.some(i => uyar(k, i))) m = 'Bu ' + TUR[k.tur].toLocaleLowerCase('tr') + ' ile ürün yok.'; if (m) { hata(m); return true; } if (k.tur === 'hepsi') k.v = ''; k.id = C.uid(); X.D.kampanya.push(k); X.audit('Kampanya eklendi', '', k.ad + ' %' + k.pct + ' · ' + kapsam(k)); X.changed(null); sheet(); }
    else if (a === 'fydur') { const k = X.D.kampanya.find(x => x.id === v); if (k) { if (k.off) delete k.off; else k.off = true; X.audit(k.off ? 'Kampanya durduruldu' : 'Kampanya başlatıldı', '', k.ad); X.changed(null); sheet(); } }
    else if (a === 'fypct') { const t = g('#fy-opct'), n = t === '' ? 0 : X.pnum(t); if (!(n === 0 || pct(n))) { hata('İndirim 0 ile 100 arasında olmalı.'); return true; } const p = X.D.parties[v]; p.ozel = Object.assign({}, p.ozel); if (n) p.ozel.pct = n; else delete p.ozel.pct; son(v, 'Müşteri indirimi', p.name + ' · %' + n); }
    else if (a === 'fyekle') { const s = X.IDX.byCode[C.lc(g('#fy-sku'))], n = X.pnum(g('#fy-fiyat')); if (!s) { hata('Bu kodla ürün yok.'); return true; } if (!(n >= 0) || g('#fy-fiyat') === '') { hata('Fiyatı yazın.'); return true; } const p = X.D.parties[v]; p.ozel = Object.assign({}, p.ozel); p.ozel.f = Object.assign({}, p.ozel.f, { [s]: n }); son(v, 'Müşteriye özel fiyat', p.name + ' · ' + s + ' · ' + n); }
    else if (a === 'fysil') { const p = X.D.parties[v]; if (p.ozel && p.ozel.f) { p.ozel.f = Object.assign({}, p.ozel.f); delete p.ozel.f[el.dataset.s]; if (!Object.keys(p.ozel.f).length) delete p.ozel.f; } son(v, 'Müşteriye özel fiyat kaldırıldı', p.name + ' · ' + el.dataset.s); }
    else return false; return true;
  }
  function init(c) { X = c; doc.addEventListener('change', ev => { if (ev.target.id !== 'fy-tur') return; const t = ev.target.value; $('#fy-vw').hidden = t === 'hepsi'; $('#fy-vl').textContent = t === 'sku' ? 'Stok kodu ya da barkod' : TUR[t]; $('#fy-v').value = ''; $('#fy-v').setAttribute('list', 'fy-l-' + t); }); }
  return { price, check, acik, repair, init, act, block, chip };
});
