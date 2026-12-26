package win.songsong.gitgit;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/**
 * Pure trust-boundary policy for the JavaScript bridge and subframes.
 *
 * The bridge is only exposed to a main document on an allow-listed app origin
 * (see {@link OriginPolicy}). A call is accepted only when the WebView instance
 * the endpoint belongs to is still current, the navigation/bridge epoch has not
 * advanced since the call was invoked, and the current main document is still
 * an app page. That binds a call queued on the UI thread to the exact instance
 * and document that made it.
 *
 * While the main document is an app page, non-app subframe document navigations
 * are blocked: an iframe from another origin would otherwise receive the
 * injected bridge object for that document. Cross-origin subresources (images,
 * scripts, XHR/fetch) are unaffected. OAuth and external pages have the bridge
 * removed, so frames on those pages are not subject to this extra block.
 */
final class BridgePolicy {
    private BridgePolicy() {}

    /** What a main-frame navigation attempt does in this build. */
    enum MainFrameRoute {
        /** Load inside the main WebView: the current document really leaves. */
        LOAD_IN_SHELL,
        /** Hand the URL to the system browser/app; current document stays. */
        HAND_OFF_EXTERNAL,
        /** Drop the URL; current document stays. */
        DROP
    }

    /** Whether a PageFinished callback may install the facade for this doc. */
    enum FacadeInstall {
        INSTALL,
        SKIP_ALREADY_INSTALLED,
        REJECT_NOT_APP,
        REJECT_OTHER_DOCUMENT,
        REJECT_MISSING_URL
    }

    /** Outcome of the async JS install callback. */
    enum FacadeConfirm { CONFIRMED, IGNORED_STALE, FAILED }

    /**
     * One routing policy for clicks, new windows and deep links, kept pure so
     * the P0 regression (outbound hand-off must not revoke the live document's
     * bridge) is directly testable. Test builds never hand off to an external
     * app/browser; production hands off http(s) external and tel/mailto/sms/
     * market URLs and drops every other scheme.
     */
    static MainFrameRoute mainFrameRoute(String url, OriginPolicy policy,
            boolean testBuild) {
        if (url == null || policy == null) return MainFrameRoute.DROP;
        String scheme = schemeOf(url);
        boolean http = "https".equals(scheme) || "http".equals(scheme);
        /* GitHub's device-code authorization page is a standalone page the
           user must visit in a browser. Loading it in-shell would replace
           the app page that polls the device code, so cancellation or
           expiry would leave no page to recover on. Always hand it off. */
        if (http && !testBuild && isDeviceAuthorizationUrl(url)) {
            return MainFrameRoute.HAND_OFF_EXTERNAL;
        }
        if (http && policy.allowsInShell(url)) {
            return MainFrameRoute.LOAD_IN_SHELL;
        }
        if (testBuild) return MainFrameRoute.DROP;
        if (http) return MainFrameRoute.HAND_OFF_EXTERNAL;
        if ("tel".equals(scheme) || "mailto".equals(scheme)
                || "sms".equals(scheme) || "market".equals(scheme)) {
            return MainFrameRoute.HAND_OFF_EXTERNAL;
        }
        return MainFrameRoute.DROP;
    }

    /**
     * Exact GitHub device-flow authorization URL accepted for the native
     * external-browser hand-off. Kept pure and shared by routeUrl() and the
     * _openExternal() bridge so both paths enforce the same allow-list.
     */
    static boolean isDeviceAuthorizationUrl(String url) {
        if (url == null || url.isEmpty()) return false;
        try {
            URI u = URI.create(url);
            if (u.getRawUserInfo() != null) return false;
            if (!"https".equalsIgnoreCase(u.getScheme())) return false;
            if (!"github.com".equalsIgnoreCase(u.getHost())) return false;
            int port = u.getPort();
            if (port != -1 && port != 443) return false;
            return "/login/device".equals(u.getRawPath());
        } catch (IllegalArgumentException malformed) {
            return false;
        }
    }

    /**
     * Only an actual in-shell navigation replaces the current document and
     * therefore revokes its bridge token/epoch. Rejected URLs and
     * external-browser hand-offs leave the current document (and bridge)
     * untouched.
     */
    static boolean revokesBridgeOnMainFrameOverride(String url,
            OriginPolicy policy, boolean testBuild) {
        return mainFrameRoute(url, policy, testBuild)
                == MainFrameRoute.LOAD_IN_SHELL;
    }

