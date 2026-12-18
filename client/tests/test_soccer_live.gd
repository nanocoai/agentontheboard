extends Node
## Checks the live match on the soccer club's own pitch (docs/soccer-match.md, "Live in the club"; SoccerLive). The plan
## made in pieces is the plan made at once, and can be read before all of it is made. The ways on to the pitch and off it
## (PitchWay) cross its rail once, high enough, and go through no goal and no dugout. A match that starts while the club
## is open: everyone cheers in that frame; its players leave the crowd and run on from where they stand (SoccerRunOn)
## before all of it is planned, with no jump, and from then on they are where the plan has them at the server's clock,
## also when it jumps; their name pills, a press on them and Follow go with them; who watches cheers at a goal; the
## referee's whistles are heard at the kickoffs, at half time and at the end, none that the clock jumped past. The watch
## takes the match over as it is and gives it back, and another match watched meanwhile never shows two. At the end, when
## another match starts, when the feed loses it, when a player leaves the club: nobody is lost and nothing stays on the
## pitch. The club opened during a match looks at its pitch, and the players come in there. No work while the pitch is
## not to be seen, and none once the app quits.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_soccer_live.tscn      (TEST_VERBOSE=1 prints every check)

const SOCCER_DEMO := "res://demo/soccer.json"

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var world: SoccerWorld
var live: SoccerLive
var _frame_at := 0.0   ## when the last frame was worked out (s): a busy computer's frames are long
var _sounds: Array = []   ## what was heard (Sfx.played): [name, the club's match time then]


func _process(_delta: float) -> void:
	_frame_at = Time.get_ticks_msec() / 1000.0   # SoccerLive has had its turn (process_priority)


func _ready() -> void:
	_check(Feed.load_file(SOCCER_DEMO) == OK, "the soccer demo feed loads")
	_life_off()
	var sound := Sfx.on
	Sfx.on = true   # (the engine's dummy driver: nothing is heard)
	Sfx.played.connect(func(n: String) -> void: _sounds.append([n, live._t if live != null and live.tl != null else NAN]))
	_plan_in_pieces()
	if await _open_club():
		_ways()
		_in_time()
		await _starts()
		await _quits()
		await _people()
		await _goal()
		await _watched()
		await _another_one_watched()
		await _out_of_sight()
		await _leaves()
		await _next_one()
		await _whistles()
		await _ends()
		await _again_at_once()
		await _on_a_phone()
		await _lost()
		await _half_planned()
		await _early_goal()
		await _left_during_it()
	else:
		world.queue_free()
		await _frames(3)
	await _opened_during_it()
	Sfx.on = sound
	print("test_soccer_live: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	AppQuit.quit(get_tree(), 1 if _failed > 0 else 0)


## The club's life off (the feed's idle_trips false): everyone where presence puts them, as these checks expect
## (test_soccer_life has the life, with a match and the watch).
static func _life_off() -> void:
	var s: Dictionary = Feed.snapshot.duplicate(true)
	var f: Dictionary = s["office"].get("features", {})
	f["idle_trips"] = false
	s["office"]["features"] = f
	Feed.apply_snapshot(s)


func _check(ok: bool, what: String) -> bool:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)
	return ok


