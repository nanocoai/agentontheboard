extends Node
## The connection to one office server (autoload "Link"): discovery, sign-in, the feed snapshot, the live socket
## (or polling while the socket cannot stay up) and actions (spec/docs/transport.md, spec/docs/auth.md).
## It fills Feed, and tells PackStore the office's address and sign-in for pack downloads.
##
## States: idle, connecting, signing_in, loading, live, polling, reconnecting, signed_out, error.

signal state_changed(state: String, message: String)
## A sign-in with a code is waiting for the person (phones): show `code`; `page` is where to type it on another device.
signal sign_in_code(code: String, page: String)
signal welcomed(person: String)
signal clapped(person: String, target: String)
signal watch_changed(person: String, watching: bool)
signal shopping(person: String, on: bool, item: String)
signal match_message(msg: Dictionary)

const SPEC_MAJOR := "agent-office-feed/0."
const PING_EVERY_S := 25.0
const SILENT_LIMIT_S := 70.0       ## no message for this long: the socket is dead
const POLL_EVERY_S := 15.0
const BACKOFF_S := [1.0, 2.0, 4.0, 8.0, 15.0, 30.0]
const REFRESH_RETRY_S := 20.0      ## a refresh that could not reach the provider is tried again after this
const OFFICES_FILE := "user://offices.cfg"
const WS_INBOUND_BYTES := 8 * 1024 * 1024
const ACTION_SPEC := "agent-office-feed/0.1"
## Refusals that may pass when the same request (same id) is sent again a moment later (spec/docs/transport.md).
## rate_limited is not one: it goes back to the person, whose next try is their own choice.
const ACTION_RETRY := ["server_error", "source_failed"]
## Plain words for an action's error code, when the server sends none (spec/v0/actions.schema.json, "result").
const ACTION_MESSAGES := {
	"offline": "Not connected to an office.",
	"unauthorized": "Sign in again to do that.",
	"forbidden": "You cannot do that in this office.",
	"not_found": "That is not here any more.",
	"invalid": "The office could not read this request.",
	"not_enough_coins": "You do not have enough coins.",
	"level_too_low": "You need a higher level for that.",
	"sold_out": "That is sold out.",
	"locked": "That is locked for now.",
	"season_locked": "That is not in this season.",
	"room_taken": "That room is taken.",
	"already_owned": "You already have this.",
	"rate_limited": "Not so fast. Try again in a moment.",
	"source_failed": "The tool behind this did not answer. Try again later.",
	"server_error": "Something went wrong on the office server.",
}

var state := "idle"
var message := ""
var base := ""                     ## the office's base URL
var discovery: Dictionary = {}
var person := ""                   ## who the server says we are (welcome), "" for a guest
var cursor := ""
var keychain := Keychain.new()
var oidc: OidcClient

var _endpoints := {}               ## feed, actions, live: absolute URLs
var _auth: Dictionary = {}         ## discovery "auth"
var _tokens: Dictionary = {}       ## access_token, id_token, refresh_token, expires_at, refresh_at
var _as := ""                      ## none mode with impersonate (tests, demos): the person to view as
var _remember := true
var _ws: WebSocketPeer
var _hello_sent := false
var _last_heard := 0.0
var _last_ping := 0.0
var _fails := 0                    ## socket attempts in a row that did not get to welcome
var _retry_at := 0.0
var _poll_at := 0.0
var _polling := false
var _refreshing := false
var _renewing := false             ## a refresh-then-reconnect is under way
var _refresh_retry_at := 0.0
var _keep_mutex := Mutex.new()     ## keychain writes, one at a time, newest wins
var _keep_seq := 0
var _generation := 0               ## bumps on every open/close: late answers of an older connection are dropped
var _watching := true
var _watch_sent := true
var _watch_at := 0.0
var _e2e_acted := false


