extends RefCounted
## The worlds on the phone's renderer (on_device.gd runs them on a phone or the Android emulator; the phone builds
## workflow on the emulator, with the Mobile renderer on Vulkan):
## - the soccer club from its demo feed (docs/worlds.md) in three of its views by day and its broadcast view in the
##   evening, then a match watched again in the match view, on the club's pitch (docs/soccer-match.md): the wide
##   camera, the scorer up close after a goal, and the goal's replay from its two angles, beside the play and from
##   behind the goal. The match is paused on each of its views.
## - the padel club from its demo feed: first the padel game, asked for as the club starts, before its people are in
##   (a tap on the game's court can ask for it then): it opens once they are in (SportWorld.when_in, as main.gd's
##   open_padel waits, decision 98), with its two players made then, and its menu is held as a view; then the club's
##   overview (on a phone, the layout's closer phone camera), the live match on the match court in the match view (a
##   tap on the court), with its four players and the ball in play, by day and in the evening, and the overview in the
##   evening. The court is paused on each rally it shows.
## - the school's classroom from its demo feed: its overview by day (on a phone, the layout's closer phone camera)
##   and in the evening, with the children at their desks, in the reading corner and on the rug. A build without the
##   school's pack (the open mirror leaves it out until the owner's OK, docs/worlds.md) says so and checks nothing
##   there.
## - the office from its demo feed, with a whole team in it: every character and every pet of the default pack (eleven
##   models, the most an office's first start has to load), and what they own at their desks; its overview by day and
##   in the evening. The app itself (main.gd) opens it, and there Android's Back is pressed on the device: it closes
##   the open menu, then puts the app in the background, and the app comes back to the same office (_back).
## A phone compiles every shader here at the first start (this build has no baked shaders), so the first load is the
## longest. Each view: the camera settles, the frames are counted for a few seconds (the frame rate, printed and kept
## for information only: an emulator draws in software, and says little about a phone), and a picture of the screen
## is saved (user://worlds/<view>.png) and checked not to be blank. on_device.gd fails on any shader or script error
## (ErrorLog) while they run. Such a first load must run one scene at a time (_until_in, decision 98). Each world prints
## "on-device: world <name>" as it starts: run_android.sh names the world an app froze in. CI checks each world on its
## own emulator (`worlds`: run_android.sh's WORLDS).

const PackIndex := preload("res://app/office/pack_index.gd")
const SOCCER_DEMO := "res://demo/soccer.json"
const PADEL_DEMO := "res://demo/padel_feed.json"
const SCHOOL_DEMO := "res://demo/school.json"
const OFFICE_DEMO := "res://demo/feed.json"
const SHOTS := "user://worlds"
const SETTLE_S := 2.0       ## a view's camera glides there and its light eases for at least this long
const STILL_M := 0.02       ## then a gliding camera, until it moves less than this from one frame to the next (its
                            ## sway moves it less): it eases a share of the way each frame, so a slow device takes
                            ## more seconds to get there
const SETTLE_MAX_S := 40.0
const HOLD_S := 3.0         ## then its frames are counted for this long
const LOAD_S := 4800.0      ## a world's first load, its shaders compiled on the device (minutes in software: CI's
                            ## emulator took 573 to 943 s for the soccer club in decision 98's round 4, its stadium
                            ## ground about 650 of them, 491 to 1028 s for the padel club, 421 to 721 s for the school
                            ## and 1248 to 2323 s for the office with a whole team, with 5 of 17 runs stopped at the
                            ## 2400 s they had: one CI runner can be twice as slow as another)
const STEP_S := 2000.0      ## each step of a match, or a change of light, at most (a slow device: minutes; the
                            ## soccer match's warm-up took 503 to 789 s in CI, and a runner can be twice as slow)
