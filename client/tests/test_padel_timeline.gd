extends SceneTree
## Checks the padel timeline replay (PadelTimeline, PadelRally; spec/docs/matches.md, "The padel timeline") on
## stand-in matches (tools/padel_stand_in.gd, the server engine's rules), the demo club's feed, and the server's own
## sample (spec/v0/examples/feed.padel.sample.json) when it is there: the timeline keeps the contract (times, lengths,
## the score after each moment, the serve's order, a tie-break's too), what is shown at a time (a moment only when
## its time comes; the score before a point until its rally is over), the scoreboard's words and sets, the best
## points for replays, and that every point's rally fits it: the serve first, `shots` shots in time order inside the
## moment (one more when the feed's last hitter needs it), the last one by `by` from the right side, the ball in the
## court and players on their own half. Bad input is skipped, never a crash.
## After an import:
##   Godot --headless --path client --script res://tests/test_padel_timeline.gd

const StandIn := preload("res://tools/padel_stand_in.gd")
const COURT := {"length": 17.4, "width": 8.7, "net_height": 0.766, "service": 6.047}
const SERVER_SAMPLE := "res://../spec/v0/examples/feed.padel.sample.json"

var checks := 0
var failed := 0


func _initialize() -> void:
	var home := {"team": "home", "name": "Reds", "colour": "#d64541", "players": [
		{"id": "alice", "role": "right", "stats": {"stamina": 70, "speed": 72, "power": 66, "form": 70, "overall": 70}},
		{"id": "bob", "role": "left", "stats": {"stamina": 60, "speed": 64, "power": 70, "form": 61, "overall": 64}}]}
	var away := {"team": "away", "name": "Blues", "colour": "#2e6fd8", "players": [
		{"id": "carol", "role": "right", "stats": {"stamina": 66, "speed": 66, "power": 66, "form": 66, "overall": 66}},
		{"id": "bot:pixel", "role": "left", "bot": true, "name": "Pixel", "cast": "default:bot-sky",
			"stats": {"stamina": 52, "speed": 47, "power": 55, "form": 50, "overall": 51}}]}
	var matches: Array = []
	for seed in [1, 2, 3, 7, 21, 99, 1234]:
		matches.append(StandIn.make_match("m%d" % seed, seed, "2030-01-07T10:00:00Z", home, away))
	matches.append(StandIn.make_match("m3sets", 5, "2030-01-07T10:00:00Z", home, away,
		{"sets": 3, "games": 6, "tiebreak_at": 6, "golden_point": false}))
	matches.append(StandIn.make_match("mtb", 11, "2030-01-07T10:00:00Z", home, away,
		{"sets": 1, "games": 2, "tiebreak_at": 1, "golden_point": true}))   # short sets: tie-breaks come often
	var sample := ProjectSettings.globalize_path(SERVER_SAMPLE)
	if FileAccess.file_exists(sample):
		var f: Variant = JSON.parse_string(FileAccess.get_file_as_string(sample))
		var w: Variant = f.get("matches", {}).get("world", {}) if f is Dictionary else {}
		for m: Variant in (w.get("played", []) if w is Dictionary else []):
			if m is Dictionary and not ((m as Dictionary).get("timeline", []) as Array).is_empty():
				matches.append(m)
		print("test_padel_timeline: the server's sample is here (%d matches in all)" % matches.size())
	var tie_breaks := 0
	for m: Dictionary in matches:
		tie_breaks += _contract(m)
		_replay(m)
		_rallies(m)
	_ok(tie_breaks > 0, "the stand-ins play tie-breaks (%d points)" % tie_breaks)
	_words()
	_demo_feed()
	_bad_input()
	print("test_padel_timeline: %d checks, %d failed" % [checks, failed])
	quit(1 if failed else 0)