    private static String schemeOf(String url) {
        int colon = url.indexOf(':');
        if (colon <= 0) return "";
        return url.substring(0, colon).trim().toLowerCase(Locale.ROOT);
    }

    /**
     * Decide whether an app PageFinished should install a fresh facade.
     * Repeated callbacks for the same current document are skipped (never
     * rotate the token or re-wrap the installed facade); a late callback
     * carrying another document's URL is rejected even if this WebView
     * instance is still current.
     */
    static FacadeInstall facadeInstallDecision(boolean facadeInstalled,
            String callbackUrl, String actualCurrentUrl,
            boolean callbackIsAppPage) {
        if (callbackUrl == null || actualCurrentUrl == null) {
            return FacadeInstall.REJECT_MISSING_URL;
        }
        if (!callbackIsAppPage) return FacadeInstall.REJECT_NOT_APP;
        if (!callbackUrl.equals(actualCurrentUrl)) {
            return FacadeInstall.REJECT_OTHER_DOCUMENT;
        }
        if (facadeInstalled) return FacadeInstall.SKIP_ALREADY_INSTALLED;
        return FacadeInstall.INSTALL;
    }

    /**
     * Bind an async fallback/install result to the exact WebView instance,
     * document generation and URL that started it. A callback from another
     * document must never be counted as the current document's install.
     */
    static FacadeConfirm facadeConfirmResult(boolean sameWebView,
            long startEpoch, long currentEpoch, long startDocumentEpoch,
            long currentDocumentEpoch, String startUrl, String currentUrl,
            boolean currentPageIsApp, String result) {
        if (!sameWebView || startEpoch != currentEpoch
                || startDocumentEpoch != currentDocumentEpoch
                || startUrl == null || !startUrl.equals(currentUrl)
                || !currentPageIsApp) {
            return FacadeConfirm.IGNORED_STALE;
        }
        if (!"true".equals(result)) return FacadeConfirm.FAILED;
        return FacadeConfirm.CONFIRMED;
    }

    /**
     * Tokenless boot calls (theme/language before the facade exists) are only
     * allowed while neither an install is in flight nor a facade is installed.
     */
    static boolean tokenlessAllowed(boolean facadeInstalled,
            boolean installPending) {
        return !facadeInstalled && !installPending;
    }

    /**
     * Build the main-frame facade script installed by
     * {@code MainActivity.installBridgeFacade}.
     *
     * The script is idempotent: if a facade is already installed in this
     * document it never rotates the token, never re-wraps, and never reads the
     * facade as if it were the raw bridge. It captures the raw interface only
     * on a valid raw object; the raw object is then only reachable through the
     * closure, not through a global property. Caller auth additionally checks
     * the per-document epoch marker and means this facade is the live one.
     */
    static String facadeScript(String token, long epoch,
            List<String> appOrigins) {
        StringBuilder allowed = new StringBuilder("[");
        if (appOrigins != null) {
            for (int i = 0; i < appOrigins.size(); i++) {
                if (i > 0) allowed.append(',');
                allowed.append(jsString(appOrigins.get(i)));
            }
        }
        allowed.append(']');
        String tok = jsString(token == null ? "" : token);
        return "(function(){try{"
                + "if(window.__gitgitBridgeReady===true){"
                + "var existing=window.GitgitAndroid;"
                + "if(existing&&existing.__gitgitFacade===true){"
                + "return window.__gitgitBridgeEpoch===" + epoch + ";}"
                + "}"
                + "var raw=window.GitgitAndroid;"
                + "if(!raw"
                + "||typeof raw._setTheme!=='function'"
                + "||typeof raw._setLanguage!=='function'"
                + "||typeof raw._openExternal!=='function'"
                + "||typeof raw._openSettings!=='function'"
                + "||typeof raw._saveImage!=='function')return false;"
                + "var allowed=" + allowed + ";"
                + "if(allowed.indexOf(location.origin)<0)return false;"
                + "var token=" + tok + ";"
                + "var epoch=" + epoch + ";"
                + "function ok(){try{return allowed.indexOf(location.origin)>=0"
                + "&&window.__gitgitBridgeReady===true"
                + "&&window.__gitgitBridgeEpoch===epoch"
                + "&&window.GitgitAndroid===f;}catch(e){return false;}}"
                + "var f={"
                + "setTheme:function(d){if(!ok())return;return raw._setTheme(token,epoch,!!d);},"
                + "setLanguage:function(l){if(!ok())return;return raw._setLanguage(token,epoch,String(l));},"
                + "openExternal:function(u){if(!ok())return;return raw._openExternal(token,epoch,String(u));},"
                + "openSettings:function(s){if(!ok())return;return raw._openSettings(token,epoch,String(s));},"
                + "saveImage:function(d,n){if(!ok())return false;return raw._saveImage(token,epoch,String(d),String(n));}"
                + "};"
                + "try{Object.defineProperty(f,'__gitgitFacade',{value:true});}"
                + "catch(markerErr){f.__gitgitFacade=true;}"
                + "window.GitgitAndroid=f;"
                + "window.__gitgitBridgeEpoch=epoch;"
                + "window.__gitgitBridgeReady=true;"
                + "if(window.GitgitAndroid!==f"
                + "||window.__gitgitBridgeEpoch!==epoch"
                + "||window.__gitgitBridgeReady!==true)return false;"
                + "return true;"
                + "}catch(e){return false;}})()";
    }

