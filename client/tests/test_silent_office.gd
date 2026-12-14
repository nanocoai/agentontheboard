extends Node
## Checks that an office that goes silent never stops the app, against a small office on this computer that takes a
## request and does not answer it (fake_office.gd, on a thread of its own). A phone that lost its network looks the same
## to the app.
##   each request the app makes ends at its own time limit, and the app says what is wrong: the invite link's card, the
##     office's address, its feed, the sign-in (the provider's settings, its tokens, the page's own in a browser), an
##     action, the board, the sign-out, an update the app asks for while its live connection is down
##   a pack whose download stops in the middle: the office opens without it, long before a whole download's time is up
##   closing the office while a request waits (Cancel), a pack store that goes, and quitting: at once
## Each looks at who ended the connection: the app, or the office once its patience ended (FakeOffice.gave_up). An app
## whose main thread waits for a request stands still until the office ends it.
## The test waits for what happens, and not for a time that is long enough on most computers: the office has the request
## (_asks), then the rest of the request's time is cut to a moment, and the office sees its end (_ends). The requests
## before it have all their time.
## test_http_call has the ways to go silent; test_live_link the live connection that never opens.
## A scene, not a --script run (the app's autoloads).
## After an import:
##   Godot --headless --path client res://tests/test_silent_office.tscn

const FakeOffice := preload("res://tests/fake_office.gd")
const CACHE := "user://test-silent-office"
const SILENT := "did not answer in time"
const MOMENT_MS := 50.0   ## what is left of a request's time once the office has it

var checks := 0
var failed := 0
var office: FakeOffice
var _gave_up := 0         ## the office's gave_up() before the last request


func check(ok: bool, what: String) -> void:
	checks += 1
	if not ok:
		failed += 1
		print("FAIL: ", what)


func _ready() -> void:
	get_tree().create_timer(200.0).timeout.connect(func() -> void:
		print("FAIL: test_silent_office timed out")
		get_tree().quit(1))
	await get_tree().process_frame
	office = FakeOffice.new()
	await _opening()
	await _signing_in()
	await _in_the_office()
	await _in_a_browser()
	await _closing()
	await _a_pack()
	await _quitting()
	office.stop()
	print("test_silent_office: %d checks, %d failed" % [checks, failed])
	get_tree().quit(1 if failed > 0 else 0)


## Waits until `cond` holds, at most 20 s; whether it did. With `hurry` the time of each request on its way is up in a
## moment.
func _until(cond: Callable, hurry := false) -> bool:
	var until := Time.get_ticks_msec() + 20000
	while not cond.call() and Time.get_ticks_msec() < until:
		if hurry:
			for c: HttpCall in _calls():
				var clock := c._quiet if c.quiet_timeout > 0.0 else c._time
				if is_finite(clock._left_ms):   # a request without a limit has none here either
					clock._left_ms = minf(clock._left_ms, MOMENT_MS)   # in each frame: its thread counts the time down too
		await get_tree().process_frame
	return cond.call()


## What `ask` answers, for an office that is silent at `path`: the app must end the request itself, at the request's own
## time limit (`limit_s`), while the office still holds it.
func _silent(what: String, path: String, limit_s: float, ask: Callable) -> Variant:
	var got := []
	await _asks(what, path, limit_s, func() -> void: got.append(await ask.call()))
	await _ends(what)
	await _until(func() -> bool: return not got.is_empty(), true)
	return got[0]


## Starts `ask`, and waits until the office has its request for `path`, which it answers with `answer`.
func _asks(what: String, path: String, limit_s: float, ask: Callable, answer := FakeOffice.silent()) -> void:
	office.answers(path, answer)
	var asked := office.asked(path).size()
	_gave_up = office.gave_up()
	ask.call()
	check(await _until(func() -> bool: return office.asked(path).size() > asked), "%s: the office was asked" % what)
	var limits := _calls().map(func(c: HttpCall) -> float: return c.quiet_timeout if c.quiet_timeout > 0.0 else c.timeout)
	check(limits.has(limit_s), "%s: its time limit is %d s (%s)" % [what, limit_s, limits])


