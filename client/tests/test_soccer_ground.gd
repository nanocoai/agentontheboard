extends Node
## Checks these rules of the soccer ground's look (tools/build_stadium.gd, docs/pitch-turf.md):
## - The light bake's key (tools/bake_key.gd). The ground's bake is stored with its key, and that key is the ground's
##   as it is now: the bake is the one its parts, materials, lights and settings make. A change to what the bake reads
##   changes the key, so the builder drops the bake: a baked lamp, a baked part's mesh, a baked material's file, the
##   LightmapGI's times of day. A change to what it does not read leaves the key as it was: a part with no lightmap, a
##   lamp that is never baked, a name.
## - The lights per mesh. In the evening no mesh of the ground is lit by more than eight omni lights or eight spot
##   lights at run time: the Mobile and the Compatibility renderers (phones, the web) light a mesh with eight of each
##   at most and drop the rest. What lights a mesh at run time: a live lamp of the ground (a bake-only lamp stays off)
##   or one of the club's warm lamps the app adds (ClubLamps), not one that is static for the bake when the mesh has a
##   lightmap, with the mesh's layers in its cull mask and its box meeting the mesh's, by the renderer's own rule (the
##   mesh's bounds: its custom_aabb when it has one; the light's box: a cube of an omni light's range, or round a
##   spot's cone, its range ahead and sin(its angle) x its range to each side, so it reaches past its range at the
##   far corners and not at all behind it). And the evening has no live omni light at all: the web and phones build a
##   shader variant for a mesh's first omni light in the frame it appears in (a stall as the evening starts), while
##   the floodlights' spots reach every mesh already. The club's warm lamps light few parts; the night spots light
##   only the small parts on their own layers, never a person, and those parts keep the bounds of the part they came
##   from (so by day they look as they did in it). A lamp of the club lights render layers 1 to 19: layer 20 is the
##   evening warm-up's (EveningCycle.WARM_LAYER).
## - The materials with no picture and no glow have the pictures' texture filter: with nothing to filter it changes
##   nothing on screen, and they share the shaders of the textured ones with the same settings (fewer pipelines).
## - The opening views show people. On a computer (1600 x 900, the rig's 22 degrees), the people at the stand, the
##   benches, the warm-up and the clubhouse are at least 36 pixels tall where the picture has them, and 60 or more of
##   them are in it; on a phone, upright (412 x 915 points, the preset's portrait lens and distance) and sideways
##   (915 x 412, the rig's 34 degrees, the preset's landscape distance), the people at the warm-up and the clubhouse are
##   at least 24 points tall, 14 or more of them. And the rig's limits still bring each corner of the pitch into the
##   picture: on a computer by dragging and zooming (a mouse cannot pan), on a phone by dragging, pinching and panning.
## - The leaves' atlas has its golden sprays: a golden tree's cards show cells of gold leaves on a clear gold (so the
##   smaller mipmaps do not turn green at the leaves' edges), not green leaves under a yellow tint.
## A scene (the app's classes). After an import:
##   Godot --headless --path client res://tests/test_soccer_ground.tscn      (TEST_VERBOSE=1 prints every check)

const GROUND := "res://packs/soccer/stadium/ground.tscn"
const LAYOUT := "res://packs/soccer/stadium/layout.json"
const Rig := preload("res://app/office/camera_rig.gd")
const BakeKey := preload("res://tools/bake_key.gd")
const Scenery := preload("res://tools/stadium_scenery.gd")
const Builder := preload("res://tools/build_stadium.gd")
const ATLAS := "res://packs/soccer/stadium/textures/leaves.png"
const PARTS := "res://packs/soccer/stadium/parts"
const MATERIALS := "res://packs/soccer/stadium/materials"
const PADEL_ATLAS := "res://packs/padel/club/textures/leaves.png"
const PADEL_MESHES := "res://packs/padel/club/meshes"
const MAX_OMNI := 8
const MAX_SPOT := 8
const PERSON_M := 1.4
const DESKTOP := {"size": Vector2(1600, 900), "min_px": 36.0, "min_people": 60,
	"groups": ["stands", "bench_home", "bench_away", "warmup", "clubhouse"]}
const PHONE := {"size": Vector2(412, 915), "min_px": 24.0, "min_people": 14, "groups": ["warmup", "clubhouse"]}
const SIDEWAYS := {"size": Vector2(915, 412), "min_px": 24.0, "min_people": 14, "groups": ["warmup", "clubhouse"]}

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"


