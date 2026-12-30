package com.shizukaprotect.stokshizu;

import android.net.Uri;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;

/** Sayfanın dosya seçme ve kamera istekleri. */
final class Pencere extends WebChromeClient {
    private final MainActivity act;

    Pencere(MainActivity act) {
        this.act = act;
    }

    @Override
    public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> cb, FileChooserParams p) {
        act.dosyaSec(cb, p);
        return true;
    }

    @Override
    public void onPermissionRequest(PermissionRequest r) {
        String[] k = r.getResources();
        boolean kamera = k.length == 1 && PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(k[0]);
        if (kamera && act.bizim && Adres.bizimKok(r.getOrigin().toString())) act.kameraIstegi(r);
        else r.deny();
    }

    @Override
    public void onPermissionRequestCanceled(PermissionRequest r) {
        act.kameraIstegiBitti(r);
    }
}
