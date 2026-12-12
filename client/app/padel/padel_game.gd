class_name PadelGame
extends Control
## The padel game, full screen over the office (main.gd hides the office while it plays). It runs the match
## (PadelSim) at 60 steps a second, draws it in 3D (PadelView) with its 2D layer (PadelHud), takes the keys, the
## mouse and touch, and sends the result of a challenge to the office (match_result) when the match counts.
##
## open(opts): match (a challenge id; the result counts), bet, ghost (the challenger plays the other's agent run by
## the computer), live (both play, each on their own screen: PadelLive), me / vs (people), mode (2p, cpu, demo, or
## menu), seed. Without a match it is practice: nothing is sent.
##
## Keys: one player: W A S D or the arrows, Space or Enter smashes (the power shot when ⚡ is lit). Two players:
## left W A S D + Space, right arrows + Enter. Mouse or touch: hold to run there, double-click or double-tap to smash.
## Menu: 1 2 3 the modes, C / O pick an agent, T loaners. End: R rematch, M menu. Esc leaves (asks during a match).

signal finished

const STEP := PadelSim.DT
const MAX_FRAME := 0.1

var sim: PadelSim
var view: PadelView
var hud: PadelHud
var live: PadelLive
var portraits: PadelPortraits
var office: Node

var screen := "menu"              ## menu | pick_me | pick_vs | lobby | match
var match_id := ""
var bet := 20
var ghost := false
var mode := "cpu"
var me_id := ""
var vs_id := ""
var me_known := false
var loaners_on := true
var roster: Array[String] = []
var pick_sel := 0
var confirm_leave := false
var reported := false
var _over_said := false          ## the end of this match was noted (tests: the padel_over milestone)
var report_state := ""            ## "" | sending | sent | refused
var report_message := ""
var note := ""                    ## a live note (dropped, back, lost the other screen)
var _opts: Dictionary = {}
var _acc := 0.0
var _agents: Dictionary = {}
var _touch_down := false
var _touch_pos := Vector2.ZERO
var _last_press_ms := -1000
var _bot := false                 ## tests: the computer plays my side too
var words := ""                   ## "" the office's words; "padel" in a club, which never sees them (WorldWords)


func _init() -> void:
	sim = PadelSim.new()


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	focus_mode = Control.FOCUS_ALL
	view = PadelView.new()
	view.name = "View"
	add_child(view)
	hud = PadelHud.new()
	hud.name = "Hud"
	hud.game = self
	add_child(hud)
	portraits = PadelPortraits.new()
	portraits.setup(office)
	add_child(portraits)
	Feed.changed.connect(_on_feed)
	grab_focus()


## Opens the game: see the class notes for opts.
func open(opts: Dictionary) -> void:
	_opts = opts
	match_id = String(opts.get("match", ""))
	bet = clampi(int(opts.get("bet", 20)), 1, 500)
	ghost = bool(opts.get("ghost", false))
	words = "padel" if WorldWords.is_club() else ""
	sim.lines = PadelSim.LINES if words.is_empty() else WorldWords.PADEL_LINES
	sim.text_of = Callable() if words.is_empty() else world_text
	loaners_on = bool(opts.get("loaners", true))
	_bot = bool(opts.get("bot", false))
	if opts.has("seed"):
		sim.reseed(int(opts["seed"]))
	sim.bet = bet
	sim.ghost = ghost
	var viewer := OfficeActions.me()
	me_known = not viewer.is_empty() and not Feed.person(viewer).is_empty()
	roster = _roster()
	# a guest (the office does not say who they are) plays the agent they picked last time
	me_id = String(opts.get("me", viewer if me_known else String(AppSettings.get_value("padel", "me", ""))))
	if me_id.is_empty() or Feed.person(me_id).is_empty():
		me_id = roster[0] if not roster.is_empty() else ""
	vs_id = String(opts.get("vs", ""))
	if vs_id.is_empty() or vs_id == me_id or Feed.person(vs_id).is_empty():
		vs_id = _first_other(me_id)
	if bool(opts.get("live", false)) and not match_id.is_empty():
		live = PadelLive.new()
		live.name = "Live"
		if opts.get("transport") is Callable:
			live.transport = opts["transport"]
		add_child(live)
		live.start(self, String(opts.get("host", "")), float(opts.get("wait_min", 3.0)))
		return
	var m := String(opts.get("mode", "menu"))
	if m in ["2p", "cpu", "demo"]:
		start(m)
	else:
		show_menu()


func _roster() -> Array[String]:
	var out: Array[String] = []
	for p: Dictionary in Feed.shown_people():
		if String(p.get("kind", "human")) != "agent":
			out.append(String(p["id"]))
	return out


