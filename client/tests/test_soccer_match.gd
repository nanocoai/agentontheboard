extends Node
## Checks the soccer match: the timeline as the contract sends it (SoccerTimeline), the stand-in match maker, and the
## plan the match is drawn from (SoccerPlan). Matches at 5, 7 and 11 a side keep the timeline's score, meet every key
## moment (the ball at the player's feet at its place and time, in the goal at the goal's time, at the keeper at a
## save), move smoothly (no jumps, believable speeds), and show the same picture at any time however they got there.
## A match the server's engine played (soccer_engine_match.json: server/src/matches/soccer.ts, engine 1, with its short
## restarts and passes cut out on their way) plays the same way.
## Then the watch screen (SoccerWatch) on the demo office, at 5, 7 and 11 a side and on the engine's match: the
## players in the shop's match kit (their side's shirt and number, the keepers' own colours) with the
## sport clips, a seek shows the plan's picture at once (forward, back, again), the score shown is the timeline's at
## the clock (a moment counts at its time, never earlier, and a goal's replay does not change it), a goal cheers and
## gets its slow replay before the restart, the cards come at their times, and a live match never shows the future.
## A live clock that steps back fires no moment twice; the player of the match is the server's only; the players'
## tags read on a phone; a tap through the input system acts once (a touch and its emulated click); the HUD keeps
## inside a phone's or an iPad's safe area, and where it always stood on a screen without one; the score sign names
## the teams ("REDS", a longer name in short) and fits an upright phone; a match gone from the feed is said plainly;
## leaving the office closes the watch.
## After an import:
##   Godot --headless --path client res://tests/test_soccer_match.tscn [-- --verbose]

const PackIndex := preload("res://app/office/pack_index.gd")


## The engine's errors while it is on (not the scripts'): what the renderer says.
class EngineErrors:
	extends Logger
	var _m := Mutex.new()
	var _seen := PackedStringArray()

	func _log_error(function: String, _file: String, _line: int, code: String, rationale: String, _editor_notify: bool,
			error_type: int, _script_backtraces: Array[ScriptBacktrace]) -> void:
		if error_type != ERROR_TYPE_ERROR:
			return
		_m.lock()
		_seen.append("%s (%s)" % [rationale if not rationale.is_empty() else code, function])
		_m.unlock()

	func _log_message(_message: String, _error: bool) -> void:
		pass

	func seen() -> PackedStringArray:
		_m.lock()
		var out := _seen.duplicate()
		_m.unlock()
		return out


var checks := 0
var failed := 0
var verbose := false

const PEOPLE := ["ana", "ben", "cy", "dee", "eli", "fay", "gus", "hal", "ivy", "jo", "kit", "lu", "max", "ned"]
## Where the HUD's parts stand on a screen without a safe area, in its pixels (the 5-a-side match, seed 7, at play
## and on its cards): where they stood before the HUD kept to a safe area (_safe_area); the end card beside who comes
## together then (test_soccer_joy). The score and the lines over the controls are text: their height and their place
## across (the score's left edge, a line's middle) only.
const PLACES := {
	Vector2i(1600, 900): {
		"the score": Rect2(147.500, 22.500, 278.438, 92.812),
		"the controls' bar": Rect2(0.000, 835.312, 1600.000, 64.688),
		"the time bar": Rect2(335.938, 852.188, 787.500, 30.938),
		"a line over the controls (1)": Rect2(655.156, 712.969, 289.688, 47.812),
		"a line over the controls (2)": Rect2(733.906, 769.219, 132.188, 47.812),
		"the pause button": Rect2(147.500, 847.969, 78.750, 39.375),
		"the next button": Rect2(237.500, 847.969, 84.375, 39.375),
		"the seek button": Rect2(327.500, 843.750, 804.375, 47.812),
		"the close button": Rect2(1334.375, 847.969, 118.125, 39.375),
		"the lineups card": Rect2(335.938, 239.062, 928.125, 365.625),
		"the half card": Rect2(364.062, 232.031, 871.875, 351.562),
		"the end card": Rect2(885.625, 168.75, 675.0, 478.125),
	},
	Vector2i(844, 390): {
		"the score": Rect2(139.250, 9.750, 120.656, 40.219),
		"the controls' bar": Rect2(0.000, 361.969, 844.000, 28.031),
		"the time bar": Rect2(220.906, 369.281, 341.250, 13.406),
		"a line over the controls (1)": Rect2(359.234, 308.953, 125.531, 20.719),
		"a line over the controls (2)": Rect2(393.359, 333.328, 57.281, 20.719),
		"the pause button": Rect2(139.250, 367.453, 34.125, 17.062),
		"the next button": Rect2(178.250, 367.453, 36.562, 17.062),
		"the seek button": Rect2(217.250, 365.625, 348.562, 20.719),
		"the close button": Rect2(653.562, 367.453, 51.188, 17.062),
		"the lineups card": Rect2(220.906, 103.594, 402.188, 158.438),
		"the half card": Rect2(233.094, 100.547, 377.812, 152.344),
		"the end card": Rect2(534.438, 73.125, 292.5, 207.188),
	},
	Vector2i(412, 915): {
		"the score": Rect2(9.694, 9.694, 119.965, 39.988),
		"the controls' bar": Rect2(0.000, 864.106, 412.000, 50.894),
		"the time bar": Rect2(13.329, 871.376, 385.341, 13.329),
		"a line over the controls (1)": Rect2(143.594, 811.394, 124.812, 20.600),
		"a line over the controls (2)": Rect2(177.524, 835.629, 56.953, 20.600),
		"the pause button": Rect2(9.694, 891.977, 33.929, 16.965),
		"the next button": Rect2(48.471, 891.977, 36.353, 16.965),
		"the seek button": Rect2(9.694, 867.741, 392.612, 20.600),
		"the close button": Rect2(351.412, 891.977, 50.894, 16.965),
		"the lineups card": Rect2(6.059, 355.106, 399.882, 157.529),
		"the half card": Rect2(18.176, 352.076, 375.647, 151.471),
		"the end card": Rect2(18.176, 643.565, 375.647, 206.0),
	},
}


func _ready() -> void:
	verbose = OS.get_cmdline_user_args().has("--verbose")
	_contract_example()
	_score_sign()
	for size in [5, 7, 11]:
		for seed in [1, 2, 3, 42, 977]:
			_match(size, seed)
	_seek()
	_small_world()
	var engine := _engine_match()
	_ok(Feed.load_file("res://demo/feed.json") == OK, "the demo feed loads")
	for size in [5, 7, 11]:
		_watch({"size": size, "seed": 7}, "%d a side:" % size)
	_watch({"match": engine}, "the engine's match:")
	_no_athletes()
	_goal_word(engine)
	_live()
	_step_back()
	await _bar_tells_nothing()
	_result(engine)
	_club()
	_button(engine)
	_tags()
	_replay_names()
	for n: String in ["sc_kick", "sc_whistle", "sc_whistle3", "sc_cheer"]:
		_ok(ResourceLoader.exists("res://app/sound/wav/%s.wav" % n), "the match's sound %s is there" % n)
	_loud()
	await _closes_clean()
	await _taps()
	await _safe_area()
	await _gone()
	await _leave()
	print("test_soccer_match: %d checks, %d failed" % [checks, failed])
	get_tree().quit(1 if failed > 0 else 0)


## The contract's own example (spec/docs/matches.md): read as sent, and met by the plan.
func _contract_example() -> void:
	var d := {
		"id": "m1", "kind": "weekly", "sport": "soccer", "state": "done", "at": "2030-01-12T10:00:00Z", "duration": 12.0,
		"engine": 1, "seed": 9, "format": {"team_size": 5}, "score": [1, 0], "winner": "a", "best": "bot:nova",
		"home": {"team": "a", "name": "Reds", "colour": "#e5484d", "players": [
			{"id": "bot:pixel", "bot": true, "name": "Pixel", "cast": "default:bot-sky", "role": "gk", "spot": [0.04, 0.5]},
			{"id": "dana", "role": "def", "spot": [0.17, 0.3]}, {"id": "alice", "role": "mid", "spot": [0.3, 0.5]},
			{"id": "bot:nova", "bot": true, "name": "Nova", "role": "mid", "spot": [0.29, 0.7]},
			{"id": "bob", "role": "fwd", "spot": [0.4, 0.5]}]},
		"away": {"team": "b", "name": "Blues", "colour": "#3e7bfa", "players": [
			{"id": "bot:bolt", "bot": true, "name": "Bolt", "role": "gk", "spot": [0.04, 0.5]},
			{"id": "carol", "role": "def", "spot": [0.17, 0.3]}, {"id": "eli", "role": "def", "spot": [0.17, 0.7]},
			{"id": "fay", "role": "mid", "spot": [0.29, 0.5]}, {"id": "bot:echo", "bot": true, "name": "Echo", "role": "fwd", "spot": [0.4, 0.5]}]},
		"timeline": [
			{"t": 0, "minute": 0, "kind": "kickoff", "side": "home", "by": "bob", "to": "alice", "at": [0.5, 0.5], "end": [0.42, 0.38]},
			{"t": 1.8, "minute": 0, "kind": "pass", "side": "home", "by": "alice", "to": "bot:nova", "at": [0.42, 0.38], "end": [0.61, 0.3]},
			{"t": 3.6, "minute": 1, "kind": "dribble", "side": "home", "by": "bot:nova", "past": "carol", "at": [0.61, 0.3], "end": [0.74, 0.36]},
			{"t": 5.9, "minute": 2, "kind": "shot", "side": "home", "by": "bot:nova", "at": [0.74, 0.36], "end": [1, 0.47], "result": "goal"},
			{"t": 6.9, "minute": 3, "kind": "goal", "side": "home", "by": "bot:nova", "assist": "alice", "at": [1, 0.47], "score": [1, 0]},
			{"t": 12.0, "minute": 90, "kind": "end", "score": [1, 0]}]}
	var people := {"alice": {"name": "Alice"}, "bob": {"name": "Bob"}}
	var tl := SoccerTimeline.from_dict(d, people)
	_eq([tl.teams[0].name, tl.teams[1].name, tl.size], ["Reds", "Blues", 5], "the sides and the format")
	_eq(tl.player("alice").name, "Alice", "people's names from the feed's people")
	_eq(tl.player("bot:nova").name, "Nova", "bots' names from the line-up")
	_eq(tl.teams[0].players[0].id, "bot:pixel", "the keeper first")
	_eq(tl.player("bot:pixel").number, 1, "the keeper wears 1")
	_eq(Array(tl.score_at(6.8)), [0, 0], "no goal before the goal's moment")
	_eq(Array(tl.score_at(6.9)), [1, 0], "the goal counts at its moment")
	_eq(tl.minute_at(3.6), 1, "the clock from the moments")
	_eq(tl.winner, 0, "the winner")
	_eq(tl.best, "bot:nova", "the server's player of the match")
	_eq(tl.stats_at(INF)[0].shots, 1, "a shot")
	_eq(tl.phase_at(12.5), "end", "the end")
	var plan := SoccerPlan.new()
	plan.build(tl)
	var res := _met(tl, plan)
	_ok(float(res.worst) < 0.06, "the contract's example: every moment met (worst %.2f m at %s)" % [res.worst, res.what])


