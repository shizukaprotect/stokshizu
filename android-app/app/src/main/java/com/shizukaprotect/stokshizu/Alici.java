package com.shizukaprotect.stokshizu;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Alarm çalınca bildirimleri gösterir; telefon açılınca, uygulama güncellenince ya da saat değişince alarmı yeniden kurar. */
public class Alici extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        Hatirlatma.calistir(c);
    }
}
