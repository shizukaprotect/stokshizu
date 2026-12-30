package com.shizukaprotect.stokshizu;

import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Otomatik yedeğin gideceği yer: kullanıcının seçtiği klasör ya da tek dosya (Google Drive klasör seçtirmez, dosya seçtirir).
 * Klasörde yalnız bizim adımızla başlayan otomatik yedekler silinir; başka hiçbir dosyaya dokunulmaz.
 */
final class Klasor {
    private static final String YER = "yedekYeri", TUR = "yedekTuru", KALIP = "stokshizu-otomatik-\\d{4}-\\d{2}-\\d{2}( \\(\\d+\\))?\\.(shizu|json)";
    private static final int SAKLA = 14, IZIN = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;

    private Klasor() {
    }

    static Intent sec(boolean dosya) {
        Intent i = dosya
            ? new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, "stokshizu-otomatik.shizu")
            : new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        return i.addFlags(IZIN | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
    }

    static String secildi(Context c, Uri u, boolean dosya) {
        try {
            c.getContentResolver().takePersistableUriPermission(u, IZIN);
        } catch (SecurityException e) {
            return "{\"ok\":false,\"error\":\"Bu yer kalıcı yazma izni vermiyor. Başka bir klasör seçin.\"}";
        }
        String eski = Hatirlatma.kayit(c).getString(YER, "");
        Hatirlatma.kayit(c).edit().putString(YER, u.toString()).putString(TUR, dosya ? "dosya" : "klasor").apply();
        if (!eski.isEmpty() && !eski.equals(u.toString())) izniBirak(c, eski);
        return durum(c);
    }

    static void unut(Context c) {
        String eski = Hatirlatma.kayit(c).getString(YER, "");
        Hatirlatma.kayit(c).edit().remove(YER).remove(TUR).apply();
        if (!eski.isEmpty()) izniBirak(c, eski);
    }

    private static void izniBirak(Context c, String u) {
        try {
            c.getContentResolver().releasePersistableUriPermission(Uri.parse(u), IZIN);
        } catch (SecurityException e) {
            // izin zaten yok
        }
    }

    /** {ok, kind, name}; yer seçilmemişse {ok:false}. */
    static String durum(Context c) {
        String s = Hatirlatma.kayit(c).getString(YER, "");
        try {
            JSONObject o = new JSONObject().put("ok", !s.isEmpty());
            if (!s.isEmpty()) {
                boolean dosya = "dosya".equals(Hatirlatma.kayit(c).getString(TUR, ""));
                o.put("kind", dosya ? "dosya" : "klasor").put("name", ad(c, dosya ? Uri.parse(s) : kok(Uri.parse(s))));
            }
            return o.toString();
        } catch (JSONException e) {
            return "{\"ok\":false}";
        }
    }

    private static Uri kok(Uri agac) {
        return DocumentsContract.buildDocumentUriUsingTree(agac, DocumentsContract.getTreeDocumentId(agac));
    }

    private static String ad(Context c, Uri u) {
        try (Cursor k = c.getContentResolver().query(u, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (k != null && k.moveToFirst() && k.getString(0) != null) return k.getString(0);
        } catch (RuntimeException e) {
            return "";
        }
        return "";
    }

    /** Yazar ve gösterilecek adı döndürür. */
    static String yaz(Context c, File f) throws IOException {
        String s = Hatirlatma.kayit(c).getString(YER, "");
        if (s.isEmpty()) throw new IOException("yedek yeri seçilmemiş");
        ContentResolver r = c.getContentResolver();
        try {
            Uri u = Uri.parse(s);
            if ("dosya".equals(Hatirlatma.kayit(c).getString(TUR, ""))) {
                dok(r, u, "wt", f);
                return ad(c, u);
            }
            // Önce yenisi yazılır, sonra eskiler silinir: yarıda kalırsa önceki yedek durur.
            Uri yeni = DocumentsContract.createDocument(r, kok(u), "application/octet-stream", f.getName());
            if (yeni == null) throw new IOException("klasöre yazılamadı");
            try {
                dok(r, yeni, "w", f);
            } catch (IOException | RuntimeException e) {
                sil(r, yeni);
                throw e;
            }
            seyrelt(r, u, yeni);
            return ad(c, kok(u)) + "/" + f.getName();
        } catch (SecurityException e) {
            throw new IOException("klasörün izni kalkmış; yeniden seçin");
        } catch (RuntimeException e) {
            throw new IOException("klasöre ulaşılamadı; silinmiş ya da taşınmış olabilir");
        }
    }

    private static void dok(ContentResolver r, Uri u, String kip, File f) throws IOException {
        try (OutputStream o = r.openOutputStream(u, kip)) {
            if (o == null) throw new IOException("dosya açılamadı");
            Kopru.kopyala(f, o);
        }
    }

    private static void sil(ContentResolver r, Uri u) {
        try {
            DocumentsContract.deleteDocument(r, u);
        } catch (IOException | RuntimeException e) {
            // silinemeyen eski yedek zararsızdır
        }
    }

    private static void seyrelt(ContentResolver r, Uri agac, Uri yeni) {
        List<String[]> l = new ArrayList<>();
        String yeniNo = DocumentsContract.getDocumentId(yeni);
        Uri cocuk = DocumentsContract.buildChildDocumentsUriUsingTree(agac, DocumentsContract.getTreeDocumentId(agac));
        try (Cursor k = r.query(cocuk, new String[] {DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
            while (k != null && k.moveToNext()) {
                String no = k.getString(0), ad = k.getString(1);
                if (ad != null && ad.matches(KALIP) && !yeniNo.equals(no)) l.add(new String[] {ad, no});
            }
        } catch (RuntimeException e) {
            return;
        }
        Collections.sort(l, (a, b) -> b[0].compareTo(a[0]));
        for (int i = SAKLA - 1; i < l.size(); i++) sil(r, DocumentsContract.buildDocumentUriUsingTree(agac, l.get(i)[1]));
    }
}
