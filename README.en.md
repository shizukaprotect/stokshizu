<div align="center">

<img src="docs/assets/readme/hero.jpg" width="100%" alt="StokShizu: stock, sales, credit, repairs and cash in a single app">

[Türkçe](README.md) · **English**

**Android 8+ and browser**  ·  **Works offline**  ·  **No ads, no account**  ·  **GPL-3.0**

[Screens](#screens) · [What it does](#what-it-does) · [Install](#install) · [First day](#first-day) · [Privacy](#privacy) · [Multiple devices](#multiple-devices) · [Development](#development) · [Releases](https://github.com/shizukaprotect/stokshizu/releases)

</div>

**StokShizu** is a free stock and sales app for small shops. What is left, what was sold, who owes what and how much cash
should be in the drawer: you see it all on your phone.

It suits any kind of shop. On first start you pick what you sell, and categories, units and examples follow. Records stay on your own device.

> **First release.** Tested automatically on a computer, not yet regularly on different phones. Back up often.
> The interface is in Turkish, with an English beta.

<a id="screens"></a>

<img src="docs/assets/readme/h-01.png" width="100%" alt="01 Screens">

<table>
  <tr>
    <td align="center" width="25%"><img src="docs/assets/readme/app-panel.jpg" alt="Sales of the day, profit of the month, receivables and to-dos"><br><b>Panel</b><br><sub>Today at a glance</sub></td>
    <td align="center" width="25%"><img src="docs/assets/readme/app-urunler.jpg" alt="Product list with stock levels"><br><b>Products</b><br><sub>Stock and warnings</sub></td>
    <td align="center" width="25%"><img src="docs/assets/readme/app-satis.jpg" alt="Sales slip with product search and payment type"><br><b>Sale</b><br><sub>Scan or search</sub></td>
    <td align="center" width="25%"><img src="docs/assets/readme/app-cari.jpg" alt="Customer and supplier balances"><br><b>Ledger</b><br><sub>Receivables and debts</sub></td>
  </tr>
  <tr>
    <td align="center" width="25%"><img src="docs/assets/readme/app-servis.jpg" alt="Repair jobs and their status"><br><b>Repairs</b><br><sub>Items in for repair</sub></td>
    <td align="center" width="25%"><img src="docs/assets/readme/app-kasa.jpg" alt="Expected cash and closing the day"><br><b>Cash</b><br><sub>End-of-day count</sub></td>
    <td align="center" width="25%"><img src="docs/assets/readme/app-rapor.jpg" alt="Profit and loss report"><br><b>Reports</b><br><sub>Revenue, cost, profit</sub></td>
    <td align="center" width="25%"><img src="docs/assets/readme/app-aydinlik.jpg" alt="The panel in light theme"><br><b>Light theme</b><br><sub>Your choice</sub></td>
  </tr>
</table>

<sub>The shop, people and amounts are examples.</sub>

<a id="what-it-does"></a>

<img src="docs/assets/readme/h-02.png" width="100%" alt="02 What it does">

<img src="docs/assets/readme/highlights.jpg" width="100%" alt="Quick sale. Who owes what. Items in for repair. Does the drawer match?">

- **Stock and sales.** Sales, returns, goods receipts, orders and counts update stock, cost and cash. Barcodes, serial numbers, warranty certificates, labels. Mistakes are voided, not deleted.
- **Customers and suppliers.** Credit sales, instalments, partial payments, TRY plus USD, EUR, CHF and GBP. Prepares a WhatsApp or SMS reminder that you send yourself.
- **Repairs.** Intake, status, promised date, parts taken from stock, delivery and payment.
- **Cash and reports.** End-of-day count, expenses, net profit, best sellers, dead stock, reorder suggestions. PDF and Excel export.
- **Branches and prices.** Separate stock per branch with transfers, customer prices, dated campaigns, weigh-scale barcodes.
- **Sizes, expiry, cheques.** Separate stock per size and colour, expiry warnings, cheque and promissory note due dates.
- **On the phone.** Daily automatic backup to a folder you pick, password-locked backups, PIN or fingerprint lock, Bluetooth receipt printer (58 and 80 mm).
- **English interface (beta).** Pick it in Settings → Appearance (*Ayarlar → Görünüm*).
- **Also.** Excel and CSV import, backup with photos, a built-in guide and an optional assistant that turns Turkish sentences into records you approve.

<details>
<summary><b>Known limits</b></summary>

- The info slip is not a fiscal document and does not replace an invoice or till receipt.
- Automatic backup, fingerprint unlock and the receipt printer need the Android app.
- The app lock stops someone holding your phone; it does not encrypt the records on it.
- Branches share one cash drawer and one customer ledger.
- The English interface is a beta: some messages, the guide, the assistant, PDF and Excel files stay in Turkish.
- The warranty terms are a sample. Adapt them before use.
- Backups are unencrypted until you set a password. A forgotten password cannot be recovered.
- Old `.xls` files are not supported; save them as `.xlsx`.

</details>

<a id="install"></a>

<img src="docs/assets/readme/h-03.png" width="100%" alt="03 Install">

**Android:** download `StokShizu.apk` from [Releases](https://github.com/shizukaprotect/stokshizu/releases) and open it. If the page is empty, the first APK is not published yet. Install updates over the old version; uninstalling deletes your records.

**Browser:** download [`dist/index.html`](dist/index.html) and open it in Chrome or Edge. Keep the file in one place and always use the same browser, because the records live there.

<a id="first-day"></a>

<img src="docs/assets/readme/h-04.png" width="100%" alt="04 First day">

1. Pick your shop type.
2. Add your products and enter what you already have as opening stock (*Açılış stoğu*), or import the Excel template.
3. Start the cash drawer under İşlemler → Kasa.
4. Make the first sale with the *Sat* button.
5. Take a backup and keep it off the phone.

<a id="privacy"></a>

<img src="docs/assets/readme/h-05.png" width="100%" alt="05 Privacy">

- Records stay on your device. No account, ads or usage tracking.
- The only automatic request is for exchange rates, and it carries nothing about your shop.
- The AI assistant is optional. If you connect it, your question and the records it needs, including customer names, go to the AI service.
- Only a backup can restore records after a lost phone or an uninstall.

Security reports: [`SECURITY.md`](SECURITY.md)

<a id="multiple-devices"></a>

<img src="docs/assets/readme/h-06.png" width="100%" alt="06 Multiple devices">

If several people work in the shop, run the server on one computer there. Phones connect over the same Wi-Fi and share the
same records. The server enforces three roles: cashier, staff and manager; a cashier never receives purchase prices or profit. For the shop's own
network only, do not expose it to the internet. Setup (Turkish): [`docs/sunucu.md`](docs/sunucu.md)

<a id="development"></a>

<img src="docs/assets/readme/h-07.png" width="100%" alt="07 Development">

Plain JavaScript, no framework and nothing to install. Node 22 is enough.

```
node tools/tek-dosya.js     # builds dist/index.html from www/
node test/hepsi.js          # logic, permission and bundle tests
python3 test/tarayici/calistir.py   # browser tests (Playwright)
```

`www/` source · `android-app/` Android app (Java, no libraries) · `sunucu/` server (Node, no packages) · `test/` tests, run on every push.
More: [architecture](docs/ARCHITECTURE.md), [building the APK](docs/android.md) (Turkish).

Storage names starting with `hmstock` must not change, or older records can no longer be opened.

<a id="license"></a>

<img src="docs/assets/readme/h-08.png" width="100%" alt="08 License">

**Code.** GPL-3.0 (© 2026 shizukaprotect), see [`LICENSE`](LICENSE). You may use, change and share it; anyone who shares it must offer the source under the same license. No warranty.

**Mascot.** The Shizu character and the names "Shizu" and "StokShizu" are not covered by the GPL, all rights reserved. Modified versions must use their own name and mascot, see [`LISANS-maskot.txt`](LISANS-maskot.txt).

**Third-party components.** [`www/assets/LISANSLAR.txt`](www/assets/LISANSLAR.txt)
