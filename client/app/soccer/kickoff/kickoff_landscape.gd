# SPDX-License-Identifier: Apache-2.0
extends RefCounted
## Low, clear sightlines at both ends of the field. Behind the last row,
## the park gives way to distant hills or a pair of snow-capped ridges.

const Batch := preload("res://app/soccer/kickoff/kickoff_mesh.gd")
const UP := Vector3.UP
const STEEL := Color("273856")
const SILVER := Color("c2d7ec")

var _rng := RandomNumberGenerator.new()
var _solid: Batch
var _paint: Batch
var _shade: Batch
var _glow := Batch.new()
var _summit := false


func build(root: Node3D, solid: Batch, paint: Batch, shade: Batch, summit: bool, low: bool) -> void:
	_rng.seed = 389
	_solid = solid
	_paint = paint
	_shade = shade
	_summit = summit
	for sx: float in [-1, 1]:
		for sz: float in [-1, 1]:
			_lamp(sx, sz)
			_shelter(sx, sz, low)
		_pennants(sx, low)
	_forest(root, low)
	_hills(true)
	_hills(false)
	_horizon()
	if _summit:
		var blooms := Batch.soft_paint()
		blooms.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
		blooms.render_priority = 3
		_glow.add_to(root, "LampBloom", blooms)


## Long, connected ridges. A different height and snow line on either side
## of a peak break the slope up into patches of light and cool shadow.
func _hills(far: bool) -> void:
	var count := 106 if far else 128
	var lower := PackedVector3Array()
	var upper := PackedVector3Array()
	var rear := PackedVector3Array()
	var snow := PackedVector3Array()
	for i in count:
		var t := TAU * i / count
		var point := Vector3(sin(t), 0, cos(t))
		point /= maxf(absf(point.x), absf(point.z))
		var level := 1.0 + .23 * cos(t * 11) + .09 * cos(t * 19) + _rng.randf_range(-.21, .22)
		var height := (10.4 if far else 6.7) * level
		var position := point * (Vector3(45, 0, 36) if far else Vector3(33.3, 0, 24.7))
		var skew := point.cross(UP) * _rng.randf_range(-.62, .62)
		var crest := position + point * _rng.randf_range(3.35, 7.6) + skew + UP * height * (1.0 if _summit else .48)
		lower.append(position - UP * .2)
		upper.append(crest)
		rear.append(position + point * (14.0 if far else 11.7) - UP * .2)
		snow.append(position.lerp(crest, _rng.randf_range(.41, .91)) + skew * .34 - point)
	for i in count:
		var next := (i + 1) % count
		# The phone camera can look down the reverse slope at either end.
		var weight := clampf(.43 + (upper[next].y - upper[i].y) * .19, .04, 1)
		var shade := Color("504685") if _summit else Color("5ba063")
		_paint.tri(upper[i], upper[next], rear[i], shade.darkened(weight * .3))
		_paint.tri(upper[next], rear[next], rear[i], shade.darkened(.35))
		if _summit:
			var purple := Color("302556").lerp(Color("965aa3"), weight)
			var ice := Color("756ac8").lerp(Color("ffbfc3"), weight)
			if far:
				purple = purple.lerp(Color("7968b3"), .48)
				ice = ice.lerp(Color("e5c4ff"), .28)
			_paint.tri(upper[i], upper[next], snow[i], ice)
			_paint.tri(upper[next], snow[next], snow[i], ice.darkened(.11))
			_paint.tri(snow[i], snow[next], lower[i], purple)
			_paint.tri(snow[next], lower[i], lower[next], purple.darkened(.16))
		else:
			var grass := Color("389660").lerp(Color("bbd855"), weight)
			if far:
				grass = grass.lerp(Color("62adc4"), .55)
			_paint.tri(upper[i], upper[next], lower[i], grass)
			_paint.tri(upper[next], lower[i], lower[next], grass.darkened(.14))


## A band of sunset or sunshine behind the team on the lineup screen. It's
## part of the unlit trim, so it requires no sky cubemap, light or extra pass.
func _horizon() -> void:
	var horizon := Color("ffac8f") if _summit else Color("fff5d4")
	var zenith := Color("342e81") if _summit else Color("47b3ef")
	var west := Vector3(-94, -.1, -87)
	var east := Vector3(94, -.1, -87)
	_paint.gradient(west, east, east + UP * 25, west + UP * 25, horizon, zenith)
	_paint.quad(west + UP * 25, east + UP * 25, east + UP * 90, west + UP * 90, zenith)
	var orb := Vector3(6.9, 15.1, -81)
	var radius := 1.41 if _summit else 2.67
	for i in 32:
		var a := Vector3.RIGHT.rotated(Vector3.BACK, TAU * i / 32.0) * radius
		var b := Vector3.RIGHT.rotated(Vector3.BACK, TAU * (i + 1) / 32.0) * radius
		_paint.tri(orb, orb + a, orb + b, Color("fff4d5"))
	if _summit:
		_glow.quad(orb + Vector3(-8,-8,1), orb + Vector3(8,-8,1), orb + Vector3(8,8,1),
				orb + Vector3(-8,8,1), Color(.89, .54, .38, .36))
		for i in 68:
			var c := Vector3(_rng.randf_range(-32, 32), _rng.randf_range(12, 21), -80)
			var w := .18 if i % 9 == 0 else .067
			var dx := Vector3.RIGHT * w
			var dy := UP * w * 1.7
			_paint.quad(c - dx, c - dy, c + dx, c + dy, Color("e6d9fc"))
	else:
		_cloud(Vector3(-16.7, 14.1, -72), 5.5)
		_cloud(Vector3(-7, 10.2, -72), 3.3)
		_cloud(Vector3(13, 10.9, -72), 4.7)
		_cloud(Vector3(20.7, 15.2, -72), 3.2)


