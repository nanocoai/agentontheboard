class_name PitchPractice
extends Node3D
## The soccer club's practice on its pitch (SoccerLifeCrowd, from the plan's pitch: LifePlan._pitch_of): penalties at
## the east goal (a keeper and up to three who shoot in turn from a short queue), passes in pairs, keep-ups, and sprints
## along the far side line. The people are the club's own robots: one who stands at their drill's place
## (LifeCrowd.at_court) is lent by the crowd (WorldCrowd.hold_for, "life"), and this moves them by the server's clock
## with the character kit's moves: a shot, a pass, the keeper's stance, a dive, a catch, the ball held, a throw, a jog,
## a sprint, a cheer. Two have no clip of their own and a stand-in plays: a kick for each touch of keep-ups, a lunge to
## pick up the ball. What happens is the plan's (LifePlan.penalty: who shoots, where, a goal, a save or off the post;
## keepup_runs; sprint_s): the same on every screen at the same time. Who comes on in the middle of a drill jogs to
## where it has them. When a drill ends its people stand where it left them and the crowd walks them on
## (release_for); a match that takes one of them (hold "match") has them at once, as they are.
## This node is the pitch's child: its points are the pitch's own (SoccerWorld, "the pitch's frame"). A drill's ball
## (the penalties', a pair's, keep-ups'; five at most) is drawn as the match ball, with its soft shadow, and shows once
## all of the drill's people are on; no lights and no particles. Nothing is done while no drill is on.

const BALLS_MOST := 5
const CATCH_UP := 0.25     ## a clock that is behind goes this much faster until it is right
const JUMP := 2.0          ## and jumps when it is further off than this (s)
const EASE_SPEED := 2.5   ## who comes on in the middle of a drill jogs to where it has them at this pace (m/s)
## A penalty's turn (LifePlan.PEN_S), in seconds into it: the shooter waits at the run-up, runs to the ball and kicks
## it at KICK; it flies FLIGHT; the keeper dives (or catches in the middle) from DIVE_AT. After a goal the keeper walks
## into the goal for the ball (FETCH), bends for it (PICK: a lunge, the stand-in for a pick-up) and walks back with it
## (BACK_IN); after a save they hold it. Then the throw back to the spot (THROW: the ball leaves the hands 0.4 s in and
## flies BACK). Off the post, the ball comes back out to the spot by itself. Meanwhile the queue moves up (MOVE).
const KICK := 1.5
const RUN_UP := 0.6
const FLIGHT := 0.42
const DIVE_AT := 1.15
const DIVE_S := 1.9               ## the dive's clip, down and up again
const DIVE_SLIDE := 0.3           ## a dive takes the keeper this far to the side (m)
const REACH := 0.85               ## and their hands this far from their feet, along their body (m)
const FETCH := Vector2(3.05, 3.45)
const PICK := 3.45
const BACK_IN := Vector2(4.35, 4.9)
const THROW := 4.9
const RELEASE := 0.4
const BACK := 0.55
const MOVE := Vector2(2.7, 5.2)
const JOG_FROM := 3.0             ## who moves further than this between two places jogs (m)
const FIRST_PASS := 0.5    ## s from a pair's start to its first pass
const ROLL := 1.3          ## a pass rolls this long to the other of the pair (s)
const DROP := 0.35         ## keep-ups: the ball falls from the hands to the foot (s)
const KEEPUP_YAW := 0.75   ## who does keep-ups faces the near side (the main camera's), in the pitch's frame
const SPRINT_WAIT := 1.2   ## a sprinter waits this long at the start, and a little less at the end (s)
const FOOT := 0.35         ## the ball this far before a foot (m)
const CHEST := 0.95        ## the ball held at the chest (m over the ground)
const R := SoccerPlan.BALL_R

var _ball_mat: ShaderMaterial          ## the match ball's look, one for all the practice's balls
var _shadow_mat: StandardMaterial3D    ## and its soft shadow

var world: SoccerWorld
var crowd: LifeCrowd
var places: Dictionary = {}    ## the drills' places in the pitch's frame (places_of)
var _wanted: Array = []        ## the drills the plan asks for on this screen: groups (LifePlan.group_of)
var _drills: Dictionary = {}   ## a group's id -> {g, t0, ball, runs, sprint, ri, pk_n, pk}
var _claimed: Dictionary = {}  ## person id -> the id of their drill
var _ease: Dictionary = {}     ## person id -> [where they stood (the pitch's frame), when they came on (drill clock)]: they
                               ## jog from there to where the drill has them, at EASE_SPEED
