import UIKit
import UniformTypeIdentifiers

final class ShareViewController: UIViewController {
    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        handle()
    }

    private func handle() {
        guard let item = extensionContext?.inputItems.first as? NSExtensionItem,
              let provider = item.attachments?.first else {
            finish(); return
        }
        if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier) {
            provider.loadItem(forTypeIdentifier: UTType.url.identifier, options: nil) { item, _ in
                let url = item as? URL
                DispatchQueue.main.async { self.open(url) }
            }
        } else if provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) {
            provider.loadItem(forTypeIdentifier: UTType.plainText.identifier, options: nil) { item, _ in
                let text = item as? String
                DispatchQueue.main.async { self.open(text.flatMap(URL.init(string:))) }
            }
        } else {
            finish()
        }
    }

    private func open(_ url: URL?) {
        guard let url else { finish(); return }
        var allowed = CharacterSet.urlQueryAllowed
        allowed.remove(charactersIn: ":/?#[]@!$&'()*+,;=")
        let encoded = url.absoluteString.addingPercentEncoding(withAllowedCharacters: allowed) ?? ""
        if let jump = URL(string: "gitgit://share?u=\(encoded)") {
            extensionContext?.open(jump)
        }
        finish()
    }

    private func finish() {
        extensionContext?.completeRequest(returningItems: nil)
    }
}