func _ready() -> void:
	oidc = OidcClient.new()
	oidc.name = "Oidc"
	add_child(oidc)
	var kc := String(Bench.args.get("keychain", ""))
	if not kc.is_empty() and OS.is_debug_build():
		keychain.keychain_path = kc   # tests: a keychain of their own, never the person's
	if Bench.args.has("test-browser") and OS.is_debug_build():
		oidc.open_browser = _test_browser
	oidc.code_ready.connect(_on_code_ready)
	get_tree().root.focus_entered.connect(func() -> void: _set_watching(true))
	get_tree().root.focus_exited.connect(func() -> void: _set_watching(false))
	set_process(false)


## Connects to the office at `url` (what a person typed, or a base URL), signs in when the office asks for it
## (with a kept refresh token when there is one; in the browser when `interactive`), loads the feed into Feed and
## goes live. Answers {ok, error, needs_sign_in}. opts: interactive (default true), as (none mode with
## impersonate), remember (keep the sign-in in the keychain; default true).
func open(url: String, opts: Dictionary = {}) -> Dictionary:
	close()
	var gen := _generation
	var u := OfficeUrl.from_input(url)
	if not String(u["error"]).is_empty():
		return _failed(u["error"])
	base = u["url"]
	_as = String(opts.get("as", ""))
	_remember = bool(opts.get("remember", true))
	_set_state("connecting", "Reading %s…" % OfficeUrl.parse(base)["host"])
	var d: Dictionary = await HttpJson.request(self, base + "/.well-known/agent-office", HTTPClient.METHOD_GET,
		PackedStringArray(["Accept: application/json"]), "", 10.0, 256 * 1024)
	if gen != _generation:
		return {"ok": false, "error": "", "needs_sign_in": false}
	if not d["ok"] or typeof(d["data"]) != TYPE_DICTIONARY:
		return _failed("This is not an Agent Office server: %s" % (d["error"] if d["error"] else "no office answered at this address."))
	var check := _read_discovery(d["data"])
	if not check.is_empty():
		return _failed(check)
	Bench.milestone("discovered", {"office": String(discovery.get("office", {}).get("name", "")),
		"auth": String(_auth.get("type", ""))})
	if _auth.get("type") == "oidc":
		var s: Dictionary = await _sign_in(bool(opts.get("interactive", true)))
		if gen != _generation:
			return {"ok": false, "error": "", "needs_sign_in": false}
		if not s["ok"]:
			if s.get("needs_sign_in", false):
				_set_state("signed_out", s["error"])
				return {"ok": false, "error": s["error"], "needs_sign_in": true}
			return _failed(s["error"])
	_set_state("loading", "Opening %s…" % office_name())
	var f: Dictionary = await _get_json(_endpoints["feed"])
	if gen != _generation:
		return {"ok": false, "error": "", "needs_sign_in": false}
	if not f["ok"] or typeof(f["data"]) != TYPE_DICTIONARY:
		if int(f["status"]) == 403:
			return _failed("You are not a member of %s. Ask its admins to add you." % office_name())
		if int(f["status"]) == 401:
			keychain.erase(_account())
			_set_state("signed_out", "Sign in again.")
			return {"ok": false, "error": "Sign in again.", "needs_sign_in": true}
		return _failed("Cannot load the office: %s" % f["error"])
	if Feed.apply_snapshot(f["data"]) != OK:
		return _failed("The office sent a feed this app cannot read.")
	cursor = String(f["data"].get("cursor", ""))
	Bench.milestone("feed", {"people": (f["data"].get("people", []) as Array).size(), "cursor": cursor})
	_remember_office()
	Packs.server_origin = OfficeUrl.origin(base)
	Packs.headers = _headers()
	set_process(true)
	_connect_socket()
	return {"ok": true, "error": "", "needs_sign_in": false}


## Closes the connection (the office stays signed in; sign_out() forgets the sign-in).
func close() -> void:
	_generation += 1
	_refresh_retry_at = 0.0
	oidc.cancel()
	if _ws != null:
		_ws.close(1000, "closing")
		_ws = null
	set_process(false)
	_fails = 0
	_polling = false
	person = ""
	cursor = ""
	Packs.headers = PackedStringArray()
	_set_state("idle", "")


