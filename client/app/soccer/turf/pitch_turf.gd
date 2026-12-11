class_name PitchTurf
extends Node3D
## The pitch's turf (docs/pitch-turf.md): one material (pitch_turf.gdshader) draws the grass, its mowing stripes, its
## wear and its chalk lines from the match area's sizes (contract 6: spec/docs/packs.md, "The soccer ground layout"),
## with the soccer pack's CC0 grass (packs/soccer/assets/textures/grass005, made by tools/make_turf.gd): its 2K
## pictures on computers (the web and phone builds leave them out: the 1K ones there), a lighter turf on phones. On
## computers thin layers of blades stand on it near the camera in close views (pitch_turf_blades.gdshader).
##
## This node sits in the pitch's frame; it keeps the turf's time of day and moves the blades.
##   PitchTurf.dress(parent, anchor, area, floors, evening)   the soccer club (SoccerWorld): the ground's pitch faces
##       draw the turf. A pack holds data only (packs/README.md), so the ground keeps its own materials for the editor
##       and the light bake, and the app draws the turf over them at run time, found by their names (GRASS, LINES), as
##       MaterialUpgrader upgrades the office's floors. The lines' faces get their own copy, which lowers them under
##       the grass (LINE_SINK).
##   PitchTurf.new(), setup(area, evening), material_for(Transform3D.IDENTITY)   a quad in the pitch's frame (the
##       stand-in ground, SoccerPitch).
##   follow(camera)   the camera that draws this world from a viewport of its own (the match's), for the blades.

const MATERIAL := "res://app/soccer/turf/pitch_turf.tres"
const BLADES_MATERIAL := "res://app/soccer/turf/pitch_turf_blades.tres"
const PICTURES := "res://packs/soccer/assets/textures/grass005/grass005_%s_%s.jpg"
## The ground's materials the turf draws over (tools/build_stadium.gd names them): the grass in its two mowing stripes,
## and the lines' faces (the turf draws the chalk; their faces go under the grass).
const GRASS := ["grass_a", "grass_b"]
const LINES := ["line"]
const LINE_SINK := 0.03     ## how far the lines' faces go down, under the grass (m, their mesh's frame)
const LAYERS := 10          ## the blades' layers
const PATCH := 7.0          ## half the blades' square (m)
const BLADE_H := 0.03       ## the tallest blades (m)
const MIN_PX := 3.0         ## blades shorter than this on the screen (pixels) do not show

var area: Dictionary = {}
var evening := 0.0
## The mowing: "stripes" (bands across the pitch, the default) or "checks" (bands both ways), from the match area's
## `mowing`, or the --mowing= argument.
var mowing := "stripes"
var materials: Array[ShaderMaterial] = []   ## the turf's materials, one per mesh frame
var blades: MeshInstance3D                   ## the blades (computers), or null
var _blades_mat: ShaderMaterial
var _camera: Camera3D


## Whether the app has the turf: its material and the soccer pack's grass pictures.
static func available() -> bool:
	return ResourceLoader.exists(MATERIAL) and ResourceLoader.exists(PICTURES % ["albedo", "1k"])


## A phone, or a phone's or a tablet's browser: the 1K pictures, the lighter turf and no blades.
static func phone() -> bool:
	return Quality.phone() or (OS.has_feature("web") and not Quality.web_computer())


## The lighter turf (one sampling, no detail normal): phones, and a computer at the low quality (Auto steps down there
## on a slow one).
static func lite() -> bool:
	return phone() or Quality.level == "low"


## The mowing stripes' width for a pitch this long: ten bands (fourteen on a big pitch), an edge on the halfway line.
static func stripe_width(length: float) -> float:
	return length / (10.0 if length < 60.0 else 14.0)


