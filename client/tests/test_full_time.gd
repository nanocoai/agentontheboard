extends Node
## Checks what a club shows and says from the final whistle on:
## - by the clock, with no news from the feed (the server turns a match done 2 to 7 s after its end), the match card, its
##   Watch button and the first step stop saying that a match is on in one frame, so does the match's panel with its
##   button, and the stadium's score is no longer red. Before, the card said "Full time" over "Watch live" until the
##   server's news;
## - the same on the padel club's card;
## - the watch: no LIVE beside "Full time", in no frame; its controls say "Full time" at 90', "Recorded" while the picture
##   is before its end (a watch that is behind or paused, or watches again), and offer no way "live" once nothing is;
## - a match opened after its final whistle, while the feed still has it as live, is the last match: from its line-ups.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_full_time.tscn      (TEST_VERBOSE=1 prints every check)

const T0 := "2030-01-12T10:00:00Z"    ## the made-up matches' start
const DEMO := "res://demo/soccer.json"
const WATCH := {"soccer": ["🔴  Watch live", "▶  Watch the last match"], "padel": ["🔴  Watch live", "▶  Watch the best points"]}

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"


func _ready() -> void:
	get_tree().create_timer(240.0).timeout.connect(func() -> void:
		print("FAIL: test_full_time timed out")
		AppQuit.quit(get_tree(), 1))
	await _the_card("soccer", _soccer(), 120.0)
	await _the_card("padel", _padel(), 12.0)
	await _the_watch()
	Layout.force(false)
	print("test_full_time: %d checks, %d failed" % [_checks, _failed])
	AppQuit.quit(get_tree(), 1 if _failed else 0)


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
	return {"team": team, "name": name, "colour": "#d64541" if team == "a" else "#2e6fd8", "bench": [],
		"players": ids.map(func(id: String) -> Dictionary: return {"id": id, "role": "mid"})}


static func _match(sport: String, timeline: Array, seconds: float) -> Dictionary:
	return {"id": "m_" + sport, "kind": "now", "sport": sport, "state": "live", "at": T0, "duration": seconds,
		"ends_at": Time.get_datetime_string_from_unix_time(int(Feed.parse_time(T0) + ceilf(seconds))) + "Z",
		"home": _side("a", "Reds", ["ana", "ben"]), "away": _side("b", "Blues", ["chloe", "dev"]), "timeline": timeline}


static func _soccer() -> Dictionary:
	return _match("soccer", [
		{"t": 0, "minute": 0, "kind": "kickoff", "side": "home", "by": "ana", "to": "ben", "at": [0.5, 0.5], "end": [0.4, 0.4]},
		{"t": 20, "minute": 23, "kind": "goal", "side": "home", "by": "ana", "at": [1, 0.5], "score": [1, 0]},
		{"t": 60, "minute": 45, "kind": "half_time", "score": [1, 0]},
		{"t": 64, "minute": 45, "kind": "kickoff", "side": "away", "by": "chloe", "to": "dev", "at": [0.5, 0.5], "end": [0.6, 0.5]},
		{"t": 120, "minute": 90, "kind": "end", "score": [1, 0]}], 120.0)


static func _padel() -> Dictionary:
	var score := func(sets: Array, games: Array, points: Array) -> Dictionary: return {"sets": sets, "games": games, "points": points}
	return _match("padel", [
		{"t": 0, "d": 2, "kind": "start", "score": score.call([0, 0], [5, 4], [0, 0])},
		{"t": 2, "d": 4, "kind": "point", "set": 1, "game": 10, "side": "home", "how": "winner", "by": "ana", "shots": 6, "score": score.call([0, 0], [5, 4], [4, 1])},
		{"t": 6, "d": 2, "kind": "game", "set": 1, "game": 10, "side": "home", "score": score.call([0, 0], [6, 4], [0, 0])},
		{"t": 8, "d": 4, "kind": "set", "set": 1, "side": "home", "score": score.call([1, 0], [6, 4], [0, 0])},
		{"t": 12, "d": 0, "kind": "end", "side": "home", "score": score.call([1, 0], [0, 0], [0, 0])}], 12.0)


