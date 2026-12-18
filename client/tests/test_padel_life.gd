extends Node
## The padel club's life in the club itself (LifeCrowd, CourtPractice, LifePlan): with the feed's idle_trips on (its
## default), people walk to their scenes' places, at most six at a time; court 2's practice takes its players from the
## crowd once they stand at its door, and they play with rackets there, their own robots hidden; the viewer keeps their
## own place in sight and is never on court on their own screen; by day nobody dozes; a line says what happens, in the
## club's words; a tap on court 2 still opens the padel game. A live match takes its players at once (none of them stays
## on court 2) and gives them back. With idle_trips off the club is as before: everyone where presence puts them.
## Sharpness (ClubLife): a person's card in the club says it, bots have none; in a friendly game the AI that plays for
## someone is a little better for it (+1 % a dot), the same on both players' apps whenever they opened, and never in a
## game for coins, nor in a plain game against the computer (nobody's ghost), nor in the office. The watch camera: after a while without a touch it glides to a scene of the club's
## life, the line tells that scene, and a key ends it at once. The Marina (padel:marina, the same club by the sea) lives
## too: court 2's practice plays there, and none of the life's places is under the harbour's palms and parasols.

const PADEL_DEMO := "res://demo/padel_feed.json"
const PEOPLE := ["alice", "bob", "carol", "drew", "eli", "fay", "gil", "hana", "bot:pixel", "bot:nova"]
const LIVE := ["drew", "alice", "carol", "hana"]
const OFFICE_DEMO := "res://demo/feed.json"

var _checks := 0
var _failed := 0
var _world: PadelWorld
var _crowd: LifeCrowd
var _live0: Dictionary = {}   ## the demo's live match, as it came


