// Stok ve maliyet: elle hesaplanmış örnekler ve rastgele işlem dizilerinde bozulmaması gereken kurallar.
'use strict';
const { assert, test, dukkan, t, C, SAAT, GUN } = require('./yardimci/dukkan.js');

test('ağırlıklı ortalama: 10×100 + 10×200, 4 adet 360 TL satış', () => {
  const s = dukkan().urun('A', 100, 360); s.belge('rcpt', [['A', 10, 100]]); s.ileri(); s.belge('rcpt', [['A', 10, 200]]); s.ileri();
  const d = s.belge('sale', [['A', 4, 360]]);
  assert.deepEqual(s.kar(d), { gross: 1440, cogs: 600, profit: 600 });      // net 1200 − maliyet 4×150
  assert.deepEqual(s.maliyet('A'), { qty: 16, val: 2400 });
});
test('ilk stok sayımla girilirse maliyet liste alış fiyatıdır, 0 değil', () => {
  const s = dukkan().urun('A', 1000, 2400); assert.equal(s.yaz({ ty: 'adj', sku: 'A', q: 4, rs: 'Periyodik sayım' }), null); s.ileri();
  assert.deepEqual(s.maliyet('A'), { qty: 4, val: 4000 });
  assert.deepEqual(s.kar(s.belge('sale', [['A', 1, 2400]])), { gross: 2400, cogs: 1000, profit: 1000 });
});
test('yanlış fiyatlı mal kabul satıştan sonra iptal edilince hiç olmamış gibi hesaplanır', () => {
  const s = dukkan().urun('B', 500, 1200); s.belge('rcpt', [['B', 4, 500]]); s.ileri(); const kotu = s.belge('rcpt', [['B', 4, 5000]]); s.ileri(); const sat = s.belge('sale', [['B', 1, 1200]]); s.ileri();
  assert.equal(s.iptal(kotu), null);
  assert.deepEqual(s.maliyet('B'), { qty: 3, val: 1500 }); assert.deepEqual(s.kar(sat), { gross: 1200, cogs: 500, profit: 500 });
});
test('malı satılmış mal kabul iptal edilemez', () => {
  const s = dukkan().urun('B', 500, 1200), g = s.belge('rcpt', [['B', 2, 500]]); s.ileri(); s.belge('sale', [['B', 1, 1200]]); s.ileri();
  assert.match(s.iptal(g), /Yetersiz stok/); assert.equal(s.stok('B'), 1);
});
test('liste fiyatı değişince geçmiş kâr değişmez', () => {
  const s = dukkan().urun('A', 100, 240); s.belge('rcpt', [['A', 5, 100]]); s.ileri(); const d = s.belge('sale', [['A', 2, 240]]), once = s.kar(d);
  s.D.prices.A = { buy: 900, sell: 5000, cur: 'TRY' }; s.yenile(); assert.deepEqual(s.kar(d), once); assert.equal(once.profit, 200);
});
test('mal girmeden önceki tarihe satış yazılamaz (seri takipli ve takipsiz)', () => {
  for (const serial of [false, true]) {
    const s = dukkan().urun('W', 100, 240, { serial }); s.belge('rcpt', [['W', 1, 100, serial ? ['X9'] : undefined]]); s.ileri();
    assert.match(s.belge('sale', [['W', 1, 240, serial ? ['X9'] : undefined]], { ts: s.now - 2 * GUN }).err, /stok yoktu/); assert.equal(s.stok('W'), 1);
  }
});
test('seri kuralları: çift giriş, stokta olmayan, eksik ve yinelenen seri', () => {
  const s = dukkan().urun('W', 100, 240, { serial: true }).urun('N', 1, 2); assert.ok(!s.belge('rcpt', [['W', 2, 100, ['a', 'b']]]).err); s.ileri();
  assert.match(s.belge('rcpt', [['W', 1, 100, ['A']]]).err, /zaten stokta/);
  assert.match(s.belge('sale', [['W', 1, 240, ['z']]]).err, /stokta değil/);
  assert.match(s.belge('sale', [['W', 2, 240, ['a']]]).err, /2 seri no gerekli/);
  assert.match(s.belge('rcpt', [['W', 2, 100, ['c', 'C']]]).err, /tekrar/);
  assert.match(s.belge('sret', [['W', 1, 240, ['hiç']]]).err, /çıkmış görünmüyor/);
  assert.match(s.belge('rcpt', [['N', 1, 1, ['q']]]).err, /seri takipli değil/);
  assert.deepEqual(C.serialsInStock(s.I, 'W'), ['a', 'b']);
});
test('geçersiz hareketler: sıfır, eksi, ileri tarih, yetersiz stok, pasif ürün', () => {
  const s = dukkan().urun('A', 1, 2), m = x => s.yaz(Object.assign({ ty: 'in', sku: 'A', q: 1, rs: 'Diğer' }, x));
  assert.match(m({ q: 0 }), /sıfır/); assert.match(m({ q: -1 }), /eksi/); assert.match(m({ q: NaN }), /sıfır/); assert.match(m({ ts: s.now + GUN }), /İleri tarihli/);
  assert.match(m({ ty: 'out', q: 1 }), /Yetersiz/); assert.match(m({ sku: 'yok' }), /bulunamadı/);
  s.D.items.A.active = false; assert.match(m({}), /pasif/); assert.equal(s.D.moves.length, 0);
});
test('aynı fişte aynı ürünün iki satırı birlikte denetlenir', () => {
  const s = dukkan().urun('A', 1, 2); s.belge('rcpt', [['A', 3, 1]]); s.ileri();
  assert.match(s.belge('sale', [['A', 2, 2], ['A', 2, 2]]).err, /^2\. satır: Yetersiz/); assert.equal(s.stok('A'), 3);
});
test('iade: çıktığı maliyetle döner, ciro satışın gününden düşer', () => {
  const s = dukkan(t(2026, 11, 20, 10)).urun('A', 100, 240); s.belge('rcpt', [['A', 5, 100]]); s.ileri(); const d = s.belge('sale', [['A', 3, 240]]);
  s.now = t(2026, 12, 2, 10); s.yenile(); s.belge('rcpt', [['A', 2, 400]]); s.ileri(); const r = s.belge('sret', [['A', 1, 240]]);
  const m = s.D.moves.find(x => x.doc === r.id); assert.equal(s.I.byId[m.os].doc, d.id);
  assert.deepEqual(s.maliyet('A'), { qty: 5, val: 1100 });                  // 2×100 + 2×400 + iade 1×100
  assert.equal(s.toplam(t(2026, 11, 1), t(2026, 12, 1) - 1).gross, 480); assert.equal(s.toplam(t(2026, 12, 1)).gross, 0);
});
test('iadesi olan satış iptal edilemez; iade iptal edilince edilir', () => {
  const s = dukkan().urun('A', 100, 240); s.belge('rcpt', [['A', 2, 100]]); s.ileri(); const d = s.belge('sale', [['A', 2, 240]]); s.ileri(); const r = s.belge('sret', [['A', 1, 240]]); s.ileri();
  assert.match(s.iptal(d), /iade alınmış/); assert.equal(s.iptal(r), null); s.ileri(); assert.equal(s.iptal(d), null);
  assert.equal(s.stok('A'), 2); assert.deepEqual([s.toplam().gross, s.toplam().profit], [0, 0]);
  s.ileri(); assert.match(C.makeStorno(s.D, s.I, s.D.moves.find(m => m.doc === d.id && !m.rev).id, { now: s.now }).err, /zaten iptal/);
});
test('müşterinin iadesi kendi satışına bağlanır; fazlası bağlantısız kalır', () => {
  const s = dukkan().urun('F', 100, 240).kisi('x', 'cus').kisi('y', 'cus'); s.belge('rcpt', [['F', 4, 100]]); s.ileri(); s.belge('sale', [['F', 1, 200]], { party: 'x' }); s.ileri(); s.belge('sale', [['F', 1, 240]], { party: 'y' }); s.ileri();
  const r = s.belge('sret', [['F', 1, 200]], { party: 'x' }), m = s.D.moves.filter(q => q.doc === r.id); assert.deepEqual(m.map(q => s.I.byId[q.os].pt), ['x']);
  s.ileri(); const f = s.belge('sret', [['F', 3, 240]], { party: 'y' }), ms = s.D.moves.filter(q => q.doc === f.id);
  assert.equal(ms.reduce((a, q) => a + q.q, 0), 3); assert.deepEqual(ms.map(q => [q.q, q.os ? s.I.byId[q.os].pt : null]), [[1, 'y'], [2, null]]);
});
test('seri: sat–iade–sat–iade zincirinde eski iade iptali reddedilir ya da doğru satışa bağlanır', () => {
  const s = dukkan().urun('U', 100, 240, { serial: true }); s.belge('rcpt', [['U', 1, 100, ['z']]]); s.ileri(); s.belge('sale', [['U', 1, 240, ['z']]]); s.ileri(); const i1 = s.belge('sret', [['U', 1, 240, ['z']]]); s.ileri(); s.belge('sale', [['U', 1, 300, ['z']]]); s.ileri(); s.belge('sret', [['U', 1, 300, ['z']]]); s.ileri();
  assert.equal(s.iptal(i1), null); s.ileri(); const y = s.belge('sret', [['U', 1, 240, ['z']]]); assert.ok(!y.err, y.err);
  assert.equal(s.I.byId[s.D.moves.find(m => m.doc === y.id).os].up, 240);
});
test('kesirli miktar artık bırakmaz: 0,3 − 0,1 − 0,2 = 0', () => {
  const s = dukkan().urun('V', 1000, 2400); s.belge('rcpt', [['V', 0.3, 1000]]); s.ileri(); s.belge('sale', [['V', 0.1, 2400]]); s.ileri(); assert.ok(!s.belge('sale', [['V', 0.2, 2400]]).err);
  assert.equal(s.stok('V'), 0); assert.equal(s.I.neg.length, 0); assert.equal(s.maliyet('V').val, 0);
});
test('kapalı dönem: kayıt girmez, kapanan ayın rakamı sonraki iadeyle değişmez', () => {
  const s = dukkan(t(2026, 10, 5, 10)).urun('A', 100, 240); s.belge('rcpt', [['A', 5, 100]]); s.ileri(); s.belge('sale', [['A', 2, 240]]);
  s.now = t(2026, 12, 3, 10); s.yenile();
  assert.match(C.canClose(s.D, '2026-12', s.now), /İçinde bulunulan/); assert.match(C.canClose(s.D, '2026-11', s.now), /Önce 2026-10/); assert.equal(C.canClose(s.D, '2026-10', s.now), null);
  const k = C.periodSnapshot(s.D, s.I, '2026-10'); assert.deepEqual([k.units, k.value, k.gross, k.net, k.cogs, k.profit], [3, 300, 480, 400, 200, 200]);
  s.D.cfg.lockTs = C.monthEnd('2026-10'); assert.equal(C.firstOpenYm(s.D, s.now), '2026-11');
  assert.match(s.yaz({ ty: 'in', sku: 'A', q: 1, rs: 'Diğer', ts: t(2026, 10, 20, 9) }), /kapatılmış/);
  assert.ok(!s.belge('sret', [['A', 1, 240]]).err);
  assert.equal(C.periodSnapshot(s.D, s.I, '2026-10').gross, 480); assert.equal(s.toplam(t(2026, 12, 1)).gross, -240);
  assert.deepEqual([C.lateAdjustments(s.D, s.I, '2026-10').gross, C.lateAdjustments(s.D, s.I, '2026-10').qty], [-240, 1]);
});

