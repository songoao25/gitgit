package win.songsong.gitgit;

/**
 * Compile-time gates for internal test builds ({@link BuildMode#TEST}).
 *
 * A test APK must never touch the production site, production OAuth, GitHub,
 * the updater, the download manager, or any external app/settings screen.
 * Every test-only gate funnels through this class so there is one place to
 * audit; in release builds BuildMode.TEST is the constant false and the
 * branches are dead code.
 */
final class TestGuard {
    private static volatile boolean isolationFailed = false;

    private TestGuard() {}

    static boolean active() { return BuildMode.TEST; }

    /** Test-only diagnostics read by the adb acceptance harness (logcat). */
    static void log(String message) {
        if (BuildMode.TEST) System.out.println("GITGITDBG " + message);
    }

    /**
     * Fail closed when a test-only isolation mechanism cannot be installed
     * (for example ServiceWorker request interception failed to register, or
     * a blocked response could not be constructed). No page may be loaded
     * afterwards: without the guard the renderer could reach non-fixture hosts.
     */
    static void noteIsolationFailure(String reason) {
        isolationFailed = true;
        log("isolationFailed " + reason);
    }

    static boolean isolationFailed() { return isolationFailed; }

    /** Browser / market / mail / system-settings hand-offs are disabled. */
    static boolean blocksExternalIntents() { return BuildMode.TEST; }

    /** Update checks/downloads are disabled (all URLs point at production). */
    static boolean blocksUpdateAndDownloads() { return BuildMode.TEST; }

    /** Test builds never open the system file chooser. */
    static boolean blocksFileChooser() { return BuildMode.TEST; }

    /** Test builds never write posters into public Pictures. */
    static boolean blocksMediaSave() { return BuildMode.TEST; }

    /**
     * Network allow-list for a test build: only the explicitly configured
     * fixture origins (http on the emulator host with an explicit port) may
     * leave the WebView/renderer. data:/blob:/about: stay in-process.
     * Anything else — production hosts, other ports, other schemes — is
     * blocked before a request hits the network stack.
     */
    static boolean allowsNetworkUrl(OriginPolicy policy, String url) {
        if (!BuildMode.TEST) return true;
        if (policy == null || !policy.isTest() || url == null) return false;
        String value = url.trim();
        if (value.isEmpty()) return false;
        if (value.startsWith("data:") || value.startsWith("blob:")
                || value.startsWith("about:")) {
            return true;
        }
        return policy.isFixtureOriginUrl(value);
    }
}