func _ready() -> void:
	await _life()
	await _marina()
	print("test_padel_life: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)


## Waits until `cond` holds, up to `seconds`.
func _until(cond: Callable, seconds := 60.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


## A feed of the demo club, without its live match unless `live`, with these flags, sent now: applying it keeps the
## server's clock where it is (a snapshot's generated_at sets it).
func _snap(features: Dictionary = {}, live := false) -> Dictionary:
	var s: Dictionary = Feed.snapshot.duplicate(true)
	s["generated_at"] = Time.get_datetime_string_from_unix_time(int(Feed.now())) + "Z"
	var w: Dictionary = s["matches"]["world"]
	w.erase("live")
	if live:
		w["live"] = _live0.duplicate(true)
	var f: Dictionary = s["office"].get("features", {})
	f.merge(features, true)
	s["office"]["features"] = f
	return s


## A padel game over the test (as the club opens one), not stepped: its match as it starts.
func _game(opts: Dictionary) -> PadelGame:
	var g := PadelGame.new()
	add_child(g)
	g.set_process(false)
	g.open(opts)
	return g


func _close(g: PadelGame) -> void:
	g.queue_free()
	await get_tree().process_frame
	await get_tree().process_frame


## Sets the server's clock to `unix` (Feed.now).
func _clock(unix: float) -> void:
	Feed._server_unix += unix - Feed.now()


## A slot from now on where court 2 has the same two players or more (the viewer left out: their own screen) for two
## slots running; -1: none.
func _practice_slot() -> int:
	var p := LifePlan.new(String(Feed.office().get("id", "")), 0.0)
	var s := LifePlan.slot_at(Feed.now())
	for k in 3000:
		var a := _others_on_court(p, s + k)
		if a.size() >= 2 and a == _others_on_court(p, s + k + 1):
			return s + k
	return -1


static func _others_on_court(p: LifePlan, slot: int) -> Array:
	var out: Array = []
	for id: Variant in p.plan(PEOPLE, slot)["court"].get("ids", []):
		if String(id) != "alice":
			out.append(String(id))
	return out


func _court_on() -> bool:
	var ids: Array = _crowd.practice.players_now()
	if ids.size() < 2:
		return false
	for id: Variant in ids:
		if not _crowd.held_by(String(id), "life"):
			return false
	return true


func _walkers() -> int:
	var n := 0
	for id: String in _world.characters:
		if (_world.characters[id] as OfficeCharacter).is_walking() and not _crowd.is_held(id):
			n += 1
	return n


func _all_held_by(ids: Array, by: String, held: bool) -> bool:
	for id: Variant in ids:
		if _crowd.held_by(String(id), by) != held:
			return false
	return true


func _court_has_any(ids: Array) -> bool:
	for id: Variant in _crowd.practice.players_now():
		if ids.has(String(id)):
			return true
	return false


func _as_before() -> bool:
	return _crowd.place_of("bot:pixel") == "warmup" and _crowd.place_of("bob") == "clubhouse" \
		and _crowd.place_of("gil") == "stands"


func _life() -> void:
	_check(Feed.load_file(PADEL_DEMO) == OK, "the padel demo feed loads")
	_live0 = (Feed.snapshot["matches"]["world"]["live"] as Dictionary).duplicate(true)
	Feed.apply_snapshot(_snap())
	var slot := _practice_slot()
	_check(slot > 0, "the plan has a practice on court 2 soon")
	if slot < 0:
		return
	_clock(slot * 120.0 + 5.0)
	_world = WorldTheme.instantiate(Feed.office()) as PadelWorld
	_check(_world != null, "the padel club's world")
	if _world == null:
		return
	var ready := [false]
	_world.crowd_ready.connect(func() -> void: ready[0] = true)
	add_child(_world)
	_check(await _until(func() -> bool: return ready[0], 90.0), "the club loads with its people")
	if not ready[0]:
		return
	_crowd = _world.crowd as LifeCrowd
	_check(_crowd != null and _crowd.practice != null, "the club's crowd lives (LifeCrowd), with court 2's practice")
	if _crowd == null or _crowd.practice == null:
		return
	_check(_crowd.place_of("alice") == "front", "the viewer stands in their own place (%s)" % _crowd.place_of("alice"))
	# court 2's players come on; no more than six walk at once while everyone goes to their scenes
	var most := 0
	var t_end := Time.get_ticks_msec() + 60000
	while Time.get_ticks_msec() < t_end and not _court_on():
		most = maxi(most, _walkers())
		await get_tree().process_frame
	var players: Array = _crowd.practice.players_now()
	_check(_court_on(), "court 2's players come on: the crowd lends them to the practice (%s)" % [players])
	_check(most <= LifeCrowd.WALK_MOST, "at most %d walk at once (%d)" % [LifeCrowd.WALK_MOST, most])
	_check(not players.has("alice"), "the viewer is not on court on their own screen")
	var hidden := true
	var near := true
	for id: Variant in players:
		var c: OfficeCharacter = _world.characters.get(String(id))
		if c == null or c.visible:
			hidden = false
		if c == null or absf(c.global_position.x - 6.0) > 5.0 or absf(c.global_position.z + 13.0) > 9.5:
			near = false
	_check(hidden, "their own robots hide while they play")
	_check(near, "their name pills are over them on court 2")
	var ball := _crowd.practice.get_node_or_null("Ball") as Node3D
	_check(ball != null and await _until(func() -> bool: return ball.visible, 15.0), "the ball flies on court 2")
	# by day nobody dozes; everyone has a place
	var asleep: Array = []
	var odd: Array = []
	for id: String in PEOPLE:
		var c: OfficeCharacter = _world.characters.get(id)
		if c != null and c.asleep:
			asleep.append(id)
		if not ["front", "held", "warmup", "clubhouse", "stands"].has(_crowd.place_of(id)):
			odd.append("%s: %s" % [id, _crowd.place_of(id)])
	_check(asleep.is_empty(), "by day nobody dozes (%s)" % [asleep])
	_check(odd.is_empty(), "everyone has a place (%s)" % [odd])
	# two of three who stand show their faces (the first minute's rule), with the life on too
	var side := (_world.camera_rig as WorldCamera).side()
	var stand := 0
	var faces := 0
	for id: String in _world.characters:
		if _crowd.place_of(id) in ["warmup", "clubhouse"] and String((_crowd._spot.get(id, {}) as Dictionary).get("pose", "")) == "stand":
			stand += 1
			if absf(angle_difference(_crowd._facing(id), side)) < 0.4:
				faces += 1
	_check(faces * 2 >= stand, "most of the people on their feet show their faces (%d of %d)" % [faces, stand])
	var line := _crowd.line_now()
	_check(not line.is_empty() and not String(line.get("text", "{")).contains("{") and not String(line.get("who", "")).is_empty(),
		"a line says what happens: %s" % [line])
	_check(_world.click_of("court_2") == "padel", "a tap on court 2 still opens the padel game")
	await _sharpness()
	await _watch()
	# a live match takes its players at once, none of them stays on court 2, and gives them back
	var snap := _snap({}, true)
	var live: Dictionary = snap["matches"]["world"]["live"]
	live["at"] = Time.get_datetime_string_from_unix_time(int(Feed.now()) - 20) + "Z"
	Feed.apply_snapshot(snap)
	_check(await _until(func() -> bool: return _all_held_by(LIVE, "match", true), 10.0), "the live match takes its four players")
	_check(await _until(func() -> bool: return not _court_has_any(LIVE), 10.0), "none of them stays in court 2's practice")
	await get_tree().create_timer(1.0).timeout
	var shown: Array = []
	for id: String in LIVE:
		if (_world.characters[id] as OfficeCharacter).visible:
			shown.append(id)
	_check(shown.is_empty(), "their own robots stay hidden while they play the match (%s)" % [shown])
	Feed.apply_snapshot(_snap())
	_check(await _until(func() -> bool: return _all_held_by(LIVE, "match", false), 10.0), "the match gives them back")
	await _night()
	# idle_trips off: the club as it was
	Feed.apply_snapshot(_snap({"idle_trips": false}))
	_check(await _until(func() -> bool: return _crowd.practice.players_now().is_empty() and _all_held_by(PEOPLE, "life", false), 10.0),
		"idle_trips off: court 2's practice lets its players go")
	_check(await _until(_as_before, 60.0), "idle_trips off: everyone where presence puts them (pixel %s, bob %s, gil %s)"
		% [_crowd.place_of("bot:pixel"), _crowd.place_of("bob"), _crowd.place_of("gil")])
	_check(await _until(func() -> bool: return (_world.characters["gil"] as OfficeCharacter).asleep, 60.0),
		"idle_trips off: gil (away) dozes on the terrace again")
	_check(_crowd.line_now().is_empty(), "idle_trips off: no line of the club's life")
	_check(ClubLife.card_line("bob").is_empty() and ClubLife.ai_skill(0.8, "bob", 0, Feed.now()) == 0.8,
		"idle_trips off: no sharpness")
	_world.queue_free()
	await get_tree().process_frame
	# the office: none of it
	_check(Feed.load_file(OFFICE_DEMO) == OK, "the office's demo feed loads")
	_check(not ClubLife.lives() and ClubLife.card_line(OfficeActions.me()).is_empty()
		and ClubLife.ai_skill(0.8, OfficeActions.me(), 0, Feed.now()) == 0.8, "the office has no life, no sharpness and no help")
	var sky: Dictionary = Feed.snapshot.duplicate(true)
	sky["office"]["layout"]["ref"] = "default:skyline"
	Feed.apply_snapshot(sky)
	_check(WorldTheme.layout_ref(Feed.office()) == "default:skyline" and WorldTheme.is_office(Feed.office())
		and not ClubLife.lives(), "Skyline Office is an office: it has no life either")


## The Marina (padel:marina): the padel club's second layout, the same club (its courts, seats and paths) by the sea.
## The same life lives there: court 2's practice takes its players, and none of the life's places (its own spots and
## the talks') is under the harbour's palms and parasols, whose stems stand at least this far away.
func _marina() -> void:
	_check(Feed.load_file(PADEL_DEMO) == OK, "the padel demo feed loads for the Marina")
	var s := _snap()
	s["office"]["layout"]["ref"] = "padel:marina"
	Feed.apply_snapshot(s)
	_check(WorldTheme.layout_ref(Feed.office()) == "padel:marina" and ClubLife.lives(), "the Marina is a padel club: it lives")
	var slot := _practice_slot()
	_check(slot > 0, "the plan has a practice on court 2 soon in the Marina")
	if slot < 0:
		return
	_clock(slot * 120.0 + 5.0)
	_world = WorldTheme.instantiate(Feed.office()) as PadelWorld
	_check(_world != null, "the Marina's world")
	if _world == null:
		return
	var ready := [false]
	_world.crowd_ready.connect(func() -> void: ready[0] = true)
	add_child(_world)
	_check(await _until(func() -> bool: return ready[0], 90.0), "the Marina loads with its people")
	var port := _world.floors_root.find_child("Harbour", true, false) as Node3D
	_crowd = _world.crowd as LifeCrowd
	_check(ready[0] and port != null and _crowd != null and _crowd.practice != null,
		"the Marina's crowd lives (LifeCrowd), with court 2's practice, by the harbour")
	if ready[0] and port != null and _crowd != null and _crowd.practice != null:
		_check(await _until(_court_on, 60.0), "court 2's players come on in the Marina (%s)" % [_crowd.practice.players_now()])
		var near := true
		for id: Variant in _crowd.practice.players_now():
			var c: OfficeCharacter = _world.characters.get(String(id))
			if c == null or absf(c.global_position.x - 6.0) > 5.0 or absf(c.global_position.z + 13.0) > 9.5:
				near = false
		_check(near, "they play on the Marina's court 2")
		var stems: Array[Vector3] = []
		for n: Node in port.get_children():
			if n.name.begins_with("Palm") or n.name.begins_with("Shade"):
				stems.append((n as Node3D).global_position)
		var places: Array[Vector3] = []
		for g: String in _crowd._groups:
			for sp: Dictionary in _crowd._groups[g]:
				places.append(sp["position"] as Vector3)
		for at: String in LifeCrowd.TALK_SPOTS:
			for p: Vector3 in LifeCrowd.TALK_SPOTS[at]:
				places.append(p)
		var nearest := INF
		for p: Vector3 in places:
			for t: Vector3 in stems:
				nearest = minf(nearest, Vector2(p.x - t.x, p.z - t.z).length())
		_check(stems.size() >= 10 and places.size() >= 20 and nearest >= 1.5,
			"none of the life's %d places is under the harbour's %d palms and parasols (the nearest %.1f m away)"
			% [places.size(), stems.size(), nearest])
	_world.queue_free()
	await get_tree().process_frame


## At night a rest on a person's seat may turn into a nap there, the plan's next scene at the same seat: nobody is sent
## anywhere for it. They doze off there, as the line says; and who naps wakes up when their nap turns into a rest.
func _night() -> void:
	var p := _crowd.plan
	var from := LifePlan.slot_at(Feed.now()) + 1
	var at := -1
	var dozes := ""   # rests in the slot `at` and naps in the next one
	var wakes := ""   # naps in the slot `at` and rests in the next one
	for s in range(from, from + 3000):
		dozes = ""
		wakes = ""
		for id: String in PEOPLE:
			if id == "alice":   # the viewer keeps their own place on their screen
				continue
			var now := String(p.scene_at(id, s)["kind"])
			var next := String(p.scene_at(id, s + 1)["kind"])
			if now == "rest" and next == "nap" and dozes.is_empty():
				dozes = id
			elif now == "nap" and next == "rest" and wakes.is_empty():
				wakes = id
		if not dozes.is_empty() and not wakes.is_empty():
			at = s
			break
	_check(at > 0, "the plan has a night where a rest turns into a nap, and a nap into a rest")
	if at < 0:
		return
	_clock(at * 120.0 + 5.0)
	var seated := func(id: String) -> bool:
		return String(_crowd._life_at.get(id, "")) == "seat" and not _crowd._walking.has(id) \
			and String((_crowd._spot.get(id, {}) as Dictionary).get("pose", "")) == "sit"
	_check(await _until(func() -> bool: return _crowd._slot == at and seated.call(dozes) and seated.call(wakes), 60.0),
		"at night %s rests on their seat and %s naps on theirs" % [dozes, wakes])
	var d: OfficeCharacter = _world.characters[dozes]
	var w: OfficeCharacter = _world.characters[wakes]
	_clock((at + 1) * 120.0 + 5.0)
	_check(await _until(func() -> bool: return _crowd._slot == at + 1, 5.0), "the next slot comes")
	await get_tree().process_frame
	var nap := WorldWords.life_line("nap")
	var said_d := String(_crowd._line_for(dozes).get("text", ""))
	var said_w := String(_crowd._line_for(wakes).get("text", ""))
	_check(said_d == nap and d.asleep and seated.call(dozes),
		"%s's rest turns into a nap on the same seat: they doze off there, as the line says (%s; asleep: %s)"
		% [dozes, said_d, d.asleep])
	_check(not said_w.is_empty() and said_w != nap and not w.asleep and seated.call(wakes),
		"%s's nap turns into a rest on the same seat: they wake up, as the line says (%s; asleep: %s)"
		% [wakes, said_w, w.asleep])


## Sharpness on a card, and in a friendly game's AI.
func _sharpness() -> void:
	var line := ClubLife.card_line("bob")
	_check(line.begins_with("Sharpness ") and line.contains("today") and line.count("●") + line.count("○") == 5,
		"a person's card in the club says how sharp they are: %s" % line)
	_check(ClubLife.card_line("bot:nova").is_empty(), "bots have no sharpness")
	# the sharpest of the friends (their AI gets the most help)
	var who := "bob"
	var at := Feed.now() - 90.0
	for id: String in PEOPLE:
		if ClubLife.plan().dots(id, at) > ClubLife.plan().dots(who, at):
			who = id
	var dots := ClubLife.plan().dots(who, at)
	var skill := ClubLife.ai_skill(0.8, who, 0, at)
	_check(is_equal_approx(skill, minf(1.0, 0.8 * (1.0 + 0.01 * dots))) and skill <= 0.8 * 1.05 + 0.0001,
		"in a friendly game %s's AI is %d %% better (%d dots: skill %.3f)" % [who, dots, dots, skill])
	_check(ClubLife.ai_skill(0.8, who, 20, at) == 0.8, "never in a game for coins")
	_check(ClubLife.ai_skill(0.8, "bot:nova", 0, at) == 0.8, "a bot's AI gets no help")
	# a friendly challenge between two friends: both apps read sharpness at the challenge's own time
	var snap := _snap()
	var friendly := {"id": "m_life_friendly", "from": who, "to": "eli", "stake": 0, "state": "accepted",
		"at": Time.get_datetime_string_from_unix_time(int(at)) + "Z"}
	(snap["matches"]["challenges"] as Array).append(friendly)
	Feed.apply_snapshot(snap)
	var t := PadelGame.life_time("m_life_friendly")
	_check(t == float(int(at)), "a game reads sharpness at its challenge's time (%.0f)" % t)
	var here := [ClubLife.ai_skill(0.8, who, 0, t), ClubLife.ai_skill(0.8, "eli", 0, t)]
	# the other player's app: its own plan, opened 300 slots later
	ClubLife._plan = null
	_clock(Feed.now() + 300.0 * LifePlan.SLOT_S)
	var t2 := PadelGame.life_time("m_life_friendly")
	var there := [ClubLife.ai_skill(0.8, who, 0, t2), ClubLife.ai_skill(0.8, "eli", 0, t2)]
	_clock(Feed.now() - 300.0 * LifePlan.SLOT_S)
	_check(here == there, "both players' apps give each AI the same skill, whenever they opened (%s, %s)" % [here, there])
	# the games themselves: the challenge's game plays a sharp friend's ghost a little better; a plain game against the
	# computer (no match id, no live game) plays nobody's ghost, so its computer keeps its base skill, whatever that is
	# (a club's practice may set its own computer, PadelGame.grows)
	var vs := ""
	for id: String in PEOPLE:
		if id != "alice" and not id.begins_with("bot:") \
				and (vs.is_empty() or ClubLife.plan().dots(id, Feed.now()) > ClubLife.plan().dots(vs, Feed.now())):
			vs = id
	var helped := ClubLife.ai_skill(0.8, vs, 0, t)
	var g := _game({"mode": "cpu", "match": "m_life_friendly", "bet": 0, "vs": vs, "seed": 3})
	_check(g.counts() and helped > 0.8 and g.sim.players[1].ai == PadelSim.mk_ai(helped),
		"the friendly challenge's game plays %s's ghost a little better (skill %s)" % [vs, g.sim.players[1].ai.get("skill")])
	await _close(g)
	var now_dots := ClubLife.plan().dots(vs, Feed.now())
	g = _game({"mode": "cpu", "vs": vs, "seed": 3})
	var sharp := PadelSim.mk_ai(ClubLife.ai_skill(0.8, vs, 0, g._life_at))   # what the help would have made of it
	_check(now_dots > 0 and not g.counts() and g.ai_skill(vs, 0.8) == 0.8 and g.sim.players[1].ai != sharp,
		"a plain game against the computer keeps its base skill, though %s has %d dots (skill %s)"
		% [vs, now_dots, g.sim.players[1].ai.get("skill")])
	await _close(g)
	snap = _snap()
	snap["matches"]["challenges"] = (snap["matches"]["challenges"] as Array).filter(func(c: Variant) -> bool:
		return String((c as Dictionary).get("id", "")) != "m_life_friendly")
	Feed.apply_snapshot(snap)


## The watch camera: after a while without a touch it shows the club's scenes; a key ends it.
func _watch() -> void:
	var watch := _crowd.watch
	var rig := _world.camera_rig as WorldCamera
	_check(watch != null and rig != null, "the club has a watch camera")
	if watch == null or rig == null:
		return
	watch.idle_after = 1.0
	_check(await _until(func() -> bool: return not watch.showing.is_empty(), 10.0),
		"after a while without a touch the camera shows a scene of the club's life (%s)" % watch.showing)
	_check(not rig._want.is_empty(), "the camera glides there")
	var line := _crowd.line_now()
	_check(not line.is_empty() and String(line.get("who", "")) == _crowd.watched,
		"the line tells the scene it shows (%s: %s)" % [_crowd.watched, line])
	var key := InputEventKey.new()
	key.keycode = KEY_SHIFT
	key.pressed = true
	get_viewport().push_input(key)
	key = key.duplicate()
	key.pressed = false
	get_viewport().push_input(key)
	await get_tree().process_frame
	_check(watch.showing.is_empty() and rig._want.is_empty() and _crowd.watched.is_empty(), "a key ends it at once")
	watch.idle_after = LifeWatch.IDLE_AFTER