## The timeline keeps the contract, so the replay is checked on what a server sends. Returns its tie-break points.
func _contract(m: Dictionary) -> int:
	var tl := PadelTimeline.from_match(m)
	var id := String(m["id"])
	_eq(tl.moments.size(), (m["timeline"] as Array).size(), "%s: every moment is used" % id)
	_eq(String(tl.moments[0]["kind"]), "start", "%s: starts with start" % id)
	_eq(String(tl.moments[tl.moments.size() - 1]["kind"]), "end", "%s: ends with end" % id)
	var h := tl.side_players("home")
	var a := tl.side_players("away")
	var order := [h[0], a[0], h[1], a[1]]
	var bad := {}
	var game_k := 0
	var tb_n := 0
	var tb_points := 0
	var prev := {"sets": [0, 0], "games": [0, 0], "points": [0, 0]}
	var sets_won := [0, 0]
	var set_games: Array = []
	for i in tl.moments.size():
		var mo := tl.moments[i]
		if i + 1 < tl.moments.size() and absf(float(mo["t"]) + float(mo["d"]) - float(tl.moments[i + 1]["t"])) > 0.051:
			bad["t + d is the next t"] = int(bad.get("t + d is the next t", 0)) + 1
		var s: Dictionary = mo["score"]
		var w := 0 if mo.get("side", "") == "home" else 1
		match String(mo["kind"]):
			"point":
				var n := int(mo["shots"])
				var want := minf(12.0, 1.5 + 0.8 * n) if bool(mo.get("highlight", false)) else 1.0 + 0.5 * n
				if absf(float(mo["d"]) - want) > 0.051:
					bad["a point's length"] = int(bad.get("a point's length", 0)) + 1
				var p0: Array = prev["points"]
				var p1: Array = s["points"]
				if int(p1[w]) != int(p0[w]) + 1 or int(p1[1 - w]) != int(p0[1 - w]) or _ints(s["games"]) != _games_in_play(prev, tl.moments[i - 1]):
					bad["a point adds one to its winner"] = int(bad.get("a point adds one to its winner", 0)) + 1
				var server := String(order[(game_k + ((tb_n + 1) / 2 if bool(mo.get("tiebreak", false)) else 0)) % 4])
				if String(mo["serve"]) != server:
					bad["the serve's order"] = int(bad.get("the serve's order", 0)) + 1
				if bool(mo.get("tiebreak", false)):
					tb_n += 1
					tb_points += 1
				if n == 1 and not (mo["how"] == "error" and mo["by"] == mo["serve"]):
					bad["one shot is a double fault"] = int(bad.get("one shot is a double fault", 0)) + 1
			"game":
				var g0: Array = prev["games"]
				var g1: Array = s["games"]
				if int(g1[w]) != int(g0[w]) + 1 or int(g1[1 - w]) != int(g0[1 - w]) or _ints(s["points"]) != [0, 0]:
					bad["a game adds one game"] = int(bad.get("a game adds one game", 0)) + 1
				game_k += 1
				tb_n = 0
			"set":
				sets_won[w] += 1
				set_games.append(_ints(s["games"]))
				if _ints(s["sets"]) != sets_won or _ints(s["games"]) != _ints(prev["games"]):
					bad["a set adds one set and keeps its games"] = int(bad.get("a set adds one set and keeps its games", 0)) + 1
		prev = s
	_eq(bad, {}, "%s: the timeline keeps the contract" % id)
	_eq(sets_won, _ints(m["score"]), "%s: the match's score is the set moments' winners" % id)
	_eq(set_games, (m["sets"] as Array).map(_ints), "%s: the match's sets are the set moments' games" % id)
	_ok(absf(tl.duration() - float(m["duration"])) < 0.051, "%s: the duration is the last moment's end" % id)
	# the scoreboard's sets where the app asks for them: in the match's last moment before its end (the set that ends
	# it), and at full time (the end moment); between two sets, the next set's 0-0 after the finished ones
	var want_sets := (m["sets"] as Array).map(_ints)
	_eq(tl.set_columns(int(tl.at(tl.duration())["i"])), want_sets, "%s: the scoreboard's sets at full time" % id)
	_eq(tl.set_columns(tl.index_at(tl.duration() - 0.01)), want_sets, "%s: the scoreboard's sets just before the end" % id)
	var done_sets := 0
	for i in tl.moments.size():
		if tl.moments[i]["kind"] != "set":
			continue
		done_sets += 1
		var cols := tl.set_columns(i)
		if done_sets < want_sets.size():
			_eq(cols, want_sets.slice(0, done_sets) + [[0, 0]], "%s: after set %d the next set starts at 0-0" % [id, done_sets])
		else:
			_eq(cols, want_sets, "%s: the set that ends the match adds no 0-0 set" % id)
	return tb_points


## The games a point plays in: the score's, or 0-0 after a set moment (it keeps the finished set's games).
static func _games_in_play(prev: Dictionary, before: Dictionary) -> Array:
	return [0, 0] if String(before.get("kind", "")) == "set" else _ints(prev["games"])


## A feed's numbers as ints (JSON gives floats).
static func _ints(v: Variant) -> Array:
	var out: Array = []
	for x: Variant in (v as Array if v is Array else []):
		out.append(int(x))
	return out


