# Eski kayıtları düzeltme ve kayıt güvencesi
**Eski sürümden kalanlar** (Ayarlar → Sağlık; `www/js/duzeltme.js`). Önce liste gösterilir, yalnız işaretlenen yazılır, hepsi geri alınır. Yetki: ayarlar.
- Kur farkı: `K.fxOldList` kapanmış dövizli hesapları bir kopyada dener; onaylanan `K.fxClose` ile bugünün tarihli KFD fişi olur, iptal edilebilir. O günün kuru yazılmamış, fazla ödenmiş ya da borcu hâlâ açık hesaplara kayıt önerilmez.
- Seri listesi: doğru durum, serinin giriş sayısı − çıkış sayısıdır (`C.serialIssues`). Düzeltme miktarı 0 olan `adj` hareketidir (`snf: 'out' | 'in'`); stok, maliyet, ciro ve tarihler değişmez. Sayı yine tutmuyorsa öneri yapılmaz, sayım istenir. 3.14.0 ve öncesi `snf` alanını tanımaz: aynı veriyi kullanan cihazlar birlikte güncellenmelidir.

**Seri takibi sonradan açılan ürün.** Önceki serisiz satışın iadesinde seri sorulur; `linkSaleReturns` iadeyi o satışa bağlar (müşterininki, sonra en yeni), mal satıldığı maliyetle döner. Bağlanacak satış yoksa iade reddedilir. Belge iptalinde seri kutusu çıkar (`makeStorno(..., {sn})`).

**"Kaydedildi" sözü** (`www/js/kayit.js`). "Oldu" bildiren metinler yazım bitene kadar bekler; yazılamazsa açıkça söylenir. IndexedDB yazımı `durability: 'strict'` ister.

**Sayfa geçişi** (`www/js/gecis.js`). 550 ms içinde 14'ten az kare çizilen iki geçişten sonra cihaz 7 gün hafif geçişe alınır (`hmstock-gecis`).

**CSP.** `node tools/tek-dosya.js --android` açık, düz çağrı kapalı. `--csp` / `--csp=kapali` ile değişir.

**Lisanslar.** `www/assets/LISANSLAR.txt`; eksik metinlerin listesi sonundadır. Tek dosyanın sonuna da eklenir.
