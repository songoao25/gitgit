import Foundation

/// Feed v1 公开读端点策略：主源固定为配置 origin；备用源只接受显式白名单 origin，
/// 未列入白名单的候选在初始化时直接丢弃。所有请求都不带 Cookie/Authorization，
/// 因此切换公开读源不会移动、读取或改写任何登录凭据。
struct FeedV1ReadPolicy: Sendable, Equatable {
    let primaryBaseURL: URL
    let primaryOrigin: Origin
    let fallbackBaseURLs: [URL]
    let allowedFallbackOrigins: Set<Origin>

    init(
        primaryBaseURL: URL,
        fallbackBaseURLs: [URL] = [],
        allowedFallbackOrigins: Set<Origin> = []
    ) {
        let primary = Origin(url: primaryBaseURL)
            ?? Origin(url: URL(string: "https://invalid.gitgit.test")!)!
        self.primaryBaseURL = primaryBaseURL
        self.primaryOrigin = primary
        self.allowedFallbackOrigins = allowedFallbackOrigins
        self.fallbackBaseURLs = fallbackBaseURLs.filter { url in
            guard let origin = Origin(url: url), origin != primary, allowedFallbackOrigins.contains(origin) else {
                return false
            }
            return true
        }
    }

    /// 按顺序尝试的公开读候选：主源 + 白名单备用（最多一个真正尝试，见 repository）。
    var candidateBaseURLs: [URL] {
        [primaryBaseURL] + fallbackBaseURLs
    }

    var allowedOrigins: Set<Origin> {
        Set([primaryOrigin] + fallbackBaseURLs.compactMap(Origin.init(url:)))
    }
}

/// 可注入的定时器/调度器，便于在离线测试里精确驱动前台轮询、重连补拉和后台停止。
@MainActor
protocol FeedV1Timer: AnyObject {
    func cancel()
}

@MainActor
protocol FeedV1Scheduler: AnyObject {
    func schedule(after seconds: TimeInterval, _ action: @escaping @MainActor () async -> Void) -> any FeedV1Timer
}

@MainActor
final class TaskFeedV1Scheduler: FeedV1Scheduler {
    private final class Handle: FeedV1Timer {
        let task: Task<Void, Never>

        init(_ task: Task<Void, Never>) {
            self.task = task
        }

        func cancel() {
            task.cancel()
        }
    }

    func schedule(after seconds: TimeInterval, _ action: @escaping @MainActor () async -> Void) -> any FeedV1Timer {
        let task = Task { @MainActor in
            if seconds > 0 {
                do {
                    try await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000))
                } catch {
                    return
                }
            }
            guard !Task.isCancelled else { return }
            await action()
        }
        return Handle(task)
    }
}

/// Feed v1 公开快照缓存协议。缓存只允许出现公开字段，绝不放 cookie/token/账号信息。
protocol FeedV1Cache: AnyObject {
    func read() -> Data?
    func write(_ data: Data)
    func clear()
}

final class FeedV1DiskCache: FeedV1Cache {
    let url: URL

    init(url: URL) {
        self.url = url
    }

    func read() -> Data? {
        try? Data(contentsOf: url)
    }

    func write(_ data: Data) {
        let directory = url.deletingLastPathComponent()
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        try? data.write(to: url, options: .atomic)
    }

    func clear() {
        try? FileManager.default.removeItem(at: url)
    }
}

struct FeedV1Options: Sendable, Equatable {
    var pollInterval: TimeInterval = FeedV1.pollInterval
    var initialDelay: TimeInterval = FeedV1.initialDelay
    var minGap: TimeInterval = FeedV1.minGap
    var catchUpDelay: TimeInterval = FeedV1.catchUpDelay
    var requestTimeout: TimeInterval = FeedV1.requestTimeout
    var backoff: [TimeInterval] = FeedV1.backoff
    var jitter: Double = FeedV1.jitter
}

struct FeedV1CheckResult: Sendable, Equatable {
    let ok: Bool
    let unavailable: Bool
    let ignored: Bool
    let revision: Int
    let newItems: [Repo]
    let items: [Repo]
    let stale: Bool
    let generatedAt: String?
    let checkedAt: String?
    let changed: Bool
    let error: FeedV1Error?

    static func failure(_ error: FeedV1Error, state: FeedV1State) -> FeedV1CheckResult {
        FeedV1CheckResult(
            ok: false, unavailable: error.isUnavailable, ignored: false,
            revision: state.revision, newItems: [], items: state.items,
            stale: state.stale, generatedAt: state.generatedAt,
            checkedAt: state.checkedAt, changed: false, error: error
        )
    }
}

