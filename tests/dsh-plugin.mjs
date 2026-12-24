import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const dir = path.join(root, 'dsh-plugin');
const read = (name) => readFileSync(path.join(dir, name), 'utf8');
let fails = 0;
function check(name, fn) {
  try { fn(); console.log('ok - ' + name); }
  catch (error) { fails++; console.error('FAIL - ' + name + ': ' + error.message); }
}
function count(text, needle) { return text.split(needle).length - 1; }

const pkg = JSON.parse(read('package.json'));
check('dsh-gitgit manifest basics', () => {
  assert.equal(pkg.name, 'dsh-gitgit');
  assert.equal(pkg.type, 'module');
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml');
  assert.equal(pkg.dsh.client.platform, 'web');
  assert.equal(pkg.dsh.client.immediately, true);
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-conversation'));
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-sidebar'));
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-sidebar-right'));
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-settings-general'));
  assert.equal(pkg.engines.dsh, '^0.3.0-rc.4');
  assert.equal(pkg.exports['./client'], './client.js');
  assert.equal(pkg.exports['./icon'], './icon.svg');
  assert.ok(pkg.files.includes('client.js') && pkg.files.includes('index.js'));
  for (const f of ['docs/DETAIL.md', 'docs/DETAIL.zh.md', 'docs/preview.png', 'docs/ACCEPTANCE.md']) assert.ok(pkg.files.includes(f), 'package must ship ' + f);
  assert.ok(!pkg.files.includes('docs'), 'stale repo-only screenshots stay out of the npm package');
});

check('bundle patch inserts the gitgit row', () => {
  const patch = read('cordis.patch.yml');
  assert.ok(patch.includes('- insert:'));
  assert.ok(patch.includes('id: gitgit'));
  assert.ok(patch.includes('name: dsh-gitgit'));
  assert.equal(count(patch, 'name: dsh-gitgit'), 1);
  for (const f of ['index.js', 'client.js', 'cordis.patch.yml', 'locale/en.json', 'locale/zh.json', 'icon.svg', 'docs/DETAIL.md', 'docs/DETAIL.zh.md', 'docs/preview.png']) {
    assert.ok(existsSync(path.join(dir, f)), 'missing ' + f);
  }
});

check('locale display metadata and detail documents', () => {
  for (const [file, detail] of [['locale/en.json', 'docs/DETAIL.md'], ['locale/zh.json', 'docs/DETAIL.zh.md']]) {
    const locale = JSON.parse(read(file));
    assert.ok(locale.meta.title.length > 0);
    assert.ok(locale.meta.description.includes('gitgit'));
    assert.equal(locale.meta.detail, detail);
    const doc = read(detail).trim();
    assert.equal(doc.split('\n').length, 1);
    assert.match(doc, /^!\[.+\]\(preview\.png\)$/);
    assert.ok(existsSync(path.join(dir, 'docs/preview.png')));
  }
});

check('v230 git squircle icon and real DSH-window preview screenshot', () => {
  const icon = read('icon.svg');
  const site = readFileSync(path.join(root, 'site/favicon.svg'), 'utf8');
  assert.ok(icon.includes('width="36"') && icon.includes('height="36"') && icon.includes('viewBox="0 0 512 512"'));
  assert.ok(!/<script|<image|href=|<foreignObject/i.test(icon));
  assert.ok(icon.includes('linearGradient') && icon.includes('#0265ff') && icon.includes('#9144ce'));
  assert.ok(icon.includes('clipPath') && icon.includes('<g fill="#fff"><path transform='), 'updated favicon outlines the git wordmark as paths');
  assert.ok(!icon.includes('>gitgit</text>'));
  assert.equal(icon.replace(/^<svg[^>]*>/, ''), site.replace(/^<svg[^>]*>/, ''), 'icon geometry must be the site favicon source');
  assert.ok(!existsSync(path.join(dir, 'docs/preview.svg')), 'old wireframe preview.svg is gone');
  const png = readFileSync(path.join(dir, 'docs/preview.png'));
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], 'preview.png signature');
  assert.equal(png.readUInt32BE(16), 960, 'preview fills the 960px detail column without horizontal scrolling');
  assert.equal(png.readUInt32BE(20), 468, 'preview fits inside the detail document viewport without vertical scrolling');
  assert.ok(png.length > 20_000 && png.length < 5 * 1024 * 1024, 'preview is a real screenshot under the 5 MiB Host cap');
});

