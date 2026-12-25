import Foundation
import Observation

/// 仓库详情页的加载状态。
///
/// 详情刷新失败（包括 /api/gh 的 429）绝不能清掉已经显示的列表数据；429 优先
/// 遵守服务端 `Retry-After` / `retry_after`，缺失时按指数退避自动重试，退避期间
/// 禁用立即重试，冷却结束后恢复正常可重试。
@MainActor
@Observable
final class RepoDetailStore {
    let original: Repo
    private(set) var repo: Repo
    private(set) var isLoading = false
    private(set) var errorMessage: String?
    private(set) var retryAvailableAt: Date?
    private(set) var retryDelay: TimeInterval?
    private(set) var consecutiveRateLimits = 0

    private let api: APIClient
    private let autoRetry: Bool
    private let maxAutoRetries: Int
    private let sleep: @Sendable (Duration) async throws -> Void
    private let now: @Sendable () -> Date
    private var loadInFlight = false
    private var cooldownTask: Task<Void, Never>?

    init(
        repo: Repo,
        api: APIClient,
        autoRetry: Bool = true,
        maxAutoRetries: Int = 2,
        sleep: @escaping @Sendable (Duration) async throws -> Void = { try await Task.sleep(for: $0) },
        now: @escaping @Sendable () -> Date = { Date() }
    ) {
        self.original = repo
        self.repo = repo
        self.api = api
        self.autoRetry = autoRetry
        self.maxAutoRetries = max(0, maxAutoRetries)
        self.sleep = sleep
        self.now = now
    }

    /// 退避冷却中或正在加载时禁用重试按钮，避免把 429 打成重试风暴。
    var isRetryBlocked: Bool {
        if isLoading { return true }
        if let retryAvailableAt, now() < retryAvailableAt { return true }
        return false
    }

    func load() async {
        guard !loadInFlight else { return }
        loadInFlight = true
        cooldownTask?.cancel()
        cooldownTask = nil
        defer { loadInFlight = false }

        var autoAttempt = 0
        while true {
            if Task.isCancelled { return }
            isLoading = true
            do {
                let fetched = try await api.repoDetail(fullName: original.fullName)
                isLoading = false
                guard !Task.isCancelled else { return }
                var merged = fetched
                // /repos/{owner}/{repo} 的 topics 是空数组（需要额外 preview media type），
                // 列表里的 topics 更全，空的时候保留已有的。
                if merged.topics.isEmpty {
                    merged.topics = repo.topics.isEmpty ? original.topics : repo.topics
                }
                repo = merged
                errorMessage = nil
                retryAvailableAt = nil
                retryDelay = nil
                consecutiveRateLimits = 0
                return
            } catch is CancellationError {
                isLoading = false
                return
            } catch let error as APIError {
                isLoading = false
                guard !Task.isCancelled else { return }
                if error.isRateLimited {
                    consecutiveRateLimits += 1
                    autoAttempt += 1
                    let delay = RetryPolicy.rateLimitDelay(
                        attempt: consecutiveRateLimits,
                        retryAfter: error.retryAfter
                    )
                    retryDelay = delay
                    retryAvailableAt = now().addingTimeInterval(delay)
                    let seconds = Int(ceil(delay))
                    errorMessage = "详情刷新失败：请求太频繁，请 \(seconds) 秒后再试。"
                    if autoRetry, autoAttempt <= maxAutoRetries {
                        do {
                            try await sleep(.seconds(delay))
                        } catch {
                            return
                        }
                        guard !Task.isCancelled else { return }
                        continue
                    }
                    scheduleCooldownClear(after: delay)
                    return
                }
                errorMessage = "详情刷新失败：\(error.message)"
                retryAvailableAt = nil
                retryDelay = nil
                return
            } catch {
                isLoading = false
                guard !Task.isCancelled else { return }
                errorMessage = "详情刷新失败：仓库详情没有加载成功，请稍后重试。"
                retryAvailableAt = nil
                retryDelay = nil
                return
            }
        }
    }

    /// 手动重试：冷却期内忽略；冷却结束才允许再次请求。
    func retry() async {
        guard !loadInFlight else { return }
        if let retryAvailableAt, now() < retryAvailableAt { return }
        cooldownTask?.cancel()
        cooldownTask = nil
        retryAvailableAt = nil
        await load()
    }

    func cancelPendingWork() {
        cooldownTask?.cancel()
        cooldownTask = nil
    }

    private func scheduleCooldownClear(after delay: TimeInterval) {
        cooldownTask?.cancel()
        cooldownTask = Task { [weak self] in
            guard let self else { return }
            do {
                try await self.sleep(.seconds(delay))
            } catch {
                return
            }
            guard !Task.isCancelled, self.loadInFlight == false else { return }
            self.retryAvailableAt = nil
        }
    }
}
