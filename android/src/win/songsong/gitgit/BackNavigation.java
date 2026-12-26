package win.songsong.gitgit;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Pure policy for Android's native back button.
 *
 * The WebView is a shared trust boundary: the shell may only execute
 * __gitgitNativeBack on a page whose origin we configured as an app origin.
 * Every other page (OAuth, external, malformed, userinfo, non-default port,
 * about:blank) is handled by an explicit native decision first.
 *
 * Decision table (current page -> where Back goes):
 *
 *   APP origin (verified)      -> ASK_WEB. If the same-document page returns
 *                                 true, the back gesture is consumed. If it
 *                                 returns false / throws / is stale, the app
 *                                 fallback is: GO_BACK only when the previous
 *                                 WebView history entry is another APP page,
 *                                 otherwise BACKGROUND (never re-enter OAuth
 *                                 or untrusted pages from app history).
 *   OAUTH origin + auth path   -> GO_BACK when the previous history entry is
 *                                 APP or OAUTH (cancel / previous auth step);
 *                                 LOAD_HOME when there is no such entry (cold
 *                                 OAuth cancel returns to app home).
 *   EXTERNAL / invalid / null  -> GO_BACK only when the previous history entry
 *                                 is an APP page; otherwise LOAD_HOME. The
 *                                 page's JavaScript is never consulted.
 *   WebView missing            -> BACKGROUND (moveTaskToBack).
 *
 * Origins are matched exactly: scheme, host, effective port, and no userinfo.
 * Production app origins are https only; a test build passes explicit
 * loopback/emulator fixture origins.
 */
final class BackNavigation {
    private BackNavigation() {}

    enum PageKind { APP, OAUTH, EXTERNAL }

    enum Decision {
        /** Verified app page: ask the web layer first, with generation guard. */
        ASK_WEB,
        /** Native WebView history back. */
        GO_BACK,
        /** Native load of the configured app home URL. */
        LOAD_HOME,
        /** Move the task to the background (root behaviour; never finish). */
        BACKGROUND
    }

    /**
     * A normalized origin (scheme, lowercase host, effective port).
     * Parsing rejects userinfo, paths other than "/", queries and fragments.
     */
    static final class Origin {
        final String scheme;
        final String host;
        final int port;
        final boolean explicitPort;

        private Origin(String scheme, String host, int port, boolean explicitPort) {
            this.scheme = scheme;
            this.host = host;
            this.port = port;
            this.explicitPort = explicitPort;
        }

        static Origin parse(String raw) {
            if (raw == null) return null;
            String value = raw.trim();
            if (value.isEmpty()) return null;
            try {
                URI uri = URI.create(value);
                if (!uri.isAbsolute()) return null;
                if (uri.getRawUserInfo() != null) return null;
                String scheme = uri.getScheme();
                if (scheme == null) return null;
                scheme = scheme.toLowerCase(Locale.ROOT);
                if (!"https".equals(scheme) && !"http".equals(scheme)) return null;
                String host = uri.getHost();
                if (host == null || host.isEmpty()) return null;
                String path = uri.getRawPath();
                if (path != null && !path.isEmpty() && !"/".equals(path)) return null;
                if (uri.getRawQuery() != null || uri.getRawFragment() != null) {
                    return null;
                }
                int port = uri.getPort();
                boolean explicitPort = port != -1;
                if (!explicitPort) port = defaultPort(scheme);
                if (port <= 0 || port > 65535) return null;
                return new Origin(scheme, host.toLowerCase(Locale.ROOT), port,
                        explicitPort);
            } catch (IllegalArgumentException malformed) {
                return null;
            }
        }

        boolean matches(URI page) {
            if (page == null || !page.isAbsolute()) return false;
            if (page.getRawUserInfo() != null) return false;
            String pageScheme = page.getScheme();
            if (pageScheme == null || !scheme.equalsIgnoreCase(pageScheme)) {
                return false;
            }
            String pageHost = page.getHost();
            if (pageHost == null || !host.equalsIgnoreCase(pageHost)) return false;
            int pagePort = page.getPort();
            if (pagePort == -1) pagePort = defaultPort(scheme);
            return pagePort == port;
        }

        /** Bare origin with an explicit non-default port, no trailing slash. */
        String originUrl() {
            String base = scheme + "://" + host;
            if (port != defaultPort(scheme)) base += ":" + port;
            return base;
        }

        @Override public String toString() { return originUrl(); }
    }

    private static int defaultPort(String scheme) {
        return "https".equals(scheme) ? 443 : 80;
    }

    private static URI parseUrl(String url) {
        if (url == null || url.isEmpty()) return null;
        try {
            URI uri = URI.create(url);
            return uri.isAbsolute() ? uri : null;
        } catch (IllegalArgumentException malformed) {
            return null;
        }
    }

