extends Node
## Checks the finger pad of an upright phone (PadelPad) in a club's padel game against the computer, on the smallest
## upright phone (360 x 640), a large one (412 x 915), and two with a notch and a home bar (412 x 915, 375 x 812):
## - it shows under the ticker's rows, at least LEAST times my half of the court as the screen shows it and at most
##   twice, on the screen and under the court, and neither it nor where a finger plays on it covers the ticker's rows
##   (all three), the commentator, the button that leaves or the hint to turn the phone;
## - a finger on its corners runs my player to the corners of my half, and on its middle to the place of the court that
##   shows in the middle of my half; it stays a finger of the pad when it moves up over the court (my player runs to the
##   pad's edge: the far line); a finger on the court, or on the ticker between the court and the pad, plays as before;
##   a quick second tap on the pad smashes, one does not; the button that leaves is still the button's;
## - a live guest's pad is the court's other half;
## - its court is a mesh made once, not again in each frame; the camera at rest (PadelView.at_rest) shows the court
##   where the camera shows it while it does not shake;
## - no pad: between two people at one screen, in the demo, under the start card, at the end, on a phone held sideways,
##   in a narrow window on a computer, and in an office's game.
##   Godot --headless --path client res://tests/test_padel_finger_pad.tscn      (TEST_VERBOSE=1 prints every check)

const CLUB := "res://demo/padel_feed.json"
const OFFICE := "res://demo/feed.json"
## [screen, safe area (left, top, right, bottom), the least the pad is over my half]
const PHONES := [[Vector2i(360, 640), Vector4.ZERO, 1.1], [Vector2i(412, 915), Vector4.ZERO, 1.6],
	[Vector2i(412, 915), Vector4(0, 47, 0, 34), 1.5], [Vector2i(375, 812), Vector4(0, 47, 0, 34), 1.5]]
## A ticker's line long enough for its three rows
const LONG := "GLASS! What a rally that was, folks, off the back glass and over the net, and the crowd is up again"

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _window := Vector2i.ZERO


func _ready() -> void:
	OS.low_processor_usage_mode_sleep_usec = 0
	_window = get_tree().root.size
	_check(Feed.load_file(CLUB) == OK and WorldWords.is_club(), "the padel club's demo loads: a club")
	OfficeActions.local = true
	for ph: Array in PHONES:
		await _phone(ph[0], ph[1], float(ph[2]))
	await _not_here()
	Layout.force(false)
	Layout.insets = Vector4.ZERO
	get_tree().root.size = _window
	get_tree().root.content_scale_size = Layout.DESKTOP_BASE
	print("test_padel_finger_pad: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	AppQuit.quit(get_tree(), 1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: " + what)
	elif _verbose:
		print("ok: " + what)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


## The window as this screen: the phone layout (a unit a point) with this safe area, or a computer's.
func _screen(size: Vector2i, insets: Vector4, phone: bool) -> void:
	get_tree().root.size = size
	get_tree().root.content_scale_size = size if phone else Layout.DESKTOP_BASE
	Layout.force(phone, size.x > size.y)
	Layout.insets = insets


## A game in this mode with its rally on (`play`: not for the modes without one), the ticker's three rows and the hint
## to turn the phone showing, drawn.
func _game(opts: Dictionary, play := true) -> PadelGame:
	var g := PadelGame.new()
	add_child(g)
	g.set_process(false)
	g.open(opts)
	await _frames(3)
	if play:
		g.sim.skip_intro()
		for i in 200:
			if g.sim.state == "play":
				break
			g._process(0.1)
	g.hud.record = true
	g.hud._ticker_q.clear()
	g.hud._ticker = LONG
	g.hud._ticker_t = 99.0
	g.hud._turn_t = 1.0   # (the first game on an upright phone shows it for TURN_HINT_S)
	await _frames(2)
	return g


func _close(g: PadelGame) -> void:
	g.queue_free()
	await _frames(2)


## A finger comes down at `p` (or lifts), as the screen sends it to the game.
func _touch(g: PadelGame, p: Vector2, down: bool) -> void:
	var t := InputEventScreenTouch.new()
	t.index = 0
	t.position = p
	t.pressed = down
	g._gui_input(t)


func _drag(g: PadelGame, p: Vector2) -> void:
	var d := InputEventScreenDrag.new()
	d.index = 0
	d.position = p
	g._gui_input(d)


## Where my player runs to with a finger down at `p`, and whether the finger plays on the pad. The finger lifts again.
func _runs_to(g: PadelGame, p: Vector2) -> Array:
	g._last_press = [-1000, -1000]
	_touch(g, p, true)
	g._input_step()
	var me := g.sim.players[g.my_index()]
	var out := [Vector2(me.in_tx, me.in_ty) if me.in_touch else Vector2.INF, g._runs.has(0) and bool(g._runs[0][2])]
	_touch(g, p, false)
	return out


