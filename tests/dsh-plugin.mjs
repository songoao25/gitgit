import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const dir = path.join(root, 'dsh-plugin');
const read = (name) => readFileSync(path.join(dir, name), 'utf8');
const readRoot = (name) => readFileSync(path.join(root, name), 'utf8');
let fails = 0;
function check(name, fn) {
  try { fn(); console.log('ok - ' + name); }
  catch (error) { fails++; console.error('FAIL - ' + name + ': ' + error.message); }
}
function count(text, needle) { return text.split(needle).length - 1; }
function pngSize(name) {
  const bytes = readFileSync(path.join(dir, name));
  assert.equal(bytes.toString('hex', 0, 8), '89504e470d0a1a0a', name + ' must be a PNG');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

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
  for (const file of ['index.js', 'client.js', 'lib/self-update.js', 'lib/update-kit.js', 'lib/version.js', 'docs/UPDATE-KIT.md', 'docs/preview.png']) {
    assert.ok(pkg.files.includes(file), 'files must ship ' + file);
  }
  assert.ok(!pkg.files.some((file) => file.startsWith('tests/') || file.startsWith('site/')), 'package must not ship repo tests or site');
});

check('bundle patch inserts the gitgit row and ships a complete runtime', () => {
  const patch = read('cordis.patch.yml');
  assert.ok(patch.includes('- insert:'));
  assert.ok(patch.includes('id: gitgit'));
  assert.ok(patch.includes('name: dsh-gitgit'));
  assert.equal(count(patch, 'name: dsh-gitgit'), 1);
  for (const f of ['index.js', 'client.js', 'lib/self-update.js', 'lib/update-kit.js', 'lib/version.js', 'locale/en.json', 'locale/zh.json', 'icon.svg', 'docs/DETAIL.md', 'docs/DETAIL.zh.md', 'docs/preview.png', 'docs/UPDATE-KIT.md']) {
    assert.ok(existsSync(path.join(dir, f)), 'missing ' + f);
  }
  assert.ok(!existsSync(path.join(dir, 'docs/preview.svg')), 'old preview.svg must stay removed');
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
  }
  assert.deepEqual(pngSize('docs/preview.png'), { width: 960, height: 468 });
});

check('v230 git squircle icon and detail artwork are self-contained and correctly sized', () => {
  const icon = read('icon.svg');
  const site = readRoot('site/favicon.svg');
  assert.ok(icon.includes('width="36"') && icon.includes('height="36"') && icon.includes('viewBox="0 0 512 512"'));
  assert.ok(!/<script|<image|href=|<foreignObject/i.test(icon));
  assert.ok(icon.includes('linearGradient') && icon.includes('#0265ff') && icon.includes('#9144ce'));
  assert.ok(icon.includes('clipPath') && icon.includes('<path d="M512.0,256.0'));
  assert.ok(!icon.includes('<text'), 'v230 artwork is vector paths, not font-dependent text');
  assert.equal(icon.replace(/^<svg[^>]*>/, ''), site.replace(/^<svg[^>]*>/, ''), 'icon geometry must be the site favicon source');
  assert.deepEqual(pngSize('docs/preview.png'), { width: 960, height: 468 });
});

check('acceptance screenshots are present', () => {
  for (const name of ['01-wide-1280x820.png', '02-medium-1024x768.png', '03-narrow-760x800-topbar.png', '04-narrow-760x800-sidebar-drawer.png', '05-narrow-760x800-gitgit-fullscreen.png', '06-plugin-config.png', '07-plugin-detail.png', '08-plugin-config-760x800.png', '09-sidebar-page.png', '10-native-sidebar-open.png']) {
    assert.ok(existsSync(path.join(dir, 'docs/screenshots', name)), 'missing screenshot ' + name);
  }
});

