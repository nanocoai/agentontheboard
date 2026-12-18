# SPDX-License-Identifier: Apache-2.0
extends RefCounted
## Sources of the waterfront meshes for build_marina.gd. Dimensions are metres.
## The two views use the same boats, planting, shades, shore and lighthouse at different scales.
const Kit := preload("res://tools/place_kit.gd")
const CREAM := Color("fff1d0")
const PORCELAIN := Color("fffaf1")
const STONE := Color("eac89b")
const COPING := Color("ead8bd")
const BRASS := Color("efbc66")
const BLUE := Color("146682")
const NAVY := Color("18394c")
const CORAL := Color("f35242")
const TEAL := Color("0e9996")
const SEA := -1.25


## [x, z, rotation in degrees, scale] clear of the two courts, usable seats and signs.
static func palms(play: bool) -> Array:
	if play:
		return [[-8.1, -2.0, 70, 0.63], [8.05, -3.0, 190, 0.77], [-9, 3, -25, 0.53], [9, 3, -90, 0.57]]
	return [[-15.25, -23.4, -21, 1.13], [-15.45, -18, 105, 0.81], [-15.4, -7, 64, 1.04],
		[-15.3, 0, 182, 0.85], [-14.65, 9.4, 165, 1.09], [-9.4, 11, -88, 0.72],
		[15.5, -24.8, -85, 0.91], [15.25, -14.1, 95, 0.8], [15.25, -8.9, 78, 1.04],
		[15.3, 1.4, 65, 0.89], [13.8, 10.2, 22, 1.26], [10.6, 11.8, 135, 0.72],
		[8.7, -25.4, 96, 0.65], [-9.2, -25.4, 32, 0.73]]


## [x, z, coral or blue, scale].
static func umbrellas(play: bool) -> Array:
	if play:
		return [[-7.55, -5.18, true, 0.73], [7.55, -5.18, true, 0.73]]
	return [[-15.2, -12.2, true, 0.96], [15.15, -20.0, true, 0.93], [15.15, -4.5, false, 0.98],
		[-11.65, 10.55, false, 0.9], [7.45, 9.5, true, 1.11], [3.94, 9.5, true, 1.01]]


## [x, z, sail, heading, scale]. The first group is tied up alongside the pontoons.
static func boats(play: bool) -> Array:
	if play:
		return [[-6.3, -12.9, 1, 31, 0.56], [5.4, -14.2, 0, -32, 0.53],
			[-13, -18, 0, 45, 0.77], [16, -16, 1, 105, 0.86], [0.5, -21.2, 1, 130, 0.48]]
	return [[-20.35, -12.4, 0, -90, 1.04], [-20.5, -5.25, 1, -92, 0.87],
		[20.35, -11.9, 1, 83, 1.04], [20.6, -21.4, 0, 86, 1.06],
		[-13.6, -35.8, 1, 11, 0.86], [-8.4, -43.0, 0, 146, 0.88],
		[4.9, -37.5, 0, -16, 0.96], [24.1, -40.3, 1, 141, 1.05],
		[-29.7, -27.0, 0, -35, 1.2], [28.4, -5.1, 0, -135, 0.92],
		[-24.4, 7.45, 1, -41, 1.03], [-21.2, 17.1, 0, -142, 1.05]]


static func _box(k: Kit, at: Vector3, size: Vector3, c: Color, m := "paint", yaw := 0.0) -> void:
	k.colour = c
	k.box(at, size, m, yaw)


static func _pole(k: Kit, at: Vector3, radius: float, height: float, col: Color, end := -1.0, n := 12, mat := "paint") -> void:
	k.colour = col
	k.cylinder(at, at + Vector3.UP * height, radius, radius if end < 0.0 else end, mat, n)


static func _post(k: Kit, a: Vector3, b: Vector3, r: float, col: Color, n := 6) -> void:
	k.colour = col
	k.cylinder(a, b, r, r, "paint", n, false)


## Eight-sided plinth with the corners chamfered like a cut piece of travertine.
static func _pier(k: Kit, half_x: float, near_z: float, far_z: float, cut: float, y: float, h: float, col: Color) -> void:
	var w := half_x
	var pts := PackedVector3Array([
		Vector3(-w + cut, y, near_z), Vector3(w - cut, y, near_z), Vector3(w, y, near_z - cut),
		Vector3(w, y, far_z + cut), Vector3(w - cut, y, far_z), Vector3(-w + cut, y, far_z),
		Vector3(-w, y, far_z + cut), Vector3(-w, y, near_z - cut)])
	k.colour = col
	k.face(pts, Vector3.UP, "paint")
	for i in pts.size():
		var a := pts[i]
		var b := pts[(i + 1) % pts.size()]
		var d := Vector3.DOWN * h
		k.quad(a, b, b + d, a + d, (b - a).cross(Vector3.UP).normalized(), "paint")


