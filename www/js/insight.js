/* StokShizu — öngörü ve öneri motoru (internetsiz, saf fonksiyonlar).
 * Tarayıcıda window.SSInsight, Node testlerinde require ile çalışır. core.js'e (C) ve cari.js'e (K) dayanır.
 *
 *  forecast()  — ürün başına günlük satış hızı (yakın geçmiş daha ağır basan üstel ağırlık),
 *                haftanın gününe göre mevsimsellik, tahmini tükenme tarihi ve güven düzeyi.
 *  weekday()   — mağazanın haftalık satış profili (Pzt…Paz, ortalamaya göre katsayı).
 *  insights()  — önceliklendirilmiş kartlar: tükenecekler, zararına satış, düşük marj,
 *                olağandışı gün, fire artışı, hızlanan/yavaşlayan ürün, ölü stok, vadesi geçen alacak.
 * Hiçbiri veriyi değiştirmez. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SSInsight = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DAY = 864e5;
  const r1 = n => Math.round(n * 10) / 10, r2 = n => Math.round(n * 100) / 100;
  const startOfDay = ts => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const WD = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

  /** Son `days` günün günlük net satış adetleri: {sku: Float64Array(days)} (0 = en eski gün). */
  function dailyUnits(C, D, days, now) {
    const t0 = startOfDay(now) - (days - 1) * DAY, out = {};
    for (const m of D.moves) {
      const t = C.finTs(m);
      if (t < t0 || t > now) continue;
      const s = C.isSale(m) ? m.q : C.isSaleRet(m) ? -m.q : 0;
      if (!s) continue;
      const i = Math.floor((startOfDay(t) - t0) / DAY);
      if (i < 0 || i >= days) continue;
      (out[m.sku] || (out[m.sku] = new Float64Array(days)))[i] += s;
    }
    return out;
  }

  /** Mağazanın haftalık profili: son 12 haftanın gün bazında cirosuna göre katsayı (ortalama = 1). */
  function weekday(C, D, IDX, now) {
    now = now || Date.now();
    const days = 84, t0 = startOfDay(now) - (days - 1) * DAY;
    const sum = [0, 0, 0, 0, 0, 0, 0], cnt = [0, 0, 0, 0, 0, 0, 0];
    let first = Infinity;
    for (const m of D.moves) { if (C.isSale(m)) { first = Math.min(first, m.ts); } }
    for (let i = 0; i < days; i++) if (t0 + (i + 1) * DAY > first) cnt[new Date(t0 + i * DAY + 12 * 36e5).getDay()]++;
    for (const m of D.moves) {
      const t = C.finTs(m); if (t < t0 || t > now) continue;
      const f = C.moveFin(D, IDX, m); if (!f) continue;
      sum[new Date(t).getDay()] += f.gross;
    }
    const avgPer = sum.map((s, i) => cnt[i] ? s / cnt[i] : 0);
    const mean = avgPer.reduce((a, b) => a + b, 0) / 7;
    const enough = first < now - 21 * DAY && mean > 0;
    return { factor: avgPer.map(v => enough ? v / mean : 1), avg: avgPer.map(r2), enough, names: WD };
  }

  /** Ürün başına tahmin. halfLife: üstel ağırlığın yarı ömrü (gün). */
  function forecast(C, D, IDX, now, opt) {
    now = now || Date.now(); opt = opt || {};
    const days = opt.days || 56, half = opt.halfLife || 14;
    const du = dailyUnits(C, D, days, now), du60 = dailyUnits(C, D, 60, now), wk = weekday(C, D, IDX, now);
    const w = []; let wsum = 0;
    for (let i = 0; i < days; i++) { const x = Math.pow(0.5, (days - 1 - i) / half); w.push(x); wsum += x; }
    const out = {};
    for (const it of IDX.list) {
      if (it.active === false) continue;
      const arr = du[it.sku] || new Float64Array(days);
      // Ürünün ilk girişinden önceki günler hıza katılmaz (yeni ürün cezalandırılmasın).
      const firstIn = IDX.lastIn[it.sku] != null ? firstEntry(D, it.sku) : null;
      const from = firstIn ? Math.max(0, Math.floor((startOfDay(firstIn) - (startOfDay(now) - (days - 1) * DAY)) / DAY)) : 0;
      let s = 0, ws = 0, sold = 0, active = 0;
      for (let i = from; i < days; i++) { s += w[i] * Math.max(0, arr[i]); ws += w[i]; sold += arr[i]; if (arr[i] > 0) active++; }
      const rate = ws ? s / ws : 0;              // adet / gün
      const stock = IDX.tot[it.sku] || 0, span = days - from;
      // Tükenme: bugünden itibaren gün gün, haftanın günü katsayısıyla tüket.
      let left = null, date = null;
      if (rate > 0 && stock > 0) {
        let rem = stock, d = 0; const base = startOfDay(now);
        while (rem > 0 && d < 730) { const f = wk.enough ? wk.factor[new Date(base + d * DAY + 12 * 36e5).getDay()] : 1; rem -= rate * (f || 0.0001); d++; }
        left = d; date = base + d * DAY;
      } else if (stock <= 0) { left = 0; date = startOfDay(now); }
      // Güven: kaç gün satış görüldü ve ne kadar süredir izleniyor.
      const conf = span < 14 || active < 3 ? 'düşük' : active < 10 ? 'orta' : 'yüksek';
      const a60 = du60[it.sku] || new Float64Array(60), last30 = sum(a60, 30, 60), prev30 = sum(a60, 0, 30);
      out[it.sku] = { rate: r2(rate), left, date, conf, sold30: r1(last30), prev30: r1(prev30), stock, series: Array.from(arr.slice(-28)) };
    }
    return { items: out, weekday: wk };
  }
  function firstEntry(D, sku) { for (const m of D.moves) if (m.sku === sku && (m.ty === 'in' || m.ty === 'adj' || m.ty === 'ret') && m.q > 0) return m.ts; return null; }
  const sum = (a, i, j) => { let s = 0; for (let k = Math.max(0, i); k < j; k++) s += a[k]; return s; };

  /** Önceliklendirilmiş öngörü kartları. K (cari.js) verilirse vadesi geçen alacaklar da eklenir. */
  function insights(C, D, IDX, now, K) {
    now = now || Date.now();
    const cards = [], fc = forecast(C, D, IDX, now), name = it => it.model + ([it.renk, it.beden].filter(Boolean).length ? ' — ' + [it.renk, it.beden].filter(Boolean).join(' · ') : '');
    const add = (lvl, key, title, text, act, extra) => cards.push(Object.assign({ lvl, key, title, text, act: act || null }, extra || {}));
    const LV = { kritik: 0, uyari: 1, firsat: 2, bilgi: 3, iyi: 4 };
    // 1) Tükenecekler: tedarik süresinden önce bitecek ürünler
    const soon = [];
    for (const it of IDX.list) {
      const f = fc.items[it.sku]; if (!f || f.rate <= 0 || f.stock <= 0) continue;
      const lead = +it.lead || +D.cfg.leadDefault || 14;
      if (f.left <= lead) soon.push({ it, f, lead });
    }
    soon.sort((a, b) => (a.f.conf === 'düşük') - (b.f.conf === 'düşük') || a.f.left - b.f.left);
    for (const x of soon.slice(0, 6)) {
      const few = x.f.conf === 'düşük';   // bir iki satış ya da iki haftadan kısa geçmiş: acil denmez
      if (few) add('bilgi', 'stockout:' + x.it.sku, name(x.it) + ' azalıyor olabilir',
        'Stokta ' + fmt(x.f.stock) + ' var. Bu hızla ' + x.f.left + ' gün yeter; ama henüz az satış var, tahmin kesin değil.',
        { a: 'open', v: x.it.sku, l: 'Ürünü aç' }, { sku: x.it.sku, days: x.f.left });
      else add(x.f.left <= Math.max(3, x.lead / 2) ? 'kritik' : 'uyari', 'stockout:' + x.it.sku, name(x.it) + ' ' + x.f.left + ' gün içinde tükenebilir',
        'Günde ortalama ' + fmt(x.f.rate) + ' adet satılıyor, stokta ' + fmt(x.f.stock) + ' var. Tedarik süresi ' + x.lead + ' gün; şimdi sipariş verilmezse raf boş kalır. (Tahmin güveni: ' + x.f.conf + ')',
        { a: 'open', v: x.it.sku, l: 'Ürünü aç' }, { sku: x.it.sku, days: x.f.left });
    }
    // 2) Zararına satış (son 30 gün): satış fiyatı KDV hariç < o anki maliyet
    const loss = {};
    for (const m of D.moves) {
      if (!C.isSale(m) || m.ts < now - 30 * DAY || IDX.revOf[m.id]) continue;
      const f = C.moveFin(D, IDX, m); if (!f || f.profit >= 0) continue;
      const x = loss[m.sku] || (loss[m.sku] = { q: 0, p: 0 }); x.q += m.q; x.p += f.profit;
    }
    Object.keys(loss).sort((a, b) => loss[a].p - loss[b].p).slice(0, 4).forEach(sku => {
      const it = D.items[sku]; if (!it) return;
      add('kritik', 'loss:' + sku, name(it) + ' zararına satılmış', 'Son 30 günde ' + fmt(loss[sku].q) + ' adet maliyetin altında satıldı; toplam zarar ' + money(-loss[sku].p) + '. Satış fiyatını ya da verilen indirimleri kontrol edin.', { a: 'open', v: sku, l: 'Ürünü aç' }, { sku });
    });
    // 3) Liste fiyatı maliyetin altında ya da marj çok düşük (%10 altı) — stoğu olan ürünler
    for (const it of IDX.list) {
      if (it.active === false || (IDX.tot[it.sku] || 0) <= 0) continue;
      const lp = C.listPriceTRY(D, it.sku); if (!lp.ok || !lp.sell) continue;
      const net = lp.sell / (1 + C.vatOf(D, it.sku) / 100), cost = C.avgCost(IDX, it.sku); if (!cost) continue;
      const mg = (net - cost) / net;
      if (mg < 0) add('kritik', 'price:' + it.sku, name(it) + ': satış fiyatı maliyetin altında', 'KDV hariç satış fiyatı ' + money(net) + ', ortalama maliyet ' + money(cost) + '. Her satışta ' + money(cost - net) + ' zarar edilir.', { a: 'edit', v: it.sku, l: 'Fiyatı düzenle' }, { sku: it.sku });
      else if (mg < 0.1 && (fc.items[it.sku] || {}).rate > 0.2) add('firsat', 'margin:' + it.sku, name(it) + ': çok satıyor ama marjı %' + Math.round(mg * 100),
        'Talep güçlü (günde ' + fmt(fc.items[it.sku].rate) + ' adet). Fiyatı %5 artırmak ürün başına yaklaşık ' + money(net * 0.05) + ' ek kâr demek.', { a: 'edit', v: it.sku, l: 'Fiyatı düzenle' }, { sku: it.sku });
    }
    // 4) Hızlanan / yavaşlayan ürünler (son 30 gün ↔ önceki 30 gün, en az 5 adet fark)
    const moversUp = [], moversDown = [];
    for (const it of IDX.list) {
      const f = fc.items[it.sku]; if (!f) continue;
      const d = f.sold30 - f.prev30;
      if (f.prev30 >= 3 && d >= 5 && f.sold30 >= f.prev30 * 1.5) moversUp.push({ it, f });
      if (f.prev30 >= 6 && f.sold30 <= f.prev30 * 0.4) moversDown.push({ it, f });
    }
    moversUp.sort((a, b) => (b.f.sold30 / b.f.prev30) - (a.f.sold30 / a.f.prev30)).slice(0, 3).forEach(x => add('firsat', 'up:' + x.it.sku, name(x.it) + ' hızlanıyor',
      'Son 30 günde ' + fmt(x.f.sold30) + ' adet (önceki 30 gün ' + fmt(x.f.prev30) + '). Stok ve sipariş miktarını yükseltmeyi düşünün.', { a: 'open', v: x.it.sku, l: 'Ürünü aç' }, { sku: x.it.sku }));
    moversDown.sort((a, b) => (a.f.sold30 / a.f.prev30) - (b.f.sold30 / b.f.prev30)).slice(0, 3).forEach(x => add('uyari', 'down:' + x.it.sku, name(x.it) + ' yavaşladı',
      'Son 30 günde ' + fmt(x.f.sold30) + ' adet (önceki 30 gün ' + fmt(x.f.prev30) + '). Raf yeri, fiyat ya da rakip kontrolü gerekebilir.', { a: 'open', v: x.it.sku, l: 'Ürünü aç' }, { sku: x.it.sku }));
    // 5) Olağandışı gün: dünkü ciro, aynı haftanın günü ortalamasından çok farklı
    const t0 = startOfDay(now), yest = C.periodSum(D, IDX, t0 - DAY, t0 - 1), wd = new Date(t0 - DAY + 12 * 36e5).getDay();
    const hist = [];
    for (let k = 1; k <= 8; k++) { const s = t0 - DAY - k * 7 * DAY; hist.push(C.periodSum(D, IDX, s, s + DAY - 1).gross); }   // aynı haftanın günü, önceki 8 hafta
    const vals = hist.filter(v => v > 0);
    if (vals.length >= 4) {
      const mu = vals.reduce((a, b) => a + b, 0) / vals.length, sd = Math.sqrt(vals.reduce((a, b) => a + (b - mu) * (b - mu), 0) / vals.length) || mu * 0.2;
      const z = (yest.gross - mu) / sd;
      if (z <= -2) add('uyari', 'day:low', 'Dün (' + WD[wd] + ') satışlar olağandışı düşüktü', 'Dünkü ciro ' + money(yest.gross) + '; son haftalardaki ' + WD[wd] + ' ortalaması ' + money(mu) + '. Kasa kaydı unutulmuş olabilir mi?', { a: 'gorep', v: 'ledger', l: 'Günlük defter' });
      else if (z >= 2) add('iyi', 'day:high', 'Dün (' + WD[wd] + ') satışlar olağanüstü iyiydi', 'Dünkü ciro ' + money(yest.gross) + '; ' + WD[wd] + ' ortalaması ' + money(mu) + '. Neyin işe yaradığını not edin.', { a: 'gorep', v: 'ledger', l: 'Günlük defter' });
    }
    // 6) Fire / kayıp artışı (son 30 gün ↔ önceki 60 günün aylık ortalaması)
    let fire30 = 0, fire60 = 0;
    for (const m of D.moves) {
      if (m.ty !== 'out' || m.rs !== 'Fire / kayıp / hasar' || m.rev || IDX.revOf[m.id]) continue;
      const v = m.q * (IDX.unit[m.id] || 0);
      if (m.ts >= now - 30 * DAY) fire30 += v; else if (m.ts >= now - 90 * DAY) fire60 += v;
    }
    if (fire30 > 0 && fire30 > Math.max(200, (fire60 / 2) * 1.8)) add('uyari', 'fire', 'Fire ve kayıplar arttı', 'Son 30 günde ' + money(fire30) + ' değerinde fire/kayıp girildi (önceki aylık ortalama ' + money(fire60 / 2) + ').', { a: 'gorep', v: 'hist', l: 'Hareket geçmişi' });
    // 7) Sayım farkları (son 30 gün)
    let adjLoss = 0, adjN = 0;
    for (const m of D.moves) if (m.ty === 'adj' && m.q < 0 && m.ts >= now - 30 * DAY && !m.rev) { adjLoss += -m.q * (IDX.unit[m.id] || 0); adjN++; }
    if (adjLoss > 500) add('uyari', 'adj', 'Sayımda ' + money(adjLoss) + ' eksik çıktı', adjN + ' sayım düzeltmesinde stok eksik bulundu. Kayıt dışı çıkış ya da hırsızlık olup olmadığını kontrol edin.', { a: 'gorep', v: 'hist', l: 'Hareket geçmişi' });
    // 8) Ölü stok
    const dead = C.deadStock(D, IDX, +D.cfg.deadDays || 180, now);
    if (dead.length) { const v = dead.reduce((s, r) => s + r.val, 0); if (v > 0) add('firsat', 'dead', dead.length + ' üründe ' + money(v) + ' sermaye bekliyor', (+D.cfg.deadDays || 180) + ' gündür satılmayan stok. İndirim, paket kampanya ya da tedarikçiye iade değerlendirilebilir.', { a: 'gorep', v: 'dead', l: 'Ölü stok raporu' }); }
    // 9) Vadesi geçen alacaklar
    if (K) {
      const s = K.summary(D, now);
      if (s.overdue > 0) add(s.overdue > 5000 ? 'kritik' : 'uyari', 'overdue', 'Vadesi geçen alacak: ' + money(s.overdue), s.nOver + ' müşterinin ödemesi gecikmede. Cari ekranından hatırlatma mesajı gönderebilirsiniz.', { a: 'tab', v: 'cari', l: 'Cari' });
      // Ödeme planı: geciken ve önümüzdeki 7 gün içindeki taksitler
      if (K.planSummary) {
        const ps = K.planSummary(D, now), late = ps.list.filter(p => p.st === 'gecikti'), near = ps.list.filter(p => p.st === 'yakin');
        const pn = id => (D.parties[id] || {}).name || 'Cari';
        if (late.length) add('kritik', 'planLate', late.length + ' taksit gecikti: ' + money(ps.late), late.slice(0, 3).map(p => pn(p.party) + ' ' + money(p.amt) + ' (' + p.late + ' gün)').join(' · ') + '. Ödediyseniz panelde “Öde” ile kaydedin.', { a: 'planpay', v: late[0].id, l: 'İlk taksidi öde' });
        if (near.length) { const t = near.reduce((a, p) => a + p.amt, 0), n0 = near[0];
          add('uyari', 'planNear', 'Bu hafta ' + near.length + ' taksit var: ' + money(t), pn(n0.party) + ' ' + money(n0.amt) + ' · ' + (n0.days === 0 ? 'bugün' : n0.days === 1 ? 'yarın' : n0.days + ' gün sonra') + (near.length > 1 ? ' ve ' + (near.length - 1) + ' taksit daha' : '') + '.', { a: 'planpay', v: n0.id, l: 'Öde' }); }
      }
      if (s.overduePay > 0) add('uyari', 'overduePay', 'Vadesi geçen borcunuz: ' + money(s.overduePay), 'Tedarikçilere vadesi geçmiş ödeme var; ilişkiyi korumak için planlayın.', { a: 'tab', v: 'cari', l: 'Cari' });
    }
    // 10) Haftalık profil ipucu
    if (fc.weekday.enough) {
      const f = fc.weekday.factor, hi = f.indexOf(Math.max(...f)), lo = f.indexOf(Math.min(...f.filter(x => x > 0)));
      if (f[hi] > 1.25) add('bilgi', 'weekday', 'En yoğun gününüz ' + WD[hi], WD[hi] + ' günleri ortalamanın %' + Math.round((f[hi] - 1) * 100) + ' üstünde satıyorsunuz' + (lo >= 0 && f[lo] < 0.8 ? '; en sakin gün ' + WD[lo] + ' (%' + Math.round((1 - f[lo]) * 100) + ' altında). Mal kabul ve sayımı sakin güne, kampanyayı yoğun güne koyun.' : '.'), { a: 'gorep', v: 'insight', l: 'Öngörüler' });
    }
    cards.sort((a, b) => LV[a.lvl] - LV[b.lvl]);
    if (!cards.length) add('iyi', 'allgood', 'Her şey yolunda görünüyor', 'Tükenmek üzere ürün, zararına satış, vadesi geçen alacak ya da olağandışı bir hareket yok.', null);
    return { cards, forecast: fc };
  }
  const fmt = n => (Math.round(n * 10) / 10).toLocaleString('tr-TR');
  const money = n => new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 }).format(n);

  return { forecast, weekday, insights, dailyUnits, WD };
});

