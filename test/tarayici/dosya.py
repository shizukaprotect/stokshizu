"""Dosya yolları: yedek ve geri yükleme, içe aktarma, yedekten gelen zararlı metin."""
import copy, csv, io
from yardim import *

EK = """D.docs.d1={id:'d1',kind:'sale',no:'SAT-000001',ts:now-864e5,party:'M1',wh:'MRK',cur:'TRY',fx:1,note:'not',ext:'',pay:'acik',status:'posted',lines:[{sku:'SAAT1',q:1,price:2400,vat:20}]};D.seq.SAT=1;
D.moves.push({id:'x1',ts:now-864e5,ty:'out',sku:'SAAT1',wh:'MRK',q:1,rs:'Satış',up:2400,uc:1000,vat:20,doc:'d1',rf:'SAT-000001',pt:'M1'});D.cari.push({id:'c1',no:'THS-000001',kind:'tah',ts:now-36e5,party:'M1',amt:400,cur:'TRY',method:'nakit',status:'posted'});D.plan.push({id:'p1',party:'T1',due:now+5*864e5,amt:750,note:'1/1'});
const k=SSKasa.makeOpen(D,{now:now-72e5,amt:1000}).rec;k.no=SSKasa.takeNo(D,'KSA');D.kasa.push(k);const g=SSKasa.makeGider(D,{now:now-36e5,cat:'kira',pay:'nakit',amt:250}).rec;g.no=SSKasa.takeNo(D,'GDR');D.gider.push(g);
const r=SSServis.create(D,C.buildIndex(D),{party:'M1',brand:'Seiko',model:'5',complaint:'Durdu',est:900,now:now-36e5}).rec;SSServis.pay(D,C.buildIndex(D),r,{amt:300,method:'nakit',now:now-18e5});"""
ALAN = ["items", "prices", "parties", "docs", "cari", "plan", "servis", "gider", "kasa", "moves", "seq", "periods"]
PNG = "()=>new Promise(r=>{const c=document.createElement('canvas');c.width=c.height=60;const g=c.getContext('2d');g.fillStyle='#8F82FF';g.fillRect(0,0,60,60);g.fillStyle='#fff';g.fillRect(9,9,20,20);c.toBlob(async b=>r([...new Uint8Array(await b.arrayBuffer())]))})"
def _ozet(d): return {k: d.get(k) for k in ALAN}
def _foto(a, i): return a.p.evaluate("async i=>{const b=await SSPhoto.blob(i);return b?b.size:0}", i)


def _geri_yukle(a, ad, icerik):
    a.sekmeye("set"); a.p.wait_for_selector("#frestore", state="attached"); a.dosya("#frestore", ad, icerik, "application/json"); a.p.wait_for_timeout(300)
def _onayla(a):
    for _ in range(2):
        if a.p.locator('#sheetHost [data-a="rsgo"]').count(): a.basili("rsgo")


def yedek_ve_geri_yukleme_fotografli(a):
    a.tohum(ek=EK); a.sekmeye("stock"); a.dogrudan("edit", "SAAT1"); a.dosya("#f-phgal", "saat.png", bytes(a.p.evaluate(PNG)), "image/png"); a.p.wait_for_selector("#fphs img"); a.bas("saveitem")
    foto = a.bekle(lambda d: d["items"]["SAAT1"].get("photos"), "fotoğraf")["items"]["SAAT1"]["photos"][0]; boy = _foto(a, foto); assert boy > 100
    once = a.veri(); esit([len(once[k]) for k in ("servis", "gider", "kasa", "plan", "cari")], [1, 1, 1, 1, 2]); a.sekmeye("set"); metin, ad = a.indir(lambda: a.dogrudan("backupph")); assert "fotografli" in ad, ad
    b = Uygulama(a.ctx.browser)   # boş, başka bir telefon
    try:
        _geri_yukle(b, ad, metin); assert "Fotoğraf" in b.metin("#sheetHost") and "1 / 1" in b.metin("#sheetHost"), b.metin("#sheetHost"); _onayla(b); d = b.bekle(lambda d: d["docs"].get("d1"), "geri yükleme")
        esit(_ozet(d), _ozet(once), "geri yüklenen veri"); esit(_foto(b, foto), boy, "fotoğraf"); b.yenile(); esit(_ozet(b.veri()), _ozet(once), "yeniden açılınca"); esit(_foto(b, foto), boy)
        esit(bakiye(b, "M1"), 1700); b.islem("kasa"); assert "1.450" in b.metin(), "kasa 1000+400−250+300"; assert not b.hatalar, b.hatalar
    finally: b.kapat()


