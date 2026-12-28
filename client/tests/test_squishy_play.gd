# SPDX-License-Identifier: Apache-2.0
extends Node
## Shared mobile, mouse and keyboard paths. Play never grants or consumes a pack.
const T := preload("res://app/shop/squishies/squishy_tricks.gd")
const MID := Vector2(0.5, 0.5)
var stage: SquishyStage
var _checks := 0
var _failed := 0


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)


func _ready() -> void:
	stage = SquishyStage.new()
	add_child(stage)
	stage.size = Vector2.ONE * 320
	var prompts := {}
	for id in Squishies.COUNT:
		stage.display(id)
		var game := stage.game
		_check(not prompts.has(game.hint()), "individual cue %d" % id)
		prompts[game.hint()] = true
		_check(not stage.is_processing(), "idle at first %d" % id)
		_perform(id)
		_check(game.playing(), "gesture %d starts its trick" % id)
		_check(game.targets.size() == SquishyGame.COUNT[id], "target count %d" % id)
		_step(36)
		_check(stage.toy.scale.is_finite() and stage.toy.scale.y > 0.4, "valid foam %d" % id)
		for j in game.goal():
			var i := 0 if id == T.BISCUIT else j
			var t := game.targets[i]
			if t.done:
				continue
			_check(Rect2(0.06, 0.06, 0.88, 0.88).has_point(t.point), "reachable %d/%d" % [id,i])
			_touch(3, t.point, true)
			if id in SquishyGame.RETURN:
				_drag(3, game.drop_point(i))
			_touch(3, t.point, false)
			_check(t.done or (id == T.BISCUIT and game.progress == j + 1), "interact %d/%d" % [id,i])
			_step(22 if id == T.BISCUIT else 2)
		_check(game.finish > 0 and game.progress == game.goal(), "finish %d" % id)
		_step(126)
		_check(not stage.is_processing() and not game.active() and not game.playing(), "settle %d" % id)
		_check(stage.toy.scale.is_equal_approx(Vector3.ONE), "reset %d" % id)
		var model := SquishyModel.miniature(id)
		_check(model.instance_count == stage.toy._pieces.size(), "same model on desk %d" % id)
		var slow := SquishyGame.new(id, true)
		slow.down(MID)
		for j in 24:
			slow.step(0.05)
		_check(slow.playing() and slow.sparks.is_empty() and slow.trail.is_empty(), "quiet hold %d" % id)
		slow.up(MID)
		for j in slow.goal():
			slow.next()
		_check(slow.finish > 0 and slow.sparks.is_empty(), "keyboard access %d" % id)
	_touches()
	stage.queue_free()
	await get_tree().process_frame
	print("test_squishy_play: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed > 0 else 0)


func _step(n: int) -> void:
	for i in n:
		if stage.is_processing():
			stage._process(1.0 / 30.0)


func _perform(id: int) -> void:
	var at := MID
	if T.MOVES[id] == T.Gesture.SPIN:
		at = Vector2(0.76, 0.5)
	_touch(3, at, true)
	match T.MOVES[id]:
		T.Gesture.RUB:
			_drag(3, Vector2(0.73, 0.5))
			at = Vector2(0.28, 0.5)
		T.Gesture.HOLD:
			_step(21)
		T.Gesture.LIFT:
			at = Vector2(0.5, 0.28)
		T.Gesture.PRESS:
			at = Vector2(0.5, 0.71)
		T.Gesture.SPIN:
			for i in 8:
				at = MID + Vector2.RIGHT.rotated(i * PI / 6.0) * 0.26
				_drag(3, at)
		T.Gesture.STROKE:
			at = Vector2(0.732, 0.27)
		T.Gesture.FLING:
			at = Vector2(0.17, 0.5)
	_drag(3, at)
	_touch(3, at, false)


func _touch(index: int, unit: Vector2, down: bool) -> void:
	var e := InputEventScreenTouch.new()
	e.index = index
	e.position = unit * stage.size
	e.pressed = down
	stage._gui_input(e)


func _drag(index: int, unit: Vector2) -> void:
	var e := InputEventScreenDrag.new()
	e.index = index
	e.position = unit * stage.size
	stage._gui_input(e)


func _touches() -> void:
	stage.display(T.MOCHI)
	_touch(4, MID, true)
	_drag(4, Vector2(0.5, 0.19))
	_step(8)
	_check(stage.toy.scale.y > 1.08, "stretch up")
	_touch(9, Vector2(0.5, 0.88), true)
	_drag(9, Vector2(0.5, 0.55))
	_step(8)
	_check(stage.toy.scale.y < 0.82, "squeeze with two fingers")
	_touch(9, Vector2(0.5, 0.55), false)
	_touch(4, MID, false)
	_step(87)
	_check(not stage.is_processing(), "two fingers finish cleanly")
	_touch(0, MID, true)
	_drag(0, Vector2(0.83,0.52))
	_drag(0, Vector2(0.2,0.43))
	_step(24)
	_check(stage.game.playing(), "second gesture starts")
	_touch(0, Vector2(0.2,0.43), false)
	_touch(0, Vector2(0.065,0.5), true)
	_drag(0, Vector2(0.93,0.5))
	_touch(0, Vector2(0.93,0.5), false)
	_check(stage.game.progress >= 2, "fast swipe through hearts")
	stage.display(T.BOBA)
	_check(not stage.game.active() and stage._fingers.is_empty(), "switching clears input and glitter")
	var e := InputEventMouseButton.new()
	e.position = MID * stage.size
	e.pressed = true
	e.button_index = MOUSE_BUTTON_LEFT
	stage._gui_input(e)
	_step(25)
	_check(stage.game.playing(), "hold with mouse")
	e.pressed = false
	stage._gui_input(e)
	_step(501)
	_check(not stage.is_processing() and not stage.game.active(), "abandons a game without spinning forever")
	stage._gui_input(InputEventScreenTouch.new())
	_touch(5, MID, true)
	_step(26)
	stage.hide()
	_check(not stage.game.active() and not stage.is_processing() and stage._fingers.is_empty(), "no effects under the next wrapper")
	stage.show()
	for i in 500:
		stage.game.burst(MID, 5)
	_check(stage.game.sparks.size() <= SquishyGame.MAX_SPARKS, "bounded glitter")
