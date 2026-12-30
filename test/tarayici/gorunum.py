"""Görünüm: 360 px telefonda yatay taşma ve sayfa hatası olmamalı; iki temada bütün ekranlar gezilir."""
from yardim import *
from dosya import EK

UZUN = """D.items.SAAT1.model='Kronograf Çelik Kasa Otomatik Safir Cam 42 mm';D.parties.M1.name='Muhammed Abdülkerim Karaosmanoğlu Çağrışan';D.docs.d1.note='Uzun bir açıklama metni burada durur, satır sarılmalıdır';"""


def _tara(a):
    a.tohum(gecmis=True, ek=EK + UZUN); kotu = {}
    for adim in gez(a, a.veri()):
        if not adim.startswith(("sekme", "rapor", "işlem")): a.p.wait_for_timeout(120)
        x = a.p.evaluate("""()=>{const o=[document.documentElement.scrollWidth-innerWidth];const s=document.querySelector('#sheetHost .sheet');if(s)o.push(s.scrollWidth-s.clientWidth);
          return [Math.max(...o),[...document.querySelectorAll(s?'#sheetHost .sheet *':'#main *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1&&!e.closest('.scroll,.chips')).slice(0,3).map(e=>e.tagName+'.'+String(e.className.baseVal??e.className).slice(0,40))]}""")
        if x[0] > 1: kotu[adim] = x
        if a.p.locator("#main .sec-err").count(): kotu[adim] = "bölüm gösterilemedi"
    esit(kotu, {}, "taşan ekranlar")


def tasma_360_koyu(a): _tara(a)
def tasma_360_ingilizce(a): _tara(a)
def tasma_360_acik(a): assert a.p.evaluate("document.documentElement.dataset.theme") == "light"; _tara(a)
tasma_360_koyu.ayar = {"en": 360, "boy": 780, "tema": "dark"}; tasma_360_acik.ayar = {"en": 360, "boy": 780, "tema": "light"}
tasma_360_ingilizce.ayar = {"en": 360, "boy": 760, "baslangic": "localStorage.setItem('stokshizu-dil','en')"}


def aga_kendiliginden_yalniz_kur_istegi_gider(a):
    """Kişisel veri dışarı gitmez: açılışta ağa çıkan tek istek kur bilgisidir, onda da kullanıcı verisi yoktur."""
    a.tohum(ek="D.cfg.autoRates=true;D.cfg.ratesTs=0"); a.p.wait_for_timeout(1500); izinli = ("https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api", "https://latest.currency-api.pages.dev/v1/currencies/", "https://api.frankfurter.dev/v1/latest?base=TRY"); esit([u for u in a.ag if not u.startswith(izinli)], [], "beklenmeyen istek"); assert a.ag, "kur isteği hiç denenmedi"
aga_kendiliginden_yalniz_kur_istegi_gider.ayar = {"baslangic": "Object.defineProperty(navigator,'onLine',{get:()=>true})"}   # ağsız makinede de istek denensin
