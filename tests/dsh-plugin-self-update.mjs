// dsh-gitgit self-update engine tests.
// Run: node tests/dsh-plugin-self-update.mjs
// No network: registry/tarball responses are injected; all file writes happen in mkdtemp dirs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import {
  PACKAGE_NAME,
  applyPayload,
  classifyRestart,
  compareSemver,
  createSelfUpdater,
  describeUpdateError,
  extractPackageFiles,
  isAllowedPayloadPath,
  parseSemver,
  resolveSafePath,
  rollbackPayload,
  selfUpdateDelayMs,
  resolveDshUpdateRoute,
  listDshVersions,
  installDshUpdate,
  autoUpdateThroughDshHost,
  verifyPayload,
} from '../dsh-plugin/lib/self-update.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const pluginDir = join(root, 'dsh-plugin');
const pluginVersion = JSON.parse(readFileSync(join(pluginDir, 'package.json'), 'utf8')).version;
function count(text, needle) { return text.split(needle).length - 1; }
let passed = 0;
let failed = 0;
function ok(label, fn) {
  try { fn(); passed++; console.log('PASS  ' + label); }
  catch (error) { failed++; console.log('FAIL  ' + label + ' -> ' + error.message); }
}
async function okAsync(label, fn) {
  try { await fn(); passed++; console.log('PASS  ' + label); }
  catch (error) { failed++; console.log('FAIL  ' + label + ' -> ' + error.message); }
}

// ---------- npm tarball helpers ----------
function octalField(value, length) { return value.toString(8).padStart(length - 1, '0') + '\0'; }
function tarHeader(name, size, typeflag) {
  const header = Buffer.alloc(512);
  header.write(name, 0, 100, 'utf8');
  header.write(octalField(0o644, 8), 100, 8, 'utf8');
  header.write(octalField(0, 8), 108, 8, 'utf8');
  header.write(octalField(0, 8), 116, 8, 'utf8');
  header.write(octalField(size, 12), 124, 12, 'utf8');
  header.write(octalField(0, 12), 136, 12, 'utf8');
  header.write('        ', 148, 8, 'utf8');
  header.write(typeflag, 156, 1, 'utf8');
  header.write('ustar\0', 257, 6, 'utf8');
  header.write('00', 263, 2, 'utf8');
  let sum = 0;
  for (const byte of header) sum += byte;
  header.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8, 'utf8');
  return header;
}
function tarEntry(name, data, typeflag = '0') {
  const body = Buffer.isBuffer(data) ? data : Buffer.from(data);
  const chunks = [tarHeader(name, body.length, typeflag), body];
  const pad = (512 - (body.length % 512)) % 512;
  if (pad > 0) chunks.push(Buffer.alloc(pad));
  return Buffer.concat(chunks);
}
function makeTarball(files) {
  const chunks = files.map((file) => tarEntry('package/' + file.path, file.data));
  chunks.push(Buffer.alloc(1024));
  return gzipSync(Buffer.concat(chunks));
}
function integrityOf(buffer) { return 'sha512-' + createHash('sha512').update(buffer).digest('base64'); }
function jsonResponse(body) { return { ok: true, status: 200, json: async () => body, arrayBuffer: async () => Buffer.alloc(0) }; }
function bufferResponse(buffer) { return { ok: true, status: 200, json: async () => ({}), arrayBuffer: async () => buffer }; }

