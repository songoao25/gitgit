package win.songsong.gitgit;

import java.net.URI;

final class BackNavigation {
    private BackNavigation() {}

    static boolean isAppPage(String url, String primary, String mirror) {
        try {
            URI page = URI.create(url);
            String host = page.getHost();
            return "https".equalsIgnoreCase(page.getScheme())
                    && (primary.equalsIgnoreCase(host) || mirror.equalsIgnoreCase(host))
                    && (page.getPort() == -1 || page.getPort() == 443);
        } catch (IllegalArgumentException malformed) {
            return false;
        }
    }
}
