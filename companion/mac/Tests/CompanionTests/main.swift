// Checks CompanionCore: office addresses, discovery, the sign-in's pieces (PKCE, the loopback answer, tokens), the
// feed and its changes against the spec's own sample feed, the menu's summary, new-ask notices, the loopback
// address over real sockets and the keychain in a keychain file of its own (never the login keychain).
//   swift run CompanionTests            (TEST_VERBOSE=1 prints every check)
import CompanionCore
import Foundation
import Security

var checks = 0
var failed = 0
let verbose = ProcessInfo.processInfo.environment["TEST_VERBOSE"] == "1"

func check(_ ok: Bool, _ what: @autoclosure () -> String) {
    checks += 1
    if !ok {
        failed += 1
        print("FAIL: \(what())")
    } else if verbose {
        print("ok: \(what())")
    }
}

let repo = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
    .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()

// MARK: office addresses

func url(_ s: String) -> String { OfficeURL.fromInput(s).url }
func err(_ s: String) -> String { OfficeURL.fromInput(s).error }

check(url("office.example.com") == "https://office.example.com", "a bare host becomes https")
check(url("  https://Example.COM/office/  ") == "https://example.com/office", "lowercase host, no trailing slash")
check(url("https://example.com:443/.well-known/agent-office") == "https://example.com", "the discovery path and the default port go")
check(url("http://127.0.0.1:8787/") == "http://127.0.0.1:8787", "plain http on this computer")
check(url("http://localhost:3000") == "http://localhost:3000", "plain http on localhost")
check(!err("http://example.com").isEmpty, "plain http elsewhere is refused")
check(!err("https://user@evil.example").isEmpty, "a user name in the address is refused")
check(!err("").isEmpty && !err("a b").isEmpty && !err("ftp://example.com").isEmpty, "empty, spaces and other schemes are refused")
check(OfficeURL.parse("https://[::1]:8443/x") == OfficeURL.Parts(scheme: "https", host: "[::1]", port: 8443, path: "/x"), "IPv6 with a port")
check(OfficeURL.parse("https://exa_mple.com") == nil && OfficeURL.parse("https://a.com:99999") == nil, "bad hosts and ports")
check(OfficeURL.resolve(base: "https://a.com/office", ref: "/v0/feed") == "https://a.com/v0/feed", "an endpoint path resolves on the host")
check(OfficeURL.resolve(base: "https://a.com/office", ref: "v0/feed") == "https://a.com/office/v0/feed", "a relative endpoint resolves under the base")
check(OfficeURL.mayCarryToken(base: "https://a.com", url: "https://a.com/v0/feed"), "a token goes to the office's own host")
check(!OfficeURL.mayCarryToken(base: "https://a.com", url: "https://b.com/v0/feed"), "never to another host")
check(!OfficeURL.mayCarryToken(base: "https://a.com", url: "http://a.com/v0/feed"), "never over plain http")
check(OfficeURL.mayCarryToken(base: "http://127.0.0.1:9", url: "http://127.0.0.1:9/v0/feed"), "plain http on this computer is fine")

// MARK: discovery