const BACK_S := 300.0       ## what a press of Android's Back does, at most (run_android.sh presses it within seconds)
## Soft lines (seconds), well below the limits above: about 1.3 times the slowest time of CI's four runs in decision
## 98's round 4. A time past its soft line still passes, but run_android.sh prints a GitHub warning for it and marks it
## in the job summary, which lists every time with its soft line and its limit: a run twice as slow shows while CI
## stays green (_took).
const SOFT_S := {
	"soccer_load": 1200.0,       ## the soccer club's first load (round 4: 573 to 943 s)
	"soccer_match": 1000.0,      ## the soccer match's warm-up (503 to 789 s)
	"padel_load": 1300.0,        ## the padel club's first load (491 to 1028 s)
	"padel_warm_load": 1000.0,   ## the padel club's load on its warm second start (443 to 745 s)
	"padel_game": 450.0,         ## the padel game in the club, opened, drawn and held: not in round 4's runs. CI's
	                             ## runs with it took 135 s (a padel club load of 628 s) and 188 s (a load of 563 s):
	                             ## at the pace of round 4's slowest padel runner (a load of 1028 s), up to about 345 s
	"school_load": 950.0,        ## the classroom's first load, one model at a time (421 to 721 s in CI)
	"office_load": 3200.0,       ## the office's first load, with a whole team (1248 to 2323 s, and 5 of 17 runs past
	                             ## the 2400 s they had then)
}
const VIEWS := {"default": "overview", "broadcast": "broadcast", "bench": "bench"}
const WORLDS := ["soccer", "padel", "school", "office"]   ## in the order they run

var checks := 0
var failed := 0
var fps := {}                     ## view -> {fps, slowest_ms, frames, draw_calls}: information only
var shots: Array[String] = []     ## the views whose pictures are saved (SHOTS/<view>.png)
var timings := {}                 ## seconds: club (the soccer club's first load), match (built and its first frames
                                  ## drawn), padel (the padel club's load), padel_game (the padel game opened, drawn
                                  ## and held), school (the classroom's load), office (the office's load), all
var warm := ""                    ## a second start of this club alone, which must start warm (_warm_start)
var worlds: Array = WORLDS.duplicate()   ## the worlds to check, by name (run_android.sh's WORLDS); they run in
                                         ## WORLDS' order
var say_every_ms := 60000         ## while a check waits, it prints a line this often (_until)
var said_waiting := 0             ## the lines it printed
var clock: Callable = Time.get_ticks_msec   ## the clock _until keeps, in ms (a test can give it its own)
var _host: Node
var _drawn := true                ## a renderer that draws (not a headless run's)
var _most := 0                    ## while a world loads (_until_in): the most of the app's loads that ran at once
var _turns := PackedStringArray() ## and the loads of AppQuit's queue, by path, in the order their turns came


## Tells when Android puts the app in the background, and when the app comes back.
class Front extends Node:
	var away := 0    ## how many times it went to the background
	var again := 0   ## how many times it came back

	func _notification(what: int) -> void:
		if what == NOTIFICATION_APPLICATION_PAUSED:
			away += 1
			print("on-device: in the background")   # run_android.sh brings it back, as the launcher's icon does
		elif what == NOTIFICATION_APPLICATION_RESUMED:
			again += 1


func _ok(cond: bool, what: String) -> bool:
	checks += 1
	if not cond:
		failed += 1
		printerr("FAIL worlds: " + what)
	return cond


## The checks, with the worlds added under `host` (a node in the tree) and freed at the end.
func run(host: Node) -> void:
	_host = host
	_drawn = DisplayServer.get_name() != "headless"
	var t0 := Time.get_ticks_msec()
	DirAccess.make_dir_recursive_absolute(SHOTS)
	if not _ok(warm in ["", "soccer", "padel"], "a club to start warm: '%s'" % warm):
		return
	if not _ok(not worlds.is_empty() and worlds.all(func(w: Variant) -> bool: return w in WORLDS),
			"the worlds to check: %s" % [worlds]):
		return
	if warm != "":
		await _warm_start(warm)
	else:
		for w: String in WORLDS:
			if w in worlds:
				await {"soccer": _soccer, "padel": _padel, "school": _school, "office": _office}[w].call()
	timings["all"] = _since(t0)


## The soccer club, then a match watched again on its pitch.
func _soccer() -> void:
	print("on-device: world soccer")
	var t0 := Time.get_ticks_msec()
	if not _ok(Feed.load_file(SOCCER_DEMO) == OK, "the soccer club's demo feed loads"):
		return
	var world := WorldTheme.instantiate(Feed.office()) as SoccerWorld
	if not _ok(world != null, "the soccer club's scene"):
		return
	_host.add_child(world)
	var hud := WorldTheme.hud(Feed.office()) as WorldHud
	hud.office = world
	_host.add_child(hud)
	var loaded := await _until_in(world, "the soccer club")
	timings["club"] = _since(t0)
	print("worlds: the soccer club is in after %.1f s" % timings["club"])
	_took("soccer_load", timings["club"], LOAD_S, "the soccer club's first load")
	if _ok(loaded, "the soccer club loads with its people (in %d s)" % LOAD_S):
		await _club(world)
		await _match(world, hud)
	hud.queue_free()
	world.queue_free()
	await _frames(4)