## A club's feed with these matches, `t` seconds after T0. Ana, the viewer, is new here and may play a practice match.
func _at(t: float, sport: String, live: Dictionary, played: Array = []) -> void:
	var world := {"sport": sport, "teams": [], "bots": [], "played": played}
	if not live.is_empty():
		world["live"] = live
	var now := Feed.parse_time(T0) + t
	Feed.apply_snapshot({"spec": "agent-office-feed/0.1", "generated_at": Time.get_datetime_string_from_unix_time(int(floorf(now))) + "Z",
		"cursor": "1.1", "viewer": {"person": "ana", "roles": ["member"], "can": ["practice", "hello"]},
		"office": {"id": "club", "name": "Sample Club", "timezone": "UTC", "utc_offset_minutes": 0.0, "world": {"theme": sport, "activity": false}, "layout": {}},
		"people": ["Ana", "Ben", "Chloe", "Dev"].map(func(n: String) -> Dictionary: return {"id": n.to_lower(), "kind": "human",
			"name": n + " Example", "shown": true, "new_until": "2030-02-01T10:00:00Z" if n == "Ana" else "2030-01-01T10:00:00Z"}),
		"presence": {}, "events": [], "waits": [], "scores": {}, "matches": {"world": world}, "whats_new": []})
	Feed._server_unix = now   # the fraction of a second too
	Feed.changed.emit(PackedStringArray(["matches"]))


static func _done(live: Dictionary, over: Dictionary) -> Dictionary:
	var m := live.duplicate(true)
	m["state"] = "done"
	m.merge(over, true)
	return m


# --- the match card, its button, the panel and the first step ---------------------------------------------------------

func _the_card(sport: String, live: Dictionary, end: float) -> void:
	_at(end - 1.2, sport, live)
	var hud := WorldHud.new()
	add_child(hud)
	var b: Button = SoccerWatchButton.install(hud)
	if sport == "padel":
		b.free()   # (the HUD made here has no world to dress it)
		hud._match_actions.clear()
		b = PadelWatchButton.new()
		hud.add_match_action(b)
	await _frames(3)
	hud.open_panel("match")
	await _frames(3)
	var panel := hud._panel as MatchSheet
	var asked: Array = []
	hud.soccer_requested.connect(func(o: Dictionary) -> void: asked.append(o["live"]))
	# all that says whether a match is on, in each frame from a second before the end to a second after it
	var says := func() -> Array:
		var watch := panel.find_child("Watch", true, false) as Button
		return [hud._match_head.text, b.text, panel.title.get_slice("  ", 1), watch.text if watch != null else "-",
			String(hud.first.steps.back()["text"]) if not hud.first.steps.is_empty() else ""]
	var on := ["LIVE NOW", WATCH[sport][0], "The match is on", WATCH[sport][0], "Watch the match" if sport == "soccer" else ""]
	var over := [hud.sport_word("over").to_upper(), WATCH[sport][1], hud.sport_word("over"), WATCH[sport][1],
		"Play a practice match" if sport == "soccer" else ""]
	_check(says.call() == on and bool(WorldFeed.scoreboard()["live"]), "%s: while the match is on (%s)" % [sport, says.call()])
	var seen: Array = []
	await _until(func() -> bool:
		if seen.is_empty() or seen.back() != says.call():
			seen.append(says.call())
		return says.call() == over, 4.0)
	# (the card and the panel each have a timer of their own: a frame can lie between the two)
	var as_one := func(s: Array) -> bool:
		return [s[0], s[1], s[4]] in [[on[0], on[1], on[4]], [over[0], over[1], over[4]]] and [s[2], s[3]] in [[on[2], on[3]], [over[2], over[3]]]
	_check(seen[0] == on and seen.back() == over and seen.size() <= 3 and seen.all(as_one),
		"%s: at the final whistle the card, its button and the first step change in one frame, and the panel with its button, with no news from the feed (%s)" % [sport, seen])
	_check(not bool(WorldFeed.scoreboard()["live"]), "%s: and the stadium's score is no longer a live one" % sport)
	if sport == "soccer":
		b.pressed.emit()
		(panel.find_child("Watch", true, false) as Button).pressed.emit()
		_check(asked == [false, false], "soccer: a press now asks for the match that is over (%s)" % [asked])
	# the server's news some seconds later changes none of these
	_at(end + 5.0, sport, {}, [_done(live, {"score": [1, 0], "winner": "a"})])
	await _frames(3)
	_check(says.call() == over, "%s: the same when the server has it done (%s)" % [sport, says.call()])
	if sport == "soccer":
		_at(30.0, sport, live)
		await _frames(3)
		b.pressed.emit()
		(panel.find_child("Watch", true, false) as Button).pressed.emit()
		_check(says.call() == on and asked.slice(2) == [true, true], "soccer: the next match is on: both ask for the live one (%s, %s)" % [says.call(), asked])
	hud.queue_free()
	await _frames(2)


