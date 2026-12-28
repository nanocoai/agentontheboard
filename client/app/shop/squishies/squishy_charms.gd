# SPDX-License-Identifier: Apache-2.0
class_name SquishyCharms
extends RefCounted
## Small vector props shared by the collection and the desk. Draw at a radius
## of 24 units so curves stay smooth at both phone and desktop sizes.
const T := preload("res://app/shop/squishies/squishy_tricks.gd")
const MILK := Color("#fff9f1")
const LIME := Color("#83de71")
const JADE := Color("#25ae87")
const PINK := Color("#ff6da6")
const YOLK := Color("#ffbf28")
const SKY := Color("#63dafa")
const INK := Color("#603456")
const VIOLET := Color("#b094fc")
const GLEAM := Color(1.0, 1.0, 1.0, 0.89)
const RAINBOW := [PINK, Color("#ff9854"), Color("#ffe658"), Color("#59dfb2"), SKY, VIOLET]
var _c: CanvasItem


func draw(canvas: CanvasItem, id: int, at: Vector2, radius: float, tilt: float, tick: float,
		index: int, changed := false) -> void:
	if radius < 1.1:
		return
	_c = canvas
	_c.draw_set_transform(at, tilt, Vector2.ONE * radius / 24.0)
	var hue: Color = RAINBOW[index % RAINBOW.size()]
	match id:
		T.MOCHI:
			_heart(PINK if index % 2 == 0 else Color("#fd4f83"))
		T.BOBA:
			_bubble(index, tick)
		T.HONEY:
			if changed:
				_flower(PINK, true)
			else:
				_bee(tick)
		T.CARROT:
			for s: float in [-1.0, 0.0, 1.0]:
				_line(0, -10, 8 * s, -23 + 3 * absf(s), 7, JADE if s == 0 else LIME)
			_poly([Vector2(-13,-5), Vector2(0,23), Vector2(13,-5)], Color("#f87034"))
			_dot(0, -4, 13, Color("#ffa42e"))
			_line(-9, -5, 0, -5, 3, Color("#ff722e"))
			_line(-3, 5, 6, 5, 3, Color("#ff8524"))
			_line(-6, -11, -2, -12, 3, MILK)
		T.PLUM:
			for i in 6:
				var p := Vector2.UP.rotated(i * TAU / 6.0)
				for s: float in [-1.0, 1.0]:
					_c.draw_line(p * 11, p.rotated(0.4 * s) * 19, Color("#54b9fa"), 3.5, true)
				_c.draw_line(Vector2.ZERO, p * 23, Color("#4499ec"), 5, true)
				_c.draw_line(Vector2.ZERO, p * 23, MILK, 2, true)
			_dot(0, 0, 6, SKY)
		T.SPROUT:
			_arc(0, 2, 12, 1.85, TAU + 1.4, 18, JADE)
			_arc(0, -1, 12, 1.85, TAU + 1.4, 18, LIME)
			_dot(-4, -4, 6, MILK)
			_dot(3, -7, 6, PINK)
			_dot(4, 0, 5, Color("#ffadcd"))
			_dot(0, -3, 4, YOLK)
		T.BISCUIT:
			_gem(Color("#ff785f"))
			_arc(-16, -16, 19, 0.03, 1.54, 4, MILK)
			_arc(16, 16, 19, PI, PI * 1.49, 4, MILK)
		T.LUNA, T.TWINKLE, T.MERLIN:
			if changed and id == T.MERLIN:
				_butterfly(tick, hue)
			else:
				_star(hue if changed else (VIOLET if id == T.MERLIN else YOLK))
		T.RIPPLE:
			_poly([Vector2(-9,0), Vector2(-24,-12), Vector2(-24,12)], Color("#f48256"))
			_dot(-4, 0, 13, YOLK)
			_dot(6, 0, 13, Color("#ff9453"))
			_line(0, -10, 0, 10, 5, MILK)
			_dot(10, -3, 3.5, INK)
			_dot(11, -4, 1, MILK)
		T.PINA:
			for s: float in [-1.0, 0.0, 1.0]:
				_line(0, -8, s * 10, -21 + absf(s) * 4, 7, JADE if s == 0 else LIME)
			_line(0, 1, 0, 8, 28, Color("#ee8d24"))
			_line(0, 1, 0, 6, 26, YOLK)
			for y in [-3, 6]:
				for x in [-6, 5]:
					_line(x - 2, y, x, y + 2, 2.3, Color("#e48b14"))
					_line(x, y + 2, x + 2, y, 2.3, Color("#e48b14"))
		T.COCOA:
			for x in [-8, 0, 8]:
				_line(x, -8, x, 9, 17, Color("#f49f9d"))
				_line(x, -10, x, 6, 15, Color("#fff7df"))
			for s: float in [-1.0, 1.0]:
				_dot(6 * s, -2, 2, INK)
				_dot(10 * s, 2, 2, Color("#ffb0bc"))
			_arc(0, 0, 3.5, 0.24, 2.9, 1.8, INK)
		T.SPLASH:
			_poly([Vector2(0,-24), Vector2(-13,-1), Vector2(13,-1)], SKY)
			_dot(0, 6, 15, Color("#468fea"))
			_dot(0, 4, 14.5, SKY)
			_line(-6, 1, -7, 5, 4.5, MILK)
		T.SUNNY:
			for i in 8:
				var p := Vector2.UP.rotated(i * PI * 0.25)
				_c.draw_line(p * 17, p * 23, Color("#ff9d15"), 5, true)
			_dot(0, 0, 14, Color("#ff8722"))
			_dot(0, -1.5, 13, Color("#ffe159"))
			_arc(0, 0, 7, 3.48, 4.43, 3.0, MILK)
		T.MAPLE:
			_leaf([Color("#f66959"), YOLK, Color("#ff913d")][index % 3])
		T.DAISY:
			_flower(PINK if index % 2 == 0 else VIOLET, changed)
		T.MELON:
			_dot(0, 0, 21, JADE)
			_dot(0, 0, 18, LIME)
			_dot(0, 0, 16, MILK)
			_dot(0, 0, 14, Color("#ff6179"))
			for i in 5:
				var p := Vector2.UP.rotated(i * TAU * 0.2)
				_c.draw_line(p * 6, p * 10, INK, 2.6, true)
		T.LEMON:
			_dot(0, 0, 21, YOLK)
			_dot(0, 0, 18, MILK)
			_dot(0, 0, 15, Color("#ffe148"))
			for i in 7:
				_c.draw_line(Vector2.ZERO, Vector2.UP.rotated(i * TAU / 7.0) * 16, MILK, 2.1, true)
			_dot(0, 0, 4, MILK)
		T.CORAL:
			for i in 6:
				var p := Vector2.UP.rotated(i * TAU / 6 + index) * (12.0 + (i % 3) * 3.5)
				_dot(p.x, p.y, 4.5 + i % 2, hue)
			_dot(0, 0, 15, hue)
			_dot(-4, -4, 4, GLEAM)
		T.BERRY:
			if changed:
				_dot(0, -4, 15, LIME)
				_line(-8, 4, 9, 4, 18, JADE)
				for s: float in [-1.0, 1.0]:
					_dot(s * 6, -6, 2.5, INK)
					_dot(s * 4, 5, 1.4, INK)
				_poly([Vector2(-17,6),Vector2(-7,13),Vector2(0,6),Vector2(7,13),Vector2(17,6),Vector2(9,19),Vector2(-9,19)],MILK)
			else:
				_dot(0, -6, 13, Color("#9c89d3"))
				_dot(0, 5, 16, Color("#9c89d3"))
				_dot(0, -6, 12, MILK)
				_dot(0, 4, 15, MILK)
				_dot(5, -7, 5, LIME)
				_dot(-7, 0, 4, JADE)
				_dot(4, 8, 4, Color("#75cee9"))
		T.MINT:
			for y in [1.5, 0.0]:
				var col := JADE if y > 0 else Color("#a0fcd7")
				_line(-14, y, 14, y, 13, col)
				for s: float in [-1.0, 1.0]:
					_dot(15 * s, -6 + y, 7, col)
					_dot(15 * s, 6 + y, 7, col)
			_line(-9, -3, 8, -3, 2, MILK)
		T.CLOUD:
			for y in [3, 0]:
				var col := VIOLET if y > 0 else MILK
				_line(-12, y + 3, 12, y + 3, 20, col)
				_dot(0, y - 3, 13, col)
			_dot(-5, -2, 1.9, INK)
			_dot(5, -2, 1.9, INK)
			_arc(0, 1, 3, 0.1, 3, 1.5, INK)
		T.NORI:
			for i in 7:
				var p := Vector2.UP.rotated((i - 3) * 0.31) * 24 + Vector2(0, 10)
				_line(0, 14, p.x, p.y, 9, Color("#e274aa") if i % 2 == 0 else PINK)
				_line(0, 11, p.x, p.y, 6, Color("#ffbbd9"))
			if changed:
				_gem(MILK, 0.6)
	_c.draw_set_transform(Vector2.ZERO)