func _first_other(id: String) -> String:
	for r in roster:
		if r != id:
			return r
	return id


func show_menu() -> void:
	screen = "menu"
	confirm_leave = false
	_idle_players()
	hud.clear_ticker()
	hud.say("Pick a mode: 1 two players · 2 vs CPU · 3 AI demo" if me_known or not me_id.is_empty() else world_text("Who are you? Pick your agent."))


## Players standing on the court behind the menu, the lobby or a picker.
func _idle_players() -> void:
	sim.new_match("cpu", agent_of(left_id()), agent_of(right_id()), gear_of(left_id()), gear_of(right_id()))
	sim.state = "menu"
	sim.drain_fx()
	view.setup_players(sim, office)


## Starts a match in this mode (2p, cpu, demo, live).
func start(m: String) -> void:
	mode = m
	screen = "match"
	confirm_leave = false
	reported = false
	_over_said = false
	report_state = ""
	note = ""
	sim.loaners = loaners_on
	sim.new_match(m, agent_of(left_id()), agent_of(right_id()), gear_of(left_id()), gear_of(right_id()))
	if _bot and m in ["cpu", "live"]:
		sim.players[my_index()].ai = PadelSim.mk_ai(0.85)
	view.setup_players(sim, office)
	hud.clear_ticker()
	_play_fx()
	grab_focus()


## The left player: me, except on a live guest's screen (the host plays on the left on both screens).
func left_id() -> String:
	return vs_id if live != null and not live.is_host else me_id


func right_id() -> String:
	return me_id if live != null and not live.is_host else vs_id


## Which sim player this screen moves (0 left, 1 right).
func my_index() -> int:
	return 1 if live != null and not live.is_host and mode == "live" else 0


func is_live() -> bool:
	return live != null and (screen == "lobby" or mode == "live")


# --- the people --------------------------------------------------------------------------------------------------------

## A player for the game: {id, name (the avatar's), owner (first name), colour, line (tagline), level, coins}.
func agent_of(id: String) -> Dictionary:
	if _agents.has(id):
		return _agents[id]
	var p := Feed.person(id)
	var av: Dictionary = p.get("avatar", {}) if typeof(p.get("avatar")) == TYPE_DICTIONARY else {}
	var a := {"id": id, "name": String(av.get("name", Ui.first_name(p))), "owner": Ui.first_name(p),
		"colour": "#" + Ui.colour_of(p).to_html(false), "line": String(p.get("tagline", ""))}
	_refresh_agent(a)
	_agents[id] = a
	return a


func _refresh_agent(a: Dictionary) -> void:
	var s := Feed.score(String(a.id))
	a["level"] = s.get("level", {"n": 1, "name": ""})
	a["coins"] = int(s.get("coins", 0))
	a["stats"] = s.get("stats", {})   # the player's stats change the game a little (PadelStats)


func _on_feed(_sections: PackedStringArray) -> void:
	for a: Dictionary in _agents.values():
		_refresh_agent(a)


## A player's racket: the best one they own, else a loaner (left: the best edge, right: the best control), else the
## club racket.
func gear_of(id: String) -> Dictionary:
	var shop: Dictionary = Feed.snapshot.get("shop", {}) if typeof(Feed.snapshot.get("shop")) == TYPE_DICTIONARY else {}
	var rackets := PadelGear.catalog(shop.get("catalog", []))
	var inv: Dictionary = (shop.get("inventory", {}) as Dictionary).get(id, {})
	var owned: Array = inv.get("owned", [])
	var loaner := {}
	if loaners_on:
		var lo := PadelGear.loaners(rackets)
		if lo.size() == 2:
			loaner = lo[0] if id == left_id() else lo[1]
	return PadelGear.build(owned, rackets, loaner)


## Whether a player without a racket of their own plays with a loaner now (the office sells rackets, loaners on).
func lends() -> bool:
	return loaners_on and sells_rackets() and (gear_of(left_id()).get("loan", false) or gear_of(right_id()).get("loan", false))


## Whether the office sells rackets at all (else everyone plays with the club racket and there is nothing to lend).
func sells_rackets() -> bool:
	var shop: Variant = Feed.snapshot.get("shop")
	return typeof(shop) == TYPE_DICTIONARY and not PadelGear.catalog((shop as Dictionary).get("catalog", [])).is_empty()


func picture(id: String, face := "neutral") -> Texture2D:
	return portraits.get_picture(id, face)


# --- each frame ----------------------------------------------------------------------------------------------------------

