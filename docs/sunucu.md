# StokShizu sunucusu: Windows kurulumu

Sunucu, dükkândaki bir bilgisayarda çalışır. Telefonlar ve diğer bilgisayarlar aynı Wi-Fi üzerinden ona bağlanır, hepsi aynı veriyi görür. Veriler yalnızca o bilgisayarda durur.

Telefonda iki yol vardır: kendi Android uygulamamız (**Ayarlar → Merkeze bağlan**) ya da telefonun tarayıcısı. Eski uygulamada bu ayar yoktur; o zaman tarayıcıyı kullanın.

## 1. Kurulum (bir kez)
1. https://nodejs.org adresinden **LTS** sürümünü (22 ya da üstü) kurun.
2. Proje klasörünü kalıcı bir yere koyun. Örnek: `C:\StokShizu`. Klasörün içinde `dist`, `www` ve `sunucu` bulunmalı.
3. `sunucu` klasöründeki **StokShizu-Sunucu.bat** dosyasına çift tıklayın. İlk açılışta sertifika kendiliğinden üretilir.
4. Windows Güvenlik Duvarı sorarsa **Özel ağlar** için izin verin. Wi-Fi ağınız Windows'ta “Özel” olarak ayarlı olmalı.
5. Siyah pencere açık kaldıkça sunucu çalışır. Kapatmak için pencereye tıklayıp `Ctrl+C` yapın.

## 2. Eski verinizi taşıma
1. Telefondaki uygulamada **Ayarlar → Yedek ve veri** bölümünden fotoğraflı yedek dosyasını alın ve bilgisayara kopyalayın.
2. Sunucuyu kapatın.
3. Yedek dosyasını `sunucu\Yedek-Yukle.bat` dosyasının üstüne sürükleyip bırakın.
4. Sunucuyu yeniden başlatın. Bundan sonra eski uygulamaya kayıt girmeyin; iki veri kendiliğinden birleşmez.

## 3. Yönetici hesabı
1. Aynı bilgisayarda tarayıcıdan **http://localhost:8480** adresini açın.
2. **Ayarlar → Kullanıcılar ve giriş** bölümünde kendi hesabınızı oluşturun. Hesap oluşana kadar başka cihaz bağlanamaz.
3. Aynı bölümden çalışanlarınızı ekleyin.

| Rol | Yapabildikleri |
|---|---|
| Kasiyer | Satış, müşteri iadesi, tahsilat, yeni müşteri, servis kaydı ve teslimi, gün sonu kasa sayımı. Alış fiyatı, maliyet, kâr, tedarikçiler ve tek tek giderler ona hiç gönderilmez; kasadan çıkan paranın yalnızca günlük toplamını görür. |
| Personel | Ayrıca ürün, fiyat, mal kabul, sayım, iptal, cari, giderler, kasadan para alma, serviste parça ve raporlar. |
| Yönetici | Hepsi: ayarlar, kurlar, dönem kapama, silme, kullanıcılar. |

Bu sınırları sunucu denetler. Ekranı değiştiren ya da doğrudan istek gönderen biri de aşamaz. Sayılmış kasa değiştirilemez; kasa farkını cihaz değil sunucu hesaplar.

## 4. Telefon bağlama
**Uygulamayla:**
1. Sunucu bilgisayarında **http://localhost:8480/bagla** sayfasını açın.
2. Telefonda **Ayarlar → Merkeze bağlan → QR kodu okut** deyin ve kodu okutun.
3. Telefon adresi, sonra sertifikanın parmak izini sorar. Parmak izi `bagla` sayfasında yazar. **Aynı değilse onaylamayın.**
4. Kullanıcı adı ve parolayla girin.
5. Telefonda daha önce kayıt varsa ne yapılacağı sorulur. Önce kopyası alınır, telefondaki kayıt silinmez. Merkez boşsa yönetici telefondaki kayıtları merkeze gönderebilir (2. bölümün yerine geçer). Merkez doluysa iki kayıt birleştirilmez.

Merkez kapalıyken bağlı telefonda işlem yapılamaz. **Merkezden ayrıl** derseniz telefon kendi eski kayıtlarına döner; merkezde yapılanlar telefona inmez.