/// iOS Feed v1 增量仓库（SwiftUI 的数据层）。
///
/// - `seed 先绘`：初始化即持有启动种子（打包 seed 或旧 feed.json 缓存），首帧直接可用；
///   若存在校验通过的 v1 本地公开快照，`boot()` 再用它热启动并从 `?since=` 续拉。
/// - `前台条件拉取 / 重连补拉 / 后台停止`：只在可见且在线时轮询；进入后台或断网
///   立即取消待执行定时器；回前台/重连在最小间隔后立刻补拉一次。
/// - `以服务端 revision 合并未读卡、保留当前卡`：新条目进入 `unreadItems`，
///   已有卡顺序不变，`currentCardID` 保持用户正在看的卡；失败/坏包保留健康快照。
/// - `公开读失败切换只在白名单内、不移动凭据`：请求不带 Cookie/Authorization；
///   备用源必须显式列入 `allowedFallbackOrigins`，未列入的候选不会发出请求。
/// - 404 标记 `isSupported = false`，调用方（FeedStore）可回退旧 `/feed.json` 链，
///   不依赖服务端先部署 v1。
@MainActor
final class FeedRepository {
    private(set) var state: FeedV1State
    private(set) var items: [Repo]
    private(set) var unreadItems: [Repo] = []
    private(set) var currentCardID: String?
    private(set) var lastError: FeedV1Error?
    private(set) var errorMessage: String?
    private(set) var isChecking = false
    private(set) var isSupported = true
    private(set) var isStarted = false
    private(set) var isStopped = false
    private(set) var isForeground = true
    private(set) var isOnline = true
    private(set) var lastCheckAt: Date?
    private(set) var lastUpdatedAt: Date?
    private(set) var failures = 0
    private(set) var readPolicy: FeedV1ReadPolicy

    var onNewItems: (@MainActor ([Repo]) -> Void)?
    var onStateChange: (@MainActor () -> Void)?

    private let transport: any HTTPTransport
    private let cache: (any FeedV1Cache)?
    private let scheduler: any FeedV1Scheduler
    private let now: @MainActor () -> Date
    private let random: @MainActor () -> Double
    let options: FeedV1Options
    private var timer: (any FeedV1Timer)?
    private var inflight: Task<FeedV1CheckResult, Never>?

    init(
        configuration: AppConfiguration,
        transport: any HTTPTransport,
        cache: (any FeedV1Cache)? = nil,
        seedItems: [Repo] = [],
        fallbackBaseURLs: [URL] = [],
        allowedFallbackOrigins: Set<Origin> = [],
        scheduler: (any FeedV1Scheduler)? = nil,
        now: @escaping @MainActor () -> Date = { Date() },
        random: @escaping @MainActor () -> Double = { Double.random(in: -1...1) },
        options: FeedV1Options = FeedV1Options()
    ) {
        self.transport = transport
        self.cache = cache ?? FeedV1DiskCache(url: configuration.feedV1CacheURL)
        self.readPolicy = FeedV1ReadPolicy(
            primaryBaseURL: configuration.baseURL,
            fallbackBaseURLs: fallbackBaseURLs,
            allowedFallbackOrigins: allowedFallbackOrigins
        )
        self.scheduler = scheduler ?? TaskFeedV1Scheduler()
        self.now = now
        self.random = random
        self.options = options
        let seedState = FeedV1State(
            revision: 0,
            items: seedItems,
            generatedAt: nil,
            checkedAt: nil,
            stale: true,
            healthy: false
        )
        self.state = seedState
        self.items = seedItems
        self.currentCardID = seedItems.first.map(FeedV1.id(of:))
    }

    var isForegroundPolling: Bool {
        isStarted && !isStopped && isForeground && isOnline
    }

    var currentCardIndex: Int? {
        guard let currentCardID else { return nil }
        return items.firstIndex { FeedV1.id(of: $0) == currentCardID }
    }

    // MARK: - Boot / cache / seed

    /// 读取公开缓存（若校验通过），否则保留启动种子。不自动拉取，便于调用方决定
    /// 先渲染 seed 再触发首拉 / 生命周期注册。
    @discardableResult
    func boot() -> [Repo] {
        if let data = cache?.read(), let cached = FeedV1.parseCache(data) {
            state = cached
            items = cached.items
            lastUpdatedAt = FeedContract.parseGeneratedAt(cached.generatedAt)
            if currentCardID == nil || !items.contains(where: { FeedV1.id(of: $0) == currentCardID }) {
                currentCardID = items.first.map(FeedV1.id(of:))
            }
            onStateChange?()
        }
        return items
    }

    func focusCard(_ id: String?) {
        currentCardID = id
        onStateChange?()
    }

    func markAllRead() {
        guard !unreadItems.isEmpty else { return }
        unreadItems.removeAll()
        onStateChange?()
    }

    // MARK: - Lifecycle