## The score sign: a team's name of up to five letters stands there in full (the teams of a world that names none are
## Home and Away), a longer one by its words' first letters, or its first three. With the widest names it fits an
## upright phone 360 wide next to the clock and LIVE, and what the captions keep off (kept_clear) is as wide as the sign.
func _score_sign() -> void:
	for c: Array in [["Home", "HOME"], ["Away", "AWAY"], ["Reds", "REDS"], ["Blues", "BLUES"], [" Lions ", "LIONS"],
			["Millbrook", "MIL"], ["North End", "NE"], ["Team 1", "T1"], ["The  Old Boys", "TOB"]]:
		_eq(SoccerTimeline.sign_name(c[0]), c[1], "the score sign: %s" % c[0])
	var tl := SoccerTimeline.from_dict({"id": "m1", "home": {}, "away": {"name": "North End"}, "duration": 12.0,
		"timeline": [{"t": 0.0, "minute": 0, "kind": "kickoff", "side": "home"}]})
	_eq([tl.teams[0].short, tl.teams[1].short], ["HOME", "NE"], "the score sign: the match's teams")
	var w := SoccerWatch.new()
	w.tl = tl
	w.hud = SoccerHud.new()
	w.hud.watch = w
	_size(w.hud, Vector2(360, 800))
	var widths: Array[float] = []
	for n: String in ["AWAY", "BLUES", "WWWWW"]:
		tl.teams[1].short = n
		if n == "WWWWW":
			tl.teams[0].short = n
		var r: Rect2 = w.hud.kept_clear().score
		var sign_w := w.hud.sign_width() * w.hud.canvas_scale()
		widths.append(r.size.x)
		_ok(r.position.x >= 0.0 and r.end.x <= 360.0 and r.size.x >= sign_w - 0.01,
			"the score sign: %s on an upright phone 360 wide (%.0f wide, kept clear to %.0f)" % [n, sign_w, r.end.x])
	_ok(widths[0] < widths[1] and widths[1] < widths[2], "the score sign: the captions keep off all of a longer name (%s)" % [widths])
	w.hud.free()
	w.free()


func _match(size: int, seed: int) -> void:
	var d := SoccerStandIn.new().make({"people": PEOPLE.slice(0, mini(PEOPLE.size(), size * 2 - 1)), "size": size, "seed": seed, "at": 1893456000.0})
	var tl := SoccerTimeline.from_dict(d)
	var tag := "%d a side, seed %d" % [size, seed]
	_eq([tl.teams[0].players.size(), tl.teams[1].players.size()], [size, size], tag + ": full line-ups")
	_eq(Array(tl.final_score), d.score as Array, tag + ": the final score is the match's")
	var goals_ok := true
	for m in tl.moments:
		if m.kind == "goal":
			goals_ok = goals_ok and tl.score_at(m.t) == m.score and tl.score_at(m.t - 0.05) != m.score
	_ok(goals_ok, tag + ": the score changes at each goal's moment, to its score")
	var plan := SoccerPlan.new()
	plan.build(tl)
	var res := _met(tl, plan)
	_ok(float(res.worst) < 0.06, tag + ": every key moment met (worst %.2f m at %s)" % [res.worst, res.what])
	var sm := _smooth(plan)
	_ok(float(sm.speed) < 9.0, tag + ": players run at most 9 m/s (fastest %.1f at %s)" % [sm.speed, sm.speed_at])
	_ok(float(sm.ball) < 36.0, tag + ": the ball moves without jumps (fastest %.1f m/s at %s)" % [sm.ball, sm.ball_at])
	_ok(not bool(sm.nan), tag + ": no NaN")
	if verbose:
		print("  %s: %d moments, %d legs, %d acts, built in %d ms; goals %s; fast runs %d; worst moment %.2f (%s); fastest %.1f m/s (%s); ball %.1f (%s)" % [
			tag, tl.moments.size(), plan.legs.size(), plan.acts.size(), plan.build_ms, Array(tl.final_score), sm.fast,
			res.worst, res.what, sm.speed, sm.speed_at, sm.ball, sm.ball_at])


## How far the plan is from each key moment: the ball's place, and the player's feet by it.
func _met(tl: SoccerTimeline, plan: SoccerPlan) -> Dictionary:
	var worst := 0.0
	var what := "-"
	for m in tl.moments:
		var by := plan.index_of(m.by)
		var err := 0.0
		match m.kind:
			"kickoff", "pass", "dribble", "shot", "tackle":
				if m.at.x < 0.0 or by < 0:
					continue
				var a := plan.to_m(m.at)
				var b := plan.ball(m.t)
				# on the grass at the player's foot, in a keeper's hands, or at the head of a player who heads it
				var hands := plan.players[by].keeper and b.y > 0.5
				var head := m.kind == "shot" and plan.is_header(m.t, by)
				var up := absf(b.y - SoccerPlan.HEAD) if head else (0.0 if hands else maxf(0.0, b.y - SoccerPlan.BALL_R))
				err = Vector2(b.x, b.z).distance_to(a) + up
				var feet := plan.pos(by, m.t).distance_to(a)
				err = maxf(err, absf(feet - (SoccerPlan.HEAD_REACH if head else (0.3 if hands else SoccerPlan.REACH))))
			"goal":
				var b := plan.ball(m.t)
				var gx := signf(plan.to_m(m.at).x) * plan.L if m.at.x >= 0.0 else signf(b.x) * plan.L
				err = absf(b.x - gx) + maxf(0.0, absf(b.z) - plan.goal_w) + maxf(0.0, b.y - plan.goal_h)
			"save":
				var b := plan.ball(m.t)
				var k := plan.pos(by, m.t)
				err = maxf(0.0, Vector2(b.x, b.z).distance_to(k) - 1.3) + maxf(0.0, absf(b.z) - plan.goal_w)
		if err > worst:
			worst = err
			what = "%s %.1f" % [m.kind, m.t]
	return {"worst": worst, "what": what}


## The fastest a player and the ball move between frames (30 a second), in play.
func _smooth(plan: SoccerPlan) -> Dictionary:
	var dt := 1.0 / 30.0
	var fastest := 0.0
	var fastest_at := "-"
	var ball_fast := 0.0
	var ball_at := "-"
	var fast := 0
	var nan := false
	var t := plan.t0
	var last: Array[Vector2] = []
	for i in plan.players.size():
		last.append(plan.pos(i, t))
	var last_b := plan.ball(t)
	while t < plan.t1:
		t += dt
		for i in plan.players.size():
			var p := plan.pos(i, t)
			if not p.is_finite():
				nan = true
			var v := p.distance_to(last[i]) / dt
			if v > 9.5:
				fast += 1
			if v > fastest:
				fastest = v
				fastest_at = "%s %.2f" % [plan.players[i].id, t]
			last[i] = p
		var b := plan.ball(t)
		if not b.is_finite():
			nan = true
		var bv := b.distance_to(last_b) / dt
		# the ball may be put back on the spot while the picture is away (before a kickoff, at half time)
		var dead := plan.phase_kind(t) in ["half", "restart"]
		if not dead and bv > ball_fast:
			ball_fast = bv
			ball_at = "%.2f" % t
		last_b = b
	return {"speed": fastest, "speed_at": fastest_at, "ball": ball_fast, "ball_at": ball_at, "nan": nan, "fast": fast}


## Any time shows the same picture however it was reached, and the same match gives the same plan.
func _seek() -> void:
	var d := SoccerStandIn.new().make({"people": PEOPLE.slice(0, 6), "size": 5, "seed": 5})
	var tl := SoccerTimeline.from_dict(d)
	var a := SoccerPlan.new()
	a.build(tl)
	var b := SoccerPlan.new()
	b.build(SoccerTimeline.from_dict(d))
	var same := true
	for t: float in [-3.0, 0.0, 12.34, 77.7, 150.0, tl.duration + 5.0]:
		var p0 := a.pos(2, t)
		var b0 := a.ball(t)
		for k in 30:
			a.pos(k % a.players.size(), randf() * tl.duration)
			a.ball(randf() * tl.duration)
		same = same and a.pos(2, t) == p0 and a.ball(t) == b0 and b.pos(2, t) == p0 and b.ball(t) == b0
	_ok(same, "seeking: the same place at the same time, from any time before, and from a new plan")
	_eq(SoccerStandIn.new().make({"people": PEOPLE.slice(0, 6), "size": 5, "seed": 5}), d, "the stand-in: the same seed, the same match")


