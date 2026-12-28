# SPDX-License-Identifier: Apache-2.0
class_name SquishyModel
extends Node3D
## All designs use the same round meshes. Only the selected toy is built.
## A part's centre and radii are measured in model space before the toy is squeezed.

const FINISH := preload("res://app/shop/squishies/soft_toy.gdshader")
const CREAM := "fff3d8"
const WHITE := "fffafa"
const EYE := "301d35"
const ROSE := "ff7791"
const BLUSH := "ff93a3"
const LEAF := "90d967"
const GOLD := "ffbd3d"
const DARK := "403244"
const MINT := "83e7bf"
const SKY := "75d9fc"
const LILAC := "bd9aef"
const PINK := "ffa5c2"
const TEAL := "28bca7"
const CHOC := "794840"
const PAIR := [-1.0, 1.0]
var _round := SphereMesh.new()
var _small := SphereMesh.new()
var _pieces: Array[MeshInstance3D] = []
var _blockers: Array[MeshInstance3D] = []
var _extent := AABB()
var _offset := Node3D.new()
var _tiny := false
var _forms: Array[Transform3D] = []
var _paints := PackedColorArray()
var _rest: Array[Transform3D] = []
var _eyes: Array[int] = []
var _flex: Array[int] = []
var _skin: Array[ShaderMaterial] = []
var _glittering := false


func build(id: int) -> void:
	add_child(_offset)
	_round.radius = 1.0
	_round.height = 2.0
	_round.radial_segments = 48
	_round.rings = 26
	_small.radius = 1.0
	_small.height = 2.0
	_small.radial_segments = 20
	_small.rings = 11
	match id:
		0: _mochi()
		1: _boba()
		2: _bee()
		3: _rabbit()
		4: _penguin()
		5: _frog()
		6: _corgi()
		7: _cat()
		8: _narwhal()
		9: _chick()
		10: _koala()
		11: _unicorn()
		12: _whale()
		13: _lion()
		14: _fox()
		15: _pig()
		16: _turtle()
		17: _seal()
		18: _owl()
		19: _octopus()
		20: _dino()
		21: _puppy()
		22: _lamb()
		23: _otter()
	if not _tiny:
		_shade()
	var unit := 2.85 / maxf(_extent.size.x, _extent.size.y)
	_offset.scale = Vector3.ONE * unit
	_offset.position = -_extent.get_center() * unit


## The whole desk version is one instanced mesh per child. Reuse the same
## shapes and colours without creating a viewport or a material per piece.
static func miniature(id: int) -> MultiMesh:
	var source := SquishyModel.new()
	source._tiny = true
	source.build(id)
	var batch := MultiMesh.new()
	batch.transform_format = MultiMesh.TRANSFORM_3D
	batch.use_colors = true
	var sphere := SphereMesh.new()
	sphere.radius = 1.0
	sphere.height = 2.0
	sphere.radial_segments = 14
	sphere.rings = 7
	var paint := StandardMaterial3D.new()
	paint.vertex_color_use_as_albedo = true
	paint.roughness = 0.48
	sphere.material = paint
	batch.mesh = sphere
	batch.instance_count = source._forms.size()
	for i in batch.instance_count:
		batch.set_instance_transform(i, source._offset.transform * source._forms[i])
		batch.set_instance_color(i, source._paints[i].srgb_to_linear())
	source.free()
	return batch


## Restore from bind transforms on every frame. The pupils close as a group
## with their reflections. A soft pulse reaches each petal or ear in turn.
func react(eyes: float, glance: Vector2, flutter: float, lustre: float, clock: float) -> void:
	for first in _eyes:
		var center := _rest[first].origin
		for i in range(first, first + 8):
			var base := _rest[i]
			base.basis = base.basis.scaled(Vector3(1, eyes, 1))
			base.origin.y = center.y + (base.origin.y - center.y) * eyes
			base.origin += Vector3(glance.x, -glance.y * eyes, 0) * 0.024
			_pieces[i].transform = base
	for i in _flex:
		var base := _rest[i]
		var p := base.origin
		var phase := 1.4 * p.y + 1.57 * p.x
		var k := flutter * sin(clock * 12.0 + phase)
		base.basis = Basis(Vector3.BACK, k * 0.17) * base.basis
		base.origin += Vector3(signf(p.x) * k * 0.034, k * 0.068, 0)
		_pieces[i].transform = base
	if lustre > 0 or _glittering:
		_glittering = lustre > 0
		for mat in _skin:
			mat.set_shader_parameter("glitter", Vector2(lustre, clock))


