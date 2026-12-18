extends Node
## Checks what a club's padel game does for a newcomer (PadelGame.helps), and that an office's game stays as it was: the
## mark on the court where the next ball comes down (PadelMark), and a word over the player who was too late.
## - PadelSim.landing says where a ball comes down, for every kind of shot and at match point too (the slower steps, also
##   for a serve: the match slows down in the step after it),
##   past the side glass too, and nothing for a ball that the net takes, that goes out or that falls on the hitter's own
##   half. PadelSim.meets says the step in which the racket of somebody who stands somewhere has the ball, and how high
##   it is then, as the match then plays it (with a coffee and a better racket too).
## - who gets a mark: who plays at this screen (both at one screen; a live match's guest the right one), never the
##   computer; nobody in an office, where nothing is drawn on the court.
## - in a club's matches against the computer (which plays my side too): a mark from the other's hit until the ball comes
##   down or is hit back, as close to where it comes down as half a step of its flight. A star where a smash works:
##   pressed as its circle meets it, the ball is smashed from its middle, its back, its front and its sides. Filled: who
##   stands still there has the ball before it comes down. The mark is drawn once behind the start card, unseen (the web
##   build compiles its shader then, not at the first ball), also for a match started from the menu.
## - "2 bounces" over who was too late, and nothing else of a match changes (its effects, step by step); not in an office.
## - the start card says what the marks mean in a club, on a computer and on an upright phone; not in an office. Its
##   pictures of them are meshes made once, not new shapes in every frame.
## - no marks in a club's match against the computer for a bet (a challenge, a ghost match, a live match that fell back):
##   its start card says so, on a computer and on an upright phone.
## - a live match's guest: its marks go by the host's ball.
##   Godot --headless --path client res://tests/test_padel_land_ring.tscn      (TEST_VERBOSE=1 prints every check)

const A := {"id": "a", "name": "A"}
const B := {"id": "b", "name": "B"}
const CLUB := "res://demo/padel_feed.json"
const OFFICE := "res://demo/feed.json"
const FRAME := 1.0 / 60.0   ## one step of the match a frame (PadelGame.STEP)

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"


