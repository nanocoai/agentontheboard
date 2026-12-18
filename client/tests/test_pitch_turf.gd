extends Node
## Checks the pitch's turf (docs/pitch-turf.md, PitchTurf). In the soccer club the ground's pitch faces (its grass in
## both mowing stripes and its lines' faces) draw the turf and nothing else does; the grass's top stays level with the
## ground around it and the ground's own lines stay under it (the lines' faces lowered by their own material, whatever
## their height); a ground without those faces is named in a warning; the turf has the match area's sizes
## (contract 6) and the pitch's frame in the mesh's; it follows the club's evening; on a computer it has the 2K pictures
## and the blades, which show in close views only and follow the camera given to them (the match's); on a phone it has
## the 1K pictures, the lighter turf and no blades, and a computer at the low quality the lighter turf; of the ten
## builds, the web's and the phones' (their test and pack builds too) leave the 2K pictures out, the computer apps'
## keep them. A turned and moved match area, a moved mesh, and a ground without the grass's materials; the mowing in
## stripes or checks. The stand-in ground's grass draws the turf at its plan's sizes. The grass round the pitch
## (RoughGrass): the ground's grass_rough faces draw it, its wear map has the people's paths, it has the lamps' pools
## and follows the evening, as the club's warm lamps (ClubLamps) do.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_pitch_turf.tscn      (TEST_VERBOSE=1 prints every check)

const SOCCER_DEMO := "res://demo/soccer.json"
const SHADER := "res://app/soccer/turf/pitch_turf.gdshader"
const PackIndex := preload("res://app/office/pack_index.gd")

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"