func _ready() -> void:
	_bake_key()
	_lights()
	_shaders()
	_cameras()
	_leaves()
	print("test_soccer_ground: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> bool:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)
	return ok


# --- the light bake's key ----------------------------------------------------------------------------------------

func _bake_key() -> void:
	var ground := (load(GROUND) as PackedScene).instantiate() as Node3D
	var key := BakeKey.of(ground)
	_check(BakeKey.changed(key, BakeKey.of(ground)).is_empty() and (key.get("lights", "") as String).length() == 64,
		"the same ground gives the same key")
	_check(BakeKey.changed({}, key) == ["no key"], "a ground with no key keeps no bake")
	var lm := ground.find_children("*", "LightmapGI", true, false)[0] as LightmapGI
	var stored: Variant = lm.get_meta("bake_key", {})
	var why := BakeKey.changed(stored if stored is Dictionary else {}, key)   # what differs, for the message
	if lm.light_data == null:
		why.append("no day bake (light_data)")
	if not lm.has_meta("evening_data") or not (lm.get_meta("evening_data") is LightmapGIData):
		why.append("no evening bake (meta evening_data)")
	_check(why.is_empty(), "the ground's bake is stored with its key, and the key is the ground's as it is (%s)"
		% ("so" if why.is_empty() else "not so: " + ", ".join(why)))
	_check(BakeKey.changed(key, BakeKey.of(ground, _reading_crlf())).is_empty(),
		"a checkout with CRLF line ends (its materials and import settings) gives the same key")
	_check(BakeKey._hash([]) == "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
		and BakeKey.baker()[0].begins_with("godot %d.%d." % [Engine.get_version_info()["major"], Engine.get_version_info()["minor"]]),
		"an empty list has a key of its own (no engine error), and the key names Godot's version")
	var rays := "rendering/lightmapping/bake_quality/high_quality_ray_count"
	var was_rays: Variant = ProjectSettings.get_setting(rays)
	ProjectSettings.set_setting(rays, int(was_rays) + 1)
	_check(BakeKey.changed(key, BakeKey.of(ground)) == ["baker"], "a lightmapping setting changed: the baker's part of the key changes")
	ProjectSettings.set_setting(rays, was_rays)
	ProjectSettings.set_setting("rendering/lightmapping/lightmap_gi/use_bicubic_filter",
		not bool(ProjectSettings.get_setting("rendering/lightmapping/lightmap_gi/use_bicubic_filter")))
	_check(BakeKey.changed(key, BakeKey.of(ground)).is_empty(), "a setting for how a bake is drawn changed: the key stays")
	ProjectSettings.set_setting("rendering/lightmapping/lightmap_gi/use_bicubic_filter",
		not bool(ProjectSettings.get_setting("rendering/lightmapping/lightmap_gi/use_bicubic_filter")))
	var lamp: Light3D = null      # a lamp the bake holds whole (bake_only)
	for l: Light3D in ground.find_children("*", "Light3D", true, false):
		if bool(l.get_meta("bake_only", false)):
			lamp = l
			break
	var baked: MeshInstance3D = null
	var dynamic: MeshInstance3D = null
	for mi: MeshInstance3D in ground.find_children("*", "MeshInstance3D", true, false):
		if mi.gi_mode == GeometryInstance3D.GI_MODE_STATIC and baked == null:
			baked = mi
		elif mi.gi_mode == GeometryInstance3D.GI_MODE_DYNAMIC and dynamic == null:
			dynamic = mi
	if not _check(lamp != null and baked != null and dynamic != null, "the ground has a baked lamp, a baked part and a part with no lightmap"):
		ground.free()
		return
	# what the bake reads
	var e := float(lamp.get_meta("evening_energy"))
	lamp.set_meta("evening_energy", e + 0.5)
	_check(BakeKey.changed(key, BakeKey.of(ground)) == ["lights"], "a baked lamp's evening light changed: the lights' part of the key changes")
	lamp.set_meta("evening_energy", e)
	lamp.position.x += 0.5
	_check(BakeKey.changed(key, BakeKey.of(ground)) == ["lights"], "a baked lamp moved: the key changes")
	lamp.position.x -= 0.5
	var mat_path := baked.mesh.surface_get_material(0).resource_path
	_check(BakeKey.changed(key, BakeKey.of(ground, _reading_changed(mat_path))) == ["materials"],
		"a baked material's file changed (%s): the materials' part of the key changes" % mat_path.get_file())
	_check(BakeKey.changed(key, BakeKey.of(ground, _reading_changed(baked.mesh.resource_path))) == ["parts"],
		"a baked part's mesh changed (%s): the parts' part of the key changes" % baked.name)
	var with_picture := ""   # a baked material with a picture, and one with none
	var no_picture := ""
	for mi: MeshInstance3D in ground.find_children("*", "MeshInstance3D", true, false):
		if mi.gi_mode == GeometryInstance3D.GI_MODE_STATIC and mi.mesh != null:
			for i in mi.mesh.get_surface_count():
				var m := mi.mesh.surface_get_material(i) as BaseMaterial3D
				if m != null and not m.resource_path.is_empty():
					if _has_picture(m):
						with_picture = m.resource_path if with_picture.is_empty() else with_picture
					else:
						no_picture = m.resource_path if no_picture.is_empty() else no_picture
	if _check(not with_picture.is_empty() and not no_picture.is_empty(), "the bake has a material with a picture and one with none"):
		_check(BakeKey.changed(key, BakeKey.of(ground, _reading_filter(with_picture, 0))) == ["materials"],
			"a baked material's texture filter changed (%s, with a picture): the materials' part of the key changes" % with_picture.get_file())
		_check(BakeKey.changed(key, BakeKey.of(ground, _reading_filter(no_picture, 0))).is_empty(),
			"a baked material's texture filter changed (%s, no picture to filter): the key stays" % no_picture.get_file())
	var variants: Dictionary = (lm.get_meta("bake_variants") as Dictionary).duplicate(true)
	var was: Dictionary = (lm.get_meta("bake_variants") as Dictionary).duplicate(true)
	variants["evening"]["sky_energy"] = float(variants["evening"].get("sky_energy", 1.0)) + 0.25
	lm.set_meta("bake_variants", variants)
	_check(BakeKey.changed(key, BakeKey.of(ground)) == ["lightmap"], "the evening's sky for the bake changed: the LightmapGI's part of the key changes")
	lm.set_meta("bake_variants", was)
	# what it does not read
	_check(BakeKey.changed(key, BakeKey.of(ground, _reading_changed(dynamic.mesh.resource_path))).is_empty(),
		"a part with no lightmap changed (%s): the key stays" % dynamic.name)
	var live := OmniLight3D.new()
	live.light_bake_mode = Light3D.BAKE_DISABLED
	live.position = lamp.position
	ground.add_child(live)
	_check(BakeKey.changed(key, BakeKey.of(ground)).is_empty(), "a lamp the bake never uses added: the key stays")
	lamp.name = "renamed_lamp"
	_check(BakeKey.changed(key, BakeKey.of(ground)).is_empty(), "a lamp renamed: the key stays")
	ground.free()


## A file reader for BakeKey.of as on a checkout with CRLF line ends: its text files' LF as CRLF.
static func _reading_crlf() -> Callable:
	return func(p: String) -> PackedByteArray:
		var b := FileAccess.get_file_as_bytes(p)
		if p.get_extension() in BakeKey.TEXT_FILES:
			b = b.get_string_from_utf8().replace("\r\n", "\n").replace("\n", "\r\n").to_utf8_buffer()
		return b


## A file reader for BakeKey.of: the files as they are, but the material `path` with texture filter `filter`.
static func _reading_filter(path: String, filter: int) -> Callable:
	return func(p: String) -> PackedByteArray:
		var b := FileAccess.get_file_as_bytes(p)
		if p == path:
			var lines := PackedStringArray()
			for l: String in b.get_string_from_utf8().split("\n"):
				if not l.begins_with("texture_filter = "):
					lines.append(l)
				if l == "[resource]":
					lines.append("texture_filter = %d" % filter)
			b = "\n".join(lines).to_utf8_buffer()
		return b


## Whether a material uses a picture.
static func _has_picture(m: Material) -> bool:
	for p: Dictionary in m.get_property_list():
		if int(p["type"]) == TYPE_OBJECT and m.get(String(p["name"])) is Texture:
			return true
	return false


## A file reader for BakeKey.of: the files as they are, but `path` with a byte changed.
static func _reading_changed(path: String) -> Callable:
	return func(p: String) -> PackedByteArray:
		var b := FileAccess.get_file_as_bytes(p)
		if p == path:
			b.append(1)
		return b


# --- lights per mesh ---------------------------------------------------------------------------------------------

func _lights() -> void:
	var ground := (load(GROUND) as PackedScene).instantiate() as Node3D
	add_child(ground)
	var lay: Variant = JSON.parse_string(FileAccess.get_file_as_string(LAYOUT))
	var club := ClubLamps.lights_of(lay if lay is Dictionary else {})
	for l in club:
		ground.add_child(l)
	var live: Array[Light3D] = []
	for n in ground.find_children("*", "Light3D", true, false):
		var l := n as Light3D
		if l is DirectionalLight3D or bool(l.get_meta("bake_only", false)):
			continue
		if float(l.get_meta("evening_energy", l.light_energy)) > 0.0:
			live.append(l)
	_check(live.size() >= 4, "the ground has its live lamps in the evening (%d)" % live.size())
	var omni := live.filter(func(l: Light3D) -> bool: return l is OmniLight3D)
	_check(omni.is_empty(), "no live omni light in the evening (%d)" % omni.size())
	var plain := 0
	var warm_lamps: Array[Light3D] = []   # on layer 1 (the people's, the terrace's)
	var night: Array[Light3D] = []        # the night spots: on layers of their own, not layer 1
	for l in club:
		plain += 1 if l.light_bake_mode == Light3D.BAKE_STATIC and not l.shadow_enabled and not l.visible else 0
		if l.light_cull_mask == ClubLamps.LAYERS:
			warm_lamps.append(l)
		elif l.light_cull_mask & ClubLamps.LAYERS == 0:
			night.append(l)
	_check(club.size() >= 2 and plain == club.size() and warm_lamps.size() + night.size() == club.size(),
		"the club's warm lamps (%d): spots, static for the bake, no shadows, off by day; layer %d only, or (the night spots, %d) layers of their own without it, so no person takes them"
		% [club.size(), ClubLamps.LAYERS, night.size()])
	# a lamp's layers are 1 to 19: the evening's warm-up lights a person's mesh through layer 20 for two frames
	var every: Array = range(1, 22)
	_check(ClubLamps.cull_mask([20]) == ClubLamps.LAYERS and ClubLamps.cull_mask([5, 20]) == 1 << 4
		and ClubLamps.cull_mask([19]) == 1 << 18 and ClubLamps.cull_mask(every) == (1 << 19) - 1
		and ClubLamps.cull_mask(every) & EveningCycle.WARM_LAYER == 0
		and club.all(func(l: Light3D) -> bool: return l.light_cull_mask & EveningCycle.WARM_LAYER == 0),
		"a lamp of the club lights render layers 1 to 19, never the evening warm-up's layer (%d), not even when its layers name it"
		% EveningCycle.WARM_LAYER)
	# the meshes with a lightmap: the users of the ground's bake
	var baked := {}
	for n in ground.find_children("*", "LightmapGI", true, false):
		var lm := n as LightmapGI
		if lm.light_data != null:
			for i in lm.light_data.get_user_count():
				var u := lm.get_node_or_null(lm.light_data.get_user_path(i))
				if u != null:
					baked[u] = true
	_check(baked.size() >= 5, "the ground's bake has its meshes (%d)" % baked.size())
	var meshes := 0
	var worst := Vector2i.ZERO
	var over: Array[String] = []
	for n in ground.find_children("*", "MeshInstance3D", true, false):
		var mi := n as MeshInstance3D
		if mi.mesh == null:
			continue
		meshes += 1
		var c := lit_by(mi, baked.has(mi), live)
		worst = Vector2i(maxi(worst.x, c.x), maxi(worst.y, c.y))
		if c.x > MAX_OMNI or c.y > MAX_SPOT:
			over.append("%s (%d omni, %d spot)" % [mi.name, c.x, c.y])
	_check(meshes > 10 and over.is_empty(), "no mesh of the ground is lit by more than %d omni or %d spot lights in the evening (%d meshes; the most: %d omni, %d spot; over: %s)"
		% [MAX_OMNI, MAX_SPOT, meshes, worst.x, worst.y, ", ".join(over)])
	var warm: Array[String] = []
	var lit_night: Array[String] = []
	for n in ground.find_children("*", "MeshInstance3D", true, false):
		var mi := n as MeshInstance3D
		if mi.mesh != null and lit_by(mi, baked.has(mi), warm_lamps) != Vector2i.ZERO:
			warm.append(mi.name)
		if mi.mesh != null and lit_by(mi, baked.has(mi), night) != Vector2i.ZERO:
			lit_night.append(mi.name)
	_check(not warm.is_empty() and warm.size() <= 4, "the club's warm lamps light few of the ground's parts (each costs a light on every pixel of them): %s"
		% ", ".join(warm))
	_check(not night.is_empty() and not lit_night.is_empty() and lit_night.all(func(p: String) -> bool: return Builder.NIGHT.has(p)),
		"the night spots light only the small parts on their layers (%s): %s" % [", ".join(Builder.NIGHT.keys()), ", ".join(lit_night)])
	# the parts split off for the night spots, and the parts they came from, keep the bounds those had: the bake's
	# light reaches a mesh with no lightmap at the middle of its bounds, so by day they look as before
	var kept: Array[String] = []
	for pname: String in Builder.NIGHT:
		var from := String(Builder.NIGHT[pname][0])
		var group: Array[MeshInstance3D] = []   # the part they came from and every part split off it
		for q: String in [from] + Builder.NIGHT.keys().filter(func(k: String) -> bool: return Builder.NIGHT[k][0] == from):
			var m := ground.get_node_or_null(q) as MeshInstance3D
			if m != null and m.mesh != null:
				group.append(m)
		var box := AABB()
		for m in group:
			box = m.mesh.get_aabb() if box == AABB() else box.merge(m.mesh.get_aabb())
		if group.size() >= 2 and group.all(func(m: MeshInstance3D) -> bool: return m.custom_aabb.is_equal_approx(box)):
			kept.append(pname)
	_check(kept.size() == Builder.NIGHT.size(), "the night spots' parts and the parts they came from keep the bounds those had: %s"
		% ", ".join(kept))
	# the rule itself: a mesh as wide as the ground, with no lightmap, takes every live lamp
	var wide := MeshInstance3D.new()
	var box := BoxMesh.new()
	box.size = Vector3(120, 20, 120)
	wide.mesh = box
	ground.add_child(wide)
	var all := lit_by(wide, false, live)
	_check(all.x <= MAX_OMNI and all.y <= MAX_SPOT,
		"a part across the whole ground (the props, the fence) takes every live lamp: %d omni, %d spot" % [all.x, all.y])
	wide.mesh = null
	var small := lit_by(wide, false, live)
	_check(small == Vector2i.ZERO, "a mesh with nothing to draw: none")
	ground.queue_free()
	# a lamp's reach is its box, not a sphere of its range: past the range at a spot's far corners, nothing behind it
	var rule := Node3D.new()
	add_child(rule)
	var spot := SpotLight3D.new()
	spot.spot_range = 10.0
	spot.spot_angle = 60.0
	var lamp := OmniLight3D.new()
	lamp.omni_range = 10.0
	var flood := SpotLight3D.new()   # a cone wider than 90 degrees reaches behind its lamp too
	flood.spot_range = 10.0
	flood.spot_angle = 120.0
	var probe := MeshInstance3D.new()
	var bit := BoxMesh.new()
	bit.size = Vector3.ONE * 0.2
	probe.mesh = bit
	for n: Node3D in [spot, lamp, flood, probe]:
		rule.add_child(n)
	var at := func(p: Vector3, l: Light3D) -> int:
		probe.position = p
		var one: Array[Light3D] = [l]
		var c := lit_by(probe, false, one)
		return c.x + c.y
	var corner := Vector3(sin(deg_to_rad(60.0)), sin(deg_to_rad(60.0)), -1.0) * 9.5   # 15 m from the spot
	_check(at.call(corner, spot) == 1 and at.call(Vector3(0, 0, 2), spot) == 0 and at.call(Vector3(0, 0, -10.5), spot) == 0
		and at.call(Vector3(9.5, 9.5, 9.5), lamp) == 1 and at.call(Vector3(0, 0, 2), flood) == 1,
		"a lamp lights a mesh its box meets, as the renderer pairs them: a spot's far corner 15 m out (range 10), not 2 m behind it; an omni light's cube; a cone wider than 90 degrees behind its lamp too")
	rule.queue_free()


## The omni (x) and spot (y) lights that light `mi` at run time, of `live`; `baked`: it has a lightmap. The renderer's
## rule (Godot 4.7.2's scene cull): the light's cull mask has one of the mesh's layers, and the light's box (reach)
## meets the mesh's (its custom_aabb when it has one, grown by its extra cull margin), each where it is; a light that
## is static for the bake skips a mesh with a lightmap.
static func lit_by(mi: MeshInstance3D, baked: bool, live: Array[Light3D]) -> Vector2i:
	if mi.mesh == null:
		return Vector2i.ZERO
	var own := mi.custom_aabb if mi.custom_aabb != AABB() else mi.mesh.get_aabb()
	var box := mi.global_transform * own.grow(mi.extra_cull_margin)
	var out := Vector2i.ZERO
	for l in live:
		if baked and l.light_bake_mode == Light3D.BAKE_STATIC:
			continue
		if (l.light_cull_mask & mi.layers) == 0:
			continue
		if not box.intersects(l.global_transform * reach(l)):
			continue
		if l is OmniLight3D:
			out.x += 1
		elif l is SpotLight3D:
			out.y += 1
	return out


## A light's box as the renderer pairs a light with meshes (Godot 4.7.2's light_get_aabb), round the light before it
## is moved to where the light is: a cube of an omni light's range; round a spot's cone, its range ahead (-z) and
## sin(its angle) x its range to each side, nothing behind it; a cube of the range for a cone wider than 90 degrees.
static func reach(l: Light3D) -> AABB:
	var r := 0.0
	if l is SpotLight3D:
		var s := l as SpotLight3D
		r = s.spot_range
		var a := deg_to_rad(s.spot_angle)
		if a <= PI * 0.5:
			var w := sin(a) * r
			return AABB(Vector3(-w, -w, -r), Vector3(w * 2.0, w * 2.0, r))
	elif l is OmniLight3D:
		r = (l as OmniLight3D).omni_range
	return AABB(-Vector3.ONE * r, Vector3.ONE * r * 2.0)


## The ground's materials with no picture and no glow have the pictures' texture filter (tools/build_stadium.gd).
func _shaders() -> void:
	var plain: Array[String] = []
	var off: Array[String] = []
	for f: String in DirAccess.get_files_at(MATERIALS):
		var m := load(MATERIALS.path_join(f)) as BaseMaterial3D if f.ends_with(".tres") else null
		if m == null or m.emission_enabled or _has_picture(m):
			continue
		plain.append(f.get_basename())
		if m.texture_filter != BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC:
			off.append(f.get_basename())
	_check(plain.size() >= 9 and off.is_empty(), "the materials with no picture and no glow (%d) have the pictures' texture filter, so they share their shaders (not so: %s)"
		% [plain.size(), ", ".join(off)])


# --- the opening views -------------------------------------------------------------------------------------------

func _cameras() -> void:
	var lay: Variant = JSON.parse_string(FileAccess.get_file_as_string(LAYOUT))
	if not _check(lay is Dictionary, "the ground's layout reads"):
		return
	var cams := {}
	for c: Dictionary in lay.get("cameras", []):
		cams[String(c.get("id", ""))] = c
	var seats := {}
	for st: Dictionary in lay.get("seats", []):
		var p: Array = st["position"]
		var g := String(st.get("group", ""))
		if not seats.has(g):
			seats[g] = []
		(seats[g] as Array).append(Vector3(p[0], p[1], p[2]))
	var area := SoccerWorld.read_area(lay)
	var half: Vector2 = (area["size"] as Vector2) * 0.5
	var corners: Array[Vector3] = []
	for sx: float in [-1.0, 1.0]:
		for sz: float in [-1.0, 1.0]:
			corners.append(Vector3(sx * half.x, 0.0, sz * half.y))
	# a computer: the rig's lens on a wide screen (CameraRig._frame), the wheel's zoom
	var d: Dictionary = cams.get("default", {})
	var desk := {"pos": _v3(d.get("position")), "target": _v3(d.get("target")), "fov": 22.0, "dist_mul": 1.0}
	_people("a computer", desk, DESKTOP, seats)
	# a mouse turns and zooms; only two fingers on a touch screen pan
	_reach("a computer", desk, DESKTOP["size"], Rig.WHEEL_ZOOM.y, corners, false)
	# a phone: the phone preset, its distance for the screen's way round, upright its portrait lens, the pinch's zoom
	var ph: Dictionary = cams.get("phone", {})
	var mul: Dictionary = ph.get("dist_mul", {"landscape": 0.9, "portrait": 0.945})
	var phone := {"pos": _v3(ph.get("position")), "target": _v3(ph.get("target")), "fov": float(ph.get("portrait_fov", 40.0)),
		"dist_mul": float(mul.get("portrait", 1.0))}
	_people("an upright phone", phone, PHONE, seats)
	_reach("an upright phone", phone, PHONE["size"], Rig.PINCH_ZOOM.y, corners, true)
	var side := {"pos": phone["pos"], "target": phone["target"], "fov": 34.0, "dist_mul": float(mul.get("landscape", 1.0))}
	_people("a sideways phone", side, SIDEWAYS, seats)
	_reach("a sideways phone", side, SIDEWAYS["size"], Rig.PINCH_ZOOM.y, corners, true)


# --- the leaves' atlas -------------------------------------------------------------------------------------------

func _leaves() -> void:
	var img := Image.load_from_file(ProjectSettings.globalize_path(ATLAS))
	if not _check(img != null and not img.is_empty(), "the leaves' atlas reads"):
		return
	img.convert(Image.FORMAT_RGBA8)
	var greens := 0
	for cell: Rect2 in Scenery.SPRAYS:
		var c := _cell_colours(img, cell)
		greens += 1 if c[0].g > c[0].r and c[0].g > c[0].b else 0
	var golds := 0
	for cell: Rect2 in Scenery.GOLD_SPRAYS:
		var c := _cell_colours(img, cell)
		golds += 1 if c[0].r > 0.5 and c[0].r > c[0].g and c[0].g > c[0].b and c[1].r > c[1].g and c[1].g > c[1].b else 0
	_check(greens == Scenery.SPRAYS.size() and golds == Scenery.GOLD_SPRAYS.size() and golds >= 1,
		"the atlas's sprays are green (%d of %d) and its golden sprays gold, on a clear gold (%d of %d)"
			% [greens, Scenery.SPRAYS.size(), golds, Scenery.GOLD_SPRAYS.size()])
	# each club's leaf cards are made for its own atlas (the padel club's has no golden column): a card that shows parts
	# of two cells shows cut leaves and a seam
	var soccer_err := Scenery.atlas_error(ATLAS, Scenery.ATLAS_SIZE)
	var padel_err := Scenery.atlas_error(PADEL_ATLAS, Scenery.PADEL_ATLAS_SIZE)
	_check(soccer_err.is_empty() and padel_err.is_empty(),
		"each club's leaves' atlas has the size its builder makes cards for (%s)" % (soccer_err + padel_err if
			not (soccer_err + padel_err).is_empty() else "the soccer club's 1536 x 1024, the padel club's 1024 x 1024"))
	var soccer := [0, 0]
	for f: String in ["trees.res", "leaves.res", "town.res"]:
		var r := _cards_off(load(PARTS.path_join(f)) as ArrayMesh, Vector2(1.0 / 3.0, 0.5))
		soccer = [soccer[0] + r[0], soccer[1] + r[1]]
	_check(soccer[0] > 0 and soccer[1] == 0,
		"the soccer club's leaf cards each show one cell of its three-column atlas (%d of %d off)" % [soccer[1], soccer[0]])
	var padel := [0, 0]
	var meshes := 0
	for f: String in DirAccess.get_files_at(PADEL_MESHES):
		if f.ends_with(".res") and f.contains("leaves"):
			var r := _cards_off(load(PADEL_MESHES.path_join(f)) as ArrayMesh, Vector2(0.5, 0.5))
			padel = [padel[0] + r[0], padel[1] + r[1]]
			meshes += 1
	_check(meshes == 11 and padel[0] > 0 and padel[1] == 0,
		"the padel club's leaf cards (%d meshes) each show one cell of its two-column atlas (%d of %d off)"
			% [meshes, padel[1], padel[0]])


## A mesh's leaf cards (its surfaces with the material leaf_cards): how many triangles, and how many of them reach past
## one atlas cell of `cell` (the cells' size in UV).
static func _cards_off(mesh: ArrayMesh, cell: Vector2) -> Array[int]:
	var out: Array[int] = [0, 0]
	if mesh == null:
		return out
	for s in mesh.get_surface_count():
		var mat := mesh.surface_get_material(s)
		if mat == null or mat.resource_name != "leaf_cards":
			continue
		var a := mesh.surface_get_arrays(s)
		var uv: PackedVector2Array = a[Mesh.ARRAY_TEX_UV]
		var idx: PackedInt32Array = a[Mesh.ARRAY_INDEX] if a[Mesh.ARRAY_INDEX] != null else PackedInt32Array()
		var n := idx.size() / 3 if not idx.is_empty() else uv.size() / 3
		for t in n:
			var lo := Vector2(INF, INF)
			var hi := Vector2(-INF, -INF)
			for k in 3:
				var u := uv[idx[t * 3 + k] if not idx.is_empty() else t * 3 + k]
				lo = lo.min(u)
				hi = hi.max(u)
			var c := (lo / cell + Vector2(0.001, 0.001)).floor()
			out[0] += 1
			if hi.x > (c.x + 1.0) * cell.x + 0.001 or hi.y > (c.y + 1.0) * cell.y + 0.001:
				out[1] += 1
	return out


## The mean colour of a cell's leaves (its opaque pixels) and of its clear pixels.
static func _cell_colours(img: Image, cell: Rect2) -> Array[Color]:
	var r := Rect2i(Vector2i((cell.position * Vector2(img.get_size())).round()), Vector2i((cell.size * Vector2(img.get_size())).round()))
	var leaf := Color(0, 0, 0, 0)
	var clear := Color(0, 0, 0, 0)
	var nl := 0
	var nc := 0
	for y in range(r.position.y, r.end.y, 3):
		for x in range(r.position.x, r.end.x, 3):
			var p := img.get_pixel(x, y)
			if p.a > 0.5:
				leaf += p
				nl += 1
			elif p.a == 0.0:
				clear += p
				nc += 1
	return [leaf / maxf(nl, 1.0), clear / maxf(nc, 1.0)]


## The people of the view's groups where the opening view `cam` has them in its picture: how many, and how tall.
func _people(what: String, cam: Dictionary, view: Dictionary, seats: Dictionary) -> void:
	var size: Vector2 = view["size"]
	var tall: Array[float] = []
	for g: String in view["groups"]:
		for p: Vector3 in seats.get(g, []):
			var a: Variant = project(cam, size, p, 0.0, 0.0, Vector3.ZERO)
			var b: Variant = project(cam, size, p + Vector3(0, PERSON_M, 0), 0.0, 0.0, Vector3.ZERO)
			if a == null or b == null or not Rect2(Vector2.ZERO, size).has_point(a):
				continue
			tall.append(absf((a as Vector2).y - (b as Vector2).y))
	var least: float = tall.min() if not tall.is_empty() else 0.0
	_check(tall.size() >= int(view["min_people"]) and least >= float(view["min_px"]),
		"%s: the opening view shows %d people (%d or more), the smallest %.0f tall (%.0f or more)"
			% [what, tall.size(), int(view["min_people"]), least, float(view["min_px"])])


## Each corner of the pitch comes into the picture: zoomed out up to `zoom_out`, turned within the rig's yaw limit and,
## when the screen can (`pan`: a touch screen's two fingers), panned within its limits.
func _reach(what: String, cam: Dictionary, size: Vector2, zoom_out: float, corners: Array[Vector3], pan: bool) -> void:
	var missing: Array[String] = []
	var pans_x := range(int(Rig.PAN_X.x), int(Rig.PAN_X.y) + 1, 2) if pan else [0]
	var pans_z := range(int(Rig.PAN_Z.x), int(Rig.PAN_Z.y) + 1, 2) if pan else [0]
	for c in corners:
		var seen := false
		for zoom: float in [1.0, zoom_out]:
			for yi in range(-7, 8):
				var yaw := Rig.YAW_LIMIT * yi / 7.0
				for px: int in pans_x:
					for pz: int in pans_z:
						var q: Variant = project(cam, size, c, zoom, yaw, Vector3(px, 0, pz))
						if q != null and Rect2(Vector2(10, 10), size - Vector2(20, 20)).has_point(q):
							seen = true
							break
					if seen:
						break
				if seen:
					break
			if seen:
				break
		if not seen:
			missing.append(str(c))
	_check(missing.is_empty(), "%s: %s reach every corner of the pitch (not %s)"
		% [what, "dragging, zooming and panning" if pan else "dragging and zooming", ", ".join(missing)])


## Where `p` is in the picture (`size`) of the opening view `cam` turned by `yaw` about its target, zoomed by `zoom`
## (1: as it opens; 0 counts as 1) and its target moved by `pan`, as CameraRig places it; null behind the camera.
static func project(cam: Dictionary, size: Vector2, p: Vector3, zoom: float, yaw: float, pan: Vector3) -> Variant:
	var tgt: Vector3 = cam["target"]
	var off: Vector3 = (cam["pos"] as Vector3) - tgt
	off = off.rotated(Vector3.UP, yaw) * float(cam["dist_mul"]) * (zoom if zoom > 0.0 else 1.0)
	var t := tgt + pan
	var xf := Transform3D.IDENTITY.looking_at(-off, Vector3.UP).translated(t + off)
	var local := xf.affine_inverse() * p
	if local.z > -0.01:
		return null
	var f := size.y * 0.5 / tan(deg_to_rad(float(cam["fov"])) * 0.5)
	return Vector2(size.x * 0.5 + f * local.x / -local.z, size.y * 0.5 - f * local.y / -local.z)


static func _v3(a: Variant) -> Vector3:
	return Vector3(a[0], a[1], a[2]) if a is Array and (a as Array).size() >= 3 else Vector3.ZERO
