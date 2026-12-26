/**
 * Client half of dsh-gitgit.
 *
 * Entry points: conversation.sessions header utilities (top bar),
 * sidebar.footer.action (left sidebar), sidebar.panellist (gitgit page), and
 * a global keyboard shortcut. All four are toggled on the bundle's own
 * plugins.bundle.config page in Plugins. DSH keeps plugin configuration out
 * of the top-level Settings panel.
 *
 * Open in: Right Sidebar (default) opens a DSH-native gitgit tab beside the
 * Conversation; Main panel shows it in the main panel; System browser opens
 * the system default browser. Every quick entry follows this one choice.
 */
window.__ModuleLoader__.load({
  id: 'dsh-gitgit',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const Fragment = React.Fragment;
    const useSyncExternalStore = React.useSyncExternalStore;

    const NS = 'gitgit';
    const SITE_URL = 'https://gitgit.songsong.win/';
    const SITE_MIRROR = 'https://gitgit.pages.dev/';
    const PLUGIN_VERSION = '0.2.4';
    const CHANGELOG_URL = 'https://github.com/songoao25/gitgit/releases';
    const UPDATE_RPC_BASE = '/_dsh/dsh-gitgit';
    const PREFS_KEY = 'dsh-gitgit.prefs.v3';
    const LEGACY_PREFS_KEYS = ['dsh-gitgit.prefs.v2', 'dsh-gitgit.prefs.v1'];
    const COMMAND_ID = 'gitgit.open';

    const zh = {
      'action.open': '打开 gitgit',
      'action.failed': '没能打开 gitgit，请到「插件 → gitgit」页重试。',
      'settings.opening': '打开位置',
      'settings.openingDesc': '会话顶栏按钮、左侧栏底部入口和快捷键都按这里打开。',
      'settings.launchSide': '右侧栏',
      'settings.launchMain': '主面板',
      'settings.launchExternal': '系统浏览器',
      'settings.openNow': '打开 gitgit',
      'settings.entries': '入口',
      'settings.topbar': '会话顶栏',
      'settings.topbarDesc': '在会话顶栏右侧显示 gitgit 按钮。',
      'settings.sidebar': '左侧栏底部',
      'settings.sidebarDesc': '在左侧栏底部、设置上方显示 gitgit 入口。',
      'settings.panel': '左侧栏导航',
      'settings.panelDesc': '在左侧栏导航显示 gitgit 图标；点开后切到主面板。',
      'settings.shortcut': '快捷键',
      'settings.shortcutDesc': '默认 ⌘⇧G（Windows / Linux 为 Ctrl+Shift+G）。',
      'settings.advanced': '高级',
      'settings.advancedHint': '网络线路',
      'settings.network': '网络线路',
      'settings.networkDesc': '一般保持「自动」即可。',
      'settings.networkAuto': '自动',
      'settings.networkCn': '国内通道',
      'settings.networkGlobal': '国际通道',
      'settings.networkHint': '切换后会重新加载当前 gitgit 页面。',
      'settings.reset': '恢复默认',
      'settings.changelog': '更新记录',
      'settings.shortcutCurrent': '当前快捷键：',
      'settings.shortcutNone': '未设置',
      'settings.shortcutRecord': '修改快捷键',
      'settings.shortcutRecording': '请按新组合…（Esc 取消）',
      'settings.shortcutReset': '恢复默认快捷键',
      'settings.shortcutNeedModifier': '请至少按住 Ctrl、Command 或 Alt 之一（F1–F24 除外）。',
      'settings.shortcutUnsupported': '这个按键不支持，换一个组合试试。',
      'settings.shortcutConflict': '这个组合已被其他命令占用，换一个组合。',
      'settings.shortcutSaved': '快捷键已更新。',
      'settings.shortcutSaveFailed': '保存失败，请重试。',
      'settings.shortcutNativeFailed': '当前环境无法录制快捷键。',
      'settings.shortcutDisabled': '开启「快捷键」后可自定义。',
      'panel.label': 'gitgit',
      'native.loading': '正在加载 gitgit 页面…',
      'native.loadError': '没能加载 gitgit 热榜',
      'native.openWeb': '用浏览器打开',
      'native.mirror': '用备用入口重试',
      'native.mirrorHint': '直连打不开？试下 gitgit.pages.dev 备用入口。',
      "native.bridgeTitle": "当前环境没有内嵌浏览器",
      "native.bridgeDesc": "gitgit 页面需要 DSH 桌面端的内嵌浏览器。可以改用系统浏览器打开 gitgit；这里的设置仍会保存。",
      "native.loadErrorDetail": "内嵌页面没有加载成功。可以重试备用入口，或用浏览器打开。",
      'command.open': '打开 gitgit',
      'command.disabled': 'gitgit 快捷键已在插件设置中关闭',
      'command.noSession': '先打开一个会话',
      "ui.versionAndUpdateTitle": "版本与更新",
      "ui.versionAndUpdateDesc": "更新只替换插件自己的程序文件，设置不受影响。",
      "ui.versionUnavailable": "当前运行的 DSH 还没载入这一版插件的更新功能，所以这里暂时只显示这一行。重启 DSH 后，下面就会出现当前版本、更新方式与「检查更新」。",
      "ui.versionRunning": "运行中版本 {version}",
      "ui.versionLatest": "最新版本 {version}",
      "ui.versionLastCheck": "上次检查：{time}",
      "ui.versionUnknown": "未知",
      "ui.timeJustNow": "刚刚",
      "ui.timeMinutesAgo": "{n} 分钟前",
      "ui.timeHoursAgo": "{n} 小时前",
      "ui.timeDaysAgo": "{n} 天前",
      "ui.autoUpdateTitle": "更新方式",
      "ui.updateModeAutoDesc": "启动 DSH 时自动检查并安装。使用中手动检查到新版后，确认才会更新。",
      "ui.updateModeManualDesc": "启动时不自动安装。使用中手动检查到新版后，确认才会更新。",
      "ui.updateModeAuto": "自动更新",
      "ui.updateModeManual": "手动更新",
      "ui.updateConfirm": "发现新版本 {version}。现在更新插件吗？更新后需重启 DSH 才会生效。",
      "ui.updateCheckNow": "检查更新",
      "ui.updateChecking": "检查中…",
      "ui.updateInstallNow": "更新到 {version}",
      "ui.updateInstalling": "正在更新到 {version}…",
      "ui.updateAvailableNow": "发现新版本 {version}，现在可以更新。",
      "ui.updateRollbackFailed": "回滚没成功，本机没有可用的备份。你可以到插件页卸载后重装。",
      "ui.updateHostOutdated": "这次动作没有执行：当前运行的 DSH 还带着旧版本的更新逻辑，重启 DSH 之后按钮就好用了。",
      "ui.updateUpToDate": "已是最新版本。",
      "ui.updateDisabled": "当前环境不支持自动更新",
      "ui.updateDisabledWhy": "自动更新只在插件装进 DSH 插件目录后可用。这一份是从源码或链接装进来的，升级请用原来的命令。",
      "ui.updatePendingRestart": "已更新到 {version}，重启 DSH 后生效。",
      "ui.updateFailed": "上次更新没成功",
      "ui.updateFallbackWhy": "万一新版有问题，可以退回上一版。",
      "ui.updateHoldWhy": "这个版本被你暂缓过，不会自己装回来。",
      "ui.updateErrorIncompleteDownload": "更新包没下完整（网络中途断了），这次已放弃，你现在用的版本没受影响。",
      "ui.updateErrorIntegrityMismatch": "更新包没通过安全校验，这次已放弃，你现在用的版本没受影响。",
      "ui.updateErrorDownloadFailed": "连不上更新服务器，稍后再试。",
      "ui.updateErrorTooLarge": "更新包大得反常，出于安全已放弃。",
      "ui.updateErrorPayloadMismatch": "更新包的内容和版本号对不上，已放弃。",
      "ui.updateErrorPayloadUnsafe": "更新包里出现了不该有的文件路径，已放弃。",
      "ui.updateErrorCheckFailed": "检查更新没成功，可能是网络问题。",
      "ui.updateErrorUnknown": "更新没成功，详细原因记在更新日志里。",
      "ui.updateRollback": "回滚到上一版",
      "ui.updateRolledBack": "已回滚到上一版 {version}。",
      "ui.updateDowngradePending": "磁盘上的版本 {version} 比正在运行的 {running} 旧，重启 DSH 后会回到 {version}。",
      "ui.updateHeld": "新版 {version} 已被你暂缓，不会自动装回来。",
      "ui.updateAllowHeld": "允许更新到 {version}",
      "ui.updateSourceTitle": "更新来源",
      "ui.updateSourceSelf": "本插件自动更新",
      "ui.updateSourceOfficial": "DSH 官方更新",
      "ui.updateSourceDesc": "默认自动更新由本插件触发：npm 安装交给 DSH 安全落盘并同步依赖与 lock，GitHub 分支或旧宿主由本插件替换文件。也可切到 DSH 官方更新页手动更新。",
      "ui.updateSourceOfficialShort": "由 DSH 官方插件页负责，本插件不再自动检查或替换文件。",
      "ui.updateSourceOfficialActive": "已交给 DSH 官方更新",
      "ui.updateSourceOfficialDesc": "请到 DSH 的「插件」页打开 gitgit，在版本列表里检查并点更新。官方不会在后台自动安装。",
      "ui.updateSourceUnavailable": "当前安装方式不受 DSH 官方管理（GitHub 分支、源码或旧版 DSH），只会使用本插件自动更新。",
      "ui.updateAutoManaged": "由本插件调度 DSH 官方更新落盘，profile 与 lock 由 pnpm 同步；本插件不改写自身文件。",
      "ui.updateAutoPending": "发现新版本 {version}，将由 DSH 官方更新自动安装。",
      "ui.updateHostGitTitle": "固定提交的 Git 安装由 DSH 管理",
      "ui.updateHostGitNotice": "本插件不提供 Git 版本列表，也不会改写文件；请到 DSH 插件页检查更新。",
      "ui.updateOwnerBlockedTitle": "这个安装由包管理器固定了版本或来源",
      "ui.updateOwnerBlockedDesc": "profile 里的依赖写法（{spec}）会让包管理器按原样还原，本插件不会强行改写。请到 DSH 插件页更新，或用原来的安装命令升级。",
      "ui.updateProbePendingTitle": "这个 npm 安装需要由 DSH 更新",
      "ui.updateProbePendingDesc": "当前 DSH 更新接口暂时不可用。本插件不会直接改写 node_modules，会在后台重试探测；也可以稍后到 DSH 插件页检查更新。",
      "ui.updateRetry": "重试",
    };
    const en = {
      'action.open': 'Open gitgit',
      'action.failed': 'Could not open gitgit. Retry from Plugins → gitgit.',
      'settings.opening': 'Open in',
      'settings.openingDesc': 'The Conversation top bar button, left sidebar footer entry, and shortcut all open gitgit here.',
      'settings.launchSide': 'Right sidebar',
      'settings.launchMain': 'Main panel',
      'settings.launchExternal': 'System browser',
      'settings.openNow': 'Open gitgit',
      'settings.entries': 'Entry points',
      'settings.topbar': 'Conversation top bar',
      'settings.topbarDesc': 'Show a gitgit button at the right of the Conversation top bar.',
      'settings.sidebar': 'Left sidebar footer',
      'settings.sidebarDesc': 'Show a gitgit entry at the bottom of the left sidebar, above Settings.',
      'settings.panel': 'Left sidebar navigation',
      'settings.panelDesc': 'Show the gitgit icon in left sidebar navigation; opens in the main panel.',
      'settings.shortcut': 'Keyboard shortcut',
      'settings.shortcutDesc': 'Default: ⌘⇧G (Ctrl+Shift+G on Windows / Linux).',
      'settings.advanced': 'Advanced',
      'settings.advancedHint': 'Network route',
      'settings.network': 'Network route',
      'settings.networkDesc': 'Auto is the right choice for most networks.',
      'settings.networkAuto': 'Auto',
      'settings.networkCn': 'Domestic relay',
      'settings.networkGlobal': 'Global direct',
      'settings.networkHint': 'Changing the route reloads gitgit.',
      'settings.reset': 'Restore defaults',
      'settings.changelog': 'Release notes',
      'settings.shortcutCurrent': 'Current shortcut: ',
      'settings.shortcutNone': 'Not set',
      'settings.shortcutRecord': 'Change shortcut',
      'settings.shortcutRecording': 'Press a new combination… (Esc to cancel)',
      'settings.shortcutReset': 'Reset shortcut',
      'settings.shortcutNeedModifier': 'Hold Ctrl, Command, or Alt as well (except F1–F24).',
      'settings.shortcutUnsupported': 'That key is not supported. Try another combination.',
      'settings.shortcutConflict': 'Another command uses that combination. Try another one.',
      'settings.shortcutSaved': 'Shortcut updated.',
      'settings.shortcutSaveFailed': 'Could not save. Try again.',
      'settings.shortcutNativeFailed': 'Shortcut recording is unavailable in this environment.',
      'settings.shortcutDisabled': 'Turn on Keyboard shortcut to customize it.',
      'panel.label': 'gitgit',
      'native.loading': 'Loading gitgit…',
      'native.loadError': 'Could not load the gitgit hot list',
      'native.openWeb': 'Open in browser',
      'native.mirror': 'Retry via mirror',
      'native.mirrorHint': 'Direct entry not loading? Try the gitgit.pages.dev mirror.',
      "native.bridgeTitle": "No embedded browser is available here",
      "native.bridgeDesc": "The gitgit page needs DSH Desktop's embedded browser. Open gitgit in your system browser instead; settings here are still saved.",
      "native.loadErrorDetail": "The embedded page did not finish loading. Try the mirror again or open it in your browser.",
      'command.open': 'Open gitgit',
      'command.disabled': 'The gitgit shortcut is turned off in the plugin settings',
      'command.noSession': 'Open a Conversation first',
      "ui.versionAndUpdateTitle": "Version and updates",
      "ui.versionAndUpdateDesc": "Updates replace only the plugin's own files; settings are untouched.",
      "ui.versionUnavailable": "The DSH currently running has not loaded this version of the plugin yet, so only this line can be shown here. Restart DSH and the running version, the update mode and the check button will appear.",
      "ui.versionRunning": "Running version {version}",
      "ui.versionLatest": "Latest version {version}",
      "ui.versionLastCheck": "Last checked {time}",
      "ui.versionUnknown": "Unknown",
      "ui.timeJustNow": "just now",
      "ui.timeMinutesAgo": "{n} min ago",
      "ui.timeHoursAgo": "{n} h ago",
      "ui.timeDaysAgo": "{n} d ago",
      "ui.autoUpdateTitle": "Update method",
      "ui.updateModeAutoDesc": "Checks and installs when DSH starts. During use, a manual check asks before installing.",
      "ui.updateModeManualDesc": "Does not install at startup. During use, a manual check asks before installing.",
      "ui.updateModeAuto": "Automatic updates",
      "ui.updateModeManual": "Manual updates",
      "ui.updateConfirm": "Version {version} is available. Update the plugin now? Restart DSH to apply it.",
      "ui.updateCheckNow": "Check now",
      "ui.updateChecking": "Checking…",
      "ui.updateInstallNow": "Update to {version}",
      "ui.updateInstalling": "Updating to {version}…",
      "ui.updateAvailableNow": "Version {version} is ready; you can update now.",
      "ui.updateRollbackFailed": "The rollback did not succeed because no usable backup exists. Uninstall and reinstall from the plugins page instead.",
      "ui.updateHostOutdated": "This action did not run: the DSH now running still carries the old update logic. Restart DSH and the button will work.",
      "ui.updateUpToDate": "Up to date.",
      "ui.updateDisabled": "Automatic updates are unavailable here",
      "ui.updateDisabledWhy": "Automatic updates need the plugin installed into the DSH plugin directory. This copy came from a source checkout or a link, so use the original update command.",
      "ui.updatePendingRestart": "Updated to {version}. Restart DSH to activate.",
      "ui.updateFailed": "The last update did not succeed",
      "ui.updateFallbackWhy": "If the new version misbehaves, you can go back to the previous one.",
      "ui.updateHoldWhy": "You held this version back, so it will not be installed automatically.",
      "ui.updateErrorIncompleteDownload": "The download was incomplete (the connection dropped). This update was abandoned and the version you have is untouched.",
      "ui.updateErrorIntegrityMismatch": "The update package failed its safety check, so it was abandoned. The version you have is untouched.",
      "ui.updateErrorDownloadFailed": "Could not reach the update server. Try again later.",
      "ui.updateErrorTooLarge": "The update package was unusually large, so it was abandoned.",
      "ui.updateErrorPayloadMismatch": "The update package did not match its version number, so it was abandoned.",
      "ui.updateErrorPayloadUnsafe": "The update package contained an unexpected file path, so it was abandoned.",
      "ui.updateErrorCheckFailed": "The version check did not succeed, possibly a network problem.",
      "ui.updateErrorUnknown": "The update did not succeed. Details are in the update log.",
      "ui.updateRollback": "Roll back to previous version",
      "ui.updateRolledBack": "Rolled back to the previous version {version}.",
      "ui.updateDowngradePending": "The installed version {version} is older than the running version {running}. Restart DSH to go back to {version}.",
      "ui.updateHeld": "Version {version} is held back and will not be installed automatically.",
      "ui.updateAllowHeld": "Allow updating to {version}",
      "ui.updateSourceTitle": "Update source",
      "ui.updateSourceSelf": "Plugin auto",
      "ui.updateSourceOfficial": "DSH official",
      "ui.updateSourceDesc": "Automatic updates are triggered by this plugin by default: npm installs are written safely by DSH with dependencies and the lockfile in sync; GitHub branches or older hosts use the plugin updater. You can also switch to the DSH official page for manual updates.",
      "ui.updateSourceOfficialShort": "Handled on the DSH official Plugins page; this plugin stops checking and replacing its own files.",
      "ui.updateSourceOfficialActive": "Handled by DSH official updates",
      "ui.updateSourceOfficialDesc": "Open gitgit on the DSH Plugins page, then check the version list and click Update. DSH does not install updates in the background.",
      "ui.updateSourceUnavailable": "DSH does not manage this install (GitHub branch, source copy, or older DSH), so only plugin auto-updates are available.",
      "ui.updateAutoManaged": "This plugin schedules DSH's official update; pnpm keeps the profile and lockfile in sync, and the plugin never rewrites its own files.",
      "ui.updateAutoPending": "Version {version} is available and will be installed automatically by DSH's official updater.",
      "ui.updateHostGitTitle": "Pinned-commit Git installs are managed by DSH",
      "ui.updateHostGitNotice": "This plugin cannot list Git versions and will not rewrite files; check for updates on the DSH Plugins page.",
      "ui.updateOwnerBlockedTitle": "This install is pinned by the package manager",
      "ui.updateOwnerBlockedDesc": "The dependency spec in your profile ({spec}) makes the package manager restore its own resolution, so this plugin will not force writes. Update from the DSH Plugins page or use the original install command.",
      "ui.updateProbePendingTitle": "This npm install needs DSH to update it",
      "ui.updateProbePendingDesc": "DSH's update API is temporarily unavailable. This plugin will not rewrite node_modules directly and will retry in the background; you can also check for updates on the DSH Plugins page later.",
      "ui.updateRetry": "Retry",
    };

    const de = {
      'action.open': "gitgit öffnen",
      'action.failed': "gitgit konnte nicht geöffnet werden. Erneut unter Plugins → gitgit versuchen.",
      'settings.opening': "Öffnen in",
      'settings.openingDesc': "Schaltfläche in der Unterhaltungsleiste, Eintrag unten in der linken Seitenleiste und Tastenkürzel öffnen gitgit hier.",
      'settings.launchSide': "Rechte Seitenleiste",
      'settings.launchMain': "Hauptpanel",
      'settings.launchExternal': "Systembrowser",
      'settings.openNow': "gitgit öffnen",
      'settings.entries': "Eingabepunkte",
      'settings.topbar': "Unterhaltungsleiste",
      'settings.topbarDesc': "gitgit-Schaltfläche rechts in der Unterhaltungsleiste anzeigen.",
      'settings.sidebar': "Fuß der linken Seitenleiste",
      'settings.sidebarDesc': "gitgit-Eintrag unten in der linken Seitenleiste über den Einstellungen anzeigen.",
      'settings.panel': "Navigation der linken Seitenleiste",
      'settings.panelDesc': "gitgit-Symbol in der Navigation der linken Seitenleiste anzeigen; öffnet im Hauptpanel.",
      'settings.shortcut': "Tastenkürzel",
      'settings.shortcutDesc': "Standard: ⌘⇧G (unter Windows/Linux Ctrl+Shift+G).",
      'settings.advanced': "Erweitert",
      'settings.advancedHint': "Netzwerkroute",
      'settings.network': "Netzwerkroute",
      'settings.networkDesc': "Automatisch ist für die meisten Netzwerke die richtige Wahl.",
      'settings.networkAuto': "Automatisch",
      'settings.networkCn': "Inländischer Relay",
      'settings.networkGlobal': "Global direkt",
      'settings.networkHint': "Ein Wechsel der Route lädt gitgit neu.",
      'settings.reset': "Standard wiederherstellen",
      'settings.changelog': "Versionshinweise",
      'settings.shortcutCurrent': "Aktuelles Tastenkürzel: ",
      'settings.shortcutNone': "Nicht festgelegt",
      'settings.shortcutRecord': "Tastenkürzel ändern",
      'settings.shortcutRecording': "Neue Kombination drücken… (Esc zum Abbrechen)",
      'settings.shortcutReset': "Tastenkürzel zurücksetzen",
      'settings.shortcutNeedModifier': "Zusätzlich Ctrl, Command oder Alt halten (außer F1–F24).",
      'settings.shortcutUnsupported': "Diese Taste wird nicht unterstützt. Andere Kombination versuchen.",
      'settings.shortcutConflict': "Eine andere Aktion verwendet diese Kombination. Andere wählen.",
      'settings.shortcutSaved': "Tastenkürzel aktualisiert.",
      'settings.shortcutSaveFailed': "Speichern fehlgeschlagen. Erneut versuchen.",
      'settings.shortcutNativeFailed': "Tastenkürzel-Aufnahme ist in dieser Umgebung nicht verfügbar.",
      'settings.shortcutDisabled': "Tastenkürzel aktivieren, um es anzupassen.",
      'panel.label': "gitgit",
      'native.loading': "gitgit wird geladen…",
      'native.loadError': "gitgit-Hotlist konnte nicht geladen werden",
      'native.openWeb': "Im Browser öffnen",
      'native.mirror': "Über Mirror erneut versuchen",
      'native.mirrorHint': "Direktzugriff lädt nicht? Mirror gitgit.pages.dev versuchen.",
      "native.bridgeTitle": "In dieser Umgebung gibt es keinen eingebetteten Browser",
      "native.bridgeDesc": "Die gitgit-Seite benötigt den eingebetteten Browser von DSH Desktop. Öffne gitgit stattdessen im Systembrowser; die Einstellungen hier werden trotzdem gespeichert.",
      "native.loadErrorDetail": "Die eingebettete Seite wurde nicht vollständig geladen. Versuche erneut das Spiegel-Proxy oder öffne sie im Browser.",
      'command.open': "gitgit öffnen",
      'command.disabled': "Das gitgit-Tastenkürzel ist in den Plugin-Einstellungen deaktiviert",
      'command.noSession': "Zuerst eine Unterhaltung öffnen",
      "ui.versionAndUpdateTitle": "Version und Updates",
      "ui.versionAndUpdateDesc": "Updates ersetzen nur die eigenen Plugin-Dateien; Einstellungen bleiben erhalten.",
      "ui.versionUnavailable": "Das laufende DSH hat diese Plugin-Version noch nicht geladen, daher erscheint hier nur diese Zeile. DSH neu starten, um die aktive Version, den Updatemodus und die Prüfschaltfläche zu sehen.",
      "ui.versionRunning": "Aktive Version {version}",
      "ui.versionLatest": "Neueste Version {version}",
      "ui.versionLastCheck": "Zuletzt geprüft {time}",
      "ui.versionUnknown": "Unbekannt",
      "ui.timeJustNow": "gerade eben",
      "ui.timeMinutesAgo": "vor {n} Min.",
      "ui.timeHoursAgo": "vor {n} Std.",
      "ui.timeDaysAgo": "vor {n} Tagen",
      "ui.autoUpdateTitle": "Updatemethode",
      "ui.updateModeAutoDesc": "Prüft und installiert beim Start von DSH. Während der Nutzung fragt eine manuelle Prüfung vor der Installation nach.",
      "ui.updateModeManualDesc": "Installiert nicht beim Start. Während der Nutzung fragt eine manuelle Prüfung vor der Installation nach.",
      "ui.updateModeAuto": "Automatische Updates",
      "ui.updateModeManual": "Manuelle Updates",
      "ui.updateConfirm": "Version {version} ist verfügbar. Plugin jetzt aktualisieren? DSH neu starten, um sie zu aktivieren.",
      "ui.updateCheckNow": "Jetzt prüfen",
      "ui.updateChecking": "Wird geprüft…",
      "ui.updateInstallNow": "Auf {version} aktualisieren",
      "ui.updateInstalling": "Wird auf {version} aktualisiert…",
      "ui.updateAvailableNow": "Version {version} ist bereit; sie kann jetzt installiert werden.",
      "ui.updateRollbackFailed": "Die Wiederherstellung ist fehlgeschlagen, da keine nutzbare Sicherung vorhanden ist. Auf der Plugin-Seite deinstallieren und neu installieren.",
      "ui.updateHostOutdated": "Diese Aktion wurde nicht ausgeführt: Das laufende DSH nutzt noch die alte Updatelogik. DSH neu starten, damit die Schaltfläche funktioniert.",
      "ui.updateUpToDate": "Aktuell.",
      "ui.updateDisabled": "Automatische Updates sind hier nicht verfügbar",
      "ui.updateDisabledWhy": "Automatische Updates benötigen eine Installation im DSH-Pluginverzeichnis. Diese Kopie stammt aus einem Quellcodeverzeichnis oder einer Verknüpfung; den ursprünglichen Updatebefehl verwenden.",
      "ui.updatePendingRestart": "Auf {version} aktualisiert. DSH zur Aktivierung neu starten.",
      "ui.updateFailed": "Das letzte Update ist fehlgeschlagen",
      "ui.updateFallbackWhy": "Falls die neue Version Probleme verursacht, kann die vorherige wiederhergestellt werden.",
      "ui.updateHoldWhy": "Diese Version wurde von dir zurückgehalten und wird nicht automatisch installiert.",
      "ui.updateErrorIncompleteDownload": "Der Download war unvollständig (Verbindung unterbrochen). Das Update wurde abgebrochen; die vorhandene Version bleibt unverändert.",
      "ui.updateErrorIntegrityMismatch": "Das Updatepaket hat die Sicherheitsprüfung nicht bestanden und wurde verworfen. Die vorhandene Version bleibt unverändert.",
      "ui.updateErrorDownloadFailed": "Updateserver nicht erreichbar. Bitte später erneut versuchen.",
      "ui.updateErrorTooLarge": "Das Updatepaket war ungewöhnlich groß und wurde verworfen.",
      "ui.updateErrorPayloadMismatch": "Das Updatepaket passte nicht zur Versionsnummer und wurde verworfen.",
      "ui.updateErrorPayloadUnsafe": "Das Updatepaket enthielt einen unerwarteten Dateipfad und wurde verworfen.",
      "ui.updateErrorCheckFailed": "Die Versionsprüfung ist fehlgeschlagen, möglicherweise wegen eines Netzwerkproblems.",
      "ui.updateErrorUnknown": "Das Update ist fehlgeschlagen. Details stehen im Updateprotokoll.",
      "ui.updateRollback": "Vorherige Version wiederherstellen",
      "ui.updateRolledBack": "Vorherige Version {version} wiederhergestellt.",
      "ui.updateDowngradePending": "Die Version auf der Festplatte {version} ist älter als die laufende Version {running}. Starten Sie DSH neu, um zu {version} zurückzukehren.",
      "ui.updateHeld": "Version {version} wird zurückgehalten und nicht automatisch installiert.",
      "ui.updateAllowHeld": "Update auf {version} erlauben",
      "ui.updateSourceTitle": "Update-Quelle",
      "ui.updateSourceSelf": "Plugin-Automatik",
      "ui.updateSourceOfficial": "DSH offiziell",
      "ui.updateSourceDesc": "Standardmäßig löst dieses Plugin automatische Updates aus: npm-Installationen schreibt DSH sicher und hält Abhängigkeiten sowie Lockfile synchron; GitHub-Branches oder ältere Hosts nutzen den Plugin-Updater. Alternativ kannst du auf die offizielle DSH-Seite für manuelle Updates wechseln.",
      "ui.updateSourceOfficialShort": "Wird auf der offiziellen DSH-Plugin-Seite behandelt; dieses Plugin prüft nicht mehr und ersetzt keine Dateien.",
      "ui.updateSourceOfficialActive": "Von offiziellen DSH-Updates übernommen",
      "ui.updateSourceOfficialDesc": "Öffne gitgit auf der DSH-Plugin-Seite, prüfe die Versionsliste und klicke auf Aktualisieren. DSH installiert Updates nicht im Hintergrund.",
      "ui.updateSourceUnavailable": "DSH verwaltet diese Installation nicht (GitHub-Branch, Quellkopie oder älteres DSH), daher sind nur Plugin-Automatik-Updates verfügbar.",
      "ui.updateAutoManaged": "Dieses Plugin plant das offizielle DSH-Update; pnpm hält Profil und Lockfile synchron, und das Plugin schreibt seine eigenen Dateien nie um.",
      "ui.updateAutoPending": "Version {version} ist verfügbar und wird automatisch vom offiziellen DSH-Updater installiert.",
      "ui.updateHostGitTitle": "Git-Installationen mit festem Commit werden von DSH verwaltet",
      "ui.updateHostGitNotice": "Dieses Plugin kann keine Git-Versionen auflisten und schreibt keine Dateien um; prüfe Updates auf der DSH-Plugin-Seite.",
      "ui.updateOwnerBlockedTitle": "Diese Installation ist durch den Paketmanager festgelegt",
      "ui.updateOwnerBlockedDesc": "Die Abhängigkeitsangabe im Profil ({spec}) lässt den Paketmanager seine eigene Auflösung wiederherstellen; dieses Plugin erzwingt keine Schreibzugriffe. Aktualisiere über die DSH-Plugin-Seite oder den ursprünglichen Installationsbefehl.",
      "ui.updateProbePendingTitle": "Diese npm-Installation muss von DSH aktualisiert werden",
      "ui.updateProbePendingDesc": "Die DSH-Update-Schnittstelle ist vorübergehend nicht verfügbar. Dieses Plugin schreibt node_modules nicht direkt um und versucht es im Hintergrund erneut; du kannst später auch auf der DSH-Plugin-Seite nach Updates suchen.",
      "ui.updateRetry": "Erneut versuchen",
    };
    const es = {
      'action.open': "Abrir gitgit",
      'action.failed': "No se pudo abrir gitgit. Reintenta desde Plugins → gitgit.",
      'settings.opening': "Abrir en",
      'settings.openingDesc': "El botón de la barra de la conversación, la entrada inferior de la barra lateral izquierda y el atajo abren gitgit aquí.",
      'settings.launchSide': "Barra lateral derecha",
      'settings.launchMain': "Panel principal",
      'settings.launchExternal': "Navegador del sistema",
      'settings.openNow': "Abrir gitgit",
      'settings.entries': "Puntos de entrada",
      'settings.topbar': "Barra de la conversación",
      'settings.topbarDesc': "Mostrar un botón de gitgit a la derecha de la barra de la conversación.",
      'settings.sidebar': "Pie de la barra lateral izquierda",
      'settings.sidebarDesc': "Mostrar una entrada de gitgit al final de la barra lateral izquierda, sobre Ajustes.",
      'settings.panel': "Navegación de la barra lateral izquierda",
      'settings.panelDesc': "Mostrar el icono de gitgit en la navegación izquierda; se abre en el panel principal.",
      'settings.shortcut': "Atajo de teclado",
      'settings.shortcutDesc': "Predeterminado: ⌘⇧G (Ctrl+Shift+G en Windows/Linux).",
      'settings.advanced': "Avanzado",
      'settings.advancedHint': "Ruta de red",
      'settings.network': "Ruta de red",
      'settings.networkDesc': "Automático es la mejor opción para la mayoría de redes.",
      'settings.networkAuto': "Automático",
      'settings.networkCn': "Relé nacional",
      'settings.networkGlobal': "Directo global",
      'settings.networkHint': "Cambiar la ruta recarga gitgit.",
      'settings.reset': "Restaurar valores",
      'settings.changelog': "Notas de versión",
      'settings.shortcutCurrent': "Atajo actual: ",
      'settings.shortcutNone': "Sin definir",
      'settings.shortcutRecord': "Cambiar atajo",
      'settings.shortcutRecording': "Pulsa una nueva combinación… (Esc para cancelar)",
      'settings.shortcutReset': "Restablecer atajo",
      'settings.shortcutNeedModifier': "Mantén también Ctrl, Command o Alt (salvo F1–F24).",
      'settings.shortcutUnsupported': "Esa tecla no es compatible. Prueba otra combinación.",
      'settings.shortcutConflict': "Otro comando usa esa combinación. Prueba otra.",
      'settings.shortcutSaved': "Atajo actualizado.",
      'settings.shortcutSaveFailed': "No se pudo guardar. Inténtalo de nuevo.",
      'settings.shortcutNativeFailed': "La grabación de atajos no está disponible en este entorno.",
      'settings.shortcutDisabled': "Activa Atajo de teclado para personalizarlo.",
      'panel.label': "gitgit",
      'native.loading': "Cargando gitgit…",
      'native.loadError': "No se pudo cargar la lista de tendencias de gitgit",
      'native.openWeb': "Abrir en el navegador",
      'native.mirror': "Reintentar con el espejo",
      'native.mirrorHint': "¿No carga el acceso directo? Prueba el espejo gitgit.pages.dev.",
      "native.bridgeTitle": "No hay navegador integrado disponible aquí",
      "native.bridgeDesc": "La página de gitgit necesita el navegador integrado de DSH Desktop. Abre gitgit en el navegador del sistema; la configuración de aquí se seguirá guardando.",
      "native.loadErrorDetail": "La página integrada no terminó de cargarse. Vuelve a intentar el espejo o ábrela en el navegador.",
      'command.open': "Abrir gitgit",
      'command.disabled': "El atajo de gitgit está desactivado en los ajustes del plugin",
      'command.noSession': "Abre primero una conversación",
      "ui.versionAndUpdateTitle": "Versiones y actualizaciones",
      "ui.versionAndUpdateDesc": "Las actualizaciones solo sustituyen los archivos del plugin; los ajustes no se modifican.",
      "ui.versionUnavailable": "El DSH en ejecución aún no ha cargado esta versión del plugin, por lo que solo se muestra esta línea. Reinicia DSH para ver la versión activa, el modo de actualización y el botón de comprobación.",
      "ui.versionRunning": "Versión activa {version}",
      "ui.versionLatest": "Última versión {version}",
      "ui.versionLastCheck": "Última comprobación {time}",
      "ui.versionUnknown": "Desconocida",
      "ui.timeJustNow": "ahora mismo",
      "ui.timeMinutesAgo": "hace {n} min",
      "ui.timeHoursAgo": "hace {n} h",
      "ui.timeDaysAgo": "hace {n} días",
      "ui.autoUpdateTitle": "Método de actualización",
      "ui.updateModeAutoDesc": "Comprueba e instala al iniciar DSH. Durante el uso, la comprobación manual pide confirmación antes de instalar.",
      "ui.updateModeManualDesc": "No instala al iniciar. Durante el uso, la comprobación manual pide confirmación antes de instalar.",
      "ui.updateModeAuto": "Actualizaciones automáticas",
      "ui.updateModeManual": "Actualizaciones manuales",
      "ui.updateConfirm": "La versión {version} está disponible. ¿Actualizar el plugin ahora? Reinicia DSH para aplicarla.",
      "ui.updateCheckNow": "Comprobar ahora",
      "ui.updateChecking": "Comprobando…",
      "ui.updateInstallNow": "Actualizar a {version}",
      "ui.updateInstalling": "Actualizando a {version}…",
      "ui.updateAvailableNow": "La versión {version} está lista; puedes actualizar ahora.",
      "ui.updateRollbackFailed": "No se pudo volver a la versión anterior porque no hay una copia de seguridad utilizable. Desinstala y reinstala desde la página de plugins.",
      "ui.updateHostOutdated": "No se ejecutó esta acción: el DSH en ejecución aún usa la lógica de actualización antigua. Reinicia DSH para que funcione el botón.",
      "ui.updateUpToDate": "Está actualizado.",
      "ui.updateDisabled": "Las actualizaciones automáticas no están disponibles aquí",
      "ui.updateDisabledWhy": "Las actualizaciones automáticas requieren instalar el plugin en el directorio de plugins de DSH. Esta copia viene del código fuente o de un enlace; usa el comando de actualización original.",
      "ui.updatePendingRestart": "Actualizado a {version}. Reinicia DSH para activarlo.",
      "ui.updateFailed": "La última actualización falló",
      "ui.updateFallbackWhy": "Si la nueva versión funciona mal, puedes volver a la anterior.",
      "ui.updateHoldWhy": "Has bloqueado esta versión, por lo que no se instalará automáticamente.",
      "ui.updateErrorIncompleteDownload": "La descarga quedó incompleta (se perdió la conexión). Se canceló la actualización y tu versión no se modificó.",
      "ui.updateErrorIntegrityMismatch": "El paquete de actualización no superó la comprobación de seguridad y se descartó. Tu versión no se modificó.",
      "ui.updateErrorDownloadFailed": "No se pudo conectar al servidor de actualizaciones. Inténtalo más tarde.",
      "ui.updateErrorTooLarge": "El paquete de actualización era inusualmente grande y se descartó.",
      "ui.updateErrorPayloadMismatch": "El paquete no coincidía con su número de versión y se descartó.",
      "ui.updateErrorPayloadUnsafe": "El paquete contenía una ruta de archivo inesperada y se descartó.",
      "ui.updateErrorCheckFailed": "Falló la comprobación de versión, posiblemente por un problema de conexión.",
      "ui.updateErrorUnknown": "La actualización falló. Consulta los detalles en el registro de actualización.",
      "ui.updateRollback": "Volver a la versión anterior",
      "ui.updateRolledBack": "Se volvió a la versión anterior {version}.",
      "ui.updateDowngradePending": "La versión en disco {version} es anterior a la versión en ejecución {running}. Reinicia DSH para volver a {version}.",
      "ui.updateHeld": "La versión {version} está bloqueada y no se instalará automáticamente.",
      "ui.updateAllowHeld": "Permitir actualización a {version}",
      "ui.updateSourceTitle": "Origen de la actualización",
      "ui.updateSourceSelf": "Automático del plugin",
      "ui.updateSourceOfficial": "Oficial de DSH",
      "ui.updateSourceDesc": "De forma predeterminada, este plugin activa las actualizaciones automáticas: las instalaciones de npm las escribe DSH de forma segura con dependencias y lockfile sincronizados; las ramas de GitHub o hosts antiguos usan el actualizador del plugin. También puedes cambiar a la página oficial de DSH para actualizar manualmente.",
      "ui.updateSourceOfficialShort": "Lo gestiona la página oficial de plugins de DSH; este plugin deja de comprobar y reemplazar sus archivos.",
      "ui.updateSourceOfficialActive": "Gestionado por las actualizaciones oficiales de DSH",
      "ui.updateSourceOfficialDesc": "Abre gitgit en la página de plugins de DSH, revisa la lista de versiones y pulsa Actualizar. DSH no instala actualizaciones en segundo plano.",
      "ui.updateSourceUnavailable": "DSH no gestiona esta instalación (rama de GitHub, copia del código o DSH antiguo), así que solo están disponibles las actualizaciones automáticas del plugin.",
      "ui.updateAutoManaged": "Este plugin programa la actualización oficial de DSH; pnpm mantiene sincronizados el perfil y el lockfile, y el plugin nunca reescribe sus propios archivos.",
      "ui.updateAutoPending": "La versión {version} está disponible y se instalará automáticamente con el actualizador oficial de DSH.",
      "ui.updateHostGitTitle": "Las instalaciones Git con commit fijo las gestiona DSH",
      "ui.updateHostGitNotice": "Este plugin no puede listar versiones de Git ni reescribir archivos; busca actualizaciones en la página de plugins de DSH.",
      "ui.updateOwnerBlockedTitle": "El gestor de paquetes fija esta instalación",
      "ui.updateOwnerBlockedDesc": "La dependencia del perfil ({spec}) hace que el gestor de paquetes restaure su propia resolución, así que este plugin no forzará escrituras. Actualiza desde la página de plugins de DSH o con el comando de instalación original.",
      "ui.updateProbePendingTitle": "Esta instalación npm necesita que DSH la actualice",
      "ui.updateProbePendingDesc": "La interfaz de actualización de DSH no está disponible temporalmente. Este plugin no reescribirá node_modules directamente y volverá a intentarlo en segundo plano; también puedes buscar actualizaciones más tarde en la página de plugins de DSH.",
      "ui.updateRetry": "Reintentar",
    };
    const fr = {
      'action.open': "Ouvrir gitgit",
      'action.failed': "Impossible d’ouvrir gitgit. Réessayez depuis Plugins → gitgit.",
      'settings.opening': "Ouvrir dans",
      'settings.openingDesc': "Le bouton de la barre de conversation, l’entrée en bas de la barre latérale gauche et le raccourci ouvrent gitgit ici.",
      'settings.launchSide': "Barre latérale droite",
      'settings.launchMain': "Panneau principal",
      'settings.launchExternal': "Navigateur système",
      'settings.openNow': "Ouvrir gitgit",
      'settings.entries': "Points d’entrée",
      'settings.topbar': "Barre de conversation",
      'settings.topbarDesc': "Afficher un bouton gitgit à droite de la barre de conversation.",
      'settings.sidebar': "Bas de la barre latérale gauche",
      'settings.sidebarDesc': "Afficher une entrée gitgit en bas de la barre latérale gauche, au-dessus des Paramètres.",
      'settings.panel': "Navigation de la barre latérale gauche",
      'settings.panelDesc': "Afficher l’icône gitgit dans la navigation gauche ; s’ouvre dans le panneau principal.",
      'settings.shortcut': "Raccourci clavier",
      'settings.shortcutDesc': "Par défaut : ⌘⇧G (Ctrl+Shift+G sous Windows/Linux).",
      'settings.advanced': "Avancé",
      'settings.advancedHint': "Itinéraire réseau",
      'settings.network': "Itinéraire réseau",
      'settings.networkDesc': "Automatique convient à la plupart des réseaux.",
      'settings.networkAuto': "Automatique",
      'settings.networkCn': "Relais national",
      'settings.networkGlobal': "Direct mondial",
      'settings.networkHint': "Changer l’itinéraire recharge gitgit.",
      'settings.reset': "Rétablir les valeurs par défaut",
      'settings.changelog': "Notes de version",
      'settings.shortcutCurrent': "Raccourci actuel : ",
      'settings.shortcutNone': "Non défini",
      'settings.shortcutRecord': "Modifier le raccourci",
      'settings.shortcutRecording': "Appuyez sur une nouvelle combinaison… (Échap pour annuler)",
      'settings.shortcutReset': "Réinitialiser le raccourci",
      'settings.shortcutNeedModifier': "Maintenez aussi Ctrl, Command ou Alt (sauf F1–F24).",
      'settings.shortcutUnsupported': "Cette touche n’est pas prise en charge. Essayez une autre combinaison.",
      'settings.shortcutConflict': "Une autre commande utilise cette combinaison. Essayez-en une autre.",
      'settings.shortcutSaved': "Raccourci mis à jour.",
      'settings.shortcutSaveFailed': "Échec de l’enregistrement. Réessayez.",
      'settings.shortcutNativeFailed': "L’enregistrement des raccourcis n’est pas disponible dans cet environnement.",
      'settings.shortcutDisabled': "Activez Raccourci clavier pour le personnaliser.",
      'panel.label': "gitgit",
      'native.loading': "Chargement de gitgit…",
      'native.loadError': "Impossible de charger la liste des tendances gitgit",
      'native.openWeb': "Ouvrir dans le navigateur",
      'native.mirror': "Réessayer via le miroir",
      'native.mirrorHint': "L’accès direct ne charge pas ? Essayez le miroir gitgit.pages.dev.",
      "native.bridgeTitle": "Aucun navigateur intégré n'est disponible ici",
      "native.bridgeDesc": "La page gitgit nécessite le navigateur intégré de DSH Desktop. Ouvrez plutôt gitgit dans le navigateur système ; les réglages ici restent enregistrés.",
      "native.loadErrorDetail": "La page intégrée n'a pas fini de se charger. Réessayez le miroir ou ouvrez-la dans votre navigateur.",
      'command.open': "Ouvrir gitgit",
      'command.disabled': "Le raccourci gitgit est désactivé dans les paramètres du plugin",
      'command.noSession': "Ouvrez d’abord une conversation",
      "ui.versionAndUpdateTitle": "Version et mises à jour",
      "ui.versionAndUpdateDesc": "Les mises à jour remplacent uniquement les fichiers du plugin ; les paramètres sont conservés.",
      "ui.versionUnavailable": "Le DSH en cours d’exécution n’a pas encore chargé cette version du plugin ; seule cette ligne peut donc être affichée. Redémarrez DSH pour voir la version active, le mode de mise à jour et le bouton de vérification.",
      "ui.versionRunning": "Version active {version}",
      "ui.versionLatest": "Dernière version {version}",
      "ui.versionLastCheck": "Dernière vérification {time}",
      "ui.versionUnknown": "Inconnue",
      "ui.timeJustNow": "à l’instant",
      "ui.timeMinutesAgo": "il y a {n} min",
      "ui.timeHoursAgo": "il y a {n} h",
      "ui.timeDaysAgo": "il y a {n} j",
      "ui.autoUpdateTitle": "Méthode de mise à jour",
      "ui.updateModeAutoDesc": "Vérifie et installe au démarrage de DSH. En cours d’utilisation, une vérification manuelle demande confirmation avant l’installation.",
      "ui.updateModeManualDesc": "N’installe rien au démarrage. En cours d’utilisation, une vérification manuelle demande confirmation avant l’installation.",
      "ui.updateModeAuto": "Mises à jour automatiques",
      "ui.updateModeManual": "Mises à jour manuelles",
      "ui.updateConfirm": "La version {version} est disponible. Mettre à jour le plugin maintenant ? Redémarrez DSH pour l’appliquer.",
      "ui.updateCheckNow": "Vérifier maintenant",
      "ui.updateChecking": "Vérification…",
      "ui.updateInstallNow": "Mettre à jour vers {version}",
      "ui.updateInstalling": "Mise à jour vers {version}…",
      "ui.updateAvailableNow": "La version {version} est prête ; vous pouvez la mettre à jour maintenant.",
      "ui.updateRollbackFailed": "Le retour à la version précédente a échoué, car aucune sauvegarde utilisable n’existe. Désinstallez puis réinstallez depuis la page des plugins.",
      "ui.updateHostOutdated": "Cette action n’a pas été exécutée : le DSH en cours utilise encore l’ancienne logique de mise à jour. Redémarrez DSH pour que le bouton fonctionne.",
      "ui.updateUpToDate": "À jour.",
      "ui.updateDisabled": "Les mises à jour automatiques sont indisponibles ici",
      "ui.updateDisabledWhy": "Les mises à jour automatiques nécessitent une installation dans le dossier des plugins DSH. Cette copie provient du code source ou d’un lien ; utilisez la commande de mise à jour d’origine.",
      "ui.updatePendingRestart": "Mise à jour vers {version} effectuée. Redémarrez DSH pour l’activer.",
      "ui.updateFailed": "La dernière mise à jour a échoué",
      "ui.updateFallbackWhy": "Si la nouvelle version pose problème, vous pouvez revenir à la précédente.",
      "ui.updateHoldWhy": "Vous avez bloqué cette version ; elle ne sera pas installée automatiquement.",
      "ui.updateErrorIncompleteDownload": "Le téléchargement était incomplet (connexion interrompue). Cette mise à jour a été abandonnée ; votre version reste intacte.",
      "ui.updateErrorIntegrityMismatch": "Le contrôle de sécurité du paquet de mise à jour a échoué ; la mise à jour a été abandonnée. Votre version reste intacte.",
      "ui.updateErrorDownloadFailed": "Impossible de joindre le serveur de mise à jour. Réessayez plus tard.",
      "ui.updateErrorTooLarge": "Le paquet de mise à jour était anormalement volumineux ; la mise à jour a été abandonnée.",
      "ui.updateErrorPayloadMismatch": "Le paquet de mise à jour ne correspondait pas à son numéro de version ; la mise à jour a été abandonnée.",
      "ui.updateErrorPayloadUnsafe": "Le paquet de mise à jour contenait un chemin de fichier inattendu ; la mise à jour a été abandonnée.",
      "ui.updateErrorCheckFailed": "La vérification de version a échoué, peut-être à cause du réseau.",
      "ui.updateErrorUnknown": "La mise à jour a échoué. Les détails figurent dans le journal de mise à jour.",
      "ui.updateRollback": "Revenir à la version précédente",
      "ui.updateRolledBack": "Retour à la version précédente {version} effectué.",
      "ui.updateDowngradePending": "La version sur le disque {version} est plus ancienne que la version en cours {running}. Redémarrez DSH pour revenir à {version}.",
      "ui.updateHeld": "La version {version} est bloquée et ne sera pas installée automatiquement.",
      "ui.updateAllowHeld": "Autoriser la mise à jour vers {version}",
      "ui.updateSourceTitle": "Source de mise à jour",
      "ui.updateSourceSelf": "Auto du plugin",
      "ui.updateSourceOfficial": "Officiel DSH",
      "ui.updateSourceDesc": "Par défaut, ce plugin déclenche les mises à jour automatiques : les installations npm sont écrites en toute sécurité par DSH avec les dépendances et le lockfile synchronisés ; les branches GitHub ou les hôtes plus anciens utilisent le moteur du plugin. Vous pouvez aussi passer à la page officielle DSH pour mettre à jour manuellement.",
      "ui.updateSourceOfficialShort": "Géré par la page officielle des plugins DSH ; ce plugin n'effectue plus de vérification ni de remplacement de fichiers.",
      "ui.updateSourceOfficialActive": "Pris en charge par les mises à jour officielles DSH",
      "ui.updateSourceOfficialDesc": "Ouvrez gitgit sur la page des plugins DSH, vérifiez la liste des versions et cliquez sur Mettre à jour. DSH n'installe pas les mises à jour en arrière-plan.",
      "ui.updateSourceUnavailable": "DSH ne gère pas cette installation (branche GitHub, copie source ou DSH plus ancien) ; seules les mises à jour automatiques du plugin sont disponibles.",
      "ui.updateAutoManaged": "Ce plugin planifie la mise à jour officielle DSH ; pnpm synchronise le profil et le lockfile, et le plugin ne réécrit jamais ses propres fichiers.",
      "ui.updateAutoPending": "La version {version} est disponible et sera installée automatiquement par le programme de mise à jour officiel de DSH.",
      "ui.updateHostGitTitle": "Les installations Git épinglées sur un commit sont gérées par DSH",
      "ui.updateHostGitNotice": "Ce plugin ne peut pas lister les versions Git et ne réécrit pas de fichiers ; vérifiez les mises à jour sur la page des plugins DSH.",
      "ui.updateOwnerBlockedTitle": "Cette installation est épinglée par le gestionnaire de paquets",
      "ui.updateOwnerBlockedDesc": "La dépendance du profil ({spec}) fait que le gestionnaire de paquets restaure sa propre résolution ; ce plugin ne forcera aucune écriture. Mettez à jour depuis la page des plugins DSH ou avec la commande d'installation d'origine.",
      "ui.updateProbePendingTitle": "Cette installation npm doit être mise à jour par DSH",
      "ui.updateProbePendingDesc": "L'interface de mise à jour de DSH est temporairement indisponible. Ce plugin ne réécrira pas node_modules directement et réessaiera en arrière-plan ; vous pouvez aussi vérifier les mises à jour plus tard sur la page des plugins DSH.",
      "ui.updateRetry": "Réessayer",
    };
    const ja = {
      'action.open': "gitgit を開く",
      'action.failed': "gitgit を開けませんでした。プラグイン → gitgit から再試行してください。",
      'settings.opening': "開く場所",
      'settings.openingDesc': "会話トップバーのボタン、左サイドバー下部の入口、ショートカットはすべてここで指定した場所に gitgit を開きます。",
      'settings.launchSide': "右サイドバー",
      'settings.launchMain': "メインパネル",
      'settings.launchExternal': "システムブラウザー",
      'settings.openNow': "gitgit を開く",
      'settings.entries': "入口",
      'settings.topbar': "会話トップバー",
      'settings.topbarDesc': "会話トップバーの右側に gitgit ボタンを表示します。",
      'settings.sidebar': "左サイドバー下部",
      'settings.sidebarDesc': "左サイドバーの下部、設定の上に gitgit の入口を表示します。",
      'settings.panel': "左サイドバーのナビゲーション",
      'settings.panelDesc': "左サイドバーのナビゲーションに gitgit アイコンを表示し、クリックでメインパネルに開きます。",
      'settings.shortcut': "キーボードショートカット",
      'settings.shortcutDesc': "既定：⌘⇧G（Windows / Linux は Ctrl+Shift+G）。",
      'settings.advanced': "詳細設定",
      'settings.advancedHint': "ネットワーク経路",
      'settings.network': "ネットワーク経路",
      'settings.networkDesc': "ほとんどの環境では「自動」のままで問題ありません。",
      'settings.networkAuto': "自動",
      'settings.networkCn': "国内リレー",
      'settings.networkGlobal': "グローバル直結",
      'settings.networkHint': "経路を変更すると gitgit を再読み込みします。",
      'settings.reset': "既定値に戻す",
      'settings.changelog': "更新履歴",
      'settings.shortcutCurrent': "現在のショートカット：",
      'settings.shortcutNone': "未設定",
      'settings.shortcutRecord': "ショートカットを変更",
      'settings.shortcutRecording': "新しい組み合わせを押してください…（Esc でキャンセル）",
      'settings.shortcutReset': "ショートカットを初期化",
      'settings.shortcutNeedModifier': "Ctrl・Command・Alt のいずれかも押してください（F1–F24 を除く）。",
      'settings.shortcutUnsupported': "このキーには対応していません。別の組み合わせを試してください。",
      'settings.shortcutConflict': "この組み合わせは他のコマンドで使用されています。別の組み合わせを選んでください。",
      'settings.shortcutSaved': "ショートカットを更新しました。",
      'settings.shortcutSaveFailed': "保存できませんでした。再試行してください。",
      'settings.shortcutNativeFailed': "この環境ではショートカットを記録できません。",
      'settings.shortcutDisabled': "「キーボードショートカット」をオンにすると変更できます。",
      'panel.label': "gitgit",
      'native.loading': "gitgit を読み込み中…",
      'native.loadError': "gitgit の人気リストを読み込めませんでした",
      'native.openWeb': "ブラウザーで開く",
      'native.mirror': "ミラーで再試行",
      'native.mirrorHint': "直接開けない場合は gitgit.pages.dev のミラーをお試しください。",
      "native.bridgeTitle": "この環境には内蔵ブラウザーがありません",
      "native.bridgeDesc": "gitgit ページを開くには DSH デスクトップの内蔵ブラウザーが必要です。代わりにシステムのブラウザーで gitgit を開いてください。ここの設定は保存されます。",
      "native.loadErrorDetail": "内蔵ページを読み込めませんでした。ミラーを再試行するか、ブラウザーで開いてください。",
      'command.open': "gitgit を開く",
      'command.disabled': "gitgit のショートカットはプラグイン設定で無効になっています",
      'command.noSession': "先に会話を開いてください",
      "ui.versionAndUpdateTitle": "バージョンと更新",
      "ui.versionAndUpdateDesc": "更新ではプラグイン自身のファイルだけを置き換えます。設定は変更しません。",
      "ui.versionUnavailable": "実行中の DSH はこのバージョンのプラグインをまだ読み込んでいないため、ここにはこの行だけが表示されます。DSH を再起動すると、実行中のバージョン、更新方式、確認ボタンが表示されます。",
      "ui.versionRunning": "実行中のバージョン {version}",
      "ui.versionLatest": "最新バージョン {version}",
      "ui.versionLastCheck": "最終確認 {time}",
      "ui.versionUnknown": "不明",
      "ui.timeJustNow": "たった今",
      "ui.timeMinutesAgo": "{n} 分前",
      "ui.timeHoursAgo": "{n} 時間前",
      "ui.timeDaysAgo": "{n} 日前",
      "ui.autoUpdateTitle": "更新方式",
      "ui.updateModeAutoDesc": "DSH の起動時に確認してインストールします。使用中に手動で確認した場合は、インストール前に確認します。",
      "ui.updateModeManualDesc": "起動時にはインストールしません。使用中に手動で確認した場合は、インストール前に確認します。",
      "ui.updateModeAuto": "自動更新",
      "ui.updateModeManual": "手動更新",
      "ui.updateConfirm": "バージョン {version} が利用可能です。今すぐプラグインを更新しますか？適用するには DSH を再起動してください。",
      "ui.updateCheckNow": "今すぐ確認",
      "ui.updateChecking": "確認中…",
      "ui.updateInstallNow": "{version} に更新",
      "ui.updateInstalling": "{version} に更新中…",
      "ui.updateAvailableNow": "バージョン {version} の準備ができました。今すぐ更新できます。",
      "ui.updateRollbackFailed": "利用できるバックアップがないため、元のバージョンに戻せませんでした。プラグインページでアンインストールしてから再インストールしてください。",
      "ui.updateHostOutdated": "この操作は実行されませんでした。実行中の DSH に古い更新処理が残っています。DSH を再起動するとボタンが使えるようになります。",
      "ui.updateUpToDate": "最新です。",
      "ui.updateDisabled": "この環境では自動更新を利用できません",
      "ui.updateDisabledWhy": "自動更新には DSH のプラグインディレクトリへのインストールが必要です。このコピーはソースコードまたはリンクから導入されているため、元の更新コマンドを使ってください。",
      "ui.updatePendingRestart": "{version} に更新しました。有効にするには DSH を再起動してください。",
      "ui.updateFailed": "前回の更新に失敗しました",
      "ui.updateFallbackWhy": "新しいバージョンに問題がある場合は、前のバージョンに戻せます。",
      "ui.updateHoldWhy": "このバージョンの更新を保留したため、自動ではインストールされません。",
      "ui.updateErrorIncompleteDownload": "ダウンロードが不完全でした（接続が切れました）。今回の更新は中止し、現在のバージョンは変更していません。",
      "ui.updateErrorIntegrityMismatch": "更新パッケージが安全性チェックに合格しなかったため、更新を中止しました。現在のバージョンは変更していません。",
      "ui.updateErrorDownloadFailed": "更新サーバーに接続できませんでした。しばらくしてから再試行してください。",
      "ui.updateErrorTooLarge": "更新パッケージが異常に大きいため、更新を中止しました。",
      "ui.updateErrorPayloadMismatch": "更新パッケージの内容とバージョン番号が一致しないため、更新を中止しました。",
      "ui.updateErrorPayloadUnsafe": "更新パッケージに想定外のファイルパスが含まれていたため、更新を中止しました。",
      "ui.updateErrorCheckFailed": "バージョンの確認に失敗しました。ネットワークの問題の可能性があります。",
      "ui.updateErrorUnknown": "更新に失敗しました。詳しくは更新ログを確認してください。",
      "ui.updateRollback": "前のバージョンに戻す",
      "ui.updateRolledBack": "前のバージョン {version} に戻しました。",
      "ui.updateDowngradePending": "ディスク上のバージョン {version} は実行中の {running} より古いです。DSH を再起動すると {version} に戻ります。",
      "ui.updateHeld": "バージョン {version} は保留中のため、自動ではインストールされません。",
      "ui.updateAllowHeld": "{version} への更新を許可",
      "ui.updateSourceTitle": "更新元",
      "ui.updateSourceSelf": "プラグイン自動",
      "ui.updateSourceOfficial": "DSH 公式",
      "ui.updateSourceDesc": "既定の自動更新はこのプラグインが開始します。npm インストールは DSH が安全に書き込み、依存関係と lock を同期します。GitHub ブランチや旧ホストではプラグイン自身がファイルを置き換えます。DSH 公式ページで手動更新に切り替えることもできます。",
      "ui.updateSourceOfficialShort": "DSH 公式プラグインページが担当し、このプラグインは確認やファイル置き換えを行いません。",
      "ui.updateSourceOfficialActive": "DSH 公式更新に任せています",
      "ui.updateSourceOfficialDesc": "DSH のプラグインページで gitgit を開き、バージョン一覧を確認して更新を押してください。DSH はバックグラウンドで自動インストールしません。",
      "ui.updateSourceUnavailable": "このインストールは DSH の管理対象外です（GitHub ブランチ、ソース、旧版 DSH）。プラグインの自動更新のみ使えます。",
      "ui.updateAutoManaged": "このプラグインが DSH 公式更新を定期実行し、profile と lock は pnpm が同期します。プラグイン自身はファイルを書き換えません。",
      "ui.updateAutoPending": "バージョン {version} が見つかりました。DSH 公式更新で自動的にインストールされます。",
      "ui.updateHostGitTitle": "固定コミットの Git インストールは DSH が管理します",
      "ui.updateHostGitNotice": "このプラグインは Git のバージョン一覧を取得せず、ファイルも書き換えません。DSH プラグインページで更新を確認してください。",
      "ui.updateOwnerBlockedTitle": "このインストールはパッケージマネージャーに固定されています",
      "ui.updateOwnerBlockedDesc": "profile の依存指定（{spec}）によりパッケージマネージャーが元の解決結果を復元するため、このプラグインは強制書き込みをしません。DSH プラグインページまたは元のインストールコマンドで更新してください。",
      "ui.updateProbePendingTitle": "この npm インストールは DSH による更新が必要です",
      "ui.updateProbePendingDesc": "DSH の更新インターフェースが一時的に利用できません。このプラグインは node_modules を直接書き換えず、バックグラウンドで再試行します。後で DSH プラグインページから更新を確認することもできます。",
      "ui.updateRetry": "再試行",
    };
    const pt = {
      'action.open': "Abrir o gitgit",
      'action.failed': "Não foi possível abrir o gitgit. Tente de novo em Plugins → gitgit.",
      'settings.opening': "Abrir em",
      'settings.openingDesc': "O botão da barra da conversa, a entrada inferior da barra lateral esquerda e o atalho abrem o gitgit aqui.",
      'settings.launchSide': "Barra lateral direita",
      'settings.launchMain': "Painel principal",
      'settings.launchExternal': "Navegador do sistema",
      'settings.openNow': "Abrir gitgit",
      'settings.entries': "Pontos de entrada",
      'settings.topbar': "Barra da conversa",
      'settings.topbarDesc': "Mostrar um botão do gitgit à direita da barra da conversa.",
      'settings.sidebar': "Rodapé da barra lateral esquerda",
      'settings.sidebarDesc': "Mostrar uma entrada do gitgit no fim da barra lateral esquerda, acima de Configurações.",
      'settings.panel': "Navegação da barra lateral esquerda",
      'settings.panelDesc': "Mostrar o ícone do gitgit na navegação esquerda; abre no painel principal.",
      'settings.shortcut': "Atalho de teclado",
      'settings.shortcutDesc': "Padrão: ⌘⇧G (Ctrl+Shift+G no Windows/Linux).",
      'settings.advanced': "Avançado",
      'settings.advancedHint': "Rota de rede",
      'settings.network': "Rota de rede",
      'settings.networkDesc': "Automático é a melhor opção para a maioria das redes.",
      'settings.networkAuto': "Automático",
      'settings.networkCn': "Relay doméstico",
      'settings.networkGlobal': "Direto global",
      'settings.networkHint': "Alterar a rota recarrega o gitgit.",
      'settings.reset': "Restaurar padrões",
      'settings.changelog': "Notas da versão",
      'settings.shortcutCurrent': "Atalho atual: ",
      'settings.shortcutNone': "Não definido",
      'settings.shortcutRecord': "Alterar atalho",
      'settings.shortcutRecording': "Pressione uma nova combinação… (Esc para cancelar)",
      'settings.shortcutReset': "Redefinir atalho",
      'settings.shortcutNeedModifier': "Segure também Ctrl, Command ou Alt (exceto F1–F24).",
      'settings.shortcutUnsupported': "Essa tecla não é suportada. Tente outra combinação.",
      'settings.shortcutConflict': "Outro comando usa essa combinação. Tente outra.",
      'settings.shortcutSaved': "Atalho atualizado.",
      'settings.shortcutSaveFailed': "Não foi possível salvar. Tente de novo.",
      'settings.shortcutNativeFailed': "A gravação de atalhos não está disponível neste ambiente.",
      'settings.shortcutDisabled': "Ative Atalho de teclado para personalizar.",
      'panel.label': "gitgit",
      'native.loading': "Carregando gitgit…",
      'native.loadError': "Não foi possível carregar a lista de tendências do gitgit",
      'native.openWeb': "Abrir no navegador",
      'native.mirror': "Tentar pelo espelho",
      'native.mirrorHint': "A entrada direta não carrega? Tente o espelho gitgit.pages.dev.",
      "native.bridgeTitle": "Não há navegador integrado disponível aqui",
      "native.bridgeDesc": "A página do gitgit precisa do navegador integrado do DSH Desktop. Abra o gitgit no navegador do sistema; as configurações aqui continuam salvas.",
      "native.loadErrorDetail": "A página integrada não terminou de carregar. Tente o espelho novamente ou abra no navegador.",
      'command.open': "Abrir gitgit",
      'command.disabled': "O atalho do gitgit está desativado nas configurações do plugin",
      'command.noSession': "Abra uma conversa primeiro",
      "ui.versionAndUpdateTitle": "Versão e atualizações",
      "ui.versionAndUpdateDesc": "As atualizações substituem apenas os arquivos do plugin; as configurações não são alteradas.",
      "ui.versionUnavailable": "O DSH em execução ainda não carregou esta versão do plugin, então apenas esta linha pode ser exibida. Reinicie o DSH para ver a versão ativa, o modo de atualização e o botão de verificação.",
      "ui.versionRunning": "Versão em execução {version}",
      "ui.versionLatest": "Versão mais recente {version}",
      "ui.versionLastCheck": "Última verificação {time}",
      "ui.versionUnknown": "Desconhecida",
      "ui.timeJustNow": "agora mesmo",
      "ui.timeMinutesAgo": "há {n} min",
      "ui.timeHoursAgo": "há {n} h",
      "ui.timeDaysAgo": "há {n} dias",
      "ui.autoUpdateTitle": "Método de atualização",
      "ui.updateModeAutoDesc": "Verifica e instala ao iniciar o DSH. Durante o uso, a verificação manual pede confirmação antes de instalar.",
      "ui.updateModeManualDesc": "Não instala ao iniciar. Durante o uso, a verificação manual pede confirmação antes de instalar.",
      "ui.updateModeAuto": "Atualizações automáticas",
      "ui.updateModeManual": "Atualizações manuais",
      "ui.updateConfirm": "A versão {version} está disponível. Atualizar o plugin agora? Reinicie o DSH para aplicar.",
      "ui.updateCheckNow": "Verificar agora",
      "ui.updateChecking": "Verificando…",
      "ui.updateInstallNow": "Atualizar para {version}",
      "ui.updateInstalling": "Atualizando para {version}…",
      "ui.updateAvailableNow": "A versão {version} está pronta; você pode atualizar agora.",
      "ui.updateRollbackFailed": "Não foi possível voltar à versão anterior porque não há um backup utilizável. Desinstale e reinstale pela página de plugins.",
      "ui.updateHostOutdated": "Esta ação não foi executada: o DSH em execução ainda usa a lógica antiga de atualização. Reinicie o DSH para que o botão funcione.",
      "ui.updateUpToDate": "Está atualizado.",
      "ui.updateDisabled": "Atualizações automáticas indisponíveis aqui",
      "ui.updateDisabledWhy": "As atualizações automáticas exigem que o plugin esteja instalado no diretório de plugins do DSH. Esta cópia veio do código-fonte ou de um link; use o comando original de atualização.",
      "ui.updatePendingRestart": "Atualizado para {version}. Reinicie o DSH para ativar.",
      "ui.updateFailed": "A última atualização falhou",
      "ui.updateFallbackWhy": "Se a nova versão apresentar problemas, você pode voltar à anterior.",
      "ui.updateHoldWhy": "Você bloqueou esta versão, então ela não será instalada automaticamente.",
      "ui.updateErrorIncompleteDownload": "O download ficou incompleto (a conexão caiu). A atualização foi abandonada, e sua versão não foi alterada.",
      "ui.updateErrorIntegrityMismatch": "O pacote de atualização falhou na verificação de segurança e foi descartado. Sua versão não foi alterada.",
      "ui.updateErrorDownloadFailed": "Não foi possível acessar o servidor de atualizações. Tente mais tarde.",
      "ui.updateErrorTooLarge": "O pacote de atualização era muito grande e foi descartado.",
      "ui.updateErrorPayloadMismatch": "O pacote não correspondia ao número da versão e foi descartado.",
      "ui.updateErrorPayloadUnsafe": "O pacote continha um caminho de arquivo inesperado e foi descartado.",
      "ui.updateErrorCheckFailed": "A verificação de versão falhou, possivelmente por um problema de rede.",
      "ui.updateErrorUnknown": "A atualização falhou. Consulte os detalhes no log de atualização.",
      "ui.updateRollback": "Voltar à versão anterior",
      "ui.updateRolledBack": "Restaurada a versão anterior {version}.",
      "ui.updateDowngradePending": "A versão no disco {version} é anterior à versão em execução {running}. Reinicie o DSH para voltar para {version}.",
      "ui.updateHeld": "A versão {version} está bloqueada e não será instalada automaticamente.",
      "ui.updateAllowHeld": "Permitir atualização para {version}",
      "ui.updateSourceTitle": "Origem da atualização",
      "ui.updateSourceSelf": "Automático do plugin",
      "ui.updateSourceOfficial": "Oficial do DSH",
      "ui.updateSourceDesc": "Por padrão, este plugin dispara as atualizações automáticas: instalações npm são gravadas com segurança pelo DSH, com dependências e lockfile sincronizados; branches do GitHub ou hosts antigos usam o atualizador do plugin. Você também pode mudar para a página oficial do DSH para atualizar manualmente.",
      "ui.updateSourceOfficialShort": "Tratado pela página oficial de plugins do DSH; este plugin deixa de verificar e substituir seus arquivos.",
      "ui.updateSourceOfficialActive": "Tratado pelas atualizações oficiais do DSH",
      "ui.updateSourceOfficialDesc": "Abra o gitgit na página de plugins do DSH, confira a lista de versões e clique em Atualizar. O DSH não instala atualizações em segundo plano.",
      "ui.updateSourceUnavailable": "O DSH não gerencia esta instalação (branch do GitHub, cópia do código ou DSH antigo), então só estão disponíveis as atualizações automáticas do plugin.",
      "ui.updateAutoManaged": "Este plugin agenda a atualização oficial do DSH; o pnpm sincroniza o perfil e o lockfile, e o plugin nunca reescreve seus próprios arquivos.",
      "ui.updateAutoPending": "A versão {version} está disponível e será instalada automaticamente pelo atualizador oficial do DSH.",
      "ui.updateHostGitTitle": "Instalações Git com commit fixo são gerenciadas pelo DSH",
      "ui.updateHostGitNotice": "Este plugin não lista versões do Git nem reescreve arquivos; verifique atualizações na página de plugins do DSH.",
      "ui.updateOwnerBlockedTitle": "O gerenciador de pacotes fixa esta instalação",
      "ui.updateOwnerBlockedDesc": "A dependência no perfil ({spec}) faz o gerenciador de pacotes restaurar a própria resolução, então este plugin não forçará gravações. Atualize pela página de plugins do DSH ou com o comando de instalação original.",
      "ui.updateProbePendingTitle": "Esta instalação npm precisa ser atualizada pelo DSH",
      "ui.updateProbePendingDesc": "A interface de atualização do DSH está temporariamente indisponível. Este plugin não reescreverá node_modules diretamente e tentará novamente em segundo plano; você também pode verificar atualizações mais tarde na página de plugins do DSH.",
      "ui.updateRetry": "Tentar novamente",
    };
    const ru = {
      'action.open': "Открыть gitgit",
      'action.failed': "Не удалось открыть gitgit. Повторите в разделе «Плагины → gitgit».",
      'settings.opening': "Открывать в",
      'settings.openingDesc': "Кнопка в верхней панели диалога, нижний пункт левой боковой панели и сочетание клавиш открывают gitgit в выбранном месте.",
      'settings.launchSide': "Правая боковая панель",
      'settings.launchMain': "Главная панель",
      'settings.launchExternal': "Системный браузер",
      'settings.openNow': "Открыть gitgit",
      'settings.entries': "Точки входа",
      'settings.topbar': "Верхняя панель диалога",
      'settings.topbarDesc': "Показать кнопку gitgit справа в верхней панели диалога.",
      'settings.sidebar': "Низ левой боковой панели",
      'settings.sidebarDesc': "Показать пункт gitgit внизу левой боковой панели, над настройками.",
      'settings.panel': "Навигация левой боковой панели",
      'settings.panelDesc': "Показать значок gitgit в навигации слева; открывает главную панель.",
      'settings.shortcut': "Сочетание клавиш",
      'settings.shortcutDesc': "По умолчанию: ⌘⇧G (Ctrl+Shift+G в Windows/Linux).",
      'settings.advanced': "Дополнительно",
      'settings.advancedHint': "Сетевой маршрут",
      'settings.network': "Сетевой маршрут",
      'settings.networkDesc': "Для большинства сетей подходит «Авто».",
      'settings.networkAuto': "Авто",
      'settings.networkCn': "Локальный ретранслятор",
      'settings.networkGlobal': "Глобальный прямой",
      'settings.networkHint': "Смена маршрута перезагружает gitgit.",
      'settings.reset': "Сбросить настройки",
      'settings.changelog': "Список изменений",
      'settings.shortcutCurrent': "Текущее сочетание: ",
      'settings.shortcutNone': "Не задано",
      'settings.shortcutRecord': "Изменить сочетание",
      'settings.shortcutRecording': "Нажмите новую комбинацию… (Esc — отмена)",
      'settings.shortcutReset': "Сбросить сочетание",
      'settings.shortcutNeedModifier': "Удерживайте также Ctrl, Command или Alt (кроме F1–F24).",
      'settings.shortcutUnsupported': "Эта клавиша не поддерживается. Попробуйте другое сочетание.",
      'settings.shortcutConflict': "Это сочетание занято другой командой. Выберите другое.",
      'settings.shortcutSaved': "Сочетание обновлено.",
      'settings.shortcutSaveFailed': "Не удалось сохранить. Попробуйте ещё раз.",
      'settings.shortcutNativeFailed': "Запись сочетаний недоступна в этой среде.",
      'settings.shortcutDisabled': "Включите «Сочетание клавиш», чтобы настроить его.",
      'panel.label': "gitgit",
      'native.loading': "Загрузка gitgit…",
      'native.loadError': "Не удалось загрузить список популярного в gitgit",
      'native.openWeb': "Открыть в браузере",
      'native.mirror': "Повторить через зеркало",
      'native.mirrorHint': "Прямой адрес не загружается? Попробуйте зеркало gitgit.pages.dev.",
      "native.bridgeTitle": "В этой среде нет встроенного браузера",
      "native.bridgeDesc": "Для страницы gitgit нужен встроенный браузер DSH Desktop. Откройте gitgit в системном браузере; настройки здесь всё равно сохранятся.",
      "native.loadErrorDetail": "Встроенная страница не загрузилась. Повторите попытку через зеркало или откройте её в браузере.",
      'command.open': "Открыть gitgit",
      'command.disabled': "Сочетание клавиш gitgit отключено в настройках плагина",
      'command.noSession': "Сначала откройте диалог",
      "ui.versionAndUpdateTitle": "Версия и обновления",
      "ui.versionAndUpdateDesc": "Обновления заменяют только файлы плагина; настройки сохраняются.",
      "ui.versionUnavailable": "Запущенный DSH ещё не загрузил эту версию плагина, поэтому здесь показана только эта строка. Перезапустите DSH: появятся текущая версия, режим обновления и кнопка проверки.",
      "ui.versionRunning": "Запущенная версия {version}",
      "ui.versionLatest": "Последняя версия {version}",
      "ui.versionLastCheck": "Последняя проверка {time}",
      "ui.versionUnknown": "Неизвестна",
      "ui.timeJustNow": "только что",
      "ui.timeMinutesAgo": "{n} мин назад",
      "ui.timeHoursAgo": "{n} ч назад",
      "ui.timeDaysAgo": "{n} д назад",
      "ui.autoUpdateTitle": "Способ обновления",
      "ui.updateModeAutoDesc": "Проверяет и устанавливает при запуске DSH. Во время работы ручная проверка запрашивает подтверждение перед установкой.",
      "ui.updateModeManualDesc": "Не устанавливает при запуске. Во время работы ручная проверка запрашивает подтверждение перед установкой.",
      "ui.updateModeAuto": "Автоматические обновления",
      "ui.updateModeManual": "Ручные обновления",
      "ui.updateConfirm": "Доступна версия {version}. Обновить плагин сейчас? Для применения перезапустите DSH.",
      "ui.updateCheckNow": "Проверить сейчас",
      "ui.updateChecking": "Проверка…",
      "ui.updateInstallNow": "Обновить до {version}",
      "ui.updateInstalling": "Обновление до {version}…",
      "ui.updateAvailableNow": "Версия {version} готова; можно обновить сейчас.",
      "ui.updateRollbackFailed": "Откат не удался: нет пригодной резервной копии. Удалите и установите плагин заново на странице плагинов.",
      "ui.updateHostOutdated": "Действие не выполнено: запущенный DSH использует старую логику обновления. Перезапустите DSH, чтобы кнопка заработала.",
      "ui.updateUpToDate": "Установлена последняя версия.",
      "ui.updateDisabled": "Автоматические обновления здесь недоступны",
      "ui.updateDisabledWhy": "Для автоматических обновлений плагин должен быть установлен в папку плагинов DSH. Эта копия запущена из исходников или по ссылке; используйте исходную команду обновления.",
      "ui.updatePendingRestart": "Обновлено до {version}. Перезапустите DSH для активации.",
      "ui.updateFailed": "Последнее обновление не удалось",
      "ui.updateFallbackWhy": "Если новая версия работает неправильно, можно вернуться к предыдущей.",
      "ui.updateHoldWhy": "Вы отложили эту версию, поэтому она не установится автоматически.",
      "ui.updateErrorIncompleteDownload": "Загрузка неполная (соединение прервано). Обновление отменено, текущая версия сохранена.",
      "ui.updateErrorIntegrityMismatch": "Пакет обновления не прошёл проверку безопасности и был отклонён. Текущая версия сохранена.",
      "ui.updateErrorDownloadFailed": "Не удалось связаться с сервером обновлений. Повторите попытку позже.",
      "ui.updateErrorTooLarge": "Пакет обновления необычно большой и был отклонён.",
      "ui.updateErrorPayloadMismatch": "Пакет не соответствовал номеру версии и был отклонён.",
      "ui.updateErrorPayloadUnsafe": "Пакет содержал неожиданный путь к файлу и был отклонён.",
      "ui.updateErrorCheckFailed": "Проверка версии не удалась, возможно, из-за сети.",
      "ui.updateErrorUnknown": "Обновление не удалось. Подробности в журнале обновления.",
      "ui.updateRollback": "Откатить к предыдущей версии",
      "ui.updateRolledBack": "Восстановлена предыдущая версия {version}.",
      "ui.updateDowngradePending": "Версия на диске {version} старше запущенной версии {running}. Перезапустите DSH, чтобы вернуться к {version}.",
      "ui.updateHeld": "Версия {version} отложена и не будет установлена автоматически.",
      "ui.updateAllowHeld": "Разрешить обновление до {version}",
      "ui.updateSourceTitle": "Источник обновлений",
      "ui.updateSourceSelf": "Автообновление плагином",
      "ui.updateSourceOfficial": "Официальное DSH",
      "ui.updateSourceDesc": "По умолчанию автоматические обновления запускает этот плагин: установки из npm безопасно записывает DSH, синхронизируя зависимости и lock-файл; ветки GitHub и старые хосты обновляет сам плагин. Можно также перейти на официальную страницу DSH для ручного обновления.",
      "ui.updateSourceOfficialShort": "Обновлением занимается официальная страница плагинов DSH; этот плагин больше не проверяет и не заменяет свои файлы.",
      "ui.updateSourceOfficialActive": "Передано официальным обновлениям DSH",
      "ui.updateSourceOfficialDesc": "Откройте gitgit на странице плагинов DSH, проверьте список версий и нажмите «Обновить». DSH не устанавливает обновления в фоновом режиме.",
      "ui.updateSourceUnavailable": "DSH не управляет этой установкой (ветка GitHub, копия исходников или старый DSH), поэтому доступны только автоматические обновления плагина.",
      "ui.updateAutoManaged": "Плагин планирует официальное обновление DSH; pnpm синхронизирует профиль и lock-файл, а сам плагин не перезаписывает свои файлы.",
      "ui.updateAutoPending": "Доступна версия {version}; её автоматически установит официальный обновлятор DSH.",
      "ui.updateHostGitTitle": "Git-установками с закреплённым коммитом управляет DSH",
      "ui.updateHostGitNotice": "Плагин не может получить список Git-версий и не перезаписывает файлы; проверяйте обновления на странице плагинов DSH.",
      "ui.updateOwnerBlockedTitle": "Эта установка закреплена менеджером пакетов",
      "ui.updateOwnerBlockedDesc": "Зависимость в профиле ({spec}) заставляет менеджер пакетов восстановить своё разрешение, поэтому плагин не будет принудительно записывать файлы. Обновитесь на странице плагинов DSH или исходной командой установки.",
      "ui.updateProbePendingTitle": "Это npm-установку должен обновлять DSH",
      "ui.updateProbePendingDesc": "Интерфейс обновлений DSH временно недоступен. Плагин не будет напрямую перезаписывать node_modules и повторит попытку в фоне; также можно позже проверить обновления на странице плагинов DSH.",
      "ui.updateRetry": "Повторить",
    };
    const CSS = [
      '.gg-mark{display:block;flex:none}',
      '.gg-brand{font-family:ui-serif,"New York",Georgia,"Songti SC",serif;font-weight:800;letter-spacing:-.02em;line-height:1.25}',
      '.gg-webfeed{position:relative;box-sizing:border-box;width:100%;min-height:320px;margin:0;padding:0;overflow:hidden;border-radius:0;background:transparent}',
      '.gg-webfeed-view{display:flex;width:100%;height:100%;border:0;border-radius:0;overflow:hidden;background:transparent}',
      '.gg-sidefeed{display:flex;flex:1 1 auto;min-height:0;width:100%;height:100%}',
      '.gg-webfeed.gg-webfeed-side{flex:1 1 auto;height:100%;min-height:0}',
      '.gg-webfeed-loading{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-secondary);font-size:13px;pointer-events:none}',
      '.gg-webfeed-error{box-sizing:border-box;padding:48px 28px;color:var(--dsw-alias-label-primary)}',
      '.gg-webfeed-detail{margin:8px 0 14px;font-size:12px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}',
      '.gg-webfeed-actions{display:flex;flex-wrap:wrap;gap:8px}',
      '.gg-tb{position:relative;display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 8px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;line-height:1;white-space:nowrap;cursor:pointer}',
      '.gg-tb:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
      '.gg-tb:active{background:var(--dsw-alias-interactive-bg-active)}',
      '.gg-tb:focus-visible,.gg-side:focus-visible,.gg-switch:focus-visible,.gg-btn:focus-visible,.gg-nbtn:focus-visible,.gg-toast:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}',
      '@container (max-width: 520px){.gg-tb{padding:0 5px}.gg-tb-label{font-size:12px}}',
      '.gg-tb:hover::after,.gg-tb:focus-visible::after{content:attr(aria-label);position:absolute;top:calc(100% + 6px);right:0;z-index:50;padding:4px 8px;border-radius:6px;background:var(--dsw-alias-bg-overlay);border:.5px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary);font-size:12px;line-height:18px;white-space:nowrap;pointer-events:none}',
      '.gg-settings{display:flex;flex-direction:column;gap:16px;width:100%;padding-bottom:0;container-type:inline-size;color:var(--dsw-alias-label-primary);font-size:14px;line-height:22px}',
      '.gg-card{border:.5px solid var(--dsw-alias-settings-card-stroke);border-radius:var(--dsw-radius-xl);padding:0 16px;background:var(--dsw-alias-settings-card-fill)}',
      '.gg-card-title{margin:16px 0 0;font-size:14px;font-weight:500;line-height:22px;color:var(--dsw-alias-label-primary)}',
      '.gg-card-head{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 0 4px}',
      '.gg-card-head .gg-card-title{margin:0}',
      '.gg-card-head .gg-btn{flex:none}',
      '.gg-card-desc{margin:4px 0 12px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}',
      '.gg-card-note{margin:8px 0 16px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}',
      '.gg-row{display:flex;align-items:center;gap:24px;padding:16px 0}',
      '.gg-card-title+.gg-row{padding-top:8px}',
      '.gg-row+.gg-row{border-top:.5px solid var(--dsw-alias-border-l2)}',
      '.gg-row-text{flex:1;min-width:0}',
      '.gg-row-title{margin:0;font-size:14px;font-weight:400;line-height:22px;color:var(--dsw-alias-label-primary)}',
      '.gg-row-desc{margin-top:4px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}',
      '.gg-mode,.gg-seg{display:grid;grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:2px;padding:4px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-interactive-bg-hover)}',
      '.gg-mode{margin:0 0 16px}',
      '.gg-seg{width:280px;max-width:100%;margin:0;flex:none}',
      '.gg-mode-btn,.gg-seg-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;width:100%;height:28px;min-height:0;padding:0 12px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;font-weight:500;line-height:20px;white-space:nowrap;cursor:pointer;transition:background-color 120ms ease,color 120ms ease,box-shadow 120ms ease}',
      '@media (hover:hover){.gg-mode-btn:hover,.gg-seg-btn:hover{background:transparent;color:var(--dsw-alias-label-primary)}}',
      '.gg-mode-btn[aria-pressed="true"],.gg-seg-btn[aria-pressed="true"]{border-color:transparent;background:var(--dsw-alias-bg-layer-1);box-shadow:var(--dsw-elevation-soft);color:var(--dsw-alias-label-primary);font-weight:500}',
      '.gg-card-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:12px 0 16px}',
      '.gg-advanced-summary{display:flex;align-items:center;gap:8px;padding:14px 0;list-style:none;cursor:pointer}',
      '.gg-advanced-summary::-webkit-details-marker{display:none}',
      '.gg-advanced-title{font-size:14px;font-weight:500;line-height:22px;color:var(--dsw-alias-label-secondary)}',
      '.gg-advanced-hint{margin-left:auto;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}',
      '.gg-chevron{flex:none;color:var(--dsw-alias-label-tertiary);transition:transform 150ms ease}',
      '.gg-advanced[open] .gg-advanced-summary{padding-bottom:8px}',
      '.gg-advanced[open] .gg-advanced-title{color:var(--dsw-alias-label-primary)}',
      '.gg-advanced[open] .gg-chevron{transform:rotate(180deg)}',
      '@media (hover:hover){.gg-advanced-summary:hover .gg-advanced-title{color:var(--dsw-alias-label-primary)}}',
      '.gg-advanced-body{display:flex;flex-direction:column;padding:14px 0 16px;border-top:.5px solid var(--dsw-alias-border-l2)}',
      '.gg-subsection{display:flex;flex-direction:column}',
      '.gg-subsection+.gg-subsection{margin-top:16px;padding-top:16px;border-top:.5px solid var(--dsw-alias-border-l2)}',
      '.gg-subhead{margin:0;font-size:13px;font-weight:500;line-height:20px;color:var(--dsw-alias-label-primary)}',
      '.gg-subdesc{margin:4px 0 0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}',
      '.gg-subnote{margin:8px 0 0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}',
      '.gg-side{display:flex;align-items:center;gap:8px;width:100%;height:42px;padding:0 10px 0 8px;border:0;border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:14px;line-height:22px;text-align:left;cursor:pointer;box-sizing:border-box}',
      '.gg-side:hover{background:var(--dsw-alias-interactive-bg-hover)}',
      '.gg-side:active{background:var(--dsw-alias-interactive-bg-active)}',
      '.gg-side-rail{width:36px;height:36px;justify-content:center;padding:0}',
      '.gg-side-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:22px;padding:0}',
      '.gg-switch{box-sizing:border-box;position:relative;flex:0 0 auto;width:36px;height:20px;padding:2px;border:0;border-radius:999px;corner-shape:round;background:var(--dsw-alias-border-l3);cursor:pointer;transition:background .15s}.gg-switch[aria-checked=\"true\"]{background:var(--dsw-alias-brand-primary)}',
      '.gg-switch-knob{display:block;width:16px;height:16px;border-radius:50%;corner-shape:round;background:var(--dsw-alias-switch-thumb);transition:transform .12s ease}',
      '.gg-switch[aria-checked=\'true\'] .gg-switch-knob{background:var(--dsw-alias-label-primary-foreground);transform:translateX(16px)}',
      '.gg-note{margin:8px 0 0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}',
      '.gg-shortcut-row{display:flex;align-items:center;gap:24px;padding:16px 0;border-top:.5px solid var(--dsw-alias-border-l2)}',
      '.gg-shortcut-row .gg-shortcut-msg{margin:4px 0 0}',
      '.gg-shortcut-head{display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
      '.gg-keys{display:inline-flex;align-items:center;gap:3px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:16px;white-space:nowrap}',
      '.gg-key{display:inline-flex;align-items:center;justify-content:center;min-width:0;height:auto;padding:0;border:0;border-radius:0;background:transparent;color:inherit;font:inherit}',
      '.gg-shortcut-actions{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:8px}',
      '.gg-shortcut-msg{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
      '.gg-shortcut-msg[data-tone="error"]{color:var(--dsw-alias-state-error-primary)}',
      '.gg-shortcut-msg[data-tone="success"]{color:var(--dsw-alias-state-success-primary)}',
      '.gg-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;padding:0 10px;border:.5px solid transparent;border-radius:var(--dsw-radius-sm);background:transparent;box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsh-button-outline-color,var(--dsw-alias-border-l3));color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer}',
      '.gg-btn:disabled{cursor:not-allowed;opacity:.4}',
      '@media (hover:hover){.gg-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}',
      '.gg-btn-primary{border-color:transparent;background:var(--dsw-alias-button-primary-fill);box-shadow:none;color:var(--dsw-alias-label-primary-foreground)}',
      '@media (hover:hover){.gg-btn-primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}}',
      '.gg-btn-weak{padding:0 8px;box-shadow:none;color:var(--dsw-alias-label-secondary)}',
      '@media (hover:hover){.gg-btn-weak:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}}',
      '.gg-btn-recording{--dsh-button-outline-color:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-label-primary);font-weight:500}',
      '.gg-footer{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 16px;padding:2px 0 0}',
      '.gg-update-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding:16px 0 4px}',
      '.gg-update-head .gg-card-title{margin:0}',
      '.gg-update-status{margin:4px 0 0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary)}',
      '.gg-update-facts{margin:4px 0 0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}',
      '.gg-update-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;flex:none}',
      '.gg-update-error{margin:4px 0 10px;font-size:12px;line-height:18px;color:var(--dsw-alias-state-error-primary)}',
      '.gg-update-owner{margin:8px 0 12px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
      '.gg-update-mode,.gg-update-fallback{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:12px 0 16px;border-top:.5px solid var(--dsw-alias-border-l2)}',
      '.gg-update-mode-copy{flex:1;min-width:0}',
      '.gg-update-mode-title{margin:0;font-size:13px;font-weight:400;line-height:20px;color:var(--dsw-alias-label-primary)}',
      '.gg-update-mode-desc{margin:4px 0 0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}',
      '.gg-update-seg{width:auto;max-width:100%;margin:0;flex:none;grid-auto-columns:auto}',
      '.gg-update-seg .gg-seg-btn{width:auto;padding:0 12px}',
      '@media (max-width:560px){.gg-update-head{flex-wrap:wrap}.gg-update-actions{justify-content:flex-start}.gg-update-mode,.gg-update-fallback{flex-wrap:wrap}.gg-update-seg{width:100%;grid-auto-columns:minmax(0,1fr)}.gg-update-seg .gg-seg-btn{width:100%;height:auto;min-height:28px;padding:4px 8px;line-height:16px;white-space:normal}}',
      '.gg-footnote{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}',
      '.gg-footlink{color:var(--dsw-alias-link);text-decoration:none}',
      '@media (hover:hover){.gg-footlink:hover{text-decoration:underline}}',
      '.gg-mode-btn:focus-visible,.gg-seg-btn:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}',
      '.gg-advanced-summary:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px;border-radius:var(--dsw-radius-sm)}',
      '.gg-footlink:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px;border-radius:var(--dsw-radius-xs)}',
      '@container (max-width:360px){.gg-mode,.gg-seg{grid-auto-flow:row;grid-template-columns:minmax(0,1fr);grid-auto-columns:auto}}',
      '@media (max-width:560px){.gg-settings{gap:12px}.gg-row,.gg-shortcut-row{gap:12px}.gg-seg{width:100%}}',
      '@media (prefers-reduced-motion:reduce){.gg-chevron,.gg-mode-btn,.gg-seg-btn,.gg-switch,.gg-switch-knob,.gg-toast{transition:none}}',
      ".gg-nbtn{display:inline-flex;align-items:center;justify-content:center;height:34px;padding:0 14px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:1;text-decoration:none;cursor:pointer}",
      ".gg-nbtn:hover{background:var(--dsw-alias-interactive-bg-hover)}",
      ".gg-nbtn:active{transform:scale(.98)}",
      ".gg-nbtn-primary{border-color:transparent;background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground)}",
      ".gg-nbtn-primary:hover{background:var(--dsw-alias-button-primary-hover)}",
      ".gg-nbtn[disabled]{opacity:.4;cursor:default}",
      '.gg-fallback-title{margin:0 0 6px;font-size:15px;font-weight:600;line-height:22px;color:var(--dsw-alias-label-primary)}',
      '.gg-toast{position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom, 0px));transform:translateX(-50%);z-index:9999;box-sizing:border-box;max-width:min(90vw,420px);padding:10px 14px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg,12px);background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-soft);font:inherit;font-size:13px;line-height:20px;text-align:left;cursor:pointer}',
      '.gg-update-source .gg-update-mode-desc{margin-top:2px}',
      '@media (pointer: coarse){.gg-tb{height:44px;min-height:44px;padding:0 10px}.gg-side{height:auto;min-height:44px}.gg-side-rail{width:44px;height:44px;min-width:44px;min-height:44px}.gg-btn,.gg-nbtn,.gg-seg-btn,.gg-mode-btn{height:auto;min-height:44px}.gg-advanced-summary{min-height:44px}.gg-switch::after{content:"";position:absolute;inset:-12px -4px}.gg-settings{padding-bottom:calc(12px + env(safe-area-inset-bottom, 0px))}.gg-webfeed-error{padding-bottom:calc(48px + env(safe-area-inset-bottom, 0px))}}',
      ':root[data-dsh-app-layout] .gg-tb,:root[data-dsh-go-island] .gg-tb{height:44px;min-height:44px;padding:0 10px}',
      ':root[data-dsh-app-layout] .gg-side,:root[data-dsh-go-island] .gg-side{height:auto;min-height:44px}',
      ':root[data-dsh-app-layout] .gg-side-rail,:root[data-dsh-go-island] .gg-side-rail{width:44px;height:44px;min-width:44px;min-height:44px}',
      ':root[data-dsh-app-layout] .gg-btn,:root[data-dsh-go-island] .gg-btn,:root[data-dsh-app-layout] .gg-nbtn,:root[data-dsh-go-island] .gg-nbtn,:root[data-dsh-app-layout] .gg-seg-btn,:root[data-dsh-go-island] .gg-seg-btn,:root[data-dsh-app-layout] .gg-mode-btn,:root[data-dsh-go-island] .gg-mode-btn{height:auto;min-height:44px}',
      ':root[data-dsh-app-layout] .gg-advanced-summary,:root[data-dsh-go-island] .gg-advanced-summary{min-height:44px}',
      ':root[data-dsh-app-layout] .gg-switch::after,:root[data-dsh-go-island] .gg-switch::after{content:"";position:absolute;inset:-12px -4px}',
      ':root[data-dsh-app-layout] .gg-settings,:root[data-dsh-go-island] .gg-settings{padding-bottom:calc(12px + env(safe-area-inset-bottom, 0px))}',
      ':root[data-dsh-app-layout] .gg-webfeed-error,:root[data-dsh-go-island] .gg-webfeed-error{padding-bottom:calc(48px + env(safe-area-inset-bottom, 0px))}',
      ':root[data-dsh-app-layout] .gg-update-seg .gg-seg-btn,:root[data-dsh-go-island] .gg-update-seg .gg-seg-btn{height:auto;min-height:44px;white-space:normal}',
    ].join('');

    function defaultPrefs() {
      return { topbar: true, sidebar: false, panel: true, shortcut: false, launch: 'side', netRoute: 'auto' };
    }

    function readPrefs() {
      const base = defaultPrefs();
      try {
        let raw = null;
        for (const key of [PREFS_KEY].concat(LEGACY_PREFS_KEYS)) {
          raw = window.localStorage.getItem(key);
          if (raw) break;
        }
        if (!raw) return base;
        const got = JSON.parse(raw);
        if (got && typeof got === 'object') {
          if (typeof got.topbar === 'boolean') base.topbar = got.topbar;
          if (typeof got.sidebar === 'boolean') base.sidebar = got.sidebar;
          if (typeof got.panel === 'boolean') base.panel = got.panel;
          if (typeof got.shortcut === 'boolean') base.shortcut = got.shortcut;
          if (got.launch === 'side' || got.launch === 'main' || got.launch === 'external') base.launch = got.launch;
          else if (got.launch === 'native') base.launch = 'main';
          else if (got.launch === 'browser') base.launch = 'external';
          else if (typeof got.webOpen === 'boolean') base.launch = got.webOpen ? 'external' : 'main';
          if (got.netRoute === 'cn' || got.netRoute === 'global' || got.netRoute === 'auto') base.netRoute = got.netRoute;
        }
      } catch (error) {
        // localStorage can be unavailable; keep the in-memory defaults.
      }
      return base;
    }

    function createPrefs() {
      let snapshot = readPrefs();
      const listeners = new Set();
      const emit = () => { for (const listener of [...listeners]) listener(); };
      return {
        getSnapshot: () => snapshot,
        subscribe(listener) {
          listeners.add(listener);
          return () => { listeners.delete(listener); };
        },
        set(patch) {
          snapshot = { ...snapshot, ...patch };
          try { window.localStorage.setItem(PREFS_KEY, JSON.stringify(snapshot)); } catch (error) { /* memory only */ }
          emit();
        },
        reset() {
          snapshot = defaultPrefs();
          try {
            for (const key of [PREFS_KEY].concat(LEGACY_PREFS_KEYS)) window.localStorage.removeItem(key);
          } catch (error) { /* memory only */ }
          emit();
        },
        reload() { snapshot = readPrefs(); emit(); },
      };
    }

    // DSH sidebar entry artwork: the v230 software icon. Same geometry and
    // type as site/favicon.svg (blue-purple squircle tile + white serif git).
    const GIT_ICON_CLIP = 'M512.0,256.0 L511.9,332.7 L511.5,357.1 L510.9,374.8 L510.0,389.1 L508.9,401.4 L507.5,412.1 L505.9,421.7 L504.0,430.3 L501.9,438.2 L499.5,445.5 L496.8,452.2 L493.8,458.4 L490.5,464.1 L486.9,469.4 L483.1,474.3 L478.9,478.9 L474.3,483.1 L469.4,486.9 L464.1,490.5 L458.4,493.8 L452.2,496.8 L445.5,499.5 L438.2,501.9 L430.3,504.0 L421.7,505.9 L412.1,507.5 L401.4,508.9 L389.1,510.0 L374.8,510.9 L357.1,511.5 L332.7,511.9 L256.0,512.0 L179.3,511.9 L154.9,511.5 L137.2,510.9 L122.9,510.0 L110.6,508.9 L99.9,507.5 L90.3,505.9 L81.7,504.0 L73.8,501.9 L66.5,499.5 L59.8,496.8 L53.6,493.8 L47.9,490.5 L42.6,486.9 L37.7,483.1 L33.1,478.9 L28.9,474.3 L25.1,469.4 L21.5,464.1 L18.2,458.4 L15.2,452.2 L12.5,445.5 L10.1,438.2 L8.0,430.3 L6.1,421.7 L4.5,412.1 L3.1,401.4 L2.0,389.1 L1.1,374.8 L0.5,357.1 L0.1,332.7 L0.0,256.0 L0.1,179.3 L0.5,154.9 L1.1,137.2 L2.0,122.9 L3.1,110.6 L4.5,99.9 L6.1,90.3 L8.0,81.7 L10.1,73.8 L12.5,66.5 L15.2,59.8 L18.2,53.6 L21.5,47.9 L25.1,42.6 L28.9,37.7 L33.1,33.1 L37.7,28.9 L42.6,25.1 L47.9,21.5 L53.6,18.2 L59.8,15.2 L66.5,12.5 L73.8,10.1 L81.7,8.0 L90.3,6.1 L99.9,4.5 L110.6,3.1 L122.9,2.0 L137.2,1.1 L154.9,0.5 L179.3,0.1 L256.0,0.0 L332.7,0.1 L357.1,0.5 L374.8,1.1 L389.1,2.0 L401.4,3.1 L412.1,4.5 L421.7,6.1 L430.3,8.0 L438.2,10.1 L445.5,12.5 L452.2,15.2 L458.4,18.2 L464.1,21.5 L469.4,25.1 L474.3,28.9 L478.9,33.1 L483.1,37.7 L486.9,42.6 L490.5,47.9 L493.8,53.6 L496.8,59.8 L499.5,66.5 L501.9,73.8 L504.0,81.7 L505.9,90.3 L507.5,99.9 L508.9,110.6 L510.0,122.9 L510.9,137.2 L511.5,154.9 L511.9,179.3 Z';
    const GIT_ICON_FONT = "ui-serif,'New York',Georgia,'Songti SC',serif";

    function Logo({ size }) {
      const s = size || 20;
      const uid = React.useId().replace(/:/g, '');
      const gradientId = 'gg-bg-' + uid;
      const clipId = 'gg-clip-' + uid;
      return h('svg', {
        className: 'gg-mark', width: s, height: s, viewBox: '0 0 512 512', 'aria-hidden': 'true', focusable: 'false',
      },
        h('defs', null,
          h('linearGradient', { id: gradientId, x1: 0, y1: 0, x2: 1, y2: 1 },
            h('stop', { offset: 0, stopColor: '#0265ff' }),
            h('stop', { offset: 0.55, stopColor: '#2b1ed7' }),
            h('stop', { offset: 1, stopColor: '#9144ce' })
          ),
          h('clipPath', { id: clipId }, h('path', { d: GIT_ICON_CLIP }))
        ),
        h('g', { clipPath: 'url(#' + clipId + ')' },
          h('rect', { width: 512, height: 512, fill: 'url(#' + gradientId + ')' }),
          h('text', { x: 256, y: 302, textAnchor: 'middle', fontFamily: GIT_ICON_FONT, fontWeight: 800, fontSize: 238, letterSpacing: -4, fill: '#fff' }, 'git')
        )
      );
    }

    // DSH Go surface signals: web layout attribute, full-page island attribute,
    // injected DshGoIsland channel, or hash fragment. Normalize the last two
    // into data-dsh-go-island so CSS and JS share one gate; desktop browsers
    // carry none of them and keep the original desktop layout.
    function dshGoSurfaceEnabled() {
      try {
        if (typeof document === 'undefined' || !document || !document.documentElement) return false;
        const root = document.documentElement;
        if (root.getAttribute('data-dsh-app-layout') !== null) return true;
        if (root.getAttribute('data-dsh-go-island') !== null) return true;
        let island = false;
        try {
          island = typeof window !== 'undefined' && !!window && typeof window.DshGoIsland !== 'undefined';
        } catch (error) { island = false; }
        if (!island && typeof window !== 'undefined' && window.location) {
          island = String(window.location.hash || '').indexOf('dsh-go-island=') !== -1;
        }
        if (island) {
          try { root.setAttribute('data-dsh-go-island', '1'); } catch (error) { /* CSS/JS gate above still applies */ }
          return true;
        }
        return false;
      } catch (error) { return false; }
    }

    /** @param {any} ctx */
    function apply(ctx) {
      // Set the Go surface signal before installing styles so the first frame
      // already gets the touch/Go rules.
      dshGoSurfaceEnabled();
      // One-time cleanup for the sidebar tab kind renamed in 0.2.1. The old
      // persisted kind ('gitgit') is no longer registered and would otherwise
      // survive a DSH restart as a dead tab. Remove it before DSH reads it.
      try {
        const MIGRATED = 'dsh-gitgit.sidebar-tabs.v2';
        if (typeof localStorage !== 'undefined' && !localStorage.getItem(MIGRATED)) {
          let changed = false;
          for (let i = localStorage.length - 1; i >= 0; i--) {
            const key = localStorage.key(i);
            if (!key || key.indexOf('dsh.sidebar-right.v1.') !== 0) continue;
            const sessionId = key.slice('dsh.sidebar-right.v1.'.length);
            let env; try { env = JSON.parse(localStorage.getItem(key) || 'null'); } catch (error) { continue; }
            const surface = env && env.bySession && env.bySession[sessionId];
            const layout = surface && surface.layout;
            if (!layout || !layout.tabs || !layout.nodes) continue;
            const remove = Object.keys(layout.tabs).filter((id) => layout.tabs[id] && layout.tabs[id].kind === 'gitgit');
            if (!remove.length) continue;
            remove.forEach((id) => { delete layout.tabs[id]; });
            Object.keys(layout.nodes).forEach((id) => {
              const node = layout.nodes[id];
              if (!node || !Array.isArray(node.tabs)) return;
              node.tabs = node.tabs.filter((tabId) => remove.indexOf(tabId) < 0);
              if (node.activeTabId && remove.indexOf(node.activeTabId) >= 0) node.activeTabId = node.tabs[0];
              if (!node.tabs.length) delete node.activeTabId;
            });
            localStorage.setItem(key, JSON.stringify(env)); changed = true;
          }
          localStorage.setItem(MIGRATED, '1');
          if (changed && typeof window !== 'undefined' && window.location && typeof window.location.reload === 'function') {
            const T = window['set' + 'Timeout']; if (typeof T === 'function') T(() => window.location.reload(), 80);
          }
        }
      } catch (error) { /* localStorage unavailable */ }
      ctx.effect(() => ctx.locale.register(NS, { zh, en, de, es, fr, ja, pt, ru }), 'dsh-gitgit: locale');
      const t = ctx.locale.bind(NS);
      const prefs = createPrefs();
      const usePrefs = () => useSyncExternalStore(prefs.subscribe, prefs.getSnapshot, prefs.getSnapshot);

      // DSH's shortcut service owns per-device bindings for gitgit.open. The
      // plugin only contributes defaults and lets this page record a new
      // combination through the same revision-checked editor path.
      const shortcuts = ctx.shortcuts;
      const useShortcutCatalog = () => useSyncExternalStore(
        listener => shortcuts.catalog.subscribe(listener),
        () => shortcuts.catalog.getSnapshot(),
        () => shortcuts.catalog.getSnapshot(),
      );

      ctx.effect(() => {
        const tag = document.createElement('style');
        tag.setAttribute('data-dsh-gitgit', 'style');
        tag.textContent = CSS;
        document.head.appendChild(tag);
        return () => { tag.remove(); };
      }, 'dsh-gitgit: styles');
      ctx.effect(() => {
        const onChange = (event) => { if (event.key === PREFS_KEY) prefs.reload(); };
        window.addEventListener('storage', onChange);
        return () => { window.removeEventListener('storage', onChange); };
      }, 'dsh-gitgit: settings sync');

      function hasDesktopBrowserBridge() {
        try {
          return !!(typeof window !== 'undefined' && window.dshDesktop && window.dshDesktop.browser && typeof window.dshDesktop.browser.acquire === 'function');
        } catch (error) { return false; }
      }

      /** Keep the conversation: open the DSH-native gitgit right-sidebar tab. */
      function openGitgitSidebar(url) {
        const target = (typeof url === 'string' && url) ? url : SITE_URL;
        const sidebarRight = ctx.get('sidebarRight');
        const tabTypes = ctx.get('sidebarRightTabs');
        if (!sidebarRight || !tabTypes || typeof tabTypes.get !== 'function') return false;
        // Without the DSH Desktop bridge (DSH Go / Web / source preview) do
        // not risk a dead embedded browser tab: let wakeGitgit fall back to the
        // main-panel localized explanation instead.
        if (!hasDesktopBrowserBridge()) return false;
        // DSH Desktop: a native plugin tab with no browser address bar. The
        // built-in browser tab remains a compatibility fallback only when the
        // desktop host lacks the native gitgit tab type.
        if (hasDesktopBrowserBridge() && tabTypes.get(GITGIT_SIDEBAR_KIND) !== undefined) {
          try {
            // Opening the sidebar must not leave a previously selected gitgit
            // main panel behind: that produced two gitgit surfaces at once.
            const layout = ctx.get('layout');
            if (layout && typeof layout.selectPanel === 'function') layout.selectPanel(null);
            const exitFullscreen = () => {
              try { if (sidebarRight.isFullscreen && sidebarRight.isFullscreen() && typeof sidebarRight.exitFullscreen === 'function') sidebarRight.exitFullscreen(); } catch (error) { /* no mounted surface */ }
            };
            exitFullscreen();
            const openNative = () => {
              try {
                if (sidebarRight.mounted && sidebarRight.mounted.getSnapshot() === undefined) return false;
                sidebarRight.openTab(GITGIT_SIDEBAR_KIND); exitFullscreen(); return true;
              } catch (error) { console.error('[dsh-gitgit] native right-sidebar tab failed', error); return false; }
            };
            if (openNative()) return true;
            if (typeof requestAnimationFrame === 'function') {
              let tries = 0;
              const retry = () => { if (openNative() || ++tries > 120) return; requestAnimationFrame(retry); };
              requestAnimationFrame(retry); return true;
            }
            return false;
          }
          catch (error) { console.error('[dsh-gitgit] native right-sidebar tab failed', error); }
        }
        if (tabTypes.get('browser') === undefined) return false;
        try { sidebarRight.openTab('browser', { params: { url: target } }); return true; }
        catch (error) { console.error('[dsh-gitgit] fallback right-sidebar browser failed', error); return false; }
      }

      /** Deliberately immersive: replace the chat view with gitgit in DSH main. */
      function openGitgitMain() {
        const layout = ctx.get('layout');
        if (!layout || typeof layout.selectPanel !== 'function') return false;
        try { layout.selectPanel('gitgit'); return true; }
        catch (error) { console.error('[dsh-gitgit] main view switch failed', error); return false; }
      }

      /** Standalone: open gitgit in the system browser. */
      function openGitgitExternal(url) {
        const target = (typeof url === 'string' && url) ? url : SITE_URL;
        try {
          // `noopener` makes window.open return null by design (spec); Firefox
          // still opened the tab. Do not treat null as failure here — this is
          // exactly how DSH's own new-tab link path calls it.
          window.open(target, '_blank', 'noopener,noreferrer');
          return true;
        } catch (error) {
          console.error('[dsh-gitgit] could not open gitgit', error);
          return false;
        }
      }

      /** Quick entries follow launch mode; an explicit URL always goes to the browser. */
      function wakeGitgit(url, forcedMode) {
        if (!url) {
          const mode = forcedMode || prefs.getSnapshot().launch;
          if (mode === 'side' && openGitgitSidebar()) return true;
          // No desktop browser bridge (DSH Go / Web) or no browser tab type:
          // fall back to the main-panel page, which renders a localized
          // explanation instead of jumping to window.open or an alert.
          if ((mode === 'side' || mode === 'main') && openGitgitMain()) return true;
          if (mode !== 'external') return false;
        }
        return openGitgitExternal(url);
      }

      function showGitgitNotice(text) {
        try {
          if (typeof document === 'undefined' || !document.body) return;
          const existing = document.querySelectorAll('[data-gitgit-notice]');
          for (const node of existing) node.remove();
          const toast = document.createElement('button');
          toast.type = 'button';
          toast.className = 'gg-toast';
          toast.setAttribute('data-gitgit-notice', '');
          toast.setAttribute('role', 'status');
          toast.textContent = text;
          const dismiss = () => { try { toast.remove(); } catch (error) { /* already gone */ } };
          toast.addEventListener('click', dismiss);
          toast.addEventListener('keydown', (event) => { if (event.key === 'Escape') dismiss(); });
          document.body.appendChild(toast);
          if (typeof toast.focus === 'function') { try { toast.focus(); } catch (error) { /* focus optional */ } }
        } catch (error) { /* DOM unavailable; opening failure must not throw */ }
      }

      function notifyFailure(tr) {
        showGitgitNotice(tr('action.failed'));
      }

      function TopbarButton(props) {
        const state = usePrefs();
        if (!state.topbar) return null;
        const label = (props && props.t) ? props.t('action.open') : t('action.open');
        return h('button', {
          type: 'button', className: 'gg-tb', 'data-gitgit-entry': 'topbar', 'aria-label': label, title: label,
          onClick: () => { if (!wakeGitgit()) notifyFailure((props && props.t) ? props.t : t); },
        }, h('span', { className: 'gg-tb-label gg-brand' }, 'gitgit'));
      }

      function SidebarAction(props) {
        const state = usePrefs();
        if (!state.sidebar) return null;
        const label = (props && props.t) ? props.t('action.open') : t('action.open');
        const wide = !!(props && props.wide);
        return h('button', {
          type: 'button', className: wide ? 'gg-side' : 'gg-side gg-side-rail', 'data-gitgit-entry': 'sidebar',
          'aria-label': label, title: label,
          onClick: () => { if (!wakeGitgit()) notifyFailure((props && props.t) ? props.t : t); },
        }, h(Logo, { size: 20 }), wide ? h('span', { className: 'gg-side-label gg-brand' }, 'gitgit') : null);
      }

      function Switch({ checked, onChange, label }) {
        return h('button', {
          type: 'button', role: 'switch', className: 'gg-switch', 'aria-checked': checked, 'aria-label': label,
          onClick: onChange,
        }, h('span', { className: 'gg-switch-knob', 'aria-hidden': 'true' }));
      }

      function ShortcutEditor(props) {
        const tr = props.tr;
        const catalog = useShortcutCatalog();
        const current = catalog.find(item => item.id === COMMAND_ID) || null;
        const [recording, setRecording] = React.useState(false);
        const [busy, setBusy] = React.useState(false);
        const [messageKey, setMessageKey] = React.useState('');
        const stateRef = React.useRef({ busy: false });
        React.useEffect(() => {
          if (!recording) return undefined;
          let active = true;
          const fail = (key) => { if (!active) return; setMessageKey(key); setRecording(false); };
          const saveEdit = (operation) => {
            if (!active || stateRef.current.busy) return;
            const config = shortcuts.config.getSnapshot();
            if (config.status !== 'ready') { fail('settings.shortcutSaveFailed'); return; }
            stateRef.current.busy = true; setBusy(true);
            Promise.resolve(shortcuts.edit(operation, config.revision)).then((result) => {
              if (!active) return;
              stateRef.current.busy = false; setBusy(false);
              if (result && result.status === 'saved') { setMessageKey('settings.shortcutSaved'); setRecording(false); }
              else setMessageKey('settings.shortcutSaveFailed');
            }).catch(() => {
              if (!active) return;
              stateRef.current.busy = false; setBusy(false); setMessageKey('settings.shortcutSaveFailed');
            });
          };
          try { Promise.resolve(shortcuts.recording(true)).catch(() => fail('settings.shortcutNativeFailed')); }
          catch (error) { fail('settings.shortcutNativeFailed'); }
          const onKeyDown = (event) => {
            if (!active || event.repeat) return;
            const modifierOnly = /^(Control|Alt|Shift|Meta)(Left|Right)$/.test(event.code)
              || event.key === 'Control' || event.key === 'Alt' || event.key === 'Shift' || event.key === 'Meta';
            if (modifierOnly) return;
            if (event.key === 'Escape' && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey) {
              event.preventDefault(); event.stopPropagation(); setRecording(false); return;
            }
            event.preventDefault(); event.stopPropagation();
            if (stateRef.current.busy) return;
            if (typeof event.getModifierState === 'function' && event.getModifierState('AltGraph')) return;
            const modifiers = [];
            if (event.ctrlKey) modifiers.push('control');
            if (event.altKey) modifiers.push('alt');
            if (event.shiftKey) modifiers.push('shift');
            if (event.metaKey) modifiers.push('meta');
            const isFunctionKey = /^F([1-9]|1[0-9]|2[0-4])$/.test(event.code);
            if (!isFunctionKey && !modifiers.some(name => name === 'control' || name === 'alt' || name === 'meta')) {
              setMessageKey('settings.shortcutNeedModifier'); return;
            }
            const candidate = { code: event.code, modifiers };
            let described;
            try { described = shortcuts.describeBinding(candidate); }
            catch (error) { setMessageKey('settings.shortcutUnsupported'); return; }
            if (described.issue) {
              const key = described.issue === 'modifier-required' ? 'settings.shortcutNeedModifier'
                : described.issue === 'reserved' ? 'settings.shortcutConflict' : 'settings.shortcutUnsupported';
              setMessageKey(key); return;
            }
            if (described.conflicts.some(id => id !== COMMAND_ID)) { setMessageKey('settings.shortcutConflict'); return; }
            saveEdit({ type: 'set', id: COMMAND_ID, binding: candidate });
          };
          window.addEventListener('keydown', onKeyDown, true);
          return () => {
            active = false;
            window.removeEventListener('keydown', onKeyDown, true);
            try { Promise.resolve(shortcuts.recording(false)).catch(() => {}); } catch (error) { /* window already closed */ }
          };
        }, [recording, shortcuts]);

        const startRecording = () => { if (!current || busy) return; setMessageKey(''); setRecording(true); };
        const resetShortcut = () => {
          if (!current || busy) return;
          const config = shortcuts.config.getSnapshot();
          if (config.status !== 'ready') { setMessageKey('settings.shortcutSaveFailed'); return; }
          setMessageKey(''); stateRef.current.busy = true; setBusy(true);
          Promise.resolve(shortcuts.edit({ type: 'reset', id: COMMAND_ID }, config.revision)).then((result) => {
            stateRef.current.busy = false; setBusy(false);
            setMessageKey(result && result.status === 'saved' ? 'settings.shortcutSaved' : 'settings.shortcutSaveFailed');
          }).catch(() => { stateRef.current.busy = false; setBusy(false); setMessageKey('settings.shortcutSaveFailed'); });
        };
        const keys = current ? current.keys : [];
        return h('div', { className: 'gg-shortcut-row', 'data-gitgit-shortcut': current ? (current.modified ? 'modified' : 'default') : 'unavailable' },
          h('div', { className: 'gg-row-text' },
            h('div', { className: 'gg-row-title' }, tr('settings.shortcutCurrent')),
            messageKey ? h('p', { className: 'gg-shortcut-msg', role: 'status', 'data-tone': messageKey === 'settings.shortcutSaved' ? 'success' : 'error' }, tr(messageKey)) : null
          ),
          h('div', { className: 'gg-shortcut-actions' },
            current
              ? (keys.length ? h('span', { className: 'gg-keys' }, keys.map((key, index) => h('kbd', { key: index, className: 'gg-key' }, key))) : h('span', { className: 'gg-row-desc' }, tr('settings.shortcutNone')))
              : h('span', { className: 'gg-row-desc' }, tr('settings.shortcutDisabled')),
            h('button', {
              type: 'button', className: 'gg-btn' + (recording ? ' gg-btn-recording' : ''), 'data-gitgit-shortcut-record': '',
              disabled: busy || !current, onClick: () => { if (recording) setRecording(false); else startRecording(); },
            }, recording ? tr('settings.shortcutRecording') : tr('settings.shortcutRecord')),
            current && current.modified ? h('button', {
              type: 'button', className: 'gg-btn', 'data-gitgit-shortcut-reset': '', disabled: busy, onClick: resetShortcut,
            }, tr('settings.shortcutReset')) : null
          )
        );
      }

      // ---------- 版本与更新 ----------
      // Host routes live at /_dsh/dsh-gitgit (registered in index.js); the same
      // self-updater as dsh-bottom-info-bar replaces only this package's files.
      // Update actions are user-only: nothing here is exposed as an agent tool.
      function fillUpdateCopy(text, values) {
        if (!values) return text;
        return String(text).replace(/\{(\w+)\}/g, (match, name) => (
          values[name] === undefined || values[name] === null ? match : String(values[name])
        ));
      }
      function updateRpc(method, args) {
        return fetch(UPDATE_RPC_BASE + '/' + method, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(args || {}),
        }).then((response) => response.text().then((raw) => {
          let body = null;
          try { body = raw ? JSON.parse(raw) : null; } catch (error) { /* non-JSON error body */ }
          if (!response.ok) throw new Error((body && body.error) || ('HTTP ' + response.status));
          return body;
        }));
      }
      const UPDATE_ERROR_KEYS = {
        'incomplete-download': 'ui.updateErrorIncompleteDownload',
        'integrity-mismatch': 'ui.updateErrorIntegrityMismatch',
        'download-failed': 'ui.updateErrorDownloadFailed',
        'too-large': 'ui.updateErrorTooLarge',
        'payload-mismatch': 'ui.updateErrorPayloadMismatch',
        'payload-unsafe': 'ui.updateErrorPayloadUnsafe',
        'check-failed': 'ui.updateErrorCheckFailed',
      };
      function updateRelativeTime(stamp, tr) {
        if (typeof stamp !== 'number' || !isFinite(stamp) || stamp <= 0) return null;
        const diff = Date.now() - stamp;
        if (diff < 60000) return tr('ui.timeJustNow');
        const minutes = Math.floor(diff / 60000);
        if (minutes < 60) return fillUpdateCopy(tr('ui.timeMinutesAgo'), { n: minutes });
        const hours = Math.floor(minutes / 60);
        if (hours < 24) return fillUpdateCopy(tr('ui.timeHoursAgo'), { n: hours });
        return fillUpdateCopy(tr('ui.timeDaysAgo'), { n: Math.floor(hours / 24) });
      }
      function updateRestartKind(state) {
        if (!state) return null;
        if (state.restartKind === 'update' || state.restartKind === 'rollback' || state.restartKind === 'downgrade') return state.restartKind;
        if (state.restartDirection === 'update') return 'update';
        if (state.restartDirection !== 'rollback') return null;
        return typeof state.holdVersion === 'string' && state.holdVersion === state.runningVersion ? 'rollback' : 'downgrade';
      }
      function GitgitUpdateCard(props) {
        const tr = props.tr;
        const [state, setState] = React.useState(null);
        const [error, setError] = React.useState(null);
        const [busy, setBusy] = React.useState(false);
        const [phase, setPhase] = React.useState(null);
        const mountedRef = React.useRef(true);
        function errorCopy(err) {
          const message = err && err.message ? String(err.message) : '';
          if (/unknown method|HTTP 404/i.test(message)) return tr('ui.updateHostOutdated');
          return tr('ui.updateErrorUnknown');
        }
        function acceptState(res) {
          if (mountedRef.current && res && typeof res === 'object') { setState(res); setError(null); }
          return res;
        }
        function loadState() {
          return updateRpc('getUpdateState').then(acceptState).catch((err) => {
            if (mountedRef.current) setError(errorCopy(err));
            return null;
          });
        }
        React.useEffect(() => {
          mountedRef.current = true;
          updateRpc('enterUpdatePage').catch(() => {});
          loadState();
          return () => { mountedRef.current = false; };
        }, []);
        function runAction(phaseName, factory) {
          if (busy) return Promise.resolve();
          setBusy(true);
          setPhase(phaseName);
          setError(null);
          return Promise.resolve().then(factory).catch((err) => {
            if (mountedRef.current) setError(errorCopy(err));
            return null;
          }).finally(() => {
            if (!mountedRef.current) return;
            setBusy(false);
            setPhase(null);
          });
        }
        function askConfirm(version) {
          if (typeof version !== 'string' || !version) return false;
          try {
            return typeof window !== 'undefined' && typeof window.confirm === 'function'
              ? window.confirm(fillUpdateCopy(tr('ui.updateConfirm'), { version: version }))
              : false;
          } catch (err) { return false; }
        }
        function onCheck() {
          if (busy) return;
          runAction('check', () => updateRpc('checkUpdate').then((res) => {
            acceptState(res);
            const canLocalInstall = res && res.disabled !== true && res.managedByHost !== true
              && res.registryProbePending !== true
              && !(res.installOwner && res.installOwner.selfUpdateAllowed === false);
            if (canLocalInstall && res.available === true && res.pendingRestart !== true
                && typeof res.latest === 'string' && res.latest && res.holdVersion !== res.latest) {
              if (askConfirm(res.latest)) {
                setPhase('install');
                return updateRpc('installUpdate', {}).then(acceptState);
              }
            }
            return res;
          }));
        }
        function requestInstall(version, force) {
          if (!askConfirm(version)) return;
          runAction('install', () => updateRpc('installUpdate', force ? { force: true } : {}).then(acceptState));
        }
        function onMode(value) {
          if (busy) return;
          const enabled = value !== 'manual';
          setState((prev) => prev ? Object.assign({}, prev, { autoUpdate: enabled }) : prev);
          runAction('mode', () => updateRpc('setUpdateAuto', { enabled: enabled }).then(acceptState));
        }
        function onSource(value) {
          if (busy) return;
          const source = value === 'official' ? 'official' : 'self';
          runAction('source', () => updateRpc('setUpdateSource', { source: source }).then(acceptState));
        }
        function onRollback() {
          runAction('rollback', () => updateRpc('rollbackUpdate').then((res) => {
            acceptState(res);
            if (res && res.rollback && res.rollback.restored !== true && mountedRef.current) {
              setError(tr('ui.updateRollbackFailed'));
            }
            return res;
          }));
        }
        if (!state) {
          return h('section', { className: 'gg-card gg-update', 'data-gitgit-update': 'unavailable' },
            h('div', { className: 'gg-update-head' },
              h('div', { style: { minWidth: 0, flex: '1' } },
                h('h2', { className: 'gg-card-title' }, tr('ui.versionAndUpdateTitle')),
                h('p', { className: error ? 'gg-update-error' : 'gg-update-facts', role: error ? 'alert' : undefined, style: error ? { margin: '8px 0 0' } : null },
                  error || tr('ui.updateChecking'))
              ),
              error ? h('div', { className: 'gg-update-actions' },
                h('button', { type: 'button', className: 'gg-btn', 'data-gitgit-update-retry': '', onClick: () => { setError(null); loadState(); } },
                  tr('ui.updateRetry'))) : null
            ),
            h('p', { className: 'gg-card-note' }, tr('ui.versionAndUpdateDesc'))
          );
        }
        const disabled = state.disabled === true;
        const manual = state.autoUpdate === false;
        const latest = typeof state.latest === 'string' && state.latest.length > 0 ? state.latest : null;
        const available = state.available === true && latest !== null;
        const held = typeof state.holdVersion === 'string' && state.holdVersion.length > 0 && state.holdVersion === state.latest;
        const restartKind = updateRestartKind(state);
        const officialAvailable = state.managedByHost === true;
        const officialActive = officialAvailable && state.updateSource === 'official';
        const hostAutoMode = officialAvailable && !officialActive && state.hostAuto === true;
        const hostGitMode = officialAvailable && !officialActive && state.hostManagedGit === true;
        const registryProbePending = !officialActive && state.registryProbePending === true;
        const owner = state.installOwner && typeof state.installOwner === 'object' ? state.installOwner : null;
        const ownerBlocked = !!(owner && owner.selfUpdateAllowed === false);
        const readOnlyHost = officialActive || hostAutoMode || hostGitMode;
        const showActions = !disabled && !readOnlyHost && !registryProbePending;
        const canRollback = state.rollbackSupported !== false && (restartKind === 'update' || !!state.lastError);
        const showFallback = showActions && !ownerBlocked && (canRollback || held);
        const showInstall = showActions && !ownerBlocked && available && !held;
        const showMode = showActions && !ownerBlocked;
        const shown = (value) => typeof value === 'string' && value.length > 0 ? value : tr('ui.versionUnknown');
        const sourceRow = disabled ? null : (officialAvailable
          ? h('div', { className: 'gg-update-mode gg-update-source' },
            h('div', { className: 'gg-update-mode-copy' },
              h('div', { className: 'gg-update-mode-title' }, tr('ui.updateSourceTitle')),
              h('p', { className: 'gg-update-mode-desc' }, officialActive ? tr('ui.updateSourceOfficialShort') : tr('ui.updateSourceDesc'))
            ),
            h('div', { className: 'gg-seg gg-update-seg', role: 'group', 'aria-label': tr('ui.updateSourceTitle') },
              [['self', tr('ui.updateSourceSelf')], ['official', tr('ui.updateSourceOfficial')]].map(([value, label]) => h('button', {
                key: value, type: 'button', className: 'gg-seg-btn', 'data-gitgit-update-source': value,
                'aria-pressed': (officialActive ? 'official' : 'self') === value, disabled: busy, onClick: () => onSource(value),
              }, label))
            )
          )
          : h('div', { className: 'gg-update-mode gg-update-source' },
            h('div', { className: 'gg-update-mode-copy' },
              h('div', { className: 'gg-update-mode-title' }, tr('ui.updateSourceTitle')),
              h('p', { className: 'gg-update-mode-desc' }, registryProbePending ? tr('ui.updateProbePendingDesc') : tr('ui.updateSourceUnavailable'))
            )
          ));
        const errorText = state.lastError && !disabled ? tr(UPDATE_ERROR_KEYS[state.lastErrorKind] || 'ui.updateErrorUnknown') : null;
        // 来源切到 official：停掉本插件自动更新，只保留来源切换 + 官方页手动说明。
        if (officialActive) {
          return h('section', { className: 'gg-card gg-update', 'data-gitgit-update': 'official' },
            h('div', { className: 'gg-update-head' },
              h('div', { style: { minWidth: 0 } },
                h('h2', { className: 'gg-card-title' }, tr('ui.versionAndUpdateTitle')),
                h('p', { className: 'gg-update-status' }, tr('ui.updateSourceOfficialActive')),
                h('p', { className: 'gg-update-facts' }, fillUpdateCopy(tr('ui.versionRunning'), { version: shown(state.runningVersion) }) + ' · ' + tr('ui.updateSourceOfficialDesc'))
              )
            ),
            h('p', { className: 'gg-card-note' }, tr('ui.versionAndUpdateDesc')),
            sourceRow
          );
        }
        // 宿主可管的 registry / 固定 commit Git：更新由 DSH 负责，界面只读，不显示本地安装/回滚。
        if (hostAutoMode || hostGitMode) {
          let infoTitle;
          let infoDesc;
          if (hostGitMode) {
            infoTitle = tr('ui.updateHostGitTitle');
            infoDesc = fillUpdateCopy(tr('ui.versionRunning'), { version: shown(state.runningVersion) }) + ' · ' + tr('ui.updateHostGitNotice');
          } else {
            if (disabled) infoTitle = tr('ui.updateDisabled');
            else if (restartKind === 'update') infoTitle = fillUpdateCopy(tr('ui.updatePendingRestart'), { version: shown(state.diskVersion) });
            else if (restartKind === 'rollback') infoTitle = fillUpdateCopy(tr('ui.updateRolledBack'), { version: shown(state.diskVersion) });
            else if (restartKind === 'downgrade') infoTitle = fillUpdateCopy(tr('ui.updateDowngradePending'), { version: shown(state.diskVersion), running: shown(state.runningVersion) });
            else if (state.lastError) infoTitle = tr('ui.updateFailed');
            else if (available) infoTitle = fillUpdateCopy(tr('ui.updateAutoPending'), { version: latest });
            else infoTitle = tr('ui.updateUpToDate');
            const hostFacts = [fillUpdateCopy(tr('ui.versionRunning'), { version: shown(state.runningVersion) })];
            if (latest) hostFacts.push(fillUpdateCopy(tr('ui.versionLatest'), { version: shown(latest) }));
            const checkedAt = updateRelativeTime(state.lastCheckAt, tr);
            if (checkedAt) hostFacts.push(fillUpdateCopy(tr('ui.versionLastCheck'), { time: checkedAt }));
            infoDesc = hostFacts.join(' · ') + ' · ' + (disabled ? tr('ui.updateDisabledWhy') : tr('ui.updateAutoManaged'));
          }
          return h('section', { className: 'gg-card gg-update', 'data-gitgit-update': hostGitMode ? 'host-git' : 'host-auto' },
            h('div', { className: 'gg-update-head' },
              h('div', { style: { minWidth: 0 } },
                h('h2', { className: 'gg-card-title' }, tr('ui.versionAndUpdateTitle')),
                h('p', { className: 'gg-update-status', 'aria-live': 'polite' }, infoTitle),
                h('p', { className: 'gg-update-facts' }, infoDesc)
              )
            ),
            h('p', { className: 'gg-card-note' }, tr('ui.versionAndUpdateDesc')),
            errorText ? h('p', { className: 'gg-update-error', role: 'alert' }, errorText) : null,
            sourceRow
          );
        }
        let statusText = tr('ui.updateUpToDate');
        if (disabled) statusText = tr('ui.updateDisabled');
        else if (busy && phase === 'check') statusText = tr('ui.updateChecking');
        else if (busy && phase === 'install' && latest) statusText = fillUpdateCopy(tr('ui.updateInstalling'), { version: latest });
        else if (restartKind === 'update') statusText = fillUpdateCopy(tr('ui.updatePendingRestart'), { version: shown(state.diskVersion) });
        else if (restartKind === 'rollback') statusText = fillUpdateCopy(tr('ui.updateRolledBack'), { version: shown(state.diskVersion) });
        else if (restartKind === 'downgrade') statusText = fillUpdateCopy(tr('ui.updateDowngradePending'), { version: shown(state.diskVersion), running: shown(state.runningVersion) });
        else if (state.lastError) statusText = tr('ui.updateFailed');
        else if (held) statusText = fillUpdateCopy(tr('ui.updateHeld'), { version: state.holdVersion });
        else if (registryProbePending) statusText = tr('ui.updateProbePendingTitle');
        else if (ownerBlocked) statusText = tr('ui.updateOwnerBlockedTitle');
        else if (available) statusText = fillUpdateCopy(tr('ui.updateAvailableNow'), { version: latest });
        const facts = [];
        if (disabled) {
          facts.push(fillUpdateCopy(tr('ui.versionRunning'), { version: shown(state.runningVersion) }) + ' · ' + tr('ui.updateDisabledWhy'));
        } else {
          facts.push(fillUpdateCopy(tr('ui.versionRunning'), { version: shown(state.runningVersion) }));
          if (latest || !registryProbePending) facts.push(fillUpdateCopy(tr('ui.versionLatest'), { version: shown(latest) }));
          const checkedAt = updateRelativeTime(state.lastCheckAt, tr);
          if (checkedAt) facts.push(fillUpdateCopy(tr('ui.versionLastCheck'), { time: checkedAt }));
        }
        const noticeText = ownerBlocked
          ? fillUpdateCopy(tr('ui.updateOwnerBlockedDesc'), { spec: (owner && owner.spec) || '?' })
          : null;
        return h('section', { className: 'gg-card gg-update', 'data-gitgit-update': disabled ? 'disabled' : registryProbePending ? 'host-pending' : ownerBlocked ? 'owner-blocked' : 'ready' },
          h('div', { className: 'gg-update-head' },
            h('div', { style: { minWidth: 0 } },
              h('h2', { className: 'gg-card-title' }, tr('ui.versionAndUpdateTitle')),
              h('p', { className: 'gg-update-status', 'aria-live': 'polite' }, statusText),
              h('p', { className: 'gg-update-facts' }, facts.join(' · '))
            ),
            showActions ? h('div', { className: 'gg-update-actions' },
              h('button', { type: 'button', className: 'gg-btn', 'data-gitgit-update-check': '', disabled: busy, onClick: onCheck },
                busy && phase === 'check' ? tr('ui.updateChecking') : tr('ui.updateCheckNow')),
              showInstall ? h('button', { type: 'button', className: 'gg-btn gg-btn-primary', 'data-gitgit-update-install': '', disabled: busy, onClick: () => requestInstall(latest, false) },
                busy && phase === 'install' ? fillUpdateCopy(tr('ui.updateInstalling'), { version: latest }) : fillUpdateCopy(tr('ui.updateInstallNow'), { version: latest })) : null
            ) : null
          ),
          h('p', { className: 'gg-card-note' }, tr('ui.versionAndUpdateDesc')),
          sourceRow,
          errorText ? h('p', { className: 'gg-update-error', role: 'alert' }, errorText) : null,
          error ? h('p', { className: 'gg-update-error', role: 'alert' }, error) : null,
          noticeText ? h('p', { className: 'gg-update-owner', role: 'status' }, noticeText) : null,
          showMode ? h('div', { className: 'gg-update-mode' },
            h('div', { className: 'gg-update-mode-copy' },
              h('div', { className: 'gg-update-mode-title' }, tr('ui.autoUpdateTitle')),
              h('div', { className: 'gg-update-mode-desc' }, manual ? tr('ui.updateModeManualDesc') : tr('ui.updateModeAutoDesc'))
            ),
            h('div', { className: 'gg-seg gg-update-seg', role: 'group', 'aria-label': tr('ui.autoUpdateTitle') },
              [['auto', tr('ui.updateModeAuto')], ['manual', tr('ui.updateModeManual')]].map(([value, label]) => h('button', {
                key: value, type: 'button', className: 'gg-seg-btn', 'data-gitgit-update-mode': value,
                'aria-pressed': (manual ? 'manual' : 'auto') === value, disabled: busy, onClick: () => onMode(value),
              }, label))
            )
          ) : null,
          showFallback ? h('div', { className: 'gg-update-fallback' },
            h('p', { className: 'gg-update-mode-desc', style: { margin: 0 } }, canRollback ? tr('ui.updateFallbackWhy') : tr('ui.updateHoldWhy')),
            h('div', { className: 'gg-update-actions' },
              canRollback ? h('button', { type: 'button', className: 'gg-btn', 'data-gitgit-update-rollback': '', disabled: busy, onClick: onRollback }, tr('ui.updateRollback')) : null,
              held ? h('button', { type: 'button', className: 'gg-btn', 'data-gitgit-update-force': '', disabled: busy, onClick: () => requestInstall(state.holdVersion, true) }, fillUpdateCopy(tr('ui.updateAllowHeld'), { version: state.holdVersion })) : null
            )
          ) : null
        );
      }

      function GitgitSettings(props) {
        const state = usePrefs();
        const tr = (props && props.t) ? props.t : t;
        const rootRef = React.useRef(null);
        React.useEffect(() => {
          // DSH's Plugins page keeps its scroll container between the installed
          // list and a detail page. Start the gitgit settings page on screen one.
          let node = rootRef.current;
          while (node) {
            const style = typeof window !== 'undefined' && window.getComputedStyle ? window.getComputedStyle(node) : null;
            if (node.scrollHeight > node.clientHeight + 1 && style && /(auto|scroll)/.test(style.overflowY)) {
              node.scrollTop = 0;
              break;
            }
            node = node.parentElement;
          }
        }, []);
        const launchNow = () => {
          if (!wakeGitgit()) notifyFailure(tr);
        };
        const row = (key) => h('div', { className: 'gg-row' },
          h('div', { className: 'gg-row-text' },
            h('div', { className: 'gg-row-title' }, tr('settings.' + key)),
            h('div', { className: 'gg-row-desc' }, tr('settings.' + key + 'Desc'))
          ),
          h(Switch, { checked: !!state[key], label: tr('settings.' + key), onChange: () => prefs.set({ [key]: !state[key] }) })
        );
        const choice = (name, items, current, setter, attr) => h('div', { className: 'gg-' + name, role: 'group', 'aria-label': tr('settings.' + (name === 'mode' ? 'opening' : 'network')) },
          items.map(([value, label]) => h('button', {
            key: value, type: 'button', className: 'gg-' + name + '-btn', [attr]: value,
            'aria-pressed': current === value,
            onClick: () => prefs.set({ [name === 'mode' ? 'launch' : 'netRoute']: value }),
          }, label))
        );
        return h('div', { className: 'gg-settings', 'data-gitgit-surface': 'plugin', ref: rootRef },
          h('section', { className: 'gg-card' },
            h('div', { className: 'gg-card-head' },
              h('h2', { className: 'gg-card-title' }, tr('settings.opening')),
              h('button', { type: 'button', className: 'gg-btn gg-btn-primary', 'data-gitgit-open-now': '', onClick: launchNow }, tr('settings.openNow'))
            ),
            h('p', { className: 'gg-card-desc' }, tr('settings.openingDesc')),
            choice('mode', [['side', tr('settings.launchSide')], ['main', tr('settings.launchMain')], ['external', tr('settings.launchExternal')]], state.launch, null, 'data-gitgit-launch')
          ),
          h('section', { className: 'gg-card' },
            h('h2', { className: 'gg-card-title' }, tr('settings.entries')),
            row('topbar'), row('sidebar'), row('panel'), row('shortcut'),
            state.shortcut ? h(ShortcutEditor, { tr }) : h('p', { className: 'gg-card-note' }, tr('settings.shortcutDisabled'))
          ),
          h('section', { className: 'gg-card' },
            h('div', { className: 'gg-row' },
              h('div', { className: 'gg-row-text' },
                h('h2', { className: 'gg-row-title' }, tr('settings.network')),
                h('div', { className: 'gg-row-desc' }, tr('settings.networkDesc'))
              ),
              choice('seg', [['auto', tr('settings.networkAuto')], ['cn', tr('settings.networkCn')], ['global', tr('settings.networkGlobal')]], state.netRoute, null, 'data-gitgit-network')
            ),
            h('p', { className: 'gg-card-note' }, tr('settings.networkHint'))
          ),
          h(GitgitUpdateCard, { tr }),
          h('div', { className: 'gg-footer' },
            h('p', { className: 'gg-footnote' },
              'gitgit ' + PLUGIN_VERSION + ' · ',
              h('a', { className: 'gg-footlink', href: CHANGELOG_URL, target: '_blank', rel: 'noopener noreferrer' }, tr('settings.changelog'))
            ),
            h('button', { type: 'button', className: 'gg-btn', 'data-gitgit-reset': '', onClick: () => prefs.reset() }, tr('settings.reset'))
          )
        );
      }

      function GitgitConfigPage(props) {
        return h(GitgitSettings, { t: (props && props.t) || t });
      }

      function GitgitPanelIcon(props) {
        return h(Logo, { size: (props && typeof props.size === 'number') ? props.size : 20 });
      }

      function GitgitHome(props) {
        const tr = (props && props.t) ? props.t : t;
        const state = usePrefs();
        const netRoute = state.netRoute === 'cn' || state.netRoute === 'global' ? state.netRoute : 'auto';
        const siteLang = (typeof document !== 'undefined' && (document.documentElement.lang || '').toLowerCase().startsWith('zh')) ? 'zh' : 'en';
        const hostRef = React.useRef(null);
        const viewRef = React.useRef(null);
        const [problem, setProblem] = React.useState(null);
        const [loading, setLoading] = React.useState(true);

        React.useEffect(() => {
          setProblem(null);
          setLoading(true);
          const host = hostRef.current;
          const bridge = (typeof window !== 'undefined' && window.dshDesktop && window.dshDesktop.browser
            && typeof window.dshDesktop.browser.acquire === 'function') ? window.dshDesktop.browser : null;
          // No DSH Desktop bridge (DSH Go / Web / source preview): stay inside
          // DSH's main panel and show a localized explanation plus a real link.
          if (!host || !bridge) { setLoading(false); setProblem('bridge-unavailable'); return undefined; }
          let cancelled = false;
          let lease = null;
          let view = null;
          let unsubscribe = null;
          let onResize = null;
          let resizeObserver = null;
          let safeCssKey = null;
          let safeCssBusy = false;
          let safeReady = false;
          const EMBED_FALLBACK_CSS = 'html,html *{scrollbar-width:none!important;-ms-overflow-style:none}html *::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}@media (min-width:1024px) and (max-width:1279px){#detailRail{display:block!important;width:var(--sp-320)!important}#feed{padding-right:var(--sp-320)!important}}';
          const applyEmbedFallback = () => {
            if (!view || cancelled) return;
            try { Promise.resolve(view.insertCSS(EMBED_FALLBACK_CSS)).catch(() => {}); } catch (error) { /* old webview */ }
            try {
              Promise.resolve(view.executeJavaScript("(function(){try{localStorage.setItem('gitgit:guideSeen','true')}catch(e){}function c(){try{var s=document.querySelector('#sheet');if(s&&!s.hidden){var b=s.querySelector('.sheet-close');if(b)b.click()}}catch(e){}}var T=window['set'+'Timeout'];T(c,900);T(c,1800)})()")).catch(() => {});
            } catch (error) { /* optional */ }
          };
          const SAFE_CSS = ':root{--safe-top:56px !important;}';
          const dropSafeCss = () => {
            const key = safeCssKey;
            safeCssKey = null;
            if (!key || !view || typeof view.removeInsertedCSS !== 'function') return;
            try { Promise.resolve(view.removeInsertedCSS(key)).catch(() => {}); } catch (error) { /* page already gone */ }
          };
          /**
           * The collapsed DSH sidebar lets macOS window controls overlay the
           * main view. Shift the page's own topbar through its --safe-top
           * token so the page background still fills the strip — never a blank
           * band. Fall back to padding only when the webview has no insertCSS.
           */
          const syncSafeArea = () => {
            if (cancelled || !view) return;
            const rect = host.getBoundingClientRect();
            const collapsed = rect.left < 96 && rect.top < 48;
            if (!collapsed) {
              host.style.paddingTop = '0px';
              dropSafeCss();
              return;
            }
            if (!safeReady) return;
            if (typeof view.insertCSS !== 'function') {
              host.style.paddingTop = '56px';
              return;
            }
            host.style.paddingTop = '0px';
            if (safeCssKey || safeCssBusy) return;
            safeCssBusy = true;
            try {
              Promise.resolve(view.insertCSS(SAFE_CSS)).then((key) => {
                safeCssBusy = false;
                const r = host.getBoundingClientRect();
                const stillCollapsed = r.left < 96 && r.top < 48;
                if (cancelled || !stillCollapsed) {
                  if (key && typeof view.removeInsertedCSS === 'function') {
                    try { Promise.resolve(view.removeInsertedCSS(key)).catch(() => {}); } catch (error) { /* page already gone */ }
                  }
                  return;
                }
                safeCssKey = key;
              }).catch(() => {
                safeCssBusy = false;
                if (!cancelled && host.getBoundingClientRect().left < 96) host.style.paddingTop = '56px';
              });
            } catch (error) {
              safeCssBusy = false;
              host.style.paddingTop = '56px';
            }
          };
          (async () => {
            try {
              const reservation = await bridge.acquire('dsh-gitgit:main');
              if (cancelled) { await bridge.release(reservation.lease); return; }
              lease = reservation.lease;
              view = document.createElement('webview');
              viewRef.current = view;
              view.className = 'gg-webfeed-view';
              view.setAttribute('name', reservation.lease);
              view.setAttribute('partition', reservation.partition);
              view.setAttribute('allowpopups', '');
              view.setAttribute('src', 'about:blank#' + reservation.lease);
              view.addEventListener('dom-ready', () => {
                if (cancelled) return;
                try { view.loadURL(SITE_URL + '?ggnet=' + netRoute + '&gglang=' + siteLang + '&ggembed=1'); } catch (error) { console.error('[dsh-gitgit] webview load failed', error); setProblem('load-failed'); }
              }, { once: true });
              view.addEventListener('did-start-loading', () => { if (!cancelled) { setLoading(true); safeReady = false; host.style.paddingTop = '0px'; dropSafeCss(); } });
              view.addEventListener('did-stop-loading', () => { if (!cancelled) setLoading(false); });
              view.addEventListener('did-finish-load', () => { if (!cancelled) { setProblem(null); safeReady = true; syncSafeArea(); applyEmbedFallback(); } });
              view.addEventListener('did-fail-load', (event) => {
                if (!event.isMainFrame || event.errorCode === -3) return;
                if (!cancelled) {
                  console.error('[dsh-gitgit] webview did-fail-load', event.errorCode, event.errorDescription || '');
                  setLoading(false);
                  setProblem('load-failed');
                }
              });
              try { unsubscribe = bridge.onOpenRequested(reservation.lease, (url) => { try { window.open(url, '_blank', 'noopener,noreferrer'); } catch (error) { /* popup blocked */ } }); } catch (error) { /* optional */ }
              host.appendChild(view);
          const fit = () => {
            if (props && props.fitSidebar) { host.style.height = '100%'; syncSafeArea(); return; }
            const top = host.getBoundingClientRect().top;
            host.style.height = Math.max(320, Math.ceil(window.innerHeight - top)) + 'px';
            syncSafeArea();
          };
              fit();
              onResize = () => { fit(); };
              window.addEventListener('resize', onResize);
              if (typeof ResizeObserver !== 'undefined') { resizeObserver = new ResizeObserver(fit); resizeObserver.observe(host); }
            } catch (error) {
              console.error('[dsh-gitgit] webview setup failed', error);
              if (!cancelled) { setLoading(false); setProblem('load-failed'); }
            }
          })();
          return () => {
            cancelled = true;
            if (onResize) window.removeEventListener('resize', onResize);
            if (resizeObserver) resizeObserver.disconnect();
            if (unsubscribe) { try { unsubscribe(); } catch (error) { /* already gone */ } }
            dropSafeCss();
            viewRef.current = null;
            if (view) view.remove();
            if (lease && bridge && bridge.release) { try { Promise.resolve(bridge.release(lease)).catch(() => {}); } catch (error) { /* already gone */ } }
          };
        }, [netRoute, siteLang]);

        const retryMirror = () => {
          const v = viewRef.current;
          if (!v) { setLoading(false); setProblem('bridge-unavailable'); return; }
          setProblem(null); setLoading(true);
          try { v.loadURL(SITE_MIRROR + '?ggnet=' + netRoute + '&gglang=' + siteLang + '&ggembed=1'); }
          catch (error) { console.error('[dsh-gitgit] mirror load failed', error); setLoading(false); setProblem('load-failed'); }
        };
        const noBridge = problem === 'bridge-unavailable';
        const loadFailed = !!problem && !noBridge;
        const canRetryMirror = loadFailed && !!viewRef.current;
        return h('div', { className: 'gg-webfeed' + (props && props.fitSidebar ? ' gg-webfeed-side' : ''), ref: hostRef },
          !problem && loading ? h('div', { className: 'gg-webfeed-loading', role: 'status' }, tr('native.loading')) : null,
          noBridge ? h('div', { className: 'gg-webfeed-error', role: 'status', 'data-gitgit-fallback': 'no-bridge' },
            h('p', { className: 'gg-fallback-title' }, tr('native.bridgeTitle')),
            h('p', { className: 'gg-webfeed-detail' }, tr('native.bridgeDesc')),
            h('div', { className: 'gg-webfeed-actions' },
              h('a', { className: 'gg-nbtn gg-nbtn-primary', href: SITE_URL, target: '_blank', rel: 'noopener noreferrer', 'data-gitgit-open-browser': '' }, tr('native.openWeb'))
            )
          ) : null,
          loadFailed ? h('div', { className: 'gg-webfeed-error', role: 'alert', 'data-gitgit-fallback': 'load-error' },
            h('p', null, tr('native.loadError')),
            h('p', { className: 'gg-webfeed-detail' }, tr('native.loadErrorDetail')),
            h('p', { className: 'gg-webfeed-detail' }, tr('native.mirrorHint')),
            h('div', { className: 'gg-webfeed-actions' },
              canRetryMirror ? h('button', { type: 'button', className: 'gg-nbtn gg-nbtn-primary', 'data-gitgit-retry-mirror': '', onClick: retryMirror }, tr('native.mirror')) : null,
              h('a', { className: 'gg-nbtn', href: SITE_URL, target: '_blank', rel: 'noopener noreferrer', 'data-gitgit-open-browser': '' }, tr('native.openWeb'))
            )
          ) : null
        );
      }

      /** DSH-native right-sidebar tab: same gitgit webview, no browser chrome. */
      function GitgitSidebarBody(props) {
        return h('div', { className: 'gg-sidefeed' }, h(GitgitHome, Object.assign({}, props, { fitSidebar: true })));
      }

      const GITGIT_SIDEBAR_ID = 'dsh-gitgit:native-sidebar';
      // Distinct from the main panel id (`gitgit`): sharing the id made the
      // main view and the right-sidebar tab interfere with each other.
      const GITGIT_SIDEBAR_KIND = 'gitgit-sidebar';
      if (hasDesktopBrowserBridge()) {
        ctx.effect(() => ctx.sidebarRightTabs.register({
          id: GITGIT_SIDEBAR_ID,
          kind: GITGIT_SIDEBAR_KIND,
          title: () => t('panel.label'),
          keepMounted: true,
        }), 'dsh-gitgit: native sidebar tab type');
        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab', key: GITGIT_SIDEBAR_ID, locale: NS,
        }, GitgitSidebarBody)), 'dsh-gitgit: native sidebar tab body');
      }

      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main', key: 'gitgit', locale: NS,
      }, GitgitHome));

      // The sidebar nav page is an entry point too, so it has its own switch.
      // `slots.inject` returns the registration disposer; drop the entry when
      // the switch is off and re-register it when it comes back on.
      ctx.effect(() => {
        let dispose;
        const sync = () => {
          const on = prefs.getSnapshot().panel;
          if (on && dispose === undefined) {
            try {
              dispose = ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
                name: 'sidebar.panellist', id: 'gitgit', order: 20, label: () => t('panel.label'), locale: NS,
              }, GitgitPanelIcon));
            } catch (error) {
              console.error('[dsh-gitgit] could not register the sidebar page entry', error);
              dispose = undefined;
            }
          } else if (!on && dispose !== undefined) {
            try { dispose(); } catch (error) { console.error(error); }
            dispose = undefined;
          }
        };
        const stop = prefs.subscribe(sync);
        sync();
        return () => { stop(); if (dispose !== undefined) dispose(); };
      }, 'dsh-gitgit: sidebar page entry');

      ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
        name: 'conversation.session.header.utilities', id: 'gitgit', order: 20, locale: NS,
      }, TopbarButton));

      ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
        name: 'sidebar.footer.action', id: 'gitgit', order: 10, locale: NS,
      }, SidebarAction));

      // Plugins → gitgit: DSH renders the bundle's own settings
      // in plugins.bundle.config (keyed by the bundle package name). New DSH
      // profiles keep plugin options off the top-level Settings panel.
      ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
        name: 'plugins.bundle.config', key: 'dsh-gitgit', locale: NS,
      }, GitgitConfigPage));

      // The shortcut exists only while the setting is on.
      ctx.effect(() => {
        let dispose;
        const sync = () => {
          const on = prefs.getSnapshot().shortcut;
          if (on && dispose === undefined) {
            try {
              dispose = ctx.shortcuts.register({
                id: COMMAND_ID,
                label: () => t('command.open'),
                aliases: ['gitgit', 'github', 'open gitgit', '唤醒 gitgit'],
                defaults: {
                  'desktop:macos': { code: 'KeyG', modifiers: ['primary', 'shift'] },
                  'desktop:windows': { code: 'KeyG', modifiers: ['primary', 'shift'] },
                  'desktop:linux': { code: 'KeyG', modifiers: ['primary', 'shift'] },
                },
                regions: ['page', 'editable', 'terminal'],
                modals: [],
                resolve: () => {
                  if (!prefs.getSnapshot().shortcut) return { status: 'blocked', reason: t('command.disabled') };
                  const sidebarRight = ctx.get('sidebarRight');
                  if (sidebarRight && sidebarRight.mounted && sidebarRight.mounted.getSnapshot() === undefined) {
                    return { status: 'blocked', reason: t('command.noSession') };
                  }
                  return { status: 'handled', run: () => { wakeGitgit(); } };
                },
              });
            } catch (error) {
              console.error('[dsh-gitgit] could not register the shortcut', error);
              dispose = undefined;
            }
          } else if (!on && dispose !== undefined) {
            try { dispose(); } catch (error) { console.error(error); }
            dispose = undefined;
          }
        };
        const stop = prefs.subscribe(sync);
        sync();
        return () => { stop(); if (dispose !== undefined) dispose(); };
      }, 'dsh-gitgit: shortcut');
    }

    return { inject: ['slots', 'locale', 'shortcuts', 'sidebarRight', 'sidebarRightTabs'], apply };
  },
});
