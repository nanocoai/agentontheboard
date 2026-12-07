import Foundation

/// An office's discovery document, `/.well-known/agent-office` (spec/v0/discovery.schema.json): the parts the
/// companion uses.
public struct Discovery: Decodable, Equatable {
    public struct Office: Decodable, Equatable {
        public var name: String?
    }

    public struct Auth: Decodable, Equatable {
        public var type: String?
        public var issuer: String?
        public var clientId: String?
        public var scopes: [String]?
        /// Which token the office takes as the bearer: "access" (default) or "id".
        public var token: String?
        public var audience: String?

        public init(type: String?, issuer: String?, clientId: String?, scopes: [String]?, token: String?, audience: String?) {
            self.type = type
            self.issuer = issuer
            self.clientId = clientId
            self.scopes = scopes
            self.token = token
            self.audience = audience
        }
    }

    public struct Endpoints: Decodable, Equatable {
        public var feed: String?
        public var actions: String?
        public var live: String?
    }

    public var specVersions: [String]?
    public var office: Office?
    public var auth: Auth?
    public var endpoints: Endpoints?

    public static func decode(_ data: Data) -> Discovery? {
        let d = JSONDecoder()
        d.keyDecodingStrategy = .convertFromSnakeCase
        return try? d.decode(Discovery.self, from: data)
    }

    /// The feed endpoint as an absolute URL.
    public func feedURL(base: String) -> String {
        OfficeURL.resolve(base: base, ref: endpoints?.feed ?? "/v0/feed")
    }

    /// Why this office cannot be used by the companion, in plain words, or nil. Endpoints must be on the office's
    /// own host over https (plain http only on this computer): a token never goes anywhere else.
    public func problem(base: String) -> String? {
        if let v = specVersions, !v.isEmpty, !v.contains(where: { $0.hasPrefix("agent-office-feed/0.") }) {
            return "This office speaks a newer version (\(v.joined(separator: ", "))). Update the companion."
        }
        let feed = feedURL(base: base)
        if !OfficeURL.mayCarryToken(base: base, url: feed) {
            return "The office lists its feed on another host or without https (\(OfficeURL.origin(feed)))."
        }
        let type = auth?.type ?? "oidc"
        if type != "none" && type != "oidc" { return "This office signs in with \(type), which the companion does not know." }
        if type == "oidc" && ((auth?.issuer ?? "").isEmpty || (auth?.clientId ?? "").isEmpty) {
            return "The office does not say how to sign in (no issuer or client id)."
        }
        return nil
    }

    /// True for a demo office without sign-in.
    public var withoutSignIn: Bool { (auth?.type ?? "oidc") == "none" }
}