var _acts: Dictionary = {}     ## person id -> the one-shot move playing now, by its moment ("pen:4:shoot")
var _spare: Array[Node3D] = [] ## balls out of play
var _clock := NAN              ## the server's time less this device's ticks (s), smoothed (SoccerLive's way)
var _now := 0.0                ## the drills' clock: the server's time (s)
var _yaw0 := 0.0               ## the pitch's turn in the world


func setup(w: SoccerWorld, by: LifeCrowd) -> void:
	world = w
	crowd = by
	places = places_of(w.area)
	_yaw0 = w.pitch.rotation.y if w.pitch != null else float(w.area.get("yaw", 0.0))   # as SoccerLive._place turns its players


## The drills' places in the pitch's frame, from its match_area (SoccerWorld.read_area): the keeper on the east goal's
## line, the penalty spot, the shooter's run-up behind it and the queue's two places by the penalty area; two lanes of
## passes and two places for keep-ups on the east half, and two lanes of sprints along the far side line. "look": where
## who waits for a drill looks (LifeCrowd._court_c).
static func places_of(area: Dictionary) -> Dictionary:
	var gx := float((area.get("goal_b", Vector3(15, 0, 0)) as Vector3).x)
	var hw := float((area.get("size", Vector2(30, 20)) as Vector2).y) / 2.0
	var goal: Vector3 = area.get("goal", Vector3(2.4, 1.7, 1.0))
	var spot := Vector3(gx - float(area.get("penalty_spot", 4.0)), 0, 0)
	return {
		"goal_x": gx,
		"post": goal.x / 2.0,
		"keeper": Vector3(gx - 0.45, 0, 0),
		"spot": spot,
		"run_up": spot + Vector3(-1.4, 0, -0.75),
		"queue": [spot + Vector3(-2.5, 0, 2.3), spot + Vector3(-3.2, 0, 3.0)],
		"passes": [[Vector3(gx * 0.2, 0, -hw * 0.56), Vector3(gx * 0.57, 0, -hw * 0.56)],
			[Vector3(gx * 0.22, 0, hw * 0.55), Vector3(gx * 0.56, 0, hw * 0.55)]],
		"keepups": [Vector3(gx * 0.84, 0, hw * 0.62), Vector3(gx * 0.38, 0, hw * 0.16)],
		"sprints": [[Vector3(gx * 0.1, 0, -hw * 0.87), Vector3(gx * 0.86, 0, -hw * 0.87)],
			[Vector3(gx * 0.1, 0, -hw * 0.77), Vector3(gx * 0.86, 0, -hw * 0.77)]],
		"look": Vector3(gx * 0.6, 0, 0),
	}


## The drills to draw now (groups of the plan's pitch, LifePlan.group_of); [] for none. The same drill (its id) goes on
## where it is.
func practise(drills: Array) -> void:
	_wanted = drills


## Who is in a drill now (lent to it).
func players_now() -> Array:
	return _claimed.keys()


## A drill's people (the plan's order: the penalties' keeper first), by its id; [] for none.
func ids_of(key: String) -> Array:
	for g: Dictionary in _wanted:
		if String(g["id"]) == key:
			return g["ids"]
	return (_drills.get(key, {}).get("g", {}) as Dictionary).get("ids", [])


## Where a person's drill has them now, in the world: {position, facing}; {} for one in no drill.
func start_of(id: String) -> Dictionary:
	for g: Dictionary in _wanted:
		if (g["ids"] as Array).has(id):
			var d: Dictionary = _drills.get(String(g["id"]), {})
			if d.is_empty():
				d = _drill(g)
			var p := _pose_of(d, id, _clock_now())
			return {"position": world.to_world(p["pos"]), "facing": _yaw0 + float(p["yaw"])}
	return {}


## The drills worth a look (LifeWatch, through LifeCrowd.watch_spots): {key, at, dist, who, weight}, once their people
## are on: the penalties, then the pairs, then keep-ups and sprints.
func watch_spots() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for key: String in _drills:
		var d: Dictionary = _drills[key]
		var ids: Array = d["g"]["ids"]
		if not _all_on(ids):
			continue
		var lane := int(d["g"].get("lane", 0)) % 2
		match String(d["g"]["kind"]):
			"pen":
				out.append({"key": "pen", "at": world.to_world((places["spot"] as Vector3).lerp(places["keeper"], 0.4)),
					"dist": 12.0, "who": String(ids[0]), "weight": 10 + ids.size()})
			"pass":
				var lane_at: Array = places["passes"][lane]
				out.append({"key": "pass:%d" % lane, "at": world.to_world((lane_at[0] as Vector3).lerp(lane_at[1], 0.5)),
					"dist": 10.0, "who": String(ids[0]), "weight": 6})
			"keepup":
				out.append({"key": "keepup:%d" % lane, "at": world.to_world(places["keepups"][lane]), "dist": 7.0,
					"who": String(ids[0]), "weight": 3})
			"sprint":
				var lane_at: Array = places["sprints"][lane]
				out.append({"key": "sprint:%d" % lane, "at": world.to_world((lane_at[0] as Vector3).lerp(lane_at[1], 0.5)),
					"dist": 13.0, "who": String(ids[0]), "weight": 2})
	return out


