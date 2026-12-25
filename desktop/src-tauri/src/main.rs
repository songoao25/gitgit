mod policy;

use policy::{navigation_allowed, new_window_route, NewWindowRoute, Policy};
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder};

/// Trusted script added to every page load. A trusted click on an external
/// http(s) link without target=_blank becomes window.open(); on_new_window
/// then checks navigator.userActivation before the system browser is used.
/// Automatic redirects never reach the opener.
const LINK_BRIDGE_SCRIPT: &str = r#"(function () {
  if (window.__gitgitDesktopLinkBridge) return;
  window.__gitgitDesktopLinkBridge = true;
  document.addEventListener("click", function (e) {
    if (!e.isTrusted) return;
    window.__gitgitTrustedClickAt = Date.now();
    if (e.defaultPrevented) return;
    var t = e.target;
    while (t && t.nodeType !== 1) t = t.parentNode;
    var a = t && t.closest ? t.closest("a[href]") : null;
    if (!a) return;
    if (a.target === "_blank") return;
    var u;
    try { u = new URL(a.href, location.href); } catch (_) { return; }
    if (u.protocol !== "http:" && u.protocol !== "https:") return;
    if (u.origin === location.origin) return;
    e.preventDefault();
    window.open(u.href, "_blank", "noopener");
  }, true);
})();"#;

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
            let nav_policy = policy.clone();
            let new_window_policy = policy.clone();
            let home = policy.home().clone();

            let builder = WebviewWindowBuilder::new(app, "main", WebviewUrl::External(home))
                .title("gitgit")
                .inner_size(1280.0, 860.0)
                .min_inner_size(380.0, 600.0)
                .initialization_script(LINK_BRIDGE_SCRIPT)
                .on_navigation(move |url| {
                    let ok = navigation_allowed(url, &nav_policy);
                    if !ok {
                        eprintln!("gitgit: blocked navigation to {}", safe_target(url));
                    }
                    ok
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
                                let _ = main.eval_with_callback(
                                    "((window.__gitgitTrustedClickAt||0) > 0 && Date.now() - window.__gitgitTrustedClickAt < 1500)",
                                    move |res| {
                                        if res.trim() == "true" {
                                            open_external(&h, &u);
                                        } else {
                                            eprintln!(
                                                "gitgit: blocked automatic window.open to {}",
                                                safe_target(&u)
                                            );
                                        }
                                    },
                                );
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
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("gitgit desktop failed to start");
}