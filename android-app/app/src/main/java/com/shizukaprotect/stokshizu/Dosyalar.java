package com.shizukaprotect.stokshizu;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.util.List;
import java.util.UUID;

/**
 * Geçici dosyaları başka uygulamaya tek tek ve izinle açar (androidx FileProvider'ın bu iş için yeten küçük karşılığı).
 * cache/paylas/[no]/[ad]: paylaşılan dosya, yalnız okunur. cache/foto/[no]/[ad]: kameranın yazacağı fotoğraf.
 */
public class Dosyalar extends ContentProvider {
    static final String PAYLAS = "paylas", FOTO = "foto";
    private static final long OMUR = 24 * 3600_000L;

    static String yeniNo() {
        return UUID.randomUUID().toString().replace("-", "");
    }

    static File yeni(Context c, String tur, String no, String ad) throws IOException {
        File d = new File(new File(c.getCacheDir(), tur), no);
        if (!d.isDirectory() && !d.mkdirs()) throw new IOException("klasör açılamadı");
        return new File(d, ad);
    }

    static Uri uri(Context c, File f) {
        File no = f.getParentFile();
        return new Uri.Builder().scheme("content").authority(c.getPackageName() + ".dosya")
            .appendPath(no.getParentFile().getName()).appendPath(no.getName()).appendPath(f.getName()).build();
    }

    static void sil(File f) {
        f.delete();
        File d = f.getParentFile();
        if (d != null) d.delete();
    }

    /** Bir günden eski geçici dosyaları siler. */
    static void temizle(Context c) {
        long sinir = System.currentTimeMillis() - OMUR;
        for (String tur : new String[] {PAYLAS, FOTO}) {
            File[] l = new File(c.getCacheDir(), tur).listFiles();
            if (l == null) continue;
            for (File d : l) {
                if (d.lastModified() > sinir) continue;
                File[] ic = d.listFiles();
                if (ic != null) for (File f : ic) f.delete();
                d.delete();
            }
        }
    }

    private File bul(Uri u) throws FileNotFoundException {
        List<String> p = u.getPathSegments();
        if (p.size() != 3 || !(p.get(0).equals(PAYLAS) || p.get(0).equals(FOTO)) || !p.get(1).matches("[0-9a-f]{32}")) throw new FileNotFoundException();
        String ad = p.get(2);
        if (ad.contains("/") || ad.contains("\\") || ad.startsWith(".")) throw new FileNotFoundException();
        File f = new File(new File(new File(getContext().getCacheDir(), p.get(0)), p.get(1)), ad);
        if (!f.isFile()) throw new FileNotFoundException();
        return f;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri u, String mod) throws FileNotFoundException {
        File f = bul(u);
        if (!"r".equals(mod) && !u.getPathSegments().get(0).equals(FOTO)) throw new FileNotFoundException("salt okunur");
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.parseMode(mod));
    }

    @Override
    public Cursor query(Uri u, String[] alan, String s, String[] a, String o) {
        File f;
        try {
            f = bul(u);
        } catch (FileNotFoundException e) {
            return null;
        }
        if (alan == null) alan = new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor c = new MatrixCursor(alan, 1);
        Object[] r = new Object[alan.length];
        for (int i = 0; i < alan.length; i++) {
            if (OpenableColumns.DISPLAY_NAME.equals(alan[i])) r[i] = f.getName();
            else if (OpenableColumns.SIZE.equals(alan[i])) r[i] = f.length();
        }
        c.addRow(r);
        return c;
    }

    @Override
    public String getType(Uri u) {
        String ad = u.getLastPathSegment();
        return ad == null ? "application/octet-stream" : tur(ad);
    }

    static String tur(String ad) {
        int i = ad.lastIndexOf('.');
        String m = i < 0 ? null : android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(ad.substring(i + 1).toLowerCase(java.util.Locale.ROOT));
        return m == null ? "application/octet-stream" : m;
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public Uri insert(Uri u, ContentValues v) {
        throw new UnsupportedOperationException();
    }

    @Override
    public int delete(Uri u, String s, String[] a) {
        throw new UnsupportedOperationException();
    }

    @Override
    public int update(Uri u, ContentValues v, String s, String[] a) {
        throw new UnsupportedOperationException();
    }
}