check('acceptance screenshots are present', () => {
  for (const name of ['01-wide-1280x820.png', '02-medium-1024x768.png', '03-narrow-760x800-topbar.png', '04-narrow-760x800-sidebar-drawer.png', '05-narrow-760x800-gitgit-fullscreen.png', '06-plugin-config.png', '07-plugin-detail.png', '08-plugin-config-760x800.png', '09-sidebar-page.png']) {
    assert.ok(existsSync(path.join(dir, 'docs/screenshots', name)), 'missing screenshot ' + name);
  }
});

check('client registers entries, plugin-page configuration and shortcut', () => {
  const js = read('client.js');
  assert.ok(js.includes("id: 'dsh-gitgit'"));
  assert.ok(js.includes('conversation.session.header.utilities'));
  assert.ok(js.includes('sidebar.footer.action'));
  assert.ok(js.includes("name: 'plugins.bundle.config'"));
  assert.ok(js.includes("name: 'sidebar.panellist'"));
  assert.ok(!js.includes("name: 'settings.section'"), 'DSH plugins must not add a top-level Settings entry');
  assert.ok(!js.includes("settings.section.icon"), 'no Settings icon registration either');
  assert.ok(!js.includes('linkOpening') && !js.includes('ui-chat'), 'launch modes do not depend on chat link-opening');
  assert.ok(js.includes('panel: true'));
  assert.ok(js.includes("return { topbar: true, sidebar: false, panel: true, shortcut: false, launch: 'side', netRoute: 'auto' };"), 'defaults: topbar + sidebar page, sidebar launch');
  assert.ok(js.includes("PREFS_KEY = 'dsh-gitgit.prefs.v3'") && js.includes('LEGACY_PREFS_KEYS') && js.includes("got.webOpen ? 'external' : 'main'") && js.includes("got.launch === 'native'"), 'legacy webOpen/native/browser preferences migrate');
  assert.ok(js.includes('data-gitgit-launch') && js.includes("choice('mode'") && js.includes("['side', tr('settings.launchSide')]") && js.includes("['main', tr('settings.launchMain')]") && js.includes("['external', tr('settings.launchExternal')]"), 'sidebar / main / external launch choices');
  assert.ok(js.includes("data-gitgit-surface': 'plugin'") && js.includes('data-gitgit-open-now') && !js.includes('data-gitgit-open-main') && js.includes("choice('seg'") && js.includes('data-gitgit-network') && js.includes("className: 'gg-shortcut-row'"), 'plugin page has one open action, inline network row and native shortcut row');
  assert.ok(js.includes("settings.launchSide': '右侧栏'") && js.includes("settings.launchMain': '主面板'") && js.includes("settings.launchExternal': '系统浏览器'"), 'Chinese launch labels use official DSH terms');
  assert.ok(js.includes('GIT_ICON_CLIP') && js.includes('clipPath'));
  assert.ok(!js.includes('setInterval') && !js.includes('setTimeout'));
  assert.ok(js.includes('ctx.shortcuts.register'));
  assert.ok(js.includes("inject: ['slots', 'locale', 'shortcuts', 'sidebarRight', 'sidebarRightTabs']"), 'sidebar launch declares the right-sidebar services it uses');
  assert.ok(js.includes('node.scrollTop = 0') && js.includes('rootRef.current'), 'entering plugin settings resets the DSH scroll container to screen one');
  assert.ok(js.includes('function ShortcutEditor') && js.includes('shortcuts.describeBinding(candidate)') && js.includes('shortcuts.edit(operation, config.revision)'));
  assert.ok(js.includes("type: 'set', id: COMMAND_ID, binding: candidate") && js.includes("type: 'reset', id: COMMAND_ID") && js.includes('shortcuts.recording(true)') && js.includes('shortcuts.recording(false)'), 'shortcut recorder validates, saves and resets via DSH shortcut service');
  assert.ok(js.includes('data-gitgit-shortcut-record') && js.includes('data-gitgit-shortcut-reset') && js.includes("'settings.shortcutNeedModifier': '请至少按住") && js.includes("data-tone': messageKey === 'settings.shortcutSaved' ? 'success' : 'error'"), 'custom shortcut UI is localized, has status tones, and is visible');
  assert.ok(js.includes("role: 'switch'"));
  assert.ok(js.includes("'aria-checked': checked"));
  assert.ok(js.includes('data-gitgit-entry'));
  assert.ok(!js.includes('dsh-client-ui-primitives'));
  assert.ok(js.includes('sidebarRight.openTab(GITGIT_SIDEBAR_KIND)') && js.includes("const GITGIT_SIDEBAR_KIND = 'gitgit-sidebar'") && js.includes('function openGitgitSidebar(url)'), 'sidebar opens its own distinct native tab kind, not the built-in browser tab');
  assert.ok(js.includes("if (layout && typeof layout.selectPanel === 'function') layout.selectPanel(null);"), 'sidebar launch returns the main panel to the conversation before opening');
  assert.ok(js.includes('sidebarRight.exitFullscreen()') && js.includes("dsh-gitgit.sidebar-tabs.v2"), 'sidebar launch leaves inherited fullscreen and removes dead legacy tabs');
  assert.ok(js.includes('window.open(target'));
  assert.ok(js.includes("localStorage"));
  execFileSync(process.execPath, ['--check', path.join(dir, 'client.js')]);
  execFileSync(process.execPath, ['--check', path.join(dir, 'index.js')]);
});

