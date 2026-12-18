# SPDX-License-Identifier: Apache-2.0
extends RefCounted
## The valley beyond Summit Stadium. These are three-dimensional ridges built offline.
## The ridge line meanders in depth as well as height, so the peaks move against one
## another when the camera flies in. Rock faces and snow take different light at dusk.

const Kit := preload("res://tools/place_kit.gd")
const SECTORS := 448
const HILLS := 14
const CITY := ["7b94a5", "a1bdce", "b0c6c7", "cbb095", "96a8b2", "7996aa"]
const NEEDLES := ["174a43", "165553", "1b5b4b", "34685b", "0e383b"]

var _forms := FastNoiseLite.new()
var _rock := FastNoiseLite.new()
var _rng := RandomNumberGenerator.new()


func build() -> Kit:
	_forms.seed = 63920
	_forms.frequency = 0.011
	_forms.fractal_octaves = 3
	_rock.seed = 725
	_rock.frequency = 0.071
	_rock.fractal_octaves = 4
	_rng.seed = 99312
	var k := Kit.new()
	_sky(k)
	_ridges(k)
	_districts(k)
	_forest(k)
	return k


## A band of sky inside the replay camera's 600-metre far plane. Reflections
## and ambient light still come from the club's outdoor sky, turned to its sun.
func _sky(k: Kit) -> void:
	const N := 96
	for i in N:
		var a := Vector3.FORWARD.rotated(Vector3.UP, TAU * i / N)
		var b := Vector3.FORWARD.rotated(Vector3.UP, TAU * (i + 1) / N)
		var lo := Vector3.DOWN * 53.0
		var hi := Vector3.UP * 231.0
		var d := 468.0
		k.quad(a * d + lo, b * d + lo, b * d + hi, a * d + hi, -a, "firmament")
		k.face(PackedVector3Array([a * d + hi, b * d + hi, Vector3.UP * 468.0]), Vector3.DOWN, "firmament")


## Polar grid, stitched at due south. The angular noise pulls the snowline into
## gullies. Highest peaks above the north and west stands, lower pass in the east.
func _ridges(k: Kit) -> void:
	var base := PackedVector3Array()
	for i in SECTORS + 1:
		var u := TAU * (float(i % SECTORS) / SECTORS - 0.5)
		var v := Vector3(sin(u), 0.0, -cos(u))
		var f := _forms.get_noise_2d(v.x * 207.0, v.z * 207.0)
		var n := _rock.get_noise_2d(v.x * 136.0, v.z * 136.0)
		var peak := 57.0 + 13.0 * cos(u * 5.0 + 1.6) + 11.0 * cos(u * 13.0 + 1.1) + f * 16.0 + n * 6.5
		var dist := 343.0 + 17.0 * sin(u * 4.0) + 22.0 * f + 4.0 * n
		for j in HILLS + 1:
			var t := clampf(float(j - 4) / 9.0, 0.0, 1.0)
			var r := lerpf(113.0, dist, t)
			if j <= 4:
				r = [25.0, 56.0, 74.0, 91.0, 113.0][j]
			elif j > 13:
				r += (j - 13) * 37.0
			if j != 0:
				r += _rng.randf_range(-4.0, 4.0)
			var p := v * r
			var fine := _rock.get_noise_2d(p.x, p.z)
			var broad := _forms.get_noise_2d(p.x, p.z)
			var h := 1.0 + broad * 12.0 + fine * 4.2
			if j <= 1:
				h = -0.19
			elif j <= 4:
				h = lerpf(3.0, 13.0, (j - 2.0) * 0.5) + broad * 12.0 + fine * 3.5
			else:
				h += lerpf(13.0, peak, pow(t, 1.8)) + (n + 0.35 * f) * 3.5 * sin(PI * t)
				if j >= 14:
					h -= 50.0 * (j - 13)
			base.append(p + Vector3.UP * h)
	# A distant second ridge peeks through the passes. It is smoother and
	# paler than the near granite, so the scales read even on a phone.
	var far := PackedVector3Array()
	for i in SECTORS + 1:
		var u := TAU * (float(i % SECTORS) / SECTORS - 0.5)
		var v := Vector3(sin(u), 0.0, -cos(u))
		var h := 67.0 + cos(u * 11.0 + 0.27) * 14.0 + _forms.get_noise_2d(v.x * 311, v.z * 311) * 11.5
		h += _rock.get_noise_2d(v.x * 255, v.z * 255) * 4.5
		far.append(v * 424.0 + Vector3.UP * h)
	for i in SECTORS:
		var a := far[i]
		var b := far[i + 1]
		var c := b * Vector3(1.0, 0.08, 1.0)
		var d := a * Vector3(1.0, 0.08, 1.0)
		_slope(k, a, b, c)
		_slope(k, a, c, d)
	k.rect_xz(-66.0, -66.0, 66.0, 66.0, -0.24, "massif")
	for i in SECTORS:
		for j in HILLS:
			var a := i * (HILLS + 1) + j
			var b := a + HILLS + 1
			_slope(k, base[a], base[b], base[b + 1])
			_slope(k, base[a], base[b + 1], base[a + 1])