func _all_on(ids: Array) -> bool:
	for id: Variant in ids:
		if not _claimed.has(String(id)):
			return false
	return true


func _exit_tree() -> void:
	for key: String in _drills.keys():
		_end(key, false)


# --- every frame -------------------------------------------------------------------------------------------------------

func _process(delta: float) -> void:
	if world == null or crowd == null:
		return
	if _wanted.is_empty() and _drills.is_empty():
		_clock = NAN
		return
	_now = _tick(delta)
	var keep := {}
	for g: Dictionary in _wanted:
		keep[String(g["id"])] = g
	for key: String in _drills.keys():
		if not keep.has(key):
			_end(key)
	for key: String in keep:
		if not _drills.has(key):
			_drills[key] = _drill(keep[key])
			if String(keep[key]["kind"]) != "sprint":
				_drills[key]["ball"] = _take_ball()
	for key: String in _drills:
		_claim(key)
		_draw(key)


## The drills' clock: the server's time, smoothed so it never runs back (Feed.now can step back by up to a second when
## a whole snapshot comes) and catches up softly; a jump of more than JUMP is taken at once. A clock that stands still
## (Feed.held) is taken as it is.
func _tick(delta: float) -> float:
	var at := Feed.now() - Time.get_ticks_msec() / 1000.0
	if is_nan(_clock) or absf(at - _clock) > JUMP:
		_clock = at
	else:
		_clock = maxf(_clock, minf(at, _clock + delta * CATCH_UP))
	return _clock_now()


func _clock_now() -> float:
	if not is_nan(Feed.held):
		return Feed.held
	return (Time.get_ticks_msec() / 1000.0 + _clock) if not is_nan(_clock) else Feed.now()


## A drill as this draws it: its group, its start (unix s), and what the plan says of it once (keep-ups' runs, the
## sprinter's time).
func _drill(g: Dictionary) -> Dictionary:
	var d := {"g": g, "t0": float(int(g["first"]) * LifePlan.SLOT_S), "ball": null, "runs": [], "sprint": 2.4, "ri": 0,
		"pk_n": -1, "pk": {}}
	var plan := crowd.plan if crowd != null and crowd.plan != null else ClubLife.plan()
	match String(g["kind"]):
		"keepup":
			d["runs"] = plan.keepup_runs(g, float((int(g["end"]) - int(g["first"])) * LifePlan.SLOT_S) + 60.0)
		"sprint":
			d["sprint"] = plan.sprint_s(String(g["ids"][0]), int(g["first"]))
	return d


## The drill's people who stand at its place come on: the crowd lends them, and they walk from there to where the drill
## has them now.
func _claim(key: String) -> void:
	var d: Dictionary = _drills[key]
	for id: Variant in d["g"]["ids"]:
		var pid := String(id)
		if _claimed.has(pid) or not crowd.at_court(pid):
			continue
		var c: OfficeCharacter = world.characters.get(pid)
		if c == null:
			continue
		_claimed[pid] = key
		_ease[pid] = [world.to_pitch(c.global_position), _now]
		crowd.hold_for([pid], "life")
		c.settle_turn = false
		c.asleep = false


## A drill is over (or the practice stops): its people stand where it left them, and the crowd walks them on.
## `walk_on` false (the pitch is going away with its world) only lets them go.
func _end(key: String, walk_on := true) -> void:
	var d: Dictionary = _drills.get(key, {})
	_drills.erase(key)
	var ids: Array = []
	for id: String in _claimed.keys():
		if _claimed[id] == key:
			_claimed.erase(id)
			_let_go(id)
			ids.append(id)
	var ball: Node3D = d.get("ball")
	if ball != null:
		ball.visible = false
		_spare.append(ball)
	if walk_on and not ids.is_empty() and is_instance_valid(crowd):
		crowd.release_for(ids, "life")


## Back to a plain robot: upright, on the ground, its own walk.
func _let_go(id: String) -> void:
	_ease.erase(id)
	_acts.erase(id)
	var c: OfficeCharacter = world.characters.get(id) if world != null else null
	if c == null or not is_instance_valid(c):
		return
	c.rotation.x = 0.0
	c.rotation.z = 0.0
	if world.pitch != null:
		c.global_position.y = world.to_world(world.to_pitch(c.global_position) * Vector3(1, 0, 1)).y
	c.rush = 1.0
	c.play(c.base_move)


