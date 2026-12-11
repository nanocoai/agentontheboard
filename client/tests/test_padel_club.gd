extends Node
## Checks the padel world's switch and its club (spec/docs/packs.md, "The padel club layout"): WorldTheme's theme and
## layout for the feeds a server sends (the theme table's `default:padel_club` is found in the pack `padel`), the
## padel demo; and the layout the pack holds: it names its world, its floor and baked evening (its lightmaps as Basis
## Universal HDR, light probes in both bakes, a texture on every surface but the glass and the lamps, the plants as
## leaf cards in parts with at most 8 omni and 8 spot lights in reach, so every lamp lights the plants by it on phones
## and the web), the rooms (the match
## court, the game's court, the lounge, the bar, the shop, the board, the standing room), the courts' play lines, the
## signs the rooms name, the cameras, the sky's sun, the seats in the crowd's groups and off the courts, and walking
## routes that reach every seat, spot and court door.
## A scene, not a --script run (the app's autoloads: the world switch reads the HUD's). After an import:
##   Godot --headless --path client res://tests/test_padel_club.tscn

const PackIndex := preload("res://app/office/pack_index.gd")

var checks := 0
var failed := 0


func _ready() -> void:
	_theme()
	_layout()
	print("test_padel_club: %d checks, %d failed" % [checks, failed])
	get_tree().quit(1 if failed else 0)


func _theme() -> void:
	_eq(WorldTheme.theme_of({}), "office", "no theme: the office")
	_eq(WorldTheme.theme_of({"theme": {"sign_text": "ACME", "accent": "#ff0000"}}), "office", "the office's look is no world")
	_eq(WorldTheme.theme_of({"world": {"theme": "padel"}}), "padel", "office.world.theme")
	_eq(WorldTheme.theme_of({"theme": {"kind": "Padel"}}), "padel", "a config's theme object")
	_eq(WorldTheme.theme_of({"world": {"theme": "chess"}}), "office", "a theme this app does not know")
	_eq(WorldTheme.layout_ref({"world": {"theme": "padel"}, "layout": {"ref": "default:padel_club"}}), "padel:padel_club",
		"the theme table's ref is found in the padel pack")
	_eq(WorldTheme.layout_ref({"world": {"theme": "padel"}}), "padel:padel_club", "no ref: the theme's own layout")
	_eq(WorldTheme.layout_ref({"layout": {"ref": "default:studio"}}), "default:studio", "the office keeps its ref")
	_eq(WorldTheme.layout_ref({"world": {"theme": "padel"}, "layout": {"ref": "faraway:padel_club"}}), "faraway:padel_club",
		"a pack on its way keeps its ref")
	_eq(WorldTheme.demo_feed({"world": "padel"}, "res://demo/feed.json"), "res://demo/padel_feed.json", "--world=padel")
	_eq(WorldTheme.demo_feed({"demo": "1"}, "res://demo/feed.json"), "res://demo/feed.json", "--demo")
	var f: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://demo/padel_feed.json"))
	_ok(f is Dictionary, "the padel demo reads")
	if f is Dictionary:
		_eq(WorldTheme.layout_ref((f as Dictionary)["office"]), "padel:padel_club", "the padel demo draws the club")