func _ready() -> void:
	_check(PitchTurf.available(), "the app has the turf (its material and the soccer pack's grass pictures)")
	_frames_of_area()
	_phone()
	_builds()
	_stand_in()
	_check(Feed.load_file(SOCCER_DEMO) == OK, "the soccer demo feed loads")
	await _club()
	print("test_pitch_turf: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> bool:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)
	return ok


func _until(cond: Callable, seconds := 60.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


static func _param(m: Material, k: String) -> Variant:
	return (m as ShaderMaterial).get_shader_parameter(k) if m is ShaderMaterial else null


## A shader parameter as a number; NAN when the material has none or no such number (a check on it then fails, with
## no script error).
static func _number(m: Material, k: String) -> float:
	var v: Variant = _param(m, k)
	return float(v) if v is float or v is int else NAN


static func _is_turf(m: Material) -> bool:
	var sm := m as ShaderMaterial
	return sm != null and sm.shader != null and sm.shader.resource_path == SHADER


static func _picture(m: Material, k: String) -> String:
	var t: Variant = _param(m, k + "_tex")
	return (t as Texture2D).resource_path.get_file() if t is Texture2D else ""


## A ground like the stadium's: a floor root with a pitch mesh (grass in two stripes and the lines' faces) and another
## mesh, `at` from the floors' origin.
static func _ground(at: Transform3D) -> Node3D:
	var floors := Node3D.new()
	var pitch := MeshInstance3D.new()
	pitch.name = "Pitch"
	pitch.transform = at
	var mesh := ArrayMesh.new()
	for key: String in ["grass_a", "grass_b", "line"]:
		var q := PlaneMesh.new()
		var arrays := q.get_mesh_arrays()
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
		var m := StandardMaterial3D.new()
		m.resource_name = key
		mesh.surface_set_material(mesh.get_surface_count() - 1, m)
	pitch.mesh = mesh
	floors.add_child(pitch)
	var other := MeshInstance3D.new()
	other.name = "Ground"
	var om := StandardMaterial3D.new()
	om.resource_name = "grass_rough"
	var box := BoxMesh.new()
	box.material = om
	other.mesh = box
	floors.add_child(other)
	return floors


## The heights the ground's faces are drawn at, in the pitch mesh's frame, each lowered by its material's `sink` (as the
## turf's vertex shader does): {grass_top, grass_bottom, grass_n (the grass's points), lines_top, lines_n (the lines'
## faces' points), around: the ground's height 0.3 m outside the grass at the middle of each side (the faces there
## near the grass's height; NAN where none)}.
static func _levels(floors: Node, pitch: MeshInstance3D) -> Dictionary:
	var out := {"grass_top": -INF, "grass_bottom": INF, "grass_n": 0, "lines_top": -INF, "lines_n": 0, "around": []}
	var to_pitch := pitch.global_transform.affine_inverse()
	var others: Array[PackedVector3Array] = []   # the other faces' triangles, three points each
	var lo := Vector2(INF, INF)
	var hi := Vector2(-INF, -INF)
	for mi: MeshInstance3D in floors.find_children("*", "MeshInstance3D", true, false):
		if mi.mesh == null:
			continue
		var into := to_pitch * mi.global_transform
		for s in mi.mesh.get_surface_count():
			var own := mi.mesh.surface_get_material(s)
			var n := own.resource_name if own != null else ""
			var over := mi.get_surface_override_material(s)
			var sink := _number(over, "sink") if _is_turf(over) else 0.0
			var arrays := mi.mesh.surface_get_arrays(s)
			var verts: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
			var pts := PackedVector3Array()
			for v: Vector3 in verts:
				pts.append(into * (v - Vector3(0.0, sink, 0.0)))
			if n in PitchTurf.GRASS:
				for p in pts:
					out.grass_top = maxf(out.grass_top, p.y)
					out.grass_bottom = minf(out.grass_bottom, p.y)
					lo = Vector2(minf(lo.x, p.x), minf(lo.y, p.z))
					hi = Vector2(maxf(hi.x, p.x), maxf(hi.y, p.z))
				out.grass_n += pts.size()
			elif n in PitchTurf.LINES:
				for p in pts:
					out.lines_top = maxf(out.lines_top, p.y)
				out.lines_n += pts.size()
			else:
				var idx: Variant = arrays[Mesh.ARRAY_INDEX]
				var tris := PackedVector3Array()
				if idx is PackedInt32Array and not (idx as PackedInt32Array).is_empty():
					for i: int in idx:
						tris.append(pts[i])
				else:
					tris = pts
				others.append(tris)
	var mid := (lo + hi) * 0.5
	for at: Vector2 in [Vector2(mid.x, lo.y - 0.3), Vector2(mid.x, hi.y + 0.3), Vector2(lo.x - 0.3, mid.y), Vector2(hi.x + 0.3, mid.y)]:
		var h := NAN
		for tris in others:
			for t in range(0, tris.size() - 2, 3):
				var y := _height_in(tris[t], tris[t + 1], tris[t + 2], at)
				if not is_nan(y) and absf(y - float(out.grass_top)) < 0.25 and (is_nan(h) or y > h):
					h = y
		out.around.append(h)
	return out


## The club's own pitch mesh built again at other heights (the stadium made again): its grass raised by `grass_dy` and
## its lines' faces `line_dy` over the grass; dressed on a ground of its own with the club's ground around it. Its
## heights as drawn (_levels).
func _rebuilt(world: SoccerWorld, pitch: MeshInstance3D, grass_dy: float, line_dy: float) -> Dictionary:
	var mesh := ArrayMesh.new()
	for s in pitch.mesh.get_surface_count():
		var arrays := pitch.mesh.surface_get_arrays(s)
		var own := pitch.mesh.surface_get_material(s)
		var line := own != null and own.resource_name in PitchTurf.LINES
		var verts: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
		for i in verts.size():
			var v := verts[i]
			v.y = grass_dy + line_dy if line else v.y + grass_dy
			verts[i] = v
		arrays[Mesh.ARRAY_VERTEX] = verts
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
		mesh.surface_set_material(s, own)
	var root := Node3D.new()
	add_child(root)
	var copy := MeshInstance3D.new()
	copy.mesh = mesh
	root.add_child(copy)
	copy.global_transform = pitch.global_transform
	var ground := world.floors_root.find_child("Ground", true, false) as MeshInstance3D
	if ground != null:
		var g := MeshInstance3D.new()
		g.mesh = ground.mesh
		root.add_child(g)
		g.global_transform = ground.global_transform
	var parent := Node3D.new()
	root.add_child(parent)
	PitchTurf.dress(parent, world.pitch, world.area, root, null)
	var lv := _levels(root, copy)
	root.free()
	return lv


## The height of triangle a, b, c over the point `at` (x, z), or NAN when it is not over it (or stands on edge).
static func _height_in(a: Vector3, b: Vector3, c: Vector3, at: Vector2) -> float:
	var d := (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)
	if absf(d) < 1e-9:
		return NAN
	var u := ((b.x - at.x) * (c.z - at.y) - (c.x - at.x) * (b.z - at.y)) / d
	var v := ((c.x - at.x) * (a.z - at.y) - (a.x - at.x) * (c.z - at.y)) / d
	var w := 1.0 - u - v
	if u < -1e-6 or v < -1e-6 or w < -1e-6:
		return NAN
	return a.y * u + b.y * v + c.y * w


# --- the pitch's frame in the mesh's --------------------------------------------------------------------------------

## A turned and moved match area over a moved mesh: the turf works in the pitch's frame all the same.
func _frames_of_area() -> void:
	var root := Node3D.new()
	add_child(root)
	var floors := _ground(Transform3D(Basis.IDENTITY, Vector3(1.0, 0.0, 2.0)))
	root.add_child(floors)
	var anchor := Node3D.new()
	anchor.transform = Transform3D(Basis(Vector3.UP, 0.4), Vector3(6.0, 0.0, -3.0))
	root.add_child(anchor)
	var parent := Node3D.new()
	root.add_child(parent)
	var area := SoccerPitch.read_area({"size": [40, 25], "penalty_area": [6, 13], "goal_area": [2.5, 6], "penalty_spot": 5,
		"centre_circle": 4, "run_off": 2, "line_width": 0.12})
	var turf := PitchTurf.dress(parent, anchor, area, floors, null)
	if not _check(turf != null, "a ground with the grass's materials gets the turf"):
		root.queue_free()
		return
	var pitch := floors.get_node("Pitch") as MeshInstance3D
	var m := pitch.get_surface_override_material(0)
	_check(_is_turf(m) and pitch.get_surface_override_material(1) == m, "its grass in both stripes draws one turf")
	# the lines' faces here are as high as the grass: their own copy lowers them all the same, and the grass not at all
	var lm := pitch.get_surface_override_material(2)
	_check(_is_turf(lm) and lm != m and is_equal_approx(_number(lm, "sink"), PitchTurf.LINE_SINK)
			and is_equal_approx(_number(m, "sink"), 0.0) and _param(lm, "pitch_size") == _param(m, "pitch_size")
			and _param(lm, "pitch_centre") == _param(m, "pitch_centre"),
		"its lines' faces draw a copy that lowers them under the grass (%.3f m), whatever their height; the grass stays"
			% _number(lm, "sink"))
	_check(PitchTurf.missing_faces(floors).is_empty(), "a ground with all the faces: no warning")
	_check((floors.get_node("Ground") as MeshInstance3D).get_surface_override_material(0) == null,
		"a mesh without the grass's materials keeps its own")
	var c: Vector2 = _param(m, "pitch_centre")
	_check(c.is_equal_approx(Vector2(5.0, -5.0)) and is_equal_approx(_number(m, "pitch_yaw"), 0.4),
		"the pitch's frame in the mesh's: its centre and its turn (%s, %.3f)" % [c, _number(m, "pitch_yaw")])
	_check(_param(m, "pitch_size") == Vector2(40, 25) and _param(m, "penalty_area") == Vector2(6, 13)
			and _param(m, "goal_area") == Vector2(2.5, 6) and is_equal_approx(_number(m, "penalty_spot"), 5.0)
			and is_equal_approx(_number(m, "circle_r"), 4.0) and is_equal_approx(_number(m, "run_off"), 2.0)
			and is_equal_approx(_number(m, "line_w"), 0.12),
		"the markings' sizes are the match area's")
	_check(is_equal_approx(_number(m, "stripe_w"), 4.0) and not bool(_param(m, "check_pattern")),
		"ten mowing stripes along the pitch (4 m on 40 m)")
	_check(turf.get_parent() == parent and turf.global_transform.is_equal_approx(anchor.global_transform),
		"the turf's node sits on the pitch's anchor")
	var bare := _ground(Transform3D.IDENTITY)
	for s in 3:
		((bare.get_node("Pitch") as MeshInstance3D).mesh.surface_get_material(s) as Material).resource_name = "paint"
	root.add_child(bare)
	_check(PitchTurf.dress(parent, anchor, area, bare, null) == null, "a ground without them keeps its look (no turf)")
	_check(PitchTurf.missing_faces(bare) == ["grass_a", "grass_b", "line"], "and a warning names the faces it lacks (%s)"
		% [PitchTurf.missing_faces(bare)])
	var no_lines := _ground(Transform3D.IDENTITY)
	((no_lines.get_node("Pitch") as MeshInstance3D).mesh.surface_get_material(2) as Material).resource_name = "paint"
	root.add_child(no_lines)
	_check(PitchTurf.dress(parent, anchor, area, no_lines, null) != null and PitchTurf.missing_faces(no_lines) == ["line"],
		"a ground without the lines' faces: the turf, and a warning that its own lines may show (%s)"
			% [PitchTurf.missing_faces(no_lines)])
	# the mowing: the match area's, or the --mowing= argument
	var checks := PitchTurf.new()
	checks.setup({"mowing": "checks"})
	_check(checks.mowing == "checks" and bool(_param(checks.material_for(Transform3D.IDENTITY), "check_pattern")),
		"a match area mown in checks: the check pattern")
	checks.free()
	Bench.args["mowing"] = "checks"
	checks = PitchTurf.new()
	checks.setup({})
	_check(bool(_param(checks.material_for(Transform3D.IDENTITY), "check_pattern")), "--mowing=checks: the check pattern")
	checks.free()
	Bench.args.erase("mowing")
	_check(String(SoccerWorld.read_area({"match_area": {"mowing": "checks"}})["mowing"]) == "checks"
			and String(SoccerWorld.read_area({})["mowing"]) == "stripes",
		"the layout's match area: its mowing, stripes when it has none")
	root.queue_free()


# --- the builds ---------------------------------------------------------------------------------------------------

## The web and phone builds leave the 2K pictures out (the turf keeps the 1K ones there: _phone, PitchTurf.material);
## the computer apps keep them.
func _builds() -> void:
	var cf := ConfigFile.new()
	if not _check(cf.load("res://export_presets.cfg") == OK, "the export presets load"):
		return
	var excludes := {}   # preset name: its exclude filter's patterns
	for s in cf.get_sections():
		if s.begins_with("preset.") and not s.ends_with(".options"):
			var pats := PackedStringArray()
			for f in String(cf.get_value(s, "exclude_filter", "")).split(",", false):
				pats.append(f.strip_edges())
			excludes[String(cf.get_value(s, "name", ""))] = pats
	var two := "packs/soccer/assets/textures/grass005/grass005_normal_2k.jpg"
	var one := "packs/soccer/assets/textures/grass005/grass005_normal_1k.jpg"
	# every build: the web's and the phones' (their test builds and pack builds too) leave the 2K pictures out, the
	# computer apps' keep them; all keep the 1K ones
	var lite := ["Web", "Android", "iOS", "pack mobile", "Android tests", "iOS tests", "Android school", "Web school"]
	var full := ["macOS", "macOS private bench", "pack desktop", "Windows Desktop", "macOS school"]
	var names := excludes.keys()
	names.sort()
	var known := lite + full
	known.sort()
	_check(names == known, "the builds are the thirteen known ones, each with its pictures decided (%s)" % [names])
	var wrong: Array[String] = []
	for n: String in excludes:
		if _left_out(two, excludes[n]) != (n in lite) or _left_out(one, excludes[n]):
			wrong.append(n)
	_check(wrong.is_empty(), "the web and phone builds leave the 2K pictures out, the computer apps keep them, all keep the 1K ones (wrong: %s)" % [wrong])


static func _left_out(path: String, patterns: PackedStringArray) -> bool:
	for f in patterns:
		if path.matchn(f):
			return true
	return false


# --- phones -------------------------------------------------------------------------------------------------------

## On a phone: the 1K pictures, one sampling and no detail normal, and no blades.
func _phone() -> void:
	Bench.args["phone"] = true
	var turf := PitchTurf.new()
	turf.setup({})
	var m := turf.material_for(Transform3D.IDENTITY)
	_check(bool(_param(m, "lite")) and _picture(m, "albedo") == "grass005_albedo_1k.jpg"
			and _picture(m, "normal") == "grass005_normal_1k.jpg" and _picture(m, "orh") == "grass005_orh_1k.jpg",
		"on a phone: the lighter turf with the 1K pictures (%s)" % _picture(m, "albedo"))
	_check(turf.blades == null, "on a phone: no blades")
	turf.free()
	Bench.args.erase("phone")
	turf = PitchTurf.new()
	turf.setup({})
	m = turf.material_for(Transform3D.IDENTITY)
	_check(not bool(_param(m, "lite")) and _picture(m, "albedo") == "grass005_albedo_2k.jpg"
			and _picture(m, "normal") == "grass005_normal_2k.jpg" and _picture(m, "orh") == "grass005_orh_2k.jpg",
		"on a computer: the full turf with the 2K pictures (%s)" % _picture(m, "albedo"))
	_check(turf.blades != null and turf.blades.cast_shadow == GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			and _picture(turf.blades.material_override, "orh") == "grass005_orh_2k.jpg",
		"on a computer: the blades, with no shadow of their own")
	# a slow computer: Auto steps down to low, and the turf gets lighter until it steps up again
	var was := Quality.level
	Quality.set_level("low", "chosen")
	_check(bool(_param(m, "lite")) and _picture(m, "albedo") == "grass005_albedo_2k.jpg",
		"a computer at the low quality: the lighter turf (its 2K pictures stay)")
	Quality.set_level("high", "chosen")
	_check(not bool(_param(m, "lite")), "and the full turf again at high")
	Quality.set_level(was, "chosen")
	turf.free()


# --- the stand-in ground ------------------------------------------------------------------------------------------

## The stand-in ground's quad draws the turf in its own frame, at the plan's sizes.
func _stand_in() -> void:
	var plan := SoccerPlan.new()
	plan.L = 20.0
	plan.W = 13.0
	plan.area_d = 6.0
	plan.area_w = 6.5
	plan.box_d = 2.5
	plan.box_w = 3.0
	plan.spot_d = 5.0
	plan.circle_r = 4.0
	plan.line_w = 0.12
	plan.run_off = 2.0
	var p := SoccerPitch.new()
	p.setup(plan, true)
	var grass := p.get_node("Grass") as MeshInstance3D
	var m := grass.material_override
	_check(_is_turf(m) and p.turf != null and p.turf.get_parent() == p, "the stand-in's grass draws the turf")
	_check(_param(m, "pitch_size") == Vector2(40, 26) and _param(m, "penalty_area") == Vector2(6, 13)
			and _param(m, "goal_area") == Vector2(2.5, 6) and is_equal_approx(_number(m, "penalty_spot"), 5.0)
			and is_equal_approx(_number(m, "circle_r"), 4.0) and _param(m, "pitch_centre") == Vector2.ZERO
			and is_equal_approx(_number(m, "pitch_yaw"), 0.0),
		"at the plan's sizes, in the pitch's own frame")
	_check(is_equal_approx(_number(m, "evening"), 1.0), "under the stand-in's floodlights: the evening turf")
	p.free()


# --- the soccer club ----------------------------------------------------------------------------------------------

func _club() -> void:
	var world := WorldTheme.instantiate(Feed.office()) as SoccerWorld
	if not _check(world != null, "the soccer club's scene"):
		return
	add_child(world)
	if not _check(await _until(func() -> bool: return world.is_crowd_ready(), 90.0), "the club loads with its people"):
		return
	var turf := world.turf
	if not _check(turf != null, "the club has its turf"):
		return
	var pitch := world.floors_root.find_child("Pitch", true, false) as MeshInstance3D
	var names: Array[String] = []
	var turfed := 0
	var m: Material = null
	for s in pitch.mesh.get_surface_count():
		var own := pitch.mesh.surface_get_material(s)
		names.append(own.resource_name if own != null else "")
		if _is_turf(pitch.get_surface_override_material(s)):
			turfed += 1
			m = pitch.get_surface_override_material(s)
	_check(turfed == names.size() and names.has("grass_a") and names.has("grass_b") and names.has("line"),
		"the ground's pitch: its grass in both stripes and its lines' faces draw the turf (%s)" % [names])
	var others := 0
	for mi: MeshInstance3D in world.floors_root.find_children("*", "MeshInstance3D", true, false):
		if mi != pitch and mi.mesh != null:
			for s in mi.mesh.get_surface_count():
				if _is_turf(mi.get_surface_override_material(s)):
					others += 1
	_check(others == 0, "and nothing else in the ground does")
	var area := world.area
	_check(_param(m, "pitch_size") == area["size"] and _param(m, "penalty_area") == area["penalty_area"]
			and _param(m, "goal_area") == area["goal_area"]
			and is_equal_approx(_number(m, "penalty_spot"), float(area["penalty_spot"]))
			and is_equal_approx(_number(m, "circle_r"), float(area["centre_circle"]))
			and is_equal_approx(_number(m, "line_w"), float(area["line_width"]))
			and is_equal_approx(_number(m, "run_off"), float(area["run_off"])),
		"the turf's markings are the layout's match area (contract 6)")
	var at := pitch.global_transform.affine_inverse() * world.pitch.global_transform
	_check((_param(m, "pitch_centre") as Vector2).is_equal_approx(Vector2(at.origin.x, at.origin.z)),
		"its centre is the match area's in the mesh's frame")
	_check(turf.global_transform.is_equal_approx(world.pitch.global_transform), "the turf's node is on the pitch's anchor")
	_check(turf.mowing == "stripes" and not bool(_param(m, "check_pattern")), "the club ground is mown in stripes")
	# as drawn (each face lowered by its material's sink): the grass level with the ground around it, the ground's own
	# lines under the grass
	var lv := _levels(world.floors_root, pitch)
	_check(int(lv.grass_n) > 0 and float(lv.grass_top) - float(lv.grass_bottom) < 0.002,
		"the ground's grass, flat (%d points, within %.4f m)" % [int(lv.grass_n), float(lv.grass_top) - float(lv.grass_bottom)])
	var level := true
	for h: float in lv.around:
		level = level and not is_nan(h) and absf(float(lv.grass_top) - h) < 0.01
	_check(level, "the grass's top is level with the ground around it on its four sides (%.4f m; the ground %s)"
		% [float(lv.grass_top), lv.around])
	_check(int(lv.lines_n) > 0 and float(lv.lines_top) < float(lv.grass_bottom) - 0.005,
		"the ground's own lines stay under the grass (their top %.4f m, the grass %.4f m)" % [float(lv.lines_top), float(lv.grass_bottom)])
	var code := (load(SHADER) as Shader).code
	_check(code.contains("VERTEX.y -= sink;") and not code.contains("VERTEX.y >"),
		"the turf lowers a face by its material's sink only, not by its height")
	# the club's pitch built again at other heights: the grass raised 5 mm stays there (it does not drop under the
	# ground around it), and lines' faces only 2 mm over the grass still go under it
	lv = _rebuilt(world, pitch, 0.005, 0.012)
	var flat := true
	for h: float in lv.around:
		flat = flat and not is_nan(h) and absf(float(lv.grass_top) - h) < 0.01
	_check(absf(float(lv.grass_top) - 0.005) < 0.0005 and flat and float(lv.lines_top) < float(lv.grass_bottom) - 0.005,
		"the grass raised 5 mm: it stays there, level with the ground around it, the lines under it (%.4f m, %.4f m)"
			% [float(lv.grass_top), float(lv.lines_top)])
	lv = _rebuilt(world, pitch, 0.0, 0.002)
	_check(float(lv.lines_top) < float(lv.grass_bottom) - 0.005 and absf(float(lv.grass_top)) < 0.0005,
		"lines' faces 2 mm over the grass: still under it (their top %.4f m)" % float(lv.lines_top))
	# the blades: hidden from the overview, on the grass in a close view, after the camera they are given
	await _frames(2)
	_check(turf.blades != null and not turf.blades.visible, "far views: the blades stay hidden")
	var overview := get_viewport().get_camera_3d()
	var window := get_tree().root.size
	get_tree().root.size = Vector2i(1280, 720)   # a headless window is 64 pixels square: no blade is tall on it
	var cam := Camera3D.new()
	world.add_child(cam)
	cam.fov = 34.0
	cam.global_transform = Transform3D.IDENTITY.looking_at(Vector3(0.0, -2.2, -7.0)).translated(Vector3(2.0, 2.4, 6.0))
	cam.make_current()
	await _frames(2)
	var spot := turf.to_local(cam.global_position)
	_check(turf.blades.visible and turf.blades.position.distance_to(Vector3(spot.x, 0.0, spot.z - 9.0)) < 5.0,
		"a close view: the blades show, on the grass ahead of the camera (%s)" % turf.blades.position)
	overview.make_current()
	cam.queue_free()
	get_tree().root.size = window
	await _frames(2)
	_check(not turf.blades.visible, "the overview again: hidden")
	var vp := SubViewport.new()
	vp.size = Vector2i(800, 450)
	vp.world_3d = world.get_world_3d()
	add_child(vp)
	var match_cam := Camera3D.new()
	vp.add_child(match_cam)
	match_cam.fov = 34.0
	var toward := Transform3D.IDENTITY.looking_at(Vector3(0.0, -2.2, 7.0))
	match_cam.global_transform = toward.translated(Vector3(-4.0, 2.4, -6.0))
	turf.follow(match_cam)
	await _frames(2)
	spot = turf.to_local(match_cam.global_position)
	_check(turf.blades.visible and turf.blades.position.distance_to(Vector3(spot.x, 0.0, spot.z + 9.0)) < 5.0,
		"the camera it follows (the match's): the blades on the grass ahead of it (%s)" % turf.blades.position)
	vp.queue_free()
	await _frames(2)
	_check(not turf.blades.visible, "once it is gone: the viewport's own camera again (the overview: hidden)")
	# the club's evening
	var cycle := world.get_node("Evening") as EveningCycle
	cycle.set_mode(EveningCycle.Mode.EVENING)
	_check(await _until(func() -> bool: return is_equal_approx(_number(m, "evening"), 1.0), 10.0),
		"the evening: the turf follows the club's light (%.2f)" % _number(m, "evening"))
	_check(world.rough != null and is_equal_approx(_number(world.rough.material, "evening"), 1.0),
		"and the rough grass (its night green and the lamps' pools)")
	_check(world.lamps != null and world.lamps.get_child_count() > 0 and world.lamps.get_children().all(
		func(l: Node) -> bool: return (l as Light3D).visible and (l as Light3D).light_energy > 0.5),
		"and the club's warm lamps are on")
	cycle.set_mode(EveningCycle.Mode.DAY)
	_check(await _until(func() -> bool: return is_equal_approx(_number(m, "evening"), 0.0), 10.0),
		"and the day again")
	var lamps: Array = world.lamps.lights() if world.lamps != null else []
	_check(world.rough != null and is_equal_approx(_number(world.rough.material, "evening"), 0.0)
		and not lamps.is_empty() and lamps.all(func(l: Light3D) -> bool: return not l.visible),
		"the rough grass by day, the warm lamps off")
	# the web's warm-up of the evening's shaders (EveningCycle.warm_lamps, on the Compatibility renderer only): its two
	# frames have the lamps that are off on at a strength that changes no pixel, and then the lamps as they were
	var lit := EveningCycle.light_up(lamps)
	_check(not lamps.is_empty() and lit.size() == lamps.size() and lamps.all(func(l: Light3D) -> bool:
			return l.visible and is_equal_approx(l.light_energy, EveningCycle.WARM_ENERGY)),
		"the web's warm-up lights the club's lamps for its frames, at %s" % EveningCycle.WARM_ENERGY)
	EveningCycle.put_back(lit)
	_check(not lamps.is_empty() and lamps.all(func(l: Light3D) -> bool: return not l.visible and l.light_energy == 0.0),
		"and after them the lamps are off again, as by day")
	_check(EveningCycle.light_up([]).is_empty(), "a warm-up with no lamp off lights none")
	# the people's warm-up (EveningCycle.warm_meshes): the lamps light one mesh at a time through a layer of its own
	var masks: Array = lamps.map(func(l: Light3D) -> int: return l.light_cull_mask)
	var one := EveningCycle.light_up(lamps, EveningCycle.WARM_LAYER)
	_check(not lamps.is_empty() and one.size() == lamps.size() and lamps.all(func(l: Light3D) -> bool:
			return l.visible and l.light_cull_mask == EveningCycle.WARM_LAYER),
		"the people's warm-up lights the lamps for one layer only")
	EveningCycle.put_back(one)
	_check(lamps.map(func(l: Light3D) -> int: return l.light_cull_mask) == masks and lamps.all(func(l: Light3D) -> bool:
			return not l.visible), "and after it the lamps have their own cull masks again, off")
	_check(not world.characters.is_empty() and world.characters.values().all(func(c: Variant) -> bool:
			return (c as Node).find_children("*", "MeshInstance3D", true, false).all(func(mi: MeshInstance3D) -> bool:
				return mi.layers & EveningCycle.WARM_LAYER == 0)),
		"no person's mesh is on the warm-up's layer (%d) after it" % EveningCycle.WARM_LAYER)
	_rough(world)
	world.queue_free()
	await _frames(2)


## The grass round the pitch (RoughGrass): the ground's faces with the material grass_rough draw it and nothing else
## does; on a phone, the lighter grass; its wear map has the people's paths: worn on the warm-up's spots and on the
## walking graph's lines, not far from them.
func _rough(world: SoccerWorld) -> void:
	var g := world.rough
	if not _check(g != null and RoughGrass.available(), "the club has its rough grass"):
		return
	var faces := 0
	var drawn := 0
	var others := 0
	for mi: MeshInstance3D in world.floors_root.find_children("*", "MeshInstance3D", true, false):
		if mi.mesh == null:
			continue
		for s in mi.mesh.get_surface_count():
			var own := mi.mesh.surface_get_material(s)
			var over := mi.get_surface_override_material(s)
			if own != null and own.resource_name == "grass_rough":
				faces += 1
				drawn += 1 if over == g.material else 0
			elif over == g.material:
				others += 1
	_check(faces >= 2 and drawn == faces and others == 0,
		"the ground's grass_rough faces draw the rough grass (%d of %d), nothing else does (%d)" % [drawn, faces, others])
	_check(bool(_param(g.material, "lite")) == PitchTurf.lite(), "the lighter grass when the turf is the lighter one")
	var lay := world.layout
	var spots := 0
	var worn_spots := 0
	for st: Dictionary in lay.get("seats", []):
		if String(st.get("group", "")) == "warmup":
			var p: Array = st["position"]
			spots += 1
			worn_spots += 1 if _wear(g, Vector2(p[0], p[2])) > 0.5 * RoughGrass.SPOT_WEAR else 0
	_check(spots > 0 and worn_spots == spots, "the warm-up's spots are worn (%d of %d)" % [worn_spots, spots])
	var paths := RoughGrass.paths_of(lay, PackIndex.pack_dir(world.layout_pack))
	var on_line := 0
	for sg in paths:
		on_line += 1 if _wear(g, (sg[0] + sg[1]) * 0.5) > 0.2 else 0
	_check(paths.size() > 20 and on_line >= paths.size() * 0.9,
		"the walking graph's lines are worn (%d of %d at their middles)" % [on_line, paths.size()])
	_check(_wear(g, Vector2(-30.0, 22.0)) == 0.0 and _wear(g, Vector2(0.0, 0.0)) < 0.05,
		"and not far from them: a corner of the ground, the pitch's middle")
	var a := world.area
	var half: Vector2 = (a["size"] as Vector2) / 2.0 + Vector2.ONE * float(a["run_off"])
	var frame: Variant = _param(g.material, "turf_frame")
	var centre: Vector3 = a["centre"]
	var at := Vector2((frame as Vector4).x, (frame as Vector4).y) if frame is Vector4 else Vector2(INF, INF)
	_check(_param(g.material, "turf_half") == half and at.is_equal_approx(Vector2(centre.x, centre.z)),
		"its last metre turns toward the turf: the turf's edge from the match area (half %s)" % half)
	var inc := FileAccess.get_file_as_string("res://app/soccer/turf/pitch_turf.gdshaderinc")
	var own := (load(RoughGrass.MATERIAL) as ShaderMaterial).shader.code
	_check(not _uniform(own, "turf_tint").is_empty() and _uniform(own, "turf_tint") == _uniform(inc, "grass_tint")
		and _uniform(inc, "grass_gain") == "1.0", "toward the turf's own green: its grass_tint (%s) times its grass_gain (%s)"
			% [_uniform(inc, "grass_tint"), _uniform(inc, "grass_gain")])
	_check(not _uniform(own, "turf_evening").is_empty() and _uniform(own, "turf_evening") == _uniform(inc, "evening_tint"),
		"and in the evening too: its evening_tint (%s)" % _uniform(inc, "evening_tint"))
	var pools := RoughGrass.pools_of(lay)
	var lit := 0
	for q: Vector4 in pools:
		lit += 1 if q.z > 1.0 and q.w > 0.0 else 0
	_check(pools.size() == RoughGrass.POOLS and lit >= 3 and _param(g.material, "pools") == pools,
		"the club's lamps throw their pools on the grass in the evening (%d of the layout's lights of type pool)" % lit)
	_check(RoughGrass.pools_of({"lights": [{"type": "pool", "position": [1, 0, 2], "range": 3, "evening": {"intensity": 0.5}},
		{"type": "spot", "position": [9, 9, 9]}]}) == PackedVector4Array([Vector4(1, 2, 3, 0.5)] + [Vector4.ZERO, Vector4.ZERO,
		Vector4.ZERO, Vector4.ZERO, Vector4.ZERO, Vector4.ZERO, Vector4.ZERO]), "a pool's x, z, reach and strength; nothing from other lights")


## A uniform's default in shader code, as written ("" when there is none).
static func _uniform(code: String, uname: String) -> String:
	var re := RegEx.create_from_string("uniform\\s+\\w+\\s+" + uname + "\\s*(?::[^=;]*)?=\\s*([^;]+);")
	var m := re.search(code)
	return m.get_string(1).strip_edges() if m != null else ""


## The wear map's value (0 to 1) at `p` (world x, z): 0 outside it.
static func _wear(g: RoughGrass, p: Vector2) -> float:
	if g.wear_map == null or not g.wear_rect.has_point(p):
		return 0.0
	var q := (p - g.wear_rect.position) / RoughGrass.WEAR_M
	return g.wear_map.get_pixel(clampi(int(q.x), 0, g.wear_map.get_width() - 1), clampi(int(q.y), 0, g.wear_map.get_height() - 1)).r
