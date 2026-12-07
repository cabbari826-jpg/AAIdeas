package az.studio.lawnseasons;

import android.app.Activity;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;

/** Thin shell: the whole game is a WebGL2 page bundled in assets. */
public class MainActivity extends Activity {
    private WebView web;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            w.getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(36, 51, 28));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);
        s.setDomStorageEnabled(true);   // saves live in localStorage
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.addJavascriptInterface(new Object() {
            @android.webkit.JavascriptInterface public void quit() {
                runOnUiThread(new Runnable() { @Override public void run() { finish(); } });
            }
            /** heat diagnostics: battery temperature (C), charge %, charging, thermal status (-1 if unknown) */
            @android.webkit.JavascriptInterface public String battery() { return batteryJson(); }
            /** the unsafe strips (camera cutout, rounded corners) in physical pixels: {"l","t","r","b"} */
            @android.webkit.JavascriptInterface public String insets() { return "{\"l\":" + cut[0] + ",\"t\":" + cut[1] + ",\"r\":" + cut[2] + ",\"b\":" + cut[3] + "}"; }
            /** a sound file from assets/sfx as base64 (a file:// page cannot fetch assets itself) */
            @android.webkit.JavascriptInterface public String sfx(String name) { return sfxBase64(name); }
            /** writes the heat log to a file and opens the share sheet with it attached */
            @android.webkit.JavascriptInterface public void shareLog(final String csv) {
                runOnUiThread(new Runnable() { @Override public void run() { share(csv); } });
            }
        }, "GameApp");
        if (Build.VERSION.SDK_INT >= 28) web.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override public android.view.WindowInsets onApplyWindowInsets(View v, android.view.WindowInsets in) {
                readCutout(in); return in;
            }
        });
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
        immersive();
    }

    /** physical pixels the HUD must keep clear of on each side: the cutout, and a share of the corner radius */
    private volatile int[] cut = { 0, 0, 0, 0 };
    private void readCutout(android.view.WindowInsets in) {
        int[] c = { 0, 0, 0, 0 };
        android.view.DisplayCutout d = in.getDisplayCutout();
        if (d != null) { c[0] = d.getSafeInsetLeft(); c[1] = d.getSafeInsetTop(); c[2] = d.getSafeInsetRight(); c[3] = d.getSafeInsetBottom(); }
        if (Build.VERSION.SDK_INT >= 31) {
            int r = 0;
            for (int p : new int[] { android.view.RoundedCorner.POSITION_TOP_LEFT, android.view.RoundedCorner.POSITION_TOP_RIGHT }) {
                android.view.RoundedCorner rc = in.getRoundedCorner(p); if (rc != null) r = Math.max(r, rc.getRadius());
            }
            int k = Math.round(r * 0.3f); c[0] = Math.max(c[0], k); c[2] = Math.max(c[2], k);
        }
        boolean changed = c[0] != cut[0] || c[1] != cut[1] || c[2] != cut[2] || c[3] != cut[3];
        cut = c;
        if (changed) web.post(new Runnable() { @Override public void run() { web.evaluateJavascript("window.__insets&&window.__insets()", null); } });
    }

    private String batteryJson() {
        android.content.Intent i = registerReceiver(null, new android.content.IntentFilter(android.content.Intent.ACTION_BATTERY_CHANGED));
        float temp = -1; int level = -1; boolean charging = false; int thermal = -1;
        if (i != null) {
            temp = i.getIntExtra(android.os.BatteryManager.EXTRA_TEMPERATURE, -10) / 10f;
            int l = i.getIntExtra(android.os.BatteryManager.EXTRA_LEVEL, -1), sc = i.getIntExtra(android.os.BatteryManager.EXTRA_SCALE, 100);
            level = l < 0 ? -1 : Math.round(l * 100f / sc);
            charging = i.getIntExtra(android.os.BatteryManager.EXTRA_PLUGGED, 0) != 0;
        }
        if (Build.VERSION.SDK_INT >= 29) {
            android.os.PowerManager pm = (android.os.PowerManager) getSystemService(POWER_SERVICE);
            if (pm != null) thermal = pm.getCurrentThermalStatus();
        }
        return "{\"temp\":" + temp + ",\"level\":" + level + ",\"charging\":" + charging + ",\"thermal\":" + thermal
            + ",\"model\":\"" + (Build.MANUFACTURER + " " + Build.MODEL).replace("\"", "") + "\",\"sdk\":" + Build.VERSION.SDK_INT + "}";
    }

    private String sfxBase64(String name) {
        if (name == null || !name.matches("[A-Za-z]{1,20}")) return "";
        try {
            java.io.InputStream in = getAssets().open("sfx/" + name + ".ogg");
            java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
            byte[] b = new byte[8192]; int n;
            while ((n = in.read(b)) > 0) o.write(b, 0, n);
            in.close();
            return android.util.Base64.encodeToString(o.toByteArray(), android.util.Base64.NO_WRAP);
        } catch (Exception e) { return ""; }
    }

    private void share(String csv) {
        try {
            java.io.FileOutputStream o = new java.io.FileOutputStream(LogProvider.file(this));
            o.write(csv.getBytes("UTF-8")); o.close();
            android.net.Uri u = android.net.Uri.parse("content://" + LogProvider.AUTH + "/" + LogProvider.NAME);
            android.content.Intent s = new android.content.Intent(android.content.Intent.ACTION_SEND);
            s.setType("text/csv"); s.putExtra(android.content.Intent.EXTRA_STREAM, u);
            s.putExtra(android.content.Intent.EXTRA_SUBJECT, "Lawn Seasons heat log");
            s.addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(android.content.Intent.createChooser(s, "Lawn Seasons"));
        } catch (Exception e) { /* nothing to share */ }
    }

    @SuppressWarnings("deprecation")
    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) immersive();
    }

    @Override
    protected void onPause() { web.evaluateJavascript("window.__pause&&window.__pause()", null); super.onPause(); web.onPause(); web.pauseTimers(); }

    /** Back opens/closes the pager menu; on the title screen it leaves the app. */
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.__back?window.__back():false", new android.webkit.ValueCallback<String>() {
            @Override public void onReceiveValue(String v) { if (!"true".equals(v)) finish(); }
        });
    }

    @Override
    protected void onResume() { super.onResume(); web.onResume(); web.resumeTimers(); web.evaluateJavascript("window.__resume&&window.__resume()", null); }

    @Override
    protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