## Forgets this office's sign-in on this computer and closes the connection.
func sign_out() -> void:
	if not base.is_empty():
		keychain.erase(_account())
	_tokens = {}
	close()
	_set_state("signed_out", "You signed out.")


func office_name() -> String:
	return String(discovery.get("office", {}).get("name", OfficeUrl.parse(base).get("host", "the office")))


## The office this app opened last, and whether a sign-in is kept for it: {url, name}, or {}.
func last_office() -> Dictionary:
	var cf := ConfigFile.new()
	if cf.load(OFFICES_FILE) != OK:
		return {}
	var url := String(cf.get_value("app", "last", ""))
	if url.is_empty():
		return {}
	return {"url": url, "name": String(cf.get_value(url, "name", url))}


## Offices opened on this computer, most recent first: [{url, name}].
func recent_offices() -> Array:
	var cf := ConfigFile.new()
	if cf.load(OFFICES_FILE) != OK:
		return []
	var out := []
	for sec in cf.get_sections():
		if sec != "app":
			out.append({"url": sec, "name": String(cf.get_value(sec, "name", sec)),
				"at": float(cf.get_value(sec, "at", 0.0))})
	out.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return a["at"] > b["at"])
	return out


## Sends one action (spec/v0/actions.schema.json) and answers {ok, error, message, duplicate}, plus coins and cursor
## when the server sends them. error is the server's code (forbidden, not_enough_coins, ...) or "offline", and ""
## when ok; message says it in plain words for people. `id` is for tests; a fresh UUID otherwise. A request with no
## answer, a server error or a failed source is sent again with the same id, so the server never applies it twice.
func act(kind: String, fields: Dictionary = {}, id := "") -> Dictionary:
	if not _endpoints.has("actions"):
		return _refusal("offline")
	var body := action_body(kind, fields, id if not id.is_empty() else uuid())
	var gen := _generation
	var res := {}
	for attempt in 3:
		var r: Dictionary = await HttpJson.request(self, _endpoints["actions"], HTTPClient.METHOD_POST,
			_headers() + PackedStringArray(["Content-Type: application/json", "Accept: application/json"]),
			JSON.stringify(body), 15.0, 1024 * 1024)
		if gen != _generation:
			return _refusal("offline", "The connection to the office changed.")
		if int(r["status"]) == 401 and attempt == 0 and await _refresh():
			continue
		res = action_result(int(r["status"]), r["data"])
		var again: bool = res["retry"]
		res.erase("retry")
		if not again or attempt == 2:
			break
		await get_tree().create_timer(1.0 + attempt * 2.0).timeout
	return res


## The request body of an action: its fields, with spec, id and type set (the fields cannot replace them).
static func action_body(kind: String, fields: Dictionary, id: String) -> Dictionary:
	var body := fields.duplicate(true)
	body["spec"] = ACTION_SPEC
	body["id"] = id
	body["type"] = kind
	return body


