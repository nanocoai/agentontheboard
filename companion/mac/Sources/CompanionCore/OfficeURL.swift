import Foundation

/// Office addresses, with the same rules as the Godot app (client/app/net/office_url.gd): what a person types
/// becomes an office's base URL, endpoints resolve against it, and sign-in tokens only go to the office's own host,
/// over https (plain http only to this computer).
public enum OfficeURL {
    /// Hosts that are this computer: plain http is allowed for them only.
    public static let loopback: Set<String> = ["127.0.0.1", "localhost", "[::1]"]

    public struct Parts: Equatable {
        public var scheme: String
        public var host: String
        public var port: Int      // 0 when the URL gives none
        public var path: String

        public init(scheme: String, host: String, port: Int, path: String) {
            self.scheme = scheme
            self.host = host
            self.port = port
            self.path = path
        }
    }

    /// What a person typed ("office.example.com", "https://example.com/office/") as a base URL (scheme, host,
    /// port, path; no query, no trailing slash), or the reason in plain words why it cannot be an office.
    public static func fromInput(_ text: String) -> (url: String, error: String) {
        var s = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if s.isEmpty { return ("", "Type your office's address.") }
        if s.unicodeScalars.contains(where: { $0.value <= 32 || $0.value == 127 }) {
            return ("", "An office address has no spaces.")
        }
        if !s.contains("://") { s = "https://" + s }
        guard let p = parse(s) else { return ("", "That is not a web address.") }
        if p.scheme != "https" && p.scheme != "http" { return ("", "An office address starts with https://.") }
        if p.scheme == "http" && !isLoopback(p.host) {
            return ("", "Use an https address. Plain http is only for an office on this computer.")
        }
        var path = p.path
        if path.hasSuffix("/.well-known/agent-office") { path.removeLast("/.well-known/agent-office".count) }
        while path.hasSuffix("/") { path.removeLast() }
        return (originOf(p) + path, "")
    }

    /// The parts of an absolute http(s) or ws(s) URL, or nil. The host is lowercase (an IPv6 address keeps its
    /// brackets). A URL with a user name or password is refused (it could hide the real host from a person).
    public static func parse(_ url: String) -> Parts? {
        guard let sep = url.range(of: "://"), sep.lowerBound > url.startIndex else { return nil }
        let scheme = url[..<sep.lowerBound].lowercased()
        guard ["http", "https", "ws", "wss"].contains(scheme) else { return nil }
        var rest = String(url[sep.upperBound...])
        for cut in ["?", "#"] {
            if let c = rest.range(of: cut) { rest = String(rest[..<c.lowerBound]) }
        }
        let authority: String
        let path: String
        if let slash = rest.firstIndex(of: "/") {
            authority = String(rest[..<slash])
            path = String(rest[slash...])
        } else {
            authority = rest
            path = ""
        }
        if authority.isEmpty || authority.contains("@") || authority.contains("\\") { return nil }
        var host = authority
        var port = 0
        if authority.hasPrefix("[") {
            guard let close = authority.firstIndex(of: "]") else { return nil }
            host = String(authority[...close])
            let after = authority[authority.index(after: close)...]
            if !after.isEmpty {
                guard after.hasPrefix(":"), let n = Int(after.dropFirst()), !after.dropFirst().isEmpty else { return nil }
                port = n
            }
        } else if authority.contains(":") {
            let bits = authority.split(separator: ":", omittingEmptySubsequences: false)
            guard bits.count == 2, let n = Int(bits[1]) else { return nil }
            host = String(bits[0])
            port = n
        }
        host = host.lowercased()
        if host.isEmpty || port < 0 || port > 65535 { return nil }
        if !host.hasPrefix("[") {
            let allowed = Set("abcdefghijklmnopqrstuvwxyz0123456789.-")
            if !host.allSatisfy({ allowed.contains($0) }) { return nil }
        }
        return Parts(scheme: scheme, host: host, port: port, path: path)
    }

    public static func isLoopback(_ host: String) -> Bool { loopback.contains(host) }

    /// scheme://host[:port], without a port that is the scheme's default.
    public static func originOf(_ p: Parts) -> String {
        let defaultPort = (p.scheme == "https" || p.scheme == "wss") ? 443 : 80
        return "\(p.scheme)://\(p.host)" + (p.port == 0 || p.port == defaultPort ? "" : ":\(p.port)")
    }

    /// The origin (scheme://host[:port]) of a URL, or "".
    public static func origin(_ url: String) -> String {
        guard let p = parse(url) else { return "" }
        return originOf(p)
    }

    /// An endpoint the office lists (absolute, or a path on the office's server) as an absolute URL.
    public static func resolve(base: String, ref: String) -> String {
        if ref.contains("://") { return ref }
        return ref.hasPrefix("/") ? origin(base) + ref : base + "/" + ref
    }

    /// True when `url` may carry the office's sign-in: the same host as the base, over https or wss (or plain http
    /// and ws for an office on this computer). Another host never gets a token.
    public static func mayCarryToken(base: String, url: String) -> Bool {
        guard let b = parse(base), let u = parse(url), b.host == u.host else { return false }
        if u.scheme == "https" || u.scheme == "wss" { return true }
        return isLoopback(u.host)
    }
}
