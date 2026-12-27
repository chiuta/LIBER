//  LIBER — unde e un loc liber acum
//  iOS shell: SwiftUI + WKWebView around the single-file web app, plus passive parking detection.
//  Apache-2.0 — Alexio (chiuta.ro)

import SwiftUI
import UserNotifications

@main
struct LIBERApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

    var body: some Scene {
        WindowGroup {
            ContentView()
        }
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        ParkingDetector.registerNotificationCategories()
        // iOS relaunches us in the background after a significant location change (user drove away while parked)
        ParkingDetector.shared.applicationDidLaunch(fromLocationEvent: launchOptions?[.location] != nil)
        Reporter.shared.flushQueue()
        return true
    }

    // Show our own notifications even while the app is in the foreground.
    func userNotificationCenter(_ center: UNUserNotificationCenter,
                                willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .sound])
    }

    // "Ai parcat aici?" → Da / Nu
    func userNotificationCenter(_ center: UNUserNotificationCenter,
                                didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        ParkingDetector.shared.handle(response: response)
        completionHandler()
    }
}
