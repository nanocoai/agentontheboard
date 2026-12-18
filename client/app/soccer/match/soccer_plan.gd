class_name SoccerPlan
extends RefCounted
## The match's choreography: where every player and the ball are at any time, made once from the timeline, so the
## same match looks the same on every screen and any moment shows at once (seek, replays).
##
## The timeline gives each key moment's time, its player and the ball's place (`at`, and `end` where it goes). The
## plan meets every one exactly: the ball is at `at` at the moment's time, at the foot of the moment's player; a pass
## reaches its player at `end`; a shot crosses the goal line at the goal's time, or meets the keeper's hands at the
## save's. Between them the plan adds what the timeline leaves out: the touch that controls a pass, the dribble's
## small kicks, the setup touch before a shot, the keeper's catch and throw, the slide tackle, a cross headed at goal,
## the celebration (the scorer's own from the shop: Celebrate) and the ball brought back for the kickoff. The other players move as a team (a shape that shifts with the ball, the
## nearest one pressing, the keeper on the line), simulated at RATE samples a second; a smooth correction makes each
## player meet the ball exactly where the plan needs them (pins), and a player on the ball follows the carry's curve.
##
## The simulation goes in the match's own time, so a plan can be read before all of it is made: a place that is not
## made yet is made when it is asked for (pos, ball), and it stays as it is. So a match can begin while its end is still
## being planned (begin, work; SoccerLive).
##
## Metres, the centre spot at 0: x along the pitch (the contract's x 0 to 1 is -L to L; home attacks +x in the first
## half), y across it (the contract's y 0, the far touchline, is -W; +W is the near side, where the main camera
## stands). pos(i, t) and ball(t) give them; t is the timeline's t.

const RATE := 10.0                ## player samples a second
const DT := 1.0 / RATE
const REACH := 0.42               ## from a player's feet to the ball at their feet (m)
const BALL_R := 0.13              ## the ball's radius as drawn (a little over a real ball's 0.11, to read from afar)
const G := 9.81
const ROLL := 1.2                 ## rolling friction on grass (m/s²)
const PRE := 6.0                  ## seconds drawn before the first kickoff
const POST := 16.0                ## and after the final whistle
const RAMP := 1.0                 ## how long a pin's correction takes to fade in and out (s), at least
const RAMP_MOST := 3.0            ## and at most (a big one's)
const WALK := 1.7
const JOG := 4.6
const SPRINT := 7.2
const ACCEL := 6.5
const NONE := Vector2(-1.0, -1.0)
const HEAD := 1.5                 ## where a header meets the ball (m; the view lifts the player to it)
const HEAD_REACH := 0.12          ## from a heading player's feet to the ball over them (m)
## How far a scorer's own celebration runs on the pitch (Celebrate's room, by its act).
const CELE_ROOM := {"knee-slide": 1.0, "airplane": 1.2, "backflip": 1.0}
const CELE_POINTS := 25           ## points along a celebration's run
const CELE_FROM := 1.7            ## a scorer's celebration starts this long after the goal, where there is time: first the
                                  ## goal itself (GoalWord) and the whole side's arms; the watch's close-up (which comes
                                  ## after SoccerWatch.GOAL_WIDE) then has all of it, and their run into it
const CELE_BY := 5.6              ## a scorer's celebration ends this soon after the goal at the latest (the run to it is
                                  ## cut short), while the watch's camera is still on them (SoccerWatch.CELEBRATE_MAX)
const JOY := 0.12                 ## the arms of the whole side go up within this long after its goal (s)
## After the final whistle the winners run together (both sides after a draw), MEET of half the pitch's width past its middle:
## in front of the main stand. They stand in rows ROW apart, with their faces to the near side, each in a gap of the row in
## front of them (GAP from the next one across; after a draw HAND from a neighbour), so the watch's camera sees them all
## (SoccerCamera's "joy").
const MEET := 0.3
const ROW := 0.85
const GAP := 0.7
const HAND := 0.95
const ASIDE := 6.5                ## and the others leave the middle to them: this far to the side (m)
const JOY_ON := 45.0              ## they go on cheering this long after the plan's end, for who still reads the card (s)
const HONOUR_BY := 4.0            ## the server's player of the match, heard this long after the whistle at the latest, still
                                  ## goes to the middle (honour): later they all stand already, and nobody moves

## Kickoff spots for a side that attacks toward x = 1 (0 to 1 pitch), keeper first: [role, x, y]. 5 a side 1-2-1-1,
## 7 a side 1-2-3-1, 11 a side 1-4-4-2, as the contract's formations; other sizes get lines from LINES.
const SPOTS := {
	5: [["gk", 0.04, 0.5], ["def", 0.17, 0.3], ["def", 0.17, 0.7], ["mid", 0.29, 0.5], ["fwd", 0.4, 0.5]],
	7: [["gk", 0.04, 0.5], ["def", 0.16, 0.3], ["def", 0.16, 0.7], ["mid", 0.29, 0.18], ["mid", 0.29, 0.5],
		["mid", 0.29, 0.82], ["fwd", 0.41, 0.5]],
	11: [["gk", 0.04, 0.5], ["def", 0.16, 0.14], ["def", 0.16, 0.38], ["def", 0.16, 0.62], ["def", 0.16, 0.86],
		["mid", 0.3, 0.14], ["mid", 0.3, 0.38], ["mid", 0.3, 0.62], ["mid", 0.3, 0.86], ["fwd", 0.42, 0.4],
		["fwd", 0.42, 0.6]],
}
## Outfield lines, back to front, for the other team sizes.
const LINES := {2: [1], 3: [1, 1], 4: [2, 1], 6: [2, 2, 1], 8: [3, 3, 1], 9: [3, 3, 2], 10: [4, 3, 2]}


class Pin:
	var t := 0.0
	var pos := Vector2.ZERO
	var r := Vector2.ZERO          ## the correction at t: pos minus the free track there
	var ramp := 1.0                ## how long it fades in before t and out after (longer for a bigger one)

	func _init(at := 0.0, p := Vector2.ZERO) -> void:
		t = at
		pos = p


## A stretch a player follows exactly (with the ball at their feet): a cubic Hermite curve.
class Seg:
	var t0 := 0.0
	var t1 := 0.0
	var a := Vector2.ZERO
	var va := Vector2.ZERO
	var b := Vector2.ZERO
	var vb := Vector2.ZERO

	func at(t: float) -> Vector2:
		var d := maxf(0.0001, t1 - t0)
		var u := clampf((t - t0) / d, 0.0, 1.0)
		var u2 := u * u
		var u3 := u2 * u
		return a * (2.0 * u3 - 3.0 * u2 + 1.0) + va * d * (u3 - 2.0 * u2 + u) + b * (-2.0 * u3 + 3.0 * u2) + vb * d * (u3 - u2)

	func vel(t: float) -> Vector2:
		var d := maxf(0.0001, t1 - t0)
		var u := clampf((t - t0) / d, 0.0, 1.0)
		var u2 := u * u
		return (a * (6.0 * u2 - 6.0 * u) + va * d * (3.0 * u2 - 4.0 * u + 1.0) + b * (-6.0 * u2 + 6.0 * u) + vb * d * (3.0 * u2 - 2.0 * u)) / d


