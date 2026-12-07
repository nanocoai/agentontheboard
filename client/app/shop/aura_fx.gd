class_name AuraFx
extends Node3D
## An aura around a person (a pack item's `fx`): ring (a glowing ring at the feet), sparkles (little lights rising
## around them), lightning (bolts flicking round the body) or galaxy (a slow swirl of stars). CPU particles and
## unshaded meshes only, so an aura costs no new shader per person.

var fx := "ring"
var colour := Color("5ff5d2")
var height := 1.6
var _t := 0.0
var _ring: MeshInstance3D
var _bolts: MeshInstance3D
var _bolt_mesh: ImmediateMesh
var _bolt_in := 0.0
var _mat: StandardMaterial3D

static var _dot: Texture2D


func setup(kind: String, col: Color, h: float) -> void:
	fx = kind
	colour = col
	height = h
	_mat = _glow_material(colour, 2.2)
	match fx:
		"sparkles":
			_ring = _make_ring(0.55, 0.012, 0.35)
			add_child(_particles(28, 1.6, Vector3(0, 0.55, 0), 0.5, 0.045, Vector3(0, 0.7, 0), 0.0))
		"lightning":
			_ring = _make_ring(0.6, 0.02, 0.6)
			_bolt_mesh = ImmediateMesh.new()
			_bolts = MeshInstance3D.new()
			_bolts.mesh = _bolt_mesh
			_bolts.material_override = _glow_material(colour.lightened(0.35), 3.0)
			_bolts.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			add_child(_bolts)
		"galaxy":
			_ring = _make_ring(0.7, 0.03, 0.4)
			add_child(_particles(48, 3.5, Vector3(0, 0.08, 0), 0.75, 0.05, Vector3.ZERO, 0.9))
			add_child(_particles(16, 2.4, Vector3(0, height * 0.55, 0), 0.5, 0.035, Vector3(0, 0.1, 0), 0.4))
		_:
			_ring = _make_ring(0.62, 0.025, 1.0)


func _process(delta: float) -> void:
	_t += delta
	if _ring != null:
		_ring.rotation.y = _t * (0.6 if fx != "galaxy" else 0.25)
		var k := 0.82 + 0.18 * sin(_t * 2.6)
		_ring.scale = Vector3(k, 1.0, k) if fx == "ring" else Vector3.ONE
		_mat.albedo_color = Color(colour * (1.8 + 0.6 * sin(_t * 3.1)), 0.85)
	if _bolt_mesh != null:
		_bolt_in -= delta
		if _bolt_in <= 0.0:
			_bolt_in = randf_range(0.06, 0.16)
			_draw_bolts()


func _make_ring(r: float, thick: float, y: float) -> MeshInstance3D:
	var m := MeshInstance3D.new()
	var t := TorusMesh.new()
	t.inner_radius = r - thick
	t.outer_radius = r + thick
	t.rings = 48
	t.ring_segments = 6
	m.mesh = t
	m.position.y = 0.04 if y >= 1.0 else y * 0.1
	m.material_override = _mat
	m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(m)
	return m


func _particles(n: int, life: float, at: Vector3, radius: float, size: float, vel: Vector3, swirl: float) -> CPUParticles3D:
	var p := CPUParticles3D.new()
	p.amount = n
	p.lifetime = life
	p.position = at
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_RING
	p.emission_ring_axis = Vector3.UP
	p.emission_ring_radius = radius
	p.emission_ring_inner_radius = radius * 0.6
	p.emission_ring_height = 0.1 if swirl > 0.5 else height * 0.7
	p.direction = Vector3.UP
	p.spread = 15.0
	p.gravity = Vector3.ZERO
	p.initial_velocity_min = vel.length() * 0.6
	p.initial_velocity_max = vel.length()
	p.tangential_accel_min = swirl
	p.tangential_accel_max = swirl * 1.3
	p.scale_amount_min = 0.6
	p.scale_amount_max = 1.2
	var fade := Curve.new()
	fade.add_point(Vector2(0.0, 0.0))
	fade.add_point(Vector2(0.2, 1.0))
	fade.add_point(Vector2(1.0, 0.0))
	p.scale_amount_curve = fade
	var q := QuadMesh.new()
	q.size = Vector2(size, size)
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	m.albedo_texture = _soft_dot()
	m.albedo_color = Color(colour * 2.6, 1.0)
	m.no_depth_test = false
	q.material = m
	p.mesh = q
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return p


func _draw_bolts() -> void:
	_bolt_mesh.clear_surfaces()
	_bolt_mesh.surface_begin(Mesh.PRIMITIVE_LINES)
	for b in 3:
		var a := randf() * TAU
		var r := 0.55 + randf() * 0.15
		var y := randf_range(0.2, height * 0.9)
		var p := Vector3(cos(a) * r, y, sin(a) * r)
		for s in 5:
			var q := p + Vector3(randf_range(-0.08, 0.08), -0.09 - randf() * 0.06, randf_range(-0.08, 0.08))
			_bolt_mesh.surface_add_vertex(p)
			_bolt_mesh.surface_add_vertex(q)
			p = q
	_bolt_mesh.surface_end()


static func _glow_material(c: Color, k: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.albedo_color = Color(c * k, 0.85)
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	return m


static func _soft_dot() -> Texture2D:
	if _dot == null:
		var g := Gradient.new()
		g.set_color(0, Color(1, 1, 1, 1))
		g.set_color(1, Color(1, 1, 1, 0))
		var t := GradientTexture2D.new()
		t.gradient = g
		t.fill = GradientTexture2D.FILL_RADIAL
		t.fill_from = Vector2(0.5, 0.5)
		t.fill_to = Vector2(0.5, 0.0)
		t.width = 32
		t.height = 32
		_dot = t
	return _dot
