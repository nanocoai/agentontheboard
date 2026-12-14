extends Node
## A press that makes the app build something big in one step (main.gd): an office from the connect screen, the padel game
## over an office. The app stands still meanwhile, for seconds on a phone, so it says first what comes, and that is drawn
## before the step begins.
##   the demo office: the connect screen says it, two frames before the office is made; two presses make one office
##   the padel game, from its sheet: the same, in the middle of the screen and once the sheet has faded away; two presses
##     make one game; the words go when the game is there; who leaves the office before it comes gets no game
##   the people are not in yet: the app says that the game waits, as before, and not that it comes
##   a soccer match watched over the office: its card ("Getting the match ready") comes two frames before the build
##   the shop: its stage draws two frames after the shop has faded in, and says until then that it gets ready; a shop
##   dropped in those frames starts nothing
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_said_first.tscn      (TEST_VERBOSE=1 prints every check)

const MainScript := preload("res://app/main.gd")
const GAME := {"mode": "cpu", "seed": 3}

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _app: Node


func _ready() -> void:
	get_tree().create_timer(150.0).timeout.connect(func() -> void:
		print("FAIL: test_said_first timed out")
		AppQuit.quit(get_tree(), 1))
	_app = MainScript.new()
	_app.autostart = false
	add_child(_app)
	await _frames(2)
	await _demo()
	await _soccer()
	await _padel()
	await _shop()
	await _left()
	print("test_said_first: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	AppQuit.quit(get_tree(), 1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)


func _eq(got: Variant, want: Variant, what: String) -> void:
	_check(got == want, "%s: got %s, want %s" % [what, got, want])


func _until(cond: Callable, seconds := 60.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


## How many frames end until `cond` holds.
func _ends_until(cond: Callable) -> int:
	var from := Engine.get_process_frames()
	await _until(cond)
	return Engine.get_process_frames() - from


func _demo() -> void:
	var screen: ConnectScreen = _app._screen
	var offices := [0]
	var count := func(n: Node) -> void: offices[0] += int(n is Office)
	get_tree().node_added.connect(count)
	screen._demo.pressed.emit()
	_eq([screen._status.text, _app._office], ["Opening the demo office…", null], "the demo office is pressed: the screen says that it comes")
	screen._demo.pressed.emit()
	var ends := await _ends_until(func() -> bool: return _app._office != null)
	_check(ends >= 2, "and that is drawn before the office is made (%d frames)" % ends)
	await _frames(4)
	_eq(offices[0], 1, "two presses: one office")
	get_tree().node_added.disconnect(count)


func _soccer() -> void:
	_app._hud.soccer_requested.emit({"size": 3, "seed": 7})
	var w: SoccerWatch = _app.get_node("SoccerLayer/Soccer")
	_eq([w.missing, w.tl, w._built], [false, null, false], "a match is asked for: the watch is open with its card, and nothing is built")
	var ends := await _ends_until(func() -> bool: return w._built)
	_check(ends >= 2, "and that is drawn before the match is built (%d frames)" % ends)
	w.close()
	await _frames(2)
	_app._hud.soccer_requested.emit({"size": 3, "seed": 7})
	w = _app.get_node("SoccerLayer/Soccer")
	w.close()
	await _frames(4)
	_check(not is_instance_valid(w) and _app.get_node_or_null("SoccerLayer") == null, "closed in between: nothing is built")


func _padel() -> void:
	var office: Office = _app._office
	_check(await _until(func() -> bool: return office.people_in()), "the people are in")
	office._built = false   # as while they load
	_app._hud.padel_requested.emit(GAME)
	await _frames(3)
	_eq([_app._said.text, _app._padel], [MainScript.WORLD_WAIT_SAYS, null], "the people are not in: the app says that the game waits")
	_app._end_padel_wait()
	office._when_in.clear()
	office._built = true
	var hud: Hud = _app._hud
	hud.open_panel("padel")
	await _frames(2)
	var sheet: PadelSheet = hud._panel
	var sheets := [0]   # that were still there when the game was made
	var count := func(n: Node) -> void:
		if n is PadelGame:
			sheets[0] += hud.root.get_children().filter(func(c: Node) -> bool: return c is Sheet).size()
	get_tree().node_added.connect(count)
	sheet._ask_game(GAME)
	sheet._ask_game(GAME)
	_eq([_app._said.text, _app._said.modulate.a, _app._padel], [MainScript.PADEL_SAYS, 1.0, null], "the padel game is pressed: the app says that it comes")
	var off: Vector2 = _app._said.get_global_rect().get_center() - get_viewport().get_visible_rect().get_center()
	_check(off.length() < 2.0, "in the middle of the screen (%s beside it)" % off)
	var ends := await _ends_until(func() -> bool: return _app._padel != null)
	_check(ends >= 2, "and that is drawn before the game is made (%d frames)" % ends)
	get_tree().node_added.disconnect(count)
	_eq([sheets[0], _app.get_children().filter(func(c: Node) -> bool: return c.name.begins_with("PadelLayer")).size()], [0, 1],
		"the sheet is gone by then; two presses: one game")
	_eq(_app._said.modulate.a, 0.0, "the game is there: the words go")
	_app._close_padel()
	_check(await _until(func() -> bool: return _app._padel == null), "the game is closed")
	await _frames(2)


func _shop() -> void:
	var hud: Hud = _app._hud
	hud.open_panel("shop")
	var shop := hud._panel as ShopPanel
	var stage: TryStage = shop._stage
	_eq([stage._says.visible, stage._vp.render_target_update_mode], [true, SubViewport.UPDATE_DISABLED],
		"the shop is pressed: it is there, and its stage says that it gets ready")
	_check(await _until(func() -> bool: return shop.frame.modulate.a == 1.0), "the shop has faded in")
	_eq(stage._vp.render_target_update_mode, SubViewport.UPDATE_DISABLED, "and the stage has not drawn yet")
	var ends := await _ends_until(func() -> bool: return stage._vp.render_target_update_mode == SubViewport.UPDATE_WHEN_VISIBLE)
	_check(ends >= 2, "the whole shop is drawn before the stage's first picture (%d frames)" % ends)
	await _frames(2)
	_eq(stage._says.visible, false, "the stage draws: its words go")
	hud.close_panel()
	# a shop dropped while its stage waits for those two frames, as test_swipe drops a closed panel at once: its stage
	# starts nothing, and says nothing wrong (before, get_tree() was null there: a SCRIPT ERROR)
	hud.root.remove_child(shop)
	shop.queue_free()
	await _frames(2)
	hud.open_panel("shop")
	shop = hud._panel as ShopPanel
	stage = shop._stage
	_check(await _until(func() -> bool: return shop.frame.modulate.a == 1.0), "the shop opens again, and has faded in")
	hud.close_panel()
	hud.root.remove_child(shop)
	await _frames(4)
	_eq(stage._vp.render_target_update_mode, SubViewport.UPDATE_DISABLED, "it is dropped before its stage drew: the stage does not start")
	shop.queue_free()


func _left() -> void:
	_app._hud.padel_requested.emit(GAME)
	_app._leave_office()
	await _frames(5)
	_eq([_app._office, _app._padel, _app._said.modulate.a], [null, null, 0.0], "who leaves the office in between gets no game, and no more words about it")