## The answer to an action from the HTTP status and the parsed body (spec/v0/actions.schema.json, "result"):
## {ok, error, message, duplicate, retry}, plus coins and cursor when the server sends them. retry: the same request
## (same id) may pass when it is sent again.
static func action_result(status: int, data: Variant) -> Dictionary:
	var out: Dictionary
	if status == 200 and typeof(data) == TYPE_DICTIONARY and typeof((data as Dictionary).get("ok")) == TYPE_BOOL:
		var d: Dictionary = data
		if d["ok"]:
			out = {"ok": true, "error": "", "message": "", "duplicate": false}
		else:
			var e: Dictionary = d["error"] if typeof(d.get("error")) == TYPE_DICTIONARY else {}
			var code := String(e.get("code", ""))
			out = _refusal(code if not code.is_empty() else "server_error", String(e.get("message", "")))
		out["duplicate"] = d.get("duplicate") == true
		if typeof(d.get("coins")) in [TYPE_INT, TYPE_FLOAT]:
			out["coins"] = int(d["coins"])
		if typeof(d.get("cursor")) == TYPE_STRING:
			out["cursor"] = String(d["cursor"])
		out["retry"] = String(out["error"]) in ACTION_RETRY
		return out
	match status:
		0:
			out = _refusal("offline", "The office did not answer. Try again later.")
		401:
			out = _refusal("unauthorized")
		403:
			out = _refusal("forbidden", "You are not a member of this office.")
		429:
			out = _refusal("rate_limited")
		_:
			out = _refusal("server_error")
	out["retry"] = status == 0 or status >= 500
	return out


static func _refusal(code: String, message := "") -> Dictionary:
	return {"ok": false, "error": code, "duplicate": false,
		"message": message if not message.is_empty() else String(ACTION_MESSAGES.get(code, ACTION_MESSAGES["server_error"]))}


## A clap everyone sees (live socket), at a person or at nobody in particular.
func clap(target := "") -> void:
	_send({"t": "clap", "target": target} if not target.is_empty() else {"t": "clap"})


## Tells everyone this person opened or closed the shop, or tries an item on (live socket; others see them walk to
## the shop booth and say what they try).
func send_shop(on: bool, item := "") -> void:
	_send({"t": "shop", "on": on, "item": item} if on and not item.is_empty() else {"t": "shop", "on": on})


## Relays a live match message (Phase 5).
func send_match(msg: Dictionary) -> void:
	var m := msg.duplicate()
	m["t"] = "match"
	_send(m)


static func uuid() -> String:
	var b := Crypto.new().generate_random_bytes(16)
	b[6] = (b[6] & 0x0f) | 0x40
	b[8] = (b[8] & 0x3f) | 0x80
	var h := b.hex_encode()
	return "%s-%s-%s-%s-%s" % [h.substr(0, 8), h.substr(8, 4), h.substr(12, 4), h.substr(16, 4), h.substr(20, 12)]


# --- discovery and sign-in ---------------------------------------------------------------------------------------

## Checks the discovery document and keeps it. "" when it is fine, else why not.
func _read_discovery(d: Dictionary) -> String:
	var versions: Array = d.get("spec_versions", [])
	var speaks := false
	for v: Variant in versions:
		speaks = speaks or String(v).begins_with(SPEC_MAJOR)
	if not speaks:
		return "This office speaks %s; this app speaks %s*. Update the app or the server." % [
			", ".join(PackedStringArray(versions)), SPEC_MAJOR]
	var ep: Dictionary = d.get("endpoints", {})
	if not ep.has("feed") or not ep.has("actions"):
		return "The office does not list its feed and actions."
	_endpoints = {"feed": OfficeUrl.resolve(base, String(ep["feed"])),
		"actions": OfficeUrl.resolve(base, String(ep["actions"])),
		"live": OfficeUrl.resolve(base, String(ep.get("live", "/v0/live")), true)}
	for k: String in _endpoints:
		if not OfficeUrl.may_carry_token(base, _endpoints[k]):
			return "The office's %s address (%s) is on another host or not secure; this app sends your sign-in only to %s over https." % [
				k, _endpoints[k], OfficeUrl.parse(base)["host"]]
	_auth = d.get("auth", {})
	if not String(_auth.get("type", "")) in ["oidc", "none"]:
		return "The office uses a sign-in this app does not know (%s)." % _auth.get("type", "none given")
	discovery = d
	return ""


