mod policy;

use policy::{
    external_click_grant_allows, navigation_allowed, new_window_route, NewWindowRoute, Policy,
};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::webview::{NewWindowResponse, PageLoadEvent};
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder};

/// Trusted script added to the main frame on every page load. It records the
/// exact target of a trusted external link click in a closure and exposes a
/// one-time read helper; on_new_window asks for that grant and only hands the
/// requested URL to the system browser when it matches. Automatic redirects
/// and unrelated window.open() calls never reach the opener.
const LINK_BRIDGE_SCRIPT: &str = include_str!("link_bridge.js");

/// One-time read of the bridge's click grant. Runs in the page's main world;
/// the helper is non-configurable and returns `null` when no click is pending.
const TAKE_EXTERNAL_GRANT_JS: &str =
    "(typeof window.__gitgitTakeExternalClick === 'function') ? window.__gitgitTakeExternalClick() : null";

fn now_ms() -> i64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// Never log a full URL: only http(s) origin (no path, query, fragment,
/// credentials) or just the scheme for anything else.
fn safe_target(url: &Url) -> String {
    match url.scheme() {
        "http" | "https" => url.origin().ascii_serialization(),
        scheme => format!("{scheme}: (redacted)"),
    }
}

/// Error text can embed a URL with query parameters: replace each URL
/// token by its origin and bound the result.
fn redact_error(text: &str) -> String {
    let mut parts = Vec::new();
    for token in text.split_whitespace() {
        if token.contains("://") {
            match Url::parse(token) {
                Ok(u) => parts.push(u.origin().ascii_serialization()),
                Err(_) => parts.push("<url>".to_string()),
            }
        } else {
            parts.push(token.to_string());
        }
    }
    parts.join(" ").chars().take(300).collect()
}

fn open_external(handle: &AppHandle, url: &Url) {
    use tauri_plugin_opener::OpenerExt;
    if !policy::is_safe_external(url) || policy::is_github_auth(url) {
        eprintln!("gitgit: refused to open unsafe URL");
        return;
    }
    eprintln!("gitgit: open external {}", safe_target(url));
    let _ = handle.opener().open_url(url.as_str(), None::<&str>);
}

fn spawn_update_check(handle: AppHandle) {
    // Isolated test builds and explicit opt-out never install production
    // updates. Production still checks on launch.
    if cfg!(feature = "test-origin") {
        return;
    }
    if std::env::var("GITGIT_DESKTOP_NO_UPDATE").map(|v| v == "1").unwrap_or(false) {
        return;
    }
    tauri::async_runtime::spawn(async move {
        use tauri_plugin_updater::UpdaterExt;
        let updater = match handle.updater() {
            Ok(updater) => updater,
            Err(e) => {
                eprintln!("gitgit: updater unavailable: {}", redact_error(&e.to_string()));
                return;
            }
        };
        match updater.check().await {
            Ok(None) => eprintln!("gitgit: update check: up to date"),
            Ok(Some(update)) => {
                eprintln!("gitgit: update {} available", update.version);
                match update.download_and_install(|_, _| {}, || {}).await {
                    Ok(()) => {
                        // Never restart under the user; the title is the
                        // non-disruptive "installed, restart to apply" cue.
                        eprintln!("gitgit: update {} installed; restart to apply", update.version);
                        if let Some(w) = handle.get_webview_window("main") {
                            let _ = w.set_title("gitgit — update ready, restart to apply");
                        }
                    }
                    Err(e) => eprintln!("gitgit: update install failed: {}", redact_error(&e.to_string())),
                }
            }
            Err(e) => eprintln!("gitgit: update check failed: {}", redact_error(&e.to_string())),
        }
    });
}

/// How long a top-level load may stay pending before the in-window
/// connection error is shown. Tauri only reports `Started` after
/// `didCommitNavigation`; a refused connection never commits, so the
/// watchdog also counts the allowed navigation from `on_navigation`.
const LOAD_ERROR_AFTER_MS: i64 = 8000;

