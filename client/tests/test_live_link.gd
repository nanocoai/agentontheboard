extends Node
## Checks that the app connects on a slow device, against a small office on this computer (fake_office.gd, on a thread of
## its own, so it goes on while the app's frames stand still):
##   the app's start takes longer than a request may: the first request still has its whole time (HttpCall)
## and then its live connection (Link, spec/docs/transport.md), where one frame can take longer than the office waits for
## a socket's hello:
##   the office takes long to build and its first frames are slow too: live at the first try (a hello that waits for the
##     next frame comes too late: the office ends the socket with 4408, "This device was too busy to answer the office
##     in time."), and who listens once open() has answered hears the welcome and the first update
##   a try that is lost all the same: live at the next one, while the frames are still slow
##   an office that refuses the socket, or that never answers it, does not hold a slow app up: opening the socket adds
##     at most SLOW_FRAME_S, once a try
##   normal frames: the socket opens step by step, a step a frame, and no frame waits for it, the first one included
##   an office that takes the live connection and never answers: the app gives it up, gets its updates by asking for
##     them from then on, says so without a change while it goes on trying, and is live once the office answers
## A scene, not a --script run (the app's autoloads).
## After an import:
##   Godot --headless --path client res://tests/test_live_link.tscn

const FakeOffice := preload("res://tests/fake_office.gd")
const BUSY_MS := 1600     ## a frame of the slow device: longer than the office waits for a hello (FakeOffice.HELLO_MS)

var checks := 0
var failed := 0
var _frame_ms := 0        ## how long each frame takes (_process), on top of its own work
var _downs: Array[String] = []   ## why the live connection was down, in order
var _tried_at := 0        ## the frame in which it was tried again (the last time)
var _live_at := 0         ## the frame in which it was live


func check(ok: bool, what: String) -> void:
	checks += 1
	if not ok:
		failed += 1
		print("FAIL: ", what)


func _ready() -> void:
	get_tree().create_timer(150.0).timeout.connect(func() -> void:
		print("FAIL: test_live_link timed out")
		get_tree().quit(1))
	await _slow_start()
	Link.state_changed.connect(_on_state)
	await _slow_build()
	await _lost_try()
	await _no_socket()
	await _normal()
	await _never_opens()
	print("test_live_link: %d checks, %d failed" % [checks, failed])
	get_tree().quit(1 if failed > 0 else 0)


func _on_state(state: String, message: String) -> void:
	if state == "live":
		_live_at = Engine.get_process_frames()
	elif message.contains("Reconnecting to"):
		_tried_at = Engine.get_process_frames()
	elif state in ["reconnecting", "polling", "error"]:
		_downs.append(message)


func _process(_delta: float) -> void:
	if _frame_ms > 0:
		OS.delay_msec(_frame_ms)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


## Waits until Link's state is `state`, at most `n` frames.
func _until(state: String, n: int) -> void:
	while Link.state != state and n > 0:
		await get_tree().process_frame
		n -= 1


## Waits until Link's state is `state`, at most `seconds`.
func _until_within(state: String, seconds: float) -> void:
	var until := Time.get_ticks_msec() + seconds * 1000.0
	while Link.state != state and Time.get_ticks_msec() < until:
		await get_tree().process_frame


## Opens `office` (as the office in a browser: nothing is kept as the last office), then is busy for `build_ms`, as the
## app is when it builds the office, at once and before Link's next turn (main.gd). Each frame from then on takes
## `frame_ms`.
func _open(office: FakeOffice, build_ms: int, frame_ms: int) -> void:
	_downs.clear()
	var r: Dictionary = await Link.open(office.url, {"play": true})
	check(r["ok"] == true, "the office opens (%s)" % [r])
	OS.delay_msec(build_ms)
	_frame_ms = frame_ms


func _leave(office: FakeOffice) -> void:
	_frame_ms = 0
	Link.close()
	office.stop()
	Feed.clear()
	await _frames(2)


## Before the first frame: the app connects to its last office as it starts (main.gd).
func _slow_start() -> void:
	var office := FakeOffice.new("silent")
	OS.delay_msec(2500)
	var r: Dictionary = await HttpJson.request(self, office.url + "/v0/feed", HTTPClient.METHOD_GET, PackedStringArray(), "", 2.0)
	check(r["ok"] == true, "a start longer than a request may take: the first request is answered (%s)" % r["error"])
	office.stop()


