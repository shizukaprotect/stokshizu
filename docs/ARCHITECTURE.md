# StokShizu: architecture on one page

Offline-first stock, sales and customer-ledger ("cari") app for any kind of shop. Plain ES scripts, no framework, no modules. `www/` is the source; `node tools/tek-dosya.js` inlines CSS, JS, fonts and images into `dist/index.html`, which is wrapped as an Android WebView APK. The same code can run in a desktop shell (`window.SSDesktop`) or as a client of a LAN hub. The Android wrapper is in `android-app/`, the hub (Node, no packages) in `sunucu/`; the desktop shell is not in this repo.

## Modules (`www/js`, each exposes one `SS*` global)
| Layer | Files | Role |
|---|---|---|
| Domain, no DOM, `require`-able | `core` `cari` `borc` `insight` `excel` `barcode` `servis` `kasa` `hatirlat` `sektor` | stock and documents, ledger, debt payoff, suggestions, barcodes, repairs, cash drawer and expenses, reminders, shop type and optional sections |
| Assistant, no DOM | `kurt` `komut` `tanima` | system prompt and write/settings tool definitions, Turkish command parser, photo-recognition request (see "Shop type"). Read-only query tools and all tool execution are in `app.js` |
| Persistence | `storage` `photo` `kayit` `sifre` | main state, backups, hub client; photo blobs; password-locked backups; "saved" messages wait for the write |
| Device and hub | `telefon` `merkez` | bridge to `ShizuNative` with browser fallbacks; connecting the phone to the hub |
| UI | `app` | core screens, event dispatch, permissions, import/export, startup |
| Feature modules (domain half is `require`-able, screen half gets helpers through `init(x)`) | `cek` `skt` `cesit` `yazici` `fiyat` `terazi` `sube` | cheques and notes (`D.cek`, keyed by ledger slip id), expiry lots (`D.skt`), size/colour groups (`item.grp`), ESC/POS receipt printing, customer prices and campaigns, scale barcodes, branches (see `sube.md`) |
| Language | `dil` `dil-en` | English beta: translates text nodes on screen from a dictionary (`#` = number). Records, inputs, messages, PDF and Excel stay Turkish; `<option>`s keep their stored value |
| This device only | `kilit` `otoyedek` | app lock and daily backup; state is in `localStorage`, never in `D` |
| Feature screens | `servis-ekran` `kasa-ui` `hatirlat-ui` `belge` `duzeltme` | repairs, cash and expenses, reminders, warranty card and info slip, fixing old records. Each gets app helpers through `init(x)` |
| Presentation | `charts` `cizim` `icons` `vitrin` `hikaye` `kitap` `kilavuz` `sky` `sihir` `hareket` `motion` `trail` `ses` `hafif` `gecis` `astro` | charts, art, showcase, guide, animation, sound |
| Data / vendor | `icon-pack` `sky-data` `pdf-yazi` `pdf-yazi-veri` (embedded PDF font); `vendor/` ZXing (no version string), qrcode | generated or third-party |

Load order is the `<script>` order in `index.html`. `app.js` captures `SSCore`, `SSStore`, `SSCari`, `SSCharts` and `SSPhoto` at load, so they must come first. `komut`, `tanima`, `kitap`, `kilavuz`, `hikaye`, `ses` and `sihir` load after it and are looked up at call time.

## Data flow
1. Startup: `init()` -> `detectSync()` -> `authGate()` -> `SSStore.load()` -> `C.migrate` + `C.repair` -> `C.buildIndex` -> `render()`.
2. Action: one delegated click listener reads `data-a` / `data-v`, checks `ACT_PERM`, tries `authAction()`, then a `switch` in `app.js`.
3. Stock change: build moves -> `postMoves()` (`C.validateMoves`, `C.stampMove`, append) -> `changed()` = rebuild index, `persist()` (250 ms debounce), re-render as HTML strings.

`D` is the only persisted truth. `IDX` is derived and never saved. `ui`, `tx` and `doc` (draft slip) are in-memory only.