# --- the watch ---------------------------------------------------------------------------------------------------------

## The demo club with a live match of its own people that started `t` seconds ago, and its match's end.
func _live_club(id: String, size := 5) -> float:
	Feed.load_file(DEMO)
	var m := SoccerWatch.stand_in_match({"size": size, "seed": 7, "live": true, "at": 0.0})
	m["id"] = id
	Feed.apply_update({"replace": {"matches": {"world": {"live": m, "played": []}}}})
	return float(m["duration"])


## The server's clock at `t` seconds after the live match's start.
func _clock(t: float) -> void:
	Feed._server_unix += Feed.parse_time(String(WorldFeed.live_match()["at"])) + t - Feed.now()


func _watching(id: String) -> SoccerWatch:
	var w := SoccerWatch.new()
	add_child(w)
	w.open({"id": id, "defer": false})
	w.hud.record = true
	await _until(func() -> bool: return not w.warming(), 20.0)
	await _frames(2)
	return w


## The words the watch's controls have where LIVE stands, and whether its corner says LIVE.
func _live_words(w: SoccerWatch) -> Array:
	var at := w.hud._px(w.hud._places()["live"])
	var out := ["", false]
	for d: Array in w.hud.drawn:
		var mid := (d[1] as Rect2).get_center()
		if at.has_point(mid):
			out[0] = d[0]
			if not at.encloses(d[1]):
				_check(false, "\"%s\" in its place among the controls (%s in %s)" % [d[0], d[1], at])
		elif d[0] == "LIVE":
			out[1] = true
	return out


func _has(w: SoccerWatch, id: String) -> bool:
	return w.hud._buttons.any(func(b: Dictionary) -> bool: return b["id"] == id)


