extends Node
## On a phone every button of the match views is big enough for a thumb: the soccer match (SoccerWatch: at play, live, a
## little behind it, on the line-ups, at half time, at the end, a match that is gone), the padel club's match view (the
## HUD around the match court) and the padel game (PadelGame: its menu, its pickers, the live room, the start, at play,
## the end, the question before leaving), on phones of several sizes, upright and held sideways, with a notch and
## without, in a browser that takes a part of the screen, and on a tablet. At the end of a practice match of the viewer's
## own there is "Play again" too, which leads to the match's panel. A button takes a real touch (through the
## input system and the window) on TOUCH points both ways at least, tried at the four corners of its place and just
## outside it, has APART points to the next one, and keeps inside the safe area; the time bar takes one over SEEK points
## of height. Each word has LEAST points at least, stands whole on the screen (a long name may end in an ellipsis), and
## none covers another. On each screen of the padel game a button does what Esc does on a computer: in a game of its own
## it leaves (from a match after the question), as Close does from a soccer match. After a live match in a club the end has
## Rematch and Close (also while Rematch waits for the friend's answer), in a computer's window too, with their keys.
## A computer's window keeps the places and the sizes it always had (WINDOWS; test_soccer_match has more of them).
## After an import:
##   Godot --headless --path client res://tests/test_match_buttons.tscn [-- --verbose]

const TOUCH := 44.0
const APART := 8.0
const SEEK := 32.0
const LEAST := 12.0
# [what, its size in points, its safe area (left, top, right, bottom)]
const PHONES := [["a small phone, upright", Vector2i(320, 640), Vector4.ZERO],
	["a phone, upright", Vector2i(360, 780), Vector4.ZERO],
	["a big phone, upright", Vector2i(412, 915), Vector4.ZERO],
	["a notched phone, upright", Vector2i(390, 844), Vector4(0, 47, 0, 34)],
	["a phone held sideways", Vector2i(915, 412), Vector4.ZERO],
	["a small phone held sideways", Vector2i(640, 320), Vector4.ZERO],
	["a notched phone held sideways", Vector2i(844, 390), Vector4(47, 0, 47, 21)],
	["a phone with a cutout held sideways", Vector2i(800, 360), Vector4(30, 0, 0, 0)],
	["a tablet, upright", Vector2i(768, 1024), Vector4(0, 24, 0, 20)],
	["a tablet held sideways", Vector2i(1024, 768), Vector4(0, 24, 0, 20)]]
# the same for the padel game, whose screens fill a phone: also what a phone's browser leaves of a small one
const BROWSERS := [["a small phone's browser, upright", Vector2i(375, 553), Vector4.ZERO],
	["a small phone's browser, held sideways", Vector2i(568, 300), Vector4.ZERO]]
const PILL := 36.0
# a computer's window: its size -> a view -> its buttons [id, place (2D units: 1600 across)], as they always were (the two
# on the full-time card stand in it: they lay across its border; the card stands beside who comes together after the final
# whistle: at the right of a wide window, at the foot of an upright one)
const WINDOWS := {
	Vector2i(1440, 900): {
		"soccer at play": [["pause", Rect2(75.0, 942.19, 87.5, 43.75)], ["next", Rect2(175.0, 942.19, 93.75, 43.75)],
			["seek", Rect2(275.0, 937.5, 893.75, 53.13)], ["close", Rect2(1393.75, 942.19, 131.25, 43.75)]],
		"soccer at the end": [["again", Rect2(946.88, 643.75, 218.75, 46.88)], ["close", Rect2(1196.88, 643.75, 218.75, 46.88)]],
		"padel, the menu": [["pick_vs", Rect2(1081.25, 706.25, 412.5, 53.13)], ["2p", Rect2(550.0, 250.0, 500.0, 118.75)],
			["cpu", Rect2(550.0, 393.75, 500.0, 118.75)], ["demo", Rect2(550.0, 537.5, 500.0, 118.75)],
			["loaners", Rect2(550.0, 690.63, 500.0, 68.75)], ["back", Rect2(25.0, 21.88, 234.38, 53.13)]],
		"padel, the live room": [["lobby_ai", Rect2(550.0, 540.63, 500.0, 100.0)]],
		"padel at play": [],
		"padel, the question": [["leave_yes", Rect2(550.0, 515.63, 234.38, 75.0)], ["leave_no", Rect2(815.63, 515.63, 234.38, 75.0)]],
		"padel at the end": [["result", Rect2(300.0, 615.63, 1000.0, 312.5)]]},
	Vector2i(768, 1024): {
		"soccer at play": [["pause", Rect2(37.65, 2043.59, 131.76, 65.88)], ["next", Rect2(188.24, 2043.59, 141.18, 65.88)],
			["seek", Rect2(37.65, 1949.47, 1524.71, 80.0)], ["close", Rect2(1364.71, 2043.59, 197.65, 65.88)]],
		"soccer at the end": [["again", Rect2(447.06, 1765.94, 329.41, 70.59)], ["close", Rect2(823.53, 1765.94, 329.41, 70.59)]],
		"padel, the menu": [["pick_vs", Rect2(1100.0, 1286.5, 440.0, 56.67)], ["2p", Rect2(533.33, 799.83, 533.33, 126.67)],
			["cpu", Rect2(533.33, 953.17, 533.33, 126.67)], ["demo", Rect2(533.33, 1106.5, 533.33, 126.67)],
			["loaners", Rect2(533.33, 1269.83, 533.33, 73.33)], ["back", Rect2(26.67, 556.5, 250.0, 56.67)]],
		"padel, the live room": [["lobby_ai", Rect2(533.33, 1109.83, 533.33, 106.67)]],
		"padel at play": [],
		"padel, the question": [["leave_yes", Rect2(533.33, 1083.17, 250.0, 80.0)], ["leave_no", Rect2(816.67, 1083.17, 250.0, 80.0)]],
		"padel at the end": [["result", Rect2(266.67, 1189.83, 1066.67, 333.33)]]}}
const LONG := ["Maximilian Nightingale-Montgomery", "Alexandria Featherstonehaugh", "Jo", "Christopher Wolfeschlegelstein"]

var verbose := false
var checks := 0
var failed := 0


## A match view that says which button a press found, and does nothing else with it.
class Watch extends SoccerWatch:
	var pressed := PackedStringArray()

	func _on_button(id: String) -> void:
		pressed.append(id)

	func seek(at: float) -> void:
		if _dragging:
			pressed.append("seek")
		else:
			super(at)


