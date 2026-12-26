// dsh-gitgit — thin adapter over the shared dsh-plugin-update-kit engine.
//
// 只保留 gitgit 自己的策略：包名、npm registry、可替换文件白名单、旧环境变量名。
// 通用能力（semver、下载/解包上限、依赖变更拒绝、进程锁、崩溃恢复、宿主优先路由）全部在
// update-kit.js 中维护，其他 DSH 插件可直接复用同一个模块。
import { PACKAGE_NAME, UPDATE_REGISTRY_ORIGIN, compareSemver, parseSemver } from './version.js'
import * as kit from './update-kit.js'

export { PACKAGE_NAME, compareSemver, parseSemver }

export const SELF_UPDATE_DEFAULT_DELAY_MS = kit.SELF_UPDATE_DEFAULT_DELAY_MS
export const SELF_UPDATE_JITTER_MS = kit.SELF_UPDATE_JITTER_MS
export const SELF_UPDATE_MAX_DELAY_MS = kit.SELF_UPDATE_MAX_DELAY_MS
export const SELF_UPDATE_DEFAULT_INTERVAL_MS = kit.SELF_UPDATE_DEFAULT_INTERVAL_MS
export const SELF_UPDATE_INTERVAL_JITTER_MS = kit.SELF_UPDATE_INTERVAL_JITTER_MS
export const SELF_UPDATE_DEFAULT_RETRY_MS = kit.SELF_UPDATE_DEFAULT_RETRY_MS
export const UPDATE_ERROR_KINDS = kit.UPDATE_ERROR_KINDS
export const resolveDshUpdateRoute = kit.resolveDshUpdateRoute
export const listDshVersions = kit.listDshVersions
export const installDshUpdate = kit.installDshUpdate
export const autoUpdateThroughDshHost = kit.autoUpdateThroughDshHost
export const describeInstallOwner = kit.describeInstallOwner
export const readDependencySpec = kit.readDependencySpec
export const describeUpdateError = kit.describeUpdateError
export const classifyRestart = kit.classifyRestart
export const parseTar = kit.parseTar
export const extractPackageFiles = kit.extractPackageFiles
export const resolveSafePath = kit.resolveSafePath

// 首次自动检查/安装的等待时间（保留 gitgit 自己的环境变量名）。
export function selfUpdateDelayMs(env, random) {
  return kit.selfUpdateDelayMs(env, random, { envVar: 'DSH_GITGIT_SELF_UPDATE_DELAY_MS' })
}

// 长期运行时的复查间隔；0 = 只启动检查一次。
export function selfUpdateIntervalMs(env, random) {
  return kit.selfUpdateIntervalMs(env, random, { envVar: 'DSH_GITGIT_SELF_UPDATE_INTERVAL_MS' })
}

// 只允许替换 package.json files 声明的分发内容；新增分发文件必须同步这里。
const PAYLOAD_ROOTS = ['lib/', 'locale/', 'docs/']
const PAYLOAD_FILES = ['index.js', 'client.js', 'package.json', 'cordis.patch.yml', 'LICENSE', 'README.md', 'README.zh-CN.md', 'icon.svg']

export function isAllowedPayloadPath(relative) {
  if (typeof relative !== 'string' || relative.length === 0) return false
  return PAYLOAD_FILES.includes(relative) || PAYLOAD_ROOTS.some((root) => relative.startsWith(root))
}

export function verifyPayload(files, options) {
  return kit.verifyPayload(files, Object.assign({ packageName: PACKAGE_NAME, allowPath: isAllowedPayloadPath }, options))
}

export function applyPayload(files, context) {
  const options = context || {}
  return kit.applyPayload(files, Object.assign({}, options, { allowPath: options.allowPath || isAllowedPayloadPath }))
}

export function rollbackPayload(context) {
  const options = context || {}
  return kit.rollbackPayload(Object.assign({}, options, { allowPath: options.allowPath || isAllowedPayloadPath }))
}

export function createSelfUpdater(options) {
  const opts = options || {}
  return kit.createSelfUpdater(Object.assign({
    packageName: PACKAGE_NAME,
    registry: UPDATE_REGISTRY_ORIGIN,
    allowPath: isAllowedPayloadPath,
    requireDshBundle: 'preserve',
  }, opts))
}
