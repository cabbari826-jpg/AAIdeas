package az.studio.lawnseasons;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

/** Serves exactly one read-only file, the heat log, so it can be shared as an attachment. */
public class LogProvider extends ContentProvider {
    static final String AUTH = "az.studio.lawnseasons.log", NAME = "lawnseasons-heat-log.csv";
    static File file(android.content.Context c) { return new File(c.getCacheDir(), NAME); }
    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri u) { return "text/csv"; }
    @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
        return ParcelFileDescriptor.open(file(getContext()), ParcelFileDescriptor.MODE_READ_ONLY);
    }
    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) {
        MatrixCursor c = new MatrixCursor(new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE });
        c.addRow(new Object[] { NAME, file(getContext()).length() });
        return c;
    }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