/// A navigation the policy allowed but that has not committed
/// (didCommitNavigation = PageLoadEvent::Started) yet. Only uncommitted
/// navigations may be replaced by the watchdog: once a page has committed
/// the user can see it, so slow images or subresources must never be
/// treated as a connection error (that would break OAuth and in-app state).
#[derive(Default)]
struct PendingNav {
    generation: u64,
    url: String,
    started_ms: i64,
}

#[derive(Default)]
struct LoadWatch {
    generation: u64,
    pending: Option<PendingNav>,
    /// URL of the committed page of the current generation (cleared on finish).
    committed_url: Option<String>,
    /// Last generation for which the native error page was shown.
    error_generation: u64,
    /// Exact data: URL the watchdog is about to navigate to. Only that exact
    /// URL is accepted by on_navigation, and only once.
    error_page: Option<String>,
}

fn same_url(a: &str, b: &str) -> bool {
    match (Url::parse(a), Url::parse(b)) {
        (Ok(x), Ok(y)) => x == y,
        _ => a == b,
    }
}

impl LoadWatch {
    fn note_navigation(&mut self, url: &str, now: i64) {
        self.generation += 1;
        self.pending = Some(PendingNav {
            generation: self.generation,
            url: url.to_string(),
            started_ms: now,
        });
        self.committed_url = None;
        self.error_page = None;
    }
    /// PageLoadEvent::Started = didCommitNavigation: the page is now shown.
    fn note_started(&mut self, url: &str) {
        if let Some(p) = &self.pending {
            if same_url(&p.url, url) {
                self.committed_url = Some(url.to_string());
                self.pending = None;
            }
        }
    }
    fn note_finished(&mut self, url: &str) {
        if self.pending.as_ref().is_some_and(|p| same_url(&p.url, url)) {
            self.pending = None;
        }
        if self.committed_url.as_deref().is_some_and(|c| same_url(c, url)) {
            self.committed_url = None;
        }
    }
    /// The generation whose allowed navigation has not committed in time.
    fn overdue(&self, now: i64, budget_ms: i64) -> Option<u64> {
        match &self.pending {
            Some(p) if now.saturating_sub(p.started_ms) >= budget_ms => Some(p.generation),
            _ => None,
        }
    }
    /// Main-thread re-check right before navigating to the error page. Fails
    /// if a newer navigation started, the page committed, or it finished.
    /// Clears pending so the error page load itself cannot re-trigger the watchdog.
    fn confirm_error(&mut self, generation: u64) -> bool {
        let same = self
            .pending
            .as_ref()
            .is_some_and(|p| p.generation == generation);
        if same {
            self.pending = None;
            self.error_generation = generation;
        }
        same
    }
    fn set_error_page(&mut self, url: String) {
        self.error_page = Some(url);
    }
    fn take_error_page(&mut self, url: &Url) -> bool {
        if self.error_page.as_deref() == Some(url.as_str()) {
            self.error_page = None;
            true
        } else {
            false
        }
    }
}

/// Percent-encode a small HTML document for a data: URL.
fn percent_encode(input: &str) -> String {
    let mut out = String::with_capacity(input.len() * 2);
    for b in input.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char)
            }
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}

