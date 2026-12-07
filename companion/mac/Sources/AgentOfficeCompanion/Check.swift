#if DEBUG
import AppKit
import CompanionCore
import Foundation
import Security
import SwiftUI

/// Check runs (debug builds only, for Tests/e2e.mjs): the companion's own model, without its menu, against a real
/// office, with a stand-in for the person's browser, a keychain file and a settings file of its own. Every step
/// prints one JSON line on standard output (never a token).
///
///   AgentOfficeCompanion --check --state-dir <dir> [--office <url>] [--test-browser] [--test-login <email>]
///                        [--poll <seconds>] [--seconds <seconds>] [--sign-out]
///
/// Without --office it opens the office kept in <dir>, with the kept sign-in (as the app does at launch).
/// --sign-out signs out once the summary is in, and quits.
enum Check {
    static func run() -> Never {
        let a = args()
        if let shot = a["snapshot"] { snapshot(to: shot, feed: a["feed"], connect: a["connect"] != nil) }
        guard let dir = a["state-dir"] else {
            line("error", ["words": "--state-dir is required"])
            exit(2)
        }
        try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
        Task { @MainActor in
            let m = CompanionModel.shared
            m.setting = .file(dir + "/office.txt")
            m.keychain = KeychainStore(keychain: keychainFile(dir + "/check.keychain-db"))
            m.notify = { _ in }
            m.pollSeconds = Double(a["poll"] ?? "") ?? 1
            m.trace = { name, data in
                line(name, data)
                if name == "summary" && a["sign-out"] != nil {
                    Task { @MainActor in
                        m.signOut()
                        exit(0)
                    }
                }
            }
            if a["test-browser"] != nil { m.openBrowser = { url in await testBrowser(url, login: a["test-login"]) } }
            if let office = a["office"] {
                m.address = office
                m.connect()
            } else {
                m.start()
            }
        }
        let seconds = Double(a["seconds"] ?? "") ?? 60
        DispatchQueue.main.asyncAfter(deadline: .now() + seconds) {
            line("done", [:])
            exit(0)
        }
        dispatchMain()
    }

    static func args() -> [String: String] {
        var out: [String: String] = [:]
        let list = CommandLine.arguments
        var i = 1
        while i < list.count {
            let k = list[i]
            if k.hasPrefix("--") {
                let name = String(k.dropFirst(2))
                if i + 1 < list.count, !list[i + 1].hasPrefix("--") {
                    out[name] = list[i + 1]
                    i += 1
                } else {
                    out[name] = "1"
                }
            }
            i += 1
        }
        return out
    }

    static func line(_ m: String, _ data: [String: Any]) {
        var d = data
        d["m"] = m
        if let j = try? JSONSerialization.data(withJSONObject: d, options: [.sortedKeys]), let s = String(data: j, encoding: .utf8) {
            print(s)
            fflush(stdout)
        }
    }

    /// A keychain file of the check's own (created on the first run), never the login keychain.
    static func keychainFile(_ path: String) -> SecKeychain? {
        let password = "agent-office-check"
        var kc: SecKeychain?
        if FileManager.default.fileExists(atPath: path) {
            guard SecKeychainOpen(path, &kc) == errSecSuccess else { return nil }
            SecKeychainUnlock(kc, UInt32(password.utf8.count), password, true)
        } else {
            guard SecKeychainCreate(path, UInt32(password.utf8.count), password, false, nil, &kc) == errSecSuccess else { return nil }
        }
        return kc
    }

    /// Stands in for the person's browser against a test identity provider that signs in without a page
    /// (server/tools/dev-issuer.ts): asks for the sign-in page, then follows its redirect to the loopback address.
    static func testBrowser(_ url: String, login: String?) async {
        line("browser_opened", [:])
        var u = url
        if let login { u += "&login_hint=" + OIDC.encode(login) }
        let session = URLSession(configuration: .ephemeral, delegate: NoRedirect(), delegateQueue: nil)
        guard let req = URL(string: u), let (_, resp) = try? await session.data(from: req),
              let location = (resp as? HTTPURLResponse)?.value(forHTTPHeaderField: "Location"),
              let back = URL(string: location) else {
            line("error", ["words": "test browser: the provider did not redirect"])
            return
        }
        // the loopback answers once the companion has read it; the page itself does not matter
        Task.detached { _ = try? await session.data(from: back) }
    }

    /// A picture of the menu (for reviews): the summary of a feed file, or the connect form with --connect.
    ///   AgentOfficeCompanion --check --snapshot menu.png --feed spec/v0/examples/feed.sample.json
    static func snapshot(to path: String, feed: String?, connect: Bool) -> Never {
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        MainActor.assumeIsolated {
            let m = CompanionModel.shared
            m.setting = OfficeSetting(load: { connect ? nil : "https://office.example.com" }, save: { _ in })
            if connect {
                m.phase = .needsOffice
                m.address = "office.example.com"
            } else {
                let f = feed.flatMap { FileManager.default.contents(atPath: $0) }.flatMap(Feed.decode) ?? Feed()
                m.summary = Summary.make(f)
                m.phase = .connected
                m.updatedAt = Date()
            }
            let host = NSHostingView(rootView: MenuView(model: m).background(Color(nsColor: .windowBackgroundColor)))
            host.frame.size = host.fittingSize
            let w = NSWindow(contentRect: host.frame, styleMask: [.borderless], backing: .buffered, defer: false)
            w.contentView = host
            w.orderFrontRegardless()
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) {
                guard let rep = host.bitmapImageRepForCachingDisplay(in: host.bounds) else { exit(1) }
                host.cacheDisplay(in: host.bounds, to: rep)
                let ok = (try? rep.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: path))) != nil
                exit(ok ? 0 : 1)
            }
        }
        app.run()
        exit(0)
    }

    final class NoRedirect: NSObject, URLSessionTaskDelegate {
        func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                        newRequest request: URLRequest) async -> URLRequest? { nil }
    }
}
#endif