func _cloud(c: Vector3, width: float) -> void:
	# A single continuous silhouette with three soft lobes over a shaded base.
	var rim := PackedVector2Array([
		Vector2(-.91, .12), Vector2(-.78, .17), Vector2(-.66, .15),
		Vector2(-.54, .29), Vector2(-.37, .37), Vector2(-.14, .38), Vector2(.03, .31),
		Vector2(.12, .19), Vector2(.25, .25), Vector2(.42, .24), Vector2(.56, .17),
		Vector2(.6, .09), Vector2(.85, .08), Vector2(1, 0)
	])
	var last := c - Vector3.RIGHT * width
	for p in rim:
		var at := c + Vector3(p.x, p.y, 0) * width
		_paint.tri(c, last, at, Color("fff9ee"))
		last = at
	var x := Vector3.RIGHT * width
	var y := UP * .09 * width
	_paint.quad(c - x, c + x, c + x * .57 - y, c - x * .45 - y, Color("e1f3ff"))


## One mesh for all trees. They sit below the view to the closest touchline,
## including when the phone camera looks down the field from the west end.
func _forest(root: Node3D, low: bool) -> void:
	var model := Batch.new()
	model.tube(Vector3.ZERO, UP * 2.45, .16, Color("483449"), 5)
	if _summit:
		for i in 3:
			var center := UP * (.6 + i * .92)
			for j in 7:
				var p := Vector3.FORWARD.rotated(UP, j * TAU / 7.0) * (1.43 - .29 * i)
				var q := p.rotated(UP, TAU / 7.0)
				var ink := Color("162951").lerp(Color("3c659a"), i * .23 + (j % 3) * .14)
				model.tri(center + p, center + q, center + UP * 2.2, ink)
	else:
		_leaves(model, UP * 2.45, 1.94, Color("6eb532"))
		_leaves(model, Vector3(1.05, 2.02, .38), 1.12, Color("80be3c"))
		_leaves(model, Vector3(-.69, 3.04, -.23), 1.39, Color("a3d346"))
	var grove := MultiMesh.new()
	grove.transform_format = MultiMesh.TRANSFORM_3D
	grove.use_colors = true
	grove.mesh = model.surface(Batch.paint(true))
	grove.instance_count = 76 if low else 108
	for i in grove.instance_count:
		var n: Vector3 = [Vector3.BACK, Vector3.RIGHT, Vector3.FORWARD, Vector3.LEFT][i % 4]
		var along := n.cross(UP)
		var end := n.x != 0
		var distance := (30.4 if end else 21.6) + _rng.randf_range(0, 1.74)
		var extent := 22.0 if end else 30.0
		var base := n * distance + along * _rng.randf_range(-extent, extent)
		var scale := _rng.randf_range(.6, 1.31)
		var basis := Basis(UP, _rng.randf_range(-PI, PI)).scaled(Vector3.ONE * scale)
		grove.set_instance_transform(i, Transform3D(basis, base))
		var tint := Color(.78, .87, .96) if _summit else Color(.77, .92, .96)
		if not _summit and i % 11 == 0:
			tint = Color(1.25, .79, .69)
		grove.set_instance_color(i, tint.lerp(Color.WHITE, _rng.randf() * .76))
		_shade.shade(base + Vector3(.74, -.041, -.57), Vector3.RIGHT, scale * 5.9, scale * 4.4, .57)
	var trees := MultiMeshInstance3D.new()
	trees.name = "AlpineFirs" if _summit else "SummerTrees"
	trees.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	trees.multimesh = grove
	root.add_child(trees)


func _leaves(model: Batch, p: Vector3, radius: float, base: Color) -> void:
	for i in 6:
		var a := Vector3.FORWARD.rotated(UP, TAU * i / 6) * radius
		var b := a.rotated(UP, TAU / 6)
		var x := p + a - UP * (.19 * radius)
		var y := p + b - UP * (.19 * radius)
		var u := p + a.rotated(UP, .44) * .72 + UP * .47 * radius
		var v := p + b.rotated(UP, .44) * .72 + UP * .47 * radius
		var ink := base.darkened(_rng.randf_range(.04, .23))
		model.tri(x, y, p - UP * radius, ink.darkened(.32))
		model.tri(x, y, u, ink.darkened(.19))
		model.tri(y, u, v, ink)
		model.tri(u, v, p + UP * radius, ink.lightened(.11))


