package com.shizukaprotect.stokshizu;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Insets;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.MimeTypeMap;
import android.webkit.PermissionRequest;
import android.webkit.SslErrorHandler;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;
import java.io.File;
import java.io.IOException;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.json.JSONObject;

/** Arayüz assets/index.html içinde; bu sınıf onu gösterir ve telefon özelliklerini sağlar. Belge: docs/android.md */
public class MainActivity extends Activity {
    static final String SEKME = "sekme";
    private static final int DOSYA = 11, FOTOGRAF = 12, SES = 13, YEDEK_KLASOR = 14, YEDEK_DOSYA = 15, KIMLIK = 16;
    private static final int IZIN_FOTOGRAF = 21, IZIN_KAMERA = 22, IZIN_BILDIRIM = 23, IZIN_YAZMA = 24, IZIN_BLUETOOTH = 25;

    interface Sonuc { void oldu(boolean evet); }

    /** Köprü ve ağ iş parçacıkları da okur. */
    volatile boolean bizim;
    volatile String merkez = "";
    boolean hazir;

    private final Handler el = new Handler(Looper.getMainLooper());
    private FrameLayout kok;
    private WebView web;
    private String acilacak;                       // hatırlatmadan gelen sekme, sayfa hazır olunca açılır
    private ValueCallback<Uri[]> secim;            // sayfa bu sonucu bekler; her yolda bir kez yanıtlanır
    private File foto;
    private PermissionRequest kameraIstek;
    private Sonuc yazma;
    private Sonuc bluetooth;
    private boolean ayardanBekle, sesBekle;
    private long sonGeri, ilkCokme;
    private int cokme;
    private String sorulanIz;                      // ekranda onay bekleyen sertifika
    private final List<SslErrorHandler> sertBekle = new ArrayList<>();

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        merkez = Hatirlatma.kayit(this).getString("merkez", "");
        if (Hatirlatma.kayit(this).getBoolean("gizle", false)) gizle(true);
        kok = new FrameLayout(this);
        setContentView(kok);
        kenarlar();
        cubuklar(getColor(R.color.zemin), false);
        if (b == null) {
            sekmeOku(getIntent());
            new Thread(() -> Dosyalar.temizle(getApplicationContext())).start();
        }
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::geri);
        }
        sayfaKur(b);
        Hatirlatma.calistir(getApplicationContext());
    }

    /* ---------- Sayfa ---------- */

    private void sayfaKur(Bundle b) {
        bizim = false;
        hazir = false;
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.zemin));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setMediaPlaybackRequiresUserGesture(false);   // kamera önizlemesi ve vitrin videosu; içerik yalnızca bizim
        s.setSupportMultipleWindows(false);             // target=_blank da shouldOverrideUrlLoading'e düşer
        web.setWebViewClient(new Kapi(this));
        web.setWebChromeClient(new Pencere(this));
        web.addJavascriptInterface(new Kopru(this), "ShizuNative");
        kok.removeAllViews();
        kok.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        if (b == null || web.restoreState(b) == null) web.loadUrl(Adres.SAYFA);
    }

    void js(String kod) {
        if (web != null && bizim) web.evaluateJavascript(kod, null);
    }

    /** Sayfayı çizen işlem öldü (çoğunlukla bellek): yenisi kurulur. Art arda olursa döngüye girmez, düğme gösterir. */
    void sayfaCoktu(WebView w) {
        if (w != web) {
            w.destroy();
            return;
        }
        kok.removeAllViews();
        web.destroy();
        web = null;
        bizim = false;
        hazir = false;
        secimBitti(null);
        kameraIstek = null;
        long simdi = SystemClock.elapsedRealtime();
        if (simdi - ilkCokme > 60_000) {
            ilkCokme = simdi;
            cokme = 0;
        }
        if (++cokme <= 2) {
            sayfaKur(null);
            soyle("Ekran yeniden açıldı. Kayıtlarınız duruyor.");
            return;
        }
        Button d = new Button(this);
        d.setText("Ekran açılamadı. Yeniden dene");
        d.setOnClickListener(v -> sayfaKur(null));
        kok.addView(d, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
    }

    void soyle(String s) {
        Toast.makeText(this, s, Toast.LENGTH_LONG).show();
    }

    /* ---------- Kenarlar: içerik çubukların ve klavyenin altında kalmaz ---------- */

    @SuppressWarnings("deprecation")
    private void kenarlar() {
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        else kok.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        // Boşluk burada verilip tüketilir; sayfadaki env(safe-area-inset-*) sıfır kalır, boşluk iki kez eklenmez.
        kok.setOnApplyWindowInsetsListener((v, i) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets s = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(s.left, s.top, s.right, s.bottom);
                return WindowInsets.CONSUMED;
            }
            v.setPadding(i.getSystemWindowInsetLeft(), i.getSystemWindowInsetTop(), i.getSystemWindowInsetRight(), i.getSystemWindowInsetBottom());
            return i.consumeSystemWindowInsets();
        });
    }

    @SuppressWarnings("deprecation")
    void cubuklar(int renk, boolean acikZemin) {
        kok.setBackgroundColor(renk);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            int m = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if (c != null) c.setSystemBarsAppearance(acikZemin ? m : 0, m);
        } else {
            int m = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR, o = kok.getSystemUiVisibility();
            kok.setSystemUiVisibility(acikZemin ? o | m : o & ~m);
        }
    }

    /** Döndürme ve gece görünümü sayfayı yeniden yüklemez; açık form kaybolmaz. */
    @Override
    public void onConfigurationChanged(Configuration c) {
        getTheme().applyStyle(R.style.Uygulama, true);   // sayfadaki "sistemin görünümü" gece ayarını temadan okur
        super.onConfigurationChanged(c);
    }

    /* ---------- Geri tuşu ---------- */

    private void geri() {
        if (web == null || !bizim) {
            cik();
            return;
        }
        final boolean[] bitti = {false};
        web.evaluateJavascript("(function(){try{return !!(window.ShizuBack&&window.ShizuBack())}catch(e){return false}})()", v -> {
            if (bitti[0]) return;
            bitti[0] = true;
            if ("true".equals(v)) sonGeri = 0;
            else cik();
        });
        // Sayfa yanıt vermezse Geri tuşu ölü kalmasın.
        el.postDelayed(() -> {
            if (bitti[0]) return;
            bitti[0] = true;
            cik();
        }, 1500);
    }

    /** İki saniye içinde ikinci basış çıkarır. Uygulama öldürülmez, arkaya alınır: süren kayıt yarım kalmaz. */
    private void cik() {
        long simdi = SystemClock.elapsedRealtime();
        if (sonGeri != 0 && simdi - sonGeri < 2000) {
            sonGeri = 0;
            moveTaskToBack(true);
        } else {
            sonGeri = simdi;
            Toast.makeText(this, "Çıkmak için bir daha basın", Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {   // Android 12 ve öncesi
        geri();
    }

    /* ---------- Dosya seçme ve kamera ---------- */

    void dosyaSec(ValueCallback<Uri[]> cb, WebChromeClient.FileChooserParams p) {
        secimBitti(null);
        secim = cb;
        Set<String> tur = new LinkedHashSet<>();
        boolean resim = false, bilinmeyen = false;
        for (String satir : p.getAcceptTypes()) {
            for (String a : satir.split(",")) {
                a = a.trim().toLowerCase(Locale.ROOT);
                if (a.isEmpty()) continue;
                if (a.startsWith(".")) a = MimeTypeMap.getSingleton().getMimeTypeFromExtension(a.substring(1));
                if (a == null) bilinmeyen = true;
                else tur.add(a);
                if (a != null && a.startsWith("image/")) resim = true;
            }
        }
        if (p.isCaptureEnabled() && resim) {
            if (kameraIzni()) fotografCek();
            else requestPermissions(new String[] {Manifest.permission.CAMERA}, IZIN_FOTOGRAF);
            return;
        }
        // Yedek ve Excel dosyaları birçok uygulamada yanlış türle gelir; süzgeç yalnızca resim ve videoda uygulanır.
        boolean medya = !tur.isEmpty() && !bilinmeyen;
        for (String t : tur) if (!t.startsWith("image/") && !t.startsWith("video/")) medya = false;
        Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE);
        if (medya && tur.size() == 1) i.setType(tur.iterator().next());
        else {
            i.setType("*/*");
            if (medya) i.putExtra(Intent.EXTRA_MIME_TYPES, tur.toArray(new String[0]));
        }
        i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE);
        sec(i, DOSYA);
    }

    private void sec(Intent i, int kod) {
        try {
            startActivityForResult(i, kod);
        } catch (ActivityNotFoundException | SecurityException e) {
            soyle(kod == FOTOGRAF ? "Kamera uygulaması açılamadı." : "Dosya seçici açılamadı.");
            secimBitti(null);
        }
    }

    private boolean kameraIzni() {
        return checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
    }

    /** Fotoğraf geçici klasöre yazılır; sayfa onu küçültüp kendi deposuna alır. */
    private void fotografCek() {
        try {
            foto = Dosyalar.yeni(this, Dosyalar.FOTO, Dosyalar.yeniNo(), "fotograf.jpg");
            if (!foto.createNewFile()) throw new IOException();
        } catch (IOException e) {
            soyle("Fotoğraf için yer açılamadı.");
            secimBitti(null);
            return;
        }
        Uri u = Dosyalar.uri(this, foto);
        Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, u)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        i.setClipData(ClipData.newRawUri("", u));
        sec(i, FOTOGRAF);
    }

    private void secimBitti(Uri[] u) {
        ValueCallback<Uri[]> cb = secim;
        secim = null;
        if (cb != null) cb.onReceiveValue(u);
    }

    @Override
    protected void onActivityResult(int kod, int sonuc, Intent veri) {
        super.onActivityResult(kod, sonuc, veri);
        if (kod == SES) {
            ArrayList<String> l = veri == null ? null : veri.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            sesSonucu(sonuc == RESULT_OK && l != null && !l.isEmpty() ? l.get(0) : "");
        } else if (kod == YEDEK_KLASOR || kod == YEDEK_DOSYA) {
            Uri u = sonuc == RESULT_OK && veri != null ? veri.getData() : null;
            String s = u == null || !"content".equals(u.getScheme()) ? "{\"ok\":false}" : Klasor.secildi(this, u, kod == YEDEK_DOSYA);
            js("window.ShizuFolder&&ShizuFolder(" + JSONObject.quote(s) + ")");
        } else if (kod == KIMLIK) {
            kimlikSonucu(sonuc == RESULT_OK);
        } else if (kod == FOTOGRAF) {
            File f = foto;
            foto = null;
            if (f == null) return;
            if (sonuc == RESULT_OK && f.length() > 0) secimBitti(new Uri[] {Dosyalar.uri(this, f)});
            else {
                Dosyalar.sil(f);
                secimBitti(null);
            }
        } else if (kod == DOSYA) {
            List<Uri> l = new ArrayList<>();
            if (sonuc == RESULT_OK && veri != null) {
                ClipData c = veri.getClipData();
                if (c != null) {
                    for (int i = 0; i < c.getItemCount(); i++) ekle(l, c.getItemAt(i).getUri());
                } else {
                    ekle(l, veri.getData());
                }
            }
            secimBitti(l.isEmpty() ? null : l.toArray(new Uri[0]));
        }
    }

    /** Yalnızca content: kabul edilir; başka uygulama file: ile bizim iç dosyamızı gösteremez. */
    private void ekle(List<Uri> l, Uri u) {
        if (u != null && "content".equals(u.getScheme()) && !(getPackageName() + ".dosya").equals(u.getAuthority())) l.add(u);
    }

    /* ---------- Canlı kamera (barkod) ---------- */

    void kameraIstegi(PermissionRequest r) {
        if (kameraIzni()) {
            r.grant(new String[] {PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            return;
        }
        if (kameraIstek != null) kameraIstek.deny();
        kameraIstek = r;
        requestPermissions(new String[] {Manifest.permission.CAMERA}, IZIN_KAMERA);
    }

    void kameraIstegiBitti(PermissionRequest r) {
        if (kameraIstek == r) kameraIstek = null;
    }

    private void kameraKapali() {
        if (shouldShowRequestPermissionRationale(Manifest.permission.CAMERA)) soyle("Kamera izni verilmedi.");
        else soyle("Kamera izni kapalı. Telefonun Ayarlar → Uygulamalar → StokShizu → İzinler bölümünden açın.");
    }

    /* ---------- İzinler ---------- */

    boolean yazmaIzni() {
        return checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
    }

    void yazmaIzniIste(Sonuc s) {
        if (yazma != null) yazma.oldu(false);
        yazma = s;
        requestPermissions(new String[] {Manifest.permission.WRITE_EXTERNAL_STORAGE}, IZIN_YAZMA);
    }

    @Override
    public void onRequestPermissionsResult(int kod, String[] izin, int[] sonuc) {
        super.onRequestPermissionsResult(kod, izin, sonuc);
        if (kod == IZIN_FOTOGRAF && secim != null) {
            if (kameraIzni()) fotografCek();
            else {
                kameraKapali();
                secimBitti(null);
            }
        } else if (kod == IZIN_KAMERA && kameraIstek != null) {
            PermissionRequest r = kameraIstek;
            kameraIstek = null;
            if (kameraIzni()) r.grant(new String[] {PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            else {
                kameraKapali();
                r.deny();
            }
        } else if (kod == IZIN_BILDIRIM) {
            bildirimSonucu();
        } else if (kod == IZIN_YAZMA && yazma != null) {
            Sonuc s = yazma;
            yazma = null;
            s.oldu(yazmaIzni());
        } else if (kod == IZIN_BLUETOOTH && bluetooth != null) {
            Sonuc s = bluetooth;
            bluetooth = null;
            s.oldu(sonuc.length > 0 && sonuc[0] == PackageManager.PERMISSION_GRANTED);
        }
    }

    /** Android 12 ve sonrası sorar; öncesinde kurulumda verilir. */
    void bluetoothIzni(Sonuc s) {
        if (Build.VERSION.SDK_INT < 31 || checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED) {
            s.oldu(true);
            return;
        }
        if (bluetooth != null) bluetooth.oldu(false);
        bluetooth = s;
        requestPermissions(new String[] {Manifest.permission.BLUETOOTH_CONNECT}, IZIN_BLUETOOTH);
    }

    /* ---------- Yedek yeri ve kilit ---------- */

    @SuppressWarnings("deprecation")
    private void sonucluAc(Intent i, int kod, Runnable olmadi) {
        try {
            startActivityForResult(i, kod);
        } catch (ActivityNotFoundException | SecurityException e) {
            olmadi.run();
        }
    }

    void yedekYeriSec(boolean dosya) {
        sonucluAc(Klasor.sec(dosya), dosya ? YEDEK_DOSYA : YEDEK_KLASOR,
            () -> js("window.ShizuFolder&&ShizuFolder('{\"ok\":false,\"error\":\"Telefonda klasör seçici bulunamadı.\"}')"));
    }

    void kimlikSor(String baslik) {
        Intent i = Kilit.sor(this, baslik, this::kimlikSonucu);
        if (i != null) sonucluAc(i, KIMLIK, () -> kimlikSonucu(false));
    }

    private void kimlikSonucu(boolean oldu) {
        js("window.ShizuAuth&&ShizuAuth(" + oldu + ")");
    }

    void gizle(boolean on) {
        Hatirlatma.kayit(this).edit().putBoolean("gizle", on).apply();
        if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }

    /* ---------- Bildirim ---------- */

    String bildirimDurumu() {
        if (Hatirlatma.izinli(this)) return "granted";
        return Build.VERSION.SDK_INT >= 33 && Hatirlatma.kayit(this).getInt("izinKez", 0) == 0 ? "unknown" : "denied";
    }

    /** İki kez reddedilen izin yeniden sorulamaz; o zaman telefonun bildirim ayarı açılır. */
    void bildirimIste() {
        if (Hatirlatma.izinli(this)) {
            bildirimSonucu();
            return;
        }
        int kez = Hatirlatma.kayit(this).getInt("izinKez", 0);
        if (Build.VERSION.SDK_INT >= 33 && kez < 2) {
            Hatirlatma.kayit(this).edit().putInt("izinKez", kez + 1).apply();
            requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, IZIN_BILDIRIM);
            return;
        }
        ayardanBekle = true;
        ac(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
    }

    private void bildirimSonucu() {
        Hatirlatma.calistir(getApplicationContext());
        js("window.ShizuNotify&&ShizuNotify('" + bildirimDurumu() + "')");
    }

    private void sekmeOku(Intent i) {
        String s = i == null ? null : i.getStringExtra(SEKME);
        if (s != null && s.matches("[a-z]{1,20}")) acilacak = s;
    }

    void sekmeAc() {
        if (acilacak == null || !hazir) return;
        js("window.ShizuOpen&&ShizuOpen('" + acilacak + "')");
        acilacak = null;
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        sekmeOku(i);
        sekmeAc();
    }

    /* ---------- Ses ---------- */

    void dinle(String dil) {
        sesBekle = true;
        try {
            startActivityForResult(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, dil).putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1), SES);
        } catch (ActivityNotFoundException | SecurityException e) {
            soyle("Bu telefonda sesle yazma yok. Klavyedeki mikrofonu kullanın.");
            sesSonucu("");
        }
    }

    private void sesSonucu(String s) {
        if (!sesBekle) return;
        sesBekle = false;
        js("window.ShizuVoice&&ShizuVoice(" + JSONObject.quote(s) + ")");
    }

    /* ---------- Dış uygulamalar ---------- */

    void ac(Intent i) {
        try {
            startActivity(i);
        } catch (ActivityNotFoundException | SecurityException e) {
            soyle("Bunu açacak bir uygulama bulunamadı.");
        }
    }

    /** Mesaj ve arama yalnızca hazırlanır; göndermek ya da aramak kullanıcıya kalır. */
    void disAc(String url) {
        Uri u = Uri.parse(url);
        String s = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
        String is = s.equals("tel") ? Intent.ACTION_DIAL : s.equals("mailto") || s.startsWith("sms") ? Intent.ACTION_SENDTO : Intent.ACTION_VIEW;
        ac(new Intent(is, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    /* ---------- Eşitleme merkezi ---------- */

    void merkezSor(String adres) {
        final String k = adres.trim().isEmpty() ? "" : Adres.kok(adres);
        if (k == null) {
            soyle("Merkez adresi https:// ile başlamalı.");
            return;
        }
        if (k.equals(merkez)) return;
        new AlertDialog.Builder(this)
            .setTitle(k.isEmpty() ? "Bağlantı kesilsin mi?" : "Bu adrese bağlanılsın mı?")
            .setMessage(k.isEmpty() ? merkez : k + "\n\nMağaza kayıtlarınız bu adrese gönderilir. Yalnızca kendi bilgisayarınız ya da sunucunuzsa onaylayın.")
            .setNegativeButton("Vazgeç", null)
            .setPositiveButton(k.isEmpty() ? "Bağlantıyı kes" : "Bağlan", (d, n) -> {
                merkez = k;
                Hatirlatma.kayit(this).edit().putString("merkez", k).remove("merkezIz").apply();
                if (web == null) return;
                web.clearSslPreferences();
                js("window.ShizuPause&&ShizuPause()");
                el.postDelayed(() -> { if (web != null) web.loadUrl(Adres.SAYFA); }, 600);
            }).show();
    }

    void sertifika(SslErrorHandler h, SslError e) {
        String k = Adres.kok(e.getUrl()), iz = parmakIzi(e);
        if (k == null || iz == null || !k.equals(merkez) || !Adres.yerel(k)) {
            h.cancel();
            return;
        }
        String kayitli = Hatirlatma.kayit(this).getString("merkezIz", "");
        if (iz.equals(kayitli)) {
            h.proceed();
            return;
        }
        if (!kayitli.isEmpty() || isFinishing()) {
            h.cancel();
            soyle("Bilgisayarın güvenlik sertifikası değişmiş; bağlantı kurulmadı. Sertifikayı siz yenilediyseniz merkezi kapatıp yeniden ekleyin.");
            return;
        }
        // Aynı anda birkaç istek gelebilir: tek soru sorulur. Soru açıkken başka bir sertifika gelirse o reddedilir.
        if (sorulanIz != null && !sorulanIz.equals(iz)) {
            h.cancel();
            return;
        }
        sertBekle.add(h);
        if (sorulanIz != null) return;
        sorulanIz = iz;
        new AlertDialog.Builder(this)
            .setTitle("Bilgisayarı doğrulayın")
            .setMessage(k + "\n\nSertifika parmak izi:\n" + iz + "\n\nBilgisayardaki StokShizu’da görünen parmak iziyle aynıysa onaylayın.")
            .setCancelable(false)
            .setNegativeButton("Bağlanma", (d, n) -> sertifikaYanit(false))
            .setPositiveButton("Aynı, bağlan", (d, n) -> {
                boolean gecerli = k.equals(merkez);   // soru açıkken merkez değişmiş olabilir
                if (gecerli) Hatirlatma.kayit(this).edit().putString("merkezIz", iz).apply();
                sertifikaYanit(gecerli);
            }).show();
    }

    private void sertifikaYanit(boolean evet) {
        sorulanIz = null;
        List<SslErrorHandler> l = new ArrayList<>(sertBekle);
        sertBekle.clear();
        for (SslErrorHandler h : l) {
            if (evet) h.proceed();
            else h.cancel();
        }
    }

    private static String parmakIzi(SslError e) {
        try {
            byte[] der = android.net.http.SslCertificate.saveState(e.getCertificate()).getByteArray("x509-certificate");
            if (der == null) return null;
            StringBuilder s = new StringBuilder();
            for (byte x : MessageDigest.getInstance("SHA-256").digest(der)) s.append(s.length() == 0 ? "" : ":").append(String.format(Locale.ROOT, "%02X", x));
            return s.toString();
        } catch (Exception x) {
            return null;
        }
    }

    /* ---------- Yaşam döngüsü ---------- */

    @Override
    protected void onSaveInstanceState(Bundle b) {
        super.onSaveInstanceState(b);
        if (web != null) web.saveState(b);
    }

    @Override
    protected void onPause() {
        super.onPause();
        js("window.ShizuPause&&ShizuPause()");
        if (web != null) web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        if (ayardanBekle) {
            ayardanBekle = false;
            bildirimSonucu();
        }
    }

    @Override
    protected void onDestroy() {
        secimBitti(null);
        if (web != null) {
            kok.removeAllViews();
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
