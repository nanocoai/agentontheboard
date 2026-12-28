class_name WorldFeed
extends RefCounted
## A sport world's own numbers from the feed (docs/worlds.md), read here only, so the HUD, the scoreboard and the
## crowd never parse the feed themselves. Each reader is the one place to change when a format changes.
##   activity   the feed's `activity` section (the world server's contract, spec/docs/activity.md "In the feed"):
##              activity.<person id> = {today: {minutes}, week: {minutes, active_days}, streak: {days, weeks}}
##   matches    matches.world (the matches contract, spec/docs/matches.md): its next, live and played matches, each
##              with home and away sides {team, name, colour, players: [{id, bot, name}], bench}, `at`, and `score`
##              once done (a live one's score so far: LiveScore).
## Both contracts are written in their own pull requests; until those land, the demo feed (res://demo/soccer.json)
## carries the same shapes.

## A person's activity: {today, week (minutes), streak (days), streak_weeks, known}; `known` is false when the feed
## has no activity for them (then all are 0).
static func activity(id: String) -> Dictionary:
	var all: Variant = Feed.snapshot.get("activity", null)
	var a: Variant = (all as Dictionary).get(id, null) if all is Dictionary else null
	if not (a is Dictionary):
		return {"today": 0, "week": 0, "streak": 0, "streak_weeks": 0, "known": false}
	var d: Dictionary = a
	return {"today": maxi(0, int(_dict(d, "today").get("minutes", 0))),
		"week": maxi(0, int(_dict(d, "week").get("minutes", 0))),
		"streak": maxi(0, int(_dict(d, "streak").get("days", 0))),
		"streak_weeks": maxi(0, int(_dict(d, "streak").get("weeks", 0))), "known": true}


## Whether the world counts real activity (office.world.activity: true with the sport rules, spec/docs/model.md): the
## apps show the activity card only then; a world on the office's rules counts none, and would show 0 min forever.
static func counts_activity() -> bool:
	return _dict(Feed.office(), "world").get("activity", false) == true


## The world's matches block (matches.world), or {} when the world plays none.
static func world() -> Dictionary:
	return _dict(_dict(Feed.snapshot, "matches"), "world")


## The world's bots (matches.world.bots: they make up the teams in its matches): [{id, name, cast, stats}], each with
## an id.
static func bots() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	var list: Variant = world().get("bots", [])
	for b: Variant in list if list is Array else []:
		if b is Dictionary and not String((b as Dictionary).get("id", "")).is_empty():
			out.append({"id": String(b["id"]), "name": String((b as Dictionary).get("name", "Bot")),
				"cast": String((b as Dictionary).get("cast", "")), "stats": _dict(b, "stats")})
	return out


## The same bots, each as a person of kind "bot", named "🤖 <name>" on its name pill.
static func bot_people() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for b in bots():
		out.append({"id": b["id"], "kind": "bot", "name": b["name"], "stats": b["stats"],
			"avatar": {"cast": b["cast"], "name": "🤖 " + String(b["name"]), "colour": "#9aa4b2"}})
	return out


## Who has this id: a person of the feed, else one of the world's bots, else {}.
static func person(id: String) -> Dictionary:
	var p := Feed.person(id)
	if p.is_empty():
		for b in bot_people():
			if String(b["id"]) == id:
				return b
	return p


## The next match (state scheduled), or {}.
static func next_match() -> Dictionary:
	return _dict(world(), "next")


## The match being played now, or {}.
static func live_match() -> Dictionary:
	return _dict(world(), "live")


## The newest played match, or {}.
static func last_match() -> Dictionary:
	var played: Variant = world().get("played", [])
	return played[0] if played is Array and not (played as Array).is_empty() and played[0] is Dictionary else {}


## The newest weekly or Play now match played (a practice is the matter of who played it), or {}.
static func last_team_match() -> Dictionary:
	var played: Variant = world().get("played", [])
	for m: Variant in played if played is Array else []:
		if m is Dictionary and String((m as Dictionary).get("kind", "")) != "practice":
			return m
	return {}


## Whether an event is the result of one of the world's matches: its subject names the match (spec/docs/matches.md). A
## challenge between two people has none: its winner's own news.
static func is_match_result(ev: Dictionary) -> bool:
	return String(ev.get("kind", "")) == "match_result" and not String(_dict(ev, "subject").get("ref", "")).is_empty()


## When a match ended or ends (unix seconds, the server's clock); 0 when the feed does not say.
static func ended(m: Dictionary) -> float:
	return Feed.parse_time(String(m.get("ends_at", "")))


## A played match's result in words, as the server says it (server/src/matches/world.ts, scoreText): "3 – 1"; in padel the
## games of its one set, "7 – 6", or the sets won when it has more ("" without a score).
static func result(m: Dictionary) -> String:
	var sets: Variant = m.get("sets")
	var s: Variant = sets[0] if sets is Array and (sets as Array).size() == 1 else m.get("score")
	return LiveScore.games([s])


