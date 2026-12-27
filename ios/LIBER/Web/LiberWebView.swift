import SwiftUI
import WebKit

/// Hosts the single-file web app (www/liber.html, copied from ../public at build time).
/// Falls back to the online copy when the bundle does not contain it.
struct LiberWebView: UIViewRepresentable {

    static let onlineFallback = URL(string: "https://liber.fediverse.ro/app/liber.html")!

    func makeCoordinator() -> NativeBridge { NativeBridge() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.defaultWebpagePreferences.allowsContentJavaScript = true

        let ucc = config.userContentController
        ucc.add(context.coordinator, name: NativeBridge.handlerName)
        ucc.addUserScript(WKUserScript(source: NativeBridge.bootstrapScript,
                                       injectionTime: .atDocumentStart,
                                       forMainFrameOnly: true))

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.allowsBackForwardNavigationGestures = false
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        #if DEBUG
        if #available(iOS 16.4, *) { webView.isInspectable = true }
        #endif

        context.coordinator.webView = webView
        ParkingDetector.shared.bridge = context.coordinator

        if let local = Bundle.main.url(forResource: "liber", withExtension: "html", subdirectory: "www") {
            webView.loadFileURL(local, allowingReadAccessTo: local.deletingLastPathComponent())
        } else {
            webView.load(URLRequest(url: Self.onlineFallback))
        }
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    static func dismantleUIView(_ uiView: WKWebView, coordinator: NativeBridge) {
        uiView.configuration.userContentController.removeScriptMessageHandler(forName: NativeBridge.handlerName)
    }
}
