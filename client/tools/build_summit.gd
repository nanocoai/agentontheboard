# SPDX-License-Identifier: Apache-2.0
extends SceneTree
## Summit Stadium. Run after the soccer pack has been imported:
##   Godot --headless --path client --script res://tools/build_summit.gd
## Only writes packs/soccer/summit. The lower bowl, paths, pitch and clubhouse use
## the existing club's layout and baked floor parts. All new art is batched by
## material. The app adds match effects to these data-only meshes at run time.

const Kit := preload("res://tools/place_kit.gd")
const Valley := preload("res://tools/summit_land.gd")
const Sections := preload("res://app/soccer/summit/summit_sections.gd")
const CLUB := "res://packs/soccer/stadium/"
const OUT := "res://packs/soccer/summit/"
const INK := Color("0c1a36")
const SLATE := Color("203956")
const STEEL := Color("3d607e")
const ICE := Color("e1eef8")
const CYAN := Color("48f8ef")
const BLUE := Color("1464bb")
const GOLD := Color("ffba57")
const WHITE := Color("fff9e8")

var _mats := {}
var _errors := 0


func _init() -> void:
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(OUT + "parts"))
	_layout()
	if OS.get_cmdline_user_args().has("--layout"):
		quit(_errors)
		return
	var scaffold := (load(CLUB + "ground.tscn") as PackedScene).instantiate() as Node3D
	scaffold.scene_file_path = ""
	# Keep all seven parts with lightmap UVs. The new floodlight array is on
	# the canopy, so the four old uprights are hidden but keep their bake anchors.
	for part in ["Leaves", "Trees", "Town", "Land", "Boards", "LampHeads", "Fence"]:
		scaffold.get_node(part).free()
	scaffold.get_node("Floodlights").visible = false
	# The old safety mesh grouped the dugout covers and fence with the goal nets.
	# Keep the covers. The new nets have extra vertices to move on impact.
	var remaining := (scaffold.get_node("Nets").mesh as ArrayMesh).duplicate() as ArrayMesh
	for i in range(remaining.get_surface_count() - 1, -1, -1):
		if remaining.surface_get_name(i) in ["net", "chainlink"]:
			remaining.surface_remove(i)
	_part(scaffold, "Nets", remaining)
	for key: String in ["stone", "alloy", "massif", "firmament", "towers", "pennant", "beacon", "ice", "gold", "lamp", "ribbon", "rope", "supporter", "helmet"]:
		var m := StandardMaterial3D.new()
		m.resource_name = "summit_" + key
		m.vertex_color_use_as_albedo = true
		m.vertex_color_is_srgb = true
		m.roughness = 0.75
		if key == "alloy":
			m.metallic = 0.35
			m.roughness = 0.36
		if key == "rope":
			m.cull_mode = BaseMaterial3D.CULL_DISABLED
		if key in ["beacon", "ice", "gold", "lamp"]:
			var energy := 0.5
			m.emission_enabled = true
			m.emission = CYAN if key == "ice" else (WHITE if key == "lamp" else GOLD)
			m.emission_energy_multiplier = 1.2 if key == "lamp" else energy
			m.set_meta("base_energy", m.emission_energy_multiplier)
			m.set_meta("evening_gain", 3.5 if key == "lamp" else 1.0)
		_mats[key] = m
	_check(ResourceSaver.save(_fan().mesh(_mats), OUT + "parts/supporter.res", ResourceSaver.FLAG_COMPRESS))
	_check(ResourceSaver.save(_helmet().mesh(_mats), OUT + "parts/helmet.res", ResourceSaver.FLAG_COMPRESS))
	# Split only at the sides where a player can swing the camera right
	# through a roof or terrace. Each section of fans follows the same cut.
	var groups := {}
	for tier: Array in Sections.TIERS:
		var group: String = tier[5]
		if not groups.has(group):
			groups[group] = Kit.new()
		_tier(groups[group], tier)
		_flags(groups[group], tier)
	_balc(groups["Galleries"])
	_concourse(groups["Galleries"])
	_chalet(groups["Galleries"])
	for group: String in groups:
		_part(scaffold, group, groups[group].mesh(_mats))
	var roof := Kit.new()
	_roof(roof, Vector3(0, 9.4, -16.2), 0, 35.6, 9.0, 8, 1.0)
	_part(scaffold, "Canopies", roof.mesh(_mats))
	roof = Kit.new()
	_roof(roof, Vector3(-19.55, 7.3, 0), 90, 23.5, 10.3, 6, 0.85)
	_part(scaffold, "WestCanopy", roof.mesh(_mats))
	roof = Kit.new()
	_roof(roof, Vector3(30.5, 6.9, 1.0), -90, 27.3, 9.5, 6, 0.95)
	_part(scaffold, "EastCanopy", roof.mesh(_mats))
	var pitch := Kit.new()
	_touchline(pitch)
	_part(scaffold, "Touchline", pitch.mesh(_mats), true)
	_part(scaffold, "GoalNets", _cords().mesh(_mats))
	_part(scaffold, "AlpineValley", Valley.new().build().mesh(_mats))
	var scene := PackedScene.new()
	var path := OUT + "ground.tscn"
	_check(scene.pack(scaffold))
	_check(ResourceSaver.save(scene, path))
	scaffold.free()
	print("build_summit: ", path, "  errors: ", _errors)
	quit(_errors)


