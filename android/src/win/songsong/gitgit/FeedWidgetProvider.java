package win.songsong.gitgit;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Home-screen widget: one project card, tap "换一条" to cycle without
 * opening the app (native widgets are snapshots — no swipe possible),
 * tap the card to deep-link into gitgit. Data: public feed.json pool,
 * cached in SharedPreferences so it works offline.
 */
public class FeedWidgetProvider extends AppWidgetProvider {
    static final String ACTION_NEXT = "win.songsong.gitgit.WIDGET_NEXT";
    private static final String PREFS = "feed_widget";
    private static final String KEY_ITEMS = "items";
    private static final String KEY_INDEX = "index";

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        if (BuildMode.TEST) { TestGuard.log("blockedWidget update"); return; }
        refresh(ctx, mgr, ids, true);
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        super.onReceive(ctx, intent);
        if (BuildMode.TEST) { TestGuard.log("blockedWidget receive"); return; }
        if (ACTION_NEXT.equals(intent.getAction())) {
            SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            int n = count(p);
            if (n > 0) p.edit().putInt(KEY_INDEX, (p.getInt(KEY_INDEX, 0) + 1) % n).apply();
            AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, FeedWidgetProvider.class));
            refresh(ctx, mgr, ids, false);
        }
    }

    private int count(SharedPreferences p) {
        try { return new JSONArray(p.getString(KEY_ITEMS, "[]")).length(); }
        catch (Exception e) { return 0; }
    }

    private void refresh(Context ctx, AppWidgetManager mgr, int[] ids, boolean fetch) {
        if (BuildMode.TEST) return;
        render(ctx, mgr, ids);
        if (!fetch) return;
        final PendingResult pending = goAsync();
        new Thread(() -> {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(
                        "https://gitgit.songsong.win/feed.json").openConnection();
                c.setConnectTimeout(8000);
                c.setReadTimeout(8000);
                StringBuilder sb = new StringBuilder();
                try (BufferedReader r = new BufferedReader(new InputStreamReader(
                        c.getInputStream(), StandardCharsets.UTF_8))) {
                    char[] buf = new char[8192];
                    int n;
                    while ((n = r.read(buf)) > 0) sb.append(buf, 0, n);
                }
                JSONArray src = new JSONObject(sb.toString()).optJSONArray("items");
                JSONArray keep = new JSONArray();
                if (src != null) {
                    for (int i = 0; i < Math.min(20, src.length()); i++) {
                        JSONObject it = src.optJSONObject(i);
                        if (it == null) continue;
                        JSONObject o = new JSONObject();
                        o.put("full_name", it.optString("full_name"));
                        o.put("hook", it.optString("hook_zh", it.optString("hook")));
                        o.put("language", it.optString("language"));
                        o.put("stars", it.optLong("stars"));
                        keep.put(o);
                    }
                }
                if (keep.length() > 0) {
                    ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                            .putString(KEY_ITEMS, keep.toString()).apply();
                    render(ctx, mgr, ids);
                }
            } catch (Exception ignored) {
                // Offline: cached card stays.
            } finally {
                pending.finish();
            }
        }).start();
    }

    private void render(Context ctx, AppWidgetManager mgr, int[] ids) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String name = "gitgit", hook = "点「换一条」刷项目", meta = "";
        try {
            JSONArray items = new JSONArray(p.getString(KEY_ITEMS, "[]"));
            if (items.length() > 0) {
                JSONObject it = items.getJSONObject(p.getInt(KEY_INDEX, 0) % items.length());
                name = it.optString("full_name", name);
                hook = it.optString("hook", hook);
                long stars = it.optLong("stars");
                meta = "★ " + (stars >= 1000 ? (stars / 1000) + "k" : stars)
                        + (it.optString("language").isEmpty() ? "" : " · " + it.optString("language"));
            }
        } catch (Exception ignored) { }
        for (int id : ids) {
            RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_feed);
            v.setTextViewText(R.id.widget_name, name);
            v.setTextViewText(R.id.widget_hook, hook);
            v.setTextViewText(R.id.widget_meta, meta);
            Intent next = new Intent(ctx, FeedWidgetProvider.class).setAction(ACTION_NEXT);
            v.setOnClickPendingIntent(R.id.widget_next, PendingIntent.getBroadcast(
                    ctx, 1, next, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            Intent open = new Intent(Intent.ACTION_VIEW,
                    Uri.parse("https://gitgit.songsong.win/")).setPackage(ctx.getPackageName());
            v.setOnClickPendingIntent(R.id.widget_root, PendingIntent.getActivity(
                    ctx, 2, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            mgr.updateAppWidget(id, v);
        }
    }
}
