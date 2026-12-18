extends Node
## Checks the match's moves and celebrations. The moves by name (SoccerMoves) and the clips they play: today's casts
## play the nearest clip they have, a cast with football clips its own. Every act of the plan is a move by name or a
## scorer's celebration. A scorer does the celebration they wear (Celebrate, driven by the plan's time: it runs where
## the plan takes them, any time, back and forward), the plain cheer without one (and bots always), within the time
## before the restart, at believable speeds; they turn into it smoothly, and the camera cuts once after the goal, to
## one that films it from their front, frames it and stays on it until it ends, then the replay. The replay's second
## angle: over the advertising boards behind the goal, with the ball and the scorer in it. A cross from a wing
## headed at goal: in the air to the head, a header, its kick heard when the crosser kicks it. The soccer demo's
## matches are the engine's, and its scorers wear their celebrations.
## After an import:
##   Godot --headless --path client res://tests/test_soccer_moves.tscn

const PACK := "default"
const CATALOG := [
	{"id": "move-knee-slide", "item": "default:move-knee-slide", "slot": "celebration", "tab": "moves"},
	{"id": "move-airplane", "item": "default:move-airplane", "slot": "celebration", "tab": "moves"},
	{"id": "move-backflip", "item": "default:move-backflip", "slot": "celebration", "tab": "moves"}]
const PEOPLE := ["ana", "ben", "cy", "dee", "eli", "fay", "gus", "hal", "ivy"]
const PackIndex := preload("res://app/office/pack_index.gd")

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"


