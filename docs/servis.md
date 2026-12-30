# Servis takibi (tamir ve bakım)

`www/js/servis.js` (`SSServis`): kurallar, DOM yok, `test/servis.test.js`. `www/js/servis-ekran.js` (`SSServisUI`): ekranlar. `www/css/servis.css`.
Giriş: İşlemler → Servis; açık tamir varsa Panel'de "Serviste n ürün" kartı (sözcük dükkân türüne göre: ürün, cihaz, alet).

- **Veri:** `D.servis[]`, numara `SRV-000001` (`D.seq.SRV`). Kayıt silinmez; "İade (tamir edilmedi)" ile kapanır. Bozuk ya da eski veri `SSServis.repair` ile düzeltilir (app.js `migr`). Fotoğraf kimlikleri "Fotoğraflı yedek"e girer.
- **Parça:** `out` hareketi, neden "Serviste kullanılan parça", `srv` = kayıt kimliği. Satış değildir: ürün cirosuna, kârına ve satış adedine girmez, stok maliyetinden düşer. Geri konunca `makeStorno`. Hareket ekranından iptal edilen parça da "stoğa döndü" görünür.
- **Ücret:** teslimde borç dekontu (`bdek`), alınan para tahsilat (`tah`). Kısmi ödemede kalan veresiye olur ve müşterinin vadesi uygulanır. Kapora teslimden önce tahsilattır. İadede ya da fazla kaporada para `ode` fişiyle geri verilir ya da hesapta kalır.
- **Kalan:** geçerli fişlerden hesaplanır, müşterinin toplam cari borcundan büyük gösterilmez (borç Cari ekranından da kapanmış olabilir).
- **Garanti:** toplam 0, fiş yok, parça yine stoktan düşer. Seri no satışlarımızda varsa satış tarihi ve ürün kartındaki garanti süresinden bulunur; kullanıcı değiştirebilir.
- **Kapalı dönem:** kapalı tarihe işlem yazılmaz. Kapalı aydaki teslim geri alınamaz. Kapalı ayda takılan parça bugünün tarihiyle stoğa döner.
- **Yetki:** kayıt, durum, mesaj `islem.satis`; parça `islem.depo`; ödeme `cari.tahsilat`; teslim `islem.satis`+`cari.tahsilat`; iade ve geri alma `islem.iptal`; parçayı geri koyma `islem.depo`+`islem.iptal`.
- **Mesaj:** yalnız `wa.me` taslağı açılır, gönderen kullanıcıdır.