def parolali_yedek(a):
    a.tohum(ek=EK); a.sekmeye("set"); a.dogrudan("bkpass"); a.yaz("#bkp-1", "gizli-parola-1"); a.yaz("#bkp-2", "baska"); a.bas("bkpsave"); assert "aynı değil" in a.hata(), a.hata()
    a.yaz("#bkp-2", "gizli-parola-1"); a.bas("bkpsave"); a.p.wait_for_function("document.querySelector('#main').innerText.includes('Yedek parolası açık')", timeout=30000)
    y, ad = a.indir(lambda: a.dogrudan("backup")); assert ad.endswith(".shizu"), ad; ham = y if isinstance(y, bytes) else str(y).encode(); assert ham.startswith(b"SHZSIFRE1") and "Ayşe".encode() not in ham
    a.dogrudan("bkcode"); a.p.wait_for_selector('#sheetHost [data-a="bkcopy"]'); kod = a.p.evaluate("document.querySelector('#bktext').value"); assert kod.startswith("SSTOK.2."), kod[:12]
    a.pencereyi_kapat(); a.yenile(); _geri_yukle(a, ad, ham); a.p.wait_for_selector('#sheetHost [data-a="rsgo"]'); a.pencereyi_kapat()   # aynı cihaz: parola sorulmaz
    for yol in ("dosya", "kod"):
        b = Uygulama(a.ctx.browser)
        try:
            if yol == "dosya": _geri_yukle(b, ad, ham)
            else: b.sekmeye("set"); b.dogrudan("rscode"); b.yaz("#rstext", kod); b.bas("rscheck")
            b.p.wait_for_selector("#bkp-open"); b.yaz("#bkp-open", "yanlis"); b.bas("bkpopen"); b.p.wait_for_selector("#bkp-err:not([hidden])"); assert "Parola yanlış" in b.hata(), b.hata()
            b.yaz("#bkp-open", "gizli-parola-1"); b.bas("bkpopen"); b.p.wait_for_selector('#sheetHost [data-a="rsgo"]'); _onayla(b); d = b.bekle(lambda d: d["docs"].get("d1"), yol); esit(_ozet(d), _ozet(a.veri()), yol); assert not b.hatalar, b.hatalar
        finally: b.kapat()


def geri_yukleme_oncesi_veri_saklanir(a):
    a.tohum(); y = a.p.evaluate("async()=>SSStore.pack((await SSStore.load()).raw.D||(await SSStore.load()).raw)"); yeni = json.loads(y); yeni["D"]["cfg"]["company"] = "BAŞKA"; del yeni["D"]["items"]["KORDON"]; yeni["D"]["moves"] = [m for m in yeni["D"]["moves"] if m["sku"] != "KORDON"]
    _geri_yukle(a, "y.json", yeni); _onayla(a); a.bekle(lambda d: d["cfg"]["company"] == "BAŞKA", "geri yükleme")
    kopya = a.p.evaluate("async()=>{const l=(await SSStore.listBackups()).filter(x=>x.startsWith('geri-'));const r=await SSStore.readBackup(l[0]);return [l.length,r.D.cfg.company,Object.keys(r.D.items).length]}"); esit(kopya, [1, "Deneme Saat", 3])