func promenade() -> Kit:
	var k := Kit.new()
	_pier(k, 16.35, 13.72, -28.7, 2.0, -0.26, 1.85, Color("b7987d"))
	_pier(k, 16.43, 13.8, -28.78, 2.0, -0.56, 0.33, NAVY)
	_pier(k, 16.61, 13.98, -28.96, 2.1, -0.04, 0.26, COPING)
	_pier(k, 16.12, 13.49, -28.47, 1.9, -0.035, 0.04, Color("d9b992"))
	# Service entrance, wooden finger docks and low mooring lamps below the clubhouse.
	_dock(k, Vector3(0, -0.04, -28.5), 0.0, 7.25, 2.76)
	for i in 7:
		_bollard(k, Vector3((i - 3) * 4.1, -0.04, 13.47))
	for side: float in [-1, 1]:
		_dock(k, Vector3(16.4 * side, -0.055, -4.8), -PI * side * 0.5, 2.0, 2.65)
		_dock(k, Vector3(18 * side, -0.07, -2.8), 0.0, 21.0, 1.55)
		for z: float in [-24.7, -16.4, -8.0, 0.0, 8.1]:
			_bollard(k, Vector3(16.25 * side, -0.04, z))
		# A flowering hedge and champagne trim on the two courts.
		for z: int in [-21, -15, -9, -5, 6]:
			_blossoms(k, Vector3(14.03 * side, 0.83, z), 0.55, 5 + absi(z) % 3)
		var cx := 6.0 * side
		for sign_x: float in [-1, 1]:
			for sign_z: float in [-1, 1]:
				var x := cx + sign_x * 4.4
				var z := -13.0 + sign_z * 8.76
				_box(k, Vector3(x, 0.39, z), Vector3(0.15, 0.78, 0.15), NAVY)
				_box(k, Vector3(x, 0.77, z), Vector3(0.16, 0.05, 0.16), BRASS, "bronze")
				_box(k, Vector3(x, 0.084, z - sign_z * 4.08), Vector3(0.09, 0.166, 8.14), BLUE)
				_box(k, Vector3(x, 0.17, z - sign_z * 4.08), Vector3(0.093, 0.02, 8.14), BRASS, "bronze")
			var edge := -13 + sign_x * 8.76
			_box(k, Vector3(cx, 0.08, edge), Vector3(8.84, 0.16, 0.08), BLUE)
			_box(k, Vector3(cx, 0.17, edge), Vector3(8.84, 0.025, 0.09), BRASS, "bronze")
		_box(k, Vector3(cx, 0.015, -23.0), Vector3(8.8, 0.015, 0.12), STONE)
	# Built-in curved planters and the flower bed at the edge of the lounge.
	for p: Array in palms(false):
		_planter(k, Vector3(p[0], -0.04, p[1]), 0.63)
	for p: Array in umbrellas(false):
		var table := Vector3(p[0], -0.042, p[1])
		_bistro(k, table, 0.0)
	for i in 4:
		var x := -6.0 + i * 2.58
		_lounger(k, Vector3(x, -0.04, 10.82), 0.12, BLUE if i % 2 else TEAL)
		_lounger(k, Vector3(x + 0.91, -0.04, 10.82), -0.09, BLUE if i % 2 else TEAL)
	# A white pergola on the clubhouse terrace. Keep its sign and the bar entrance clear.
	for x: float in [8.1, 13.32]:
		for z: float in [5.02, 7.72]:
			_box(k, Vector3(x, 1.36, z), Vector3(0.18, 2.75, 0.18), CREAM)
			_box(k, Vector3(x, 0.16, z), Vector3(0.28, 0.36, 0.28), BLUE)
		_box(k, Vector3(x, 2.84, 6.35), Vector3(0.18, 0.21, 3.15), PORCELAIN)
	for z: float in [5.12, 7.78]:
		_box(k, Vector3(10.7, 2.98, z), Vector3(5.6, 0.18, 0.14), PORCELAIN)
	for i in 18:
		_box(k, Vector3(7.96 + 0.325 * i, 3.13, 6.41), Vector3(0.115, 0.15, 3.33), CREAM)
	_blossoms(k, Vector3(8.68, 3.17, 7.79), 1.75, 27)
	_blossoms(k, Vector3(13.04, 3.21, 7.79), 1.61, 22)
	_blossoms(k, Vector3(-11.5, 2.73, 1.93), 2.84, 24)
	for i in 5:
		_blossoms(k, Vector3(8.15, 2.87 - 0.31 * i, 7.78), 0.54, 10 - i)
		_blossoms(k, Vector3(13.29, 2.96 - 0.23 * i, 7.78), 0.42, 8 - i)
	return k


