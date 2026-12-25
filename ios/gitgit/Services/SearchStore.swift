import Foundation
import Observation

@MainActor
@Observable
final class SearchStore {
    enum Phase: Equatable {
        case idle
        case loading
        case results
        case empty
        case failed(String)
    }

    var query: String = ""
    private(set) var phase: Phase = .idle
    private(set) var items: [Repo] = []
    private(set) var totalCount = 0
    private(set) var incomplete = false
    private(set) var searchedQuery = ""

    private let api: APIClient
    private var task: Task<Void, Never>?
    /// 每次 submit/retry/clear 都会推进代际；迟到的旧响应/旧失败不能覆盖新状态。
    private var requestGeneration = 0

    init(api: APIClient) {
        self.api = api
    }

    var trimmedQuery: String {
        query.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    func submit() {
        let q = trimmedQuery
        // 空白/超长分支也必须先取消在途请求并推进代际，否则旧响应会覆盖新状态，
        // searchedQuery 也会残留上次的词导致 retry 用旧词。
        cancelActive()
        if q.isEmpty {
            searchedQuery = ""
            items = []
            totalCount = 0
            incomplete = false
            phase = .idle
            return
        }
        if q.count > 120 {
            searchedQuery = q
            items = []
            totalCount = 0
            incomplete = false
            phase = .failed("搜索词太长了，请精简到 120 个字符以内。")
            return
        }
        searchedQuery = q
        items = []
        totalCount = 0
        incomplete = false
        phase = .loading
        let token = requestGeneration
        task = Task { [weak self] in
            await self?.run(q, token: token)
        }
    }

    /// 重试始终按当前输入重新提交并校验，不复用旧请求或旧搜索词。
    func retry() {
        submit()
    }

    func clear() {
        cancelActive()
        query = ""
        searchedQuery = ""
        items = []
        totalCount = 0
        incomplete = false
        phase = .idle
    }

    private func cancelActive() {
        task?.cancel()
        task = nil
        requestGeneration += 1
    }

    private func run(_ q: String, token: Int) async {
        guard !q.isEmpty else { return }
        do {
            let response = try await api.searchRepositories(query: q)
            guard !Task.isCancelled, isCurrent(token) else { return }
            items = response.items
            totalCount = response.totalCount
            incomplete = response.incompleteResults ?? false
            phase = response.items.isEmpty ? .empty : .results
        } catch is CancellationError {
            return
        } catch let error as APIError {
            guard !Task.isCancelled, isCurrent(token) else { return }
            phase = .failed(error.message)
        } catch {
            guard !Task.isCancelled, isCurrent(token) else { return }
            phase = .failed("搜索失败，请稍后重试。")
        }
    }

    private func isCurrent(_ token: Int) -> Bool {
        token == requestGeneration
    }
}
