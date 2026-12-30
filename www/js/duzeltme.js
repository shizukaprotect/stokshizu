/* StokShizu — eski sürümlerden kalan kayıtları gözden geçirip düzeltme (SSDuzeltme).
 * Hiçbir şey kendiliğinden yazılmaz: önce liste, sonra seçim, sonra kayıt. Yazılanların hepsi geri alınabilir.
 *  1) Kur farkı: düzeltmeden önce kapanmış dövizli hesaplar (K.fxOldList / K.fxClose) → KFD fişi, iptal edilebilir.
 *  2) Seri listesi: satıldığı hâlde stokta görünen (ya da tersi) seriler (C.serialIssues / C.serialFixMoves) → miktarsız kayıt, ters kayıtla geri alınır.
 * Ayrıca: seri takibi açılmadan önceki satışın iadesinde ve iptalinde seri numarasını isteyen form parçaları.
 * Yetki ACT_PERM ile app.js'te denetlenir. */
(function (root) {
  'use strict';
  let X = null, plan = { fx: [], sn: [] };
  const C = root.SSCore, K = root.SSCari, q = s => document.querySelector(s), e = s => X.esc(s);
  const rate = c => C.rate(X.D, c), can = a => X.can(a);
  const scan = () => ({ fx: K.fxOldList(X.D, rate, Date.now()), sn: C.serialIssues(X.D, X.IDX) });
  const yon = b => (b > 0 ? 'bize borçlu' : 'biz borçluyuz');

  /** Ayarlar → Sağlık içindeki satır. */
  function row() {
    let p; try { p = scan(); } catch (x) { return ''; }
    const f = p.fx.filter(x => x.ok).length, s = p.sn.filter(x => x.ok).length, look = p.fx.length + p.sn.length - f - s;
    const t = [f ? '<b>' + f + '</b> dövizli hesapta eski kur farkı' : '', s ? '<b>' + s + '</b> üründe seri listesi stokla uyuşmuyor' : '', look ? '<b>' + look + '</b> kayda elle bakılmalı' : ''].filter(Boolean);
    return '<div class="sg-row"><span class="sg-i ' + (t.length ? 'warn' : 'ok') + '">' + X.phI(t.length ? 'warning-circle' : 'check-circle') + '</span><div class="grow"><b>Eski sürümden kalanlar</b><div class="row-s">' +
      (t.length ? t.join(' · ') + '. Önce listeyi görürsünüz, seçmediğiniz değişmez.' : 'Düzeltilecek eski kur farkı ya da seri kaydı yok.') + '</div></div>' + (t.length ? '<button class="btn primary" data-a="dzopen">Listeyi gör</button>' : '') + '</div>';
  }
  const chk = (g, i, main, sub) => '<label class="dz-row"><input type="checkbox" data-dz="' + g + '" value="' + i + '"><span><b>' + main + '</b><small>' + sub + '</small></span></label>';
  function sheet() {
    plan = scan();
    const fx = plan.fx.filter(x => x.ok), fw = plan.fx.filter(x => !x.ok), sn = plan.sn.filter(x => x.ok), sw = plan.sn.filter(x => !x.ok), name = p => e((X.D.parties[p] || {}).name || p);
    let h = '<h3>Eski kayıtları düzelt</h3><div class="row-s">Doğru olanları işaretleyin. İşaretlemedikleriniz olduğu gibi kalır.</div>';
    if (fx.length) h += '<h2>Eski kur farkları</h2><div class="hint">Bu hesapların döviz borcu kapanmış, ama ödeme günündeki kur farklı olduğu için TL defterinde bakiye kalmış. Fark, <b>kur farkı</b> fişiyle kapatılır; bugünün tarihiyle yazılır.</div><div class="card dz-list">' +
      fx.map((x, i) => chk('fx', i, name(x.pid), 'Şimdi: ' + X.cf2.format(Math.abs(x.bal)) + ' ' + yon(x.bal) + ' → sonra: ' + (Math.abs(x.after) < 0.01 ? 'bakiye yok' : X.cf2.format(x.after)) + '<br>Yazılacak: ' + e(x.cur) + ' kur farkı ' + X.cf2.format(x.amt) + (x.last ? ' · son ödeme ' + X.dfl.format(x.last) : ''))).join('') + '</div>';
    if (sn.length) h += '<h2>Seri listesi</h2><div class="hint">Eski sürümde geçmiş tarihe yazılan satış, seriyi stokta bırakabiliyordu. Düzeltme yalnız seri listesini değiştirir; <b>stok adedi, maliyet, ciro ve belge tarihleri aynı kalır</b>.</div><div class="card dz-list">' +
      sn.map((x, i) => { const o = x.fix.filter(f => f.to === 'out').map(f => e(f.sn)), n = x.fix.filter(f => f.to === 'in').map(f => e(f.sn)); return chk('sn', i, e(X.itemLabel(x.sku)), 'Stok ' + X.fq(x.stock) + ' · listede ' + x.listed + ' seri → ' + X.fq(x.stock) + (o.length ? '<br>Listeden çıkacak: <b>' + o.join(', ') + '</b>' : '') + (n.length ? '<br>Listeye girecek: <b>' + n.join(', ') + '</b>' : '')); }).join('') + '</div>';
    if (fw.length || sw.length) h += '<h2>Elle bakılacaklar</h2><div class="card pad dz-why">' + fw.map(x => '<div><b>' + name(x.pid) + '</b> · ' + X.cf2.format(Math.abs(x.bal)) + ' ' + yon(x.bal) + '<small>' + ({ kur: e(x.cur) + ' kuru yok. Ayarlar → Döviz kurları’ndan girip yeniden bakın.', karisik: 'Bazı kayıtlarda o günün kuru yazılı değil; borcun kapandığı kesin değil. Ekstreyi karşılaştırın.', fazla: e(X.cfx(x.over || 0, x.cur)) + ' fazla ödeme görünüyor. Ödeme kayıtlarını denetleyin.' }[x.why] || e(x.err || '')) + '</small></div>').join('') +
      sw.map(x => '<div><b>' + e(X.itemLabel(x.sku)) + '</b> · stok ' + X.fq(x.stock) + ', listede ' + x.listed + ' seri<small>Kayıtlardan hangi serinin eksik ya da fazla olduğu anlaşılmıyor. Raftaki seriyi sayıp İşlemler → Sayım ile düzeltin.</small></div>').join('') + '</div>';
    if (!plan.fx.length && !plan.sn.length) h += '<div class="card empty" style="margin-top:12px">Düzeltilecek kayıt yok.</div>';
    h += '<div class="err" id="dz-err" role="alert" hidden style="margin-top:12px"></div><div class="btn-row">' + (fx.length || sn.length ? '<button class="btn primary" data-a="dzgo">Seçilenleri düzelt</button>' : '') + '<button class="btn" data-a="close">Kapat</button></div>';
    X.openSheet(h);
  }
  const err = m => { const b = q('#dz-err'); if (b) { b.textContent = m; b.hidden = false; b.scrollIntoView({ block: 'nearest' }); } else X.toast(m); };
  function go() {
    const pick = g => [...document.querySelectorAll('[data-dz="' + g + '"]:checked')].map(b => plan[g].filter(x => x.ok)[+b.value]).filter(Boolean), fx = pick('fx'), sn = pick('sn');
    if (!fx.length && !sn.length) return err('Önce listeden seçin.');
    const cur = scan(), D = X.D;   // liste açıkken veri değişmiş olabilir: aynı değilse yazılmaz
    const same = fx.every(x => cur.fx.some(y => y.ok && y.pid === x.pid && y.amt === x.amt && y.side === x.side)) && sn.every(x => cur.sn.some(y => y.ok && y.sku === x.sku && JSON.stringify(y.fix) === JSON.stringify(x.fix)));
    if (!same) { sheet(); return err('Kayıtlar bu arada değişmiş. Liste yenilendi; yeniden seçin.'); }
    const now = Date.now(), moves = sn.flatMap(x => C.serialFixMoves(D, x, now));
    if (moves.length) { const m = X.postMoves(moves, { silent: true }); if (m) return err(m); X.audit('Seri listesi düzeltildi', '', sn.map(x => x.sku + ': ' + x.fix.map(f => f.sn + (f.to === 'out' ? ' çıktı' : ' girdi')).join(', ')).join(' · ')); }
    const slips = [], bad = [];
    for (const x of fx) { const r = K.fxClose(D, x.pid, rate, now); if (r && r.slip) { r.slip.note += ' (eski hesap)'; slips.push(r.slip); X.audit('Eski kur farkı kapatıldı', r.slip.no, X.partyName(x.pid) + ' · ' + X.cf2.format(r.slip.amt)); } else bad.push(X.partyName(x.pid)); }
    X.closeSheet(); X.changed(null);
    if (bad.length) return X.toast('Şu hesaplar düzeltilmedi: ' + bad.join(', '), 8000);
    X.toastAct([slips.length ? slips.length + ' kur farkı kapatıldı' : '', sn.length ? sn.length + ' ürünün seri listesi düzeltildi' : ''].filter(Boolean).join(' · '), 'Geri al', () => undo(slips.map(s => s.id), moves.map(m => m.id)), 12000);
  }
  function undo(slips, moves) {
    const D = X.D, why = 'Düzeltme geri alındı', bad = [];
    for (const id of slips) { const r = K.voidSlip(D, id, why); if (r.err) bad.push(r.err); else X.audit('Cari fişi iptal edildi', r.slip.no, why); }
    const L = []; for (const id of moves) { const r = C.makeStorno(D, X.IDX, id, { reason: why }); if (r.err) bad.push(r.err); else L.push(r.move); }
    if (L.length) { const m = X.postMoves(L, { silent: true }); if (m) bad.push(m); else X.audit('Hareket iptal edildi (ters kayıt)', '', why); }
    X.changed(null); X.toast(bad.length ? 'Bir kısmı geri alınamadı: ' + bad[0] : 'Düzeltme geri alındı', bad.length ? 7000 : 0);
  }

  /* ---------- Seri takibi açılmadan önceki satışlar ---------- */
  const left = (doc, l) => { const known = X.IDX.sn[l.sku] || {}, added = (l.sn || []).filter(s => !known[C.lc(s)]).length; return Math.max(0, Math.floor(C.untrackedSales(X.D, X.IDX, l.sku).reduce((a, x) => a + x.left, 0) + 1e-9) - added); };
  /** İade satırının altındaki açıklama ve onay. */
  function retHtml(doc, l, i) {
    if (doc.kind !== 'sret') return '';
    const a = doc.snAsk, n = left(doc, l);
    if (a && a.i === i && n > 0) return '<div class="dz-ask" role="alert"><b>' + e(a.s) + ' daha önce hiç kaydedilmemiş.</b><span>Bu ürün, seri takibi açılmadan önceki satışlardan biriyse bu numarayla geri alınır ve stoğa bu seriyle girer. Numarayı ürünün üzerinden denetleyin.</span><div class="btn-row"><button class="btn primary" data-a="snyeni" data-v="' + i + '">Numara doğru, iade al</button><button class="btn" data-a="snvaz">Numarayı düzelt</button></div></div>';
    return n > 0 ? '<div class="hint" style="margin-top:8px">Seri takibi açılmadan önce satılan <b>' + X.fq(n) + '</b> adet var. Onlardan biri geri geldiyse ürünün üzerindeki seri numarasını okutun ya da yazın.</div>' : '';
  }
  /** Bilinmeyen seri iade satırına yazıldı: sorulacaksa true. */
  function ask(doc, i, s) { const l = doc.lines[i]; if (doc.kind !== 'sret' || !l || (X.IDX.sn[l.sku] || {})[C.lc(s)] || !(left(doc, l) > 0)) return false; doc.snAsk = { i, s }; return true; }
  /** İptal formundaki seri kutuları (satışta seri yazılmamış, ürün artık seri takipli). */
  function voidHtml(ids) {
    return ids.map(id => { const n = C.needSn(X.D, X.IDX, id), m = X.IDX.byId[id]; if (!n) return ''; const plus = (m.ty === 'out' ? 1 : -1) * m.q > 0;
      return '<label>' + e(X.itemLabel(m.sku)) + ': ' + X.fq(n) + ' seri numarası<input type="text" data-vsn="' + e(id) + '" autocomplete="off" placeholder="' + (n > 1 ? 'virgülle ayırın' : 'ürünün üzerindeki numara') + '"><small class="row-s">Bu kayıt seri takibi açılmadan önce yapılmış. ' + (plus ? 'Stoğa dönecek ürünün' : 'Stoktan çıkacak ürünün') + ' seri numarasını yazın.</small></label>'; }).join('');
  }
  const readSn = () => { const o = {}; document.querySelectorAll('[data-vsn]').forEach(i => { o[i.dataset.vsn] = i.value.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean); }); return o; };
  function act(a) { if (a === 'dzopen') sheet(); else if (a === 'dzgo') go(); else return false; return true; }
  root.SSDuzeltme = { init: x => { X = x; }, row, act, retHtml, ask, voidHtml, readSn };
})(window);