func arena() -> Kit:
	var k := Kit.new()
	_pier(k, 9.76, 6.68, -6.7, 1.25, -0.53, 1.26, NAVY)
	_pier(k, 9.85, 6.76, -6.78, 1.28, -0.41, 0.14, STONE)
	_pier(k, 9.73, 5.0, -6.6, 1.12, 0.0, 0.44, COPING)
	_box(k, Vector3(0, 0.005, 0), Vector3(13.35, 0.018, 7.2), PORCELAIN)
	# Crowd feet in PadelCrowd.build, 0.55 and 1.1 metres above the slab.
	for row in 2:
		var h := 0.55 * (row + 1)
		var z := -4.12 - 1.05 * row
		_box(k, Vector3(0, h * 0.5, z), Vector3(15.15, h, 1.09), BLUE)
		_box(k, Vector3(0, h - 0.062, z), Vector3(15.3, 0.124, 1.11), CREAM)
		_box(k, Vector3(0, h - 0.17, z + 0.55), Vector3(15.12, 0.026, 0.02), BRASS, "bronze")
	_box(k, Vector3(0, -0.21, 4.94), Vector3(15.1, 0.39, 0.23), BLUE)
	# Teak boards under the glass, a line of brass and a striped apron between the court and the front row.
	_box(k, Vector3(0, 0, 4.15), Vector3(15.2, 0.02, 1.68), Color("f5e3d2"), "timber")
	for s: float in [-1.0, 1.0]:
		_box(k, Vector3(s * 7.4, 0.007, 0), Vector3(1.92, 0.021, 6.6), Color("f5e3d2"), "timber")
		_box(k, Vector3(s * 6.48, 0.022, 0), Vector3(0.044, 0.024, 6.62), BRASS, "bronze")
		_box(k, Vector3(s * 3.84, 0.026, 3.43), Vector3(7.68, 0.04, 0.19), NAVY)
		_box(k, Vector3(s * 3.84, 0.027, 3.38), Vector3(7.68, 0.042, 0.026), BRASS, "bronze")
		_box(k, Vector3(s * 3.84, 0.026, 4.88), Vector3(7.68, 0.04, 0.18), BLUE)
		_box(k, Vector3(s * 3.84, 0.027, 4.85), Vector3(7.68, 0.042, 0.024), BRASS, "bronze")
		_bistro(k, Vector3(8.82 * s, 0.0, 0.5), 0.0)
		for i in 4:
			_box(k, Vector3(s * 5.8, 0.027, 3.64 + i * 0.31), Vector3(2.7, 0.018, 0.1), CREAM, "paint", s * 0.08)
	for p: Array in palms(true):
		_planter(k, Vector3(p[0], 0, p[1]), 0.49)
	for s: float in [-1.0, 1.0]:
		_dock(k, Vector3(s * 8.5, 0, -5.84), 0, 4.15, 1.31)
	return k


## The five instanced parts of PadelCrowd. Only change what each instance draws. Its moving arms, gaze,
## colours, signs and cheers still come from the match. A white surface takes the colour of the whole instance.
func fans() -> Dictionary:
	var head := Kit.new()
	head.colour = Color.WHITE
	head.sphere(Vector3.ZERO, 0.21, "paint", 1, Vector3(1.17, 1, 0.77))
	head.colour = Color("132b3d")
	head.sphere(Vector3(0, 0.012, 0.088), 0.167, "paint", 1, Vector3(1.21, 0.93, 0.43))
	for side: float in [-1, 1]:
		head.colour = Color("305675")
		head.cylinder(Vector3(0.197 * side, 0, 0), Vector3(0.256 * side, 0, 0), 0.095, 0.082, "paint", 8)
		head.colour = Color("75ddd6")
		head.cylinder(Vector3(0.248 * side, 0, 0), Vector3(0.264 * side, 0, 0), 0.062, 0.054, "paint", 8)
	var shirt := Kit.new()
	_pole(shirt, Vector3(0, -0.11, 0), 0.18, 0.32, Color.WHITE, 0.217)
	shirt.sphere(Vector3(0, 0.21, 0), 0.21, "paint", 1, Vector3(1.04, 0.56, 1))
	_pole(shirt, Vector3(0, -0.19, 0), 0.169, 0.106, Color("284262"), 0.18)
	_pole(shirt, Vector3(0, 0.3, 0), 0.112, 0.087, Color("284262"))
	for side: float in [-1, 1]:
		var p := Vector3(0.103 * side, -0.59, 0)
		_pole(shirt, p + Vector3.UP * 0.077, 0.063, 0.355, Color("365775"))
		shirt.colour = Color.WHITE
		shirt.sphere(p + Vector3(0, 0.082, 0.03), 0.11, "paint", 0, Vector3(0.88, 0.79, 1.34))
	var visor := Kit.new()
	visor.sphere(Vector3(0, 0.129, -0.016), 0.22, "paint", 1, Vector3(1.02, 0.42, 0.95))
	visor.sphere(Vector3(0, 0.039, 0.122), 0.213, "paint", 1, Vector3(1.18, 0.081, 0.78))
	var arm := Kit.new()
	_pole(arm, Vector3(0, -0.17, 0), 0.06, 0.39, Color.WHITE, 0.079, 8)
	_pole(arm, Vector3(0, -0.124, 0), 0.067, 0.051, BLUE, 0.069, 8)
	arm.colour = Color.WHITE
	arm.sphere(Vector3(0, -0.225, 0), 0.084, "paint", 0)
	return {"body": shirt, "visor": visor, "helmet": head, "arm": arm}


static func _bollard(k: Kit, p: Vector3) -> void:
	_pole(k, p, 0.115, 0.64, NAVY, 0.095)
	_pole(k, p + Vector3.UP * 0.52, 0.112, 0.122, PORCELAIN, 0.11, 10, "lamp")
	_pole(k, p + Vector3.UP * 0.64, 0.1, 0.03, BRASS, 0.06)