## The court's point (x, y) as the camera at rest shows it.
func _shown(v: PadelView, x: float, y: float) -> Vector2:
	return v.at_rest(PadelView.at(x, y))


func _phone(size: Vector2i, insets: Vector4, least: float) -> void:
	_screen(size, insets, true)
	var g := await _game({"mode": "cpu", "seed": 3})
	var what := "%dx%d%s" % [size.x, size.y, " with a notch" if insets != Vector4.ZERO else ""]
	var hud := g.hud
	var pad := hud.pad
	var v := g.view
	_check(g.sim.state == "play" and hud.upright() and PadelPad.wanted(g) and pad.on,
		"%s: a club's game against the computer has the pad (%s, on %s)" % [what, g.sim.state, pad.on])
	if not pad.on:
		await _close(g)
		return
	# the camera at rest shows the court where the camera shows it, while it does not shake
	v.cam.transform = v._cam_base
	var off := 0.0
	for c: Vector2 in [Vector2(PadelSim.CX0, PadelSim.CY0), Vector2(PadelSim.CX1, PadelSim.CY1),
			Vector2(PadelSim.NX, PadelSim.MIDY)]:
		off = maxf(off, _shown(v, c.x, c.y).distance_to(v.to_screen(PadelView.at(c.x, c.y))))
	_check(off < 0.01, "%s: the camera at rest shows the court where the camera shows it (off by %.4f)" % [what, off])
	# where it is, and what it keeps clear
	var band_end := hud._o.y + 604.0 * hud._s   # where the court's band ends and the ticker begins
	_check(Rect2(Vector2.ZERO, hud.size).encloses(pad.rect) and pad.rect.position.y > band_end
		and pad.touch.position.y > hud._rows_end and pad.touch.encloses(pad.rect),
		"%s: the pad is on the screen, under the court (%.1f) and the ticker's rows (%.1f): %s"
		% [what, band_end, hud._rows_end, pad.rect])
	_check(pad.k >= least and pad.k <= PadelPad.MOST + 0.001,
		"%s: the pad is %.2f times my half of the court as the screen shows it (%s), at least %.1f"
		% [what, pad.k, pad.half.size, least])
	var clear: Array = [["the commentator", hud._face], ["the button that leaves", hud.on_phone.leave_place()]]
	var rows := 0
	var hint := 0
	for d: Array in hud.drawn_up:
		if String(d[3]) in ["ticker", "hint"]:
			clear.append(["\"%s\"" % String(d[0]).left(24), d[1]])
			rows += 1 if String(d[3]) == "ticker" and String(d[0]) != "LIVE" else 0
			hint += 1 if String(d[3]) == "hint" else 0
	for b: Dictionary in hud._buttons:   # in the canvas's units
		var r: Rect2 = b.r
		clear.append(["button %s" % b.id, Rect2(hud._o + r.position * hud._s, r.size * hud._s)])
	var hit := []
	for c: Array in clear:
		if (c[1] as Rect2).intersects(pad.touch):
			hit.append(c[0])
	_check(rows == 3 and hint > 0 and hud._buttons.size() > 0 and hit.is_empty(),
		("%s: the pad and where a finger plays on it cover none of the ticker's rows (%d), the commentator, the button"
		+ " that leaves, the hint (%d rows): %s") % [what, rows, hint, hit])
	# a finger on its corners runs to my half's corners, on its middle to the middle of my half on the screen
	var corners := [Vector2(PadelSim.CX0, PadelSim.CY0), Vector2(PadelSim.NX, PadelSim.CY0),
		Vector2(PadelSim.NX, PadelSim.CY1), Vector2(PadelSim.CX0, PadelSim.CY1)]
	off = 0.0
	var all_pad := true
	for c: Vector2 in corners:
		var r := _runs_to(g, pad.on_pad(_shown(v, c.x, c.y)))
		off = maxf(off, (r[0] as Vector2).distance_to(c))
		all_pad = all_pad and r[1]
	_check(off < 1.0 and all_pad,
		"%s: a finger on the pad's corners runs to my half's corners (off by %.2f)" % [what, off])
	var mid := _runs_to(g, pad.rect.get_center())
	var want: Variant = v.court_at(pad.half.get_center())
	var to := mid[0] as Vector2
	_check(mid[1] and want is Vector2 and to.distance_to(want) < 1.0 and to.x > PadelSim.CX0 and to.x < PadelSim.NX
		and to.y > PadelSim.CY0 and to.y < PadelSim.CY1,
		"%s: a finger on the pad's middle runs to where the middle of my half shows: %s" % [what, to])
	# a finger from the pad stays the pad's over the court: my player runs to the far line
	g._last_press = [-1000, -1000]
	_touch(g, pad.rect.get_center(), true)
	var up := Vector2(pad.rect.get_center().x, band_end - 40.0)
	_drag(g, up)
	g._input_step()
	var me := g.sim.players[0]
	_check(bool(g._runs[0][2]) and absf(me.in_ty - PadelSim.CY0) < 1.0,
		"%s: a finger from the pad stays on it over the court: to the far line (%.1f)" % [what, me.in_ty])
	_touch(g, up, false)
	# on the court as before; the ticker between the court and the pad is the court's
	var spot := Vector2(300.0, 260.0)
	var court := _runs_to(g, _shown(v, spot.x, spot.y))
	_check(not court[1] and (court[0] as Vector2).distance_to(spot) < 1.0,
		"%s: a finger on the court runs there as before: %s" % [what, court[0]])
	var ticker := Vector2(pad.rect.get_center().x, band_end + 8.0)
	var below := _runs_to(g, ticker)
	_check(not pad.has_point(ticker) and not below[1] and below[0] == v.court_at(ticker),
		"%s: a finger on the ticker, between the court and the pad, plays as on the court: %s" % [what, below[0]])
	# a quick second tap smashes, one does not; the button that leaves is the button's
	g._last_press = [-1000, -1000]
	me.smash_buf = 0.0
	_touch(g, pad.rect.get_center(), true)
	_touch(g, pad.rect.get_center(), false)
	var one := me.smash_buf
	_touch(g, pad.rect.get_center(), true)
	_touch(g, pad.rect.get_center(), false)
	_check(one == 0.0 and me.smash_buf > 0.0, "%s: one tap on the pad does not smash, a quick second one does" % what)
	var leave := hud.on_phone.leave_place().get_center()
	_check(hud.button_at(leave) == "back" and not pad.has_point(leave),
		"%s: a finger on the button that leaves is the button's (%s)" % [what, hud.button_at(leave)])
	# a live guest's pad: the court's other half, from the net
	var guest := PadelPad.new()
	guest.lay_out(v, 1, hud._rows_end, hud._face, hud.on_phone.leave_place(), Layout.insets.x, hud._u)
	var far := Vector2(PadelSim.CX1, PadelSim.CY1)
	var there: Variant = v.court_at(guest.on_court(guest.on_pad(_shown(v, far.x, far.y))))
	_check(guest.on and absf(guest.half.position.x - _shown(v, PadelSim.NX, PadelSim.CY1).x) < 0.5
		and there is Vector2 and (there as Vector2).distance_to(far) < 1.0,
		"%s: a live guest's pad is the other half: its near corner runs to %s" % [what, there])
	# its court is a mesh made once
	var mesh := pad._mesh
	for i in 4:
		g._process(1.0 / 60.0)
	await _frames(3)
	_check(mesh != null and pad._mesh == mesh and pad.on, "%s: the pad's court is a mesh made once" % what)
	if _verbose:
		print("   %s: pad %s, touch %s, k %.2f, half %s" % [what, pad.rect, pad.touch, pad.k, pad.half])
	await _close(g)


