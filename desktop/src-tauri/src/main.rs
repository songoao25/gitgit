mod policy;

use policy::{
    external_click_grant_allows, navigation_allowed, new_window_route, NewWindowRoute, Policy,
};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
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

/// Wall-clock milliseconds for the external-link click grant window only.
/// Navigation timeouts use `Instant` (monotonic) instead, so a system clock
/// adjustment can neither fire the load watchdog early nor keep it silent.
fn wall_clock_ms() -> i64 {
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

/// Isolated test builds and explicit opt-out never install production updates.
/// Production still checks on launch.
fn update_check_enabled(test_origin: bool, no_update_env: Option<&str>) -> bool {
    !test_origin && no_update_env != Some("1")
}

/// Outcome of one launch update check/install attempt. Error text is raw here
/// and is redacted by `update_outcome_effects` before it reaches the log.
#[derive(Debug, Clone, PartialEq, Eq)]
enum UpdateOutcome {
    UpdaterUnavailable(String),
    UpToDate,
    Available(String),
    Installed(String),
    InstallFailed(String),
    CheckFailed(String),
}

/// What an update outcome is allowed to do. Only a successfully installed
/// update may change the window (the non-disruptive "restart to apply" hint).
/// Every failure or no-op is log-only, so the window and the loaded page and
/// its session stay untouched.
#[derive(Debug, Clone, PartialEq, Eq)]
struct UpdateEffects {
    log: Option<String>,
    update_ready: bool,
}

fn update_outcome_effects(outcome: UpdateOutcome) -> UpdateEffects {
    let log_only = |line: String| UpdateEffects {
        log: Some(line),
        update_ready: false,
    };
    match outcome {
        UpdateOutcome::UpdaterUnavailable(e) => {
            log_only(format!("gitgit: updater unavailable: {}", redact_error(&e)))
        }
        UpdateOutcome::UpToDate => log_only("gitgit: update check: up to date".to_string()),
        UpdateOutcome::Available(version) => log_only(format!("gitgit: update {version} available")),
        UpdateOutcome::Installed(version) => UpdateEffects {
            log: Some(format!("gitgit: update {version} installed; restart to apply")),
            update_ready: true,
        },
        UpdateOutcome::InstallFailed(e) => {
            log_only(format!("gitgit: update install failed: {}", redact_error(&e)))
        }
        UpdateOutcome::CheckFailed(e) => {
            log_only(format!("gitgit: update check failed: {}", redact_error(&e)))
        }
    }
}

/// Apply an outcome through closures: tests can prove failures never call the
/// window-title setter, while a real install still gets the restart cue.
fn apply_update_effects<L, T>(outcome: UpdateOutcome, log: L, set_update_ready: T)
where
    L: FnOnce(&str),
    T: FnOnce(&'static str),
{
    let effects = update_outcome_effects(outcome);
    if let Some(line) = effects.log.as_deref() {
        log(line);
    }
    if effects.update_ready {
        set_update_ready(TITLE_UPDATE_READY);
    }
}

fn spawn_update_check(handle: AppHandle) {
    if !update_check_enabled(
        cfg!(feature = "test-origin"),
        std::env::var("GITGIT_DESKTOP_NO_UPDATE").ok().as_deref(),
    ) {
        return;
    }
    tauri::async_runtime::spawn(async move {
        use tauri_plugin_updater::UpdaterExt;
        let apply = |outcome: UpdateOutcome| {
            let handle = &handle;
            apply_update_effects(
                outcome,
                |line| eprintln!("{line}"),
                |title| {
                    if let Some(w) = handle.get_webview_window("main") {
                        let _ = w.set_title(title);
                    }
                },
            );
        };
        let updater = match handle.updater() {
            Ok(updater) => updater,
            Err(e) => {
                apply(UpdateOutcome::UpdaterUnavailable(e.to_string()));
                return;
            }
        };
        match updater.check().await {
            Ok(None) => apply(UpdateOutcome::UpToDate),
            Ok(Some(update)) => {
                let version = update.version.clone();
                apply(UpdateOutcome::Available(version.clone()));
                match update.download_and_install(|_, _| {}, || {}).await {
                    Ok(()) => apply(UpdateOutcome::Installed(version)),
                    Err(e) => apply(UpdateOutcome::InstallFailed(e.to_string())),
                }
            }
            Err(e) => apply(UpdateOutcome::CheckFailed(e.to_string())),
        }
    });
}

#[cfg(test)]
mod update_tests {
    use super::{
        apply_update_effects, compose_title, update_check_enabled, LoadWatch, UpdateOutcome,
        WatchAction, LOAD_ERROR_AFTER, TITLE_NORMAL, TITLE_UPDATE_READY,
    };
    use std::time::{Duration, Instant};

    const APP: &str = "https://gitgit.songsong.win/";

    fn run(outcome: UpdateOutcome) -> (Vec<String>, Vec<&'static str>) {
        let mut logs = Vec::new();
        let mut titles = Vec::new();
        apply_update_effects(
            outcome,
            |line| logs.push(line.to_string()),
            |title| titles.push(title),
        );
        (logs, titles)
    }

    #[test]
    fn test_origin_and_explicit_opt_out_skip_the_updater() {
        assert!(update_check_enabled(false, None));
        assert!(!update_check_enabled(true, None));
        assert!(!update_check_enabled(false, Some("1")));
        // Only the documented value opts out; other values keep checking.
        assert!(update_check_enabled(false, Some("0")));
        assert!(update_check_enabled(false, Some("true")));
    }

    #[test]
    fn update_check_failure_is_log_only_and_redacts_urls() {
        let (logs, titles) = run(UpdateOutcome::CheckFailed(
            "request to https://gitgit.songsong.win/download/desktop/latest.json?token=secret failed".into(),
        ));
        assert!(titles.is_empty(), "check failure must not touch the window title");
        assert_eq!(logs.len(), 1);
        assert!(logs[0].starts_with("gitgit: update check failed: "));
        assert!(logs[0].contains("https://gitgit.songsong.win"));
        assert!(!logs[0].contains("token=secret"));
        assert!(!logs[0].contains("/download/desktop/latest.json"));
        // Title composition stays normal when no update is ready.
        assert_eq!(compose_title(TITLE_NORMAL, false), TITLE_NORMAL);
    }

    #[test]
    fn unsigned_install_failure_keeps_window_title_and_session_page_usable() {
        // A normal page (the app session) is visible before the updater fails.
        let t = Instant::now();
        let mut watch = LoadWatch::default();
        watch.note_navigation(APP, t);
        assert_eq!(watch.note_started(APP), None);
        assert_eq!(
            watch.poll(t + LOAD_ERROR_AFTER + Duration::from_secs(60)),
            WatchAction::None
        );

        let (logs, titles) = run(UpdateOutcome::InstallFailed(
            "signature missing for https://gitgit.songsong.win/download/desktop/gitgit.app.tar.gz?token=secret".into(),
        ));
        assert!(titles.is_empty(), "install failure must not touch the window title");
        assert_eq!(logs.len(), 1);
        assert!(logs[0].starts_with("gitgit: update install failed: "));
        assert!(!logs[0].contains("token=secret"));

        // The failure did not disturb the visible page or the watchdog: no
        // error page is scheduled, and a later in-app navigation still works.
        assert_eq!(
            watch.poll(t + LOAD_ERROR_AFTER + Duration::from_secs(120)),
            WatchAction::None
        );
        let next = "https://gitgit.songsong.win/discover";
        watch.note_navigation(next, t);
        assert_eq!(watch.note_started(next), None);
        assert_eq!(
            watch.poll(t + LOAD_ERROR_AFTER + Duration::from_secs(180)),
            WatchAction::None
        );
    }

    #[test]
    fn only_a_successfully_installed_update_sets_the_restart_notice() {
        for outcome in [
            UpdateOutcome::UpdaterUnavailable("no updater".into()),
            UpdateOutcome::UpToDate,
            UpdateOutcome::Available("9.9.9".into()),
            UpdateOutcome::InstallFailed("missing signature".into()),
            UpdateOutcome::CheckFailed("404".into()),
        ] {
            let (logs, titles) = run(outcome);
            assert_eq!(logs.len(), 1);
            assert!(titles.is_empty());
        }
        let (logs, titles) = run(UpdateOutcome::Installed("9.9.9".into()));
        assert_eq!(titles, vec![TITLE_UPDATE_READY]);
        assert!(logs[0].contains("installed; restart to apply"));
    }
}

/// How long an allowed top-level navigation may stay uncommitted before the
/// watchdog acts. The budget uses `Instant` (monotonic), never the system
/// wall clock.
///
/// On a blank window (cold start, or retrying from the generated error page)
/// the watchdog shows the in-window retry page. On a page that is already
/// visible it only sets a native title hint and leaves the page alone:
/// Tauri/wry page-load callbacks expose only the webview's current URL, not a
/// navigation id, so a timeout must never discard an interactive page or an
/// in-progress OAuth form.
const LOAD_ERROR_AFTER: Duration = Duration::from_secs(8);

/// Bounded retry for the generated error page itself (for example when
/// `WebviewWindow::navigate` returns an error, or the data: page never
/// commits). The watchdog stops after `ERROR_PAGE_MAX_ATTEMPTS` and leaves a
/// visible fail-closed title hint instead of looping forever.
const ERROR_PAGE_RETRY_AFTER: Duration = Duration::from_secs(2);
const ERROR_PAGE_MAX_ATTEMPTS: u8 = 2;

const TITLE_NORMAL: &str = "gitgit";
const TITLE_UPDATE_READY: &str = "gitgit — update ready, restart to apply";
const TITLE_UPDATE_SUFFIX: &str = "；更新已安装，重启生效";
const TITLE_SLOW: &str = "gitgit — 页面加载超时，原页面仍可用，请重新点击重试";
const TITLE_ERROR: &str = "gitgit — 无法连接";
const TITLE_ERROR_RETRYING: &str = "gitgit — 无法连接，正在重试显示错误页";
const TITLE_ERROR_RETRY_SLOW: &str = "gitgit — 仍无法连接，错误页仍可重试，请检查网络后重试";
const TITLE_ERROR_FAILED: &str = "gitgit — 无法连接；错误页显示失败，请检查网络后重新打开应用";

/// What the callback-derived state says was on screen when a navigation was
/// allowed. These fields are bookkeeping, not a screenshot: `visible` and
/// `error_page_visible` are only ever inferred from page-load callbacks.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum PendingKind {
    /// No page was visible (cold start): replacing the blank window with the
    /// generated error page is safe.
    Blank,
    /// A normal page was already visible. A timeout must never replace it;
    /// the watchdog only shows a non-destructive title hint.
    Visible,
    /// The generated error page is visible and the user pressed retry. Keep
    /// that page (and its retry button) even if the retry is slow or fails.
    ErrorPageRetry,
}

/// A navigation the policy allowed but that has not committed yet.
#[derive(Debug, Clone, PartialEq, Eq)]
struct PendingNav {
    generation: u64,
    url: String,
    started: Instant,
    kind: PendingKind,
}

/// An error-page navigation that was started but has not committed yet.
#[derive(Debug, Clone, PartialEq, Eq)]
struct ErrorLoad {
    generation: u64,
    url: String,
    started: Instant,
    attempts: u8,
}

/// Non-destructive native title hint currently shown (if any).
#[derive(Debug, Clone, PartialEq, Eq, Default)]
enum LoadHint {
    #[default]
    None,
    Slow {
        generation: u64,
        url: String,
    },
    ErrorRetrySlow {
        generation: u64,
        url: String,
    },
    ErrorPageLoading,
    ErrorPageRetrying,
    /// Bounded error-page attempts for this navigation generation failed.
    ErrorPageFailed {
        generation: u64,
    },
}

/// What the watchdog should do on this tick.
#[derive(Debug, Clone, PartialEq, Eq)]
enum WatchAction {
    None,
    /// A navigation from a visible page has not committed in time. Keep the
    /// page and apply the slow title hint.
    SlowNavigation { generation: u64, url: String },
    /// A retry from the visible error page has not committed in time. Keep the
    /// error page (with its retry button) and show the still-down title hint.
    RetryStillPending { generation: u64, url: String },
    /// A blank-window navigation has not committed; the caller may re-check
    /// on the main thread and show the generated error page.
    BlankTimeout { generation: u64, url: String },
    /// Try the generated error page once more (bounded).
    RetryErrorPage { generation: u64, url: String },
    /// Bounded error-page attempts were exhausted; leave the failure title.
    ErrorPageFailed { generation: u64 },
}

/// Exact generated error page this watchdog attempted, bound to the navigation
/// generation that requested it. The URL itself embeds the generation, and a
/// data: callback only counts when it matches this generation and URL, so a
/// different data: page or a stale generation is never mistaken for the
/// generated error page.
#[derive(Debug, Clone, PartialEq, Eq)]
struct ErrorPageAttempt {
    generation: u64,
    url: String,
}

/// Tracks allowed top-level navigations and the generated error page.
///
/// Tauri/wry callbacks do not identify a navigation request. On macOS the
/// page-load URL is `WKWebView.URL()` at callback time (wry ignores the
/// `WKNavigation` argument); on WebView2 it is `webView.Source()` (wry
/// ignores `NavigationId`/`IsSuccess` and reports failed navigations as
/// `NavigationCompleted`). URL equality therefore cannot reliably tell old
/// same-URL events from new ones, nor handle redirects, A→B→A or overlapping
/// navigations. The invariants here are deliberately structural:
///
/// - a normal `Started` is treated as commit evidence (WKWebView didCommit;
///   WebView2 ContentLoading, whose failure-path semantics are not verified on
///   Windows yet); `Finished` alone is never commit proof;
/// - any normal `Started` clears `pending` regardless of URL, because a
///   commit happened (redirects change the callback URL too);
/// - a timeout never replaces a page that is visible, or was visible when the
///   navigation began; automatic error pages are only for blank windows, and a
///   visible error page is kept with its retry button;
/// - stale same-URL events can therefore hide a timeout hint, but they can
///   never make the watchdog discard a visible page. The user can retry by
///   clicking again (or pressing the retry button on the error page).
#[derive(Default)]
struct LoadWatch {
    generation: u64,
    pending: Option<PendingNav>,
    /// URL of the last normal page proven visible by `Started`. Kept while a
    /// new navigation is pending because the old page stays on screen.
    visible: Option<String>,
    /// True while the generated data: error page is the visible page.
    error_page_visible: bool,
    /// The exact generated error page this watchdog last tried. Kept through an
    /// `ErrorPageFailed` outcome so a very late `Started` commit for that exact
    /// page is still recognized; cleared by any new navigation or normal
    /// commit.
    error_page_attempted: Option<ErrorPageAttempt>,
    /// Exact data: URL generated for the next error-page navigation. Only
    /// that exact URL is allowed once by `on_navigation`; any other data: URL
    /// is refused. The URL embeds the generation, so an older generation's URL
    /// can neither consume a newer permission nor match a newer attempt.
    /// Cleared by any new navigation.
    error_page: Option<String>,
    /// Error-page navigation in flight (or awaiting bounded retry).
    error_load: Option<ErrorLoad>,
    hint: LoadHint,
}

/// Only the generated error page is ever allowed as a data: URL.
fn is_error_page(url: &str) -> bool {
    matches!(Url::parse(url), Ok(u) if u.scheme() == "data")
}

/// A normal (non-error) page counts as visible only for an http(s) document.
/// Browser internal and blank documents (`about:blank`, `chrome-error://`,
/// `edge://`, `chrome://`, `tauri://`, ...) are not a restored site page;
/// treating them as visible would turn a failed cold start into an apparent
/// success and suppress the retry page. This still only reads callbacks, not
/// the actual screen; WebView2 `ContentLoading` failure semantics are not
/// verified on Windows.
fn is_real_page_url(url: &str) -> bool {
    matches!(Url::parse(url), Ok(u) if matches!(u.scheme(), "http" | "https"))
}

/// A same-document fragment change (e.g. `#feed` or markdown `#md-h-…`) cannot
/// commit a new page and is not caught by the load watchdog. `current` must be
/// the webview's actual current URL (not the last `Started` URL), otherwise a
/// reload of an already-fragmented URL (`A#feed`) would be skipped. Exact
/// same-URL reloads and every path/query change are still watched.
fn is_fragment_only_navigation(current: Option<&Url>, next: &Url) -> bool {
    let Some(mut cur) = current.cloned() else {
        return false;
    };
    if cur == *next {
        return false;
    }
    cur.set_fragment(None);
    let mut target = next.clone();
    target.set_fragment(None);
    cur == target
}

fn compose_title(title: &'static str, update_ready: bool) -> String {
    if !update_ready {
        title.to_string()
    } else if title == TITLE_NORMAL {
        TITLE_UPDATE_READY.to_string()
    } else {
        format!("{title}{TITLE_UPDATE_SUFFIX}")
    }
}

fn title_has_update_notice(title: &str) -> bool {
    title.starts_with(TITLE_UPDATE_READY) || title.contains(TITLE_UPDATE_SUFFIX)
}

fn is_load_hint_title(title: &str) -> bool {
    [
        TITLE_SLOW,
        TITLE_ERROR,
        TITLE_ERROR_RETRYING,
        TITLE_ERROR_RETRY_SLOW,
        TITLE_ERROR_FAILED,
    ]
    .iter()
    .any(|hint| title.starts_with(hint))
}

/// Set the native window title without clobbering the updater's
/// "update ready, restart to apply" notice.
fn apply_title(window: &tauri::WebviewWindow, title: &'static str) {
    let current = window.title().unwrap_or_default();
    let update_ready = title_has_update_notice(&current);
    if title == TITLE_NORMAL
        && !update_ready
        && current != TITLE_NORMAL
        && !is_load_hint_title(&current)
    {
        // Preserve a title set by some other feature.
        return;
    }
    let text = compose_title(title, update_ready);
    let _ = window.set_title(&text);
}

impl LoadWatch {
    fn note_navigation(&mut self, url: &str, now: Instant) -> u64 {
        self.generation += 1;
        let kind = if self.error_page_visible {
            PendingKind::ErrorPageRetry
        } else if self.visible.is_none() {
            PendingKind::Blank
        } else {
            PendingKind::Visible
        };
        self.pending = Some(PendingNav {
            generation: self.generation,
            url: url.to_string(),
            started: now,
            kind,
        });
        // A new top-level navigation supersedes any error-page permission or
        // retry. The old visible page (if any) is left alone.
        self.error_page = None;
        self.error_load = None;
        self.error_page_attempted = None;
        self.generation
    }

    /// `PageLoadEvent::Started` is treated as commit evidence (WKWebView
    /// didCommit; WebView2 ContentLoading, whose failure-path semantics are not
    /// verified on Windows yet).
    ///
    /// A normal commit clears `pending` regardless of URL: redirects change
    /// the callback URL, and there is no request id to match. Losing a timeout
    /// timer here is acceptable because a page is now visible and the watchdog
    /// never replaces a visible page. It also revokes any error-page permission
    /// so a commit racing the watchdog's error navigation cannot be replaced.
    fn note_started(&mut self, url: &str) -> Option<&'static str> {
        if is_error_page(url) {
            return self.note_error_page_shown(url);
        }
        if !is_real_page_url(url) {
            return None;
        }
        self.visible = Some(url.to_string());
        self.error_page_visible = false;
        self.pending = None;
        self.error_load = None;
        self.error_page = None;
        self.error_page_attempted = None;
        let old = std::mem::replace(&mut self.hint, LoadHint::None);
        (old != LoadHint::None).then_some(TITLE_NORMAL)
    }

    /// `PageLoadEvent::Finished` is never commit proof for any page: WebView2
    /// fires NavigationCompleted for failed navigations too, so clearing
    /// `pending` here would suppress the cold-start retry page on Windows, and
    /// a successful generated error page already sent `Started` (didCommit /
    /// ContentLoading). In particular, a late `Finished` for the data: URL must
    /// not promote an exhausted `ErrorPageFailed` state to visible, nor
    /// overwrite the failure title with `TITLE_ERROR`.
    fn note_finished(&mut self, _url: &str) -> Option<&'static str> {
        None
    }

    /// True only for the exact generated error page URL of the current
    /// generation. Both `error_load` and `error_page_attempted` carry the
    /// generation they belong to, and the generated URL embeds that generation,
    /// so a late callback for an older generation's error page cannot match
    /// the current one. The one-shot `error_page` permission is set together
    /// with those records and cleared by any new navigation.
    fn error_page_matches(&self, url: &str) -> bool {
        let current = |generation: u64, expected: &str| {
            generation == self.generation && expected == url
        };
        self.error_load
            .as_ref()
            .is_some_and(|load| current(load.generation, &load.url))
            || self
                .error_page_attempted
                .as_ref()
                .is_some_and(|attempt| current(attempt.generation, &attempt.url))
    }

    fn note_error_page_shown(&mut self, url: &str) -> Option<&'static str> {
        // A late error-page event must not clear a normal page that is already
        // visible (for example after a successful retry).
        if self.visible.is_some() {
            return None;
        }
        // Provenance: only the exact generated error page for the current
        // generation counts. A bare data: URL (or another data: page's
        // callback) is not evidence that this watchdog's error page is shown.
        // The attempted record survives a failed outcome so a very late
        // `Started` commit is still recognized.
        if !self.error_page_matches(url) {
            return None;
        }
        // A stale error-page event must not overwrite the state of a pending
        // retry from the visible error page.
        if matches!(self.pending.as_ref(), Some(p) if p.kind == PendingKind::ErrorPageRetry) {
            return None;
        }
        self.error_page_visible = true;
        self.error_load = None;
        let old = std::mem::replace(&mut self.hint, LoadHint::ErrorPageLoading);
        (old != LoadHint::ErrorPageLoading).then_some(TITLE_ERROR)
    }

    /// Decide what the watchdog should do at `now`.
    fn poll(&mut self, now: Instant) -> WatchAction {
        if let Some(load) = self.error_load.as_ref() {
            if now.saturating_duration_since(load.started) < ERROR_PAGE_RETRY_AFTER {
                return WatchAction::None;
            }
            let generation = load.generation;
            let url = load.url.clone();
            let attempts = load.attempts;
            if attempts >= ERROR_PAGE_MAX_ATTEMPTS {
                self.error_load = None;
                self.error_page = None;
                let hint = LoadHint::ErrorPageFailed { generation };
                let changed = self.hint != hint;
                self.hint = hint;
                return if changed {
                    WatchAction::ErrorPageFailed { generation }
                } else {
                    WatchAction::None
                };
            }
            if let Some(load) = self.error_load.as_mut() {
                load.attempts += 1;
                load.started = now;
            }
            self.error_page = Some(url.clone());
            self.hint = LoadHint::ErrorPageRetrying;
            return WatchAction::RetryErrorPage { generation, url };
        }

        let Some(p) = self.pending.as_ref() else {
            return WatchAction::None;
        };
        if now.saturating_duration_since(p.started) < LOAD_ERROR_AFTER {
            return WatchAction::None;
        }
        let generation = p.generation;
        let url = p.url.clone();
        let started_on_visible = p.kind == PendingKind::Visible;
        if self.visible.is_some() || started_on_visible {
            let hint = LoadHint::Slow {
                generation,
                url: url.clone(),
            };
            if self.hint == hint {
                return WatchAction::None;
            }
            self.hint = hint;
            return WatchAction::SlowNavigation { generation, url };
        }
        if p.kind == PendingKind::ErrorPageRetry || self.error_page_visible {
            let hint = LoadHint::ErrorRetrySlow {
                generation,
                url: url.clone(),
            };
            if self.hint == hint {
                return WatchAction::None;
            }
            self.hint = hint;
            return WatchAction::RetryStillPending { generation, url };
        }
        WatchAction::BlankTimeout { generation, url }
    }

    /// Main-thread re-check right before navigating to the error page. Fails
    /// if a newer navigation started, a page committed, or the window is no
    /// longer blank. A commit racing this check revokes the error-page
    /// permission in `note_started`; the narrow window between the policy
    /// allowing the data: URL and a platform commit is not fully closed.
    fn confirm_error(&mut self, generation: u64, now: Instant, error_url: String) -> bool {
        let blank = self.visible.is_none()
            && !self.error_page_visible
            && self.pending.as_ref().is_some_and(|p| {
                p.generation == generation && p.kind == PendingKind::Blank
            });
        if !blank {
            return false;
        }
        self.pending = None;
        self.error_page = Some(error_url.clone());
        self.error_page_attempted = Some(ErrorPageAttempt {
            generation,
            url: error_url.clone(),
        });
        self.error_load = Some(ErrorLoad {
            generation,
            url: error_url,
            started: now,
            attempts: 1,
        });
        true
    }

    /// Main-thread re-check before the queued error-page retry calls
    /// `navigate`. The retry was decided by a background poll; by the time the
    /// closure runs, the original navigation may have committed (recovery), a
    /// new navigation may have started (new generation), or the error page may
    /// already be shown/permission revoked. Never start an expired native
    /// navigation just because `on_navigation` would reject the data: URL
    /// later: the refused request itself could disturb a recovering load.
    /// Refreshing the retry start also keeps the background poll from declaring
    /// the attempt failed in the tiny gap between this check and `navigate`.
    fn confirm_error_retry(&mut self, generation: u64, url: &str) -> bool {
        let current = self.visible.is_none()
            && !self.error_page_visible
            && self.pending.is_none()
            && self.error_load.as_ref().is_some_and(|load| {
                load.generation == generation && load.url == url
            })
            && self.error_page.as_deref() == Some(url);
        if !current {
            return false;
        }
        if let Some(load) = self.error_load.as_mut() {
            load.started = Instant::now();
        }
        true
    }

    /// Record the result of `WebviewWindow::navigate` for the generated error
    /// page. An error immediately switches to a visible retry/failure title hint
    /// and schedules at most one more attempt; an `Ok` waits for `Started`.
    fn note_error_page_result(
        &mut self,
        generation: u64,
        ok: bool,
        now: Instant,
    ) -> Option<&'static str> {
        let Some(load) = self.error_load.as_ref() else {
            return None;
        };
        if load.generation != generation {
            return None;
        }
        let attempts = load.attempts;
        if ok {
            if let Some(load) = self.error_load.as_mut() {
                load.started = now;
            }
            let old = std::mem::replace(&mut self.hint, LoadHint::ErrorPageLoading);
            return (old != LoadHint::ErrorPageLoading).then_some(TITLE_ERROR);
        }
        if attempts >= ERROR_PAGE_MAX_ATTEMPTS {
            self.error_load = None;
            self.error_page = None;
            self.hint = LoadHint::ErrorPageFailed { generation };
            return Some(TITLE_ERROR_FAILED);
        }
        if let Some(load) = self.error_load.as_mut() {
            load.started = now;
        }
        let old = std::mem::replace(&mut self.hint, LoadHint::ErrorPageRetrying);
        (old != LoadHint::ErrorPageRetrying).then_some(TITLE_ERROR_RETRYING)
    }

    /// The generated error-page URL could not even be parsed. Clear the
    /// pending navigation and leave the fail-closed title hint instead of
    /// polling/logging every tick.
    fn fail_error_page_generation(&mut self, generation: u64) -> bool {
        let same = self.visible.is_none()
            && self.pending.as_ref().is_some_and(|p| {
                p.generation == generation && p.kind == PendingKind::Blank
            });
        if !same {
            return false;
        }
        self.pending = None;
        self.error_page = None;
        self.error_load = None;
        self.hint = LoadHint::ErrorPageFailed { generation };
        true
    }

    fn slow_hint_active(&self, generation: u64) -> bool {
        matches!(&self.hint, LoadHint::Slow { generation: g, .. } if *g == generation)
            && self.pending.as_ref().is_some_and(|p| {
                p.generation == generation && p.kind == PendingKind::Visible
            })
    }

    fn retry_slow_hint_active(&self, generation: u64) -> bool {
        matches!(&self.hint, LoadHint::ErrorRetrySlow { generation: g, .. } if *g == generation)
            && self.error_page_visible
            && self.pending.as_ref().is_some_and(|p| {
                p.generation == generation && p.kind == PendingKind::ErrorPageRetry
            })
    }

    /// The queued failure title may only be applied while the window is still
    /// in the same generation's failed state. Starting a navigation does not
    /// clear the old hint (like the slow/retry hints), so a hint-only re-check
    /// would wrongly apply the stale title to the new navigation.
    fn error_failed_hint_active(&self, generation: u64) -> bool {
        matches!(&self.hint, LoadHint::ErrorPageFailed { generation: g } if *g == generation)
            && self.generation == generation
            && self.visible.is_none()
            && !self.error_page_visible
            && self.pending.is_none()
            && self.error_load.is_none()
    }

    fn take_error_page(&mut self, url: &Url) -> bool {
        // Error pages are only allowed while the window has no visible page.
        if self.visible.is_none()
            && !self.error_page_visible
            && self.error_page.as_deref() == Some(url.as_str())
        {
            self.error_page = None;
            true
        } else {
            false
        }
    }
}

