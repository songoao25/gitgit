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
