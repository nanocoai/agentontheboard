extends Node
## Checks the computer that grows with the person in a club's practice (PadelSim.grown, PadelGame.grows), and that an
## office and the matches that count play the computer they did (PadelSim.mk_ai).
## - its levels: level 1 hits slower than mk_ai's, near the person, and misses more; each level is at least as strong as
##   the one before in all it does; level 10 hits fast, away from the person, and misses least. A computer of mk_ai's
##   plays as it did: with the new keys at their neutral values its matches are the same, step by step.
## - where it puts the ball: farther from the person at level 10 than mk_ai's, nearer at level 1; at level 10 its balls
##   come down sooner.
## - a person who reads the marks (a small model of one: they run into the mark, and press smash as a star's circle
##   meets it) wins every match against level 1 and few against level 10.
## - a club's practice: level 1 at first; a win makes the next match a level stronger, a loss a level easier, from 1 to
##   10, once a match; this device remembers it. The start card says the level where an office's card has its rule: on a
##   computer at the rule's row, and on an upright phone at the top, inside the screen. The end card says the next
##   match's level ("Next match: level 4 of 10") in the card, above its footer or its buttons, on a computer and on the
##   smallest and a large upright phone; a challenge's and an office's end cards do not.
## - nowhere else: not in an office, not in a challenge or a ghost match, not in a live match, not between two people,
##   not in the demo, not where the computer plays my side too (--padel-bot: tests, films, frame rates). Those play the
##   computer they did (mk_ai), and keep no level.
##   Godot --headless --path client res://tests/test_padel_grows.tscn      (TEST_VERBOSE=1 prints every check)

const A := {"id": "a", "name": "A"}
const B := {"id": "b", "name": "B"}
const CLUB := "res://demo/padel_feed.json"
const OFFICE := "res://demo/feed.json"
const FRAME := 1.0 / 60.0   ## one step of the match a frame (PadelGame.STEP)
const RULE_Y := 100.0       ## where an office's start card has its rule (PadelHud._draw_intro)

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"


func _ready() -> void:
	_levels()
	_neutral()
	_aims()
	_reads_the_marks()
	_check(Feed.load_file(OFFICE) == OK and not WorldWords.is_club(), "the demo office loads")
	OfficeActions.local = true
	await _office()
	_check(Feed.load_file(CLUB) == OK and WorldWords.is_club(), "the padel club's demo loads: a club")
	await _practice()
	await _not_counted()
	await _start_card()
	await _end_card()
	print("test_padel_grows: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	AppQuit.quit(get_tree(), 1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: " + what)
	elif _verbose:
		print("ok: " + what)


## A game over the test, stepped by the test.
func _game(opts: Dictionary) -> PadelGame:
	var g := PadelGame.new()
	add_child(g)
	g.set_process(false)
	g.open(opts)
	return g


func _close(g: PadelGame) -> void:
	g.queue_free()
	await _frames(2)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


# --- the levels ------------------------------------------------------------------------------------------------------------

func _levels() -> void:
	var up := PadelSim.GROWN.size() == PadelSim.LEVELS
	var why := ""
	for i in range(1, PadelSim.LEVELS):
		var a := PadelSim.grown(i)
		var b := PadelSim.grown(i + 1)
		var ok: bool = b.skill >= a.skill and b.pace <= a.pace and b.aim >= a.aim and b.miss <= a.miss and b.smash_p >= a.smash_p
		if not ok:
			why += " %d to %d" % [i, i + 1]
		up = up and ok
	_check(up, "each of the %d levels is at least as strong as the one before: as sure, as fast, as far from the person, misses no more, smashes as often%s" % [PadelSim.LEVELS, why])
	var one := PadelSim.grown(1)
	var top := PadelSim.grown(PadelSim.LEVELS)
	var office := PadelSim.mk_ai(0.8)
	_check(one.skill < office.skill and one.pace > 1.0 and one.aim < 0.0 and one.miss > 1.0,
		"level 1 is easier than the office's computer: less sure, slower, near the person, misses more (%s)" % one)
	_check(top.skill > office.skill and top.pace < 1.0 and top.aim > 0.0 and top.miss < 1.0,
		"level %d is stronger: surer, faster, away from the person, misses less (%s)" % [PadelSim.LEVELS, top])
	_check(PadelSim.grown(0) == PadelSim.grown(1) and PadelSim.grown(PadelSim.LEVELS + 5) == top,
		"a level out of 1 to %d plays the nearest one" % PadelSim.LEVELS)
	_check(not office.has("pace") and not office.has("aim") and not office.has("miss"), "mk_ai's computer has none of the new keys")


