# dsh-gitgit

A DeepSeek Harness plugin that makes [gitgit](https://gitgit.songsong.win) one click away while you develop.

English | [简体中文](README.zh-CN.md)

## What it adds

- **Session top-bar button** — appears in the conversation header's action row.
- **Sidebar entry** — sits above Settings at the bottom of the left sidebar.
- **Keyboard shortcut** — ⌘⇧⌥G on macOS Desktop, Ctrl+Shift+Alt+G on Windows / Linux Desktop. Rebind it in Settings → Keyboard shortcuts.
- **Settings → gitgit** — switch the top-bar button, sidebar entry and shortcut on or off independently. Preferences are stored on this device (browser localStorage). "Restore defaults" turns all three back on.
- **gitgit_search tool** — lets the agent search GitHub repositories through gitgit's server-side /api/gh endpoint. gitgit applies its own search filtering there, so the plugin does not carry or bypass that list.

On Desktop, the entries open gitgit in a tab of DSH's built-in right-sidebar browser (the same browser DSH uses for in-app web links). If that browser is not available, the URL opens in a new browser tab.

## Install

Requirements: DeepSeek Harness 0.3.0-rc.4 or a compatible 0.3.x release.

From this checkout:

```sh
# In DSH Plugin Manager, add the local plugin directory dsh-plugin.
# The plugin_manager tool accepts the same operation:
#   install_bundle target: /absolute/path/to/gitgit/dsh-plugin
```

Or build a distributable archive:

```sh
cd dsh-plugin
npm pack                # produces dsh-gitgit-0.1.0.tgz
```

The package uses the standard DSH bundle layout: `cordis.patch.yml` inserts the Host row, `dsh.client` loads `client.js`, and `locale/*.json`, `icon.svg` and `docs/DETAIL*.md` feed the Plugin Manager display.

## Use

1. Open any session and click the gitgit button in the top bar, or the gitgit row above Settings in the left sidebar.
2. Or press ⌘⇧⌥G (macOS) / Ctrl+Shift+Alt+G (Windows, Linux) on Desktop.
3. gitgit opens in the right-sidebar browser. The URL bar and toolbar are DSH's normal browser controls.
4. Change the entry points under **Settings → gitgit**.

The plugin does not modify the gitgit site. On a Web surface without the built-in browser, an entry opens gitgit in a new tab.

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
- [Settings → gitgit](docs/screenshots/06-settings-gitgit.png)
- [Plugin detail page in Plugin Manager](docs/screenshots/07-plugin-detail.png)
- [Settings at 760×800](docs/screenshots/08-settings-narrow-760x800.png)

See [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md) for the real-host verification record (Chinese).

## Limits

- Preferences are per browser/device; they are not synced by DSH.
- The Desktop shortcut is handled by DSH's native keyboard layer.
- The built-in browser has its own cookie storage limits (DSH's browser documentation applies).
- Search availability and rate limiting are governed by gitgit's server-side endpoint.

## Development

- `index.js` — Host half: `gitgit_search`.
- `client.js` — Client half: three entry points, Settings section, shortcut.
- `tests/` in the repository root has `dsh-plugin.mjs`, which checks the manifest, localisation, icon and the search tool without network access.

MITNC-1.0 — the same license as the gitgit repository. See the repository LICENSE.
