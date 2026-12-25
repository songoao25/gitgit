package win.songsong.gitgit;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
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
    private static final int REQ_SETTINGS = 7002; /* v274 native settings */
    private boolean mirrorTried = false;
    private boolean homeTried = false; /* v293 symmetric failback */
    private volatile boolean pageFinished = false; /* v293 probe switch gate */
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
    private boolean updateDialogOpen = false;
    private boolean kernelChecked = false;
    /* v287 A16/A10: resolved theme + interface language persist in
       SharedPreferences so cold start, error page and shell dialogs
       match the web layer instead of flashing black / speaking the
       wrong language. Defaults follow the system. */
    private boolean shellDark = true;
    private String shellLang = "system"; /* system | zh | en */

    private boolean systemDark() {
        return (getResources().getConfiguration().uiMode
                & Configuration.UI_MODE_NIGHT_MASK)
                == Configuration.UI_MODE_NIGHT_YES;
    }
    private boolean shellEn() {
        if ("en".equals(shellLang)) return true;
        if ("zh".equals(shellLang)) return false;
        return "en".equals(getResources().getConfiguration()
                .getLocales().get(0).getLanguage());
    }
    private String t(String zh, String en) { return shellEn() ? en : zh; }
    private void loadShellPrefs() {
        try {
            android.content.SharedPreferences sp =
                    getSharedPreferences("gitgit", MODE_PRIVATE);
            shellDark = sp.contains("shellDark")
                    ? sp.getBoolean("shellDark", true) : systemDark();
            shellLang = sp.getString("shellLang", "system");
            if (shellLang == null) shellLang = "system";
        } catch (Throwable ignored) { shellDark = systemDark(); }
    }
    private void saveShellPrefs() {
        try {
            getSharedPreferences("gitgit", MODE_PRIVATE).edit()
                    .putBoolean("shellDark", shellDark)
                    .putString("shellLang", shellLang).apply();
        } catch (Throwable ignored) {}
    }

    /* v272 startup defence (1.0.43 flash-close lesson): the WebView is
       the product; everything around it is decoration. Any non-core
       init that throws on some OEM build must degrade quietly, never
       take the whole app down before the first page. */
    private void safeInit(Runnable r) {
        try { r.run(); } catch (Throwable ignored) { /* degraded, alive */ }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        loadShellPrefs();
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor(shellDark ? "#010409" : "#ffffff"));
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
        safeInit(() -> {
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
        });
        buildErrorOverlay();
        try {
            web = createWebView();
        } catch (Throwable e) {
            /* WebView provider disabled/updating/missing on some OEM
               builds: show the retry surface instead of flash-closing. */
            showError(t("这台手机的浏览器内核暂时不可用，更新 Android System WebView 后再打开 gitgit。",
                    "This phone's browser engine is unavailable. Update Android System WebView, then reopen gitgit."));
            return;
        }
        root.addView(web, 0, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));
        safeInit(this::registerNetworkCallback);
        safeInit(this::registerBackCallback);
        /* v270: process death / system reclaim restores the page the
           user was on instead of dumping them back at the first card.
           A fresh deep link still wins over the restored state. */
        String start = null;
        try { start = intentUrl(getIntent()); } catch (Throwable ignored) {}
        boolean restored = false;
        if (start == null && savedInstanceState != null) {
            try { restored = web.restoreState(savedInstanceState) != null; }
            catch (Throwable ignored) { restored = false; }
        }
        if (start != null) {
            web.loadUrl(start);
        } else if (!restored) {
            String origin = HOME;
            try {
                origin = getSharedPreferences("gitgit", MODE_PRIVATE)
                        .getString("origin", HOME);
            } catch (Throwable ignored) {}
            if (!HOME.equals(origin) && !MIRROR.equals(origin)) origin = HOME;
            /* v293: remembered origin expires after 7 days — a network
               that needed the mirror last month may be fine on the
               main host now (and vice versa). Expired = main first,
               background probe re-decides for the next cold start. */
            try {
                long at = getSharedPreferences("gitgit", MODE_PRIVATE)
                        .getLong("originAt", 0);
                if (at > 0 && System.currentTimeMillis() - at
                        > 7L * 24 * 3600000) origin = HOME;
            } catch (Throwable ignored) {}
            if (MIRROR.equals(origin)) mirrorTried = true;
            web.loadUrl(origin);
            /* v293: race both own origins in the background (public
               app-version.json only, no cookies/tokens). First paint
               is never delayed; the winner is remembered, and if the
               loading origin is dead while the other answers, switch
               before the user stares at a blank shell. */
            final String loading = origin;
            safeInit(() -> probeOrigins(loading));
        }
        /* Kernel prompt + update check run from onResume: showing a
           dialog before the activity is resumed is a BadToken crash
           on some OEM builds, and neither may block first paint. */
        safeInit(this::checkUpdate);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private WebView createWebView() {
        WebView w = new WebView(this);
        w.setBackgroundColor(Color.parseColor(shellDark ? "#010409" : "#ffffff"));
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
        if (ua != null && !ua.contains("gitgit-android"))
            s.setUserAgentString(ua + " gitgit-android");
        /* v270 theme bridge: the web side reports its resolved theme so
           the status/nav bars and root padding area match instead of
           staying black around a light page. */
        w.addJavascriptInterface(new Object() {
            @JavascriptInterface
            public void setTheme(final boolean dark) {
                runOnUiThread(() -> {
                    shellDark = dark; saveShellPrefs(); /* v287 A16 */
                    applyShellTheme(dark);
                });
            }
            /* v287 A10: web reports its interface language so shell
               dialogs/toasts speak the same one. */
            @JavascriptInterface
            public void setLanguage(final String lang) {
                runOnUiThread(() -> {
                    if ("zh".equals(lang) || "en".equals(lang)
                            || "system".equals(lang)) {
                        shellLang = lang; saveShellPrefs();
                    }
                });
            }
            /* v287 A18: device-code authorization page must open in
               the system browser (GitHub blocks embedded sign-in);
               whitelist is exactly that one page, nothing else. */
            @JavascriptInterface
            public void openExternal(final String url) {
                runOnUiThread(() -> {
                    try {
                        Uri u = Uri.parse(url);
                        if ("https".equals(u.getScheme())
                                && "github.com".equals(u.getHost())
                                && "/login/device".equals(u.getPath())) {
                            MainActivity.this.openExternal(u);
                        }
                    } catch (Throwable ignored) { /* not whitelisted: drop */ }
                });
            }
            /* v274: settings/about are a native Android page; the web
               layer hands a prefs snapshot in and gets the edited
               snapshot back (applied in onActivityResult). Content
               surfaces stay the web product as-is. */
            @JavascriptInterface
            public void openSettings(final String stateJson) {
                runOnUiThread(() -> {
                    try {
                        Intent i = new Intent(MainActivity.this, SettingsActivity.class);
                        i.putExtra("state", stateJson);
                        startActivityForResult(i, REQ_SETTINGS);
                    } catch (Throwable ignored) { /* web settings fallback stays */ }
                });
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
               chooser; without this the tap is dead.
               v293 A14: intentional reserve — the site has no file
               input today (guard asserts that pairing), but removing
               the chooser would make any future upload tap dead in
               the shell while working in a browser. Keep both. */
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
                    /* v293: mirror dead too -> back to main once,
                       instead of a dead end on the remembered line. */
                    if (!homeTried && MIRROR_HOST.equals(req.getUrl().getHost())) {
                        homeTried = true;
                        view.loadUrl(HOME);
                        return;
                    }
                }
                if (err.getErrorCode() != WebViewClient.ERROR_UNKNOWN) {
                    showError(t("打不开 gitgit，检查一下网络再重试。", "Can't open gitgit. Check your connection and retry."));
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
                    } else if (!homeTried
                            && MIRROR_HOST.equals(req.getUrl().getHost())) {
                        homeTried = true;
                        view.loadUrl(HOME);
                    } else {
                        showError(t("服务器暂时没响应，过一会儿再重试。", "The server isn't responding. Try again in a bit."));
                    }
                }
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler,
                    android.net.http.SslError error) {
                handler.cancel(); /* never proceed past a bad cert */
                if (error.getUrl() != null && error.getUrl().startsWith("https://")) {
                    showError(t("连接不安全，已停止打开。换个网络再试。", "Insecure connection; stopped. Try another network."));
                }
            }

            /* v270: a crashed/OOM-killed renderer used to take the
               whole app down with it. Recreate the WebView and reload
               where the user was; cookies/storage survive. */
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                String resume = lastUrl;
                try {
                    root.removeView(view);
                    view.destroy();
                    web = createWebView();
                    root.addView(web, 0, new FrameLayout.LayoutParams(
                            FrameLayout.LayoutParams.MATCH_PARENT,
                            FrameLayout.LayoutParams.MATCH_PARENT));
                    web.loadUrl(resume != null ? resume : HOME);
                } catch (Throwable e) {
                    web = null;
                    showError(t("页面暂时打不开，稍后再重试。", "This page can't open right now. Try again later."));
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                pageFinished = true;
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
                        .putString("origin", url.startsWith(MIRROR) ? MIRROR : HOME)
                        .putLong("originAt", System.currentTimeMillis()).apply();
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
                Toast.makeText(this, t("开始下载 ", "Downloading ") + name, Toast.LENGTH_SHORT).show();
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

    /* v293 origin race: HEAD the public version pointer on both own
       hosts in parallel (2.5s cap). No cookies, no tokens, no third
       party — the shell itself only ever loads own origins; public
       mirrors are the web layer's business for pool/media bytes. */
    private long probeOrigin(String base) {
        long t0 = System.currentTimeMillis();
        java.net.HttpURLConnection c = null;
        try {
            c = (java.net.HttpURLConnection) new java.net.URL(
                    base + "app-version.json").openConnection();
            c.setRequestMethod("HEAD");
            c.setConnectTimeout(2500);
            c.setReadTimeout(2500);
            c.setUseCaches(false);
            int code = c.getResponseCode();
            return code >= 200 && code < 400
                    ? System.currentTimeMillis() - t0 : -1;
        } catch (Throwable e) {
            return -1;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private void probeOrigins(String loading) {
        new Thread(() -> {
            final long[] ms = new long[2];
            Thread a = new Thread(() -> ms[0] = probeOrigin(HOME));
            Thread b = new Thread(() -> ms[1] = probeOrigin(MIRROR));
            a.start(); b.start();
            try { a.join(3000); b.join(3000); } catch (Throwable ignored) {}
            if (ms[0] < 0 && ms[1] < 0) return; /* both dead: keep */
            /* decisive winner only: other dead, or 2x + 300ms faster,
               so the remembered origin does not flap every launch. */
            String winner = null;
            if (ms[0] >= 0 && (ms[1] < 0 || ms[1] > ms[0] * 2 + 300))
                winner = HOME;
            else if (ms[1] >= 0 && (ms[0] < 0 || ms[0] > ms[1] * 2 + 300))
                winner = MIRROR;
            if (winner == null) return;
            try {
                getSharedPreferences("gitgit", MODE_PRIVATE).edit()
                        .putString("origin", winner)
                        .putLong("originAt", System.currentTimeMillis())
                        .apply();
            } catch (Throwable ignored) {}
            /* loading origin is dead and page never finished: switch
               now instead of leaving a blank shell. */
            boolean loadingDead = HOME.equals(loading) ? ms[0] < 0 : ms[1] < 0;
            if (loadingDead && !pageFinished && web != null
                    && !winner.equals(loading)) {
                final String target = winner;
                runOnUiThread(() -> {
                    if (!pageFinished && web != null) web.loadUrl(target);
                });
            }
        }).start();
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
      shellDark = dark;
      try {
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
      } catch (Throwable ignored) { /* bars keep last colour */ }
    }

    private void buildErrorOverlay() {
        errorOverlay = new LinearLayout(this);
        errorOverlay.setOrientation(LinearLayout.VERTICAL);
        errorOverlay.setGravity(Gravity.CENTER);
        errorOverlay.setPadding(64, 64, 64, 64);
        errorOverlay.setBackgroundColor(
                Color.parseColor(shellDark ? "#010409" : "#ffffff"));
        errorOverlay.setVisibility(View.GONE);
        TextView title = new TextView(this);
        title.setText("gitgit");
        title.setTextColor(shellDark ? Color.WHITE : Color.parseColor("#1f2328"));
        title.setTextSize(28);
        title.setGravity(Gravity.CENTER);
        errorText = new TextView(this);
        errorText.setTextColor(
                Color.parseColor(shellDark ? "#c9d1d9" : "#59636e"));
        errorText.setTextSize(16);
        errorText.setGravity(Gravity.CENTER);
        errorText.setPadding(0, 32, 0, 48);
        Button retry = new Button(this);
        retry.setText(t("重试", "Retry"));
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

    /* v306 predictive back, official Android shape (13+ dispatcher,
       14+ animation callback, pre-33 onBackPressed): the shell must
       NOT decide from WebView history alone. Secondary SPA pages
       (discover/library/history/profile/search/settings/notifications,
       author feed) and sheets live in web state; a cold restore or
       deep link lands on them at history depth 0, canGoBack() is
       false, and the old code finish()ed straight to the launcher
       (user report 2026-12-25, discover + history). Order per press:
       1) web layer __gitgitNativeBack (sheet > secondary > author
          feed; depth 0 replaces to home, never exits);
       2) WebView history (OAuth round-trip, external in-shell pages
          where the web handler does not exist);
       3) home root only: moveTaskToBack (system root behaviour --
          task and feed position survive, never finish()). */
    private void handleNativeBack() {
        final WebView current = web;
        if (current == null) { moveTaskToBack(true); return; }
        try {
            current.evaluateJavascript(
                    "(window.__gitgitNativeBack&&window.__gitgitNativeBack())?'1':'0'",
                    v -> {
                        // A renderer restart can replace the WebView before JS replies.
                        if (current != web || "\"1\"".equals(v)) return;
                        String url = current.getUrl();
                        if (url != null && !BackNavigation.isAppPage(url, HOST, MIRROR_HOST)) {
                            current.loadUrl(HOME);
                        } else if (current.canGoBack()) current.goBack();
                        else moveTaskToBack(true);
                    });
        } catch (Throwable t) {
            if (current != web) return;
            if (current.canGoBack()) current.goBack();
            else moveTaskToBack(true);
        }
    }

    private void registerBackCallback() {
        if (Build.VERSION.SDK_INT >= 34) {
            /* Predictive gesture: follow the finger (scale + shift
               toward the swipe edge), cancel restores, invoke routes
               through handleNativeBack. */
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                    new android.window.OnBackAnimationCallback() {
                        @Override public void onBackStarted(
                                android.window.BackEvent e) { }
                        @Override public void onBackProgressed(
                                android.window.BackEvent e) {
                            if (root == null) return;
                            float p = Math.min(1f, Math.max(0f, e.getProgress()));
                            float s = 1f - 0.08f * p;
                            root.setScaleX(s); root.setScaleY(s);
                            float dir = e.getSwipeEdge()
                                    == android.window.BackEvent.EDGE_LEFT ? 1f : -1f;
                            root.setTranslationX(dir * 24f * p
                                    * getResources().getDisplayMetrics().density);
                        }
                        @Override public void onBackCancelled() {
                            resetBackTransform();
                        }
                        @Override public void onBackInvoked() {
                            resetBackTransform();
                            handleNativeBack();
                        }
                    });
        } else if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                    this::handleNativeBack);
        }
    }

    private void resetBackTransform() {
        if (root == null) return;
        root.setScaleX(1f); root.setScaleY(1f); root.setTranslationX(0f);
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
                .setTitle(t("浏览器内核太旧", "Browser engine is too old"))
                .setMessage(t("这台手机的 Android System WebView 是 " + pkg.versionName
                        + "，gitgit 需要 111 以上才能完整显示。更新它，或用浏览器打开 gitgit.songsong.win。",
                        "Android System WebView here is " + pkg.versionName
                        + "; gitgit needs 111 or newer to display fully. Update it, or open gitgit.songsong.win in a browser."))
                .setPositiveButton(t("去更新", "Update"), (d, w) -> openExternal(Uri.parse(
                        "market://details?id=com.google.android.webview")))
                .setNegativeButton(t("先这样用", "Use anyway"), null)
                .show();
        } catch (Exception ignored) { /* unknown kernel: degraded, not blocked */ }
    }

    // Auto-update (v287 A21): one implementation in UpdateManager;
    // this entry only owns the auto-dialog policy. "Later" writes
    // the shared ignored version, so settings stays quiet too.
    private void checkUpdate() {
        if (updateDialogOpen) return;
        final boolean en = shellEn();
        UpdateManager.check(this, false, en, new UpdateManager.Callback() {
            @Override public void onChecking() {}
            @Override public void onResult(boolean found, boolean upToDate) {}
            @Override public void onUpdateAvailable(int remote,
                    String name, String apk, String notes) {
                if (isFinishing() || isDestroyed() || !resumed
                        || updateDialogOpen) return; /* v270 BadToken guard */
                updateDialogOpen = true;
                new AlertDialog.Builder(MainActivity.this)
                    .setTitle(en ? "gitgit update " + name
                            : "gitgit 有新版 " + name)
                    .setMessage(notes)
                    .setPositiveButton(en ? "Update" : "更新", (d, w) -> {
                        updateDialogOpen = false;
                        UpdateManager.download(
                                MainActivity.this, apk, name, en);
                    })
                    .setNegativeButton(en ? "Later" : "稍后", (d, w) -> {
                        updateDialogOpen = false;
                        UpdateManager.dismiss(MainActivity.this, remote);
                    })
                    .setOnCancelListener(d -> {
                        updateDialogOpen = false;
                        UpdateManager.dismiss(MainActivity.this, remote);
                    })
                    .show();
            }
        });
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
        if (data != null && "https".equals(data.getScheme()) && (HOST.equals(data.getHost())
                || MIRROR_HOST.equals(data.getHost()))) return data.toString();
        return null;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        try {
            String url = intentUrl(intent);
            if (url != null && web != null) web.loadUrl(url);
        } catch (Throwable ignored) {}
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_SETTINGS) {
            /* v274: native settings edited prefs -> apply to the web
               layer in place; feed position/state untouched. */
            try {
                String json = (data != null) ? data.getStringExtra("state") : null;
                if (json != null && web != null) {
                    web.evaluateJavascript("window.__gitgitApplyNativePrefs && "
                            + "window.__gitgitApplyNativePrefs("
                            + JSONObject.quote(json) + ")", null);
                }
            } catch (Throwable ignored) {}
            return;
        }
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
        try { if (web != null) web.saveState(outState); } catch (Throwable ignored) {}
    }

    @Override
    public void onBackPressed() {
        /* Pre-33 path (and OEMs that never dispatch): same order as
           the predictive callback, never finish() from a page. */
        handleNativeBack();
    }

    @Override
    protected void onPause() {
        resumed = false;
        super.onPause();
        try { CookieManager.getInstance().flush(); } catch (Throwable ignored) {}
        try { if (web != null) web.onPause(); } catch (Throwable ignored) {}
    }

    @Override
    protected void onResume() {
        super.onResume();
        resumed = true;
        try { if (web != null) web.onResume(); } catch (Throwable ignored) {}
        if (!kernelChecked) {
            kernelChecked = true;
            safeInit(this::checkWebViewKernel);
        }
        safeInit(this::checkUpdate); /* v268 foreground re-check, throttled inside */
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
