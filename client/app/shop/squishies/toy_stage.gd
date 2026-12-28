# SPDX-License-Identifier: Apache-2.0
class_name SquishyStage
extends Control
## A transparent 3D render between two vector layers. No work while settled.
signal hint_changed(cue: String)

const T := preload("res://app/shop/squishies/squishy_tricks.gd")
const EDGE := 480
var vp: SubViewport
var toy: SquishyModel
var game: SquishyGame
var _fx := SquishyEffects.new()
var _front := Control.new()
var _origin := 0.0
var _turn := 0.0
var _squeeze := 0.0
var _speed := 0.0
var _pop := 0.0
var _held_time := 0.0
var _slow := false
var _clock := 0.0
var _cue := ""
var _fingers := {}
var _primary := -1
var _span := 0.0
var _pinch := 0.0
var _look := Vector2.ZERO
var _space := 0.0
var _last_face := -1.0


func _ready() -> void:
	mouse_filter = MOUSE_FILTER_STOP
	mouse_default_cursor_shape = CURSOR_POINTING_HAND
	focus_mode = FOCUS_ALL
	clip_contents = true
	_slow = Layout.less_motion.call()
	vp = SubViewport.new()
	vp.size = Vector2i(EDGE, EDGE)
	vp.transparent_bg = true
	vp.own_world_3d = true
	vp.msaa_3d = Viewport.MSAA_4X if RenderingServer.get_current_rendering_method() != "gl_compatibility" else Viewport.MSAA_DISABLED
	vp.render_target_update_mode = SubViewport.UPDATE_DISABLED
	add_child(vp)
	var camera := Camera3D.new()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 3.66
	camera.position.z = 5.0
	camera.environment = Environment.new()
	camera.environment.background_mode = Environment.BG_COLOR
	camera.environment.background_color = Color.TRANSPARENT
	vp.add_child(camera)
	var art := TextureRect.new()
	art.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	art.texture = vp.get_texture()
	for layer: Control in [art, _front]:
		layer.mouse_filter = MOUSE_FILTER_IGNORE
		add_child(layer)
		layer.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_front.draw.connect(_fx.front.bind(_front))
	set_process(false)


func display(id: int, celebrate := false) -> void:
	if toy != null:
		toy.free()
	toy = SquishyModel.new()
	toy.build(id)
	vp.add_child(toy)
	_reset(id)
	if celebrate and not _slow:
		_pop = 0.67
		_speed = 3.1
		set_process(true)


func _reset(id: int) -> void:
	_fingers.clear()
	_primary = -1
	_pinch = 0
	_turn = 0
	_squeeze = 0
	_speed = 0
	_pop = 0
	_held_time = 0
	_space = 0
	_clock = 0
	_look = Vector2.ZERO
	_last_face = -1
	_slow = Layout.less_motion.call()
	game = SquishyGame.new(id, _slow)
	_fx.prepare(game)
	_set_hint()
	set_process(false)
	_draw_pose()
	_redraw()


func _set_hint() -> void:
	var cue := game.hint()
	if _cue == cue:
		return
	_cue = cue
	hint_changed.emit(cue)


func _redraw() -> void:
	queue_redraw()
	_front.queue_redraw()


func _draw() -> void:
	_fx.back(self)
	if game != null and has_focus() and not game.pressed and not game.playing():
		draw_arc(size * 0.5, size.x * 0.491, 0, TAU, 96, Color("#995cd6"), 2, true)


