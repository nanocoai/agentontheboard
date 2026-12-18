# SPDX-License-Identifier: Apache-2.0
extends Node3D
## Light passing through leaves and the conservatory roof. The static scene, including its day and
## evening light, is in the school pack. Effects here live with the current world's extras only.


var _rig: WorldCamera
var _evening: EveningCycle
var _flecks: CPUParticles3D
var _world: SportWorld
var _shade: MultiMesh
var _focus := false
var _soft := false


static func install(extras: Node3D, evening: EveningCycle, camera: Camera3D) -> void:
	# Concentrate the same shadow map on the garden. The children's fingers and the fine stems
	# of the hanging flowers otherwise merge into the shadow of the window frames.
	evening.sun.directional_shadow_max_distance = 48.0
	evening.sun.shadow_normal_bias = 0.65
	evening.sun.shadow_blur = 1.05
	if DisplayServer.get_name() == "headless":
		return
	var air := new()
	air.name = "Conservatory"
	air._rig = camera.get_parent() as WorldCamera
	air._evening = evening
	air._world = extras.get_parent() as SportWorld
	extras.add_child(air)


func _ready() -> void:
	if _world != null:
		_shade = _foot_shadows()
		var contacts := MultiMeshInstance3D.new()
		contacts.name = "FootShadows"
		contacts.multimesh = _shade
		contacts.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		contacts.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
		add_child(contacts)
	_flecks = _pollen()
	add_child(_flecks)
	_evening.changed.connect(_light)
	Quality.changed.connect(_quality)
	_light(_evening.m)
	_quality(Quality.level)


func _light(m: float) -> void:
	_evening.env.volumetric_fog_density = 0.004 * (1.0 - m)
	_flecks.color = Color("#fff6cb").lerp(Color("#ffcf86"), m)


func _quality(level: String) -> void:
	_flecks.emitting = level != "low"
	_flecks.visible = _flecks.emitting
	_focus = _rig != null and Quality.dof() and RenderingServer.get_current_rendering_method() == "forward_plus"
	set_process(_shade != null or _focus)


## At Poppy's desk, keep both friends and their journal sharp while the flowers in the distance
## soften just a touch. Follow the player's zoom. TV mode takes care of its own camera settings.
func _process(_delta: float) -> void:
	if _shade != null:
		_ground_people()
	if not _focus or _rig.tv:
		_soft = false
		return
	var attrs := _rig.camera.attributes as CameraAttributesPractical
	if attrs == null:
		return
	if _rig.view_id == "hero" and _rig.following == null and _rig.room_view.is_empty():
		var place := _rig.place()
		var distance := place[0].distance_to(place[1])
		attrs.dof_blur_far_distance = distance + 0.95
		attrs.dof_blur_far_transition = 3.9
		attrs.dof_blur_far_enabled = true
		_soft = true
	elif _soft:
		attrs.dof_blur_far_enabled = false
		_soft = false


## One draw for the whole class. A child carries a little shade as they walk from the windows
## into the sun, or under a lamp after dusk. Keep it just above the thickest part of the rug.
func _ground_people() -> void:
	if _world.characters.size() > _shade.instance_count:
		_shade.instance_count = maxi(16, _world.characters.size() * 2)
	var count := 0
	for id: String in _world.characters:
		var c: OfficeCharacter = _world.characters[id]
		if not is_instance_valid(c) or not c.visible or c.dropping():
			continue
		var pos := c.model.global_position if c.model else c.global_position
		pos.y = 0.022
		_shade.set_instance_transform(count, Transform3D(c.global_basis, pos))
		count += 1
	_shade.visible_instance_count = count


static func _foot_shadows() -> MultiMesh:
	var gradient := Gradient.new()
	var center := Color(0.23, 0.07, 0.13, 0.33)
	gradient.colors = PackedColorArray([center, Color(center, 0.19), Color(center, 0.035), Color(center, 0)])
	gradient.offsets = PackedFloat32Array([0, 0.38, 0.78, 1])
	var mat := StandardMaterial3D.new()
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.albedo_texture = _radial(gradient)
	var plane := PlaneMesh.new()
	plane.size = Vector2(0.73, 0.56)
	plane.material = mat
	var mesh := MultiMesh.new()
	mesh.transform_format = MultiMesh.TRANSFORM_3D
	mesh.mesh = plane
	return mesh


## A single small particle draw. A low gravity and tangential motion keep the pollen floating
## over the flowers. The ends of each particle's life fade in and out.
static func _pollen() -> CPUParticles3D:
	var gradient := Gradient.new()
	gradient.colors = PackedColorArray([Color.WHITE, Color(1, 1, 1, 0.35), Color.TRANSPARENT])
	gradient.offsets = PackedFloat32Array([0.0, 0.3, 1.0])
	var mat := StandardMaterial3D.new()
	mat.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.vertex_color_use_as_albedo = true
	mat.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	mat.albedo_texture = _radial(gradient)
	var quad := QuadMesh.new()
	quad.size = Vector2(0.043, 0.043)
	quad.material = mat
	var p := CPUParticles3D.new()
	p.name = "Pollen"
	p.mesh = quad
	p.amount = 110
	p.lifetime = 8.0
	p.preprocess = 4.0
	p.randomness = 0.55
	p.position = Vector3(-0.4, 1.35, -2.4)
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX
	p.emission_box_extents = Vector3(5.5, 1.15, 2.0)
	p.direction = Vector3(0.4, 0.5, 1)
	p.spread = 70.0
	p.gravity = Vector3(0.012, -0.013, 0.01)
	p.initial_velocity_min = 0.04
	p.initial_velocity_max = 0.15
	p.tangential_accel_min = -0.035
	p.tangential_accel_max = 0.035
	p.scale_amount_min = 0.42
	p.scale_amount_max = 1.06
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	p.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	var fades := Gradient.new()
	fades.colors = PackedColorArray([Color.TRANSPARENT, Color.WHITE, Color.WHITE, Color.TRANSPARENT])
	fades.offsets = PackedFloat32Array([0.0, 0.2, 0.75, 1.0])
	p.color_ramp = fades
	return p


static func _radial(gradient: Gradient) -> GradientTexture2D:
	var tex := GradientTexture2D.new()
	tex.width = 48
	tex.height = 48
	tex.fill = GradientTexture2D.FILL_RADIAL
	tex.fill_from = Vector2(0.5, 0.5)
	tex.fill_to = Vector2(1.0, 0.5)
	tex.gradient = gradient
	return tex
