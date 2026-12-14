extends Node
## Checks a live padel match between two screens when a player's app gets a new live connection in the middle of it. Each
## one has a name of its own in the office's messages (conn), and an app opens a new one when it renews its sign-in (in a
## hosted world every nine minutes), after a lost line and after a sleep. The other screen listened to the first one
## until the end: the computer played on for a guest who was there, or the guest waited for a host who was there.
##   a renewed sign-in of the guest, of the host, of both at once: the match goes on as if nothing happened
##   a line that was gone for three seconds; a page that was loaded again (a new screen)
##   a person who leaves and is back at once, on either screen: what the other one says of it, in the badge and in the
##   question before leaving (PadelGame.leave_note)
##   what never takes over: a second device with the same match open, another person, a late message of the old connection
##   new connections of both after the last point: the same end on both screens, one result
## The office is a wire in this test: each message reaches the other screen 45 ms later, through JSON, with the sender and
## the connection added.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_padel_lines.tscn

const MS := 45            ## on the wire
const RENEWAL_MS := 400   ## from an app's last message on its old connection to the first one on the new
const SOON_MS := 2000     ## the other screen hears it again before this (a busy computer takes its time)
const ODD := -999.0       ## where a player can never be: an input that must not count says so

var _checks := 0
var _failed := 0
var _id := ""
var _host: PadelGame                  ## Alice's screen
var _guest: PadelGame                 ## Bob's
var _line := {"alice": "", "bob": ""} ## the connection each app has now ("": none)
var _wire: Array[Dictionary] = []     ## messages on their way: {due, to, msg}
var _n := 0
var _laptop := ""                     ## Bob's second device has the match open too: its connection
var _quiet := {"alice": 0, "bob": 0}  ## how long each was not heard, at most (_watch)
var _gone := false                    ## a screen said that the other dropped, or is lost


func _ready() -> void:
	_check(Feed.load_file("res://demo/feed.json") == OK, "the demo feed loads")
	OfficeActions.local = true
	if await _both_play():
		await _renewed()
		await _never()
		await _lost_line()
		await _loaded_again()
		await _left_and_back()
		await _last_point()
	print("test_padel_lines: %d checks, %d failed" % [_checks, _failed])
	AppQuit.quit(get_tree(), 1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)


# --- the two screens and the wire ---------------------------------------------------------------------------------------

func _screen(me: String, vs: String) -> PadelGame:
	_connect_anew(me)
	var g := PadelGame.new()
	add_child(g)
	g.open({"match": _id, "me": me, "vs": vs, "bet": 30, "live": true, "host": "alice", "bot": true, "seed": 5 + _n,
		"transport": func(m: Dictionary) -> void: _send(me, vs, m.seq, m.state)})
	return g


func _connect_anew(who: String) -> void:
	_n += 1
	_line[who] = "%s-%d" % [who, _n]


func _send(from: String, to: String, seq: int, state: Dictionary, conn := "") -> void:
	if conn.is_empty():
		conn = _line[from]
	if not conn.is_empty():
		_wire.append({"due": Time.get_ticks_msec() + MS, "to": to, "msg": JSON.parse_string(JSON.stringify({"t": "match",
			"match": _id, "seq": seq, "state": state, "person": from, "conn": conn}))})
	if from == "bob" and conn == _line["bob"] and not _laptop.is_empty():   # as often as his app, and right after it
		_send("bob", "alice", seq, {"k": "i", "x": ODD}, _laptop)


func _process(_delta: float) -> void:
	var now := Time.get_ticks_msec()
	while not _wire.is_empty() and int(_wire[0].due) <= now:
		var w: Dictionary = _wire.pop_front()
		var g := _host if w.to == "alice" else _guest
		if is_instance_valid(g) and g.live != null:
			g.live._on_message(w.msg)
	_watch(now)


func _watch(now: int) -> void:
	for who: String in _quiet:
		var g := _guest if who == "alice" else _host   # the screen that hears them
		if is_instance_valid(g) and g.live != null and g.screen == "match":
			_quiet[who] = maxi(int(_quiet[who]), now - g.live._heard_ms)
			_gone = _gone or g.live._dropped or g.live._lost


func _ms(ms: int) -> void:
	await get_tree().create_timer(ms / 1000.0).timeout


func _until(done: Callable, ms := 20000) -> bool:
	var t0 := Time.get_ticks_msec()
	while not done.call() and Time.get_ticks_msec() - t0 < ms:
		await get_tree().process_frame
	return done.call()


