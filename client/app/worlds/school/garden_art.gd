# SPDX-License-Identifier: Apache-2.0
extends RefCounted
## The living parts of Butterfly Garden. Each pot, flowering stem, body and hinged wing is a single
## mesh. All colours are vertex colours. No textures are loaded from outside the game.
const COLOURS := [Color("#269fe9"), Color("#ec5f91"), Color("#9261da")]
const LIGHT := [Color("#6dfffa"), Color("#ffd16e"), Color("#ffa8e3")]
const FLOWERS := [Color("#fe6295"), Color("#b27efa"), Color("#ffab48")]
const GLINT := Color("#fff7cb")
const GOLD := Color("#ffb53a")
const SEAM := Color("#3e2255")
const UP := Vector3.UP
const FRONT := Vector3.BACK

var _st := SurfaceTool.new()


func _init() -> void:
	_st.begin(Mesh.PRIMITIVE_TRIANGLES)


func _vertex(v: Vector3, n: Vector3, col: Color) -> void:
	_st.set_normal(n)
	_st.set_color(col)
	_st.add_vertex(v)


func _face(a: Vector3, b: Vector3, c: Vector3, col: Color) -> void:
	_vertex(a, FRONT, col)
	_vertex(b, FRONT, col)
	_vertex(c, FRONT, col)


func _stripe(a: Vector3, b: Vector3, width: float, colour: Color) -> void:
	var n := (b - a).cross(FRONT).normalized() * width * 0.5
	_face(a - n, a + n, b - n, colour)
	_face(b - n, a + n, b + n, colour)


## Lit smooth ellipsoids for petals, porcelain, stems, buds and leaves.
func _egg(centre: Vector3, half: Vector3, ink: Color, frame := Basis(), steps := 10, rings := 6) -> void:
	var north: Array[Vector3] = []
	for lat in rings + 1:
		var t := PI * lat / rings
		var south: Array[Vector3] = []
		for i in steps:
			var a := TAU * i / steps
			south.append(Vector3(sin(t) * cos(a), cos(t), sin(t) * sin(a)))
		if not north.is_empty():
			for i in steps:
				var j := (i + 1) % steps
				var tri: Array = [north[i], south[i], south[j]] if lat < rings else []
				if lat > 1:
					tri.append_array([north[i], south[j], north[j]])
				for p: Vector3 in tri:
					_vertex(centre + frame * (p * half), frame * (p / half).normalized(), ink)
		north = south


func _clay(radius: float, top: float, height: float, y: float, ink: Color) -> void:
	for i in 20:
		var a := TAU * i / 20.0
		var d := TAU * (i + 1) / 20.0
		var va := Vector3(cos(a), 0, sin(a))
		var vd := Vector3(cos(d), 0, sin(d))
		var p := va * radius + UP * y
		var q := vd * radius + UP * y
		var r := vd * top + UP * (y + height)
		var s := va * top + UP * (y + height)
		_vertex(p, va, ink)
		_vertex(q, vd, ink)
		_vertex(r, vd, ink)
		_vertex(r, vd, ink)
		_vertex(s, va, ink)
		_vertex(p, va, ink)
		_vertex(r, UP, ink)
		_vertex(s, UP, ink)
		_vertex(UP * (y + height), UP, ink)


func _mesh(title: String, bright := false) -> MeshInstance3D:
	var m := StandardMaterial3D.new()
	m.roughness = 0.35
	m.vertex_color_use_as_albedo = true
	m.vertex_color_is_srgb = true
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	if bright:
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_st.index()
	var node := MeshInstance3D.new()
	node.name = title
	node.mesh = _st.commit()
	node.material_override = m
	if bright:
		node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return node


func pot() -> MeshInstance3D:
	var glaze := Color("#56c1a5")
	_clay(0.046, 0.048, 0.012, 0, GOLD)
	_clay(0.048, 0.065, 0.08, 0.012, glaze)
	_clay(0.067, 0.068, 0.013, 0.092, GLINT)
	_clay(0.068, 0.067, 0.005, 0.105, GOLD)
	_clay(0.058, 0.058, 0.001, 0.11, Color("#743937"))
	for s: float in [-1.0, 1.0]:
		for k in 8:
			var rot := Basis(FRONT, TAU * k / 8.0)
			_egg(Vector3(0, 0.059, s * 0.059) + rot.y * 0.015, Vector3(0.006, 0.011, 0.004), GLINT, rot, 6, 4)
		_egg(Vector3(0, 0.059, s * 0.061), Vector3(0.011, 0.011, 0.006), GOLD, Basis(), 8, 4)
	return _mesh("Planter")


