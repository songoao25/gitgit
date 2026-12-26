import Foundation
import Observation

/// 首页信息流的状态。
///
/// 首屏先用当前配置命名空间下“通过契约校验”的本地快照（上次成功的 feed.json 缓存
/// 或打包 seed，取可信较新者）立刻渲染，再并行拉 /feed.json 和 /api/fresh。
/// 所有候选都先过 `FeedContract`（结构/大小/时间边界/品质硬下限）；坏池、截断池、
/// 未来时间、临时网络失败都不能替换最后一份好数据，也不写缓存、不改真实更新时间。
/// `/api/fresh` 只是增量补充：单独失败静默，且同名校验后仍以可信主源条目为准。
@MainActor
@Observable
final class FeedStore {
    enum Source: Equatable {
        case none
        case cache
        case seed
        case live
    }

    private(set) var items: [Repo] = []
    private(set) var isRefreshing = false
    private(set) var errorMessage: String?
    private(set) var source: Source = .none
    private(set) var lastUpdatedAt: Date?
    /// Feed v1 增量合入但尚未查看的新卡（保持当前卡不动）。
    private(set) var unreadItems: [Repo] = []
    private(set) var currentCardID: String?
    private(set) var feedRevision = 0
    private(set) var isAutoUpdating = false

    private let api: APIClient
    private let cacheURL: URL
    private let seedURL: URL?
    private let now: @Sendable () -> Date
    private let feedV1Scheduler: (any FeedV1Scheduler)?
    private let feedV1Options: FeedV1Options
    private var didStart = false
    /// 当前展示的主源快照时间（cache / seed / 上次成功的 pool），用于拒绝回退快照。
    private var adoptedGeneratedAt: Date?
    private var refreshGeneration = 0
    private var repository: FeedRepository?
    /// 服务端尚未部署 /api/feed/v1（404）时回退旧 /feed.json + /api/fresh 链。
    private var legacyFallback = false

    typealias RawResult = Result<Data, APIError>

    init(
        api: APIClient,
        seedURL: URL? = Bundle.main.url(forResource: "seed-feed", withExtension: "json"),
        now: @escaping @Sendable () -> Date = { Date() },
        feedV1Scheduler: (any FeedV1Scheduler)? = nil,
        feedV1Options: FeedV1Options = FeedV1Options()
    ) {
        self.api = api
        self.cacheURL = api.configuration.feedCacheURL
        self.seedURL = seedURL
        self.now = now
        self.feedV1Scheduler = feedV1Scheduler
        self.feedV1Options = feedV1Options
    }

    /// 第一次出现时调用；后续 tab 切换重复调用也不会重复拉。
    ///
    /// 先用本地 seed / 旧缓存首绘，再试 Feed v1：
    /// - v1 可用：按服务端 revision 合入并开启前台定时轮询；
    /// - v1 返回 404（服务端尚未部署）：透明回退旧 `/feed.json` + `/api/fresh` 链。
    func start() async {
        guard !didStart else { return }
        didStart = true
        loadSnapshot()
        let repo = makeRepository()
        repository = repo
        let hydrated = repo.boot()
        if repo.state.healthy {
            syncFromRepository()
        } else if !hydrated.isEmpty {
            items = hydrated
        }
        let result = await repo.check()
        if result.ok {
            legacyFallback = false
            syncFromRepository()
            repo.start()
            isAutoUpdating = true
        } else if repo.isSupported {
            // v1 端点存在但本次失败（如弱网）：仍用旧链拿首屏数据，并保留 v1 后续恢复机会。
            await refreshLegacy()
            repo.start()
            isAutoUpdating = true
        } else {
            legacyFallback = true
            isAutoUpdating = false
            await refreshLegacy()
        }
        if Task.isCancelled { didStart = false }
    }

    /// 手动刷新/重试：v1 模式下走 `?since=` 增量；旧链模式下行为不变。
    func refresh() async {
        if let repository, !legacyFallback {
            let result = await refreshV1(repository)
            if !result.ok, !repository.isSupported {
                legacyFallback = true
                await refreshLegacy()
            }
            return
        }
        await refreshLegacy()
    }

    /// 前台/后台切换（由 SwiftUI scenePhase 驱动）；后台立即停止轮询。
    func setForeground(_ foreground: Bool) {
        repository?.setForeground(foreground)
        isAutoUpdating = foreground && repository?.isForegroundPolling == true
    }