## Waits until each screen hears the connection that the other's app has now.
func _hear_each_other(ms := 20000) -> bool:
	return await _until(func() -> bool:
		return _host.live.peer_conn == _line["bob"] and _guest.live.peer_conn == _line["alice"], ms)


## These apps get a new connection, `ms` after their last message on the old one.
func _new_lines(who: Array, ms: int) -> void:
	for p: String in who:
		_line[p] = ""
	await _ms(ms)
	_quiet = {"alice": 0, "bob": 0}
	for p: String in who:
		_connect_anew(p)


# --- the match ----------------------------------------------------------------------------------------------------------

func _both_play() -> bool:
	Feed.apply_update({"replace": {"waits": []}})   # a clean desk: else nobody may play
	await OfficeActions.send("decline", {"challenge": "m_demo_bob1"})
	var r: Dictionary = await OfficeActions.send("challenge", {"person": "bob", "stake": 30})
	_check(r.ok, "Alice challenges Bob (%s)" % r)
	if not r.ok:
		return false
	_id = String((Feed.snapshot["matches"]["challenges"] as Array)[0].id)
	DemoOffice._demo_accept(_id)
	_host = _screen("alice", "bob")
	_guest = _screen("bob", "alice")
	var both := await _until(func() -> bool: return _host.sim.state == "play" and _guest.sim.state == "play")
	_check(both, "Bob accepted, and both play, each on their screen (%s, %s)" % [_host.sim.state, _guest.sim.state])
	return both


## An app that renews its sign-in: it is heard again as soon as it has its new connection.
func _renewed() -> void:
	for who: Array in [["bob"], ["alice"], ["alice", "bob"]]:
		await _new_lines(who, RENEWAL_MS)
		var heard := await _hear_each_other()
		_check(heard and int(_quiet["alice"]) < SOON_MS and int(_quiet["bob"]) < SOON_MS,
			"%s renewed the sign-in: heard again at once (%s)" % [" and ".join(who), _quiet])
	var old := String(_line["bob"])
	await _new_lines(["bob"], 200)
	await _ms(100)
	_send("bob", "alice", 1, {"k": "hi", "role": "g"}, old)
	var again := await _hear_each_other()
	_check(again and int(_quiet["bob"]) < SOON_MS, "a last message of the old connection after the first one of the new: that one does not wait longer (%s)" % _quiet)
	_check(not _gone, "and no screen said that somebody dropped")


## What must not take the place of Bob's app, also while it has no connection for a moment.
func _never() -> void:
	var odd := [0]
	var look := func() -> void: odd[0] += 1 if float(_host.live._input.get("x", 0.0)) == ODD else 0
	get_tree().process_frame.connect(look)
	_laptop = "laptop-1"
	await _ms(PadelLive.BESIDE_MS + 500)
	_check(_host.live.peer_conn == _line["bob"] and odd[0] == 0, "Bob opens the match on a second device: his app plays on (%s)" % _host.live.peer_conn)
	var old := String(_line["bob"])
	await _new_lines(["bob"], RENEWAL_MS)
	_check(await _hear_each_other(1500) and odd[0] == 0, "it gets a new connection: it is heard again, not the second device (%s)" % _host.live.peer_conn)
	_laptop = "laptop-2"
	await _ms(500)
	_check(_host.live.peer_conn == _line["bob"] and odd[0] == 0, "nor when that one gets a new connection (%s)" % _host.live.peer_conn)
	_send("bob", "alice", 1, {"k": "i", "x": ODD}, old)
	await _ms(PadelLive.BESIDE_MS)
	_check(_host.live.peer_conn == _line["bob"] and odd[0] == 0, "a late message on the old connection changes nothing (%s)" % _host.live.peer_conn)
	_line["bob"] = ""
	await _ms(2500)
	_send("carol", "alice", 1, {"k": "i", "x": ODD}, "carol-1")
	_send("bob", "alice", 1, {"k": "i", "x": ODD}, old)
	await _ms(500)
	_check(odd[0] == 0, "Bob's app is away for a moment: nobody plays for him, not the second device, another person or a late message")
	_connect_anew("bob")
	_check(await _hear_each_other(1500) and odd[0] == 0 and not _gone, "and he plays on (%s)" % _host.live.peer_conn)
	get_tree().process_frame.disconnect(look)


func _lost_line() -> void:
	await _new_lines(["alice", "bob"], 3000)
	_check(await _hear_each_other(1500), "three seconds without a line: both are heard again")
	_laptop = ""
	_check(not _gone, "and nobody dropped")


