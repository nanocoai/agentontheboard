extends Node
## Checks the Game Master's commentary as captions over the match (SoccerCaptions). The lines are made here in the
## feed's shape (`commentary.lines`: {moment, text}): lines_for picks the key moments as the server does and words
## them as its template does, a fact with a short word after some ("Goal! Ana scores for Reds: 1–0. What a strike!"),
## on the engine's match; the soccer demo's two matches play with their own lines (the server's template's).
## - Reading: each line is about its moment by its place in the timeline (moments this app does not read count too),
##   at most one a moment and 20 a match; lines of another shape, about no moment or with nothing to see are left
##   out. A match without lines shows none, and the HUD's own lines as before; a match with lines shows its lines
##   instead, and the HUD's own line only for the replay and for a moment with no line of the Game Master's.
## - Played through on a desktop, upright phones, a sideways phone, phones with a safe area (notched and island
##   iPhones held sideways, an Android phone's cutout) and iPads held sideways (their status bar and home bar), and the
##   demo's first match also in the soccer club (its own pitch, players and crowd, as a user sees it) on phones with a
##   safe area: every line shows once, in order, when
##   its moment plays and never before (a goal's with the goal in the score, the end's at the end, a wide shot's once
##   the ball is out, no score in it ahead of the score shown); never over the ball, the scorer, the player it is
##   about, the player up close, the score, the controls, a card or the HUD's own lines; readable (never under 15
##   points, at most 4 rows, inside the safe area); calm (it fades in and out, never pops up nor goes at once, moves
##   once at most) and long enough to read; its whole time unless a newer line comes or, once read, it makes way for
##   what comes under it.
## - Seek and skip clear it at once; then only the line of a moment played after shows, never a burst of those jumped
##   over; skipping a replay too.
## - Half speed (the same reading time), a pause (it stays), the replays, and a live match catching up at 1.25x.
## - New lines while the match is live: the caption on screen finishes as it was, no flicker; the next is the new
##   line; a waiting line takes its new words. Two lines due at the same time show one after the other, in order.
## - Two sentences break between them when the line takes more than a row (an initial ends one only before a capital);
##   a word wider than a row breaks inside it (a Chinese or Japanese line); a right-to-left line has its rows and mark
##   on the right.
## - Right-to-left names (Hebrew, Arabic) in a line of more rows: each row shows its words in the order the text server
##   gives them in the whole sentence, so no score turns around (3–2 never reads 2–3), also in a row that starts with
##   such a name or in the middle of one.
## - The look ahead past AHEAD is made a few steps a frame (BUDGET): never more in a frame of a whole match.
## - A caption's box draws while it shows and none is left once it ends; its mark is one mesh a size, made once (the
##   captions draw again in every frame: no new GL objects in a frame).
## After an import:
##   Godot --headless --path client res://tests/test_soccer_captions.tscn [-- --verbose]

const DT := 1.0 / 30.0
# [its size in points, the 3D's pixels, its safe area's insets in points (left, top, right, bottom)]
const SCREENS := {"a desktop": [Vector2i(1600, 900), Vector2i(1600, 900), Vector4.ZERO],
	"an upright phone": [Vector2i(412, 915), Vector2i(1082, 2402), Vector4.ZERO],
	"a small upright phone": [Vector2i(360, 780), Vector2i(1080, 2340), Vector4.ZERO],
	"a sideways phone": [Vector2i(915, 412), Vector2i(2402, 1082), Vector4.ZERO],
	"a notched phone held sideways": [Vector2i(844, 390), Vector2i(2532, 1170), Vector4(47, 0, 47, 21)],
	"a small notched phone held sideways": [Vector2i(812, 375), Vector2i(2436, 1125), Vector4(44, 0, 44, 21)],
	"an island phone held sideways": [Vector2i(874, 402), Vector2i(2622, 1206), Vector4(62, 0, 62, 21)],
	"an Android phone held sideways, with a cutout": [Vector2i(800, 360), Vector2i(2400, 1080), Vector4(30, 0, 0, 0)],
	"an iPad held sideways": [Vector2i(1180, 820), Vector2i(2360, 1640), Vector4(0, 24, 0, 20)],
	"an iPad Pro held sideways": [Vector2i(1210, 834), Vector2i(2420, 1668), Vector4(0, 24, 0, 20)]}
const SHORT := ["What a strike!", "The crowd loves it.", "Superb hands.", "So close!", "Lovely build-up."]

var checks := 0
var failed := 0
var verbose := false
var people := {}


func _ready() -> void:
	verbose = OS.get_cmdline_user_args().has("--verbose")
	_ok(Feed.load_file("res://demo/soccer.json") == OK, "the soccer demo loads")
	for p: Dictionary in Feed.snapshot.get("people", []):
		people[String(p.get("id", ""))] = p
	var engine := _engine()
	var demo1 := SoccerWatch.find_match("wk_20300105T1000Z")
	var demo2 := SoccerWatch.find_match("wk_20300102T1930Z")
	_ok(not engine.is_empty() and not demo1.is_empty() and not demo2.is_empty(), "the engine's match and the demo's two")
	_ok(not SoccerCaptions.read_lines(demo1, SoccerTimeline.from_dict(demo1, people)).is_empty() and
		not SoccerCaptions.read_lines(demo2, SoccerTimeline.from_dict(demo2, people)).is_empty(),
		"the demo's matches have their own lines (the server's)")
	# a frame after each part: a watch's casts leave calls for the next frame, and a freed watch goes then
	_read(engine)
	await get_tree().process_frame
	_without(engine)
	await get_tree().process_frame
	# the engine's match with this test's lines (some with a short word after the fact) on the plain screens, a
	# notched one and the iPads (its last goal's caption moved twice there: it keeps its second place); the demo's with
	# their own (the server's) on a desktop, an upright phone and those with a safe area
	var plain := ["a desktop", "an upright phone", "a small upright phone", "a sideways phone",
		"a notched phone held sideways", "an iPad held sideways", "an iPad Pro held sideways"]
	var safe := ["a desktop", "an upright phone", "a notched phone held sideways", "a small notched phone held sideways",
		"an island phone held sideways", "an Android phone held sideways, with a cutout", "an iPad held sideways"]
	for run: Array in [[_with_lines(engine), plain], [demo1, safe], [demo2, safe]]:
		for screen: String in run[1]:
			_played(run[0], screen)
			await get_tree().process_frame
	# the demo's first match in its soccer club, as a user sees it, on phones held sideways with a safe area
	var club := await _club()
	if club != null:
		for screen: String in ["a notched phone held sideways", "a small notched phone held sideways",
				"an Android phone held sideways, with a cutout"]:
			_played(demo1, screen, club)
			await get_tree().process_frame
		club.queue_free()
		await get_tree().process_frame
	for part: Callable in [_seek_skip.bind(_with_lines(demo1)), _speeds.bind(_with_lines(demo1)), _live.bind(demo1),
			_changes.bind(demo1), _same_time.bind(engine), _wrapping.bind(_with_lines(demo1)),
			_text.bind(_with_lines(demo1)), _row_order.bind(demo1)]:
		part.call()
		await get_tree().process_frame
	await _redraw(_with_lines(demo1))
	Layout.insets = Vector4.ZERO
	Layout.force(false)
	print("test_soccer_captions: %d checks, %d failed" % [checks, failed])
	get_tree().quit(1 if failed > 0 else 0)


# --- the lines --------------------------------------------------------------------------------------------------------

func _engine() -> Dictionary:
	var f := FileAccess.open("res://tests/soccer_engine_match.json", FileAccess.READ)
	if f == null:
		return {}
	return JSON.parse_string(f.get_as_text())


## The match with lines (`ai`: the AI's words for the same moments).
func _with_lines(md: Dictionary, ai := false) -> Dictionary:
	var out := md.duplicate(true)
	out["commentary"] = {"lines": lines_for(SoccerTimeline.from_dict(md, people), ai)}
	return out


