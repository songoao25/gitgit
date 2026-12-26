package win.songsong.gitgit;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.widget.Toast;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * v287 A21: ONE update implementation for both entry points
 * (shell auto-check dialog in MainActivity, manual check row in
 * SettingsActivity). Fetch, APK-URL whitelist, download, install
 * handoff, ignored-version and last-check persistence live here
 * only; each entry keeps its own UI through the Callback policy.
 * Manual "Later" and auto "Later" write the same ignored version,
 * so dismissing in one place silences the other. Re-entry is
 * guarded process-wide: double taps cannot stack checks/downloads.
 * Language: callers pass the resolved interface language (snapshot
 * language in settings, stored/device language in the shell);
 * notes pick notesEn vs notes by that one rule.
 */
public final class UpdateManager {
    public static final String HOME = "https://gitgit.songsong.win/";
    public static final String MIRROR = "https://gitgit.pages.dev/";
    private static final String HOST = "gitgit.songsong.win";
    private static final String MIRROR_HOST = "gitgit.pages.dev";
    private static final String PREFS = "gitgit";
    private static final String KEY_IGNORED = "updateIgnoredCode";
    private static final String KEY_LAST_CHECK = "updateLastCheckMs";
    public static final long AUTO_THROTTLE_MS = 30L * 60L * 1000L;

    private static boolean checkInFlight = false;
    private static boolean downloadInFlight = false;
    private static BroadcastReceiver receiver;

    private UpdateManager() {}

    /** Settings onDestroy: drop the download receiver with it. */
    public static void unregisterReceiver(Activity activity) {
        if (receiver != null) {
            try { activity.unregisterReceiver(receiver); }
            catch (Throwable ignored) {}
            receiver = null;
            downloadInFlight = false;
        }
    }

    public interface Callback {
        /** Checking started (manual entry shows progress). */
        void onChecking();
        /** No newer version, or fetch failed (found=false). */
        void onResult(boolean found, boolean upToDate);
        /** Newer version; UI shows its dialog, then calls
         *  download() or dismiss() exactly once. */
        void onUpdateAvailable(int remoteCode, String versionName,
                               String apkUrl, String notes);
    }

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static int ignoredCode(Context ctx) {
        try { return prefs(ctx).getInt(KEY_IGNORED, 0); }
        catch (Throwable e) { return 0; }
    }

    /** "Later" anywhere = later everywhere (persisted). */
    public static void dismiss(Context ctx, int remoteCode) {
        try { prefs(ctx).edit().putInt(KEY_IGNORED, remoteCode).apply(); }
        catch (Throwable ignored) {}
    }

    public static long lastCheckMs(Context ctx) {
        try { return prefs(ctx).getLong(KEY_LAST_CHECK, 0L); }
        catch (Throwable e) { return 0L; }
    }

    /**
     * @param manual true for the settings row (always checks, shows
     *        every outcome); false for the shell auto-check
     *        (30-minute throttle, ignored version stays silent).
     * @param en resolved interface language for notes + toasts.
     */
    public static void check(final Activity activity, final boolean manual,
                             final boolean en, final Callback cb) {
        if (BuildMode.TEST) {
            /* Test builds have no production network; check/download are
               fail closed even if a caller forgets to gate. */
            TestGuard.log("blockedUpdate check manual=" + manual);
            if (cb != null) {
                cb.onChecking();
                cb.onResult(false, false);
            }
            return;
        }
        if (checkInFlight) {
            /* v288 P2 A21: a manual tap during the auto-check must
               still answer (检查中…), never swallow the tap. */
            if (manual && cb != null) cb.onChecking();
            return;
        }
        long now = System.currentTimeMillis();
        if (!manual && now - lastCheckMs(activity) < AUTO_THROTTLE_MS) return;
        checkInFlight = true;
        try { prefs(activity).edit().putLong(KEY_LAST_CHECK, now).apply(); }
        catch (Throwable ignored) {}
        if (cb != null) cb.onChecking();
        new Thread(() -> {
            JSONObject j = fetchVersionJson(HOME);
            if (j == null) j = fetchVersionJson(MIRROR);
            final JSONObject found = j;
            activity.runOnUiThread(() -> {
                checkInFlight = false;
                if (activity.isFinishing() || activity.isDestroyed()) return;
                if (cb == null) return;
                if (found == null) { cb.onResult(false, false); return; }
                int remote = found.optInt("versionCode", 0);
                String name = found.optString("versionName", "");
                String apk = found.optString("apk", "");
                if (remote <= localVersionCode(activity)) {
                    cb.onResult(true, true);
                    return;
                }
                if (!manual && remote == ignoredCode(activity)) {
                    cb.onResult(true, true); /* silenced everywhere */
                    return;
                }
                if (!isOwnApkUrl(apk, name)) { cb.onResult(false, false); return; }
                String notes = en
                        ? found.optString("notesEn", found.optString("notes", ""))
                        : found.optString("notes", "");
                cb.onUpdateAvailable(remote, name, apk, notes);
            });
        }).start();
    }

    public static int localVersionCode(Context ctx) {
        try {
            if (Build.VERSION.SDK_INT >= 33) {
                return (int) ctx.getPackageManager().getPackageInfo(
                        ctx.getPackageName(),
                        android.content.pm.PackageManager.PackageInfoFlags.of(0))
                        .getLongVersionCode();
            }
            return ctx.getPackageManager()
                    .getPackageInfo(ctx.getPackageName(), 0).versionCode;
        } catch (Exception e) { return 0; }
    }