func _dock(k: Kit, p: Vector3, yaw: float, length: float, width: float) -> void:
	k.xform = Transform3D(Basis(Vector3.UP, yaw), p)
	_box(k, Vector3(0, -0.2, -length * 0.5), Vector3(width, 0.32, length), Color("ad8163"))
	_box(k, Vector3(0, -0.068, -length * 0.5), Vector3(width, 0.096, length), Color("f4ce98"), "timber")
	var gaps := maxi(1, roundi(length / 3.4))
	for side: float in [-1, 1]:
		_box(k, Vector3(side * width * 0.485, -0.06, -length * 0.5), Vector3(0.11, 0.12, length + 0.04), CREAM)
		for i in gaps + 1:
			var at := Vector3(side * width * 0.52, -1.38, -length * i / gaps)
			_pole(k, at, 0.095, 1.76, Color("72432d"), 0.1, 8)
			_pole(k, at + Vector3.UP * 1.67, 0.116, 0.101, PORCELAIN, 0.09, 8)
	k.xform = Transform3D.IDENTITY


static func _bistro(k: Kit, at: Vector3, yaw: float) -> void:
	k.xform = Transform3D(Basis(Vector3.UP, yaw), at)
	_pole(k, Vector3.ZERO, 0.24, 0.68, NAVY, 0.05)
	_pole(k, Vector3.UP * 0.69, 0.53, 0.065, CREAM, 0.53, 18)
	for side: float in [-1, 1]:
		var p := Vector3(0, 0, side * 0.81)
		_pole(k, p, 0.2, 0.4, STONE, 0.16)
		_pole(k, p + Vector3.UP * 0.4, 0.25, 0.07, BLUE)
		_box(k, p + Vector3(0, 0.62, side * 0.25), Vector3(0.41, 0.43, 0.06), BLUE)
	k.xform = Transform3D.IDENTITY


static func _lounger(k: Kit, pos: Vector3, yaw: float, canvas: Color) -> void:
	k.xform = Transform3D(Basis(Vector3.UP, yaw), pos)
	_box(k, Vector3(0, 0.19, 0), Vector3(0.68, 0.24, 1.84), Color("ad7951"))
	_box(k, Vector3(0, 0.36, 0.32), Vector3(0.62, 0.12, 1.22), PORCELAIN)
	k.colour = canvas
	k.box_basis(Transform3D(Basis(Vector3.RIGHT, 0.59), Vector3(0, 0.59, -0.65)), Vector3(0.63, 0.13, 0.86), "paint")
	_box(k, Vector3(0, 0.44, 0.29), Vector3(0.59, 0.046, 0.37), canvas)
	for x: float in [-0.22, 0, 0.22]:
		k.colour = CREAM
		k.box_basis(Transform3D(Basis(Vector3.RIGHT, 0.59), Vector3(x, 0.648, -0.611)), Vector3(0.09, 0.015, 0.86), "paint")
		_box(k, Vector3(x, 0.467, 0.29), Vector3(0.09, 0.014, 0.37), CREAM)
	k.xform = Transform3D.IDENTITY


static func _planter(k: Kit, pos: Vector3, r: float) -> void:
	_pole(k, pos, r, 0.36, PORCELAIN, r, 16)
	_pole(k, pos + Vector3.UP * 0.24, r + 0.016, 0.07, TEAL, r + 0.016, 16)
	_pole(k, pos + Vector3.UP * 0.35, r + 0.025, 0.044, CREAM, r + 0.025, 16)
	_pole(k, pos + Vector3.UP * 0.4, r * 0.87, 0.04, Color("624434"))
	for i in 11:
		var d := Vector3(cos(i * 2.4), 0, sin(i * 2.4))
		k.colour = Color("33886c") if i % 3 else Color("7fba58")
		k.sphere(pos + d * r * 0.65 + Vector3.UP * 0.49, r * 0.33, "paint", 0, Vector3(1, 1.4, 1))
		if i % 2:
			k.colour = Color("ef6396") if i % 3 else PORCELAIN
			k.sphere(pos + d * r * 0.7 + Vector3.UP * 0.7, 0.11, "paint", 0)


static func _blossoms(k: Kit, p: Vector3, spread: float, count: int) -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 149 + count
	for i in count:
		var q := p + Vector3(rng.randf_range(-0.5, 0.5) * spread, rng.randf_range(-0.2, 0.14), rng.randf_range(-0.3, 0.28))
		k.colour = Color("237450") if i % 2 else Color("59934a")
		k.sphere(q, rng.randf_range(0.18, 0.33), "paint", 0, Vector3(1.16, 1.05, 0.98))
		for j in 3:
			k.colour = [Color("bc2169"), Color("fa498b"), Color("f98bb2"), Color("e12b62")][rng.randi_range(0, 3)]
			k.sphere(q + Vector3((j - 1) * 0.11, j * 0.14 - 0.07, 0.22 - 0.075 * j),
				rng.randf_range(0.072, 0.142), "paint", 0)


