# SPDX-License-Identifier: Apache-2.0
class_name SquishyEffects
extends RefCounted
## Two small canvas passes surround a single 3D toy. No particle emitters or
## full-screen post processing. All geometry is local to the play surface.
const T := preload("res://app/shop/squishies/squishy_tricks.gd")
const Art := preload("res://app/shop/squishies/squishy_art.gd")
const Icons := preload("res://app/shop/squishies/squishy_charms.gd")
const RAINBOW := SquishyCharms.RAINBOW
const CREAM := Color("#fffaf1")
const SUN := Color("#ffbe3c")
const MINT := Color("#66dda9")
const FOAM := Color("#aeffff")
const COSMOS := Color("#483575")
var _icon := SquishyCharms.new()
var _glow: GradientTexture2D
var _sky: GradientTexture2D
var _c: CanvasItem
var _size := 0.0
var _mid := Vector2.ZERO
var _ink: Color
var _id := 0
var _game: SquishyGame


static func _gradient(center: Color, edge: Color) -> GradientTexture2D:
	var tex := GradientTexture2D.new()
	tex.gradient = Gradient.new()
	tex.gradient.colors = PackedColorArray([center, edge])
	tex.width = 96
	tex.height = 96
	tex.fill = GradientTexture2D.FILL_RADIAL
	tex.fill_from = Vector2(0.5, 0.5)
	tex.fill_to = Vector2(0.5, 0)
	return tex


func prepare(game: SquishyGame) -> void:
	_id = game.id
	_game = game
	_ink = T.colour(_id)
	if _glow == null:
		_glow = _gradient(Color.WHITE, Color(1, 1, 1, 0))
		_glow.gradient.add_point(0.44, Color(1, 1, 1, 0.29))
	var inner := _ink.lightened(0.93)
	var outer := _ink.lightened(0.56)
	match _id:
		T.LUNA, T.MERLIN:
			inner = Color("#986bc8")
			outer = COSMOS
		T.RIPPLE, T.SPLASH, T.SPROUT, T.NORI, T.CORAL:
			inner = Color("#b7ffed")
			outer = Color("#76c3f4")
		T.SUNNY, T.MAPLE, T.PINA:
			inner = Color("#fffadb")
			outer = Color("#ffc883")
		T.TWINKLE, T.CLOUD:
			inner = Color("#fff6ff")
			outer = Color("#b5deff")
	_sky = _gradient(inner, outer)
	_sky.gradient.add_point(0.953, outer)
	_sky.gradient.set_color(2, Color(outer, 0))


func _light(at: Vector2, r: float, col: Color) -> void:
	_c.draw_texture_rect(_glow, Rect2(at - Vector2.ONE * r, Vector2.ONE * r * 2), false, col)


func _alpha() -> float:
	if _game.slow:
		return 1.0
	var fade := maxf(0, maxf(_game.finish - 1.21, _game.rest - 13.54))
	return smoothstep(0, 0.32, _game.age) * (1 - smoothstep(0, 0.46, fade))