func _small_world() -> void:
	var d := SoccerStandIn.new().make({"people": ["ana", "ben", "cy"], "size": 5, "seed": 11})
	var tl := SoccerTimeline.from_dict(d)
	_eq([tl.teams[1].name, tl.teams[1].players.filter(func(p: SoccerTimeline.Player) -> bool: return p.bot).size()], ["Bots", 5], "a small world plays a team of bots")
	_eq(tl.teams[0].players.filter(func(p: SoccerTimeline.Player) -> bool: return not p.bot).size(), 3, "with all its people on one side")
	_ok(tl.teams[0].players[0].bot, "a bot keeps goal when the side has one")
	_ok(not tl.has_player("") and tl.best != "" and not tl.player(tl.best).bot, "the player of the match is a person")


## The server's engine's match: read, every key moment met, believable speeds, its score.
func _engine_match() -> Dictionary:
	var f := FileAccess.open("res://tests/soccer_engine_match.json", FileAccess.READ)
	_ok(f != null, "the engine's match is there")
	if f == null:
		return {}
	var d: Dictionary = JSON.parse_string(f.get_as_text())
	var tl := SoccerTimeline.from_dict(d)
	_eq(Array(tl.final_score), [int(d.score[0]), int(d.score[1])], "the engine's match: the score from its goals")
	var plan := SoccerPlan.new()
	plan.build(tl)
	var res := _met(tl, plan)
	_ok(float(res.worst) < 0.06, "the engine's match: every key moment met (worst %.2f m at %s)" % [res.worst, res.what])
	var sm := _smooth(plan)
	_ok(float(sm.speed) < 9.0, "the engine's match: players run at most 9 m/s (fastest %.1f at %s)" % [sm.speed, sm.speed_at])
	_ok(float(sm.ball) < 36.0, "the engine's match: the ball without jumps (fastest %.1f m/s at %s)" % [sm.ball, sm.ball_at])
	_ok(not bool(sm.nan), "the engine's match: no NaN")
	return d


## The watch screen on one match: built, seeked, played through, with its score, cheers, replay and cards.
## The controls on a wide window, a 4:3 one and an upright phone: the time bar at the window's bottom, inside it,
## and a click on its middle seeks to the middle of the time shown.
func _hud_layout(w: SoccerWatch, tag: String) -> void:
	var hud := w.hud
	var mid := lerpf(w.bar_from(), w.bar_to(), 0.5)
	for sz: Vector2 in [Vector2(1600, 900), Vector2(1024, 768), Vector2(412, 915)]:
		_size(hud, sz)
		hud.layout()
		var bar := hud.seek_bar_px()
		_ok(bar.position.x > 0.0 and bar.end.x < sz.x and bar.position.y > sz.y * 0.8 and bar.end.y < sz.y,
			"%s the time bar at the bottom of a %dx%d window (%s)" % [tag, sz.x, sz.y, bar])
		_ok(absf(hud.seek_time(bar.get_center()) - mid) < 0.05, "%s a click on its middle seeks to the middle (%dx%d)" % [tag, sz.x, sz.y])
		_eq(hud.seek_time(Vector2(sz.x * 0.5, sz.y * 0.3)), -1.0, "%s and a click elsewhere does not (%dx%d)" % [tag, sz.x, sz.y])
	hud.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	hud.layout()


## The HUD keeps inside the safe area (Layout.insets) on a notched phone held sideways, an Android phone with a camera
## cutout, a notched phone held upright and an iPad with its status bar and home bar: every part of it (the score,
## the lines over the controls, a card, the time bar and each button, where a touch finds it) at play, on the
## line-ups, at half time and at the end; the controls' dark bar still reaches the screen's bottom edge. On screens
## without one, every part stands where it always did (PLACES).
func _safe_area() -> void:
	var w := SoccerWatch.new()
	add_child(w)
	w.open({"size": 5, "seed": 7, "defer": false, "pause": true})
	var tl := w.tl
	var states := [["at play", tl.moments[0].t + 12.0], ["on the line-ups", tl.moments[0].t - 5.0],
		["at half time", tl.half_s + 3.0], ["at the end", tl.moments[tl.moments.size() - 1].t + 4.0]]
	# [what, size (points), safe area (left, top, right, bottom)]
	var screens := [["a notched phone held sideways", Vector2i(844, 390), Vector4(47, 0, 47, 21)],
		["an Android phone held sideways, with a camera cutout", Vector2i(800, 360), Vector4(30, 0, 0, 0)],
		["a notched phone held upright", Vector2i(390, 844), Vector4(0, 47, 0, 34)],
		["an iPad with its status bar and home bar", Vector2i(1024, 768), Vector4(0, 24, 0, 20)],
		["a desktop window", Vector2i(1600, 900), Vector4.ZERO],
		["a phone held sideways", Vector2i(844, 390), Vector4.ZERO],
		["an upright phone", Vector2i(412, 915), Vector4.ZERO]]
	for sc: Array in screens:
		var sz := sc[1] as Vector2i
		var ins := sc[2] as Vector4
		Layout.insets = ins
		_size(w.hud, Vector2(sz))
		var safe := Rect2(ins.x, ins.y, sz.x - ins.x - ins.z, sz.y - ins.y - ins.w)
		for st: Array in states:
			w.seek(float(st[1]))
			w.paused = true
			for i in 2:
				await get_tree().process_frame
			var parts := _hud_parts(w)
			var tag := "%s (%dx%d), %s:" % [sc[0], sz.x, sz.y, st[0]]
			if ins != Vector4.ZERO:
				var out := PackedStringArray()
				for k: String in parts:
					if k != "the controls' bar" and not safe.grow(0.01).encloses(parts[k]):
						out.append("%s %s" % [k, parts[k]])
				var bar: Rect2 = parts["the controls' bar"]
				_ok(out.is_empty() and parts.size() >= 8 and absf(bar.end.y - sz.y) < 0.01,
					"%s every part of the HUD (%d) inside the safe area %s, the controls' bar to the bottom edge%s"
					% [tag, parts.size() - 1, safe, "" if out.is_empty() else "; outside: " + ", ".join(out)])
				continue
			var want: Dictionary = PLACES[sz]
			var off := PackedStringArray()
			var n := 0
			for k: String in want:
				if not parts.has(k) or (String(st[0]) != "at play" and not k.ends_with(" card")):
					continue
				n += 1
				if not _same_place(k, parts[k], want[k]):
					off.append("%s at %s, was %s" % [k, parts[k], want[k]])
			_ok(n == (9 if String(st[0]) == "at play" else 1) and off.is_empty(),
				"%s every part of the HUD (%d) where it always stood%s" % [tag, n, "" if off.is_empty() else ": "
					+ ", ".join(off)])
	w.queue_free()
	Layout.insets = Vector4.ZERO
	await get_tree().process_frame


## The HUD's parts in its pixels, as last drawn: the score, two lines over the controls, a card's frame, the controls'
## dark bar, the time bar and each button (where a touch finds it).
func _hud_parts(w: SoccerWatch) -> Dictionary:
	var hud := w.hud
	var out := {}
	var kept := hud.kept_clear()
	if (kept.score as Rect2).has_area():
		out["the score"] = kept.score
	out["the controls' bar"] = kept.controls
	var card := w.card()
	if card != "":
		out["the %s card" % card] = hud.card_px(card).grow(-20.0 * hud._s)   # its frame: card_px keeps 20 round it
	out["the time bar"] = hud.seek_bar_px()
	var ls := hud.lines_px(PackedStringArray(["Goal! What a strike", "Replay"]))
	for i in ls.size():
		out["a line over the controls (%d)" % (i + 1)] = ls[i]
	for b: Dictionary in hud._buttons:
		var r: Rect2 = b.r
		out["the %s button" % b.id] = Rect2(hud._o + r.position * hud._s, r.size * hud._s)
	return out


## The same place to 0.01 pixels; a text's (the score, a line over the controls) by its height and its place across
## (the score's left edge, a line's middle): its width follows the font.
static func _same_place(part: String, got: Rect2, want: Rect2) -> bool:
	if part == "the score":
		return got.position.distance_to(want.position) < 0.01 and absf(got.size.y - want.size.y) < 0.01
	if part.begins_with("a line"):
		return got.get_center().distance_to(want.get_center()) < 0.01 and absf(got.size.y - want.size.y) < 0.01
	return got.position.distance_to(want.position) < 0.01 and got.size.distance_to(want.size) < 0.01


## A control at a window's size for a check (no longer following its parent's size).
func _size(c: Control, sz: Vector2) -> void:
	c.set_anchors_preset(Control.PRESET_TOP_LEFT)
	c.size = sz


