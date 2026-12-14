class_name SoccerStandIn
extends RefCounted
## A stand-in for the server's match engine, until the matches stream sends matches in the feed: it makes a match in
## the contract's own shape (a match of matches.world, spec/docs/matches.md): two sides of the world's people with
## bots where a side is short, their kickoff spots, and a timeline of key moments with the ball's places (kickoff,
## pass, dribble, tackle, shot, save, goal, half time, the end). SoccerTimeline.from_dict reads it as it reads the
## server's, so switching is only where the match comes from (SoccerWatch.find_match). Seeded: the same seed, the
## same match on every screen.

const TEAMS := [["Reds", "#e5484d"], ["Blues", "#3e7bfa"], ["Greens", "#2f9e5b"], ["Golds", "#f2b134"],
	["Violets", "#8a5cf5"], ["Teals", "#1fb5a8"]]
const BOTS := ["Pixel", "Bolt", "Nova", "Echo", "Sprocket", "Gizmo", "Widget", "Rivet", "Byte", "Cog", "Dot", "Zip",
	"Volt", "Chip", "Fuse", "Hex", "Lux", "Ping", "Quark", "Spark", "Tick", "Unit"]
const BOT_CASTS := ["default:bot-sky", "default:bot-coral", "default:bot-violet", "default:bot-gold",
	"default:bot-mint", "default:bot-blue"]
var _seed := 1
var _size := 5
var _pitch := Vector2(30, 20)
var _half_s := 100.0
var _tl: Array = []
var _sides: Array = []            ## [{players: [...], strength}]
var _score := [0, 0]
var _half := 0
var _start := 0.0
var _t := 0.0
var _ball := Vector2(0.5, 0.5)
var _own := 0                     ## the side on the ball
var _holder := ""
var _last_pass := ["", ""]        ## each side's last passer, for assists
var _last_to := ["", ""]
var _seen := {}                   ## player id -> [pitch point, time]: where they last had the ball


