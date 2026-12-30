/* StokShizu — telefondaki uygulamayı dükkândaki sunucuya bağlama (SSMerkez). Belge: docs/sunucu.md
 * Yalnızca kendi Android uygulamamızda çalışır: adres köprüde durur (ShizuNative.hub / setHub), telefon ayrıca onay sorar.
 * Telefonun kendi kayıtları bağlıyken hiç yazılmaz. İlk bağlantıda kopyası alınır ve ne yapılacağı sorulur. */
(function (root) {
  'use strict';
  const S = () => root.SSStore, T = () => root.SSTelefon, base = () => S().hub.base || '';
  const ONAY = 'hmstock-merkez-onay', YENI = 'hmstock-token-yeni', TOK = 'hmstock-token';
  const ls = (k, v) => { try { if (v === undefined) return root.localStorage.getItem(k) || ''; if (v === null) root.localStorage.removeItem(k); else root.localStorage.setItem(k, v); } catch (e) { } return ''; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const native = () => !!(T() && T().native && T().hasHub());
  let X = null;

  /** QR kodundaki ya da elle yazılan bağlantı → {base, t} ya da {err}. */
  function parse(text) {
    let s = String(text || '').trim(), u; if (!s) return { err: 'Bağlantıyı yapıştırın ya da QR kodu okutun.' };
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'https://' + s;
    try { u = new URL(s); } catch (e) { return { err: 'Bağlantı okunamadı. QR kodu yeniden okutun.' }; }
    if (u.protocol === 'http:') return { err: 'Bu bağlantı şifresiz (http). Sunucuyu sertifikayla başlatın.' };
    if (u.protocol !== 'https:' || u.username || u.password) return { err: 'Bu bir sunucu bağlantısı değil.' };
    const t = u.searchParams.get('t') || ''; if (t && !/^[\w-]{16,200}$/.test(t)) return { err: 'Bağlantıdaki anahtar geçersiz. QR kodu yeniden okutun.' };
    return { base: u.origin, t };
  }
  /** Onay telefonda verilir; anahtar ancak o adrese gerçekten bağlanınca kullanılır. */
  function connect(text) {
    const r = parse(text); if (r.err) return r;
    if (!r.t) return { err: 'Bağlantıda anahtar yok. Sunucu bilgisayarındaki QR kodu okutun.' };
    if (r.base === base()) { ls(TOK, r.t); root.location.reload(); return r; }
    ls(YENI, JSON.stringify(r)); T().setHub(r.base); return r;
  }
  /** Açılışta: yeni adrese geçildiyse anahtarı yerleştirir. */
  function token() {
    let y = null; try { y = JSON.parse(ls(YENI) || 'null'); } catch (e) { }
    if (y && y.base === base()) { ls(TOK, y.t); S().setSession(''); ls(YENI, null); }
    return ls(TOK);
  }
  /** Sertifika onayı beklenirken ilk istek uzun sürebilir. */
  const bekle = () => (ls(ONAY).split('|')[0] === base() ? 8000 : 90000);

  /* ---------- İlk bağlantı ---------- */
  const dolu = D => !!D && ['items', 'parties', 'docs'].some(k => Object.keys(D[k] || {}).length) || !!D && ['moves', 'cari', 'servis', 'gider', 'kasa'].some(k => (D[k] || []).length);
  function sor(html) {
    X.hide(); const el = document.createElement('div'); el.id = 'mk-sor'; el.className = 'login'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = '<div class="login-bg" aria-hidden="true"></div><div class="login-card">' + html + '<div class="err" role="alert" hidden></div></div>'; document.body.appendChild(el);
    const b = el.querySelector('button'); if (b) b.focus({ preventScroll: true });
    return { el, err(m) { const e = el.querySelector('.err'); e.textContent = m; e.hidden = false; }, busy(on) { el.querySelectorAll('button').forEach(x => { x.disabled = on; }); },
      secim() { return new Promise(res => { el.onclick = e => { const x = e.target.closest('[data-mk]'); if (x) res(x.dataset.mk); }; }); } };
  }
  const btn = (k, t, c) => '<button type="button" class="btn block ' + (c || '') + '" data-mk="' + k + '" style="margin-top:10px">' + t + '</button>';
  /** Giriş yapıldıktan, merkezin verisi açılmadan önce çağrılır. x: {migr, hide, user()}. */
  async function first(x) {
    X = x; if (!base()) return;
    const damga = () => base() + '|' + ls('hmstock-idb-ts'); if (ls(ONAY) === damga()) return;
    let l; for (;;) {
      try { l = await S().loadLocal(); break; } catch (e) {
        const d = sor('<h1>Telefondaki kayıtlar okunamadı</h1><p class="login-sub">Kaybolmamaları için bağlantı durduruldu. (' + esc(e && e.message || e) + ')</p>' + btn('tekrar', 'Tekrar dene', 'primary') + btn('kes', 'Merkezden ayrıl'));
        const k = await d.secim(); d.el.remove(); if (k === 'kes') { T().setHub(''); await new Promise(r => setTimeout(r, 4000)); }
      }
    }
    const L = l && x.migr(l.raw); if (!dolu(L)) { ls(ONAY, damga()); return; }
    const data = await S().hubState(), u = data && S().unpack(data), bos = !u || !dolu(u.raw.D || u.raw), usr = x.user(), gonder = bos && (!usr || usr.role === 'yonetici');
    const n = Object.keys(L.items).length, m = L.moves.length;
    const d = sor('<h1>Bu telefonda da kayıt var</h1><p class="login-sub">Telefonda <b>' + n + ' ürün, ' + m + ' stok hareketi</b> duruyor. ' + (bos ? 'Merkez henüz boş.' : 'Merkezde başka kayıtlar var; ikisi birleştirilmez.') + ' Telefondaki kayıtlar silinmez, önce kopyası alınır.</p>' +
      (gonder ? btn('gonder', 'Telefondaki kayıtları merkeze gönder', 'primary') : '') + btn('devam', bos ? 'Boş merkezle devam et' : 'Merkezdeki kayıtlarla devam et', gonder ? '' : 'primary') + btn('kes', 'Vazgeç, telefonda kal') +
      '<p class="login-foot">' + (bos && !gonder ? 'Telefondaki kayıtları merkeze yalnızca yönetici gönderebilir.' : 'Merkezden ayrılınca telefondaki kayıtlar yeniden açılır.') + '</p>');
    for (;;) {
      const k = await d.secim(); d.busy(true);
      if (k === 'kes') { T().setHub(''); d.busy(false); continue; }        // telefon onaylarsa sayfa yeniden açılır
      const c = await S().undoCopy(''); if (!c.ok || (c.name && !await S().readBackup(c.name).catch(() => null))) { d.err('Telefondaki kayıtların kopyası alınamadı' + (c.reason ? ' (' + c.reason + ')' : '') + '. Hiçbir şey değiştirilmedi.'); d.busy(false); continue; }
      if (k === 'gonder') {
        const D = x.migr(l.raw), P = root.SSPhoto; delete D._notes;
        D.audit.unshift(Object.assign({ id: root.SSCore.uid(), ts: Date.now(), act: 'Yedekten geri yüklendi', sku: '', det: 'Telefondaki kayıtlar merkeze gönderildi' }, usr ? { by: usr.name } : {}));
        const r = await S().save(D); if (!r.ok) { d.err('Gönderilemedi: ' + (r.err || 'bağlantı kurulamadı') + ' Telefondaki kayıtlar yerinde.'); d.busy(false); continue; }
        const ids = new Set([...Object.values(D.items), ...D.servis].flatMap(i => i.photos || []));
        for (const id of ids) try { const b = await P.phoneBlob(id); if (b) await P.put(id, b); } catch (e) { }
        P.flush().catch(() => { });
      }
      ls(ONAY, damga()); d.el.remove(); return;
    }
  }

  /* ---------- Ayarlar ---------- */
  const kes = () => (native() && base() ? '<button class="btn" data-a="mkkes">Merkezden ayrıl</button>' : '');
  const bagla = t => (native() ? '<button class="btn primary" data-a="mkac">' + (t || 'Merkeze bağlan') + '</button>' : '');
  function html() {
    if (!native()) return '';
    return '<div class="card form sx-card"><div class="hint">' + (base() ? 'Bu telefon <b>' + esc(base().replace('https://', '')) + '</b> adresindeki merkeze bağlı. Kayıtlar orada durur; merkez kapalıyken bu telefonda işlem yapılamaz.'
      : 'Dükkândaki bilgisayarda StokShizu sunucusu çalışıyorsa bütün telefonlar aynı kayıtlarla çalışır. Bağlanınca bu telefonun kendi kayıtları silinmez.') + '</div><div class="btn-row" style="margin-top:0">' + bagla(base() ? 'Başka merkeze bağlan' : '') + kes() + '</div></div>';
  }
  /** app.js tık dağıtıcısı çağırır. y: {openSheet, scanSheet, toast}. İşlendiyse true. */
  function act(a, y) {
    if (!/^mk/.test(a)) return false;
    if (!native()) { y.toast('Bu özellik için telefondaki uygulamanın yeni sürümü gerekli.'); return true; }
    const dene = t => { const r = connect(t); if (!r.err) return; if (!document.querySelector('#mk-err')) ac(y); const e = document.querySelector('#mk-err'); e.textContent = r.err; e.hidden = false; return false; };   // false: pencere açık kalır
    if (a === 'mkac') ac(y);
    else if (a === 'mktara') y.scanSheet(dene);
    else if (a === 'mkbag') dene(document.querySelector('#mk-url').value);
    else if (a === 'mkkes') y.openSheet('<h3>Merkezden ayrıl</h3><div class="hint" style="margin-top:8px">Bu telefon kendi eski kayıtlarına döner. Merkezde yapılan işlemler telefona inmez, merkezde kalır.</div><div class="btn-row"><button class="btn danger" data-a="mkkesin">Bağlantıyı kes</button><button class="btn" data-a="close">Vazgeç</button></div>');
    else if (a === 'mkkesin') T().setHub('');
    return true;
  }
  function ac(y) {
    y.openSheet('<h3>Merkeze bağlan</h3><ol class="row-s" style="padding-left:18px"><li>Telefon, sunucu bilgisayarıyla aynı Wi-Fi ağında olsun.</li><li>O bilgisayarda <b>localhost:8480/bagla</b> sayfasını açın.</li><li>Ekrandaki QR kodu okutun, telefonun sorularını onaylayın.</li></ol>' +
      '<button class="btn primary block" data-a="mktara">QR kodu okut</button><div class="form" style="padding:14px 0 0"><label>Bağlantı <span class="opt">kamera çalışmazsa</span><input type="text" id="mk-url" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="https://192.168.1.20:8443/?t=…"></label>' +
      '<div class="err" id="mk-err" role="alert" hidden></div><div class="btn-row"><button class="btn" data-a="mkbag">Bağlan</button><button class="btn" data-a="close">Vazgeç</button></div></div>');
  }
  root.SSMerkez = { parse, token, bekle, first, html, kes, bagla, act, get native() { return native(); } };
})(typeof window !== 'undefined' ? window : globalThis);