## A padel game that says which button a press found, and does nothing else with it.
class Padel extends PadelGame:
	var pressed := PackedStringArray()

	func _on_button(id: String) -> void:
		pressed.append(id)


func _ready() -> void:
	verbose = OS.get_cmdline_user_args().has("--verbose")
	_ok(Feed.load_file("res://demo/feed.json") == OK, "the demo feed loads")
	var window := get_window()
	var was := [window.size, window.content_scale_size]
	var only := OS.get_environment("ONLY")   # a part while working on it: "soccer", "padel", "club" or "rest"
	for p: Array in PHONES:
		if only in ["", "soccer"]:
			await _soccer(p[0], p[1], p[2])
	if only in ["", "soccer"]:
		await _pill_off_score()
	for p: Array in PHONES + BROWSERS:
		if only in ["", "padel"]:
			await _padel(p[0], p[1], p[2])
	if only in ["", "club"]:
		await _club()
	if only in ["", "rest"]:
		for p: Array in [PHONES[2], PHONES[6]]:
			await _leaves(p[0], p[1], p[2])
		for sz: Vector2i in [Vector2i(1024, 768), Vector2i(820, 1180)]:
			await _leaves("a tablet's browser (%d x %d)" % [sz.x, sz.y], sz, Vector4.ZERO, true)
		for sz: Vector2i in WINDOWS:
			await _window(sz)
	Layout.insets = Vector4.ZERO
	Layout.force(false)
	window.content_scale_size = was[1]
	window.size = was[0]
	print("test_match_buttons: %d checks, %s" % [checks, "ok" if failed == 0 else "%d failed" % failed])
	AppQuit.quit(get_tree(), 0 if failed == 0 else 1)


## The window as a phone's: its size in points, one 2D unit a point, the phone layout.
func _phone(points: Vector2i, insets: Vector4) -> void:
	var window := get_window()
	window.content_scale_size = points
	window.size = points
	Layout.insets = insets
	Layout.force(true, points.x > points.y)


func _soccer(what: String, points: Vector2i, insets: Vector4) -> void:
	_phone(points, insets)
	for side: int in [5, 11]:
		var w := Watch.new()
		add_child(w)
		w.open({"size": side, "seed": 7, "defer": false, "pause": true})
		for i in w.tl.teams.size():
			for j in w.tl.teams[i].players.size():
				w.tl.teams[i].players[j].name = LONG[(i + j) % LONG.size()]
		w._warm = -1
		w.hud.set("record", true)
		var k0 := w.tl.moments[0].t
		var end := w.tl.moments[w.tl.moments.size() - 1].t
		var states := [["on the line-ups", k0 - 5.0, ["pause", "next", "seek", "close"]]]
		if side == 5:
			states += [["at play", k0 + 12.0, ["pause", "next", "seek", "close"]],
				["at half time", w.tl.half_s + 3.0, ["pause", "next", "seek", "close"]],
				["at the end", end + 4.0, ["again", "close", "pause", "next", "seek", "close"]]]
		for s: Array in states:
			w.seek(float(s[1]))
			w.paused = true
			await _frames(2)
			if s[0] == "at play":
				w.hud.say("Goal! %s  3 – 2" % LONG[0], SoccerHud.GOLD)
				var names := [w.tl.teams[0].short, w.tl.teams[1].short]
				for widest: String in ["LIONS", "WWWWW"]:   # the sign names a team in full up to five letters
					w.tl.teams[0].short = widest
					w.tl.teams[1].short = widest
					await _frames(2)
					var sign_px: Rect2 = w.hud.kept_clear().score
					_ok(sign_px.position.x >= insets.x and sign_px.end.x <= points.x - insets.z and sign_px.position.y >= insets.y,
						"%s: the score sign of %s and %s fits the screen (%s)" % [what, widest, widest, sign_px])
				w.tl.teams[0].short = names[0]
				w.tl.teams[1].short = names[1]
				await _frames(2)
			await _check_view("%s, soccer %d a side %s" % [what, side, s[0]], w, w.hud, s[2])
			if s[0] == "on the line-ups":
				await _own_row("%s, soccer %d a side %s" % [what, side, s[0]], w)
			if s[0] == "at the end":
				_practises(w)
				await _frames(2)
				await _check_view("%s, at the end of a practice match of one's own" % what, w, w.hud, ["play"] + s[2])
				_feed()
			w.hud.clear_lines()
		w.queue_free()
	var live := Watch.new()
	add_child(live)
	live.open({"size": 5, "seed": 7, "live": true, "at": 60.0, "defer": false})
	live._warm = -1
	live.hud.set("record", true)
	await _frames(2)
	await _check_view("%s, soccer live" % what, live, live.hud, ["pause", "next", "seek", "close"])
	live.seek(20.0)
	await _frames(2)
	await _check_view("%s, soccer behind live" % what, live, live.hud, ["pause", "next", "seek", "live", "close"])
	live.queue_free()
	var gone := Watch.new()
	add_child(gone)
	gone.open({"id": "no such match", "defer": false})
	gone.hud.set("record", true)
	await _frames(2)
	await _check_view("%s, a soccer match that is gone" % what, gone, gone.hud, ["close"])
	gone.queue_free()
	await _frames(1)