## Bob's page was loaded again: a new screen, in the lobby.
func _loaded_again() -> void:
	_guest.free()
	_guest = _screen("bob", "alice")
	_check(await _hear_each_other() and await _until(func() -> bool: return _guest.screen == "match"), "Bob's page was loaded again: he is back in the match")
	# (a point that is made just now is still on the wire)
	_check(await _until(func() -> bool: return _guest.sim.score_text() == _host.sim.score_text(), 1000) and not _gone, "at its score (%s, %s)" % [_guest.sim.score_text(), _host.sim.score_text()])


## Leave on either screen, and the match opened again from the challenge.
func _left_and_back() -> void:
	_guest._leave()
	var bye: int = _guest.live.sent
	var steps: int = _guest.live._frame + 9   # time for three inputs
	await _until(func() -> bool: return _guest.live._frame >= steps)
	_check(_guest.live.sent == bye, "Bob leaves: his screen sends nothing after its goodbye (%d more)" % (_guest.live.sent - bye))
	var his := _host.sim.players[1]
	_check(await _until(func() -> bool: return not his.ai.is_empty(), SOON_MS) and _host.badge_text().ends_with("left · AI plays"),
		"and the computer plays for him at once, as Alice's screen says (%s)" % _host.badge_text())
	await _ms(PadelLive.BACK_MS)
	_check(not his.ai.is_empty() and _host.badge_text().ends_with("left · AI plays"), "for as long as he is away (%s)" % _host.badge_text())
	_guest.free()
	_guest = _screen("bob", "alice")
	_check(await _until(func() -> bool: return _guest.screen == "match" and his.ai.is_empty() and his.remote), "he is back: he plays himself again")
	_check(_host.note.is_empty() and not _host.badge_text().contains("left"), "and Alice's screen no longer says that he left (%s)" % _host.badge_text())
	_guest.go_back()
	_check(_guest.confirm_leave and _plays_on(), "Bob may leave: the match goes on without him (%s)" % _guest.leave_note())
	_line["alice"] = ""   # her phone went dark: no goodbye
	await _ms(2 * MS)
	_guest.live._snap_at_ms -= PadelLive.LOST_MS
	_check(await _until(_her_screen_is_gone), "nothing comes from Alice's screen any more (%s)" % _guest.leave_note())
	var wire := _guest.live.transport
	_guest.live.transport = Callable()
	_check(_plays_on(), "but where it is Bob's own line that is gone, the match goes on at hers (%s)" % _guest.leave_note())
	_guest.live.transport = wire
	_connect_anew("alice")
	_check(await _until(_plays_on), "her screen is back (%s)" % _guest.leave_note())
	_host._leave()
	_check(await _until(_her_screen_is_gone), "Alice leaves: Bob can play it again (%s)" % _guest.leave_note())
	_host.free()
	_host = _screen("alice", "bob")
	_guest.live._hi_at_ms -= PadelLive.HI_EVERY_MS   # his hello is there at once: her "go" is too early to count (PadelLive._hears)
	_check(await _until(func() -> bool: return _host.screen == "match" and not _guest.confirm_leave) and _plays_on(), "she opens it again: both play (%s)" % _guest.leave_note())


func _plays_on() -> bool:
	return _guest.leave_note().contains("plays on") and _guest.leave_note().ends_with("The result counts.")


func _her_screen_is_gone() -> bool:
	return _guest.leave_note().contains("screen is gone")


## Both apps get a new connection between the last point and the end.
func _last_point() -> void:
	_host.sim.players[0].score = PadelSim.WIN_SCORE - 1
	_host.sim.players[1].score = 3
	await _until(func() -> bool: return _host.sim.state == "play")
	_host.sim._point_to(-1, "dead")
	await _new_lines(["alice", "bob"], RENEWAL_MS)
	_check(_host.sim.state == "point", "the last point is made, the end is not here yet (%s)" % _host.sim.state)
	_check(await _until(func() -> bool: return _host.sim.state == "end" and _guest.sim.state == "end"), "both screens end (%s, %s)"
		% [_host.sim.state, _guest.sim.state])
	_check(_host.sim.winner == -1 and _guest.sim.winner == -1 and _host.sim.score_text() == _guest.sim.score_text(), "the same end on both (%s, %s)"
		% [_host.sim.score_text(), _guest.sim.score_text()])
	await _until(func() -> bool: return _host.reported, 5000)
	var results: Array = Feed.snapshot["matches"].get("results", [])
	var ours := results.filter(func(x: Dictionary) -> bool: return String(x.get("match", "")) == _id)
	_check(ours.size() == 1 and ours[0].winner == "alice" and _host.report_state == "sent" and not _guest.reported, "one result, sent by the host (%s)" % [ours])
