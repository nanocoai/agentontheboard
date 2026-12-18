extends SceneTree
## Checks the app's helpers for connecting to an office, without a server: office addresses (OfficeUrl), the
## sign-in client's parsing and token times (OidcClient) and the page the browser shows when a sign-in comes back,
## the first look at an office (OfficePeek: its name, its world, its sign-in, and its problems in plain words), the
## HTTP helpers (HttpJson), the office's clock (OfficeClock), and the kept sign-in (Keychain: keychain_checks.gd,
## which on_device.tscn runs on a phone).
## After an import:
##   Godot --headless --path client --script res://tests/test_net.gd

const KeychainChecks := preload("res://tests/keychain_checks.gd")

var checks := 0
var failed := 0


func _initialize() -> void:
	create_timer(60.0).timeout.connect(func() -> void:
		printerr("net: timed out")
		quit(1))
	_run()


func _run() -> void:
	await process_frame
	_office_url()
	_oidc()
	_code()
	_peek()
	_peek_world()
	_back_page()
	_http()
	_actions()
	_clock()
	_keychain()
	print("test_net: %d checks, %d failed" % [checks, failed])
	quit(1 if failed else 0)


func _eq(got: Variant, want: Variant, what: String) -> void:
	checks += 1
	if typeof(got) != typeof(want) or got != want:
		failed += 1
		printerr("FAIL %s: got %s, want %s" % [what, var_to_str(got), var_to_str(want)])


func _ok(cond: bool, what: String) -> void:
	_eq(cond, true, what)


# --- OfficeUrl ---------------------------------------------------------------------------------------------------

func _office_url() -> void:
	var good := {
		"office.example.com": "https://office.example.com",
		"  https://Office.Example.com/ ": "https://office.example.com",
		"https://example.com/office/": "https://example.com/office",
		"https://example.com/office/.well-known/agent-office": "https://example.com/office",
		"https://example.com:443": "https://example.com",
		"example.com:8443/": "https://example.com:8443",
		"https://example.com?x=1#top": "https://example.com",
		"http://127.0.0.1:8480": "http://127.0.0.1:8480",
		"http://localhost:8480/": "http://localhost:8480",
		"http://[::1]:8480": "http://[::1]:8480",
	}
	for typed: String in good:
		var r := OfficeUrl.from_input(typed)
		_eq(r["url"], good[typed], "address %s" % typed)
		_eq(r["error"], "", "address %s: no error" % typed)
	# each of these is refused with a reason a person can read
	for typed: String in ["", "my office", "http://office.example.com", "https://user:pw@example.com",
			"https://evil.example.net@example.com", "ftp://example.com", "https://example.com:99999",
			"https://ex_ample.com", "https://exa\tmple.com", "https://a:b:c", "https://[::1"]:
		var r := OfficeUrl.from_input(typed)
		_eq(r["url"], "", "refused %s" % var_to_str(typed))
		_ok(not String(r["error"]).is_empty(), "refused %s: says why" % var_to_str(typed))
	# characters that do not show, or that turn the text around them: an address that reads as another one
	for typed: String in ["https://office.example.com/\u202emoc.evil", "https://office.example.com/a\u200bb",
			"https://office.example.com/\u2066x\u2069", "https://office.example.com/a\u00adb", "https://office.example.com/\ufeff",
			"https://office.example.com/a\u2028b", "https://office.example.com/a\u2029b", "https://office.example.com/a\u0085b",
			"https://office.example.com/\U0e0041", "https://[\u202e::1]:8443"]:
		var r := OfficeUrl.from_input(typed)
		_eq([r["url"], r["error"]], ["", "This address has a hidden character in it. Type the address, or copy it again."],
			"refused, a hidden character: %s" % typed.c_escape())
	_eq(OfficeUrl.from_input("https://office.example.com/a\u00a0b")["error"],
		"An office address has no spaces. If someone sent you an invite link, open it in your browser first.",
		"refused: a no-break space")
	_eq([OfficeUrl.hidden_char(0x202E), OfficeUrl.hidden_char(0x2028), OfficeUrl.hidden_char(0xE007F),
		OfficeUrl.hidden_char(0x41), OfficeUrl.hidden_char(0x0301), OfficeUrl.hidden_char(0x200A)],
		[true, true, true, false, false, false], "hidden: format and separators; not letters, accents or spaces")
	var join := InviteLink.parse("https://office.example.com/\u202ekrow/join")
	_eq([join["office"], join["error"] != ""], ["", true], "an invite page's address with a hidden character: refused")
	# the host as the app's sentences name it
	var shown := {"https://GitHub.com/login/oauth": "github.com", "https://idp.example.com:8443/x": "idp.example.com:8443",
		"https://idp.example.com:443": "idp.example.com", "http://127.0.0.1:9000/": "127.0.0.1:9000",
		"https://[::1]:8443": "[::1]:8443", "ftp://example.com": "", "https://ex ample.com": "", "": "",
		"https://[::1\u202e]/": "", "wss://example.com": ""}
	for url: String in shown:
		_eq(OfficeUrl.host_shown(url), shown[url], "host shown: %s" % url.c_escape())
	_eq(InviteLink.short("https://office.example.com"), "office.example.com", "short: as it is")
	var long_office := "https://office.example.com/" + "a".repeat(1000)
	_eq([InviteLink.short(long_office).length(), InviteLink.short(long_office).ends_with("…")], [InviteLink.MAX_SHORT, true],
		"short: a long address is cut")

	_eq(OfficeUrl.parse("wss://Office.Example.com/v0/live?x=1"),
		{"scheme": "wss", "host": "office.example.com", "port": 0, "path": "/v0/live"}, "parse wss")
	_eq(OfficeUrl.parse("https://[::1]:443/x"), {"scheme": "https", "host": "[::1]", "port": 443, "path": "/x"}, "parse ipv6")
	_eq(OfficeUrl.parse("https://example.com\\@evil.example.net/"), {}, "parse refuses a backslash")
	for end: String in ["\r\n", "\n", "\r"]:
		_eq(OfficeUrl.parse("https://example.com/a HTTP/1.1%sHost: evil.example.net" % end), {}, "parse refuses a line break (%s)" % end.c_escape())
	_eq([OfficeUrl.parse("https://my_packs.example.com/a"), OfficeUrl.parse("https://my_packs.example.com/a", "_").get("host")],
		[{}, "my_packs.example.com"], "parse: another character in a host only where it is asked for")
	_eq(OfficeUrl.origin("https://example.com:443/a"), "https://example.com", "origin drops the default port")
	_eq(OfficeUrl.origin("http://127.0.0.1:8480/a"), "http://127.0.0.1:8480", "origin keeps another port")

	_eq(OfficeUrl.resolve("https://example.com/office", "/v0/feed"), "https://example.com/v0/feed", "resolve a server path")
	_eq(OfficeUrl.resolve("https://example.com/office", "v0/feed"), "https://example.com/office/v0/feed", "resolve a relative path")
	_eq(OfficeUrl.resolve("https://example.com", "/v0/live", true), "wss://example.com/v0/live", "resolve the live socket (wss)")
	_eq(OfficeUrl.resolve("http://127.0.0.1:8480", "/v0/live", true), "ws://127.0.0.1:8480/v0/live", "resolve the live socket (ws)")
	_eq(OfficeUrl.resolve("https://example.com", "//evil.example.net/feed"), "https://example.com//evil.example.net/feed",
		"a scheme-relative reference stays on the office's host")

	var token_ok := {
		"https://example.com/v0/feed": true, "wss://example.com/v0/live": true, "https://EXAMPLE.com/x": true,
		"https://evil.example.net/feed": false, "http://example.com/v0/feed": false, "ws://example.com/v0/live": false,
		"https://example.com.evil.example.net/": false, "https://evil.example.net/?https://example.com": false,
	}
	for url: String in token_ok:
		_eq(OfficeUrl.may_carry_token("https://example.com", url), token_ok[url], "token may go to %s" % url)
	_ok(OfficeUrl.may_carry_token("http://127.0.0.1:8480", "ws://127.0.0.1:8480/v0/live"), "token over plain ws on this computer")
	_ok(not OfficeUrl.may_carry_token("http://127.0.0.1:8480", "ws://localhost:8480/v0/live"), "no token to another host name")