func wedge(canvas: CanvasItem, id: int, at: Vector2, radius: float, side: float, angle: float) -> void:
	_c = canvas
	_c.draw_set_transform(at, angle, Vector2.ONE * radius / 24)
	var melon := id == T.MELON
	for j in 3:
		var col: Color = [JADE if melon else Color("#e78d16"), MILK, PINK if melon else YOLK][j]
		var points := PackedVector2Array()
		for i in 22:
			var b := PI * i / 21.0
			points.append(Vector2(side * sin(b), cos(b)) * (22 - j * 3.6))
		_poly(points, col)
	for i in 3:
		_dot(side * 6, (i - 1) * 7, 1.8, INK if melon else MILK)
	_c.draw_set_transform(Vector2.ZERO)


func _dot(x: float, y: float, r: float, col: Color) -> void:
	_c.draw_circle(Vector2(x, y), r, col, true, -1, true)


func _arc(x: float, y: float, r: float, a: float, b: float, w: float, col: Color) -> void:
	_c.draw_arc(Vector2(x, y), r, a, b, 26, col, w, true)


func _line(x: float, y: float, tx: float, ty: float, w: float, col: Color) -> void:
	_c.draw_line(Vector2(x, y), Vector2(tx, ty), col, w, true)
	_dot(x, y, w * 0.5, col)
	_dot(tx, ty, w * 0.5, col)


