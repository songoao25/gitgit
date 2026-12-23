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
      'settings.panelDesc': '在左侧栏顶部导航显示带新 logo 的 gitgit 入口，点开是 gitgit 快捷主页。',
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
      'home.eyebrow': 'DSH 快捷入口',
      'home.headline': '像刷短视频一样刷 GitHub。',
      'home.lead': '一屏一个仓库，上滑看下一个项目。页面每次都从 gitgit.songsong.win 直接加载，主站一更新这里就是新的。',
      'home.open': '在右侧浏览器打开 gitgit',
      'home.external': '在新标签页打开',
      'home.loading': '正在读取主站最新状态…',
      'home.error': '暂时读不到主站状态，不影响打开。',
      'home.updated': '主站当前版本',
      'home.live': '实时加载',
      'home.tip': '快捷入口可以在「插件 → gitgit 快捷入口」页里分别开关；打开方式跟随 DSH 的「网页链接默认打开方式」。',
      'settings.off': '已关闭',
      'settings.on': '已开启',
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
      'settings.panelDesc': 'Shows the new-logo gitgit page in the left sidebar navigation; opening it gives you a quick launcher panel.',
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
      'home.eyebrow': 'DSH quick access',
      'home.headline': 'Swipe through GitHub.',
      'home.lead': 'One repo per screen — swipe up for the next project. It always loads the live gitgit.songsong.win, so site updates show up here.',
      'home.open': 'Open gitgit in the right sidebar',
      'home.external': 'Open in a new tab',
      'home.loading': 'Reading the latest status from the site…',
      'home.error': 'Could not read the site status now — opening still works.',
      'home.updated': 'Site version',
      'home.live': 'live',
      'home.tip': 'Each entry point can be switched on the Plugins → gitgit quick access page; opening follows DSH\'s link-opening setting.',
      'settings.off': 'Off',
      'settings.on': 'On',
      'command.open': 'Open gitgit',
      'command.disabled': 'The gitgit shortcut is turned off in the plugin settings',
      'command.noSession': 'Open a session first',
    };

    const CSS = [
      '.gg-mark{display:block;flex:none}',
      '.gg-brand{font-family:ui-serif,"New York",Georgia,"Songti SC",serif;font-weight:800;letter-spacing:-.02em}',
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
      '.gg-side-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.gg-settings{display:flex;flex-direction:column;gap:16px;max-width:720px;padding-bottom:24px;color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.5}',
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
      '@media(max-width:560px){.gg-settings{gap:12px}.gg-settings h2{font-size:18px}.gg-row{gap:10px}.gg-row-desc{font-size:12px}}',
      '.gg-home{display:flex;align-items:center;justify-content:center;min-height:100%;box-sizing:border-box;padding:44px 32px;color:var(--dsw-alias-label-primary)}',
      '.gg-home-shell{width:100%;max-width:620px}',
      '.gg-home-eyebrow{display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:500;color:var(--dsw-alias-label-secondary)}',
      '.gg-home-brand{font-size:20px;line-height:1;color:var(--dsw-alias-label-primary)}',
      '.gg-home-dot{opacity:.45}',
      '.gg-home h1{margin:16px 0 0;font-size:clamp(34px,6vw,54px);line-height:1.08;letter-spacing:-.02em;font-weight:600;text-wrap:balance}',
      '.gg-home-lead{margin:16px 0 0;max-width:560px;font-size:15px;line-height:1.7;color:var(--dsw-alias-label-secondary)}',
      '.gg-home-actions{margin-top:24px;display:flex;gap:10px;flex-wrap:wrap}',
      '.gg-home-open{height:36px;font-size:14px;padding:0 16px}',
      '.gg-home-status{margin:22px 0 0;font-size:12px;line-height:1.5;color:var(--dsw-alias-label-tertiary)}',
      '.gg-home-tip{margin:6px 0 0;font-size:12px;line-height:1.5;color:var(--dsw-alias-label-tertiary)}',
      '@media(max-width:600px){.gg-home{padding:28px 20px;align-items:flex-start}}',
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

    // The complete gitgit wordmark, outlined from New York at weight 800 (the
    // site's ui-serif brand stack). The DSH sidebar entry uses this same
    // blue-purple software-icon tile as site/favicon.svg; all other plugin UI
    // uses plain serif brand text with no tile.
    const WORDMARK_GLYPHS = [
      { x: 0, d: 'M71 689Q71 783 136.5 851.5Q202 920 315 957.5Q428 995 570 995Q643 995 705 984Q767 973 820 957L1131 979L1131 929L824 955Q938 925 1004 859Q1070 793 1070 703Q1070 610 1004.5 542Q939 474 826.5 436.5Q714 399 571 399Q541 399 512 401Q483 403 455 406Q402 399 369 375.5Q336 352 336 312Q336 268 383 244.5Q430 221 529 221L648 221Q881 221 990 134Q1099 47 1099 -105Q1099 -189 1056.5 -258Q1014 -327 939.5 -377Q865 -427 767.5 -454.5Q670 -482 560 -482Q400 -482 282.5 -457.5Q165 -433 101.5 -387Q38 -341 37 -280Q37 -228 81 -189Q125 -150 227.5 -127.5Q330 -105 504 -103Q301 -108 180 -40Q59 28 59 149Q60 257 158.5 329Q257 401 454 406Q341 420 254.5 456Q168 492 119.5 550.5Q71 609 71 689ZM442 701Q442 566 474.5 484Q507 402 571 402Q641 402 670 477.5Q699 553 699 691Q699 826 667 909Q635 992 570 992Q500 992 471 916Q442 840 442 701ZM332 -281Q332 -369 395 -424Q458 -479 560 -479Q674 -479 748 -424.5Q822 -370 822 -276Q822 -196 769 -149.5Q716 -103 606 -103L506 -103Q424 -107 378 -153Q332 -199 332 -281Z' },
      { x: 1115, d: 'M507 992L507 125Q507 68 525.5 42.5Q544 17 602 1L602 0L31 0L31 1Q89 17 107 42.5Q125 68 125 125L125 801Q125 862 114 881.5Q103 901 61 919L31 932L31 933ZM302 1086.74Q229.55 1086.74 177.58 1133.46Q125.6 1180.19 125.6 1250.53Q125.6 1320.88 177.58 1367.08Q229.55 1413.28 302 1413.28Q375.5 1413.28 426.95 1367.08Q478.4 1320.88 478.4 1250.53Q478.4 1180.19 426.95 1133.46Q375.5 1086.74 302 1086.74Z' },
      { x: 1702.67, d: 'M127 281L127 928L37 928L37 929L508 1262L509 1262L509 955L695 978L695 928L509 953L509 234Q509 157 539.5 122Q570 87 617 87Q644 87 666.5 98Q689 109 703 128L703 127Q679 71 605.5 27Q532 -17 428 -17Q337 -16 269.5 16Q202 48 164.5 114Q127 180 127 281Z' },
      { x: 2347.67, d: 'M71 689Q71 783 136.5 851.5Q202 920 315 957.5Q428 995 570 995Q643 995 705 984Q767 973 820 957L1131 979L1131 929L824 955Q938 925 1004 859Q1070 793 1070 703Q1070 610 1004.5 542Q939 474 826.5 436.5Q714 399 571 399Q541 399 512 401Q483 403 455 406Q402 399 369 375.5Q336 352 336 312Q336 268 383 244.5Q430 221 529 221L648 221Q881 221 990 134Q1099 47 1099 -105Q1099 -189 1056.5 -258Q1014 -327 939.5 -377Q865 -427 767.5 -454.5Q670 -482 560 -482Q400 -482 282.5 -457.5Q165 -433 101.5 -387Q38 -341 37 -280Q37 -228 81 -189Q125 -150 227.5 -127.5Q330 -105 504 -103Q301 -108 180 -40Q59 28 59 149Q60 257 158.5 329Q257 401 454 406Q341 420 254.5 456Q168 492 119.5 550.5Q71 609 71 689ZM442 701Q442 566 474.5 484Q507 402 571 402Q641 402 670 477.5Q699 553 699 691Q699 826 667 909Q635 992 570 992Q500 992 471 916Q442 840 442 701ZM332 -281Q332 -369 395 -424Q458 -479 560 -479Q674 -479 748 -424.5Q822 -370 822 -276Q822 -196 769 -149.5Q716 -103 606 -103L506 -103Q424 -107 378 -153Q332 -199 332 -281Z' },
      { x: 3462.67, d: 'M507 992L507 125Q507 68 525.5 42.5Q544 17 602 1L602 0L31 0L31 1Q89 17 107 42.5Q125 68 125 125L125 801Q125 862 114 881.5Q103 901 61 919L31 932L31 933ZM302 1086.74Q229.55 1086.74 177.58 1133.46Q125.6 1180.19 125.6 1250.53Q125.6 1320.88 177.58 1367.08Q229.55 1413.28 302 1413.28Q375.5 1413.28 426.95 1367.08Q478.4 1320.88 478.4 1250.53Q478.4 1180.19 426.95 1133.46Q375.5 1086.74 302 1086.74Z' },
      { x: 4050.33, d: 'M127 281L127 928L37 928L37 929L508 1262L509 1262L509 955L695 978L695 928L509 953L509 234Q509 157 539.5 122Q570 87 617 87Q644 87 666.5 98Q689 109 703 128L703 127Q679 71 605.5 27Q532 -17 428 -17Q337 -16 269.5 16Q202 48 164.5 114Q127 180 127 281Z' },
    ];

    function Logo({ size }) {
      const s = size || 18;
      const gradientId = 'gg-bg-' + React.useId().replace(/:/g, '');
      return h('svg', {
        className: 'gg-mark', width: s, height: s, viewBox: '0 0 36 36', 'aria-hidden': 'true', focusable: 'false',
      },
        h('defs', null, h('linearGradient', { id: gradientId, x1: 0, y1: 0, x2: 1, y2: 1 },
          h('stop', { offset: 0, stopColor: '#0265ff' }),
          h('stop', { offset: 0.55, stopColor: '#2b1ed7' }),
          h('stop', { offset: 1, stopColor: '#9144ce' })
        )),
        h('rect', { width: 36, height: 36, fill: 'url(#' + gradientId + ')' }),
        h('g', { fill: '#ffffff', transform: 'translate(18 18) scale(0.00514984130859375 -0.00514984130859375) translate(-2497.666666666667 -465.64141845703125)' },
          WORDMARK_GLYPHS.map((glyph) => h('path', { key: glyph.x, transform: 'translate(' + glyph.x + ' 0)', d: glyph.d }))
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
      function wakeGitgit() {
        if (linkOpeningSource.getSnapshot() === 'sidebar') {
          const sidebarRight = ctx.get('sidebarRight');
          const tabTypes = ctx.get('sidebarRightTabs');
          let browserType;
          try { browserType = tabTypes && typeof tabTypes.get === 'function' ? tabTypes.get('browser') : undefined; } catch (error) { browserType = undefined; }
          if (sidebarRight && browserType !== undefined) {
            try {
              sidebarRight.openTab('browser', { params: { url: SITE_URL } });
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
          window.open(SITE_URL, '_blank', 'noopener,noreferrer');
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
        }, h(Logo, { size: 18 }), wide ? h('span', { className: 'gg-side-label gg-brand' }, 'gitgit') : null);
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
          h('div', { className: 'gg-card' },
            h('div', { className: 'gg-card-label' }, tr('settings.entries')),
            row('topbar'),
            row('sidebar'),
            row('panel'),
            row('shortcut')
          ),
          h('div', { className: 'gg-card' },
            h('div', { className: 'gg-card-label' }, tr('settings.opening')),
            h('p', { className: 'gg-card-desc' }, tr('settings.openingDesc')),
            h('p', { className: 'gg-card-current' }, tr('settings.openingNow') + (opening === 'new-tab' ? tr('settings.modeBrowser') : tr('settings.modeSidebar')))
          ),
          h('div', { className: 'gg-card' },
            h('div', { className: 'gg-card-label' }, tr('settings.agent')),
            h('p', { className: 'gg-card-desc' }, tr('settings.agentDesc'))
          ),
          h('div', { className: 'gg-actions' },
            h('button', { type: 'button', className: 'gg-btn gg-btn-primary', onClick: () => { if (!wakeGitgit()) notifyFailure(tr); } }, tr('settings.openNow')),
            h('button', { type: 'button', className: 'gg-btn', onClick: () => prefs.reset() }, tr('settings.reset'))
          ),
          h('p', { className: 'gg-note' }, tr('settings.note'))
        );
      }

      function GitgitPanelIcon(props) {
        return h(Logo, { size: (props && typeof props.size === 'number') ? props.size : 18 });
      }

      function GitgitHome(props) {
        const tr = (props && props.t) ? props.t : t;
        const [info, setInfo] = React.useState({ status: 'loading' });
        React.useEffect(() => {
          const controller = new AbortController();
          (async () => {
            try {
              // The site HTML is a plain cross-origin GET (its CORS is *).
              // /api/gh needs a custom proof header, which would require an
              // OPTIONS preflight the Functions endpoint does not answer, and
              // GitHub API quota is not spent from the page.
              const response = await fetch(SITE_URL, { credentials: 'omit', signal: controller.signal });
              if (!response.ok) throw new Error('HTTP ' + response.status);
              const html = await response.text();
              const match = html.match(/styles\.css\?v=(\d+)/);
              if (!controller.signal.aborted) setInfo({ status: 'ok', version: match ? match[1] : '' });
            } catch (error) {
              if (!controller.signal.aborted) setInfo({ status: 'error' });
            }
          })();
          return () => controller.abort();
        }, []);
        let status = tr('home.loading');
        if (info.status === 'error') status = tr('home.error');
        else if (info.status === 'ok') {
          status = tr('home.updated') + (info.version ? ' v' + info.version : '') + ' · ' + tr('home.live');
        }
        return h('div', { className: 'gg-home' },
          h('div', { className: 'gg-home-shell' },
            h('div', { className: 'gg-home-eyebrow' }, h('span', { className: 'gg-brand gg-home-brand' }, 'gitgit'), h('span', { className: 'gg-home-dot', 'aria-hidden': 'true' }, '·'), h('span', null, tr('home.eyebrow'))),
            h('h1', null, tr('home.headline')),
            h('p', { className: 'gg-home-lead' }, tr('home.lead')),
            h('div', { className: 'gg-actions' },
              h('button', { type: 'button', className: 'gg-btn gg-btn-primary gg-home-open', onClick: () => { if (!wakeGitgit()) notifyFailure(tr); } }, tr('home.open')),
              h('button', { type: 'button', className: 'gg-btn', onClick: () => { try { window.open(SITE_URL, '_blank', 'noopener,noreferrer'); } catch (error) { notifyFailure(tr); } } }, tr('home.external'))
            ),
            h('p', { className: 'gg-home-status', role: 'status' }, status),
            h('p', { className: 'gg-home-tip' }, tr('home.tip'))
          )
        );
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
