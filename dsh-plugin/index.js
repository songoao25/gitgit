/**
 * Host half of dsh-gitgit.
 *
 * Registers gitgit_search: a model-facing search that goes through
 * gitgit.songsong.win's own /api/gh endpoint. That endpoint applies gitgit's
 * server-side search policy (including its political-sensitivity filter), so
 * this plugin neither duplicates nor bypasses that list.
 */

import { appendFileSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, sep } from 'node:path';

import { SELF_UPDATE_DEFAULT_RETRY_MS, autoUpdateThroughDshHost, createSelfUpdater, classifyRestart, resolveDshUpdateRoute, selfUpdateDelayMs, selfUpdateIntervalMs } from './lib/self-update.js';
import { PACKAGE_DIR, PACKAGE_NAME, UPDATE_REGISTRY_URL, compareSemver, packageVersion } from './lib/version.js';

const SEARCH_ENDPOINT = 'https://gitgit.songsong.win/api/gh';
const DEFAULT_LIMIT = 6;
const MAX_LIMIT = 12;
const MAX_QUERY = 200;

/** @param {unknown} args */
function readArgs(args) {
  if (args === null || typeof args !== 'object' || Array.isArray(args)) {
    throw new Error('gitgit_search expects an object with a query.');
  }
  const input = /** @type {{ query?: unknown, limit?: unknown }} */ (args);
  const query = typeof input.query === 'string' ? input.query.trim() : '';
  if (query.length === 0) throw new Error('query must be a non-empty string.');
  if (query.length > MAX_QUERY) throw new Error('query must be at most ' + MAX_QUERY + ' characters.');
  const limit = input.limit === undefined ? DEFAULT_LIMIT : input.limit;
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw new Error('limit must be an integer between 1 and ' + MAX_LIMIT + '.');
  }
  return { query, limit };
}

/** @param {unknown} item */
function toResult(item) {
  const r = item !== null && typeof item === 'object' ? item : {};
  const fullName = typeof r.full_name === 'string' ? r.full_name : '';
  const htmlUrl = typeof r.html_url === 'string' && r.html_url.startsWith('https://github.com/')
    ? r.html_url
    : (fullName ? 'https://github.com/' + fullName : '');
  const description = typeof r.description === 'string'
    ? r.description.replace(/\s+/g, ' ').trim().slice(0, 400)
    : '';
  const stars = typeof r.stargazers_count === 'number' && Number.isFinite(r.stargazers_count)
    ? Math.max(0, Math.trunc(r.stargazers_count))
    : 0;
  const language = typeof r.language === 'string' ? r.language : '';
  const topics = Array.isArray(r.topics)
    ? r.topics.filter((topic) => typeof topic === 'string').slice(0, 8)
    : [];
  const updatedAt = typeof r.pushed_at === 'string' ? r.pushed_at : '';
  return { full_name: fullName, url: htmlUrl, description, stars, language, topics, updated_at: updatedAt };
}

const resultSchema = {
  type: 'object',
  properties: {
    full_name: { type: 'string' },
    url: { type: 'string' },
    description: { type: 'string' },
    stars: { type: 'integer' },
    language: { type: 'string' },
    topics: { type: 'array', items: { type: 'string' } },
    updated_at: { type: 'string' },
  },
  required: ['full_name', 'url', 'description', 'stars', 'language', 'topics', 'updated_at'],
  additionalProperties: false,
};