**Tarayıcıyla:**
1. Sunucu bilgisayarında **http://localhost:8480/bagla** sayfasını açın.
2. Telefonun kamerasıyla QR kodu okutun.
3. Tarayıcı “bağlantı gizli değil” derse **Gelişmiş → Devam et** deyin. Sertifikayı kendi bilgisayarınız ürettiği için bu uyarı normaldir. Adresin sizin bilgisayarınıza ait olduğuna bakın.
4. Kullanıcı adı ve parolayla girin.

QR kod dükkânın anahtarıdır, paylaşmayın. Telefon kaybolursa o kişinin parolasını değiştirin. Ardından sunucuyu kapatın, komut satırında bir kez `sunucu\StokShizu-Sunucu.bat --eslesme-yenile` ile başlatın; bütün cihazlar yeniden bağlanır.

## 5. Bilgisayar açılınca kendiliğinden başlasın
`Windows+R` tuşlarına basın, `shell:startup` yazın. Açılan klasöre `StokShizu-Sunucu.bat` dosyasının **kısayolunu** koyun. Bilgisayarın uyku modunu kapatın. Modemden bu bilgisayara sabit IP verin; adres değişirse `sunucu-veri` içindeki `sertifika.pem` ve `anahtar.pem` dosyalarını silip sunucuyu yeniden başlatın ve QR kodu yeniden okutun.

## Veriler ve yedekler
Hepsi `sunucu-veri` klasöründedir:
- `stok-verisi.json`: asıl veri. `stok-verisi.onceki.json`: bir önceki kayıt.
- `yedekler`: saatlik (48 tane) ve günlük (60 tane) yedekler, ayrıca toplu değişiklik öncesi kopyalar.
- `foto`: fotoğraflar. Silinenler 30 gün `foto\silinen` içinde bekler.
- `kullanicilar.json`: hesaplar. Parolalar geri çevrilemez biçimde saklanır.
- `olaylar.log`: girişler, reddedilen kayıtlar, kullanıcı değişiklikleri.

**Bu klasörü haftada bir USB belleğe ya da başka bir diske kopyalayın.** Yedekler aynı diskte durur; disk bozulursa hepsi gider. Disk şifrelemesi yoktur, bilgisayara Windows parolası koyun.

Yedekten dönmek için sunucuyu kapatın ve `yedekler` içindeki dosyayı `Yedek-Yukle.bat` üstüne bırakın.

## Sorun çözme
- **Yönetici parolası unutuldu:** sunucuyu kapatın, `kullanicilar.json` dosyasını silin, yeniden başlatın. Veriler kalır; hesaplar ve bağlı cihazlar yeniden kurulur.
- **Telefon açamıyor:** aynı Wi-Fi mi, misafir ağı mı, Güvenlik Duvarı izni var mı, bakın.
- **“Kaydedilmedi: …” bildirimi:** sunucu kaydı kabul etmedi ve güncel veriyi yükledi. Nedeni bildirimde yazar.
- **“Başka bir cihaz aynı anda kaydetti”:** son işlemi tekrarlayın.
- **Döviz kurları eski:** otomatik kur yalnızca yönetici programı açınca güncellenir.

## Teknik seçenekler
`node sunucu/sunucu.js` seçenekleri: `--veri KLASÖR`, `--sertifika DOSYA --anahtar DOSYA`, `--port 8443`, `--http-port 8480`, `--ad ALAN.ADI`, `--http-yerel-ag`, `--eslesme-yenile`, `--yedek-yukle DOSYA`.

- Sertifika yoksa sunucu yalnızca bu bilgisayardan açılır. `--http-yerel-ag` ağı şifresiz açar; aynı ağdaki biri parolaları okuyabilir. Kullanmayın.
- Başka kökenden yalnızca kendi Android uygulamamızın sayfasına (`https://appassets.androidplatform.net`) izin verilir. Köken kimlik sayılmaz; eşleştirme anahtarı ve oturum yine aranır.
- Uygulamanın `targetSdk` değeri 37'ye çıkarılırsa Android'in `ACCESS_LOCAL_NETWORK` izni manifestte ve çalışırken istenmelidir; yoksa merkeze bağlanamaz.
- İnternete (modemde port yönlendirme) açmayın; sunucu yerel ağ için yapıldı.
- Rol kuralları `sunucu/yetki.js` içindedir. Veriye yeni bir üst düzey alan eklenirse `EK_ALANLAR` listesine yetkisi yazılmalıdır; yazılmazsa alanı yalnızca yönetici değiştirebilir.
- Uygulama güncellenince `www`, `dist` ve `sunucu` birlikte değiştirilmelidir.
