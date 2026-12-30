/* StokShizu — uygulama kilidi (SSKilit): PIN, telefonda ayrıca parmak izi ya da ekran kilidi. Cihaza özeldir, yedeğe girmez.
 * Bu bir perdedir: telefonu eline alan kişiyi durdurur, telefonun içindeki kayıtları şifrelemez (o iş yedek parolasınındır).
 * Saklanan: {tuz, it, ozet, kurtar, dk, bio}. PIN ve kurtarma kodu PBKDF2 özetidir; yanlış denemeler beklemeyle yavaşlar. */
(function (root) {
  'use strict';
  const KEY = 'stokshizu-kilit', DENE = 'stokshizu-kilit-deneme', doc = root.document, T = () => root.SSTelefon, SURE = [[0, 'Hemen'], [1, '1 dakika sonra'], [5, '5 dakika sonra'], [15, '15 dakika sonra']];
  let X = null, el = null, gitti = 0, yazi = '', mesgul = false;
  const oku = k => { try { return JSON.parse(root.localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const yaz = (k, v) => { try { if (v == null) root.localStorage.removeItem(k); else root.localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const acik = () => { const c = oku(KEY); return c && c.ozet && c.tuz ? c : null; };
  const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
  async function ozet(s, tuz, it) {
    const sub = root.crypto.subtle, k = await sub.importKey('raw', new TextEncoder().encode(s), 'PBKDF2', false, ['deriveBits']);
    return hex(await sub.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(tuz), iterations: it }, k, 256));
  }
  const olur = () => !!(root.crypto && root.crypto.subtle);
  /** 5 yanlıştan sonra 30 sn, sonra ikiye katlanır (en çok 15 dk). Sayfa yenilense de sürer. */
  const bekle = d => { const n = (d && d.n) || 0, s = n < 5 ? 0 : Math.min(900, 30 * Math.pow(2, n - 5)); return Math.max(0, Math.min(s, Math.ceil(((d && d.ts || 0) + s * 1000 - Date.now()) / 1000))); };
  async function dene(s) {
    const c = acik(); if (!c) return true; const d = oku(DENE); if (bekle(d)) return false;
    const h = await ozet(s, c.tuz, c.it), ok = h === c.ozet || h === c.kurtar;
    yaz(DENE, ok ? null : { n: ((d && d.n) || 0) + 1, ts: Date.now() }); return ok;
  }

  /* ---------- kilit ekranı ---------- */
  const tus = (k, l, ad) => '<button type="button" class="kl-t" data-kl="' + k + '"' + (ad ? ' aria-label="' + ad + '"' : '') + '>' + l + '</button>';
  function goster() {
    if (el || !acik()) return; yazi = '';
    const bio = acik().bio && T() && T().authState() !== 'yok';
    el = doc.createElement('div'); el.id = 'kilit'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Uygulama kilitli');
    el.innerHTML = '<div class="kl-k"><i class="shizu-ikon" aria-hidden="true"></i><h1>StokShizu kilitli</h1><p id="kl-m" role="status">PIN’inizi girin</p><div class="kl-n" id="kl-n" aria-hidden="true"></div><div class="kl-g">' +
      [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => tus(n, n)).join('') + (bio ? tus('bio', 'Parmak izi') : '<span></span>') + tus(0, 0) + tus('sil', 'Sil', 'Son rakamı sil') + '</div><button type="button" class="btn primary kl-a" data-kl="ac">Aç</button><button type="button" class="kl-u" data-kl="unut">PIN’imi unuttum</button></div>';
    el.addEventListener('click', e => { const b = e.target.closest('[data-kl]'); if (b) bas(b.dataset.kl); e.stopPropagation(); });
    doc.body.appendChild(el); doc.documentElement.classList.add('kilitli'); if (doc.activeElement) doc.activeElement.blur(); ciz(); if (bio) parmak();
  }
  function ac() { if (el) { el.remove(); el = null; } gitti = 0; yazi = ''; doc.documentElement.classList.remove('kilitli'); yaz(DENE, null); }
  const soyle = m => { const p = doc.querySelector('#kl-m'); if (p) p.textContent = m; };
  function ciz() { const n = doc.querySelector('#kl-n'); if (n) n.innerHTML = '<i class="on"></i>'.repeat(yazi.length) + '<i></i>'.repeat(Math.max(0, 4 - yazi.length)); }
  async function bas(k) {
    if (!el || mesgul) return;
    if (k === 'sil') { yazi = yazi.slice(0, -1); return ciz(); }
    if (k === 'bio') return parmak();
    if (k === 'unut') return soyle(T() && T().authState() !== 'yok' ? 'Parmak izi düğmesiyle ya da kilidi kurarken yazdığınız 8 haneli kurtarma koduyla açın.' : 'Kilidi kurarken yazdığınız 8 haneli kurtarma kodunu PIN yerine girin.');
    if (k !== 'ac') { if (yazi.length < 8) yazi += k; return ciz(); }
    const w = bekle(oku(DENE)); if (w) { yazi = ''; ciz(); return soyle('Çok fazla yanlış deneme. ' + w + ' saniye bekleyin.'); }
    if (yazi.length < 4) return soyle('PIN en az 4 hane.');
    mesgul = true; let ok = false; try { ok = await dene(yazi); } catch (e) { } mesgul = false; yazi = '';
    if (ok) ac(); else { ciz(); const b = bekle(oku(DENE)); soyle(b ? 'PIN yanlış. ' + b + ' saniye bekleyin.' : 'PIN yanlış, yeniden deneyin.'); }
  }
  async function parmak() { if (T() && await T().askAuth('StokShizu kilidini aç')) ac(); }

  /* ---------- ayarlar ---------- */
  const sw = (id, on, t, d) => '<label class="sx-sw"><span><b>' + t + '</b><small>' + d + '</small></span><span class="switch-wrap"><input type="checkbox" role="switch" id="' + id + '"' + (on ? ' checked' : '') + '><i></i></span></label>';
  function settings() {
    const c = acik(); if (!olur()) return '<div class="card form sx-card"><div class="hint">Bu adreste uygulama kilidi çalışmıyor. Telefondaki uygulamadan ya da https adresinden açın.</div></div>';
    if (!c) return '<div class="card form sx-card"><div class="hint">Telefonunuzu eline alan biri satışları, borçları ve kârı göremez. PIN bu cihaza özeldir.</div><button class="btn primary" data-a="klset">PIN belirle</button></div>';
    const a = T() ? T().authState() : 'yok';
    return '<div class="card form sx-card"><label>Kilitlensin<select id="kl-dk">' + SURE.map(s => '<option value="' + s[0] + '"' + (c.dk === s[0] ? ' selected' : '') + '>' + s[1] + '</option>').join('') + '</select></label><div class="hint">Uygulamadan çıkınca bu süre sonunda PIN sorulur. Uygulama yeniden açılınca her zaman sorulur.</div>' +
      (a !== 'yok' ? '<div class="sx-sws">' + sw('kl-bio', c.bio, a === 'bio' ? 'Parmak iziyle aç' : 'Telefonun ekran kilidiyle aç', 'PIN yine çalışır.') + '</div>' : '') +
      '<div class="btn-row"><button class="btn" data-a="kllock">Şimdi kilitle</button><button class="btn" data-a="klset">PIN’i değiştir</button><button class="btn danger" data-a="kloff">Kilidi kaldır</button></div></div>';
  }
  const inp = (id, l) => '<label>' + l + '<input type="password" inputmode="numeric" maxlength="8" id="' + id + '" autocomplete="off"></label>', v = id => (doc.querySelector('#' + id) || {}).value || '';
  const hata = m => { const e = doc.querySelector('#kl-err'); if (e) { e.textContent = m; e.hidden = false; } };
  function form(kip) {
    const c = acik();
    X.openSheet('<h3>' + (kip === 'off' ? 'Kilidi kaldır' : c ? 'PIN’i değiştir' : 'PIN belirle') + '</h3><div class="form" style="padding:14px 0 0">' + (c ? inp('kl-0', 'Şimdiki PIN') : '') + (kip === 'off' ? '' : inp('kl-1', 'Yeni PIN (4–8 rakam)') + inp('kl-2', 'Yeni PIN (yeniden)')) +
      '<div class="err" id="kl-err" role="alert" hidden></div><button class="btn ' + (kip === 'off' ? 'danger' : 'primary') + ' block" data-a="' + (kip === 'off' ? 'kloffgo' : 'klsave') + '">' + (kip === 'off' ? 'Kaldır' : 'Kaydet') + '</button></div><div class="btn-row"><button class="btn" data-a="close">Vazgeç</button></div>');
  }
  async function eskiMi() { const w = bekle(oku(DENE)); if (w) { hata('Çok fazla yanlış deneme. ' + w + ' saniye bekleyin.'); return false; } if (!acik() || await dene(v('kl-0'))) return true; hata('Şimdiki PIN yanlış.'); return false; }
  async function kaydet() {
    const p = v('kl-1'); if (!/^\d{4,8}$/.test(p)) return hata('PIN 4 ile 8 rakam arasında olmalı.');
    if (/^(\d)\1+$/.test(p) || '0123456789'.includes(p) || '9876543210'.includes(p)) return hata('Bu PIN çok kolay; başka bir PIN yazın.');
    if (p !== v('kl-2')) return hata('İki PIN aynı değil.'); if (!await eskiMi()) return;
    const c = acik() || {}, tuz = X.uid() + X.uid(), it = 300000, r = root.crypto.getRandomValues(new Uint32Array(1))[0], kod = String(r % 1e8).padStart(8, '0');
    const n = { tuz, it, ozet: await ozet(p, tuz, it), kurtar: await ozet(kod, tuz, it), dk: c.dk == null ? 1 : c.dk, bio: c.bio === undefined ? !!(T() && T().authState() !== 'yok') : c.bio };
    if (!yaz(KEY, n)) return hata('Bu tarayıcı ayarı saklamıyor; kilit kurulamadı.');
    if (T()) T().setSecure(true); X.audit('Uygulama kilidi kuruldu', '', ''); X.persist(); X.render();
    X.openSheet('<h3>Kurtarma kodunuz</h3><div class="card note"><b class="kl-kod">' + kod.slice(0, 4) + ' ' + kod.slice(4) + '</b><div class="row-s">Bu kodu kâğıda yazın. PIN’i unutursanız uygulamayı yalnız bu kod' + (n.bio ? ' ya da telefonun parmak izi/ekran kilidi' : '') + ' açar. Kod bir daha gösterilmez.</div></div><button class="btn primary block" style="margin-top:12px" data-a="close">Yazdım</button>');
  }
  function act(a) {
    if (a === 'klset') form(); else if (a === 'kloff') form('off'); else if (a === 'klsave') kaydet().catch(e => hata(String(e.message || e))); else if (a === 'kllock') goster();
    else if (a === 'kloffgo') eskiMi().then(ok => { if (!ok) return; yaz(KEY, null); if (T()) T().setSecure(false); X.audit('Uygulama kilidi kaldırıldı', '', ''); X.persist(); X.closeSheet(); X.render(); X.toast('Kilit kaldırıldı'); });
    else return false; return true;
  }
  function init(ctx) {
    X = ctx;
    doc.addEventListener('change', e => { const c = acik(); if (!c) return; if (e.target.id === 'kl-dk') c.dk = +e.target.value; else if (e.target.id === 'kl-bio') c.bio = e.target.checked; else return; yaz(KEY, c); X.toast('Kaydedildi'); });
  }
  if (doc) {
    const gorun = () => { const c = acik(); if (!c) return; if (doc.hidden) { gitti = gitti || Date.now(); if (!c.dk) goster(); } else if (gitti) { if (Date.now() - gitti >= c.dk * 60000) goster(); gitti = 0; } };
    doc.addEventListener('visibilitychange', gorun);
    // Klavye: PIN yazılır; kilitliyken uygulamanın kısayolları çalışmaz.
    root.addEventListener('keydown', e => { if (!el) return; e.stopImmediatePropagation(); if (/^\d$/.test(e.key)) bas(e.key); else if (e.key === 'Backspace') bas('sil'); else if (e.key === 'Enter' && !(e.target.closest && e.target.closest('[data-kl]'))) bas('ac'); else if (e.key === 'Tab') { const l = [...el.querySelectorAll('button')], i = l.indexOf(doc.activeElement); e.preventDefault(); l[(i + (e.shiftKey ? -1 : 1) + l.length) % l.length].focus(); } }, true);
    if (acik()) { if (doc.body) goster(); else doc.addEventListener('DOMContentLoaded', goster); }
  }
  root.SSKilit = { init, settings, act, isOpen: () => !!el, bekle };
})(typeof window !== 'undefined' ? window : globalThis);
