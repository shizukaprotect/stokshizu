package com.shizukaprotect.stokshizu;

import android.graphics.Bitmap;
import android.net.http.SslError;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

/** Sayfayı uygulamanın içinden verir, internete çıkışı Adres.karar'a göre süzer, dış bağlantıları dışarıda açar. */
final class Kapi extends WebViewClient {
    private final MainActivity act;

    Kapi(MainActivity act) {
        this.act = act;
    }

    /** Ana iş parçacığında çalışmaz. */
    @Override
    public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest i) {
        String url = i.getUrl().toString();
        switch (Adres.karar(url, i.getMethod(), i.isForMainFrame(), act.merkez)) {
            case AG:
            case ICERDE:
                return null;
            case SAYFA:
                act.bizim = true;   // onPageStarted gecikebilir; sayfanın ilk köprü çağrıları boşa gitmesin
                try {
                    Map<String, String> h = new HashMap<>();
                    h.put("Content-Security-Policy", Adres.csp(act.merkez));
                    h.put("Cache-Control", "no-store");
                    h.put("X-Content-Type-Options", "nosniff");
                    h.put("Referrer-Policy", "no-referrer");
                    return new WebResourceResponse("text/html", "utf-8", 200, "OK", h, act.getAssets().open("index.html"));
                } catch (IOException e) {
                    return red();
                }
            default:
                return red();
        }
    }

    private static WebResourceResponse red() {
        return new WebResourceResponse("text/plain", "utf-8", 403, "Forbidden", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    }

    @Override
    public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest i) {
        String url = i.getUrl().toString();
        if (i.isForMainFrame() && Adres.sayfaMi(url)) return false;
        if (i.isForMainFrame() && Adres.disarida(url)) act.disAc(url);
        return true;
    }

    @Override
    public void onPageStarted(WebView w, String url, Bitmap b) {
        act.bizim = Adres.sayfaMi(url);
        act.hazir = false;
    }

    @Override
    public void onPageFinished(WebView w, String url) {
        act.hazir = Adres.sayfaMi(url);
        act.sekmeAc();
    }

    /** Geçersiz sertifika reddedilir; tek istisna, kullanıcının parmak izini onayladığı yerel bilgisayardır. */
    @Override
    public void onReceivedSslError(WebView w, SslErrorHandler h, SslError e) {
        act.sertifika(h, e);
    }

    @Override
    public boolean onRenderProcessGone(WebView w, RenderProcessGoneDetail d) {
        act.sayfaCoktu(w);
        return true;
    }
}