func _slope(k: Kit, a: Vector3, b: Vector3, c: Vector3) -> void:
	var n := (b - a).cross(c - a).normalized()
	if n.y < 0.0:
		n = -n
	k.face(PackedVector3Array([a, b, c]), n, "massif")


## A city in groups, leaving stretches of forest between them. Each tower has
## continuous window bands on its facade, a lip above the top floor and a plant room.
func _districts(k: Kit) -> void:
	for district: float in [-2.43, -1.44, -0.72, 0.70, 1.94, 2.87]:
		for j in 12:
			var a := district + _rng.randf_range(-0.25, 0.25)
			var p := Vector3(sin(a), 0, -cos(a)) * _rng.randf_range(64.0, 94.0)
			var w := _rng.randf_range(2.8, 5.1)
			var d := _rng.randf_range(2.3, 5.6)
			var h := _rng.randf_range(4.5, 10.45)
			if j % 7 == 0:
				h *= 1.39
			k.xform = Transform3D(Basis(Vector3.UP, district * 0.5), p)
			k.colour = Color(CITY[_rng.randi_range(0, CITY.size() - 1)])
			k.box(Vector3(0, h * 0.5 - 0.2, 0), Vector3(w, h + 0.6, d), "towers")
			k.colour = Color("4d6981")
			k.box(Vector3(0, h + 0.18, 0), Vector3(w + 0.32, 0.28, d + 0.32), "stone")
			k.box(Vector3(0, h + 0.6, 0), Vector3(w * 0.68, 0.87, d * 0.7), "stone")
			if j % 7 == 0:
				k.box(Vector3(0, h + 2.8, 0), Vector3(0.17, 4.4, 0.17), "stone")
				k.colour = Color("ffc276")
				k.box(Vector3(0, h + 5.0, 0), Vector3.ONE * 0.29, "beacon")
	k.xform = Transform3D.IDENTITY


func _forest(k: Kit) -> void:
	# A belt of firs between the stadium promenades and the city, with taller trees
	# on the mountain side. The skyline stays open above the south end.
	for i in 390:
		var a := TAU * i / 390.0
		var p := Vector3(sin(a), 0.0, -cos(a)) * _rng.randf_range(42.0, 66.0)
		var h := _rng.randf_range(4.0, 9.7)
		_fir(k, p, h)
	for i in 36:
		var p := Vector3(_rng.randf_range(-29.0, 33.0), 0, -_rng.randf_range(28.0, 34.0))
		_fir(k, p, _rng.randf_range(4.2, 9.8))
	for s: float in [-1.0, 1.0]:
		for i in 12:
			_fir(k, Vector3(s * (21.1 + i * 0.93), 0, 18.7 + i % 3), _rng.randf_range(4.5, 8.8))


func _fir(k: Kit, p: Vector3, h: float) -> void:
	var r := h * _rng.randf_range(0.143, 0.207)
	k.colour = Color("463d3c")
	k.box(p + Vector3.UP * (h * 0.17), Vector3(r * 0.26, h * 0.5, r * 0.26), "stone")
	var base := Color(NEEDLES[_rng.randi_range(0, NEEDLES.size() - 1)])
	var lean := Vector3(_rng.randf_range(-0.034, 0.034), 0, _rng.randf_range(-0.034, 0.034))
	# Each ring has six main branches and six shorter ones turned towards
	# the trunk. A slight lean and irregular skirts give the forest a soft edge.
	for j in 4:
		var y := 0.14 + j * 0.184
		var raised := Vector3.UP * (h * y) + lean * h * y
		var tip := p + (Vector3.UP + lean) * (h * (0.572 + j * 0.144))
		var width := r * (1.0 - 0.162 * j)
		var a := _rng.randf() * TAU
		var ring := PackedVector3Array()
		for i in 12:
			var dir := Vector3.RIGHT.rotated(Vector3.UP, a + TAU * i / 12.0)
			var outer := i % 2 == 0
			var height := _rng.randf_range(-0.046, 0.002) if outer else _rng.randf_range(0.054, 0.109)
			var radius := _rng.randf_range(0.83, 1.17) if outer else 0.72
			ring.append(p + raised + dir * width * radius + Vector3.UP * h * height)
		for i in 12:
			var b := ring[i]
			var c := ring[(i + 1) % 12]
			var n := (c - b).cross(tip - b).normalized()
			if n.y < 0.0:
				n = -n
			k.colour = base.lightened(0.041 * j + _rng.randf_range(0.0, 0.038)).darkened((i % 2) * 0.3)
			k.face(PackedVector3Array([b, c, tip]), n, "stone")
