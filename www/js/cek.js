/* StokShizu — çek ve senet takibi (SSCek). Belge: docs/cek.md
 * Çek ve senet zaten cari fişidir (D.cari: kind tah/ode, method cek/senet, due). Burada yalnız sonucu tutulur:
 *   D.cek[fiş id] = {st, ts, no, bank, how, pid, refs:[fiş id], kasa: kasa kaydı id, of}
 *   st: 'bekliyor' (kayıt yoksa da) | 'tamam' (tahsil edildi / ödendi) | 'ciro' (tedarikçiye verildi) | 'donuk' (karşılıksız) | 'ic' (cironun karşı fişi; listede çıkmaz)
 * Fiş verildiği gün cariden düşülmüştür; tahsil edilince cari değişmez. Karşılıksız çıkarsa ters yönde dekont yazılır ve borç geri gelir.
 * Üst yarı DOM kullanmaz (Node testleri). */
(function (root, f) {
  if (typeof module === 'object' && module.exports) module.exports = f(root, require('./core.js'), require('./cari.js'), require('./kasa.js')); else root.SSCek = f(root, root.SSCore, root.SSCari, null);
})(typeof self !== 'undefined' ? self : globalThis, function (root, C, K, G0) {
  'use strict';
  const G = () => G0 || root.SSKasa, ST = { bekliyor: 'Bekliyor', tamam: 'Kapandı', ciro: 'Tedarikçiye verildi', donuk: 'Karşılıksız', ic: '' }, isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
  const box = D => isObj(D.cek) ? D.cek : (D.cek = {}), has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  function list(D) {
    const b = box(D), out = [];
    for (const s of D.cari) {
      if (s.status === 'void' || !(s.method === 'cek' || s.method === 'senet') || !(s.kind === 'tah' || s.kind === 'ode')) continue;
      const r = has(b, s.id) ? b[s.id] : {}; if (r.st === 'ic') continue;
      const day = C.dayKey(s.due || s.ts); out.push({ s, r, al: s.kind === 'tah', st: r.st || 'bekliyor', day, seen: !!r.st });
    }
    return out.sort((a, z) => (a.day < z.day ? -1 : a.day > z.day ? 1 : 0));
  }
  const find = (D, id) => list(D).find(x => x.s.id === id);
  function sums(L, today) { const o = { al: 0, ver: 0, nal: 0, nver: 0, late: 0 }; for (const x of L) if (x.st === 'bekliyor') { o[x.al ? 'al' : 'ver'] = C.r2(o[x.al ? 'al' : 'ver'] + x.s.amt); o[x.al ? 'nal' : 'nver']++; if (x.day < today) o.late++; } return o; }
  /** Sonucu yazar. act: tamam {how:'banka'|'nakit'} | ciro {pid} | donuk | geri. Hata olursa hiçbir şey değişmez. */
  function settle(D, id, act, o) {
    o = o || {}; const x = find(D, id), now = o.now || Date.now(); if (!x) return { err: 'Kayıt bulunamadı.' };
    const L = x.s.method === 'cek' ? 'Çek' : 'Senet', no = [x.r.no, x.s.docNo].find(Boolean) || x.s.no, r = { no: x.r.no || '', bank: x.r.bank || '', ts: now };
    const slip = (kind, party, note, ek) => { const m = K.makeSlip(D, Object.assign({ kind, party, amt: x.s.amt, ts: now, note }, ek)); if (m.err) return m; m.slip.no = K.takeNo(D, kind); if (o.by) m.slip.by = o.by; D.cari.push(m.slip); return m; };
    if (act === 'geri') {
      if (x.st === 'bekliyor') return { err: 'Geri alınacak bir sonuç yok.' };
      const refs = (x.r.refs || []).map(i => D.cari.find(s => s.id === i)).filter(s => s && s.status !== 'void'), k = x.r.kasa && D.kasa.find(e => e.id === x.r.kasa && e.status !== 'void');
      if (refs.some(s => s.ts <= (D.cfg.lockTs || 0)) || (k && k.ts <= (D.cfg.lockTs || 0))) return { err: 'Kapatılmış döneme ait kayıt geri alınamaz.' };
      delete D.cek[id];
      if (k) { const e = G().voidKasa(D, k.id, L + ' sonucu geri alındı', now); if (e.err) return e; }
      for (const s of refs) { if (has(D.cek, s.id)) delete D.cek[s.id]; K.voidSlip(D, s.id, L + ' sonucu geri alındı', now); }
      if (r.no || r.bank) D.cek[id] = { st: 'bekliyor', ts: now, no: r.no, bank: r.bank }; return { ok: true };
    }
    if (act === 'donuk') {
      if (!(x.st === 'bekliyor' || x.st === 'ciro')) return { err: 'Bu kaydın sonucu yazılmış; önce geri alın.' };
      const a = slip(x.al ? 'bdek' : 'adek', x.s.party, 'Karşılıksız ' + L.toLocaleLowerCase('tr') + ' ' + no); if (a.err) return a; r.refs = (x.r.refs || []).concat(a.slip.id);
      if (x.st === 'ciro' && D.parties[x.r.pid]) { const b = slip('adek', x.r.pid, 'Karşılıksız çıkan ' + L.toLocaleLowerCase('tr') + ' ' + no); if (!b.err) r.refs.push(b.slip.id); r.pid = x.r.pid; }
      D.cek[id] = Object.assign(r, { st: 'donuk' }); return { ok: true };
    }
    if (x.st !== 'bekliyor') return { err: 'Bu kaydın sonucu yazılmış; önce geri alın.' };
    if (act === 'tamam') {
      if (o.how === 'nakit') { const m = G().makeMove(D, { kind: x.al ? 'gir' : 'cik', why: 'diger', amt: x.s.amt, note: L + ' ' + no + (x.al ? ' tahsil edildi' : ' ödendi'), now, by: o.by }); if (m.err) return m; m.rec.no = G().takeNo(D, 'KSA'); D.kasa.push(m.rec); r.kasa = m.rec.id; }
      D.cek[id] = Object.assign(r, { st: 'tamam', how: o.how === 'nakit' ? 'nakit' : 'banka' }); return { ok: true };
    }
    if (act === 'ciro') {
      if (!x.al) return { err: 'Yalnız aldığınız çek ve senet başkasına verilebilir.' }; if (!D.parties[o.pid] || o.pid === x.s.party) return { err: 'Çeki verdiğiniz kişiyi seçin.' };
      const a = slip('ode', o.pid, L + ' cirosu ' + no, { method: x.s.method, due: x.s.due, docNo: x.s.docNo }); if (a.err) return a;
      D.cek[id] = Object.assign(r, { st: 'ciro', pid: o.pid, refs: [a.slip.id] }); D.cek[a.slip.id] = { st: 'ic', ts: now, of: id }; return { ok: true };
    }
    return { err: 'Geçersiz işlem.' };
  }
  function info(D, id, no, bank) { const x = find(D, id); if (!x) return { err: 'Kayıt bulunamadı.' }; D.cek[id] = Object.assign({ st: 'bekliyor', ts: Date.now() }, x.r, { no: String(no || '').slice(0, 40), bank: String(bank || '').slice(0, 60) }); return { ok: true }; }
  /** Bozuk yedekten gelenleri ayıklar. */
  function repair(D) {
    const ids = new Set(D.cari.map(s => s.id)), out = {}, src = isObj(D.cek) ? D.cek : {}; let n = 0;
    for (const k of Object.keys(src)) { const r = src[k]; if (!ids.has(k) || !isObj(r) || !has(ST, r.st)) { n++; continue; } const e = { st: r.st, ts: +r.ts || 0 }; for (const f of ['no', 'bank', 'how', 'pid', 'kasa', 'of']) if (typeof r[f] === 'string' && r[f]) e[f] = r[f].slice(0, 80); if (Array.isArray(r.refs)) e.refs = r.refs.filter(i => ids.has(i)); out[k] = e; }
    D.cek = out; return n;
  }

  /* ================= Ekran ================= */
  let X = null, flt = 'bekliyor'; const doc = root.document, $ = s => doc.querySelector(s), e = s => X.esc(s);
  const btn = (a, v, l, c) => '<button class="btn' + (c || '') + '" data-a="' + a + '" data-v="' + e(v) + '">' + l + '</button>', kisi = p => X.partyName(p) || '—';
  const vade = x => { const n = Math.round((new Date(x.day + 'T12:00').getTime() - new Date(X.todayStr() + 'T12:00').getTime()) / 864e5); return n === 0 ? 'bugün' : n < 0 ? -n + ' gün geçti' : n + ' gün var'; };
  /** Cari sekmesindeki kart; hiç çek ya da senet yoksa yer tutmaz. */
  function card() {
    const L = list(X.D); if (!L.length) return ''; const s = sums(L, X.todayStr()), y = L.filter(x => x.st === 'bekliyor')[0];
    return '<div class="card panel s12"><div class="panel-h"><h4>Çek ve senet</h4><button class="btn" data-a="cekler">Hepsini gör</button></div><div class="tiles ck-t"><div class="card tile"><div class="l">Alacağımız</div><div class="v num">' + X.cf0.format(s.al) + '</div><div class="d">' + s.nal + ' adet bekliyor</div></div><div class="card tile"><div class="l">Ödeyeceğimiz</div><div class="v num">' + X.cf0.format(s.ver) + '</div><div class="d">' + s.nver + ' adet bekliyor</div></div></div>' +
      (y ? '<div class="row-s" style="margin-top:10px">En yakın: ' + e(kisi(y.s.party)) + ' · ' + X.cf0.format(y.s.amt) + ' · ' + X.fmtDate(y.day) + ' (' + vade(y) + ')</div>' : '') + '</div>';
  }
  function sheet() {
    const A = list(X.D), L = A.filter(x => flt === 'hepsi' || (flt === 'bekliyor' ? x.st === 'bekliyor' : x.st !== 'bekliyor')), s = sums(A, X.todayStr());
    X.openSheet('<h3>Çek ve senet</h3><div class="row-s">Alacağımız ' + X.cf0.format(s.al) + ' · ödeyeceğimiz ' + X.cf0.format(s.ver) + (s.late ? ' · <b>' + s.late + ' tanesinin günü geçti</b>' : '') + '</div><div class="chips" style="margin-top:12px">' + [['bekliyor', 'Bekleyen'], ['biten', 'Sonuçlanan'], ['hepsi', 'Hepsi']].map(f => '<button class="chip" data-a="cekflt" data-v="' + f[0] + '" aria-pressed="' + (flt === f[0]) + '">' + f[1] + '</button>').join('') + '</div>' +
      (L.length ? '<div class="list" style="margin-top:12px">' + L.slice(0, 200).map(x => '<button class="row" data-a="cekac" data-v="' + e(x.s.id) + '"><div class="row-h"><div class="grow"><div class="row-t">' + e(kisi(x.s.party)) + '</div><div class="row-s">' + (x.al ? 'Aldığımız ' : 'Verdiğimiz ') + (x.s.method === 'cek' ? 'çek' : 'senet') + (x.r.no || x.s.docNo ? ' · ' + e(x.r.no || x.s.docNo) : '') + '</div><div class="row-s">' + X.fmtDate(x.day) + (x.st === 'bekliyor' ? ' · ' + vade(x) : '') + '</div></div><div class="qty num"><b>' + X.cf0.format(x.s.amt) + '</b><br><span class="pill ' + (x.st === 'donuk' ? 'out' : x.st !== 'bekliyor' ? 'ok' : x.day < X.todayStr() ? 'low' : 'off') + '">' + ST[x.st] + '</span></div></div></button>').join('') + '</div>' : '<div class="card empty" style="margin-top:12px">Bu listede kayıt yok.</div>') +
      '<div class="hint" style="margin-top:12px">Yeni çek ya da senet için “Para aldım” ya da “Para ödedim”de ödeme şeklini Çek ya da Senet seçip vadeyi yazın.</div><div class="btn-row">' + (X.can('cari') ? '<button class="btn" data-a="slip" data-v="tah">Çek / senet aldım</button><button class="btn" data-a="slip" data-v="ode">Çek / senet verdim</button>' : '') + '<button class="btn" data-a="close">Kapat</button></div>');
  }
  function open(id) {
    const x = find(X.D, id); if (!x) return X.toast('Kayıt bulunamadı.'); const L = x.s.method === 'cek' ? 'Çek' : 'Senet', w = x.st === 'bekliyor', sups = Object.values(X.D.parties).filter(p => p.id !== x.s.party).sort((a, b) => (a.kind === 'sup' ? 0 : 1) - (b.kind === 'sup' ? 0 : 1) || String(a.name).localeCompare(b.name, 'tr'));
    X.openSheet('<div class="row-h"><div class="grow"><h3>' + (x.al ? 'Aldığımız ' : 'Verdiğimiz ') + L.toLocaleLowerCase('tr') + '</h3><div class="row-s">' + e(x.s.no) + '</div></div><span class="pill ' + (x.st === 'donuk' ? 'out' : w ? 'low' : 'ok') + '">' + ST[x.st] + '</span></div><dl class="card kv" style="margin-top:12px"><dt>' + (x.al ? 'Kimden' : 'Kime') + '</dt><dd>' + e(kisi(x.s.party)) + '</dd><dt>Tutar</dt><dd class="num"><b>' + X.cf2.format(x.s.amt) + '</b></dd><dt>Vade</dt><dd>' + X.fmtDate(x.day) + (w ? ' · ' + vade(x) : '') + '</dd>' +
      (x.r.no || x.s.docNo ? '<dt>' + L + ' no</dt><dd>' + e(x.r.no || x.s.docNo) + '</dd>' : '') + (x.r.bank ? '<dt>Banka</dt><dd>' + e(x.r.bank) + '</dd>' : '') + (x.st === 'tamam' ? '<dt>Nasıl</dt><dd>' + (x.r.how === 'nakit' ? 'Nakit (kasaya yazıldı)' : 'Banka') + '</dd>' : '') + (x.r.pid ? '<dt>Verildiği kişi</dt><dd>' + e(kisi(x.r.pid)) + '</dd>' : '') + '</dl>' +
      (w ? '<h2>Sonucu ne oldu?</h2><div class="btn-row"><button class="btn primary" data-a="cekson" data-v="' + e(id) + '" data-k="banka">' + (x.al ? 'Bankaya geçti' : 'Bankadan ödendi') + '</button><button class="btn" data-a="cekson" data-v="' + e(id) + '" data-k="nakit">' + (x.al ? 'Nakit aldım' : 'Nakit ödedim') + '</button></div>' +
        (x.al && sups.length ? '<details class="card pad" style="margin-top:12px"><summary>Başkasına verdim (ciro)</summary><div class="form" style="padding:10px 0 0"><label>Kime<select id="ck-pid"><option value="">Seçin</option>' + sups.map(p => '<option value="' + e(p.id) + '">' + e(p.name) + '</option>').join('') + '</select></label><div class="hint">Bu kişiye olan borcunuz ' + X.cf2.format(x.s.amt) + ' azalır.</div><button class="btn" data-a="cekson" data-v="' + e(id) + '" data-k="ciro">Kaydet</button></div></details>' : '') : '') +
      (w || x.st === 'ciro' ? '<details class="card pad" style="margin-top:12px"><summary>Karşılıksız çıktı / ödenmedi</summary><div class="form" style="padding:10px 0 0"><div class="hint">' + (x.al ? e(kisi(x.s.party)) + ' size yeniden ' + X.cf2.format(x.s.amt) + ' borçlu görünür' : e(kisi(x.s.party)) + ' kişisine ' + X.cf2.format(x.s.amt) + ' borcunuz yeniden açılır') + '; dekont kendiliğinden yazılır.</div><button class="btn danger" data-a="cekson" data-v="' + e(id) + '" data-k="donuk">Karşılıksız olarak yaz</button></div></details>' : '') +
      '<details class="card pad" style="margin-top:12px"><summary>Banka ve numara</summary><div class="form" style="padding:10px 0 0"><label>' + L + ' no<input type="text" id="ck-no" maxlength="40" value="' + e(x.r.no || x.s.docNo || '') + '"></label><label>Banka<input type="text" id="ck-bank" maxlength="60" value="' + e(x.r.bank || '') + '"></label><button class="btn" data-a="cekbilgi" data-v="' + e(id) + '">Kaydet</button></div></details>' +
      '<div class="err" id="ck-err" role="alert" hidden style="margin-top:12px"></div><div class="btn-row">' + (w ? '' : '<button class="btn danger" data-a="cekson" data-v="' + e(id) + '" data-k="geri">Sonucu geri al</button>') + btn('slipview', id, 'Fişi aç') + btn('cekler', '', 'Listeye dön') + '</div>');
  }
  const hata = m => { const h = $('#ck-err'); if (h) { h.textContent = m; h.hidden = false; h.scrollIntoView({ block: 'nearest' }); } else X.toast(m); };
  function act(a, v, el) {
    if (a === 'cekler') { sheet(); return true; } if (a === 'cekflt') { flt = v; sheet(); return true; } if (a === 'cekac') { open(v); return true; }
    if (a === 'cekbilgi') { const r = info(X.D, v, $('#ck-no').value.trim(), $('#ck-bank').value.trim()); if (r.err) { hata(r.err); return true; } X.changed(null); open(v); X.toast('Kaydedildi'); return true; }
    if (a !== 'cekson') return false;
    const k = el.dataset.k, x = find(X.D, v); if (!x) return true;
    const kim = kisi(x.s.party), r = settle(X.D, v, k === 'banka' || k === 'nakit' ? 'tamam' : k, { how: k, pid: ($('#ck-pid') || {}).value, by: X.user() }); if (r.err) { hata(r.err); return true; }
    X.audit((x.s.method === 'cek' ? 'Çek' : 'Senet') + ': ' + { banka: 'banka ile kapandı', nakit: 'nakit kapandı', ciro: 'başkasına verildi', donuk: 'karşılıksız', geri: 'sonuç geri alındı' }[k], x.s.no, kim + ' · ' + X.cf2.format(x.s.amt)); X.changed(null); open(v); X.toast('Kaydedildi'); return true;
  }
  return { ST, list, find, sums, settle, info, repair, init: x => { X = x; }, card, act };
});
