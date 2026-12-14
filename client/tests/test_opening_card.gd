extends Node
## What an app says while a world comes in (OpeningCard, Office.opening), with the app itself (main.gd) and worlds whose
## pack is still on its way for as long as the test wants, so there is a sky and the HUD and nothing else:
##   the first time of a world on this device: the card at once, with both sentences in the world's own words (a club,
##     the class, the office), in the middle of what the HUD leaves free: an upright phone, one held sideways, a tablet,
##     a computer; under everything else of the HUD
##   its bar goes by the clock: at every tick, also with a second between two frames, never back, and never to a step
##     that is not done
##   meanwhile no start, no help line, no first steps, no hello button and nothing of padel's over the court and the
##     people, and a drag over the sky counts for nothing; the menu and the bottom bar work; a message that the connection
##     is lost has its own place
##   the ground waits until the card can be read, for a second at most
##   the world is there, and the first person was drawn: the card goes softly, the start shows, and after it the first
##     steps, padel's sign and marks, and the help line, for all of its while; the office's help line and its hello button
##     too
##   the next time: where the last start took longer than a second and a half, the first sentence at once; where it took
##     less, nothing for so long, and nothing once there is a ground to look at; a start that builds the render pipelines
##     again, or the first one of another build of the app, says both
##   the person leaves, or goes to another world: the card goes with the world it spoke of
##   a pack that fails, a first person who never comes, a world that never comes: it never stays for good
##   in a browser the page says it: no card; nor in a benchmark
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_opening_card.tscn      (TEST_VERBOSE=1 prints every check)

const MainScript := preload("res://app/main.gd")
const PackIndex := preload("res://app/office/pack_index.gd")
const NEW_FEED := "user://test_opening_card_feed.json"
const OFFICE := "res://demo/feed.json"
const SOCCER := "res://demo/soccer.json"
const PADEL := "res://demo/padel_feed.json"
const SCHOOL := "res://demo/school.json"
const FIRST := "Getting the %s ready."
const REST := "The first time can take a minute."
## [what, size, phone layout, held sideways, safe area]
const SCREENS := [
	["a small upright phone", Vector2i(360, 640), true, false, Vector4.ZERO],
	["an upright phone", Vector2i(360, 780), true, false, Vector4(0, 24, 0, 16)],
	["a tall upright phone", Vector2i(412, 915), true, false, Vector4(0, 47, 0, 34)],
	["a phone held sideways", Vector2i(780, 360), true, true, Vector4(24, 0, 24, 16)],
	["a big phone held sideways", Vector2i(932, 430), true, true, Vector4(59, 0, 59, 21)],
	["an upright tablet", Vector2i(1600, 2133), false, false, Vector4.ZERO],
	["a tablet held sideways", Vector2i(1600, 1200), false, true, Vector4.ZERO],
	["a computer", Vector2i(1600, 900), false, true, Vector4.ZERO],
]

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _app: Node
var _held: Array[String] = []   ## the packs that are still on their way
var _ms := 0                    ## the card's clock here


func _ready() -> void:
	get_tree().create_timer(240.0).timeout.connect(func() -> void:
		print("FAIL: test_opening_card timed out")
		_end_of_test()
		AppQuit.quit(get_tree(), 1))
	await _first_time()
	await _screens()
	await _the_bar()
	await _what_waits()
	await _the_ground_waits()
	await _next_time()
	await _the_note()
	await _the_office()
	await _leaving()
	await _never_for_good()
	await _not_here()
	_end_of_test()
	print("test_opening_card: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	AppQuit.quit(get_tree(), 1 if _failed > 0 else 0)


func _end_of_test() -> void:
	WebPage.use(null)
	Layout.insets = Vector4.ZERO
	Layout.force(false)
	DirAccess.remove_absolute(ProjectSettings.globalize_path(NEW_FEED))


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


# --- a world that takes its time ----------------------------------------------------------------------------------------

## The app opens this feed's world, whose own pack is still on its way until _arrives. `again`: it was here before.
func _open(feed: String, again := false) -> void:
	if _app == null:
		_app = MainScript.new()
		_app.autostart = false
		add_child(_app)
	if not again:
		AppSettings.set_value("hud", OpeningCard.KEPT, {})
	var snap: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(feed))
	for ref: String in [String(snap["office"]["layout"]["ref"]), WorldTheme.layout_ref(snap["office"])]:
		_hold(ref.get_slice(":", 0))
	_app._open_file(feed)
	var card := _card()
	if card != null:
		card.set_process(false)   # its clock is the test's
		_ms = 1000
		card.tick(_ms)