## Signs in for an oidc office: the kept refresh token first, then (interactive) the browser.
func _sign_in(interactive: bool) -> Dictionary:
	var kept := keychain.load(_account())
	if not kept.is_empty():
		_set_state("connecting", "Signing in to %s…" % office_name())
		var r: Dictionary = await oidc.refresh(_auth, kept)
		if r["ok"]:
			_take_tokens(r["tokens"])
			Bench.milestone("signed_in", {"how": "kept"})
			return {"ok": true}
		if r["error"] != "expired":
			Bench.milestone("sign_in_failed", {"how": "kept", "why": r["error"]})
			return {"ok": false, "error": r["error"]}
		Bench.milestone("kept_sign_in_ended")
		keychain.erase(_account())
	if not interactive:
		return {"ok": false, "error": "Sign in to %s." % office_name(), "needs_sign_in": true}
	var md: Dictionary = await oidc.metadata(String(_auth.get("issuer", "")))
	if code_first(String(Bench.args.get("sign-in", "")), _auth.get("device_grant"),
			OS.has_feature("mobile") or OS.has_feature("web"),
			md["ok"] and OidcClient.offers_code(md.get("meta", {}))):
		_set_state("signing_in", "Sign in to %s in your browser…" % office_name())
		var c: Dictionary = await oidc.sign_in_with_code(_auth)
		if c["ok"]:
			_take_tokens(c["tokens"])
			Bench.milestone("signed_in", {"how": "code"})
			return {"ok": true}
		if not c.get("refused", false):
			Bench.milestone("sign_in_failed", {"how": "code", "why": c["error"]})
			return {"ok": false, "error": c["error"], "needs_sign_in": true}
		# the provider does not let this office's client sign in with a code: the browser, as on a computer
		Bench.milestone("code_refused", {"why": c["error"]})
	_set_state("signing_in", "Sign in to %s in your browser…" % office_name())
	var s: Dictionary = await oidc.sign_in(_auth)
	if not s["ok"]:
		Bench.milestone("sign_in_failed", {"how": "browser", "why": s["error"]})
		return {"ok": false, "error": s["error"], "needs_sign_in": true}
	_take_tokens(s["tokens"])
	Bench.milestone("signed_in", {"how": "browser"})
	return {"ok": true}


## Whether to sign in with a code rather than with the browser coming back to the app. Phones do when they can:
## Godot cannot take a link back into the app, and iOS takes back the listening address of an app in the
## background. `want` (--sign-in=code|browser) chooses on any device; the office can say yes or no for phones
## (auth.device_grant); else phones use a code when the provider offers it.
static func code_first(want: String, office_says: Variant, mobile: bool, offered: bool) -> bool:
	if want == "code" or want == "browser":
		return want == "code"
	if typeof(office_says) == TYPE_BOOL:
		return mobile and office_says
	return mobile and offered


## Opens the page of the sign-in with a code again (the person closed it, or it did not open).
func open_sign_in_page() -> void:
	if not oidc.code_page.is_empty():
		oidc.open_browser.call(oidc.code_page)


func _on_code_ready(code: String, page: String) -> void:
	Bench.milestone("code_shown")   # never the code itself
	_set_state("signing_in", "Sign in to %s in your browser and check that it shows this code. Then come back here."
		% office_name())
	sign_in_code.emit(code, page)


func _take_tokens(t: Dictionary) -> void:
	_tokens = t
	Packs.headers = _headers()
	if _remember and not String(t.get("refresh_token", "")).is_empty():
		var account := _account()
		var rt := String(t["refresh_token"])
		_keep_seq += 1
		var seq := _keep_seq
		# the keychain call takes some tens of milliseconds: off the main thread. Providers rotate refresh tokens,
		# so an older token must never overwrite a newer one: one write at a time, and a write that is no longer
		# the newest is dropped. Urgent: once the provider has rotated the token, the kept one no longer works, so
		# the new one must be kept before the app can be closed, not after the office's textures have loaded.
		AppQuit.run_task(func() -> void:
			_keep_mutex.lock()
			if seq == _keep_seq:
				var ok := keychain.save(account, rt)
				Bench.milestone.call_deferred("kept", {"ok": ok})
			_keep_mutex.unlock(), "keep sign-in", true)