check('client registers entries, plugin-page configuration, headings and shortcut', () => {
  const js = read('client.js');
  assert.ok(js.includes("id: 'dsh-gitgit'"));
  assert.ok(js.includes('conversation.session.header.utilities'));
  assert.ok(js.includes('sidebar.footer.action'));
  assert.ok(js.includes("name: 'plugins.bundle.config'"));
  assert.ok(js.includes("name: 'sidebar.panellist'"));
  assert.ok(js.includes('sidebar.right.pane.tab'));
  assert.ok(!js.includes("name: 'settings.section'"), 'plugin options must not add a Settings section');
  assert.ok(js.includes("return { topbar: true, sidebar: false, panel: true, shortcut: false, launch: 'side', netRoute: 'auto' };"));
  assert.ok(js.includes('GIT_ICON_CLIP') && js.includes('clipPath'));
  assert.ok(js.includes('ctx.shortcuts.register'));
  assert.ok(js.includes("role: 'switch'"));
  assert.ok(js.includes("'aria-checked': checked"));
  assert.ok(js.includes('data-gitgit-entry'));
  assert.ok(!js.includes('dsh-client-ui-primitives'));
  assert.ok(js.includes('sidebarRight.openTab') && js.includes("'browser'"));
  assert.ok(js.includes('window.open(target'));
  assert.ok(js.includes('localStorage'));
  // Card titles are real headings, not clickable-looking divs.
  for (const title of ["tr('settings.opening')", "tr('settings.entries')", "tr('settings.network')", "tr('ui.versionAndUpdateTitle')"]) {
    assert.ok(js.includes("h('h2'") && js.includes(title), 'heading missing for ' + title);
  }
  assert.ok(!js.includes("h('div', { className: 'gg-card-title' }"), 'settings card titles must be headings');
  execFileSync(process.execPath, ['--check', path.join(dir, 'client.js')]);
  execFileSync(process.execPath, ['--check', path.join(dir, 'index.js')]);
  execFileSync(process.execPath, ['--check', path.join(dir, 'lib/update-kit.js')]);
  execFileSync(process.execPath, ['--check', path.join(dir, 'lib/self-update.js')]);
});

check('native gitgit page is the live site in DSH main', () => {
  const js = read('client.js');
  assert.ok(js.includes('hasDesktopBrowserBridge') && js.includes('window.dshDesktop && window.dshDesktop.browser'));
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
  const src = readRoot('site/app.js');
  const css = readRoot('site/styles.css');
  assert.ok(src.includes('guideDismiss'));
  assert.ok(!src.includes('guideStart') && !src.includes('guideSkip'));
  assert.ok(!src.includes('id="guideStart"') && !src.includes('id="guideSkip"'));
  assert.ok(src.includes('sheetEl.addEventListener("click", guideDismiss)'));
  assert.ok(src.includes('store.set("guideSeen", true)'));
  assert.ok(css.includes('.guide-dismiss'));
});

check('native-first entries, launch modes, safe area and network route', () => {
  const js = read('client.js');
  assert.ok(js.includes('function wakeGitgit(url, forcedMode)'));
  assert.ok(js.includes("function openGitgitMain()") && js.includes("layout.selectPanel('gitgit')"));
  assert.ok(js.includes("if ((mode === 'side' || mode === 'main') && openGitgitMain()) return true;"), 'default entries fall back to the main panel before any external jump');
  assert.ok(js.includes("if (mode !== 'external') return false;"), 'no silent window.open when no local surface exists');
  assert.ok(js.includes("'?ggnet=' + netRoute + '&gglang=' + siteLang"));
  assert.ok(js.includes("SAFE_CSS = ':root{--safe-top:56px !important;}'") || js.includes("--safe-top:56px"));
  assert.ok(js.includes("host.style.paddingTop = '56px'"));
  assert.ok(js.includes("siteLang = (typeof document !== 'undefined' && (document.documentElement.lang || '').toLowerCase().startsWith('zh')) ? 'zh' : 'en'"));
  const app = readRoot('site/app.js');
  assert.ok(app.includes('function netRoutePref()'));
  assert.ok(app.includes('ggnet'));
  assert.ok(app.includes('get("gglang")'));
  const css = readRoot('site/styles.css');
  assert.ok(css.includes('grid-template-columns:var(--sp-64) minmax(0,1fr)'));
});