func _hold(pack: String) -> void:
	if pack in _held:
		return
	_held.append(pack)
	Packs._packs[pack] = {"state": "pending", "version": "", "sha256": "", "source": "", "reason": ""}


## The packs are here (or `ok` is false: they failed), and the world comes in.
func _arrives(ok := true) -> void:
	_let_in(ok)
	_check(await _until(func() -> bool: return not _app._hud.opening()), "the world comes in")


func _let_in(ok := true) -> void:
	var was := _held.duplicate()
	_held.clear()
	for pack: String in was:
		Packs._packs[pack]["state"] = "ready" if ok else "failed"
	for pack: String in was:
		Packs.settled.emit(pack, ok)


## The app is as at its start again, with no world.
func _close() -> void:
	if _app._office == null:
		_let_in()
	else:
		if not _held.is_empty():
			await _arrives()
		await _until(func() -> bool: return _app._office.people_in())
	_app.queue_free()
	_app = null
	for pack: String in ["default", "soccer", "padel", "school", "athletes"]:
		if Packs._packs.has(pack) and String(Packs._packs[pack]["source"]).is_empty():
			Packs._packs.erase(pack)
	Feed.clear()
	await _frames(2)


func _card() -> OpeningCard:
	if _app == null or _app._hud == null:
		return null
	return _app._hud.root.get_node_or_null("OpeningCard") as OpeningCard


## The card's clock goes on by `s` seconds, in ticks of `by`.
func _wait(s: float, by := 0.05) -> void:
	var card := _card()
	for i in roundi(s / by):
		if card == null or card.is_queued_for_deletion():
			return
		_ms += roundi(by * 1000.0)
		card.tick(_ms)


## What the card says now: its sentences in sight, [] while it does not show.
func _says() -> Array:
	var card := _card()
	if card == null or card.is_queued_for_deletion() or not card.visible or card.modulate.a < 0.05:
		return []
	return card._labels.filter(func(l: Label) -> bool: return l.visible).map(func(l: Label) -> String: return l.text)


# --- the first time -----------------------------------------------------------------------------------------------------

func _first_time() -> void:
	for w: Array in [[SOCCER, "club"], [PADEL, "club"], [SCHOOL, "classroom"], [OFFICE, "office"]]:
		if w[0] == SCHOOL and not PackIndex.has_pack("school"):   # the open mirror leaves the class out
			continue
		_open(w[0])
		_check(_app._hud.opening() and _card() != null, "%s: the world is still to come, and the card is there" % w[0])
		_wait(0.1)
		_eq(_says(), [], "%s: not in the first moment, while the HUD takes its places" % w[0])
		_wait(0.25)
		_eq(_says(), [FIRST % w[1], REST], "%s: then it says both" % w[0])
		_check(_card().modulate.a > 0.99, "%s: in full" % w[0])
		_eq(_card().get_index(), 0, "%s: under everything else of the HUD" % w[0])
		_eq(_card().mouse_filter, Control.MOUSE_FILTER_IGNORE, "%s: and touches go through it" % w[0])
		await _arrives()
		_wait(0.2)
		_check(not _says().is_empty() and _card().modulate.a < 0.9, "%s: the world is there, and it goes softly" % w[0])
		_wait(0.4)
		await _frames(2)
		_check(_card() == null, "%s: and is gone" % w[0])
		await _close()


# --- its place ----------------------------------------------------------------------------------------------------------

