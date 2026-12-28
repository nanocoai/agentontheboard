# SPDX-License-Identifier: Apache-2.0
class_name SquishyGame
extends RefCounted
## Input and toy physics use a unit square. Nothing here reads or writes the
## wallet. Each round lives only until the player changes toys or leaves.
const T := preload("res://app/shop/squishies/squishy_tricks.gd")
const MID := Vector2(0.5, 0.5)
const MARGIN := Vector2(0.085, 0.085)
const MAX_SPARKS := 56
const MAX_TRAIL := 36
const COUNT := [6, 5, 3, 3, 5, 4, 1, 6, 4, 3, 3, 5, 5, 5, 6, 5, 3, 4, 4, 5, 3, 3, 3, 4]
const CAT := [Vector2(0.17, 0.48), Vector2(0.18, 0.12), Vector2(0.38, 0.25),
	Vector2(0.62, 0.25), Vector2(0.82, 0.12), Vector2(0.83, 0.48)]
const RETURN := [T.HONEY, T.CARROT, T.BISCUIT, T.COCOA, T.MINT]
const SLICE := [T.PINA, T.MELON]
const TRANSFORM := [T.HONEY, T.LUNA, T.TWINKLE, T.DAISY, T.MERLIN, T.BERRY, T.NORI]

class Target:
	var point: Vector2
	var start: Vector2
	var home: Vector2
	var age := 0.0
	var done := false
	var since := 0.0
	var tilt := 0.0
	var cut := 0.0
	var scale := 1.0


class Spark:
	var point: Vector2
	var v: Vector2
	var tint: Color
	var size: float
	var life: float
	var span: float
	var spin: float
	var ring: bool


var id := 0
var slow := false
var pressed := false
var finger := MID
var start := MID
var charge := 0.0
var trail := PackedVector2Array()
var sparks: Array[Spark] = []
var targets: Array[Target] = []
var grabbed := -1
var progress := 0
var age := 0.0
var rest := 0.0
var finish := 0.0
var pulse := 0.0
var flash := 0.0
var hop := Vector2.ZERO
var facing := 1.0
var _press_time := 0.0
var _strokes := 0.0
var _circle := 0.0
var _right := 0.0
var _left := 0.0
var _path := 0.0
var _trail_time := 0.0
var _sound_in := 0.0
var _rand := RandomNumberGenerator.new()
var _round_start := MID
var _drag_start := MID
var _was_playing := false


func _init(which := 0, low_motion := false) -> void:
	id = which
	slow = low_motion
	# The toy never draws from the game's pack or world random stream.
	_rand.seed = 718 + id


func playing() -> bool:
	return not targets.is_empty()


func active() -> bool:
	return pressed or playing() or not sparks.is_empty() or not trail.is_empty() or pulse > 0 or flash > 0


func goal() -> int:
	return 3 if id == T.BISCUIT else targets.size()


func hint() -> String:
	if finish > 0:
		return Hebrew.pick("You did it!  ✨", "הצלחת!  ✨")
	if playing():
		if id == T.BISCUIT and progress == 2:
			return Hebrew.pick("One more catch!", "עוד תפיסה אחת!")
		return T.hint(id, true)
	return T.hint(id)


func down(at: Vector2) -> void:
	if pressed:
		return
	start = at
	finger = start
	pressed = true
	_was_playing = playing()
	_press_time = 0.0
	charge = 0.0
	_strokes = 0
	_circle = 0
	_path = 0
	_right = 0
	_left = 0
	rest = 0
	if finish > 0.0:
		return
	if playing():
		_touch(at, at, true)
	else:
		_trail(at)
		burst(at, 4, 0.42)
		if not slow:
			Sfx.play("bounce", 0.81 + 0.034 * (id % 9), -14)


func drag(at: Vector2) -> void:
	if not pressed or finish > 0.0:
		return
	rest = 0.0
	var step := at - finger
	if step.length_squared() < 0.000006:
		return
	var prev := finger
	finger = at
	if not slow:
		_trail(at)
	if playing():
		if _was_playing or at.distance_to(_round_start) > 0.09:
			_touch(prev, at, false)
		return
	if _was_playing:
		return
	_path += step.length()
	if (prev - MID).length() > 0.09 and (at - MID).length() > 0.09:
		_circle += (prev - MID).angle_to(at - MID)
	_right += maxf(0, step.x)
	_left += maxf(0, -step.x)
	_strokes = maxf(_strokes, minf(_left, _right))
	_power()


