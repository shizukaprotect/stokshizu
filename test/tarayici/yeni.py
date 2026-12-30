"""1.1 özellikleri: çek ve senet, beden/renk çeşitleri, son kullanma tarihi."""
from yardim import *
import datetime
def _gun(n): return (datetime.date.today() + datetime.timedelta(days=n)).isoformat()


def _tut(a, k):
    l = a.p.locator(f'#sheetHost [data-k="{k}"]'); l.scroll_into_view_if_needed(); a.p.wait_for_timeout(300); b = l.bounding_box(); a.p.mouse.move(b["x"] + 20, b["y"] + 20); a.p.mouse.down(); a.p.wait_for_timeout(1200); a.p.mouse.up(); a.p.wait_for_timeout(200)


def cek_akisi(a):
    a.tohum(ek="D.cari.push({id:'k1',no:'THS-000001',kind:'tah',ts:now-36e5,party:'M1',amt:5000,cur:'TRY',method:'cek',due:now+864e5,docNo:'CEK77',status:'posted'});D.seq.THS=1;")
    assert "vadesine 1 gün" in a.metin("#hatList"), a.metin("#hatList"); a.sekmeye("cari"); assert "Çek ve senet" in a.metin() and "5.000" in a.metin(); a.dogrudan("cekler"); assert "CEK77" in a.metin("#sheetHost"); a.bas("cekac", "k1")
    a.p.locator("#sheetHost summary", has_text="Karşılıksız").click(); a.p.locator('#sheetHost [data-k="donuk"]').click(); esit(bakiye(a, "M1"), -5000, "kısa dokunuş yetmez, basılı tutulur"); _tut(a, "donuk"); a.bekle(lambda d: d["cek"].get("k1", {}).get("st") == "donuk", "karşılıksız"); esit(bakiye(a, "M1"), 0)
    _tut(a, "geri"); a.bekle(lambda d: not d["cek"], "geri al"); esit(bakiye(a, "M1"), -5000)
    a.p.locator("#sheetHost summary", has_text="Başkasına").click(); a.p.select_option("#ck-pid", "T1"); a.p.locator('#sheetHost [data-k="ciro"]').click(); a.bekle(lambda d: d["cek"].get("k1", {}).get("st") == "ciro", "ciro"); esit(bakiye(a, "T1"), 5000); a.pencereyi_kapat(); a.sekmeye("home"); assert "THS-000001" not in a.metin("#hatList") and "çek ·" not in a.metin("#hatList")


def beden_renk_cesitleri(a):
    a.tohum(); a.sekmeye("stock"); a.dogrudan("cesitekle", "KORDON"); a.yaz("#cs-b", "18-20"); a.yaz("#cs-r", "Siyah, Taba"); a.bas("cesitliste"); esit(a.p.locator("[data-cs]").count(), 6); a.p.locator("[data-cs]").nth(0).fill("3"); a.p.locator("[data-cs]").nth(5).fill("2,5"); a.bas("cesitkaydet")
    d = a.bekle(lambda d: len(d["items"]) == 9, "çeşitler"); esit([stok(d, "KORDON-SIYAH-18"), stok(d, "KORDON-TABA-20"), stok(d, "KORDON-TABA-18")], [3, 2.5, 0]); esit(d["prices"]["KORDON-TABA-20"]["sell"], 400); a.pencereyi_kapat()
    m = a.metin(); assert "7 çeşit" in m and "KORDON-TABA-20" not in m, "listede tek satır"; a.yaz("#q", "taba"); a.p.wait_for_timeout(400); assert "KORDON-TABA-20" in a.metin(), "aramada ayrı ayrı"
    a.dogrudan("open", "KORDON"); b = a.p.locator('#sheetHost [data-a="cesitfiyat"]'); b.click(); b.click(); a.p.wait_for_timeout(200); assert "eşitlendi" in a.bildirim()


def son_kullanma(a):
    a.tohum(); a.sekmeye("stock"); a.dogrudan("edit", "KORDON"); a.p.locator("#f-skt").check(); a.bas("saveitem"); a.bekle(lambda d: d["items"]["KORDON"].get("skt"), "takip")
    a.islem("rcpt"); a.okut("KORDON"); a.satir("q").fill("4"); a.satir("skt").fill(_gun(10)); a.p.locator('[data-c="cname"], [data-d="party"]').first.count(); a.bas("docsave"); d = a.bekle(lambda d: d["skt"], "parti"); esit([d["skt"][0]["q"], d["skt"][0]["day"]], [4, _gun(10)])
    a.pencereyi_kapat(); a.sekmeye("home"); assert "partinin tarihi yaklaşıyor" in a.metin("#hatList"), a.metin("#hatList"); a.sekmeye("stock"); assert "Son kullanma (1)" in a.metin(); a.dogrudan("open", "KORDON"); m = a.metin("#sheetHost"); assert "10 gün" in m and "tarihi yazılmamış" in m, m
    a.yaz("#skt-day", _gun(200)); a.bas("sktadd", "KORDON"); a.bekle(lambda d: len(d["skt"]) == 2, "elle"); a.bas("sktoff", d["skt"][0]["id"]); a.bekle(lambda d: d["skt"][0].get("off"), "kapat"); a.pencereyi_kapat(); a.sekmeye("home"); assert "tarihi yaklaşıyor" not in a.metin("#hatList")