func _screens() -> void:
	_open(SOCCER)
	var places := {}
	for i in 60:   # two seconds of frames
		_wait(0.033, 0.033)
		await _frames(1)
		if _card().visible and _card().modulate.a > 0.05:
			places[_card().get_rect()] = true
	_eq(places.size(), 1, "it has its size and its place from the first moment one sees it (%s)" % [places.keys()])
	await _close()
	for feed: String in [SOCCER, OFFICE]:
		_open(feed)
		_wait(0.5)
		var root: Control = _app._hud.root
		for s: Array in SCREENS:
			get_window().size = s[1]
			get_window().content_scale_size = s[1]
			Layout.insets = s[4]
			Layout.force(s[2], s[3])
			await _frames(4)
			_wait(0.5)
			await _frames(2)
			var what := "%s, %s" % [feed.get_file(), s[0]]
			var screen := root.get_viewport_rect()
			_check(screen.size == Vector2(s[1]), "%s: the screen is so big (%s)" % [what, screen.size])
			var at := _card().get_global_rect()
			var safe := Rect2(Vector2(s[4].x, s[4].y), screen.size - Vector2(s[4].x + s[4].z, s[4].y + s[4].w))
			_check(safe.encloses(at), "%s: the card is on the screen (%s in %s)" % [what, at, safe])
			_check(absf(at.get_center().x - safe.get_center().x) <= (60.0 if s[3] and s[2] else 1.0), "%s: in its middle across (%s)" % [what, at])
			_check(absf(at.get_center().y - safe.get_center().y) <= screen.size.y * 0.2, "%s: near its middle down (%s of %s)" % [what, at, safe])
			_check(at.size.x <= 360.5 and at.size.y <= 130.0, "%s: it is small (%s)" % [what, at.size])
			var over := HudRoom.parts(_app._hud).filter(func(r: Rect2) -> bool: return r.intersects(at))
			_check(over.is_empty(), "%s: clear of the HUD's parts (%s over %s)" % [what, at, over])
			for l: Label in _card()._labels:
				_check(l.get_line_count() == 1 and l.get_minimum_size().x <= l.size.x + 0.5 and l.size.x <= at.size.x,
					"%s: \"%s\" on one line inside it" % [what, l.text])
		get_window().content_scale_size = Vector2i.ZERO
		Layout.insets = Vector4.ZERO
		Layout.force(false)
		await _close()


# --- the bar ------------------------------------------------------------------------------------------------------------

func _the_bar() -> void:
	_open(SOCCER)
	_wait(0.4)
	var card := _card()
	var world: Office = _app._office
	var last := -1.0
	var still := 0
	var lights := {}
	for i in 60:   # a minute at a frame a second, and no model is in yet
		_wait(1.0, 1.0)
		still += int(card.share <= last)
		last = card.share
		lights[snappedf(card._bar.light, 0.01)] = true
	_eq(still, 0, "a minute of the first step: the bar moves with every frame")
	_check(card.share > 0.3 and card.share < Office.FLOORS_IN, "and does not reach a step that is not done (%.2f)" % card.share)
	_check(lights.size() > 8, "the light runs along it (%d places)" % lights.size())
	# the steps as the world counts them
	world.opening_done = Office.FLOORS_IN
	world.opening_next = Office.GROUND_IN
	_wait(1.0)
	_check(card.share >= Office.FLOORS_IN * 0.98 and card.share < Office.GROUND_IN, "the floors are in: the bar is there at once (%.2f)" % card.share)
	_wait(30.0, 0.5)
	last = card.share
	_check(last < Office.GROUND_IN, "and waits for the ground (%.2f)" % last)
	world.opening_done = 0.2   # (a count that is less than before: nothing takes the bar back)
	_wait(2.0)
	_check(card.share >= last, "it never goes back (%.2f, %.2f)" % [last, card.share])
	# the app was away for an hour: no time for the card
	var t := card._t
	_ms += 3600 * 1000
	card.tick(_ms)
	_check(card._t - t < 3.0 and card._goes < 0.0, "an hour away from the app is no time for it (%.1f s)" % (card._t - t))
	await _arrives()
	_wait(0.3)
	_check(card.share > 0.8, "the world is there: the bar runs to its end as the card goes (%.2f)" % card.share)
	await _close()


# --- what waits for the world -------------------------------------------------------------------------------------------

## The club's demo with a viewer who is new, for the first steps, and somebody else who is, for the hello button.
func _newcomer(feed: String) -> void:
	_check(Feed.load_file(feed) == OK, "%s loads" % feed)
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	var me := OfficeActions.me()
	var until := Time.get_datetime_string_from_unix_time(int(Feed.now()) + 5 * 86400) + "Z"
	for p: Dictionary in snap["people"]:
		p.erase("joined_at")
		p["new_until"] = until
	if snap.get("activity") is Dictionary:
		(snap["activity"] as Dictionary).erase(me)
	var f := FileAccess.open(NEW_FEED, FileAccess.WRITE)
	f.store_string(JSON.stringify(snap))
	f.close()


