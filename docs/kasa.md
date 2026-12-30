# Kasa ve giderler
Mantık `www/js/kasa.js` (SSKasa, testli), ekran `www/js/kasa-ui.js` (SSKasaUI), stil `www/css/kasa.css`. Ekranlar: İşlemler → Kasa, Raporlar → Giderler, Kâr / zarar altında "Net kâr".

## Veri
- `D.gider[]`: `{id, no GDR-…, ts, cts, cat, amt (KDV dahil TL), vat?, pay nakit|kart|havale, note?, status, tpl?, tym?, by?}`
- `D.kasa[]`: `acl` açılış · `gir` para koyma · `cik` para alma (`why` banka|sahip|diger) · `doviz` (`dir` sat|al, `cur`, `camt`) · `kap` gün sonu (beklenen, sayılan, fark, neden, küpürler, kaynak dökümü)
- `D.cfg.giderCats`, `D.cfg.giderSablon`: özel türler ve aylık hatırlatmalar. Aylık gider yalnız önerilir.

## Kurallar
- Kasa hareketleri belge, fiş, gider ve servis kayıtlarından türetilir; ayrıca yazılmaz.
- Beklenen = son sayımda sayılan + sonraki nakit. Sayılmış güne sonradan yazılan kayıt bugünü değiştirmez, o günün kapanışında "sonradan değişti" olarak görünür.
- Belge iptalinde para iptal anında geri verilmiş sayılır. Fiş, gider ve elle kayıt iptali yazım düzeltmesidir, hiç olmamış sayılır.
- Dövizli nakit TL'ye karışmaz, kendi biriminde izlenir ve ayrı sayılır.
- Net kâr = brüt kâr + servis geliri − giderler (KDV yazıldıysa KDV hariç). Servis geliri ayrı satırdır: o ay teslim edilen tamirlerin KDV hariç ücreti (işçilik genel KDV oranıyla, parça kendi oranıyla ayrılır) − parça maliyeti; garantide yalnız parça maliyeti düşer. Kasa ve stok sayım farkı dahil değildir. Brüt rakamlar değişmez.
- Yetkiler: `kasa` (sayım, kapanış), `kasa.para` (elle para, geri alma), `gider`. Kasiyerde yalnız `kasa`; giderler ve mal alımı tek satırda toplanır.

## Servis bağlantısı
`D.servis` dizi ya da nesne olabilir; her kayıtta `pays` (ya da `payments`, `odemeler`): `[{ts, amt, method|pay, cur?, camt?, status?}]`. Başka biçim gelirse `servisEvents` uyarlanmalı.

## Sınırlar
- Öğleden önce kapatılan güne sonradan yazılan geçmiş tarihli belge (saati 12:00) sonraki sayıma girer.
- Yayım öncesi sürümler bu veriyi tanımaz; o sürümde açılıp kaydedilirse gider ve kasa kayıtları düşer.