## Somebody who plays in this match is signed in, in a soccer club that lets them start a practice match.
## main.gd's connection pill ("Offline: updates every 15 s") over a match: where it would lie on the score's corner (an
## upright phone) it stands under the score while it shows; at its own place again when it hides, and after the watch.
func _pill_off_score() -> void:
	for p: Array in [PHONES[2], PHONES[0], PHONES[4]]:
		var what := String(p[0])
		_phone(p[1], p[2])
		var layer := CanvasLayer.new()   # main.gd's StatusLayer, over the match
		layer.layer = 10
		add_child(layer)
		var pill := Label.new()
		pill.text = "Offline: updates every 15 s"
		pill.add_theme_font_size_override("font_size", 16)
		var sb := StyleBoxFlat.new()
		sb.content_margin_left = 14
		sb.content_margin_right = 14
		sb.content_margin_top = 6
		sb.content_margin_bottom = 6
		pill.add_theme_stylebox_override("normal", sb)
		pill.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP, Control.PRESET_MODE_MINSIZE, 16)
		pill.grow_horizontal = Control.GROW_DIRECTION_BOTH
		layer.add_child(pill)
		await _frames(1)
		var own := pill.get_global_rect()
		var w := Watch.new()
		add_child(w)
		w.open({"size": 5, "seed": 7, "defer": false, "pause": true})
		w._warm = -1
		w.status_pill = pill
		w.seek(w.tl.moments[0].t + 12.0)
		w.paused = true
		await _frames(3)
		var score: Rect2 = w.hud.kept_clear().score
		var at := pill.get_global_rect()
		_ok(score.has_area() and not at.intersects(score) and Rect2(Vector2.ZERO, Vector2(p[1])).encloses(at),
			"%s: the connection pill keeps off the score (%s, %s)" % [what, at, score])
		_ok(own.intersects(score) == (at.position.y > own.position.y),
			"%s: it moves only where it would lie on the score (%s, from %s)" % [what, at, own])
		var reads := w._pill_reads
		var t0 := Time.get_ticks_msec()
		await _frames(6)
		_ok(w._pill_reads - reads <= 1 + (Time.get_ticks_msec() - t0) / Watch.PILL_READ_MS,
			"%s: the score's place is read again now and then, not in every frame (%d reads in 6 frames)" % [what, w._pill_reads - reads])
		pill.visible = false
		await _frames(2)
		_ok(is_equal_approx(pill.offset_top, own.position.y), "%s: hidden, it is at its own place again (%.0f)" % [what, pill.offset_top])
		pill.visible = true
		await _frames(2)
		w.queue_free()
		await _frames(2)
		_ok(is_equal_approx(pill.get_global_rect().position.y, own.position.y), "%s: after the watch, at its own place (%s)" % [what,
			pill.get_global_rect()])
		layer.queue_free()
	Layout.insets = Vector4.ZERO


func _practises(w: SoccerWatch) -> void:
	var feed: Dictionary = Feed.snapshot.duplicate(true)
	feed["viewer"] = {"person": w.tl.teams[0].players[0].id, "roles": ["member"], "can": ["practice"]}
	feed["office"]["world"] = {"theme": "soccer"}
	Feed.apply_snapshot(feed)
	OfficeActions.local = false
	w.hud.queue_redraw()


## The demo office again, where nobody can.
func _feed() -> void:
	OfficeActions.local = true
	_ok(Feed.load_file("res://demo/feed.json") == OK, "the demo feed loads")


## A phone's line-ups name the viewer's own player as a computer's do, "Ana (you)" and "(keeper)" after a keeper, and a long
## name is cut before these words. The least room has no place for both after a name: there the row's colour says whose it is.
func _own_row(what: String, w: Watch) -> void:
	var was: Variant = Feed.snapshot.get("viewer")
	for keeper: bool in [false, true]:
		var me: SoccerTimeline.Player = w.tl.teams[0].players.filter(func(p: SoccerTimeline.Player) -> bool: return (p.role == "gk") == keeper)[0]
		var own := me.name
		Feed.snapshot["viewer"] = {"person": me.id}
		for name: String in ["Ana", LONG[0], "נועה לוי־אברהמי מירושלים"]:
			me.name = name
			w.hud.queue_redraw()
			await _frames(2)
			var card := w.hud.card_px("lineups")
			var said: Array = w.hud.drawn.filter(func(d: Array) -> bool: return card.intersects(d[1]))
			var mine := said.filter(func(d: Array) -> bool: return String(d[0]).contains(name.left(2)) and String(d[0]).contains("(keeper)" if keeper else "(you)"))
			_ok(mine.size() == 1 and (name != "Ana" or keeper or mine[0][0] == WorldWords.sentence("%s (you)" % WorldWords.name_in(name))),
				"%s: the viewer%s finds their own row: \"%s\"" % [what, ", a keeper," if keeper else "", mine[0][0] if not mine.is_empty() else "none"])
			_ok(said.filter(func(d: Array) -> bool: return String(d[0]).contains("(keeper)")).size() == 2, "%s: both keepers are named as such" % what)
			var bad := PackedStringArray()
			for i in said.size():
				if not card.encloses(said[i][1]):
					bad.append("%s is outside" % said[i][0])
				for j in i:
					if (said[i][1] as Rect2).intersects(said[j][1]):
						bad.append("%s is over %s" % [said[i][0], said[j][0]])
			_ok(bad.is_empty(), "%s: every name has its place %s" % [what, "; ".join(bad)])
		me.name = own
	Feed.snapshot["viewer"] = was


