package com.shizukaprotect.stokshizu;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.util.Iterator;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Hatırlatma listesi telefonda saklanır. Aynı anda tek alarm kuruludur (sıradaki); çalınca zamanı gelenler gösterilir,
 * bir sonraki kurulur. Alarm kesin saatli değildir: pil koruması bildirimi birkaç dakika, bazen daha çok geciktirebilir.
 */
final class Hatirlatma {
    private static final String KANAL = "hatirlatma";
    private static final long GUN = 24 * 3600_000L;
    private static final int EN_COK = 500;

    private Hatirlatma() {}

    static SharedPreferences kayit(Context c) {
        return c.getSharedPreferences("stokshizu", Context.MODE_PRIVATE);
    }

    /** Listeyi değiştirir. Bozuk girdi listeyi silmez. */
    static synchronized void degistir(Context c, String json) {
        try {
            JSONArray g = new JSONArray(json), y = new JSONArray();
            for (int i = 0; i < g.length() && y.length() < EN_COK; i++) {
                JSONObject o = g.optJSONObject(i);
                if (o == null || o.optLong("ts") <= 0 || o.optString("title").isEmpty()) continue;
                y.put(new JSONObject().put("id", kisa(o.optString("id"), 80)).put("ts", o.optLong("ts"))
                    .put("title", kisa(o.optString("title"), 120)).put("body", kisa(o.optString("body"), 400)).put("tab", kisa(o.optString("tab"), 20)));
            }
            kayit(c).edit().putString("hatirlatmalar", y.toString()).apply();
        } catch (JSONException e) {
            return;
        }
        calistir(c);
    }

    private static String kisa(String s, int n) {
        return s.length() > n ? s.substring(0, n) : s;
    }

    /** Zamanı gelmiş (en çok bir gün gecikmiş) ve gösterilmemiş olanları gösterir, sıradaki alarmı kurar. */
    static synchronized void calistir(Context c) {
        long simdi = System.currentTimeMillis(), sonraki = Long.MAX_VALUE;
        try {
            JSONArray l = new JSONArray(kayit(c).getString("hatirlatmalar", "[]"));
            JSONObject bitti = new JSONObject(kayit(c).getString("gosterilen", "{}"));
            for (int i = 0; i < l.length(); i++) {
                JSONObject o = l.getJSONObject(i);
                long ts = o.getLong("ts");
                if (ts > simdi) {
                    sonraki = Math.min(sonraki, ts);
                    continue;
                }
                String anahtar = o.getString("id") + "@" + ts;
                if (ts < simdi - GUN || bitti.has(anahtar) || !izinli(c)) continue;
                goster(c, o);
                bitti.put(anahtar, ts);
            }
            for (Iterator<String> k = bitti.keys(); k.hasNext();) if (bitti.optLong(k.next()) < simdi - 2 * GUN) k.remove();
            kayit(c).edit().putString("gosterilen", bitti.toString()).apply();
        } catch (JSONException e) {
            // Kayıt okunamadı: uygulama açılınca liste yeniden yazılır.
        }
        AlarmManager am = c.getSystemService(AlarmManager.class);
        PendingIntent pi = PendingIntent.getBroadcast(c, 1, new Intent(c, Alici.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.cancel(pi);
        if (sonraki != Long.MAX_VALUE) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, sonraki, pi);
    }

    static boolean izinli(Context c) {
        return c.getSystemService(NotificationManager.class).areNotificationsEnabled();
    }

    private static void goster(Context c, JSONObject o) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(KANAL, "Hatırlatmalar", NotificationManager.IMPORTANCE_DEFAULT));
        int no = o.optString("id").hashCode();
        Intent i = new Intent(c, MainActivity.class).putExtra(MainActivity.SEKME, o.optString("tab")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent pi = PendingIntent.getActivity(c, no, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        // Müşteri adı ve tutar kilit ekranında görünmez (telefonun kilit ekranı ayarına göre).
        Notification gizli = new Notification.Builder(c, KANAL).setSmallIcon(R.drawable.ic_bildirim).setContentTitle("StokShizu").setContentText("Yeni hatırlatma").build();
        String metin = o.optString("body");
        nm.notify(no, new Notification.Builder(c, KANAL)
            .setSmallIcon(R.drawable.ic_bildirim).setColor(c.getColor(R.color.lila))
            .setContentTitle(o.optString("title")).setContentText(metin).setStyle(new Notification.BigTextStyle().bigText(metin))
            .setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(gizli)
            .setContentIntent(pi).setAutoCancel(true).build());
    }
}
