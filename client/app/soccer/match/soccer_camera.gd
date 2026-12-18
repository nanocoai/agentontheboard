class_name SoccerCamera
extends RefCounted
## Where the camera looks, as a match broadcast films it, from the plan (SoccerPlan): frame(t) gives the camera's
## place and lens for plan time t.
##
## - "wide": the main camera, high on the near side, follows the ball along a rail and pans with it, framing about a
##   third of a big pitch (more of a small one); it leads the ball a little and leans in near the goals. On a phone
##   it is 15 % closer (`near`, PHONE_NEAR).
## - "close": a camera near one player (the keeper after a save, a scorer with no time to celebrate), at chest height;
##   for the scorer after their goal a camera in front of them for their celebration, which they run into, the ground
##   it covers framed whole (a backflip from the side).
## - "replay": a goal again, slower: low beside the play, then from behind the goal for the finish, over the advertising
##   boards (they stay under the picture).
## - "high": the whole pitch from high in a corner, turning slowly (before the kickoff, half time).
## - "joy": after the final whistle, who comes together in front of the main stand (SoccerPlan.meeting: the winners, both
##   sides after a draw). From the near touchline it goes along with them, down and closer as they gather, to a place on the
##   pitch in front of them that has all of them in the part of the picture which the full-time card leaves free (`free`),
##   their feet at its foot; then it sways a little.
##
## Cuts are hard, as on television; within a shot the camera eases (springs on the plan's time, so slow motion is
## slow here too). After a seek, reset() puts it in place at once.

var plan: SoccerPlan
const WIDE := 1.5                  ## lenses are set for pictures this wide or wider (lens)
const MAX_FOV := 75.0              ## the most a lens opens up and down, on an upright phone
const CONE := 25.0                 ## a celebration's camera is at most this far off the scorer's front (degrees), seen
                                   ## from wherever the scorer is in it (the airplane: where its loop starts and ends)
const LEAN := 15.0                 ## and turned this far toward the near side where that holds (degrees)
const SIDE := 70.0                 ## a backflip's: this far round from the scorer's front, on the near side (degrees)
const CELE_UP := 1.1               ## a celebration's camera stands this far above its look point (chest height)
const CELE_NEAR := 4.5             ## and this far from it at least, as close as frames all of the celebration
const CELE_FAR := 9.5              ## (_fit), and this far at most
const FIT_TOP := 1.9               ## a tall player's head (m): the picture holds the celebration up to it
const FIT_ROOM := 0.8              ## and this much room either side of each point of its run (m: arms out wide)
## The replay's second angle stands behind the goal, BACK metres beyond its net (past the boards), BACK_UP high (on an
## upright phone BACK_UP_TALL): low enough to see the players whole, the stands behind them, as the ball comes; high
## enough to look down on the ball in the net, clear of the controls along the picture's foot. The picture's lower edge
## passes over the boards (_over_boards).
const BACK := 1.4
const BACK_UP := 2.3
const BACK_UP_TALL := 3.6
const BACK_FOV := 57.0
const BACK_ROOM := 0.55            ## it turns only as far as keeps the ball inside this much of the picture's half width
const BACK_ROOM_TALL := 0.45       ## (this much on an upright phone)
const BACK_TOP := 0.35             ## and looks up from the boards for a ball higher than this much of its half height
const TALL := 0.45                 ## an upright phone's width over its height
## What stands behind a goal: how far past the run-off (m) and how high, with a little room (tools/build_stadium.gd: the
## LED boards, 0.79 m high from 0.05 m past it, and the rail behind them, 0.95 m high at 0.3 m).
const BOARDS: Array[Vector2] = [Vector2(0.0, 0.84), Vector2(0.35, 1.02)]
## After the final whistle ("joy"): the camera stands JOY_UP high, so that the people in the stand show over the heads in
## front; who it films reaches up to JOY_TOP (arms up, in a hop) and takes JOY_ROOM either side (m).
const JOY_UP := 2.0
const JOY_TOP := 2.3
const JOY_ROOM := 0.55
const JOY_NEAR := 4.0              ## it stands this far from them at least, as close as has all of them in `free`,
const JOY_FAR := 14.0              ## and this far at most (a wider lens does the rest)
const JOY_RISE := 0.35             ## while they gather it is further away, and this much higher for each metre: who runs
                                   ## past it runs under it
