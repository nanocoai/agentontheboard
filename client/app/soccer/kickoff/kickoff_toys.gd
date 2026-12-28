# SPDX-License-Identifier: Apache-2.0
class_name KickoffToys
extends RefCounted
## Little wind-up footballers. The helmet, face, ears and stripes are one mesh per player.
## Limbs and torsos share their geometry. A boot pivots from its hip, a glove from its shoulder.
## Local forward is +Z. One unit is one metre on the pitch.

const BLUE := Color("158bff")
const RED := Color("ff405d")
const DEEP_BLUE := Color("1449bc")
const DEEP_RED := Color("bc1241")
const SKY := Color("83efff")
const MELON := Color("ffae77")
const INK := Color("0d1832")
const METAL := Color("26345c")
const ICE := Color("efffff")
const GOLD := Color("ffce32")
const MINT := Color("58ffd4")
const PINK := Color("ff7095")
const FACE := Color("071226")
const ID := Basis.IDENTITY

var _points := PackedVector3Array()
var _normals := PackedVector3Array()
var _colors := PackedColorArray()
var _indices := PackedInt32Array()
var paint := StandardMaterial3D.new()
var _sphere: Array
var _distant := false


func _init(distant := false) -> void:
	_distant = distant
	paint.vertex_color_use_as_albedo = true
	paint.vertex_color_is_srgb = true
	paint.roughness = 0.43
	paint.metallic = 0.05
	paint.emission_enabled = true
	paint.emission = Color.WHITE
	paint.emission_operator = BaseMaterial3D.EMISSION_OP_MULTIPLY
	paint.emission_energy_multiplier = 0.24


## Project a small grid onto a rounded cuboid. Welded normals at each bevel, flat colours under
## the ink and no overlapping transparent parts. Two strips per bevel are enough for the helmet.
func _part(p: Vector3, size: Vector3, color: Color, radius: float, turn := ID, smooth := false) -> void:
	var half := size * 0.5
	var extent := half - Vector3.ONE * minf(radius, minf(minf(half.x, half.y), half.z) * 0.99)
	var grid := [-1.0, -0.62, 0.0, 0.0, 0.62, 1.0] if smooth else [-1.0, 0.0, 0.0, 1.0]
	# At pitch distance, keep the helmet's rounded edges. A centre point on each
	# face is enough to round the smaller parts, including each glove and boot.
	if _distant:
		grid = [-1.0, 0.0, 0.0, 1.0] if smooth else [-1.0, 0.0, 1.0]
	var n := grid.size()
	for f in 3:
		var u := (f + 1) % 3
		var v := (f + 2) % 3
		for side: int in [-1, 1]:
			var ini := _points.size()
			for y in n:
				for x in n:
					var d := Vector3.ZERO
					d[f] = side * half[f]
					d[u] = side * (_surface(x, n, extent[u], half[u], grid[x]))
					d[v] = _surface(y, n, extent[v], half[v], grid[y])
					var q := d.clamp(-extent, extent)
					var normal := (d - q).normalized()
					var point := q + normal * (half[f] - extent[f])
					_points.append(p + turn * point)
					_normals.append(turn * normal)
					_colors.append(color)
					if x and y:
						var i := ini + y * n + x
						_indices.append(i - n - 1)
						_indices.append(i - 1)
						_indices.append(i)
						_indices.append(i - n - 1)
						_indices.append(i)
						_indices.append(i - n)


static func _surface(index: int, n: int, inner: float, outer: float, t: float) -> float:
	if n == 3 and index == 1:
		return 0.0
	return (-inner if index < (n >> 1) else inner) + t * (outer - inner)


## A bevelled ellipsoid. Reuse Godot's sphere topology rather than making a node for each detail.
func _round(p: Vector3, size: Vector3, color: Color, turn := ID) -> void:
	if _sphere.is_empty():
		var ball := SphereMesh.new()
		ball.radius = 0.5
		ball.height = 1.0
		ball.radial_segments = 6 if _distant else 10
		ball.rings = 2 if _distant else 5
		_sphere = ball.get_mesh_arrays()
	var a := _sphere
	var start := _points.size()
	for point: Vector3 in a[Mesh.ARRAY_VERTEX]:
		_points.append(p + turn * (point * size))
		_normals.append(turn * (point / size).normalized())
		_colors.append(color)
	for i: int in a[Mesh.ARRAY_INDEX]:
		_indices.append(start + i)


func _finish() -> ArrayMesh:
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = _points
	a[Mesh.ARRAY_NORMAL] = _normals
	a[Mesh.ARRAY_COLOR] = _colors
	a[Mesh.ARRAY_INDEX] = _indices
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	mesh.surface_set_material(0, paint)
	_points = PackedVector3Array()
	_normals = PackedVector3Array()
	_colors = PackedColorArray()
	_indices = PackedInt32Array()
	return mesh


