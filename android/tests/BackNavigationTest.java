package win.songsong.gitgit;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/** Pure-policy checks for the 307 native-back decision table. */
public final class BackNavigationTest {
    private static int passed = 0;
    private static void check(boolean cond, String msg) {
        if (!cond) throw new AssertionError(msg);
        passed++;
    }
    private static void eq(Object got, Object want, String msg) {
        if (got == null ? want != null : !got.equals(want)) {
            throw new AssertionError(msg + ": expected " + want + ", got " + got);
        }
        passed++;
    }

    public static void main(String[] args) {
        OriginPolicy prod = OriginPolicy.production(
                "https://gitgit.songsong.win/", "https://gitgit.pages.dev/",
                "https://github.com");
        List<BackNavigation.Origin> apps = prod.appOrigins();
        List<BackNavigation.Origin> oauth = prod.oauthOrigins();

        /* Origin parsing is exact: scheme/host/port, no userinfo, bare only. */
        check(BackNavigation.Origin.parse("https://gitgit.songsong.win") != null, "bare origin");
        check(BackNavigation.Origin.parse("https://GITGIT.Songsong.WIN/") != null, "case + slash");
        check(BackNavigation.Origin.parse("https://gitgit.songsong.win:443/") != null, "explicit default port");
        check(BackNavigation.Origin.parse("https://u:p@gitgit.songsong.win") == null, "userinfo rejected");
        check(BackNavigation.Origin.parse("https://gitgit.songsong.win/x") == null, "path rejected");
        check(BackNavigation.Origin.parse("https://gitgit.songsong.win/?q=1") == null, "query rejected");
        check(BackNavigation.Origin.parse("javascript:alert(1)") == null, "scheme rejected");
        check(BackNavigation.Origin.parse("not a url") == null, "malformed rejected");

        /* App origin allow-list: exact https host only (prod: +pages.dev mirror). */
        check(prod.isAppPage("https://gitgit.songsong.win/@someone"), "app page");
        check(prod.isAppPage("https://gitgit.songsong.win:443/"), "app default port");
        check(prod.isAppPage("https://gitgit.pages.dev/discover"), "mirror page");
        check(!prod.isAppPage("http://gitgit.songsong.win/"), "http is not app");
        check(!prod.isAppPage("https://gitgit.songsong.win:8443/"), "non-default port");
        check(!prod.isAppPage("https://user@gitgit.songsong.win/"), "userinfo spoof");
        check(!prod.isAppPage("https://gitgit.songsong.win.evil.com/"), "suffix host");
        check(!prod.isAppPage("https://evil.com/gitgit.songsong.win"), "path substring");
        check(!prod.isAppPage("https://evil.com/login?next=https://gitgit.songsong.win/"), "return_to query");
        check(!prod.isAppPage("about:blank"), "about blank");
        check(!prod.isAppPage("bad url"), "malformed");
        check(!prod.isAppPage(null), "null");

        /* OAuth: exact github.com + exact auth paths only. */
        check(prod.isOAuthPage("https://github.com/login"), "login");
        check(prod.isOAuthPage("https://github.com/login/oauth/authorize?x=1"), "login child");
        check(prod.isOAuthPage("https://github.com/sessions/new"), "sessions");
        check(!prod.isOAuthPage("https://github.com/login/device"),
                "device authorization is not an in-shell OAuth page");
        check(!prod.allowsInShell("https://github.com/login/device"),
                "device authorization never loads in-shell");
        check(!prod.isOAuthPage("https://github.com/loginx"), "login prefix trick");
        check(!prod.isOAuthPage("https://github.com/pull/1"), "ordinary github page");
        check(!prod.isOAuthPage("https://github.com:8443/login"), "oauth other port");
        check(!prod.isOAuthPage("https://github.com.evil.com/login"), "oauth fake host");
        check(!prod.isOAuthPage("https://evil.com/github.com/login"), "oauth path trick");
        check(!prod.isOAuthPage("http://github.com/login"), "oauth http");

        /* Decision table: an app page asks the web layer first. */
        eq(prod.decide("https://gitgit.songsong.win/", false, null),
                BackNavigation.Decision.ASK_WEB, "app -> ask web");
        eq(prod.decide("https://gitgit.songsong.win/search", true,
                "https://gitgit.songsong.win/"),
                BackNavigation.Decision.ASK_WEB, "app deeper -> ask web");

        /* External / malformed / spoofed pages never run the app's JS. */
        eq(prod.decide("https://evil.com/x", false, null),
                BackNavigation.Decision.LOAD_HOME, "external cold -> home");
        eq(prod.decide("https://evil.com/x", true, "https://gitgit.songsong.win/"),
                BackNavigation.Decision.GO_BACK, "external with app prev -> back");
        eq(prod.decide("https://evil.com/x", true, "https://github.com/login"),
                BackNavigation.Decision.LOAD_HOME, "external with oauth prev -> home");
        eq(prod.decide("https://user@gitgit.songsong.win/", true,
                "https://gitgit.songsong.win/"),
                BackNavigation.Decision.GO_BACK, "userinfo spoof is external");
        eq(prod.decide("https://gitgit.songsong.win:8443/", false, null),
                BackNavigation.Decision.LOAD_HOME, "non-default port -> home");
        eq(prod.decide("about:blank", false, null),
                BackNavigation.Decision.LOAD_HOME, "about blank -> home");
        eq(prod.decide("not a url", false, null),
                BackNavigation.Decision.LOAD_HOME, "malformed -> home");
        eq(prod.decide(null, false, null),
                BackNavigation.Decision.LOAD_HOME, "null url -> home");

        /* OAuth cancel/return: back through history only when it is app/oauth. */
        eq(prod.decide("https://github.com/login", true, "https://gitgit.songsong.win/"),
                BackNavigation.Decision.GO_BACK, "oauth cancel -> back to app");
        eq(prod.decide("https://github.com/login/oauth/authorize", true,
                "https://github.com/login"),
                BackNavigation.Decision.GO_BACK, "oauth step -> back");
        eq(prod.decide("https://github.com/login", false, null),
                BackNavigation.Decision.LOAD_HOME, "cold oauth cancel -> home");
        eq(prod.decide("https://github.com/login", true, "https://evil.com/"),
                BackNavigation.Decision.LOAD_HOME, "oauth with external prev -> home");
        eq(prod.decide("https://github.com/login/device", true,
                "https://gitgit.songsong.win/"),
                BackNavigation.Decision.GO_BACK,
                "device auth page (if ever in history) returns to app");

        /* Web-handler fallback: only app history is safe; never re-enter OAuth. */
        eq(prod.appFallback(true, "https://gitgit.songsong.win/"),
                BackNavigation.Decision.GO_BACK, "fallback to app -> go back");
        eq(prod.appFallback(true, "https://github.com/login"),
                BackNavigation.Decision.BACKGROUND, "fallback to oauth -> background");
        eq(prod.appFallback(true, "https://evil.com/"),
                BackNavigation.Decision.BACKGROUND, "fallback to external -> background");
        eq(prod.appFallback(false, null),
                BackNavigation.Decision.BACKGROUND, "fallback root -> background");

        /* Isolated test policy: http fixture origins with explicit ports only. */
        OriginPolicy test = OriginPolicy.forTest("http://10.0.2.2:8799",
                "http://10.0.2.2:8800", "http://10.0.2.2:8801");
        check(test != null && test.isTest(), "test policy");
        check(test.isAppPage("http://10.0.2.2:8799/links"), "fixture app");
        check(test.isOAuthPage("http://10.0.2.2:8800/login"), "fixture oauth");
        check(test.isTestExternalPage("http://10.0.2.2:8801/trap"), "fixture external");
        check(test.allowsInShell("http://10.0.2.2:8801/trap"), "fixture external in shell");
        check(!test.isAppPage("https://gitgit.songsong.win/"), "test cannot reach prod app");
        check(!test.isOAuthPage("https://github.com/login"), "test cannot reach prod oauth");
        check(!test.isAppPage("http://10.0.2.2:8801/"), "external is not app");
        check(OriginPolicy.forTest("http://10.0.2.2", null, null) == null, "implicit port rejected");
        check(OriginPolicy.forTest("https://gitgit.songsong.win", null, null) == null, "prod host rejected for test");
        check(OriginPolicy.forTest(null, null, null) == null, "test needs an app origin");
        eq(test.decide("http://10.0.2.2:8801/trap", false, null),
                BackNavigation.Decision.LOAD_HOME, "fixture external cold -> home");
        eq(test.decide("http://10.0.2.2:8800/login", true, "http://10.0.2.2:8799/links"),
                BackNavigation.Decision.GO_BACK, "fixture oauth cancel -> back");

        /* Fixture-origin helper + app origin list used by network isolation
           and the in-page origin re-check. */
        check(test.isFixtureOriginUrl("http://10.0.2.2:8799/anything?x=1"),
                "fixture app any path");
        check(test.isFixtureOriginUrl("http://10.0.2.2:8800/login"), "fixture oauth origin");
        check(test.isFixtureOriginUrl("http://10.0.2.2:8801/trap"), "fixture external origin");
        check(!test.isFixtureOriginUrl("https://gitgit.songsong.win/"), "fixture helper rejects prod");
        check(!test.isFixtureOriginUrl("http://10.0.2.2:8899/canary"), "fixture helper rejects other port");
        check(!prod.isFixtureOriginUrl("https://gitgit.songsong.win/"),
                "prod policy has no fixture origins");
        eq(prod.appOriginUrls(),
                Arrays.asList("https://gitgit.songsong.win", "https://gitgit.pages.dev"),
                "prod app origin urls");
        eq(test.appOriginUrls(), Collections.singletonList("http://10.0.2.2:8799"),
                "test app origin urls");

        /* TestGuard network allow-list: test builds only allow fixture origins. */
        check(TestGuard.allowsNetworkUrl(test, "http://10.0.2.2:8799/links"),
                "test network allows fixture app");
        check(TestGuard.allowsNetworkUrl(test, "http://10.0.2.2:8801/trap"),
                "test network allows fixture external");
        check(TestGuard.allowsNetworkUrl(test, "data:image/png;base64,AAAA"),
                "data URL stays local");
        check(!TestGuard.allowsNetworkUrl(test, "https://gitgit.songsong.win/"),
                "test network blocks prod app");
        check(!TestGuard.allowsNetworkUrl(test, "https://github.com/login"),
                "test network blocks prod oauth");
        check(!TestGuard.allowsNetworkUrl(test, "http://10.0.2.2:8899/canary"),
                "test network blocks non-fixture port");
        check(!TestGuard.allowsNetworkUrl(test, "file:///etc/hosts"),
                "test network blocks file scheme");
        check(!TestGuard.allowsNetworkUrl(prod, "https://gitgit.songsong.win/"),
                "test network rejects prod policy");
        check(!TestGuard.allowsNetworkUrl(test, null), "null URL blocked");

        /* Back script: actual document origin + per-document epoch token,
           both checked before the page's __gitgitNativeBack is called. */
        String script = BackNavigation.backScript(test.appOriginUrls(), 7L);
        check(script.contains("[\"http://10.0.2.2:8799\"]"),
                "script embeds exact origin allow-list");
        check(script.contains("allowed.indexOf(location.origin)<0"),
                "script re-checks actual document origin");
        check(script.indexOf("location.origin") < script.indexOf("__gitgitNativeBack()"),
                "origin check precedes handler call");
        check(script.contains("window.__gitgitNativeBackEpoch!==7"),
                "script embeds expected epoch token");
        check(script.indexOf("__gitgitNativeBackEpoch") < script.indexOf("__gitgitNativeBack()"),
                "token check precedes handler call");
        check(!script.contains("gitgit.songsong.win"),
                "test script never trusts prod origins");

        System.out.println("BackNavigationTest: " + passed + " checks passed");
    }
}
