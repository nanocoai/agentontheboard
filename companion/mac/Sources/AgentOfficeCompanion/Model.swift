import AppKit
import CompanionCore
import Foundation
import os

/// The companion's state: which office, the sign-in, the latest feed and what the menu shows. It polls the feed
/// every 30 seconds (and after an error backs off 1, 2, 4, 8, 15, then 30 seconds), renews the sign-in before it
/// ends, keeps the refresh token in the keychain and tells the person when someone starts waiting on them.
@MainActor
final class CompanionModel: ObservableObject {
    enum Phase: Equatable {
        case needsOffice, connecting, signingIn, connected, offline
    }

    static let shared = CompanionModel()
    static let appBundleId = "dev.agentontheboard.client"

    @Published var phase: Phase = .needsOffice
    @Published var summary = Summary()
    /// Plain words: why the companion is offline, or what went wrong.
    @Published var message: String?
    /// The address field of the connect form.
    @Published var address = ""
    @Published var updatedAt: Date?

    /// Hooks, so a check run can stand in for the person: the browser, the keychain, the settings, notifications.
    var openBrowser: (String) async -> Void = { url in
        if let u = URL(string: url) { await MainActor.run { _ = NSWorkspace.shared.open(u) } }
    }
    var keychain = KeychainStore()
    var setting = OfficeSetting.appSettings
    var notify: (Summary.WaitLine) -> Void = { Notify.post(for: $0) }
    var pollSeconds = 30.0
    /// Each step the model takes, for check runs (never tokens).
    var trace: (String, [String: Any]) -> Void = { _, _ in }

    private var client: OfficeClient?
    private var feed = Feed()
    private var known: Set<String>?
    private var loop: Task<Void, Never>?
    private let cancelSignIn = OSAllocatedUnfairLock(initialState: false)

    var office: String? { setting.load() }

    var appInstalled: Bool { NSWorkspace.shared.urlForApplication(withBundleIdentifier: Self.appBundleId) != nil }

    /// At launch: the last office, with the kept sign-in. Without one the menu asks for an office.
    func start() {
        address = office ?? ""
        guard let base = office, !base.isEmpty else {
            phase = .needsOffice
            trace("needs_office", [:])
            return
        }
        Task { await open(base: base, interactive: false) }
    }

    /// The connect form's button.
    func connect() {
        let r = OfficeURL.fromInput(address)
        if !r.error.isEmpty {
            message = r.error
            return
        }
        Task { await open(base: r.url, interactive: true) }
    }

    func cancel() {
        cancelSignIn.withLock { $0 = true }
    }

    func signOut() {
        stop()
        if let base = office {
            keychain.erase(account: base)
            address = base
        }
        setting.save(nil)
        client = nil
        feed = Feed()
        summary = Summary()
        known = nil
        message = nil
        phase = .needsOffice
        trace("signed_out", [:])
    }

    /// Asks the office now instead of at the next poll.
    func refreshNow() {
        guard client != nil, phase == .connected || phase == .offline else { return }
        loop?.cancel()
        loop = Task { await run() }
    }

    func openApp() {
        guard let url = NSWorkspace.shared.urlForApplication(withBundleIdentifier: Self.appBundleId) else { return }
        NSWorkspace.shared.openApplication(at: url, configuration: NSWorkspace.OpenConfiguration())
    }

    private func stop() {
        loop?.cancel()
        loop = nil
        cancelSignIn.withLock { $0 = true }
    }

    func open(base: String, interactive: Bool) async {
        stop()
        message = nil
        phase = .connecting
        address = base
        let c = OfficeClient(base: base)
        client = c
        do {
            let d = try await c.discover()
            trace("discovered", ["office": d.office?.name ?? ""])
            if !d.withoutSignIn {
                var signedIn = false
                if let kept = keychain.load(account: base) {
                    do {
                        try await c.refresh(with: kept)
                        keep(c)
                        signedIn = true
                        trace("signed_in", ["how": "kept"])
                    } catch OfficeClient.Failure.signInEnded {
                        keychain.erase(account: base)
                    }
                }
                if !signedIn {
                    guard interactive else {
                        phase = .needsOffice
                        message = "Sign in to \(d.office?.name ?? "your office") again."
                        return
                    }
                    phase = .signingIn
                    cancelSignIn.withLock { $0 = false }
                    let flag = cancelSignIn
                    _ = try await c.signIn(open: openBrowser, cancelled: { flag.withLock { $0 } })
                    keep(c)
                    trace("signed_in", ["how": "browser"])
                }
            }
            guard client === c else { return }
            setting.save(base)
            Notify.ask()
            feed = Feed()
            known = nil
            phase = .connected
            loop = Task { await run() }
        } catch {
            guard client === c else { return }
            phase = .needsOffice
            message = words(error)
            trace("error", ["words": message ?? ""])
        }
    }