const JOY_OPEN := Rect2(0.0, 0.0, 1.0, 0.7)   ## until the card comes they have the whole picture (as `free`): it makes room
const JOY_CARD := [1.1, 2.4]       ## for the card, which is up from 2.5 on, from here to here (s after the whistle)
const JOY_SWAY := 4.0              ## it goes round them this far to either side (degrees)
const JOY_EVERY := 26.0            ## and back, in this long (s)
const JOY_TURNS := [0.0, 9.0, -9.0, 18.0, -18.0, 27.0, -27.0]   ## from straight in front, or this far round where somebody
                                   ## who does not belong to them stands in between (degrees, the first that is clear)
const PHONE_NEAR := 0.85           ## on a phone (Layout.phone) the wide shot shows this much of what it would: 15 %
                                   ## closer (a narrower lens), for the sport worlds' small robots on a small screen

var shot := "wide"
var free := Rect2(0.0, 0.0, 1.0, 1.0)   ## "joy": the part of the picture who it films stands in (0 to 1 from its left and
                                   ## its top; SoccerHud.beside_the_card)
var still := false                 ## "joy": it does not sway (who asks their system for less motion: Layout.less_motion)
var near := 1.0                    ## the wide shot shows this much of what it would (the watch: PHONE_NEAR on a phone)
var subject := -1                  ## close: the player
var vfov := 30.0
var _focus := Vector3.ZERO
var _focus_v := Vector3.ZERO
var _pos := Vector3.ZERO
var _pos_v := Vector3.ZERO
var _fresh := true
var _on_cele := false              ## the last frame was a celebration's (the first one of it is a cut)
var _cele_t0 := INF                ## the celebration (its start) and the picture's aspect _cele_pos and _cele_fov are for
var _cele_aspect := 0.0
var _cele_pos := Vector3.ZERO
var _cele_fov := 34.0
var _joys := {}                    ## "joy": where it stands, for a picture's aspect and `free` (_place_joy), worked out once
var _replay_goal := Vector2.ZERO   ## replay: the goal the ball went into
var _replay_to := 0.0
var _replay_from := 0.0
var _replay_angle := 0


func _init(p: SoccerPlan) -> void:
	plan = p


## Changes the shot (a cut): the next frame starts in place.
func cut(kind: String, who := -1) -> void:
	if kind != shot or who != subject:
		_fresh = true
	shot = kind
	subject = who


## For a replay: the goal it ends in and its time span (the camera changes angle on the way).
func set_replay(goal: Vector2, from_t: float, to_t: float) -> void:
	_replay_goal = goal
	_replay_from = from_t
	_replay_to = to_t
	_replay_angle = 0
	shot = "replay"
	_fresh = true


func reset() -> void:
	_fresh = true


## A lens's vertical field of view (degrees) for this picture: `fov` as on a wide picture, and as wide across on a
## narrower one (an upright phone shows as much of the play from side to side), up to MAX_FOV high.
static func lens(fov: float, aspect: float) -> float:
	if aspect >= WIDE:
		return fov
	var across := tan(deg_to_rad(fov) * 0.5) * WIDE
	return minf(rad_to_deg(2.0 * atan(across / maxf(0.3, aspect))), MAX_FOV)