func _watch(opts: Dictionary, tag: String) -> void:
	var w := SoccerWatch.new()
	add_child(w)
	var o := opts.duplicate()
	o["defer"] = false
	w.open(o)
	var tl := w.tl
	var plan := w.plan
	var size := tl.size
	_eq(w.view.rigs.size(), size * 2, "%s every player is on the pitch" % tag)
	var chars := 0
	var sport := 0
	for r in w.view.rigs:
		if r.c != null:
			chars += 1
			if r.lens.has("kick") and r.lens.has("dive") and r.tree != null:
				sport += 1
	_eq([chars, sport], [size * 2, size * 2], "%s each as a character with the sport clips" % tag)
	# the shop's match kit (MatchKit): each side's shirt in its colour with the player's number, the keepers in two
	# colours of their own
	var kits := true
	var nums := [{}, {}]
	for i in plan.players.size():
		var pp := plan.players[i]
		var look := shirt_look(w.view.rigs[i].c)
		var want := tl.teams[pp.team].keeper_colour if pp.keeper else tl.teams[pp.team].colour
		kits = kits and not look.is_empty() and Color(String(look["colours"][0])).is_equal_approx(want)
		kits = kits and int(look.get("number", -1)) == pp.number and not (nums[pp.team] as Dictionary).has(pp.number)
		nums[pp.team][pp.number] = true
	_ok(kits, "%s every player in the side's shirt with their own number (the keepers in a colour of their own)" % tag)
	var apart := not tl.teams[0].keeper_colour.is_equal_approx(tl.teams[1].keeper_colour)
	for k: Color in [tl.teams[0].keeper_colour, tl.teams[1].keeper_colour]:
		apart = apart and not k.is_equal_approx(tl.teams[0].colour) and not k.is_equal_approx(tl.teams[1].colour)
	_ok(apart, "%s the two keepers in two different colours, neither side's" % tag)
	_ok(w.arena.fans > 100, "%s a crowd in the stands" % tag)
	# seek: the plan's picture at once, from anywhere, again and again
	var seek_ok := true
	for at: float in [plan.t0 + 1.0, 33.3, 12.5, tl.duration - 4.0, 70.1, 33.3]:
		w.seek(at)
		seek_ok = seek_ok and absf(w.t - at) < 0.001 and w.shown == at and not w.in_replay()
		seek_ok = seek_ok and w.view.ball.position.is_equal_approx(plan.ball(at))
		for i in [0, size, size * 2 - 1]:
			var p2 := plan.pos(i, at)
			seek_ok = seek_ok and w.view.rigs[i].root.position.is_equal_approx(Vector3(p2.x, 0.0, p2.y))
	_ok(seek_ok, "%s a seek shows the plan's picture at that time, forward and back" % tag)
	if size == 5:
		_hud_layout(w, tag)
	w.seek(-1000.0)
	_eq(w.t, plan.t0, "%s no seeking before the start" % tag)
	w.seek(1.0e6)
	_eq(w.t, plan.t1, "%s nor after the end" % tag)
	# the score shown is the timeline's at the clock: before and at each goal
	var goals := tl.goals()
	var score_ok := true
	for g in goals:
		w.seek(g.t - 0.05)
		score_ok = score_ok and w.hud.score_shown() == _count(tl, g.t - 0.05)
		w.seek(g.t)
		score_ok = score_ok and w.hud.score_shown() == _count(tl, g.t)
	_ok(score_ok, "%s the score shown is the goals up to the clock, each from its moment" % tag)
	# play through the first goal: "GOAL!" over it in the frame in which the ball is in, the crowd cheers, the scorer up
	# close when the word is gone, then the slow replay while the clock waits, then on to the restart
	if not goals.is_empty():
		var g: SoccerTimeline.Moment = goals[0]
		w.seek(g.t - 1.0)
		var cheered := false
		var close := false
		var replayed := false
		var replay_score := true
		var replay_shows := true
		var held := true
		var t_replay := -1.0
		var said_at := -1.0
		var said := ""
		var said_secs := 0.0
		var said_over := false   # the word over the close-up, or over a replay
		var k_next := w._next_kickoff(g.t)
		var steps := 0
		while steps < 3000 and (w.t < k_next or w.in_replay()):
			w._process(1.0 / 30.0)
			steps += 1
			cheered = cheered or float(w.arena._cheer[g.side]) > 0.5
			close = close or (w.director.shot == "close" and w.director.subject == w._plan_index(g.by))
			var n := w.word.now()
			if not n.is_empty():
				if said_at < 0.0:
					said_at = w.t
					said = _plain(n.line)
				said_secs += 1.0 / 30.0
				said_over = said_over or w.in_replay() or w.director.shot == "close"
			if w.in_replay():
				if not replayed:
					t_replay = w.t
				replayed = true
				held = held and absf(w.t - t_replay) < 0.001
				replay_score = replay_score and w.hud.score_shown() == _count(tl, g.t)
				replay_shows = replay_shows and w.shown >= g.t - SoccerWatch.REPLAY_BEFORE - 0.01 and w.shown <= g.t + SoccerWatch.REPLAY_AFTER + 0.01
		var now := _count(tl, g.t)
		_ok(said_at >= g.t and said_at < g.t + 1.0 / 30.0 + 0.001 and said.begins_with(_who(tl, g.by)) and said.ends_with("  %d – %d" % [now[0], now[1]]),
			"%s a goal: \"GOAL!\" in the frame in which the ball is in, with the scorer and the score (%.3f s after it: %s)" % [tag, said_at - g.t, said])
		_ok(said_secs > 1.3 and said_secs < 1.7 and not said_over, "%s for %.1f s, in the wide view, and not again in the replay" % [tag, said_secs])
		_ok(cheered, "%s a goal: the scorer's fans cheer" % tag)
		_ok(close, "%s the scorer up close" % tag)
		_ok(replayed and replay_shows, "%s then the goal again, slower, from before it" % tag)
		_ok(held, "%s the clock waits while it plays" % tag)
		_ok(replay_score, "%s the replay keeps the score of the clock (the goal counted)" % tag)
		_ok(not w.in_replay() and w.t >= k_next, "%s then on to the restart (after %d frames)" % [tag, steps])
	# the cards: line-ups before the kickoff, half time, the end with the player of the match
	w.seek(plan.t0 + 0.5)
	var c0 := w.card()
	w.seek(tl.half_s + 4.0)
	var c1 := w.card()
	w.seek(plan.t1)
	var c2 := w.card()
	_eq([c0, c1, c2], ["lineups", "half", "end"], "%s the line-ups, half time and the end" % tag)
	_ok(tl.player(tl.best) != null and not tl.player(tl.best).bot, "%s the player of the match is a person" % tag)
	# skip: to the next highlight, a little before a goal's shot
	if not goals.is_empty():
		w.seek(plan.t0)
		w.skip()
		_ok(w.t > plan.t0 and w.t < goals[0].t, "%s skip goes to just before the first goal" % tag)
	# nothing breaks across the whole match, in steps
	var frames := 0
	var at := plan.t0
	while at < plan.t1:
		w.t = at
		w._frame(0.25, false)
		frames += 1
		at += 0.25
	_eq(frames, int(ceil((plan.t1 - plan.t0) / 0.25)), "%s the whole match draws" % tag)
	w.queue_free()


func _plain(text: String) -> String:
	for mark: String in [WorldWords.FSI, WorldWords.PDI, WorldWords.LRM]:
		text = text.replace(mark, "")
	return text


## How "GOAL!" names a player: "You", or their first name (the whole name starts with it too).
func _who(tl: SoccerTimeline, id: String) -> String:
	return "You" if id == OfficeActions.me() else tl.player(id).name.get_slice(" ", 0)


## "GOAL!" in the watch on each kind of screen: over the goal, whole on the screen, clear of the score, the controls, the
## lines and the caption; a pause holds it, a seek takes it away and brings none back, and who opens a live match just
## after a goal gets none.
func _goal_word(engine: Dictionary) -> void:
	var w := SoccerWatch.new()
	add_child(w)
	w.open({"match": engine, "defer": false, "pause": true})
	var goals := w.tl.goals()
	for case: Array in [[Vector2(412, 915), 3, "an upright phone"], [Vector2(844, 390), 3, "a phone on its side"],
			[Vector2(1600, 900), 1, "a desktop window"]]:
		var sz: Vector2 = case[0]
		w.vp.size = Vector2i(sz * float(case[1]))
		for c: Control in [w.tags, w.word, w.captions, w.hud]:
			_size(c, sz)
		var off := 0.0
		var bad := PackedStringArray()
		for g in goals:
			w.seek(g.t - 0.6)
			w.paused = false
			while w.t < g.t:
				w._process(1.0 / 30.0)
			w.paused = true
			var held := w.word.now()
			for i in 30:
				w._process(0.1)
			var n := w.word.now()
			if n.is_empty() or n.age != held.age:
				bad.append("%.1f: the pause does not hold it" % g.t)
				continue
			var r: Rect2 = n.rect
			var at := w.plan.goal_of(g.side, g.t)
			var bar := w.cam.unproject_position(w.view.to_global(Vector3(at.x, w.plan.goal_h, at.y))) * (sz.x / w.vp.size.x)
			if not Rect2(Vector2.ZERO, sz).encloses(r):
				bad.append("%.1f: not whole on the screen (%s)" % [g.t, r])
			if Rect2(Vector2.ZERO, sz).has_point(bar):
				off = maxf(off, (Vector2(clampf(bar.x, r.position.x, r.end.x), r.end.y) - bar).length() / minf(sz.x, sz.y))
			for b in w._boxes():
				if b.intersects(r):
					bad.append("%.1f: over %s (%s)" % [g.t, b, r])
		_ok(bad.is_empty() and off < 0.2, "\"GOAL!\" on %s, at %d goals: whole, clear of the score, the controls and the lines, and by its goal (%d %% of the shorter side away at most; %s)" % [
			case[2], goals.size(), roundi(off * 100.0), "; ".join(bad)])
	var g0: SoccerTimeline.Moment = goals[0]
	w.seek(g0.t - 0.1)
	_ok(w.word.now().is_empty(), "\"GOAL!\": a seek takes it away")
	w.paused = false
	w.seek(g0.t + 0.1)
	for i in 5:
		w._process(0.02)
	_ok(w.word.now().is_empty(), "\"GOAL!\": a seek to just after a goal brings none")
	w.queue_free()
	w = SoccerWatch.new()
	add_child(w)
	w.open({"size": 5, "seed": 7, "defer": false, "pause": true})
	g0 = w.tl.goals()[0]
	w.queue_free()
	w = SoccerWatch.new()
	add_child(w)
	w.open({"size": 5, "seed": 7, "live": true, "at": g0.t + 0.2, "defer": false})
	for i in 5:
		w._process(0.02)
	_ok(w.word.now().is_empty() and w.t > g0.t, "\"GOAL!\": who comes in just after it gets none")
	w.queue_free()