func _check(err: Error) -> void:
	if err != OK:
		push_error("build_summit: " + error_string(err))
		_errors += 1


func _layout() -> void:
	var d: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(CLUB + "layout.json"))
	d["id"] = "summit"
	d["name"] = "Summit Stadium"
	d["generator"] = "client/tools/build_summit.gd (lower seats, paths, match area and lights from stadium/layout.json)"
	d["match_area"]["mowing"] = "checks"
	d["environment"]["background"]["day"] = ["#448ad6", "#97d2f1", "#ffe4ca"]
	d["environment"]["background"]["evening"] = ["#151f50", "#824e86", "#f59477"]
	d["environment"]["grade"]["tint"] = [1.0, 1.0, 1.025]
	d["environment"]["grade"]["vignette"] = 0.16
	d["environment"]["bloom"]["day"] = [0.23, 0.43, 1.7]
	d["environment"]["bloom"]["evening"] = [0.449, 0.538, 1.275]
	d["environment"]["fog"] = {"near": 35.0, "far": 600.0, "day": "#92bde4", "evening": "#524c86"}
	var cameras: Array = d["cameras"]
	for c: Dictionary in cameras:
		if c["id"] == "default":
			c["position"] = [13.8, 7.7, 21.8]
			c["target"] = [5.9, 2.9, -8.1]
			c["fov"] = 42
			c["purpose"] = "The ground from the upper south seats, looking towards the peaks."
		if c["id"] == "phone":
			c["position"] = [1.3, 13.2, 20.8]
			c["target"] = [18.7, 1.52, -2.8]
			c["fov"] = 38
			c["portrait_fov"] = 48
			c["purpose"] = "The clubhouse and the east goal from the south seats."
		if c["id"] == "clubhouse":
			c["position"] = [25.6, 7.4, 9.8]
			c["target"] = [23.2, 1.9, -10.9]
			c["fov"] = 32
		if c["id"] == "warmup":
			c["position"] = [25.2, 9.75, 16.5]
			c["target"] = [20.2, 0.9, 2.0]
			c["fov"] = 36
		if c["id"] == "broadcast":
			c["position"] = [0, 13.9, 36]
			c["target"] = [0, 2.5, -10.5]
			c["fov"] = 32
	cameras.append({"id": "peaks", "view": "peaks", "name": "The peaks", "position": [-8.6, 3.28, 8.7],
		"target": [1.2, 2.61, -3.23], "fov": 45, "near": 0.35, "far": 1500})
	var f := FileAccess.open(OUT + "layout.json", FileAccess.WRITE)
	if f == null:
		_check(FileAccess.get_open_error())
		return
	f.store_string(JSON.stringify(d, "  ", false) + "\n")


## Only the small dynamic trim at pitch level casts extra shadows. Shadows from
## the grandstands would cross the action and need a much larger shadow map.
func _part(floor_root: Node3D, label: String, mesh: ArrayMesh, shadows := false) -> void:
	var path := OUT + "parts/" + label.to_snake_case() + ".res"
	mesh.resource_name = label
	_check(ResourceSaver.save(mesh, path, ResourceSaver.FLAG_COMPRESS))
	var mi := floor_root.get_node_or_null(label) as MeshInstance3D
	if mi == null:
		mi = MeshInstance3D.new()
		mi.name = label
		floor_root.add_child(mi)
		mi.owner = floor_root
	mi.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadows else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.layers = 2 if label == "AlpineValley" else 4
	mi.mesh = load(path)
	var tris := 0
	for i in mesh.get_surface_count():
		tris += mesh.surface_get_array_index_len(i) / 3
	print(label, "  ", tris, " triangles / ", mesh.get_surface_count(), " surfaces")


