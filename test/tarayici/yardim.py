"""Tarayıcı testlerinin ortak yardımcısı. Uygulamaya yalnız kullanıcı gibi dokunur (tıklama, yazma, dosya seçme);
sonucu ekrandan ve doğrudan IndexedDB'deki kayıttan okur. Uygulama koduna teste özel hiçbir şey eklenmez.
Başlangıç verisi, uygulamanın kendi SSCore / SSStore modülleriyle yazılıp sayfa yeniden yüklenerek kurulur."""
import functools, json, os, re, threading, time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]


class _Sessiz(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def _sayfa():
    """dist/ klasörünü yalnız bu makineden erişilen bir adreste sunar. file:// kullanılmaz: Chrome orada localStorage'ı
    sekmeler arasında güvenilir paylaşmıyor, iki sekme denetimi rastgele düşüyordu. APK da sayfayı bir adresten açar."""
    if os.environ.get("STOKSHIZU_SAYFA"): return os.environ["STOKSHIZU_SAYFA"]
    sunucu = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(_Sessiz, directory=str(KOK / "dist"))); threading.Thread(target=sunucu.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{sunucu.server_port}/index.html"


SAYFA = _sayfa()
GUN = 86400000

OKU = """() => new Promise((tamam, hata) => { const q = indexedDB.open('hmstock', 1);
  q.onupgradeneeded = () => { q.transaction.abort(); tamam(null); }; q.onerror = () => tamam(null);
  q.onsuccess = () => { const db = q.result, g = db.transaction('kv').objectStore('kv').get('state');
    g.onsuccess = () => { db.close(); tamam(g.result ? JSON.parse(g.result).D : null); }; g.onerror = () => hata(g.error); }; })"""

TOHUM = """async x => { const C = SSCore, D = C.emptyD(), now = Date.now(), g = 864e5; D.cfg.autoRates = false; D.cfg.company = 'Deneme Saat';
  D.cfg.rates = { TRY: 1, USD: 40, EUR: 45, CHF: 50, GBP: 55 }; D.cfg.ratesTs = now; let n = 0;
  [['SAAT1', 'Presage', 'Seiko', 1000, 2400, 10, '4006381333931'], ['SAAT2', 'Klasik 38', 'Mavera', 6000, 9900, 5, '0012345678905'], ['KORDON', 'Deri Kordon', 'Norda', 150, 400, 1, '']].forEach(([sku, model, brand, buy, sell, q, barcode]) => {
    D.items[sku] = { sku, barcode, model, brand, cat: 'Saat', renk: '', beden: '', unit: 'Adet', vat: 20, min: 2, warr: 24, active: true, serial: false }; D.prices[sku] = { buy, sell, cur: 'TRY' };
    D.moves.push({ id: 'g' + (++n), ts: now - 40 * g, ty: 'in', sku, wh: C.MAIN_WH, q: q + (x.gecmis ? 4 : 0), rs: 'Açılış bakiyesi', uc: buy, vat: 20 });
    if (x.gecmis) for (let k = 0; k < 4; k++) D.moves.push({ id: 'c' + (++n), ts: now - (20 - k * 5) * g, ty: 'out', sku, wh: C.MAIN_WH, q: 1, rs: 'Satış', up: sell, uc: buy, vat: 20 }); });
  D.parties.M1 = { id: 'M1', kind: 'cus', name: 'Ayşe Demir', phone: '0530 111 22 33', term: 30, note: '' }; D.parties.T1 = { id: 'T1', kind: 'sup', name: 'Marmara Toptan', phone: '0212 555 66 77', note: '' };
  if (x.ek) new Function('D', 'C', 'now', x.ek)(D, C, now);
  D.moves.sort((a, b) => a.ts - b.ts); const r = await SSStore.save(D); if (!r.ok) throw new Error(r.err); }"""


class Uygulama:
    """Tek bir telefon: kendi deposu olan ayrı bir tarayıcı bağlamı."""

    def __init__(s, tarayici, en=400, boy=850, tema="dark", baslangic="", **ek):
        s.ctx = tarayici.new_context(viewport={"width": en, "height": boy}, locale="tr-TR", timezone_id="Europe/Istanbul", has_touch=en < 600,
                                     reduced_motion="reduce", accept_downloads=True, **ek)
        s.ctx.set_default_timeout(10000)
        s.ag, s.hatalar = [], []
        kendi = SAYFA.rsplit("/", 1)[0]
        s.ctx.route(re.compile(r"^https?://"), lambda r: r.continue_() if r.request.url.startswith(kendi) else (s.ag.append(r.request.url), r.abort()))   # testler ağa çıkmaz
        s.baslangic = "try{localStorage.setItem('hmstock-theme','%s')}catch(e){};%s" % (tema, baslangic)
        s.p = s.sekme()

    def sekme(s):
        p = s.ctx.new_page(); p.add_init_script(s.baslangic); p.on("pageerror", lambda e: s.hatalar.append(str(e)[:300])); p.goto(SAYFA, wait_until="commit"); s.p = p; s.hazir(); return p

    def hazir(s):
        s.p.wait_for_selector("#nav button", timeout=30000)
        s.p.wait_for_function("!document.querySelector('#main .loading') && !document.querySelector('#splash:not(.hide)')", timeout=30000)

    def yenile(s): s.p.reload(wait_until="commit"); s.hazir()
    def tohum(s, gecmis=False, ek=""): s.p.evaluate(TOHUM, {"gecmis": gecmis, "ek": ek}); s.yenile(); return s
    def kapat(s): s.ctx.close()

    # --- kayıt
    def veri(s): return s.p.evaluate(OKU)
    def bekle(s, kosul, ne="kayıt"):
        """Depodaki veri koşulu sağlayana kadar bekler; sağlayan veriyi döndürür."""
        son = time.time() + 8; d = None
        while time.time() < son:
            d = s.veri()
            try:
                if d and kosul(d): return d
            except (KeyError, IndexError, StopIteration): pass
            s.p.wait_for_timeout(100)
        raise AssertionError(f"Beklenen kayıt oluşmadı: {ne}. Bildirim: {s.bildirim()!r}, hata: {s.hata()!r}")

    # --- ekran
    def _sec(s, a, v=None):
        sel = f'[data-a="{a}"]' + (f'[data-v="{v}"]' if v is not None else "")
        kutu = f'#sheetHost {sel}'
        return s.p.locator(kutu if s.p.locator(kutu).count() else f"{sel}:visible").first
    def bas(s, a, v=None): s._sec(a, v).click(); s.p.wait_for_timeout(120)
    def basili(s, a, v=None):
        """Tehlikeli düğmeler basılı tutularak onaylanır."""
        l = s._sec(a, v); l.scroll_into_view_if_needed(); s.p.wait_for_timeout(300); b = l.bounding_box()
        s.p.mouse.move(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2); s.p.mouse.down(); s.p.wait_for_timeout(1200); s.p.mouse.up(); s.p.wait_for_timeout(200)
    def dogrudan(s, a, v=None, **veri):
        """Belirli bir ekranı, menüde dolaşmadan aynı olay yoluyla açar (gezinti ve taşma testleri)."""
        s.p.evaluate("([a,v,x])=>{const b=document.createElement('button');b.dataset.a=a;if(v!=null)b.dataset.v=v;Object.assign(b.dataset,x);document.body.append(b);b.click();b.remove()}", [a, v, veri]); s.p.wait_for_timeout(60)
    def yaz(s, sel, metin): s.p.locator(sel).first.fill(str(metin))
    def pencereyi_kapat(s):
        if s.p.locator("#sheetHost > *").count(): s.p.keyboard.press("Escape"); s.p.wait_for_function("!document.querySelector('#sheetHost').firstChild")
    def sekmeye(s, v): s.pencereyi_kapat(); s.p.locator(f'#nav [data-v="{v}"]').click(); s.p.wait_for_function("v=>document.querySelector('#nav [data-v=\"'+v+'\"]').matches('[aria-current]')", arg=v)
    def islem(s, tur): s.sekmeye("tx"); s.bas("txmode", tur)
    def okut(s, kod): s.yaz("#dbc", kod); s.p.locator("#dbc").press("Enter"); s.p.wait_for_timeout(120)
    def satir(s, alan, i=0): return s.p.locator(f'[data-l="{i}"][data-k="{alan}"]')
    def metin(s, sel="#main"): return s.p.locator(sel).inner_text()
    def bildirim(s): return s.p.locator("#toast").text_content()
    def hata(s): return " ".join(s.p.evaluate("[...document.querySelectorAll('.err')].filter(e=>!e.hidden&&!e.closest('#sheetGhost')).map(e=>e.textContent)"))
    def indir(s, is_):
        with s.p.expect_download() as d: is_()
        return Path(d.value.path()).read_bytes(), d.value.suggested_filename
    def dosya(s, sel, ad, icerik, tur="application/octet-stream"):
        s.p.set_input_files(sel, {"name": ad, "mimeType": tur, "buffer": icerik if isinstance(icerik, bytes) else json.dumps(icerik).encode()})
    def tasma(s): return s.p.evaluate("document.documentElement.scrollWidth-innerWidth")


def stok(d, sku): return round(sum((-1 if m["ty"] == "out" else 1) * m["q"] for m in d["moves"] if m["sku"] == sku), 6)
def belgeler(d, tur=None): return [x for x in sorted(d["docs"].values(), key=lambda x: (x["ts"], x["no"])) if not tur or x["kind"] == tur]
def bakiye(a, pid): return a.p.evaluate("async p=>{const r=await SSStore.load();return SSCari.balances(r.raw.D||r.raw)[p].bal}", pid)
def esit(gelen, beklenen, ne=""): assert gelen == beklenen, f"{ne}: beklenen {beklenen!r}, gelen {gelen!r}"


def gez(a, d):
    """Bütün sekmeler, raporlar, işlem türleri ve kayıt pencereleri. Üretilen adımlar arasında çağıran denetim yapabilir."""
    for t in ("home", "stock", "cari", "set"): a.dogrudan("tab", t); yield "sekme " + t
    a.dogrudan("tab", "report"); a.p.wait_for_selector('[data-a="rtab"]')
    for r in a.p.evaluate("[...document.querySelectorAll('[data-a=rtab]')].map(b=>b.dataset.v)"): a.dogrudan("rtab", r); yield "rapor " + r
    a.dogrudan("tab", "tx"); a.p.wait_for_selector('[data-a="txmode"]')
    for m in a.p.evaluate("[...document.querySelectorAll('[data-a=txmode]')].map(b=>b.dataset.v)"): a.dogrudan("txmode", m); yield "işlem " + m
    adim = [("bell", None), ("newitem", None), ("qsale", None), ("plannew", None), ("planall", None), ("debtlog", None), ("newparty", "sup"), ("palette", None), ("ai", None), ("bkcode", None), ("srvnew", None), ("scan", None)]
    adim += [(k, s) for s in d["items"] for k in ("open", "edit", "ilan")] + [("doc", k) for k in d["docs"]] + [(k, p) for p in d["parties"] for k in ("cari", "partyedit")] + [("slipview", c["id"]) for c in d["cari"]] + [("mv", m["id"]) for m in d["moves"][-4:]] + [("srvopen", s["id"]) for s in d.get("servis", [])] + [("slip", k) for k in ("tah", "ode", "acl", "bdek", "adek")]
    for k, v in adim: a.dogrudan(k, v); yield f"{k} {v or ''}"; a.dogrudan("close")