check('Go / no-bridge fallback is localized, keeps entries inside DSH and has no dead buttons', () => {
  const js = read('client.js');
  // Go surface detection (data-dsh-app-layout / data-dsh-go-island / hash channel).
  assert.ok(js.includes('function dshGoSurfaceEnabled()'));
  assert.ok(js.includes("root.getAttribute('data-dsh-app-layout') !== null"));
  assert.ok(js.includes("root.getAttribute('data-dsh-go-island') !== null"));
  assert.ok(js.includes("indexOf('dsh-go-island=')"));
  assert.ok(js.includes("root.setAttribute('data-dsh-go-island', '1')"));
  const gateCall = js.indexOf('dshGoSurfaceEnabled();');
  const styleTag = js.indexOf("tag.setAttribute('data-dsh-gitgit', 'style')");
  assert.ok(gateCall > 0 && styleTag > gateCall, 'Go surface gate must run before styles are installed on first render');
  // No blocking alert and no raw English bridge error.
  assert.ok(!js.includes('window.alert'), 'entry failures must not use alert');
  assert.ok(!js.includes('DSH desktop browser bridge is unavailable'), 'bridge error must be localized');
  assert.ok(js.includes("setProblem('bridge-unavailable')"));
  assert.ok(js.includes('if (!hasDesktopBrowserBridge()) return false;'), 'sidebar launch must defer to the main-panel fallback when no desktop bridge exists');
  assert.ok(js.includes("'data-gitgit-fallback': 'no-bridge'"));
  assert.ok(js.includes("'data-gitgit-fallback': 'load-error'"));
  assert.ok(js.includes("tr('native.bridgeTitle')") && js.includes("tr('native.bridgeDesc')") && js.includes("tr('native.loadErrorDetail')"));
  // A real anchor opens the site; the mirror button only renders when a webview exists.
  assert.ok(js.includes("href: SITE_URL, target: '_blank', rel: 'noopener noreferrer'"));
  assert.ok(js.includes("const canRetryMirror = loadFailed && !!viewRef.current;"));
  assert.ok(js.includes("if (!v) { setLoading(false); setProblem('bridge-unavailable'); return; }"));
  assert.ok(!js.includes("h('p', { className: 'gg-webfeed-detail' }, problem)"), 'raw technical error strings must not be rendered');
  // Entry failures surface as a localized inline toast instead of alert().
  assert.ok(js.includes('function showGitgitNotice(text)'));
  assert.ok(js.includes('function notifyFailure(tr)') && js.includes("showGitgitNotice(tr('action.failed'))"));
  assert.ok(!js.includes('window.alert('));
});

check('touch and Go surfaces get >=44px targets, safe area, focus-visible and reduced-motion', () => {
  const js = read('client.js');
  const cssStart = js.indexOf('const CSS = [');
  const cssEnd = js.indexOf("].join('');", cssStart);
  assert.ok(cssStart > 0 && cssEnd > cssStart);
  const css = js.slice(cssStart, cssEnd);
  assert.ok(css.includes('@media (pointer: coarse)'));
  assert.ok(css.includes(':root[data-dsh-app-layout] .gg-tb') && css.includes(':root[data-dsh-go-island] .gg-tb'));
  assert.ok(css.includes('.gg-tb{height:44px;min-height:44px;padding:0 10px}') || (css.includes('.gg-tb{height:44px;min-height:44px')));
  assert.ok(css.includes('.gg-side{height:auto;min-height:44px}'));
  assert.ok(css.includes('.gg-side-rail{width:44px;height:44px;min-width:44px;min-height:44px}'));
  assert.ok(css.includes('.gg-btn,.gg-nbtn,.gg-seg-btn,.gg-mode-btn{height:auto;min-height:44px}'));
  assert.ok(css.includes('min-height:44px'));
  assert.ok(css.includes('safe-area-inset-bottom'), 'safe area must respect the bottom inset on Go/touch');
  assert.ok(css.includes('.gg-switch::after{content:"";position:absolute;inset:-12px -4px}'), 'switch keeps its visual size while widening the hit area');
  assert.ok(css.includes('.gg-toast:focus-visible'));
  assert.ok(css.includes('@media (prefers-reduced-motion:reduce)') && css.includes('.gg-switch-knob,.gg-toast{transition:none}'));
  assert.ok(css.includes('@media (max-width:560px)') && css.includes('@container (max-width:360px)'));
  // Desktop defaults stay untouched: rules live in the coarse/Go gates, not the base selectors.
  assert.ok(css.includes(".gg-tb{position:relative;display:inline-flex;align-items:center;gap:6px;height:28px;"));
  assert.ok(css.includes('.gg-side{display:flex;align-items:center;gap:8px;width:100%;height:42px;'));
});