func _layout() -> void:
	_ok(PackIndex.has_pack("padel"), "the app holds the padel pack")
	var l := PackIndex.layout("padel", "padel_club")
	_ok(not l.is_empty(), "the pack has the layout")
	if l.is_empty():
		return
	_eq(String(l.get("world", "")), "padel", "the layout names its world (the padel world draws it, whatever the theme)")
	_eq(WorldTheme.kind_of({"world": {"theme": "office"}, "layout": {"ref": "padel:padel_club"}}), "padel",
		"an office feed with the club's layout ref: the padel world")
	var hd: Dictionary = (l.get("environment", {}) as Dictionary).get("hdri", {})
	var sun: Array = hd.get("sun", [])
	_ok(sun.size() == 2 and float(sun[0]) > 0.0 and float(sun[0]) < 1.0 and float(sun[1]) > 0.0 and float(sun[1]) < 0.5,
		"the layout says where the sky file's sun is, above the horizon (%s)" % [sun])
	_ok(not hd.has("rotation_y"), "and no turn of its own: the world turns the sky to its sun")
	var dir := PackIndex.pack_dir("padel")
	var floors: Array = l.get("floors", [])
	_eq(floors.size(), 1, "one floor")
	var scene := dir.path_join(String(floors[0].get("scene", "")))
	_ok(ResourceLoader.exists(scene), "its scene is there")
	var club := (load(scene) as PackedScene).instantiate()
	var gi := club.find_children("*", "LightmapGI", true, false)
	_ok(gi.size() == 1 and (gi[0] as LightmapGI).light_data != null and (gi[0] as Node).has_meta("evening_data"),
		"baked light for the day and the evening")
	var lm: LightmapGI = gi[0] if gi.size() == 1 else null
	var basis := lm != null
	for d: Variant in ([lm.light_data, lm.get_meta("evening_data", null)] if lm != null else []):
		var texs: Array = (d as LightmapGIData).lightmap_textures if d is LightmapGIData else []
		basis = basis and not texs.is_empty() and texs.all(func(t: Variant) -> bool:
			var cfg := ConfigFile.new()
			return t is TextureLayered and cfg.load((t as Resource).resource_path + ".import") == OK \
				and int(cfg.get_value("params", "compress/mode", -1)) == 4)
	_ok(basis, "its lightmaps are Basis Universal HDR: the GPU's own compressed HDR format at load, or RGBE9995 on a "
		+ "GPU without one (a lightmap compressed at import becomes half floats there)")
	# the light probes, which light the plants, the trees and the people: the bake makes them, and both bakes hold them.
	# A run without a screen gets no probe back from the engine (its server is a stand-in there), so this reads the
	# bakes' files: their probe points, and 9 colours for each (the real bakes have 162)
	var probes := []
	for d: Variant in ([lm.light_data, lm.get_meta("evening_data", null)] if lm != null else []):
		probes.append(_probes((d as Resource).resource_path) if d is Resource else [-1, -1])
	_ok(lm != null and lm.generate_probes_subdiv != LightmapGI.GENERATE_PROBES_DISABLED and probes.size() == 2
		and probes.all(func(p: Array) -> bool: return p[0] > 0 and p[1] == p[0] * 9 and p[0] == probes[0][0]),
		"light probes in both bakes, the same points in each, with their colours ([points, colours]: %s)" % [probes])
	# no flat colours: each surface that is neither see-through nor a lamp shows a texture
	var flat: Array[String] = []
	for mi: Node in club.find_children("*", "MeshInstance3D", true, false):
		var mesh := (mi as MeshInstance3D).mesh
		for i in (mesh.get_surface_count() if mesh != null else 0):
			var m := mesh.surface_get_material(i) as BaseMaterial3D
			if m != null and m.transparency == BaseMaterial3D.TRANSPARENCY_DISABLED and not m.emission_enabled \
					and m.albedo_texture == null:
				flat.append("%s/%s" % [mi.name, m.resource_name])
	_ok(flat.is_empty(), "no flat colours: every surface but the glass and the lamps has a texture (flat: %s)" % [flat])
	# the plants and the trees: leaf cards and bark, lit by the light probes and the sun, not baked; in parts by where
	# they stand. The Mobile and Compatibility renderers light a mesh with at most 8 omni and 8 spot lights, those whose
	# reach (the light's box) meets the mesh's box: a part with no more than that in reach takes the light of every lamp
	# by it in the evening, on phones and on the web
	var lamps: Array[Light3D] = []
	for n: Node in club.find_children("*", "Light3D", true, false):
		lamps.append(n as Light3D)
	var parts := PackedStringArray()
	var over := PackedStringArray()
	var lights_plants := {}   # a lamp whose light reaches a plant's leaf or bark (a vertex in its range)
	for n: Node in club.find_children("*", "MeshInstance3D", true, false):
		var mi := n as MeshInstance3D
		if mi.gi_mode != GeometryInstance3D.GI_MODE_DYNAMIC or mi.mesh == null:
			continue
		parts.append(mi.name)
		var box := _xform(mi) * mi.get_aabb()
		var omni := 0
		var spot := 0
		for lamp in lamps:
			if _reach(lamp).intersects(box):
				if lamp is SpotLight3D:
					spot += 1
				else:
					omni += 1
		if omni > 8 or spot > 8:
			over.append("%s: %d omni, %d spot" % [mi.name, omni, spot])
		var xf := _xform(mi)
		for lamp in lamps:
			if not (lamp is OmniLight3D and _reach(lamp).intersects(box)):
				continue
			var at := xf.affine_inverse() * _xform(lamp).origin
			var r := (lamp as OmniLight3D).omni_range
			for s in mi.mesh.get_surface_count():
				var vs: PackedVector3Array = mi.mesh.surface_get_arrays(s)[Mesh.ARRAY_VERTEX]
				if Array(vs).any(func(v: Vector3) -> bool: return v.distance_to(at) < r):
					lights_plants[String(lamp.name)] = true
					break
	_ok(parts.size() >= 10 and not parts.has("leaves") and Array(parts).all(func(p: String) -> bool:
		return p.begins_with("leaves_") or p.begins_with("grounds_trees_") or p.begins_with("grounds_leaves_")),
		"its plants and trees: leaf cards and bark, lit by the light probes and the sun, not baked, in parts by where "
		+ "they stand (%s)" % ", ".join(parts))
	_ok(over.is_empty(), "each part has at most 8 omni and 8 spot lights in reach (over: %s)" % ", ".join(over))
	# the review's lamps: the lanterns on the deck and the clubhouse's wall lamps light the plants by them
	var by_deck := ["lantern_12", "lantern_13", "lantern_14", "lantern_15", "house_lamp_17", "house_lamp_18"]
	_ok(by_deck.all(func(id: String) -> bool: return lights_plants.has(id)),
		"so the lanterns on the deck and the clubhouse's lamps light the plants by them (lamps that reach plants: %s)"
		% ", ".join(PackedStringArray(lights_plants.keys())))
	club.free()
	var rooms := {}
	for r: Dictionary in l.get("rooms", []):
		rooms[String(r["id"])] = r
	for id in ["court_1", "court_2", "lounge", "bar", "shop", "board", "standing"]:
		_ok(rooms.has(id), "room %s" % id)
	_eq(String(rooms.get("standing", {}).get("purpose", "")), "standing", "the standing room, for people with no seat")
	_ok(bool(rooms.get("court_1", {}).get("match", false)), "court_1 is the match court")
	_eq(String(rooms.get("court_2", {}).get("purpose", "")), "court", "court_2 is the game's court")
	_eq((rooms.get("court_2", {}).get("spots", []) as Array).size(), 2, "the game's court: two players' spots")
	_eq(String(rooms.get("lounge", {}).get("purpose", "")), "lounge", "the lounge")
	_eq(String(rooms.get("bar", {}).get("purpose", "")), "kitchen", "the bar is the coffee trips' place")
	var signs := {}
	for s: Dictionary in l.get("signs", []):
		signs[String(s["id"])] = s
	for r: Dictionary in rooms.values():
		for k in ["sign", "screen"]:
			if r.has(k):
				_ok(signs.has(String(r[k])), "%s's %s is a sign" % [r["id"], k])
	_eq(String(signs.get("court_1_scoreboard", {}).get("kind", "")), "scoreboard", "the match court's scoreboard")
	var courts := {}
	for c: Dictionary in l.get("courts", []):
		courts[String(c["id"])] = c
	_eq(courts.size(), 2, "two courts")
	for id: String in courts:
		var c: Dictionary = courts[id]
		_ok(rooms.has(id), "court %s is a room" % id)
		_eq([float(c["length"]), float(c["width"]), String(c["axis"])], [17.4, 8.7, "z"], "%s: its size and axis" % id)
		_ok(float(c["net_height"]) > 0.5 and float(c["service"]) < float(c["length"]) * 0.5, "%s: the net and the service line" % id)
	var cams := {}
	for c: Dictionary in l.get("cameras", []):
		cams[String(c["id"])] = c
	for id in ["default", "phone", "tv", "tv_tall", "room_court_1", "room_court_2"]:
		_ok(cams.has(id), "camera %s" % id)
	# seats: people who are not playing sit in the stands (the terrace, the benches), each with a fill order; people around
	# stand in the lounge and at the bar (clubhouse), people active now beside the courts (warmup); nobody on a court
	var seats: Array = l.get("seats", [])
	var groups := {}
	for s: Dictionary in seats:
		var g := String(s.get("group", "stands"))
		groups[g] = int(groups.get(g, 0)) + 1
		if g != "stands":
			_ok(String(s.get("pose", "")) == "stand" and not s.has("fill_order"),
				"%s (%s): a place to stand, nobody's home seat" % [s["id"], g])
	_ok(int(groups.get("stands", 0)) >= 24, "seats for a full club (%d)" % int(groups.get("stands", 0)))
	_ok(int(groups.get("clubhouse", 0)) >= 6 and int(groups.get("warmup", 0)) >= 6,
		"places to stand at the clubhouse and to warm up (%s)" % [groups])
	var on_court := 0
	var orders := {}
	for s: Dictionary in seats:
		var p: Array = s["position"]
		if String(s.get("group", "stands")) == "stands":
			orders[int(s.get("fill_order", -1))] = true
		for c: Dictionary in courts.values():
			var o: Array = c["centre"]
			if absf(float(p[0]) - float(o[0])) < float(c["width"]) * 0.5 + 0.3 and absf(float(p[2]) - float(o[2])) < float(c["length"]) * 0.5 + 0.3:
				on_court += 1
	_eq(on_court, 0, "no seat on a court")
	_eq(orders.size(), int(groups.get("stands", 0)), "each seat in the stands its own fill order")
	_ok(not orders.has(-1), "no seat in the stands without one")
	# walking routes: one graph that reaches every seat, every room spot and the courts' doors
	var nav: Variant = JSON.parse_string(FileAccess.get_file_as_string(dir.path_join(String(l.get("navigation", "")))))
	_ok(nav is Dictionary, "the routes read")
	if not (nav is Dictionary):
		return
	var g: Dictionary = (nav as Dictionary)["graph"]
	var adj := {}
	for n: Dictionary in g["nodes"]:
		adj[String(n["id"])] = []
	for e: Array in g["edges"]:
		if adj.has(String(e[0])) and adj.has(String(e[1])):
			(adj[String(e[0])] as Array).append(String(e[1]))
			(adj[String(e[1])] as Array).append(String(e[0]))
	var seen := {String(g["nodes"][0]["id"]): true}
	var todo: Array = [String(g["nodes"][0]["id"])]
	while not todo.is_empty():
		for m: String in adj[todo.pop_back()]:
			if not seen.has(m):
				seen[m] = true
				todo.append(m)
	_eq(seen.size(), adj.size(), "every route node is reachable")
	var missing: Array = []
	for s: Dictionary in seats:
		for id in ["seat_%s" % s["id"], "seat_%s_front" % s["id"]]:
			if not adj.has(id):
				missing.append(id)
	for room in ["bar", "shop", "board"]:
		for i in (rooms.get(room, {}).get("spots", []) as Array).size():
			if not adj.has("%s_%d" % [room, i]):
				missing.append("%s_%d" % [room, i])
	for id: String in courts:
		for side in ["l", "r"]:
			for io in ["in", "out"]:
				if not adj.has("%s_door_%s_%s" % [id, side, io]):
					missing.append("%s_door_%s_%s" % [id, side, io])
	_eq(missing, [], "the route has every seat, spot and door")


