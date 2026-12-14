extends Node
## Plays the padel game headless on the demo office, the way a person would: the menu and the pickers (keys and
## clicks), a computer demo to the end (commentary, bubbles, particles, the rematch; its players drawn as the office
## always drew them: pong strokes, never held still), a match against the computer
## moved by keys and by touch, taps as a touch screen sends them (one tap, one press), two players' fingers, keys and smashes,
## the leave question; practice sends nothing; the demo
## office's match rules (a challenge and its refusals, accept, decline); a challenge's match reported once and settled
## (the pot, the champion, the owed review, the ledger); a ghost match; and a live match between two screens (host and
## guest) through a test wire with latency and JSON, as the office's socket carries it, the guest's device slow and fast
## in turns: both screens end on the same score and only the host reports; after the end neither says a word of a lost
## screen or of the closed room (both did, after each live match), and their messages stop; a guest whose host is gone
## takes the end from the office's result.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_padel_game.tscn

var _failed := 0
var _checks := 0
var _base: Dictionary
var _wire: Array[Dictionary] = []      ## live messages on their way: {due, to (PadelGame), msg}
var _wire_held := false                ## true: the messages wait on the wire (none is delivered) until it is false
var _holds := {}                       ## the holds of a live match, as the guest's messages tell them (_see_hold, _guest_frame)