let sampleDiscovery = try! Data(contentsOf: repo.appendingPathComponent("spec/v0/examples/discovery.sample.json"))
let disc = Discovery.decode(sampleDiscovery)
check(disc?.office?.name == "Example Office" && disc?.auth?.clientId == "agent-office-app", "the spec's sample discovery decodes")
check(disc?.problem(base: "https://office.example.com") == nil, "and is usable")
check(disc?.feedURL(base: "https://office.example.com") == "https://office.example.com/v0/feed", "its feed endpoint")
func discovery(_ json: String) -> Discovery? { Discovery.decode(Data(json.utf8)) }
check(discovery(#"{"auth":{"type":"oidc","issuer":"https://id.example","client_id":"x"},"endpoints":{"feed":"https://evil.example/v0/feed"}}"#)?
    .problem(base: "https://office.example.com") != nil, "a feed on another host is refused")
check(discovery(#"{"auth":{"type":"oidc","client_id":"x"}}"#)?.problem(base: "https://o.example") != nil, "no issuer: refused")
check(discovery(#"{"spec_versions":["agent-office-feed/1.0"],"auth":{"type":"none"}}"#)?.problem(base: "https://o.example") != nil,
      "a newer feed version: refused")
check(discovery(#"{"auth":{"type":"none"}}"#)?.withoutSignIn == true, "a demo office without sign-in")

// MARK: sign-in pieces

check(OIDC.challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk") == "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
      "PKCE S256: the RFC 7636 example")
let r1 = OIDC.randomB64url(32)
check(r1.count == 43 && !r1.contains("=") && !r1.contains("+") && !r1.contains("/") && r1 != OIDC.randomB64url(32),
      "random values: base64url, no padding, different each time")
let q = OIDC.query("a=1&b=x%20y&c=+z&a=2&d")
check(q["a"] == "1" && q["b"] == "x y" && q["c"] == " z" && q["d"] == "", "query strings: first value wins, + is a space")
let auth = Discovery.Auth(type: "oidc", issuer: "https://id.example", clientId: "app", scopes: ["openid", "offline_access"],
                          token: nil, audience: "office-api")
let authURL = OIDC.authorizationURL(endpoint: "https://id.example/auth", auth: auth, redirect: "http://127.0.0.1:5000/callback",
                                    state: "st", nonce: "nn", verifier: "v")
let aq = OIDC.query(String(authURL.split(separator: "?")[1]))
check(aq["response_type"] == "code" && aq["code_challenge_method"] == "S256" && aq["code_challenge"] == OIDC.challenge("v")
      && aq["redirect_uri"] == "http://127.0.0.1:5000/callback" && aq["scope"] == "openid offline_access"
      && aq["audience"] == "office-api" && aq["state"] == "st" && aq["nonce"] == "nn", "the authorization request")
check(authURL.contains("redirect_uri=http%3A%2F%2F127.0.0.1%3A5000%2Fcallback"), "its redirect is encoded")

var j = OIDC.judgeCallback(method: "GET", target: "/favicon.ico", state: "s", issuer: "https://id.example")
check(j.status == 404 && j.result == .notOurs, "another path: 404, keep waiting")
j = OIDC.judgeCallback(method: "GET", target: "/callback?state=old&code=c", state: "s", issuer: "https://id.example")
check(j.status == 400 && j.result == .notOurs, "another sign-in's state: refused, keep waiting")
j = OIDC.judgeCallback(method: "GET", target: "/callback?state=s&code=c&iss=https%3A%2F%2Fevil.example", state: "s", issuer: "https://id.example")
check(j.result == .failed("The sign-in came back from another provider (https://evil.example)."), "another provider's iss: failed")
j = OIDC.judgeCallback(method: "GET", target: "/callback?state=s&error=access_denied&error_description=No+thanks", state: "s",
                       issuer: "https://id.example")
check(j.result == .failed("The sign-in did not go through: No thanks"), "the provider's refusal, in its words")
j = OIDC.judgeCallback(method: "GET", target: "/callback?state=s", state: "s", issuer: "https://id.example")
check(j.result == .failed("The sign-in came back without a code."), "no code: failed")
j = OIDC.judgeCallback(method: "GET", target: "/callback?state=s&code=abc&iss=https%3A%2F%2Fid.example%2F", state: "s",
                       issuer: "https://id.example")
check(j.status == 200 && j.result == .code("abc"), "this sign-in: the code")
check(OIDC.page("<b>&</b>").contains("&lt;b&gt;&amp;&lt;/b&gt;"), "the page escapes its words")

func jwt(_ claims: [String: Any]) -> String {
    let body = try! JSONSerialization.data(withJSONObject: claims)
    return "eyJhbGciOiJub25lIn0." + OIDC.b64url(body) + ".sig"
}
func answer(_ d: [String: Any]) -> Data { try! JSONSerialization.data(withJSONObject: d) }
let now = 1_000_000.0
let idt = jwt(["iss": "https://id.example/", "aud": ["app", "other"], "nonce": "nn", "iat": 100, "exp": 400])
var t = OIDC.tokens(status: 200, body: answer(["access_token": "A", "id_token": idt, "refresh_token": "R", "expires_in": 3600]),
                    issuer: "https://id.example", clientId: "app", nonce: "nn", now: now)
if case .success(let tk) = t {
    check(tk.accessToken == "A" && tk.refreshToken == "R", "tokens: access and refresh")
    check(tk.expiresAt == now + 300 && tk.refreshAt == now + 240, "a short ID token counts: ends in 300 s, renewed at 240 s")
    check(tk.bearer("id") == idt && tk.bearer(nil) == "A" && tk.bearer("access") == "A", "the bearer the office takes")
} else {
    check(false, "tokens: a good answer is taken (\(t))")
}
t = OIDC.tokens(status: 200, body: answer(["access_token": "A", "expires_in": 3600]), issuer: "https://id.example",
                clientId: "app", nonce: "", now: now)
if case .success(let tk) = t { check(tk.refreshAt == now + 3540, "a long token: renewed a minute before it ends") }
t = OIDC.tokens(status: 200, body: answer(["access_token": "A", "id_token": jwt(["iss": "https://id.example", "aud": "else", "nonce": "nn"])]),
                issuer: "https://id.example", clientId: "app", nonce: "nn", now: now)
check(t == .failure(.refused("The sign-in provider sent an ID token for someone else.")), "an ID token for another client: refused")
t = OIDC.tokens(status: 200, body: answer(["id_token": jwt(["iss": "https://id.example", "aud": "app", "nonce": "other"])]),
                issuer: "https://id.example", clientId: "app", nonce: "nn", now: now)
check(t == .failure(.refused("The sign-in provider sent an ID token from another sign-in.")), "another sign-in's nonce: refused")
t = OIDC.tokens(status: 400, body: answer(["error": "invalid_grant"]), issuer: "https://id.example", clientId: "app", nonce: "",
                previousRefresh: "R", now: now)
check(t == .failure(.expired), "a refused refresh token: sign in again")
t = OIDC.tokens(status: 200, body: answer(["access_token": "B", "expires_in": 60]), issuer: "https://id.example", clientId: "app",
                nonce: "", previousRefresh: "R", now: now)
if case .success(let tk) = t { check(tk.refreshToken == "R" && tk.refreshAt == now + 45, "no new refresh token: the old one stays") }
t = OIDC.tokens(status: 200, body: answer(["token_type": "Bearer"]), issuer: "https://id.example", clientId: "app", nonce: "", now: now)
check(t == .failure(.refused("The sign-in provider sent no token.")), "no token: refused")

func meta(_ json: String) -> OIDC.Metadata { OIDC.Metadata.decode(Data(json.utf8))! }
check(meta(#"{"issuer":"https://id.example","authorization_endpoint":"https://id.example/a","token_endpoint":"https://id.example/t"}"#)
    .problem(issuer: "https://id.example/") == nil, "provider settings: good")
check(meta(#"{"issuer":"https://other.example","authorization_endpoint":"https://id.example/a","token_endpoint":"https://id.example/t"}"#)
    .problem(issuer: "https://id.example") != nil, "provider settings: another issuer")
check(meta(#"{"issuer":"https://id.example","authorization_endpoint":"http://id.example/a","token_endpoint":"https://id.example/t"}"#)
    .problem(issuer: "https://id.example") != nil, "provider settings: plain http")
check(meta(#"{"issuer":"https://id.example","authorization_endpoint":"https://id.example/a","token_endpoint":"https://id.example/t","code_challenge_methods_supported":["plain"]}"#)
    .problem(issuer: "https://id.example") != nil, "provider settings: no S256")

// MARK: the feed and the summary

let sampleFeed = try! Data(contentsOf: repo.appendingPathComponent("spec/v0/examples/feed.sample.json"))
var feed = Feed.decode(sampleFeed) ?? Feed()
check(feed.viewer?.person == "alice" && !(feed.people ?? []).isEmpty, "the spec's sample feed decodes")
var s = Summary.make(feed)
check(s.office == "Example Office" && s.me == "alice", "summary: the office and the viewer")
check(s.waitsOnMe.count == 1 && s.waitsOnMe[0].id == "w-77" && s.waitsOnMe[0].text.hasPrefix("Can you look"), "summary: the ask on you")
check(s.waitsOnMe.first?.from != "bob" && !(s.waitsOnMe.first?.from ?? "").isEmpty, "summary: the asker by name")
check(s.coins == 140 && s.level?.n == 3 && s.level?.name == "Dev", "summary: coins and level")
check(!s.here.contains { $0.id == "alice" } && s.here.contains { $0.id == "bob" } && !s.here.contains { $0.id == "carol" },
      "summary: who is in (not you, not the away)")
let firstAgent = s.here.firstIndex { $0.agent }
let lastHumanWorking = s.here.lastIndex { !$0.agent && $0.working }
check(s.here.first?.working == true && (firstAgent == nil || lastHumanWorking == nil || lastHumanWorking! < firstAgent!),
      "summary: working first, people before agents (got \(s.here.map(\.id)))")
check(Summary.newWaits(before: nil, now: s.waitsOnMe).isEmpty, "the first feed tells nothing new")
let before = Set(s.waitsOnMe.map(\.id))

let change = """
{"t":"feed","cursor":"c-2","replace":{"waits":[
 {"id":"w-77","from":"bob","to":["alice"],"since":"2030-01-07T09:41:00Z","text":"Can you look at the release notes before Friday?"},
 {"id":"w-78","from":"carol","to":["alice","bob"],"since":"2030-01-07T10:01:00Z","redacted":true},
 {"id":"w-79","from":"alice","to":["bob"],"since":"2030-01-07T10:02:00Z","subject":{"title":"Merge the cache change"}}]}}
"""
feed.apply(Feed.Message.decode(Data(change.utf8))!)
s = Summary.make(feed)
check(feed.cursor == "c-2" && s.coins == 140, "a change replaces its sections only (the cursor moves, scores stay)")
check(s.waitsOnMe.map(\.id) == ["w-77", "w-78"] && s.waitsOnMe[1].text == "A private ask", "the new ask on you; a private one in plain words")
check(s.myAsks == 1, "your own asks on others are counted")
let fresh = Summary.newWaits(before: before, now: s.waitsOnMe)
check(fresh.map(\.id) == ["w-78"], "only the new ask is news")
feed.apply(Feed.Message.decode(Data(#"{"t":"feed","cursor":"c-3","full":{"spec":"x","generated_at":"2030-01-08T00:00:00Z","office":{"name":"Fresh"},"people":[]}}"#.utf8))!)
s = Summary.make(feed)
check(s.office == "Fresh" && s.waitsOnMe.isEmpty && feed.cursor == "c-3", "a full snapshot replaces everything")
check(Summary.make(Feed()) == Summary(), "an empty feed: an empty summary")

check(Summary.ago(30) == "now" && Summary.ago(600) == "10 min" && Summary.ago(7200) == "2 h" && Summary.ago(200_000) == "2 d", "ago")
check(Backoff.delay(attempt: 0, random: 0) == 1 && Backoff.delay(attempt: 3, random: 0) == 8
      && Backoff.delay(attempt: 40, random: 1) == 37.5, "backoff: 1, 2, 4, 8, 15, then 30 s, up to a quarter more")

// MARK: the loopback address, over real sockets

func get(_ url: String) -> (Int, String) {
    let sem = DispatchSemaphore(value: 0)
    var out = (0, "")
    URLSession.shared.dataTask(with: URL(string: url)!) { d, r, _ in
        out = ((r as? HTTPURLResponse)?.statusCode ?? 0, d.flatMap { String(data: $0, encoding: .utf8) } ?? "")
        sem.signal()
    }.resume()
    _ = sem.wait(timeout: .now() + 10)
    return out
}

if let loop = try? Loopback() {
    check(loop.port > 0 && loop.redirect == "http://127.0.0.1:\(loop.port)/callback", "the loopback listens on 127.0.0.1")
    let done = DispatchSemaphore(value: 0)
    var result: OIDC.Callback = .notOurs
    DispatchQueue.global().async {
        result = loop.wait(state: "s1", issuer: "https://id.example", timeout: 20)
        done.signal()
    }
    let wrong = get(loop.redirect + "?state=old&code=x")
    check(wrong.0 == 400 && wrong.1.contains("not the one"), "an old sign-in's tab: refused with a page, still waiting")
    let right = get(loop.redirect + "?state=s1&code=the-code")
    check(right.0 == 200 && right.1.contains("You are signed in"), "this sign-in: a thank-you page")
    _ = done.wait(timeout: .now() + 10)
    check(result == .code("the-code"), "the wait ends with the code")
    loop.close()
} else {
    check(false, "the loopback opens")
}

// MARK: the keychain, in a keychain file of the check's own

let kcPath = NSTemporaryDirectory() + "companion-check-\(UUID().uuidString).keychain-db"
var kc: SecKeychain?
if SecKeychainCreate(kcPath, 8, "password", false, nil, &kc) == errSecSuccess, let kc {
    let store = KeychainStore(service: "agent-office-companion-check", keychain: kc)
    let acct = "https://office.example.com"
    check(store.load(account: acct) == nil, "keychain: nothing kept at first")
    check(store.save(account: acct, secret: "r1") && store.load(account: acct) == "r1", "keychain: keeps a token")
    check(store.save(account: acct, secret: "r2") && store.load(account: acct) == "r2", "keychain: replaces it")
    check(store.load(account: "https://other.example.com") == nil, "keychain: one item per office")
    store.erase(account: acct)
    check(store.load(account: acct) == nil, "keychain: forgets it")
    SecKeychainDelete(kc)
} else {
    check(false, "a keychain file for the checks")
}
try? FileManager.default.removeItem(atPath: kcPath)

print("companion-tests: \(checks) checks, \(failed == 0 ? "ok" : "\(failed) failed")")
exit(failed == 0 ? 0 : 1)