func _flex_last(n := 1) -> void:
	if not _tiny:
		for i in range(_pieces.size() - n, _pieces.size()):
			_flex.append(i)


func _part(c: String, x: float, y: float, z: float, w: float, h: float, d: float, tilt := 0.0, shine := 0.0) -> void:
	var pose := Transform3D(Basis(Vector3.BACK, deg_to_rad(tilt)) * Basis.from_scale(Vector3(w, h, d)), Vector3(x, y, z))
	# The exact bounds of a transformed unit sphere.
	var axes := pose.basis.transposed()
	var r := Vector3(axes.x.length(), axes.y.length(), axes.z.length())
	var bounds := AABB(pose.origin - r, r * 2)
	_extent = bounds if _pieces.is_empty() and _forms.is_empty() else _extent.merge(bounds)
	if _tiny:
		_forms.append(pose)
		_paints.append(Color(c))
		return
	_rest.append(pose)
	var m := MeshInstance3D.new()
	m.mesh = _round if maxf(w, h) > 0.27 else _small
	m.transform = pose
	m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var material := ShaderMaterial.new()
	material.shader = FINISH
	material.set_shader_parameter("colour", Color(c))
	material.set_shader_parameter("gloss", shine)
	material.set_shader_parameter("piece", m.transform)
	m.material_override = material
	_offset.add_child(m)
	_pieces.append(m)
	if w + h >= 0.23:
		_blockers.append(m)
	if maxf(w, h) > 0.49:
		_skin.append(material)


func _shade() -> void:
	for p in _pieces:
		var near_parts: Array[MeshInstance3D] = []
		for other in _blockers:
			if other != p and other.position.z > p.position.z - p.scale.z * 0.45:
				near_parts.append(other)
		near_parts.sort_custom(func(a: MeshInstance3D, b: MeshInstance3D) -> bool:
			return a.position.distance_to(p.position) - a.scale.length() * 0.45 < b.position.distance_to(p.position) - b.scale.length() * 0.45)
		var centers := PackedVector3Array()
		var radii := PackedVector3Array()
		centers.resize(6)
		radii.resize(6)
		for i in mini(6, near_parts.size()):
			var other := near_parts[i]
			centers[i] = other.position
			var axes := other.transform.basis.transposed()
			radii[i] = Vector3(axes.x.length(), axes.y.length(), axes.z.length())
		var m := p.material_override as ShaderMaterial
		m.set_shader_parameter("centers", centers)
		m.set_shader_parameter("radii", radii)
		m.set_shader_parameter("contacts", mini(6, near_parts.size()))


func _ball(c: String, x: float, y: float, z: float, r: float) -> void:
	_part(c, x, y, z, r, r, r)


func _body(c: String) -> void:
	_part(c, 0, -0.06, 0, 1.03, 0.96, 0.84)


func _belly(c := CREAM) -> void:
	_part(c, 0, -0.44, 0.59, 0.61, 0.51, 0.27)


func _paws(c: String, toes := true) -> void:
	for s: float in PAIR:
		_part(c, s * 0.58, -0.37, 0.66, 0.23, 0.15, 0.2, 22 * s)
		_flex_last(1)
		if toes:
			_part(c, s * 0.53, -0.76, 0.45, 0.26, 0.24, 0.26, -25 * s)


func _eye(x: float, y: float, z: float, k := 1.0) -> void:
	if not _tiny:
		_eyes.append(_pieces.size())
	_part(EYE, x, y, z, 0.151 * k, 0.17 * k, 0.097 * k, 0, 0.88)
	var glint := Vector3(x - 0.043 * k, y + 0.058 * k, z + 0.087 * k)
	_ball(WHITE, glint.x, glint.y, glint.z, 0.034 * k)
	for i in 5:
		var angle := TAU * i / 5
		_part(WHITE, glint.x + sin(angle) * 0.026 * k, glint.y + cos(angle) * 0.026 * k, glint.z,
			0.016 * k, 0.029 * k, 0.011 * k, -rad_to_deg(angle))
	_ball("ffd9dc", x + 0.054 * k, y - 0.046 * k, z + 0.084 * k, 0.021 * k)


