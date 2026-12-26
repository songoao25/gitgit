import SwiftUI

enum GGTheme {
    static func bg(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(hex: 0x0D1117) : Color(hex: 0xF6F8FA)
    }
    static func bgDeep(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(hex: 0x010409) : Color.white
    }
    static func card(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(hex: 0x161B22) : Color.white
    }
    static func card2(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(hex: 0x21262D) : Color(hex: 0xEAEEF2)
    }
    static func text(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(hex: 0xF0F6FC) : Color(hex: 0x1F2328)
    }
    static func muted(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(hex: 0x9198A1) : Color(hex: 0x59636E)
    }
    static func accent(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(hex: 0x2F81F7) : Color(hex: 0x0969DA)
    }
    static func star(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(hex: 0xE3B341) : Color(hex: 0x9A6700)
    }
    static func danger(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(hex: 0xF85149) : Color(hex: 0xCF222E)
    }
    static func border(_ scheme: ColorScheme) -> Color {
        scheme == .dark ? Color.white.opacity(0.12) : Color.black.opacity(0.12)
    }
    static let brandGradient = LinearGradient(
        colors: [Color(hex: 0x0265FF), Color(hex: 0x2B1ED7), Color(hex: 0x9144CE)],
        startPoint: .topLeading,
        endPoint: .bottomTrailing
    )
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
}

struct GGBackground: ViewModifier {
    @Environment(\.colorScheme) private var scheme
    func body(content: Content) -> some View {
        content.background(GGTheme.bg(scheme).ignoresSafeArea())
    }
}

extension View {
    func ggBackground() -> some View { modifier(GGBackground()) }

    func ggGlass(cornerRadius: CGFloat = 22) -> some View {
        glassEffect(.regular.interactive(), in: .rect(cornerRadius: cornerRadius))
    }

    func ggGlassCapsule() -> some View {
        glassEffect(.regular.interactive(), in: Capsule())
    }

    func ggMinimizeNavigationBar() -> some View {
        modifier(GGMinimizeNavigationBar())
    }
}

private struct GGMinimizeNavigationBar: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 27.0, *) {
            content.toolbarMinimizationBehavior(.onScrollDown, for: .navigationBar)
        } else {
            content
        }
    }
}
