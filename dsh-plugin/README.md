# dsh-gitgit

A DeepSeek Harness plugin that makes [gitgit](https://gitgit.songsong.win) one click away while you develop.

English | [简体中文](README.zh-CN.md)

## What it adds

- **Session top-bar button** — a serif `gitgit` text button in the conversation header.
- **Left sidebar footer entry** — a gitgit row above Settings, with the v230 git-app icon (same as site/favicon.svg).
- **Sidebar page / native feed** — the `gitgit` item in the left sidebar navigation opens a native gitgit feed in DSH's main area: one repo per screen, channel chips, search, ↑↓ paging, install command, expandable summary and a `?repo=` web deep link.
- **Keyboard shortcut** — ⌘⇧⌥G on macOS Desktop, Ctrl+Shift+Alt+G on Windows / Linux Desktop. Rebind it in Settings → General → shortcut settings.
- **Plugin-page switches** — the "快捷入口" block on the Plugins → gitgit quick access page switches all four entry points independently. Changes apply immediately and live in localStorage on this device. Restore defaults turns all four back on.
- **Opening follows DSH itself** — there is no second preference. DSH's General → Open chat links in drives it: In-App Sidebar opens gitgit in DSH's right-sidebar browser beside your conversation; Default Browser opens the system browser.
- **gitgit_search tool** — lets the agent search GitHub repositories through gitgit's server-side /api/gh endpoint. gitgit applies its own search filtering there, so the plugin does not carry or bypass that list.

The native feed fetches `https://gitgit.songsong.win/feed.json` once per mount (`no-store` + timestamp, 20 s timeout) — no polling, no timers; Refresh fetches it again. Other entry points still ask DSH's built-in browser to load the live [gitgit.songsong.win](https://gitgit.songsong.win). Nothing is copied or bundled as a static site.

## Install

Requirements: DeepSeek Harness 0.3.0-rc.4 or a compatible 0.3.x release.

From this checkout, add the local plugin directory `dsh-plugin` in the DSH Plugins page. The equivalent tool call is `plugin_manager install_bundle` with the directory's absolute path as target.

Or build a distributable archive:

```sh
cd dsh-plugin
npm pack                # produces dsh-gitgit-0.1.0.tgz
```

The package uses the standard DSH bundle layout: `cordis.patch.yml` inserts the Host row, `dsh.client` loads `client.js`, and `locale/*.json`, `icon.svg` (the v230 git squircle from site/favicon.svg), and `docs/DETAIL*.md` feed the Plugin Manager display. Configuration is rendered in the plugin page's `plugins.bundle.config` slot.

## Use

1. The top-bar and sidebar-footer gitgit entries open the gitgit site in the right-sidebar browser. The gitgit item in the left sidebar navigation opens the native feed in DSH's main area.
2. Native feed: channel chips, search across repo/description/topics, Previous/Next buttons or ↑↓ keys, an expandable summary, a copyable install command and a "View on gitgit web" deep link (`?repo=`).
3. On Desktop press ⌘⇧⌥G (macOS) / Ctrl+Shift+Alt+G (Windows, Linux).
4. Switch entries on the Plugins → gitgit quick access page. To change where links open, use DSH's own Open chat links in setting.

On a Web surface without the built-in browser, an entry falls back to a new tab.

### Agent tool

`gitgit_search` accepts `query` and an optional `limit` (1–12, default 6). It calls
`https://gitgit.songsong.win/api/gh` with gitgit's normal fetch header and returns
`full_name`, `url`, `stars`, `description`, `language`, `topics` and `updated_at` for
each result. If the site returns no items, the tool reports zero matches.

## Screenshots

- [Wide 1280×820](docs/screenshots/01-wide-1280x820.png)
- [Medium 1024×768](docs/screenshots/02-medium-1024x768.png)
- [Narrow 760×800: top bar](docs/screenshots/03-narrow-760x800-topbar.png)
- [Narrow 760×800: sidebar drawer](docs/screenshots/04-narrow-760x800-sidebar-drawer.png)
- [Narrow 760×800: gitgit fullscreen](docs/screenshots/05-narrow-760x800-gitgit-fullscreen.png)
- [Plugin-page configuration block](docs/screenshots/06-plugin-config.png)
- [Plugin detail page in the Plugins page](docs/screenshots/07-plugin-detail.png)
- [Plugin configuration at 760×800](docs/screenshots/08-plugin-config-760x800.png)
- [Sidebar page: native gitgit feed](docs/screenshots/09-sidebar-page.png)

See [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md) for the real-host verification record (Chinese).

## Limits

- Entry switches are per browser/device; they are not synced by DSH. The link-opening choice reuses DSH's own global setting.
- The Desktop shortcut is handled by DSH's native keyboard layer.
- The built-in browser has its own cookie storage limits (DSH's browser documentation applies).
- Search availability and rate limiting are governed by gitgit's server-side endpoint.

## Development

- `index.js` — Host half: `gitgit_search`.
- `client.js` — Client half: four entry points, plugin-page configuration block, shortcut.
- `tests/dsh-plugin.mjs` in the repository root runs offline checks for the manifest, localisation, icon and search tool.

Licensed under [MITNC-1.0](LICENSE) (MIT + No Claude): MIT-style terms for everyone except Anthropic, PBC and its affiliates.
