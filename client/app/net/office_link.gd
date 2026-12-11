extends Node
## The connection to one office server (autoload "Link"): discovery, sign-in, the feed snapshot, the live socket
## (or polling while the socket cannot stay up) and actions (spec/docs/transport.md, spec/docs/auth.md).
## It fills Feed, and tells PackStore the office's address and sign-in for pack downloads.
##
## States: idle, connecting, signing_in, loading, live, polling, reconnecting, signed_out, error.
## The office in a browser (`play`, the office's own /play page): the page is signed in already (a cookie the app never
## reads), and the app asks the office's /play/token for a short access token, kept in memory only and asked for again
## before it runs out (server/src/play.ts). Signing out ends that sign-in at the office.

signal state_changed(state: String, message: String)
## A sign-in with a code is waiting for the person (phones): show `code`; `page` is where to type it on another device.
signal sign_in_code(code: String, page: String)
## The browser opened the office's sign-in page (a computer): the person signs in there, then comes back to the app.
signal sign_in_browser
## A sign-in in the browser (or with a code) went through: the person is still in the browser, and the app may come
## to the front (main.gd).
signal back_from_browser
signal welcomed(person: String)
signal clapped(person: String, target: String)
signal watch_changed(person: String, watching: bool)
signal shopping(person: String, on: bool, item: String)
signal match_message(msg: Dictionary)

const SPEC_MAJOR := OfficePeek.SPEC_MAJOR
const PING_EVERY_S := 25.0
const SILENT_LIMIT_S := 70.0       ## no message for this long: the socket is dead
const POLL_EVERY_S := 15.0
const BACKOFF_S := [1.0, 2.0, 4.0, 8.0, 15.0, 30.0]
const REFRESH_RETRY_S := 20.0      ## a refresh that could not reach the provider is tried again after this
const OFFICES_FILE := "user://offices.cfg"
const WS_INBOUND_BYTES := 8 * 1024 * 1024
const ACTION_SPEC := "agent-office-feed/0.1"
const NOT_MEMBER := "You are not a member of %s yet. Ask an admin of the office to add you, then try again."
## The office in a browser: where the page's sign-in gives the app a token, and how the app's requests say they are its.
const PLAY_TOKEN := "/play/token"
const PLAY_SIGNOUT := "/play/signout"
const PLAY_HEADER := "X-Agent-Office: play"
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
var play := false                  ## the office in a browser: tokens come from the page's sign-in (/play/token)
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
	elif PhoneKit.kit().has_plugin():   # Android: sign-in pages open in a Custom Tab over the app
		oidc.open_browser = func(url: String) -> void:
			if not PhoneKit.kit().open_tab(url):
				WebLink.open(url)
	oidc.code_ready.connect(_on_code_ready)
	oidc.browser_ready.connect(_on_browser_ready)
	get_tree().root.focus_entered.connect(func() -> void: _set_watching(true))
	get_tree().root.focus_exited.connect(func() -> void: _set_watching(false))
	set_process(false)