func _the_watch() -> void:
	for phone: bool in [false, true]:
		Layout.force(phone)
		var on := "on a phone" if phone else "on a computer"
		var end := _live_club("m_watch")
		_clock(end - 3.0)
		var w := await _watching("m_watch")
		if phone:
			w.hud.set_anchors_preset(Control.PRESET_TOP_LEFT)
			w.hud.size = Vector2(412, 915)
		await _frames(2)
		_check(w.live and w.at_live() and _live_words(w) == ["LIVE", true], "%s, in the match's last seconds: LIVE (%s)" % [on, _live_words(w)])
		# through the whistle
		var wrong := []
		_clock(end - 0.15)
		var whistle := await _until(func() -> bool:
			var ends := w.tl.phase_at(w.t) == "end"
			var says := _live_words(w)
			if w.hud.drawn.any(func(d: Array) -> bool: return d[0] == "Full time") and (says[1] or says[0] == "LIVE"):
				wrong.append(says)
			return ends and w.t > end + 0.2, 5.0)
		_check(whistle and wrong.is_empty(), "%s, the final whistle: no frame with LIVE and \"Full time\" (%s)" % [on, wrong])
		_check(_live_words(w) == ["Full time", false] and not _has(w, "live"), "%s: then the controls say so too (%s)" % [on, _live_words(w)])
		_clock(end + 4.0)
		await _frames(3)
		_check(w.card() == "end" and _live_words(w) == ["Full time", false], "%s, with the full-time card too (%s)" % [on, _live_words(w)])
		# watched again: not live
		w.watch_again()
		await _frames(3)
		_check(w.card() == "lineups" and _live_words(w) == ["Recorded", false] and not _has(w, "live"),
			"%s, watched again: recorded, with no way back to live (%s)" % [on, _live_words(w)])
		w.queue_free()
		await _frames(2)
	Layout.force(false)
	# one that is behind at the whistle
	var end := _live_club("m_behind")
	_clock(end - 10.0)
	var w := await _watching("m_behind")
	w.seek(end - 20.0)
	await _frames(3)
	_check(_live_words(w)[0] == "Go live" and _has(w, "live"), "a watch that is behind can go live while the match is on (%s)" % [_live_words(w)])
	_clock(end + 1.0)
	await _frames(3)
	_check(w.tl.phase_at(w.t) != "end" and _live_words(w) == ["Recorded", false] and not _has(w, "live"),
		"the whistle goes while it is behind: recorded, and nothing to go live to (%s, at %.1f of %.1f)" % [_live_words(w), w.t, end])
	var key := InputEventKey.new()
	key.keycode = KEY_L
	key.pressed = true
	var at := w.t
	w._input(key)
	_check(absf(w.t - at) < 0.5, "nor with the key L (%.1f, was %.1f)" % [w.t, at])
	_clock(end + 12.0)
	await _frames(3)
	_check(w.at_end() and _live_words(w) == ["Full time", false], "and its own end: full time (%s)" % [_live_words(w)])
	w.seek(end - 6.0)
	w.toggle_pause()
	await _frames(3)
	_check(_live_words(w) == ["Recorded", false], "paused before the end: recorded (%s)" % [_live_words(w)])
	w.queue_free()
	await _frames(2)
	# opened after the whistle, before the server has the match done
	end = _live_club("m_late")
	_clock(end + 2.0)
	w = await _watching("m_late")
	_check(not w.live and w.card() == "lineups" and _live_words(w) == ["Recorded", false],
		"opened after the whistle: the last match, from its line-ups (%s, %s)" % [w.card(), _live_words(w)])
	var best := SoccerStandIn.best_of(WorldFeed.live_match())
	Feed.apply_update({"replace": {"matches": {"world": {"played": [_done(WorldFeed.live_match(), {"best": best})]}}}})
	await _frames(2)
	_check(not best.is_empty() and w.tl.best == best, "it still hears who the player of the match was (%s, %s)" % [w.tl.best, best])
	w.queue_free()
	await _frames(2)
	_the_board()


## The stadium's scoreboard under a watch: red while its picture is live, no more from the whistle's frame on.
func _the_board() -> void:
	var end := _live_club("m_board")
	_clock(end - 5.0)
	var w := SoccerWatch.new()
	add_child(w)
	w.open({"id": "m_board", "defer": false})
	var club := Board.new()
	add_child(club)
	w.club = club
	for c: Array in [[end - 0.3, true], [end - 0.01, true], [end + 0.01, false], [end + 30.0, false]]:
		w.t = c[0]
		w._show_board()
		_check(not club.shown.is_empty() and bool(club.shown.back()["live"]) == c[1] and String(club.shown.back()["clock"]).is_empty() != c[1],
			"the board under the watch %.2f s from the end: %s (%s)" % [c[0] - end, "live" if c[1] else "over", club.shown])
	_check(club.shown.size() == 2, "it hears nothing new after the end (%d)" % club.shown.size())
	w.club = null
	w.queue_free()
	club.queue_free()


## A club's scoreboard.
class Board extends Node3D:
	var shown: Array = []

	func show_on_board(sb: Dictionary) -> void:
		shown.append(sb)