func _slow_build() -> void:
	var office := FakeOffice.new("opens")
	await _open(office, BUSY_MS, BUSY_MS)
	var heard: Array[String] = []
	var on_welcome := func(person: String) -> void: heard.append("welcome " + person)
	var on_feed := func(sections: PackedStringArray) -> void: heard.append("update " + ",".join(sections))
	Link.welcomed.connect(on_welcome)
	Feed.changed.connect(on_feed)
	await _until("live", 4)
	check(Link.state == "live" and _downs.is_empty(), "a slow device: live at the first try (%s %s)" % [Link.state, _downs])
	check(office.seen() == (["hello"] as Array[String]), "a slow device: its hello comes in time (%s)" % [office.seen()])
	check(heard == (["welcome guest", "update presence"] as Array[String]),
		"a slow device: the welcome and the first update are heard (%s)" % [heard])
	Link.welcomed.disconnect(on_welcome)
	Feed.changed.disconnect(on_feed)
	await _leave(office)


func _lost_try() -> void:
	var office := FakeOffice.new("loses one")
	await _open(office, 0, BUSY_MS)
	await _until("live", 8)   # the try that is lost takes up to three, the next one a second later at the earliest
	check(_downs.size() == 1 and _downs[0].contains("too busy"), "a lost try: the app says why (%s)" % [_downs])
	check(Link.state == "live" and _live_at - _tried_at == 1,
		"a lost try: the next one opens in its own frame, live in the one after (%s: %s, %d)" % [Link.state, Link.message, _live_at - _tried_at])
	check(office.seen() == (["lost", "hello"] as Array[String]), "a lost try: the next hello comes in time (%s)" % [office.seen()])
	await _leave(office)


func _no_socket() -> void:
	var refuses := FakeOffice.new("refuses")
	await _open(refuses, 1100, 0)
	await _until("reconnecting", 10)
	check(Link.state == "reconnecting" and _downs.size() == 1, "a refused socket: it is tried again later (%s %s)" % [Link.state, _downs])
	await _leave(refuses)
	var silent := FakeOffice.new("silent")
	await _open(silent, 1100, 1100)
	var t0 := Time.get_ticks_msec()
	await _frames(6)
	var took := (Time.get_ticks_msec() - t0) / 1000.0
	check(silent.seen() == (["connected"] as Array[String]), "no answer: the office has the connection (%s)" % [silent.seen()])
	check(took < 6 * 1.1 + Link.SLOW_FRAME_S + 2.0, "no answer: the app waits for it once, not in every frame (%.1f s)" % took)
	await _leave(silent)


func _normal() -> void:
	var office := FakeOffice.new("silent")
	Link._turn_at = 0.0   # as at the app's first office: Link had no turn before, and the socket's first is no slow one
	await _open(office, 0, 0)
	var waited := -1.0    # a turn of Link's waited for the socket: how long after the one before it came
	var last := Link._last_heard   # when the socket began, then Link's last turn
	for i in 10:
		await _frames(1)
		if Link._open_now_s < Link.SLOW_FRAME_S:
			waited = Link._turn_at - last
			break
		last = maxf(last, Link._turn_at)
	# on a computer so busy that a frame takes a second by itself, it may
	check(waited < 0.0 or waited > 0.9, "normal frames: none waits for the socket (one did, %.2f s after the last)" % waited)
	await _leave(office)


func _never_opens() -> void:
	var office := FakeOffice.new("silent")
	await _open(office, 0, 0)
	check(Link.state == "loading", "a socket that never opens: first the app waits for it (%s)" % Link.state)
	HttpCall.limits = 1.0 / Link.OPEN_LIMIT_S   # a second here
	Link._opening = HttpCall.Clock.new(1.0)      # this socket began before that
	var says: Array[String] = []
	var on_state := func(state: String, _message: String) -> void: says.append(state)
	Link.state_changed.connect(on_state)
	await _until_within("polling", 10.0)
	check(Link.state == "polling" and _downs == (["The live connection did not open in time."] as Array[String]),
		"a socket that never opens is given up (%s %s)" % [Link.state, _downs])
	var until := Time.get_ticks_msec() + 10000
	while Link._fails < 2 and Time.get_ticks_msec() < until:
		await get_tree().process_frame
	check(office.seen() == (["connected", "connected"] as Array[String]) and office.asked("/v0/feed").size() > 1,
		"a socket that never opens: it is tried again, and the app asks for updates meanwhile (%s, %d requests for the feed)"
		% [office.seen(), office.asked("/v0/feed").size()])
	HttpCall.limits = 1.0
	office.lives("opens")
	await _until_within("live", 10.0)
	check(says == (["polling", "live"] as Array[String]),
		"a socket that never opens: one change of the words until the office answers, then live (%s)" % [says])
	Link.state_changed.disconnect(on_state)
	await _leave(office)