func _tier(k: Kit, section: Array) -> void:
	k.xform = Sections.frame(section)
	var span: float = section[2]
	var rows: int = section[3]
	var base: float = (section[0] as Vector3).y
	var half := span / 2.0
	var step := Sections.RISE
	var d := Sections.DEPTH
	for j in rows:
		var y := j * step
		var z := -j * d
		k.colour = SLATE.lerp(INK, float(j % 2) * 0.45)
		k.box_from(Vector3(-half, -base, z - d), Vector3(half, y, z), "stone")
		k.colour = BLUE if int(section[4]) == 0 else Color("912b50")
		k.box(Vector3(0, y + 0.2, z - 0.57), Vector3(span, 0.4, 0.12), "stone")
		for x: float in [-half + 0.28, half - 0.28, -5.0, 5.0]:
			if absf(x) > half:
				continue
			k.colour = STEEL
			k.box(Vector3(x, y + 0.09, z - 0.51), Vector3(0.55, 0.18, 0.4), "alloy")
			k.colour = GOLD
			k.box(Vector3(x, y + 0.18, z - 0.30), Vector3(0.52, 0.042, 0.045), "gold")
	k.colour = INK
	k.box(Vector3(0, -0.21, 0.1), Vector3(span, 0.8, 0.32), "alloy")
	_ribbon(k, Vector3(0, -0.19, 0.269), span, 0.61)
	k.colour = ICE
	k.beam(Vector3(-half, 0.53, 0.03), Vector3(half, 0.53, 0.03), 0.04, 0.045, "alloy")
	for x in range(ceili(-half), floori(half) + 1, 2):
		k.beam(Vector3(x, 0.07, 0.03), Vector3(x, 0.53, 0.03), 0.052, 0.052, "alloy")
	k.colour = CYAN
	k.beam(Vector3(-half, 0.13, 0.26), Vector3(half, 0.13, 0.26), 0.06, 0.034, "ice")
	k.xform = Transform3D.IDENTITY


## Each cloth is stitched to a tapered mast and sampled along its span.
## One shared material takes both colours from the current match.
func _flags(k: Kit, section: Array) -> void:
	var span: float = section[2]
	var rows: int = section[3]
	var z := -rows * Sections.DEPTH - 0.86
	var h := (rows - 1) * Sections.RISE
	var y := h + (2.03 if span > 20 else 2.72)
	var count := 3 if span > 20 else 1
	if is_zero_approx(section[0].x) and section[1] == 0:
		count = 2
		y -= 0.22
	k.xform = Sections.frame(section)
	for j in count:
		var x := (float(j) + 0.5) * span / count - span * 0.5 - 0.64
		var top := Vector3(x, y, z)
		k.colour = ICE
		k.cylinder(Vector3(x, 0.35, z), top, 0.052, 0.026, "alloy", 6)
		k.colour = GOLD
		k.box(top, Vector3.ONE * 0.095, "gold")
		var size := 1.57
		var base := top - Vector3.UP * 0.07
		k.colour = Color.RED if int(section[4]) == 0 else Color.BLUE
		for i in 11:
			var u := float(i) / 11
			var v := float(i + 1) / 11
			var a := base + Vector3.RIGHT * (size * u)
			var b := base + Vector3.RIGHT * (size * v)
			var drop := Vector3.DOWN * (size * 0.54)
			k.face(PackedVector3Array([a, b, b + drop, a + drop]), Vector3.BACK, "pennant",
				PackedVector2Array([Vector2(u, 0), Vector2(v, 0), Vector2(v, 1), Vector2(u, 1)]))
	k.xform = Transform3D.IDENTITY


func _balc(k: Kit) -> void:
	# The score clock occupies its original coordinates above the players' tunnel.
	k.colour = INK
	k.box(Vector3(0, 5.34, -13.88), Vector3(22.4, 0.92, 0.23), "alloy", 0.0, Kit.ALL)
	_ribbon(k, Vector3(0, 5.34, -13.752), 22.35, 0.72)
	for s: float in [-1.0, 1.0]:
		k.colour = STEEL
		k.box(Vector3(3.17 * s, 7.14, -15.86), Vector3(0.39, 2.85, 0.46), "alloy", 0.0, Kit.ALL)
		k.colour = CYAN
		k.box(Vector3(3.17 * s, 7.14, -15.61), Vector3(0.09, 2.85, 0.06), "ice")
		k.colour = GOLD
		k.box(Vector3(0, 5.34 + s * 0.41, -13.735), Vector3(22.35, 0.046, 0.06), "gold")
		k.colour = SLATE
		k.box(Vector3(s * 10.7, 2.5, -14.32), Vector3(0.33, 5.0, 0.56), "alloy")
		k.colour = CYAN
		k.box(Vector3(s * 10.7, 2.5, -14.01), Vector3(0.06, 4.9, 0.1), "ice")
		k.colour = GOLD
		k.box(Vector3(s * 2.8, 5.92, -15.8), Vector3(0.13, 0.46, 0.24), "gold")
	k.colour = INK
	k.box(Vector3(0, 8.53, -15.82), Vector3(6.75, 0.22, 0.43), "alloy", 0.0, Kit.ALL)
	k.colour = GOLD
	k.box(Vector3(0, 8.54, -15.58), Vector3(6.59, 0.062, 0.08), "gold")


