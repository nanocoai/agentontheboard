import AppKit
import SwiftUI

/// Agent Office's menu bar companion. It lives in the menu bar only (LSUIElement: no Dock icon, no window).
@main
struct CompanionApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    @ObservedObject private var model = CompanionModel.shared

    init() {
        #if DEBUG
        if CommandLine.arguments.contains("--check") { Check.run() }
        #endif
    }

    var body: some Scene {
        MenuBarExtra {
            MenuView(model: model)
        } label: {
            MenuLabel(model: model)
        }
        .menuBarExtraStyle(.window)
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate {
    func applicationDidFinishLaunching(_ notification: Notification) {
        Task { @MainActor in CompanionModel.shared.start() }
    }
}
