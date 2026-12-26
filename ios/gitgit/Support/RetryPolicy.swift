import Foundation

/// 服务端 429 契约：优先 `Retry-After` 头，其次响应体 `retry_after`；
/// 都没有时客户端按指数退避（2s、4s、8s…，上限 30s）。
enum RetryPolicy {
    static let maxServerRetryAfter: TimeInterval = 3600
    static let maxBackoff: TimeInterval = 30
    static let baseBackoff: TimeInterval = 2

    /// 解析 `Retry-After`：秒数或 HTTP-date；非法/缺失返回 nil。
    static func parseRetryAfter(_ raw: String?, now: Date = Date()) -> TimeInterval? {
        guard let raw else { return nil }
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }
        if trimmed.allSatisfy({ $0.isNumber }), let seconds = TimeInterval(trimmed) {
            return min(max(0, seconds), maxServerRetryAfter)
        }
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = TimeZone(secondsFromGMT: 0)
        for format in [
            "EEE, dd MMM yyyy HH:mm:ss zzz",
            "EEEE, dd-MMM-yy HH:mm:ss zzz",
            "EEE MMM d HH:mm:ss yyyy"
        ] {
            formatter.dateFormat = format
            if let date = formatter.date(from: trimmed) {
                return min(max(0, date.timeIntervalSince(now)), maxServerRetryAfter)
            }
        }
        return nil
    }

    /// 第 `attempt` 次被限流后应等待的秒数（attempt 从 1 开始）。
    static func rateLimitDelay(attempt: Int, retryAfter: TimeInterval?) -> TimeInterval {
        if let retryAfter, retryAfter.isFinite {
            if retryAfter <= 0 { return baseBackoff }
            return min(retryAfter, maxServerRetryAfter)
        }
        let exponent = max(0, min(attempt - 1, 8))
        let raw = baseBackoff * pow(2, Double(exponent))
        return min(maxBackoff, raw)
    }

    static func rateLimitedMessage(retryAfter: TimeInterval?) -> String {
        if let retryAfter, retryAfter.isFinite, retryAfter > 0 {
            let seconds = Int(ceil(retryAfter))
            return "请求太频繁，请 \(seconds) 秒后再试。"
        }
        return "请求太频繁，请稍后再试。"
    }
}