## A computer match (the computer plays my side too), as a trace of the ball and the players, step by step.
func _trace(seed_in: int, ai: Dictionary) -> String:
	var sim := PadelSim.new(seed_in)
	sim.new_match("cpu", A, B, {}, {})
	sim.players[0].ai = PadelSim.mk_ai(0.85)
	sim.players[1].ai = ai
	var out := PackedStringArray()
	for n in 60 * 240:
		sim.step()
		out.append("%.4f %.4f %.4f %.4f %.4f %.4f" % [sim.ball.x, sim.ball.y, sim.ball.z, sim.players[0].x, sim.players[1].x, sim.players[1].y])
		if sim.state == "end":
			break
	return sim.score_text() + " " + str(sim.events) + "".join(out).md5_text()


func _neutral() -> void:
	var same := true
	for seed_in in [4, 9, 23]:
		var n := PadelSim.mk_ai(0.8)
		n["pace"] = 1.0
		n["aim"] = 0.0
		n["miss"] = 1.0
		same = same and _trace(seed_in, PadelSim.mk_ai(0.8)) == _trace(seed_in, n)
	_check(same, "mk_ai's computer plays as it did: with pace 1, aim 0 and miss 1 its matches are the same, step by step")
	_check(_trace(4, PadelSim.mk_ai(0.8)) != _trace(4, PadelSim.grown(PadelSim.LEVELS)), "and a grown one plays its own match")


## Where a computer's drives come down, the other player standing at random places on their half: how far from them
## across the court, and how soon, on average (balls that go out or into the net left out).
func _shots(ai: Dictionary) -> Vector2:
	var sim := PadelSim.new(77)
	sim.new_match("cpu", A, B, {}, {})
	sim.skip_intro()
	var rng := RandomNumberGenerator.new()
	rng.seed = 5
	var far := 0.0
	var soon := 0.0
	var n := 0
	for i in 300:
		sim.players[1].ai = ai.duplicate(true)
		var me := sim.players[0]
		me.x = rng.randf_range(PadelSim.CX0 + 40.0, PadelSim.NX - 60.0)
		me.y = rng.randf_range(PadelSim.CY0 + 30.0, PadelSim.CY1 - 30.0)
		var b := sim.ball
		b.x = PadelSim.CX1 - 120.0
		b.y = rng.randf_range(PadelSim.CY0 + 60.0, PadelSim.CY1 - 60.0)
		b.z = 30.0
		b.last = -1
		b.bounces = 1
		b.hits = 1
		b.live = true
		sim.players[1].x = b.x + 14.0
		sim.players[1].y = b.y
		sim._hit(sim.players[1], "drive")
		var at := sim.landing(b)
		if not at.is_empty():
			far += absf(float(at.y) - me.y)
			soon += float(at.t)
			n += 1
	return Vector2(far, soon) / maxf(1.0, n)


func _aims() -> void:
	var one := _shots(PadelSim.grown(1))
	var office := _shots(PadelSim.mk_ai(0.8))
	var top := _shots(PadelSim.grown(PadelSim.LEVELS))
	_check(one.x < office.x and office.x < top.x,
		"across the court its drives come down nearer the person at level 1 and farther at level %d than the office's computer's: %.0f, %.0f, %.0f px" % [PadelSim.LEVELS, one.x, office.x, top.x])
	_check(top.y < office.y and office.y < one.y,
		"and sooner at level %d, later at level 1: %.2f, %.2f, %.2f s" % [PadelSim.LEVELS, top.y, office.y, one.y])


