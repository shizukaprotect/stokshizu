package com.shizukaprotect.stokshizu;

import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothClass;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import java.io.IOException;
import java.io.OutputStream;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Telefonla eşleştirilmiş Bluetooth fiş yazıcısı (seri port profili). Baytları www/js/yazici.js hazırlar. İzin MainActivity'de sorulur. */
@SuppressLint("MissingPermission")
final class Yazici {
    private static final UUID SERI = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private static final int PARCA = 1024;

    private Yazici() {
    }

    private static BluetoothAdapter bt(Context c) {
        BluetoothManager m = c.getSystemService(BluetoothManager.class);
        return m == null ? null : m.getAdapter();
    }

    /** {ok, list:[{name, id, printer}]} */
    static String liste(Context c) {
        try {
            BluetoothAdapter a = bt(c);
            if (a == null) return hata("Bu telefonda Bluetooth yok.");
            if (!a.isEnabled()) return hata("Bluetooth kapalı. Açıp yeniden deneyin.");
            JSONArray l = new JSONArray();
            for (BluetoothDevice d : a.getBondedDevices()) {
                BluetoothClass k = d.getBluetoothClass();
                l.put(new JSONObject().put("name", d.getName() == null ? d.getAddress() : d.getName()).put("id", d.getAddress())
                    .put("printer", k != null && k.getMajorDeviceClass() == BluetoothClass.Device.Major.IMAGING));
            }
            return new JSONObject().put("ok", true).put("list", l).toString();
        } catch (JSONException | SecurityException e) {
            return hata("Bluetooth izni yok.");
        }
    }

    /** Ana iş parçacığında çağrılmaz; bağlantı birkaç saniye sürebilir. */
    static String bas(Context c, String adres, byte[] veri) {
        if (!BluetoothAdapter.checkBluetoothAddress(adres)) return hata("Yazıcı seçilmemiş.");
        try {
            BluetoothAdapter a = bt(c);
            if (a == null || !a.isEnabled()) return hata("Bluetooth kapalı. Açıp yeniden deneyin.");
            try (BluetoothSocket s = a.getRemoteDevice(adres).createRfcommSocketToServiceRecord(SERI)) {
                s.connect();
                OutputStream o = s.getOutputStream();
                for (int i = 0; i < veri.length; i += PARCA) {
                    o.write(veri, i, Math.min(PARCA, veri.length - i));
                    o.flush();
                    Thread.sleep(20);   // küçük yazıcıların belleği dolmasın
                }
                Thread.sleep(600);      // hemen kapatılırsa son satırlar basılmıyor
            }
            return "{\"ok\":true}";
        } catch (IOException e) {
            return hata("Yazıcıya bağlanılamadı. Açık ve yakında olduğundan emin olun.");
        } catch (SecurityException e) {
            return hata("Bluetooth izni yok.");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return hata("Yazdırma yarıda kaldı.");
        }
    }

    static String hata(String e) {
        return "{\"ok\":false,\"error\":" + JSONObject.quote(e) + "}";
    }
}
