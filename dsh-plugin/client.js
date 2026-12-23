/**
 * Client half of dsh-gitgit.
 *
 * Entry points: conversation.sessions header utilities (top bar),
 * sidebar.footer.action (left sidebar), a global keyboard shortcut, and a
 * Settings → gitgit section. The open action hands the URL to DSH's built-in
 * right-sidebar browser on desktop; other surfaces fall back to a new tab.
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
      'action.failed': '没能打开 gitgit，请到设置里重试。',
      'settings.nav': 'gitgit',
      'settings.title': 'gitgit 快捷入口',
      'settings.lead': '开发时想找开源项目，不用离开 DSH：一键把 gitgit 叫出来。',
      'settings.entries': '快捷入口',
      'settings.topbar': '会话顶栏按钮',
      'settings.topbarDesc': '在会话顶栏右侧显示 gitgit 按钮。',
      'settings.sidebar': '侧栏入口',
      'settings.sidebarDesc': '在左侧栏底部、设置上方显示 gitgit 入口。',
      'settings.shortcut': '快捷键',
      'settings.shortcutDesc': '默认在桌面端按 ⌘⇧⌥G 直接打开 gitgit（Windows / Linux 为 Ctrl+Shift+Alt+G）。可以在「设置 → 快捷键」里改键。',
      'settings.opening': '打开方式',
      'settings.openingDesc': '跟随 DSH 的「通用设置 → 网页链接默认打开方式」：选「应用内侧边栏」时在 DSH 内打开，选「默认浏览器」时用系统浏览器打开。',
      'settings.openingNow': '当前：',
      'settings.modeSidebar': '应用内侧边栏',
      'settings.modeBrowser': '默认浏览器',
      'settings.agent': '给 Agent 的直接调用',
      'settings.agentDesc': '已注册 gitgit_search 工具：Agent 可以通过 gitgit 的服务端搜索接口找仓库，搜索脱敏由 gitgit 服务端完成。',
      'settings.openNow': '现在打开 gitgit',
      'settings.reset': '恢复默认',
      'settings.note': '这些开关只保存在这台设备上。',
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
      'home.tip': '快捷入口可以在 设置 → gitgit 里分别开关；打开方式跟随 DSH 的「网页链接默认打开方式」。',
      'settings.off': '已关闭',
      'settings.on': '已开启',
      'command.open': '打开 gitgit',
      'command.disabled': 'gitgit 快捷入口已在设置中关闭',
      'command.noSession': '先打开一个会话',
    };
    const en = {
      'action.open': 'Open gitgit',
      'action.failed': 'Could not open gitgit. Retry from Settings.',
      'settings.nav': 'gitgit',
      'settings.title': 'gitgit quick access',
      'settings.lead': 'When you want open-source project ideas during development, bring gitgit up without leaving DSH.',
      'settings.entries': 'Entry points',
      'settings.topbar': 'Session top-bar button',
      'settings.topbarDesc': 'Shows a gitgit button at the right of the session header.',
      'settings.sidebar': 'Sidebar entry',
      'settings.sidebarDesc': 'Shows a gitgit entry at the bottom of the left sidebar, above Settings.',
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
      'settings.note': 'These switches are stored on this device only.',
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
      'home.tip': 'Each entry point can be switched separately in Settings → gitgit; opening follows DSH\'s link-opening setting.',
      'settings.off': 'Off',
      'settings.on': 'On',
      'command.open': 'Open gitgit',
      'command.disabled': 'The gitgit shortcut is turned off in Settings',
      'command.noSession': 'Open a session first',
    };

    const CSS = [
      '.gg-mark{display:block;flex:none}',
      '.gg-tb{position:relative;display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 8px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;line-height:1;white-space:nowrap;cursor:pointer}',
      '.gg-tb:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
      '.gg-tb:active{background:var(--dsw-alias-interactive-bg-active)}',
      '.gg-tb:focus-visible,.gg-side:focus-visible,.gg-switch:focus-visible,.gg-btn:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary));outline-offset:2px}',
      '@container (max-width: 520px){.gg-tb-label{display:none}.gg-tb{padding:0 5px}}',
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
      '.gg-home h1{margin:16px 0 0;font-size:clamp(34px,6vw,54px);line-height:1.08;letter-spacing:-.02em;font-weight:600;text-wrap:balance}',
      '.gg-home-lead{margin:16px 0 0;max-width:560px;font-size:15px;line-height:1.7;color:var(--dsw-alias-label-secondary)}',
      '.gg-home-actions{margin-top:24px;display:flex;gap:10px;flex-wrap:wrap}',
      '.gg-home-open{height:36px;font-size:14px;padding:0 16px}',
      '.gg-home-status{margin:22px 0 0;font-size:12px;line-height:1.5;color:var(--dsw-alias-label-tertiary)}',
      '.gg-home-tip{margin:6px 0 0;font-size:12px;line-height:1.5;color:var(--dsw-alias-label-tertiary)}',
      '@media(max-width:600px){.gg-home{padding:28px 20px;align-items:flex-start}}',
    ].join('');

    function defaultPrefs() {
      return { topbar: true, sidebar: true, shortcut: true };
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

    const GITGIT_G_PATH = 'M917 102Q957 64 980 16Q1003 -32 1003 -103Q1003 -174 972 -236.5Q941 -299 878 -345Q811 -392 718 -418Q625 -444 488 -444Q264 -444 153 -378.5Q42 -313 42 -187Q42 -85 122 -26Q202 33 326 38L326 52Q296 61 264 74.5Q232 88 209 106Q183 127 167 155.5Q151 184 151 226Q151 279 188.5 323.5Q226 368 302 400L302 415Q206 460 153 530.5Q100 601 100 694Q100 834 204.5 924Q309 1014 472 1014Q517 1014 561.5 1005Q606 996 652 982L996 982L996 886L764 886L764 880Q801 837 819 785Q837 733 837 683Q837 553 731.5 463Q626 373 486 373L365 373Q342 365 317 344Q292 323 292 287Q292 250 313 230.5Q334 211 364 204Q393 196 431.5 194Q470 192 511 191Q555 190 631.5 185Q708 180 740 179Q786 177 832.5 157Q879 137 917 102ZM647 687Q647 804 599.5 873.5Q552 943 466 943Q419 943 385.5 923.5Q352 904 331 868Q311 835 302.5 788.5Q294 742 294 693Q294 582 342.5 512Q391 442 468 442Q554 442 600.5 511.5Q647 581 647 687ZM839 -140Q839 -84 813 -48Q787 -12 734 1Q706 5 619 10Q532 15 417 15Q309 -6 263.5 -55.5Q218 -105 218 -183Q218 -218 233 -250Q248 -282 285 -309Q320 -335 379 -351.5Q438 -368 523 -368Q670 -368 754.5 -311.5Q839 -255 839 -140Z';

    // Toolbar / settings glyph: the g of the new gitgit wordmark, kept as a
    // path so it stays readable at 16-20 px. The Plugin Manager icon uses the
    // full wordmark (see icon.svg).
    function Mark({ size }) {
      const s = size || 16;
      const gradientId = 'gg-' + React.useId().replace(/:/g, '');
      return h('svg', {
        className: 'gg-mark', width: s, height: s, viewBox: '0 0 36 36', fill: 'none', 'aria-hidden': 'true', focusable: 'false',
      },
        h('defs', null, h('linearGradient', { id: gradientId, x1: 0, y1: 0, x2: 36, y2: 36, gradientUnits: 'userSpaceOnUse' },
          h('stop', { offset: 0, stopColor: '#0265ff' }),
          h('stop', { offset: 0.52, stopColor: '#3d1fd8' }),
          h('stop', { offset: 1, stopColor: '#9144d0' })
        )),
        h('path', { d: GITGIT_G_PATH, fill: 'url(#' + gradientId + ')', transform: 'translate(8.682 23.082) scale(0.0178326 -0.0178326)' })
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
          const opened = window.open(SITE_URL, '_blank', 'noopener,noreferrer');
          if (opened === null) {
            console.error('[dsh-gitgit] the browser refused to open a new tab');
            return false;
          }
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
        }, h(Mark, { size: 16 }), h('span', { className: 'gg-tb-label' }, 'gitgit'));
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
        }, h(Mark, { size: 18 }), wide ? h('span', { className: 'gg-side-label' }, 'gitgit') : null);
      }

      function Switch({ checked, onChange, label }) {
        return h('button', {
          type: 'button', role: 'switch', className: 'gg-switch', 'aria-checked': checked, 'aria-label': label,
          onClick: onChange,
        }, h('span', { className: 'gg-switch-knob', 'aria-hidden': 'true' }));
      }

      function SettingsPage(props) {
        const state = usePrefs();
        const opening = useLinkOpening();
        const tr = (props && props.t) ? props.t : t;
        const close = props && props.close ? props.close : () => {};
        const row = (key) => h('div', { className: 'gg-row' },
          h('div', { className: 'gg-row-text' },
            h('div', { className: 'gg-row-title' }, tr('settings.' + key)),
            h('div', { className: 'gg-row-desc' }, tr('settings.' + key + 'Desc'))
          ),
          h(Switch, { checked: !!state[key], label: tr('settings.' + key), onChange: () => prefs.set({ [key]: !state[key] }) })
        );
        return h('div', { className: 'gg-settings' },
          h('h2', null, tr('settings.title')),
          h('p', { className: 'gg-lead' }, tr('settings.lead')),
          h('div', { className: 'gg-card' },
            h('div', { className: 'gg-card-label' }, tr('settings.entries')),
            row('topbar'),
            row('sidebar'),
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
            h('button', { type: 'button', className: 'gg-btn gg-btn-primary', onClick: () => { close(); if (!wakeGitgit()) notifyFailure(tr); } }, h(Mark, { size: 16 }), tr('settings.openNow')),
            h('button', { type: 'button', className: 'gg-btn', onClick: () => prefs.reset() }, tr('settings.reset'))
          ),
          h('p', { className: 'gg-note' }, tr('settings.note'))
        );
      }


      function GitgitPanelIcon(props) {
        return h(Mark, { size: (props && typeof props.size === 'number') ? props.size : 18 });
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
            h('div', { className: 'gg-home-eyebrow' }, h(Mark, { size: 20 }), h('span', null, tr('home.eyebrow'))),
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

      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist', id: 'gitgit', order: 20, label: () => t('panel.label'), locale: NS,
      }, GitgitPanelIcon));

      ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
        name: 'conversation.session.header.utilities', id: 'gitgit', order: 20, locale: NS,
      }, TopbarButton));

      ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
        name: 'sidebar.footer.action', id: 'gitgit', order: 10, locale: NS,
      }, SidebarAction));

      ctx.slots.inject('settings.section', () => ctx.slots.register({
        name: 'settings.section', id: 'gitgit', order: 60, label: () => t('settings.nav'), locale: NS,
      }, SettingsPage));

      function SettingsSectionIcon(props) {
        return h(Mark, { size: (props && props.size) ? props.size : 16 });
      }
      ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
        name: 'settings.section.icon', id: 'gitgit', order: 60,
      }, SettingsSectionIcon));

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