## Refreshes the tokens once (several callers share one refresh). True when there are fresh tokens.
func _refresh() -> bool:
	if _auth.get("type") != "oidc":
		return false
	if _refreshing:
		while _refreshing:
			await get_tree().process_frame
		return Time.get_unix_time_from_system() < float(_tokens.get("expires_at", 0.0)) - 5.0
	var rt := String(_tokens.get("refresh_token", ""))
	if rt.is_empty():
		return false
	_refreshing = true
	var gen := _generation
	var r: Dictionary = await oidc.refresh(_auth, rt)
	_refreshing = false
	if gen != _generation:
		return false
	if not r["ok"]:
		# the reason in plain words (never a token), for the log and the end-to-end report
		Bench.milestone("refresh_failed", {"why": String(r["error"])})
		push_warning("office: could not renew the sign-in: %s" % String(r["error"]).left(200))
		if r["error"] == "expired":
			keychain.erase(_account())
			_tokens = {}
			close()
			_set_state("signed_out", "Your sign-in to %s has ended. Sign in again." % office_name())
		return false
	_take_tokens(r["tokens"])
	Bench.milestone("refreshed")
	return true


func _bearer() -> String:
	if _auth.get("type") != "oidc":
		return _as
	var t := String(_tokens.get("id_token" if _auth.get("token") == "id" else "access_token", ""))
	return t if not t.is_empty() else String(_tokens.get("id_token", ""))


func _headers() -> PackedStringArray:
	if _auth.get("type") == "oidc":
		return PackedStringArray(["Authorization: Bearer " + _bearer()])
	if not _as.is_empty() and not _as.contains("\n") and not _as.contains("\r"):
		return PackedStringArray(["X-Office-As: " + _as])
	return PackedStringArray()


func _get_json(url: String) -> Dictionary:
	var r: Dictionary = await HttpJson.request(self, url, HTTPClient.METHOD_GET,
		_headers() + PackedStringArray(["Accept: application/json"]))
	if int(r["status"]) == 401 and await _refresh():
		r = await HttpJson.request(self, url, HTTPClient.METHOD_GET, _headers() + PackedStringArray(["Accept: application/json"]))
	return r


## The keychain account for this office: its base URL.
func _account() -> String:
	return base


func _remember_office() -> void:
	var cf := ConfigFile.new()
	cf.load(OFFICES_FILE)
	cf.set_value("app", "last", base)
	cf.set_value(base, "name", office_name())
	cf.set_value(base, "at", Time.get_unix_time_from_system())
	cf.save(OFFICES_FILE)


# --- live socket and polling -----------------------------------------------------------------------------------

func _connect_socket() -> void:
	_ws = WebSocketPeer.new()
	_ws.inbound_buffer_size = WS_INBOUND_BYTES
	_ws.max_queued_packets = 4096
	_hello_sent = false
	_last_heard = _now()
	var err := _ws.connect_to_url(_endpoints["live"])
	if err != OK:
		_ws = null
		_socket_failed("Cannot open the live connection (%s)." % error_string(err))