export const gitgitSearchTool = {
  name: 'gitgit_search',
  description: 'Search GitHub repositories through gitgit (https://gitgit.songsong.win). Use it when the user wants open-source project ideas or similar projects to learn from. Searches go through gitgit\'s server-side endpoint, which applies its search filter; do not use api.github.com directly for this search. Returns repository full_name, url, stars, description, language, topics and updated_at.',
  parameters: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'Keywords describing the project to find (at most 200 characters).' },
      limit: { type: 'integer', description: 'Number of repositories to return, 1-12. Defaults to 6.' },
    },
    required: ['query'],
    additionalProperties: false,
  },
  output: {
    schema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        count: { type: 'integer' },
        results: { type: 'array', items: resultSchema },
      },
      required: ['query', 'count', 'results'],
      additionalProperties: false,
    },
    render(args, value) {
      if (value.count === 0) {
        return [{ type: 'text', text: 'gitgit_search: no repositories found for "' + value.query + '". Try different keywords.' }];
      }
      const lines = ['gitgit_search: ' + value.count + ' repositories for "' + value.query + '"'];
      for (let i = 0; i < value.results.length; i++) {
        const r = value.results[i];
        const bits = [String(r.stars) + ' stars'];
        if (r.language) bits.push(r.language);
        lines.push((i + 1) + '. ' + r.full_name + ' — ' + bits.join(' · '));
        if (r.description) lines.push('   ' + r.description);
        lines.push('   ' + r.url);
      }
      return [{ type: 'text', text: lines.join('\n') }];
    },
  },
  timeoutMs: 20000,
  async execute(args, exec) {
    const { query, limit } = readArgs(args);
    const q = query + ' in:name,description,topics';
    const path = '/search/repositories?q=' + encodeURIComponent(q)
      + '&sort=stars&order=desc&per_page=' + limit;
    const url = SEARCH_ENDPOINT + '?p=' + encodeURIComponent(path);

    const timeout = AbortSignal.timeout(15000);
    const signal = exec && exec.signal ? AbortSignal.any([exec.signal, timeout]) : timeout;
    let response;
    try {
      response = await fetch(url, {
        headers: { accept: 'application/json', 'x-gitgit-fetch': '1' },
        signal,
      });
    } catch (error) {
      if (exec && exec.signal && exec.signal.aborted) throw error;
      throw new Error('gitgit_search could not reach gitgit: ' + (error && error.message ? error.message : 'network error'));
    }
    if (!response.ok) {
      throw new Error('gitgit_search failed: gitgit returned HTTP ' + response.status + '.');
    }
    let data;
    try {
      data = await response.json();
    } catch {
      throw new Error('gitgit_search failed: gitgit returned invalid JSON.');
    }
    const items = data !== null && typeof data === 'object' && Array.isArray(data.items) ? data.items : [];
    const results = items.slice(0, limit).map(toResult);
    return { query, count: results.length, results };
  },
};

/**
 * Host plugin entry.
 * @param {any} ctx
 */