func up(at: Vector2) -> void:
	if not pressed:
		return
	drag(at)
	if grabbed >= 0:
		var t := targets[grabbed]
		if at.distance_to(_drag_start) < 0.054 or _close_enough(grabbed, at):
			_catch(grabbed)
		else:
			# An unfinished drag springs back to a place the finger can reach.
			t.start = t.point
			t.age = 0.05
		grabbed = -1
	if not _was_playing and not playing() and charge >= 0.97:
		launch()
	pressed = false
	charge = 0.0
	rest = 0


func _power() -> void:
	if _was_playing or playing():
		return
	# A steady hold is a one-finger alternative even for spinning and rubbing.
	var power := _press_time / 1.15
	var distance := finger - start
	match T.MOVES[id]:
		T.Gesture.RUB:
			power = maxf(power, _strokes / 0.19)
		T.Gesture.HOLD:
			power = _press_time / 0.63
		T.Gesture.LIFT:
			power = maxf(power, -distance.y / 0.19)
		T.Gesture.PRESS:
			power = maxf(power, distance.y / 0.18)
		T.Gesture.SPIN:
			power = maxf(power, maxf(absf(_circle) / 3.44, absf(distance.x) / 0.43))
		T.Gesture.STROKE:
			power = maxf(power, _path / 0.28)
		T.Gesture.FLING:
			power = maxf(power, absf(distance.x) / 0.225)
	charge = clampf(power, 0, 1)
	if charge >= 1:
		launch()


func launch() -> void:
	if playing():
		return
	_round_start = finger
	facing = -1.0 if finger.x < start.x else 1.0
	age = 0
	rest = 0
	finish = 0
	progress = 0
	charge = 0
	pulse = 1
	var n: int = COUNT[id]
	for i in n:
		var t := Target.new()
		t.home = _home(i, n)
		t.start = _source(i)
		t.point = t.home if slow else t.start
		t.age = 1.0 if slow else -0.058 * i
		t.scale = 1.0 if slow else 0.0
		targets.append(t)
	burst(_source(0), 16 if id == T.MOCHI else 9)
	T.sound(id)


func _home(i: int, n: int) -> Vector2:
	var s := i / float(maxi(1, n - 1))
	match id:
		T.LUNA: return CAT[i]
		T.BISCUIT: return Vector2(0.5 + 0.36 * facing, 0.2)
		T.CARROT, T.DAISY, T.BERRY, T.NORI: return Vector2(0.15 + 0.7 * s, 0.84 - 0.038 * (i % 2))
		T.HONEY, T.COCOA, T.CLOUD, T.MINT: return Vector2(0.16 + 0.68 * s, 0.19 - 0.08 * (i % 2))
		T.MELON: return Vector2(0.18 + 0.64 * s, 0.82)
		T.SPROUT: return Vector2(0.16 + (i % 2) * 0.68, 0.27 + 0.49 * floorf(i * 0.5))
		T.BOBA: return Vector2([0.15,0.85,0.26,0.74,0.5][i], [0.57,0.57,0.28,0.28,0.15][i])
		T.SPLASH, T.TWINKLE, T.SUNNY:
			return MID + Vector2.UP.rotated((s - 0.5) * 3.6) * 0.4
		_:
			var a := (i + 0.5) * TAU / n
			return MID + Vector2.UP.rotated(a) * 0.397


func _source(i: int) -> Vector2:
	match id:
		T.BOBA: return Vector2(0.8, 0.23)
		T.SPLASH: return Vector2(0.39, 0.32)
		T.MERLIN, T.TWINKLE, T.RIPPLE: return Vector2(0.5, 0.21)
		T.CARROT, T.BERRY, T.DAISY, T.NORI: return _home(i, COUNT[id]) + Vector2(0, 0.067)
		T.MELON: return Vector2(0.5 - 0.4 * facing, 0.74)
		T.CLOUD: return Vector2(0.5, 0.25)
		_: return Vector2(0.5, 0.64)


func drop_point(i: int) -> Vector2:
	match id:
		T.HONEY: return Vector2(targets[i].home.x, 0.84)
		T.COCOA, T.MINT: return Vector2(0.5, 0.66)
		T.CARROT: return targets[i].home - Vector2(0, 0.24)
		_: return Vector2(0.5, 0.56)


func _close_enough(i: int, at: Vector2) -> bool:
	if id == T.CARROT:
		return at.y < targets[i].home.y - 0.108
	return drop_point(i).distance_to(at) < 0.148