func _draw(key: String) -> void:
	var d: Dictionary = _drills[key]
	var ids: Array = d["g"]["ids"]
	var t := _now
	for id: Variant in ids:
		var pid := String(id)
		if _claimed.get(pid, "") != key:
			continue
		if crowd.held_by(pid, "match"):   # a match has them now: they leave the drill as they are
			_claimed.erase(pid)
			_let_go(pid)
			crowd.release_for([pid], "life")
			continue
		_put(pid, _pose_of(d, pid, t))
	var ball: Node3D = d.get("ball")
	if ball != null:
		ball.visible = _all_on(ids)
		if ball.visible:
			_put_ball(ball, _ball_of(d, t))


## Puts a person where their drill has them: in place (easing in after they came on), turned its way, with its move:
## a one-shot once a moment (shoot, pass, kick, dive, catch, throw, lunge), else the drill's own (idle, keeper, hold,
## cheer, walk, jog, sprint).
func _put(id: String, p: Dictionary) -> void:
	var c: OfficeCharacter = world.characters.get(id)
	if c == null:
		return
	var pos: Vector3 = p["pos"]
	var yaw := float(p["yaw"])
	var mv := String(p.get("move", "idle"))
	var e: Array = _ease.get(id, [])
	if not e.is_empty():
		var from: Vector3 = e[0]
		var far := from.distance_to(pos)
		var k := (_now - float(e[1])) * EASE_SPEED / maxf(far, 0.01)
		if k >= 1.0 or k < 0.0 or far < 0.05:
			_ease.erase(id)
		else:
			var to := pos
			pos = from.lerp(to, k)
			if far > 0.3 and String(p.get("act", "")).is_empty():
				mv = "jog"
				yaw = _yaw_to(from, to)
	var at := world.to_world(Vector3(pos.x, 0.0, pos.z))
	at.y += float(p.get("lift", 0.0))
	c.global_position = at
	c.rotation.y = _yaw0 + yaw
	c.rotation.z = float(p.get("roll", 0.0))
	var act := String(p.get("act", ""))
	if not act.is_empty():
		var aid := String(p.get("act_id", act))
		if String(_acts.get(id, "")) != aid:
			_acts[id] = aid
			if c.move == act and c.anim_tree != null:   # the same clip again: from its start
				c.play("idle" if act != "idle" else "walk")
				c.anim_tree.advance(0.0)
			c.play(act)
		return
	_acts.erase(id)
	c.play(mv)


func _put_ball(ball: Node3D, at: Vector3) -> void:
	var b := ball.get_node("Ball") as MeshInstance3D
	var was := b.position
	b.position = at
	var d := Vector3(at.x - was.x, 0.0, at.z - was.z)
	var moved := d.length()
	if moved > 0.0005 and moved < 2.0:   # it turns as it rolls (and keeps turning in the air)
		var axis := Vector3.UP.cross(d / moved).normalized()
		b.basis = (Basis(axis, moved / R) * b.basis).orthonormalized()
	var sh := ball.get_node("Shadow") as Node3D
	sh.position = Vector3(at.x, 0.03, at.z)
	sh.scale = Vector3.ONE * clampf(1.0 - (at.y - R) * 0.35, 0.45, 1.0)


# --- the drills -----------------------------------------------------------------------------------------------------------

## Where a drill has a person at time `t` (unix s): {pos (the pitch's frame, on the ground), yaw (the pitch's frame),
## move, act, act_id, lift, roll}.
func _pose_of(d: Dictionary, id: String, t: float) -> Dictionary:
	var tt := maxf(0.0, t - float(d["t0"]))
	match String(d["g"]["kind"]):
		"pen":
			return _pen_pose(d, id, tt)
		"pass":
			return _pass_pose(d, id, tt)
		"keepup":
			return _keepup_pose(d, tt)
		"sprint":
			return _sprint_pose(d, tt)
	return {"pos": Vector3.ZERO, "yaw": 0.0}


## Where the drill's ball is at time `t`, in the pitch's frame.
func _ball_of(d: Dictionary, t: float) -> Vector3:
	var tt := maxf(0.0, t - float(d["t0"]))
	match String(d["g"]["kind"]):
		"pen":
			return _pen_ball(d, tt)
		"pass":
			return _pass_ball(d, tt)
		"keepup":
			return _keepup_ball(d, tt)
	return Vector3(0, R, 0)


# --- penalties: the keeper on the goal line, a shooter at the ball, a queue by the penalty area ---------------------------

## The penalty of turn `n` (LifePlan.penalty), once a turn.
func _kick(d: Dictionary, n: int) -> Dictionary:
	if int(d["pk_n"]) != n:
		var plan := crowd.plan if crowd != null and crowd.plan != null else ClubLife.plan()
		d["pk"] = plan.penalty(d["g"], n)
		d["pk_n"] = n
	return d["pk"]