## A stretch a player follows exactly along points at equal times (a celebration's run): Catmull-Rom between them.
class Path extends Seg:
	var pts := PackedVector2Array()

	func at(t: float) -> Vector2:
		var n := pts.size()
		if n < 2:
			return a
		var f := clampf((t - t0) / maxf(0.0001, t1 - t0), 0.0, 1.0) * float(n - 1)
		var k := mini(int(floor(f)), n - 2)
		var u := f - float(k)
		var p0 := pts[maxi(0, k - 1)]
		var p1 := pts[k]
		var p2 := pts[k + 1]
		var p3 := pts[mini(n - 1, k + 2)]
		var u2 := u * u
		return 0.5 * ((2.0 * p1) + (-p0 + p2) * u + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * u2
			+ (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * u2 * u)

	func vel(t: float) -> Vector2:
		return (at(t + 0.02) - at(t - 0.02)) / 0.04


class PlayerPlan:
	var id := ""
	var name := ""
	var number := 0
	var team := 0
	var idx := 0
	var keeper := false
	var role := "mid"
	var spot := Vector2(0.3, 0.5)  ## the kickoff spot (0 to 1) for a side that attacks toward x = 1
	var ph := Vector4.ZERO         ## the phases of the player's own drift
	var xs := PackedFloat32Array()
	var ys := PackedFloat32Array()
	var pins: Array[Pin] = []
	var segs: Array[Seg] = []
	var marks: Array[Pin] = []     ## where the simulated track is put right (_settle), in time order: the pins, and the
	var marked := 0                ## end of each stretch on the ball; so many of them are by now,
	var started := 0               ## and so many stretches have their start speed
	var pos := Vector2.ZERO        ## while simulating
	var vel := Vector2.ZERO
	var pin_i := 0
	var seg_i := 0


## The ball's path between two times: one kind of motion each.
class Leg:
	var t0 := 0.0
	var t1 := 0.0
	var kind := "rest"             ## rest | roll | air | carry | held | net
	var a := Vector3.ZERO
	var b := Vector3.ZERO
	var vy := 0.0                  ## air: the upward speed at the start
	var v0 := 0.0                  ## roll: the speed at the start
	var decel := 0.0
	var curl := 0.0                ## air: the sideways bend (m at the middle)
	var seg: Seg = null            ## carry: the carrier's curve
	var p := -1                    ## carry, held: the player
	var din := Vector2.RIGHT       ## carry: where the ball sits at the start (toward the pass that came in)
	var dout := Vector2.RIGHT      ## carry: where it sits at the end (the next kick's way); held: the keeper's facing
	var low := Vector2.ZERO        ## held: after a dive, the way to the hands on the ground (zero: none)
	var blend_in := false          ## held: from a at the start into the hands
	var release := false           ## held: out of the hands to b at the end


## Something a player does, for the view to play: a move by its name (SoccerMoves: pass, shot, header, throw, punt,
## tackle, poke, fall, lunge, dive, catch, hug, cheer, dance, grump), or "celebration" (the scorer's: `style` the act
## they wear, Celebrate's, run `room` as far; "" for the plain cheer); from t for dur seconds, toward dir (side: a
## dive's side, -1 or 1, as the keeper sees it).
class Act:
	var p := -1
	var t := 0.0
	var dur := 0.5
	var kind := ""
	var dir := Vector2.ZERO
	var side := 0.0
	var style := ""
	var room := 1.0
	var arms := false             ## the arms and the body alone for who runs as it starts: their legs run on


var tl: SoccerTimeline
var n := 5
var L := 15.0                     ## half the pitch's length (to the lines' outer edges)
var W := 10.0                     ## half its width
var goal_w := 1.2                 ## half the goal's width
var goal_h := 1.7
var net_d := 1.0                  ## the goal's depth
var area_d := 5.5                 ## the penalty area's depth and half width
var area_w := 5.5
var box_d := 2.0                  ## the goal area's depth and half width
var box_w := 2.5
var spot_d := 4.0                 ## the penalty spot from the goal line
var circle_r := 3.0
var line_w := 0.1
var run_off := 1.5                ## the grass beyond the lines
var t0 := -PRE
var t1 := 0.0
var players: Array[PlayerPlan] = []
var legs: Array[Leg] = []
var acts: Array[Act] = []
var hints: Array[Dictionary] = []   ## for the camera: {t, kind (kickoff, shot, save, goal, miss, tackle, half_time, end), p, team}
var touches: Array[Dictionary] = []   ## every touch: {t, p, kind, key}
var phases: Array[Dictionary] = []    ## dead time: {t0, t1, kind (goal, restart, half, end), team, ...}
var headers: Array[Dictionary] = []   ## the shots that are headers: {t, p, by (the crosser), pass (the timeline's
                                      ## cross: its time), kick (when the crosser kicks it: later, after taking it on)}
## for the camera: each scorer's celebration, {p, goal (its time), t0, t1 (the act), style ("" for the plain cheer),
## from and dir (where it starts, facing), centre and span (the ground it covers, m)}
var celebrations: Array[Dictionary] = []
var end_at := INF                 ## the final whistle, once the story has come to it
var winner := -1                  ## and who has won then: 0 home, 1 away, -1 a draw
var meeting: Array[int] = []      ## who comes together after it: the winners, both sides after a draw
var _spots: Dictionary = {}       ## and where each of them stands then
var star := -1                    ## the player of the match among the winners who come together, in the middle of the
                                  ## front row (-1: none, or not known yet)
var _own: Dictionary = {}         ## a little of each one's own in where they stand
var build_ms := 0                 ## what making it took, all its pieces together
var made := false                 ## the whole plan is here (begin, work)
var made_to := -INF               ## and until then this is how far it is made (INF once all of it is)

var _step := -1                   ## the next step of the players' run to work out (-1: the story comes first)
var _steps := 0
var _making := false              ## in work(): a place is the track's own there, without corrections
var _work_us := 0
var _seed := 1
var _by_id: Dictionary = {}
var _ball_t := -PRE               ## the ball's path is known up to here
var _ball := Vector3.ZERO         ## and is here then
var _holder := -1                 ## who has the ball then (-1: nobody)
var _held := false                ## the holder is a keeper with it in the hands
var _h_root := Vector2.ZERO       ## the holder's feet then
var _h_dir := Vector2.RIGHT       ## and where the ball sits from them
var _dead := true                 ## the ball is out of play (before a kickoff, after a goal, half time, out)
var _press: Array[int] = [-1, -1]
var _has_end := false
var _cut := false                 ## the last pass was cut out on its way (its tackle comes next)
var _header_p := -1               ## a cross is on its way to this player's head, for the shot at _header_t
var _header_t := 0.0


## Makes the plan on a match area (the stadium layout's `match_area`, as SoccerPitch.read_area reads it; {} is the
## soccer club's own pitch, 30 x 20 m).
func build(timeline: SoccerTimeline, area := {}) -> void:
	begin(timeline, area)
	work()


## The same plan a little at a time, for a place that goes on meanwhile (SoccerLive): begin once, then work in each
## frame until it answers true.
func begin(timeline: SoccerTimeline, area := {}) -> void:
	made = false
	made_to = -INF
	_step = -1
	_work_us = 0
	tl = timeline
	n = clampi(tl.size, 1, 11)
	var a := SoccerPitch.read_area(area)
	var size: Vector2 = a.size
	var goal: Vector3 = a.goal
	L = size.x * 0.5
	W = size.y * 0.5
	goal_w = goal.x * 0.5
	goal_h = goal.y
	net_d = goal.z
	area_d = (a.penalty_area as Vector2).x
	area_w = (a.penalty_area as Vector2).y * 0.5
	box_d = (a.goal_area as Vector2).x
	box_w = (a.goal_area as Vector2).y * 0.5
	spot_d = float(a.penalty_spot)
	circle_r = float(a.centre_circle)
	line_w = float(a.line_width)
	run_off = float(a.run_off)
	_seed = (tl.seed_value & 0x7FFFFFFF) | 1
	t0 = (tl.moments[0].t if not tl.moments.is_empty() else 0.0) - PRE
	t1 = tl.duration + POST


## Goes on with the plan for about `budget_ms` (all of it without one): first the story of the ball, with the players at
## their kickoff spots, a piece of its own; then their run, as many steps as fit (one at least). True once it is made.
func work(budget_ms := INF) -> bool:
	if made:
		return true
	var start := Time.get_ticks_usec()
	var whole := is_inf(budget_ms)
	_making = true
	if _step < 0:
		_setup_players()
		_story()
		_start_run()
		_step = 0
	if whole or Time.get_ticks_usec() - start < budget_ms * 1000.0:
		while _step < _steps:
			_run(_step)
			_step += 1
			if not whole and Time.get_ticks_usec() - start >= budget_ms * 1000.0:
				break
		_settle()
		made = _step >= _steps
	_making = false
	_work_us += Time.get_ticks_usec() - start
	build_ms = roundi(_work_us / 1000.0)
	return made


## Makes what is still missing up to plan time t, now.
func need(t: float) -> void:
	while made_to < t and not _making:
		work(1.0)


## Kickoff spots for a side of `size`, keeper first: [role, x, y] on the 0 to 1 pitch, attacking toward x = 1.
static func kickoff_spots(size: int) -> Array:
	if SPOTS.has(size):
		return SPOTS[size]
	var out: Array = [["gk", 0.04, 0.5]]
	var lines: Array = LINES.get(clampi(size, 2, 11), [1])
	for li in lines.size():
		var k := int(lines[li])
		var x := lerpf(0.17, 0.41, float(li) / maxf(1.0, float(lines.size() - 1))) if lines.size() > 1 else 0.3
		var role := "def" if li == 0 and lines.size() > 1 else ("fwd" if li == lines.size() - 1 else "mid")
		for j in k:
			out.append([role, x, 0.5 if k == 1 else lerpf(0.22, 0.78, float(j) / float(k - 1))])
	out.resize(maxi(1, size))
	return out


## Where a player stands in the team's shape, on the 0 to 1 pitch in the side's own frame (0 its own goal line):
## from the kickoff spot, stretched over the pitch, shifted with the ball (ball_own, in the same frame), wider and
## higher when the side has the ball. The stand-in match maker uses it too.
static func shape_norm(spot: Vector2, keeper: bool, ball_own: Vector2, attacking: bool) -> Vector2:
	if keeper:
		var out := clampf((ball_own.x - 0.25) / 0.75, 0.0, 1.0)
		return Vector2(0.022 + 0.06 * out, 0.5 + clampf((ball_own.y - 0.5) * 0.3, -0.045, 0.045))
	var x := 0.07 + (spot.x - 0.04) * 1.75
	x += (ball_own.x - 0.5) * 0.42 + (0.05 if attacking else -0.05)
	var y := 0.5 + (spot.y - 0.5) * (1.0 if attacking else 0.78) + (ball_own.y - 0.5) * 0.22
	return Vector2(clampf(x, 0.05, 0.95), clampf(y, 0.04, 0.96))


# --- random numbers -----------------------------------------------------------------------------------------------

func _rand() -> float:
	_seed = (_seed + 0x6D2B79F5) & 0xFFFFFFFF
	var a := PadelSim._imul(_seed ^ (_seed >> 15), 1 | _seed)
	a = ((a + PadelSim._imul(a ^ (a >> 7), 61 | a)) & 0xFFFFFFFF) ^ a
	return float((a ^ (a >> 14)) & 0xFFFFFFFF) / 4294967296.0


func _r(lo: float, hi: float) -> float:
	return lo + (hi - lo) * _rand()


# --- the pitch, the players and their shape -----------------------------------------------------------------------

## A contract point (0 to 1) in metres.
func to_m(v: Vector2) -> Vector2:
	return Vector2((v.x - 0.5) * 2.0 * L, (v.y - 0.5) * 2.0 * W)


## Metres as a contract point.
func to_n(m: Vector2) -> Vector2:
	return Vector2(m.x / (2.0 * L) + 0.5, m.y / (2.0 * W) + 0.5)


func _setup_players() -> void:
	players.clear()
	_by_id.clear()
	for ti in 2:
		var team := tl.teams[ti]
		var spots := kickoff_spots(team.players.size())
		for j in team.players.size():
			var tp := team.players[j]
			var p := PlayerPlan.new()
			p.id = tp.id
			p.name = tp.name
			p.number = tp.number
			p.team = ti
			p.idx = j
			p.role = tp.role
			p.keeper = tp.role == "gk"
			var sp: Array = spots[mini(j, spots.size() - 1)]
			p.spot = tp.spot if tp.spot.x >= 0.0 else Vector2(float(sp[1]), float(sp[2]))
			p.spot.x = minf(p.spot.x, 0.47)
			p.ph = Vector4(_r(0, TAU), _r(0, TAU), _r(0.13, 0.27), _r(0.11, 0.23))
			_by_id[p.id] = players.size()
			players.append(p)


## +1 when this side attacks +x at time t (home in the first half), else -1.
func attack_dir(team: int, t: float) -> float:
	var first := t < (tl.half_s + tl.second_kickoff) * 0.5
	return (1.0 if team == 0 else -1.0) * (1.0 if first else -1.0)


## The centre of the goal a side attacks at time t.
func goal_of(team: int, t: float) -> Vector2:
	return Vector2(attack_dir(team, t) * L, 0.0)


## Where a player would be in the team's shape at time t, with the ball at `ball` and their side on it or not.
func shape(p: PlayerPlan, t: float, ball: Vector2, attacking: bool) -> Vector2:
	var s := attack_dir(p.team, t)
	var bn := to_n(ball)
	var own := Vector2(bn.x if s > 0.0 else 1.0 - bn.x, bn.y)
	var nn := shape_norm(p.spot, p.keeper, own, attacking)
	var out := to_m(Vector2(nn.x if s > 0.0 else 1.0 - nn.x, nn.y))
	if not p.keeper:
		out += Vector2(sin(t * p.ph.z + p.ph.x), sin(t * p.ph.w + p.ph.y)) * minf(2.0, L * 0.05)
		out.x = clampf(out.x, -L + 1.5, L - 1.5)
		out.y = clampf(out.y, -W + 0.8, W - 0.8)
	return out


## A player's place for a kickoff at time t: their kickoff spot, outside the centre circle.
func _kickoff_spot(p: PlayerPlan, t: float) -> Vector2:
	var s := attack_dir(p.team, t)
	var m := to_m(Vector2(p.spot.x if s > 0.0 else 1.0 - p.spot.x, p.spot.y))
	if not p.keeper and m.length() < circle_r + 0.6:
		m = m.normalized() * (circle_r + 0.6) if m.length() > 0.01 else Vector2(-s * (circle_r + 0.6), 0.0)
	return m


## The side's kicker for a kickoff: its most forward player.
func _kicker_of(team: int) -> int:
	var best := -1
	for i in players.size():
		var p := players[i]
		if p.team == team and not p.keeper and (best < 0 or p.spot.x > players[best].spot.x):
			best = i
	return best if best >= 0 else _first_of(team)


func _first_of(team: int) -> int:
	for i in players.size():
		if players[i].team == team:
			return i
	return 0


func index_of(id: String) -> int:
	return int(_by_id.get(id, -1))


func _keeper_of(team: int) -> int:
	for i in players.size():
		if players[i].team == team and players[i].keeper:
			return i
	return _first_of(team)


## The player of `team` nearest to `at` in the shape at time t (outfield, not `not_me`).
func _nearest(team: int, at: Vector2, t: float, not_me := -1) -> int:
	var best := INF
	var w := -1
	for q in players.size():
		if players[q].team == team and not players[q].keeper and q != not_me:
			var d := shape(players[q], t, at, true).distance_to(at)
			if d < best:
				best = d
				w = q
	return w if w >= 0 else _first_of(team)


# --- the story: the ball's path and the pins, moment by moment ------------------------------------------------------

func _story() -> void:
	legs.clear()
	acts.clear()
	hints.clear()
	touches.clear()
	phases.clear()
	headers.clear()
	celebrations.clear()
	end_at = INF
	winner = -1
	meeting.clear()
	star = -1
	_own.clear()
	_spots.clear()
	_header_p = -1
	_ball_t = t0
	_ball = Vector3(0, BALL_R, 0)
	_holder = -1
	_held = false
	_dead = true
	_has_end = false
	_cut = false
	var ms := tl.moments
	var skip := {}
	var first := true
	for i in ms.size():
		if skip.has(i):
			continue
		var m := ms[i]
		var nx: SoccerTimeline.Moment = ms[i + 1] if i + 1 < ms.size() else null
		var by := index_of(m.by)
		var a := to_m(m.at) if m.at.x >= 0.0 else Vector2(_ball.x, _ball.z)
		var e := to_m(m.end) if m.end.x >= 0.0 else a
		match m.kind:
			"kickoff":
				_kickoff(m, by, a, e, nx, first)
				first = false
			"pass":
				if by >= 0:
					_bring(by, m.t, a, e - a)
					_pass(by, m.t, a, e, index_of(m.to), nx)
			"dribble":
				if by >= 0:
					_bring(by, m.t, a, e - a)
					_dribble(m, by, a, e, nx)
			"tackle":
				if by >= 0:
					_tackle(m, by, a, nx)
			"shot":
				if by >= 0:
					var hit: SoccerTimeline.Moment = null
					if nx != null and nx.kind in ["goal", "save"]:
						hit = nx
						skip[i + 1] = true
					var out := hit.kind if hit != null else ("wide" if m.result != "goal" and m.result != "save" else m.result)
					var after: SoccerTimeline.Moment = ms[i + 2] if hit != null and i + 2 < ms.size() else nx
					_shot(m, by, a, e, out, hit, after)
			"save", "goal":
				# a save or a goal without its shot: the shot comes just before it
				_lone(m, by, a, nx)
			"half_time":
				_whistle(m.t, "half", nx)
			"end":
				_whistle(m.t, "end", nx)
	if not _has_end:
		_whistle(maxf(_ball_t, tl.duration), "end", null)
	_rest_until(t1 + 1.0)


## Rests the ball where it is until time t.
func _rest_until(t: float) -> void:
	if t <= _ball_t:
		return
	var lg := Leg.new()
	lg.t0 = _ball_t
	lg.t1 = t
	lg.kind = "rest"
	lg.a = _ball
	lg.b = _ball
	legs.append(lg)
	_ball_t = t


## Rests the ball until t, then puts it somewhere else (while the picture is elsewhere).
func _put(t: float, at: Vector3) -> void:
	_rest_until(t)
	_ball = at


## A new leg of the ball's path from the current end of it (never going back in time).
func _leg(kind: String, ta: float, tb: float) -> Leg:
	_rest_until(ta)
	var lg := Leg.new()
	lg.kind = kind
	lg.t0 = _ball_t
	lg.t1 = maxf(tb, lg.t0)
	lg.a = _ball
	legs.append(lg)
	_ball_t = lg.t1
	return lg


func _pin(p: int, t: float, at: Vector2) -> void:
	if p < 0:
		return
	var pl := players[p]
	for i in range(pl.pins.size() - 1, -1, -1):
		if absf(pl.pins[i].t - t) < 0.02:
			pl.pins.remove_at(i)   # a later pin at the same time wins
	pl.pins.append(Pin.new(t, at))


func _act(p: int, t: float, kind: String, dur: float, dir := Vector2.ZERO, side := 0.0) -> Act:
	if p < 0:
		return null
	var a := Act.new()
	a.p = p
	a.t = t
	a.kind = kind
	a.dur = dur
	a.dir = dir.normalized() if dir.length() > 0.001 else Vector2.ZERO
	a.side = side
	acts.append(a)
	return a


func _touch(t: float, p: int, kind: String, key := false) -> void:
	touches.append({"t": t, "p": p, "kind": kind, "key": key})


func _hint(t: float, kind: String, p := -1, team := -1) -> void:
	hints.append({"t": t, "kind": kind, "p": p, "team": team})


## Player p's way forward at time t.
func _forward(p: int, t: float) -> Vector2:
	return Vector2(attack_dir(players[p].team, t), 0.0)


## Player p has the ball at `a` at time t, about to play it toward `face`: the holder carries it there; a teammate
## passes it on (a pass the timeline left out); the other side loses it to p there; or p walks to a loose or dead ball.
func _bring(p: int, t: float, a: Vector2, face: Vector2) -> void:
	var f := face.normalized() if face.length() > 0.05 else _forward(p, t)
	var root := a - f * (0.3 if _held and _holder == p else REACH)
	var team := players[p].team
	if _holder == p:
		_carry_to(p, t, root, f)
		return
	if _holder >= 0 and players[_holder].team == team and t - _ball_t > 0.8:
		# a teammate has it: they pass it on
		var q := _holder
		var gap := t - _ball_t
		var tk := _ball_t + minf(0.7, gap * 0.3)
		var meet := a - f * minf(3.0, gap * 0.8)
		var qf := (meet - _h_root).normalized() if (meet - _h_root).length() > 0.05 else f
		_carry_to(q, tk, _h_root, qf)
		var t_arr := tk + clampf(Vector2(_ball.x, _ball.z).distance_to(meet) / 12.0, 0.3, maxf(0.3, (t - tk) * 0.6))
		_kick_to(q, tk, meet, p, t_arr, false)
		_carry_to(p, t, root, f)
		return
	if _holder >= 0 and players[_holder].team != team:
		# the other side has it: p takes it off them at a
		var q := _holder
		var qf := (a - (_h_root + _h_dir * REACH)).normalized() if (a - (_h_root + _h_dir * REACH)).length() > 0.3 else _h_dir
		if _held:
			_carry_to(q, t, a - qf * 0.3, qf)
		else:
			_carry_to(q, t, a - qf * REACH, qf)
		_steal(p, q, t, a, qf, false)
		_carry_to(p, t, root, f)
		return
	# nobody has it (or a teammate with no time to pass): p plays it where it is
	var ball2 := Vector2(_ball.x, _ball.z)
	if ball2.distance_to(a) > 0.35 or _ball.y > BALL_R + 0.05:
		if _dead or _holder >= 0:
			_put(maxf(_ball_t, t - 0.05), Vector3(a.x, BALL_R, a.y))
		else:
			# a loose ball rolls on to where it is played
			_flight(_ball, Vector3(a.x, BALL_R, a.y), _ball_t, maxf(_ball_t + 0.3, t - 0.05), false)
	_rest_until(t)
	_ball = Vector3(a.x, BALL_R, a.y)
	_pin(p, t, root)
	_holder = p
	_held = false
	_h_root = root
	_h_dir = f
	_dead = false


## The holder p takes the ball from where they have it to feet `end` at time t, where it sits toward `f`: a carry
## (the dribble's curve), a keeper's walk with it in the hands, or one touch when there is no time.
func _carry_to(p: int, t: float, end: Vector2, f: Vector2) -> void:
	var dur := t - _ball_t
	end.x = clampf(end.x, -L - 0.2, L + 0.2)
	end.y = clampf(end.y, -W - 0.2, W + 0.2)
	if _held:
		var hands := Vector3(end.x + f.x * 0.3, 1.0, end.y + f.y * 0.3)
		if dur > 0.0:
			var lg := _leg("held", _ball_t, t)
			lg.p = p
			lg.dout = f
			lg.blend_in = true
			lg.release = true
			lg.b = hands
		_pin(p, t, end)
		_h_root = end
		_h_dir = f
		_ball = hands
		return
	var at := Vector3(end.x + f.x * REACH, BALL_R, end.y + f.y * REACH)
	if dur < 0.15:
		# one touch: the ball goes round to the kicking foot
		if dur > 0.0:
			_flight(_ball, at, _ball_t, t, false)
		_pin(p, t, end)
		_h_root = end
		_h_dir = f
		_ball = at
		_ball_t = maxf(_ball_t, t)
		return
	var sg := Seg.new()
	sg.t0 = _ball_t
	sg.t1 = t
	sg.a = _h_root
	sg.b = end
	var go := end - _h_root
	sg.vb = go.normalized() * minf(2.4, go.length() / dur * 1.2) if go.length() > 0.05 else Vector2.ZERO
	players[p].segs.append(sg)
	var lg := _leg("carry", _ball_t, t)
	lg.seg = sg
	lg.p = p
	lg.din = _h_dir
	lg.dout = f
	lg.b = at
	_pin(p, t, end)
	_h_root = end
	_h_dir = f
	_ball = at


## The holder kicks at time t (the ball at their foot, or in a keeper's hands) to `to`, who meets it at `meet` at
## t_arr, a little short of where it goes when there is time to take it on.
func _kick_to(p: int, t: float, meet: Vector2, to: int, t_arr: float, key: bool) -> void:
	var from := _ball
	var from2 := Vector2(from.x, from.z)
	var u := (meet - from2).normalized() if (meet - from2).length() > 0.01 else _forward(p, t)
	var d := from2.distance_to(meet)
	var hands := _held or from.y > 0.5
	var air := hands or d > maxf(20.0, L * 0.8)
	t_arr = maxf(t_arr, t + 0.2)
	_flight(from, Vector3(meet.x, BALL_R, meet.y), t, t_arr, air)
	var mv := ("throw" if d < 20.0 else "punt") if hands else "pass"
	_act(p, SoccerMoves.start(mv, t), mv, SoccerMoves.length(mv), u)
	_touch(t, p, "kick", key)
	if to < 0:
		_holder = -1
		_held = false
		return
	var din := -u
	_pin(to, t_arr, meet - din * REACH)
	_touch(t_arr, to, "receive")
	_holder = to
	_held = false
	_h_root = meet - din * REACH
	_h_dir = din
	_dead = false


## A pass (or the kickoff's) at time t from `a` to `e`, to player `to`: firm enough to leave time to control it.
func _pass(by: int, t: float, a: Vector2, e: Vector2, to: int, nx: SoccerTimeline.Moment) -> void:
	var team := players[by].team
	if to < 0:
		var nb := index_of(nx.by) if nx != null else -1
		if nx != null and nx.kind == "tackle" and nb >= 0 and players[nb].team != team:
			# cut out on its way (the engine's pass without a receiver): the tackle's player meets it at `end`, at the
			# tackle's time
			_kick_to(by, t, e, nb, maxf(nx.t, t + 0.3), true)
			_cut = true
			return
		to = nb if nb >= 0 else _nearest(team, e, t, by)
	if _heads(by, t, a, e, to, nx):
		_cross(by, t, e, to, nx.t)
		return
	var d := a.distance_to(e)
	var gap := maxf(0.35, (nx.t if nx != null else t + 3.0) - t)
	var v := clampf(6.5 + d * 0.45, 8.0, 22.0)
	var fly := clampf(d / v, 0.2, maxf(0.2, gap - 0.2))
	var u := (e - a).normalized() if d > 0.01 else _forward(by, t)
	var short := clampf((gap - fly) * 0.6, 0.0, 1.0) if d > 3.0 else 0.0
	var meet := e - u * short
	_kick_to(by, t, meet, to, t + fly * (d - short) / maxf(0.01, d), true)


## Whether a pass is a cross its player heads at goal: from a wing (a long way from the middle of the pitch) into or
## near the box, to the player who shoots from where it arrives soon after (the timeline's next moment).
func _heads(by: int, t: float, a: Vector2, e: Vector2, to: int, nx: SoccerTimeline.Moment) -> bool:
	if to < 0 or nx == null or nx.kind != "shot" or index_of(nx.by) != to or players[to].keeper or nx.at.x < 0.0:
		return false
	if to_m(nx.at).distance_to(e) > 0.3 or nx.t - t > 2.6 or nx.t - t < 0.6:
		return false
	var gx := attack_dir(players[to].team, nx.t) * L
	return absf(a.y) > W * 0.45 and a.distance_to(e) > 4.0 and absf(gx - e.x) < area_d * 1.5 and absf(e.y) < area_w * 1.2


## A cross: the player on the ball lifts it from `a` to the head of `to` at `e` (HEAD high) at t_head, a touch first
## when there is time; the shot at t_head is a header.
func _cross(by: int, t: float, e: Vector2, to: int, t_head: float) -> void:
	var from2 := Vector2(_ball.x, _ball.z)
	var fly := clampf(from2.distance_to(e) / 8.0, 0.7, 1.2)
	var tk := maxf(t, t_head - fly)
	var f := (e - from2).normalized() if from2.distance_to(e) > 0.05 else _forward(by, t)
	if tk > t + 0.15:
		_carry_to(by, tk, _h_root + f * minf(1.2, (tk - t) * 1.6), f)
	from2 = Vector2(_ball.x, _ball.z)
	_flight(_ball, Vector3(e.x, HEAD, e.y), tk, t_head, true)
	_act(by, SoccerMoves.start("pass", tk), "pass", SoccerMoves.length("pass"), e - from2)
	_touch(tk, by, "kick", true)
	var goal := goal_of(players[to].team, t_head)
	var g := (goal - e).normalized() if goal.distance_to(e) > 0.05 else _forward(to, t_head)
	_pin(to, t_head, e - g * HEAD_REACH)
	_holder = -1
	_held = false
	_dead = false
	_header_p = to
	_header_t = t_head
	headers.append({"t": t_head, "p": to, "by": by, "pass": t, "kick": tk})


## A dribble from `a` to `e`: the carry itself is the next moment's (it brings the ball to `end`); here the player
## beaten lunges at it as it goes past.
func _dribble(m: SoccerTimeline.Moment, by: int, a: Vector2, e: Vector2, nx: SoccerTimeline.Moment) -> void:
	var past := index_of(m.past)
	if past < 0 or players[past].team == players[by].team:
		return
	var t_end := nx.t if nx != null else m.t + 2.0
	var tm := lerpf(m.t, t_end, 0.45)
	var u := (e - a).normalized() if a.distance_to(e) > 0.05 else _forward(by, m.t)
	var side := 1.0 if _rand() < 0.5 else -1.0
	var at := a.lerp(e, 0.5) + u.orthogonal() * side * 0.9
	_pin(past, tm, at)
	_act(past, SoccerMoves.start("lunge", tm), "lunge", SoccerMoves.length("lunge"), a.lerp(e, 0.5) - at)
	_touch(tm, past, "beaten")


## Player p wins the ball from q at `a` at time t (q's ball, sitting toward qf): a slide or a poke.
func _steal(p: int, q: int, t: float, a: Vector2, qf: Vector2, slide: bool) -> void:
	var side := 1.0 if _rand() < 0.5 else -1.0
	var adir := (-qf * 0.55 + qf.orthogonal() * side).normalized()
	_pin(p, t, a - adir * REACH)
	_touch(t, p, "tackle", true)
	_hint(t, "tackle", p, players[p].team)
	if slide:
		_act(p, SoccerMoves.start("tackle", t), "tackle", SoccerMoves.length("tackle"), adir)
		_act(q, t + 0.05, "fall", SoccerMoves.length("fall"), qf)
	else:
		_act(p, SoccerMoves.start("poke", t), "poke", SoccerMoves.length("poke"), adir)
		_act(q, t + 0.1, "grump", 0.9, qf)
	_holder = p
	_held = false
	_h_root = a - adir * REACH
	_h_dir = adir
	_dead = false


## A tackle moment: `from` has the ball at `a` at the moment's time, and the moment's player wins it there; after a
## slide the ball runs on a little, toward where the tackler plays it next.
func _tackle(m: SoccerTimeline.Moment, by: int, a: Vector2, nx: SoccerTimeline.Moment) -> void:
	var from := index_of(m.from)
	if _cut and _holder == by:
		# the pass `from` played was cut out: `by` stretches for it where it is now
		_cut = false
		_act(by, SoccerMoves.start("poke", m.t), "poke", SoccerMoves.length("poke"), _h_dir)
		_touch(m.t, by, "tackle", true)
		_hint(m.t, "tackle", by, players[by].team)
		if from >= 0:
			_act(from, m.t + 0.1, "grump", 0.9, Vector2.ZERO)
		return
	_cut = false
	if from < 0 or players[from].team == players[by].team:
		from = _holder if _holder >= 0 and players[_holder].team != players[by].team else -1
	if from < 0:
		_bring(by, m.t, a, _forward(by, m.t))
		return
	if _holder != from:
		_bring(from, maxf(_ball_t, m.t - 0.4), a, _forward(from, m.t))
	var qf := (a - _h_root).normalized() if (a - _h_root).length() > 0.3 else _h_dir
	if _held:
		_carry_to(from, m.t, a - qf * 0.3, qf)
	else:
		_carry_to(from, m.t, a - qf * REACH, qf)
	# a slide when there is time to get up (else a poke); after a slide the ball runs on toward where the tackler plays
	# it next, unless that is right here (the match engine's tackles: the next moment starts where it was won)
	var t_next := nx.t if nx != null else m.t + 2.0
	var next_at := to_m(nx.at) if nx != null and nx.at.x >= 0.0 else a + _h_dir * 1.6
	var slide := _rand() < 0.5 and t_next - m.t > 1.7
	_steal(by, from, m.t, a, qf, slide)
	if not slide or next_at.distance_to(a) < 1.5:
		return
	var run := next_at - a
	var loose := a + (run.normalized() * minf(2.2, run.length()) if run.length() > 0.5 else _h_dir * 1.2)
	var t_up := minf(m.t + _r(0.8, 1.1), t_next - 0.15)
	if t_up > m.t + 0.3:
		_flight(_ball, Vector3(loose.x, BALL_R, loose.y), m.t, t_up, false)
		var lf := (loose - a).normalized() if loose.distance_to(a) > 0.05 else _h_dir
		_pin(by, t_up, loose - lf * REACH)
		_h_root = loose - lf * REACH
		_h_dir = lf


## A shot at its moment's time from `a` toward `e` (on the goal line): `out` is goal, save or wide; `hit` the goal or
## save moment (its time is when the ball crosses the line or meets the keeper); `after` the moment after those.
func _shot(m: SoccerTimeline.Moment, by: int, a: Vector2, e: Vector2, out: String, hit: SoccerTimeline.Moment, after: SoccerTimeline.Moment) -> void:
	var team := players[by].team
	var s := attack_dir(team, m.t)
	var gx := s * L
	e.x = gx
	# a header: the cross is at the player's head now (_cross); else the player brings the ball to its place
	var header := _header_p == by and absf(_header_t - m.t) < 0.05
	_header_p = -1
	if not header:
		_bring(by, m.t, a, e - a)
	var d := a.distance_to(e)
	var v := clampf(14.0 + L * 0.15, 17.0, 26.0) * (0.6 if header else 1.0)
	var t_hit := hit.t if hit != null else m.t + clampf(d / v, 0.4, 1.6)
	t_hit = maxf(t_hit, m.t + 0.3)
	var t_k := m.t if header else clampf(t_hit - d / v, m.t, t_hit - 0.3)
	if t_k > m.t + 0.15:
		# a touch to set it up, then the shot
		var f := (e - a).normalized()
		var setup := a + f * minf(1.6, (t_k - m.t) * 2.2)
		_carry_to(by, t_k, setup - f * REACH, f)
	var from := _ball
	var from2 := Vector2(from.x, from.z)
	var dir := (e - from2).normalized()
	_holder = -1
	_held = false
	_touch(t_k, by, "shot", true)
	_hint(t_k, "shot", by, team)
	var mv := "header" if header else "shot"
	_act(by, SoccerMoves.start(mv, t_k), mv, SoccerMoves.length(mv), dir)
	var gk := index_of(hit.by) if hit != null and hit.kind == "save" else -1
	if gk < 0 or players[gk].team == team:
		gk = _keeper_of(1 - team)
	match out:
		"goal":
			var y := clampf(e.y, -goal_w + 0.25, goal_w - 0.25)
			var h := _r(0.15, goal_h - 0.4)
			_flight_shot(from, Vector3(gx, h, y), t_k, t_hit)
			var lg := _leg("net", t_hit, t_hit + 0.9)
			lg.b = Vector3(gx + s * net_d * 0.75, BALL_R, y * 0.92)
			_ball = lg.b
			_touch(t_hit, by, "goal", true)
			_hint(t_hit, "goal", by, team)
			# the keeper dives the right way, too late (or just watches it in)
			if absf(y) > goal_w * 0.35:
				var side := signf(y) * -s
				_act(gk, t_hit - 0.4, "dive", 1.8, Vector2(-s, 0.0), side)
				_pin(gk, t_hit + 0.15, Vector2(gx - s * 0.6, y * 0.4))
			_goal_time(by, t_hit, team, from2, after)
		"save":
			var sp := to_m(hit.at) if hit != null and hit.at.x >= 0.0 else Vector2(gx - s * 0.5, e.y)
			sp.x = gx - s * clampf(absf(gx - sp.x), 0.35, 1.4)
			sp.y = clampf(sp.y, -goal_w + 0.2, goal_w - 0.2)
			var h := _r(0.3, goal_h - 0.5)
			_flight_shot(from, Vector3(sp.x, h, sp.y), t_k, t_hit)
			var dive := absf(sp.y) > 0.65
			var hold := Leg.new()
			var kroot := sp + Vector2(s * 0.3, 0.0)
			if dive:
				var sd := signf(sp.y)
				kroot = Vector2(sp.x + s * 0.12, sp.y - sd * 0.95)
				_act(gk, t_hit - 0.42, "dive", 2.0, Vector2(-s, 0.0), sd * -s)
				_pin(gk, t_hit - 0.45, Vector2(kroot.x, kroot.y * 0.5))
			else:
				_act(gk, SoccerMoves.start("catch", t_hit), "catch", SoccerMoves.length("catch"), Vector2(-s, 0.0))
			_pin(gk, t_hit, kroot)
			_touch(t_hit, gk, "save", true)
			_hint(t_hit, "save", gk, 1 - team)
			hold = _leg("held", t_hit, t_hit + (1.3 if dive else 0.6))
			hold.p = gk
			hold.dout = Vector2(-s, 0.0)
			hold.blend_in = true
			if dive:
				hold.low = Vector2(0.0, signf(sp.y))
			_h_root = kroot + Vector2(-s, 0.0) * 0.25
			_pin(gk, hold.t1, _h_root)
			_holder = gk
			_held = true
			_dead = false
			_h_dir = Vector2(-s, 0.0)
			_ball = Vector3(_h_root.x - s * 0.28, 1.0, _h_root.y)
		_:
			# wide or over the bar: out over the line, off the boards behind the goal, and back to where the keeper
			# takes the goal kick (the match engine leaves about 2.4 s from the shot to it)
			var y := e.y
			var h := _r(0.3, 1.5) if absf(y) > goal_w else goal_h + _r(0.3, 0.9)
			var t_next := after.t if after != null else m.t + 6.0
			var spot := to_m(after.at) if after != null and after.at.x >= 0.0 else Vector2(gx - s * box_d, 0.0)
			var t_line := minf(m.t + clampf(d / v, 0.4, 1.6), t_k + maxf(0.3, (t_next - t_k) * 0.3))
			_flight_shot(from, Vector3(gx, h, y), t_k, t_line)
			_hint(t_line, "miss", by, team)
			_act(by, t_line + 0.2, "grump", 1.4, dir)
			var beyond := run_off + 0.4
			var wall_y := clampf(y + clampf(dir.y / maxf(0.1, absf(dir.x)) * beyond, -2.5, 2.5), -W - run_off, W + run_off)
			var wall := Vector3(gx + s * beyond, maxf(BALL_R + 0.1, h * 0.5), wall_y)
			var t_wall := t_line + clampf(Vector2(beyond, wall_y - y).length() / (v * 0.7), 0.12, 0.5)
			_flight(_ball, wall, t_line, t_wall, true)
			# it drops off the boards, then rolls back to the spot (and waits there when there is time)
			var drop := Vector3(wall.x - s * 0.7, BALL_R, wall.z + (spot.y - wall.z) * 0.1)
			var t_drop := t_wall + 0.35
			_flight(_ball, drop, t_wall, t_drop, true)
			var t_back := clampf(t_next - 0.3, t_drop + 0.5, t_drop + 2.4)
			_flight(_ball, Vector3(spot.x, BALL_R, spot.y), t_drop, t_back, false)
			_holder = -1
			_held = false
			_dead = false


## A save or a goal that came without its shot: the other side's (or the scorer's) shot comes just before it.
func _lone(m: SoccerTimeline.Moment, by: int, a: Vector2, nx: SoccerTimeline.Moment) -> void:
	var shot := SoccerTimeline.Moment.new()
	shot.kind = "shot"
	shot.t = maxf(_ball_t + 0.2, m.t - 0.9)
	var team := m.side if m.side >= 0 else (players[by].team if by >= 0 else 0)
	var shooter := by if m.kind == "goal" else -1
	if shooter < 0:
		shooter = _holder if _holder >= 0 and players[_holder].team != team else _kicker_of(1 - team)
	var b2 := Vector2(_ball.x, _ball.z)
	var e := a if m.kind == "goal" else Vector2(attack_dir(players[shooter].team, m.t) * L, a.y)
	_shot(shot, shooter, b2, e, m.kind, m, nx)


## Flies a shot: straight and fast, falling a little, bending a little.
func _flight_shot(a: Vector3, b: Vector3, ta: float, tb: float) -> void:
	var lg := _leg("air", ta, tb)
	lg.a = a
	lg.b = b
	var T := maxf(0.05, lg.t1 - lg.t0)
	lg.vy = ((b.y - a.y) + 0.5 * G * T * T) / T
	lg.curl = _r(-0.45, 0.45)
	_ball = b


## A ball in flight from a to b between ta and tb: rolling, or in the air.
func _flight(a: Vector3, b: Vector3, ta: float, tb: float, air: bool) -> void:
	var lg := _leg("air" if air or a.y > BALL_R + 0.05 else "roll", ta, tb)
	lg.a = a
	lg.b = b
	var T := maxf(0.05, lg.t1 - lg.t0)
	var d := Vector2(a.x, a.z).distance_to(Vector2(b.x, b.z))
	if lg.kind == "air":
		lg.vy = ((b.y - a.y) + 0.5 * G * T * T) / T
		lg.curl = _r(-0.4, 0.4) if d > 10.0 else 0.0
	else:
		var dec := ROLL
		var v0 := (d + 0.5 * dec * T * T) / T
		if v0 - dec * T < 0.0:
			v0 = 2.0 * d / T
			dec = v0 / T
		lg.v0 = v0
		lg.decel = dec
	_ball = b


## After a goal: the whole team's arms go up at once (_joy); the celebration, the keeper fetching the ball from the net
## and kicking it back, and everybody walking back for the kickoff (the moment after). The scorer runs toward the nearer
## corner and does the celebration they wear from the shop (Celebrate plays it; the plain cheer without one, and for
## bots); with time, the teammates near enough come over for the hug and the others cheer where they are.
func _goal_time(scorer: int, tg: float, team: int, shot_from: Vector2, after: SoccerTimeline.Moment) -> void:
	var t_next := after.t if after != null else tg + 20.0
	var room := t_next - tg
	var s := attack_dir(team, tg)
	# the nearer corner (the near one, by the main camera, from the middle)
	var corner := Vector2(s * (L - 2.6), (W - 2.4) * (1.0 if shot_from.y > -W * 0.25 else -1.0))
	var dir := (corner - shot_from).normalized()
	var style := _celebration_of(scorer)
	var hug_end := 0.0
	var end_at := shot_from
	var end_cele := tg + minf(3.0, room * 0.5)
	if room > 4.5:
		var croom := float(CELE_ROOM.get(style, 1.0))
		var reach := maxf(Celebrate.travel(style, 1.0, croom).length(), 1.2)
		var dur := Celebrate.length_of(style)
		var go := 0.0
		var ts := 0.0
		if room > 9.0:
			# time for it all: a run to the corner (as far as there is time for before CELE_BY), the celebration there,
			# the team's hug
			var run_t := clampf((shot_from.distance_to(corner) - reach) / 6.6, CELE_FROM - 0.3, maxf(CELE_FROM, CELE_BY - dur) - 0.3)
			go = clampf(shot_from.distance_to(corner) - reach, 0.5, run_t * 6.6)
			ts = tg + 0.3 + run_t
		else:
			# a quick restart (the match engine's: about 6 s to the kickoff): a short run toward the corner and the
			# celebration (on the spot when there is no time to run first; the plain cheer when not even that), then
			# back (a watch shows the replay over that)
			var run2 := clampf(room * 0.29, 0.85, CELE_FROM) - 0.25
			go = maxf(0.5, minf(shot_from.distance_to(corner) - 2.0 - reach, 6.4 * run2))
			ts = tg + 0.25 + run2
			if ts + dur > tg + room - 1.2:
				go = 0.0
				ts = tg + 0.25
			if ts + dur > tg + room - 1.2:
				style = ""
				dur = minf(Celebrate.CHEER, room * 0.4)
		var from := shot_from + dir * go
		_joy(scorer, tg, ts)
		end_at = _celebration(scorer, ts, dur, from, dir, style, croom, tg)
		var te := ts + dur
		var hug_t := te + (0.4 if room > 9.0 else 0.1)
		hug_end = hug_t
		var joined := 0
		var mates: Array[int] = []
		var arrive_at: Array[float] = []
		var last := hug_t
		for q in players.size():
			if players[q].team != team or q == scorer or players[q].keeper:
				continue
			var qf := shape(players[q], tg, shot_from, true)
			if room > 9.0:
				# the teammates near enough run over for the hug; the others clap from where they are
				var arrive := maxf(hug_t + _r(0.0, 0.5), tg + 0.8 + qf.distance_to(end_at) / 6.2)
				if arrive < tg + minf(room * 0.45, 9.0):
					mates.append(q)
					arrive_at.append(arrive)
					last = maxf(last, arrive)
					_joy(q, tg, minf(arrive - 0.2, tg + 2.4))
				else:
					_joy(q, tg, tg + _r(2.9, 3.7))
			else:
				# the nearest two jump on the scorer when there is time; the others clap
				var arrive2 := tg + 0.5 + qf.distance_to(end_at) / 6.4
				if joined < 2 and tg + room - 2.4 > hug_t + 0.6 and arrive2 < hug_t + 0.4:
					mates.append(q)
					arrive_at.append(maxf(arrive2, hug_t))
					joined += 1
					_joy(q, tg, minf(arrive_at[-1] - 0.2, tg + 2.4))
				else:
					_joy(q, tg, tg + _r(2.1, 2.7))
		if room > 9.0:
			hug_end = minf(maxf(hug_t + 3.2, last + 1.6), tg + room - 7.0)
		else:
			hug_end = minf(hug_t + 1.5, tg + room - 2.4)
		if hug_end > hug_t + (1.0 if room > 9.0 else 0.6):
			_act(scorer, hug_t, "hug", hug_end - hug_t, -dir)
			for k in mates.size():
				var ang := (float(k) - float(mates.size() - 1) * 0.5) * 0.95 if room > 9.0 else (0.6 if k == 0 else -0.6)
				var spot := end_at - dir.rotated(ang) * 0.95
				if hug_end > arrive_at[k] + (0.8 if room > 9.0 else 0.3):
					_pin(mates[k], arrive_at[k], spot)
					_act(mates[k], arrive_at[k], "hug", hug_end - arrive_at[k], end_at - spot)
		else:
			hug_end = te
		end_cele = maxf(hug_end, te) + (0.5 if room > 9.0 else 0.1)
	else:
		for q in players.size():
			if players[q].team == team and not players[q].keeper:
				_joy(q, tg, tg + minf(3.0, room * 0.5))
	_joy(_keeper_of(team), tg, tg + (_r(2.1, 2.7) if room > 4.5 else minf(3.0, room * 0.5)))
	phases.append({"t0": tg, "t1": end_cele, "kind": "goal", "team": team, "p": scorer, "at": end_at, "until": t_next})
	var gk := _keeper_of(1 - team)
	_act(gk, tg + 0.9, "grump", 1.8, Vector2(-s, 0.0))
	for q in players.size():
		if players[q].team != team and q != gk and _rand() < 0.5:
			_act(q, tg + _r(0.5, 1.5), "grump", 1.6, Vector2(-s, 0.0))
	# the keeper fetches it from the net and kicks it back to the spot
	var tf := tg + clampf(room * 0.3, 1.5, 6.5)
	_rest_until(tf)
	var fetch := Vector2(_ball.x - s * 0.45, _ball.z)
	_pin(gk, tf, fetch)
	var hold := _leg("held", tf, tf + 0.8)
	hold.p = gk
	hold.dout = Vector2(-s, 0.0)
	hold.blend_in = true
	hold.release = true
	var held_at := fetch - Vector2(s, 0.0) * 0.6
	hold.b = Vector3(held_at.x - s * 0.3, 1.0, held_at.y)
	_ball = hold.b
	_pin(gk, tf + 0.8, held_at)
	_act(gk, SoccerMoves.start("punt", tf + 0.8), "punt", SoccerMoves.length("punt"), Vector2(-s, 0.0))
	var land := Vector3(s * minf(4.0, L * 0.2), BALL_R, _r(-1.5, 1.5))
	var t_land := minf(tf + 0.8 + clampf(L / 12.0, 1.0, 3.2), tg + room - 2.0)
	_flight(_ball, land, tf + 0.8, t_land, true)
	_flight(_ball, Vector3(0, BALL_R, 0), t_land, maxf(t_land + 0.4, minf(t_land + 1.8, t_next - 0.5)), false)
	_holder = -1
	_held = false
	_dead = true
	phases.append({"t0": end_cele, "t1": t_next, "kind": "restart", "team": 1 - team})


## Player p's arms go up at the goal at tg (JOY: not all of the team's in one beat), until `until`; their legs run on
## under them for as long as they run. Not when there is no time to see it: a celebration on the spot comes at once.
func _joy(p: int, tg: float, until: float) -> void:
	var t := tg + _r(0.0, JOY)
	if until - t < 0.4:
		return
	var a := _act(p, t, "cheer", until - t)
	if a != null:
		a.arms = true


## The celebration a player does after scoring: the one they wear from the shop (Celebrate's act), "" for the plain
## cheer (bots, and people without one).
func _celebration_of(p: int) -> String:
	var tp := tl.player(players[p].id)
	if tp == null or tp.bot:
		return ""
	var a := Celebrate.act_of(tl.worn_of(tp.id), tl.catalog)
	return a if Celebrate.ACTS.has(a) else ""


## The scorer's celebration from ts for dur seconds, starting at `from` facing `dir`: their own (`style`: the act for
## the view to play with Celebrate, and their run along its way over the ground), or the plain cheer on the spot
## (style ""). They slow down into it. Where it ends.
func _celebration(p: int, ts: float, dur: float, from: Vector2, dir: Vector2, style: String, croom: float, tg: float) -> Vector2:
	if ts - 0.45 > tg + 0.4:
		_pin(p, ts - 0.45, from - dir * 0.5)
	_pin(p, ts, from)
	var pts := PackedVector2Array()
	for i in CELE_POINTS:
		var k := float(i) / float(CELE_POINTS - 1)
		pts.append(from + _turned(Celebrate.travel(style, k, croom), dir))
	var lo := from
	var hi := from
	for q in pts:
		lo = Vector2(minf(lo.x, q.x), minf(lo.y, q.y))
		hi = Vector2(maxf(hi.x, q.x), maxf(hi.y, q.y))
	var a := _act(p, ts, "celebration", dur, dir)
	a.style = style
	a.room = croom
	# its way over the ground, exactly (on the spot for a backflip or the plain cheer)
	var path := Path.new()
	path.t0 = ts
	path.t1 = ts + dur
	path.pts = pts
	path.a = pts[0]
	path.b = pts[pts.size() - 1]
	players[p].segs.append(path)
	celebrations.append({"p": p, "goal": tg, "t0": ts, "t1": ts + dur, "style": style, "from": from, "dir": dir,
		"centre": (lo + hi) * 0.5, "span": maxf(1.0, (hi - lo).length()), "run": pts})
	return pts[pts.size() - 1]


## A vector in a player's own frame (+z ahead, +x to their left) on the pitch, for a player facing `dir`.
static func _turned(v: Vector3, dir: Vector2) -> Vector2:
	return dir * v.z + Vector2(dir.y, -dir.x) * v.x


## The scorer's celebration going on at time t (from the goal to a second after it ends), or {}.
func celebration_at(t: float) -> Dictionary:
	for c in celebrations:
		if t >= float(c.goal) and t <= float(c.t1) + 1.0:
			return c
	return {}


## When the celebration after the goal at tg ends (tg when it had none).
func celebration_end(tg: float) -> float:
	for c in celebrations:
		if absf(float(c.goal) - tg) < 0.05:
			return float(c.t1)
	return tg


## When the ball is kicked for the timeline's pass at t: then, or later for a cross (the crosser takes it on first).
func kick_at(t: float) -> float:
	for h in headers:
		if absf(float(h.pass) - t) < 0.001:
			return float(h.kick)
	return t


## Whether player p heads the ball at time t (a shot that is a header).
func is_header(t: float, p: int) -> bool:
	for h in headers:
		if int(h.p) == p and absf(float(h.t) - t) < 0.05:
			return true
	return false


## A kickoff: the ball on the spot, everybody in their half, the kicker plays it to the moment's player.
func _kickoff(m: SoccerTimeline.Moment, by: int, a: Vector2, e: Vector2, nx: SoccerTimeline.Moment, first: bool) -> void:
	var team := m.side if m.side >= 0 else (players[by].team if by >= 0 else 0)
	if by < 0 or players[by].team != team:
		by = _kicker_of(team)
	a = Vector2.ZERO
	if Vector2(_ball.x, _ball.z).length() > 0.05 or _ball.y > BALL_R + 0.02:
		_put(maxf(_ball_t, m.t - 2.5), Vector3(0, BALL_R, 0))
	_rest_until(m.t)
	_ball = Vector3(0, BALL_R, 0)
	_dead = true
	_holder = -1
	_held = false
	if first:
		phases.append({"t0": t0, "t1": m.t, "kind": "restart", "team": team})
	_hint(m.t, "kickoff", by, team)
	var f := (e - a).normalized() if (e - a).length() > 0.3 else Vector2(-attack_dir(team, m.t), 0.0)
	_pin(by, m.t - 0.8, a - f * (REACH + 0.8))
	_bring(by, m.t, a, f)
	_pass(by, m.t, a, e, index_of(m.to), nx)


## The whistle for half time or the end: play stops where it is.
func _whistle(t: float, kind: String, nx: SoccerTimeline.Moment) -> void:
	if _holder >= 0:
		var f := _h_dir
		_carry_to(_holder, maxf(_ball_t + 0.2, t), _h_root + _forward(_holder, t) * 0.4, f)
	if _ball_t < t:
		_rest_until(t)
	if _ball.y > BALL_R + 0.02:
		_flight(_ball, Vector3(_ball.x, BALL_R, _ball.z), _ball_t, _ball_t + 0.5, true)
	_holder = -1
	_held = false
	_dead = true
	_hint(t, "half_time" if kind == "half" else "end")
	if kind == "half":
		var ko_team := nx.side if nx != null and nx.kind == "kickoff" and nx.side >= 0 else 1
		# the ball goes back to the spot while the picture shows the half-time card
		_put(maxf(_ball_t, t + 2.0), Vector3(0, BALL_R, 0))
		phases.append({"t0": t, "t1": tl.second_kickoff if tl.second_kickoff > t else t + 10.0, "kind": "half", "team": ko_team})
		return
	_has_end = true
	var sc := tl.score_at(t)
	var win := -1 if sc[0] == sc[1] else (0 if sc[0] > sc[1] else 1)
	phases.append({"t0": t, "t1": t1 + 1.0, "kind": "end", "team": win})
	end_at = t
	winner = win
	_come_together(t, win)
	for q in players.size():
		if win < 0:
			_wave(q, t + _r(6.8, 7.6), t + 10.2)   # after the first greeting, and after the second
			_wave(q, t + _r(12.4, 13.2), t1 + JOY_ON)
		elif players[q].team == win:
			# the arms go up and the legs run; then they cheer and dance together
			var up := _act(q, t + _r(0.25, 0.6), "cheer", _r(2.8, 3.4))
			up.arms = true
			_cheer_on(q, up.t + up.dur + _r(0.0, 0.3), t1 + JOY_ON)
		else:
			_act(q, t + _r(0.5, 1.5), "grump", 1.8)
			_act(q, t + _r(5.0, 9.0), "grump", 1.6)


## Who comes together after the final whistle at t, and where each of them stands (MEET): from left to right as they are
## on the pitch, so that nobody's way crosses another's.
func _come_together(t: float, win: int) -> void:
	var ball := Vector2(_ball.x, _ball.z)
	var sides: Array[Array] = [[], []]
	for q in players.size():
		if win < 0 or players[q].team == win:
			sides[players[q].team].append(q)
	for side in sides:
		side.sort_custom(func(a: int, b: int) -> bool: return shape(players[a], t, ball, true).x < shape(players[b], t, ball, true).x)
		meeting.append_array(side)
	if win < 0:
		_greet(t, sides)
		return
	for i in meeting:
		_own[i] = Vector2(_r(-0.06, 0.06), _r(-0.08, 0.08))
	_line_up(index_of(tl.best))


## Where the winners who come together stand: in rows, each in a gap of the row in front, the middle one in front; from
## left to right as they are on the pitch, so that nobody's way crosses another's. The player of the match (`best`: the
## server's, -1 when it is not known) is that middle one, and the others stand round them.
func _line_up(best: int) -> void:
	var line := meeting.duplicate()
	var m := line.size()
	star = best if line.has(best) else -1
	if star >= 0:
		line.erase(star)
		line.insert(m / 2, star)
	var rows := 2 if m <= 8 else 3
	var gap := GAP * 2.0 / rows * (1.0 if rows == 2 else 1.2)
	for k in m:
		# (one in front at m / 2, where the star goes, and from there one row back for each place aside, again and again)
		_spots[line[k]] = Vector2((k - (m - 1) * 0.5) * gap, -MEET * W - ROW * (absi(k - m / 2) % rows)) + (_own[line[k]] as Vector2)


## The server's player of the match, heard at plan time `at`: it comes once the match is done, a few seconds after the
## final whistle of a live match, whose plan is made before. When they are one of the winners who come together, the
## others make room for them in the middle of the front row, as in a plan made with it (_line_up): the run from `at` on is
## worked out again, and nothing before it changes. Not after HONOUR_BY: they all stand by then, and stay.
func honour(id: String, at: float) -> void:
	var i := index_of(id)
	if star == i or not meeting.has(i) or winner < 0 or at > end_at + HONOUR_BY:
		return
	_line_up(i)
	if _step <= 0:
		return   # the run has not begun: it takes the new places all the way
	var from := at
	for p in players:
		if not p.marks.is_empty():
			from = maxf(from, p.marks[p.marks.size() - 1].t + 0.3)   # (where it met the plan's last pin stays as it was)
	var k0 := maxi(2, int(floor((from - t0) * RATE)) + 3)   # (the samples that a place before `from` reads stay)
	if k0 >= _step:
		return   # the run has not come so far: it takes the new places from here
	_making = true
	for p in players:
		p.pos = Vector2(p.xs[k0 - 1], p.ys[k0 - 1])
		p.vel = (p.pos - Vector2(p.xs[k0 - 2], p.ys[k0 - 2])) / DT
	for k in range(k0, _step):
		_run(k)
	_making = false


## After a draw at t: rows in which the two `sides` take turns, HAND apart, each row half a place aside of the one in front.
## Two and two of them greet each other when the last ones have come, and then their other neighbour.
func _greet(t: float, sides: Array[Array]) -> void:
	var pairs := maxi(sides[0].size(), sides[1].size())
	var rows := 1 if pairs < 4 else (2 if pairs < 8 else 3)
	var places: Array[Array] = [[], []]   # of each side: [how far along the pitch, the row, which one in it]
	for row in rows:
		var many := 2 * floori(float(pairs + row) / rows)   # (the rows behind are the longer ones)
		for k in many:
			places[k % 2].append([(k - (many - 1) * 0.5 + (0.25 if row % 2 == 0 else -0.25)) * HAND, row, k])
	var who := {}
	for side in 2:
		places[side].sort_custom(func(a: Array, b: Array) -> bool: return a[0] < b[0])
		for k in sides[side].size():
			var at: Array = places[side][k]
			_spots[sides[side][k]] = _in_row(at[0], at[1])
			who[Vector2i(at[1], at[2])] = sides[side][k]
	for at: Vector2i in who:
		var turn := at.y % 2
		var next := at + Vector2i(0, 1)
		if who.has(next):
			var to: Vector2 = _spots[who[next]] - _spots[who[at]]
			var five := t + 4.8 + turn * 5.6 + _r(0.0, 0.5)
			_act(who[at], five, "five", SoccerMoves.length("five"), to)
			_act(who[next], five, "five", SoccerMoves.length("five"), -to)


## A place for somebody who comes together: `x` along the pitch, in this row, with a little of everyone's own.
func _in_row(x: float, row: int) -> Vector2:
	return Vector2(x + _r(-0.06, 0.06), -MEET * W - ROW * row + _r(-0.08, 0.08))


## Player p cheers and dances from `from` on, on and on until `to`.
func _cheer_on(p: int, from: float, to: float) -> void:
	var at := from
	while at < to:
		var dur := _r(2.4, 4.0)
		var dance := _rand() < 0.35
		_act(p, at, "dance" if dance else "cheer", dur).arms = not dance
		at += dur + _r(0.1, 0.8)


## Player p waves now and then, from `from` until `to`.
func _wave(p: int, from: float, to: float) -> void:
	var at := from
	while at < to - 1.0:
		var dur := minf(_r(1.8, 2.8), to - at)
		_act(p, at, "wave", dur)
		at += dur + _r(0.4, 2.2)


## How far down the pitch who comes together stands in front (the camera's side): their first row (m).
func meet_front() -> float:
	return -MEET * W


## Where player i looks at time t while nothing else turns them, with the ball at `b`: at the ball; who comes together after
## the final whistle, to the near side.
func eyes(i: int, t: float, b: Vector3) -> Vector3:
	return Vector3(0.0, 1.3, W + 2.0) if t > end_at and _spots.has(i) else b


# --- the players' runs ---------------------------------------------------------------------------------------------

func _phase(t: float) -> Dictionary:
	for ph in phases:
		if t >= float(ph.t0) and t < float(ph.t1):
			return ph
	return {}


## Where player i heads at time t when nothing pins them.
func _target(i: int, t: float, ball: Vector2, ph: Dictionary) -> Vector2:
	var p := players[i]
	match String(ph.get("kind", "")):
		"restart":
			return _kickoff_spot(p, t + 6.0)
		"half":
			# to the near touchline, each side by its own half, then out again for the second half
			if t > float(ph.t1) - 9.0:
				return _kickoff_spot(p, float(ph.t1) + 1.0)
			var side := -1.0 if p.team == 0 else 1.0
			return Vector2(side * (2.5 + float(p.idx) * 1.3), W + 1.0 + float(p.idx % 2) * 0.9)
		"end":
			if _spots.has(i):
				return _spots[i]
			if absf(p.pos.x) < ASIDE and p.pos.y > -MEET * W - ROW * 4.0:
				# out of the middle, to the side they are on
				return Vector2((ASIDE + 0.5) * (signf(p.pos.x) if p.pos.x != 0.0 else 1.0), p.pos.y)
			return p.pos
		"goal":
			if p.team == int(ph.team):
				return p.pos
			return _kickoff_spot(p, t + 8.0)
	var attacking := _team_on_ball(t) == p.team
	if not attacking and i == _press[p.team]:
		var own := -goal_of(p.team, t)
		return ball + (own - ball).normalized() * 1.6
	return shape(p, t, ball, attacking)


## The side on the ball at time t (the last touch's side), -1 for none.
func _team_on_ball(t: float) -> int:
	var lo := 0
	var hi := touches.size() - 1
	var found := -1
	while lo <= hi:
		var mid := (lo + hi) >> 1
		if float(touches[mid].t) <= t:
			found = mid
			lo = mid + 1
		else:
			hi = mid - 1
	return players[int(touches[found].p)].team if found >= 0 else -1


func _speed_cap(i: int, ph: Dictionary, dist: float, t: float) -> float:
	match String(ph.get("kind", "")):
		"restart", "half", "goal":
			# back for the kickoff: walking when there is time, hurrying when the restart is soon
			var left := maxf(0.5, float(ph.get("until", ph.t1)) - t - 0.4)
			var easy := WALK + 0.4 if dist < 8.0 else (JOG * 0.7 if dist < 25.0 else JOG)
			if String(ph.kind) == "goal":
				easy = JOG * 0.8
			return clampf(dist / left * 1.15, easy, SPRINT)
		"end":
			if not _spots.has(i):
				return WALK + 0.5
			return SPRINT * 0.85 if dist > 6.0 and int(ph.get("team", -1)) >= 0 else JOG
	if players[i].keeper:
		return JOG
	return JOG if dist < 10.0 else SPRINT * 0.85


## The players' run, simulated from their kickoff spots: what it starts from, then one step of it at a time (_run).
func _start_run() -> void:
	touches.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a.t) < float(b.t))
	_steps = int(ceil((t1 - t0) * RATE)) + 2
	for p in players:
		p.pins.sort_custom(func(a: Pin, b: Pin) -> bool: return a.t < b.t)
		p.segs.sort_custom(func(a: Seg, b: Seg) -> bool: return a.t0 < b.t0)
		p.marks = p.pins.duplicate()
		for sg in p.segs:
			p.marks.append(Pin.new(sg.t1 + 0.0001, sg.b))
		p.marks.sort_custom(func(a: Pin, b: Pin) -> bool: return a.t < b.t)
		p.pin_i = 0
		p.seg_i = 0
		p.pos = _kickoff_spot(p, t0 + PRE)
		p.vel = Vector2.ZERO
		p.xs.resize(_steps)
		p.ys.resize(_steps)
	_press = [-1, -1]