## A live match shows only what has happened: the clock is the server's, and seeking cannot pass it.
func _live() -> void:
	var w := SoccerWatch.new()
	add_child(w)
	w.open({"size": 5, "seed": 7, "live": true, "at": 30.0, "defer": false})
	var now := Feed.now() - w.tl.starts_at
	_ok(w.live and absf(w.t - now) < 1.0, "live: the clock is the match's time now (%.1f s)" % w.t)
	_ok(w.at_live(), "live: at live")
	w.seek(now + 60.0)
	_ok(w.t <= Feed.now() - w.tl.starts_at + 0.01, "live: no seeking into the future")
	_eq(w.hud.score_shown(), _count(w.tl, w.t), "live: the score so far")
	w.seek(now - 20.0)
	_ok(not w.at_live() and w.behind > 19.0, "live: behind after a seek back")
	w.go_live()
	_ok(w.at_live() and w.behind < 0.5, "live: back to live")
	w.queue_free()


## A live clock that steps back (a new snapshot sets the feed's clock to its generated_at, in whole seconds) fires no
## moment twice: the goal's line and cheer come once, and the score keeps the goal while the picture is a little
## before it.
func _step_back() -> void:
	var w := SoccerWatch.new()
	add_child(w)
	w.open({"size": 5, "seed": 7, "live": true, "at": 150.0, "defer": false})
	var g: SoccerTimeline.Moment = null
	for m in w.tl.moments:
		if m.kind == "goal" and m.t > 5.0 and m.t < 140.0:
			g = m
			break
	if g == null:
		_ok(false, "live step back: the stand-in has a goal")
		return
	w.seek(g.t - 0.3)
	w.behind -= 0.6
	w._process(0.016)
	var goal_lines := func() -> int:
		return w.hud.lines.filter(func(l: Dictionary) -> bool: return String(l.text).begins_with("Goal!")).size()
	_ok(w.t > g.t and goal_lines.call() == 1, "live step back: the goal's line as the clock passes it")
	var before := w.t
	var snap := Feed.snapshot.duplicate()
	snap["generated_at"] = Time.get_datetime_string_from_unix_time(int(Feed.now()) - 1) + "Z"
	Feed.apply_snapshot(snap)
	w._process(0.016)
	var back := before - w.t
	_ok(back > 0.5 and w.t < g.t, "live step back: a new snapshot steps the clock back (%.2f s)" % back)
	_eq(w.hud.score_shown(), w.tl.score_at(g.t), "live step back: the score keeps the goal")
	w.behind -= back + 0.4
	w._process(0.016)
	_ok(w.t > before and goal_lines.call() == 1, "live step back: the goal does not come again as the clock passes it again")
	w.seek(g.t - 2.0)
	w.behind -= 2.5
	w._process(0.016)
	_ok(goal_lines.call() == 1, "live step back: after a seek back the goal comes again")
	w.queue_free()


## The time bar of a live match marks a goal once the picture has been there, as the score counts it: a replay puts the
## picture behind live, and the bar must not tell of the next goal. A seek back keeps the marks, and a match that is over
## has them all from its start.
func _bar_tells_nothing() -> void:
	var goals := []
	var game := 0   # a stand-in match with two goals or more
	while goals.size() < 2 and game < 40:
		game += 1
		goals = SoccerTimeline.from_dict(SoccerWatch.stand_in_match({"size": 5, "seed": game})).goals().map(
			func(m: SoccerTimeline.Moment) -> float: return m.t)
	var w := SoccerWatch.new()
	add_child(w)
	w.open({"size": 5, "seed": game, "defer": false, "pause": true})
	w.seek(w.plan.t0)
	_eq([goals.size() >= 2, await _marks(w)], [true, goals.size()], "a match that is over: the bar marks all its goals from the start")
	w.queue_free()
	w = SoccerWatch.new()
	add_child(w)
	w.open({"size": 5, "seed": game, "live": true, "at": float(goals[1]) + 10.0, "behind": -15.0, "defer": false})
	_ok(w.t < float(goals[1]) and w.bar_to() > float(goals[1]), "live: the picture is before the second goal, the match after it (%.1f, %.1f)" % [w.t, w.bar_to()])
	_eq([await _marks(w), w.hud.score_shown()], [1, w.tl.score_at(float(goals[0]))], "live: the bar says no more than the score")
	w.behind = minf(w.behind, w.bar_to() - float(goals[1]) - 0.5)
	w._process(0.016)
	_eq([await _marks(w), w.hud.score_shown()], [2, w.tl.score_at(float(goals[1]))], "live: the goal is marked once the picture has been there")
	w.seek(float(goals[0]) - 3.0)
	w.paused = true
	_eq([await _marks(w), w.hud.score_shown()], [2, PackedInt32Array([0, 0])], "live: a seek back keeps the marks, to find a goal again")
	w.queue_free()


## How many goals the time bar marks, as drawn.
func _marks(w: SoccerWatch) -> int:
	w.hud.record = true
	for i in 2:
		w.hud.queue_redraw()
		await get_tree().process_frame
	return w.hud.marked.size()


## The player of the match is the server's: a done match's `best` (the stand-in picks it as the server does); a live
## match shows none at its end until the feed's match, read again by its id, is done with its `best`; a match without
## one shows none (the app does not guess).
func _result(engine: Dictionary) -> void:
	_eq(SoccerStandIn.best_of(engine), String(engine.best), "the stand-in picks the player of the match as the server does")
	var none := engine.duplicate()
	none.erase("best")
	_eq(SoccerTimeline.from_dict(none).best, "", "no player of the match without the server's")
	var keep: Variant = Feed.snapshot.get("matches")
	var start := Feed.now() - float(engine.duration) + 10.0
	var lv := none.duplicate()
	lv["id"] = "m_result"
	lv["state"] = "live"
	lv["at"] = Time.get_datetime_string_from_unix_time(int(start)) + "Z"
	lv["ends_at"] = Time.get_datetime_string_from_unix_time(int(start + float(engine.duration)) + 1) + "Z"
	Feed.apply_update({"replace": {"matches": {"world": {"live": lv, "played": []}}}})
	var w := SoccerWatch.new()
	add_child(w)
	w.open({"id": "m_result", "defer": false})
	Feed._server_unix += 40.0   # watched to its end, and some seconds more
	w.go_live()
	_ok(w.live and w.card() == "end" and w.tl.player(w.tl.best) == null,
		"live: at the end, no player of the match before the server's (%s, %s)" % [w.card(), w.tl.best])
	var card := w.hud.card_px("end")
	var done := engine.duplicate()
	done["id"] = "m_result"
	done["at"] = lv["at"]
	done["ends_at"] = lv["ends_at"]
	Feed.apply_update({"replace": {"matches": {"world": {"played": [done]}}}})
	_eq(w.tl.best, String(engine.best), "live: the server's player of the match once the feed has the match done")
	_eq(w.hud.card_px("end"), card, "live: the card keeps its size and its buttons their place as that name comes")
	w.queue_free()
	if keep == null:
		Feed.snapshot.erase("matches")
	else:
		Feed.snapshot["matches"] = keep


