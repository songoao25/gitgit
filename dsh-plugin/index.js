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

import { SELF_UPDATE_DEFAULT_RETRY_MS, autoUpdateThroughDshHost, createSelfUpdater, classifyRestart, readDependencySpec, resolveDshUpdateRoute, selfUpdateDelayMs, selfUpdateIntervalMs } from './lib/self-update.js';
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

  // ---------- 更新（默认本插件自动调度；宿主可管的 registry 安装走 DSH 官方 updateBundle）----------
  // 策略与 dsh-bottom-info-bar 1.47.1 对齐：
  //   * 来源默认 self：本插件按周期解析安装归属。宿主可管的 registry 安装调用
  //     autoUpdateThroughDshHost（listVersions → updateBundle），profile/lock 由 pnpm 同步；
  //     插件不下载、不写包文件，设置页只读展示状态，不显示本地安装/回滚。
  //   * 固定 commit 的 Git 安装：宿主没有版本列表，只读提示，不抢写。
  //   * 非托管（GitHub 分支 / 旧宿主 / 无 profile 声明）才交给共享自更新引擎，且受 install-owner 闸门约束
  //     （钉死 source/版本/dist-tag 的 profile spec 由包管理器还原，引擎不下载不写盘）。
  //   * registry spec 遇到宿主探测暂时失败时不回退自写，短重试等宿主恢复。
  //   * 用户显式选择 official：停掉本插件自动调度，只留来源切换与官方页手动更新说明；
  //     切回 self 时清除本次启动的页面暂缓并唤醒调度器。
  const RUNNING_VERSION = packageVersion();
  const SELF_UPDATE_ENABLED = process.env.DSH_GITGIT_SELF_UPDATE !== 'off' && isLoadedAsProfilePlugin();
  const DATA_DIR = process.env.DSH_GITGIT_DATA_DIR || join(dshHomeDir(), 'dsh-gitgit');
  let updatePageVisited = false;
  let selfUpdater = null;
  let hostUpdateProbe = null;
  let hostAutoState = null;
  let wakeUpdateScheduler = null;
  let hostAutoSeq = 0;

  function appendHostUpdateLog(entry) {
    try {
      mkdirSync(DATA_DIR, { recursive: true });
      appendFileSync(join(DATA_DIR, 'update-log.jsonl'), JSON.stringify(Object.assign({ ts: Date.now(), backend: 'host' }, entry)) + '\n');
    } catch { /* diagnostic logging must never break the update cycle */ }
  }

  function profileDependency() {
    try { return readDependencySpec(PACKAGE_DIR, PACKAGE_NAME); } catch { return null; }
  }
  // profile 是否以 npm registry spec 声明本包：这类安装的版本由包管理器/pnpm 掌管，
  // 宿主更新 API 暂时不可用时也不能改走自写文件。
  function profileSpecIsPackageManagedRegistry() {
    const dep = profileDependency();
    if (!dep || typeof dep.spec !== 'string') return false;
    if (/^(?:github:|git\+|git:|gitlab:|bitbucket:|file:|link:|portal:|workspace:|https?:|npm:)/i.test(dep.spec)) return false;
    return true;
  }

  function detectHostUpdateRoute() {
    if (hostUpdateProbe) return hostUpdateProbe;
    const probe = Promise.resolve().then(() => resolveDshUpdateRoute(ctx, PACKAGE_NAME)).then((route) => {
      // 服务尚未就绪/库存暂时失败时不要永久缓存「旧宿主」结论；下一轮再探。
      const transient = route && route.backend === 'self'
        && (route.reason === 'host-update-api-unavailable' || route.reason === 'host-inventory-failed' || route.reason === 'bundle-not-listed');
      if (transient) hostUpdateProbe = null;
      return route || null;
    }).catch(() => { hostUpdateProbe = null; return null; });
    hostUpdateProbe = probe;
    return probe;
  }
  function detectHostManagedUpdate() {
    return detectHostUpdateRoute().then((route) => !!(route && route.backend === 'host'));
  }

  function writeHostAutoStatus(outcome, mode) {
    const result = outcome && outcome.result ? outcome.result : null;
    const status = {
      checkedAt: Date.now(),
      handled: !!(outcome && outcome.handled === true),
      available: !!(outcome && outcome.available === true),
      installed: !!(outcome && outcome.installed === true),
      latest: outcome && typeof outcome.latest === 'string' ? outcome.latest : null,
      application: result && typeof result.application === 'string' ? result.application : null,
      ok: result ? result.ok === true : null,
      reason: outcome && typeof outcome.reason === 'string' ? outcome.reason : null,
      mode: mode === 'check-only' ? 'check-only' : 'auto',
    };
    try {
      mkdirSync(DATA_DIR, { recursive: true });
      writeFileSync(join(DATA_DIR, 'host-auto-update.json'), JSON.stringify(status, null, 2) + '\n');
    } catch { /* best-effort status only; never breaks plugin startup */ }
    return status;
  }

  // 宿主可管的 registry 安装：由本插件定时器调用官方 listVersions → updateBundle。
  // 安装、依赖与 profile/lock 同步全在宿主里完成；插件只写自己的日志/内存状态。
  function runHostAutoUpdateCycle(route, options) {
    const autoInstall = !(options && options.autoInstall === false);
    const checkedAt = Date.now();
    const mode = autoInstall ? 'auto' : 'check-only';
    if (packageVersion() !== RUNNING_VERSION) {
      // 宿主已写入待重启的新版：本轮不重复调用 updateBundle，等重启后新代码接手。
      hostAutoState = { latest: packageVersion(), available: false, lastCheckAt: checkedAt, lastError: null };
      return Promise.resolve({ handled: true, installed: false, available: false, skipped: 'restart-required' });
    }
    return autoUpdateThroughDshHost(ctx, PACKAGE_NAME, {
      route,
      runningVersion: RUNNING_VERSION,
      autoInstall,
      requestId: 'dsh-gitgit-auto-' + Date.now() + '-' + (++hostAutoSeq),
    }).then((outcome) => {
      if (!outcome || outcome.handled !== true) {
        appendHostUpdateLog({ event: 'host-update-failed', version: null, error: 'not-handled', mode });
        hostAutoState = { latest: null, available: false, lastCheckAt: checkedAt, lastError: 'unknown' };
        writeHostAutoStatus(outcome || { handled: false, failed: true }, mode);
        return { handled: false, installed: false, available: false, failed: true };
      }
      if (outcome.listed && outcome.listed.status !== 'listed') {
        appendHostUpdateLog({ event: 'host-check-failed', problem: outcome.listed.problem || 'unknown', reason: outcome.listed.reason || '', mode });
        hostAutoState = { latest: null, available: false, lastCheckAt: checkedAt, lastError: 'check-failed' };
      } else if (outcome.installed === true) {
        appendHostUpdateLog({ event: 'host-updated', version: outcome.latest, application: outcome.result && outcome.result.application, mode });
        hostAutoState = { latest: outcome.latest, available: false, lastCheckAt: checkedAt, lastError: null };
      } else if (outcome.result && outcome.result.ok !== true) {
        appendHostUpdateLog({ event: 'host-update-failed', version: outcome.latest || null, error: outcome.result.error || outcome.result.application || 'failed', mode });
        hostAutoState = { latest: outcome.latest || null, available: true, lastCheckAt: checkedAt, lastError: 'unknown' };
      } else if (outcome.available === true && autoInstall === false) {
        appendHostUpdateLog({ event: 'host-update-available', version: outcome.latest, mode });
        hostAutoState = { latest: outcome.latest, available: true, lastCheckAt: checkedAt, lastError: null };
      } else {
        hostAutoState = { latest: outcome.latest || null, available: false, lastCheckAt: checkedAt, lastError: null };
      }
      writeHostAutoStatus(outcome, mode);
      return outcome;
    }).catch((error) => {
      appendHostUpdateLog({ event: 'host-update-failed', version: null, error: error && error.message ? error.message : String(error), mode });
      hostAutoState = { latest: null, available: false, lastCheckAt: checkedAt, lastError: 'unknown' };
      writeHostAutoStatus({ handled: true, installed: false, available: false, failed: true, reason: 'request-failed' }, mode);
      return { handled: true, installed: false, available: false, failed: true };
    });
  }

  if (SELF_UPDATE_ENABLED) {
    selfUpdater = createSelfUpdater({
      packageDir: PACKAGE_DIR,
      dataDir: DATA_DIR,
      runningVersion: RUNNING_VERSION,
      autoInstallAllowed: () => {
        // 异步写盘前再检查一次：用户已切到官方、打开过设置页、或 profile 由 pnpm 管理时，绝不抢写。
        const current = selfUpdater ? selfUpdater.getState() : null;
        if (current && current.updateSource === 'official') return false;
        if (updatePageVisited) return false;
        if (profileSpecIsPackageManagedRegistry()) return false;
        return true;
      },
      log: (message) => { try { console.warn('[dsh-gitgit] ' + message); } catch (error) { /* 日志失败无害 */ } },
    });
    selfUpdater.loadState();
    const SELF_UPDATE_INTERVAL_MS = selfUpdateIntervalMs(process.env);
    const scheduleSelfUpdate = () => {
      let disposed = false;
      let timer = null;
      const arm = (delay) => {
        if (disposed) return;
        timer = setTimeout(tick, delay);
        if (timer && typeof timer.unref === 'function') timer.unref();
      };
      const tick = () => {
        if (disposed) return;
        let failedCheck = false;
        const before = selfUpdater.getState();
        const requestedSource = before.updateSource === 'official' ? 'official' : 'self';
        // 显式选择官方更新：本插件不再自动检查/写盘；定时器保持存活，切回 self 时立即唤醒。
        if (requestedSource === 'official') {
          if (SELF_UPDATE_INTERVAL_MS > 0) arm(SELF_UPDATE_INTERVAL_MS);
          return;
        }
        const selfCycle = () => selfUpdater.run().then((state) => { if (state && state.latest === null) failedCheck = true; });
        detectHostUpdateRoute().then((route) => {
          if (disposed) return null;
          if (route && route.backend === 'host') {
            // 固定 commit 的 Git 安装：宿主没有版本列表；本插件只读提示，不抢写。
            if (route.strategy !== 'registry') return null;
            return runHostAutoUpdateCycle(route, { autoInstall: !updatePageVisited }).then((result) => {
              if (!result || result.failed === true) failedCheck = true;
              else if (result.listed && result.listed.status !== 'listed') failedCheck = true;
              else if (result.result && result.result.ok !== true) failedCheck = true;
            });
          }
          if (route && route.backend === 'none') return null;
          // registry 依赖即使宿主 API 暂时不可用也不能直接改文件：短重试等宿主恢复。
          if (profileSpecIsPackageManagedRegistry()) { failedCheck = true; return null; }
          // GitHub 分支 / 旧宿主 / 无 profile 声明：本插件的自更新引擎兜底（受 install-owner 闸门约束）。
          return selfCycle();
        }).catch(() => { failedCheck = true; }).then(() => {
          if (disposed) return;
          if (SELF_UPDATE_INTERVAL_MS <= 0) return;
          arm(failedCheck ? Math.min(SELF_UPDATE_DEFAULT_RETRY_MS, SELF_UPDATE_INTERVAL_MS) : SELF_UPDATE_INTERVAL_MS);
        });
      };
      const wake = (delay) => {
        if (disposed) return;
        if (timer) clearTimeout(timer);
        timer = null;
        arm(delay === undefined ? 1000 : delay);
      };
      wakeUpdateScheduler = wake;
      arm(selfUpdateDelayMs(process.env));
      return () => {
        disposed = true;
        if (timer) clearTimeout(timer);
        if (wakeUpdateScheduler === wake) wakeUpdateScheduler = null;
      };
    };
    if (typeof ctx.effect === 'function') ctx.effect(scheduleSelfUpdate, 'dsh-gitgit: self update');
    else scheduleSelfUpdate();
  }

  function selfUpdateState() {
    if (selfUpdater) return selfUpdater.getState();
    const current = packageVersion();
    return {
      autoUpdate: false, updateSource: 'self', pendingVersion: null, holdVersion: null, updatedAt: null, lastError: null, lastCheckAt: null,
      runningVersion: RUNNING_VERSION, diskVersion: current, updated: false, disabled: true, lastErrorKind: null,
      installOwner: { owner: 'unknown', reason: null, spec: null, selfUpdateAllowed: true },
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
    const route = await detectHostUpdateRoute();
    const managedByHost = !!(route && route.backend === 'host');
    const hostRegistry = managedByHost && route.strategy === 'registry';
    const hostManagedGit = managedByHost && route.strategy === 'git';
    const state = selfUpdateState();
    // 更新来源双通道：self = 本插件自动更新（默认）；official = DSH 官方插件页手动更新。
    const requestedSource = state.updateSource === 'official' ? 'official' : 'self';
    const updateSource = requestedSource === 'official' && managedByHost ? 'official' : 'self';
    const officialActive = updateSource === 'official';
    // 宿主可管的 registry 安装：默认来源由本插件调度 DSH 官方 updateBundle，界面只读展示。
    const hostAuto = hostRegistry && !officialActive;
    const hostState = hostAuto ? hostAutoState : null;
    const registrySpec = profileSpecIsPackageManagedRegistry();
    // registry spec 但宿主探测暂时失败：不回退到自写文件，等待宿主更新接口恢复。
    const registryProbePending = !managedByHost && registrySpec;
    const latest = hostAuto
      ? (hostState && typeof hostState.latest === 'string' ? hostState.latest : null)
      : (!officialActive && !hostManagedGit && selfUpdater ? await latestVersion() : null);
    const disk = state.diskVersion || packageVersion();
    const running = state.runningVersion || RUNNING_VERSION;
    const lastCheckAt = hostAuto ? (hostState && hostState.lastCheckAt || null) : state.lastCheckAt;
    const lastError = hostAuto ? (hostState && hostState.lastError || null) : state.lastError;
    const lastErrorKind = hostAuto ? lastError : state.lastErrorKind;
    const available = hostAuto
      ? !!(hostState && hostState.available === true && latest !== null)
      : (!!latest && compareSemver(latest, disk) > 0);
    const delta = compareSemver(disk, running);
    return Object.assign({}, state, {
      runningVersion: running,
      diskVersion: disk,
      latest,
      managedByHost,
      officialAvailable: managedByHost,
      hostAuto,
      hostManagedGit,
      hostAutoUpdate: hostState,
      routeBackend: route ? route.backend : null,
      registryProbePending,
      updateSource,
      updateSourceRequested: requestedSource,
      rollbackSupported: !officialActive && !hostAuto && !hostManagedGit,
      disabled: state.disabled === true || (route ? route.backend === 'none' : false),
      lastCheckAt,
      lastError,
      lastErrorKind,
      available,
      pendingRestart: delta !== 0,
      restartDirection: delta > 0 ? 'update' : (delta < 0 ? 'rollback' : null),
      restartKind: classifyRestart({ diskVersion: disk, runningVersion: running, holdVersion: state.holdVersion }),
    });
  }

  const ROUTE_PREFIX = '/_dsh/dsh-gitgit';
  const ROUTES = {
    getUpdateState: async () => updateStatePayload(),
    checkUpdate: async () => {
      const before = await updateStatePayload();
      if (before.updateSource === 'self' && selfUpdater) {
        if (before.hostAuto === true) {
          const route = await detectHostUpdateRoute();
          if (route && route.backend === 'host' && route.strategy === 'registry') {
            await runHostAutoUpdateCycle(route, { autoInstall: false });
          }
        } else if (before.hostManagedGit !== true && before.routeBackend !== 'none' && before.registryProbePending !== true) {
          const state = await selfUpdater.run({ mode: 'check', manual: true });
          if (state && typeof state.latest === 'string') {
            latestCache.value = state.latest;
            latestCache.expiresAt = Date.now() + LATEST_TTL_MS;
          }
        }
      }
      return updateStatePayload();
    },
    enterUpdatePage: async () => {
      updatePageVisited = true;
      return { deferredUntilRestart: true };
    },
    installUpdate: async (args) => {
      const before = await updateStatePayload();
      if (before.updateSource === 'self' && selfUpdater) {
        if (before.hostAuto === true) {
          // registry 安装的手动安装也只走宿主 updateBundle，保证 profile/lock 同步。
          const route = await detectHostUpdateRoute();
          if (route && route.backend === 'host' && route.strategy === 'registry') {
            await runHostAutoUpdateCycle(route, { autoInstall: true });
          }
        } else if (before.hostManagedGit !== true && before.routeBackend !== 'none' && before.registryProbePending !== true) {
          const force = !!(args && typeof args === 'object' && args.force === true);
          const state = await selfUpdater.run({ mode: 'install', manual: true, force });
          if (state && typeof state.latest === 'string') {
            latestCache.value = state.latest;
            latestCache.expiresAt = Date.now() + LATEST_TTL_MS;
          }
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
    setUpdateSource: async (args) => {
      if (selfUpdater) {
        const requested = args && args.source === 'official' ? 'official' : 'self';
        // 官方更新只在宿主确实能管当前安装时接受；GitHub 分支 / 旧宿主选择 official 会保持 self。
        const allowed = requested === 'official' ? await detectHostManagedUpdate() : true;
        const stored = selfUpdater.setUpdateSource(allowed ? requested : 'self');
        if (stored && stored.updateSource === 'self') {
          // 用户显式切回本插件自动：解除本次启动的页面暂缓，并立刻唤醒调度器。
          updatePageVisited = false;
          if (wakeUpdateScheduler) wakeUpdateScheduler(1200);
        }
      }
      return updateStatePayload();
    },
    rollbackUpdate: async () => {
      const before = await updateStatePayload();
      const hostOwned = before.updateSource === 'official' || before.hostAuto === true || before.hostManagedGit === true;
      const result = hostOwned
        ? { restored: false, reason: before.updateSource === 'official' ? 'official-managed' : 'host-managed' }
        : (selfUpdater ? selfUpdater.rollback() : { restored: false, reason: 'disabled' });
      return Object.assign({}, await updateStatePayload(), { rollback: result });
    },
  };
  const POST_ONLY = new Set(['checkUpdate', 'enterUpdatePage', 'installUpdate', 'setUpdateAuto', 'setUpdateSource', 'rollbackUpdate']);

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