## Connects to the office at `url` (what a person typed, or a base URL), signs in when the office asks for it
## (with a kept refresh token when there is one; in the browser when `interactive`), loads the feed into Feed and
## goes live. Answers {ok, error, needs_sign_in, problem}: error says what went wrong and what to do, in plain
## words; problem names it for the connect screen's buttons (OfficePeek.judge's problems; sign_in when the person
## must sign in (again); sign_in_failed when a sign-in did not go through; not_member; setup when the office's
## discovery is wrong (its admin's to fix); down when its feed does not load; "" only for an address that is no
## office address). opts: interactive (default true), as (none mode with impersonate), remember (keep the sign-in in
## the keychain; default true), play (the office in a browser: the page's own office, signed in through the page;
## nothing is kept).
func open(url: String, opts: Dictionary = {}) -> Dictionary:
	close()
	var gen := _generation
	var u := OfficeUrl.from_input(url)
	if not String(u["error"]).is_empty():
		return _failed(u["error"])
	base = u["url"]
	discovery = {}   # the last office's: its name must not show for this one
	_auth = {}
	_as = String(opts.get("as", ""))
	play = bool(opts.get("play", false))
	_remember = bool(opts.get("remember", true)) and not play
	_set_state("connecting", "Reading %s…" % OfficeUrl.parse(base)["host"])
	var d: Dictionary = await HttpJson.request(self, base + "/.well-known/agent-office", HTTPClient.METHOD_GET,
		PackedStringArray(["Accept: application/json"]), "", 10.0, 256 * 1024)
	if gen != _generation:
		return {"ok": false, "error": "", "needs_sign_in": false, "problem": ""}
	var look := OfficePeek.judge(base, d)
	if not look["ok"]:
		if play and (not d["ok"] or typeof(d["data"]) != TYPE_DICTIONARY):
			# the office served this page: it is the office, out of reach now
			return _failed("Cannot reach %s. Check the connection, then try again." % OfficeUrl.parse(base)["host"], "offline")
		return _failed(look["message"], look["problem"])
	var check := _read_discovery(d["data"])
	if not check.is_empty():
		return _failed(check, "setup")
	Bench.milestone("discovered", {"office": OfficePeek.name_in(discovery), "auth": String(_auth.get("type", ""))})
	if _auth.get("type") == "oidc":
		var s: Dictionary
		if play:
			_set_state("connecting", "Signing in to %s…" % office_where())
			s = await _play_token()
		else:
			s = await _sign_in(bool(opts.get("interactive", true)))
		if gen != _generation:
			return {"ok": false, "error": "", "needs_sign_in": false, "problem": ""}
		if not s["ok"]:
			if s.get("needs_sign_in", false):
				_set_state("signed_out", s["error"])
				return {"ok": false, "error": s["error"], "needs_sign_in": true, "problem": String(s.get("problem", "sign_in"))}
			return _failed(s["error"], String(s.get("problem", "sign_in")))
	_set_state("loading", "Opening %s…" % office_where())
	var f: Dictionary = await _get_json(_endpoints["feed"])
	if gen != _generation:
		return {"ok": false, "error": "", "needs_sign_in": false, "problem": ""}
	if not f["ok"] or typeof(f["data"]) != TYPE_DICTIONARY:
		if int(f["status"]) == 403:
			# a full world says so in its own words (spec/docs/model.md, Joining, and a full world)
			var body: Variant = f.get("data")
			if typeof(body) == TYPE_DICTIONARY and String(body.get("code", "")) == "world_full" and not String(body.get("error", "")).is_empty():
				return _failed(String(body["error"]).left(200), "not_member")
			return _failed(NOT_MEMBER % office_where(), "not_member")
		if int(f["status"]) == 401:
			keychain.erase(_account())
			var again := "Your sign-in to %s has ended. Sign in again to open it." % office_where()
			_set_state("signed_out", again)
			return {"ok": false, "error": again, "needs_sign_in": true, "problem": "sign_in"}
		return _failed("Cannot load %s: %s Try again in a minute." % [office_where(), f["error"]], "down")
	if Feed.apply_snapshot(f["data"]) != OK:
		return _failed("%s sent something this app cannot read. Try again in a minute, or tell the office's admin."
			% office_where(), "down")
	cursor = String(f["data"].get("cursor", ""))
	Bench.milestone("feed", {"people": (f["data"].get("people", []) as Array).size(), "cursor": cursor})
	if not play:
		_remember_office()
	Packs.server_origin = OfficeUrl.origin(base)
	Packs.headers = _headers()
	set_process(true)
	_connect_socket()
	return {"ok": true, "error": "", "needs_sign_in": false, "problem": ""}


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
	_endpoints.erase("board")   # the demo office after a live one has no board
	person = ""
	cursor = ""
	Packs.headers = PackedStringArray()
	_set_state("idle", "")


## Forgets this office's sign-in on this computer and closes the connection. The office in a browser ends the page's
## sign-in at the office too (and with it the tokens it gave and the live socket).
func sign_out() -> void:
	if play and not base.is_empty() and _auth.get("type") == "oidc":
		# the socket closes first: the office closing it for this sign-out must not read as a sign-in that ended
		_tokens = {}
		close()
		var gen := _generation
		var r: Dictionary = await HttpJson.request(self, base + PLAY_SIGNOUT, HTTPClient.METHOD_POST,
			PackedStringArray([PLAY_HEADER, "Accept: application/json"]), "", 15.0, 64 * 1024)
		if gen != _generation:
			return   # opened again meanwhile
		if not r["ok"]:
			_set_state("error", "The sign-out did not reach %s. Try again, then sign out." % office_where())
			return
		_set_state("signed_out", "You signed out.")
		return
	if not base.is_empty():
		keychain.erase(_account())
	_tokens = {}
	close()
	_set_state("signed_out", "You signed out.")


