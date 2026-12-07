import CryptoKit
import Foundation
import Security

/// Sign-in with the office's identity provider, as the Godot app does it (client/app/net/oidc_client.gd,
/// spec/docs/auth.md): OpenID Connect, Authorization Code with PKCE (S256), a public client, in the system
/// browser, back to a loopback address this app listens on for the sign-in only (RFC 8252). The pieces here are
/// plain functions; the app does the waiting and the requests.
public enum OIDC {
    public static let callbackPath = "/callback"

    /// The provider's metadata (.well-known/openid-configuration): the parts the sign-in needs.
    public struct Metadata: Decodable, Equatable {
        public var issuer: String?
        public var authorizationEndpoint: String?
        public var tokenEndpoint: String?
        public var codeChallengeMethodsSupported: [String]?

        public static func decode(_ data: Data) -> Metadata? {
            let d = JSONDecoder()
            d.keyDecodingStrategy = .convertFromSnakeCase
            return try? d.decode(Metadata.self, from: data)
        }

        /// Why these settings cannot be used for this issuer, in plain words, or nil.
        public func problem(issuer expected: String) -> String? {
            if trimSlash(issuer ?? "") != trimSlash(expected) {
                return "The sign-in provider names another issuer (\(issuer ?? "none"))."
            }
            for (name, url) in [("authorization endpoint", authorizationEndpoint), ("token endpoint", tokenEndpoint)] {
                if !OIDC.isSecure(url ?? "") { return "The sign-in provider's \(name) is missing or not https." }
            }
            if !(codeChallengeMethodsSupported ?? ["S256"]).contains("S256") {
                return "The sign-in provider does not offer PKCE with S256."
            }
            return nil
        }
    }

    /// The tokens of a sign-in. Times are Unix seconds on this computer's clock.
    public struct Tokens: Equatable {
        public var accessToken: String
        public var idToken: String
        public var refreshToken: String
        public var expiresAt: Double
        public var refreshAt: Double

        /// The bearer for the office: the ID token when the office takes it ("token": "id"), else the access token.
        public func bearer(_ which: String?) -> String {
            if which == "id" && !idToken.isEmpty { return idToken }
            return accessToken.isEmpty ? idToken : accessToken
        }
    }

    /// https, or plain http on this computer (tests and development).
    public static func isSecure(_ url: String) -> Bool {
        guard let p = OfficeURL.parse(url) else { return false }
        return p.scheme == "https" || (p.scheme == "http" && OfficeURL.isLoopback(p.host))
    }

    public static func randomB64url(_ n: Int) -> String {
        var bytes = [UInt8](repeating: 0, count: n)
        if SecRandomCopyBytes(kSecRandomDefault, n, &bytes) != errSecSuccess {
            var g = SystemRandomNumberGenerator()
            bytes = (0..<n).map { _ in UInt8.random(in: 0...255, using: &g) }
        }
        return b64url(Data(bytes))
    }

    public static func b64url(_ data: Data) -> String {
        data.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }

    /// The S256 code challenge of a verifier.
    public static func challenge(_ verifier: String) -> String {
        b64url(Data(SHA256.hash(data: Data(verifier.utf8))))
    }

    /// The authorization request's URL.
    public static func authorizationURL(endpoint: String, auth: Discovery.Auth, redirect: String, state: String,
                                        nonce: String, verifier: String) -> String {
        var q: [(String, String)] = [
            ("response_type", "code"), ("client_id", auth.clientId ?? ""), ("redirect_uri", redirect),
            ("scope", (auth.scopes ?? ["openid", "email", "profile", "offline_access"]).joined(separator: " ")),
            ("state", state), ("nonce", nonce), ("code_challenge", challenge(verifier)), ("code_challenge_method", "S256"),
        ]
        if let a = auth.audience, !a.isEmpty { q.append(("audience", a)) }
        return endpoint + (endpoint.contains("?") ? "&" : "?") + formBody(q)
    }

    public static func formBody(_ pairs: [(String, String)]) -> String {
        pairs.map { k, v in encode(k) + "=" + encode(v) }.joined(separator: "&")
    }

    /// Percent-encodes everything but letters, digits and "-._~" (a query value or a form field).
    public static func encode(_ s: String) -> String {
        var allowed = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789")
        allowed.insert(charactersIn: "-._~")
        return s.addingPercentEncoding(withAllowedCharacters: allowed) ?? ""
    }

    /// A query string as a dictionary (the first value of a name wins; "+" is a space).
    public static func query(_ s: String) -> [String: String] {
        var out: [String: String] = [:]
        for pair in s.split(separator: "&") {
            let kv = pair.split(separator: "=", maxSplits: 1, omittingEmptySubsequences: false)
            let decode = { (x: Substring) in
                String(x).replacingOccurrences(of: "+", with: " ").removingPercentEncoding ?? String(x)
            }
            let k = decode(kv[0])
            if out[k] == nil { out[k] = kv.count > 1 ? decode(kv[1]) : "" }
        }
        return out
    }