## The scoreboard's words for a game's points.
func _words() -> void:
	_eq(PadelTimeline.point_text([3, 2]), ["40", "30"] as Array[String], "points read 40-30")
	_eq(PadelTimeline.point_text([0, 1]), ["0", "15"] as Array[String], "points read 0-15")
	_eq(PadelTimeline.point_text([3, 3]), ["40", "40"] as Array[String], "40-40")
	_eq(PadelTimeline.point_text([4, 2]), ["GAME", "30"] as Array[String], "the game's last point")
	_eq(PadelTimeline.point_text([3, 4]), ["40", "GAME"] as Array[String], "a golden point won")
	_eq(PadelTimeline.point_text([4, 3], false, false), ["AD", "40"] as Array[String], "advantage without golden points")
	_eq(PadelTimeline.point_text([5, 5], false, false), ["40", "40"] as Array[String], "deuce again")
	_eq(PadelTimeline.point_text([4, 6], false, false), ["", "GAME"] as Array[String], "a game won after deuce")
	_eq(PadelTimeline.point_text([6, 5], true), ["6", "5"] as Array[String], "a tie-break counts plainly")


## What the replay shows at a time.
func _replay(m: Dictionary) -> void:
	var tl := PadelTimeline.from_match(m)
	var id := String(m["id"])
	_eq(tl.index_at(-1.0), -1, "%s: nothing before the start" % id)
	_eq(int(tl.at(-1.0)["i"]), -1, "%s: at() before the start" % id)
	var never_early := true
	var score_ok := true
	for i in tl.moments.size():
		var mo := tl.moments[i]
		var t := float(mo["t"])
		if tl.index_at(t - 0.01) >= i or tl.index_at(t) != i:
			never_early = false
		if mo["kind"] == "point":
			var len := tl.moment_length(i)
			var win: Array = PadelTimeline.rally_window(mo, len)
			if not (float(win[0]) > 0.0 and float(win[1]) <= len + 0.001):
				score_ok = false
			var during: Dictionary = tl.at(t + float(win[1]) * 0.5)["score"]
			var after: Dictionary = tl.at(t + minf(len - 0.01, float(win[1]) + 0.01))["score"]
			if during != tl.score_before(i) or after != mo["score"]:
				score_ok = false
	_ok(never_early, "%s: a moment shows only when its time comes" % id)
	_ok(score_ok, "%s: the score before a point until its rally is over, then the point's own" % id)
	var end := tl.at(tl.duration() + 1.0)
	_ok(bool(end["done"]) and end["moment"]["kind"] == "end", "%s: after the end the match is done" % id)
	var best := tl.best_points(5)
	_ok(best.size() >= 1 and best.size() <= 5, "%s: up to 5 best points (got %d)" % [id, best.size()])
	var sorted := best.duplicate()
	sorted.sort()
	_eq(best, sorted, "%s: best points in the match's order" % id)
	var last_point := -1
	for i in tl.moments.size():
		if tl.moments[i]["kind"] == "point":
			last_point = i
	_ok(best.has(last_point), "%s: the match point is a best point" % id)
	var hl := best.all(func(i: int) -> bool: return tl.moments[i]["kind"] == "point")
	_ok(hl, "%s: best points are points" % id)