def ikinci_sube(a):
    a.tohum(); a.sekmeye("set"); a.yaz("#sb-ad", "Çarşı"); a.dogrudan("sbekle"); a.bekle(lambda d: len(d["cfg"]["warehouses"]) == 2, "şube"); a.sekmeye("stock"); a.dogrudan("sbaktar", "SAAT1"); a.yaz("#sb-q", "99"); a.bas("sbaktargo"); assert "bu kadar yok" in a.hata(), a.hata()
    a.yaz("#sb-q", "3"); a.bas("sbaktargo"); d = a.bekle(lambda d: d["moves"][-1]["ty"] == "xfer", "aktarma"); esit([d["moves"][-1]["wh"], d["moves"][-1]["to"], d["moves"][-1]["q"], d["ver"] > 4], ["MRK", "S2", 3, True]); a.pencereyi_kapat()
    a.sekmeye("set"); a.p.select_option("#sb-cur", "S2"); a.yenile(); esit(len(a.veri()["cfg"]["warehouses"]), 2, "yeniden açılınca durur"); a.islem("sale"); assert "Şube: Çarşı" in a.metin(); a.okut("4006381333931"); assert "stok 3" in a.metin(); a.satir("q").fill("4"); a.bas("docsave"); assert a.hata(), "şubede 3 adet var"
    a.satir("q").fill("2"); a.bas("docsave"); d = a.bekle(lambda d: d["docs"], "satış"); esit(list(d["docs"].values())[0]["wh"], "S2"); esit(d["moves"][-1]["wh"], "S2"); a.pencereyi_kapat(); a.islem("single"); a.dogrudan("txpick", "SAAT1"); assert "Şu an stokta: 1" in a.metin(), a.metin()


def ozel_fiyat_ve_kampanya(a):
    a.tohum(); a.sekmeye("stock"); a.dogrudan("fyyeni"); a.yaz("#fy-ad", "Yılbaşı"); a.yaz("#fy-pct", "10"); a.p.select_option("#fy-tur", "brand"); a.yaz("#fy-v", "Yok Marka"); a.bas("fykaydet"); assert "ürün yok" in a.hata(), a.hata(); a.yaz("#fy-v", "Seiko"); a.bas("fykaydet"); a.bekle(lambda d: d["kampanya"], "kampanya"); a.pencereyi_kapat()
    a.sekmeye("cari"); a.dogrudan("cari", "M1"); a.p.evaluate("document.querySelector('#fy-sku').closest('details').open=true"); a.yaz("#fy-sku", "SAAT2"); a.yaz("#fy-fiyat", "9.000"); a.bas("fyekle", "M1"); a.bekle(lambda d: d["parties"]["M1"].get("ozel"), "özel fiyat"); a.pencereyi_kapat()
    a.islem("sale"); a.okut("4006381333931"); a.okut("0012345678905"); esit([a.satir("price", 0).input_value(), a.satir("price", 1).input_value()], ["2160", "9900"]); assert "Yılbaşı" in a.metin("#fh-0")
    a.p.evaluate("document.querySelector('[data-c=cphone]').closest('details').open=true"); a.yaz('[data-c="cphone"]', "0530 111 22 33"); a.p.wait_for_timeout(200); esit(a.satir("price", 1).input_value(), "9000", "müşteri seçilince"); assert "özel fiyat" in a.metin("#fh-1"); a.satir("price", 0).fill("2000"); a.yaz('[data-c="cphone"]', "0530 111 22 3"); a.p.wait_for_timeout(200); esit([a.satir("price", 0).input_value(), a.satir("price", 1).input_value()], ["2000", "9900"], "elle yazılan değişmez")


def terazi_etiketi(a):
    a.tohum(); a.sekmeye("set"); a.p.locator("#tz-on").check(); a.p.wait_for_selector("#tz-d"); a.sekmeye("stock"); a.dogrudan("edit", "KORDON"); a.yaz("#f-plu", "42"); a.bas("saveitem"); a.bekle(lambda d: d["items"]["KORDON"].get("plu") == "00042", "PLU")
    kod = a.p.evaluate("'270004200350'+SSBarcode.checkDigit('270004200350')"); a.islem("sale"); a.okut(kod); esit(a.satir("q").input_value(), "0,35"); a.okut(kod); esit(a.satir("q").input_value(), "0,7")


def ingilizce_arayuz(a):
    a.dogrudan("dilen"); a.p.wait_for_load_state(); a.hazir(); assert "Welcome to StokShizu" in a.metin(), a.metin()[:200]; a.tohum(gecmis=True); assert a.p.locator("#nav").inner_text().split() == ["Home", "Products", "Actions", "Accounts", "Reports", "Settings"], a.p.locator("#nav").inner_text()
    a.islem("single"); a.dogrudan("txpick", "SAAT1"); s = a.p.locator('select[data-f="reason"]'); assert "Regular count" in s.inner_text(); s.select_option(label="Missing in count"); a.p.locator('[data-f="qty"]').fill("7"); a.bas("txsave"); d = a.bekle(lambda d: d["moves"][-1]["ty"] == "adj", "sayım"); esit(d["moves"][-1]["rs"], "Sayımda eksik çıktı", "kayda Türkçe hâli gider")
    a.islem("sale"); a.okut("4006381333931"); a.bas("docsave"); a.p.wait_for_function("document.querySelector('#toast').textContent.includes('saved')"); a.pencereyi_kapat(); a.sekmeye("stock"); assert "Presage" in a.metin() and "Enough" in a.metin()
    a.sekmeye("set"); a.p.select_option("#dil-sec", "tr"); a.p.wait_for_function("document.querySelector('#nav')&&document.querySelector('#nav').innerText.includes('Ayarlar')")