## Whether the open office signs people in (an oidc office): the office in a browser then offers Sign out.
func signs_in() -> bool:
	return _auth.get("type") == "oidc"


## The office's own name (cleaned: OfficePeek.name_in), or its host when it gives none: a title, on a line of its own.
func office_name() -> String:
	var name := OfficePeek.name_in(discovery)
	return name if not name.is_empty() else String(OfficeUrl.parse(base).get("host", "the office"))


## The office as the app's own sentences name it: its address (InviteLink.short). The office's name is its own text
## (office_name: a title, on a line of its own); inside the app's words it could pass for them ("… too old for this
## office. Install the update from …"). The office in a browser names it: the page is the office's own.
func office_where() -> String:
	if play:
		return office_name()
	return InviteLink.short(base) if not base.is_empty() else "the office"


## How people sign in to the office being opened (OfficePeek.judge's sign_in): github, oidc, none, or "" before
## its discovery is read.
func sign_in_kind() -> String:
	return OfficePeek.sign_in_of(_auth)


## The host of the sign-in page the browser opened (a sign-in in the browser that is waiting), or "".
func sign_in_page_host() -> String:
	return OfficeUrl.host_shown(oidc.browser_page)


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
## when the server sends them, and id (the action's) once it went out. error is the server's code (forbidden,
## not_enough_coins, ...) or "offline", and "" when ok; message says it in plain words for people. `id`: the caller's,
## to send an action again as the same one (a message after no answer: MessageBar); a fresh UUID otherwise. A request
## with no answer, a server error or a failed source is sent again with the same id, so the server never applies it
## twice; never after the connection changed (another office, or a sign-out), so it never goes to another office.
func act(kind: String, fields: Dictionary = {}, id := "") -> Dictionary:
	if not _endpoints.has("actions"):
		return _refusal("offline")
	var body := action_body(kind, fields, id if not id.is_empty() else uuid())
	var gen := _generation
	var res := {}
	for attempt in 3:
		if gen != _generation:   # it waited to try again, and the office changed meanwhile
			return _refusal("offline", "The connection to the office changed.")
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
	res["id"] = String(body["id"])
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


## Whether the open office has a board (discovery endpoints.board, on the office's own host).
func has_board() -> bool:
	return _endpoints.has("board") and not base.is_empty()


## One request to the office's board (BoardApi, spec/docs/board.md): `path` goes after the board's address ("" for
## the board itself, "/threads?filter=open"), `body` is sent as JSON (null: no body). The sign-in is renewed once when
## the office answers 401 (it refused the request before doing anything). A write is never sent again by itself
## after no answer: it may have landed. Answers BoardApi.result().
func board(method: int, path: String, body: Variant = null, timeout_s := 20.0) -> Dictionary:
	if not has_board():
		return BoardApi.refusal("no_board")
	return await _signed(method, String(_endpoints["board"]) + path, body, timeout_s)


## One request to the office's own web API with the person's sign-in, as board() (ActivityApi: /v0/activity).
## `path` starts with "/" and goes after the office's address.
func request(method: int, path: String, body: Variant = null, timeout_s := 20.0) -> Dictionary:
	var url := base.trim_suffix("/") + path
	if base.is_empty() or not path.begins_with("/") or not OfficeUrl.may_carry_token(base, url):
		return BoardApi.refusal("offline")
	return await _signed(method, url, body, timeout_s)


func _signed(method: int, url: String, body: Variant, timeout_s: float) -> Dictionary:
	var gen := _generation
	var text := JSON.stringify(body) if body != null else ""
	var r := {}
	for attempt in 2:
		var h := _headers() + PackedStringArray(["Accept: application/json"])
		if body != null:
			h.append("Content-Type: application/json")
		r = await HttpJson.request(self, url, method, h, text, timeout_s)
		if gen != _generation:
			return BoardApi.refusal("offline")
		if int(r["status"]) != 401 or attempt == 1 or _auth.get("type") != "oidc" or not await _refresh():
			break
		if gen != _generation:
			return BoardApi.refusal("offline")
	return BoardApi.result(r)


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

