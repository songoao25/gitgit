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

    init(api: APIClient = APIClient()) {
        self.api = api
    }

    var trimmedQuery: String {
        query.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    func submit() {
        let q = trimmedQuery
        guard !q.isEmpty else {
            phase = .idle
            items = []
            searchedQuery = ""
            return
        }
        if q.count > 120 {
            phase = .failed("搜索词太长了，请精简到 120 个字符以内。")
            return
        }
        task?.cancel()
        searchedQuery = q
        items = []
        totalCount = 0
        incomplete = false
        phase = .loading
        task = Task { [weak self] in
            await self?.run(q)
        }
    }

    func retry() {
        let q = searchedQuery
        guard !q.isEmpty else { return }
        task?.cancel()
        phase = .loading
        task = Task { [weak self] in
            await self?.run(q)
        }
    }

    func clear() {
        task?.cancel()
        query = ""
        searchedQuery = ""
        items = []
        totalCount = 0
        incomplete = false
        phase = .idle
    }

    private func run(_ q: String) async {
        guard !q.isEmpty else { return }
        do {
            let response = try await api.searchRepositories(query: q)
            guard !Task.isCancelled else { return }
            items = response.items
            totalCount = response.totalCount
            incomplete = response.incompleteResults ?? false
            phase = response.items.isEmpty ? .empty : .results
        } catch is CancellationError {
            return
        } catch let error as APIError {
            guard !Task.isCancelled else { return }
            phase = .failed(error.message)
        } catch {
            guard !Task.isCancelled else { return }
            phase = .failed("搜索失败，请稍后重试。")
        }
    }
}
