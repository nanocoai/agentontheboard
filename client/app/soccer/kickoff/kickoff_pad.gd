# SPDX-License-Identifier: Apache-2.0
class_name KickoffPad
extends RefCounted
## One pointer owns the stick until it lifts, even when it travels across the action buttons.
## A second finger can always play the ball. A tap never turns into a second tap via the mouse
## copy that mobile platforms send, and buttons stay queued between two simulation ticks.

const NONE := -10
const MOUSE := -1
const KEYS := [KEY_W, KEY_A, KEY_S, KEY_D, KEY_UP, KEY_LEFT, KEY_DOWN, KEY_RIGHT]
const PASS_KEYS := [KEY_Z, KEY_J, KEY_SHIFT]
const SHOT_KEYS := [KEY_X, KEY_K, KEY_SPACE]

var running := false
var areas := {} # screen-space rectangles in the HUD's logical points
var stick_at := Vector2.ZERO
var reach := 52.0
var stick := Vector2.ZERO
var owner := NONE
var point := false
var target := Vector2.ZERO
var pressed := ""
var hover := ""
var focus := ""
var flash_time := Vector2.ZERO
var _button_owner := NONE
var _queued := 0
var _held := {}
var _center := Vector2.ZERO
var _axes := Vector2.ZERO
var _down_at := 0
var _tapped := false
var _destination := Vector2.ZERO
var _pending := false


func reset() -> void:
	stick = Vector2.ZERO
	owner = NONE
	point = false
	pressed = ""
	hover = ""
	focus = ""
	_button_owner = NONE
	_queued = 0
	_held.clear()
	_axes = Vector2.ZERO
	_tapped = false
	_pending = false
	flash_time = Vector2.ZERO


func take() -> int:
	var bits := _queued
	_queued = 0
	return bits


func _action(pass_ball: bool) -> void:
	if not running:
		return
	if pass_ball:
		_queued |= KickoffSession.PASS
		flash_time.x = 0.125
	else:
		_queued |= KickoffSession.SHOOT
		flash_time.y = 0.125


func held(k: int, alt: int) -> float:
	return 1.0 if _held.has(k) or _held.has(alt) else 0.0


func direction() -> Vector2:
	if owner != NONE or _tapped:
		return stick
	var movement := Vector2(held(KEY_RIGHT, KEY_D) - held(KEY_LEFT, KEY_A), held(KEY_DOWN, KEY_S) - held(KEY_UP, KEY_W))
	if movement.is_zero_approx():
		return _axes
	return movement.normalized()


func update(dt: float, stage: KickoffStage, pos: Vector2, factor: float) -> void:
	flash_time = (flash_time - Vector2.ONE * dt).maxf(0.0)
	if point or _tapped:
		if _pending:
			_destination = stage.field(target * factor).clamp(Vector2(-20.58, -12.58), Vector2(20.58, 12.58))
			_pending = false
		var delta := _destination - pos
		stick = Vector2(delta.dot(stage.right), delta.dot(stage.down)).limit_length(1.0)
		if stick.length() < 0.18 or not _held.is_empty() or not _axes.is_zero_approx():
			_tapped = false
			stick = Vector2.ZERO


func hit(at: Vector2) -> String:
	for name: String in areas:
		var r: Rect2 = areas[name]
		if name in ["pass", "shoot"] and r.size.x == r.size.y:
			if at.distance_to(r.get_center()) <= r.size.x * 0.5 + 6.0:
				return name
		elif r.has_point(at):
			return name
	return ""


func pointer(id: int, at: Vector2, down: bool, cancelled := false) -> String:
	if not down:
		if id == owner:
			_tapped = point and not cancelled and Time.get_ticks_msec() - _down_at < 260
			owner = NONE
			point = false
			stick = Vector2.ZERO
		if id == _button_owner:
			_button_owner = NONE
			var wanted := pressed
			pressed = ""
			if not cancelled and wanted == hit(at):
				return wanted
		return ""
	focus = ""
	var name := hit(at)
	if name in ["pass", "shoot"]:
		_action(name == "pass")
	elif not name.is_empty() and _button_owner == NONE:
		pressed = name
		_button_owner = id
	elif running and name.is_empty() and owner == NONE:
		owner = id
		_down_at = Time.get_ticks_msec()
		_tapped = false
		point = at.distance_to(stick_at) > reach * 1.61
		_center = stick_at
		drag(id, at)
	return ""


func drag(id: int, at: Vector2) -> void:
	if id == MOUSE:
		hover = hit(at)
	if id == owner:
		if point:
			target = at
			_pending = true
		else:
			var distance := (at - _center) / reach
			stick = distance.normalized() * clampf((distance.length() - 0.10) / 0.67, 0.0, 1.0)


func cycle(backwards: bool) -> void:
	var keys := areas.keys()
	if keys.is_empty():
		return
	var i := keys.find(focus)
	focus = keys[posmod(i + (-1 if backwards else 1), keys.size()) if i >= 0 else (keys.size() - 1 if backwards else 0)]


func key(code: int, down: bool, backwards := false) -> String:
	if code in KEYS and not down:
		_held.erase(code)
	if not down:
		return ""
	if code == KEY_ESCAPE:
		return "back"
	if code == KEY_TAB:
		cycle(backwards)
		return ""
	if not focus.is_empty() and areas.has(focus) and code in [KEY_ENTER, KEY_KP_ENTER, KEY_SPACE]:
		if focus in ["pass", "shoot"]:
			_action(focus == "pass")
			return ""
		return focus
	if running:
		if code in KEYS:
			_held[code] = true
			focus = ""
		elif code in PASS_KEYS:
			_action(true)
		elif code in SHOT_KEYS:
			_action(false)
		elif code == KEY_P:
			return "pause"
	elif code in [KEY_ENTER, KEY_KP_ENTER, KEY_SPACE]:
		return "primary"
	return ""


func controller(event: InputEvent) -> String:
	if event is InputEventJoypadMotion:
		var axis := event as InputEventJoypadMotion
		if axis.axis not in [JOY_AXIS_LEFT_X, JOY_AXIS_LEFT_Y]:
			return ""
		if running:
			var v := Vector2(Input.get_joy_axis(axis.device, JOY_AXIS_LEFT_X), Input.get_joy_axis(axis.device, JOY_AXIS_LEFT_Y))
			_axes = v.normalized() * clampf((v.length() - 0.18) / 0.7, 0.0, 1.0)
		return ""
	var action := event as InputEventJoypadButton
	if action == null:
		return ""
	var keys := {JOY_BUTTON_DPAD_LEFT: KEY_LEFT, JOY_BUTTON_DPAD_RIGHT: KEY_RIGHT, JOY_BUTTON_DPAD_UP: KEY_UP, JOY_BUTTON_DPAD_DOWN: KEY_DOWN}
	if action.button_index in keys:
		if running:
			return key(keys[action.button_index], action.pressed)
		if action.pressed:
			cycle(action.button_index in [JOY_BUTTON_DPAD_UP, JOY_BUTTON_DPAD_LEFT])
	elif action.pressed:
		match action.button_index:
			JOY_BUTTON_A:
				return key(KEY_X if running else KEY_ENTER, true)
			JOY_BUTTON_X:
				return key(KEY_Z, true)
			JOY_BUTTON_B, JOY_BUTTON_START:
				return "back"
	return ""