func _run(k: int) -> void:
	var t := t0 + float(k) * DT
	var b3 := ball(t)
	var b2 := Vector2(b3.x, b3.z)
	var ph := _phase(t)
	if k % 3 == 0:
		_update_press(b2)
	for i in players.size():
		var p := players[i]
		while p.seg_i < p.segs.size() and p.segs[p.seg_i].t1 < t:
			p.seg_i += 1
		while p.pin_i < p.pins.size() and p.pins[p.pin_i].t < t:
			p.pin_i += 1
		var want := Vector2.ZERO
		var cap := JOG
		var pin: Pin = p.pins[p.pin_i] if p.pin_i < p.pins.size() else null
		var chase := false
		if p.seg_i < p.segs.size() and p.segs[p.seg_i].t0 <= t:
			# on the ball: the free run keeps close to the carry's curve (pos() draws the curve itself), without a
			# jump, so the corrections before and after it stay small and smooth
			var sg := p.segs[p.seg_i]
			want = (sg.at(minf(t + 0.3, sg.t1)) - p.pos) / 0.3
			cap = SPRINT
			chase = true
		elif pin != null:
			var to_pin := pin.pos - p.pos
			var left := maxf(pin.t - t, DT)
			var need := to_pin.length() / left
			if left < 1.2 or (left < 7.0 and need > JOG * 0.45):
				want = to_pin / left * (1.15 if left > 0.5 else 1.0)
				cap = SPRINT
				chase = true
		if not chase:
			var d := _target(i, t, b2, ph) - p.pos
			want = d * 1.4
			cap = _speed_cap(i, ph, d.length(), t)
		if want.length() > cap:
			want = want.normalized() * cap
		var dv := want - p.vel
		var acc := ACCEL * DT * (1.6 if chase else 1.0)
		if dv.length() > acc:
			dv = dv.normalized() * acc
		p.vel += dv
		p.pos += p.vel * DT
		p.xs[k] = p.pos.x
		p.ys[k] = p.pos.y