    /// 网络恢复/断开（由网络监视器驱动）；重连后在前台立即补拉一次。
    func setOnline(_ online: Bool) {
        repository?.setOnline(online)
        isAutoUpdating = repository?.isForegroundPolling == true
    }

    func stopAutoUpdate() {
        repository?.stop()
        isAutoUpdating = false
    }

    func focusCard(_ cardID: String?) {
        repository?.focusCard(cardID)
        currentCardID = repository?.currentCardID
    }

    private func makeRepository() -> FeedRepository {
        let repo = FeedRepository(
            configuration: api.configuration,
            transport: api.transport,
            cache: FeedV1DiskCache(url: api.configuration.feedV1CacheURL),
            seedItems: items,
            scheduler: feedV1Scheduler,
            now: { [now] in now() },
            options: feedV1Options
        )
        repo.onStateChange = { [weak self] in
            self?.syncFromRepository()
        }
        repo.onNewItems = { [weak self] _ in
            self?.syncFromRepository()
        }
        return repo
    }

    private func refreshV1(_ repo: FeedRepository) async -> FeedV1CheckResult {
        guard !isRefreshing else {
            return FeedV1CheckResult.failure(.cancelled, state: repo.state)
        }
        isRefreshing = true
        refreshGeneration += 1
        let result = await repo.refreshNow()
        isRefreshing = false
        syncFromRepository()
        return result
    }

    private func syncFromRepository() {
        guard let repo = repository else { return }
        if repo.state.healthy, !repo.items.isEmpty {
            items = repo.items
            if let updated = repo.lastUpdatedAt { lastUpdatedAt = updated }
            if repo.lastError == nil, repo.lastCheckAt != nil {
                source = .live
                adoptedGeneratedAt = repo.lastUpdatedAt ?? adoptedGeneratedAt
            } else if source != .live {
                source = .cache
            }
        }
        unreadItems = repo.unreadItems
        currentCardID = repo.currentCardID
        feedRevision = repo.state.revision
        if !legacyFallback {
            errorMessage = repo.errorMessage
        }
    }

    /// 旧链刷新：两条请求并行；主源无效/截断/未来时间/回退/失败时保留已有内容与真实
    /// 更新时间并露出可重试错误。fresh 单独失败或结构非法静默忽略。
    private func refreshLegacy() async {
        guard !isRefreshing else { return }
        isRefreshing = true
        defer { isRefreshing = false }
        refreshGeneration += 1
        let token = refreshGeneration

        async let poolRequest = fetchPoolRaw()
        async let freshRequest = fetchFreshRaw()
        let (poolResult, freshResult) = await (poolRequest, freshRequest)
        guard !Task.isCancelled, token == refreshGeneration else { return }

        let currentNow = now()
        let validatedFresh: ValidatedFeed?
        if case .success(let freshData) = freshResult,
           case .success(let fresh) = FeedContract.validateFresh(freshData, now: currentNow) {
            validatedFresh = fresh
        } else {
            validatedFresh = nil
        }

        switch validate(poolResult, now: currentNow) {
        case .accepted(let payload, let generatedAt):
            // fresh 只是比主源更新的增量；比主源旧就丢弃，避免旧增量污染新池。
            let freshItems: [Repo]
            if let validatedFresh, validatedFresh.generatedAt >= generatedAt {
                freshItems = validatedFresh.envelope.items
            } else {
                freshItems = []
            }
            let combined = FeedStore.merge(fresh: freshItems, base: payload.envelope.items)
            items = combined
            source = .live
            errorMessage = nil
            adoptedGeneratedAt = generatedAt
            lastUpdatedAt = generatedAt
            saveCache(payload.raw)
            return
        case .rejected(let message):
            // 主源失败/坏数据/未来时间/旧快照：保留已有数据与真实更新时间，不写缓存，
            // 只把时间上不旧的合法 /api/fresh 当作增量补充（不更新主源时间戳）。
            let adopted = adoptedGeneratedAt ?? .distantPast
            let freshItems: [Repo]
            if let validatedFresh, validatedFresh.generatedAt >= adopted {
                freshItems = validatedFresh.envelope.items
            } else {
                freshItems = []
            }
            let combined = FeedStore.merge(fresh: freshItems, base: items)
            if !combined.isEmpty { items = combined }
            errorMessage = message
        }
    }

    // MARK: - Validation

    private struct AcceptedPool {
        let envelope: FeedEnvelope
        let raw: Data
    }

