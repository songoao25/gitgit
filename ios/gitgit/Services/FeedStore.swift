import Foundation
import Observation

/// 首页信息流的状态。
///
/// 首屏先用当前配置命名空间下的本地快照（上次成功的 feed.json 缓存，或打包进 App
/// 的 seed）立刻渲染，再并行拉 /feed.json 和 /api/fresh，避免首屏空白。
/// 主源 `/feed.json` 只有在「HTTP 成功 + 可解码 + items 非空 + generated_at 可解析
/// 且不早于当前快照」时才算刷新成功；否则保留旧内容与真实更新时间并露出可重试错误。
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

    private let api: APIClient
    private let cacheURL: URL
    private let seedURL: URL?
    private var didStart = false
    /// 当前展示的主源快照时间（cache / seed / 上次成功的 pool），用于拒绝回退快照。
    private var adoptedGeneratedAt: Date?
    private var refreshGeneration = 0

    typealias PoolResult = Result<(envelope: FeedEnvelope, raw: Data), APIError>
    typealias FreshResult = Result<FeedEnvelope, APIError>

    init(
        api: APIClient,
        seedURL: URL? = Bundle.main.url(forResource: "seed-feed", withExtension: "json")
    ) {
        self.api = api
        self.cacheURL = api.configuration.feedCacheURL
        self.seedURL = seedURL
    }

    /// 第一次出现时调用；后续 tab 切换重复调用也不会重复拉。
    func start() async {
        guard !didStart else { return }
        didStart = true
        loadSnapshot()
        await refresh()
        if Task.isCancelled { didStart = false }
    }

    /// 下拉刷新。两条请求并行；主源无效/回退/失败时保留已有内容并露出可重试错误。
    func refresh() async {
        guard !isRefreshing else { return }
        isRefreshing = true
        defer { isRefreshing = false }
        refreshGeneration += 1
        let token = refreshGeneration

        async let poolRequest = fetchPool()
        async let freshRequest = fetchFresh()
        let (poolResult, freshResult) = await (poolRequest, freshRequest)
        guard !Task.isCancelled, token == refreshGeneration else { return }

        var freshItems: [Repo] = []
        if case .success(let envelope) = freshResult {
            freshItems = envelope.items
        }

        switch validate(poolResult) {
        case .accepted(let payload, let generatedAt):
            let combined = FeedStore.merge(fresh: freshItems, base: payload.envelope.items)
            items = combined
            source = .live
            errorMessage = nil
            adoptedGeneratedAt = generatedAt
            lastUpdatedAt = generatedAt
            saveCache(payload.raw)
            return
        case .rejected(let message):
            // 主源失败/空/坏数据/旧快照：保留已有数据与真实更新时间，不写缓存，
            // 只把 /api/fresh 当作增量补充（合并展示但不更新主源时间戳）。
            let combined = FeedStore.merge(fresh: freshItems, base: items)
            if !combined.isEmpty { items = combined }
            errorMessage = message
        }
    }

    // MARK: - Validation

    private enum PoolValidation {
        case accepted((envelope: FeedEnvelope, raw: Data), Date)
        case rejected(String)
    }

    private func validate(_ result: PoolResult) -> PoolValidation {
        switch result {
        case .failure(let error):
            return .rejected(error.message)
        case .success(let payload):
            guard !payload.envelope.items.isEmpty else {
                return .rejected("主源返回了空列表，已保留当前内容，请稍后重试。")
            }
            guard let generatedAt = FeedStore.parseGeneratedAt(payload.envelope.generatedAt) else {
                return .rejected("主源缺少有效的 generated_at，已保留当前内容，请稍后重试。")
            }
            if let adoptedGeneratedAt, generatedAt < adoptedGeneratedAt {
                return .rejected("主源数据版本较旧，已保留当前较新内容，请稍后重试。")
            }
            return .accepted(payload, generatedAt)
        }
    }

    // MARK: - Snapshot

    private func loadSnapshot() {
        if let snapshot = readSnapshot(at: cacheURL) {
            items = snapshot.envelope.items
            source = .cache
            adoptedGeneratedAt = snapshot.generatedAt
            lastUpdatedAt = snapshot.generatedAt
            return
        }
        if let url = seedURL, let snapshot = readSnapshot(at: url) {
            items = snapshot.envelope.items
            source = .seed
            adoptedGeneratedAt = snapshot.generatedAt
            lastUpdatedAt = snapshot.generatedAt
        }
    }

    /// 快照也必须是有效、非空且带可解析 generated_at 的数据；坏缓存直接忽略、回退 seed。
    private func readSnapshot(at url: URL) -> (envelope: FeedEnvelope, generatedAt: Date)? {
        guard let data = try? Data(contentsOf: url),
              let envelope = try? JSONDecoder().decode(FeedEnvelope.self, from: data),
              !envelope.items.isEmpty,
              let generatedAt = FeedStore.parseGeneratedAt(envelope.generatedAt)
        else { return nil }
        return (envelope, generatedAt)
    }

    private func saveCache(_ data: Data) {
        let directory = cacheURL.deletingLastPathComponent()
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        try? data.write(to: cacheURL, options: .atomic)
    }

    // MARK: - Fetching

    private func fetchPool() async -> PoolResult {
        do {
            return .success(try await api.feedPool())
        } catch is CancellationError {
            return .failure(.network)
        } catch let error as APIError {
            return .failure(error)
        } catch {
            return .failure(.network)
        }
    }

    private func fetchFresh() async -> FreshResult {
        do {
            return .success(try await api.freshFeed())
        } catch is CancellationError {
            return .failure(.network)
        } catch let error as APIError {
            return .failure(error)
        } catch {
            return .failure(.network)
        }
    }

    static func merge(fresh: [Repo], base: [Repo]) -> [Repo] {
        var seen = Set<String>()
        var result: [Repo] = []
        result.reserveCapacity(fresh.count + base.count)
        for repo in fresh + base where seen.insert(repo.fullName).inserted {
            result.append(repo)
        }
        return result
    }

    /// 解析 feed / seed / cache 的 `generated_at`（支持带/不带小数秒的 ISO8601）。
    static func parseGeneratedAt(_ raw: String?) -> Date? {
        guard let raw else { return nil }
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let date = formatter.date(from: trimmed) { return date }
        formatter.formatOptions = [.withInternetDateTime]
        return formatter.date(from: trimmed)
    }
}