func _what_waits() -> void:
	_newcomer(SOCCER)
	AppSettings.set_value("hud", FirstSteps.KEPT, {})
	AppSettings.set_value("hud", HintLine.KEPT, {})
	get_window().size = Vector2i(360, 780)
	get_window().content_scale_size = Vector2i(360, 780)
	Layout.force(true, false)
	_open(NEW_FEED)
	var hud: WorldHud = _app._hud
	await _frames(5)
	_wait(1.0)
	await _frames(5)
	_check(hud.first.wanted, "a new person: the first steps are for them")
	_eq([hud.first.visible, hud._help.visible, hud._hello_btn.visible, is_instance_valid(hud._start)], [false, false, false, false],
		"while the world is to come: no first steps, no help line, no hello button, no start")
	_check(hud.starting(), "and what waits for the start waits for the world too")
	hud.hints.used("drag")
	_check("drag" in hud.hints._left(), "a drag over the sky: the hint is still to come")
	hud.hints._fades = null
	_check(hud._menu_btn.is_visible_in_tree() and hud._bottom_plate.is_visible_in_tree(), "the menu and the bottom bar are there")
	hud.open_panel("menu")
	await _frames(3)
	_eq(hud.panel_kind(), "menu", "and the menu opens")
	_check(hud._panel.get_index() > _card().get_index(), "over the card")
	hud.close_panel()
	_check(await _until(func() -> bool: return hud.panel_kind().is_empty()), "and closes")
	# the connection goes meanwhile: its pill has its own place, and the world still comes
	_app._status.text = "Reconnecting…"
	_app._status.visible = true
	await _frames(3)
	_wait(0.5)
	_check(_says().size() == 2 and not _app._status.get_global_rect().intersects(_card().get_global_rect()),
		"the connection is lost: the card stays, beside the pill that says so (%s, %s)" % [_app._status.get_global_rect(), _card().get_global_rect()])
	_app._status.visible = false
	await _arrives()
	_check(is_instance_valid(hud._start) and hud.starting(), "the world is there: the start shows")
	_check(hud.hints._fades != null and hud.hints._fades.is_running(), "the help line's while begins now")
	await _frames(3)
	_check(hud._help.visible, "and it shows")
	_wait(1.0)
	await _frames(2)
	_check(_card() == null, "the card is gone")
	_check(not hud.first.visible, "the first steps wait for the start")
	_check(await _until(func() -> bool: return hud.first.visible, 20.0), "and come after it")
	await _close()
	# padel's sign and marks stand over the court and over people: the sign would lie on the card
	for feed: String in [PADEL, OFFICE]:
		_open(feed)
		var world: Office = _app._office
		var po := _app._hud.root.get_node("PadelOffice") as PadelOffice
		_let_in()
		_check(await _until(func() -> bool: return world.opening_done >= Office.FLOORS_IN), "%s: the floors' models are there" % feed)
		await _frames(2)
		po.refresh()   # as whenever the feed moves on
		_eq([world.opening, po._sign.visible, po._sign.is_visible_in_tree(), po.is_visible_in_tree()], [true, true, false, false],
			"%s: the court's sign has its words, and waits for the world" % feed)
		_wait(1.0)
		_check(await _until(func() -> bool: return not world.opening), "%s: the world comes in" % feed)
		await _frames(3)
		# the world's name shows first, in the middle of the screen: they would lie on it
		var its: Hud = _app._hud
		_eq([its.starting(), po._sign.is_visible_in_tree(), po.is_visible_in_tree()], [true, false, false],
			"%s: its name shows: the sign and the marks still wait" % feed)
		_check(await _until(func() -> bool: return not its.starting(), 20.0), "%s: the name goes" % feed)
		await _frames(3)
		_eq([po._sign.is_visible_in_tree(), po.is_visible_in_tree(), po._marks().is_empty()], [true, true, false],
			"%s: and they come after it" % feed)
		await _close()
	get_window().content_scale_size = Vector2i.ZERO
	Layout.force(false)


# --- the ground waits ---------------------------------------------------------------------------------------------------

## The first picture of the ground can take seconds in one piece, and so can the one with the first person.
func _the_ground_waits() -> void:
	for feed: String in [SOCCER, OFFICE]:
		_open(feed)
		var world: Office = _app._office
		var hud: Hud = _app._hud
		var at := {}
		world.people_ready.connect(func() -> void: at["people"] = [Engine.get_process_frames(), world.opening, is_instance_valid(hud._start), hud._help.visible])
		world.opened.connect(func() -> void: at["opened"] = Engine.get_process_frames())
		_let_in()
		_check(await _until(func() -> bool: return world.opening_done >= Office.FLOORS_IN), "%s: the floors' models are there" % feed)
		await _frames(5)
		_check(not _card().said() and world.floors_root.get_child_count() == 0, "%s: the card cannot be read yet: the ground waits" % feed)
		_wait(0.4)
		_check(_card().said() and _card().modulate.a >= 1.0, "%s: now it can" % feed)
		await _frames(2)
		_check(world.floors_root.get_child_count() > 0, "%s: and the ground comes" % feed)
		_check(await _until(func() -> bool: return at.has("opened")), "%s: the world comes in" % feed)
		_eq((at["people"] as Array).slice(1), [true, false, false], "%s: the people are in, and not drawn yet: still the card alone" % feed)
		_check(int(at["opened"]) > int(at["people"][0]), "%s: after that picture it is open" % feed)
		await _close()
	_open(SOCCER)
	var world: Office = _app._office
	_let_in()
	_check(await _until(func() -> bool: return world.floors_root.get_child_count() > 0, 30.0) and not _card().said(),
		"a card that never comes: the ground does not wait for good")
	await _close()