/// Small self-contained error page shown inside the window when the app
/// origin cannot be reached. (`eval` / document.write does not work on the
/// blank document left by a failed provisional navigation, so the watchdog
/// navigates to this data: URL instead.) Its retry button navigates back to
/// `home`; a retry that also fails is caught by the watchdog again.
fn load_error_page_url(home: &Url) -> String {
    let home_html = home.as_str().replace('&', "&amp;").replace('"', "&quot;");
    let page = format!(r#"<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="gitgit-load-error" content="1"><meta name="viewport" content="width=device-width,initial-scale=1"><title>gitgit — 无法连接</title><style>
html,body{{height:100%;margin:0}}
body{{display:flex;align-items:center;justify-content:center;background:#0f172a;color:#e2e8f0;font:16px/1.6 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif}}
main{{max-width:420px;padding:32px;text-align:center}}
h1{{font-size:22px;margin:0 0 8px}}
p{{color:#94a3b8;margin:0 0 20px}}
button{{font:inherit;font-weight:600;color:#0f172a;background:#e2e8f0;border:0;border-radius:8px;padding:10px 24px;cursor:pointer}}
button:hover{{background:#fff}}
small{{display:block;color:#64748b;margin-top:16px}}
</style></head><body><main><h1>无法连接到 gitgit</h1><p>请检查网络连接，然后重试。</p><button id="gitgit-retry" type="button" onclick="location.href='{home_html}'">重试</button><small>gitgit — 桌面客户端</small></main></body></html>"#);
    format!("data:text/html;charset=utf-8,{}", percent_encode(&page))
}

/// Watches allowed navigations that never commit and only then shows the
/// static retry page. The re-check and the navigation both run on the main
/// thread, so a just-committed page or a newly started navigation cannot be
/// raced by the watchdog thread.
fn spawn_load_watchdog(state: Arc<Mutex<LoadWatch>>, handle: AppHandle, home: Url) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_millis(500));
        if handle.get_webview_window("main").is_none() {
            break;
        }
        let overdue = state
            .lock()
            .map(|s| s.overdue(now_ms(), LOAD_ERROR_AFTER_MS))
            .unwrap_or(None);
        let Some(generation) = overdue else { continue };
        let state = state.clone();
        let main_handle = handle.clone();
        let home = home.clone();
        let _ = handle.run_on_main_thread(move || {
            let confirmed = state
                .lock()
                .map(|mut s| s.confirm_error(generation))
                .unwrap_or(false);
            if !confirmed {
                return;
            }
            if let Some(w) = main_handle.get_webview_window("main") {
                if let Ok(url) = Url::parse(&load_error_page_url(&home)) {
                    if let Ok(mut s) = state.lock() {
                        s.set_error_page(url.as_str().to_string());
                    }
                    eprintln!("gitgit: navigation did not commit in time; showing retry page");
                    let _ = w.navigate(url);
                }
            }
        });
    });
}

fn main() {
    let policy = match Policy::configured() {
        Ok(policy) => policy,
        Err(e) => {
            eprintln!("gitgit: invalid origin configuration: {e}");
            std::process::exit(2);
        }
    };
    eprintln!("gitgit: environment {} ({})", policy.env_name(), safe_target(policy.home()));

    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_opener::init())
        .setup(move |app| {
            let handle = app.handle().clone();
            let update_handle = handle.clone();
            let watchdog_handle = handle.clone();
            let nav_policy = policy.clone();
            let new_window_policy = policy.clone();
            let home = policy.home().clone();
            let error_home = home.clone();
            let load_state = Arc::new(Mutex::new(LoadWatch::default()));
            if let Ok(mut state) = load_state.lock() {
                state.note_navigation(home.as_str(), now_ms());
            }
            let nav_load_state = load_state.clone();
            let page_load_state = load_state.clone();

            let builder = WebviewWindowBuilder::new(app, "main", WebviewUrl::External(home))
                .title("gitgit")
                .inner_size(1280.0, 860.0)
                .min_inner_size(380.0, 600.0)
                .initialization_script(LINK_BRIDGE_SCRIPT)
                .on_navigation(move |url| {
                    let error_page = nav_load_state
                        .lock()
                        .map(|mut s| s.take_error_page(url))
                        .unwrap_or(false);
                    if error_page {
                        return true;
                    }
                    let ok = navigation_allowed(url, &nav_policy);
                    if ok {
                        if let Ok(mut state) = nav_load_state.lock() {
                            state.note_navigation(url.as_str(), now_ms());
                        }
                    } else {
                        eprintln!("gitgit: blocked navigation to {}", safe_target(url));
                    }
                    ok
                })
                .on_page_load(move |_window, payload| match payload.event() {
                    PageLoadEvent::Started => {
                        if let Ok(mut state) = page_load_state.lock() {
                            state.note_started(payload.url().as_str());
                        }
                    }
                    PageLoadEvent::Finished => {
                        if let Ok(mut state) = page_load_state.lock() {
                            state.note_finished(payload.url().as_str());
                        }
                    }
                })
                .on_new_window(move |url, _features| {
                    match new_window_route(&url, &new_window_policy) {
                        NewWindowRoute::InApp => {
                            if let Some(main) = handle.get_webview_window("main") {
                                let _ = main.navigate(url);
                            }
                        }
                        NewWindowRoute::AskUserActivation => {
                            if let Some(main) = handle.get_webview_window("main") {
                                let h = handle.clone();
                                let u = url.clone();
                                let _ = main.eval_with_callback(TAKE_EXTERNAL_GRANT_JS, move |grant| {
                                    match external_click_grant_allows(&u, &grant, now_ms()) {
                                        Ok(()) => open_external(&h, &u),
                                        Err(reason) => eprintln!(
                                            "gitgit: blocked window.open to {} ({reason})",
                                            safe_target(&u)
                                        ),
                                    }
                                });
                            }
                        }
                        NewWindowRoute::Deny => {
                            eprintln!("gitgit: blocked window.open to {}", safe_target(&url));
                        }
                    }
                    NewWindowResponse::Deny
                });

            builder.build()?;
            spawn_update_check(update_handle);
            spawn_load_watchdog(load_state, watchdog_handle, error_home);
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("gitgit desktop failed to start");
}
#[cfg(test)]
mod load_watch_tests {
    use super::{LoadWatch, LOAD_ERROR_AFTER_MS};
    use tauri::Url;

    const APP: &str = "https://gitgit.songsong.win/";
    const APP2: &str = "https://gitgit.songsong.win/discover";
    const OAUTH: &str = "https://github.com/login";

    #[test]
    fn a_committed_page_is_never_replaced_even_if_resources_are_slow() {
        let mut w = LoadWatch::default();
        w.note_navigation(OAUTH, 1_000);
        w.note_started(OAUTH);
        assert_eq!(w.overdue(1_000 + LOAD_ERROR_AFTER_MS * 100, LOAD_ERROR_AFTER_MS), None);
        w.note_finished(OAUTH);
        assert_eq!(w.overdue(1_000 + LOAD_ERROR_AFTER_MS * 100, LOAD_ERROR_AFTER_MS), None);
    }

    #[test]
    fn a_navigation_that_never_commits_is_overdue_once_budget_passes() {
        let mut w = LoadWatch::default();
        w.note_navigation(APP, 1_000);
        assert_eq!(w.overdue(1_000 + LOAD_ERROR_AFTER_MS - 1, LOAD_ERROR_AFTER_MS), None);
        let g = w.overdue(1_000 + LOAD_ERROR_AFTER_MS, LOAD_ERROR_AFTER_MS).unwrap();
        assert!(w.confirm_error(g));
        assert_eq!(w.overdue(10_000_000, LOAD_ERROR_AFTER_MS), None, "shown once");
        assert!(!w.confirm_error(g), "cannot confirm twice");
    }

    #[test]
    fn a_late_started_or_finished_from_an_older_url_is_ignored() {
        let mut w = LoadWatch::default();
        w.note_navigation(APP, 1_000);
        w.note_navigation(APP2, 1_100);
        w.note_started(APP);
        assert_eq!(w.overdue(1_100 + LOAD_ERROR_AFTER_MS - 1, LOAD_ERROR_AFTER_MS), None);
        let g = w.overdue(1_100 + LOAD_ERROR_AFTER_MS, LOAD_ERROR_AFTER_MS).expect("B is still pending");
        w.note_finished(APP);
        assert!(w.confirm_error(g), "old Finished must not clear the new navigation timer");
    }

    #[test]
    fn a_finish_at_the_same_moment_wins_over_the_timeout() {
        let mut w = LoadWatch::default();
        w.note_navigation(APP, 1_000);
        w.note_started(APP);
        w.note_finished(APP);
        assert_eq!(w.overdue(1_000 + LOAD_ERROR_AFTER_MS, LOAD_ERROR_AFTER_MS), None);
        let g = w.generation;
        assert!(!w.confirm_error(g), "main-thread re-check sees the finished page");
    }

    #[test]
    fn an_error_page_is_allowed_exactly_once_by_exact_url() {
        let mut w = LoadWatch::default();
        w.note_navigation(APP, 0);
        let g = w.overdue(LOAD_ERROR_AFTER_MS, LOAD_ERROR_AFTER_MS).unwrap();
        assert!(w.confirm_error(g));
        let data = "data:text/html;charset=utf-8,<html>gitgit-load-error</html>";
        let url = Url::parse(data).unwrap();
        assert!(!w.take_error_page(&url), "not allowed before the watchdog sets it");
        w.set_error_page(url.as_str().to_string());
        assert!(w.take_error_page(&url), "exact generated page allowed once");
        assert!(!w.take_error_page(&url), "second use denied");
        for forged in [
            "data:text/html;charset=utf-8,<html>gitgit-load-error attacker</html>",
            "data:text/html,gitgit-load-error",
            "data:text/html;charset=utf-8,<html>other</html>",
        ] {
            assert!(!w.take_error_page(&Url::parse(forged).unwrap()), "marker alone is not enough");
        }
    }

    #[test]
    fn error_page_itself_does_not_rearm_and_a_retry_rearms() {
        let mut w = LoadWatch::default();
        w.note_navigation(APP, 0);
        let g = w.overdue(LOAD_ERROR_AFTER_MS, LOAD_ERROR_AFTER_MS).unwrap();
        assert!(w.confirm_error(g));
        w.note_started("data:text/html;charset=utf-8,x");
        w.note_finished("data:text/html;charset=utf-8,x");
        assert_eq!(w.overdue(LOAD_ERROR_AFTER_MS * 5, LOAD_ERROR_AFTER_MS), None, "no recursion");
        w.note_navigation(APP, 100_000);
        assert_eq!(w.overdue(100_000 + LOAD_ERROR_AFTER_MS - 1, LOAD_ERROR_AFTER_MS), None);
        assert!(w.overdue(100_000 + LOAD_ERROR_AFTER_MS, LOAD_ERROR_AFTER_MS).is_some(), "retry failing again is caught");
    }

    #[test]
    fn an_in_app_navigation_after_a_loaded_page_that_never_commits_is_caught() {
        let mut w = LoadWatch::default();
        w.note_navigation(APP, 0);
        w.note_started(APP);
        w.note_finished(APP);
        w.note_navigation(APP2, 10_000);
        assert_eq!(w.overdue(10_000 + LOAD_ERROR_AFTER_MS - 1, LOAD_ERROR_AFTER_MS), None);
        assert!(w.overdue(10_000 + LOAD_ERROR_AFTER_MS, LOAD_ERROR_AFTER_MS).is_some());
        w.note_navigation(APP2, 20_000);
        w.note_started(APP2);
        w.note_finished(APP2);
        assert_eq!(w.overdue(1_000_000, LOAD_ERROR_AFTER_MS), None);
    }

    #[test]
    fn a_delayed_commit_inside_the_budget_is_not_an_error() {
        let mut w = LoadWatch::default();
        w.note_navigation(OAUTH, 0);
        assert_eq!(w.overdue(LOAD_ERROR_AFTER_MS - 1, LOAD_ERROR_AFTER_MS), None);
        w.note_started(OAUTH);
        assert_eq!(w.overdue(LOAD_ERROR_AFTER_MS * 10, LOAD_ERROR_AFTER_MS), None);
        w.note_finished(OAUTH);
    }

    #[test]
    fn urls_compare_after_normalisation() {
        let mut w = LoadWatch::default();
        w.note_navigation("https://gitgit.songsong.win", 0);
        w.note_started("https://gitgit.songsong.win/");
        assert_eq!(w.overdue(LOAD_ERROR_AFTER_MS, LOAD_ERROR_AFTER_MS), None);
    }
}