## The camera's transform and vertical field of view (degrees) at plan time t; `dt` plan seconds since the last
## frame, `aspect` the picture's width over height.
func frame(t: float, dt: float, aspect: float) -> Dictionary:
	var b := plan.ball(t)
	var bv := (plan.ball(t + 0.05) - plan.ball(t - 0.05)) / 0.1
	var look := Vector3.ZERO
	var pos := Vector3.ZERO
	var fov := 30.0
	var was_cele := _on_cele
	_on_cele = false
	match shot:
		"close":
			# the scorer after their goal: the celebration's camera from the close-up's first frame, while they run
			# into it (one cut after the goal, not a camera on the runner first and a second cut to this one)
			var cel := plan.celebration_at(t) if subject >= 0 else {}
			if not cel.is_empty() and int(cel.p) == subject:
				if not was_cele:
					_fresh = true   # a cut to the celebration's camera, not an ease round from behind the runner
				_on_cele = true
				var f := _celebration(cel, t, dt, aspect)
				look = f[0]
				pos = f[1]
				fov = f[2]
				_fresh = false
				return _out(look, pos, fov)
			var p2 := plan.pos(subject, t) if subject >= 0 else Vector2(b.x, b.z)
			var v2 := plan.vel(subject, t) if subject >= 0 else Vector2.ZERO
			var target := Vector3(p2.x, 1.25, p2.y) + Vector3(v2.x, 0.0, v2.y) * 0.25
			look = _ease_focus(target, dt, 4.0)
			# from the near side, a little ahead of where the player runs
			var side := Vector3(0.0, 0.0, 1.0)
			if v2.length() > 1.0:
				side = (side + Vector3(v2.x, 0.0, v2.y).normalized() * 0.8).normalized()
			pos = _ease_pos(look + side * 7.5 + Vector3(0.0, 1.4, 0.0), dt, 3.0)
			fov = lens(34.0, aspect)
		"replay":
			var k := clampf((t - _replay_from) / maxf(0.1, _replay_to - _replay_from), 0.0, 1.0)
			look = _ease_focus(b + Vector3(0.0, 0.3, 0.0), dt, 6.0)
			var gs := signf(_replay_goal.x)
			var angle := 0 if k < 0.5 else 1
			if angle != _replay_angle:
				_replay_angle = angle
				_fresh = true   # the cut to behind the goal
				look = _ease_focus(b + Vector3(0.0, 0.3, 0.0), dt, 6.0)
			if angle == 0:
				# low beside the play, a little behind the ball's way
				var want := Vector3(b.x - gs * 6.5, 2.4, b.z + 10.0)
				want.z = clampf(want.z, plan.W * 0.2, plan.W + 6.0)
				pos = _ease_pos(want, dt, 2.5)
				fov = lens(36.0, aspect)
			else:
				# behind the goal, over the boards
				var tall := _tall(aspect)
				pos = _ease_pos(Vector3(_replay_goal.x + gs * (plan.net_d + BACK), lerpf(BACK_UP, BACK_UP_TALL, tall),
					clampf(b.z * 0.5, -plan.goal_w, plan.goal_w)), dt, 3.0)
				fov = lens(BACK_FOV, aspect)
				look = pos + _over_boards(pos, look, gs, fov, aspect)
		"high":
			var a := t * 0.045
			var r := plan.L * 1.1 + 5.0
			look = Vector3(0.0, 0.0, 0.0)
			pos = Vector3(sin(a) * r * 0.8, plan.L * 0.5 + 6.0, cos(a) * (plan.W + 10.0) + plan.W * 0.3)
			_focus = look
			_pos = pos
			fov = lens(40.0, aspect)
		"joy":
			var f := _joy(t, dt, aspect)
			look = f[0]
			pos = f[1]
			fov = f[2]
		_:
			# the main camera: a rail high over the near touchline, panning with the ball
			var lead := Vector3(bv.x, 0.0, bv.z) * 0.32
			var target := Vector3(clampf(b.x + lead.x, -plan.L - 1.0, plan.L + 1.0), 0.4,
				clampf((b.z + lead.z) * 0.7, -plan.W * 0.6, plan.W * 0.75))
			look = _ease_focus(target, dt, 2.2)
			var h := plan.W * 0.5 + 4.5
			var back := plan.W + 9.0
			var rail := clampf(look.x * 0.72, -plan.L * 0.62, plan.L * 0.62)
			pos = _ease_pos(Vector3(rail, h, back), dt, 1.6)
			# frame about this many metres across at the ball (about 18 on the club's 30 m pitch), closer in near a goal
			var span := clampf(plan.L * 1.2, 16.0, 46.0) * lerpf(1.0, 0.82, _ss(0.55, 0.9, absf(look.x) / plan.L))
			var dist := pos.distance_to(look)
			var half_v := atan((span * 0.5) / maxf(1.0, dist) / maxf(0.5, aspect))
			fov = clampf(rad_to_deg(half_v * 2.0), 14.0, 50.0 if aspect >= 1.0 else MAX_FOV)
			# a phone's (near): the same place, a narrower lens, the picture that much closer
			fov = rad_to_deg(2.0 * atan(tan(deg_to_rad(fov) * 0.5) * near))
	_fresh = false
	return _out(look, pos, fov)


func _out(look: Vector3, pos: Vector3, fov: float) -> Dictionary:
	var fwd := (look - pos)
	if fwd.length() < 0.01:
		fwd = Vector3(0, -0.3, -1)
	var basis := Basis.looking_at(fwd.normalized(), Vector3.UP)
	vfov = fov
	return {"transform": Transform3D(basis, pos), "fov": fov}


