# SPDX-License-Identifier: Apache-2.0
extends SceneTree
## Build Marina Padel. The club provides the two courts, seats, shop, routes and baked lighting.
## The promenade, coast, boats and small arena belong to this layout. The packs contain data only.
##   Godot --headless --path client --script res://tools/build_marina.gd
##   Godot --headless --path client --script res://tools/build_marina.gd -- --layout
const Art := preload("res://tools/marina_art.gd")
const Kit := preload("res://tools/place_kit.gd")
const PACK := "res://packs/padel/"
const OUT := PACK + "marina/"
const SEA := -1.25

var _art := Art.new()
var _mats := {}
var _failed := false


func _init() -> void:
	DirAccess.make_dir_recursive_absolute(OUT)
	_layout()
	if "--layout" not in OS.get_cmdline_user_args():
		_materials()
		_water_texture()
		_build()
	quit(1 if _failed else 0)


func _layout() -> void:
	var doc: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(PACK + "club/layout.json"))
	doc.id = "marina"
	doc.name = "Marina Padel"
	doc.generator.tool = "client/tools/build_marina.gd"
	doc.floors[0].scene = "marina/marina.tscn"
	doc.floors[0].name = doc.name
	doc.notes["marina"] = "The waterfront beyond the club is scenery. The club keeps both courts and its walking routes."
	doc.environment.grade = {"vignette": 0.15, "vignette_evening_add": 0.09, "tint": [1.015, 1, 0.99]}
	doc.environment.fog = {"near": 83, "far": 148, "day": "#b5dced", "evening": "#343e79"}
	doc.environment.background = {"stops": [0, 0.52, 1],
		"day": ["#57b3ed", "#92dcff", "#fff1d4"], "evening": ["#152153", "#8b608c", "#fb9868"]}
	doc.environment.hdri.intensity = 0.41
	doc.lights[0].day.colour = "#ffeccc"
	doc.lights[0].day.intensity = 4.7
	doc.lights[2].day.ground_colour = "#a5c6c0"
	doc.lights[2].evening_live.ground_colour = "#345c76"
	var cameras: Array = doc.cameras
	# Watching the match inherits the overview's direction. Keep the club's angles so that
	# the score stays clear of the watch button, including on a phone with a notch.
	cameras[0].merge({"position": [9.1, 33.2, 37.4], "target": [-0.9, 0.5, -9.1],
		"fov": 31.0, "purpose": "The courts and the marina from above the waterfront"}, true)
	cameras[1].merge({"position": [20.7, 29.94, 26.2], "target": [-1.5, 0.3, -8]}, true)
	cameras.append({"id": "quay", "view": "quay", "name": "Waterfront",
		"position": [-22.5, 12.2, 16.7], "target": [0, 1.15, -9.5], "fov": 34, "portrait_fov": 48, "far": 300})
	cameras.append({"id": "terrace", "view": "terrace", "name": "Sun terrace",
		"position": [-4.4, 4.8, 12.8], "target": [-0.5, 1.32, 0.55], "fov": 35, "portrait_fov": 49})
	cameras.append({"id": "courts", "view": "courts", "name": "Courts",
		"position": [3.8, 11.5, 8.2], "target": [0, 1.1, -13.5], "fov": 35, "portrait_fov": 48})
	var file := FileAccess.open(OUT + "layout.json", FileAccess.WRITE)
	file.store_string(JSON.stringify(doc, "  ", false) + "\n")
	file.close()


func _materials() -> void:
	# Colour by vertex so all the paints share a surface and draw call.
	for key: String in ["paint", "cloth", "leaf", "waterline", "lamp", "bronze", "timber"]:
		var m := StandardMaterial3D.new()
		m.resource_name = "Marina " + key
		m.vertex_color_use_as_albedo = true
		m.vertex_color_is_srgb = true
		m.roughness = 0.79
		match key:
			"leaf", "cloth":
				m.cull_mode = BaseMaterial3D.CULL_DISABLED
				m.backlight_enabled = true
				m.backlight = Color(0.18, 0.16, 0.10)
			"bronze":
				m.metallic = 0.45
				m.roughness = 0.36
			"waterline":
				m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
				m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
			"lamp":
				m.emission_enabled = true
				m.emission = Color("ffaf4a")
				m.emission_energy_multiplier = 0.14
				m.set_meta("evening_gain", 23.0)
				m.set_meta("base_energy", 0.14)
			"timber":
				var base := load(PACK + "club/meshes/deck.res") as Mesh
				var wood := base.surface_get_material(0) as BaseMaterial3D
				m.albedo_texture = wood.albedo_texture
				m.uv1_scale = Vector3(0.36, 0.36, 1)
		_mats[key] = m


## Two tileable noise fields with independent scales. Stored in one imported-ready image, with mipmaps.
func _water_texture() -> void:
	const SIZE := 256
	var noise := FastNoiseLite.new()
	noise.seed = 5741
	noise.frequency = 0.046
	noise.fractal_octaves = 4
	var swell := noise.get_seamless_image(SIZE, SIZE, false, false, 0.45)
	noise.seed = 9342
	noise.frequency = 0.112
	noise.fractal_octaves = 3
	var wave := noise.get_seamless_image(SIZE, SIZE, false, false, 0.45)
	var image := Image.create(SIZE, SIZE, false, Image.FORMAT_RGB8)
	for x in SIZE:
		for y in SIZE:
			var nx := swell.get_pixel((x + 1) % SIZE, y).r - swell.get_pixel((x + SIZE - 1) % SIZE, y).r
			var ny := swell.get_pixel(x, (y + 1) % SIZE).r - swell.get_pixel(x, (y + SIZE - 1) % SIZE).r
			image.set_pixel(x, y, Color(0.5 + nx * 2.5, 0.5 + ny * 2.5, wave.get_pixel(x, y).r))
	image.generate_mipmaps()
	_save(ImageTexture.create_from_image(image), "ripple.res")