func _process(_delta: float) -> void:
	var now := _now()
	if _auth.get("type") == "oidc" and not _refreshing and not _renewing and not _tokens.is_empty() \
			and now >= _refresh_retry_at and Time.get_unix_time_from_system() >= float(_tokens.get("refresh_at", 0.0)):
		_refresh_and_reconnect()
	if _ws != null:
		_ws.poll()
		match _ws.get_ready_state():
			WebSocketPeer.STATE_OPEN:
				if not _hello_sent:
					_hello_sent = true
					var hello := {"t": "hello", "token": _bearer(), "watching": _watching}
					if not cursor.is_empty():
						hello["cursor"] = cursor
					_ws.send_text(JSON.stringify(hello))
					_watch_sent = _watching
				while _ws != null and _ws.get_available_packet_count() > 0:
					var pkt := _ws.get_packet()
					_last_heard = now
					var msg: Variant = JSON.parse_string(pkt.get_string_from_utf8())
					if typeof(msg) == TYPE_DICTIONARY:
						_on_message(msg)
				if _ws != null and now - _last_ping > PING_EVERY_S:
					_last_ping = now
					_send({"t": "ping"})
				if _ws != null and now - _last_heard > SILENT_LIMIT_S:
					_ws.close(4000, "silent")
					_ws = null
					_socket_failed("The live connection went quiet.")
			WebSocketPeer.STATE_CLOSED:
				var code := _ws.get_close_code()
				_ws = null
				_on_closed(code)
	elif _retry_at > 0.0 and now >= _retry_at:
		_retry_at = 0.0
		_set_state("reconnecting", "Reconnecting to %s…" % office_name())
		_connect_socket()
	if _polling and now >= _poll_at:
		_poll_at = now + POLL_EVERY_S
		_poll()
	if _watch_sent != _watching and now >= _watch_at and state == "live":
		_watch_sent = _watching
		_send({"t": "watch", "watching": _watching})


func _on_message(m: Dictionary) -> void:
	match String(m.get("t", "")):
		"welcome":
			person = String(m.get("person", ""))
			_fails = 0
			_polling = false
			_set_state("live", "")
			Bench.milestone("live", {"person": person})
			welcomed.emit(person)
			if Bench.args.has("e2e-act") and OS.is_debug_build() and not _e2e_acted:
				_e2e_acted = true
				_e2e_act()
		"feed":
			if m.has("cursor"):
				cursor = String(m["cursor"])
			Feed.apply_update(m)
			Bench.milestone("update", {"replace": (m.get("replace", {}) as Dictionary).keys(),
				"events": (m.get("events", []) as Array).map(func(e: Dictionary) -> String: return String(e.get("id", ""))),
				"full": m.has("full")})
		"clap":
			clapped.emit(String(m.get("person", "")), String(m.get("target", "")))
		"watch":
			watch_changed.emit(String(m.get("person", "")), bool(m.get("watching", false)))
		"shop":
			shopping.emit(String(m.get("person", "")), bool(m.get("on", false)), String(m.get("item", "")))
		"match":
			match_message.emit(m)
		"error":
			var code := String(m.get("code", ""))
			if m.has("match"):
				# a refused match message (not accepted, over, not a player): only that match stops; the office stays
				match_message.emit(m)
			elif code == "unauthorized" and _auth.get("type") == "oidc":
				_refresh_and_reconnect()
			elif code == "forbidden":
				close()
				_set_state("error", String(m.get("message", "You are not a member of this office.")))
			elif code != "invalid":
				push_warning("office: the server said %s: %s" % [code, String(m.get("message", "")).left(200)])


## The socket closed: 4401 (sign-in expired) refreshes and comes back, 4403 ends the connection, others retry.
## 4408: the hello came too late (the app was busy, such as on a first start): the sign-in stays as it is.
func _on_closed(code: int) -> void:
	if code == 4401 and _auth.get("type") == "oidc":
		_refresh_and_reconnect()
	elif code == 4403:
		close()
		_set_state("error", "You are not a member of %s any more." % office_name())
	elif code == 4429:
		_fails = BACKOFF_S.size() - 1
		_socket_failed("The office asked this app to slow down.")
	elif code == 4408:
		_socket_failed("This device was too busy to answer the office in time.")
	else:
		_socket_failed("The live connection closed (%d)." % code)


func _socket_failed(why: String) -> void:
	_fails += 1
	var delay: float = BACKOFF_S[mini(_fails - 1, BACKOFF_S.size() - 1)] * randf_range(1.0, 1.25)
	_retry_at = _now() + delay
	if _fails >= 2 and not _polling:
		_polling = true   # updates keep coming while the socket is down
		_poll_at = _now()
	_set_state("polling" if _polling else "reconnecting", why)
	Bench.milestone("socket_down", {"why": why})


