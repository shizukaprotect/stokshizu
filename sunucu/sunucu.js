#!/usr/bin/env node
/* StokShizu sunucusu — Node 22, paket gerektirmez. Kurulum: docs/sunucu.md
 * İstemcinin (www/js/storage.js, photo.js, app.js) kullandığı /api uçlarını karşılar ve dist/index.html'i sunar. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), net = require('net'), http = require('http'), https = require('https'), zlib = require('zlib'), crypto = require('crypto');
const { Depo } = require('./depo.js'), { Hesap, Hata, sha } = require('./hesap.js'), Y = require('./yetki.js'), C = require('../www/js/core.js');
const KOK = path.join(__dirname, '..');
/** Kendi Android uygulamamızın sayfa kökeni: başka adresten gelmesine izin verilen TEK köken. Köken kimlik sayılmaz
 * (aynı kökeni başka Android uygulaması da kullanabilir); eşleştirme anahtarı ve oturum yine aranır. */
const UYGULAMA = 'https://appassets.androidplatform.net';
const MB = 1048576, SINIR = { json: 64 * 1024, durum: 48 * MB, foto: 6 * MB };
const CSP = "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' blob:; " +
  "connect-src 'self' https://cdn.jsdelivr.net https://latest.currency-api.pages.dev https://api.frankfurter.dev; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
/** Sayfadaki betiklerin özetleri: yalnız bunlar çalışır, araya sonradan giren betik çalışmaz. */
const betikOzet = h => [...new Set([...h.replace(/\r\n?/g, '\n').matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m => "'sha256-" + crypto.createHash('sha256').update(m[1], 'utf8').digest('base64') + "'"))].join(' ') || "'none'";