## Checks the discovery document (its versions and sign-in are judged first: OfficePeek.judge) and keeps it. "" when it
## is fine, else why not.
func _read_discovery(d: Dictionary) -> String:
	var ep: Dictionary = d.get("endpoints", {}) if typeof(d.get("endpoints")) == TYPE_DICTIONARY else {}
	if typeof(ep.get("feed")) != TYPE_STRING or typeof(ep.get("actions")) != TYPE_STRING \
			or typeof(ep.get("live", "")) != TYPE_STRING:
		return "%s does not list its feed and actions, so Agent Office cannot open it. Tell the office's admin." % \
			InviteLink.display(base)
	_endpoints = {"feed": OfficeUrl.resolve(base, String(ep["feed"])),
		"actions": OfficeUrl.resolve(base, String(ep["actions"])),
		"live": OfficeUrl.resolve(base, String(ep.get("live", "/v0/live")), true)}
	for k: String in _endpoints:
		if not OfficeUrl.may_carry_token(base, _endpoints[k]):
			return ("The office's %s address (%s) is on another host or not secure, and Agent Office sends your sign-in only to %s"
				+ " over https. Tell the office's admin.") % [k, _endpoints[k], OfficeUrl.parse(base)["host"]]
	# the board is optional: an office whose board is elsewhere (another host, plain http) opens without it
	if typeof(ep.get("board")) == TYPE_STRING and not String(ep["board"]).is_empty():
		var board_at := OfficeUrl.resolve(base, String(ep["board"]))
		if OfficeUrl.may_carry_token(base, board_at):
			_endpoints["board"] = board_at
		else:
			push_warning("office: the board's address is on another host or not secure; the app leaves the board out")
	_auth = d.get("auth", {})
	discovery = d
	return ""


## Signs in for an oidc office: the kept refresh token first, then (interactive) the browser.
func _sign_in(interactive: bool) -> Dictionary:
	var kept := keychain.load(_account())
	var ended := false
	if not kept.is_empty():
		_set_state("connecting", "Signing in to %s…" % office_where())
		var r: Dictionary = await oidc.refresh(_auth, kept)
		if r["ok"]:
			_take_tokens(r["tokens"])
			Bench.milestone("signed_in", {"how": "kept"})
			return {"ok": true}
		if r["error"] != "expired":
			Bench.milestone("sign_in_failed", {"how": "kept", "why": r["error"]})
			return {"ok": false, "problem": "offline", "error": "Cannot sign in to %s right now: %s Try again in a minute." % [
				office_where(), String(r["error"]).trim_suffix(".") + "."]}
		Bench.milestone("kept_sign_in_ended")
		keychain.erase(_account())
		ended = true
	if not interactive:
		return {"ok": false, "needs_sign_in": true, "error": ("Your sign-in to %s has ended. Sign in again to open it."
			if ended else "Sign in to %s to open it.") % office_where()}
	if PhoneKit.kit().has_plugin() and _auth.get("app_redirect") == true:
		# Android, and the provider takes the app's own return address: a Custom Tab that comes back to the app
		_set_state("signing_in", "Sign in to %s…" % office_where())
		var a: Dictionary = await oidc.sign_in_app(_auth, PhoneKit.kit())
		if not a["ok"]:
			Bench.milestone("sign_in_failed", {"how": "app", "why": a["error"]})
			return {"ok": false, "error": a["error"], "needs_sign_in": true, "problem": "sign_in_failed"}
		_take_tokens(a["tokens"])
		Bench.milestone("signed_in", {"how": "app"})
		back_from_browser.emit()
		return {"ok": true}
	var md: Dictionary = await oidc.metadata(String(_auth.get("issuer", "")))
	if code_first(String(Bench.args.get("sign-in", "")), _auth.get("device_grant"), OS.has_feature("mobile"),
			md["ok"] and OidcClient.offers_code(md.get("meta", {}))):
		_set_state("signing_in", "Sign in to %s in your browser…" % office_where())
		var c: Dictionary = await oidc.sign_in_with_code(_auth)
		if c["ok"]:
			_take_tokens(c["tokens"])
			Bench.milestone("signed_in", {"how": "code"})
			back_from_browser.emit()
			return {"ok": true}
		if not c.get("refused", false):
			Bench.milestone("sign_in_failed", {"how": "code", "why": c["error"]})
			return {"ok": false, "error": c["error"], "needs_sign_in": true, "problem": "sign_in_failed"}
		# the provider does not let this office's client sign in with a code: the browser, as on a computer
		Bench.milestone("code_refused", {"why": c["error"]})
	_set_state("signing_in", "Sign in to %s in your browser…" % office_where())
	var s: Dictionary = await oidc.sign_in(_auth, office_where())
	if not s["ok"]:
		Bench.milestone("sign_in_failed", {"how": "browser", "why": s["error"]})
		return {"ok": false, "error": s["error"], "needs_sign_in": true, "problem": "sign_in_failed"}
	_take_tokens(s["tokens"])
	Bench.milestone("signed_in", {"how": "browser"})
	back_from_browser.emit()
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