## A curved trunk, rough rings and radiating fronds. One shared mesh hung at different angles around the quay.
func palm() -> Kit:
	var k := Kit.new()
	var rng := RandomNumberGenerator.new()
	rng.seed = 835
	var last := Vector3.ZERO
	for i in 20:
		var t := (i + 1) * 0.05
		var at := Vector3(0.82 * t * t, 5.42 * t, 0.18 * t)
		var r := lerpf(0.194, 0.128, sqrt(t)) + 0.05 * pow(t, 9)
		k.colour = Color("a67552").lerp(Color("dfad72"), rng.randf() * 0.64)
		k.cylinder(last, at, r + 0.015, r + 0.03, "paint", 7, false)
		k.colour = Color("725035")
		k.cylinder(at - Vector3.UP * 0.054, at, r + 0.031, r + 0.041, "paint", 7, false)
		last = at
	for i in 18:
		var a := i * 2.39996
		var horizontal := Vector3(cos(a), 0, sin(a))
		var side := horizontal.cross(Vector3.UP)
		var rise := float(i) / 17.0
		var length := rng.randf_range(2.3, 3.2) * (1.0 - 0.29 * rise)
		var colour := Color("125539").lerp(Color("95bd36"), rise * 0.82)
		var base := last + Vector3(0, 0.11 * rise, 0)
		for j in 11:
			var t := (j + 1) / 11.0
			var tip := last + length * (horizontal * t + Vector3.UP * (1.18 * t - (1.68 - 1.3 * rise) * t * t))
			var width := 0.41 * sin(PI * pow(t * 0.976, 0.93))
			var axis := (tip - base).normalized()
			var normal := side.cross(axis)
			for s: float in [-1, 1]:
				var q := side * s + axis * 0.83 - normal * (0.35 + rng.randf() * 0.46)
				var axis_n := (normal + side * 0.43 * s).normalized()
				k.colour = colour.lerp(Color("c1db4b"), (0.15 + s * 0.1) * rng.randf() + t * 0.12)
				k.quad(base, tip, tip.lerp(base, 0.28) + q * width * 0.84, base + q * width * 0.99,
					axis_n, "leaf")
				k.colour = colour.lerp(Color("c6da6b"), 0.21)
				k.quad(base, tip, tip + side * s * 0.015, base + side * s * 0.015, normal, "leaf")
			base = tip
	for i in 8:
		k.colour = Color("997231") if i % 3 else Color("9eb02c")
		k.sphere(last + Vector3(cos(i) * 0.18, -0.19 + sin(i * 3) * 0.05, sin(i) * 0.18), 0.13, "paint", 0)
	return k


## Creased, striped fabric panels with a curved scallop and white binding on the outer rim.
func parasol(col: Color) -> Kit:
	var k := Kit.new()
	_pole(k, Vector3(0, -0.05, 0), 0.04, 2.97, STONE, 0.036, 9)
	_pole(k, Vector3.UP * 2.89, 0.083, 0.13, BRASS, 0.043, 10)
	for i in 12:
		var a := i * TAU / 12.0
		k.colour = col if i % 2 == 0 else PORCELAIN
		for j in 3:
			var v := a + j * TAU / 36.0
			var w := a + (j + 1) * TAU / 36.0
			var d := Vector3(cos(v), 0, sin(v))
			var e := Vector3(cos(w), 0, sin(w))
			var p := d * 1.38 + Vector3.UP * (2.29 if j == 0 else 2.33)
			var q := e * 1.38 + Vector3.UP * (2.29 if j == 2 else 2.33)
			var x := d * 0.68 + Vector3.UP * 2.72
			var y := e * 0.68 + Vector3.UP * 2.72
			k.face(PackedVector3Array([Vector3.UP * 2.93, x, y]), (d * 0.28 + Vector3.UP).normalized(), "cloth")
			k.quad(x, y, q, p, (d * 0.58 + Vector3.UP).normalized(), "cloth")
			k.quad(p, q, q - Vector3.UP * (0.12 if j == 2 else 0.24),
				p - Vector3.UP * (0.12 if j == 0 else 0.24), d, "cloth")
	return k