/* Rastgele diziler: tohum sabit, sonuç her çalıştırmada aynı. Her adımdan sonra bütün kurallar yeniden denetlenir. */
function rastgele(tohum) { let x = tohum >>> 0; const R = () => { x = (x + 0x6D2B79F5) >>> 0; let y = Math.imul(x ^ x >>> 15, 1 | x); y = y + Math.imul(y ^ y >>> 7, 61 | y) ^ y; return ((y ^ y >>> 14) >>> 0) / 4294967296; }; return { R, i: n => Math.floor(R() * n) }; }
function dizi(tohum, gecmis, kesirli) {
  const { R, i } = rastgele(tohum), s = dukkan(t(2026, 9, 1, 12)).urun('A', 100, 240).urun('S', 100, 240, { serial: true }); let sira = 0, kabul = 0; const T0 = s.now, gunluk = [];
  for (let a = 0, n = 6 + i(16); a < n; a++) {
    s.ileri(SAAT * (1 + i(30)));
    const sku = R() < .5 ? 'A' : 'S', seri = sku === 'S', q = seri ? 1 + i(3) : kesirli ? (1 + i(30)) / 10 : 1 + i(8), sec = (l, k) => l.slice().sort(() => R() - .5).slice(0, k), yeni = k => Array.from({ length: k }, () => 'SN' + (++sira));
    const m = { sku, q, ts: gecmis && R() < .3 ? Math.max(T0, s.now - i(96) * SAAT) : s.now }, tur = i(7); let list = [m];
    if (tur < 2) { Object.assign(m, { ty: 'in', rs: 'Tedarikçiden mal kabul', uc: 50 + i(300) }); if (seri) m.sn = yeni(q); }
    else if (tur < 4) { Object.assign(m, { ty: 'out', rs: R() < .8 ? 'Satış' : 'Fire / kayıp / hasar' }); if (seri) m.sn = sec(C.serialsInStock(s.I, 'S'), q); }
    else if (tur === 4) { Object.assign(m, { ty: 'ret', rs: 'Müşteri iadesi', id: C.uid() }); if (seri) { m.sn = sec(C.serialsGone(s.I, 'S'), q); m.q = m.sn.length; } if (!m.q) continue; list = C.linkSaleReturns(s.D, s.I, [m]); assert.ok(Math.abs(list.reduce((t0, x) => t0 + x.q, 0) - m.q) < 1e-6, 'iade bölünürken adet değişti'); }
    else if (tur === 5) { const eksi = R() < .5; Object.assign(m, { ty: 'adj', rs: 'Periyodik sayım' }); if (seri) m.sn = eksi ? sec(C.serialsInStock(s.I, 'S'), q) : yeni(q); if (seri) m.q = m.sn.length; if (eksi) m.q = -m.q; }
    else { const v = s.D.moves.filter(x => !x.rev && !s.I.revOf[x.id]); if (!v.length) continue; const r = C.makeStorno(s.D, s.I, v[i(v.length)].id, { now: s.now }); if (r.err) continue; list = [r.move]; }
    if (seri && m.sn) m.q = Math.sign(m.q || 1) * m.sn.length;
    gunluk.push(list.map(x => [x.ty, x.sku, x.q, x.rev ? 'ters' : ''].join(' ')).join(' + ')); if (s.yaz(list)) { gunluk.pop(); continue; }
    kabul++; denetle(s, tohum + ': ' + gunluk.join(' | '));
  }
  return kabul;
}
function denetle(s, iz) {
  const top = { A: 0, S: 0 }, bagli = {};
  for (const m of s.D.moves) {
    top[m.sku] += (m.ty === 'out' ? -1 : 1) * m.q; assert.ok(top[m.sku] > -1e-6, 'geçmişte eksi stok — ' + iz);
    if (m.os && !m.rev && !s.I.revOf[m.id]) bagli[m.os] = (bagli[m.os] || 0) + m.q;
  }
  for (const sku of ['A', 'S']) {
    const c = s.I.cost[sku]; if (!c) continue;
    assert.ok(Math.abs(top[sku] - (s.I.tot[sku] || 0)) < 1e-6 && Math.abs(c.qty - top[sku]) < 1e-6, 'stok toplamı tutmuyor — ' + iz);
    const uc = s.D.moves.filter(m => m.sku === sku && m.uc != null).map(m => m.uc).concat(100);
    const iadeIptal = s.D.moves.some(m => m.sku === sku && m.ty === 'ret' && m.rev);   // aşağıdaki bilinen hata
    if (c.qty > 0 && !iadeIptal) assert.ok(c.avg >= Math.min(...uc) - .02 && c.avg <= Math.max(...uc) + .02, 'ortalama maliyet görülen maliyetlerin dışında: ' + c.avg + ' — ' + iz);
    assert.ok(c.val >= 0, 'stok değeri eksi — ' + iz);
  }
  assert.equal(C.serialsInStock(s.I, 'S').length, s.stok('S'), 'seri sayısı ≠ stok — ' + iz);
  for (const id in bagli) assert.ok(bagli[id] <= s.I.byId[id].q + 1e-6 && !s.I.revOf[id], 'satıştan fazla iade bağlı — ' + iz);
}
for (const [ad, gecmis, kesirli] of [['sırayla', false, false], ['geçmiş tarihli', true, false], ['kesirli miktar', false, true]])
  test('rastgele 400 dizi, ' + ad, () => { let k = 0; for (let n = 1; n <= 400; n++) k += dizi(n * 7919, gecmis, kesirli); assert.ok(k > 1500, 'yeterince işlem kabul edilmedi: ' + k); });
