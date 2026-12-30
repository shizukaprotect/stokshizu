package com.shizukaprotect.stokshizu;

/** Adres kurallarının sınaması; Android gerekmez. Çalıştırma: docs/android.md, "Sınama". "csp" verilirse yalnız politikayı yazar. */
public class AdresTest {
    static int n;

    static void e(Object beklenen, Object gelen, String ne) {
        n++;
        if (!beklenen.equals(gelen)) throw new AssertionError(ne + ": beklenen " + beklenen + ", gelen " + gelen);
    }

    static void k(Adres.Karar b, String url, boolean ana, String merkez) {
        e(b, Adres.karar(url, "GET", ana, merkez), url);
    }

    public static void main(String[] a) {
        if (a.length > 0) {
            System.out.print(Adres.csp(""));
            return;
        }
        String M = "https://192.168.1.20:8443";
        Adres.Karar SAYFA = Adres.Karar.SAYFA, AG = Adres.Karar.AG, ENGEL = Adres.Karar.ENGEL, ICERDE = Adres.Karar.ICERDE;
        k(SAYFA, Adres.SAYFA, true, "");
        k(ENGEL, Adres.SAYFA, false, "");                                    // çerçevede kendi sayfamız da açılmaz
        k(ENGEL, Adres.KOK + "/vitrin/video", false, "");
        k(ENGEL, "https://appassets.androidplatform.net.kotu.com/index.html", true, "");
        k(ENGEL, Adres.SAYFA + ".kotu", true, "");
        k(AG, "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/try.min.json", false, "");
        k(AG, "https://latest.currency-api.pages.dev/v1/currencies/try.min.json", false, "");
        k(AG, "https://api.frankfurter.dev/v1/latest?base=TRY&symbols=USD,EUR", false, "");
        k(ENGEL, "https://cdn.jsdelivr.net/npm/@fawazahmed0/../baska/x.js", false, "");
        k(ENGEL, "https://cdn.jsdelivr.net/npm/baska/x.js", false, "");
        k(ENGEL, "https://api.frankfurter.dev.kotu.com/", false, "");
        k(ENGEL, "https://api.frankfurter.dev/", true, "");                  // ana sayfa olarak açılmaz
        k(ENGEL, "http://api.frankfurter.dev/", false, "");
        e(ENGEL, Adres.karar("https://api.frankfurter.dev/", "POST", false, ""), "kur adresine POST");
        k(ENGEL, "https://ornek.com/", false, "");
        k(ENGEL, "file:///data/data/x", false, "");
        k(ICERDE, "blob:" + Adres.KOK + "/1", false, "");
        k(ENGEL, "blob:https://kotu.com/1", false, "");
        k(ENGEL, M + "/api/state", false, "");
        k(AG, M + "/api/state", false, M);
        e(AG, Adres.karar(M + "/api/state?base=3", "POST", false, M), "merkeze POST");
        k(ENGEL, "https://192.168.1.20:9999/", false, M);
        k(ENGEL, "http://192.168.1.20:8443/", false, M);
        e(M, Adres.kok(" https://192.168.1.20:8443/yol?a "), "kök");
        e("https://ornek.com", Adres.kok("https://ORNEK.com:443/x"), "kök 443");
        e(true, Adres.kok("http://192.168.1.20") == null, "http merkez");
        e(true, Adres.kok("https://ornek.com@kotu.com") == null, "kullanıcı adlı adres");
        e(true, Adres.kok("https://a b") == null, "bozuk adres");
        e(true, Adres.yerel(M), "yerel");
        e(true, Adres.yerel("https://kasa.local"), "yerel ad");
        e(false, Adres.yerel("https://172.32.0.1"), "yerel değil");
        e(false, Adres.yerel("https://10.0.0.1.kotu.com"), "yerel taklidi");
        for (String u : new String[] {"https://wa.me/90555?text=a%0Ab", "tel:0555", "mailto:a@b.c", "sms:0555?body=x", "whatsapp://send?text=a"}) e(true, Adres.disarida(u), u);
        for (String u : new String[] {"intent://x#Intent;end", "file:///sdcard/x", "content://x/y", "javascript:alert(1)", Adres.KOK + "/x", "data:text/html,x"}) e(false, Adres.disarida(u), u);
        e(true, Adres.bizimKok("https://appassets.androidplatform.net/"), "kök");
        e(false, Adres.bizimKok("https://appassets.androidplatform.net.kotu.com/"), "sahte kök");
        System.out.println("tamam (" + n + ")");
    }
}
