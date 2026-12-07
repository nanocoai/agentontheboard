extends SceneTree
## Checks the app's helpers for connecting to an office, without a server: office addresses (OfficeUrl), the
## sign-in client's parsing and token times (OidcClient), the HTTP helpers (HttpJson), the office's clock
## (OfficeClock), and the kept sign-in (Keychain: keychain_checks.gd, which on_device.tscn runs on a phone).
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
	_http()
	_actions()
	_clock()
	_keychain()
	print("net: %d checks, %d failed" % [checks, failed])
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

	_eq(OfficeUrl.parse("wss://Office.Example.com/v0/live?x=1"),
		{"scheme": "wss", "host": "office.example.com", "port": 0, "path": "/v0/live"}, "parse wss")
	_eq(OfficeUrl.parse("https://[::1]:443/x"), {"scheme": "https", "host": "[::1]", "port": 443, "path": "/x"}, "parse ipv6")
	_eq(OfficeUrl.parse("https://example.com\\@evil.example.net/"), {}, "parse refuses a backslash")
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


# --- HttpJson ----------------------------------------------------------------------------------------------------

func _http() -> void:
	_eq(HttpJson.form_body({"a": "x y", "b": "&=+"}), "a=x%20y&b=%26%3D%2B", "form body")
	var h := PackedStringArray(["Content-Type: text/html", "location: http://127.0.0.1:9/callback?code=c"])
	_eq(HttpJson.header(h, "Location"), "http://127.0.0.1:9/callback?code=c", "header: case does not matter")
	_eq(HttpJson.header(h, "ETag"), "", "header: missing")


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
