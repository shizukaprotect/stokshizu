/* StokShizu sunucusu — rol denetimi (saf fonksiyonlar, ağ ve disk yok).
 * İstemci her kayıtta bütün veriyi gönderir. Burada sunucudaki son veri ile gelen veri karşılaştırılır:
 *   - rolün yapamayacağı bir fark varsa kaydın tamamı reddedilir,
 *   - izin verilen farklar SUNUCUDAKİ verinin üstüne işlenir. Böylece istemciye gösterilmeyen alanlar
 *     (kasiyerde maliyetler) gelen veride olmasa da kaybolmaz.
 * ROLE_PERMS, www/js/app.js içindekiyle aynı olmalıdır; test/sunucu.test.js bunu denetler. */
'use strict';
const C = require('../www/js/core.js'), K = require('../www/js/cari.js'), S = require('../www/js/servis.js'), G = require('../www/js/kasa.js'), B = require('../www/js/belge.js'), CK = require('../www/js/cek.js'), SK = require('../www/js/skt.js'), FY = require('../www/js/fiyat.js');

const ROLE_PERMS = {
  yonetici: null,
  personel: ['urun', 'islem.satis', 'islem.depo', 'islem.iptal', 'cari', 'cari.tahsilat', 'rapor', 'asistan', 'kasa', 'kasa.para', 'gider'],
  kasiyer: ['islem.satis', 'cari.tahsilat', 'kasa']
};
/** Sonradan eklenen üst düzey alanlar: { alan: değiştirme yetkisi }. Listede olmayan alanı yalnızca yönetici
 *  değiştirebilir ve kasiyere gönderilmez (okuma için rapor yetkisi aranır). */
const EK_ALANLAR = { cek: 'cari', skt: 'urun', kampanya: 'urun' };
/** Yöneticinin bütün veriyi değiştirdiği işlemler: bu denetim kaydıyla gelir. */
const TOPLU = ['Yedekten geri yüklendi', 'Tüm veriler silindi'];
const SAAT_PAYI = 10 * 60e3;          // cihaz saatleri birkaç dakika farklı olabilir
const GERI_PAYI = 3 * 864e5;          // bağlantı kopukken biriken kayıtlar
const FIS_GERI_AL = 10 * 60e3;        // kasiyer kendi tahsilatını bu süre içinde geri alabilir

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
const bos = () => Object.create(null);
const can = (role, p) => { if (role == null) return true; if (!has(ROLE_PERMS, role)) return false; const ps = ROLE_PERMS[role]; return ps === null || ps.includes(p); };

/** Anahtar sırasından bağımsız eşitlik; atla: karşılaştırılmayacak üst alanlar. */
function esit(a, b, atla) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (!esit(a[i], b[i])) return false; return true; }
  for (const k in a) if (a[k] !== undefined && !(atla && atla.includes(k)) && !(has(b, k) && esit(a[k], b[k]))) return false;
  for (const k in b) if (b[k] !== undefined && !(atla && atla.includes(k)) && !(has(a, k) && a[k] !== undefined)) return false;
  return true;
}
/** '__proto__' anahtarı taşıyan veri hiç işlenmez. */
function zararli(o) {
  const st = [o];
  while (st.length) { const x = st.pop(); if (!x || typeof x !== 'object') continue; if (has(x, '__proto__')) return true; for (const k in x) if (x[k] && typeof x[k] === 'object') st.push(x[k]); }
  return false;
}
/** Veriyi istemcinin açılışta yaptığı gibi güncel biçime getirir; iki taraf aynı biçimi karşılaştırır. */
function duzelt(raw) { const D = C.migrate(raw); delete D._notes; C.repair(D, []); S.repair(D, []); B.repair(D); G.clean(D); CK.repair(D); SK.repair(D); FY.repair(D); delete D._notes; return D; }

const maliyetGorur = role => can(role, 'rapor');
const alisBelgesi = d => d.kind === 'rcpt' || d.kind === 'po';
/** Maliyeti görmeyen roller için gizlenen cariler: tedarikçiler ve alış belgesi olanlar.
 *  (Alış belgeleri gizlenince bakiyeleri yanlış görünürdü; o yüzden kart da gönderilmez.) */
function gizliCariler(D) {
  const g = new Set();
  for (const id in D.parties) if (D.parties[id].kind === 'sup') g.add(id);
  for (const id in D.docs) if (alisBelgesi(D.docs[id]) && D.docs[id].party) g.add(D.docs[id].party);
  return g;
}
const suz = (o, f) => { const r = {}; for (const k in o) if (f(o[k], k)) r[k] = o[k]; return r; };
const eksik = (o, k) => { if (!has(o, k)) return o; const r = Object.assign({}, o); delete r[k]; return r; };
/** Maliyeti görmeyen rol gider, alış ve tedarikçi ödemelerini görmez; ama saydığı kasanın tutması için bunların NAKİT
 *  toplamı gerekir. Sayım aralığı, gün ve yön başına tek satıra toplanır (ekranda zaten “Ödemeler ve giderler”). */