func back(canvas: Control) -> void:
	if _game == null or not _game.playing():
		return
	_c = canvas
	_size = canvas.size.x
	_mid = canvas.size * 0.5
	if _size < 1:
		return
	var a := _alpha()
	var t := 0.0 if _game.slow else _game.age
	var r := _size * 0.47
	_c.draw_texture_rect(_sky, Rect2(_mid - Vector2.ONE * r, Vector2.ONE * 2 * r), false, Color(Color.WHITE, a))
	_c.draw_arc(_mid, r * 0.965, 0, TAU, 90, Color(CREAM, a * 0.72), _size * 0.005, true)
	match _id:
		T.MOCHI:
			_halo(t, a, 6, 0.032)
			for j in 2:
				var loop := PackedVector2Array()
				for i in 51:
					var b := TAU * i / 50
					loop.append(_mid + Vector2.UP.rotated(b) * r * (0.821 + sin(b * 6 + j * PI + t * 1.2) * 0.088))
				_c.draw_polyline(loop, Color(Color.WHITE if j == 0 else Color("#ff83bb"), 0.62 * a), 0.008 * _size, true)
		T.BOBA:
			for i in 10:
				var p := _mid + Vector2.UP.rotated(i * 2.4 + t * 0.13) * r * (0.78 + 0.13 * sin(t * 2 + i))
				_c.draw_arc(p, _size * (0.017 + i % 3 * 0.012), 0, TAU, 24, Color(FOAM, a), _size * 0.007, true)
			_wave(t, a)
		T.HONEY:
			for i in 12:
				var p := _mid + Vector2.UP.rotated(i * TAU / 12) * r * 0.78
				_c.draw_arc(p, r * 0.19, 0, TAU, 7, Color(SUN, 0.67 * a), r * 0.026, true)
			for i in _game.targets.size():
				if not _game.targets[i].done:
					_icon.draw(_c, T.HONEY, _game.drop_point(i) * _size, _size * 0.055 * a, 0.0, t, i, true)
		T.BERRY, T.CARROT, T.DAISY:
			for i in 11:
				var p := Vector2(0.18 + 0.064 * i, 0.79 + 0.083 * sin(i * PI * 0.1)) * _size
				_c.draw_circle(p, _size * (0.046 + 0.008 * (i % 3)), Color(MINT.darkened(0.1) if i % 2 else MINT, a), true, -1, true)
		T.LUNA, T.MERLIN:
			_halo(t, a, 13, 0.022)
			for i in 33:
				var p := _mid + Vector2.UP.rotated(i * 2.396) * (0.55 + 0.36 * sin(i * 5.4)) * r
				_c.draw_circle(p, _size * (0.003 + 0.002 * (i % 2)), Color(CREAM, a))
			if _id == T.LUNA:
				_c.draw_circle(_mid - Vector2(0, r * 0.78), r * 0.133, Color(SUN, a), true, -1, true)
				_c.draw_circle(_mid + Vector2(0.05, -0.83) * r, r * 0.11, Color(COSMOS, a), true, -1, true)
			else:
				for i in 3:
					var b := TAU * i / 3 + t * 0.93
					_c.draw_arc(_mid, r * 0.79, b, b + 1.74, 36, Color(Color("#dfa3ff"), a), r * 0.015, true)
		T.RIPPLE:
			for i in 4:
				var b := i * TAU * 0.25 - t
				var curve := PackedVector2Array()
				for j in 25:
					curve.append(_mid + Vector2.RIGHT.rotated(b - j * 0.11) * r * (0.36 + 0.024 * j))
				_c.draw_polyline(curve, Color(FOAM, a * 0.77), _size * 0.018, true)
		T.SPLASH, T.SPROUT, T.NORI, T.CORAL, T.PLUM:
			_wave(t, a)
			if _id == T.SPLASH:
				_spray(t, a)
		T.SUNNY, T.PINA, T.LEMON:
			for i in 16:
				var p := Vector2.UP.rotated(i * PI / 8.0 + t * 0.21)
				_c.draw_line(_mid + p * r * 0.38, _mid + p * r * 0.927, Color(CREAM, a * 0.52), r * 0.11, true)
		T.TWINKLE, T.CLOUD:
			var f := 1.0 if _id == T.TWINKLE else float(_game.progress) / _game.targets.size()
			if _id == T.CLOUD and f < 1.0:
				for i in 22:
					var p := Vector2(0.12 + fmod(i * 0.39, 0.76), 0.25 + fmod(i * 0.131 + t * 0.39, 0.53)) * _size
					_c.draw_line(p, p + Vector2(-0.01,0.036) * _size, Color(Color("#6cace6"), a), r * 0.016, true)
			if f > 0:
				_rainbow(a, f if _id == T.CLOUD else 0.18 + 0.82 * _game.progress / _game.goal())
		T.COCOA:
			for i in 3:
				var path := PackedVector2Array()
				for j in 24:
					path.append(Vector2(0.27 + i * 0.23 + 0.026 * sin(j * 0.3 + t * 4.0), 0.76 - 0.028 * j) * _size)
				_c.draw_polyline(path, Color(CREAM, a), _size * 0.014, true)
		T.BISCUIT, T.MINT:
			for i in 9:
				var b := PI * (0.22 + i * 0.188) + 0.16 * sin(t * 2.4)
				var p := _mid + Vector2.UP.rotated(b) * r * (0.75 + i % 2 * 0.097)
				_c.draw_circle(p, 0.026 * _size, Color(CREAM, a), true, -1, true)
				for j in 3:
					var toe := p + Vector2.UP.rotated(b + 0.7 * (j - 1)) * 0.042 * _size
					_c.draw_circle(toe, 0.011 * _size, Color(CREAM, a), true, -1, true)
		_:
			_halo(t, a, 8, 0.021)
	if _game.finish > 0 and _id != T.CLOUD and _id != T.TWINKLE:
		_rainbow(a, 1.0 if _game.slow else smoothstep(0.0, 0.65, _game.finish))