func _ready() -> void:
	_check(Feed.load_file("res://demo/feed.json") == OK, "the demo feed loads")
	OfficeActions.local = true
	_base = Feed.snapshot.duplicate(true)
	await _menu_and_pickers()
	await _demo_match()
	await _cpu_match()
	await _touch_taps()
	await _two_fingers()
	await _two_players()
	await _leave_question()
	await _office_rules()
	await _challenge_match()
	await _ghost_match()
	await _live_pair()
	await _live_host_gone()
	await _live_guest_back()
	print("test_padel_game: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed else 0)


# --- helpers -------------------------------------------------------------------------------------------------------------

func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: " + what)


func _reset() -> void:
	Feed.apply_snapshot(_base.duplicate(true))


## A game over the test; stepped: the test runs its frames (else the engine does, in real time).
func _game(opts: Dictionary, stepped := true) -> PadelGame:
	var g := PadelGame.new()
	add_child(g)
	if stepped:
		g.set_process(false)
	g.open(opts)
	return g


func _close(g: PadelGame) -> void:
	g.queue_free()
	await _frames(2)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


## Runs a stepped game for up to `seconds` of game time, 0.1 s a call (six steps, as a slow frame would), with a real
## frame now and then so the HUD draws; stops when `until` says so; `watch` sees each call.
func _run(g: PadelGame, seconds: float, until := Callable(), watch := Callable()) -> void:
	for i in int(seconds * 10.0):
		g._process(0.1)
		if watch.is_valid():
			watch.call()
		if until.is_valid() and until.call():
			return
		if i % 10 == 9:
			await get_tree().process_frame


## A key press (and release) as the game gets it.
func _key(g: PadelGame, code: Key) -> void:
	for down: bool in [true, false]:
		var e := InputEventKey.new()
		e.physical_keycode = code
		e.keycode = code
		e.pressed = down
		g._input(e)


## A key held down or let go, for the keys the game reads each step.
func _hold(code: Key, down: bool) -> void:
	var e := InputEventKey.new()
	e.physical_keycode = code
	e.keycode = code
	e.pressed = down
	Input.parse_input_event(e)
	Input.flush_buffered_events()


func _button_ids(g: PadelGame) -> Array:
	return g.hud._buttons.map(func(b: Dictionary) -> String: return String(b.id))


## Clicks a HUD button (as the mouse would); false when it is not on the screen.
func _click(g: PadelGame, id: String) -> bool:
	for b: Dictionary in g.hud._buttons:
		if String(b.id) == id:
			_tap(g, g.hud._o + (b.r as Rect2).get_center() * g.hud._s)
			return true
	return false


func _tap(g: PadelGame, p: Vector2, double := false, release := true) -> void:
	var e := InputEventMouseButton.new()
	e.button_index = MOUSE_BUTTON_LEFT
	e.pressed = true
	e.double_click = double
	e.position = p
	g._gui_input(e)
	if release:
		var up := InputEventMouseButton.new()
		up.button_index = MOUSE_BUTTON_LEFT
		up.pressed = false
		up.position = p
		g._gui_input(up)


func _play(g: PadelGame) -> void:
	g.sim.skip_intro()
	await _run(g, 12.0, func() -> bool: return g.sim.state == "play")


func _matches() -> Dictionary:
	return Feed.snapshot.get("matches", {})


func _challenge_of(id: String) -> Dictionary:
	for c: Dictionary in _matches().get("challenges", []):
		if String(c.get("id", "")) == id:
			return c
	return {}


func _coins(id: String) -> int:
	return int(Feed.score(id).get("coins", 0))


## A clean desk for everyone, and Bob's open challenge to Alice declined: Alice may challenge.
func _free_alice() -> void:
	Feed.apply_update({"replace": {"waits": []}})
	var r: Dictionary = await OfficeActions.send("decline", {"challenge": "m_demo_bob1"})
	_check(r.ok, "Alice declines Bob's challenge: %s" % r.get("message", ""))


# --- the menu and the pickers ------------------------------------------------------------------------------------------

func _menu_and_pickers() -> void:
	_reset()
	var g := _game({})
	_check(g.screen == "menu", "no mode: the menu (got %s)" % g.screen)
	_check(g.me_id == "alice" and g.me_known, "the viewer plays (got %s)" % g.me_id)
	_check(", ".join(g.roster) == "alice, bob, carol", "people, not agents, can play (got %s)" % [g.roster])
	_check(g.vs_id == "bob", "the first other person is the opponent (got %s)" % g.vs_id)
	await _frames(2)
	var ids := _button_ids(g)
	for want: String in ["2p", "cpu", "demo", "pick_vs", "loaners", "back"]:
		_check(ids.has(want), "the menu has the %s button (got %s)" % [want, ids])
	_check(not ids.has("pick_me"), "a known viewer does not pick who they are")
	# O: the opponent picker, never on yourself; right, Enter: the next person
	_key(g, KEY_O)
	_check(g.screen == "pick_vs" and g.roster[g.pick_sel] == "bob", "O opens the opponent picker on the opponent")
	_key(g, KEY_LEFT)
	_check(g.roster[g.pick_sel] != "alice", "the picker steps over yourself")
	_key(g, KEY_RIGHT)
	_key(g, KEY_RIGHT)
	_key(g, KEY_ENTER)
	_check(g.screen == "menu" and g.vs_id == "carol", "Enter picks Carol (got %s, %s)" % [g.screen, g.vs_id])
	# a click on a card picks too
	_key(g, KEY_O)
	await _frames(2)
	_check(_click(g, "pick:1") and g.vs_id == "bob" and g.screen == "menu", "a click on Bob's card picks Bob")
	# T and a click toggle the loaner rackets
	var lo := g.loaners_on
	_key(g, KEY_T)
	_check(g.loaners_on != lo, "T turns the loaner rackets off and on")
	await _frames(2)
	_check(_click(g, "loaners") and g.loaners_on == lo, "and so does a click")
	# 2: a match against the computer; Enter skips the intro to the countdown
	await _frames(2)
	_check(_click(g, "cpu"), "the CPU button is on the screen")
	_check(g.screen == "match" and g.mode == "cpu" and g.sim.state == "intro", "the click starts a match (got %s %s)" % [g.mode, g.sim.state])
	_check(g.left_id() == "alice" and g.right_id() == "bob", "me on the left, the opponent on the right")
	_check(g.intro_line().begins_with("You are ") and g.intro_line().contains("W A S D") and g.intro_line().ends_with("Esc leaves"),
		"the intro says who you play, and with which keys (got %s)" % g.intro_line())
	Layout.force(true)
	_check(g.intro_line().begins_with("You are ") and g.intro_line().contains("tap twice to smash") and not g.intro_line().contains("W A S D")
		and not g.intro_line().contains("Esc"),
		"on a phone how to play with a finger (got %s)" % g.intro_line())
	Layout.force(false)
	_key(g, KEY_ENTER)
	_check(g.sim.state == "intro" and g.sim.state_t >= 3.0, "Enter skips to the countdown")
	await _close(g)
	# a guest viewer picks their agent first (C), and the pick is kept
	_reset()
	Feed.snapshot["viewer"] = null
	AppSettings.set_value("padel", "me", "")
	g = _game({})
	_check(not g.me_known and g.me_id == "alice", "a guest: the first person stands in (got %s)" % g.me_id)
	await _frames(2)
	_check(_button_ids(g).has("pick_me"), "a guest gets the pick-me button")
	_key(g, KEY_C)
	_check(g.screen == "pick_me", "C opens the who-are-you picker")
	_key(g, KEY_RIGHT)
	_key(g, KEY_RIGHT)
	_key(g, KEY_SPACE)
	_check(g.me_id == "carol" and g.screen == "menu", "Space picks Carol (got %s)" % g.me_id)
	_check(String(AppSettings.get_value("padel", "me", "")) == "carol", "the pick is kept for next time")
	var again := _game({})
	_check(again.me_id == "carol", "and used the next time (got %s)" % again.me_id)
	await _close(again)
	var done := [false]
	g.finished.connect(func() -> void: done[0] = true)
	_key(g, KEY_ESCAPE)
	_check(done[0], "Esc in the menu goes back to the office")
	await _close(g)


# --- a demo match ----------------------------------------------------------------------------------------------------------

func _demo_match() -> void:
	_reset()
	var g := _game({"mode": "demo", "seed": 3})
	var seen := {"bubbles": 0, "ticker": 0, "particles": 0}
	var strokes := {}       # the act each swing starts (as the view starts one: the player's swing goes up), and how often
	var swing := [0.0, 0.0]
	var held := [0]         # frames a player was held still or had its clips stepped for it (the padel club's match court)
	var said := {}          # the commentary's lines (the sim's, through the game): the ticker's and the bubbles'
	var watch := func() -> void:
		seen.bubbles = maxi(int(seen.bubbles), g.hud.bubbles.size())
		seen.ticker = maxi(int(seen.ticker), g.hud._ticker_q.size() + (0 if g.hud._ticker.is_empty() else 1))
		seen.particles = maxi(int(seen.particles), g.view.particles.count())
		if not g.hud._ticker.is_empty():
			said[g.hud._ticker] = true
		for b: Dictionary in g.hud.bubbles:
			said[String(b.text)] = true
		for i in 2:
			var sp: PadelSim.Player = g.sim.players[i]
			var c: OfficeCharacter = g.view.players[i].char
			if c != null and (sp.swing > float(swing[i]) + 0.3 or (sp.swing >= 0.99 and float(swing[i]) < 0.99)):
				strokes[c.act] = int(strokes.get(c.act, 0)) + 1
			swing[i] = sp.swing
			if c != null and (c.still != 0.0 or (c.life != null and c.life.damp != 0.0)
					or c.anim_tree.callback_mode_process == AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL):
				held[0] += 1
	_check(g.view.players.size() == 2 and g.view.players[0].char != null and g.view.players[1].char != null
		and not Athletes.is_athlete(g.view.players[0].char) and not Athletes.is_athlete(g.view.players[1].char),
		"both players are the office's characters (no athletes in the office)")
	_check(g.view.players[0].racket != null and g.view.players[1].racket != null, "with a racket in hand")
	_key(g, KEY_SPACE)
	_check(g.sim.state_t >= 3.0, "a key skips a demo's intro too")
	await _run(g, 400.0, func() -> bool: return g.sim.state == "end", watch)
	var sim := g.sim
	_check(sim.state == "end" and sim.winner != 0, "a demo match ends with a winner (%s %s)" % [sim.state, sim.score_text()])
	var w := sim.player_of(sim.winner)
	var l := sim.player_of(sim.loser)
	_check(w.score >= l.score and sim.score_text() == "%d–%d" % [w.score, l.score], "the score, winner first (%s)" % sim.score_text())
	_check(int(seen.bubbles) > 0, "comic bubbles over the court")
	_check(int(seen.ticker) > 0, "commentary on the ticker")
	var names: Array[String] = []
	for p: PadelSim.Player in [w, l]:
		names.append_array([p.name, String(p.agent.get("owner", ""))])
	var named := 0
	var raw: Array[String] = []
	for t: String in said:
		for n in names:
			if not n.is_empty() and t.contains(WorldWords.name_in(n)):
				named += 1
			if not n.is_empty() and t.replace(WorldWords.name_in(n), "").contains(n):
				raw.append(t)
	_check(named > 0 and raw.is_empty(), "the commentary's names come isolated, as the game has its sim isolate them (%d names in its lines; not: %s)"
		% [named, raw])
	_check(int(seen.particles) > 0, "sparks, dust or confetti")
	_check(strokes.keys() == ["pong"] and int(strokes["pong"]) > 20,
		"the office's characters play their pong for every hit, as the office's game always did (got %s)" % strokes)
	_check(held[0] == 0, "they play as the office always drew them: never held still, their clips run by themselves (%d frames not)" % held[0])
	_check(not g.reported and g.report_state.is_empty(), "a demo sends nothing to the office")
	await _run(g, 3.0)
	await _frames(2)
	_check(_button_ids(g).has("result") and g.result_footer().begins_with("Rematch in"), "the result card counts down (%s)" % g.result_footer())
	await _run(g, 12.0, func() -> bool: return g.sim.state != "end")
	_check(g.sim.state == "intro", "the demo plays again by itself (got %s)" % g.sim.state)
	await _close(g)


# --- against the computer: keys, touch, the end -------------------------------------------------------------------------

func _cpu_match() -> void:
	_reset()
	var g := _game({"mode": "cpu", "seed": 9})
	await _play(g)
	_check(g.sim.state == "play", "the rally starts (got %s)" % g.sim.state)
	var p := g.sim.players[0]
	# held keys move my player (D right, S down)
	_hold(KEY_D, true)
	_hold(KEY_S, true)
	_check(Input.is_physical_key_pressed(KEY_D), "a held key is down")
	var x0 := p.x
	var y0 := p.y
	g._process(0.1)
	_check(p.in_dx == 1.0 and p.in_dy == 1.0, "D and S: right and down (got %s, %s)" % [p.in_dx, p.in_dy])
	await _run(g, 0.3)
	_check(p.x > x0 or p.y > y0, "my player runs (%.0f,%.0f → %.0f,%.0f)" % [x0, y0, p.x, p.y])
	_hold(KEY_D, false)
	_hold(KEY_S, false)
	g._process(0.1)
	_check(p.in_dx == 0.0 and p.in_dy == 0.0, "let go: no direction")
	# Space smashes
	p.smash_buf = 0.0
	_key(g, KEY_SPACE)
	_check(p.smash_buf > 0.0, "Space smashes")
	# touch: hold a point of the court to run there; a double tap smashes
	await _play(g)
	var target := Vector2(PadelSim.CX0 + 60.0, PadelSim.CY0 + 40.0)
	var spot := g.view.to_screen(PadelView.at(target.x, target.y))
	var back: Variant = g.view.court_at(spot)
	_check(back != null and (back as Vector2).distance_to(target) < 4.0, "a point of the screen is the court's point under it (%s → %s)" % [target, back])
	var d0 := Vector2(p.x, p.y).distance_to(target)
	_tap(g, spot, false, false)
	await _run(g, 0.6)
	_check(p.in_touch and Vector2(p.x, p.y).distance_to(target) < d0, "a held touch runs there (%.0f → %.0f)" % [d0, Vector2(p.x, p.y).distance_to(target)])
	p.smash_buf = 0.0
	_tap(g, spot, true)
	_check(p.smash_buf > 0.0, "a double tap smashes")
	g._process(0.1)
	_check(not p.in_touch, "let go: the touch ends")
	# the computer plays my side too (for the rest of the match): it ends, and practice sends nothing
	g.sim.players[0].ai = PadelSim.mk_ai(0.85)
	var before: int = (_matches().get("results", []) as Array).size()
	await _run(g, 300.0, func() -> bool: return g.sim.state == "end")
	_check(g.sim.state == "end" and g.sim.winner != 0, "the match ends (%s)" % g.sim.score_text())
	await _run(g, 3.0)
	_check(not g.reported and (_matches().get("results", []) as Array).size() == before, "practice: no result goes to the office")
	_check(g.result_footer() == "R rematch · M menu · tap for rematch", "the practice footer (%s)" % g.result_footer())
	_key(g, KEY_R)
	_check(g.screen == "match" and g.sim.state == "intro", "R: a rematch")
	g.sim.state = "end"
	_key(g, KEY_M)
	_check(g.screen == "menu", "M: the menu")
	await _close(g)


# --- taps on a touch screen ----------------------------------------------------------------------------------------------

## A finger on the screen at the game's point p, as a phone sends it: through Input, which also makes a mouse copy of
## the first finger (emulate_mouse_from_touch, on by default), and the viewport, which hands both to the game.
func _finger(p: Vector2, down: bool, double := false, index := 0) -> void:
	var t := InputEventScreenTouch.new()
	t.index = index
	t.pressed = down
	t.double_tap = double
	t.position = get_viewport().get_final_transform() * p   # the window's point over the game's point
	Input.parse_input_event(t)
	Input.flush_buffered_events()


## One tap is one press: it turns the loaner switch over once, and in a match it runs without a smash; a double tap
## smashes.
func _touch_taps() -> void:
	_reset()
	_check(Input.is_emulating_mouse_from_touch(), "a touch also comes as a mouse press (Godot's default)")
	var g := _game({})
	await _frames(2)
	var at := Vector2.ZERO
	for b: Dictionary in g.hud._buttons:
		if String(b.id) == "loaners":
			at = g.hud._o + (b.r as Rect2).get_center() * g.hud._s
	_check(at != Vector2.ZERO, "the menu has the loaner switch")
	var lo := g.loaners_on
	_finger(at, true)
	_finger(at, false)
	_check(g.loaners_on != lo, "one tap turns the loaner switch over once (on %s, then %s)" % [lo, g.loaners_on])
	await _close(g)
	g = _game({"mode": "cpu", "seed": 9})
	await _play(g)
	var p := g.sim.players[0]
	var spot := g.view.to_screen(PadelView.at(PadelSim.CX0 + 60.0, PadelSim.CY0 + 40.0))
	p.smash_buf = 0.0
	_finger(spot, true)
	_check(g._touch_down and p.smash_buf == 0.0, "one tap runs there and does not smash (smash %.2f)" % p.smash_buf)
	_finger(spot, false)
	_check(not g._touch_down, "the finger lifts: the run ends")
	_finger(spot, true, true)
	_check(p.smash_buf > 0.0, "a double tap smashes")
	_finger(spot, false)
	await _close(g)


## Two players on one touch screen: a finger each, on their own half of the court.
func _two_fingers() -> void:
	_reset()
	var g := _game({"mode": "2p", "seed": 4})
	await _play(g)
	var a := g.sim.players[0]
	var b := g.sim.players[1]
	var left := Vector2(PadelSim.CX0 + 60.0, PadelSim.CY0 + 40.0)   # on the court, and the same points on the screen
	var right := Vector2(PadelSim.NX + 90.0, PadelSim.CY0 + 60.0)
	var on := func(c: Vector2) -> Vector2: return g.view.to_screen(PadelView.at(c.x, c.y))
	var to := func(p: PadelSim.Player) -> Vector2: return Vector2(p.in_tx, p.in_ty) if p.in_touch else Vector2.ZERO
	a.smash_buf = 0.0
	b.smash_buf = 0.0
	_finger(on.call(left), true)
	_finger(on.call(right), true, false, 1)
	g._input_step()
	_check(to.call(a).distance_to(left) < 2.0 and to.call(b).distance_to(right) < 2.0,
		"two fingers move both players, each to their own (%s, %s)" % [to.call(a), to.call(b)])
	_check(a.smash_buf == 0.0 and b.smash_buf == 0.0, "two people who tap at the same time do not smash")
	_drag(on.call(right), 0)
	g._input_step()
	_check(to.call(a).distance_to(right) < 2.0 and to.call(b).distance_to(right) < 2.0, "a finger that slides over the net stays its player's")
	_finger(on.call(right), false)
	g._input_step()
	_check(not a.in_touch and b.in_touch, "one lifts: the other plays on")
	_finger(on.call(right), false, false, 1)
	_finger(on.call(right), true, false, 1)
	_check(b.smash_buf > 0.0 and a.smash_buf == 0.0, "two taps on the right: the right player smashes")
	_finger(on.call(right), false, false, 1)
	await _close(g)


func _drag(p: Vector2, index: int) -> void:
	var d := InputEventScreenDrag.new()
	d.index = index
	d.position = get_viewport().get_final_transform() * p
	Input.parse_input_event(d)
	Input.flush_buffered_events()


# --- two players on one keyboard ----------------------------------------------------------------------------------------

func _two_players() -> void:
	_reset()
	var g := _game({"mode": "2p", "seed": 4})
	await _play(g)
	var a := g.sim.players[0]
	var b := g.sim.players[1]
	a.smash_buf = 0.0
	b.smash_buf = 0.0
	_key(g, KEY_SPACE)
	_check(a.smash_buf > 0.0 and b.smash_buf == 0.0, "Space smashes on the left")
	a.smash_buf = 0.0
	_key(g, KEY_ENTER)
	_check(b.smash_buf > 0.0 and a.smash_buf == 0.0, "Enter smashes on the right")
	_hold(KEY_LEFT, true)
	g._process(0.1)
	_check(b.in_dx == -1.0 and a.in_dx == 0.0, "the arrows move the right player only")
	_hold(KEY_LEFT, false)
	_hold(KEY_W, true)
	g._process(0.1)
	_check(a.in_dy == -1.0 and b.in_dy == 0.0, "W moves the left player only")
	_hold(KEY_W, false)
	_check(g.intro_line().contains("arrows + Enter") and g.intro_line().ends_with("Esc leaves"), "the intro tells both players their keys")
	await _close(g)


# --- leaving a match ------------------------------------------------------------------------------------------------------

func _leave_question() -> void:
	_reset()
	var g := _game({"mode": "cpu", "seed": 2})
	var left := [false]
	g.finished.connect(func() -> void: left[0] = true)
	await _play(g)
	_key(g, KEY_ESCAPE)
	_check(g.confirm_leave and not left[0], "Esc during a match asks first")
	await _frames(2)
	var ids := _button_ids(g)
	_check(ids.has("leave_yes") and ids.has("leave_no"), "the question has Leave and Keep playing (got %s)" % [ids])
	var t0 := g.sim.t
	g._process(0.1)
	_check(g.sim.t == t0, "practice stops while it asks")
	_check(g.leave_note() == "Nothing counts in practice.", "and says nothing counts (%s)" % g.leave_note())
	_check(_click(g, "leave_no") and not g.confirm_leave and not left[0], "Keep playing")
	_key(g, KEY_ESCAPE)
	_key(g, KEY_N)
	_check(not g.confirm_leave and not left[0], "N keeps playing too")
	await _stroke_taken_back(g)
	_key(g, KEY_ESCAPE)
	_key(g, KEY_Y)
	_check(left[0], "Y leaves")
	await _close(g)
	# a challenge's match left halfway is not reported
	g = _game({"mode": "cpu", "match": "m_demo_bob1", "vs": "bob", "seed": 2})
	_key(g, KEY_ESCAPE)
	_check(g.leave_note().begins_with("The match is not reported"), "a challenge's match: not reported (%s)" % g.leave_note())
	await _close(g)


## The question comes while a stroke started ahead of its hit still runs to its contact (PadelView.take_back): it is taken
## back, as the ball hangs still under the question, and the hit gets one stroke after it.
func _stroke_taken_back(g: PadelGame) -> void:
	var v := g.view
	var d := {}   # the player with such a stroke, three steps or more before its contact
	for i in 60 * 30:
		_step(g)
		for o: Dictionary in v.players:
			var e: Dictionary = o.get("early", {})
			if not e.is_empty() and not String(e.act).is_empty() and int(e.f) - g.sim.frame >= 3 and (o.char as OfficeCharacter).act == String(e.act):
				d = o
		if not d.is_empty():
			break
	_check(not d.is_empty() and d.has("pull"), "a stroke starts ahead of its hit, the ball on its way to its racket")
	if d.is_empty():
		return
	var c: OfficeCharacter = d.char
	var hits := g.sim.ball.hits
	var act := c.act
	_key(g, KEY_ESCAPE)
	_check(g.confirm_leave and c.act.is_empty() and not d.has("pull"),
		"the question takes it back (act \"%s\", %s)" % [c.act, "the ball still on its way to the racket" if d.has("pull") else "the ball on its own path"])
	var swings := 0   # under the question
	for i in 40:
		_step(g)
		swings += 1 if c.act == act else 0
	_check(swings == 0 and g.sim.ball.hits == hits, "and nobody swings at the ball that hangs still (%d of 40 frames in a stroke)" % swings)
	_key(g, KEY_N)
	var starts := 0   # strokes started after it, to the hit and a little on
	var after := 0
	var was := ""
	for i in 60:
		_step(g)
		if c.act == act and was != act:
			starts += 1
		was = c.act
		after += 1 if g.sim.ball.hits != hits else 0
		if after > 5:
			break
	_check(starts == 1 and after > 0, "the hit after it gets one stroke (%d strokes, the hit %s)" % [starts, "came" if after > 0 else "did not come"])


## One step of a stepped game and of its players' clips.
func _step(g: PadelGame) -> void:
	g._process(1.0 / 60.0)
	for d: Dictionary in g.view.players:
		if d.char != null:
			(d.char as OfficeCharacter)._process(1.0 / 60.0)


# --- the demo office's match rules ------------------------------------------------------------------------------------

func _office_rules() -> void:
	_reset()
	var r: Dictionary = await OfficeActions.send("challenge", {"person": "carol", "stake": 10})
	_check(not r.ok and r.error == "locked" and r.message == "Answer 2 waits to unlock matches.", "waits on Alice lock matches (%s)" % r.message)
	r = await OfficeActions.send("challenge", {"person": "alice"})
	_check(r.message == "Pick someone else.", "not yourself (%s)" % r.message)
	r = await OfficeActions.send("challenge", {"person": "helpdesk"})
	_check(r.message.ends_with("is an agent; agents do not bet coins."), "not an agent (%s)" % r.message)
	r = await OfficeActions.send("challenge", {"person": "carol", "stake": 501})
	_check(r.message == "Bet 1 to 500 coins.", "the stake's range (%s)" % r.message)
	r = await OfficeActions.send("challenge", {"person": "carol", "stake": 0})
	_check(r.message == "Bet 1 to 500 coins.", "an office has no friendly games (%s)" % r.message)
	Feed.apply_update({"replace": {"waits": []}})
	r = await OfficeActions.send("challenge", {"person": "carol", "stake": 10})
	_check(r.message == "You are already in a match.", "Bob's open challenge keeps Alice busy (%s)" % r.message)
	r = await OfficeActions.send("accept", {"challenge": "nope"})
	_check(r.error == "not_found", "no such challenge (%s)" % r.message)
	var m := _matches().duplicate(true)
	(m.challenges as Array).append({"id": "m_other", "from": "carol", "to": "bob", "at": "2030-01-07T09:00:00Z", "stake": 5, "state": "open"})
	Feed.apply_update({"replace": {"matches": m}})
	r = await OfficeActions.send("accept", {"challenge": "m_other"})
	_check(r.error == "forbidden" and r.message == "This challenge is not for you.", "someone else's challenge (%s)" % r.message)
	r = await OfficeActions.send("decline", {"challenge": "m_demo_bob1"})
	_check(r.ok and String(_challenge_of("m_demo_bob1").state) == "declined", "Alice declines Bob's challenge")
	r = await OfficeActions.send("decline", {"challenge": "m_demo_bob1"})
	_check(r.message == "This challenge is not open.", "only once (%s)" % r.message)
	r = await OfficeActions.send("challenge", {"person": "carol", "stake": 200})
	_check(r.error == "not_enough_coins" and r.message == "You need 60 more coins.", "Alice's coins (%s)" % r.message)
	r = await OfficeActions.send("challenge", {"person": "carol", "stake": 130})
	_check(r.message == "%s does not have 130 coins." % WorldWords.name_in("Carol"), "the other's coins (%s)" % r.message)
	r = await OfficeActions.send("challenge", {"person": "bob", "stake": 10})
	_check(r.message == "%s is already in a match." % WorldWords.name_in("Bob"), "Carol's challenge keeps Bob busy (%s)" % r.message)
	r = await OfficeActions.send("challenge", {"person": "carol", "stake": 10})
	_check(r.message == "%s is already in a match." % WorldWords.name_in("Carol"), "and Carol (%s)" % r.message)
	m = _matches().duplicate(true)
	(m.challenges as Array).back()["state"] = "declined"
	Feed.apply_update({"replace": {"matches": m}})
	var events_before := Feed.events().size()
	r = await OfficeActions.send("challenge", {"person": "carol", "stake": 10})
	_check(r.ok, "Alice challenges Carol (%s)" % r.get("message", ""))
	var c: Dictionary = (_matches().challenges as Array)[0]
	_check(c.from == "alice" and c.to == "carol" and int(c.stake) == 10 and c.state == "open", "an open challenge, newest first (%s)" % c)
	var ev: Dictionary = Feed.events().back() if Feed.events().size() > events_before else {}
	_check(String(ev.get("kind", "")) == "match_challenge" and String(ev.get("text", "")) == "%s challenged %s" % [WorldWords.name_in("Alice"), WorldWords.name_in("Carol")], "the office hears of it (%s)" % ev)
	r = await OfficeActions.send("match_result", {"match": c.id, "winner": "nobody", "score": "7–1"})
	_check(r.message == "The winner must be one of the players.", "a winner who did not play (%s)" % r.message)
	r = await OfficeActions.send("match_result", {"match": "m_other", "winner": "bob"})
	_check(r.message == "You did not play this match.", "a match Alice did not play (%s)" % r.message)
	r = await OfficeActions.send("match_result", {"match": "m_demo_bob1", "winner": "bob"})
	_check(r.message == "This match is over.", "a declined match (%s)" % r.message)


# --- a challenge's match: reported once, settled --------------------------------------------------------------------------

func _challenge_match() -> void:
	_reset()
	await _free_alice()
	var r: Dictionary = await OfficeActions.send("challenge", {"person": "bob", "stake": 20})
	var id := String((_matches().challenges as Array)[0].id)
	_check(r.ok, "Alice challenges Bob (%s)" % r.get("message", ""))
	r = await OfficeActions.send("match_result", {"match": id, "winner": "alice", "score": "7–0", "mode": "ghost"})
	_check(r.message == "The ghost match is not open yet.", "Bob is around: no ghost match at once (%s)" % r.message)
	await get_tree().create_timer(2.7).timeout
	_check(String(_challenge_of(id).state) == "accepted", "Bob (the demo) accepts a moment later")
	var coins := {"alice": _coins("alice"), "bob": _coins("bob")}
	var g := _game({"mode": "cpu", "match": id, "vs": "bob", "bet": 20, "bot": true, "seed": 21})
	_check(g.screen == "match" and g.right_id() == "bob", "the challenge's match against Bob's agent")
	await _play(g)
	await _run(g, 300.0, func() -> bool: return g.sim.state == "end")
	await _run(g, 3.0)
	_check(g.reported and g.report_state == "sent", "the result went to the office (%s %s)" % [g.report_state, g.report_message])
	await _run(g, 3.0)
	var res: Array = _matches().get("results", [])
	var mine := res.filter(func(x: Dictionary) -> bool: return String(x.get("match", "")) == id)
	_check(mine.size() == 1, "reported once (got %d)" % mine.size())
	var winner := String(g.sim.player_of(g.sim.winner).agent.id)
	var loser := "bob" if winner == "alice" else "alice"
	var x: Dictionary = mine[0] if not mine.is_empty() else {}
	_check(x.get("winner") == winner and x.get("loser") == loser and String(x.get("score", "")) == g.sim.score_text(),
		"the result: winner, loser, score (%s)" % x)
	_check(not x.has("live") and not x.has("ghost") and int(x.get("pot", 0)) == 20, "an AI match for the full pot (%s)" % x)
	_check(_coins(winner) == int(coins[winner]) + 20 and _coins(loser) == int(coins[loser]) - 20, "the pot changed hands")
	_check(String(_challenge_of(id).state) == "played", "the challenge is played")
	_check(_matches().get("champion") == winner and not String(_matches().get("champion_until", "")).is_empty(), "the winner is the champion")
	var owe: Dictionary = (_matches().get("owes", []) as Array)[0]
	_check(owe.person == loser and owe.to == winner and owe.state == "open", "the loser owes a review (%s)" % owe)
	var hist: Dictionary = (Feed.score(winner).get("history", []) as Array)[0]
	_check(String(hist.text) == "%s: beat %s %s" % [WorldWords.name_in("Padel"), WorldWords.name_in(Words.name_of(loser)), g.sim.score_text()] and hist.rule == "match_won",
		"the winner's ledger line (%s)" % hist.text)
	_check(g.result_footer().begins_with("the result is in the office"), "the footer says so (%s)" % g.result_footer())
	r = await OfficeActions.send("match_result", {"match": id, "winner": loser})
	_check(not r.ok, "a second report changes nothing (%s)" % r.message)
	var done := [false]
	g.finished.connect(func() -> void: done[0] = true)
	_key(g, KEY_ENTER)
	_check(done[0], "Enter at the end goes back to the office")
	await _close(g)


func _ghost_match() -> void:
	_reset()
	await _free_alice()
	var r: Dictionary = await OfficeActions.send("challenge", {"person": "carol", "stake": 10})
	var id := String((_matches().challenges as Array)[0].id)
	_check(r.ok, "Alice challenges Carol, who is away")
	await get_tree().create_timer(2.7).timeout
	_check(String(_challenge_of(id).state) == "open", "nobody accepts for someone away")
	var g := _game({"mode": "cpu", "match": id, "vs": "carol", "bet": 10, "ghost": true, "bot": true, "seed": 33})
	_check(g.badge_text().contains("GHOST MATCH") and g.intro_line().begins_with("👻 GHOST MATCH"), "the ghost match says so (%s)" % g.badge_text())
	await _play(g)
	await _run(g, 300.0, func() -> bool: return g.sim.state == "end")
	await _run(g, 3.0)
	_check(g.report_state == "sent", "the ghost match is reported (%s %s)" % [g.report_state, g.report_message])
	var x: Dictionary = (_matches().get("results", []) as Array)[0]
	_check(String(x.get("match", "")) == id and x.get("ghost") == true and not x.has("live"), "as a ghost match (%s)" % x)
	await _close(g)


# --- a live match between two screens -----------------------------------------------------------------------------------

## The wire between the screens: what one screen sends reaches the other after `ms`, through JSON, with the sender
## and its connection added (as the office's socket does).
func _pipe(from: String, conn: String, to: Array, ms: int) -> Callable:
	return func(m: Dictionary) -> void:
		var msg: Variant = JSON.parse_string(JSON.stringify({"t": "match", "match": m.match, "seq": m.seq, "state": m.state,
			"person": from, "conn": conn}))
		_wire.append({"due": Time.get_ticks_msec() + ms, "to": to, "msg": msg})


func _process(_delta: float) -> void:
	var now := Time.get_ticks_msec()
	while not _wire_held and not _wire.is_empty() and int(_wire[0].due) <= now:
		var w: Dictionary = _wire.pop_front()
		var g: Variant = (w.to as Array)[0]
		if g != null and is_instance_valid(g) and (g as PadelGame).live != null:
			(g as PadelGame).live._on_message(w.msg)
			_see_hold((w.msg as Dictionary).state)


## A smash or a power shot holds the ball for six or seven steps, a tenth of a second: the holds that the host's messages
## tell the guest.
func _see_hold(state: Dictionary) -> void:
	if String(state.get("k", "")) != "s" or _holds.is_empty():
		return
	var on := int(state.get("hs", 0)) > 0
	if on and not bool(_holds.on):
		_holds.told = int(_holds.told) + 1
		_holds.waits = true
	_holds.on = on


## One frame of the guest's screen. The first one after a hold was told draws it, however long that frame is, with the
## ball at the racket (a pull).
func _guest_frame(guest: PadelGame, length: float) -> void:
	guest._process(length)
	if bool(_holds.waits):
		_holds.waits = false
		_holds.drawn = int(_holds.drawn) + (1 if guest.sim.hitstop > 0 else 0)
		_holds.pulls = int(_holds.pulls) + (1 if guest.view.players.any(func(d: Dictionary) -> bool: return d.has("pull")) else 0)


## Frames of a slow device, each as long as a hold, and what the host's messages tell before each of them. The first one
## draws the hold as told, or its last step when the host has let the ball go by then; the next one ends it.
func _long_frames(host: PadelGame, guest: PadelGame) -> void:
	var left := []
	for told: Array in [[5], [2], [0], [6, 3, 0], []]:
		for steps: int in told:
			var state := host.live._snapshot()
			state["hs"] = steps
			guest.live._apply_snap(JSON.parse_string(JSON.stringify(state)))
		guest._process(PadelGame.MAX_FRAME)
		left.append(guest.sim.hitstop)
	_check(left == [5, 0, 0, 1, 0], "a slow guest's screen draws each hold of the ball in one frame, late rather than not at all (steps left: %s)" % [left])


func _live_pair() -> void:
	_reset()
	await _free_alice()
	var r: Dictionary = await OfficeActions.send("challenge", {"person": "bob", "stake": 30})
	var id := String((_matches().challenges as Array)[0].id)
	DemoOffice._demo_accept(id)
	_check(r.ok and String(_challenge_of(id).state) == "accepted", "Alice challenged Bob; Bob accepted")
	var coins := {"alice": _coins("alice"), "bob": _coins("bob")}
	var to_host := [null]
	var to_guest := [null]
	Engine.time_scale = 3.0
	# The wire holds the screens' hellos until the lobby is checked. Each screen says hello as it opens, and the host
	# starts the match when the guest's comes in, 45 ms later: when the two frames below took longer than that (a slow
	# runner), the host had left the lobby before the check read its buttons.
	_wire_held = true
	var host := _game({"match": id, "me": "alice", "vs": "bob", "bet": 30, "live": true, "host": "alice", "bot": true,
		"seed": 5, "transport": _pipe("alice", "c-host", to_guest, 45)}, false)
	var guest := _game({"match": id, "me": "bob", "vs": "alice", "bet": 30, "live": true, "host": "alice", "bot": true,
		"seed": 6, "transport": _pipe("bob", "c-guest", to_host, 45)}, false)
	to_host[0] = host
	to_guest[0] = guest
	_check(host.live != null and host.live.is_host and guest.live != null and not guest.live.is_host, "the challenger's screen hosts")
	_check(host.screen == "lobby" and guest.screen == "lobby", "both wait in the lobby")
	await _frames(2)
	_check(host.screen == "lobby" and _button_ids(host).has("lobby_ai"), "the lobby offers the AI match")
	_wire_held = false
	# both open: the host starts the match, the guest follows
	var t0 := Time.get_ticks_msec()
	while Time.get_ticks_msec() - t0 < 10000 and not (host.mode == "live" and host.screen == "match" and guest.screen == "match"):
		await get_tree().process_frame
	_check(host.screen == "match" and guest.screen == "match" and host.mode == "live" and guest.mode == "live",
		"both screens play live (%s/%s, %s/%s)" % [host.screen, host.mode, guest.screen, guest.mode])
	_check(guest.left_id() == "alice" and guest.right_id() == "bob" and guest.my_index() == 1, "the host on the left on both screens")
	_check(not guest.can_skip_intro(), "only the host skips the intro")
	_check(guest.badge_text() == "🔴 LIVE vs %s" % WorldWords.name_in("Alice") and host.badge_text() == "🔴 LIVE vs %s" % WorldWords.name_in("Bob"),
		"each screen's badge names the other player (%s, %s)" % [guest.badge_text(), host.badge_text()])
	# late: the most steps that the host was in a state (serve, play, point, end) before the guest was too. A message goes
	# out every third step, is 8 steps on its way at this speed, and then waits for a frame (6 steps at most): never 30
	var seen := {"bubbles": 0, "same_at": host.sim.frame, "late": 0}
	# on each screen: the hits, and those of them out of the air (the view draws a volley)
	var drawn := {host: {"hits": 0, "volleys": 0}, guest: {"hits": 0, "volleys": 0}}
	guest.set_process(false)
	_long_frames(host, guest)
	# the holds of a smash or a power shot that the host's messages tell, those that the guest's screen draws, and those
	# with the ball at the racket. The guest's device is slow until its screen has drawn one (ten frames a second), then as
	# fast as this machine until the next one, and so on in turns
	_holds = {"told": 0, "on": false, "waits": false, "drawn": 0, "pulls": 0}
	var length := 0.0
	host.sim.players[0].ai["smash_p"] = 1.0   # every high ball: with one in two a match can go by without a single smash
	t0 = Time.get_ticks_msec()
	while Time.get_ticks_msec() - t0 < 120000 and not (host.sim.state == "end" and guest.sim.state == "end" and host.sim.state_t > 3.0):
		await get_tree().process_frame
		if host.sim.state == guest.sim.state:
			seen.same_at = host.sim.frame
		seen.late = maxi(int(seen.late), host.sim.frame - int(seen.same_at))
		length += get_process_delta_time()
		if int(_holds.drawn) % 2 == 0 and length < PadelGame.MAX_FRAME:
			continue
		_guest_frame(guest, length)
		length = 0.0
		seen.bubbles = maxi(int(seen.bubbles), guest.hud.bubbles.size())
		for g: PadelGame in drawn:
			var n: Dictionary = drawn[g]
			var hits := g.sim.ball.hits
			if hits > int(n.get("last", 0)):
				n.hits = int(n.hits) + 1
				n.volleys = int(n.volleys) + (1 if g.sim.ball.volley else 0)
			n["last"] = hits
	guest.set_process(true)
	Engine.time_scale = 1.0
	_check(host.sim.state == "end" and guest.sim.state == "end", "both screens reach the end (%s / %s)" % [host.sim.state, guest.sim.state])
	_check(host.sim.winner == guest.sim.winner and host.sim.score_text() == guest.sim.score_text(),
		"the same result on both screens (%s / %s)" % [host.sim.score_text(), guest.sim.score_text()])
	_check(int(seen.late) < 30, "the guest follows the host's state, half a second later at most (%d steps)" % seen.late)
	_check(int(seen.bubbles) > 0, "the host's bubbles show on the guest's screen")
	var dh: Dictionary = drawn[host]
	var dg: Dictionary = drawn[guest]
	# a third of the hits are volleys, and in one match half of them were
	_check(int(dg.volleys) > 0 and int(dg.volleys) * 4 < int(dg.hits) * 3 and absi(int(dg.volleys) - int(dh.volleys)) <= 3,
		"the guest's screen tells a hit out of the air (a volley) from one after a bounce, as the host's does (%d volleys in %d hits; the host's %d in %d)"
		% [dg.volleys, dg.hits, dh.volleys, dh.hits])
	_check(int(_holds.told) > 0 and int(_holds.drawn) == int(_holds.told) and int(_holds.pulls) * 2 > int(_holds.told),
		"the guest's screen holds the ball of a smash and a power shot as the host's match does, on a slow device too, and draws it at the racket (%d of the host's %d holds, the ball at the racket in %d of them)"
		% [_holds.drawn, _holds.told, _holds.pulls])
	_holds = {}
	_check(guest.live != null and guest.live.rtt > 0.0, "the guest measures the round trip (%.0f ms)" % (guest.live.rtt if guest.live != null else -1.0))
	_check(host.reported and host.report_state == "sent", "the host reports (%s %s)" % [host.report_state, host.report_message])
	_check(not guest.reported, "the guest does not")
	var x: Dictionary = (_matches().get("results", []) as Array)[0]
	var winner := String(host.sim.player_of(host.sim.winner).agent.id)
	var loser := "bob" if winner == "alice" else "alice"
	_check(String(x.get("match", "")) == id and x.get("live") == true and x.get("winner") == winner, "a live result (%s)" % x)
	_check(_coins(winner) == int(coins[winner]) + 30 and _coins(loser) == int(coins[loser]) - 30, "the pot changed hands once")
	_check([host.result_footer(), guest.result_footer()].all(func(f: String) -> bool: return f == "the result is in the office · tap to go back"),
		"both footers say where the result is, and the way back (%s / %s)" % [host.result_footer(), guest.result_footer()])
	# the result card stays on both screens: the messages stop, and what comes of that says nothing
	guest.live._snap_at_ms -= PadelLive.LOST_MS + 1000
	host.live._end_ms -= PadelLive.END_SEND_MS
	var sent := [host.live.sent, guest.live.sent]
	for g: PadelGame in [host, guest]:
		g.live._on_message({"t": "error", "match": id, "code": "forbidden", "message": "This match is over."})
		g.live._on_message({"t": "match", "match": id, "person": g.vs_id, "conn": g.live.peer_conn, "state": {"k": "bye"}})
	await get_tree().create_timer(0.5).timeout
	_check(host.badge_text().is_empty() and guest.badge_text().is_empty() and host.note.is_empty() and guest.note.is_empty(),
		"after the end: no badge and no word of a lost screen or a closed room (%s%s / %s%s)" % [host.badge_text(), host.note, guest.badge_text(), guest.note])
	_check([host.live.sent, guest.live.sent] == sent, "and no more messages (%s, then %s)" % [sent, [host.live.sent, guest.live.sent]])
	# each goes back on their own
	var left := [false]
	guest.finished.connect(func() -> void: left[0] = true)
	guest._end_tap()
	_check(left[0], "the guest goes back to the office")
	_check(guest.live.sent == int(sent[1]), "without a word to the other screen")
	await _close(guest)
	await _close(host)
	_wire.clear()
	# a lobby where the other never comes: the AI match, at once on request
	_reset()
	await _free_alice()
	r = await OfficeActions.send("challenge", {"person": "bob", "stake": 5})
	id = String((_matches().challenges as Array)[0].id)
	DemoOffice._demo_accept(id)
	var nobody := [null]
	var solo := _game({"match": id, "me": "alice", "vs": "bob", "bet": 5, "live": true, "host": "alice", "seed": 8,
		"transport": _pipe("alice", "c-host", nobody, 45)})
	await _frames(2)
	_check(solo.screen == "lobby" and _click(solo, "lobby_ai"), "Play the AI now")
	_check(solo.live == null and solo.mode == "cpu" and solo.screen == "match" and solo.match_id == id, "the match against Bob's AI (still the challenge's)")
	await _close(solo)
	# the office's socket is still on its way up (the app just opened): the lobby waits for it, then gives up
	var was := [OfficeActions.local, Link.state]
	OfficeActions.local = false
	Link.state = "connecting"
	var early := _game({"match": id, "me": "alice", "vs": "bob", "bet": 5, "live": true, "host": "alice", "seed": 9})
	await _run(early, 1.0)
	_check(early.live != null and early.screen == "lobby", "a lobby while the office's socket comes up (%s)" % early.screen)
	Link.state = "live"
	early._process(0.1)
	Link.state = "reconnecting"
	early.live._link_seen_ms -= PadelLive.LINK_WAIT_MS
	early._process(0.1)
	_check(early.live == null and early.mode == "cpu" and early.screen == "match", "no socket for 15 s: Bob's AI")
	await _close(early)
	Link.state = "error"
	var down := _game({"match": id, "me": "alice", "vs": "bob", "bet": 5, "live": true, "host": "alice", "seed": 10})
	_check(down.live == null and down.mode == "cpu", "no office connection at all: Bob's AI at once")
	await _close(down)
	OfficeActions.local = was[0]
	Link.state = was[1]


## A guest whose host is gone in the middle of the match (no more snapshots): the badge says so while it waits; once the
## office has the match's result (the host's screen ended it), the guest's screen ends too, with the result's winner and
## score.
func _live_host_gone() -> void:
	_reset()
	await _free_alice()
	await OfficeActions.send("challenge", {"person": "bob", "stake": 5})
	var id := String((_matches().challenges as Array)[0].id)
	DemoOffice._demo_accept(id)
	var sends := [0]
	var guest := _game({"match": id, "me": "bob", "vs": "alice", "bet": 5, "live": true, "host": "alice", "seed": 6,
		"transport": func(_m: Dictionary) -> void: sends[0] += 1})
	var snap := {"k": "s", "st": "play", "sT": 1.0, "c": 40.0, "sv": -1, "w": 0, "b": [300.0, 200.0, 40.0, 200, 0, 60, 1, 0, 0, 0, -1, 3, 0, 0],
		"p": [[200.0, 200.0, 0, 0, 3, "calm", 0.0, "", 0, 0.0, 0.0, 0, 0.0, 0.0], [700.0, 200.0, 0, 0, 5, "calm", 0.0, "", 0, 0.0, 0.0, 0, 0.0, 0.0]]}
	for state: Dictionary in [{"k": "hi", "role": "h"}, {"k": "go"}, snap]:
		guest.live._on_message({"t": "match", "match": id, "person": "alice", "conn": "c-host", "state": state})
	_check(guest.mode == "live" and guest.screen == "match" and guest.sim.state == "play", "the guest plays (%s, %s)" % [guest.mode, guest.sim.state])
	guest.live.rtt = 400.0
	_check(guest.badge_text() == "🔴 LIVE vs %s · slow connection" % WorldWords.name_in("Alice"), "a slow connection says so (%s)" % guest.badge_text())
	var plays_on := WorldWords.sentence("%s's screen plays on with the computer for you. The result counts." % WorldWords.name_in("Alice"))
	var gone := WorldWords.sentence("%s's screen is gone. You can play the match again from the challenge." % WorldWords.name_in("Alice"))
	_eq_text(guest.leave_note(), plays_on, "who leaves a match that goes on reads that the result counts")
	guest.live._on_message({"t": "match", "match": id, "person": "alice", "conn": "c-host", "state": {"k": "bye"}})
	_eq_text(guest.leave_note(), gone, "who leaves once the host has left does not")
	guest.live._on_message({"t": "match", "match": id, "person": "alice", "conn": "c-host", "state": {"k": "go"}})
	guest.live._on_message({"t": "match", "match": id, "person": "alice", "conn": "c-host", "state": snap})
	_eq_text(guest.leave_note(), plays_on, "the host is back with a new match: that one goes on")
	guest.live._snap_at_ms -= PadelLive.LOST_MS + 1000
	guest._process(0.1)
	_eq_text(guest.leave_note(), gone, "a silent screen is a gone one")
	guest.confirm_leave = true
	_check(guest.badge_text() == "🔴 LIVE vs %s · Lost %s's screen. Waiting…" % [WorldWords.name_in("Alice"), WorldWords.name_in("Alice")],
		"no snapshot for long: the guest waits and says so (%s)" % guest.badge_text())
	_check(int(sends[0]) > 0, "and still sends its moves (%d)" % sends[0])
	# the host's screen has ended it: the office's result
	var m := _matches()
	(m.results as Array).insert(0, {"id": "r_" + id, "match": id, "at": "2030-01-06T12:30:00Z", "winner": "alice", "loser": "bob", "score": "7–5", "live": true})
	Feed.apply_update({"replace": {"matches": m}})
	await _run(guest, 4.0)
	_check(guest.sim.state == "end" and guest.sim.winner == -1 and guest.sim.score_text() == "7–5" and guest.badge_text().is_empty(),
		"the office has the result: the guest's screen ends with it (%s %s, %s)" % [guest.sim.state, guest.sim.score_text(), guest.badge_text()])
	_check(guest.result_footer() == "the result is in the office · tap to go back" and not guest.reported, "and says where it is (%s)" % guest.result_footer())
	_check(not guest.confirm_leave, "and the question whether to leave is gone with the match")
	await _close(guest)


## A guest who leaves: the computer plays for them at once, and the host's badge says both. It ends when they are back.
func _live_guest_back() -> void:
	_reset()
	await _free_alice()
	await OfficeActions.send("challenge", {"person": "bob", "stake": 5})
	var id := String((_matches().challenges as Array)[0].id)
	DemoOffice._demo_accept(id)
	var host := _game({"match": id, "me": "alice", "vs": "bob", "bet": 5, "live": true, "host": "alice", "seed": 6,
		"transport": func(_m: Dictionary) -> void: pass})
	var said := []
	var computer := []
	for state: Dictionary in [{"k": "hi", "role": "g"}, {"k": "bye"}, {"k": "i", "x": 700.0, "y": 200.0, "vx": 0, "vy": 0, "a": 0.0, "sm": 0, "t": 1.0, "r": 40}]:
		host.live._on_message({"t": "match", "match": id, "person": "bob", "conn": "c-guest", "state": state})
		host._process(0.1)
		said.append(host.badge_text())
		computer.append(not host.sim.players[1].ai.is_empty())
	_check(host.mode == "live" and said[0] == "🔴 LIVE vs %s" % WorldWords.name_in("Bob") and String(said[1]).ends_with("left · AI plays") and said[2] == said[0],
		"the host's badge while the guest leaves and comes back (%s)" % [said])
	_check(computer == [false, true, false], "and the computer plays for them from the goodbye until they are back (%s)" % [computer])
	await _close(host)


func _eq_text(got: String, want: String, what: String) -> void:
	_check(got == want, "%s (%s)" % [what, got])