## Where shooter `k` (of `m`) waits for turn `n`: the run-up for who shoots in it, else the queue's place in their
## order after them.
func _pen_place(m: int, k: int, n: int) -> Vector3:
	var j := posmod(k - n, m)
	return places["run_up"] if j == 0 else (places["queue"] as Array)[mini(j - 1, 1)]


## Between two places: a walk, or a jog when it is far ({pos, yaw, move} at `k`, 0 to 1).
static func _between(a: Vector3, b: Vector3, k: float) -> Dictionary:
	return {"pos": a.lerp(b, smoothstep(0.0, 1.0, k)), "yaw": _yaw_to(a, b),
		"move": "jog" if a.distance_to(b) > JOG_FROM else "walk"}


func _pen_pose(d: Dictionary, id: String, tt: float) -> Dictionary:
	var ids: Array = d["g"]["ids"]
	var n := floori(tt / LifePlan.PEN_S)
	var u := tt - n * LifePlan.PEN_S
	var pk := _kick(d, n)
	if String(ids[0]) == id:
		return _keeper_pose(n, u, pk)
	var m := maxi(1, ids.size() - 1)
	var k := maxi(0, ids.find(id) - 1)
	var here := _pen_place(m, k, n)
	var next := _pen_place(m, k, n + 1)
	var spot: Vector3 = places["spot"]
	var goal := Vector3(float(places["goal_x"]), 0, 0)
	if posmod(k - n, m) == 0:   # who shoots in this turn
		var at_ball := spot + Vector3(-FOOT, 0, -0.15)
		if u < KICK - RUN_UP:
			return {"pos": here, "yaw": _yaw_to(here, spot)}
		if u < KICK:
			var run := {"pos": here.lerp(at_ball, (u - KICK + RUN_UP) / RUN_UP), "yaw": _yaw_to(here, at_ball), "move": "jog"}
			if u >= KICK - 0.3:   # the shot's clip: the foot meets the ball at the kick
				run["act"] = "shoot"
				run["act_id"] = "pen:%d:shoot" % n
			return run
		if u < KICK + 0.55:
			return {"pos": at_ball, "yaw": _yaw_to(at_ball, goal), "act": "shoot", "act_id": "pen:%d:shoot" % n}
		if u < MOVE.x:
			return {"pos": at_ball, "yaw": _yaw_to(at_ball, goal),
				"move": "cheer" if String(pk.get("how", "")) == "goal" else "idle"}
		here = at_ball
	if u < MOVE.x or here.distance_to(next) < 0.05:
		return {"pos": here, "yaw": _yaw_to(here, spot)}
	if u < MOVE.y:
		return _between(here, next, (u - MOVE.x) / (MOVE.y - MOVE.x))
	return {"pos": next, "yaw": _yaw_to(next, spot)}


## The keeper: their stance on the line; for the kick a dive to the side they guessed (rolled on to it, as the match
## view rolls a keeper) or a catch in the middle. After a goal they fetch the ball from the net, after a save they hold
## it, and they throw it back to the spot. `hands`: where a ball they hold is.
func _keeper_pose(n: int, u: float, pk: Dictionary) -> Dictionary:
	var base: Vector3 = places["keeper"]
	var front := -PI / 2.0   # facing the pitch (-X)
	var how := String(pk.get("how", "goal"))
	var dive := int(pk.get("dive", 0))
	var chest := base + Vector3(-0.3, CHEST, 0)
	var tau := u - DIVE_AT
	if tau < 0.0:
		return {"pos": base, "yaw": front, "move": "keeper"}
	if dive != 0 and tau < DIVE_S:
		var a := 1.3 * _down(tau)
		var lift := 0.35 * sin(PI * clampf((tau - 0.12) / 0.5, 0.0, 1.0))
		var at := base + Vector3(0, 0, dive * DIVE_SLIDE * _out(tau))
		return {"pos": at, "yaw": front, "act": "dive", "act_id": "pen:%d:dive" % n, "lift": lift, "roll": -dive * a,
			"hands": at + Vector3(-0.3, maxf(R, lift + cos(a) * REACH), dive * sin(a) * REACH)}
	if dive == 0 and tau < 1.1:
		return {"pos": base, "yaw": front, "act": "catch", "act_id": "pen:%d:catch" % n, "hands": chest}
	if how == "goal" and u < THROW:
		var fetch := Vector3(float(places["goal_x"]) + 0.3, 0, int(pk.get("aim", 0)) * 0.7)
		var into := PI / 2.0   # facing the net (+X)
		if u < FETCH.x:
			return {"pos": base, "yaw": front, "move": "keeper"}
		if u < FETCH.y:
			return _between(base, fetch, (u - FETCH.x) / (FETCH.y - FETCH.x))
		if u < BACK_IN.x:   # down for the ball, up with it
			var low := fetch + Vector3(0.45, 0.3, 0)
			var up := fetch + Vector3(0.3, CHEST, 0)
			return {"pos": fetch, "yaw": into, "act": "lunge", "act_id": "pen:%d:pick" % n,
				"hands": low.lerp(up, smoothstep(PICK + 0.45, BACK_IN.x, u))}
		var back := _between(fetch, base, (u - BACK_IN.x) / (BACK_IN.y - BACK_IN.x))
		if u >= BACK_IN.y:
			back = {"pos": base, "yaw": front, "move": "hold"}
		back["hands"] = (back["pos"] as Vector3) + Vector3(sin(float(back["yaw"])) * 0.3, CHEST, cos(float(back["yaw"])) * 0.3)
		return back
	if how == "post":
		return {"pos": base, "yaw": front, "move": "keeper"}
	if u < THROW:
		return {"pos": base, "yaw": front, "move": "hold", "hands": chest}
	if u < THROW + 0.8:
		return {"pos": base, "yaw": front, "act": "throw", "act_id": "pen:%d:throw" % n, "hands": chest}
	return {"pos": base, "yaw": front, "move": "keeper"}


