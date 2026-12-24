package win.songsong.gitgit;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.res.Configuration;
import android.database.Cursor;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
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
 *
 * v270 stable/sustainable shell: the shell must never be the reason the
 * product breaks on a device we have not seen. Renderer death recovers,
 * process death restores, fold/split/font-scale changes do not reset
 * the page, target=_blank and downloads actually work, a dead network
 * shows a retry surface instead of a black screen, the system bars
 * follow the web theme, and auto-update checks the install permission
 * instead of failing silently.
 */
public class MainActivity extends Activity {
    private static final String HOME = "https://gitgit.songsong.win/";
    private static final String HOST = "gitgit.songsong.win";
    /* v252 CN direct: main host unreachable -> mirror entry, same
       deployment/functions; device-code login works on either. */
    private static final String MIRROR = "https://gitgit.pages.dev/";
    private static final String MIRROR_HOST = "gitgit.pages.dev";
    private static final int REQ_FILE_CHOOSER = 7001;
    private boolean mirrorTried = false;
    private volatile boolean resumed = false;
    private FrameLayout root;
    private LinearLayout errorOverlay;
    private TextView errorText;
    private WebView web;
    private String lastUrl = HOME;
    private ValueCallback<Uri[]> fileCallback;
    private ConnectivityManager.NetworkCallback netCallback;
    /* v268 auto-update sync: check on launch AND on return to
       foreground (throttled), so a long-lived process still learns
       about new releases; one dialog per version per session. */
    private long lastUpdateCheckMs = 0;
    private boolean updateCheckRunning = false;
    private boolean updateDialogOpen = false;
    private int updateDismissedCode = 0;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#010409"));
        setContentView(root);
        /* v269 virtual-nav adaptation (user screenshot: topbar under the
           status bar, share label under the 3-button nav bar): padding
           set on a WebView is IGNORED by its renderer, so the old
           web.setPadding(insets) never moved the page. Insets must pad
           a plain root container AROUND the WebView. Explicit
           decorFits=false on API30+ (API35 enforces it anyway) makes
           insets deterministic on every version instead of depending
           on the OS default; gesture-nav devices report a small bottom
           inset, 3-button devices the full nav-bar height, both are
           honoured the same way. displayCutout joins systemBars so a
           side notch in landscape cannot cover content, and ime joins
           so the comment box is never under the keyboard. API26-29
           keeps decor-fits (content already inside the bars). */
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets bars = insets.getInsets(
                        WindowInsets.Type.systemBars()
                                | WindowInsets.Type.displayCutout()
                                | WindowInsets.Type.ime());
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsets.CONSUMED;
            });
            root.requestApplyInsets();
        }
        buildErrorOverlay();
        web = createWebView();
        root.addView(web, 0, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));
        registerNetworkCallback();
        registerBackCallback();
        /* v270: process death / system reclaim restores the page the
           user was on instead of dumping them back at the first card.
           A fresh deep link still wins over the restored state. */
        String start = intentUrl(getIntent());
        if (start != null) {
            web.loadUrl(start);
        } else if (savedInstanceState == null || web.restoreState(savedInstanceState) == null) {
            String origin = getSharedPreferences("gitgit", MODE_PRIVATE)
                    .getString("origin", HOME);
            if (MIRROR.equals(origin)) mirrorTried = true;
            web.loadUrl(origin);
        }
        checkWebViewKernel();
        checkUpdate();
    }

    @SuppressLint("SetJavaScriptEnabled")
    private WebView createWebView() {
        WebView w = new WebView(this);
        w.setBackgroundColor(Color.parseColor("#010409"));
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadWithOverviewMode(false); /* v230 responsive viewport, no overview zoom */
        s.setUseWideViewPort(true);
        /* v270: pinch zoom back on (accessibility; the feed layout is
           fixed-height budgeted, zoom is the low-vision escape hatch),
           built-in controls stay hidden. Text zoom follows the system
           font scale, capped so the card budget cannot clip. */
        s.setSupportZoom(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        applyTextZoom(s);
        w.setLayerType(View.LAYER_TYPE_HARDWARE, null); /* v210 */
        s.setOffscreenPreRaster(true);
        /* v270 hardening defaults, explicit so an OEM WebView default
           change cannot silently widen the surface. */
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (Build.VERSION.SDK_INT >= 26) s.setSafeBrowsingEnabled(true);
        String ua = s.getUserAgentString();
        if (!ua.contains("gitgit-android")) s.setUserAgentString(ua + " gitgit-android");
        /* v270 theme bridge: the web side reports its resolved theme so
           the status/nav bars and root padding area match instead of
           staying black around a light page. */
        w.addJavascriptInterface(new Object() {
            @JavascriptInterface
            public void setTheme(final boolean dark) {
                runOnUiThread(() -> applyShellTheme(dark));
            }
            /* v270: poster save. Blob downloads never land in a
               WebView; the page hands us the PNG and we write it to
               Pictures/gitgit, returning the truth to the toast. */
            @JavascriptInterface
            public boolean saveImage(String dataUrl, String name) {
                try {
                    String b64 = dataUrl.substring(dataUrl.indexOf(',') + 1);
                    byte[] bytes = android.util.Base64.decode(b64, android.util.Base64.DEFAULT);
                    String safe = name.replaceAll("[^A-Za-z0-9._-]", "_");
                    if (Build.VERSION.SDK_INT >= 29) {
                        android.content.ContentValues cv = new android.content.ContentValues();
                        cv.put(android.provider.MediaStore.Images.Media.DISPLAY_NAME, safe);
                        cv.put(android.provider.MediaStore.Images.Media.MIME_TYPE, "image/png");
                        cv.put(android.provider.MediaStore.Images.Media.RELATIVE_PATH,
                                "Pictures/gitgit");
                        Uri uri = getContentResolver().insert(
                                android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cv);
                        if (uri == null) return false;
                        try (java.io.OutputStream os = getContentResolver().openOutputStream(uri)) {
                            if (os == null) return false;
                            os.write(bytes);
                        }
                        return true;
                    }
                    java.io.File dir = new java.io.File(
                            android.os.Environment.getExternalStoragePublicDirectory(
                                    android.os.Environment.DIRECTORY_PICTURES), "gitgit");
                    if (!dir.exists() && !dir.mkdirs()) return false;
                    java.io.File out = new java.io.File(dir, safe);
                    try (java.io.FileOutputStream fos = new java.io.FileOutputStream(out)) {
                        fos.write(bytes);
                    }
                    android.media.MediaScannerConnection.scanFile(
                            MainActivity.this, new String[]{out.getAbsolutePath()}, null, null);
                    return true;
                } catch (Exception e) { return false; }
            }
        }, "GitgitAndroid");

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(w, false); /* v270 OAuth is top-level */

        w.setWebChromeClient(new WebChromeClient() {
            /* v270: target=_blank / window.open used to do nothing at
               all in the shell (23 call sites in app.js). Route the
               new window's first navigation through the same policy
               as a normal click, then close the temp window. */
            @Override
            public boolean onCreateWindow(WebView view, boolean isDialog,
                    boolean isUserGesture, android.os.Message resultMsg) {
                WebView temp = new WebView(MainActivity.this);
                temp.setWebViewClient(new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                        routeUrl(req.getUrl(), false);
                        temp.destroy();
                        return true;
                    }
                });
                WebView.WebViewTransport transport =
                        (WebView.WebViewTransport) resultMsg.obj;
                transport.setWebView(temp);
                resultMsg.sendToTarget();
                return true;
            }

            /* v270: file inputs (avatar/feedback uploads) need a real
               chooser; without this the tap is dead. */
            @Override
            public boolean onShowFileChooser(WebView view,
                    ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), REQ_FILE_CHOOSER);
                    return true;
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
            }
        });
        w.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return routeUrl(req.getUrl(), false);
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                if (url != null && url.startsWith("https://")) lastUrl = url;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req,
                    WebResourceError err) {
                super.onReceivedError(view, req, err);
                if (!req.isForMainFrame()) return;
                if (err.getErrorCode() == WebViewClient.ERROR_HOST_LOOKUP
                        || err.getErrorCode() == WebViewClient.ERROR_CONNECT
                        || err.getErrorCode() == WebViewClient.ERROR_TIMEOUT
                        || err.getErrorCode() == WebViewClient.ERROR_IO) {
                    if (!mirrorTried && HOST.equals(req.getUrl().getHost())) {
                        mirrorTried = true;
                        view.loadUrl(mirrorUrl(req.getUrl()));
                        return;
                    }
                }
                if (err.getErrorCode() != WebViewClient.ERROR_UNKNOWN) {
                    showError("打不开 gitgit，检查一下网络再重试。");
                }
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest req,
                    WebResourceResponse resp) {
                super.onReceivedHttpError(view, req, resp);
                /* Only the entry document: a 5xx there is a dead shell,
                   subresource/API failures are the page's own business. */
                if (req.isForMainFrame() && resp.getStatusCode() >= 502
                        && (HOST.equals(req.getUrl().getHost())
                            || MIRROR_HOST.equals(req.getUrl().getHost()))) {
                    if (!mirrorTried && HOST.equals(req.getUrl().getHost())) {
                        mirrorTried = true;
                        view.loadUrl(mirrorUrl(req.getUrl()));
                    } else {
                        showError("服务器暂时没响应，过一会儿再重试。");
                    }
                }
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler,
                    android.net.http.SslError error) {
                handler.cancel(); /* never proceed past a bad cert */
                if (error.getUrl() != null && error.getUrl().startsWith("https://")) {
                    showError("连接不安全，已停止打开。换个网络再试。");
                }
            }

            /* v270: a crashed/OOM-killed renderer used to take the
               whole app down with it. Recreate the WebView and reload
               where the user was; cookies/storage survive. */
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                String resume = lastUrl;
                root.removeView(view);
                view.destroy();
                web = createWebView();
                root.addView(web, 0, new FrameLayout.LayoutParams(
                        FrameLayout.LayoutParams.MATCH_PARENT,
                        FrameLayout.LayoutParams.MATCH_PARENT));
                web.loadUrl(resume != null ? resume : HOME);
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                hideError();
                /* v270: native insets already pad the root; pin the CSS
                   safe vars to 0 so a WebView that also reports cutout
                   env() cannot double the padding. Remember the origin
                   that worked so mirror users keep their login. */
                if (url != null && (url.startsWith(HOME) || url.startsWith(MIRROR))) {
                    view.evaluateJavascript(
                        "document.documentElement.style.setProperty('--safe-top','0px');" +
                        "document.documentElement.style.setProperty('--safe-bottom','0px');" +
                        "document.documentElement.style.setProperty('--safe-left','0px');" +
                        "document.documentElement.style.setProperty('--safe-right','0px')", null);
                    getSharedPreferences("gitgit", MODE_PRIVATE).edit()
                        .putString("origin", url.startsWith(MIRROR) ? MIRROR : HOME).apply();
                }
                // v238: persist cookies (OAuth state/session) to disk
                // immediately; flush only in onPause lost the session
                // when the process was killed right after login.
                CookieManager.getInstance().flush();
            }
        });
        /* v270: downloads (APK, exports) used to be dead taps. */
        w.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
            try {
                Uri uri = Uri.parse(url);
                if (!"https".equals(uri.getScheme())) return;
                String name = URLUtil.guessFileName(url, contentDisposition, mimeType);
                DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                dm.enqueue(new DownloadManager.Request(uri)
                    .setTitle(name)
                    .setNotificationVisibility(
                        DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    .setDestinationInExternalPublicDir(
                        android.os.Environment.DIRECTORY_DOWNLOADS, name));
                Toast.makeText(this, "开始下载 " + name, Toast.LENGTH_SHORT).show();
            } catch (Exception ignored) { /* no download manager: stay put */ }
        });
        return w;
    }

    /* One routing policy for clicks, new windows and deep links. */
    private boolean routeUrl(Uri url, boolean fromMain) {
        String scheme = url.getScheme();
        if ("https".equals(scheme) || "http".equals(scheme)) {
            String host = url.getHost();
            // Stay in-app for gitgit itself and the GitHub OAuth pages
            // (login redirect + authorize), so cookies/session survive.
            /* v270: github.com stays in-shell ONLY for the OAuth
               round-trip; repo/README/notification links open in the
               real browser instead of trapping the user in a
               chrome-less GitHub with no address bar. */
            String path = url.getPath() == null ? "" : url.getPath();
            boolean githubAuth = "github.com".equals(host)
                    && (path.startsWith("/login") || path.startsWith("/session"));
            if (HOST.equals(host) || MIRROR_HOST.equals(host) || githubAuth) {
                if (fromMain) return false; /* let the WebView load it natively */
                if (web != null) web.loadUrl(url.toString());
                return true;
            }
            openExternal(url);
            return true;
        }
        /* v270 scheme whitelist: tel/mailto/etc. hand off, everything
           else (file/content/javascript/data/blob/intent) is dropped
           instead of being fired at the system as an intent. */
        if ("tel".equals(scheme) || "mailto".equals(scheme) || "sms".equals(scheme)
                || "market".equals(scheme)) {
            openExternal(url);
        }
        return true;
    }

    private String mirrorUrl(Uri from) {
        StringBuilder b = new StringBuilder(MIRROR.substring(0, MIRROR.length() - 1));
        if (from.getPath() != null) b.append(from.getPath());
        if (from.getQuery() != null) b.append('?').append(from.getQuery());
        return b.toString();
    }

    private void applyTextZoom(WebSettings s) {
        float scale = getResources().getConfiguration().fontScale;
        int zoom = Math.round(Math.max(0.85f, Math.min(1.10f, scale)) * 100);
        s.setTextZoom(zoom);
    }

    private void applyShellTheme(boolean dark) {
        int bg = Color.parseColor(dark ? "#010409" : "#ffffff");
        root.setBackgroundColor(bg);
        if (web != null) web.setBackgroundColor(bg);
        getWindow().setStatusBarColor(bg);
        getWindow().setNavigationBarColor(bg);
        if (Build.VERSION.SDK_INT >= 30) {
            int mask = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                    | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            getWindow().getInsetsController().setSystemBarsAppearance(dark ? 0 : mask, mask);
        } else if (Build.VERSION.SDK_INT >= 26) {
            int flags = getWindow().getDecorView().getSystemUiVisibility();
            if (dark) flags &= ~(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                    | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
            else flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                    | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            getWindow().getDecorView().setSystemUiVisibility(flags);
        }
    }

    private void buildErrorOverlay() {
        errorOverlay = new LinearLayout(this);
        errorOverlay.setOrientation(LinearLayout.VERTICAL);
        errorOverlay.setGravity(Gravity.CENTER);
        errorOverlay.setPadding(64, 64, 64, 64);
        errorOverlay.setBackgroundColor(Color.parseColor("#010409"));
        errorOverlay.setVisibility(View.GONE);
        TextView title = new TextView(this);
        title.setText("gitgit");
        title.setTextColor(Color.WHITE);
        title.setTextSize(28);
        title.setGravity(Gravity.CENTER);
        errorText = new TextView(this);
        errorText.setTextColor(Color.parseColor("#c9d1d9"));
        errorText.setTextSize(16);
        errorText.setGravity(Gravity.CENTER);
        errorText.setPadding(0, 32, 0, 48);
        Button retry = new Button(this);
        retry.setText("重试");
        retry.setOnClickListener(v -> {
            hideError();
            mirrorTried = false;
            if (web != null) web.loadUrl(lastUrl != null ? lastUrl : HOME);
        });
        errorOverlay.addView(title);
        errorOverlay.addView(errorText);
        errorOverlay.addView(retry);
        root.addView(errorOverlay, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));
    }

    private void showError(String message) {
        runOnUiThread(() -> {
            errorText.setText(message);
            errorOverlay.setVisibility(View.VISIBLE);
            errorOverlay.bringToFront();
        });
    }

    private void hideError() {
        if (errorOverlay != null) errorOverlay.setVisibility(View.GONE);
    }

    /* v270: when connectivity returns while the error surface is up,
       retry by itself instead of waiting for the user to notice. */
    private void registerNetworkCallback() {
        try {
            ConnectivityManager cm =
                    (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            netCallback = new ConnectivityManager.NetworkCallback() {
                @Override public void onAvailable(Network network) {
                    runOnUiThread(() -> {
                        if (errorOverlay != null
                                && errorOverlay.getVisibility() == View.VISIBLE
                                && web != null) {
                            hideError();
                            mirrorTried = false;
                            web.loadUrl(lastUrl != null ? lastUrl : HOME);
                        }
                    });
                }
            };
            cm.registerDefaultNetworkCallback(netCallback);
        } catch (Exception ignored) { /* manual retry still works */ }
    }

    /* v270: predictive back (Android 13+) through the dispatcher;
       onBackPressed below stays as the pre-33 path. */
    private void registerBackCallback() {
        if (Build.VERSION.SDK_INT < 33) return;
        getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                () -> {
                    if (web != null && web.canGoBack()) web.goBack();
                    else finish();
                });
    }

    /* v270: minSdk 26 is not the real floor — the site needs a
       Chromium ~111 WebView (color-mix/:has/container). Old/frozen
       kernels get a plain-language prompt instead of a collapsed
       page; the vh fallbacks keep it usable meanwhile. */
    private void checkWebViewKernel() {
        try {
            android.content.pm.PackageInfo pkg = WebView.getCurrentWebViewPackage();
            if (pkg == null || pkg.versionName == null) return;
            int major = Integer.parseInt(pkg.versionName.split("\\.")[0]);
            if (major >= 111) return;
            new AlertDialog.Builder(this)
                .setTitle("浏览器内核太旧")
                .setMessage("这台手机的 Android System WebView 是 " + pkg.versionName
                        + "，gitgit 需要 111 以上才能完整显示。更新它，或用浏览器打开 gitgit.songsong.win。")
                .setPositiveButton("去更新", (d, w) -> openExternal(Uri.parse(
                        "market://details?id=com.google.android.webview")))
                .setNegativeButton("先这样用", null)
                .show();
        } catch (Exception ignored) { /* unknown kernel: degraded, not blocked */ }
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
                int local = localVersionCode();
                String apk = j.optString("apk", "");
                String name = j.optString("versionName", "");
                if (remote <= local || remote == updateDismissedCode) return;
                if (!isOwnApkUrl(apk, name)) return;
                String notes = j.optString("notes", "");
                runOnUiThread(() -> {
                    if (isFinishing() || isDestroyed() || !resumed || updateDialogOpen) return; /* v270 BadToken guard */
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

    private int localVersionCode() throws Exception {
        if (Build.VERSION.SDK_INT >= 33) {
            return (int) getPackageManager().getPackageInfo(getPackageName(),
                    android.content.pm.PackageManager.PackageInfoFlags.of(0))
                    .getLongVersionCode();
        }
        return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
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
                /* v270: only install a download that actually finished;
                   a failed/partial file used to be handed to the
                   installer (or vanish silently). */
                boolean ok = false;
                try (Cursor c = dm.query(new DownloadManager.Query().setFilterById(id))) {
                    if (c != null && c.moveToFirst()) {
                        int col = c.getColumnIndex(DownloadManager.COLUMN_STATUS);
                        ok = col >= 0 && c.getInt(col) == DownloadManager.STATUS_SUCCESSFUL;
                    }
                } catch (Exception ignored) {}
                if (!ok) {
                    Toast.makeText(MainActivity.this,
                            "更新包下载失败，稍后再试。", Toast.LENGTH_LONG).show();
                    return;
                }
                Uri uri = dm.getUriForDownloadedFile(id);
                if (uri == null) return;
                /* v270: without the unknown-sources grant the installer
                   intent dies silently on many OEM builds; send the
                   user to the grant screen, file stays in Downloads. */
                if (Build.VERSION.SDK_INT >= 26
                        && !getPackageManager().canRequestPackageInstalls()) {
                    Toast.makeText(MainActivity.this,
                            "允许 gitgit 安装应用后，再点下载好的安装包。",
                            Toast.LENGTH_LONG).show();
                    try {
                        startActivity(new Intent(
                                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:" + getPackageName())));
                    } catch (Exception ignored) {}
                    return;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW)
                        .setDataAndType(uri, "application/vnd.android.package-archive")
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                                | Intent.FLAG_ACTIVITY_NEW_TASK));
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
        if (data != null && (HOST.equals(data.getHost())
                || MIRROR_HOST.equals(data.getHost()))) return data.toString();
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
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_FILE_CHOOSER && fileCallback != null) {
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int n = data.getClipData().getItemCount();
                    result = new Uri[n];
                    for (int i = 0; i < n; i++) result[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data.getData() != null) {
                    result = new Uri[]{data.getData()};
                }
            }
            fileCallback.onReceiveValue(result);
            fileCallback = null;
        }
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        /* v270: fold/split/font-scale handled in place (configChanges
           in the manifest), page state untouched; only text zoom
           tracks the new font scale. */
        if (web != null) applyTextZoom(web.getSettings());
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (web != null) web.saveState(outState);
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onPause() {
        resumed = false;
        super.onPause();
        CookieManager.getInstance().flush();
        if (web != null) web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        resumed = true;
        if (web != null) web.onResume();
        checkUpdate(); /* v268 foreground re-check, throttled inside */
    }

    @Override
    protected void onDestroy() {
        if (netCallback != null) {
            try {
                ((ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE))
                        .unregisterNetworkCallback(netCallback);
            } catch (Exception ignored) {}
            netCallback = null;
        }
        if (web != null) {
            root.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
