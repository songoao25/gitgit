import Foundation
import XCTest
@testable import gitgit

/// 离线可重放夹具：snapshot 10 含 A/B，delta 11(base 10) 新增 C，以及迟到/重复/断网/错基线。
enum FeedV1Fixtures {
    static let generatedAt = "2026-12-25T19:00:00Z"
    static let checkedAt = "2026-12-25T19:00:01Z"

    static func itemJSON(id: Int, fullName: String, stars: Int = 100) -> String {
        let parts = fullName.split(separator: "/", maxSplits: 1).map(String.init)
        let owner = parts.first ?? ""
        let name = parts.last ?? fullName
        return """
        {"id":\(id),"full_name":"\(fullName)","name":"\(name)","owner":"\(owner)","description":"fixture \(name)","stars":\(stars),"forks":1,"language":"Swift","topics":["swift"],"channels":["recommend"],"hook":"fixture hook"}
        """
    }

    static let itemA = itemJSON(id: 101, fullName: "fixture/a", stars: 10)
    static let itemB = itemJSON(id: 102, fullName: "fixture/b", stars: 20)
    static let itemC = itemJSON(id: 103, fullName: "fixture/c", stars: 30)
    static let itemD = itemJSON(id: 104, fullName: "fixture/d", stars: 40)

    static func snapshot(
        revision: Int,
        items: [String],
        generatedAt: String = generatedAt,
        stale: Bool = false
    ) -> String {
        """
        {"schema":1,"revision":\(revision),"base_revision":null,"generated_at":"\(generatedAt)","checked_at":"\(checkedAt)","stale":\(stale),"items":[\(items.joined(separator: ","))],"removed_ids":[]}
        """
    }

    static func delta(
        revision: Int,
        base: Int,
        items: [String],
        removed: [String] = [],
        generatedAt: String = generatedAt
    ) -> String {
        """
        {"schema":1,"revision":\(revision),"base_revision":\(base),"generated_at":"\(generatedAt)","checked_at":"\(checkedAt)","stale":false,"items":[\(items.joined(separator: ","))],"removed_ids":[\(removed.joined(separator: ","))]}
        """
    }

    static func repos(_ itemJSONs: [String]) -> [Repo] {
        let data = Data(("[" + itemJSONs.joined(separator: ",") + "]").utf8)
        return (try? JSONDecoder().decode([Repo].self, from: data)) ?? []
    }

    static func envelope(_ json: String) -> FeedV1Envelope {
        guard case .success(let env) = FeedV1.validate(Data(json.utf8)) else {
            fatalError("invalid fixture envelope: \(json)")
        }
        return env
    }
}

/// 测试用内存公开缓存；记录写入/清理次数，便于断言缓存只含公开快照。
final class InMemoryFeedV1Cache: FeedV1Cache, @unchecked Sendable {
    private let lock = NSLock()
    private var stored: Data?
    private(set) var writes = 0
    private(set) var clears = 0

    init(data: Data? = nil) {
        self.stored = data
    }

    var data: Data? {
        lock.lock()
        defer { lock.unlock() }
        return stored
    }

    func read() -> Data? { data }

    func write(_ data: Data) {
        lock.lock()
        stored = data
        writes += 1
        lock.unlock()
    }

    func clear() {
        lock.lock()
        stored = nil
        clears += 1
        lock.unlock()
    }
}

/// 手动调度器：测试完全控制定时器触发时机与延迟断言，不依赖真实时间。
@MainActor
final class ManualFeedV1Scheduler: FeedV1Scheduler {
    final class Entry: FeedV1Timer {
        let delay: TimeInterval
        let action: @MainActor () async -> Void
        var cancelled = false
        var ran = false

        init(delay: TimeInterval, action: @escaping @MainActor () async -> Void) {
            self.delay = delay
            self.action = action
        }

        func cancel() {
            cancelled = true
        }
    }

    private(set) var entries: [Entry] = []

    var pendingDelays: [TimeInterval] {
        entries.filter { !$0.cancelled && !$0.ran }.map(\.delay)
    }

    var allDelays: [TimeInterval] {
        entries.map(\.delay)
    }

    func schedule(after seconds: TimeInterval, _ action: @escaping @MainActor () async -> Void) -> any FeedV1Timer {
        let entry = Entry(delay: seconds, action: action)
        entries.append(entry)
        return entry
    }

    @discardableResult
    func runNext() async -> Bool {
        guard let entry = entries.first(where: { !$0.cancelled && !$0.ran }) else { return false }
        entry.ran = true
        await entry.action()
        return true
    }
}

/// 按调用顺序返回预设响应；请求本身由 MockTransport 记录。
final class SequencedFeedResponder: @unchecked Sendable {
    private let lock = NSLock()
    private var responses: [MockResponse]

    init(_ responses: [MockResponse]) {
        self.responses = responses
    }

    func next() -> MockResponse {
        lock.lock()
        defer { lock.unlock() }
        guard !responses.isEmpty else {
            return .json(#"{"error":"unexpected extra request"}"#, status: 500)
        }
        return responses.removeFirst()
    }
}

/// 可手动推进的时钟。
@MainActor
final class ManualFeedClock {
    var now: Date

    init(_ now: Date = Date(timeIntervalSince1970: 1_798_228_800)) {
        self.now = now
    }

    func advance(_ seconds: TimeInterval) {
        now = now.addingTimeInterval(seconds)
    }
}
