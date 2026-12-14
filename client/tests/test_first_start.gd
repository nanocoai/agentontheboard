extends Node
## A world's start in a browser (main.gd, WebPage.opening), with a stand-in for the page and a small office on this
## computer (test_sign_in_person's PageOffice: loopback only). The frame that makes a world can hold the whole page
## still for half a minute on a first visit, so what the person sees meanwhile must be there before it begins:
##   the office's own page (/play): while the app reads the club it says nothing, so the page's loading screen stays;
##     then it tells the page the club's name and the wait in the club's words, lets the browser draw two frames, and
##     only then makes the club; it says "office" once a frame of the club is drawn, and "connect" never
##   the page is signed out, or the office does not answer: "connect", as the card has something to say (Sign in, Try
##     again); Try again opens the office, with the words, and the page hears when that one is drawn too
##   the office ends the sign-in while the browser draws the words: the card says so, and no world is made; the
##     connection is lost then: the world comes, with the pill that says so
##   a demo world (?world=soccer): the same words
##   each world's own words, and its name as the app cleans it
##   not in a browser: the world is made at once, in the same call
## The page's own part is in tests/web_shell.test.mjs (Node) and server/test/play.e2e.ts (Chrome).
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_first_start.tscn      (TEST_VERBOSE=1 prints every check)

const MainScript := preload("res://app/main.gd")
const PageOffice := preload("res://tests/test_sign_in_person.gd").PageOffice
const OFFICE := "res://demo/feed.json"
const CLUB := "res://demo/soccer.json"
const CLUB_SAYS := "Getting the club ready. The first time can take a minute."
const OFFICE_SAYS := "Getting the office ready. The first time can take a minute."

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _page: PageStandIn
var _office: PageOffice
var _app: Node


## The page (window.agentOffice in client/web/shell.html): what the app tells it, in order.
class PageStandIn:
	extends RefCounted
	var heard: Array = []
	var opened_at := -1             ## the frame in which it heard which world comes
	var on_opening := Callable()    ## done then

	func shown(what: String) -> void:
		heard.append(what)

	func opening(world: String, line: String) -> void:
		heard.append([world, line])
		opened_at = Engine.get_process_frames()
		if on_opening.is_valid():
			on_opening.call()


func _ready() -> void:
	get_tree().create_timer(150.0).timeout.connect(func() -> void:
		print("FAIL: test_first_start timed out; the page heard %s" % [_page.heard if _page != null else []])
		if _office != null:
			_office.stop()   # its thread would keep the test from ending
		AppQuit.quit(get_tree(), 1))
	_words()
	await _a_club()
	await _needs_the_person()
	await _ends_meanwhile()
	await _lost_meanwhile()
	await _a_demo()
	await _not_in_a_browser()
	print("test_first_start: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	AppQuit.quit(get_tree(), 1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)


func _eq(got: Variant, want: Variant, what: String) -> void:
	_check(got == want, "%s: got %s, want %s" % [what, got, want])


func _until(cond: Callable, seconds := 60.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


## The app on the page of a new office with `feed` (its name: `title`), as it starts there. `plan`: PageOffice's.
func _open_play(feed: String, title: String, plan := {}, on_opening := Callable()) -> void:
	var snap: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(feed))
	snap["office"]["name"] = title
	_office = PageOffice.new(snap, plan)
	_office.sign_in(String(snap["people"][0]["id"]))
	WebPage._home = _office.url
	_new_app(_office.url)
	_page.on_opening = on_opening
	_app.start({}, true)


func _new_app(play: String) -> void:
	_page = PageStandIn.new()
	WebPage.use(_page)
	_app = MainScript.new()
	_app.autostart = false
	_app._play = play
	add_child(_app)
	_page.heard.clear()


func _close() -> void:
	if _app._office != null:
		await _until(func() -> bool: return _app._office.people_in())
	Link.close()
	_app.queue_free()
	await _frames(2)
	WebPage.use(null)
	WebPage._home = null
	if _office != null:
		_office.stop()
		_office = null
	Feed.clear()


## A frame is drawn: headless draws none, so the app's wait for one (Bench.mark_office_ready) ends here.
func _drawn() -> void:
	RenderingServer.frame_post_draw.emit()
	await _frames(1)


## Waits until the app has made the world, and says how many frames after the page heard which one comes.
func _made() -> int:
	var at := [-1]
	_app.child_entered_tree.connect(func(n: Node) -> void:
		if n is Office:
			at[0] = Engine.get_process_frames())
	await _until(func() -> bool: return at[0] >= 0)
	return at[0] - _page.opened_at


# --- the words -------------------------------------------------------------------------------------------------------

func _words() -> void:
	var says: String = MainScript.OPENING_SAYS
	_eq(says, OFFICE_SAYS, "the office's words")
	for kind: String in ["padel", "soccer"]:
		_eq(WorldWords.club_of(says, kind), CLUB_SAYS, "%s: a club's words" % kind)
	_eq(WorldWords.club_of(says, "school"), "Getting the classroom ready. The first time can take a minute.", "the school's words")
	var snap: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(OFFICE))
	snap["office"]["theme"] = {"place": "lab"}
	Feed.apply_snapshot(snap)
	_eq(WorldWords.of(says), "Getting the lab ready. The first time can take a minute.", "an office with a place of its own")
	Feed.clear()