## The players' tags read on a phone: never under 12 points of text (on a phone one unit is one point), the numbers
## in a crowded wide view, and the numbers and names up close and in the replays, on dark pills like the office's.
func _tags() -> void:
	var w := SoccerWatch.new()
	add_child(w)
	w.open({"size": 11, "seed": 7, "defer": false, "pause": true})
	for case: Array in [[Vector2(412, 915), 3, "an upright phone"], [Vector2(915, 412), 3, "a phone on its side"],
			[Vector2(1600, 900), 1, "a desktop window"]]:
		var sz: Vector2 = case[0]
		w.vp.size = Vector2i(sz * float(case[1]))
		_size(w.tags, sz)
		_size(w.hud, sz)
		var at := 20.0
		while at < 90.0 and String(w._shot_at(at)[0]) != "wide":
			at += 1.0
		w.seek(at)
		var wide := w.tags.pills()
		var fs := w.tags.text_size()
		_ok(fs >= 12.0 * w.tags.units_per_point() - 0.001 and fs >= 10.5 * w.hud.canvas_scale() - 0.001,
			"tags on %s: text of %.1f points at least (12 the least)" % [case[2], fs / w.tags.units_per_point()])
		var firsts := w.tags.says("first")
		var names := 0
		var right_first := true
		for p: Dictionary in wide:
			names += 1 if String(p.text) == firsts[int(p.i)] else 0
			right_first = right_first and (p.rect as Rect2).size.y >= fs \
				and String(p.text) in [firsts[int(p.i)], str(w.plan.players[int(p.i)].number)]
		_ok(w.tags.mode() == "first" and right_first and names >= mini(6, wide.size()) and names > 0,
			"tags on %s: the wide view at 11 a side names %d of the %d players in view, the others show their number" % [case[2], names, wide.size()])
		_ok(_tags_apart(wide, firsts), "tags on %s: no two of these names lie on each other" % case[2])
		var g: SoccerTimeline.Moment = null
		for m in w.tl.moments:
			if m.kind == "goal":
				g = m
				break
		if g != null:
			w.seek(g.t + 2.0)
			var close := w.tags.pills()
			var named := 0
			var right := not close.is_empty()
			for p: Dictionary in close:
				var pp: SoccerPlan.PlayerPlan = w.plan.players[int(p.i)]
				var tp := w.tl.player(pp.id)
				# the number, then the name isolated (a right-to-left name does not move the number to its right)
				var full := WorldWords.sentence("%d  %s" % [pp.number, WorldWords.name_in(SoccerTags.tag_name(pp.name, tp != null and tp.bot))]
					+ (" (you)" if pp.id == OfficeActions.me() else ""))
				right = right and (String(p.text) == full or String(p.text) == str(pp.number))
				named += 1 if String(p.text) == full else 0
			_ok(w.director.shot == "close" and w.tags.mode() == "full" and right and named > 0,
				"tags on %s: up close, numbers and names (%d of %d named)" % [case[2], named, close.size()])
			var apart := true
			for k in close.size():
				apart = apart and SoccerTags.covered(close[k].rect, close.slice(k + 1)) <= SoccerTags.NUMBER_COVER + 0.001
			_ok(apart, "tags on %s: no pill hides under a nearer one" % case[2])
	_eq(SoccerTags.short_name("Alexandra Montgomery-Smith"), "Alexandra", "tags: a long name shows its first word")
	_eq([SoccerTags.tag_name("Pixel", true), SoccerTags.tag_name("Ana", false)], ["🤖 Pixel", "Ana"],
		"tags: a bot's name with the robot, as its pill in the club (it looks like a person in a sport world)")
	w.queue_free()
	# 5 a side: the wide view has room for the numbers and the names on a desktop window, for first names on an upright phone
	var w5 := SoccerWatch.new()
	add_child(w5)
	w5.open({"size": 5, "seed": 7, "defer": false, "pause": true})
	var got: Array = []
	for sz: Vector2 in [Vector2(1600, 900), Vector2(412, 915)]:
		_size(w5.tags, sz)
		_size(w5.hud, sz)
		var at := 20.0
		while at < 90.0 and String(w5._shot_at(at)[0]) != "wide":
			at += 1.0
		w5.seek(at)
		got.append(w5.tags.mode())
		var pills := w5.tags.pills()
		var bare := pills.filter(func(p: Dictionary) -> bool: return String(p.text).is_valid_int())
		_ok(pills.size() >= 5 and bare.size() <= 1, "tags at 5 a side, %s: %d players in view, %d without room for their name" % [sz, pills.size(), bare.size()])
	_eq(got, ["full", "first"], "tags at 5 a side: numbers and names in the wide view on a desktop window, first names on a phone")
	_mine_in_the_watch(w5)
	w5.queue_free()


## In a goal's replay only the scorer keeps a name, so nothing lies over the shot and the ball; the others' come back with
## the play.
func _replay_names() -> void:
	var w := SoccerWatch.new()
	add_child(w)
	w.open({"size": 5, "seed": 7, "defer": false, "pause": true})
	var g: SoccerTimeline.Moment = w.tl.goals()[0]
	for case: Array in [[Vector2(412, 915), 3, "an upright phone"], [Vector2(1600, 900), 1, "a desktop window"]]:
		var sz: Vector2 = case[0]
		w.vp.size = Vector2i(sz * float(case[1]))
		_size(w.tags, sz)
		_size(w.hud, sz)
		w.seek(g.t + SoccerWatch.CELEBRATE - 0.2)
		w.paused = false
		var names := {}
		var frames := 0
		var with_name := 0
		while frames < 600:
			w._process(1.0 / 30.0)
			if not w.in_replay():
				if frames > 0:
					break
				continue
			frames += 1
			var pills := w.tags.pills()
			for p: Dictionary in pills:
				names[w.plan.players[int(p.i)].id] = String(p.text)
			with_name += int(not pills.is_empty())
		var pp: SoccerPlan.PlayerPlan = w.plan.players[w.plan.index_of(g.by)]
		_ok(names.keys() == [g.by] and String(names[g.by]).begins_with(str(pp.number)) and with_name > frames * 0.8,   # (they may come into the picture a little later)
			"a replay on %s: only the scorer has a name (%s, in %d of %d frames)" % [case[2], names, with_name, frames])
		w.seek(w._next_kickoff(g.t) + 1.0)
		_ok(w.tags.pills().size() > 1, "and then the others again (%d)" % w.tags.pills().size())
		w.paused = true
	w.queue_free()


## Whether no two of the pills that show a name (`names`: each player's) lie on each other by more than a hair.
func _tags_apart(pills: Array[Dictionary], names: PackedStringArray) -> bool:
	for a in pills.size():
		for b in a:
			if String(pills[a].text) == names[int(pills[a].i)] and String(pills[b].text) == names[int(pills[b].i)]:
				var both := (pills[a].rect as Rect2).intersection(pills[b].rect)
				if minf(both.size.x, both.size.y) > 2.0:
					return false
	return true


## The viewer's own player: "You" in a mint ring over their head, over all others, through the whole match, in play and in
## the replays; which one it is, said once as the match starts; and nothing of this for a viewer who does not play.
func _mine_in_the_watch(w: SoccerWatch) -> void:
	var was: Variant = Feed.snapshot.get("viewer")
	var me := ""
	for pp in w.plan.players:
		var tp := w.tl.player(pp.id)
		if me.is_empty() and not pp.keeper and tp != null and not tp.bot:
			me = pp.id
	Feed.snapshot["viewer"] = {"person": me}
	_eq(OfficeActions.me(), me, "the viewer plays in the match")
	var i := w.plan.index_of(me)
	var seen := 0
	var wrong := ""
	var at := w.plan.t0
	while at < w.plan.t1:
		at += 4.0
		w.seek(at)
		if not w.card().is_empty() or w.cam.is_position_behind(w.view.tag_point(w.view.rigs[i])):
			continue
		var p3 := w.cam.unproject_position(w.view.tag_point(w.view.rigs[i])) * (w.tags.size / Vector2(w.vp.size))
		var text := "You" if w.tags.mode() == "first" else WorldWords.sentence("%d  %s (you)" % [w.plan.players[i].number,
			WorldWords.name_in(SoccerTags.tag_name(w.plan.players[i].name, false))])
		var want := w.tags.pill_rect(p3, text, w.tags.text_size())
		if not want.intersects(Rect2(Vector2.ZERO, w.tags.size)):
			continue
		seen += 1
		var pills := w.tags.pills()
		var top: Dictionary = pills.back()
		if int(top.i) != i or String(top.text) != text or not (top.rect as Rect2).is_equal_approx(want) or float(top.alpha) < 1.0:
			wrong = "at %.0f: %s at %s, not %s at %s" % [at, top.text, top.rect, text, want]
	_ok(seen > 10 and wrong.is_empty(), "the viewer's own player: \"You\", over their head and over all others, at %d moments of the match (%s)" % [seen, wrong])
	_eq(w.lines_for_you(), PackedStringArray(["Your team plays by itself.", "You are number %d in %s." % [w.plan.players[i].number,
		SoccerWatch.colour_word(w.view.rigs[i].colour)]]), "which one is theirs, in words")
	Feed.snapshot["viewer"] = {"person": "nobody_here"}
	_ok(w.lines_for_you().is_empty() and not w.tags.says("first").has("You") and not "".join(w.tags.says("full")).contains("(you)"),
		"a viewer who does not play reads nothing of this")
	Feed.snapshot["viewer"] = was
	_eq([SoccerWatch.colour_word(Color("d64541")), SoccerWatch.colour_word(Color("2e6fd8")), SoccerWatch.colour_word(Color("3aa86b")),
		SoccerWatch.colour_word(Color("f08a2c")), SoccerWatch.colour_word(Color("8d5cf6")), SoccerWatch.colour_word(Color("e7b13d")),
		SoccerWatch.colour_word(Color("1d9bb2")), SoccerWatch.colour_word(Color("ff7ac6")), SoccerWatch.colour_word(Color("f4f4f2")),
		SoccerWatch.colour_word(Color("1d1d20")), SoccerWatch.colour_word(Color("9aa0a6"))],
		["red", "blue", "green", "orange", "purple", "yellow", "turquoise", "pink", "white", "black", "grey"], "the shirts' colours in a word")


## A tap at a point of a control as a touch screen sends it, through the input system: with the mouse emulated from
## touch (Godot's default), the app gets an emulated click as well as the touch.
func _touch(c: Control, at: Vector2, down: bool) -> void:
	var e := InputEventScreenTouch.new()
	e.index = 0
	e.position = _window_point(c, at)
	e.pressed = down
	Input.parse_input_event(e)
	Input.flush_buffered_events()


## A point of a control in the window's pixels, as input events carry it (the window's own transform included).
func _window_point(c: Control, at: Vector2) -> Vector2:
	return c.get_viewport().get_final_transform() * (c.get_global_transform_with_canvas() * at)


func _tap(c: Control, at: Vector2) -> void:
	_touch(c, at, true)
	_touch(c, at, false)


func _drag(c: Control, at: Vector2) -> void:
	var e := InputEventScreenDrag.new()
	e.index = 0
	e.position = _window_point(c, at)
	Input.parse_input_event(e)
	Input.flush_buffered_events()


func _click(c: Control, at: Vector2) -> void:
	for down: bool in [true, false]:
		var e := InputEventMouseButton.new()
		e.button_index = MOUSE_BUTTON_LEFT
		e.position = _window_point(c, at)
		e.global_position = e.position
		e.pressed = down
		e.button_mask = MOUSE_BUTTON_MASK_LEFT if down else 0
		Input.parse_input_event(e)
		Input.flush_buffered_events()