func _poly(points: PackedVector2Array, col: Color) -> void:
	_c.draw_colored_polygon(points, col)


func _gem(col: Color, k := 1.0) -> void:
	_dot(0, 0, 22 * k, MILK)
	_dot(0, 0, 20 * k, col.darkened(0.22))
	_dot(0, -1.8 * k, 18 * k, col)
	_arc(0, -k, 14 * k, 3.6, 4.5, 3.5 * k, GLEAM)


func _heart(col: Color) -> void:
	for i in 3:
		var paint: Color = [MILK, col.darkened(0.18), col][i]
		var w: float = [12.5, 11.0, 10.1][i]
		var h: float = [1.0, 0.6, -1.3][i]
		for s: float in [-1.0, 1.0]:
			_dot(s * 9, h - 6, w, paint)
		_poly([Vector2(-9 - 0.72*w, h - 6 + 0.69*w), Vector2(0, h + 7 + w * 1.15),
			Vector2(9 + 0.72*w, h - 6 + 0.69*w), Vector2(0, h - 6)], paint)
	_arc(-8, -6, 7, 3.42, 4.59, 3.5, GLEAM)
	_dot(9, -10, 2.5, GLEAM)


func _bubble(index: int, tick: float) -> void:
	_dot(0, 0, 22, Color("#7eedfa87"))
	_arc(0, 0, 22, 0.0, TAU, 4, Color("#44b8d3"))
	_arc(0, 0, 22, 3.4, 5.94, 4.5, Color("#adfaff"))
	_arc(0, 0, 21, 0.1, 1.95, 5, Color("#f9adf5"))
	_arc(0, 0, 20, 1.8, 2.86, 4.5, Color("#ffe7a1"))
	_arc(0, 0, 23, 0, TAU, 1.7, GLEAM)
	var y := 4.0 + sin(tick * 4.5 + index) * 1.6
	var col: Color = [Color("#512e4a"), Color("#793e53"), Color("#542e44")][index % 3]
	_dot(1, y, 10.7, col)
	_dot(-1, y - 2, 8, col.lightened(0.14))
	_dot(-2.4, y - 4, 2.6, GLEAM)
	_arc(0, 0, 16, 3.44, 4.46, 4.2, MILK)
	_dot(4, -16, 2, MILK)
	_dot(13, 9, 2, MILK)