## What the scoreboard shows: the match being played with its score so far and its clock (LiveScore), else the last
## result, else the next match at 0–0, else the world's two teams. {home, away (names), home_colour, away_colour, score:
## [a, b], live (a match is on: LiveScore.is_on), clock ("23'"; "" when none is), next (the seconds until the live match's
## next moment; 0: nothing to wait for), has (false: no match at all)}
static func scoreboard() -> Dictionary:
	var m := live_match()
	var live := LiveScore.is_on(m)
	var now := LiveScore.of(m)
	var score: Array = now.get("score", [0, 0])
	if m.is_empty():
		m = last_match()
		score = m.get("score", [0, 0]) if m.get("score") is Array else [0, 0]
	if m.is_empty():
		m = next_match()
		score = [0, 0]
	var sides := sides_of(m)
	return {"home": String(sides[0]["name"]), "away": String(sides[1]["name"]),
		"home_colour": sides[0]["colour"], "away_colour": sides[1]["colour"],
		"score": [int(score[0]) if score.size() > 0 else 0, int(score[1]) if score.size() > 1 else 0],
		"live": live, "clock": String(now.get("clock", "")), "next": float(now.get("next", 0.0)), "has": not m.is_empty()}


## A match's two sides, home then away: [{name, colour (Color), players: [{id, name, bot}], bench: [ids]}]. Without
## a match, the world's teams (matches.world.teams) with no players; without those, Home and Away.
static func sides_of(m: Dictionary) -> Array:
	var out := []
	var teams: Array = world().get("teams", []) if world().get("teams") is Array else []
	var fallback := [["Home", Color("d64541")], ["Away", Color("2e6fd8")]]
	for i in 2:
		var s: Dictionary = _dict(m, "home" if i == 0 else "away")
		if s.is_empty() and i < teams.size() and teams[i] is Dictionary:
			s = teams[i]
		var col := Color(fallback[i][1])
		if s.get("colour") is String and Color.html_is_valid(String(s["colour"])):
			col = Color.html(String(s["colour"]))
		var players := []
		for p: Variant in s.get("players", []) if s.get("players") is Array else []:
			if p is String:
				players.append({"id": String(p), "name": Words.name_of(String(p)), "bot": false})
			elif p is Dictionary:
				var pid := String((p as Dictionary).get("id", ""))
				var bot := bool((p as Dictionary).get("bot", pid.begins_with("bot:")))
				players.append({"id": pid, "bot": bot,
					"name": String((p as Dictionary).get("name", "")) if bot else Words.name_of(pid)})
		var bench := PackedStringArray()
		for b: Variant in s.get("bench", []) if s.get("bench") is Array else []:
			bench.append(String(b))
		var team := String(s.get("name", fallback[i][0]))
		out.append({"name": Hebrew.say(team) if team in ["Home", "Away"] else team, "colour": col, "players": players, "bench": bench})
	return out


## When a match is, in the world's own time: "Today 18:00", "Tomorrow 18:30", "Sat 10:00"; "" without a time.
static func when(m: Dictionary) -> String:
	var at := Feed.parse_time(String(m.get("at", "")))
	if at <= 0.0:
		return ""
	var off := _offset(Feed.office(), at)
	var days := int(floor((at + off) / 86400.0)) - int(floor((Feed.now() + off) / 86400.0))
	var local := Time.get_datetime_dict_from_unix_time(int(at + off))
	var hm := "%02d:%02d" % [int(local["hour"]), int(local["minute"])]
	if days == 0:
		return Hebrew.say("Today ") + hm
	if days == 1:
		return Hebrew.say("Tomorrow ") + hm
	var names := ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
	return "%s %s" % [Hebrew.say(names[int(local["weekday"]) % 7]), hm]


## "34 min", "3 h", "3 h 10 min".
static func minutes(n: int) -> String:
	if n < 60:
		return Hebrew.say("%d min") % n
	return (Hebrew.say("%d h") % (n / 60)) if n % 60 == 0 else (Hebrew.say("%d h %d min") % [n / 60, n % 60])


## The world's offset from UTC in seconds at unix time `at` (as OfficeClock reads it), or this computer's when the
## feed gives none (a feed file).
static func _offset(office: Dictionary, at: float) -> float:
	if typeof(office.get("utc_offset_minutes")) != TYPE_FLOAT:
		return float(Time.get_time_zone_from_system().get("bias", 0)) * 60.0
	var off := float(office["utc_offset_minutes"])
	var change: Variant = office.get("utc_offset_change")
	if typeof(change) == TYPE_DICTIONARY and typeof(change.get("utc_offset_minutes")) == TYPE_FLOAT:
		var t := Time.get_unix_time_from_datetime_string(String(change.get("at", "")).trim_suffix("Z"))
		if t > 0.0 and at >= t:
			off = float(change["utc_offset_minutes"])
	return off * 60.0


static func _dict(d: Dictionary, key: String) -> Dictionary:
	var v: Variant = d.get(key, null)
	return v if v is Dictionary else {}
