import SwiftUI
import UIKit

/// 颜色取自站点的设计令牌（site/styles.css 的 --bg / --text / --accent 等），
/// 明暗两套用动态 UIColor 承载。
enum GGColor {
    static let background = dynamic(light: 0xF6F8FA, dark: 0x010409)
    static let surface = dynamic(light: 0xFFFFFF, dark: 0x0D1117)
    static let chipBackground = dynamic(light: 0xEEF1F4, dark: 0x161B22)
    static let border = dynamic(light: 0xD0D7DE, dark: 0x30363D)
    static let text = dynamic(light: 0x1F2328, dark: 0xE6EDF3)
    static let muted = dynamic(light: 0x59636E, dark: 0x7D8590)
    static let accent = dynamic(light: 0x0969DA, dark: 0x2F81F7)
    static let danger = dynamic(light: 0xCF222E, dark: 0xF85149)

    private static func dynamic(light: UInt32, dark: UInt32) -> Color {
        Color(uiColor: UIColor { traits in
            UIColor(hex: traits.userInterfaceStyle == .light ? light : dark)
        })
    }
}

extension Color {
    init(hex: UInt32) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255,
            opacity: 1
        )
    }
}

extension UIColor {
    convenience init(hex: UInt32) {
        self.init(
            red: CGFloat((hex >> 16) & 0xFF) / 255,
            green: CGFloat((hex >> 8) & 0xFF) / 255,
            blue: CGFloat(hex & 0xFF) / 255,
            alpha: 1
        )
    }
}

/// 语言小圆点颜色，常见语言用 GitHub 的配色，其余用 muted。
enum LanguagePalette {
    static func color(for language: String?) -> Color {
        guard let language else { return GGColor.muted }
        switch language.lowercased() {
        case "swift": return Color(hex: 0xF05138)
        case "typescript": return Color(hex: 0x3178C6)
        case "javascript": return Color(hex: 0xF1E05A)
        case "python": return Color(hex: 0x3572A5)
        case "rust": return Color(hex: 0xDEA584)
        case "go": return Color(hex: 0x00ADD8)
        case "java": return Color(hex: 0xB07219)
        case "kotlin": return Color(hex: 0xA97BFF)
        case "c": return Color(hex: 0x555555)
        case "c++": return Color(hex: 0xF34B7D)
        case "c#": return Color(hex: 0x178600)
        case "ruby": return Color(hex: 0x701516)
        case "php": return Color(hex: 0x4F5D95)
        case "html": return Color(hex: 0xE34C26)
        case "css": return Color(hex: 0x563D7C)
        case "shell": return Color(hex: 0x89E051)
        case "dart": return Color(hex: 0x00B4AB)
        case "vue": return Color(hex: 0x41B883)
        case "svelte": return Color(hex: 0xFF3E00)
        case "jupyter notebook": return Color(hex: 0xDA5B0B)
        case "zig": return Color(hex: 0xECDE53)
        case "lua": return Color(hex: 0x000080)
        case "scala": return Color(hex: 0xDC322F)
        case "haskell": return Color(hex: 0x5E5086)
        case "elixir": return Color(hex: 0x6E4A7E)
        case "clojure": return Color(hex: 0xDB5855)
        case "objective-c": return Color(hex: 0x438EFF)
        case "dockerfile": return Color(hex: 0x384D54)
        default: return GGColor.muted
        }
    }
}