def yabanci_dosya_veriyi_bozmaz(a):
    a.tohum(); once = a.veri()
    for icerik in ({"items": [{"id": 1}], "order": 5}, {"items": {"a": {"x": 1}}}, {"app": "hmstock", "ver": 99, "D": {"ver": 99, "items": {}, "moves": []}}, b"{bozuk", b""):
        _geri_yukle(a, "x.json", icerik); esit(a.p.locator('#sheetHost [data-a="rsgo"]').count(), 0, str(icerik)[:40]); a.pencereyi_kapat()
    a.yenile(); esit(_ozet(a.veri()), _ozet(once))


def _ice_aktar(a, ad, icerik):
    a.sekmeye("set"); a.p.wait_for_selector("#fx", state="attached"); a.dosya("#fx", ad, icerik); a.p.wait_for_selector('#sheetHost [data-a="importgo"]'); m = a.metin("#sheetHost")
    if a.p.locator('#sheetHost [data-a="importgo"]').is_enabled(): a.bas("importgo")
    else: a.pencereyi_kapat()
    return m


def csv_turkce_sayilar(a):
    """Ondalık virgül, binlik nokta, baştaki sıfır ve üç karakter kodlaması."""
    a.tohum(); s = "SKU;Barkod;Ürün;Marka;Alış;Satış;KDV;Stok\n{0}1;00{1}5678912;Şık Saat;Ada;449,90;1.250,50;20;3\n{0}2;;Düz;Ada;12.500;15.750;%10;1,5\n"
    for i, (on, kod) in enumerate([("U", "utf-8"), ("B", "utf-8-sig"), ("W", "cp1254")]):
        _ice_aktar(a, "l.csv", s.format(on, i).encode(kod)); d = a.bekle(lambda d: on + "2" in d["items"], kod); x = d["items"][on + "1"]
        esit([x["model"], x["barcode"], x["vat"], d["prices"][on + "1"], stok(d, on + "1")], ["Şık Saat", f"00{i}5678912", 20, {"buy": 449.9, "sell": 1250.5, "cur": "TRY"}, 3], kod); esit([d["items"][on + "2"]["vat"], d["prices"][on + "2"], stok(d, on + "2")], [10, {"buy": 12500, "sell": 15750, "cur": "TRY"}, 1.5], kod)


def csv_mevcut_urun_ve_hatali_satirlar(a):
    a.tohum(); m = _ice_aktar(a, "l.csv", 'SKU,Ürün,Alış,Satış,KDV,Stok,Raf\nSAAT1,Presage,"1.100,00","2.500,00",20,7,A\nBOZUK,Kötü KDV,1,2,250,1,A\nEKSI,Eksi fiyat,-5,2,20,1,A\nBOZ UK,Boşluklu,1,2,20,1,A\nSAAT1,Tekrar,1,2,20,1,A\n,Kodsuz,1,2,20,1,A\n'.encode())
    d = a.bekle(lambda d: d["prices"]["SAAT1"]["buy"] == 1100, "güncelleme"); esit([len(d["items"]), stok(d, "SAAT1"), d["moves"][-1]["ty"], d["moves"][-1]["q"], d["items"]["SAAT1"]["barcode"]], [3, 7, "adj", -3, "4006381333931"]); assert "5" in m and "Kullanılmayan sütunlar: Raf" in m, m
    for k in ("KDV geçersiz", "Alış fiyatı geçersiz", "geçersiz karakter", "tekrar ediyor", "SKU boş"): assert k in m, k


def excel_dosyasi(a):
    a.tohum(); x = a.p.evaluate("()=>Array.from(SSExcel.write([['SKU','Ürün','Alış','Satış','KDV','Stok'],['X1','Üçgen',18.375,40.625,0.2,2]],'S'))")
    _ice_aktar(a, "l.xlsx", bytes(x)); d = a.bekle(lambda d: "X1" in d["items"], "xlsx"); esit([d["prices"]["X1"]["buy"], d["prices"]["X1"]["sell"], d["items"]["X1"]["vat"], stok(d, "X1")], [18.375, 40.625, 20, 2])