func _until(cond: Callable, seconds := 30.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


# --- the feed's match -----------------------------------------------------------------------------------------------

## A live match of the club's people and bots that started `at` seconds ago.
func _match(id: String, at: float, seed_value := 7, size := 4) -> Dictionary:
	var m := SoccerWatch.stand_in_match({"size": size, "seed": seed_value, "live": true, "at": at})
	m["id"] = id
	return m


func _feed_live(m: Dictionary) -> void:
	var matches: Dictionary = (Feed.snapshot["matches"] as Dictionary).duplicate(true)
	if m.is_empty():
		matches["world"].erase("live")
	else:
		matches["world"]["live"] = m
	Feed.apply_update({"replace": {"matches": matches}})


## The server's clock `seconds` on: a whole snapshot with a later time (whole seconds, as a server sends it).
func _later(seconds: float) -> void:
	var snap := Feed.snapshot.duplicate()
	snap["generated_at"] = Time.get_datetime_string_from_unix_time(int(ceilf(Feed.now() + seconds))) + "Z"
	Feed.apply_snapshot(snap)


func _clock() -> float:
	return Feed.now() - live.tl.starts_at


## The match views on the pitch that are to be seen.
func _views() -> Array:
	return world.pitch.get_children().filter(func(n: Node) -> bool:
		return n is SoccerMatchView and (n as Node3D).visible and not n.is_queued_for_deletion())


## The ids of the players who are in the club.
func _players() -> Array:
	return live.plan.players.map(func(p: SoccerPlan.PlayerPlan) -> String: return p.id).filter(
		func(id: String) -> bool: return world.characters.has(id))


func _person(id: String) -> OfficeCharacter:
	return world.characters.get(id)


func _pill(id: String) -> bool:
	return world.pills._pills.has(id)


## Whether a name pill says that its person is away: dimmed, with 💤.
func _sleepy(id: String) -> bool:
	var p: Dictionary = world.pills._pills[id]
	return (p["root"] as Control).modulate.a < 0.9 and (p["emoji"] as Label).visible


## Every player's character is the match's: held, out of sight, still, and where the pitch shows them.
func _all_there() -> String:
	for id: String in _players():
		var c := _person(id)
		var r: SoccerMatchView.Rig = live.view.rigs[live.plan.index_of(id)]
		if world.crowd.place_of(id) != "held" or not c.visible or c.model.visible or c.can_process():
			return "%s is not held (%s)" % [id, world.crowd.place_of(id)]
		if c.global_position.distance_to(r.root.global_position) > 0.001:
			return "%s is %.2f m from their player" % [id, c.global_position.distance_to(r.root.global_position)]
		if not _pill(id):
			return "%s has no name pill" % id
	return ""


## Everyone is back in the crowd, to be seen and moving, with their name pill, and nothing is on the pitch.
func _all_back() -> String:
	if world.pitch.get_children().any(func(n: Node) -> bool: return n is SoccerMatchView and not n.is_queued_for_deletion()):
		return "a match view is still on the pitch"
	for id: String in world.characters:
		var c := _person(id)
		if world.crowd.is_held(id) or not c.visible or not c.model.visible or not c.can_process() or not _pill(id):
			return "%s is not back (%s)" % [id, world.crowd.place_of(id)]
	return ""


# --- the plan in pieces ---------------------------------------------------------------------------------------------

func _plan_in_pieces() -> void:
	var tl := SoccerWatch.read(_match("wm_pieces", 0.0, 3, 5))
	var whole := SoccerPlan.new()
	whole.build(tl)
	var bits := SoccerPlan.new()
	bits.begin(tl)
	var n := 1
	var first := 1.0   # the share of the run that has the match's first READY seconds
	var off := 0.0
	while not bits.work(0.2):
		n += 1
		if first == 1.0 and bits.made_to >= SoccerLive.READY:
			first = float(bits._step) / bits._steps
		if bits.made_to < bits.t0:
			continue
		for t: float in [bits.made_to, lerpf(bits.t0, bits.made_to, fposmod(n * 0.618, 1.0))]:
			off = maxf(off, bits.ball(t).distance_to(whole.ball(t)))
			for i in whole.players.size():
				off = maxf(off, bits.pos(i, t).distance_to(whole.pos(i, t)))
	var same := whole.made and bits.made and n > 20 and whole.legs.size() == bits.legs.size() \
		and whole.acts.size() == bits.acts.size() and whole.touches == bits.touches
	for i in whole.players.size():
		same = same and whole.players[i].xs == bits.players[i].xs and whole.players[i].ys == bits.players[i].ys
	_check(same, "the plan made in %d pieces is the plan made at once" % n)
	_check(off < 0.0001 and first < 0.2, "as far as it is made, everything is where it stays (%.5f m off); a match's first %d s are %d %% of the work" % [off, int(SoccerLive.READY), roundi(first * 100.0)])
	# a place that is not made yet is made when it is asked for: a player's, and the ball's on a dribble
	var t := 60.0
	for lg in whole.legs:
		if lg.kind == "carry" and lg.t0 > t:
			t = lerpf(lg.t0, lg.t1, 0.5)
			break
	for who: int in [3, -1]:
		var asked := SoccerPlan.new()
		asked.begin(tl)
		asked.work(0.0)
		var by := asked.pos(who, t).distance_to(whole.pos(who, t)) if who >= 0 else asked.ball(t).distance_to(whole.ball(t))
		_check(by < 0.0001 and asked.made_to >= t and not asked.made, "asked for %s at %.0f s, the plan is made up to there (%.0f s; %.5f m off)" % ["a player" if who >= 0 else "the ball", t, asked.made_to, by])


# --- the ways over the rail -----------------------------------------------------------------------------------------

## Every place in the club where somebody may stand, to and from places all over the pitch.
func _ways() -> void:
	var outside: Array[Vector3] = []
	for g: String in ["stands", "warmup", "clubhouse"]:
		for s in world.seats_in(g):
			outside.append(s["position"])
	for k in 12:
		outside.append(world.crowd.standing_spot(k * 5)["position"])
	for x in range(-14, 15, 4):
		outside.append(Vector3(x, 0.0, -13.9))   # on their way along the walkway
	for p: Vector3 in world.front_places().values():
		outside.append(p)   # the viewer's own
	var grass: Array[Vector3] = [Vector3.ZERO, Vector3(14.2, 0, 0), Vector3(-14.2, 0, 0.5), Vector3(8, 0, -8), Vector3(-9, 0, 7), Vector3(12, 0, 9)]
	var bad := ""
	var low := INF
	var longest := 0.0
	for from in outside:
		for to in grass:
			for way: PackedVector3Array in [PackedVector3Array([from]) + world.route(from, to), PackedVector3Array([to]) + world.route(to, from)]:
				var said := _way_wrong(way)
				if not said.is_empty() and bad.is_empty():
					bad = "%s to %s: %s" % [way[0], way[-1], said]
				low = minf(low, _over_rail(way))
				longest = maxf(longest, PitchWay.length(way) - from.distance_to(to))
	_check(bad.is_empty() and outside.size() > 60, "the ways on to the pitch and off it, from %d places: over the rail once, and through nothing (%s)" % [outside.size(), bad])
	var places: Array = world.front_places().values()
	for ends: Array in [[places[0], places[1]], [places[1], places[0]]]:
		var way := PackedVector3Array([ends[0]]) + world.route(ends[0], ends[1])
		var said := _way_wrong(way)
		for i in range(1, way.size()):
			for k in 11:
				var p := way[i - 1].lerp(way[i], k / 10.0)
				if absf(p.x) < 15.0 and absf(p.z) < 10.0:
					said = "over it at %s" % p
		low = minf(low, _over_rail(way))
		_check(said.is_empty(), "the viewer's own way from %s to %s goes round the field (%s)" % [way[0], way[-1], said])
	_check(low > 0.95, "their hops clear the rail's top bar (the lowest %.2f m)" % low)


## What is wrong with a way: it crosses the rail more often than it has to (never from beside the pitch, where the viewer
## stands in the broadcast view), or goes through a goal, a dugout or the tunnel ("": nothing).
func _way_wrong(way: PackedVector3Array) -> String:
	var crossed := 0
	for i in range(1, way.size()):
		if PitchWay.inside(way[i - 1]) != PitchWay.inside(way[i]):
			crossed += 1
		for k in 11:
			var p := way[i - 1].lerp(way[i], k / 10.0)
			if absf(p.x) > 14.95 and absf(p.x) < 16.05 and absf(p.z) < 1.5:
				return "through a goal at %s" % p
			if absf(p.x) > 3.1 and absf(p.x) < 6.9 and p.z > -13.5 and p.z < -11.9:
				return "through a dugout at %s" % p
			if absf(p.x) < 1.35 and p.z > -13.0 and p.z < -11.9:
				return "through the tunnel at %s" % p
	return "" if crossed == int(PitchWay.inside(way[0]) != PitchWay.inside(way[-1])) else "it crosses the rail %d times" % crossed


## The least height a way has where it crosses the rail.
func _over_rail(way: PackedVector3Array) -> float:
	var low := INF
	for i in range(1, way.size()):
		for k in 41:
			var p := way[i - 1].lerp(way[i], k / 40.0)
			if absf(maxf(absf(p.x) - PitchWay.RAIL.x, absf(p.z) - PitchWay.RAIL.y)) < 0.03:
				low = minf(low, p.y)
	return low


## A match with a goal in its first seconds (at 4.5; the scorer has shot at 4).
func _early_match() -> Dictionary:
	var m := _match("wm_early", 0.0, 7)
	var by := String(m["home"]["players"][1]["id"])
	var to := String(m["home"]["players"][3]["id"])
	var them := String(m["away"]["players"][3]["id"])
	var them2 := String(m["away"]["players"][2]["id"])
	m["timeline"] = [
		{"t": 0.0, "minute": 0, "kind": "kickoff", "side": "home", "by": by, "to": to, "at": [0.5, 0.5], "end": [0.45, 0.4]},
		{"t": 1.6, "minute": 0, "kind": "pass", "side": "home", "by": to, "to": by, "at": [0.45, 0.4], "end": [0.7, 0.5]},
		{"t": 3.6, "minute": 1, "kind": "shot", "side": "home", "by": by, "at": [0.7, 0.5], "end": [1.0, 0.47], "result": "goal"},
		{"t": 4.5, "minute": 2, "kind": "goal", "side": "home", "by": by, "assist": to, "at": [1.0, 0.47], "score": [1, 0]},
		{"t": 10.5, "minute": 8, "kind": "kickoff", "side": "away", "by": them, "to": them2, "at": [0.5, 0.5], "end": [0.55, 0.4]},
		{"t": 12.1, "minute": 9, "kind": "pass", "side": "away", "by": them2, "to": them, "at": [0.55, 0.4], "end": [0.4, 0.5]},
		{"t": 60.0, "minute": 90, "kind": "end", "score": [1, 0]}]
	m["duration"] = 60.0
	return m


## Whether its scorer may run on to the pitch: from beside it they are there in time, and bring the ball; from the far
## end of the stands they would come after their own goal.
func _in_time() -> void:
	var plan := SoccerPlan.new()
	plan.build(SoccerTimeline.from_dict(_early_match()), world.area)
	var scorer := plan.index_of(plan.tl.goals()[0].by)
	var seats: Array = world.seats_in("stands").map(func(s: Dictionary) -> Vector3: return s["position"])
	seats.sort_custom(func(a: Vector3, b: Vector3) -> bool: return a.length() > b.length())
	for from: Array in [[world.to_world(Vector3(6.0, 0.0, 12.6)), true], [seats[0], false]]:
		var run_on := SoccerRunOn.new(plan)
		run_on.send(scorer, world.ways_on(from[0]), 0.5)
		var runs := run_on.settle(0.5)
		_check(runs == from[1] and (not runs or (run_on.bringer == scorer and run_on.ball_t < 4.5)),
			"a goal at 4.5 s: its scorer, there at %.1f s, %s" % [(run_on.ways[scorer] as SoccerRunOn.Way).t1, "runs on with the ball" if from[1] else "does not run on"])


# --- the club, and a match that starts in it ------------------------------------------------------------------------

func _open_club() -> bool:
	world = WorldTheme.instantiate(Feed.office()) as SoccerWorld
	add_child(world)
	if not _check(await _until(func() -> bool: return world.is_crowd_ready(), 90.0), "the club opens"):
		return false
	live = world.live_match
	await _until(func() -> bool: return world.characters.values().all(func(c: OfficeCharacter) -> bool: return not c.dropping()), 10.0)
	return _check(live.tl == null and not live.is_processing() and _all_back() == "", "without a match: an empty pitch, and no work (%s)" % _all_back())


func _starts() -> void:
	var rig := world.camera_rig as WorldCamera
	var views := {}   # the views while the match is being made
	var stood := {}
	_sounds.clear()
	_feed_live(_match("wm_one", 0.0))
	var cheers := world.characters.values().filter(func(c: OfficeCharacter) -> bool: return c.act == "cheer").size()
	_check(cheers == world.characters.size(), "a match starts: everyone in the club cheers in that frame (%d of %d)" % [cheers, world.characters.size()])
	var frames := 0
	while not live.on and frames < 2000:
		for id: String in world.characters:
			stood[id] = _person(id).global_position
		views[rig.view_id] = true
		await get_tree().process_frame
		frames += 1
	if not _check(live.on and frames > 3, "it is made in %d frames, the club goes on meanwhile" % frames):
		return
	_check(not live.plan.made and live.plan.made_to > live._t + 10.0, "and on the pitch before all of it is planned (up to %.0f s of %.0f)" % [live.plan.made_to, live.plan.t1])
	_check(_views().size() == 1 and live.view.rigs.size() == 8, "its 8 players and the ball are on the pitch, once (%d)" % _views().size())
	var ro := live.view.run_on
	if not _check(ro != null and ro.ways.size() == _players().size() and _players().size() >= 6,
			"the %d who are in the club run on" % _players().size()):
		return
	var there := _all_there()
	_check(there == "", "they have left the crowd, and their characters go with their players, out of sight (%s)" % there)
	var at_place := _players().all(func(id: String) -> bool:
		return live.view.rigs[live.plan.index_of(id)].root.global_position.distance_to(stood[id]) < 0.6)
	_check(at_place, "each from where they stood")
	_run_on(ro)
	var last := {}
	var jump := 0.0
	var who := ""
	var t := live._t
	while live.view.run_on != null:
		await get_tree().process_frame
		var dt := maxf(live._t - t, 0.001)
		t = live._t
		for r in live.view.rigs:
			var p := r.root.position
			if last.has(r.i):
				var by: float = (p - (last[r.i] as Vector3)).length() - 11.0 * dt
				if by > jump:
					jump = by
					who = live.plan.players[r.i].id
			last[r.i] = p
	_check(jump < 0.1, "nobody jumps on their way (%.2f m too far in a frame, %s)" % [jump, who])
	var heard := _whistled()
	_check(heard.size() == 1 and heard[0][0] == "sc_whistle" and float(heard[0][1]) >= ro.ball_t - 0.001 and float(heard[0][1]) < ro.ball_t + 0.25,
		"the referee's whistle as its ball comes into play after the run-on (%s; its ball at %.2f)" % [heard, ro.ball_t])
	await _frames(5)
	_at_the_clock("on the pitch")
	_check(await _until(func() -> bool: return live.plan.made, 30.0), "the rest of it is planned while it plays")
	_check(views.keys() == ["default"] and rig.view_id == "broadcast" and rig.next_view() == "default", "the camera goes with them, from the overview to the broadcast view (%s), and the view button back" % [views.keys()])


## Once the app quits, the match does nothing more in a frame (SoccerLive._process, AppQuit.quitting): its clock stands
## and nothing more of it is planned or made. A test's own way back: it goes on as before.
func _quits() -> void:
	var t := live._t
	var made_to := live.plan.made_to
	AppQuit.quitting = true
	await _frames(3)
	var stood := live._t == t and live.plan.made_to == made_to
	AppQuit.quitting = false
	_check(stood, "an app that quits: the club's match does nothing more in a frame (its clock %.2f -> %.2f s)" % [t, live._t])
	_check(await _until(func() -> bool: return live._t > t, 5.0), "and goes on when the app goes on")


## The run-on, worked out ahead: everyone's way, and the ball's.
func _run_on(ro: SoccerRunOn) -> void:
	var plan := live.plan
	var fast := 0.0
	var off := 0.0
	var low := INF
	var longest := 0.0
	for i: int in ro.ways:
		var w: SoccerRunOn.Way = ro.ways[i]
		longest = maxf(longest, w.t1 - w.t0)
		var p := ro.place(i, w.t0)
		for k in range(1, int((w.t1 - w.t0) * 120.0) + 1):
			var t := w.t0 + k / 120.0
			var q := ro.place(i, t)
			fast = maxf(fast, Vector2(q.x - p.x, q.z - p.z).length() * 120.0)
			if PitchWay.inside(p) != PitchWay.inside(q):
				low = minf(low, minf(p.y, q.y))
			p = q
		var planned := plan.pos(i, w.t1)
		off = maxf(off, ro.place(i, w.t1).distance_to(Vector3(planned.x, 0.0, planned.y)))
	_check(fast < SoccerRunOn.SPEED + 0.4 and longest < 6.5, "they run, %.1f m/s at most, and are there within %.1f s" % [fast, longest])
	_check(low > 0.95 and off < 0.01, "over the rail (%.2f m up) and into the plan's places (%.3f m off)" % [low, off])
	# the ball: with its bringer, then the plan's, without a jump of its own
	var leap := 0.0
	var was := Vector3.INF
	for k in int((ro.until + 1.0 - live._t) * 60.0):
		var t := live._t + k / 60.0
		var b := ro.ball(t, plan.ball(t))
		if ro.ball_here(t):
			if was != Vector3.INF:
				leap = maxf(leap, b.distance_to(was) - (plan.ball(t).distance_to(plan.ball(t - 1.0 / 60.0)) if t > ro.ball_t else 0.0))
			was = b
	_check(ro.bringer >= 0 and ro.ball_here(ro.ball_t) and not ro.on_way(ro.bringer, ro.ball_t) and ro.carrier(ro.ball_t - 0.01, -1) == ro.bringer,
		"the ball comes with one of them (from %.1f s on it is the plan's)" % ro.ball_t)
	_check(leap < 0.3 and ro.ball(ro.ball_t - 0.0001, Vector3.ZERO).distance_to(plan.ball(ro.ball_t)) < 0.01,
		"at their feet, and is where the plan has it when they play it (%.2f m in a frame at most)" % leap)
	var early := plan.acts.filter(func(a: SoccerPlan.Act) -> bool: return a.t < ro.ball_t - 0.6 and a.t > 0.0)
	_check(early.all(func(a: SoccerPlan.Act) -> bool: return ro.plays(a) == SoccerRunOn.FREE.has(a.kind)) and ro.plays(_act("cheer", 0.0)),
		"until then nobody kicks or saves a ball that is not here; a goal is cheered all the same (%d acts)" % early.size())


func _act(kind: String, t: float) -> SoccerPlan.Act:
	var a := SoccerPlan.Act.new()
	a.kind = kind
	a.t = t
	return a


## Everyone is where the plan has them at the server's clock, as of the last frame.
func _at_the_clock(what: String) -> void:
	var t := live._t
	var late := _clock() - (Time.get_ticks_msec() / 1000.0 - _frame_at) - t
	var off := 0.0
	for r in live.view.rigs:
		var p := live.plan.pos(r.i, t)
		off = maxf(off, r.root.position.distance_to(Vector3(p.x, 0.0, p.y)))
	_check(absf(late) < 0.3 and off < 0.01, "%s: everyone where the plan has them at the server's clock (%.2f s and %.2f m off)" % [what, late, off])
	_check(live.view.ball.position.distance_to(live.plan.ball(t)) < 0.01, "%s: and the ball" % what)
	var there := _all_there()
	_check(there == "" and _views().size() == 1, "%s: everyone held, one match (%s)" % [what, there])


## A press on a player and their name pill: as anywhere in the club.
func _people() -> void:
	var people := _players().filter(func(who: String) -> bool: return not who.begins_with("bot:"))   # a bot has no card
	var id := String(people[0])
	var picked: Array[String] = []
	var on_pick := func(who: String) -> void: picked.append(who)
	world.person_picked.connect(on_pick)
	world.pills.pill_clicked.emit(id)
	_check(picked == [id] and world.camera_rig.following == _person(id), "a press on a player's name pill: their card, and the camera follows them")
	await _frames(40)
	world.camera_rig.follow(null)
	var on_screen := func(who: String) -> Vector2: return world.camera_rig.camera.unproject_position(_person(who).global_position + Vector3(0, 0.8, 0))
	var room := func(who: String) -> float: return world.characters.keys().filter(func(o: String) -> bool: return o != who).map(
		func(o: String) -> float: return on_screen.call(o).distance_to(on_screen.call(who))).min()
	people.sort_custom(func(a: String, b: String) -> bool: return room.call(a) > room.call(b))   # nobody else is under the finger
	world._on_picked(on_screen.call(people[0]))
	_check(picked.size() == 2 and picked[-1] == people[0] and world.camera_rig.following == _person(people[0]), "and so does a press on a player (%s)" % [picked])
	world.person_picked.disconnect(on_pick)
	world.camera_rig.follow(null)
	var watching := world.characters.keys().filter(func(who: String) -> bool: return not _players().has(who))
	_check(watching.size() >= 1 and watching.all(func(who: String) -> bool: return _person(who).model.visible and _person(who).can_process()),
		"the others stay in the crowd (%s)" % [watching])


## The goal of this match that falls next: the clock is `before` seconds (and up to one more) short of it, the crowd idle.
func _up_to_a_goal(before := 1.5) -> SoccerTimeline.Moment:
	var goals := live.tl.goals().filter(func(m: SoccerTimeline.Moment) -> bool: return m.t > _clock() + before + 1.0 + SoccerLive.JUMP)
	if not _check(not goals.is_empty(), "the match has a goal to come"):
		return null
	var m: SoccerTimeline.Moment = goals[0]
	_later(m.t - _clock() - before - 1.0)
	await _frames(2)
	for id: String in world.characters:
		_person(id).stop_act()
	return m


## Where the middle of that goal's crossbar is on the screen.
func _bar_on_screen(m: SoccerTimeline.Moment) -> Vector2:
	var g := live.plan.goal_of(m.side, m.t)
	return world.camera_rig.camera.unproject_position(live.view.to_global(Vector3(g.x, live.plan.goal_h, g.y)))


func _plain(text: String) -> String:
	for mark: String in [WorldWords.FSI, WorldWords.PDI, WorldWords.LRM]:
		text = text.replace(mark, "")
	return text


## A goal, in the very frame in which the ball is in: "GOAL!" over that goal with the scorer and the score, whoever is
## awake in the stand jumps, who dozes sleeps on and says nothing for a while, and the crowd is heard; and then the arms of
## the whole side are up.
func _goal() -> void:
	var here: Dictionary = Feed.snapshot["presence"]
	var watching: Array = world.characters.keys().filter(func(who: String) -> bool: return not _players().has(who))
	if not _check(watching.size() >= 2, "some watch (%s)" % [watching]):
		return
	# one of them dozes in the stand, the others are awake
	var dozes := String(watching[0])
	var gone := here.duplicate(true)
	for id: String in watching:
		gone[id] = {"state": "offline" if id == dozes else "around"}
	Feed.apply_update({"replace": {"presence": gone}})
	_check(await _until(func() -> bool: return _person(dozes).asleep, 20.0), "%s is away and dozes in the stand" % dozes)
	var rig := world.camera_rig as WorldCamera
	var looked := rig.view_id
	rig.view("broadcast")
	await _frames(90)
	var m := await _up_to_a_goal(3.0)
	if m == null:
		return
	var sound := Sfx.on
	Sfx.on = true
	Sfx.play("open")
	var voice := Sfx._next
	world.crowd._zzz_in[dozes] = 60.0
	_person(dozes).say("Zzz…", 9.0)
	var before := _clock()
	await _until(func() -> bool:
		before = minf(before, live._t)
		return live._t >= m.t or not live.word.now().is_empty(), 8.0)
	var late := live._t - m.t
	var n := live.word.now()
	if _check(late >= 0.0 and not n.is_empty(), "\"GOAL!\" is there in the frame in which the ball is in (%.3f s after its time), not before" % late):
		var by := live.tl.player(m.by)
		var sc := live.tl.score_at(m.t)
		_check([n.word, _plain(n.line)] == ["GOAL!", "%s  %d – %d" % ["You" if by.id == OfficeActions.me() else by.name.get_slice(" ", 0), sc[0], sc[1]]]
			and n.colour == live.tl.teams[m.side].colour, "with the scorer, the new score and the side's colour (%s)" % _plain(n.line))
		var bar := _bar_on_screen(m)
		var r: Rect2 = n.rect
		_check(r.end.y < bar.y and bar.y - r.end.y < 60.0 and bar.x > r.position.x and bar.x < r.end.x, "over that goal, its foot over the crossbar (%s, the crossbar at %s)" % [r, bar])
		_check(world.hud_boxes().all(func(b: Rect2) -> bool: return not b.intersects(r)), "and clear of the cards and the buttons")
		_word_lets_see(m)
		_word_keeps_names(m)
	var awake := watching.filter(func(id: String) -> bool: return id != dozes)
	_check(awake.all(func(id: String) -> bool: return _person(id).act == "jump"), "who watches jumps, in that frame (%s)" % [awake])
	_check(_person(dozes).act.is_empty() and _person(dozes).asleep, "who dozes sleeps on")
	_check(Sfx._next == (voice + 1) % Sfx._players.size() and Sfx._players[voice].stream == Sfx._stream("sc_cheer"), "the crowd is heard")
	Sfx.on = sound
	var hops := {}
	await _until(func() -> bool:
		for r in live.view.rigs:
			hops[r.i] = maxf(float(hops.get(r.i, 0.0)), r.tilt.position.y)
		return live._t > m.t + 0.5, 5.0)
	var down := PackedStringArray()
	var away := PackedStringArray()
	for r in live.view.rigs:
		if live.plan.players[r.i].team == m.side and r.tree != null:
			if live.plan.players[r.i].id != m.by and live.plan.vel(r.i, m.t).length() < 0.5 and live.plan.vel(r.i, m.t + 0.5).length() < 0.5 \
					and (float(hops[r.i]) < 0.2 or cos(r.yaw) < 0.3):
				away.append("%s: %.2f m, %.1f" % [live.plan.players[r.i].id, hops[r.i], cos(r.yaw)])
			for arm: Array in [["armS", "hand"], ["cardS", "cards"]]:
				var up := _bone_y(r.c, arm[1]) - _bone_y(r.c, arm[0])
				if up < 0.1:   # (an arm is 0.24 m long)
					down.append("%s's %s: %.2f" % [live.plan.players[r.i].id, arm[1], up])
	_check(down.is_empty(), "0.5 s after it both arms of the whole side are up, the keeper's and the scorer's too (%s)" % [down])
	_check(away.is_empty(), "who stood has jumped, their face half to the near side, where the cameras are (%s)" % [away])
	_check(not world.float_text._items.any(func(it: Dictionary) -> bool: return it["follow"] == _person(dozes)), "the \"Zzz…\" over who dozes is gone")
	world.crowd._zzz_in[dozes] = 0.5
	SoccerLive.cheer(world, live._claimed.keys(), true)
	_check(float(world.crowd._zzz_in[dozes]) >= SoccerLive.QUIET, "and the next one waits %.0f s at least" % SoccerLive.QUIET)
	await _until(func() -> bool: return live.word.now().is_empty(), 5.0)
	_check(live._t - m.t > 1.2 and live._t - m.t < 2.4 and not live.word.visible, "\"GOAL!\" is gone after %.1f s" % (live._t - m.t))
	_at_the_clock("after a jump of the clock")
	# a tab that slept: the clock is far past a goal at once
	m = await _up_to_a_goal(3.0)
	if m != null:
		_later(m.t - _clock() + 4.0)
		await _frames(1)
		_check(live._t > m.t + 3.0 and live.word.now().is_empty() and not awake.any(func(id: String) -> bool: return _person(id).act == "jump"),
			"a goal that fell while nobody looked (%.1f s ago): no \"GOAL!\", nobody jumps" % (live._t - m.t))
	Feed.apply_update({"replace": {"presence": here}})
	rig.view(looked)


## "GOAL!" right after the goal `m`, wherever a card may be: the ball in the net and the scorer, now and while it is there,
## are to be seen beside it.
func _word_lets_see(m: SoccerTimeline.Moment) -> void:
	var cam := world.camera_rig.camera
	var by := live.plan.index_of(m.by)
	var there := live.word.keep_off
	var bad := PackedStringArray()
	for card: bool in [false, true]:
		var bar := _bar_on_screen(m)
		live.word.keep_off = func() -> Array[Rect2]: return [Rect2(bar - Vector2(150, 400), Vector2(300, 392))] if card else []
		live.word.say(live.tl, m, live.view.to_global(GoalWord.over(live.plan, m)), GoalWord.sights(live.plan, m, live.view))
		var r: Rect2 = live.word.now().rect
		for k in 4:
			var t := m.t + k * 0.5
			var p := live.plan.pos(by, t)
			for c: Array in [["the scorer", Vector3(p.x, 0.9, p.y)], ["the ball", live.plan.ball(m.t)]]:
				if r.has_point(cam.unproject_position(live.view.to_global(c[1]))):
					bad.append("%s %.1f s after it%s" % [c[0], t - m.t, ", a card over the goal" if card else ""])
	live.word.keep_off = there
	live.word.say(live.tl, m, live.view.to_global(GoalWord.over(live.plan, m)), GoalWord.sights(live.plan, m, live.view))
	_check(bad.is_empty(), "the ball in the net and the scorer are in sight beside it (%s)" % ", ".join(bad))


## "GOAL!" keeps the scorer's name and the viewer's whole: the club tells it where their pills are (SportWorld.name_boxes).
func _word_keeps_names(m: SoccerTimeline.Moment) -> void:
	var me := OfficeActions.me()
	var ids := PackedStringArray([m.by] if me.is_empty() or me == m.by else [m.by, me])
	var shown := world.pills.shown_rects()
	var want: Array[Rect2] = []
	for id in ids:
		if shown.has(id):
			want.append(shown[id])
	var r: Rect2 = live.word.now().rect
	_check(shown.has(m.by) and live.word.names.is_valid() and live.word.names.call(ids) == want
		and want.all(func(b: Rect2) -> bool: return not b.intersects(r)),
		"and clear of the scorer's name and the viewer's (%s; the names at %s)" % [r, want])


func _bone_y(c: OfficeCharacter, bone: String) -> float:
	return c.skeleton.get_bone_global_pose(c.skeleton.find_bone(bone)).origin.y


# --- the watch ------------------------------------------------------------------------------------------------------

func _open_watch(opts := {}) -> SoccerWatch:
	var w := SoccerWatch.open_over(self, world, null, opts)
	await _until(func() -> bool: return w._built, 10.0)
	await _frames(2)
	return w


func _close_watch(w: SoccerWatch) -> void:
	w.close()
	await _until(func() -> bool: return get_node_or_null("SoccerLayer") == null, 5.0)
	await _frames(2)


func _watched() -> void:
	var view := live.view
	var plan := live.plan
	var w := SoccerWatch.open_over(self, world, null, {})
	_check(w._built and w.view == view and w.plan == plan and w.tl == live.tl and w.live and _views() == [view],
		"the watch takes the match over as it is, at once: nothing is built again, and there is one")
	await _frames(3)
	_check(w._held.size() == _players().size() and _players().all(func(id: String) -> bool: return world.crowd.is_held(id) and not _person(id).visible),
		"with its players (%d)" % w._held.size())
	var tag: Dictionary = w.tags.drawn[0] if not w.tags.drawn.is_empty() else {}
	var id := plan.players[int(tag.i)].id if not tag.is_empty() else ""
	var want: Array[Rect2] = []
	for t: Dictionary in w.tags.drawn:
		if not tag.is_empty() and int(t.i) == int(tag.i):
			want.append(t.rect)
	_check(not want.is_empty() and w.word.names.call(PackedStringArray([id])) == want and w.word.names.call(PackedStringArray(["nobody"])).is_empty(),
		"its \"GOAL!\" knows where its players' names are (%s)" % id)
	await _close_watch(w)
	_check(live.view == view and is_instance_valid(view) and live.watch == null, "it closes: the same match goes on in the club")
	_at_the_clock("after the watch")


## Another match is watched while this one is on (the demo's last match again): only that one is to be seen meanwhile.
func _another_one_watched() -> void:
	var view := live.view
	var w := SoccerWatch.open_over(self, world, null, {"id": String(WorldFeed.last_match().get("id", ""))})
	_check(not w._built, "another match, not on the pitch yet: it is built after a word about it")
	await _until(func() -> bool: return w._built, 10.0)
	await _frames(2)
	_check(not w.missing and w.view != view and not w.live and _views() == [w.view], "another match watched again meanwhile: only that one is on the pitch (%d)" % _views().size())
	await _close_watch(w)
	await _frames(2)
	_check(live.view == view and _views() == [view], "it closes: the live match is back")
	_at_the_clock("after the other match")


# --- nobody sees the pitch ------------------------------------------------------------------------------------------

func _out_of_sight() -> void:
	_check(live.seen() and live.view.visible, "the pitch is in view")
	get_viewport().disable_3d = true
	await _frames(2)
	_check(not live.view.visible and not live.view.can_process(), "a full-screen panel turns the 3D off: nothing is drawn or moved")
	get_viewport().disable_3d = false
	await _frames(2)
	_at_the_clock("in view again")
	var away := Camera3D.new()
	add_child(away)
	away.look_at_from_position(Vector3(0, 10, 40), Vector3(0, 0, 90))
	away.make_current()
	_check(not live.seen(), "the camera looks the other way")
	world.camera_rig.following = _person(String(_players()[0]))
	_check(live.seen(), "but not when it follows a player: it goes with them")
	world.camera_rig.following = null
	away.look_at_from_position(Vector3(0, 15, 36), Vector3(0, 0, -14))
	_check(live.seen(), "and back at it")
	away.look_at_from_position(Vector3(19, 2, 0), Vector3(40, 0, 0))
	_check(not live.seen(), "by the rail, with the pitch behind it")
	away.queue_free()
	world.camera_rig.camera.make_current()
	Layout.force(true)
	var sheet := Sheet.new()
	add_child(sheet)
	_check(not Sheet.covers_all(get_tree()), "a phone's full-screen panel as it opens")
	await _until(func() -> bool: return Sheet.covers_all(get_tree()), 3.0)
	_check(Sheet.covers_all(get_tree()) and not live.seen(), "covers the pitch once it is open")
	sheet.close()
	await _until(func() -> bool: return not Sheet.covers_all(get_tree()), 3.0)
	_check(live.seen(), "and no more when it closes")
	Layout.force(false)
	var tall := Sheet.new()
	add_child(tall)
	await _frames(20)
	_check(live.seen(), "a computer's panel leaves the pitch in view")
	tall.queue_free()
	await _frames(3)


# --- people who come and go -----------------------------------------------------------------------------------------

func _feed_people(without := "") -> void:
	var people: Array = _everyone.filter(func(p: Dictionary) -> bool: return String(p["id"]) != without)
	Feed.apply_update({"replace": {"people": people}})

var _everyone: Array = []


func _leaves() -> void:
	_everyone = (Feed.snapshot["people"] as Array).duplicate()
	var id := String(_players().filter(func(who: String) -> bool: return not who.begins_with("bot:"))[0])
	var gone := _person(id).get_instance_id()
	_feed_people(id)
	_check(not world.characters.has(id), "a player leaves the club (%s)" % id)
	_check(await _until(func() -> bool: return not is_instance_id_valid(gone), 10.0), "their character goes, as anyone's does")
	_at_the_clock("without them")
	_feed_people()
	if _check(await _until(func() -> bool: return world.characters.has(id), 10.0), "they come back"):
		await _frames(3)
		var there := _all_there()
		_check(there == "", "and are in the match again (%s)" % there)


# --- off the pitch --------------------------------------------------------------------------------------------------

## Another match starts at once: who plays in both goes from the one to the other, the rest go back.
func _next_one() -> void:
	await _until(func() -> bool: return live._dressed.size() >= _players().size(), 5.0)
	var before := _players()
	var shirts := {}
	for id: String in before:
		shirts[id] = Wear.worn_ref(_person(id), "shirt")
	_feed_live(_match("wm_two", 0.0, 11, 3))
	_check(_all_back() == "", "another match starts: the first one leaves the pitch at once (%s)" % _all_back())
	await _frames(2)
	var out := before.filter(func(id: String) -> bool: return not live.tl.has_player(id))
	_check(out.size() >= 1 and out.all(func(id: String) -> bool: return _person(id).is_walking()), "who does not play in it walks back (%s)" % [out])
	if not _check(await _until(func() -> bool: return live.on and live.tl.id == "wm_two", 10.0), "and the other one is on"):
		return
	await _frames(2)
	_check(out.all(func(id: String) -> bool: return not world.crowd.is_held(id)), "without them")
	var there := _all_there()
	_check(there == "" and _views().size() == 1, "who does is in it (%s)" % there)
	var both := _players().filter(func(id: String) -> bool: return shirts.has(id))
	await _frames(_players().size())
	var own := both.filter(func(id: String) -> bool: return Wear.worn_ref(_person(id), "shirt") == Wear.worn_ref(live.view.rigs[live.plan.index_of(id)].c, "shirt"))
	var other := both.filter(func(id: String) -> bool: return Wear.worn_ref(_person(id), "shirt") != String(shirts[id]))
	_check(both.size() >= 3 and own.size() == both.size() and other.size() >= 1, "who played in both gets this one's shirt to walk home in (%d of %d, %d not the same as before)" % [own.size(), both.size(), other.size()])


## The whistles heard since _sounds was cleared: [name, match time].
func _whistled() -> Array:
	return _sounds.filter(func(s: Array) -> bool: return String(s[0]).begins_with("sc_whistle"))


## The referee's whistles in the club, as in the watch: three at half time, one at the second half's kickoff and three at
## the end, each in the frame in which the clock passes it; none for a moment that the clock jumped past.
func _whistles() -> void:
	for kind: String in ["half_time", "kickoff", "end"]:
		var m: SoccerTimeline.Moment = null
		for x in live.tl.moments:
			if m == null and x.kind == kind and x.t > _clock() + 2.0:
				m = x
		if not _check(m != null, "%s is still to come" % {"half_time": "half time", "kickoff": "a kickoff", "end": "the end"}[kind]):
			return
		_sounds.clear()
		_later(m.t - _clock() - 1.5)
		await _until(func() -> bool: return live._t > m.t + 0.3, 6.0)
		var want := "sc_whistle" if kind == "kickoff" else "sc_whistle3"
		var heard := _whistled()
		_check(heard.size() == 1 and heard[0][0] == want and float(heard[0][1]) >= m.t and float(heard[0][1]) < m.t + 0.25,
			"%s: the whistle (%s) as the clock passes it at %.2f, and only that one (%s)" % [kind.replace("_", " "), want, m.t, heard])


func _ends() -> void:
	await _until(func() -> bool: return live._dressed.size() >= _players().size(), 5.0)
	var players := _players()
	_later(live.tl.duration - _clock() + 1.0)
	await _frames(3)
	_check(live.on and live._t > live.tl.duration, "the end: its players are still on the pitch, and cheer")
	_feed_live({})
	await _frames(2)
	_check(live.on and _views().size() == 1, "also when the feed has it among the played ones by then")
	_later(SoccerLive.HOME_AFTER)
	var at := {}
	for id: String in players:
		at[id] = _person(id).global_position
	await _until(func() -> bool: return not live.on, 3.0)
	_check(_all_back() == "" and live.tl == null, "a little later they go back to the crowd (%s)" % _all_back())
	_check(players.all(func(id: String) -> bool: return _person(id).is_walking() and _person(id).global_position.distance_to(at[id]) < 3.0),
		"on foot, from where they are")
	var kit := players.filter(func(id: String) -> bool: return _in_kit(id))
	_check(kit.size() == players.size(), "in the match's shirts (%d of %d)" % [kit.size(), players.size()])
	_check(await _all_home(), "and in their own things once they are there")
	await _frames(2)
	var left := players.filter(func(id: String) -> bool: return PitchWay.inside(world.to_pitch(_person(id).global_position)))
	_check(left.is_empty(), "nobody is left on the pitch (%s)" % [left])
	_check(not live.is_processing(), "and no work is (%s)" % [live._dressed.keys()])


## Everyone walks home, in a hurry: true once they are there, in their own things.
func _all_home() -> bool:
	for id: String in world.characters:
		_person(id).rush = 12.0
	var there := await _until(func() -> bool: return world.characters.keys().all(func(id: String) -> bool: return not _person(id).is_walking() and not _in_kit(id)), 20.0)
	for id: String in world.characters:
		_person(id).rush = 1.0
	return there


## A match that has just ended is watched again while its players still cheer on the pitch: it plays from its start.
func _again_at_once() -> void:
	_feed_live(_match("wm_again", 20.0, 5))
	await _until(func() -> bool: return live.on, 10.0)
	_later(live.tl.duration - _clock() + 1.0)
	await _frames(3)
	var done := (WorldFeed.live_match() as Dictionary).duplicate(true)
	done["state"] = "done"
	var matches: Dictionary = (Feed.snapshot["matches"] as Dictionary).duplicate(true)
	matches["world"].erase("live")
	matches["world"]["played"] = [done] + (matches["world"]["played"] as Array)
	Feed.apply_update({"replace": {"matches": matches}})
	await _frames(2)
	_check(live.on and live._over(), "a match just over, its players still on the pitch")
	var w := await _open_watch({"id": "wm_again"})
	_check(not w.live and w.t < 1.0 and w.view != live.view and _views() == [w.view], "watched again at once: from its start (%.1f s)" % w.t)
	_check(live.tl == null and w._held.all(func(id: String) -> bool: return world.crowd.is_held(id)), "with its players, and nothing else is on the pitch")
	await _close_watch(w)
	_check(_all_back() == "", "and everyone is back when it closes (%s)" % _all_back())


# --- a picture too narrow for the pitch ------------------------------------------------------------------------------

## A phone held upright shows half the pitch: the broadcast view goes along with the ball, as far as the goals, for who
## came to it while the match was on; who was in it before sees it where it was.
func _on_a_phone() -> void:
	var rig := world.camera_rig as WorldCamera
	var size := get_tree().root.size
	get_tree().root.size = Vector2i(412, 915)
	Layout.force(true)
	rig.view("broadcast")
	_feed_live(_match("wm_phone", 20.0, 5))
	await _until(func() -> bool: return live.on, 10.0)
	var goals := live.tl.goals().filter(func(m: SoccerTimeline.Moment) -> bool: return m.t > _clock() + 2.0)
	for i in mini(goals.size(), 3):
		var g: SoccerTimeline.Moment = goals[i]
		_later(g.t + 0.5 - _clock())
		await _frames(2)
		var goal := live.plan.goal_of(g.side, g.t)
		var posts: Array = [-live.plan.goal_w, live.plan.goal_w].map(func(z: float) -> Vector3: return world.to_world(Vector3(goal.x, 0.0, z)))
		if i == 0:
			_rest(rig)
			_check(rig._along == Vector3.ZERO and not posts.any(rig.camera.is_position_in_frustum),
				"an upright phone, in the broadcast view before the match: the camera stays, and a goal is out of its picture")
			rig.view("broadcast")
		_rest(rig)
		_check(posts.all(rig.camera.is_position_in_frustum) and rig.camera.is_position_in_frustum(world.to_world(live.plan.ball(live._t))),
			"who comes to it during the match sees the goal at %d' (%.1f m along the pitch)" % [g.minute, rig._along.x])
	_new_camera(rig)
	_check(rig.view_id == "default" and await _until(func() -> bool: return rig.view_id == "broadcast", 3.0), "who left the camera alone in the overview comes to it with the match")
	_rest(rig)
	_check(rig.camera.is_position_in_frustum(world.to_world(live.plan.ball(live._t))), "and goes along with the ball")
	rig.view("default")
	_rest(rig)
	_check(rig._along == Vector3.ZERO, "the overview stays where it is")
	get_tree().root.size = Vector2i(1600, 900)
	Layout.force(false)
	rig.view("broadcast")
	await _frames(2)
	_rest(rig)
	_check(rig._along.length() < 0.01, "and so does the broadcast view with the whole pitch in its picture (%.2f)" % rig._along.length())
	rig.view("default")
	get_tree().root.size = size
	_feed_live({})
	_check(rig._goals.is_empty(), "nothing is left of it after the match")


## The camera as it is when the club has just opened, in its own view or in `opens_in`: nobody has touched it yet.
func _new_camera(rig: WorldCamera, opens_in := "") -> void:
	rig.follow(null)
	rig.opens_in = opens_in
	rig._user_yaw = 0.0
	rig._user_zoom = 1.0
	rig._user_pan = Vector3.ZERO
	rig._drag = {}
	rig._touches = {}
	rig._pinch = {}
	rig.setup(world.layout, world.floors_root)


## The camera comes to rest where it goes.
func _rest(rig: WorldCamera) -> void:
	for i in 120:
		rig._process(0.05)


func _in_kit(id: String) -> bool:
	return Wear.worn_ref(_person(id), "shirt").begins_with("match:")


## The feed loses the match in the middle of it, then in the middle of its being made.
func _lost() -> void:
	_feed_live(_match("wm_three", 20.0, 5))
	await _until(func() -> bool: return live.on, 10.0)
	await _frames(5)
	_check(live.on and _all_there() == "", "a third match (%s)" % _all_there())
	var here: Dictionary = Feed.snapshot["presence"]
	var gone := here.duplicate(true)
	var away := String(_players().filter(func(id: String) -> bool: return here.has(id))[0])
	gone[away]["state"] = "offline"
	Feed.apply_update({"replace": {"presence": gone}})
	await _frames(2)
	_check(not _sleepy(away) and _sleepy("gus"), "a player who is away now: their name stays as bright while they play (%s)" % away)
	_feed_live({})
	_check(_all_back() == "" and live.tl == null, "the feed loses it: everyone is back at once (%s)" % _all_back())
	_check(_sleepy(away), "and the name says again that they are away")
	Feed.apply_update({"replace": {"presence": here}})
	_feed_live(_match("wm_four", 20.0, 5))
	await _frames(2)
	_check(live.tl != null and not live.on, "a fourth, still being made")
	_feed_live({})
	await _frames(2)
	_check(live.tl == null and _all_back() == "", "the feed loses that: nothing is left of it (%s)" % _all_back())


## The clock jumps, or the watch opens, while most of the match is still to be planned.
func _half_planned() -> void:
	_feed_live(_match("wm_half", 0.0, 8, 5))
	await _until(func() -> bool: return live.on, 10.0)
	var to := live.plan.made_to
	_later(120.0)
	await _frames(2)
	_check(to < 100.0 and live._t > 119.0 and live.plan.made_to > live._t, "the clock jumps to %.0f s with the match planned up to %.0f s" % [live._t, to])
	_at_the_clock("after it")
	_feed_live(_match("wm_half_watched", 0.0, 9, 5))
	await _until(func() -> bool: return live.on, 10.0)
	var w := await _open_watch()
	to = w.plan.made_to
	_check(w.plan == live.plan and not w.plan.made and _views() == [live.view], "the watch opens with the match planned up to %.0f s" % to)
	await _frames(5)
	var whole := SoccerPlan.new()
	whole.build(w.tl, world.area)
	var off := 0.0
	for r in w.view.rigs:
		var p := whole.pos(r.i, w.shown)
		off = maxf(off, r.root.position.distance_to(Vector3(p.x, 0.0, p.y)))
	_check(w.plan.made_to > to and off < 0.01, "it goes on with the plan, and everyone is in their places (%.2f m off)" % off)
	await _close_watch(w)
	_feed_live({})
	_check(_all_back() == "", "and all of them go (%s)" % _all_back())


## A goal in the first seconds is seen: the players are there in time, or drop in at their places.
func _early_goal() -> void:
	_check(await _all_home(), "everyone is at their places")
	_feed_live(_early_match())
	live.plan.work()   # all at once: made in pieces, on a slow computer, it would come after the goal
	while not live._make_next():
		pass
	await _until(func() -> bool: return live.on, 10.0)
	var run_on := live.view.run_on
	var falls := live.view.rigs.filter(func(r: SoccerMatchView.Rig) -> bool: return r.c.dropping()).size()
	_check(live.on and (run_on.ball_t < 4.5 if run_on != null else falls == _players().size()),
		"a goal in a match's first seconds (on the pitch at %.1f s): %s" % [live._t, "they run on, the ball is there at %.1f s" % run_on.ball_t if run_on != null else "%d drop in at their places" % falls])
	var by: String = live.tl.goals()[0].by
	var r: SoccerMatchView.Rig = live.view.rigs[live.plan.index_of(by)]
	_check(await _until(func() -> bool: return not r.c.dropping() and live.view.carrier == r.i and live.view.ball.visible, 8.0) and live._t < 4.5,
		"the scorer has the ball (at %.1f s)" % live._t)
	_check(await _until(func() -> bool:
		var a := live.view._act_at(r, live._t)
		return a != null and a.kind == "celebration", 8.0), "scores and celebrates")
	await _until(func() -> bool: return live.view.run_on == null, 8.0)   # if they ran on: the last of them is there
	_at_the_clock("after it")
	_feed_live({})
	_check(_all_back() == "", "and that one goes too (%s)" % _all_back())


# --- the person leaves, and comes back, during a match ---------------------------------------------------------------

func _left_during_it() -> void:
	_feed_live(_match("wm_left", 20.0, 5))
	await _until(func() -> bool: return live.on, 10.0)
	var view := live.view
	world.queue_free()
	await _frames(3)
	_check(not is_instance_valid(view) and not is_instance_valid(live), "the club closes during a match: it goes with it")


func _opened_during_it() -> void:
	_feed_live(_match("wm_five", 40.0, 9))
	world = WorldTheme.instantiate(Feed.office()) as SoccerWorld
	add_child(world)
	var early := PackedStringArray()
	var end := Time.get_ticks_msec() + 90000
	while Time.get_ticks_msec() < end and (world.live_match == null or not world.live_match.on):
		await get_tree().process_frame
		live = world.live_match
		for id: String in world.characters:
			if live != null and live.tl != null and live.tl.has_player(id) and not live.on and (_person(id).model.visible or _pill(id)) and not early.has(id):
				early.append(id)
	if not _check(live != null and live.on, "the club opens during a match: the match is on"):
		return
	_check(early.is_empty(), "no player is to be seen anywhere before (%s)" % [early])
	_check(not world.characters.values().any(func(c: OfficeCharacter) -> bool: return c.act == "cheer"), "and nobody cheers as if it began now")
	_check(live.view.run_on == null and live.view.rigs.all(func(r: SoccerMatchView.Rig) -> bool: return r.c.dropping()),
		"its players come in at their places, from above, as everyone who comes in")
	var rig := world.camera_rig as WorldCamera
	_check(rig.view_id == "broadcast" and rig.views[rig.views.find("broadcast") + 1] == "default",
		"its first view is the broadcast view, the overview the next one (%s)" % rig.view_id)
	await _frames(1)
	_at_the_clock("the club just opened")
	_check(await _until(func() -> bool: return live.view.rigs.all(func(r: SoccerMatchView.Rig) -> bool: return not r.c.dropping()), 5.0), "and land")
	# TV mode: the whole pitch is in its picture
	world.set_tv_mode(true)
	var cam := world.camera_rig.camera
	var half: Vector2 = world.area["size"] * 0.5
	_check(await _until(func() -> bool: return [Vector3(-half.x, 0, -half.y), Vector3(half.x, 0, -half.y), Vector3(half.x, 0, half.y), Vector3(-half.x, 0, half.y)].all(
		func(p: Vector3) -> bool: return cam.is_position_in_frustum(world.to_world(p))), 8.0), "TV mode has the whole pitch in its picture")
	world.set_tv_mode(false)
	await _camera_goes_along(rig)
	# the person leaves with the watch open on a match
	_feed_live(_match("wm_eight", 40.0, 9))
	await _until(func() -> bool: return live.on, 10.0)
	var view := live.view
	var w := await _open_watch()
	_check(w.view == view and live.watch == w, "the watch has it")
	world.queue_free()
	await _until(func() -> bool: return get_node_or_null("SoccerLayer") == null, 5.0)
	await _frames(3)
	_check(not is_instance_valid(w) and not is_instance_valid(view) and not is_instance_valid(live), "the club closes with the watch open on it: all of it goes")


## The camera goes with a match until the person takes it. The club has just opened during a match, in the broadcast view:
## when the match is over and its players are home, the view glides to the club's own, but not when the next match is on
## by then; and as one starts, to the broadcast view. A panel holds it back until it closes, and TV mode. Who moved the
## camera, chose a view or followed someone keeps theirs.
func _camera_goes_along(rig: WorldCamera) -> void:
	_later(live.tl.duration - _clock() + 1.0)
	await _frames(2)
	_feed_live({})
	_later(SoccerLive.HOME_AFTER)
	await _until(func() -> bool: return live.tl == null, 3.0)
	_check(rig.view_id == "broadcast", "the match is over: its players walk home, the view stays")
	_feed_live(_match("wm_six", 5.0, 5))
	_check(await _until(func() -> bool: return live.on, 10.0) and rig.view_id == "broadcast", "the next one starts meanwhile: it stays")
	var panel := Sheet.new()
	add_child(panel)
	_feed_live({})
	_check(await _all_home() and live.tl == null, "that one is over too, and everyone is home")
	await _frames(5)
	_check(rig.view_id == "broadcast" and live.is_processing(), "a panel is open: the view waits")
	var size := get_tree().root.size
	get_tree().root.size = Vector2i(1440, 900)
	rig._hold = true   # no sway
	_rest(rig)
	var from := rig.camera.global_position
	panel.close()
	_check(await _until(func() -> bool: return rig.view_id == "default", 3.0), "it closes: the view goes to the club's own")
	_check(_person("ana").is_walking() and world.crowd._front() == SoccerWorld.FRONT["default"], "and the viewer themselves comes along, to their place in it")
	var took := 0.0
	while took < 10.0 and rig.camera.global_position.distance_to(from) < 20.0:
		rig._process(0.05)
		took += 0.05
	_rest(rig)
	_check(took > 0.8 and took < 3.0 and rig.camera.global_position.distance_to(from) > 40.0, "softly: %.1f s for its first 20 m, then it is there (%.0f m)" % [took, rig.camera.global_position.distance_to(from)])
	get_tree().root.size = size
	_check(await _until(func() -> bool: return not live.is_processing(), 3.0), "no work is left")
	panel = Sheet.new()
	add_child(panel)
	_feed_live(_match("wm_seven", 0.0, 5))
	_check(await _until(func() -> bool: return live.on, 10.0) and rig.view_id == "default", "a match starts with a panel open: the view waits")
	panel.close()
	_check(await _until(func() -> bool: return rig.view_id == "broadcast", 3.0), "it closes: the view goes to the pitch")
	var press := InputEventMouseButton.new()
	press.button_index = MOUSE_BUTTON_LEFT
	press.pressed = true
	var wheel := press.duplicate() as InputEventMouseButton
	wheel.button_index = MOUSE_BUTTON_WHEEL_UP
	var pulled := func(by: float) -> void:
		var pull := InputEventMouseMotion.new()
		pull.button_mask = MOUSE_BUTTON_MASK_LEFT
		pull.relative = Vector2(by, 0)
		rig._unhandled_input(press)
		rig._unhandled_input(pull)
	var fingers := func() -> void:
		for i in 2:
			var down := InputEventScreenTouch.new()
			down.index = i
			down.position = Vector2(100.0 + 200.0 * i, 300.0)
			down.pressed = true
			rig._unhandled_input(down)
		var slide := InputEventScreenDrag.new()
		slide.index = 1
		slide.position = Vector2(300.0, 340.0)
		rig._unhandled_input(slide)
	var untaken := {
		"nothing": func() -> void: pass,
		"a click": func() -> void: pulled.call(1.0),
	}
	var taken := {
		"a turn": func() -> void: pulled.call(60.0),
		"a zoom": func() -> void: rig._unhandled_input(wheel),
		"two fingers": func() -> void: fingers.call(),
		"someone followed, and let go": func() -> void:
			rig.follow(_person("gus"))
			rig.follow(null),
		"the view button, all round": func() -> void:
			for i in rig.views.size():
				rig.next_view(),
	}
	for on: bool in [true, false]:
		for what: String in untaken.keys() + taken.keys():
			_new_camera(rig, "" if on else "broadcast")
			var opened := rig.view_id
			(untaken.merged(taken)[what] as Callable).call()
			var done := rig.go_with(on)
			var goes := untaken.has(what)
			_check(opened == ("default" if on else "broadcast") and done and rig.view_id == (opened if not goes else ("broadcast" if on else "default")),
				"%s, then a match %s: the view %s (%s)" % [what, "starts" if on else "is over", "goes with it" if goes else "stays the person's", rig.view_id])
	_new_camera(rig)
	world.set_tv_mode(true)
	_check(not rig.go_with(true) and rig.view_id == "default", "in TV mode it waits")
	world.set_tv_mode(false)
	_check(rig.go_with(true) and rig.view_id == "broadcast" and rig.go_with(false) and rig.view_id == "default", "until that is off; and each match anew")
	_new_camera(rig)
	rig._hold = true
	_rest(rig)
	rig.go_with(true)
	for i in 10:
		rig._process(0.05)
	pulled.call(60.0)
	var turn := absf(rig._user_yaw - rig._cam_yaw)
	for i in 20:
		rig._process(0.05)
	_check(turn > 0.1 and absf(rig._user_yaw - rig._cam_yaw) < turn * 0.12, "taken in the middle of the soft glide, it turns as fast as ever (%.0f %% of it left after 1 s)" % (100.0 * absf(rig._user_yaw - rig._cam_yaw) / turn))
