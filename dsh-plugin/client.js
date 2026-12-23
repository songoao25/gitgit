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
      'settings.entries': '显示入口',
      'settings.topbar': '会话顶栏按钮',
      'settings.topbarDesc': '在会话顶栏右侧显示 gitgit 按钮。',
      'settings.sidebar': '侧栏入口',
      'settings.sidebarDesc': '在左侧栏底部、设置上方显示 gitgit 入口。',
      'settings.shortcut': '快捷键',
      'settings.shortcutDesc': '默认在桌面端按 ⌘⇧⌥G 直接打开 gitgit（Windows / Linux 为 Ctrl+Shift+Alt+G）。可以在「设置 → 快捷键」里改键。',
      'settings.opening': '打开方式',
      'settings.openingDesc': '桌面端在右侧栏的内置浏览器中打开 gitgit；内置浏览器不可用时在新标签页打开。',
      'settings.agent': '给 Agent 的直接调用',
      'settings.agentDesc': '已注册 gitgit_search 工具：Agent 可以通过 gitgit 的服务端搜索接口找仓库，搜索脱敏由 gitgit 服务端完成。',
      'settings.openNow': '现在打开 gitgit',
      'settings.reset': '恢复默认',
      'settings.note': '这些开关只保存在这台设备上。',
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
      'settings.entries': 'Visible entry points',
      'settings.topbar': 'Session top-bar button',
      'settings.topbarDesc': 'Shows a gitgit button at the right of the session header.',
      'settings.sidebar': 'Sidebar entry',
      'settings.sidebarDesc': 'Shows a gitgit entry at the bottom of the left sidebar, above Settings.',
      'settings.shortcut': 'Keyboard shortcut',
      'settings.shortcutDesc': 'Press ⌘⇧⌥G on desktop to open gitgit (Ctrl+Shift+Alt+G on Windows / Linux). You can rebind it in Settings → Keyboard shortcuts.',
      'settings.opening': 'How it opens',
      'settings.openingDesc': 'On desktop, gitgit opens in a tab of the built-in right-sidebar browser. If that browser is unavailable, it opens in a new browser tab.',
      'settings.agent': 'Direct call for the agent',
      'settings.agentDesc': 'The gitgit_search tool is registered: the agent can search repositories through gitgit\'s server-side search endpoint, where gitgit applies its search filtering.',
      'settings.openNow': 'Open gitgit now',
      'settings.reset': 'Restore defaults',
      'settings.note': 'These switches are stored on this device only.',
      'settings.off': 'Off',
      'settings.on': 'On',
      'command.open': 'Open gitgit',
      'command.disabled': 'The gitgit shortcut is turned off in Settings',
      'command.noSession': 'Open a session first',
    };

    const CSS = [
      '.gg-mark{display:block;flex:none}',
      '.gg-tb{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 8px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;line-height:1;white-space:nowrap;cursor:pointer}',
      '.gg-tb:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
      '.gg-tb:active{background:var(--dsw-alias-interactive-bg-active)}',
      '.gg-tb:focus-visible,.gg-side:focus-visible,.gg-switch:focus-visible,.gg-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',
      '@media(max-width:1120px){.gg-tb-label{display:none}.gg-tb{padding:0 5px}}',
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
      '.gg-block{padding:10px 0 14px}',
      '.gg-block .gg-row-title{font-weight:500}',
      '.gg-note{margin:0;font-size:12px;line-height:1.5;color:var(--dsw-alias-label-tertiary)}',
      '@media(max-width:560px){.gg-settings{gap:12px}.gg-settings h2{font-size:18px}.gg-row{gap:10px}.gg-row-desc{font-size:12px}}',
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

    function Mark({ size }) {
      const s = size || 16;
      return h('svg', {
        className: 'gg-mark', width: s, height: s, viewBox: '0 0 36 36', fill: 'none', 'aria-hidden': 'true', focusable: 'false',
      },
        h('path', { d: 'M11 10v5.5c0 3.6 2.9 6.5 6.5 6.5H18v4.5M25 10v5c0 3.9-3.1 7-7 7', stroke: '#3b82f6', strokeWidth: 2.4, strokeLinecap: 'round' }),
        h('circle', { cx: 11, cy: 7.5, r: 3.8, fill: '#3b82f6' }),
        h('circle', { cx: 25, cy: 7.5, r: 3.8, fill: '#8b949e' }),
        h('circle', { cx: 18, cy: 28.5, r: 4.2, fill: '#d29922' })
      );
    }

    /** @param {any} ctx */
    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-gitgit: locale');
      const t = ctx.locale.bind(NS);
      const prefs = createPrefs();
      const usePrefs = () => useSyncExternalStore(prefs.subscribe, prefs.getSnapshot, prefs.getSnapshot);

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
        const isDesktop = document.documentElement.hasAttribute('data-platform');
        if (isDesktop) {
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
          window.open(SITE_URL, '_blank', 'noopener,noreferrer');
          return true;
        } catch (error) {
          console.error('[dsh-gitgit] could not open gitgit', error);
          return false;
        }
      }

      function TopbarButton(props) {
        const state = usePrefs();
        if (!state.topbar) return null;
        const label = (props && props.t) ? props.t('action.open') : t('action.open');
        return h('button', {
          type: 'button', className: 'gg-tb', 'data-gitgit-entry': 'topbar', 'aria-label': label, title: label,
          onClick: () => { wakeGitgit(); },
        }, h(Mark, { size: 16 }), h('span', { className: 'gg-tb-label' }, 'gitgit'));
      }

      function SidebarAction(props) {
        const state = usePrefs();
        if (!state.sidebar) return null;
        const label = (props && props.t) ? props.t('action.open') : t('action.open');
        const wide = !!(props && props.wide);
        return h('button', {
          type: 'button', className: wide ? 'gg-side' : 'gg-side gg-side-rail', 'data-gitgit-entry': 'sidebar',
          'aria-label': label, title: label, onClick: () => { wakeGitgit(); },
        }, h(Mark, { size: wide ? 18 : 18 }), wide ? h('span', { className: 'gg-side-label' }, 'gitgit') : null);
      }

      function Switch({ checked, onChange, label }) {
        return h('button', {
          type: 'button', role: 'switch', className: 'gg-switch', 'aria-checked': checked, 'aria-label': label,
          onClick: onChange,
        }, h('span', { className: 'gg-switch-knob', 'aria-hidden': 'true' }));
      }

      function SettingsPage(props) {
        const state = usePrefs();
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
            h('p', { className: 'gg-row-desc' }, tr('settings.openingDesc')),
            h('div', { className: 'gg-block' },
              h('div', { className: 'gg-row-title' }, tr('settings.agent')),
              h('div', { className: 'gg-row-desc' }, tr('settings.agentDesc'))
            )
          ),
          h('div', { className: 'gg-actions' },
            h('button', { type: 'button', className: 'gg-btn gg-btn-primary', onClick: () => { close(); wakeGitgit(); } }, h(Mark, { size: 16 }), tr('settings.openNow')),
            h('button', { type: 'button', className: 'gg-btn', onClick: () => prefs.reset() }, tr('settings.reset'))
          ),
          h('p', { className: 'gg-note' }, tr('settings.note'))
        );
      }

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
