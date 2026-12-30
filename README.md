<div align="center">

<img src="docs/assets/readme/hero-tr.jpg" width="100%" alt="StokShizu: dükkânın stoku, satışı, veresiyesi, servisi ve kasası tek uygulamada">

**Türkçe** · [English](README.en.md)

**Android 8+ ve tarayıcı**  ·  **İnternetsiz çalışır**  ·  **Reklam ve üyelik yok**  ·  **GPL-3.0**

[Ekranlar](#ekranlar) · [Neler yapar](#neler-yapar) · [Kurulum](#kurulum) · [İlk gün](#ilk-gun) · [Gizlilik](#gizlilik) · [Çoklu cihaz](#coklu-cihaz) · [Geliştirme](#gelistirme) · [Sürümler](https://github.com/shizukaprotect/stokshizu/releases)

</div>

**StokShizu**, küçük dükkânlar için ücretsiz bir stok ve satış programıdır. Ne kaldı, ne satıldı, kim ne kadar borçlu,
kasada kaç lira olmalı: hepsini telefondan görürsünüz.

Giyim, elektronik, market, kozmetik, hırdavat, kırtasiye, takı ve saat ya da başka bir dükkân fark etmez. İlk açılışta ne
sattığınızı seçersiniz; kategoriler, birimler ve örnekler ona göre gelir. Kayıtlar kendi cihazınızda durur.

> **İlk sürüm.** Uygulama bilgisayarda otomatik testlerle denendi, farklı telefonlarda henüz düzenli olarak denenmedi.
> Düzenli yedek alın. Arayüz Türkçedir.

<a id="ekranlar"></a>

<img src="docs/assets/readme/h-01-tr.png" width="100%" alt="01 Ekranlar">

<table>
  <tr>
    <td align="center" width="25%"><img src="docs/assets/readme/app-panel.jpg" alt="Günün satışı, ayın kârı, alacaklar ve yapılacaklar"><br><b>Panel</b><br><sub>Bugün ne sattım, ne yapmalıyım</sub></td>
    <td align="center" width="25%"><img src="docs/assets/readme/app-urunler.jpg" alt="Ürün listesi, stok miktarları ve kritik uyarıları"><br><b>Ürünler</b><br><sub>Kalan stok ve uyarılar</sub></td>
    <td align="center" width="25%"><img src="docs/assets/readme/app-satis.jpg" alt="Satış fişi, ürün arama ve ödeme şekli"><br><b>Satış</b><br><sub>Barkod okut ya da ürün ara</sub></td>
    <td align="center" width="25%"><img src="docs/assets/readme/app-cari.jpg" alt="Müşteri ve tedarikçi bakiyeleri"><br><b>Cari</b><br><sub>Alacak, borç ve gecikenler</sub></td>
  </tr>
  <tr>
    <td align="center" width="25%"><img src="docs/assets/readme/app-servis.jpg" alt="Servis kayıtları ve durumları"><br><b>Servis</b><br><sub>Tamire gelen ürünler</sub></td>
    <td align="center" width="25%"><img src="docs/assets/readme/app-kasa.jpg" alt="Kasada olması gereken para ve gün kapatma"><br><b>Kasa</b><br><sub>Gün sonu sayımı</sub></td>
    <td align="center" width="25%"><img src="docs/assets/readme/app-rapor.jpg" alt="Kâr ve zarar raporu"><br><b>Raporlar</b><br><sub>Ciro, maliyet, kâr</sub></td>
    <td align="center" width="25%"><img src="docs/assets/readme/app-aydinlik.jpg" alt="Panelin aydınlık temadaki hali"><br><b>Aydınlık tema</b><br><sub>İstediğiniz görünüm</sub></td>
  </tr>
</table>

<sub>Ekranlardaki dükkân, kişiler ve tutarlar örnektir.</sub>

<a id="neler-yapar"></a>

<img src="docs/assets/readme/h-02-tr.png" width="100%" alt="02 Neler yapar">

<img src="docs/assets/readme/highlights-tr.jpg" width="100%" alt="Hızlı satış. Kim ne kadar borçlu. Tamire gelen ürünler. Kasa tutuyor mu?">

**Stok ve satış**

- **Satış, iade, mal kabul, sipariş ve sayım.** Her biri stoğu, maliyeti ve kasayı kendiliğinden günceller.
- **Barkod.** Telefonun kamerasıyla ya da barkod okuyucuyla okutulur. Barkodu olmayan ürüne barkod üretir, etiketini PDF hazırlar.
- **Seri no ve garanti.** Hangi seri kime, ne zaman satıldı bulunur. QR kodlu garanti belgesi hazırlanır.
- **İkinci şube.** Her şubenin stoğu ayrıdır, aralarında ürün aktarılır.
- **Terazi barkodu.** Tartı etiketini okutunca ürün ve kilosu fişe gelir.
- **Beden ve renk.** Her çeşidin stoğu ayrıdır, listede tek satırda toplanır.
- **Son kullanma tarihi.** Tarihi yaklaşan ürünler Panel'de görünür.
- **Yanlış yapınca iptal.** Satış silinmez, iptal edilir; stok, kasa ve hesap geri düzelir.

**Müşteri ve tedarikçi**

- **Veresiye, taksit ve kısmi ödeme.** Vadesi geçenler ayrı görünür. TL dışında dolar, euro, frank ve sterlin tutulabilir.
- **Özel fiyat ve kampanya.** Müşteriye özel fiyat ve tarihli indirim, satışta kendiliğinden gelir.
- **Çek ve senet.** Vadesi yaklaşınca hatırlatır; tahsil, ciro ve karşılıksız kaydı tutulur.
- **Hatırlatma mesajı.** WhatsApp ya da SMS taslağını hazırlar. Kendiliğinden göndermez, son dokunuş sizindir.

**Servis**

- Ürünü teslim alırsınız; şikâyet, tahmini ücret ve söz verilen gün yazılır. Durum *Tamirde*, *Hazır*, *Teslim edildi* diye ilerler.
- Takılan parça stoktan düşer, ücret ve kalan borç müşterinin hesabına işlenir.

**Kasa ve raporlar**

- **Gün sonu.** Program kasada olması gereken parayı söyler, siz sayarsınız; fark varsa nedenini kaydeder.
- **Giderler.** Kira, fatura, maaş ve kargo girilir, net kâr buna göre çıkar.
- **Raporlar.** Kâr ve zarar, ciro, çok satanlar, yatan mal, sipariş önerisi. PDF ve Excel olarak alınır.

**Diğer**

- **Otomatik ve parolalı yedek.** Telefonda seçtiğiniz klasöre her gün yedek alınır; parola koyarsanız yalnız siz açarsınız.
- **Uygulama kilidi.** PIN ya da telefonun parmak iziyle açılır.
- **Bluetooth fiş yazıcısı.** Satış bilgi fişini 58 ve 80 mm kâğıda basar.
- **İngilizce arayüz (deneme).** Ayarlar → Görünüm'den seçilir.
- Excel ve CSV'den toplu ürün aktarma, fotoğraflı yedek, uygulama içinde adım adım kılavuz.
- **Asistan (isteğe bağlı).** "2 termos sattım 420'ye" gibi cümlelerden kayıt hazırlar, onayınızı ister. Basit cümleler internetsiz çalışır.

<details>
<summary><b>Bilinen sınırlar</b></summary>

- Bilgi fişi mali belge değildir; fatura ve yazar kasa fişinin yerini tutmaz.
- Otomatik yedek, parmak izi ve fiş yazıcısı yalnız Android uygulamasında çalışır.
- Uygulama kilidi telefonu eline alanı durdurur; telefonun içindeki kayıtları şifrelemez.
- Son kullanma tarihinde adetler yaklaşıktır: önce tarihi yakın olanın satıldığı kabul edilir.
- Şubelerin kasası ve müşteri hesapları ortaktır; ayrı kasa tutulmaz.
- İngilizce arayüz denemedir: bazı mesajlar, kılavuz, asistan, PDF ve Excel Türkçe kalır.
- Garanti şartları örnek metindir, kullanmadan önce kendi dükkânınıza göre düzenleyin.
- Yedekler, siz parola koyana kadar şifresizdir. Parolayı unutursanız o yedek açılamaz.
- Eski biçimdeki `.xls` dosyaları okunmaz; Excel'de `.xlsx` olarak kaydedin.
- Hatırlatma bildirimleri birkaç dakika gecikebilir.

</details>

<a id="kurulum"></a>

<img src="docs/assets/readme/h-03-tr.png" width="100%" alt="03 Kurulum">

**Android**

1. [Sürümler](https://github.com/shizukaprotect/stokshizu/releases) sayfasından `StokShizu.apk` dosyasını indirin. Sayfa boşsa ilk APK henüz yayımlanmamıştır; aşağıdaki tarayıcı yolunu kullanın.
2. Dosyaya dokunun. Android sorarsa bu kaynaktan yüklemeye izin verin.
3. Güncellemede yeni APK'yı eskisinin üstüne kurun. **Eskisini kaldırmayın**, kayıtlar onunla silinir.

**Tarayıcı**

1. [`dist/index.html`](dist/index.html) dosyasını indirin.
2. Chrome ya da Edge ile açın. Kurulum ve internet gerekmez.
3. Dosyayı sabit bir klasörde tutun ve hep aynı tarayıcıyla açın; kayıtlar o tarayıcıda durur.

<a id="ilk-gun"></a>

<img src="docs/assets/readme/h-04-tr.png" width="100%" alt="04 İlk gün">

1. **Dükkân türünü seçin.** Sonradan Ayarlar'dan değiştirebilirsiniz.
2. **Ürünleri ekleyin.** Elinizdeki malı *Açılış stoğu* olarak girin. Çok ürün varsa Excel şablonunu doldurup içe aktarın.
3. **Kasayı başlatın.** İşlemler → Kasa bölümünde çekmecedeki parayı yazın.
4. **İlk satışı yapın.** *Sat* düğmesine dokunun, barkodu okutun ya da ürünü arayın, ödeme şeklini seçin.
5. **Yedek alın.** Yedeği telefonun dışında bir yerde saklayın. Fotoğrafların da kalması için *Fotoğraflı yedek* seçin.

<a id="gizlilik"></a>

<img src="docs/assets/readme/h-05-tr.png" width="100%" alt="05 Gizlilik">

- **Kayıtlar cihazınızda durur.** Üyelik, reklam ve kullanım takibi yoktur.
- **Kendiliğinden giden tek istek döviz kurudur.** İçinde dükkânınıza ait bilgi yoktur.
- **Yapay zekâ isteğe bağlıdır.** Bağlarsanız sorunuz ve gerekli kayıtlar, müşteri adı gibi bilgiler dahil, yapay zekâ servisine gider.
- **Yedeği siz saklarsınız.** Telefon bozulursa ya da uygulama kaldırılırsa kayıtları yalnızca yedek geri getirir.

Güvenlik açığı bulursanız: [`SECURITY.md`](SECURITY.md)

<a id="coklu-cihaz"></a>

<img src="docs/assets/readme/h-06-tr.png" width="100%" alt="06 Çoklu cihaz">

Tek telefon yetiyorsa bu bölüme gerek yok. Birden çok kişi çalışıyorsa dükkândaki bir bilgisayara sunucuyu kurarsınız;
telefonlar aynı Wi-Fi üzerinden bağlanır ve herkes aynı kayıtları görür.

| Rol | Yapabildikleri |
| --- | --- |
| Kasiyer | Satış, müşteri iadesi, tahsilat, servis kaydı ve teslimi, kasa sayımı. Alış fiyatı ve kâr ona gönderilmez. |
| Personel | Ayrıca ürün, fiyat, mal kabul, sayım, iptal, gider ve raporlar. |
| Yönetici | Hepsi: ayarlar, dönem kapama, silme ve kullanıcılar. |

Yetkileri sunucu denetler. Yalnızca dükkânın kendi ağı içindir, internete açmayın. Windows için adım adım kurulum: [`docs/sunucu.md`](docs/sunucu.md)

<a id="gelistirme"></a>

<img src="docs/assets/readme/h-07-tr.png" width="100%" alt="07 Geliştirme">

Uygulama düz JavaScript'tir; çatı ya da paket kurulumu yoktur. Node 22 yeterlidir.

```
node tools/tek-dosya.js     # www/ klasöründen dist/index.html üretir
node test/hepsi.js          # hesap, yetki ve paket testleri
python3 test/tarayici/calistir.py   # tarayıcıda ekran testleri (Playwright)
```

| Klasör | Ne var |
| --- | --- |
| `www/` | Uygulamanın kaynağı |
| `dist/index.html` | Tek dosyalık sürüm |
| `android-app/` | Android uygulaması (Java, ek kütüphane yok) |
| `sunucu/` | Dükkân içi sunucu (Node, ek paket yok) |
| `test/` | Otomatik testler; her yüklemede GitHub'da çalışır |

Daha fazlası: [mimari](docs/ARCHITECTURE.md) · [APK derleme ve imzalama](docs/android.md) · [testler](docs/test.md) · [denetim kaydı](docs/DENETIM.md)

Eski bir sürümden gelen kayıtlar açılabilsin diye `hmstock` ile başlayan depolama adları değiştirilmemelidir.

<a id="lisans"></a>

<img src="docs/assets/readme/h-08-tr.png" width="100%" alt="08 Lisans">

**Kod.** GPL-3.0 (© 2026 shizukaprotect), bkz. [`LICENSE`](LICENSE). Kullanabilir, değiştirebilir ve paylaşabilirsiniz; paylaşan, kaynağı aynı lisansla sunmalıdır. Hiçbir garanti verilmez.

**Maskot.** Shizu karakteri ile "Shizu" ve "StokShizu" adları GPL kapsamında değildir, tüm hakları saklıdır. Değiştirilmiş sürümler kendi adını ve maskotunu kullanmalıdır, bkz. [`LISANS-maskot.txt`](LISANS-maskot.txt).

**Üçüncü taraf bileşenler.** [`www/assets/LISANSLAR.txt`](www/assets/LISANSLAR.txt)
