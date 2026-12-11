class_name PadelTimeline
extends RefCounted
## A world match's padel timeline (spec/docs/matches.md, "The padel timeline"): its moments in order, the moment on
## at a time, and the score to show then. An app shows a moment when its time comes, never earlier, and the score
## from the moments shown: during a point the score before it, and the point's own score once its rally is over.
## Also the players and their places (PadelRally draws the rallies), and the match's best points for replays.

const SIDES := ["home", "away"]
const KINDS := ["start", "point", "game", "set", "end"]
const POINT_NAMES := ["0", "15", "30", "40"]

var match: Dictionary = {}
var moments: Array[Dictionary] = []
## id -> {id, side ("home"/"away"), role ("right"/"left"), name, bot, cast, stats}
var players: Dictionary = {}
var _starts := PackedFloat64Array()


## The timeline of a match as the feed sends it; moments it cannot use (no time, an unknown kind) are left out, so a
## newer server's moments do not stop the match.
static func from_match(m: Dictionary) -> PadelTimeline:
	var tl := PadelTimeline.new()
	tl.match = m
	var raw: Variant = m.get("timeline", [])
	var last_t := -INF
	if raw is Array:
		for x: Variant in raw:
			if not (x is Dictionary):
				continue
			var mo: Dictionary = x
			var t: Variant = mo.get("t")
			if not (t is float or t is int) or String(mo.get("kind", "")) not in KINDS:
				continue
			if float(t) < last_t:
				continue   # time never goes down
			last_t = float(t)
			tl.moments.append(mo)
			tl._starts.append(float(t))
	for side: String in SIDES:
		var s: Variant = m.get(side, {})
		if not (s is Dictionary):
			continue
		var list: Variant = (s as Dictionary).get("players", [])
		if not (list is Array):
			continue
		var i := 0
		for p: Variant in list:
			if not (p is Dictionary) or String((p as Dictionary).get("id", "")).is_empty():
				continue
			var pd: Dictionary = p
			var role := String(pd.get("role", ""))
			if role not in ["right", "left"]:
				role = "right" if i == 0 else "left"
			tl.players[String(pd["id"])] = {"id": String(pd["id"]), "side": side, "role": role,
				"name": String(pd.get("name", "")), "bot": bool(pd.get("bot", false)), "cast": String(pd.get("cast", "")),
				"stats": pd.get("stats", {}) if pd.get("stats") is Dictionary else {}}
			i += 1
	return tl


func is_empty() -> bool:
	return moments.is_empty()


## The match's length in seconds: its last moment's end (or the match's `duration`).
func duration() -> float:
	if moments.is_empty():
		return float(match.get("duration", 0.0))
	var last := moments[moments.size() - 1]
	return float(last["t"]) + moment_length(moments.size() - 1)


## How long moment i lasts: its `d` (the end's is 0), else up to the next moment (the last one: 2 s).
func moment_length(i: int) -> float:
	var mo := moments[i]
	var d: Variant = mo.get("d")
	if (d is float or d is int) and float(d) >= 0.0:
		return float(d)
	if i + 1 < moments.size():
		return maxf(0.1, float(moments[i + 1]["t"]) - float(mo["t"]))
	return 2.0


## The index of the moment on at match time t (seconds from the start): the last one whose time has come; -1 before
## the first.
func index_at(t: float) -> int:
	if _starts.is_empty() or t < _starts[0]:
		return -1
	var i := _starts.bsearch(t, false) - 1
	return clampi(i, 0, moments.size() - 1)


## The side and player that serve a point (its `serve`), the side that won it, and so on: a point moment's
## players, or "" when not known.
func side_of(id: String) -> String:
	return String(players.get(id, {}).get("side", ""))


## The two players of a side, right player first.
func side_players(side: String) -> Array[String]:
	var right := ""
	var left := ""
	for id: String in players:
		var p: Dictionary = players[id]
		if p["side"] != side:
			continue
		if p["role"] == "right" and right.is_empty():
			right = id
		elif left.is_empty():
			left = id
		elif right.is_empty():
			right = id
	var out: Array[String] = []
	for id in [right, left]:
		if not id.is_empty():
			out.append(id)
	return out


## The score before moment i: the score after the moment before it (0s at the start). A `set` moment keeps the
## finished set's games, so a point after it starts from the next set's 0-0.
func score_before(i: int) -> Dictionary:
	for j in range(i - 1, -1, -1):
		var s: Variant = moments[j].get("score")
		if s is Dictionary:
			if String(moments[j].get("kind", "")) == "set" and i < moments.size() \
					and String(moments[i].get("kind", "")) == "point":
				return {"sets": (s as Dictionary).get("sets", [0, 0]), "games": [0, 0], "points": [0, 0]}
			return s
	return {"sets": [0, 0], "games": [0, 0], "points": [0, 0]}


## What to show at match time t: the moment (`i`, `moment`), how far into it (`u`, 0..1, and `dt` seconds), the
## score to show (`score`: before a point until its rally is over, `rally_end`: when that is, in seconds into the
## point), and `done` once the timeline is over.
func at(t: float) -> Dictionary:
	var i := index_at(t)
	if i < 0:
		return {"i": -1, "moment": {}, "u": 0.0, "dt": 0.0, "score": score_before(0), "done": false}
	var mo := moments[i]
	var dt := t - float(mo["t"])
	var len := moment_length(i)
	var score: Variant = mo.get("score")
	var shown: Dictionary = score if score is Dictionary else score_before(i)
	var rally_end := 0.0
	if String(mo.get("kind", "")) == "point":
		rally_end = PadelTimeline.rally_window(mo, len)[1]
		if dt < rally_end:
			shown = score_before(i)
	return {"i": i, "moment": mo, "u": clampf(dt / len, 0.0, 1.0) if len > 0.0 else 1.0, "dt": dt, "score": shown,
		"rally_end": rally_end, "done": t >= duration()}