func _halo(time: float, a: float, n: int, r: float) -> void:
	for i in n:
		var b := TAU * i / n + 0.33 * time
		var p := _mid + Vector2.UP.rotated(b) * _size * (0.396 + sin(time * 2 + i) * 0.027)
		_light(p, _size * 0.116, Color(CREAM, a))
		Art.star(_c, p, _size * r, Color(SUN if i % 2 else CREAM, a), b)


func _rainbow(a: float, f: float) -> void:
	for i in RAINBOW.size():
		var col: Color = RAINBOW[i]
		_c.draw_arc(_mid + Vector2(0, 0.042 * _size), _size * (0.44 - 0.023 * i),
			PI * 0.94, PI * (0.94 + f * 1.12), 62, Color(col, 0.87 * a), _size * 0.024, true)


func _wave(t: float, a: float) -> void:
	for i in 3:
		var path := PackedVector2Array()
		for j in 42:
			var x := -0.4 + j * 0.0195
			path.append(_mid + Vector2(x, 0.24 + i * 0.047 - 0.77 * x * x + sin(j * 0.44 + t * 3 + i) * 0.02) * _size)
		_c.draw_polyline(path, Color(FOAM if i % 2 else Color("#77c9ff"), a), 0.043 * _size, true)


func _spray(t: float, a: float) -> void:
	for i in 5:
		if _game.targets[i].done:
			continue
		var path := PackedVector2Array()
		for j in 20:
			var k := j / 19.0
			path.append(_size * (Vector2(0.39, 0.37).lerp(_game.targets[i].home, k) - Vector2(0, sin(k * PI) * (0.137 + 0.02 * cos(t * 3)))))
		_c.draw_polyline(path, Color(FOAM, a), 0.017 * _size, true)


func front(canvas: Control) -> void:
	if _game == null or not _game.active():
		return
	_c = canvas
	_size = canvas.size.x
	_mid = canvas.size * 0.5
	if _size < 1:
		return
	if _game.playing():
		_targets()
	elif _game.charge > 0:
		var r := _size * 0.438
		var fill := TAU * _game.charge - PI * 0.5
		_c.draw_arc(_mid, r, 0, TAU, 86, Color(CREAM, 0.75), 0.021 * _size, true)
		_c.draw_arc(_mid, r, -PI * 0.5, fill, 75, _ink, 0.014 * _size, true)
		_icon.draw(_c, _id, _mid + Vector2.RIGHT.rotated(fill) * r, 0.048 * _size, 0, 0, 0)
	if _game.trail.size() > 1:
		_trail()
	for spark in _game.sparks:
		var p := spark.point * _size
		var left := spark.life / spark.span
		var r := _size * spark.size * (0.43 + 0.62 * left) * minf(1.0, left * 3)
		if r < 0.85:
			continue
		if spark.ring:
			_c.draw_arc(p, r * (3.0 - left), 0, TAU, 24, Color(Color.WHITE, left), 0.24 * r, true)
			_c.draw_arc(p, r * (3.0 - left), 0.7, 3.3, 16, Color(Icons.SKY, left), 0.29 * r, true)
		elif r < 2.6:
			_c.draw_circle(p, r, spark.tint)
		else:
			_light(p, r * 2.3, Color(spark.tint, left))
			var angle := spark.spin * (left - 0.7)
			Art.star(_c, p, r * 1.11, spark.tint, angle)
			Art.star(_c, p, r * 0.62, Color.WHITE, angle)
	if _game.playing() and _game.finish == 0:
		var n := _game.goal()
		for i in n:
			var p := Vector2(0.5 + (i - n * 0.5 + 0.5) * 0.045, 0.962) * _size
			_c.draw_circle(p, 0.016 * _size, CREAM, true, -1, true)
			_c.draw_circle(p, 0.0125 * _size, _ink if i < _game.progress else Color("#d5c7df"), true, -1, true)


