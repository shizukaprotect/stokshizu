/* StokShizu — kullanım kılavuzu kitapçığının içeriği (js/kitap.js ile açılır).
 * SSKilavuz.pages({ ART, version, company }) → [{ html, cls }]
 *   kapak · önsöz · içindekiler (sayfa başına en çok 10 bölüm) · bölümler · (gerekirse not sayfası) · arka kapak.
 * Her bölüm bir konu anlatımıdır: önce neden ve ne işe yaradığı, sonra adım adım nasıl yapılacağı, ardından dükkândan
 * bir örnek ve ipucu. Uzun bölümler iki sayfaya yayılır (b). Bölüm sonundaki düğme (data-kb-act) ilgili ekranı açar:
 *   tab:<sekme> · srvgo · qsale · newitem · slip:ode · story · vitrin · palette · voice · sim · guide · set:<ayar bölümü>
 * Çizimler js/cizim.js'ten (SSArt) gelir; yoksa sayfa yalnızca yazıyla çıkar. DOM yok; Node'da test edilir. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SSKilavuz = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ex = (t, b) => '<div class="kp-ex"><b>' + t + '</b>' + b.replace(/<b>(.*?)<\/b>/g, '“$1”') + '</div>';   // kutuda <b> başlıktır
  const tip = b => '<div class="kp-tip">' + b + '</div>';
  const steps = arr => '<ol>' + arr.map(x => '<li>' + x + '</li>').join('') + '</ol>';
  const list = arr => '<ul>' + arr.map(x => '<li>' + x + '</li>').join('') + '</ul>';

  /** Basit çizgi çizimler (kitap.css .kp-mic): dükkân türünden bağımsız. */
  const ICO = {
    kutu: '<path d="M16 3.5l11 6v13l-11 6-11-6v-13z"/><path d="M5 9.5l11 6 11-6M16 15.5v13M10.5 6.5l11 6"/>',
    kamera: '<path d="M4 10h5.5l2-3.5h9l2 3.5H28v15.5H4z"/><circle cx="16" cy="17.5" r="5"/><path d="M24 13.5h.5"/>',
    etiket: '<path d="M4.5 4.5h11.5l11.5 11.5-11.5 11.5L4.5 16z"/><circle cx="10.5" cy="10.5" r="2"/><path d="M14.5 18.5l4-4"/>',
    grafik: '<path d="M4 27.5h24M8 23.5v-6M14 23.5V12M20 23.5v-8M26 23.5V6"/>',
    defter: '<path d="M7 4h18v24H7z"/><path d="M11 4v24M15 10.5h6M15 15h6M15 19.5h4"/>',
    vitrin: '<path d="M4 12l2.5-7h19L28 12zM6 12v15.5h20V12"/><path d="M10 27.5v-9h6v9M20 18.5h2.5v4H20z"/>',
    anahtar: '<path d="M20.5 4.5a7 7 0 0 0-7.3 9.3L4.5 22.5l5 5 8.7-8.7a7 7 0 0 0 9.3-7.3l-4.2 4.2-4.5-1.5-1.5-4.5z"/>',
    kasa: '<path d="M4 13h24v14H4zM8 13V6h16v7"/><path d="M12 9.5h8M4 20h24M14 23.5h4"/>',
    belge: '<path d="M8 3.5h11l6 6v19H8z"/><path d="M19 3.5v6h6M12 14.5h9M12 18.5h9"/><path d="M13 23.5l2 2 4-4"/>',
    takvim: '<path d="M5 7h22v20.5H5zM5 13h22M11 4v5M21 4v5"/><path d="M11.5 20l3 3 6-5.5"/>',
    onar: '<path d="M6 16a10 10 0 1 1 3 7.1M6 27v-6h6"/><path d="M16 10.5V16l4 2.5"/>',
    ag: '<path d="M11 5h10v7H11zM3.5 20h9v7h-9zM19.5 20h9v7h-9z"/><path d="M16 12v4M8 20v-4h16v4"/>',
    telefon: '<path d="M10 3.5h12v25H10z"/><path d="M14 25h4M14 6.5h4"/>',
    ayar: '<path d="M4 9h13M23 9h5M4 16h4M14 16h14M4 23h11M21 23h7"/><circle cx="20" cy="9" r="3"/><circle cx="11" cy="16" r="3"/><circle cx="18" cy="23" r="3"/>'
  };
  const ico = k => '<div class="kp-ill kp-mic"><svg viewBox="0 0 32 32" aria-hidden="true">' + ICO[k] + '</svg></div>';

  /** Bölümler: k anahtar (metinde [[k]] o bölümün numarası olur), t başlık, a ilk sayfa, b (varsa) ikinci sayfa,
   *  act [eylem, düğme yazısı]. */
  function chapters(A) {
    const ill = (svg, cls) => svg ? '<div class="kp-ill' + (cls ? ' ' + cls : '') + '">' + svg + '</div>' : '';
    const list0 = [
      { k: 'basla', t: 'Başlarken',
        a: ico('vitrin') +
          '<p class="kp-lead">StokShizu dükkânınızın defteridir. Ne kadar malınız var, ne satıldı, kim size borçlu, siz kime borçlusunuz: hepsi tek yerde durur ve kendiliğinden hesaplanır.</p>' +
          '<p>Giyim, elektronik, market, kozmetik, hırdavat, kırtasiye, takı ya da başka bir iş: program ne sattığınıza uyar. İnternet gerekmez; veriler kendi cihazınızda durur.</p>' +
          '<h3>İlk on dakika</h3>' + steps([
            '<b>Ayarlar → Dükkân türü</b>: ne sattığınızı seçin. Yalnızca öneriler değişir, kayıtlarınız değişmez.',
            '<b>Ayarlar → Mağaza</b>: mağaza adınızı ve KDV oranınızı yazın.',
            'Ürünlerinizi ekleyin: elle ([[urun]]), fotoğraftan ([[foto]]) ya da Excel listesinden.']),
        b: '<h3>Bilmeniz gereken üç şey</h3>' + list([
            '<b>Kayıtlar geri alınabilir.</b> Yanlış satış ya da ödeme silinmez, iptal edilir. Kaydettikten hemen sonra çıkan bildirimde <b>Geri al</b> düğmesi vardır.',
            '<b>Her işlem hemen saklanır.</b> Kayıt tamamlanınca bildirim çıkar. Saklanamazsa ekranda uyarı görürsünüz.',
            '<b>Yedek almak size düşer.</b> Program her gün kendi içinde bir kopya tutar, ama cihaz kaybolursa o da gider. Haftada bir yedeği başka yere koyun ([[yedek]]).']) +
          ex('Örnek', 'Sabah dükkânı açtınız. Panel’de bugün ne yapacağınız yazıyor: bir müşterinin ödeme günü gelmiş, iki ürün azalmış, dünkü kasa sayılmamış.') +
          tip('Bu kitapçığı <b>Ayarlar → Kullanım kılavuzu</b>’ndan istediğiniz an açabilirsiniz.'),
        act: ['set:sektor', 'Ayarları aç'] },

      { k: 'ekran', t: 'Ekranı tanıyalım',
        a: '<p class="kp-lead">Ekran üç parçadır: üstte araçlar, ortada çalıştığınız sayfa, altta (bilgisayarda solda) altı sekme.</p>' +
          '<h3>Altı sekme</h3>' + list([
            '<b>Panel</b>: bugünün özeti ve yapılacaklar.',
            '<b>Ürünler</b>: ürünleriniz, arama ve filtreler.',
            '<b>İşlemler</b>: satış, iade, mal kabul, sayım, servis, kasa ve belgeler.',
            '<b>Cari</b>: müşteri ve tedarikçi hesapları.',
            '<b>Raporlar</b>: kâr, giderler, stok değeri ve analizler.',
            '<b>Ayarlar</b>: dükkân türü, mağaza, görünüm, yedek, kılavuz.']) +
          '<h3>Üst çubuk</h3>' + list([
            '<b>Büyüteç</b>: ürün, müşteri, belge no ya da komut arar.',
            '<b>Yıldız</b>: Stok Kurdu. <b>Barkod</b>: kamerayla okutur. <b>Zil</b>: azalan ürünler.']),
        b: '<h3>Her sayfadan satış</h3>' +
          '<p>Sağ alttaki <b>Sat</b> düğmesi hangi sayfada olursanız olun hızlı satışı açar. <b>Mikrofon</b> düğmesi Stok Kurdu ile konuşmayı başlatır ([[kurt]]).</p>' +
          '<h3>Pencereler</h3><p>Bir ürüne, belgeye ya da müşteriye dokununca pencere açılır. Dışına dokunun ya da <b>Kapat</b>’a basın; bilgisayarda Esc de kapatır.</p>' +
          ex('Örnek', 'Müşteri “Mavi gömlekten var mı?” diye sordu. Büyütece “mavi gömlek” yazdınız; stok, fiyat ve fotoğraf karşınıza geldi.') +
          tip('Hareketler yoruyorsa <b>Ayarlar → Görünüm → Sade mod</b>.'),
        act: ['palette', 'Aramayı aç'] },

      { k: 'panel', t: 'Panel',
        a: ill(A ? A.dayScene(new Date().getHours(), 640) : '', 'wide') +
          '<p class="kp-lead">Panel, sabah ilk bakacağınız yerdir. En üstteki özet kartı günün durumunu gösterir.</p>' +
          list([
            '<b>Bugün satış</b> ve <b>bu ay kâr</b>: dokununca ayrıntısı açılır.',
            'Borç takibi açıksa <b>kalan borç</b> ve <b>sıradaki taksit</b>; kapalıysa alacaklarınız ve azalan ürünler.',
            '<b>Bugün yapılacaklar</b>: ödeme günü gelenler, azalan ürünler, geciken servisler ([[hatirlat]]).']),
        b: '<h3>Panelin geri kalanı</h3>' + list([
            '<b>Vitrin</b>: tanıtım videosu ve ürün fotoğrafları ([[vitrin]]).',
            '<b>Akıllı öneriler</b>: en çok hangi gün sattığınız ve rafta bekleyen ürünler ([[fiyat]]).',
            '<b>Servis</b>: teslim edilmeyi bekleyen işler ([[servis]]).',
            '<b>Grafikler</b>: başlığına dokununca açılır.']) +
          '<p><b>Paneli düzenle</b> ile bölümleri gizleyebilir, sırasını değiştirebilirsiniz.</p>' +
          tip('Kullanmadığınız bölümleri gizleyin; Panel kısa olursa her sabah bakarsınız.'),
        act: ['tab:home', 'Paneli göster'] },

      { k: 'urun', t: 'Ürün eklemek',
        a: ico('kutu') +
          '<p class="kp-lead">Her ürünün bir kartı vardır: adı, markası, fiyatı, fotoğrafı ve stoğu. Kart doğruysa satış ve kâr hesabı da doğru çıkar.</p>' +
          steps([
            '<b>Ürün ekle</b>’ye basın (Panel’de ya da Ürünler sayfasında).',
            '<b>Adını</b> yazın. Marka, kategori, renk ve beden ya da ölçü isteğe bağlıdır.',
            '<b>Birimi</b> seçin: adet, çift, paket, kilo, metre…',
            '<b>Alış</b> ve <b>satış</b> fiyatını girin. Satış KDV dahil, alış KDV hariçtir.',
            '<b>Stok</b> miktarını yazın. “Mal kabul” tedarikçiden yeni geldi, “Açılış stoğu” zaten elinizdeydi demektir.',
            '<b>Ürünü kaydet</b>.']),
        b: '<h3>Beden ve renk</h3><p>Aynı ayakkabının 42’si ile 43’ü ayrı stoktur; her birine ayrı kart açın. Böylece hangi numaranın bittiğini bilirsiniz.</p>' +
          '<h3>Barkod ve seri numarası</h3>' + list([
            'Üründeki barkodu okutun. Barkodu yoksa <b>Oluştur</b> deyin; etiketi ürün kartından yazdırın.',
            'Telefon gibi tek tek izlenecek ürünlerde <b>seri numarası takibini</b> açın. Her parça kendi numarasıyla girer ve çıkar.']) +
          ex('Örnek', 'Keten gömlek, mavi, L beden. Alış ₺400, satış ₺750, 6 adet, “Mal kabul”. Kaydettiğiniz an stok 6 olur; tedarikçi seçtiyseniz tutar onun hesabına yazılır.') +
          tip('Listeniz hazırsa <b>Ayarlar → Dosyalar → Şablonu indir</b>: ürünleri Excel’de doldurup tek seferde yükleyin.'),
        act: ['newitem', 'Ürün ekle'] },

      { k: 'foto', t: 'Fotoğraftan ürün eklemek',
        a: ico('kamera') +
          '<p class="kp-lead">Yeni mal geldi, yirmi ürün birden girilecek. Fotoğrafını çekin; program okuyabildiği alanları doldurur: ad, marka, model, renk, beden ya da ölçü ve kategori.</p>' +
          steps([
            '<b>Ürün ekle</b>’yi açın, <b>Fotoğraftan doldur</b>’a basın.',
            'Ürünü ya da kutusunu, yazısı okunacak kadar yakından çekin.',
            'Doldurulan alanlar yeşil çerçeveli olur. Tek tek bakın, yanlışsa düzeltin.',
            'Alış fiyatını ve stoğu siz yazın, kaydedin.']),
        b: '<h3>Toplu ekleme</h3><p><b>Toplu ekle</b> ile birden çok fotoğraf seçin. Her ürün için form sırayla açılır; kaydettikçe sonraki gelir.</p>' +
          '<h3>Ne zaman güvenmeli?</h3>' + list([
            'Kartta <b>Emin</b>, <b>Kısmen emin</b> ya da <b>Tahmin</b> yazar. “Tahmin”de bilgileri mutlaka kontrol edin.',
            'Marka yalnızca ürünün üzerinden okunur; okunamazsa boş kalır.',
            'Fiyat önerisi yalnızca sizin geçmiş satışlarınızdan gelir.']) +
          tip('Tanıma için internet ve <b>Ayarlar → Stok Kurdu</b>’da API anahtarı gerekir; kullanım ücretlidir ve ürün fotoğrafı yapay zekâ hizmetine gönderilir. Anahtar yoksa fotoğraf yine eklenir, yalnızca renk tahmin edilir.'),
        act: ['newitem', 'Fotoğraftan ekle'] },

      { k: 'satis', t: 'Satış yapmak',
        a: ill(A ? A.status('sepet', 'Satış') : '') +
          '<p class="kp-lead">Satışı kaydedince stok düşer, kâr hesaplanır, nakitse kasaya işlenir.</p>' +
          steps([
            'Sağ alttaki <b>Sat</b>’a basın (bilgisayarda F2).',
            'Barkodu okutun ya da ürünü arayıp seçin; liste fiyatı gelir.',
            'Miktarı yazın. Kiloyla ya da metreyle satılan üründe 0,5 gibi yazabilirsiniz.',
            'Pazarlık yaptıysanız fiyatı değiştirin.',
            'Ödeme şeklini seçin: nakit, kart, havale ya da <b>veresiye</b>.',
            '<b>Satışı kaydet</b>.']),
        b: '<h3>Fiyatın altındaki satır</h3><p>Fiyatı yazarken kârınızı görürsünüz. Fiyat zararsız en düşük fiyatın altına inerse satır kırmızı olur.</p>' +
          '<h3>Veresiye</h3><p>Müşterinin adı ve telefonu gerekir. Tutar onun hesabına borç yazılır; ödeyince <b>Para aldım</b> ile kapatırsınız ([[cari]]).</p>' +
          ex('Örnek', 'Kulaklığın liste fiyatı ₺1.200. Müşteriyle ₺1.100’de anlaştınız, kartla ödedi. Fiyatı 1.100 yapıp <b>Kart</b>’ı seçtiniz.') +
          tip('Sesle de olur: “3 kilo elma 90 liraya sattım” ya da “42 numara siyah ayakkabıyı bin iki yüze kartla sattım” ([[kurt]]).'),
        act: ['qsale', 'Hızlı satışı aç'] },

      { k: 'pazarlik', t: 'Pazarlık ve mezat',
        a: ico('etiket') +
          '<p class="kp-lead">Bazı ürünlerin sabit fiyatı olmaz; fiyat satış anında belli olur. Bu bölüm isteğe bağlıdır: <b>Ayarlar → Dükkân türü</b>’nden <b>Mezat ve pazarlıkla satış</b>’ı açın.</p>' +
          steps([
            'Ürün kartında fiyat türünü <b>Mezat · pazarlık</b> yapın.',
            'İsterseniz <b>taban fiyat</b> yazın; altına inince program uyarır.',
            'Satışta fiyat kutusu boş gelir; anlaştığınız fiyatı yazın.',
            'Mezatta sattıysanız satış yerini <b>Mezat</b> seçin ve masrafı (komisyon, ilan) ekleyin.']),
        b: '<h3>Kâr nasıl hesaplanır?</h3><p>Mezat masrafı satıştan düşülür, kalan tutardan kâr bulunur. Hedef hesaplarında son satışların ortalaması kullanılır; ürün hiç satılmadıysa yazdığınız tahmini fiyat.</p>' +
          ex('Örnek', 'Eski bir gramofon mezatta ₺41.500’e çıktı, komisyon ₺2.000. Kâr ₺39.500 üzerinden hesaplanır.') +
          tip('Bölümü kapatırsanız eski mezat kayıtlarınız silinmez, raporlarda durur.'),
        act: ['set:sektor', 'Ayarları aç'] },

      { k: 'kurt', t: 'Stok Kurdu',
        a: '<div class="kp-ill kp-mic"><svg viewBox="0 0 32 32"><path d="M6 2.5l5.6 8h8.8L26 2.5l1.2 11.3 3.3 4.2-6.2 2.6-5 8.4h-6.6l-5-8.4-6.2-2.6 3.3-4.2z"/><path d="M9.8 14.6l3.4 1.6M22.2 14.6l-3.4 1.6M16 18.5v6.3M14.3 25.5h3.4L16 27.4z"/></svg></div>' +
          '<p class="kp-lead">Stok Kurdu programın içindeki yardımcıdır. Sorarsınız yanıtlar, söylersiniz kaydı hazırlar. Yazabilir ya da konuşabilirsiniz.</p>' +
          steps([
            'Üstteki <b>yıldız</b>’a (Ctrl J) ya da <b>mikrofon</b>’a (Ctrl M) basın.',
            'Günlük dille söyleyin: “<b>2 kutu boya 300 liradan nakit sattım</b>”.',
            'Önce <b>özet kartı</b> çıkar: ürün, adet, tutar, ödeme.',
            'Kartı okuyun. “<b>Evet</b>” deyin ya da <b>Onayla</b>’ya basın. “Hayır” derseniz kayıt yapılmaz.']),
        b: '<h3>Neler söyleyebilirsiniz?</h3>' + list([
            '<b>Satış</b>: “Yarım kilo peynir 120 liraya sattım”, “3 defteri 50 liradan sattım”.',
            '<b>Para</b>: “Ayşe Yılmaz’dan 500 lira aldım”, “Toptancıya 12 bin havale ile ödedim”.',
            '<b>Soru</b>: “Kaç kilo elma kaldı?”, “Bu ay ne kadar kâr ettim?”',
            '<b>Ekran ve ayar</b>: “Raporları aç”, “Sade modu aç”.']) +
          '<p>“3 kilo elma 90 liraya” derseniz 90 toplam sayılır. “2 kutu boya 300 liraya” gibi sayılan ürünlerde söylediğiniz fiyat bir tanesinindir; toplamı söylüyorsanız “<b>toplam</b>” deyin.</p>' +
          tip('Uzun ve serbest cümleler için <b>Ayarlar → Stok Kurdu</b>’da API anahtarı gerekir. Anahtar yokken yukarıdaki kısa komutlar yine çalışır.'),
        act: ['voice', 'Stok Kurdu ile konuş'] },

      { k: 'iptal', t: 'Hata, iptal ve iade',
        a: ill(A ? A.status('kopuk', 'Geri al') : '') +
          '<p class="kp-lead">Herkes yanlış girer. StokShizu yanlış satışı ya da ödemeyi silmez, iptal eder; ne olduğunu sonradan da görürsünüz.</p>' +
          list([
            '<b>Hemen fark ettiyseniz</b>: bildirimdeki <b>Geri al</b>.',
            '<b>Sonradan fark ettiyseniz</b>: <b>İşlemler → Belgeler</b>’den belgeyi açıp <b>İptal et</b>. Stok ve kâr eski hâline döner.',
            '<b>Müşteri ürünü geri getirdiyse</b>: <b>İşlemler → İade</b>.']),
        b: '<h3>Basılı tutulan düğmeler</h3><p>İptal ve silme düğmeleri tek dokunuşla çalışmaz. Düğme dolana kadar basılı tutun.</p>' +
          ex('Örnek', 'Satışı ₺1.200 yerine ₺120 girdiniz. <b>Geri al</b>’a bastınız; satış iptal oldu, stok geri geldi. Doğru fiyatla yeniden sattınız.') +
          tip('Kapanmış bir ayın kayıtları değişmez (<b>Ayarlar → Dönem kapama</b>).'),
        act: ['tab:tx', 'İşlemleri aç'] },

      { k: 'cari', t: 'Müşteri ve tedarikçi hesapları',
        a: ico('defter') +
          '<p class="kp-lead">Cari, kimden ne kadar alacağınız, kime ne kadar borcunuz olduğunu tutar.</p>' +
          '<h3>Dört işlem</h3>' + list([
            '<b>Para aldım</b>: müşteri ödeme yaptı.',
            '<b>Para ödedim</b>: tedarikçiye ödeme yaptınız.',
            '<b>Onun borcunu artır</b>: karşı tarafa borç yazar.',
            '<b>Bizim borcumuzu artır</b>: kendinize borç yazar.']),
        b: '<p>Bakiyenin yanında <b>bize borçlu</b> ya da <b>biz borçluyuz</b> yazar. Hesabın dökümü, vadesi ve PDF’i cari kartındadır.</p>' +
          ex('Örnek', 'Ayşe Hanım ₺6.000’lik alışverişi veresiye yaptı. İki hafta sonra ₺2.500 getirdi: <b>Para aldım</b> → 2.500. Hesabında ₺3.500 kaldı.') +
          tip('Geciken alacakların dökümü <b>Cari</b> sayfasındaki <b>Alacak yaşı</b> bölümündedir.'),
        act: ['tab:cari', 'Cariyi aç'] },

      { k: 'borc', t: 'Borcu takip etmek',
        a: ill(A ? A.moon(.5) : '') +
          '<p class="kp-lead">Malı borçla alıyorsanız program borcun ne kadar kaldığını ve ne zaman biteceğini hesaplar. Bu bölüm isteğe bağlıdır: <b>Ayarlar → Dükkân türü → Borç ve taksit takibi</b>.</p>' +
          '<h3>Borcu girmek</h3>' + steps([
            '<b>Cari</b>’de tedarikçiyi açın, yoksa ekleyin.',
            '<b>Açılış bakiyesi → biz borçluyuz</b> → tutar. Borç dövizliyse para birimini seçin.',
            'Bundan sonra açık hesap aldığınız mal borca kendiliğinden eklenir.']),
        b: '<h3>Panelde ne görürsünüz?</h3>' + list([
            '<b>Borç kapanışı</b>: borcun yüzde kaçını ödediniz.',
            '<b>Tahmini bitiş</b>: son üç ayın ödeme hızına göre; ödedikçe değişir.',
            '<b>Dövizli borç</b>: kendi parasıyla izlenir, kur farkı ayrıca yazar.']) +
          ex('Örnek', 'Borç ₺280.000, ödenen ₺70.000: borcun dörtte biri kapandı. Ayda ₺10.000 ödüyorsanız kalan yaklaşık 21 ayda biter.') +
          tip('Bölüm kapalıyken de borçlarınız Cari sayfasında durur.'),
        act: ['tab:cari', 'Cariyi aç'] },

      { k: 'plan', t: 'Ödeme planı ve ödeme',
        a: ill(A ? A.status('plan', 'Plan') : '') +
          '<p class="kp-lead">Ödeme planı, tedarikçiyle anlaştığınız taksitlerin takvimidir. Bakiyeyi değiştirmez; günü gelince hatırlatır.</p>' +
          steps([
            '<b>Panel → Ödeme planı</b> bölümünden taksit ekleyin.',
            'Toplam tutarı, taksit sayısını ve ilk tarihi yazın.',
            'Günü gelince taksidin yanındaki <b>Öde</b>’ye basın; tutarı dolu bir ödeme fişi açılır.']),
        b: '<p>Tedarikçi kartındaki <b>Ödeme dökümü</b>, borcu, ödenenleri ve kalan taksitleri tek sayfalık PDF yapar. Hesaplaşırken işinize yarar.</p>' +
          ex('Örnek', '₺120.000 borç, 12 taksit, ilki 10 Kasım. Her ayın 10’unda ₺10.000 ödersiniz; program yaklaşan taksidi Panel’de gösterir.') +
          tip('Plansız ödeme de yazabilirsiniz: <b>Cari → Para ödedim</b>.'),
        act: ['slip:ode', 'Ödeme gir'] },

      { k: 'hedef', t: 'Bu ay kaç ürün satmalıyım?',
        a: ill(A ? A.hourglass(.5, .4) : '') +
          '<p class="kp-lead">Borç takibi açıksa program, bu ayın taksitleri için kaç ürün satmanız gerektiğini hesaplar: taksitler, ürün başına ortalama kârınıza bölünür.</p>' +
          ex('Örnek', 'Bu ay taksit ₺10.000, ürün başına ortalama kârınız ₺200. Hedef 50 ürün. Ayın 20’sinde 40 ürün sattınız; 10 kaldı.'),
        b: '<h3>Rafta bekleyen para</h3><p>90 günden uzun süredir satılmayan ürünler ve bunlara bağlı para ayrı bir kartta durur. Yanlarında <b>zararsız en düşük fiyat</b> yazar: maliyet artı KDV. Bunun altında satarsanız zarar edersiniz.</p>' +
          tip('Hedef ortalamadır. Çok ucuz ve çok pahalı ürünleri birlikte satıyorsanız adede değil kâra bakın.'),
        act: ['tab:home', 'Paneli göster'] },

      { k: 'sim', t: 'Ya şöyle olursa?',
        a: ill(A ? A.mechanism(.75) : '') +
          '<p class="kp-lead">“Ayda beş ürün fazla satsam borç ne zaman biter?” “Fiyatı biraz artırsam?” Simülatör bu soruları kaydırıcılarla yanıtlar.</p>' +
          steps([
            'Panel’de <b>Ya şöyle olursa?</b>’ya basın.',
            'Başlangıç değerleri son üç ayınızdan gelir.',
            'Kaydırıcıları oynatın: aylık satış, fiyat farkı, borca ayrılan pay, ek ödeme.',
            'Bitiş tarihi anında değişir.']),
        b: '<h3>Hazır senaryolar</h3><p>Aylık satışı artırma, fiyatı %10 artırma ve kârın tamamını borca ayırma tek dokunuşla denenir. <b>Bugünkü duruma dön</b> başa alır.</p>' +
          tip('Simülatör yalnızca “ne olurdu?” sorusunu yanıtlar. Fiyatlarınız ve ödeme planınız değişmez.'),
        act: ['sim', 'Simülatörü aç'] },

      { k: 'fiyat', t: 'Akıllı fiyat ve öneriler',
        a: ico('grafik') +
          '<p class="kp-lead">Program geçmiş satışlarınıza bakarak fiyat aralığı ve raftaki ürünler için öneri verir.</p>' +
          '<h3>Ürün kartında “Akıllı fiyat”</h3>' + list([
            '<b>Satış aralığı</b>: bu ürün daha önce kaça satıldı. Az satış varsa aynı markaya bakılır.',
            '<b>Zararsız en düşük</b>: pazarlıkta bu fiyatın altına inmeyin.']),
        b: '<h3>Paneldeki “Akıllı öneriler”</h3>' + list([
            '<b>Ne zaman satıyorsunuz</b>: haftanın günlerine göre çubuklar.',
            '<b>Rafta bekleyenler</b>: uzun süredir satılmayan ürün için ilan hazırlama ya da fiyatı gözden geçirme önerisi.']) +
          ex('Örnek', 'Bir mont 130 gündür rafta. Öneri fiyatı düşürmek; kartta inebileceğiniz en düşük fiyat da yazıyor.') +
          tip('Gün önerileri en az 8 satıştan sonra güvenilir olur.'),
        act: ['tab:home', 'Önerileri göster'] },

      { k: 'cek', t: 'Çek ve senet',
        a: ico('takvim') +
          '<p class="kp-lead">Aldığınız ve verdiğiniz çek ile senetlerin gününü program hatırlatır.</p>' +
          list([
            '<b>Para aldım</b> ya da <b>Para ödedim</b>’de ödeme şeklini <b>Çek</b> ya da <b>Senet</b> seçin, vadeyi yazın.',
            'Vadesine iki gün kala Panel’de görünür.',
            'Günü gelince <b>Sonucu yaz</b>: bankaya geçti, nakit aldım, başkasına verdim ya da karşılıksız çıktı.',
            'Karşılıksız çıkarsa borç kendiliğinden yeniden açılır.']),
        b: '<h3>Hepsi nerede?</h3><p><b>Cari</b> sekmesindeki <b>Çek ve senet</b> kartında. Yanlış yazdığınız sonucu aynı yerden geri alabilirsiniz.</p>' +
          tip('Sonucu yazılmış bir çekin fişi tek başına iptal edilemez; önce sonucu geri alın.'),
        act: ['tab:cari', 'Cari hesapları aç'] },

      { k: 'cesit', t: 'Beden, renk ve son kullanma',
        a: ico('etiket') +
          '<p class="kp-lead">Aynı ürünün bedenleri ve renkleri listede tek satırda durur, her birinin stoğu ayrıdır.</p>' +
          list([
            'Ürünü açıp <b>Beden / renk çeşidi ekle</b>’ye dokunun.',
            'Bedenleri ve renkleri virgülle yazın: S, M, L ya da 36-42.',
            'Elinizdeki adetleri girip kaydedin. Her çeşidin barkodu ayrı olabilir.']),
        b: '<h3>Son kullanma tarihi</h3><p>Ürünü düzenlerken <b>Son kullanma tarihini takip et</b>’i açın. Tarihi mal kabulde ya da ürün kartında yazın; 30 gün kala Panel’de uyarı çıkar.</p>' +
          tip('Satarken tarih sorulmaz. Program önce tarihi yakın olanın satıldığını kabul eder; rafta kalmayanı siz listeden çıkarabilirsiniz.'),
        act: ['tab:stock', 'Ürünleri aç'] },

      { k: 'sube', t: 'Şube, kampanya ve terazi',
        a: ico('vitrin') +
          '<p class="kp-lead">İkinci dükkânınız varsa stoğu ayrı tutar, ürünleri aralarında aktarırsınız.</p>' +
          list([
            '<b>Ayarlar → Şubeler</b>’den şubeyi ekleyin.',
            'Her cihazda o cihazın hangi şubede olduğunu seçin.',
            'Ürün kartında <b>Başka şubeye aktar</b>’a dokunun.']) +
          tip('Müşteri hesapları ve kasa ortaktır. Birden çok cihazda önce hepsinde uygulamayı güncelleyin.'),
        b: '<h3>Kampanya ve özel fiyat</h3><p><b>Ürünler → Kampanyalar</b>’dan tarihli indirim açın. Müşteriye özel fiyat, müşterinin kartındadır. İkisi üst üste binmez; ucuz olan uygulanır.</p>' +
          '<h3>Terazi barkodu</h3><p><b>Ayarlar → Terazi barkodu</b>’nu açıp ürün kartına tartıdaki numarayı yazın. Etiketi okutunca kilosu fişe gelir.</p>',
        act: ['set:sube', 'Şube ayarları'] },

      { k: 'servis', t: 'Servis',
        a: ico('anahtar') +
          '<p class="kp-lead">Müşterinin tamire ya da bakıma bıraktığı ürün burada izlenir: kimin, neyi var, ne zaman hazır, ne kadar ödeyecek.</p>' +
          steps([
            '<b>İşlemler → Servis</b>’te yeni kayıt açın. Müşteriyi, ürünü ve şikâyeti yazın; fotoğraf ekleyebilirsiniz.',
            'Söz verdiğiniz günü ve tahmini ücreti girin.',
            'İş ilerledikçe durumu değiştirin: <b>Kabul edildi, Onay bekliyor, Tamirde, Hazır</b>.',
            'Hazır olunca müşteriye mesaj hazırlayın; WhatsApp’ta siz gönderirsiniz.',
            'Teslim ederken işçiliği ve alınan parayı yazın.']),
        b: list([
            '<b>Stoktan parça kullan</b>: kullanılan parça stoktan düşer, ücrete eklenir. Satış raporuna satış olarak girmez.',
            '<b>Kapora al</b>: teslimden önce alınan para.',
            '<b>Eksik ödeme</b>: kalan tutar müşterinin hesabına borç yazılır.',
            '<b>Garanti kapsamında</b>: müşteriden ücret alınmaz, parça yine stoktan düşer.',
            '<b>Teslim fişi (PDF)</b>: müşteriye verebileceğiniz yazılı kayıt.']) +
          ex('Örnek', 'Telefonun ekranı değişecek: ₺500 kapora aldınız, ekranı stoktan kullandınız. Teslimde kapora toplam ücretten düşüldü.') +
          tip('Yapılmayan iş silinmez; <b>Tamir edilmedi, iade et</b> ile kapanır.'),
        act: ['srvgo', 'Servisi aç'] },

      { k: 'kasa', t: 'Kasa ve giderler',
        a: ico('kasa') +
          '<p class="kp-lead">Kasa, çekmecede ne kadar nakit olması gerektiğini hesaplar. Akşam sayar, farkı görürsünüz.</p>' +
          steps([
            '<b>İşlemler → Kasa</b>: ilk kez çekmecedeki parayı yazıp <b>Kasayı başlat</b>’a basın.',
            'Gün içinde nakit satış, tahsilat ve ödemeler kendiliğinden işlenir.',
            'Akşam <b>Kasayı say ve günü kapat</b>: banknotları sayın ya da toplamı yazın.',
            'Fark varsa nedenini yazın, <b>Günü kapat</b>’a basın.']) +
          '<p>Bankaya para yatırmak, kasaya para koymak ve döviz bozdurmak için ayrı düğmeler vardır. Bunlar kârı değiştirmez.</p>',
        b: '<h3>Giderler</h3><p><b>Gider ekle</b> ile kira, fatura, maaş gibi masrafları yazın. <b>Her ay hatırlat</b>’ı seçerseniz günü gelince önerilir; siz onaylamadan yazılmaz.</p>' +
          '<h3>Net kâr</h3><p><b>Raporlar → Kâr / zarar</b> altında: brüt kâr, artı servis geliri, eksi giderler. Mal alımını gider yazmayın; maliyete zaten girer.</p>' +
          ex('Örnek', 'Olması gereken ₺4.350, saydığınız ₺4.300. Fark ₺50 eksik. Neden olarak “bozuk para verildi” yazıp günü kapattınız.') +
          tip('Yanlış girilen gider silinmez, iptal edilir. Kapanan günler Kasa sayfasında listelenir.'),
        act: ['tab:tx', 'İşlemleri aç'] },

      { k: 'belge', t: 'Garanti belgesi ve bilgi fişi',
        a: ico('belge') +
          '<p class="kp-lead">Satıştan sonra müşteriye iki belge hazırlayabilirsiniz: garanti belgesi ve bilgi fişi. Resim ya da PDF olarak kaydedilir, paylaşılır.</p>' +
          steps([
            '<b>Ayarlar → Belge ve garanti</b>: adres, telefon ve garanti koşullarını bir kez doldurun.',
            'Ürün kartında <b>garanti</b> süresini ay olarak yazın.',
            'Satış belgesini açın: <b>Garanti belgesi hazırla</b> ya da <b>Bilgi fişi hazırla</b>.',
            '<b>Paylaş</b>, <b>PDF kaydet</b> ya da <b>Görseli kaydet</b>.']),
        b: list([
            'Seri takipli üründe her parçanın kendi belgesi olur.',
            'Satış iptal edildiyse ya da ürün iade geldiyse garanti belgesi verilmez.',
            'Belge bir kez verilince süresi sabitlenir; ürün kartını sonradan değiştirmek onu değiştirmez.',
            '<b>WhatsApp taslağı aç</b> yalnızca yazıyı hazırlar; dosyayı siz ekler, siz gönderirsiniz.']) +
          tip('<b>Bilgi fişi mali belge değildir</b>; fatura ya da yazarkasa fişinin yerine geçmez. Garanti koşulları metni de bir şablondur: vermeden önce mağazanıza ve yasaya uyduğunu kontrol edin.'),
        act: ['set:belge', 'Belge ayarları'] },

      { k: 'hatirlat', t: 'Hatırlatmalar',
        a: ico('takvim') +
          '<p class="kp-lead">Panel’deki <b>Bugün yapılacaklar</b> listesi kayıtlarınızdan kendiliğinden oluşur. Siz ayrıca not yazmazsınız.</p>' +
          list([
            'Ödeme günü gelen ya da geciken müşteriler',
            'Sizin ödeyeceğiniz taksitler ve aylık giderler',
            'Azalan ürünler ve günü gelen siparişler',
            'Söz verilen günü gelen servis işleri',
            'Sayılmamış kasa ve geciken yedek']) +
          '<p>Her satırda işi bitirecek düğme vardır. <b>Ertele</b> ile bir gün ya da bir hafta sonraya bırakın.</p>',
        b: '<h3>Müşteriye mesaj</h3><p><b>Hatırlat</b>’a basınca kibar bir mesaj hazırlanır. Okuyun, isterseniz değiştirin, WhatsApp ya da SMS’te açın. <b>Hiçbir mesaj kendiliğinden gitmez.</b></p>' +
          '<h3>Telefon bildirimi</h3><p>Android uygulamasında <b>Ayarlar → Hatırlatmalar → Bildirim gönder</b>. Günde en fazla bir bildirim gelir; saatini siz seçersiniz. Ad ve tutar, siz açmadıkça bildirimde görünmez.</p>' +
          tip('İstemediğiniz konuları aynı yerden kapatabilirsiniz.'),
        act: ['set:hatirlat', 'Hatırlatma ayarları'] },

      { k: 'rapor', t: 'Raporlar ve ay hikâyesi',
        a: ill(A ? A.constellation([{ id: 'a', ts: 1, amt: 3 }, { id: 'b', ts: 2, amt: 8 }, { id: 'c', ts: 3, amt: 5 }, { id: 'd', ts: 4, amt: 2 }, { id: 'e', ts: 5, amt: 6 }, { id: 'f', ts: 6, amt: 4 }, { id: 'g', ts: 7, amt: 9 }], { w: 360, h: 150, maxAmt: 9, label: 'Örnek takımyıldız' }) : '', 'wide') +
          '<p class="kp-lead">Raporlar işin bütününü gösterir: ne kazandınız, stok ne kadar değerli, hangi ürünler satılıyor, hangileri bekliyor.</p>' +
          list(['<b>Kâr / zarar</b>, <b>Giderler</b>, <b>Ciro trendi</b>', '<b>Stok değeri</b>, <b>Çok / az satan</b>, <b>Ölü stok</b>', '<b>Sipariş önerisi</b>: neyi, kaç adet almalısınız', 'Raporlar PDF ve Excel olarak alınabilir.']),
        b: '<h3>Ay hikâyesi</h3><p>Raporlar’ın üstündeki ay halkasına dokunun. Ayın özeti sayfa sayfa açılır: satışlar, kâr, en çok satan ürün ve en yüksek satış.</p>' +
          list(['Sağa dokunun: ileri. Sola dokunun: geri. Basılı tutun: durur.', 'Son sayfada <b>Görsel olarak kaydet</b> ve <b>Paylaş</b>.']) +
          tip('Görselde cironuz ve kârınız yazar. Paylaşmadan önce kime gönderdiğinize bakın.'),
        act: ['story', 'Bu ayın hikâyesi'] },

      { k: 'vitrin', t: 'Vitrin ve ilan kartı',
        a: ico('vitrin') +
          '<p class="kp-lead">Vitrin modu, tezgâhtaki ya da camdaki ekran içindir: tanıtım videosu ve stoktaki ürünlerin fotoğrafları sırayla döner.</p>' +
          list([
            'Panelin tepesindeki vitrini tam ekran yapın; dokununca kapanır.',
            '<b>Ayarlar → Vitrin</b>: video, slayt gösterisi, fiyatı göster ya da gizle.']),
        b: '<h3>İlan kartı</h3><p>Ürün kartındaki <b>İlan kartı</b>, sosyal medya ve WhatsApp için hazır bir görsel yapar: fotoğraf, ad ve isterseniz fiyat. <b>Paylaş</b> ile gönderirsiniz.</p>' +
          ex('Örnek', 'En çok cumartesi satıyorsunuz. Cuma akşamı yeni gelen üç ürünün ilan kartını paylaştınız.') +
          tip('Fotoğrafı düz bir zeminde, gün ışığında çekin; ilan kartı da vitrin de aynı fotoğrafı kullanır.'),
        act: ['vitrin', 'Vitrin modunu aç'] },

      { k: 'gorunum', t: 'Görünüm, ses ve titreşim',
        a: ico('ayar') +
          '<p class="kp-lead">Programı gözünüze ve kulağınıza göre ayarlayın. Hepsi <b>Ayarlar → Görünüm</b>’dedir ve yalnızca o cihazda geçerlidir.</p>' +
          list([
            '<b>Tema</b>: koyu, açık ya da telefonunuzun ayarı.',
            '<b>Yazı boyutu</b>: Normal, Büyük, Çok büyük.',
            '<b>Sade mod</b>: hareketler durur; eski telefonlarda rahatlatır.',
            '<b>Saate göre renk</b>: günün saatine göre vurgu rengi değişir.',
            '<b>Sesler</b> ve <b>titreşim</b>: satışta ve ödemede kısa bir işaret verir.']),
        act: ['set:gorunum', 'Görünüm ayarları'] },

      { k: 'yedek', t: 'Yedek ve sağlık',
        a: ill(A ? A.status('yedek', 'Yedek') : '') +
          '<p class="kp-lead">Verileriniz cihazınızdadır. Cihaz bozulur ya da kaybolursa sizi kurtaracak tek şey, başka yerdeki bir yedektir.</p>' +
          '<p>Hepsi <b>Ayarlar → Yedek ve veri</b>’dedir:</p>' + list([
            '<b>Yedek kodu oluştur</b>: kayıtlar bir metne çevrilir. Kendinize gönderin. Yeni cihazda <b>Koddan geri yükle</b>.',
            '<b>Dosya ile yedekleme</b>: dosyayı indirin, USB belleğe ya da buluta koyun.',
            '<b>Fotoğraflı yedek</b>: ürün fotoğrafları yalnızca bu dosyaya girer, koda girmez.',
            '<b>Parola koy</b>: yedekleri yalnız siz açarsınız. Parolayı unutursanız o yedek açılamaz.',
            '<b>Otomatik yedek</b> (telefon uygulaması): bir klasör seçin, her gün ilk açılışta oraya yedek alınır.']),
        b: '<h3>Sağlık</h3><p><b>Ayarlar → Sağlık</b> kayıtlarda sorun var mı bakar; varsa <b>Onar</b> düğmesi çıkar. Beklenmeyen hatalar da orada listelenir.</p>' +
          ex('Örnek', 'Her cuma kapanışta yedek alıp dosyayı USB belleğe kopyalıyorsunuz. Telefon bozulsa en fazla bir haftalık kaydı yeniden girersiniz.') +
          tip('Yedekte müşteri adları, telefonları ve borçları vardır. Herkese açık yerde bırakmayın.'),
        act: ['set:yedek', 'Yedek ayarları'] },

      { k: 'eski', t: 'Eski kayıtları düzelt',
        a: ico('onar') +
          '<p class="kp-lead">Eski sürümlerden kalan iki tür kayıt düzeltilebilir: kapanmış dövizli hesaplardaki kur farkı ve stokla uyuşmayan seri listesi.</p>' +
          steps([
            '<b>Ayarlar → Sağlık</b>’ta <b>Eski sürümden kalanlar</b> satırına bakın. Düzeltilecek kayıt yoksa öyle yazar.',
            '<b>Listeyi gör</b>’e basın; her satırda önceki ve sonraki durum vardır.',
            'Doğru bulduklarınızı işaretleyip <b>Seçilenleri düzelt</b>’e basın.']) +
          '<p>İşaretlemedikleriniz olduğu gibi kalır. Yanlış olduysa bildirimdeki <b>Geri al</b>’a basın.</p>' +
          tip('“Elle bakılacaklar” için program karar vermez. Raftaki ürünü sayın ya da hesap dökümünü karşılaştırın.'),
        act: ['set:saglik', 'Sağlık bölümü'] },

      { k: 'merkez', t: 'Merkeze bağlan',
        a: ico('ag') +
          '<p class="kp-lead">Birden çok telefon aynı kayıtlarla çalışacaksa dükkândaki bir bilgisayar merkez olur. İnternet hesabı gerekmez; aynı Wi-Fi yeter.</p>' +
          steps([
            'Bilgisayara StokShizu sunucusunu kurun ve çalıştırın (adımları programla gelen <b>sunucu.md</b> belgesindedir).',
            'O bilgisayarda <b>localhost:8480/bagla</b> sayfasını açın.',
            'Telefonda <b>Ayarlar → Merkeze bağlan → QR kodu okut</b>.',
            'Telefonun gösterdiği parmak izini bilgisayardakiyle karşılaştırın. <b>Aynı değilse onaylamayın.</b>',
            'Kullanıcı adınız ve parolanızla girin.']),
        b: list([
            'Telefonda kayıt varsa önce kopyası alınır, sonra ne yapılacağı sorulur. İki ayrı kayıt birleştirilmez.',
            'Merkez kapalıyken bağlı telefonda işlem yapılamaz.',
            'Herkesin yetkisi ayrıdır. Kasiyer satış yapar; alış fiyatını ve kârı görmez.',
            '<b>Merkezden ayrıl</b> derseniz telefon kendi eski kayıtlarına döner.']) +
          tip('QR kod dükkânın anahtarıdır; fotoğrafını kimseye göndermeyin. <b>Merkeze bağlan</b> yalnızca Android uygulamasında görünür. Diğer telefonlar aynı QR kodu tarayıcıyla açabilir.'),
        act: ['set:merkez', 'Ayarları aç'] },

      { k: 'telefon', t: 'Telefon uygulaması',
        a: ico('telefon') +
          '<p class="kp-lead">StokShizu’nun Android uygulaması aynı programdır; telefonun kendi özelliklerini de kullanır.</p>' +
          list([
            '<b>Geri tuşu</b>: önce açık pencereyi kapatır, sonra Panel’e döner. Panel’deyken iki kez basınca çıkar.',
            '<b>Kamera</b> fotoğraf çeker, <b>Galeri</b> hazır fotoğraf seçtirir.',
            'Kaydettiğiniz dosyalar <b>İndirilenler / StokShizu</b> klasörüne gider.',
            '<b>Uygulama kilidi</b>: Ayarlar’dan PIN koyun; parmak iziyle de açılır. Kurtarma kodunu kâğıda yazın.',
            '<b>Fiş yazıcısı</b>: Bluetooth yazıcınızı eşleştirip Ayarlar → Belge’den seçin; bilgi fişini basar.',
            'Hatırlatmalar uygulama kapalıyken de bildirim olarak gelebilir ([[hatirlat]]).']),
        b: '<h3>Eski uygulamadan geçiş</h3>' + steps([
            'Eskisinde <b>Yedek kodu oluştur</b>, kodu kendinize gönderin.',
            'Yenisinde <b>Koddan geri yükle</b>; ürün ve belge sayılarını karşılaştırın.',
            'Fotoğraflar koda girmez; <b>Fotoğraflı yedek</b> dosyasını ayrıca yükleyin.',
            'Her şey tamamsa eskisini birkaç gün sonra silin. Satışı yalnızca yenisine girin.']) +
          tip('Uygulamayı silmek kayıtları da silebilir. Telefon değiştirmeden ya da uygulamayı silmeden önce yedek alın.'),
        act: ['set:yedek', 'Yedek al'] },

      { k: 'kisayol', t: 'Kısayollar ve hareketler',
        a: '<p class="kp-lead">Bilgisayarda klavye, telefonda parmak hareketleri işinizi hızlandırır.</p>' +
          '<div class="kp-keys"><kbd>Ctrl K</kbd><span>Her şeyi ara</span><kbd>Ctrl J</kbd><span>Stok Kurdu’na yaz</span><kbd>Ctrl M</kbd><span>Stok Kurdu ile konuş</span>' +
          '<kbd>F2</kbd><span>Yeni satış</span><kbd>F3</kbd><span>Ürün ara</span><kbd>F4</kbd><span>Tahsilat</span><kbd>F6</kbd><span>Mal kabul</span><kbd>F8</kbd><span>Açık fişi kaydet</span>' +
          '<kbd>Alt 1…6</kbd><span>Sekmeler</span><kbd>Esc</kbd><span>Pencereyi kapat</span><kbd>?</kbd><span>Kısayol listesi</span></div>' +
          '<h3>Dokunma</h3>' + list([
            'Ürün satırını <b>sağa kaydırın</b>: satışa ekler. <b>Sola kaydırın</b>: düzenler.',
            'Kırmızı düğmeleri <b>basılı tutun</b>.']),
        act: ['palette', 'Aramayı aç'] },

      { k: 'sss', t: 'Sık sorulanlar',
        a: '<h3>Stok eksiye düştü, neden?</h3><p>Satış, stok girişinden önce yapılmış. <b>İşlemler → Sayım</b> ile doğru miktarı girin.</p>' +
          '<h3>Dükkân türünü değiştirirsem ne olur?</h3><p>Öneriler ve örnekler değişir. Ürünleriniz, kategorileriniz ve kayıtlarınız olduğu gibi kalır.</p>' +
          '<h3>Panelde borç bölümü yok.</h3><p><b>Ayarlar → Dükkân türü</b>’nden <b>Borç ve taksit takibi</b>’ni açın.</p>' +
          '<h3>Borcun bitiş tarihi neden değişiyor?</h3><p>Son üç ayın ödeme hızından hesaplanır; her ödemede güncellenir.</p>',
        b: '<h3>“Kaydedilemedi” yazıyor.</h3><p><b>Tekrar dene</b>’ye basın. Sürerse yedek alın ve <b>Ayarlar → Sağlık</b>’a bakın.</p>' +
          '<h3>Fotoğraftan tanımıyor.</h3><p>İnterneti ve <b>Ayarlar → Stok Kurdu</b>’daki anahtarı kontrol edin.</p>' +
          '<h3>Mikrofon çalışmıyor.</h3><p>Mikrofon izni verin ya da klavyenizdeki mikrofonla söyleyin.</p>' +
          '<h3>Telefon yavaş.</h3><p><b>Ayarlar → Görünüm → Sade mod</b>.</p>' +
          tip('Aradığınızı bulamadıysanız Stok Kurdu’na sorun: “Geçen ay en çok ne sattım?”'),
        act: ['set:saglik', 'Sağlık bölümü'] }
    ];
    const no = {}; list0.forEach((c, i) => { no[c.k] = i + 1; });
    const ref = h => h && h.replace(/\(\[\[(\w+)\]\]\)/g, (m, k) => '(Bölüm ' + no[k] + ')');
    return list0.map(c => Object.assign(c, { a: ref(c.a) }, c.b ? { b: ref(c.b) } : {}));
  }

  function pages(o) {
    o = o || {};
    const A = o.ART || null, ch = chapters(A), out = [];
    const foot = (n, label) => '<div class="kp-foot"><span>' + esc(label || 'StokShizu Kılavuzu') + '</span><span>' + n + '</span></div>';
    const act = c => c.act ? '<button class="kp-act" type="button" data-kb-act="' + esc(c.act[0]) + '">' + esc(c.act[1]) + '</button>' : '';
    // 0) kapak
    out.push({ cls: 'kb-cover', html: '<div class="kp kp-cover"><div class="kp-logo"><i class="shizu-ikon"></i></div><small class="kp-k">Stok · satış · cari</small><h2>StokShizu<br>Kullanım Kılavuzu</h2>' +
      ico('kutu') + '<p>' + esc(o.company || 'Dükkânınızın defteri') + '</p><small>Sürüm ' + esc(o.version || '') + '</small></div>' });
    // 1) önsöz
    out.push({ html: '<div class="kp"><small class="kp-k">Önsöz</small><h2>Bu kitapçık nasıl okunur?</h2>' +
      '<p class="kp-lead">Her bölüm bir konuyu baştan sona anlatır: önce ne işe yaradığını, sonra adım adım nasıl yapılacağını, ardından dükkândan bir örnek ve bir ipucu.</p>' +
      list(['Sayfayı çevirmek için <b>sağ kenara dokunun</b> ya da sağdan sola kaydırın; geri için sol kenar.',
        'Bilgisayarda <b>← →</b> tuşları, <b>Home</b> kapak, <b>End</b> son sayfa.',
        'Üstteki <b>İçindekiler</b> düğmesi içindekilere götürür; bir bölüme dokununca kitap oraya çevrilir.',
        'Bölüm sonundaki düğme o ekranı <b>uygulamada açar</b>; okuduğunuzu hemen deneyin.']) +
      tip('Kitap kaldığınız sayfayı hatırlar. Yeniye başlıyorsanız Bölüm 1’den, belli bir işi arıyorsanız içindekilerden başlayın.') + foot(2) + '</div>' });
    // 2) içindekiler: önce bölümlerin sayfa numaraları hesaplanır (içindekiler sayfa başına en çok 10 bölüm)
    const tocPages = Math.ceil(ch.length / 10), first = 2 + tocPages, start = [];
    let pg = first; ch.forEach(c => { start.push(pg); pg += c.b ? 2 : 1; });
    const row = (c, i) => '<li data-kb-go="' + start[i] + '" tabindex="0"><span>' + (i + 1) + '. ' + esc(c.t) + '</span><i></i><em>' + (start[i] + 1) + '</em></li>';
    const half = Math.ceil(ch.length / tocPages);
    for (let t = 0; t < tocPages; t++) {
      const part = ch.slice(t * half, (t + 1) * half);
      out.push({ html: '<div class="kp"><small class="kp-k">İçindekiler</small><h2>' + (t ? 'Bölümler (devam)' : 'Bölümler') + '</h2><ol class="kp-toc">' +
        part.map((c, k) => row(c, t * half + k)).join('') + '</ol>' + foot(out.length + 1) + '</div>' });
    }
    // bölümler
    ch.forEach((c, i) => {
      const head = '<small class="kp-k">Bölüm ' + (i + 1) + '</small><h2>' + esc(c.t) + '</h2>';
      if (c.b) {
        out.push({ html: '<div class="kp">' + head + c.a + '<div class="kp-more">devamı sonraki sayfada ›</div>' + foot(out.length + 1, c.t) + '</div>' });
        out.push({ html: '<div class="kp"><small class="kp-k">Bölüm ' + (i + 1) + ' · devam</small>' + c.b + act(c) + foot(out.length + 1, c.t) + '</div>' });
      } else out.push({ html: '<div class="kp">' + head + c.a + act(c) + foot(out.length + 1, c.t) + '</div>' });
    });
    // arka kapak (çift sayıya tamamla)
    if ((out.length + 1) % 2) out.push({ html: '<div class="kp"><small class="kp-k">Notlar</small><h2>Notlarınız için</h2>' + '<div style="flex:1;background:repeating-linear-gradient(transparent 0 1.9em,#e2d7bf 1.9em calc(1.9em + 1px))"></div>' + foot(out.length + 1) + '</div>' });
    out.push({ cls: 'kb-cover', html: '<div class="kp kp-cover"><div class="kp-logo"><i class="shizu-ikon"></i></div><p>İyi satışlar.</p><small class="kp-k">' + esc(o.company || 'StokShizu') + '</small></div>' });
    return out;
  }
  return { pages, chapters };
});