const GZ = /^gz-/;
function kasaOzeti(D, g) {
  const o = { gider: [], kasa: [] }, a = D.kasa.filter(e => e.status !== 'void' && (e.kind === 'acl' || e.kind === 'kap')).sort((x, y) => x.ts - y.ts);
  if (!a.length) return o;
  const ev = G.allEvents({ cfg: D.cfg, docs: suz(D.docs, alisBelgesi), cari: D.cari.filter(s => g.has(s.party)), gider: D.gider, kasa: [], servis: [] }, D.kasa).filter(e => e.m === 'nakit');
  a.forEach((x, i) => {
    const t = new Map();
    for (const e of G.between(ev, x.ts, i + 1 < a.length ? a[i + 1].ts : Infinity)) { const id = 'gz-' + Math.round(x.ts).toString(36) + '-' + G.dayKey(e.ts) + '-' + e.cur + (e.amt > 0 ? '-g' : '-c'), y = t.get(id) || t.set(id, { cur: e.cur, ts: 0, amt: 0 }).get(id); y.amt = G.r2(y.amt - e.amt); y.ts = Math.max(y.ts, e.ts); }
    for (const [id, y] of t) if (y.cur === 'TRY') o.gider.push({ id, no: '', ts: y.ts, amt: y.amt, pay: 'nakit', cat: 'diger', status: 'posted' }); else o.kasa.push({ id, no: '', kind: 'cik', ts: y.ts, amt: y.amt, cur: y.cur, why: 'diger', status: 'posted' });
  });
  return o;
}
/** Kapanış kaydının içindeki gider, alış ve ödeme kırılımı tek satırda toplanır. */
function kapGizle(e) {
  if (e.kind !== 'kap') return e;
  const src = {}, t = { in: 0, out: 0 }; for (const k in e.src) if (['malalim', 'odeme', 'gider'].includes(k)) { t.in = G.r2(t.in + e.src[k].in); t.out = G.r2(t.out + e.src[k].out); } else src[k] = e.src[k];
  if (t.in || t.out) src.gider = t; return Object.assign({}, e, { src });
}
/** Rolün göreceği veri. Kaynak değişmez. */
function gor(D, role) {
  if (maliyetGorur(role)) return D;
  const g = gizliCariler(D), V = Object.assign({}, D), e = C.emptyD();
  V.prices = {}; for (const k in D.prices) V.prices[k] = eksik(D.prices[k], 'buy');
  V.moves = D.moves.map(m => eksik(m, 'uc'));
  V.docs = suz(D.docs, d => !alisBelgesi(d));
  V.parties = suz(D.parties, (p, id) => !g.has(id));
  V.cari = D.cari.filter(s => !g.has(s.party));
  V.plan = []; V.audit = [];
  V.servis = D.servis.filter(r => !g.has(r.party));
  const oz = kasaOzeti(D, g); V.gider = oz.gider; V.kasa = D.kasa.map(kapGizle).concat(oz.kasa);
  V.cfg = Object.assign({}, D.cfg, { giderSablon: [] });   // kira, maaş tutarları
  V.periods = D.periods.map(p => ({ ym: p.ym, end: p.end, closedAt: p.closedAt }));
  for (const k in D) if (!has(CEKIRDEK, k) && !can(role, EK_ALANLAR[k] || 'ayarlar')) V[k] = e[k];
  return V;
}
const CEKIRDEK = { ver: 1, cfg: 1, items: 1, prices: 1, parties: 1, docs: 1, moves: 1, cari: 1, plan: 1, audit: 1, seq: 1, periods: 1, servis: 1, gider: 1, kasa: 1, garanti: 1 };
/** Kapanışın bu alanlarını sunucu hesaplar; cihazın gönderdiği kullanılmaz. */
const KAP_HESAP = ['open', 'in', 'out', 'exp', 'diff', 'src', 'sales', 'rets', 'fxd', 'from', 'why'];

class Red extends Error { }
const red = m => { throw new Red(m); };
const sayi = v => typeof v === 'number' && isFinite(v);
const metin = (v, n) => v == null || (typeof v === 'string' && v.length <= (n || 2000));
const kimlik = v => typeof v === 'string' && /^[\w-]{1,80}$/.test(v);

/** Sözlük farkı. tam: sunucudaki asıl kayıtlar, gorunen: role gösterilen hâli. */
function fark(tam, gorunen, gelen, atla) {
  const r = { yeni: [], degisen: [], silinen: [] };
  for (const k in gelen) {
    if (!has(tam, k)) r.yeni.push(k);
    else if (esit(tam[k], gelen[k], atla)) continue;
    else if (!has(gorunen, k)) red('Gösterilmeyen bir kayıt değiştirilemez.');
    else r.degisen.push(k);
  }
  for (const k in gorunen) if (!has(gelen, k)) r.silinen.push(k);
  return r;
}
/** Kimlikli liste farkı (hareketler, fişler, plan). */
function listeFark(tam, gorunen, gelen, atla, ad) {
  const t = new Map(tam.map(x => [x.id, x])), gorulen = new Set(), r = { yeni: [], degisen: [], silinen: [] };
  for (const x of gelen) {
    if (!isObj(x) || !kimlik(x.id)) red(ad + ' kaydının kimliği geçersiz.');
    if (gorulen.has(x.id)) red(ad + ' kaydı iki kez gönderildi.');
    gorulen.add(x.id);
    const o = t.get(x.id);
    if (!o) r.yeni.push(x); else if (!esit(o, x, atla)) r.degisen.push([o, x]);
  }
  for (const x of gorunen) if (!gorulen.has(x.id)) r.silinen.push(x);
  if (r.degisen.length && gorunen !== tam) { const v = new Set(gorunen.map(x => x.id)); if (r.degisen.some(d => !v.has(d[0].id))) red('Gösterilmeyen bir kayıt değiştirilemez.'); }
  return r;
}

/** Eski veri + gelen veri → yeni veri ya da ret.
 *  ctx: { role (null: kullanıcı girişi kapalı), names: [oturumun adı, …], now, kendiFisi(id) } */
