package win.songsong.gitgit;

import android.animation.ValueAnimator;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Outline;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.animation.OvershootInterpolator;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * v286 native Android settings/about page (GitHub Android full-bleed
 * form, no Material; system behaviour stays Android).
 *
 * SINGLE NUMERIC SOURCE: design/github-native-tokens-v286.json, from
 * official Google Play Android screenshots (design/github-native-research-v283.md).
 * v282 measured iOS marketing art and shipped group cards; v283 is the
 * A-plan: no cards, white/#0D1117 full-bleed, margin 16, row 56,
 * neutral icon tiles, label x64, hairline between groups only.
 * Every geometry/type/colour value below is a T_ constant mirroring
 * that file 1:1; tests/github-v286.mjs reconciles the full set
 * (Java cannot read the repo file at runtime). No ad-hoc numbers:
 * extend the tokens first.
 *
 * Fonts: sans = UI text (counts/version lines included, digits
 * tabular via tnum); serif = brand wordmark/git glyph ONLY;
 * mono = fieldRow technical input ONLY (API url / model / key).
 * Type scale only 22/17/16/14/13.5/13; Bold = page title only,
 * Semibold = group header only.
 * Alignment: top bar back + title LEFT (title at label x64);
 * row title LEFT + value RIGHT, switch/chevron right edge aligned;
 * group header/footer LEFT; alert/sheet/toast CENTER;
 * empty state CENTER; account row LEFT; about hero CENTER.
 * Components: switch = instant binary (whole row tappable, blue);
 * multi-choice = nav row (value+chevron) opening a checkmark sheet;
 * segmented = inline compact recommendation tiers ONLY (168x48);
 * alert = self-drawn centred; primary button = one prominent action.
 * Sync contract unchanged: web snapshot JSON in, edited JSON back
 * via onActivityResult; login/logout are web actions.
 */
public class SettingsActivity extends Activity {
    /* ---- tokens (mirror github-native-tokens-v286.json constants 1:1) ---- */
    private static final int T_PAGE_MARGIN = 16;
    private static final int T_TOP_BAR_HEIGHT = 52;
    private static final int T_HAIRLINE_PX = 1;
    private static final int T_FIRST_GROUP_TOP = 16;
    private static final int T_GROUP_TOP = 24;
    private static final int T_GROUP_HEADER_TO_ROW = 12;
    private static final int T_FOOTER_TOP = 8;
    private static final int T_ROW_HEIGHT = 56;
    private static final int T_ROW_PAD_V = 12;
    private static final int T_ICON_TILE = 32;
    private static final int T_ICON_TILE_RADIUS = 7;
    private static final int T_ICON_GLYPH = 19;
    private static final int T_ICON_TITLE_GAP = 16;
    private static final int T_LABEL_X = 64;
    private static final int T_VALUE_CHEVRON_GAP = 8;
    private static final int T_TITLE_VALUE_GAP = 8;
    private static final int T_CHEVRON_SIZE = 16;
    private static final int T_SWITCH_W = 52;
    private static final int T_SWITCH_H = 32;
    private static final int T_SWITCH_KNOB = 28;
    private static final int T_SWITCH_INSET = 2;
    private static final int T_AVATAR = 48;
    private static final int T_AVATAR_GLYPH = 24;
    private static final int T_ACCOUNT_ROW_HEIGHT = 76;
    private static final int T_ACCOUNT_GAP = 16;
    private static final int T_ACCOUNT_SUB_TOP = 2;
    private static final int T_SEGMENTED_WIDTH = 168;
    private static final int T_SEGMENTED_HEIGHT = 48;
    private static final int T_SEGMENTED_RADIUS_OUTER = 10;
    private static final int T_SEGMENTED_RADIUS_INNER = 8;
    private static final int T_SEGMENTED_INSET = 2;
    private static final int T_SEGMENT_PAD_H = 4;
    private static final int T_BACK_HIT = 44;
    private static final int T_BACK_GLYPH = 24;
    private static final int T_ALERT_MAX_WIDTH = 320;
    private static final int T_ALERT_SCREEN_MARGIN = 32;
    private static final int T_ALERT_RADIUS = 16;
    private static final int T_ALERT_BUTTON_HEIGHT = 52;
    private static final int T_ALERT_BUTTON_PAD = 12;
    private static final int T_ALERT_PAD = 20;
    private static final int T_ALERT_TITLE_BOTTOM = 4;
    private static final int T_SHEET_RADIUS = 20;
    private static final int T_SHEET_GRABBER_W = 36;
    private static final int T_SHEET_GRABBER_H = 5;
    private static final int T_SHEET_GRABBER_TOP = 8;
    private static final int T_SHEET_TITLE_TOP = 12;
    private static final int T_SHEET_TITLE_BOTTOM = 8;
    private static final int T_SHEET_ROW_HEIGHT = 56;
    private static final int T_SHEET_CANCEL_TOP = 8;
    private static final int T_PRIMARY_BUTTON_HEIGHT = 52;
    private static final int T_PRIMARY_BUTTON_RADIUS = 14;
    private static final int T_PRIMARY_PAD_H = 20;
    private static final int T_PRIMARY_PAD_V = 12;
    private static final int T_CONTENT_MAX_WIDTH = 560;
    private static final int T_WIDE_BREAKPOINT = 600;
    private static final int T_PAGE_BOTTOM_PAD = 40;
    private static final int T_TOAST_HEIGHT = 44;
    private static final int T_TOAST_PAD_H = 16;
    private static final int T_TOAST_PAD_V = 8;
    private static final int T_TOAST_BOTTOM = 40;
    private static final int T_TOAST_MARGIN_H = 24;
    private static final int T_FIELD_MIN_HEIGHT = 44;
    private static final int T_FIELD_PAD_V = 8;
    private static final int T_FIELD_INPUT_PAD_V = 4;
    private static final int T_EMPTY_ICON = 56;
    private static final int T_EMPTY_ICON_RADIUS = 12;
    private static final int T_EMPTY_PAD = 24;
    private static final int T_EMPTY_ICON_BOTTOM = 12;
    private static final int T_EMPTY_DETAIL_TOP = 8;
    private static final int T_EMPTY_DETAIL_BOTTOM = 20;
    private static final int T_BRAND_ICON = 64;
    private static final int T_BRAND_ICON_RADIUS = 14;
    private static final int T_CHECK_SIZE = 20;
    private static final int T_HERO_TOP = 20;
    private static final int T_HERO_BOTTOM = 4;
    private static final int T_HERO_NAME_TOP = 12;
    private static final int T_HERO_NAME_BOTTOM = 4;
    private static final int T_ABOUT_TEXT_PAD_V = 12;
    private static final int T_ABOUT_TEXT_TOP = 8;
    private static final int T_LEGAL_TOP = 24;
    private static final int T_LEGAL_PAD_H = 16;
    private static final int T_SCRIM_ALPHA = 89;
    private static final int T_CONTROL_FONT_CAP_PCT = 135;
    private static final int T_SHEET_MAX_HEIGHT_PCT = 62;
    private static final int T_ALERT_MESSAGE_MAX_HEIGHT_PCT = 45;
    private static final int T_STACK_FONT_SCALE_PCT = 160;
    private static final int T_SEG_STACK_FONT_SCALE_PCT = 130;
    private static final int T_OVERLAY_ENTER_DP = 24;
    private static final int T_KNOB_ELEVATION = 2;
    private static final int T_SELECTED_ELEVATION = 1;
    private static final int T_SHEET_ELEVATION = 8;
    private static final int T_TITLE_SP = 22;
    private static final int T_TITLE_LEADING = 28;
    private static final int T_HEADLINE17_SP = 17;
    private static final int T_HEADLINE17_LEADING = 22;
    private static final int T_ROW_SP = 16;
    private static final int T_ROW_LEADING = 22;
    private static final int T_GROUP_HEADER_SP = 14;
    private static final int T_GROUP_HEADER_LEADING = 20;
    private static final int T_VALUE_SP = 14;
    private static final int T_VALUE_LEADING = 20;
    private static final float T_ACCOUNT_SUB_SP = 13.5f;
    private static final int T_ACCOUNT_SUB_LEADING = 18;
    private static final int T_FOOTNOTE_SP = 13;
    private static final int T_FOOTNOTE_LEADING = 18;
    private static final int T_SEGMENTED_TEXT_SP = 14;
    private static final int T_SEGMENTED_LEADING = 20;
    private static final int T_FIELD_TEXT_SP = 14;
    private static final int T_BRAND_GLYPH_SP = 22;
    private static final int T_BRAND_WORDMARK_SP = 22;
    /* Radius system (maintainer direction confirmed 2026-12-25, keep
       polishing): one ladder 7/8/10/12/14/16/20 by surface size —
       icon tile 32dp r7, segmented inner r8 = outer r10 - inset 2
       (concentric), empty icon 56dp r12, brand 64dp + primary
       button r14, alert r16, sheet r20. Square-ish tiles/icons
       share radius/size ~= 0.22. Every non-capsule corner is a
       TRUE continuous-curvature superellipse (|x/r|^n+|y/r|^n=1,
       n = T_CURVE_EXPONENT_X100/100 = 4.0), drawn as a sampled
       Path with anti-aliased per-pixel coverage — never a circular
       arc (GradientDrawable/drawRoundRect banned by guard), never
       a CSS corner-shape stand-in. Capsules/circles (switch,
       knob, avatar, toast, grabber, back hit) stay circular:
       radius >= half the short side is a capsule by definition. */
    private static final int T_CURVE_EXPONENT_X100 = 400;

