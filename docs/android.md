# StokShizu Android uygulaması

`android-app/` klasörü kendi uygulamamızdır; "HTML to APK" aracının yerine geçer. Dış kütüphane kullanmaz. Paket adı: `com.shizukaprotect.stokshizu`, Android 8 ve üstü.

> **Durum:** APK GitHub'da derleniyor, ancak henüz gerçek bir telefonda denenmedi. İlk kurulumdan sonra sondaki "Telefonda denenecekler" listesini uygulayın.

## Ne değişti?
| Eskiden | Şimdi |
|---|---|
| Geri tuşu uygulamayı kapatıyordu | Önce açık pencere kapanır, sonra Panel'e dönülür; Panel'deyken 2 saniye içinde ikinci basış çıkarır |
| "Kamera" dosya seçici açıyordu | Kamera açılır; "Galeri" ise fotoğraf seçici açar |
| Dosya indirme belirsizdi | Dosyalar **İndirilenler/StokShizu** klasörüne yazılır, paylaşma penceresi açılır |
| Uygulama kapalıyken hatırlatma yoktu | Bildirimle hatırlatma altyapısı var |

## 1. İmza anahtarını oluşturun (bir kez)
Android, güncellemenin aynı kişiden geldiğini bu anahtardan anlar. **Anahtarı kaybederseniz uygulama bir daha güncellenemez**; silip yeniden kurmak gerekir, o da telefondaki veriyi siler.

Bilgisayarda (Java kurulu) ya da telefonda Termux ile (`pkg install openjdk-17`):

```
keytool -genkeypair -v -keystore stokshizu.keystore -alias stokshizu -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 stokshizu.keystore > anahtar.txt
```

Windows'ta ikinci satır yerine PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\stokshizu.keystore")) | Set-Content -NoNewline anahtar.txt`

- `-alias stokshizu` aynen kalmalıdır.
- Anahtar için ayrı parola sorulursa Enter'a basın (aynı parola kullanılır).
- `stokshizu.keystore` dosyasını ve parolayı iki ayrı yerde yedekleyin. Depoya koymayın, kimseye göndermeyin.

## 2. GitHub'a gizli değerleri girin
Depoda **Settings → Secrets and variables → Actions → New repository secret**:

| Ad | Değer |
|---|---|
| `KEYSTORE_BASE64` | `anahtar.txt` dosyasının içeriği |
| `KEYSTORE_PASSWORD` | anahtarın parolası |

Sonra `anahtar.txt` dosyasını silin. Shizfit'in anahtarını burada kullanmayın.

## 3. APK'yı üretin
1. GitHub'da **Actions → APK → Run workflow**.
2. Bitince APK, **Releases** bölümünde `android-v…` adıyla çıkar. (`main` dalına her gönderimde de derlenir; o dosya çalıştırmanın altındaki **Artifacts** bölümündedir.)
3. Aynı sürüm numarası ikinci kez yayımlanamaz; önce `www/js/app.js` içindeki `APP_VERSION` artırılır.

Dosyanın adı `StokShizu-DENEME.apk` ise gizli değerler girilmemiştir. Bu dosyayı yalnızca denemek için kurun, **içine gerçek veri girmeyin**: sonraki sürüm üstüne kurulamaz.

Kendi bilgisayarınızda (Android SDK 34, Java 17, Gradle 8.7):

```
node tools/tek-dosya.js --android
cd android-app
gradle assembleRelease
```

## 4. Eski uygulamadan verileri taşıyın
Yeni uygulama ayrı bir uygulamadır; eskisinin verisini kendiliğinden göremez. **Taşıma bitene kadar eskisini silmeyin.**

1. **Eski** uygulamada: Ayarlar → Yedek ve veri → **Yedek kodu oluştur**. Bütün parçaları kopyalayıp WhatsApp'ta kendinize gönderin.
2. Yeni APK'yı kurun ve açın.
3. **Yeni** uygulamada: Ayarlar → Yedek ve veri → **Koddan geri yükle**. Kutuya uzun basıp **Yapıştır**'ı seçin; parça birden çoksa hepsini ekleyin.
4. Özetteki ürün, hareket ve belge sayılarını eski uygulamayla karşılaştırın, sonra **Bu yedeği geri yükle**.
5. **Ürün fotoğrafları koda girmez.** Eski uygulamada "Dosya ile yedekleme → Fotoğraflı yedek" çalışıyorsa o dosyayı yeni uygulamada "Dosyadan geri yükle" ile açın. Eski uygulama dosya indiremiyorsa fotoğrafların yeniden eklenmesi gerekir.
6. Birkaç gün yeni uygulamayla çalışın; yeni uygulamadan **Yedek dosyası indir** ile yedek alın. Ondan sonra eskisini silin.
7. Geçişten sonra satışı yalnızca yeni uygulamaya girin; ikisi birbirini güncellemez.

## İzinler
| İzin | Neden | Ne zaman sorulur |
|---|---|---|
| Kamera | Barkod okuma, ürün fotoğrafı | İlk kullanımda |
| Bildirim | Hatırlatmalar | Siz açınca |
| Depolama (yalnızca Android 8 ve 9) | İndirilenler'e dosya yazmak | İlk kayıtta |
| İnternet, ağ durumu | Döviz kurları | Sorulmaz |
| Titreşim, telefon açılınca çalışma | Titreşim dili; hatırlatmaları yeniden kurmak | Sorulmaz |

Mikrofon izni yoktur: sesli komutu telefonun kendi konuşma penceresi dinler. Bu pencere (çoğu telefonda Google) sesi kendi sunucusuna gönderebilir.