func _ready() -> void:
	_look_ahead()
	_glass_net_out()
	_two_bounces_only()
	_check(Feed.load_file(OFFICE) == OK and not WorldWords.is_club(), "the demo office loads")
	OfficeActions.local = true
	await _office()
	_check(Feed.load_file(CLUB) == OK and WorldWords.is_club(), "the padel club's demo loads: a club")
	await _who()
	await _club_match(41)
	await _club_match(57)
	await _start_card()
	await _for_a_bet()
	await _live_guest()
	print("test_padel_land_ring: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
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


# --- the look-ahead, against the match's own steps ------------------------------------------------------------------------

## Where the ball first touches the ground if nobody hits it: {x, y, t}; {} if the net takes it, it goes out, or it falls on
## the hitter's own half.
func _comes_down(sim: PadelSim, b: PadelSim.Ball) -> Dictionary:
	var dt := PadelSim.DT * sim.next_slow()
	var c := b.copy()
	for k in 600:
		if sim._phys(c, dt, false) == "dead":
			return {}
		if c.z <= 0.0:
			return {} if (c.x < PadelSim.NX) == (b.last < 0) else {"x": c.x, "y": c.y, "t": (k + 1) * dt}
	return {}


## The step in which p's racket has the ball if p stands at (x, y), by the rules of PadelSim._try_hits: {t, z}; {} if it
## comes down first.
func _comes_to(sim: PadelSim, b: PadelSim.Ball, p: PadelSim.Player, x: float, y: float) -> Dictionary:
	var dt := PadelSim.DT * sim.next_slow()
	var e := b.copy()
	for k in 600:
		var d := Vector2(e.x - (x + p.face() * PadelSim.RACKET_AT), (e.y - y) * 1.1).length()
		if (e.x < PadelSim.NX) == (p.side < 0) and e.z <= PadelSim.TOO_HIGH and d <= sim.reach_of(p):
			return {"t": k * dt, "z": e.z}
		if sim._phys(e, dt, false) == "dead" or e.z <= 0.0:
			return {}
	return {}


## Whole matches between two computers: at each hit, where and when the ball comes down, and when the racket of somebody
## who stands at places of the half it flies to has it.
func _look_ahead() -> void:
	var kinds := {}
	var told := 0
	var slow := 0
	var wrong := PackedStringArray()
	var worst := 0.0   # how far off the place was, in half steps of the ball's flight
	var late := 0.0    # and the time, in steps
	var asked := 0
	var meets_wrong := PackedStringArray()
	var rng := RandomNumberGenerator.new()
	rng.seed = 11
	for i in 16:
		var sim := PadelSim.new(700 + i)
		sim.new_match("demo", A, B, {}, {})
		var hits := 0
		while sim.state != "end" and sim.frame < 60 * 300:
			sim.step()
			sim.drain_fx()
			var b := sim.ball
			if sim.state != "play" or b.hits == hits:
				continue
			hits = b.hits
			kinds[b.kind] = int(kinds.get(b.kind, 0)) + 1
			var said := sim.landing(b)
			var real := _comes_down(sim, b)
			if said.is_empty() != real.is_empty():
				if wrong.size() < 5:
					wrong.append("%s: said %s, came %s" % [b.kind, said, real])
				continue
			if real.is_empty():
				continue
			told += 1
			if sim.next_slow() < 1.0:
				slow += 1
			var dt := PadelSim.DT * sim.next_slow()
			worst = maxf(worst, Vector2(real.x - said.x, real.y - said.y).length() / (0.5 * Vector2(b.vx, b.vy).length() * dt))
			late = maxf(late, absf(float(real.t) - float(said.t)) / dt)
			# somebody who stands somewhere on the half it flies to, now and then with a coffee or a better racket
			var p := PadelSim.Player.new()
			p.side = -b.last
			p.coffee = 2.0 if rng.randf() < 0.25 else 0.0
			p.gear = {"reach": 7.5} if rng.randf() < 0.25 else {}
			for n in 4:
				var x := rng.randf_range(PadelSim.NX, PadelSim.CX1) if p.side > 0 else rng.randf_range(PadelSim.CX0, PadelSim.NX)
				if n == 0:   # and at the place it comes down
					x = float(said.x)
				var y := rng.randf_range(PadelSim.CY0, PadelSim.CY1) if n > 0 else float(said.y)
				var m := sim.meets(b, p, x, y)
				var c := _comes_to(sim, b, p, x, y)
				asked += 1
				if m.is_empty() != c.is_empty() or (not m.is_empty() and (absf(float(m.t) - float(c.t)) > 0.0001
						or absf(float(m.z) - float(c.z)) > 0.01)):
					if meets_wrong.size() < 5:
						meets_wrong.append("%s at (%.0f, %.0f): said %s, came %s" % [b.kind, x, y, m, c])
	_check(kinds.size() == 4 and told > 500 and slow > 10,
		"the look-ahead: balls of every kind (%s), %d of them came down on the half they flew to, %d at match point" % [kinds, told, slow])
	_check(wrong.is_empty(), "landing says where each ball comes down, and nothing for one that does not (net, out, own half): %s" % "; ".join(wrong))
	_check(worst <= 1.0001 and late <= 0.5001,
		"the place within half a step of the ball's flight (at most %.2f half steps), the time within half a step (%.2f)" % [worst, late])
	_check(asked > 2000 and meets_wrong.is_empty(),
		"meets says the step the racket has the ball, and its height, as the match plays it (%d asked): %s" % [asked, "; ".join(meets_wrong)])


func _ball(x: float, y: float, z: float, vx: float, vy: float, vz: float, last: int) -> PadelSim.Ball:
	var b := PadelSim.Ball.new()
	b.x = x
	b.y = y
	b.z = z
	b.vx = vx
	b.vy = vy
	b.vz = vz
	b.last = last
	b.live = true
	b.hits = 3
	return b


## Balls made for it: one that the side glass turns back before it comes down, one into the net, one out, one on the
## hitter's own half, and one that came down already.
func _glass_net_out() -> void:
	var sim := PadelSim.new(1)
	sim.new_match("demo", A, B, {}, {})
	var b := _ball(PadelSim.NX + 150.0, PadelSim.CY1 - 40.0, 70.0, -420.0, 330.0, 260.0, 1)
	var said := sim.landing(b)
	var real := _comes_down(sim, b)
	var off := Vector2(float(real.get("x", 0.0)) - float(said.get("x", 0.0)), float(real.get("y", 0.0)) - float(said.get("y", 0.0)))
	_check(not said.is_empty() and not real.is_empty() and float(real.y) < PadelSim.CY1 - 100.0
		and off.length() <= Vector2(b.vx, b.vy).length() * PadelSim.DT,
		"a ball that the side glass turns back: where it comes down (said %s, came %s)" % [said, real])
	var p := PadelSim.Player.new()
	p.side = -1
	var m := sim.meets(b, p, float(real.x) - 20.0, float(real.y))
	var c := _comes_to(sim, b, p, float(real.x) - 20.0, float(real.y))
	_check(not m.is_empty() and not c.is_empty() and absf(float(m.t) - float(c.t)) < 0.0001 and absf(float(m.z) - float(c.z)) < 0.01,
		"and when a racket there has it (said %s, came %s)" % [m, c])
	for made: Array in [["into the net", _ball(PadelSim.NX + 120.0, PadelSim.MIDY, 12.0, -520.0, 0.0, 10.0, 1)],
			["out", _ball(PadelSim.NX + 20.0, PadelSim.MIDY, 60.0, -1500.0, 40.0, 200.0, 1)],
			["on the hitter's own half", _ball(PadelSim.NX + 120.0, PadelSim.MIDY, 20.0, -100.0, 0.0, 50.0, 1)]]:
		var e: PadelSim.Ball = made[1]
		_check(sim.landing(e).is_empty() and _comes_down(sim, e).is_empty(), "no place for a ball " + String(made[0]))
	var down := _ball(PadelSim.NX - 120.0, PadelSim.MIDY, 30.0, -300.0, 0.0, 200.0, 1)
	down.bounces = 1
	_check(sim.landing(down).is_empty(), "no place for a ball that came down already")


## The word over who was too late: two matches of the same seed, one with it. Only its bubbles differ, one for each point
## that two bounces ended, over that point's loser.
func _two_bounces_only() -> void:
	var a := PadelSim.new(77)
	var b := PadelSim.new(77)
	b.tells_why = true
	a.new_match("demo", A, B, {}, {})
	b.new_match("demo", A, B, {}, {})
	var fa: Array = []
	var fb: Array = []
	var told := 0
	var over_loser := 0
	while a.state != "end" and a.frame < 60 * 300:
		a.step()
		b.step()
		fa.append_array(a.drain_fx())
		for e: Array in b.drain_fx():
			if String(e[0]) == "b" and String(e[1]) == "2 bounces":
				told += 1
				var w := int(((b.stats.points as Array).back() as Dictionary).w)
				var l := b.player_of(-w)
				if is_equal_approx(float(e[2]), l.x) and is_equal_approx(float(e[3]), l.y):
					over_loser += 1
			else:
				fb.append(e)
	var dbl := 0
	for ev: Dictionary in a.events:
		if String(ev.get("type", "")) == "dbl":
			dbl += 1
	_check(a.state == "end" and dbl > 0 and told == dbl and over_loser == dbl,
		"\"2 bounces\" for each point two bounces ended (%d of %d), over its loser (%d)" % [told, dbl, over_loser])
	_check(fa == fb and str(a.events) == str(b.events) and a.score_text() == b.score_text(),
		"and nothing else of the match changes: the same effects, step by step (%d), the same points (%s)" % [fa.size(), a.score_text()])
	var none := 0
	for e: Array in fa:
		if String(e[0]) == "b" and String(e[1]) == "2 bounces":
			none += 1
	_check(none == 0, "without it (an office): no such word")


# --- the game -------------------------------------------------------------------------------------------------------------

## An office's game: no marks, no word, nothing drawn on the court, no key on the start card.
func _office() -> void:
	var g := _game({"mode": "cpu", "seed": 41, "bot": true})
	_check(not g.helps and not g.sim.tells_why and g.marks_for().is_empty(), "an office's game helps as it did: no marks, no word")
	g.hud.record = true
	await _frames(2)
	_check(g.hud.drawn.has(g.intro_line()) and not g.hud.drawn.has(PadelHud.MARK_RING),
		"an office's start card says nothing of marks")
	g.sim.skip_intro()
	var drawn := false
	var hits := 0
	for i in 60 * 45:
		var was := g.sim.ball.hits
		g._process(FRAME)
		drawn = drawn or g.view.mark_of(0).visible or g.view.mark_of(1).visible
		hits += 1 if g.sim.ball.hits > was else 0
	_check(not drawn and hits > 20, "nothing is drawn on an office's court (%d hits)" % hits)
	await _close(g)


## Who gets a mark in a club: who plays at this screen.
func _who() -> void:
	for m: String in ["cpu", "demo", "2p"]:
		var g := _game({"mode": m, "seed": 3})
		var want := "[0]" if m == "cpu" else ("[]" if m == "demo" else "[0, 1]")
		_check(g.helps and g.sim.tells_why and str(g.marks_for()) == want
			and g.view.mark_of(0).on == want.contains("0") and g.view.mark_of(1).on == want.contains("1"),
			"a club's %s game marks the court for %s (got %s)" % [m, want, g.marks_for()])
		await _close(g)
	var g := _game({"mode": "cpu", "seed": 3})
	var lv := PadelLive.new()
	g.live = lv
	lv.is_host = false
	g.mode = "live"
	_check(str(g.marks_for()) == "[1]", "a live match's guest plays the right one: its mark (got %s)" % g.marks_for())
	g.live = null
	lv.free()
	await _close(g)
	# a match started from the menu: drawn unseen behind its start card too
	g = _game({"mode": "menu", "seed": 3})
	for i in 40:
		g._process(FRAME)
	var before := g.view.mark_of(0).visible
	g.start("cpu")
	g._process(FRAME)
	_check(not before and g.view.mark_of(0).visible and g.view.mark_of(0)._shown == 0.0,
		"a match started from the menu: its mark is drawn unseen behind the start card (not in the menu)")
	for i in 40:
		g._process(FRAME)
	_check(not g.view.mark_of(0).visible, "and not after the start card's first half second")
	await _close(g)


## A club's match against the computer, which plays my side too (as a person would, roughly): the mark, ball by ball.
func _club_match(seed_in: int) -> void:
	var g := _game({"mode": "cpu", "seed": seed_in, "bot": true})
	var m := g.view.mark_of(0)
	g._process(FRAME)
	_check(m.visible and m._shown == 0.0 and not g.view.mark_of(1).visible,
		"seed %d: the mark is drawn behind the start card, unseen (its shader is ready before the first ball)" % seed_in)
	g.sim.skip_intro()
	var st := {"marks": 0, "stars": 0, "fills": 0, "came": 0, "hit": 0, "off": 0.0, "wrong": PackedStringArray(),
		"star_bad": PackedStringArray(), "star_tries": 0, "fill_bad": PackedStringArray(), "other": false}
	var comes := {}         # hits -> whether that ball comes down on my half (stepped on, as nobody hits it)
	var was := false
	var start := {}         # the mark as it came: where, and its ball's speed
	var filled_for := -1
	for i in 60 * 150:
		g._process(FRAME)
		var sim := g.sim
		var b := sim.ball
		if b.hits == 0:   # a new rally (the hits count again)
			comes.clear()
		if not comes.has(b.hits):
			comes[b.hits] = sim.state == "play" and b.last == 1 and not _comes_down(sim, b).is_empty()
		var want := sim.state == "play" and b.last == 1 and b.bounces == 0 and bool(comes[b.hits])
		if m.told != want and st.wrong.size() < 5:
			st.wrong.append("frame %d: told %s, the ball (%s, hits %d, by %d, bounces %d)" % [i, m.told, sim.state, b.hits, b.last, b.bounces])
		st.other = st.other or g.view.mark_of(1).visible
		if m.told and not was:
			st.marks += 1
			start = {"at": m.position, "hits": b.hits, "v": Vector2(b.vx, b.vy), "dt": PadelSim.DT * sim.next_slow()}
			if m.star:
				st.stars += 1
				_star_tries(g, st)
		if m.told and m.fits and filled_for != b.hits:
			filled_for = b.hits
			st.fills += 1
			_fill_try(g, st)
		if was and not m.told and not start.is_empty() and b.hits == int(start.hits) and b.bounces > 0:
			st.came += 1
			var land := PadelView.at(b.x, b.y)
			var at: Vector3 = start.at
			var v: Vector2 = start.v
			# how far off, against half a step of its flight (1: half a step), and a millimetre
			var off := Vector2((land.x - at.x) / (0.5 * absf(v.x) * float(start.dt) * PadelView.KX + 0.001),
				(land.z - at.z) / (0.5 * absf(v.y) * float(start.dt) * PadelView.KZ + 0.001))
			st.off = maxf(float(st.off), maxf(absf(off.x), absf(off.y)))
		elif was and not m.told and b.hits == int(start.get("hits", -1)) + 1:
			st.hit += 1
		was = m.told
		if sim.state == "end":
			break
	_check(g.sim.state == "end" and int(st.marks) > 15 and int(st.stars) > 3 and int(st.came) > 8 and int(st.hit) > 2,
		"seed %d: a whole match (%s) with marks (%d: %d stars, %d came down, %d hit before)" % [seed_in, g.sim.state, st.marks, st.stars, st.came, st.hit])
	_check((st.wrong as PackedStringArray).is_empty(),
		"seed %d: a mark from the other's hit until the ball comes down or is hit back, and only then: %s" % [seed_in, "; ".join(st.wrong)])
	_check(not bool(st.other), "seed %d: none for the computer's player" % seed_in)
	_check(float(st.off) <= 1.0001, "seed %d: where it comes down, within half a step of its flight (%.2f)" % [seed_in, st.off])
	_check(int(st.star_tries) >= 5 * int(st.stars) and (st.star_bad as PackedStringArray).is_empty(),
		"seed %d: a star: pressed as its circle meets it, a smash from anywhere in it (%d tries): %s" % [seed_in, st.star_tries, "; ".join(st.star_bad)])
	_check(int(st.fills) > 5 and (st.fill_bad as PackedStringArray).is_empty(),
		"seed %d: filled: who stands still there has the ball before it comes down (%d): %s" % [seed_in, st.fills, "; ".join(st.fill_bad)])
	await _close(g)


## A copy of the match from here, with my player a person who stands at `at`, still (the computer played it), with no
## power shot ready (a press would fire that at any height).
func _standing(sim: PadelSim, at: Vector2) -> PadelSim:
	var c := sim.copy()
	var q := c.players[0]
	q.ai = {}
	q.ps_ready = false
	q.x = at.x
	q.y = at.y
	q.vx = 0.0
	q.vy = 0.0
	c.set_input(0, 0.0, 0.0)
	return c


## Plays a copy on until my player hits the ball (its kind), the ball comes down ("came down") or the rally ends; `press`:
## the step before which the smash is pressed (-1 none).
func _plays_on(c: PadelSim, press := -1) -> String:
	var hits := c.ball.hits
	for k in 300:
		if k == press:
			c.press_smash(0)
		c.step()
		c.drain_fx()
		if c.ball.hits != hits:
			return c.ball.kind if c.ball.last == -1 else "hit by the other"
		if c.ball.bounces > 0 or c.state != "play":
			return "came down"
	return "nothing"


## A star: a person who stands in it (its middle, its back, its front, its sides) and presses as its circle meets it smashes.
func _star_tries(g: PadelGame, st: Dictionary) -> void:
	var sim := g.sim
	var place := sim.landing(sim.ball)
	var mid := sim.meets(sim.ball, sim.players[0], float(place.x), float(place.y))
	var press := maxi(0, roundi((float(mid.t) / sim.next_slow() - PadelMark.LEAD) / FRAME))
	var room := Vector2(PadelMark.ROOM / PadelView.KX, PadelMark.ROOM / PadelView.KZ) * 0.98
	for off: Vector2 in [Vector2.ZERO, Vector2(-room.x, 0.0), Vector2(room.x, 0.0), Vector2(0.0, -room.y), Vector2(0.0, room.y)]:
		var kind := _plays_on(_standing(sim, Vector2(float(place.x), float(place.y)) + off), press)
		st.star_tries += 1
		if kind != "smash" and (st.star_bad as PackedStringArray).size() < 5:
			st.star_bad.append("hits %d, %s from the middle: %s" % [sim.ball.hits, off, kind])


## Filled: a person who stands still where my player is now has the ball before it comes down.
func _fill_try(g: PadelGame, st: Dictionary) -> void:
	var p := g.sim.players[0]
	var kind := _plays_on(_standing(g.sim, Vector2(p.x, p.y)))
	if kind in ["came down", "hit by the other", "nothing"] and (st.fill_bad as PackedStringArray).size() < 5:
		st.fill_bad.append("hits %d at (%.0f, %.0f): %s" % [g.sim.ball.hits, p.x, p.y, kind])


## The start card says what the marks mean in a club: on a computer, and on an upright phone (in points, inside it).
func _start_card() -> void:
	var g := _game({"mode": "cpu", "seed": 3})
	g.hud.record = true
	await _frames(2)
	_check(g.hud.drawn.has(PadelHud.MARK_RING) and g.hud.drawn.has(PadelHud.MARK_STAR),
		"a club's start card says what the marks mean: %s, %s" % [PadelHud.MARK_RING, PadelHud.MARK_STAR])
	var made := PadelMark._pictures.size()
	await _frames(20)
	_check(made >= 2 and PadelMark._pictures.size() == made,
		"its pictures of the marks are meshes made once: %d, none more in 20 frames" % made)
	_check(PadelMark._pictures.keys().all(func(k: Variant) -> bool: return k is int),
		"  found by a number, not by words made in each frame: %s" % [PadelMark._pictures.keys()])
	await _close(g)
	g = _game({"mode": "demo", "seed": 3})
	g.hud.record = true
	await _frames(2)
	_check(not g.hud.drawn.has(PadelHud.MARK_RING), "not before a game nobody plays (the demo)")
	await _close(g)
	var size := Vector2i(412, 915)
	get_tree().root.content_scale_size = size
	Layout.force(true, false)
	g = _game({"mode": "cpu", "seed": 3})
	g.hud.record = true
	await _frames(2)
	var words := []
	for d: Array in g.hud.drawn_up:
		if String(d[0]) in [PadelHud.MARK_RING, PadelHud.MARK_STAR] and String(d[3]) == "screen":
			words.append(d)
	var inside := words.size() == 2
	for d: Array in words:
		var r: Rect2 = d[1]
		inside = inside and r.position.x >= 0.0 and r.end.x <= g.hud.size.x and float(d[2]) >= PadelHud.UP_TEXT - 0.01
	_check(inside, "an upright phone's start card says it too, inside the screen, in words of %d points at least: %s" % [PadelHud.UP_TEXT, words])
	await _close(g)
	Layout.force(false)
	get_tree().root.content_scale_size = Layout.DESKTOP_BASE


## A club's match against the computer for a bet has no marks, and its start card says so; a practice match keeps them.
func _for_a_bet() -> void:
	for opts: Dictionary in [{"mode": "cpu", "match": "m1"}, {"mode": "cpu", "match": "m1", "ghost": true}]:
		opts["seed"] = 3
		var g := _game(opts)
		g.hud.record = true
		await _frames(2)
		_check(g.bet > 0 and g.for_a_bet() and g.marks_for().is_empty() and not g.view.mark_of(0).on,
			"a club's %s against the computer for a bet (%d): no marks" % [opts, g.bet])
		_check(g.hud.drawn.has(PadelHud.NO_MARKS) and not g.hud.drawn.has(PadelHud.MARK_RING),
			"  its start card says so: %s" % PadelHud.NO_MARKS)
		g.sim.skip_intro()
		var drawn := false
		for i in 60 * 20:
			g._process(FRAME)
			drawn = drawn or g.view.mark_of(0).visible
		_check(not drawn, "  and nothing is drawn on its court")
		await _close(g)
	# a live match that fell back: the computer plays the other, for the bet
	var g := _game({"mode": "cpu", "match": "m1", "seed": 3})
	g.start("2p")
	_check(not g.marks_for().is_empty(), "the same club's game between two people has its marks")
	g.start("cpu")
	_check(g.marks_for().is_empty(), "and back against the computer for the bet, none")
	await _close(g)
	var size := Vector2i(412, 915)
	get_tree().root.content_scale_size = size
	Layout.force(true, false)
	g = _game({"mode": "cpu", "match": "m1", "seed": 3})
	g.hud.record = true
	await _frames(2)
	var said := false
	for d: Array in g.hud.drawn_up:
		var r: Rect2 = d[1]
		said = said or (String(d[0]) == PadelHud.NO_MARKS and String(d[3]) == "screen" and r.position.x >= 0.0
			and r.end.x <= g.hud.size.x and float(d[2]) >= PadelHud.UP_TEXT - 0.01)
	_check(said, "an upright phone's start card says it too, inside the screen")
	await _close(g)
	Layout.force(false)
	get_tree().root.content_scale_size = Layout.DESKTOP_BASE
	Feed.load_file(OFFICE)
	g = _game({"mode": "cpu", "match": "m1", "seed": 3})
	g.hud.record = true
	await _frames(2)
	_check(not g.hud.drawn.has(PadelHud.NO_MARKS), "an office's challenge says nothing of marks")
	await _close(g)
	Feed.load_file(CLUB)


## A live match's guest: its marks go by the host's ball (PadelLive.ball), which the ball drawn eases to.
func _live_guest() -> void:
	var g := _game({"mode": "cpu", "seed": 5, "bot": true})
	g.sim.skip_intro()
	var m := g.view.mark_of(0)
	for i in 60 * 20:
		g._process(FRAME)
		if m.told and g.sim.ball.hits > 2:
			break
	var host := g.sim.ball.copy()
	host.y += 40.0 if host.y < PadelSim.MIDY else -40.0
	var drawn_at := PadelView.at(float(g.sim.landing(g.sim.ball).x), float(g.sim.landing(g.sim.ball).y))
	var host_at := PadelView.at(float(g.sim.landing(host).x), float(g.sim.landing(host).y))
	for i in 30:
		g.view.sync(g.sim, FRAME, false, host)
	var to := Vector2(m.position.x - host_at.x, m.position.z - host_at.z).length()
	_check(m.told and to < 0.01 and drawn_at.distance_to(host_at) > 0.5,
		"a guest's mark goes where the host's ball comes down (%.3f m from it; the ball drawn: %.2f m away)" % [to, drawn_at.distance_to(host_at)])
	var lv := PadelLive.new()
	lv.game = g
	lv._ball = host
	g.live = lv
	g.mode = "live"
	lv.is_host = false
	var guest := lv.ball() == host
	lv.is_host = true
	_check(guest and lv.ball() == g.sim.ball, "PadelLive.ball: the host's ball on a guest's screen, the match's on the host's")
	g.live = null
	lv.free()
	await _close(g)