## The soccer club's turf (SoccerWorld._build_world): the floor scenes' faces with the grass's materials (GRASS) draw
## the turf, and their lines' faces (LINES) a copy that lowers them under the grass (LINE_SINK); this node goes under
## `parent`, on the pitch's anchor, and follows the club's evening. Null when the app has no turf or the ground has no
## such faces (it keeps its own look). A ground without some of those faces gets a warning: missing_faces().
static func dress(parent: Node3D, anchor: Node3D, a: Dictionary, floors: Node, cycle: EveningCycle) -> PitchTurf:
	if not available() or parent == null or anchor == null or floors == null:
		return null
	for n in missing_faces(floors):
		push_warning("PitchTurf: the ground has no '%s' faces: %s" % [n,
			"its own lines may show through the turf" if n in LINES else "that grass keeps its own look"])
	var turf := PitchTurf.new()
	turf.setup(a, cycle.m if cycle != null else 0.0)
	var dressed := 0
	for mi: MeshInstance3D in floors.find_children("*", "MeshInstance3D", true, false):
		var names := _surface_names(mi)
		var mats := {}   # "grass" and "lines": this mesh's two turfs, made when it has such faces
		for s in names.size():
			var key := "grass" if names[s] in GRASS else ("lines" if names[s] in LINES else "")
			if key.is_empty():
				continue
			if not mats.has(key):
				mats[key] = turf.material_for(mi.global_transform.affine_inverse() * anchor.global_transform,
					LINE_SINK if key == "lines" else 0.0)
			mi.set_surface_override_material(s, mats[key])
			dressed += 1
	if dressed == 0:
		turf.free()
		return null
	parent.add_child(turf)
	turf.global_transform = anchor.global_transform
	if cycle != null:
		cycle.changed.connect(turf.set_evening)
	return turf


## The faces the turf draws over (GRASS, LINES) that the ground in `floors` has none of: [] when it has them all.
static func missing_faces(floors: Node) -> Array[String]:
	var have := {}
	for mi: MeshInstance3D in floors.find_children("*", "MeshInstance3D", true, false):
		for n in _surface_names(mi):
			have[n] = true
	var out: Array[String] = []
	for n: String in GRASS + LINES:
		if not have.has(n):
			out.append(n)
	return out


static func _surface_names(mi: MeshInstance3D) -> Array[String]:
	var out: Array[String] = []
	if mi.mesh != null:
		for s in mi.mesh.get_surface_count():
			var m := mi.mesh.surface_get_material(s)
			out.append(m.resource_name if m != null else "")
	return out


## The turf for a match area (SoccerPitch.read_area's fields: size, penalty_area, goal_area, penalty_spot,
## centre_circle, run_off, line_width; and its mowing) at a time of day (0 day, 1 evening).
func setup(a: Dictionary, evening_m := 0.0) -> void:
	name = "Turf"
	area = SoccerPitch.read_area(a)
	evening = evening_m
	mowing = "checks" if String(Bench.args.get("mowing", a.get("mowing", ""))) == "checks" else "stripes"
	if not phone():
		_make_blades()
	if not Quality.changed.is_connected(_on_quality):
		Quality.changed.connect(_on_quality)


## A turf material for a mesh whose frame is not the pitch's: `pitch_in_mesh` is the pitch's frame in the mesh's
## (Transform3D.IDENTITY for a mesh in the pitch's frame). `sink`: how far it lowers its faces (LINE_SINK for the
## ground's lines' faces, 0 for the grass).
func material_for(pitch_in_mesh: Transform3D, sink := 0.0) -> ShaderMaterial:
	var m := (load(MATERIAL) as ShaderMaterial).duplicate() as ShaderMaterial
	_set_area(m)
	m.set_shader_parameter("pitch_centre", Vector2(pitch_in_mesh.origin.x, pitch_in_mesh.origin.z))
	m.set_shader_parameter("pitch_yaw", pitch_in_mesh.basis.get_euler().y)
	m.set_shader_parameter("sink", sink)
	materials.append(m)
	return m


## Follows the club's evening (EveningCycle.changed: 0 day, 1 evening).
func set_evening(m: float) -> void:
	evening = m
	for mat: ShaderMaterial in materials:
		mat.set_shader_parameter("evening", m)
	if _blades_mat != null:
		_blades_mat.set_shader_parameter("evening", m)


func _on_quality(_level: String) -> void:
	for mat: ShaderMaterial in materials:
		mat.set_shader_parameter("lite", lite())
	if _blades_mat != null:
		_blades_mat.set_shader_parameter("lite", lite())