## The time of the request that the office holds is up in a moment: the app must end it.
func _ends(what: String) -> void:
	await _until(func() -> bool: return office.held() == 0, true)
	check(office.gave_up() == _gave_up, "%s: the app stood still until the office ended the connection" % what)


## The requests on their way.
func _calls() -> Array:
	return get_tree().root.find_children("*", "HttpCall", true, false).filter(
		func(c: HttpCall) -> bool: return not c._ended and not c.is_queued_for_deletion())


## Its discovery, feed, board, and provider as they should be, with this sign-in.
func _awake(auth := {"type": "none"}) -> void:
	office.answers("/.well-known/agent-office", FakeOffice.json(office.discovery(auth, {"board": "/v0/board"})))
	office.answers("/v0/feed", FakeOffice.json(FakeOffice.FEED))
	office.answers("/play/token", FakeOffice.json({"access_token": "t0ken", "token_type": "Bearer", "expires_in": 600}))
	office.answers("/.well-known/openid-configuration", FakeOffice.json({"issuer": office.url,
		"authorization_endpoint": office.url + "/authorize", "token_endpoint": office.url + "/token"}))


func _opening() -> void:
	_awake()
	var card: Dictionary = await _silent("the invite link's card", "/.well-known/agent-office", 10.0,
		func() -> Dictionary: return await OfficePeek.read(self, office.url))
	check(card["problem"] == "offline", "the invite link's card: %s" % [card])
	var r: Dictionary = await _silent("the office's address", "/.well-known/agent-office", 10.0,
		func() -> Dictionary: return await Link.open(office.url, {"play": true}))
	check(r["problem"] == "offline" and Link.state == "error", "the office's address: %s %s" % [Link.state, r])
	_awake()
	r = await _silent("the feed", "/v0/feed", 20.0, func() -> Dictionary: return await Link.open(office.url, {"play": true}))
	check(r["problem"] == "down" and String(r["error"]).contains(SILENT), "the feed: %s" % [r])


func _signing_in() -> void:
	_awake()
	var auth := {"type": "oidc", "issuer": office.url, "client_id": "test"}
	var r: Dictionary = await _silent("the provider's tokens", "/token", 20.0,
		func() -> Dictionary: return await Link.oidc.refresh(auth, "kept"))
	check(not r["ok"] and String(r["error"]).contains(SILENT), "the provider's tokens: %s" % [r])
	var other := OidcClient.new()   # Link's knows the provider's settings by now
	add_child(other)
	r = await _silent("the provider's settings", "/.well-known/openid-configuration", 20.0,
		func() -> Dictionary: return await other.refresh(auth, "kept"))
	check(not r["ok"] and String(r["error"]).contains(SILENT), "the provider's settings: %s" % [r])
	other.queue_free()


func _in_the_office() -> void:
	_awake()
	var r: Dictionary = await Link.open(office.url, {"play": true})
	check(r["ok"], "the office opens (%s)" % [r])
	r = await _silent("the board", "/v0/board/threads", 20.0,
		func() -> Dictionary: return await Link.board(HTTPClient.METHOD_GET, "/threads"))
	check(r["code"] == "offline", "the board: %s" % [r])
	Link._polling = true   # the live connection is down
	Link._poll_at = INF
	await _silent("an update", "/v0/feed", 20.0, Link._poll)
	check(Link.state != "error" and Link.person.is_empty(), "an update: the office stays open (%s)" % Link.state)
	# an action: it is sent again (act); here the office closes before that
	var got := []
	await _asks("an action", "/v0/actions", 15.0, func() -> void: got.append(await Link.act("clap")))
	await _ends("an action")
	Link.close()
	await _until(func() -> bool: return not got.is_empty(), true)
	check(got[0]["error"] == "offline", "an action: %s" % [got])


