import Foundation
import CoreLocation
import UserNotifications
import UIKit

/// Passive parking detection — the same heuristic as the web app, running natively so it can work
/// in the background (only when the user grants "Always" location access):
///
///   driving  : speed > 3 m/s sustained for ≥ 60 s
///   parked?  : after driving, speed < 0.5 m/s (or simply no movement) for ≥ 90 s
///              → local notification "Ai parcat aici?" with Yes / No actions
///   leaving  : moving again after being parked → POST { type: "leaving" } for the parked cell
///
/// Nothing is sent without either an explicit confirmation or a long, unambiguous stop (≥ 10 min).
/// Exact coordinates are only used to compute the report; the server stores the cell id.
final class ParkingDetector: NSObject, ObservableObject, CLLocationManagerDelegate {

    static let shared = ParkingDetector()

    enum State: String { case idle, driving, stopping, parked }

    // Tunables
    static let drivingSpeed: CLLocationSpeed = 3.0        // m/s  (~11 km/h)
    static let drivingMinDuration: TimeInterval = 60      // s
    static let stoppedSpeed: CLLocationSpeed = 0.5        // m/s
    static let stoppedMinDuration: TimeInterval = 90      // s
    static let leaveDistance: CLLocationDistance = 60     // m away from the parked spot = left
    static let longStop: TimeInterval = 600               // s; an unconfirmed stop this long is trusted anyway
    static let idleReset: TimeInterval = 30               // s without driving speed resets the driving timer

    // Notification identifiers
    static let categoryID = "LIBER_PARKED"
    static let actionYes = "LIBER_PARKED_YES"
    static let actionNo = "LIBER_PARKED_NO"
    static let parkedRequestID = "liber.parked"

    weak var bridge: NativeBridge?

    @Published private(set) var state: State = .idle
    @Published private(set) var passiveEnabled: Bool
    @Published private(set) var parkedLocation: CLLocation?

    private let manager = CLLocationManager()
    private let defaults = UserDefaults.standard

    private var drivingSince: Date?
    private var lastMovingAt: Date?
    private var stoppedAt: Date?
    private var stopCandidate: CLLocation?
    private var lastLocation: CLLocation?
    private var parkedAt: Date?
    private var parkedConfirmed = false
    private var foregroundWanted = false
    private var timer: Timer?

    private override init() {
        _passiveEnabled = Published(initialValue: UserDefaults.standard.bool(forKey: "liber.passive"))
        super.init()
        manager.delegate = self
        manager.activityType = .automotiveNavigation
        manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
        manager.distanceFilter = 10
        manager.pausesLocationUpdatesAutomatically = true
        restoreParked()
    }

    // MARK: - lifecycle

    func applicationDidLaunch(fromLocationEvent: Bool) {
        if passiveEnabled { configure() }
        // fromLocationEvent: iOS woke us after a significant change; didUpdateLocations will decide whether we left the spot.
    }