## Banks of recessed bulbs and a low truss. Their halos are small transparent
## quads on the night version, with no spot lights or screen-wide bloom.
func _lamp(sx: float, sz: float) -> void:
	var normal := Vector3(sx, 0, sz).normalized()
	var along := normal.cross(UP)
	var center := Vector3(sx * 22.87, 3.92, sz * 16.8)
	for s: float in [-1, 1]:
		var post := center + along * s * .47
		_solid.tube(post - UP * 2.9, post, .068, STEEL)
		_solid.tube(post - UP * 1.85, post + along * .53 * s, .05, SILVER)
	_solid.box(center, Vector3(2.42, .94, .46), STEEL, along)
	var strip := Color("aeefff") if _summit else Color("f6ddab")
	_paint.box(center + UP * .48, Vector3(2.32, .055, .38), strip, along)
	for i in 5:
		for j in 2:
			var c := center + along * (i - 2) * .46 + UP * (j - .5) * .43 - normal * .24
			var dx := along * .20
			var dy := UP * .18
			_paint.quad(c - dx - dy, c + dx - dy, c + dx + dy, c - dx + dy,
					Color("f2ffff") if _summit else Color("bed9ec"))
	if _summit:
		_halo(center + UP * .54, along, Color(.25, .56, 1, .53), 6.9, 4.9)
		_halo(center + UP * .56, along, Color(.66, .91, 1, .70), 4.1, 1.55)


func _halo(p: Vector3, axis: Vector3, ink: Color, length: float, width: float) -> void:
	var x := axis * length * .5
	var z := axis.cross(UP) * width * .5
	_glow.quad(p - x + z, p + x + z, p + x - z, p - x - z, ink)


## Team colour on the cantilevered shade and its two raking supports.
func _shelter(sx: float, sz: float, low: bool) -> void:
	var front := Vector3(10.3 * sx, 3.65, (18.45 if low else 19.36) * sz)
	var back := front + Vector3(0, -.62, 2.51 * sz)
	var beam := Vector3.RIGHT * 6.75
	var ink := Color("3c77d9") if sx < 0 else Color("eb6467")
	if _summit:
		ink = Color("525fb9") if sx < 0 else Color("934ca9")
	for i in 8:
		var a := (i * .25 - 1) * beam
		var b := a + beam * .25
		_solid.quad(front + a, front + b, back + b, back + a, ink.darkened(.09 * (i % 2)))
		_solid.tube(front + a, back + a, .041, SILVER)
	for s: float in [-1, 1]:
		var post := back + beam * .86 * s
		_solid.tube(post - UP * 3.12, post, .10, STEEL)
		_solid.tube(post - UP * 1.04, front + beam * .86 * s, .052, SILVER)
	_solid.box(front, Vector3(13.6, .29, .21), STEEL)
	_paint.box(front + UP * .143, Vector3(13.6, .06, .23), Color("a1ffff") if _summit else Color("fff5d6"))
	_solid.tube(back - beam, back + beam, .081, SILVER)
	# Fascia bulbs, support bars and a star of light on the night fixtures.
	for i in 6:
		var lum := front + Vector3((i - 2.5) * 2.15, -.058, -.12 * sz)
		var x := Vector3.RIGHT * .45
		var y := UP * .073
		_paint.quad(lum - x - y, lum + x - y, lum + x + y, lum - x + y, Color("dcf8ff"))
		_solid.tube(lum - UP * .063, lum + Vector3(.9 * sx, -.10, .73 * sz), .034, SILVER)
		if _summit:
			var light := lum - Vector3.BACK * .045 * sz
			var l := Vector3.RIGHT * 1.18
			_glow.quad(light - l - UP, light + l - UP, light + l + UP, light - l + UP, Color(.36, .69, 1, .52))


func _pennants(sx: float, low: bool) -> void:
	var x := sx * (27.83 if low else 28.74)
	var a := Vector3(x, 3.95, -10.0)
	var b := Vector3(x, 3.95, 10.0)
	_solid.tube(a - UP * 3.93, a, .07, SILVER)
	_solid.tube(b - UP * 3.93, b, .07, SILVER)
	for j in 16:
		var u := j / 16.0
		var v := (j + 1) / 16.0
		var left := a.lerp(b, u) - UP * sin(u * PI)
		var right := a.lerp(b, v) - UP * sin(v * PI)
		_solid.tube(left, right, .025, STEEL, 4)
		var tip := (left + right) * .5 - UP * .68 + Vector3(.21, 0, .13)
		var ink := Color("3ac9fc") if sx < 0 else Color("ff624d")
		_paint.tri(left, right, tip, Color("ffd773") if j % 3 == 2 else ink)
