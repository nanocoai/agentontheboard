extends Node
## Checks the app after the device slept (a locked phone, a closed laptop): the engine's ticks stand still meanwhile, and
## the device's own clock goes on. The app counted its time in ticks and stayed behind by the whole sleep: a match that
## was on showed as one that had not begun, and the app waited for its dead live connection.
##   the app's clock (Feed.now) counts the sleep; a small correction of the device's clock, and one that is set back,
##     change nothing, and it never runs backwards before the next snapshot
##   Link opens a new live connection at once, also when it waited for its next try, and asks for the whole feed: the
##     office's own time comes with it, so a device's clock that somebody set ahead is right again too
##   a sleep while an office is being opened: its first feed was made before, so Link asks for it once more
## No test can make the computer sleep: this one moves what Feed saw of the device's clock in the last frame (_sleep). The
## office is a small one on this computer (LiveOffice).
## A scene, not a --script run (the app's autoloads).
## After an import:
##   Godot --headless --path client res://tests/test_device_sleep.tscn

const T0 := 1893492000.0   ## 2030-01-01T10:00:00Z
const OfficeStub := preload("res://tests/office_stub.gd")

var checks := 0
var failed := 0
var _woke := 0


func check(ok: bool, what: String) -> void:
	checks += 1
	if not ok:
		failed += 1
		print("FAIL: ", what)


func _ready() -> void:
	Feed.woke.connect(func() -> void: _woke += 1)
	await _clock()
	await _connection()
	print("test_device_sleep: %d checks, %d failed" % [checks, failed])
	AppQuit.quit(get_tree(), 1 if failed > 0 else 0)


## The device slept for `seconds` since the last frame (less than 0: its clock was set back by as much).
func _sleep(seconds: float) -> void:
	Feed._seen_unix -= seconds
	await get_tree().process_frame
	await get_tree().process_frame


## What the app's clock says, in seconds since T0.
func _now() -> float:
	return Feed.now() - T0


static func _feed(at: float) -> Dictionary:
	return {"spec": Feed.SPEC, "cursor": "1.1", "generated_at": Time.get_datetime_string_from_unix_time(int(at)) + "Z",
		"viewer": {"person": "ana", "roles": ["member"], "can": []}, "office": {"id": "test", "name": "Test Office"},
		"people": [], "presence": {}, "events": [], "waits": []}


func _near(want: float) -> bool:
	return _now() >= want and _now() < want + 60.0   # a busy computer takes its time between two looks


func _clock() -> void:
	Feed.apply_snapshot(_feed(T0))
	await _sleep(0.0)
	check(_near(0.0) and _woke == 0, "awake: the snapshot's time goes on (%.1f, %d)" % [_now(), _woke])
	await _sleep(660.0)
	check(_near(660.0) and _woke == 1, "11 minutes of sleep: the clock counts them, and says so once (%.1f, %d)" % [_now(), _woke])
	Feed.apply_update({"t": "feed", "cursor": "2.2", "replace": {"presence": {}}, "events": []})
	check(_near(660.0), "a live update, which has no time in it, leaves the clock as it is (%.1f)" % _now())
	await _sleep(60.0)
	check(_near(720.0) and _woke == 2, "another minute: both count (%.1f, %d)" % [_now(), _woke])
	var was := _now()
	await _sleep(1.0)
	check(_now() - was < 1.0 + 60.0 and _woke == 2, "the network sets the device's clock a second ahead: no sleep (%d)" % _woke)
	was = _now()
	await _sleep(-3600.0)
	check(_now() >= was and _now() < was + 60.0 and _woke == 2, "the device's clock is set back an hour: the app's goes on (%.1f after %.1f, %d)"
		% [_now(), was, _woke])
	await _sleep(30.0)
	check(_now() >= was + 30.0 and _woke == 3, "and a sleep after that counts (%.1f after %.1f, %d)" % [_now(), was, _woke])
	await _sleep(3600.0)
	was = _now()
	await _sleep(-3600.0)
	check(_now() >= was, "set ahead an hour, then back: the app's clock never runs backwards (%.1f after %.1f)" % [_now(), was])
	Feed.apply_snapshot(_feed(T0 + 900.0))
	check(_near(900.0), "the next snapshot: right again (%.1f)" % _now())
	await _sleep(0.0)
	check(_near(900.0) and _woke == 4, "and it stays so (%.1f, %d)" % [_now(), _woke])