    func setPassive(enabled: Bool) {
        passiveEnabled = enabled
        defaults.set(enabled, forKey: "liber.passive")
        if enabled {
            UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in }
        } else if !foregroundWanted {
            resetTransient()
        }
        configure()
        emitState()
    }

    func startForegroundLocation() {
        foregroundWanted = true
        configure()
    }

    func stopForegroundLocation() {
        foregroundWanted = false
        configure()
    }

    /// Decides what CoreLocation should do right now, based on what the user enabled and what iOS allows.
    private func configure() {
        let status = manager.authorizationStatus
        guard status != .notDetermined else {
            manager.requestWhenInUseAuthorization()
            return
        }
        guard status == .authorizedWhenInUse || status == .authorizedAlways else {
            manager.stopUpdatingLocation()
            manager.stopMonitoringSignificantLocationChanges()
            stopTimer()
            return
        }
        if passiveEnabled && status == .authorizedWhenInUse {
            // iOS shows the "Always" upgrade prompt at most once; the user can also change it in Settings.
            manager.requestAlwaysAuthorization()
        }
        let background = passiveEnabled && status == .authorizedAlways
        manager.allowsBackgroundLocationUpdates = background
        manager.showsBackgroundLocationIndicator = background

        if passiveEnabled || foregroundWanted {
            manager.startUpdatingLocation()
            startTimer()
        } else {
            manager.stopUpdatingLocation()
            stopTimer()
        }
        if background {
            manager.startMonitoringSignificantLocationChanges()   // relaunches the app when the user drives away while parked
        } else {
            manager.stopMonitoringSignificantLocationChanges()
        }
    }

    // MARK: - CLLocationManagerDelegate

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        configure()
        emitState()
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        for loc in locations {
            guard loc.horizontalAccuracy >= 0, loc.horizontalAccuracy <= 120 else { continue }
            let now = loc.timestamp
            let speed = loc.speed >= 0 ? loc.speed : estimatedSpeed(to: loc)
            lastLocation = loc

            bridge?.emit("location", [
                "lat": loc.coordinate.latitude, "lon": loc.coordinate.longitude,
                "speed": speed, "accuracy": loc.horizontalAccuracy,
                "heading": loc.course, "state": state.rawValue
            ])

            guard passiveEnabled else { continue }

            if speed > Self.drivingSpeed {
                lastMovingAt = now
                if drivingSince == nil { drivingSince = now }
                switch state {
                case .idle:
                    if let since = drivingSince, now.timeIntervalSince(since) >= Self.drivingMinDuration {
                        state = .driving
                        emitState()
                    }
                case .stopping:
                    // moved again before the 90 s were up: traffic light, not a parking spot
                    state = .driving
                    stoppedAt = nil
                    stopCandidate = nil
                case .parked:
                    didLeave()
                case .driving:
                    break
                }
            } else {
                if state == .idle, let lm = lastMovingAt, now.timeIntervalSince(lm) > Self.idleReset {
                    drivingSince = nil
                }
                if state == .driving, speed < Self.stoppedSpeed {
                    state = .stopping
                    stoppedAt = now
                    stopCandidate = loc
                }
                if state == .parked, let p = parkedLocation, loc.distance(from: p) > Self.leaveDistance {
                    didLeave()   // walked/drove out of the cell without a clean speed reading (e.g. relaunch after significant change)
                }
            }
        }
    }

    /// iOS pauses updates after the device has been stationary for a while — for us that *is* "parked".
    func locationManagerDidPauseLocationUpdates(_ manager: CLLocationManager) {
        if passiveEnabled && (state == .driving || state == .stopping) {
            becomeParked(at: stopCandidate ?? lastLocation)
        }
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        bridge?.emit("error", ["message": error.localizedDescription])
    }

    // MARK: - timer (a stationary phone produces no location updates, so time has to be checked explicitly)

    private func startTimer() {
        guard timer == nil else { return }
        let t = Timer(timeInterval: 10, repeats: true) { [weak self] _ in self?.tick() }
        t.tolerance = 5
        RunLoop.main.add(t, forMode: .common)
        timer = t
    }

    private func stopTimer() {
        timer?.invalidate()
        timer = nil
    }

    private func tick() {
        guard passiveEnabled else { return }
        let now = Date()
        switch state {
        case .stopping:
            if let s = stoppedAt, now.timeIntervalSince(s) >= Self.stoppedMinDuration {
                becomeParked(at: stopCandidate ?? lastLocation)
            }
        case .driving:
            if let lm = lastMovingAt, now.timeIntervalSince(lm) >= Self.stoppedMinDuration {
                becomeParked(at: lastLocation)
            }
        default:
            break
        }
    }

    // MARK: - parked / leaving

    private func becomeParked(at location: CLLocation?) {
        guard let loc = location else { return }
        state = .parked
        parkedLocation = loc
        parkedAt = Date()
        parkedConfirmed = false
        drivingSince = nil
        stoppedAt = nil
        stopCandidate = nil
        persistParked()
        notifyParked(loc)
        bridge?.emit("parked", ["lat": loc.coordinate.latitude, "lon": loc.coordinate.longitude, "confirmed": false])
        emitState()
    }

    /// Called from the notification action or from the web page.
    func confirmParked() {
        guard state == .parked, let loc = parkedLocation else { return }
        parkedConfirmed = true
        persistParked()
        Reporter.shared.report(type: "taken", latitude: loc.coordinate.latitude, longitude: loc.coordinate.longitude, auto: false)
        UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: [Self.parkedRequestID])
        bridge?.emit("parkedConfirmed", ["lat": loc.coordinate.latitude, "lon": loc.coordinate.longitude])
        emitState()
    }

    func rejectParked() {
        UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: [Self.parkedRequestID])
        clearParked()
        state = .idle
        drivingSince = nil
        bridge?.emit("parkedRejected")
        emitState()
    }

    private func didLeave() {
        let trusted = parkedConfirmed || (parkedAt.map { Date().timeIntervalSince($0) >= Self.longStop } ?? false)
        if trusted, let loc = parkedLocation {
            Reporter.shared.report(type: "leaving", latitude: loc.coordinate.latitude, longitude: loc.coordinate.longitude, auto: !parkedConfirmed)
            notifyLeft()
            bridge?.emit("left", ["lat": loc.coordinate.latitude, "lon": loc.coordinate.longitude, "reported": true])
        } else {
            bridge?.emit("left", ["reported": false])
        }
        UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: [Self.parkedRequestID])
        clearParked()
        state = .idle
        drivingSince = Date()
        lastMovingAt = Date()
        emitState()
    }

    private func resetTransient() {
        state = parkedLocation == nil ? .idle : .parked
        drivingSince = nil
        stoppedAt = nil
        stopCandidate = nil
    }

    // MARK: - persistence (survives background relaunches)

    private func persistParked() {
        guard let loc = parkedLocation else { return }
        defaults.set(loc.coordinate.latitude, forKey: "liber.parked.lat")
        defaults.set(loc.coordinate.longitude, forKey: "liber.parked.lon")
        defaults.set((parkedAt ?? Date()).timeIntervalSince1970, forKey: "liber.parked.at")
        defaults.set(parkedConfirmed, forKey: "liber.parked.confirmed")
    }

    private func restoreParked() {
        guard defaults.object(forKey: "liber.parked.lat") != nil else { return }
        let lat = defaults.double(forKey: "liber.parked.lat")
        let lon = defaults.double(forKey: "liber.parked.lon")
        parkedLocation = CLLocation(latitude: lat, longitude: lon)
        parkedAt = Date(timeIntervalSince1970: defaults.double(forKey: "liber.parked.at"))
        parkedConfirmed = defaults.bool(forKey: "liber.parked.confirmed")
        state = .parked
    }

    private func clearParked() {
        parkedLocation = nil
        parkedAt = nil
        parkedConfirmed = false
        for k in ["liber.parked.lat", "liber.parked.lon", "liber.parked.at", "liber.parked.confirmed"] {
            defaults.removeObject(forKey: k)
        }
    }

    // MARK: - notifications

    static func registerNotificationCategories() {
        let yes = UNNotificationAction(identifier: actionYes, title: NSLocalizedString("notif.action.yes", comment: ""), options: [])
        let no = UNNotificationAction(identifier: actionNo, title: NSLocalizedString("notif.action.no", comment: ""), options: [.destructive])
        let cat = UNNotificationCategory(identifier: categoryID, actions: [yes, no], intentIdentifiers: [], options: [])
        UNUserNotificationCenter.current().setNotificationCategories([cat])
    }

    private func notifyParked(_ loc: CLLocation) {
        let content = UNMutableNotificationContent()
        content.title = NSLocalizedString("notif.parked.title", comment: "")
        content.body = NSLocalizedString("notif.parked.body", comment: "")
        content.sound = .default
        content.categoryIdentifier = Self.categoryID
        content.userInfo = ["lat": loc.coordinate.latitude, "lon": loc.coordinate.longitude]
        let request = UNNotificationRequest(identifier: Self.parkedRequestID, content: content, trigger: nil)
        UNUserNotificationCenter.current().add(request)
    }

    private func notifyLeft() {
        let content = UNMutableNotificationContent()
        content.title = NSLocalizedString("notif.left.title", comment: "")
        content.body = NSLocalizedString("notif.left.body", comment: "")
        let request = UNNotificationRequest(identifier: "liber.left", content: content, trigger: nil)
        UNUserNotificationCenter.current().add(request)
    }

    func handle(response: UNNotificationResponse) {
        guard response.notification.request.content.categoryIdentifier == Self.categoryID else { return }
        switch response.actionIdentifier {
        case Self.actionYes:
            confirmParked()
        case Self.actionNo:
            rejectParked()
        default:
            // tapped the banner itself → the app opens; let the page ask for confirmation
            if let loc = parkedLocation {
                bridge?.emit("parked", ["lat": loc.coordinate.latitude, "lon": loc.coordinate.longitude, "confirmed": parkedConfirmed])
            }
        }
    }

    // MARK: - state for the web page

    func stateDictionary() -> [String: Any] {
        var d: [String: Any] = [
            "state": state.rawValue,
            "passive": passiveEnabled,
            "authorization": Self.describe(manager.authorizationStatus),
            "server": Reporter.shared.serverURL.absoluteString,
            "device": Reporter.shared.deviceID,
            "version": NativeBridge.appVersion
        ]
        if let p = parkedLocation {
            d["parked"] = [
                "lat": p.coordinate.latitude, "lon": p.coordinate.longitude,
                "at": (parkedAt ?? Date()).timeIntervalSince1970 * 1000,
                "confirmed": parkedConfirmed
            ] as [String: Any]
        } else {
            d["parked"] = NSNull()
        }
        return d
    }

    private func emitState() {
        bridge?.emit("state", stateDictionary())
    }

    private func estimatedSpeed(to loc: CLLocation) -> CLLocationSpeed {
        guard let prev = lastLocation else { return 0 }
        let dt = loc.timestamp.timeIntervalSince(prev.timestamp)
        guard dt > 0 else { return 0 }
        return loc.distance(from: prev) / dt
    }

    private static func describe(_ s: CLAuthorizationStatus) -> String {
        switch s {
        case .notDetermined: return "notDetermined"
        case .restricted: return "restricted"
        case .denied: return "denied"
        case .authorizedAlways: return "always"
        case .authorizedWhenInUse: return "whenInUse"
        @unknown default: return "unknown"
        }
    }
}