check('all eight DSH locales are registered, complete and shipped', () => {
  const js = read('client.js');
  const codes = ['zh', 'en', 'de', 'es', 'fr', 'ja', 'pt', 'ru'];
  assert.ok(js.includes('ctx.locale.register(NS, { zh, en, de, es, fr, ja, pt, ru })'), 'registers every locale DSH ships');
  for (const code of codes) {
    const m = js.match(new RegExp('    const ' + code + ' = \\{([\\s\\S]*?)\\n    \\};'));
    assert.ok(m, code + ' dictionary is present');
    assert.equal((m[1].match(/^      '/gm) || []).length, 48, code + ' has all 48 UI strings');
    const meta = JSON.parse(readFileSync(path.join(dir, 'locale', code + '.json'), 'utf8'));
    assert.ok(meta.meta && meta.meta.title && meta.meta.description, code + ' metadata locale is present');
  }
  assert.ok(!js.includes('settings.lead') && !js.includes('settings.modeSide'), 'removed duplicate/legacy settings copy is not referenced');
});


check('native gitgit page is the live site in DSH main', () => {
  const js = read('client.js');
  assert.ok(js.includes('window.dshDesktop') && js.includes('.browser'), 'uses the desktop browser bridge');
  assert.ok(js.includes('bridge.acquire(') && js.includes('bridge.release('));
  assert.ok(js.includes("createElement('webview')"));
  assert.ok(js.includes("setAttribute('partition', reservation.partition)"));
  assert.ok(js.includes("setAttribute('name', reservation.lease)"));
  assert.ok(js.includes("view.loadURL(SITE_URL + '?ggnet=' + netRoute + '&gglang=' + siteLang + '&ggembed=1')"));
  assert.ok(js.includes('bridge.onOpenRequested'));
  assert.ok(js.includes('gg-webfeed'));
  assert.ok(!js.includes('new XMLHttpRequest'), 'old fork of the feed UI must be gone');
  assert.ok(!js.includes('gg-channel') && !js.includes('gg-repo'));
});

check('first-run guide has no binary choice', () => {
  const src = readFileSync(path.join(root, 'site/app.js'), 'utf8');
  const css = readFileSync(path.join(root, 'site/styles.css'), 'utf8');
  assert.ok(src.includes('guideDismiss'));
  assert.ok(!src.includes('guideStart') && !src.includes('guideSkip'));
  assert.ok(!src.includes('id="guideStart"') && !src.includes('id="guideSkip"'));
  assert.ok(src.includes('sheetEl.addEventListener("click", guideDismiss)'));
  assert.ok(src.includes('store.set("guideSeen", true)'));
  assert.ok(css.includes('.guide-dismiss'));
});


check('sidebar-first entries, explicit main/browser modes, token safe area and network route', () => {
  const js = read('client.js');
  assert.ok(js.includes('function wakeGitgit(url, forcedMode)') && js.includes("if (mode === 'side' && openGitgitSidebar()) return true;") && js.includes("if (mode === 'main' && openGitgitMain()) return true;"));
  assert.ok(js.includes('function openGitgitSidebar(url)') && js.includes('function openGitgitMain()') && js.includes('function openGitgitExternal(url)'));
  assert.ok(js.includes("launch: 'side'") && js.includes("prefs.getSnapshot().launch") && js.includes("netRoute: 'auto'"));
  assert.ok(js.includes('sidebarRight.openTab(GITGIT_SIDEBAR_KIND)') && js.includes("layout.selectPanel('gitgit')") && js.includes("window.open(target, '_blank', 'noopener,noreferrer')"), 'each launch mode uses its own verified surface');
  assert.ok(js.includes('ctx.sidebarRightTabs.register') && js.includes("name: 'sidebar.right.pane.tab', key: GITGIT_SIDEBAR_ID") && js.includes('keepMounted: true') && js.includes('function GitgitSidebarBody') && js.includes('fitSidebar: true'), 'sidebar is a DSH-native tab type with the same webview and no browser chrome');
  assert.ok(js.includes("sidebarRight.openTab('browser', { params: { url: target } })") && js.includes('DSH Web profile has no desktop browser bridge'), 'DSH Web keeps the sandboxed browser tab as fallback');
  assert.ok(js.includes("window.dshDesktop.browser") && js.includes("tabTypes.get(GITGIT_SIDEBAR_KIND) !== undefined"), 'DSH Desktop prefers the native tab only when its bridge and type exist');
  assert.ok(js.includes("'?ggnet=' + netRoute + '&gglang=' + siteLang"));
  assert.ok(js.includes("const SAFE_CSS = ':root{--safe-top:56px !important;}'"), 'collapsed safe area shifts the page token');
  assert.ok(js.includes('view.insertCSS(SAFE_CSS)') && js.includes('removeInsertedCSS') && js.includes('syncSafeArea'), 'safe area is injected and removed with sidebar state');
  assert.ok(js.includes('ResizeObserver') && js.includes('rect.left < 96 && rect.top < 48'), 'sidebar collapse and resize are observed');
  assert.ok(!js.includes('padding:56px 0 0'), 'no unconditional blank strip at the top of main');
  assert.ok(js.includes('EMBED_FALLBACK_CSS') && js.includes('applyEmbedFallback') && js.includes("localStorage.setItem('gitgit:guideSeen','true')"), 'webview fallback hides scrollbars and dismisses onboarding even before site v274 deploys');
  assert.ok(js.includes('overflow:hidden;border-radius:0;background:transparent}') && js.includes('height:100%;border:0;border-radius:0;overflow:hidden') && !js.includes('border-radius:16px'), 'immersive native main webview uses square corners');
  assert.ok(js.includes("SITE_MIRROR = 'https://gitgit.pages.dev/'") && js.includes('retryMirror'));
  assert.ok(js.includes('did-finish-load') && !js.includes("did-stop-loading', () => { if (!cancelled) { setLoading(false); setProblem(null); } }"));
  assert.ok(js.includes("siteLang = (typeof document !== 'undefined' && (document.documentElement.lang || '').toLowerCase().startsWith('zh')) ? 'zh' : 'en'"));
  const app = readFileSync(path.join(root, 'site/app.js'), 'utf8');
  assert.ok(app.includes('function netRoutePref()'));
  assert.ok(app.includes('ggnet'));
  assert.ok(app.includes('get("gglang")'));
  const css = readFileSync(path.join(root, 'site/styles.css'), 'utf8');
  assert.ok(css.includes('grid-template-columns:var(--sp-64) minmax(0,1fr)'));
  const defaults = js.match(/defaults: \{[\s\S]*?\n\s*\},\n\s*regions:/);
  assert.ok(defaults, 'desktop shortcut defaults exist');
  assert.ok((defaults[0].match(/modifiers: \['primary', 'shift'\]/g) || []).length === 3, 'default shortcut is the simpler Mod+Shift+G');
  assert.ok(!defaults[0].includes("'alt'"), 'default no longer needs four keys');
});

check('host tool schema and no own sensitive-word list', () => {
  const src = read('index.js');
  assert.ok(src.includes("name: 'gitgit_search'"));
  assert.ok(src.includes("x-gitgit-fetch"));
  assert.ok(src.includes('/api/gh'));
  assert.ok(!src.includes('https://api.github.com/'));
  assert.ok(!src.includes('敏感词') && !src.includes('sensitiveHit'));
  assert.ok(src.includes("export const inject = ['tools']"));
});

let host = null;
try { host = await import(pathToFileURL(path.join(dir, 'index.js')).href); }
catch (error) { fails++; console.error('FAIL - import host: ' + error.message); }

if (host) {
  await (async () => {
    const tool = host.gitgitSearchTool;
    assert.equal(tool.name, 'gitgit_search');
    assert.equal(tool.parameters.required[0], 'query');
    assert.equal(tool.parameters.additionalProperties, false);
    assert.equal(tool.output.schema.type, 'object');
    const realFetch = globalThis.fetch;
    let seen;
    try {
      globalThis.fetch = async (url, init) => {
        seen = { url: String(url), headers: init.headers };
        return new Response(JSON.stringify({ items: [{ full_name: 'a/b', html_url: 'https://github.com/a/b', description: ' A test repo ', stargazers_count: 42, language: 'TypeScript', topics: ['ai', 'test'], pushed_at: '2026-01-01T00:00:00Z' }] }), { status: 200, headers: { 'content-type': 'application/json' } });
      };
      const out = await tool.execute({ query: 'ai', limit: 1 }, { signal: new AbortController().signal });
      assert.equal(out.count, 1);
      assert.equal(out.results[0].full_name, 'a/b');
      assert.equal(out.results[0].stars, 42);
      assert.equal(out.results[0].description, 'A test repo');
      assert.match(seen.url, /^https:\/\/gitgit\.songsong\.win\/api\/gh\?p=/);
      const ghPath = new URL(seen.url).searchParams.get('p');
      assert.ok(ghPath.startsWith('/search/repositories?'));
      const parsed = new URL('https://x' + ghPath);
      assert.equal(parsed.searchParams.get('q'), 'ai in:name,description,topics');
      assert.equal(seen.headers['x-gitgit-fetch'], '1');
      const rendered = tool.output.render({}, out).map((b) => b.text).join('\n');
      assert.ok(rendered.includes('a/b') && rendered.includes('42 stars'));
    } finally { globalThis.fetch = realFetch; }
    await assert.rejects(() => tool.execute({ query: '  ' }, { signal: new AbortController().signal }), /non-empty/);
    await assert.rejects(() => tool.execute({ query: 'x', limit: 99 }, { signal: new AbortController().signal }), /limit/);
    console.log('ok - host gitgit_search call shape');
  })().catch((error) => { fails++; console.error('FAIL - host gitgit_search call shape: ' + error.message); });
}

if (fails) { console.error(fails + ' dsh plugin check(s) failed'); process.exit(1); }
console.log('dsh plugin checks passed');