func _connection() -> void:
	Link.close()
	await _sleep(660.0)
	check(Link.state == "idle" and Link._ws == null, "no office is open (the demo): Link does nothing (%s)" % Link.state)
	var office := LiveOffice.new()
	add_child(office)
	_open(office)
	await _until(func() -> bool: return Link.state == "live")
	check(Link.state == "live" and office.hellos == ["1.1"], "live, with the updates since the feed it has (%s, %s)" % [Link.state, office.hellos])
	var first := Link._ws
	office.whole = _feed(T0 + 1800.0)
	await _sleep(1700.0)
	await _until(func() -> bool: return office.hellos.size() == 2 and _near(1800.0))
	check(Link._ws != first and office.hellos == ["1.1", ""], "after a sleep: a new connection at once, for the whole feed (%s)" % [office.hellos])
	check(_near(1800.0) and Link.state == "live", "the office's own time comes with it (%.1f, %s)" % [_now(), Link.state])
	await _sleep(7200.0)
	await _until(func() -> bool: return office.hellos.size() == 3 and _near(1800.0))
	check(_near(1800.0), "the device's clock was set ahead two hours: right again with the whole feed (%.1f)" % _now())
	# the office was out of reach for a while: the next try is half a minute away, by ticks that stood still too
	Link._ws.close()
	Link._ws = null
	Link._fails = Link.BACKOFF_S.size()
	Link._retry_at = Link._now() + 30.0
	var fails: Array[int] = []
	Feed.woke.connect(func() -> void: fails.append(Link._fails), CONNECT_ONE_SHOT)
	await _sleep(1800.0)
	await _until(func() -> bool: return office.hellos.size() == 4)
	check(office.hellos.size() == 4, "a wait for the next try ends with the sleep (%d)" % office.hellos.size())
	check(fails == [0], "and the waits after it start short again, as the network comes back a moment later (%s)" % [fails])
	office.hellos.clear()
	office.whole = _feed(T0 + 3600.0)
	var opened := {}
	var open := func() -> void: opened.merge(await Link.open(office.base(), {"play": true}))   # play: it keeps no office
	open.call()
	await _until(func() -> bool: return office.feed_asked)
	await _sleep(3600.0)
	office.feed = _feed(T0)
	await _until(func() -> bool: return office.hellos.size() == 1 and _near(3600.0))
	check(opened.get("ok") == true and office.hellos == [""] and _near(3600.0), "a sleep while an office is being opened: its first feed is from before, so the whole feed comes once more (%s, %s, %.1f)"
		% [opened, office.hellos, _now()])
	Link.close()
	office.hellos.clear()
	await Link.open(office.base(), {"play": true})
	await _until(func() -> bool: return office.hellos.size() == 1)
	check(office.hellos == ["1.1"], "opened with no sleep: only what changed since (%s)" % [office.hellos])
	Link.close()


## Link as open() leaves it: the feed is in, and the live connection starts.
func _open(office: LiveOffice) -> void:
	Link.base = "http://127.0.0.1"
	Link._auth = {"type": "none"}
	Link._endpoints = {"feed": "http://127.0.0.1:1/v0/feed", "live": office.url()}
	Feed.apply_snapshot(_feed(T0))
	Link.cursor = "1.1"
	Link.set_process(true)
	Link._connect_socket()


func _until(done: Callable) -> void:
	var t0 := Time.get_ticks_msec()
	while not done.call() and Time.get_ticks_msec() - t0 < 15000:
		await get_tree().process_frame


## A small office. Its live socket gives the Office Server's answers (server/src/live.ts): a hello with a cursor gets what
## changed since, with no time in it; one without gets the whole feed (`whole`), which has the office's time. Its web
## address says where things are, and gives the first feed (`feed`: the answer waits until there is one).
class LiveOffice:
	extends Node
	var whole := {}
	var hellos: Array = []   ## the cursor of each hello, "" for one without
	var feed := {}
	var feed_asked := false
	var _tcp := TCPServer.new()
	var _all: Array[WebSocketPeer] = []
	var _web := TCPServer.new()
	var _asks: Array = []    ## each request: [its connection, what came of it so far]

	func _init() -> void:
		_tcp.listen(0, "127.0.0.1")
		_web.listen(0, "127.0.0.1")

	func base() -> String:
		return "http://127.0.0.1:%d" % _web.get_local_port()

	func url() -> String:
		return "ws://127.0.0.1:%d/v0/live" % _tcp.get_local_port()

	func _process(_delta: float) -> void:
		while _web.is_connection_available():
			_asks.append([_web.take_connection(), ""])
		for a: Array in _asks.duplicate():
			var ask: StreamPeerTCP = a[0]
			ask.poll()
			if ask.get_available_bytes() > 0:
				a[1] += ask.get_utf8_string(ask.get_available_bytes())
			if not String(a[1]).contains("\r\n\r\n"):
				continue
			var about := not String(a[1]).contains("/v0/feed")
			feed_asked = feed_asked or not about
			if about or not feed.is_empty():
				_asks.erase(a)
				OfficeStub._reply(ask, 200, feed if not about else {"spec_versions": [Feed.SPEC], "auth": {"type": "none"},
					"endpoints": {"feed": "/v0/feed", "actions": "/v0/actions", "live": url()}})
		while _tcp.is_connection_available():
			var peer := WebSocketPeer.new()
			peer.accept_stream(_tcp.take_connection())
			_all.append(peer)
		for ws: WebSocketPeer in _all:
			ws.poll()
			while ws.get_ready_state() == WebSocketPeer.STATE_OPEN and ws.get_available_packet_count() > 0:
				var m: Variant = JSON.parse_string(ws.get_packet().get_string_from_utf8())
				if m is Dictionary and (m as Dictionary).get("t") == "hello":
					hellos.append(String((m as Dictionary).get("cursor", "")))
					ws.send_text(JSON.stringify({"t": "welcome", "person": "ana", "cursor": "2.2"}))
					ws.send_text(JSON.stringify({"t": "feed", "cursor": "2.2"}.merged({"full": whole} if hellos[-1] == "" \
						else {"replace": {"presence": {}}, "events": []})))
