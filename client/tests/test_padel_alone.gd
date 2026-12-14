extends Node
## Checks the padel game of somebody who is alone in their club (a new club's first person). The computer plays as one
## of the club's bots, with its name and its look, and not as the person: before, they read "Alice v Alice", and "Alice
## wins · Well played, Alice!" after a game they lost. On a computer's window and on a phone held upright:
## - the intro's cards, the score, the last words and the result name the bot, as does the menu's opponent card;
## - the bot's body is made as every player's is (PadelView.make_character): a character with the look it has beside the
##   court, no stand-in body, and a picture of it for the cards. Nobody is on the screen twice: the club is not drawn
##   while the game is open, and shows again after it with every bot in its place;
## - two people at one screen: the person on both sides, as before, in the menu's words too;
## - the bot plays with the stats it has in the club's matches.
## With somebody else in the club, they are the opponent, as before.
## And the big court in the middle of a new club, where no match was played yet: a finger there opens the padel panel, as
## on the second court. Before, it only showed the empty court from above, with the sign "Tap the court to challenge"
## beside it. With a match on that court it shows the match, as before.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_padel_alone.tscn      (TEST_VERBOSE=1 prints every check)

const PADEL_DEMO := "res://demo/padel_feed.json"
const ALONE := "user://test_padel_alone.json"   ## the same club with Alice alone, and its bots
const MainScript := preload("res://app/main.gd")
const STEP := 1.0 / 60.0

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _m: Node
var _bot := {}   ## the bot that plays: {id, name, stats}


