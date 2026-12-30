# Testler

```
node tools/tek-dosya.js                      # önce paketi yenile (dist)
node test/hepsi.js                           # bütün Node testleri, birkaç saniye
node test/hepsi.js cari komut                # adında bunlar geçenler
python3 test/tarayici/calistir.py            # tarayıcı testleri, 2–3 dakika
python3 test/tarayici/calistir.py iade csv   # yalnız bunlar
```

Node 22 yeterli, paket kurulmaz. Tarayıcı testleri Python `playwright` ister; kurulu Chrome için `CHROME_PATH=/usr/bin/google-chrome`, düşen testin ekran görüntüsü için `EKRAN_KLASORU=/tmp/ekran` verin. Testler ağa çıkmaz. GitHub'da ikisi de `main`'e her gönderimde ve her istekte çalışır (`.github/workflows/test.yml`).

## Ne nerede

| Dosya | Sınadığı |
|---|---|
| `cekirdek`, `maliyet` | stok, maliyet, iade, iptal, dönem kilidi; rastgele işlem dizileri |
| `belge` | KDV, döviz, belge numarası, sipariş teslimi, mezat masrafı, barkod |
| `cari` | bakiye, vade ve yaş (FIFO), taksit, dövizli borç ve kur farkı |
| `rapor` | kâr, ABC, ölü stok, sipariş önerisi, tahmin, öneri kartları, ay hikâyesi |
| `komut` | Türkçe komut tablosu: cümle ve beklenen anlamı |
| `goc` | eski sürüm verisi, bozuk veri, yedek denetimi |
| `capraz` | servis + kasa + gider + cari aynı parayı bir kez sayar; yedek turu |
| `paket` | `dist/index.html` kaynağın aynısı mı |
| `servis`, `kasa`, `telefon` | kendi modülleri |
| `tarayici/akis` | satış, iade, taksit, iptal, sayım, yeniden açılış, iki sekme |
| `tarayici/dosya` | fotoğraflı yedek, geri yükleme, CSV / Excel, zararlı metin |
| `tarayici/gorunum` | 360 px taşma, iki tema, ağ istekleri |

## Yeni test eklerken

- Beklenen değeri elle hesaplayın; programın çıktısını kopyalamayın.
- Kalıcı yeni alan: `emptyD()` ve `migrate()` içine ekleyin. `goc` unutulan alanı yakalar.
- Yeni ekran ya da pencere: `yardim.py` içindeki `gez()` listesine ekleyin; taşma ve zararlı metin denetimine girer. Yeni sekme, rapor ve işlem türleri kendiliğinden girer.
- Bilinen ama düzeltilmemiş hata: Node'da `bilinenHata(...)`, tarayıcıda `test.bilinen_hata = "neden"`. Hata giderilince test düşer ve işaretin kaldırılmasını ister.

## Bilinen hatalar

Listesi testlerdedir: `grep -rn "bilinenHata(" test/*.test.js`