    /// 开始前台定时轮询；若之前已检查过则从下一次正常间隔续排，不重复首拉。
    func start() {
        guard !isStarted, !isStopped else { return }
        isStarted = true
        guard isForeground, isOnline else { return }
        let delay = lastCheckAt == nil ? options.initialDelay : nextDelay()
        schedule(after: delay)
    }

    /// 永久停止轮询（离开场景/测试清理）。已发出的单次请求可自然收尾。
    func stop() {
        isStarted = false
        isStopped = true
        cancelTimer()
    }

    func setForeground(_ foreground: Bool) {
        guard foreground != isForeground else { return }
        isForeground = foreground
        guard isStarted, !isStopped else { return }
        if !foreground || !isOnline {
            cancelTimer()
            return
        }
        catchUpOrSchedule()
    }

    func setOnline(_ online: Bool) {
        guard online != isOnline else { return }
        isOnline = online
        guard isStarted, !isStopped else { return }
        if !online || !isForeground {
            cancelTimer()
            return
        }
        catchUpOrSchedule()
    }

    private func catchUpOrSchedule() {
        if let lastCheckAt, now().timeIntervalSince(lastCheckAt) < options.minGap {
            schedule(after: nextDelay())
        } else {
            schedule(after: options.catchUpDelay)
        }
    }

    private func schedule(after delay: TimeInterval) {
        guard isStarted, !isStopped, isForeground, isOnline else { return }
        cancelTimer()
        timer = scheduler.schedule(after: max(0, delay)) { [weak self] in
            await self?.tick()
        }
    }

    private func cancelTimer() {
        timer?.cancel()
        timer = nil
    }

    private func tick() async {
        timer = nil
        guard isStarted, !isStopped, isForeground, isOnline else { return }
        _ = await check(manual: false)
        guard isStarted, !isStopped, isForeground, isOnline else { return }
        schedule(after: nextDelay())
    }

    // MARK: - Check / refresh

    /// 单次检查（自动轮询/手动重试共用；并发触发合并为一次在途请求）。
    func check(manual: Bool = false) async -> FeedV1CheckResult {
        if let inflight {
            return await inflight.value
        }
        let deliver = !manual
        let task = Task { @MainActor [weak self] in
            guard let self else {
                return FeedV1CheckResult.failure(.cancelled, state: FeedV1State())
            }
            return await self.runCheck(manual: manual, deliver: deliver)
        }
        inflight = task
        let result = await task.value
        inflight = nil
        return result
    }

    /// 用户手动刷新/下拉重试：不触发 `onNewItems` 自动投递，但仍合并状态、记入未读。
    func refreshNow() async -> FeedV1CheckResult {
        await check(manual: true)
    }

    func nextDelay() -> TimeInterval {
        let factor = 1 + random() * options.jitter
        if failures > 0 {
            let index = min(max(failures - 1, 0), options.backoff.count - 1)
            return max(0, (options.backoff[index] * factor).rounded())
        }
        if !isSupported {
            return max(0, (FeedV1.unsupportedPoll * factor).rounded())
        }
        let base = state.stale ? min(options.pollInterval, 15) : options.pollInterval
        return max(0, (base * factor).rounded())
    }

    private func runCheck(manual: Bool, deliver: Bool) async -> FeedV1CheckResult {
        if !isSupported, !manual {
            return .failure(.unavailable(status: 404), state: state)
        }
        isChecking = true
        defer { isChecking = false }
        do {
            let since = state.revision > 0 ? state.revision : nil
            var envelope = try await fetchEnvelope(since: since)
            if envelope.baseRevision != nil, state.revision == 0 || envelope.baseRevision != state.revision {
                envelope = try await fetchEnvelope(since: nil)
            }
            var applied = FeedV1.apply(state: state, envelope: envelope)
            if applied.needSnapshot {
                envelope = try await fetchEnvelope(since: nil)
                applied = FeedV1.apply(state: state, envelope: envelope)
            }
            if applied.needSnapshot { throw FeedV1Error.badPayload }
            lastCheckAt = now()

            if applied.ignored {
                lastError = nil
                errorMessage = nil
                onStateChange?()
                return FeedV1CheckResult(
                    ok: true, unavailable: false, ignored: true,
                    revision: state.revision, newItems: [], items: state.items,
                    stale: envelope.stale, generatedAt: state.generatedAt,
                    checkedAt: state.checkedAt, changed: false, error: nil
                )
            }

            let nextState = FeedV1State(
                revision: applied.revision,
                items: applied.items,
                generatedAt: envelope.generatedAt,
                checkedAt: envelope.checkedAt,
                stale: envelope.stale,
                healthy: true
            )
            state = nextState
            items = nextState.items
            lastUpdatedAt = FeedContract.parseGeneratedAt(envelope.generatedAt)
            if currentCardID == nil || !items.contains(where: { FeedV1.id(of: $0) == currentCardID }) {
                currentCardID = items.first.map(FeedV1.id(of:))
            }
            failures = 0
            lastError = nil
            errorMessage = nil
            isSupported = true
            if let snapshot = FeedV1.encodeSnapshot(nextState) {
                cache?.write(snapshot)
            }
            if !applied.newItems.isEmpty {
                appendUnread(applied.newItems)
                if deliver { onNewItems?(applied.newItems) }
            }
            onStateChange?()
            return FeedV1CheckResult(
                ok: true, unavailable: false, ignored: false,
                revision: state.revision, newItems: applied.newItems, items: state.items,
                stale: envelope.stale, generatedAt: envelope.generatedAt,
                checkedAt: envelope.checkedAt, changed: applied.changed, error: nil
            )
        } catch let error as FeedV1Error {
            return recordFailure(error)
        } catch is CancellationError {
            return recordFailure(.cancelled)
        } catch {
            return recordFailure(.offline)
        }
    }