## A person who reads the marks, roughly: `react` seconds after what they see they run into the mark (their feet up to
## PadelMark.ROOM from its middle, at random), and at a star they press smash as its circle meets it (up to 0.1 s early or
## late). Without a mark they run after the ball. Returns whether they won, and the points.
func _person(level: int, seed_in: int, react := 0.5) -> Vector3:
	var sim := PadelSim.new(seed_in)
	var rng := RandomNumberGenerator.new()
	rng.seed = seed_in * 7 + 1
	sim.new_match("cpu", A, B, {}, {})
	sim.players[1].ai = PadelSim.grown(level)
	var me := sim.players[0]
	var seen: Array = []
	var delay := roundi(react * 60.0)
	var hits := -1
	var off := Vector2.ZERO
	var press_at := -1
	for n in 60 * 240:
		seen.append([sim.ball.copy(), sim.state])
		if seen.size() > delay + 1:
			seen.pop_front()
		var b: PadelSim.Ball = seen[0][0]
		var to := Vector2(PadelSim.CX0 + 125.0, PadelSim.MIDY)
		if seen[0][1] == "play" and b.live and b.last == 1:
			var place := sim.landing(b)
			if b.hits != hits:
				hits = b.hits
				off = Vector2.from_angle(rng.randf() * TAU) * PadelMark.ROOM * sqrt(rng.randf()) / Vector2(PadelView.KX, PadelView.KZ)
				press_at = -1
				if not place.is_empty() and PadelMark.smash_at(sim, b, me, place):
					var mid := sim.meets(b, me, float(place.x), float(place.y))
					press_at = n - delay + roundi((float(mid.t) / sim.next_slow() - PadelMark.LEAD + rng.randf_range(-0.1, 0.1)) * 60.0)
			to = Vector2(float(place.x), float(place.y)) + off if not place.is_empty() else Vector2(minf(b.x, PadelSim.NX - 30.0), b.y)
		if n == press_at:
			sim.press_smash(0)
		sim.set_input(0, 0.0, 0.0, true, to.x, to.y - 20.0)
		sim.step()
		sim.drain_fx()
		if sim.state == "end":
			break
	return Vector3(1.0 if sim.winner == me.side else 0.0, me.score, sim.players[1].score)


func _reads_the_marks() -> void:
	var at := {}
	for level: int in [1, PadelSim.LEVELS]:
		var sum := Vector3.ZERO
		for i in 6:
			sum += _person(level, 300 + i)
		at[level] = sum
	var one: Vector3 = at[1]
	var top: Vector3 = at[PadelSim.LEVELS]
	_check(one.x == 6.0, "who reads the marks (reacting in half a second) beats level 1 every time: %d of 6, points %d to %d" % [one.x, one.y, one.z])
	_check(top.x <= 2.0 and top.z > top.y, "and level %d mostly beats them: they win %d of 6, points %d to %d" % [PadelSim.LEVELS, top.x, top.y, top.z])


# --- a club's practice -------------------------------------------------------------------------------------------------------

## The match ends, won by me (or by the computer): as the game sees it, once.
func _ends(g: PadelGame, i_win: bool) -> void:
	g.sim.winner = g.sim.players[0 if i_win else 1].side
	g.sim.loser = -g.sim.winner
	g.sim.state = "end"
	g._process(0.0)
	g._process(0.0)


func _saved() -> int:
	return int(AppSettings.get_value("padel", "level", 0))


func _practice() -> void:
	_check(_saved() == 0, "the test starts with no level kept")
	var g := _game({"mode": "cpu", "seed": 3})
	_check(g.grows() and g.level == 1 and g.sim.players[1].ai == PadelSim.grown(1),
		"a club's first practice against the computer plays level 1 (got %d)" % g.level)
	_check(g.level_line().contains("Level 1 of %d" % PadelSim.LEVELS), "and its start card says so: %s" % g.level_line())
	_check(g.sim.players[0].ai.is_empty(), "the person's own player stays theirs")
	_check(g.next_line().is_empty(), "no next level before the end")
	_ends(g, true)
	_check(_saved() == 2, "a win: the next match is a level stronger, once (kept %d)" % _saved())
	_check(g.next_line() == "Next match: level 2 of %d" % PadelSim.LEVELS, "  and the end card says so: %s" % g.next_line())
	g._end_tap()
	_check(g.level == 2 and g.sim.players[1].ai == PadelSim.grown(2) and g.level_line().contains("Level 2 of"),
		"the rematch plays level 2 and says so (got %d)" % g.level)
	_check(g.next_line().is_empty(), "  and has no next level till its end")
	_ends(g, false)
	_check(_saved() == 1 and g.next_line() == "Next match: level 1 of %d" % PadelSim.LEVELS,
		"a loss: a level easier (kept %d): %s" % [_saved(), g.next_line()])
	g.start("cpu")
	_ends(g, false)
	_check(_saved() == 1 and g.next_line().contains("level 1 of"), "never easier than level 1 (kept %d): %s" % [_saved(), g.next_line()])
	AppSettings.set_value("padel", "level", PadelSim.LEVELS)
	g.start("cpu")
	_ends(g, true)
	_check(g.level == PadelSim.LEVELS and _saved() == PadelSim.LEVELS and g.next_line().contains("level %d of" % PadelSim.LEVELS),
		"never stronger than level %d (kept %d): %s" % [PadelSim.LEVELS, _saved(), g.next_line()])
	g.start("cpu")
	g.sim.skip_intro()
	for i in 120:
		g._process(FRAME)
	g.go_back()
	_check(_saved() == PadelSim.LEVELS, "a match left before its end changes nothing")
	await _close(g)
	for kept: Variant in [0, -3, 99, "x"]:
		AppSettings.set_value("padel", "level", kept)
		g = _game({"mode": "cpu", "seed": 3})
		_check(g.level == clampi(int(kept), 1, PadelSim.LEVELS), "a kept level of %s plays level %d" % [kept, g.level])
		await _close(g)
	AppSettings.set_value("padel", "level", 4)
	g = _game({"mode": "menu", "seed": 3})
	_check(g.level == 0 and g.level_line().is_empty(), "the menu plays no level")
	g.start("cpu")
	_check(g.level == 4, "a practice started from the menu plays the kept level (got %d)" % g.level)
	await _close(g)