## Opens the sign-in page again (the person closed it, or it did not open): the page of a sign-in with a code, or
## the office's sign-in page of a sign-in in the browser that is waiting.
func open_sign_in_page() -> void:
	var page := oidc.code_page if not oidc.code_page.is_empty() else oidc.browser_page
	if not page.is_empty():
		oidc.open_browser.call(page)


func _on_browser_ready() -> void:
	Bench.milestone("browser_page")
	_set_state("signing_in", "Waiting for the sign-in in your browser…")
	sign_in_browser.emit()


func _on_code_ready(code: String, page: String) -> void:
	Bench.milestone("code_shown")   # never the code itself
	_set_state("signing_in", "Sign in to %s in your browser and check that it shows this code. Then come back here."
		% office_where())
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
	if play:
		return await _play_refresh()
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
			_set_state("signed_out", "Your sign-in to %s has ended. Sign in again." % office_where())
		return false
	_take_tokens(r["tokens"])
	Bench.milestone("refreshed")
	return true


## The office in a browser: a token from the page's sign-in. {ok} with the tokens taken; else {ok: false, error,
## needs_sign_in} (the page is not signed in, or its sign-in ended) or {ok: false, error, offline} (no answer).
func _play_token() -> Dictionary:
	var r: Dictionary = await HttpJson.request(self, base + PLAY_TOKEN, HTTPClient.METHOD_POST,
		PackedStringArray([PLAY_HEADER, "Accept: application/json"]), "", 20.0, 64 * 1024)
	var d: Dictionary = r["data"] if typeof(r["data"]) == TYPE_DICTIONARY else {}
	var status := int(r["status"])
	if r["ok"] and typeof(d.get("access_token")) == TYPE_STRING and typeof(d.get("expires_in")) in [TYPE_INT, TYPE_FLOAT]:
		var now := Time.get_unix_time_from_system()
		var life := clampf(float(d["expires_in"]), 0.0, 3600.0)
		_take_tokens({"access_token": String(d["access_token"]), "expires_at": now + life,
			"refresh_at": now + maxf(life * 0.75, life - 60.0)})
		Bench.milestone("signed_in", {"how": "page"})
		return {"ok": true}
	if status == 401:
		return {"ok": false, "error": "Sign in to %s." % office_where(), "needs_sign_in": true}
	if status == 0:
		return {"ok": false, "error": "Cannot reach %s. Check the connection, then try again." % office_where(), "offline": true}
	var says := String(d.get("message", "")) if typeof(d.get("message")) == TYPE_STRING else ""
	return {"ok": false, "error": says.left(300) if not says.is_empty() else "%s could not sign you in (%d). Try again."
		% [office_where(), status]}


## The office in a browser's refresh: a new token from the page's sign-in. A sign-in that has ended (signed out here or
## in another tab, ended by an admin, run out) ends the connection; no answer is tried again later.
func _play_refresh() -> bool:
	_refreshing = true
	var gen := _generation
	var r: Dictionary = await _play_token()
	_refreshing = false
	if gen != _generation:
		return false
	if r["ok"]:
		Bench.milestone("refreshed")
		return true
	Bench.milestone("refresh_failed", {"why": String(r["error"])})
	if r.get("needs_sign_in", false):
		_tokens = {}
		close()
		_set_state("signed_out", "Your sign-in to %s has ended. Sign in again." % office_where())
	return false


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
		_set_state("reconnecting", "Reconnecting to %s…" % office_where())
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
		_set_state("error", "You are no longer a member of %s. If that is a mistake, ask an admin of the office." % office_where())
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
			_socket_failed("Cannot renew the sign-in to %s." % office_where())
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


func _failed(why: String, problem := "") -> Dictionary:
	_set_state("error", why)
	Bench.milestone("error", {"why": why, "problem": problem})
	return {"ok": false, "error": why, "needs_sign_in": false, "problem": problem}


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