func _ready() -> void:
	OS.low_processor_usage_mode_sleep_usec = 0
	_m = MainScript.new()
	_m.autostart = false
	add_child(_m)
	await get_tree().process_frame
	_check(_write_alone(), "a club with one person is made from the demo")
	_m._open_file(ALONE)
	var club := _m._office as PadelWorld
	_check(club != null, "it opens as a padel club")
	if club != null and await _until(func() -> bool: return club.is_crowd_ready(), 90.0):
		_check(Feed.shown_people().size() == 1, "Alice is alone (got %d people)" % Feed.shown_people().size())
		_bot = WorldFeed.bots().back()
		_check(await _until(func() -> bool: return not _m._hud.starting(), 15.0), "the start is gone")
		await _alone(club, Vector2i(1600, 900), false, "a computer's window")
		await _court(club, "padel", "", "a computer's window, nothing played yet")
		await _alone(club, Vector2i(412, 915), true, "a phone held upright")
		await _court(club, "padel", "", "a phone held upright, nothing played yet")
		_with_bob()
		await get_tree().process_frame   # its game goes
		await get_tree().process_frame
		await _court(club, "", "room_court_1", "a phone held upright, with a match on")
	else:
		_check(false, "the club loads with its people")
	_m.queue_free()
	await get_tree().process_frame
	DirAccess.remove_absolute(ALONE)
	print("test_padel_alone: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)


func _until(cond: Callable, seconds := 60.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


## The demo club's feed with Alice alone in it, as a new club's: its bots, and no match that names the others.
func _write_alone() -> bool:
	var feed: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(PADEL_DEMO))
	feed["people"] = (feed["people"] as Array).filter(func(p: Dictionary) -> bool: return p["id"] == "alice")
	for key: String in ["scores", "presence", "activity"]:
		var all: Dictionary = feed[key]
		feed[key] = {"alice": all["alice"]} if all.has("alice") else {}
	var matches: Dictionary = feed["matches"]
	matches["challenges"] = []
	matches["results"] = []
	matches["owes"] = []
	matches.erase("champion")
	matches.erase("champion_until")
	for key: String in ["next", "live", "played"]:
		(matches["world"] as Dictionary).erase(key)
	var f := FileAccess.open(ALONE, FileAccess.WRITE)
	return f != null and f.store_string(JSON.stringify(feed))


## A whole visit on one screen: the menu, a game against the computer that Alice loses, two at one screen, the demo.
func _alone(club: PadelWorld, size: Vector2i, phone: bool, screen: String) -> void:
	get_tree().root.size = size
	get_tree().root.content_scale_size = size if phone else Layout.DESKTOP_BASE
	Layout.force(phone, false)
	var id := String(_bot["id"])
	var called := String(_bot["name"])
	_check(_shown(id).size() == 1, "%s: %s stands in the club before the game (got %d)" % [screen, called, _shown(id).size()])
	var beside: OfficeCharacter = club.characters[id]
	_m.open_padel({"mode": "cpu", "seed": 3})
	if not await _until(func() -> bool: return _m._padel != null, 30.0):
		_check(false, "%s: the game opens" % screen)
		return
	var g: PadelGame = _m._padel
	g.set_process(false)
	g.hud.record = true
	_check(g.left_id() == "alice" and g.right_id() == id, "%s: the computer plays as %s (got %s v %s)" % [screen, called, g.left_id(), g.right_id()])
	_check(g.sim.players[1].name == called, "%s: by its name (got %s)" % [screen, g.sim.players[1].name])
	_check(g.sim.players[1].fx == PadelStats.effects(_bot["stats"]) and not (_bot["stats"] as Dictionary).is_empty(),
		"%s: with the stats it has in the club's matches" % screen)
	# its body
	var body: OfficeCharacter = g.view.players[1]["char"]
	_check(body != null and body.person_id == id and not g.view.players[1].has("fallback"), "%s: its body is a character, no stand-in" % screen)
	if body != null:
		_check(_look(body) == _look(beside), "%s: it looks as it does beside the court (got %s, there %s)" % [screen, _look(body), _look(beside)])
		_check(_look(body) != _look(g.view.players[0]["char"]), "%s: and not as Alice does" % screen)
	var twice: Array = _shown(id)
	_check(twice.size() == 1 and twice[0] == body, "%s: it is on the screen once (got %d)" % [screen, twice.size()])
	_check(g.portraits._start(id + ":neutral") and g.portraits._char.person_id == id, "%s: the cards get a picture of it" % screen)
	# the words from the first card to the last
	await _drawn(g)
	_reads(g, [called, "Lv 1 Bot"], "%s: the intro" % screen)
	g.sim.skip_intro()
	_check(_run(g, 12.0, func() -> bool: return g.sim.state == "play"), "%s: the game starts" % screen)
	await _drawn(g)
	_reads(g, [called.to_upper()], "%s: the score" % screen)
	g.sim.players[0].score = 2
	g.sim.players[1].score = PadelSim.WIN_SCORE - 1
	g.sim._point_to(1, "out")
	_check(_run(g, 20.0, func() -> bool: return g.sim.state == "end" and g.sim.state_t > 3.5), "%s: %s wins the last point" % [screen, called])
	await _drawn(g)
	_reads(g, ["%s wins %d–2" % [called, PadelSim.WIN_SCORE], "Well played, Alice"], "%s: the end" % screen)
	_check(not _read(g, "Alice wins"), "%s: and never that Alice won" % screen)
	# the menu: the opponent is the bot, but two people at one screen are Alice twice, as before
	g.show_menu()
	await _drawn(g)
	_reads(g, ["OPPONENT", called, "Alice on the left, Alice on the right" if phone else "Alice W A S D + Space · Alice arrows + Enter"], "%s: the menu" % screen)
	g.start("2p")
	_check(g.sim.players[0].name == "Alice" and g.sim.players[1].name == "Alice" and g.right_id() == "alice", "%s: two at one screen: Alice on both sides, as before" % screen)
	await get_tree().process_frame   # the players of the game before go
	_check(_shown("alice").size() == 2 and _shown(id).is_empty(), "%s: with no %s" % [screen, called])
	g.start("demo")
	_check(g.sim.players[1].name == called, "%s: the computer against itself: %s on the right" % [screen, called])
	g._leave()
	await get_tree().process_frame
	await get_tree().process_frame
	_check(_m._padel == null and _shown(id) == [beside], "%s: back in the club %s stands in its place, once" % [screen, called])


## A finger on the big court in the middle: what it opens, and where the camera is then.
func _court(club: PadelWorld, panel: String, view: String, where: String) -> void:
	var at := _free_spot(club)
	_check(String(club.room_at(at).get("id", "")) == "court_1", "%s: the big court is in the picture, at %s" % [where, at])
	for down: bool in [true, false]:
		var e := InputEventScreenTouch.new()
		e.position = get_viewport().get_final_transform() * at
		e.pressed = down
		Input.parse_input_event(e)
		Input.flush_buffered_events()
		await get_tree().process_frame
		await get_tree().process_frame
	var got := [_m._hud.panel_kind(), club.camera_rig.room_view]
	_check(got == [panel, view], "%s: a tap on the big court (got the panel and the view %s, not %s; the camera follows %s)" % [where, got, [panel, view],
		club.camera_rig.following])
	var open: int = _m._hud._panel.get_instance_id() if _m._hud._panel != null else 0
	_m._hud.close_panel()
	club.camera_rig.view_room("")
	# a panel that closes still covers the screen for a moment (Sheet.close): a tap then would land on it
	_check(await _until(func() -> bool: return not is_instance_id_valid(open), 5.0), "%s: the panel goes" % where)
	await get_tree().process_frame


## The place on the big court's floor that is farthest from everybody on the screen: a finger near somebody picks them.
func _free_spot(club: PadelWorld) -> Vector2:
	var b: Array = club.room_by_id("court_1")["bounds"]
	var cam := club.camera_rig.camera
	var best := Vector2.ZERO
	var far := -1.0
	for i in 25:
		var at := cam.unproject_position(Vector3(lerpf(b[0][0], b[1][0], 0.3 + 0.1 * (i % 5)), b[0][1], lerpf(b[0][2], b[1][2], 0.3 + 0.1 * (i / 5))))
		var near := INF
		for c: OfficeCharacter in club.characters.values():
			if c.visible:
				near = minf(near, cam.unproject_position(c.global_position + Vector3(0, 0.8, 0)).distance_to(at))
		if near > far:
			far = near
			best = at
	return best


## With other people in the club the first of them is the opponent, not a bot.
func _with_bob() -> void:
	_check(Feed.load_file(PADEL_DEMO) == OK, "the whole demo club loads")
	var g := PadelGame.new()
	add_child(g)
	g.open({"mode": "cpu"})
	_check(not WorldFeed.bots().is_empty() and g.right_id() == "bob" and g.sim.players[1].name == "Bob", "with Bob in the club the opponent is Bob (got %s)" % g.right_id())
	g.start("2p")
	_check(g.right_id() == "bob", "and at one screen too")
	g.queue_free()


## The characters of this person that are drawn now, in the club and in the game (not in the cards' pictures).
func _shown(id: String) -> Array:
	var out: Array = []
	for n: Node in get_tree().root.find_children("*", "Node3D", true, false):
		var c := n as OfficeCharacter
		if c != null and c.person_id == id and c.is_visible_in_tree() and not _in_portraits(c):
			out.append(c)
	return out


func _in_portraits(n: Node) -> bool:
	while n != null:
		if n is PadelPortraits:
			return true
		n = n.get_parent()
	return false


## What tells one robot from another: the colours of its kit and its lights.
func _look(c: OfficeCharacter) -> Dictionary:
	return {"model": c.def.get("model"), "kit": c.get_meta("athlete_club", {}), "lights": c.get_meta("athlete_accent", null)}


## Runs the game's own steps until `cond`, at most this many seconds of the game.
func _run(g: PadelGame, seconds: float, cond: Callable) -> bool:
	for i in int(seconds / STEP):
		if cond.call():
			return true
		g._process(STEP)
	return cond.call()


## The words the game draws now (PadelHud.drawn).
func _drawn(g: PadelGame) -> void:
	g.hud.drawn.clear()
	for i in 3:
		g._process(STEP)
		g.hud.queue_redraw()
		await get_tree().process_frame


func _read(g: PadelGame, what: String) -> bool:
	for t: String in g.hud.drawn:
		if t.replace("\u2068", "").replace("\u2069", "").replace("\u200e", "").contains(what):
			return true
	return false


func _reads(g: PadelGame, all: Array, where: String) -> void:
	for what: String in all:
		_check(_read(g, what), "%s says \"%s\" (got %s)" % [where, what, g.hud.drawn.keys()])
