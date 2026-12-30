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
