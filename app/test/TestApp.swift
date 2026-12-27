// Пустое приложение для проверки DustyGamesView на симуляторе (в DDApp не нужно)
import SwiftUI
import WebKit
@main struct TestApp: App {
    @State private var open = true
    private var page: DustyGamesView.Page { DustyGamesView.Page(rawValue: ProcessInfo.processInfo.environment["PAGE"] ?? "") ?? .menu }
    var body: some Scene {
        WindowGroup {
            Text("closed").fullScreenCover(isPresented: $open) { DustyGamesView(page: page) { open = false } }
                .task {
                    let js = ProcessInfo.processInfo.environment["JS"] ?? "''"
                    try? await Task.sleep(for: .seconds(14))
                    for w in find() {
                        let r = try? await w.evaluateJavaScript(js)
                        try? "\(w.url?.absoluteString ?? "-") => \(r ?? "nil")\n".write(to: URL.documentsDirectory.appending(path: "result.txt"), atomically: true, encoding: .utf8)
                    }
                }
        }
    }
    @MainActor func find() -> [WKWebView] {
        func walk(_ v: UIView) -> [WKWebView] { (v as? WKWebView).map { [$0] } ?? v.subviews.flatMap(walk) }
        return UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap(\.windows).flatMap(walk)
    }
}