## New tokens, then a new live connection that signs in with them (the hello carries the cursor: nothing is
## missed). When the provider cannot be reached, the old tokens stay and it is tried again a little later.
func _refresh_and_reconnect() -> void:
	if _renewing:
		return
	_renewing = true
	var gen := _generation
	var ok: bool = await _refresh()
	_renewing = false
	if gen != _generation:
		return   # closed meanwhile (or the sign-in ended)
	if not ok:
		_refresh_retry_at = _now() + REFRESH_RETRY_S
		if _ws == null and _retry_at == 0.0:
			_socket_failed("Cannot renew the sign-in to %s." % office_name())
		return
	_refresh_retry_at = 0.0
	if _ws != null:
		_ws.close(1000, "new sign-in")
		_ws = null
	_retry_at = 0.0
	_connect_socket()


func _poll() -> void:
	var gen := _generation
	var feed := String(_endpoints["feed"])
	var url := feed + ("&" if feed.contains("?") else "?") + "since=" + cursor.uri_encode()
	var r: Dictionary = await _get_json(url)
	if gen != _generation or not _polling:
		return
	if int(r["status"]) == 304:
		return
	if r["ok"] and typeof(r["data"]) == TYPE_DICTIONARY:
		_on_message(r["data"] if (r["data"] as Dictionary).has("t") else {"t": "feed", "cursor": r["data"].get("cursor", cursor), "full": r["data"]})


func _send(m: Dictionary) -> void:
	if _ws != null and _ws.get_ready_state() == WebSocketPeer.STATE_OPEN and _hello_sent:
		_ws.send_text(JSON.stringify(m))


func _set_watching(on: bool) -> void:
	_watching = on
	_watch_at = _now() + 1.5   # a quick switch away and back sends nothing


func _set_state(s: String, msg: String) -> void:
	if s == state and msg == message:
		return
	state = s
	message = msg
	state_changed.emit(s, msg)


func _failed(why: String) -> Dictionary:
	_set_state("error", why)
	Bench.milestone("error", {"why": why})
	return {"ok": false, "error": why, "needs_sign_in": false}


static func _now() -> float:
	return Time.get_ticks_msec() / 1000.0


# --- tests -----------------------------------------------------------------------------------------------------

## End-to-end tests only (debug builds with --e2e-act): once live, sends a clap, the same clap again (same id) and a
## hello to oneself (which the office refuses), and writes each answer as an "action" milestone.
func _e2e_act() -> void:
	var id := uuid()
	for step: Array in [["clap", {}, id], ["clap", {}, id], ["hello", {"person": person}, ""]]:
		var r: Dictionary = await act(step[0], step[1], step[2])
		Bench.milestone("action", {"type": step[0], "ok": r["ok"], "error": r["error"], "message": r["message"],
			"duplicate": r["duplicate"]})


## End-to-end tests only (debug builds with --test-browser): stands in for the person's browser against a test
## identity provider that signs in without a page (server/tools/dev-issuer.ts): it asks for the sign-in page,
## then follows the provider's redirect to this app's loopback address (a sign-in with a code has no redirect: its
## page signs in at once). --test-login=<email> asks for that person (login_hint), for tests with two people.
## --test-browser=none opens nothing (the sign-in waits, for pictures of the screen).
func _test_browser(url: String) -> void:
	Bench.milestone("browser_opened")
	if String(Bench.args.get("test-browser", "")) == "none":
		return
	var who := String(Bench.args.get("test-login", ""))
	if not who.is_empty():
		url += ("&" if "?" in url else "?") + "login_hint=" + who.uri_encode()
	var r: Dictionary = await HttpJson.request(self, url)
	var location := HttpJson.header(r["headers"], "Location")
	if location.is_empty():
		if not r["ok"]:
			push_error("test browser: the provider did not redirect (%d)" % r["status"])
		return
	await HttpJson.request(self, location)