    static JSONObject fetchVersionJson(String base) {
        if (BuildMode.TEST) return null;
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(
                    base + "app-version.json?t=" + System.currentTimeMillis())
                    .openConnection();
            c.setConnectTimeout(5000); c.setReadTimeout(5000);
            c.setUseCaches(false);
            c.setRequestProperty("Cache-Control", "no-cache");
            if (c.getResponseCode() != 200) return null;
            BufferedReader r = new BufferedReader(
                    new InputStreamReader(c.getInputStream()));
            StringBuilder sb = new StringBuilder(); String line;
            while ((line = r.readLine()) != null) sb.append(line);
            return new JSONObject(sb.toString());
        } catch (Exception e) { return null; }
    }

    /** APK must be our own download path on our own hosts. */
    static boolean isOwnApkUrl(String apk, String versionName) {
        try {
            Uri u = Uri.parse(apk);
            return "https".equals(u.getScheme())
                    && (HOST.equals(u.getHost()) || MIRROR_HOST.equals(u.getHost()))
                    && ("/download/gitgit-" + versionName + ".apk").equals(u.getPath());
        } catch (Exception e) { return false; }
    }

    /** Download via DownloadManager, then hand to the installer
     *  (unknown-sources grant screen first when needed). */
    public static void download(final Activity activity, String apk,
                                String versionName, final boolean en) {
        if (BuildMode.TEST) {
            TestGuard.log("blockedUpdate download " + apk);
            Toast.makeText(activity, en
                    ? "Test build: updates are disabled"
                    : "测试构建：已禁用更新下载。", Toast.LENGTH_LONG).show();
            return;
        }
        if (downloadInFlight) return;
        downloadInFlight = true;
        final DownloadManager dm;
        final long id;
        try {
            dm = (DownloadManager) activity.getSystemService(
                    Context.DOWNLOAD_SERVICE);
            if (dm == null) throw new IllegalStateException("no download manager");
            id = dm.enqueue(new DownloadManager.Request(Uri.parse(apk))
                    .setTitle("gitgit " + versionName)
                    .setNotificationVisibility(
                            DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    .setDestinationInExternalPublicDir(
                            android.os.Environment.DIRECTORY_DOWNLOADS,
                            "gitgit-" + versionName + ".apk"));
        } catch (Throwable e) {
            downloadInFlight = false;
            Toast.makeText(activity, en
                    ? "Download failed; try again later"
                    : "更新包下载失败，稍后再试。", Toast.LENGTH_LONG).show();
            return;
        }
        BroadcastReceiver receiver = new BroadcastReceiver() {
            @Override public void onReceive(Context ctx, Intent i) {
                if (i.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1) != id)
                    return;
                downloadInFlight = false;
                try { activity.unregisterReceiver(this); } catch (Exception ignored) {}
                if (UpdateManager.receiver == this) UpdateManager.receiver = null;
                boolean ok = false;
                try (Cursor c = dm.query(
                        new DownloadManager.Query().setFilterById(id))) {
                    if (c != null && c.moveToFirst()) {
                        int col = c.getColumnIndex(DownloadManager.COLUMN_STATUS);
                        ok = col >= 0 && c.getInt(col)
                                == DownloadManager.STATUS_SUCCESSFUL;
                    }
                } catch (Exception ignored) {}
                if (!ok) {
                    Toast.makeText(activity, en
                            ? "Download failed; try again later"
                            : "更新包下载失败，稍后再试。",
                            Toast.LENGTH_LONG).show();
                    return;
                }
                Uri uri = dm.getUriForDownloadedFile(id);
                if (uri == null) return;
                if (Build.VERSION.SDK_INT >= 26
                        && !activity.getPackageManager().canRequestPackageInstalls()) {
                    Toast.makeText(activity, en
                            ? "Allow gitgit to install apps, then tap the downloaded package"
                            : "允许 gitgit 安装应用后，再点下载好的安装包。",
                            Toast.LENGTH_LONG).show();
                    try {
                        activity.startActivity(new Intent(
                                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:" + activity.getPackageName())));
                    } catch (Exception ignored) {}
                    return;
                }
                try {
                    activity.startActivity(new Intent(Intent.ACTION_VIEW)
                            .setDataAndType(uri,
                                    "application/vnd.android.package-archive")
                            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                                    | Intent.FLAG_ACTIVITY_NEW_TASK));
                } catch (Exception ignored) {
                    /* installer unavailable: file stays in Downloads */
                }
            }
        };
        /* v272: the 3-arg registerReceiver is API 33+; branch the
           call or API 26-32 dies with NoSuchMethodError on 更新. */
        try {
            IntentFilter filter =
                    new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
            UpdateManager.receiver = receiver;
            if (Build.VERSION.SDK_INT >= 33) {
                activity.registerReceiver(receiver, filter,
                        Context.RECEIVER_NOT_EXPORTED);
            } else {
                activity.registerReceiver(receiver, filter);
            }
        } catch (Throwable ignored) {
            downloadInFlight = false;
            UpdateManager.receiver = null; /* file still lands in Downloads */
        }
    }
}
