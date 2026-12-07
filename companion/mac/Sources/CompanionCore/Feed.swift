import Foundation

/// The parts of an office's feed (spec/v0/feed.schema.json) the companion shows. Unknown and missing parts are
/// fine: every field is optional, as clients must cope with empty or missing optional sections.
public struct Feed: Decodable {
    public struct Viewer: Decodable, Equatable {
        public var person: String?
    }

    public struct Office: Decodable, Equatable {
        public var name: String?
    }

    public struct Person: Decodable, Equatable {
        public var id: String
        public var kind: String?
        public var name: String?
        public var owner: String?
    }

    public struct Presence: Decodable, Equatable {
        public var state: String?
        public var activity: String?
        public var watching: Bool?
    }

    public struct Subject: Decodable, Equatable {
        public var title: String?
    }

    public struct Wait: Decodable, Equatable {
        public var id: String
        public var from: String?
        public var to: [String]?
        public var since: String?
        public var kind: String?
        public var subject: Subject?
        public var text: String?
        public var redacted: Bool?
    }

    public struct Level: Decodable, Equatable {
        public var n: Int?
        public var name: String?
        public var progress: Double?
    }

    public struct Score: Decodable, Equatable {
        public var xp: Int?
        public var coins: Int?
        public var level: Level?
    }

    public var cursor: String?
    public var viewer: Viewer?
    public var office: Office?
    public var people: [Person]?
    public var presence: [String: Presence]?
    public var waits: [Wait]?
    public var scores: [String: Score]?

    public init() {}

    public static func decode(_ data: Data) -> Feed? {
        try? JSONDecoder().decode(Feed.self, from: data)
    }

    /// Applies a `feed` message (from GET /v0/feed?since=<cursor> or the live socket): a whole new snapshot
    /// (`full`), or top-level sections that replace this copy's. Events are not kept (the companion shows none).
    public mutating func apply(_ m: Message) {
        if let full = m.full {
            self = full
        } else if let r = m.replace {
            if let v = r.office { office = v }
            if let v = r.people { people = v }
            if let v = r.presence { presence = v }
            if let v = r.waits { waits = v }
            if let v = r.scores { scores = v }
        }
        cursor = m.cursor ?? cursor
    }

    /// A `feed` message (spec/v0/live.schema.json).
    public struct Message: Decodable {
        public struct Sections: Decodable {
            public var office: Office?
            public var people: [Person]?
            public var presence: [String: Presence]?
            public var waits: [Wait]?
            public var scores: [String: Score]?
        }

        public var t: String?
        public var cursor: String?
        public var full: Feed?
        public var replace: Sections?

        public static func decode(_ data: Data) -> Message? {
            try? JSONDecoder().decode(Message.self, from: data)
        }
    }
}
