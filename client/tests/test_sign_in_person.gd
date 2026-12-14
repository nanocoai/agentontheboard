extends Node
## The office in a browser when the page's sign-in becomes another person's, in another tab of the same browser (Link,
## Hud), against a small office on this computer (PageOffice: loopback only, on a thread of its own). Its /play/token
## names the person, as the Office Server's does (spec/docs/auth.md), and all it answers is for the person of the token
## it gets. alice is on the screen first:
##   a new token for alice (after no answer, after a 401): the next try goes by itself, an action and a board post too
##   the page is carol's: no try goes out as her, not a first one either, nor a board post or a live message (a clap,
##     the shop, a game's); the words say why
##   then carol's whole feed comes (a hello with her token and no cursor; without a socket a whole poll): the view, the
##     board and what may be done are hers, alice's card and her draft are gone, a line says who is signed in, and what
##     carol does goes out as her; an answer to alice's last poll that comes late changes nothing
##   alice, carol and alice again before any feed came: it is alice's office as before, with her draft, and a try of hers
##     that waited goes on
##   an office that names nobody (an older one): as before, a try stops at each new token, and the feed goes on
##   no answer from /play/token, or 401 (signed out): nothing goes out
##   the demo office's "Acting as" is no change of person; a padel game that waits goes with the person
## Where the next step needs the app to have an answer, the test waits for what the app holds (its cursor), and not only
## for what the office wrote down: the office writes a request down before its answer is on its way.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_sign_in_person.tscn      (TEST_VERBOSE=1 prints every check)

const FEED := "res://demo/feed.json"
const DRAFT := "Alice's own words"
const CAROL := "Carolina Montgomery-Wollstone"   ## carol's name here: a long one, for the line that says it

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _office: PageOffice
var _hud: Hud
var _changes := 0   ## how often Link said that the person changed