## The camera that draws this world from a viewport of its own (the match's camera in the club: SoccerWatch); the
## blades follow it, and the viewport's own camera again once it is gone.
func follow(cam: Camera3D) -> void:
	_camera = cam


func _set_area(m: ShaderMaterial) -> void:
	var size: Vector2 = area["size"]
	m.set_shader_parameter("pitch_size", size)
	m.set_shader_parameter("run_off", float(area["run_off"]))
	m.set_shader_parameter("line_w", float(area["line_width"]))
	m.set_shader_parameter("circle_r", float(area["centre_circle"]))
	m.set_shader_parameter("penalty_area", area["penalty_area"])
	m.set_shader_parameter("goal_area", area["goal_area"])
	m.set_shader_parameter("penalty_spot", float(area["penalty_spot"]))
	m.set_shader_parameter("stripe_w", stripe_width(size.x))
	m.set_shader_parameter("check_pattern", mowing == "checks")
	m.set_shader_parameter("evening", evening)
	m.set_shader_parameter("lite", lite())
	if not phone():
		for k: String in ["albedo", "normal", "orh"]:
			var path := PICTURES % [k, "2k"]
			if ResourceLoader.exists(path):
				m.set_shader_parameter(k + "_tex", load(path))


## The blades: LAYERS flat squares, the layer's height (0 to 1) in y; the shader lifts them to BLADE_H.
func _make_blades() -> void:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_normal(Vector3.UP)
	for i in LAYERS:
		var k := float(i + 1) / float(LAYERS)
		var c := [Vector3(-PATCH, k, -PATCH), Vector3(PATCH, k, -PATCH), Vector3(PATCH, k, PATCH), Vector3(-PATCH, k, PATCH)]
		for j: int in [0, 1, 2, 0, 2, 3]:
			st.add_vertex(c[j])
	blades = MeshInstance3D.new()
	blades.name = "Blades"
	blades.mesh = st.commit()
	blades.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_blades_mat = (load(BLADES_MATERIAL) as ShaderMaterial).duplicate() as ShaderMaterial
	_set_area(_blades_mat)
	_blades_mat.set_shader_parameter("patch_r", PATCH)
	_blades_mat.set_shader_parameter("blade_h", BLADE_H)
	_blades_mat.set_shader_parameter("min_px", MIN_PX)
	blades.material_override = _blades_mat
	blades.visible = false
	add_child(blades)


func _process(_delta: float) -> void:
	if blades == null:
		return
	var cam := _camera if is_instance_valid(_camera) and _camera.is_inside_tree() else get_viewport().get_camera_3d()
	blades.visible = cam != null and Quality.level != "low" and _place_blades(cam)


## Puts the blades' square on the grass the camera sees nearest, reaching on into the picture; false when no blade
## there would be MIN_PX tall on the screen (a far view: the blades stay hidden and cost nothing).
func _place_blades(cam: Camera3D) -> bool:
	var t := global_transform.affine_inverse() * cam.global_transform
	var o := t.origin
	var half := tan(deg_to_rad(cam.fov) * 0.5)
	var bottom := (-t.basis.z - t.basis.y * half).normalized()   # the ray through the picture's bottom edge
	if o.y < 0.05 or bottom.y > -0.02:
		return false
	var near_hit := o + bottom * (o.y / -bottom.y)
	var vp := cam.get_viewport()
	var rows := float((vp as SubViewport).size.y if vp is SubViewport else (vp as Window).size.y) * vp.scaling_3d_scale
	var px := BLADE_H * sqrt(1.0 - bottom.y * bottom.y) * rows / maxf(0.01, o.distance_to(near_hit) * 2.0 * half)
	if px < MIN_PX:
		return false
	var ahead := Vector3(-t.basis.z.x, 0.0, -t.basis.z.z)
	var focus := near_hit + (ahead.normalized() * PATCH * 0.7 if ahead.length() > 0.01 else Vector3.ZERO)
	blades.position = Vector3(focus.x, 0.0, focus.z)
	_blades_mat.set_shader_parameter("focus", Vector2(focus.x, focus.z))
	return true
