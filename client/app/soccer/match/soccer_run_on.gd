class_name SoccerRunOn
extends RefCounted
## The start of a match for someone who is in the club already (SoccerLive): its players run on to the pitch from where
## they stood, over the rail with a hop (PitchWay), each to the place the plan has for them when they get there; from
## then on the plan has them (SoccerPlan). The match does not wait for them: its clock is the server's, the scoreboard's
## too. So the ball joins it as soon as that looks right: one of them brings it on at their feet (`bringer`), the player
## with the first touch from which on everyone meets the ball in place, and from that touch on (`ball_t`) it is the
## plan's. Until then nobody plays a ball that is not there (plays).
##
## The match view asks this, in the pitch's frame: while a player is on their way (on_way), where they are (place), how
## fast they go (vel) and whether they are in the air (in_air); where the ball is (ball), whether it is to be seen
## (ball_here) and with whom it is (carrier).

const SPEED := 7.6                ## how fast they run (m/s; a sprint in the match is 7.2)
const ACCEL := 9.0                ## how fast they get there, and slow down into their place (m/s²)
const HOP_S := 0.6                ## how long the hop over the rail takes (s)
const AT_FEET := ["kick", "receive", "shot"]   ## the touches (SoccerPlan.touches) a ball at a player's feet may start with
const NEAR := 1.0                 ## as long as the ball is this near to them then (m; a header's is not)
const SWING := 0.5                ## the bringer's own kick starts this long before it (s)
const FREE := ["celebration", "cheer", "hug", "dance"]   ## the acts that need no ball: a goal scored meanwhile
const STEP := 1.0 / 30.0          ## the ball's way with its bringer goes in steps this long (s)
const TURN := 7.0                 ## it goes round them this fast at most as they turn (rad/s)
const MEET := 0.5                 ## and in the last of it comes to where the plan has it (s)


class Way:
	var t0 := 0.0                 ## they set off
	var t1 := 0.0                 ## and the plan has them from here on
	var points := PackedVector3Array()
	var long := 0.0               ## the whole way, as the speeds are worked out for it (m),
	var fit := 1.0                ## and what it is in the end, to the centimetre, over that
	var top := 0.0                ## the fastest they go on it
	var end := 0.0                ## their speed as they get there
	var over := INF               ## when they are over the rail (INF: it is not on their way)

	## Sets the speeds for a way `metres` long that ends at `speed`: the top one is SPEED, less on a way too short to get
	## to it and slow down again.
	func pace(metres: float, speed: float) -> void:
		long = metres
		end = minf(minf(speed, SPEED), sqrt(2.0 * ACCEL * long))
		top = clampf(sqrt(ACCEL * long + 0.5 * end * end), end, SPEED)

	## How long it takes: speeding up, running, slowing into the place.
	func takes() -> float:
		var up := 0.5 * top * top / ACCEL
		var down := 0.5 * (top * top - end * end) / ACCEL
		return (top + top - end) / ACCEL + maxf(0.0, long - up - down) / maxf(top, 0.01)

	## How far along it they are at t.
	func far(t: float) -> float:
		var s := maxf(0.0, t - t0)
		var left := t1 - t0 - s
		if left <= 0.0:
			return long * fit
		if s <= top / ACCEL:
			return 0.5 * ACCEL * s * s * fit
		if left <= (top - end) / ACCEL:
			return (long - (end * left + 0.5 * ACCEL * left * left)) * fit
		return (0.5 * top * top / ACCEL + top * (s - top / ACCEL)) * fit

	## When they are `d` metres along it.
	func when(d: float) -> float:
		var a := t0
		var b := t1
		for halving in 16:
			if far((a + b) * 0.5) < d:
				a = (a + b) * 0.5
			else:
				b = (a + b) * 0.5
		return b

	## How high over the ground the hop has them at t.
	func up(t: float) -> float:
		return PitchWay.hop((t - over) / HOP_S + 0.5)


var plan: SoccerPlan
var ways: Dictionary = {}         ## player -> their Way
var bringer := -1                 ## who brings the ball on (-1: nobody, it is the plan's all along)
var ball_t := -INF                ## the ball is the plan's from here on
var until := -INF                 ## and everyone and everything is, from here on
var _from := 0.0                  ## the ball's way with its bringer starts here,
var _balls := PackedVector3Array()   ## a place for each STEP of it, as far as it is worked out (_step)
var _feet := Vector2.ZERO         ## the bringer's feet at the last of them
var _dir := Vector2.ZERO          ## and where the ball sits from them
var _meets := Vector3.ZERO        ## where it has to be from their feet at ball_t


func _init(p: SoccerPlan) -> void:
	plan = p