func _star(col: Color) -> void:
	SquishyArt.star(_c, Vector2(0, 0), 24, MILK, 0, 5)
	SquishyArt.star(_c, Vector2(0, 0), 21, col.darkened(0.15), 0, 5)
	SquishyArt.star(_c, Vector2(0, -1.5), 19, col, 0, 5)
	_dot(-4, -4, 3, GLEAM)


func _leaf(col: Color) -> void:
	_line(0, 17, 0, 23, 3.1, INK)
	var points := PackedVector2Array([Vector2(-3,16),Vector2(-22,1),Vector2(-13,1),Vector2(-14,-13),
		Vector2(-6,-8),Vector2(0,-23),Vector2(6,-8),Vector2(14,-13),Vector2(13,1),Vector2(22,1),Vector2(3,16)])
	_poly(points, col)
	_line(0, 16, 0, -11, 2, MILK)
	for s: float in [-1.0, 1.0]:
		_line(0, 10, 11 * s, 3, 1.5, MILK)


func _flower(col: Color, grown: bool) -> void:
	if grown:
		for i in 6:
			var p := Vector2.UP.rotated(i * TAU / 6.0) * 13
			_dot(p.x, p.y, 10, MILK)
			_dot(p.x, p.y, 8, col)
		_dot(0, 0, 10, YOLK)
		_dot(-2, -2, 6, Color("#ffe573"))
	else:
		_line(0, 1, 0, 19, 4, JADE)
		_line(0, 16, 10, 10, 7, LIME)
		_line(-6, -12, 0, 0, 16, col)
		_line(6, -13, 0, 0, 15, col.lightened(0.34))


func _bee(t: float) -> void:
	var lift := sin(t * 15.0) * 2.0
	for s: float in [-1.0, 1.0]:
		_dot(-3 + s * 7, -13 + lift, 8, MILK)
		_dot(-3 + s * 7, -13 + lift, 6, Color("#bcf8ff"))
	_line(-8, 3, 7, 3, 23, INK)
	_line(-9, 3, -9, 3.1, 20, YOLK)
	_dot(5, 3, 11, YOLK)
	_dot(9, 1, 2.4, INK)
	_dot(5, 6, 2, PINK)


func _butterfly(t: float, hue: Color) -> void:
	var flap := 0.81 + 0.19 * sin(t * 10)
	for s: float in [-1.0, 1.0]:
		_dot(12 * s * flap, -7, 11 * flap, hue)
		_dot(9 * s * flap, 8, 8 * flap, VIOLET)
		_dot(14 * s * flap, -9, 4 * flap, MILK)
		_line(0, -8, s * 4, -15, 1.7, INK)
	_line(0, -8, 0, 8, 5, INK)