## Folded cable roofs. Front and back chords have different arcs and the peaks of
## the sail rise behind the lighting gantry. The ribs follow those same profiles.
func _edge(u: float, depth: float, span: float, bays: int, lift: float) -> Vector3:
	var ridge := 1.0 - absf(fposmod(u * bays, 1.0) * 2.0 - 1.0)
	var arc := sin(u * PI)
	return Vector3((u - 0.5) * span,
		(1.08 * arc + depth * 0.42 + ridge * (0.16 + 1.16 * depth)) * lift,
		arc * 1.4 * (1.0 - depth) - depth * 8.6)


func _roof(k: Kit, p: Vector3, yaw: float, span: float, depth: float, bays: int, lift: float) -> void:
	var local := Basis(Vector3.UP, deg_to_rad(yaw)).scaled_local(Vector3(1, 1, depth / 8.6))
	k.xform = Transform3D(local, p)
	for i in bays * 2:
		var a := float(i) / (2 * bays)
		var b := float(i + 1) / (2 * bays)
		var af := _edge(a, 0, span, bays, lift)
		var ab := _edge(a, 1, span, bays, lift)
		var bf := _edge(b, 0, span, bays, lift)
		var bb := _edge(b, 1, span, bays, lift)
		var up := (bf - af).cross(ab - af).normalized()
		k.colour = ICE if i % 2 == 0 else Color("86b1d1")
		k.quad(af, bf, bb, ab, up, "stone")
		k.colour = Color("85a2ba") if i % 2 == 0 else Color("5f80a0")
		k.quad(af, bf, bb, ab, -up, "stone")
		k.colour = SLATE
		k.beam(af, ab, 0.145, 0.225, "alloy")
		k.beam(af, bf, 0.47, 0.33, "alloy")
		k.beam(ab, bb, 0.27, 0.22, "alloy")
		k.beam(af - Vector3.UP * 0.67, bf - Vector3.UP * 0.67, 0.13, 0.13, "alloy")
		k.colour = CYAN
		k.beam(af + Vector3.BACK * 0.24, bf + Vector3.BACK * 0.24, 0.09, 0.105, "ice")
		k.colour = ICE
		k.beam(ab + Vector3.UP * 0.1, af + Vector3.UP * 0.1, 0.06, 0.087, "alloy")
		var low := ab + Vector3(0.0, -0.72, 0.16)
		var high := af + Vector3(0.0, -0.62, -0.2)
		k.beam(low, high, 0.108, 0.102, "alloy")
		k.beam(af, (af + bf) * 0.5 - Vector3.UP * 0.65, 0.075, 0.075, "alloy")
		k.beam((af + bf) * 0.5 - Vector3.UP * 0.65, bf, 0.075, 0.075, "alloy")
		if i % 2 == 0:
			var foot := Vector3(ab.x, -p.y, ab.z - 0.24)
			var tower := ab + Vector3(0, 3.45, -0.85)
			k.colour = SLATE
			k.beam(foot, ab, 0.4, 0.38, "alloy")
			k.beam(foot + Vector3.BACK * 0.68, ab + Vector3.BACK * 2.1, 0.17, 0.16, "alloy")
			k.colour = ICE
			k.cylinder(ab, tower, 0.156, 0.076, "alloy", 8)
			k.beam(tower, af, 0.04, 0.04, "alloy")
			k.beam(tower, ab.lerp(af, 0.48), 0.042, 0.042, "alloy")
			k.colour = GOLD
			k.box(tower, Vector3.ONE * 0.17, "beacon", 0.0, Kit.ALL)
			for j in 6:
				k.colour = SLATE
				var p0 := float(j) / 6
				var p1 := float(j + 1) / 6
				k.beam(low.lerp(high, p0), ab.lerp(af, p1), 0.065, 0.075, "alloy")
				k.beam(low.lerp(high, p0), ab.lerp(af, p0), 0.055, 0.065, "alloy")
		else:
			_flood_bank(k, af)
	k.xform = Transform3D.IDENTITY