## Where there is no pad.
func _not_here() -> void:
	_screen(Vector2i(412, 915), Vector4.ZERO, true)
	for opts: Dictionary in [{"mode": "2p", "seed": 3}, {"mode": "demo", "seed": 3}]:
		var g := await _game(opts)
		_check(g.hud.upright() and g.sim.state in ["serve", "play", "point"] and not g.hud.pad.on and not PadelPad.wanted(g),
			"no pad in the %s mode (%s)" % [opts.mode, g.sim.state])
		await _close(g)
	var g := await _game({"mode": "cpu", "seed": 3}, false)
	_check(g.sim.state == "intro" and not g.hud.pad.on, "no pad under the start card (%s)" % g.sim.state)
	g.sim.state = "end"
	await _frames(2)
	_check(not g.hud.pad.on, "no pad at the end")
	await _close(g)
	_screen(Vector2i(844, 390), Vector4.ZERO, true)
	g = await _game({"mode": "cpu", "seed": 3})
	_check(not g.hud.upright() and not g.hud.pad.on, "no pad on a phone held sideways")
	await _close(g)
	_screen(Vector2i(700, 1000), Vector4.ZERO, false)
	g = await _game({"mode": "cpu", "seed": 3})
	_check(g.hud.upright() and not g.hud.pad.on, "no pad in a narrow window on a computer")
	await _close(g)
	_screen(Vector2i(412, 915), Vector4.ZERO, true)
	_check(Feed.load_file(OFFICE) == OK and not WorldWords.is_club(), "the office's demo loads: no club")
	g = await _game({"mode": "cpu", "seed": 3})
	_check(g.hud.upright() and g.sim.state == "play" and not g.hud.pad.on, "no pad in an office's game")
	await _close(g)
	Feed.load_file(CLUB)
