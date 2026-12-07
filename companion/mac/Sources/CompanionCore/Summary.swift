import Foundation

/// What the menu shows, made from a feed: the asks waiting on you (oldest first), your coins and level, and who is
/// in now (working first, people before agents).
public struct Summary: Equatable {
    public struct WaitLine: Equatable, Identifiable {
        public var id: String
        public var fromId: String
        public var from: String
        public var text: String
        public var since: Date?
    }

    public struct Here: Equatable, Identifiable {
        public var id: String
        public var name: String
        public var working: Bool
        public var agent: Bool
        public var activity: String?
    }

    public var office: String = ""
    public var me: String?
    public var myName: String?
    public var waitsOnMe: [WaitLine] = []
    /// Asks of yours that wait on others.
    public var myAsks = 0
    public var coins: Int?
    public var level: Feed.Level?
    public var here: [Here] = []

    public init() {}

    public static func make(_ f: Feed) -> Summary {
        var s = Summary()
        s.office = f.office?.name ?? ""
        let me = f.viewer?.person
        s.me = me
        var names: [String: String] = [:]
        var agents = Set<String>()
        for p in f.people ?? [] {
            names[p.id] = (p.name?.isEmpty == false) ? p.name! : p.id
            if p.kind == "agent" { agents.insert(p.id) }
        }
        if let me { s.myName = names[me] ?? me }
        let waits = f.waits ?? []
        if let me {
            s.waitsOnMe = waits.filter { ($0.to ?? []).contains(me) }.map { w in
                let from = w.from ?? ""
                return WaitLine(id: w.id, fromId: from, from: names[from] ?? (from.isEmpty ? "Someone" : from),
                                text: line(w), since: w.since.flatMap(date))
            }.sorted { ($0.since ?? .distantFuture) < ($1.since ?? .distantFuture) }
            s.myAsks = waits.filter { $0.from == me }.count
            let score = f.scores?[me]
            s.coins = score?.coins
            s.level = score?.level
        }
        for (id, pr) in f.presence ?? [:] where id != me {
            guard let state = pr.state, state == "working" || state == "around" else { continue }
            s.here.append(Here(id: id, name: names[id] ?? id, working: state == "working", agent: agents.contains(id),
                               activity: (pr.activity?.isEmpty == false) ? pr.activity : nil))
        }
        s.here.sort {
            if $0.working != $1.working { return $0.working }
            if $0.agent != $1.agent { return !$0.agent }
            return $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending
        }
        return s
    }

    /// One line for an ask: its words, else its subject's title, else what kind of ask it is.
    static func line(_ w: Feed.Wait) -> String {
        if let t = w.text, !t.isEmpty { return t }
        if let t = w.subject?.title, !t.isEmpty { return t }
        if w.redacted == true { return "A private ask" }
        switch w.kind {
        case "review": return "A review"
        case "answer", "question": return "A question"
        default: return "An ask"
        }
    }

    /// The asks on you in `now` that were not in `before` (ids). Nothing when there was no `before` (the first
    /// feed after a start or a sign-in): only asks that arrive while the companion runs are news.
    public static func newWaits(before: Set<String>?, now: [WaitLine]) -> [WaitLine] {
        guard let before else { return [] }
        return now.filter { !before.contains($0.id) }
    }

    /// How long ago, in the office's short words: "now", "4 min", "3 h", "2 d".
    public static func ago(_ seconds: Double) -> String {
        if seconds < 60 { return "now" }
        if seconds < 3600 { return "\(Int(seconds / 60)) min" }
        if seconds < 86400 { return "\(Int(seconds / 3600)) h" }
        return "\(Int(seconds / 86400)) d"
    }

    static func date(_ s: String) -> Date? {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = f.date(from: s) { return d }
        f.formatOptions = [.withInternetDateTime]
        return f.date(from: s)
    }
}

/// Waiting between tries after an error: 1, 2, 4, 8, 15, then 30 seconds, each with up to a quarter more at random
/// (spec/docs/transport.md).
public enum Backoff {
    public static let steps: [Double] = [1, 2, 4, 8, 15, 30]

    public static func delay(attempt: Int, random: Double = Double.random(in: 0...1)) -> Double {
        let base = steps[min(max(attempt, 0), steps.count - 1)]
        return base * (1 + 0.25 * min(max(random, 0), 1))
    }
}
