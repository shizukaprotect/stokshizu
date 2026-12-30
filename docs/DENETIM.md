# Denetim bulguları (2026-12-30)

Yayım öncesi denetimin kaydıdır. Satır numaraları düzeltme öncesi iç sürüme (3.13.3) aittir.

| Önem | Kod | Bulgu | Yer | Durum |
|---|---|---|---|---|
| P0 | A01-1 | First stock via count (or return) is costed at 0, so profit is overstated | www/js/core.js:390 | DÜZELTİLDİ |
| P1 | A01-2+A02-3 | Backdated sale of a serial item leaves the sold serial in stock and unfixable | www/js/core.js:361 | DÜZELTİLDİ |
| P1 | A01-3+A02-1+A10-1 | Voiding a receipt after some sales can make average cost negative | www/js/core.js:241 | DÜZELTİLDİ |
| P1 | A03-1 | Paid cash sales enter the FIFO pool and hide overdue receivables | www/js/cari.js:135 | DÜZELTİLDİ |
| P1 | A03-2 | Settled foreign-currency debt leaves a false TRY receivable; no FX-difference entry | www/js/cari.js:226 | DÜZELTİLDİ |
| P1 | A03-3 | Partial payment from 'Öde' marks the whole installment as paid | www/js/app.js:2123 | DÜZELTİLDİ |
| P1 | A05-1+A05-2+A04-2 | Restoring a daily snapshot or a file discards live data with no recoverable copy | www/js/app.js:3804 | DÜZELTİLDİ |
| P1 | A05-4+A08-3 | Backups silently omit product photos although the UI says they hold all data | www/js/app.js:3990 | DÜZELTİLDİ |
| P1 | A08-1 | Android Back always closes the app; open sheets and drafts are lost | www/js/app.js:1087 | DÜZELTİLDİ (yeni APK kabuğu; telefonda denenmedi) |
| P1 | A08-2 | Sale draft lives only in memory; Activity re-creation or Back wipes it | www/js/app.js:41 | DÜZELTİLDİ (yeni APK kabuğu; telefonda denenmedi) |
| P1 | A09-1 | Re-scanning an item after typing its quantity concatenates (5 -> 51) | www/js/app.js:1517 | DÜZELTİLDİ |
| P1 | A09-3 | After editing qty/price, the next tapped field loses focus and typed text | www/js/app.js:4345 | DÜZELTİLDİ |
| P1 | A10-2 | Goods received today are reported as dead stock "not sold for 180 days" | www/js/core.js:735 | DÜZELTİLDİ |
| P1 | A11-1 | CSV import turns 449,90 into 44990 and 1.250,50 into 1.2505; strips barcode zeros | www/js/app.js:3769 | DÜZELTİLDİ |
| P1 | A11-2 | Turkish ANSI CSV: Alış/Satış columns silently ignored, products created at price 0 | www/js/app.js:3725 | DÜZELTİLDİ |
| P1 | A11-3 | Re-importing the app's own stock report adds stock value (TL) to the stock quantity | www/js/app.js:3731 | DÜZELTİLDİ |
| P1 | A11-5 | 'Bakiye listesi (PDF)' always fails: right is not a function | www/js/app.js:2220 | DÜZELTİLDİ |
| P1 | A12-2 | 'ödeme aldım / ödeme yaptı' from a customer is recorded as money paid out, not collected | www/js/komut.js:117 | DÜZELTİLDİ |
| P1 | A12-3 | Model number or quantity next to the price is added into it (9,900 becomes 9,938) | www/js/komut.js:36 | DÜZELTİLDİ |
| P1 | A12-4 | Two payments or sales in one request: the first approval card is silently cancelled | www/js/app.js:2747 | DÜZELTİLDİ |
| P1 | A15-1+A04-1 | Transient IndexedDB read failure is treated as 'no data'; empty DB then overwrites all | www/js/storage.js:63 | DÜZELTİLDİ |
| P1 | A15-2+A09-2 | Draft slip keeps its old date: next morning's first sale is booked to yesterday | www/js/app.js:1492 | DÜZELTİLDİ |
| P2 | A01-4 | Backdated sale before its receipt: COGS tracks today's list price, even in locked months | www/js/core.js:227 | DÜZELTİLDİ |
| P2 | A01-5 | Toggling serial tracking at zero stock makes earlier sales impossible to void | www/js/core.js:354 | DÜZELTİLDİ |
| P2 | A02-2 | Customer return pre-fills another customer's price, so the refund can be wrong | www/js/app.js:1500 | DÜZELTİLDİ |
| P2 | A02-4 | Return dated on the sale's own past day stays unlinked, so the sale can still be voided | www/js/core.js:461 | DÜZELTİLDİ |
| P2 | A02-6 | Voiding a document from a closed month rewrites that month's ledger balance | www/js/app.js:1794 | DÜZELTİLDİ |
| P2 | A02-7 | Changing currency on a receipt/order silently replaces typed or agreed prices | www/js/app.js:4400 | DÜZELTİLDİ |
| P2 | A03-4 | After undo, a repeated voice payment closes the wrong installment | www/js/app.js:2995 | DÜZELTİLDİ |
| P2 | A03-5 | Creditor saved as a customer vanishes from debt totals once fully repaid | www/js/cari.js:278 | DÜZELTİLDİ |
| P2 | A03-6 | Kasa özeti omits all cash sales made without a customer | www/js/cari.js:198 | DÜZELTİLDİ |
| P2 | A03-7 | Payment in a second currency is revalued daily, so remaining FX debt drifts | www/js/cari.js:338 | DÜZELTİLDİ |
| P2 | A04-3 | Two open tabs/windows silently overwrite each other's sales | www/js/storage.js:195 | DÜZELTİLDİ |
| P2 | A04-4 | Hub mode: sale made while remote update loads is lost after 'kaydedildi' | www/js/app.js:2257 | DÜZELTİLDİ |
| P2 | A04-5 | Sale shows 'kaydedildi' before it is written; killed app loses it (0.3-0.8 s) | www/js/app.js:61 | DÜZELTİLDİ |
| P2 | A05-3 | Foreign JSON with any 'items' key is accepted as a backup and wipes all data | www/js/storage.js:108 | DÜZELTİLDİ |
| P2 | A05-5 | Script in a crafted backup executes: coverDays, item.lead, party.term, doc.cur unescaped | www/js/app.js:3267 | DÜZELTİLDİ |
| P2 | A05-6 | Failed restore reports an error but keeps bad data, then saves it; app cannot start | www/js/app.js:3807 | DÜZELTİLDİ |
| P2 | A06-1 | Stored script injection via payment-plan id runs on every app start | www/js/app.js:502 | DÜZELTİLDİ |
| P2 | A06-2 | Ten more backup/hub fields reach innerHTML unescaped (number/currency trusted) | www/js/app.js:1220 | DÜZELTİLDİ |
| P2 | A07-1 | Failed /api/info at startup leaves a cashier with full administrator UI | www/js/app.js:4457 | DÜZELTİLDİ |
| P2 | A07-2 | Cashier can see purchase cost, stock value and profit despite the role promise | www/js/app.js:1224 | DÜZELTİLDİ |
| P2 | A07-3 | Cashier can reinstate a voided ledger slip; slipunvoid has no permission entry | www/js/app.js:4183 | DÜZELTİLDİ |
| P2 | A07-4 | Roles are enforced only in the browser: every role reads and writes the whole database | www/js/storage.js:207 | DÜZELTİLDİ (sunucu/) |
| P2 | A07-5 | Automatic currency rates are stored without any plausibility check | www/js/app.js:3885 | DÜZELTİLDİ |
| P2 | A08-4 | Startup waits without a timeout for /api/info on a host outside the APK | www/js/app.js:2232 | DÜZELTİLDİ |
| P2 | A08-5 | 'Kamera' and 'Fotograf cekerek okut' open a file picker, not the camera | www/js/app.js:946 | DÜZELTİLDİ (yeni APK kabuğu; telefonda denenmedi) |
| P2 | A08-6 | Barcode scanner never falls back to ZXing when BarcodeDetector rejects | www/js/app.js:3825 | DÜZELTİLDİ |
| P2 | A09-5 | Visiting another document type silently discards the unfinished sale | www/js/app.js:1935 | DÜZELTİLDİ |
| P2 | A09-7 | No upper bound on numbers: a mis-scanned barcode or long digits are accepted | www/js/app.js:21 | DÜZELTİLDİ |
| P2 | A10-3 | Reorder and stock orbit divide by 90 days for new products, contradicting forecast | www/js/core.js:761 | DÜZELTİLDİ |
| P2 | A10-4 | Trend report compares the partial current month with the whole previous month | www/js/app.js:3194 | DÜZELTİLDİ |
| P2 | A10-5 | Month story shows a fully returned sale as best sale, best day and top seller | www/js/borc.js:148 | DÜZELTİLDİ |
| P2 | A10-6 | "Potential gross profit" subtracts the cost of items that have no price | www/js/app.js:3218 | DÜZELTİLDİ |
| P2 | A10-8 | Weekday average revenue is divided by 12 weeks even when only 3-4 weeks of data exist | www/js/insight.js:41 | DÜZELTİLDİ |
| P2 | A11-4 | Numeric Excel prices with exactly 3 decimals are imported 1000 times too high | www/js/app.js:3750 | DÜZELTİLDİ |
| P2 | A11-6 | Document PDFs: unit price runs into VAT (1.234,5020), € prints as ?, serials cut | www/js/app.js:3590 | DÜZELTİLDİ |
| P2 | A11-7 | KDV column: 20% cell imports as 0.2, "%20" text becomes 0, 250 and -20 accepted | www/js/app.js:3750 | DÜZELTİLDİ |
| P2 | A11-8 | EAN-13 barcodes starting with 0 are not found when scanned with the ZXing reader | www/js/app.js:3848 | DÜZELTİLDİ |
| P2 | A12-1 | Online assistant failure after a tool call re-records the same sale via offline fallback | www/js/app.js:2600 | DÜZELTİLDİ |
| P2 | A12-5 | Ambiguous product or customer names silently pick one instead of asking | www/js/komut.js:69 | DÜZELTİLDİ |
| P2 | A12-6 | Quantity, card payment and full-form prices are misheard and replaced by silent defaults | www/js/komut.js:133 | DÜZELTİLDİ |
| P2 | A12-7 | Everyday sale sentences with apostrophe suffixes are not understood offline | www/js/komut.js:68 | DÜZELTİLDİ |
| P2 | A12-8 | Saying 'kes' (stop) approves pending actions, including document cancellation | www/js/kurt.js:68 | DÜZELTİLDİ |
| P2 | A13-1 | Unsold-stock advice rescans all moves; Home and product card freeze for seconds | www/js/borc.js:237 | DÜZELTİLDİ |
| P2 | A14-1 | Floating Sat / + Yeni ürün buttons cover stock count and PDF button at max scroll | www/css/hareket.css:118 | DÜZELTİLDİ |
| P2 | A14-3 | Borç kapanışı header buttons: label cut off, and page overflows sideways at 360px | www/css/astro.css:531 | DÜZELTİLDİ |
| P2 | A15-4 | Boot safety net is disabled before boot: a startup exception leaves an endless splash | www/js/app.js:4681 | DÜZELTİLDİ |
| P2 | V19-1 | Paired phone silently falls back to a standalone empty app when /api/info fails |  | DÜZELTİLDİ |
| P2 | V19-2 | No CSP; meta CSP works in desktop Chrome |  | DÜZELTİLDİ (APK sayfasında) |
| P2 | V20-X1 | Duplicate keyframe names hide the alert bell |  | DÜZELTİLDİ |
| P3 | A01-6 | Voiding an older serial return links the next return to the wrong sale | www/js/core.js:278 | DÜZELTİLDİ |
| P3 | A01-7 | Fractional quantities leave float residue: false negative-stock warning | www/js/core.js:264 | DÜZELTİLDİ |
| P3 | A02-5 | Returning more than the customer bought consumes another customer's sale | www/js/core.js:472 | DÜZELTİLDİ |
| P3 | A02-8 | Unit price is rounded before multiplying, so stock/report totals differ from the document | www/js/core.js:540 | DÜZELTİLDİ |
| P3 | A03-8 | Debt curve and month story ignore FX revaluation shown elsewhere | www/js/cari.js:357 | DÜZELTİLDİ |
| P3 | A04-6 | After the IDB connection closes, every save and 'Tekrar dene' fails until restart | www/js/storage.js:56 | DÜZELTİLDİ |
| P3 | A04-7 | Stale localStorage copy with a later clock stamp beats every newer IDB save | www/js/storage.js:262 | DÜZELTİLDİ |
| P3 | A05-7 | Backup from a newer app version is accepted and its unknown data silently dropped | www/js/core.js:73 | DÜZELTİLDİ |
| P3 | A05-8 | Move with sku '__proto__' in a backup pollutes Object.prototype | www/js/core.js:263 | DÜZELTİLDİ |
| P3 | A06-3 | One malformed ratesTs or period.ym in a backup makes Settings unusable | www/js/app.js:3427 | DÜZELTİLDİ |
| P3 | A07-6 | Pairing token over http is accepted, so passwords can be sent in cleartext | www/js/app.js:2230 | DÜZELTİLDİ (sunucu/) |
| P3 | A07-7 | Unticking 'Beni hatırla' still keeps the session after the browser is closed | www/js/storage.js:139 | DÜZELTİLDİ |
| P3 | A07-8 | Assistant sends customer name and phone to the AI though settings say 'summary only' | www/js/app.js:2497 | DÜZELTİLDİ |
| P3 | A08-7 | App tells users downloads may not work although this APK saves them | www/js/app.js:3626 | DÜZELTİLDİ |
| P3 | A08-8 | Wrapper hardening: open JS bridge, user CAs, cleartext, unused permissions | AndroidManifest.xml:1 | DÜZELTİLDİ (yeni APK kabuğu; telefonda denenmedi) |
| P3 | A09-6 | Non-serial return accepts more units than were ever sold, without a warning | www/js/app.js:1664 | DÜZELTİLDİ |
| P3 | A09-8 | Saving a draft left over from before 'delete all data' throws a TypeError | www/js/app.js:4292 | DÜZELTİLDİ |
| P3 | A10-7 | "Previous 30 days" in insights covers only 26 days | www/js/insight.js:82 | DÜZELTİLDİ |
| P3 | A13-2 | Ledger totals rescan the whole ledger per party; Cari tab and search freeze | www/js/cari.js:166 | DÜZELTİLDİ |
| P3 | A13-3 | localStorage fallback stops saving at roughly 28,000 moves | www/js/storage.js:202 | DÜZELTİLDİ |
| P3 | A13-4 | Page-turn animation adds about 0.3 s CPU to every tab tap on a slow phone | www/js/sihir.js:110 | DÜZELTİLDİ (yavaş cihazda hafif geçiş) |
| P3 | A14-2 | No focus trap in sheets; hidden Sat button stays focusable and replaces an open form | www/js/app.js:1091 | DÜZELTİLDİ |
| P3 | A14-4 | Time-of-day colours in light theme put pale text on the purple backup tile (2.2-3.7:1) | www/css/zaman.css:14 | DÜZELTİLDİ |
| P3 | A14-5 | Wrong Turkish suffix on debt payoff date: "2027’da", "2028’da" | www/js/app.js:618 | DÜZELTİLDİ |
| P3 | A14-6 | Report panels have no inner padding; donut legend touches the card border | www/css/viz.css:138 | DÜZELTİLDİ |
| P3 | A14-7 | 11-12px helper text dimmed to 70% falls below 4.5:1 | www/css/astro.css:575 | DÜZELTİLDİ |
| P3 | A14-8 | Main touch targets are under 40px, including all five header buttons | www/css/design.css:138 | DÜZELTİLDİ |
| P3 | A15-3 | Bundled SheetJS 0.18.5 is vulnerable: opening a crafted .xlsx pollutes Object.prototype | www/js/app.js:3769 | GİDERİLDİ (kütüphane çıkarıldı, yerine `excel.js`) |
| P3 | A15-5 | Third-party licence texts are missing from the repo and from the shipped single file | www/js/icon-pack.js:2 | KISMEN (liste var; eksik metinler LISANSLAR.txt sonunda) |
| P3 | A15-6 | Tests and generators named in source headers are absent from the snapshot | www/js/core.js:2 | DÜZELTİLDİ (test/) |
| P3 | V19-3 | Hash-based script-src option |  | DÜZELTİLDİ (APK sayfasında) |