## Lines as the server picks them: the start, each goal, half time and the end; then, while there is room (20) and
## each is 5 s of the timeline from the others, saves and the second half's kickoff, then shots that went wide. Each
## a fact (names, the score as the server says it: the scoring side's first, "2–1 to Reds", "level at 1–1", home
## first at half time), some with a short word after it; with `ai`, other short words (the AI's).
static func lines_for(tl: SoccerTimeline, ai := false) -> Array:
	var picked: Array[SoccerTimeline.Moment] = []
	var first := true
	for m in tl.moments:
		if (m.kind == "kickoff" and first) or m.kind in ["goal", "half_time", "end"]:
			picked.append(m)
		if m.kind == "kickoff":
			first = false
	for kinds: Array in [["save", "kickoff2"], ["wide"]]:
		for m in tl.moments:
			if picked.size() >= 20:
				break
			var k := m.kind
			if k == "kickoff" and m.t > 1.0 and absf(m.t - tl.second_kickoff) < 0.05:
				k = "kickoff2"
			if k == "shot" and m.result == "wide":
				k = "wide"
			if not k in kinds:
				continue
			var room := true
			for p in picked:
				room = room and absf(p.t - m.t) >= 5.0
			if room:
				picked.append(m)
	picked.sort_custom(func(a: SoccerTimeline.Moment, b: SoccerTimeline.Moment) -> bool: return a.index < b.index)
	var out: Array = []
	var n := 0
	for m in picked:
		var who := tl.player(m.by).name if tl.player(m.by) != null else ""
		var sc := tl.score_at(m.t)
		var home := tl.teams[0].name
		var away := tl.teams[1].name
		var side := tl.teams[maxi(0, m.side)].name
		var word: String = " " + String(SHORT[(n + (2 if ai else 0)) % SHORT.size()]) if (n % 2 == 0) != ai else ""
		var said := _score_said(tl, sc)
		var text := ""
		match m.kind:
			"kickoff":
				text = "Kickoff! %s against %s, and %s gets us going." % [home, away, who] if m.t < 1.0 else \
					"Back under way for the second half, %s." % said
			"goal":
				# the scorer's side first when it leads, as the server's template says it
				var leads := (sc[0] > sc[1] and m.side == 0) or (sc[1] > sc[0] and m.side == 1)
				var score := "%d–%d" % [maxi(sc[0], sc[1]), mini(sc[0], sc[1])] if leads else said
				text = "Goal! %s scores for %s: %s.%s" % [who, side, score, word]
			"save":
				text = "Great save by %s.%s" % [who, word] if n % 3 != 1 else \
					"A wonderful save from %s, diving low to keep the shot out of the corner of the net.%s" % [who, word]
			"shot":
				text = "%s shoots for %s. Just wide.%s" % [who, side, word]
			"half_time":
				text = "Half time: %s %d–%d %s." % [home, sc[0], sc[1], away]
			"end":
				text = ("Full time: %s beat %s %d–%d!%s" % [home if sc[0] > sc[1] else away, away if sc[0] > sc[1] else home,
					maxi(sc[0], sc[1]), mini(sc[0], sc[1]), word]) if sc[0] != sc[1] else \
					"Full time: %s and %s draw %d–%d.%s" % [home, away, sc[0], sc[1], word]
		n += 1
		out.append({"moment": m.index, "text": text})
	return out


## A score as the server's template says it: "2–1 to Reds" (the side ahead first), "level at 1–1".
static func _score_said(tl: SoccerTimeline, sc: PackedInt32Array) -> String:
	if sc[0] == sc[1]:
		return "level at %d–%d" % [sc[0], sc[1]]
	if sc[0] > sc[1]:
		return "%d–%d to %s" % [sc[0], sc[1], tl.teams[0].name]
	return "%d–%d to %s" % [sc[1], sc[0], tl.teams[1].name]


## Reading the lines: by their moment's place in the feed's timeline, as sent; the rest left out.
func _read(engine: Dictionary) -> void:
	var tl := SoccerTimeline.from_dict(engine, people)
	var sent := lines_for(tl)
	var read := SoccerCaptions.read_lines(_with_lines(engine), tl)
	var same := read.size() == sent.size()
	for l: Dictionary in sent:
		same = same and String(read.get(int(l.moment), "")) == String(l.text)
	_ok(same, "the lines as sent, by their moment (%d lines)" % read.size())
	# a moment this app does not read (another kind) still counts in the places: the lines after it keep theirs
	var odd := engine.duplicate(true)
	(odd.timeline as Array).insert(3, {"kind": "foul", "t": float(odd.timeline[2].t), "side": "home", "by": "x"})
	var tl2 := SoccerTimeline.from_dict(odd, people)
	var goal_at := -1
	for i in (odd.timeline as Array).size():
		if String(odd.timeline[i].kind) == "goal":
			goal_at = i
			break
	odd["commentary"] = {"lines": [{"moment": 3, "text": "About a foul."}, {"moment": goal_at, "text": "A goal!"}]}
	var r2 := SoccerCaptions.read_lines(odd, tl2)
	var goal_m: SoccerTimeline.Moment = null
	for m in tl2.moments:
		if m.index == goal_at:
			goal_m = m
	_ok(r2.size() == 1 and r2.has(goal_at) and goal_m != null and goal_m.kind == "goal",
		"a moment of a kind this app does not read keeps its place: the goal's line is the goal's (%s)" % [r2])
	# the rest: not a whole number, out of the timeline, no words, not text, twice the same moment, past 20
	var n := (engine.timeline as Array).size()
	var bad := engine.duplicate(true)
	bad["commentary"] = {"lines": [{"moment": 1.5, "text": "half"}, {"moment": -1, "text": "before"},
		{"moment": n, "text": "after"}, {"moment": "2", "text": "a string"}, {"moment": 4, "text": "   "},
		{"moment": 5, "text": 7}, {"moment": 6}, {"text": "no moment"}, "a line", {"moment": 7, "text": " Two\n  rows  "},
		{"moment": 7, "text": "again"}]}
	var r3 := SoccerCaptions.read_lines(bad, tl)
	_eq(r3, {7: "Two rows"}, "lines of another shape or about no moment left out; one a moment; spaces as one")
	# nothing to see: no-break spaces, zero-width spaces and joiners, a byte-order mark, a mark alone, the Hangul filler
	var blank := engine.duplicate(true)
	blank["commentary"] = {"lines": [{"moment": 1, "text": "  "}, {"moment": 2, "text": "​‌‍"},
		{"moment": 3, "text": "﻿ ⁠"}, {"moment": 4, "text": "́"}, {"moment": 5, "text": "ㅤㅤ"},
		{"moment": 6, "text": " 　​"}, {"moment": 7, "text": "​Goal! Ana"},
		{"moment": 8, "text": "⚽"}]}
	_eq(SoccerCaptions.read_lines(blank, tl), {7: "​Goal! Ana", 8: "⚽"},
		"a line with nothing to see is left out (no-break or zero-width spaces only, invisible characters, a filler)")
	var many := engine.duplicate(true)
	var ls: Array = []
	for i in 30:
		ls.append({"moment": i, "text": "Line %d." % i})
	many["commentary"] = {"lines": ls}
	var r4 := SoccerCaptions.read_lines(many, tl)
	_ok(r4.size() == 20 and r4.has(0) and r4.has(19) and not r4.has(20), "at most 20 lines, the first 20")
	_eq(SoccerCaptions.read_lines(engine, tl), {}, "no commentary: no lines")
	var empty := engine.duplicate(true)
	empty["commentary"] = {"lines": []}
	_eq(SoccerCaptions.read_lines(empty, tl), {}, "no lines in it: none")
	empty["commentary"] = "lines"
	_eq(SoccerCaptions.read_lines(empty, tl), {}, "commentary of another shape: none")
	var long := SoccerCaptions.clean("word ".repeat(60))
	_ok(long.length() <= SoccerCaptions.MAX_CHARS and long.ends_with("…"), "a line too long is cut at a word")
	# when each shows: a goal's at the goal (the ball in the net), a wide shot's once the ball is out over the line,
	# after the shot and before what comes next; every other at its moment's time
	var w := _watch(_with_lines(engine), SCREENS["a desktop"])
	var at_ok := true
	var wide := 0
	for m in w.tl.moments:
		var at := w.captions.due_at(m)
		if m.kind == "shot" and m.result == "wide":
			var miss := INF
			for h: Dictionary in w.plan.hints:
				if String(h.kind) == "miss" and float(h.t) >= m.t:
					miss = minf(miss, float(h.t))
			at_ok = at_ok and absf(at - miss) < 0.001 and at > m.t
			wide += 1
		elif m.kind != "shot":
			at_ok = at_ok and at == m.t
	_ok(at_ok and wide > 0, "a line shows at its moment, a wide shot's when the ball goes out (%d wide shots)" % wide)
	var goal_ok := true
	for m in w.tl.goals():
		var b := w.plan.ball(w.captions.due_at(m))
		goal_ok = goal_ok and absf(b.x) >= w.plan.L - 0.05
	_ok(goal_ok, "a goal's line when the ball is over the goal line")
	w.queue_free()


