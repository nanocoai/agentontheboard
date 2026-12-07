import CompanionCore
import Foundation
import UserNotifications

/// macOS notifications: "Bob is waiting on you" when an ask starts waiting on the person. Only an app bundle may
/// post them (a bare executable, as in check runs, posts nothing).
enum Notify {
    static var available: Bool { Bundle.main.bundleIdentifier != nil && Bundle.main.bundleURL.pathExtension == "app" }

    /// Asks once for permission to notify (macOS remembers the answer).
    static func ask() {
        guard available else { return }
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in }
    }

    static func post(for wait: Summary.WaitLine) {
        guard available else { return }
        let c = UNMutableNotificationContent()
        c.title = "\(wait.from) is waiting on you"
        c.body = wait.text
        c.sound = .default
        c.threadIdentifier = "waits"
        let r = UNNotificationRequest(identifier: "wait-\(wait.id)", content: c, trigger: nil)
        UNUserNotificationCenter.current().add(r) { _ in }
    }
}
