import SwiftUI

enum GG {
    static let canvas = Color(light: Color(hex: 0xF6F8FA), dark: Color(hex: 0x010409))
    static let card = Color(light: .white, dark: Color(hex: 0x161B22))
    static let card2 = Color(light: Color(hex: 0xEAEEF2), dark: Color(hex: 0x21262D))
    static let text = Color(light: Color(hex: 0x1F2328), dark: Color(hex: 0xF0F6FC))
    static let muted = Color(light: Color(hex: 0x59636E), dark: Color(hex: 0x9198A1))
    static let accent = Color(light: Color(hex: 0x0969DA), dark: Color(hex: 0x2F81F7))
    static let star = Color(light: Color(hex: 0x9A6700), dark: Color(hex: 0xE3B341))
    static let danger = Color(light: Color(hex: 0xCF222E), dark: Color(hex: 0xF85149))
    static let brandStart = Color(hex: 0x0265FF)
    static let brandMid = Color(hex: 0x2B1ED7)
    static let brandEnd = Color(hex: 0x9144CE)

    static var brandGradient: LinearGradient {
        LinearGradient(colors: [brandStart, brandMid, brandEnd], startPoint: .topLeading, endPoint: .bottomTrailing)
    }
}

extension Color {
    init(hex: UInt32, alpha: Double = 1) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255,
            opacity: alpha
        )
    }

    init(light: Color, dark: Color) {
        self.init(uiColor: UIColor { traits in
            traits.userInterfaceStyle == .dark ? UIColor(dark) : UIColor(light)
        })
    }
}

struct Wordmark: View {
    var size: CGFloat = 26
    var body: some View {
        Text("gitgit")
            .font(.system(size: size, weight: .heavy, design: .serif))
            .tracking(-0.6)
            .foregroundStyle(GG.text)
            .accessibilityAddTraits(.isHeader)
    }
}

enum Formatters {
    static func compact(_ n: Int?) -> String {
        guard let n else { return "—" }
        if n >= 1_000_000 { return String(format: n >= 10_000_000 ? "%.0fM" : "%.1fM", Double(n) / 1_000_000) }
        if n >= 10_000 { return String(format: "%.1f万", Double(n) / 10_000) }
        if n >= 1_000 { return String(format: "%.1fk", Double(n) / 1_000) }
        return "\(n)"
    }

    static func relative(_ iso: String?) -> String {
        guard let iso, let date = ISO8601DateFormatter.gg.date(from: iso) ?? ISO8601DateFormatter.ggFrac.date(from: iso) else {
            return ""
        }
        let sec = Int(Date().timeIntervalSince(date))
        if sec < 3600 { return "刚刚更新" }
        if sec < 86400 { return "\(sec / 3600) 小时前" }
        if sec < 86400 * 30 { return "\(sec / 86400) 天前" }
        let f = DateFormatter()
        f.locale = Locale(identifier: "zh_CN")
        f.dateFormat = "M月d日"
        return f.string(from: date)
    }
}

extension ISO8601DateFormatter {
    static let gg: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime]
        return f
    }()
    static let ggFrac: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f
    }()
}

func languageColor(_ name: String?) -> Color {
    switch (name ?? "").lowercased() {
    case "swift": return Color(hex: 0xF05138)
    case "python": return Color(hex: 0x3572A5)
    case "typescript": return Color(hex: 0x3178C6)
    case "javascript": return Color(hex: 0xF1E05A)
    case "rust": return Color(hex: 0xDEA584)
    case "go": return Color(hex: 0x00ADD8)
    case "java": return Color(hex: 0xB07219)
    case "kotlin": return Color(hex: 0xA97BFF)
    case "c++", "cpp": return Color(hex: 0xF34B7D)
    case "c": return Color(hex: 0x555555)
    default: return GG.brandMid
    }
}