## A match without lines: no caption ever, and the HUD's own lines as today (the goal's, then the replay's). With
## lines: the captions, and the HUD's own line only where no caption says the same: the replay's on every replay, and
## a moment's that has no line of the Game Master's (a save's here).
func _without(engine: Dictionary) -> void:
	for with: bool in [false, true]:
		var md := _with_lines(engine) if with else engine
		var w := _watch(md, SCREENS["a desktop"])
		var g: SoccerTimeline.Moment = w.tl.goals()[0]
		w.seek(g.t - 1.0)
		var said: Array[String] = []
		var shown := 0
		var steps := 0
		while steps < 800 and (w.t < g.t + 1.0 or w.in_replay() or not said.has("Replay")) and w.t < w.plan.t1:
			_tick(w)
			steps += 1
			for l: Dictionary in w.hud.lines:
				var text := String(l.text)
				if not said.has(text) and not w.lines_for_you().has(text):   # (the viewer's own player: test_soccer_match)
					said.append(text)
			if not w.captions.caption().is_empty():
				shown += 1
		var who := w.tl.player(g.by).name
		var sc := w.tl.score_at(g.t)
		if with:
			_ok(shown > 0 and said == ["Replay"],
				"with lines: the goal's caption, and the HUD's line only for the replay, not for the goal (%s)" % [said])
		else:
			_ok(not w.captions.has_lines() and shown == 0, "without lines: no caption")
			_eq(said, ["Goal! %s  %d – %d" % [WorldWords.name_in(who), sc[0], sc[1]], "Replay"], "without lines: the HUD's lines as today")
		w.queue_free()
	# a moment with no line of the Game Master's: its HUD line shows (the first save's, its line taken out); one with a
	# line: none (the second save's)
	var md2 := _with_lines(engine)
	var tl := SoccerTimeline.from_dict(md2, people)
	var saves: Array[SoccerTimeline.Moment] = []
	var line_of := SoccerCaptions.read_lines(md2, tl)
	for m in tl.moments:
		if m.kind == "save" and line_of.has(m.index):
			saves.append(m)
	_ok(saves.size() >= 2, "the engine's match has two saves with lines (%d)" % saves.size())
	if saves.size() < 2:
		return
	var save := saves[0]
	var lined := saves[1]
	md2["commentary"] = {"lines": ((md2.commentary as Dictionary).lines as Array).filter(
		func(l: Dictionary) -> bool: return int(l.moment) != save.index)}
	var w2 := _watch(md2, SCREENS["a desktop"])
	var heard := {}
	for m: SoccerTimeline.Moment in [save, lined]:
		w2.seek(m.t - 0.5)
		var said2: Array[String] = []
		for k in 30:
			_tick(w2)
			for l: Dictionary in w2.hud.lines:
				if not said2.has(String(l.text)) and not w2.lines_for_you().has(String(l.text)):
					said2.append(String(l.text))
		heard[m.index] = said2
	var who2 := w2.tl.player(save.by).name
	_ok(heard[save.index] == ["Saved by %s" % WorldWords.name_in(who2)] and (heard[lined.index] as Array).is_empty(),
		"with lines: a save with no line of the Game Master's has the HUD's line, one with a line has none (%s)" % [heard])
	w2.queue_free()


# --- playing ----------------------------------------------------------------------------------------------------------

## A watch at a screen's size ([its size in points, the 3D's pixels, the safe area's insets]; each but the desktop has the
## phone layout, as in the app), the match open: on the watch's own pitch, or in `club` (the soccer club's pitch, its
## players and crowd).
func _watch(md: Dictionary, screen: Array, opts := {}, club: Node3D = null) -> SoccerWatch:
	var pts: Vector2i = screen[0]
	Layout.insets = screen[2] if screen.size() > 2 else Vector4.ZERO
	Layout.force(screen != SCREENS["a desktop"], pts.x > pts.y)
	var w := SoccerWatch.new()
	if club != null:
		w.office = club
	add_child(w)
	w.vp.size = screen[1]
	for c: Control in [w.hud, w.captions, w.tags]:
		c.set_anchors_preset(Control.PRESET_TOP_LEFT)
		c.size = Vector2(pts)
	var o := opts.duplicate()
	o["match"] = md
	o["defer"] = false
	w.open(o)
	return w


## A frame of the watch, and of its HUD (its lines over the controls age and go, as in the app).
func _tick(w: SoccerWatch) -> void:
	w._process(DT)
	w.hud._process(DT)


## The whole match played at 1/30 s, every frame checked (_frame_check), then what each line did; in `club` when one
## is given.
func _played(md: Dictionary, screen: String, club: Node3D = null) -> void:
	var w := _watch(md, SCREENS[screen], {}, club)
	if club != null:
		_ok(w.club == club, "%s in the soccer club on %s: it plays on the club's pitch" % [w.tl.id, screen])
	var tag := "%s%s on %s:" % [w.tl.id, "" if club == null else " in the soccer club", screen]
	var rec := _record()
	while (w.t < w.plan.t1 - 0.01 or w.in_replay()) and rec.frames < 20000:
		_tick(w)
		_frame_check(w, rec)
	_verdict(w, rec, tag)
	w.queue_free()


## The demo feed's soccer club with its people in place (SportWorld.is_crowd_ready), for a watch to open in; null
## when it does not load.
func _club() -> Node3D:
	var club := WorldTheme.instantiate(Feed.office()) as Node3D
	add_child(club)
	var t0 := Time.get_ticks_msec()
	while not bool(club.call("is_crowd_ready")) and Time.get_ticks_msec() - t0 < 90000:
		await get_tree().process_frame
	var ready := bool(club.call("is_crowd_ready"))
	_ok(ready and SoccerWatch.club_of(club) != null, "the soccer club loads with its people, a pitch to play on")
	if ready:
		return club
	club.queue_free()
	return null


func _record() -> Dictionary:
	return {"frames": 0, "order": [], "full": {}, "early": [], "covered": [], "fixed": [], "small": 0.0, "rows": 0,
		"outside": 0, "pops": 0, "drops": [], "moves": 0, "last": {}, "last_alpha": 0.0, "texts": {}, "line": -1,
		"age": 0.0, "hold": 0.0, "lives": {}, "places": {}, "moved": {}, "state": "", "made_way": {}, "made": 0}


## One frame's checks of the caption on screen: its time come, nothing under it, readable; and what it did.
func _frame_check(w: SoccerWatch, rec: Dictionary) -> void:
	rec.frames = int(rec.frames) + 1
	rec.made = maxi(int(rec.made), w.captions._made)
	# each line's time on screen, and whether a newer line ended it, or it made way (it started to go or to move while
	# shown because something comes under it soon: the place is clear for less than AHEAD)
	var li := int(w.captions.cap.get("index", -1))
	if li != int(rec.line):
		if int(rec.line) >= 0:
			rec.lives[int(rec.line)] = {"age": rec.age, "hold": rec.hold, "newer": li >= 0}
		rec.line = li
		rec.hold = float(w.captions.cap.get("hold", 0.0))
		rec.state = ""
	if li >= 0:
		rec.age = float(w.captions.cap.age)
		var st := w.captions.state
		if st in ["out", "move"] and String(rec.state) in ["in", "on"]:
			# what the captions found this frame (asked again, as they leave it for the next frame)
			var short := w.captions._short
			if w.captions._clear_for(String(w.captions.cap.place), SoccerCaptions.AHEAD) < SoccerCaptions.AHEAD:
				rec.made_way[li] = true
			w.captions._short = short
		rec.state = st
	var c := w.captions.caption()
	var last: Dictionary = rec.last
	var a := float(c.get("alpha", 0.0))
	if c.is_empty():
		if not last.is_empty() and float(rec.last_alpha) > 0.5:
			# gone at once (something came under it)
			(rec.drops as Array).append("%d at %.2f" % [int(last.index), w.t])
		rec.last = {}
		rec.last_alpha = 0.0
		return
	var i := int(c.index)
	var order: Array = rec.order
	if order.is_empty() or int(order[-1]) != i:
		order.append(i)
		if a > DT / SoccerCaptions.IN + 0.01:
			rec.pops = int(rec.pops) + 1
	elif a - float(rec.last_alpha) > DT / SoccerCaptions.IN + 0.01:
		rec.pops = int(rec.pops) + 1
	var places: Dictionary = rec.places
	if places.has(i) and String(places[i]) != String(c.place):
		rec.moves = int(rec.moves) + 1
		rec.moved[i] = int(rec.moved.get(i, 0)) + 1
	places[i] = String(c.place)
	rec.texts[i] = String(c.text)
	if a >= 0.99:
		rec.full[i] = float(rec.full.get(i, 0.0)) + DT
	# its time has come: the clock is at its moment (a goal's in the score, the end's at the end), and no score in it
	# is ahead of the score shown
	var line: Dictionary = {}
	for d in w.captions.due:
		if int(d.index) == i:
			line = d
	var now := w.score_time()
	var sc := w.hud.score_shown()
	var early := line.is_empty() or float(line.at) > now + 0.0001
	if String(line.get("kind", "")) == "end":
		early = early or w.tl.phase_at(now) != "end"
	for m in _scores_in(String(c.text), w.tl):
		early = early or m[0] > sc[0] or m[1] > sc[1]
	if early:
		(rec.early as Array).append("%d at %.2f (%s)" % [i, now, c.text])
	# nothing under it: the ball, the players who matter, the score, the controls, a card, the HUD's own lines
	var r: Rect2 = c.rect
	for b: Rect2 in _screen_boxes(w):
		if r.intersects(b):
			(rec.covered as Array).append("%d at %.2f %s over %s (%s)" % [i, now, r, b, w.director.shot])
			break
	var kept := w.hud.kept_clear()
	for k: String in ["score", "controls", "card"]:
		if (kept[k] as Rect2).has_area() and r.intersects(kept[k]):
			(rec.fixed as Array).append("%d at %.2f over the %s" % [i, now, k])
	var said := PackedStringArray()
	for l: Dictionary in w.hud.lines:
		said.append(String(l.text))
	for b: Rect2 in w.hud.lines_px(said):
		if r.intersects(b):
			(rec.fixed as Array).append("%d at %.2f over the HUD's line (%s)" % [i, now, said])
	# readable: inside the safe area
	if float(c.size) < SoccerCaptions.MIN_PT:
		rec.small = -1.0
	rec.rows = maxi(int(rec.rows), (c.rows as PackedStringArray).size())
	var ins := Layout.insets
	var safe := Rect2(ins.x, ins.y, w.captions.size.x - ins.x - ins.z, w.captions.size.y - ins.y - ins.w)
	if not safe.encloses(r):
		rec.outside = int(rec.outside) + 1
	rec.last = c
	rec.last_alpha = a