## Güvenlik
- Sayfa uygulamanın içinden açılır. İnternette yalnızca üç kur kaynağına ve varsa sizin girdiğiniz merkeze gidilir; liste `Adres.java` dosyasındadır ve sınanır. Yeni bir kaynak eklenirse hem `RATE_SOURCES` hem `Adres.java` değişmelidir.
- `--android` ile üretilen sayfa kendi içinde de sıkı bir politika (CSP) taşır: yalnız derlemede özeti alınan betikler çalışır, sonradan araya giren betik çalışmaz. İki politika birlikte uygulanır. Merkezin adresi derlemede bilinmediği için sayfadaki politika bağlantıda her `https:` adresine izin verir; asıl sınırı `Adres.java` koyar: yanıt başlığındaki politika ve istek süzgeci yalnız kur kaynaklarını ve sizin onayladığınız merkezi geçirir. Gradle, politikasız sayfayı kabul etmez.
- WhatsApp, telefon, SMS, e-posta ve web bağlantıları kendi uygulamasında açılır; göndermek size kalır.
- Telefon özellikleri (dosya, bildirim) yalnızca kendi sayfamıza yanıt verir.
- Android bulut yedeği ve telefondan telefona aktarım kapalıdır. **Telefon değiştirirken yedeği siz alırsınız.**
- Uygulamayı silerken Android 10 ve üstü "uygulama verileri kalsın" seçeneği gösterebilir; yine de yedeğe güvenin.
- Müşteri adı ve tutar içeren bildirimler kilit ekranında gizli işaretlenir; son söz telefonun kilit ekranı ayarındadır.

### Yerel ağdaki bilgisayar (eşitleme merkezi)
Ayar ekranı: **Ayarlar → Merkeze bağlan** (`www/js/merkez.js`). Adres `ShizuNative.setHub(adres)` ile telefonda durur, sayfa açılırken `ShizuNative.hub()` ile okunur. Kurulum: `docs/sunucu.md`.

Şifresiz `http://` bilerek kapalıdır. Açılsaydı aynı Wi-Fi'deki biri satışları, müşterileri ve giriş anahtarını okuyabilirdi; Android bunu tek bir adres için çalışırken açmaya da izin vermez, bütün uygulamaya açmak gerekirdi. Bunun yerine:
- Merkez `https://` olmalıdır ve eklenirken telefonda onay sorulur.
- Bilgisayarın kendi ürettiği sertifika yalnızca yerel ağ adreslerinde, ekrandaki parmak izini siz onaylarsanız kabul edilir. Sertifika sonradan değişirse bağlantı kesilir.

## Geliştirici notları
- Otomatik yedek yeri `Klasor.java` (klasör ya da tek dosya), parmak izi / ekran kilidi `Kilit.java`, Bluetooth yazıcı `Yazici.java` dosyasındadır.
- Köprü sözleşmesi: `www/js/telefon.js` ve `Kopru.java`. Sayfa kodu `ShizuNative`'i doğrudan değil `SSTelefon` üzerinden kullanır; tarayıcıda karşılığına düşer.
- Tam ekran katman ekleyen modül Geri tuşuna `SSTelefon.onBack(() => açıksa kapat ve true döndür)` ile katılır. `#sheetHost` penceresi kendiliğinden çalışır.
- Hatırlatma `ts` değeri milisaniyedir. Kesin saatli alarm kullanılmaz; bildirim birkaç dakika, pil tasarrufunda daha çok gecikebilir. Bir günden eski hatırlatma gösterilmez. Uygulamayı "zorla durdur" ile kapatmak ve bazı telefonların pil koruması hatırlatmaları durdurur.
- Döndürme ve gece görünümü sayfayı yeniden yüklemez. Kamera açıkken Android bellek için uygulamayı kapatırsa kayıtlı veri durur, ama o sırada açık olan form ve çekilen fotoğraf kaybolur.

### Sınama
```
node tools/tek-dosya.js && for t in test/*.test.js; do node $t; done
javac -d /tmp/sinama android-app/app/src/main/java/com/shizukaprotect/stokshizu/Adres.java android-app/test/AdresTest.java
java -cp /tmp/sinama com.shizukaprotect.stokshizu.AdresTest
```

### Telefonda denenecekler
1. Geri: ürün formu açıkken, Cari sekmesindeyken, Panel'de bir ve iki kez.
2. Ürün formunda Kamera ve Galeri (birden çok fotoğraf); kamera iznini reddedip yeniden deneme.
3. Barkod okutma (canlı kamera).
4. Excel, PDF ve yedek dosyası kaydetme; İndirilenler/StokShizu klasöründe görünmesi; ilan kartını paylaşma.
5. Bir şey kaydedip hemen ana ekrana dönme, uygulamayı kapatıp açma: kayıt duruyor mu?
6. Klavye açıkken alttaki alanların görünmesi; açık ve koyu temada üst ve alt çubuk; telefonu yan çevirme.
7. WhatsApp, SMS ve e-posta taslağı; sesli komut; kur güncelleme.
8. Hatırlatma: bildirim, dokununca doğru sekme, telefonu yeniden başlatınca sürmesi.
9. Yeni sürümü eskisinin üstüne kurma: veri duruyor mu?
10. Uygulama kilidi: PIN, parmak izi, parmak izi olmayan telefonda ekran kilidi; uygulamadan çıkıp dönünce kilitlenmesi; son uygulamalar listesinde içeriğin görünmemesi.
11. Otomatik yedek: klasör seçme, ertesi gün ilk açılışta yeni dosya, 14'ten eskisinin silinmesi; klasörü silince uyarı çıkması; "Google Drive'da dosya seç" yolu.
12. Bluetooth fiş yazıcısı: 58 ve 80 mm, Türkçe harfler, arka arkaya iki fiş, yazıcı kapalıyken uyarı.
