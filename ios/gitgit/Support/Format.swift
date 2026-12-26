import Foundation

enum GGFormat {
    /// 1234 -> "1.2k"；510459 -> "51.0万" 修掉后缀 .0。
    static func compactCount(_ value: Int) -> String {
        if value >= 10_000 {
            return shortDecimal(Double(value) / 10_000) + "万"
        }
        if value >= 1_000 {
            return shortDecimal(Double(value) / 1_000) + "k"
        }
        return "\(value)"
    }

    private static func shortDecimal(_ value: Double) -> String {
        let text = String(format: "%.1f", locale: Locale(identifier: "en_US_POSIX"), value)
        return text.hasSuffix(".0") ? String(text.dropLast(2)) : text
    }

    /// 信息流更新时间（本机时区）：让用户与 QA 看到「保留的内容」对应哪次成功更新。
    static func updatedAt(_ date: Date?) -> String {
        guard let date else { return "尚未更新" }
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "zh_CN")
        formatter.dateFormat = "MM-dd HH:mm"
        return formatter.string(from: date)
    }
}
