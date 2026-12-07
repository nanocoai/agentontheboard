import Foundation

/// Talks to one office: discovery, sign-in, token renewal and the feed (spec/docs/transport.md). The companion
/// polls the feed (`GET /v0/feed?since=<cursor>`) instead of keeping the live socket open, so it never shows as
/// watching the office.
public final class OfficeClient: @unchecked Sendable {
    public enum Failure: Error, Equatable {
        /// In plain words, for the person.
        case words(String)
        /// The sign-in ended and cannot be renewed: sign in again.
        case signInEnded
        /// The office or the network did not answer (try again later).
        case offline(String)
        /// The person may not read this office (403).
        case notMember
    }

    public enum FeedAnswer {
        case snapshot(Feed)
        case changes(Feed.Message)
        case unchanged
    }

    public let base: String
    public private(set) var discovery: Discovery?
    public var tokens: OIDC.Tokens?
    private var meta: OIDC.Metadata?
    private let session: URLSession
    public var userAgent = "AgentOfficeCompanion/0.1"

    public init(base: String, session: URLSession = .shared) {
        self.base = base
        self.session = session
    }

    // MARK: discovery and sign-in

    public func discover() async throws -> Discovery {
        let url = base + "/.well-known/agent-office"
        let (status, data) = try await get(url, bearer: nil)
        guard status == 200, let d = Discovery.decode(data) else {
            throw Failure.words(status == 404 ? "There is no office at \(base)." : "The office's address did not answer as an office (\(status)).")
        }
        if let p = d.problem(base: base) { throw Failure.words(p) }
        discovery = d
        return d
    }

    public func metadata() async throws -> OIDC.Metadata {
        if let meta { return meta }
        guard let auth = discovery?.auth, let issuer = auth.issuer else { throw Failure.words("The office does not say how to sign in.") }
        if !OIDC.isSecure(issuer) { throw Failure.words("The office's sign-in provider (\(issuer)) does not use https.") }
        let (status, data) = try await get(trimSlash(issuer) + "/.well-known/openid-configuration", bearer: nil)
        guard status == 200, let m = OIDC.Metadata.decode(data) else {
            throw Failure.words("Cannot read the sign-in provider's settings (\(status)).")
        }
        if let p = m.problem(issuer: issuer) { throw Failure.words(p) }
        meta = m
        return m
    }

    /// Signs in in the browser: `open` shows the person the provider's page (the system browser; tests answer it
    /// themselves). `cancelled` stops the wait.
    public func signIn(open: @escaping (String) async -> Void,
                       cancelled: @escaping @Sendable () -> Bool = { false }) async throws -> OIDC.Tokens {
        guard let auth = discovery?.auth, let issuer = auth.issuer, let clientId = auth.clientId else {
            throw Failure.words("The office does not say how to sign in.")
        }
        let m = try await metadata()
        let loop: Loopback
        do { loop = try Loopback() } catch { throw Failure.words("Cannot open a local address for the sign-in to come back to.") }
        defer { loop.close() }
        let verifier = OIDC.randomB64url(64), state = OIDC.randomB64url(24), nonce = OIDC.randomB64url(24)
        let redirect = loop.redirect
        await open(OIDC.authorizationURL(endpoint: m.authorizationEndpoint!, auth: auth, redirect: redirect,
                                         state: state, nonce: nonce, verifier: verifier))
        let back: OIDC.Callback = await withCheckedContinuation { cont in
            DispatchQueue.global().async {
                cont.resume(returning: loop.wait(state: state, issuer: issuer, cancelled: cancelled))
            }
        }
        guard case .code(let code) = back else {
            if case .failed(let why) = back { throw Failure.words(why) }
            throw Failure.words("The sign-in did not come back.")
        }
        let body = OIDC.formBody([("grant_type", "authorization_code"), ("code", code), ("redirect_uri", redirect),
                                  ("client_id", clientId), ("code_verifier", verifier)])
        let (status, data) = try await post(m.tokenEndpoint!, form: body)
        switch OIDC.tokens(status: status, body: data, issuer: issuer, clientId: clientId, nonce: nonce,
                           now: Date().timeIntervalSince1970) {
        case .success(let t):
            tokens = t
            return t
        case .failure(.refused(let why)): throw Failure.words(why)
        case .failure(.expired): throw Failure.signInEnded
        }
    }