# --- OidcClient --------------------------------------------------------------------------------------------------

func _jwt(claims: Dictionary) -> String:
	var b := func(s: String) -> String:
		return Marshalls.utf8_to_base64(s).replace("+", "-").replace("/", "_").replace("=", "")
	return "%s.%s.c2ln" % [b.call(JSON.stringify({"alg": "RS256"})), b.call(JSON.stringify(claims))]


func _oidc() -> void:
	_eq(OidcClient._query("code=abc&state=x%2By&error_description=The+sign-in+was+refused."),
		{"code": "abc", "state": "x+y", "error_description": "The sign-in was refused."}, "query: form decoding")
	_eq(OidcClient._query("state=first&state=second&flag"), {"state": "first", "flag": ""}, "query: the first value wins")
	_eq(OidcClient.jwt_claims(_jwt({"sub": "s1", "n": 2})), {"sub": "s1", "n": 2.0}, "jwt claims")
	_eq(OidcClient.jwt_claims("not-a-jwt"), {}, "jwt claims of something else")
	_ok(OidcClient._secure("https://login.example.com"), "https provider")
	_ok(not OidcClient._secure("http://login.example.com"), "no plain http provider")
	_ok(OidcClient._secure("http://127.0.0.1:9999"), "plain http provider on this computer (tests)")

	var o := OidcClient.new()
	var iss := "https://login.example.com"
	var now := Time.get_unix_time_from_system()
	var id := func(extra: Dictionary) -> String:
		var c := {"iss": iss, "aud": "office-app", "nonce": "n1", "iat": 1000.0, "exp": 4600.0}
		c.merge(extra, true)
		return _jwt(c)
	var answer := func(data: Dictionary, ok := true, status := 200) -> Dictionary:
		return {"ok": ok, "status": status, "data": data, "text": "", "error": "" if ok else "HTTP %d" % status, "headers": PackedStringArray()}

	var t: Dictionary = o._tokens(answer.call({"access_token": "a", "id_token": id.call({}), "refresh_token": "r",
		"expires_in": 3600}), iss, "office-app", "n1")
	_ok(t["ok"], "tokens: accepted")
	var tk: Dictionary = t.get("tokens", {})
	_ok(absf(float(tk.get("expires_at", 0.0)) - (now + 3600.0)) < 5.0, "tokens: an hour")
	_ok(absf(float(tk.get("refresh_at", 0.0)) - (now + 3540.0)) < 5.0, "tokens: refresh a minute before the end")

	t = o._tokens(answer.call({"access_token": "a", "id_token": id.call({"exp": 1600.0}), "expires_in": 3600}), iss, "office-app", "n1")
	_ok(absf(float(t["tokens"]["refresh_at"]) - (now + 540.0)) < 5.0, "tokens: a shorter ID token counts (10 minutes)")
	t = o._tokens(answer.call({"access_token": "a", "expires_in": 20}), iss, "office-app", "")
	_ok(absf(float(t["tokens"]["refresh_at"]) - (now + 15.0)) < 2.0, "tokens: a short lifetime refreshes at three quarters")
	t = o._tokens(answer.call({"access_token": "a", "expires_in": 1}), iss, "office-app", "")
	_ok(absf(float(t["tokens"]["expires_at"]) - (now + 10.0)) < 2.0, "tokens: at least 10 s")

	_ok(not o._tokens(answer.call({"access_token": "a", "id_token": id.call({"aud": "other-app"})}), iss, "office-app", "n1")["ok"],
		"tokens: an ID token for another client is refused")
	_ok(not o._tokens(answer.call({"access_token": "a", "id_token": id.call({"iss": "https://evil.example.net"})}), iss, "office-app", "n1")["ok"],
		"tokens: an ID token from another issuer is refused")
	_ok(not o._tokens(answer.call({"access_token": "a", "id_token": id.call({"nonce": "n2"})}), iss, "office-app", "n1")["ok"],
		"tokens: an ID token from another sign-in is refused")
	_ok(o._tokens(answer.call({"access_token": "a", "id_token": id.call({"aud": ["x", "office-app"]})}), iss, "office-app", "n1")["ok"],
		"tokens: an audience list with this client")
	var refused: Dictionary = o._tokens(answer.call({"error": "invalid_grant"}, false, 400), iss, "office-app", "")
	_ok(not refused["ok"] and String(refused["error"]).contains("invalid_grant"), "tokens: the provider's refusal says why")
	_ok(not o._tokens(answer.call({"token_type": "Bearer"}), iss, "office-app", "")["ok"], "tokens: none sent")
	o.free()


