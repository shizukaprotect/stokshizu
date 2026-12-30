# StokShizu

Her tür dükkân için stok, satış, cari, servis ve kasa takibi. Telefonda ve tarayıcıda çalışır; tek cihazda kullanırken veriler o cihazda durur.
Shizu ailesinden: [FotoShizu](https://github.com/shizukaprotect/fotoshizu), [MediaShizu](https://github.com/shizukaprotect/mediashizu), [Shizfit](https://github.com/shizukaprotect/Shizfit).

![Panel, ürünler, servis ve raporlar](docs/resim/ekranlar.png)

## Neler yapar

- Satış, iade, mal kabul, sipariş ve sayım; barkod ve seri no
- Müşteri ve tedarikçi hesapları, taksit, vade ve hatırlatma
- Servis ve tamir takibi, garanti belgesi, bilgi fişi
- Gider, gün sonu kasa sayımı, kâr ve stok raporları
- Excel aktarımı, PDF, yedek ve geri yükleme
- İsteğe bağlı dükkân içi sunucu: birden çok cihaz, yetkili kullanıcılar

Bilgi fişi mali belge değildir; fatura ve yazar kasa fişinin yerini tutmaz.

## Klasörler

| Klasör | Ne var |
| --- | --- |
| `www/` | Uygulamanın kaynağı; `www/index.html` tarayıcıda açılır |
| `dist/index.html` | Tek dosyalık sürüm, `node tools/tek-dosya.js` üretir |
| `android-app/` | Android uygulaması. Derleme: [`docs/android.md`](docs/android.md) |
| `sunucu/` | Dükkân içi sunucu. Kurulum: [`docs/sunucu.md`](docs/sunucu.md) |
| `test/` | `node test/hepsi.js` ve `python3 test/tarayici/calistir.py`. Ayrıntı: [`docs/test.md`](docs/test.md) |

Mimari: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · Denetim kaydı: [`docs/DENETIM.md`](docs/DENETIM.md)

`hmstock` ile başlayan depolama anahtarları bilerek korunur: değişirse eski veriler ve yedekler okunamaz.

## Lisans

**Kod:** GPL-3.0 (© 2026 shizukaprotect), bkz. [`LICENSE`](LICENSE). Kullanabilir, değiştirebilir ve paylaşabilirsiniz; paylaşan, kaynağı aynı lisansla sunmalıdır. Hiçbir garanti verilmez.

**Maskot:** Shizu karakteri ile "Shizu" ve "StokShizu" adları GPL kapsamında değildir, tüm hakları saklıdır. Değiştirilmiş sürümler kendi adını ve maskotunu kullanmalıdır, bkz. [`LISANS-maskot.txt`](LISANS-maskot.txt).

**Üçüncü taraf bileşenler:** [`www/assets/LISANSLAR.txt`](www/assets/LISANSLAR.txt)