## The padel club: its overview by day, the live match by day and in the evening, its overview in the evening.
func _padel() -> void:
	print("on-device: world padel")
	var t0 := Time.get_ticks_msec()
	if not _ok(Feed.load_file(PADEL_DEMO) == OK, "the padel club's demo feed loads"):
		return
	var world := WorldTheme.instantiate(Feed.office()) as PadelWorld
	if not _ok(world != null, "the padel club's scene"):
		return
	_host.add_child(world)
	var hud := WorldTheme.hud(Feed.office()) as WorldHud
	hud.office = world
	_host.add_child(hud)
	# the padel game, asked for now, while the club's people load (_padel_game); the club's load ends as they are in,
	# before the game opens
	var game := {"early": not world.is_crowd_ready()}
	world.crowd_ready.connect(func() -> void: game["in_at"] = _since(t0), CONNECT_ONE_SHOT)
	if not world.when_in(&"padel", func() -> void: _open_game(world, hud, game)):
		_open_game(world, hud, game)   # its people are in already (a headless club loads at once)
	var loaded := await _until_in(world, "the padel club")
	timings["padel"] = float(game.get("in_at", _since(t0)))
	print("worlds: the padel club is in after %.1f s" % timings["padel"])
	_took("padel_load", timings["padel"], LOAD_S, "the padel club's first load")
	if _ok(loaded, "the padel club loads with its people (in %d s)" % LOAD_S):
		await _padel_game(world, hud, game)
		var evening := world.get_node("Evening") as EveningCycle
		await _light(evening, EveningCycle.Mode.DAY)
		world.camera_rig.view("default")
		await _hold("padel_overview_day", true)
		await _padel_match(world, "day")
		await _light(evening, EveningCycle.Mode.EVENING)
		await _padel_match(world, "evening")
		world.camera_rig.view("default")
		await _hold("padel_overview_evening", true)
	hud.queue_free()
	world.queue_free()
	await _frames(4)


## The school's classroom: its overview by day (on a phone, the layout's phone camera) and in the evening.
func _school() -> void:
	print("on-device: world school")
	if not PackIndex.has_pack("school"):
		print("worlds: the school pack is not in this build (the open mirror leaves it out): the classroom not checked")
		return
	if not _ok(WorldTheme.opens("school"), "a test build with the school's pack has the school's feature (the test presets)"):
		return
	var t0 := Time.get_ticks_msec()
	if not _ok(Feed.load_file(SCHOOL_DEMO) == OK, "the school's demo feed loads"):
		return
	var world := WorldTheme.instantiate(Feed.office()) as SchoolWorld
	if not _ok(world != null, "the classroom's scene"):
		return
	_host.add_child(world)
	var hud := WorldTheme.hud(Feed.office()) as WorldHud
	hud.office = world
	_host.add_child(hud)
	var loaded := await _until_in(world, "the classroom")
	timings["school"] = _since(t0)
	print("worlds: the classroom is in after %.1f s" % timings["school"])
	_took("school_load", timings["school"], LOAD_S, "the classroom's first load")
	if _ok(loaded, "the classroom loads with its class (in %d s)" % LOAD_S):
		var evening := world.get_node("Evening") as EveningCycle
		await _light(evening, EveningCycle.Mode.DAY)
		world.camera_rig.view("default")
		await _hold("school_overview_day", true)
		await _light(evening, EveningCycle.Mode.EVENING)
		await _hold("school_overview_evening", true)
	hud.queue_free()
	world.queue_free()
	await _frames(4)


## The office, as the app's first start opens it, with a whole team in it (_team): its overview by day and in the
## evening, then Android's Back.
func _office() -> void:
	print("on-device: world office")
	var t0 := Time.get_ticks_msec()
	if not _ok(Feed.load_file(OFFICE_DEMO) == OK, "the office's demo feed loads"):
		return
	Feed.apply_snapshot(_team(Feed.snapshot))
	# the app itself opens it, as it opens a feed file, for Back is the app's to answer. Loaded here: the app's script
	# brings the office's scene with it, and the other worlds' checks start without that
	var app: Node = (load("res://app/main.gd") as GDScript).new()
	app.autostart = false
	_host.add_child(app)
	app._local = true
	app._show_office()
	var world: Office = app._office
	_ok(WorldTheme.is_office(Feed.office()), "the office's scene")
	var loaded := await _until_in(world, "the office")
	timings["office"] = _since(t0)
	print("worlds: the office is in after %.1f s" % timings["office"])
	_took("office_load", timings["office"], LOAD_S, "the office's first load, with a whole team")
	if _ok(loaded, "the office loads with its people (in %d s)" % LOAD_S):
		var people := Feed.shown_people().size()
		_ok(world.characters.size() == people, "everyone is in the office: %d of %d" % [world.characters.size(), people])
		var pets := _of_kind("pet").size()
		await _until(func() -> bool: return world.pets.size() == pets, STEP_S, "the pets")
		_ok(world.pets.size() == pets, "and their pets: %d of %d" % [world.pets.size(), pets])
		_ok(not world.items._desks.is_empty(), "what people own is at their desks")
		var evening := world.get_node("Evening") as EveningCycle
		await _light(evening, EveningCycle.Mode.DAY)
		await _hold("office_overview_day")
		await _light(evening, EveningCycle.Mode.EVENING)
		await _hold("office_overview_evening")
		await _back(app)
	app.queue_free()
	await _frames(4)