    /// What a request to the loopback address means for the sign-in in progress.
    public enum Callback: Equatable {
        case code(String)
        /// Not this sign-in (an old tab, another request): answer it and keep waiting.
        case notOurs
        case failed(String)
    }

    /// Judges one request to the loopback address: the request's method and target (path and query). Answers the
    /// HTTP status and the words for the browser's page, and what it means (nil: keep waiting).
    public static func judgeCallback(method: String, target: String, state: String,
                                     issuer: String) -> (status: Int, words: String, result: Callback) {
        let path = target.split(separator: "?", maxSplits: 1).first.map(String.init) ?? ""
        if method != "GET" || path != callbackPath { return (404, "Not found.", .notOurs) }
        let q = query(target.contains("?") ? String(target.split(separator: "?", maxSplits: 1)[1]) : "")
        if q["state"] != state {
            return (400, "This sign-in is not the one the Agent Office companion is waiting for. Go back to the app.", .notOurs)
        }
        if let iss = q["iss"], trimSlash(iss) != trimSlash(issuer) {
            return (400, "The sign-in came back from another provider.", .failed("The sign-in came back from another provider (\(iss))."))
        }
        if let error = q["error"] {
            let why = String((q["error_description"] ?? error).prefix(200))
            return (200, "The sign-in did not go through. You can close this tab.", .failed("The sign-in did not go through: \(why)"))
        }
        guard let code = q["code"], !code.isEmpty else {
            return (400, "The sign-in came back without a code.", .failed("The sign-in came back without a code."))
        }
        return (200, "You are signed in. You can close this tab.", .code(code))
    }

    /// The browser's page for a loopback answer.
    public static func page(_ words: String) -> String {
        let safe = words.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
        return "<!doctype html><meta charset=utf-8><title>Agent Office</title><body style=\"font: 16px system-ui; "
            + "margin: 4em auto; max-width: 30em; color: #223\"><h2>Agent Office</h2><p>\(safe)</p>"
    }

    public enum Failure: Error, Equatable {
        /// The provider no longer takes the refresh token: sign in again.
        case expired
        case refused(String)
    }

    /// Tokens from the token endpoint's answer, checked: there is a token; an ID token is for this issuer and
    /// client (and this sign-in's nonce). `previousRefresh` is kept when the provider does not send a new one.
    public static func tokens(status: Int, body: Data, issuer: String, clientId: String, nonce: String,
                              previousRefresh: String = "", now: Double) -> Result<Tokens, Failure> {
        let json = (try? JSONSerialization.jsonObject(with: body)) as? [String: Any]
        if !previousRefresh.isEmpty && (status == 400 || status == 401) { return .failure(.expired) }
        guard let d = json else { return .failure(.refused("The sign-in provider did not answer with tokens (\(status)).")) }
        if !(200..<300).contains(status) {
            let why = (d["error_description"] as? String) ?? (d["error"] as? String) ?? String(status)
            return .failure(.refused("The sign-in provider refused: \(why.prefix(200))"))
        }
        let access = d["access_token"] as? String ?? ""
        let id = d["id_token"] as? String ?? ""
        if access.isEmpty && id.isEmpty { return .failure(.refused("The sign-in provider sent no token.")) }
        var life = (d["expires_in"] as? Double) ?? Double(d["expires_in"] as? Int ?? 3600)
        if !id.isEmpty {
            let c = jwtClaims(id)
            let auds: [String] = (c["aud"] as? [String]) ?? [(c["aud"] as? String) ?? ""]
            if trimSlash(c["iss"] as? String ?? "") != trimSlash(issuer) || !auds.contains(clientId) {
                return .failure(.refused("The sign-in provider sent an ID token for someone else."))
            }
            if !nonce.isEmpty && (c["nonce"] as? String) != nonce {
                return .failure(.refused("The sign-in provider sent an ID token from another sign-in."))
            }
            // an office may take the ID token as the bearer: its own lifetime counts too (exp - iat, so a clock
            // difference with the provider does not matter)
            if let exp = number(c["exp"]), let iat = number(c["iat"]) { life = min(life, exp - iat) }
        }
        life = max(life, 10)
        let refresh = (d["refresh_token"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? previousRefresh
        return .success(Tokens(accessToken: access, idToken: id, refreshToken: refresh, expiresAt: now + life,
                               refreshAt: now + max(life * 0.75, life - 60)))
    }

    /// The claims of a JWT, decoded (not checked: the office checks the signature).
    public static func jwtClaims(_ jwt: String) -> [String: Any] {
        let parts = jwt.split(separator: ".", omittingEmptySubsequences: false)
        guard parts.count == 3 else { return [:] }
        var b64 = parts[1].replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        while b64.count % 4 != 0 { b64 += "=" }
        guard let data = Data(base64Encoded: b64),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return [:] }
        return obj
    }

    static func number(_ v: Any?) -> Double? {
        if let d = v as? Double { return d }
        if let i = v as? Int { return Double(i) }
        return nil
    }
}

func trimSlash(_ s: String) -> String {
    s.hasSuffix("/") ? String(s.dropLast()) : s
}