// ---------- payload and fixture ----------
function makePayload(version) {
  const files = [
    { path: 'package.json', data: Buffer.from(JSON.stringify({ name: PACKAGE_NAME, version, dsh: { bundle: { patch: './cordis.patch.yml' } } }, null, 2) + '\n') },
    { path: 'index.js', data: Buffer.from('// host ' + version + '\n') },
    { path: 'client.js', data: Buffer.from('// client ' + version + '\n') },
    { path: 'lib/self-update.js', data: Buffer.from('// engine ' + version + '\n') },
    { path: 'lib/update-kit.js', data: Buffer.from('// update kit ' + version + '\n') },
    { path: 'lib/version.js', data: Buffer.from('// version ' + version + '\n') },
    { path: 'icon.svg', data: Buffer.from('<svg/>\n') },
    { path: 'locale/en.json', data: Buffer.from('{}\n') },
    { path: 'docs/DETAIL.md', data: Buffer.from('# detail ' + version + '\n') },
    { path: 'cordis.patch.yml', data: Buffer.from('- name: dsh-gitgit\n') },
    { path: 'README.md', data: Buffer.from('# readme ' + version + '\n') },
    { path: 'README.zh-CN.md', data: Buffer.from('# readme zh ' + version + '\n') },
    { path: 'LICENSE', data: Buffer.from('MIT\n') },
  ];
  const tarball = makeTarball(files);
  return { files, tarball, integrity: integrityOf(tarball) };
}
function makeFixture(version) {
  const base = mkdtempSync(join(tmpdir(), 'gitgit-self-update-'));
  const packageDir = join(base, 'package');
  const dataDir = join(base, 'data');
  for (const dir of ['lib', 'locale', 'docs/screenshots']) mkdirSync(join(packageDir, dir), { recursive: true });
  mkdirSync(dataDir, { recursive: true });
  const pkg = JSON.parse(readFileSync(join(pluginDir, 'package.json'), 'utf8'));
  writeFileSync(join(packageDir, 'package.json'), JSON.stringify({ name: PACKAGE_NAME, version: version || '1.0.0', files: pkg.files }, null, 2) + '\n');
  writeFileSync(join(packageDir, 'index.js'), '// old host\n');
  writeFileSync(join(packageDir, 'client.js'), '// old client\n');
  writeFileSync(join(packageDir, 'lib', 'self-update.js'), '// old engine\n');
  writeFileSync(join(packageDir, 'lib', 'version.js'), '// old version\n');
  writeFileSync(join(packageDir, 'icon.svg'), '<svg/>\n');
  writeFileSync(join(packageDir, 'locale', 'en.json'), '{}');
  writeFileSync(join(packageDir, 'docs', 'DETAIL.md'), '# old detail\n');
  writeFileSync(join(packageDir, 'cordis.patch.yml'), '- name: dsh-gitgit\n');
  writeFileSync(join(packageDir, 'README.md'), '# old readme\n');
  writeFileSync(join(packageDir, 'README.zh-CN.md'), '# old readme zh\n');
  writeFileSync(join(packageDir, 'LICENSE'), 'MIT\n');
  return { base, packageDir, dataDir, cleanup() { rmSync(base, { recursive: true, force: true }); } };
}
function snapshot(dir) {
  const out = {};
  const walk = (current, prefix) => {
    for (const name of readdirSync(current).sort()) {
      const full = join(current, name);
      const rel = prefix ? prefix + '/' + name : name;
      const info = lstatSync(full);
      if (info.isDirectory()) { if (rel !== 'node_modules') walk(full, rel); }
      else out[rel] = createHash('sha256').update(readFileSync(full)).digest('hex');
    }
  };
  walk(dir, '');
  return out;
}
function makeUpdater(fx, options) {
  const opts = options || {};
  const payload = opts.payload || makePayload(opts.payloadVersion || '1.1.0');
  const requests = [];
  const updater = createSelfUpdater({
    packageDir: fx.packageDir,
    dataDir: fx.dataDir,
    runningVersion: opts.runningVersion || '1.0.0',
    autoInstallAllowed: opts.autoInstallAllowed,
    keepBackups: opts.keepBackups,
    now: () => 1798000000000,
    fetch: async (url) => {
      requests.push(String(url));
      if (String(url).endsWith('/latest')) {
        if (opts.latestError) throw new Error('network down');
        const version = Object.hasOwn(opts, 'latestVersion') ? opts.latestVersion : payload.files[0].data.toString().match(/"version": "([^"]+)"/)[1];
        return jsonResponse({ version, dist: opts.integrity === null ? {} : { integrity: opts.integrity || payload.integrity } });
      }
      return bufferResponse(payload.tarball);
    },
  });
  updater.loadState();
  return { updater, requests, payload };
}

ok('client hardcodes the package version and carries all localized update controls', () => {
  const js = readFileSync(join(pluginDir, 'client.js'), 'utf8');
  assert.ok(js.includes("const PLUGIN_VERSION = '" + pluginVersion + "';"));
  assert.equal(count(js, '"ui.updateRetry"'), 8);
  for (const key of ['ui.updateCheckNow', 'ui.updateInstallNow', 'ui.updateRollback', 'ui.autoUpdateTitle']) {
    assert.equal(count(js, '"' + key + '"'), 8, key + ' must exist in all 8 locales');
  }
});

// ---------- 1. semver ----------
ok('parseSemver only accepts x.y.z with optional v prefix', () => {
  assert.deepEqual(parseSemver('1.2.3'), [1, 2, 3]);
  assert.deepEqual(parseSemver('v10.20.30'), [10, 20, 30]);
  assert.equal(parseSemver('1.2.3-rc.1'), null);
  assert.equal(parseSemver('1.2'), null);
  assert.equal(parseSemver(null), null);
});
ok('compareSemver only reports strictly higher versions as upgrades', () => {
  assert.equal(compareSemver('1.2.3', '1.2.4'), -1);
  assert.equal(compareSemver('1.2.4', '1.2.4'), 0);
  assert.equal(compareSemver('2.0.0', '1.99.99'), 1);
  assert.equal(compareSemver('1.2.3-rc.1', '1.2.3'), 0);
});

// ---------- 2. whitelist matches package files exactly ----------
ok('payload whitelist covers every distributed file and nothing outside it', () => {
  const pkg = JSON.parse(readFileSync(join(pluginDir, 'package.json'), 'utf8'));
  function declared(rel) {
    if (rel === 'package.json') return true;
    return pkg.files.some((pattern) => {
      if (!pattern.includes('*')) return rel === pattern || rel.startsWith(pattern + '/');
      const regex = new RegExp('^' + pattern.split('*').map((part) => part.replace(/[.+^${}()|[\]\\]/g, '\\$&')).join('[^/]+') + '$');
      return regex.test(rel);
    });
  }
  const walk = (current, prefix) => {
    for (const name of readdirSync(current)) {
      if (name.startsWith('.')) continue;
      const full = join(current, name);
      const rel = prefix ? prefix + '/' + name : name;
      if (lstatSync(full).isDirectory()) walk(full, rel);
      else {
        assert.equal(isAllowedPayloadPath(rel), true, 'whitelist must allow ' + rel);
      }
    }
  };
  walk(pluginDir, '');
  for (const required of ['index.js', 'client.js', 'lib/self-update.js', 'lib/version.js', 'cordis.patch.yml', 'icon.svg', 'locale/en.json', 'docs/DETAIL.md', 'docs/ACCEPTANCE.md', 'README.md', 'README.zh-CN.md', 'LICENSE']) {
    assert.equal(isAllowedPayloadPath(required), true, 'whitelist must allow ' + required);
    assert.equal(declared(required), true, 'package files must declare ' + required);
  }
  for (const denied of ['tests/dsh-plugin-self-update.mjs', 'site/app.js', 'node_modules/x/index.js', '.git/config', 'tests/x.js', 'package-lock.json', 'lib', '', null]) {
    assert.equal(isAllowedPayloadPath(denied), false, 'whitelist must deny ' + String(denied));
  }
});
ok('resolveSafePath rejects traversal, absolute paths and NUL', () => {
  const base = join(tmpdir(), 'gitgit-base');
  assert.equal(resolveSafePath(base, '/etc/passwd'), null);
  assert.equal(resolveSafePath(base, 'lib/../../../etc/passwd'), null);
  assert.equal(resolveSafePath(base, 'lib/./x.js'), null);
  assert.equal(resolveSafePath(base, 'lib//x.js'), null);
  assert.equal(resolveSafePath(base, 'lib/x\0.js'), null);
  assert.equal(resolveSafePath(base, 'lib/index.js'), join(base, 'lib', 'index.js'));
});