func _process(delta: float) -> void:
	if confirm_leave and not is_live():
		view.sync(sim, 0.0, false)
		return
	_acc = minf(_acc + minf(delta, MAX_FRAME), MAX_FRAME * 2.0)
	while _acc >= STEP:
		_acc -= STEP
		_input_step()
		if live != null:
			live.before_step()
		if live != null and live.drives_sim():
			live.guest_step()
		else:
			sim.step()
		if live != null:
			live.after_step()
		_play_fx()
	view.sync(sim, delta, live == null or not live.drives_sim())   # a guest's sim does not hit: it foresees no hit
	if sim.state == "end":
		if not _over_said:
			_over_said = true
			Bench.milestone("padel_over", {"match": match_id, "mode": mode, "score": sim.score_text(),
				"winner": String(sim.player_of(sim.winner).agent.get("id", "")) if sim.winner != 0 else "",
				"role": ("host" if live.is_host else "guest") if live != null else ""})
		_maybe_report()


func _play_fx() -> void:
	for e: Array in sim.drain_fx():
		if live != null:
			live.relay(e)
		play_effect(e)


## One effect: the 3D view, the HUD and the sound.
func play_effect(e: Array) -> void:
	if e.is_empty():
		return
	match String(e[0]):
		"x":
			Sfx.play("pd_" + String(e[1]))
		"b", "s", "clear":
			hud.play_fx(e)
			if String(e[0]) == "clear":
				view.play_fx(e)
		_:
			view.play_fx(e)


func _input_step() -> void:
	if screen != "match" or not (sim.state in ["serve", "play", "point", "intro"]):
		return
	if mode == "demo":
		return
	var me := my_index()
	if mode == "2p":
		sim.set_input(0, _axis(KEY_D, KEY_A), _axis(KEY_S, KEY_W), _touch_down and _touch_side() < 0, _touch_court().x, _touch_court().y)
		sim.set_input(1, _axis(KEY_RIGHT, KEY_LEFT), _axis(KEY_DOWN, KEY_UP), _touch_down and _touch_side() > 0, _touch_court().x, _touch_court().y)
		return
	var dx := clampf(_axis(KEY_D, KEY_A) + _axis(KEY_RIGHT, KEY_LEFT), -1.0, 1.0)
	var dy := clampf(_axis(KEY_S, KEY_W) + _axis(KEY_DOWN, KEY_UP), -1.0, 1.0)
	var tc := _touch_court()
	sim.set_input(me, dx, dy, _touch_down, tc.x, tc.y)


func _axis(pos: Key, neg: Key) -> float:
	return (1.0 if Input.is_physical_key_pressed(pos) else 0.0) - (1.0 if Input.is_physical_key_pressed(neg) else 0.0)


func _touch_court() -> Vector2:
	if not _touch_down:
		return Vector2.ZERO
	var c: Variant = view.court_at(_touch_pos)
	return c if c != null else Vector2(PadelSim.NX, PadelSim.MIDY)


func _touch_side() -> int:
	return -1 if _touch_court().x < PadelSim.NX else 1


func smash(i: int) -> void:
	if live != null and mode == "live":
		live.smash_pressed()
	sim.press_smash(i)


# --- input -------------------------------------------------------------------------------------------------------------

func _gui_input(event: InputEvent) -> void:
	# a touch screen sends the first finger twice: as the touch and as a mouse copy (emulate_mouse_from_touch, on by
	# default). The touch acts; the copy is taken and dropped, or one tap would press twice (a smash on every tap, the
	# loaner switch turned over and back).
	if event is InputEventMouse and event.device == InputEvent.DEVICE_ID_EMULATION:
		accept_event()
		return
	if event is InputEventMouseButton and (event as InputEventMouseButton).button_index == MOUSE_BUTTON_LEFT:
		var mb := event as InputEventMouseButton
		if mb.pressed:
			_press(mb.position, mb.double_click)
		else:
			_touch_down = false
		accept_event()
	elif event is InputEventMouseMotion and _touch_down:
		_touch_pos = (event as InputEventMouseMotion).position
		accept_event()
	elif event is InputEventScreenTouch:
		var st := event as InputEventScreenTouch
		if st.pressed:
			_press(st.position, st.double_tap)
		else:
			_touch_down = false
		accept_event()
	elif event is InputEventScreenDrag:
		_touch_pos = (event as InputEventScreenDrag).position
		accept_event()