## A match. opts: people (ids, the world's people), size (5), seed, at (ISO or unix s), half_s (100), break_s (10),
## kind (practice), state (done), id; names: {id: name} for the people (only to sort them the same everywhere);
## teams: [[name, colour], [name, colour]] (a sport world's own two teams, else two of TEAMS); bots: [{id, name, cast}]
## (a sport world's own bots, matches.world.bots: they take the bots' places first).
func make(opts: Dictionary) -> Dictionary:
	_seed = int(opts.get("seed", 7)) & 0x7FFFFFFF
	if _seed == 0:
		_seed = 7
	_size = clampi(int(opts.get("size", 5)), 2, 11)
	_pitch = opts.get("pitch", SoccerPitch.read_area({}).size)
	_half_s = float(opts.get("half_s", 100.0))
	var brk := float(opts.get("break_s", 10.0))
	var people: Array = (opts.get("people", []) as Array).duplicate()
	people.sort()
	for i in range(people.size() - 1, 0, -1):
		var j := int(_rand() * (i + 1))
		var tmp: Variant = people[i]
		people[i] = people[j]
		people[j] = tmp
	var pair := int(_rand() * 3) * 2
	# a small world plays against bots: everyone in a, b all bots
	var small := people.size() < _size + 1
	var bot_i := int(_rand() * BOTS.size())
	var own_bots: Array = opts.get("bots", []) if opts.get("bots") is Array else []
	# the world's bots: in turns, the first to a, the second to b, ...; all to the bots' side in a small world
	var own_next := PackedInt32Array([own_bots.size() if small else 0, 0 if small else 1])
	var own_step := 1 if small else 2
	var taken := {}
	for b: Variant in own_bots:
		taken[String((b as Dictionary).get("id", ""))] = true
	var own_teams: Array = opts.get("teams", []) if opts.get("teams") is Array else []
	var sides := []
	for ti in 2:
		var mine: Array = []
		if small:
			mine = people.slice(0, _size) if ti == 0 else []
		else:
			for k in people.size():
				if k % 2 == ti and mine.size() < _size:
					mine.append(people[k])
		var spots := SoccerPlan.kickoff_spots(_size)
		var players := []
		# a bot keeps goal when the side has one
		var keeper_is_bot := _size - mine.size() > 0
		var pi := 0
		for k in _size:
			var spot: Array = spots[k]
			var p := {"role": spot[0], "spot": [spot[1], spot[2]]}
			var bot := (k == 0 and keeper_is_bot) or (k > 0 and pi >= mine.size())
			if bot and own_next[ti] < own_bots.size():
				var ob: Dictionary = own_bots[own_next[ti]]
				own_next[ti] += own_step
				p["id"] = String(ob.get("id", ""))
				p["bot"] = true
				p["name"] = String(ob.get("name", "Bot"))
				p["cast"] = String(ob.get("cast", "")) if not String(ob.get("cast", "")).is_empty() else BOT_CASTS[0]
				p["level"] = "normal"
				p["stats"] = _bot_stats()
			elif bot:
				var name := String(BOTS[bot_i % BOTS.size()])
				while taken.has("bot:%s" % name.to_lower()):
					bot_i += 1
					name = String(BOTS[bot_i % BOTS.size()])
				p["id"] = "bot:%s" % name.to_lower()
				p["bot"] = true
				p["name"] = name
				p["cast"] = BOT_CASTS[bot_i % BOT_CASTS.size()]
				p["level"] = "normal"
				p["stats"] = _bot_stats()
				bot_i += 1
			else:
				p["id"] = String(mine[pi])
				p["stats"] = _person_stats()
				pi += 1
			players.append(p)
		var nm: Array = own_teams[ti] if own_teams.size() >= 2 else TEAMS[(pair + ti) % TEAMS.size()]
		var side := {"team": "a" if ti == 0 else ("bots" if small else "b"), "name": "Bots" if small and ti == 1 else String(nm[0]),
			"colour": String(nm[1]) if not (small and ti == 1) else "#8a8f98", "players": players, "bench": []}
		if not small:
			side["bench"] = people.filter(func(id: Variant) -> bool: return not mine.has(id) and people.find(id) % 2 == ti)
		sides.append(side)
	_sides = []
	for s: Dictionary in sides:
		var str_sum := 0.0
		for p: Dictionary in s.players:
			str_sum += float((p.stats as Dictionary).get("overall", 50))
		_sides.append({"players": s.players, "strength": str_sum / maxf(1.0, float((s.players as Array).size())) / 100.0})
	_tl = []
	_seen = {}
	_score = [0, 0]
	for half in 2:
		_half = half
		_start = 0.0 if half == 0 else _half_s + brk
		var stop := _start + _half_s
		_t = _start
		_kickoff(half)   # home kicks off the first half, away the second
		while _t < stop - 5.0:
			_step(stop)
		_t = stop
		_emit("half_time" if half == 0 else "end", {"score": [_score[0], _score[1]]})
	var duration: float = _tl[-1].t
	var at: float = float(opts.get("at", 0.0)) if not opts.get("at") is String else Time.get_unix_time_from_datetime_string(String(opts.get("at")).trim_suffix("Z"))
	var out := {
		"id": String(opts.get("id", "stand-in-%d" % int(opts.get("seed", 7)))),
		"kind": String(opts.get("kind", "practice")),
		"sport": "soccer",
		"state": String(opts.get("state", "done")),
		"at": Time.get_datetime_string_from_unix_time(int(at)) + "Z",
		"ends_at": Time.get_datetime_string_from_unix_time(int(at + duration)) + "Z",
		"duration": duration,
		"engine": 1,
		"seed": int(opts.get("seed", 7)),
		"format": {"team_size": _size},
		"home": sides[0],
		"away": sides[1],
		"timeline": _tl,
	}
	out["score"] = [_score[0], _score[1]]
	if _score[0] == _score[1]:
		out["draw"] = true
	else:
		out["winner"] = String(sides[0 if _score[0] > _score[1] else 1].team)
	if out.state == "done":
		out["best"] = best_of(out)
	return out


## The player of the match as the server picks it once a match is done (server/src/matches/world.ts bestOf, with
## referee.ts soccerPoints): a person, never a bot, by what they did (a goal 4, an assist 2.5, a save 1.5, a tackle
## 1, a dribble past someone or a shot on target 0.5, a pass that found someone 0.1), the winners 2 ahead; a tie goes
## to the first id in order. "" when only bots played. (The server also names nobody after a clear loss in practice.)
static func best_of(m: Dictionary) -> String:
	var pts := {}
	for mo: Variant in m.get("timeline", []):
		if not (mo is Dictionary):
			continue
		var by := String(mo.get("by", ""))
		match String(mo.get("kind", "")):
			"goal":
				_add(pts, by, 4.0)
				_add(pts, String(mo.get("assist", "")), 2.5)
			"save":
				_add(pts, by, 1.5)
			"tackle":
				_add(pts, by, 1.0)
			"dribble":
				if not String(mo.get("past", "")).is_empty():
					_add(pts, by, 0.5)
			"shot":
				if String(mo.get("result", "")) != "wide":
					_add(pts, by, 0.5)
			"pass":
				if not String(mo.get("to", "")).is_empty():
					_add(pts, by, 0.1)
	var winner := String(m.get("winner", ""))
	var best := ""
	var top := -INF
	for side: String in ["home", "away"]:
		var sd: Dictionary = m.get(side, {})
		var won := not winner.is_empty() and String(sd.get("team", "")) == winner
		for p: Variant in sd.get("players", []):
			if not (p is Dictionary) or bool(p.get("bot", false)):
				continue
			var id := String(p.get("id", ""))
			var v := float(pts.get(id, 0.0)) + (2.0 if won else 0.0)
			if v > top + 1e-9 or (absf(v - top) <= 1e-9 and not best.is_empty() and id < best):
				top = v
				best = id
	return best