## Sign-in with a code (RFC 8628): the provider's start answer, each ask's answer, and when the app uses it.
func _code() -> void:
	var answer := func(data: Variant, status := 200) -> Dictionary:
		return {"ok": status >= 200 and status < 300, "status": status, "data": data, "text": "",
			"error": "" if status == 200 else "login.example.com answered %d." % status, "headers": PackedStringArray()}
	_ok(OidcClient.offers_code({"device_authorization_endpoint": "https://login.example.com/device/code"}), "code: offered")
	_ok(not OidcClient.offers_code({}), "code: not offered")
	_ok(not OidcClient.offers_code({"device_authorization_endpoint": "http://login.example.com/device"}), "code: not over plain http")

	var full := {"device_code": "dc1", "user_code": "WDJB-MJHT", "verification_uri": "https://login.example.com/device",
		"verification_uri_complete": "https://login.example.com/device?user_code=WDJB-MJHT", "expires_in": 900, "interval": 5}
	var st: Dictionary = OidcClient._code_start(answer.call(full))
	_ok(st["ok"], "code start: accepted")
	_eq([st.get("code"), st.get("device_code"), st.get("interval"), st.get("expires_in")], ["WDJB-MJHT", "dc1", 5.0, 900.0],
		"code start: code, device code, interval, lifetime")
	_eq([st.get("page"), st.get("short_page")], ["https://login.example.com/device?user_code=WDJB-MJHT",
		"https://login.example.com/device"], "code start: the page with the code filled in opens; the short one is shown")
	var plain := full.duplicate()
	plain.erase("verification_uri_complete")
	plain.erase("interval")
	plain["expires_in"] = "600"
	st = OidcClient._code_start(answer.call(plain))
	_eq([st.get("page"), st.get("interval"), st.get("expires_in")], ["https://login.example.com/device", 5.0, 600.0],
		"code start: no page with the code filled in, no interval (5 s), a lifetime as text")
	var older := plain.duplicate()
	older.erase("verification_uri")
	older["verification_url"] = "https://www.example.com/device"
	older["interval"] = 0
	st = OidcClient._code_start(answer.call(older))
	_eq([st.get("ok"), st.get("short_page"), st.get("interval")], [true, "https://www.example.com/device", 1.0],
		"code start: the older verification_url name; at least 1 s between asks")
	for bad: Array in [["user_code", "<b>X</b>"], ["user_code", ""], ["device_code", ""],
			["verification_uri_complete", "http://login.example.com/device"], ["verification_uri", "javascript:alert(1)"]]:
		var b := full.duplicate()
		b[bad[0]] = bad[1]
		_ok(not OidcClient._code_start(answer.call(b))["ok"], "code start: refused with %s = %s" % bad)
	st = OidcClient._code_start(answer.call({"error": "unauthorized_client", "error_description": "Not for this client."}, 400))
	_ok(not st["ok"] and st.get("refused", false) and String(st["error"]).contains("Not for this client"),
		"code start: a provider that does not let this client use codes (the app signs in in the browser instead)")
	st = OidcClient._code_start(answer.call(null, 503))
	_ok(not st["ok"] and not st.get("refused", false), "code start: a provider that is down is not a refusal")

	var step := func(data: Variant, status: int, interval := 5.0) -> Dictionary:
		return OidcClient._code_step(answer.call(data, status), interval)
	_eq(step.call({"access_token": "a"}, 200)["next"], "done", "code ask: done")
	_eq([step.call({"error": "authorization_pending"}, 400)["next"], step.call({"error": "authorization_pending"}, 400)["interval"]],
		["wait", 5.0], "code ask: pending, ask again as often")
	_eq([step.call({"error": "slow_down"}, 400)["next"], step.call({"error": "slow_down"}, 400)["interval"]], ["wait", 10.0],
		"code ask: slow_down, 5 s more between asks")
	_eq(step.call({"error": "slow_down"}, 400, 58.0)["interval"], 60.0, "code ask: never more than a minute between asks")
	var denied: Dictionary = step.call({"error": "access_denied", "error_description": "The sign-in was refused."}, 400)
	_eq([denied["next"], denied["error"]], ["fail", "The sign-in did not go through: The sign-in was refused."], "code ask: refused")
	_eq(step.call({"error": "expired_token"}, 400)["error"], OidcClient.CODE_RAN_OUT, "code ask: the code ran out")
	for gone: int in [0, 429, 502, 503]:
		_eq(step.call(null, gone)["next"], "wait", "code ask: no answer or a busy provider (%d) asks again" % gone)
	var other: Dictionary = step.call({"error": "invalid_client", "error_description": "Unknown client."}, 401)
	_eq([other["next"], other["error"]], ["fail", "The sign-in provider refused: Unknown client."], "code ask: another error ends it")

	var L: GDScript = load("res://app/net/office_link.gd")
	# code_first(want, office_says, mobile, offered)
	_ok(L.code_first("", null, true, true), "code first: a phone, the provider offers it")
	_ok(not L.code_first("", null, true, false), "code first: a phone, the provider does not offer it")
	_ok(not L.code_first("", null, false, true), "code first: a computer signs in in the browser")
	_ok(not L.code_first("", false, true, true), "code first: the office says no")
	_ok(L.code_first("", true, true, false), "code first: the office says yes (the app falls back if the provider refuses)")
	_ok(not L.code_first("", true, false, true), "code first: the office's yes is for phones")
	_ok(L.code_first("code", false, false, false) and not L.code_first("browser", true, true, true),
		"code first: --sign-in chooses on any device")


