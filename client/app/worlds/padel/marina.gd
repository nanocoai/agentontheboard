# SPDX-License-Identifier: Apache-2.0
extends Node3D
## A single sea for both views of Marina Padel. The moving parts live here so that the pack can stay data only.

const PackIndex := preload("res://app/office/pack_index.gd")
const WATER := preload("res://app/worlds/padel/marina_water.gdshader")
const GLINTS := preload("res://app/worlds/padel/marina_glints.gdshader")
const SEA := -1.25

var _surface: ShaderMaterial
var _glints: ShaderMaterial
var _boats: Array[Node3D] = []
var _contacts: MultiMesh
var _people: Dictionary
var _time := 0.0


static func match_scene() -> Node3D:
	if WorldTheme.layout_ref(Feed.office()) != "padel:marina":
		return null
	var path := PackIndex.pack_dir("padel").path_join("marina/play.tscn")
	if not ResourceLoader.exists(path):
		return null
	var scene := AppQuit.load_now(path, "PackedScene") as PackedScene
	if scene == null:
		return null
	var arena := scene.instantiate()
	# The game has its own viewport. As on the main floor, check a downloaded scene before adding it.
	if (Packs.downloaded("padel") and not PackSafety.clean(arena)["ok"]) or not arena is Node3D \
			or not arena.get_node_or_null("Harbour") is Node3D:
		arena.free()
		return null
	return arena as Node3D


static func fans() -> Dictionary:
	var parts := {}
	for key: String in ["body", "visor", "helmet", "arm"]:
		var path := PackIndex.pack_dir("padel").path_join("marina/fan_%s.res" % key)
		if not ResourceLoader.exists(path):
			return {}
		parts[key] = load(path) as Mesh
		if parts[key] == null:
			return {}
	return parts


## Open air over the match court. Leave the viewport and post-processing choices to PadelView and Quality.
static func match_light(env: Environment, sun: DirectionalLight3D, m: float) -> void:
	env.background_color = Color("a6e3f6").lerp(Color("142451"), m)
	env.ambient_light_color = Color("d6e9ff").lerp(Color("9bafff"), m)
	env.ambient_light_energy = lerpf(0.53, 0.37, m)
	env.volumetric_fog_density = 0.0
	env.tonemap_exposure = 0.99
	env.adjustment_saturation = 1.2
	env.glow_bloom = 0.01
	sun.rotation_degrees = Vector3(-55.0, -36.0, 0.0)
	sun.light_color = Color("fff0d4").lerp(Color("d8e4ff"), m)
	sun.light_energy = lerpf(1.42, 0.88, m)


func install(port: Node3D, evening: EveningCycle, people: Variant = null) -> void:
	name = "Marina"
	var still: bool = Layout.less_motion.call()
	var sea := MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(250, 250)
	sea.name = "Sea"
	sea.mesh = plane
	sea.position.y = SEA
	sea.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	sea.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	_surface = ShaderMaterial.new()
	_surface.shader = WATER
	var texture := PackIndex.pack_dir("padel").path_join("marina/ripple.res")
	var ripple := load(texture) as Texture2D if ResourceLoader.exists(texture) else null
	_glints = ShaderMaterial.new()
	_glints.shader = GLINTS
	var mirror := port.get_node_or_null("Glints") as MeshInstance3D
	if mirror != null:
		mirror.material_override = _glints
		mirror.extra_cull_margin = 14.0
		mirror.show()
	for m in [_surface, _glints]:
		m.set_shader_parameter("ripple", ripple)
		m.set_shader_parameter("speed", 0.0 if still else 1.0)
	if people is Dictionary:
		_surface.set_shader_parameter("pier", Vector4(0, -7.49, 16.42, 21.30))
		_people = people
		_build_contacts()
	else:
		_surface.set_shader_parameter("pier", Vector4(0, 0, 9.76, 6.7))
	if evening != null:
		evening.changed.connect(_set_evening)
		_set_evening(evening.m)
	sea.material_override = _surface
	add_child(sea)
	if not still:
		for n in port.get_children():
			if n is MeshInstance3D and n.has_meta("floating"):
				_boats.append(n as Node3D)
	set_process(_contacts != null or not _boats.is_empty())


## Soft shadows directly under the crowd, especially at close range or with real-time shadows off.
## They share one draw call. During a rally the original characters track the athletes on the court.
func _build_contacts() -> void:
	var ramp := Gradient.new()
	ramp.colors = PackedColorArray([Color("0b1a3985"), Color("0b1a394d"), Color("0b1a3900")])
	ramp.offsets = PackedFloat32Array([0, 0.44, 1])
	var shadow := GradientTexture2D.new()
	shadow.gradient = ramp
	shadow.width = 64
	shadow.height = 64
	shadow.fill = GradientTexture2D.FILL_RADIAL
	shadow.fill_from = Vector2(0.5, 0.5)
	shadow.fill_to = Vector2(0.5, 1)
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.albedo_texture = shadow
	var plane := PlaneMesh.new()
	plane.size = Vector2(0.98, 0.82)
	plane.material = mat
	_contacts = MultiMesh.new()
	_contacts.transform_format = MultiMesh.TRANSFORM_3D
	_contacts.mesh = plane
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = _contacts
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)


func _place_contacts() -> void:
	if _contacts.instance_count < _people.size():
		_contacts.instance_count = maxi(16, _people.size() * 2)
	var i := 0
	for key in _people:
		var who := _people[key] as Node3D
		if is_instance_valid(who) and who.is_inside_tree():
			var p := to_local(who.global_position)
			p.y = 0.033
			_contacts.set_instance_transform(i, Transform3D(Basis.IDENTITY, p))
			i += 1
	_contacts.visible_instance_count = i


func _set_evening(m: float) -> void:
	_surface.set_shader_parameter("evening", m)
	_glints.set_shader_parameter("evening", m)


func _process(delta: float) -> void:
	if not is_visible_in_tree():
		return
	if _contacts != null:
		_place_contacts()
	_time += delta
	for i in _boats.size():
		var boat := _boats[i]
		var phase := 1.5 * _time + 2.0 * i
		boat.position.y = SEA + sin(phase) * 0.028
		boat.rotation.x = sin(phase * 0.72) * 0.009
		boat.rotation.z = cos(phase * 1.14) * 0.012
