# Güvenlik

Açığı herkese açık bir issue olarak yazmayın. Depodaki **Security > Report a vulnerability** düğmesini kullanın.

## Nasıl korunuyor?

- Tek cihazda kullanımda stok, satış ve müşteri kayıtları cihazdan çıkmaz. Uygulama kendiliğinden yalnızca döviz kuru ister.
- Yapay zekâ asistanı ve dükkân içi sunucu isteğe bağlıdır; açılırsa ilgili veriler oraya gider.
- Android uygulaması yalnızca kendi sayfasını açar. Telefon köprüsü yalnızca o sayfaya cevap verir, sayfa sıkı bir içerik güvenlik politikasıyla paketlenir.
- Android yedeğine kayıt kopyalanmaz (`allowBackup="false"`).
- Sunucu yetkileri kendisi denetler. Yalnızca dükkânın kendi ağı içindir, internete açmayın.

## Bilinen sınırlar

- Excel okuma kütüphanesi (SheetJS 0.18.5) eskidir; bilinen açıklarına karşı önlem alınmıştır, yine de tanımadığınız kişiden gelen Excel dosyasını açmayın.
- Yedek dosyası ve yedek kodu şifreli değildir. Kimseyle paylaşmayın.

## İmza anahtarı

APK, depoda durmayan gizli bir anahtarla imzalanır. Kurulumu: [`docs/android.md`](docs/android.md). APK'yı yalnızca bu deponun Releases sayfasından indirin.