## How far out a dive is at `tau` s (0 to 1): out quickly, a while on the ground, and back to the middle as they get up.
static func _out(tau: float) -> float:
	return smoothstep(0.08, 0.45, tau) * (1.0 - smoothstep(1.25, 1.85, tau))


## How far on their side a diving keeper is at `tau` s (0 to 1; the match view's roll: SoccerMatchView).
static func _down(tau: float) -> float:
	return smoothstep(0.095, 0.38, tau) * (1.0 - smoothstep(1.18, 1.71, tau))


func _pen_ball(d: Dictionary, tt: float) -> Vector3:
	var n := floori(tt / LifePlan.PEN_S)
	var u := tt - n * LifePlan.PEN_S
	var pk := _kick(d, n)
	var spot: Vector3 = places["spot"] + Vector3(0, R, 0)
	if pk.is_empty() or u < KICK:
		return spot
	var gx := float(places["goal_x"])
	var how := String(pk["how"])
	var aim := int(pk["aim"])
	var high := bool(pk["high"])
	var target := Vector3(gx + 0.35, 1.15 if high else 0.35, aim * 0.75)
	if how == "save":   # into the keeper's hands, where they are as it comes
		target = _keeper_pose(n, KICK + FLIGHT, pk).get("hands", places["keeper"] + Vector3(-0.3, CHEST, 0))
	elif how == "post":
		target = Vector3(gx, 1.3 if high else 0.75, aim * (float(places["post"]) - 0.06))
	if u < KICK + FLIGHT:
		var k := (u - KICK) / FLIGHT
		return spot.lerp(target, k) + Vector3(0, (0.45 if high else 0.2) * 4.0 * k * (1.0 - k), 0)
	var v := u - KICK - FLIGHT
	if how == "post":   # off the post and back out to the spot, bouncing, then rolling to a stop
		var k := clampf(v / 1.6, 0.0, 1.0)
		var p := target.lerp(spot, 1.0 - (1.0 - k) * (1.0 - k))
		p.y = R + maxf(0.0, target.y - R) * (1.0 - k) * absf(cos(k * PI * 1.5))
		return p
	var pose := _keeper_pose(n, u, pk)
	if u >= THROW + RELEASE:   # thrown back to the spot
		return _thrown(_keeper_pose(n, THROW, pk).get("hands", spot), spot, u)
	if how == "save":
		return target.lerp(pose.get("hands", target), clampf(v / 0.15, 0.0, 1.0))
	var in_net := Vector3(gx + 0.85, R, aim * 0.8)
	if v < 0.3:   # into the net and down
		return target.lerp(in_net, v / 0.3)
	if u < PICK + 0.4 or not pose.has("hands"):
		return in_net
	return in_net.lerp(pose["hands"], smoothstep(PICK + 0.4, PICK + 0.5, u))


## The keeper's throw: from the hands, in an arc, to the spot (from its release, for BACK); then on the spot.
static func _thrown(from: Vector3, to: Vector3, u: float) -> Vector3:
	var k := clampf((u - THROW - RELEASE) / BACK, 0.0, 1.0)
	return from.lerp(to, k) + Vector3(0, 0.9 * 4.0 * k * (1.0 - k), 0)


# --- passes: two face each other and pass the ball along the ground -----------------------------------------------------

