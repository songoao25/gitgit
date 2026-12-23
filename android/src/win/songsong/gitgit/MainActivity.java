package win.songsong.gitgit;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.IntentFilter;
import android.net.ConnectivityManager;
import android.os.Build;
import android.view.WindowInsets;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * gitgit Android shell: a fullscreen WebView over https://gitgit.songsong.win.
 * Same-host navigation (including the GitHub OAuth round-trip back to
 * /api/auth/callback) stays in-app so the session cookie persists;
 * external links (GitHub repos, mirror sites) open in the browser.
 */
public class MainActivity extends Activity {
    private static final String HOME = "https://gitgit.songsong.win/";
    private static final String HOST = "gitgit.songsong.win";
    /* v252 CN direct: main host unreachable -> mirror entry, same
       deployment/functions; device-code login works on either. */
    private static final String MIRROR = "https://gitgit.pages.dev/";
    private static final String MIRROR_HOST = "gitgit.pages.dev";
    private boolean mirrorTried = false;
    private WebView web;
    /* v268 auto-update sync: check on launch AND on return to
       foreground (throttled), so a long-lived process still learns
       about new releases; one dialog per version per session. */
    private long lastUpdateCheckMs = 0;
    private boolean updateCheckRunning = false;
    private boolean updateDialogOpen = false;
    private int updateDismissedCode = 0;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#010409"));
        setContentView(web);
        // Android 15 (API35) enforces edge-to-edge; pad WebView by system
        // insets on API30+ so top bar never hides under status/nav bars.
        if (Build.VERSION.SDK_INT >= 30) {
            web.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars());
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return insets;
            });
        }

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadWithOverviewMode(false); /* v230 responsive viewport, no overview zoom */
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setTextZoom(100);
        web.setLayerType(View.LAYER_TYPE_HARDWARE, null); /* v210 */
        s.setOffscreenPreRaster(true);
        s.setUserAgentString(s.getUserAgentString() + " gitgit-android");

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(web, true);

        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri url = req.getUrl();
                String scheme = url.getScheme();
                if ("https".equals(scheme) || "http".equals(scheme)) {
                    String host = url.getHost();
                    // Stay in-app for gitgit itself and the GitHub OAuth pages
                    // (login redirect + authorize), so cookies/session survive.
                    if (HOST.equals(host) || MIRROR_HOST.equals(host) || "github.com".equals(host)
                            || (host != null && host.endsWith(".github.com"))) {
                        return false;
                    }
                    openExternal(url);
                    return true;
                }
                openExternal(url);
                return true;
            }

            @Override
            public void onReceivedError(WebView view,
                    android.webkit.WebResourceRequest req,
                    android.webkit.WebResourceError err) {
                super.onReceivedError(view, req, err);
                if (req.isForMainFrame() && !mirrorTried
                        && HOST.equals(req.getUrl().getHost())) {
                    mirrorTried = true;
                    view.loadUrl(MIRROR);
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                // v238: persist cookies (OAuth state/session) to disk
                // immediately; flush only in onPause lost the session
                // when the process was killed right after login.
                CookieManager.getInstance().flush();
            }
        });

        String start = intentUrl(getIntent());
        web.loadUrl(start != null ? start : HOME);
        checkUpdate();
    }

    // Auto-update: site app-version.json is single source, bumped same
    // batch as web+APK. Newer versionCode -> dialog -> DownloadManager
    // -> system installer (REQUEST_INSTALL_PACKAGES, user confirms).
    // v268: launch + foreground checks, mirror fallback, no-cache,
    // apk URL pinned to our own download path, no repeat nagging.
    private void checkUpdate() {
        long now = System.currentTimeMillis();
        if (updateCheckRunning || updateDialogOpen) return;
        if (lastUpdateCheckMs != 0 && now - lastUpdateCheckMs < 30L * 60L * 1000L) return;
        lastUpdateCheckMs = now;
        updateCheckRunning = true;
        new Thread(() -> {
            try {
                JSONObject j = fetchVersionJson(HOME);
                if (j == null) j = fetchVersionJson(MIRROR);
                if (j == null) return;
                int remote = j.getInt("versionCode");
                int local = getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
                String apk = j.optString("apk", "");
                String name = j.optString("versionName", "");
                if (remote <= local || remote == updateDismissedCode) return;
                if (!isOwnApkUrl(apk, name)) return;
                String notes = j.optString("notes", "");
                runOnUiThread(() -> {
                    if (isFinishing() || updateDialogOpen) return;
                    updateDialogOpen = true;
                    new AlertDialog.Builder(this)
                        .setTitle("gitgit 有新版 " + name)
                        .setMessage(notes)
                        .setPositiveButton("更新", (d, w) -> {
                            updateDialogOpen = false;
                            downloadUpdate(apk, name);
                        })
                        .setNegativeButton("稍后", (d, w) -> {
                            updateDialogOpen = false;
                            updateDismissedCode = remote;
                        })
                        .setOnCancelListener(d -> {
                            updateDialogOpen = false;
                            updateDismissedCode = remote;
                        })
                        .show();
                });
            } catch (Exception ignored) { /* offline: silent, web still works */ }
            finally { updateCheckRunning = false; }
        }).start();
    }
    private JSONObject fetchVersionJson(String base) {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(
                base + "app-version.json?t=" + System.currentTimeMillis()).openConnection();
            c.setConnectTimeout(5000); c.setReadTimeout(5000);
            c.setUseCaches(false);
            c.setRequestProperty("Cache-Control", "no-cache");
            if (c.getResponseCode() != 200) return null;
            BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream()));
            StringBuilder sb = new StringBuilder(); String line;
            while ((line = r.readLine()) != null) sb.append(line);
            return new JSONObject(sb.toString());
        } catch (Exception e) { return null; }
    }
    private boolean isOwnApkUrl(String apk, String versionName) {
        try {
            Uri u = Uri.parse(apk);
            return "https".equals(u.getScheme())
                && (HOST.equals(u.getHost()) || MIRROR_HOST.equals(u.getHost()))
                && ("/download/gitgit-" + versionName + ".apk").equals(u.getPath());
        } catch (Exception e) { return false; }
    }
    private void downloadUpdate(String apk, String versionName) {
        DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
        long id = dm.enqueue(new DownloadManager.Request(Uri.parse(apk))
            .setTitle("gitgit " + versionName)
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            .setDestinationInExternalPublicDir(android.os.Environment.DIRECTORY_DOWNLOADS,
                "gitgit-" + versionName + ".apk"));
        registerReceiver(new BroadcastReceiver() {
            @Override public void onReceive(Context ctx, Intent i) {
                if (i.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1) != id) return;
                try { unregisterReceiver(this); } catch (Exception ignored) {}
                Uri uri = dm.getUriForDownloadedFile(id);
                if (uri == null) return;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW)
                        .setDataAndType(uri, "application/vnd.android.package-archive")
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK));
                } catch (Exception ignored) { /* installer unavailable: file stays in Downloads */ }
            }
        }, new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE),
           Build.VERSION.SDK_INT >= 33 ? Context.RECEIVER_NOT_EXPORTED : 0);
    }
    private void openExternal(Uri url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, url));
        } catch (Exception ignored) {
            // No handler installed; stay in the app instead of crashing.
        }
    }

    private String intentUrl(Intent intent) {
        if (intent == null) return null;
        Uri data = intent.getData();
        if (data != null && HOST.equals(data.getHost())) return data.toString();
        return null;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String url = intentUrl(intent);
        if (url != null && web != null) web.loadUrl(url);
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
        if (web != null) web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        checkUpdate(); /* v268 foreground re-check, throttled inside */
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
