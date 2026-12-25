use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder};

const HOME: &str = "https://gitgit.songsong.win/";

/// The web app's own origins stay in this webview: relative /api calls,
/// the OAuth state cookie and the session cookie all need the real site
/// origin, which a bundled tauri:// page cannot provide.
fn is_app_url(url: &Url) -> bool {
    url.scheme() == "https"
        && matches!(url.host_str(), Some("gitgit.songsong.win") | Some("gitgit.pages.dev"))
}

/// GitHub's login pages stay in-window so the OAuth redirect returns to
/// the site and sets its session cookie in this same webview.
fn is_github_auth(url: &Url) -> bool {
    url.scheme() == "https" && url.host_str() == Some("github.com") && {
        let path = url.path();
        path.starts_with("/login") || path.starts_with("/session")
    }
}

fn allowed_in_app(url: &Url) -> bool {
    is_app_url(url) || is_github_auth(url)
}

fn open_external(handle: &AppHandle, url: &Url) {
    use tauri_plugin_opener::OpenerExt;
    eprintln!("gitgit: open external {url}");
    let _ = handle.opener().open_url(url.as_str(), None::<&str>);
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let handle = app.handle().clone();
            let nav_handle = handle.clone();
            let new_window_handle = handle.clone();
            let builder = WebviewWindowBuilder::new(
                app,
                "main",
                WebviewUrl::External(HOME.parse().expect("valid home url")),
            )
            .title("gitgit")
            .inner_size(1280.0, 860.0)
            .min_inner_size(380.0, 600.0)
            .on_navigation(move |url| {
                if allowed_in_app(url) {
                    return true;
                }
                open_external(&nav_handle, url);
                false
            })
            .on_new_window(move |url, _features| {
                if allowed_in_app(&url) {
                    if let Some(main) = new_window_handle.get_webview_window("main") {
                        let _ = main.navigate(url);
                    }
                } else {
                    open_external(&new_window_handle, &url);
                }
                NewWindowResponse::Deny
            });
            builder.build()?;

            let update_handle = handle.clone();
            tauri::async_runtime::spawn(async move {
                use tauri_plugin_updater::UpdaterExt;
                match update_handle.updater() {
                    Ok(updater) => match updater.check().await {
                        Ok(Some(update)) => {
                            if update
                                .download_and_install(|_, _| {}, || {})
                                .await
                                .is_ok()
                            {
                                update_handle.restart();
                            }
                        }
                        Ok(None) => {}
                        Err(e) => eprintln!("gitgit: update check failed: {e}"),
                    },
                    Err(e) => eprintln!("gitgit: updater unavailable: {e}"),
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("gitgit desktop failed to start");
}