func _face(y := 0.15, spread := 0.395, z := 0.759, smile_z := 0.85, eyes := true) -> void:
	for s: float in PAIR:
		if eyes:
			_eye(s * spread, y, z)
		_part(BLUSH, s * (spread + 0.16), y - 0.175, z - 0.064, 0.125, 0.074, 0.049)
	_smile(y - 0.096, smile_z)


func _smile(y: float, z: float) -> void:
	_part("73213e", 0, y - 0.004, z, 0.139, 0.113, 0.051)
	_shape_top(false)
	_part("ff798c", 0, y - 0.065, z + 0.039, 0.089, 0.046, 0.021)


# Curve the lip into a smile, or taper a round form into a soft bubble tea cup.
func _shape_top(cup: bool) -> void:
	if _tiny:
		return
	var last := _pieces.back() as MeshInstance3D
	var arr := last.mesh.surface_get_arrays(0)
	var vertices: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var normals: PackedVector3Array = arr[Mesh.ARRAY_NORMAL]
	for i in vertices.size():
		var pos := vertices[i]
		if cup:
			var taper := 0.935 + pos.y * 0.082
			var width := pow(maxf(0.00001, 1 - pos.y*pos.y), -0.335) * taper
			pos.x *= width
			pos.z *= width
			normals[i] = Vector3(pos.x, pow(absf(pos.y), 4.0) * signf(pos.y) - 0.04, pos.z).normalized()
		elif pos.y > 0:
			pos.y = pos.y * 0.21 + 0.46 * pos.x * pos.x
		else:
			pos.y += 0.46 * pos.x * pos.x
		vertices[i] = pos
	arr[Mesh.ARRAY_VERTEX] = vertices
	arr[Mesh.ARRAY_NORMAL] = normals
	var reshaped := ArrayMesh.new()
	reshaped.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	last.mesh = reshaped


func _heart(x: float, y: float, z: float, k: float, c := ROSE) -> void:
	for s: float in PAIR:
		_part(c, x + s * 0.057 * k, y, z, 0.099 * k, 0.153 * k, 0.074 * k, -42 * s)


func _flower(x: float, y: float, z: float, k: float, c := WHITE) -> void:
	for i in 5:
		var a := TAU * i / 5
		_ball(c, x + sin(a) * 0.136 * k, y + cos(a) * 0.136 * k, z, 0.105 * k)
	_ball(GOLD, x, y, z + 0.076 * k, 0.104 * k)


func _leaf(x: float, y: float, z: float, k: float) -> void:
	for s: float in PAIR:
		_part(LEAF if s > 0 else "6fc672", x + s * 0.135 * k, y, z, 0.095 * k, 0.204 * k, 0.084 * k, -56 * s)


func _round_ears(c: String, inner: String, x := 0.69, y := 0.67, k := 1.0) -> void:
	for s: float in PAIR:
		_ball(c, s * x, y, 0.03, 0.365 * k)
		_part(inner, s * x, y, 0.299 * k, 0.222 * k, 0.222 * k, 0.112 * k)
		_flex_last(2)


func _ears(c: String, inner: String) -> void:
	for s: float in PAIR:
		_part(c, s * 0.642, 0.695, 0.0, 0.319, 0.48, 0.275, -26 * s)
		_part(inner, s * 0.68, 0.757, 0.21, 0.17, 0.28, 0.09, -25 * s)
		_flex_last(2)


func _nose(c := DARK, y := 0.042, z := 0.945) -> void:
	_part(CREAM, 0, y - 0.06, z - 0.135, 0.31, 0.206, 0.175)
	_part(c, 0, y, z + 0.047, 0.108, 0.073, 0.067, 0, 0.6)
	_part("a25459", 0, y - 0.104, z + 0.024, 0.075, 0.025, 0.027)


func _horn(x: float, y: float, z: float, c: String) -> void:
	for i in 5:
		var r := 0.177 - 0.027 * i
		_part(c if i % 2 == 0 else "ffe7aa", x, y + 0.114 * i, z, r, 0.14 - 0.012 * i, r, -14.0)