func _ready() -> void:
	_moves()
	_driven()
	_plans()
	_engine()
	_keep_in_cap()
	_second_angle()
	await _fronts()
	await _watch()
	await _cuts()
	print("test_soccer_moves: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed > 0 else 0)


# --- the moves ------------------------------------------------------------------------------------------------------

func _moves() -> void:
	var c := _bot("bot-sky")
	var lens := {}
	for n in c.anim_player.get_animation_library(&"").get_animation_list():
		lens[String(n)] = true
	_eq([SoccerMoves.clip("pass", lens), SoccerMoves.clip("shot", lens)], ["kick", "shoot"],
		"today's casts: a pass plays the kit's kick, a shot its shoot")
	_eq([SoccerMoves.clip("jog", lens), SoccerMoves.clip("sprint", lens), SoccerMoves.clip("ready", lens)],
		["run", "run", "keeper"], "jog and sprint its run, the keeper's ready stance its keeper clip")
	_eq(SoccerMoves.clip("header", lens), "cheer", "a header, which it has no clip for: the cheer's hop")
	var same := true
	for mv: String in ["dribble", "tackle", "dive", "catch", "throw", "punt"]:
		same = same and SoccerMoves.clip(mv, lens) == mv
	_ok(same, "the moves it has clips for: their own")
	var athlete := {}
	for mv: String in ["idle", "jog", "sprint", "dribble", "pass", "shot", "header", "tackle", "ready", "dive", "catch"]:
		athlete[mv] = 1.0
	var own := true
	for mv: String in athlete:
		own = own and SoccerMoves.clip(mv, athlete) == mv
	_ok(own, "a cast with football clips plays its own for every move")
	_eq([SoccerMoves.clip("shot", {"idle": 1.0, "walk": 1.0}), SoccerMoves.clip("jog", {"walk": 1.0})], ["idle", "walk"],
		"a cast with none of them: the nearest it has, or idle")
	_ok(is_equal_approx(SoccerMoves.start("pass", 10.0), 9.76), "a pass starts so the foot meets the ball at the plan's time")
	c.queue_free()


# --- a celebration driven by a match --------------------------------------------------------------------------------

func _driven() -> void:
	var c := _bot("bot-gold")
	_ok(Celebrate.drive(c, "moonwalk") == null, "a match asks for an act the client does not know: none (the plain cheer)")
	var m := Celebrate.drive(c, "knee-slide", 1.0)
	_ok(m != null and m.driven and Celebrate.playing(c), "a match drives a celebration")
	if m == null:
		return
	var sk := c.skeleton
	var root := sk.find_bone("root")
	var before := sk.get_bone_pose_position(root)
	m.t = m.dur * 0.5
	m._process_modification_with_delta(0.0)
	var mid := sk.get_bone_pose_position(root)
	_ok(mid.y < before.y - 0.15 and absf(mid.z - before.z) < 0.15,
		"half way: down on the knees, and no run over the ground (the match moves them) (%s from %s)" % [mid, before])
	var at := c.position
	m.t = m.dur + 2.0
	m._process_modification_with_delta(0.0)
	_ok(Celebrate.playing(c) and c.position == at, "past its end it waits: the match takes it off")
	Celebrate.stop(c)
	_ok(Celebrate.travel("knee-slide", 1.0).is_equal_approx(Vector3(0.0, 0.0, Celebrate.RUN + Celebrate.SLIDE)),
		"the knee slide's run and slide, straight ahead")
	var half := Celebrate.travel("airplane", 0.5, 1.2)
	_ok(absf(half.x - 2.0 * Celebrate.LOOP * 1.2) < 0.01 and absf(half.z) < 0.01,
		"the airplane half way round its loop: across to the left (%s)" % half)
	_ok(Celebrate.travel("airplane", 1.0).length() < 0.001 and Celebrate.travel("backflip", 0.5) == Vector3.ZERO,
		"back where it began; a backflip on the spot")
	_eq([Celebrate.base_move("knee-slide", 0.1), Celebrate.base_move("knee-slide", 0.5), Celebrate.base_move("airplane", 0.5),
		Celebrate.base_move("backflip", 0.5)], ["walk", "cheer", "walk", "cheer"], "the move under each")
	_eq([Celebrate.length_of("airplane"), Celebrate.length_of("")], [3.0, Celebrate.CHEER], "their lengths")
	c.queue_free()


# --- the plan ---------------------------------------------------------------------------------------------------------

## Stand-in matches (a long time before each restart) with the scorers in their own celebrations.
func _plans() -> void:
	var names_ok := true
	var own_ok := true
	var path_worst := 0.0
	var fits := true
	var fastest := 0.0
	var seen := {}
	var heads := 0
	var heads_ok := true
	for seed: int in [1, 2, 3, 5, 7, 42]:
		var d := SoccerStandIn.new().make({"people": PEOPLE, "size": 5, "seed": seed, "at": 1893456000.0})
		var tl := SoccerTimeline.from_dict(d, {}, _shop(PEOPLE))
		var plan := SoccerPlan.new()
		plan.build(tl)
		for a in plan.acts:
			names_ok = names_ok and (SoccerMoves.CLIPS.has(a.kind) or a.kind == "celebration")
		for g in tl.goals():
			var r := _celebration_of(tl, plan, g)
			own_ok = own_ok and bool(r.ok)
			seen[r.style] = true
			path_worst = maxf(path_worst, float(r.path))
			if _verbose and float(r.path) > 0.05:
				print("path off %.2f m: seed %d, %s at %.1f (%s)" % [float(r.path), seed, g.by, g.t, r.style])
			fits = fits and bool(r.fits)
			fastest = maxf(fastest, float(r.speed))
		var h := _headers(plan)
		heads += int(h.n)
		heads_ok = heads_ok and bool(h.ok)
	_ok(names_ok, "every act of the plan is a move by its name, or a scorer's celebration")
	_ok(own_ok, "a scorer does the celebration they wear, the plain cheer without one")
	_ok(seen.has("knee-slide") and seen.has("airplane") and seen.has("plain"), "scorers did their own and the plain cheer (%s)" % [seen.keys()])
	_ok(path_worst < 0.05, "a celebration's run: the plan takes them along Celebrate's own way over the ground (%.3f m)" % path_worst)
	_ok(fits, "each celebration ends before the restart")
	_ok(fastest < 9.0, "the scorer runs at most 9 m/s from the goal to the end of it (%.1f)" % fastest)
	_ok(heads > 0 and heads_ok, "crosses from a wing headed at goal: in the air to the head, met there (%d)" % heads)
	# bots celebrate plainly, whatever the feed says they wear
	var d2 := SoccerStandIn.new().make({"people": ["ana", "ben"], "size": 3, "seed": 4, "at": 1893456000.0})
	var bots: Array[String] = []
	for side: String in ["home", "away"]:
		for pd: Dictionary in d2[side]["players"]:
			if bool(pd.get("bot", false)):
				bots.append(String(pd["id"]))
	var tl2 := SoccerTimeline.from_dict(d2, {}, _shop(bots))
	var plan2 := SoccerPlan.new()
	plan2.build(tl2)
	_eq(plan2._celebration_of(plan2.index_of(bots[0])), "", "a bot: the plain cheer")


## The engine's match (a restart 6 s after each goal): everyone in an airplane (the longest) still fits.
func _engine() -> void:
	var f := FileAccess.open("res://tests/soccer_engine_match.json", FileAccess.READ)
	if not _ok(f != null, "the engine's match is there"):
		return
	var d: Dictionary = JSON.parse_string(f.get_as_text())
	var ids: Array[String] = []
	for side: String in ["home", "away"]:
		for pd: Dictionary in d[side]["players"]:
			ids.append(String(pd["id"]))
	var shop := _shop(ids, "move-airplane")
	var tl := SoccerTimeline.from_dict(d, {}, shop)
	var plan := SoccerPlan.new()
	plan.build(tl)
	var fits := true
	var own := 0
	for g in tl.goals():
		var r := _celebration_of(tl, plan, g)
		fits = fits and bool(r.fits) and bool(r.ok) and float(r.speed) < 9.0
		own += 1 if r.style == "airplane" else 0
	_ok(fits and own > 0, "the engine's quick restarts: each celebration fits before the kickoff (%d airplanes)" % own)


## What the scorer of goal g does after it: {ok (as they wear), style ("plain" for the cheer), path (how far the plan
## is from Celebrate's way, m), fits (ends before the restart), speed (the fastest, m/s)}.
func _celebration_of(tl: SoccerTimeline, plan: SoccerPlan, g: SoccerTimeline.Moment) -> Dictionary:
	var p := plan.index_of(g.by)
	var tp := tl.player(g.by)
	var want := "" if tp.bot else Celebrate.act_of(tl.worn_of(g.by), tl.catalog)
	var cel := plan.celebration_at(g.t + 0.05)
	var out := {"ok": false, "style": "plain" if want.is_empty() else want, "path": 0.0, "fits": true, "speed": 0.0}
	if cel.is_empty() or int(cel.p) != p:
		# a goal with no time after it (the end): a cheer on the spot
		out.ok = want.is_empty() or plan.acts_of(p).any(func(a: SoccerPlan.Act) -> bool: return a.kind == "cheer" and a.t > g.t and a.t < g.t + 1.0)
		out.style = "plain"
		return out
	var act: SoccerPlan.Act = null
	for a in plan.acts_of(p):
		if absf(a.t - float(cel.t0)) < 0.001 and a.kind == "celebration":
			act = a
	if act == null:
		return out
	# their own, or the plain cheer (no style) when even that has no time before the restart
	out.ok = act.style == want or act.style.is_empty()
	out.style = "plain" if act.style.is_empty() else act.style
	var worst := 0.0
	for i in 21:
		var k := float(i) / 20.0
		var on := Vector2(cel.from) + SoccerPlan._turned(Celebrate.travel(act.style, k, act.room), Vector2(cel.dir))
		worst = maxf(worst, plan.pos(p, act.t + k * act.dur).distance_to(on))
	out.path = worst
	for m in tl.moments:
		if m.t > g.t and m.kind in ["kickoff", "half_time", "end"]:
			out.fits = float(cel.t1) <= m.t - 1.0
			break
	var t := g.t
	var last := plan.pos(p, t)
	while t < float(cel.t1) + 0.5:
		t += 1.0 / 30.0
		var now := plan.pos(p, t)
		out.speed = maxf(float(out.speed), now.distance_to(last) * 30.0)
		last = now
	return out


## The plan's headers: {n, ok}: the ball at the head at its time, the header move then, and a cross in the air to it
## from when the crosser kicks it (kick_at: the timeline's cross, or later when they take it on first).
func _headers(plan: SoccerPlan) -> Dictionary:
	var ok := true
	for h: Dictionary in plan.headers:
		var t := float(h.t)
		var p := int(h.p)
		ok = ok and absf(plan.ball(t).y - SoccerPlan.HEAD) < 0.05 and plan.leg_at(t - 0.2).kind == "air"
		ok = ok and plan.acts_of(p).any(func(a: SoccerPlan.Act) -> bool: return a.kind == "header" and absf(a.t - SoccerMoves.start("header", t)) < 0.001)
		var kick := float(h.kick)
		var cross := plan.leg_at(kick + 0.05)
		ok = ok and is_equal_approx(plan.kick_at(float(h.pass)), kick) and kick >= float(h.pass)
		ok = ok and cross != null and cross.kind == "air" and absf(cross.t0 - kick) < 0.001
	return {"n": plan.headers.size(), "ok": ok}


# --- each celebration on screen ---------------------------------------------------------------------------------------

## Every scorer through their goal and celebration as the watch shows them (stand-in matches, the engine's with mixed
## celebrations, the demo's two): they turn into it smoothly (they face its way while slowing into it, not the ball
## and round again), and the close-up films them from their front, seen from wherever they are in it, on a wide
## picture and an upright phone's (the airplane where its loop starts and ends; a backflip from the side).
func _fronts() -> void:
	var worst := {}
	var seen := {}
	for seed in range(1, 31):
		var d := SoccerStandIn.new().make({"people": PEOPLE, "size": 5, "seed": seed, "at": 1893456000.0})
		var plan := SoccerPlan.new()
		plan.build(SoccerTimeline.from_dict(d, {}, _shop(PEOPLE)))
		await _filmed(plan, "seed %d" % seed, worst, seen)
	var f := FileAccess.open("res://tests/soccer_engine_match.json", FileAccess.READ)
	if f != null:
		var d2: Dictionary = JSON.parse_string(f.get_as_text())
		var ids: Array[String] = []
		for side: String in ["home", "away"]:
			for pd: Dictionary in d2[side]["players"]:
				ids.append(String(pd["id"]))
		var plan2 := SoccerPlan.new()
		plan2.build(SoccerTimeline.from_dict(d2, {}, _shop(ids)))
		await _filmed(plan2, "the engine's match", worst, seen)
	_ok(Feed.load_file("res://demo/soccer.json") == OK, "the soccer demo loads")
	var people := {}
	for pd: Dictionary in Feed.snapshot.get("people", []):
		people[String(pd.get("id", ""))] = pd
	for id: String in ["wk_20300105T1000Z", "wk_20300102T1930Z"]:
		var md := SoccerWatch.find_match(id)
		if not _ok(not md.is_empty(), "the demo has the match %s" % id):
			continue
		var plan3 := SoccerPlan.new()
		plan3.build(SoccerTimeline.from_dict(md, people, Feed.snapshot.get("shop", {})))
		await _filmed(plan3, id, worst, seen)
	if _verbose:
		print("celebrations filmed: %s; worst: %s" % [seen, worst])
	_ok(seen.has("knee-slide") and seen.has("airplane") and seen.has("backflip") and seen.has("plain"),
		"each kind of celebration seen (%s)" % [seen])
	var turn: Array = worst.get("turn", [0.0, ""])
	_ok(float(turn[0]) < 25.0, "into the celebration a scorer turns at most %.1f degrees in a frame (%s)" % [turn[0], turn[1]])
	var off: Array = worst.get("off", [0.0, ""])
	_ok(float(off[0]) <= SoccerCamera.CONE + 2.0,
		"each celebration filmed from the scorer's front: at most %.1f degrees off it from where they are, every frame (%s)" % [off[0], off[1]])
	var side: Array = worst.get("side", [0.0, ""])
	_ok(float(side[0]) < 95.0, "a backflip from the side, never from behind (%.1f degrees off the front: %s)" % [side[0], side[1]])
	var runin: Array = worst.get("runin", [0.0, ""])
	_ok(float(runin[0]) < 1.0,
		"running into it, the scorer in the picture on both screens (at most %.2f of the way to its edge: %s)" % runin)


## The celebration's camera turning toward a scorer still running in (SoccerCamera._keep_in), on both screens, with
## the scorer anywhere round it, even behind it (no plan does that today: the camera stands in front of them): it
## never turns more than the lens's half width, so the celebration's middle stays in the picture; it keeps still for
## a scorer in the picture, and turns just enough to have one off its side in it, with room, as before.
func _keep_in_cap() -> void:
	var d := SoccerStandIn.new().make({"people": PEOPLE, "size": 5, "seed": 1, "at": 1893456000.0})
	var plan := SoccerPlan.new()
	plan.build(SoccerTimeline.from_dict(d, {}, _shop(PEOPLE)))
	if not _ok(not plan.celebrations.is_empty(), "keep in: the stand-in has a celebration"):
		return
	var cel: Dictionary = plan.celebrations[0]
	var still := true
	var fits := true
	for aspect: float in [16.0 / 9.0, 824.0 / 1830.0]:
		var cam := SoccerCamera.new(plan)
		cam._place_celebration(cel, aspect)
		var c2: Vector2 = cel.centre
		var target := Vector3(c2.x, 0.95, c2.y)
		var at := Vector2(cam._cele_pos.x, cam._cele_pos.z)
		var to_t := Vector2(target.x, target.z) - at
		var lens_half := atan(tan(deg_to_rad(cam._cele_fov) * 0.5) * aspect)
		var worst := 0.0
		var behind := 0.0
		for deg in range(-180, 181, 5):
			for dist: float in [3.0, 6.0, 12.0]:
				var p2 := at + to_t.normalized().rotated(deg_to_rad(float(deg))) * dist
				var look := cam._keep_in(target, p2, aspect)
				var turn := absf(to_t.angle_to(Vector2(look.x, look.z) - at))
				worst = maxf(worst, turn)
				var room := lens_half - atan(SoccerCamera.FIT_ROOM / dist)
				var a := absf(to_t.angle_to(p2 - at))
				if a <= room:
					still = still and look.is_equal_approx(target)
				elif a - room <= lens_half:
					# as before: turned just enough to have them in it, with a body's room
					fits = fits and absf((Vector2(look.x, look.z) - at).angle_to(p2 - at)) <= room + 0.001
				if absf(deg) == 180:
					behind = maxf(behind, turn)
		var screen := "a wide screen" if aspect > 1.0 else "a phone"
		_ok(worst <= lens_half + 0.0001,
			"keep in, on %s: never turned more than the lens's half width (at most %.1f of %.1f degrees)" % [
				screen, rad_to_deg(worst), rad_to_deg(lens_half)])
		_ok(behind <= lens_half + 0.0001 and behind > lens_half * 0.5,
			"keep in, on %s: for a scorer behind the camera, the lens's half width, not round to them (%.1f degrees)" % [
				screen, rad_to_deg(behind)])
	_ok(still, "keep in: a scorer in the picture leaves the camera on the celebration's middle")
	_ok(fits, "keep in: a scorer off its side, near enough, gets in the picture with room, as before")


## The replay's second angle (SoccerCamera._over_boards) at every goal of a few matches, at both ends, as the watch
## plays it (0.45 speed, 60 frames a second) on every shape of screen: none of the advertising boards behind the goal
## is in the picture, nor the rail behind them (their places: tools/build_stadium.gd); the ball is in it nearly always
## (a fast ball may cross an upright phone's narrow picture ahead of the camera's turn), and, once it lies in the net,
## above the watch's controls; the scorer is in it until the goal, and the keeper.
func _second_angle() -> void:
	var plans: Array[SoccerPlan] = []
	for size: int in [3, 5, 7]:
		for seed in range(1, 4):
			var p := SoccerPlan.new()
			p.build(SoccerTimeline.from_dict(SoccerStandIn.new().make({"people": PEOPLE, "size": size, "seed": seed,
				"at": 1893456000.0})))
			plans.append(p)
	var screens := {"16:9": 16.0 / 9.0, "4:3": 4.0 / 3.0, "a phone held sideways": 915.0 / 412.0,
		"an upright iPad": 0.75, "an upright phone": 412.0 / 915.0}
	for screen: String in screens:
		var aspect: float = screens[screen]
		var ends := {}
		var n := 0
		var ball := 0
		var scorer := 0
		var scorer_n := 0
		var whole := 0
		var whole_n := 0
		var lowest := 0.0
		var boards := ""
		for plan in plans:
			for g in plan.tl.goals():
				var goal := plan.goal_of(g.side, g.t)
				var gs := signf(goal.x)
				ends[gs] = true
				var by := -1
				for i in plan.players.size():
					if plan.players[i].id == g.by:
						by = i
				var cam := SoccerCamera.new(plan)
				cam.set_replay(goal, g.t - SoccerWatch.REPLAY_BEFORE, g.t + SoccerWatch.REPLAY_AFTER)
				var dt := SoccerWatch.REPLAY_SLOW / 60.0
				var t := g.t - SoccerWatch.REPLAY_BEFORE
				while t < g.t + SoccerWatch.REPLAY_AFTER:
					t += dt
					var f := cam.frame(t, dt, aspect)
					if cam._replay_angle == 0:
						continue
					n += 1
					var eye := (f.transform as Transform3D).affine_inverse()
					var up := tan(deg_to_rad(float(f.fov)) * 0.5)
					var edge := Vector2(up * aspect, up)
					var b := _in_picture(eye, edge, plan.ball(t))
					ball += int(absf(b.x) <= 1.0 and absf(b.y) <= 1.0)
					if t > g.t + 0.4:
						lowest = minf(lowest, b.y)
					if by >= 0 and t < g.t:
						scorer_n += 1
						var p2 := plan.pos(by, t)
						var s := _in_picture(eye, edge, Vector3(p2.x, 0.7, p2.y))
						scorer += int(absf(s.x) <= 1.0 and absf(s.y) <= 1.0)
					for i in plan.players.size():
						var p3 := plan.pos(i, t)
						var feet := _in_picture(eye, edge, Vector3(p3.x, 0.0, p3.y))
						if absf(feet.x) <= 1.0 and absf(feet.y) <= 1.0:
							whole_n += 1
							whole += int(_in_picture(eye, edge, Vector3(p3.x, 1.5, p3.y)).y <= 1.0)
					if n % 4 != 0 or not boards.is_empty():
						continue
					for k in 37:
						for at: Vector2 in [Vector2(1.55, 0.79), Vector2(1.67, 0.79), Vector2(1.8, 0.97)]:
							var q := _in_picture(eye, edge, Vector3(gs * (plan.L + at.x), at.y, -9.0 + 0.5 * k))
							if absf(q.x) <= 1.0 and absf(q.y) <= 1.0:
								boards = "a goal at %.1f s: %.2f m high, %.2f m behind the line, %.2f s from the goal" % [
									g.t, at.y, at.x, t - g.t]
		_ok(ends.size() == 2 and n > 1000, "the replay's second angle, %s: goals at both ends (%d frames)" % [screen, n])
		_ok(boards.is_empty(), "%s: no board or rail in the picture (%s)" % [screen, boards])
		_ok(ball >= n * (0.99 if aspect > 0.7 else 0.95), "%s: the ball in the picture (%.1f %% of the frames)" % [screen, 100.0 * ball / n])
		_ok(lowest > -0.85, "%s: the ball in the net stays above the controls (lowest %.2f)" % [screen, lowest])
		_ok(scorer >= scorer_n * 0.97, "%s: the scorer in the picture until the goal (%.1f %%)" % [screen, 100.0 * scorer / maxi(1, scorer_n)])
		_ok(whole >= whole_n * 0.97, "%s: the players' heads in the picture with their feet (%.1f %%)" % [screen, 100.0 * whole / maxi(1, whole_n)])


## Where a point is in a camera's picture: x from -1 (left) to 1 (right), y from -1 (its foot) to 1 (its top); far out
## (9) behind the camera. `eye`: the world seen from the camera; `edge`: the tangents of the lens's half angles.
static func _in_picture(eye: Transform3D, edge: Vector2, q: Vector3) -> Vector2:
	var l := eye * q
	return Vector2(l.x / -l.z / edge.x, l.y / -l.z / edge.y) if l.z < -0.05 else Vector2(9.0, 9.0)


## One plan's scorers through their goals and celebrations, frame by frame (1/60 s) as the watch shows them: the main
## camera, then the close-up (from GOAL_WIDE after the goal), for a wide picture and an upright phone's. The worst kept in
## `worst` ([degrees, where]): turn (the most a scorer turns in a frame, from 1.6 s before the celebration to 0.6 s
## into it), off (how far the camera is off their front, seen from where they are, from its start to its end; the
## airplane only near where its loop starts and ends), side (the same for a backflip); and runin ([how far from the
## middle of the picture to its edge, where]: the scorer's feet and head from the cut to the celebration's camera to
## its start, as they run into it).
func _filmed(plan: SoccerPlan, label: String, worst: Dictionary, seen: Dictionary) -> void:
	var v := SoccerMatchView.new()
	add_child(v)
	v.setup(plan, null)
	var dt := 1.0 / 60.0
	var aspects: Array[float] = [16.0 / 9.0, 824.0 / 1830.0]
	for c: Dictionary in plan.celebrations:
		var p := int(c.p)
		var r: SoccerMatchView.Rig = v.rigs[p]
		var tg := float(c.goal)
		var t0 := float(c.t0)
		var t1 := float(c.t1)
		var style := "plain" if String(c.style).is_empty() else String(c.style)
		seen[style] = int(seen.get(style, 0)) + 1
		var where := "%s, %s's %s after the goal at %.1f" % [label, plan.players[p].id, style, tg]
		var cams: Array[SoccerCamera] = [SoccerCamera.new(plan), SoccerCamera.new(plan)]
		var t := minf(t0 - 1.7, tg + 0.2)
		v.show_at(t, 0.0)
		var yaw := r.yaw
		while t < t1:
			t += dt
			v.show_at(t, dt)
			if t >= t0 - 1.6 and t <= t0 + 0.6:
				_worst(worst, "turn", absf(rad_to_deg(angle_difference(yaw, r.yaw))), where)
			yaw = r.yaw
			var close := t >= tg + SoccerWatch.GOAL_WIDE
			var k := (t - t0) / maxf(0.01, t1 - t0)
			for j in 2:
				cams[j].cut("close" if close else "wide", p if close else -1)
				var fr := cams[j].frame(t, dt, aspects[j])
				var at := (fr.transform as Transform3D).origin
				var p2 := plan.pos(p, t)
				if close and k < 0.0:
					for y: float in [0.1, 1.3]:
						_worst(worst, "runin", _across(fr.transform, float(fr.fov), aspects[j], Vector3(p2.x, y, p2.y)),
							where + (" (phone)" if j == 1 else "") + " at +%.2f s" % (t - tg))
				if not close or k < 0.0 or k > 1.0 or (style == "airplane" and k > 0.1 and k < 0.9):
					continue
				var off := absf(rad_to_deg(Vector2(sin(r.yaw), cos(r.yaw)).angle_to(Vector2(at.x - p2.x, at.z - p2.y))))
				_worst(worst, "side" if style == "backflip" else "off", off, where + (" (phone)" if j == 1 else ""))
	v.queue_free()
	await get_tree().process_frame


static func _worst(worst: Dictionary, key: String, deg: float, where: String) -> void:
	if deg > float((worst.get(key, [0.0, ""]) as Array)[0]):
		worst[key] = [deg, where]


## How far a point is from the middle of a camera's picture toward its edge (1 at the edge, more outside it; INF behind
## the camera), for a camera at `cam` with a lens of `fov` (vertical, degrees) on a picture of `aspect`.
static func _across(cam: Transform3D, fov: float, aspect: float, q: Vector3) -> float:
	var l := cam.affine_inverse() * q
	if l.z > -0.05:
		return INF
	var ty := tan(deg_to_rad(fov) * 0.5)
	return maxf(absf(l.x / -l.z) / (ty * aspect), absf(l.y / -l.z) / ty)


# --- the watch: the soccer demo's last match --------------------------------------------------------------------------

func _watch() -> void:
	_ok(Feed.load_file("res://demo/soccer.json") == OK, "the soccer demo loads")
	var shop: Dictionary = Feed.snapshot.get("shop", {})
	var cat := OfficeItems.catalog(shop)
	var worn := {}
	for id: String in ["ana", "ben", "gus"]:
		worn[id] = Celebrate.act_of(shop["inventory"].get(id, {}).get("worn", {}), cat)
	_eq(worn, {"ana": "airplane", "ben": "knee-slide", "gus": ""}, "in the demo ana wears the airplane, ben the knee slide")
	var w := SoccerWatch.new()
	add_child(w)
	w.open({"defer": false})
	_eq(w.tl.id, "wk_20300105T1000Z", "the watch plays the demo's last match: the engine's")
	var styles := {}
	for g in w.tl.goals():
		var cel := w.plan.celebration_at(g.t + 0.05)
		styles["%s %s" % [g.by, "plain" if cel.is_empty() or String(cel.style).is_empty() else String(cel.style)]] = true
		if _verbose and not cel.is_empty():
			print("goal %.1f %s: %s from %.2f to %.2f at %s (close %.1f s)" % [g.t, g.by, cel.style, float(cel.t0), float(cel.t1),
				cel.centre, w.close_for(g.t)])
	if _verbose:
		for h: Dictionary in w.plan.headers:
			print("header %.1f %s" % [float(h.t), w.plan.players[int(h.p)].id])
	_ok(styles.has("ana airplane") and styles.has("ben knee-slide") and styles.has("gus plain"),
		"its scorers: ana's airplane, ben's knee slide, gus's plain cheer (%s)" % [styles.keys()])
	var g: SoccerTimeline.Moment = null
	for m in w.tl.goals():
		if m.by == "ana" and g == null:
			g = m
	if not _ok(g != null, "ana scores"):
		w.queue_free()
		return
	var p := w.plan.index_of("ana")
	var cel := w.plan.celebration_at(g.t + 0.05)
	var t0 := float(cel.t0)
	var t1 := float(cel.t1)
	var r: SoccerMatchView.Rig = w.view.rigs[p]
	# any time: forward into it, back out of it, the middle again
	w.seek((t0 + t1) * 0.5)
	_ok(r.cele != null and r.cele.active and r.cele.act == "airplane" and absf(r.cele.t - ((t0 + t1) * 0.5 - t0)) < 0.001,
		"her airplane plays at the plan's time")
	_eq([w.director.shot, w.director.subject], ["close", p], "the camera is on her, close")
	var c2: Vector2 = cel.centre
	var centre := (w.view.get_parent() as Node3D).global_transform * Vector3(c2.x, 0.95, c2.y)
	var fwd := -w.cam.global_transform.basis.z
	_ok(fwd.dot((centre - w.cam.global_position).normalized()) > 0.999 and w.cam.global_position.distance_to(centre) < 11.0,
		"framing the ground her celebration covers")
	# all of each one's way over the ground in the picture (from the front: _fronts)
	var whole := true
	var frame := (w.view.get_parent() as Node3D).global_transform
	for gm in w.tl.goals():
		var c := w.plan.celebration_at(gm.t + 0.05)
		if c.is_empty():
			continue
		w.seek((float(c.t0) + float(c.t1)) * 0.5)
		var act := w.plan.acts_of(int(c.p)).filter(func(a: SoccerPlan.Act) -> bool: return a.kind == "celebration" and absf(a.t - float(c.t0)) < 0.001)
		for i in 5:
			var p2 := Vector2(c.from) + SoccerPlan._turned(Celebrate.travel(String(c.style), float(i) / 4.0, act[0].room if not act.is_empty() else 1.0), Vector2(c.dir))
			for y: float in [0.1, 1.3]:
				whole = whole and w.cam.is_position_in_frustum(frame * Vector3(p2.x, y, p2.y))
	_ok(whole, "each celebration with all of its way over the ground in the picture")
	# as close as that allows, on an upright phone too
	var near := INF
	var phone := true
	var wide_arms := true
	var was := w.vp.size
	for size: Vector2i in [was, Vector2i(824, 1830)]:
		w.vp.size = size
		for gm in w.tl.goals():
			var c := w.plan.celebration_at(gm.t + 0.05)
			if c.is_empty():
				continue
			w.seek((float(c.t0) + float(c.t1)) * 0.5)
			var cc: Vector2 = c.centre
			if size == was and String(c.style).is_empty():
				near = minf(near, (frame.affine_inverse() * w.cam.global_position - Vector3(cc.x, 0.95, cc.y)).length())
			# each point of its way, from the feet to the head, and the arms out wide either side (on both screens)
			var across := w.cam.global_transform.basis.x * 0.7
			for q: Vector2 in c.run:
				for y: float in [0.1, 1.3]:
					phone = phone and (size == was or w.cam.is_position_in_frustum(frame * Vector3(q.x, y, q.y)))
				var arms := frame * Vector3(q.x, 1.1, q.y)
				wide_arms = wide_arms and w.cam.is_position_in_frustum(arms + across) and w.cam.is_position_in_frustum(arms - across)
	w.vp.size = was
	_ok(near < 6.0, "a plain cheer on the spot: close (%.1f m)" % near)
	_ok(phone, "on an upright phone all of each one in the picture too")
	_ok(wide_arms, "arms out wide in the picture too, on both screens")
	# paused in one, the phone turned upright: the camera goes straight to the phone's place
	w.seek(t0 + 0.2)
	w.paused = true
	w.vp.size = Vector2i(824, 1830)
	w._process(1.0 / 60.0)
	var turned := true
	var side := w.cam.global_transform.basis.x * 0.7
	for q: Vector2 in cel.run:
		var arms2 := frame * Vector3(q.x, 1.1, q.y)
		turned = turned and w.cam.is_position_in_frustum(arms2 + side) and w.cam.is_position_in_frustum(arms2 - side)
	_ok(turned, "paused, then the phone turned upright: all of it still in the picture")
	w.vp.size = was
	w.paused = false
	w.seek(g.t - 2.0)
	_ok(not r.cele.active, "before it, it is off")
	w.seek(t0 + 0.3)
	_ok(r.cele.active and absf(r.cele.t - 0.3) < 0.001, "and on again, from its start, after a seek back")
	# the close-up lasts to just after it ends, then the replay
	var close := w.close_for(g.t)
	_ok(is_equal_approx(close, clampf(t1 - g.t + 0.4, SoccerWatch.CELEBRATE, SoccerWatch.CELEBRATE_MAX)),
		"up close until just after it ends (%.1f s after the goal)" % close)
	_eq([w._shot_at(t1 - 0.1)[0], w._shot_at(g.t + close + 0.1)[0]], ["close", "wide"], "close through it, wide after")
	w.seek(g.t - 1.0)
	var replay_at := -1.0
	var steps := 0
	while steps < 900 and replay_at < 0.0:
		w._process(1.0 / 30.0)
		steps += 1
		if w.in_replay():
			replay_at = w.t
	_ok(replay_at >= g.t + close - 0.05 and replay_at < g.t + close + 0.2, "then the replay (%.2f after the goal)" % (replay_at - g.t))
	# slow motion: the celebration follows the shown time
	w.seek(t0 + 0.5)
	w.speed = 0.25
	for i in 12:
		w._process(1.0 / 30.0)
	_ok(absf(r.cele.t - (w.shown - t0)) < 0.001 and w.shown < t0 + 0.5 + 0.2, "in slow motion too (%.2f)" % r.cele.t)
	# a cross's kick heard when the crosser kicks it (they take it on first), not at the timeline's cross before that
	w.speed = 1.0
	var heard_ok := true
	for h: Dictionary in w.plan.headers:
		w.seek(float(h.pass) - 0.3)
		var heard: Array[float] = []
		var steps2 := 0
		while w.t < float(h.kick) + 0.1 and steps2 < 400:
			w._process(1.0 / 60.0)
			steps2 += 1
			if heard.is_empty() or heard[heard.size() - 1] != w.kick_heard:
				heard.append(w.kick_heard)
		heard_ok = heard_ok and heard.any(func(k: float) -> bool: return absf(k - float(h.kick)) < 0.001)
		if float(h.kick) > float(h.pass) + 0.05:
			heard_ok = heard_ok and not heard.any(func(k: float) -> bool: return absf(k - float(h.pass)) < 0.001)
		if _verbose:
			print("cross %.2f, kicked %.2f, header %.2f: heard %s" % [float(h.pass), float(h.kick), float(h.t), heard])
	_ok(w.plan.headers.size() > 0 and heard_ok, "a cross's kick heard when the crosser kicks it (%d)" % w.plan.headers.size())
	w.queue_free()
	await get_tree().process_frame


## One cut after each goal, as a viewer sees it (the watch at 60 fps on a wide picture, from the goal to the replay; a
## cut is a change of shot or the camera jumping over 0.5 m in a frame): from the main camera to the scorer's
## celebration camera, GOAL_WIDE after the goal and before their celebration starts, so it films them running into it too.
## In stand-in matches and the engine's (quick restarts); the scorer in the picture from that cut on.
func _cuts() -> void:
	_ok(Feed.load_file("res://demo/soccer.json") == OK, "the soccer demo loads")
	var runs: Array = []
	for seed in range(1, 7):
		runs.append(["seed %d" % seed, SoccerWatch.stand_in_match({"size": 5, "seed": seed})])
	var f := FileAccess.open("res://tests/soccer_engine_match.json", FileAccess.READ)
	if f != null:
		runs.append(["the engine's match", JSON.parse_string(f.get_as_text())])
	for id: String in ["wk_20300105T1000Z", "wk_20300102T1930Z"]:
		runs.append([id, SoccerWatch.find_match(id)])
	var stand_in_goals := 0
	var engine_goals := 0
	var not_one: Array[String] = []
	var unseen: Array[String] = []
	var late: Array[String] = []
	for run: Array in runs:
		var w := SoccerWatch.new()
		add_child(w)
		w.open({"match": run[1], "defer": false})
		w.vp.size = Vector2i(1600, 900)
		var frame := (w.view.get_parent() as Node3D).global_transform
		for c: Dictionary in w.plan.celebrations:
			var tg := float(c.goal)
			var p := int(c.p)
			var where := "%s, the goal at %.1f" % [run[0], tg]
			w.seek(tg - 0.3)
			var shot := [w.director.shot, w.director.subject]
			var at := w.cam.global_position
			var cuts: Array[float] = []
			var out: Array[float] = []   # when the scorer is out of the picture (after the goal)
			var steps := 0
			while not w.in_replay() and steps < 900:
				w._process(1.0 / 60.0)
				steps += 1
				var now := [w.director.shot, w.director.subject]
				if w.shown >= tg and (now != shot or w.cam.global_position.distance_to(at) > 0.5):
					cuts.append(snappedf(w.shown - tg, 0.01))
				shot = now
				at = w.cam.global_position
				if not cuts.is_empty() and not w.in_replay() and w.shown <= float(c.t1):
					var p2 := w.plan.pos(p, w.shown)
					for y: float in [0.1, 1.3]:
						if not w.cam.is_position_in_frustum(frame * Vector3(p2.x, y, p2.y)):
							out.append(snappedf(w.shown - tg, 0.01))
			if String(run[0]).begins_with("seed"):
				stand_in_goals += 1
			else:
				engine_goals += 1
			if float(c.t0) - tg < SoccerWatch.GOAL_WIDE + 0.1 or (not cuts.is_empty() and absf(cuts[0] - SoccerWatch.GOAL_WIDE) > 0.05):
				late.append("%s: from +%.2f s, the cut at %s" % [where, float(c.t0) - tg, cuts])
			if cuts.size() != 1:
				not_one.append("%s: cuts at +%s s" % [where, cuts])
			if not out.is_empty():
				unseen.append("%s: +%s to +%s s" % [where, out[0], out[out.size() - 1]])
			if _verbose:
				print("%s (celebration from +%.2f s): cuts at %s%s" % [where, float(c.t0) - tg, cuts,
					"" if out.is_empty() else "; out of the picture +%s to +%s s" % [out[0], out[out.size() - 1]]])
		w.queue_free()
		await get_tree().process_frame
	_ok(stand_in_goals > 0 and engine_goals > 0 and not_one.is_empty(),
		"one cut after each goal, to the scorer's celebration (%d stand-in and %d engine goals; %s)" % [stand_in_goals,
		engine_goals, not_one])
	_ok(late.is_empty(), "the cut comes %.1f s after the goal, and the celebration starts after it (%s)" % [SoccerWatch.GOAL_WIDE, late])
	_ok(unseen.is_empty(), "the scorer in the picture from that cut to the celebration's end (%s)" % [unseen])


# --- helpers -----------------------------------------------------------------------------------------------------------

## A shop where these people wear a celebration (each the next of the three; gus none), or all the same one.
func _shop(ids: Array, all := "") -> Dictionary:
	var inv := {}
	var i := 0
	for id: String in ids:
		if id == "gus":
			continue
		inv[id] = {"worn": {"celebration": all if not all.is_empty() else String(CATALOG[i % 2]["id"]) if i % 3 != 2 else "move-backflip"}}
		i += 1
	return {"catalog": CATALOG, "inventory": inv}


func _bot(cast: String) -> OfficeCharacter:
	var c := OfficeCharacter.new()
	add_child(c)
	c.set_process(false)
	var ok := c.setup({"id": cast, "avatar": {"cast": "%s:%s" % [PACK, cast]}}, PackIndex.character(PACK, cast), PackIndex.pack_dir(PACK))
	_ok(ok, "the %s character loads" % cast)
	return c


func _eq(got: Variant, want: Variant, what: String) -> void:
	_ok(got == want, "%s (got %s, want %s)" % [what, got, want])


func _ok(ok: bool, what: String) -> bool:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)
	return ok