## Racing yacht. Successive cross sections taper to the bow. Each sail bends out from its sheet as it fills.
func sailboat(col: Color) -> Kit:
	var k := Kit.new()
	var sections := [[-3.1, 0.64], [-2.35, 0.91], [-0.8, 1.02], [0.6, 0.97], [1.8, 0.75], [2.85, 0.3], [3.28, 0.03]]
	for i in sections.size() - 1:
		var a: Array = sections[i]
		var b: Array = sections[i + 1]
		for side: float in [-1, 1]:
			var at := Vector3(a[0], 0.60, a[1] * side)
			var to := Vector3(b[0], 0.60, b[1] * side)
			k.colour = CREAM
			k.quad(at, to, Vector3(to.x, 0.60, 0), Vector3(at.x, 0.60, 0), Vector3.UP, "paint")
			for s: Array in [[-0.2, 0.13, col], [0.13, 0.19, NAVY], [0.19, 0.47, PORCELAIN],
					[0.47, 0.54, col], [0.54, 0.60, PORCELAIN]]:
				k.colour = s[2]
				k.quad(_hull(at, s[0]), _hull(to, s[0]), _hull(to, s[1]), _hull(at, s[1]),
					Vector3(0, 0, side), "paint")
			if i < sections.size() - 2:
				_post(k, at, at + Vector3.UP * 0.27, 0.017, PORCELAIN, 4)
				_post(k, at + Vector3.UP * 0.27, to + Vector3.UP * 0.27, 0.012, PORCELAIN, 4)
	_box(k, Vector3(-3.08, 0.33, 0), Vector3(0.07, 0.55, 1.23), PORCELAIN)
	_box(k, Vector3(-0.45, 0.77, 0), Vector3(2.35, 0.4, 1.21), PORCELAIN)
	_box(k, Vector3(-0.31, 0.88, 0), Vector3(1.9, 0.13, 1.25), NAVY)
	_box(k, Vector3(-0.78, 1.02, 0), Vector3(1.61, 0.13, 1.24), PORCELAIN)
	_box(k, Vector3(-2.3, 0.75, 0), Vector3(0.84, 0.3, 1.36), col)
	_pole(k, Vector3(0.32, 0.62, 0), 0.044, 6.48, PORCELAIN, 0.027, 7)
	_post(k, Vector3(0.32, 1.55, 0), Vector3(-2.89, 1.55, 0), 0.045, NAVY)
	_post(k, Vector3(0.32, 6.94, 0), Vector3(-3.07, 0.81, 0), 0.012, Color("938d80"), 4)
	_post(k, Vector3(0.32, 6.44, 0), Vector3(3.26, 0.64, 0), 0.012, PORCELAIN, 4)
	# The broad mainsail carries a contrasting foot and two narrow racing stripes.
	for side: float in [-1, 1]:
		for i in 12:
			var t := i / 12.0
			var u := (i + 1) / 12.0
			k.colour = col if (i in [1, 2, 8] and side < 0) or (i == 3 and side > 0) else PORCELAIN
			for step in 4:
				var x := step * 0.25
				k.quad(_canvas(side, t, x), _canvas(side, t, x + 0.25), _canvas(side, u, x + 0.25),
					_canvas(side, u, x), Vector3(0, 0.1, 1).normalized(), "cloth")
	k.colour = CORAL
	k.face(PackedVector3Array([Vector3(0.3, 7.11, 0), Vector3(-0.5, 6.99, -0.08), Vector3(0.3, 6.77, 0)]), Vector3.BACK, "cloth")
	# A soft contact shadow and a little wash around the hull.
	k.colour = Color(0.02, 0.22, 0.3, 0.35)
	_ellipse(k, Vector3(0.28, 0.11, -0.32), 3.52, 1.26)
	for s: float in [-1, 1]:
		k.colour = Color(0.93, 1, 1, 0.66)
		_ellipse(k, Vector3(-0.58, 0.09, s * 0.99), 1.49, 0.055)
	return k


static func _hull(pt: Vector3, y: float) -> Vector3:
	var w := 0.72 + y * 0.47
	return Vector3(pt.x * (0.967 + y * 0.055), y, pt.z * w)


static func _canvas(side: float, t: float, u: float) -> Vector3:
	var x := (1.0 - t) * (0.07 + u * 3.03)
	return Vector3(0.32 + x * side, lerpf(1.61, 6.9, t) if side < 0 else
		lerpf(0.87 + 0.36 * (1.0 - u), 6.38, t), sin(u * PI) * 0.36 * sin((0.15 + t * 0.85) * PI))


static func _ellipse(k: Kit, pt: Vector3, x: float, z: float) -> void:
	var edge := PackedVector3Array()
	for i in 16:
		var a := TAU * i / 16.0
		edge.append(pt + Vector3(cos(a) * x, 0, sin(a) * z))
	k.face(edge, Vector3.UP, "waterline")


## Sails, hulls and the striped beacon in a single surface for marina_glints.gdshader.
func glints(play: bool, beacon: Transform3D) -> Kit:
	var k := Kit.new()
	for t: Array in boats(play):
		k.xform = Transform3D(Basis(Vector3.UP, deg_to_rad(t[3])).scaled(Vector3.ONE * t[4]), Vector3(t[0], 0, t[1]))
		k.colour = NAVY
		k.quad(Vector3(-3, 0.02, 0), Vector3(3.12, 0.02, 0), Vector3(2.83, 0.77, 0),
			Vector3(-2.9, 0.77, 0), Vector3.BACK, "paint")
		for side: float in [-1, 1]:
			for i in 8:
				var a := i / 8.0
				var b := (i + 1) / 8.0
				k.colour = (CORAL if t[2] else NAVY) if i in [1, 5] else PORCELAIN
				k.quad(_canvas(side, a, 0), _canvas(side, a, 1), _canvas(side, b, 1), _canvas(side, b, 0),
					Vector3.BACK, "paint")
	k.xform = Transform3D(beacon.basis, Vector3(beacon.origin.x, 0, beacon.origin.z))
	for i in 10:
		var a := float(i)
		var w := 2.7 if i == 0 else 1.1
		k.colour = CORAL if i in [3, 5, 9] else PORCELAIN
		k.quad(Vector3(-w, a, 0), Vector3(w, a, 0), Vector3(w, a + 1, 0), Vector3(-w, a + 1, 0),
			Vector3.BACK, "paint")
	return k