## A node's transform in its scene (the club is not in the tree: no global transform).
static func _xform(n: Node) -> Transform3D:
	var t := Transform3D.IDENTITY
	while n is Node3D:
		t = (n as Node3D).transform * t
		n = n.get_parent()
	return t


## A light's reach as the renderers pair it with a mesh (the rendering server's box of the light): an omni light's
## range each way; a spot light's range along its axis, and tan(its angle) x its range across.
static func _reach(l: Light3D) -> AABB:
	var box := AABB()
	if l is SpotLight3D:
		var s := l as SpotLight3D
		var w := tan(deg_to_rad(s.spot_angle)) * s.spot_range
		box = AABB(Vector3(-w, -w, -s.spot_range), Vector3(w * 2.0, w * 2.0, s.spot_range))
	elif l is OmniLight3D:
		var r := (l as OmniLight3D).omni_range
		box = AABB(-Vector3.ONE * r, Vector3.ONE * r * 2.0)
	return _xform(l) * box


## The light probes a bake holds (a .lmbake, a binary resource): [its probe points, their colours], read after their
## keys in its probe data. A key is a string (its type, 5; its length with the 0 that ends it; its letters; the 0), and
## its value follows: its type (35, a PackedVector3Array; 36, a PackedColorArray) and its count. -1 for a key not there.
static func _probes(path: String) -> Array:
	var b := FileAccess.get_file_as_bytes(path)
	var out := []
	for k: Array in [["points", 35], ["sh", 36]]:
		var key := PackedByteArray()
		key.resize(8)
		key.encode_u32(0, 5)
		key.encode_u32(4, String(k[0]).length() + 1)
		key.append_array(String(k[0]).to_ascii_buffer())
		key.append(0)
		var at := b.find(key[0])
		while at >= 0 and b.slice(at, at + key.size()) != key:
			at = b.find(key[0], at + 1)
		var v := at + key.size()
		out.append(b.decode_u32(v + 4) if at >= 0 and v + 8 <= b.size() and b.decode_u32(v) == int(k[1]) else -1)
	return out


func _eq(got: Variant, want: Variant, what: String) -> void:
	checks += 1
	if typeof(got) != typeof(want) or got != want:
		failed += 1
		printerr("FAIL %s: got %s, want %s" % [what, got, want])


func _ok(cond: bool, what: String) -> void:
	_eq(cond, true, what)