func _flood_bank(k: Kit, front: Vector3) -> void:
	var frame := k.xform
	var c := front + Vector3(0, -0.57, 0.30)
	k.xform *= Transform3D(Basis(Vector3.RIGHT, 0.44), c)
	k.colour = INK
	k.box(Vector3.ZERO, Vector3(1.91, 0.76, 0.24), "alloy", 0.0, Kit.ALL)
	k.colour = WHITE
	for x in 6:
		for y in 2:
			k.box(Vector3((x - 2.5) * 0.299, (y - 0.5) * 0.31, 0.133),
				Vector3(0.25, 0.264, 0.064), "lamp", 0.0, Kit.PZ | Kit.NY)
	k.colour = GOLD
	k.box(Vector3(0, -0.385, 0.05), Vector3(1.88, 0.045, 0.14), "gold", 0.0, Kit.ALL)
	k.xform = frame


## Each billboard has a local UV frame. Its aspect selects a tidy whole number
## of crest panels, so the art does not stretch as it travels around a corner.
func _ribbon(k: Kit, c: Vector3, w: float, h: float) -> void:
	var r := Vector3.RIGHT * w * 0.5
	var u := Vector3.UP * h * 0.5
	var n := maxf(1.0, roundf(w / h / 6.0))
	k.colour = Color.RED if w < 8.0 or (w > 20 and h < 0.67) else BLUE
	k.face(PackedVector3Array([c - r + u, c + r + u, c + r - u, c - r - u]), Vector3.BACK, "ribbon",
		PackedVector2Array([Vector2.ZERO, Vector2(n, 0), Vector2(n, 1), Vector2(0, 1)]))


func _boards(k: Kit, p: Vector3, yaw: float, w: float) -> void:
	k.xform = Transform3D(Basis(Vector3.UP, deg_to_rad(yaw)), p)
	k.colour = INK
	k.box(Vector3(0, 0.43, -0.052), Vector3(w, 0.81, 0.14), "alloy")
	_ribbon(k, Vector3(0, 0.426, 0.032), w - 0.06, 0.692)
	k.colour = CYAN
	k.box(Vector3(0, 0.065, 0.03), Vector3(w - 0.08, 0.039, 0.042), "ice")
	var n := ceili(w / 2.0)
	for i in n + 1:
		var x := lerpf(-w / 2 + 0.02, w / 2 - 0.02, float(i) / n)
		k.colour = STEEL
		k.box(Vector3(x, 0.42, -0.132), Vector3(0.048, 0.82, 0.05), "alloy")
	k.xform = Transform3D.IDENTITY


func _touchline(k: Kit) -> void:
	# Brass coping on the west wall and a board just behind the final bench.
	# Even when the terrace is full, the club's back row stays in front of it.
	k.xform = Transform3D(Basis(Vector3.UP, PI * 0.5), Vector3(-20.88, 1.85, 0))
	k.colour = INK
	k.box(Vector3.ZERO, Vector3(13.55, 0.79, 0.039), "alloy", 0.0, Kit.ALL)
	_ribbon(k, Vector3(0, 0, 0.027), 13.49, 0.687)
	k.colour = GOLD
	k.box(Vector3(0, 0.414, 0.022), Vector3(13.59, 0.038, 0.092), "gold")
	k.xform = Transform3D.IDENTITY
	for s: float in [-1.0, 1.0]:
		k.colour = SLATE
		k.beam(Vector3(-20.9, 1.35, s * 6.65), Vector3(-18.19, 1.35, s * 6.65), 0.066, 0.32, "alloy")
		_boards(k, Vector3(s * 11.96, 0, -11.62), 0, 9.36)
		_boards(k, Vector3(s * 16.6, 0, 0), -90.0 * s, 19.2)
		# Fascia of the transparent benches and collars on the goal posts.
		k.colour = INK
		k.box(Vector3(s * 5.0, 2.06, -12.08), Vector3(3.8, 0.225, 0.22), "alloy", 0.0, Kit.ALL)
		k.colour = CYAN
		k.box(Vector3(s * 5.0, 2.06, -11.959), Vector3(3.7, 0.041, 0.045), "ice")
		for t: float in [-1.0, 1.0]:
			var p := Vector3(14.95 * s, 0.0, 1.26 * t)
			k.colour = INK
			k.cylinder(p, p + Vector3.UP * 0.128, 0.078, 0.068, "alloy")
			k.colour = GOLD
			k.cylinder(p + Vector3.UP * 0.125, p + Vector3.UP * 0.15, 0.068, 0.068, "gold")
			k.colour = CYAN
			k.cylinder(p + Vector3.UP * 1.61, p + Vector3.UP * 1.68, 0.063, 0.063, "ice")
			# Brass lacing buttons at the top of each post.
			p += Vector3.UP * 1.76
			k.colour = INK
			k.cylinder(p + Vector3.BACK * (0.06 * t), p + Vector3.BACK * (0.073 * t), 0.052, 0.052, "alloy")
			k.colour = GOLD
			k.cylinder(p + Vector3.BACK * (0.074 * t), p + Vector3.BACK * (0.082 * t), 0.033, 0.033, "gold")
		# Back frame and top edge of each goal.
		k.colour = ICE
		k.beam(Vector3(s * 16, 1.32, -1.28), Vector3(s * 16, 1.32, 1.28), 0.052, 0.049, "alloy")
		for z: float in [-1.24, 1.24]:
			k.cylinder(Vector3(s * 16, 0.03, z), Vector3(s * 16, 1.32, z), 0.024, 0.024, "alloy", 6)


