import WebKit
import UIKit
import MapKit

/// JS ⇄ native bridge.
///
/// From the page:
///   window.webkit.messageHandlers.LiberNative.postMessage({ cmd: "share", text: "...", url: "..." })
///   — or the helper injected at document start: window.LiberNative.share(text, url), .openNavigation(lat, lon, label, app),
///     .vibrate(style), .isNative(), .setServer(url), .setPassive(on), .startLocation(), .stopLocation(), .getState(),
///     .report(type, lat, lon, auto)
///
/// To the page (CustomEvent "liber-native", detail.event = ...):
///   native, state, location, parked, parkedConfirmed, parkedRejected, left, error
final class NativeBridge: NSObject, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {

    static let handlerName = "LiberNative"
    weak var webView: WKWebView?

    static var appVersion: String {
        (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String) ?? "0"
    }

    /// Injected before the page runs: lets the web app detect the shell synchronously.
    static let bootstrapScript: String = """
    (function () {
      if (window.LiberNative) return;
      window.LIBER_NATIVE = { platform: 'ios', version: '\(appVersion)' };
      function post(m) { try { window.webkit.messageHandlers.LiberNative.postMessage(m); } catch (e) {} }
      window.LiberNative = {
        isNative: function () { post({ cmd: 'isNative' }); return true; },
        share: function (text, url) { post({ cmd: 'share', text: String(text || ''), url: String(url || '') }); },
        openNavigation: function (lat, lon, label, app) { post({ cmd: 'openNavigation', lat: Number(lat), lon: Number(lon), label: String(label || 'LIBER'), app: String(app || '') }); },
        vibrate: function (style) { post({ cmd: 'vibrate', style: String(style || 'medium') }); },
        setServer: function (url) { post({ cmd: 'setServer', url: String(url || '') }); },
        setPassive: function (on) { post({ cmd: 'setPassive', on: !!on }); },
        startLocation: function () { post({ cmd: 'startLocation' }); },
        stopLocation: function () { post({ cmd: 'stopLocation' }); },
        getState: function () { post({ cmd: 'getState' }); },
        report: function (type, lat, lon, auto) { post({ cmd: 'report', type: String(type), lat: Number(lat), lon: Number(lon), auto: !!auto }); }
      };
    })();
    """

    // MARK: - JS → native

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == Self.handlerName else { return }
        let body = message.body as? [String: Any] ?? [:]
        let cmd = (body["cmd"] as? String) ?? (message.body as? String) ?? ""

