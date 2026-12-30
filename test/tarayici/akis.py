"""Günlük iş akışları: her test boş ya da küçük bir örnek dükkânla başlar, sonucu depodaki kayıttan okur."""
from yardim import *


def ilk_acilis_ve_ilk_urun(a):
    assert "hoş geldiniz" in a.metin(), a.metin()[:200]
    a.bas("newitem"); a.yaz("#f-model", "Deneme Şık Saat"); a.yaz("#f-sku", "DNM1"); a.yaz("#f-buy", "1.250,50"); a.yaz("#f-sell", "2.500,75"); a.yaz("#f-q0", "10"); a.bas("saveitem")
    d = a.bekle(lambda d: "DNM1" in d["items"], "ürün"); esit(d["prices"]["DNM1"], {"buy": 1250.5, "sell": 2500.75, "cur": "TRY"}); esit(stok(d, "DNM1"), 10); esit([x["kind"] for x in belgeler(d)], [])
    a.sekmeye("stock"); assert "Deneme Şık Saat" in a.metin()
    a.bas("newitem"); a.yaz("#f-model", "İkinci"); a.yaz("#f-sku", "dnm1"); a.yaz("#f-buy", "1"); a.yaz("#f-sell", "2"); a.bas("saveitem"); assert "zaten kayıtlı" in a.hata(), a.hata()
    a.yaz("#f-sku", "DNM2"); a.yaz("#f-sell", "abc"); a.bas("saveitem"); assert "Satış fiyatı" in a.hata(), a.hata(); esit(len(a.veri()["items"]), 1)


def kdv_sorusu(a):
    a.bas("skvat", "1"); a.bekle(lambda d: d["cfg"]["vatNew"] is True, "KDV yanıtı"); a.bas("newitem"); assert a.p.locator("#f-vaton").is_checked()
    a.yaz("#f-model", "KDV'li"); a.yaz("#f-sku", "K1"); a.yaz("#f-buy", "10"); a.yaz("#f-sell", "24"); a.bas("saveitem"); esit(a.bekle(lambda d: "K1" in d["items"], "ürün")["items"]["K1"]["vat"], 20)
    a.sekmeye("set"); a.p.locator("#c-vatnew").uncheck(); a.bas("cosave"); a.bekle(lambda d: d["cfg"]["vatNew"] is False, "ayar"); a.sekmeye("stock"); a.bas("newitem"); assert not a.p.locator("#f-vaton").is_checked()


def saglik_bolumu_sonradan_dolar(a):
    a.tohum(); a.sekmeye("set"); assert "Kayıtlar denetleniyor" in a.metin("#sg-data"); a.p.locator("#sg-data").scroll_into_view_if_needed(); a.p.wait_for_function("document.querySelector('#sg-data').innerText.includes('Kayıtlar sağlam')")


def sayi_yazimi(a):
    """Türkçe sayı yazımı ürün formunda da aynı okunur."""
    a.tohum(); a.sekmeye("stock")
    for i, (yazi, deger) in enumerate([("449,90", 449.9), ("12.500", 12500), ("12.500,50", 12500.5), ("1.250.000", 1250000), ("0.5", .5), ("12.5", 12.5), ("1500 TL", 1500), ("₺ 99", 99)]):
        a.bas("newitem"); a.yaz("#f-model", f"S{i}"); a.yaz("#f-sku", f"S{i}"); a.yaz("#f-buy", yazi); a.yaz("#f-sell", yazi); a.bas("saveitem"); esit(a.bekle(lambda d: f"S{i}" in d["items"], yazi)["prices"][f"S{i}"]["buy"], deger, yazi); a.pencereyi_kapat()


def mal_kabul(a):
    a.tohum(); a.islem("rcpt"); a.p.select_option('[data-d="party"]', "T1"); a.okut("4006381333931"); a.satir("q").fill("5"); a.okut("SAAT1"); esit(a.satir("q").input_value(), "6", "elle 5 + bir okutma")
    a.satir("price").fill("1.800"); a.bas("docsave"); d = a.bekle(lambda d: belgeler(d, "rcpt"), "mal kabul"); x = belgeler(d, "rcpt")[0]; esit([x["no"], x["pay"], x["party"], x["lines"][0]["q"], x["lines"][0]["price"]], ["MKB-000001", "acik", "T1", 6, 1800]); esit(stok(d, "SAAT1"), 16)
    esit(bakiye(a, "T1"), -12960, "6×1.800 + %20 KDV borcumuz"); a.pencereyi_kapat(); a.sekmeye("cari"); assert "Marmara Toptan" in a.metin()