check('update source UI, install-owner gate and 8-language copy', () => {
  const js = read('client.js');
  const keys = [
    'native.bridgeTitle', 'native.bridgeDesc', 'native.loadErrorDetail',
    'ui.updateSourceTitle', 'ui.updateSourceSelf', 'ui.updateSourceOfficial', 'ui.updateSourceDesc',
    'ui.updateSourceOfficialShort', 'ui.updateSourceOfficialActive', 'ui.updateSourceOfficialDesc',
    'ui.updateSourceUnavailable', 'ui.updateAutoManaged', 'ui.updateAutoPending',
    'ui.updateHostGitTitle', 'ui.updateHostGitNotice', 'ui.updateOwnerBlockedTitle', 'ui.updateOwnerBlockedDesc',
    'ui.updateProbePendingTitle', 'ui.updateProbePendingDesc', 'ui.updateRetry',
  ];
  for (const key of keys) assert.equal(count(js, '"' + key + '"'), 8, key + ' must exist in all 8 locales');
  assert.ok(js.includes("const officialAvailable = state.managedByHost === true;"));
  assert.ok(js.includes("const officialActive = officialAvailable && state.updateSource === 'official';"));
  assert.ok(js.includes("const hostAutoMode = officialAvailable && !officialActive && state.hostAuto === true;"));
  assert.ok(js.includes("const hostGitMode = officialAvailable && !officialActive && state.hostManagedGit === true;"));
  assert.ok(js.includes("const ownerBlocked = !!(owner && owner.selfUpdateAllowed === false);"));
  assert.ok(js.includes("const registryProbePending = !officialActive && state.registryProbePending === true;"));
  assert.ok(js.includes("updateRpc('setUpdateSource', { source: source })"));
  assert.ok(js.includes("'data-gitgit-update-source'"));
  assert.ok(js.includes("'data-gitgit-update': 'official'"));
  assert.ok(js.includes("'data-gitgit-update': hostGitMode ? 'host-git' : 'host-auto'"));
  assert.ok(js.includes("'data-gitgit-update': disabled ? 'disabled' : registryProbePending ? 'host-pending' : ownerBlocked ? 'owner-blocked' : 'ready'"));
  assert.ok(!js.includes('if (state && state.managedByHost === true) return null;'), 'host-managed card must stay visible as read-only status');
  // Read-only host branches must not render local install/rollback buttons.
  const hostStart = js.indexOf('if (hostAutoMode || hostGitMode) {');
  const hostEnd = js.indexOf('let statusText = tr(', hostStart);
  assert.ok(hostStart > 0 && hostEnd > hostStart);
  const hostBranch = js.slice(hostStart, hostEnd);
  for (const forbidden of ['updateInstallNow', 'updateRollback', 'updateCheckNow', 'setUpdateAuto', 'requestInstall']) {
    assert.ok(!hostBranch.includes(forbidden), 'read-only host branch must not offer ' + forbidden);
  }
  const officialStart = js.indexOf('if (officialActive) {');
  const officialEnd = js.indexOf('if (hostAutoMode || hostGitMode) {', officialStart);
  const officialBranch = js.slice(officialStart, officialEnd);
  assert.ok(officialStart > 0 && officialEnd > officialStart);
  for (const forbidden of ['updateInstallNow', 'updateRollback', 'updateCheckNow', 'setUpdateAuto', 'requestInstall']) {
    assert.ok(!officialBranch.includes(forbidden), 'official read-only branch must not offer ' + forbidden);
  }
  assert.ok(js.includes("tr('ui.updateOwnerBlockedTitle')") && js.includes("tr('ui.updateOwnerBlockedDesc')"));
  assert.ok(js.includes("tr('ui.updateProbePendingTitle')") && js.includes("tr('ui.updateProbePendingDesc')"));
  assert.ok(js.includes('tr(' + JSON.stringify('ui.updateSourceUnavailable') + ')') || js.includes("tr('ui.updateSourceUnavailable')"));
});