// ---------- 3. tarball verification ----------
ok('payload extracts and verifies name, version and sha512 integrity', () => {
  const payload = makePayload('1.1.0');
  const files = extractPackageFiles(payload.tarball);
  assert.ok(files.some((file) => file.path === 'index.js'));
  assert.ok(files.some((file) => file.path === 'lib/self-update.js'));
  const manifest = verifyPayload(files, { integrity: payload.integrity, version: '1.1.0', tarball: payload.tarball });
  assert.equal(manifest.version, '1.1.0');
  assert.throws(() => verifyPayload(files, { integrity: 'sha512-wrong', version: '1.1.0', tarball: payload.tarball }), /integrity mismatch/);
  assert.throws(() => verifyPayload(files, { version: '9.9.9', tarball: payload.tarball }), /version mismatch/);
  const badName = files.map((file) => file.path === 'package.json' ? { path: file.path, data: Buffer.from(JSON.stringify({ name: 'other', version: '1.1.0' })) } : file);
  assert.throws(() => verifyPayload(badName, {}), /name mismatch/);
});
ok('payload with non-distributable or escaping paths is refused', () => {
  const base = makePayload('1.1.0');
  const withTests = base.files.concat([{ path: 'tests/hack.mjs', data: Buffer.from('x') }]);
  const tarball = makeTarball(withTests);
  assert.throws(() => verifyPayload(extractPackageFiles(tarball), { integrity: integrityOf(tarball), version: '1.1.0', tarball }), /path not allowed/);
  const escape = base.files.concat([{ path: 'lib/../../etc/passwd', data: Buffer.from('x') }]);
  const escapeTar = makeTarball(escape);
  assert.throws(() => verifyPayload(extractPackageFiles(escapeTar), { integrity: integrityOf(escapeTar), version: '1.1.0', tarball: escapeTar }), /escapes|not allowed/);
});

// ---------- 4. apply and rollback ----------
ok('applyPayload replaces files atomically per file, keeps a backup, and rollback restores it', () => {
  const fx = makeFixture('1.0.0');
  try {
    const payload = makePayload('1.1.0');
    const before = snapshot(fx.packageDir);
    const backupDir = join(fx.dataDir, 'update-backup', '1.1.0');
    applyPayload(extractPackageFiles(payload.tarball), { packageDir: fx.packageDir, backupDir });
    assert.equal(JSON.parse(readFileSync(join(fx.packageDir, 'package.json'), 'utf8')).version, '1.1.0');
    assert.equal(readFileSync(join(fx.packageDir, 'index.js'), 'utf8'), '// host 1.1.0\n');
    assert.equal(JSON.parse(readFileSync(join(backupDir, 'package.json'), 'utf8')).version, '1.0.0');
    const rollback = rollbackPayload({ packageDir: fx.packageDir, backupDir, before: Object.keys(before), written: Object.keys(payload.files.reduce((acc, f) => { acc[f.path] = true; return acc; }, {})) });
    assert.ok(rollback.restored.length > 0);
    assert.deepEqual(snapshot(fx.packageDir), before);
    assert.ok(!existsSync(join(fx.packageDir, 'docs', 'new.md')));
  } finally { fx.cleanup(); }
});
ok('applyPayload refuses symlinked directories instead of writing outside the package', () => {
  const fx = makeFixture('1.0.0');
  const outside = join(fx.base, 'outside');
  try {
    mkdirSync(outside, { recursive: true });
    rmSync(join(fx.packageDir, 'lib'), { recursive: true, force: true });
    symlinkSync(outside, join(fx.packageDir, 'lib'));
    const payload = makePayload('1.1.0');
    assert.throws(() => applyPayload(extractPackageFiles(payload.tarball), { packageDir: fx.packageDir, backupDir: join(fx.dataDir, 'backup') }), /symbolic link|refusing/);
    assert.deepEqual(readdirSync(outside), []);
  } finally { fx.cleanup(); }
});