func _ready() -> void:
	get_tree().create_timer(150.0).timeout.connect(func() -> void:
		print("FAIL: test_sign_in_person timed out")
		_office.stop()   # its thread would keep the test from ending
		get_tree().quit(1))
	OfficeActions.local = false
	Link.person_changed.connect(func() -> void: _changes += 1)
	await _same_person()
	await _another_person()
	await _without_a_socket()
	await _and_back()
	await _older_office()
	await _no_token()
	await _not_a_change()
	print("test_sign_in_person: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)


func _eq(got: Variant, want: Variant, what: String) -> void:
	_check(got == want, "%s: got %s, want %s" % [what, got, want])


func _until(cond: Callable, seconds := 10.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


## Opens a new office in the page signed in as alice, with its HUD; `plan`: PageOffice.plan's entries. What the office
## wrote down until then is cleared, except without a socket.
func _open(plan := {}) -> void:
	_changes = 0
	_office = PageOffice.new(JSON.parse_string(FileAccess.get_file_as_string(FEED)), plan)
	var r: Dictionary = await Link.open(_office.url, {"play": true})
	_eq([r["ok"], OfficeActions.me()], [true, "alice"], "the office opens, as alice")
	_hud = Hud.new()
	_hud.live = true
	add_child(_hud)
	_check(await _until(func() -> bool: return _board_of() == "alice"), "the board is read as alice")
	if plan.get("no_live", false):
		return   # the first poll comes by itself, perhaps already: nothing is cleared
	_check(await _until(func() -> bool: return Link.state == "live" and Link.cursor == "live-1"), "it is live")
	_office.clear()


func _close() -> void:
	Link.close()
	_hud.queue_free()
	await _frames(2)
	_office.stop()


## Whose board the HUD shows.
func _board_of() -> String:
	return String(_hud.board.info.get("person", "")) if _hud.board != null else ""


## Alice writes to bob on his card, and sends nothing.
func _write_draft() -> void:
	_hud.open_panel("card", "bob")
	await _frames(2)
	var open := _hud._panel.find_child("MessageOpen", true, false) as Button
	open.pressed.emit()
	await _frames(2)
	var t := _hud._panel.find_child("MessageText", true, false) as TextEdit
	t.text = DRAFT
	t.text_changed.emit()


## A clap, the shop and a game's message, over the live connection.
func _live_messages() -> void:
	Link.clap("bob")
	Link.send_shop(true, "mug")
	Link.send_match({"match": "m1"})


func _toasts() -> PackedStringArray:
	var out := PackedStringArray()
	for l: Label in _hud.toasts.find_children("*", "Label", true, false):
		out.append(l.text)
	return out


# --- the same person -------------------------------------------------------------------------------------------------

func _same_person() -> void:
	await _open()
	# no answer, and meanwhile the app takes the page's new token, alice's
	var r: Dictionary = await _act_while("id-of-alice-1", [0], func() -> void: await Link._refresh())
	_eq([r["ok"], _office.seen("act")], [true, ["act alice.1 clap id-of-alice-1 0", "act alice.2 clap id-of-alice-1 200"]],
		"same person, no answer: the next try goes by itself, with the new token and the same id")
	# her token ran out: a 401, the page's new token, and the same action again
	_office.clear()
	_office.end_tokens()
	r = await Link.act("clap", {}, "id-of-alice-2")
	_eq([r["ok"], _office.seen("act")], [true, ["act alice.2 clap id-of-alice-2 401", "act alice.3 clap id-of-alice-2 200"]],
		"same person, a 401: it goes again by itself")
	_office.clear()
	_office.end_tokens()
	r = await Link.board(HTTPClient.METHOD_POST, "/threads", {"title": "A thread"})
	_eq([r["ok"], _office.seen("board")], [true, ["board alice.3 POST /threads 401", "board alice.4 POST /threads 200"]],
		"same person, a 401: a board post goes again by itself")
	# a new live connection with her new token goes on from the cursor, and nothing of hers is gone
	await _write_draft()
	_office.clear()
	Link._refresh_and_reconnect()
	_check(await _until(func() -> bool: return Link.cursor == "live-5"), "same person: a new connection")
	await _frames(3)
	_eq([_office.seen("hello"), _changes, _hud.panel_kind(), MessageBar.draft_of(_hud, "bob").text],
		[["hello alice.5 cursor=live-1"], 0, "card", DRAFT], "same person, a new connection: it goes on from the cursor")
	await _close()


# --- another person --------------------------------------------------------------------------------------------------

func _another_person() -> void:
	await _open()
	await _write_draft()
	ReplyBar.answered["w1"] = Time.get_unix_time_from_system() + 900.0
	# no answer, and meanwhile the page is carol's: the socket of alice's ended sign-in closes, the app takes carol's token
	_office.set_plan("hold_feed", true)
	var r: Dictionary = await _act_while("id-of-alice-3", [0], func() -> void:
		_office.sign_in("carol")
		_check(await _until(func() -> bool: return _office.seen("hello").size() == 1), "another person: a new connection"))
	_eq([r["error"], r["message"], r.get("id"), _office.seen("act")],
		["offline", Link.SIGN_IN_CHANGED, "id-of-alice-3", ["act alice.1 clap id-of-alice-3 0"]],
		"another person, no answer: no try goes out as carol, and the words say why")
	# the app knows that the page is carol's, and alice's view is still on the screen: not even a first try goes out
	_office.clear()
	var tries := [await Link.act("clap"), await Link.act("clap", {}, "id-of-alice-4")]
	var asks := [await Link.board(HTTPClient.METHOD_POST, "/threads", {"title": "Alice's thread"}),
		await Link.request(HTTPClient.METHOD_POST, "/v0/activity", {"days": []})]
	_eq([OfficeActions.me(), tries[0]["message"], tries[0].has("id"), tries[1].get("id")],
		["alice", Link.SIGN_IN_CHANGED, false, "id-of-alice-4"], "another person, a first try: it stays here, and its id is the caller's")
	_eq([asks[0]["ok"], asks[0]["message"], asks[1]["ok"], asks[1]["message"], _office.seen("")],
		[false, Link.SIGN_IN_CHANGED, false, Link.SIGN_IN_CHANGED, []], "another person: board posts and the rest stay here too")
	_live_messages()
	await get_tree().create_timer(0.3).timeout   # time enough for them to arrive
	_eq(_office.seen("live"), [], "another person: no clap of alice's, nor her shop or game, over carol's connection")
	# carol's feed comes
	_eq([_changes, _hud.panel_kind()], [0, "card"], "another person: alice's view stays until carol's feed is here")
	_office.set_plan("hold_feed", false)
	_check(await _until(func() -> bool: return _changes == 1), "another person: carol's feed came")
	_eq([OfficeActions.me(), OfficeActions.can("buy"), _hud.panel_kind(), _hud._panel, ReplyBar.answered.is_empty()],
		["carol", false, "", null, true], "another person: what is on the screen, and what may be done, is carol's")
	_check(_hud.root.get_children().all(func(c: Node) -> bool: return not c is Sheet or c.is_queued_for_deletion()),
		"another person: alice's card is gone at once")
	_eq(_toasts(), PackedStringArray(["Signed in as %s now." % WorldWords.name_in("Carolina Montgomery-Wol…")]),
		"another person: a line says who is signed in")
	var line := (_hud.toasts.get_child(0) as Control).get_combined_minimum_size().x
	_check(line <= 360.0, "another person: that line fits a small phone, 360 wide (%d)" % line)
	_check(await _until(func() -> bool: return _board_of() == "carol"), "another person: the board is read again, as carol")
	await _frames(2)
	_hud.open_panel("card", "bob")
	await _frames(2)
	_eq([_hud.root.find_children("MessageText", "", true, false).size(), MessageBar.draft_of(_hud, "bob").text], [0, ""],
		"another person: alice's draft is not carol's to see")
	_office.clear()
	r = await Link.act("clap", {}, "id-of-carol-1")
	_eq([r["ok"], _office.seen("act")], [true, ["act carol.2 clap id-of-carol-1 200"]], "carol's own action goes out as her")
	_live_messages()
	await _until(func() -> bool: return _office.seen("live").size() == 3)
	_eq(_office.seen("live"), ["live carol.2 clap", "live carol.2 shop", "live carol.2 match"], "and so do her live messages")
	_hud.close_panel()
	# a 401 tells it first (the socket is still open): alice comes back, and carol's board post and action stay here
	_office.clear()
	_office.sign_in("alice", false)
	r = await Link.act("clap", {}, "id-of-carol-2")
	_eq([r["message"], r.get("id"), _office.seen("act")], [Link.SIGN_IN_CHANGED, "id-of-carol-2", ["act carol.2 clap id-of-carol-2 401"]],
		"another person, a 401: the action does not go again")
	_check(await _until(func() -> bool: return _changes == 2 and _board_of() == "alice"), "a 401 is enough: her feed comes")
	_eq([OfficeActions.me(), _office.seen("hello")], ["alice", ["hello alice.3 cursor="]],
		"another person: the hello asks for the whole feed")
	_office.clear()
	_office.sign_in("carol", false)
	r = await Link.board(HTTPClient.METHOD_POST, "/threads", {"title": "Alice's thread"})
	_eq([r["message"], _office.seen("board").filter(func(s: String) -> bool: return s.contains(" POST "))],
		[Link.SIGN_IN_CHANGED, ["board alice.3 POST /threads 401"]], "another person, a 401: a board post does not go again")
	await _close()


func _without_a_socket() -> void:
	await _open({"no_live": true})
	_check(await _until(func() -> bool: return Link.cursor == "poll-1"), "no socket: it asks for what changed")
	_eq(_office.seen("feed"), ["feed alice.1 /v0/feed", "feed alice.1 /v0/feed?since=first-1"], "no socket: since the cursor")
	# alice's next poll gets its answer late: after the page is carol's and her feed is here
	_office.clear()
	_office.set_plan("hold_poll", true)
	Link._poll_at = 0.0
	_check(await _until(func() -> bool: return _office.seen("feed").size() == 1), "no socket: alice's next poll")
	_office.sign_in("carol")
	await Link._refresh()
	_check(await _until(func() -> bool: return _changes == 1), "no socket: carol's feed came")
	_eq([OfficeActions.me(), _office.seen("feed")], ["carol", ["feed alice.1 /v0/feed?since=poll-1", "feed carol.2 /v0/feed"]],
		"no socket: a whole feed, as carol")
	_office.set_plan("hold_poll", false)
	_check(await _until(func() -> bool: return _office.seen("late").size() == 1), "no socket: alice's late answer went out")
	_check(await _until(func() -> bool: return Link.find_children("*", "HTTPRequest", false, false).is_empty()),
		"no socket: alice's late answer came")
	_eq([OfficeActions.me(), _changes], ["carol", 1], "no socket: alice's late answer changes nothing")
	await _close()


## alice signs out in another tab, carol signs in, and alice again, before any of their feeds is here, while an action of
## alice's waits for its answer.
func _and_back() -> void:
	await _open()
	await _write_draft()
	_office.set_plan("hold_feed", true)
	var r: Dictionary = await _act_while("id-of-alice-5", [], func() -> void:
		for who: String in ["carol", "alice"]:
			_office.clear()
			_office.sign_in(who)
			_check(await _until(func() -> bool: return _office.seen("hello").size() == 1), "and back: a new connection as " + who))
	_eq([r["ok"], _office.seen("act")], [true, ["act alice.1 clap id-of-alice-5 401", "act alice.4 clap id-of-alice-5 200"]],
		"and back: her try goes on by itself, as her")
	_eq((await Link.act("clap"))["ok"], true, "and back: alice's view is hers, and what she does goes out")
	_office.set_plan("hold_feed", false)
	_check(await _until(func() -> bool: return String(Feed.snapshot.get("cursor", "")).begins_with("whole")), "and back: her feed came")
	_eq([_changes, OfficeActions.me(), _hud.panel_kind(), MessageBar.draft_of(_hud, "bob").text], [0, "alice", "card", DRAFT],
		"and back: her card and her draft are still here")
	await _close()


## An office that does not say whose the page's token is.
func _older_office() -> void:
	await _open({"names": false})
	var r: Dictionary = await _act_while("id-of-alice-6", [0], func() -> void: await Link._refresh())
	_eq([r["message"], r.get("id"), _office.seen("act").size()], [Link.SIGN_IN_CHANGED, "id-of-alice-6", 1],
		"older office: a try stops at each new token, as before")
	r = await Link.act("clap")
	_eq([r["ok"], _changes], [true, 0], "older office: the next action goes out")
	_office.clear()
	_office.end_tokens()
	r = await Link.board(HTTPClient.METHOD_POST, "/threads", {"title": "A thread"})
	_eq([r["ok"], _office.seen("board").size()], [true, 2], "older office: a board post goes again after a 401, as before")
	_office.sign_in("alice")
	_check(await _until(func() -> bool: return _office.seen("hello").size() == 1), "older office: a new connection")
	_check(_office.seen("hello").all(func(s: String) -> bool: return s.ends_with(" cursor=live-1")),
		"older office: it goes on from the cursor, as before (%s)" % [_office.seen("hello")])
	await _close()


## /play/token does not answer, and then says that the page is signed out.
func _no_token() -> void:
	await _open()
	_office.set_plan("no_token", true)
	_office.end_tokens()
	var r: Dictionary = await Link.act("clap", {}, "id-of-alice-7")
	_eq([r["error"], _office.seen("act"), _changes], ["unauthorized", ["act alice.1 clap id-of-alice-7 401"], 0],
		"no answer from /play/token: the action does not go again")
	_check(Link.state != "signed_out", "no answer from /play/token: the app stays in the office (%s)" % Link.state)
	_office.set_plan("no_token", false)
	_office.clear()
	_office.sign_in("")
	_check(await _until(func() -> bool: return Link.state == "signed_out"), "signed out in another tab: the app says so")
	_eq([_office.seen("act"), _changes], [[], 0], "signed out in another tab: nothing goes out")
	await _close()


## The demo office's shop lets one act as someone else: the same person at the screen. And main.gd's part.
func _not_a_change() -> void:
	_changes = 0
	Feed.apply_snapshot(JSON.parse_string(FileAccess.get_file_as_string(FEED)))
	Feed.apply_update({"replace": {"viewer": {"person": "carol", "roles": ["member"], "can": []}}})
	_eq([OfficeActions.me(), _changes], ["carol", 0], "the demo office's \"Acting as\" is no change of person")
	var app: Node = load("res://app/main.tscn").instantiate()
	app.set("autostart", false)
	add_child(app)
	await _frames(2)
	app.set("_padel_waiting", true)
	app.set("_padel_wait_opts", {"mode": "live"})
	Link.person_changed.emit()
	_eq([app.get("_padel_waiting"), app.get("_padel_wait_opts")], [false, {}], "a padel game that waits goes with the person")
	app.queue_free()
	await _frames(2)


# --- an action that waits for its answer -----------------------------------------------------------------------------

## An action of the person on the screen. The office holds the answer to its first try until `meanwhile` is done; `first`:
## what it answers then (PageOffice.plan's actions; none: by the try's token). Answers what Link.act does.
func _act_while(id: String, first: Array, meanwhile: Callable) -> Dictionary:
	_office.set_plan("actions", first)
	_office.set_plan("hold_act", true)
	var box := {}
	var go := func() -> void: box["res"] = await Link.act("clap", {}, id)
	go.call()
	_check(await _until(func() -> bool: return _office.seen("held").size() == 1), "%s: the first try went out" % id)
	await meanwhile.call()
	_office.set_plan("hold_act", false)
	_check(await _until(func() -> bool: return box.has("res"), 15.0), "%s: the action got its answer" % id)
	return box.get("res", {"ok": null, "error": "", "message": ""})


# --- the office ------------------------------------------------------------------------------------------------------

## An office whose page has one sign-in (`page`): its tokens are "<person>.<number>", and a sign-out, another sign-in or
## end_tokens ends the ones before (401, and a live socket closes with 4401). It writes down each request, in order:
##   "token <person>.<n>", "feed <token> <path>", "late <token>" (a poll's answer that was held),
##   "held <token>" (an action whose answer waits), "act <token> <type> <id> <status>" (0: no answer),
##   "board <token> <METHOD> <path> <status>", "ask <token> <path> <status>" (the rest), "hello <token> cursor=<cursor>",
##   "live <token> <clap, shop or match>"
class PageOffice:
	var url := ""
	var _http := TCPServer.new()
	var _sockets := TCPServer.new()
	var _thread := Thread.new()
	var _lock := Mutex.new()
	var _feed := {}
	var _seen: Array[String] = []
	var _page := "alice"
	var _last := 0              ## the last token's number
	var _first_good := 0        ## tokens before this number have ended
	var _hang_up := false       ## the live sockets of ended tokens close at once
	var _ended := false
	## names: /play/token names the person; no_token: it does not answer; actions: the next actions' statuses (0: no
	## answer), then by the token (200, or 401); hold_act: their answers wait; hold_feed: so does the live socket's whole
	## feed; hold_poll: and the answer to a poll since a cursor; no_live: no live socket.
	var _plan := {"names": true, "no_token": false, "actions": [], "hold_act": false, "hold_feed": false,
		"hold_poll": false, "no_live": false}

	func _init(feed: Dictionary, plan: Dictionary) -> void:
		_feed = feed
		for p: Dictionary in _feed["people"]:
			if p["id"] == "carol":
				p["name"] = CAROL
		_plan.merge(plan, true)
		_http.listen(0, "127.0.0.1")
		_sockets.listen(0, "127.0.0.1")
		url = "http://127.0.0.1:%d" % _http.get_local_port()
		_thread.start(_serve)

	func stop() -> void:
		_locked(func() -> void: _ended = true)
		if _thread.is_started():
			_thread.wait_to_finish()
		_http.stop()
		_sockets.stop()

	func set_plan(key: String, value: Variant) -> void:
		_locked(func() -> void: _plan[key] = value)

	## The page's sign-in is `who`'s from now on ("": signed out); `hang_up`: the live sockets of the one before close.
	func sign_in(who: String, hang_up := true) -> void:
		_locked(func() -> void:
			_page = who
			_first_good = _last + 1
			_hang_up = hang_up)

	## The tokens given so far have run out; the page's sign-in stays.
	func end_tokens() -> void:
		_locked(func() -> void: _first_good = _last + 1)

	## What it wrote down that starts with `what`, in order.
	func seen(what: String) -> Array:
		var out := []
		_locked(func() -> void: out.assign(_seen.filter(func(s: String) -> bool: return what.is_empty() or s.begins_with(what + " "))))
		return out

	func clear() -> void:
		_locked(func() -> void: _seen.clear())

	func _locked(f: Callable) -> void:
		_lock.lock()
		f.call()
		_lock.unlock()

	## The feed for `who`: carol may do less than alice.
	func _feed_of(who: String, cursor: String) -> Dictionary:
		var f := _feed.duplicate()
		f["cursor"] = cursor
		f["viewer"] = {"person": who, "roles": ["member"], "can": ["clap", "message", "reply"] + (["buy"] if who == "alice" else [])}
		return f

	# --- on its thread, each turn with the lock held ---

	func _serve() -> void:
		var requests: Array = []   # {tcp, got, path, token, whole}: `whole` once it is read
		var clients: Array = []    # {ws, token, owes (the whole feed is due)}
		while true:
			_lock.lock()
			var over := _ended
			if not over:
				while _http.is_connection_available():
					requests.append({"tcp": _http.take_connection(), "got": PackedByteArray(), "whole": false})
				while _sockets.is_connection_available():
					var tcp := _sockets.take_connection()
					if _plan["no_live"]:
						tcp.put_data("HTTP/1.1 404 Not Found\r\nContent-Type: text/plain\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".to_ascii_buffer())
						tcp.disconnect_from_host()
						continue
					var ws := WebSocketPeer.new()
					ws.outbound_buffer_size = 1 << 20
					ws.accept_stream(tcp)
					clients.append({"ws": ws, "token": "", "owes": false})
				for r: Dictionary in requests.duplicate():
					if _answered(r):
						requests.erase(r)
				for c: Dictionary in clients.duplicate():
					if not _talk(c):
						clients.erase(c)
				_hang_up = false
			_lock.unlock()
			if over:
				return
			OS.delay_msec(2)

	func _good(token: String) -> bool:
		return token.get_slice(".", 1).to_int() >= _first_good and not token.is_empty()

	## One step of a request; true when its connection is done.
	func _answered(r: Dictionary) -> bool:
		var tcp: StreamPeerTCP = r["tcp"]
		tcp.poll()
		if tcp.get_status() != StreamPeerTCP.STATUS_CONNECTED:
			return true
		if tcp.get_available_bytes() > 0:
			r["got"] = (r["got"] as PackedByteArray) + (tcp.get_partial_data(tcp.get_available_bytes())[1] as PackedByteArray)
		var text := (r["got"] as PackedByteArray).get_string_from_utf8()
		var end := text.find("\r\n\r\n")
		if end < 0:
			return false
		var lines := text.left(end).split("\r\n")
		var body := text.substr(end + 4)
		if body.to_utf8_buffer().size() < HttpJson.header(lines, "Content-Length").to_int():
			return false
		var token := HttpJson.header(lines, "Authorization").trim_prefix("Bearer ")
		var path := lines[0].get_slice(" ", 1)
		var a: Variant = _page_for(lines[0].get_slice(" ", 0), path, token, body, not r["whole"])
		r["whole"] = true
		if a == null:
			return false   # later
		if int(a[0]) > 0:
			var out := JSON.stringify(a[1]).to_utf8_buffer()
			tcp.put_data(("HTTP/1.1 %d Answer\r\nContent-Type: application/json\r\nContent-Length: %d\r\nConnection: close\r\n\r\n"
				% [a[0], out.size()]).to_ascii_buffer() + out)
		tcp.disconnect_from_host()
		return true

	## The answer to a request: [status, data] (status 0: none, the connection ends), or null: later. `first`: it has not
	## been looked at before.
	func _page_for(method: String, path: String, token: String, body: String, first: bool) -> Variant:
		var who := token.get_slice(".", 0)
		var status := 200 if _good(token) else 401
		if path == "/.well-known/agent-office":
			return [200, {"spec_versions": ["agent-office-feed/0.1"], "office": {"name": "Test Office"},
				"auth": {"type": "oidc", "issuer": url, "client_id": "app"}, "endpoints": {"feed": "/v0/feed",
				"actions": "/v0/actions", "board": "/v0/board", "live": "ws://127.0.0.1:%d/v0/live" % _sockets.get_local_port()}}]
		if path == "/play/token":
			if _plan["no_token"]:
				return [0, null]
			if _page.is_empty():
				return [401, {"error": "signed_out"}]
			_last += 1
			_seen.append("token %s.%d" % [_page, _last])
			var t := {"access_token": "%s.%d" % [_page, _last], "token_type": "Bearer", "expires_in": 600}
			if _plan["names"]:
				t["person"] = _page
			return [200, t]
		if path.begins_with("/v0/feed"):
			var since := path.get_slice("since=", 1) if path.contains("since=") else ""
			if first:
				_seen.append("feed %s %s" % [token, path])
				if status == 401:
					return [401, {"error": "unauthorized"}]
			if since.is_empty():
				return [200, _feed_of(who, "first-%d" % _last)]
			if _plan["hold_poll"]:
				return null
			_seen.append("late %s" % token)
			return [200, {"t": "feed", "cursor": "poll-%d" % _last, "replace": {"viewer": _feed_of(who, "")["viewer"]}, "events": []}]
		if path.begins_with("/v0/actions"):
			if _plan["hold_act"]:
				if first:
					_seen.append("held %s" % token)
				return null
			var b: Dictionary = JSON.parse_string(body)
			var next: Array = _plan["actions"]
			if not next.is_empty():
				status = int(next.pop_front())
			_seen.append("act %s %s %s %d" % [token, b.get("type"), b.get("id"), status])
			return [status, {"spec": "agent-office-feed/0.1", "id": b.get("id"), "ok": true}]
		if path.begins_with("/v0/board"):
			_seen.append("board %s %s %s %d" % [token, method, path.trim_prefix("/v0/board"), status])
			return [status, {"person": who, "threads": [], "id": "t1"}]
		_seen.append("ask %s %s %d" % [token, path, status])
		return [status, {}]

	## One step of a live socket; false when it is over.
	func _talk(c: Dictionary) -> bool:
		var ws: WebSocketPeer = c["ws"]
		ws.poll()
		if ws.get_ready_state() == WebSocketPeer.STATE_CLOSED:
			return false
		if ws.get_ready_state() != WebSocketPeer.STATE_OPEN:
			return true
		while ws.get_available_packet_count() > 0:
			var m: Variant = JSON.parse_string(ws.get_packet().get_string_from_utf8())
			if typeof(m) != TYPE_DICTIONARY or m.get("t") != "hello":
				if typeof(m) == TYPE_DICTIONARY and m.get("t") in ["clap", "shop", "match"]:
					_seen.append("live %s %s" % [c["token"], m["t"]])
				continue
			c["token"] = String(m.get("token", ""))
			_seen.append("hello %s cursor=%s" % [c["token"], m.get("cursor", "")])
			ws.send_text(JSON.stringify({"t": "welcome", "person": String(c["token"]).get_slice(".", 0)}))
			c["owes"] = not m.has("cursor")
			if m.has("cursor"):
				ws.send_text(JSON.stringify({"t": "feed", "cursor": "live-%d" % _last, "replace": {"presence": {}}, "events": []}))
		if c["owes"] and not _plan["hold_feed"]:
			c["owes"] = false
			var whole := _feed_of(String(c["token"]).get_slice(".", 0), "whole-%d" % _last)
			ws.send_text(JSON.stringify({"t": "feed", "cursor": whole["cursor"], "full": whole}))
		if _hang_up and not String(c["token"]).is_empty() and not _good(c["token"]):
			ws.close(4401, "The sign-in ended.")
		return true