## The padel game's screens on a phone: in the office (an agent has its own name and an owner) with the demo's names, in
## the padel club, where the people are many and their names long.
func _padel(what: String, points: Vector2i, insets: Vector4) -> void:
	_phone(points, insets)
	for club: bool in [false, true]:
		_ok(Feed.load_file("res://demo/padel_feed.json" if club else "res://demo/feed.json") == OK, "the demo feed loads")
		if club:
			_many_people()
		var on := "%s, padel in %s" % [what, "a club with long names" if club else "the office"]
		var g := _game({"mode": "menu"})
		g.me_known = not club
		await _frames(2)
		var menu := ["back", "pick_me", "pick_vs", "2p", "cpu", "demo", "loaners"]
		if not club:
			menu.erase("pick_me")
		await _check_padel(on + ", the menu", g, menu, not club)
		for screen: String in ["pick_me", "pick_vs"]:
			g.screen = screen
			g.pick_sel = 0
			await _frames(2)
			var seen := {}
			for page in 12:
				for b: Dictionary in g.hud._buttons:
					if String(b.id).begins_with("pick:"):
						seen[String(b.id)] = true
				await _check_padel("%s, %s, page %d" % [on, screen, page + 1], g, [], not club)
				if not g.hud._buttons.any(func(b: Dictionary) -> bool: return b.id == "page:1"):
					break
				g.turn_page(1, g.hud.on_phone.page_size)
				await _frames(2)
			var all := g.roster.size() - (1 if screen == "pick_vs" else 0)
			_ok(seen.size() == all, "%s, %s: everybody can be picked (%d of %d)" % [on, screen, seen.size(), all])
		g.screen = "lobby"
		await _frames(2)
		await _check_padel(on + ", the live room", g, ["back", "lobby_ai"], not club)
		for mode: String in ["cpu", "2p", "demo"]:
			g.start(mode)
			for t: float in [0.7, 1.6, 2.7, 3.5]:
				g.sim.state_t = t
				g.hud.hide_turn_hint()
				if t > 1.0 and mode == "cpu":
					g.hud._turn_t = 1.0   # the hint to turn the phone is up
				await _frames(2)
				await _check_padel("%s, the start (%s, %.1f s)" % [on, mode, t], g, ["back"], not club)
		g.hud.hide_turn_hint()
		g.start("cpu")
		g.hud.clear_ticker()
		g.hud.say(WorldWords.sentence("%s strikes back! The other side looks worried." % WorldWords.name_in(String(g.agent_of(g.me_id).name))))
		g.sim.state = "play"
		g.hud._process(0.0)
		g.hud._ticker_t = 2.5
		await _frames(2)
		await _check_padel(on + ", at play", g, ["back"], not club)
		g.sim.golden = true
		g.ghost = true
		for p in g.sim.players:
			p.score = 4
		await _frames(2)
		await _check_padel(on + ", a ghost match's golden point", g, ["back"], not club)
		g.confirm_leave = true
		await _frames(2)
		await _check_padel(on + ", the question before leaving", g, ["leave_yes", "leave_no"], not club, "ask")
		g.confirm_leave = false
		g.friend = _friend()
		await _frames(2)
		await _check_padel(on + ", a friend's question", g, ["friend_yes", "friend_no"], not club, "ask")
		g.friend = {}
		g.sim.state = "end"
		g.sim.winner = -1
		g.sim.loser = 1
		g.sim.stats = {"max_rally": 12, "smash": 14, "glass": 11, "power": 3, "sweet": 5, "carbon": 2}
		g.sim.state_t = 1.0
		await _frames(2)
		await _check_padel(on + ", the last point", g, ["back"], not club)
		g.sim.state_t = 4.0
		g.ghost = false
		await _frames(2)
		await _check_padel(on + ", the end of a practice match", g, ["rematch", "menu", "back"], not club)
		g.mode = "demo"
		await _frames(2)
		await _check_padel(on + ", the end of a demo", g, ["menu", "back"], not club)
		g.mode = "cpu"
		g.ghost = true
		g.match_id = "m"
		g.report_state = "refused"
		g.report_message = "That match is over already."
		await _frames(2)
		await _check_padel(on + ", the end of a challenge", g, ["back"], not club)
		if club:
			for again: String in ["", "asked"]:
				_at_live_end(g, again)
				await _frames(2)
				await _check_padel(on + ", the end of a live match%s" % (", Rematch asked" if again else ""), g, ["again", "back"], false)
			_no_live(g)
		g.queue_free()
		await _frames(1)


func _game(opts: Dictionary) -> Padel:
	var g := Padel.new()
	add_child(g)
	g.set_process(false)
	g.hud.record = true
	g.open(opts)
	return g


## The way out, with a finger, of views whose buttons do what they say. It acts once, as the finger lifts from the button
## it came down on; Android's Back asks the same question. A tablet's browser has a window's layout (`browser`) with the
## button that leaves (on this computer the first touch brings it).
func _leaves(what: String, points: Vector2i, insets: Vector4, browser := false) -> void:
	if browser:
		_browser(points)
	else:
		_phone(points, insets)
	_ok(Feed.load_file("res://demo/feed.json") == OK, "the demo feed loads")
	var left := []
	var back := AppBack.new(get_window())
	var w := SoccerWatch.new()
	add_child(w)
	w.finished.connect(func() -> void: left.append("soccer"))
	w.open({"size": 5, "seed": 7, "defer": false, "pause": true})
	await _tap(w, "close")
	_ok(left == ["soccer"], "%s: Close leaves a soccer match (%s)" % [what, left])
	w.queue_free()
	left.clear()
	await _again(what)
	var g := PadelGame.new()
	add_child(g)
	g.set_process(false)
	g.finished.connect(func() -> void: left.append("padel"))
	g.open({"mode": "menu"})
	await _tap(g, "pick_vs")
	_ok(g.screen == "pick_vs" and left.is_empty(), "%s: the menu's button opens the picker (%s)" % [what, g.screen])
	await _tap(g, "back")
	_ok(g.screen == "menu" and left.is_empty(), "%s: the picker's goes back to the menu (%s, %s)" % [what, g.screen, left])
	await _tap(g, "back")
	_ok(left == ["padel"], "%s: the menu's leaves the game (%s)" % [what, left])
	left.clear()
	for state: String in ["intro", "play"]:
		g.start("cpu")
		g.sim.state = state
		if not browser and state == "play":   # a friendly game: the bar says so, and shows no pot of 0 coins
			g.hud.record = true
			for bet: int in [20, 0]:
				g.bet = bet
				g.hud.queue_redraw()
				await _frames(1)
				var said := g.hud.drawn_all.map(func(d: Array) -> String: return String(d[0]))
				_ok(said.has("FRIENDLY") == (bet == 0) and said.has("40") == (bet > 0), "%s: the bar of a game for %d coins (%s)" % [what, bet, said])
			g.bet = 20
		await _tap(g, "back")
		_ok(g.confirm_leave and left.is_empty(), "%s: in a match (%s) it asks first (%s)" % [what, state, left])
		var beside := Vector2(g.size.x * 0.5, g.size.y * 0.25)
		if not browser:
			_touch(g, beside, true)
			var runs := g._touch_down
			_touch(g, beside, false)
			_ok(g.confirm_leave and g.sim.state == state and left.is_empty() and not runs, "%s: a tap beside the question does nothing" % what)
		await _tap(g, "leave_no")
		_ok(not g.confirm_leave and g.screen == "match" and left.is_empty(), "%s: Keep playing goes on (%s)" % [what, left])
		back.close_one()
		_ok(g.confirm_leave and left.is_empty(), "%s: Android's Back asks the same question (%s)" % [what, left])
		back.close_one()
		_ok(not g.confirm_leave and g.screen == "match" and left.is_empty(), "%s: and takes it away again (%s)" % [what, left])
		await _tap(g, "back")
		await _tap(g, "leave_yes")
		_ok(not g.confirm_leave and left == ["padel"], "%s: Leave leaves the game (%s)" % [what, left])
		left.clear()
	g.sim.state = "end"
	g.sim.winner = -1
	g.sim.loser = 1
	g.sim.state_t = 4.0
	if not browser:   # a window's result goes with a tap anywhere
		var beside := func() -> void:
			_touch(g, Vector2(g.size.x * 0.5, 4.0), true)
			_touch(g, Vector2(g.size.x * 0.5, 4.0), false)
		beside.call()
		_ok(g.sim.state == "end" and left.is_empty(), "%s: after the match a tap beside the result's buttons does nothing" % what)
		g.match_id = "match-1"   # a challenge's: its one button closes
		g.sim.state_t = 3.0
		beside.call()
		_ok(left.is_empty(), "%s: a challenge's result stays for the last rally's taps" % what)
		g.sim.state_t = 4.0
		beside.call()
		_ok(left == ["padel"], "%s: then a tap beside it closes it (%s)" % [what, left])
		left.clear()
		await _tap(g, "back")
		_ok(left == ["padel"], "%s: and so does its Close (%s)" % [what, left])
		left.clear()
		g.match_id = ""
		await _tap(g, "menu")
		_ok(g.screen == "menu" and left.is_empty(), "%s: the result's Menu opens the menu (%s)" % [what, g.screen])
	else:   # on a tablet too there is a way out after practice, where a tap starts the next game
		await _tap(g, "back")
		_ok(left == ["padel"], "%s: after practice Leave leaves (%s)" % [what, left])
		left.clear()
		_touch(g, g.size * 0.5, true)
		_touch(g, g.size * 0.5, false)
		_ok(g.screen == "match" and g.sim.state != "end" and left.is_empty(), "%s: and a tap plays again (%s)" % [what, g.sim.state])
	g.screen = "lobby"
	await _tap(g, "back")
	_ok(left == ["padel"], "%s: the live room's leaves the game (%s)" % [what, left])
	g.queue_free()
	await _frames(1)