## Where a HUD button is (in the HUD's pixels), as last drawn.
func _at_button(w: SoccerWatch, id: String) -> Vector2:
	for b: Dictionary in w.hud._buttons:
		if String(b.id) == id:
			return w.hud._o + (b.r as Rect2).get_center() * w.hud._s
	return Vector2(-1.0, -1.0)


## A tap on the watch's controls acts once on a touch screen (a touch and its emulated click): pause pauses, skip goes
## to the next highlight only, a skip during a goal's replay only ends the replay; a touch drag on the time bar seeks;
## a mouse click acts once too, also with touch emulated from the mouse.
func _taps() -> void:
	var emulate := Input.emulate_mouse_from_touch
	Input.emulate_mouse_from_touch = true
	var w := SoccerWatch.new()
	add_child(w)
	w.open({"size": 5, "seed": 7, "defer": false, "pause": true})
	w.seek(w.plan.t0 + 0.5)
	await get_tree().process_frame
	await get_tree().process_frame
	var pause := _at_button(w, "pause")
	var next := _at_button(w, "next")
	_ok(pause.x >= 0.0 and next.x >= 0.0, "taps: the controls are drawn")
	var at := w.t
	w.seek(w.plan.t0 + 20.0)
	await get_tree().process_frame
	await get_tree().process_frame
	_ok(not w.tags.drawn.is_empty() and w.tags.drawn.size() <= w.view.rigs.size(),
		"tags: drawn in a frame (%d pills)" % w.tags.drawn.size())
	w.seek(at)
	await get_tree().process_frame
	_tap(w.hud, pause)
	_ok(not w.paused, "taps: a tap on Pause (Play) acts once")
	w.paused = true
	var h1 := w.tl.next_highlight(w.t)
	_tap(w.hud, next)
	_ok(absf(w.t - h1) < 0.01, "taps: a tap on Skip goes to the next highlight only (%.1f s, want %.1f s)" % [w.t, h1])
	var g: SoccerTimeline.Moment = null
	for m in w.tl.moments:
		if m.kind == "goal":
			g = m
			break
	if g != null:
		w.seek(g.t + SoccerWatch.CELEBRATE - 0.2)
		w.paused = false
		for i in 40:
			if w.in_replay():
				break
			w._process(0.05)
		w.paused = true
		var want := maxf(w.t, w._next_kickoff(g.t) - SoccerWatch.BEFORE_KICKOFF)
		_ok(w.in_replay(), "taps: a goal's replay is on")
		_tap(w.hud, next)
		_ok(not w.in_replay() and absf(w.t - want) < 0.01,
			"taps: a tap on Skip in a replay only ends it (%.1f s, want %.1f s)" % [w.t, want])
	var bar := w.hud.seek_bar_px()
	var y := bar.get_center().y
	_touch(w.hud, Vector2(bar.position.x + bar.size.x * 0.25, y), true)
	_drag(w.hud, Vector2(bar.position.x + bar.size.x * 0.75, y))
	_touch(w.hud, Vector2(bar.position.x + bar.size.x * 0.75, y), false)
	var three := lerpf(w.bar_from(), w.bar_to(), 0.75)
	_ok(absf(w.t - three) < 0.6, "taps: a touch drag on the time bar seeks (%.1f s, want %.1f s)" % [w.t, three])
	_click(w.hud, pause)
	_ok(not w.paused, "taps: a mouse click on Play acts once")
	var from_mouse := Input.emulate_touch_from_mouse
	Input.emulate_touch_from_mouse = true
	_click(w.hud, pause)
	_ok(w.paused, "taps: a click acts once with touch emulated from the mouse")
	Input.emulate_touch_from_mouse = from_mouse
	Input.emulate_mouse_from_touch = emulate
	w.queue_free()
	await get_tree().process_frame


## Without the athletes pack (a build that leaves it out): each person plays as the office draws them, in their own
## look, not one bot for everyone; the match's bots as their own cast.
func _no_athletes() -> void:
	PackIndex._cache[Athletes.PACK] = {}   # the pack's manifest read as missing
	var w := SoccerWatch.new()
	add_child(w)
	w.open({"size": 5, "seed": 7, "defer": false})
	var own := 0
	var people := 0
	var looks := {}
	for i in w.plan.players.size():
		var pp := w.plan.players[i]
		var c: OfficeCharacter = w.view.rigs[i].c
		if c == null or Feed.person(pp.id).is_empty():
			continue
		people += 1
		var ref := String((Feed.person(pp.id).get("avatar", {}) as Dictionary).get("cast", ""))
		var got := String(c.def.get("id", ""))
		if not Athletes.is_athlete(c) and got == (ref.get_slice(":", 1) if not ref.is_empty() else got):   # no cast: a stand-in
			own += 1
		looks[got] = true
	_ok(people > 0 and own == people and looks.size() > 1,
		"without the athletes pack: each person in their own office look (%d of %d; %d looks)" % [own, people, looks.size()])
	w.queue_free()
	PackIndex.forget(Athletes.PACK)


## A match view closes cleanly: the renderer never reads a player's material after it is freed (a character keeps its
## model's materials till its meshes are gone: OfficeCharacter._notification).
func _closes_clean() -> void:
	var errors := EngineErrors.new()
	OS.add_logger(errors)
	for run in 2:
		var w := SoccerWatch.new()
		add_child(w)
		w.open({"size": 11, "seed": 7, "defer": false})
		for i in 3:
			await get_tree().process_frame
		w.queue_free()
		for i in 3:
			await get_tree().process_frame
	OS.remove_logger(errors)
	var bad := PackedStringArray()
	for e: String in errors.seen():
		if "material" in e:
			bad.append(e)
	_ok(bad.is_empty(), "a match view closes without reading a freed material (not: %s)" % ", ".join(bad))


## A match asked for by its id that the feed no longer has: said plainly, nothing made up; the keys do nothing and
## Close closes.
func _gone() -> void:
	var w := SoccerWatch.new()
	add_child(w)
	w.open({"id": "m_gone", "defer": false})
	_ok(w.missing and not w.stand_in and w.tl == null and w.plan == null, "a match gone from the feed: not made up")
	w.skip()
	w.go_live()
	w.watch_again()
	w.seek(10.0)
	var closed := [false]
	w.finished.connect(func() -> void: closed[0] = true)
	await get_tree().process_frame
	await get_tree().process_frame
	var at := _at_button(w, "close")
	_ok(at.x >= 0.0 and w.hud._buttons.size() == 1, "a match gone from the feed: a card that says so, with Close")
	_tap(w.hud, at)
	_ok(closed[0], "a match gone from the feed: Close closes")
	w.queue_free()
	await get_tree().process_frame


## Leaving the office while the watch is open (signing out, a lost link) closes the watch: its layer goes and the 3D
## is back on.
func _leave() -> void:
	var host := Node.new()
	add_child(host)
	var office := Node3D.new()
	host.add_child(office)
	var w := SoccerWatch.open_over(host, office, null, {"size": 5, "seed": 7})
	await get_tree().process_frame
	_ok(w != null and host.get_node_or_null("SoccerLayer") != null and get_viewport().disable_3d, "leaving: the watch is open")
	var closed := [false]
	w.finished.connect(func() -> void: closed[0] = true)
	office.queue_free()
	await get_tree().process_frame
	await get_tree().process_frame
	_ok(closed[0] and host.get_node_or_null("SoccerLayer") == null and not get_viewport().disable_3d,
		"leaving the office closes the watch")
	host.queue_free()


## A stand-in for the soccer club's crowd (WorldCrowd): who the match view takes and gives back.
class ClubCrowd:
	extends RefCounted
	var held: Array = []
	var released: Array = []

	func hold(ids: Array) -> void:
		held.append_array(ids)

	func release(ids: Array) -> void:
		released.append_array(ids)


## A stand-in for the soccer club (SoccerWorld): its pitch anchor, its read match area, its crowd and its people.
class Club:
	extends Node3D
	var pitch: Node3D
	var area: Dictionary = {}
	var crowd := ClubCrowd.new()
	var characters: Dictionary = {}


## In the soccer club: the match plays on the club's pitch (its area, turned and moved as the layout says), seen by
## the watch's camera in the club's world; the players leave the crowd and come back to it where they stand; the
## club's other people cheer a goal.
func _club() -> void:
	var club := Club.new()
	club.area = SoccerPitch.read_area({"centre": [6.0, 0.0, -3.0], "size": [30, 20], "yaw": 0.4})
	club.pitch = Node3D.new()
	club.pitch.transform = SoccerPitch.anchor(club.area)
	club.add_child(club.pitch)
	add_child(club)
	for p: Dictionary in Feed.shown_people():
		var id := String(p.get("id", ""))
		club.characters[id] = SoccerMatchView.make_cast("default:bot-sky", id, id, club)
	var w := SoccerWatch.new()
	w.office = club
	add_child(w)
	w.open({"size": 5, "seed": 7, "defer": false})
	_ok(w.club == club and w.view.get_parent() == club.pitch, "the club: the match is on its pitch anchor")
	_ok(w.arena == null and w.pitch_node == null, "the club: on its own ground (no stand-in stadium)")
	_ok(w.vp.world_3d == club.get_world_3d(), "the club: the watch's camera sees the club's world")
	_ok(Vector3(w.plan.L, w.plan.W, w.plan.goal_w).is_equal_approx(Vector3(15.0, 10.0, 1.2)), "the club: the plan on its area's sizes")
	var playing: Array = []
	for id: String in club.characters:
		if w.tl.has_player(id):
			playing.append(id)
	playing.sort()
	var held: Array = club.crowd.held.duplicate()
	held.sort()
	_ok(not playing.is_empty() and held == playing, "the club: the players leave its crowd (%s)" % [held])
	_ok(playing.all(func(id: String) -> bool: return not (club.characters[id] as Node3D).visible), "the club: their characters there wait hidden")
	w.seek(30.0)
	var c0 := w.cam.global_position
	var local := club.pitch.global_transform.affine_inverse() * c0
	_ok(absf(local.x) < 40.0 and local.z > 0.0 and local.y > 1.0, "the club: the camera on the near side, in the pitch's frame (%s)" % local)
	var fan: OfficeCharacter = null
	for id: String in club.characters:
		if not playing.has(id):
			fan = club.characters[id]
	w._cheer(0)
	_ok(fan == null or fan.act == "jump", "the club: the people who do not play jump at a goal")
	var view := w.view
	remove_child(w)
	w.free()
	var back: Array = club.crowd.released.duplicate()
	back.sort()
	_ok(back == playing, "the club: closed, the players go back to the crowd")
	_ok(playing.all(func(id: String) -> bool: return (club.characters[id] as Node3D).visible), "the club: and show again")
	var on_pitch := true
	for id: String in playing:
		var lp := club.pitch.global_transform.affine_inverse() * (club.characters[id] as Node3D).global_position
		on_pitch = on_pitch and absf(lp.x) <= 15.5 and absf(lp.z) <= 10.5
	_ok(on_pitch, "the club: where they stood on the pitch")
	_ok(not is_instance_valid(view) or view.is_queued_for_deletion(), "the club: the match leaves the pitch")
	club.queue_free()