def nakit_satis(a):
    a.tohum(); a.islem("sale"); a.okut("SAAT1"); a.okut("SAAT1"); a.okut("012345678905"); esit(a.satir("q", 1).input_value(), "1", "baştaki sıfırı düşen barkod")   # 0012345678905
    a.bas("docsave"); d = a.bekle(lambda d: belgeler(d, "sale"), "satış"); x = belgeler(d, "sale")[0]; esit([(l["sku"], l["q"], l["price"]) for l in x["lines"]], [("SAAT1", 2, 2400), ("SAAT2", 1, 9900)]); esit([x["no"], x["pay"], stok(d, "SAAT1"), stok(d, "SAAT2")], ["SAT-000001", "nakit", 8, 4])
    assert "14.700" in a.metin("#sheetHost") and "2.450" in a.metin("#sheetHost"), "fişte genel toplam ve KDV"
    a.pencereyi_kapat(); a.islem("sale"); a.okut("KORDON"); a.satir("q").fill("3"); a.bas("docsave"); assert "Yetersiz stok" in a.hata(), a.hata(); esit(len(belgeler(a.veri(), "sale")), 1); esit(a.veri()["seq"]["SAT"], 1, "reddedilen fiş numara harcamaz")


def veresiye_tahsilat_iade(a):
    a.tohum(); a.islem("sale"); a.okut("SAAT1"); a.satir("q").fill("2"); a.bas("dpay", "acik"); a.bas("docsave"); assert "adı soyadı ve telefonu gerekli" in a.hata(), a.hata()
    a.yaz('[data-c="cphone"]', "+90 530 111 22 33"); esit(a.p.locator('[data-c="cname"]').first.input_value(), "Ayşe Demir", "telefondan müşteri"); a.bas("docsave"); d = a.bekle(lambda d: belgeler(d, "sale"), "veresiye satış"); esit([belgeler(d)[0]["party"], len(d["parties"]), bakiye(a, "M1")], ["M1", 2, 4800])
    a.sekmeye("cari"); a.bas("cari", "M1"); a.bas("slip", "tah"); a.yaz("#s-amt", "1.500,25"); a.bas("slipsave"); d = a.bekle(lambda d: d["cari"], "tahsilat"); esit([d["cari"][0]["amt"], d["cari"][0]["no"], bakiye(a, "M1")], [1500.25, "THS-000001", 3299.75])
    a.islem("sret"); a.okut("SAAT1"); a.bas("dpay", "acik"); a.yaz('[data-c="cphone"]', "05301112233"); a.bas("docsave"); d = a.bekle(lambda d: belgeler(d, "sret"), "iade"); m = [m for m in d["moves"] if m["ty"] == "ret"]; esit([len(m), m[0]["os"] in [k["id"] for k in d["moves"] if k["ty"] == "out"], stok(d, "SAAT1"), bakiye(a, "M1")], [1, True, 9, 899.75])


def iade_fazlasi_uyarir(a):
    a.tohum(); a.islem("sret"); a.okut("SAAT1"); a.bas("docsave"); assert "kayıtlı satış bulunamadı" in a.hata(), a.hata(); esit(len(belgeler(a.veri())), 0); a.bas("docsave"); a.bekle(lambda d: belgeler(d, "sret"), "ikinci dokunuşta kaydeder")


def taksit(a):
    a.tohum(); a.dogrudan("plannew"); a.p.select_option("#pl-party", "T1"); a.yaz("#pl-amt", "1.000"); a.yaz("#pl-n", "3"); a.bas("plansave"); d = a.bekle(lambda d: len(d["plan"]) == 3, "3 taksit"); esit([x["amt"] for x in d["plan"]], [333.33, 333.33, 333.34])
    ilk = d["plan"][0]["id"]; a.dogrudan("planpay", ilk); a.p.wait_for_function("document.querySelector('#s-plan')"); esit(a.p.locator("#s-amt").input_value(), "333,33"); a.yaz("#s-amt", "100"); a.bas("slipsave")
    d = a.bekle(lambda d: d["cari"], "taksit ödemesi"); odenen = [x["amt"] for x in d["plan"] if x.get("slip")]; kalan = round(sum(x["amt"] for x in d["plan"] if not x.get("slip")), 2); esit([odenen, kalan, len(d["plan"])], [[100], 900, 4], "kısmi ödeme taksidin tamamını kapatmaz")
    a.bas("toastact"); a.bekle(lambda d: d["cari"][0]["status"] == "void", "ödemeyi geri al")


def satis_iptali(a):
    a.tohum(); a.islem("sale"); a.okut("SAAT1"); a.bas("docsave"); no = belgeler(a.bekle(lambda d: belgeler(d, "sale"), "satış"))[0]["id"]; a.pencereyi_kapat(); a.islem("docs"); a.bas("doc", no); a.p.locator("#sheetHost summary", has_text="iptal").click(); a.basili("docvoid", no); assert "nedeni yazın" in a.bildirim(), a.bildirim()
    a.yaz("#voidr", "yanlış ürün"); a.basili("docvoid", no); d = a.bekle(lambda d: d["docs"][no]["status"] == "void", "iptal"); esit([stok(d, "SAAT1"), len(d["moves"]), d["docs"][no]["voidReason"]], [10, 5, "yanlış ürün"])   # 3 açılış + satış + ters kayıt


