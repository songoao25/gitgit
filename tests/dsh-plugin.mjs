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
  assert.ok(pkg.files.includes('client.js') && pkg.files.includes('index.js') && pkg.files.includes('docs'));
});

check('bundle patch inserts the gitgit row', () => {
  const patch = read('cordis.patch.yml');
  assert.ok(patch.includes('- insert:'));
  assert.ok(patch.includes('id: gitgit'));
  assert.ok(patch.includes('name: dsh-gitgit'));
  assert.equal(count(patch, 'name: dsh-gitgit'), 1);
  for (const f of ['index.js', 'client.js', 'locale/en.json', 'locale/zh.json', 'icon.svg', 'docs/DETAIL.md', 'docs/DETAIL.zh.md', 'docs/preview.svg']) {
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
    assert.match(doc, /^!\[.+\]\(preview\.svg\)$/);
    assert.ok(existsSync(path.join(dir, 'docs/preview.svg')));
  }
});

check('v230 git squircle icon and detail artwork are self-contained and correctly sized', () => {
  const icon = read('icon.svg');
  const site = readFileSync(path.join(root, 'site/favicon.svg'), 'utf8');
  assert.ok(icon.includes('width="36"') && icon.includes('height="36"') && icon.includes('viewBox="0 0 512 512"'));
  assert.ok(!/<script|<image|href=|<foreignObject/i.test(icon));
  assert.ok(icon.includes('linearGradient') && icon.includes('#0265ff') && icon.includes('#9144ce'));
  assert.ok(icon.includes('clipPath') && icon.includes('font-weight="800"') && icon.includes('>git</text>'));
  assert.ok(!icon.includes('>gitgit</text>'));
  assert.equal(icon.replace(/^<svg[^>]*>/, ''), site.replace(/^<svg[^>]*>/, ''), 'icon geometry must be the site favicon source');
  const preview = read('docs/preview.svg');
  assert.ok(preview.includes('width="640"') && preview.includes('height="300"') && preview.includes('viewBox="0 0 640 300"'));
  assert.ok(!/<script|<foreignObject|<image/i.test(preview));
  for (const match of preview.matchAll(/href="([^"]*)"/g)) assert.ok(match[1].startsWith('#'), 'preview href must stay inside the document');
  assert.ok(preview.includes('#gitgit-logo') && preview.includes('#gitgit-word') && preview.includes('>git</text>'));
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
  assert.ok(!js.includes("name: 'settings.section'"), 'plugin options must not add a Settings section');
  assert.ok(js.includes('linkOpening') && js.includes('ui-chat'));
  assert.ok(js.includes('linkOpeningSource.getSnapshot'));
  assert.ok(js.includes('panel: true'));
  assert.ok(js.includes("return { topbar: true, sidebar: false, panel: true, shortcut: false, webOpen: false, netRoute: 'auto' };"), 'defaults: only topbar + sidebar page, web opt-in');
  assert.ok(js.includes('GIT_ICON_CLIP') && js.includes('clipPath'));
  assert.ok(!js.includes('setInterval') && !js.includes('setTimeout'));
  assert.ok(js.includes('ctx.shortcuts.register'));
  assert.ok(js.includes("role: 'switch'"));
  assert.ok(js.includes("'aria-checked': checked"));
  assert.ok(js.includes('data-gitgit-entry'));
  assert.ok(!js.includes('dsh-client-ui-primitives'));
  assert.ok(js.includes('sidebarRight.openTab') && js.includes("'browser'"));
  assert.ok(js.includes('window.open(target'));
  assert.ok(js.includes("localStorage"));
  execFileSync(process.execPath, ['--check', path.join(dir, 'client.js')]);
  execFileSync(process.execPath, ['--check', path.join(dir, 'index.js')]);
});


check('native gitgit page is the live site in DSH main', () => {
  const js = read('client.js');
  assert.ok(js.includes('window.dshDesktop') && js.includes('.browser'), 'uses the desktop browser bridge');
  assert.ok(js.includes('bridge.acquire(') && js.includes('bridge.release('));
  assert.ok(js.includes("createElement('webview')"));
  assert.ok(js.includes("setAttribute('partition', reservation.partition)"));
  assert.ok(js.includes("setAttribute('name', reservation.lease)"));
  assert.ok(js.includes("view.loadURL(SITE_URL + '?ggnet=' + netRoute + '&gglang=' + siteLang)"));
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


check('native-first entries, web opt-in, safe area and network route', () => {
  const js = read('client.js');
  assert.ok(js.includes('function wakeGitgit(url)') && js.includes("layout.selectPanel('gitgit')"));
  assert.ok(js.includes('function openGitgitWeb(url)'));
  assert.ok(js.includes("webOpen: false") && js.includes("netRoute: 'auto'"));
  assert.ok(js.includes("'?ggnet=' + netRoute + '&gglang=' + siteLang"));
  assert.ok(js.includes("host.style.paddingTop = r.left < 96 ? '56px' : '0px'") && js.includes('border-radius:16px') && js.includes('ResizeObserver'));
  assert.ok(js.includes("SITE_MIRROR = 'https://gitgit.pages.dev/'") && js.includes('retryMirror'));
  assert.ok(js.includes('did-finish-load') && !js.includes("did-stop-loading', () => { if (!cancelled) { setLoading(false); setProblem(null); } }"));
  assert.ok(js.includes("siteLang = (typeof document !== 'undefined' && (document.documentElement.lang || '').toLowerCase().startsWith('zh')) ? 'zh' : 'en'"));
  const app = readFileSync(path.join(root, 'site/app.js'), 'utf8');
  assert.ok(app.includes('function netRoutePref()'));
  assert.ok(app.includes('ggnet'));
  assert.ok(app.includes('get("gglang")'));
  const css = readFileSync(path.join(root, 'site/styles.css'), 'utf8');
  assert.ok(css.includes('grid-template-columns:var(--sp-64) minmax(0,1fr)'));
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