## Who presses the ball on each side: the outfield player nearest to it (kept until another is clearly nearer).
func _update_press(b2: Vector2) -> void:
	for team in 2:
		var best := -1
		var bd := INF
		for i in players.size():
			var p := players[i]
			if p.team != team or p.keeper:
				continue
			var d := p.pos.distance_to(b2)
			if d < bd:
				bd = d
				best = i
		var cur := _press[team]
		if cur >= 0 and players[cur].pos.distance_to(b2) < bd * 1.3:
			continue
		_press[team] = best


## Puts the track right as far as the run has come: the dribbles' start speeds (the speed the player came in with), and
## the corrections that make each player meet the plan's pins exactly; and says how far that holds (made_to).
func _settle() -> void:
	# a place between two samples needs the two after it (_free_at)
	var run_to := t0 + float(_step - 4) * DT if _step < _steps else INF
	var to := run_to
	for p in players:
		while p.started < p.segs.size() and p.segs[p.started].t1 < run_to:
			var sg := p.segs[p.started]
			var v := (_free_at(p, sg.t0 - 0.05) - _free_at(p, sg.t0 - 0.15)) / 0.1
			sg.va = v.limit_length(maxf(1.2, 2.0 * sg.a.distance_to(sg.b) / maxf(0.2, sg.t1 - sg.t0)))
			p.started += 1
		if p.started < p.segs.size():
			to = minf(to, p.segs[p.started].t0)
		while p.marked < p.marks.size() and p.marks[p.marked].t < run_to:
			var m := p.marks[p.marked]
			m.r = m.pos - _free_at(p, m.t)
			m.ramp = clampf(m.r.length() / 2.2, RAMP, RAMP_MOST)
			p.marked += 1
		if p.marked < p.marks.size():
			# the next one's correction may begin RAMP_MOST before it, or right after the last one (_correction)
			var next := p.marks[p.marked].t
			var last: Pin = p.marks[p.marked - 1] if p.marked > 0 else null
			to = minf(to, next - RAMP_MOST if last == null or next - last.t > last.ramp + RAMP_MOST else last.t)
	made_to = maxf(made_to, to)


