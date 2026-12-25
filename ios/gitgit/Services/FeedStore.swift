import Foundation
import Observation

/// 首页信息流的状态。
///
/// 首屏先用本地快照（上次成功的 feed.json 缓存，或打包进 App 的 seed）立刻渲染，
/// 再并行拉 /feed.json 和 /api/fresh，避免首屏空白。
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

    typealias PoolResult = Result<(envelope: FeedEnvelope, raw: Data), APIError>
    typealias FreshResult = Result<FeedEnvelope, APIError>

    init(api: APIClient = APIClient(), cacheURL: URL? = nil, seedURL: URL? = nil) {
        self.api = api
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        self.cacheURL = cacheURL ?? base.appending(path: "feed-cache.json")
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

    /// 下拉刷新。两条请求并行，任何一条失败都不清空已有内容。
    func refresh() async {
        guard !isRefreshing else { return }
        isRefreshing = true
        defer { isRefreshing = false }

        async let poolRequest = fetchPool()
        async let freshRequest = fetchFresh()
        let (poolResult, freshResult) = await (poolRequest, freshRequest)
        guard !Task.isCancelled else { return }

        var poolItems: [Repo] = []
        var poolFailure: String?
        switch poolResult {
        case .success(let payload):
            poolItems = payload.envelope.items
            if !poolItems.isEmpty { saveCache(payload.raw) }
        case .failure(let error):
            poolFailure = error.message
        }

        var freshItems: [Repo] = []
        if case .success(let envelope) = freshResult {
            freshItems = envelope.items
        }

        let base = poolItems.isEmpty ? items : poolItems
        let combined = FeedStore.merge(fresh: freshItems, base: base)

        if let poolFailure {
            // /feed.json 是主数据源：失败时保留已有内容（seed / 缓存 / 上次成功），
            // 但必须露出可重试错误，不能把旧内容当成刷新成功。
            // /api/fresh 只是分钟级增量补充，它单独失败不打扰用户。
            if !combined.isEmpty { items = combined }
            errorMessage = poolFailure
        } else if !combined.isEmpty {
            items = combined
            errorMessage = nil
            if !poolItems.isEmpty { source = .live }
            lastUpdatedAt = Date()
        } else {
            errorMessage = "暂时没有内容，请稍后重试。"
        }
    }

    // MARK: - Snapshot

    private func loadSnapshot() {
        let decoder = JSONDecoder()
        if let data = try? Data(contentsOf: cacheURL),
           let envelope = try? decoder.decode(FeedEnvelope.self, from: data),
           !envelope.items.isEmpty {
            items = envelope.items
            source = .cache
            return
        }
        if let url = seedURL ?? Bundle.main.url(forResource: "seed-feed", withExtension: "json"),
           let data = try? Data(contentsOf: url),
           let envelope = try? decoder.decode(FeedEnvelope.self, from: data),
           !envelope.items.isEmpty {
            items = envelope.items
            source = .seed
        }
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
        } catch let error as APIError {
            return .failure(error)
        } catch {
            return .failure(.network)
        }
    }

    private func fetchFresh() async -> FreshResult {
        do {
            return .success(try await api.freshFeed())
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
}
