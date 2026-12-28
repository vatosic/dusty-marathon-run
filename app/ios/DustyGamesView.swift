//  DustyGamesView.swift — «Dusty Игры» внутри приложения. Интернет не нужен: игры лежат в самом приложении.
//
//  Как подключить:
//  1. Папку DustyGames (games.html, index.html, merge.html, pack.html, fling.html) перетащить в проект как «folder reference» (синяя папка),
//     галочка Target Membership — у приложения.
//  2. Добавить этот файл в проект.
//  3. Там, где кнопка или вкладка «Игра»:
//        .fullScreenCover(isPresented: $showGames) { DustyGamesView { showGames = false } }
//     Сразу марафон, без меню игр: DustyGamesView(page: .marathon) { ... }
//  4. Пол из профиля (поле gender ответа /me, "F" или "M") передать сюда же: DustyGamesView(sex: user.gender) { ... }
//     Тогда у девушек по умолчанию бежит девушка. Не передали — бежит парень; сменить можно и в самой игре.

import SwiftUI
import WebKit
import AVFoundation

public struct DustyGamesView: View {
    public enum Page: String { case menu = "games.html", marathon = "index.html", merge = "merge.html", pack = "pack.html", fling = "fling.html" }

    private let page: Page
    private let sex: String?
    private let onClose: () -> Void
    @State private var canClose = true

    public init(page: Page = .menu, sex: String? = nil, onClose: @escaping () -> Void) {
        self.page = page
        self.sex = sex == "F" || sex == "M" ? sex : nil
        self.onClose = onClose
    }

    public var body: some View {
        ZStack(alignment: .topTrailing) {
            Color.black.ignoresSafeArea()
            DustyWebView(page: page, sex: sex, canClose: $canClose).ignoresSafeArea()
            if canClose {
                Button(action: onClose) {
                    Image(systemName: "xmark")
                        .font(.system(size: 17, weight: .bold))
                        .foregroundStyle(.white)
                        .frame(width: 44, height: 44)
                        .background(.black.opacity(0.55), in: Circle())
                }
                .accessibilityLabel("Закрыть игры")
                .padding(.trailing, 12)
            }
        }
        .statusBarHidden()
        .persistentSystemOverlays(.hidden)            // полоска «домой» не мешает свайпам
        .defersSystemGestures(on: .all)
        .onAppear {
            UIApplication.shared.isIdleTimerDisabled = true
            // не глушим музыку, под которую человек играет
            try? AVAudioSession.sharedInstance().setCategory(.playback, options: .mixWithOthers)
        }
        .onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
    }
}

struct DustyWebView: UIViewRepresentable {
    let page: DustyGamesView.Page
    let sex: String?
    @Binding var canClose: Bool

    func makeCoordinator() -> Coordinator { Coordinator(canClose: $canClose) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(DustyFiles(), forURLScheme: DustyFiles.scheme)
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.add(context.coordinator, name: "dusty")
        // закрывать можно с меню и заставки; во время забега крестик прячем, чтобы не задеть пальцем
        config.userContentController.addUserScript(WKUserScript(source: """
            (() => { const tell = () => webkit.messageHandlers.dusty.postMessage(!document.body.classList.contains('playing'));
              new MutationObserver(tell).observe(document.body, { attributes: true, attributeFilter: ['class'] }); tell(); })();
            """, injectionTime: .atDocumentEnd, forMainFrameOnly: true))

        let web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = context.coordinator
        web.isOpaque = false
        web.backgroundColor = .black
        web.scrollView.backgroundColor = .black
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces = false
        web.allowsBackForwardNavigationGestures = false   // свайп — это смена полосы, а не «назад»
        web.allowsLinkPreview = false
        web.load(URLRequest(url: DustyFiles.url(page.rawValue + (sex.map { "?sex=\($0)" } ?? ""))))
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {}

    static func dismantleUIView(_ web: WKWebView, coordinator: Coordinator) {
        web.configuration.userContentController.removeScriptMessageHandler(forName: "dusty")
        web.stopLoading()
        web.loadHTMLString("", baseURL: nil)              // сразу освобождаем память и звук
    }

    @MainActor
    final class Coordinator: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
        private let canClose: Binding<Bool>
        init(canClose: Binding<Bool>) { self.canClose = canClose }

        func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
            if let v = message.body as? Bool { canClose.wrappedValue = v }
        }

        // iOS выгрузила страницу из-за памяти — открываем снова, забег продолжится с того же места
        func webViewWebContentProcessDidTerminate(_ web: WKWebView) {
            if web.url == nil { web.load(URLRequest(url: DustyFiles.url(DustyGamesView.Page.menu.rawValue))) } else { web.reload() }
        }

        // наружу игры не ходят
        func webView(_ web: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
            let s = action.request.url?.scheme
            return s == DustyFiles.scheme || s == "about" ? .allow : .cancel
        }
    }
}

/// Отдаёт странице файлы из папки DustyGames. Свой адрес (dusty://games/…) нужен, чтобы уровни и забег сохранялись надёжно.
final class DustyFiles: NSObject, WKURLSchemeHandler {
    static let scheme = "dusty"
    static func url(_ file: String) -> URL { URL(string: "\(scheme)://games/\(file)")! }

    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        guard let url = task.request.url,
              let folder = Bundle.main.url(forResource: "DustyGames", withExtension: nil),
              let data = try? Data(contentsOf: folder.appendingPathComponent(url.lastPathComponent)) else {
            task.didFailWithError(URLError(.fileDoesNotExist))
            return
        }
        let head = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                   headerFields: ["Content-Type": "text/html; charset=utf-8", "Content-Length": "\(data.count)"])!
        task.didReceive(head)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) {}
}