    private JSONObject state;
    private final JSONArray actions = new JSONArray();
    private boolean dark;
    private boolean en;
    private View topBar;
    private View barHairlineView;
    private View backView;
    private int baseColumnInset = 0;
    private String page = "settings";
    private FrameLayout root;
    private ScrollView scroll;
    private LinearLayout content;
    private TextView navTitle;
    private TextView updateValue;
    private View updateRow;
    private String updateStatus = "";
    private View overlay;
    private boolean firstGroup = true;
    private int settingsScrollY = 0;
    private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }
    private float fontScale() { return getResources().getConfiguration().fontScale; }
    /* A10: native copy follows the snapshot interface language.
       lang=en -> English; lang=zh -> Chinese; lang=system -> the
       device locale. Channel labels are mapped locally by id
       (channelLabel) so an in-page language switch relabels the
       sections immediately instead of waiting for a fresh snapshot. */
    private String t(String zh, String english) { return en ? english : zh; }
    private void resolveLang() {
        String pref = state.optString("lang", "system");
        if ("en".equals(pref)) en = true;
        else if ("zh".equals(pref)) en = false;
        else en = "en".equals(getResources().getConfiguration()
                .getLocales().get(0).getLanguage());
    }
    private boolean animatorOff() {
        return Settings.Global.getFloat(getContentResolver(),
                Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f;
    }

    /* ---- semantic colours (tokens colors.light/dark) ---- */
    private int bg() { return dark ? Color.parseColor("#0D1117") : Color.parseColor("#FFFFFF"); }
    private int surface() { return dark ? Color.parseColor("#161B22") : Color.parseColor("#FFFFFF"); }
    private int label() { return dark ? Color.parseColor("#F0F6FC") : Color.parseColor("#1F2328"); }
    private int secondary() { return dark ? Color.parseColor("#9198A1") : Color.parseColor("#59636E"); }
    private int tertiary() { return dark ? Color.parseColor("#656C76") : Color.parseColor("#8C959F"); }
    private int hairline() { return dark ? Color.parseColor("#30363D") : Color.parseColor("#D8DEE4"); }
    private int tile() { return dark ? Color.parseColor("#2A313A") : Color.parseColor("#DDE3EA"); }
    private int glyph() { return dark ? Color.parseColor("#9198A1") : Color.parseColor("#59636E"); }
    private int fill() { return dark ? Color.parseColor("#2A313A") : Color.parseColor("#DDE3EA"); }
    private int pressed() { return dark ? Color.parseColor("#3A424D") : Color.parseColor("#CDD6E0"); }
    private int accentFill() { return dark ? Color.parseColor("#1F6FEB") : Color.parseColor("#0969DA"); }
    private int accentFillPressed() { return dark ? Color.parseColor("#1158C7") : Color.parseColor("#005BB5"); }
    private int accentText() { return dark ? Color.parseColor("#4493F8") : Color.parseColor("#0969DA"); }
    private int redText() { return dark ? Color.parseColor("#F85149") : Color.parseColor("#D1242F"); }
    private int switchOn() { return dark ? Color.parseColor("#1F6FEB") : Color.parseColor("#0969DA"); }
    private int switchOff() { return dark ? Color.parseColor("#484F58") : Color.parseColor("#BCC6D1"); }
    private int segmentedSelected() { return dark ? Color.parseColor("#484F58") : Color.parseColor("#FFFFFF"); }

    /* ---- type scale (tokens typeScale; every token has call sites) ---- */
    private static final int W_REGULAR = 400, W_SEMIBOLD = 600, W_BOLD = 700;
    private Typeface sans(int weight) {
        if (Build.VERSION.SDK_INT >= 28)
            return Typeface.create(Typeface.create("sans-serif", Typeface.NORMAL), weight, false);
        return Typeface.create("sans-serif", weight >= W_SEMIBOLD ? Typeface.BOLD : Typeface.NORMAL);
    }
    private TextView ui(String s, float sp, int weight, int color, float leadingSp) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTypeface(sans(weight));
        t.setTextColor(color);
        t.setFontFeatureSettings("tnum");
        if (leadingSp > 0) t.setLineSpacing(dp((leadingSp - sp) * fontScale()), 1f);
        t.setIncludeFontPadding(false);
        return t;
    }
    /** Page title: the only Bold. */
    private TextView pageTitle(String s) {
        return ui(s, T_TITLE_SP, W_BOLD, label(), T_TITLE_LEADING);
    }
    /** 17sp headline slot: account name / empty-state / about card title. */
    private TextView headline17(String s, int color) {
        return ui(s, T_HEADLINE17_SP, W_REGULAR, color, T_HEADLINE17_LEADING);
    }
    private TextView body(String s, int color) {
        return ui(s, T_ROW_SP, W_REGULAR, color, T_ROW_LEADING);
    }
    /** Group header: the only Semibold. */
    private TextView groupHeaderText(String s) {
        return ui(s, T_GROUP_HEADER_SP, W_SEMIBOLD, secondary(), T_GROUP_HEADER_LEADING);
    }
    private TextView valueText(String s, int color) {
        return ui(s, T_VALUE_SP, W_REGULAR, color, T_VALUE_LEADING);
    }
    private TextView accountSub(String s, int color) {
        return ui(s, T_ACCOUNT_SUB_SP, W_REGULAR, color, T_ACCOUNT_SUB_LEADING);
    }
    private TextView footnote(String s, int color) {
        return ui(s, T_FOOTNOTE_SP, W_REGULAR, color, T_FOOTNOTE_LEADING);
    }
    /** Serif: brand wordmark / git glyph ONLY. */
    private TextView brand(String s, float sp, int color) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextSize(sp); t.setTextColor(color);
        t.setTypeface(Typeface.create("serif", Typeface.BOLD));
        t.setIncludeFontPadding(false);
        return t;
    }
    /* Mono has no text helper: counts and the version line are UI
       text (sans + tnum, S05 v296); monospace lives only on the
       fieldRow technical input (API url / model / key). */

    /* ---- pressed state + accessibility roles (review R11) ---- */
    private void pressable(final View v) {
        v.setClickable(true);
        v.setOnTouchListener((view, ev) -> {
            if (ev.getActionMasked() == MotionEvent.ACTION_DOWN)
                view.setBackground(rounded(pressed(), 0));
            else if (ev.getActionMasked() == MotionEvent.ACTION_UP
                    || ev.getActionMasked() == MotionEvent.ACTION_CANCEL)
                view.setBackground(null);
            return false;
        });
    }
    private void a11yButton(View v, String desc) {
        v.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        v.setContentDescription(desc);
        v.setAccessibilityDelegate(new View.AccessibilityDelegate() {
            @Override public void onInitializeAccessibilityNodeInfo(View host, AccessibilityNodeInfo info) {
                super.onInitializeAccessibilityNodeInfo(host, info);
                info.setClassName("android.widget.Button");
                info.setEnabled(host.isEnabled());
            }
        });
    }
    private void a11ySwitch(final View v, String desc, final boolean[] stateRef) {
        v.setContentDescription(desc);
        v.setAccessibilityDelegate(new View.AccessibilityDelegate() {
            @Override public void onInitializeAccessibilityNodeInfo(View host, AccessibilityNodeInfo info) {
                super.onInitializeAccessibilityNodeInfo(host, info);
                info.setClassName("android.widget.Switch");
                info.setCheckable(true);
                info.setChecked(stateRef[0]);
            }
        });
    }
    private void a11ySegment(final View v, String desc, final boolean selected) {
        v.setContentDescription(desc);
        v.setSelected(selected);
        v.setAccessibilityDelegate(new View.AccessibilityDelegate() {
            @Override public void onInitializeAccessibilityNodeInfo(View host, AccessibilityNodeInfo info) {
                super.onInitializeAccessibilityNodeInfo(host, info);
                info.setClassName("android.widget.Button");
                info.setCheckable(true);
                info.setChecked(selected);
                info.setSelected(selected);
            }
        });
    }
    private void decorative(View v) {
        v.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
    }
    /** Control text cap (ledger 1.5): effective scale capped at 1.35x. */
    private TextView capControl(TextView t, float sp) {
        float fs = fontScale();
        float cap = T_CONTROL_FONT_CAP_PCT / 100f;
        if (fs > cap) t.setTextSize(sp * cap / fs);
        return t;
    }
    /** One accessibility node per row: hide every child subtree (R11). */
    private void mergeRow(LinearLayout r) {
        r.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        for (int i = 0; i < r.getChildCount(); i++)
            r.getChildAt(i).setImportantForAccessibility(
                    View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
    }
    private void heading(TextView t) {
        if (Build.VERSION.SDK_INT >= 28) t.setAccessibilityHeading(true);
    }
    /** Scroll container with a max height (sheet/alert overflow, R15). */
    private ScrollView cappedScroll(final int maxPct) {
        ScrollView sv = new ScrollView(this) {
            @Override protected void onMeasure(int wSpec, int hSpec) {
                int screenH = getResources().getDisplayMetrics().heightPixels;
                int cap = screenH * maxPct / 100;
                super.onMeasure(wSpec, MeasureSpec.makeMeasureSpec(cap, MeasureSpec.AT_MOST));
            }
        };
        sv.setFillViewport(false);
        return sv;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        try { state = new JSONObject(getIntent().getStringExtra("state")); }
        catch (Exception e) { state = new JSONObject(); }
        page = state.optString("page", "settings");
        resolveLang();
        resolveDark();
        build(0);
        /* v306 predictive back, same shape as MainActivity: 14+
           animation callback follows the finger, 33 plain callback,
           pre-33 onBackPressed; goBack order overlay > about >
           finishWithResult (back to the feed, never the launcher). */
        try {
            if (Build.VERSION.SDK_INT >= 34) {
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
                                goBack();
                            }
                        });
            } else if (Build.VERSION.SDK_INT >= 33) {
                getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                        android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
            }
        } catch (Throwable ignored) {}
    }

    /** System dark/fontScale/density change while open: redraw, keep scroll (R14). */
    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        int y = scroll == null ? 0 : scroll.getScrollY();
        resolveLang();
        resolveDark();
        build(y);
    }

    private void resolveDark() {
        String pref = state.optString("theme", "system");
        if ("dark".equals(pref)) dark = true;
        else if ("light".equals(pref)) dark = false;
        else dark = (getResources().getConfiguration().uiMode
                & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    /** Continuous-curvature (superellipse squircle) rounded-rect path.
        Corner quadrant: |x/r|^n + |y/r|^n = 1 with n=4, sampled
        parametrically (offset = r*sign(cos)|cos|^(2/n)) so curvature
        eases into the straight edges instead of jumping like a
        circular arc. Radius >= half the short side degrades to a
        true capsule/circle arc. Paint anti-aliasing gives per-pixel
        coverage on the sampled path. */
    private Path continuousPath(float left, float top, float right,
                                float bottom, float radiusPx) {
        float w = right - left, h = bottom - top;
        float r = Math.min(radiusPx, Math.min(w, h) / 2f);
        Path p = new Path();
        if (r <= 0f) { p.addRect(left, top, right, bottom, Path.Direction.CW); return p; }
        if (r >= Math.min(w, h) / 2f - 0.01f) {
            p.addRoundRect(new RectF(left, top, right, bottom), r, r, Path.Direction.CW);
            return p;
        }
        double exponent = T_CURVE_EXPONENT_X100 / 100.0;
        int steps = Math.max(16, Math.min(48, Math.round(r / 2f)));
        /* corner centres + start angle (deg): TR, BR, BL, TL */
        float[][] corners = {
            {right - r, top + r, -90f}, {right - r, bottom - r, 0f},
            {left + r, bottom - r, 90f}, {left + r, top + r, 180f}};
        p.moveTo(left + r, top);
        for (float[] corner : corners) {
            float cx = corner[0], cy = corner[1];
            for (int i = 0; i <= steps; i++) {
                double a = Math.toRadians(corner[2] + 90.0 * i / steps);
                double cos = Math.cos(a), sin = Math.sin(a);
                float x = cx + (float) (r * Math.signum(cos)
                        * Math.pow(Math.abs(cos), 2.0 / exponent));
                float y = cy + (float) (r * Math.signum(sin)
                        * Math.pow(Math.abs(sin), 2.0 / exponent));
                p.lineTo(x, y);
            }
        }
        p.close();
        return p;
    }

    /** Fill drawable on the continuous-curvature path (solid or
        TL->BR gradient). Outline stays a round-rect approximation
        for elevation shadow only; the visible fill is the squircle. */
    private class ContinuousDrawable extends Drawable {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final float radiusDp;
        private final int[] gradient;
        private Path path;
        ContinuousDrawable(int fillColor, float radiusDp) {
            this.radiusDp = radiusDp; this.gradient = null;
            paint.setColor(fillColor);
        }
        ContinuousDrawable(int[] gradient, float radiusDp) {
            this.radiusDp = radiusDp; this.gradient = gradient;
        }
        @Override protected void onBoundsChange(Rect b) {
            path = continuousPath(b.left, b.top, b.right, b.bottom, dp(radiusDp));
            if (gradient != null) paint.setShader(new LinearGradient(
                    b.left, b.top, b.right, b.bottom, gradient, null,
                    Shader.TileMode.CLAMP));
        }
        @Override public void draw(Canvas c) {
            if (path == null) onBoundsChange(getBounds());
            c.drawPath(path, paint);
        }
        @Override public void getOutline(Outline outline) {
            Rect b = getBounds();
            float r = Math.min(dp(radiusDp), Math.min(b.width(), b.height()) / 2f);
            outline.setRoundRect(b, r);
        }
        @Override public void setAlpha(int alpha) { paint.setAlpha(alpha); }
        @Override public void setColorFilter(android.graphics.ColorFilter cf) {
            paint.setColorFilter(cf);
        }
        @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
    }


    /** Card container clipping children to the SAME superellipse as
        its fill, on every API level (dispatchDraw clipPath).
        clipToOutline would clip to the round-rect outline
        approximation and cut the fuller continuous corner back to
        a circular arc; Outline.setPath is API 30+ only. Elevation
        shadow still uses the drawable outline approximation. */
    private class SquircleLayout extends LinearLayout {
        private final float radiusDp;
        SquircleLayout(float radiusDp) {
            super(SettingsActivity.this);
            this.radiusDp = radiusDp;
            setOrientation(LinearLayout.VERTICAL);
            setBackground(rounded(surface(), radiusDp));
        }
        @Override protected void dispatchDraw(Canvas c) {
            int save = c.save();
            c.clipPath(continuousPath(0, 0, getWidth(), getHeight(),
                    dp(radiusDp)));
            super.dispatchDraw(c);
            c.restoreToCount(save);
        }
    }

    private Drawable rounded(int fillColor, float radiusDp) {
        return new ContinuousDrawable(fillColor, radiusDp);
    }

    private void build(final int restoreScrollY) {
        overlay = null; /* rebuild: no stale overlay on the old root */
        root = new FrameLayout(this);
        root.setBackgroundColor(bg());
        scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        FrameLayout wrap = new FrameLayout(this);
        content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        float widthDp = getResources().getDisplayMetrics().widthPixels
                / getResources().getDisplayMetrics().density;
        /* Full-bleed: content itself has no side padding; rows carry
           the 16dp margin so group hairlines run edge to edge. */
        content.setPadding(0, dp(T_TOP_BAR_HEIGHT), 0, dp(T_PAGE_BOTTOM_PAD));
        FrameLayout.LayoutParams contentLp = new FrameLayout.LayoutParams(
                widthDp >= T_WIDE_BREAKPOINT ? dp(T_CONTENT_MAX_WIDTH) : -1, -2);
        contentLp.gravity = Gravity.CENTER_HORIZONTAL;
        wrap.addView(content, contentLp);
        scroll.addView(wrap);
        root.addView(scroll, new FrameLayout.LayoutParams(-1, -1));
        /* Top bar 52dp: back + 22sp Bold title LEFT at label x64,
           opaque page bg, 1px hairline at the bottom. Always visible. */
        FrameLayout bar = new FrameLayout(this);
        topBar = bar;
        bar.setBackgroundColor(bg());
        View barHairline = new View(this);
        barHairlineView = barHairline;
        barHairline.setBackgroundColor(hairline());
        decorative(barHairline);
        FrameLayout.LayoutParams hairLp = new FrameLayout.LayoutParams(-1, T_HAIRLINE_PX);
        hairLp.gravity = Gravity.BOTTOM;
        bar.addView(barHairline, hairLp);
        IconView back = new IconView("back", label(), true);
        int backPad = (T_BACK_HIT - T_BACK_GLYPH) / 2;
        back.setPadding(dp(backPad), dp(backPad), dp(backPad), dp(backPad));
        backView = back;
        a11yButton(back, t("返回", "Back"));
        back.setOnTouchListener((view, ev) -> {
            if (ev.getActionMasked() == MotionEvent.ACTION_DOWN)
                view.setBackground(rounded(pressed(), T_BACK_HIT / 2f));
            else if (ev.getActionMasked() == MotionEvent.ACTION_UP
                    || ev.getActionMasked() == MotionEvent.ACTION_CANCEL)
                view.setBackground(null);
            return false;
        });
        back.setClickable(true);
        back.setOnClickListener(v -> goBack());
        FrameLayout.LayoutParams backLp = new FrameLayout.LayoutParams(dp(T_BACK_HIT), dp(T_BACK_HIT));
        backLp.gravity = Gravity.START | Gravity.CENTER_VERTICAL;
        int columnInset = widthDp >= T_WIDE_BREAKPOINT
                ? Math.round((widthDp - T_CONTENT_MAX_WIDTH) / 2f) : 0;
        baseColumnInset = columnInset;
        /* Wide screens: top-bar hairline spans the content column,
           same length as the group hairlines inside it. */
        hairLp.leftMargin = dp(columnInset);
        hairLp.rightMargin = dp(columnInset);
        backLp.leftMargin = dp(columnInset + T_PAGE_MARGIN);
        bar.addView(back, backLp);
        navTitle = capControl(pageTitle("about".equals(page) ? t("关于", "About") : t("设置", "Settings")), T_TITLE_SP);
        heading(navTitle);
        navTitle.setGravity(Gravity.START);
        FrameLayout.LayoutParams navLp = new FrameLayout.LayoutParams(-2, -2);
        navLp.gravity = Gravity.START | Gravity.CENTER_VERTICAL;
        navLp.leftMargin = dp(columnInset + T_LABEL_X);
        bar.addView(navTitle, navLp);
        FrameLayout.LayoutParams barLp = new FrameLayout.LayoutParams(
                -1, dp(T_TOP_BAR_HEIGHT));
        barLp.gravity = Gravity.TOP;
        root.addView(bar, barLp);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets bars = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()
                                | WindowInsets.Type.ime());
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                updateBarInset(bars.left, bars.right);
                return WindowInsets.CONSUMED;
            });
            root.requestApplyInsets();
        }
        setContentView(root);
        try {
            getWindow().setStatusBarColor(bg());
            getWindow().setNavigationBarColor(bg());
            if (Build.VERSION.SDK_INT >= 30) {
                int mask = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                getWindow().getInsetsController().setSystemBarsAppearance(dark ? 0 : mask, mask);
            }
        } catch (Throwable ignored) {}
        render();
        if (restoreScrollY > 0) scroll.post(() -> scroll.scrollTo(0, restoreScrollY));
    }

    /** Wide column inset must discount the insets padding, or the
        top-bar title drifts from the content column in landscape. */
    private void updateBarInset(int leftPx, int rightPx) {
        float density = getResources().getDisplayMetrics().density;
        float effWidthDp = getResources().getDisplayMetrics().widthPixels / density
                - (leftPx + rightPx) / density;
        int inset = effWidthDp >= T_WIDE_BREAKPOINT
                ? Math.round((effWidthDp - T_CONTENT_MAX_WIDTH) / 2f) : 0;
        baseColumnInset = inset;
        if (backView != null && backView.getLayoutParams() instanceof FrameLayout.LayoutParams)
            ((FrameLayout.LayoutParams) backView.getLayoutParams()).leftMargin
                    = dp(inset + T_PAGE_MARGIN);
        if (navTitle != null && navTitle.getLayoutParams() instanceof FrameLayout.LayoutParams)
            ((FrameLayout.LayoutParams) navTitle.getLayoutParams()).leftMargin
                    = dp(inset + T_LABEL_X);
        if (barHairlineView != null
                && barHairlineView.getLayoutParams() instanceof FrameLayout.LayoutParams) {
            FrameLayout.LayoutParams lp =
                    (FrameLayout.LayoutParams) barHairlineView.getLayoutParams();
            lp.leftMargin = dp(inset); lp.rightMargin = dp(inset);
        }
    }
    @Override protected void onDestroy() {
        UpdateManager.unregisterReceiver(this); /* v287 A21 */
        super.onDestroy();
    }
    private void goBack() {
        if (overlay != null) { dismissOverlay(); return; }
        if ("about".equals(page)) {
            page = "settings"; navTitle.setText(t("设置", "Settings")); render();
            scroll.post(() -> scroll.scrollTo(0, settingsScrollY)); return;
        }
        finishWithResult();
    }
    @Override public void onBackPressed() { goBack(); }

    private void resetBackTransform() {
        if (root == null) return;
        root.setScaleX(1f); root.setScaleY(1f); root.setTranslationX(0f);
    }

    private void finishWithResult() {
        try {
            state.put("actions", actions);
            Intent i = new Intent();
            i.putExtra("state", state.toString());
            setResult(RESULT_OK, i);
            getSharedPreferences("gitgit", MODE_PRIVATE).edit()
                    .putString("nativePrefs", state.toString()).apply();
        } catch (Exception ignored) {}
        finish();
    }

    /* ---------- Octicons row icons (primer/octicons, MIT, (c) GitHub, Inc.) ----------
       Official 16-grid SVG path data only; no hand-drawn glyphs, no text icons.
       Registry: design/octicons-registry-v282.md. Neutral tile 32dp r7 +
       monochrome glyph 19dp (research v283, Play Android Home). */
    private static final java.util.HashMap<String, String> OCT = new java.util.HashMap<>();
    static {
        OCT.put("star", "M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z");
        OCT.put("fork", "M5 5.372v.878c0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75v-.878a2.25 2.25 0 1 1 1.5 0v.878a2.25 2.25 0 0 1-2.25 2.25h-1.5v2.128a2.251 2.251 0 1 1-1.5 0V8.5h-1.5A2.25 2.25 0 0 1 3.5 6.25v-.878a2.25 2.25 0 1 1 1.5 0ZM5 3.25a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0Zm6.75.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm-3 8.75a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0Z");
        OCT.put("code", "m11.28 3.22 4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.749.749 0 0 1-1.275-.326.749.749 0 0 1 .215-.734L13.94 8l-3.72-3.72a.749.749 0 0 1 .326-1.275.749.749 0 0 1 .734.215Zm-6.56 0a.751.751 0 0 1 1.042.018.751.751 0 0 1 .018 1.042L2.06 8l3.72 3.72a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215L.47 8.53a.75.75 0 0 1 0-1.06Z");
        OCT.put("github", "M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656");
        OCT.put("search", "M10.68 11.74a6 6 0 0 1-7.922-8.982 6 6 0 0 1 8.982 7.922l3.04 3.04a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215ZM11.5 7a4.499 4.499 0 1 0-8.997 0A4.499 4.499 0 0 0 11.5 7Z");
        OCT.put("bell", "M8 16a2 2 0 0 0 1.985-1.75c.017-.137-.097-.25-.235-.25h-3.5c-.138 0-.252.113-.235.25A2 2 0 0 0 8 16ZM3 5a5 5 0 0 1 10 0v2.947c0 .05.015.098.042.139l1.703 2.555A1.519 1.519 0 0 1 13.482 13H2.518a1.516 1.516 0 0 1-1.263-2.36l1.703-2.554A.255.255 0 0 0 3 7.947Zm5-3.5A3.5 3.5 0 0 0 4.5 5v2.947c0 .346-.102.683-.294.97l-1.703 2.556a.017.017 0 0 0-.003.01l.001.006c0 .002.002.004.004.006l.006.004.007.001h10.964l.007-.001.006-.004.004-.006.001-.007a.017.017 0 0 0-.003-.01l-1.703-2.554a1.745 1.745 0 0 1-.294-.97V5A3.5 3.5 0 0 0 8 1.5Z");
        OCT.put("compass", "M14.184 1.143v-.001l1.422 2.464a1.75 1.75 0 0 1-.757 2.451L3.104 11.713a1.75 1.75 0 0 1-2.275-.702l-.447-.775a1.75 1.75 0 0 1 .53-2.32L11.682.573a1.748 1.748 0 0 1 2.502.57Zm-4.709 9.32h-.001l2.644 3.863a.75.75 0 1 1-1.238.848l-1.881-2.75v2.826a.75.75 0 0 1-1.5 0v-2.826l-1.881 2.75a.75.75 0 1 1-1.238-.848l2.049-2.992a.746.746 0 0 1 .293-.253l1.809-.87a.749.749 0 0 1 .944.252ZM9.436 3.92h-.001l-4.97 3.39.942 1.63 5.42-2.61Zm3.091-2.108h.001l-1.85 1.26 1.505 2.605 2.016-.97a.247.247 0 0 0 .13-.151.247.247 0 0 0-.022-.199l-1.422-2.464a.253.253 0 0 0-.161-.119.254.254 0 0 0-.197.038ZM1.756 9.157a.25.25 0 0 0-.075.33l.447.775a.25.25 0 0 0 .325.1l1.598-.769-.83-1.436-1.465 1Z");
        OCT.put("clock", "M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Zm7-3.25v2.992l2.028.812a.75.75 0 0 1-.557 1.392l-2.5-1A.751.751 0 0 1 7 8.25v-3.5a.75.75 0 0 1 1.5 0Z");
        OCT.put("bookmark", "M3 2.75C3 1.784 3.784 1 4.75 1h6.5c.966 0 1.75.784 1.75 1.75v11.5a.75.75 0 0 1-1.227.579L8 11.722l-3.773 3.107A.751.751 0 0 1 3 14.25Zm1.75-.25a.25.25 0 0 0-.25.25v9.91l3.023-2.489a.75.75 0 0 1 .954 0l3.023 2.49V2.75a.25.25 0 0 0-.25-.25Z");
        OCT.put("person", "M10.561 8.073a6.005 6.005 0 0 1 3.432 5.142.75.75 0 1 1-1.498.07 4.5 4.5 0 0 0-8.99 0 .75.75 0 0 1-1.498-.07 6.004 6.004 0 0 1 3.431-5.142 3.999 3.999 0 1 1 5.123 0ZM10.5 5a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0Z");
        OCT.put("info", "M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8Zm8-6.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM6.5 7.75A.75.75 0 0 1 7.25 7h1a.75.75 0 0 1 .75.75v2.75h.25a.75.75 0 0 1 0 1.5h-2a.75.75 0 0 1 0-1.5h.25v-2h-.25a.75.75 0 0 1-.75-.75ZM8 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z");
        OCT.put("gear", "M8 0a8.2 8.2 0 0 1 .701.031C9.444.095 9.99.645 10.16 1.29l.288 1.107c.018.066.079.158.212.224.231.114.454.243.668.386.123.082.233.09.299.071l1.103-.303c.644-.176 1.392.021 1.82.63.27.385.506.792.704 1.218.315.675.111 1.422-.364 1.891l-.814.806c-.049.048-.098.147-.088.294.016.257.016.515 0 .772-.01.147.038.246.088.294l.814.806c.475.469.679 1.216.364 1.891a7.977 7.977 0 0 1-.704 1.217c-.428.61-1.176.807-1.82.63l-1.102-.302c-.067-.019-.177-.011-.3.071a5.909 5.909 0 0 1-.668.386c-.133.066-.194.158-.211.224l-.29 1.106c-.168.646-.715 1.196-1.458 1.26a8.006 8.006 0 0 1-1.402 0c-.743-.064-1.289-.614-1.458-1.26l-.289-1.106c-.018-.066-.079-.158-.212-.224a5.738 5.738 0 0 1-.668-.386c-.123-.082-.233-.09-.299-.071l-1.103.303c-.644.176-1.392-.021-1.82-.63a8.12 8.12 0 0 1-.704-1.218c-.315-.675-.111-1.422.363-1.891l.815-.806c.05-.048.098-.147.088-.294a6.214 6.214 0 0 1 0-.772c.01-.147-.038-.246-.088-.294l-.815-.806C.635 6.045.431 5.298.746 4.623a7.92 7.92 0 0 1 .704-1.217c.428-.61 1.176-.807 1.82-.63l1.102.302c.067.019.177.011.3-.071.214-.143.437-.272.668-.386.133-.066.194-.158.211-.224l.29-1.106C6.009.645 6.556.095 7.299.03 7.53.01 7.764 0 8 0Zm-.571 1.525c-.036.003-.108.036-.137.146l-.289 1.105c-.147.561-.549.967-.998 1.189-.173.086-.34.183-.5.29-.417.278-.97.423-1.529.27l-1.103-.303c-.109-.03-.175.016-.195.045-.22.312-.412.644-.573.99-.014.031-.021.11.059.19l.815.806c.411.406.562.957.53 1.456a4.709 4.709 0 0 0 0 .582c.032.499-.119 1.05-.53 1.456l-.815.806c-.081.08-.073.159-.059.19.162.346.353.677.573.989.02.03.085.076.195.046l1.102-.303c.56-.153 1.113-.008 1.53.27.161.107.328.204.501.29.447.222.85.629.997 1.189l.289 1.105c.029.109.101.143.137.146a6.6 6.6 0 0 0 1.142 0c.036-.003.108-.036.137-.146l.289-1.105c.147-.561.549-.967.998-1.189.173-.086.34-.183.5-.29.417-.278.97-.423 1.529-.27l1.103.303c.109.029.175-.016.195-.045.22-.313.411-.644.573-.99.014-.031.021-.11-.059-.19l-.815-.806c-.411-.406-.562-.957-.53-1.456a4.709 4.709 0 0 0 0-.582c-.032-.499.119-1.05.53-1.456l.815-.806c.081-.08.073-.159.059-.19a6.464 6.464 0 0 0-.573-.989c-.02-.03-.085-.076-.195-.046l-1.102.303c-.56.153-1.113.008-1.53-.27a4.44 4.44 0 0 0-.501-.29c-.447-.222-.85-.629-.997-1.189l-.289-1.105c-.029-.11-.101-.143-.137-.146a6.6 6.6 0 0 0-1.142 0ZM11 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM9.5 8a1.5 1.5 0 1 0-3.001.001A1.5 1.5 0 0 0 9.5 8Z");
        OCT.put("back", "M9.78 12.78a.75.75 0 0 1-1.06 0L4.47 8.53a.75.75 0 0 1 0-1.06l4.25-4.25a.751.751 0 0 1 1.042.018.751.751 0 0 1 .018 1.042L6.06 8l3.72 3.72a.75.75 0 0 1 0 1.06Z");
        OCT.put("check", "M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.751.751 0 0 1 .018-1.042.751.751 0 0 1 1.042-.018L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0Z");
        OCT.put("detail", "M5.75 2.5h8.5a.75.75 0 0 1 0 1.5h-8.5a.75.75 0 0 1 0-1.5Zm0 5h8.5a.75.75 0 0 1 0 1.5h-8.5a.75.75 0 0 1 0-1.5Zm0 5h8.5a.75.75 0 0 1 0 1.5h-8.5a.75.75 0 0 1 0-1.5ZM2 14a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm1-6a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM2 4a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z");
        OCT.put("translate", "M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM5.78 8.75a9.64 9.64 0 0 0 1.363 4.177c.255.426.542.832.857 1.215.245-.296.551-.705.857-1.215A9.64 9.64 0 0 0 10.22 8.75Zm4.44-1.5a9.64 9.64 0 0 0-1.363-4.177c-.307-.51-.612-.919-.857-1.215a9.927 9.927 0 0 0-.857 1.215A9.64 9.64 0 0 0 5.78 7.25Zm-5.944 1.5H1.543a6.507 6.507 0 0 0 4.666 5.5c-.123-.181-.24-.365-.352-.552-.715-1.192-1.437-2.874-1.581-4.948Zm-2.733-1.5h2.733c.144-2.074.866-3.756 1.58-4.948.12-.197.237-.381.353-.552a6.507 6.507 0 0 0-4.666 5.5Zm10.181 1.5c-.144 2.074-.866 3.756-1.58 4.948-.12.197-.237.381-.353.552a6.507 6.507 0 0 0 4.666-5.5Zm2.733-1.5a6.507 6.507 0 0 0-4.666-5.5c.123.181.24.365.353.552.714 1.192 1.436 2.874 1.58 4.948Z");
        OCT.put("homePlus", "M6.906.664a1.749 1.749 0 0 1 2.187 0l5.25 4.2c.415.332.657.835.657 1.367v7.019A1.75 1.75 0 0 1 13.25 15h-3.5a.75.75 0 0 1-.75-.75V9H7v5.25a.75.75 0 0 1-.75.75h-3.5A1.75 1.75 0 0 1 1 13.25V6.23c0-.531.242-1.034.657-1.366l5.25-4.2Zm1.25 1.171a.25.25 0 0 0-.312 0l-5.25 4.2a.25.25 0 0 0-.094.196v7.019c0 .138.112.25.25.25H5.5V8.25a.75.75 0 0 1 .75-.75h3.5a.75.75 0 0 1 .75.75v5.25h2.75a.25.25 0 0 0 .25-.25V6.23a.25.25 0 0 0-.094-.195Z");
        OCT.put("comment", "M1 2.75C1 1.784 1.784 1 2.75 1h10.5c.966 0 1.75.784 1.75 1.75v7.5A1.75 1.75 0 0 1 13.25 12H9.06l-2.573 2.573A1.458 1.458 0 0 1 4 13.543V12H2.75A1.75 1.75 0 0 1 1 10.25Zm1.75-.25a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h2a.75.75 0 0 1 .75.75v2.19l2.72-2.72a.749.749 0 0 1 .53-.22h4.5a.25.25 0 0 0 .25-.25v-7.5a.25.25 0 0 0-.25-.25Z");
        OCT.put("book", "M0 1.75A.75.75 0 0 1 .75 1h4.253c1.227 0 2.317.59 3 1.501A3.743 3.743 0 0 1 11.006 1h4.245a.75.75 0 0 1 .75.75v10.5a.75.75 0 0 1-.75.75h-4.507a2.25 2.25 0 0 0-1.591.659l-.622.621a.75.75 0 0 1-1.06 0l-.622-.621A2.25 2.25 0 0 0 5.258 13H.75a.75.75 0 0 1-.75-.75Zm7.251 10.324.004-5.073-.002-2.253A2.25 2.25 0 0 0 5.003 2.5H1.5v9h3.757a3.75 3.75 0 0 1 1.994.574ZM8.755 4.75l-.004 7.322a3.752 3.752 0 0 1 1.992-.572H14.5v-9h-3.495a2.25 2.25 0 0 0-2.25 2.25Z");
        OCT.put("chevron", "M6.22 3.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L9.94 8 6.22 4.28a.75.75 0 0 1 0-1.06Z");
        OCT.put("heart", "m8 14.25.345.666a.75.75 0 0 1-.69 0l-.008-.004-.018-.01a7 7 0 0 1-.31-.17 22 22 0 0 1-3.434-2.414C2.045 10.731 0 8.35 0 5.5 0 2.836 2.086 1 4.25 1 5.797 1 7.153 1.802 8 3.02 8.847 1.802 10.203 1 11.75 1 13.914 1 16 2.836 16 5.5c0 2.85-2.045 5.231-3.885 6.818a22 22 0 0 1-3.744 2.584l-.018.01-.006.003h-.002ZM4.25 2.5c-1.336 0-2.75 1.164-2.75 3 0 2.15 1.58 4.144 3.365 5.682A20.6 20.6 0 0 0 8 13.393a20.6 20.6 0 0 0 3.135-2.211C12.92 9.644 14.5 7.65 14.5 5.5c0-1.836-1.414-3-2.75-3-1.373 0-2.609.986-3.029 2.456a.749.749 0 0 1-1.442 0C6.859 3.486 5.623 2.5 4.25 2.5Z");
        OCT.put("download", "M7.47 10.78a.75.75 0 0 0 1.06 0l3.75-3.75a.75.75 0 0 0-1.06-1.06L8.75 8.44V1.75a.75.75 0 0 0-1.5 0v6.69L4.78 5.97a.75.75 0 0 0-1.06 1.06l3.75 3.75ZM3.75 13a.75.75 0 0 0 0 1.5h8.5a.75.75 0 0 0 0-1.5h-8.5Z");
        OCT.put("mail", "M1.75 2h12.5c.966 0 1.75.784 1.75 1.75v8.5A1.75 1.75 0 0 1 14.25 14H1.75A1.75 1.75 0 0 1 0 12.25v-8.5C0 2.784.784 2 1.75 2M1.5 12.251c0 .138.112.25.25.25h12.5a.25.25 0 0 0 .25-.25V5.809L8.38 9.397a.75.75 0 0 1-.76 0L1.5 5.809Zm13-8.181v-.32a.25.25 0 0 0-.25-.25H1.75a.25.25 0 0 0-.25.25v.32L8 7.88Z");
        OCT.put("shield", "M7.467.133a1.75 1.75 0 0 1 1.066 0l5.25 1.68A1.75 1.75 0 0 1 15 3.48V7c0 1.566-.32 3.182-1.303 4.682-.983 1.498-2.585 2.813-5.032 3.855a1.7 1.7 0 0 1-1.33 0c-2.447-1.042-4.049-2.357-5.032-3.855C1.32 10.182 1 8.566 1 7V3.48a1.75 1.75 0 0 1 1.217-1.667Zm.61 1.429a.25.25 0 0 0-.153 0l-5.25 1.68a.25.25 0 0 0-.174.238V7c0 1.358.275 2.666 1.057 3.86.784 1.194 2.121 2.34 4.366 3.297a.2.2 0 0 0 .154 0c2.245-.956 3.582-2.104 4.366-3.298C13.225 9.666 13.5 8.36 13.5 7V3.48a.25.25 0 0 0-.174-.237ZM8.75 4.75v3a.75.75 0 0 1-1.5 0v-3a.75.75 0 0 1 1.5 0M9 10.5a1 1 0 1 1-2 0a1 1 0 0 1 2 0Z");
        OCT.put("sync", "M1.705 8.005a.75.75 0 0 1 .834.656a5.5 5.5 0 0 0 9.592 2.97l-1.204-1.204a.25.25 0 0 1 .177-.427h3.646a.25.25 0 0 1 .25.25v3.646a.25.25 0 0 1-.427.177l-1.38-1.38A7.002 7.002 0 0 1 1.05 8.84a.75.75 0 0 1 .656-.834ZM8 2.5a5.5 5.5 0 0 0-4.131 1.869l1.204 1.204A.25.25 0 0 1 4.896 6H1.25A.25.25 0 0 1 1 5.75V2.104a.25.25 0 0 1 .427-.177l1.38 1.38A7.002 7.002 0 0 1 14.95 7.16a.75.75 0 0 1-1.49.178A5.5 5.5 0 0 0 8 2.5Z");
        OCT.put("signOut", "M2 2.75C2 1.784 2.784 1 3.75 1h2.5a.75.75 0 0 1 0 1.5h-2.5a.25.25 0 0 0-.25.25v10.5c0 .138.112.25.25.25h2.5a.75.75 0 0 1 0 1.5h-2.5A1.75 1.75 0 0 1 2 13.25Zm10.44 4.5-1.97-1.97a.749.749 0 0 1 .326-1.275.75.75 0 0 1 .734.215l3.25 3.25a.75.75 0 0 1 0 1.06l-3.25 3.25a.749.749 0 0 1-1.275-.326.75.75 0 0 1 .215-.734l1.97-1.97H6.75a.75.75 0 0 1 0-1.5Z");
        OCT.put("moon", "M9.598 1.591a.75.75 0 0 1 .785-.175a7.001 7.001 0 1 1-8.967 8.967a.75.75 0 0 1 .961-.96a5.5 5.5 0 0 0 7.046-7.046a.75.75 0 0 1 .175-.786m1.616 1.945a7 7 0 0 1-7.678 7.678a5.499 5.499 0 1 0 7.678-7.678");
        OCT.put("database", "M1 3.5c0-.626.292-1.165.7-1.59c.406-.422.956-.767 1.579-1.041C4.525.32 6.195 0 8 0s3.475.32 4.722.869c.622.274 1.172.62 1.578 1.04c.408.426.7.965.7 1.591v9c0 .626-.292 1.165-.7 1.59c-.406.422-.956.767-1.579 1.041C11.476 15.68 9.806 16 8 16c-1.805 0-3.475-.32-4.721-.869c-.623-.274-1.173-.62-1.579-1.04c-.408-.426-.7-.965-.7-1.591Zm1.5 0c0 .133.058.318.282.551c.227.237.591.483 1.101.707C4.898 5.205 6.353 5.5 8 5.5s3.101-.295 4.118-.742c.508-.224.873-.471 1.1-.708c.224-.232.282-.417.282-.55s-.058-.318-.282-.551c-.227-.237-.591-.483-1.101-.707C11.102 1.795 9.647 1.5 8 1.5s-3.101.295-4.118.742c-.508.224-.873.471-1.1.708c-.224.232-.282.417-.282.55m0 4.5c0 .133.058.318.282.551c.227.237.591.483 1.101.707C4.898 9.705 6.353 10 8 10s3.101-.295 4.118-.742c.508-.224.873-.471 1.1-.708c.224-.232.282-.417.282-.55V5.724c-.241.15-.503.286-.778.407C11.475 6.68 9.805 7 8 7s-3.475-.32-4.721-.869a6 6 0 0 1-.779-.407Zm0 2.225V12.5c0 .133.058.318.282.55c.227.237.592.484 1.1.708c1.016.447 2.471.742 4.118.742s3.102-.295 4.117-.742c.51-.224.874-.47 1.101-.707c.224-.233.282-.418.282-.551v-2.275c-.241.15-.503.285-.778.406c-1.247.549-2.917.869-4.722.869s-3.475-.32-4.721-.869a6 6 0 0 1-.779-.406");
        OCT.put("flame", "M9.533.753V.752c.217 2.385 1.463 3.626 2.653 4.81C13.37 6.74 14.498 7.863 14.498 10c0 3.5-3 6-6.5 6S1.5 13.512 1.5 10c0-1.298.536-2.56 1.425-3.286c.376-.308.862 0 1.035.454C4.46 8.487 5.581 8.419 6 8c.282-.282.341-.811-.003-1.5C4.34 3.187 7.035.75 8.77.146c.39-.137.726.194.763.607M7.998 14.5c2.832 0 5-1.98 5-4.5c0-1.463-.68-2.19-1.879-3.383l-.036-.037c-1.013-1.008-2.3-2.29-2.834-4.434c-.322.256-.63.579-.864.953c-.432.696-.621 1.58-.046 2.73c.473.947.67 2.284-.278 3.232c-.61.61-1.545.84-2.403.633a2.8 2.8 0 0 1-1.436-.874A3.2 3.2 0 0 0 3 10c0 2.53 2.164 4.5 4.998 4.5");
        OCT.put("megaphone", "M3.25 9a.75.75 0 0 1 .75.75c0 2.142.456 3.828.733 4.653a.12.12 0 0 0 .05.064a.2.2 0 0 0 .117.033h1.31c.085 0 .18-.042.258-.152a.45.45 0 0 0 .075-.366A16.7 16.7 0 0 1 6 9.75a.75.75 0 0 1 1.5 0c0 1.588.25 2.926.494 3.85c.293 1.113-.504 2.4-1.783 2.4H4.9c-.686 0-1.35-.41-1.589-1.12A16.4 16.4 0 0 1 2.5 9.75A.75.75 0 0 1 3.25 9M0 6a4 4 0 0 1 4-4h2.75a.75.75 0 0 1 .75.75v6.5a.75.75 0 0 1-.75.75H4a4 4 0 0 1-4-4m4-2.5a2.5 2.5 0 1 0 0 5h2v-5ZM15.59.082A.75.75 0 0 1 16 .75v10.5a.75.75 0 0 1-1.189.608l-.002-.001h.001l-.014-.01a6 6 0 0 0-.422-.25a10.6 10.6 0 0 0-1.469-.64C11.576 10.484 9.536 10 6.75 10a.75.75 0 0 1 0-1.5c2.964 0 5.174.516 6.658 1.043c.423.151.787.302 1.092.443V2.014c-.305.14-.669.292-1.092.443C11.924 2.984 9.713 3.5 6.75 3.5a.75.75 0 0 1 0-1.5c2.786 0 4.826-.484 6.155-.957c.665-.236 1.154-.47 1.47-.64q.216-.116.421-.25l.014-.01a.75.75 0 0 1 .78-.061");
        OCT.put("zap", "M9.504.43a1.516 1.516 0 0 1 2.437 1.713L10.415 5.5h2.123c1.57 0 2.346 1.909 1.22 3.004l-7.34 7.142a1.25 1.25 0 0 1-.871.354h-.302a1.25 1.25 0 0 1-1.157-1.723L5.633 10.5H3.462c-1.57 0-2.346-1.909-1.22-3.004zm1.047 1.074L3.286 8.571A.25.25 0 0 0 3.462 9H6.75a.75.75 0 0 1 .694 1.034l-1.713 4.188l6.982-6.793A.25.25 0 0 0 12.538 7H9.25a.75.75 0 0 1-.683-1.06l2.008-4.418l.003-.006l-.004-.009l-.006-.006l-.008-.001q-.005 0-.009.004");
        OCT.put("rocket", "M14.064 0h.186C15.216 0 16 .784 16 1.75v.186a8.75 8.75 0 0 1-2.564 6.186l-.458.459q-.472.471-.979.904v3.207c0 .608-.315 1.172-.833 1.49l-2.774 1.707a.75.75 0 0 1-1.11-.418l-.954-3.102a1 1 0 0 1-.145-.125L3.754 9.816a1 1 0 0 1-.124-.145L.528 8.717a.75.75 0 0 1-.418-1.11l1.71-2.774A1.75 1.75 0 0 1 3.31 4h3.204q.433-.508.904-.979l.459-.458A8.75 8.75 0 0 1 14.064 0M8.938 3.623h-.002l-.458.458c-.76.76-1.437 1.598-2.02 2.5l-1.5 2.317l2.143 2.143l2.317-1.5c.902-.583 1.74-1.26 2.499-2.02l.459-.458a7.25 7.25 0 0 0 2.123-5.127V1.75a.25.25 0 0 0-.25-.25h-.186a7.25 7.25 0 0 0-5.125 2.123M3.56 14.56c-.732.732-2.334 1.045-3.005 1.148a.23.23 0 0 1-.201-.064a.23.23 0 0 1-.064-.201c.103-.671.416-2.273 1.15-3.003a1.502 1.502 0 1 1 2.12 2.12m6.94-3.935q-.132.09-.266.175l-2.35 1.521l.548 1.783l1.949-1.2a.25.25 0 0 0 .119-.213ZM3.678 8.116L5.2 5.766q.087-.135.176-.266H3.309a.25.25 0 0 0-.213.119l-1.2 1.95ZM12 5a1 1 0 1 1-2 0a1 1 0 0 1 2 0");
        OCT.put("people", "M2 5.5a3.5 3.5 0 1 1 5.898 2.549 5.508 5.508 0 0 1 3.034 4.084.75.75 0 1 1-1.482.235 4 4 0 0 0-7.9 0 .75.75 0 1 1-1.482-.236A5.507 5.507 0 0 1 3.102 8.05 3.493 3.493 0 0 1 2 5.5ZM11 4a3.001 3.001 0 0 1 2.22 5.018 5.01 5.01 0 0 1 2.56 3.012.749.749 0 0 1-.885.954.752.752 0 0 1-.549-.514 3.507 3.507 0 0 0-2.522-2.372.75.75 0 0 1-.574-.73v-.352a.75.75 0 0 1 .416-.672A1.5 1.5 0 0 0 11 5.5.75.75 0 0 1 11 4Zm-5.5-.5a2 2 0 1 0-.001 3.999A2 2 0 0 0 5.5 3.5Z");
        OCT.put("share", "M15 3a3 3 0 0 1-5.175 2.066l-3.92 2.179a2.994 2.994 0 0 1 0 1.51l3.92 2.179a3 3 0 1 1-.73 1.31l-3.92-2.178a3 3 0 1 1 0-4.133l3.92-2.178A3 3 0 1 1 15 3Zm-1.5 10a1.5 1.5 0 1 0-3.001.001A1.5 1.5 0 0 0 13.5 13Zm-9-5a1.5 1.5 0 1 0-3.001.001A1.5 1.5 0 0 0 4.5 8Zm9-5a1.5 1.5 0 1 0-3.001.001A1.5 1.5 0 0 0 13.5 3Z");
        OCT.put("external", "M3.75 2h3.5a.75.75 0 0 1 0 1.5h-3.5a.25.25 0 0 0-.25.25v8.5c0 .138.112.25.25.25h8.5a.25.25 0 0 0 .25-.25v-3.5a.75.75 0 0 1 1.5 0v3.5A1.75 1.75 0 0 1 12.25 14h-8.5A1.75 1.75 0 0 1 2 12.25v-8.5C2 2.784 2.784 2 3.75 2Zm6.854-1h3.646a.25.25 0 0 1 .25.25v3.646a.25.25 0 0 1-.427.177L12.03 3.03 9.28 5.78a.75.75 0 0 1-1.06-1.06l2.75-2.75-1.043-1.043A.25.25 0 0 1 10.604 1Z");
        OCT.put("tools", "M5.433 2.304A4.492 4.492 0 0 0 3.5 6c0 1.598.832 3.002 2.09 3.802.518.328.929.923.902 1.64v.008l-.164 3.337a.75.75 0 1 1-1.498-.073l.163-3.33c.002-.085-.05-.216-.207-.316A5.996 5.996 0 0 1 2 6a5.993 5.993 0 0 1 2.567-4.92 1.482 1.482 0 0 1 1.673-.04c.462.296.76.827.76 1.423v2.82c0 .082.041.16.11.206l.75.51a.25.25 0 0 0 .28 0l.75-.51A.249.249 0 0 0 9 5.282V2.463c0-.596.298-1.127.76-1.423a1.482 1.482 0 0 1 1.673.04A5.993 5.993 0 0 1 14 6a5.996 5.996 0 0 1-2.786 5.068c-.157.1-.209.23-.207.315l.163 3.33a.752.752 0 0 1-1.094.714.75.75 0 0 1-.404-.64l-.164-3.345c-.027-.717.384-1.312.902-1.64A4.495 4.495 0 0 0 12.5 6a4.492 4.492 0 0 0-1.933-3.696c-.024.017-.067.067-.067.16v2.818a1.75 1.75 0 0 1-.767 1.448l-.75.51a1.75 1.75 0 0 1-1.966 0l-.75-.51A1.75 1.75 0 0 1 5.5 5.282V2.463c0-.092-.043-.142-.067-.159Z");
        OCT.put("terminal", "M0 2.75C0 1.784.784 1 1.75 1h12.5c.966 0 1.75.784 1.75 1.75v10.5A1.75 1.75 0 0 1 14.25 15H1.75A1.75 1.75 0 0 1 0 13.25Zm1.75-.25a.25.25 0 0 0-.25.25v10.5c0 .138.112.25.25.25h12.5a.25.25 0 0 0 .25-.25V2.75a.25.25 0 0 0-.25-.25ZM7.25 8a.75.75 0 0 1-.22.53l-2.25 2.25a.749.749 0 0 1-1.275-.326.75.75 0 0 1 .215-.734L5.44 8 3.72 6.28a.749.749 0 0 1 .326-1.275.75.75 0 0 1 .734.215l2.25 2.25c.141.14.22.331.22.53m1.5 1.5h3a.75.75 0 0 1 0 1.5h-3a.75.75 0 0 1 0-1.5");
        OCT.put("fileCode", "M4 1.75C4 .784 4.784 0 5.75 0h5.586c.464 0 .909.184 1.237.513l2.914 2.914c.329.328.513.773.513 1.237v8.586A1.75 1.75 0 0 1 14.25 15h-9a.75.75 0 0 1 0-1.5h9a.25.25 0 0 0 .25-.25V6h-2.75A1.75 1.75 0 0 1 10 4.25V1.5H5.75a.25.25 0 0 0-.25.25v2.5a.75.75 0 0 1-1.5 0Zm1.72 4.97a.75.75 0 0 1 1.06 0l2 2a.75.75 0 0 1 0 1.06l-2 2a.749.749 0 0 1-1.275-.326.749.749 0 0 1 .215-.734l1.47-1.47-1.47-1.47a.75.75 0 0 1 0-1.06ZM3.28 7.78 1.81 9.25l1.47 1.47a.751.751 0 0 1-.018 1.042.751.751 0 0 1-1.042.018l-2-2a.75.75 0 0 1 0-1.06l2-2a.751.751 0 0 1 1.042.018.751.751 0 0 1 .018 1.042Zm8.22-6.218V4.25c0 .138.112.25.25.25h2.688l-.011-.013-2.914-2.914-.013-.011Z");
        OCT.put("cpu", "M6.5.75V2h3V.75a.75.75 0 0 1 1.5 0V2h1.25c.966 0 1.75.784 1.75 1.75V5h1.25a.75.75 0 0 1 0 1.5H14v3h1.25a.75.75 0 0 1 0 1.5H14v1.25A1.75 1.75 0 0 1 12.25 14H11v1.25a.75.75 0 0 1-1.5 0V14h-3v1.25a.75.75 0 0 1-1.5 0V14H3.75A1.75 1.75 0 0 1 2 12.25V11H.75a.75.75 0 0 1 0-1.5H2v-3H.75a.75.75 0 0 1 0-1.5H2V3.75C2 2.784 2.784 2 3.75 2H5V.75a.75.75 0 0 1 1.5 0Zm5.75 11.75a.25.25 0 0 0 .25-.25v-8.5a.25.25 0 0 0-.25-.25h-8.5a.25.25 0 0 0-.25.25v8.5c0 .138.112.25.25.25ZM5.75 5h4.5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-.75.75h-4.5a.75.75 0 0 1-.75-.75v-4.5A.75.75 0 0 1 5.75 5Zm.75 4.5h3v-3h-3Z");
        OCT.put("blocked", "M4.467.22a.749.749 0 0 1 .53-.22h6.006c.199 0 .389.079.53.22l4.247 4.247c.141.14.22.331.22.53v6.006a.749.749 0 0 1-.22.53l-4.247 4.247a.749.749 0 0 1-.53.22H4.997a.749.749 0 0 1-.53-.22L.22 11.533a.749.749 0 0 1-.22-.53V4.997c0-.199.079-.389.22-.53Zm.84 1.28L1.5 5.308v5.384L5.308 14.5h5.384l3.808-3.808V5.308L10.692 1.5ZM4 7.75A.75.75 0 0 1 4.75 7h6.5a.75.75 0 0 1 0 1.5h-6.5A.75.75 0 0 1 4 7.75Z");
        OCT.put("trash", "M11 1.75V3h2.25a.75.75 0 0 1 0 1.5H2.75a.75.75 0 0 1 0-1.5H5V1.75C5 .784 5.784 0 6.75 0h2.5C10.216 0 11 .784 11 1.75ZM4.496 6.675l.66 6.6a.25.25 0 0 0 .249.225h5.19a.25.25 0 0 0 .249-.225l.66-6.6a.75.75 0 0 1 1.492.149l-.66 6.6A1.75 1.75 0 0 1 10.595 15h-5.19a1.75 1.75 0 0 1-1.741-1.575l-.66-6.6a.75.75 0 1 1 1.492-.15M6.5 1.75V3h3V1.75a.25.25 0 0 0-.25-.25h-2.5a.25.25 0 0 0-.25.25");
        OCT.put("cache", "M2.5 5.724V8c0 .248.238.7 1.169 1.159.874.43 2.144.745 3.62.822a.75.75 0 1 1-.078 1.498c-1.622-.085-3.102-.432-4.204-.975a5.565 5.565 0 0 1-.507-.28V12.5c0 .133.058.318.282.551.227.237.591.483 1.101.707 1.015.447 2.47.742 4.117.742.406 0 .802-.018 1.183-.052a.751.751 0 1 1 .134 1.494C8.89 15.98 8.45 16 8 16c-1.805 0-3.475-.32-4.721-.869-.623-.274-1.173-.619-1.579-1.041-.408-.425-.7-.964-.7-1.59v-9c0-.626.292-1.165.7-1.591.406-.42.956-.766 1.579-1.04C4.525.32 6.195 0 8 0c1.806 0 3.476.32 4.721.869.623.274 1.173.619 1.579 1.041.408.425.7.964.7 1.59 0 .626-.292 1.165-.7 1.591-.406.42-.956.766-1.578 1.04C11.475 6.68 9.805 7 8 7c-1.805 0-3.475-.32-4.721-.869a6.15 6.15 0 0 1-.779-.407Zm0-2.224c0 .133.058.318.282.551.227.237.591.483 1.101.707C4.898 5.205 6.353 5.5 8 5.5c1.646 0 3.101-.295 4.118-.742.508-.224.873-.471 1.1-.708.224-.232.282-.417.282-.55 0-.133-.058-.318-.282-.551-.227-.237-.591-.483-1.101-.707C11.102 1.795 9.647 1.5 8 1.5c-1.646 0-3.101.295-4.118.742-.508.224-.873.471-1.1.708-.224.232-.282.417-.282.55Z M14.49 7.582a.375.375 0 0 0-.66-.313l-3.625 4.625a.375.375 0 0 0 .295.606h2.127l-.619 2.922a.375.375 0 0 0 .666.304l3.125-4.125A.375.375 0 0 0 15.5 11h-1.778l.769-3.418Z");
    }
    /** Minimal SVG path parser for Octicons path data (M/L/H/V/C/S/Q/A/Z, abs+rel). */
    private static Path octPath(String d) {
        Path p = new Path(); p.setFillType(Path.FillType.EVEN_ODD);
        java.util.regex.Matcher m = java.util.regex.Pattern
            .compile("[MLHVCSQAZmlhvcsqaz]|[-+]?(?:\\d*\\.\\d+|\\d+\\.?)(?:[eE][-+]?\\d+)?").matcher(d);
        java.util.ArrayList<String> tok = new java.util.ArrayList<>();
        while (m.find()) tok.add(m.group());
        float cx = 0, cy = 0, sx = 0, sy = 0, pcx = 0, pcy = 0; char cmd = 0; int i = 0;
        java.util.function.Supplier<Float> num = () -> Float.parseFloat(tok.get(0));
        while (i < tok.size()) {
            String t = tok.get(i);
            if (t.length() == 1 && Character.isLetter(t.charAt(0))) { cmd = t.charAt(0); i++; if (cmd=='Z'||cmd=='z'){p.close();cx=sx;cy=sy;continue;} }
            boolean rel = Character.isLowerCase(cmd); char C = Character.toUpperCase(cmd);
            java.util.function.Supplier<Float> n = new java.util.function.Supplier<Float>() {
                public Float get() { return Float.parseFloat(tok.get(0)); } };
            // consume helper via index array
            final int[] idx = {i};
            java.util.function.Supplier<Float> next = () -> Float.parseFloat(tok.get(idx[0]++));
            if (C == 'M') { float x=next.get(),y=next.get(); if(rel){x+=cx;y+=cy;} p.moveTo(x,y); cx=sx=x; cy=sy=y; cmd=rel?'l':'L'; }
            else if (C == 'L') { float x=next.get(),y=next.get(); if(rel){x+=cx;y+=cy;} p.lineTo(x,y); cx=x;cy=y; }
            else if (C == 'H') { float x=next.get(); if(rel)x+=cx; p.lineTo(x,cy); cx=x; }
            else if (C == 'V') { float y=next.get(); if(rel)y+=cy; p.lineTo(cx,y); cy=y; }
            else if (C == 'C') { float x1=next.get(),y1=next.get(),x2=next.get(),y2=next.get(),x=next.get(),y=next.get();
                if(rel){x1+=cx;y1+=cy;x2+=cx;y2+=cy;x+=cx;y+=cy;} p.cubicTo(x1,y1,x2,y2,x,y); pcx=x2;pcy=y2;cx=x;cy=y; }
            else if (C == 'S') { float x2=next.get(),y2=next.get(),x=next.get(),y=next.get();
                if(rel){x2+=cx;y2+=cy;x+=cx;y+=cy;} p.cubicTo(2*cx-pcx,2*cy-pcy,x2,y2,x,y); pcx=x2;pcy=y2;cx=x;cy=y; }
            else if (C == 'Q') { float x1=next.get(),y1=next.get(),x=next.get(),y=next.get();
                if(rel){x1+=cx;y1+=cy;x+=cx;y+=cy;} p.quadTo(x1,y1,x,y); pcx=x1;pcy=y1;cx=x;cy=y; }
            else if (C == 'A') { float rx=next.get(),ry=next.get(); next.get(); float laf=next.get(),sf=next.get(),x=next.get(),y=next.get();
                if(rel){x+=cx;y+=cy;} arcTo(p,cx,cy,rx,ry,laf!=0,sf!=0,x,y); cx=x;cy=y; }
            i = idx[0];
        }
        return p;
    }
    private static void arcTo(Path p, float x1, float y1, float rx, float ry,
            boolean large, boolean sweep, float x2, float y2) {
        if (rx == 0 || ry == 0) { p.lineTo(x2, y2); return; }
        rx = Math.abs(rx); ry = Math.abs(ry);
        float dx = (x1 - x2) / 2f, dy = (y1 - y2) / 2f;
        float lam = dx*dx/(rx*rx) + dy*dy/(ry*ry);
        if (lam > 1) { float sc = (float) Math.sqrt(lam); rx *= sc; ry *= sc; }
        float num = rx*rx*ry*ry - rx*rx*dy*dy - ry*ry*dx*dx;
        float den = rx*rx*dy*dy + ry*ry*dx*dx;
        float co = (float) Math.sqrt(Math.max(0, num / den)) * (large != sweep ? 1 : -1);
        float cxp = co * rx * dy / ry, cyp = -co * ry * dx / rx;
        float cx = cxp + (x1 + x2) / 2f, cy = cyp + (y1 + y2) / 2f;
        float a1 = (float) Math.toDegrees(Math.atan2((y1-cy)/ry, (x1-cx)/rx));
        float a2 = (float) Math.toDegrees(Math.atan2((y2-cy)/ry, (x2-cx)/rx));
        float sweepDeg = a2 - a1;
        if (sweep && sweepDeg < 0) sweepDeg += 360;
        if (!sweep && sweepDeg > 0) sweepDeg -= 360;
        p.arcTo(new RectF(cx-rx, cy-ry, cx+rx, cy+ry), a1, sweepDeg, false);
    }
    private class IconView extends View {
        private final String kind; private final int color; private final boolean plain;
        /** Tile mode: one neutral tile colour + monochrome glyph, every row. */
        IconView(String kind) { this(kind, 0, false); }
        IconView(String kind, int color, boolean plain) {
            super(SettingsActivity.this); this.kind = kind; this.color = color; this.plain = plain;
            /* Tile glyphs are decorative; plain glyphs may be the
               control itself (back button) and stay reachable.
               Plain chevron/check/avatar opt out explicitly. */
            if (!plain) decorative(this);
        }
        @Override protected void onDraw(Canvas c) {
            float w = getWidth(), h = getHeight();
            Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
            float glyphSize;
            if (plain) {
                glyphSize = Math.min(w - getPaddingLeft() - getPaddingRight(),
                        h - getPaddingTop() - getPaddingBottom());
                p.setColor(color);
            } else {
                p.setColor(tile());
                c.drawPath(continuousPath(0, 0, w, h, dp(T_ICON_TILE_RADIUS)), p);
                glyphSize = dp(T_ICON_GLYPH); p.setColor(glyph());
            }
            String d = OCT.get(kind); if (d == null) d = OCT.get("info");
            Path path = octPath(d);
            android.graphics.Matrix mx = new android.graphics.Matrix();
            float sc = glyphSize / 16f;
            mx.setScale(sc, sc);
            mx.postTranslate((w - glyphSize) / 2f, (h - glyphSize) / 2f);
            path.transform(mx);
            p.setStyle(Paint.Style.FILL);
            c.drawPath(path, p);
        }
    }
    private IconView iconTile(String kind) {
        IconView v = new IconView(kind);
        v.setLayoutParams(new LinearLayout.LayoutParams(dp(T_ICON_TILE), dp(T_ICON_TILE)));
        return v;
    }
    /** Group header 14sp Semibold secondary at margin 16. Groups after
        the first are preceded by one full-width 1px hairline; rows
        inside a group never have separators. */
    private void groupHeader(String s) {
        if (!firstGroup) {
            View line = new View(this);
            line.setBackgroundColor(hairline());
            decorative(line);
            content.addView(line, new LinearLayout.LayoutParams(-1, T_HAIRLINE_PX));
        }
        TextView h = groupHeaderText(s);
        heading(h);
        h.setGravity(Gravity.START);
        h.setPadding(dp(T_PAGE_MARGIN),
                dp(firstGroup ? T_FIRST_GROUP_TOP : T_GROUP_TOP),
                dp(T_PAGE_MARGIN), dp(T_GROUP_HEADER_TO_ROW));
        firstGroup = false;
        content.addView(h);
    }
    private void groupFooter(String s) {
        TextView f = footnote(s, secondary());
        f.setGravity(Gravity.START);
        f.setPadding(dp(T_PAGE_MARGIN), dp(T_FOOTER_TOP), dp(T_PAGE_MARGIN), dp(T_FOOTER_TOP));
        content.addView(f);
    }
    /** A group is just a vertical stack on the page bg. No card. */
    private LinearLayout group() {
        LinearLayout g = new LinearLayout(this);
        g.setOrientation(LinearLayout.VERTICAL);
        content.addView(g, new LinearLayout.LayoutParams(-1, -2));
        return g;
    }
    private LinearLayout rowBase(LinearLayout g, String kind) {
        LinearLayout r = new LinearLayout(this);
        r.setOrientation(LinearLayout.HORIZONTAL);
        r.setGravity(Gravity.CENTER_VERTICAL);
        r.setPadding(dp(T_PAGE_MARGIN), dp(T_ROW_PAD_V),
                dp(T_PAGE_MARGIN), dp(T_ROW_PAD_V));
        r.setMinimumHeight(dp(T_ROW_HEIGHT));
        if (kind != null) {
            r.addView(iconTile(kind));
            View gap = new View(this);
            decorative(gap);
            r.addView(gap, new LinearLayout.LayoutParams(dp(T_ICON_TITLE_GAP), 1));
        }
        g.addView(r);
        return r;
    }
    /** Navigation row: label 16sp LEFT at x64, value 14sp secondary
        RIGHT, chevron right edge at page margin (x374 @390dp). */
    private LinearLayout navRow(LinearLayout g, String kind,
                                String title, String value) {
        LinearLayout r = rowBase(g, kind);
        TextView t = body(title, label());
        t.setGravity(Gravity.START);
        t.setSingleLine(true);
        t.setEllipsize(android.text.TextUtils.TruncateAt.END);
        TextView v = valueText(value == null ? "" : value, secondary());
        v.setSingleLine(true);
        v.setEllipsize(android.text.TextUtils.TruncateAt.END);
        v.setGravity(Gravity.END);
        if (fontScale() * 100 >= T_STACK_FONT_SCALE_PCT) {
            /* Large Dynamic Type: title+value stack (ledger 1.5, R15). */
            LinearLayout col = new LinearLayout(this);
            col.setOrientation(LinearLayout.VERTICAL);
            v.setGravity(Gravity.START);
            col.addView(t);
            if (value != null && !value.isEmpty()) col.addView(v);
            r.addView(col, new LinearLayout.LayoutParams(0, -2, 1));
        } else {
            r.addView(t, new LinearLayout.LayoutParams(0, -2, 1));
            if (value != null && !value.isEmpty()) {
                v.setPadding(dp(T_TITLE_VALUE_GAP), 0, 0, 0);
                r.addView(v);
            }
        }
        IconView c = new IconView("chevron", secondary(), true);
        decorative(c);
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                dp(T_CHEVRON_SIZE), dp(T_CHEVRON_SIZE));
        clp.leftMargin = dp(T_VALUE_CHEVRON_GAP);
        r.addView(c, clp);
        r.setTag(v);
        pressable(r);
        mergeRow(r);
        a11yButton(r, title + (value == null || value.isEmpty() ? "" : t("，", ", ") + value));
        return r;
    }
    /** Value row (no push): label 16sp LEFT, value 14sp secondary
        RIGHT, always sans (counts are UI text, S05 v296). */
    private LinearLayout valueRow(LinearLayout g, String kind,
                                  String title, String value) {
        LinearLayout r = rowBase(g, kind);
        TextView t = body(title, label());
        t.setGravity(Gravity.START);
        t.setSingleLine(true);
        t.setEllipsize(android.text.TextUtils.TruncateAt.END);
        boolean hasValue = value != null && !value.isEmpty();
        TextView v = hasValue ? valueText(value, secondary()) : null;
        if (fontScale() * 100 >= T_STACK_FONT_SCALE_PCT) {
            LinearLayout col = new LinearLayout(this);
            col.setOrientation(LinearLayout.VERTICAL);
            col.addView(t);
            if (hasValue) { v.setGravity(Gravity.START); col.addView(v); }
            r.addView(col, new LinearLayout.LayoutParams(0, -2, 1));
        } else {
            r.addView(t, new LinearLayout.LayoutParams(0, -2, 1));
            if (hasValue) {
                v.setGravity(Gravity.END);
                v.setPadding(dp(T_TITLE_VALUE_GAP), 0, 0, 0);
                r.addView(v);
            }
        }
        mergeRow(r);
        r.setContentDescription(hasValue ? title + t("，", ", ") + value : title);
        return r;
    }
    /** Action row: label LEFT accent. */
    private LinearLayout actionRow(LinearLayout g, String kind, String title) {
        LinearLayout r = rowBase(g, kind);
        TextView t = body(title, accentText());
        t.setGravity(Gravity.START);
        t.setSingleLine(true);
        t.setEllipsize(android.text.TextUtils.TruncateAt.END);
        r.addView(t, new LinearLayout.LayoutParams(0, -2, 1));
        pressable(r);
        mergeRow(r);
        a11yButton(r, title);
        return r;
    }
    /** Destructive row: sign-out tile + red label at x64, same grid. */
    private LinearLayout dangerRow(LinearLayout g, String title) {
        LinearLayout r = rowBase(g, "signOut");
        TextView t = body(title, redText());
        t.setGravity(Gravity.START);
        t.setSingleLine(true);
        t.setEllipsize(android.text.TextUtils.TruncateAt.END);
        r.addView(t, new LinearLayout.LayoutParams(0, -2, 1));
        pressable(r);
        mergeRow(r);
        a11yButton(r, title);
        return r;
    }
    /** Switch row: whole row tappable, Switch role + checked state (R11). */
    private LinearLayout switchRow(LinearLayout g, String kind, String title,
                                   boolean on, java.util.function.Consumer<Boolean> cb) {
        LinearLayout r = rowBase(g, kind);
        TextView t = body(title, label());
        t.setGravity(Gravity.START);
        t.setSingleLine(true);
        t.setEllipsize(android.text.TextUtils.TruncateAt.END);
        r.addView(t, new LinearLayout.LayoutParams(0, -2, 1));
        final boolean[] stateRef = {on};
        final View sw = switchVisual(on);
        r.addView(sw);
        pressable(r);
        mergeRow(r);
        a11ySwitch(r, title, stateRef);
        r.setOnClickListener(v -> {
            stateRef[0] = !stateRef[0];
            animateSwitch(sw, stateRef[0]);
            a11ySwitch(r, title, stateRef);
            cb.accept(stateRef[0]);
        });
        return r;
    }
    /** Switch 52x32 blue accent; right edge aligns with chevron edge. */
    private View switchVisual(boolean on) {
        FrameLayout track = new FrameLayout(this);
        track.setBackground(rounded(on ? switchOn() : switchOff(), T_SWITCH_H / 2f));
        View knob = new View(this);
        knob.setBackground(rounded(Color.parseColor("#FFFFFF"), T_SWITCH_KNOB / 2f));
        knob.setElevation(dp(T_KNOB_ELEVATION));
        FrameLayout.LayoutParams kl = new FrameLayout.LayoutParams(dp(T_SWITCH_KNOB), dp(T_SWITCH_KNOB));
        kl.gravity = Gravity.CENTER_VERTICAL | Gravity.START;
        kl.leftMargin = dp(T_SWITCH_INSET);
        knob.setLayoutParams(kl);
        knob.setTranslationX(on ? dp(T_SWITCH_W - T_SWITCH_KNOB - T_SWITCH_INSET * 2) : 0);
        track.addView(knob);
        track.setTag(knob);
        track.setLayoutParams(new LinearLayout.LayoutParams(dp(T_SWITCH_W), dp(T_SWITCH_H)));
        decorative(track);
        return track;
    }
    private void animateSwitch(View track, boolean on) {
        View knob = (View) track.getTag();
        track.setBackground(rounded(on ? switchOn() : switchOff(), T_SWITCH_H / 2f));
        float from = knob.getTranslationX(),
                to = on ? dp(T_SWITCH_W - T_SWITCH_KNOB - T_SWITCH_INSET * 2) : 0;
        if (animatorOff()) {
            knob.setTranslationX(to);
        } else {
            ValueAnimator a = ValueAnimator.ofFloat(from, to);
            a.setDuration(260);
            a.setInterpolator(new OvershootInterpolator(1.4f));
            a.addUpdateListener(an -> knob.setTranslationX((Float) an.getAnimatedValue()));
            a.start();
        }
    }
    /** Inline compact segmented ONLY (recommendation tiers):
        168x48, text 14sp, equal-width segments. Never full-width. */
    private View segmented(String[] labels, int selected, String rowTitle,
                           java.util.function.IntConsumer cb) {
        LinearLayout seg = new LinearLayout(this);
        seg.setOrientation(LinearLayout.HORIZONTAL);
        seg.setPadding(dp(T_SEGMENTED_INSET), dp(T_SEGMENTED_INSET),
                dp(T_SEGMENTED_INSET), dp(T_SEGMENTED_INSET));
        seg.setBackground(rounded(fill(), T_SEGMENTED_RADIUS_OUTER));
        seg.setMinimumHeight(dp(T_SEGMENTED_HEIGHT));
        for (int i = 0; i < labels.length; i++) {
            final int idx = i;
            boolean sel = i == selected;
            TextView b = capControl(ui(labels[i], T_SEGMENTED_TEXT_SP,
                    W_REGULAR, sel ? label() : secondary(), T_SEGMENTED_LEADING),
                    T_SEGMENTED_TEXT_SP);
            b.setGravity(Gravity.CENTER);
            b.setPadding(dp(T_SEGMENT_PAD_H), 0, dp(T_SEGMENT_PAD_H), 0);
            b.setMinHeight(dp(T_SEGMENTED_HEIGHT - T_SEGMENTED_INSET * 2));
            b.setMaxLines(2);
            if (sel) {
                b.setBackground(rounded(segmentedSelected(), T_SEGMENTED_RADIUS_INNER));
                b.setElevation(dp(T_SELECTED_ELEVATION));
            }
            b.setClickable(true);
            b.setOnTouchListener((view, ev) -> {
                if (ev.getActionMasked() == MotionEvent.ACTION_DOWN && !sel)
                    view.setBackground(rounded(pressed(), T_SEGMENTED_RADIUS_INNER));
                else if (ev.getActionMasked() == MotionEvent.ACTION_UP
                        || ev.getActionMasked() == MotionEvent.ACTION_CANCEL)
                    view.setBackground(sel ? rounded(segmentedSelected(), T_SEGMENTED_RADIUS_INNER) : null);
                return false;
            });
            a11ySegment(b, rowTitle + t("，", ", ") + labels[i], sel);
            b.setOnClickListener(v -> cb.accept(idx));
            seg.addView(b, new LinearLayout.LayoutParams(0, -2, 1));
        }
        return seg;
    }
    /** Field row at label x64: label above, mono input, saves per keystroke. */
    private void fieldRow(LinearLayout g, String title, String value, String hint,
                          boolean secret, boolean enabled,
                          java.util.function.Consumer<String> cb) {
        LinearLayout r = new LinearLayout(this);
        r.setOrientation(LinearLayout.VERTICAL);
        r.setPadding(dp(T_LABEL_X), dp(T_FIELD_PAD_V),
                dp(T_PAGE_MARGIN), dp(T_FIELD_PAD_V));
        TextView lab = footnote(title, secondary());
        lab.setGravity(Gravity.START);
        r.addView(lab);
        EditText e = new EditText(this);
        e.setText(value);
        e.setHint(hint);
        e.setTextSize(T_FIELD_TEXT_SP);
        e.setTypeface(Typeface.create("monospace", Typeface.NORMAL));
        e.setTextColor(label());
        e.setHintTextColor(secondary());
        e.setBackground(null);
        e.setGravity(Gravity.START);
        e.setPadding(0, dp(T_FIELD_INPUT_PAD_V), 0, dp(T_FIELD_INPUT_PAD_V));
        e.setSingleLine(true);
        e.setMinHeight(dp(T_FIELD_MIN_HEIGHT));
        e.setEnabled(enabled);
        if (!enabled) r.setAlpha(0.45f);
        e.setId(View.generateViewId());
        lab.setLabelFor(e.getId());
        if (secret) e.setInputType(InputType.TYPE_CLASS_TEXT
                | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        e.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) {}
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) {}
            @Override public void afterTextChanged(Editable s) { cb.accept(s.toString().trim()); }
        });
        r.addView(e);
        g.addView(r);
    }
    /** Primary button: one prominent action, 16sp. */
    private TextView primaryButton(String s, Runnable cb) {
        TextView b = capControl(ui(s, T_ROW_SP, W_REGULAR,
                Color.parseColor("#FFFFFF"), T_ROW_LEADING), T_ROW_SP);
        b.setGravity(Gravity.CENTER);
        b.setMinHeight(dp(T_PRIMARY_BUTTON_HEIGHT));
        b.setPadding(dp(T_PRIMARY_PAD_H), dp(T_PRIMARY_PAD_V),
                dp(T_PRIMARY_PAD_H), dp(T_PRIMARY_PAD_V));
        b.setBackground(rounded(accentFill(), T_PRIMARY_BUTTON_RADIUS));
        b.setClickable(true);
        /* Pressed = darkened fill only (D15); whole-view alpha would fade
           the white text below 4.5 (review-v277 blocker 4). */
        b.setOnTouchListener((view, ev) -> {
            if (ev.getActionMasked() == MotionEvent.ACTION_DOWN)
                view.setBackground(rounded(accentFillPressed(), T_PRIMARY_BUTTON_RADIUS));
            else if (ev.getActionMasked() == MotionEvent.ACTION_UP
                    || ev.getActionMasked() == MotionEvent.ACTION_CANCEL)
                view.setBackground(rounded(accentFill(), T_PRIMARY_BUTTON_RADIUS));
            return false;
        });
        a11yButton(b, s);
        b.setOnClickListener(v -> cb.run());
        return b;
    }
    /** Empty state: CENTER neutral tile + 17sp title + 13.5sp detail. */
    private void emptyState(LinearLayout g, String title, String detail) {
        LinearLayout r = new LinearLayout(this);
        r.setOrientation(LinearLayout.VERTICAL);
        r.setGravity(Gravity.CENTER_HORIZONTAL);
        r.setPadding(dp(T_EMPTY_PAD), dp(T_EMPTY_PAD), dp(T_EMPTY_PAD), dp(T_EMPTY_PAD));
        IconView stateIcon = new IconView("search", glyph(), true);
        decorative(stateIcon);
        stateIcon.setBackground(rounded(tile(), T_EMPTY_ICON_RADIUS));
        int iconPad = (T_EMPTY_ICON - T_ICON_TILE) / 2;
        stateIcon.setPadding(dp(iconPad), dp(iconPad), dp(iconPad), dp(iconPad));
        LinearLayout.LayoutParams iconLp = new LinearLayout.LayoutParams(
                dp(T_EMPTY_ICON), dp(T_EMPTY_ICON));
        iconLp.bottomMargin = dp(T_EMPTY_ICON_BOTTOM);
        r.addView(stateIcon, iconLp);
        TextView t = headline17(title, label());
        heading(t);
        t.setGravity(Gravity.CENTER);
        r.addView(t);
        TextView d = accountSub(detail, secondary());
        d.setGravity(Gravity.CENTER);
        d.setPadding(0, dp(T_EMPTY_DETAIL_TOP), 0, dp(T_EMPTY_DETAIL_BOTTOM));
        r.addView(d);
        r.addView(primaryButton(t("回到信息流", "Back to feed"), this::finishWithResult),
                new LinearLayout.LayoutParams(-1, -2));
        g.addView(r);
    }

    /* ---------- self-drawn alert / sheet / toast (R06, ledger 6/7) ---------- */
    private FrameLayout scrim(boolean dismissOnTap) {
        dismissOverlay();
        FrameLayout s = new FrameLayout(this);
        /* Modal semantics: page behind the overlay leaves the
           accessibility tree until the overlay is dismissed. */
        if (scroll != null) scroll.setImportantForAccessibility(
                View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        if (topBar != null) topBar.setImportantForAccessibility(
                View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        s.setBackgroundColor(Color.argb(T_SCRIM_ALPHA, 0, 0, 0));
        s.setClickable(true);
        if (dismissOnTap) s.setOnClickListener(v -> dismissOverlay());
        overlay = s;
        root.addView(s, new FrameLayout.LayoutParams(-1, -1));
        return s;
    }
    private void dismissOverlay() {
        if (overlay != null && root != null) root.removeView(overlay);
        overlay = null;
        if (scroll != null) scroll.setImportantForAccessibility(
                View.IMPORTANT_FOR_ACCESSIBILITY_AUTO);
        if (topBar != null) topBar.setImportantForAccessibility(
                View.IMPORTANT_FOR_ACCESSIBILITY_AUTO);
    }
    /** Centred alert: 16sp title, 14sp message, verb buttons. */
    private void showAlert(String title, String message, String[] buttons,
                           int destructiveIdx, int primaryIdx,
                           java.util.function.IntConsumer cb) {
        FrameLayout s = scrim(false);
        LinearLayout cardBox = new SquircleLayout(T_ALERT_RADIUS);
        cardBox.setElevation(dp(T_SHEET_ELEVATION));
        cardBox.setClickable(true);
        TextView t = body(title, label());
        heading(t);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(T_ALERT_PAD), dp(T_ALERT_PAD),
                dp(T_ALERT_PAD), dp(T_ALERT_TITLE_BOTTOM));
        cardBox.addView(t);
        if (message != null && !message.isEmpty()) {
            TextView m = valueText(message, secondary());
            m.setGravity(Gravity.CENTER);
            m.setPadding(dp(T_ALERT_PAD), 0, dp(T_ALERT_PAD), dp(T_ALERT_PAD));
            ScrollView msgScroll = cappedScroll(T_ALERT_MESSAGE_MAX_HEIGHT_PCT);
            msgScroll.addView(m);
            cardBox.addView(msgScroll);
        } else {
            t.setPadding(dp(T_ALERT_PAD), dp(T_ALERT_PAD),
                    dp(T_ALERT_PAD), dp(T_ALERT_PAD));
        }
        boolean stack = buttons.length > 2;
        LinearLayout btnRow = new LinearLayout(this);
        btnRow.setOrientation(stack ? LinearLayout.VERTICAL : LinearLayout.HORIZONTAL);
        for (int i = 0; i < buttons.length; i++) {
            final int idx = i;
            if (i > 0) {
                View sep = new View(this);
                sep.setBackgroundColor(hairline());
                decorative(sep);
                btnRow.addView(sep, stack
                        ? new LinearLayout.LayoutParams(-1, T_HAIRLINE_PX)
                        : new LinearLayout.LayoutParams(T_HAIRLINE_PX, -1));
            }
            TextView b = capControl(ui(buttons[i], T_ROW_SP, W_REGULAR,
                    idx == destructiveIdx ? redText() : accentText(), T_ROW_LEADING), T_ROW_SP);
            b.setGravity(Gravity.CENTER);
            b.setMinHeight(dp(T_ALERT_BUTTON_HEIGHT));
            b.setPadding(dp(T_ALERT_BUTTON_PAD), dp(T_ALERT_BUTTON_PAD),
                    dp(T_ALERT_BUTTON_PAD), dp(T_ALERT_BUTTON_PAD));
            pressable(b);
            a11yButton(b, buttons[i]);
            b.setOnClickListener(v -> { dismissOverlay(); cb.accept(idx); });
            btnRow.addView(b, stack ? new LinearLayout.LayoutParams(-1, -2)
                    : new LinearLayout.LayoutParams(0, -2, 1));
        }
        View topSep = new View(this);
        topSep.setBackgroundColor(hairline());
        decorative(topSep);
        cardBox.addView(topSep, new LinearLayout.LayoutParams(-1, T_HAIRLINE_PX));
        cardBox.addView(btnRow);
        float widthDp = getResources().getDisplayMetrics().widthPixels
                / getResources().getDisplayMetrics().density;
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                dp(Math.min(T_ALERT_MAX_WIDTH, widthDp - T_ALERT_SCREEN_MARGIN * 2)), -2);
        lp.gravity = Gravity.CENTER;
        s.addView(cardBox, lp);
        if (!animatorOff()) {
            cardBox.setAlpha(0f);
            cardBox.setScaleX(0.92f); cardBox.setScaleY(0.92f);
            cardBox.animate().alpha(1f).scaleX(1f).scaleY(1f).setDuration(220).start();
        }
    }
    /** Bottom checkmark sheet: many options, check on the right. */
    private void showCheckSheet(String title, String[] labels, int selected,
                                java.util.function.IntConsumer cb) {
        FrameLayout s = scrim(true);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(T_PAGE_MARGIN), 0, dp(T_PAGE_MARGIN), dp(T_PAGE_MARGIN));
        LinearLayout cardBox = new SquircleLayout(T_SHEET_RADIUS);
        cardBox.setElevation(dp(T_SHEET_ELEVATION));
        cardBox.setClickable(true);
        View grab = new View(this);
        grab.setBackground(rounded(tertiary(), T_SHEET_GRABBER_H / 2f));
        decorative(grab);
        LinearLayout.LayoutParams grabLp = new LinearLayout.LayoutParams(
                dp(T_SHEET_GRABBER_W), dp(T_SHEET_GRABBER_H));
        grabLp.gravity = Gravity.CENTER_HORIZONTAL;
        grabLp.topMargin = dp(T_SHEET_GRABBER_TOP);
        cardBox.addView(grab, grabLp);
        TextView t = body(title, label());
        heading(t);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(T_ALERT_PAD), dp(T_SHEET_TITLE_TOP),
                dp(T_ALERT_PAD), dp(T_SHEET_TITLE_BOTTOM));
        cardBox.addView(t);
        LinearLayout sheetRows = new LinearLayout(this);
        sheetRows.setOrientation(LinearLayout.VERTICAL);
        ScrollView sheetScroll = cappedScroll(T_SHEET_MAX_HEIGHT_PCT);
        sheetScroll.addView(sheetRows);
        cardBox.addView(sheetScroll);
        for (int i = 0; i < labels.length; i++) {
            final int idx = i;
            LinearLayout r = new LinearLayout(this);
            r.setOrientation(LinearLayout.HORIZONTAL);
            r.setGravity(Gravity.CENTER_VERTICAL);
            r.setPadding(dp(T_PAGE_MARGIN), dp(T_ROW_PAD_V),
                    dp(T_PAGE_MARGIN), dp(T_ROW_PAD_V));
            r.setMinimumHeight(dp(T_SHEET_ROW_HEIGHT));
            TextView lab = body(labels[i], label());
            lab.setGravity(Gravity.START);
            r.addView(lab, new LinearLayout.LayoutParams(0, -2, 1));
            if (i == selected) {
                IconView check = new IconView("check", accentText(), true);
                check.setLayoutParams(new LinearLayout.LayoutParams(
                        dp(T_CHECK_SIZE), dp(T_CHECK_SIZE)));
                decorative(check);
                r.addView(check);
            }
            pressable(r);
            mergeRow(r);
            a11ySegment(r, labels[i], i == selected);
            r.setOnClickListener(v -> { dismissOverlay(); cb.accept(idx); });
            sheetRows.addView(r);
        }
        box.addView(cardBox);
        LinearLayout cancelCard = new SquircleLayout(T_SHEET_RADIUS);
        cancelCard.setElevation(dp(T_SHEET_ELEVATION));
        TextView cancel = capControl(body(t("取消", "Cancel"), accentText()), T_ROW_SP);
        cancel.setGravity(Gravity.CENTER);
        cancel.setMinHeight(dp(T_SHEET_ROW_HEIGHT));
        cancel.setPadding(dp(T_PAGE_MARGIN), dp(T_ROW_PAD_V),
                dp(T_PAGE_MARGIN), dp(T_ROW_PAD_V));
        pressable(cancel);
        a11yButton(cancel, t("取消", "Cancel"));
        cancel.setOnClickListener(v -> dismissOverlay());
        cancelCard.addView(cancel);
        LinearLayout.LayoutParams cancelLp = new LinearLayout.LayoutParams(-1, -2);
        cancelLp.topMargin = dp(T_SHEET_CANCEL_TOP);
        box.addView(cancelCard, cancelLp);
        float widthDp = getResources().getDisplayMetrics().widthPixels
                / getResources().getDisplayMetrics().density;
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                widthDp >= T_WIDE_BREAKPOINT ? dp(T_CONTENT_MAX_WIDTH) : -1, -2);
        lp.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
        s.addView(box, lp);
        if (!animatorOff()) {
            box.setTranslationY(dp(T_OVERLAY_ENTER_DP));
            box.setAlpha(0f);
            box.animate().translationY(0).alpha(1f).setDuration(260).start();
        }
    }
    /** Self-drawn toast pill, 14sp. */
    private void toast(String s) {
        TextView pill = capControl(valueText(s, bg()), T_VALUE_SP);
        pill.setGravity(Gravity.CENTER);
        pill.setMinHeight(dp(T_TOAST_HEIGHT));
        pill.setPadding(dp(T_TOAST_PAD_H), dp(T_TOAST_PAD_V),
                dp(T_TOAST_PAD_H), dp(T_TOAST_PAD_V));
        pill.setBackground(rounded(label(), T_TOAST_HEIGHT / 2f));
        pill.setContentDescription(s);
        pill.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(-2, -2);
        lp.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
        lp.bottomMargin = dp(T_TOAST_BOTTOM);
        lp.leftMargin = dp(T_TOAST_MARGIN_H); lp.rightMargin = dp(T_TOAST_MARGIN_H);
        root.addView(pill, lp);
        if (!animatorOff()) { pill.setAlpha(0f); pill.animate().alpha(1f).setDuration(180).start(); }
        pill.postDelayed(() -> {
            if (animatorOff()) root.removeView(pill);
            else pill.animate().alpha(0f).setDuration(220)
                    .withEndAction(() -> root.removeView(pill)).start();
        }, 2200);
    }

    /* ---------- pages ---------- */
    private void render() {
        content.removeAllViews();
        firstGroup = true;
        if (navTitle != null) navTitle.setText("about".equals(page) ? t("关于", "About") : t("设置", "Settings"));
        if ("about".equals(page)) renderAbout(); else renderSettings();
    }
    private void renderPreservingScroll() {
        int y = scroll == null ? 0 : scroll.getScrollY();
        render();
        if (y > 0) scroll.post(() -> scroll.scrollTo(0, y));
    }

    private String versionName() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; }
        catch (Exception e) { return ""; }
    }
    private int versionCode() {
        try {
            if (Build.VERSION.SDK_INT >= 33) return (int) getPackageManager()
                    .getPackageInfo(getPackageName(),
                            PackageManager.PackageInfoFlags.of(0)).getLongVersionCode();
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
        } catch (Exception e) { return 0; }
    }

    private String channelIcon(String id) {
        switch (id) {
            case "recommend": return "flame";
            case "following": return "people";
            case "news": return "megaphone";
            case "today": return "zap";
            case "new": return "rocket";
            case "ai": return "star";
            case "selfhosted": return "database";
            case "tools": return "tools";
            case "fun": return "heart";
            case "gitcode": return "fork";
            case "python": return "code";
            case "typescript": return "fileCode";
            case "rust": return "cpu";
            case "go": return "terminal";
            default: return "info";
        }
    }
    /* Section label by id in the current interface language (v286:
       the snapshot label is in the language the page was opened in,
       so it cannot be shown after an in-page switch). Unknown ids
       fall back to the snapshot label. */
    private String channelLabel(String id, String snapshotLabel) {
        switch (id) {
            case "recommend": return t("热门", "Hot");
            case "following": return t("关注", "Following");
            case "news": return t("资讯", "News");
            case "ai": return "AI";
            case "new": return t("新项目", "New");
            case "fun": return t("有趣", "Fun");
            case "today": return t("近期热门", "Recent hits");
            case "gitcode": return "GitCode";
            case "selfhosted": return t("自托管", "Self-hosted");
            case "tools": return t("开发工具", "Dev Tools");
            case "python": return "Python";
            case "typescript": return "TypeScript";
            case "rust": return "Rust";
            case "go": return "Go";
            default: return snapshotLabel;
        }
    }
    private boolean resumedOnce = false;
    @Override protected void onResume() {
        super.onResume();
        if (!resumedOnce) { resumedOnce = true; return; }
        if (scroll != null && "settings".equals(page)) renderPreservingScroll();
    }
    private void renderSettings() {
        String login = state.optString("login", "");
        /* 1 账号 */
        groupHeader(t("账号", "Account"));
        LinearLayout acc = group();
        LinearLayout accRow = new LinearLayout(this);
        accRow.setOrientation(LinearLayout.HORIZONTAL);
        accRow.setGravity(Gravity.CENTER_VERTICAL);
        accRow.setPadding(dp(T_PAGE_MARGIN), 0, dp(T_PAGE_MARGIN), 0);
        accRow.setMinimumHeight(dp(T_ACCOUNT_ROW_HEIGHT));
        /* Avatar 48 neutral circle + Octicons person. No black g. */
        IconView avatar = new IconView("person", glyph(), true);
        decorative(avatar);
        avatar.setBackground(rounded(tile(), T_AVATAR / 2f));
        int avatarPad = (T_AVATAR - T_AVATAR_GLYPH) / 2;
        avatar.setPadding(dp(avatarPad), dp(avatarPad), dp(avatarPad), dp(avatarPad));
        accRow.addView(avatar, new LinearLayout.LayoutParams(dp(T_AVATAR), dp(T_AVATAR)));
        LinearLayout accText = new LinearLayout(this);
        accText.setOrientation(LinearLayout.VERTICAL);
        accText.setPadding(dp(T_ACCOUNT_GAP), 0, 0, 0);
        /* One account entry only (v284): logged out, the avatar row
           itself IS the login entry (chevron, tappable); no second
           login row below it. Logged in, identity row + sign-out. */
        TextView name = headline17(login.isEmpty() ? t("登录 GitHub", "Sign in to GitHub") : "@" + login, label());
        name.setGravity(Gravity.START);
        name.setSingleLine(true);
        name.setEllipsize(android.text.TextUtils.TruncateAt.END);
        accText.addView(name);
        TextView sub = accountSub(login.isEmpty()
                ? t("星标、复刻、评论需要登录", "Sign in to star, fork and comment")
                : t("星标、复刻、评论已同步", "Stars, forks and comments synced"), secondary());
        sub.setGravity(Gravity.START);
        sub.setSingleLine(true);
        sub.setEllipsize(android.text.TextUtils.TruncateAt.END);
        sub.setPadding(0, dp(T_ACCOUNT_SUB_TOP), 0, 0);
        accText.addView(sub);
        accRow.addView(accText, new LinearLayout.LayoutParams(0, -2, 1));
        if (login.isEmpty()) {
            IconView chev = new IconView("chevron", secondary(), true);
            decorative(chev);
            accRow.addView(chev, new LinearLayout.LayoutParams(
                    dp(T_CHEVRON_SIZE), dp(T_CHEVRON_SIZE)));
            pressable(accRow);
            a11yButton(accRow, t("登录 GitHub，星标、复刻、评论需要登录",
                    "Sign in to GitHub, sign in to star, fork and comment"));
            accRow.setOnClickListener(v -> { actions.put("login"); finishWithResult(); });
        }
        mergeRow(accRow);
        if (!login.isEmpty())
            accRow.setContentDescription(name.getText() + t("，", ", ") + sub.getText());
        acc.addView(accRow);
        if (!login.isEmpty()) {
            LinearLayout r = dangerRow(acc, t("退出登录", "Sign out"));
            r.setOnClickListener(v -> showAlert(t("退出登录？", "Sign out?"),
                    t("退出后星标、复刻和评论需要重新登录。",
                            "Stars, forks and comments will need sign-in again."),
                    new String[]{t("取消", "Cancel"), t("退出", "Sign out")}, 1, 0, idx -> {
                        if (idx == 1) { actions.put("logout"); finishWithResult(); }
                    }));
        }

        /* 2 外观与语言: nav rows opening checkmark sheets */
        groupHeader(t("外观与语言", "Appearance & Language"));
        LinearLayout app = group();
        String[] themeIds = {"system", "light", "dark"};
        String[] themeLabels = {t("跟随系统", "System"), t("浅色", "Light"), t("深色", "Dark")};
        int themeSel = indexOf(themeIds, state.optString("theme", "system"));
        LinearLayout themeRow = navRow(app, "moon", t("外观", "Appearance"), themeLabels[themeSel]);
        themeRow.setOnClickListener(v -> showCheckSheet(t("外观", "Appearance"), themeLabels, themeSel, idx -> {
            int y = scroll.getScrollY();
            put("theme", themeIds[idx]);
            resolveDark(); build(y);
        }));
        String[] langIds = {"system", "zh", "en"};
        String[] langLabels = {t("跟随系统", "System"), "中文", "English"};
        int langSel = indexOf(langIds, state.optString("lang", "system"));
        LinearLayout langRow = navRow(app, "translate", t("界面语言", "Interface Language"), langLabels[langSel]);
        langRow.setOnClickListener(v -> showCheckSheet(t("界面语言", "Interface Language"),
                langLabels, langSel, idx -> {
                    put("lang", langIds[idx]);
                    resolveLang(); build(scroll.getScrollY());
                    toast(t("返回后切换语言", "Language applies on return"));
                }));

        /* 3 翻译 */
        groupHeader(t("翻译", "Translation"));
        LinearLayout tr = group();
        JSONObject trs = state.optJSONObject("tr");
        if (trs == null) trs = new JSONObject();
        final JSONObject trState = trs;
        switchRow(tr, "comment", t("自动翻译", "Auto-translate"), trState.optBoolean("auto", true), on -> {
            try { trState.put("auto", on); state.put("tr", trState); } catch (Exception ignored) {}
            renderPreservingScroll();
        });
        String[] targets = {"system", "zh", "en", "ja", "ko", "es", "fr", "de", "ru"};
        String[] targetLabels = {t("跟随界面", "Match interface"), "中文", "English", "日本語", "한국어",
                "Español", "Français", "Deutsch", "Русский"};
        int targetSel = Math.max(0, indexOf(targets, trState.optString("target", "system")));
        String targetValue = targetSel == 0
                ? t("跟随界面（", "Interface (") + (en ? "English" : "中文")
                        + t("）", ")")
                : targetLabels[targetSel];
        LinearLayout targetRow = navRow(tr, "detail", t("目标语言", "Target Language"), targetValue);
        targetRow.setOnClickListener(v -> showCheckSheet(t("目标语言", "Target Language"), targetLabels, targetSel, which -> {
            try { trState.put("target", targets[which]); state.put("tr", trState); }
            catch (Exception ignored) {}
            renderPreservingScroll();
        }));
        String[] providers = {"auto", "custom"};
        String[] providerLabels = {t("内置自动", "Built-in"), t("自定义服务商", "Custom provider")};
        int providerSel = indexOf(providers, trState.optString("provider", "auto"));
        LinearLayout providerRow = navRow(tr, "gear", t("服务商", "Provider"), providerLabels[providerSel]);
        providerRow.setOnClickListener(v -> showCheckSheet(t("服务商", "Provider"), providerLabels, providerSel,
                idx -> {
                    try { trState.put("provider", providers[idx]); state.put("tr", trState); }
                    catch (Exception ignored) {}
                    renderPreservingScroll();
                }));
        boolean autoOn = trState.optBoolean("auto", true);
        if (!autoOn) {
            for (LinearLayout row : new LinearLayout[]{targetRow, providerRow}) {
                row.setAlpha(0.45f);
                row.setClickable(false);
                row.setEnabled(false);
                a11yButton(row, row.getContentDescription()
                        + t("，已禁用", ", disabled"));
            }
        }
        if ("custom".equals(trState.optString("provider", "auto"))) {
            fieldRow(tr, t("API 地址", "API URL"), trState.optString("customUrl", ""),
                    "https://api.example.com/v1", false, autoOn, val -> {
                        try { trState.put("customUrl", val); state.put("tr", trState); }
                        catch (Exception ignored) {}
                    });
            fieldRow(tr, t("模型", "Model"), trState.optString("customModel", ""), "gpt-4o-mini",
                    false, autoOn, val -> {
                        try { trState.put("customModel", val); state.put("tr", trState); }
                        catch (Exception ignored) {}
                    });
            fieldRow(tr, "API Key", trState.optString("customKey", ""), "sk-…",
                    true, autoOn, val -> {
                        try { trState.put("customKey", val); state.put("tr", trState); }
                        catch (Exception ignored) {}
                    });
            /* v287 A09: save-and-test lives on the web settings
               sub-page (the test request runs there); native row
               hands back through the action channel. */
            LinearLayout trTest = navRow(tr, "external",
                    t("保存并测试", "Save and test"), null);
            trTest.setOnClickListener(v -> {
                actions.put("trTest"); finishWithResult();
            });
        }
        if ("custom".equals(trState.optString("provider", "auto")))
            groupFooter(t("Key 只存在这台设备，浏览器直连你填的服务商，不经过本站服务器；失败自动回退内置翻译。",
                    "Your key stays on this device. Requests go directly to your provider, "
                            + "never through our server; failures fall back to built-in translation."));

        /* 4 内容与推荐 */
        groupHeader(t("内容分区", "Sections"));
        LinearLayout ch = group();
        JSONArray channels = state.optJSONArray("channels");
        boolean firstCh = true;
        if (channels != null) {
            for (int i = 0; i < channels.length(); i++) {
                JSONObject c = channels.optJSONObject(i);
                if (c == null) continue;
                firstCh = false;
                if (c.optBoolean("core", false)) {
                    valueRow(ch, channelIcon(c.optString("id")),
                            channelLabel(c.optString("id"), c.optString("label", c.optString("id"))),
                            t("固定", "Pinned"));
                } else {
                    final JSONObject cj = c;
                    switchRow(ch, channelIcon(c.optString("id")),
                            channelLabel(c.optString("id"), c.optString("label", c.optString("id"))),
                            c.optBoolean("on", true), on -> {
                                try { cj.put("on", on); } catch (Exception ignored) {}
                            });
                }
            }
        }
        if (firstCh) emptyState(ch, t("暂无分区", "No sections"),
                t("回到信息流后这里会列出顶部分区。", "Top sections will be listed here after you return to the feed."));
        groupFooter(t("其余分区可开关，顶部条与刷流顺序同步。",
                "Other sections can be toggled; the top bar and feed order stay in sync."));

        groupHeader(t("推荐偏好", "Recommendations"));
        LinearLayout rec = group();
        JSONObject recs = state.optJSONObject("rec");
        if (recs == null) recs = new JSONObject();
        final JSONObject recState = recs;
        String[][] recRows = {{"explore", t("探索新领域", "Explore new areas")},
                {"fresh", t("新鲜度", "Freshness")},
                {"personal", t("贴合口味", "Match my taste")}};
        String[] recKinds = {"compass", "clock", "bookmark"};
        for (int i = 0; i < recRows.length; i++) {
            final String key = recRows[i][0];
            java.util.function.IntConsumer recCb = idx -> {
                try { recState.put(key, idx); state.put("rec", recState); }
                catch (Exception ignored) {}
                renderPreservingScroll();
            };
            if (fontScale() * 100 >= T_SEG_STACK_FONT_SCALE_PCT) {
                /* Large font: label row, compact segmented below at
                   label x64. Still 168 wide, never full-width. */
                LinearLayout col = new LinearLayout(this);
                col.setOrientation(LinearLayout.VERTICAL);
                col.setPadding(dp(T_PAGE_MARGIN), dp(T_ROW_PAD_V),
                        dp(T_PAGE_MARGIN), dp(T_ROW_PAD_V));
                LinearLayout head = new LinearLayout(this);
                head.setOrientation(LinearLayout.HORIZONTAL);
                head.setGravity(Gravity.CENTER_VERTICAL);
                head.addView(iconTile(recKinds[i]));
                TextView t = body(recRows[i][1], label());
                t.setGravity(Gravity.START);
                t.setSingleLine(true);
                t.setEllipsize(android.text.TextUtils.TruncateAt.END);
                t.setPadding(dp(T_ICON_TITLE_GAP), 0, 0, 0);
                head.addView(t);
                col.addView(head);
                View seg = segmented(new String[]{t("少", "Low"), t("标准", "Mid"), t("多", "High")},
                        clamp(recState.optInt(key, 1)), recRows[i][1], recCb);
                LinearLayout.LayoutParams segLp = new LinearLayout.LayoutParams(
                        dp(T_SEGMENTED_WIDTH), dp(T_SEGMENTED_HEIGHT));
                segLp.topMargin = dp(T_FOOTER_TOP);
                segLp.leftMargin = dp(T_LABEL_X - T_PAGE_MARGIN);
                col.addView(seg, segLp);
                rec.addView(col);
            } else {
                LinearLayout r = rowBase(rec, recKinds[i]);
                TextView t = body(recRows[i][1], label());
                t.setGravity(Gravity.START);
                r.addView(t, new LinearLayout.LayoutParams(0, -2, 1));
                r.addView(segmented(new String[]{t("少", "Low"), t("标准", "Mid"), t("多", "High")},
                        clamp(recState.optInt(key, 1)), recRows[i][1], recCb),
                        new LinearLayout.LayoutParams(
                                dp(T_SEGMENTED_WIDTH), dp(T_SEGMENTED_HEIGHT)));
            }
        }
        LinearLayout reset = actionRow(rec, "sync", t("重置推荐画像", "Reset recommendation profile"));
        reset.setOnClickListener(v -> showAlert(t("重置推荐画像？", "Reset recommendation profile?"),
                t("清掉口味学习，探索、新鲜度、贴合口味三档保留。返回后重置。",
                        "Clears taste learning; the three tiers stay. Applies on return."),
                new String[]{t("取消", "Cancel"), t("重置", "Reset")}, 1, 0, idx -> {
                    if (idx == 1) {
                        putActionOnce("resetRec");
                        toast(t("返回后重置", "Resets on return"));
                    }
                }));

        groupHeader(t("屏蔽", "Blocked"));
        LinearLayout blk = group();
        int blocked = state.optInt("blockedCount", 0);
        int ni = state.optInt("notInterestedCount", 0);
        if (blocked == 0 && ni == 0) {
            valueRow(blk, "shield", t("暂无屏蔽与过滤", "Nothing blocked or filtered"), null);
        } else {
            if (blocked > 0) {
                LinearLayout blkRow = navRow(blk, "shield",
                        t("已屏蔽作者", "Blocked authors"),
                        blocked + t(" 位", blocked == 1 ? " author" : " authors"));
                blkRow.setOnClickListener(v -> { actions.put("blocked"); finishWithResult(); });
            }
            if (ni > 0) {
                valueRow(blk, "blocked", t("不感兴趣", "Not interested"),
                        ni + t(" 条", ni == 1 ? " item" : " items"));
                LinearLayout clear = actionRow(blk, "trash",
                        t("全部清除不感兴趣（" + ni + " 条）",
                                "Clear all not-interested (" + ni + ")"));
                clear.setOnClickListener(v -> {
                    actions.put("clearNotInterested");
                    try { state.put("notInterestedCount", 0); } catch (Exception ignored) {}
                    renderPreservingScroll();
                });
            }
        }

        /* 5 通知与存储 */
        groupHeader(t("系统", "System"));
        LinearLayout sys = group();
        String notifValue = t("系统设置", "System settings");
        if (Build.VERSION.SDK_INT >= 33) {
            notifValue = checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                    == PackageManager.PERMISSION_GRANTED
                    ? t("已授予", "Allowed") : t("未授予", "Not allowed");
        }
        LinearLayout notif = navRow(sys, "bell", t("通知权限", "Notifications"), notifValue);
        notif.setOnClickListener(v -> {
            if (BuildMode.TEST) {
                TestGuard.log("blockedExternal settings-notifications");
                return;
            }
            try {
                startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
            } catch (Exception e) {
                try { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.parse("package:" + getPackageName()))); } catch (Exception ignored) {}
            }
        });
        LinearLayout storage = navRow(sys, "cache", t("清除网页缓存", "Clear web cache"), null);
        storage.setOnClickListener(v -> showAlert(t("清除网页缓存？", "Clear web cache?"),
                t("登录状态和偏好保留，只是下次打开重新加载。",
                        "Sign-in and preferences stay; pages reload next time."),
                new String[]{t("取消", "Cancel"), t("清除", "Clear")}, 1, 0, idx -> {
                    if (idx == 1) {
                        putActionOnce("clearCache");
                        toast(t("返回后清除", "Clears on return"));
                    }
                }));
        /* 6 关于与帮助 */
        groupHeader(t("关于与帮助", "About & Help"));
        LinearLayout ver = group();
        LinearLayout upd = navRow(ver, "download", t("检查更新", "Check for updates"),
                updateStatus.isEmpty() ? versionName() : updateStatus);
        updateValue = (TextView) upd.getTag();
        updateRow = upd;
        upd.setOnClickListener(v -> checkUpdate());
        LinearLayout about = navRow(ver, "github", t("关于 gitgit", "About gitgit"), null);
        about.setOnClickListener(v -> { settingsScrollY = scroll.getScrollY(); page = "about"; navTitle.setText(t("关于", "About")); render(); scroll.post(() -> scroll.scrollTo(0, 0)); });
        LinearLayout guide = navRow(ver, "book", t("使用指南", "Guide"), null);
        guide.setOnClickListener(v -> { actions.put("guide"); finishWithResult(); });
        /* v287 A09: group QR codes live on the web settings
           sub-page; the native row is the one entry in the shell. */
        LinearLayout qr = navRow(ver, "share", t("加入社群", "Join the community"), null);
        qr.setOnClickListener(v -> { actions.put("qr"); finishWithResult(); });
        /* v287 A09: owner-only review entry; snapshot carries
           isOwner, the web side re-checks before opening. */
        if (state.optBoolean("isOwner", false)) {
            LinearLayout review = navRow(ver, "check",
                    t("待审核评论", "Comments awaiting review"), null);
            review.setOnClickListener(v -> {
                actions.put("review"); finishWithResult();
            });
        }
        LinearLayout fb = navRow(ver, "mail", t("反馈问题", "Send feedback"), null);
        fb.setOnClickListener(v -> {
            if (BuildMode.TEST) {
                TestGuard.log("blockedExternal settings-feedback");
                toast(t("测试构建已禁用外跳", "Test build: external apps disabled"));
                return;
            }
            try {
                startActivity(new Intent(Intent.ACTION_SENDTO,
                        Uri.parse("mailto:feedback@songsong.win?subject="
                                + Uri.encode(t("gitgit 安卓反馈 ", "gitgit Android feedback ") + versionName()))));
            } catch (Exception e) { toast(t("没找到邮件应用，写信到 feedback@songsong.win",
                            "No mail app found; write to feedback@songsong.win")); }
        });
    }

    private void renderAbout() {
        LinearLayout hero = new LinearLayout(this);
        hero.setOrientation(LinearLayout.VERTICAL);
        hero.setGravity(Gravity.CENTER_HORIZONTAL);
        hero.setPadding(0, dp(T_HERO_TOP), 0, dp(T_HERO_BOTTOM));
        TextView icon = brand("git", T_BRAND_GLYPH_SP, Color.parseColor("#FFFFFF"));
        icon.setGravity(Gravity.CENTER);
        icon.setBackground(new ContinuousDrawable(
                new int[]{Color.parseColor("#0265FF"), Color.parseColor("#2B1ED7"),
                        Color.parseColor("#9144CE")}, T_BRAND_ICON_RADIUS));
        decorative(icon);
        hero.addView(icon, new LinearLayout.LayoutParams(dp(T_BRAND_ICON), dp(T_BRAND_ICON)));
        TextView heroName = brand("gitgit", T_BRAND_WORDMARK_SP, label());
        heroName.setGravity(Gravity.CENTER);
        heroName.setPadding(0, dp(T_HERO_NAME_TOP), 0, dp(T_HERO_NAME_BOTTOM));
        hero.addView(heroName);
        TextView ver = footnote(t("版本 ", "Version ") + versionName(), secondary());
        ver.setGravity(Gravity.CENTER);
        hero.addView(ver);
        content.addView(hero);

        LinearLayout g = group();
        TextView cardTitle = headline17(t("像刷抖音一样刷 GitHub", "Scroll GitHub like a feed"), label());
        heading(cardTitle);
        cardTitle.setGravity(Gravity.START);
        cardTitle.setPadding(dp(T_PAGE_MARGIN), dp(T_ABOUT_TEXT_PAD_V),
                dp(T_PAGE_MARGIN), 0);
        g.addView(cardTitle);
        TextView bodyText = body(t(
                "热门、关注、资讯，刷到喜欢的项目，点开看详情、星标、复刻、评论。\n\n"
                        + "gitgit 是独立小工具，和 GitHub 官方没关系。项目数据来自 GitHub 公开接口。",
                "Hot, Following and News. Scroll to projects you like, open details, "
                        + "star, fork and comment.\n\n"
                        + "gitgit is an independent tool, not affiliated with GitHub. "
                        + "Project data comes from the public GitHub API."),
                label());
        bodyText.setGravity(Gravity.START);
        bodyText.setPadding(dp(T_PAGE_MARGIN), dp(T_ABOUT_TEXT_TOP),
                dp(T_PAGE_MARGIN), dp(T_ABOUT_TEXT_PAD_V));
        g.addView(bodyText);

        /* v286: version/update live in settings only; about hero
           already shows the version, no duplicate group here. */
        /* v293 A24: already inside the app — the website row copies
           the link for sharing instead of ejecting to a browser. */
        LinearLayout site = navRow(g, "homePlus", t("官网", "Website"), "gitgit.songsong.win");
        site.setOnClickListener(v -> {
            try {
                ClipboardManager cm = (ClipboardManager)
                        getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null) cm.setPrimaryClip(ClipData.newPlainText(
                        "gitgit", "https://gitgit.songsong.win/"));
                toast(t("官网链接已复制", "Website link copied"));
            } catch (Exception ignored) {}
        });
        TextView legal = footnote(
                t("© gitgit · 独立开发。\nIcons: Octicons © GitHub, Inc. — MIT License",
                        "© gitgit · Indie-built.\nIcons: Octicons © GitHub, Inc. — MIT License"),
                secondary());
        legal.setGravity(Gravity.CENTER);
        legal.setPadding(dp(T_LEGAL_PAD_H), dp(T_LEGAL_TOP), dp(T_LEGAL_PAD_H), 0);
        content.addView(legal);
    }
    /* ---------- update (v287 A21: UpdateManager single
       implementation; this entry owns status text + dialog.
       "Later" writes the shared ignored version.) ---------- */
    private void setUpdateStatus(String s) {
        updateStatus = s;
        if (updateValue != null) {
            updateValue.setText(s);
            if (updateRow != null) a11yButton(updateRow, t("检查更新", "Check for updates") + t("，", ", ") + s);
        }
    }
    private void checkUpdate() {
        if (BuildMode.TEST) {
            TestGuard.log("blockedUpdate settings");
            setUpdateStatus(t("测试构建：已禁用", "Test build: disabled"));
            return;
        }
        UpdateManager.check(this, true, en, new UpdateManager.Callback() {
            @Override public void onChecking() {
                setUpdateStatus(t("检查中…", "Checking…"));
            }
            @Override public void onResult(boolean found, boolean upToDate) {
                if (isFinishing() || isDestroyed()) return;
                setUpdateStatus(upToDate
                        ? t("已是最新版", "Up to date")
                        : t("检查失败，点按重试", "Check failed, tap to retry"));
            }
            @Override public void onUpdateAvailable(int remote,
                    String name, String apk, String notes) {
                if (isFinishing() || isDestroyed()) return;
                setUpdateStatus(t("有新版 ", "Update ") + name);
                showAlert(t("gitgit 有新版 ", "gitgit update ") + name,
                        notes,
                        new String[]{t("稍后", "Later"), t("更新", "Update")}, -1, 1, idx -> {
                            if (idx == 1) UpdateManager.download(
                                    SettingsActivity.this, apk, name, en);
                            else UpdateManager.dismiss(
                                    SettingsActivity.this, remote);
                        });
            }
        });
    }

    /* ---------- helpers ---------- */
    /** Queue a web action at most once per settings visit. */
    private void putActionOnce(String action) {
        for (int i = 0; i < actions.length(); i++)
            if (action.equals(actions.optString(i))) return;
        actions.put(action);
    }
    private void put(String k, String v) {
        try { state.put(k, v); } catch (Exception ignored) {}
    }
    private int indexOf(String[] arr, String v) {
        for (int i = 0; i < arr.length; i++) if (arr[i].equals(v)) return i;
        return 0;
    }
    private int clamp(int v) { return Math.max(0, Math.min(2, v)); }
}
