import SwiftUI
import UIKit

struct ErrorStateView: View {
    let title: String
    let message: String
    let onRetry: () -> Void

    var body: some View {
        VStack(spacing: 12) {
            Image(systemName: "exclamationmark.triangle")
                .font(.system(size: 32))
                .foregroundStyle(GGColor.muted)
            Text(title)
                .font(.headline)
                .foregroundStyle(GGColor.text)
            Text(message)
                .font(.subheadline)
                .foregroundStyle(GGColor.muted)
                .multilineTextAlignment(.center)
            Button("重试", action: onRetry)
                .buttonStyle(.borderedProminent)
                .tint(GGColor.accent)
                .accessibilityIdentifier("error.retry")
        }
        .padding(24)
        .frame(maxWidth: 420)
        .accessibilityElement(children: .contain)
    }
}

struct InlineErrorBanner: View {
    let message: String
    var isRetryDisabled: Bool = false
    let onRetry: () -> Void

    var body: some View {
        HStack(alignment: .center, spacing: 8) {
            Image(systemName: "wifi.exclamationmark")
                .foregroundStyle(GGColor.muted)
            Text(message)
                .font(.footnote)
                .foregroundStyle(GGColor.text)
                .lineLimit(3)
            Spacer(minLength: 4)
            Button("重试", action: onRetry)
                .font(.footnote.weight(.semibold))
                .buttonStyle(.borderless)
                .disabled(isRetryDisabled)
        }
        .padding(10)
        .ggCard(cornerRadius: 10)
    }
}

struct AvatarView: View {
    @Environment(\.gitgitConfiguration) private var configuration
    let url: URL?
    let name: String
    var size: CGFloat = 32

    /// 独立头像网络通道只在生产构建、且地址通过 GitHub 头像域名校验时启用；
    /// 非生产/校验失败/加载失败一律显示首字母占位，不产生生产流量。
    private var remoteURL: URL? {
        ExternalLinkPolicy.avatarURL(for: url, configuration: configuration)
    }

    var body: some View {
        AsyncImage(url: remoteURL) { phase in
            switch phase {
            case .success(let image):
                image.resizable().scaledToFill()
            default:
                placeholder
            }
        }
        .frame(width: size, height: size)
        .clipShape(RoundedRectangle(cornerRadius: size * 0.28, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: size * 0.28, style: .continuous)
                .stroke(GGColor.border.opacity(0.7), lineWidth: 0.5)
        )
    }

    private var placeholder: some View {
        ZStack {
            GGColor.chipBackground
            Text(String(name.prefix(1)).uppercased())
                .font(.system(size: size * 0.42, weight: .semibold))
                .foregroundStyle(GGColor.muted)
        }
    }
}

struct TagChip: View {
    let text: String

    var body: some View {
        Text(text)
            .font(.caption)
            .foregroundStyle(GGColor.muted)
            .lineLimit(1)
            .padding(.horizontal, 8)
            .padding(.vertical, 4)
            .background(Capsule().fill(GGColor.chipBackground))
            .overlay(Capsule().stroke(GGColor.border.opacity(0.6), lineWidth: 0.5))
    }
}

/// 从左到右换成多行的标签布局（iOS 16+ Layout 协议）。
struct FlowLayout: Layout {
    var spacing: CGFloat = 6

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let maxWidth = proposal.width ?? .infinity
        var x: CGFloat = 0
        var y: CGFloat = 0
        var rowHeight: CGFloat = 0
        var widest: CGFloat = 0

        for subview in subviews {
            let size = subview.sizeThatFits(.unspecified)
            if x > 0, x + size.width > maxWidth {
                x = 0
                y += rowHeight + spacing
                rowHeight = 0
            }
            x += size.width + spacing
            widest = max(widest, x - spacing)
            rowHeight = max(rowHeight, size.height)
        }
        return CGSize(width: min(maxWidth, widest), height: y + rowHeight)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX
        var y = bounds.minY
        var rowHeight: CGFloat = 0

        for subview in subviews {
            let size = subview.sizeThatFits(.unspecified)
            if x > bounds.minX, x + size.width > bounds.maxX {
                x = bounds.minX
                y += rowHeight + spacing
                rowHeight = 0
            }
            subview.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(size))
            x += size.width + spacing
            rowHeight = max(rowHeight, size.height)
        }
    }
}

struct GGCardStyle: ViewModifier {
    var cornerRadius: CGFloat = 14

    func body(content: Content) -> some View {
        content
            .background(
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .fill(GGColor.surface)
            )
            .overlay(
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .stroke(GGColor.border.opacity(0.85), lineWidth: 0.8)
            )
    }
}

extension View {
    func ggCard(cornerRadius: CGFloat = 14) -> some View {
        modifier(GGCardStyle(cornerRadius: cornerRadius))
    }
}

struct StatTile: View {
    let label: String
    let value: String

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label)
                .font(.caption)
                .foregroundStyle(GGColor.muted)
            Text(value)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(GGColor.text)
                .lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .ggCard(cornerRadius: 12)
    }
}