func _draw_pose() -> void:
	var k := _squeeze
	var rise := sin(_pop / 0.67 * PI) * _pop * 0.45
	var roll := sin(_pop * 11) * _pop * 0.21
	var lean := 0.0
	var shift := 0.0
	var zoom := 1.0 - _space * 0.223
	var joy := 0.0
	var pulse := sin(game.pulse * PI)
	var flick := sin(game.flash * PI)
	var flash := maxf(pulse, flick)
	var kind := game.id
	if not _slow:
		if game.finish > 0:
			joy = sin(PI * minf(1.0, game.finish / 1.34))
			rise += 0.133 * joy * absf(sin(_clock * 7))
			roll += 0.123 * joy * sin(_clock * 7)
		if game.pressed and not game.playing():
			var d := game.finger - game.start
			lean = clampf(d.y, -0.16, 0.16)
			roll -= clampf(d.x * 0.64, -0.19, 0.19)
		if game.playing():
			# Different materials and weights. The spring still controls the base.
			match kind:
				T.MOCHI, T.DAISY, T.COCOA, T.NORI:
					zoom += (0.112 if kind == T.MOCHI else 0.064) * flash
					roll += 0.141 * flash * sin(_clock * 9)
				T.BOBA, T.SPLASH, T.LEMON:
					k -= 0.096 * flash
					roll += flick * game.hop.x * 0.42
				T.HONEY, T.MERLIN, T.CLOUD:
					rise += pulse * 0.285 + 0.073 * _space * sin(game.age * 3.1)
					roll += flick * game.hop.x * 0.3
				T.CARROT, T.SPROUT, T.BERRY:
					rise += (0.43 if kind == T.SPROUT else 0.28) * flash
					shift += game.hop.x * flick * (1.36 if kind == T.SPROUT else 0.57)
					k -= 0.11 * flash
					if kind == T.BERRY:
						k += 0.245 * pow(sin(PI * minf(1.0, game.age / 0.32)), 2.0)
				T.PLUM, T.BISCUIT, T.MINT:
					shift += game.facing * (0.54 if kind == T.PLUM else 0.28) * pulse + game.hop.x * flick
					roll -= shift * 0.5
				T.LUNA, T.SUNNY:
					rise += 0.26 * flash * (-1 if kind == T.LUNA else 1)
					lean += 0.113 * flash
				T.RIPPLE, T.MAPLE, T.MELON:
					roll -= game.facing * TAU * smoothstep(0.0, 1.0, game.pulse)
					roll += game.hop.x * flick
				T.PINA, T.TWINKLE, T.CORAL:
					roll += 0.21 * flash * sin(_clock * (17 if kind == T.PINA else 8))
					rise += 0.15 * flick
	# Incompressible foam widens as its height drops. Slightly recede on
	# extreme pulls so ears and feet stay inside the display.
	k = clampf(k, -0.214, 0.37)
	var height := 1.0 - k
	var wide := 1.0 / sqrt(height)
	zoom = minf(zoom, 1.22 / maxf(height, wide))
	var at := Vector3(shift, minf(0.33, rise - maxf(-0.045, k) * 1.19 * zoom), 0.0)
	var angles := Vector3(lean, _turn + _pop * 0.64, roll)
	var foam := Vector3(wide, height, wide) * zoom
	var blink := clampf(k * 2.82 - 0.08, 0, 0.9)
	var sparkle := 0.0
	var wag := 0.0
	if not _slow:
		blink = maxf(blink, maxf(0, (flash - 0.76) * 3.4))
		wag = maxf(flash, maxf(game.charge, absf(k) * 2))
		if kind in [T.MOCHI, T.MERLIN, T.TWINKLE, T.LUNA, T.CLOUD]:
			sparkle = maxf(wag, minf(1, _space + joy))
	# While the player follows a falling prop only the 2D canvas needs
	# refreshing. Do not redraw an unchanged model for every particle.
	var face_changed := _last_face != 0 or blink > 0 or wag > 0 or sparkle > 0 or not _look.is_zero_approx()
	if not face_changed and toy.position.is_equal_approx(at) and toy.rotation.is_equal_approx(angles) and toy.scale.is_equal_approx(foam):
		return
	toy.position = at
	toy.rotation = angles
	toy.scale = foam
	if face_changed:
		toy.react(1.0 - blink, _look, wag, sparkle, _clock)
		_last_face = maxf(maxf(blink, wag), maxf(sparkle, _look.length()))
	vp.render_target_update_mode = SubViewport.UPDATE_ONCE


func squeeze() -> void:
	if toy == null:
		return
	if _slow:
		_squeeze = 0.085
	else:
		_speed = 4.6
	_held_time = 0.16
	set_process(true)


func _down(at: Vector2) -> void:
	_origin = _turn
	game.down(at)
	if not game.playing():
		squeeze()
	set_process(true)


func _drag(at: Vector2) -> void:
	if not game.pressed:
		return
	game.drag(at)
	if not game.playing():
		_turn = wrapf(_origin + (at.x - game.start.x) * TAU, -PI, PI)
	set_process(true)


func _up(at: Vector2) -> void:
	if game.pressed:
		game.up(at)
		set_process(true)
	_pinch = 0
	_primary = -1