## Android's Back on the device: run_android.sh presses it each time a line here asks for it. With the menu open it
## closes the menu, and the app stays in front. With nothing open it puts the app in the background, alive; the script
## opens it again from the launcher, and the same office is there and drawn. (tests/test_app_back.gd has every other
## thing that Back closes, on a computer.)
func _back(app: Node) -> void:
	if OS.get_name() != "Android":
		return
	var world: Office = app._office
	var hud: Hud = app._hud
	var people := world.characters.size()
	var front := Front.new()
	_host.add_child(front)
	hud.open_panel("menu")
	print("on-device: press Back (the menu is open)")
	var closed := await _until(func() -> bool: return hud.panel_kind().is_empty(), BACK_S, "Back to close the menu")
	if _ok(closed and front.away == 0, "Back closes the menu, and the app stays in front (%s, %d times away)" % [closed,
			front.away]):
		print("on-device: press Back (nothing is open)")
		var again := await _until(func() -> bool: return front.again > 0, BACK_S, "the app to come back after Back")
		if _ok(again and front.away == 1, "Back puts the app in the background, and it comes back (%d times away)" % [
				front.away]):
			_ok(app._office == world and world.characters.size() == people, "to the same office, with its people")
			await _hold("office_after_back")
	front.queue_free()


## The office's demo feed with a whole team in it: every character and every pet of the default pack, each once. The
## demo's own people stay; a character nobody there has comes as one more person, and the pets go to whoever has none.
static func _team(snapshot: Dictionary) -> Dictionary:
	var snap := snapshot.duplicate(true)
	var people: Array = snap["people"]
	var casts := _of_kind("person")
	var pets := _of_kind("pet")
	var without: Array[Dictionary] = []
	for p: Dictionary in people:
		var avatar: Variant = p.get("avatar")
		if not bool(p.get("shown", true)) or not avatar is Dictionary:
			continue
		casts.erase(String((avatar as Dictionary).get("cast", "")))
		var pet := String((avatar as Dictionary).get("companion", ""))
		pets.erase(pet)
		if pet.is_empty():
			without.append(avatar)
	for cast: String in casts:
		var name := cast.get_slice("-", 1).capitalize()
		var avatar := {"cast": cast, "name": name, "colour": "#9aa4b2"}
		people.append({"id": "team-" + name.to_lower(), "kind": "human", "name": name, "avatar": avatar})
		without.append(avatar)
	for i in mini(pets.size(), without.size()):
		without[i]["companion"] = pets[i]
	return snap


## The default pack's characters of a kind ("person" or "pet"), as a feed names them ("default:<id>").
static func _of_kind(kind: String) -> Array[String]:
	var out: Array[String] = []
	for c: Dictionary in PackIndex.manifest("default").get("cast", []):
		if String(c.get("kind", "person")) == kind:
			out.append("default:" + String(c["id"]))
	return out