def sayim(a):
    a.tohum(); a.islem("single"); a.yaz("#bc", "SAAT1"); a.p.locator("#bc").press("Enter"); a.yaz('[data-f="qty"]', "7"); assert "işlem sonrası: 7" in a.metin("#hint"), a.metin("#hint"); a.bas("txsave"); d = a.bekle(lambda d: stok(d, "SAAT1") == 7, "sayım"); esit([d["moves"][-1]["ty"], d["moves"][-1]["q"], d["moves"][-1]["uc"]], ["adj", -3, 1000])


def yeniden_acilis(a):
    a.tohum(gecmis=True); a.islem("sale"); a.okut("SAAT1"); a.bas("docsave"); once = a.bekle(lambda d: belgeler(d, "sale"), "satış"); a.pencereyi_kapat(); a.islem("rcpt"); a.okut("SAAT2"); a.satir("price").fill("7.777"); a.p.wait_for_function("(localStorage.getItem('hmstock-taslak')||'').includes('SAAT2')")
    a.yenile(); d = a.veri(); esit([d["docs"], d["moves"], d["prices"]], [once["docs"], once["moves"], once["prices"]], "yeniden yüklemede veri değişti"); a.sekmeye("tx"); esit(a.satir("price").input_value(), "7.777", "yarım fiş geri gelir")


def iki_sekme_birbirini_ezmez(a):
    a.tohum(); ilk = a.p; ikinci = a.sekme(); a.p = ilk; a.islem("sale"); a.okut("SAAT1"); a.bas("docsave"); a.bekle(lambda d: len(belgeler(d, "sale")) == 1, "ilk sekme")
    a.p = ikinci; ikinci.wait_for_timeout(600); a.islem("sale"); a.okut("SAAT2"); a.bas("docsave"); d = a.bekle(lambda d: len(belgeler(d, "sale")) == 2, "ikinci sekme"); esit(sorted(x["no"] for x in belgeler(d)), ["SAT-000001", "SAT-000002"])


def servis_parasi_kasada_bir_kez(a):
    a.tohum(ek="const r=SSServis.create(D,C.buildIndex(D),{party:'M1',brand:'Seiko',model:'5',complaint:'Durdu',est:900,now}).rec;const k=SSKasa.makeOpen(D,{now:now-36e5,amt:1000}).rec;k.no=SSKasa.takeNo(D,'KSA');D.kasa.push(k)")
    a.islem("servis"); a.bas("srvopen", a.veri()["servis"][0]["id"]); a.p.locator('#sheetHost [data-a^="srv"]', has_text="Teslim").first.click(); a.p.wait_for_selector("#srv-lab"); a.yaz("#srv-lab", "900"); a.p.locator('#sheetHost [data-a="srvpm"][data-v="nakit"]').first.click(); a.yaz("#srv-amt", "900")
    a.p.locator("#sheetHost .btn.primary").last.click(); a.bekle(lambda d: d["servis"][0]["st"] == "teslim", "teslim"); esit(bakiye(a, "M1"), 0); a.pencereyi_kapat(); a.islem("kasa"); assert "1.900" in a.metin() and "2.800" not in a.metin(), a.metin()[:400]


def okunamayan_depo_bos_sayilmaz(a):
    """Depo okunamazsa uygulama boş açılıp gerçek verinin üstüne yazmamalı."""
    a.tohum(); a.p.close(); p = a.ctx.new_page()
    p.add_init_script("if(name!=='x'){const o=IDBFactory.prototype.open;window.__ac=o;IDBFactory.prototype.open=function(){const r={};setTimeout(()=>r.onerror&&r.onerror({}),5);return r}}"); p.goto(SAYFA, wait_until="commit")
    p.wait_for_function("/okunamadı/.test(document.querySelector('#main').innerText)", timeout=20000); assert "hoş geldiniz" not in p.inner_text("#main"); p.close(); a.sekme(); esit(len(a.veri()["items"]), 3)


def bakiye_listesi_ve_fis_pdf(a):
    a.tohum(ek="D.cari.push({id:'c',no:'ACL-1',kind:'acl',side:'B',ts:now-864e5,party:'M1',amt:500,cur:'TRY',status:'posted'})"); a.sekmeye("cari"); veri, ad = a.indir(lambda: a.dogrudan("cbalp")); assert veri.startswith(b"%PDF") and ad.endswith(".pdf")
    a.islem("sale"); a.okut("SAAT1"); a.bas("docsave"); a.bekle(lambda d: belgeler(d, "sale")); veri, ad = a.indir(lambda: a.bas("docpdf")); assert veri.startswith(b"%PDF"); esit(ad, "SAT-000001.pdf")
