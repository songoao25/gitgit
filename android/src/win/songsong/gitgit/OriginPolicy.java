package win.songsong.gitgit;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/**
 * Origin allow-list and navigation policy for one shell configuration.
 *
 * Production builds only accept the two published https origins and
 * github.com OAuth paths. Test builds (BuildMode.TEST) use a completely
 * separate set of explicit http fixture origins on the emulator host and never
 * include the production origins, so an internal test APK cannot touch the
 * real site, real OAuth, or real accounts.
 */
final class OriginPolicy {
    static final String PROD_OAUTH = "https://github.com";

    private final boolean test;
    private final String homeUrl;
    private final String mirrorUrl;
    private final List<BackNavigation.Origin> appOrigins;
    private final List<BackNavigation.Origin> oauthOrigins;
    private final List<BackNavigation.Origin> testExternalOrigins;

    private OriginPolicy(boolean test, String homeUrl, String mirrorUrl,
            List<BackNavigation.Origin> appOrigins,
            List<BackNavigation.Origin> oauthOrigins,
            List<BackNavigation.Origin> testExternalOrigins) {
        this.test = test;
        this.homeUrl = homeUrl;
        this.mirrorUrl = mirrorUrl;
        this.appOrigins = Collections.unmodifiableList(
                new ArrayList<>(appOrigins));
        this.oauthOrigins = Collections.unmodifiableList(
                new ArrayList<>(oauthOrigins));
        this.testExternalOrigins = Collections.unmodifiableList(
                new ArrayList<>(testExternalOrigins));
    }

    static OriginPolicy production(String home, String mirror, String oauth) {
        BackNavigation.Origin homeOrigin = BackNavigation.Origin.parse(home);
        BackNavigation.Origin mirrorOrigin = BackNavigation.Origin.parse(mirror);
        BackNavigation.Origin oauthOrigin = BackNavigation.Origin.parse(oauth);
        if (homeOrigin == null || mirrorOrigin == null || oauthOrigin == null) {
            throw new IllegalArgumentException("invalid production origins");
        }
        if (!"https".equals(homeOrigin.scheme)
                || !"https".equals(mirrorOrigin.scheme)
                || !"https".equals(oauthOrigin.scheme)) {
            throw new IllegalArgumentException("production origins must be https");
        }
        return new OriginPolicy(false, homeOrigin.originUrl() + "/",
                mirrorOrigin.originUrl() + "/",
                Arrays.asList(homeOrigin, mirrorOrigin),
                Collections.singletonList(oauthOrigin),
                Collections.emptyList());
    }

    /**
     * Test-only policy: app, OAuth and optional in-shell external fixture
     * origins must be explicit http origins on the emulator host with an
     * explicit port. Production hosts and arbitrary URLs are rejected.
     */
    static OriginPolicy forTest(String appOrigin, String oauthOrigin,
            String externalOrigin) {
        BackNavigation.Origin app = parseFixtureOrigin(appOrigin);
        if (app == null) return null;
        if (!app.explicitPort) return null;
        List<BackNavigation.Origin> oauth = new ArrayList<>();
        if (oauthOrigin != null && !oauthOrigin.trim().isEmpty()) {
            BackNavigation.Origin oauthParsed = parseFixtureOrigin(oauthOrigin);
            if (oauthParsed == null || !oauthParsed.explicitPort) return null;
            oauth.add(oauthParsed);
        }
        List<BackNavigation.Origin> external = new ArrayList<>();
        if (externalOrigin != null && !externalOrigin.trim().isEmpty()) {
            BackNavigation.Origin externalParsed =
                    parseFixtureOrigin(externalOrigin);
            if (externalParsed == null || !externalParsed.explicitPort) {
                return null;
            }
            external.add(externalParsed);
        }
        List<BackNavigation.Origin> appList = Collections.singletonList(app);
        return new OriginPolicy(true, app.originUrl() + "/", null,
                appList, oauth, external);
    }

    private static BackNavigation.Origin parseFixtureOrigin(String raw) {
        BackNavigation.Origin origin = BackNavigation.Origin.parse(raw);
        if (origin == null) return null;
        if (!"http".equals(origin.scheme)) return null;
        if (!("10.0.2.2".equals(origin.host)
                || "127.0.0.1".equals(origin.host)
                || "localhost".equals(origin.host))) {
            return null;
        }
        return origin;
    }

    boolean isTest() { return test; }
    String homeUrl() { return homeUrl; }
    /** Null for test builds (no mirror/production network fallback). */
    String mirrorUrl() { return mirrorUrl; }
    List<BackNavigation.Origin> appOrigins() { return appOrigins; }
    List<BackNavigation.Origin> oauthOrigins() { return oauthOrigins; }

    boolean isAppPage(String url) {
        return BackNavigation.isAppPage(url, appOrigins);
    }

    boolean isOAuthPage(String url) {
        return BackNavigation.isOAuthPage(url, oauthOrigins);
    }

    boolean isTestExternalPage(String url) {
        if (!test || testExternalOrigins.isEmpty()) return false;
        return BackNavigation.classify(url, appOrigins, oauthOrigins)
                == BackNavigation.PageKind.EXTERNAL
                && matchesAny(url, testExternalOrigins);
    }

    /**
     * True when the URL belongs to any explicitly configured fixture origin
     * (app, OAuth or external), regardless of path. Used only by the test
     * network allow-list; production builds always return false.
     */
    boolean isFixtureOriginUrl(String url) {
        if (!test) return false;
        return matchesAny(url, appOrigins)
                || matchesAny(url, oauthOrigins)
                || matchesAny(url, testExternalOrigins);
    }

    /** App origin strings in the exact form of window.location.origin. */
    List<String> appOriginUrls() {
        List<String> out = new ArrayList<>();
        for (BackNavigation.Origin origin : appOrigins) {
            out.add(origin.originUrl());
        }
        return out;
    }

    private static boolean matchesAny(String url, List<BackNavigation.Origin> origins) {
        for (BackNavigation.Origin origin : origins) {
            if (BackNavigation.isAppPage(url,
                    Collections.singletonList(origin))) return true;
        }
        return false;
    }

    /** URLs that may load inside the main WebView instead of the browser. */
    boolean allowsInShell(String url) {
        if (isAppPage(url) || isOAuthPage(url)) return true;
        return isTestExternalPage(url);
    }

    BackNavigation.Decision decide(String currentUrl, boolean canGoBack,
            String previousUrl) {
        return BackNavigation.decide(currentUrl, appOrigins, oauthOrigins,
                canGoBack, previousUrl);
    }

    BackNavigation.Decision appFallback(boolean canGoBack, String previousUrl) {
        return BackNavigation.appFallback(appOrigins, oauthOrigins,
                canGoBack, previousUrl);
    }
}