func _touch(a: Vector2, b: Vector2, pickup: bool) -> void:
	if grabbed >= 0:
		if id in SLICE:
			if b.distance_to(_drag_start) > 0.027:
				targets[grabbed].cut = (b - _drag_start).angle() - PI * 0.5
				_catch(grabbed)
				grabbed = -1
			return
		targets[grabbed].point = b.clamp(MARGIN, Vector2.ONE - MARGIN)
		if _close_enough(grabbed, b):
			_catch(grabbed)
			grabbed = -1
		return
	for i in targets.size():
		var t := targets[i]
		if t.done or t.age < 0.18:
			continue
		var nearest := a if a == b else Geometry2D.get_closest_point_to_segment(t.point, a, b)
		if t.point.distance_to(nearest) > 0.102:
			continue
		if (id in RETURN or id in SLICE) and pickup:
			grabbed = i
			_drag_start = b
			break
		if id in SLICE:
			t.cut = (b - a).angle() - PI * 0.5
		_catch(i)
		if pickup:
			break


func next() -> void:
	# Keyboard and switch access. A single action makes the special, then
	# interacts with each visible object in turn.
	if not playing():
		launch()
	else:
		for i in targets.size():
			if not targets[i].done:
				_catch(i)
				return


func _catch(i: int) -> void:
	var t := targets[i]
	if t.done:
		return
	t.done = true
	t.since = 0
	t.start = t.point
	progress += 1
	rest = 0
	flash = 1
	hop = t.point - MID
	burst(t.point, 8, 0.8)
	if _sound_in <= 0:
		Sfx.play("bounce" if id in [T.BOBA, T.BISCUIT, T.SPLASH, T.BERRY] else "chime", 1.0 + 0.065 * progress, -10.5)
		_sound_in = 0.086
	if id == T.BISCUIT and progress < goal():
		# The puppy volleys the ball back across the play area. The next
		# return follows the side of the last bat, not a fixed tap target.
		facing = -1.0 if t.home.x > 0.5 else 1.0
		t.home = Vector2(0.5 + 0.36 * facing, 0.16 + progress * 0.12)
		t.age = -0.065
		t.done = false
		if slow:
			t.age = 1.0
			t.point = t.home
	elif progress == goal():
		finish = 0.001
		burst(Vector2(0.5, 0.35), 22, 1.36)
		Sfx.play("combo", 1.16, -10.5)


func _trail(p: Vector2) -> void:
	if slow:
		return
	if trail.is_empty() or trail[trail.size() - 1].distance_to(p) > 0.023:
		if trail.size() >= MAX_TRAIL:
			trail.remove_at(0)
		trail.append(p.clamp(Vector2.ZERO, Vector2.ONE))
		if id in [T.MOCHI, T.MERLIN, T.LUNA, T.TWINKLE] or trail.size() % 3 == 0:
			burst(p, 2, 0.33)


func burst(at: Vector2, number: int, power := 1.0) -> void:
	if slow:
		return
	for i in number:
		var p := Spark.new()
		p.point = at.clamp(MARGIN, Vector2.ONE - MARGIN)
		p.v = Vector2.UP.rotated(_rand.randf_range(-PI, PI)) * _rand.randf_range(0.14, 0.61) * power
		p.life = _rand.randf_range(0.42, 0.98)
		p.span = p.life
		p.spin = _rand.randf_range(-1.2, 1.2)
		p.size = _rand.randf_range(0.007, 0.027)
		p.tint = [T.colour(id), Color("#ffb948"), Color("#fff9cc"), Color("#ff81cd"), Color("#9b8cff")][_rand.randi_range(0, 4)]
		p.ring = id in [T.BOBA, T.SPLASH, T.RIPPLE, T.LEMON, T.NORI] and i % 3 == 0
		if sparks.size() >= MAX_SPARKS:
			sparks.pop_front()
		sparks.append(p)


func step(dt: float) -> void:
	if pressed:
		_press_time += dt
		_power()
	_sound_in = maxf(0, _sound_in - dt)
	pulse = maxf(0, pulse - dt * 1.32)
	flash = maxf(0, flash - dt * 2.38)
	if not trail.is_empty():
		_trail_time += dt
		while _trail_time > 0.018 and not trail.is_empty():
			_trail_time -= 0.018
			trail.remove_at(0)
	else:
		_trail_time = 0
	for i in range(sparks.size() - 1, -1, -1):
		var p := sparks[i]
		p.life -= dt
		if p.life <= 0:
			sparks.remove_at(i)
			continue
		p.v.y += 0.43 * dt
		p.point += p.v * dt
	if not playing():
		return
	age += dt
	if not pressed:
		rest += dt
	if finish > 0:
		finish += dt
	if finish >= 1.67 or rest >= 14:
		targets.clear()
		progress = 0
		grabbed = -1
		finish = 0
		return
	for i in targets.size():
		var t := targets[i]
		t.age += dt
		if i == grabbed:
			continue
		if t.done:
			t.since += dt
			_resolve(t, i)
		elif not slow:
			_move(t, i)