func _mochi() -> void:
	_body(PINK)
	_belly()
	_paws(PINK)
	_face()
	_heart(0, -0.48, 0.87, 1.0)
	for s: float in PAIR:
		for a in [0.0, 35.0, 69.0]:
			var rad := deg_to_rad(a)
			_part("ff7794", s * (0.41 + cos(rad) * 0.69), 0.02 + sin(rad) * 0.745, -0.057, 0.335, 0.16, 0.156, a * s)
			_flex_last()
		for i in 3:
			_ball("e36683", s * (0.55 + 0.06 * cos(i * 2.1)), -0.025 + 0.035 * sin(i * 2.1), 0.749, 0.012)
	_part("fa5575", 0.275, 0.875, 0.188, 0.285, 0.28, 0.255, -26)
	_leaf(0.34, 1.101, 0.286, 0.82)
	for i in 4:
		_part("ffc38c", 0.17 + i % 2 * 0.16, 0.88 + (i / 2) * 0.091, 0.438 - (i / 2) * 0.019, 0.017, 0.028, 0.02)


func _boba() -> void:
	for s: float in PAIR:
		_ball(DARK, 0.576 * s, 0.8, -0.05, 0.295)
	_part(CREAM, 0, 0.4, 0, 0.83, 0.637, 0.692)
	for s: float in PAIR:
		_part("493347", 0.38 * s, 0.506, 0.571, 0.226, 0.158, 0.1, -31 * s)
		_eye(s * 0.355, 0.512, 0.634, 0.84)
		_part(BLUSH, s * 0.529, 0.316, 0.54, 0.097, 0.061, 0.04)
	_part(EYE, 0, 0.439, 0.686, 0.07, 0.043, 0.049)
	_smile(0.319, 0.698)
	_part("f8bb7b", 0, -0.536, 0, 0.887, 0.655, 0.876)
	_shape_top(true)
	_part(MINT, 0, 0.057, 0, 0.948, 0.185, 0.878)
	_shape_top(true)
	for x in [-0.387, 0.59]:
		_part(MINT, x, -0.093, 0.65 if x > 0 else 0.755, 0.108, 0.16, 0.073)
	for s: float in PAIR:
		_part(DARK, s * 0.424, 0.145, 0.788, 0.178, 0.144, 0.169, 26 * s)
	for i in 6:
		_part(MINT if i % 2 == 0 else WHITE, 0.714 + i * 0.048, 0.16 + i * 0.116, 0.11, 0.079, 0.104, 0.079, -23)
	for i in 7:
		var x := -0.579 + i * 0.193
		var y := -0.486 - (i % 2) * 0.212 - 0.165 * (1.0 - absf(x))
		var t := (y + 0.536) / 0.655
		var r := pow(1.0 - t * t, 0.165) * (0.935 + t * 0.082) * 0.876
		var z := sqrt(maxf(0.001, r*r - x*x))
		_ball("502f37", x, y, z - 0.015, 0.104)
		_flex_last()


func _bee() -> void:
	_body("ffce48")
	for s: float in PAIR:
		_part("ccfaff", s * 0.77, 0.56, -0.32, 0.347, 0.551, 0.238, -51 * s)
		_flex_last()
		_part(CHOC, s * 0.28, 0.91, 0.01, 0.043, 0.28, 0.05, -22 * s)
		_ball(CHOC, s * 0.39, 1.134, 0.01, 0.115)
	_part("734246", 0, -0.335, 0, 1.021, 0.145, 0.846)
	_part("734246", 0, -0.711, 0, 0.82, 0.155, 0.666)
	_face(0.2)
	_flower(0.53, 0.676, 0.416, 0.94)


func _rabbit() -> void:
	for s: float in PAIR:
		_part(CREAM, 0.435 * s, 1.038, 0.0, 0.237, 0.59, 0.243, -14 * s)
		_part(PINK, 0.454 * s, 1.11, 0.19, 0.128, 0.395, 0.096, -14 * s)
		_flex_last(2)
	_body(CREAM)
	_face()
	_part("ff9036", 0, -0.525, 0.824, 0.211, 0.435, 0.202, -56)
	_leaf(0.33, -0.31, 0.909, 0.688)
	_paws(CREAM)


