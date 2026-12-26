# dsh-gitgit

A DeepSeek Harness plugin that puts [gitgit](https://gitgit.songsong.win) one click away: browse beside your chat in DSH's sidebar by default, or deliberately switch to a focused main view.

English | [简体中文](README.zh-CN.md)

## What it adds

- **Session top-bar button** — a serif `gitgit` text button at the right of the conversation header.
- **Left sidebar footer entry** — a git-icon `gitgit` row above Settings (optional).
- **Sidebar navigation entry** — a git-icon `gitgit` item in the left sidebar navigation that opens the immersive main view (optional).
- **Keyboard shortcut** — default ⌘⇧G on macOS desktop and Ctrl+Shift+G on Windows / Linux desktop. The plugin page has **Change shortcut** to record a new combination and **Reset shortcut** to restore the default; DSH's own shortcut settings also work (optional).
- **Three launch modes** — all in the **Plugins → gitgit** configuration block:
  - **Sidebar (default)** opens gitgit in a DSH-native gitgit right-sidebar tab (no browser address bar) beside the current conversation. Drag to resize, split, or use the panel's fullscreen control. It is meant for taking a break during development without replacing the chat.
  - **Main view** opens gitgit in DSH main and replaces the chat view for a focused scroll. **Open in main view** in the plugin page does the same on demand without changing the default, and clicking the left-sidebar `gitgit` navigation item always opens the main view.
  - **Browser** opens gitgit in the system default browser for a separate window or browser environment. Quick-entry buttons follow this choice.
- **Plugin settings page** — **Plugins → gitgit** owns the four entry switches, launch mode, shortcut recorder, network route (Auto / Domestic relay / Global direct), **Open gitgit now**, **Restore defaults**, and the **Version and updates** card. New DSH releases keep plugin configuration on the plugin's own page instead of adding an entry to system Settings. Card titles are real headings; buttons and switches use ≥44 px targets on touch and DSH Go surfaces, respect `env(safe-area-inset-bottom)`, show a visible focus ring and disable transitions under `prefers-reduced-motion`.
- **gitgit_search tool** — lets the agent search GitHub repositories through gitgit's server-side `/api/gh` endpoint. gitgit applies its own search filtering there, so the plugin neither copies nor bypasses that list.
- **Updates (plugin-scheduled, DSH official bridge first, optional official-only source)** — by default the update source is **Plugin auto (`self`)**. On DSH 0.2.2-rc.1+ a registry install that the host can manage is updated through DSH's own engine: about 30 seconds after startup (then every 6 hours, with 15-minute failure retries) gitgit calls the shared kit's `autoUpdateThroughDshHost` → host `listVersions` / `updateBundle`. pnpm keeps the profile and lockfile in sync, and gitgit never downloads, unpacks or writes package files itself; the settings card is read-only status with no local install or rollback buttons. You can switch the update source to **DSH official (`official`)**, which stops this plugin's automatic schedule and leaves only the source switch plus instructions to update manually on DSH's **Plugins** page; switching back to Plugin auto wakes the scheduler again. Fixed-commit Git installs are read-only (DSH has no Git version list; the plugin does not grab writes). Installs the host cannot manage (GitHub branches, older DSH, unmanaged copies) use the shared `dsh-plugin-update-kit` v0.4.0 self-update engine, guarded by the **install-owner** gate: a profile spec that pins the source, exact version or a non-`latest` dist-tag is refused without downloading a tarball or writing files, and the settings page explains why instead of offering a dead install button. A registry spec with a temporarily failing host probe waits and retries rather than falling back to self-writes. `link:` and source-checkout installs are never rewritten.

The native sidebar tab and main view load the live `gitgit.songsong.win` site; no static copy is bundled. On a main-view load error it offers a retry through the `gitgit.pages.dev` mirror or a real link to open the site. Without a DSH Desktop browser bridge (DSH Go, the Web profile, source preview) quick entries stay inside DSH and open a localized main-panel explanation with a working **Open in browser** link instead of calling `window.open` or `alert`; there is no dead mirror button and no raw English bridge error.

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

1. Click the session top-bar `gitgit` button, the sidebar footer entry, or use the shortcut. By default gitgit opens in the DSH-native gitgit right-sidebar tab while the current conversation stays in place. Drag the divider to resize; the panel controls handle fullscreen and splitting. Narrow windows use DSH's automatic fullscreen presentation. If the right sidebar cannot open, the entry falls back to the main panel; on surfaces with no bridge (DSH Go / Web) that panel shows the localized explanation and browser link described above.
2. To replace the chat view, choose **Main view** as the launch mode, click **Open in main view**, or click the `gitgit` item in the left sidebar navigation.
3. To use a standalone browser, choose **Browser** as the launch mode, or use the **Open in browser** link on the fallback page.
4. To change the shortcut, click **Change shortcut** in the configuration block and press a combination containing Ctrl, Command, or Alt (F1–F24 also work). It saves immediately for this device; **Reset shortcut** restores the default.
5. If the main view cannot load, use **Retry via mirror** (`gitgit.pages.dev`) or **Open in browser**. The route selector lives in the same configuration block.

### Agent tool

`gitgit_search` accepts `query` and an optional `limit` (1–12, default 6). It calls
`https://gitgit.songsong.win/api/gh` with gitgit's normal fetch header and returns
`full_name`, `url`, `stars`, `description`, `language`, `topics` and `updated_at` for
each result. If the site returns no items, the tool reports zero matches.

## Automated release and updates (plugin-scheduled, official bridge first)

- A push to `main` touching `dsh-plugin/**` runs `.github/workflows/publish-dsh-plugin.yml`: it runs the update tests, chooses the next version (`package.json` is used when it is newer than npm's `latest`; otherwise the patch number is bumped — manual `workflow_dispatch` can choose patch / minor / major, or `verify_only` to test without publishing), commits the new `package.json` version and `client.js` constant back, publishes `dsh-gitgit` through npm Trusted Publishing (OIDC, no long-lived token) and tags `dsh-gitgit-v<version>`. The version commit carries `[skip ci]`, so it cannot trigger a loop.
- One-time npm prerequisite: the package owner configures GitHub Actions under `dsh-gitgit` → Settings → Trusted Publisher on npmjs.com with repository `songoao25/gitgit`, workflow `publish-dsh-plugin.yml`, empty environment, and `npm publish` allowed (CLI equivalent: `npm trust github dsh-gitgit --file publish-dsh-plugin.yml --repo songoao25/gitgit --allow-publish`).
- **Default source `self` — host auto-update cycle:** about 30 seconds after startup, then periodically (default 6 hours; failed attempts retry after 15 minutes), gitgit resolves the host update route. For a registry install the host can manage, it calls `autoUpdateThroughDshHost`: it asks for the host's compatible version list and, when a newer compatible version exists, calls the host's `updateBundle` to install it. Dependencies, compatibility checks, cancellation and failure recovery stay with the host; profile/lockfile stay in sync through pnpm, and gitgit downloads or writes no package files itself. The outcome is recorded in `DSH_GITGIT_DATA_DIR/host-auto-update.json` and `update-log.jsonl` (`backend: 'host'` entries). Visiting the gitgit settings page during this launch defers an automatic install to a check-only cycle; `DSH_GITGIT_SELF_UPDATE=off` disables the whole update schedule. The settings card is read-only status in this mode: no local install or rollback buttons.
- **Official source `official`:** select it in the settings card (only accepted when DSH manages the install). The plugin stops automatic checks/installs; the card keeps only the source switch and a note to check/update manually on DSH's **Plugins** page. Switching back to `self` clears the page-visit deferral and wakes the scheduler. In `official` mode `checkUpdate` / `installUpdate` / `rollbackUpdate` do not run local actions.
- **Fixed-commit Git and local installs:** a pinned-commit Git install is marked `hostManagedGit`; DSH has no Git version list, so gitgit shows a read-only notice and never calls `updateBundle` or writes files. `link:` / source checkouts and official bundles are never rewritten.
- **Fallback path and install-owner gate:** only when the route is `self` does gitgit run the shared `dsh-plugin-update-kit` v0.4.0 self-update engine (check, confirmed install, auto/manual mode, rollback and releasing a held version). Before any tarball download it reads the profile manifest that declares `dsh-gitgit`: pinned sources (GitHub/`git+`/`git:`/`link:`/`file:` etc.), exact versions and non-`latest` dist-tags are refused with `managed-by-package-manager` and no package files are touched. The card shows an install-owner explanation and hides local install/rollback when the gate blocks it. A registry spec whose host probe fails temporarily shows a waiting state and retries instead of self-writing. See [docs/UPDATE-KIT.md](docs/UPDATE-KIT.md).

## Verification and development

- Real-host record and unverified limits: [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md) (Chinese).
- `index.js` — Host half: `gitgit_search`, update-source policy, host route probing, official-bridge scheduling, self-update fallback scheduling and the `/_dsh/dsh-gitgit` RPC routes.
- `lib/update-kit.js` — vendored `dsh-plugin-update-kit` v0.4.0 shared engine (host route, SemVer, tar safety, locks and recovery, install-owner gate, fallback self-updater).
- `lib/self-update.js`, `lib/version.js` — gitgit's thin adapter (whitelist, package name, env variable names, owner helpers) and package identity.
- `client.js` — Client half: entries, launch modes, sidebar/main pages, plugin settings block (source switch, read-only host status, install-owner explanation), shortcut recorder, Go/no-bridge fallback and 8-language copy.
- `tests/dsh-plugin-self-update.mjs` in the repository root covers host routes, official-bridge and source-switch behavior, no-write isolation, install-owner gate, logs/failures, the fallback engine and package whitelist; `tests/dsh-plugin.mjs` covers the manifest, assets, entries, Go fallback, touch/Go layout, localization and docs wiring.

## Limits

- Entry switches, launch mode, source preference and shortcut preferences are stored per device (localStorage / update-state.json / DSH's per-device shortcut store); they do not sync across devices.
- Main view relies on DSH Desktop's browser bridge. Without it (DSH Go, Web profile, source preview) entries fall back to a localized main-panel page with a browser link; they do not open a native webview there. The site also sends `frame-ancestors 'none'`, so an iframe embed is not an option.
- Sidebar resize, split, and fullscreen are provided by DSH's right sidebar; cookie storage in its built-in browser follows DSH's own browser documentation.
- Shortcuts use DSH's native shortcut service. macOS / Windows Desktop record and dispatch through the native layer; accepted combinations on the web depend on the browser.
- Search availability and rate limiting are governed by gitgit's server-side endpoint.
- Official updates are owned by the DSH plugin manager, including dependency installation, compatibility checks, cancellation and failure recovery. gitgit only schedules the official bridge for host-managed registry installs and yields Git installs to the official page.
- The self-update fallback runs only when the package is a real directory under the profile's `node_modules` and the host does not manage the install. Its install-owner gate refuses pinned specs; `link:` and local-directory installs are never rewritten. Upgrade those with `git pull` or the original install command.
- Neither host updates nor fallback replacement change the code already loaded in memory: restart DSH to load the new version. Publishing a newer version to npm is required for official updates to see anything.

## Development

- `lib/update-kit.js` — vendored copy of the shared `dsh-plugin-update-kit` v0.4.0 source; sync only after running the upstream tests.
- `lib/self-update.js`, `lib/version.js` — gitgit whitelist/env adapter/owner exports and package identity.
- `.github/workflows/publish-dsh-plugin.yml` — tests, version commit, Trusted Publishing and tags.
- `tests/dsh-plugin-self-update.mjs` — host routes, official-bridge/source-switch behavior, no-write isolation, install-owner gate, logs/failures, fallback updates, localized copy and package-whitelist checks.

Licensed under [MITNC-1.0](LICENSE) (MIT + No Claude): MIT-style terms for everyone except Anthropic, PBC and its affiliates.