func _pass_ends(d: Dictionary) -> Array:
	return places["passes"][int(d["g"].get("lane", 0)) % 2]


func _pass_pose(d: Dictionary, id: String, tt: float) -> Dictionary:
	var ids: Array = d["g"]["ids"]
	var ends := _pass_ends(d)
	var i := maxi(0, ids.find(id))
	var me: Vector3 = ends[i % 2]
	var other: Vector3 = ends[(i + 1) % 2]
	var out := {"pos": me, "yaw": _yaw_to(me, other)}
	# the pass this one makes next, or makes now: the clip starts so the foot meets the ball at the pass's time
	var k := floori((tt - FIRST_PASS + 0.24) / LifePlan.PASS_S)
	if k >= 0 and k % 2 == i % 2 and tt - (FIRST_PASS + k * LifePlan.PASS_S) < 0.38:
		out["act"] = "pass"
		out["act_id"] = "pass:%d" % k
	return out


func _pass_ball(d: Dictionary, tt: float) -> Vector3:
	var ends := _pass_ends(d)
	var feet := [_foot(ends[0], ends[1]), _foot(ends[1], ends[0])]
	if tt < FIRST_PASS:
		return feet[0]
	var k := floori((tt - FIRST_PASS) / LifePlan.PASS_S)
	var v := tt - FIRST_PASS - k * LifePlan.PASS_S
	var s := clampf(v / ROLL, 0.0, 1.0)
	return (feet[k % 2] as Vector3).lerp(feet[(k + 1) % 2], 1.0 - (1.0 - s) * (1.0 - s))


static func _foot(at: Vector3, toward: Vector3) -> Vector3:
	var d := toward - at
	d.y = 0.0
	return at + d.normalized() * FOOT + Vector3(0, R, 0)


# --- keep-ups: a run of touches, the ball dropped, picked up, and the next run ---------------------------------------------

## The run of keep-ups at `tt` s into the drill and how far into it: [the run's number, s into it, its touches].
func _run_at(d: Dictionary, tt: float) -> Array:
	var runs: Array = d["runs"]
	if runs.is_empty():
		return [0, tt, 5]
	var i := clampi(int(d["ri"]), 0, runs.size() - 1)
	while i > 0 and float(runs[i]["t"]) > tt:
		i -= 1
	while i + 1 < runs.size() and float(runs[i + 1]["t"]) <= tt:
		i += 1
	d["ri"] = i
	return [i, tt - float(runs[i]["t"]), int(runs[i]["touches"])]


func _keepup_at(d: Dictionary) -> Vector3:
	return places["keepups"][int(d["g"].get("lane", 0)) % 2]


func _keepup_pose(d: Dictionary, tt: float) -> Dictionary:
	var run := _run_at(d, tt)
	var v := float(run[1])
	var n := int(run[2])
	var out := {"pos": _keepup_at(d), "yaw": KEEPUP_YAW}
	var touches_end := DROP + n * LifePlan.TOUCH_S
	if v < touches_end:   # each touch a kick (the stand-in for a keep-up), its foot meeting the ball at the touch
		var i := floori((v - DROP + 0.24) / LifePlan.TOUCH_S)
		if i >= 0 and i < n and v - (DROP + i * LifePlan.TOUCH_S) < 0.38:
			out["act"] = "kick"
			out["act_id"] = "keepup:%d:%d" % [int(run[0]), i]
		return out
	var w := v - touches_end
	if w >= 1.0 and w < 1.9:   # down for the ball (the lunge's stand-in for a pick-up)
		out["act"] = "lunge"
		out["act_id"] = "keepup:%d:pick" % int(run[0])
	return out


func _keepup_ball(d: Dictionary, tt: float) -> Vector3:
	var run := _run_at(d, tt)
	var v := float(run[1])
	var n := int(run[2])
	var at := _keepup_at(d)
	var fwd := Vector3(sin(KEEPUP_YAW), 0, cos(KEEPUP_YAW))
	var side := Vector3(fwd.z, 0, -fwd.x)
	var foot := at + fwd * FOOT + Vector3(0, 0.3, 0)
	var hands := at + fwd * 0.3 + Vector3(0, CHEST - 0.05, 0)
	if v < DROP:   # dropped from the hands to the foot
		var k := v / DROP
		return hands.lerp(foot, k * k)
	var touches_end := DROP + n * LifePlan.TOUCH_S
	if v < touches_end:   # up and down between two touches, a little to one side and the other
		var i := floori((v - DROP) / LifePlan.TOUCH_S)
		var w := (v - DROP - i * LifePlan.TOUCH_S) / LifePlan.TOUCH_S
		return foot + side * (0.06 if i % 2 == 0 else -0.06) * sin(PI * w) + Vector3(0, 0.75 * 4.0 * w * (1.0 - w), 0)
	var x := v - touches_end   # the miss: past the foot to the grass, a bounce, a roll; picked up; held
	var rest := at + fwd * 0.8 + Vector3(0, R, 0)
	var ground := foot
	ground.y = R
	if x < 0.12:
		return foot.lerp(ground, x / 0.12)
	if x < 1.0:
		var k := (x - 0.12) / 0.88
		var p := ground.lerp(rest, 1.0 - (1.0 - k) * (1.0 - k))
		p.y = R + 0.22 * (1.0 - k) * absf(sin(k * PI * 2.0))
		return p
	if x < 1.35:
		return rest
	if x < 1.6:
		return rest.lerp(hands, (x - 1.35) / 0.25)
	return hands