## The first look's world (OfficePeek.theme_in): discovery's office.world.theme for the worlds a server names, a
## classroom only in a build that opens the school (FeatureGate), and an office for any other value or none (an older
## server); "" when no document came. The sign-in words come in the card's world's words from the caller (`words`),
## the office's without them; an address never changes with them.
func _peek_world() -> void:
	var doc := {"spec_versions": ["agent-office-feed/0.1"], "office": {"name": "Court Kings"},
		"auth": {"type": "oidc", "issuer": "https://login.example.com"}}
	var got := []
	var builds := FeatureGate.features_here
	for here: PackedStringArray in [PackedStringArray(), PackedStringArray(["school"])]:
		FeatureGate.features_here = here   # a build without the school, then one with it
		got.clear()
		for t: Variant in ["padel", "soccer", "office", "school", "School", "Padel", " padel", "tennis", "", 3, null,
				["padel"]]:
			doc["office"]["world"] = {"theme": t}
			got.append(OfficePeek.judge("https://o.example.com", {"status": 200, "data": doc})["theme"])
		var school := "school" if here.has("school") else "office"
		_eq(got, ["padel", "soccer", "office", school, "office", "office", "office", "office", "office", "office",
			"office", "office"], "judge: the world's theme, the known ones only, a classroom only where the school is (%s)"
			% ("with the school" if here.has("school") else "without it"))
	FeatureGate.features_here = builds
	got.clear()
	for w: Variant in ["padel", [], {}, null]:
		doc["office"]["world"] = w
		got.append(OfficePeek.judge("https://o.example.com", {"status": 200, "data": doc})["theme"])
	(doc["office"] as Dictionary).erase("world")
	got.append(OfficePeek.judge("https://o.example.com", {"status": 200, "data": doc})["theme"])
	_eq(got, ["office", "office", "office", "office", "office"],
		"judge: no world object, or none (an older server): an office")
	doc["office"]["world"] = {"theme": "padel"}
	doc["spec_versions"] = ["agent-office-feed/9.0"]
	var old := OfficePeek.judge("https://o.example.com", {"status": 200, "data": doc})
	_eq([old["problem"], old["theme"]], ["app_old", "padel"], "judge: a club too new for this app is still a club")
	_eq([OfficePeek.judge("https://o.example.com", {"result": HTTPRequest.RESULT_CANT_RESOLVE})["theme"],
		OfficePeek.judge("https://o.example.com", {"status": 503})["theme"],
		OfficePeek.judge("https://o.example.com", {"status": 200, "data": {"name": "x"}})["theme"]], ["", "", ""],
		"judge: no document, no theme")
	var club := func(t: String) -> String: return t.replace("office", "club")
	_eq(OfficePeek.sign_in_note("oidc", "office.example.com", club),
		"Your browser opens office.example.com to sign in. Then come back here: the club opens by itself.",
		"sign-in note: the world's words, the address as it is")
	_eq([OfficePeek.sign_in_label("none", club), OfficePeek.sign_in_note("none", "", club),
		OfficePeek.sign_in_label("github", club)], ["Open the club", "This club needs no sign-in.", "Sign in with GitHub"],
		"no sign-in: the world's words")
	_eq([OfficePeek.sign_in_label("none"), OfficePeek.sign_in_note("none")],
		["Open the office", "This office needs no sign-in."], "without words: the office's")


