extends RefCounted
## A stand-in padel match for the demo club and the tests: the rules of the server's padel engine
## (server/src/matches/padel.ts, engine 1) in GDScript, with Godot's random numbers, so its timelines keep the
## contract (spec/docs/matches.md, "The padel timeline") as the server's do: the serve's order (a tie-break's too),
## golden points or advantages, tie-breaks, the score after each moment (a game's points counted 0, 1, 2, 3, ...; the
## `game` moment adds the game, the `set` moment the set and keeps its games), how a point ends and by whom, the
## rally's length, highlights and each moment's length. The same seed and players make the same match (not the
## server's: its random numbers differ). Not used by the app at run time.

const FORMAT := {"sets": 1, "games": 6, "tiebreak_at": 6, "golden_point": true}
const START_S := 3.0
const GAME_S := 1.5
const SET_S := 4.0


## A whole match: `home` and `away` are its sides ({team, name, colour, players: [{id, role, stats, ...}]}).
static func make_match(id: String, seed: int, at: String, home: Dictionary, away: Dictionary, format := FORMAT) -> Dictionary:
	var out := simulate(seed, home.get("players", []), away.get("players", []), format)
	var m := {"id": id, "kind": "weekly", "sport": "padel", "state": "done", "at": at, "engine": 1, "seed": seed,
		"format": format.duplicate(), "home": home, "away": away, "timeline": out["timeline"],
		"duration": out["duration"], "score": out["score"], "sets": out["sets"]}
	m["winner"] = String((home if int(out["score"][0]) > int(out["score"][1]) else away).get("team", "home"))
	return m


## The timeline of a match: {timeline, score: sets won [home, away], sets: each set's games, duration}.
static func simulate(seed: int, home_players: Array, away_players: Array, format := FORMAT) -> Dictionary:
	var rng := RandomNumberGenerator.new()
	rng.seed = seed
	var pairs := [_ordered(home_players), _ordered(away_players)]   # each [right, left]
	var edge := (_mean(pairs[0], "rating") - _mean(pairs[1], "rating")) * 0.0022
	var need := int(format.get("sets", 1)) / 2 + 1
	var games_to := int(format.get("games", 6))
	var tb_at := int(format.get("tiebreak_at", 6))
	var golden_rule := bool(format.get("golden_point", true))
	var sets := [0, 0]
	var games := [0, 0]
	var points := [0, 0]
	var done: Array = []
	var tl: Array = []
	var clock := [0.0]
	var push := func(mo: Dictionary) -> void:
		mo["t"] = snappedf(clock[0], 0.1)
		mo["score"] = {"sets": sets.duplicate(), "games": games.duplicate(), "points": points.duplicate()}
		tl.append(mo)
		clock[0] = snappedf(clock[0] + float(mo["d"]), 0.1)
	push.call({"d": START_S, "kind": "start"})
	var game_no := 0
	var set_no := 1
	var game_in_set := 1
	var stamina := (_mean(pairs[0], "stamina") + _mean(pairs[1], "stamina")) * 0.5
	while sets[0] < need and sets[1] < need:
		var tb: bool = games[0] == tb_at and games[1] == tb_at
		var n := 0
		while true:
			# the tie-break: the serve changes after the first point, then every two points
			var server: Dictionary = _server_of(pairs, game_no + ((n + 1) / 2 if tb else 0))
			var sv := 0 if pairs[0].has(server) else 1
			var rc := 1 - sv
			var golden: bool = not tb and golden_rule and points[0] == 3 and points[1] == 3
			# a key point: the receivers can break, or the server's side can take the set (or the match) with it
			var key: bool = _wins_game(points, rc, tb, golden_rule) or golden \
				or (_wins_game(points, sv, tb, golden_rule) and _wins_set(games, sv, tb, games_to))
			var p_home := clampf(0.5 + (0.06 if sv == 0 else -0.06) + edge, 0.15, 0.85)
			var won := 0 if rng.randf() < p_home else 1
			var lost := 1 - won
			var how := ""
			var by: Dictionary
			var shots := 1
			if lost == sv and rng.randf() < 0.025:
				how = "error"   # a double fault
				by = server
			else:
				var weights := [0.4 * (1.25 - _mean(pairs[lost], "form") / 200.0),
					0.17 * (0.5 + _mean(pairs[won], "power") / 100.0),
					0.2 * (0.5 + _mean(pairs[won], "speed") / 100.0),
					0.23 * (0.5 + _mean(pairs[won], "form") / 100.0)]
				how = ["error", "smash", "volley", "winner"][_weighted(rng, weights)]
				var pick: Array = pairs[lost] if how == "error" else pairs[won]
				var w: Array = []
				for p: Dictionary in pick:
					match how:
						"error":
							w.append(110.0 - _stat(p, "form"))
						"smash":
							w.append(_stat(p, "power") * (1.3 if p == pick[1] else 1.0))
						"volley":
							w.append(_stat(p, "speed"))
						_:
							w.append(_stat(p, "form"))
				by = pick[_weighted(rng, w)]
				var base: float = {"error": 4.2, "smash": 6.0, "volley": 5.2, "winner": 4.8}[how]
				shots = int(round(clampf(rng.randfn(base + (stamina - 50.0) / 30.0, 1.6), 2.0, 18.0)))
			var highlight := key or shots >= 10
			points[won] += 1
			n += 1
			var over: bool
			if tb:
				over = points[won] >= 7 and points[won] - points[lost] >= 2
			else:
				over = (golden_rule and points[won] == 4 and points[lost] == 3) or (points[won] >= 4 and points[won] - points[lost] >= 2)
			var d := minf(12.0, 1.5 + 0.8 * shots) if highlight else 1.0 + 0.5 * shots
			var mo := {"d": snappedf(d, 0.1), "kind": "point", "set": set_no, "game": game_in_set, "serve": String(server["id"]),
				"side": "home" if won == 0 else "away", "how": how, "by": String(by["id"]), "shots": shots}
			if tb:
				mo["tiebreak"] = true
			if golden:
				mo["golden"] = true
			if highlight:
				mo["highlight"] = true
			push.call(mo)
			if not over:
				continue
			points[0] = 0
			points[1] = 0
			games[won] += 1
			push.call({"d": GAME_S, "kind": "game", "set": set_no, "game": game_in_set, "side": "home" if won == 0 else "away"})
			game_no += 1
			game_in_set += 1
			if tb or (games[won] >= games_to and games[won] - games[lost] >= 2):
				sets[won] += 1
				done.append(games.duplicate())
				push.call({"d": SET_S, "kind": "set", "set": set_no, "side": "home" if won == 0 else "away"})
				if sets[won] >= need:
					push.call({"d": 0.0, "kind": "end", "side": "home" if won == 0 else "away"})
				else:
					games[0] = 0
					games[1] = 0
					set_no += 1
					game_in_set = 1
			break
	return {"timeline": tl, "score": sets.duplicate(), "sets": done, "duration": snappedf(clock[0], 0.1)}


