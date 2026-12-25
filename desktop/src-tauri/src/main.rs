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

#[derive(Default)]
struct LoadWatch {
    navigating_since: Option<i64>,
    committing_since: Option<i64>,
    error_shown: bool,
}

impl LoadWatch {
    fn note_navigation(&mut self, now: i64) {
        self.navigating_since = Some(now);
        self.committing_since = None;
        self.error_shown = false;
    }
    fn note_commit(&mut self, now: i64) {
        self.navigating_since = None;
        self.committing_since = Some(now);
    }
    fn note_finished(&mut self) {
        self.navigating_since = None;
        self.committing_since = None;
        self.error_shown = false;
    }
    /// True exactly once per failed navigation attempt.
    fn should_show_error(&mut self, now: i64, budget_ms: i64) -> bool {
        if self.error_shown {
            return false;
        }
        let since = self.committing_since.or(self.navigating_since);
        let overdue = since.map(|t| now.saturating_sub(t) >= budget_ms).unwrap_or(false);
        if overdue {
            self.error_shown = true;
            self.navigating_since = None;
            self.committing_since = None;
        }
        overdue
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

/// The only non-app URL the main window may navigate to: our own static
/// error page (an opaque-origin data: document, no Tauri commands).
fn is_load_error_page(url: &Url) -> bool {
    url.scheme() == "data" && url.as_str().contains("gitgit-load-error")
}

/// Watches for a navigation that never commits or never finishes, and shows
/// the retry page inside the window (there is no Tauri load-failure event).
fn spawn_load_watchdog(state: Arc<Mutex<LoadWatch>>, handle: AppHandle, home: Url) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_millis(500));
        let Some(_) = handle.get_webview_window("main") else {
            break;
        };
        let overdue = state
            .lock()
            .map(|mut s| s.should_show_error(now_ms(), LOAD_ERROR_AFTER_MS))
            .unwrap_or(false);
        if overdue {
            eprintln!("gitgit: load timed out; showing retry page");
            if let Some(w) = handle.get_webview_window("main") {
                if let Ok(url) = Url::parse(&load_error_page_url(&home)) {
                    let _ = w.navigate(url);
                }
            }
        }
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
                state.note_navigation(now_ms());
            }
            let nav_load_state = load_state.clone();
            let page_load_state = load_state.clone();

            let builder = WebviewWindowBuilder::new(app, "main", WebviewUrl::External(home))
                .title("gitgit")
                .inner_size(1280.0, 860.0)
                .min_inner_size(380.0, 600.0)
                .initialization_script(LINK_BRIDGE_SCRIPT)
                .on_navigation(move |url| {
                    let error_page = is_load_error_page(url);
                    let ok = error_page || navigation_allowed(url, &nav_policy);
                    if ok {
                        if !error_page {
                            if let Ok(mut state) = nav_load_state.lock() {
                                state.note_navigation(now_ms());
                            }
                        }
                    } else {
                        eprintln!("gitgit: blocked navigation to {}", safe_target(url));
                    }
                    ok
                })
                .on_page_load(move |_window, payload| match payload.event() {
                    PageLoadEvent::Started => {
                        if let Ok(mut state) = page_load_state.lock() {
                            state.note_commit(now_ms());
                        }
                    }
                    PageLoadEvent::Finished => {
                        if let Ok(mut state) = page_load_state.lock() {
                            state.note_finished();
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

    #[test]
    fn normal_navigation_commit_and_finish_within_budget_never_shows_error() {
        let mut w = LoadWatch::default();
        w.note_navigation(1_000);
        assert!(!w.should_show_error(1_000 + LOAD_ERROR_AFTER_MS - 1, LOAD_ERROR_AFTER_MS));
        w.note_commit(2_000);
        assert!(!w.should_show_error(4_000, LOAD_ERROR_AFTER_MS));
        w.note_finished();
        assert!(!w.should_show_error(100_000, LOAD_ERROR_AFTER_MS));
    }

    #[test]
    fn refused_navigation_that_never_commits_shows_error_once() {
        let mut w = LoadWatch::default();
        w.note_navigation(1_000);
        assert!(!w.should_show_error(1_000 + LOAD_ERROR_AFTER_MS - 1, LOAD_ERROR_AFTER_MS));
        assert!(w.should_show_error(1_000 + LOAD_ERROR_AFTER_MS, LOAD_ERROR_AFTER_MS));
        assert!(!w.should_show_error(10_000, LOAD_ERROR_AFTER_MS), "shown at most once per attempt");
    }

    #[test]
    fn commit_without_finish_shows_error_and_retry_rearms() {
        let mut w = LoadWatch::default();
        w.note_navigation(0);
        w.note_commit(50);
        assert!(!w.should_show_error(50 + LOAD_ERROR_AFTER_MS - 1, LOAD_ERROR_AFTER_MS));
        assert!(w.should_show_error(50 + LOAD_ERROR_AFTER_MS, LOAD_ERROR_AFTER_MS));
        w.note_navigation(100_000);
        assert!(w.should_show_error(100_000 + LOAD_ERROR_AFTER_MS, LOAD_ERROR_AFTER_MS), "retry failure shows again");
        w.note_navigation(200_000);
        w.note_commit(200_100);
        w.note_finished();
        assert!(!w.should_show_error(300_000, LOAD_ERROR_AFTER_MS));
    }

    #[test]
    fn error_page_shows_when_no_navigation_was_noted_at_all() {
        let mut w = LoadWatch::default();
        assert!(!w.should_show_error(0, LOAD_ERROR_AFTER_MS));
        w.note_navigation(1_000);
        assert!(w.should_show_error(1_000 + LOAD_ERROR_AFTER_MS, LOAD_ERROR_AFTER_MS));
    }
}