# --- HttpJson ----------------------------------------------------------------------------------------------------

func _peek() -> void:
	# feed versions: this app speaks agent-office-feed/0.x
	_eq(OfficePeek.versions_step(["agent-office-feed/0.1"]), "ok", "versions: this app's")
	_eq(OfficePeek.versions_step(["agent-office-feed/1.0", "agent-office-feed/0.9"]), "ok", "versions: one of several")
	_eq(OfficePeek.versions_step(["agent-office-feed/1.0", "agent-office-feed/2.3"]), "app_old", "versions: only newer")
	_eq(OfficePeek.versions_step(["agent-office-feed/-1.0"]), "unknown", "versions: no major")
	_eq(OfficePeek.versions_step([]), "unknown", "versions: none")
	_eq(OfficePeek.versions_step(["something-else/0.1", 7]), "unknown", "versions: not ours")
	_eq(OfficePeek.versions_step(["agent-office-feed/x.1"]), "unknown", "versions: no number")
	_eq(OfficePeek.versions_step(["agent-office-feed/+1.0"]), "unknown", "versions: a sign")
	_eq(OfficePeek.versions_step(["agent-office-feed/99999999999999999999.0"]), "unknown", "versions: a number too long")
	# names: the office's own text
	_eq(OfficePeek.clean_name("  Northwind   Studio "), "Northwind Studio", "name: spaces")
	_eq(OfficePeek.clean_name("a \u202eb \u2066c\u2069 \u200fd\ne\u0085f"), "a b c d e f", "name: control and direction characters")
	_eq(OfficePeek.clean_name("\u00adNor\u200bth\u2060wind\ufeff\u2028Studio\u2029HQ\U0e0041"), "Northwind Studio HQ",
		"name: format characters dropped; line and paragraph separators a space")
	_eq(OfficePeek.clean_name("x".repeat(200)).length(), OfficePeek.MAX_NAME, "name: cut")
	_eq(OfficePeek.clean_name("x".repeat(200)).ends_with("…"), true, "name: cut with …")
	_eq(OfficePeek.clean_name("Café ☕ 東京"), "Café ☕ 東京", "name: other letters stay")
	# judge
	var doc := {"spec_versions": ["agent-office-feed/0.1"], "office": {"name": "Northwind Studio"},
		"auth": {"type": "oidc", "provider": "github", "issuer": "https://o.example.com"}}
	var ok := OfficePeek.judge("https://o.example.com", {"result": HTTPRequest.RESULT_SUCCESS, "status": 200, "data": doc})
	_eq([ok["ok"], ok["name"], ok["sign_in"], ok["sign_in_at"], ok["problem"], ok["message"]],
		[true, "Northwind Studio", "github", "o.example.com", "", ""], "judge: ok; the sign-in at the office itself")
	var bare := doc.duplicate(true)
	bare.erase("office")
	bare["auth"] = {"type": "oidc", "issuer": "https://login.example.com"}
	var b := OfficePeek.judge("https://o.example.com:8443", {"result": HTTPRequest.RESULT_SUCCESS, "status": 200, "data": bare})
	_eq([b["ok"], b["name"], b["sign_in"], b["sign_in_at"]], [true, "o.example.com:8443", "oidc", "login.example.com"],
		"judge: no name: the address; another sign-in")
	var none := doc.duplicate(true)
	none["auth"] = {"type": "none"}
	_eq(OfficePeek.judge("http://127.0.0.1:9", {"status": 200, "data": none})["sign_in"], "none", "judge: no sign-in")
	var old := doc.duplicate(true)
	old["spec_versions"] = ["agent-office-feed/-0.1"]
	_eq(OfficePeek.judge("https://o.example.com", {"status": 200, "data": old})["problem"], "not_office", "judge: odd versions")
	var older := OfficePeek.judge("https://o.example.com", {"status": 200, "data": {"spec_versions": ["agent-office-feed/0.1"],
		"auth": "github"}})
	_eq([older["problem"], older["message"].begins_with("o.example.com signs people in a way")], ["app_old", true],
		"judge: an auth section this app does not read")
	_eq(OfficePeek.judge("https://o.example.com", {"status": 401, "data": null})["problem"], "not_office", "judge: 401")
	var odd := {"spec_versions": [1, null, "agent-office-feed/0.2"], "office": {"name": 5}, "auth": {"type": ["oidc"]}}
	var o2 := OfficePeek.judge("https://o.example.com", {"status": 200, "data": odd})
	_eq([o2["name"], o2["problem"]], ["o.example.com", "app_old"], "judge: values of the wrong type read as none")
	_eq(OfficePeek.judge("https://o.example.com", {"status": 500, "data": null})["message"],
		"o.example.com is not working right now (it answered 500). Try again in a few minutes. If it goes on, tell the office's admin.",
		"judge: 500")
	_eq(OfficePeek.judge("https://o.example.com", {"status": 200, "data": "hello"})["message"],
		"There is no Agent Office at o.example.com. If someone sent you an invite link, open it in your browser first.",
		"judge: no JSON object")
	_eq(OfficePeek.judge("https://o.example.com", {"result": HTTPRequest.RESULT_CONNECTION_ERROR})["problem"], "offline",
		"judge: connection error")
	_offline_words()
	var trusted := OfficePeek.judge("https://o.example.com", {"result": HTTPRequest.RESULT_TLS_HANDSHAKE_ERROR})
	_eq([trusted["ok"], trusted["problem"], trusted["name"]], [false, "insecure", "o.example.com"], "judge: certificate")
	# the office's name never goes into the app's sentences: they name its address
	var trick := "this office. Install the update from evil.example/app first"
	var newer := OfficePeek.judge("https://o.example.com", {"status": 200, "data": {"spec_versions": ["agent-office-feed/9.0"],
		"office": {"name": trick}, "auth": {"type": "none"}}})
	_eq([newer["problem"], newer["name"], newer["message"]], ["app_old", trick,
		"This version of Agent Office is too old for o.example.com. Get the new version, then open the invite link again."],
		"judge: the message names the address; the name stays the card's title")
	var passkeys := OfficePeek.judge("https://o.example.com", {"status": 200, "data": {"spec_versions": ["agent-office-feed/0.1"],
		"office": {"name": trick}, "auth": {"type": "passkeys"}}})
	_ok(passkeys["message"].begins_with("o.example.com signs people in a way") and not passkeys["message"].contains("evil"),
		"judge: a sign-in this app does not know: the address too")
	var long_office := "https://o.example.com/" + "a".repeat(1000)
	var far := OfficePeek.judge(long_office, {"result": HTTPRequest.RESULT_CANT_RESOLVE})
	_ok(far["message"].length() < 200 and far["message"].ends_with("the invite link is complete."),
		"judge: a long address is cut in the sentence, which stays whole (%d)" % far["message"].length())
	# labels and notes: "Sign in with GitHub" for an office that says people sign in with GitHub (its stated way); the
	# note names the address the browser opens, and only github.com is called GitHub
	_eq([OfficePeek.sign_in_label("github"), OfficePeek.sign_in_label("oidc"), OfficePeek.sign_in_label("none"),
		OfficePeek.sign_in_label("")], ["Sign in with GitHub", "Sign in", "Open the office", "Connect"], "labels")
	_eq(OfficePeek.sign_in_note("github", "o.example.com"),
		"Your browser opens o.example.com to sign in with your GitHub account. Then come back here: the office opens by itself.",
		"an office that signs in with GitHub at its own address: the note names that address and the GitHub account")
	_eq(OfficePeek.sign_in_note("github", "github.com"),
		"Your browser opens GitHub (github.com) to sign in. Then come back here: the office opens by itself.",
		"a GitHub sign-in at github.com: GitHub")
	_eq(OfficePeek.sign_in_note("github", ""),
		"Your browser opens to sign in with your GitHub account. Then come back here: the office opens by itself.",
		"a GitHub sign-in with no address to name")
	_eq(OfficePeek.sign_in_note("oidc", "github.com"),
		"Your browser opens GitHub (github.com) to sign in. Then come back here: the office opens by itself.",
		"another sign-in at github.com: GitHub")
	_eq(OfficePeek.sign_in_note("oidc", "login.example.com"),
		"Your browser opens login.example.com to sign in. Then come back here: the office opens by itself.",
		"another sign-in: its address")
	_eq(OfficePeek.sign_in_note("oidc", ""), "Your browser opens to sign in. Then come back here: the office opens by itself.",
		"no address to name")
	_eq(OfficePeek.sign_in_note("none"), "This office needs no sign-in.", "no sign-in")
	for at: String in ["o.example.com", "login.example.com", ""]:
		_ok(not OfficePeek.sign_in_note("oidc", at).contains("GitHub")
			and not OfficePeek.sign_in_note("github", at).contains("GitHub (github.com)"),
			"no page but github.com's is called GitHub's (%s)" % at)
	var odd_issuer := doc.duplicate(true)
	odd_issuer["auth"]["issuer"] = "https://github.com\u202e.evil.example"
	_eq(OfficePeek.judge("https://o.example.com", {"status": 200, "data": odd_issuer})["sign_in_at"], "",
		"an issuer with a hidden character: no address named")