# ---- zararlı metin: her metin alanına çalışınca iz bırakan bir etiket konur, bütün ekranlar gezilir
def _isaret(yol): return "\"'><img src=x data-iz=\"" + yol.replace('"', "") + "\" onerror=\"(window.__iz=window.__iz||{})[this.dataset.iz]=1\">"
ATLA = {"id", "ty", "sku", "kind", "status", "rs", "party", "wh", "doc", "pt", "rev", "os", "st", "ym", "app", "mv", "photos", "src", "tpl", "tym", "cat_id"}
def _isaretle(o, yol, hepsi):
    for k in list(o.keys() if isinstance(o, dict) else range(len(o))):
        v, y = o[k], f"{yol}.{k}"
        if isinstance(v, (dict, list)): _isaretle(v, y, hepsi)
        elif k in ATLA or k in ("ts", "savedAt", "ver", "closedAt", "due", "amt", "q", "lockTs") or isinstance(v, bool): continue
        elif isinstance(v, str) or hepsi: o[k] = _isaret(y)
def _izler(a): return a.p.evaluate("()=>[...new Set([...Object.keys(window.__iz||{}),...[...document.querySelectorAll('img[data-iz]')].map(i=>i.dataset.iz)])]")


def yedekten_gelen_zararli_metin(a):
    a.tohum(gecmis=True, ek=EK); temiz = json.loads(a.p.evaluate("async()=>SSStore.pack((await SSStore.load()).raw.D||(await SSStore.load()).raw)"))
    for hepsi in (False, True):   # önce yalnız metin alanları, sonra sayı beklenen alanlar da
        y = copy.deepcopy(temiz); _isaretle(y["D"], "D", hepsi)
        if hepsi:   # kimlikler de dışarıdan gelir: liste kayıtlarının, bir carinin, bir belgenin ve bir ürünün anahtarı
            for liste in ("moves", "cari", "plan", "gider", "kasa", "servis"):
                for i, x in enumerate(y["D"][liste]): x["id"] = _isaret(f"{liste}.{i}.id")
            for eski in ("M1", "d1", "KORDON"): y = json.loads(json.dumps(y).replace(json.dumps(eski), json.dumps(_isaret("anahtar." + eski))))
        y["D"]["cfg"]["autoRates"] = False; y["D"]["cfg"]["warehouses"] = temiz["D"]["cfg"]["warehouses"]
        _geri_yukle(a, "kotu.json", y); _onayla(a); a.bekle(lambda d: "onerror" in str(d["cfg"]["company"]), "zararlı yedek yüklenmedi"); a.pencereyi_kapat(); d = a.veri(); bulunan = {}
        for adim in gez(a, d):
            for iz in _izler(a): bulunan.setdefault(iz, adim)
        a.yenile(); a.p.wait_for_timeout(500); [bulunan.setdefault(iz, "açılış") for iz in _izler(a)]; esit(bulunan, {}, "kaçışsız yazılan alanlar")


def csv_ile_gelen_zararli_metin(a):
    a.tohum(); f = io.StringIO(); w = csv.writer(f); w.writerow(["SKU", "Barkod", "Ürün", "Marka", "Kategori", "Beden", "Renk", "Birim", "Alış", "Satış", "Stok"]); w.writerow(["Z1"] + [_isaret(k) for k in ("barkod", "urun", "marka", "kategori", "beden", "renk", "birim")] + ["1", "2", "5"]); w.writerow(["<img/src=x/data-iz=sku/onerror=__iz=1>", "", "Kod", "", "", "", "", "", "1", "2", "1"])
    _ice_aktar(a, "k.csv", f.getvalue().encode("utf-8-sig")); d = a.bekle(lambda d: "Z1" in d["items"], "csv"); bulunan = {}
    for adim in gez(a, d):
        for iz in _izler(a): bulunan.setdefault(iz, adim)
    esit(bulunan, {}, "kaçışsız yazılan alanlar")
