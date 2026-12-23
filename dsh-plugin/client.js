/**
 * Client half of dsh-gitgit.
 *
 * Entry points: conversation.sessions header utilities (top bar),
 * sidebar.footer.action (left sidebar), sidebar.panellist (gitgit page), and
 * a global keyboard shortcut. All four are toggled in the bundle's own
 * plugins.bundle.config block on the DSH Plugins page.
 *
 * Opening follows DSH's own Chat link-opening preference (ui-chat
 * linkOpening): In-App Sidebar opens DSH's built-in right-sidebar browser,
 * Default Browser opens the system browser. Link opening is not copied into
 * a separate plugin preference.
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
    const PREFS_KEY = 'dsh-gitgit.prefs.v1';
    const COMMAND_ID = 'gitgit.open';

    const zh = {
      'action.open': '打开 gitgit',
      'action.failed': '没能打开 gitgit，请到「插件 → gitgit 快捷入口」页重试。',
      'settings.nav': 'gitgit',
      'settings.title': 'gitgit 快捷入口',
      'settings.lead': '开发时想找开源项目，不用离开 DSH：一键把 gitgit 叫出来。',
      'settings.entries': '快捷入口',
      'settings.topbar': '会话顶栏按钮',
      'settings.topbarDesc': '在会话顶栏右侧显示 gitgit 按钮。',
      'settings.sidebar': '侧栏底部入口',
      'settings.sidebarDesc': '在左侧栏底部、设置上方显示 gitgit 入口。',
      'settings.panel': '侧栏导航页',
      'settings.panelDesc': '在左侧栏顶部导航显示带 logo 的 gitgit 入口，点开是原生 gitgit 信息流。',
      'settings.shortcut': '快捷键',
      'settings.shortcutDesc': '默认在桌面端按 ⌘⇧⌥G 直接打开 gitgit（Windows / Linux 为 Ctrl+Shift+Alt+G）。可以在 DSH 的快捷键设置里改键。',
      'settings.opening': '打开方式',
      'settings.openingDesc': '跟随 DSH 的「通用设置 → 网页链接默认打开方式」：选「应用内侧边栏」时在 DSH 内打开，选「默认浏览器」时用系统浏览器打开。',
      'settings.openingNow': '当前：',
      'settings.modeSidebar': '应用内侧边栏',
      'settings.modeBrowser': '默认浏览器',
      'settings.agent': '给 Agent 的直接调用',
      'settings.agentDesc': '已注册 gitgit_search 工具：Agent 可以通过 gitgit 的服务端搜索接口找仓库，搜索脱敏由 gitgit 服务端完成。',
      'settings.openNow': '现在打开 gitgit',
      'settings.reset': '恢复默认',
      'settings.note': '开关立即生效，只保存在这台设备上。',
      'panel.label': 'gitgit',
      'settings.off': '已关闭',
      'settings.on': '已开启',
      'native.eyebrow': 'DSH 原生信息流',
      'native.tagline': 'GitHub，一屏一个仓库。',
      'native.loading': '正在加载 gitgit 热榜…',
      'native.loadError': '没能加载 gitgit 热榜',
      'native.loadErrorDesc': '检查网络后重试，其它 DSH 功能不受影响。',
      'native.retry': '再试一次',
      'native.refresh': '刷新',
      'native.openWeb': '打开网页版',
      'native.searchLabel': '搜索 gitgit 仓库',
      'native.searchPlaceholder': '搜索仓库、描述、话题…',
      'native.clear': '清除',
      'native.results': '个结果',
      'native.noResults': '没有匹配的仓库',
      'native.noResultsDesc': '换个关键词，或清除搜索回到热榜。',
      'native.emptyChannel': '这个频道暂时没有仓库',
      'native.emptyChannelDesc': '回到热门频道看看。',
      'native.channels': '频道',
      'native.channel.all': '全部',
      'native.channel.recommend': '热门',
      'native.channel.today': '近日热门',
      'native.channel.ai': 'AI',
      'native.channel.tools': '开发工具',
      'native.channel.selfhosted': '自托管',
      'native.channel.new': '新项目',
      'native.channel.fun': '有趣',
      'native.channel.python': 'Python',
      'native.channel.typescript': 'TypeScript',
      'native.channel.rust': 'Rust',
      'native.channel.go': 'Go',
      'native.stars': '星标',
      'native.forks': 'Fork',
      'native.language': '语言',
      'native.updated': '最近更新',
      'native.openGitgit': '网页版看这个',
      'native.openGithub': '打开 GitHub',
      'native.install': '安装',
      'native.copy': '复制',
      'native.copied': '已复制',
      'native.summary': '看它怎么用',
      'native.prev': '上一个',
      'native.next': '下一个',
      'native.keys': '↑ ↓ 切换',
      'native.generated': '热榜生成于',
      'native.count': '个仓库',
      'native.rank': '当前第',
      'command.open': '打开 gitgit',
      'command.disabled': 'gitgit 快捷入口已在插件设置中关闭',
      'command.noSession': '先打开一个会话',
    };
    const en = {
      'action.open': 'Open gitgit',
      'action.failed': 'Could not open gitgit. Retry from the gitgit quick access plugin page.',
      'settings.nav': 'gitgit',
      'settings.title': 'gitgit quick access',
      'settings.lead': 'When you want open-source project ideas during development, bring gitgit up without leaving DSH.',
      'settings.entries': 'Entry points',
      'settings.topbar': 'Session top-bar button',
      'settings.topbarDesc': 'Shows a gitgit button at the right of the session header.',
      'settings.sidebar': 'Sidebar footer entry',
      'settings.sidebarDesc': 'Shows a gitgit entry at the bottom of the left sidebar, above Settings.',
      'settings.panel': 'Sidebar page',
      'settings.panelDesc': 'Shows the gitgit page (with its logo) in the left sidebar navigation; opening it gives you the native gitgit feed.',
      'settings.shortcut': 'Keyboard shortcut',
      'settings.shortcutDesc': 'Press ⌘⇧⌥G on desktop to open gitgit (Ctrl+Shift+Alt+G on Windows / Linux). You can rebind it in Settings → Keyboard shortcuts.',
      'settings.opening': 'How it opens',
      'settings.openingDesc': 'Follows DSH → General settings → Open chat links in: In-App Sidebar opens gitgit beside your conversation; Default Browser opens it in your system browser.',
      'settings.openingNow': 'Now: ',
      'settings.modeSidebar': 'In-App Sidebar',
      'settings.modeBrowser': 'Default Browser',
      'settings.agent': 'Direct call for the agent',
      'settings.agentDesc': 'The gitgit_search tool is registered: the agent can search repositories through gitgit\'s server-side search endpoint, where gitgit applies its search filtering.',
      'settings.openNow': 'Open gitgit now',
      'settings.reset': 'Restore defaults',
      'settings.note': 'Switches apply immediately and are stored on this device only.',
      'panel.label': 'gitgit',
      'settings.off': 'Off',
      'settings.on': 'On',
      'native.eyebrow': 'DSH native feed',
      'native.tagline': 'GitHub, one repo per screen.',
      'native.loading': 'Loading the gitgit hot list…',
      'native.loadError': 'Could not load the gitgit hot list',
      'native.loadErrorDesc': 'Check your connection and retry; the rest of DSH is unaffected.',
      'native.retry': 'Try again',
      'native.refresh': 'Refresh',
      'native.openWeb': 'Open web version',
      'native.searchLabel': 'Search gitgit repositories',
      'native.searchPlaceholder': 'Search repos, descriptions, topics…',
      'native.clear': 'Clear',
      'native.results': 'results',
      'native.noResults': 'No matching repositories',
      'native.noResultsDesc': 'Try another keyword, or clear the search to return to the feed.',
      'native.emptyChannel': 'No repositories in this channel yet',
      'native.emptyChannelDesc': 'Go back to the Hot channel.',
      'native.channels': 'Channels',
      'native.channel.all': 'All',
      'native.channel.recommend': 'Hot',
      'native.channel.today': 'Today',
      'native.channel.ai': 'AI',
      'native.channel.tools': 'Dev Tools',
      'native.channel.selfhosted': 'Self-hosted',
      'native.channel.new': 'New',
      'native.channel.fun': 'Fun',
      'native.channel.python': 'Python',
      'native.channel.typescript': 'TypeScript',
      'native.channel.rust': 'Rust',
      'native.channel.go': 'Go',
      'native.stars': 'Stars',
      'native.forks': 'Forks',
      'native.language': 'Language',
      'native.updated': 'Updated',
      'native.openGitgit': 'View on gitgit web',
      'native.openGithub': 'Open GitHub',
      'native.install': 'Install',
      'native.copy': 'Copy',
      'native.copied': 'Copied',
      'native.summary': 'What it is for',
      'native.prev': 'Previous',
      'native.next': 'Next',
      'native.keys': '↑ ↓ to switch',
      'native.generated': 'Feed built',
      'native.count': 'repos',
      'native.rank': 'Rank',
      'command.open': 'Open gitgit',
      'command.disabled': 'The gitgit shortcut is turned off in the plugin settings',
      'command.noSession': 'Open a session first',
    };

    const CSS = [
      '.gg-mark{display:block;flex:none}',
      '.gg-brand{font-family:ui-serif,"New York",Georgia,"Songti SC",serif;font-weight:800;letter-spacing:-.02em;line-height:1.25}',
      '.gg-tb{position:relative;display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 8px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;line-height:1;white-space:nowrap;cursor:pointer}',
      '.gg-tb:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
      '.gg-tb:active{background:var(--dsw-alias-interactive-bg-active)}',
      '.gg-tb:focus-visible,.gg-side:focus-visible,.gg-switch:focus-visible,.gg-btn:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary));outline-offset:2px}',
      '@container (max-width: 520px){.gg-tb{padding:0 5px}.gg-tb-label{font-size:12px}}',
      '.gg-tb:hover::after,.gg-tb:focus-visible::after{content:attr(aria-label);position:absolute;top:calc(100% + 6px);right:0;z-index:50;padding:4px 8px;border-radius:6px;background:var(--dsw-alias-bg-overlay);border:.5px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary);font-size:12px;line-height:18px;white-space:nowrap;pointer-events:none}',
      '.gg-card-desc{margin:8px 0 14px;font-size:12.5px;line-height:1.5;color:var(--dsw-alias-label-secondary)}',
      '.gg-card-current{margin:-8px 0 14px;font-size:12.5px;line-height:1.5;color:var(--dsw-alias-label-primary)}',
      '.gg-side{display:flex;align-items:center;gap:10px;width:100%;height:36px;padding:0 10px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:14px;line-height:1;text-align:left;cursor:pointer;box-sizing:border-box}',
      '.gg-side:hover{background:var(--dsw-alias-interactive-bg-hover)}',
      '.gg-side:active{background:var(--dsw-alias-interactive-bg-active)}',
      '.gg-side-rail{width:36px;justify-content:center;padding:0}',
      '.gg-side-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.3;padding:1px 0 2px}',
      '.gg-settings{display:flex;flex-direction:column;gap:16px;width:100%;max-width:920px;margin:0 auto;padding-bottom:24px;container-type:inline-size;color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.5}',
      '.gg-cfg-grid{display:grid;grid-template-columns:minmax(0,1.12fr) minmax(0,.88fr);gap:16px;align-items:start}',
      '.gg-cfg-side{display:flex;flex-direction:column;gap:16px}',
      '.gg-settings h2{margin:0;font-size:20px;font-weight:600;line-height:1.3}',
      '.gg-lead{margin:0;color:var(--dsw-alias-label-secondary)}',
      '.gg-card{border:1px solid var(--dsw-alias-border-l1);border-radius:14px;padding:0 16px;background:var(--dsw-alias-bg-layer-1)}',
      '.gg-card-label{margin:14px 0 0;font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary);letter-spacing:.02em}',
      '.gg-row{display:flex;align-items:center;gap:16px;padding:14px 0}',
      '.gg-row+.gg-row{border-top:.5px solid var(--dsw-alias-border-l1)}',
      '.gg-row-text{flex:1;min-width:0}',
      '.gg-row-title{font-size:14px;font-weight:600}',
      '.gg-row-desc{margin-top:4px;font-size:12.5px;line-height:1.5;color:var(--dsw-alias-label-secondary)}',
      '.gg-switch{box-sizing:border-box;position:relative;flex:0 0 auto;width:36px;height:20px;padding:2px;border:0;border-radius:999px;corner-shape:round;background:var(--dsw-alias-border-l3);cursor:pointer;transition:background .15s}.gg-switch[aria-checked=\"true\"]{background:var(--dsw-alias-brand-primary)}',
      '.gg-switch-knob{display:block;width:16px;height:16px;border-radius:50%;corner-shape:round;background:var(--dsw-alias-switch-thumb);transition:transform .12s ease}',
      '.gg-switch[aria-checked=\'true\'] .gg-switch-knob{background:var(--dsw-alias-label-primary-foreground);transform:translateX(16px)}',
      '.gg-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}',
      '.gg-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;padding:0 10px;border:0.5px solid transparent;border-radius:var(--dsw-radius-sm);background:transparent;box-shadow:inset 0 0 0 var(--dsh-hairline-width,0.5px) var(--dsw-alias-border-l3);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer}',
      '.gg-btn:hover{background:var(--dsw-alias-interactive-bg-hover)}',
      '.gg-btn-primary{background:var(--dsw-alias-button-primary-fill);border-color:transparent;box-shadow:none;color:var(--dsw-alias-label-primary-foreground)}',
      '.gg-btn-primary:hover{background:var(--dsw-alias-button-primary-hover)}',
      '.gg-note{margin:0;font-size:12px;line-height:1.5;color:var(--dsw-alias-label-tertiary)}',
      '@container (max-width:640px){.gg-cfg-grid{grid-template-columns:minmax(0,1fr)}}',
      '@media(max-width:1100px){.gg-cfg-grid{grid-template-columns:minmax(0,1fr)}}',
      '@media(max-width:560px){.gg-settings{gap:12px}.gg-settings h2{font-size:18px}.gg-row{gap:10px}.gg-row-desc{font-size:12px}.gg-cfg-grid,.gg-cfg-side{gap:12px}}',
      ".gg-native{display:flex;flex-direction:column;box-sizing:border-box;width:100%;max-width:980px;min-height:100%;margin:0 auto;padding:24px 32px 44px;color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.5}",
      ".gg-native-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap}",
      ".gg-native-headline{min-width:0}",
      ".gg-native-brandline{display:flex;align-items:baseline;gap:14px;flex-wrap:wrap}",
      ".gg-native-word{margin:0;font-size:30px;line-height:1.15;font-weight:800}",
      ".gg-native-tagline{font-size:13px;color:var(--dsw-alias-label-secondary)}",
      ".gg-native-meta{margin:6px 0 0;font-size:12px;color:var(--dsw-alias-label-tertiary)}",
      ".gg-native-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap}",
      ".gg-channelbar{display:flex;gap:6px;overflow-x:auto;margin-top:18px;padding-bottom:4px;scrollbar-width:thin}",
      ".gg-channel{flex:none;height:28px;padding:0 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12.5px;line-height:1;cursor:pointer}",
      ".gg-channel:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}",
      ".gg-channel[aria-pressed=\"true\"]{border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);box-shadow:inset 0 0 0 1px var(--dsw-alias-brand-primary)}",
      ".gg-search{display:flex;align-items:center;gap:8px;margin-top:10px;height:38px;padding:0 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}",
      ".gg-search:focus-within{border-color:var(--dsw-alias-brand-primary)}",
      ".gg-search input{flex:1;min-width:0;height:100%;border:0;outline:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px}",
      ".gg-search input::placeholder{color:var(--dsw-alias-label-tertiary)}",
      ".gg-search-clear{flex:none;border:0;background:transparent;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:12px;cursor:pointer;padding:4px 2px}",
      ".gg-search-clear:hover{color:var(--dsw-alias-label-primary)}",
      ".gg-native-body{margin-top:14px;min-height:0}",
      ".gg-results-line{margin:0 0 10px;font-size:12px;color:var(--dsw-alias-label-tertiary)}",
      ".gg-repo{border:1px solid var(--dsw-alias-border-l1);border-radius:18px;padding:24px 28px;background:var(--dsw-alias-bg-layer-1);box-shadow:0 16px 36px rgba(0,0,0,.08)}",
      ".gg-repo-top{display:flex;align-items:flex-start;gap:14px}",
      ".gg-avatar{flex:none;width:48px;height:48px;border-radius:50%;object-fit:cover;background:var(--dsw-alias-border-l1)}",
      ".gg-avatar-fallback{display:grid;place-items:center;color:var(--dsw-alias-label-secondary);font-weight:700}",
      ".gg-repo-by{min-width:0;flex:1}",
      ".gg-repo-owner{margin:0;font-size:12px;line-height:1.3;color:var(--dsw-alias-label-tertiary)}",
      ".gg-repo-name{margin:2px 0 0;font-size:30px;line-height:1.15;font-weight:650;letter-spacing:-.01em;overflow-wrap:anywhere}",
      ".gg-repo-rank{flex:none;padding-top:2px;font-size:12px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}",
      ".gg-repo-desc{margin:18px 0 0;font-size:16px;line-height:1.6;text-wrap:pretty}",
      ".gg-repo-hook{margin:14px 0 0;padding:10px 14px;border-left:3px solid var(--dsw-alias-brand-primary);border-radius:0 8px 8px 0;background:var(--dsw-alias-interactive-bg-hover);font-size:14px;line-height:1.6}",
      ".gg-topics{display:flex;flex-wrap:wrap;gap:6px;margin-top:16px}",
      ".gg-topic{height:24px;padding:0 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11.5px;line-height:1;cursor:pointer}",
      ".gg-topic:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}",
      ".gg-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:18px 0 0;padding-top:16px;border-top:1px solid var(--dsw-alias-border-l1)}",
      ".gg-stat{margin:0}",
      ".gg-stat dt{margin:0;font-size:11px;color:var(--dsw-alias-label-tertiary)}",
      ".gg-stat dd{margin:3px 0 0;font-size:13.5px;font-weight:600;overflow-wrap:anywhere}",
      ".gg-repo-summary{margin:16px 0 0;font-size:12.5px;color:var(--dsw-alias-label-secondary)}",
      ".gg-repo-summary summary{cursor:pointer;width:fit-content;font-weight:500}",
      ".gg-repo-summary p{margin:8px 0 0;white-space:pre-wrap;line-height:1.55}",
      ".gg-install{display:flex;align-items:center;gap:10px;margin-top:14px;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);font-size:12px}",
      ".gg-install-label{flex:none;color:var(--dsw-alias-label-tertiary)}",
      ".gg-install code{flex:1;min-width:0;overflow:auto;white-space:nowrap;font:12px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace}",
      ".gg-repo-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:18px}",
      ".gg-nbtn{display:inline-flex;align-items:center;justify-content:center;height:34px;padding:0 14px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:1;cursor:pointer}",
      ".gg-nbtn:hover{background:var(--dsw-alias-interactive-bg-hover)}",
      ".gg-nbtn:active{transform:scale(.98)}",
      ".gg-nbtn-primary{border-color:transparent;background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground)}",
      ".gg-nbtn-primary:hover{background:var(--dsw-alias-button-primary-hover)}",
      ".gg-nbtn[disabled]{opacity:.4;cursor:default}",
      ".gg-pager{display:flex;align-items:center;gap:10px;margin-top:14px}",
      ".gg-pager-count{margin:0;flex:1;text-align:center;font-size:12px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}",
      ".gg-pager-hint{font-size:11.5px;color:var(--dsw-alias-label-tertiary)}",
      ".gg-native-state{margin:18px 0 0;padding:56px 20px;border:1px dashed var(--dsw-alias-border-l2);border-radius:18px;text-align:center;color:var(--dsw-alias-label-secondary)}",
      ".gg-state-title{margin:0;font-size:15px;color:var(--dsw-alias-label-primary)}",
      ".gg-state-desc{margin:6px 0 14px;font-size:12px;color:var(--dsw-alias-label-tertiary)}",
      ".gg-state-detail{margin:-8px 0 14px;font-size:11px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}",
      ".gg-spinner{display:inline-block;width:18px;height:18px;margin-bottom:8px;border:2px solid var(--dsw-alias-border-l2);border-top-color:var(--dsw-alias-brand-primary);border-radius:50%;animation:gg-spin .8s linear infinite}",
      "@keyframes gg-spin{to{transform:rotate(360deg)}}",
      ".gg-channel,.gg-topic,.gg-nbtn,.gg-search-clear{transition:background-color .15s ease,border-color .15s ease,color .15s ease}",
      ".gg-channel:focus-visible,.gg-topic:focus-visible,.gg-nbtn:focus-visible,.gg-search-clear:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary));outline-offset:2px}",
      "@media(max-width:900px){.gg-native{padding:70px 20px 32px}.gg-repo{padding:20px}.gg-repo-name{font-size:26px}.gg-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.gg-pager-hint{display:none}}",
      "@media(max-width:600px){.gg-native{padding:56px 14px 28px}.gg-native-word{font-size:25px}.gg-repo-name{font-size:22px}.gg-repo{border-radius:14px}.gg-repo-desc{font-size:14.5px}.gg-repo-actions .gg-nbtn{flex:1 1 calc(50% - 4px);min-width:0}}",
      "@media(prefers-reduced-motion:reduce){.gg-spinner{animation-duration:3s}.gg-nbtn:active{transform:none}.gg-channel,.gg-topic,.gg-nbtn,.gg-search-clear{transition:none}}",
    ].join('');

    function defaultPrefs() {
      return { topbar: true, sidebar: true, panel: true, shortcut: true };
    }

    function readPrefs() {
      const base = defaultPrefs();
      try {
        const raw = window.localStorage.getItem(PREFS_KEY);
        if (!raw) return base;
        const got = JSON.parse(raw);
        if (got && typeof got === 'object') {
          if (typeof got.topbar === 'boolean') base.topbar = got.topbar;
          if (typeof got.sidebar === 'boolean') base.sidebar = got.sidebar;
          if (typeof got.panel === 'boolean') base.panel = got.panel;
          if (typeof got.shortcut === 'boolean') base.shortcut = got.shortcut;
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
          try { window.localStorage.removeItem(PREFS_KEY); } catch (error) { /* memory only */ }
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

    /** @param {any} ctx */
    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-gitgit: locale');
      const t = ctx.locale.bind(NS);
      const prefs = createPrefs();
      const usePrefs = () => useSyncExternalStore(prefs.subscribe, prefs.getSnapshot, prefs.getSnapshot);

      // DSH's own link-opening preference is the single source of truth: the
      // same choice that controls chat links (In-App Sidebar / Default Browser)
      // controls gitgit. Read its config form live so changing it in DSH applies
      // on the next open without reloading the plugin.
      const configForms = ctx.get('configForms');
      let chatSettings;
      try { chatSettings = configForms && typeof configForms.get === 'function' ? configForms.get('ui-chat') : undefined; } catch (error) { chatSettings = undefined; }
      const linkOpeningSource = {
        getSnapshot() {
          try {
            const snapshot = chatSettings && typeof chatSettings.getSnapshot === 'function' ? chatSettings.getSnapshot() : undefined;
            const value = snapshot && snapshot.value ? snapshot.value.linkOpening : undefined;
            return value === 'new-tab' ? 'new-tab' : 'sidebar';
          } catch (error) { return 'sidebar'; }
        },
        subscribe(listener) {
          if (chatSettings && typeof chatSettings.subscribe === 'function') {
            try { return chatSettings.subscribe(listener); } catch (error) { /* no preference source */ }
          }
          return () => {};
        },
      };
      const useLinkOpening = () => useSyncExternalStore(linkOpeningSource.subscribe, linkOpeningSource.getSnapshot, linkOpeningSource.getSnapshot);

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

      /**
       * Open gitgit. Desktop uses DSH's own right-sidebar browser tab, which
       * preserves the app's theme, sizing and history. A browser surface
       * without that tab type falls back to a normal new tab.
       */
      function wakeGitgit(url) {
        const target = (typeof url === 'string' && url) ? url : SITE_URL;
        if (linkOpeningSource.getSnapshot() === 'sidebar') {
          const sidebarRight = ctx.get('sidebarRight');
          const tabTypes = ctx.get('sidebarRightTabs');
          let browserType;
          try { browserType = tabTypes && typeof tabTypes.get === 'function' ? tabTypes.get('browser') : undefined; } catch (error) { browserType = undefined; }
          if (sidebarRight && browserType !== undefined) {
            try {
              sidebarRight.openTab('browser', { params: { url: target } });
              return true;
            } catch (error) {
              console.error('[dsh-gitgit] right-sidebar browser failed, falling back to a new tab', error);
            }
          }
        }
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

      function notifyFailure(tr) {
        try { window.alert(tr('action.failed')); } catch (error) { /* alert can be unavailable */ }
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

      function GitgitConfigPage(props) {
        const state = usePrefs();
        const opening = useLinkOpening();
        const tr = (props && props.t) ? props.t : t;
        const row = (key) => h('div', { className: 'gg-row' },
          h('div', { className: 'gg-row-text' },
            h('div', { className: 'gg-row-title' }, tr('settings.' + key)),
            h('div', { className: 'gg-row-desc' }, tr('settings.' + key + 'Desc'))
          ),
          h(Switch, { checked: !!state[key], label: tr('settings.' + key), onChange: () => prefs.set({ [key]: !state[key] }) })
        );
        return h('div', { className: 'gg-settings' },
          h('p', { className: 'gg-lead' }, tr('settings.lead')),
          h('div', { className: 'gg-cfg-grid' },
            h('div', { className: 'gg-card' },
              h('div', { className: 'gg-card-label' }, tr('settings.entries')),
              row('topbar'),
              row('sidebar'),
              row('panel'),
              row('shortcut')
            ),
            h('div', { className: 'gg-cfg-side' },
              h('div', { className: 'gg-card' },
                h('div', { className: 'gg-card-label' }, tr('settings.opening')),
                h('p', { className: 'gg-card-desc' }, tr('settings.openingDesc')),
                h('p', { className: 'gg-card-current' }, tr('settings.openingNow') + (opening === 'new-tab' ? tr('settings.modeBrowser') : tr('settings.modeSidebar')))
              ),
              h('div', { className: 'gg-card' },
                h('div', { className: 'gg-card-label' }, tr('settings.agent')),
                h('p', { className: 'gg-card-desc' }, tr('settings.agentDesc'))
              )
            )
          ),
          h('div', { className: 'gg-actions' },
            h('button', { type: 'button', className: 'gg-btn gg-btn-primary', onClick: () => { if (!wakeGitgit()) notifyFailure(tr); } }, tr('settings.openNow')),
            h('button', { type: 'button', className: 'gg-btn', onClick: () => prefs.reset() }, tr('settings.reset'))
          ),
          h('p', { className: 'gg-note' }, tr('settings.note'))
        );
      }



      function GitgitPanelIcon(props) {
        return h(Logo, { size: (props && typeof props.size === 'number') ? props.size : 20 });
      }

      const NATIVE_CHANNELS = ['recommend', 'today', 'ai', 'tools', 'selfhosted', 'new', 'fun', 'python', 'typescript', 'rust', 'go'];
      let ggFeedCache = null;

      function uiLocale() {
        try { return (document.documentElement.lang || undefined); } catch (error) { return undefined; }
      }

      function fmtCount(value) {
        const n = Number(value) || 0;
        try { return new Intl.NumberFormat(uiLocale(), { notation: n >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(n); }
        catch (error) { return String(n); }
      }

      function padTwo(n) { return String(n).padStart(2, '0'); }

      function fmtDay(iso) {
        const date = new Date(iso || '');
        if (Number.isNaN(date.getTime())) return '—';
        return date.getFullYear() + '-' + padTwo(date.getMonth() + 1) + '-' + padTwo(date.getDate());
      }

      function fmtWhen(date) {
        return padTwo(date.getMonth() + 1) + '-' + padTwo(date.getDate()) + ' ' + padTwo(date.getHours()) + ':' + padTwo(date.getMinutes());
      }

      function GitgitHome(props) {
        const tr = (props && props.t) ? props.t : t;
        const [feed, setFeed] = React.useState(() => ggFeedCache ? { status: 'ready', data: ggFeedCache } : { status: 'loading' });
        const [reload, setReload] = React.useState(0);
        const [channel, setChannel] = React.useState('recommend');
        const [query, setQuery] = React.useState('');
        const [index, setIndex] = React.useState(0);
        const [copied, setCopied] = React.useState(false);

        React.useEffect(() => {
          if (reload === 0 && ggFeedCache) return undefined;
          const controller = new AbortController();
          let finished = false;
          setFeed({ status: 'loading' });
          const fail = (error) => {
            if (finished || controller.signal.aborted) return;
            finished = true;
            console.error('[dsh-gitgit] feed load failed', error);
            setFeed({ status: 'error', detail: error && error.message ? String(error.message) : String(error) });
          };
          try {
            const xhr = new XMLHttpRequest();
            xhr.open('GET', SITE_URL + 'feed.json?t=' + Date.now(), true);
            xhr.timeout = 20000;
            xhr.onload = () => {
              if (finished || controller.signal.aborted) return;
              if (xhr.status < 200 || xhr.status >= 300) { fail(new Error('HTTP ' + xhr.status)); return; }
              let data;
              try { data = JSON.parse(xhr.responseText); } catch (error) { fail(error); return; }
              if (!data || !Array.isArray(data.items)) { fail(new Error('invalid gitgit feed')); return; }
              finished = true;
              ggFeedCache = data;
              setFeed({ status: 'ready', data });
            };
            xhr.onerror = () => fail(new Error('network error'));
            xhr.ontimeout = () => fail(new Error('request timed out'));
            xhr.onabort = () => { finished = true; };
            controller.signal.addEventListener('abort', () => { try { xhr.abort(); } catch (error) { /* already closed */ } }, { once: true });
            xhr.send();
          } catch (error) { fail(error); }
          return () => controller.abort();
        }, [reload]);

        const items = feed.status === 'ready' ? feed.data.items : [];
        const q = query.trim().toLowerCase();
        const channelItems = React.useMemo(() => {
          if (channel === 'all') return items;
          return items.filter((it) => Array.isArray(it.channels) && it.channels.includes(channel));
        }, [items, channel]);
        const visible = React.useMemo(() => {
          if (!q) return channelItems;
          return items.filter((it) => {
            if (Array.isArray(it.topics) && it.topics.some((topic) => String(topic).toLowerCase().includes(q))) return true;
            return [it.full_name, it.description, it.hook, it.language, it.summary].some((field) => typeof field === 'string' && field.toLowerCase().includes(q));
          });
        }, [items, channelItems, q]);
        const at = visible.length ? Math.min(index, visible.length - 1) : 0;
        const item = visible[at] || null;

        function go(delta) {
          if (!visible.length) return;
          setCopied(false);
          setIndex((old) => Math.max(0, Math.min(visible.length - 1, Math.min(old, visible.length - 1) + delta)));
        }

        React.useEffect(() => {
          const onKey = (event) => {
            if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
            const target = event.target;
            const tag = target && target.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (target && target.isContentEditable)) return;
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
            event.preventDefault();
            setIndex((old) => {
              const max = visible.length - 1;
              if (max < 0) return 0;
              return Math.max(0, Math.min(max, Math.min(old, max) + (event.key === 'ArrowDown' ? 1 : -1)));
            });
          };
          window.addEventListener('keydown', onKey);
          return () => window.removeEventListener('keydown', onKey);
        }, [visible.length]);

        const generatedAt = feed.status === 'ready' && feed.data.generated_at ? new Date(feed.data.generated_at) : null;
        let generatedText = '';
        if (generatedAt && !Number.isNaN(generatedAt.getTime())) generatedText = fmtWhen(generatedAt);
        const count = feed.status === 'ready' ? (feed.data.count || items.length) : 0;

        const head = h('header', { className: 'gg-native-head' },
          h('div', { className: 'gg-native-headline' },
            h('div', { className: 'gg-native-brandline' },
              h('h1', { className: 'gg-brand gg-native-word' }, 'gitgit'),
              h('span', { className: 'gg-native-tagline' }, tr('native.tagline'))
            ),
            h('p', { className: 'gg-native-meta' },
              feed.status === 'ready'
                ? tr('native.generated') + ' ' + generatedText + ' · ' + count + ' ' + tr('native.count')
                : tr('native.eyebrow')
            )
          ),
          h('div', { className: 'gg-native-tools' },
            h('button', { type: 'button', className: 'gg-nbtn', onClick: () => { setReload((n) => n + 1); setIndex(0); setCopied(false); } }, tr('native.refresh')),
            h('button', { type: 'button', className: 'gg-nbtn', onClick: () => { if (!wakeGitgit()) notifyFailure(tr); } }, tr('native.openWeb'))
          )
        );

        const channelIds = NATIVE_CHANNELS.filter((id) => items.some((it) => Array.isArray(it.channels) && it.channels.includes(id)));
        const channelBar = feed.status === 'ready' && items.length > 0
          ? h('div', { className: 'gg-channelbar', role: 'group', 'aria-label': tr('native.channels') },
              h('button', { type: 'button', className: 'gg-channel', 'aria-pressed': channel === 'all', onClick: () => { setChannel('all'); setIndex(0); setCopied(false); } }, tr('native.channel.all')),
              channelIds.map((id) => h('button', {
                key: id, type: 'button', className: 'gg-channel', 'aria-pressed': channel === id,
                onClick: () => { setChannel(id); setIndex(0); setCopied(false); },
              }, tr('native.channel.' + id)))
            )
          : null;

        const searchBar = feed.status === 'ready' && items.length > 0
          ? h('div', { className: 'gg-search', role: 'search' },
              h('input', {
                type: 'search', value: query, placeholder: tr('native.searchPlaceholder'), 'aria-label': tr('native.searchLabel'),
                autoComplete: 'off', spellCheck: false,
                onChange: (event) => { setQuery(event.target.value); setIndex(0); setCopied(false); },
              }),
              query ? h('button', { type: 'button', className: 'gg-search-clear', onClick: () => { setQuery(''); setIndex(0); setCopied(false); } }, tr('native.clear')) : null
            )
          : null;

        let body;
        if (feed.status === 'loading') {
          body = h('div', { className: 'gg-native-state', role: 'status' },
            h('span', { className: 'gg-spinner', 'aria-hidden': 'true' }),
            h('p', { className: 'gg-state-title' }, tr('native.loading')),
            feed.detail ? h('p', { className: 'gg-state-detail' }, feed.detail) : null
          );
        } else if (feed.status === 'error') {
          body = h('div', { className: 'gg-native-state', role: 'alert' },
            h('p', { className: 'gg-state-title' }, tr('native.loadError')),
            h('p', { className: 'gg-state-desc' }, tr('native.loadErrorDesc')),
            feed.detail ? h('p', { className: 'gg-state-detail' }, feed.detail) : null,
            h('button', { type: 'button', className: 'gg-nbtn', onClick: () => { setReload((n) => n + 1); setIndex(0); } }, tr('native.retry'))
          );
        } else if (!visible.length) {
          body = h('div', { className: 'gg-native-state' },
            h('p', { className: 'gg-state-title' }, q ? tr('native.noResults') : tr('native.emptyChannel')),
            h('p', { className: 'gg-state-desc' }, q ? tr('native.noResultsDesc') : tr('native.emptyChannelDesc')),
            h('button', { type: 'button', className: 'gg-nbtn', onClick: () => { if (q) setQuery(''); else setChannel('recommend'); setIndex(0); } }, q ? tr('native.clear') : tr('native.channel.recommend'))
          );
        } else {
          const repoTags = item.topics && item.topics.length ? h('div', { className: 'gg-topics' },
            item.topics.slice(0, 8).map((topic) => h('button', { key: topic, type: 'button', className: 'gg-topic', onClick: () => { setQuery(topic); setIndex(0); } }, topic))
          ) : null;
          const copyInstall = () => {
            if (!item.install || !navigator.clipboard || !navigator.clipboard.writeText) return;
            try {
              const result = navigator.clipboard.writeText(item.install);
              if (result && typeof result.then === 'function') result.then(() => setCopied(true)).catch(() => {});
              else setCopied(true);
            } catch (error) { console.error('[dsh-gitgit] clipboard failed', error); }
          };
          const repo = h('article', { className: 'gg-repo', 'aria-label': item.full_name },
            h('div', { className: 'gg-repo-top' },
              item.avatar ? h('img', { className: 'gg-avatar', src: item.avatar, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer', onError: (event) => { event.currentTarget.style.visibility = 'hidden'; } }) : h('span', { className: 'gg-avatar gg-avatar-fallback', 'aria-hidden': 'true' }, (item.owner || '?').slice(0, 1).toUpperCase()),
              h('div', { className: 'gg-repo-by' },
                h('p', { className: 'gg-repo-owner' }, item.owner || ''),
                h('h2', { className: 'gg-repo-name' }, item.name || item.full_name)
              ),
              h('span', { className: 'gg-repo-rank', 'aria-hidden': 'true' }, '#' + (at + 1))
            ),
            item.description ? h('p', { className: 'gg-repo-desc' }, item.description) : null,
            item.hook ? h('blockquote', { className: 'gg-repo-hook' }, item.hook) : null,
            repoTags,
            h('dl', { className: 'gg-stats' },
              h('div', { className: 'gg-stat' }, h('dt', null, tr('native.stars')), h('dd', null, fmtCount(item.stars))),
              h('div', { className: 'gg-stat' }, h('dt', null, tr('native.forks')), h('dd', null, fmtCount(item.forks))),
              h('div', { className: 'gg-stat' }, h('dt', null, tr('native.language')), h('dd', null, item.language || '—')),
              h('div', { className: 'gg-stat' }, h('dt', null, tr('native.updated')), h('dd', null, fmtDay(item.pushed_at)))
            ),
            item.summary ? h('details', { className: 'gg-repo-summary' },
              h('summary', null, tr('native.summary')),
              h('p', null, item.summary)
            ) : null,
            item.install ? h('div', { className: 'gg-install' },
              h('span', { className: 'gg-install-label' }, tr('native.install')),
              h('code', null, item.install),
              h('button', { type: 'button', className: 'gg-search-clear', onClick: copyInstall, 'aria-live': 'polite' }, copied ? tr('native.copied') : tr('native.copy'))
            ) : null,
            h('div', { className: 'gg-repo-actions' },
              h('button', { type: 'button', className: 'gg-nbtn gg-nbtn-primary', onClick: () => { if (!wakeGitgit(SITE_URL + '?repo=' + encodeURIComponent(item.full_name))) notifyFailure(tr); } }, tr('native.openGitgit')),
              h('button', { type: 'button', className: 'gg-nbtn', onClick: () => { try { window.open('https://github.com/' + item.full_name, '_blank', 'noopener,noreferrer'); } catch (error) { notifyFailure(tr); } } }, tr('native.openGithub'))
            )
          );
          body = h('div', { className: 'gg-native-body' },
            q ? h('p', { className: 'gg-results-line', role: 'status' }, visible.length + ' ' + tr('native.results')) : null,
            repo,
            h('div', { className: 'gg-pager' },
              h('button', { type: 'button', className: 'gg-nbtn', disabled: at <= 0, onClick: () => go(-1) }, '← ' + tr('native.prev')),
              h('p', { className: 'gg-pager-count', 'aria-live': 'polite' }, (at + 1) + ' / ' + visible.length),
              h('button', { type: 'button', className: 'gg-nbtn', disabled: at >= visible.length - 1, onClick: () => go(1) }, tr('native.next') + ' →'),
              h('span', { className: 'gg-pager-hint' }, tr('native.keys'))
            )
          );
        }

        return h('div', { className: 'gg-native', 'aria-busy': feed.status === 'loading' }, head, channelBar, searchBar, body);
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

      // DSH's Plugins page renders a bundle's own configuration in its
      // plugins.bundle.config slot (keyed by the bundle package name). This is
      // the current DSH home for plugin options; no extra Settings section.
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
                  'desktop:macos': { code: 'KeyG', modifiers: ['primary', 'shift', 'alt'] },
                  'desktop:windows': { code: 'KeyG', modifiers: ['primary', 'shift', 'alt'] },
                  'desktop:linux': { code: 'KeyG', modifiers: ['primary', 'shift', 'alt'] },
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

    return { inject: ['slots', 'locale', 'shortcuts'], apply };
  },
});