func _press(pos: Vector2, double: bool) -> void:
	var id := hud.button_at(pos)
	if not id.is_empty():
		_on_button(id)
		return
	if screen != "match":
		return
	if sim.state == "intro":
		if can_skip_intro():
			sim.skip_intro()
		return
	if sim.state == "end":
		if sim.state_t > 2.6:
			_end_tap()
		return
	if mode == "demo":
		return
	var now := Time.get_ticks_msec()
	if double or now - _last_press_ms < 300:
		var i := my_index()
		if mode == "2p":
			var c: Variant = view.court_at(pos)
			i = 0 if c == null or (c as Vector2).x < PadelSim.NX else 1
		smash(i)
	_last_press_ms = now
	_touch_down = true
	_touch_pos = pos


func _input(event: InputEvent) -> void:
	# every key belongs to the game while it is open (the office under it must not act on them)
	if event is InputEventKey:
		_key(event)
		get_viewport().set_input_as_handled()


func _key(event: InputEvent) -> void:
	var k := event as InputEventKey
	if k == null or not k.pressed or k.echo:
		return
	var code := k.physical_keycode
	if confirm_leave:
		match code:
			KEY_ENTER, KEY_KP_ENTER, KEY_Y:
				_on_button("leave_yes")
			KEY_ESCAPE, KEY_N:
				_on_button("leave_no")
		return
	match screen:
		"menu":
			match code:
				KEY_1:
					_on_button("2p")
				KEY_2:
					_on_button("cpu")
				KEY_3:
					_on_button("demo")
				KEY_C:
					if not me_known:
						_on_button("pick_me")
				KEY_O:
					_on_button("pick_vs")
				KEY_T:
					if sells_rackets():
						_on_button("loaners")
				KEY_ESCAPE:
					_on_button("back")
		"pick_me", "pick_vs":
			_picker_key(code)
		"lobby":
			if code == KEY_ESCAPE:
				_leave()
		"match":
			_match_key(code)


func _match_key(code: Key) -> void:
	if code == KEY_ESCAPE:
		if sim.state == "end" or mode == "demo":
			_leave()
		else:
			confirm_leave = true
		return
	if sim.state == "intro":
		if code in [KEY_SPACE, KEY_ENTER, KEY_KP_ENTER] and can_skip_intro():
			sim.skip_intro()
		return
	if sim.state == "end":
		if live == null and match_id.is_empty():
			if code == KEY_R:
				start(mode)
			elif code == KEY_M:
				show_menu()
		if code in [KEY_ENTER, KEY_KP_ENTER, KEY_SPACE] and sim.state_t > 2.6:
			_end_tap()
		return
	if mode == "2p":
		if code == KEY_SPACE:
			smash(0)
		elif code in [KEY_ENTER, KEY_KP_ENTER]:
			smash(1)
	elif mode != "demo" and code in [KEY_SPACE, KEY_ENTER, KEY_KP_ENTER]:
		smash(my_index())


func _picker_key(code: Key) -> void:
	var n := roster.size()
	if n == 0:
		return
	match code:
		KEY_LEFT:
			_move_pick(-1)
		KEY_RIGHT:
			_move_pick(1)
		KEY_UP:
			_move_pick(-5)
		KEY_DOWN:
			_move_pick(5)
		KEY_ENTER, KEY_KP_ENTER, KEY_SPACE:
			_on_button("pick:%d" % pick_sel)
		KEY_ESCAPE:
			show_menu()


## Moves the picker's choice (never onto yourself when you pick an opponent; it stays when there is nowhere to go).
func _move_pick(d: int) -> void:
	var n := roster.size()
	var i := pick_sel
	for tries in 3:
		i = clampi(i + d, 0, n - 1)
		if screen == "pick_me" or roster[i] != me_id:
			pick_sel = i
			return


func _on_button(id: String) -> void:
	match id:
		"2p", "cpu", "demo":
			Sfx.play("open")
			start(id)
		"pick_me", "pick_vs":
			screen = id
			pick_sel = maxi(0, roster.find(me_id if id == "pick_me" else vs_id))
			if id == "pick_vs" and roster[pick_sel] == me_id:
				_move_pick(1)
				if roster[pick_sel] == me_id:
					_move_pick(-1)
		"loaners":
			loaners_on = not loaners_on
			_idle_players()
		"back":
			_leave()
		"lobby_ai":
			if live != null:
				live.fallback(world_text("You chose %s's AI.", [agent_of(vs_id).name]))
		"leave_yes":
			confirm_leave = false
			_leave()
		"leave_no":
			confirm_leave = false
		"result":
			if sim.state == "end" and sim.state_t > 2.6:
				_end_tap()
		_:
			if id.begins_with("pick:"):
				var i := int(id.get_slice(":", 1))
				if i < 0 or i >= roster.size():
					return
				if screen == "pick_me":
					me_id = roster[i]
					AppSettings.set_value("padel", "me", me_id)
					if vs_id == me_id:
						vs_id = _first_other(me_id)
				else:
					if roster[i] == me_id:
						return
					vs_id = roster[i]
				show_menu()