## A tap on a view's button: nothing as the finger comes down, nor when it lifts beside the button.
func _tap(view: Control, id: String) -> void:
	var hud: Control = view.get("hud")
	for i in 2:
		hud.queue_redraw()
		await _frames(1)
	var at: Array = hud._buttons.filter(func(b: Dictionary) -> bool: return b.id == id)
	_ok(at.size() == 1, "the view has a button \"%s\" (%s)" % [id, hud._buttons.map(func(b: Dictionary) -> String: return String(b.id))])
	if at.is_empty():
		return
	var place := _px(hud, at[0].r)
	var finger := (place.size / (view as PadelGame).hud._point()) if view is PadelGame else place.size   # in points
	_ok(id != "back" or (finger.x >= TOUCH and finger.y >= TOUCH - 0.01), "\"%s\" has room for a finger (%s)" % [id, finger])
	var padel := view as PadelGame
	if padel != null:
		var was := [padel.screen, padel.confirm_leave, padel.sim.state]
		_touch(view, place.get_center(), true)
		_touch(view, Vector2(view.size.x * 0.5, place.position.y - 30.0 if place.position.y > view.size.y * 0.5 else place.end.y + 30.0), false)
		_ok(was == [padel.screen, padel.confirm_leave, padel.sim.state], "\"%s\" does nothing for a finger that lifts beside it" % id)
	_touch(view, place.get_center(), true)
	if padel != null:
		_ok(not padel._touch_down, "a finger on \"%s\" does not move the player" % id)
	_touch(view, place.get_center(), false)


## The window as a computer's or a tablet's browser: its size in points, 1600 2D units across, no phone layout.
func _browser(points: Vector2i) -> void:
	var window := get_window()
	window.content_scale_size = Vector2i(1600, 900)
	window.size = points
	Layout.insets = Vector4.ZERO
	Layout.force(false)


## "Play again" at the end of a practice match of one's own: the match closes, and the match's panel asks for the next one.
## With no server here it says why not, in the panel.
func _again(what: String) -> void:
	var host := Node.new()
	add_child(host)
	var office := Node3D.new()
	add_child(office)
	var hud := WorldHud.new()
	add_child(hud)
	var w := SoccerWatch.open_over(host, office, hud, {"size": 5, "seed": 7, "defer": false, "pause": true})
	w._warm = -1
	_practises(w)
	w.seek(w.tl.moments[w.tl.moments.size() - 1].t + 4.0)
	w.paused = true
	await _frames(2)
	await _tap(w, "play")
	await _frames(4)
	var panel := hud._panel as MatchSheet
	var why := panel.footer.find_child("Refused", true, false) as Label if panel != null else null
	_ok(host.get_child_count() == 0 and hud.visible and panel != null and why != null and not why.text.is_empty(),
		"%s: Play again leaves the match, and the match's panel asks, and says why not (%s)" % [what, why.text if why != null else "no words"])
	hud.queue_free()
	office.queue_free()
	host.queue_free()
	await _frames(2)
	_feed()


## A computer's window: its buttons stand where they always stood.
func _window(sz: Vector2i) -> void:
	_browser(sz)
	_ok(Feed.load_file("res://demo/feed.json") == OK, "the demo feed loads")
	var w := Watch.new()
	add_child(w)
	w.open({"size": 5, "seed": 7, "defer": false, "pause": true})
	w._warm = -1
	var bar: Array = WINDOWS[sz]["soccer at play"]
	for s: Array in [["soccer at play", w.tl.moments[0].t + 12.0, bar],
			["soccer at the end", w.tl.moments[w.tl.moments.size() - 1].t + 4.0, WINDOWS[sz]["soccer at the end"] + bar]]:
		w.seek(float(s[1]))
		w.paused = true
		await _stands(sz, s[0], w.hud, s[2])
	await _full_time(sz, w, 2)
	_practises(w)
	await _full_time(sz, w, 3)
	_feed()
	w.queue_free()
	var g := _game({"mode": "menu"})
	g.me_known = true
	await _stands(sz, "padel, the menu", g.hud)
	g.screen = "lobby"
	await _stands(sz, "padel, the live room", g.hud)
	g.start("cpu")
	g.sim.state = "play"
	await _stands(sz, "padel at play", g.hud)
	g.confirm_leave = true
	await _stands(sz, "padel, the question", g.hud)
	g.confirm_leave = false
	await _asks(sz, g)
	g.sim.state = "end"
	g.sim.winner = -1
	g.sim.loser = 1
	g.sim.state_t = 4.0
	await _stands(sz, "padel at the end", g.hud)
	g.queue_free()
	await _frames(1)
	await _again_window(sz)