export function apply(ctx) {
  ctx.effect(() => ctx.tools.register(gitgitSearchTool), 'dsh-gitgit: gitgit_search tool');

  // ---------- 更新（宿主官方优先，共享 update-kit 兜底）----------
  // DSH 0.2.2-rc.1+ 的 pluginManager 原生更新 registry / 固定 commit Git 安装：
  // 启动后按调度直接调用 update-kit 的 autoUpdateThroughDshHost（listVersions + updateBundle），
  // 依赖、engines 兼容、取消与失败恢复都由宿主负责；插件不下载、不写包文件。
  // 只有宿主拒绝管理（旧宿主、GitHub 分支等）才走同一工具包的兜底自更新；link: 源码目录不改写。
  const SELF_UPDATE_ENABLED = process.env.DSH_GITGIT_SELF_UPDATE !== 'off' && isLoadedAsProfilePlugin();
  const DATA_DIR = process.env.DSH_GITGIT_DATA_DIR || join(dshHomeDir(), 'dsh-gitgit');
  let updatePageVisited = false;
  let selfUpdater = null;
  let hostManagedUpdate = false;
  let hostUpdateProbe = null;
  let hostAutoUpdateStatus = null;
  function recordHostAutoUpdate(outcome) {
    const result = outcome && outcome.result ? outcome.result : null;
    hostAutoUpdateStatus = {
      checkedAt: Date.now(),
      handled: !!(outcome && outcome.handled === true),
      available: !!(outcome && outcome.available === true),
      installed: !!(outcome && outcome.installed === true),
      latest: outcome && typeof outcome.latest === 'string' ? outcome.latest : null,
      application: result && typeof result.application === 'string' ? result.application : null,
      ok: result ? result.ok === true : null,
      reason: outcome && typeof outcome.reason === 'string' ? outcome.reason : null,
    };
    try {
      mkdirSync(DATA_DIR, { recursive: true });
      writeFileSync(join(DATA_DIR, 'host-auto-update.json'), JSON.stringify(hostAutoUpdateStatus, null, 2) + '\n');
    } catch { /* best-effort status only; never breaks plugin startup */ }
  }
  function detectHostManagedUpdate() {
    if (hostUpdateProbe) return hostUpdateProbe;
    const probe = Promise.resolve().then(() => resolveDshUpdateRoute(ctx, PACKAGE_NAME)).then((route) => {
      hostManagedUpdate = !!(route && route.backend === 'host');
      const transient = route && route.backend === 'self'
        && (route.reason === 'host-update-api-unavailable' || route.reason === 'host-inventory-failed' || route.reason === 'bundle-not-listed');
      if (transient) hostUpdateProbe = null;
      return hostManagedUpdate;
    }).catch(() => { hostUpdateProbe = null; return false; });
    hostUpdateProbe = probe;
    return probe;
  }
  if (SELF_UPDATE_ENABLED) {
    selfUpdater = createSelfUpdater({
      packageDir: PACKAGE_DIR,
      dataDir: DATA_DIR,
      runningVersion: packageVersion(),
      autoInstallAllowed: () => !updatePageVisited,
      log: (message) => { try { console.warn('[dsh-gitgit] ' + message); } catch (error) { /* 日志失败无害 */ } },
    });
    selfUpdater.loadState();
    const SELF_UPDATE_INTERVAL_MS = selfUpdateIntervalMs(process.env);
    const scheduleSelfUpdate = () => {
      let disposed = false;
      let timer = null;
      let hostAutoRun = null;
      let hostAutoSeq = 0;
      let hostManagedTick = false;
      const arm = (delay) => {
        if (disposed) return;
        timer = setTimeout(tick, delay);
        if (timer && typeof timer.unref === 'function') timer.unref();
      };
      const tick = () => {
        if (disposed) return;
        let failedCheck = false;
        hostManagedTick = false;
        detectHostManagedUpdate().then((managed) => {
          if (disposed) return null;
          if (managed) {
            // 宿主官方更新不受插件设置页是否打开影响：它不替换插件自己的文件，由 DSH 管理。
            hostManagedTick = true;
            if (hostAutoRun) return hostAutoRun;
            // 官方自动更新：只调用宿主的 listVersions / updateBundle；packageVersion() 读磁盘，
            // 宿主已写入待重启的新版后下一轮不会重复调用。
            hostAutoRun = autoUpdateThroughDshHost(ctx, PACKAGE_NAME, {
              autoInstall: true,
              runningVersion: packageVersion(),
              requestId: 'dsh-gitgit-auto-' + Date.now() + '-' + (++hostAutoSeq),
            }).then((outcome) => {
              recordHostAutoUpdate(outcome);
              if (!outcome || outcome.handled !== true) failedCheck = true;
              else if (outcome.listed && outcome.listed.status !== 'listed') failedCheck = true;
              else if (outcome.result && outcome.result.ok !== true) failedCheck = true;
            }).finally(() => { hostAutoRun = null; });
            return hostAutoRun;
          }
          if (updatePageVisited) return null;
          return selfUpdater.run().then((state) => { if (state && state.latest === null) failedCheck = true; });
        }).catch(() => { failedCheck = true; }).then(() => {
          if (disposed) return;
          if (updatePageVisited && !hostManagedTick) return;
          if (SELF_UPDATE_INTERVAL_MS <= 0) return;
          arm(failedCheck ? Math.min(SELF_UPDATE_DEFAULT_RETRY_MS, SELF_UPDATE_INTERVAL_MS) : SELF_UPDATE_INTERVAL_MS);
        });
      };
      arm(selfUpdateDelayMs(process.env));
      return () => { disposed = true; if (timer) clearTimeout(timer); };
    };
    if (typeof ctx.effect === 'function') ctx.effect(scheduleSelfUpdate, 'dsh-gitgit: self update');
    else scheduleSelfUpdate();
  }

  function selfUpdateState() {
    if (selfUpdater) return selfUpdater.getState();
    const current = packageVersion();
    return {
      autoUpdate: false, pendingVersion: null, holdVersion: null, updatedAt: null, lastError: null, lastCheckAt: null,
      runningVersion: current, diskVersion: current, updated: false, disabled: true, lastErrorKind: null,
    };
  }

  // 最新版读取：15 分钟内复用，失败 1 分钟后重试；失败不清掉已知版本。
  const LATEST_TTL_MS = 15 * 60 * 1000;
  const LATEST_RETRY_MS = 60 * 1000;
  const latestCache = { value: null, expiresAt: 0, pending: null };
  async function fetchLatestVersion() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(UPDATE_REGISTRY_URL, {
        headers: { accept: 'application/json' },
        signal: controller.signal,
      });
      if (!response.ok) return null;
      const body = await response.json();
      return body && typeof body.version === 'string' ? body.version : null;
    } catch { return null; } finally { clearTimeout(timer); }
  }
  function latestVersion() {
    const now = Date.now();
    if (now < latestCache.expiresAt) return Promise.resolve(latestCache.value);
    if (latestCache.pending) return latestCache.pending;
    const pending = fetchLatestVersion().then((value) => {
      if (value !== null) latestCache.value = value;
      latestCache.expiresAt = Date.now() + (value !== null ? LATEST_TTL_MS : LATEST_RETRY_MS);
      return latestCache.value;
    }).finally(() => { latestCache.pending = null; });
    latestCache.pending = pending;
    return pending;
  }

  async function updateStatePayload() {
    const state = selfUpdateState();
    const managedByHost = await detectHostManagedUpdate();
    const latest = !managedByHost && selfUpdater ? await latestVersion() : null;
    const disk = state.diskVersion || packageVersion();
    const delta = compareSemver(disk, state.runningVersion);
    return Object.assign({}, state, {
      latest,
      managedByHost,
      hostAutoUpdate: hostAutoUpdateStatus,
      disabled: state.disabled === true || managedByHost,
      available: !!latest && compareSemver(latest, disk) > 0,
      pendingRestart: delta !== 0,
      restartDirection: delta > 0 ? 'update' : (delta < 0 ? 'rollback' : null),
      restartKind: classifyRestart({ diskVersion: disk, runningVersion: state.runningVersion, holdVersion: state.holdVersion }),
    });
  }

  const ROUTE_PREFIX = '/_dsh/dsh-gitgit';
  const ROUTES = {
    getUpdateState: async () => updateStatePayload(),
    checkUpdate: async () => {
      if (selfUpdater && !(await detectHostManagedUpdate())) {
        const state = await selfUpdater.run({ mode: 'check', manual: true });
        if (state && typeof state.latest === 'string') {
          latestCache.value = state.latest;
          latestCache.expiresAt = Date.now() + LATEST_TTL_MS;
        }
      }
      return updateStatePayload();
    },
    enterUpdatePage: async () => {
      updatePageVisited = true;
      return { deferredUntilRestart: true };
    },
    installUpdate: async (args) => {
      if (selfUpdater && !(await detectHostManagedUpdate())) {
        const force = !!(args && typeof args === 'object' && args.force === true);
        const state = await selfUpdater.run({ mode: 'install', manual: true, force });
        if (state && typeof state.latest === 'string') {
          latestCache.value = state.latest;
          latestCache.expiresAt = Date.now() + LATEST_TTL_MS;
        }
      }
      return updateStatePayload();
    },
    setUpdateAuto: async (args) => {
      if (selfUpdater && !(await detectHostManagedUpdate())) {
        const enabled = !(args && args.enabled === false);
        selfUpdater.setAutoUpdate(enabled);
      }
      return updateStatePayload();
    },
    rollbackUpdate: async () => {
      const managed = await detectHostManagedUpdate();
      const result = managed ? { restored: false, reason: 'host-managed' } : (selfUpdater ? selfUpdater.rollback() : { restored: false, reason: 'disabled' });
      return Object.assign({}, await updateStatePayload(), { rollback: result });
    },
  };
  const POST_ONLY = new Set(['checkUpdate', 'enterUpdatePage', 'installUpdate', 'setUpdateAuto', 'rollbackUpdate']);

  function readBody(req, maxBytes) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      let size = 0;
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > maxBytes) {
          const error = new Error('body too large');
          error.status = 413;
          reject(error);
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  }
  function respond(res, status, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(body),
      'Cache-Control': 'no-store',
    });
    res.end(body);
  }

  // 宿主 webServer 默认 required 准入：未认证请求在进入 handler 之前就被拦下（0.3.0-rc.5 起
  // connection 的旧浏览器请求拒绝钩子已移除）。插件不自行判断 Origin/Host，也不声明 anonymous。
  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(() => {
      const dispose = webCtx.webServer.register({
        kind: 'prefix',
        path: ROUTE_PREFIX,
        handler: async (req, res) => {
          let method = '';
          try {
            const url = new URL(req.url || '/', 'http://localhost');
            const path = url.pathname;
            if (!path.startsWith(ROUTE_PREFIX + '/')) { respond(res, 404, { error: 'not found' }); return; }
            method = decodeURIComponent(path.slice(ROUTE_PREFIX.length + 1));
            const fn = Object.hasOwn(ROUTES, method) ? ROUTES[method] : null;
            if (typeof fn !== 'function') { respond(res, 404, { error: 'unknown method: ' + method }); return; }
            if (POST_ONLY.has(method) && req.method !== 'POST') { respond(res, 405, { error: 'mutating methods require POST' }); return; }
            let args = {};
            if (req.method === 'POST' || req.method === 'PUT') {
              const raw = await readBody(req, 64 * 1024);
              if (raw.length > 0) {
                try { args = JSON.parse(raw); } catch { respond(res, 400, { error: 'invalid JSON body' }); return; }
              }
            }
            const result = await fn(args);
            respond(res, 200, result);
          } catch (error) {
            const status = (error && error.status) || 500;
            if (status === 500) {
              console.warn('[dsh-gitgit] RPC ' + (method || 'unknown') + ' failed: ' + String((error && error.stack) || error));
              try {
                mkdirSync(DATA_DIR, { recursive: true });
                appendFileSync(join(DATA_DIR, 'rpc-errors.log'), JSON.stringify({ ts: Date.now(), method, message: String((error && error.message) || error), stack: String((error && error.stack) || error) }) + '\n');
              } catch { /* diagnostic logging must never mask the RPC error */ }
            }
            if (res.headersSent) { res.destroy(error); return; }
            respond(res, status, { error: status === 500 ? 'internal error' : String((error && error.message) || error) });
          }
        },
      });
      return () => { dispose(); };
    }, 'dsh-gitgit: update routes');
  });
}

function dshHomeDir() {
  const configured = typeof process.env.DSH_HOME === 'string' ? process.env.DSH_HOME.trim() : '';
  return configured.length > 0 ? configured : join(homedir(), '.dsh');
}

// 自更新只在包确实装进 profile 的 node_modules 时启用。link: 安装解析后落在用户仓库里，必须跳过。
function isLoadedAsProfilePlugin() {
  try {
    const real = realpathSync(PACKAGE_DIR);
    const profilesRoot = realpathSync(join(dshHomeDir(), 'profiles')) + sep;
    if (process.platform === 'win32' || process.platform === 'darwin') {
      return real.toLowerCase().startsWith(profilesRoot.toLowerCase());
    }
    return real.startsWith(profilesRoot);
  } catch { return false; }
}

export const inject = ['tools'];