## Every point's rally fits its moment.
func _rallies(m: Dictionary) -> void:
	var tl := PadelTimeline.from_match(m)
	var id := String(m["id"])
	var n := 0
	var bad := {}
	for i in tl.moments.size():
		var mo := tl.moments[i]
		if mo["kind"] != "point":
			continue
		n += 1
		var r := PadelRally.make(tl, i, COURT, 42)
		var len := tl.moment_length(i)
		if not r.ok:
			bad["ok"] = int(bad.get("ok", 0)) + 1
			continue
		var shots := int(mo["shots"])
		var hits := r.hits
		if String(hits[0]["by"]) != String(mo["serve"]) or hits[0]["kind"] != "serve":
			bad["serve first"] = int(bad.get("serve first", 0)) + 1
		var double: bool = shots == 1 and mo["how"] == "error"
		if not double and (hits.size() < shots or hits.size() > shots + 1):
			bad["shot count"] = int(bad.get("shot count", 0)) + 1
		if not double and String(hits[hits.size() - 1]["by"]) != String(mo["by"]):
			bad["last by"] = int(bad.get("last by", 0)) + 1
		var last_side := tl.side_of(String(hits[hits.size() - 1]["by"]))
		var want_side := String(mo["side"]) if mo["how"] != "error" else ("away" if mo["side"] == "home" else "home")
		if last_side != want_side:
			bad["last side"] = int(bad.get("last side", 0)) + 1
		var t_prev := -1.0
		for h: Dictionary in hits:
			if float(h["t"]) < t_prev or float(h["t"]) < 0.0 or float(h["t"]) > len:
				bad["hit times"] = int(bad.get("hit times", 0)) + 1
			t_prev = float(h["t"])
		if r.end_t > len + 0.001 or r.ball_gone_t > len + 0.001:
			bad["inside the moment"] = int(bad.get("inside the moment", 0)) + 1
		# the ball: inside the court's walls while the rally is on (the last shot may leave), never jumping
		var prev: Variant = null
		var t := 0.0
		while t <= len:
			var b: Variant = r.ball_at(t)
			if b != null and t <= r.end_t - 0.3 and t >= r.serve_t:
				var v: Vector3 = b
				if absf(v.x) > 8.7 * 0.5 + 0.3 or absf(v.z) > 17.4 * 0.5 + 0.05 or v.y < -0.01 or v.y > 9.0:
					bad["ball in the court"] = int(bad.get("ball in the court", 0)) + 1
					break
			if b != null and prev != null and (b as Vector3).distance_to(prev as Vector3) > 1.6:
				bad["ball jumps"] = int(bad.get("ball jumps", 0)) + 1
				break
			prev = b
			t += 1.0 / 60.0
		# the players stay on their own half
		for pid: String in r.ids():
			var s := 1.0 if r.side_of(pid) == "home" else -1.0
			var tt := 0.0
			while tt <= len:
				var p: Variant = r.player_at(pid, tt)
				if p != null and ((p as Vector3).z * s < 0.5 or absf((p as Vector3).x) > 8.7 * 0.5 + 0.2):
					bad["own half"] = int(bad.get("own half", 0)) + 1
					break
				tt += 0.1
		# the same moment and seed make the same rally
		var again := PadelRally.make(tl, i, COURT, 42)
		if again.hits.size() != r.hits.size() or str(again.ball_at(r.end_t * 0.5)) != str(r.ball_at(r.end_t * 0.5)):
			bad["repeatable"] = int(bad.get("repeatable", 0)) + 1
	_ok(n >= 8, "%s: a match has points (%d)" % [id, n])
	_eq(bad, {}, "%s: every rally fits its point" % id)


## The demo club's feed: its live and played matches replay, and their score is the one the match gives.
func _demo_feed() -> void:
	var f: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://demo/padel_feed.json"))
	_ok(f is Dictionary, "the demo club's feed reads")
	if not (f is Dictionary):
		return
	var w: Dictionary = f["matches"]["world"]
	_eq(String(f["office"]["world"]["theme"]), "padel", "the demo club is a padel world")
	for p: Dictionary in w["played"]:
		var played := PadelTimeline.from_match(p)
		var end := played.at(played.duration())
		_eq(_ints(end["score"]["sets"]), _ints(p["score"]), "%s ends with its score" % p["id"])
		_eq(played.set_columns(int(end["i"])), (p["sets"] as Array).map(_ints), "%s: the board's sets at full time are the match's" % p["id"])
		_eq(played.side_players("away").size(), 2, "%s: two players a side" % p["id"])
	var practice := PadelTimeline.from_match(w["played"][0])
	_ok(practice.side_players("away").has("bot:nova"), "bots play the practice")
	_eq(String(practice.players["bot:nova"]["cast"]), "default:bot-gold", "the bot brings its character")
	var live := PadelTimeline.from_match(w["live"])
	_eq(live.side_players("home").size() + live.side_players("away").size(), 4, "four people play the live match")


func _bad_input() -> void:
	var tl := PadelTimeline.from_match({"timeline": [1, "x", {"t": "soon"}, {"t": 5, "kind": "warp"},
		{"t": 0, "d": 2, "kind": "start"}, {"t": 2, "d": 1.5, "kind": "point", "serve": "nobody", "shots": 0},
		{"t": 1, "kind": "point"}], "home": {"players": [{"id": "a"}, "junk"]}, "away": "x"})
	_eq(tl.moments.size(), 2, "moments with no time, an unknown kind or a time going back are left out")
	var r := PadelRally.make(tl, 1, COURT, 1)
	_ok(not r.ok and r.ball_at(0.5) == null, "a point without its players draws no rally")
	_eq(PadelTimeline.from_match({}).duration(), 0.0, "an empty match lasts 0 s")
	_eq(PadelTimeline.from_match({}).best_points(), [] as Array[int], "an empty match has no best points")


func _eq(got: Variant, want: Variant, what: String) -> void:
	checks += 1
	if typeof(got) != typeof(want) or got != want:
		failed += 1
		printerr("FAIL %s: got %s, want %s" % [what, got, want])


func _ok(cond: bool, what: String) -> void:
	_eq(cond, true, what)
