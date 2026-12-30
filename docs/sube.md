# İkinci şube, özel fiyat ve terazi

## Şube (`www/js/sube.js`)
- **Ayarlar → Şubeler**'den açılır. `cfg.warehouses` şubeleri, `cfg.sube` açık olduğunu tutar. Mevcut stok merkezde kalır.
- Her cihaz bir şubede durur (`localStorage: stokshizu-sube`). O cihazdaki satış, iade, mal kabul, sayım ve servis parçası o şubenin stoğuna yazılır (`move.wh`, `doc.wh`).
- Aktarma tek bir `xfer` hareketidir; maliyeti ve toplam stoğu değiştirmez, ters kayıtla geri alınır.
- **Ortak olanlar:** müşteri hesapları, kasa, fiyatlar, ortalama maliyet, stok uyarısı (toplam stok üzerinden) ve raporlar. Şube bazında stok değeri ve bu ayın satışı **Şube özeti**'ndedir.
- Şubeli kaydın sürümü bir artar (`C.MAX_VER`). 1.1 ve öncesi bu yedeği açmaz, sunucu da eski uygulamadan gelen kaydı reddeder; yoksa şubeler tek depoda birleşirdi.

## Özel fiyat ve kampanya (`www/js/fiyat.js`)
- `parties[id].ozel = {pct, f:{sku: fiyat}}`, `D.kampanya = [{id, ad, from, to, tur, v, pct, off}]`.
- İndirimler üst üste binmez: en ucuz kural uygulanır. Ürüne yazılan özel fiyat her zaman geçerlidir. Pazarlıklı üründe öneri yapılmaz.
- Yalnız satış satırının **önerilen** fiyatını belirler. Elle değiştirilen satıra müşteri seçilince dokunulmaz.

## Terazi barkodu (`www/js/terazi.js`)
- EAN-13: 2 hane önek (varsayılan 27, 28, 29), 5 hane ürün kodu (`item.plu`), 5 hane gram ya da kuruş, kontrol hanesi.
- `cfg.terazi = {on, d:'kg'|'tl', on2:[önekler]}`. Aynı barkodla kayıtlı ürün varsa o ürün geçerlidir.