## A second start of one world (run_android.sh's WARM_START), with the data of the run before: that run built the
## world's render pipelines and noted it (PipelineWarmer), so this start is warm: no warm-up, and no frame between its
## loads (AppQuit.slots, decision 98), as most starts on a phone are. Its load and its first view.
func _warm_start(name: String) -> void:
	print("on-device: world %s" % name)
	var t0 := Time.get_ticks_msec()
	if not _ok(Feed.load_file(SOCCER_DEMO if name == "soccer" else PADEL_DEMO) == OK, "the %s club's demo feed" % name):
		return
	var world := WorldTheme.instantiate(Feed.office()) as SportWorld
	if not _ok(world != null, "the %s club's scene" % name):
		return
	_host.add_child(world)
	var hud := WorldTheme.hud(Feed.office()) as WorldHud
	hud.office = world
	_host.add_child(hud)
	var loaded := await _until(func() -> bool: return world.is_crowd_ready(), LOAD_S, "the %s club to load" % name)
	timings[name + "_warm"] = _since(t0)
	print("worlds: the %s club is in after %.1f s, warm" % [name, timings[name + "_warm"]])
	_took(name + "_warm_load", timings[name + "_warm"], LOAD_S, "the %s club's load, warm" % name)
	if _ok(loaded, "a second start: the %s club loads with its people (in %d s)" % [name, LOAD_S]):
		_ok(not world._warm_up and not world._one_by_one, "a second start: the %s club starts warm (warm-up %s, one by one %s)"
			% [name, world._warm_up, world._one_by_one])
		# (headless, a world loads on the main thread: nothing goes through the queue)
		_ok((AppQuit.most >= 1 or not _drawn) and AppQuit.most <= AppQuit.slots(), "and loads at most %d things at once, on %d threads: %d"
			% [AppQuit.slots(), AppQuit.pool_threads(), AppQuit.most])
		world.camera_rig.view("default")
		await _hold("%s_overview_warm" % ("club" if name == "soccer" else "padel"), true)
	hud.queue_free()
	world.queue_free()
	await _frames(4)


## The padel game, asked for while the club's people loaded (a tap on the game's court can ask for it then): it opened
## once they were in (SportWorld.when_in calls _open_game back, as main.gd's open_padel waits for them), its arena and
## its two players made on the main thread on this cold start, where Godot 4.7.2 can freeze (decision 98). Its menu,
## with the two players on the court behind it, is held as a view; then the game closes and the club comes back.
func _padel_game(world: PadelWorld, hud: WorldHud, game: Dictionary) -> void:
	_ok(game.get("early", false) or not _drawn, "the padel game is asked for while the club's people load")
	var opened := await _until(func() -> bool: return game.has("game"), STEP_S, "the padel game to open")
	_ok(opened and game.get("in") == true, "it opens once they are in (%s)" % [game.get("in")])
	if not opened:
		return
	var g: PadelGame = game["game"]   # closed below whatever its checks say, so the club's own checks go on
	var athletes := g.view.players.size() == 2
	for d: Dictionary in g.view.players:
		athletes = athletes and d.char != null and Athletes.is_athlete(d.char)
	_ok(athletes, "the padel game's two players are the club's athletes")
	await _hold("padel_game")
	timings["padel_game"] = _since(int(game["at"]))
	print("worlds: the padel game is open and drawn after %.1f s" % timings["padel_game"])
	_took("padel_game", timings["padel_game"], STEP_S, "the padel game in the club: made, drawn and held")
	g.get_parent().queue_free()
	_host.get_viewport().disable_3d = false
	world.visible = true
	world.process_mode = Node.PROCESS_MODE_INHERIT
	hud.visible = true
	await _frames(2)


## The padel game over the club, as the app opens it (main.gd's open_padel): full screen, with the club hidden, paused
## and not drawn under it, and the world's HUD hidden; its menu, with two players on the court behind it.
func _open_game(world: PadelWorld, hud: WorldHud, game: Dictionary) -> void:
	game["in"] = world.is_crowd_ready()
	game["at"] = Time.get_ticks_msec()
	var layer := CanvasLayer.new()
	layer.name = "PadelLayer"
	layer.layer = 8
	_host.add_child(layer)
	var g := PadelGame.new()
	g.name = "Padel"
	g.office = world
	layer.add_child(g)
	hud.visible = false
	world.visible = false
	world.process_mode = Node.PROCESS_MODE_DISABLED
	_host.get_viewport().disable_3d = true
	g.open({"mode": "menu"})
	game["game"] = g