## The simulated (uncorrected) track at time t: Catmull-Rom between the samples.
func _free_at(p: PlayerPlan, t: float) -> Vector2:
	var f := (t - t0) * RATE
	var k := clampi(int(floor(f)), 0, p.xs.size() - 2)
	var u := clampf(f - float(k), 0.0, 1.0)
	var k0 := maxi(0, k - 1)
	var k2 := mini(p.xs.size() - 1, k + 1)
	var k3 := mini(p.xs.size() - 1, k + 2)
	var p0 := Vector2(p.xs[k0], p.ys[k0])
	var p1 := Vector2(p.xs[k], p.ys[k])
	var p2 := Vector2(p.xs[k2], p.ys[k2])
	var p3 := Vector2(p.xs[k3], p.ys[k3])
	var u2 := u * u
	var u3 := u2 * u
	return 0.5 * ((2.0 * p1) + (-p0 + p2) * u + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * u2 + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * u3)


# --- reading the plan -----------------------------------------------------------------------------------------------

## Where player i stands at time t (metres).
func pos(i: int, t: float) -> Vector2:
	var p := players[i]
	t = clampf(t, t0, t1)
	if t > made_to:
		need(t)
	var lo := 0
	var hi := p.segs.size() - 1
	while lo <= hi:
		var mid := (lo + hi) >> 1
		var sg := p.segs[mid]
		if t < sg.t0:
			hi = mid - 1
		elif t > sg.t1:
			lo = mid + 1
		else:
			return sg.at(t)
	return _free_at(p, t) + _correction(p, t)


