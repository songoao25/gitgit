# gitgit desktop

Tauri 2 shell: Rust native host, system WebView, the same web
app from `site/`. Small binary, low memory, one codebase for
macOS and Windows.

Auto update: signed updater artifacts, checked on launch,
endpoint `https://gitgit.songsong.win/download/desktop/latest.json`.
The signing private key stays in CI secrets, never in the repo.

Builds run locally, not on GitHub Actions. macOS builds on the
maintainer Mac; Windows builds cross-compile or on a Windows
machine. Updater artifacts are signed locally and uploaded to
the site download folder.
