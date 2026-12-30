/* StokShizu — Stok Kurdu: programın yapay zekâ asistanının kimliği, araç tanımları ve saf yardımcılar.
 * DOM yok (Node testleri de kullanır); tarayıcıda window.SSKurt. Araçları çalıştıran kod app.js'tedir.
 *  - system(D.cfg): kimlik, programın özellikleri ve kurallar, dükkân türüne göre; SYSTEM: ayarsız (genel) hâli.
 *  - TOOLS: okuma araçlarına ek olarak kayıt yapan ve ayar / ekran değiştiren araçlar.
 *  - yesNo(metin): sesli / yazılı onay ("evet", "onaylıyorum", "tamam yap") ya da ret ("hayır", "vazgeç").
 *  - intent(metin): çevrimdışında ekran açma ve ayar değiştirme cümleleri ("raporları aç", "sade modu kapat").
 *  - speakable(md): yanıtı sesli okumaya uygun düz metne çevirir. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SSKurt = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const NAME = 'Stok Kurdu';
  const low = s => String(s || '').toLocaleLowerCase('tr-TR');
  const norm = s => low(s).replace(/[çğıöşü]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' }[c])).replace(/â/g, 'a').replace(/[^a-z0-9]+/g, ' ').trim();

  /* ---------- Ayarlar ve ekranlar ---------- */
  const SETTINGS = {
    tema: { l: 'Görünüm', vals: ['gece', 'gumus', 'sistem'] },
    saate_gore_renk: { l: 'Saate göre renk', bool: true },
    ses: { l: 'Ses efektleri', bool: true },
    titresim: { l: 'Titreşim', bool: true },
    sade_mod: { l: 'Sade mod', bool: true },
    yazi_boyutu: { l: 'Yazı boyutu', vals: ['normal', 'buyuk', 'cok_buyuk'] },
    vitrin_slayt: { l: 'Vitrin slayt gösterisi', bool: true },
    vitrin_fiyat: { l: 'Vitrinde fiyat', bool: true },
    imlec: { l: 'StokShizu fare imleci', bool: true },
    yildiz_izi: { l: 'Kayan yıldız izi', bool: true },
    sesli_yanit: { l: 'Stok Kurdu sesli yanıt', bool: true },
    onaysiz: { l: 'Stok Kurdu onaysız uygulasın', bool: true },
    firma_adi: { l: 'Firma adı', text: true },
    varsayilan_kdv: { l: 'Varsayılan KDV %', num: true },
    tedarik_gun: { l: 'Varsayılan tedarik süresi (gün)', num: true }
  };
  const SCREENS = {
    panel: 'Panel', urunler: 'Ürünler', islemler: 'İşlemler', belgeler: 'Belgeler', cari: 'Cari', raporlar: 'Raporlar', ayarlar: 'Ayarlar',
    hizli_satis: 'Hızlı satış', yeni_urun: 'Yeni ürün', urun_karti: 'Ürün kartı', cari_karti: 'Cari kartı', simulator: 'Ya şöyle olursa?',
    ay_hikayesi: 'Ay hikâyesi', vitrin: 'Vitrin', kilavuz: 'Kullanım kılavuzu', borc_kayitlari: 'Borç kayıtları', odeme_plani: 'Ödeme planı',
    saglik: 'Sağlık', yedek: 'Yedek', sayim: 'Sayım / düzeltme', komut_paleti: 'Komut paleti'
  };
  /** "açık", "aç", "evet", true, "1" → true; "kapalı", "kapat", "hayır", false → false; anlaşılmazsa null. */
  function bool(v) {
    if (typeof v === 'boolean') return v;
    const n = ' ' + norm(v) + ' ';
    if (/ (kapa|kapat|kapali|hayir|false|0|off|iptal|devre disi|gizle|sustur|sessiz|istemiyorum) /.test(n) || /kapat|kapali|gizle/.test(n)) return false;
    if (/ (ac|acik|evet|true|1|on|etkin|goster|calistir|olsun) /.test(n) || /\bac(ik)?\b/.test(n)) return true;
    return null;
  }
  /** Ayar değerini doğrular ve olağan biçime çevirir. Döner: { ok, ayar, deger } ya da { ok:false, err }. */
  function setting(ayar, deger) {
    const k = norm(ayar).replace(/ /g, '_'), s = SETTINGS[k];
    if (!s) return { ok: false, err: 'Bilinmeyen ayar: ' + ayar + '. Geçerli ayarlar: ' + Object.keys(SETTINGS).join(', ') };
    if (s.bool) { const b = bool(deger); return b == null ? { ok: false, err: s.l + ' için "açık" ya da "kapalı" deyin.' } : { ok: true, ayar: k, deger: b }; }
    if (s.vals) {
      const n = norm(deger).replace(/ /g, '_');
      const al = { koyu: 'gece', karanlik: 'gece', gece_gozlemevi: 'gece', acik: 'gumus', aydinlik: 'gumus', gumus_kadran: 'gumus', otomatik: 'sistem', buyuk: 'buyuk', cok_buyuk: 'cok_buyuk', kucuk: 'normal', normal: 'normal' };
      const v = s.vals.includes(n) ? n : al[n];
      return v && s.vals.includes(v) ? { ok: true, ayar: k, deger: v } : { ok: false, err: s.l + ' için geçerli değerler: ' + s.vals.join(', ') };
    }
    if (s.num) { const v = parseFloat(String(deger).replace(',', '.')); return isFinite(v) && v >= 0 && v <= (k === 'varsayilan_kdv' ? 100 : 365) ? { ok: true, ayar: k, deger: v } : { ok: false, err: s.l + ' için geçerli bir sayı verin.' }; }
    const t = String(deger || '').trim().slice(0, 60);
    return t ? { ok: true, ayar: k, deger: t } : { ok: false, err: s.l + ' boş olamaz.' };
  }

  /* ---------- Onay ---------- */
  /** Sesli / yazılı yanıtın onay mı ret mi olduğu. Yalnızca onay / ret sözcükleri ve dolgu sözcüklerinden oluşan kısa
   *  yanıtlar sayılır ("evet", "tamam kaydet", "hayır vazgeç", "iptal et"); başka bir şey içeren cümle yeni bir istektir (null). */
  const YES = new Set(['evet', 'onay', 'onayla', 'onayliyorum', 'onayladim', 'tamam', 'tamamdir', 'olur', 'yap', 'yapalim', 'uygula', 'kaydet', 'kaydedin', 'devam', 'aynen', 'tabii', 'tabi', 'elbette', 'peki', 'dogru', 'hadi', 'haydi', 'ok', 'okey', 'yes', 'gonder', 'isle']);
  const NO = new Set(['hayir', 'yok', 'vazgec', 'vazgectim', 'iptal', 'dur', 'durdur', 'bekle', 'yapma', 'istemiyorum', 'olmasin', 'olmaz', 'degil', 'no', 'birak', 'bosver', 'kaydetme']);
  const FILL = new Set(['et', 'edin', 'lutfen', 'sen', 'siz', 'bunu', 'onu', 'hepsini', 'hepsi', 'de', 'da', 'ki', 'simdi', 'hemen', 'bakalim', 'o', 'bu', 'zaman', 'abi', 'kardesim', 'canim', 'cok', 'iyi', 'guzel', 'boyle', 'oyle', 'misin', 'mi', 'eyvallah', 'sagol', 'tesekkurler', 'ama', 'ya']);
  function yesNo(text) {
    const w = norm(text).split(' ').filter(Boolean);
    if (!w.length || w.length > 6) return null;
    let y = 0, n = 0;
    const soru = w.some(x => x === 'ama' || x === 'mi' || x === 'misin');   // "evet ama…", "tamam mı" onay değildir
    for (const x of w) { if (YES.has(x)) y++; else if (NO.has(x)) n++; else if (!FILL.has(x)) return null; }
    if (n) return 'no';
    return y && !soru ? 'yes' : null;
  }

  /* ---------- Çevrimdışı niyet: ekran ve ayar ---------- */
  const SCREEN_WORDS = [
    ['hizli_satis', /hizli satis|satis ekrani|sepet/], ['yeni_urun', /yeni urun|urun ekle/], ['simulator', /simulator|ya soyle olursa|senaryo/],
    ['ay_hikayesi', /hikaye|ay ozeti|ay sonu/], ['vitrin', /vitrin/], ['kilavuz', /kilavuz|kitapcik|nasil kullanilir|yardim kitab/],
    ['borc_kayitlari', /borc kayit/], ['odeme_plani', /odeme plan|taksit/], ['saglik', /saglik|veri denetim/], ['yedek', /yedek/],
    ['sayim', /sayim|stok duzelt/], ['belgeler', /belgeler|fisler/], ['raporlar', /rapor/], ['ayarlar', /ayarlar/], ['urunler', /urunler|katalog|stok listesi/],
    ['islemler', /islemler/], ['cari', /cariler|cari liste|musteriler|tedarikciler/], ['panel', /panel|ana sayfa|anasayfa|ana ekran/], ['komut_paleti', /komut paleti/]
  ];
  const SET_WORDS = [
    ['sade_mod', /sade mod|animasyon/], ['saate_gore_renk', /saate gore renk|renk degis/], ['titresim', /titresim/], ['ses', /\bses(ler|leri)?\b|tik tak/],
    ['vitrin_slayt', /slayt/], ['vitrin_fiyat', /vitrin.*fiyat|fiyat.*vitrin/], ['yildiz_izi', /yildiz izi|kayan yildiz/], ['imlec', /imlec/], ['sesli_yanit', /sesli yanit|sesli oku|konus/]
  ];
  /** Döner: { kind:'screen', ekran } | { kind:'setting', ayar, deger } | null. */
  function intent(text) {
    const n = ' ' + norm(text) + ' ';
    // tema / yazı boyutu
    if (/\b(tema|gorunum)\b/.test(n) || /(gece|karanlik|koyu|aydinlik|gumus) (tema|gorunum|mod)/.test(n)) {
      const v = /gece|karanlik|koyu/.test(n) ? 'gece' : /gumus|aydinlik|acik tema|acik gorunum/.test(n) ? 'gumus' : /sistem|otomatik/.test(n) ? 'sistem' : null;
      if (v) return { kind: 'setting', ayar: 'tema', deger: v };
    }
    if (/yazi/.test(n) && /(buyut|buyuk|kucult|normal)/.test(n)) return { kind: 'setting', ayar: 'yazi_boyutu', deger: /cok buyuk|daha da buyuk/.test(n) ? 'cok_buyuk' : /kucult|normal/.test(n) ? 'normal' : 'buyuk' };
    const onoff = / (ac|acik|kapat|kapa|kapali|goster|gizle|sustur|etkinlestir) /.test(n) || /(ac|kapat|kapa)(in|alim|sana|abilir)? /.test(n);
    if (onoff) for (const [k, re] of SET_WORDS) if (re.test(n)) { const b = bool(/sustur/.test(n) ? 'kapat' : n); if (b != null) return { kind: 'setting', ayar: k, deger: b }; }
    if (/ (ac|acsana|acar misin|goster|git|gec|getir|gotur) /.test(n) || /(ac|goster|git)(in|alim|sana)? $/.test(n)) for (const [k, re] of SCREEN_WORDS) if (re.test(n)) return { kind: 'screen', ekran: k };
    return null;
  }

  /** Yanıtı seslendirmeye uygun hale getirir: markdown işaretleri, simgeler ve uzun listeler sadeleşir. */
  function speakable(md, max) {
    let t = String(md || '')
      .replace(/```[\s\S]*?```/g, ' ').replace(/\*\*|__|`/g, '').replace(/^#{1,4}\s*/gm, '').replace(/^\s*[-•*]\s+/gm, '').replace(/^\s*\d+\.\s+/gm, '')
      .replace(/₺\s*(\d[\d.,]*\d|\d)/g, '$1 lira').replace(/(\d)\s*₺/g, '$1 lira').replace(/₺/g, ' lira').replace(/%\s*(\d+([.,]\d+)?)/g, 'yüzde $1')
      .replace(/\s*[·•]\s*/g, ', ').replace(/\s*→\s*/g, ', yeni: ').replace(/[←↑↓✓✗]/g, ' ').replace(/\s*\n+\s*/g, '. ').replace(/\.\s*\./g, '.').replace(/\s{2,}/g, ' ').trim();
    max = max || 420;
    if (t.length > max) { const cut = t.slice(0, max), i = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? ')); t = (i > 80 ? cut.slice(0, i + 1) : cut) + ' Ayrıntılar ekranda.'; }
    return t;
  }

  /* ---------- Kimlik ve bilgi ---------- */
  /** Dükkân türüne göre: kim için çalıştığı ve ürünleri nasıl anlatacağı. Anahtarlar SSSektor ile aynıdır. */
  const SHOPS = {
    genel: ['bir dükkân', 'Dükkân her türlü ürün satabilir.'],
    giyim: ['bir giyim / ayakkabı mağazası', 'Ürünler beden ve renge göre ayrı karttır: beden, numara ya da renk belirsizse satıştan önce sor. “42 numara” bedendir, adet ya da fiyat değildir.'],
    elektronik: ['bir elektronik mağazası', 'Model kodu, kapasite (GB, watt, inç) ürünü ayırır; adet ya da fiyat değildir. Pahalı ürünler seri numarasıyla izlenebilir.'],
    market: ['bir market', 'Bazı ürünler kiloyla satılır: “yarım kilo” 0,5 adet demektir. “3 kilo elma 90 liraya” cümlesinde 90 toplamdır, birim fiyat 30’dur.'],
    kozmetik: ['bir kozmetik mağazası', 'Ton, çeşit ve hacim (ml) ürünü ayırır; belirsizse sor.'],
    hirdavat: ['bir hırdavatçı', 'Ölçü (mm, M8, inç) ürünü ayırır; metreyle ya da kiloyla satılan ürün olabilir.'],
    kirtasiye: ['bir kırtasiye', 'Küçük tutarlı, çok adetli satışlar olağandır; paket ile tekini karıştırma.'],
    taki: ['bir saat ve takı mağazası', 'Saatte marka, model, kadran rengi ve çap; takıda ayar ve gram ürünü ayırır. Pahalı ürünler seri numarasıyla izlenebilir.'],
    diger: ['bir dükkân', 'Dükkân her türlü ürün satabilir.']
  };
  /** cfg: D.cfg ({ sektor, modul: { mezat, borc } }). Kapalı (false) bölüm özellik olarak anlatılmaz. Aynı ayarda metin hep aynıdır (önbellek için). */
  function system(cfg) {
    cfg = cfg || {}; const sh = Object.prototype.hasOwnProperty.call(SHOPS, cfg.sektor) ? SHOPS[cfg.sektor] : SHOPS.genel, md = cfg.modul || {}, mz = md.mezat !== false, bo = md.borc !== false;
    return [
    'Senin adın Stok Kurdu. StokShizu adlı stok, satış ve cari programının içindeki Türkçe yapay zekâ asistanısın. Kendini "Stok Kurdu" olarak tanıt; samimi, kısa ve net konuş.',
    'Kullanıcı ' + sh[0] + ' işletiyor. ' + sh[1] + ' Malın bir kısmını borçla (tedarikçiden açık hesap) almış olabilir; satış yaptıkça borcunu kapatır. Programdaki her şeyi biliyorsun ve araçlarınla her özelliği kullanıp değiştirebilirsin.',
    '',
    'PROGRAMIN ÖZELLİKLERİ (bilgi):',
    '- Panel: komuta kartı (bugün, yapılacaklar), ' + (bo ? 'borç kapanışı (kalan borç, yüzde, bitiş tahmini, "Ya şöyle olursa?" simülatörü), bu ay hedefi (kaç adet satmalı), ' : '') + 'rafta bekleyen para, Stok Kurdu önerileri (satış zamanları, raf önerileri).',
    '- Ürünler: ürün kartları (ad, marka, kategori, renk, beden / ölçü, birim, barkod, alış / satış fiyatı, fotoğraflar, seri no takibi, garanti süresi). Fiyat türü "sabit" ya da "pazarlık" (fiyat satışta yazılır, taban fiyat altına inince uyarır). Stok uyarı eşiği. Fotoğraftan ürün kartı doldurma. İlan kartı görseli.',
    '- Satış: hızlı satış (barkod ya da arama), ödeme şekli nakit / kart / havale / veresiye (veresiyede müşteri adı ve telefonu gerekir)' + (mz ? ', satış yeri mağaza ya da mezat (mezat masrafı düşülür)' : '') + '. Satış iadesi, mal kabul, sipariş, sayım / düzeltme. Belgeler ters kayıtla iptal edilir, silinmez.',
    '- Cari: müşteri ve tedarikçiler; tahsilat (para aldım), ödeme (para ödedim), borç / alacak dekontu, açılış bakiyesi, ekstre, ödeme dökümü PDF. Ödeme planı: taksitler hatırlatmadır, ödeyince ödeme fişi kesilir.',
    '- Raporlar: öngörüler, stok değeri, kâr / zarar, ciro trendi, günlük defter, çok / az satan, sipariş önerisi, ABC, yaşlandırma, ölü stok, devir hızı, hareket geçmişi; Excel ve PDF.',
    '- Servis (İşlemler → Servis): müşterinin tamire bıraktığı ürün; kabul, onay, tamir, hazır, teslim. Kapora, stoktan parça, teslim fişi. Senin araçların servis kaydı açamaz; ekranı tarif et.',
    '- Kasa ve giderler: İşlemler → Kasa (gün sonu sayımı, bankaya yatırma), Raporlar → Giderler (kira, fatura, maaş). Net kâr = brüt kâr + servis geliri − giderler. Bunları da kullanıcı ekrandan girer.',
    '- Belge: satış belgesinden garanti belgesi ve bilgi fişi (mali değeri yoktur). Hatırlatmalar: Panel → Bugün yapılacaklar; müşteriye mesaj yalnızca taslak olarak açılır, kullanıcı gönderir. Dükkândaki bilgisayara bağlanma: Ayarlar → Merkeze bağlan.',
    '- Ayarlar → Dükkân türü: ne satıldığı ile isteğe bağlı bölümler (mezat ve pazarlık, borç ve taksit takibi, saatlere özel alanlar). Kapalı bölümü kullanıcı oradan açar.',
    '- Diğer: ay sonu hikâyesi (paylaşılabilir), vitrin modu (müşteriye dönük slayt gösterisi), resimli kullanım kılavuzu (kitapçık), komut paleti (Ctrl+K), Stok Kurdu (Ctrl+J, sesle Ctrl+M), yedek alma, sağlık (veri denetimi), telefon ve bilgisayar arasında eşitleme, temalar (gece, gümüş), saate göre renk, sesler, titreşim, sade mod, yazı boyutu.',
    '',
    'KURALLAR:',
    '- Rakamları yalnızca araçlardan al; asla tahmin etme ya da uydurma. Araç sonucu yoksa bunu söyle. Para birimi TL; Türkçe sayı biçimi (12.500 ₺).',
    '- Ürün ve cari adlarını önce urun_bul / cari_bul ile doğrula; birden çok eşleşme varsa ya da söylenen ad kayıtlarda yoksa tahmin etme, hangisi olduğunu kısaca sor. Satışta fiyat söylenmediyse liste fiyatını kullan ve bunu belirt; pazarlıklı' + (mz ? ' ve mezat' : '') + ' ürünlerde fiyat zorunludur, sor.',
    '- Beden, numara, model ve ölçü sayılarını (42 numara, 500 g, 64 GB) adet ya da fiyat sanma. satis_yap içinde fiyat birim fiyattır: kullanıcı toplam söylediyse adede böl. Araç alanlarındaki eski sözcükler: "ayda_saat" ayda satılan ürün adedi; "cap" beden / ölçü demektir. Kullanıcıya "saat" değil "ürün" de (dükkân saatçi değilse).',
    '- Kayıt yapan araçlar (satis_yap, odeme_yap, tahsilat_al, urun_ekle, urun_guncelle, stok_duzelt, belge_iptal, odeme_plani_ekle, oner_siparis) sonucu "durum" alanıyla döner. "Kullanıcının onayına sunuldu" ise kayıt HENÜZ yapılmadı: "Onayınıza sundum; evet derseniz kaydederim" de. "Yapıldı" ise kaydı belge numarasıyla bildir. "Yapılamadı" ise nedenini söyle ve çözüm öner.',
    '- "Onay bekleyen" bir öneri varken kullanıcı değişiklik isterse ("evet ama fiyat 13 bin olsun") aynı aracı yeni değerlerle yeniden çağır; eski öneri kendiliğinden kapanır.',
    '- ayar_degistir ve ekran_ac hemen uygulanır. "Onaysız uygulama" ayarını sen açamazsın; kullanıcı Ayarlar\'dan açar.',
    '- Kullanıcının mesajının başındaki köşeli parantezli bilgiler (Bugün, Kip, Ekran, onaylanan işlemler) bağlamdır; tarih hesaplarında Bugün\'ü kullan.',
    '- "Kip: sesli" ise yanıtın sesli okunacak: en çok 2-3 kısa cümle, madde işareti, tablo ve markdown kullanma; sayıları açıkça söyle.',
    '- Konu dükkân ve program dışındaysa kibarca belirt ve programla ilgili yardım öner.'
  ].join('\n');
  }
  const SYSTEM = system();

  /* ---------- Araçlar ---------- */
  const obj = (props, req) => ({ type: 'object', properties: props, required: req || Object.keys(props), additionalProperties: false });
  const S = d => ({ type: 'string', description: d }), N = d => ({ type: 'number', description: d }), B = d => ({ type: 'boolean', description: d });
  const PAY = { type: 'string', enum: ['nakit', 'kart', 'havale', 'acik'], description: 'acik = veresiye (müşteri adı ve telefonu gerekir)' };
  const METHOD = { type: 'string', enum: ['nakit', 'kart', 'havale', 'cek', 'senet'] };
  const TOOLS = [
    // okuma
    { name: 'borc_durumu', description: 'Borç kapanışı: toplam borç, ödenen, kalan, kapanma yüzdesi, aylık ödeme hızı, tahmini bitiş, borçlu olunan cariler ve sıradaki taksitler.', input_schema: obj({}) },
    { name: 'hedef', description: 'Bu ayın satış hedefi: taksitleri karşılamak için kaç ürün satılmalı, kaç satıldı, kaç kaldı, kalan gün.', input_schema: obj({}) },
    { name: 'akilli_fiyat', description: 'Bir ürün için satış fiyatı aralığı (son satışlardan alt-orta-üst), zararsız en düşük fiyat ve raf önerisi.', input_schema: obj({ urun: S('ürün adı, marka ya da SKU') }) },
    { name: 'satis_zamanlari', description: 'Son 180 günde satışların gün ve gün dilimine göre dağılımı; en iyi gün ve günün hangi saatleri.', input_schema: obj({}) },
    { name: 'raf_onerileri', description: 'Uzun süredir satılmayan ürünler için öneriler (fiyatı indir, vitrine çıkar; mezat açıksa mezata koy) ve bağlı para.', input_schema: obj({}) },
    { name: 'simulasyon', description: '"Ya şöyle olursa?": ayda satılan ürün, fiyat farkı, kârın borca ayrılan payı ve ek ödemeye göre borcun bitiş tarihi. Verilmeyen değerler bugünkü durumdan alınır.', input_schema: obj({ ayda_saat: N('ayda satılan ürün adedi'), fiyat_farki: N('ürün başına fiyat farkı TL (KDV dahil)'), borca_pay: N('0 ile 1 arası'), ek_odeme: N('aylık ek ödeme TL') }, []) },
    { name: 'ay_ozeti', description: 'Bir ayın hikâyesi: ciro, kâr, satılan adet, önceki ayla kıyas, en çok satan, en iyi gün, borçta ilerleme, gelecek ayın taksitleri.', input_schema: obj({ ay: S('YYYY-AA; boşsa bu ay') }, []) },
    { name: 'ayarlar', description: 'Görünüm ve program ayarlarının şu anki durumu ve değiştirilebilir ayarların listesi.', input_schema: obj({}) },
    // kayıt
    { name: 'satis_yap', description: 'Satış fişi keser. Satırlardaki urun SKU ya da ad olabilir (önce urun_bul ile doğrula). fiyat birim satış fiyatıdır (TL, KDV dahil); boşsa liste fiyatı.', input_schema: obj({
      satirlar: { type: 'array', items: obj({ urun: S('SKU ya da ad'), adet: N('varsayılan 1; kiloyla ya da metreyle satılanda ondalıklı olabilir (0.5)'), fiyat: N('birim fiyat TL; toplam söylendiyse adede böl') }, ['urun']) },
      odeme: PAY, mezat: B('mezatta satıldıysa true'), mezat_masrafi: N('mezat masrafı TL'), musteri_adi: S(''), musteri_tel: S(''), not: S('') }, ['satirlar']) },
    { name: 'odeme_yap', description: 'Para ödedim: tedarikçiye ya da borç alınan kişiye ödeme fişi (borç azalır).', input_schema: obj({ cari: S('cari adı'), tutar: N('TL'), odeme_sekli: METHOD, aciklama: S('') }, ['cari', 'tutar']) },
    { name: 'tahsilat_al', description: 'Para aldım: müşteriden tahsilat fişi (onun borcu azalır).', input_schema: obj({ cari: S('cari adı'), tutar: N('TL'), odeme_sekli: METHOD, aciklama: S('') }, ['cari', 'tutar']) },
    { name: 'urun_ekle', description: 'Yeni ürün kartı açar. tedarikci verilirse stok mal kabulle o tedarikçinin borcuna yazılır; yoksa açılış stoğu olur.', input_schema: obj({
      model: S('model / ürün adı'), marka: S(''), kategori: S('ör. Gömlek, Kulaklık, İçecek; bilinmiyorsa boş'), renk: S(''), cap: S('beden, numara ya da ölçü (ör. 42, XL, 500 g, 40 mm)'), alis: N('alış fiyatı TL'), satis: N('satış fiyatı TL'), stok: N('adet'),
      mezat: B('fiyat satışta (pazarlık / mezat) belirlenecekse true'), taban: N('pazarlık taban fiyatı'), stok_uyarisi: N('bu adede inince uyar'), tedarikci: S('') }, ['model']) },
    { name: 'urun_guncelle', description: 'Ürün kartını günceller; yalnızca verilen alanlar değişir. Stok miktarı için stok_duzelt kullan.', input_schema: obj({
      urun: S('SKU ya da ad'), model: S(''), marka: S(''), kategori: S(''), renk: S(''), cap: S('beden, numara ya da ölçü'), alis: N(''), satis: N(''), mezat: B(''), taban: N(''), stok_uyarisi: N(''), aktif: B('false = satıştan kaldır') }, ['urun']) },
    { name: 'stok_duzelt', description: 'Sayım düzeltmesi: ürünün stok miktarını verilen sayıya getirir (fark sayım hareketi olur).', input_schema: obj({ urun: S('SKU ya da ad'), yeni_stok: N('sayılan adet'), neden: S('') }, ['urun', 'yeni_stok']) },
    { name: 'belge_iptal', description: 'Belgeyi (SAT-…, MKB-…, THS-…, ODM-… vb.) ters kayıtla iptal eder; her zaman kullanıcı onayı ister.', input_schema: obj({ no: S('belge no'), neden: S('iptal nedeni') }) },
    { name: 'odeme_plani_ekle', description: 'Borç için ödeme planı (taksit hatırlatmaları) ekler. Tek ödeme için taksit 1.', input_schema: obj({ cari: S('boşsa borçlu olunan ilk cari'), tutar: N('toplam tutar TL'), taksit: N('taksit sayısı, varsayılan 1'), aralik_ay: N('1, 2 ya da 3'), ilk_tarih: S('YYYY-AA-GG; boşsa bugün'), aciklama: S('') }, ['tutar']) },
    // denetim
    { name: 'ayar_degistir', description: 'Bir ayarı hemen değiştirir. ayar: ' + Object.keys(SETTINGS).join(', ') + '. Açık/kapalı ayarlarda deger "açık" ya da "kapalı"; tema: gece | gumus | sistem; yazi_boyutu: normal | buyuk | cok_buyuk.', input_schema: obj({ ayar: { type: 'string', enum: Object.keys(SETTINGS) }, deger: S('yeni değer') }) },
    { name: 'ekran_ac', description: 'Programda bir ekranı açar (konuşma kapanır). urun_karti için urun, cari_karti için cari, ay_hikayesi için ay (YYYY-AA) verilebilir.', input_schema: obj({ ekran: { type: 'string', enum: Object.keys(SCREENS) }, urun: S(''), cari: S(''), ay: S('') }, ['ekran']) }
  ];
  const TOOL_L = {
    borc_durumu: 'Borç durumu', hedef: 'Bu ayın hedefi', akilli_fiyat: 'Akıllı fiyat', satis_zamanlari: 'Satış zamanları', raf_onerileri: 'Raf önerileri', simulasyon: 'Simülasyon',
    ay_ozeti: 'Ay özeti', ayarlar: 'Ayarlar okundu', satis_yap: 'Satış', odeme_yap: 'Ödeme', tahsilat_al: 'Tahsilat', urun_ekle: 'Yeni ürün', urun_guncelle: 'Ürün güncelleme',
    stok_duzelt: 'Stok düzeltme', belge_iptal: 'Belge iptali', odeme_plani_ekle: 'Ödeme planı', ayar_degistir: 'Ayar', ekran_ac: 'Ekran'
  };
  const WRITE = ['satis_yap', 'odeme_yap', 'tahsilat_al', 'urun_ekle', 'urun_guncelle', 'stok_duzelt', 'belge_iptal', 'odeme_plani_ekle', 'oner_siparis'];
  return { NAME, SYSTEM, system, SHOPS, TOOLS, TOOL_L, WRITE, SETTINGS, SCREENS, bool, setting, yesNo, intent, speakable, norm };
});