func _correction(p: PlayerPlan, t: float) -> Vector2:
	var pins := p.marks
	if p.marked == 0 or _making:
		return Vector2.ZERO
	var lo := 0
	var hi := p.marked - 1
	var k := -1
	while lo <= hi:
		var mid := (lo + hi) >> 1
		if pins[mid].t <= t:
			k = mid
			lo = mid + 1
		else:
			hi = mid - 1
	var a: Pin = pins[k] if k >= 0 else null
	var b: Pin = pins[k + 1] if k + 1 < p.marked else null
	if a == null:
		return b.r * _ss(b.t - b.ramp, b.t, t)
	if b == null:
		return a.r * (1.0 - _ss(a.t, a.t + a.ramp, t))
	if b.t - a.t <= a.ramp + b.ramp:
		return a.r.lerp(b.r, _ss(a.t, b.t, t))
	return a.r * (1.0 - _ss(a.t, a.t + a.ramp, t)) + b.r * _ss(b.t - b.ramp, b.t, t)


static func _ss(a: float, b: float, x: float) -> float:
	var k := clampf((x - a) / maxf(0.0001, b - a), 0.0, 1.0)
	return k * k * (3.0 - 2.0 * k)


## Player i's velocity at time t (m/s).
func vel(i: int, t: float) -> Vector2:
	return (pos(i, t + 0.05) - pos(i, t - 0.05)) / 0.1