func lighthouse() -> Kit:
	var k := Kit.new()
	var rng := RandomNumberGenerator.new()
	rng.seed = 57
	for i in 24:
		var a := i * 2.4
		var r := rng.randf_range(2.1, 3.5)
		k.colour = [Color("997e66"), Color("b59d8f"), Color("cac1ac"), Color("857c73")][i % 4]
		k.sphere(Vector3(cos(a) * r, -0.13, sin(a) * r), rng.randf_range(0.56, 1.04),
			"paint", 0, Vector3(1, 1.04, 1.1), 0.35, rng)
	_pole(k, Vector3.DOWN, 3.05, 2.02, Color("b4977f"), 2.65, 24)
	_pole(k, Vector3.UP, 2.76, 0.22, PORCELAIN, 2.76, 24)
	var red := Color("dc4936")
	for i in 6:
		_pole(k, Vector3.UP * (1.22 + i * 0.92), 1.26 - i * 0.075, 0.92,
			PORCELAIN if i < 2 or i % 2 else red, 1.185 - i * 0.075, 22)
	_box(k, Vector3(0, 1.92, 1.19), Vector3(0.51, 1.34, 0.1), BLUE)
	for i in 3:
		_box(k, Vector3(0, 3.4 + i * 1.12, 1.1 - i * 0.09), Vector3(0.21, 0.43, 0.11), NAVY)
	_pole(k, Vector3.UP * 6.74, 0.83, 0.42, PORCELAIN, 1.42, 26)
	_pole(k, Vector3.UP * 7.16, 1.42, 0.13, NAVY, 1.42, 26)
	_pole(k, Vector3.UP * 7.29, 0.75, 1.25, CREAM, 0.75, 14, "lamp")
	for i in 16:
		var a := i * TAU / 16
		var b := (i + 1) * TAU / 16
		var v := Vector3(cos(a), 0, sin(a))
		var pos := v * 1.34 + Vector3.UP * 7.29
		_pole(k, pos, 0.026, 0.62, NAVY, 0.026, 5)
		_post(k, pos + Vector3.UP * 0.62, Vector3(1.34 * cos(b), 7.91, 1.34 * sin(b)), 0.036, NAVY)
		if i % 2 == 0:
			_pole(k, v * 0.75 + Vector3.UP * 7.29, 0.055, 1.28, NAVY, 0.055, 6)
	_pole(k, Vector3.UP * 8.54, 1.14, 0.17, NAVY, 1.14, 20)
	_pole(k, Vector3.UP * 8.71, 1.2, 0.89, red, 0.16, 24)
	_pole(k, Vector3.UP * 9.49, 0.07, 1.05, BRASS, 0.04, 8)
	return k


## Hills wrap the bay. The stepped town follows the ridge so lower terraces can still see the sea.
func coast() -> Kit:
	var k := Kit.new()
	var rng := RandomNumberGenerator.new()
	rng.seed = 9217
	for band in 2:
		var ring := 104.0 + band * 33.0
		for i in 24:
			var a := i * TAU / 24.0
			var h := rng.randf_range(7, 16) + 7.0 * band
			var p := Vector3(ring * cos(a), -7, ring * sin(a))
			k.colour = Color("3e7c88") if band == 0 else Color("5f83a9")
			k.sphere(p, 1, "paint", 1, Vector3(27, h, 24), 0.19, rng)
	for i in 36:
		var x := (i - 18) * 2.2
		var z := -50.0 - cos(i * 0.37) * 4.0 - 0.36 * x
		k.colour = [Color("d5a67b"), Color("956d53"), Color("ae9168")][i % 3]
		k.sphere(Vector3(x, -1.04, z), 1.0, "paint", 0, Vector3(3.5, 2.49, 4.1), 0.36, rng)
		k.colour = Color("497e4d")
		k.sphere(Vector3(x, 0.58, z - 3.78), 1.0, "paint", 0, Vector3(3.6, 2.4, 3.8))
		# Retaining wall along the shore, broken by natural rock and inset landings.
		if i % 9 >= 6:
			continue
		var angle := atan(0.36 - 1.48 * sin(i * 0.37) / 2.2)
		var landing := Vector3(x, 0.59, z + 1.48)
		_box(k, landing, Vector3(3.38, 2.6, 3.92), Color("c69a77"), "paint", angle)
		_box(k, landing + Vector3.UP * 1.24, Vector3(3.53, 0.28, 4.25), CREAM, "paint", angle)
		if i % 3 == 1:
			_pole(k, landing + Vector3.UP * 1.18, 0.069, 1.83, NAVY, 0.052, 6)
			_pole(k, landing + Vector3.UP * 3.0, 0.24, 0.48, CREAM, 0.21, 6, "lamp")
			_pole(k, landing + Vector3.UP * 3.47, 0.28, 0.18, NAVY, 0.03, 6)
	for row in 4:
		for i in 13:
			var x := -37.0 + i * 6.45 + rng.randf_range(-1, 1)
			var z := -54.0 - row * 5.4 - x * 0.37 - sin(i * 0.74) * 3.7
			var elev := 1.5 + row * 3.02 + rng.randf_range(-0.8, 0.8)
			var pos := Vector3(x, elev, z)
			k.colour = Color("679747").lerp(Color("18493e"), rng.randf())
			k.sphere(pos - Vector3.UP * 4.27, 1, "paint", 0, Vector3(7.1, 4.8, 6.25))
			if i == 4 and row == 2:
				_chapel(k, pos)
			elif (i + row * 2) % 5 != 0:
				_villa(k, pos, rng)
			for j in 2:
				var at := pos + Vector3(rng.randf_range(1.7, 3.9), 0.22, rng.randf_range(-2.5, 2))
				k.colour = Color("28653e").lerp(Color("163b32"), rng.randf())
				k.sphere(at, 1, "paint", 0, Vector3(0.76, rng.randf_range(2.1, 4.85), 0.76))
	return k