## How tall a picture is: 0 for a wide one (WIDE or wider), 1 for an upright phone's (TALL).
static func _tall(aspect: float) -> float:
	return clampf((WIDE - aspect) / (WIDE - TALL), 0.0, 1.0)


## The way the replay's second angle looks from `pos`, behind the goal on the side `gs` (the sign of its x): straight
## onto the pitch, turned only as far as keeps the ball (`ball`, eased) inside BACK_ROOM of the picture's half width,
## and down as far as the boards behind the goal stay under the picture; up from there for a ball in its top.
func _over_boards(pos: Vector3, ball: Vector3, gs: float, fov: float, aspect: float) -> Vector3:
	var half := deg_to_rad(fov) * 0.5
	var across := atan(tan(half) * aspect)
	var ahead := maxf(0.5, (pos.x - ball.x) * gs)
	var a := atan2(ball.z - pos.z, ahead)
	var turn := signf(a) * maxf(0.0, absf(a) - across * lerpf(BACK_ROOM, BACK_ROOM_TALL, _tall(aspect)))
	# how far below the horizon the picture's lower edge may be: where its lower corner on the side the camera turns
	# away from, which meets the boards first, still passes over them
	var edge := PI * 0.5
	for b in BOARDS:
		var steep := (pos.y - b.y) / maxf(0.1, pos.x * gs - plan.L - plan.run_off - b.x)
		var on := steep * cos(turn)
		edge = minf(edge, atan(on) - asin(clampf(steep * sin(half) * aspect * absf(sin(turn)) / sqrt(1.0 + on * on), 0.0, 1.0)))
	var to_ball := atan2(pos.y - ball.y, Vector2(ahead, ball.z - pos.z).length())
	var down := minf(edge - half, to_ball + half * BACK_TOP)
	return Vector3(-gs * cos(turn) * cos(down), -sin(down), sin(turn) * cos(down))


## The scorer's celebration (plan.celebration_at): the camera in front of the scorer (_place_celebration), looking at
## the middle of the ground the celebration covers; while the scorer runs into it, turned toward them as far as keeps
## them in the picture (_keep_in). [look, position, fov].
func _celebration(cel: Dictionary, t: float, dt: float, aspect: float) -> Array:
	if float(cel.t0) != _cele_t0 or aspect != _cele_aspect:
		if float(cel.t0) == _cele_t0:
			_fresh = true   # the picture changed shape (a phone turned, a window resized): straight to the new place
		_place_celebration(cel, aspect)
	var c2: Vector2 = cel.centre
	var target := Vector3(c2.x, 0.95, c2.y)
	if t < float(cel.t0):
		target = _keep_in(target, plan.pos(int(cel.p), t), aspect)
	var look := _ease_focus(target, dt, 3.0)
	var pos := _ease_pos(_cele_pos, dt, 2.5)
	return [look, pos, _cele_fov]


## What the celebration's camera looks at (`target`), turned from side to side round the camera just enough to have a
## player at `p2` in the picture with a body's room (FIT_ROOM) to spare: the scorer still running in from off the side
## of a narrow picture (an upright phone's, a backflip filmed from the side). `target` itself when they are in it.
## Never turned more than the lens's half width, so the celebration's middle stays in the picture: a scorer coming
## from behind the camera does not turn it round toward them.
func _keep_in(target: Vector3, p2: Vector2, aspect: float) -> Vector3:
	var to_t := Vector2(target.x - _cele_pos.x, target.z - _cele_pos.z)
	var to_p := Vector2(p2.x - _cele_pos.x, p2.y - _cele_pos.z)
	if to_t.length() < 0.1 or to_p.length() < 1.0:
		return target
	var lens_half := atan(tan(deg_to_rad(_cele_fov) * 0.5) * aspect)
	var half := lens_half - atan(FIT_ROOM / to_p.length())
	var a := to_t.angle_to(to_p)
	if absf(a) <= half:
		return target
	var r := to_t.rotated(clampf(a - signf(a) * maxf(half, 0.0), -lens_half, lens_half))
	return Vector3(_cele_pos.x + r.x, target.y, _cele_pos.z + r.y)