## The office in a browser: the page's own sign-in.
func _in_a_browser() -> void:
	_awake({"type": "oidc", "issuer": office.url, "client_id": "test"})
	var r: Dictionary = await _silent("the page's sign-in", "/play/token", 20.0,
		func() -> Dictionary: return await Link.open(office.url, {"play": true}))
	check(not r["ok"] and String(r["error"]).contains("Cannot reach"), "the page's sign-in: %s" % [r])
	_awake({"type": "oidc", "issuer": office.url, "client_id": "test"})
	r = await Link.open(office.url, {"play": true})
	check(r["ok"], "the office opens with the page's sign-in (%s)" % [r])
	await _silent("the sign-out", "/play/signout", 15.0, Link.sign_out)
	check(Link.state == "error" and Link.message.contains("did not reach"), "the sign-out: %s %s" % [Link.state, Link.message])


## Cancel while the app waits for the office: closed at once, and still when the request's time is up.
func _closing() -> void:
	_awake()
	var got := []
	await _asks("a cancelled request", "/.well-known/agent-office", 10.0,
		func() -> void: got.append(await Link.open(office.url, {"play": true})))
	Link.close()
	check(Link.state == "idle" and office.held() == 1, "a cancelled request: closed at once (%s)" % Link.state)
	await _ends("a cancelled request")
	await _until(func() -> bool: return not got.is_empty(), true)
	check(not got[0]["ok"] and Link.state == "idle", "a cancelled request: nothing comes of it (%s %s)" % [Link.state, got])


func _a_pack() -> void:
	var pack := FakeOffice.plain("HTTP/1.1 200 OK\r\nContent-Length: 1000000\r\n\r\n", "x".repeat(1000000).to_ascii_buffer())
	var stops := FakeOffice.silent(pack, 600000)
	var info := Engine.get_version_info()
	var entry := {"id": "hats", "version": "1.0.0", "license": "CC0-1.0", "url": office.url + "/hats.pck", "sha256": "0".repeat(64),
		"size": 1000000, "format": "godot-pck/%d.%d" % [info["major"], info["minor"]]}
	var dir := CACHE.path_join("hats/1.0.0")
	var store := PackStore.new()
	store.cache_dir = CACHE
	add_child(store)
	await _asks("a pack that stops", "/hats.pck", PackStore.QUIET_S, func() -> void: store.ensure([entry]), stops)
	await _ends("a pack that stops")
	await store.wait_for(["hats"])
	check(office.asked("/hats.pck").size() == 1, "a pack that stops: the app asked for it once")
	check(store.status()["hats"]["reason"] == "the download took too long, or stopped", "a pack that stops: %s" % [store.status()])
	check(DirAccess.get_files_at(dir).is_empty(), "a pack that stops: no file stays (%s)" % DirAccess.get_files_at(dir))
	store.queue_free()
	# the store goes while the download waits
	store = PackStore.new()
	store.cache_dir = CACHE
	add_child(store)
	store.ensure([entry])
	await _until(func() -> bool: return not DirAccess.get_files_at(dir).is_empty())   # its file is there once the answer begins
	check(DirAccess.get_files_at(dir).size() == 1, "a store that goes: its download is on its way (%s)" % DirAccess.get_files_at(dir))
	store.free()
	check(office.gave_up() == 0 and DirAccess.get_files_at(dir).is_empty(), "a store that goes: at once, and no file stays (%s)"
		% DirAccess.get_files_at(dir))
	for d in ["hats/1.0.0", "hats", ""]:
		DirAccess.remove_absolute(CACHE.path_join(d))


## Quits a second Godot while its request waits for this office (quit_in_request.gd).
func _quitting() -> void:
	await _until(func() -> bool: return office.held() == 0)   # it quits once the office holds one: its own
	office.answers("/silent", FakeOffice.silent())
	var out := []
	var code := OS.execute(OS.get_executable_path(), ["--headless", "--path", ProjectSettings.globalize_path("res://"),
		"--script", "res://tests/quit_in_request.gd", "--", office.url], out, true)
	check(code == 0 and office.asked("/silent").size() == 1, "quitting: a second Godot asks, and quits (%d %s)" % [code, out])
	check(office.gave_up() == 0, "quitting: the app stood still until the office ended the connection")