## The stadium's "Watch the match" button: shown when the feed has a soccer match, live first, and asking the HUD
## for the watch.
func _button(engine: Dictionary) -> void:
	var keep: Variant = Feed.snapshot.get("matches")
	var hud := Node.new()
	hud.add_user_signal("soccer_requested", [{"name": "opts", "type": TYPE_DICTIONARY}])
	var got: Array = []
	hud.connect("soccer_requested", func(o: Dictionary) -> void: got.append(o))
	add_child(hud)
	var b := SoccerWatchButton.new(hud)
	Feed.snapshot["matches"] = {"world": {"played": []}}
	hud.add_child(b)
	_ok(not b.visible, "the button: hidden while there is no match to watch")
	Feed.snapshot["matches"] = {"world": {"played": [engine]}}
	b.refresh()
	_ok(b.visible and b.text.contains("last match"), "the button: a played match to watch again (%s)" % b.text)
	var lv := engine.duplicate()
	lv["state"] = "live"
	lv["id"] = "m_live"
	Feed.snapshot["matches"] = {"world": {"live": lv, "played": [engine]}}
	b.refresh()
	_ok(b.visible and b.text.contains("live"), "the button: the live match first (%s)" % b.text)
	b.watch()
	_eq(got, [{"id": "m_live", "live": true}], "the button: asks the HUD for the watch")
	_ok(SoccerWatchButton.install(hud) == null, "the button: none in a HUD without a match card (the office's)")
	var club_hud := ClubHud.new()
	add_child(club_hud)
	var put := SoccerWatchButton.install(club_hud)
	_ok(put != null and put.get_parent() == club_hud.match_card.get_child(0) and put.get_index() == 1,
		"the button: in the club HUD's match card, under its teams")
	if keep == null:
		Feed.snapshot.erase("matches")
	else:
		Feed.snapshot["matches"] = keep
	hud.queue_free()
	club_hud.queue_free()


## A club HUD for the button: a match card with its teams in a column, and a foot for buttons, as WorldHud has.
class ClubHud extends Node:
	var box := VBoxContainer.new()
	var match_card := PanelContainer.new()

	func _init() -> void:
		add_child(box)
		box.add_child(match_card)
		var teams := VBoxContainer.new()
		teams.add_child(Label.new())
		match_card.add_child(teams)

	func add_match_action(c: Control) -> void:
		match_card.get_child(0).add_child(c)


## The goals up to time t, counted from the moments (as the contract says).
func _count(tl: SoccerTimeline, t: float) -> PackedInt32Array:
	var sc := PackedInt32Array([0, 0])
	for m in tl.moments:
		if m.kind == "goal" and m.t <= t:
			sc[m.side] += 1
	return sc


## The match shirt a character wears (MatchKit's look: pattern, colours, number), {} without one.
static func shirt_look(c: OfficeCharacter) -> Dictionary:
	var ref := Wear.worn_ref(c, "shirt") if c != null else ""
	if not ref.begins_with("match:"):
		return {}
	var look: Variant = JSON.parse_string(ref.trim_prefix("match:"))
	return look if look is Dictionary else {}


## The match's sounds sit together, as a person hears them (the loudest 0.4 s of each): the referee's whistle, a pure
## tone where the ear hears best, is no louder than the crowd at a goal, a kick is quieter than both, and a phone's small
## speaker plays most of a kick (its thump alone is all under 200 Hz).
func _loud() -> void:
	var lu := {}
	for n: String in ["sc_kick", "sc_whistle", "sc_whistle3", "sc_cheer"]:
		lu[n] = loudest(samples("res://app/sound/wav/%s.wav" % n), 0.4)
	_ok(lu["sc_whistle"] < lu["sc_cheer"] + 3.0 and lu["sc_whistle3"] < lu["sc_cheer"] + 3.0,
		"the whistle is no louder than the crowd at a goal (%.1f, %.1f and %.1f LUFS)" % [lu["sc_whistle"], lu["sc_whistle3"], lu["sc_cheer"]])
	_ok(lu["sc_kick"] < lu["sc_cheer"] - 4.0, "a kick is quieter (%.1f LUFS)" % lu["sc_kick"])
	var phone := loudest(samples("res://app/sound/wav/sc_kick.wav"), 0.4, true)
	_ok(phone > lu["sc_kick"] - 6.0, "a phone's small speaker plays most of a kick (%.1f LUFS of its %.1f)" % [phone, lu["sc_kick"]])


## A 16-bit mono WAV file's samples and their rate: {s, rate}. The file itself, as the sound tool writes it
## (client/tools/make-sounds.mjs): what the import keeps of it is compressed.
static func samples(path: String) -> Dictionary:
	var f := FileAccess.get_file_as_bytes(path)
	var at := 12
	var rate := 44100
	var d := PackedByteArray()
	while at + 8 <= f.size():
		var size := f.decode_u32(at + 4)
		var id := f.slice(at, at + 4).get_string_from_ascii()
		if id == "fmt ":
			rate = f.decode_u32(at + 12)
		elif id == "data":
			d = f.slice(at + 8, at + 8 + size)
		at += 8 + size + (size & 1)
	var s := PackedFloat64Array()
	s.resize(d.size() / 2)
	for i in s.size():
		s[i] = d.decode_s16(i * 2) / 32768.0
	return {"s": s, "rate": rate}


## How loud the loudest `seconds` of a sound are as a person hears them: K-weighted (ITU-R BS.1770, the two filters for
## any rate), in LUFS, a mono sound on both speakers. `phone`: through a phone's small speaker, which plays nothing
## under about 400 Hz (two second-order high passes).
static func loudest(sound: Dictionary, seconds: float, phone := false) -> float:
	var rate := float(sound["rate"])
	var n := int(roundf(seconds * rate))
	var x := PackedFloat64Array()
	x.resize(n)
	x.append_array(sound["s"])
	x.resize(x.size() + n)
	if phone:
		var w := TAU * 400.0 / rate
		var al := sin(w) / 2.0 / 0.7071
		var c := cos(w)
		for _twice in 2:
			x = _biquad(x, [(1.0 + c) / 2.0, -(1.0 + c), (1.0 + c) / 2.0], [1.0 + al, -2.0 * c, 1.0 - al])
	var k := tan(PI * 1681.974450955533 / rate)
	var q := 0.7071752369554196
	var vh := pow(10.0, 3.999843853973347 / 20.0)
	var vb := pow(vh, 0.4996667741545416)
	x = _biquad(x, [vh + vb * k / q + k * k, 2.0 * (k * k - vh), vh - vb * k / q + k * k], [1.0 + k / q + k * k, 2.0 * (k * k - 1.0), 1.0 - k / q + k * k])
	k = tan(PI * 38.13547087602444 / rate)
	q = 0.5003270373238773
	x = _biquad(x, [1.0 + k / q + k * k, -2.0 * (1.0 + k / q + k * k), 1.0 + k / q + k * k], [1.0 + k / q + k * k, 2.0 * (k * k - 1.0), 1.0 - k / q + k * k])
	var e := 0.0
	var most := 0.0
	for i in x.size():
		e += x[i] * x[i]
		if i >= n:
			e -= x[i - n] * x[i - n]
		most = maxf(most, e)
	return -0.691 + 10.0 * log(2.0 * most / n + 1e-12) / log(10.0)


## A second-order filter: b and a as written, both divided by a[0] here.
static func _biquad(x: PackedFloat64Array, b: Array, a: Array) -> PackedFloat64Array:
	var b0: float = b[0] / a[0]
	var b1: float = b[1] / a[0]
	var b2: float = b[2] / a[0]
	var a1: float = a[1] / a[0]
	var a2: float = a[2] / a[0]
	var y := PackedFloat64Array()
	y.resize(x.size())
	var x1 := 0.0
	var x2 := 0.0
	var y1 := 0.0
	var y2 := 0.0
	for i in x.size():
		var v := b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
		x2 = x1
		x1 = x[i]
		y2 = y1
		y1 = v
		y[i] = v
	return y


func _ok(cond: bool, what: String) -> void:
	checks += 1
	if not cond:
		failed += 1
		print("FAIL: ", what)
	elif verbose:
		print("ok: ", what)


func _eq(got: Variant, want: Variant, what: String) -> void:
	_ok(got == want, what if got == want else "%s (got %s, want %s)" % [what, str(got), str(want)])