static func _add(pts: Dictionary, id: String, n: float) -> void:
	if not id.is_empty():
		pts[id] = float(pts.get(id, 0.0)) + n


# --- the moments ---------------------------------------------------------------------------------------------------

func _emit(kind: String, fields: Dictionary) -> void:
	var m := {"t": snappedf(_t, 0.1), "kind": kind}
	if kind == "half_time":
		m["minute"] = 45
	elif kind == "end":
		m["minute"] = 90
	else:
		m["minute"] = mini(44, int(45.0 * (_t - _start) / _half_s)) + 45 * _half
	m.merge(fields)
	_tl.append(m)


func _pt(v: Vector2) -> Array:
	return [snappedf(clampf(v.x, 0.0, 1.0), 0.001), snappedf(clampf(v.y, 0.0, 1.0), 0.001)]


## +1 when side s attacks toward x = 1 now (home in the first half).
func _dir(s: int) -> float:
	return (1.0 if s == 0 else -1.0) * (1.0 if _half == 0 else -1.0)


## The ball in side s's own frame (0 its own goal line, 1 the other).
func _own_frame(s: int, v: Vector2) -> Vector2:
	return v if _dir(s) > 0.0 else Vector2(1.0 - v.x, v.y)


## Where player k of side s stands now (pitch 0..1), from the team's shape around the ball.
func _where(s: int, k: int) -> Vector2:
	var p: Dictionary = (_sides[s].players as Array)[k]
	var spot := Vector2(float(p.spot[0]), float(p.spot[1]))
	var n := SoccerPlan.shape_norm(spot, k == 0, _own_frame(s, _ball), s == _own)
	return _own_frame(s, n)


## Where player k of side s can be by time t, heading for `want`: no further than a run from where they last had
## the ball (so the plan never has to make anybody run faster than a sprint).
func _reach(s: int, k: int, want: Vector2, t: float) -> Vector2:
	var last: Array = _seen.get(_id(s, k), [])
	if last.is_empty():
		return want
	var from: Vector2 = last[0]
	var max_m := maxf(0.0, t - float(last[1])) * 5.2
	var d := (want - from) * _pitch
	if d.length() <= max_m:
		return want
	return from + d.normalized() * max_m / _pitch


func _index(s: int, id: String) -> int:
	var ps: Array = _sides[s].players
	for k in ps.size():
		if String((ps[k] as Dictionary).id) == id:
			return k
	return -1


func _id(s: int, k: int) -> String:
	return String(((_sides[s].players as Array)[k] as Dictionary).id)


## Metres between two pitch points.
func _m(a: Vector2, b: Vector2) -> float:
	return ((b - a) * _pitch).length()


func _kickoff(side: int) -> void:
	_own = side
	_ball = Vector2(0.5, 0.5)
	var ps: Array = _sides[side].players
	var kicker := ps.size() - 1
	var to := maxi(0, ps.size() - 2)
	var best := INF
	for k in range(1, ps.size() - 1):
		var sp: Array = (ps[k] as Dictionary).spot
		var d := Vector2(0.5 - float(sp[0]), 0.5 - float(sp[1])).length()
		if d < best:
			best = d
			to = k
	var spot: Array = (ps[to] as Dictionary).spot
	var end := _own_frame(side, Vector2(float(spot[0]) + 0.02, float(spot[1])))
	_emit("kickoff", {"side": _side(side), "by": _id(side, kicker), "to": _id(side, to), "at": _pt(_ball), "end": _pt(end)})
	_last_pass[side] = _id(side, kicker)
	_last_to[side] = _id(side, to)
	_holder = _id(side, to)
	_ball = end
	_t += 1.3 + _rand() * 0.9 + _m(Vector2(0.5, 0.5), end) / 12.0


func _side(s: int) -> String:
	return "home" if s == 0 else "away"