// ---------- 5. updater behaviour ----------
await okAsync('check mode is read-only and reports the newer version', async () => {
  const fx = makeFixture('1.0.0');
  try {
    const { updater, requests } = makeUpdater(fx);
    const before = snapshot(fx.packageDir);
    const state = await updater.run({ mode: 'check' });
    assert.equal(state.latest, '1.1.0');
    assert.equal(state.checkedOnly, true);
    assert.deepEqual(snapshot(fx.packageDir), before);
    assert.equal(requests.length, 1);
    assert.ok(requests[0].endsWith('/dsh-gitgit/latest'));
  } finally { fx.cleanup(); }
});
await okAsync('default run installs a newer version, verifies it, and keeps runningVersion separate', async () => {
  const fx = makeFixture('1.0.0');
  try {
    const { updater, requests } = makeUpdater(fx);
    const beforePkg = snapshot(fx.packageDir);
    const state = await updater.run();
    assert.equal(state.pendingVersion, '1.1.0');
    assert.equal(updater.getState().updated, true);
    assert.equal(updater.getState().runningVersion, '1.0.0');
    assert.equal(updater.getState().diskVersion, '1.1.0');
    assert.equal(JSON.parse(readFileSync(join(fx.packageDir, 'package.json'), 'utf8')).version, '1.1.0');
    assert.notDeepEqual(snapshot(fx.packageDir), beforePkg);
    const tarballsAfterInstall = requests.filter((url) => url.endsWith('.tgz')).length;
    await updater.run();
    assert.equal(requests.filter((url) => url.endsWith('.tgz')).length, tarballsAfterInstall, 'same version on disk must not download again');
    assert.equal(JSON.parse(readFileSync(join(fx.packageDir, 'package.json'), 'utf8')).version, '1.1.0');
  } finally { fx.cleanup(); }
});
await okAsync('restart into the new version clears updated but keeps pendingVersion for rollback', async () => {
  const fx = makeFixture('1.0.0');
  try {
    const first = makeUpdater(fx);
    await first.updater.run();
    const payload = first.payload;
    const second = makeUpdater(fx, { runningVersion: '1.1.0', payload });
    assert.equal(second.updater.getState().updated, false);
    await second.updater.run();
    assert.equal(second.updater.getState().pendingVersion, '1.1.0');
    assert.equal(second.updater.getState().updated, false);
  } finally { fx.cleanup(); }
});
await okAsync('rollback restores the backup, holds the rolled-back version, and force overrides the hold', async () => {
  const fx = makeFixture('1.0.0');
  try {
    const before = snapshot(fx.packageDir);
    const first = makeUpdater(fx);
    await first.updater.run();
    const payload = first.payload;
    const second = makeUpdater(fx, { runningVersion: '1.1.0', payload });
    const result = second.updater.rollback();
    assert.equal(result.restored, true);
    assert.equal(result.version, '1.1.0');
    assert.deepEqual(snapshot(fx.packageDir), before);
    const third = makeUpdater(fx, { runningVersion: '1.0.0', payload });
    assert.equal(third.updater.getState().holdVersion, '1.1.0');
    const held = await third.updater.run();
    assert.equal(held.skipped, 'held');
    assert.equal(JSON.parse(readFileSync(join(fx.packageDir, 'package.json'), 'utf8')).version, '1.0.0');
    await third.updater.run({ force: true });
    assert.equal(JSON.parse(readFileSync(join(fx.packageDir, 'package.json'), 'utf8')).version, '1.1.0');
    assert.equal(third.updater.getState().holdVersion, null);
  } finally { fx.cleanup(); }
});
await okAsync('manual mode skips startup install but explicit install still works', async () => {
  const fx = makeFixture('1.0.0');
  try {
    const { updater, requests } = makeUpdater(fx);
    updater.setAutoUpdate(false);
    const skipped = await updater.run();
    assert.equal(skipped.skipped, 'auto-disabled');
    assert.equal(requests.length, 1);
    assert.equal(JSON.parse(readFileSync(join(fx.packageDir, 'package.json'), 'utf8')).version, '1.0.0');
    await updater.run({ mode: 'install', manual: true });
    assert.equal(JSON.parse(readFileSync(join(fx.packageDir, 'package.json'), 'utf8')).version, '1.1.0');
  } finally { fx.cleanup(); }
});
await okAsync('an open update settings page defers auto-install; manual install bypasses that guard', async () => {
  const fx = makeFixture('1.0.0');
  try {
    let allowed = false;
    const { updater, requests } = makeUpdater(fx, { autoInstallAllowed: () => allowed });
    const skipped = await updater.run();
    assert.equal(skipped.skipped, 'page-visited');
    assert.equal(requests.length, 1);
    assert.equal(JSON.parse(readFileSync(join(fx.packageDir, 'package.json'), 'utf8')).version, '1.0.0');
    allowed = true;
    await updater.run({ manual: true });
    assert.equal(JSON.parse(readFileSync(join(fx.packageDir, 'package.json'), 'utf8')).version, '1.1.0');
  } finally { fx.cleanup(); }
});
await okAsync('same or older registry version never downloads or rewrites', async () => {
  for (const latestVersion of ['1.0.0', '0.9.0']) {
    const fx = makeFixture('1.0.0');
    try {
      const before = snapshot(fx.packageDir);
      const { updater, requests } = makeUpdater(fx, { latestVersion });
      const state = await updater.run({ manual: true });
      assert.equal(state.latest, latestVersion);
      assert.equal(requests.length, 1);
      assert.deepEqual(snapshot(fx.packageDir), before);
    } finally { fx.cleanup(); }
  }
});
await okAsync('bad integrity aborts without touching files and records a stable error kind', async () => {
  const fx = makeFixture('1.0.0');
  try {
    const before = snapshot(fx.packageDir);
    const { updater } = makeUpdater(fx, { integrity: 'sha512-bad' });
    const state = await updater.run();
    assert.equal(updater.getState().lastErrorKind, 'integrity-mismatch');
    assert.equal(state.pendingVersion, null);
    assert.deepEqual(snapshot(fx.packageDir), before);
  } finally { fx.cleanup(); }
});
await okAsync('missing registry integrity is rejected before download', async () => {
  const fx = makeFixture('1.0.0');
  try {
    const before = snapshot(fx.packageDir);
    const { updater, requests } = makeUpdater(fx, { integrity: null });
    await updater.run();
    assert.equal(requests.length, 1);
    assert.deepEqual(snapshot(fx.packageDir), before);
  } finally { fx.cleanup(); }
});
ok('error classifier and restart direction classify known cases', () => {
  assert.equal(describeUpdateError('payload integrity mismatch'), 'integrity-mismatch');
  assert.equal(describeUpdateError('unexpected end of file'), 'incomplete-download');
  assert.equal(describeUpdateError('payload version mismatch: 1 != 2'), 'payload-mismatch');
  assert.equal(describeUpdateError('payload path not allowed: tests/x'), 'payload-unsafe');
  assert.equal(classifyRestart({ diskVersion: '1.1.0', runningVersion: '1.0.0' }), 'update');
  assert.equal(classifyRestart({ diskVersion: '1.0.0', runningVersion: '1.1.0', holdVersion: '1.1.0' }), 'rollback');
  assert.equal(classifyRestart({ diskVersion: '1.0.0', runningVersion: '1.1.0' }), 'downgrade');
  assert.equal(classifyRestart({ diskVersion: '1.0.0', runningVersion: '1.0.0' }), null);
});
ok('selfUpdateDelayMs honours gitgit env override, clamps, and applies jitter', () => {
  assert.equal(selfUpdateDelayMs({}, () => 0), 30000);
  assert.equal(selfUpdateDelayMs({}, () => 0.5), 32500);
  assert.equal(selfUpdateDelayMs({ DSH_GITGIT_SELF_UPDATE_DELAY_MS: '0' }, () => 0), 0);
  assert.equal(selfUpdateDelayMs({ DSH_GITGIT_SELF_UPDATE_DELAY_MS: '999999999' }, () => 0), 6 * 60 * 60 * 1000);
});