function baslat(opt) {
  const depo = new Depo(opt.veri, opt.yedek).yukle(); depo.copTemizle();
  const hesap = new Hesap(path.join(opt.veri, 'kullanicilar.json')), ready = hesap.yaz();
  const html = opt.html || path.join(KOK, 'dist', 'index.html');
  const bekleyen = new Set(), kodlar = [], kodBekleyen = new Set(), sonFis = new Map();
  const izi = opt.cert ? new crypto.X509Certificate(fs.readFileSync(opt.cert)).fingerprint256 : '';
  let kodNo = 0, sira = Promise.resolve(), son = null, kapali = false, sayfa = null;   // son: son kaydın sahibi ve kayıt kimlikleri

  /* ---- Olay günlüğü (kim, ne zaman, ne) ---- */
  const gunlukF = path.join(opt.veri, 'olaylar.log');
  const olay = (ne, ek) => { try { if (fs.existsSync(gunlukF) && fs.statSync(gunlukF).size > 5 * MB) fs.renameSync(gunlukF, gunlukF + '.1'); fs.appendFileSync(gunlukF, JSON.stringify(Object.assign({ t: new Date().toISOString(), ne }, ek)) + '\n'); } catch (e) { console.error('Olay günlüğü yazılamadı: ' + e.message); } };
  if (depo.uyari) { console.error('UYARI: ' + depo.uyari); olay('kurtarma', { uyari: depo.uyari }); }

  /* ---- Yardımcılar ---- */
  const ipOf = req => String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  // Bu bilgisayar: yalnızca gerçek yerel bağlantı. Araya ters vekil konursa (x-forwarded-for) yerel sayılmaz.
  const yerel = req => (ipOf(req) === '::1' || /^127\./.test(ipOf(req))) && !req.headers['x-forwarded-for'] && !req.headers.forwarded && req.headers.origin !== UYGULAMA;   // telefon öykünücüsü de buradan bağlanır; uygulama yine anahtar ister
  const adlar = new Set(['localhost', os.hostname().toLowerCase(), os.hostname().toLowerCase() + '.local'].concat(opt.adlar || []));
  /** Yalnızca IP ya da bilinen adla gelinebilir: başka bir site kendi alan adını bu bilgisayara yönlendiremez. */
  const hostOk = h => { const m = /^(\[[0-9a-f:.]+\]|[^:/\s]+)(:\d+)?$/i.exec(h || ''); if (!m) return false; const a = m[1].replace(/^\[|\]$/g, '').toLowerCase(); return net.isIP(a) > 0 || adlar.has(a); };
  const kokenOk = req => {
    if (req.headers.origin === UYGULAMA) return true;
    const sfs = req.headers['sec-fetch-site']; if (sfs && sfs !== 'same-origin' && sfs !== 'none') return false;
    const o = req.headers.origin; return !o || o.toLowerCase() === (req.socket.encrypted ? 'https://' : 'http://') + String(req.headers.host).toLowerCase();
  };
  function yolla(req, res, kod, j) {
    if (res.headersSent || res.destroyed) return;
    let b = Buffer.from(JSON.stringify(j)); const h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Accept-Encoding, Origin' };
    const bitir = () => { h['Content-Length'] = b.length; if (!req.complete) h.Connection = 'close'; res.writeHead(kod, h); res.end(b); };
    if (b.length > 2048 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) zlib.gzip(b, { level: 4 }, (e, z) => { if (!e) { b = z; h['Content-Encoding'] = 'gzip'; } if (!res.destroyed) bitir(); }); else bitir();
  }
  function govde(req, sinir) {
    return new Promise((ok, no) => {
      const buyuk = () => no(new Hata(413, 'Gönderilen veri çok büyük.')), l = []; let n = 0;
      if (+req.headers['content-length'] > sinir) return buyuk();
      req.on('data', c => { n += c.length; if (n > sinir) { l.length = 0; req.pause(); buyuk(); } else l.push(c); });
      req.on('end', () => ok(Buffer.concat(l))); req.on('error', no); req.on('aborted', () => no(new Hata(400, 'Bağlantı kesildi.')));
    });
  }
  async function json(req, sinir) {
    if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) throw new Hata(415, 'İçerik türü application/json olmalı.');
    let o; const b = await govde(req, sinir || SINIR.json);
    try { o = JSON.parse(b.toString('utf8')); } catch (e) { throw new Hata(400, 'Gönderilen veri okunamadı.'); }
    if (!o || typeof o !== 'object' || Array.isArray(o) || Y.zararli(o)) throw new Hata(400, 'Gönderilen veri geçersiz.');
    return o;
  }
  const eslesti = (req, url) => yerel(req) || hesap.tokenUyar(req.headers['x-hm-token'] || url.searchParams.get('t'));
  /** İsteği yapan. role null: kullanıcı girişi kapalı (herkes tam yetkili). */
  function kim(req, url) {
    if (!eslesti(req, url)) throw new Hata(401, 'Bu cihaz eşleştirilmemiş. Sunucunun verdiği bağlantıyı ya da QR kodu açın.');
    if (!hesap.varMi) { if (!yerel(req)) throw new Hata(403, 'Önce sunucu bilgisayarında yönetici hesabı oluşturun (Ayarlar → Kullanıcılar ve giriş).'); return { role: null, names: [], id: 'yerel', ad: '' }; }
    if (!hesap.acik) return { role: null, names: [], id: 'acik:' + ipOf(req), ad: '' };
    const o = hesap.oturum(req.headers['x-hm-session']);
    if (!o) { const e = new Hata(401, 'Oturum kapalı. Yeniden giriş yapın.'); e.login = true; throw e; }
    return { role: o.user.role, names: o.s.names, id: o.key, ad: o.user.username, o };
  }
  const gerek = (k, p) => { if (!Y.can(k.role, p)) throw new Hata(403, 'Bu işlem için yetkiniz yok.'); };
  const yonetici = k => { if (!k.o || k.role !== 'yonetici') throw new Hata(403, 'Bunu yalnızca giriş yapmış yönetici yapabilir.'); };

  /* ---- Durum kaydı: istekler sıraya girer, sürüm no sıranın içinde denetlenir ---- */
  function kaydet(k, base, ham) {
    const run = async () => {
      if (kapali) throw new Hata(503, 'Sunucu kapanıyor.');
      if (!ham.D || typeof ham.D !== 'object' || !ham.D.items || !Array.isArray(ham.D.moves)) throw new Hata(400, 'Gönderilen veri bir StokShizu kaydı değil.');
      const old = depo.D || Y.duzelt({}), now = Date.now();
      if (old.cfg.sube && (+ham.D.ver || 0) < old.ver) throw new Hata(400, 'Bu cihazdaki uygulama eski; şubeleri bilmiyor. Uygulamayı güncelleyin.');
      if ((+ham.D.ver || 0) > C.MAX_VER) throw new Hata(400, 'Sunucu sürümü eski. Sunucuyu güncelleyin.');
      if (base !== depo.rev) {
        // Önceki kaydın yanıtı cihaza ulaşmamış olabilir: gelen veri o kaydı içeriyorsa çakışma değildir.
        const ids = new Set((Array.isArray(ham.D.audit) ? ham.D.audit : []).map(a => a && a.id));
        if (!(son && son.id === k.id && base === son.base && depo.rev === son.rev && son.audit.length && son.audit.every(x => ids.has(x)))) return { kod: 409, j: { error: 'Veri başka bir cihazda değişti.', rev: depo.rev } };
      }
      const gelen = Y.duzelt(ham);
      const r = Y.uygula(old, gelen, { role: k.role, names: k.names, now, kendiFisi: id => { const f = sonFis.get(id); return !!f && f.id === k.id && now - f.t < Y.FIS_GERI_AL; } });
      if (r.err) { olay('ret', { kim: k.ad, rol: k.role, neden: r.err }); return { kod: 403, j: { error: r.err } }; }
      if (depo.D && Y.esit(old, r.D)) return { kod: 200, j: { rev: depo.rev } };
      const kalan = new Set(r.D.audit.map(a => a.id)), dusen = old.audit.filter(a => !kalan.has(a.id));   // listeden düşen denetim satırları ayrı dosyada kalır
      if (dusen.length) fs.appendFileSync(path.join(opt.veri, 'denetim-arsiv.log'), dusen.map(a => JSON.stringify(a) + '\n').join(''), { mode: 0o600 });
      const eski = depo.rev; await depo.kaydet(r.D, r.toplu);
      son = { id: k.id, base: eski, rev: depo.rev, audit: r.yeni.audit };
      for (const [id, f] of sonFis) if (now - f.t > Y.FIS_GERI_AL) sonFis.delete(id);
      for (const id of r.yeni.cari) sonFis.set(id, { id: k.id, t: now });
      if (r.toplu) olay('toplu-degisiklik', { kim: k.ad, rev: depo.rev });
      for (const f of [...bekleyen]) f();
      return { kod: 200, j: { rev: depo.rev } };
    };
    const p = sira.then(run, run); sira = p.catch(() => { }); return p;
  }
  /** Uzun yoklama: koşul oluşunca ya da süre dolunca yanıt verir. */
  function yokla(req, res, kume, hazir, cevap) {
    if (hazir() || kapali || kume.size > 300) return cevap();
    let t; const bit = () => { clearTimeout(t); kume.delete(f); }, f = () => { if (hazir()) { bit(); cevap(); } };
    f.bitir = () => { bit(); cevap(); }; t = setTimeout(f.bitir, opt.yoklama || 25000); kume.add(f); res.on('close', bit);
  }

  async function api(req, res, url) {
    const yol = url.pathname.slice(5), M = req.method, ok = (j, kod) => yolla(req, res, kod || 200, j);
    if (!kokenOk(req)) throw new Hata(403, 'İstek başka bir siteden geldi.');
    if (yol === 'info' && M === 'GET') {
      const j = { app: 'hmstock', remote: true, server: true, paired: eslesti(req, url) && (hesap.varMi || yerel(req)), accounts: false, ai: false, devices: [] };
      if (!j.paired) return ok(j);
      j.accounts = hesap.acik; if (yerel(req)) { j.local = true; j.setup = !hesap.varMi; }
      const o = hesap.acik && hesap.oturum(req.headers['x-hm-session']); if (o) j.user = hesap.gorunum(o.user);
      return ok(j);
    }
    if (yol === 'login' && M === 'POST') {
      if (!eslesti(req, url)) kim(req, url);
      if (!hesap.acik) throw new Hata(403, 'Kullanıcı girişi açık değil.');
      const b = await json(req);
      try { const r = await hesap.giris(ipOf(req), b.username, b.password, !!b.remember); olay('giris', { kim: r.user.username, ip: ipOf(req) }); return ok(r); }
      catch (e) { olay('giris-hata', { ad: String(b.username || '').slice(0, 64), ip: ipOf(req), kod: e.kod }); throw e; }
    }
    if (yol === 'setup' && M === 'POST') {
      if (!yerel(req)) throw new Hata(403, 'İlk yönetici hesabı yalnızca sunucu bilgisayarında oluşturulur.');
      const r = await hesap.kur(await json(req)); olay('kurulum', { kim: r.user.username }); return ok(r);
    }
    if (yol === 'accounts' && M === 'POST') {
      const b = await json(req);
      if (b.enabled === true) { if (!yerel(req)) yonetici(kim(req, url)); if (!hesap.varMi) throw new Hata(400, 'Önce yönetici hesabı oluşturun.'); hesap.d.enabled = true; }
      else if (b.enabled === false) { yonetici(kim(req, url)); if (!yerel(req)) throw new Hata(403, 'Kullanıcı girişi yalnızca sunucu bilgisayarında kapatılabilir.'); hesap.d.enabled = false; hesap.sessions.clear(); }
      else throw new Hata(400, 'Geçersiz istek.');
      await hesap.yaz(); olay('kullanici-girisi', { acik: hesap.d.enabled }); return ok({ enabled: hesap.d.enabled });
    }
    const k = kim(req, url);
    if (yol === 'state' && M === 'GET') return ok({ rev: depo.rev, data: depo.D ? { app: 'hmstock', ver: depo.D.ver, savedAt: depo.savedAt, D: Y.gor(depo.D, k.role) } : null });
    if (yol === 'state' && M === 'POST') {
      const base = url.searchParams.get('base'); if (!/^\d{1,15}$/.test(base || '')) throw new Hata(400, 'Sürüm numarası eksik.');
      const b = await json(req, SINIR.durum), k2 = kim(req, url), r = await kaydet(k2, +base, b); return ok(r.j, r.kod);
    }
    if (yol === 'rev' && M === 'GET') { const s = +url.searchParams.get('since'); return yokla(req, res, bekleyen, () => depo.rev !== s, () => ok({ rev: depo.rev })); }
    if (yol === 'logout' && M === 'POST') { await json(req); if (k.o) { hesap.sessions.delete(k.id); await hesap.yaz(); } return ok({}); }
    if (yol === 'password' && M === 'POST') { if (!k.o) throw new Hata(403, 'Kullanıcı girişi kapalı.'); await hesap.parolaDegistir(ipOf(req), k.o, await json(req)); olay('parola', { kim: k.ad }); return ok({}); }
    if (yol === 'users') {
      yonetici(k);
      if (M === 'GET') return ok([...hesap.users.values()].map(u => hesap.gorunum(u)));
      if (M === 'POST') { const u = await hesap.ekle(await json(req)); await hesap.yaz(); olay('kullanici-ekle', { kim: k.ad, yeni: u.username, rol: u.role }); return ok(hesap.gorunum(u), 201); }
    }
    if (yol.startsWith('users/') && M === 'PATCH') {
      yonetici(k); let ad; try { ad = decodeURIComponent(yol.slice(6)); } catch (e) { throw new Hata(400, 'Kullanıcı adı geçersiz.'); }
      const u = await hesap.guncelle(ad, await json(req), k.o); olay('kullanici-degis', { kim: k.ad, hedef: ad, rol: u.role, etkin: u.active }); return ok(u);
    }
    if (yol === 'scan' && M === 'POST') {
      const b = await json(req), code = String(b.code || '').trim(); if (!code || code.length > 200) throw new Hata(400, 'Barkod geçersiz.');
      kodlar.push({ id: ++kodNo, code, from: String(b.from || '').slice(0, 40), kim: k.ad }); if (kodlar.length > 200) kodlar.shift();
      for (const f of [...kodBekleyen]) f(); return ok({ id: kodNo });
    }
    if (yol === 'scan' && M === 'GET') {   // barkod, okutan kullanıcının diğer cihazına gider
      const after = +url.searchParams.get('after') || 0, l = () => after > kodNo ? [] : kodlar.filter(x => x.id > after && x.kim === k.ad);
      return yokla(req, res, kodBekleyen, () => url.searchParams.get('wait') === '0' || l().length > 0 || after > kodNo, () => ok({ last: kodNo, items: l().map(x => ({ id: x.id, code: x.code, from: x.from })) }));
    }
    if (yol === 'ai' && M === 'POST') return ok({ error: 'Asistan bu sunucuda ayarlı değil.' }, 501);
    if (yol.startsWith('foto/')) {
      const id = yol.slice(5); if (!depo.fotoYol(id)) throw new Hata(400, 'Fotoğraf kimliği geçersiz.');
      if (M === 'GET') { const b = await depo.fotoOku(id); if (!b) throw new Hata(404, 'Fotoğraf yok.'); res.writeHead(200, { 'Content-Type': Depo.tur(b) || 'application/octet-stream', 'Content-Length': b.length, 'Cache-Control': 'private, max-age=86400' }); return res.end(b); }
      // Servis kaydı açan da fotoğraf ekler; ürün fotoğrafına ancak ürün yetkisi olan dokunur.
      if (!Y.can(k.role, 'urun')) { gerek(k, 'islem.satis'); const D = depo.D, u = D && Object.values(D.items).some(i => (i.photos || []).includes(id)), sv = D && D.servis.some(r => !!r.dlv && r.photos.includes(id)); if (u || sv || (M === 'PUT' && await depo.fotoOku(id))) throw new Hata(403, 'Bu fotoğrafı değiştirme yetkiniz yok.'); }
      if (M === 'PUT') { const b = await govde(req, SINIR.foto); if (!Depo.tur(b)) throw new Hata(415, 'Yalnızca JPEG, PNG ya da WebP fotoğraf yüklenebilir.'); await depo.fotoYaz(id, b); return ok({}); }
      if (M === 'DELETE') { if (!await depo.fotoSil(id)) throw new Hata(404, 'Fotoğraf yok.'); olay('foto-sil', { kim: k.ad, id }); return ok({}); }
    }
    throw new Hata(404, 'Böyle bir adres yok.');
  }

  /* ---- Sayfalar ---- */
  function anaSayfa(req, res) {
    let st; try { st = fs.statSync(html); } catch (e) { res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('dist/index.html bulunamadı. Önce "node tools/tek-dosya.js" çalıştırın.'); }
    if (!sayfa || sayfa.t !== st.mtimeMs) { const b = fs.readFileSync(html); sayfa = { t: st.mtimeMs, b, z: zlib.gzipSync(b), e: '"' + sha(b).slice(0, 32) + '"', csp: CSP.replace("script-src 'self' 'unsafe-inline'", 'script-src ' + betikOzet(b.toString('utf8'))) }; }
    res.setHeader('Content-Security-Policy', sayfa.csp);
    const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || ''), h = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ETag: sayfa.e, Vary: 'Accept-Encoding' };
    if (req.headers['if-none-match'] === sayfa.e) { res.writeHead(304, h); return res.end(); }
    const b = gz ? sayfa.z : sayfa.b; if (gz) h['Content-Encoding'] = 'gzip'; h['Content-Length'] = b.length; res.writeHead(200, h); res.end(req.method === 'HEAD' ? undefined : b);
  }
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  /** Telefon bağlama sayfası: yalnızca bu bilgisayarda açılır, eşleştirme anahtarını içerir. */
  function bagla(req, res) {
    if (!yerel(req)) throw new Hata(403, 'Bu sayfa yalnızca sunucu bilgisayarında açılır.');
    const l = adresler(); let govdeH = '<p>Yerel ağ kapalı ya da ağ adresi bulunamadı. Şu an yalnızca bu bilgisayardan bağlanılabilir.</p>';
    if (!hesap.varMi) govdeH = '<p>Önce <a href="/">programı açın</a> ve <b>Ayarlar → Kullanıcılar ve giriş</b> bölümünde yönetici hesabınızı oluşturun. Sonra bu sayfayı yenileyin.</p>';
    else if (l.length) {
      const q = require('../www/vendor/qrcode.js');
      govdeH = '<ol><li>Telefon bu bilgisayarla aynı Wi-Fi ağında olsun.</li><li>Kamerayla QR kodu okutun.</li><li>Tarayıcı sertifika uyarısı gösterirse “Gelişmiş → Devam et” deyin.</li></ol>' + l.map(a => { const u = a + '/?t=' + hesap.d.token, x = q(0, 'M'); x.addData(u); x.make(); return '<div class="qr">' + x.createSvgTag({ cellSize: 5, margin: 3, scalable: true }) + '</div><p>' + esc(a) + '</p><details><summary>Bağlantıyı göster</summary><code>' + esc(u) + '</code></details>'; }).join('') + (izi ? '<h2>Sertifika parmak izi</h2><p>Telefondaki uygulama bunu sorarsa karşılaştırın; aynı değilse onaylamayın.</p><code>' + izi + '</code>' : '') + '<p>Bu kod dükkânınızın anahtarıdır; ekran görüntüsünü paylaşmayın.</p>';
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end('<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Telefon bağla</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:560px;margin:32px auto;padding:0 16px;color:#1c1c28;background:#f4f3fa}.qr{width:260px;background:#fff;padding:8px;border-radius:12px}.qr svg{width:100%;height:auto;display:block}code{word-break:break-all}</style><h1>Telefon ya da ikinci bilgisayar bağla</h1>' + govdeH + '</html>');
  }
  /** vitrin.mp4 veri klasöründeyse bütün cihazlarda oynar. */
  function vitrin(req, res) {
    const f = path.join(opt.veri, 'vitrin.mp4'); if (!fs.existsSync(f)) throw new Hata(404, 'Vitrin videosu yok.');
    const n = fs.statSync(f).size, m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || ''), a = m ? +m[1] : 0, z = m && m[2] ? Math.min(+m[2], n - 1) : n - 1;
    if (a > z) { res.writeHead(416, { 'Content-Range': 'bytes */' + n }); return res.end(); }
    res.writeHead(m ? 206 : 200, Object.assign({ 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': z - a + 1 }, m ? { 'Content-Range': 'bytes ' + a + '-' + z + '/' + n } : {}));
    if (req.method === 'HEAD') return res.end(); const s = fs.createReadStream(f, { start: a, end: z }); s.on('error', () => res.destroy()); res.on('close', () => s.destroy()); s.pipe(res);
  }
  async function istek(req, res) {
    const H = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Resource-Policy': 'same-origin', 'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=()', 'Content-Security-Policy': CSP };
    for (const k in H) res.setHeader(k, H[k]);
    try {
      if (!hostOk(req.headers.host)) throw new Hata(421, 'Bu adla bağlanılamaz. IP adresini kullanın.');
      const url = new URL(req.url, 'http://x');
      if (url.pathname.startsWith('/api/')) {
        res.setHeader('Vary', 'Origin');
        if (req.headers.origin === UYGULAMA) {
          res.setHeader('Access-Control-Allow-Origin', UYGULAMA);
          if (req.method === 'OPTIONS') {
            const h = { 'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE', 'Access-Control-Allow-Headers': 'Content-Type, X-HM-Token, X-HM-Session', 'Access-Control-Max-Age': '600' };
            if (req.headers['access-control-request-private-network'] === 'true') h['Access-Control-Allow-Private-Network'] = 'true';
            res.writeHead(204, h); return res.end();
          }
        }
        return await api(req, res, url);
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new Hata(405, 'Yöntem desteklenmiyor.');
      if (url.pathname === '/' || url.pathname === '/index.html') return anaSayfa(req, res);
      if (url.pathname === '/bagla') return bagla(req, res);
      if (url.pathname === '/vitrin/video') return vitrin(req, res);
      throw new Hata(404, 'Böyle bir sayfa yok.');
    } catch (e) {
      if (!(e instanceof Hata)) { console.error(new Date().toISOString(), e); olay('hata', { m: e.message }); e = new Hata(e.code === 'ERR_INVALID_URL' ? 400 : 500, e.code === 'ENOSPC' ? 'Sunucu diski dolu; kayıt yapılamadı.' : 'Sunucuda hata oluştu; kayıt yapılmadı.'); }
      yolla(req, res, e.kod, e.login ? { error: e.message, login: true } : { error: e.message });
    }
  }

  /* ---- Dinleme ---- */
  const sunucular = [], adresL = [];
  const adresler = () => adresL.slice();
  const ipler = () => Object.values(os.networkInterfaces()).flat().filter(a => a.family === 'IPv4' && !a.internal && !/^169\.254\./.test(a.address)).map(a => a.address);
  const dinle = (s, port, host) => new Promise((ok, no) => { s.headersTimeout = 15000; s.requestTimeout = 120000; s.maxConnections = 500; s.once('error', no); s.listen(port, host, () => { sunucular.push(s); ok(s.address().port); }); });
  async function ac() {
    await ready; const r = {};
    if (opt.cert) {
      r.https = await dinle(https.createServer({ cert: fs.readFileSync(opt.cert), key: fs.readFileSync(opt.key), minVersion: 'TLSv1.2' }, istek), opt.port == null ? 8443 : opt.port, opt.host || '0.0.0.0');
      for (const i of opt.host && opt.host !== '0.0.0.0' ? [opt.host] : ipler()) adresL.push('https://' + i + ':' + r.https);
    }
    const ag = opt.httpLan && !opt.cert;
    r.http = await dinle(http.createServer(istek), opt.httpPort == null ? 8480 : opt.httpPort, ag ? '0.0.0.0' : '127.0.0.1');
    if (ag) for (const i of ipler()) adresL.push('http://' + i + ':' + r.http);
    return r;
  }
  async function kapat() { kapali = true; for (const k of [bekleyen, kodBekleyen]) for (const f of [...k]) f.bitir(); await sira; await hesap.sira; await Promise.all(sunucular.map(s => new Promise(r => { s.close(r); s.closeIdleConnections(); setTimeout(() => s.closeAllConnections(), 500).unref(); }))); }
  return { ac, kapat, adresler, depo, hesap };
}

function secenekler(a) {
  const o = { veri: path.join(KOK, 'sunucu-veri') };
  const V = { '--veri': 'veri', '--sertifika': 'cert', '--anahtar': 'key', '--port': 'port', '--http-port': 'httpPort', '--ad': 'adlar', '--yedek-yukle': 'yukle' };
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '--http-yerel-ag') o.httpLan = true; else if (a[i] === '--eslesme-yenile') o.yenile = true;
    else if (V[a[i]] && a[i + 1]) { const k = V[a[i]], v = a[++i]; o[k] = k === 'adlar' ? v.toLowerCase().split(',') : /ort$/.test(k) ? +v : path.resolve(v); }
    else throw new Error('Bilinmeyen seçenek: ' + a[i] + '\nSeçenekler: --veri KLASÖR  --sertifika DOSYA --anahtar DOSYA  --port 8443  --http-port 8480  --ad ALAN.ADI  --http-yerel-ag  --eslesme-yenile  --yedek-yukle DOSYA');
  }
  if (!o.cert !== !o.key) throw new Error('--sertifika ve --anahtar birlikte verilmeli.');
  return o;
}
/** Telefondan alınan yedeği (fotoğraflı ya da fotoğrafsız) sunucuya aktarır; önceki veri yedeklenir. Dönen: özet. */
async function yedekYukle(depo, dosya) {
  const o = JSON.parse(fs.readFileSync(dosya, 'utf8')), d = o && o.D ? o.D : o, C = require('../www/js/core.js');
  if (!d || (o.app && o.app !== 'hmstock') || !d.items || typeof d.items !== 'object' || !Array.isArray(d.moves) || Y.zararli(o)) throw new Error('Bu dosya bir StokShizu yedeği değil.');
  if (Math.max(+o.ver || 0, +d.ver || 0) > C.MAX_VER) throw new Error('Bu yedek daha yeni bir sürümden. Önce sunucuyu güncelleyin.');
  let foto = 0;
  for (const id in o.photos || {}) { const m = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(o.photos[id]), b = m && Buffer.from(m[1], 'base64'); if (b && depo.fotoYol(id) && Depo.tur(b)) { await depo.fotoYaz(id, b); foto++; } }
  const D = Y.duzelt(o); D.audit.unshift({ id: C.uid(), ts: Date.now(), act: 'Yedekten geri yüklendi', sku: '', det: path.basename(dosya), by: 'Sunucu' });
  await depo.kaydet(D, true); return Object.keys(D.items).length + ' ürün, ' + D.moves.length + ' hareket, ' + foto + ' fotoğraf';
}
async function ana() {
  const o = secenekler(process.argv.slice(2));
  fs.mkdirSync(o.veri, { recursive: true });
  // Aynı klasörü iki sunucu birden kullanmasın.
  const kilit = path.join(o.veri, 'calisiyor.pid');
  if (fs.existsSync(kilit)) { const p = +fs.readFileSync(kilit, 'utf8'); let canli = false; try { if (p && p !== process.pid) { process.kill(p, 0); canli = true; } } catch (e) { canli = e.code === 'EPERM'; } if (canli) throw new Error('Sunucu bu klasörle zaten çalışıyor (işlem ' + p + '). Çalışmıyorsa şu dosyayı silin: ' + kilit); }
  fs.writeFileSync(kilit, String(process.pid)); process.on('exit', () => { try { fs.rmSync(kilit, { force: true }); } catch (e) { } });
  if (o.yukle) { console.log('Yedek aktarıldı: ' + await yedekYukle(new Depo(o.veri).yukle(), o.yukle) + '. Şimdi sunucuyu başlatın.'); return; }
  const s = baslat(o);
  if (o.yenile) { s.hesap.d.token = crypto.randomBytes(24).toString('base64url'); s.hesap.sessions.clear(); await s.hesap.yaz(); console.log('Eşleştirme anahtarı yenilendi; bütün cihazlar yeniden bağlanmalı.'); }
  const r = await s.ac(), y = 'http://localhost:' + r.http;
  console.log('\nStokShizu sunucusu çalışıyor. Bu pencereyi kapatmayın.\n\n  Bu bilgisayarda : ' + y + '\n  Telefon bağla   : ' + y + '/bagla\n  Yerel ağ        : ' + (s.adresler().join(', ') || 'kapalı (sertifika yok)') + '\n  Veri klasörü    : ' + o.veri + '\n');
  if (o.httpLan && !o.cert) console.log('!!! UYARI: Yerel ağ ŞİFRESİZ (http) açıldı.\n!!! Aynı Wi-Fi ağındaki biri parolaları, satışları ve müşteri bilgilerini okuyabilir.\n!!! Telefonda kamera ile barkod okuma da çalışmaz. Sertifika kullanın: docs/sunucu.md\n');
  let bitti = false; const dur = async () => { if (bitti) return; bitti = true; console.log('Kapatılıyor…'); await s.kapat(); process.exit(0); };
  for (const x of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(x, dur);
}
module.exports = { baslat, secenekler, yedekYukle };
if (require.main === module) ana().catch(e => { console.error('\nSunucu açılamadı: ' + (e.code === 'EADDRINUSE' ? 'Bağlantı noktası kullanımda (' + e.port + '). Sunucu zaten açık olabilir; değilse --port / --http-port ile başka numara verin.' : e.message)); process.exit(1); });