## A point's rally in its moment: [first hit, last hit's end] in seconds from the moment's start. A point lasts
## 1 + 0.5 x shots seconds (a highlight 1.5 + 0.8 x shots, at most 12): a short wait for the serve, the shots, and a
## little time to cheer. Shots get shorter when the moment is shorter than that.
static func rally_window(mo: Dictionary, len: float) -> Array:
	var shots := maxi(1, int(mo.get("shots", 1)))
	var hl := bool(mo.get("highlight", false))
	var per := 0.8 if hl else 0.5
	var lead := 0.75 if hl else 0.5
	var need := lead * 2.0 + per * shots
	if need > len:
		var k := len / need
		per *= k
		lead *= k
	return [lead, lead + per * shots]


## The match's best points, for replays: its highlights (key points and long rallies), else its longest rallies;
## the last point always ends them. Indexes of point moments, in the match's order, at most `n`.
func best_points(n := 5) -> Array[int]:
	var pts: Array[int] = []
	var hl: Array[int] = []
	for i in moments.size():
		if String(moments[i].get("kind", "")) == "point":
			pts.append(i)
			if bool(moments[i].get("highlight", false)):
				hl.append(i)
	if pts.is_empty():
		return []
	var pick: Array[int] = hl.duplicate()
	if pick.size() < n:
		var by_len := pts.duplicate()
		by_len.sort_custom(func(a: int, b: int) -> bool:
			var sa := int(moments[a].get("shots", 1))
			var sb := int(moments[b].get("shots", 1))
			return sa > sb if sa != sb else a < b)
		for i in by_len:
			if pick.size() >= n:
				break
			if not pick.has(i):
				pick.append(i)
	var last := pts[pts.size() - 1]
	if pick.size() > n:
		pick.resize(n)
	if not pick.has(last):
		if pick.size() >= n:
			pick.resize(n - 1)
		pick.append(last)
	pick.sort()
	return pick


## A game's points as a player reads them (the feed counts them 0, 1, 2, 3, ...): 0, 15, 30, 40; past 40-40 without
## a golden point (`golden` false) "AD" for the side ahead; "GAME" for the side that has just won the game (its last
## point's score, shown until the `game` moment). In a tie-break the plain count.
static func point_text(points: Array, tiebreak := false, golden := true) -> Array[String]:
	var p := [int(points[0]) if points.size() > 0 else 0, int(points[1]) if points.size() > 1 else 0]
	var out: Array[String] = ["", ""]
	for k in 2:
		var me: int = p[k]
		var them: int = p[1 - k]
		if tiebreak:
			out[k] = str(me)
		elif me >= 4 and (me - them >= 2 or golden):
			out[k] = "GAME"
		elif them >= 4 and (them - me >= 2 or golden):
			out[k] = "" if them - me >= 2 and me >= 3 else POINT_NAMES[clampi(me, 0, 3)]
		elif me >= 3 and them >= 3:
			out[k] = "AD" if me > them else "40"
		else:
			out[k] = POINT_NAMES[clampi(me, 0, 3)]
	return out


## Whether the match plays golden points (its format's `golden_point`, true when it does not say).
func golden() -> bool:
	var f: Variant = match.get("format", {})
	return bool((f as Dictionary).get("golden_point", true)) if f is Dictionary else true


## The side's name on the scoreboard: its team name, else its players' names.
func side_name(side: String) -> String:
	var s: Variant = match.get(side, {})
	if s is Dictionary and not String((s as Dictionary).get("name", "")).is_empty():
		return String((s as Dictionary)["name"])
	return "Home" if side == "home" else "Away"


func side_colour(side: String) -> Color:
	var s: Variant = match.get(side, {})
	var c := String((s as Dictionary).get("colour", "")) if s is Dictionary else ""
	if c.is_valid_html_color():
		return Color.html(c)
	return Color("d64541") if side == "home" else Color("2e6fd8")


## The games of each finished set up to moment `upto`, plus the current set's while the match is on: for the
## scoreboard's columns. A `set` moment's score keeps the set's games (an older timeline that shows the next set's 0-0
## there gives them by the last game's score). After a set that ends the match (no point comes after it) there is no
## next set, so no 0-0 column for it.
func set_columns(upto: int) -> Array:
	var cols: Array = []
	var cur := [0, 0]
	var over := false
	for j in range(0, mini(upto + 1, moments.size())):
		var mo := moments[j]
		var s: Variant = mo.get("score")
		if not (s is Dictionary):
			continue
		var g: Variant = (s as Dictionary).get("games", [0, 0])
		var kind := String(mo.get("kind", ""))
		var games := [int(g[0]), int(g[1])] if g is Array and (g as Array).size() == 2 else cur
		match kind:
			"set":
				cols.append(games if games != [0, 0] else cur.duplicate())
				cur = [0, 0]
				over = not _point_after(j)
			"end":
				over = true
			_:
				cur = games
	if not over:
		cols.append(cur)
	return cols


func _point_after(i: int) -> bool:
	for j in range(i + 1, moments.size()):
		if String(moments[j].get("kind", "")) == "point":
			return true
	return false