## The end of a live match in a club, in a computer's window: Rematch and Close stand in the card, under all its words,
## apart, as tall as the question's buttons (48 of the canvas' units), and the card says their keys.
func _again_window(sz: Vector2i) -> void:
	_ok(Feed.load_file("res://demo/padel_feed.json") == OK, "the padel club's demo feed loads")
	var g := _game({"mode": "menu"})
	_at_live_end(g)
	await _frames(2)
	var what := "a computer's window of %d x %d, the end of a live match in a club" % [sz.x, sz.y]
	var card := Rect2(160, 338, 640, 256)
	var said: Array = g.hud.drawn_all.filter(func(d: Array) -> bool: return card.intersects(d[1]) and not d[0] in ["Rematch", "Close"])
	var bad := PackedStringArray()
	for b: Dictionary in g.hud._buttons:
		var r: Rect2 = b.r
		if not card.grow(-8.0).encloses(r) or r.size.y < 48.0 or said.any(func(d: Array) -> bool: return (d[1] as Rect2).end.y > r.position.y - 4.0):
			bad.append("%s at %s" % [b.id, r])
	_ok(g.hud._buttons.map(func(b: Dictionary) -> String: return b.id) == ["again", "back"] and bad.is_empty()
		and not (g.hud._buttons[0].r as Rect2).grow(APART - 0.01).intersects(g.hud._buttons[1].r),
		"%s: Rematch and Close in the card, under its words, apart %s" % [what, "; ".join(bad)])
	_ok(said.any(func(d: Array) -> bool: return String(d[0]).ends_with(" · R rematch · Esc close")), "%s: it says their keys (%s)" % [what, said.map(func(d: Array) -> String: return d[0])])
	_no_live(g)
	g.queue_free()
	await _frames(1)
	_ok(Feed.load_file("res://demo/feed.json") == OK, "the demo feed loads")


## The game at the end of a live match in a club (PadelGame.has_again), its card up; `again`: Rematch's state.
func _at_live_end(g: PadelGame, again := "") -> void:
	if g.live == null:
		g.live = PadelLive.new()
		g.live.game = g
		g.live.peer = g.vs_id
		g.club = PadelOffice.new()
	g.mode = "live"
	g.screen = "match"
	g.ghost = false
	g.sim.state = "end"
	g.sim.winner = -1
	g.sim.loser = 1
	g.sim.state_t = 4.0
	g.again = again


func _no_live(g: PadelGame) -> void:
	g.again = ""
	g.club.free()
	g.club = null
	g.live.free()
	g.live = null


## A friend's question with the most words it has: an office's match for coins, and a long first name.
func _friend() -> Dictionary:
	return {"id": "m1", "title": "🎾 Maximilian challenged you to padel", "yes": "Accept & play",
		"text": "Maximilian vs Alexandria · 100 🪙 each, winner takes 200. Loser reviews the winner's PR within 24h (+10 🪙)."}


## A friend's question in a computer's window: its card has grown for its rows, and holds all its words and its two
## buttons, none over another.
func _asks(sz: Vector2i, g: PadelGame) -> void:
	g.hud.record = true
	var tall := {}
	for friend: Dictionary in [{}, _friend()]:
		g.friend = friend
		g.confirm_leave = friend.is_empty()   # the question before leaving has one row
		await _frames(2)
		var said: Array = g.hud.drawn_all.slice(g.hud.drawn_all.map(func(d: Array) -> String: return d[0]).find(g.question().title))
		var all: Array[Rect2] = []
		for d: Array in said:
			all.append(d[1])
		var what := "a computer's window of %d x %d, \"%s\"" % [sz.x, sz.y, g.question().title]
		var bad := PackedStringArray()
		for i in all.size():
			if not Rect2(300, 0, 360, 540).grow(-10.0).encloses(all[i]):
				bad.append("\"%s\" is wider than the card: %s" % [said[i][0], all[i]])
			for j in i:
				if all[i].grow(-0.5).intersects(all[j].grow(-0.5)):
					bad.append("\"%s\" is over \"%s\"" % [said[i][0], said[j][0]])
		var cut := said.filter(func(d: Array) -> bool: return d[2] != d[0])
		_ok(bad.is_empty() and cut.is_empty(), "%s: its words have their places, whole %s %s" % [what, "; ".join(bad), cut])
		_ok(g.hud._buttons.size() == 2 and " ".join(said.map(func(d: Array) -> String: return d[0])) == " ".join([g.question().title, g.question().text,
			g.question().yes[1], g.question().no[1]]), "%s: all of them, and two buttons (%s)" % [what, said.map(func(d: Array) -> String: return d[0])])
		tall[friend.is_empty()] = g.hud._buttons[0].r.position.y - all[0].get_center().y
	_ok(is_equal_approx(tall[false] - tall[true], 18.0 * 2.0), "a computer's window: the card grows with the rows: three for the friend's words (%s)" % tall)
	g.hud.record = false
	g.friend = {}
	g.confirm_leave = false


## The full-time card of a computer's window holds its two buttons (three after a practice match of one's own), under all
## it says: with the longest names, and where the match has no player of the match (a lower card).
func _full_time(sz: Vector2i, w: Watch, many: int) -> void:
	var first := w.tl.best
	for team in w.tl.teams:
		team.name = LONG[0]
		for p in team.players:
			p.name = LONG[0]
	w.hud.record = true
	var tall := []
	for best: String in [w.tl.best, ""]:
		w.tl.best = best
		w.hud.queue_redraw()
		await _frames(2)
		var card := w.hud.card_px("end").grow(-20.0 * w.hud._s)   # its frame
		tall.append(card.size.y)
		var buttons := w.hud._buttons.filter(func(b: Dictionary) -> bool: return card.intersects(_px(w.hud, b.r)))
		var said := w.hud.drawn.filter(func(d: Array) -> bool: return card.intersects(d[1]) and not d[0] in ["Play again", "Watch again", "Close"])
		var what := "a computer's window of %d x %d, full time, the best %s" % [sz.x, sz.y, best if not best.is_empty() else "nobody"]
		_ok(buttons.size() == many and said.any(func(d: Array) -> bool: return String(d[0]).contains("Player of the match")) == not best.is_empty(),
			"%s: the card says who was the best, if somebody was, and has %d buttons (%s)" % [what, many, said])
		for b: Dictionary in buttons:
			var r := _px(w.hud, b.r)
			_ok(card.grow(-14.0 * w.hud._s).encloses(r) and said.all(func(d: Array) -> bool: return (d[1] as Rect2).end.y <= r.position.y - 8.0 * w.hud._s),
				"%s: \"%s\" stands in the card (%s in %s), under its words" % [what, b.id, r, card])
	_ok(float(tall[1]) < float(tall[0]), "a computer's window of %d x %d: the card is lower without a player of the match %s" % [sz.x, sz.y, tall])
	w.tl.best = first