# --- the next time ------------------------------------------------------------------------------------------------------

## This device knows the club's last start like this.
func _knows(last: Variant) -> void:
	AppSettings.set_value("hud", OpeningCard.KEPT, {"soccer " + WorldTheme.layout_ref(_office_of(SOCCER)): last})


func _office_of(feed: String) -> Dictionary:
	return (JSON.parse_string(FileAccess.get_file_as_string(feed)) as Dictionary)["office"]


func _next_time() -> void:
	for last: Variant in [{"long": true, "build": ""}, true]:   # (true: as the app noted it at first)
		_knows(last)
		_open(SOCCER, true)
		_wait(0.35)
		_eq(_says(), [FIRST % "club"], "it was long the last time (%s): the first sentence, at once" % [last])
		_check(_card().modulate.a >= 1.0, "in full")
		await _arrives()
		await _leave()
	_knows({"long": false, "build": ""})
	_open(SOCCER, true)
	_wait(1.4)
	_eq(_says(), [], "it was quick the last time: nothing for a second and a half")
	_check(_card().said(), "and the ground does not wait for a card")
	_wait(0.5)
	_eq(_says(), [FIRST % "club"], "then the first sentence only")
	_app._office._warm_up = true
	_wait(0.1)
	_eq(_says(), [FIRST % "club", REST], "a start that builds the pipelines again (a new version): both")
	await _arrives()
	await _leave()
	_knows({"long": false, "build": ""})
	_open(SOCCER, true)
	_wait(1.0)
	_app._office._ground_there(3)
	_wait(5.0)
	_eq(_says(), [], "the ground is there before it came: it does not come over it")
	await _arrives()
	_wait(0.05)
	await _frames(2)
	_check(_card() == null, "and it is gone with the opening")
	await _leave()
	# where the programs are built as they are first drawn (OpenGL), only the note tells a new build of the app
	for build: String in ["one build", "another build"]:
		_knows({"long": false, "build": "one build".md5_text()})
		_open(SOCCER, true)
		_app._office._warm_key = build
		_wait(0.4)
		_eq(_says(), [] if build == "one build" else [FIRST % "club", REST], "the last start was of one build, this one is of %s" % build)
		await _arrives()
		await _leave()
	# another world was not here yet
	_open(OFFICE, true)
	_wait(0.7)
	_eq(_says(), [FIRST % "office", REST], "another world for the first time: both, in its own words")
	var card := OpeningCard.new(_app._hud, (FIRST % "St. Paul lab") + " " + REST)
	_eq(card._labels.map(func(l: Label) -> String: return l.text), [FIRST % "St. Paul lab", REST], "a place with a full stop in its name")
	card.free()
	await _close()


func _leave() -> void:
	await _until(func() -> bool: return _app._office.people_in())
	_app._leave_office()
	await _frames(2)


## What the device keeps of a start: once everybody is in, and not before.
func _the_note() -> void:
	for long: bool in [false, true]:
		_open(SOCCER)
		var world: Office = _app._office
		if long:
			var end := Time.get_ticks_msec() + int(OpeningCard.LATER_S * 1000.0) + 200
			await _until(func() -> bool: return Time.get_ticks_msec() > end)
		world._end_opening()
		await _frames(2)
		_eq(AppSettings.get_value("hud", OpeningCard.KEPT, {}), {}, "the world is open, its people are still to come: no note")
		_let_in()
		_check(await _until(func() -> bool: return world.people_in()), "everybody is in")
		await _frames(2)
		var kept: Dictionary = AppSettings.get_value("hud", OpeningCard.KEPT, {})
		_eq(kept.values(), [{"long": long, "build": world._warm_key.md5_text()}], "now the device knows that it took %s" % ("long" if long else "a moment"))
		_check(not world._warm_key.is_empty(), "and by which build")
		var reads := AppSettings.reads
		_wait(1.0)
		_check(AppSettings.reads - reads < 3, "and the card does not read the file in every frame (%d)" % (AppSettings.reads - reads))
		await _leave()
	# an office that is left before everybody is in is as new the next time
	_open(SOCCER)
	_wait(1.0)
	_app._leave_office()
	await _frames(3)
	_eq(AppSettings.get_value("hud", OpeningCard.KEPT, {}), {}, "left before it came in: the device does not know it")
	await _close()