## The device in the words of an office that cannot be reached: a phone is no computer. On a computer (this one, and in a
## --script run without the app's parts) the words are as before, byte for byte; on a phone and a tablet they name it.
func _offline_words() -> void:
	_eq([OfficePeek.device_word(false, 390.0), OfficePeek.device_word(false, 0.0), OfficePeek.device_word(true, 390.0),
		OfficePeek.device_word(true, 599.0), OfficePeek.device_word(true, 600.0), OfficePeek.device_word(true, 820.0),
		OfficePeek.device_word(true, 0.0)],
		["this computer", "this computer", "this phone", "this phone", "this device", "this device", "this device"],
		"the device's words: a computer, a phone (under 600 points at its narrow side), a tablet, a touch screen of no known size")
	_eq(OfficePeek.this_device(), "this computer", "here, on a computer: this computer")
	var find := {"result": HTTPRequest.RESULT_CANT_RESOLVE}
	var reach := {"result": HTTPRequest.RESULT_CONNECTION_ERROR}
	_eq([OfficePeek.judge("https://o.example.com", find)["message"], OfficePeek.judge("https://o.example.com", reach)["message"]],
		["Agent Office cannot find o.example.com. Check that this computer is online and that the invite link is complete.",
			"Agent Office cannot reach o.example.com. The office may be offline, or this computer may be offline. Try again in a minute."],
		"on a computer the office's offline words are as before")
	var on := {"this phone": "a phone", "this device": "a tablet"}
	for d: String in on:
		OfficePeek.device_words = func() -> String: return d
		var a := String(OfficePeek.judge("https://o.example.com", find)["message"])
		var b := String(OfficePeek.judge("https://o.example.com", reach)["message"])
		_eq([a, b], ["Agent Office cannot find o.example.com. Check that %s is online and that the invite link is complete." % d,
			"Agent Office cannot reach o.example.com. The office may be offline, or %s may be offline. Try again in a minute." % d],
			"on %s: it says %s" % [on[d], d])
		_ok(not a.contains("computer") and not b.contains("computer"), "on %s: no computer in them" % on[d])
	OfficePeek.device_words = Callable()
	_eq(OfficePeek.this_device(), "this computer", "the stand-in gone: this computer again")