func _move(t: Target, i: int) -> void:
	var k := clampf(t.age / 0.58, 0, 1)
	var pop := 1.0 - pow(1.0 - k, 3.0)
	var phase := age * 1.74 + 2.3 * i
	t.scale = minf(1.0, 1.5 * pop) + 0.11 * sin(PI * k)
	t.point = t.start.lerp(t.home, pop)
	t.tilt = sin(phase) * 0.14
	match id:
		T.MOCHI:
			t.point += Vector2.UP.rotated(TAU * i / targets.size()) * (0.02 * sin(phase))
			t.tilt *= 1.55
		T.BOBA:
			t.point.y -= 0.064 * sin(PI * k)
			t.point += Vector2(sin(phase), cos(phase * 0.71)) * (pop * 0.037)
		T.HONEY, T.MINT:
			t.point += Vector2(cos(phase), sin(2 * phase)) * (0.032 * pop)
		T.CARROT, T.DAISY, T.BERRY, T.NORI:
			t.tilt *= 0.67
			t.point.y -= 0.055 * sin(PI * k)
		T.CLOUD, T.COCOA:
			t.point.x += 0.042 * cos(phase * 0.75) * pop
		T.PLUM:
			t.point.x += sin(phase) * 0.052 * pop
			t.point.y += 0.106 * sin(0.38 * phase) * pop
			t.tilt = 0.6 * phase
		T.BISCUIT:
			if progress > 0 and k < 1:
				var midway := drop_point(i)
				t.point = t.start.lerp(midway, k * 2) if k < 0.5 else midway.lerp(t.home, k * 2 - 1)
				t.point.y -= 0.18 * absf(sin(TAU * k))
			else:
				t.point.y -= 0.114 * sin(PI * k)
			t.point.y += 0.19 * (1.0 - absf(sin(phase * 1.23))) * pop
			t.tilt = phase * facing
		T.RIPPLE, T.MAPLE:
			var angle := age * (0.46 if id == T.MAPLE else -0.57) + k * TAU
			t.point = MID + (t.home - MID).rotated(angle) * pop
			t.tilt = angle if id == T.MAPLE else 0.4 * sin(phase * 2.0)
		T.PINA, T.LEMON:
			t.point.y += 0.081 * sin(phase) * pop - 0.136 * sin(PI * k)
			t.tilt = sin(phase) * (0.26 if id == T.PINA else 1.2)
		T.SPLASH:
			t.point.y -= 0.15 * sin(PI * k)
			t.point.y += 0.072 * (1 - absf(sin(phase))) * pop
			t.tilt = (i - 2) * 0.27
		T.SUNNY:
			t.tilt = 0.52 * age
		T.MELON:
			t.point.x += 0.083 * sin(phase * 0.74) * pop
			t.point.y -= 0.087 * absf(sin(phase)) * pop
			t.tilt = facing * (t.point.x * 14.0 + 3.0 * k)
		T.CORAL:
			t.scale += pop * sin(phase * 2.7) * 0.126
			t.tilt = phase
	t.point = t.point.clamp(MARGIN, Vector2.ONE - MARGIN)


func _resolve(t: Target, i: int) -> void:
	var k := 1.0 if slow else clampf(t.since / 0.4, 0.0, 1.0)
	t.scale = 1.0 + 0.2 * sin(PI * k) if id in TRANSFORM else 1.0 - k * k
	if id in RETURN:
		t.point = t.start.lerp(drop_point(i), smoothstep(0, 1, k))
	elif id == T.MERLIN:
		var glide := 0.0 if slow else 0.48 * t.since + sin(1.6 * t.since) * 0.19
		t.point = MID + (t.start - MID).rotated(glide)
	elif id == T.BOBA:
		# A burst leaves a real pearl, which tumbles into the cup.
		t.point = t.start.lerp(Vector2(0.5 + (i - 2) * 0.043, 0.67), k * k)
		t.point.y -= 0.088 * sin(PI * k)
	elif id == T.CLOUD:
		t.point.x = lerpf(t.start.x, 0.1 if i == 0 else 0.9, k)
	elif id in [T.SPLASH, T.CORAL, T.LEMON]:
		t.scale = (1.0 + 1.1 * k) * (1.0 - k)
	else:
		t.point = t.start