func _finger(index: int, at: Vector2, on: bool) -> void:
	if on:
		if _fingers.is_empty():
			_primary = index
			_down(at)
		_fingers[index] = at
		if _fingers.size() == 2:
			_span = at.distance_to(_fingers[_primary])
	elif _fingers.has(index):
		_fingers.erase(index)
		_pinch = 0
		if index == _primary:
			_up(at)
			_fingers.clear()


func _has_point(point: Vector2) -> bool:
	# Allow a sweep to start just beyond a bubble at the edge of the disk.
	var extra := clampf(size.x * 0.15, 0, 46) if game != null and game.playing() else 0.0
	return Rect2(-extra, 0, size.x + 2 * extra, size.y).has_point(point)


func _gui_input(event: InputEvent) -> void:
	if game == null or size.x < 1 or size.y < 1:
		return
	if event is InputEventScreenTouch:
		if event.canceled:
			_reset(game.id)
		else:
			_finger(event.index, event.position / size, event.pressed)
		accept_event()
	elif event is InputEventScreenDrag and _fingers.has(event.index):
		_fingers[event.index] = event.position / size
		if _fingers.size() >= 2:
			var values := _fingers.values()
			_pinch = clampf(_span - (values[0] as Vector2).distance_to(values[1]), -0.25, 0.32)
		elif event.index == _primary:
			_drag(event.position / size)
		accept_event()
	elif event is InputEventMouse and (not _fingers.is_empty() or event.device == InputEvent.DEVICE_ID_EMULATION):
		# The real touch already did this. Never treat a simulated mouse-up as a second squeeze.
		accept_event()
	elif event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		if event.canceled:
			_reset(game.id)
		elif event.pressed:
			_down(event.position / size)
		else:
			_up(event.position / size)
		accept_event()
	elif event is InputEventMouseMotion and game.pressed:
		_drag(event.position / size)
		accept_event()
	elif event.is_action_pressed("ui_accept"):
		game.next()
		squeeze()
		accept_event()


func _notification(what: int) -> void:
	if what == NOTIFICATION_FOCUS_ENTER or what == NOTIFICATION_FOCUS_EXIT:
		queue_redraw()
	if (what == NOTIFICATION_APPLICATION_FOCUS_OUT and game != null and game.pressed) \
			or (what == NOTIFICATION_VISIBILITY_CHANGED and not is_visible_in_tree()):
		if game != null and is_instance_valid(toy) and is_inside_tree():
			_reset(game.id)


func _process(delta: float) -> void:
	if toy == null or game == null:
		set_process(false)
		return
	var dt := minf(delta, 0.084)
	_clock += dt
	game.step(dt)
	_set_hint()
	var play := game.playing()
	if play:
		_turn = move_toward(_turn, 0, dt * 12) if not _slow else 0.0
	var in_play := 1.0 if play else 0.0
	_space = move_toward(_space, in_play, dt * 4.35) if not _slow else in_play
	var glance := Vector2.ZERO
	if game.pressed:
		glance = ((game.finger - SquishyGame.MID) * 2.0).limit_length()
	elif game.flash > 0:
		glance = game.hop * 2.0 * game.flash
	_look = _look.move_toward(glance, dt * 6.0)
	var goal := 0.0
	if game.pressed and not play:
		var travel := game.finger - game.start
		goal = clampf(0.245 + 1.86 * travel.y - 0.39 * absf(travel.x), -0.19, 0.345)
		if absf(_pinch) > 0.02:
			goal = _pinch
	elif _held_time > 0:
		goal = 0.294
	if _slow:
		goal = clampf(goal, -0.05, 0.083)
	var left := dt
	while left > 0.00001:
		var step := minf(left, 1.0 / 120.0)
		left -= step
		_pop = maxf(0.0, _pop - step)
		_held_time = maxf(0.0, _held_time - step)
		_speed += (296.0 * (goal - _squeeze) - (35.0 if _slow or goal != 0 else 15.0) * _speed) * step
		_squeeze = clampf(_squeeze + _speed * step, -0.204, 0.358)
	# Sleep even after a two-finger gesture, a cancelled round or a long fling.
	var settled := absf(_speed) < 0.003 and absf(goal - _squeeze) < 0.001
	if settled:
		_squeeze = goal
		_speed = 0
	if settled and _space == 0 and _pop == 0 and _held_time == 0 and not game.active() and _look.is_zero_approx():
		set_process(false)
	_draw_pose()
	_redraw()