# --- the office ---------------------------------------------------------------------------------------------------------

func _the_office() -> void:
	_newcomer(OFFICE)
	AppSettings.set_value("hud", "greeted", [])
	_open(NEW_FEED)
	var hud: Hud = _app._hud
	await _frames(5)
	_check(not hud._hello_for.is_empty(), "the office, with somebody new in it: there is somebody to greet")
	_eq([hud._help.visible, hud._hello_btn.visible, is_instance_valid(hud._start), hud._help_fades], [false, false, false, null],
		"the office is to come: no help line, no hello button, no start")
	await _arrives()
	await _frames(1)
	_eq([hud._help.visible, hud._hello_btn.visible, is_instance_valid(hud._start)], [true, true, true], "the office is there: all of them")
	_check(hud._help_fades != null and hud._help_fades.is_running(), "and the help line goes by itself after its while")
	await _close()


# --- leaving ------------------------------------------------------------------------------------------------------------

func _leaving() -> void:
	_open(SOCCER)
	_wait(1.0)
	_eq(_says().size(), 2, "the club is to come")
	_app._leave_office()
	await _frames(3)
	_check(find_children("*", "OpeningCard", true, false).is_empty(), "the person leaves: the card goes with the club")
	_check(_app._screen != null and _app._hud == null, "and the first screen is there")
	_open(OFFICE)
	_wait(1.0)
	_eq(_says(), [FIRST % "office", REST], "another world: its own card")
	_eq(find_children("*", "OpeningCard", true, false).size(), 1, "and only one")
	await _close()


# --- never for good -----------------------------------------------------------------------------------------------------

func _never_for_good() -> void:
	# a pack that cannot be had: the world draws what it has, and says so as before
	_open(SOCCER)
	_wait(1.0)
	await _arrives(false)
	_wait(1.0)
	await _frames(2)
	_check(_card() == null, "a pack failed: the world comes with what it has, and the card goes")
	await _close()
	# the ground is there, and the first person does not come
	_open(SOCCER)
	_wait(1.0)
	var world: Office = _app._office
	world._ground_there(3)
	_check(world.opening and world.opening_done == Office.GROUND_IN, "the ground is there, and nobody yet: still opening")
	_check(await _until(func() -> bool: return not world.opening, Office.FIRST_PERSON_S + 2.0), "nobody comes: it is open after a while")
	_wait(1.0)
	await _frames(2)
	_check(_card() == null, "and the card goes")
	await _close()
	_open(SOCCER)
	_app._office._ground_there(0)
	_check(not _app._office.opening, "a world with no people is open once its ground is there")
	await _close()
	# nothing at all
	_open(SOCCER)
	_wait(200.0, 1.0)
	_eq(_says().size(), 2, "nothing for more than three minutes: it still says so")
	_wait(60.0, 1.0)
	await _frames(2)
	_check(_card() == null and _app._hud.opening(), "after four minutes without a step it goes")
	await _close()


# --- elsewhere ----------------------------------------------------------------------------------------------------------

class Page:
	extends RefCounted
	var heard: Array = []

	func shown(what: String) -> void:
		heard.append(what)

	func opening(world: String, line: String) -> void:
		heard.append([world, line])


func _not_here() -> void:
	var page := Page.new()
	WebPage.use(page)
	_open(SOCCER)
	_check(await _until(func() -> bool: return _app._hud != null), "in a browser: the world is made after the page's words")
	_check(page.heard.back() is Array and page.heard.back()[1] == (FIRST % "club") + " " + REST, "the page says them (%s)" % [page.heard])
	await _frames(2)
	_check(_app._hud.opening() and _card() == null, "and the app does not")
	await _arrives()
	await _close()
	WebPage.use(null)
	Bench.enabled = true
	_open(SOCCER)
	_check(_app._hud.opening() and _card() == null, "a benchmark: no card in its pictures")
	Bench.enabled = false
	await _close()
