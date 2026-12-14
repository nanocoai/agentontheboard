extends Node
## Checks what a club says of its matches outside the match view, on made-up matches, without a world on the screen:
## - LiveScore: a live match's score so far and its clock at the server's time (soccer: the goals, the minute, Half
##   time; padel: each set's games and the points, a point only once its rally is over), never a moment before its time,
##   when the next moment comes (also after a time away, with no frames), and when the match is over;
## - the match card (WorldHud) while a match is on: LIVE NOW, the score and the clock, which change when a goal's moment
##   comes, with no news from the feed; the card keeps its width as they do. Before, it said LIVE NOW on the pitch;
## - after the end: the result at once, then what the match brought me and the best player as soon as the server has
##   ended it; ten minutes later the next match, with the last one's result under it for a day; on a phone one line.
##   Before, the result was nowhere on the card;
## - the match's panel, behind the card (MatchSheet): the same match as the card, with the score so far and the clock as
##   the moments come while the panel stays open; after the end the result and what it brought; before it when it is and
##   the last one, which is the world's, not somebody's practice; at its foot what one can do now;
## - a practice match that the server refuses (office_stub.gd): the panel says why in a red line over its buttons, on a
##   phone and on a computer. Before, a toast said it, which the panel covers on a phone: the button seemed to do nothing;
## - a lost practice without a player of the match: neither the card nor the panel names one;
## - "Play again" after a practice match: the panel asks for the next one with bots of the same level, once the server has
##   ended the last one (some seconds after its clock: before, it would refuse), and it opens when it starts;
## - a team's line: the viewer first, then people, then bots;
## - What's new: a line for each match, in a section of their own, counted in the menu; a bot's name by its id.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_match_card.tscn      (TEST_VERBOSE=1 prints every check)

const T0 := "2030-01-12T10:00:00Z"    ## the matches' start
const PEOPLE := [["ana", "Ana Example"], ["ben", "Ben Example"], ["chloe", "Chloe Example"], ["dev", "Dev Example"]]
const Stub := preload("res://tests/office_stub.gd")

var _can: Array = []   ## what the viewer may do here (viewer.can)
var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"