## Player i sets off at plan time t, on one of these ways to the rail (PitchWay.starts).
func send(i: int, starts: Array[Dictionary], t: float) -> void:
	var w := Way.new()
	w.t0 = t
	w.t1 = t + 2.0
	var found: PitchWay.Way = null
	for again in 8:   # where the plan has them when they get there, and when that is: each gives the other
		found = PitchWay.over(starts, _planned(i, w.t1))
		w.pace(PitchWay.length(found.points), plan.vel(i, w.t1).length())
		var due := t + w.takes()
		var near := absf(due - w.t1) < 0.02
		w.t1 = due
		if near:
			break
	w.points = found.points
	w.points[w.points.size() - 1] = _planned(i, w.t1)
	w.fit = PitchWay.length(w.points) / maxf(w.long, 0.01)
	if found.over >= 0.0:
		w.over = maxf(w.when(found.over), t + HOP_S * 0.5)
	ways[i] = w


## Everyone is on their way from plan time t on: who brings the ball, and when it is the plan's. False when they had
## better not run on at all: a goal falls before that, with nobody to be seen scoring it, or the ball is not played again.
func settle(t: float) -> bool:
	until = t
	for i: int in ways:
		until = maxf(until, (ways[i] as Way).t1)
	var next := 0   # the touch after the last one that comes too early for its player
	for k in plan.touches.size():
		var tc: Dictionary = plan.touches[k]
		if float(tc.t) >= until:
			break
		if float(tc.t) < t or on_way(int(tc.p), float(tc.t)):
			next = k + 1
	bringer = -1
	ball_t = t
	if next == 0:
		return true
	for k in range(next, plan.touches.size()):
		var tc: Dictionary = plan.touches[k]
		var off := plan.ball(float(tc.t)) - _planned(int(tc.p), float(tc.t))
		if String(tc.kind) in AT_FEET and off.length() < NEAR:
			bringer = int(tc.p)
			ball_t = float(tc.t)
			until = maxf(until, ball_t)
			_meets = off
			_from = ball_t - ceilf((ball_t - t) / STEP) * STEP   # so one of the steps is ball_t
			_feet = _at(bringer, _from)
			return not plan.tl.goals().any(func(m: SoccerTimeline.Moment) -> bool: return m.t > t and m.t < ball_t)
	return false


## Whether the plan has everything again: nobody asks this any more.
func done(t: float) -> bool:
	return t >= until


func on_way(i: int, t: float) -> bool:
	return ways.has(i) and t < (ways[i] as Way).t1


func place(i: int, t: float) -> Vector3:
	var w: Way = ways[i]
	return PitchWay.along(w.points, w.far(t)) + Vector3(0.0, w.up(t), 0.0)


func vel(i: int, t: float) -> Vector2:
	var v := (place(i, t + 0.05) - place(i, t - 0.05)) / 0.1
	return Vector2(v.x, v.z)


func in_air(i: int, t: float) -> bool:
	return (ways[i] as Way).up(t) > 0.02


## Whether an act of the plan's is played: not one with the ball before it is here.
func plays(act: SoccerPlan.Act) -> bool:
	return act.kind in FREE or planned(act.t + (SWING if act.p == bringer else 0.0))


## Whether the ball is where the plan has it at t.
func planned(t: float) -> bool:
	return bringer < 0 or t >= ball_t


## Whether the ball is to be seen at t: not before its bringer is over the rail.
func ball_here(t: float) -> bool:
	if bringer < 0 or not on_way(bringer, t):
		return true
	var w: Way = ways[bringer]
	return is_inf(w.over) or t >= w.over + HOP_S * 0.5


## The ball at plan time t, with `at` the plan's place for it.
func ball(t: float, at: Vector3) -> Vector3:
	if planned(t):
		return at
	var f := maxf(0.0, (t - _from) / STEP)
	while _balls.size() < int(f) + 2:
		_step()
	return _balls[int(f)].lerp(_balls[int(f) + 1], f - floorf(f))


## The next step of the ball's way: in front of its bringer as they run, a little push every few steps (as in a carry of
## the plan's), and on to where the plan has it by ball_t.
func _step() -> void:
	var t := _from + _balls.size() * STEP
	var feet := _at(bringer, t)
	var v := (feet - _feet) / STEP
	_feet = feet
	var want := v if v.length() > 0.5 else Vector2(_meets.x, _meets.z)
	if want.length() > 0.01:
		_dir = _dir.rotated(clampf(_dir.angle_to(want), -TURN * STEP, TURN * STEP)) if _dir != Vector2.ZERO else want.normalized()
	var far := SoccerPlan.REACH + 0.35 * maxf(0.0, sin(t * TAU / 0.55)) * clampf(v.length() / 5.0, 0.0, 1.0)
	var off := Vector3(_dir.x * far, SoccerPlan.BALL_R, _dir.y * far)
	_balls.append(Vector3(feet.x, 0.0, feet.y) + off.lerp(_meets, smoothstep(ball_t - MEET, ball_t, t)))


## Who is on the ball at plan time t, with `by` the plan's player on it.
func carrier(t: float, by: int) -> int:
	return by if planned(t) else (bringer if ball_here(t) else -1)


## Where player i's feet are at t: on their way, or where the plan has them.
func _at(i: int, t: float) -> Vector2:
	if not on_way(i, t):
		return plan.pos(i, t)
	var p := place(i, t)
	return Vector2(p.x, p.z)


func _planned(i: int, t: float) -> Vector3:
	var p := plan.pos(i, t)
	return Vector3(p.x, 0.0, p.y)
