# Çek ve senet

`www/js/cek.js` (`SSCek`). Çek ve senet ayrı bir kayıt değildir: ödeme şekli çek ya da senet olan tahsilat / ödeme fişidir (`D.cari`). Yalnız sonucu ayrı tutulur: `D.cek[fiş id]`.

| Sonuç | Cari hesap | Kasa |
|---|---|---|
| Bekliyor | Fiş verildiği gün düşülmüştür | - |
| Bankaya geçti / bankadan ödendi | Değişmez | - |
| Nakit | Değişmez | Kasaya giriş ya da çıkış yazılır (kasa başlatılmış olmalı) |
| Başkasına verdim (ciro) | Verilen kişiye ödeme fişi yazılır | - |
| Karşılıksız | Borç / alacak dekontu yazılır; ciro edilmişse iki kişi için de | - |

- Sonuç geri alınınca yazdığı fişler ve kasa kaydı iptal edilir. Kapatılmış dönemdeki sonuç geri alınamaz.
- Sonucu yazılmış fiş ve sonucun yazdırdığı dekont tek başına iptal edilemez (`cari.js` `voidSlip`).
- Sunucuda `cari` yetkisi gerekir; kasiyere gönderilmez.