## One step of play from the ball's holder: a shot, a lost ball, a dribble or a pass.
func _step(stop: float) -> void:
	var s := _own
	var o := 1 - s
	var prog := _own_frame(s, _ball).x
	var edge := float(_sides[s].strength) - float(_sides[o].strength)
	var shoot := 0.0
	if prog > 0.64:
		shoot = clampf(0.2 + (prog - 0.64) * 1.8 + edge, 0.05, 0.85)
	if _index(s, _holder) == 0:
		shoot = 0.0   # keepers do not shoot
	if _rand() < shoot and _t < stop - 9.0:
		_shot(stop)
		return
	var r := _rand()
	if r < 0.12 - edge * 0.3 and _index(s, _holder) > 0:
		_tackle()
		return
	if r < 0.36 and _index(s, _holder) > 0:
		_dribble()
		return
	_pass()


func _pass() -> void:
	var s := _own
	var o := 1 - s
	var ps: Array = _sides[s].players
	var me := _index(s, _holder)
	# a teammate, ahead when there is one, not too far
	var best := -1
	var best_v := -INF
	for k in ps.size():
		if k == me or (k == 0 and _rand() < 0.85):
			continue
		var at := _where(s, k)
		var gain := _own_frame(s, at).x - _own_frame(s, _ball).x
		var dist := _m(_ball, at)
		var v := gain * 2.0 - absf(dist - 14.0) / 20.0 + _rand() * 0.6
		if dist < 4.0:
			v -= 1.0
		if v > best_v:
			best_v = v
			best = k
	if best < 0:
		best = (me + 1) % ps.size()
	var target := _where(s, best) + Vector2(_rand() - 0.5, _rand() - 0.5) * 0.05
	target = _reach(s, best, target, _t + 0.6 + _m(_ball, target) / 12.0)
	target = Vector2(clampf(target.x, 0.03, 0.97), clampf(target.y, 0.04, 0.96))
	var to := _id(s, best)
	var end := target
	var won := s
	# sometimes the other side cuts it out on the way
	if _rand() < 0.1 + 0.15 * (float(_sides[o].strength) - float(_sides[s].strength)):
		var cut := _ball.lerp(target, 0.5 + _rand() * 0.3)
		var nk := _nearest(o, cut)
		end = cut
		to = _id(o, nk)
		won = o
	var d := _m(_ball, end)
	_emit("pass", {"side": _side(s), "by": _holder, "to": to, "at": _pt(_ball), "end": _pt(end)})
	_seen[_holder] = [_ball, _t]
	if won == s:
		_last_pass[s] = _holder
		_last_to[s] = to
	_ball = Vector2(float(_pt(end)[0]), float(_pt(end)[1]))
	_holder = to
	_own = won
	_t += 0.9 + d / (9.0 + _rand() * 5.0) + _rand() * 1.1
	_seen[to] = [_ball, _t]


func _dribble() -> void:
	var s := _own
	var o := 1 - s
	var len := (5.0 + _rand() * 7.0) / _pitch.x
	var side_step := (_rand() - 0.5) * 6.0 / _pitch.y
	var end := _ball + Vector2(_dir(s) * len, side_step)
	end = Vector2(clampf(end.x, 0.04, 0.96), clampf(end.y, 0.05, 0.95))
	var fields := {"side": _side(s), "by": _holder, "at": _pt(_ball), "end": _pt(end)}
	var nk := _nearest(o, _ball.lerp(end, 0.5))
	if nk > 0 and _m(_where(o, nk), _ball.lerp(end, 0.5)) < 9.0 and _rand() < 0.7:
		fields["past"] = _id(o, nk)
	var d := _m(_ball, end)
	_emit("dribble", fields)
	_ball = Vector2(float(_pt(end)[0]), float(_pt(end)[1]))
	_t += d / (4.0 + _rand() * 1.6) + 0.2
	_seen[_holder] = [_ball, _t]
	_last_pass[s] = ""


func _tackle() -> void:
	var s := _own
	var o := 1 - s
	var nk := _nearest(o, _ball)
	if nk <= 0:
		nk = 1
	_emit("tackle", {"side": _side(o), "by": _id(o, nk), "from": _holder, "at": _pt(_ball)})
	_seen[_holder] = [_ball, _t]
	_seen[_id(o, nk)] = [_ball, _t]
	_own = o
	_holder = _id(o, nk)
	_last_pass[o] = ""
	_t += 1.1 + _rand() * 0.9


