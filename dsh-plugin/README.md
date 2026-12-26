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
  - **Browser** opens gitgit in the system default browser for a separate window or browser environment.
- **Plugin settings page** — **Plugins → gitgit** owns the four entry switches, launch mode, shortcut recorder, network route (Auto / Domestic relay / Global direct), **Open gitgit now**, **Open in main view**, and **Restore defaults**. New DSH releases keep plugin configuration on the plugin's own page instead of adding an entry to system Settings.
- **gitgit_search tool** — lets the agent search GitHub repositories through gitgit's server-side `/api/gh` endpoint. gitgit applies its own search filtering there, so the plugin neither copies nor bypasses that list.
- **Updates (host-native first, automatic through the host API)** — on DSH 0.2.2-rc.1+ an npm-registry install is updated by DSH itself: about 30 seconds after startup (then on a periodic schedule) gitgit calls the shared kit's `autoUpdateThroughDshHost` → host `listVersions` / `updateBundle`, which automatically installs a newer compatible version. Dependencies, `engines.dsh` compatibility, cancellation and failure recovery stay with the host; gitgit never downloads or writes package files. The plugin settings page hides its second update card, and the DSH **Plugins** page also shows **Update available / Update to …** after a refresh for the same host flow. Only installs the host refuses to manage (older DSH without the update API, GitHub branch installs) use the `dsh-plugin-update-kit` fallback for check, auto/manual install and rollback; `link:` and source-checkout installs are never rewritten.

The native sidebar tab and main view load the live `gitgit.songsong.win` site; no static copy is bundled. On a main-view load error it offers a retry through the `gitgit.pages.dev` mirror or opening a browser. If the right sidebar cannot be opened, Sidebar launch falls back to the system browser.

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

## Automated release and updates (host-native first)

- A push to `main` touching `dsh-plugin/**` runs `.github/workflows/publish-dsh-plugin.yml`: it runs the update tests, chooses the next version (`package.json` is used when it is newer than npm's `latest`; otherwise the patch number is bumped — manual `workflow_dispatch` can choose patch / minor / major, or `verify_only` to test without publishing), commits the new `package.json` version and `client.js` constant back, publishes `dsh-gitgit` through npm Trusted Publishing (OIDC, no long-lived token) and tags `dsh-gitgit-v<version>`. The version commit carries `[skip ci]`, so it cannot trigger a loop.
- One-time npm prerequisite: the package owner configures GitHub Actions under `dsh-gitgit` → Settings → Trusted Publisher on npmjs.com with repository `songoao25/gitgit`, workflow `publish-dsh-plugin.yml`, empty environment, and `npm publish` allowed (CLI equivalent: `npm trust github dsh-gitgit --file publish-dsh-plugin.yml --repo songoao25/gitgit --allow-publish`).
- **Host auto-update cycle:** about 30 seconds after startup, then periodically (default 6 hours; failed attempts retry after 15 minutes), gitgit runs `autoUpdateThroughDshHost`. It only handles installs the host marks as registry-updatable: it asks for the host's compatible version list and, when a newer compatible version exists, calls the host's `updateBundle` to install it automatically, regardless of whether the plugin settings page was opened (set `DSH_GITGIT_SELF_UPDATE=off` to disable the whole update schedule). The outcome is recorded in the data directory's `host-auto-update.json`. gitgit downloads, unpacks and replaces no package files itself and maintains no second update UI.
- **Official Plugins-page flow:** after npm publishes a newer version, DSH **Plugins** → Refresh / **Check again** (or reopening the page) asks the host's `pluginManager.listVersions`. The gitgit card shows **Update available** and the detail adds **Update to …**. **Update** confirms installed and target versions plus the registry, and the host's `updateBundle` performs the install with dependency, compatibility, cancellation and failure-restore handling. Restart DSH when asked to load the new code. gitgit hides its fallback update card when the host manages the install (`getUpdateState` reports `managedByHost: true`), so the same page never shows two update entries and never bypasses the host.
- **Fallback path:** only when the host refuses to manage the install (old DSH without the update API, GitHub branch specs) does gitgit run the shared `dsh-plugin-update-kit` fallback, exposed in its own **Version and updates** card for check, confirmed install, auto/manual mode, rollback and releasing a held version. Registry and pinned-Git commit installs managed by the host, as well as `link:` / checkout installs, never use the fallback. See [docs/UPDATE-KIT.md](docs/UPDATE-KIT.md).

## Verification and development

- Real-host record and unverified limits: [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md) (Chinese).
- `index.js` — Host half: `gitgit_search`, host update-route probing, fallback scheduling and the `/_dsh/dsh-gitgit` RPC routes.
- `lib/update-kit.js` — vendored `dsh-plugin-update-kit` v0.1.1 shared engine (host route, SemVer, tar safety, locks and recovery, fallback self-updater).
- `lib/self-update.js`, `lib/version.js` — gitgit's thin adapter (whitelist, package name, env variable names) and package identity.
- `client.js` — Client half: entries, launch modes, sidebar/main pages, plugin settings block (the update card is hidden when the host manages updates), shortcut recorder.
- `tests/dsh-plugin-self-update.mjs` in the repository root covers host routes, no-write isolation under host management, the fallback engine and package whitelist; `tests/dsh-plugin.mjs` is the older plugin manifest check.

## Limits

- Entry switches, launch mode, and shortcut preferences are stored on this device (localStorage / DSH's per-device shortcut store); they do not sync across devices.
- Main view relies on DSH Desktop's browser bridge; on a web surface use the default Sidebar launch or Browser launch.
- Sidebar resize, split, and fullscreen are provided by DSH's right sidebar; cookie storage in its built-in browser follows DSH's own browser documentation.
- Shortcuts use DSH's native shortcut service. macOS / Windows Desktop record and dispatch through the native layer; accepted combinations on the web depend on the browser.
- Search availability and rate limiting are governed by gitgit's server-side endpoint.
- Official updates are owned by the DSH plugin manager, including dependency installation, compatibility checks, cancellation and failure recovery. gitgit only yields the update entry to the host for registry and pinned-Git commit installs and does not promise updates for unsupported install shapes.
- The fallback runs only when the package is a real directory under the profile's `node_modules` and the host does not manage the install (for example older DSH or GitHub branch specs); `link:` and local-directory installs resolve to the working checkout and are never rewritten. Upgrade those with `git pull` or the original install command.
- Neither host updates nor fallback replacement change the code already loaded in memory: restart DSH to load the new version. Publishing a newer version to npm is required for the official updater to see anything.

## Development

- `lib/update-kit.js` — vendored copy of the shared `dsh-plugin-update-kit` source; sync only after running the upstream tests.
- `lib/self-update.js`, `lib/version.js` — gitgit whitelist/env adapter and package identity.
- `.github/workflows/publish-dsh-plugin.yml` — tests, version commit, Trusted Publishing and tags.
- `tests/dsh-plugin-self-update.mjs` — host routes, no-write isolation under host management, fallback updates, localized copy and package-whitelist checks.

Licensed under [MITNC-1.0](LICENSE) (MIT + No Claude): MIT-style terms for everyone except Anthropic, PBC and its affiliates.