func flower(i: int) -> MeshInstance3D:
	var ink: Color = FLOWERS[i]
	_egg(UP * 0.118, Vector3(0.0075, 0.144, 0.0075), Color("#59813b"))
	for j in 4:
		var stem := Basis(UP, j * 2.35) * Basis(FRONT, 0.34 + j * 0.13)
		var at := UP * (0.034 + j * 0.027) + stem.x * 0.052
		_egg(at, Vector3(0.078, 0.013, 0.032), Color("#66b759") if j % 2 == 0 else Color("#a3d34c"), stem)
		_egg(at + stem.y * 0.012, Vector3(0.061, 0.002, 0.002), Color("#f0ed76"), stem, 6, 4)
	var bloom := Vector3(0, 0.248, 0)
	var disk := Basis(Vector3.RIGHT, 0.96)
	for row in 2:
		for k in 9:
			var rot := disk * Basis(UP, TAU * (k + row * 0.5) / 9.0) * Basis(FRONT, 0.1 + row * 0.3)
			var at := bloom + rot.x * (0.061 - row * 0.015)
			_egg(at, Vector3(0.057 - row * 0.013, 0.015, 0.029), ink.lightened(0.35 * row + 0.035 * (k % 2)), rot)
	_egg(bloom + disk.y * 0.035, Vector3(0.042, 0.03, 0.042), GOLD, disk)
	for k in 9:
		var rot := disk * Basis(UP, TAU * k / 9.0)
		_egg(bloom + rot.y * 0.058 + rot.x * 0.023, Vector3.ONE * 0.004, GLINT, rot, 6, 4)
	return _mesh("Flower")


## A fan of vein divisions in each of two wing lobes. Each glass cell has three colour stops.
## The inlaid edge and gleaming dots stay legible when the butterfly is only a few pixels wide.
func _lobe(p: Array, tint: Color, core: Color, upper: bool) -> void:
	var points: Array[Vector3] = []
	for i in range(0, p.size() - 1, 3):
		for j in 8:
			var v: Vector2 = (p[i] as Vector2).bezier_interpolate(p[i + 1], p[i + 2], p[i + 3], j / 8.0)
			points.append(Vector3(v.x, v.y, 0))
	points.append(Vector3(p[-1].x, p[-1].y, 0))
	var origin := Vector3(0.03, 0, 0)
	var white := GLINT.lightened(0.6)
	for i in points.size() - 1:
		var a := points[i]
		var b := points[i + 1]
		var q := origin.lerp(a, 0.87)
		var r := origin.lerp(b, 0.87)
		var lit := tint.lightened(0.018 * (i % 5))
		_vertex(origin, FRONT, core)
		_vertex(q, FRONT, lit)
		_vertex(r, FRONT, lit)
		_face(q, a, r, SEAM)
		_face(a, b, r, SEAM)
		if i % 4 == 0:
			var z := FRONT * 0.003
			_stripe(origin + z, q + z, 0.011, tint.darkened(0.48))
		if i % 2 == 1 and i >= 3 and i < points.size() - 3:
			var at := origin.lerp(a, 0.932) + FRONT * 0.006
			_egg(at, Vector3.ONE * (0.019 if i % 4 == 1 else 0.012), white, Basis(), 6, 4)
	# An inset tear of light beside the leading edge.
	if upper:
		_egg(Vector3(0.61, 0.46, 0.006), Vector3(0.114, 0.042, 0.01), white, Basis(FRONT, 0.55), 8, 4)
		_egg(Vector3(0.77, 0.51, 0.006), Vector3(0.04, 0.035, 0.01), white, Basis(), 6, 4)


## Unpainted wings use the same geometry and markings as the finished friends.
func wing(i := -1) -> MeshInstance3D:
	var ink: Color = COLOURS[i] if i >= 0 else Color("#ffeccd")
	var core: Color = LIGHT[i] if i >= 0 else Color("#fdfcfa")
	var lower := ink.lerp(Color("#a347c3"), 0.47) if i >= 0 else Color("#e5dcda")
	_lobe([Vector2(0.03, 0), Vector2(0.18, 0.44), Vector2(0.8, 0.97), Vector2(0.98, 0.8),
		Vector2(1.13, 0.67), Vector2(0.94, 0.22), Vector2(0.77, 0.09),
		Vector2(0.6, -0.06), Vector2(0.29, -0.05), Vector2(0.03, 0)], ink, core, true)
	_lobe([Vector2(0.03, 0), Vector2(0.32, -0.03), Vector2(0.72, -0.006), Vector2(0.75, -0.17),
		Vector2(0.81, -0.46), Vector2(0.61, -0.7), Vector2(0.44, -0.67),
		Vector2(0.21, -0.76), Vector2(0.16, -0.3), Vector2(0.03, 0)], lower, core, false)
	return _mesh("Wing", true)


func body() -> MeshInstance3D:
	_egg(Vector3(0, -0.065, 0), Vector3(0.064, 0.36, 0.066), SEAM)
	_egg(Vector3(0, 0.187, 0.04), Vector3(0.079, 0.088, 0.081), GOLD)
	_egg(Vector3(0, 0.274, 0.04), Vector3.ONE * 0.071, SEAM)
	for s: float in [-1.0, 1.0]:
		var a := Vector3(0, 0.285, 0.02)
		var b := Vector3(s * 0.088, 0.477, 0.02)
		var d := Vector3(s * 0.194, 0.549, 0.02)
		_stripe(a, b, 0.018, SEAM)
		_stripe(b, d, 0.018, SEAM)
		_egg(d, Vector3.ONE * 0.024, GOLD, Basis(), 6, 4)
	return _mesh("Body", true)


func sparkle() -> MeshInstance3D:
	var light := Color("#fff9b1")
	for i in 8:
		var a := TAU * i / 8
		var d := TAU * (i + 1) / 8
		var va := Vector3(cos(a), sin(a), 0)
		var vb := Vector3(cos(d), sin(d), 0)
		_face(Vector3.ZERO, va * (1.0 if i % 2 == 0 else 0.21), vb * (1.0 if i % 2 else 0.21), light)
	return _mesh("Spark", true)