func _save(resource: Resource, path: String) -> void:
	var err := ResourceSaver.save(resource, OUT + path, ResourceSaver.FLAG_COMPRESS)
	if err != OK:
		push_error("Marina: %s: %s" % [path, error_string(err)])
		_failed = true
	else:
		resource.take_over_path(OUT + path)


func _mesh(k: Kit, key: String) -> ArrayMesh:
	var mesh := k.mesh(_mats)
	_save(mesh, key + ".res")
	return mesh


func _part(root: Node3D, parent: Node3D, id: String, mesh: Mesh, pos := Vector3.ZERO,
		yaw := 0.0, size := 1.0, casts := true) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.name = id
	mi.mesh = mesh
	mi.position = pos
	mi.rotation.y = deg_to_rad(yaw)
	mi.scale = Vector3.ONE * size
	mi.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	if not casts:
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mi)
	mi.owner = root
	return mi


func _build() -> void:
	var club := (load(PACK + "club/club.tscn") as PackedScene).instantiate() as Node3D
	# The baked light references three paths outside the club. Keep just their nodes, empty,
	# so that both day and evening can bind the same lightmap as the original club.
	var grounds := club.get_node("Grounds")
	for part: MeshInstance3D in grounds.get_children():
		if part.name in ["grounds_grass", "grounds_paving", "grounds_soil"]:
			part.mesh = null
		else:
			part.free()
	club.name = "Floor_marina"
	# Change only this floor's copies. The base club remains unchanged, including when both scenes are loaded.
	_paint(club, "turf", Color(0.47, 1.30, 1.06))
	_paint(club, "frame", Color("20434d")).metallic = 0.28
	_paint(club, "glass", Color(0.63, 0.96, 1.0, 0.78))
	_paint(club, "wire", Color("254753"))
	_paint(club, "paving", Color(1.14, 1.065, 0.94))
	_paint(club, "plaster", Color(1.17, 1.15, 1.1))
	_paint(club, "deck", Color(1.18, 1.15, 1.09))
	var coast := _mesh(_art.coast(), "coast")
	var palm := _mesh(_art.palm(), "palm")
	var sunshade := _mesh(_art.parasol(Color("fb7552")), "parasol")
	var blue := _mesh(_art.parasol(Color("0c91ac")), "azure")
	var yachts: Array[Mesh] = [_mesh(_art.sailboat(Color("165c89")), "sail"),
		_mesh(_art.sailboat(Color("ef6446")), "spinnaker")]
	var lighthouse := _mesh(_art.lighthouse(), "beacon")
	var fan_parts := _art.fans()
	for key: String in fan_parts:
		_mesh(fan_parts[key], "fan_" + key)
	for play: bool in [false, true]:
		var root_node := Node3D.new() if play else club
		if play:
			root_node.name = "Arena_marina"
		var port := Node3D.new()
		port.name = "Harbour"
		root_node.add_child(port)
		port.owner = root_node
		var deck := _art.arena() if play else _art.promenade()
		_part(root_node, port, "Terrace", _mesh(deck, "arena" if play else "promenade"))
		_part(root_node, port, "Village", coast,
			Vector3(8, SEA, 0) if play else Vector3(0, SEA, -9), 0, 0.72 if play else 1.0, false)
		var beacon := _part(root_node, port, "Beacon", lighthouse,
			Vector3(9.75, SEA, -13.6) if play else Vector3(11.3, SEA, -35.2), -11, 0.42 if play else 1.0)
		var glints := _mesh(_art.glints(play, beacon.transform), "arena_glints" if play else "glints")
		_part(root_node, port, "Glints", glints, Vector3.UP * SEA, 0, 1, false).hide()
		var i := 0
		for t: Array in _art.palms(play):
			_part(root_node, port, "Palm%d" % i, palm, Vector3(t[0], 0, t[1]), t[2], t[3])
			i += 1
		for t: Array in _art.umbrellas(play):
			_part(root_node, port, "Shade%d" % i, sunshade if t[2] else blue, Vector3(t[0], 0, t[1]), i * 13.0, t[3])
			i += 1
		for t: Array in _art.boats(play):
			var sail := _part(root_node, port, "Yacht%d" % i, yachts[t[2]], Vector3(t[0], SEA, t[1]), t[3], t[4])
			sail.set_meta("floating", true)
			i += 1
		var ps := PackedScene.new()
		if ps.pack(root_node) == OK:
			_save(ps, "play.tscn" if play else "marina.tscn")
			print("Marina Padel: wrote %s (%d harbour meshes)" % [root_node.name, port.get_child_count()])
		else:
			_failed = true
		root_node.free()


func _paint(root_node: Node3D, key: String, col: Color) -> BaseMaterial3D:
	var part := root_node.get_node("Club/" + key) as MeshInstance3D
	var m := part.get_active_material(0).duplicate() as BaseMaterial3D
	m.albedo_color = col
	part.material_override = m
	return m