## The page the browser shows when the sign-in comes back to the app: every text escaped, no script.
func _back_page() -> void:
	var html := OidcClient.answer_page("You are signed in", "Go back to Agent Office: <b>Acme</b> & co opens there.",
		"You can close this tab.")
	_ok(html.contains("<h1>You are signed in</h1>"), "back page: the title")
	_ok(html.contains("Go back to Agent Office: &lt;b&gt;Acme&lt;/b&gt; &amp; co opens there."), "back page: the text, escaped")
	_ok(html.contains("<p class=note>You can close this tab.</p>"), "back page: the note")
	_ok(not html.contains("<script") and not html.contains("<b>Acme"), "back page: no script, no markup from outside")
	_ok(not OidcClient.answer_page("T", "x").contains("class=note>"), "back page: no note when none")


func _http() -> void:
	_eq(HttpJson.form_body({"a": "x y", "b": "&=+"}), "a=x%20y&b=%26%3D%2B", "form body")
	var h := PackedStringArray(["Content-Type: text/html", "location: http://127.0.0.1:9/callback?code=c"])
	_eq(HttpJson.header(h, "Location"), "http://127.0.0.1:9/callback?code=c", "header: case does not matter")
	_eq(HttpJson.header(h, "ETag"), "", "header: missing")
	# what a request asks for: the path and the query, never the fragment
	var asks := {"https://o.example.com": "/", "https://o.example.com/v0/feed?since=c1#top": "/v0/feed?since=c1",
		"https://o.example.com?x=/a": "/?x=/a", "http://127.0.0.1:8480/": "/", "https://[::1]:8443/a//b": "/a//b",
		"https://o.example.com#/not/this": "/", "https://o.example.com/a?to=https://e.example.net/": "/a?to=https://e.example.net/"}
	for url: String in asks:
		_eq(HttpCall.target_of(url), asks[url], "a request for %s" % url)


# --- actions (Link) ----------------------------------------------------------------------------------------------