## The demo's live match in the match view: the feed's clock a minute into the match (a slow device's first load can
## outlast it), a tap on the match court, then a rally with the ball in play, and the court paused on it.
func _padel_match(world: PadelWorld, light: String) -> void:
	var cm: ClubMatch = world.club.match_view if world.club != null else null
	if not _ok(cm != null, "the padel club's match court"):
		return
	var w: Variant = (Feed.snapshot.get("matches", {}) as Dictionary).get("world")
	var live: Dictionary = (w as Dictionary).get("live", {}) if w is Dictionary else {}
	if not _ok(not live.is_empty(), "the padel demo has a live match"):
		return
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	snap["generated_at"] = Time.get_datetime_string_from_unix_time(int(Feed.parse_time(String(live["at"]))) + 60) + "Z"
	Feed.apply_snapshot(snap)
	var on := await _until(func() -> bool: return cm.mode == "live" and cm._players.size() == 4, STEP_S,
		"the live padel match")
	_ok(on, "the live match is on the court, with its four players (%s, %d)" % [cm.mode, cm._players.size()])
	var court := String(world.club.match_room.get("id", ""))
	if world.camera_rig.room_view != "room_" + court:
		world.room_picked.emit(court)   # a tap on the match court
	_ok(world.camera_rig.room_view == "room_" + court, "a tap on the match court: the match view")
	var rally := await _until(func() -> bool: return cm._ball.visible, STEP_S, "a rally (%s)" % light)
	if not _ok(rally, "a rally, with the ball in play (%s)" % light):
		return
	cm.process_mode = Node.PROCESS_MODE_DISABLED   # the court holds still for its picture
	await _hold("padel_match_%s" % light, true)
	_ok(cm.mode == "live" and cm._ball.visible, "the live match's rally, held (%s)" % light)
	cm.process_mode = Node.PROCESS_MODE_INHERIT


func _club(world: SoccerWorld) -> void:
	_ok(world.turf != null and not world.turf.materials.is_empty(), "the pitch has its turf")
	if world.turf != null and PitchTurf.phone():
		_ok(PitchTurf.lite() and world.turf.blades == null, "a phone's turf: the lighter one, without blades")
	var evening := world.get_node("Evening") as EveningCycle
	await _light(evening, EveningCycle.Mode.DAY)
	for id: String in VIEWS:
		_ok(world.camera_rig.views.has(id), "the club's %s view" % VIEWS[id])
		world.camera_rig.view(id)
		await _hold("club_%s_day" % VIEWS[id], true)
	await _light(evening, EveningCycle.Mode.EVENING)
	world.camera_rig.view("broadcast")
	await _hold("club_broadcast_evening", true)


## A played match watched again on the club's pitch (a stand-in with the club's teams: the same every run), stopped on
## the wide camera before its first goal, on the scorer up close after it, and on its replay's two angles.
func _match(world: SoccerWorld, hud: WorldHud) -> void:
	var m := SoccerWatch.stand_in_match({"size": 5, "seed": 3})
	m["id"] = "wm_on_device"
	m["kind"] = "weekly"
	var t0 := Time.get_ticks_msec()
	var w := SoccerWatch.open_over(_host, world, hud, {"match": m})
	if not _ok(w != null, "the match view opens over the club"):
		return
	var built := await _until(func() -> bool: return w.plan != null, STEP_S, "the soccer match to be built")
	if _ok(built, "the match is built"):
		_ok(w.club == world and w.view != null and w.view.get_parent() == world.pitch, "on the club's own pitch")
		var ready := await _until(func() -> bool: return not w.warming(), STEP_S, "the soccer match to warm up")
		timings["match"] = _since(t0)
		print("worlds: the match is ready after %.1f s" % timings["match"])
		_took("soccer_match", timings["match"], STEP_S, "the soccer match's warm-up")
		var goals := w.tl.goals()
		if _ok(ready, "the match's first frames are drawn") and _ok(not goals.is_empty(), "the match has a goal"):
			await _match_views(w, goals[0])
	w.close()
	await _frames(3)
	_ok(_host.get_node_or_null("SoccerLayer") == null and world.pitch.get_node_or_null("SoccerMatch") == null,
		"the match view closes")


func _match_views(w: SoccerWatch, goal: SoccerTimeline.Moment) -> void:
	# the wide camera: a moment before the goal that it films (no close-up of a save then)
	var at := maxf(w.plan.t0, goal.t - 8.0)
	while at < goal.t - 1.0 and String(w._shot_at(at)[0]) != "wide":
		at += 0.5
	w.seek(at)
	w.paused = true
	await _hold("match_wide")
	_ok(w.director.shot == "wide", "the match's wide camera (%s at %.1f)" % [w.director.shot, w.t])
	# on to the goal: the scorer up close. From just before the goal: the match clock moves 0.1 s a frame at most, and
	# an emulator in CI draws a frame or two a second
	w.seek(goal.t - 0.3)
	w.paused = false
	var scorer := w._plan_index(goal.by)
	var close := await _until(func() -> bool: return w.director.shot == "close" and w.t >= goal.t, STEP_S,
		"the goal's close shot")
	w.paused = true
	if _ok(close, "the scorer up close after the goal (at %.1f)" % w.t):
		await _hold("match_close")
		_ok(w.director.shot == "close" and w.director.subject == scorer, "the close camera on the scorer")
	# the goal again, slower: beside the play, then from behind the goal
	w.paused = false
	var replay := await _until(func() -> bool: return w.in_replay(), STEP_S, "the replay")
	w.paused = true
	if not _ok(replay, "the goal's replay starts (at %.1f)" % w.t):
		return
	await _hold("match_replay_side")
	_ok(w.in_replay() and w.director.shot == "replay" and w.director._replay_angle == 0, "the replay beside the play")
	w.paused = false
	var behind := await _until(func() -> bool: return w.director._replay_angle == 1 or not w.in_replay(), STEP_S,
		"the replay's second angle")
	w.paused = true
	if _ok(behind and w.in_replay(), "the replay's second angle"):
		await _hold("match_replay_goal")
		_ok(w.in_replay() and w.director._replay_angle == 1, "the replay from behind the goal")
	w.paused = false


