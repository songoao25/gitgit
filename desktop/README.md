# gitgit desktop

Tauri 2 shell: Rust native host + system WebView. The window loads
https://gitgit.songsong.win directly so relative /api calls, the
__Host- session cookie and the GitHub OAuth round-trip run under the
real site origin. Own origins and GitHub login pages stay in the
window; other links open in the system browser. One codebase for
macOS and Windows.

Auto update: signed updater artifacts, checked on launch,
endpoint `https://gitgit.songsong.win/download/desktop/latest.json`.
The signing private key stays outside the repo, never in it.

Builds run locally, not on GitHub Actions. See `BASELINE.md` for the
build commands, the signing / update limits and what has actually
been verified (macOS) vs. not (Windows, signed update).

    cd desktop/src-tauri
    cargo build          # debug binary
    cargo tauri build    # .app + .dmg (needs tauri-cli 2)