        switch cmd {
        case "isNative":
            emit("native", ["isNative": true, "platform": "ios", "version": Self.appVersion])

        case "share":
            share(text: body["text"] as? String ?? "", url: body["url"] as? String ?? "")

        case "openNavigation":
            guard let lat = Self.double(body["lat"]), let lon = Self.double(body["lon"]) else { return }
            openNavigation(lat: lat, lon: lon,
                           label: (body["label"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? "LIBER",
                           app: body["app"] as? String ?? "")

        case "vibrate":
            vibrate(style: body["style"] as? String ?? "medium")

        case "setServer":
            if let s = body["url"] as? String, let url = URL(string: s), url.scheme != nil {
                Reporter.shared.serverURL = url
                emit("state", ParkingDetector.shared.stateDictionary())
            }

        case "setPassive":
            ParkingDetector.shared.setPassive(enabled: (body["on"] as? Bool) ?? false)

        case "startLocation":
            ParkingDetector.shared.startForegroundLocation()

        case "stopLocation":
            ParkingDetector.shared.stopForegroundLocation()

        case "getState":
            emit("state", ParkingDetector.shared.stateDictionary())

        case "report":
            // manual report relayed through the native reporter (gets the retry queue for free)
            if let type = body["type"] as? String, let lat = Self.double(body["lat"]), let lon = Self.double(body["lon"]) {
                Reporter.shared.report(type: type, latitude: lat, longitude: lon, auto: (body["auto"] as? Bool) ?? false)
            }

        default:
            break
        }
    }

    // MARK: - native → JS

    func emit(_ event: String, _ payload: [String: Any] = [:]) {
        var dict = payload
        dict["event"] = event
        guard JSONSerialization.isValidJSONObject(dict),
              let data = try? JSONSerialization.data(withJSONObject: dict),
              let json = String(data: data, encoding: .utf8) else { return }
        let js = "window.dispatchEvent(new CustomEvent('liber-native', { detail: \(json) }));"
        DispatchQueue.main.async { [weak self] in
            self?.webView?.evaluateJavaScript(js, completionHandler: nil)
        }
    }

    // MARK: - actions

    private func share(text: String, url: String) {
        var items: [Any] = []
        if !text.isEmpty { items.append(text) }
        if !url.isEmpty, let u = URL(string: url) { items.append(u) }
        guard !items.isEmpty, let host = Self.topViewController() else { return }
        let avc = UIActivityViewController(activityItems: items, applicationActivities: nil)
        if let pop = avc.popoverPresentationController, let wv = webView {
            pop.sourceView = wv
            pop.sourceRect = CGRect(x: wv.bounds.midX, y: wv.bounds.maxY - 80, width: 1, height: 1)
        }
        host.present(avc, animated: true)
    }

    private func openNavigation(lat: Double, lon: Double, label: String, app: String) {
        let thirdParty: [String: String] = [
            "waze": "waze://?ll=\(lat),\(lon)&navigate=yes",
            "google": "comgooglemaps://?daddr=\(lat),\(lon)&directionsmode=driving"
        ]
        if let scheme = thirdParty[app], let u = URL(string: scheme), UIApplication.shared.canOpenURL(u) {
            UIApplication.shared.open(u)
            return
        }
        let place = MKPlacemark(coordinate: CLLocationCoordinate2D(latitude: lat, longitude: lon))
        let item = MKMapItem(placemark: place)
        item.name = label
        item.openInMaps(launchOptions: [MKLaunchOptionsDirectionsModeKey: MKLaunchOptionsDirectionsModeDriving])
    }

    private func vibrate(style: String) {
        switch style {
        case "success": UINotificationFeedbackGenerator().notificationOccurred(.success)
        case "warning": UINotificationFeedbackGenerator().notificationOccurred(.warning)
        case "error":   UINotificationFeedbackGenerator().notificationOccurred(.error)
        case "light":   UIImpactFeedbackGenerator(style: .light).impactOccurred()
        case "heavy":   UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
        case "select":  UISelectionFeedbackGenerator().selectionChanged()
        default:        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        }
    }

    // MARK: - WKNavigationDelegate

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else { decisionHandler(.allow); return }
        // links the user taps that leave the app page → Safari / Mail / Phone / Maps
        if navigationAction.navigationType == .linkActivated, !url.isFileURL,
           let scheme = url.scheme?.lowercased(),
           ["http", "https", "mailto", "tel", "sms", "maps"].contains(scheme),
           url.host != Self.onlineHost {
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    private static let onlineHost = LiberWebView.onlineFallback.host

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        emit("native", ["isNative": true, "platform": "ios", "version": Self.appVersion])
        emit("state", ParkingDetector.shared.stateDictionary())
        Reporter.shared.flushQueue()
    }

    // MARK: - WKUIDelegate (window.open, alert, confirm)

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url { UIApplication.shared.open(url) }
        return nil
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        guard let host = Self.topViewController() else { completionHandler(); return }
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        host.present(alert, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        guard let host = Self.topViewController() else { completionHandler(false); return }
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: NSLocalizedString("notif.action.no", comment: ""), style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        host.present(alert, animated: true)
    }

    // MARK: - helpers

    static func double(_ v: Any?) -> Double? {
        if let d = v as? Double { return d.isFinite ? d : nil }
        if let n = v as? NSNumber { return n.doubleValue }
        if let s = v as? String { return Double(s) }
        return nil
    }

    static func topViewController() -> UIViewController? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let window = scenes.flatMap { $0.windows }.first { $0.isKeyWindow } ?? scenes.first?.windows.first
        var top = window?.rootViewController
        while let presented = top?.presentedViewController { top = presented }
        return top
    }
}