## Day or evening, once the light has eased there. It eases over about 18 frames on a slow device (Godot moves its
## clock 8/60 s a frame at most), and the emulator drew the padel club's first evening at one frame every 5 to 20 s
## for a minute.
func _light(evening: EveningCycle, mode: EveningCycle.Mode) -> void:
	evening.set_mode(mode)
	var want := 0.0 if mode == EveningCycle.Mode.DAY else 1.0
	var on := await _until(func() -> bool: return evening.m == want, STEP_S,
		"the club's light: %s" % EveningCycle.MODE_NAMES[mode])
	_ok(on, "the club's light: %s (%.3f)" % [EveningCycle.MODE_NAMES[mode], evening.m])


## A view: the camera settles (`glide`: a camera that glides there, until it stops); then the frames are counted for
## HOLD_S (at least 3), and a picture of the screen is kept. A headless run (test_world_checks on a computer) draws
## nothing: it passes through each view quickly.
func _hold(view: String, glide := false) -> void:
	await _seconds(SETTLE_S if _drawn else 0.2)
	if glide and _drawn:
		await _camera_still()
	print("on-device: view %s" % view)   # run_android.sh takes the device's own screenshot now
	var start := Time.get_ticks_usec()
	var last := start
	var slowest := 0
	var frames := 0
	while frames < 3 or Time.get_ticks_usec() - start < int((HOLD_S if _drawn else 0.2) * 1e6):
		await _host.get_tree().process_frame
		var now := Time.get_ticks_usec()
		slowest = maxi(slowest, now - last)
		last = now
		frames += 1
	var rate := frames / maxf(0.001, (last - start) / 1e6)
	var calls := int(Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME))
	var slowest_ms := int(slowest / 1000.0)
	fps[view] = {"fps": snappedf(rate, 0.1), "slowest_ms": slowest_ms, "frames": frames, "draw_calls": calls}
	print("on-device: fps %s: %.1f (slowest frame %d ms, %d frames, %d draw calls)" % [view, rate, slowest_ms, frames,
		calls])
	if not _drawn:
		return
	var img := _host.get_viewport().get_texture().get_image()
	if not _ok(img != null and not img.is_empty(), "%s: a picture of the screen" % view):
		return
	img.save_png(SHOTS.path_join(view + ".png"))
	shots.append(view)
	_ok(not blank(img), "%s: the picture is not blank" % view)


## Until the camera has stopped gliding: it moves less than STILL_M and its lens changes less than 0.02 degrees from
## one frame to the next, three frames running; at most SETTLE_MAX_S.
func _camera_still() -> void:
	var cam := _host.get_viewport().get_camera_3d()
	if cam == null:
		return
	var end := Time.get_ticks_msec() + int(SETTLE_MAX_S * 1000.0)
	var last := cam.global_position
	var last_fov := cam.fov
	var still := 0
	while still < 3 and Time.get_ticks_msec() < end and is_instance_valid(cam):
		await _host.get_tree().process_frame
		if not is_instance_valid(cam):
			return
		var moved := cam.global_position.distance_to(last) >= STILL_M or absf(cam.fov - last_fov) >= 0.02
		still = 0 if moved else still + 1
		last = cam.global_position
		last_fov = cam.fov


## Whether a picture is one colour (or nearly): a renderer that draws nothing.
static func blank(img: Image) -> bool:
	var small := img.duplicate() as Image
	if small.is_compressed():
		small.decompress()
	small.convert(Image.FORMAT_RGBA8)
	small.resize(32, 32, Image.INTERPOLATE_BILINEAR)
	var sum := 0.0
	var sum2 := 0.0
	for y in 32:
		for x in 32:
			var l := small.get_pixel(x, y).get_luminance()
			sum += l
			sum2 += l * l
	var mean := sum / 1024.0
	return sqrt(maxf(0.0, sum2 / 1024.0 - mean * mean)) < 0.02


