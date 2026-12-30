# Hatırlatmalar

`www/js/hatirlat.js` (`SSHatirlat`, saf mantık) işleri verinin o anki hâlinden çıkarır; `www/js/hatirlat-ui.js` (`SSHatirlatUI`) Panel listesini, mesaj penceresini, Ayarlar bölümünü ve telefon bildirimlerini yönetir. Test: `node test/hatirlat.test.js`.

| Kaynak | Ne zaman listeye girer |
|---|---|
| Müşteri ödemesi | Vade günü. Vade konuşulmamış veresiyede satıştan 7 gün sonra ("gündür açık" yazar). Cari ekranındaki "vadesi geçen" bunu 1 gün sonra sayar. |
| Bizim ödememiz | Taksit günü (en yakın yaklaşan taksit 7 gün önceden, bildirimsiz). Planı olmayan tedarikçide yalnız vadesi yazılı borç. |
| Stok, sipariş, servis, aylık gider, kasa | Uyarı sınırı; beklenen teslim; söz verilen gün (hazır ve kapanmış kayıt hariç); şablon günü; hareketli günün ertesi. |
| Çek ve senet | Vadesinden 2 gün önce, sonucu yazılana kadar. Özellikten önce girilmiş ve 45 günü geçmiş, sonucu yazılmamış çekler hatırlatılmaz. |
| Son kullanma tarihi | `cfg.sktGun` gün önce (varsayılan 30); bütün partiler tek satırda. |
| Yedek | Son yedekten N gün sonra (varsayılan 7). Merkeze bağlı cihazda yok. |

- **Döviz:** carinin bütün açık hesabı tek dövizdeyse kalan o dövizle hesaplanır. Karışıksa defterdeki TL geçerlidir.
- **Taksit bağlanmadan ödenmişse** (cariye borç kalmamışsa) liste "plana bak" der, bildirim gitmez.
- **Bildirim:** 14 gün, günde en fazla bir. İş yalnız vade gününde, ertelemesi bittiği gün ve sürüyorsa pazartesileri bildirilir. Veri her değiştiğinde yeniden kurulur; başka cihazda yapılan ödeme, bu telefonda uygulama açılınca yansır. Ad ve tutar yalnız ayar açıksa yazılır.
- **Mesaj:** taslak açılır, kullanıcı gönderir. Program gönderildiğini bilemez; taslağın açıldığı an `parties[id].remindTs / remindBy` alanlarına yazılır.
- **Saklama:** `D.cfg.hat` (kaynaklar, `gun`, `ton`, `tpl`) yedekle taşınır. Bu cihaza ait: `hmstock-hatirlat` (bildirim, saat, ad), `hmstock-hatirlat-ertele`.