# --- the office's own page -------------------------------------------------------------------------------------------

func _a_club() -> void:
	_open_play(CLUB, "  Sunday\u202e\nFC ")   # its name as the app cleans it: one line, nothing hidden in it
	await _frames(1)
	_eq([_app._screen.busy(), _page.heard], [true, []], "a club: the app reads it, and the page's loading screen stays")
	_page.on_opening = func() -> void:
		_eq([_app._office, _app._screen, _app._hud], [null, null, null], "a club: the page hears first; nothing is made yet")
	var after := await _made()
	_check(after >= 2, "a club: the browser draws two frames with the words before the club is made (%d)" % after)
	_check(await _until(func() -> bool: return _page.heard.size() > 1), "a club: its people come")
	_eq(_page.heard, [["Sunday FC", CLUB_SAYS], "people"], "a club: its name and its own words, and never \"connect\"")
	await _drawn()
	_eq(_page.heard.slice(1), ["people", "office"], "a club: the page hears when a frame of it is drawn")
	await _close()


func _needs_the_person() -> void:
	# the page's sign-in ended
	_open_play(OFFICE, "Lake Office")
	_office.sign_in("")
	_check(await _until(func() -> bool: return not _page.heard.is_empty()), "signed out: the page hears of it")
	_eq([_page.heard, _app._screen._action.text, _app._screen._action.visible], [["connect"], "Sign in", true],
		"signed out: the app's card is the person's, with Sign in")
	await _close()
	# no answer; then Try again
	_open_play(OFFICE, "Lake Office", {"no_token": true})
	_check(await _until(func() -> bool: return not _page.heard.is_empty()), "no answer: the page hears of it")
	_eq([_page.heard, _app._screen._action.text], [["connect"], "Try again"], "no answer: the app's card, with Try again")
	_office.set_plan("no_token", false)
	_app._screen._action.pressed.emit()
	await _made()
	_eq(_page.heard, ["connect", ["Lake Office", OFFICE_SAYS]], "Try again: the words, as at a first start")
	_check(await _until(func() -> bool: return _app._office.people_in()), "Try again: the office is in")
	_check(Bench.office_ready_ms >= 0.0, "it is the second world of this run")
	await _drawn()
	_eq(_page.heard.slice(2), ["office"], "Try again: the page hears when a frame of this one is drawn too")
	await _close()


## The office ends the sign-in while the browser draws the words.
func _ends_meanwhile() -> void:
	var why := "Your sign-in to Lake Office has ended. Sign in again."
	_open_play(OFFICE, "Lake Office", {}, func() -> void: Link.call_deferred("_set_state", "signed_out", why))
	_check(await _until(func() -> bool: return "connect" in _page.heard), "it ended: the page hears of it")
	await _frames(4)
	_eq([_page.heard.size(), _app._office, _app._hud], [2, null, null], "it ended: no world is made")
	_eq([_app._screen._status.text, _app._screen._action.text, Link.state], [why, "Sign in", "idle"], "it ended: the card says why")
	await _close()


func _lost_meanwhile() -> void:
	var pill := []
	_open_play(OFFICE, "Lake Office", {"no_live": true},
		func() -> void: Link.call_deferred("_set_state", "reconnecting", "Reconnecting…"))
	_app.child_entered_tree.connect(func(n: Node) -> void:
		if n is Office:
			pill.append([_app._status.visible, _app._status.text]))
	await _until(func() -> bool: return not pill.is_empty())
	_eq(pill, [[true, "Reconnecting…"]], "the connection is lost: the world comes, and its pill says so")
	await _close()


# --- elsewhere -------------------------------------------------------------------------------------------------------

func _a_demo() -> void:
	_new_app("")
	await get_tree().physics_frame   # early in a frame, before its process_frame: so an answer from a thread can come
	_app.start({"world": "soccer"}, true)
	_eq([_page.heard, _app._office], [[[String(Feed.office()["name"]), CLUB_SAYS]], null], "a demo club: the words first")
	var after := await _made()
	_check(after >= 2, "a demo club: the browser draws two frames with them (%d)" % after)
	await _close()


func _not_in_a_browser() -> void:
	WebPage.use(null)
	_app = MainScript.new()
	_app.autostart = false
	add_child(_app)
	_app._open_file(OFFICE)
	_check(_app._office != null and _app._hud != null, "not in a browser: the office is made at once")
	await _close()
