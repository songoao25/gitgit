# dsh-gitgit

A DeepSeek Harness plugin that puts [gitgit](https://gitgit.songsong.win) one click away: browse beside your chat in DSH's sidebar by default, or deliberately switch to a focused main view.

English | [简体中文](README.zh-CN.md)

## What it adds

- **Session top-bar button** — a serif `gitgit` text button at the right of the conversation header.
- **Left sidebar footer entry** — a git-icon `gitgit` row above Settings (optional).
- **Sidebar navigation entry** — a git-icon `gitgit` item in the left sidebar navigation that opens the immersive main view (optional).
- **Keyboard shortcut** — default ⌘⇧G on macOS desktop and Ctrl+Shift+G on Windows / Linux desktop. The plugin page has **Change shortcut** to record a new combination and **Reset shortcut** to restore the default; DSH's own shortcut settings also work (optional).
- **Three opening positions** — all in the **Plugins → gitgit** configuration block:
  - **Right sidebar (default)** opens gitgit in a DSH-native gitgit right-sidebar tab (no browser address bar) beside the current conversation. Drag to resize, split, or use the panel's fullscreen control. It is meant for taking a break during development without replacing the chat.
  - **Main panel** opens gitgit in DSH main and replaces the chat view for a focused scroll. Clicking the left-sidebar `gitgit` navigation item always opens the main panel.
  - **System browser** opens gitgit in the system default browser for a separate window or browser environment.
- **Plugin settings page** — **Plugins → gitgit** owns the four entry switches (Conversation top bar, Left sidebar footer, Left sidebar navigation, Keyboard shortcut), the opening position (Right sidebar / Main panel / System browser), shortcut recorder, network route (Auto / Domestic relay / Global direct), **Open gitgit**, and **Restore defaults**. New DSH releases keep plugin configuration on the plugin's own page instead of adding an entry to system Settings.
- **gitgit_search tool** — lets the agent search GitHub repositories through gitgit's server-side `/api/gh` endpoint. gitgit applies its own search filtering there, so the plugin neither copies nor bypasses that list.

The native sidebar tab and main view load the live `gitgit.songsong.win` site; no static copy is bundled. On a main-view load error it offers a retry through the `gitgit.pages.dev` mirror or opening a browser. If the right sidebar cannot be opened, Sidebar launch falls back to the system browser.

## Screenshots

**Plugin settings — Plugins → gitgit.** The full settings block: opening position, the four entry points, keyboard shortcut, network route and restore defaults.

![gitgit plugin settings page](docs/screenshots/11-plugin-settings.png)

**Plugin detail page.** The full page: the DSH-window illustration bundled with the plugin, the settings block, included components and source info.

![gitgit plugin detail page](docs/screenshots/12-plugin-page-full.png)

**Bundled illustration — docs/preview.png.** The plugin's original DSH-window screenshot, with all entry points visible and private sidebar names mosaicked.

![gitgit plugin detail illustration](docs/preview.png)

**Main panel.** The live gitgit feed opened in DSH's main panel.

![gitgit feed in DSH's main panel](docs/screenshots/10-native-sidebar-open.png)

## Install

Requires DeepSeek Harness 0.3.0-rc.4 or a compatible 0.3.x release (this release was verified on 0.3.0-rc.5).

Install into a profile from npm:

```sh
dsh plugin --profile <profile> add dsh-gitgit
```

You can also add the local `dsh-plugin` directory from DSH's Plugins page, or install a tarball:

```sh
cd dsh-plugin
npm pack                         # produces dsh-gitgit-<version>.tgz
dsh plugin --profile <profile> add ./dsh-gitgit-<version>.tgz
```

The package uses the standard DSH bundle layout: `cordis.patch.yml` inserts the Host row and `dsh.client` loads `client.js`. Locale files, `icon.svg` (the git app icon from `site/favicon.svg`) and `docs/DETAIL*.md` feed the Plugins page. The configuration block renders through `plugins.bundle.config` (key `dsh-gitgit`). The detail illustration is a real DSH-window screenshot, proportionally scaled and centered, with private sidebar names mosaicked.

## Use

1. Click the session top-bar `gitgit` button, the sidebar footer entry, or use the shortcut. By default gitgit opens in the DSH-native gitgit right-sidebar tab while the current conversation stays in place. Drag the divider to resize; the panel controls handle fullscreen and splitting. Narrow windows use DSH's automatic fullscreen presentation.
2. To replace the chat view, choose **Main view** as the launch mode, click **Open in main view**, or click the `gitgit` item in the left sidebar navigation.
3. To use a standalone browser, choose **Browser** as the launch mode.
4. To change the shortcut, click **Change shortcut** in the configuration block and press a combination containing Ctrl, Command, or Alt (F1–F24 also work). It saves immediately for this device; **Reset shortcut** restores the default.
5. If the main view cannot load, use **Retry via mirror** (`gitgit.pages.dev`) or **Open in browser**. The route selector lives in the same configuration block.

### Agent tool

`gitgit_search` accepts `query` and an optional `limit` (1–12, default 6). It calls
`https://gitgit.songsong.win/api/gh` with gitgit's normal fetch header and returns
`full_name`, `url`, `stars`, `description`, `language`, `topics` and `updated_at` for
each result. If the site returns no items, the tool reports zero matches.

## Verification and development

- Real-host record and unverified limits: [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md) (Chinese).
- `index.js` — Host half: `gitgit_search`.
- `client.js` — Client half: entries, launch modes, sidebar/main pages, plugin settings block, shortcut recorder.
- `tests/dsh-plugin.mjs` in the repository root runs offline contract checks for the manifest, locale, icon, preview dimensions, launch modes, shortcut recording and host tool.

## Limits

- Entry switches, launch mode, and shortcut preferences are stored on this device (localStorage / DSH's per-device shortcut store); they do not sync across devices.
- Main view relies on DSH Desktop's browser bridge; on a web surface use the default Sidebar launch or Browser launch.
- Sidebar resize, split, and fullscreen are provided by DSH's right sidebar; cookie storage in its built-in browser follows DSH's own browser documentation.
- Shortcuts use DSH's native shortcut service. macOS / Windows Desktop record and dispatch through the native layer; accepted combinations on the web depend on the browser.
- Search availability and rate limiting are governed by gitgit's server-side endpoint.

## Development

- `index.js` — Host half: `gitgit_search`.
- `client.js` — Client half: four entry points, plugin-page configuration block, shortcut.
- `tests/dsh-plugin.mjs` in the repository root runs offline checks for the manifest, localisation, icon and search tool.

Licensed under [MITNC-1.0](LICENSE) (MIT + No Claude): MIT-style terms for everyone except Anthropic, PBC and its affiliates.