    private func appendUnread(_ newItems: [Repo]) {
        var known = Set(unreadItems.map(FeedV1.id(of:)))
        for item in newItems {
            let key = FeedV1.id(of: item)
            guard known.insert(key).inserted else { continue }
            unreadItems.append(item)
        }
    }

    private func recordFailure(_ error: FeedV1Error) -> FeedV1CheckResult {
        failures += 1
        if case .unavailable(let status) = error, status == 404 {
            isSupported = false
        }
        lastError = error
        errorMessage = error.message
        onStateChange?()
        return .failure(error, state: state)
    }

    // MARK: - Transport

    private func fetchEnvelope(since: Int?) async throws -> FeedV1Envelope {
        let candidates = readPolicy.candidateBaseURLs
        let startedAt = now()
        var lastError: FeedV1Error = .offline
        for (index, base) in candidates.enumerated() {
            // 只在总超时预算内尝试一个备用，避免在坏网络里堆叠请求。
            if index > 0, now().timeIntervalSince(startedAt) >= options.requestTimeout { break }
            do {
                return try await fetchOne(base: base, since: since)
            } catch let error as FeedV1Error {
                lastError = error
                if !canTryFallback(after: error) { throw error }
            } catch is CancellationError {
                throw FeedV1Error.cancelled
            } catch {
                lastError = .offline
            }
        }
        throw lastError
    }

    private func canTryFallback(after error: FeedV1Error) -> Bool {
        switch error {
        case .offline, .timeout, .badPayload, .malformed, .crossOrigin, .unavailable:
            return true
        case .http(let status):
            return status >= 500
        case .rateLimited, .cancelled:
            return false
        }
    }

    private func fetchOne(base: URL, since: Int?) async throws -> FeedV1Envelope {
        let url = APIURL.feedV1URL(base: base, since: since)
        guard let origin = Origin(url: url), readPolicy.allowedOrigins.contains(origin) else {
            throw FeedV1Error.crossOrigin
        }
        var request = APIClient.request(url: url)
        request.timeoutInterval = options.requestTimeout
        request.cachePolicy = .reloadIgnoringLocalCacheData
        // 公开读绝不携带登录凭据；即使 CookieJar 里有会话，也不会被读走或带到备用源。
        request.setValue(nil, forHTTPHeaderField: "Cookie")
        request.setValue(nil, forHTTPHeaderField: "Authorization")

        let data: Data
        let http: HTTPURLResponse
        do {
            (data, http) = try await transport.send(request)
        } catch is CancellationError {
            throw FeedV1Error.cancelled
        } catch let error as URLError {
            switch error.code {
            case .timedOut:
                throw FeedV1Error.timeout
            case .cancelled:
                throw FeedV1Error.cancelled
            default:
                throw FeedV1Error.offline
            }
        } catch {
            throw FeedV1Error.offline
        }

        if let responseURL = http.url, let responseOrigin = Origin(url: responseURL),
           !readPolicy.allowedOrigins.contains(responseOrigin) {
            throw FeedV1Error.crossOrigin
        }
        switch http.statusCode {
        case 200..<300:
            switch FeedV1.validate(data) {
            case .success(let envelope):
                return envelope
            case .failure(let error):
                throw error
            }
        case 404:
            throw FeedV1Error.unavailable(status: 404)
        case 503:
            throw FeedV1Error.unavailable(status: 503)
        case 429:
            let retryAfter = RetryPolicy.parseRetryAfter(http.value(forHTTPHeaderField: "Retry-After"))
            throw FeedV1Error.rateLimited(retryAfter: retryAfter)
        default:
            throw FeedV1Error.http(status: http.statusCode)
        }
    }
}