    private static String jsString(String value) {
        if (value == null) return "null";
        StringBuilder b = new StringBuilder("\"");
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            if (c == '"' || c == '\\') {
                b.append('\\').append(c);
            } else if (c < 0x20) {
                b.append(String.format(Locale.ROOT, "\\u%04x", (int) c));
            } else {
                b.append(c);
            }
        }
        return b.append('"').toString();
    }

    /** True when the bridge may service a call from this document/instance. */
    static boolean allowsCall(String currentUrl, List<BackNavigation.Origin> appOrigins,
            boolean sameWebView, long requestEpoch, long currentEpoch) {
        if (!sameWebView) return false;
        if (requestEpoch != currentEpoch) return false;
        return BackNavigation.isAppPage(currentUrl, appOrigins);
    }

    /** True when the bridge interface should be present for a main document. */
    static boolean shouldExpose(String url, List<BackNavigation.Origin> appOrigins) {
        return appOrigins != null && BackNavigation.isAppPage(url, appOrigins);
    }

    /** Constant-time comparison of the per-document bridge token. */
    static boolean tokensMatch(String provided, String expected) {
        if (provided == null || expected == null || expected.isEmpty()) {
            return false;
        }
        return MessageDigest.isEqual(
                provided.getBytes(StandardCharsets.UTF_8),
                expected.getBytes(StandardCharsets.UTF_8));
    }

    /**
     * True when a subframe document request must be blocked: it is not the
     * main frame, the main document is a trusted app page (bridge exposed), and
     * the frame would load a non-app origin with document-navigation shape.
     */
    static boolean blocksUntrustedFrame(String mainUrl, String frameUrl,
            List<BackNavigation.Origin> appOrigins, boolean isMainFrame,
            Map<String, String> headers) {
        if (isMainFrame) return false;
        if (!shouldExpose(mainUrl, appOrigins)) return false;
        if (BackNavigation.isAppPage(frameUrl, appOrigins)) return false;
        return looksLikeFrameNavigation(headers);
    }

    static boolean looksLikeFrameNavigation(Map<String, String> headers) {
        if (headers == null || headers.isEmpty()) return false;
        String dest = header(headers, "Sec-Fetch-Dest");
        if (dest != null) {
            String d = dest.trim().toLowerCase(Locale.ROOT);
            if ("iframe".equals(d) || "frame".equals(d) || "fencedframe".equals(d)
                    || "embed".equals(d) || "object".equals(d)) {
                return true;
            }
        }
        String mode = header(headers, "Sec-Fetch-Mode");
        if (mode != null && "navigate".equals(mode.trim().toLowerCase(Locale.ROOT))) {
            return true;
        }
        String accept = header(headers, "Accept");
        return accept != null && accept.toLowerCase(Locale.ROOT).contains("text/html");
    }

    private static String header(Map<String, String> headers, String wanted) {
        for (Map.Entry<String, String> entry : headers.entrySet()) {
            if (entry.getKey() != null && entry.getKey().equalsIgnoreCase(wanted)) {
                return entry.getValue();
            }
        }
        return null;
    }
}