func _stands(sz: Vector2i, view: String, hud: Control, want: Array = WINDOWS[sz][view]) -> void:
	for i in 2:
		hud.queue_redraw()
		await _frames(1)
	var got: Array = hud._buttons.map(func(b: Dictionary) -> Array: return [String(b.id), _px(hud, b.r)])
	var same := got.size() == want.size()
	for i in want.size():
		same = same and got[i][0] == want[i][0] and (got[i][1] as Rect2).position.distance_to(want[i][1].position) < 0.05 \
			and (got[i][1] as Rect2).size.distance_to(want[i][1].size) < 0.05
	_ok(same, "a computer's window of %d x %d, %s: its buttons stand where they always stood: %s (%s)" % [sz.x, sz.y, view, want, got])


## The padel club with the match court close: the HUD's own buttons there (the menu, the leaderboard, the club's lower bar,
## and the pill that lets the court go), which take a finger as the engine's buttons do. The pill says nothing of a key.
## The words under the lower bar's emoji keep their own size (BarFace), as a phone's tab bar has them.
func _club() -> void:
	_phone(PHONES[0][1], PHONES[0][2])
	_ok(Feed.load_file("res://demo/padel_feed.json") == OK, "the padel club's demo feed loads")
	var world := WorldTheme.instantiate(Feed.office()) as PadelWorld
	var came := [false]
	world.crowd_ready.connect(func() -> void: came[0] = true)
	add_child(world)
	var end := Time.get_ticks_msec() + 90000
	while not came[0] and Time.get_ticks_msec() < end:
		await _frames(1)
	_ok(came[0], "the padel club loads with its people")
	var hud := WorldTheme.hud(Feed.office())
	hud.office = world
	add_child(hud)
	world.camera_rig._intro = 0.0
	world.camera_rig._hold = true
	await _frames(3)
	var found := []
	for p: Array in PHONES:
		_phone(p[1], p[2])
		world.club._view_match(true)
		for i in 6:
			await _frames(1)
			world.camera_rig._place(0.0)
		var what := "%s, the padel club's match view" % p[0]
		var safe := Rect2(Layout.insets.x, Layout.insets.y, hud.root.size.x - Layout.insets.x - Layout.insets.z,
			hud.root.size.y - Layout.insets.y - Layout.insets.w)
		var buttons: Array[Button] = []
		var places: Array[Rect2] = []
		for n: Node in hud.root.find_children("*", "Button", true, false):
			var b := n as Button
			if not b.is_visible_in_tree() or not b.get_global_rect().has_area():
				continue
			buttons.append(b)
			var r := b.get_global_rect()
			places.append(r.grow_individual(0.0, maxf(0.0, TOUCH - r.size.y) * 0.5, 0.0, maxf(0.0, TOUCH - r.size.y) * 0.5))
			for c: Dictionary in b.pressed.get_connections():   # only say which button it was
				b.pressed.disconnect(c.callable)
			b.pressed.connect(func() -> void: found.append(b))
		var titles := buttons.map(func(b: Button) -> String: return b.text if not b.text.is_empty() else String(b.name))
		var must: Array[Button] = [hud._menu_btn, hud._fol, hud._shop_btn, hud._clap_btn]
		_ok(must.all(func(b: Button) -> bool: return buttons.has(b)), "%s: its buttons (%s)" % [what, titles])
		_ok(hud._fol.text.contains("Centre court") and not hud._fol.text.contains("Esc"), "%s: its pill names no key (%s)" % [what, hud._fol.text])
		var bad := PackedStringArray()
		for i in buttons.size():
			var r := places[i]
			if r.size.x < TOUCH or buttons[i].size.y < PILL or not safe.grow(0.6).encloses(r):
				bad.append("%s: %s" % [titles[i], buttons[i].get_global_rect()])
			for j in i:
				if r.grow(APART - 0.01).intersects(places[j]):
					bad.append("%s is too near to %s: %s, %s" % [titles[i], titles[j], r, places[j]])
			var at := r.grow(-1.0)
			for point: Vector2 in [at.position, Vector2(at.end.x, at.position.y), at.end, Vector2(at.position.x, at.end.y), at.get_center()]:
				found.clear()
				_touch(hud.root, point, true)
				_touch(hud.root, point, false)
				if found != [buttons[i]]:
					bad.append("%s at %s: %s" % [titles[i], point, found.map(func(b: Button) -> String: return b.text)])
		_ok(bad.is_empty(), "%s: each button has room for a thumb, and a touch finds it all over its place %s" % [what, "; ".join(bad)])
		var small := PackedStringArray()
		for n: Node in hud.root.find_children("*", "Label", true, false) + buttons:
			var c := n as Control
			var least := float(BarFace.WORD_PX) if c.get_parent() is BarFace else LEAST
			if c.is_visible_in_tree() and not String(c.get("text")).is_empty() and c.get_theme_font_size("font_size") < least:
				small.append("\"%s\": %d" % [c.get("text"), c.get_theme_font_size("font_size")])
		_ok(small.is_empty(), "%s: its words have %.0f points at least %s" % [what, LEAST, "; ".join(small)])
		world.club._view_match(false)
		await _frames(2)
		var who: OfficeCharacter = world.characters.values()[0]
		for name: String in ["Jo", LONG[0]]:
			who.display_name = name
			hud._fol_key = ""
			world.camera_rig.follow(who)
			await _frames(3)
			var pill := hud._fol.get_global_rect()
			_ok(hud._fol.visible and safe.grow(-7.0).encloses(pill) and hud._fol.text.contains("Following") and hud._fol.text.contains(name.left(4))
				and hud._fol.text.ends_with("· tap here to let go"), "%s, %s followed: the pill fits and says the way back (%s: %s)" % [p[0], name, hud._fol.text, pill])
		world.camera_rig.follow(null)
		await _frames(2)
	hud.queue_free()
	world.queue_free()
	await _frames(2)