func _verdict(w: SoccerWatch, rec: Dictionary, tag: String) -> void:
	var want: Array = []
	for d in w.captions.due:
		want.append(int(d.index))
	var order: Array = rec.order
	_eq(order, want, "%s every line shows once, in order" % tag)
	var early: Array = rec.early
	_ok(early.is_empty(), "%s never before its moment, nor a score ahead of the one shown %s" % [tag, early.slice(0, 3)])
	var covered: Array = rec.covered
	_ok(covered.is_empty(), "%s never over the ball, the scorer or the player it is about (%d frames) %s" % [tag,
		covered.size(), covered.slice(0, 3)])
	var fixed: Array = rec.fixed
	_ok(fixed.is_empty(), "%s never over the score, the controls, a card or the HUD's own lines %s" % [tag,
		fixed.slice(0, 3)])
	_ok(float(rec.small) >= 0.0 and int(rec.rows) <= SoccerCaptions.MAX_ROWS and int(rec.outside) == 0,
		"%s readable: at least %d points, at most %d rows (%d), inside the safe area" % [tag, SoccerCaptions.MIN_PT,
		SoccerCaptions.MAX_ROWS, rec.rows])
	_ok(int(rec.pops) == 0, "%s calm: each fades in, none pops up (%d)" % [tag, rec.pops])
	_ok((rec.drops as Array).is_empty(), "%s calm: each fades out, none goes at once %s" % [tag, rec.drops])
	var most := 0
	for i: int in rec.moved:
		most = maxi(most, int(rec.moved[i]))
	_ok(most <= 1, "%s calm: a caption moves once at most, fading out and in (%s)" % [tag, rec.moved])
	# its whole time on screen (READ_CPS, HOLD_MIN to HOLD_MAX), unless a newer line came or, once read, it made way for
	# something coming under it; near its end it may go a little sooner (SHOW_MIN at most) rather than move
	var cut: Array = []
	var made_way := 0
	for i: int in rec.lives:
		var l: Dictionary = rec.lives[i]
		if bool(l.newer) or float(l.age) >= float(l.hold) - SoccerCaptions.SHOW_MIN:
			continue
		if rec.made_way.has(i) and float(rec.full.get(i, 0.0)) >= SoccerCaptions.READ_MIN - SoccerCaptions.IN - 0.05:
			made_way += 1
			continue
		cut.append("%d: %.2f s of %.2f" % [i, l.age, l.hold])
	_ok(cut.is_empty(), "%s each stays its whole time unless a newer line comes or, once read, it makes way %s" % [tag,
		cut])
	_ok(int(rec.made) <= SoccerCaptions.BUDGET, "%s the look ahead takes %d steps in a frame at most (%d)" % [tag,
		SoccerCaptions.BUDGET, rec.made])
	# long enough to read: whole for its time, or until the next line once read (READ_MIN with a fade-in); every line
	# shown
	var least := INF
	var least_at := ""
	for i: int in order:
		var text := String(rec.texts[i])
		var hold := clampf(1.4 + text.length() / SoccerCaptions.READ_CPS, SoccerCaptions.HOLD_MIN, SoccerCaptions.HOLD_MAX)
		var need := minf(hold, SoccerCaptions.READ_MIN) - SoccerCaptions.IN - 0.05
		var k := float(rec.full.get(i, 0.0)) / need
		if k < least:
			least = k
			least_at = "%d: %.2f s of %.2f" % [i, rec.full.get(i, 0.0), need]
	_ok(least >= 1.0, "%s long enough to read (%s)" % [tag, least_at])
	if verbose:
		print("  %s %d lines, %d moves, %d made way once read, %d frames, least read %s" % [tag, order.size(), rec.moves,
			made_way, rec.frames, least_at])


## The scores in a line, as [home, away], read as the server's template writes them: "2–1 to Reds" (that side's
## first), "Half time: Reds 1–0 Blues" (between the two names), "Reds beat Blues 3–2" (the winner's first), "level at
## 1–1" and "draw 1–1", else the side the line names first ("Goal! Eli scores for Blues: 1–0": the scorer's side, ahead).
static func _scores_in(line: String, tl: SoccerTimeline) -> Array:
	var text := _shown_words(line)   # the names in it are isolated (WorldWords.name_in), maybe a direction mark in front
	var out: Array = []
	var home := tl.teams[0].name
	var away := tl.teams[1].name
	var re := RegEx.create_from_string("(\\d+)–(\\d+)")
	for m in re.search_all(text):
		var x := int(m.get_string(1))
		var y := int(m.get_string(2))
		var before := text.left(m.get_start())
		var after := text.substr(m.get_end())
		var first := home
		if after.begins_with(" to "):
			first = away if after.substr(4).begins_with(away) else home
		elif before.contains(" beat "):
			first = away if before.contains(away + " beat ") else home
		elif before.ends_with(home + " ") and after.begins_with(" " + away):
			first = home
		elif before.ends_with(away + " ") and after.begins_with(" " + home):
			first = away
		elif x != y:
			var h := before.find(home)
			var a := before.find(away)
			first = away if a >= 0 and (h < 0 or a < h) else home
		out.append([x, y] if first == home else [y, x])
	return out


## What must show, as the camera draws it, in the captions' pixels: the ball, the player the line is about, a goal's
## scorer from just before the goal until its replay ends, the player up close; each player from their feet to their
## tag's point, a body wide, with their tag's pill.
func _screen_boxes(w: SoccerWatch) -> Array[Rect2]:
	var out: Array[Rect2] = []
	var k := Vector2(w.captions.size) / Vector2(w.vp.size)
	var right := w.cam.global_transform.basis.x
	var b := w.view.ball.global_position
	if not w.cam.is_position_behind(b):
		var c := w.cam.unproject_position(b) * k
		var r := c.distance_to(w.cam.unproject_position(b + right * SoccerPlan.BALL_R) * k)
		out.append(Rect2(c - Vector2(r, r), Vector2(r, r) * 2.0))
	var who: Array[int] = []
	if not w.captions.cap.is_empty():
		who.append(w.plan.index_of(String(w.captions.cap.by)))
	for m in w.tl.goals():
		if w.score_time() >= m.t - 1.0 and w.score_time() < m.t + w.close_for(m.t) + 1.0:
			who.append(w.plan.index_of(m.by))
	if w.in_replay():
		who.append(w.plan.index_of((w.replay.goal as SoccerTimeline.Moment).by))
	if w.director.shot == "close":
		who.append(w.director.subject)
	var pills := w.tags.pills()
	for i in who:
		if i < 0:
			continue
		var rig: SoccerMatchView.Rig = w.view.rigs[i]
		var box := Rect2()
		var first := true
		for p: Vector3 in [rig.root.global_position, w.view.tag_point(rig)]:
			for s: float in [-0.45, 0.45]:
				var q3 := p + right * s
				if w.cam.is_position_behind(q3):
					continue
				var q := w.cam.unproject_position(q3) * k
				box = Rect2(q, Vector2.ZERO) if first else box.expand(q)
				first = false
		if not first:
			out.append(box)
		for pill: Dictionary in pills:
			if int(pill.i) == i:
				out.append(pill.rect as Rect2)
	return out