## Not in a match that counts, nor where nobody or two people play: the computer it had, no level, nothing kept.
func _not_counted() -> void:
	AppSettings.set_value("padel", "level", 5)
	for opts: Dictionary in [{"mode": "cpu", "match": "m1"}, {"mode": "cpu", "match": "m1", "ghost": true}, {"mode": "2p"}, {"mode": "demo"},
			{"mode": "cpu", "bot": true}]:
		opts["seed"] = 3
		var g := _game(opts)
		var cpu := g.sim.players[1].ai
		_check(not g.grows() and g.level == 0 and g.level_line().is_empty() and (cpu.is_empty() or not cpu.has("pace")),
			"a club's %s: no level, the computer it had (%s)" % [opts, cpu.get("skill", "nobody")])
		if g.mode == "cpu":
			_check(cpu == PadelSim.mk_ai(0.8), "  the office's computer, mk_ai(0.8)")
		_ends(g, true)
		_check(_saved() == 5, "  and its end changes no level")
		await _close(g)
	var g := _game({"mode": "cpu", "seed": 3})
	var lv := PadelLive.new()
	g.live = lv
	_check(not g.grows(), "nor a live match")
	g.live = null
	lv.free()
	await _close(g)


func _office() -> void:
	AppSettings.set_value("padel", "level", 5)
	var g := _game({"mode": "cpu", "seed": 3})
	_check(not g.grows() and g.level == 0 and g.level_line().is_empty() and g.sim.players[1].ai == PadelSim.mk_ai(0.8),
		"an office's practice plays the computer it did (mk_ai(0.8)), with no level")
	await _close(g)
	g = _game({"mode": "cpu", "match": "m1", "seed": 3})
	_check(g.sim.players[1].ai == PadelSim.mk_ai(0.8) and g.level == 0, "an office's challenge plays the computer it did")
	await _close(g)
	g = _game({"mode": "cpu", "seed": 3})
	g.hud.record = true
	await _frames(2)
	var row := false
	for d: Array in g.hud.drawn_all:
		row = row or String(d[0]).begins_with("Level ")
	_check(not row, "its start card says no level")
	_ends(g, true)
	_check(_saved() == 5, "and its end changes no level")
	await _close(g)
	AppSettings.set_value("padel", "level", null)