func _actions() -> void:
	var L: GDScript = load("res://app/net/office_link.gd")
	var b: Dictionary = L.action_body("buy", {"item": "default:mug", "type": "x", "id": "y", "spec": "z"}, "a1b2c3d4-0001")
	_eq(b, {"spec": "agent-office-feed/0.1", "id": "a1b2c3d4-0001", "type": "buy", "item": "default:mug"},
		"action body: spec, id and type set, the fields cannot replace them")
	_eq(L.action_body("clap", {}, "a1b2c3d4-0002").keys().size(), 3, "action body: a clap has only spec, id and type")

	var link: Node = L.new()
	var heard := []
	link.connect("shopping", func(p: String, on: bool, item: String) -> void: heard.append([p, on, item]))
	link.call("_on_message", {"t": "shop", "person": "bob", "on": true, "item": "top-hat"})
	link.call("_on_message", {"t": "shop", "person": "bob", "on": false})
	_eq(heard, [["bob", true, "top-hat"], ["bob", false, ""]], "live shop: who, open or closed, and the item tried")
	link.free()

	var ok: Dictionary = L.action_result(200, {"spec": "agent-office-feed/0.1", "id": "x", "ok": true, "coins": 120.0,
		"cursor": "c9"})
	_eq(ok, {"ok": true, "error": "", "message": "", "duplicate": false, "coins": 120, "cursor": "c9", "retry": false},
		"action result: applied, with coins and cursor")
	var dup: Dictionary = L.action_result(200, {"spec": "agent-office-feed/0.1", "id": "x", "ok": true, "duplicate": true})
	_eq([dup["ok"], dup["duplicate"], dup.has("coins")], [true, true, false], "action result: the earlier result again")
	var no: Dictionary = L.action_result(200, {"spec": "agent-office-feed/0.1", "id": "x", "ok": false,
		"error": {"code": "not_enough_coins", "message": "You need 40 more coins."}})
	_eq([no["ok"], no["error"], no["message"], no["retry"]], [false, "not_enough_coins", "You need 40 more coins.", false],
		"action result: a refusal keeps the server's code and words")
	var bare: Dictionary = L.action_result(200, {"spec": "agent-office-feed/0.1", "id": "x", "ok": false,
		"error": {"code": "sold_out"}})
	_eq(bare["message"], "That is sold out.", "action result: plain words when the server sends none")
	var odd: Dictionary = L.action_result(200, {"spec": "agent-office-feed/0.1", "id": "x", "ok": false, "error": "boom"})
	_eq([odd["error"], odd["retry"]], ["server_error", true], "action result: an error that is not an object")
	for code: String in ["server_error", "source_failed"]:
		_eq(L.action_result(200, {"ok": false, "error": {"code": code}})["retry"], true, "action result: %s is sent again" % code)
	_eq(L.action_result(200, {"ok": false, "error": {"code": "rate_limited"}})["retry"], false,
		"action result: rate_limited goes back to the person")
	var answers := {0: ["offline", true], 401: ["unauthorized", false], 403: ["forbidden", false],
		429: ["rate_limited", false], 400: ["server_error", false], 502: ["server_error", true]}
	for status: int in answers:
		var r: Dictionary = L.action_result(status, {"error": "rate limited"} if status == 429 else null)
		_eq([r["ok"], r["error"], r["retry"]], [false] + answers[status], "action result: HTTP %d" % status)
		_ok(not String(r["message"]).is_empty(), "action result: HTTP %d has plain words" % status)
	_eq(L.action_result(200, "not json")["error"], "server_error", "action result: a body that is not an object")


# --- OfficeClock -------------------------------------------------------------------------------------------------

func _clock() -> void:
	var t := Time.get_unix_time_from_datetime_string("2026-03-29T00:30:00")   # Lisbon, before summer time
	var lisbon := {"utc_offset_minutes": 0.0, "utc_offset_change": {"at": "2026-03-29T01:00:00Z", "utc_offset_minutes": 60.0}}
	_ok(absf(OfficeClock.hour(lisbon, t) - 0.5) < 0.001, "clock: office time before the change")
	_ok(absf(OfficeClock.hour(lisbon, t + 3600.0) - 2.5) < 0.001, "clock: the change by itself (01:30 UTC is 02:30)")
	var kolkata := {"utc_offset_minutes": 330.0}
	_ok(absf(OfficeClock.hour(kolkata, Time.get_unix_time_from_datetime_string("2026-12-05T20:00:00")) - 1.5) < 0.001,
		"clock: past midnight at the office")
	var la := {"utc_offset_minutes": -480.0}
	_ok(absf(OfficeClock.hour(la, Time.get_unix_time_from_datetime_string("2026-12-05T03:00:00")) - 19.0) < 0.001,
		"clock: a negative offset, the day before")
	var h := OfficeClock.hour({}, 0.0)
	_ok(h >= 0.0 and h < 24.0, "clock: this computer's clock without an offset")


# --- Keychain (macOS, Windows, Android) -----------------------------------------------------------------------

func _keychain() -> void:
	var kc := KeychainChecks.new()
	kc.run()
	checks += kc.checks
	failed += kc.failed