# --- seek, skip, speeds, live ----------------------------------------------------------------------------------------

## Seek and skip: the caption goes at once, and then only lines of moments played after the jump show, the first of
## them first (no burst of the ones jumped over).
func _seek_skip(md: Dictionary) -> void:
	var w := _watch(md, SCREENS["a desktop"])
	var due := w.captions.due
	var points: Array[float] = []
	for d in due.slice(0, 8):
		points.append_array([float(d.at) - 0.05, float(d.at) + 0.05, float(d.at) + 1.5])
	var cleared := true
	var had := 0
	var first_after := true
	var past := 0
	var where := ""
	for s in points:
		# a caption on screen first: play into the line before the point
		w.seek(maxf(w.plan.t0, s - 3.0))
		for k in 60:
			_tick(w)
		had += 0 if w.captions.caption().is_empty() else 1
		w.seek(s)
		cleared = cleared and w.captions.caption().is_empty() and w.captions.next.is_empty()
		var want := -1
		for d in due:
			if float(d.at) > w.t:
				want = int(d.index)
				break
		var seen: Array = []
		var steps := 0
		while steps < 240 and w.t < w.plan.t1:
			_tick(w)
			steps += 1
			var c := w.captions.caption()
			if not c.is_empty() and (seen.is_empty() or int(seen[-1]) != int(c.index)):
				seen.append(int(c.index))
		if not seen.is_empty() and int(seen[0]) != want:
			first_after = false
			where = "after a seek to %.2f: %s, want %d" % [s, seen, want]
		for i: int in seen:
			for d in due:
				if int(d.index) == i and float(d.at) <= s:
					past += 1
	_ok(cleared and had >= points.size() / 3, "seek: the caption goes at once, and nothing waits (%d on screen)" % had)
	_ok(first_after, "seek: the first caption after it is the first line due after it %s" % where)
	_ok(past == 0, "seek: no line due before it shows, no burst of the lines jumped over (%d)" % past)
	# skip to the next highlight: only lines after it; the goal's at the goal
	var g: SoccerTimeline.Moment = w.tl.goals()[0]
	w.seek(w.plan.t0)
	w.skip()
	var from := w.t
	var seen2: Array = []
	var goal_line := -1
	while w.t < g.t + 2.0 and w.t < w.plan.t1:
		_tick(w)
		var c := w.captions.caption()
		if not c.is_empty() and (seen2.is_empty() or int(seen2[-1]) != int(c.index)):
			seen2.append(int(c.index))
			if int(c.index) == g.index:
				goal_line = int(c.index)
	var after_only := true
	for i: int in seen2:
		for d in due:
			if int(d.index) == i:
				after_only = after_only and float(d.at) > from
	_ok(after_only and goal_line == g.index, "skip: only lines after it show, the goal's at the goal (%s)" % [seen2])
	# skip out of a replay: the caption goes; the lines of the time jumped over never show
	while not w.in_replay() and w.t < w.plan.t1:
		_tick(w)
	var rep_t := w.t
	w.skip()
	var gone := w.captions.caption().is_empty()
	var jumped := w.t
	var later_ok := true
	for k in 150:
		_tick(w)
		var c := w.captions.caption()
		if not c.is_empty():
			for d in due:
				if int(d.index) == int(c.index):
					later_ok = later_ok and (float(d.at) > jumped or float(d.at) <= rep_t)
	_ok(gone and later_ok, "skip out of a replay: the caption goes, no line of the time jumped over shows")
	# back 10 s: the lines in it come again as the clock passes them (as the HUD's lines do)
	var d0: Dictionary = due[1]
	w.seek(float(d0.at) + 2.0)
	w.seek(w.t - 10.0)
	var again := false
	for k in 400:
		_tick(w)
		again = again or int(w.captions.caption().get("index", -1)) == int(d0.index)
	_ok(again, "back 10 s: a line in it shows again as the clock passes it")
	w.queue_free()


## Half speed reads the same in real time; a pause holds the caption; a replay shows no line of its own.
func _speeds(md: Dictionary) -> void:
	for speed: float in [1.0, 0.5]:
		var w := _watch(md, SCREENS["a desktop"], {"speed": speed})
		var g: SoccerTimeline.Moment = w.tl.goals()[0]
		w.seek(g.t - 1.0)
		var on := 0.0
		var at := -1.0
		var early := false
		var steps := 0
		var real := true
		var hold := 0.0
		var age := 0.0
		while (on == 0.0 or int(w.captions.cap.get("index", -1)) == g.index) and steps < 900:
			_tick(w)
			steps += 1
			if int(w.captions.cap.get("index", -1)) == g.index:
				at = w.t if at < 0.0 else at
				on += DT
				early = early or w.score_time() < g.t
				hold = float(w.captions.cap.hold)
				age = float(w.captions.cap.age)
				# its time runs in real time while it shows (hidden, waiting for its place, it is kept), whatever the
				# match's speed
				real = real and absf(float(w.captions.cap.age) + float(w.captions.cap.hidden) - on) < 0.001
		_ok(at >= g.t and not early, "at %sx speed: the goal's line comes with the goal (at %.2f, the goal %.2f)" % [
			speed, at, g.t])
		_ok(real and age >= hold - SoccerCaptions.SHOW_MIN and age <= hold + SoccerCaptions.OUT + 0.05,
			"at %sx speed it stays its time in real time (%.2f s of %.2f; %.2f s in all, hidden too)" % [speed, age,
			hold, on])
		w.queue_free()
	# a pause holds it whole; on again, it ends after the rest of its time
	var w2 := _watch(md, SCREENS["a desktop"])
	var d: Dictionary = w2.captions.due[2]
	w2.seek(float(d.at) - 0.5)
	for k in 45:
		_tick(w2)
	var held := w2.captions.caption()
	w2.toggle_pause()
	var still := true
	for k in 300:
		_tick(w2)
		still = still and w2.captions.caption().get("text", "") == held.get("text", "-") and \
			float(w2.captions.caption().get("alpha", 0.0)) >= 0.99
	w2.toggle_pause()
	var rest := 0
	while not w2.captions.caption().is_empty() and rest < 400:
		_tick(w2)
		rest += 1
	_ok(not held.is_empty() and still and rest > 30, "a pause holds the caption whole (10 s); then it ends (%d frames)" % rest)
	# no line starts during a replay (the clock waits), and the goal's line does not come again with it
	var g2: SoccerTimeline.Moment = w2.tl.goals()[0]
	w2.seek(g2.t - 0.5)
	var starts_in_replay := 0
	var goal_lines := 0
	var last := -1
	while (w2.t < g2.t + 1.0 or w2.in_replay()) and w2.t < w2.plan.t1:
		var before := int(w2.captions.cap.get("index", -1))
		_tick(w2)
		var now := int(w2.captions.cap.get("index", -1))
		if now != before and now >= 0 and w2.in_replay() and float(w2.captions.cap.age) < DT * 1.5:
			for dd in w2.captions.due:
				if int(dd.index) == now and float(dd.at) > g2.t:
					starts_in_replay += 1
		if now == g2.index and last != g2.index:
			goal_lines += 1
		last = now
	_ok(starts_in_replay == 0 and goal_lines == 1, "a replay shows no new line, nor the goal's again (%d, %d)" % [
		starts_in_replay, goal_lines])
	w2.queue_free()


## A live match, from just before its first goal to its end: the clock is the server's; after a goal's replay it
## catches up at 1.25x, and the lines of the moments it then plays show at their time; none of a moment still to come,
## and the end's (sent from the start) only at the end.
func _live(demo: Dictionary) -> void:
	var md := _with_lines(demo)
	var g: SoccerTimeline.Moment = SoccerTimeline.from_dict(md, people).goals()[0]
	md["state"] = "live"
	# started so that its clock is 1.5 s before the goal now (again once the watch is open, as that takes a moment)
	md["at"] = Feed.now() - (g.t - 1.5)
	var w := _watch(md, SCREENS["a desktop"])
	w.tl.starts_at = Feed.now() - (g.t - 1.5)
	_ok(w.live, "live: a match that is on opens live")
	w.seek(g.t - 1.5)
	var caught := false
	var fast := false
	var early: Array = []
	var shown: Array = []
	var end_at := -1.0
	var steps := 0
	while steps < 12000 and w.t < w.plan.t1 - 0.01:
		# the server's clock runs on: as if the match started a frame earlier
		w.tl.starts_at -= DT
		_tick(w)
		steps += 1
		fast = fast or (w.catch > 0.0 and not w.in_replay() and w.captions._rate() > 1.2)
		caught = caught or (fast and w.catch <= 0.0)
		var c := w.captions.caption()
		if c.is_empty():
			continue
		if shown.is_empty() or int(shown[-1]) != int(c.index):
			shown.append(int(c.index))
		for d in w.captions.due:
			if int(d.index) == int(c.index):
				if float(d.at) > w.score_time() + 0.0001 or float(d.at) > Feed.now() - w.tl.starts_at + 0.0001:
					early.append(int(c.index))
				if String(d.kind) == "end" and end_at < 0.0:
					end_at = w.t
	var end_t := w.tl.moments[w.tl.moments.size() - 1].t
	_ok(fast and caught, "live: after the replay the clock catches up at 1.25x, and gets back to live")
	_ok(early.is_empty(), "live: no line before its moment (%s)" % [early])
	_ok(end_at >= end_t, "live: the end's line at the end (%.2f, the end %.2f)" % [end_at, end_t])
	var want: Array = []
	for d in w.captions.due:
		if float(d.at) > g.t - 1.5:
			want.append(int(d.index))
	_eq(shown, want, "live: the line of each moment from then on shows, in order")
	w.queue_free()


