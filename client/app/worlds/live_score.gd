class_name LiveScore
extends RefCounted
## The match being played as it stands now, for what shows it outside its match view: the HUD's match card (WorldHud)
## and the stadium's scoreboard (SoccerWorld). The feed sends a live match without a score (spec/docs/matches.md,
## "Playing it"): its score so far is the moments' whose time has come by the server's clock, read here as the match
## views read it (SoccerTimeline.score_at, PadelTimeline.at).
## Whoever shows it reads it once (of) and waits for `next`, the next moment's time, with a timer (timer, wait_for):
## nobody looks at the clock each frame.

const LOOK_S := 1.0   ## the longest wait before the next look, however far the next moment is (wait_for)

static var _match: Dictionary = {}      ## the match read last, as the feed has it, and its timeline
static var _soccer: SoccerTimeline
static var _padel: PadelTimeline


## A match now: {} for one without moments to read, else
##   score   [home, away]: the goals; in padel the games of the set being played
##   text    the score in words: "1 – 0"; in padel each set's games: "3 – 2", "6 – 4, 2 – 1"
##           Once it is over, both are the result as the server says it (WorldFeed.result).
##   clock   where the match is: the minute ("23'") or "Half time"; in padel the points of the game being played ("30–15",
##           a tie-break's plain count)
##   widest  the widest words its clock gets, so a line that shows it can keep its width
##   over    its timeline is over (the server turns it done some seconds later)
##   next    the seconds until its next moment; 0 once it is over
## `at_unix`: the time to read it at (the server's clock; the feed's now by itself).
static func of(m: Dictionary, at_unix := -1.0) -> Dictionary:
	if m.is_empty() or not (m.get("timeline") is Array) or (m["timeline"] as Array).is_empty():
		return {}
	if not is_same(m, _match):
		_match = m
		_soccer = null
		_padel = null
		if String(m.get("sport", "soccer")) == "padel":
			_padel = PadelTimeline.from_match(m)
		else:
			_soccer = SoccerTimeline.from_dict(m)
	var t := (at_unix if at_unix >= 0.0 else Feed.now()) - Feed.parse_time(String(m.get("at", "")))
	return _padel_at(_padel, t) if _padel != null else _soccer_at(_soccer, t)


## Whether this match is being played now: the feed has it as live, and its clock has not come to its end. The server turns
## it done some seconds after the final whistle; whatever says "live" asks here, so nothing does from the whistle on, and
## the match card and its button say the same.
static func is_on(m: Dictionary) -> bool:
	return String(m.get("state", "")) == "live" and not bool(of(m).get("over", false))


static func _soccer_at(tl: SoccerTimeline, t: float) -> Dictionary:
	if tl.moments.is_empty():
		return {}
	var sc := tl.score_at(t)
	var over := tl.phase_at(t) == "end"
	var next := 0.0
	for mo in tl.moments:
		if mo.t > t and not over:
			next = mo.t - t
			break
	return {"score": [sc[0], sc[1]], "text": pair(sc[0], sc[1]), "over": over, "next": next, "widest": ["90'", "Half time"],
		"clock": minute(tl, t)}


## A soccer match's clock `t` seconds after its start: "23'" or "Half time"; "" before it and once it is over.
static func minute(tl: SoccerTimeline, t: float) -> String:
	var phase := tl.phase_at(t)
	return "" if phase in ["pre", "end"] else ("Half time" if phase == "half_time" else "%d'" % tl.minute_at(t))


static func _padel_at(tl: PadelTimeline, t: float) -> Dictionary:
	if tl.is_empty():
		return {}
	var now := tl.at(t)
	var i := int(now["i"])
	var mo: Dictionary = now["moment"]
	var over := bool(now["done"]) or String(mo.get("kind", "")) == "end"
	# the games of each set so far: a game counts from its own moment, as on the court's board
	var sets := tl.set_columns(maxi(i, 0))
	var next := 0.0
	if not over:
		next = tl.duration() - t
		if float(now["rally_end"]) > float(now["dt"]):
			next = float(now["rally_end"]) - float(now["dt"])   # the point counts once its rally is over
		elif i + 1 < tl.moments.size():
			next = float(tl.moments[i + 1]["t"]) - t
	var score: Array = sets[sets.size() - 1] if not sets.is_empty() else [0, 0]
	if over and sets.size() > 1:
		score = (now["score"] as Dictionary).get("sets", score)   # the sets won
		sets = [score]
	return {"score": [int(score[0]), int(score[1])], "text": games(sets), "over": over, "next": next,
		"widest": ["40–40" if tl.golden() else "40–AD", Hebrew.say("Game")], "clock": "" if over else _points(tl, i, now)}


## The points of the game being played, as a player reads them: "30–15", "40–AD", in a tie-break "5–4"; "Game" from a
## game's last point to the moment that counts it.
static func _points(tl: PadelTimeline, i: int, now: Dictionary) -> String:
	var mo: Dictionary = now["moment"]
	var kind := String(mo.get("kind", ""))
	if kind in ["game", "set"]:   # the next game's, unless that was the last one
		return "0–0" if range(i + 1, tl.moments.size()).any(func(j: int) -> bool: return tl.moments[j].get("kind") == "point") else ""
	var score: Dictionary = now["score"]
	var pts: Array = score.get("points", [0, 0]) if score.get("points") is Array else [0, 0]
	var p := PadelTimeline.point_text(pts, kind == "point" and bool(mo.get("tiebreak", false)), tl.golden())
	return Hebrew.say("Game") if "GAME" in p else "%s–%s" % [p[0], p[1]]


## A score in words: "3 – 1".
static func pair(home: int, away: int) -> String:
	return "%d – %d" % [home, away]


## The games of each set in words: "6 – 4, 2 – 1" ("" without one).
static func games(sets: Array) -> String:
	var out := PackedStringArray()
	for s: Variant in sets:
		if s is Array and (s as Array).size() >= 2:
			out.append(pair(int(s[0]), int(s[1])))
	return ", ".join(out)


## A timer for one who shows a match: it runs once each time (wait_for), by real time (the camera's slow motion does
## not slow the match), and then asks for a look again.
static func timer(owner: Node, look: Callable) -> Timer:
	var t := Timer.new()
	t.name = "MatchMoment"
	t.one_shot = true
	t.ignore_time_scale = true
	t.timeout.connect(look)
	owner.add_child(t)
	return t


## Runs the timer in `seconds` from now (a frame at least), or in LOOK_S when that is sooner: whoever looks then waits
## again. A timer counts the frames' time, and a frame after a time without any (a browser's tab in the background, a
## phone in a pocket) counts as little: one long wait would leave the old score there long after the app is back. 0:
## nothing more to wait for.
static func wait_for(t: Timer, seconds: float) -> void:
	if not t.is_inside_tree():
		return
	if seconds > 0.0:
		t.start(clampf(seconds, 0.05, LOOK_S))
	else:
		t.stop()