func _end_tap() -> void:
	if live == null and match_id.is_empty() and mode != "demo":
		start(mode)
	elif not match_id.is_empty() or live != null:
		_leave()


func _leave() -> void:
	if live != null:
		live.leave()
	finished.emit()


func can_skip_intro() -> bool:
	return not (live != null and not live.is_host and mode == "live")


# --- the result ----------------------------------------------------------------------------------------------------------

## A challenge's match goes to the office once, from the screen that played it: the computer match (the challenged
## person vs the challenger's agent, a ghost match, a live match that fell back) or the live host.
func _maybe_report() -> void:
	if reported or match_id.is_empty() or sim.winner == 0:
		return
	if mode == "live" and (live == null or not live.is_host):
		return
	if not (mode in ["cpu", "live"]):
		return
	reported = true
	report_state = "sending"
	var w := sim.player_of(sim.winner)
	var how := "live" if mode == "live" else ("ghost" if ghost else "ai")
	var r: Dictionary = await OfficeActions.send("match_result", {"match": match_id, "winner": String(w.agent.get("id", "")),
		"score": sim.score_text(), "mode": how})
	if not is_inside_tree():
		return
	report_state = "sent" if r.get("ok", false) else "refused"
	report_message = String(r.get("message", ""))
	Bench.milestone("padel_result", {"ok": r.get("ok", false), "match": match_id, "score": sim.score_text(), "mode": how})


func result_footer() -> String:
	if mode == "demo":
		return "Rematch in %d…" % maxi(1, int(ceilf(11.0 - sim.state_t)))
	if live != null and mode == "live":
		if live.is_host:
			return "Live match · " + _report_words(world_text("your screen sent the result to the office"))
		return "Live match · %s's screen sends the result" % agent_of(left_id()).owner
	if not match_id.is_empty():
		return _report_words(world_text("the result is in the office")) + " · tap to go back"
	return "R rematch · M menu · tap for rematch"


func _report_words(done: String) -> String:
	match report_state:
		"sending":
			return "sending the result…"
		"refused":
			return world_text("the office did not take it: ") + world_text(report_message)
	return done


func badge_text() -> String:
	if live != null and screen == "lobby":
		return "🔴 LIVE ROOM · %s vs %s" % [agent_of(me_id).owner, agent_of(vs_id).owner]
	if live != null and mode == "live":
		var opp := String(agent_of(vs_id).owner)
		var t := "🔴 LIVE vs " + opp
		if not live.is_host:
			t += " · %s's screen runs the match" % opp
		if live.rtt > 0.0:
			t += " · ping %d ms" % int(live.rtt)
		if not note.is_empty():
			t += " · " + note
		return t
	if ghost and screen == "match":
		return world_text("👻 GHOST MATCH · vs %s's AI · the result counts", [agent_of(vs_id).name])
	return ""


func intro_line() -> String:
	var a := agent_of(left_id())
	var b := agent_of(right_id())
	if ghost:
		return world_text("👻 GHOST MATCH: you play %s's agent, %s, run by its AI · the result counts", [b.owner, b.name])
	match mode:
		"demo":
			return "AI vs AI demo" + (" · with LOANER rackets" if lends() else "")
		"cpu":
			var power := bool(sim.players[0].gear.get("power", false)) if not sim.players.is_empty() else false
			return "You are %s: W A S D / arrows + Space smash" % a.name + (" (Space fires the POWER SHOT when ⚡ is lit)" if power else "")
	return "%s: W A S D + Space · %s: arrows + Enter" % [a.name, b.name] if mode == "2p" else \
		"You are %s: W A S D / arrows + Space smash" % agent_of(me_id).name


func leave_note() -> String:
	if live != null and mode == "live":
		return world_text("Your screen runs this match: no result goes to the office.") if live.is_host else \
			"%s's screen plays on with the computer for you." % agent_of(left_id()).owner
	if not match_id.is_empty():
		return "The match is not reported: you can play it again from the challenge."
	return "Nothing counts in practice."


## The game's words for a text: the office's (with its values), or a club's (WorldWords).
func world_text(text: String, args: Array = []) -> String:
	if words.is_empty():
		return text % args if not args.is_empty() else text
	return WorldWords.club_of(text, words, args)


func lobby_left() -> float:
	return live.lobby_left() if live != null else 0.0