## The lines change while the match is live (the AI's replace the template's): the caption on screen finishes as it
## was, without a flicker; the next caption is the new line; a waiting line takes its new words; before any shows,
## the first is the new one.
func _changes(demo: Dictionary) -> void:
	var template := _with_lines(demo)
	var ai_lines: Array = (_with_lines(demo, true).commentary as Dictionary).lines
	var g: SoccerTimeline.Moment = SoccerTimeline.from_dict(template, people).goals()[0]
	template["state"] = "live"
	template["at"] = Feed.now() - (g.t - 0.5)   # it is on now
	var snap := Feed.snapshot.duplicate()
	snap["matches"] = {"world": {"live": template, "played": []}}
	Feed.apply_snapshot(snap)
	Layout.insets = Vector4.ZERO
	var w := SoccerWatch.new()
	add_child(w)
	w.vp.size = SCREENS["a desktop"][1]
	for c: Control in [w.hud, w.captions, w.tags]:
		c.set_anchors_preset(Control.PRESET_TOP_LEFT)
		c.size = Vector2(SCREENS["a desktop"][0])
	w.open({"id": String(template.id), "defer": false})
	w.tl.starts_at = Feed.now() - (g.t - 0.5)
	w.seek(g.t - 0.5)
	var on := ""
	while on.is_empty() or float(w.captions.caption().get("alpha", 0.0)) < 0.99:
		w.tl.starts_at -= DT
		_tick(w)
		on = String(w.captions.caption().get("text", ""))
	var at_change := int(w.captions.cap.index)
	var new_text := ""
	for l: Dictionary in ai_lines:
		if int(l.moment) == at_change:
			new_text = String(l.text)
	var changed := template.duplicate(true)
	changed["commentary"] = {"lines": ai_lines}
	Feed.apply_update({"replace": {"matches": {"world": {"live": changed, "played": []}}}})
	var same := true
	var steady := true
	var last_a := float(w.captions.caption().get("alpha", 0.0))
	var steps := 0
	while not w.captions.cap.is_empty() and int(w.captions.cap.index) == at_change and steps < 600:
		w.tl.starts_at -= DT
		_tick(w)
		steps += 1
		var c := w.captions.caption()
		if c.is_empty():
			break
		same = same and String(c.text) == on
		# no flicker: whole until its end, then it fades out (it may go at once only for something under it)
		var a := float(c.alpha)
		steady = steady and (a >= last_a - 0.0001 or w.captions.state == "out" or w.captions.state == "move")
		last_a = a
	_ok(new_text != on and same and steady, "new lines: the caption on screen finishes as it was, no flicker")
	# the next caption: the new line's words
	var next_text := ""
	var next_index := -1
	steps = 0
	while next_text.is_empty() and steps < 3000:
		w.tl.starts_at -= DT
		_tick(w)
		steps += 1
		var c := w.captions.caption()
		if not c.is_empty() and int(c.index) != at_change:
			next_text = String(c.text)
			next_index = int(c.index)
	var want := ""
	for l: Dictionary in ai_lines:
		if int(l.moment) == next_index:
			want = String(l.text)
	_ok(not next_text.is_empty() and next_text == want, "new lines: the next caption is the new line (%s)" % next_text)
	w.queue_free()
	# a waiting line takes its moment's new words, or goes when the new lines have none for it
	var w2 := _watch(_with_lines(demo), SCREENS["a desktop"])
	var d1: Dictionary = w2.captions.due[0]
	var d2: Dictionary = w2.captions.due[1]
	w2.seek(float(d1.at) - 0.2)
	for k in 12:
		_tick(w2)
	w2.captions.cross(float(d2.at) - 0.01, float(d2.at))
	var waiting := int(w2.captions.next.get("index", -1)) == int(d2.index)
	var ai := _with_lines(demo, true)
	w2.captions.set_lines(ai)
	var took := String(w2.captions.next.get("text", "")) == String(SoccerCaptions.read_lines(ai, w2.tl)[int(d2.index)])
	var none := ai.duplicate(true)
	none["commentary"] = {"lines": ((ai.commentary as Dictionary).lines as Array).filter(
		func(l: Dictionary) -> bool: return int(l.moment) != int(d2.index))}
	w2.captions.set_lines(none)
	_ok(waiting and took and w2.captions.next.is_empty(), "new lines: a waiting line takes its new words, or goes")
	w2.queue_free()
	# before any shows: the first is the new one
	var w3 := _watch(_with_lines(demo), SCREENS["a desktop"])
	w3.captions.set_lines(ai)
	w3.seek(float(w3.captions.due[0].at) - 0.3)
	var first := ""
	for k in 60:
		_tick(w3)
		if first.is_empty():
			first = String(w3.captions.caption().get("text", ""))
	_eq(first, String(w3.captions.due[0].text), "new lines before any shows: the first caption is the new line")
	w3.queue_free()
	Feed.load_file("res://demo/soccer.json")


## Two lines due at the same time (a shot's and its save's: the shot's shows when the ball gets to the keeper): both
## show, the one first in the timeline first and the other after it, every time (the order is stable).
func _same_time(engine: Dictionary) -> void:
	var w0 := _watch(engine, SCREENS["a desktop"])
	var pair: Array = []
	for i in w0.tl.moments.size() - 1:
		var m := w0.tl.moments[i]
		var n := w0.tl.moments[i + 1]
		if m.kind == "shot" and n.kind == "save" and w0.captions.due_at(m) == w0.captions.due_at(n):
			pair = [m.index, n.index, w0.captions.due_at(m)]
			break
	w0.queue_free()
	_ok(not pair.is_empty(), "the engine's match has a shot and its save due at the same time")
	if pair.is_empty():
		return
	var md := engine.duplicate(true)
	md["commentary"] = {"lines": [{"moment": pair[0], "text": "A shot from the edge of the box."},
		{"moment": pair[1], "text": "Great save by the keeper."}]}
	var orders: Array = []
	for run in 3:
		var w := _watch(md, SCREENS["a desktop"])
		w.seek(float(pair[2]) - 1.0)
		var seen: Array = []
		for k in 450:
			_tick(w)
			var c := w.captions.caption()
			if not c.is_empty() and (seen.is_empty() or int(seen[-1]) != int(c.index)):
				seen.append(int(c.index))
		orders.append(seen)
		w.queue_free()
	_ok(orders == [[pair[0], pair[1]], [pair[0], pair[1]], [pair[0], pair[1]]],
		"two lines due at the same time: both show, the shot's then the save's, each time (%s)" % [orders])