    /** GitHub OAuth/login paths that may stay in the WebView. */
    static boolean isOAuthPath(String path) {
        if (path == null || path.isEmpty()) return false;
        /* Device-code authorization opens in the browser, not in-shell;
           treating it as an OAuth page would replace the polling page. */
        if ("/login/device".equals(path) || path.startsWith("/login/device/")) {
            return false;
        }
        return "/login".equals(path) || path.startsWith("/login/")
                || "/session".equals(path) || path.startsWith("/session/")
                || "/sessions".equals(path) || path.startsWith("/sessions/");
    }

    static PageKind classify(String url, List<Origin> appOrigins,
            List<Origin> oauthOrigins) {
        URI page = parseUrl(url);
        if (page == null) return PageKind.EXTERNAL;
        if (appOrigins != null) {
            for (Origin origin : appOrigins) {
                if (origin != null && origin.matches(page)) return PageKind.APP;
            }
        }
        if (oauthOrigins != null && isOAuthPath(page.getPath())) {
            for (Origin origin : oauthOrigins) {
                if (origin != null && origin.matches(page)) return PageKind.OAUTH;
            }
        }
        return PageKind.EXTERNAL;
    }

    static boolean isAppPage(String url, List<Origin> appOrigins) {
        return classify(url, appOrigins, null) == PageKind.APP;
    }

    static boolean isOAuthPage(String url, List<Origin> oauthOrigins) {
        return classify(url, null, oauthOrigins) == PageKind.OAUTH;
    }

    /**
     * Unified busy gate for a new Back press: queue whenever an async web
     * handler is in flight OR a prior GO_BACK/LOAD_HOME/load is navigating.
     * A press must never dispatch against the old or half-loaded document.
     */
    static boolean shouldQueueBackPress(boolean inFlight, boolean loadingMainFrame,
            boolean navPending) {
        return inFlight || loadingMainFrame || navPending;
    }

    /** Initial decision for a back press, before any JavaScript runs. */
    static Decision decide(String currentUrl, List<Origin> appOrigins,
            List<Origin> oauthOrigins, boolean canGoBack, String previousUrl) {
        PageKind current = classify(currentUrl, appOrigins, oauthOrigins);
        if (current == PageKind.APP) return Decision.ASK_WEB;
        PageKind previous = canGoBack
                ? classify(previousUrl, appOrigins, oauthOrigins)
                : PageKind.EXTERNAL;
        if (current == PageKind.OAUTH) {
            if (previous == PageKind.APP || previous == PageKind.OAUTH) {
                return Decision.GO_BACK;
            }
            return Decision.LOAD_HOME;
        }
        // EXTERNAL, malformed URL, about:blank, or missing URL: never run JS.
        if (canGoBack && previous == PageKind.APP) return Decision.GO_BACK;
        return Decision.LOAD_HOME;
    }

    /**
     * Native fallback after an APP page's web handler did not consume Back
     * (returned false/null, threw, or the verification failed). Only an APP
     * history entry is safe to return to; OAuth/external entries are not.
     */
    static Decision appFallback(List<Origin> appOrigins,
            List<Origin> oauthOrigins, boolean canGoBack, String previousUrl) {
        PageKind previous = canGoBack
                ? classify(previousUrl, appOrigins, oauthOrigins)
                : PageKind.EXTERNAL;
        if (canGoBack && previous == PageKind.APP) return Decision.GO_BACK;
        return Decision.BACKGROUND;
    }

    /**
     * Script evaluated before an app page may consume the back press.
     *
     * It re-checks the document at execution time: the actual
     * window.location.origin must be one of the configured app origins, and the
     * per-document token injected by the shell on page finish must equal the
     * epoch captured when the request was dispatched. Otherwise it returns
     * 's' (stale) without ever touching window.__gitgitNativeBack, so a
     * delayed request re-targeted to an OAuth/external trap page or to a newer
     * app document cannot run that page's handler. '1' means consumed, '0'
     * means not consumed.
     */
    static String backScript(List<String> appOrigins, long expectedEpoch) {
        StringBuilder allowed = new StringBuilder("[");
        if (appOrigins != null) {
            List<String> origins = new ArrayList<>(appOrigins);
            for (int i = 0; i < origins.size(); i++) {
                if (i > 0) allowed.append(',');
                allowed.append(jsString(origins.get(i)));
            }
        }
        allowed.append(']');
        return "(function(){try{"
                + "var allowed=" + allowed + ";"
                + "if(allowed.indexOf(location.origin)<0)return 's';"
                + "if(window.__gitgitNativeBackEpoch!==" + expectedEpoch + ")return 's';"
                + "if(typeof window.__gitgitNativeBack==='function'"
                + "&&window.__gitgitNativeBack()===true)return '1';"
                + "return '0';"
                + "}catch(e){return '0';}})()";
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
}
