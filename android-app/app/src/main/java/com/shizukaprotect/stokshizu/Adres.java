package com.shizukaprotect.stokshizu;

import java.net.URI;
import java.util.Locale;

/** Hangi adrese izin var? Android'e bağlı değildir; bilgisayarda da sınanır (android-app/test/AdresTest.java). */
final class Adres {
    static final String KOK = "https://appassets.androidplatform.net";
    static final String SAYFA = KOK + "/index.html";

    /** SAYFA: uygulamanın içinden verilir. AG: internete çıkar. ICERDE: data/blob, tarayıcı kendi çözer. ENGEL: reddedilir. */
    enum Karar { SAYFA, AG, ICERDE, ENGEL }

    /** Döviz kuru kaynakları (www/js/app.js RATE_SOURCES). jsDelivr herkese açık olduğundan yalnız ilgili paket açılır. */
    private static final String[] KURLAR = {
        "https://cdn.jsdelivr.net/npm/@fawazahmed0/",
        "https://latest.currency-api.pages.dev/",
        "https://api.frankfurter.dev/"
    };

    private Adres() {}

    static boolean sayfaMi(String url) {
        return url != null && (url.equals(SAYFA) || url.startsWith(SAYFA + "#") || url.startsWith(SAYFA + "?"));
    }

    static boolean bizimKok(String kok) {
        return kok != null && (kok.equals(KOK) || kok.equals(KOK + "/"));
    }

    static Karar karar(String url, String yontem, boolean anaCerceve, String merkez) {
        if (url == null) return Karar.ENGEL;
        if (sayfaMi(url)) return anaCerceve ? Karar.SAYFA : Karar.ENGEL;
        if (anaCerceve) return Karar.ENGEL;
        if (url.startsWith("data:") || url.startsWith("blob:" + KOK + "/")) return Karar.ICERDE;
        String kok = kok(url);
        if (kok == null) return Karar.ENGEL;
        if (!merkez.isEmpty() && kok.equals(merkez)) return Karar.AG;
        if ("GET".equalsIgnoreCase(yontem)) {
            for (String k : KURLAR) if (url.startsWith(k) && !url.contains("..")) return Karar.AG;
        }
        return Karar.ENGEL;
    }

    /** "https://sunucu[:kapı]" ya da null. Kullanıcı adı içeren ve https olmayan adresler geçmez. */
    static String kok(String url) {
        try {
            URI u = new URI(url.trim());
            if (!"https".equalsIgnoreCase(u.getScheme()) || u.getHost() == null || u.getRawUserInfo() != null) return null;
            int kapi = u.getPort();
            return "https://" + u.getHost().toLowerCase(Locale.ROOT) + (kapi < 0 || kapi == 443 ? "" : ":" + kapi);
        } catch (Exception e) {
            return null;
        }
    }

    /** Yerel ağ adresi mi? Kendi imzaladığı sertifika yalnızca burada, parmak izi onayıyla kabul edilir. */
    static boolean yerel(String kok) {
        if (kok == null) return false;
        String h = kok.replaceFirst("^https://", "").replaceFirst(":\\d+$", "");
        return h.matches("10(\\.\\d{1,3}){3}|192\\.168(\\.\\d{1,3}){2}|172\\.(1[6-9]|2\\d|3[01])(\\.\\d{1,3}){2}|169\\.254(\\.\\d{1,3}){2}") || h.endsWith(".local");
    }

    /** Dışarıda (WhatsApp, telefon, e-posta, tarayıcı) açılabilecek bağlantı mı? intent:, file:, content: açılmaz. */
    static boolean disarida(String url) {
        return url != null && url.matches("(?is)(https?://|tel:|mailto:|sms(to)?:|whatsapp:|geo:).+") && !url.startsWith(KOK);
    }

    static String csp(String merkez) {
        StringBuilder b = new StringBuilder("default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; "
            + "img-src data: blob:; font-src data:; media-src data: blob:; worker-src blob:; "
            + "frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'self' data: blob:");
        for (String k : KURLAR) b.append(' ').append(k);
        if (!merkez.isEmpty()) b.append(' ').append(merkez);
        return b.toString();
    }
}