func _ready() -> void:
	_soccer_score()
	_padel_score()
	_results()
	await _card()
	await _padel_card()
	await _sheet()
	await _padel_sheet()
	await _refused()
	await _play_again()
	_names()
	await _news()
	Layout.force(false)
	print("test_match_card: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


func _until(cond: Callable, seconds: float) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


# --- the made-up matches and their feed ------------------------------------------------------------------------------

static func _side(team: String, name: String, ids: Array) -> Dictionary:
	var players := []
	for id: String in ids:
		var p := {"id": id, "role": "mid"}
		if id.begins_with("bot:"):
			p.merge({"bot": true, "name": id.trim_prefix("bot:").capitalize()})
		players.append(p)
	return {"team": team, "name": name, "colour": "#d64541" if team == "a" else "#2e6fd8", "bench": [], "players": players}


static func _match(sport: String, timeline: Array, seconds: float) -> Dictionary:
	return {"id": "m_" + sport, "kind": "now", "sport": sport, "state": "live", "at": T0, "duration": seconds,
		"ends_at": Time.get_datetime_string_from_unix_time(int(Feed.parse_time(T0) + ceilf(seconds))) + "Z",
		"home": _side("a", "Reds", ["bot:nugget", "ben", "ana", "bot:rex", "dev"]), "away": _side("b", "Blues", ["chloe", "bot:gizmo"]),
		"timeline": timeline}


static func _soccer() -> Dictionary:
	return _match("soccer", [
		{"t": 0, "minute": 0, "kind": "kickoff", "side": "home", "by": "ana", "to": "ben", "at": [0.5, 0.5], "end": [0.4, 0.4]},
		{"t": 6, "minute": 20, "kind": "pass", "side": "home", "by": "ben", "to": "ana", "at": [0.4, 0.4], "end": [0.7, 0.5]},
		{"t": 20, "minute": 23, "kind": "goal", "side": "home", "by": "ana", "at": [1, 0.5], "score": [1, 0]},
		{"t": 60, "minute": 45, "kind": "half_time", "score": [1, 0]},
		{"t": 64, "minute": 45, "kind": "kickoff", "side": "away", "by": "chloe", "to": "bot:gizmo", "at": [0.5, 0.5], "end": [0.6, 0.5]},
		{"t": 90, "minute": 70, "kind": "goal", "side": "away", "by": "chloe", "at": [1, 0.5], "score": [1, 1]},
		{"t": 120, "minute": 90, "kind": "end", "score": [1, 1]},
	], 120.0)


static func _score(sets: Array, games: Array, points: Array) -> Dictionary:
	return {"sets": sets, "games": games, "points": points}


static func _padel() -> Dictionary:
	var m := _match("padel", [
		{"t": 0, "d": 3, "kind": "start", "score": _score([0, 0], [0, 0], [0, 0])},
		{"t": 3, "d": 4, "kind": "point", "set": 1, "game": 1, "side": "home", "how": "winner", "by": "ana", "shots": 6, "score": _score([0, 0], [0, 0], [1, 0])},
		{"t": 7, "d": 4, "kind": "point", "set": 1, "game": 1, "side": "away", "how": "winner", "by": "chloe", "shots": 6, "score": _score([0, 0], [0, 0], [1, 1])},
		{"t": 11, "d": 4, "kind": "point", "set": 1, "game": 1, "side": "home", "how": "winner", "by": "ana", "shots": 6, "score": _score([0, 0], [0, 0], [4, 1])},
		{"t": 15, "d": 2, "kind": "game", "set": 1, "game": 1, "side": "home", "score": _score([0, 0], [1, 0], [0, 0])},
		{"t": 17, "d": 4, "kind": "point", "set": 1, "game": 13, "side": "home", "how": "smash", "by": "ana", "shots": 6, "tiebreak": true, "score": _score([0, 0], [6, 6], [7, 5])},
		{"t": 21, "d": 2, "kind": "game", "set": 1, "game": 13, "side": "home", "score": _score([0, 0], [7, 6], [0, 0])},
		{"t": 23, "d": 2, "kind": "set", "set": 1, "side": "home", "score": _score([1, 0], [7, 6], [0, 0])},
		{"t": 25, "d": 0, "kind": "end", "side": "home", "score": _score([1, 0], [0, 0], [0, 0])},
	], 25.0)
	m["home"] = _side("a", "Reds", ["ana", "ben"])
	m["away"] = _side("b", "Blues", ["chloe", "bot:gizmo"])
	return m


## A club's feed with this live match, at `t` seconds after its start.
func _at(t: float, live: Dictionary, played: Array = [], next: Dictionary = {}, news: Array = [], sport := "soccer") -> void:
	var world := {"sport": sport, "teams": [], "bots": [{"id": "bot:nugget", "name": "Nugget", "cast": "default:bot-sky"}], "played": played}
	if not live.is_empty():
		world["live"] = live
	if not next.is_empty():
		world["next"] = next
	var now := Feed.parse_time(T0) + t
	Feed.apply_snapshot({"spec": "agent-office-feed/0.1", "generated_at": Time.get_datetime_string_from_unix_time(int(floorf(now))) + "Z",
		"cursor": "1.1", "viewer": {"person": "ana", "roles": ["member"], "can": _can},
		"office": {"id": "club", "name": "Sample Club", "timezone": "UTC", "utc_offset_minutes": 0.0, "world": {"theme": sport, "activity": false}, "layout": {}},
		"people": PEOPLE.map(func(p: Array) -> Dictionary: return {"id": p[0], "kind": "human", "name": p[1], "shown": true}),
		"presence": {}, "events": [], "waits": [], "scores": {}, "matches": {"world": world}, "whats_new": news})
	Feed._server_unix = now   # the fraction of a second too
	Feed.changed.emit(PackedStringArray(["matches"]))


static func _done(live: Dictionary, over: Dictionary) -> Dictionary:
	var m := live.duplicate(true)
	m["state"] = "done"
	m.merge(over, true)
	return m


# --- the score so far ------------------------------------------------------------------------------------------------

func _says(m: Dictionary, t: float) -> Array:
	var s := LiveScore.of(m, Feed.parse_time(T0) + t)
	return [s["text"], s["clock"], s["over"], snappedf(float(s["next"]), 0.01)]


func _soccer_score() -> void:
	var m := _soccer()
	for c: Array in [[-2.0, ["0 – 0", "", false, 2.0], "before its start"], [0.0, ["0 – 0", "0'", false, 6.0], "at the kickoff"],
			[19.9, ["0 – 0", "22'", false, 0.1], "just before the goal"], [20.0, ["1 – 0", "23'", false, 40.0], "at the goal"],
			[61.0, ["1 – 0", "Half time", false, 3.0], "at half time"], [64.0, ["1 – 0", "45'", false, 26.0], "in the second half"],
			[90.0, ["1 – 1", "70'", false, 30.0], "at the second goal"], [120.0, ["1 – 1", "", true, 0.0], "at the end"],
			[500.0, ["1 – 1", "", true, 0.0], "long after"]]:
		_check(_says(m, c[0]) == c[1], "soccer, %s: %s (got %s)" % [c[2], c[1], _says(m, c[0])])
	_check(LiveScore.of(m, Feed.parse_time(T0) + 90.0)["score"] == [1, 1], "its two numbers, for the stadium's board")
	_check(LiveScore.of({}).is_empty() and LiveScore.of({"id": "x", "sport": "soccer", "at": T0}).is_empty(),
		"no match, or one without its moments: nothing")


func _padel_score() -> void:
	var m := _padel()
	# a point of 6 shots lasts 4 s: the first hit at 0.5 s, the rally over at 3.5 s
	for c: Array in [[1.0, ["0 – 0", "0–0", false, 2.0], "at its start"], [3.5, ["0 – 0", "0–0", false, 3.0], "in the first rally"],
			[6.6, ["0 – 0", "15–0", false, 0.4], "after it"], [10.5, ["0 – 0", "15–15", false, 0.5], "after the second"],
			[14.6, ["0 – 0", "Game", false, 0.4], "after the game's last point"], [15.0, ["1 – 0", "0–0", false, 2.0], "the game counts"],
			[20.6, ["6 – 6", "7–5", false, 0.4], "in a tie-break: the plain count"], [21.0, ["7 – 6", "", false, 2.0], "the set's last game"],
			[25.0, ["7 – 6", "", true, 0.0], "at the end"]]:
		_check(_says(m, c[0]) == c[1], "padel, %s: %s (got %s)" % [c[2], c[1], _says(m, c[0])])


func _results() -> void:
	_check(WorldFeed.result({"sport": "soccer", "score": [3, 2]}) == "3 – 2", "a result in soccer: the goals")
	_check(WorldFeed.result({"sport": "padel", "score": [1, 0], "sets": [[7, 6]]}) == "7 – 6", "in padel: the set's games, not 1 – 0")
	_check(WorldFeed.result({"sport": "padel", "score": [1, 2], "sets": [[6, 4], [3, 6], [5, 7]]}) == "1 – 2", "with more sets: the sets won")
	_check(WorldFeed.result({}) == "", "none without a score")
	# a match of three sets: each set's games while it plays, the sets won once it is over
	var m := _match("padel", [
		{"t": 0, "d": 2, "kind": "set", "set": 1, "side": "home", "score": _score([1, 0], [6, 4], [0, 0])},
		{"t": 2, "d": 2, "kind": "set", "set": 2, "side": "away", "score": _score([1, 1], [3, 6], [0, 0])},
		{"t": 4, "d": 2, "kind": "game", "set": 3, "game": 1, "side": "away", "score": _score([1, 1], [0, 1], [0, 0])},
		{"t": 6, "d": 4, "kind": "point", "set": 3, "game": 12, "side": "away", "how": "winner", "by": "chloe", "shots": 6, "score": _score([1, 1], [5, 6], [1, 4])},
		{"t": 10, "d": 2, "kind": "set", "set": 3, "side": "away", "score": _score([1, 2], [5, 7], [0, 0])},
		{"t": 12, "d": 0, "kind": "end", "side": "away", "score": _score([1, 2], [0, 0], [0, 0])}], 12.0)
	var now := LiveScore.of(m, Feed.parse_time(T0) + 5.0)
	_check(now["text"] == "6 – 4, 3 – 6, 0 – 1" and now["score"] == [0, 1], "three sets, in the third: each set's games (%s, %s)" % [now["text"], now["score"]])
	now = LiveScore.of(m, Feed.parse_time(T0) + 12.0)
	_check(now["text"] == "1 – 2" and now["score"] == [1, 2] and bool(now["over"]), "and over: the sets won (%s, %s)" % [now["text"], now["score"]])


# --- the match card ----------------------------------------------------------------------------------------------------

func _hud() -> WorldHud:
	var hud := WorldHud.new()
	add_child(hud)
	return hud


func _line(hud: WorldHud) -> String:
	return "%s | %s" % [hud._match_head.text, hud._match_when.text]


func _card() -> void:
	var live := _soccer()
	var next := {"id": "wk_1", "kind": "weekly", "sport": "soccer", "state": "scheduled", "at": "2030-01-14T19:30:00Z",
		"home": live["home"], "away": live["away"]}
	Layout.force(false)
	_at(19.4, live, [], next)
	var hud := _hud()
	await _frames(2)
	_check(_line(hud) == "LIVE NOW | 0 – 0 · 22'", "the card while a match is on: its score and its minute (%s)" % _line(hud))
	_check((hud._team_rows[0]["players"] as Label).text == "you, %s, %s, 🤖 %s, +1" % [WorldWords.name_in("Ben"), WorldWords.name_in("Dev"),
		WorldWords.name_in("Nugget")], "the viewer first, then people, then bots (%s)" % (hud._team_rows[0]["players"] as Label).text)
	var wide := hud.match_card.size.x
	# the goal's moment comes: nothing in the feed changes
	var told := [0]
	Feed.changed.connect(func(_s: PackedStringArray) -> void: told[0] += 1)
	var came := await _until(func() -> bool: return hud._match_when.text == "1 – 0 · 23'", 3.0)
	_check(came and told[0] == 0 and Feed.now() - Feed.parse_time(T0) >= 20.0,
		"the goal's moment: the card says it by itself, not before its time (%s, %.2f s)" % [_line(hud), Feed.now() - Feed.parse_time(T0)])
	_check(hud._match_compact.text == "⚽ Live · %s 1 – 0 %s · 23'" % [WorldWords.name_in("Reds"), WorldWords.name_in("Blues")],
		"its one line for a phone (%s)" % hud._match_compact.text)
	# the app was away (a tab in the background, a phone in a pocket): the clock went on, with no frames for the timers
	Feed._server_unix += 42.0
	_check(await _until(func() -> bool: return hud._match_when.text == "1 – 0 · Half time", LiveScore.LOOK_S + 0.5),
		"back after a time away, the card catches up at once, though its next moment was 40 s off (%s)" % _line(hud))
	_at(61.0, live, [], next)
	await _frames(2)
	_check(_line(hud) == "LIVE NOW | 1 – 0 · Half time" and is_equal_approx(hud.match_card.size.x, wide),
		"half time; the card keeps its width (%s, %.1f and %.1f)" % [_line(hud), hud.match_card.size.x, wide])
	# over by its own moments, before the server has ended it; then with the server's numbers
	_at(121.0, live, [], next)
	await _frames(2)
	_check(_line(hud) == "FULL TIME | 1 – 1" and not hud._match_note.visible, "over: the result at once (%s)" % _line(hud))
	var done := _done(live, {"score": [1, 1], "draw": true, "best": "chloe", "rewards": {"ana": {"xp": 10, "coins": 20}}})
	_at(126.0, {}, [done], next)
	await _frames(2)
	_check(_line(hud) == "FULL TIME | 1 – 1" and hud._match_note.visible
		and hud._match_note.text == "You got 20 🪙 · Player of the match: " + WorldWords.name_in("Chloe"),
		"then what it brought me and the best player (%s, %s)" % [_line(hud), hud._match_note.text])
	Layout.force(true)
	await _frames(2)
	_check(hud._match_compact.visible and not hud._match_note.is_visible_in_tree()
		and hud._match_compact.text == "⚽ Full time · %s 1 – 1 %s · +20 🪙" % [WorldWords.name_in("Reds"), WorldWords.name_in("Blues")],
		"on a phone: one line (%s)" % hud._match_compact.text)
	Layout.force(false)
	# ten minutes after the end the card goes on by itself to the next match
	_at(120.0 + WorldHud.RESULT_S - 0.3, {}, [done], next)
	await _frames(2)
	_check(hud._match_head.text == "FULL TIME", "up to ten minutes after the end: the result")
	_check(await _until(func() -> bool: return hud._match_head.text == "NEXT MATCH", 3.0), "then the next match (%s)" % _line(hud))
	_check(hud._match_when.text == "Mon 19:30" and hud._match_note.visible
		and hud._match_note.text == "Last match: %s 1 – 1 %s" % [WorldWords.name_in("Reds"), WorldWords.name_in("Blues")],
		"with the last one's result under it (%s, %s)" % [_line(hud), hud._match_note.text])
	var practice := _done(done, {"id": "pr_1", "kind": "practice", "ends_at": "2030-01-12T10:20:00Z", "score": [5, 0], "rewards": {}})
	_at(3600.0, {}, [practice, done], next)
	await _frames(2)
	_check(hud._match_note.text.contains("1 – 1"), "the last match is the world's, not somebody's practice (%s)" % hud._match_note.text)
	_at(120.0 + WorldHud.LAST_S + 1.0, {}, [done], next)
	await _frames(2)
	_check(_line(hud) == "NEXT MATCH | Tomorrow 19:30" and not hud._match_note.visible, "a day later: only the next match (%s)" % _line(hud))
	# no match to come: the last one, while the world has something to do with it (its Watch button)
	_at(120.0 + WorldHud.LAST_S + 1.0, {}, [done])
	await _frames(2)
	_check(not hud.match_card.visible, "no match to come and nothing to watch: no card")
	var act := Button.new()
	hud.add_match_action(act)
	await _frames(2)
	_check(hud.match_card.visible and _line(hud) == "LAST MATCH | 1 – 1" and hud._match_foot.visible, "with something to watch: the last match (%s)" % _line(hud))
	act.visible = false
	await _frames(3)
	_check(not hud.match_card.visible and not hud._match_foot.visible, "and not without it")
	# a live match without its moments (nothing to count): where it is, as before
	var bare := live.duplicate(true)
	bare.erase("timeline")
	_at(10.0, bare)
	await _frames(2)
	_check(_line(hud) == "LIVE NOW | on the pitch", "a match without its moments: no score that nobody knows (%s)" % _line(hud))
	hud.queue_free()
	await _frames(2)


func _padel_card() -> void:
	var live := _padel()
	_at(6.0, live, [], {}, [], "padel")
	var hud := _hud()
	await _frames(2)
	_check(_line(hud) == "LIVE NOW | 0 – 0 · 0–0", "padel: the games and the points (%s)" % _line(hud))
	var wide := hud.match_card.size.x
	_check(await _until(func() -> bool: return hud._match_when.text == "0 – 0 · 15–0", 3.0), "the point counts once its rally is over (%s)" % _line(hud))
	for c: Array in [[14.6, "0 – 0 · Game"], [20.6, "6 – 6 · 7–5"]]:
		_at(c[0], live, [], {}, [], "padel")
		await _frames(2)
		_check(hud._match_when.text == c[1] and is_equal_approx(hud.match_card.size.x, wide),
			"%s; the card keeps its width (%s, %.1f and %.1f)" % [c[1], _line(hud), hud.match_card.size.x, wide])
	var done := _done(live, {"score": [1, 0], "sets": [[7, 6]], "winner": "a", "best": "ana", "rewards": {"ana": {"xp": 20, "coins": 45}}})
	_at(30.0, {}, [done], {}, [], "padel")
	await _frames(2)
	_check(_line(hud) == "MATCH OVER | 7 – 6" and hud._match_note.text == "You got 45 🪙 · Player of the match: you",
		"over: the games, not the sets won (%s, %s)" % [_line(hud), hud._match_note.text])
	hud.queue_free()
	await _frames(2)


# --- the match's panel ---------------------------------------------------------------------------------------------

func _open_match(hud: WorldHud) -> MatchSheet:
	hud.open_panel("match")
	await _frames(3)
	return hud._panel as MatchSheet


func _text_of(panel: MatchSheet, what: String) -> String:
	var l := panel.find_child(what, true, false) as Label
	return l.text if l != null else "-"


func _titles(panel: MatchSheet) -> String:
	return "%s | %s | %s" % [panel.title, panel.subtitle, panel._score.text if is_instance_valid(panel._score) else "-"]


func _sheet() -> void:
	var live := _soccer()
	var next := {"id": "wk_1", "kind": "weekly", "sport": "soccer", "state": "scheduled", "at": "2030-01-14T19:30:00Z",
		"home": live["home"], "away": live["away"]}
	var done := _done(live, {"score": [1, 1], "draw": true, "best": "chloe", "rewards": {"ana": {"xp": 10, "coins": 20}}})
	var practice := _done(done, {"id": "pr_1", "kind": "practice", "ends_at": "2030-01-12T10:20:00Z", "score": [5, 0], "rewards": {}})
	_at(3600.0, {}, [practice, done], next)
	var hud := _hud()
	await _frames(2)
	var panel := await _open_match(hud)
	_check(panel != null and _titles(panel) == "⚽  The next match | Mon 19:30 | v", "the panel before a match: when it is (%s)" % _titles(panel))
	_check(_text_of(panel, "Last") == "%s 1 – 1 %s · best player: %s" % [WorldWords.name_in("Reds"), WorldWords.name_in("Blues"), WorldWords.name_in("Chloe")],
		"with the last match: the world's, not a practice (%s)" % _text_of(panel, "Last"))
	var you := panel.find_child("You", true, false)
	_check(you != null and (you.find_children("*", "Label", true, false).back() as Label).text.ends_with("(you)"), "my own line says you")
	# a match begins: the same panel, built again by the feed; then its moments come by themselves
	_at(19.4, live, [], next)
	await _frames(3)
	_check(_titles(panel) == "⚽  The match is on | 🔴 Live now · 22' | 0 – 0", "while it is on: the score so far and the minute (%s)" % _titles(panel))
	var teams := panel.find_child("Teams", true, false)
	_check(await _until(func() -> bool: return panel._score.text == "1 – 0" and panel.subtitle.ends_with("23'"), 3.0)
		and is_instance_valid(teams) and teams.is_inside_tree(),
		"the goal's moment: the score changes and the panel stays as it is (%s)" % _titles(panel))
	_at(121.0, live, [], next)
	await _frames(3)
	_check(_titles(panel).begins_with("⚽  Full time |") and panel._score.text == "1 – 1", "over: the result (%s)" % _titles(panel))
	_at(126.0, {}, [done], next)
	await _frames(3)
	_check(_text_of(panel, "Got") == "You got 20 🪙 · Player of the match: " + WorldWords.name_in("Chloe"),
		"and what it brought me (%s)" % _text_of(panel, "Got"))
	_at(120.0 + WorldHud.LAST_S + 1.0, {}, [done])
	await _frames(3)
	_check(_titles(panel) == "⚽  The last match | Sat 10:00 | 1 – 1" and panel.find_child("Watch", true, false) != null,
		"none to come: the last match, to watch again (%s)" % _titles(panel))
	_at(0.0, {}, [])
	await _frames(3)
	_check(panel.title == "⚽  The next match" and panel.body.get_child_count() == 1, "no match at all: it says so (%s)" % _titles(panel))
	hud.queue_free()
	await _frames(2)


func _padel_sheet() -> void:
	var live := _padel()
	_at(6.6, live, [], {}, [], "padel")
	var hud := _hud()
	await _frames(2)
	var panel := await _open_match(hud)
	_check(_titles(panel) == "🎾  The match is on | 🔴 Live now · 15–0 | 0 – 0", "padel: the games and the points (%s)" % _titles(panel))
	_at(20.6, live, [], {}, [], "padel")
	await _frames(3)
	_check(_titles(panel) == "🎾  The match is on | 🔴 Live now · 7–5 | 6 – 6", "in its tie-break (%s)" % _titles(panel))
	var done := _done(live, {"score": [1, 0], "sets": [[7, 6]], "winner": "a", "best": "ana", "rewards": {"ana": {"xp": 20, "coins": 45}}})
	_at(30.0, {}, [done], {}, [], "padel")
	await _frames(3)
	_check(_titles(panel).begins_with("🎾  Match over |") and panel._score.text == "7 – 6"
		and _text_of(panel, "Got") == "You got 45 🪙 · Player of the match: you", "over: the set's games, and what it brought (%s)" % _titles(panel))
	hud.queue_free()
	await _frames(2)


## A practice match that the server refuses.
func _refused() -> void:
	const DAY := "You played your 10 practice matches today. Come back tomorrow."
	const ON := "A match is on now. Watch it, and try again after it."
	var office := Stub.new()
	add_child(office)
	office.start()
	_can = ["practice"]
	var live := _soccer()
	# a clear loss in which nobody of the team's people had a part in a goal: the server names no player of the match
	var lost := _done(live, {"id": "pr_1", "kind": "practice", "score": [0, 3], "rewards": {}})
	for sc: Array in [["a small phone (360 x 640)", Vector2i(360, 640), true], ["a phone (412 x 915)", Vector2i(412, 915), true],
			["a computer (1440 x 900)", Vector2i(1440, 900), false]]:
		var what: String = sc[0]
		office.reset()
		Layout.force(sc[2], false)
		var vp := SubViewport.new()
		vp.size = sc[1]
		add_child(vp)
		_at(130.0, {}, [lost])
		var hud := WorldHud.new()
		vp.add_child(hud)
		await _frames(3)
		var panel := await _open_match(hud)
		var button := func() -> Button: return panel.footer.find_child("Practice", true, false) as Button
		var why := func() -> Label: return panel.footer.find_child("Refused", true, false) as Label
		_check(panel._score.text == "0 – 3" and _text_of(panel, "Got") == "-" and not hud._match_note.visible,
			"%s: no player of the match: nobody is named (%s, %s)" % [what, _text_of(panel, "Got"), hud._match_note.text])
		_check(button.call() != null and button.call().theme_type_variation == "Mint" and why.call() == null, "%s: the practice is the loud button" % what)
		var asked := 0
		for words: String in [DAY, ON]:
			office.answer = {"ok": false, "error": {"code": "rate_limited" if words == DAY else "invalid", "message": words}}
			office.hold = true
			button.call().pressed.emit()
			asked += 1
			var went := await _until(func() -> bool: return office.asked.size() == asked, 5.0)
			_check(went and button.call().disabled and why.call() == null, "%s: while it is asked no old answer stands there" % what)
			office.hold = false
			_check(await _until(func() -> bool: return why.call() != null, 5.0) and why.call().text == words, "%s: the panel says why (%s)"
				% [what, why.call().text if why.call() != null else "nothing"])
			await _frames(4)
			if why.call() == null:
				break
			var line: Rect2 = why.call().get_global_rect()
			var under: Rect2 = button.call().get_global_rect()
			var seen := Rect2(Vector2.ZERO, Vector2(sc[1])).intersection(panel.frame.get_global_rect())
			_check(seen.encloses(line) and seen.encloses(under) and line.end.y <= under.position.y and under.position.y - line.end.y < 20.0,
				"%s: right over the button, inside the panel and the screen (%s, %s in %s)" % [what, line, under, seen])
			_check(why.call().get_line_count() * why.call().get_line_height() <= line.size.y + 1.0, "%s: all of its lines" % what)
			_check(button.call().theme_type_variation == "" and not button.call().disabled, "%s: and the button is a quiet one, to ask again" % what)
			_check(hud.toasts.get_child_count() == 0, "%s: no toast, which the panel would cover" % what)
		# the match that is on: it can be watched, and after it one can ask again
		_at(20.0, live, [lost])
		await _frames(3)
		_check(why.call() == null and button.call() == null and panel.footer.find_child("Watch", true, false) != null, "%s: a match is on: the line goes" % what)
		_at(130.0, {}, [lost])
		await _frames(3)
		_check(why.call() == null and button.call() != null and button.call().theme_type_variation == "Mint", "%s: after it the loud button again" % what)
		hud.queue_free()
		vp.queue_free()
		await _frames(2)
	_can = []
	Layout.force(false)
	office.stop()
	office.queue_free()
	await _frames(2)


## "Play again" on the full-time card of a practice match (SoccerWatch calls MatchSheet.play_again as it closes).
func _play_again() -> void:
	var office := Stub.new()
	add_child(office)
	office.start()
	_can = ["practice"]
	var was := _soccer()
	was["kind"] = "practice"
	was["away"] = _side("bots", "Bots", ["bot:gizmo", "bot:rex"])
	was["away"]["bots_only"] = true
	for p: Dictionary in was["away"]["players"]:
		p["level"] = "hard"
	_check(MatchSheet.level_of(was) == "hard" and MatchSheet.level_of(_soccer()) == "normal" and MatchSheet.level_of({}) == "normal",
		"the level of the last practice's bots, or the usual one (%s)" % MatchSheet.level_of(was))
	# its clock is over, and the server has not ended it yet
	_at(121.0, was)
	var hud := _hud()
	var opened := []
	hud.soccer_requested.connect(func(o: Dictionary) -> void: opened.append(o))
	await _frames(2)
	MatchSheet.play_again(hud, MatchSheet.level_of(was))
	await _frames(20)
	var panel := hud._panel as MatchSheet
	var button := func() -> Button: return panel.footer.find_child("Practice", true, false) as Button
	_check(panel != null and button.call() != null and button.call().disabled and button.call().text == "Getting the teams ready…" and office.asked.is_empty(),
		"play again: the panel waits for the server to end the last match (%d asked)" % office.asked.size())
	_at(126.0, {}, [_done(was, {"score": [1, 1], "draw": true, "rewards": {}})])
	_check(await _until(func() -> bool: return office.asked.size() == 1, 5.0) and office.asked[0]["type"] == "practice" and office.asked[0]["level"] == "hard",
		"and then asks for one at the same level (%s)" % [office.asked])
	var now := _soccer()
	now["id"] = "pr_2"
	_at(1.0, now)
	await _frames(3)
	_check(opened == [{"id": "pr_2", "live": true}], "the new match opens as it starts (%s)" % [opened])
	# somebody else's match is on by then: nothing is asked, and the panel offers that one
	office.reset()
	MatchSheet.play_again(hud, "hard")
	await _frames(20)
	panel = hud._panel as MatchSheet
	_check(panel != null and office.asked.is_empty() and panel.footer.find_child("Watch", true, false) != null and opened.size() == 1,
		"another match is on: the panel offers it, and nothing is asked")
	hud.queue_free()
	_can = []
	office.stop()
	office.queue_free()
	await _frames(2)


# --- names and news ----------------------------------------------------------------------------------------------------

func _names() -> void:
	_at(0.0, _soccer())
	_check(Words.name_of("bot:nugget") == "Nugget" and Words.name_of("ana") == "Ana" and Words.name_of("bot:other") == "bot:other",
		"a bot by its own name (%s)" % Words.name_of("bot:nugget"))


func _news() -> void:
	var title := "%s beat %s 3–2. Player of the match: %s" % [WorldWords.name_in("Reds"), WorldWords.name_in("Blues"), WorldWords.name_in("Ana")]
	_at(0.0, {}, [], {}, [{"id": "match:m1", "at": "2030-01-12T09:00:00Z", "kind": "match", "title": title},
		{"id": "n1", "at": "2030-01-12T09:30:00Z", "kind": "new", "title": "A new pitch"}])
	AppSettings.set_value("hud", "news_seen", "")
	_check(NewsPanel.unseen() == 2, "the menu counts the match with the news (%d)" % NewsPanel.unseen())
	var panel := NewsPanel.new()
	add_child(panel)
	await _frames(1)
	var said := panel.body.find_children("*", "Label", true, false).map(func(l: Label) -> String: return l.text)
	_check(said.find("MATCHES") == 0 and said.find("MATCHES") < said.find("NEW") and said.has(title), "What's new: the matches first (%s)" % [said])
	_check(NewsPanel.unseen() == 0, "seen once it was open")
	panel.queue_free()
	AppSettings.set_value("hud", "news_seen", "")
	await _frames(1)
