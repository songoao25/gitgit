package win.songsong.gitgit;

public final class BackNavigationTest {
    private static void check(String url, boolean expected) {
        boolean actual = BackNavigation.isAppPage(url, "gitgit.songsong.win", "gitgit.pages.dev");
        if (expected != actual) throw new AssertionError(url);
    }

    public static void main(String[] args) {
        check("https://gitgit.songsong.win/discover", true);
        check("https://GITGIT.pages.dev:443/@abc", true);
        check("https://github.com/login?return_to=https://gitgit.songsong.win/", false);
        check("https://example.org/gitgit.pages.dev", false);
        check("https://gitgit.pages.dev.example.org/", false);
        check("https://gitgit.pages.dev:8080/", false);
        check("http://gitgit.pages.dev/", false);
        check("about:blank", false);
        check("bad url", false);
    }
}