func _villa(k: Kit, p: Vector3, rng: RandomNumberGenerator) -> void:
	k.xform = Transform3D(Basis(Vector3.UP, rng.randf_range(0.04, 0.68)), p)
	var wall := [PORCELAIN, CREAM, Color("f69375"), Color("e1f2ea"), Color("ffbc71")][rng.randi_range(0, 4)] as Color
	var w := rng.randf_range(2.86, 5.25)
	var h := rng.randf_range(2.3, 5.26)
	_box(k, Vector3(0, h * 0.5 - 1.25, 0), Vector3(w, h + 2.52, 3.8), wall)
	_box(k, Vector3(0, h, 0), Vector3(w + 0.22, 0.18, 4.0), PORCELAIN)
	if rng.randf() < 0.7:
		k.colour = Color("b7492e").lerp(Color("ed7445"), rng.randf())
		for s: float in [-1, 1]:
			k.box_basis(Transform3D(Basis(Vector3.RIGHT, s * 0.36), Vector3(0, h + 0.48, s)),
				Vector3(w + 0.47, 0.22, 2.34), "paint")
		_box(k, Vector3(1.0, h + 0.87, 0.32), Vector3(0.4, 1.09, 0.45), wall)
	var shutter := BLUE if int(p.x + p.z) % 2 else Color("1f664b")
	for i in 3:
		var q := Vector3((i - 1) * w * 0.3, h - 1.24, 1.96)
		var light := (i + int(p.x * 3.47)) % 3 != 1
		_box(k, q, Vector3(0.66, 1.09, 0.08), NAVY, "lamp" if light else "paint")
		for sx: float in [-1, 1]:
			_box(k, q + Vector3(0.38 * sx, 0, 0), Vector3(0.14, 1.13, 0.11), shutter)
		_box(k, q - Vector3.UP * 0.54, Vector3(0.93, 0.1, 0.36), PORCELAIN)
		if h > 3.5:
			_box(k, q - Vector3.UP * 2.2, Vector3(0.69, 1.46, 0.08), BLUE)
			if i != 1:
				_box(k, q + Vector3(0, -1.36, 0.25), Vector3(1.02, 0.16, 0.81), CORAL if i else BLUE)
		if i == 1:
			_box(k, q + Vector3(0, -0.59, 0.23), Vector3(w * 0.43, 0.13, 0.76), CREAM)
			_box(k, q + Vector3(0, -0.29, 0.53), Vector3(w * 0.44, 0.074, 0.078), BLUE)
			for sx: float in [-1, 0, 1]:
				_box(k, q + Vector3(sx * w * 0.2, -0.44, 0.53), Vector3(0.065, 0.36, 0.07), BLUE)
	k.xform = Transform3D.IDENTITY


static func _chapel(k: Kit, p: Vector3) -> void:
	_box(k, p + Vector3.UP, Vector3(6, 7, 4.5), PORCELAIN)
	_pole(k, p + Vector3.UP * 4.5, 1.78, 1.72, CREAM, 1.78, 20)
	k.colour = Color("1352a3")
	k.sphere(p + Vector3.UP * 6.15, 1.83, "paint", 2)
	_pole(k, p + Vector3.UP * 7.85, 0.15, 0.62, BRASS, 0.12)
	for i in 5:
		_box(k, p + Vector3((i - 2) * 1.05, 2.9, 2.26), Vector3(0.43, 1.37, 0.07), NAVY, "lamp")
	_box(k, p + Vector3(0, 1.54, 2.25), Vector3(6.1, 0.28, 0.65), BLUE)
	_box(k, p + Vector3(0, 0.48, 2.31), Vector3(1.46, 1.96, 0.23), NAVY)
	_box(k, p + Vector3(2.28, 4.05, 0.3), Vector3(1.31, 7.03, 1.31), PORCELAIN)
	_box(k, p + Vector3(2.28, 6.76, 0.96), Vector3(0.65, 0.96, 0.05), NAVY)
	_pole(k, p + Vector3(2.28, 7.54, 0.3), 0.85, 1.72, CORAL, 0.06)