    /// Keeps the refresh token in the keychain (one item per office).
    private func keep(_ c: OfficeClient) {
        if let rt = c.tokens?.refreshToken, !rt.isEmpty { keychain.save(account: c.base, secret: rt) }
    }

    private func run() async {
        var attempt = 0
        while !Task.isCancelled, let c = client {
            do {
                if let t = c.tokens, Date().timeIntervalSince1970 >= t.refreshAt {
                    try await c.refresh()
                    keep(c)
                    trace("refreshed", [:])
                }
                switch try await c.feed(since: feed.cursor) {
                case .snapshot(let f): feed = f
                case .changes(let m): feed.apply(m)
                case .unchanged: break
                }
                if Task.isCancelled { return }
                show()
                attempt = 0
                phase = .connected
                message = nil
                try? await Task.sleep(nanoseconds: UInt64(pollSeconds * 1e9))
            } catch OfficeClient.Failure.signInEnded {
                keychain.erase(account: c.base)
                phase = .needsOffice
                message = "Your sign-in ended. Sign in again."
                trace("error", ["words": message ?? ""])
                return
            } catch OfficeClient.Failure.notMember {
                phase = .needsOffice
                message = "You are not a member of this office."
                trace("error", ["words": message ?? ""])
                return
            } catch {
                if Task.isCancelled { return }
                phase = .offline
                message = words(error)
                trace("offline", ["words": message ?? ""])
                let wait = Backoff.delay(attempt: attempt)
                attempt += 1
                try? await Task.sleep(nanoseconds: UInt64(min(wait, pollSeconds) * 1e9))
            }
        }
    }

    /// The menu's summary from the latest feed, and a notification for each ask that started waiting on the person.
    private func show() {
        let s = Summary.make(feed)
        let fresh = Summary.newWaits(before: known, now: s.waitsOnMe)
        if known == nil { trace("summary", Self.describe(s)) }
        known = Set(s.waitsOnMe.map(\.id))
        for w in fresh {
            notify(w)
            trace("new_wait", ["from": w.from, "text": w.text])
        }
        if s != summary {
            summary = s
            if !fresh.isEmpty { trace("summary", Self.describe(s)) }
        }
        updatedAt = Date()
    }

    static func describe(_ s: Summary) -> [String: Any] {
        ["office": s.office, "me": s.me ?? "", "waits_on_me": s.waitsOnMe.count, "my_asks": s.myAsks,
         "coins": s.coins ?? -1, "level": s.level?.n ?? 0, "here": s.here.count,
         "first_wait": s.waitsOnMe.first.map { ["from": $0.from, "text": $0.text] } ?? [:]]
    }

    private func words(_ error: Error) -> String {
        switch error as? OfficeClient.Failure {
        case .words(let w)?: return w
        case .offline(let w)?: return w
        case .signInEnded?: return "Your sign-in ended. Sign in again."
        case .notMember?: return "You are not a member of this office."
        case nil: return error.localizedDescription
        }
    }
}

/// Where the companion keeps the last office's address: the app's settings (check runs use a file of their own).
struct OfficeSetting {
    var load: () -> String?
    var save: (String?) -> Void

    static let appSettings = OfficeSetting(
        load: { UserDefaults.standard.string(forKey: "office") },
        save: { v in
            if let v { UserDefaults.standard.set(v, forKey: "office") } else { UserDefaults.standard.removeObject(forKey: "office") }
        })

    static func file(_ path: String) -> OfficeSetting {
        OfficeSetting(
            load: { (try? String(contentsOfFile: path, encoding: .utf8)).flatMap { $0.isEmpty ? nil : $0 } },
            save: { v in
                if let v { try? v.write(toFile: path, atomically: true, encoding: .utf8) } else { try? FileManager.default.removeItem(atPath: path) }
            })
    }
}
