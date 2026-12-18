extends Node
## Checks "GOAL!" over the goal the ball has just gone into (GoalWord; docs/soccer-match.md, "A goal"). What it says: the
## scorer and the new score; "You" for the viewer's own; an own goal; the match's last goal; a name that another player
## shares, a name from right to left, a scorer nobody knows. That it reads: its letters, their edge and the ground apart,
## for every side's colour. Where it goes: over the goal, whole on the screen, clear of the cards and the buttons and of
## the viewer's and the scorer's names (not of anyone else's); with the goal out of the picture or behind the camera too. How it comes in and goes, for who asks for less motion too, what
## a pause does, and that a goal that fell a while ago says nothing (who comes in late, a tab that slept).
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_goal_word.tscn      (TEST_VERBOSE=1 prints every check)

const SCREENS := {"an upright phone": Vector2(390, 844), "a small phone": Vector2(320, 568), "a phone on its side": Vector2(844, 390),
	"a computer": Vector2(1600, 900)}

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"


func _ready() -> void:
	var asked := Layout.less_motion
	Layout.less_motion = func() -> bool: return false
	_words()
	_colours()
	_places()
	_life()
	_over_the_goal()
	_names()
	_old_goals()
	Layout.less_motion = asked
	_check(not Layout.less_motion.call(), "a run without a screen asks for nothing")
	print("test_goal_word: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	AppQuit.quit(get_tree(), 1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> bool:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)
	return ok


func _eq(got: Variant, want: Variant, what: String) -> bool:
	return _check(got == want, "%s%s" % [what, "" if got == want else " (got %s, want %s)" % [got, want]])


## A match of the Reds and the Blues with these goals: [side, who, the score after it].
func _match(goals: Array) -> SoccerTimeline:
	var names := {"ana": "Ana Silva", "carol": "Carol Stone", "carol2": "Carol King", "noa": "נועה לוי", "ben": "Ben Cole", "eli": "Eli"}
	var sides := {"home": ["ana", "carol", "noa", "bot:nova"], "away": ["ben", "eli", "carol2", "bot:gizmo"]}
	var m := {"id": "wm_word", "state": "live", "at": 0.0, "format": {"team_size": 4}, "duration": 90.0}
	for side: String in sides:
		m[side] = {"team": side, "name": "Reds" if side == "home" else "Blues", "colour": "#e5484d" if side == "home" else "#3e7bfa",
			"players": (sides[side] as Array).map(func(id: String) -> Dictionary:
				return {"id": id, "name": String(names.get(id, id.trim_prefix("bot:").capitalize())), "bot": id.begins_with("bot:"),
					"role": "gk" if id.begins_with("bot:") else "fwd"})}
	var moments: Array = [{"t": 0.0, "minute": 0, "kind": "kickoff", "side": "home", "by": "ana", "to": "carol", "at": [0.5, 0.5], "end": [0.45, 0.4]}]
	var t := 6.0
	for g: Array in goals:
		moments.append({"t": t, "minute": int(t), "kind": "goal", "side": g[0], "by": g[1], "at": [1.0, 0.5], "score": g[2]})
		t += 9.0
	moments.append({"t": t - 8.5, "minute": 90, "kind": "end", "score": goals[-1][2]})
	m["timeline"] = moments
	return SoccerTimeline.from_dict(m)


## Both lines of the match's goal `i`, for the viewer `me`, without the marks round its names.
func _said(tl: SoccerTimeline, i: int, me := "") -> Array:
	return Array(GoalWord.words(tl, tl.goals()[i], me)).map(func(s: String) -> String:
		return s.replace(WorldWords.FSI, "").replace(WorldWords.PDI, "").replace(WorldWords.LRM, ""))


func _words() -> void:
	var tl := _match([["home", "ana", [1, 0]], ["away", "eli", [1, 1]], ["home", "eli", [2, 1]], ["away", "ana", [2, 2]],
		["home", "carol", [3, 2]], ["home", "bot:nova", [4, 2]], ["home", "noa", [5, 2]], ["away", "somebody", [5, 3]]])
	_eq(_said(tl, 0), ["GOAL!", "Ana  1 – 0"], "a goal: the scorer by their first name, and the score after it")
	_eq(_said(tl, 0, "ana"), ["GOAL!", "You  1 – 0"], "the viewer's own goal: \"You\", as on their tag in the watch")
	_eq(_said(tl, 1, "ana"), ["GOAL!", "Eli  1 – 1"], "the other side's: the score as on the scoreboard, the home side first")
	_eq(_said(tl, 2), ["GOAL!", "Eli (own goal)  2 – 1"], "an own goal says so")
	_eq(_said(tl, 3, "ana"), ["GOAL!", "You (own goal)  2 – 2"], "also the viewer's")
	_eq(_said(tl, 4), ["GOAL!", "Carol Stone  3 – 2"], "two of the match's players are a Carol: the whole name")
	_eq(_said(tl, 5), ["GOAL!", "Nova  4 – 2"], "a bot's goal")
	_eq(_said(tl, 6), ["GOAL!", "נועה  5 – 2"], "a name from right to left")
	_eq(_said(tl, 7), ["GOAL!", "5 – 3"], "a scorer who is not in the match (nobody knows who): the score alone")
	_eq([_said(tl, 7)[1], Array(tl.final_score)], ["5 – 3", [5, 3]], "the match's last goal: the score it ends with")
	# drawn, the score stays the right way round after a name from right to left
	var line := GoalWord.words(tl, tl.goals()[6], "")[1]
	_check(line.contains(WorldWords.FSI) and line.ends_with("5 – 2") and not WorldWords.is_rtl(line), "a Hebrew scorer: the line keeps its own direction, the score reads 5 – 2")
	# a goal without a score of its own in the timeline: counted
	var bare := _match([["home", "ana", [1, 0]], ["home", "ana", []]])
	_eq(_said(bare, 1), ["GOAL!", "Ana  2 – 0"], "without the server's count, the goals so far")


func _colours() -> void:
	var grass := Color("4f8a3c")
	var night := Color("0d1410")
	var bad := PackedStringArray()
	for hex: String in ["e5484d", "3e7bfa", "3aa86b", "4f8a3c", "f2994a", "f2c14e", "ffffff", "111111", "7a3ff2", "ff8fc7", "0b3d91", "a0e8af"]:
		var c := GoalWord.colours(Color(hex))
		if _apart(c.letters, c.edge) < 2.0:
			bad.append("%s: its letters and their edge %.1f" % [hex, _apart(c.letters, c.edge)])
		for ground: Color in [grass, night, Color("e8f1f5")]:
			# the letters, their edge or the shade round them stands out from what is behind
			if maxf(maxf(_apart(c.letters, ground), _apart(c.edge, ground)), _apart((c.shade as Color), ground)) < 3.0:
				bad.append("%s is lost on %s" % [hex, ground.to_html(false)])
		if (c.letters as Color).to_html(false) != hex:
			bad.append("%s: not in the side's colour" % hex)
	_check(bad.is_empty(), "twelve sides' colours: the letters in it, apart from their edge, and to be read on grass, at night and before the sky (%s)" % ", ".join(bad))


## How far two colours are apart (WCAG's contrast: 1 to 21).
func _apart(a: Color, b: Color) -> float:
	var la := a.srgb_to_linear().get_luminance() + 0.05
	var lb := b.srgb_to_linear().get_luminance() + 0.05
	return maxf(la, lb) / minf(la, lb)


func _places() -> void:
	var box := Vector2(180, 80)
	var screen := Rect2(0, 0, 390, 844)
	var none: Array[Rect2] = []
	_eq(GoalWord.place(Vector2(200, 400), box, screen, none), Rect2(110, 320, 180, 80), "its foot's middle over the goal")
	for at: Vector2 in [Vector2(10, 400), Vector2(385, 400), Vector2(-300, 20), Vector2(200, 900)]:
		var r := GoalWord.place(at, box, screen, none)
		_check(screen.encloses(r) and (absf(r.get_center().x - at.x) < 90.5 or at.x < 0.0), "a goal by the screen's edge, or past it (%s): whole on the screen" % at)
	var cards: Array[Rect2] = [Rect2(8, 8, 374, 150), Rect2(250, 300, 132, 60), Rect2(0, 776, 390, 68)]
	var r := GoalWord.place(Vector2(290, 400), box, screen, cards)
	_check(screen.encloses(r) and cards.all(func(c: Rect2) -> bool: return not c.intersects(r)), "a card where it would go: beside it, clear of all (%s)" % r)
	_check(r.get_center().distance_to(Vector2(290, 360)) < 130.0, "and as near as can be")
	var full: Array[Rect2] = [Rect2(0, 0, 390, 844)]
	_check(screen.encloses(GoalWord.place(Vector2(200, 400), box, screen, full)), "no free place at all: on the screen all the same")
	# a computer's window, its leaderboard right over the goal: not down over the goal, the ball in it and the scorer
	var wide := Rect2(6, 6, 1428, 888)
	var board: Array[Rect2] = [Rect2(1160, 53, 255, 436), Rect2(8, 53, 245, 424), Rect2(950, 850, 480, 44)]
	var seen: Array[Rect2] = [Rect2(1370, 505, 70, 140), Rect2(1230, 560, 60, 95)]
	var big := Vector2(330, 152)
	var clear := func(b: Rect2, of: Array[Rect2]) -> bool: return of.all(func(c: Rect2) -> bool: return not c.intersects(b))
	r = GoalWord.place(Vector2(1400, 500), big, wide, board, Vector2.INF, seen)
	_check(wide.encloses(r) and clear.call(r, board) and clear.call(r, seen), "a card over the goal: clear of it, and of the goal and the scorer too (%s)" % r)
	_check(r.get_center().distance_to(Vector2(1400, 424)) < 420.0, "and not far from the goal (%d points)" % r.get_center().distance_to(Vector2(1400, 424)))
	var small := Rect2(0, 0, 390, 400)
	var low: Array[Rect2] = [Rect2(0, 0, 390, 200)]
	var all_of_it: Array[Rect2] = [Rect2(0, 200, 390, 200)]
	r = GoalWord.place(Vector2(200, 210), box, small, low, Vector2.INF, all_of_it)
	_check(small.encloses(r) and clear.call(r, low), "no place clear of both: the cards go first (%s)" % r)
	# a goal that goes by a card, pixel by pixel: the word never jumps from one side of it to the other and back
	var was := Vector2.INF
	var turns := 0
	var side := 0
	for x in range(180, 360):
		var p := GoalWord.place(Vector2(x, 400), box, screen, cards, was)
		var now := int(signf(p.get_center().y - 330.0))
		if side != 0 and now != side:
			turns += 1
		side = now
		was = p.position
	_check(turns <= 1, "a goal that moves by a card: it changes its side once at most (%d)" % turns)


func _word(size: Vector2) -> GoalWord:
	var w := GoalWord.new()
	add_child(w)
	w.set_anchors_and_offsets_preset(Control.PRESET_TOP_LEFT)
	w.size = size
	return w


## A camera that looks over the left goal of a pitch, as the club's broadcast view does.
func _camera() -> Camera3D:
	var cam := Camera3D.new()
	add_child(cam)
	cam.look_at_from_position(Vector3(0, 9, 22), Vector3(-6, 0, 0))
	cam.make_current()
	return cam


func _life() -> void:
	var cam := _camera()
	var tl := _match([["home", "ana", [1, 0]]])
	var w := _word(SCREENS["a computer"])
	_check(w.now().is_empty() and not w.visible, "before a goal there is nothing, and nothing is drawn")
	for calm: bool in [false, true]:
		Layout.less_motion = func() -> bool: return calm
		w.say(tl, tl.goals()[0], Vector3(-6, 2.2, 0))
		var first := w.now()
		_check(not first.is_empty() and float(first.alpha) == 1.0 and float(first.scale) >= 0.5 and w.visible, "a goal: the word is there in that very frame%s" % (" (less motion)" if calm else ""))
		var most := 0.0
		var least := INF
		var shown := 0.0
		var early := 0.0
		for i in 240:
			w.step(1.0 / 60.0)
			var n := w.now()
			if n.is_empty():
				break
			shown += 1.0 / 60.0
			most = maxf(most, n.scale)
			least = minf(least, n.scale)
			early = maxf(early, float(n.scale) if shown > 0.6 else 0.0)
		_check(shown > 1.3 and shown < 1.8 and not w.visible, "for about a second and a half (%.2f s), then it is gone%s" % [shown, " (less motion)" if calm else ""])
		if calm:
			_check(most == 1.0 and least == 1.0 and float(first.scale) == 1.0, "less motion: it does not jump, it is there at its size")
		else:
			_check(most > 1.15 and most < 1.6 and early < 1.02, "it comes in with a jump (to %.2f of its size) and rests" % most)
	Layout.less_motion = func() -> bool: return false
	w.say(tl, tl.goals()[0], Vector3(-6, 2.2, 0))
	for i in 200:
		w.step(0.0)
	_check(not w.now().is_empty(), "a pause holds it")
	w.clear()
	_check(w.now().is_empty() and not w.visible, "it is cleared at once")
	w.queue_free()
	cam.free()


func _over_the_goal() -> void:
	var tl := _match([["home", "ana", [1, 0]]])
	for what: String in SCREENS:
		var size: Vector2 = SCREENS[what]
		get_viewport().size = Vector2i(size)   # the picture the camera fills
		var cam := _camera()
		var w := _word(size)
		var cards: Array[Rect2] = [Rect2(8, 8, size.x * 0.5, 60), Rect2(0, size.y - 60, size.x, 60)]
		w.keep_off = func() -> Array[Rect2]: return cards
		var goal := Vector3(-6, 2.2, 0)
		w.say(tl, tl.goals()[0], goal)
		var n := w.now()
		var at := cam.unproject_position(goal) * (size / get_viewport().get_visible_rect().size)
		var r: Rect2 = n.rect
		_check(Rect2(Vector2.ZERO, size).encloses(r) and absf(r.end.y - at.y) < 1.5 and at.x > r.position.x and at.x < r.end.x,
			"on %s: over the goal (its foot at %s, the goal at %s)" % [what, Vector2(r.get_center().x, r.end.y), at])
		_check(r.size.x < size.x * 0.75 and r.size.x > minf(size.x, size.y) * 0.3 and float(n.small) >= 14.0 and cards.all(func(c: Rect2) -> bool: return not c.intersects(r)),
			"big, but not over it all: %d of %d points wide, its small line %d points" % [r.size.x, size.x, n.small])
		# out of the picture, and behind the camera: at the edge on that side
		for far: Array in [[Vector3(-60, 2.2, 0), -1.0, "far to the left"], [Vector3(60, 2.2, 0), 1.0, "far to the right"], [Vector3(-8, 2.2, 60), -1.0, "behind the camera"]]:
			w.say(tl, tl.goals()[0], far[0])
			var f: Rect2 = w.now().rect
			_check(Rect2(Vector2.ZERO, size).encloses(f) and signf(f.get_center().x - size.x * 0.5) == float(far[1]), "on %s, a goal %s: at that edge" % [what, far[2]])
		w.queue_free()
		cam.free()


## The viewer's own name and the scorer's stay whole: where one of their pills is under the word, it goes beside it,
## near the goal still; anyone else's pill does not move it.
func _names() -> void:
	var tl := _match([["home", "ana", [1, 0]]])
	var viewer: Variant = Feed.snapshot.get("viewer")
	Feed.snapshot["viewer"] = {"person": "noa"}
	for what: String in SCREENS:
		var size: Vector2 = SCREENS[what]
		get_viewport().size = Vector2i(size)
		var cam := _camera()
		var w := _word(size)
		var goal := Vector3(-6, 2.2, 0)
		w.say(tl, tl.goals()[0], goal)
		var free: Rect2 = w.now().rect   # where it stands with no names in its way
		for who: String in ["noa", "ana", "ben"]:
			# a name pill as the club's and the watch's are, on the word's small line (as the keeper's is, before the goal)
			var pill := Rect2((free.get_center() + Vector2(-45.0, free.size.y * 0.5 - 24.0)).round(), Vector2(90, 24))
			var asked: Array[PackedStringArray] = []
			w.names = func(ids: PackedStringArray) -> Array[Rect2]:
				asked.append(ids)
				var out: Array[Rect2] = []
				if ids.has(who):
					out.append(pill)
				return out
			w.say(tl, tl.goals()[0], goal)
			var r: Rect2 = w.now().rect
			_check(not asked.is_empty() and asked[-1].has("ana") and asked[-1].has("noa") and asked[-1].size() == 2,
				"on %s: it asks for the scorer's and the viewer's names (%s)" % [what, asked])
			if who == "ben":
				_check(r == free, "on %s: someone else's name does not move it (%s, without it %s)" % [what, r, free])
				continue
			_check(not r.intersects(pill) and Rect2(Vector2.ZERO, size).encloses(r) and r.get_center().distance_to(free.get_center()) < 60.0,
				"on %s: %s name stays whole, and the word is near the goal still (%s; the name at %s, the word without it at %s)"
				% [what, "the viewer's" if who == "noa" else "the scorer's", r, pill, free])
		w.names = Callable()
		w.queue_free()
		cam.free()
	if viewer == null:
		Feed.snapshot.erase("viewer")
	else:
		Feed.snapshot["viewer"] = viewer


func _old_goals() -> void:
	_eq([GoalWord.fresh(0.0), GoalWord.fresh(0.1), GoalWord.fresh(0.4)], [true, true, true], "a goal in this frame, also a long one: news")
	_eq([GoalWord.fresh(1.0), GoalWord.fresh(30.0), GoalWord.fresh(-0.5)], [false, false, false], "a goal from before: none (a tab that slept, who comes in late)")