    /// New tokens for the refresh token (kept or given). Throws `signInEnded` when the provider refuses it.
    @discardableResult
    public func refresh(with refreshToken: String? = nil) async throws -> OIDC.Tokens {
        guard let auth = discovery?.auth, let issuer = auth.issuer, let clientId = auth.clientId else {
            throw Failure.words("The office does not say how to sign in.")
        }
        let rt = refreshToken ?? tokens?.refreshToken ?? ""
        if rt.isEmpty { throw Failure.signInEnded }
        let m = try await metadata()
        let body = OIDC.formBody([("grant_type", "refresh_token"), ("refresh_token", rt), ("client_id", clientId)])
        let (status, data) = try await post(m.tokenEndpoint!, form: body)
        switch OIDC.tokens(status: status, body: data, issuer: issuer, clientId: clientId, nonce: "",
                           previousRefresh: rt, now: Date().timeIntervalSince1970) {
        case .success(let t):
            tokens = t
            return t
        case .failure(.expired): throw Failure.signInEnded
        case .failure(.refused(let why)): throw Failure.words(why)
        }
    }

    // MARK: the feed

    /// The whole snapshot, or what changed since `cursor`. Renews the sign-in once on a 401.
    public func feed(since cursor: String?) async throws -> FeedAnswer {
        guard let d = discovery else { throw Failure.words("Not connected.") }
        var url = d.feedURL(base: base)
        if let cursor, !cursor.isEmpty {
            url += (url.contains("?") ? "&" : "?") + "since=" + OIDC.encode(cursor)
        }
        var (status, data) = try await get(url, bearer: bearer())
        if status == 401 && !d.withoutSignIn {
            try await refresh()
            (status, data) = try await get(url, bearer: bearer())
        }
        switch status {
        case 200:
            if cursor != nil, let m = Feed.Message.decode(data), m.full != nil || m.replace != nil || m.t == "feed" {
                return .changes(m)
            }
            guard let f = Feed.decode(data) else { throw Failure.offline("The office sent a feed the companion cannot read.") }
            return .snapshot(f)
        case 304: return .unchanged
        case 401: throw Failure.signInEnded
        case 403: throw Failure.notMember
        case 429: throw Failure.offline("The office asks to wait (too many requests).")
        default: throw Failure.offline("The office answered \(status).")
        }
    }

    private func bearer() -> String? {
        if discovery?.withoutSignIn == true { return nil }
        guard let t = tokens else { return nil }
        let b = t.bearer(discovery?.auth?.token)
        return b.isEmpty ? nil : b
    }

    // MARK: requests

    private func get(_ url: String, bearer: String?) async throws -> (Int, Data) {
        guard let u = URL(string: url) else { throw Failure.words("Not a web address: \(url)") }
        var r = URLRequest(url: u, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
        r.setValue("application/json", forHTTPHeaderField: "Accept")
        r.setValue(userAgent, forHTTPHeaderField: "User-Agent")
        if let bearer {
            // a token goes only to the office's own host, over https (or plain http on this computer)
            guard OfficeURL.mayCarryToken(base: base, url: url) else { throw Failure.words("Refused to send the sign-in to \(OfficeURL.origin(url)).") }
            r.setValue("Bearer \(bearer)", forHTTPHeaderField: "Authorization")
        }
        return try await send(r)
    }

    private func post(_ url: String, form: String) async throws -> (Int, Data) {
        guard let u = URL(string: url) else { throw Failure.words("Not a web address: \(url)") }
        var r = URLRequest(url: u, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
        r.httpMethod = "POST"
        r.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        r.setValue("application/json", forHTTPHeaderField: "Accept")
        r.setValue(userAgent, forHTTPHeaderField: "User-Agent")
        r.httpBody = Data(form.utf8)
        return try await send(r)
    }

    private func send(_ r: URLRequest) async throws -> (Int, Data) {
        do {
            let (data, resp) = try await session.data(for: r)
            return ((resp as? HTTPURLResponse)?.statusCode ?? 0, data)
        } catch {
            throw Failure.offline("\(r.url?.host ?? "The office") did not answer: \(error.localizedDescription)")
        }
    }
}