test('yeni girilen her hareket hemen iptal edilince önceki stok ve değer geri gelir', () => {
  const s = dukkan().urun('A', 100, 240); s.belge('rcpt', [['A', 7, 130]]); s.ileri(); s.belge('sale', [['A', 2, 240]]); s.ileri(); const once = s.maliyet('A');
  for (const f of [() => s.belge('sale', [['A', 3, 240]]), () => s.belge('rcpt', [['A', 3, 999]])]) { const d = f(); s.ileri(); assert.equal(s.iptal(d), null); s.ileri(); assert.deepEqual(s.maliyet('A'), once); }
});
// Rastgele dizinin bulduğu durum: iade edilen mal yeniden satıldıktan sonra iade iptal edilirse kalan malın
// ortalaması (7×200 − 5×100) / 2 = 450 olur; oysa hiçbir mal 200 TL'den pahalıya alınmadı.
test('malı yeniden satılmış iadenin iptali kalan stoğun maliyetini alış fiyatlarının üstüne çıkarıyor', () => {
  const s = dukkan().urun('A', 100, 240); s.belge('rcpt', [['A', 3, 100]]); s.ileri(); const r = s.belge('sret', [['A', 5, 240]]); s.ileri(); s.belge('sale', [['A', 8, 240]]); s.ileri(); s.belge('rcpt', [['A', 7, 200]]); s.ileri();
  assert.equal(s.iptal(r), null); assert.equal(s.stok('A'), 2);
  assert.ok(s.I.cost.A.avg <= 200, 'ortalama ' + s.I.cost.A.avg);
});