## The leg the ball is on at time t.
func leg_at(t: float) -> Leg:
	if legs.is_empty():
		return null
	var lo := 0
	var hi := legs.size() - 1
	var found := 0
	while lo <= hi:
		var mid := (lo + hi) >> 1
		if legs[mid].t0 <= t:
			found = mid
			lo = mid + 1
		else:
			hi = mid - 1
	return legs[found]


## Where the ball is at time t (metres, y up: x, height, across).
func ball(t: float) -> Vector3:
	if t > made_to:
		need(t)
	var lg := leg_at(t)
	if lg == null:
		return Vector3(0, BALL_R, 0)
	var T := maxf(0.0001, lg.t1 - lg.t0)
	var tau := clampf(t - lg.t0, 0.0, T)
	match lg.kind:
		"rest":
			return lg.a
		"roll":
			var d := Vector2(lg.b.x - lg.a.x, lg.b.z - lg.a.z)
			var len := d.length()
			var s := lg.v0 * tau - 0.5 * lg.decel * tau * tau
			var k := clampf(s / len, 0.0, 1.0) if len > 0.0001 else 1.0
			var h := Vector2(lg.a.x, lg.a.z) + d * k
			return Vector3(h.x, BALL_R, h.y)
		"air":
			var k := tau / T
			var h := Vector2(lg.a.x, lg.a.z).lerp(Vector2(lg.b.x, lg.b.z), k)
			var dd := Vector2(lg.b.x - lg.a.x, lg.b.z - lg.a.z)
			if dd.length() > 0.01:
				h += dd.normalized().orthogonal() * lg.curl * sin(k * PI)
			var y := lg.a.y + lg.vy * tau - 0.5 * G * tau * tau
			return Vector3(h.x, maxf(BALL_R, y), h.y)
		"net":
			# from the line into the net's back in 0.25 s, then down to the grass with a small bounce
			var k := minf(1.0, tau / 0.25)
			var e := 1.0 - (1.0 - k) * (1.0 - k)
			var x := lerpf(lg.a.x, lg.b.x, e)
			var z := lerpf(lg.a.z, lg.b.z, e)
			var y := lg.a.y
			if tau > 0.2:
				var f := tau - 0.2
				var tb := sqrt(2.0 * maxf(0.0, lg.a.y - BALL_R) / G)
				if f < tb:
					y = lg.a.y - 0.5 * G * f * f
				else:
					var u := f - tb
					y = BALL_R + maxf(0.0, 1.0 * u - 0.5 * G * u * u)
			return Vector3(x, maxf(BALL_R, y), z)
		"carry":
			var sg := lg.seg
			var root := sg.at(t)
			var v := sg.vel(t)
			var sp := v.length()
			var mv := v / sp if sp > 0.3 else lg.dout
			var k_in := _ss(0.0, 0.35, tau)
			var k_out := _ss(T - 0.32, T, tau)
			var dir := _turn(lg.din, mv, k_in)
			dir = _turn(dir, lg.dout, k_out)
			var push := maxf(0.0, sin(tau * TAU / 0.55)) * clampf(sp / 5.0, 0.0, 1.0) * (1.0 - k_out) * k_in
			var h := root + dir * (REACH + 0.35 * push)
			return Vector3(h.x, BALL_R, h.y)
		"held":
			var root := pos(lg.p, t)
			var hands := root + lg.dout * 0.28
			var at := Vector3(hands.x, 1.0, hands.y)
			if lg.low != Vector2.ZERO:
				# on the ground after a dive, the ball in the hands at the side; then up
				var down := root + lg.low * 0.85
				var up := _ss(0.75, 1.25, tau)
				at = Vector3(lerpf(down.x, hands.x, up), lerpf(0.3, 1.0, up), lerpf(down.y, hands.y, up))
			if lg.blend_in:
				at = lg.a.lerp(at, _ss(0.0, 0.35, tau))
			if lg.release:
				at = at.lerp(lg.b, _ss(T - 0.3, T, tau))
			return at
	return lg.a


## Turns direction a toward b by k (0..1), through the shorter side.
static func _turn(a: Vector2, b: Vector2, k: float) -> Vector2:
	if k <= 0.0:
		return a
	if k >= 1.0:
		return b
	var ang := a.angle_to(b)
	return a.rotated(ang * k)


## The ball carrier at time t (a carry, or a keeper's hands), else -1.
func carrier(t: float) -> int:
	var lg := leg_at(t)
	return lg.p if lg != null and lg.kind in ["carry", "held"] and t <= lg.t1 else -1


## Player i's acts, oldest first.
func acts_of(i: int) -> Array[Act]:
	var out: Array[Act] = []
	for a in acts:
		if a.p == i:
			out.append(a)
	out.sort_custom(func(a: Act, b: Act) -> bool: return a.t < b.t)
	return out


## The dead-time phase at t ("" in play): goal, restart, half, end.
func phase_kind(t: float) -> String:
	return String(_phase(t).get("kind", ""))
