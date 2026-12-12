class_name PadelRacket
extends Node3D
## A padel racket made by code (the reference game's shape): an oval head with a rim and a grid of holes, a throat
## and a grip, in the racket's face and rim colours. About 0.45 m long; the grip's end is at the origin and the head
## points up +Y, the face toward +Z. A shop racket is its pack's model when the pack has one (the item kit makes them
## in the same frame: spec/docs/packs.md, slot `racket`), else the same shape in its own colours.

const LENGTH := 0.46
const HEAD := Vector3(0, 0.30, 0)      ## the head's centre

static var _hole_mesh: Mesh
static var _grip_mat: StandardMaterial3D
static var _glow_shader: Shader

var face_colour := Color("8a6a4a")
var rim_colour := Color("e8d6bd")
var item := ""             ## the shop racket's pack ref ("" for one made by code)
var _glow: MeshInstance3D
var _sweet: MeshInstance3D


static func make(face: Color, rim: Color, sweet_spot := false, item_ref := "") -> PadelRacket:
	var r := PadelRacket.new()
	r.face_colour = face
	r.rim_colour = rim
	r.item = item_ref
	r.name = "Racket"
	r._build(sweet_spot)
	return r


func _build(sweet_spot: bool) -> void:
	var face_m := StandardMaterial3D.new()
	face_m.albedo_color = face_colour
	face_m.roughness = 0.62
	face_m.metallic = 0.0
	var rim_m := StandardMaterial3D.new()
	rim_m.albedo_color = rim_colour
	rim_m.roughness = 0.35
	rim_m.metallic = 0.35
	if _grip_mat == null:
		_grip_mat = StandardMaterial3D.new()
		_grip_mat.albedo_color = Color("16181d")
		_grip_mat.roughness = 0.9
	var model := ItemArt.instance(item) if not item.is_empty() else null
	if model != null:
		model.name = "Model"
		add_child(model)
	else:
		_build_shape(face_m, rim_m)
	var head_at := HEAD
	if sweet_spot:
		# a pro racket's bigger sweet spot: a faint blue ring on the face
		_sweet = MeshInstance3D.new()
		var st := TorusMesh.new()
		st.inner_radius = 0.42
		st.outer_radius = 0.5
		st.rings = 32
		st.ring_segments = 6
		_sweet.mesh = st
		var sm := StandardMaterial3D.new()
		sm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		sm.albedo_color = Color(0.63, 0.9, 1.0, 0.55)
		sm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		_sweet.material_override = sm
		_sweet.rotation.x = PI / 2.0
		_sweet.scale = Vector3(0.14, 0.05, 0.15)
		_sweet.position = head_at
		_sweet.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(_sweet)
	# a gold glow for the power shot (hidden until it is lit)
	_glow = MeshInstance3D.new()
	var sp := SphereMesh.new()
	sp.radius = 0.5
	sp.height = 1.0
	sp.radial_segments = 16
	sp.rings = 8
	_glow.mesh = sp
	if _glow_shader == null:
		_glow_shader = Shader.new()
		# a halo: bright at the shell's edge, clear in the middle, so the face's own colours still show
		_glow_shader.code = """shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_back, shadows_disabled, fog_disabled;
uniform vec4 colour : source_color = vec4(1.0, 0.78, 0.25, 1.0);
uniform float strength = 0.0;
void fragment() {
	float f = 1.0 - abs(dot(NORMAL, VIEW));
	ALBEDO = colour.rgb * 2.2;
	ALPHA = clamp(pow(f, 1.6) * strength, 0.0, 1.0);
}
"""
	var gm := ShaderMaterial.new()
	gm.shader = _glow_shader
	_glow.material_override = gm
	_glow.scale = Vector3(0.46, 0.52, 0.24)
	_glow.position = head_at
	_glow.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_glow.visible = false
	add_child(_glow)


## The racket made by code: the head, the rim, the holes, the throat and the grip.
func _build_shape(face_m: StandardMaterial3D, rim_m: StandardMaterial3D) -> void:
	# the head: a flat oval (a cylinder squashed), 0.25 m wide, 0.29 m long, 2.4 cm thick
	var head := MeshInstance3D.new()
	var cy := CylinderMesh.new()
	cy.top_radius = 0.5
	cy.bottom_radius = 0.5
	cy.height = 1.0
	cy.radial_segments = 28
	cy.rings = 1
	head.mesh = cy
	head.material_override = face_m
	head.rotation.x = PI / 2.0
	head.scale = Vector3(0.25, 0.024, 0.29)
	head.position = HEAD
	head.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	add_child(head)
	# the rim: a ring around the head
	var rim := MeshInstance3D.new()
	var to := TorusMesh.new()
	to.inner_radius = 0.47
	to.outer_radius = 0.53
	to.rings = 36
	to.ring_segments = 8
	rim.mesh = to
	rim.material_override = rim_m
	rim.rotation.x = PI / 2.0
	rim.scale = Vector3(0.25, 0.32, 0.29)
	rim.position = head.position
	add_child(rim)
	# the holes: dark dots on both faces
	if _hole_mesh == null:
		var q := CylinderMesh.new()
		q.top_radius = 0.0075
		q.bottom_radius = 0.0075
		q.height = 0.026
		q.radial_segments = 8
		q.rings = 1
		var hm := StandardMaterial3D.new()
		hm.albedo_color = Color(0.03, 0.03, 0.04)
		hm.roughness = 1.0
		q.material = hm
		_hole_mesh = q
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = _hole_mesh
	var spots: Array[Vector3] = []
	var y := 0.20
	while y <= 0.40:
		var x := -0.09
		while x <= 0.091:
			if pow(x / 0.105, 2.0) + pow((y - 0.30) / 0.125, 2.0) < 1.0:
				spots.append(Vector3(x, y, 0))
			x += 0.03
		y += 0.033
	mm.instance_count = spots.size()
	for i in spots.size():
		mm.set_instance_transform(i, Transform3D(Basis(Vector3.RIGHT, PI / 2.0), spots[i]))
	var holes := MultiMeshInstance3D.new()
	holes.multimesh = mm
	holes.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(holes)
	# the throat (rim colour) and the grip
	var throat := MeshInstance3D.new()
	var tb := BoxMesh.new()
	tb.size = Vector3(0.06, 0.07, 0.024)
	throat.mesh = tb
	throat.material_override = rim_m
	throat.position = Vector3(0, 0.15, 0)
	add_child(throat)
	var grip := MeshInstance3D.new()
	var gc := CylinderMesh.new()
	gc.top_radius = 0.017
	gc.bottom_radius = 0.019
	gc.height = 0.14
	gc.radial_segments = 10
	gc.rings = 1
	grip.mesh = gc
	grip.material_override = _grip_mat
	grip.position = Vector3(0, 0.07, 0)
	add_child(grip)


## The power-shot glow, 0 (off) to 1.
func set_glow(k: float) -> void:
	_glow.visible = k > 0.01
	if _glow.visible:
		(_glow.material_override as ShaderMaterial).set_shader_parameter("strength", clampf(k, 0.0, 1.0) * 1.4)
