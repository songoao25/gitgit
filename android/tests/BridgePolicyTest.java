package win.songsong.gitgit;

import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Pure-policy checks for the bridge/frame trust boundary and back queue gate. */
public final class BridgePolicyTest {
    private static int passed = 0;
    private static void check(boolean cond, String msg) {
        if (!cond) throw new AssertionError(msg);
        passed++;
    }

    private static Map<String, String> headers(String... kv) {
        Map<String, String> m = new HashMap<>();
        for (int i = 0; i + 1 < kv.length; i += 2) m.put(kv[i], kv[i + 1]);
        return m;
    }

    public static void main(String[] args) {
        OriginPolicy prod = OriginPolicy.production(
                "https://gitgit.songsong.win/", "https://gitgit.pages.dev/",
                "https://github.com");
        OriginPolicy test = OriginPolicy.forTest("http://10.0.2.2:8799",
                "http://10.0.2.2:8800", "http://10.0.2.2:8801");
        List<BackNavigation.Origin> apps = test.appOrigins();

        /* Caller auth: same WebView instance + same epoch + app document. */
        check(BridgePolicy.allowsCall("http://10.0.2.2:8799/spa", apps,
                true, 7L, 7L), "valid app call");
        check(!BridgePolicy.allowsCall("http://10.0.2.2:8799/spa", apps,
                false, 7L, 7L), "stale webview rejected");
        check(!BridgePolicy.allowsCall("http://10.0.2.2:8799/spa", apps,
                true, 6L, 7L), "stale epoch rejected");
        check(!BridgePolicy.allowsCall("http://10.0.2.2:8801/trap", apps,
                true, 7L, 7L), "external main doc rejected");
        check(!BridgePolicy.allowsCall("http://10.0.2.2:8800/login", apps,
                true, 7L, 7L), "oauth main doc rejected");
        check(!BridgePolicy.allowsCall("https://gitgit.songsong.win/", apps,
                true, 7L, 7L), "prod host rejected in test policy");
        check(!BridgePolicy.allowsCall(null, apps, true, 7L, 7L), "null url rejected");
        check(BridgePolicy.allowsCall("https://gitgit.songsong.win/",
                prod.appOrigins(), true, 9L, 9L), "prod app allowed in prod policy");

        /* Token is required for sensitive calls and compared exactly. */
        check(BridgePolicy.tokensMatch("abc123", "abc123"), "token match");
        check(!BridgePolicy.tokensMatch("abc123", "abc124"), "token mismatch");
        check(!BridgePolicy.tokensMatch(null, "abc"), "null token rejected");
        check(!BridgePolicy.tokensMatch("abc", null), "null expected rejected");
        check(!BridgePolicy.tokensMatch("", ""), "empty tokens rejected");

        /* Bridge exposure is app-origin only. */
        check(BridgePolicy.shouldExpose("http://10.0.2.2:8799/x", apps), "expose app");
        check(!BridgePolicy.shouldExpose("http://10.0.2.2:8801/x", apps), "hide external");
        check(!BridgePolicy.shouldExpose("http://10.0.2.2:8800/login", apps), "hide oauth");
        check(!BridgePolicy.shouldExpose(null, apps), "hide null");

        /* Untrusted subframe document navigation is blocked on app documents. */
        check(BridgePolicy.blocksUntrustedFrame("http://10.0.2.2:8799/spa",
                "http://10.0.2.2:8801/bridge-probe", apps, false,
                headers("Sec-Fetch-Dest", "iframe",
                        "Sec-Fetch-Mode", "navigate")), "external iframe blocked");
        check(BridgePolicy.blocksUntrustedFrame("http://10.0.2.2:8799/spa",
                "http://10.0.2.2:8800/login", apps, false,
                headers("Sec-Fetch-Dest", "iframe")), "oauth iframe blocked");
        check(!BridgePolicy.blocksUntrustedFrame("http://10.0.2.2:8799/spa",
                "http://10.0.2.2:8799/child", apps, false,
                headers("Sec-Fetch-Dest", "iframe")), "same-origin app iframe allowed");
        check(!BridgePolicy.blocksUntrustedFrame("http://10.0.2.2:8799/spa",
                "http://10.0.2.2:8801/pic.png", apps, false,
                headers("Sec-Fetch-Dest", "image",
                        "Sec-Fetch-Mode", "no-cors")), "cross-origin image allowed");
        check(!BridgePolicy.blocksUntrustedFrame("http://10.0.2.2:8799/spa",
                "https://cdn.example/x.js", apps, false,
                headers("Sec-Fetch-Dest", "script")), "cross-origin script allowed");
        check(!BridgePolicy.blocksUntrustedFrame("http://10.0.2.2:8801/trap",
                "http://10.0.2.2:8800/login", apps, false,
                headers("Sec-Fetch-Dest", "iframe")), "non-app main page frame allowed");
        check(!BridgePolicy.blocksUntrustedFrame("http://10.0.2.2:8799/spa",
                "http://10.0.2.2:8801/x", apps, true,
                headers("Sec-Fetch-Dest", "iframe")), "main frame never frame-blocked");
        check(BridgePolicy.blocksUntrustedFrame("http://10.0.2.2:8799/spa",
                "http://10.0.2.2:8801/x", apps, false,
                headers("Accept", "text/html")), "html accept fallback blocks");
        check(!BridgePolicy.blocksUntrustedFrame("http://10.0.2.2:8799/spa",
                "http://10.0.2.2:8801/api", apps, false,
                headers("Accept", "application/json")), "json subresource allowed");

        /* P0: outbound hand-off / rejected URLs must not revoke the live app
           document's bridge; only an actual in-shell navigation does. */
        check(BridgePolicy.mainFrameRoute("https://gitgit.songsong.win/feed",
                prod, false) == BridgePolicy.MainFrameRoute.LOAD_IN_SHELL,
                "prod app page loads in-shell");
        check(BridgePolicy.mainFrameRoute("https://gitgit.pages.dev/feed",
                prod, false) == BridgePolicy.MainFrameRoute.LOAD_IN_SHELL,
                "prod mirror page loads in-shell");
        check(BridgePolicy.mainFrameRoute(
                        "https://github.com/login/oauth/authorize", prod, false)
                        == BridgePolicy.MainFrameRoute.LOAD_IN_SHELL,
                "OAuth path loads in-shell");
        check(BridgePolicy.mainFrameRoute("https://github.com/user/repo",
                prod, false) == BridgePolicy.MainFrameRoute.HAND_OFF_EXTERNAL,
                "GitHub repo opens external browser");
        /* Device-code authorization must never replace the app page that
           polls the code: the page needs to survive cancel/expiry/retry. */
        check(BridgePolicy.isDeviceAuthorizationUrl(
                "https://github.com/login/device"), "device auth URL allowed");
        check(BridgePolicy.isDeviceAuthorizationUrl(
                "https://github.com:443/login/device?x=1"),
                "device auth URL default port/query allowed");
        check(!BridgePolicy.isDeviceAuthorizationUrl(
                "https://github.com/login/device/"), "device auth trailing slash rejected");
        check(!BridgePolicy.isDeviceAuthorizationUrl(
                "http://github.com/login/device"), "device auth http rejected");
        check(!BridgePolicy.isDeviceAuthorizationUrl(
                "https://github.com:8443/login/device"), "device auth other port rejected");
        check(!BridgePolicy.isDeviceAuthorizationUrl(
                "https://github.com.evil.com/login/device"), "device auth fake host rejected");
        check(!BridgePolicy.isDeviceAuthorizationUrl(
                "https://user@github.com/login/device"), "device auth userinfo rejected");
        check(!BridgePolicy.isDeviceAuthorizationUrl(
                "https://gitgit.songsong.win/login/device"), "device auth path on app host rejected");
        check(!BridgePolicy.isDeviceAuthorizationUrl(null), "device auth null rejected");
        check(BridgePolicy.mainFrameRoute("https://github.com/login/device",
                prod, false) == BridgePolicy.MainFrameRoute.HAND_OFF_EXTERNAL,
                "device auth page opens external browser, not in-shell");
        check(BridgePolicy.mainFrameRoute("https://github.com/login/device?x=1",
                prod, false) == BridgePolicy.MainFrameRoute.HAND_OFF_EXTERNAL,
                "device auth page with query opens external browser");
        check(!BridgePolicy.revokesBridgeOnMainFrameOverride(
                        "https://github.com/login/device", prod, false),
                "device auth hand-off keeps the polling page bridge alive");
        check(BridgePolicy.mainFrameRoute("https://github.com/login/device",
                        test, true) == BridgePolicy.MainFrameRoute.DROP,
                "test build drops production device auth URL");
        check(BridgePolicy.mainFrameRoute("https://example.com/x", prod, false)
                        == BridgePolicy.MainFrameRoute.HAND_OFF_EXTERNAL,
                "other external https opens browser");
        check(BridgePolicy.mainFrameRoute("http://example.com/x", prod, false)
                        == BridgePolicy.MainFrameRoute.HAND_OFF_EXTERNAL,
                "external http opens browser");
        check(BridgePolicy.mainFrameRoute("tel:+123", prod, false)
                        == BridgePolicy.MainFrameRoute.HAND_OFF_EXTERNAL,
                "tel hands off");
        check(BridgePolicy.mainFrameRoute("mailto:a@b.example", prod, false)
                        == BridgePolicy.MainFrameRoute.HAND_OFF_EXTERNAL,
                "mailto hands off");
        check(BridgePolicy.mainFrameRoute("sms:+123", prod, false)
                        == BridgePolicy.MainFrameRoute.HAND_OFF_EXTERNAL,
                "sms hands off");
        check(BridgePolicy.mainFrameRoute("market://details?id=x", prod, false)
                        == BridgePolicy.MainFrameRoute.HAND_OFF_EXTERNAL,
                "market hands off");
        check(BridgePolicy.mainFrameRoute("javascript:alert(1)", prod, false)
                        == BridgePolicy.MainFrameRoute.DROP,
                "javascript scheme dropped");
        check(BridgePolicy.mainFrameRoute("file:///sdcard/x", prod, false)
                        == BridgePolicy.MainFrameRoute.DROP,
                "file scheme dropped");
        check(BridgePolicy.mainFrameRoute("data:text/html,x", prod, false)
                        == BridgePolicy.MainFrameRoute.DROP,
                "data scheme dropped");
        check(BridgePolicy.mainFrameRoute("intent://x", prod, false)
                        == BridgePolicy.MainFrameRoute.DROP,
                "intent scheme dropped");
        check(BridgePolicy.mainFrameRoute("not a url", prod, false)
                        == BridgePolicy.MainFrameRoute.DROP,
                "malformed target dropped");
        check(BridgePolicy.mainFrameRoute(null, prod, false)
                        == BridgePolicy.MainFrameRoute.DROP,
                "null target dropped");
        check(!BridgePolicy.revokesBridgeOnMainFrameOverride(
                        "https://github.com/user/repo", prod, false),
                "external repo link does not revoke bridge");
        check(!BridgePolicy.revokesBridgeOnMainFrameOverride(
                        "https://example.com/x", prod, false),
                "external page link does not revoke bridge");
        check(!BridgePolicy.revokesBridgeOnMainFrameOverride(
                        "tel:+123", prod, false),
                "tel hand-off does not revoke bridge");
        check(!BridgePolicy.revokesBridgeOnMainFrameOverride(
                        "javascript:alert(1)", prod, false),
                "dropped scheme does not revoke bridge");
        check(BridgePolicy.revokesBridgeOnMainFrameOverride(
                        "https://gitgit.songsong.win/feed", prod, false),
                "app page navigation revokes bridge");
        check(BridgePolicy.revokesBridgeOnMainFrameOverride(
                        "https://github.com/login/oauth/authorize", prod, false),
                "OAuth in-shell navigation revokes bridge");

        /* Test builds keep fixture external origins in-shell for fixture
           scenarios, and drop everything else without revoking. */
        check(BridgePolicy.mainFrameRoute("http://10.0.2.2:8799/spa",
                        test, true) == BridgePolicy.MainFrameRoute.LOAD_IN_SHELL,
                "test app fixture loads in-shell");
        check(BridgePolicy.mainFrameRoute("http://10.0.2.2:8801/trap",
                        test, true) == BridgePolicy.MainFrameRoute.LOAD_IN_SHELL,
                "test external fixture loads in-shell");
        check(BridgePolicy.mainFrameRoute("https://example.invalid/repo",
                        test, true) == BridgePolicy.MainFrameRoute.DROP,
                "test build drops non-fixture external URL");
        check(!BridgePolicy.revokesBridgeOnMainFrameOverride(
                        "https://example.invalid/repo", test, true),
                "test blocked non-fixture URL does not revoke bridge");
        check(BridgePolicy.mainFrameRoute("tel:+123", test, true)
                        == BridgePolicy.MainFrameRoute.DROP,
                "test build drops tel hand-off");
        check(!BridgePolicy.revokesBridgeOnMainFrameOverride(
                        "tel:+123", test, true),
                "test dropped tel does not revoke bridge");

        /* After a real in-shell navigation only the new document/token/epoch
           may call; the previous document's token and epoch are rejected. */
        long oldEpoch = 7L;
        long newEpoch = 8L;
        check(BridgePolicy.allowsCall("https://gitgit.songsong.win/feed",
                        prod.appOrigins(), true, oldEpoch, oldEpoch),
                "live external handoff keeps old app call valid");
        check(!BridgePolicy.allowsCall("https://gitgit.songsong.win/feed",
                        prod.appOrigins(), true, oldEpoch, newEpoch),
                "old epoch rejected after in-shell navigation");
        check(!BridgePolicy.allowsCall("https://github.com/login",
                        prod.appOrigins(), true, newEpoch, newEpoch),
                "OAuth document cannot call app bridge");
        check(BridgePolicy.allowsCall("https://gitgit.songsong.win/feed",
                        prod.appOrigins(), true, newEpoch, newEpoch),
                "new document epoch allowed");
        check(!BridgePolicy.tokensMatch("old-doc-token", "new-doc-token"),
                "old token rejected after new facade install");

        /* Facade install: idempotent per document, rejects other-doc / non-app. */
        String appUrl = "http://10.0.2.2:8799/spa";
        String otherUrl = "http://10.0.2.2:8799/new";
        check(BridgePolicy.facadeInstallDecision(false, appUrl, appUrl, true)
                        == BridgePolicy.FacadeInstall.INSTALL,
                "first PageFinished installs facade");
        check(BridgePolicy.facadeInstallDecision(true, appUrl, appUrl, true)
                        == BridgePolicy.FacadeInstall.SKIP_ALREADY_INSTALLED,
                "repeated PageFinished does not rotate facade");
        check(BridgePolicy.facadeInstallDecision(false, appUrl, otherUrl, true)
                        == BridgePolicy.FacadeInstall.REJECT_OTHER_DOCUMENT,
                "late old PageFinished ignored for current doc");
        check(BridgePolicy.facadeInstallDecision(false, "http://10.0.2.2:8800/login",
                        "http://10.0.2.2:8800/login", false)
                        == BridgePolicy.FacadeInstall.REJECT_NOT_APP,
                "non-app document gets no facade");
        check(BridgePolicy.facadeInstallDecision(false, appUrl, null, true)
                        == BridgePolicy.FacadeInstall.REJECT_MISSING_URL,
                "missing actual URL fails closed");
        check(BridgePolicy.facadeInstallDecision(false, null, appUrl, true)
                        == BridgePolicy.FacadeInstall.REJECT_MISSING_URL,
                "missing callback URL fails closed");
        check(BridgePolicy.facadeInstallDecision(false, appUrl,
                        "http://10.0.2.2:8800/login", true)
                        == BridgePolicy.FacadeInstall.REJECT_OTHER_DOCUMENT,
                "old app callback cannot install on OAuth doc");

        /* Async install results bind to the initiating document generation. */
        check(BridgePolicy.facadeConfirmResult(true, 5L, 5L, 10L, 10L,
                        appUrl, appUrl, true, "true")
                        == BridgePolicy.FacadeConfirm.CONFIRMED,
                "current document install callback confirmed");
        check(BridgePolicy.facadeConfirmResult(true, 5L, 5L, 10L, 10L,
                        appUrl, appUrl, true, "false")
                        == BridgePolicy.FacadeConfirm.FAILED,
                "install script failure reported");
        check(BridgePolicy.facadeConfirmResult(true, 5L, 6L, 10L, 11L,
                        appUrl, appUrl, true, "true")
                        == BridgePolicy.FacadeConfirm.IGNORED_STALE,
                "old epoch install callback ignored");
        check(BridgePolicy.facadeConfirmResult(true, 5L, 5L, 10L, 10L,
                        appUrl, otherUrl, true, "true")
                        == BridgePolicy.FacadeConfirm.IGNORED_STALE,
                "old URL install callback ignored");
        check(BridgePolicy.facadeConfirmResult(false, 5L, 5L, 10L, 10L,
                        appUrl, appUrl, true, "true")
                        == BridgePolicy.FacadeConfirm.IGNORED_STALE,
                "replaced WebView install callback ignored");
        check(BridgePolicy.facadeConfirmResult(true, 5L, 5L, 10L, 10L,
                        appUrl, "http://10.0.2.2:8800/login", false, "true")
                        == BridgePolicy.FacadeConfirm.IGNORED_STALE,
                "callback after navigating to OAuth ignored");

        /* Tokenless theme/language window never reopens after install/pending. */
        check(BridgePolicy.tokenlessAllowed(false, false),
                "tokenless boot allowed before facade");
        check(!BridgePolicy.tokenlessAllowed(true, false),
                "tokenless rejected after facade installed");
        check(!BridgePolicy.tokenlessAllowed(false, true),
                "tokenless rejected during install");
        check(!BridgePolicy.tokenlessAllowed(true, true),
                "tokenless rejected when installed and pending");

        /* Unified Back busy gate: queue on in-flight, loading, or navPending. */
        check(BridgeNavigationQueueTest(), "back queue gate matrix");

        /* Test-mode guards fail closed for media/file chooser and isolation. */
        check(TestGuard.blocksFileChooser(), "test build blocks file chooser");
        check(TestGuard.blocksMediaSave(), "test build blocks public media save");
        TestGuard.noteIsolationFailure("unit-test-injection");
        check(TestGuard.isolationFailed(), "isolation failure state is sticky");

        System.out.println("BridgePolicyTest: " + passed + " checks passed");
    }

    private static boolean BridgeNavigationQueueTest() {
        return BackNavigation.shouldQueueBackPress(true, false, false)
                && BackNavigation.shouldQueueBackPress(false, true, false)
                && BackNavigation.shouldQueueBackPress(false, false, true)
                && BackNavigation.shouldQueueBackPress(false, true, true)
                && !BackNavigation.shouldQueueBackPress(false, false, false);
    }
}
