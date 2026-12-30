# Garanti belgesi ve bilgi fişi (`www/js/belge.js`, `SSBelge`)

- **Giriş:** satış belgesi penceresi ve seri numarası kartı. **Ayarlar → Belge ve garanti:** adres, müşteriye görünen telefon, alt not, garanti koşulları. Telefon, “Uyarı SMS numarası”ndan ayrıdır; o numara belgeye yazılmaz.
- **Akış:** kayıt → `certs` / `certModel` / `receiptModel` → `layout` (çizim listesi) → uzun PNG ve A4 PDF. PDF yazısı gömülü DM Sans'tır (`pdf-yazi.js`), seçilebilir; yazı tipinde olmayan harf varsa (Kiril, Arap) sayfa resim olarak basılır.
- **Geçerlilik:** satış iptal, iade, yeniden satılmış ya da ürün stoktaysa belge verilmez. Her dışa vermeden önce yeniden bakılır.
- **Ürün:** garanti süresi olan her ürün için çalışır. Seri takipli üründe her seri ayrı belge alır; seri takipsiz üründe satır başına tek belge çıkar, kalan adet yazılır.
- **Numara:** `GB-<satış no>-<sıra>`; kayıttan türetilir, sayaç yoktur. Belge ilk verildiğinde `D.garanti[hareket|seri] = {no, ay, ts}` yazılır; ürün kartındaki süre sonradan değişse de belge aynı kalır. “Belgeyi … aya çevir” ile bilerek değiştirilir. Koşullar metni ve mağaza bilgisi dondurulmaz.
- **QR:** `GB-000001-1\nSeri: ABC`, seri takipsiz üründe `\nÜrün kodu: SKU` (düz metin; imza ya da doğrulama değildir).
- **Koşullar metni şablondur, yasal metin değildir.** `cfg.garantiOnay` işaretlenene kadar hazırlama ekranında uyarı çıkar; uyarı belgeye basılmaz.
- **Fiş:** “Bilgi fişidir, mali değeri yoktur”. Mezat satışında (isteğe bağlı bölüm) müşterinin ödediği çekiç bedeli yazılır. Dövizli satışta tutar belge parasıyla, altında TL karşılığı. Uzun fişte “Paylaş” PDF gönderir.
- **WhatsApp:** yalnız `wa.me` taslağı açılır; dosyayı kullanıcı ekler, iletiyi kullanıcı gönderir.
- **Test:** `node test/belge.test.js`.