function uygula(old, gelen, ctx) {
  try { return uygula2(old, gelen, ctx); }
  catch (e) { if (e instanceof Red) return { err: e.message }; throw e; }
}
function uygula2(old, gelen, ctx) {
  const role = ctx.role, now = ctx.now || Date.now(), iz = p => can(role, p), names = ctx.names || [];
  const kosul = (p, m) => { if (!iz(p)) red('Yetkiniz yok: ' + m); };
  const benim = by => role == null || names.includes(by);
  const V = gor(old, role), tamGorur = maliyetGorur(role);

  /* ---- Denetim kaydı ---- */
  const eskiA = new Map(old.audit.map(a => [a.id, a])), yeniA = [], gorulenA = new Set();
  for (const a of gelen.audit) {
    if (!isObj(a) || !kimlik(a.id) || gorulenA.has(a.id)) red('Denetim kaydı bozuk.');
    gorulenA.add(a.id);
    if (!eskiA.has(a.id)) yeniA.push(a);
  }
  const toplu = iz('ayarlar') && yeniA.some(a => TOPLU.includes(a.act) && benim(a.by) && Math.abs(now - a.ts) < GERI_PAYI);
  if (toplu) return { D: gelen, toplu: true, yeni: { audit: yeniA.map(a => a.id), cari: [] } };
  for (const a of gelen.audit) if (eskiA.has(a.id) && !esit(eskiA.get(a.id), a)) red('Denetim kaydı değiştirilemez.');
  if (V.audit.length && gelen.audit.length < 4990) for (const a of V.audit) if (!gorulenA.has(a.id)) red('Denetim kaydı silinemez.');
  for (const a of yeniA) {
    if (!benim(a.by)) red('Denetim kaydı oturumdaki kullanıcıya ait değil.');
    if (!sayi(a.ts) || a.ts > now + SAAT_PAYI || a.ts < now - GERI_PAYI) red('Denetim kaydının zamanı geçersiz. Cihazın saatini kontrol edin.');
    if (!metin(a.act, 200) || !a.act || !metin(a.sku, 300) || !metin(a.det, 20000)) red('Denetim kaydı bozuk.');
  }

  // Denetim listesi son 5000 satırı tutar: tek kayıtta binlerce satır göndererek eskiler listeden düşürülemez.
  if (yeniA.length > 1000 && !iz('ayarlar')) red('Bir kayıtta çok fazla denetim satırı var.');

  const R = Object.assign({}, old);
  R.audit = yeniA.concat(old.audit).slice(0, 5000);

  /* ---- Ayarlar, dönemler, sonradan eklenen alanlar ---- */
  const GC = ['giderCats', 'giderSablon'];
  if (esit(old.cfg, gelen.cfg) || esit(V.cfg, gelen.cfg)) { /* aynı */ }
  else if (iz('gider') && esit(old.cfg, gelen.cfg, GC)) R.cfg = Object.assign({}, old.cfg, { giderCats: gelen.cfg.giderCats, giderSablon: gelen.cfg.giderSablon });
  else { kosul('ayarlar', 'ayarları ve kurları yalnızca yönetici değiştirebilir.'); R.cfg = gelen.cfg; }
  if (!esit(V.periods, gelen.periods) && !esit(old.periods, gelen.periods)) { kosul('ayarlar', 'dönem kapatma ve açma.'); R.periods = gelen.periods; }
  for (const k in gelen) {
    if (has(CEKIRDEK, k) || esit(V[k], gelen[k]) || esit(old[k], gelen[k])) continue;
    kosul(EK_ALANLAR[k] || 'ayarlar', k); R[k] = gelen[k];
  }
  const lock = Math.min(+old.cfg.lockTs || 0, +R.cfg.lockTs || 0);
  const zaman = (ts, ad) => { if (!sayi(ts)) red(ad + ' tarihi geçersiz.'); if (ts <= lock) red(ad + ' kapatılmış döneme yazılamaz.'); if (ts > now + SAAT_PAYI) red(ad + ' ileri tarihli olamaz.'); };

  /* ---- Ürünler ve fiyatlar ---- */
  const fi = fark(old.items, V.items, gelen.items);
  if (fi.yeni.length || fi.degisen.length) kosul('urun', 'ürün kartı ekleme ve değiştirme.');
  if (fi.silinen.length) kosul('ayarlar', 'ürün silme.');
  for (const k of fi.yeni.concat(fi.degisen)) {
    const it = gelen.items[k];
    if (it.sku !== k || !k || k.length > 200) red('Ürün kodu geçersiz.');
    if (!metin(it.model, 500) || ['min', 'vat', 'floor', 'warr'].some(f => it[f] != null && it[f] !== '' && !(sayi(it[f]) && it[f] >= 0))) red('Ürün kartı geçersiz: ' + k);
    if (it.photos && !it.photos.every(kimlik)) red('Fotoğraf kimliği geçersiz: ' + k);
  }
  R.items = gelen.items;
  const fiyatAtla = tamGorur ? null : ['buy'], fp = fark(old.prices, V.prices, gelen.prices, fiyatAtla);
  if (fp.yeni.length || fp.degisen.length) kosul('urun', 'fiyat değiştirme.');
  if (fp.silinen.length) kosul('ayarlar', 'fiyat silme.');
  for (const k of fp.yeni.concat(fp.degisen)) { const p = gelen.prices[k]; if (['buy', 'sell'].some(f => p[f] != null && !(sayi(p[f]) && p[f] >= 0))) red('Fiyat geçersiz: ' + k); }
  R.prices = tamGorur ? gelen.prices : old.prices;

  /* ---- Cariler ---- */
  const fc = fark(old.parties, V.parties, gelen.parties);
  if (fc.silinen.length) kosul('ayarlar', 'cari silme.');
  R.parties = Object.assign({}, old.parties);
  for (const k of fc.silinen) delete R.parties[k];
  for (const k of fc.yeni.concat(fc.degisen)) {
    const p = gelen.parties[k], o = has(old.parties, k) ? old.parties[k] : null;
    if (p.id !== k || !kimlik(k) || !metin(p.name, 500) || !['sup', 'cus'].includes(p.kind) || !(+p.term >= 0 || p.term == null) || !(+p.limit >= 0 || p.limit == null)) red('Cari kartı geçersiz.');
    if (!iz('cari')) {
      // Satış yapan: yeni müşteri açabilir; var olan kartta yalnızca boş adı doldurabilir.
      const bosAd = o && !o.name && p.name && esit(o, p, ['name']);
      if (!iz('islem.satis') || !(bosAd || (!o && p.kind === 'cus' && !(+p.limit > 0) && !(+p.term > 0)))) red('Yetkiniz yok: cari kartı ' + (o ? 'değiştirme.' : 'açma.'));
    }
    R.parties[k] = p;
  }
  const gosterilen = id => has(gelen.parties, id) && has(R.parties, id);

  /* ---- Servis kayıtları: hangi fiş ve hareketin hangi servise ait olduğu önce belirlenir ---- */
  const fsv = listeFark(old.servis, V.servis, gelen.servis, null, 'Servis'), svFis = new Map(), svHar = new Map(), svHat = new Map();
  if (fsv.silinen.length) red('Servis kaydı silinemez.');
  const ek = (o, y, ad, f) => { const a = o || []; if (y.length < a.length || !esit(a, y.slice(0, a.length))) red('Servis kaydının geçmişi değiştirilemez (' + ad + ').'); return y.slice(a.length); };
  const svler = fsv.yeni.map(r => [null, r]).concat(fsv.degisen);
  for (const [o, r] of svler) {
    const h = ek(o && o.hist, r.hist, 'durumlar'); let st = o ? o.st : null, acik = !o || S.isOpen(o); const gor = { teslim: false, iade: false, geri: false };
    kosul('islem.satis', 'servis kaydı.');
    if (o && (o.no !== r.no || o.ts !== r.ts || o.party !== r.party)) red('Servis kaydının numarası, tarihi ve müşterisi değişmez.');
    if (!o) { if (!h.length || h[0].st !== 'kabul') red('Servis kaydı “Kabul edildi” ile başlar.'); if (!sayi(r.ts) || r.ts > now + SAAT_PAYI || r.ts < now - GERI_PAYI) red('Servis kaydının tarihi geçersiz.'); }
    for (const x of h) {
      if (!benim(x.by)) red('Servis durumu başka bir kullanıcı adına yazılamaz.');
      if (!sayi(x.ts) || x.ts > now + SAAT_PAYI || x.ts < now - GERI_PAYI) red('Servis durumunun zamanı geçersiz.');
      const kapali = st && !S.isOpen({ st });
      if (kapali) { if (!S.isOpen(x)) red('Kapanmış servis kaydı önce geri alınmalı.'); kosul('islem.iptal', 'servis teslimini geri alma.'); gor.geri = acik = true; }
      if (x.st === 'teslim') { kosul('cari.tahsilat', 'servis teslimi.'); gor.teslim = true; }
      if (x.st === 'iade') { kosul('islem.iptal', 'servisi tamir etmeden iade.'); gor.iade = true; }
      st = x.st;
    }
    if (r.st !== st) red('Servis durumu geçmişiyle uyuşmuyor.');
    if (o && !acik && !esit(o, r)) red('Kapanmış servis kaydı değiştirilemez. Önce geri alın.');
    if (!!r.dlv === S.isOpen(r)) red('Servis teslim bilgisi eksik ya da fazla.');
    if (o && r.labour !== o.labour && !gor.teslim) red('İşçilik ücreti yalnızca teslimde yazılır.');
    if ((r.labour != null && !(r.labour >= 0)) || (r.est != null && !(r.est >= 0)) || !r.photos.every(kimlik)) red('Servis kaydı geçersiz.');
    for (const p of ek(o && o.parts, r.parts, 'parçalar')) { kosul('islem.depo', 'servise parça takma.'); if (!(p.price >= 0) || svHar.has(p.mv)) red('Servis parçası geçersiz.'); svHar.set(p.mv, [r, p]); }
    for (const [f, tur] of [['pays', 'tah'], ['bills', 'bdek'], ['refunds', 'ode']]) for (const id of ek(o && o[f], r[f], 'ödemeler')) {
      if (svFis.has(id) || (f === 'bills' && !gor.teslim) || (f === 'refunds' && !gor.teslim && !gor.iade)) red('Servis ödemesi geçersiz.');
      svFis.set(id, [r, tur]);
    }
    if (r.dlv && !esit(o && o.dlv, r.dlv) && r.dlv.slips.some(id => !svFis.has(id))) red('Servis teslim fişleri geçersiz.');
    svHat.set(r, [o, gor]);
  }

  /* ---- Belge numaraları ---- */
  const nolar = bos();   // önek → bu kayıtta verilen numaralar
  const no = (x, pre, ad) => { const m = /^([A-Z]+)-(\d{6,})$/.exec(String(x.no)); if (!m || m[1] !== pre) red(ad + ' numarası geçersiz.'); (nolar[pre] || (nolar[pre] = [])).push(+m[2]); };

  /* ---- Belgeler ---- */
  const fd = fark(old.docs, V.docs, gelen.docs), yeniBelge = new Set(fd.yeni), iptalBelge = [];
  if (fd.silinen.length) red('Belge silinemez; iptal edin.');
  R.docs = Object.assign({}, old.docs);
  const iptalAlan = d => { if (!d.voidReason || !metin(d.voidReason) || !sayi(d.voidTs) || d.voidTs > now + SAAT_PAYI || d.voidTs < d.ts) red('Belge iptali eksik: neden ve zaman gerekli.'); };
  for (const k of fd.yeni) {
    const d = gelen.docs[k];
    if (!kimlik(k) || d.id !== k || !has(C.DOC_KINDS, d.kind)) red('Belge geçersiz.');
    const satis = d.kind === 'sale' || d.kind === 'sret', ad = C.DOC_KINDS[d.kind].l;
    kosul(satis ? 'islem.satis' : 'islem.depo', ad.toLocaleLowerCase('tr-TR') + ' kaydetme.');
    zaman(d.ts, ad); no(d, C.DOC_KINDS[d.kind].pre, ad);
    if (d.by != null && !benim(d.by)) red('Belge başka bir kullanıcı adına yazılamaz.');
    if (d.kind === 'po') { if (d.status !== 'open' && d.status !== 'cancelled') red('Sipariş durumu geçersiz.'); if (d.status === 'cancelled') kosul('islem.iptal', 'sipariş iptali.'); }
    else if (d.status === 'void') { kosul('islem.iptal', 'belge iptali.'); iptalAlan(d); iptalBelge.push(k); }
    else if (d.status !== 'posted') red('Belge durumu geçersiz.');
    if (d.party && !gosterilen(d.party)) red('Belgenin carisi bulunamadı.');
    if (d.wh != null && !gelen.cfg.warehouses.some(w => w.id === d.wh)) red('Belgenin deposu geçersiz.');
    if (satis && ((d.cur && d.cur !== 'TRY') || (d.fx != null && d.fx !== 1))) red('Satış ve iade belgesi TL olmalı.');
    if (!satis && d.cur && d.cur !== 'TRY' && !(d.fx > 0)) red('Belge kuru geçersiz.');
    const oku = d.kind === 'sale' ? K.PAY_SALE : d.kind === 'sret' ? K.PAY_SRET : K.PAY_RCPT;
    if (d.kind !== 'po' && d.pay != null && !oku.includes(d.pay)) red('Ödeme şekli geçersiz.');
    if (d.pay === 'acik' && satis && !d.party) red('Veresiye için müşteri gerekli.');
    if (!d.lines.length || d.lines.length > 2000) red('Belge satırları geçersiz.');
    for (const l of d.lines) if (!has(R.items, l.sku) || !(sayi(l.q) && l.q > 0) || !(sayi(l.price) && l.price >= 0) || (l.vat != null && !(sayi(l.vat) && l.vat >= 0 && l.vat <= 100))) red('Belge satırı geçersiz.');
    R.docs[k] = d;
  }
  for (const k of fd.degisen) {
    const o = old.docs[k], d = gelen.docs[k];
    if (o.kind === 'po' && o.status !== 'cancelled' && d.status === 'cancelled' && esit(o, d, ['status', 'cancelTs'])) kosul('islem.iptal', 'sipariş iptali.');
    else if (o.kind !== 'po' && o.status !== 'void' && d.status === 'void' && esit(o, d, ['status', 'voidReason', 'voidTs', 'voidLate'])) {
      kosul('islem.iptal', 'belge iptali.'); iptalAlan(d);
      if (!!d.voidLate !== (d.ts <= (+old.cfg.lockTs || 0))) red('Belge iptali kapanan dönemle uyuşmuyor.');
      iptalBelge.push(k);
    } else red('Kayıtlı belge değiştirilemez: ' + o.no + '. Yalnızca iptal edilebilir.');
    R.docs[k] = d;
  }

  /* ---- Stok hareketleri: yalnızca eklenir ---- */
  const fm = listeFark(old.moves, V.moves, gelen.moves, tamGorur ? null : ['uc'], 'Hareket');
  if (fm.silinen.length) red('Stok hareketi silinemez.');
  if (fm.degisen.length) red('Stok hareketi değiştirilemez; ters kayıt girin.');
  if (fm.yeni.length) {
    const T = Object.assign({}, R, { moves: old.moves, cfg: Object.assign({}, R.cfg, { lockTs: lock }) });
    // Aynı kayıtta hem hareket görüp hem pasif yapılan ürün, hareket anında etkindi.
    if (fi.degisen.some(k => gelen.items[k].active === false && old.items[k].active !== false)) { T.items = Object.assign({}, R.items); for (const k of fi.degisen) if (gelen.items[k].active === false && old.items[k].active !== false) T.items[k] = Object.assign({}, gelen.items[k], { active: true }); }
    const IDX = C.buildIndex(T, now), byId = new Map(old.moves.map(m => [m.id, m])), rev = new Map(Object.entries(IDX.revOf));
    for (const m of fm.yeni) byId.set(m.id, m);
    const belge = new Map();
    for (const m of fm.yeni) {
      if (!has(C.TYPES, m.ty) || (m.ty === 'xfer' && (m.doc || m.srv != null || !(m.rev || m.q > 0))) || !has(T.items, m.sku) || !sayi(m.q)) red('Stok hareketi geçersiz.');
      if (!benim(m.by)) red('Stok hareketi başka bir kullanıcı adına yazılamaz.');
      if (['up', 'uc'].some(f => m[f] != null && !(sayi(m[f]) && m[f] >= 0)) || (m.vat != null && !(sayi(m.vat) && m.vat >= 0 && m.vat <= 100)) || !metin(m.nt) || !metin(m.rs, 200)) red('Stok hareketi geçersiz.');
      if (m.fx != null && !(sayi(m.fx) && m.fx > 0)) red('Stok hareketi geçersiz.');
      zaman(m.ts, 'Stok hareketi');
      const satis = C.isSale(m) || C.isSaleRet(m);
      if (m.rev) {
        kosul('islem.iptal', 'hareket iptali.');
        const o = byId.get(m.rev);
        if (!o || o.rev || rev.has(o.id)) red('Ters kayıt geçersiz: asıl hareket yok ya da zaten iptal edilmiş.');
        rev.set(o.id, m.id);
        const ft = C.finTs(o), bekle = Object.assign({}, o, { q: -o.q, rev: o.id }); delete bekle.fts; delete bekle.srv; delete bekle.os; delete bekle.pt;
        if (ft !== m.ts && ft > (+old.cfg.lockTs || 0)) bekle.fts = ft;
        if (!esit(bekle, m, ['id', 'ts', 'nt', 'by', 'wh'].concat(tamGorur ? [] : ['uc']))) red('Ters kayıt asıl hareketle uyuşmuyor.');
        if (m.doc && has(R.docs, m.doc) && !iptalBelge.includes(m.doc)) red('Belge hareketi tek başına iptal edilemez; belgeyi iptal edin.');
        continue;
      }
      if (m.doc) {
        if (!yeniBelge.has(m.doc)) red('Kayıtlı belgeye hareket eklenemez.');
        const d = R.docs[m.doc];
        if (m.ts !== d.ts || (m.wh || C.MAIN_WH) !== (d.wh || C.MAIN_WH) || (m.pt || '') !== (d.party || '') || m.rf !== d.no || (m.cur || 'TRY') !== (d.cur || 'TRY') || (m.fx != null && m.fx !== d.fx)) red('Hareket belgesiyle uyuşmuyor.');
        (belge.get(m.doc) || belge.set(m.doc, []).get(m.doc)).push(m);
      } else { if (satis) red('Satış ve müşteri iadesi belgesiz yazılamaz.'); kosul('islem.depo', 'belgesiz stok hareketi.'); }
      const sp = svHar.get(m.id);
      if (sp ? !(m.ty === 'out' && m.rs === S.REASON && m.srv === sp[0].id && m.rf === sp[0].no && m.pt === sp[0].party && m.sku === sp[1].sku && m.q === sp[1].q && esit(m.sn || [], sp[1].sn || [])) : (m.srv != null || m.rs === S.REASON)) red('Parça çıkışı servis kaydıyla uyuşmuyor.');
      if (m.os != null || m.fts != null) {
        const s = m.os != null && byId.get(m.os);
        if (!C.isSaleRet(m) || !s || !C.isSale(s) || s.rev || s.sku !== m.sku || s.ts > m.ts) red('İade, satışla uyuşmuyor.');
        const fts = s.ts > (+old.cfg.lockTs || 0) && s.ts < m.ts ? s.ts : undefined;
        if (m.fts !== fts) red('İade tarihi satışla uyuşmuyor.');
      }
    }
    // Belge satırları ile hareketler aynı mal ve tutarı göstermeli.
    const ozet = l => { const o = bos(); for (const m of l) { const k = [m.ty, m.rs, m.sku, m.up == null ? '' : m.up, m.ty === 'in' ? m.uc : '', m.vat].join('|'), x = o[k] || (o[k] = { q: 0, sn: [] }); x.q = Math.round((x.q + m.q) * 1e6) / 1e6; if (m.sn) x.sn.push(...m.sn); } for (const k in o) o[k].sn.sort(); return o; };
    for (const [id, l] of belge) if (!esit(ozet(C.docMoves(T, R.docs[id])), ozet(l))) red('Belge ile stok hareketleri uyuşmuyor: ' + R.docs[id].no);
    for (const k of yeniBelge) if (R.docs[k].kind !== 'po' && !belge.has(k)) red('Belgenin stok hareketi yok: ' + R.docs[k].no);
    // Satılandan çok iade alınamaz; iadesi olan satış iptal edilemez.
    const iade = bos();
    for (const m of byId.values()) if (m.os && !m.rev && !rev.has(m.id)) iade[m.os] = (iade[m.os] || 0) + m.q;
    for (const m of fm.yeni) { const sid = m.os || m.rev, s = sid && byId.get(sid); if (s && C.isSale(s) && (iade[sid] || 0) > (rev.has(sid) ? 0 : s.q) + 1e-9) red(rev.has(sid) ? 'İadesi olan satış iptal edilemez.' : 'Satılandan çok iade alınamaz.'); }
    const e = C.validateMoves(T, IDX, fm.yeni, { now: now + SAAT_PAYI }); if (e) red(e);
    // Maliyeti görmeyen rolün gönderdiği maliyet kullanılmaz; sunucu gerçek ortalamayı yazar.
    if (!tamGorur) for (const m of fm.yeni) { delete m.uc; C.stampMove(T, IDX, m); }
    R.moves = old.moves.concat(fm.yeni);
    for (let i = Math.max(1, old.moves.length); i < R.moves.length; i++) if (R.moves[i].ts < R.moves[i - 1].ts) { R.moves.sort((a, b) => a.ts - b.ts); break; }
  } else for (const k of yeniBelge) if (R.docs[k].kind !== 'po') red('Belgenin stok hareketi yok: ' + R.docs[k].no);
  if (iptalBelge.length) {
    const rv = new Set(R.moves.filter(m => m.rev).map(m => m.rev));
    for (const m of R.moves) if (m.doc && !m.rev && iptalBelge.includes(m.doc) && !rv.has(m.id)) red('Belge iptalinde stok ters kaydı eksik: ' + R.docs[m.doc].no);
  }

  /* ---- Cari fişleri: eklenir, iptal edilir; tutarı değişmez ---- */
  const fs = listeFark(old.cari, V.cari, gelen.cari, null, 'Cari fişi');
  if (fs.silinen.length) red('Cari fişi silinemez; iptal edin.');
  const fisIptal = (o, s) => {
    if (!s.voidReason || !metin(s.voidReason) || !sayi(s.voidTs) || s.voidTs > now + SAAT_PAYI) red('Fiş iptali eksik: neden ve zaman gerekli.');
    if (!iz('islem.iptal') && !(s.kind === 'tah' && iz('cari.tahsilat') && (!o || (ctx.kendiFisi && ctx.kendiFisi(s.id))))) red('Yetkiniz yok: fiş iptali.');
  };
  for (const s of fs.yeni) {
    if (!has(K.KINDS, s.kind)) red('Cari fişi türü geçersiz.');
    const Kd = K.KINDS[s.kind];
    const sf = svFis.get(s.id);   // servis tesliminde ücret ve kapora iadesi fişini teslim eden keser
    if (sf) { if (s.kind !== sf[1] || s.party !== sf[0].party || s.docNo !== sf[0].no || (s.cur && s.cur !== 'TRY')) red('Fiş, servis kaydıyla uyuşmuyor.'); }
    else kosul(s.kind === 'tah' ? 'cari.tahsilat' : 'cari', Kd.l.toLocaleLowerCase('tr-TR') + ' kaydetme.');
    zaman(s.ts, Kd.l); no(s, Kd.pre, Kd.l);
    if (!gosterilen(s.party)) red('Fişin carisi bulunamadı.');
    if (s.by != null && !benim(s.by)) red('Fiş başka bir kullanıcı adına yazılamaz.');
    if (!(sayi(s.amt) && s.amt > 0)) red('Fiş tutarı geçersiz.');
    if (s.cur && s.cur !== 'TRY') {
      if (!C.CURS.includes(s.cur) || !(s.fx > 0) || !(s.camt > 0) || Math.abs(C.r2(s.camt * s.fx) - s.amt) > 0.011) red('Fişin döviz tutarı uyuşmuyor.');
      if (!tamGorur && s.fx !== C.rate(old, s.cur)) red('Fiş kuru kayıtlı kurla aynı olmalı.');
    }
    if (s.method != null && s.method !== '' && !(typeof s.method === 'string' && has(K.METHODS, s.method))) red('Fişin ödeme şekli geçersiz.');
    if (s.dfx != null || s.dcur != null) {   // dövizli borca TL ödeme: borcun kaç döviz azaldığı bu kurdan hesaplanır
      if (!C.CURS.includes(s.dcur) || !(sayi(s.dfx) && s.dfx > 0)) red('Fişin döviz kuru geçersiz.');
      if (!tamGorur && s.dfx !== C.rate(old, s.dcur)) red('Fiş kuru kayıtlı kurla aynı olmalı.');
    }
    if (!Kd.side && s.side !== 'A' && s.side !== 'B') red('Fişin yönü geçersiz.');
    if (Kd.side && s.side != null && s.side !== Kd.side) red('Fişin yönü geçersiz.');
    if (s.status === 'void') fisIptal(null, s); else if (s.status !== 'posted') red('Fiş durumu geçersiz.');
  }
  for (const [o, s] of fs.degisen) {
    if (!esit(o, s, ['status', 'voidReason', 'voidTs', 'restoredTs', 'lastVoidReason'])) red('Kayıtlı cari fişi değiştirilemez: ' + o.no + '. Yalnızca iptal edilebilir.');
    if (o.ts <= lock) red('Kapatılmış döneme ait fişin durumu değişmez.');
    if (s.status === 'void') fisIptal(o, s);
    else if (s.status === 'posted') { if (!iz('islem.iptal')) red('Yetkiniz yok: fiş iptalini geri alma.'); }
    else red('Fiş durumu geçersiz.');
  }
  if (fs.yeni.length || fs.degisen.length) {
    const d = new Map(fs.degisen.map(x => [x[0].id, x[1]]));
    R.cari = old.cari.map(s => d.get(s.id) || s).concat(fs.yeni);
    const acl = new Set(), bak = new Set(fs.yeni.concat(fs.degisen.map(x => x[1])).filter(s => s.kind === 'acl' && s.status !== 'void').map(s => s.party));
    for (const s of R.cari) if (s.kind === 'acl' && s.status !== 'void' && bak.has(s.party)) { if (acl.has(s.party)) red('Carinin zaten geçerli bir açılış bakiyesi var.'); acl.add(s.party); }
  }

  /* ---- Servis: para ve stok bağları ---- */
  if (svler.length) {
    const m = new Set(fm.yeni.map(x => x.id)), f = new Map(R.cari.map(s => [s.id, s])), yf = new Set(fs.yeni.map(s => s.id));
    for (const id of svHar.keys()) if (!m.has(id)) red('Servis parçasının stok çıkışı yok.');
    for (const id of svFis.keys()) if (!yf.has(id)) red('Servis ödemesinin cari fişi yok.');
    const top = ids => C.r2(ids.reduce((t, id) => { const s = f.get(id); return t + (s && s.status !== 'void' ? s.amt : 0); }, 0));
    const rv = new Set(R.moves.filter(x => x.rev).map(x => x.rev));
    for (const [o, r] of svler) {
      const [, gor] = svHat.get(r); if (!o) no(r, 'SRV', 'Servis');
      if (!gosterilen(r.party)) red('Servisin müşterisi bulunamadı.');
      if (top(r.refunds) > top(r.pays) + 0.01) red('Alınan ödemeden çok iade yapılamaz.');
      if (gor.teslim && r.st === 'teslim') { const tutar = r.warr ? 0 : C.r2((r.labour || 0) + r.parts.reduce((t, p) => t + (rv.has(p.mv) ? 0 : p.q * p.price), 0)); if (Math.abs(top(r.bills) - tutar) > 0.011) red('Servis ücreti fişle uyuşmuyor.'); }
      if (gor.iade && r.st === 'iade' && r.parts.some(p => !rv.has(p.mv))) red('İade edilen servisin parçaları stoğa dönmedi.');
      if (gor.geri && o && o.dlv && !S.isOpen(o)) { if (o.dlv.ts <= lock) red('Kapatılmış dönemdeki servis geri alınamaz.'); if (top(o.dlv.slips) > 0) red('Geri alınan teslimin fişleri iptal edilmemiş.'); }
    }
    const d = new Map(fsv.degisen.map(x => [x[0].id, x[1]])); R.servis = old.servis.map(r => d.get(r.id) || r).concat(fsv.yeni);
  }

  /* ---- Garanti belgeleri ---- */
  const fg = fark(old.garanti, V.garanti, gelen.garanti);
  if (fg.silinen.length) red('Verilmiş garanti belgesi silinemez.');
  if (fg.yeni.length || fg.degisen.length) {
    const mv = new Map(R.moves.map(m => [m.id, m])); R.garanti = Object.assign({}, old.garanti);
    for (const k of fg.yeni.concat(fg.degisen)) {
      const x = gelen.garanti[k], o = has(old.garanti, k) ? old.garanti[k] : null, i = k.indexOf('|'), m = mv.get(k.slice(0, i)), sn = k.slice(i + 1), it = m && has(R.items, m.sku) ? R.items[m.sku] : {};
      kosul(o ? 'urun' : 'islem.satis', 'garanti belgesi.');
      if (o ? !esit(o, x, ['ay']) : (!m || !C.isSale(m) || m.rev || !(m.sn && m.sn.length ? m.sn.some(s => C.lc(s) === sn) : sn === '') || !/^GB-/.test(x.no) || x.ts > now + SAAT_PAYI || x.ts < now - GERI_PAYI)) red('Garanti belgesi satışla uyuşmuyor.');
      if (x.ay !== Math.round(+it.warr || 0)) red('Garanti süresi ürün kartıyla aynı olmalı.');
      R.garanti[k] = x;
    }
  }

  /* ---- Giderler ---- */
  const iptalMi = (o, s, ad) => { if (!esit(o || s, s, ['status', 'voidReason', 'voidTs'])) red('Kayıtlı ' + ad + ' değiştirilemez. Yalnızca iptal edilebilir.'); if (s.ts <= lock) red('Kapatılmış döneme ait kayıt değişmez.'); if (s.status === 'void' && (!s.voidReason || !sayi(s.voidTs) || s.voidTs > now + SAAT_PAYI)) red('İptal nedeni ve zamanı gerekli.'); };
  const gercek = l => l.filter(e => !GZ.test(e.id)), para = v => sayi(v) && v > 0 && v <= 1e9;
  const fgd = listeFark(old.gider, tamGorur ? old.gider : [], gercek(gelen.gider), null, 'Gider');
  if (fgd.silinen.length) red('Gider silinemez; iptal edin.');
  if (fgd.yeni.length || fgd.degisen.length) {
    kosul('gider', 'gider kaydı.');
    for (const e of fgd.yeni) {
      zaman(e.ts, 'Gider'); no(e, 'GDR', 'Gider');
      if (!benim(e.by)) red('Gider başka bir kullanıcı adına yazılamaz.');
      if (!para(e.amt) || !has(G.PAYS, e.pay) || !G.cats(R, true).some(c => c.id === e.cat) || !metin(e.note, 200)) red('Gider geçersiz.');
      iptalMi(null, e, 'gider');
    }
    for (const [o, e] of fgd.degisen) iptalMi(o, e, 'gider');
    const d = new Map(fgd.degisen.map(x => [x[0].id, x[1]])), ay = new Set(); R.gider = old.gider.map(e => d.get(e.id) || e).concat(fgd.yeni);
    for (const e of R.gider) if (e.tpl && e.status !== 'void') { const k = e.tpl + '|' + e.tym; if (ay.has(k)) red('Bu ayın gideri zaten girilmiş.'); ay.add(k); }
  }

  /* ---- Kasa: sayılmış gün değişmez; kapanıştaki rakamları sunucu hesaplar ---- */
  const gk = gercek(gelen.kasa), eskiK = new Map(old.kasa.map(e => [e.id, e])), fk = { yeni: [], degisen: [] }, gorK = new Set();
  for (const e of gk) {
    if (gorK.has(e.id)) red('Kasa kaydı iki kez gönderildi.'); gorK.add(e.id);
    const o = eskiK.get(e.id); if (!o) fk.yeni.push(e); else if (!esit(o, e, o.kind === 'kap' ? KAP_HESAP : null)) fk.degisen.push([o, e]);
  }
  if (old.kasa.some(e => !gorK.has(e.id))) red('Kasa kaydı silinemez.');
  if (fk.yeni.length || fk.degisen.length) {
    const W = Object.assign({}, R, { kasa: old.kasa.slice() }), capa = e => e.kind === 'acl' || e.kind === 'kap';
    const iptalK = (e, s) => {
      kosul('kasa.para', 'kasa kaydı iptali.'); const i = W.kasa.indexOf(e);
      if (capa(e) && G.anchor(W) !== e) red('Yalnız son kasa sayımı geri alınabilir.');
      if (e.kind === 'acl' && W.kasa.some(x => x !== e && x.status !== 'void')) red('Kasada başka kayıtlar var; açılış iptal edilemez.');
      W.kasa[i] = Object.assign({}, e, { status: 'void', voidReason: s.voidReason, voidTs: s.voidTs });
    };
    for (const [o, e] of fk.degisen.reverse()) {
      if (o.status === 'void' || e.status !== 'void' || !esit(o, e, ['status', 'voidReason', 'voidTs'].concat(o.kind === 'kap' ? KAP_HESAP : []))) red('Kasa kaydı değiştirilemez. Yalnızca iptal edilebilir.');
      iptalMi(null, e, 'kasa kaydı'); iptalK(o, e);
    }
    for (const e of fk.yeni) {
      const el = !capa(e); kosul(el ? 'kasa.para' : 'kasa', 'kasa kaydı.');
      zaman(e.ts, 'Kasa kaydı'); no(e, 'KSA', 'Kasa'); iptalMi(null, e, 'kasa kaydı');
      if (!benim(e.by)) red('Kasa kaydı başka bir kullanıcı adına yazılamaz.');
      if (!metin(e.note, 200)) red('Kasa kaydı geçersiz.');
      const a = G.anchor(W); let y = Object.assign({}, e, { status: 'posted' }); delete y.voidReason; delete y.voidTs;
      if (e.kind === 'acl') { if (a) red('Kasa zaten başlatılmış.'); if (!(sayi(e.amt) && e.amt >= 0 && e.amt <= 1e9)) red('Açılış parası geçersiz.'); }
      else if (e.kind === 'kap') {
        if (!sayi(e.cts) || e.cts > now + SAAT_PAYI || e.cts < now - GERI_PAYI) red('Kasa sayımının zamanı geçersiz.');
        if (e.counts && G.countSum(e.counts) !== e.cnt) red('Sayılan para, adetlerle uyuşmuyor.');
        const r = G.makeClose(W, { now: e.cts, day: e.day, cnt: e.cnt, fx: e.fxc, why: e.why, note: e.note, by: e.by });
        if (r.err) red(r.err + ' Kasayı yeniden sayın.');
        if (r.rec.ts !== e.ts) red('Kasa sayımının zamanı geçersiz.');
        y = Object.assign(r.rec, { id: e.id, no: e.no }, e.counts ? { counts: e.counts } : {});
      } else {
        if (!a) red('Önce kasayı başlatın.');
        if (e.ts <= a.ts) red('O günün kasası sayıldı. Kaydı bugünün tarihiyle girin.');
        if (!para(e.amt) || (e.kind === 'doviz' && (!para(e.camt) || !['al', 'sat'].includes(e.dir)))) red('Kasa kaydı geçersiz.');
      }
      W.kasa.push(y); if (e.status === 'void') iptalK(y, e);
    }
    R.kasa = W.kasa;
  }

  /* ---- Ödeme planı ---- */
  const fl = listeFark(old.plan, V.plan, gelen.plan, null, 'Plan');
  const planVar = fl.yeni.length || fl.degisen.length || fl.silinen.length;
  if (planVar) {
    kosul('cari', 'ödeme planı.');
    for (const p of fl.yeni.concat(fl.degisen.map(x => x[1]))) if (!has(R.parties, p.party) || !(sayi(p.amt) && p.amt > 0) || !sayi(p.due)) red('Ödeme planı geçersiz.');
    R.plan = gelen.plan;
  }

  /* ---- Sayaçlar: yalnızca bu kayıttaki belge ve fiş kadar ilerler ---- */
  R.seq = Object.assign({}, old.seq);
  for (const p of new Set(Object.keys(old.seq).concat(Object.keys(gelen.seq), Object.keys(nolar)))) {
    const a = has(old.seq, p) ? +old.seq[p] || 0 : 0, b = has(gelen.seq, p) ? gelen.seq[p] : 0, n = (nolar[p] || []).sort((x, y) => x - y);
    if (b !== a + n.length || n.some((x, i) => x !== a + i + 1)) red('Belge numaraları sırayla ilerlemiyor (' + p + ').');
    if (n.length) R.seq[p] = b;
  }

  const hatirlat = fc.degisen.every(k => esit(old.parties[k], gelen.parties[k], ['remindTs', 'remindBy']));   // art arda taslak denetime bir kez yazılır
  const degisti = svler.length || fg.yeni.length || fg.degisen.length || fgd.yeni.length || fgd.degisen.length || fk.yeni.length || fk.degisen.length || fi.yeni.length || fi.degisen.length || fi.silinen.length || fp.yeni.length || fp.degisen.length || fc.yeni.length || !hatirlat || fc.silinen.length || fd.yeni.length || fd.degisen.length || fm.yeni.length || fs.yeni.length || fs.degisen.length || planVar;
  if (degisti && !yeniA.length) red('Değişikliğin denetim kaydı yok.');
  return { D: R, toplu: false, yeni: { audit: yeniA.map(a => a.id), cari: fs.yeni.map(s => s.id) } };
}

module.exports = { ROLE_PERMS, EK_ALANLAR, FIS_GERI_AL, can, esit, zararli, duzelt, gor, uygula };