func _penguin() -> void:
	_body("8274c4")
	_part("fff5ff", 0, -0.175, 0.466, 0.814, 0.804, 0.453)
	for s: float in PAIR:
		_eye(0.398 * s, 0.128, 0.825)
		_part(BLUSH, 0.524 * s, -0.07, 0.811, 0.119, 0.071, 0.04)
		_part(GOLD, 0.422 * s, -0.91, 0.428, 0.26, 0.142, 0.283, 12 * s)
		_part("7462ab", s * 0.94, -0.3, 0.01, 0.18, 0.397, 0.25, 26 * s)
		_flex_last()
	_part("ff9e3d", 0, -0.028, 0.936, 0.179, 0.106, 0.149)
	_part(PINK, 0, 0.786, -0.025, 0.687, 0.365, 0.626)
	_part("ffd9ed", 0, 0.676, -0.002, 0.837, 0.119, 0.717)
	_ball(WHITE, 0.0, 1.187, 0, 0.202)


func _frog() -> void:
	_body("a6de69")
	_belly("eeffaf")
	for s: float in PAIR:
		_ball("a6de69", s * 0.537, 0.652, 0.061, 0.452)
		_ball("fffadb", s * 0.552, 0.68, 0.334, 0.269)
		_eye(s * 0.551, 0.694, 0.566, 1.08)
		_part(BLUSH, s * 0.59, 0.245, 0.647, 0.138, 0.077, 0.06)
	_smile(0.21, 0.815)
	_paws("a6de69")
	_leaf(0, 1.022, 0, 1.07)


func _corgi() -> void:
	_body("f5a655")
	_ears("ed9947", BLUSH)
	_belly()
	_face()
	_part(CREAM, 0, 0.264, 0.735, 0.134, 0.46, 0.116)
	_nose()
	_paws(CREAM)
	_part("cd614b", 0, -0.455, 0.887, 0.297, 0.106, 0.078)
	_ball(GOLD, 0, -0.573, 0.962, 0.094)


func _cat() -> void:
	_body("606199")
	_ears("606199", PINK)
	_face()
	_belly("bfb0ff")
	_paws("606199")
	for s: float in PAIR:
		for j in 2:
			_part("cdc6ff", s * 0.802, -0.052 + 0.104 * j, 0.496, 0.173, 0.018, 0.054, (13 * j - 6) * s)
	_ball(GOLD, 0.045, 0.54, 0.652, 0.147)
	_ball("606199", 0.107, 0.59, 0.716, 0.128)
	_heart(0, -0.47, 0.856, 0.92, "ffe075")


func _narwhal() -> void:
	_body("83d2ff")
	_belly("d8faff")
	_horn(-0.087, 0.88, 0.113, "f5ad75")
	_face()
	for s: float in PAIR:
		_part("64adeb", s * 0.985, -0.319, 0.078, 0.18, 0.4, 0.224, 52 * s)
		_flex_last()
		_ball("c8f6ff", s * 0.64, 0.421, 0.5, 0.088)
		_ball("c8f6ff", s * 0.494, 0.543, 0.525, 0.053)


func _chick() -> void:
	_body("ffdb66")
	_belly("fff0ab")
	_face()
	_part("ff9839", 0, 0.036, 0.884, 0.18, 0.105, 0.12)
	_leaf(0, 0.942, 0.04, 1.356)
	_part(LEAF, 0.041, 1.107, 0.014, 0.124, 0.271, 0.126, -8)
	for s: float in PAIR:
		_part(GOLD, 0.837 * s, -0.295, 0.44, 0.21, 0.373, 0.208, 35 * s)
		_flex_last()
		_part("ff9839", 0.43 * s, -0.895, 0.41, 0.214, 0.142, 0.281)


func _koala() -> void:
	_round_ears("acb2cc", "f8c0c5", 0.815, 0.477, 1.3)
	_body("b7bdd7")
	_belly(WHITE)
	_face(0.128, 0.422, 0.743, 0.842)
	_part(DARK, 0, 0.106, 0.85, 0.171, 0.216, 0.11, 0.0, 0.36)
	_part("9b5641", 0, -0.627, 0.813, 0.413, 0.302, 0.247)
	_part(MINT, 0, -0.446, 0.838, 0.459, 0.099, 0.248)
	for x in [-0.18, 0.0, 0.18]:
		_ball(CREAM, x, -0.336, 0.834, 0.101)
		_flex_last()
	_paws("afb6d1")


func _unicorn() -> void:
	_body(WHITE)
	_ears("fff5fa", LILAC)
	_face()
	_horn(0.048, 0.956, 0.025, GOLD)
	for j in 4:
		_part([MINT, SKY, LILAC, PINK][j], -0.52 + 0.253 * j, 0.685, 0.456, 0.22, 0.325, 0.206, -42)
	_part("ffccdf", 0, -0.122, 0.84, 0.321, 0.191, 0.135)
	for s: float in PAIR:
		_ball("f38aab", 0.119 * s, -0.096, 0.962, 0.031)
	_paws("eadbff")
	_heart(0, -0.568, 0.733, 1.13, LILAC)


