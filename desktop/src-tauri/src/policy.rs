//! URL policy for the desktop webview.
//!
//! The window must run on the site's real origin so relative /api calls,
//! the __Host session cookie and the OAuth redirect work.  Everything
//! else is a strict allowlist, and external links can reach the system
//! browser only through a fresh user gesture (see main.rs).
//!
//! Environment selection is compile-time:
//!   default build            -> production origin only
//!   --features test-origin   -> GITGIT_TEST_ORIGIN (build-time env var),
//!                               a fixed trusted test preview origin
//!                               (https, or http on loopback only).
use tauri::Url;

pub const PRODUCTION_HOME: &str = "https://gitgit.songsong.win/";

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Policy {
    env_name: &'static str,
    home: Url,
    home_origin: String,
}

impl Policy {
    pub fn production() -> Self {
        let home = Url::parse(PRODUCTION_HOME).expect("production home url");
        let home_origin = home.origin().ascii_serialization();
        Self { env_name: "production", home, home_origin }
    }

    /// Compile-time environment selection. There is no runtime switch.
    pub fn configured() -> Result<Self, String> {
        if cfg!(feature = "test-origin") {
            let raw = option_env!("GITGIT_TEST_ORIGIN")
                .ok_or_else(|| "test-origin build needs compile-time GITGIT_TEST_ORIGIN".to_string())?;
            Self::for_test(raw)
        } else {
            Ok(Self::production())
        }
    }

    pub fn for_test(raw: &str) -> Result<Self, String> {
        let url = Url::parse(raw).map_err(|e| format!("invalid test origin: {e}"))?;
        let host = url.host_str().ok_or("test origin needs a host")?;
        let loopback = matches!(host, "localhost" | "127.0.0.1" | "::1");
        if url.scheme() != "https" && !(url.scheme() == "http" && loopback) {
            return Err("test origin must be https (or http on loopback)".into());
        }
        if !url.username().is_empty() || url.password().is_some() {
            return Err("credentials in origin".into());
        }
        if url.query().is_some() || url.fragment().is_some() {
            return Err("query or fragment in origin".into());
        }
        if url.path() != "/" {
            return Err("test origin must be a bare origin".into());
        }
        let home_origin = url.origin().ascii_serialization();
        let home = Url::parse(&format!("{home_origin}/")).map_err(|e| e.to_string())?;
        Ok(Self { env_name: "test", home, home_origin })
    }

    pub fn home(&self) -> &Url {
        &self.home
    }

    pub fn env_name(&self) -> &'static str {
        self.env_name
    }

    pub fn is_app_origin(&self, url: &Url) -> bool {
        if !url.username().is_empty() || url.password().is_some() {
            return false;
        }
        url.scheme() == "https" && url.origin().ascii_serialization() == self.home_origin
    }

    /// Same-origin site pages plus the exact GitHub login/session paths
    /// the OAuth round-trip needs.  Ports, host suffix tricks and
    /// userinfo URLs do not match.
    pub fn allows_in_app(&self, url: &Url) -> bool {
        self.is_app_origin(url) || is_github_auth(url)
    }
}

pub fn is_github_auth(url: &Url) -> bool {
    if url.scheme() != "https" || url.host_str() != Some("github.com") {
        return false;
    }
    if url.port_or_known_default() != Some(443) {
        return false;
    }
    if !url.username().is_empty() || url.password().is_some() {
        return false;
    }
    let path = url.path();
    path == "/login"
        || path.starts_with("/login/")
        || path == "/session"
        || path == "/sessions"
        || path.starts_with("/sessions/")
}

/// Anything we are willing to hand to the system browser: plain http(s)
/// with a host and no embedded credentials.  No file:/data:/javascript:/
/// custom scheme ever reaches the opener.
pub fn is_safe_external(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https")
        && url.host_str().is_some()
        && url.username().is_empty()
        && url.password().is_none()
}

/// On-navigation (webview initiates the navigation, no gesture proof is
/// available here): only in-app urls are allowed.  External urls are
/// denied here and never reach the system browser.
pub fn navigation_allowed(url: &Url, policy: &Policy) -> bool {
    policy.allows_in_app(url)
}

// GATE_MS matches the JS expression in main.rs (trusted click timestamp).
pub const NEW_WINDOW_GESTURE_MS: i64 = 1500;