    private enum PoolValidation {
        case accepted(AcceptedPool, Date)
        case rejected(String)
    }

    private func validate(_ result: RawResult, now: Date) -> PoolValidation {
        switch result {
        case .failure(let error):
            return .rejected(error.message)
        case .success(let raw):
            switch FeedContract.validatePool(raw, now: now) {
            case .failure(let error):
                return .rejected(error.message)
            case .success(let validated):
                if let adoptedGeneratedAt, validated.generatedAt < adoptedGeneratedAt {
                    return .rejected("主源数据版本较旧，已保留当前较新内容，请稍后重试。")
                }
                return .accepted(
                    AcceptedPool(envelope: validated.envelope, raw: raw),
                    validated.generatedAt
                )
            }
        }
    }

    // MARK: - Snapshot

    private func loadSnapshot() {
        let cache = readSnapshot(at: cacheURL, kind: .cache)
        let seed = seedURL.flatMap { readSnapshot(at: $0, kind: .seed) }

        // 缓存与打包 seed 都先过各自契约，再择可信较新的 generated_at；
        // 时间相同优先字段更完整的 cache。旧/坏 cache 不能压住新 seed。
        let chosen: (snapshot: ValidatedFeed, source: Source)?
        if let cache, let seed {
            chosen = seed.generatedAt > cache.generatedAt
                ? (seed, .seed)
                : (cache, .cache)
        } else if let cache {
            chosen = (cache, .cache)
        } else if let seed {
            chosen = (seed, .seed)
        } else {
            chosen = nil
        }

        guard let chosen else { return }
        items = chosen.snapshot.envelope.items
        source = chosen.source
        adoptedGeneratedAt = chosen.snapshot.generatedAt
        lastUpdatedAt = chosen.snapshot.generatedAt
    }

    private enum SnapshotKind {
        case cache
        case seed
    }

    /// cache 按完整主池契约校验；seed 是打包的瘦身快照，按 legacy seed 口径校验。
    /// 未来时间/畸形/空/截断快照都返回 nil，由另一份可信快照兜底。
    private func readSnapshot(at url: URL, kind: SnapshotKind) -> ValidatedFeed? {
        guard let data = try? Data(contentsOf: url) else { return nil }
        let result: Result<ValidatedFeed, FeedContractError>
        switch kind {
        case .cache:
            result = FeedContract.validatePool(data, now: now())
        case .seed:
            result = FeedContract.validateSeed(data, now: now())
        }
        guard case .success(let validated) = result else { return nil }
        return validated
    }

    private func saveCache(_ data: Data) {
        let directory = cacheURL.deletingLastPathComponent()
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        try? data.write(to: cacheURL, options: .atomic)
    }

    // MARK: - Fetching

    private func fetchPoolRaw() async -> RawResult {
        do {
            let payload = try await api.feedPool()
            return .success(payload.raw)
        } catch is CancellationError {
            return .failure(.network)
        } catch let error as APIError {
            return .failure(error)
        } catch {
            return .failure(.network)
        }
    }

    private func fetchFreshRaw() async -> RawResult {
        do {
            return .success(try await api.freshFeedRaw())
        } catch is CancellationError {
            return .failure(.network)
        } catch let error as APIError {
            return .failure(error)
        } catch {
            return .failure(.network)
        }
    }

    /// 合并增量与可信主源：主源（base）优先；fresh 只补充 base 里不存在的新名字，
    /// 同名校验后仍保留 base 条目（不再出现 fresh 直接覆盖同名 pool/seed 的问题）。
    /// 去重键与服务端一致使用小写 full_name。
    static func merge(fresh: [Repo], base: [Repo]) -> [Repo] {
        let baseKeys = Set(base.map { $0.fullName.lowercased() })
        var seenFresh = Set<String>()
        var result: [Repo] = []
        result.reserveCapacity(fresh.count + base.count)
        for repo in fresh {
            let key = repo.fullName.lowercased()
            guard !baseKeys.contains(key), seenFresh.insert(key).inserted else { continue }
            result.append(repo)
        }
        var seenBase = Set<String>()
        for repo in base where seenBase.insert(repo.fullName.lowercased()).inserted {
            result.append(repo)
        }
        return result
    }

    /// 解析 feed / seed / cache 的 `generated_at`（支持带/不带小数秒的 ISO8601）。
    static func parseGeneratedAt(_ raw: String?) -> Date? {
        FeedContract.parseGeneratedAt(raw)
    }
}