## Where the camera stands for a celebration on a picture of `aspect`, worked out once for each: in front of the
## scorer, at most CONE off their front from wherever they are on its way (a backflip from the side, SIDE round),
## turned LEAN toward the near side where that holds, as close as frames all of it (_fit), inside the ground (a few
## metres past the goal line and the near touchline at most); the lens opens up where the ground keeps it closer than
## that.
func _place_celebration(cel: Dictionary, aspect: float) -> void:
	_cele_t0 = float(cel.t0)
	_cele_aspect = aspect
	var c2: Vector2 = cel.centre
	var at := Vector3(c2.x, 0.95, c2.y)
	var run: PackedVector2Array = cel.run
	var front: Vector2 = cel.dir
	var lean := deg_to_rad(LEAN)
	if String(cel.style) == "backflip":
		var across := Vector2(front.y, -front.x)
		across = across if across.y >= 0.0 else -across
		var a := deg_to_rad(90.0 - SIDE)
		front = across.rotated(a) if across.rotated(a).dot(front) > across.rotated(-a).dot(front) else across.rotated(-a)
		lean = 0.0
	var pref := clampf(front.angle_to(Vector2(0.0, 1.0)), -lean, lean)
	var ends := String(cel.style) == "airplane"
	var fov := lens(34.0, aspect)
	var best := INF
	for i in 13:
		# the turn toward the near side first, then others out from it, 5 degrees apart, never past CONE
		var a := pref + deg_to_rad(5.0) * float((i + 1) >> 1) * (1.0 if i % 2 == 1 else -1.0)
		if absf(a) > deg_to_rad(CONE) + 0.001:
			continue
		var s2 := front.rotated(a)
		var side := Vector3(s2.x, 0.0, s2.y)
		var want := at + side * _fit(run, at, side, fov, aspect) + Vector3(0.0, CELE_UP, 0.0)
		want.x = clampf(want.x, -plan.L - plan.net_d - 2.3, plan.L + plan.net_d + 2.3)
		want.z = clampf(want.z, -plan.W - 2.0, plan.W + 6.0)
		var off := off_front(run, front, want, ends)
		if off < best:
			best = off
			_cele_pos = want
		if off <= CONE:
			break
	while fov < MAX_FOV and not _fits(run, at, _cele_pos, fov, aspect):
		fov += 2.0
	_cele_fov = minf(fov, MAX_FOV)


## Who comes together after the final whistle: [look, position, fov]. The camera goes to where they are now, and so along
## with them to their place.
func _joy(t: float, dt: float, aspect: float) -> Array:
	var key := "%.4f %s" % [aspect, free]
	if not _joys.has(key):
		if _joys.size() >= 8:
			_joys.clear()   # a window that is being dragged has a new shape in each frame: only the last ones are kept
		_joys[key] = _place_joy(aspect)
	var at: Dictionary = _joys[key]
	var card := 1.0 if still else _ss(JOY_CARD[0], JOY_CARD[1], t - plan.end_at)
	var room := Rect2(JOY_OPEN.position.lerp(free.position, card), JOY_OPEN.size.lerp(free.size, card))
	var them := _gather(at, t + 0.3, aspect, room.size.x)   # (a little ahead: the camera eases after them)
	var feet := _ease_focus(Vector3(them.x, 0.0, plan.meet_front()), dt, 3.0)
	var pos := _ease_pos(_joy_pos(at, t, them), dt, 3.0)
	return [pos + _aim(feet, pos, _joy_spot(room), float(at.fov), aspect), pos, float(at.fov)]


## Where they are at plan time t: how far along the pitch their middle is (x), and from how far away the camera has all of
## them in `wide` of the picture's width (y, from JOY_FAR at most). Once they are together: their place's.
func _gather(at: Dictionary, t: float, aspect: float, wide: float) -> Vector2:
	var out := Vector2(0.0, float(at.far))
	if still:
		return out
	for i in plan.meeting:
		out.x += plan.pos(i, t).x / plan.meeting.size()
	var across := tan(deg_to_rad(float(at.fov)) * 0.5) * aspect * wide
	for i in plan.meeting:
		var p := plan.pos(i, t)
		out.y = maxf(out.y, (absf(p.x - out.x) + JOY_ROOM) / across + p.y - plan.meet_front())
	return Vector2(out.x, minf(out.y, JOY_FAR))


## Where the picture has the feet of who is in front: in the middle of this part of it, at its foot (from -1 to 1, from the
## left and from below).
static func _joy_spot(room: Rect2) -> Vector2:
	return Vector2(room.get_center().x * 2.0 - 1.0, 1.0 - room.end.y * 2.0 + 0.03)