pub fn trusted_click_fresh(now_ms: i64, click_ms: i64) -> bool {
    click_ms > 0 && click_ms <= now_ms && now_ms - click_ms < NEW_WINDOW_GESTURE_MS
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NewWindowRoute {
    InApp,
    AskUserActivation,
    Deny,
}

/// window.open / target=_blank: own pages stay in the main window;
/// safe external urls still need a fresh user activation checked by the
/// caller via navigator.userActivation before the system browser opens.
pub fn new_window_route(url: &Url, policy: &Policy) -> NewWindowRoute {
    if policy.allows_in_app(url) {
        NewWindowRoute::InApp
    } else if is_safe_external(url) {
        NewWindowRoute::AskUserActivation
    } else {
        NewWindowRoute::Deny
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn u(s: &str) -> Url {
        Url::parse(s).unwrap()
    }

    #[test]
    fn production_origin_is_exact() {
        let p = Policy::production();
        assert!(p.allows_in_app(&u("https://gitgit.songsong.win/")));
        assert!(p.allows_in_app(&u("https://gitgit.songsong.win/@someone?x=1")));
        assert!(!p.allows_in_app(&u("http://gitgit.songsong.win/")));
        assert!(!p.allows_in_app(&u("https://gitgit.songsong.win:444/")));
        assert!(!p.allows_in_app(&u("https://gitgit.songsong.win.evil.test/")));
        assert!(!p.allows_in_app(&u("https://evil.test/gitgit.songsong.win")));
        assert!(!p.allows_in_app(&u("https://user:pass@gitgit.songsong.win/")));
        assert!(!p.allows_in_app(&u("https://gitgit.pages.dev/")));
        assert!(!p.allows_in_app(&u("tauri://localhost/")));
    }

    #[test]
    fn github_auth_paths_are_exact() {
        assert!(is_github_auth(&u("https://github.com/login")));
        assert!(is_github_auth(&u("https://github.com/login?return_to=x")));
        assert!(is_github_auth(&u("https://github.com/login/oauth/authorize?a=b")));
        assert!(is_github_auth(&u("https://github.com/login/device")));
        assert!(is_github_auth(&u("https://github.com/login/device/confirmation")));
        assert!(is_github_auth(&u("https://github.com/sessions/two-factor/webauthn")));
        assert!(!is_github_auth(&u("https://github.com/login-evil")));
        assert!(!is_github_auth(&u("https://github.com/loginfoo/bar")));
        assert!(!is_github_auth(&u("https://github.com/other/repo")));
        assert!(!is_github_auth(&u("http://github.com/login")));
        assert!(!is_github_auth(&u("https://github.com:8443/login")));
        assert!(!is_github_auth(&u("https://github.com.evil.test/login")));
    }

    #[test]
    fn safe_external_schemes_only() {
        assert!(is_safe_external(&u("https://example.com/x?q=1#f")));
        assert!(is_safe_external(&u("http://example.com/")));
        assert!(!is_safe_external(&u("file:///etc/passwd")));
        assert!(!is_safe_external(&u("javascript:alert(1)")));
        assert!(!is_safe_external(&u("data:text/html,hi")));
        assert!(!is_safe_external(&u("mailto:a@b.test")));
        assert!(!is_safe_external(&u("custom-scheme://x")));
        assert!(!is_safe_external(&u("https://user:pass@example.com/")));
        assert!(!is_safe_external(&u("https://user@example.com/")));
    }

    #[test]
    fn external_navigation_is_denied_without_gesture() {
        let p = Policy::production();
        assert!(navigation_allowed(&u("https://gitgit.songsong.win/"), &p));
        assert!(navigation_allowed(&u("https://github.com/login"), &p));
        assert!(!navigation_allowed(&u("https://example.com/"), &p));
        assert!(!navigation_allowed(&u("javascript:alert(1)"), &p));
        assert!(!navigation_allowed(&u("https://github.com/other/repo"), &p));
    }

    #[test]
    fn trusted_click_gate_is_short_lived() {
        assert!(!trusted_click_fresh(10_000, 0));
        assert!(trusted_click_fresh(10_000, 9_999));
        assert!(trusted_click_fresh(10_000, 9_000));
        assert!(!trusted_click_fresh(10_000, 8_400));
        assert!(!trusted_click_fresh(10_000, 11_000));
    }

    #[test]
    fn new_window_routes() {
        let p = Policy::production();
        assert_eq!(new_window_route(&u("https://gitgit.songsong.win/@a"), &p), NewWindowRoute::InApp);
        assert_eq!(new_window_route(&u("https://github.com/login"), &p), NewWindowRoute::InApp);
        assert_eq!(new_window_route(&u("https://example.com/x"), &p), NewWindowRoute::AskUserActivation);
        assert_eq!(new_window_route(&u("file:///etc/passwd"), &p), NewWindowRoute::Deny);
        assert_eq!(new_window_route(&u("javascript:alert(1)"), &p), NewWindowRoute::Deny);
        assert_eq!(new_window_route(&u("https://user:pass@example.com/"), &p), NewWindowRoute::Deny);
    }

    #[test]
    fn test_origin_is_fixed_and_isolated() {
        let p = Policy::for_test("https://preview.example.test/").unwrap();
        assert_eq!(p.env_name(), "test");
        assert!(p.allows_in_app(&u("https://preview.example.test/@x")));
        assert!(!p.allows_in_app(&u("https://gitgit.songsong.win/")));
        assert_eq!(p.home().as_str(), "https://preview.example.test/");
        assert!(is_github_auth(&u("https://github.com/login")));
    }

    #[test]
    fn test_origin_accepts_loopback_http_only() {
        assert!(Policy::for_test("http://127.0.0.1:8787/").is_ok());
        assert!(Policy::for_test("http://localhost:8787/").is_ok());
        assert!(Policy::for_test("http://example.test/").is_err());
        assert!(Policy::for_test("https://example.test/path").is_err());
        assert!(Policy::for_test("https://example.test/?q=1").is_err());
        assert!(Policy::for_test("https://user@example.test/").is_err());
    }
}