func head(index: int) -> ArrayMesh:
	var blue := index < 4
	var main := BLUE if blue else RED
	var trim := SKY if blue else MELON
	var dark := DEEP_BLUE if blue else DEEP_RED
	var role := index % 4
	_part(Vector3(0, -0.02, -0.02), Vector3(1.11, 0.87, 0.91), dark, 0.30, ID, true)
	_part(Vector3(0, 0.04, 0), Vector3(1.14, 0.84, 0.93), main, 0.28, ID, true)
	_part(Vector3(0, -0.005, 0.33), Vector3(1.065, 0.731, 0.42), ICE, 0.20, ID, true)
	_part(Vector3(0, -0.005, 0.39), Vector3(1.00, 0.664, 0.39), METAL, 0.19, ID, true)
	_part(Vector3(0, -0.005, 0.429), Vector3(0.962, 0.625, 0.357), FACE, 0.17, ID, true)
	# Racing stripe across the crown, and a battery on the back of the helmet.
	_part(Vector3(0, 0.439, -0.009), Vector3(0.136, 0.066, 0.525), trim, 0.031)
	_part(Vector3(0, 0.009, -0.462), Vector3(0.38, 0.18, 0.07), dark, 0.03)
	for i in 3:
		_part(Vector3((i - 1) * 0.094, 0.01, -0.5), Vector3(0.049, 0.09, 0.026), ICE if i < 2 else trim, 0.009)
	for side: int in [-1, 1]:
		var x := float(side)
		# The eyes catch the light; a small permanent smile reads even on a phone.
		var eye_x := 0.206 if role != 1 else 0.23
		var tilt := Basis(Vector3.BACK, x * (0.095 if role == 2 else -0.06))
		_round(Vector3(x * eye_x, 0.051, 0.607), Vector3(0.132, 0.215, 0.043), MINT if blue else Color("fff074"), tilt)
		_round(Vector3(x * eye_x - 0.017, 0.098, 0.624), Vector3(0.068, 0.078, 0.025), ICE)
		_round(Vector3(x * 0.321, -0.079, 0.588), Vector3(0.108, 0.046, 0.036), PINK)
		_round(Vector3(x * 0.044, -0.104, 0.607), Vector3(0.123, 0.043, 0.034), ICE, Basis(Vector3.BACK, x * 0.43))
		# Earpieces keep each robot recognisable from behind.
		_round(Vector3(x * 0.556, -0.021, 0.005), Vector3(0.257, 0.47, 0.457), dark)
		_round(Vector3(x * 0.601, -0.021, 0.005), Vector3(0.206, 0.36, 0.359), ICE)
		_round(Vector3(x * 0.65, -0.021, 0.005), Vector3(0.128, 0.251, 0.242), trim)
		match role:
			1: # little cat ears
				_part(Vector3(x * 0.342, 0.391, -0.087), Vector3(0.278, 0.32, 0.23), dark, 0.082, Basis(Vector3.BACK, -x * 0.47))
				_part(Vector3(x * 0.35, 0.43, -0.038), Vector3(0.145, 0.165, 0.18), trim, 0.067, Basis(Vector3.BACK, -x * 0.47))
			2: # wings
				_part(Vector3(x * 0.426, 0.276, -0.265), Vector3(0.18, 0.20, 0.608), ICE, 0.079, Basis(Vector3.RIGHT, 0.62))
			3: # bear ears
				_round(Vector3(x * 0.39, 0.368, 0), Vector3(0.37, 0.362, 0.22), dark)
				_round(Vector3(x * 0.39, 0.368, 0.058), Vector3(0.25, 0.25, 0.16), GOLD)
	if role == 0:
		_part(Vector3(0, 0.544, -0.11), Vector3(0.062, 0.27, 0.062), INK, 0.029)
		_round(Vector3(0, 0.705, -0.11), Vector3.ONE * 0.221, GOLD)
		_round(Vector3(-0.027, 0.748, -0.047), Vector3.ONE * 0.079, ICE)
	return _finish()


func shirt(blue: bool) -> ArrayMesh:
	var base := BLUE if blue else RED
	_part(Vector3(0, -0.106, -0.04), Vector3(0.641, 0.401, 0.527), DEEP_BLUE if blue else DEEP_RED, 0.19)
	_part(Vector3(0, 0.045, -0.005), Vector3(0.729, 0.471, 0.561), base, 0.19, ID, true)
	_part(Vector3(0, 0.29, -0.012), Vector3(0.421, 0.188, 0.387), INK, 0.085)
	for side: int in [-1, 1]:
		_part(Vector3(side * 0.128, 0.085, 0.275), Vector3(0.331, 0.083, 0.039), ICE, 0.017, Basis(Vector3.BACK, side * 0.44))
		_part(Vector3(side * 0.121, 0.04, -0.286), Vector3(0.072, 0.32, 0.042), ICE, 0.02)
	_part(Vector3(0, 0.036, 0.286), Vector3(0.133, 0.147, 0.069), GOLD, 0.029)
	return _finish()


func arm(blue: bool) -> ArrayMesh:
	_part(Vector3(0, -0.182, 0.013), Vector3(0.145, 0.36, 0.145), METAL, 0.07)
	_round(Vector3.ZERO, Vector3.ONE * 0.251, BLUE if blue else RED)
	_part(Vector3(0, -0.296, 0.028), Vector3(0.232, 0.115, 0.235), SKY if blue else MELON, 0.051)
	_part(Vector3(0, -0.407, 0.057), Vector3(0.275, 0.283, 0.295), ICE, 0.131)
	return _finish()


func leg(blue: bool) -> ArrayMesh:
	_part(Vector3(0, -0.13, 0), Vector3(0.186, 0.29, 0.189), METAL, 0.088)
	_part(Vector3(0, -0.227, 0), Vector3(0.201, 0.171, 0.203), ICE, 0.08)
	_part(Vector3(0, -0.363, 0.069), Vector3(0.291, 0.219, 0.441), BLUE if blue else RED, 0.104)
	_part(Vector3(0, -0.449, 0.075), Vector3(0.301, 0.091, 0.437), INK, 0.045)
	_part(Vector3(0, -0.333, 0.198), Vector3(0.256, 0.113, 0.15), ICE, 0.05)
	return _finish()
