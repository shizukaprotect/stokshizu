package com.shizukaprotect.stokshizu;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * window.ShizuNative. Sayfadaki karşılığı www/js/telefon.js.
 * İşlevler WebView'in köprü iş parçacığında çalışır; ekranla ilgili her şey ana iş parçacığına aktarılır.
 * Ana sayfa bizim sayfamız değilse (act.bizim) hiçbiri iş yapmaz; sayfada çerçeve açılması da ayrıca engellidir (Adres.csp).
 */
final class Kopru {
    static final String KLASOR = "StokShizu";

    private static final class Is {
        File dosya;
        OutputStream cikis;
        String tur;
    }

    private final MainActivity act;
    private final Map<String, Is> isler = new ConcurrentHashMap<>();

    Kopru(MainActivity act) {
        this.act = act;
    }

    @JavascriptInterface
    public String version() {
        if (!act.bizim) return "";
        try {
            return act.getPackageManager().getPackageInfo(act.getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "";
        }
    }

    /* ---------- Dosya ---------- */

    @JavascriptInterface
    public String beginFile(String ad, String tur) {
        if (!act.bizim) return "";
        try {
            String no = Dosyalar.yeniNo();
            Is i = new Is();
            i.dosya = Dosyalar.yeni(act, Dosyalar.PAYLAS, no, temizAd(ad));
            i.tur = tur != null && tur.matches("[\\w.+-]+/[\\w.+-]+") ? tur : Dosyalar.tur(i.dosya.getName());
            i.cikis = new FileOutputStream(i.dosya);
            isler.put(no, i);
            return no;
        } catch (IOException e) {
            return "";
        }
    }

    @JavascriptInterface
    public boolean appendFile(String no, String b64) {
        Is i = no == null || !act.bizim ? null : isler.get(no);
        if (i == null || b64 == null) return false;
        try {
            i.cikis.write(Base64.decode(b64, Base64.DEFAULT));
            return true;
        } catch (IOException | IllegalArgumentException e) {
            birak(no, i);
            return false;
        }
    }

    @JavascriptInterface
    public String endFile(final String no, String kip) {
        final Is i = no == null || !act.bizim ? null : isler.remove(no);
        if (i == null) return hata("dosya yarım kaldı");
        try {
            i.cikis.close();
        } catch (IOException e) {
            birak(no, i);
            return hata("telefonda yer kalmamış olabilir");
        }
        if ("share".equals(kip)) {
            act.runOnUiThread(() -> paylas(i));
            return sonuc("");
        }
        if ("auto".equals(kip)) {   // bulut klasörü yavaş olabilir: köprü bekletilmez
            new Thread(() -> {
                String s;
                try {
                    s = sonuc(Klasor.yaz(act, i.dosya));
                } catch (IOException e) {
                    s = hata(e.getMessage() == null ? "dosya yazılamadı" : e.getMessage());
                } finally {
                    Dosyalar.sil(i.dosya);
                }
                bildir("ShizuFile", JSONObject.quote(no) + "," + JSONObject.quote(s));
            }).start();
            return "{\"ok\":false,\"wait\":true}";
        }
        if (Build.VERSION.SDK_INT >= 29 || act.yazmaIzni()) return kaydet(i);
        // Android 8-9: önce izin sorulur, sonuç ShizuFile ile bildirilir.
        act.runOnUiThread(() -> act.yazmaIzniIste(oldu -> new Thread(() -> {
            String s = oldu ? kaydet(i) : hata("depolama izni verilmedi");
            if (!oldu) Dosyalar.sil(i.dosya);
            act.runOnUiThread(() -> act.js("window.ShizuFile&&ShizuFile(" + JSONObject.quote(no) + "," + JSONObject.quote(s) + ")"));
        }).start()));
        return "{\"ok\":false,\"wait\":true}";
    }

    private void birak(String no, Is i) {
        isler.remove(no);
        try {
            i.cikis.close();
        } catch (IOException e) {
            // zaten bırakılıyor
        }
        Dosyalar.sil(i.dosya);
    }

    static String temizAd(String ad) {
        String s = (ad == null ? "" : ad).replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]+", "-").replaceFirst("^\\.+", "");
        if (s.length() > 120) s = s.substring(s.length() - 120).replaceFirst("^\\.+", "");
        return s.trim().isEmpty() ? "stokshizu" : s;
    }

    private String kaydet(Is i) {
        try {
            String ad = Build.VERSION.SDK_INT >= 29 ? depoyaYaz(i) : klasoreYaz(i);
            return sonuc("İndirilenler/" + KLASOR + "/" + ad);
        } catch (Exception e) {
            return hata(e.getMessage() == null ? "dosya yazılamadı" : e.getMessage());
        } finally {
            Dosyalar.sil(i.dosya);
        }
    }

    private String depoyaYaz(Is i) throws IOException {
        ContentResolver r = act.getContentResolver();
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, i.dosya.getName());
        v.put(MediaStore.MediaColumns.MIME_TYPE, i.tur);
        v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/" + KLASOR);
        v.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri u = r.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
        if (u == null) throw new IOException("İndirilenler klasörü açılamadı");
        try {
            try (OutputStream o = r.openOutputStream(u)) {
                if (o == null) throw new IOException("dosya açılamadı");
                kopyala(i.dosya, o);
            }
            v.clear();
            v.put(MediaStore.MediaColumns.IS_PENDING, 0);
            r.update(u, v, null, null);
        } catch (IOException | RuntimeException e) {
            r.delete(u, null, null);
            throw e;
        }
        // Aynı adda dosya varsa Android "(1)" ekler; gösterilen ad gerçek ad olmalı.
        try (Cursor c = r.query(u, new String[] {MediaStore.MediaColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) return c.getString(0);
        }
        return i.dosya.getName();
    }