## The club's demo with more people than a phone shows at once, and long names.
func _many_people() -> void:
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	var people: Array = snap["people"]
	for i in people.size():
		people[i]["name"] = LONG[i % LONG.size()]
	for i in 30:
		var p: Dictionary = (people[i % 8] as Dictionary).duplicate(true)
		p["id"] = "more%d" % i
		people.append(p)
	for id: String in snap["scores"]["people"] if (snap["scores"] as Dictionary).has("people") else {}:
		snap["scores"]["people"][id]["coins"] = 123456
	Feed.apply_snapshot(snap)


## A screen of the padel game: as any view; its pills are PILL high at least; with the demo's own names no word is cut.
func _check_padel(what: String, g: Padel, want: Array, whole: bool, where := "") -> void:
	var ids: Array = g.hud._buttons.map(func(b: Dictionary) -> String: return String(b.id))
	await _check_view(what, g, g.hud, want if not want.is_empty() else ids)
	_ok(ids.has("back") or ids.has("leave_no") or ids.has("friend_no"), "%s: a button does what Esc does (%s)" % [what, ids])
	var low := g.hud._buttons.filter(func(b: Dictionary) -> bool: return _px(g.hud, b.get("pill", Rect2())).size.y < PILL - 0.01)
	_ok(low.is_empty(), "%s: its pills are %.0f points high at least %s" % [what, PILL, low])
	if whole:
		var cut := g.hud.drawn_up.filter(func(e: Array) -> bool: return e.size() > 4 and String(e[4]) != String(e[0]) and (where.is_empty() or e[3] == where))
		_ok(cut.is_empty(), "%s: no word is cut %s" % [what, cut.map(func(e: Array) -> String: return String(e[4]))])


## The words a view drew last: [text, its place, its letters' size], in its own units.
func _drawn(hud: Control) -> Array:
	if not hud is PadelHud:
		return hud.drawn
	var asks := (hud as PadelHud).game.asks()   # only the question reads then: the rest is under its shade
	return (hud as PadelHud).drawn_up.filter(func(e: Array) -> bool: return not String(e[3]) in ["court", "tag"] and (e[3] == "ask") == asks)


## One view as it is drawn now: its buttons are the wanted ones, each big enough, apart from the others and inside the safe
## area; a real touch at each corner of its place finds it, and one just outside does not; its words read.
func _check_view(what: String, view: Control, hud: Control, want: Array) -> void:
	var screen := Rect2(Vector2.ZERO, view.size)
	var ins := Layout.insets
	var safe := Rect2(ins.x, ins.y, screen.size.x - ins.x - ins.z, screen.size.y - ins.y - ins.w)
	var got := []
	var places: Array[Rect2] = []
	for b: Dictionary in hud._buttons:
		got.append(String(b.id))
		places.append(_px(hud, b.r))
	_ok(got == want, "%s: its buttons are %s (%s)" % [what, want, got])
	var bad := PackedStringArray()
	for i in places.size():
		var r := places[i]
		var least := Vector2(TOUCH, SEEK if got[i] == "seek" else TOUCH)
		if r.size.x < least.x - 0.01 or r.size.y < least.y - 0.01:
			bad.append("%s is small: %s" % [got[i], r])
		if not safe.grow(0.01).encloses(r):
			bad.append("%s leaves the safe area: %s" % [got[i], r])
		for j in i:
			if r.grow(APART - 0.01).intersects(places[j]):
				bad.append("%s is too near to %s: %s, %s" % [got[i], got[j], r, places[j]])
	_ok(bad.is_empty(), "%s: each button has room for a thumb %s" % [what, "; ".join(bad)])
	var missed := PackedStringArray()
	for i in places.size():
		var r := places[i].grow(-0.5)
		for at: Vector2 in [r.position, Vector2(r.end.x, r.position.y), r.end, Vector2(r.position.x, r.end.y), r.get_center()]:
			var found := _press(view, at)
			if found != PackedStringArray([got[i]]):
				missed.append("%s at %s: %s" % [got[i], at, found])
		var out := places[i].grow(2.0)
		for at: Vector2 in [Vector2(out.position.x, out.get_center().y), Vector2(out.end.x, out.get_center().y),
				Vector2(out.get_center().x, out.position.y), Vector2(out.get_center().x, out.end.y)]:
			if screen.has_point(at) and _press(view, at).has(String(got[i])):
				missed.append("%s also outside its place, at %s" % [got[i], at])
	_ok(missed.is_empty(), "%s: a touch finds each button all over its place, and only there %s" % [what, "; ".join(missed)])
	_words(what, _drawn(hud), safe)


## The words of a view: LEAST points at least, whole inside the safe area, none over another.
func _words(what: String, words: Array, safe: Rect2) -> void:
	var bad := PackedStringArray()
	var seen: Array[Rect2] = []
	var said := PackedStringArray()
	for d: Array in words:
		if String(d[0]).is_empty():
			continue
		var r: Rect2 = d[1]
		if float(d[2]) < LEAST - 0.01:
			bad.append("\"%s\" is small: %.1f" % [d[0], d[2]])
		if not safe.grow(0.5).encloses(r):
			bad.append("\"%s\" leaves the screen: %s" % [d[0], r])
		for i in seen.size():
			if seen[i].grow(-0.5).intersects(r.grow(-0.5)):
				bad.append("\"%s\" is over \"%s\"" % [d[0], said[i]])
		seen.append(r)
		said.append(String(d[0]))
	_ok(bad.is_empty() and not seen.is_empty(), "%s: its words read (%d) %s" % [what, seen.size(), "; ".join(bad)])


## A real touch at a point of the view, through the window: the buttons it found.
func _press(view: Control, at: Vector2) -> PackedStringArray:
	view.set("pressed", PackedStringArray())
	_touch(view, at, true)
	_touch(view, at, false)
	return view.get("pressed")


func _touch(view: Control, at: Vector2, down: bool) -> void:
	var e := InputEventScreenTouch.new()
	e.index = 0
	e.position = view.get_viewport().get_final_transform() * (view.get_global_transform_with_canvas() * at)
	e.pressed = down
	Input.parse_input_event(e)
	Input.flush_buffered_events()


func _px(hud: Control, r: Rect2) -> Rect2:
	return Rect2(hud._o + r.position * hud._s, r.size * hud._s)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


func _ok(cond: bool, what: String) -> void:
	checks += 1
	if not cond:
		failed += 1
		print("FAIL: ", what)
	elif verbose:
		print("ok: ", what)
