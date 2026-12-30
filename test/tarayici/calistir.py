"""Tarayıcı testleri: python3 test/tarayici/calistir.py [ad parçası…]
  CHROME_PATH        kullanılacak Chrome (yoksa playwright'ın kendi Chromium'u)
  STOKSHIZU_SAYFA    sınanacak adres (yoksa dist/index.html)
  EKRAN_KLASORU      düşen testin ekran görüntüsü buraya yazılır
Her test temiz bir depoyla açılır; yakalanmamış sayfa hatası testi düşürür."""
import os, sys, time, traceback
from pathlib import Path
sys.dont_write_bytecode = True; sys.path.insert(0, str(Path(__file__).parent))
from playwright.sync_api import sync_playwright
from yardim import Uygulama
import akis, dosya, gorunum, telefon, yeni


def main():
    ara = sys.argv[1:]
    testler = [(m.__name__ + "." + ad, f) for m in (akis, dosya, gorunum, telefon, yeni) for ad, f in vars(m).items() if callable(f) and getattr(f, "__module__", "") == m.__name__ and not ad.startswith("_") and (not ara or any(x in m.__name__ + "." + ad for x in ara))]
    if not testler: sys.exit("Eşleşen test yok.")
    dusen = 0
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.environ.get("CHROME_PATH") or None, args=["--no-sandbox"])
        try:
            for ad, f in testler:
                bilinen, t0, a, hata = getattr(f, "bilinen_hata", None), time.time(), None, None
                try:
                    a = Uygulama(b, **getattr(f, "ayar", {})); f(a)
                    if a.hatalar: raise AssertionError("Sayfa hatası: " + " | ".join(a.hatalar[:4]))
                except Exception as e: hata = e
                sure = f"{time.time() - t0:6.1f} sn"
                if bilinen and isinstance(hata, AssertionError): print("bilinen hata ", ad.ljust(48), sure, " ", bilinen, flush=True)
                elif bilinen and hata is None: dusen += 1; print("DÜŞTÜ        ", ad.ljust(48), sure, "  Hata giderilmiş: bilinen_hata işaretini kaldırın.", flush=True)
                elif hata is None: print("tamam        ", ad.ljust(48), sure, flush=True)
                else:
                    dusen += 1; print("DÜŞTÜ        ", ad.ljust(48), sure, "\n   ", str(hata)[:900], flush=True)
                    if not isinstance(hata, AssertionError): traceback.print_exception(hata, limit=-3)
                    k = os.environ.get("EKRAN_KLASORU")
                    if k and a:
                        try: Path(k).mkdir(parents=True, exist_ok=True); a.p.screenshot(path=str(Path(k) / (ad + ".png")))
                        except Exception as e: print("    ekran görüntüsü alınamadı:", str(e)[:120])
                if a: a.kapat()
        finally: b.close()
    print(f"{len(testler) - dusen}/{len(testler)} tamam."); sys.exit(1 if dusen else 0)


if __name__ == "__main__": main()