func _whale() -> void:
	_part("5fb7dd", -0.187, -0.122, 0, 1.156, 0.875, 0.91)
	_part("bdedef", -0.179, -0.619, 0, 0.99, 0.405, 0.829)
	_part("68caf4", 0.911, -0.037, -0.108, 0.296, 0.645, 0.237, -56)
	_flex_last()
	_part("68caf4", 1.186, 0.385, -0.2, 0.189, 0.409, 0.2, 26)
	_flex_last()
	_part("68caf4", 1.539, 0.182, -0.2, 0.196, 0.405, 0.204, -57)
	_flex_last()
	for s: float in PAIR:
		_eye(-0.277 + s * 0.444, 0.034, 0.838)
		_part(BLUSH, -0.277 + s * 0.559, -0.135, 0.786, 0.122, 0.056, 0.062)
		_ball("97e4fc", -0.31 + s * 0.154, 0.892, 0.04, 0.117)
	_ball("a5f3ff", -0.318, 1.08, 0.042, 0.115)
	_smile(-0.079, 0.917)


func _lion() -> void:
	for i in 12:
		var a := TAU * i / 12
		_ball("ec8842" if i % 2 == 0 else "f39845", 1.01 * sin(a), 0.989 * cos(a) - 0.045, -0.01, 0.361)
	_body("ffd573")
	_round_ears("ffcb55", "f59450", 0.695, 0.667, 0.813)
	_face()
	_nose(CHOC)
	_paws("ffce72")
	_heart(0, -0.458, 0.786, 1.05)


func _fox() -> void:
	_body("f78343")
	_ears("ef7241", CREAM)
	for s: float in PAIR:
		_part(CREAM, s * 0.471, -0.28, 0.592, 0.529, 0.317, 0.274, 25 * s)
		_eye(s * 0.4, 0.191, 0.739)
	_nose()
	_part("35baa3", 0, -0.628, 0.18, 0.919, 0.164, 0.743)
	_part(MINT, 0.427, -0.821, 0.848, 0.138, 0.275, 0.125, 31)


func _pig() -> void:
	_body("ffacb7")
	for s: float in PAIR:
		_part("ff819d", s * 0.68, 0.676, -0.012, 0.317, 0.391, 0.329, 37 * s)
		_eye(s * 0.416, 0.115, 0.755)
		_part(ROSE, s * 0.614, -0.089, 0.632, 0.116, 0.073, 0.055)
	_part(ROSE, 0.0, -0.042, 0.842, 0.302, 0.206, 0.124)
	for s: float in PAIR:
		_part("a94f69", 0.102 * s, -0.036, 0.956, 0.04, 0.066, 0.038)
	_paws("ff9db4")
	_flower(0.581, 0.681, 0.475, 1.16)


func _turtle() -> void:
	_part("60c288", 0, 0.154, -0.106, 1.105, 0.796, 0.929)
	_part(CREAM, 0, -0.167, 0.007, 1.1, 0.531, 0.963)
	_part("ff7377", 0, 0.45, -0.054, 0.955, 0.608, 0.77)
	for s: float in PAIR:
		_part("98dc86", s * 0.754, -0.45, 0.189, 0.28, 0.343, 0.213, 36 * s)
		_part("61434a", s * 0.34, 0.756, 0.56, 0.033, 0.08, 0.039, -14 * s)
	_ball("a8e895", 0, -0.216, 0.835, 0.739)
	for s: float in PAIR:
		_eye(s * 0.31, -0.114, 1.487, 0.82)
		_part(BLUSH, s * 0.427, -0.271, 1.428, 0.086, 0.05, 0.042)
	_smile(-0.256, 1.573)


func _seal() -> void:
	_body("fff4d4")
	_face()
	_nose(CHOC)
	for s: float in PAIR:
		_part(CREAM, s * 0.896, -0.626, 0.19, 0.179, 0.402, 0.162, 61 * s)
		for i in 2:
			_part("ad8274", 0.291 * s, -0.082 - 0.075 * i, 0.875, 0.139, 0.014, 0.02, (8 - i * 12) * s)
	_part("ffdc30", -0.153, 0.922, 0.099, 0.318, 0.22, 0.23, -20)
	_leaf(-0.064, 1.119, 0.104, 0.721)
	_heart(0, -0.503, 0.721, 1.07, GOLD)