func _shot(stop: float) -> void:
	var s := _own
	var o := 1 - s
	var gx := 1.0 if _dir(s) > 0.0 else 0.0
	var edge := float(_sides[s].strength) - float(_sides[o].strength)
	var r := _rand()
	var result := "goal" if r < 0.3 + edge else ("save" if r < 0.76 else "wide")
	var y := 0.5
	match result:
		"goal":
			y = 0.5 + (0.012 + _rand() * 0.04) * (1.0 if _rand() < 0.5 else -1.0)
		"save":
			y = 0.45 + _rand() * 0.1
		_:
			y = 0.5 + (0.075 + _rand() * 0.1) * (1.0 if _rand() < 0.5 else -1.0) if _rand() < 0.7 else 0.46 + _rand() * 0.08
	var end := Vector2(gx, y)
	var shooter := _holder
	_emit("shot", {"side": _side(s), "by": shooter, "at": _pt(_ball), "end": _pt(end), "result": result})
	var d := _m(_ball, end)
	var fly := clampf(d / (17.0 + _rand() * 7.0), 0.4, 1.6)
	var keeper := _id(o, 0)
	match result:
		"goal":
			_t += fly + 0.15
			_score[s] += 1
			var g := {"side": _side(s), "by": shooter, "at": _pt(end), "score": [_score[0], _score[1]]}
			if _last_to[s] == shooter and not String(_last_pass[s]).is_empty() and _last_pass[s] != shooter:
				g["assist"] = _last_pass[s]
			_emit("goal", g)
			_t += 19.0 + _rand() * 5.0
			if _t > stop - 8.0:
				_t = stop
				return
			_kickoff(o)
			return
		"save":
			_t += fly
			var at := Vector2(gx - (0.012 if gx > 0.5 else -0.012), y)
			_emit("save", {"side": _side(o), "by": keeper, "at": _pt(at)})
			_t += 2.6 + _rand() * 1.4
			_ball = Vector2(gx - (0.05 if gx > 0.5 else -0.05), 0.5 + (_rand() - 0.5) * 0.12)
		_:
			_t += 5.5 + _rand() * 2.0
			_ball = Vector2(gx - (0.07 if gx > 0.5 else -0.07), 0.5 + (_rand() - 0.5) * 0.18)
	# the keeper plays it out from the back
	_own = o
	_holder = keeper
	_last_pass[o] = ""
	_last_pass[s] = ""
	_pass()


func _nearest(s: int, at: Vector2) -> int:
	var best := 1 if (_sides[s].players as Array).size() > 1 else 0
	var bd := INF
	for k in range(1, (_sides[s].players as Array).size()):
		var d := _reach(s, k, _where(s, k), _t).distance_to(at)
		if d < bd:
			bd = d
			best = k
	return best


func _bot_stats() -> Dictionary:
	var out := {}
	var sum := 0
	for k: String in ["stamina", "speed", "power", "form"]:
		var v := 44 + int(_rand() * 13)
		out[k] = v
		sum += v
	out["overall"] = int(round(sum / 4.0))
	return out


func _person_stats() -> Dictionary:
	var out := {}
	var sum := 0
	for k: String in ["stamina", "speed", "power", "form"]:
		var v := 40 + int(_rand() * 40)
		out[k] = v
		sum += v
	out["overall"] = int(round(sum / 4.0))
	return out


## The seeded random numbers (mulberry32, as the padel game's): the same seed, the same match on every screen.
func _rand() -> float:
	_seed = (_seed + 0x6D2B79F5) & 0xFFFFFFFF
	var a := PadelSim._imul(_seed ^ (_seed >> 15), 1 | _seed)
	a = ((a + PadelSim._imul(a ^ (a >> 7), 61 | a)) & 0xFFFFFFFF) ^ a
	return float((a ^ (a >> 14)) & 0xFFFFFFFF) / 4294967296.0


## The world's people who can play: everyone the office shows, people before agents. `here_only`: only the people
## who are here now (not away or offline), when anyone is.
static func world_people(here_only := false) -> Array:
	var humans := []
	var agents := []
	var presence: Dictionary = Feed.snapshot.get("presence", {}) if Feed.snapshot.get("presence") is Dictionary else {}
	for p: Dictionary in Feed.shown_people():
		var id := String(p["id"])
		var st: Variant = presence.get(id, {})
		if here_only and st is Dictionary and String((st as Dictionary).get("state", "")) in ["away", "offline"]:
			continue
		if String(p.get("kind", "human")) == "agent":
			agents.append(id)
		else:
			humans.append(id)
	if here_only and humans.is_empty() and agents.is_empty():
		return world_people()
	return humans + agents