## Subdivide all four sides, with UVs in metres. The outer edge stays tied to the
## goal frame. The app's mesh shader pushes the net back at the actual ball strike.
func _cords() -> Kit:
	var k := Kit.new()
	for s: float in [-1.0, 1.0]:
		var left := Vector3(16.0 * s, 1.32, -1.26)
		var right := Vector3(16.0 * s, 1.32, 1.26)
		var down := Vector3.DOWN * 1.32
		var high := Vector3(-1.05 * s, 0.44, 0.0)
		_net_grid(k, left, right, left + down, right + down)
		_net_grid(k, left, right, left + high, right + high)
		for a: Vector3 in [left, right]:
			_net_grid(k, a, a + high, a + down, a + high + Vector3.DOWN * 1.76)
	return k


func _net_grid(k: Kit, a: Vector3, b: Vector3, c: Vector3, d: Vector3) -> void:
	var n := (b - a).cross(c - a).normalized()
	var span := a.distance_to(b)
	var h := a.distance_to(c)
	var nx := ceili(span / 0.155)
	var ny := ceili(h / 0.155)
	for j in ny:
		for i in nx:
			var pts := PackedVector3Array()
			var uv := PackedVector2Array()
			for q: Vector2 in [Vector2.ZERO, Vector2.RIGHT, Vector2.ONE, Vector2.DOWN]:
				var u := (i + q.x) / nx
				var v := (j + q.y) / ny
				pts.append(a.lerp(b, u).lerp(c.lerp(d, u), v))
				uv.append(Vector2(u * span, v * lerpf(h, b.distance_to(d), u)))
			k.face(pts, n, "rope", uv)


## One small spectator repeated by the app. RGB mark the head, sleeves and visor
## in the vertex shader, so the arms can rise while the fan wears either team's
## colours. The feet sit below the row in front, hidden by the rail.
func _fan() -> Kit:
	var k := Kit.new()
	k.colour = Color.BLACK
	k.box(Vector3(0, 0.49, 0), Vector3(0.343, 0.402, 0.241), "supporter")
	# A chamfered pearl helmet.
	var outline := PackedVector2Array([Vector2(-0.129, 0.704), Vector2(0.129, 0.704),
		Vector2(0.207, 0.787), Vector2(0.207, 0.986), Vector2(0.12, 1.068), Vector2(-0.12, 1.068),
		Vector2(-0.207, 0.986), Vector2(-0.207, 0.787)])
	var front := PackedVector3Array()
	var back := PackedVector3Array()
	k.colour = Color.RED
	for xy in outline:
		front.append(Vector3(xy.x, xy.y, 0.152))
		back.append(Vector3(xy.x, xy.y, -0.147))
	k.face(front, Vector3.BACK, "supporter")
	k.face(back, Vector3.FORWARD, "supporter")
	for i in outline.size():
		var j := (i + 1) % outline.size()
		var n := (front[j] - front[i]).cross(Vector3.BACK).normalized()
		k.quad(front[i], front[j], back[j], back[i], n, "supporter")
	k.colour = Color.BLUE
	k.quad(Vector3(-0.149, 0.786, 0.157), Vector3(0.149, 0.786, 0.157), Vector3(0.149, 0.968, 0.157),
		Vector3(-0.149, 0.968, 0.157), Vector3.BACK, "supporter")
	k.colour = Color.GREEN
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(s * 0.217, 0.548, 0), Vector3(0.104, 0.336, 0.12), "supporter")
	return k


