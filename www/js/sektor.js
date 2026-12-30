/* StokShizu — dükkân türü ve isteğe bağlı bölümler. DOM yok; tarayıcıda window.SSSektor, Node testlerinde require.
 *
 * Dükkân türü (cfg.sektor) yalnızca öneri verir: kategori önerileri, alan adları ve örnekleri, birim, servis sözcükleri.
 * Kullanıcının kategorisi, ürünü ya da kaydı hiçbir zaman değiştirilmez.
 * İsteğe bağlı bölümler cfg.modul = { mezat, borc, saat } içindedir: true açık, false kapalı, yoksa eldeki veriye bakılır. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SSSektor = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const URUN = ['ürün', 'ürünü', 'ürünün', 'ürününüz'], CIHAZ = ['cihaz', 'cihazı', 'cihazın', 'cihazınız'], ALET = ['alet', 'aleti', 'aletin', 'aletiniz'];
  /* kat: [ad, ikon anahtarı (icons.js CAT), birim?] · beden/renk: [etiket, küçük not, örnek] · seri: [etiket, örnek]
   * srv: servise gelen şeyin adı (yalın, -i, -in, -iniz) · sik/dur: servis formundaki örnekler · soz: Stok Kurdu örneği */
  const T = {
    genel: { ad: 'Genel', kat: [['Giyim', 'shirt'], ['Elektronik', 'chip'], ['Ev ve mutfak', 'cup'], ['Gıda', 'basket'], ['Kozmetik', 'drop'], ['Kırtasiye', 'pencil'], ['Aksesuar', 'gem'], ['Oyuncak', 'toy']],
      model: 'örn. Termos 750 ml', beden: ['Beden', 'ölçü/boyut', 'örn. M ya da 750 ml'], renk: ['Renk', '', 'örn. siyah'], seri: ['Seri numarası takibi', 'örn. SN0001'], birim: 'Adet',
      srv: URUN, sik: 'Örn. çalışmıyor, parçası kırık', dur: 'Örn. çizik var, kutusu yok', soz: 'Termosu 900’e nakit sattım' },
    giyim: { ad: 'Giyim ve ayakkabı', kat: [['Üst giyim', 'shirt'], ['Pantolon', 'pants'], ['Elbise', 'dress'], ['Dış giyim', 'shirt'], ['Ayakkabı', 'shoe', 'Çift'], ['Çanta', 'bag'], ['Aksesuar', 'gem']],
      model: 'örn. Keten gömlek', beden: ['Beden', 'numara', 'örn. M ya da 42'], renk: ['Renk', '', 'örn. lacivert'], seri: ['Seri numarası takibi', 'örn. SN0001'], birim: 'Adet',
      srv: URUN, sik: 'Örn. fermuarı bozuk, dikişi açılmış', dur: 'Örn. leke var, kemeri yok', soz: 'Keten gömleği 900’e nakit sattım' },
    elektronik: { ad: 'Elektronik ve telefon', kat: [['Telefon', 'phone'], ['Bilgisayar', 'laptop'], ['Kulaklık', 'headphones'], ['Şarj aleti', 'battery'], ['Kablo', 'cable'], ['Telefon aksesuarı', 'phone'], ['Elektronik', 'chip']],
      model: 'örn. Kablosuz kulaklık', beden: ['Kapasite', 'ölçü/boyut', 'örn. 128 GB'], renk: ['Renk', '', 'örn. siyah'], seri: ['IMEI / seri no takibi', 'örn. 15 haneli IMEI ya da seri no'], birim: 'Adet',
      srv: CIHAZ, sik: 'Örn. şarj olmuyor, ekranı kırık', dur: 'Örn. arka kapağı çizik, şarj aleti yok', soz: 'Kulaklığı 900’e nakit sattım' },
    market: { ad: 'Market ve gıda', kat: [['Gıda', 'basket'], ['İçecek', 'bottle'], ['Meyve ve sebze', 'fruit', 'Kg'], ['Fırın', 'bread'], ['Temizlik', 'clean'], ['Kişisel bakım', 'drop']],
      model: 'örn. Pirinç', beden: ['Gramaj', 'ağırlık/hacim', 'örn. 1 kg'], renk: ['Çeşit', '', 'örn. sade, SKT 05.27'], seri: ['Seri numarası takibi', 'örn. SN0001'], birim: 'Adet',
      srv: URUN, sik: 'Örn. çalışmıyor, parçası kırık', dur: 'Örn. çizik var, kutusu yok', soz: '2 paket pirinci 180’e nakit sattım' },
    kozmetik: { ad: 'Kozmetik', kat: [['Makyaj', 'lipstick'], ['Cilt bakımı', 'drop'], ['Saç bakımı', 'drop'], ['Parfüm', 'perfume'], ['Kişisel bakım', 'drop'], ['Aksesuar', 'gem']],
      model: 'örn. Nemlendirici krem', beden: ['Hacim', 'ml/gr', 'örn. 50 ml'], renk: ['Renk / ton', '', 'örn. 02, SKT 05.27'], seri: ['Seri numarası takibi', 'örn. SN0001'], birim: 'Adet',
      srv: URUN, sik: 'Örn. çalışmıyor, parçası kırık', dur: 'Örn. çizik var, kutusu yok', soz: 'Nemlendiriciyi 350’ye nakit sattım' },
    hirdavat: { ad: 'Hırdavat', kat: [['El aletleri', 'hammer'], ['Elektrikli aletler', 'tool'], ['Vida ve bağlantı', 'bolt', 'Kutu'], ['Boya', 'paint'], ['Aydınlatma', 'bulb'], ['Kablo', 'cable', 'Metre'], ['Ölçüm', 'ruler']],
      model: 'örn. Yıldız tornavida', beden: ['Ölçü', '', 'örn. 8 x 40 mm'], renk: ['Renk / malzeme', '', 'örn. galvaniz'], seri: ['Seri numarası takibi', 'örn. SN0001'], birim: 'Adet',
      srv: ALET, sik: 'Örn. çalışmıyor, kablosu kopuk', dur: 'Örn. gövdesi çizik, çantası yok', soz: 'Tornavidayı 120’ye nakit sattım' },
    kirtasiye: { ad: 'Kırtasiye', kat: [['Kalem', 'pencil'], ['Defter', 'book'], ['Kitap', 'book'], ['Okul çantası', 'bag'], ['Cetvel ve ölçü', 'ruler'], ['Oyuncak', 'toy']],
      model: 'örn. Kareli defter', beden: ['Ölçü', '', 'örn. A4, 80 yaprak'], renk: ['Renk', '', 'örn. mavi'], seri: ['Seri numarası takibi', 'örn. SN0001'], birim: 'Adet',
      srv: URUN, sik: 'Örn. çalışmıyor, parçası kırık', dur: 'Örn. çizik var, kutusu yok', soz: '3 defteri 150’ye nakit sattım' },
    taki: { ad: 'Takı ve saat', kat: [['Kol saati', 'watch'], ['Kolye', 'necklace'], ['Yüzük', 'ring'], ['Küpe', 'gem'], ['Bileklik', 'bracelet'], ['Kordon', 'strap'], ['Gözlük', 'glasses']],
      model: 'örn. Taşlı yüzük', beden: ['Ölçü', 'numara/çap', 'örn. 16 numara'], renk: ['Renk', '', 'örn. gümüş'], seri: ['Seri numarası takibi', 'örn. SN0001'], birim: 'Adet',
      srv: URUN, sik: 'Örn. taşı düştü, camı çizik', dur: 'Örn. çizik var, kutusu yok', soz: 'Taşlı yüzüğü 900’e nakit sattım' },
    diger: { ad: 'Diğer', kat: [], model: 'örn. ürünün adı', beden: ['Beden', 'ölçü/boyut', 'örn. orta boy'], renk: ['Renk', '', 'örn. siyah'], seri: ['Seri numarası takibi', 'örn. SN0001'], birim: 'Adet',
      srv: URUN, sik: 'Örn. çalışmıyor, parçası kırık', dur: 'Örn. çizik var, kutusu yok', soz: '2 ürünü 900’e nakit sattım' }
  };
  /** Saat bölümü açıkken ürün formundaki iki alan. */
  const SAAT = { beden: ['Kasa çapı', 'ölçü', 'örn. 40 mm'], renk: ['Kadran rengi', 'ya da renk', 'örn. mavi'] };
  const MODUL = {
    mezat: ['Mezat ve pazarlıkla satış', 'Satışta “Mezat” seçeneği, masraf düşme ve fiyatı satışta yazılan ürünler. Kapalıyken eski mezat kayıtları raporlarda kalır.'],
    borc: ['Borç ve taksit takibi', 'Panelde kalan borç, ödeme planı, aylık satış hedefi ve borç simülatörü. Kapalıyken borçlarınız Cari ekranında durur.'],
    saat: ['Saatlere özel alanlar', 'Ürün formunda kasa çapı ve kadran rengi, fotoğrafsız saatlerde saat çizimi.']
  };
  const BIRIM = ['Adet', 'Çift', 'Paket', 'Set', 'Kutu', 'Kg', 'Litre', 'Metre'];
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k), vals = o => Object.values(o || {}).filter(x => x && typeof x === 'object');
  const SAAT_RE = /(^|[^a-zçğıöşü])(saat|kordon)/;
  const saatKat = it => SAAT_RE.test(((it.cat || '') + ' ' + (it.model || '')).toLocaleLowerCase('tr-TR'));

  /** Bölümü eldeki veri kullanıyor mu? */
  function uses(D, k) {
    if (k === 'saat') return vals(D.items).some(saatKat);
    if (k === 'mezat') return vals(D.items).some(it => !!it.flex) || vals(D.docs).some(d => d.chan === 'mezat' || !!d.auction);
    if (k === 'borc') return (D.plan || []).length > 0 || (D.cari || []).some(s => s && s.status !== 'void' && ((s.kind === 'acl' && s.side === 'A') || s.kind === 'adek')) ||
      vals(D.docs).some(d => d.kind === 'rcpt' && d.status !== 'void' && d.pay === 'acik' && !!d.party);
    return false;
  }
  const empty = D => !vals(D.items).length && !(D.moves || []).length && !vals(D.docs).length && !(D.cari || []).length;
  /** Dükkân türünün anahtarı. Seçilmemişse: saat kategorisi olan eski veri "Takı ve saat", ötekiler "Genel". */
  function key(D) { const c = (D && D.cfg) || {}; return typeof c.sektor === 'string' && has(T, c.sektor) ? c.sektor : uses(D, 'saat') ? 'taki' : 'genel'; }
  const chosen = D => typeof D.cfg.sektor === 'string' && has(T, D.cfg.sektor);
  const of = D => T[key(D)];
  /** Bölüm açık mı: açıkça seçilmişse o, seçilmemişse veri kullanıyorsa açık. */
  function on(D, k) { const m = (D.cfg || {}).modul; return m && typeof m[k] === 'boolean' ? m[k] : uses(D, k); }
  /** Seçilmemiş ayarları bugünkü hâliyle yazar; böylece ileride eklenen bir ürün ekranı kendiliğinden değiştirmez.
   *  Boş veride yalnız force ile yazılır (ilk açılışta soru sorulsun diye). Değişiklik olduysa true. */
  function pin(D, force) {
    if (empty(D) && !force) return false;
    let ch = false; const k = key(D), m = D.cfg.modul && typeof D.cfg.modul === 'object' && !Array.isArray(D.cfg.modul) ? D.cfg.modul : {}, v = {};
    for (const x in MODUL) if (typeof m[x] !== 'boolean') v[x] = uses(D, x);
    if (!chosen(D)) { D.cfg.sektor = k; ch = true; }
    if (Object.keys(v).length) { D.cfg.modul = Object.assign({}, m, v); ch = true; }
    return ch;
  }
  /** Ürün formunun alanları: dükkân türü + saat bölümü. */
  const fields = D => Object.assign({}, of(D), on(D, 'saat') ? SAAT : null);
  /** Önerilen kategoriler: önce kullanıcınınkiler, sonra dükkân türününkiler. [ad, ikon|'' , birim|''] */
  function cats(D, own) {
    const seen = new Set(), out = [], add = (a, i, b) => { const k = String(a).toLocaleLowerCase('tr-TR'); if (a && !seen.has(k)) { seen.add(k); out.push([a, i || '', b || '']); } };
    (own || []).forEach(c => add(c)); of(D).kat.forEach(x => add(x[0], x[1], x[2])); return out;
  }
  const buyuk = s => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1);
  /** Servis sözcükleri: ad, i (-i), in (-in), iz (-iniz); büyük harfle başlayanlar Ad, I, In, Iz. */
  function srv(D) { const w = of(D).srv; return { ad: w[0], i: w[1], in: w[2], iz: w[3], Ad: buyuk(w[0]), I: buyuk(w[1]), In: buyuk(w[2]), Iz: buyuk(w[3]), sik: of(D).sik, dur: of(D).dur }; }
  /** Birim listesi; ürünün eski birimi listede yoksa eklenir (kaydedince değişmesin). */
  const units = cur => (cur && !BIRIM.includes(cur) ? [cur].concat(BIRIM) : BIRIM);

  return { T, MODUL, BIRIM, key, of, chosen, uses, on, pin, fields, cats, srv, units, empty };
});