## Where the camera stands for them (_gather) at plan time t: in front of them, a little to and fro.
func _joy_pos(at: Dictionary, t: float, them: Vector2) -> Vector3:
	var a := deg_to_rad(float(at.turn) + (0.0 if still else JOY_SWAY * sin(TAU * (t - plan.end_at) / JOY_EVERY)))
	var pos := Vector3(them.x + sin(a) * them.y, JOY_UP + (them.y - float(at.far)) * JOY_RISE, plan.meet_front() + cos(a) * them.y)
	# inside the rail and the boards
	return Vector3(clampf(pos.x, -plan.L - 1.0, plan.L + 1.0), pos.y, minf(pos.z, plan.W + 1.0))


## The place for "joy" on a picture of `aspect`: {turn, far, fov}. As close as has everyone in `free` at both ends of its
## sway, from the first of JOY_TURNS with nobody in between.
func _place_joy(aspect: float) -> Dictionary:
	var body: Array[Vector3] = []
	for i in plan.meeting:
		var p := plan.pos(i, plan.t1)
		for y: float in [0.0, JOY_TOP]:
			body.append(Vector3(p.x, y, p.y))
	var best := {}
	var least := INF
	for turn: float in JOY_TURNS:
		var at := {"turn": turn, "far": JOY_NEAR, "fov": lens(34.0, aspect)}
		while float(at.far) < JOY_FAR and not _all_free(body, at, aspect):
			at.far = float(at.far) + 0.25
		while float(at.fov) < MAX_FOV and not _all_free(body, at, aspect):
			at.fov = float(at.fov) + 2.0
		var between := _between(at, aspect)
		if between < least:
			least = between
			best = at
		if between == 0:
			break
	return best


## Whether a place for "joy" has all of `body` in `free`, with a body's room at the sides, at both ends of its sway.
func _all_free(body: Array[Vector3], at: Dictionary, aspect: float) -> bool:
	for part: float in [0.25, 0.75]:
		var pos := _joy_pos(at, plan.end_at + JOY_EVERY * part, Vector2(0.0, float(at.far)))
		var view := _eyes(pos, float(at.fov), aspect)
		for p in body:
			var on := _on_picture(view, p)
			var room := JOY_ROOM / maxf(0.1, on.z) / float(view[2]) * 0.5
			if on.z < 1.0 or on.x - room < free.position.x or on.x + room > free.end.x or on.y < free.position.y:
				return false
	return true


## How often somebody who does not belong to them stands between the camera and them, in `free`, from when they have come
## until the others are out of the middle.
func _between(at: Dictionary, aspect: float) -> int:
	var out := 0
	var clear := free.grow(0.02)
	for tau: float in [3.5, 4.5, 6.0, 8.0, 10.0]:
		var pos := _joy_pos(at, plan.end_at + tau, Vector2(0.0, float(at.far)))
		var view := _eyes(pos, float(at.fov), aspect)
		var depth := Vector2(pos.x, pos.z - plan.meet_front()).length()
		for i in plan.players.size():
			if plan.meeting.has(i):
				continue
			var p := plan.pos(i, plan.end_at + tau)
			var head := _on_picture(view, Vector3(p.x, 1.2, p.y))
			if p.distance_to(Vector2(pos.x, pos.z)) < 1.2 or (head.z > 0.0 and head.z < depth - 0.8 and clear.has_point(Vector2(head.x, head.y))):
				out += 1
	return out


## A camera at `pos` that films "joy": [the world in front of it, its lens's half height, and half width].
func _eyes(pos: Vector3, fov: float, aspect: float) -> Array:
	var up := tan(deg_to_rad(fov) * 0.5)
	var way := _aim(Vector3(0.0, 0.0, plan.meet_front()), pos, _joy_spot(free), fov, aspect)
	return [Transform3D(Basis.looking_at(way, Vector3.UP), pos).affine_inverse(), up, up * aspect]


## Where a camera (_eyes) has a point: from the picture's left and top (0 to 1), and how far in front of it (m).
static func _on_picture(view: Array, p: Vector3) -> Vector3:
	var q := (view[0] as Transform3D) * p
	var z := maxf(0.05, -q.z)
	return Vector3(0.5 + q.x / z / float(view[2]) * 0.5, 0.5 - q.y / z / float(view[1]) * 0.5, -q.z)