## Trim for the athletes pack's player-bot. Same superellipsoid as
## packs/tools/character-kit/robots/player-bot.mjs in the local frame of the
## face. The continuous stripes ride just above the shell and below its visor.
static func _band_point(u: float, offset: float) -> Vector3:
	var a := lerpf(0.76, TAU - 0.76, u)
	var x := sin(a)
	var z := cos(a)
	var y := 0.045 * (1.0 + z) * z + offset
	const N := 2.4
	var d := pow(absf(x / 0.288), N) + pow(absf(z / 0.246), N)
	var r := pow((1.0 - pow(absf(y / 0.27), N)) / d, 1.0 / N) + 0.0015
	return Vector3(x * r, 0.648 + y, z * r)


func _helmet() -> Kit:
	var k := Kit.new()
	for band: Array in [[-0.051, -0.042, GOLD], [-0.034, 0.033, Color.RED], [0.042, 0.048, INK]]:
		k.colour = band[2]
		for i in 64:
			var a := float(i) / 64
			var b := float(i + 1) / 64
			var p := _band_point(a, band[0])
			var n := (p - Vector3.UP * 0.648).normalized()
			k.quad(p, _band_point(a, band[1]), _band_point(b, band[1]), _band_point(b, band[0]), n, "helmet")
	for s: float in [-1.0, 1.0]:
		var v := Vector3.RIGHT * s
		var p := Vector3.UP * 0.648 + v * 0.286
		k.colour = INK
		k.cylinder(p - v * 0.01, p + v * 0.018, 0.083, 0.078, "helmet", 20)
		k.colour = Color.RED
		k.cylinder(p + v * 0.018, p + v * 0.027, 0.078, 0.073, "helmet", 20)
		k.colour = GOLD
		k.cylinder(p + v * 0.027, p + v * 0.031, 0.066, 0.061, "helmet", 20)
		k.colour = INK
		k.cylinder(p + v * 0.031, p + v * 0.034, 0.055, 0.052, "helmet", 20)
		k.colour = CYAN
		k.cylinder(p + v * 0.034, p + v * 0.037, 0.036, 0.033, "helmet", 18)
	return k


## The club's lower seats are reserved for the world's people. A relief of
## alpine glass, halo lights and the entrance give the stand its own identity.
func _concourse(k: Kit) -> void:
	k.colour = INK
	k.box(Vector3(0, 3.54, -17.638), Vector3(20.8, 2.25, 0.119), "alloy")
	# The press gallery. Dark mullions, slatted panels and narrow warm
	# ceiling lights sit above the last row of the lower stand.
	for i in 13:
		var x := float(i - 6) * 1.58
		k.colour = SLATE
		k.box(Vector3(x, 3.58, -17.559), Vector3(1.53, 1.62, 0.068), "alloy")
		k.colour = Color("31618b") if i % 3 == 0 else Color("28476d")
		k.box(Vector3(x, 3.54, -17.51), Vector3(1.46, 1.49, 0.048), "alloy")
		k.colour = INK
		k.box(Vector3(x, 3.35, -17.481), Vector3(1.47, 0.46, 0.016), "stone")
		k.box(Vector3(x, 3.52, -17.469), Vector3(0.056, 1.48, 0.022), "alloy")
		k.colour = GOLD
		k.box(Vector3(x, 4.133, -17.478), Vector3(1.2, 0.045, 0.037), "gold")
		if i % 4 == 2:
			k.colour = STEEL
			k.box(Vector3(x, 3.53, -17.441), Vector3(1.44, 1.47, 0.066), "alloy")
			k.colour = CYAN
			var here := Vector3(x, 3.37, -17.397)
			var peak := here + Vector3.UP * 0.54
			k.beam(here + Vector3.LEFT * 0.46, peak, 0.062, 0.066, "ice")
			k.beam(here + Vector3.RIGHT * 0.46, peak, 0.062, 0.066, "ice")
			k.colour = GOLD
			k.box(here + Vector3(0.33, 0.47, 0), Vector3.ONE * 0.135, "gold")
	k.colour = CYAN
	k.box(Vector3(0, 4.55, -17.51), Vector3(20.7, 0.082, 0.083), "ice")
	k.box(Vector3(0, 3.083, -17.42), Vector3(20.69, 0.043, 0.021), "ice")
	for x: float in [-1.259, 1.259]:
		k.beam(Vector3(x, 0.068, -11.839), Vector3(x, 1.2, -11.839), 0.048, 0.047, "ice")
		k.beam(Vector3(x, 0.068, -11.839), Vector3(x, 0.068, -12.969), 0.052, 0.081, "alloy")
	for j in 10:
		var a := PI * float(j) / 10
		var b := PI * float(j + 1) / 10
		var foot := Vector3(0, 1.2, -11.839)
		k.beam(foot + Vector3(cos(a), sin(a), 0) * 1.259,
			foot + Vector3(cos(b), sin(b), 0) * 1.259, 0.051, 0.051, "ice")
	for s: float in [-1.0, 1.0]:
		# Side pylons carry the canopy's open corners behind the lower seats.
		k.colour = STEEL
		var heel := Vector3(s * 17.94, 0, -18.5)
		k.beam(heel, Vector3(s * 17.79, 9.31, -16.51), 0.44, 0.47, "alloy")
		k.beam(heel, Vector3(s * 17.79, 9.71, -24.88), 0.4, 0.4, "alloy")
		k.colour = CYAN
		k.beam(heel + Vector3.BACK * 0.246, Vector3(s * 17.79, 9.31, -16.25), 0.09, 0.086, "ice")
		# Lit tracks continuing from the tunnel out under the team benches.
		var a := Vector3(s * 3.25, 0.078, -12.059)
		k.beam(a, a + Vector3(s * 3.5, 0, 0), 0.06, 0.063, "ice")