/// Outcome of the main-thread error-page retry step.
#[derive(Debug, PartialEq, Eq)]
enum RetryOutcome {
    /// The queued retry was stale (commit/recovery, new generation, or
    /// revoked permission). No native navigation was started.
    Stale,
    /// `navigate` ran; carries its result and the title hint to apply.
    Attempted {
        result: Result<(), String>,
        title: Option<&'static str>,
    },
}

/// Main-thread side of the bounded error-page retry. Re-check the queued
/// generation/state under the lock, release the lock, and only then call
/// `navigate` (so an expired request is never started). Tests call this same
/// helper with a counting navigate closure.
fn run_error_page_retry<F>(
    state: &Mutex<LoadWatch>,
    generation: u64,
    url: &str,
    navigate: F,
) -> RetryOutcome
where
    F: FnOnce(&str) -> Result<(), String>,
{
    let still_current = state
        .lock()
        .map(|mut s| s.confirm_error_retry(generation, url))
        .unwrap_or(false);
    if !still_current {
        return RetryOutcome::Stale;
    }
    let result = navigate(url);
    let title = state
        .lock()
        .map(|mut s| s.note_error_page_result(generation, result.is_ok(), Instant::now()))
        .unwrap_or(None);
    RetryOutcome::Attempted { result, title }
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
///
/// The page embeds the navigation `generation` it was generated for, so two
/// generations never produce the same internal error-page URL. Page-load
/// callbacks only carry a URL, so this is what lets the state machine prove a
/// late `Started` or `on_navigation` belongs to the current generation rather
/// than clearing or consuming a newer generation's error page. A retry within
/// the same generation reuses the same URL and keeps the original two-attempt
/// bound. Only the numeric generation is added; no credentials or user data.
fn load_error_page_url(home: &Url, generation: u64) -> String {
    let home_html = home.as_str().replace('&', "&amp;").replace('"', "&quot;");
    let page = format!(r#"<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="gitgit-error-generation" content="{generation}"><meta name="viewport" content="width=device-width,initial-scale=1"><title>gitgit — 无法连接</title><style>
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

fn log_url(url: &str) -> String {
    Url::parse(url)
        .map(|u| safe_target(&u))
        .unwrap_or_else(|_| "invalid url".to_string())
}

/// Test-origin builds only: record the real WebView callback order (origin
/// only, never path/query) so QA logs can show which events actually fire.
fn trace_load_event(kind: &str, url: &str) {
    if cfg!(feature = "test-origin") {
        eprintln!("gitgit: trace {kind} {}", log_url(url));
    }
}

/// Watches allowed navigations that never commit.
///
/// - Blank window (cold start / retry from the error page): show the generated
///   retry page after the budget, with a main-thread re-check and a bounded
///   error-page retry that always leaves a visible native title hint.
/// - Visible page: only set a non-destructive title hint; never navigate away
///   from an interactive page or an in-progress OAuth form.
fn spawn_load_watchdog(state: Arc<Mutex<LoadWatch>>, handle: AppHandle, home: Url) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_millis(500));
        if handle.get_webview_window("main").is_none() {
            break;
        }
        let action = state
            .lock()
            .map(|mut s| s.poll(Instant::now()))
            .unwrap_or(WatchAction::None);
        match action {
            WatchAction::None => {}
            WatchAction::SlowNavigation { generation, url } => {
                eprintln!(
                    "gitgit: navigation from a visible page still uncommitted after {}s; keeping the page ({})",
                    LOAD_ERROR_AFTER.as_secs(),
                    log_url(&url)
                );
                let state = state.clone();
                let main_handle = handle.clone();
                let _ = handle.run_on_main_thread(move || {
                    let still_slow = state
                        .lock()
                        .map(|s| s.slow_hint_active(generation))
                        .unwrap_or(false);
                    if still_slow {
                        if let Some(w) = main_handle.get_webview_window("main") {
                            apply_title(&w, TITLE_SLOW);
                        }
                    }
                });
            }
            WatchAction::RetryStillPending { generation, url } => {
                eprintln!(
                    "gitgit: retry from the visible error page still uncommitted after {}s; keeping the error page ({})",
                    LOAD_ERROR_AFTER.as_secs(),
                    log_url(&url)
                );
                let state = state.clone();
                let main_handle = handle.clone();
                let _ = handle.run_on_main_thread(move || {
                    let still_slow = state
                        .lock()
                        .map(|s| s.retry_slow_hint_active(generation))
                        .unwrap_or(false);
                    if still_slow {
                        if let Some(w) = main_handle.get_webview_window("main") {
                            apply_title(&w, TITLE_ERROR_RETRY_SLOW);
                        }
                    }
                });
            }
            WatchAction::BlankTimeout { generation, url } => {
                let state = state.clone();
                let main_handle = handle.clone();
                let home = home.clone();
                let _ = handle.run_on_main_thread(move || {
                    let Ok(error_url) = Url::parse(&load_error_page_url(&home, generation)) else {
                        eprintln!("gitgit: generated retry page URL is invalid");
                        let failed = state
                            .lock()
                            .map(|mut s| s.fail_error_page_generation(generation))
                            .unwrap_or(false);
                        if failed {
                            if let Some(w) = main_handle.get_webview_window("main") {
                                apply_title(&w, TITLE_ERROR_FAILED);
                            }
                        }
                        return;
                    };
                    let confirmed = state
                        .lock()
                        .map(|mut s| {
                            s.confirm_error(generation, Instant::now(), error_url.as_str().to_string())
                        })
                        .unwrap_or(false);
                    if !confirmed {
                        return;
                    }
                    let Some(w) = main_handle.get_webview_window("main") else {
                        return;
                    };
                    eprintln!(
                        "gitgit: blank-window navigation did not commit in {}s; showing retry page ({})",
                        LOAD_ERROR_AFTER.as_secs(),
                        log_url(&url)
                    );
                    let result = w.navigate(error_url);
                    let title = state
                        .lock()
                        .map(|mut s| {
                            s.note_error_page_result(generation, result.is_ok(), Instant::now())
                        })
                        .unwrap_or(None);
                    if let Some(title) = title {
                        apply_title(&w, title);
                    }
                    match result {
                        Ok(()) => {
                            eprintln!("gitgit: navigation did not commit in time; showing retry page")
                        }
                        Err(e) => eprintln!(
                            "gitgit: failed to show retry page: {}",
                            redact_error(&e.to_string())
                        ),
                    }
                });
            }
            WatchAction::RetryErrorPage { generation, url } => {
                let state = state.clone();
                let main_handle = handle.clone();
                let _ = handle.run_on_main_thread(move || {
                    let Some(w) = main_handle.get_webview_window("main") else {
                        return;
                    };
                    let outcome = run_error_page_retry(&state, generation, &url, |url| {
                        match Url::parse(url) {
                            Ok(parsed) => w.navigate(parsed).map_err(|e| e.to_string()),
                            Err(e) => Err(e.to_string()),
                        }
                    });
                    if let RetryOutcome::Attempted { result, title } = outcome {
                        if let Some(title) = title {
                            apply_title(&w, title);
                        }
                        match result {
                            Ok(()) => eprintln!(
                                "gitgit: retrying retry page ({})",
                                log_url(&url)
                            ),
                            Err(e) => eprintln!(
                                "gitgit: retry page attempt failed: {}",
                                redact_error(&e)
                            ),
                        }
                    }
                });
            }
            WatchAction::ErrorPageFailed { generation } => {
                eprintln!(
                    "gitgit: retry page could not be shown after {} attempts; leaving the failure title hint",
                    ERROR_PAGE_MAX_ATTEMPTS
                );
                let state = state.clone();
                let main_handle = handle.clone();
                let _ = handle.run_on_main_thread(move || {
                    let failed = state
                        .lock()
                        .map(|s| s.error_failed_hint_active(generation))
                        .unwrap_or(false);
                    if failed {
                        if let Some(w) = main_handle.get_webview_window("main") {
                            apply_title(&w, TITLE_ERROR_FAILED);
                        }
                    }
                });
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
            let nav_handle = handle.clone();
            let nav_policy = policy.clone();
            let new_window_policy = policy.clone();
            let home = policy.home().clone();
            let error_home = home.clone();
            let load_state = Arc::new(Mutex::new(LoadWatch::default()));
            if let Ok(mut state) = load_state.lock() {
                state.note_navigation(home.as_str(), Instant::now());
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
                        trace_load_event("error-page-allowed", url.as_str());
                        return true;
                    }
                    let ok = navigation_allowed(url, &nav_policy);
                    if ok {
                        let current_url = nav_handle
                            .get_webview_window("main")
                            .and_then(|w| w.url().ok());
                        if is_fragment_only_navigation(current_url.as_ref(), url) {
                            trace_load_event("fragment-only", url.as_str());
                            return true;
                        }
                        let generation = nav_load_state
                            .lock()
                            .map(|mut state| state.note_navigation(url.as_str(), Instant::now()))
                            .unwrap_or(0);
                        trace_load_event(&format!("navigation gen={generation}"), url.as_str());
                    } else {
                        eprintln!("gitgit: blocked navigation to {}", safe_target(url));
                    }
                    ok
                })
                .on_page_load(move |window, payload| match payload.event() {
                    PageLoadEvent::Started => {
                        trace_load_event("started", payload.url().as_str());
                        let title = page_load_state
                            .lock()
                            .map(|mut state| state.note_started(payload.url().as_str()))
                            .unwrap_or(None);
                        if let Some(title) = title {
                            apply_title(&window, title);
                        }
                    }
                    PageLoadEvent::Finished => {
                        trace_load_event("finished", payload.url().as_str());
                        let title = page_load_state
                            .lock()
                            .map(|mut state| state.note_finished(payload.url().as_str()))
                            .unwrap_or(None);
                        if let Some(title) = title {
                            apply_title(&window, title);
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
                                    match external_click_grant_allows(&u, &grant, wall_clock_ms()) {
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
    use super::{
        compose_title, is_fragment_only_navigation, is_load_hint_title, load_error_page_url,
        run_error_page_retry, title_has_update_notice, LoadHint, LoadWatch, PendingKind,
        RetryOutcome, WatchAction, ERROR_PAGE_RETRY_AFTER, LOAD_ERROR_AFTER, TITLE_ERROR,
        TITLE_ERROR_FAILED, TITLE_ERROR_RETRYING, TITLE_ERROR_RETRY_SLOW, TITLE_NORMAL, TITLE_SLOW,
        TITLE_UPDATE_READY,
    };
    use std::sync::Mutex;
    use std::time::{Duration, Instant};
    use tauri::Url;

    const APP: &str = "https://gitgit.songsong.win/";
    const APP2: &str = "https://gitgit.songsong.win/discover";
    const OAUTH: &str = "https://github.com/login";
    const FORM: &str = "https://gitgit.songsong.win/form";

    fn base() -> Instant {
        Instant::now()
    }
    fn at(start: Instant, ms: u64) -> Instant {
        start + Duration::from_millis(ms)
    }
    fn budget_ms() -> u64 {
        LOAD_ERROR_AFTER.as_millis() as u64
    }
    fn retry_ms() -> u64 {
        ERROR_PAGE_RETRY_AFTER.as_millis() as u64
    }
    fn error_url(generation: u64) -> Url {
        Url::parse(&load_error_page_url(&Url::parse(APP).unwrap(), generation)).unwrap()
    }
    fn blank_timeout(generation: u64, url: &str) -> WatchAction {
        WatchAction::BlankTimeout {
            generation,
            url: url.to_string(),
        }
    }
    /// Runs the production main-thread retry helper with a counting navigate
    /// closure, returning (navigate calls, outcome, restored state).
    fn queued_retry_attempt(
        w: LoadWatch,
        action: &WatchAction,
    ) -> (u32, RetryOutcome, LoadWatch) {
        let mut navigations = 0;
        let state = Mutex::new(w);
        let outcome = match action {
            WatchAction::RetryErrorPage { generation, url } => {
                run_error_page_retry(&state, *generation, url, |_| {
                    navigations += 1;
                    Ok(())
                })
            }
            other => panic!("expected RetryErrorPage, got {other:?}"),
        };
        (navigations, outcome, state.into_inner().unwrap())
    }

    /// Advances a blank cold-start navigation through two queued error-page
    /// attempts that returned Ok but never committed, ending at the watchdog's
    /// polled `ErrorPageFailed` action.
    fn poll_error_page_failure(t: Instant) -> (LoadWatch, Url, Instant) {
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        assert_eq!(w.poll(at(t, budget_ms())), blank_timeout(1, APP));
        let err = error_url(1);
        assert!(w.confirm_error(1, at(t, budget_ms()), err.as_str().to_string()));
        assert_eq!(
            w.note_error_page_result(1, true, at(t, budget_ms())),
            Some(TITLE_ERROR)
        );
        let retry_at = at(t, budget_ms() + retry_ms());
        assert_eq!(
            w.poll(retry_at),
            WatchAction::RetryErrorPage {
                generation: 1,
                url: err.as_str().to_string()
            }
        );
        assert!(w.take_error_page(&err));
        assert_eq!(w.note_error_page_result(1, true, retry_at), Some(TITLE_ERROR));
        let give_up = at(t, budget_ms() + 2 * retry_ms());
        assert_eq!(
            w.poll(give_up),
            WatchAction::ErrorPageFailed { generation: 1 }
        );
        (w, err, give_up)
    }

    #[test]
    fn cold_start_blank_shows_retry_page_after_monotonic_budget() {
        let t = base();
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        assert_eq!(w.poll(at(t, budget_ms() - 1)), WatchAction::None);
        assert_eq!(w.poll(at(t, budget_ms())), blank_timeout(1, APP));
        let err = error_url(1);
        assert!(w.confirm_error(1, at(t, budget_ms()), err.as_str().to_string()));
        assert_eq!(w.visible, None);
        assert!(w.take_error_page(&err), "exact generated URL allowed once");
        assert!(!w.take_error_page(&err), "second use denied");
        assert_eq!(w.note_started(err.as_str()), Some(TITLE_ERROR));
        assert!(w.error_page_visible);
        assert_eq!(
            w.poll(at(t, budget_ms() * 100)),
            WatchAction::None,
            "error page itself does not rearm"
        );
    }

    #[test]
    fn a_committed_page_is_never_replaced_even_if_resources_are_slow() {
        let t = base();
        let mut w = LoadWatch::default();
        w.note_navigation(OAUTH, t);
        assert_eq!(w.note_started(OAUTH), None);
        assert_eq!(w.visible.as_deref(), Some(OAUTH));
        assert_eq!(w.poll(at(t, budget_ms() * 100)), WatchAction::None);
        assert_eq!(w.note_finished(OAUTH), None);
        assert_eq!(w.poll(at(t, budget_ms() * 200)), WatchAction::None);
    }

    #[test]
    fn a_slow_navigation_from_a_visible_page_only_hints_and_keeps_the_page() {
        let t = base();
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        w.note_started(APP);
        w.note_finished(APP);
        w.note_navigation(OAUTH, at(t, 1_000));
        assert_eq!(
            w.visible.as_deref(),
            Some(APP),
            "old page stays visible while the new navigation is pending"
        );
        assert_eq!(w.poll(at(t, 1_000 + budget_ms() - 1)), WatchAction::None);
        assert_eq!(
            w.poll(at(t, 1_000 + budget_ms())),
            WatchAction::SlowNavigation {
                generation: 2,
                url: OAUTH.to_string()
            }
        );
        assert_eq!(
            w.hint,
            LoadHint::Slow {
                generation: 2,
                url: OAUTH.to_string()
            }
        );
        assert!(
            !w.confirm_error(2, at(t, 1_000 + budget_ms()), error_url(2).as_str().to_string()),
            "visible page must never be replaced by the error page"
        );
        assert_eq!(
            w.poll(at(t, 1_000 + budget_ms() * 5)),
            WatchAction::None,
            "hint is emitted once"
        );
        assert_eq!(w.note_started(OAUTH), Some(TITLE_NORMAL));
        assert_eq!(w.visible.as_deref(), Some(OAUTH));
        assert_eq!(w.hint, LoadHint::None);
        assert_eq!(w.poll(at(t, 1_000_000)), WatchAction::None);
    }

    #[test]
    fn a_slow_oauth_form_submit_from_a_visible_page_keeps_the_form_page() {
        let t = base();
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        w.note_started(APP);
        w.note_navigation(FORM, at(t, 1_000));
        assert_eq!(w.visible.as_deref(), Some(APP));
        assert_eq!(
            w.poll(at(t, 1_000 + budget_ms())),
            WatchAction::SlowNavigation {
                generation: 2,
                url: FORM.to_string()
            }
        );
        assert!(!w.confirm_error(2, at(t, 60_000), error_url(2).as_str().to_string()));
        assert_eq!(w.visible.as_deref(), Some(APP), "form page stays on screen");
        assert_eq!(w.pending.as_ref().map(|p| p.kind), Some(PendingKind::Visible));
        // A genuinely slow OAuth response commits after 12s; the title is restored.
        assert_eq!(w.note_started(FORM), Some(TITLE_NORMAL));
        assert_eq!(w.visible.as_deref(), Some(FORM));
    }

    #[test]
    fn same_url_reload_keeps_the_visible_page_and_does_not_claim_race_elimination() {
        let t = base();
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        w.note_started(APP);
        w.note_finished(APP);
        // Reload the same URL A while the old A is visible.
        w.note_navigation(APP, at(t, 1_000));
        // A late Finished from the old A cannot prove the new A committed, so
        // it must not clear the new pending navigation.
        w.note_finished(APP);
        assert_eq!(w.visible.as_deref(), Some(APP));
        assert_eq!(
            w.poll(at(t, 1_000 + budget_ms())),
            WatchAction::SlowNavigation {
                generation: 2,
                url: APP.to_string()
            }
        );
        assert!(!w.confirm_error(2, at(t, 1_000 + budget_ms()), error_url(2).as_str().to_string()));
        // A late Started for the same URL is indistinguishable from a new
        // commit. It is treated as a commit, but the visible A page is still
        // never torn down by the watchdog.
        w.note_navigation(APP, at(t, 20_000));
        w.note_started(APP);
        assert_eq!(w.visible.as_deref(), Some(APP));
        assert_eq!(w.pending, None);
        assert_eq!(w.hint, LoadHint::None);
        assert_eq!(w.poll(at(t, 100_000)), WatchAction::None);
        assert!(
            !w.confirm_error(
                w.generation,
                at(t, 100_000),
                error_url(w.generation).as_str().to_string()
            )
        );
    }

    #[test]
    fn true_a_b_a_navigation_with_stale_events_never_replaces_the_visible_page() {
        let t = base();
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        w.note_started(APP); // A visible, slow resources still loading -> no Finished yet
        w.note_navigation(APP2, at(t, 1_000));
        w.note_navigation(APP, at(t, 1_100)); // gen3: back to A
        w.note_finished(APP); // stale Finished from the first A load
        assert_eq!(w.visible.as_deref(), Some(APP));
        assert_eq!(
            w.poll(at(t, 1_100 + budget_ms())),
            WatchAction::SlowNavigation {
                generation: 3,
                url: APP.to_string()
            }
        );
        assert!(!w.confirm_error(3, at(t, 1_100 + budget_ms()), error_url(3).as_str().to_string()));

        // A -> B -> A where all three commits happen.
        let mut w2 = LoadWatch::default();
        w2.note_navigation(APP, t);
        w2.note_started(APP);
        w2.note_navigation(APP2, at(t, 1_000));
        w2.note_started(APP2);
        w2.note_navigation(APP, at(t, 2_000));
        w2.note_started(APP);
        w2.note_finished(APP);
        assert_eq!(w2.visible.as_deref(), Some(APP));
        assert_eq!(w2.pending, None);
        assert_eq!(w2.poll(at(t, 2_000 + budget_ms())), WatchAction::None);
    }

    #[test]
    fn a_late_started_older_url_can_never_replace_a_visible_page() {
        let t = base();
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        w.note_navigation(APP2, at(t, 100));
        // A late Started from A is indistinguishable from a commit, so it is
        // treated as "a page is now visible"; pending B is cleared.
        w.note_started(APP);
        assert_eq!(w.visible.as_deref(), Some(APP));
        assert_eq!(w.pending, None);
        assert_eq!(
            w.poll(at(t, 100 + budget_ms())),
            WatchAction::None,
            "no error page over the visible A page"
        );
        // A new navigation that never commits can only hint.
        w.note_navigation(APP2, at(t, 10_000));
        assert_eq!(
            w.poll(at(t, 10_000 + budget_ms())),
            WatchAction::SlowNavigation {
                generation: 3,
                url: APP2.to_string()
            }
        );
        assert!(!w.confirm_error(3, at(t, 10_000 + budget_ms()), error_url(3).as_str().to_string()));
    }

    #[test]
    fn a_redirect_commit_clears_pending_even_when_callback_url_changed() {
        let t = base();
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        assert_eq!(w.note_started(APP2), None);
        assert_eq!(w.visible.as_deref(), Some(APP2));
        assert_eq!(w.pending, None);
        assert_eq!(w.poll(at(t, 100_000)), WatchAction::None);
    }

    #[test]
    fn finished_without_started_never_suppresses_cold_start_or_visible_page_timeouts() {
        let t = base();
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        w.note_finished(APP); // WebView2 NavigationCompleted on a failed cold start
        assert_eq!(w.visible, None);
        assert_eq!(w.poll(at(t, budget_ms())), blank_timeout(1, APP));

        let mut w2 = LoadWatch::default();
        w2.note_navigation(APP, t);
        w2.note_started(APP);
        w2.note_navigation(APP2, at(t, 1_000));
        w2.note_finished(APP2); // failure after a visible page
        assert_eq!(
            w2.poll(at(t, 1_000 + budget_ms())),
            WatchAction::SlowNavigation {
                generation: 2,
                url: APP2.to_string()
            }
        );
    }

    #[test]
    fn fragment_only_navigation_is_not_watched_but_exact_same_url_reload_is() {
        let a = Url::parse(APP).unwrap();
        let a_feed = Url::parse("https://gitgit.songsong.win/#feed").unwrap();
        let a_other = Url::parse("https://gitgit.songsong.win/#other").unwrap();
        let a_query = Url::parse("https://gitgit.songsong.win/?q=1#feed").unwrap();
        let app2 = Url::parse(APP2).unwrap();
        assert!(!is_fragment_only_navigation(None, &a_feed));
        assert!(is_fragment_only_navigation(Some(&a), &a_feed));
        assert!(
            !is_fragment_only_navigation(Some(&a_feed), &a_feed),
            "reload of an already-fragmented URL must still be watched"
        );
        assert!(is_fragment_only_navigation(Some(&a_feed), &a_other));
        assert!(is_fragment_only_navigation(Some(&a_feed), &a));
        assert!(
            !is_fragment_only_navigation(Some(&a), &a),
            "exact same-URL reload is still watched"
        );
        assert!(!is_fragment_only_navigation(Some(&a), &app2));
        assert!(!is_fragment_only_navigation(Some(&a), &a_query));
    }

    #[test]
    fn a_commit_before_the_main_thread_recheck_wins_over_the_timeout() {
        let t = base();
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        assert_eq!(w.poll(at(t, budget_ms())), blank_timeout(1, APP));
        w.note_started(APP);
        assert!(!w.confirm_error(1, at(t, budget_ms()), error_url(1).as_str().to_string()));
        assert_eq!(w.visible.as_deref(), Some(APP));
    }

    #[test]
    fn an_error_page_is_allowed_exactly_once_by_exact_url() {
        let t = base();
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        assert_eq!(w.poll(at(t, budget_ms())), blank_timeout(1, APP));
        let err = error_url(1);
        assert!(!w.take_error_page(&err), "not allowed before the watchdog confirms");
        assert!(w.confirm_error(1, at(t, budget_ms()), err.as_str().to_string()));
        for forged in [
            "data:text/html;charset=utf-8,%3Ch1%3EATTACK%3C%2Fh1%3E",
            "data:text/html,gitgit-load-error",
            "data:text/html;charset=utf-8,<html>gitgit-load-error</html>",
        ] {
            assert!(
                !w.take_error_page(&Url::parse(forged).unwrap()),
                "forged data URL rejected"
            );
        }
        assert!(
            w.take_error_page(&err),
            "forged attempts do not consume the exact permission"
        );
        assert!(!w.take_error_page(&err), "second use denied");

        let mut w2 = LoadWatch::default();
        w2.note_navigation(APP, t);
        assert!(w2.confirm_error(1, at(t, budget_ms()), err.as_str().to_string()));
        w2.note_navigation(APP2, at(t, budget_ms() + 10_000));
        assert!(!w2.take_error_page(&err), "new navigation revokes old permission");
    }

    #[test]
    fn error_page_does_not_rearm_and_a_retry_keeps_the_error_page() {
        let t = base();
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        assert_eq!(w.poll(at(t, budget_ms())), blank_timeout(1, APP));
        let err = error_url(1);
        assert!(w.confirm_error(1, at(t, budget_ms()), err.as_str().to_string()));
        assert_eq!(w.note_started(err.as_str()), Some(TITLE_ERROR));
        assert_eq!(w.note_finished(err.as_str()), None);
        assert_eq!(
            w.poll(at(t, budget_ms() * 100)),
            WatchAction::None,
            "error page itself does not rearm"
        );

        // Retry from the visible error page: the watchdog must keep the error
        // page (and its retry button) instead of navigating the data URL again.
        w.note_navigation(APP, at(t, 100_000));
        assert_eq!(
            w.pending.as_ref().map(|p| p.kind),
            Some(PendingKind::ErrorPageRetry)
        );
        let g = w.generation;
        assert_eq!(
            w.poll(at(t, 100_000 + budget_ms())),
            WatchAction::RetryStillPending {
                generation: g,
                url: APP.to_string()
            }
        );
        assert_eq!(
            w.hint,
            LoadHint::ErrorRetrySlow {
                generation: g,
                url: APP.to_string()
            }
        );
        assert!(
            !w.confirm_error(g, at(t, 100_000 + budget_ms()), err.as_str().to_string()),
            "a visible error page is never replaced by another error page"
        );
        assert_eq!(w.visible, None);
        assert_eq!(w.error_page_visible, true);

        // Clicking retry again re-arms the timer but still keeps the page.
        w.note_navigation(APP, at(t, 200_000));
        let g2 = w.generation;
        assert_eq!(
            w.poll(at(t, 200_000 + budget_ms())),
            WatchAction::RetryStillPending {
                generation: g2,
                url: APP.to_string()
            }
        );
        assert!(!w.confirm_error(g2, at(t, 200_000 + budget_ms()), err.as_str().to_string()));

        // A slow retry that eventually commits succeeds and clears the hint.
        assert_eq!(w.note_started(APP), Some(TITLE_NORMAL));
        assert_eq!(w.visible.as_deref(), Some(APP));
        assert_eq!(w.error_page_visible, false);
        assert_eq!(w.hint, LoadHint::None);
        assert_eq!(w.poll(at(t, 1_000_000)), WatchAction::None);
    }

    #[test]
    fn late_error_page_events_do_not_cancel_a_retry_navigation() {
        let t = base();
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        assert_eq!(w.poll(at(t, budget_ms())), blank_timeout(1, APP));
        let err = error_url(1);
        assert!(w.confirm_error(1, at(t, budget_ms()), err.as_str().to_string()));
        assert_eq!(w.note_started(err.as_str()), Some(TITLE_ERROR));
        w.note_navigation(APP, at(t, 20_000));
        w.note_finished(err.as_str());
        w.note_started(err.as_str());
        assert_eq!(
            w.pending.as_ref().map(|p| p.generation),
            Some(w.generation),
            "retry pending survives late error-page events"
        );
        assert_eq!(w.visible, None);
        assert_eq!(w.error_page_visible, true);
        let g = w.generation;
        assert_eq!(
            w.poll(at(t, 20_000 + budget_ms())),
            WatchAction::RetryStillPending {
                generation: g,
                url: APP.to_string()
            }
        );
        assert!(!w.confirm_error(g, at(t, 20_000 + budget_ms()), err.as_str().to_string()));
    }

    #[test]
    fn error_page_navigation_failure_shows_native_hint_and_retries_bounded() {
        let t = base();
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        assert_eq!(w.poll(at(t, budget_ms())), blank_timeout(1, APP));
        let err = error_url(1);
        let g = 1;
        assert!(w.confirm_error(g, at(t, budget_ms()), err.as_str().to_string()));
        // navigate(...) returned Err on the first attempt.
        assert_eq!(w.note_error_page_result(g, false, at(t, budget_ms())), Some(TITLE_ERROR_RETRYING));
        assert_eq!(w.hint, LoadHint::ErrorPageRetrying);
        assert_eq!(w.poll(at(t, budget_ms() + retry_ms() - 1)), WatchAction::None);
        let retry_at = at(t, budget_ms() + retry_ms());
        assert_eq!(
            w.poll(retry_at),
            WatchAction::RetryErrorPage {
                generation: g,
                url: err.as_str().to_string()
            }
        );
        assert!(w.take_error_page(&err), "retry re-arms the exact permission");
        // The second attempt fails too: bounded, no infinite loop.
        assert_eq!(w.note_error_page_result(g, false, retry_at), Some(TITLE_ERROR_FAILED));
        assert_eq!(w.hint, LoadHint::ErrorPageFailed { generation: g });
        assert_eq!(w.poll(at(t, 1_000_000)), WatchAction::None, "no endless loop");
        // If a normal page ever commits, the failure title is cleared.
        assert_eq!(w.note_started(APP), Some(TITLE_NORMAL));
        assert_eq!(w.visible.as_deref(), Some(APP));
        assert_eq!(w.hint, LoadHint::None);
    }

    #[test]
    fn error_page_navigate_ok_but_never_committing_is_bounded() {
        let t = base();
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        assert_eq!(w.poll(at(t, budget_ms())), blank_timeout(1, APP));
        let err = error_url(1);
        let g = 1;
        assert!(w.confirm_error(g, at(t, budget_ms()), err.as_str().to_string()));
        assert_eq!(w.note_error_page_result(g, true, at(t, budget_ms())), Some(TITLE_ERROR));
        let retry_at = at(t, budget_ms() + retry_ms());
        assert_eq!(
            w.poll(retry_at),
            WatchAction::RetryErrorPage {
                generation: g,
                url: err.as_str().to_string()
            }
        );
        assert!(w.take_error_page(&err));
        assert_eq!(w.note_error_page_result(g, true, retry_at), Some(TITLE_ERROR));
        let give_up = at(t, budget_ms() + 2 * retry_ms());
        assert_eq!(w.poll(give_up), WatchAction::ErrorPageFailed { generation: g });
        assert_eq!(w.hint, LoadHint::ErrorPageFailed { generation: g });
        assert!(!w.error_page_visible);
        assert_eq!(w.poll(at(t, 1_000_000)), WatchAction::None);
    }

    #[test]
    fn error_page_started_clears_the_pending_error_load() {
        let t = base();
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        assert_eq!(w.poll(at(t, budget_ms())), blank_timeout(1, APP));
        let err = error_url(1);
        assert!(w.confirm_error(1, at(t, budget_ms()), err.as_str().to_string()));
        assert_eq!(w.note_error_page_result(1, true, at(t, budget_ms())), Some(TITLE_ERROR));
        assert_eq!(w.note_started(err.as_str()), None);
        assert_eq!(
            w.poll(at(t, 1_000_000)),
            WatchAction::None,
            "committed error page does not retry"
        );
        assert_eq!(w.visible, None);
    }

    #[test]
    fn a_commit_between_confirm_and_error_navigation_revokes_the_permission() {
        let t = base();
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        assert_eq!(w.poll(at(t, budget_ms())), blank_timeout(1, APP));
        let err = error_url(1);
        assert!(w.confirm_error(1, at(t, budget_ms()), err.as_str().to_string()));
        // The slow original navigation commits before the error page's
        // on_navigation callback runs.
        assert_eq!(w.note_started(APP), None);
        assert!(
            !w.take_error_page(&err),
            "a normal commit revokes the error-page permission"
        );
        assert_eq!(w.visible.as_deref(), Some(APP));
        assert_eq!(w.error_load, None);
        assert_eq!(
            w.poll(at(t, 1_000_000)),
            WatchAction::None,
            "no further error-page action after the commit"
        );

        // Same race for a bounded error-page retry.
        let mut w2 = LoadWatch::default();
        w2.note_navigation(APP, t);
        assert_eq!(w2.poll(at(t, budget_ms())), blank_timeout(1, APP));
        let err2 = error_url(1);
        assert!(w2.confirm_error(1, at(t, budget_ms()), err2.as_str().to_string()));
        assert_eq!(w2.note_error_page_result(1, true, at(t, budget_ms())), Some(TITLE_ERROR));
        let retry_at = at(t, budget_ms() + retry_ms());
        assert_eq!(
            w2.poll(retry_at),
            WatchAction::RetryErrorPage {
                generation: 1,
                url: err2.as_str().to_string()
            }
        );
        assert_eq!(w2.note_started(APP), Some(TITLE_NORMAL));
        assert!(
            !w2.take_error_page(&err2),
            "a normal commit revokes the retry permission too"
        );
        assert_eq!(w2.poll(at(t, 1_000_000)), WatchAction::None);
    }

    #[test]
    fn an_unparsable_error_page_url_fails_closed_once() {
        let t = base();
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        assert_eq!(w.poll(at(t, budget_ms())), blank_timeout(1, APP));
        assert!(w.fail_error_page_generation(1));
        assert_eq!(w.hint, LoadHint::ErrorPageFailed { generation: 1 });
        assert_eq!(w.poll(at(t, 1_000_000)), WatchAction::None);
        assert!(!w.fail_error_page_generation(1), "already failed; cannot loop");
    }

    #[test]
    fn title_composition_preserves_the_update_ready_notice() {
        assert_eq!(compose_title(TITLE_NORMAL, false), TITLE_NORMAL);
        assert_eq!(compose_title(TITLE_NORMAL, true), TITLE_UPDATE_READY);
        let slow = compose_title(TITLE_SLOW, true);
        assert!(slow.starts_with(TITLE_SLOW));
        assert!(slow.ends_with("更新已安装，重启生效"));
        assert!(title_has_update_notice(&slow));
        assert!(is_load_hint_title(&slow));
        assert!(is_load_hint_title(&compose_title(TITLE_ERROR_RETRY_SLOW, false)));
        assert!(!is_load_hint_title(TITLE_UPDATE_READY));
        assert!(!title_has_update_notice(TITLE_NORMAL));
    }

    #[test]
    fn a_commit_before_the_budget_is_not_an_error() {
        let t = base();
        let mut w = LoadWatch::default();
        w.note_navigation(OAUTH, t);
        assert_eq!(w.poll(at(t, budget_ms() - 1)), WatchAction::None);
        assert_eq!(w.note_started(OAUTH), None);
        assert_eq!(w.poll(at(t, budget_ms() * 10)), WatchAction::None);
        assert_eq!(w.visible.as_deref(), Some(OAUTH));
    }

    #[test]
    fn navigation_timing_takes_only_monotonic_instants() {
        // LoadWatch accepts `Instant` for every timestamp; wall-clock values
        // are not part of its API (the external-link grant keeps
        // `wall_clock_ms()`). A forward/backward system clock jump is
        // unrepresentable here, and even a reading earlier than the
        // navigation instant cannot fire early.
        let nav_at = Instant::now() + Duration::from_secs(3_600);
        let earlier = nav_at.checked_sub(Duration::from_secs(60)).unwrap();
        let mut w = LoadWatch::default();
        w.note_navigation(APP, nav_at);
        assert_eq!(w.poll(earlier), WatchAction::None);
        assert_eq!(
            w.poll(nav_at + LOAD_ERROR_AFTER - Duration::from_millis(1)),
            WatchAction::None
        );
        assert_eq!(w.poll(nav_at + LOAD_ERROR_AFTER), blank_timeout(1, APP));
    }

    #[test]
    fn queued_error_page_retry_never_navigates_after_recovery_or_new_navigation() {
        let t = base();
        // Race 1: poll queued a retry, then the original navigation commits
        // (recovery) before the main-thread closure runs.
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        assert_eq!(w.poll(at(t, budget_ms())), blank_timeout(1, APP));
        let err = error_url(1);
        assert!(w.confirm_error(1, at(t, budget_ms()), err.as_str().to_string()));
        assert_eq!(w.note_error_page_result(1, true, at(t, budget_ms())), Some(TITLE_ERROR));
        let queued = w.poll(at(t, budget_ms() + retry_ms()));
        assert_eq!(
            queued,
            WatchAction::RetryErrorPage {
                generation: 1,
                url: err.as_str().to_string()
            }
        );
        assert_eq!(w.note_started(APP), Some(TITLE_NORMAL), "recovery commits");
        let (navigations, outcome, mut w) = queued_retry_attempt(w, &queued);
        assert_eq!(
            navigations, 0,
            "a stale retry closure must call navigate zero times"
        );
        assert_eq!(outcome, RetryOutcome::Stale);
        assert_eq!(w.visible.as_deref(), Some(APP));
        assert_eq!(w.error_load, None);
        assert_eq!(w.error_page, None);
        assert_eq!(w.poll(at(t, 1_000_000)), WatchAction::None);

        // Race 2: poll queued a retry, then a new navigation starts before
        // the closure runs.
        let mut w2 = LoadWatch::default();
        w2.note_navigation(APP, t);
        assert_eq!(w2.poll(at(t, budget_ms())), blank_timeout(1, APP));
        let err2 = error_url(1);
        assert!(w2.confirm_error(1, at(t, budget_ms()), err2.as_str().to_string()));
        assert_eq!(w2.note_error_page_result(1, true, at(t, budget_ms())), Some(TITLE_ERROR));
        let queued2 = w2.poll(at(t, budget_ms() + retry_ms()));
        assert_eq!(
            queued2,
            WatchAction::RetryErrorPage {
                generation: 1,
                url: err2.as_str().to_string()
            }
        );
        w2.note_navigation(APP2, at(t, budget_ms() + retry_ms() + 100));
        let (navigations, outcome, w2) = queued_retry_attempt(w2, &queued2);
        assert_eq!(
            navigations, 0,
            "a new navigation must suppress the stale retry without calling navigate"
        );
        assert_eq!(outcome, RetryOutcome::Stale);
        assert_eq!(w2.error_load, None);
        assert_eq!(w2.error_page, None);
        assert_eq!(w2.pending.as_ref().map(|p| p.kind), Some(PendingKind::Blank));

        // Race 3: a new generation reaches its own error-page retry. The
        // generated internal error-page URL embeds the generation, so two
        // generations have distinct URLs; the old queued retry and old URL are
        // still refused and cannot consume the new generation's permission.
        let mut w3 = LoadWatch::default();
        w3.note_navigation(APP, t);
        assert_eq!(w3.poll(at(t, budget_ms())), blank_timeout(1, APP));
        let err3 = error_url(1);
        assert!(w3.confirm_error(1, at(t, budget_ms()), err3.as_str().to_string()));
        assert_eq!(w3.note_error_page_result(1, true, at(t, budget_ms())), Some(TITLE_ERROR));
        let queued3 = w3.poll(at(t, budget_ms() + retry_ms()));
        assert!(matches!(queued3, WatchAction::RetryErrorPage { generation: 1, .. }));
        w3.note_navigation(APP2, at(t, 30_000));
        assert_eq!(w3.poll(at(t, 30_000 + budget_ms())), blank_timeout(2, APP2));
        let err3_b = error_url(2);
        assert_ne!(
            err3, err3_b,
            "different generations must generate distinct internal error-page URLs"
        );
        assert!(w3.confirm_error(2, at(t, 30_000 + budget_ms()), err3_b.as_str().to_string()));
        let (navigations, outcome, mut w3) = queued_retry_attempt(w3, &queued3);
        assert_eq!(
            navigations, 0,
            "an old generation must be refused after the new generation generated its own error URL"
        );
        assert_eq!(outcome, RetryOutcome::Stale);
        assert!(
            !w3.take_error_page(&err3),
            "an old generation URL must not consume the new generation's permission"
        );
        assert_eq!(w3.error_page.as_deref(), Some(err3_b.as_str()));
        assert!(
            !w3.confirm_error_retry(2, err3.as_str()),
            "an old generation URL must not confirm the current retry"
        );
        // The current generation's own retry is still allowed exactly once,
        // reusing its own per-generation URL.
        let retry2 = at(t, 30_000 + budget_ms() + retry_ms());
        assert_eq!(
            w3.poll(retry2),
            WatchAction::RetryErrorPage {
                generation: 2,
                url: err3_b.as_str().to_string()
            }
        );
        assert!(w3.confirm_error_retry(2, err3_b.as_str()));
        assert!(w3.take_error_page(&err3_b));
        assert!(!w3.take_error_page(&err3_b), "permission stays one-shot");

        // Race 4: the error page finally commits (late Started) after the
        // retry was queued; the queued retry must be skipped.
        let mut w4 = LoadWatch::default();
        w4.note_navigation(APP, t);
        assert_eq!(w4.poll(at(t, budget_ms())), blank_timeout(1, APP));
        let err4 = error_url(1);
        assert!(w4.confirm_error(1, at(t, budget_ms()), err4.as_str().to_string()));
        assert_eq!(w4.note_error_page_result(1, true, at(t, budget_ms())), Some(TITLE_ERROR));
        let queued4 = w4.poll(at(t, budget_ms() + retry_ms()));
        assert!(matches!(queued4, WatchAction::RetryErrorPage { generation: 1, .. }));
        assert_eq!(w4.note_started(err4.as_str()), Some(TITLE_ERROR));
        let (navigations, outcome, w4) = queued_retry_attempt(w4, &queued4);
        assert_eq!(
            navigations, 0,
            "a late error-page commit makes the queued retry stale"
        );
        assert_eq!(outcome, RetryOutcome::Stale);
        assert!(w4.error_page_visible);

        // Positive control: a current queued retry does call navigate once,
        // and still records the bound (no endless retry loop).
        let mut w5 = LoadWatch::default();
        w5.note_navigation(APP, t);
        assert_eq!(w5.poll(at(t, budget_ms())), blank_timeout(1, APP));
        let err5 = error_url(1);
        assert!(w5.confirm_error(1, at(t, budget_ms()), err5.as_str().to_string()));
        assert_eq!(w5.note_error_page_result(1, true, at(t, budget_ms())), Some(TITLE_ERROR));
        let queued5 = w5.poll(at(t, budget_ms() + retry_ms()));
        assert!(matches!(queued5, WatchAction::RetryErrorPage { generation: 1, .. }));
        let (navigations, outcome, mut w5) = queued_retry_attempt(w5, &queued5);
        assert_eq!(navigations, 1, "a current retry calls navigate exactly once");
        assert_eq!(
            outcome,
            RetryOutcome::Attempted {
                result: Ok(()),
                title: Some(TITLE_ERROR)
            }
        );
        assert_eq!(
            w5.poll(at(t, budget_ms() + 2 * retry_ms())),
            WatchAction::ErrorPageFailed { generation: 1 },
            "retry attempts stay bounded"
        );

        // Race 5: the exact error-page permission was already consumed (for
        // example an earlier on_navigation allowed it) before the queued
        // closure runs. No second native navigate may be started.
        let mut w6 = LoadWatch::default();
        w6.note_navigation(APP, t);
        assert_eq!(w6.poll(at(t, budget_ms())), blank_timeout(1, APP));
        let err6 = error_url(1);
        assert!(w6.confirm_error(1, at(t, budget_ms()), err6.as_str().to_string()));
        assert_eq!(w6.note_error_page_result(1, true, at(t, budget_ms())), Some(TITLE_ERROR));
        let queued6 = w6.poll(at(t, budget_ms() + retry_ms()));
        assert!(matches!(queued6, WatchAction::RetryErrorPage { generation: 1, .. }));
        assert!(w6.take_error_page(&err6), "permission consumed before closure runs");
        let (navigations, outcome, mut w6) = queued_retry_attempt(w6, &queued6);
        assert_eq!(navigations, 0, "a consumed permission blocks the retry");
        assert_eq!(outcome, RetryOutcome::Stale);
        assert_eq!(
            w6.poll(at(t, 1_000_000)),
            WatchAction::ErrorPageFailed { generation: 1 },
            "without the permission the state fails closed instead of looping"
        );
    }

    #[test]
    fn about_blank_and_browser_internal_pages_never_count_as_a_visible_page() {
        let t = base();
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        for internal in [
            "",
            "about:blank",
            "about:neterror?u=https://gitgit.songsong.win/",
            "chrome-error://chromewebdata/",
            "edge://errorpage/",
            "chrome://network-error/",
            "tauri://localhost/",
            "blob:https://gitgit.songsong.win/abc",
        ] {
            assert_eq!(w.note_started(internal), None, "not a normal page: {internal}");
            assert_eq!(w.visible, None, "must not mark visible: {internal}");
            assert_eq!(
                w.pending.as_ref().map(|p| (p.generation, p.kind)),
                Some((1, PendingKind::Blank)),
                "cold-start pending must survive: {internal}"
            );
        }
        assert_eq!(
            w.poll(at(t, budget_ms())),
            blank_timeout(1, APP),
            "a blank window stays eligible for the retry page"
        );

        // A late internal-page callback must not clear a pending navigation
        // from an already visible page either.
        let mut w2 = LoadWatch::default();
        w2.note_navigation(APP, t);
        w2.note_started(APP);
        w2.note_navigation(OAUTH, at(t, 1_000));
        assert_eq!(w2.note_started("about:blank"), None);
        assert_eq!(w2.visible.as_deref(), Some(APP));
        assert_eq!(
            w2.poll(at(t, 1_000 + budget_ms())),
            WatchAction::SlowNavigation {
                generation: 2,
                url: OAUTH.to_string()
            }
        );
    }

    #[test]
    fn unsolicited_or_stale_error_page_events_are_ignored() {
        let t = base();
        let forged = "data:text/html;charset=utf-8,%3Ch1%3EATTACK%3C%2Fh1%3E";
        // Cold start: no error page was generated or shown, so a bare data:
        // callback must not claim an error page or disturb the blank retry.
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        assert_eq!(w.note_started(forged), None);
        assert_eq!(w.note_finished(forged), None);
        assert!(!w.error_page_visible);
        assert_eq!(w.hint, LoadHint::None);
        assert_eq!(w.pending.as_ref().map(|p| p.kind), Some(PendingKind::Blank));
        assert_eq!(w.poll(at(t, budget_ms())), blank_timeout(1, APP));

        // The generated error page permission is revoked by a new navigation.
        // A late data: callback from the old attempt must not mark it shown.
        let mut w2 = LoadWatch::default();
        w2.note_navigation(APP, t);
        assert_eq!(w2.poll(at(t, budget_ms())), blank_timeout(1, APP));
        let err = error_url(1);
        assert!(w2.confirm_error(1, at(t, budget_ms()), err.as_str().to_string()));
        w2.note_navigation(APP2, at(t, budget_ms() + 50));
        assert_eq!(w2.note_started(err.as_str()), None);
        assert_eq!(w2.note_finished(err.as_str()), None);
        assert!(!w2.error_page_visible);
        assert_eq!(w2.error_load, None);
        assert_eq!(w2.pending.as_ref().map(|p| p.kind), Some(PendingKind::Blank));
        assert_eq!(
            w2.poll(at(t, budget_ms() + 50 + budget_ms())),
            blank_timeout(2, APP2)
        );

        // After recovery, late error-page events must not clear the visible
        // page or re-enter the error-page state.
        let mut w3 = LoadWatch::default();
        w3.note_navigation(APP, t);
        assert_eq!(w3.poll(at(t, budget_ms())), blank_timeout(1, APP));
        let err3 = error_url(1);
        assert!(w3.confirm_error(1, at(t, budget_ms()), err3.as_str().to_string()));
        assert_eq!(w3.note_started(err3.as_str()), Some(TITLE_ERROR));
        w3.note_navigation(APP, at(t, 100_000));
        assert_eq!(w3.note_started(APP), Some(TITLE_NORMAL));
        assert_eq!(w3.note_started(err3.as_str()), None);
        assert_eq!(w3.note_finished(err3.as_str()), None);
        assert_eq!(w3.visible.as_deref(), Some(APP));
        assert!(!w3.error_page_visible);
        assert_eq!(w3.hint, LoadHint::None);
        assert_eq!(w3.poll(at(t, 1_000_000)), WatchAction::None);

        // While a retry from the visible error page is pending, late data:
        // events must not overwrite the retry's slow hint or cancel it.
        let mut w4 = LoadWatch::default();
        w4.note_navigation(APP, t);
        assert_eq!(w4.poll(at(t, budget_ms())), blank_timeout(1, APP));
        let err4 = error_url(1);
        assert!(w4.confirm_error(1, at(t, budget_ms()), err4.as_str().to_string()));
        assert_eq!(w4.note_started(err4.as_str()), Some(TITLE_ERROR));
        w4.note_navigation(APP, at(t, 100_000));
        let g = w4.generation;
        assert_eq!(
            w4.poll(at(t, 100_000 + budget_ms())),
            WatchAction::RetryStillPending {
                generation: g,
                url: APP.to_string()
            }
        );
        let slow_hint = LoadHint::ErrorRetrySlow {
            generation: g,
            url: APP.to_string(),
        };
        assert_eq!(w4.hint, slow_hint);
        assert_eq!(w4.note_started(err4.as_str()), None);
        assert_eq!(w4.note_finished(err4.as_str()), None);
        assert_eq!(w4.hint, slow_hint, "late error-page events keep the retry hint");
        assert_eq!(w4.pending.as_ref().map(|p| p.generation), Some(g));
        assert!(w4.retry_slow_hint_active(g));
    }

    #[test]
    fn a_late_error_page_commit_after_failed_outcome_is_still_recognized() {
        let t = base();
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        assert_eq!(w.poll(at(t, budget_ms())), blank_timeout(1, APP));
        let err = error_url(1);
        assert!(w.confirm_error(1, at(t, budget_ms()), err.as_str().to_string()));
        assert_eq!(
            w.note_error_page_result(1, false, at(t, budget_ms())),
            Some(TITLE_ERROR_RETRYING)
        );
        let retry_at = at(t, budget_ms() + retry_ms());
        assert_eq!(
            w.poll(retry_at),
            WatchAction::RetryErrorPage {
                generation: 1,
                url: err.as_str().to_string()
            }
        );
        assert!(w.take_error_page(&err));
        assert_eq!(
            w.note_error_page_result(1, false, retry_at),
            Some(TITLE_ERROR_FAILED)
        );
        assert_eq!(w.error_load, None);
        assert_eq!(w.error_page, None);
        assert!(!w.error_page_visible);
        // The page-load callback can still arrive late after the watchdog
        // gave up. It is the generated error page, so record it as shown and
        // let the visible page/title reflect reality.
        assert_eq!(w.note_started(err.as_str()), Some(TITLE_ERROR));
        assert!(w.error_page_visible);
        assert_eq!(w.hint, LoadHint::ErrorPageLoading);
        assert_eq!(w.poll(at(t, 1_000_000)), WatchAction::None);
    }

    #[test]
    fn late_finished_after_exhausted_error_page_attempts_is_not_commit_evidence() {
        let t = base();
        let forged = "data:text/html;charset=utf-8,%3Ch1%3EATTACK%3C%2Fh1%3E";
        // Path 1: both navigate calls return Err, exhausting the bound.
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        assert_eq!(w.poll(at(t, budget_ms())), blank_timeout(1, APP));
        let err = error_url(1);
        assert!(w.confirm_error(1, at(t, budget_ms()), err.as_str().to_string()));
        assert_eq!(
            w.note_error_page_result(1, false, at(t, budget_ms())),
            Some(TITLE_ERROR_RETRYING)
        );
        let retry_at = at(t, budget_ms() + retry_ms());
        assert_eq!(
            w.poll(retry_at),
            WatchAction::RetryErrorPage {
                generation: 1,
                url: err.as_str().to_string()
            }
        );
        assert!(w.take_error_page(&err));
        assert_eq!(
            w.note_error_page_result(1, false, retry_at),
            Some(TITLE_ERROR_FAILED)
        );
        assert_eq!(w.hint, LoadHint::ErrorPageFailed { generation: 1 });
        assert!(!w.error_page_visible);
        assert!(w.error_failed_hint_active(1));
        // A late Finished alone is not commit evidence: keep the failure title
        // and never claim the error page is visible.
        assert_eq!(w.note_finished(err.as_str()), None);
        assert_eq!(w.hint, LoadHint::ErrorPageFailed { generation: 1 });
        assert!(!w.error_page_visible);
        assert_eq!(w.visible, None);
        assert!(w.error_failed_hint_active(1));
        assert_eq!(w.poll(at(t, 1_000_000)), WatchAction::None, "no extra retry");
        // A different data: URL cannot impersonate the failed error page.
        assert_eq!(w.note_started(forged), None);
        assert_eq!(w.hint, LoadHint::ErrorPageFailed { generation: 1 });
        assert!(!w.error_page_visible);
        // Only real commit evidence (Started) for the exact generated URL may
        // restore the visible error-page state and title.
        assert_eq!(w.note_started(err.as_str()), Some(TITLE_ERROR));
        assert!(w.error_page_visible);
        assert_eq!(w.hint, LoadHint::ErrorPageLoading);
        assert!(!w.error_failed_hint_active(1));

        // Path 2: both navigate calls returned Ok but never committed, then
        // poll exhausted the bound. Finished must not promote that state either.
        let (mut w2, err2, _) = poll_error_page_failure(t);
        assert_eq!(w2.hint, LoadHint::ErrorPageFailed { generation: 1 });
        assert!(!w2.error_page_visible);
        assert!(w2.error_failed_hint_active(1));
        assert_eq!(w2.note_finished(err2.as_str()), None);
        assert_eq!(w2.hint, LoadHint::ErrorPageFailed { generation: 1 });
        assert!(!w2.error_page_visible);
        assert!(w2.error_failed_hint_active(1));
        assert_eq!(w2.poll(at(t, 1_000_000)), WatchAction::None, "no extra retry");
        assert_eq!(w2.note_started(forged), None);
        assert_eq!(w2.note_finished(forged), None);
        assert_eq!(w2.hint, LoadHint::ErrorPageFailed { generation: 1 });
        assert!(!w2.error_page_visible);
        assert_eq!(w2.note_started(err2.as_str()), Some(TITLE_ERROR));
        assert!(w2.error_page_visible);
        assert_eq!(w2.hint, LoadHint::ErrorPageLoading);
    }

    #[test]
    fn error_page_callbacks_require_exact_generated_url_and_generation() {
        let t = base();
        let err = error_url(1);
        let forged = "data:text/html;charset=utf-8,%3Ch1%3EATTACK%3C%2Fh1%3E";

        // While the generated error page is in flight, another data: URL's
        // callbacks must not mark it visible or clear the error load.
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        assert_eq!(w.poll(at(t, budget_ms())), blank_timeout(1, APP));
        assert!(w.confirm_error(1, at(t, budget_ms()), err.as_str().to_string()));
        assert!(w.error_load.is_some());
        assert_eq!(w.note_started(forged), None);
        assert_eq!(w.note_finished(forged), None);
        assert!(!w.error_page_visible);
        assert!(
            w.error_load.is_some(),
            "a forged data: callback must not clear the error load"
        );
        assert_eq!(w.hint, LoadHint::None);
        assert!(w.take_error_page(&err));
        assert_eq!(w.note_started(err.as_str()), Some(TITLE_ERROR));
        assert!(w.error_page_visible);

        // After exhaustion, a new navigation increments the generation and
        // clears the recorded attempt; a late callback for the old exact URL
        // is no longer recognized.
        let mut w2 = LoadWatch::default();
        w2.note_navigation(APP, t);
        assert_eq!(w2.poll(at(t, budget_ms())), blank_timeout(1, APP));
        assert!(w2.confirm_error(1, at(t, budget_ms()), err.as_str().to_string()));
        assert_eq!(
            w2.note_error_page_result(1, false, at(t, budget_ms())),
            Some(TITLE_ERROR_RETRYING)
        );
        let retry_at = at(t, budget_ms() + retry_ms());
        assert_eq!(
            w2.poll(retry_at),
            WatchAction::RetryErrorPage {
                generation: 1,
                url: err.as_str().to_string()
            }
        );
        assert!(w2.take_error_page(&err));
        assert_eq!(
            w2.note_error_page_result(1, false, retry_at),
            Some(TITLE_ERROR_FAILED)
        );
        let new_nav = retry_at + Duration::from_millis(100);
        w2.note_navigation(APP2, new_nav);
        assert_eq!(w2.note_started(err.as_str()), None);
        assert_eq!(w2.note_finished(err.as_str()), None);
        assert!(!w2.error_page_visible);
        assert_eq!(w2.error_load, None);
        assert_eq!(w2.hint, LoadHint::ErrorPageFailed { generation: 1 });
        assert_eq!(
            w2.pending.as_ref().map(|p| (p.generation, p.kind)),
            Some((2, PendingKind::Blank))
        );
        assert_eq!(
            w2.poll(at(new_nav, budget_ms())),
            blank_timeout(2, APP2)
        );
    }

    #[test]
    fn stale_generation_error_page_url_cannot_clear_or_consume_a_newer_generation() {
        let t = base();
        let url_a = error_url(1);
        let url_b = error_url(2);
        assert_ne!(
            url_a, url_b,
            "the generated internal error-page URL must differ per generation"
        );
        assert_eq!(error_url(1), url_a, "same generation generates a stable URL");
        assert_eq!(error_url(2), url_b, "same generation generates a stable URL");

        // Both failure modes for A (generation 1): navigate returned Err twice,
        // or navigate returned Ok twice without ever committing. Either way A's
        // attempted URL stays recorded as the last error-page attempt.
        for navigate_errors in [true, false] {
            let mut w = LoadWatch::default();
            w.note_navigation(APP, t);
            assert_eq!(w.poll(at(t, budget_ms())), blank_timeout(1, APP));
            assert!(w.confirm_error(1, at(t, budget_ms()), url_a.as_str().to_string()));
            if navigate_errors {
                assert_eq!(
                    w.note_error_page_result(1, false, at(t, budget_ms())),
                    Some(TITLE_ERROR_RETRYING)
                );
            } else {
                assert_eq!(
                    w.note_error_page_result(1, true, at(t, budget_ms())),
                    Some(TITLE_ERROR)
                );
            }
            let retry_a = at(t, budget_ms() + retry_ms());
            assert_eq!(
                w.poll(retry_a),
                WatchAction::RetryErrorPage {
                    generation: 1,
                    url: url_a.as_str().to_string()
                }
            );
            assert!(w.take_error_page(&url_a));
            let a_failed_at = if navigate_errors {
                assert_eq!(
                    w.note_error_page_result(1, false, retry_a),
                    Some(TITLE_ERROR_FAILED)
                );
                retry_a
            } else {
                assert_eq!(w.note_error_page_result(1, true, retry_a), Some(TITLE_ERROR));
                let give_up = at(t, budget_ms() + 2 * retry_ms());
                assert_eq!(w.poll(give_up), WatchAction::ErrorPageFailed { generation: 1 });
                give_up
            };
            assert_eq!(w.error_load, None);
            assert_eq!(w.error_page, None);
            assert!(!w.error_page_visible);

            // B starts a new blank navigation (generation 2), times out, and
            // confirms its own error page. A and B have distinct URLs.
            let b_nav = a_failed_at + Duration::from_millis(100);
            w.note_navigation(APP2, b_nav);
            let b_timeout = at(b_nav, budget_ms());
            assert_eq!(w.poll(b_timeout), blank_timeout(2, APP2));
            assert!(w.confirm_error(2, b_timeout, url_b.as_str().to_string()));

            // A's late Started must not clear B's error load, mark the error
            // page visible, or apply the error-page title.
            assert_eq!(w.note_started(url_a.as_str()), None);
            assert!(!w.error_page_visible);
            assert_eq!(
                w.error_load
                    .as_ref()
                    .map(|load| (load.generation, load.url.as_str())),
                Some((2, url_b.as_str())),
                "B's error load must survive A's late Started"
            );
            assert_eq!(w.error_page.as_deref(), Some(url_b.as_str()));
            assert_ne!(w.hint, LoadHint::ErrorPageLoading);

            // A's late permission request must not consume B's one-shot grant.
            assert!(
                !w.take_error_page(&url_a),
                "A's old URL must not consume B's permission"
            );
            assert_eq!(
                w.error_page.as_deref(),
                Some(url_b.as_str()),
                "B's permission must stay armed after A's old URL"
            );

            // B's own permission and normal Started pass.
            assert!(w.take_error_page(&url_b), "B's exact new URL is allowed once");
            assert_eq!(w.note_started(url_b.as_str()), Some(TITLE_ERROR));
            assert!(w.error_page_visible);
            assert_eq!(w.error_load, None);
            assert_eq!(w.hint, LoadHint::ErrorPageLoading);
            // Another late A Started after B is visible is still ignored.
            assert_eq!(w.note_started(url_a.as_str()), None);
            assert!(w.error_page_visible);
            assert_eq!(w.hint, LoadHint::ErrorPageLoading);
            assert_eq!(w.poll(at(t, 1_000_000)), WatchAction::None);
        }
    }

    #[test]
    fn error_page_url_is_per_generation_and_current_generation_retry_stays_bounded() {
        let t = base();
        let url_a = error_url(1);
        let url_b = error_url(2);
        assert_ne!(url_a, url_b);
        // Same generation always generates the same URL, so the bounded retry
        // within a generation keeps using that generation's URL.
        assert_eq!(error_url(2), url_b);

        let mut w = LoadWatch::default();
        // A (generation 1) times out and confirms its error page, but B starts
        // before A's retry commits.
        w.note_navigation(APP, t);
        assert_eq!(w.poll(at(t, budget_ms())), blank_timeout(1, APP));
        assert!(w.confirm_error(1, at(t, budget_ms()), url_a.as_str().to_string()));
        let b_nav = at(t, budget_ms() + 100);
        w.note_navigation(APP2, b_nav);
        let b_timeout = at(b_nav, budget_ms());
        assert_eq!(w.poll(b_timeout), blank_timeout(2, APP2));
        assert!(w.confirm_error(2, b_timeout, url_b.as_str().to_string()));
        assert_eq!(w.note_error_page_result(2, true, b_timeout), Some(TITLE_ERROR));

        // First bounded retry: generation 2's URL is used; A's old URL cannot
        // consume B's re-armed permission.
        let b_retry = at(b_nav, budget_ms() + retry_ms());
        assert_eq!(
            w.poll(b_retry),
            WatchAction::RetryErrorPage {
                generation: 2,
                url: url_b.as_str().to_string()
            }
        );
        assert!(!w.take_error_page(&url_a));
        assert!(w.take_error_page(&url_b));
        assert_eq!(w.note_error_page_result(2, true, b_retry), Some(TITLE_ERROR));

        // The second attempt also never commits; the bound (2 attempts total)
        // is exhausted and no third retry is scheduled.
        let b_give_up = at(b_nav, budget_ms() + 2 * retry_ms());
        assert_eq!(w.poll(b_give_up), WatchAction::ErrorPageFailed { generation: 2 });
        assert_eq!(w.hint, LoadHint::ErrorPageFailed { generation: 2 });
        assert_eq!(w.error_load, None);
        assert_eq!(w.error_page, None);
        assert_eq!(w.poll(at(t, 1_000_000)), WatchAction::None);
        assert!(w.error_failed_hint_active(2));
        assert!(!w.error_failed_hint_active(1));
        // A's stale URL still cannot impersonate B's error page.
        assert_eq!(w.note_started(url_a.as_str()), None);
        assert!(!w.error_page_visible);
        assert_eq!(w.hint, LoadHint::ErrorPageFailed { generation: 2 });
    }

    #[test]
    fn stale_slow_and_retry_title_rechecks_require_the_current_pending_generation() {
        let t = base();
        // Visible-page slow navigation: the background poll queued the slow
        // hint; a new navigation starts before the main-thread closure runs.
        // Starting a navigation does not clear the old hint, so a hint-only
        // re-check would wrongly apply the stale title.
        let mut w = LoadWatch::default();
        w.note_navigation(APP, t);
        w.note_started(APP);
        w.note_navigation(OAUTH, at(t, 1_000));
        assert_eq!(
            w.poll(at(t, 1_000 + budget_ms())),
            WatchAction::SlowNavigation {
                generation: 2,
                url: OAUTH.to_string()
            }
        );
        w.note_navigation(APP2, at(t, 1_000 + budget_ms() + 10));
        assert!(
            matches!(w.hint, LoadHint::Slow { generation: 2, .. }),
            "old hint remains stored, so only the pending-generation check rejects it"
        );
        assert!(!w.slow_hint_active(2), "stale slow title must not apply");
        let newer = w.generation;
        assert_eq!(
            w.poll(at(t, 1_000 + budget_ms() + 10 + budget_ms())),
            WatchAction::SlowNavigation {
                generation: newer,
                url: APP2.to_string()
            }
        );
        assert!(w.slow_hint_active(newer));
        assert!(!w.slow_hint_active(2));

        // A commit clears the pending navigation, so the queued title is stale.
        let mut w2 = LoadWatch::default();
        w2.note_navigation(APP, t);
        w2.note_started(APP);
        w2.note_navigation(OAUTH, at(t, 1_000));
        assert_eq!(
            w2.poll(at(t, 1_000 + budget_ms())),
            WatchAction::SlowNavigation {
                generation: 2,
                url: OAUTH.to_string()
            }
        );
        assert_eq!(w2.note_started(OAUTH), Some(TITLE_NORMAL));
        assert!(!w2.slow_hint_active(2));

        // Retry from the visible error page: the slow hint was queued for the
        // old retry generation; another retry starts before the closure runs.
        let mut w3 = LoadWatch::default();
        w3.note_navigation(APP, t);
        assert_eq!(w3.poll(at(t, budget_ms())), blank_timeout(1, APP));
        let err = error_url(1);
        assert!(w3.confirm_error(1, at(t, budget_ms()), err.as_str().to_string()));
        assert_eq!(w3.note_started(err.as_str()), Some(TITLE_ERROR));
        w3.note_navigation(APP, at(t, 100_000));
        let g = w3.generation;
        assert_eq!(
            w3.poll(at(t, 100_000 + budget_ms())),
            WatchAction::RetryStillPending {
                generation: g,
                url: APP.to_string()
            }
        );
        w3.note_navigation(APP, at(t, 100_000 + budget_ms() + 10));
        assert!(
            matches!(w3.hint, LoadHint::ErrorRetrySlow { generation: old, .. } if old == g),
            "old retry hint remains stored"
        );
        assert!(!w3.retry_slow_hint_active(g), "stale retry title must not apply");
        let newer = w3.generation;
        assert_eq!(
            w3.poll(at(t, 100_000 + budget_ms() + 10 + budget_ms())),
            WatchAction::RetryStillPending {
                generation: newer,
                url: APP.to_string()
            }
        );
        assert!(w3.retry_slow_hint_active(newer));
        assert!(!w3.retry_slow_hint_active(g));
    }

    #[test]
    fn queued_error_page_failed_title_requires_the_current_generation_and_failed_state() {
        let t = base();
        // Positive control: while the window is still in the failed state, the
        // queued failure title applies.
        let (mut w, _, give_up) = poll_error_page_failure(t);
        assert!(w.error_failed_hint_active(1));

        // A new navigation starts before the queued main-thread closure runs.
        // The old failure hint stays stored (like slow/retry hints), so only
        // the generation/state re-check can reject it.
        let new_nav = give_up + Duration::from_millis(10);
        w.note_navigation(APP2, new_nav);
        assert_eq!(w.hint, LoadHint::ErrorPageFailed { generation: 1 });
        assert_eq!(
            w.pending.as_ref().map(|p| (p.generation, p.kind)),
            Some((2, PendingKind::Blank))
        );
        assert!(!w.error_failed_hint_active(1), "stale failure title must not apply");
        assert!(!w.error_failed_hint_active(2));

        // A late real error-page commit also makes the queued failure title
        // stale, even without a new navigation.
        let (mut w2, err2, _) = poll_error_page_failure(t);
        assert_eq!(w2.note_started(err2.as_str()), Some(TITLE_ERROR));
        assert!(w2.error_page_visible);
        assert_eq!(w2.hint, LoadHint::ErrorPageLoading);
        assert!(!w2.error_failed_hint_active(1));

        // So does a normal page commit.
        let (mut w3, _, _) = poll_error_page_failure(t);
        assert_eq!(w3.note_started(APP), Some(TITLE_NORMAL));
        assert_eq!(w3.visible.as_deref(), Some(APP));
        assert_eq!(w3.hint, LoadHint::None);
        assert!(!w3.error_failed_hint_active(1));

        // If a newer generation fails on its own, only its own generation is
        // current; the old queued action (generation 1) stays stale.
        let (mut w4, _, _) = poll_error_page_failure(t);
        let t2 = t + Duration::from_secs(100);
        w4.note_navigation(APP2, t2);
        assert_eq!(w4.poll(at(t2, budget_ms())), blank_timeout(2, APP2));
        let err2 = error_url(2);
        assert!(w4.confirm_error(2, at(t2, budget_ms()), err2.as_str().to_string()));
        assert_eq!(
            w4.note_error_page_result(2, true, at(t2, budget_ms())),
            Some(TITLE_ERROR)
        );
        let retry2 = at(t2, budget_ms() + retry_ms());
        assert_eq!(
            w4.poll(retry2),
            WatchAction::RetryErrorPage {
                generation: 2,
                url: err2.as_str().to_string()
            }
        );
        assert!(w4.take_error_page(&err2));
        assert_eq!(w4.note_error_page_result(2, true, retry2), Some(TITLE_ERROR));
        assert_eq!(
            w4.poll(at(t2, budget_ms() + 2 * retry_ms())),
            WatchAction::ErrorPageFailed { generation: 2 }
        );
        assert!(!w4.error_failed_hint_active(1));
        assert!(w4.error_failed_hint_active(2));
    }
}