## The rows of a line: as few as its words take; two sentences break between them when the line takes more than a row
## and that takes no more rows (an initial, "Ana S.", ends one only before a capital); rows even; one row when it fits.
func _wrapping(md: Dictionary) -> void:
	_ok(SoccerCaptions.sentence_end("1–0.", "What") and SoccerCaptions.sentence_end("Goal!", "Ana") and
		not SoccerCaptions.sentence_end("S.", "scores") and not SoccerCaptions.sentence_end("Ana", "Scores") and
		not SoccerCaptions.sentence_end("wide.", "and"), "a sentence ends at . ! ? before a capital, not at an initial")
	_ok(SoccerCaptions.sentence_end("S.", "What") and not SoccerCaptions.sentence_end("S.", "2") and
		SoccerCaptions.sentence_end("2.", "What") and SoccerCaptions.sentence_end("S.!", "Superb"),
		"an initial ends a sentence before a capital (\"from Fay S. What a stop!\"), not in a name (\"Ana S. 2\")")
	# a name in the line is isolated (WorldWords.name_in): its isolate's ends are no part of the words
	var fay := WorldWords.name_in("Fay S.").get_slice(" ", 1)
	_ok(SoccerCaptions.sentence_end("Goal!", WorldWords.name_in("Ana")) and SoccerCaptions.sentence_end(fay, "What") and
		not SoccerCaptions.sentence_end(fay, "scores"), "a sentence ends before an isolated name, and after one that ends in an initial")
	var fact := "Goal! Ana S. scores for Reds: 1–0."
	var text := fact + " What a strike!"
	var long := "A wonderful save from Nugget, diving low to keep the shot out of the corner of the net. Superb hands."
	var two := "Great save by Nugget, diving low to his left. Superb hands."
	var initial_fact := "Nugget keeps out the shot from Fay S."
	var initial := initial_fact + " What a stop!"
	var broke := 0
	for screen: String in SCREENS:
		var w := _watch(md, SCREENS[screen])
		var rows := _rows(w, text)
		var isz := maxi(1, roundi(w.captions.text_size()))
		if w.captions._greedy(text, _room(w), isz).size() == 1:
			_eq(Array(rows), [text], "on %s a line of two sentences takes one row" % screen)
		elif w.captions._greedy(fact, _room(w), isz).size() == 1:
			_eq(Array(rows), [fact, "What a strike!"], "on %s a line of two sentences breaks between them" % screen)
		for t: String in [text, long, two, initial]:
			var r := _rows(w, t)
			var fewest := w.captions._greedy(t, _room(w), isz).size()
			_ok(r.size() == fewest and r.size() <= SoccerCaptions.MAX_ROWS and " ".join(r) == t,
				"on %s as few rows as its words take, every word (%s)" % [screen, r])
			var isolated := t
			for n: String in ["Ana S.", "Reds", "Nugget", "Fay S."]:
				isolated = isolated.replace(n, WorldWords.name_in(n))
			_eq(" / ".join(Array(_rows(w, isolated)).map(_shown_words)), " / ".join(r),
				"on %s the rows break at the same words when the names are isolated" % screen)
			if r.size() == 2 and t != long:
				_eq(r[1], "Superb hands." if t == two else ("What a stop!" if t == initial else "What a strike!"),
					"on %s two rows break between the sentences" % screen)
				broke += 1 if t == initial else 0
		w.queue_free()
	_ok(broke > 0, "a fact that ends with an initial breaks before the word after it on some screens (%d)" % broke)


## Lines in other scripts and shapes: a word wider than a row (a Chinese or Japanese line has no spaces, a long word)
## breaks inside it and the box keeps inside the safe area; a right-to-left line has its rows to the right and its
## mark on the right, a left-to-right one the other way.
func _text(md: Dictionary) -> void:
	var cjk := "日本語のテキストは単語の間にスペースがないので、どこでも改行できます。"
	var word := "A" + "bcdefghij".repeat(5) + " and more words after it."
	var he := "גול! דנה מבקיעה לאדומים: 1–0. איזו בעיטה!"
	var ar := "هدف! سارة تسجل للأحمر: 1–0. يا لها من تسديدة!"
	for screen: String in ["an upright phone", "a small upright phone", "a notched phone held sideways",
			"an Android phone held sideways, with a cutout"]:
		var w := _watch(md, SCREENS[screen])
		var ins := Layout.insets
		var m := w.captions.text_size() * 0.6
		var left := m + ins.x
		var right := w.captions.size.x - m - ins.z
		var broken := 0
		for t: String in [cjk, word]:
			for place: String in ["bottom", "top", "bottom_right"]:
				var lay := _box(w, t, place)
				if lay.is_empty():
					continue
				var r: Rect2 = lay.rect
				var rows: PackedStringArray = lay.rows
				broken += 1 if rows.size() > 1 else 0
				_ok(r.position.x >= left - 0.01 and r.end.x <= right + 0.01 and rows.size() <= SoccerCaptions.MAX_ROWS
					and "".join(rows).replace(" ", "") == t.replace(" ", ""),
					"on %s at %s a word wider than a row breaks inside it, the box inside the safe area (%s, %s)" % [
					screen, place, r, rows])
		_ok(broken > 0, "on %s the lines with a word wider than a row take more rows (%d)" % [screen, broken])
		for t: String in [he, ar, "Goal! Ana scores for Reds: 1–0."]:
			var lay := _box(w, t, "bottom")
			var to_left := t != "Goal! Ana scores for Reds: 1–0."
			_ok(not lay.is_empty() and bool(lay.rtl) == to_left and SoccerCaptions.rtl(t) == to_left,
				"on %s a line reads %s (%s)" % [screen, "right to left" if to_left else "left to right", t])
		w.queue_free()
	# where the mark and the rows are drawn: on the right for a right-to-left line
	var w2 := _watch(md, SCREENS["a small upright phone"])
	for t: String in [he + " " + he, "Goal! Ana scores for Reds: 1–0. What a strike!"]:
		var lay := _box(w2, t, "bottom")
		var r: Rect2 = lay.rect
		var spots := w2.captions._spots(lay, r)
		var mark: Rect2 = spots.mark
		var to_left := SoccerCaptions.rtl(t)
		var pad: Vector2 = lay.pad
		var ok := (spots.rows as Array).size() > 1
		for p: Rect2 in spots.rows:
			if to_left:
				ok = ok and p.end.x <= mark.position.x and \
					absf(p.end.x - (r.end.x - pad.x - float(lay.mark) - float(lay.gap))) < 0.5
			else:
				ok = ok and p.position.x >= mark.end.x and \
					absf(p.position.x - (r.position.x + pad.x + float(lay.mark) + float(lay.gap))) < 0.5
		_ok(ok and (mark.position.x > r.get_center().x) == to_left, "%s: the mark on the %s, its rows to the %s" % [t,
			"right" if to_left else "left", "right" if to_left else "left"])
	w2.captions.cap = {}
	w2.queue_free()


## The names of the demo's lines, in right-to-left scripts (a name of two or three words may break over two rows).
const NAMES := {
	"two Hebrew sides": {"Reds": "אריות הנמל", "Blues": "נמרי החוף הצפוני", "Ana": "דנה", "Ben": "רוני לב",
		"Gus": "גיל", "Fay": "טל", "Dev": "נועם", "Eli": "אורי", "Gizmo": "רובי", "Nugget": "פלפל"},
	"two Arabic sides": {"Reds": "أسود الميناء", "Blues": "نمور الساحل الشمالي", "Ana": "سارة", "Ben": "نور الدين",
		"Gus": "كريم", "Fay": "ليلى", "Dev": "سامي", "Eli": "هدى", "Gizmo": "روبي", "Nugget": "فلفل"},
	"a Hebrew side and a Latin one": {"Reds": "אריות הנמל", "Blues": "River Foxes"}}