check('update kit v0.4.0, official bridge-first host policy and install-owner gate are wired', () => {
  const kit = read('lib/update-kit.js');
  const adapter = read('lib/self-update.js');
  const host = read('index.js');
  assert.ok(kit.includes('dsh-plugin-update-kit') && kit.includes('(v0.4.0)'));
  for (const token of ['readDependencySpec', 'describeInstallOwner', 'managed-by-package-manager', 'selfUpdateAllowed', 'setUpdateSource', 'autoUpdateThroughDshHost']) {
    assert.ok(kit.includes(token), 'vendored kit missing ' + token);
  }
  for (const token of ['describeInstallOwner', 'readDependencySpec', 'autoUpdateThroughDshHost', 'resolveDshUpdateRoute']) {
    assert.ok(adapter.includes(token), 'self-update adapter missing ' + token);
  }
  assert.ok(host.includes('resolveDshUpdateRoute(ctx, PACKAGE_NAME)'));
  assert.ok(host.includes('autoUpdateThroughDshHost(ctx, PACKAGE_NAME'));
  assert.ok(host.includes('profileSpecIsPackageManagedRegistry'));
  assert.ok(host.includes('function runHostAutoUpdateCycle(route, options)'));
  assert.ok(host.includes("event: 'host-updated'") && host.includes("event: 'host-check-failed'") && host.includes("event: 'host-update-failed'"));
  assert.ok(host.includes('update-log.jsonl') && host.includes('host-auto-update.json'));
  assert.ok(host.includes("if (requestedSource === 'official')"));
  assert.ok(host.includes('setUpdateSource: async (args)'));
  assert.ok(host.includes("const allowed = requested === 'official' ? await detectHostManagedUpdate() : true;"));
  assert.ok(host.includes("reason: before.updateSource === 'official' ? 'official-managed' : 'host-managed'"));
  assert.ok(host.includes("const POST_ONLY = new Set(['checkUpdate', 'enterUpdatePage', 'installUpdate', 'setUpdateAuto', 'setUpdateSource', 'rollbackUpdate']);"));
  assert.ok(host.includes('registryProbePending') && host.includes('rollbackSupported'));
  assert.ok(host.includes('profileSpecIsPackageManagedRegistry()') && host.includes('failedCheck = true; return null;'));
  assert.ok(host.includes("if (route.strategy !== 'registry') return null;"));
  assert.ok(host.includes("if (route && route.backend === 'none') return null;"));
  assert.ok(host.includes('autoInstall: !updatePageVisited'), 'host auto cycle defers automatic install after the settings page is visited');
  assert.ok(host.includes('if (profileSpecIsPackageManagedRegistry()) return false;'), 'self engine double-checks package-managed profile before writes');
});

check('docs describe the actual update strategy and Go fallback', () => {
  const updateDoc = read('docs/UPDATE-KIT.md');
  for (const token of ['v0.4.0', 'updateSource', 'official', 'install-owner', 'autoUpdateThroughDshHost', 'managed-by-package-manager', 'self']) {
    assert.ok(updateDoc.includes(token), 'UPDATE-KIT.md missing ' + token);
  }
  for (const file of ['README.md', 'README.zh-CN.md']) {
    const doc = read(file);
    assert.ok(doc.includes('DSH official') || doc.includes('DSH 官方'), file + ' must describe the official update source');
    assert.ok(doc.includes('install-owner') || doc.includes('包管理器'), file + ' must describe the install-owner gate');
    assert.ok(doc.includes('Go') || doc.includes('无桌面浏览器桥') || doc.includes('no desktop browser bridge'), file + ' must describe the no-bridge fallback');
  }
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
