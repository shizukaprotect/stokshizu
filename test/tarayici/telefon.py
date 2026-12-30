"""Telefon köprüsüne bağlı özellikler sahte bir ShizuNative ile sınanır: kilit, otomatik yedek, fiş yazıcısı."""
from yardim import *

KOPRU = """window.__n={dosya:{},auto:[],fis:[],yer:null,guvenli:null,izin:false};window.ShizuNative=(()=>{let k=0;const n=window.__n,J=JSON.stringify;return{
version:()=>'9.9',hub:()=>'',setHub(){},setBars(){},setReminders(){},notifyState:()=>'denied',askNotify(){},startVoice(){},
beginFile(ad){const i='d'+(++k);n.dosya[i]={ad,v:''};return i},appendFile(i,b){n.dosya[i].v+=atob(b);return true},
endFile(i,kip){const d=n.dosya[i];if(kip==='auto'){setTimeout(()=>{if(n.bozuk)return ShizuFile(i,J({ok:false,error:'klasörün izni kalkmış'}));n.auto.push(d);ShizuFile(i,J({ok:true,path:'Yedekler/'+d.ad}))},5);return J({ok:false,wait:true})}return J({ok:true,path:d.ad})},
folder:()=>J(n.yer||{ok:false}),pickFolder(t){n.yer={ok:true,kind:t,name:'Yedekler'};setTimeout(()=>ShizuFolder(J(n.yer)),5)},dropFolder(){n.yer=null},
authState:()=>'bio',askAuth(){setTimeout(()=>ShizuAuth(n.izin),5)},setSecure(b){n.guvenli=b},
askPrinters(){setTimeout(()=>ShizuPrinters(J({ok:true,list:[{name:'Kulaklık',id:'00:00:00:00:00:01',printer:false},{name:'MPT-II',id:'00:00:00:00:00:02',printer:true}]})),5)},
print(id,b){n.fis.push([id,atob(b)]);setTimeout(()=>ShizuPrint(J({ok:true})),5)}}})()"""
def _pin(a, p):
    for r in p: a.p.click(f'#kilit [data-kl="{r}"]')
    a.p.click('#kilit [data-kl="ac"]')
def _kur(a, p="4826"):
    a.sekmeye("set"); a.dogrudan("klset"); a.yaz("#kl-1", p); a.yaz("#kl-2", p); a.bas("klsave"); a.p.wait_for_selector(".kl-kod"); k = a.metin(".kl-kod").replace(" ", ""); a.pencereyi_kapat(); return k


def kilit_pin_ve_kurtarma(a):
    a.tohum(); a.sekmeye("set"); a.dogrudan("klset"); a.yaz("#kl-1", "1234"); a.yaz("#kl-2", "1234"); a.bas("klsave"); assert "çok kolay" in a.hata(), a.hata(); a.pencereyi_kapat()
    kod = _kur(a); assert "4826" not in a.p.evaluate("localStorage.getItem('stokshizu-kilit')"); a.p.reload(); a.p.wait_for_selector("#kilit")
    assert a.p.evaluate("getComputedStyle(document.querySelector('#main')).visibility") == "hidden", "kilit açılmadan içerik görünmez"
    esit(a.p.evaluate("ShizuBack()"), False); _pin(a, "1111"); a.p.wait_for_function("document.querySelector('#kl-m').textContent.includes('yanlış')")
    a.p.keyboard.type("4826"); a.p.keyboard.press("Enter"); a.p.wait_for_selector("#kilit", state="detached"); a.hazir(); assert "Presage" in (a.sekmeye("stock"), a.metin())[1]
    a.p.reload(); a.p.wait_for_selector("#kilit")
    for _ in range(5): _pin(a, "9753"); a.p.wait_for_function("document.querySelectorAll('#kl-n .on').length===0&&document.querySelector('#kl-m').textContent.includes('yanlış')"); a.p.wait_for_timeout(250)
    _pin(a, "4826"); a.p.wait_for_timeout(300); assert "bekleyin" in a.metin("#kl-m"), "beşinci yanlıştan sonra doğru PIN de bekler"
    a.p.evaluate("localStorage.removeItem('stokshizu-kilit-deneme')"); _pin(a, kod); a.p.wait_for_selector("#kilit", state="detached")
def kilit_parmak_izi(a):
    a.tohum(); _kur(a); assert a.p.evaluate("__n.guvenli") is True; a.dogrudan("kllock"); a.p.wait_for_selector("#kilit"); a.p.wait_for_timeout(200); assert a.p.locator("#kilit").count(), "onaysız açılmaz"
    a.p.evaluate("__n.izin=true"); a.p.click('#kilit [data-kl="bio"]'); a.p.wait_for_selector("#kilit", state="detached")
kilit_parmak_izi.ayar = {"baslangic": KOPRU}


def otomatik_yedek(a):
    a.tohum(); a.sekmeye("set"); a.dogrudan("oysec", "klasor"); a.p.wait_for_function("__n.auto.length===1"); ad, v = a.p.evaluate("[__n.auto[0].ad,__n.auto[0].v]"); assert ad.startswith("stokshizu-otomatik-") and ad.endswith(".json") and json.loads(v.encode("latin1"))["D"]["items"]["SAAT1"], ad
    a.p.wait_for_function("document.querySelector('#main').innerText.includes('Otomatik yedek açık')"); a.bekle(lambda d: d["cfg"].get("lastBackupHow") == "Otomatik yedek", "yedek işareti")
    esit(a.p.evaluate("SSOtoYedek.calis()"), None, "aynı gün ikinci kez alınmaz"); a.p.evaluate("SSSifre.koy('gizli-parola-1')"); a.dogrudan("oysimdi"); a.p.wait_for_function("__n.auto.length===2"); assert a.p.evaluate("__n.auto[1].v").startswith("SHZSIFRE1")
    a.p.evaluate("__n.bozuk=1"); a.dogrudan("oysimdi"); a.p.wait_for_function("document.querySelector('#main').innerText.includes('Son deneme olmadı')")
otomatik_yedek.ayar = {"baslangic": KOPRU}


def fis_yazicisi(a):
    a.tohum(ek="D.cfg.belgeAdres='Çarşı içi No 5';"); a.sekmeye("set"); a.dogrudan("yzliste"); a.p.wait_for_selector('[data-a="yzsec"]'); assert "MPT-II" in a.p.locator('[data-a="yzsec"]').first.inner_text(), "yazıcı en üstte"; a.p.locator('[data-a="yzsec"]').first.click()
    a.p.wait_for_selector("#yz-oto", state="attached"); a.p.evaluate("(e=>{e.checked=true;e.dispatchEvent(new Event('change',{bubbles:true}))})(document.querySelector('#yz-oto'))"); a.islem("sale"); a.okut("4006381333931"); a.bas("docsave"); a.p.wait_for_function("__n.fis.length===1")
    v = a.p.evaluate("[__n.fis[0][0],[...__n.fis[0][1]].map(c=>c.charCodeAt(0))]"); esit(v[0], "00:00:00:00:00:02"); b = v[1]; esit(b[:6], [27, 64, 29, 118, 48, 0]); assert sum(bin(x).count("1") for x in b) > 3000, "fiş boş basılmamalı"
    a.p.wait_for_selector('#sheetHost [data-a="yzfis"]'); a.dogrudan("yzfis", a.p.locator('#sheetHost [data-a="yzfis"]').get_attribute("data-v")); a.p.wait_for_function("__n.fis.length===2")
fis_yazicisi.ayar = {"baslangic": KOPRU}
