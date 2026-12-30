/* StokShizu — çekirdek iş mantığı (saf fonksiyonlar, arayüzden bağımsız).
 * Hem tarayıcıda (window.SSCore) hem Node testlerinde (require) çalışır.
 *
 * Temel ilkeler:
 *  - Stok hareketleri DEĞİŞTİRİLMEZ. Hata düzeltmesi "ters kayıt" (storno) ile yapılır.
 *  - Her hareket, kayıt anındaki fiyat/maliyet/kur/KDV bilgisini kendi üzerinde taşır;
 *    böylece sonradan yapılan fiyat değişiklikleri geçmiş raporları değiştirmez.
 *  - Maliyet yöntemi: sürekli (perpetual) ağırlıklı ortalama maliyet, SKU bazında.
 *  - D.moves kronolojik (eskiden yeniye) tutulur.
 *  - Satış iadesi ve satış iptali, ciro/kâr raporlarında ilgili SATIŞIN gününe yazılır (m.fts);
 *    böylece iade günü eksiye düşmez. Satışın dönemi kapatılmışsa iade/iptal kendi gününe yazılır.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SSCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const VERSION = 4;
  const DAY = 864e5;

  const TYPES = {
    in: { l: 'Giriş', s: '+' }, out: { l: 'Çıkış', s: '−' }, ret: { l: 'İade', s: '↩' },
    adj: { l: 'Sayım', s: '±' }, xfer: { l: 'Transfer', s: '⇄' }
  };
  const REASONS = {
    in: ['Tedarikçiden mal kabul', 'Servisten dönüş', 'Açılış bakiyesi', 'Diğer'],
    out: ['Satış', 'Servis / garanti gönderimi', 'Fire / kayıp / hasar', 'Numune / hediye', 'Tedarikçiye iade', 'Diğer'],
    ret: ['Müşteri iadesi', 'Cayma / değişim', 'Garantiden dönüş', 'Diğer'],
    adj: ['Periyodik sayım', 'Sayımda fazla bulundu', 'Sayımda eksik çıktı', 'Diğer'],
    xfer: ['Şube ikmali', 'Vitrin yenileme', 'Merkeze iade', 'Servise sevk', 'Diğer']
  };
  const SALE = 'Satış';
  const RET_SALE = ['Müşteri iadesi', 'Cayma / değişim'];
  const CURS = ['TRY', 'USD', 'EUR', 'CHF', 'GBP'];
  const MAIN_WH = 'MRK';   // uygulama tek depo ile çalışır; hareketlerde depo alanı geleceğe dönük tutulur

  /* ---------------- Yardımcılar ---------------- */
  const r2 = n => Math.round(n * 100) / 100, r6 = n => Math.round(n * 1e6) / 1e6;
  const lc = s => String(s == null ? '' : s).toLocaleLowerCase('tr-TR');
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  function dayKey(ts) { const d = new Date(ts); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function ymKey(ts) { const d = new Date(ts); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
  function monthStart(ym) { const p = ym.split('-').map(Number); return new Date(p[0], p[1] - 1, 1).getTime(); }
  function monthEnd(ym) { const p = ym.split('-').map(Number); return new Date(p[0], p[1], 1).getTime() - 1; }
  function nextYm(ym) { const p = ym.split('-').map(Number); return ymKey(new Date(p[0], p[1], 1).getTime()); }
  /** Mesajlarda miktar: kayan nokta artığı olmadan, ondalık virgülle (0.1+0.2 → "0,3"). */
  const fmtQ = n => String(Math.round(n * 1e6) / 1e6).replace('.', ',');
  const normSn = s => String(s == null ? '' : s).trim();

  /** Eski stok raporundaki "model — renk · ölçü" metnini ayırır. Tek ek varsa rakam içeren ölçü (40 mm), içermeyen renk sayılır. */
  function splitLabel(t) {
    const s = String(t || ''), i = s.lastIndexOf(' — '); if (i <= 0) return { model: s, renk: '', beden: '' };
    const p = s.slice(i + 3).split(' · ');
    if (p.length > 1) return { model: s.slice(0, i), renk: p.slice(0, -1).join(' · '), beden: p[p.length - 1] };
    return /\d/.test(p[0]) ? { model: s.slice(0, i), renk: '', beden: p[0] } : { model: s.slice(0, i), renk: p[0], beden: '' };
  }

  /* ---------------- Veri modeli ---------------- */
  function emptyD() {
    return {
      ver: VERSION,
      cfg: {
        warehouses: [{ id: MAIN_WH, name: 'Merkez Depo' }], mail: '', phone: '', company: '',
        rates: { TRY: 1, USD: 0, EUR: 0, CHF: 0, GBP: 0 }, ratesTs: 0, ratesSrc: '', ratesDate: '', autoRates: true,
        vatDefault: 20, vatNew: null, leadDefault: 14, coverDays: 30, deadDays: 180,
        lockTs: 0, backupKeep: 14, hat: {},
        belgeAdres: '', belgeTel: '', belgeNot: '', garantiMetin: '', garantiOnay: false,
        sektor: '', modul: {}, sube: false
      },
      items: {}, prices: {}, parties: {}, docs: {}, cari: [], plan: [], servis: [], gider: [], kasa: [], moves: [], audit: [],
      seq: {}, periods: [], garanti: {}, cek: {}, skt: [], kampanya: []
    };
  }

  /** Eski veriyi güncel biçime taşır. Eksik alanları ekler; kullanıcı/PIN kayıtlarını atar;
   *  birden çok depo/şube varsa hepsini tek depoda birleştirir (stok toplamı değişmez).
   *  D._notes içine yapılanları yazar (arayüz denetim kaydına ekler). */
  function migrate(raw) {
    const D = emptyD();
    if (!raw || typeof raw !== 'object') return D;
    const src = raw.D && raw.D.items ? raw.D : raw;
    D.cfg = Object.assign(D.cfg, src.cfg || {});
    D.cfg.rates = Object.assign({ TRY: 1, USD: 0, EUR: 0, CHF: 0, GBP: 0 }, (src.cfg && src.cfg.rates) || {});
    D.cfg.rates.TRY = 1;
    D.cfg.hat = D.cfg.hat && typeof D.cfg.hat === 'object' && !Array.isArray(D.cfg.hat) ? D.cfg.hat : {};
    D.cfg.sektor = typeof D.cfg.sektor === 'string' ? D.cfg.sektor : ''; D.cfg.modul = D.cfg.modul && typeof D.cfg.modul === 'object' && !Array.isArray(D.cfg.modul) ? D.cfg.modul : {};   // js/sektor.js
    D.items = src.items || {};
    D.prices = src.prices || {};
    D.parties = src.parties || {};
    D.docs = src.docs || {};
    D.cari = Array.isArray(src.cari) ? src.cari : [];
    D.plan = Array.isArray(src.plan) ? src.plan : [];
    D.servis = Array.isArray(src.servis) ? src.servis : [];
    D.gider = Array.isArray(src.gider) ? src.gider : []; D.kasa = Array.isArray(src.kasa) ? src.kasa : [];
    D.audit = Array.isArray(src.audit) ? src.audit : [];
    D.seq = src.seq || {};
    D.garanti = src.garanti && typeof src.garanti === 'object' ? src.garanti : {};
    D.cek = src.cek && typeof src.cek === 'object' && !Array.isArray(src.cek) ? src.cek : {}; D.skt = Array.isArray(src.skt) ? src.skt : []; D.kampanya = Array.isArray(src.kampanya) ? src.kampanya : [];
    D.periods = Array.isArray(src.periods) ? src.periods : [];
    const mv = Array.isArray(src.moves) ? src.moves.filter(m => m && typeof m === 'object') : [];   // bozuk (boş) kayıtlar taşınmaz
    // v2 hareketleri yeniden eskiye sıralıydı; v3'te kronolojik tutulur.
    mv.sort((a, b) => (+a.ts || 0) - (+b.ts || 0));
    D.moves = mv;
    for (const sku in D.prices) { const p = D.prices[sku]; if (p && typeof p === 'object' && !p.cur) p.cur = 'TRY'; }
    delete D.cfg.autoLockMin;
    if (D.cfg.autoRates === undefined) D.cfg.autoRates = true;
    const notes = [];
    // Tek depoya birleştirme
    const whs = Array.isArray(D.cfg.warehouses) ? D.cfg.warehouses : [];
    const sube = D.cfg.sube === true && whs.length > 1 && whs.length <= 20 && whs.every(w => w && typeof w.id === 'string' && /^\w{1,20}$/.test(w.id) && typeof w.name === 'string') && whs.some(w => w.id === MAIN_WH) && new Set(whs.map(w => w.id)).size === whs.length;
    if (sube) {   // ikinci şube bilerek açılmış (js/sube.js): birleştirilmez, yalnız bilinmeyen konumlar merkeze alınır
      const ok = new Set(whs.map(w => w.id)); D.cfg.warehouses = whs.map(w => ({ id: w.id, name: w.name.slice(0, 40) || w.id }));
      D.moves = D.moves.filter(m => m.ty !== 'xfer' || (ok.has(m.wh) && ok.has(m.to))); D.moves.forEach(m => { if (!ok.has(m.wh)) m.wh = MAIN_WH; }); for (const id in D.docs) if (D.docs[id] && !ok.has(D.docs[id].wh)) D.docs[id].wh = MAIN_WH;
    } else D.cfg.sube = false;
    const needMerge = !sube && (whs.length !== 1 || whs[0].id !== MAIN_WH || D.moves.some(m => m.wh !== MAIN_WH || (m.to && m.to !== MAIN_WH)));
    if (needMerge) {
      const name = whs.length === 1 ? whs[0].name : 'Merkez Depo';
      const before = D.moves.length;
      D.moves = D.moves.filter(m => m.ty !== 'xfer');           // depolar arası transferler tek depoda etkisizdir
      D.moves.forEach(m => { m.wh = MAIN_WH; delete m.to; });
      for (const id in D.docs) D.docs[id].wh = MAIN_WH;
      D.cfg.warehouses = [{ id: MAIN_WH, name }];
      if (whs.length > 1) notes.push(whs.length + ' konum tek depoda birleştirildi (' + whs.map(w => w.name).join(', ') + ')' + (before !== D.moves.length ? '; ' + (before - D.moves.length) + ' transfer kaydı kaldırıldı' : ''));
    }
    if (src.users && Object.keys(src.users).length) notes.push('Kullanıcı ve PIN kayıtları kaldırıldı (tek kullanıcılı sürüm)');
    for (const sku in D.items) { const it = D.items[sku]; if (it && typeof it === 'object' && it.serial === undefined) it.serial = false; }
    if ((src.ver || 0) < 4) { const k = relinkLegacy(D); if (k) notes.push(k + ' iade/iptal kaydı ilgili satışa bağlandı; ciro ve kâr satış gününe taşındı'); }
    if (notes.length) D._notes = notes;
    // Bir kez: ilk stoğu sayımla/iadeyle girilmiş ürünlerde yanlışlıkla 0 damgalanan maliyet (açık dönem).
    if (!D.cfg.uc0fix) {
      const seen = {}; let k = 0;
      for (const m of D.moves) {
        if (!seen[m.sku] && !m.rev && m.uc === 0 && m.q > 0 && m.ts > (D.cfg.lockTs || 0) && (m.ty === 'adj' || (m.ty === 'ret' && !m.os))) {
          const b = fallbackCost(D, m.sku); if (b > 0) { m.uc = b; k++; }
        }
        seen[m.sku] = 1;
      }
      D.cfg.uc0fix = 1;
      if (k) notes.push(k + ' ürünün ilk stok girişine liste alış maliyeti yazıldı (maliyet 0 kalmıştı)');
      if (notes.length) D._notes = notes;
    }
    D.ver = D.cfg.sube ? VERSION + 1 : VERSION;   // şubeli kaydı eski uygulama açıp birleştirmesin
    return D;
  }

  /** Bozuk / eksik kayıtları onarır (yerinde). Elle düzenlenmiş, yarım kalmış ya da eski bir yedekten gelen veride
   *  uygulamanın çökmesine yol açabilecek kayıtlar düzeltilir; düzeltilemeyen hareket atılır. Ne yapıldıysa notes'a
   *  Türkçe bir satır eklenir. Döner: { fixed, dropped }. Sağlam veride hiçbir şey değişmez. */
  function repair(D, notes) {
    notes = notes || [];
    let fixed = 0, dropped = 0;
    const num = v => { if (typeof v === 'number') return v; if (typeof v === 'string' && v.trim() !== '') { const n = Number(v.replace(',', '.')); return n; } return NaN; };
    const isObj = o => o && typeof o === 'object' && !Array.isArray(o);
    ['items', 'prices', 'parties', 'docs', 'seq'].forEach(k => { if (!isObj(D[k])) { D[k] = {}; fixed++; } });
    ['moves', 'cari', 'plan', 'servis', 'gider', 'kasa', 'audit', 'periods'].forEach(k => { if (!Array.isArray(D[k])) { D[k] = []; fixed++; } });
    if (!isObj(D.cfg.rates)) { D.cfg.rates = { TRY: 1 }; fixed++; }
    for (const c in D.cfg.rates) { const r = num(D.cfg.rates[c]); if (!(r >= 0) || !isFinite(r)) { D.cfg.rates[c] = c === 'TRY' ? 1 : 0; fixed++; } else if (r !== D.cfg.rates[c]) { D.cfg.rates[c] = r; fixed++; } }
    // Yedekten gelen metin / sayı alanları: arayüz sayı alanlarını olduğu gibi yazar, bu yüzden tür burada kesinleşir.
    const fixNum = (o, fs, def) => fs.forEach(f => { const v = o[f]; if (v == null || v === '' || (typeof v === 'number' && isFinite(v))) return; const n = num(v); if (isFinite(n)) o[f] = n; else if (def && def[f] != null) o[f] = def[f]; else delete o[f]; fixed++; });
    const fixStr = (o, fs) => fs.forEach(f => { if (o[f] != null && typeof o[f] !== 'string') { o[f] = typeof o[f] === 'object' ? '' : String(o[f]); fixed++; } });
    const fixArr = (o, f) => { if (o[f] == null) return; if (!Array.isArray(o[f])) { o[f] = typeof o[f] === 'string' && o[f] ? [o[f]] : []; fixed++; } if (o[f].some(x => typeof x !== 'string')) { o[f] = o[f].filter(x => typeof x === 'string' || typeof x === 'number').map(String); fixed++; } };
    ['items', 'prices', 'parties', 'docs', 'seq'].forEach(k => { if (Object.prototype.hasOwnProperty.call(D[k], '__proto__')) { delete D[k]['__proto__']; dropped++; } });
    ['moves', 'cari', 'plan'].forEach(k => { const n = D[k].length; D[k] = D[k].filter(x => !(x && (x.sku === '__proto__' || x.party === '__proto__' || x.id === '__proto__'))); dropped += n - D[k].length; });
    fixNum(D.cfg, ['vatDefault', 'leadDefault', 'coverDays', 'deadDays', 'backupKeep', 'lockTs', 'ratesTs', 'lastBackup', 'lastDocBackup'], emptyD().cfg);
    for (const k in D.items) { const it = D.items[k]; if (!isObj(it)) continue; if (it.skt !== true) delete it.skt; if (it.plu !== undefined && !/^\d{5}$/.test(it.plu)) delete it.plu; if (it.grp !== undefined && (typeof it.grp !== 'string' || !it.grp)) delete it.grp; fixNum(it, ['min', 'vat', 'lead', 'warr', 'floor']); fixStr(it, ['cat', 'brand', 'renk', 'beden', 'barcode', 'unit', 'sup']); fixArr(it, 'photos'); }
    for (const k in D.parties) { const p = D.parties[k]; if (!isObj(p)) continue; fixNum(p, ['term', 'limit', 'remindTs']); fixStr(p, ['remindBy', 'name', 'phone', 'email', 'taxNo', 'note']); }
    for (const k in D.docs) {
      const d = D.docs[k]; if (!isObj(d)) continue;
      if (d.cur != null && !CURS.includes(d.cur)) { d.cur = 'TRY'; fixed++; }
      fixNum(d, ['fx', 'ts', 'voidTs']); fixStr(d, ['no', 'note', 'ext', 'party']);
      if (Array.isArray(d.lines)) { const n = d.lines.length; d.lines = d.lines.filter(l => isObj(l) && l.sku != null && l.sku !== '__proto__'); fixed += n - d.lines.length; d.lines.forEach(l => { fixNum(l, ['q', 'price', 'vat', 'hammer'], { q: 0, price: 0 }); fixStr(l, ['sku']); fixArr(l, 'sn'); }); }
      if (d.auction != null) { if (isObj(d.auction)) fixNum(d.auction, ['fee', 'gross'], { fee: 0, gross: 0 }); else { delete d.auction; fixed++; } }
    }
    for (const m of D.moves) if (isObj(m)) { fixArr(m, 'sn'); fixNum(m, ['fts', 'fx']); if (m.snf != null && m.snf !== 'in' && m.snf !== 'out') { delete m.snf; fixed++; } }
    // ürünler: anahtarla aynı SKU, model metni
    for (const k in D.items) {
      const it = D.items[k];
      if (!isObj(it)) { delete D.items[k]; fixed++; continue; }
      if (it.sku !== k) { it.sku = k; fixed++; }
      if (it.model == null) { it.model = k; fixed++; }
      if (typeof it.model !== 'string') { it.model = String(it.model); fixed++; }
    }
    for (const k in D.prices) {
      const p = D.prices[k];
      if (!isObj(p)) { delete D.prices[k]; fixed++; continue; }
      ['buy', 'sell'].forEach(f => { if (p[f] == null) return; const n = num(p[f]); if (!isFinite(n)) { p[f] = 0; fixed++; } else if (n !== p[f]) { p[f] = n; fixed++; } });
      if (!CURS.includes(p.cur)) { p.cur = 'TRY'; fixed++; }
    }
    for (const k in D.parties) { const p = D.parties[k]; if (!isObj(p)) { delete D.parties[k]; fixed++; continue; } if (p.id !== k) { p.id = k; fixed++; } if (p.name == null) { p.name = k; fixed++; } }
    for (const k in D.docs) { const d = D.docs[k]; if (!isObj(d)) { delete D.docs[k]; fixed++; continue; } if (d.id !== k) { d.id = k; fixed++; } if (!Array.isArray(d.lines)) { d.lines = []; fixed++; } }
    // hareketler: türü, ürünü, miktarı ve zamanı geçerli olmalı; sayı metinleri sayıya çevrilir; kimlik tekil
    const seen = new Map(), keep = [], ghosts = new Set();
    for (const m of D.moves) {
      if (!isObj(m) || !TYPES[m.ty] || m.sku == null || m.sku === '') { dropped++; continue; }
      const q = num(m.q), ts = num(m.ts);
      if (!isFinite(q) || !isFinite(ts)) { dropped++; continue; }
      if (q !== m.q) { m.q = q; fixed++; }
      if (ts !== m.ts) { m.ts = ts; fixed++; }
      ['up', 'uc', 'vat'].forEach(f => { if (m[f] == null) return; const n = num(m[f]); if (!isFinite(n)) { delete m[f]; fixed++; } else if (n !== m[f]) { m[f] = n; fixed++; } });
      if (typeof m.sku !== 'string') { m.sku = String(m.sku); fixed++; }
      if (m.id && seen.has(m.id)) {
        // aynı kimlik: içerik de birebir aynıysa çift kaydedilmiş kopyadır (stok iki kez sayılmasın) → atılır;
        // farklıysa ayrı bir harekettir → yeni kimlik alır
        if (seen.get(m.id) === JSON.stringify(m)) { dropped++; continue; }
        m.id = uid(); fixed++;
      } else if (!m.id) { m.id = uid(); fixed++; }
      seen.set(m.id, JSON.stringify(m));
      if (!m.wh) { m.wh = MAIN_WH; fixed++; }
      if (!D.items[m.sku]) ghosts.add(m.sku);
      keep.push(m);
    }
    if (dropped) D.moves = keep;
    // kartı silinmiş ürünün hareketleri: görünmez (pasif) bir kart açılır, raporlar çökmesin
    ghosts.forEach(sku => { D.items[sku] = { sku, model: 'Silinmiş ürün (' + sku + ')', unit: 'Adet', vat: 20, active: false, serial: false }; fixed++; });
    // sıralama: hareketler kronolojik olmalı
    for (let i = 1; i < D.moves.length; i++) if (D.moves[i].ts < D.moves[i - 1].ts) { D.moves.sort((a, b) => a.ts - b.ts); fixed++; break; }
    // cari fişler ve ödeme planı: tutar sayı olmalı
    const fixList = (arr, f) => arr.filter(x => { if (!isObj(x)) { dropped++; return false; } const n = num(x[f]); if (!isFinite(n)) { dropped++; return false; } if (n !== x[f]) { x[f] = n; fixed++; } return true; });
    const c0 = D.cari.length, p0 = D.plan.length;
    // Arayüzün olduğu gibi yazdığı kısa alanlar: para birimi, plan kimliği, belge sayaçları.
    [D.moves, D.cari].forEach(l => l.forEach(x => { if (isObj(x)) ['cur', 'dcur'].forEach(f => { if (x[f] != null && !CURS.includes(x[f])) { if (f === 'cur') x.cur = 'TRY'; else delete x.dcur; fixed++; } }); }));
    D.plan.forEach(x => { if (isObj(x) && !/^[\w-]{1,64}$/.test(x.id)) { x.id = uid(); fixed++; } });
    D.periods = (D.periods || []).filter(x => { const ok = isObj(x) && /^\d{4}-\d{2}$/.test(x.ym) && isFinite(num(x.closedAt)); if (!ok) dropped++; return ok; });
    for (const k in D.seq) if (typeof D.seq[k] !== 'number') { D.seq[k] = Math.max(0, Math.floor(num(D.seq[k])) || 0); fixed++; }
    // Metin olarak kalan tarih, rapor ve ekstre ekranlarını açılmaz yapar.
    D.cari.forEach(x => { if (isObj(x)) { fixNum(x, ['ts', 'due', 'voidTs', 'fx', 'camt', 'dfx']); if (x.ts == null || x.ts === '') { x.ts = 0; fixed++; } } });
    D.audit.forEach(a => { if (isObj(a)) fixNum(a, ['ts'], { ts: 0 }); });
    D.periods.forEach(x => fixNum(x, ['end', 'closedAt', 'value', 'profit', 'units', 'gross', 'net', 'cogs']));
    D.cari = fixList(D.cari, 'amt'); D.plan = fixList(D.plan, 'amt').filter(p => { if (!isFinite(num(p.due))) { dropped++; return false; } return true; });
    if (dropped) notes.push('Veri onarımı: ' + dropped + ' bozuk kayıt ayıklandı' + (fixed ? ', ' + fixed + ' kayıt düzeltildi' : '') + (c0 !== D.cari.length || p0 !== D.plan.length ? ' (cari / ödeme planı dahil)' : ''));
    else if (fixed) notes.push('Veri onarımı: ' + fixed + ' kayıt düzeltildi' + (ghosts.size ? ' (' + ghosts.size + ' silinmiş ürünün hareketleri için pasif kart açıldı)' : ''));
    return { fixed, dropped };
  }

  function rate(D, cur) {
    if (!cur || cur === 'TRY') return 1;
    const r = D.cfg.rates && D.cfg.rates[cur];
    return r > 0 ? r : 0;
  }
  /** Liste fiyatlarını TL'ye çevirir. Kur tanımlı değilse null döner. */
  function listPriceTRY(D, sku) {
    const p = D.prices[sku]; if (!p) return { buy: 0, sell: 0, ok: true };
    const fx = rate(D, p.cur || 'TRY');
    if (!fx) return { buy: 0, sell: 0, ok: false };
    return { buy: r2((p.buy || 0) * fx), sell: r2((p.sell || 0) * fx), ok: true, fx, cur: p.cur || 'TRY' };
  }
  const vatOf = (D, sku) => { const it = D.items[sku]; return it && it.vat != null && it.vat !== '' ? +it.vat : +D.cfg.vatDefault || 0; };

  /* ---------------- Hareket etkileri ---------------- */
  function eff(m) {
    switch (m.ty) {
      case 'in': case 'ret': case 'adj': return [[m.wh, m.q]];
      case 'out': return [[m.wh, -m.q]];
      case 'xfer': return [[m.wh, -m.q], [m.to, m.q]];
    }
    return [];
  }
  const isSale = m => m.ty === 'out' && m.rs === SALE;
  const isSaleRet = m => m.ty === 'ret' && RET_SALE.includes(m.rs);
  /** Hareketin ciro/kâr raporlarında sayıldığı an: iade ve iptallerde bağlı satışın zamanı. */
  const finTs = m => (m.fts != null ? m.fts : m.ts);

  /* ---------------- Seri numarası geçişleri ---------------- */
  /** Hareketin seri numaralarına etkisi: [{sn, from, to}] (from/to = depo id ya da null) */
  function snTransitions(m) {
    if (!m.sn || !m.sn.length) return [];
    if (m.snf) return m.sn.map(s => m.snf === 'in' ? { sn: normSn(s), from: null, to: m.wh } : { sn: normSn(s), from: m.wh, to: null });
    const e = eff(m);
    let from = null, to = null;
    if (m.ty === 'xfer') { if (m.q > 0) { from = m.wh; to = m.to; } else { from = m.to; to = m.wh; } }
    else if (e[0][1] > 0) to = e[0][0];
    else from = e[0][0];
    return m.sn.map(s => ({ sn: normSn(s), from, to }));
  }

  /* ---------------- Maliyet yeniden oynatma ---------------- */
  /** Hareketleri kronolojik oynatarak ağırlıklı ortalama maliyeti hesaplar.
   *  uptoTs verilirse o ana kadar oynatır (dönem sonu değerlemesi için). */
  function replayCosts(D, uptoTs) {
    const st = {};          // sku -> {qty,val}
    const unit = {};        // moveId -> birim maliyet (TL)
    const cogs = {};        // moveId -> satılan malın maliyeti (TL, işaretli)
    // Açık dönemde iptal edilen girişler (ters kaydında fts var) ortalamaya hiç katılmaz.
    const pos = {}, skip = {}, hadSkip = {};
    for (const m of D.moves) {
      if (uptoTs != null && m.ts > uptoTs) break;
      if ((m.ty === 'in' || m.ty === 'adj') && m.q > 0 && !m.rev) pos[m.id] = 1;
      else if (m.rev && m.fts != null && pos[m.rev]) { skip[m.rev] = 1; skip[m.id] = 1; }
    }
    for (const m of D.moves) {
      if (uptoTs != null && m.ts > uptoTs) break;
      const s = st[m.sku] || (st[m.sku] = { qty: 0, val: 0 });
      const avg = s.qty > 0 ? s.val / s.qty
        : (m.ty === 'out' && !m.rev && m.uc > 0 && !hadSkip[m.sku]) ? m.uc : fallbackCost(D, m.sku);
      if (skip[m.id]) { unit[m.id] = m.uc != null ? m.uc : avg; hadSkip[m.sku] = 1; continue; }
      let c;
      if (m.rev && unit[m.rev] != null) c = unit[m.rev];            // ters kayıt: orijinal birim maliyetle geri al
      else if (m.ty === 'ret' && m.os && unit[m.os] != null) c = unit[m.os]; // satış iadesi: satıldığı maliyetle geri girer
      else if (m.ty === 'in') c = m.uc != null ? m.uc : avg;         // alış: gerçek alış maliyeti
      else if (m.ty === 'ret') c = m.uc != null ? m.uc : avg;        // iade: çıktığı maliyetle geri girer
      else if (m.ty === 'adj' && m.q > 0) c = m.uc != null ? m.uc : avg;
      else c = avg;                                                  // çıkış / eksi sayım / transfer
      unit[m.id] = c;
      if (m.ty === 'xfer') continue;                                 // şirket geneli ortalama: transfer değeri değiştirmez
      const sign = m.ty === 'out' ? -1 : 1;
      const dq = sign * m.q;
      if (m.ty === 'out') cogs[m.id] = r2(m.q * c);
      if (isSaleRet(m)) cogs[m.id] = r2(-m.q * c);
      const short = s.qty < 0;
      s.qty = Math.round((s.qty + dq) * 1e6) / 1e6; s.val += dq * c;
      if (s.qty <= 0) s.val = s.qty < 0 ? s.qty * c : 0;
      else if (short) s.val = s.qty * c;                                  // açık kapandı: kalan, gelen malın maliyetiyle
      else if (s.val < 0) s.val = s.qty * (fallbackCost(D, m.sku) || Math.max(0, avg));
      // Malı yeniden satılmış iadenin iptali: çıkan birimler artık başka alışlardan. Kalanın ortalaması girilen maliyetlerin dışına çıkamaz.
      else if (m.rev && dq < 0 && s.hi != null) s.val = s.qty * Math.min(s.hi, Math.max(s.lo, s.val / s.qty));
      if (dq > 0 && !m.rev) { s.hi = s.hi == null ? c : Math.max(s.hi, c); s.lo = s.lo == null ? c : Math.min(s.lo, c); }
    }
    const cost = {};
    for (const sku in st) {
      const s = st[sku];
      cost[sku] = { qty: s.qty, val: r2(Math.max(0, s.val)), avg: s.qty > 0 ? s.val / s.qty : fallbackCost(D, sku) };
    }
    return { cost, unit, cogs };
  }
  function fallbackCost(D, sku) { return listPriceTRY(D, sku).buy || 0; }

  /* ---------------- İndeks (türetilmiş durum) ---------------- */
  function buildIndex(D, now) {
    now = now || Date.now();
    const bal = {}, tot = {}, revOf = {}, byId = {}, lastSale = {}, lastIn = {}, firstIn = {};
    const sn = {};       // sku -> {serial: state}
    const snIdx = {};    // lc(serial) -> sku
    for (const m of D.moves) {
      byId[m.id] = m;
      if (m.rev) revOf[m.rev] = m.id;
      for (const e of eff(m)) {
        const b = bal[m.sku] || (bal[m.sku] = {});
        b[e[0]] = Math.round(((b[e[0]] || 0) + e[1]) * 1e6) / 1e6;
        tot[m.sku] = Math.round(((tot[m.sku] || 0) + e[1]) * 1e6) / 1e6;
      }
      if ((m.ty === 'in' || m.ty === 'ret') && m.q > 0) lastIn[m.sku] = m.ts;
      if (firstIn[m.sku] == null && m.ty !== 'out' && m.q > 0) firstIn[m.sku] = m.ts;
      if (m.sn && m.sn.length) {
        const map = sn[m.sku] || (sn[m.sku] = {});
        for (const t of snTransitions(m)) {
          const k = lc(t.sn);
          const rec = map[k] || (map[k] = { sn: t.sn, wh: null, inStock: false, since: 0, hist: [], sale: null });
          rec.hist.push(m.id);
          if (t.to && !t.from) { rec.inStock = true; rec.wh = t.to; rec.since = (m.rev && rec.lastSince) ? rec.lastSince : m.ts; }
          else if (t.from && !t.to) { rec.inStock = false; rec.wh = null; rec.lastSince = rec.since; }
          else if (t.from && t.to) { rec.wh = t.to; }
          if (isSale(m)) rec.sale = m.q > 0 ? { ts: m.ts, id: m.id, doc: m.doc || null } : null;
          else if (m.snf === 'in') { rec.prevSale = rec.sale; rec.sale = null; }
          else if (m.snf) { if (!rec.sale) rec.sale = rec.prevSale || null; }
          else if (isSaleRet(m)) { if (m.q > 0) { rec.prevSale = rec.sale; rec.sale = null; } else { const o = byId[m.rev], s = o && o.os && byId[o.os]; rec.sale = s ? { ts: s.ts, id: s.id, doc: s.doc || null } : rec.prevSale || null; } }
          snIdx[k] = m.sku;
        }
      }
    }
    const back = {};   // satış id -> iade alınan adet (iptal edilmemiş iadeler)
    for (const m of D.moves) if (m.os && isSaleRet(m) && !m.rev && !revOf[m.id]) back[m.os] = (back[m.os] || 0) + m.q;
    for (const m of D.moves) if (isSale(m) && m.q > 0 && !revOf[m.id] && (back[m.id] || 0) < m.q - 1e-9) lastSale[m.sku] = m.ts;
    const { cost, unit, cogs } = replayCosts(D);
    const list = Object.values(D.items).sort((a, b) =>
      ((a.model || '') + (a.renk || '') + (a.beden || '')).localeCompare((b.model || '') + (b.renk || '') + (b.beden || ''), 'tr') || a.sku.localeCompare(b.sku));
    const s = {}, byCode = {}, cats = new Set(), brands = new Set();
    const counts = { ok: 0, low: 0, out: 0 }, alerts = [];
    for (const it of list) {
      s[it.sku] = lc([it.sku, it.barcode, it.model, it.brand, it.cat, it.renk, it.beden].join(' '));
      byCode[lc(it.sku)] = it.sku; if (it.barcode) byCode[lc(it.barcode)] = it.sku;
      if (it.cat) cats.add(it.cat); if (it.brand) brands.add(it.brand);
      if (it.active !== false) {
        const t = tot[it.sku] || 0;
        if (t <= 0) { counts.out++; alerts.push(it); } else if (t <= (it.min || 0)) { counts.low++; alerts.push(it); } else counts.ok++;
      }
    }
    alerts.sort((a, b) => { const ta = tot[a.sku] || 0, tb = tot[b.sku] || 0; return (ta <= 0 ? 0 : 1) - (tb <= 0 ? 0 : 1) || (ta / (a.min || 1)) - (tb / (b.min || 1)); });
    const neg = [];
    for (const sku in bal) for (const w in bal[sku]) if (bal[sku][w] < 0) neg.push({ sku, wh: w, q: bal[sku][w] });
    const desc = D.moves.slice().reverse();
    return {
      list, s, bal, tot, neg, alerts, counts, byCode, byId, revOf, desc, lastSale, lastIn, firstIn,
      cats: [...cats].sort((a, b) => a.localeCompare(b, 'tr')), brands: [...brands].sort((a, b) => a.localeCompare(b, 'tr')),
      cost, unit, cogs, sn, snIdx, builtAt: now
    };
  }
  const qtyAt = (IDX, sku, w) => ((IDX.bal[sku] || {})[w]) || 0;
  const avgCost = (IDX, sku) => (IDX.cost[sku] ? IDX.cost[sku].avg : 0);
  function serialsInStock(IDX, sku, wh) {
    const map = IDX.sn[sku] || {};
    return Object.values(map).filter(r => r.inStock && (!wh || r.wh === wh)).map(r => r.sn).sort();
  }
  function serialsGone(IDX, sku) {
    const map = IDX.sn[sku] || {};
    return Object.values(map).filter(r => !r.inStock).map(r => r.sn).sort();
  }

  /* ---------------- Doğrulama ---------------- */
  /** Bir grup hareketi mevcut duruma karşı SIRAYLA doğrular (aynı fişte aynı ürün birden çok satırda olabilir). */
  function validateMoves(D, IDX, list, opt) {
    opt = opt || {};
    const lockTs = D.cfg.lockTs || 0;
    const bal = {};  // sku|wh -> qty (çalışan)
    const snState = {}; // sku|lc(sn) -> {inStock, wh, known}
    let preLeft = null;
    const getBal = (sku, w) => { const k = sku + '|' + w; if (!(k in bal)) bal[k] = qtyAt(IDX, sku, w); return bal[k]; };
    const getSn = (sku, s) => {
      const k = sku + '|' + lc(s);
      if (!(k in snState)) { const r = (IDX.sn[sku] || {})[lc(s)]; snState[k] = r ? { inStock: r.inStock, wh: r.wh, known: true } : { inStock: false, wh: null, known: false }; }
      return snState[k];
    };
    for (let i = 0; i < list.length; i++) {
      const m = list[i], it = D.items[m.sku];
      const pre = list.length > 1 ? (i + 1) + '. satır: ' : '';
      if (!it) return pre + 'Ürün bulunamadı (' + m.sku + ').';
      if (it.active === false && !m.rev) return pre + it.sku + ' pasif. Önce yeniden aktif yapın.';
      if (!TYPES[m.ty]) return pre + 'Geçersiz hareket türü.';
      if (m.snf) {                          // yalnız seri listesini düzelten kayıt: miktar ve değer değişmez
        if (m.ty !== 'adj' || m.q !== 0 || !m.sn || !m.sn.length) return pre + 'Seri düzeltmesi geçersiz.';
        if (m.ts <= lockTs) return pre + 'Bu tarih kapatılmış bir döneme düşüyor.';
        for (const s of m.sn) { const c = getSn(m.sku, normSn(s)); if (c.inStock !== (m.snf === 'out')) return pre + 'Seri no ' + s + ' bu arada değişmiş.'; c.inStock = m.snf === 'in'; c.wh = c.inStock ? m.wh : null; c.known = true; }
        continue;
      }
      if (typeof m.q !== 'number' || isNaN(m.q) || m.q === 0) return pre + 'Miktar sıfır olamaz.';
      if (!m.rev && m.ty !== 'adj' && m.q < 0) return pre + 'Miktar eksi olamaz.';
      if (m.ts <= lockTs) return pre + 'Bu tarih kapatılmış bir döneme düşüyor (' + dayKey(lockTs) + ' ve öncesi kilitli).';
      if (m.ts > (opt.now || Date.now()) + 60000) return pre + 'İleri tarihli hareket girilemez.';
      if (m.ty === 'xfer' && (!m.to || m.to === m.wh)) return pre + 'Hedef konum kaynaktan farklı olmalı.';
      if (!D.cfg.warehouses.some(w => w.id === m.wh) || (m.ty === 'xfer' && !D.cfg.warehouses.some(w => w.id === m.to))) return pre + 'Konum bulunamadı.';
      // Stok yeterliliği (her etki için)
      for (const e of eff(m)) {
        const cur = getBal(m.sku, e[0]);
        if (e[1] < 0 && cur + e[1] < -1e-9) {
          return pre + 'Yetersiz stok: ' + it.sku + ' için stokta yalnızca ' + fmtQ(cur) + ' ' + (it.unit || 'Adet') + ' var.';
        }
      }
      // Seri numarası kuralları
      if (it.serial || (m.rev && m.sn && m.sn.length)) {
        const sns = (m.sn || []).map(normSn).filter(Boolean);
        if (sns.length !== Math.abs(m.q)) return pre + it.sku + ' seri takiplidir: ' + Math.abs(m.q) + ' adet için ' + Math.abs(m.q) + ' seri no gerekli (girilen ' + sns.length + ').';
        if (Math.abs(m.q) !== Math.round(Math.abs(m.q))) return pre + 'Seri takipli üründe miktar tam sayı olmalı.';
        const seen = new Set();
        for (const s of sns) { if (seen.has(lc(s))) return pre + 'Seri no tekrar ediyor: ' + s; seen.add(lc(s)); }
        for (const t of snTransitions(Object.assign({}, m, { sn: sns }))) {
          const cur = getSn(m.sku, t.sn);
          if (t.from) {
            if (!cur.inStock || cur.wh !== t.from) return pre + 'Seri no ' + t.sn + ' stokta değil.';
          } else if (t.to) {
            if (cur.inStock) return pre + 'Seri no ' + t.sn + ' zaten stokta.';
            // Seri takibi açılmadan önceki satışın iadesi: satışta seri yoktur, iadeyle ilk kez kaydedilir (linkSaleReturns bağlar).
            if (m.ty === 'ret' && !m.rev && !cur.known) {
              const o = preLeft || (preLeft = Object.fromEntries(untrackedSales(D, IDX).map(x => [x.s.id, x])));
              const x = m.os && o[m.os];
              if (!x || x.s.sku !== m.sku || !(x.left >= 1)) return pre + 'Seri no ' + t.sn + ' bu mağazadan çıkmış görünmüyor. İade yalnızca satılan/çıkan seriler için yapılabilir.';
              x.left--;
            }
          }
          // durum güncelle
          if (t.from && t.to) cur.wh = t.to;
          else if (t.to) { cur.inStock = true; cur.wh = t.to; cur.known = true; }
          else { cur.inStock = false; cur.wh = null; }
        }
      } else if (m.sn && m.sn.length) {
        return pre + it.sku + ' seri takipli değil; seri no alanını boş bırakın.';
      }
      for (const e of eff(m)) bal[m.sku + '|' + e[0]] = getBal(m.sku, e[0]) + e[1];
    }
    return historyErr(D, list);
  }
  /** Geçmiş tarihli hareket, o tarihten sonraki stok ve seri geçmişini bozuyorsa hata metni döner. */
  function historyErr(D, list) {
    for (const sku of new Set(list.map(m => m.sku))) {
      const o = D.moves.filter(m => m.sku === sku), n = list.filter(m => m.sku === sku);
      if (!o.length || n.every(m => m.ts >= o[o.length - 1].ts)) continue;
      const bad = seq => {
        let b = 0; const ins = {};
        for (const m of seq) {
          for (const e of eff(m)) b += e[1];
          if (b < -1e-9) return m;
          for (const t of snTransitions(m)) { const k = lc(t.sn); if (t.from ? !ins[k] : ins[k]) return m; ins[k] = !!t.to; }
        }
        return null;
      };
      if (bad(o)) continue;                 // eski veri zaten tutarsız: yeni kaydı engelleme
      const m = bad(o.concat(n).sort((a, b) => a.ts - b.ts));
      if (m) return sku + ': ' + dayKey(n[0].ts) + ' tarihinde bu işlem için stok yoktu ya da sonraki kayıtlarla çelişiyor. Tarihi, malın giriş tarihinden sonraya alın.';
    }
    return null;
  }

  /** Harekete kayıt anındaki fiyat/maliyet/KDV/kur bilgisini damgalar. */
  function stampMove(D, IDX, m) {
    const lp = listPriceTRY(D, m.sku);
    if (m.vat == null) m.vat = vatOf(D, m.sku);
    if (isSale(m) || isSaleRet(m)) {
      if (m.up == null) { m.up = lp.sell; if (lp.cur && lp.cur !== 'TRY') { m.cur = lp.cur; m.fx = lp.fx; } }
    }
    if (m.uc == null) {
      if (m.ty === 'in') m.uc = lp.buy;                 // alış maliyeti girilmediyse liste alış fiyatı
      else m.uc = r2(IDX.cost[m.sku] ? IDX.cost[m.sku].avg : lp.buy);              // bilgi amaçlı anlık ortalama maliyet
    }
    return m;
  }

  /* ---------------- Ters kayıt (storno) ---------------- */
  function makeStorno(D, IDX, origId, opt) {
    opt = opt || {};
    const o = IDX.byId[origId];
    if (!o) return { err: 'Hareket bulunamadı.' };
    if (o.rev) return { err: 'Ters kaydın kendisi iptal edilemez.' };
    if (IDX.revOf[origId]) return { err: 'Bu hareket zaten iptal edilmiş.' };
    if (isSale(o)) {
      const back = returnedBySale(D, IDX)[o.id] || 0;
      if (back > 0) return { err: 'Bu satışın ' + back + ' adedi iade alınmış. Satışı iptal etmeden önce ilgili iadeyi iptal edin; yoksa stok ve ciro iki kez geri alınır.' };
    }
    const m = {
      id: uid(), ts: opt.now || Date.now(), ty: o.ty, sku: o.sku, wh: o.wh, q: -o.q, rs: o.rs, rev: o.id,
      nt: 'Ters kayıt' + (opt.reason ? ': ' + opt.reason : ''), by: opt.by
    };
    if (o.to) m.to = o.to;
    if (o.rf) m.rf = o.rf;
    if (o.doc) m.doc = o.doc;
    if (o.sn) m.sn = o.sn.slice();
    else if (needSn(D, IDX, origId) && opt.sn) m.sn = opt.sn.map(normSn).filter(Boolean);   // satışta seri yoktu; şimdi yazılır
    if (o.snf) { m.q = 0; m.snf = o.snf === 'in' ? 'out' : 'in'; }
    ['up', 'vat', 'uc', 'cur', 'fx'].forEach(k => { if (o[k] != null) m[k] = o[k]; });
    // İptalin ciro/kâr etkisi orijinal kaydın gününe yazılır (o gün kapatılmış bir dönemde değilse).
    const ft = finTs(o);
    if (ft !== m.ts && ft > (D.cfg.lockTs || 0)) m.fts = ft;
    const err = validateMoves(D, IDX, [m], opt);
    if (err) return { err: 'İptal edilemez: ' + err };
    return { move: m };
  }

  /* ---------------- Satış iadesi ↔ satış bağlantısı ---------------- */
  /** Satış iadesine bağlanmış (ve iptal edilmemiş) miktarlar: satış hareketi id -> adet */
  function returnedBySale(D, IDX) {
    const o = {};
    for (const m of D.moves) if (m.os && isSaleRet(m) && !m.rev && !IDX.revOf[m.id]) o[m.os] = (o[m.os] || 0) + m.q;
    return o;
  }
  /** Seri takibi açılmadan önce serisiz yapılmış, henüz iade alınmamış satışlar (en yeniden eskiye): [{s, left}] */
  function untrackedSales(D, IDX, sku) {
    const used = returnedBySale(D, IDX);
    return D.moves.filter(s => isSale(s) && (!sku || s.sku === sku) && s.q > 0 && !s.rev && !IDX.revOf[s.id] && !(s.sn && s.sn.length) && D.items[s.sku] && D.items[s.sku].serial)
      .map(s => ({ s, left: s.q - (used[s.id] || 0) })).filter(x => x.left > 1e-9).reverse();
  }
  /** Hareket iptal edilirken yazılması gereken seri sayısı (kayıt serisiz, ürün artık seri takipli); yoksa 0. */
  function needSn(D, IDX, id) {
    const o = IDX.byId[id], it = o && D.items[o.sku];
    return it && it.serial && !(o.sn && o.sn.length) && !o.rev && !IDX.revOf[id] && o.ty !== 'xfer' ? Math.abs(o.q) : 0;
  }

  /* ---------------- Seri listesi denetimi ---------------- */
  /** Eski sürümde, malın girişinden önceki tarihe yazılan satışlar seriyi "stokta" bırakıyordu (tersi de olur).
   *  Doğru durum tarih sırasından bağımsızdır: giriş sayısı − çıkış sayısı. Dönüş: [{sku, stock, listed, fix:[{sn, to}], ok}]
   *  ok: düzeltince seri sayısı stokla tutuyor; tutmuyorsa sayım gerekir ve otomatik düzeltme önerilmez. */
  function serialIssues(D, IDX) {
    const net = {};
    for (const m of D.moves) if (!m.snf) for (const t of snTransitions(m)) { const n = net[m.sku] || (net[m.sku] = {}), k = lc(t.sn); n[k] = (n[k] || 0) + (t.to ? 1 : 0) - (t.from ? 1 : 0); }
    const out = [];
    for (const sku in IDX.sn) {
      const it = D.items[sku]; if (!it || !it.serial) continue;
      const map = IDX.sn[sku], stock = IDX.tot[sku] || 0, fix = []; let listed = 0, want = 0;
      for (const k in map) {
        const r = map[k], should = stock > 0 && ((net[sku] || {})[k] || 0) > 0;
        if (r.inStock) listed++; if (should) want++;
        if (r.inStock !== should) fix.push(r.wh && r.wh !== MAIN_WH ? { sn: r.sn, to: should ? 'in' : 'out', wh: r.wh } : { sn: r.sn, to: should ? 'in' : 'out' });
      }
      if (listed !== stock || fix.length) { const ok = fix.length > 0 && want === stock; if (ok || listed !== stock) out.push({ sku, stock, listed, fix: ok ? fix : [], ok }); }
    }
    return out;
  }
  /** Düzeltme kayıtları: miktarı 0 olan sayım hareketleri. Stok, maliyet, ciro ve belge tarihleri değişmez; ters kayıtla geri alınır. */
  function serialFixMoves(D, issue, now) {
    const g = {}; for (const f of issue.fix) { const k = f.to + '|' + (f.wh || MAIN_WH); (g[k] = g[k] || { to: f.to, wh: f.wh || MAIN_WH, sns: [] }).sns.push(f.sn); }
    return Object.values(g).sort((a, b) => (a.to === 'out' ? 0 : 1) - (b.to === 'out' ? 0 : 1))
      .map(g => ({ id: uid(), ts: now || Date.now(), ty: 'adj', sku: issue.sku, wh: g.wh, q: 0, sn: g.sns, snf: g.to, rs: 'Seri no düzeltmesi', nt: g.to === 'out' ? 'Satılmış seri stok listesinden çıkarıldı' : 'Stoktaki seri listeye eklendi' }));
  }

  function linkTo(D, m, sale, extra) {
    const c = Object.assign({}, m, extra, { os: sale.id });
    delete c.fts;
    if (sale.ts > (D.cfg.lockTs || 0) && sale.ts < c.ts) c.fts = sale.ts;
    return c;
  }
  /** Satış iadesi hareketlerini, iade edilen malın çıktığı satış hareketlerine bağlar.
   *  - Seri takipli: her seri, en son satıldığı harekete bağlanır.
   *  - Diğer: aynı ürünün iade edilmemiş satışlarından; müşteri seçiliyse önce onunkiler, en yeniden başlayarak.
   *  Bir iade birden çok satışa denk geliyorsa satış başına ayrı harekete bölünür. Karşılığı bulunamayan
   *  miktar bağlantısız kalır (iade gününe yazılır). Dönüş: yeni hareket listesi. */
  function linkSaleReturns(D, IDX, list) {
    const used = returnedBySale(D, IDX), used0 = Object.assign({}, used);
    const out = [];
    for (const m of list) {
      if (!isSaleRet(m) || m.rev || m.os || !(m.q > 0)) { out.push(m); continue; }
      let first = true;
      const nextId = () => { const id = first ? m.id : uid(); first = false; return id; };
      if (m.sn && m.sn.length) {
        const groups = new Map(), rest = [];
        for (const s of m.sn) {
          const r = (IDX.sn[m.sku] || {})[lc(normSn(s))];
          const sid = r && !r.inStock && r.sale && IDX.byId[r.sale.id] ? r.sale.id : null;
          if (sid) { if (!groups.has(sid)) groups.set(sid, []); groups.get(sid).push(s); } else rest.push(s);
        }
        for (const [sid, sns] of groups) out.push(linkTo(D, m, IDX.byId[sid], { id: nextId(), q: sns.length, sn: sns }));
        // Hiç kaydı olmayan seri: takip açılmadan önceki serisiz satışa bağlanır (müşterininki önce, en yeni önce).
        const fresh = rest.filter(s => !(IDX.sn[m.sku] || {})[lc(normSn(s))]);
        if (fresh.length) {
          const mine = x => (m.pt && x.s.pt === m.pt ? 1 : 0);
          for (const x of untrackedSales(D, IDX, m.sku).filter(x => x.s.ts <= m.ts).sort((a, b) => mine(b) - mine(a) || b.s.ts - a.s.ts)) {
            const n = Math.min(fresh.length, Math.floor(x.left + 1e-9 - ((used[x.s.id] || 0) - (used0[x.s.id] || 0)))); if (!(n > 0)) continue;
            const sns = fresh.splice(0, n); sns.forEach(s => rest.splice(rest.indexOf(s), 1));
            out.push(linkTo(D, m, x.s, { id: nextId(), q: n, sn: sns })); used[x.s.id] = (used[x.s.id] || 0) + n;
            if (!fresh.length) break;
          }
        }
        if (rest.length) out.push(Object.assign({}, m, { id: nextId(), q: rest.length, sn: rest }));
        continue;
      }
      const pref = s => (m.pt && s.pt === m.pt ? 1 : 0);
      const cands = D.moves
        .filter(s => isSale(s) && s.sku === m.sku && s.q > 0 && !s.rev && !IDX.revOf[s.id] && s.ts <= m.ts)
        .map(s => ({ s, left: s.q - (used[s.id] || 0) })).filter(x => x.left > 1e-9)
        .sort((a, b) => pref(b.s) - pref(a.s) || b.s.ts - a.s.ts);
      let need = m.q;
      for (const x of cands) {
        if (need <= 1e-9) break;
        const take = Math.min(need, x.left);
        out.push(linkTo(D, m, x.s, { id: nextId(), q: take }));
        used[x.s.id] = (used[x.s.id] || 0) + take;
        need = Math.round((need - take) * 1e6) / 1e6;
      }
      if (need > 1e-9) out.push(Object.assign({}, m, { id: nextId(), q: need }));
    }
    return out;
  }
  /** Eski sürümlerin (v3 ve öncesi) kayıtlarını bir kez düzeltir: satış iadelerini satışlarına bağlar,
   *  iade ve iptallerin ciro etkisini satış gününe taşır. Kapatılmış dönemlere dokunmaz. Dönüş: düzeltilen kayıt sayısı. */
  function relinkLegacy(D) {
    const lockTs = D.cfg.lockTs || 0;
    const byId = {}, revOf = {}, used = {}, snSale = {}, sales = {};
    for (const m of D.moves) { byId[m.id] = m; if (m.rev) revOf[m.rev] = m.id; }
    let n = 0;
    for (const m of D.moves) {
      if (m.rev) {
        const o = byId[m.rev];
        if (o && m.fts == null && m.ts > lockTs) { const ft = finTs(o); if (ft !== m.ts && ft > lockTs && (isSale(o) || isSaleRet(o))) { m.fts = ft; n++; } }
        continue;
      }
      if (isSale(m) && m.q > 0 && !revOf[m.id]) {
        (sales[m.sku] || (sales[m.sku] = [])).push(m);
        for (const s of m.sn || []) snSale[m.sku + '|' + lc(normSn(s))] = m.id;
        continue;
      }
      if (!isSaleRet(m) || !(m.q > 0)) continue;
      if (revOf[m.id] && !m.os) continue;
      let sid = m.os || null;
      if (!sid && m.ts > lockTs) {
        if (m.sn && m.sn.length) {
          const ids = new Set(m.sn.map(s => snSale[m.sku + '|' + lc(normSn(s))] || null));
          if (ids.size === 1 && !ids.has(null)) sid = [...ids][0];
        } else {
          const pref = s => (m.pt && s.pt === m.pt ? 1 : 0);
          const c = (sales[m.sku] || []).filter(s => s.ts <= m.ts && s.q - (used[s.id] || 0) >= m.q - 1e-9)
            .sort((a, b) => pref(b) - pref(a) || b.ts - a.ts)[0];
          if (c) sid = c.id;
        }
        if (sid) { m.os = sid; const s = byId[sid]; if (s.ts > lockTs && s.ts < m.ts) m.fts = s.ts; n++; }
      }
      if (sid && !revOf[m.id]) used[sid] = (used[sid] || 0) + m.q;
      for (const s of m.sn || []) delete snSale[m.sku + '|' + lc(normSn(s))];
    }
    return n;
  }

  /* ---------------- Belgeler (fiş / sipariş) ---------------- */
  const DOC_KINDS = {
    sale: { l: 'Satış fişi', pre: 'SAT' },
    rcpt: { l: 'Mal kabul', pre: 'MKB' },
    sret: { l: 'Müşteri iadesi', pre: 'IAD' },
    po: { l: 'Satın alma siparişi', pre: 'SIP' }
  };
  function peekDocNo(D, kind) {
    const k = DOC_KINDS[kind].pre;
    return k + '-' + String((D.seq[k] || 0) + 1).padStart(6, '0');
  }
  function takeDocNo(D, kind) {
    const k = DOC_KINDS[kind].pre;
    D.seq[k] = (D.seq[k] || 0) + 1;
    return k + '-' + String(D.seq[k]).padStart(6, '0');
  }
  /** Belge satırlarından stok hareketleri üretir. Satır fiyatı: satış/iade için KDV dahil birim fiyat,
   *  mal kabul için KDV hariç birim maliyet (belge para biriminde). */
  function docMoves(D, doc) {
    const fx = doc.cur && doc.cur !== 'TRY' ? (doc.fx || rate(D, doc.cur)) : 1;
    return doc.lines.map(l => {
      const m = { id: uid(), ts: doc.ts, sku: l.sku, wh: doc.wh, q: l.q, doc: doc.id, rf: doc.no, by: doc.by };
      if (l.sn && l.sn.length) m.sn = l.sn.map(normSn);
      m.vat = l.vat != null ? l.vat : vatOf(D, l.sku);
      if (doc.cur && doc.cur !== 'TRY') { m.cur = doc.cur; m.fx = fx; }
      if (doc.kind === 'sale') { m.ty = 'out'; m.rs = SALE; m.up = r6(l.price * fx); }
      else if (doc.kind === 'sret') { m.ty = 'ret'; m.rs = 'Müşteri iadesi'; m.up = r6(l.price * fx); }
      else if (doc.kind === 'rcpt') { m.ty = 'in'; m.rs = 'Tedarikçiden mal kabul'; m.uc = r6(l.price * fx); }
      if (doc.party) m.pt = doc.party;
      return m;
    });
  }
  function docTotals(doc) {
    let gross = 0, net = 0, vat = 0, qty = 0;
    for (const l of doc.lines) {
      const line = l.q * l.price;
      qty += l.q;
      if (doc.kind === 'rcpt' || doc.kind === 'po') { net += line; vat += line * (l.vat || 0) / 100; gross += line * (1 + (l.vat || 0) / 100); }
      else { gross += line; const n = line / (1 + (l.vat || 0) / 100); net += n; vat += line - n; }
    }
    return { gross: r2(gross), net: r2(net), vat: r2(vat), qty };
  }
  /** Satın alma siparişinin satır bazında teslim durumu (bağlı mal kabul fişlerinden). */
  function poProgress(D, IDX, po) {
    const recv = {};
    for (const id in D.docs) {
      const d = D.docs[id];
      if (d.kind !== 'rcpt' || d.po !== po.id || d.status === 'void') continue;
      for (const l of d.lines) recv[l.sku] = (recv[l.sku] || 0) + l.q;
    }
    const lines = po.lines.map(l => ({ sku: l.sku, q: l.q, got: Math.min(l.q, recv[l.sku] || 0), open: Math.max(0, l.q - (recv[l.sku] || 0)), price: l.price, vat: l.vat }));
    const open = lines.reduce((s, l) => s + l.open, 0), got = lines.reduce((s, l) => s + l.got, 0);
    let status = po.status === 'cancelled' ? 'cancelled' : open <= 0 ? 'closed' : got > 0 ? 'partial' : 'open';
    return { lines, open, got, status };
  }
  const PO_ST = { open: 'Açık', partial: 'Kısmi teslim', closed: 'Tamamlandı', cancelled: 'İptal' };
  function openPoQty(D, IDX) {
    const o = {};
    for (const id in D.docs) {
      const d = D.docs[id]; if (d.kind !== 'po' || d.status === 'cancelled') continue;
      for (const l of poProgress(D, IDX, d).lines) if (l.open > 0) o[l.sku] = (o[l.sku] || 0) + l.open;
    }
    return o;
  }

  /* ---------------- Ciro / kâr ---------------- */
  /** Satış ya da satış iadesi hareketinin finansal etkisi (TL). est=true ise eski kayıt, güncel fiyatla tahmin. */
  function moveFin(D, IDX, m) {
    if (!isSale(m) && !isSaleRet(m)) return null;
    const sign = m.ty === 'out' ? 1 : -1;
    let up = m.up, est = false;
    if (up == null) { up = listPriceTRY(D, m.sku).sell; est = true; }
    const vat = m.vat != null ? m.vat : vatOf(D, m.sku);
    const gross = sign * m.q * up;
    const net = gross / (1 + vat / 100);
    const cogs = IDX.cogs[m.id] || 0;
    return { gross: r2(gross), net: r2(net), vat: r2(gross - net), cogs: r2(cogs), profit: r2(net - cogs), qty: sign * m.q, est };
  }
  function periodSum(D, IDX, fromTs, toTs, wh) {
    const o = { gross: 0, net: 0, cogs: 0, profit: 0, cnt: 0, est: false };
    for (const m of D.moves) {
      const t = finTs(m);
      if (t < fromTs || t > toTs) continue;
      if (wh && m.wh !== wh) continue;
      const f = moveFin(D, IDX, m); if (!f) continue;
      o.gross += f.gross; o.net += f.net; o.cogs += f.cogs; o.profit += f.profit; o.cnt += f.qty; if (f.est) o.est = true;
    }
    ['gross', 'net', 'cogs', 'profit'].forEach(k => { o[k] = r2(o[k]); });
    return o;
  }
  function revenueDaily(D, IDX, days, now, wh) {
    const base = new Date(now || Date.now()); base.setHours(0, 0, 0, 0);
    const keys = [], acc = {};
    for (let i = days - 1; i >= 0; i--) { const d = new Date(base); d.setDate(d.getDate() - i); const k = dayKey(d.getTime()); keys.push(k); acc[k] = { v: 0, p: 0 }; }
    const since = new Date(base); since.setDate(since.getDate() - days + 1);
    for (const m of D.moves) {
      if (finTs(m) < since.getTime()) continue;
      if (wh && m.wh !== wh) continue;
      const k = dayKey(finTs(m)); if (!acc[k]) continue;
      const f = moveFin(D, IDX, m); if (!f) continue;
      acc[k].v += f.gross; acc[k].p += f.profit;
    }
    return keys.map(k => ({ k, v: r2(acc[k].v), p: r2(acc[k].p) }));
  }
  function profitByMonth(D, IDX, months, now) {
    const out = [], idx = {};
    const d = new Date(now || Date.now());
    for (let i = months - 1; i >= 0; i--) {
      const k = ymKey(new Date(d.getFullYear(), d.getMonth() - i, 1).getTime());
      const r = { ym: k, gross: 0, net: 0, cogs: 0, profit: 0, qty: 0, est: false }; out.push(r); idx[k] = r;
    }
    for (const m of D.moves) {
      const r = idx[ymKey(finTs(m))]; if (!r) continue;
      const f = moveFin(D, IDX, m); if (!f) continue;
      r.gross += f.gross; r.net += f.net; r.cogs += f.cogs; r.profit += f.profit; r.qty += f.qty; if (f.est) r.est = true;
    }
    out.forEach(r => { ['gross', 'net', 'cogs', 'profit'].forEach(k => { r[k] = r2(r[k]); }); r.margin = r.net ? r2(r.profit / r.net * 100) : 0; });
    return out;
  }

  /** Bir aralıkta yapılan ama cirosu başka güne yazılan iade/iptaller (out*) ve
   *  cirosu bu aralığa yazılan ama sonradan yapılan iade/iptaller (in*). Günlük ekranlarda açıklama için. */
  function shiftedFin(D, IDX, fromTs, toTs) {
    const o = { retQty: 0, retGross: 0, voidQty: 0, voidGross: 0, laterRetQty: 0, laterRetGross: 0, laterVoidQty: 0, laterVoidGross: 0 };
    for (const m of D.moves) {
      if (m.fts == null) continue;
      const f = moveFin(D, IDX, m); if (!f) continue;
      const here = m.ts >= fromTs && m.ts <= toTs, fin = m.fts >= fromTs && m.fts <= toTs;
      if (here === fin) continue;
      const k = m.rev ? 'Void' : 'Ret';
      if (here) { o[k.toLowerCase() + 'Qty'] += Math.abs(f.qty); o[k.toLowerCase() + 'Gross'] += f.gross; }
      else { o['later' + k + 'Qty'] += Math.abs(f.qty); o['later' + k + 'Gross'] += f.gross; }
    }
    for (const k in o) o[k] = r2(o[k]);
    return o;
  }

  /** Satışı bu aya ait olduğu hâlde, ay kapatıldığı için başka aya yazılmış iade ve iptallerin toplamı.
   *  Kapanış rakamları değişmez; bu toplam, ayın "gerçek" sonucunu göstermek için ayrıca raporlanır. */
  function lateAdjustments(D, IDX, ym) {
    const o = { qty: 0, gross: 0, net: 0, profit: 0, cnt: 0 };
    for (const m of D.moves) {
      const orig = isSaleRet(m) && m.q > 0 && m.os ? IDX.byId[m.os] : (m.rev && IDX.byId[m.rev] && isSale(IDX.byId[m.rev]) ? IDX.byId[m.rev] : null);
      if (!orig || ymKey(orig.ts) !== ym || ymKey(finTs(m)) === ym) continue;
      if (isSaleRet(m) && IDX.revOf[m.id]) continue;          // iptal edilmiş iade sayılmaz
      const f = moveFin(D, IDX, m); if (!f) continue;
      o.qty += Math.abs(f.qty); o.gross += f.gross; o.net += f.net; o.profit += f.profit; o.cnt++;
    }
    ['gross', 'net', 'profit'].forEach(k => { o[k] = r2(o[k]); });
    return o;
  }

  /* ---------------- Analiz raporları ---------------- */
  function salesBySku(D, IDX, fromTs, toTs) {
    const o = {};
    for (const m of D.moves) {
      if (finTs(m) < fromTs || finTs(m) > toTs) continue;
      const f = moveFin(D, IDX, m); if (!f) continue;
      const x = o[m.sku] || (o[m.sku] = { qty: 0, net: 0, cogs: 0, profit: 0 });
      x.qty += f.qty; x.net += f.net; x.cogs += f.cogs; x.profit += f.profit;
    }
    return o;
  }
  /** ABC analizi: son N gündeki net ciroya göre A (%80), B (%15), C (%5 ve satışsız). */
  function abc(D, IDX, days, now) {
    now = now || Date.now();
    const sb = salesBySku(D, IDX, now - days * DAY, now);
    const rows = IDX.list.filter(it => it.active !== false).map(it => ({ it, net: r2((sb[it.sku] || {}).net || 0), qty: (sb[it.sku] || {}).qty || 0 }));
    rows.sort((a, b) => b.net - a.net);
    const total = rows.reduce((s, r) => s + Math.max(0, r.net), 0);
    let cum = 0, first = true;
    for (const r of rows) {
      cum += Math.max(0, r.net);
      const c = total ? cum / total : 1;
      r.share = total ? r2(Math.max(0, r.net) / total * 100) : 0;
      r.cum = total ? r2(c * 100) : 0;
      // Kümülatif pay %80'e kadar A, %95'e kadar B, kalanı C. En çok satan ürün her zaman A.
      r.cls = r.net <= 0 ? 'C' : (first || c <= 0.80001) ? 'A' : c <= 0.95001 ? 'B' : 'C';
      if (r.net > 0) first = false;
    }
    const sum = { A: { n: 0, net: 0 }, B: { n: 0, net: 0 }, C: { n: 0, net: 0 } };
    rows.forEach(r => { sum[r.cls].n++; sum[r.cls].net = r2(sum[r.cls].net + r.net); });
    return { rows, sum, total: r2(total) };
  }
  /** Stok yaşlandırma: eldeki miktarın en yeni girişlerden karşılandığı varsayımıyla (FIFO katmanları);
   *  seri takipli üründe her seri için gerçek giriş tarihi kullanılır. */
  const AGE_B = [[0, 30, '0–30 gün'], [31, 90, '31–90 gün'], [91, 180, '91–180 gün'], [181, 365, '181–365 gün'], [366, Infinity, '1 yıldan eski']];
  function aging(D, IDX, now) {
    now = now || Date.now();
    const rows = [];
    const entries = {};
    for (const m of D.moves) {
      if (m.rev || IDX.revOf[m.id]) continue;
      const pos = (m.ty === 'in' || m.ty === 'ret' || (m.ty === 'adj' && m.q > 0)) && m.q > 0;
      if (pos) (entries[m.sku] || (entries[m.sku] = [])).push(m);
    }
    for (const it of IDX.list) {
      if (it.active === false) continue;
      const q = IDX.tot[it.sku] || 0; if (q <= 0) continue;
      const avg = avgCost(IDX, it.sku);
      const layers = [];
      if (it.serial) {
        for (const r of Object.values(IDX.sn[it.sku] || {})) if (r.inStock) layers.push({ q: 1, age: Math.floor((now - r.since) / DAY) });
      } else {
        let need = q; const e = (entries[it.sku] || []).slice().reverse();
        for (const m of e) { if (need <= 0) break; const take = Math.min(need, m.q); layers.push({ q: take, age: Math.floor((now - m.ts) / DAY) }); need -= take; }
        if (need > 0) layers.push({ q: need, age: e.length ? Math.floor((now - e[e.length - 1].ts) / DAY) : 0 });
      }
      const b = AGE_B.map(() => 0);
      let wAge = 0;
      for (const l of layers) { const i = AGE_B.findIndex(x => l.age >= x[0] && l.age <= x[1]); b[i < 0 ? AGE_B.length - 1 : i] += l.q; wAge += l.q * l.age; }
      rows.push({ it, q, val: r2(q * avg), buckets: b, avgAge: Math.round(wAge / q), maxAge: layers.reduce((s, l) => Math.max(s, l.age), 0) });
    }
    rows.sort((a, b) => b.avgAge - a.avgAge);
    const tot = AGE_B.map((x, i) => ({ l: x[2], q: rows.reduce((s, r) => s + r.buckets[i], 0), v: r2(rows.reduce((s, r) => s + r.buckets[i] * avgCost(IDX, r.it.sku), 0)) }));
    return { rows, tot, buckets: AGE_B.map(x => x[2]) };
  }
  function deadStock(D, IDX, days, now) {
    now = now || Date.now();
    const lim = now - days * DAY, ref = s => Math.max(IDX.lastSale[s] || 0, IDX.lastIn[s] || IDX.firstIn[s] || 0);
    return IDX.list.filter(it => it.active !== false && (IDX.tot[it.sku] || 0) > 0 && ref(it.sku) < lim)
      .map(it => ({ it, q: IDX.tot[it.sku], val: r2(IDX.tot[it.sku] * avgCost(IDX, it.sku)), last: IDX.lastSale[it.sku] || 0, idle: ref(it.sku) ? Math.floor((now - ref(it.sku)) / DAY) : null }))
      .sort((a, b) => b.val - a.val);
  }
  /** Devir hızı: son N gündeki SMM / mevcut stok değeri (yıllığa çevrilmiş), ve kaç günlük stok olduğu. */
  function turnover(D, IDX, days, now) {
    now = now || Date.now();
    const sb = salesBySku(D, IDX, now - days * DAY, now);
    let tc = 0, tv = 0;
    const rows = IDX.list.filter(it => it.active !== false).map(it => {
      const c = Math.max(0, (sb[it.sku] || {}).cogs || 0), v = (IDX.cost[it.sku] || {}).val || 0;
      tc += c; tv += v;
      return { it, cogs: r2(c), val: r2(v), turns: v > 0 ? r2(c / v * 365 / days) : (c > 0 ? Infinity : 0), dos: c > 0 ? Math.round(v / (c / days)) : (v > 0 ? Infinity : 0) };
    }).filter(r => r.val > 0 || r.cogs > 0);
    rows.sort((a, b) => (b.dos === Infinity ? 1e9 : b.dos) - (a.dos === Infinity ? 1e9 : a.dos));
    return { rows, cogs: r2(tc), val: r2(tv), turns: tv > 0 ? r2(tc / tv * 365 / days) : 0, dos: tc > 0 ? Math.round(tv / (tc / days)) : null };
  }
  /** Yeniden sipariş noktası = günlük ort. satış × tedarik süresi + emniyet stoğu (min).
   *  Önerilen miktar = ROP + günlük satış × kapsama günü − (stok + yoldaki sipariş). */
  /** Satış hızının böleni: ürünün ilk girişinden bu yana geçen gün (en az 14, en çok win). */
  const rateDays = (IDX, sku, win, now) => IDX.firstIn[sku] ? Math.min(win, Math.max(14, Math.ceil((now - IDX.firstIn[sku]) / DAY))) : win;
  function reorder(D, IDX, now) {
    now = now || Date.now();
    const win = 90, sb = salesBySku(D, IDX, now - win * DAY, now), onPo = openPoQty(D, IDX);
    const cover = +D.cfg.coverDays || 30;
    const rows = [];
    for (const it of IDX.list) {
      if (it.active === false) continue;
      const daily = Math.max(0, ((sb[it.sku] || {}).qty || 0) / rateDays(IDX, it.sku, win, now));
      const lead = +it.lead || +D.cfg.leadDefault || 14;
      const safety = +it.min || 0;
      const rop = Math.ceil(daily * lead + safety);
      const stock = IDX.tot[it.sku] || 0, po = onPo[it.sku] || 0;
      const pos = stock + po;
      const sug = pos <= rop ? Math.max(0, Math.ceil(rop + daily * cover - pos)) : 0;
      if (sug > 0 || pos <= rop) rows.push({ it, daily: Math.round(daily * 100) / 100, lead, safety, rop, stock, po, sug, sup: it.sup || '' });
    }
    rows.sort((a, b) => (a.stock - a.rop) - (b.stock - b.rop));
    return rows;
  }

  /** Ay kadranı: bir ayın (ym = 'YYYY-AA') günlük ciro, kâr, adet ve satış (belge) sayısı.
   *  Gün, ciro raporlarıyla aynı kuralla belirlenir (finTs: satış iadesi bağlı satışın gününe yazılır).
   *  today: içinde bulunulan aysa bugünün günü, değilse null; elapsed: ortalamaya giren gün sayısı.
   *  prev: önceki ayın aynı dönemi (1.–elapsed. gün) cirosu; projection: bu hızla ay sonu cirosu (yalnızca içinde bulunulan ay). */
  function monthDaily(D, IDX, ym, now) {
    now = now || Date.now();
    const [y, mo] = ym.split('-').map(Number), len = new Date(y, mo, 0).getDate();
    const from = new Date(y, mo - 1, 1).getTime(), to = new Date(y, mo, 1).getTime() - 1;
    const nd = new Date(now), cur = nd.getFullYear() === y && nd.getMonth() === mo - 1;
    const future = from > now, today = cur ? nd.getDate() : null, elapsed = future ? 0 : cur ? today : len;
    const days = []; for (let d = 1; d <= len; d++) days.push({ d, k: dayKey(new Date(y, mo - 1, d, 12).getTime()), gross: 0, net: 0, profit: 0, qty: 0, tickets: 0, future: future || (cur && d > today) });
    const seen = {};
    for (const m of D.moves) {
      const t = finTs(m); if (t < from || t > to || t > now) continue;
      const f = moveFin(D, IDX, m); if (!f) continue;
      const r = days[new Date(t).getDate() - 1];
      r.gross += f.gross; r.net += f.net; r.profit += f.profit; r.qty += f.qty;
      if (isSale(m)) { const key = m.doc || m.id; if (!seen[key]) { seen[key] = 1; r.tickets++; } }
    }
    let total = 0, profit = 0, net = 0, best = null;
    for (const r of days) {
      r.gross = r2(r.gross); r.profit = r2(r.profit); total += r.gross; profit += r.profit; net += r.net;
      if (r.gross > 0 && (!best || r.gross > best.gross)) best = r;
    }
    total = r2(total); profit = r2(profit); net = r2(net);
    // Önceki ayın aynı dönemi: 1. günden elapsed. güne (önceki ay kısaysa ayın sonuna) kadar
    const pFrom = new Date(y, mo - 2, 1).getTime(), pLen = new Date(y, mo - 1, 0).getDate();
    const pTo = new Date(y, mo - 2, Math.min(Math.max(elapsed, 1), pLen) + 1).getTime() - 1;
    const prev = elapsed ? periodSum(D, IDX, pFrom, pTo).gross : 0;
    const avg = elapsed ? r2(total / elapsed) : 0;
    return { ym, len, days, total, net, profit, avg, best: best ? { d: best.d, gross: best.gross } : null, today, elapsed, prev,
      projection: cur ? r2(avg * len) : null };
  }
  /** Stok kapsamı: her aktif ürünün eldeki stoğu, son 90 günün satış hızıyla kaç gün yeter.
   *  days = Infinity → stokta var ama son 90 günde satılmadı; stoğu olmayan ürün listeye girmez.
   *  level: 'kritik' (tedarik süresinden önce biter), 'yakin' (2 tedarik süresi içinde), 'rahat'. */
  function coverage(D, IDX, now) {
    now = now || Date.now();
    const win = 90, sb = salesBySku(D, IDX, now - win * DAY, now), out = [];
    for (const it of IDX.list) {
      if (it.active === false) continue;
      const stock = IDX.tot[it.sku] || 0; if (stock <= 0) continue;
      const daily = Math.max(0, ((sb[it.sku] || {}).qty || 0) / rateDays(IDX, it.sku, win, now));
      const lead = +it.lead || +D.cfg.leadDefault || 14;
      const days = daily > 0 ? stock / daily : Infinity;
      const value = r2(stock * Math.max(0, avgCost(IDX, it.sku)));
      const level = days < lead ? 'kritik' : days < 2 * lead ? 'yakin' : 'rahat';
      out.push({ it, stock, daily: Math.round(daily * 100) / 100, days: days === Infinity ? Infinity : Math.round(days * 10) / 10, lead, value, level });
    }
    out.sort((a, b) => a.days - b.days || b.value - a.value);
    return out;
  }

  /* ---------------- Dönem kapama ---------------- */
  function firstOpenYm(D, now) {
    if (D.cfg.lockTs) return nextYm(ymKey(D.cfg.lockTs));
    if (D.moves.length) return ymKey(D.moves[0].ts);
    return ymKey(now || Date.now());
  }
  function canClose(D, ym, now) {
    const cur = ymKey(now || Date.now());
    if (ym >= cur) return 'İçinde bulunulan ay kapatılamaz; ay bittikten sonra kapatın.';
    if (ym !== firstOpenYm(D, now)) return 'Dönemler sırayla kapatılır. Önce ' + firstOpenYm(D, now) + ' kapatılmalı.';
    return null;
  }
  function periodSnapshot(D, IDX, ym) {
    const end = monthEnd(ym), start = monthStart(ym);
    const { cost } = replayCosts(D, end);
    let units = 0, value = 0;
    const lines = {};
    for (const sku in cost) { const c = cost[sku]; if (c.qty) { units += c.qty; value += c.val; lines[sku] = { q: c.qty, v: c.val }; } }
    const ps = periodSum(D, IDX, start, end);
    return { ym, end, units, value: r2(value), gross: ps.gross, net: ps.net, cogs: ps.cogs, profit: ps.profit, lines };
  }

  return {
    repair,
    VERSION, MAX_VER: VERSION + 1, DAY, TYPES, REASONS, SALE, RET_SALE, CURS, DOC_KINDS, PO_ST, AGE_B, MAIN_WH,
    r2, lc, uid, dayKey, ymKey, monthStart, monthEnd, nextYm, normSn, splitLabel,
    emptyD, migrate, returnedBySale, rate, listPriceTRY, vatOf, eff, isSale, isSaleRet, finTs, snTransitions,
    replayCosts, buildIndex, qtyAt, avgCost, serialsInStock, serialsGone,
    validateMoves, stampMove, makeStorno, linkSaleReturns, untrackedSales, needSn, serialIssues, serialFixMoves, relinkLegacy, shiftedFin, lateAdjustments,
    peekDocNo, takeDocNo, docMoves, docTotals, poProgress, openPoQty,
    moveFin, periodSum, revenueDaily, profitByMonth,
    salesBySku, abc, aging, deadStock, turnover, reorder, monthDaily, coverage,
    firstOpenYm, canClose, periodSnapshot
  };
});

