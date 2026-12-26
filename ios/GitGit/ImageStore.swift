import SwiftUI
import UIKit
import ImageIO

actor ImageStore {
    static let shared = ImageStore()
    private var memory: [String: UIImage] = [:]
    private var inflight: [String: Task<UIImage?, Never>] = [:]

    func image(for url: URL, maxPixel: CGFloat = 1400) async -> UIImage? {
        let key = "\(url.absoluteString)#\(Int(maxPixel))"
        if let hit = memory[key] { return hit }
        if let task = inflight[key] { return await task.value }
        let task = Task<UIImage?, Never> {
            await Self.fetch(url, maxPixel: maxPixel)
        }
        inflight[key] = task
        let image = await task.value
        inflight[key] = nil
        if let image { memory[key] = image }
        return image
    }

    func prefetch(_ urls: [URL]) {
        for url in urls.prefix(4) {
            Task { _ = await image(for: url) }
        }
    }

    private static func fetch(_ url: URL, maxPixel: CGFloat) async -> UIImage? {
        var req = URLRequest(url: url)
        req.cachePolicy = .returnCacheDataElseLoad
        req.timeoutInterval = 15
        do {
            let (data, resp) = try await URLSession.shared.data(for: req)
            guard let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode) else { return nil }
            return downsample(data, maxPixel: maxPixel) ?? UIImage(data: data)
        } catch {
            return nil
        }
    }

    static func downsample(_ data: Data, maxPixel: CGFloat) -> UIImage? {
        let opts = [kCGImageSourceShouldCache: false] as CFDictionary
        guard let src = CGImageSourceCreateWithData(data as CFData, opts) else { return nil }
        let thumb: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceShouldCacheImmediately: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: maxPixel,
        ]
        guard let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, thumb as CFDictionary) else { return nil }
        return UIImage(cgImage: cg)
    }
}

struct RemoteImage: View {
    let url: URL?
    var maxPixel: CGFloat = 1400
    var contentMode: ContentMode = .fill
    @State private var image: UIImage?
    @State private var finished = false

    var body: some View {
        GeometryReader { geo in
            ZStack {
                FillImageView(image: image, fill: contentMode == .fill)
                    .frame(width: geo.size.width, height: geo.size.height, alignment: .center)
                if image == nil && !finished {
                    ProgressView()
                        .tint(.white)
                }
            }
            .frame(width: geo.size.width, height: geo.size.height, alignment: .center)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .center)
        .task(id: url?.absoluteString) {
                finished = false
                image = nil
                guard let url else {
                    finished = true
                    return
                }
                image = await ImageStore.shared.image(for: url, maxPixel: maxPixel)
                finished = true
            }
    }
}

private final class FillImageUIView: UIImageView {
    override var intrinsicContentSize: CGSize {
        CGSize(width: UIView.noIntrinsicMetric, height: UIView.noIntrinsicMetric)
    }
}

private struct FillImageView: UIViewRepresentable {
    let image: UIImage?
    let fill: Bool

    func makeUIView(context: Context) -> FillImageUIView {
        let view = FillImageUIView()
        view.clipsToBounds = true
        view.contentMode = fill ? .scaleAspectFill : .scaleAspectFit
        view.backgroundColor = .clear
        return view
    }

    func updateUIView(_ view: FillImageUIView, context: Context) {
        view.image = image
        view.contentMode = fill ? .scaleAspectFill : .scaleAspectFit
    }
}