## The way a level camera at `pos` looks to have the point `p` at `spot` of its picture (from -1 to 1, from the left and from
## below) and not in its middle.
static func _aim(p: Vector3, pos: Vector3, spot: Vector2, fov: float, aspect: float) -> Vector3:
	var up := tan(deg_to_rad(fov) * 0.5)
	var ray := Vector3(spot.x * up * aspect, spot.y * up, 1.0).normalized()   # right, up, ahead
	var to := (p - pos).normalized()
	var steep := Vector2(ray.y, ray.z).length()
	var pitch := asin(clampf(to.y / steep, -1.0, 1.0)) - atan2(ray.y, ray.z)
	var turn := atan2(to.x, -to.z) - atan2(ray.x, steep * cos(asin(clampf(to.y / steep, -1.0, 1.0))))
	return Vector3(sin(turn) * cos(pitch), sin(pitch), -cos(turn) * cos(pitch))


## How far (degrees) a camera at `cam` is off `front` at worst, seen from the points of a celebration's run (only its
## first and last with `ends`).
static func off_front(run: PackedVector2Array, front: Vector2, cam: Vector3, ends := false) -> float:
	var worst := 0.0
	var n := run.size()
	for i in n:
		if ends and i > 0 and i < n - 1:
			continue
		var to := Vector2(cam.x - run[i].x, cam.z - run[i].y)
		if to.length() > 0.01:
			worst = maxf(worst, absf(rad_to_deg(front.angle_to(to))))
	return worst


## How far from `at` (the middle of a celebration's ground, at chest height) the camera must stand, on `side` and
## CELE_UP above it, to have all of the celebration's run in the picture (_fits). CELE_NEAR to CELE_FAR.
static func _fit(run: PackedVector2Array, at: Vector3, side: Vector3, fov: float, aspect: float) -> float:
	var d := CELE_NEAR
	while d < CELE_FAR:
		if _fits(run, at, at + side * d + Vector3(0.0, CELE_UP, 0.0), fov, aspect):
			return d
		d += 0.25
	return CELE_FAR


## Whether a camera at `cam` looking at `at` has all of a celebration's run in the picture: each point of it from the
## grass to a tall player's head (FIT_TOP), with a body's room round it (FIT_ROOM: arms out), inside a lens of `fov`
## (vertical, degrees) at `aspect`.
static func _fits(run: PackedVector2Array, at: Vector3, cam: Vector3, fov: float, aspect: float) -> bool:
	var v_tan := tan(deg_to_rad(fov) * 0.5)
	var h_tan := v_tan * aspect
	var to_cam := Basis.looking_at((at - cam).normalized(), Vector3.UP).transposed()
	for i in range(0, run.size(), 2):
		for top in 2:
			var q := to_cam * (Vector3(run[i].x, FIT_TOP * float(top), run[i].y) - cam)
			if -q.z < 1.0 or absf(q.x) + FIT_ROOM > -q.z * h_tan or absf(q.y) + 0.15 > -q.z * v_tan:
				return false
	return true


func _ease_focus(target: Vector3, dt: float, w: float) -> Vector3:
	if _fresh:
		_focus = target
		_focus_v = Vector3.ZERO
	else:
		var r := _spring(_focus, _focus_v, target, dt, w)
		_focus = r[0]
		_focus_v = r[1]
	return _focus


func _ease_pos(target: Vector3, dt: float, w: float) -> Vector3:
	if _fresh:
		_pos = target
		_pos_v = Vector3.ZERO
	else:
		var r := _spring(_pos, _pos_v, target, dt, w)
		_pos = r[0]
		_pos_v = r[1]
	return _pos


## A critically damped spring step toward the target (w: how fast, per second).
static func _spring(x: Vector3, v: Vector3, target: Vector3, dt: float, w: float) -> Array:
	if dt <= 0.0:
		return [x, v]
	var e := exp(-w * dt)
	var d := x - target
	var tmp := (v + d * w) * dt
	var nx := target + (d + tmp) * e
	var nv := (v - tmp * w) * e
	return [nx, nv]


static func _ss(a: float, b: float, x: float) -> float:
	var k := clampf((x - a) / maxf(0.0001, b - a), 0.0, 1.0)
	return k * k * (3.0 - 2.0 * k)