# --- sprints: along the far side line and a jog back -----------------------------------------------------------------------

func _sprint_pose(d: Dictionary, tt: float) -> Dictionary:
	var ends: Array = places["sprints"][int(d["g"].get("lane", 0)) % 2]
	var a: Vector3 = ends[0]
	var b: Vector3 = ends[1]
	var ds := float(d["sprint"])
	var u := fmod(tt, LifePlan.SPRINT_S)
	var back_from := SPRINT_WAIT * 2.0 + ds
	var back_to := LifePlan.SPRINT_S - SPRINT_WAIT * 0.5
	if u < SPRINT_WAIT:
		return {"pos": a, "yaw": _yaw_to(a, b)}
	if u < SPRINT_WAIT + ds:
		return {"pos": a.lerp(b, smoothstep(0.0, 1.0, (u - SPRINT_WAIT) / ds)), "yaw": _yaw_to(a, b), "move": "sprint"}
	if u < back_from:
		return {"pos": b, "yaw": _yaw_to(a, b)}
	if u < back_to:
		return {"pos": b.lerp(a, (u - back_from) / (back_to - back_from)), "yaw": _yaw_to(b, a), "move": "jog"}
	return {"pos": a, "yaw": _yaw_to(a, b)}


# --- the balls ---------------------------------------------------------------------------------------------------------------

## A ball for a drill: one out of play, else a new one while there are fewer than BALLS_MOST (else none: that drill
## plays without one).
func _take_ball() -> Node3D:
	if not _spare.is_empty():
		var b: Node3D = _spare.pop_back()
		return b
	var made := get_children().filter(func(n: Node) -> bool: return n.name.begins_with("PracticeBall")).size()
	if made >= BALLS_MOST:
		return null
	var n := Node3D.new()
	n.name = "PracticeBall%d" % made
	n.visible = false
	var ball := MeshInstance3D.new()
	ball.name = "Ball"
	var sp := SphereMesh.new()
	sp.radius = R
	sp.height = R * 2.0
	sp.radial_segments = 16
	sp.rings = 8
	ball.mesh = sp
	ball.material_override = _ball_material()
	ball.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	n.add_child(ball)
	var shadow := MeshInstance3D.new()
	shadow.name = "Shadow"
	var q := PlaneMesh.new()
	q.size = Vector2(0.5, 0.5)
	shadow.mesh = q
	shadow.material_override = _shadow_material()
	shadow.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	n.add_child(shadow)
	add_child(n)
	return n


## The match ball's look (SoccerMatchView), one for all the practice's balls.
func _ball_material() -> ShaderMaterial:
	if _ball_mat == null:
		_ball_mat = ShaderMaterial.new()
		_ball_mat.shader = preload("res://app/soccer/match/soccer_ball.gdshader")
	return _ball_mat


## The match ball's soft shadow on the grass (SoccerMatchView._blob), one for all.
func _shadow_material() -> StandardMaterial3D:
	if _shadow_mat == null:
		var g := Gradient.new()
		g.set_color(0, Color(1, 1, 1, 1))
		g.set_color(1, Color(1, 1, 1, 0))
		var gt := GradientTexture2D.new()
		gt.gradient = g
		gt.fill = GradientTexture2D.FILL_RADIAL
		gt.fill_from = Vector2(0.5, 0.5)
		gt.fill_to = Vector2(1.0, 0.5)
		gt.width = 64
		gt.height = 64
		_shadow_mat = StandardMaterial3D.new()
		_shadow_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		_shadow_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		_shadow_mat.albedo_texture = gt
		_shadow_mat.albedo_color = Color(0.02, 0.05, 0.02, 0.55)
		_shadow_mat.render_priority = 1
	return _shadow_mat


static func _yaw_to(from: Vector3, to: Vector3) -> float:
	var d := to - from
	return atan2(d.x, d.z) if Vector2(d.x, d.z).length() > 0.001 else 0.0