// ---------- 6. host route wiring (link install shows disabled state) ----------
function makeReq(method, url, body) {
  const req = new EventEmitter();
  req.method = method;
  req.url = url;
  req.destroy = () => {};
  queueMicrotask(() => {
    if (body !== undefined) req.emit('data', Buffer.from(body));
    req.emit('end');
  });
  return req;
}
function makeRes() {
  return {
    status: 0, headers: null, body: '', headersSent: false,
    writeHead(status, headers) { this.status = status; this.headers = headers; this.headersSent = true; },
    end(body) { this.body += body || ''; },
    destroy() {},
  };
}
await okAsync('host plugin registers update routes and reports disabled for a link checkout', async () => {
  const { apply } = await import(pathToFileURL(join(pluginDir, 'index.js')).href + '?t=' + Date.now());
  const tools = [];
  const routes = [];
  let effectCount = 0;
  const ctx = {
    effect(fn) { effectCount++; const cleanup = fn(); return typeof cleanup === 'function' ? cleanup : () => {}; },
    tools: { register(tool) { tools.push(tool); return () => {}; } },
    inject(deps, callback) {
      assert.deepEqual(deps, ['webServer']);
      callback({
        webServer: { register(options) { routes.push(options); return () => {}; } },
        effect(fn) { fn(); },
      });
    },
  };
  apply(ctx);
  assert.equal(tools.length, 1);
  assert.equal(tools[0].name, 'gitgit_search');
  assert.equal(routes.length, 1);
  assert.equal(routes[0].kind, 'prefix');
  assert.equal(routes[0].path, '/_dsh/dsh-gitgit');
  assert.equal(routes[0].auth, undefined, 'default WebServer admission is required authentication');
  async function call(method, path, body) {
    const res = makeRes();
    const raw = body === undefined ? undefined : JSON.stringify(body);
    await routes[0].handler(makeReq(method, path, raw), res);
    return { status: res.status, body: res.body ? JSON.parse(res.body) : null };
  }
  const state = await call('GET', '/_dsh/dsh-gitgit/getUpdateState');
  assert.equal(state.status, 200);
  assert.equal(state.body.disabled, true);
  assert.equal(state.body.runningVersion, pluginVersion);
  assert.equal(state.body.diskVersion, pluginVersion);
  assert.equal(state.body.pendingRestart, false);
  const checked = await call('POST', '/_dsh/dsh-gitgit/checkUpdate', {});
  assert.equal(checked.status, 200);
  assert.equal(checked.body.disabled, true);
  const wrongMethod = await call('GET', '/_dsh/dsh-gitgit/checkUpdate');
  assert.equal(wrongMethod.status, 405);
  const entered = await call('POST', '/_dsh/dsh-gitgit/enterUpdatePage', {});
  assert.equal(entered.body.deferredUntilRestart, true);
  const missing = await call('POST', '/_dsh/dsh-gitgit/nope', {});
  assert.equal(missing.status, 404);
  assert.ok(effectCount >= 1);
});
await okAsync('host plugin never calls the removed connection.requestRejection API', async () => {
  const source = readFileSync(join(pluginDir, 'index.js'), 'utf8');
  assert.ok(!source.includes('requestRejection'), 'rc.5 WebServer owns route admission; legacy requestRejection throws');
  assert.ok(!source.includes("'connection'"), 'plugin must inject only webServer');
});