## Waits a frame at a time until `cond` holds (true) or `seconds` pass (false). Every minute while it waits, it prints
## a line that names what it waits for (`what`), so a slow device's log is not silent for minutes (run_android.sh reads
## a long silence as a freeze). It reads its clock (`clock`) once a frame: it gives up at the first frame past
## `seconds`, and prints at most one line a frame, at the first frame `say_every_ms` or more after its last line (or
## its start).
func _until(cond: Callable, seconds: float, what := "a check") -> bool:
	var t0: int = clock.call()
	var end := t0 + int(seconds * 1000.0)
	var said := t0
	while not cond.call():
		var now: int = clock.call()
		if now > end:
			return false
		if now - said >= say_every_ms:
			said = now
			said_waiting += 1
			print("on-device: still waiting for %s, %d s" % [what, (now - t0) / 1000])
		await _host.get_tree().process_frame
	return true


## Waits until a world's people are in, at most LOAD_S. A first start loads one thing at a time,
## in AppQuit's queue, and nothing loads any more once everyone is in: what comes after makes models on the main
## thread. Without that Godot can freeze (decision 98), but only in some starts: so every first start is checked.
func _until_in(world: Office, what: String) -> bool:
	_most = 0
	_turns.clear()
	_host.get_tree().process_frame.connect(_count_loads)
	var loaded := await _until(world.people_in, LOAD_S, what + " to load")
	_host.get_tree().process_frame.disconnect(_count_loads)
	if loaded and world._one_by_one:
		var want := _loads_of(world)
		_ok(_turns == want, "a first start of %s loads its floors, then everyone, then the pets, each in its turn: %s, not %s"
			% [what, _files(_turns), _files(want)])
		_ok(_most == 1, "and one at a time: at most %d at once" % _most)
		_ok(AppQuit._queue.is_empty() and _loads_now() == 0, "once everyone is in, no load waits (%d) or runs (%d)" % [
			AppQuit._queue.size(), _loads_now()])
		print("on-device: %s: %d loads, at most %d at once" % [what, _turns.size(), _most])
	return loaded


## What a first start of a world loads, in the order of its turns: its floors, each different model of its people in
## roster order, then their pets' (a sport world has none).
static func _loads_of(world: Office) -> PackedStringArray:
	var out := PackedStringArray()
	for fl: Dictionary in world.layout.get("floors", []):
		if world.floors_shown.has(String(fl.get("id", ""))):
			out.append(PackIndex.pack_dir(world.layout_pack).path_join(String(fl["scene"])))
	var sport := world as SportWorld
	var pets := PackedStringArray()
	for job: Dictionary in world._character_jobs(sport.world_people() if sport != null else Feed.shown_people()):
		if not out.has(job["path"]):
			out.append(job["path"])
		var pet := String((job.get("pet", {}) as Dictionary).get("path", ""))
		if not pet.is_empty() and not pets.has(pet):
			pets.append(pet)
	return out + pets


static func _files(paths: PackedStringArray) -> String:
	return ", ".join(Array(paths).map(func(path: String) -> String: return path.get_file().get_basename()))


## How many of the app's threaded loads run now.
static func _loads_now() -> int:
	var now := 0
	for path: String in AppQuit._loads:
		now += int(AppQuit._in_progress(path))
	return now


## Each frame of a world's load: how many loads run, and whose turn it is.
func _count_loads() -> void:
	_most = maxi(_most, _loads_now())
	if not AppQuit._turn.is_empty() and not _turns.has(AppQuit._turn):
		_turns.append(AppQuit._turn)


## A time a check measured, for run_android.sh: one line with its soft line (SOFT_S; "-" without one) and its limit,
## then what it is, in words. run_android.sh lists it in CI's job summary, and warns when it passes its soft line.
func _took(key: String, seconds: float, limit: float, what: String) -> void:
	var soft := str(int(SOFT_S[key])) if SOFT_S.has(key) else "-"
	print("worlds: time %s %.1f s, soft line %s s, limit %d s: %s" % [key, seconds, soft, int(limit), what])


func _seconds(s: float) -> void:
	await _host.get_tree().create_timer(s).timeout


func _frames(n: int) -> void:
	for i in n:
		await _host.get_tree().process_frame


func _since(ms: int) -> float:
	return snappedf((Time.get_ticks_msec() - ms) / 1000.0, 0.1)
