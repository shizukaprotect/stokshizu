# Güvenlik

Açığı herkese açık bir issue olarak yazmayın. Depodaki **Security > Report a vulnerability** düğmesini kullanın.

## Nasıl korunuyor?

- Tek cihazda kullanımda stok, satış ve müşteri kayıtları cihazdan çıkmaz. Uygulama kendiliğinden yalnızca döviz kuru ister.
- Yapay zekâ asistanı ve dükkân içi sunucu isteğe bağlıdır; açılırsa ilgili veriler oraya gider.
- Android uygulaması yalnızca kendi sayfasını açar. Telefon köprüsü yalnızca o sayfaya cevap verir, sayfa sıkı bir içerik güvenlik politikasıyla paketlenir.
- Android yedeğine kayıt kopyalanmaz (`allowBackup="false"`).
- Sunucu yetkileri kendisi denetler. Yalnızca dükkânın kendi ağı içindir, internete açmayın.

## Bilinen sınırlar

- Excel ve CSV dosyaları uygulamanın kendi okuyucusuyla açılır (`www/js/excel.js`); boyut sınırları vardır, formül çalıştırılmaz.
- Yedekler, **Ayarlar → Yedek ve veri → Parola koy** ile AES-256-GCM kullanılarak şifrelenir (PBKDF2-SHA256, 600.000 tekrar; `www/js/sifre.js`). Parola konmamışsa yedek düz metindir, kimseyle paylaşmayın.
- Parola saklanmaz ve sıfırlanamaz. Cihazda yalnız dışarı alınamayan anahtar durur. Uygulamanın içindeki kayıtlar ve günlük anlık kopyalar ayrıca şifrelenmez.
- Uygulama kilidi (`www/js/kilit.js`) bir perdedir: uygulamayı açan kişiyi durdurur, telefonun içindeki kayıtları şifrelemez. PIN yalnız özet olarak saklanır, beş yanlıştan sonra bekletir.
- Otomatik yedek yalnız sizin seçtiğiniz klasöre yazar ve orada yalnız kendi eski yedeklerini siler (son 14 kalır). Klasör buluta gidiyorsa parola koyun.
- Bluetooth yalnız telefonla eşleştirdiğiniz yazıcı için kullanılır; çevredeki cihazlar taranmaz.

## İmza anahtarı

APK, depoda durmayan gizli bir anahtarla imzalanır. Kurulumu: [`docs/android.md`](docs/android.md). APK'yı yalnızca bu deponun Releases sayfasından indirin.