await okAsync('installed profile plugin auto-updates through its routes and can roll back', async () => {
  const { cpSync } = await import('node:fs');
  const home = mkdtempSync(join(tmpdir(), 'gitgit-dsh-home-'));
  const savedHome = process.env.DSH_HOME;
  const savedData = process.env.DSH_GITGIT_DATA_DIR;
  const savedFlag = process.env.DSH_GITGIT_SELF_UPDATE;
  const savedFetch = globalThis.fetch;
  try {
    const profileDir = join(home, 'profiles', 'desktop');
    const packageDir = join(profileDir, 'node_modules', 'dsh-gitgit');
    mkdirSync(join(profileDir, 'node_modules'), { recursive: true });
    cpSync(pluginDir, packageDir, { recursive: true });
    process.env.DSH_HOME = home;
    process.env.DSH_GITGIT_SELF_UPDATE = 'on';
    process.env.DSH_GITGIT_DATA_DIR = join(home, 'data');
    const nextVersion = pluginVersion.replace(/(\d+)$/, (_, n) => String(Number(n) + 1));
    const payload = makePayload(nextVersion);
    const requested = [];
    globalThis.fetch = async (url) => {
      requested.push(String(url));
      if (String(url).endsWith('/latest')) return jsonResponse({ version: nextVersion, dist: { integrity: payload.integrity } });
      return bufferResponse(payload.tarball);
    };
    const { apply } = await import(pathToFileURL(join(packageDir, 'index.js')).href + '?t=' + (Date.now() + 2));
    const routes = [];
    const cleanups = [];
    const ctx = {
      effect(fn) { const cleanup = fn(); if (typeof cleanup === 'function') cleanups.push(cleanup); return () => {}; },
      tools: { register() { return () => {}; } },
      inject(deps, callback) {
        assert.deepEqual(deps, ['webServer']);
        callback({
          webServer: { register(options) { routes.push(options); return () => {}; } },
          effect(fn) { const cleanup = fn(); if (typeof cleanup === 'function') cleanups.push(cleanup); },
        });
      },
    };
    apply(ctx);
    assert.equal(routes.length, 1);
    async function call(method, path, body) {
      const res = makeRes();
      await routes[0].handler(makeReq(method, path, body === undefined ? undefined : JSON.stringify(body)), res);
      return { status: res.status, body: res.body ? JSON.parse(res.body) : null };
    }
    const initial = await call('GET', '/_dsh/dsh-gitgit/getUpdateState');
    assert.equal(initial.status, 200);
    assert.notEqual(initial.body.disabled, true);
    assert.equal(initial.body.runningVersion, pluginVersion);
    assert.equal(initial.body.latest, nextVersion);
    assert.equal(initial.body.available, true);
    assert.equal(initial.body.pendingRestart, false);
    const checked = await call('POST', '/_dsh/dsh-gitgit/checkUpdate', {});
    assert.equal(checked.body.latest, nextVersion);
    assert.equal(checked.body.available, true);
    assert.equal(JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8')).version, pluginVersion, 'check must not write files');
    const manual = await call('POST', '/_dsh/dsh-gitgit/setUpdateAuto', { enabled: false });
    assert.equal(manual.body.autoUpdate, false);
    const installed = await call('POST', '/_dsh/dsh-gitgit/installUpdate', {});
    assert.equal(installed.status, 200);
    assert.equal(installed.body.pendingVersion, nextVersion);
    assert.equal(installed.body.diskVersion, nextVersion);
    assert.equal(installed.body.runningVersion, pluginVersion);
    assert.equal(installed.body.pendingRestart, true);
    assert.equal(installed.body.restartKind, 'update');
    assert.equal(JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8')).version, nextVersion);
    assert.ok(requested.some((url) => url.endsWith('/dsh-gitgit/latest')));
    assert.ok(requested.some((url) => url.endsWith('/dsh-gitgit-' + nextVersion + '.tgz')));
    const rolled = await call('POST', '/_dsh/dsh-gitgit/rollbackUpdate', {});
    assert.equal(rolled.status, 200);
    assert.equal(rolled.body.rollback.restored, true);
    assert.equal(rolled.body.diskVersion, pluginVersion);
    assert.equal(rolled.body.pendingRestart, false);
    assert.equal(JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8')).version, pluginVersion);
    for (const cleanup of cleanups) cleanup();
  } finally {
    globalThis.fetch = savedFetch;
    if (savedHome === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = savedHome;
    if (savedData === undefined) delete process.env.DSH_GITGIT_DATA_DIR; else process.env.DSH_GITGIT_DATA_DIR = savedData;
    if (savedFlag === undefined) delete process.env.DSH_GITGIT_SELF_UPDATE; else process.env.DSH_GITGIT_SELF_UPDATE = savedFlag;
    rmSync(home, { recursive: true, force: true });
  }
});

// ---------- 7. host-managed installs: official pluginManager owns updates ----------
await okAsync('registry install takes the host route and never runs fallback or writes package files', async () => {
  const { cpSync } = await import('node:fs');
  const home = mkdtempSync(join(tmpdir(), 'gitgit-dsh-host-update-'));
  const savedHome = process.env.DSH_HOME;
  const savedData = process.env.DSH_GITGIT_DATA_DIR;
  const savedFlag = process.env.DSH_GITGIT_SELF_UPDATE;
  const savedFetch = globalThis.fetch;
  try {
    const profileDir = join(home, 'profiles', 'desktop');
    const packageDir = join(profileDir, 'node_modules', 'dsh-gitgit');
    mkdirSync(join(profileDir, 'node_modules'), { recursive: true });
    cpSync(pluginDir, packageDir, { recursive: true });
    process.env.DSH_HOME = home;
    process.env.DSH_GITGIT_SELF_UPDATE = 'on';
    process.env.DSH_GITGIT_DATA_DIR = join(home, 'data');
    const before = snapshot(packageDir);
    const calls = [];
    const manager = {
      async listBundles(options) {
        calls.push({ method: 'listBundles', options });
        return [{ name: 'dsh-gitgit', installed: true, availability: 'profile', official: false, version: pluginVersion, source: pluginVersion, update: 'registry' }];
      },
      async listVersions(name, options) {
        calls.push({ method: 'listVersions', name, options });
        return { status: 'listed', installed: pluginVersion, versions: [{ version: '9.9.9', tags: ['latest'], bundle: true, prerelease: false }], omitted: 0, attempts: [] };
      },
      async updateBundle(name, version, options) {
        calls.push({ method: 'updateBundle', name, version, options });
        return { from: pluginVersion, to: version, step: 'enable', result: { application: 'restart-required' } };
      },
    };
    const ctx = { get(name) { return name === 'pluginManager' ? manager : undefined; } };
    const route = await resolveDshUpdateRoute(ctx, 'dsh-gitgit');
    assert.deepEqual(route, { backend: 'host', strategy: 'registry', installed: pluginVersion, source: pluginVersion });
    const listed = await listDshVersions(ctx, 'dsh-gitgit');
    assert.equal(listed.status, 'listed');
    assert.equal(listed.latest, '9.9.9');
    const autoCheck = await autoUpdateThroughDshHost(ctx, 'dsh-gitgit', { autoInstall: false, runningVersion: pluginVersion });
    assert.equal(autoCheck.handled, true);
    assert.equal(autoCheck.available, true);
    assert.equal(autoCheck.latest, '9.9.9');
    assert.equal(autoCheck.installed, false);
    assert.equal(calls.filter((call) => call.method === 'updateBundle').length, 0, 'check-only cycle must not install');
    const autoRun = await autoUpdateThroughDshHost(ctx, 'dsh-gitgit', { runningVersion: pluginVersion, requestId: 'demo-auto-request' });
    assert.equal(autoRun.handled, true);
    assert.equal(autoRun.installed, true);
    assert.equal(autoRun.latest, '9.9.9');
    assert.equal(autoRun.result.ok, true);
    let updateCall = calls.find((call) => call.method === 'updateBundle');
    assert.deepEqual({ name: updateCall.name, version: updateCall.version, requestId: updateCall.options.requestId }, { name: 'dsh-gitgit', version: '9.9.9', requestId: 'demo-auto-request' });
    const installed = await installDshUpdate(ctx, 'dsh-gitgit', '9.9.9', { requestId: 'demo-request' });
    assert.equal(installed.ok, true);
    assert.equal(installed.application, 'restart-required');
    updateCall = calls.filter((call) => call.method === 'updateBundle')[1];
    assert.deepEqual({ name: updateCall.name, version: updateCall.version, requestId: updateCall.options.requestId }, { name: 'dsh-gitgit', version: '9.9.9', requestId: 'demo-request' });
    let fallbackFetches = 0;
    globalThis.fetch = async () => { fallbackFetches += 1; throw new Error('fallback fetch must not run for host-managed installs'); };
    const { apply } = await import(pathToFileURL(join(packageDir, 'index.js')).href + '?t=' + (Date.now() + 3));
    const routes = [];
    const cleanups = [];
    const pluginCtx = {
      get(name) { return name === 'pluginManager' ? manager : undefined; },
      effect(fn) { const cleanup = fn(); if (typeof cleanup === 'function') cleanups.push(cleanup); return () => {}; },
      tools: { register() { return () => {}; } },
      inject(deps, callback) {
        callback({
          webServer: { register(options) { routes.push(options); return () => {}; } },
          effect(fn) { const cleanup = fn(); if (typeof cleanup === 'function') cleanups.push(cleanup); },
        });
      },
    };
    apply(pluginCtx);
    async function call(method, path, body) {
      const res = makeRes();
      await routes[0].handler(makeReq(method, path, body === undefined ? undefined : JSON.stringify(body)), res);
      return { status: res.status, body: res.body ? JSON.parse(res.body) : null };
    }
    const state = await call('GET', '/_dsh/dsh-gitgit/getUpdateState');
    assert.equal(state.status, 200);
    assert.equal(state.body.managedByHost, true);
    assert.equal(state.body.disabled, true);
    assert.equal(state.body.latest, null);
    const checked = await call('POST', '/_dsh/dsh-gitgit/checkUpdate', {});
    assert.equal(checked.body.managedByHost, true);
    const installedRoute = await call('POST', '/_dsh/dsh-gitgit/installUpdate', {});
    assert.equal(installedRoute.body.managedByHost, true);
    const auto = await call('POST', '/_dsh/dsh-gitgit/setUpdateAuto', { enabled: false });
    assert.equal(auto.body.autoUpdate, true, 'fallback update mode must not change under host management');
    const rolled = await call('POST', '/_dsh/dsh-gitgit/rollbackUpdate', {});
    assert.equal(rolled.body.rollback.restored, false);
    assert.equal(rolled.body.rollback.reason, 'host-managed');
    assert.equal(fallbackFetches, 0, 'plugin must not call npm registry when DSH owns the update');
    assert.deepEqual(snapshot(packageDir), before, 'plugin must not write package files when DSH owns the update');
    assert.equal(calls.filter((entry) => entry.method === 'updateBundle').length, 2, 'route actions never invoke host updateBundle; only explicit helper calls did');
    for (const cleanup of cleanups) cleanup();
  } finally {
    globalThis.fetch = savedFetch;
    if (savedHome === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = savedHome;
    if (savedData === undefined) delete process.env.DSH_GITGIT_DATA_DIR; else process.env.DSH_GITGIT_DATA_DIR = savedData;
    if (savedFlag === undefined) delete process.env.DSH_GITGIT_SELF_UPDATE; else process.env.DSH_GITGIT_SELF_UPDATE = savedFlag;
    rmSync(home, { recursive: true, force: true });
  }
});
await okAsync('link and branch installs route to the fallback/none paths as documented by update-kit', async () => {
  const ctxFor = (bundle) => ({ get(name) { return name === 'pluginManager' ? { async listBundles() { return [bundle]; } } : undefined; } });
  const local = await resolveDshUpdateRoute(ctxFor({ name: 'dsh-gitgit', installed: true, availability: 'profile', official: false, version: pluginVersion, source: 'link:/tmp/checkout' }), 'dsh-gitgit');
  assert.deepEqual(local, { backend: 'none', reason: 'local-install' });
  const branch = await resolveDshUpdateRoute(ctxFor({ name: 'dsh-gitgit', installed: true, availability: 'profile', official: false, version: pluginVersion, source: 'github:songoao25/gitgit' }), 'dsh-gitgit');
  assert.deepEqual(branch, { backend: 'self', reason: 'host-cannot-update' });
});
ok('client hides fallback update card when the host manages updates', () => {
  const js = readFileSync(join(pluginDir, 'client.js'), 'utf8');
  assert.ok(js.includes('state.managedByHost === true'));
  const kit = readFileSync(join(pluginDir, 'lib', 'update-kit.js'), 'utf8');
  assert.ok(kit.includes('dsh-plugin-update-kit'));
  const host = readFileSync(join(pluginDir, 'index.js'), 'utf8');
  assert.ok(host.includes('resolveDshUpdateRoute'));
  assert.ok(host.includes('autoUpdateThroughDshHost'));
});

await okAsync('startup scheduler auto-updates a registry install through the official host and records status', async () => {
  const { cpSync } = await import('node:fs');
  const home = mkdtempSync(join(tmpdir(), 'gitgit-dsh-host-auto-'));
  const saved = {};
  for (const key of ['DSH_HOME', 'DSH_GITGIT_DATA_DIR', 'DSH_GITGIT_SELF_UPDATE', 'DSH_GITGIT_SELF_UPDATE_DELAY_MS', 'DSH_GITGIT_SELF_UPDATE_INTERVAL_MS']) saved[key] = process.env[key];
  const savedFetch = globalThis.fetch;
  try {
    const profileDir = join(home, 'profiles', 'desktop');
    const packageDir = join(profileDir, 'node_modules', 'dsh-gitgit');
    const dataDir = join(home, 'data');
    mkdirSync(join(profileDir, 'node_modules'), { recursive: true });
    cpSync(pluginDir, packageDir, { recursive: true });
    process.env.DSH_HOME = home;
    process.env.DSH_GITGIT_SELF_UPDATE = 'on';
    process.env.DSH_GITGIT_DATA_DIR = dataDir;
    process.env.DSH_GITGIT_SELF_UPDATE_DELAY_MS = '0';
    process.env.DSH_GITGIT_SELF_UPDATE_INTERVAL_MS = '0';
    const before = snapshot(packageDir);
    const calls = [];
    const manager = {
      async listBundles(options) { calls.push({ method: 'listBundles', options }); return [{ name: 'dsh-gitgit', installed: true, availability: 'profile', official: false, version: pluginVersion, source: pluginVersion, update: 'registry' }]; },
      async listVersions(name, options) { calls.push({ method: 'listVersions', name, options }); return { status: 'listed', installed: pluginVersion, registry: 'https://registry.npmjs.org', versions: [{ version: '9.9.9', tags: ['latest'], bundle: true, prerelease: false }], omitted: 0, attempts: [] }; },
      async updateBundle(name, version, options) { calls.push({ method: 'updateBundle', name, version, options }); return { from: pluginVersion, to: version, step: 'install', result: { changed: true, application: 'restart-required', stage: 'install', target: name } }; },
    };
    let fallbackFetches = 0;
    globalThis.fetch = async () => { fallbackFetches += 1; throw new Error('fallback fetch must not run'); };
    const { apply } = await import(pathToFileURL(join(packageDir, 'index.js')).href + '?t=' + (Date.now() + 4));
    const cleanups = [];
    const routes = [];
    const ctx = {
      get(name) { return name === 'pluginManager' ? manager : undefined; },
      effect(fn) { const cleanup = fn(); if (typeof cleanup === 'function') cleanups.push(cleanup); return () => {}; },
      tools: { register() { return () => {}; } },
      inject(deps, callback) {
        callback({
          webServer: { register(options) { routes.push(options); return () => {}; } },
          effect(fn) { const cleanup = fn(); if (typeof cleanup === 'function') cleanups.push(cleanup); },
        });
      },
    };
    try {
      apply(ctx);
      const enteredRes = makeRes();
      await routes[0].handler(makeReq('POST', '/_dsh/dsh-gitgit/enterUpdatePage', '{}'), enteredRes);
      assert.equal(enteredRes.status, 200, 'opening plugin settings must be recorded');
      const statusFile = join(dataDir, 'host-auto-update.json');
      const deadline = Date.now() + 7000;
      while (!existsSync(statusFile) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 40));
      assert.ok(existsSync(statusFile), 'host auto-update status should be written after the startup tick');
      const status = JSON.parse(readFileSync(statusFile, 'utf8'));
      assert.equal(status.handled, true);
      assert.equal(status.available, true);
      assert.equal(status.installed, true);
      assert.equal(status.latest, '9.9.9');
      assert.equal(status.application, 'restart-required');
      assert.equal(status.ok, true);
      assert.equal(calls.filter((entry) => entry.method === 'listVersions').length, 1);
      const updates = calls.filter((entry) => entry.method === 'updateBundle');
      assert.equal(updates.length, 1);
      assert.equal(updates[0].name, 'dsh-gitgit');
      assert.equal(updates[0].version, '9.9.9');
      assert.match(updates[0].options.requestId, /^dsh-gitgit-auto-/);
      assert.equal(fallbackFetches, 0, 'host auto cycle never falls back to npm fetch');
      assert.deepEqual(snapshot(packageDir), before, 'host auto cycle lets DSH updateBundle write files, not the plugin');
    } finally {
      for (const cleanup of cleanups) cleanup();
    }
  } finally {
    globalThis.fetch = savedFetch;
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    rmSync(home, { recursive: true, force: true });
  }
});
console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed > 0) process.exitCode = 1;
