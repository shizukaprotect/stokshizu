package com.shizukaprotect.stokshizu;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import java.util.function.Consumer;

/** Parmak izi, yüz ya da telefonun ekran kilidiyle onay. Kilidin kendisi (PIN) sayfadadır: www/js/kilit.js. */
final class Kilit {
    private Kilit() {
    }

    /** "bio": parmak izi ya da yüz kayıtlı olabilir; "ekran": yalnız ekran kilidi; "yok": telefonda kilit yok. */
    static String durum(Activity a) {
        KeyguardManager k = a.getSystemService(KeyguardManager.class);
        if (k == null || !k.isDeviceSecure()) return "yok";
        if (Build.VERSION.SDK_INT >= 30) return a.getSystemService(BiometricManager.class).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK) == BiometricManager.BIOMETRIC_SUCCESS ? "bio" : "ekran";
        return a.getPackageManager().hasSystemFeature(PackageManager.FEATURE_FINGERPRINT) ? "bio" : "ekran";
    }

    /** Onayı ister. Android 9 ve öncesinde telefonun ekran kilidi sayfası açılır; dönen niyet null değilse çağıran başlatır. */
    @SuppressWarnings("deprecation")
    static Intent sor(Activity a, String baslik, Consumer<Boolean> cb) {
        if (Build.VERSION.SDK_INT < 29) {
            KeyguardManager k = a.getSystemService(KeyguardManager.class);
            Intent i = k == null ? null : k.createConfirmDeviceCredentialIntent(baslik, null);
            if (i == null) cb.accept(false);
            return i;
        }
        BiometricPrompt.Builder b = new BiometricPrompt.Builder(a).setTitle(baslik);
        if (Build.VERSION.SDK_INT >= 30) b.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
        else b.setDeviceCredentialAllowed(true);
        b.build().authenticate(new CancellationSignal(), a.getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
            @Override
            public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) {
                cb.accept(true);
            }

            @Override
            public void onAuthenticationError(int kod, CharSequence m) {
                cb.accept(false);
            }
        });
        return null;
    }
}