    @SuppressWarnings("deprecation")
    private String klasoreYaz(Is i) throws IOException {
        File d = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), KLASOR);
        if (!d.isDirectory() && !d.mkdirs()) throw new IOException("İndirilenler klasörü açılamadı");
        String ad = i.dosya.getName();
        int n = ad.lastIndexOf('.');
        String on = n > 0 ? ad.substring(0, n) : ad, uz = n > 0 ? ad.substring(n) : "";
        File f = new File(d, ad);
        for (int k = 1; f.exists(); k++) f = new File(d, on + " (" + k + ")" + uz);
        try (OutputStream o = new FileOutputStream(f)) {
            kopyala(i.dosya, o);
        } catch (IOException e) {
            f.delete();
            throw e;
        }
        MediaScannerConnection.scanFile(act, new String[] {f.getPath()}, null, null);
        return f.getName();
    }

    static void kopyala(File f, OutputStream o) throws IOException {
        try (InputStream g = new FileInputStream(f)) {
            byte[] b = new byte[65536];
            for (int n = g.read(b); n > 0; n = g.read(b)) o.write(b, 0, n);
        }
    }

    private void paylas(Is i) {
        Uri u = Dosyalar.uri(act, i.dosya);
        Intent s = new Intent(Intent.ACTION_SEND).setType(i.tur).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        s.setClipData(android.content.ClipData.newRawUri("", u));
        act.ac(Intent.createChooser(s, null));
    }

    private static String sonuc(String yol) {
        try {
            return new JSONObject().put("ok", true).put("path", yol).toString();
        } catch (JSONException e) {
            return "{\"ok\":true}";
        }
    }

    private static String hata(String e) {
        try {
            return new JSONObject().put("ok", false).put("error", e).toString();
        } catch (JSONException x) {
            return "{\"ok\":false}";
        }
    }

    /** Sayfadaki window.[ad](arg) çağrılır; arg hazır JavaScript değeridir. */
    private void bildir(String ad, String arg) {
        act.runOnUiThread(() -> act.js("window." + ad + "&&" + ad + "(" + arg + ")"));
    }

    /* ---------- Otomatik yedeğin yeri ---------- */

    @JavascriptInterface
    public void pickFolder(String tur) {
        if (act.bizim) act.runOnUiThread(() -> act.yedekYeriSec("dosya".equals(tur)));
    }

    @JavascriptInterface
    public String folder() {
        return act.bizim ? Klasor.durum(act) : "{\"ok\":false}";
    }

    @JavascriptInterface
    public void dropFolder() {
        if (act.bizim) Klasor.unut(act);
    }

    /* ---------- Uygulama kilidi ---------- */

    @JavascriptInterface
    public String authState() {
        return act.bizim ? Kilit.durum(act) : "yok";
    }

    @JavascriptInterface
    public void askAuth(String baslik) {
        if (act.bizim) act.runOnUiThread(() -> act.kimlikSor(baslik == null || baslik.isEmpty() ? "StokShizu" : baslik));
    }

    /** Kilit açıkken ekran görüntüsü alınamaz, son uygulamalar listesinde içerik görünmez. */
    @JavascriptInterface
    public void setSecure(boolean on) {
        if (act.bizim) act.runOnUiThread(() -> act.gizle(on));
    }

    /* ---------- Fiş yazıcısı ---------- */

    @JavascriptInterface
    public void askPrinters() {
        if (act.bizim) act.runOnUiThread(() -> act.bluetoothIzni(oldu -> bildir("ShizuPrinters", JSONObject.quote(oldu ? Yazici.liste(act) : Yazici.hata("Bluetooth izni verilmedi.")))));
    }

    @JavascriptInterface
    public void print(String adres, String b64) {
        if (!act.bizim || adres == null || b64 == null) return;
        final byte[] v;
        try {
            v = Base64.decode(b64, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            bildir("ShizuPrint", JSONObject.quote(Yazici.hata("Fiş hazırlanamadı.")));
            return;
        }
        new Thread(() -> bildir("ShizuPrint", JSONObject.quote(Yazici.bas(act, adres, v)))).start();
    }

    /* ---------- Hatırlatma ---------- */

    @JavascriptInterface
    public void setReminders(String json) {
        if (act.bizim && json != null) Hatirlatma.degistir(act.getApplicationContext(), json);
    }

    @JavascriptInterface
    public void askNotify() {
        if (act.bizim) act.runOnUiThread(act::bildirimIste);
    }

    @JavascriptInterface
    public String notifyState() {
        return act.bizim ? act.bildirimDurumu() : "unknown";
    }

    /* ---------- Ses, görünüm, merkez ---------- */

    @JavascriptInterface
    public void startVoice(String dil) {
        if (!act.bizim) return;
        final String d = dil != null && dil.matches("[a-z]{2}(-[A-Z]{2})?") ? dil : "tr-TR";
        act.runOnUiThread(() -> act.dinle(d));
    }

    @JavascriptInterface
    public void setBars(String renk, boolean acikZemin) {
        if (act.bizim && renk != null && renk.matches("#[0-9a-fA-F]{6}")) act.runOnUiThread(() -> act.cubuklar(android.graphics.Color.parseColor(renk), acikZemin));
    }

    /** Eşitleme merkezinin adresi ("" = kapat). Telefonda ayrıca onay sorulur, sonra sayfa yeniden yüklenir. */
    @JavascriptInterface
    public void setHub(String adres) {
        if (act.bizim) act.runOnUiThread(() -> act.merkezSor(adres == null ? "" : adres));
    }

    @JavascriptInterface
    public String hub() {
        return act.bizim ? act.merkez : "";
    }
}
