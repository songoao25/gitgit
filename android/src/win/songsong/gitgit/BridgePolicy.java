package win.songsong.gitgit;

import java.util.List;
import java.util.Locale;
import java.util.Map;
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