## Who serves game g (from 0): home right, away right, home left, away left, ...
static func _server_of(pairs: Array, g: int) -> Dictionary:
	return [pairs[0][0], pairs[1][0], pairs[0][1], pairs[1][1]][g % 4]


## Would side s win the game with the next point?
static func _wins_game(points: Array, s: int, tb: bool, golden_rule: bool) -> bool:
	var me: int = points[s] + 1
	var them: int = points[1 - s]
	if tb:
		return me >= 7 and me - them >= 2
	if golden_rule and me == 4 and them == 3:
		return true
	return me >= 4 and me - them >= 2


## Would side s win the set with the next game?
static func _wins_set(games: Array, s: int, tb: bool, games_to: int) -> bool:
	if tb:
		return true
	var me: int = games[s] + 1
	return me >= games_to and me - int(games[1 - s]) >= 2


## A side's players as [right, left] (the first two when no role says).
static func _ordered(list: Array) -> Array:
	var right: Dictionary = {}
	var left: Dictionary = {}
	for p: Variant in list:
		if not (p is Dictionary):
			continue
		if String((p as Dictionary).get("role", "")) == "right" and right.is_empty():
			right = p
		elif String((p as Dictionary).get("role", "")) == "left" and left.is_empty():
			left = p
	for p: Variant in list:
		if p is Dictionary and p != right and p != left:
			if right.is_empty():
				right = p
			elif left.is_empty():
				left = p
	return [right, left]


static func _stat(p: Dictionary, key: String) -> float:
	var s: Variant = p.get("stats", {})
	var v: Variant = (s as Dictionary).get(key, 50) if s is Dictionary else 50
	return float(v) if (v is int or v is float) else 50.0


static func _mean(pair: Array, key: String) -> float:
	var f := func(p: Dictionary) -> float:
		if key == "rating":
			return 0.3 * _stat(p, "speed") + 0.25 * _stat(p, "power") + 0.2 * _stat(p, "stamina") + 0.25 * _stat(p, "form")
		return _stat(p, key)
	return (float(f.call(pair[0])) + float(f.call(pair[1]))) * 0.5


static func _weighted(rng: RandomNumberGenerator, weights: Array) -> int:
	var sum := 0.0
	for w: float in weights:
		sum += maxf(0.0, w)
	var r := rng.randf() * sum
	for i in weights.size():
		r -= maxf(0.0, float(weights[i]))
		if r < 0.0:
			return i
	return weights.size() - 1
