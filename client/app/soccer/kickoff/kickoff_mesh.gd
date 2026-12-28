# SPDX-License-Identifier: Apache-2.0
extends RefCounted
## Simple shapes in one indexed surface. Points around a face run counterclockwise
## when seen from outside, reversed for Godot when the indices are written.

var _p := PackedVector3Array()
var _n := PackedVector3Array()
var _c := PackedColorArray()
var _uv := PackedVector2Array()
var _i := PackedInt32Array()


func quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, ink: Color, uv := Rect2(0, 0, 1, 1)) -> void:
	var normal := (b - a).cross(c - a).normalized()
	var off := _p.size()
	_p.append(a)
	_p.append(b)
	_p.append(c)
	_p.append(d)
	for j in 4:
		_n.append(normal)
		_c.append(ink)
	_uv.append(Vector2(uv.position.x, uv.end.y))
	_uv.append(uv.end)
	_uv.append(Vector2(uv.end.x, uv.position.y))
	_uv.append(uv.position)
	_i.append(off)
	_i.append(off + 2)
	_i.append(off + 1)
	_i.append(off)
	_i.append(off + 3)
	_i.append(off + 2)


func gradient(a: Vector3, b: Vector3, c: Vector3, d: Vector3, bottom: Color, top: Color) -> void:
	quad(a, b, c, d, bottom)
	_c[_c.size() - 2] = top
	_c[_c.size() - 1] = top


func tri(a: Vector3, b: Vector3, c: Vector3, ink: Color) -> void:
	var normal := (b - a).cross(c - a).normalized()
	var off := _p.size()
	_p.append(a)
	_p.append(b)
	_p.append(c)
	for j in 3:
		_n.append(normal)
		_c.append(ink)
		_uv.append(Vector2.ZERO)
	_i.append(off)
	_i.append(off + 2)
	_i.append(off + 1)


## The long axis is local x. Supplying its direction also turns the short axis.
func box(pos: Vector3, size: Vector3, ink: Color, along := Vector3.RIGHT) -> void:
	var x := along * size.x * .5
	var y := Vector3.UP * size.y * .5
	var z := along.cross(Vector3.UP) * size.z * .5
	var f := pos - y + z
	var b := pos - y - z
	var top := 2.0 * y
	quad(f - x, f + x, f + x + top, f - x + top, ink)
	quad(b + x, b - x, b - x + top, b + x + top, ink)
	quad(f + x, b + x, b + x + top, f + x + top, ink)
	quad(b - x, f - x, f - x + top, b - x + top, ink)
	quad(f - x + top, f + x + top, b + x + top, b - x + top, ink)
	quad(b - x, b + x, f + x, f - x, ink)


## Tubes meet inside joints, so their ends can stay open.
func tube(start: Vector3, end: Vector3, radius: float, ink: Color, slices := 6) -> void:
	var axis := (end - start).normalized()
	var r := axis.cross(Vector3.UP if absf(axis.y) < .99 else Vector3.RIGHT).normalized()
	var s := axis.cross(r)
	var off := _p.size()
	for j in slices:
		var t := j * TAU / slices
		var n := r * cos(t) + s * sin(t)
		_p.append(start + n * radius)
		_p.append(end + n * radius)
		_n.append(n)
		_n.append(n)
		_c.append(ink)
		_c.append(ink)
		_uv.append(Vector2.ZERO)
		_uv.append(Vector2.ZERO)
		var a := off + j * 2
		var b := off + ((j + 1) % slices) * 2
		_i.append(a)
		_i.append(b + 1)
		_i.append(b)
		_i.append(a)
		_i.append(a + 1)
		_i.append(b + 1)


func surface(material: Material) -> ArrayMesh:
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = _p
	arrays[Mesh.ARRAY_NORMAL] = _n
	arrays[Mesh.ARRAY_COLOR] = _c
	arrays[Mesh.ARRAY_TEX_UV] = _uv
	arrays[Mesh.ARRAY_INDEX] = _i
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	mesh.surface_set_material(0, material)
	return mesh


func add_to(root: Node3D, label: String, material: Material, casts := false) -> MeshInstance3D:
	var part := MeshInstance3D.new()
	part.name = label
	part.mesh = surface(material)
	if not casts:
		part.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	root.add_child(part)
	return part


static func paint(flat := false) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.vertex_color_is_srgb = true
	m.roughness = .73
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	if flat:
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	return m


## Use the whole soft spot under an object and its centre slice under a post.
func shade(p: Vector3, along: Vector3, length: float, width: float, opacity: float, strip := false) -> void:
	var x := along * length * .5
	var z := along.cross(Vector3.UP) * width * .5
	var uv := Rect2(.49, 0, .02, 1) if strip else Rect2(0, 0, 1, 1)
	quad(p - x + z, p + x + z, p + x - z, p - x - z, Color(.015, .034, .13, opacity), uv)


static func soft_paint() -> StandardMaterial3D:
	var mask := Image.create_empty(32, 32, false, Image.FORMAT_RGBA8)
	for y in 32:
		for x in 32:
			var radius := Vector2(x - 15.5, y - 15.5).length_squared() / 240.0
			mask.set_pixel(x, y, Color(1, 1, 1, 1.0 - smoothstep(.03, 1.0, radius)))
	mask.generate_mipmaps()
	var m := paint(true)
	m.albedo_texture = ImageTexture.create_from_image(mask)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.render_priority = -4
	return m