## The start card says the level where an office's card has its rule: on a computer at its row, on an upright phone at the
## top (above the players' cards), inside the screen and in words of PadelHud.UP_TEXT points at least.
func _start_card() -> void:
	AppSettings.set_value("padel", "level", 3)
	var g := _game({"mode": "cpu", "seed": 3})
	g.hud.record = true
	await _frames(2)
	var line := g.level_line()
	var at: Variant = g.hud.drawn.get(line)
	_check(at is Rect2 and absf((at as Rect2).get_center().y - RULE_Y) < 12.0 and (at as Rect2).size.x <= 900.0,
		"a club's start card says the level at the rule's row: %s (%s)" % [line, at])
	await _close(g)
	var size := Vector2i(412, 915)
	get_tree().root.content_scale_size = size
	Layout.force(true, false)
	g = _game({"mode": "cpu", "seed": 3})
	g.hud.record = true
	await _frames(2)
	var parts := []
	var top := INF
	for d: Array in g.hud.drawn_up:
		if String(d[3]) != "screen":
			continue
		var r: Rect2 = d[1]
		if line.begins_with(String(d[0]).substr(0, 12)) or line.contains(String(d[0])):
			parts.append(d)
		elif String(d[0]) == g.intro_line():
			top = minf(top, r.position.y)
	var inside := not parts.is_empty()
	for d: Array in parts:
		var r: Rect2 = d[1]
		inside = inside and r.position.x >= 0.0 and r.end.x <= g.hud.size.x and r.end.y < top and float(d[2]) >= PadelHud.UP_TEXT - 0.01
	_check(inside, "an upright phone's start card says it at the top, inside the screen, in words of %d points at least: %s" % [PadelHud.UP_TEXT, parts])
	await _close(g)
	Layout.force(false)
	get_tree().root.content_scale_size = Layout.DESKTOP_BASE
	AppSettings.set_value("padel", "level", null)


## The end card of a club's practice says the next match's level, inside the card, above its footer (a computer) or its
## buttons (an upright phone, the smallest and a large one); a challenge's and an office's do not.
func _end_card() -> void:
	AppSettings.set_value("padel", "level", 3)
	var g := _game({"mode": "cpu", "seed": 3})
	g.hud.record = true
	_ends(g, true)
	g.sim.state_t = 3.0
	await _frames(2)
	var next := g.next_line()
	var at: Variant = g.hud.drawn.get(next)
	var foot: Variant = g.hud.drawn.get(g.result_footer())
	_check(next == "Next match: level 4 of %d" % PadelSim.LEVELS and at is Rect2 and foot is Rect2
		and (at as Rect2).position.x >= 160.0 and (at as Rect2).end.x <= 800.0 and (at as Rect2).end.y <= (foot as Rect2).position.y,
		"a club's practice: the end card says the next level in the card, above its footer: %s (%s, footer %s)" % [next, at, foot])
	await _close(g)
	for size: Vector2i in [Vector2i(360, 640), Vector2i(412, 915)]:
		get_tree().root.content_scale_size = size
		Layout.force(true, false)
		AppSettings.set_value("padel", "level", 3)
		g = _game({"mode": "cpu", "seed": 3})
		g.hud.record = true
		_ends(g, false)
		g.sim.state_t = PadelPhone.RESULT_AT + PadelPhone.RESULT_IN + 0.1
		await _frames(2)
		var line: Variant = null
		var buttons := INF
		for d: Array in g.hud.drawn_up:
			if String(d[3]) != "screen":
				continue
			if String(d[0]) == g.next_line():
				line = d
			elif String(d[0]) in ["Rematch", "Menu", "Close"]:
				buttons = minf(buttons, (d[1] as Rect2).position.y)
		var r: Rect2 = line[1] if line != null else Rect2()
		_check(g.next_line().contains("level 2 of") and line != null and r.position.x >= 0.0 and r.end.x <= g.hud.size.x
			and r.end.y < buttons and float(line[2]) >= PadelHud.UP_TEXT - 0.01,
			"an upright phone of %s: the end card says it above its buttons, inside the screen: %s" % [size, line])
		await _close(g)
	Layout.force(false)
	get_tree().root.content_scale_size = Layout.DESKTOP_BASE
	g = _game({"mode": "cpu", "match": "m1", "seed": 3})
	g.hud.record = true
	_ends(g, true)
	g.sim.state_t = 3.0
	await _frames(2)
	var said := false
	for t: String in g.hud.drawn:
		said = said or t.begins_with("Next match")
	_check(g.next_line().is_empty() and not said, "a challenge's end card says no level")
	await _close(g)
	Feed.load_file(OFFICE)
	g = _game({"mode": "cpu", "seed": 3})
	g.hud.record = true
	_ends(g, true)
	g.sim.state_t = 3.0
	await _frames(2)
	said = false
	for t: String in g.hud.drawn:
		said = said or t.begins_with("Next match")
	_check(g.next_line().is_empty() and not said, "nor an office's")
	await _close(g)
	Feed.load_file(CLUB)
	AppSettings.set_value("padel", "level", null)
