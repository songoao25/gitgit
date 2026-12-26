import SwiftUI

struct RemoteImage: View {
    let url: URL?
    var body: some View {
        AsyncImage(url: url) { phase in
            switch phase {
            case .success(let image):
                image.resizable().scaledToFill()
                    .frame(minWidth: 0, maxWidth: .infinity, minHeight: 0, maxHeight: .infinity)
                    .clipped()
            case .failure:
                placeholder
            default:
                placeholder.overlay(ProgressView())
            }
        }
    }

    private var placeholder: some View {
        GGTheme.brandGradient.opacity(0.35)
    }
}

struct AvatarView: View {
    let url: String?
    var size: CGFloat = 36
    var body: some View {
        RemoteImage(url: url.flatMap(URL.init(string:)))
            .frame(width: size, height: size)
            .clipShape(Circle())
    }
}