## The rows of the demo's lines that say a score (the server's words), with the names of NAMES, alone and with a short
## word after; and a Hebrew and an Arabic line with Latin names in them, isolated and not. On a small upright phone, a
## phone held sideways and a desktop, at every place with room for them (the last two have the side places). As drawn
## (_paragraph's lines), each row has its characters from left to right as the text server orders them in the whole
## sentence (shaped_text_substr of it), and a score of an English line reads as written. The same rows each laid out
## as a text of its own, as the captions drew them before, go wrong in some: the proof that the check sees it.
func _row_order(md: Dictionary) -> void:
	var lines := PackedStringArray()
	for l: Dictionary in md.commentary.lines:
		if String(l.text).contains("–"):
			lines.append(String(l.text))
	var texts := {}
	for set_: String in NAMES:
		texts[set_] = PackedStringArray()
		for l in lines:
			var named := l
			for n: String in NAMES[set_]:
				named = named.replace(WorldWords.name_in(n), WorldWords.name_in(String(NAMES[set_][n])))
			for after: String in ["", " What a strike!"]:
				texts[set_].append(SoccerCaptions.clean(named + after))
	texts["Hebrew and Arabic lines"] = PackedStringArray()
	for l: String in ["גול! %s מבקיעה לקבוצת %s: 3–2. איזו בעיטה נהדרת!", "سجلت %s هدفا رائعا لفريق %s: 3–2. يا لها من تسديدة!",
			"%s 3–2 %s, והקהל מריע לשתי הקבוצות עד השריקה האחרונה!"]:
		texts["Hebrew and Arabic lines"].append(SoccerCaptions.clean(l % [WorldWords.name_in("Ana"), WorldWords.name_in("River Foxes")]))
		texts["Hebrew and Arabic lines"].append(SoccerCaptions.clean(l % ["Ana", "River Foxes"]))
	var alone := {"wrong": 0, "turned": 0}
	for screen: String in ["a small upright phone", "a sideways phone", "a desktop"]:
		var w := _watch(md, SCREENS[screen])
		for set_: String in texts:
			var seen := {"layouts": 0, "rows": 0, "wrong": 0, "turned": 0, "sides": 0}
			var read := {}   # the rows read on this screen: two places with the same width break a line the same way
			var at := ""
			for t: String in texts[set_]:
				for place: String in SoccerCaptions.PLACES:
					var lay := _box(w, t, place)
					if lay.is_empty() or (lay.rows as PackedStringArray).size() < 2:
						continue
					seen.sides += 1 if place.contains("_") else 0
					if read.has([lay.rows, lay.fs]):
						continue
					read[[lay.rows, lay.fs]] = true
					seen.layouts += 1
					for r: Dictionary in _orders(w.captions, lay, t):
						seen.rows += 1
						if r.drawn != r.want or r.turned:
							at = "%s at %s" % [String(r.row).c_escape(), place]
						seen.wrong += 1 if r.drawn != r.want else 0
						seen.turned += 1 if r.turned else 0
						alone.wrong += 1 if r.alone != r.want else 0
						alone.turned += 1 if r.turned_alone else 0
			_ok(int(seen.layouts) > 0 and (screen == "a small upright phone" or int(seen.sides) > 0) and int(seen.wrong) == 0
				and int(seen.turned) == 0, "on %s, %s: each row in the sentence's own order, no score turned (%s) %s" % [screen, set_, seen, at])
		# a line cut after MAX_ROWS rows inside a name: the name ends there, and the "…" stays at the row's end
		if screen == "a small upright phone":
			var long := SoccerCaptions.clean("GOOOOOOOOOOOOOOOOOOOOAL! GOOOOOOOOOOOOOOOOOOOOAL! GOOOOOOOOOOOOOOOOOOOOAL! For %s!"
				% WorldWords.name_in("נמרי החוף הצפוני של העיר הגדולה ליד הנמל הישן והיפה"))
			var lay := _box(w, long, "bottom")
			var rows: PackedStringArray = lay.rows
			var last := rows[-1]
			var order := _places(w.captions._paragraph(lay).get_line_rid(rows.size() - 1), last, "\n".join(rows).length() - last.length())
			_ok(rows.size() == SoccerCaptions.MAX_ROWS and last.ends_with(WorldWords.PDI + " …") and order[-1] == last.length() - 1,
				"on %s a line cut inside a name: the name ends before the \"…\" (%d rows, the last %s)" % [screen, rows.size(), last.c_escape()])
		w.captions.cap = {}
		w.queue_free()
	_ok(int(alone.wrong) > 0 and int(alone.turned) > 0, "each row as a text of its own would go wrong (%s)" % [alone])


## The rows of a line's layout: {row, drawn: its characters' places from left to right as the captions draw it, want: as
## the text server orders them in the whole sentence, alone: as it would draw the row as a text of its own, turned: a
## score of an English line reads another way than it is written, turned_alone: and as a text of its own}.
func _orders(c: SoccerCaptions, lay: Dictionary, t: String) -> Array:
	var ts := TextServerManager.get_primary_interface()
	var isz := maxi(1, roundi(float(lay.fs)))
	var shape := func(text: String) -> RID:
		var rid := ts.create_shaped_text(TextServer.DIRECTION_AUTO)
		ts.shaped_text_add_string(rid, text, c._font.get_rids(), isz)
		ts.shaped_text_shape(rid)
		return rid
	var whole: RID = shape.call(t)
	var rows: PackedStringArray = lay.rows
	var out := []
	var from := 0     # where the row starts in the sentence
	var line := 0     # and in the captions' paragraph
	for i in rows.size():
		from = maxi(from, t.find(rows[i], from))
		var part := ts.shaped_text_substr(whole, from, rows[i].length())
		var own: RID = shape.call(rows[i])
		var r := {"row": rows[i], "drawn": _places(c._paragraph(lay).get_line_rid(i), rows[i], line), "want": _places(part, rows[i], from),
			"alone": _places(own, rows[i], 0)}
		r["turned"] = not bool(lay.rtl) and _scores_shown(rows[i], r.drawn) != _scores_shown(rows[i], range(rows[i].length()))
		r["turned_alone"] = not bool(lay.rtl) and _scores_shown(rows[i], r.alone) != _scores_shown(rows[i], range(rows[i].length()))
		out.append(r)
		ts.free_rid(part)
		ts.free_rid(own)
		line += rows[i].length() + 1
	ts.free_rid(whole)
	return out


## The places in `row` of the characters that show, from left to right, of a laid out text whose characters start at
## `from` (a row's part of a sentence).
static func _places(laid: RID, row: String, from: int) -> PackedInt32Array:
	var out := PackedInt32Array()
	for g: Dictionary in TextServerManager.get_primary_interface().shaped_text_get_glyphs(laid):
		var i := int(g["start"]) - from
		if i < 0 or i >= row.length() or (not out.is_empty() and out[-1] == i):   # the row's end, a break's empty glyph
			continue
		if not _shown_words(row[i]).strip_edges().is_empty():
			out.append(i)
	return out


## The scores of a row as its characters read from left to right in the order `places`.
static func _scores_shown(row: String, places: Array) -> Array:
	var text := ""
	for i: int in places:
		text += row[i]
	return RegEx.create_from_string("\\d+–\\d+").search_all(_shown_words(text)).map(func(m: RegExMatch) -> String: return m.get_string())


## A text without the invisible characters of its names and its direction.
static func _shown_words(text: String) -> String:
	for c: String in [WorldWords.FSI, WorldWords.PDI, WorldWords.LRM, WorldWords.RLM]:
		text = text.replace(c, "")
	return text


## Real frames, drawn: a caption's box is on screen while it shows, and gone once it ends. A control keeps its last
## drawing until it draws again, so the captions draw once more after a caption, with nothing (else its faded box, a
## faint ghost after a slow frame, would stay until the next one).
func _redraw(md: Dictionary) -> void:
	var w := _watch(md, SCREENS["a desktop"])
	w.set_process(false)  # the test moves the clock; the captions' own _process (their redraws) runs as in the app
	var g: SoccerTimeline.Moment = w.tl.goals()[0]
	w.seek(g.t - 1.0)
	var steps := 0
	while steps < 600 and w.captions.alpha < 1.0:
		w._process(DT)
		steps += 1
	for i in 2:
		await get_tree().process_frame
	var on := w.captions.drawn
	# to its end (not a moment hidden while it moves or waits: that draws on)
	while steps < 3000 and not w.captions.cap.is_empty():
		w._process(DT)
		steps += 1
	var ended := w.captions.cap.is_empty()
	for i in 2:
		await get_tree().process_frame
	_ok(on and ended and not w.captions.drawn,
		"a caption's box is drawn while it shows (%s) and none is left once it ends (%s)" % [on, not w.captions.drawn])
	w.queue_free()
	var mark := SoccerCaptions._mark_mesh(19.0, 57)
	_ok(mark == SoccerCaptions._mark_mesh(19.0, 57) and mark != SoccerCaptions._mark_mesh(19.0, 38),
		"the mark: one mesh for each size, made once")
	var parts := mark.surface_get_arrays(0)
	_ok((parts[Mesh.ARRAY_VERTEX] as PackedVector2Array).size() == 23 and (parts[Mesh.ARRAY_INDEX] as PackedInt32Array).size() == 78,
		"the mark: the hexagon with its soft edge (12 points) and the star (11), in 26 triangles")


## A line's rows in the caption's place over the controls.
func _rows(w: SoccerWatch, text: String) -> PackedStringArray:
	return _box(w, text, "bottom").rows


## A line's layout at a place (the caption's box, rows, size).
func _box(w: SoccerWatch, text: String, place: String) -> Dictionary:
	w.captions.cap = {"index": 0, "text": text, "by": "", "kind": "goal", "at": 0.0, "age": 0.0, "hidden": 0.0,
		"full": 0.0, "hold": 4.0, "place": place}
	w.captions._lays.clear()
	w.captions._lay_key = ""
	return w.captions._layout(place)


## The room for a caption's text over the controls: the screen's width less its margins, at most WIDE_CHARS text sizes,
## less the caption's padding, the Game Master's mark and the gap after it.
func _room(w: SoccerWatch) -> float:
	var fs := w.captions.text_size()
	var lay: Dictionary = w.captions._layout("bottom")
	var band := w.captions.size.x - fs * 0.6 * 2.0 - Layout.insets.x - Layout.insets.z
	return minf(band, fs * SoccerCaptions.WIDE_CHARS) - (lay.pad as Vector2).x * 2.0 - float(lay.mark) - float(lay.gap)


# --- checks -----------------------------------------------------------------------------------------------------------

func _ok(cond: bool, what: String) -> bool:
	checks += 1
	if not cond:
		failed += 1
		print("FAIL: " + what)
	elif verbose:
		print("ok: " + what)
	return cond


func _eq(got: Variant, want: Variant, what: String) -> void:
	_ok(got == want, "%s (got %s, want %s)" % [what, got, want])
