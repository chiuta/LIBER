import Foundation

/// Sends reports to a LIBER server — POST {server}/api/report
///   { "type": "free|taken|leaving|confirm|deny", "lat": …, "lon": …, "device": "<uuid>", "auto": true|false }
/// Failed sends are queued and retried on the next launch / page load. Reports older than 15 minutes are dropped:
/// a stale "leaving" is worse than none. The server hashes `device`; no account, no name, no e-mail.
final class Reporter {

    static let shared = Reporter()
    static let defaultServer = URL(string: "https://liber.fediverse.ro")!

    private let defaults = UserDefaults.standard
    private let queueKey = "liber.queue"
    private let maxAge: TimeInterval = 15 * 60
    private let queueLimit = 50
    private let lock = NSLock()

    private let session: URLSession = {
        let c = URLSessionConfiguration.default
        c.timeoutIntervalForRequest = 15
        c.waitsForConnectivity = false
        return URLSession(configuration: c)
    }()

    var serverURL: URL {
        get { defaults.string(forKey: "liber.server").flatMap { URL(string: $0) } ?? Self.defaultServer }
        set { defaults.set(newValue.absoluteString, forKey: "liber.server") }
    }

    /// Anonymous, per-install identifier (the server stores only a hash of it).
    let deviceID: String = {
        if let s = UserDefaults.standard.string(forKey: "liber.device") { return s }
        let s = UUID().uuidString.lowercased()
        UserDefaults.standard.set(s, forKey: "liber.device")
        return s
    }()

    func report(type: String, latitude: Double, longitude: Double, auto: Bool) {
        let payload: [String: Any] = [
            "type": type, "lat": latitude, "lon": longitude,
            "device": deviceID, "auto": auto,
            "t": Date().timeIntervalSince1970
        ]
        send(payload) { [weak self] ok in
            if !ok { self?.enqueue(payload) }
        }
    }

    func flushQueue() {
        let items = dequeueAll()
        guard !items.isEmpty else { return }
        for p in items {
            send(p) { [weak self] ok in if !ok { self?.enqueue(p) } }
        }
    }

    // MARK: - private

    private func send(_ payload: [String: Any], completion: @escaping (Bool) -> Void) {
        if let t = payload["t"] as? Double, Date().timeIntervalSince1970 - t > maxAge {
            completion(true)   // too old: drop silently
            return
        }
        var body = payload
        body.removeValue(forKey: "t")
        guard let data = try? JSONSerialization.data(withJSONObject: body) else { completion(true); return }

        var req = URLRequest(url: serverURL.appendingPathComponent("api/report"))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("LIBER-iOS/\(NativeBridge.appVersion)", forHTTPHeaderField: "User-Agent")
        req.httpBody = data

        session.dataTask(with: req) { _, response, error in
            let code = (response as? HTTPURLResponse)?.statusCode ?? 0
            // 2xx = accepted; 202 = duplicate (fine); 4xx = our fault, retrying will not help
            let done = error == nil && ((200...299).contains(code) || (400...499).contains(code))
            completion(done)
        }.resume()
    }

    private func enqueue(_ payload: [String: Any]) {
        lock.lock(); defer { lock.unlock() }
        var q = (defaults.array(forKey: queueKey) as? [[String: Any]]) ?? []
        q.append(payload)
        if q.count > queueLimit { q.removeFirst(q.count - queueLimit) }
        defaults.set(q, forKey: queueKey)
    }

    private func dequeueAll() -> [[String: Any]] {
        lock.lock(); defer { lock.unlock() }
        let q = (defaults.array(forKey: queueKey) as? [[String: Any]]) ?? []
        defaults.removeObject(forKey: queueKey)
        return q
    }
}
