# SPDX-License-Identifier: Apache-2.0
extends Node
## Exercise the real gallery, pause/back behaviour, two simultaneous fingers and viewport changes.

const Main := preload("res://app/main.tscn")
var _checks := 0
var _failed := 0
var _app: Node
var _game: KickoffGame


func _ready() -> void:
	get_tree().create_timer(90).timeout.connect(func() -> void:
		print("FAIL: timeout after ", _checks)
		get_tree().quit(1))
	_app = Main.instantiate()
	_app.autostart = false
	add_child(_app)
	_app.start({"worlds": true}, false)
	await _frames()
	var gallery: Control = _app._gallery
	_check(gallery != null and gallery.visible, "world picker")
	for venue: String in ["office", "soccer", "summit"]:
		gallery._select(venue, false)
		await _frames()
		_check(gallery._kick.visible == (venue != "office"), "only soccer gets the button " + venue)
		if venue == "office":
			continue
		_check(gallery._kick.text.contains("4v4") and not gallery._cta.disabled, "play or visit")
		_click(gallery._kick.get_global_rect().get_center())
		await _frames()
		if not await _opened(venue == "summit"):
			continue
		_check(not gallery.visible and get_viewport().disable_3d, "the club is hidden while playing")
		_check(not _game.menu.can_join and not _game.connected_world, "a gallery game is local")
		_check(_game.pad.areas.has("solo") and _game.pad.areas.has("together"), "both choices available")
		if venue == "soccer":
			await _keyboard()
		else:
			await _touch_controls()
		_game.choose("pause")
		await _frames()
		_tap("watch")
		await _frames()
		_check(_game.session.watching and _game.page == "play" and not _game.pad.running, "let my robot play")
		_check(_game.pad.areas.has("take") and not _game.pad.areas.has("shoot"), "watch controls replace thumb buttons")
		var round_before := _game.session.round_id
		_tap("take")
		await _frames()
		_check(_game.page == "play" and _game.pad.running and not _game.session.watching, "back on the controls")
		_check(_game.session.round_id == round_before, "same round after watching")
		_game.leave()
		await _frames()
		_check(gallery.visible and not get_viewport().disable_3d and not _app.has_node("KickoffLayer"), "back to the picker")
		_check(gallery.selected == venue, "kept the stadium")
	Layout.force(false)
	_app.queue_free()
	await _frames()
	print("test_kickoff_game: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


func _opened(summit: bool) -> bool:
	_game = _app.get_node_or_null("KickoffLayer/Kickoff") as KickoffGame
	_check(_game != null, "click opens a game")
	if _game == null:
		return false
	for i in 250:
		if _game.page != "loading":
			break
		await get_tree().process_frame
	await _frames()
	_check(_game.page == "welcome" and _game.summit == summit, "the right stadium")
	return _game.page == "welcome"


## The playing camera may switch to simpler shapes, even on a desktop under load.
## Goal shots and the team line-up must always get the detailed models back.
func _player_detail() -> void:
	var scene := _game.stage
	var squad := scene.squad
	scene.lineup(0.0)
	var helmet := squad.heads[0].mesh as ArrayMesh
	var boot := squad._legs[0].mesh
	var normal := scene.pixel_scale
	scene.pixel_scale = 0.83
	scene.play(_game.session, _game.motion, 0.0)
	var small := squad.heads[0].mesh as ArrayMesh
	_check(small != helmet and squad._legs[0].mesh != boot, "simpler field models after scaling down")
	_check(small.surface_get_array_index_len(0) < helmet.surface_get_array_index_len(0) / 2.0, "lighter helmet")
	_check(small.get_aabb().size.distance_to(helmet.get_aabb().size) < 0.08, "helmet keeps its size")
	scene.play(_game.session, _game.motion, 0.01)
	_check(squad.heads[0].mesh == small, "the same model lasts between frames")
	squad.victory(0, 0.45, false, 0.0)
	_check(squad.heads[0].mesh == helmet and squad._legs[0].mesh == boot, "close-up restores all details")
	scene.play(_game.session, _game.motion, 0.0)
	scene.lineup(0.0)
	_check(squad.heads[0].mesh == helmet, "line-up restores the original face")
	scene.pixel_scale = normal
	scene.play(_game.session, _game.motion, 0.0)


func _keyboard() -> void:
	_game.choose("together")
	await _frames()
	_check(_game.page == "friends" and _game.menu.primary == "connect", "friends need a shared club")
	_app._on_back()
	await _frames()
	_check(_game.page == "welcome", "phone back closes only the invite")
	_key(KEY_ENTER, true)
	_key(KEY_ENTER, false)
	await _frames()
	_check(_game.page == "play" and not _game.session.online, "Enter starts a solo game")
	_player_detail()
	_key(KEY_RIGHT, true)
	_check(_game.pad.direction() == Vector2.RIGHT, "move with arrow")
	_key(KEY_SPACE, true)
	_key(KEY_SPACE, false)
	_check(_game.pad.take() == KickoffSession.SHOOT and _game.pad.take() == 0, "single action per key press")
	_key(KEY_ESCAPE, true)
	_key(KEY_ESCAPE, false)
	var paused := _game.session.sim.tick
	await _frames(5)
	_check(_game.page == "pause" and paused == _game.session.sim.tick, "Esc freezes solo time")
	_check(_game.pad.direction() == Vector2.ZERO, "no sticky directions")
	_game.choose("help")
	_app._on_back()
	_check(_game.page == "pause", "back out of help")
	_app._on_back()
	_check(_game.page == "play", "continue")
	_controller(JOY_BUTTON_DPAD_UP, true)
	_check(_game.pad.direction() == Vector2.UP, "gamepad move")
	_controller(JOY_BUTTON_DPAD_UP, false)
	_controller(JOY_BUTTON_X, true)
	_controller(JOY_BUTTON_X, false)
	_check(_game.pad.take() == KickoffSession.PASS, "gamepad pass")
	var sim := _game.session.sim
	sim.phase = "play"
	sim.owner = 0
	_check(_game.hud._caption() == ["Pass", "Shoot"], "with the ball")
	sim.owner = 1
	_check(_game.hud._caption() == ["Call", "Dash"], "a teammate has the ball")
	sim.owner = 4
	_check(_game.hud._caption() == ["Dash", "Tackle"], "defending")
	_game.session.sim.phase = "over"
	await _frames()
	_check(_game.page == "over", "results")
	_game.choose("start")
	await _frames()
	_check(_game.page == "play" and _game.session.round_id == 2, "rematch")
	_check(_game.session.sim.score[0] == 0 and _game.session.sim.score[1] == 0, "clear scoreboard")


func _touch_controls() -> void:
	var safe := Layout.insets
	Layout.force(true)
	Layout.insets = Vector4(0, 27, 0, 15)
	_game.set_anchors_preset(Control.PRESET_TOP_LEFT)
	_game.size = Vector2(390, 780)
	_game._fit()
	await _frames()
	_tap("solo")
	await _frames(4)
	_check(_game.page == "play", "one tap starts")
	var pad := _game.pad
	for size: Vector2 in [Vector2(390, 780), Vector2(320, 568), Vector2(568, 320), Vector2(812, 375)]:
		var tall := size.y > size.x
		Layout.insets = Vector4(0, 27, 0, 15) if tall else Vector4(20, 0, 20, 9)
		_game.size = size
		_game._fit()
		await _frames(3)
		_check(_game.stage.upright == tall, "rotate " + str(size))
		_check(pad.areas.has("shoot") and pad.areas.has("pass"), "touch actions " + str(size))
		if not pad.areas.has("shoot"):
			break
		var hud := _game.hud
		for what: String in ["pass", "shoot", "pause", "sound"]:
			_check(hud.inset.grow(0.5).encloses(pad.areas[what]), "touch " + what + " stays on screen " + str(size))
		_check(not pad.areas.pass.intersects(pad.areas.shoot), "separate actions")
		var stick := pad.stick_at * hud.u
		var end := stick + Vector2.UP * (pad.reach * hud.u * 0.81)
		_finger(0, stick, true)
		var drag := InputEventScreenDrag.new()
		drag.index = 0
		drag.position = end
		get_viewport().push_input(drag, true)
		_check(pad.direction().y < -0.97, "first finger steers")
		_tap("shoot", 1)
		_check(pad.owner == 0 and pad.take() == KickoffSession.SHOOT, "second finger shoots while running")
		_tap("pass", 1)
		_check(pad.owner == 0 and pad.take() == KickoffSession.PASS, "second finger passes while running")
		_finger(0, end, false)
		_check(pad.direction() == Vector2.ZERO and pad.owner == KickoffPad.NONE, "release")
		_game.stage.align_view(false)
		_check(_game.stage.world_move(Vector2.UP if tall else Vector2.RIGHT) == Vector2.RIGHT, "attack from blue")
		_game.stage.align_view(true)
		_check(_game.stage.world_move(Vector2.UP if tall else Vector2.RIGHT) == Vector2.LEFT, "attack from red")
		_game.stage.align_view(false)
		var world := Vector2(3.0, 1.5)
		_check(_game.stage.field(_game.stage.screen(world)).distance_to(world) < 0.005, "tap maps to grass")
	Layout.insets = safe


func _finger(id: int, p: Vector2, down: bool) -> void:
	var ev := InputEventScreenTouch.new()
	ev.index = id
	ev.pressed = down
	ev.position = p
	get_viewport().push_input(ev, true)


func _tap(which: String, id := 0) -> void:
	if not _game.pad.areas.has(which):
		_check(false, "missing " + which)
		return
	var center: Vector2 = _game.pad.areas[which].get_center() * _game.hud.u
	_finger(id, center, true)
	_finger(id, center, false)


func _click(point: Vector2) -> void:
	for down: bool in [true, false]:
		var event := InputEventMouseButton.new()
		event.button_index = MOUSE_BUTTON_LEFT
		event.pressed = down
		event.button_mask = MOUSE_BUTTON_MASK_LEFT if down else 0
		event.position = point
		event.global_position = point
		get_viewport().push_input(event, true)


func _key(code: int, down: bool) -> void:
	var key := InputEventKey.new()
	key.keycode = code
	key.physical_keycode = code
	key.pressed = down
	get_viewport().push_input(key, true)


func _controller(button: int, down: bool) -> void:
	var event := InputEventJoypadButton.new()
	event.button_index = button
	event.pressed = down
	get_viewport().push_input(event, true)


func _frames(n := 3) -> void:
	for i in n:
		await get_tree().process_frame


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
