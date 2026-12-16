package io.github.linhui0813byte.gymcoach;

import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import java.io.*;
import java.util.UUID;

/** Only the last verified file, under a fresh URI per handoff. No directory mapping. */
public final class UpdateProvider extends ContentProvider {
    static final String MIME = "application/vnd.android.package-archive";

    private static File directory(Context context) {
        return new File(context.getCacheDir(), "installer");
    }

    static Uri share(Context context, File verified) throws IOException {
        File dir = directory(context);
        if (!dir.isDirectory() && !dir.mkdir()) throw new IOException();
        File[] old = dir.listFiles();
        if (old == null) throw new IOException();
        for (File file : old) if (!file.delete()) throw new IOException();
        String name = UUID.randomUUID() + ".apk";
        if (!verified.renameTo(new File(dir, name))) throw new IOException();
        return new Uri.Builder().scheme("content").authority(context.getPackageName() + ".updates")
                .appendPath(name).build();
    }

    private static File resolve(Context context, Uri uri) throws FileNotFoundException {
        if (!"content".equals(uri.getScheme()) || !(context.getPackageName() + ".updates").equals(uri.getAuthority())
                || uri.getQuery() != null || uri.getFragment() != null
                || !uri.getEncodedPath().matches("/[0-9a-f-]{36}\\.apk")) throw new FileNotFoundException();
        File file = new File(directory(context), uri.getLastPathSegment());
        if (!file.isFile()) throw new FileNotFoundException();
        return file;
    }

    static void release(Context context, Uri uri) {
        context.revokeUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try { resolve(context, uri).delete(); } catch (FileNotFoundException ignored) {}
    }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (!"r".equals(mode)) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(resolve(getContext(), uri), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri uri) { return MIME; }
    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String order) { return null; }
    @Override public Uri insert(Uri u, ContentValues v) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri u, String s, String[] a) { throw new UnsupportedOperationException(); }
}