func _owl() -> void:
	_body("9771ce")
	_ears("875fb7", "b497e6")
	_belly("e1c6f7")
	for s: float in PAIR:
		_ball(CREAM, s * 0.395, 0.18, 0.532, 0.391)
		_eye(s * 0.382, 0.19, 0.884, 1.27)
		_part("664a9c", 0.851 * s, -0.334, 0.372, 0.233, 0.397, 0.243, 16 * s)
		_flex_last(1)
		_part(GOLD, s * 0.28, -0.939, 0.268, 0.197, 0.102, 0.188)
	_part(GOLD, 0, -0.013, 0.859, 0.105, 0.155, 0.127)
	_part("58449a", -0.047, 0.802, 0.068, 0.705, 0.126, 0.627, 8)
	_part("6951b1", -0.037, 1.046, 0, 0.43, 0.416, 0.427, -5)
	_heart(-0.055, 1.066, 0.378, 0.67, GOLD)


func _octopus() -> void:
	_body("fa7e99")
	for i in 8:
		var a := TAU * (i + 0.5) / 8
		_part("ff8aa4", 0.883 * sin(a), -0.677 - 0.085 * cos(a), 0.673 * cos(a), 0.296, 0.261, 0.304)
		_flex_last()
	_face()
	_flower(-0.613, 0.507, 0.438, 1.07, "ffe4c6")
	for i in 3:
		_ball(PINK, 0.374 + 0.115 * i, 0.586 - i * 0.055, 0.528, 0.072 - i * 0.009)


func _dino() -> void:
	for i in 5:
		var a := (i - 2) * 0.58
		_part("94f1c6", 0.914 * sin(a), 0.929 * cos(a) - 0.021, -0.106, 0.222, 0.334, 0.245, -rad_to_deg(a))
		_flex_last()
	_body("6e9eef")
	_belly("ace6f9")
	_face()
	_part("a7ccff", 0, 0.006, 0.794, 0.326, 0.161, 0.17)
	for s: float in PAIR:
		_ball("4c6c95", 0.089 * s, 0.048, 0.953, 0.03)
	_paws("669bea")


func _puppy() -> void:
	_body("fff5e4")
	for s: float in PAIR:
		_part("9980c9", 0.871 * s, 0.296, 0.182, 0.252, 0.589, 0.289, 19 * s)
		_flex_last()
	_face()
	_nose()
	_paws(CREAM)
	_part(MINT, 0, -0.557, 0.771, 0.314, 0.099, 0.115, 18)
	for s: float in PAIR:
		for j: float in PAIR:
			_ball(MINT, 0.247 * s - 0.021 * j, -0.556 + 0.082 * (s+j), 0.777, 0.096)
	_flower(0.703, 0.594, 0.504, 0.891, MINT)


func _lamb() -> void:
	for i in 13:
		var a := TAU * i / 13.0
		_ball(["ffe1ef","ffe9c3","cef9f1","e9d4ff"][i % 4], 0.899 * sin(a), 0.943 * cos(a), -0.08, 0.336)
		_flex_last()
	_body("ffe1c3")
	for s: float in PAIR:
		_part("e2b6bf", s * 1.018, 0.22, 0.282, 0.333, 0.182, 0.19, -14 * s)
		_ball(WHITE, s * 0.356, 0.606, 0.446, 0.276)
	_ball(WHITE, 0, 0.647, 0.478, 0.353)
	_face(0.06)
	_heart(0, -0.452, 0.779, 1.1, LILAC)


func _otter() -> void:
	_body("b87c59")
	_round_ears("bb8159", "fab297", 0.739, 0.597, 0.79)
	_belly("fce4b4")
	_face()
	_nose()
	_part(TEAL, 0.012, -0.56, 0.84, 0.456, 0.133, 0.203)
	_part(TEAL, 0, -0.411, 0.872, 0.465, 0.117, 0.207)
	_part("324657", 0.0, -0.491, 0.989, 0.387, 0.116, 0.082)
	_part("f57551", 0, -0.333, 0.9, 0.354, 0.1, 0.158)
	_paws("a96748", false)