## Dark timber and a copper-edged slate roof for the clubhouse. Small spruce
## planters are outside the navigation graph and leave the drinks hatch clear.
func _chalet(k: Kit) -> void:
	for x: float in [17.923, 28.88]:
		for z: float in [-19.56, -11.64]:
			k.colour = INK
			k.beam(Vector3(x, 5.03, -15.6), Vector3(x, 3.232, z), 0.139, 0.21, "alloy")
			k.colour = GOLD
			k.beam(Vector3(x - 0.076, 5.058, -15.6), Vector3(x - 0.076, 3.265, z), 0.032, 0.045, "gold")
	for i in 17:
		var x := 18.04 + 0.668 * i
		k.colour = STEEL
		k.beam(Vector3(x, 5.031, -15.6), Vector3(x, 3.226, -11.64), 0.043, 0.083, "alloy")
	k.colour = INK
	k.box(Vector3(23.4, 3.09, -11.573), Vector3(11.03, 0.265, 0.16), "alloy", 0.0, Kit.ALL)
	k.colour = GOLD
	k.box(Vector3(23.4, 3.157, -11.476), Vector3(10.98, 0.042, 0.056), "gold", 0.0, Kit.ALL)
	for x: float in [18.534, 21.81, 23.512, 24.99, 27.864]:
		k.colour = Color("79452f")
		k.box(Vector3(x, 1.52, -12.027), Vector3(0.149, 2.75, 0.14), "stone")
		k.colour = INK
		k.box(Vector3(x, 0.42, -12.027), Vector3(0.168, 0.44, 0.16), "alloy")
		k.colour = CYAN
		k.box(Vector3(x, 0.65, -12.027), Vector3(0.169, 0.03, 0.162), "ice")
	for s: float in [-1.0, 1.0]:
		k.colour = GOLD
		k.beam(Vector3(20.03, 5.85 + s * 0.568, -15.442), Vector3(26.76, 5.85 + s * 0.568, -15.442),
			0.061, 0.061, "gold")
	# Timber cladding under the west gable, above its two windows.
	for j in 5:
		var y := 3.53 + j * 0.26
		var extent := 3.15 - 0.564 * j
		k.colour = Color("874d30").lightened(float(j % 2) * 0.073)
		k.box(Vector3(18.354, y, -15.6), Vector3(0.09, 0.249, extent * 2), "stone")
	k.colour = GOLD
	var mark := Vector3(18.29, 4.06, -15.6)
	k.beam(mark + Vector3(0, -0.39, -0.57), mark + Vector3.UP * 0.357, 0.09, 0.071, "gold")
	k.beam(mark + Vector3.UP * 0.357, mark + Vector3(0, -0.39, 0.57), 0.09, 0.071, "gold")
	k.beam(mark + Vector3(0, -0.39, -0.26), mark + Vector3(0, -0.11, -0.06), 0.065, 0.059, "gold")