func _targets() -> void:
	var a := _alpha()
	var time := 0.0 if _game.slow else _game.age
	if _id == T.LUNA:
		var points := PackedVector2Array()
		for j in _game.targets.size():
			if _game.targets[j].done:
				points.append(_game.targets[j].point * _size)
			elif not points.is_empty():
				if points.size() > 1:
					_c.draw_polyline(points, Color("#ffefa6"), _size * 0.009, true)
				points.clear()
		if points.size() > 1:
			_c.draw_polyline(points, Color("#ffefa6"), _size * 0.009, true)
		if _game.finish > 0:
			_c.draw_arc(Vector2(0.5, 0.48) * _size, 0.33 * _size, 0, PI, 40, Color("#ffefa6"), _size * 0.009, true)
			for s: float in [-1.0, 1.0]:
				for i in 3:
					var origin := _mid + Vector2(0.24 * s, 0.016 * i) * _size
					_c.draw_line(origin, origin + Vector2(0.167 * s, (i - 1) * 0.062) * _size, Color("#ffefa6"), _size * 0.006, true)
	if _game.grabbed >= 0 and _id in SquishyGame.RETURN:
		var p := _game.drop_point(_game.grabbed) * _size
		var rad := _size * 0.085
		_light(p, rad * 1.24, Color(Color.WHITE, 0.58))
		_c.draw_arc(p, rad, 0, TAU, 48, Color.WHITE, _size * 0.012, true)
		_c.draw_arc(p, rad, 0, TAU, 48, _ink, _size * 0.005, true)
	for i in _game.targets.size():
		var target := _game.targets[i]
		var p := target.point * _size
		var r := _size * (0.086 if _game.grabbed == i else 0.068) * target.scale * a
		if r < 1.1:
			continue
		var changed := target.done and (_game.slow or _id != T.HONEY or target.since >= 0.34)
		if not changed or _id in SquishyGame.TRANSFORM:
			_light(p, r * 1.64, Color(CREAM, 0.94))
		if changed and _id in [T.MELON, T.PINA] and not _game.slow:
			for side: float in [-1.0, 1.0]:
				var d := Vector2.RIGHT.rotated(target.cut) * side * target.since
				var dest := p + (d + Vector2.DOWN * target.since * target.since) * 0.36 * _size
				_icon.wedge(_c, _id, dest, r, side, target.cut + target.since * 3.6 * side)
		elif changed and _id == T.BOBA:
			_c.draw_circle(p, r * 0.42, Color("#592e42"), true, -1, true)
			_c.draw_circle(p - Vector2.ONE * r * 0.13, r * 0.119, Color.WHITE, true, -1, true)
		elif changed and _id == T.CORAL:
			var col: Color = RAINBOW[i % RAINBOW.size()]
			_c.draw_circle(p, 1.4 * r, Color(col, 0.64), true, -1, true)
		else:
			_icon.draw(_c, _id, p, r, target.tilt, time, i, changed)


func _trail() -> void:
	var points := _game.trail
	if _id in [T.TWINKLE, T.CLOUD]:
		for i in RAINBOW.size():
			var line := PackedVector2Array()
			for p in points:
				line.append((p + Vector2(0, (i - 2.5) * 0.012)) * _size)
			_c.draw_polyline(line, RAINBOW[i], _size * 0.016, true)
		return
	for j in range(1, points.size()):
		var p := points[j] * _size
		var q := points[j - 1] * _size
		var width := _size * 0.028 * (0.23 + 0.77 * j / points.size())
		if _id == T.CORAL:
			var ink: Color = RAINBOW[int(j / 4.0) % RAINBOW.size()]
			_c.draw_line(q, p, ink, width * 1.9, true)
			_c.draw_circle(p, width, ink)
		else:
			_c.draw_line(q, p, Color(_ink, 0.56), width, true)
			_c.draw_line(q, p, Color(CREAM, 0.98), width * 0.42, true)