## State shape (`C.emptyD()`)
```
D = { ver, cfg{company, rates, vatDefault, lockTs, backupKeep, ...},
      items{sku}, prices{sku:{buy,sell,cur}}, parties{id}, docs{id},
      moves[], cari[], plan[], audit[], seq{}, periods[],
      servis[], gider[], kasa[], garanti{}, cek{slipId}, skt[], kampanya[] }
```
- `moves` is chronological; types are `in out ret adj xfer`. Quantity on hand is computed from it, not stored.
- Documents and ledger slips are voided, not deleted. Party balance = debit - credit; positive means they owe the shop.
- Sale prices include VAT; purchase prices exclude it. One warehouse (`MAIN_WH`) unless branches are switched on (`cfg.sube`, `D.ver` + 1); otherwise older multi-warehouse data is merged on load.

## Storage layers (`storage.js`)
1. Hub, if active: `/api/state?base=rev`, optimistic concurrency, 409 = conflict.
2. Device file through Capacitor Filesystem. **Not present in the current APK.**
3. IndexedDB `hmstock`/`kv`/`state`, the effective primary store in the APK. Daily `yedek-YYYY-MM-DD.json` snapshots sit in the same database.
4. localStorage `hmstock-veri`, used only when IndexedDB fails and there is no file layer; also holds UI preferences.

Without a hub, the candidate with the newest `savedAt` wins. Photos live in a separate IndexedDB (`hmstock-foto`); the JSON backup holds only their ids. `hmstock*` names are a compatibility contract.

## Shop type
`cfg.sektor` (`genel giyim elektronik market kozmetik hirdavat kirtasiye taki diger`) and `cfg.modul` (`mezat borc saat`, optional sections) come from `sektor.js`. They only change suggestions, labels and which sections show; user records are never rewritten.
- `SSKurt.system(D.cfg)` returns the assistant prompt for the shop type; `SYSTEM` is the general default. Tool and argument names are a contract: `ayda_saat` means units sold per month and `cap` means size, for any product.
- `SSTanima.request(b64, hint, sektor)` asks for name, brand, model, colour, size, category and barcode; watch fields only for `taki`. Use `fields(g)` for the form and `summary(g)` for the card. A barcode is accepted only if its check digit is right.
- `SSKomut.parse(text, {items, parties})`: item fields `beden`, `cat` and `unit` are optional but improve size and weight sentences. `price` is always per unit. For weighed goods the spoken amount is a total ("3 kg elma 90 liraya": q 3, price 30, total 90) unless the sentence says "kilosu" or "-den"; for counted goods it is per unit unless it says "toplam" or "hepsi". Sizes and model numbers ("42 numara", "64 GB", "10'luk") are never quantity or price. Known limit: one product per sentence.
- In a credit sale an ambiguous or unknown customer is not chosen: `party` stays null and `partyName` holds what was said.
- The guide (`kilavuz.js`) is one text for every shop; `[[key]]` in it becomes the chapter number.

## Extension points
- New button: emit `data-a="x"`, add `case 'x'`, and an `ACT_PERM` entry if restricted.
- New report: an entry in `RTABS`, its render branch, and a table function for Excel/PDF.
- New persisted field: `emptyD()` + `migrate()`; add validation in `repair()`.
- New exchange-rate source: `RATE_SOURCES`. New settings section: the `secs` list used by `sxSec`.
- New assistant tool: definition in `kurt.js` (`TOOLS`; add to `WRITE` if it changes data) or `AI_TOOLS` in `app.js` (read-only queries); execution always in `app.js`.

## Read before changing
- Feature notes: `servis.md`, `kasa.md`, `belge.md`, `hatirlat.md`, `duzeltme.md`, `sunucu.md`, `android.md`.
- The hub checks roles itself: a new top-level field in `D` needs an entry in `EK_ALANLAR` (`sunucu/yetki.js`).
- Rebuild `dist` after every change; it is a committed build product.
- `buildIndex` runs over all moves on every change, so cost grows with history.
