extends SceneTree
## Builds the soccer pack's club ground (packs/soccer/stadium) with the place kit (tools/place_kit.gd): a small ground
## for a group of friends. A pitch with mowing stripes, white lines and goals with nets; LED advertising boards along
## the far side and behind the goals; a covered stand on the far side (trusses under its roof, an LED scoreboard on
## it) and a small terrace with benches behind the west goal; two dugouts under perspex with the players' tunnel
## between them, with the training kit by them; four floodlights; a brick clubhouse with a deck, a kiosk (the shop), a
## notice board (the board) and lit rooms behind its windows, and in front of it a paved terrace with café tables under
## parasols, a tea hut and string lights; the warm-up area's poles, hurdles and cones; the club's flags, bunting along
## the gate path and a bike rack; a fence, hedges, trees of a few kinds and bushes, benches and lamp posts; and round
## it all the land out to the hills (a street of houses to the north, fields and lines of trees), so no view ends at
## an edge. The ground's grass round the pitch has its own material (grass_rough): the app draws its rough grass over
## it (docs/pitch-turf.md).
## Surfaces are the pack's CC0 materials (packs/soccer/sources.json) and textures this draws (tools/stadium_art.gd);
## the trees, houses and land come from tools/stadium_scenery.gd, the small parts from tools/stadium_details.gd.
##   node packs/tools/fetch-sources.mjs packs/soccer/sources.json
##   Godot --headless --path client --script res://tools/bake_assets.gd -- --pack=soccer
##   Godot --headless --path client --import
##   Godot --headless --path client --script res://tools/make_materials.gd -- \
##         --sources=res://packs/soccer/assets/textures --out=res://packs/soccer/materials
##   Godot --headless --path client --script res://tools/build_stadium.gd     (twice the first time: it draws a few
##         textures, which need an --import between the runs; it says so)
##   ... build_stadium.gd -- --layout-only    only layout.json and navigation.json (seats, rooms, cameras, the look):
##         the parts, ground.tscn and its bake stay as they are, so a change there needs no new bake
## Then bake light with the editor (a GPU, or Mesa's software Vulkan in a container; it opens a window):
##   Godot --editor --path client -- --bake-lightmaps=res://packs/soccer/stadium/ground.tscn
## A run keeps the bake only while the bake's key is the one stored with it (it says "the light bake is kept"): the key
## (tools/bake_key.gd, meta bake_key next to light_data) hashes what a bake reads, the parts it lights byte for byte,
## their materials and pictures, every light it uses, the LightmapGI's settings and times of day, and Godot's version
## with the project's lightmapping settings. Otherwise the run says what changed and leaves the ground without a bake,
## with the new key for the bake to keep: bake it again. A change to the other parts (the props, the trees, the club's
## side) needs no new bake.
## It writes, under packs/soccer/stadium:
##   parts/<part>.res        each part's mesh (lightmap UVs included for the parts the bake lights)
##   materials/<name>.tres   the ground's materials (the pack's CC0 materials at their real size, under the ground's
##                           colours; drawn grains for paint and plastic; leaves, LED faces, lit rooms)
##   textures/<name>.png     textures it draws (stadium_art.gd: grains, leaves, nets, LED boards, the crest, rooms)
##   ground.tscn             the floor scene: the parts, the lamps (evening only: the floodlights live, the rest in
##                           the bake only), LightmapGI with a day and an evening bake (bake_variants, as
##                           tools/build_floors.gd writes it for the office), stored as Basis Universal HDR
##                           (lightmap_basis), and the bake's key (bake_key)
##   layout.json             the layout's details (seats, rooms, signs, cameras, light and look, the lamps' pools on
##                           the grass, the match area)
##   navigation.json         the walking graph
## Axes: +X east along the pitch (toward goal B), +Z south toward the main camera, +Y up; the centre spot is the
## origin. The output is the same for the same code (the trees' shapes come from a fixed seed).

const Kit := preload("res://tools/place_kit.gd")
const Art := preload("res://tools/stadium_art.gd")
const Scenery := preload("res://tools/stadium_scenery.gd")
const Details := preload("res://tools/stadium_details.gd")
const SkySun := preload("res://tools/sky_sun.gd")
const BakeKey := preload("res://tools/bake_key.gd")
const PACK := "res://packs/soccer"
const OUT := "res://packs/soccer/stadium"

# --- the plan (metres) ------------------------------------------------------------------------------------------
const PITCH := Vector2(30.0, 20.0)       ## the lines' outer edges: length (x) and width (z)
const RUN_OFF := 1.5                     ## grass beyond the lines
const LINE_W := 0.1
const LINE_Y := 0.012
const CIRCLE_R := 3.0
const PEN_AREA := Vector2(5.5, 11.0)     ## depth from the goal line, width
const GOAL_AREA := Vector2(2.0, 5.0)
const PEN_SPOT := 4.0
## The goal: inside width, inside height, depth. Its width is 0.12 of the pitch's width, so the matches' timeline
## goal mouth (y 0.44 to 0.56, spec/docs/matches.md) is between its posts.
const GOAL := Vector3(2.4, 1.7, 1.0)
const STRIPES := 10
const RAIL := Vector2(16.8, 11.8)        ## the pitch-side rail (half length, half width)
const WALK_Z := Vector2(-14.3, -11.95)   ## the walkway along the far side (the stand's front to the rail)
const WALK_LINE_Z := -13.9               ## where people walk on it (behind the dugouts)
const STAND_X := 10.5                    ## the stand's half length
const STAND_FRONT := -14.3
const ROW_D := 0.85
const ROW_RISE := 0.42
const ROW0_Y := 0.45
const ROWS := 4
const SEAT_W := 0.55
const SEATS_PER_ROW := 34
const SEAT_H := 0.42                     ## the seat pan above its row's tread
const ROOF_Y := Vector2(5.45, 5.0)       ## the stand's roof: front and back height
const TERR_FRONT := -18.2                ## the west terrace: its front (x), rows rising toward -X
const TERR_ROW_D := 0.9
const TERR_RISE := 0.32
const TERR_ROW0_Y := 0.3
const TERR_ROWS := 3
const TERR_Z := 6.5
const DUGOUT_X := 5.0
const DUGOUT_Z := Vector2(-13.45, -12.05)
const DUGOUT_W := 3.6
const CLUB := Rect2(18.4, -19.1, 10.0, 7.0)   ## the clubhouse's footprint (x, z, width, depth)
const CLUB_FLOOR := 0.2
const CLUB_WALL := 3.2
const DECK_Z := -9.3                     ## the deck runs from the clubhouse's front to here
const KIOSK_X := Vector2(18.9, 21.5)
const DOOR_X := 23.9
const BOARD_X := Vector2(25.4, 27.2)
const WARMUP := Rect2(17.4, -5.5, 6.1, 15.0)
const GATE_PATH_X := Vector2(26.2, 28.2)
const FENCE := Rect2(-24.0, -21.5, 55.0, 38.0)
const GATE_X := Vector2(26.0, 28.4)
const ISLAND := Rect2(-35.0, -33.5, 77.0, 61.0)
const DECK_LINE_Z := -11.55              ## where people walk on the deck (along the clubhouse's front)
const NEAR_LINE_Z := 12.6                ## where people walk behind the near rail (to the standing room)
const STANDING := Rect2(-16.0, 13.3, 32.0, 3.2)   ## the standing room on the near side: people with no seat (x, z, w, d)
const TABLES_X := [20.3, 22.9]           ## the deck's picnic tables
const TABLE_Z := -10.2
const TERRACE := Rect2(18.7, -9.25, 7.4, 3.15)   ## the paved terrace in front of the deck (x, z, width, depth)
## The floodlights as the app draws them in the evening (their meta evening_live; the bounce in the bake is that of their
## evening_energy, 9): with the moonlight they give the pitch's middle about the day's light, so the grass keeps its green
## and its stripes (test_club_evening). At 9 it got more than twice the day's, and the grass was pale.
const FLOOD_LIVE := 3.2
## The warm pools of lamp light on the grass in the evening (the layout's lights of type pool; at most 8): name, the
## lamp's foot (x, z), its reach (m) and its strength.
const POOLS := [["lantern_1", Vector2(26.35, -5.0), 7.0, 0.6], ["lantern_2", Vector2(26.35, 4.0), 7.0, 0.6],
	["lantern_3", Vector2(26.35, 13.0), 7.0, 0.6], ["terrace_west", Vector2(19.4, -7.4), 5.5, 0.55],
	["terrace_east", Vector2(24.7, -7.0), 5.5, 0.5], ["deck", Vector2(23.4, -10.6), 5.0, 0.4],
	["bikes", Vector2(29.2, -8.6), 4.0, 0.35]]
## The club's warm lamps that light the people and the terrace in the evening (the layout's lights of type spot; the
## app adds them): id, where the light comes from, where it points, reach (m), cone (degrees), strength, the fall
## with distance, the fall toward the cone's edge, and the render layers it lights (1 when none). The gate path's north
## lantern lights the bunting and the A-board by the deck; one over the green parasol; a key from high over the
## warm-up side lights the deck tables, the hatch and the red parasol; the middle lantern points down over both
## benches. With the four floodlights, a mesh is in reach of eight spots at most (a mesh takes eight on phones and the
## web), so four on layer 1 at most. The night spots light only the small parts on their own layers (NIGHT): on
## NIGHT_LAYER the flags from the south-west, a cone wide enough for the poles' feet too (on layer 1 the gate path's
## middle lantern lit them), the bunting's south half from its two lanterns and the warm-up's kit from the south-east;
## on FRONT_LAYER the clubhouse's front from the terrace; on HUT_LAYER the tea hut's side. None is baked (the app adds
## them), so they leave the light bake's key alone.
const SPOTS := [["lantern_north", Vector3(26.35, 3.7, -5.0), Vector3(26.1, 0.0, -3.8), 8.0, 78.0, 6.0, 1.0, 3.0],
	["terrace_lamp_east", Vector3(24.55, 3.2, -7.75), Vector3(24.35, 0.0, -7.8), 7.0, 65.0, 4.4, 1.0, 1.0],
	["club_key", Vector3(19.0, 4.8, -3.8), Vector3(21.0, 0.6, -9.0), 11.0, 50.0, 9.0, 1.0, 1.0],
	["lantern_light", Vector3(26.35, 3.7, 4.0), Vector3(26.35, 0.0, 4.0), 9.0, 65.0, 5.0, 1.0, 1.0],
	["night_flags", Vector3(26.6, 6.0, 7.0), Vector3(30.2, 3.6, 0.5), 16.0, 44.0, 2.6, 1.0, 0.5, [5]],
	["night_bunting_north", Vector3(26.55, 3.4, 4.15), Vector3(25.85, 2.6, 5.5), 5.5, 65.0, 3.3, 1.0, 0.5, [5]],
	["night_bunting_south", Vector3(26.9, 3.9, 12.7), Vector3(25.85, 2.6, 10.0), 5.5, 60.0, 2.3, 1.0, 0.5, [5]],
	["night_drills", Vector3(24.5, 4.5, 12.5), Vector3(21.5, 0.6, 8.3), 9.0, 40.0, 2.3, 1.0, 1.0, [5]],
	["night_front", Vector3(23.4, 4.5, -6.6), Vector3(22.4, 1.2, -11.2), 10.3, 60.0, 7.1, 1.0, 0.4, [6]],
	["night_hatch", Vector3(21.9, 3.0, -7.0), Vector3(19.9, 1.3, -8.6), 6.0, 55.0, 4.5, 1.0, 0.6, [7]]]
## The terrace's café tables: [middle, the parasol's two cloths, the chairs' turns round the table (radians)].
const CAFE := [[Vector3(21.75, 0.04, -7.55), "awning_red", "awning_white", [0.45, 2.55, 4.35]],
	[Vector3(24.35, 0.04, -8.05), "canvas_green", "awning_white", [0.2, 1.9, 3.6]]]
const STRING_POSTS_Z := -6.22            ## the terrace's string lights: posts along its south edge
## The clubhouse's places: [position, facing, pose]: at the picnic tables' benches, at the kiosk, the door and the
## notice board.
const CLUB_SPOTS := [
	[Vector3(19.8, 0.2, -9.52), PI, "sit"], [Vector3(20.8, 0.2, -10.88), 0.0, "sit"],
	[Vector3(22.4, 0.2, -9.52), PI, "sit"], [Vector3(23.4, 0.2, -10.88), 0.0, "sit"],
	[Vector3(19.6, 0.2, -11.4), -0.5, "stand"], [Vector3(21.1, 0.2, -11.35), 0.4, "stand"],
	[Vector3(24.6, 0.2, -9.9), -1.2, "stand"], [Vector3(25.9, 0.2, -11.2), 0.6, "stand"],
	[Vector3(26.9, 0.2, -11.0), -0.4, "stand"], [Vector3(27.6, 0.2, -10.0), -0.9, "stand"],
]
const MASTS := [Vector2(-17.6, -15.2), Vector2(17.6, -15.2), Vector2(-17.6, 13.4), Vector2(17.6, 13.4)]
const MAST_H := 14.0
## The land round the ground: how far it reaches (x, z, width, depth), how far from the middle it stays level before
## the hills rise, and the street north of the ground (its south and north kerbs).
const LAND := Rect2(-700.0, -800.0, 1400.0, 1300.0)
const LAND_FLAT := 150.0
## The pitch turf's CC0 grass (ambientCG's Grass 005, made by tools/make_turf.gd): the grass round the pitch uses its
## 1K pictures too, so the two match.
const TURF_GRASS := "res://packs/soccer/assets/textures/grass005/grass005"
const STREET_Z := Vector2(-47.0, -53.0)

## Lightmap texel size per part (metres), for the parts the bake lights; the others are lit by the bake's probes.
const TEXEL := {"Ground": 0.5, "Pitch": 0.25, "Stand": 0.12, "Terrace": 0.15, "Dugouts": 0.1, "Clubhouse": 0.12,
	"Floodlights": 0.2}
const DYNAMIC := ["Goals", "Rails", "Fence", "Trees", "Props", "Details", "Boards", "Leaves", "Clubside", "Flags",
	"WarmUp", "ClubFront", "TeaHut"]
const UNLIT_GI := ["Nets"]   ## see-through: no GI, no shadows
## Lit live and cast no shadow: the floodlights' heads (from 14 m up, a head's shadow was a dark patch on the pitch;
## the masts' thin shadows stay)
const NO_SHADOW := ["LampHeads"]
## Far away, outside the bake: the sky lights them (no GI). The land casts no shadow (it is past the sun's shadows).
const FAR := ["Land", "Town"]
## Kept out of the lamps' light (render layer LAMP_FREE_LAYER, which the lamps' cull mask leaves out): a lamp's light
## is worked out for every pixel of every mesh in its range, and these are big (the land, the town, all the leaves,
## drawn in many layers) and lie outside the lamps' beams or at their edges.
const LAMP_FREE := ["Land", "Town", "Leaves"]
const LAMP_FREE_LAYER := 2
## Lit by the floodlights but not by the club's warm lamps (the app's spots, the layout's lights of type spot, which
## light render layer 1 only: the people, the terrace, the props and the small details): the big parts that reach
## across the whole ground and stand away from those lamps, so each lamp would cost a light more on every pixel of
## them for nothing.
const WARM_FREE := ["Goals", "Rails", "Fence", "Trees", "Boards", "Nets", "LampHeads"]
const WARM_FREE_LAYER := 4
## The club's small things that the warm lamps' light, falling from the lanterns' heads and over the terrace, does not
## reach well at night: the flags above the lanterns, the bunting's south half and the warm-up's poles and hurdles, the
## clubhouse's white frames, crest and gutter, and the tea hut's walls. Parts of their own, split off the part that
## held them (part -> [that part, its render layers]), on render layers that only the night spots light (the layout's
## spots with layers, SPOTS), so no other mesh, and no person, takes one more spot. A part split off keeps the bounds
## of the part it came from, and so does that part (custom_aabb): they are culled as before, and take the light
## bake's indirect light as before (a mesh with no lightmap takes it at the middle of its bounds), so by day nothing
## changes. With those bounds every lamp on a part's layers reaches it, and a mesh takes eight spots at most on phones
## and the web, the four floodlights among them: so four night spots at most on a layer that no warm lamp lights. The
## flags and the warm-up's kit (out of Props) take the four spots of NIGHT_LAYER; the clubhouse's front (out of
## Details, all but its west downpipe, which the club's key lamp lights better) the spot of FRONT_LAYER; the tea hut
## (out of Clubside) keeps the three warm lamps over the terrace (layer 1; the gate path's middle lantern is out of
## reach of Clubside's bounds) and takes the spot of HUT_LAYER.
const NIGHT_LAYER := 16   ## render layer 5
const FRONT_LAYER := 32   ## render layer 6
const HUT_LAYER := 64     ## render layer 7
const NIGHT := {"Flags": ["Props", NIGHT_LAYER], "WarmUp": ["Props", NIGHT_LAYER], "ClubFront": ["Details", FRONT_LAYER],
	"TeaHut": ["Clubside", 1 | HUT_LAYER]}

var mats: Dictionary = {}
var _need_import := false
var _detail := Kit.new()   ## small parts the other parts add (trusses, frames, handrails, the tunnel): one dynamic part
var _leaves := Kit.new()   ## the leaf cards of the trees, bushes and hedges round the ground
var _flags := Kit.new()    ## the club's three flags by the gate path (part Flags)
var _warmup := Kit.new()   ## the warm-up's slalom poles and hurdles and the bunting's south half (part WarmUp)
var _front := Kit.new()    ## the clubhouse's front: the frames, the crest, the gutter, the deck's poles (part ClubFront)
var _hut := Kit.new()      ## the tea hut (part TeaHut)
var _fields := FastNoiseLite.new()   ## the land's colour: meadow patches, fields
var _hills := FastNoiseLite.new()    ## the hills' heights


func _init() -> void:
	if "--layout-only" in OS.get_cmdline_user_args():
		var only := _layout()
		_write_json(OUT.path_join("layout.json"), only)
		_write_json(OUT.path_join("navigation.json"), _navigation())
		print("build_stadium: layout.json and navigation.json: %d seats" % (only["seats"] as Array).size())
		quit(0)
		return
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(OUT.path_join("parts")))
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(OUT.path_join("materials")))
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(OUT.path_join("textures")))
	_textures()
	if _need_import:
		print("build_stadium: drew its textures; run `Godot --headless --path client --import`, then this again")
		quit(3)
		return
	# the leaf cards take the soccer atlas's cells (Scenery.SPRAYS, GOLD_SPRAYS): another atlas would show them cut
	var atlas := Scenery.atlas_error(_tex("leaves"), Scenery.ATLAS_SIZE)
	if not atlas.is_empty():
		printerr("build_stadium: %s: delete it, run this again (it draws it), then --import, then this again" % atlas)
		quit(1)
		return
	_materials()
	_fields.seed = 5150
	_fields.frequency = 0.012
	_fields.fractal_octaves = 3
	_hills.seed = 811
	_hills.frequency = 0.004
	_hills.fractal_octaves = 3
	var root := Node3D.new()
	root.name = "Floor_ground"
	var parts := {"Ground": _ground(), "Pitch": _pitch(), "Goals": _goals(), "Rails": _rails(), "Stand": _stand(),
		"Terrace": _terrace(), "Dugouts": _dugouts(), "Clubhouse": _clubhouse(), "Floodlights": _floodlights(),
		"LampHeads": _lamp_heads(), "Fence": _fence(), "Trees": _trees(), "Props": _props(), "Nets": _nets(),
		"Boards": _boards(), "Land": _land(), "Town": _town(), "Clubside": _clubside()}
	parts["Details"] = _detail
	parts["Leaves"] = _leaves
	parts["Flags"] = _flags
	parts["WarmUp"] = _warmup
	parts["ClubFront"] = _front
	parts["TeaHut"] = _hut
	var tris := 0
	for pname: String in parts:
		var kit: Kit = parts[pname]
		var mesh := kit.mesh(mats)
		if mesh == null:
			continue
		if TEXEL.has(pname):
			var err := mesh.lightmap_unwrap(Transform3D.IDENTITY, float(TEXEL[pname]))
			if err != OK:
				push_error("build_stadium: lightmap unwrap of %s failed: %s" % [pname, error_string(err)])
		var path := OUT.path_join("parts/%s.res" % pname.to_snake_case())
		mesh.resource_name = pname
		ResourceSaver.save(mesh, path, ResourceSaver.FLAG_COMPRESS)
		mesh = load(path) as ArrayMesh
		var mi := MeshInstance3D.new()
		mi.name = pname
		mi.mesh = mesh
		if TEXEL.has(pname):
			mi.gi_mode = GeometryInstance3D.GI_MODE_STATIC
		elif pname in UNLIT_GI:
			mi.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		elif pname in FAR:
			mi.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
			if pname == "Land":
				mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		else:
			mi.gi_mode = GeometryInstance3D.GI_MODE_DYNAMIC
		if pname in NO_SHADOW:
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		if pname in LAMP_FREE:
			mi.layers = LAMP_FREE_LAYER
		elif pname in WARM_FREE:
			mi.layers = WARM_FREE_LAYER
		elif NIGHT.has(pname):
			mi.layers = NIGHT[pname][1]
		root.add_child(mi)
		mi.owner = root
		for s in mesh.get_surface_count():
			tris += (mesh.surface_get_array_index_len(s) if mesh.surface_get_array_index_len(s) > 0 else mesh.surface_get_array_len(s)) / 3
	_keep_bounds(root)
	var lamps := _lamps(root)
	var scene := OUT.path_join("ground.tscn")
	var changed := _lightmap(root, scene)
	var uid := ResourceLoader.get_resource_uid(scene) if ResourceLoader.exists(scene) else ResourceUID.INVALID_ID
	var ps := PackedScene.new()
	var err2 := ps.pack(root)
	if err2 == OK:
		err2 = ResourceSaver.save(ps, scene)
	if err2 == OK and uid != ResourceUID.INVALID_ID:
		ResourceSaver.set_uid(scene, uid)   # the same scene: its uid stays
	root.free()
	if changed.is_empty():
		print("build_stadium: the bake's key is the one stored with it: the light bake is kept")
	else:
		print("build_stadium: bake the light again (changed: %s)" % ", ".join(changed))
	var layout := _layout()
	_write_json(OUT.path_join("layout.json"), layout)
	_write_json(OUT.path_join("navigation.json"), _navigation())
	print("build_stadium: ground.tscn (%s): %d parts, %d triangles, %d lamps, %d seats" % [error_string(err2),
		parts.size(), tris, lamps, (layout["seats"] as Array).size()])
	quit(0 if err2 == OK else 1)


# --- textures and materials ---------------------------------------------------------------------------------------

## The textures the ground draws itself (tools/stadium_art.gd), each written once (delete one to draw it again; an
## --import makes them usable): the grass's grain (the CC0 grass's brightness only, so the materials give it the
## pitch's greens and the land's colours), the leaves' atlas and the hedge (from a CC0 tree's leaves, fetched under
## sources/images: only these two need them), the paint's grain (a CC0 metal plate's), worn plastic, the goal nets'
## and the fence's mesh, the LED boards and the scoreboard's dots, the club's crest and the clubhouse's lit rooms.
func _textures() -> void:
	var grain := _tex("grass_grain")
	if not FileAccess.file_exists(grain):
		var src := Image.load_from_file(ProjectSettings.globalize_path(
			PACK.path_join("assets/textures/leafy_grass/leafy_grass_diff_1k.jpg")))
		if src != null and not src.is_empty():
			src.convert(Image.FORMAT_RGB8)
			src.resize(512, 512, Image.INTERPOLATE_LANCZOS)
			var mean := 0.0
			for y in 512:
				for x in 512:
					mean += src.get_pixel(x, y).get_luminance()
			mean /= 512.0 * 512.0
			var out := Image.create(512, 512, false, Image.FORMAT_RGB8)
			for y in 512:
				for x in 512:
					var v := clampf(0.86 + (src.get_pixel(x, y).get_luminance() - mean) * 0.75, 0.0, 1.0)
					out.set_pixel(x, y, Color(v, v, v))
			out.save_png(ProjectSettings.globalize_path(grain))
	var cuts: Array = []
	var leaves := func() -> Array:
		if cuts.is_empty():
			var src := ProjectSettings.globalize_path(PACK.path_join("sources/images/island_tree_01_leaves/island_tree_01_leaves_"))
			cuts.append_array(Art.cut_leaves(Image.load_from_file(src + "diff_2k.jpg"), Image.load_from_file(src + "alpha_2k.png")))
		return cuts
	var plastic: Array[Image] = []
	var plastic_map := func(i: int) -> Image:
		if plastic.is_empty():
			plastic.append_array(Art.plastic())
		return plastic[i]
	var draw := {
		"leaves": func() -> Image: return Art.leaves_atlas(leaves.call()),
		"hedge": func() -> Image: return Art.hedge_tile(leaves.call()),
		"hedge_normal": func() -> Image: return Art.normal_map(Image.load_from_file(ProjectSettings.globalize_path(_tex("hedge"))), 3.0),
		"rough_grain": func() -> Image: return Art.grain(Image.load_from_file(ProjectSettings.globalize_path(TURF_GRASS
			+ "_albedo_1k.jpg")), 0.78, 1.8),
		"paint": func() -> Image: return Art.grain(Image.load_from_file(ProjectSettings.globalize_path(
			PACK.path_join("assets/textures/blue_metal_plate/blue_metal_plate_diff_1k.jpg"))), 0.86, 1.2),
		"plastic_albedo": func() -> Image: return plastic_map.call(0),
		"plastic_orm": func() -> Image: return plastic_map.call(1),
		"plastic_normal": func() -> Image: return plastic_map.call(2),
		"net": func() -> Image: return Art.net(256),
		"chainlink": func() -> Image: return Art.chainlink(256),
		"led_boards": func() -> Image: return Art.led_boards(),
		"led_face": func() -> Image: return Art.led_face(),
		"led_mask": func() -> Image: return Art.led_mask(),
		"crest": func() -> Image: return Art.crest(),
		"room": func() -> Image: return Art.room(),
	}
	for key: String in draw:
		if not FileAccess.file_exists(_tex(key)):
			((draw[key] as Callable).call() as Image).save_png(ProjectSettings.globalize_path(_tex(key)))
	for key: String in ["grass_grain"] + draw.keys():
		var t := _tex(key)
		if not FileAccess.file_exists(ProjectSettings.globalize_path(t) + ".import") or not ResourceLoader.exists(t):
			_need_import = true
		else:
			_fix_import(t, key.ends_with("_normal"))


static func _tex(key: String) -> String:
	return OUT.path_join("textures/%s.png" % key)


## Texture import settings as tools/make_materials.gd sets them (VRAM compressed, mipmaps).
func _fix_import(path: String, normal := false) -> void:
	var imp := ProjectSettings.globalize_path(path) + ".import"
	var cfg := ConfigFile.new()
	if cfg.load(imp) != OK:
		return
	var before := cfg.encode_to_text()
	cfg.set_value("params", "compress/mode", 2)
	cfg.set_value("params", "mipmaps/generate", true)
	cfg.set_value("params", "detect_3d/compress_to", 0)
	if normal:
		cfg.set_value("params", "compress/normal_map", 1)
	if cfg.encode_to_text() != before:
		cfg.save(imp)
		_need_import = true


## The ground's materials, saved under stadium/materials so every part shares them. A textured material starts from
## the pack's CC0 material (tools/make_materials.gd) and gets the ground's colour and tile size; without it (sources
## not fetched) the same colour plain.
func _materials() -> void:
	var grain := load(OUT.path_join("textures/grass_grain.png")) as Texture2D
	# the pitch: the app draws its turf over these faces in every build (client/app/soccer/turf, found by these names),
	# so they keep only what the bake reads: the turf's green, for its bounce light, on the grass's grain. A normal or
	# ORM map here would load and never draw.
	for g: Array in [["grass_a", Color(0.19, 0.5, 0.13)], ["grass_b", Color(0.15, 0.43, 0.105)]]:
		var pitch := StandardMaterial3D.new()
		pitch.albedo_texture = grain
		pitch.albedo_color = g[1]
		pitch.uv1_scale = Vector3.ONE / 2.5
		pitch.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
		mats[g[0]] = pitch
	# the grass round the pitch and the land beyond: the pitch turf's grass (its blades' grain and normal), its colour
	# per vertex (patches, fields)
	var rough := StandardMaterial3D.new()
	rough.albedo_texture = load(_tex("rough_grain")) as Texture2D
	rough.normal_enabled = true
	rough.normal_texture = load(TURF_GRASS + "_normal_1k.jpg") as Texture2D
	rough.roughness = 0.9
	rough.uv1_scale = Vector3.ONE / 2.2
	rough.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	mats["grass_rough"] = _vertex_tint(rough)
	# the pack's CC0 materials at their real size (metres a tile)
	_textured("concrete", "concrete_layers_02", Color(0.97, 0.96, 0.94), 2.0)
	_textured("path", "concrete_floor_worn_001", Color(0.96, 0.95, 0.93), 3.0)
	_textured("paving", "large_square_pattern_01", Color(1, 1, 1), 3.0)
	_textured("sill", "concrete_layers_02", Color(0.93, 0.91, 0.87), 1.0)
	_textured("brick", "red_brick_03", Color(1, 1, 1), 1.0)
	_textured("wood", "brown_planks_05", Color(1, 1, 1), 1.0)
	_textured("wood_dark", "brown_planks_05", Color(0.62, 0.5, 0.42), 1.0)
	_textured("roof", "corrugated_iron", Color(0.56, 0.74, 0.62), 1.12)
	_textured("roof_slate", "roof_slates_03", Color(0.92, 0.94, 0.98), 3.0)
	_plain("line", Color(0.94, 0.95, 0.93), 0.8)
	_textured("wall_white", "painted_plaster_wall", Color(0.98, 0.97, 0.94), 2.0)
	_textured("under_roof", "factory_wall", Color(0.9, 0.91, 0.9), 3.0)
	_textured("soil", "forest_ground_04", Color(1, 1, 1), 3.15)
	_textured("asphalt", "asphalt_02", Color(1, 1, 1), 3.0)
	_textured("bark", "bark_brown_02", Color(1, 1, 1), 1.0)
	_vertex_tint(_textured("house_render", "painted_plaster_wall", Color(1, 1, 1), 2.0))
	_vertex_tint(_textured("house_roof", "roof_slates_03", Color(1, 1, 1), 3.0))
	# painted steel: the CC0 plate's scratches, dents and roughness under the ground's paints
	var paint := load(_tex("paint")) as Texture2D
	for pc: Array in [["steel", Color(0.13, 0.25, 0.19)], ["white_metal", Color(0.95, 0.95, 0.94)],
			["grey_metal", Color(0.55, 0.57, 0.6)], ["iron", Color(0.13, 0.14, 0.14)], ["board_back", Color(0.2, 0.21, 0.23)],
			["sign_green", Color(0.08, 0.25, 0.16)], ["door", Color(0.1, 0.3, 0.2)], ["bin_green", Color(0.1, 0.3, 0.18)],
			["frame_white", Color(0.96, 0.96, 0.95)], ["house_door", Color(0.22, 0.24, 0.32)], ["cork", Color(0.74, 0.56, 0.36)]]:
		_textured(String(pc[0]), "blue_metal_plate", pc[1], 2.5, paint)
	# moulded plastic (a little worn), and fabric (the same grain, duller)
	_plastic("seat_blue", Color(0.13, 0.36, 0.74))
	_plastic("seat_white", Color(0.93, 0.94, 0.95))
	_plastic("seat_red", Color(0.8, 0.2, 0.2))
	_plastic("cone", Color(0.98, 0.45, 0.1))
	_plastic("ball", Color(0.95, 0.95, 0.95))
	_plastic("shirt_red", Color(0.84, 0.22, 0.2), 0.85)
	_plastic("shirt_blue", Color(0.2, 0.42, 0.86), 0.85)
	_plastic("awning_red", Color(0.82, 0.2, 0.2), 0.8)
	_plastic("awning_white", Color(0.95, 0.95, 0.93), 0.8)
	_plastic("canvas_green", Color(0.13, 0.38, 0.27), 0.82)
	_plastic("rubber", Color(0.07, 0.07, 0.07), 0.9)
	# the cars' paint (each car's colour per vertex) and the car park's white lines
	_vertex_tint(_plain("car_paint", Color(1, 1, 1), 0.28, 0.35))
	_plain("road_paint", Color(0.9, 0.9, 0.86), 0.75)
	_vertex_tint(_plastic("fabric", Color(1, 1, 1), 0.85))
	_plastic("flag", Color(0.98, 0.82, 0.12), 0.8).cull_mode = BaseMaterial3D.CULL_DISABLED
	_plain("note_yellow", Color(0.98, 0.87, 0.36), 0.9)
	_plain("note_pink", Color(0.96, 0.6, 0.72), 0.9)
	_plain("note_blue", Color(0.56, 0.78, 0.96), 0.9)
	_plain("note_white", Color(0.97, 0.97, 0.95), 0.9)
	# leaves: cards of leaf sprays (cut out by their alpha), and the hedge's leaves for the crowns' cores and hedges
	var cards := StandardMaterial3D.new()
	cards.albedo_texture = load(_tex("leaves")) as Texture2D
	cards.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
	cards.alpha_scissor_threshold = 0.4
	cards.alpha_antialiasing_mode = BaseMaterial3D.ALPHA_ANTIALIASING_ALPHA_TO_COVERAGE
	cards.roughness = 0.8
	cards.metallic_specular = 0.3
	cards.backlight_enabled = true
	cards.backlight = Color(0.26, 0.32, 0.1)
	cards.albedo_color = Color(1.08, 1.08, 1.05)   # a little lighter than the atlas: the crowns in the sun
	cards.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	mats["leaf_cards"] = _vertex_tint(cards)
	var core := StandardMaterial3D.new()
	core.albedo_texture = load(_tex("hedge")) as Texture2D
	core.roughness = 0.85
	core.metallic_specular = 0.3
	core.uv1_scale = Vector3.ONE / 1.2
	core.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	mats["leaf_core"] = _vertex_tint(core)
	var hedge := core.duplicate() as StandardMaterial3D
	hedge.normal_enabled = true
	hedge.normal_texture = load(_tex("hedge_normal")) as Texture2D
	mats["hedge"] = hedge
	# glass: a lit room behind the clubhouse's windows (dim by day, glowing in the evening); lamps and bulbs
	var room := StandardMaterial3D.new()
	room.albedo_texture = load(_tex("room")) as Texture2D
	room.albedo_color = Color(0.3, 0.3, 0.32)
	room.roughness = 0.05
	room.metallic_specular = 0.9
	room.emission_texture = room.albedo_texture
	_glow(room, Color(1.0, 0.92, 0.8), 0.05, 44.0)
	mats["window_room"] = room
	var lamp := _plain("lamp", Color(0.92, 0.92, 0.88), 0.4)
	_glow(lamp, Color(1.0, 0.96, 0.86), 0.25, 24.0)    # the floodlights' lamps
	_glow(_plain("path_lamp", Color(0.95, 0.93, 0.86), 0.3), Color(1.0, 0.82, 0.58), 0.1, 30.0)
	_glow(_plain("bulb", Color(0.95, 0.93, 0.86), 0.3), Color(1.0, 0.78, 0.5), 0.12, 30.0)
	var dark_glass := _plain("house_window", Color(0.09, 0.11, 0.14), 0.06)
	dark_glass.metallic_specular = 0.9
	var lit_glass := _plain("house_window_lit", Color(0.1, 0.1, 0.12), 0.06)
	_glow(lit_glass, Color(1.0, 0.8, 0.52), 0.04, 30.0)
	# LEDs: the boards round the pitch and the scoreboard's face glow by day too; the scoreboard's words show
	# through a mask of dots
	var boards := _plain("led_boards", Color(0.02, 0.02, 0.025), 0.3)
	boards.emission_texture = load(_tex("led_boards")) as Texture2D
	boards.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	_glow(boards, Color(1, 1, 1), 1.3, 0.12)
	_matte(boards)
	var face := _plain("led_face", Color(0.02, 0.022, 0.025), 0.35)
	face.emission_texture = load(_tex("led_face")) as Texture2D
	face.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	_glow(face, Color(1, 1, 1), 0.6, 0.6)
	_matte(face)
	var mask := StandardMaterial3D.new()
	mask.albedo_texture = load(_tex("led_mask")) as Texture2D
	mask.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mask.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mask.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	mats["led_mask"] = mask
	var crest := StandardMaterial3D.new()
	crest.albedo_texture = load(_tex("crest")) as Texture2D
	crest.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
	crest.alpha_scissor_threshold = 0.5
	crest.roughness = 0.45
	crest.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	mats["crest"] = crest
	var perspex := StandardMaterial3D.new()
	perspex.albedo_color = Color(0.82, 0.88, 0.94, 0.24)
	perspex.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	perspex.roughness = 0.05
	perspex.metallic_specular = 0.8
	perspex.cull_mode = BaseMaterial3D.CULL_DISABLED
	mats["perspex"] = perspex
	_see_through("net", _tex("net"), Color(0.97, 0.97, 0.97), 0.24)
	_see_through("chainlink", _tex("chainlink"), Color(0.3, 0.42, 0.35), 0.11)
	for key: String in mats.keys():
		var path := OUT.path_join("materials/%s.tres" % key)
		(mats[key] as Material).resource_name = key
		if mats[key] is BaseMaterial3D:
			_filter_as_textured(mats[key] as BaseMaterial3D)
		ResourceSaver.save(mats[key], path)
		mats[key] = load(path)


func _textured(key: String, slug: String, tint: Color, tile_m: float, albedo: Texture2D = null) -> BaseMaterial3D:
	var base_path := PACK.path_join("materials/%s.tres" % slug)
	var m: BaseMaterial3D
	if ResourceLoader.exists(base_path):
		m = (load(base_path) as BaseMaterial3D).duplicate() as BaseMaterial3D
		if albedo != null:
			m.albedo_texture = albedo
	else:
		m = StandardMaterial3D.new()
	m.albedo_color = tint
	m.uv1_scale = Vector3.ONE / tile_m
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	mats[key] = m
	return m


## Moulded plastic (the drawn plastic's grain, roughness and wear) in `colour`; with `rough`, fabric or rubber: the
## same grain, evenly dull.
func _plastic(key: String, colour: Color, rough := -1.0) -> BaseMaterial3D:
	var m: BaseMaterial3D
	if rough < 0.0:
		var o := ORMMaterial3D.new()
		o.orm_texture = load(_tex("plastic_orm")) as Texture2D
		m = o
	else:
		m = StandardMaterial3D.new()
		m.roughness = rough
	m.albedo_texture = load(_tex("plastic_albedo")) as Texture2D
	m.albedo_color = colour
	m.normal_enabled = true
	m.normal_texture = load(_tex("plastic_normal")) as Texture2D
	m.normal_scale = 0.6
	m.uv1_scale = Vector3.ONE / 0.6
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	mats[key] = m
	return m


## No reflections (an LED face is matte black between its dots: the sky's reflection would grey it).
static func _matte(m: BaseMaterial3D) -> void:
	m.roughness = 1.0
	m.metallic_specular = 0.0
	m.specular_mode = BaseMaterial3D.SPECULAR_DISABLED


## The material multiplies its colour by the faces' vertex colours (sRGB, as the place kit's colours are).
static func _vertex_tint(m: BaseMaterial3D) -> BaseMaterial3D:
	m.vertex_color_use_as_albedo = true
	m.vertex_color_is_srgb = true
	return m


## A material with no picture and no glow takes the pictures' filter (anisotropic): with nothing to filter, it changes
## nothing on screen, and the material shares its shader with the textured ones of the same settings (the plain
## colours with the pitch's grass, the cars' paint with the leaves' cores, the perspex with the nets). A shader fewer is
## fewer pipelines to build as the ground loads (phones build each before they draw it). The glowing ones have no
## textured twin to share with, so they keep the default.
static func _filter_as_textured(m: BaseMaterial3D) -> void:
	if m.emission_enabled:
		return
	for p: Dictionary in m.get_property_list():
		if int(p["type"]) == TYPE_OBJECT and m.get(String(p["name"])) is Texture:
			return
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC


func _plain(key: String, colour: Color, roughness: float, metallic := 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = colour
	m.roughness = roughness
	m.metallic = metallic
	mats[key] = m
	return m


## Glows a little by day and `gain` times more in the evening (EveningCycle reads the metadata). A material with an
## emission texture (set it first) glows its picture times `colour`.
func _glow(m: BaseMaterial3D, colour: Color, energy: float, gain: float) -> void:
	m.emission_enabled = true
	m.emission = colour
	if m.emission_texture != null:
		m.emission_operator = BaseMaterial3D.EMISSION_OP_MULTIPLY   # the picture glows, not white added to it
	m.emission_energy_multiplier = energy
	m.set_meta("base_energy", energy)
	m.set_meta("evening_gain", gain)


func _see_through(key: String, tex_path: String, colour: Color, tile_m: float) -> void:
	var m := StandardMaterial3D.new()
	m.albedo_texture = load(tex_path) as Texture2D
	m.albedo_color = colour
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.roughness = 0.8
	m.uv1_scale = Vector3.ONE / tile_m
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	mats[key] = m


# --- the parts ----------------------------------------------------------------------------------------------------

## The grass round the pitch (the pitch is its own part) in squares, so its colour varies in patches as the land's
## does beyond it (stadium_scenery.gd), and the paths: worn concrete walkways, paving to the deck and the gate, the
## lane from the gate to the road.
func _ground() -> Kit:
	var k := Kit.new()
	var gx := PITCH.x / 2.0 + RUN_OFF
	var gz := PITCH.y / 2.0 + RUN_OFF
	var x0 := ISLAND.position.x
	var z0 := ISLAND.position.y
	var x1 := ISLAND.end.x
	var z1 := ISLAND.end.y
	var level := func(_x: float, _z: float) -> float: return 0.0
	var tint := func(x: float, z: float) -> Color: return Scenery.land_tint(_fields, x, z, LAND_FLAT)
	k.terrain(x0, z0, x1, -gz, 1.5, level, tint, "grass_rough")
	k.terrain(x0, gz, x1, z1, 1.5, level, tint, "grass_rough")
	k.terrain(x0, -gz, -gx, gz, 1.5, level, tint, "grass_rough")
	k.terrain(gx, -gz, x1, gz, 1.5, level, tint, "grass_rough")
	# paths: the walkway along the far side, the west walkway to the terrace, the way to the deck, the gate path
	_path(k, Rect2(TERR_FRONT, WALK_Z.x, CLUB.position.x - TERR_FRONT, WALK_Z.y - WALK_Z.x))
	_path(k, Rect2(TERR_FRONT, WALK_Z.y, 1.2, TERR_Z + 1.0 - WALK_Z.y))
	_path(k, Rect2(CLUB.position.x - 1.2, WALK_Z.y, 1.2, DECK_Z - WALK_Z.y), "paving")
	_path(k, Rect2(GATE_PATH_X.x, DECK_Z, GATE_PATH_X.y - GATE_PATH_X.x, FENCE.end.y - DECK_Z + 2.0), "paving")
	k.box_from(Vector3(GATE_PATH_X.x - 0.5, -0.02, FENCE.end.y + 2.0), Vector3(GATE_PATH_X.y + 0.5, 0.02, z1), "asphalt")
	return k


## A paved strip 2 cm proud of the grass.
func _path(k: Kit, r: Rect2, mat := "path") -> void:
	k.box_from(Vector3(r.position.x, -0.02, r.position.y), Vector3(r.end.x, 0.02, r.end.y), mat)


## The pitch: grass in mowing stripes across its length, and its white lines.
func _pitch() -> Kit:
	var k := Kit.new()
	var gx := PITCH.x / 2.0 + RUN_OFF
	var gz := PITCH.y / 2.0 + RUN_OFF
	var w := gx * 2.0 / STRIPES
	for i in STRIPES:
		var xa := -gx + w * i
		k.rect_xz(xa, -gz, xa + w, gz, 0.0, "grass_a" if i % 2 == 0 else "grass_b")
	var hx := PITCH.x / 2.0
	var hz := PITCH.y / 2.0
	var y := LINE_Y
	# touchlines and goal lines (their outer edges on the pitch's size)
	k.rect_xz(-hx, -hz, hx, -hz + LINE_W, y, "line")
	k.rect_xz(-hx, hz - LINE_W, hx, hz, y, "line")
	k.rect_xz(-hx, -hz + LINE_W, -hx + LINE_W, hz - LINE_W, y, "line")
	k.rect_xz(hx - LINE_W, -hz + LINE_W, hx, hz - LINE_W, y, "line")
	# halfway line, centre circle and spot
	k.rect_xz(-LINE_W / 2.0, -hz + LINE_W, LINE_W / 2.0, hz - LINE_W, y, "line")
	k.ring(Vector3(0, y, 0), CIRCLE_R - LINE_W, CIRCLE_R, 0.0, TAU, "line", 64)
	k.disc(Vector3(0, y, 0), 0.15, "line")
	for side: float in [-1.0, 1.0]:
		var gl := side * hx   # the goal line's outer edge
		var inner := gl - side * LINE_W
		for area: Vector2 in [PEN_AREA, GOAL_AREA]:
			var front := inner - side * area.x
			var hw := area.y / 2.0
			k.rect_xz(minf(inner, front), -hw, maxf(inner, front), -hw + LINE_W, y, "line")
			k.rect_xz(minf(inner, front), hw - LINE_W, maxf(inner, front), hw, y, "line")
			k.rect_xz(minf(front, front + side * LINE_W), -hw, maxf(front, front + side * LINE_W), hw, y, "line")
		k.disc(Vector3(gl - side * PEN_SPOT, y, 0), 0.12, "line")
		# the penalty arc outside the penalty area
		var spot := gl - side * PEN_SPOT
		var edge := PEN_AREA.x - PEN_SPOT   # the area's front from the spot
		var r := 3.0
		var a := acos(clampf(edge / r, -1.0, 1.0))
		if side < 0.0:
			k.ring(Vector3(spot, y, 0), r - LINE_W, r, -a, a, "line", 24)
		else:
			k.ring(Vector3(spot, y, 0), r - LINE_W, r, PI - a, PI + a, "line", 24)
		# corner arcs
		for cz: float in [-1.0, 1.0]:
			var c := Vector3(gl, y, cz * hz)
			var start := 0.0
			if side > 0.0 and cz < 0.0:
				start = PI / 2.0
			elif side > 0.0 and cz > 0.0:
				start = PI
			elif side < 0.0 and cz > 0.0:
				start = 1.5 * PI
			k.ring(c, 0.5 - LINE_W, 0.5, start, start + PI / 2.0, "line", 8)
	return k


## The goals' frames (white posts and bars).
func _goals() -> Kit:
	var k := Kit.new()
	var hx := PITCH.x / 2.0
	var r := 0.06
	for side: float in [-1.0, 1.0]:
		var gl := side * (hx - LINE_W / 2.0)
		var back := side * (hx + GOAL.z)
		var hw := GOAL.x / 2.0 + r
		var top := GOAL.y + r
		for z: float in [-hw, hw]:
			k.cylinder(Vector3(gl, 0, z), Vector3(gl, top, z), r, r, "white_metal", 10, false)
			k.cylinder(Vector3(gl, top, z), Vector3(back, top * 0.75, z), 0.025, 0.025, "white_metal", 6, false)
			k.cylinder(Vector3(back, 0, z), Vector3(back, top * 0.75, z), 0.025, 0.025, "white_metal", 6, false)
			k.cylinder(Vector3(gl, 0.02, z), Vector3(back, 0.02, z), 0.02, 0.02, "white_metal", 6, false)
		k.cylinder(Vector3(gl, top, -hw - r), Vector3(gl, top, hw + r), r, r, "white_metal", 10, true)
		k.cylinder(Vector3(back, top * 0.75, -hw), Vector3(back, top * 0.75, hw), 0.025, 0.025, "white_metal", 6, false)
		k.cylinder(Vector3(back, 0.02, -hw), Vector3(back, 0.02, hw), 0.02, 0.02, "white_metal", 6, false)
	return k


## The goal nets, the fence's mesh, the scoreboard's dot mask and the dugouts' perspex: see-through, not in the bake.
func _nets() -> Kit:
	var k := Kit.new()
	var hx := PITCH.x / 2.0
	for side: float in [-1.0, 1.0]:
		var gl := side * (hx - LINE_W / 2.0)
		var back := side * (hx + GOAL.z)
		var hw := GOAL.x / 2.0 + 0.06
		var top := GOAL.y + 0.06
		var low := top * 0.75
		k.quad(Vector3(back, 0, -hw), Vector3(back, 0, hw), Vector3(back, low, hw), Vector3(back, low, -hw),
			Vector3(side, 0, 0), "net")
		k.quad(Vector3(gl, top, -hw), Vector3(gl, top, hw), Vector3(back, low, hw), Vector3(back, low, -hw),
			Vector3.UP, "net")
		for z: float in [-hw, hw]:
			k.face(PackedVector3Array([Vector3(gl, 0, z), Vector3(gl, top, z), Vector3(back, low, z),
				Vector3(back, 0, z)]), Vector3(0, 0, signf(z)), "net")
	# the fence's mesh panels between its rails
	for seg: Array in _fence_runs():
		var a: Vector3 = seg[0]
		var b: Vector3 = seg[1]
		var n := Vector3(b.z - a.z, 0, a.x - b.x).normalized()
		k.quad(a + Vector3(0, 0.08, 0), b + Vector3(0, 0.08, 0), b + Vector3(0, 1.75, 0), a + Vector3(0, 1.75, 0), n,
			"chainlink")
	# the dots the scoreboard's words show through (in front of them), and the dugouts' perspex shells
	var sb := _scoreboard_sign()
	k.face(_board_quad(sb["centre"], sb["size"], 0.045), Vector3.BACK, "led_mask", _led_uvs(sb["size"]))
	for side: float in [-1.0, 1.0]:
		var cx := side * DUGOUT_X
		var x0 := cx - DUGOUT_W / 2.0
		var x1 := cx + DUGOUT_W / 2.0
		var zb := DUGOUT_Z.x
		var zf := DUGOUT_Z.y - 0.05
		k.quad(Vector3(x0, 2.22, zb), Vector3(x1, 2.22, zb), Vector3(x1, 2.05, zf), Vector3(x0, 2.05, zf),
			Vector3(0, 1, 0.1).normalized(), "perspex")
		for x: float in [x0, x1]:
			k.face(PackedVector3Array([Vector3(x, 0.55, zb), Vector3(x, 2.22, zb), Vector3(x, 2.05, zf), Vector3(x, 0.95, zf)]),
				Vector3(signf(x - cx), 0, 0), "perspex")
	return k


## The pitch-side rail: white posts and a top rail, around the grass.
func _rails() -> Kit:
	var k := Kit.new()
	var pts := [Vector3(-RAIL.x, 0, -RAIL.y), Vector3(RAIL.x, 0, -RAIL.y), Vector3(RAIL.x, 0, RAIL.y),
		Vector3(-RAIL.x, 0, RAIL.y)]
	for i in 4:
		var a: Vector3 = pts[i]
		var b: Vector3 = pts[(i + 1) % 4]
		var n := maxi(1, int(ceil(a.distance_to(b) / 2.5)))
		for j in n:
			var p := a.lerp(b, float(j) / n)
			k.cylinder(p, p + Vector3(0, 0.95, 0), 0.03, 0.03, "white_metal", 6, true)
		k.cylinder(a + Vector3(0, 0.95, 0), b + Vector3(0, 0.95, 0), 0.025, 0.025, "white_metal", 6, false)
		k.cylinder(a + Vector3(0, 0.45, 0), b + Vector3(0, 0.45, 0), 0.02, 0.02, "white_metal", 6, false)
	return k


## The covered stand on the far side: concrete rows with bucket seats, aisles at both ends, a back wall, side walls, a
## roof on steel rafters, and the scoreboard on the roof.
func _stand() -> Kit:
	var k := Kit.new()
	var sx := STAND_X
	var ax := sx - 0.9   # the aisles run up both ends, from ax to sx
	# the rows: each a solid step from the ground to its tread, between the aisles
	for i in ROWS:
		var zf := STAND_FRONT - ROW_D * i
		var zb := zf - ROW_D
		var y := ROW0_Y + ROW_RISE * i
		k.box_from(Vector3(-ax, 0, zb), Vector3(ax, y, zf), "concrete", Kit.PY | Kit.PZ)
	var zback := STAND_FRONT - ROW_D * ROWS
	# the aisles: two half steps a row
	for s: float in [-1.0, 1.0]:
		for j in ROWS * 2:
			var zf := STAND_FRONT - ROW_D * 0.5 * j
			var y := _aisle_y(j)
			k.box_from(Vector3(minf(s * ax, s * sx), 0, zf - ROW_D * 0.5), Vector3(maxf(s * ax, s * sx), y, zf),
				"concrete", Kit.PY | Kit.PZ | (Kit.NX if s > 0.0 else Kit.PX))
	# the back wall and the side walls
	k.box_from(Vector3(-sx - 0.3, 0, zback - 0.3), Vector3(sx + 0.3, ROOF_Y.y, zback), "wall_white")
	for s: float in [-1.0, 1.0]:
		var xa := s * sx
		var xb := s * (sx + 0.3)
		var top := ROW0_Y + ROW_RISE * (ROWS - 1) + 1.1
		k.face(PackedVector3Array([Vector3(xb, 0, STAND_FRONT), Vector3(xb, 0, zback), Vector3(xb, top, zback),
			Vector3(xb, 1.2, STAND_FRONT)]), Vector3(s, 0, 0), "wall_white")
		k.face(PackedVector3Array([Vector3(xa, 0, STAND_FRONT), Vector3(xa, 0, zback), Vector3(xa, top, zback),
			Vector3(xa, 1.2, STAND_FRONT)]), Vector3(-s, 0, 0), "wall_white")
		k.quad(Vector3(xa, 1.2, STAND_FRONT), Vector3(xb, 1.2, STAND_FRONT), Vector3(xb, top, zback),
			Vector3(xa, top, zback), Vector3(0, 1, 0.6).normalized(), "wall_white")
		k.quad(Vector3(xa, 0, STAND_FRONT), Vector3(xb, 0, STAND_FRONT), Vector3(xb, 1.2, STAND_FRONT),
			Vector3(xa, 1.2, STAND_FRONT), Vector3.BACK, "wall_white")
	# the seats: a pan and a back on a short post, in rows; white seats make a band in the middle
	for i in ROWS:
		var zc := STAND_FRONT - ROW_D * i - ROW_D * 0.5
		var y := ROW0_Y + ROW_RISE * i
		for s in SEATS_PER_ROW:
			var x := _seat_x(s)
			var mat := "seat_white" if absi(s - SEATS_PER_ROW / 2) <= 1 or (absi(s - SEATS_PER_ROW / 2) <= 3 and i == 1) else "seat_blue"
			_bucket_seat(k, Vector3(x, y, zc), mat)
	# the roof: corrugated on top, plain below, a white fascia at the front, on rafters from the back wall
	var zf_roof := STAND_FRONT + 0.3
	var zb_roof := zback - 0.3
	var roof := Transform3D.IDENTITY
	var front := Vector3(0, ROOF_Y.x, zf_roof)
	var back := Vector3(0, ROOF_Y.y, zb_roof)
	var mid := (front + back) * 0.5
	var slope := atan2(ROOF_Y.x - ROOF_Y.y, zf_roof - zb_roof)
	roof = Transform3D(Basis(Vector3.RIGHT, slope), mid)
	var rl := front.distance_to(back)
	k.box_basis(roof, Vector3(sx * 2.0 + 1.2, 0.16, rl), "roof", Kit.PY)
	k.box_basis(roof, Vector3(sx * 2.0 + 1.2, 0.16, rl), "under_roof", Kit.NY | Kit.PX | Kit.NX | Kit.NZ)
	k.box(Vector3(0, ROOF_Y.x - 0.12, zf_roof + 0.02), Vector3(sx * 2.0 + 1.24, 0.5, 0.08), "wall_white", 0.0, Kit.ALL)
	# under the roof (the small parts): lattice trusses on posts at the back wall, purlins across them, a gutter
	var nr := 7
	for j in nr:
		var x := lerpf(-sx, sx, float(j) / (nr - 1))
		_detail.beam(Vector3(x, 3.0, zback - 0.15), Vector3(x, ROOF_Y.y - 0.2, zback - 0.15), 0.2, 0.2, "steel")
		Details.truss(_detail, Vector3(x, ROOF_Y.y - 0.2, zb_roof + 0.3), Vector3(x, ROOF_Y.x - 0.2, zf_roof - 0.05), 0.75, "steel", 6)
	for t: float in [0.2, 0.5, 0.8]:
		var py := lerpf(ROOF_Y.y, ROOF_Y.x, t) - 0.17
		var pz := lerpf(zb_roof, zf_roof, t)
		_detail.beam(Vector3(-sx - 0.3, py, pz), Vector3(sx + 0.3, py, pz), 0.08, 0.12, "steel")
	_detail.box(Vector3(0, ROOF_Y.x - 0.42, zf_roof + 0.1), Vector3(sx * 2.0 + 1.2, 0.12, 0.14), "grey_metal", 0.0, Kit.ALL)
	# handrails along the stand's front (open at the aisles) and up both aisles by the side walls
	Details.handrail(_detail, [Vector3(-(sx - 0.9), 1.25, STAND_FRONT + 0.06), Vector3(sx - 0.9, 1.25, STAND_FRONT + 0.06)], 1.25)
	for s: float in [-1.0, 1.0]:
		var xr := s * (sx - 0.08)
		Details.handrail(_detail, [Vector3(xr, 0.95, STAND_FRONT - 0.1), Vector3(xr, _aisle_y(ROWS * 2 - 1) + 0.95, zback + 0.3)],
			0.92, "white_metal", 1.2)
	# the scoreboard on the roof: a dark frame on two legs, its black face toward the pitch (signs: scoreboard)
	var sb := _scoreboard_sign()
	var c: Vector3 = sb["centre"]
	var size: Vector2 = sb["size"]
	k.box(c + Vector3(0, 0, -0.17), Vector3(size.x + 0.4, size.y + 0.4, 0.3), "board_back", 0.0, Kit.ALL)
	k.face(_board_quad(c, size, 0.006), Vector3.BACK, "led_face", _led_uvs(size))
	for s: float in [-1.0, 1.0]:
		k.beam(Vector3(s * size.x * 0.32, ROOF_Y.x - 0.2, c.z - 0.2), Vector3(s * size.x * 0.32, c.y - size.y * 0.5, c.z - 0.2),
			0.16, 0.16, "steel")
	return k


## The height of an aisle's half step j (two a row: the odd ones level with their row).
static func _aisle_y(j: int) -> float:
	var row := func(i: int) -> float: return 0.0 if i < 0 else ROW0_Y + ROW_RISE * i
	return row.call(j / 2) if j % 2 == 1 else (row.call(j / 2 - 1) + row.call(j / 2)) * 0.5


func _seat_x(s: int) -> float:
	return -SEAT_W * (SEATS_PER_ROW - 1) * 0.5 + SEAT_W * s


## A plastic bucket seat whose pan's middle is at `p` + its height (p is the tread under it), facing +Z.
func _bucket_seat(k: Kit, p: Vector3, mat: String, yaw := 0.0) -> void:
	var t := Transform3D(Basis(Vector3.UP, yaw), p)
	k.box_basis(t * Transform3D(Basis.IDENTITY, Vector3(0, SEAT_H - 0.03, 0.02)), Vector3(0.44, 0.06, 0.4), mat, Kit.ALL)
	k.box_basis(t * Transform3D(Basis(Vector3.RIGHT, -0.12), Vector3(0, SEAT_H + 0.2, -0.19)), Vector3(0.44, 0.36, 0.05), mat, Kit.ALL)
	k.box_basis(t * Transform3D(Basis.IDENTITY, Vector3(0, (SEAT_H - 0.06) * 0.5, -0.02)), Vector3(0.06, SEAT_H - 0.06, 0.06), "grey_metal")


## The scoreboard's LED dots: metres a tile of its dot textures (32 dots, 4.4 cm apart; the words are 8 to 9 dots tall).
const LED_TILE := 1.4


## The scoreboard's face as a quad `out` metres in front of its sign's plane.
static func _board_quad(c: Vector3, size: Vector2, out: float) -> PackedVector3Array:
	return PackedVector3Array([c + Vector3(-size.x / 2.0, -size.y / 2.0, out), c + Vector3(size.x / 2.0, -size.y / 2.0, out),
		c + Vector3(size.x / 2.0, size.y / 2.0, out), c + Vector3(-size.x / 2.0, size.y / 2.0, out)])


## The UVs of the scoreboard's face for its dot textures (the dim LEDs behind the words, the mask in front).
static func _led_uvs(size: Vector2) -> PackedVector2Array:
	var u := size.x / LED_TILE
	var v := size.y / LED_TILE
	return PackedVector2Array([Vector2(0, v), Vector2(u, v), Vector2(u, 0), Vector2(0, 0)])


## The scoreboard's face: {centre, size} (the layout's sign "scoreboard" is its front).
static func _scoreboard_sign() -> Dictionary:
	return {"centre": Vector3(0, ROOF_Y.x + 1.75, STAND_FRONT - ROW_D * ROWS * 0.5 + 0.2), "size": Vector2(5.6, 2.1)}


## The small terrace behind the west goal: three concrete steps with wooden benches, and a low wall behind.
func _terrace() -> Kit:
	var k := Kit.new()
	for i in TERR_ROWS:
		var xf := TERR_FRONT - TERR_ROW_D * i
		var xb := xf - TERR_ROW_D
		var y := TERR_ROW0_Y + TERR_RISE * i
		k.box_from(Vector3(xb, 0, -TERR_Z), Vector3(xf, y, TERR_Z), "concrete", Kit.ALL & ~Kit.NY & ~Kit.NX)
		var xs := xf - TERR_ROW_D * 0.5
		# a long wooden bench on three legs
		k.box(Vector3(xs - 0.02, y + SEAT_H - 0.03, 0), Vector3(0.38, 0.05, TERR_Z * 2.0 - 1.0), "wood", 0.0, Kit.ALL)
		for z: float in [-TERR_Z + 0.9, 0.0, TERR_Z - 0.9]:
			k.box(Vector3(xs, y + (SEAT_H - 0.05) * 0.5, z), Vector3(0.08, SEAT_H - 0.05, 0.3), "grey_metal")
	var xw := TERR_FRONT - TERR_ROW_D * TERR_ROWS
	k.box_from(Vector3(xw - 0.3, 0, -TERR_Z - 0.3), Vector3(xw, TERR_ROW0_Y + TERR_RISE * TERR_ROWS + 1.0, TERR_Z + 0.3), "wall_white")
	for s: float in [-1.0, 1.0]:
		k.box_from(Vector3(xw, 0, minf(s * TERR_Z, s * (TERR_Z + 0.3))), Vector3(TERR_FRONT, 1.35, maxf(s * TERR_Z, s * (TERR_Z + 0.3))), "wall_white")
	return k


## The two dugouts in front of the stand: a back wall with the club's crest, a perspex shell on a steel frame (the
## shell is in the nets' part: see-through), bucket seats in the team colours; and the players' tunnel between them,
## folded back so the walkway behind stays clear.
func _dugouts() -> Kit:
	var k := Kit.new()
	for side: float in [-1.0, 1.0]:
		var cx := side * DUGOUT_X
		var x0 := cx - DUGOUT_W / 2.0
		var x1 := cx + DUGOUT_W / 2.0
		var zb := DUGOUT_Z.x
		var zf := DUGOUT_Z.y
		k.box_from(Vector3(x0, 0, zb - 0.12), Vector3(x1, 2.2, zb), "wall_white")
		k.box(Vector3(cx, 0.03, (zb + zf) * 0.5), Vector3(DUGOUT_W, 0.06, zf - zb), "concrete")
		for p: Vector3 in _bench_spots(side):
			_bucket_seat(k, Vector3(p.x, 0.06, p.z), "seat_red" if side < 0.0 else "seat_blue")
		Details.crest(_detail, Vector3(cx, 1.65, zb), Vector3.BACK, 0.62)
		for x: float in [x0, x1]:
			_detail.cylinder(Vector3(x, 0, zf - 0.05), Vector3(x, 2.05, zf - 0.05), 0.04, 0.04, "steel", 8, false)
			_detail.cylinder(Vector3(x, 2.05, zf - 0.05), Vector3(x, 2.22, zb), 0.03, 0.03, "steel", 6, false)
		_detail.cylinder(Vector3(x0, 2.05, zf - 0.05), Vector3(x1, 2.05, zf - 0.05), 0.035, 0.035, "steel", 6, false)
		_detail.cylinder(Vector3(x0, 2.22, zb), Vector3(x1, 2.22, zb), 0.03, 0.03, "steel", 6, false)
	Details.tunnel(_detail, Vector3(0, 0, -RAIL.y - 0.1), Vector3.BACK)
	return k


## The seats of a dugout: home (side -1, west) or away (side 1, east), five each.
static func _bench_spots(side: float) -> Array[Vector3]:
	var out: Array[Vector3] = []
	for i in 5:
		out.append(Vector3(side * DUGOUT_X + (i - 2) * 0.66, 0.0, DUGOUT_Z.x + 0.42))
	return out


## The clubhouse: brick walls on a plinth, windows, the door, the kiosk with its awning and shelves, the notice board,
## the name board, a pitched roof, and the wooden deck in front with two picnic tables.
func _clubhouse() -> Kit:
	var k := Kit.new()
	var x0 := CLUB.position.x
	var x1 := CLUB.end.x
	var z0 := CLUB.position.y   # back
	var z1 := CLUB.end.y        # front (south)
	var fy := CLUB_FLOOR
	var wy := fy + CLUB_WALL
	k.box_from(Vector3(x0 - 0.1, 0, z0 - 0.1), Vector3(x1 + 0.1, fy, z1 + 0.1), "concrete")
	# the walls, with openings in the front: the kiosk, three windows, the door; two windows on the west side
	var t := 0.25
	_wall_x(k, z1 - t, z1, x0, x1, fy, wy, [[KIOSK_X.x, KIOSK_X.y, 1.0, 2.25], [21.9, 23.3, 1.0, 2.4],
		[DOOR_X, DOOR_X + 1.0, fy, 2.4]], "brick")
	_wall_x(k, z0, z0 + t, x0, x1, fy, wy, [[20.0, 21.4, 1.0, 2.4], [24.0, 25.4, 1.0, 2.4]], "brick")
	_wall_z(k, x0, x0 + t, z0, z1, fy, wy, [[-17.3, -15.7, 1.0, 2.4], [-14.7, -13.1, 1.0, 2.4]], "brick")
	_wall_z(k, x1 - t, x1, z0, z1, fy, wy, [], "brick")
	# the windows: lit rooms behind the glass (they glow in the evening), white frames, stone sills; the door in its
	# frame, the crest above it (the front's in the part the night spot lights, _front)
	Details.window(_front, k, Vector3(21.9, 1.0, z1), Vector3(23.3, 1.0, z1), 2.4, Vector3.BACK, 0)
	Details.window(_detail, k, Vector3(x0, 1.0, -17.3), Vector3(x0, 1.0, -15.7), 2.4, Vector3.LEFT, 1)
	Details.window(_detail, k, Vector3(x0, 1.0, -14.7), Vector3(x0, 1.0, -13.1), 2.4, Vector3.LEFT, 0)
	Details.window(_detail, k, Vector3(20.0, 1.0, z0), Vector3(21.4, 1.0, z0), 2.4, Vector3.FORWARD, 1)
	Details.window(_detail, k, Vector3(24.0, 1.0, z0), Vector3(25.4, 1.0, z0), 2.4, Vector3.FORWARD, 0)
	k.box_from(Vector3(DOOR_X, fy, z1 - 0.16), Vector3(DOOR_X + 1.0, 2.4, z1 - 0.1), "door", Kit.PZ)
	for e: Array in [[DOOR_X - 0.08, DOOR_X], [DOOR_X + 1.0, DOOR_X + 1.08]]:
		_front.box_from(Vector3(e[0], fy, z1 - 0.1), Vector3(e[1], 2.48, z1 + 0.04), "frame_white", Kit.ALL)
	_front.box_from(Vector3(DOOR_X - 0.08, 2.4, z1 - 0.1), Vector3(DOOR_X + 1.08, 2.48, z1 + 0.04), "frame_white", Kit.ALL)
	_front.box(Vector3(DOOR_X + 0.85, 1.25, z1 - 0.07), Vector3(0.04, 0.2, 0.06), "grey_metal", 0.0, Kit.ALL)
	Details.crest(_front, Vector3(DOOR_X + 0.5, 2.95, z1), Vector3.BACK, 0.75)
	# the kiosk: a counter, shelves with shirts and balls inside, a striped awning above
	var kz := z1 - 1.4
	k.box_from(Vector3(KIOSK_X.x, fy, kz - 0.1), Vector3(KIOSK_X.y, 2.4, kz), "wall_white", Kit.PZ)
	k.box_from(Vector3(KIOSK_X.x - 0.04, 0.98, z1 - 0.3), Vector3(KIOSK_X.y + 0.04, 1.06, z1 + 0.18), "wood", Kit.ALL)
	for s in 3:
		var sy := 1.25 + s * 0.38
		k.box_from(Vector3(KIOSK_X.x + 0.15, sy - 0.03, kz), Vector3(KIOSK_X.y - 0.15, sy, kz + 0.3), "wood", Kit.ALL)
		for j in 5:
			var x := lerpf(KIOSK_X.x + 0.45, KIOSK_X.y - 0.45, j / 4.0)
			if s == 1:
				k.sphere(Vector3(x, sy + 0.11, kz + 0.16), 0.11, "ball", 1)
			else:
				k.box(Vector3(x, sy + 0.15, kz + 0.14), Vector3(0.3, 0.3, 0.05), "shirt_red" if j % 2 == 0 else "shirt_blue", 0.0, Kit.ALL)
	var stripes := 8
	for s in stripes:
		var xa := lerpf(KIOSK_X.x - 0.2, KIOSK_X.y + 0.2, float(s) / stripes)
		var xb := lerpf(KIOSK_X.x - 0.2, KIOSK_X.y + 0.2, float(s + 1) / stripes)
		var mat := "awning_red" if s % 2 == 0 else "awning_white"
		k.face(PackedVector3Array([Vector3(xa, 2.62, z1), Vector3(xb, 2.62, z1), Vector3(xb, 2.3, z1 + 0.9),
			Vector3(xa, 2.3, z1 + 0.9)]), Vector3(0, 0.94, 0.33).normalized(), mat)
		k.face(PackedVector3Array([Vector3(xa, 2.3, z1 + 0.9), Vector3(xb, 2.3, z1 + 0.9), Vector3(xb, 2.12, z1 + 0.9),
			Vector3(xa, 2.12, z1 + 0.9)]), Vector3.BACK, mat)
	# the notice board: a wooden frame, cork, and notes
	k.box_from(Vector3(BOARD_X.x - 0.08, 0.92, z1), Vector3(BOARD_X.y + 0.08, 2.28, z1 + 0.06), "wood_dark", Kit.ALL & ~Kit.NZ)
	k.box_from(Vector3(BOARD_X.x, 1.0, z1 + 0.06), Vector3(BOARD_X.y, 2.2, z1 + 0.07), "cork", Kit.PZ)
	var notes := [[25.55, 1.72, 0.36, 0.34, "note_yellow"], [26.0, 1.85, 0.3, 0.38, "note_white"],
		[26.42, 1.6, 0.4, 0.3, "note_pink"], [26.85, 1.88, 0.26, 0.3, "note_blue"], [25.7, 1.22, 0.42, 0.3, "note_blue"],
		[26.25, 1.18, 0.34, 0.34, "note_yellow"], [26.8, 1.3, 0.34, 0.4, "note_white"]]
	for n: Array in notes:
		k.box(Vector3(n[0] + n[2] * 0.5, n[1], z1 + 0.075), Vector3(n[2], n[3], 0.01), n[4], 0.0, Kit.PZ)
	# the roof: two slopes, white fascia boards, brick gables
	var ridge := wy + 1.6
	var over := 0.45
	var zm := (z0 + z1) * 0.5
	var half := (z1 - z0) * 0.5 + over
	var drop := 1.6 + over * 1.6 / ((z1 - z0) * 0.5)
	for s: float in [-1.0, 1.0]:
		var n := Vector3(0, (z1 - z0) * 0.5, s * 1.6).normalized()
		k.face(PackedVector3Array([Vector3(x0 - over, ridge, zm), Vector3(x1 + over, ridge, zm),
			Vector3(x1 + over, ridge - drop, zm + s * half), Vector3(x0 - over, ridge - drop, zm + s * half)]), n, "roof_slate")
		k.face(PackedVector3Array([Vector3(x0 - over, ridge - 0.12, zm), Vector3(x1 + over, ridge - 0.12, zm),
			Vector3(x1 + over, ridge - drop - 0.12, zm + s * half), Vector3(x0 - over, ridge - drop - 0.12, zm + s * half)]),
			-n, "under_roof")
		k.box(Vector3((x0 + x1) * 0.5, ridge - drop - 0.12, zm + s * half), Vector3(x1 - x0 + over * 2.0 + 0.04, 0.26, 0.05), "wall_white", 0.0, Kit.ALL)
	for x: float in [x0, x1]:
		var sx := -1.0 if x == x0 else 1.0
		k.face(PackedVector3Array([Vector3(x, wy, z0), Vector3(x, wy, z1), Vector3(x, ridge, zm)]), Vector3(sx, 0, 0), "brick")
	# a chimney with two pots; gutters along the eaves, downpipes at the corners
	var ch := Vector3(x0 + 2.2, 0, zm - 1.2)
	k.box(Vector3(ch.x, ridge - 0.3, ch.z), Vector3(0.75, 2.4, 0.75), "brick", 0.0, Kit.ALL & ~Kit.NY)
	k.box(Vector3(ch.x, ridge + 0.95, ch.z), Vector3(0.9, 0.1, 0.9), "sill", 0.0, Kit.ALL)
	for e: float in [-0.18, 0.18]:
		k.cylinder(Vector3(ch.x + e, ridge + 1.0, ch.z), Vector3(ch.x + e, ridge + 1.32, ch.z), 0.085, 0.07, "brick", 8, true)
	for s: float in [-1.0, 1.0]:
		var gz := zm + s * (half + 0.09)
		var gy := ridge - drop - 0.2
		var gk: Kit = _front if s > 0.0 else _detail   # the front's gutter in the part the night spot lights
		gk.box(Vector3((x0 + x1) * 0.5, gy, gz), Vector3(x1 - x0 + over * 2.0, 0.12, 0.14), "grey_metal", 0.0, Kit.ALL)
		for x: float in [x0 - over + 0.14, x1 + over - 0.14]:
			# but the front's west downpipe stays in Details: the club's key lamp (layer 1) lights the side of it the
			# cameras see, from the terrace, and the front's night spot reaches that side less
			var pk: Kit = _detail if x < x0 else gk
			pk.cylinder(Vector3(x, gy, gz), Vector3(x, 0.0, gz), 0.045, 0.045, "grey_metal", 6, false)
	# the name board on the ridge, on two posts (signs: club_name): the camera sees it over the roof
	var cs := _club_sign()
	var cc: Vector3 = cs["centre"]
	var csz: Vector2 = cs["size"]
	k.box(cc + Vector3(0, 0, -0.06), Vector3(csz.x + 0.24, csz.y + 0.2, 0.1), "sign_green", 0.0, Kit.ALL)
	k.box(cc + Vector3(0, csz.y * 0.5 + 0.1, -0.06), Vector3(csz.x + 0.3, 0.06, 0.16), "white_metal", 0.0, Kit.ALL)
	k.box(cc + Vector3(0, -csz.y * 0.5 - 0.1, -0.06), Vector3(csz.x + 0.3, 0.06, 0.16), "white_metal", 0.0, Kit.ALL)
	for sx: float in [-1.0, 1.0]:
		var px := cc.x + sx * csz.x * 0.34
		k.beam(Vector3(px, ridge - 0.2, cc.z - 0.14), Vector3(px, cc.y - csz.y * 0.5, cc.z - 0.14), 0.1, 0.1, "steel")
	# the deck in front, a rail with a gap for the steps, two picnic tables
	k.box_from(Vector3(x0, 0, z1), Vector3(x1, fy, DECK_Z), "wood", Kit.PY | Kit.PZ | Kit.PX | Kit.NX)
	for x in range(0, 5):
		var px := lerpf(x0 + 0.1, GATE_PATH_X.x - 0.1, x / 4.0)
		k.cylinder(Vector3(px, fy, DECK_Z - 0.08), Vector3(px, fy + 0.95, DECK_Z - 0.08), 0.03, 0.03, "white_metal", 6, true)
	k.cylinder(Vector3(x0 + 0.1, fy + 0.95, DECK_Z - 0.08), Vector3(GATE_PATH_X.x - 0.1, fy + 0.95, DECK_Z - 0.08), 0.03, 0.03, "white_metal", 6, true)
	k.box_from(Vector3(GATE_PATH_X.x, 0, DECK_Z), Vector3(GATE_PATH_X.y, 0.1, DECK_Z + 0.35), "wood", Kit.PY | Kit.PZ)
	for tx: float in TABLES_X:
		_picnic_table(k, Vector3(tx, fy, TABLE_Z))
	# string lights along the deck's front on three poles (they glow in the evening), a planter at its west end
	var poles := [Vector3(x0 + 0.12, fy, DECK_Z - 0.1), Vector3(22.3, fy, DECK_Z - 0.1), Vector3(GATE_PATH_X.x - 0.12, fy, DECK_Z - 0.1)]
	for i in poles.size():
		_front.cylinder(poles[i], poles[i] + Vector3(0, 2.75, 0), 0.035, 0.03, "iron", 6, true)
		if i > 0:
			Details.festoon(_detail, poles[i - 1] + Vector3(0, 2.7, 0), poles[i] + Vector3(0, 2.7, 0), 0.35, 9)
	var rng := RandomNumberGenerator.new()
	rng.seed = 3301
	Details.planter(_detail, _leaves, Vector3(19.0, fy, -9.75), Vector2(0.8, 0.55), rng)
	return k


## The name board's face on the roof's ridge: {centre, size} (the layout's sign "club_name").
static func _club_sign() -> Dictionary:
	var ridge := CLUB_FLOOR + CLUB_WALL + 1.6
	return {"centre": Vector3(CLUB.get_center().x, ridge + 0.85, CLUB.get_center().y + 0.08), "size": Vector2(6.4, 0.9)}


## A wall along X at z0..z1 (its faces at both z), from x0 to x1 and y0 to y1, with openings [xa, xb, ya, yb].
func _wall_x(k: Kit, z0: float, z1: float, x0: float, x1: float, y0: float, y1: float, holes: Array, mat: String) -> void:
	var cuts: Array = holes.filter(func(h: Array) -> bool: return h[1] > h[0])
	cuts.sort_custom(func(a: Array, b: Array) -> bool: return a[0] < b[0])
	var x := x0
	for h: Array in cuts:
		k.box_from(Vector3(x, y0, z0), Vector3(h[0], y1, z1), mat, Kit.PZ | Kit.NZ | Kit.PY)
		k.box_from(Vector3(h[0], y0, z0), Vector3(h[1], h[2], z1), mat, Kit.PZ | Kit.NZ | Kit.PY)
		k.box_from(Vector3(h[0], h[3], z0), Vector3(h[1], y1, z1), mat, Kit.PZ | Kit.NZ | Kit.NY | Kit.PY)
		# the opening's sides
		k.quad(Vector3(h[0], h[2], z0), Vector3(h[0], h[2], z1), Vector3(h[0], h[3], z1), Vector3(h[0], h[3], z0), Vector3.RIGHT, mat)
		k.quad(Vector3(h[1], h[2], z0), Vector3(h[1], h[2], z1), Vector3(h[1], h[3], z1), Vector3(h[1], h[3], z0), Vector3.LEFT, mat)
		x = h[1]
	k.box_from(Vector3(x, y0, z0), Vector3(x1, y1, z1), mat, Kit.PZ | Kit.NZ | Kit.PY)


## A wall along Z at x0..x1, from z0 to z1, with openings [za, zb, ya, yb].
func _wall_z(k: Kit, x0: float, x1: float, z0: float, z1: float, y0: float, y1: float, holes: Array, mat: String) -> void:
	var cuts: Array = holes.duplicate()
	cuts.sort_custom(func(a: Array, b: Array) -> bool: return a[0] < b[0])
	var z := z0
	for h: Array in cuts:
		k.box_from(Vector3(x0, y0, z), Vector3(x1, y1, h[0]), mat, Kit.PX | Kit.NX | Kit.PY)
		k.box_from(Vector3(x0, y0, h[0]), Vector3(x1, h[2], h[1]), mat, Kit.PX | Kit.NX | Kit.PY)
		k.box_from(Vector3(x0, h[3], h[0]), Vector3(x1, y1, h[1]), mat, Kit.PX | Kit.NX | Kit.NY | Kit.PY)
		k.quad(Vector3(x0, h[2], h[0]), Vector3(x1, h[2], h[0]), Vector3(x1, h[3], h[0]), Vector3(x0, h[3], h[0]), Vector3.BACK, mat)
		k.quad(Vector3(x0, h[2], h[1]), Vector3(x1, h[2], h[1]), Vector3(x1, h[3], h[1]), Vector3(x0, h[3], h[1]), Vector3.FORWARD, mat)
		z = h[1]
	k.box_from(Vector3(x0, y0, z), Vector3(x1, y1, z1), mat, Kit.PX | Kit.NX | Kit.PY)


func _picnic_table(k: Kit, p: Vector3) -> void:
	k.box(p + Vector3(0, 0.74, 0), Vector3(1.8, 0.05, 0.8), "wood", 0.0, Kit.ALL)
	for s: float in [-1.0, 1.0]:
		k.box(p + Vector3(0, 0.44, s * 0.68), Vector3(1.8, 0.05, 0.3), "wood", 0.0, Kit.ALL)
		k.beam(p + Vector3(s * 0.7, 0, -0.75), p + Vector3(s * 0.7, 0.74, 0), 0.06, 0.06, "wood_dark")
		k.beam(p + Vector3(s * 0.7, 0, 0.75), p + Vector3(s * 0.7, 0.74, 0), 0.06, 0.06, "wood_dark")


## The club's side of the ground, a part of its own, with no lightmap (light probes and the sun light it): the paved
## terrace in front of the deck, with two café tables and their chairs under parasols, a tea hut with its hatch toward
## the terrace (in the part TeaHut, on HUT_LAYER, which the hatch's night spot lights), planters, a sandwich board for
## the path, and string lights from the deck's poles to posts along its south edge.
func _clubside() -> Kit:
	var k := Kit.new()
	var t := TERRACE
	k.box_from(Vector3(t.position.x, -0.02, t.position.y), Vector3(t.end.x, 0.04, t.end.y), "paving")
	k.box_from(Vector3(t.position.x - 0.12, -0.02, t.end.y), Vector3(t.end.x, 0.07, t.end.y + 0.12), "concrete")
	k.box_from(Vector3(t.position.x - 0.12, -0.02, t.position.y), Vector3(t.position.x, 0.07, t.end.y), "concrete")
	Details.tea_hut(_hut, Vector3(t.position.x + 1.02, 0.04, t.position.y + 0.82), Vector3.BACK)
	for c: Array in CAFE:
		var at: Vector3 = c[0]
		Details.bistro_table(k, at)
		for a: float in c[3]:
			var seat := at + Vector3(cos(a), 0, sin(a)) * 0.64
			Details.cafe_chair(k, seat, at - seat)
		Details.parasol(k, at, 1.05, 2.35, c[1], c[2])
	var rng := RandomNumberGenerator.new()
	rng.seed = 4402
	for x: float in [23.05, 25.6]:
		Details.planter(k, _leaves, Vector3(x, 0.04, t.end.y - 0.3), Vector2(0.9, 0.42), rng)
	Details.a_board(k, Vector3(t.end.x - 0.25, 0.04, -6.95), Vector3.RIGHT)
	# string lights: from the deck's three poles (_clubhouse) to three posts along the terrace's south edge, and along it
	var deck_poles := [Vector3(CLUB.position.x + 0.12, CLUB_FLOOR + 2.7, DECK_Z - 0.1), Vector3(22.3, CLUB_FLOOR + 2.7, DECK_Z - 0.1),
		Vector3(GATE_PATH_X.x - 0.12, CLUB_FLOOR + 2.7, DECK_Z - 0.1)]
	var posts: Array[Vector3] = []
	for x: float in [t.position.x + 0.15, 22.45, t.end.x - 0.12]:
		var foot := Vector3(x, 0.04, STRING_POSTS_Z)
		k.cylinder(foot, foot + Vector3(0, 2.8, 0), 0.04, 0.032, "iron", 6, true)
		k.cylinder(foot, foot + Vector3(0, 0.25, 0), 0.07, 0.06, "iron", 8, true)
		posts.append(foot + Vector3(0, 2.72, 0))
	for i in 3:
		Details.festoon(k, deck_poles[i], posts[i], 0.3, 6, 0.06)
		if i > 0:
			Details.festoon(k, posts[i - 1], posts[i], 0.32, 7, 0.06)
	return k


## Four floodlight masts at the corners: steel, a head with six lamps turned toward the pitch.
func _floodlights() -> Kit:
	var k := Kit.new()
	for m: Vector2 in MASTS:
		var base := Vector3(m.x, 0, m.y)
		var top := base + Vector3(0, MAST_H, 0)
		k.cylinder(base, top, 0.2, 0.12, "steel", 10, true)
		k.box(base + Vector3(0, 0.15, 0), Vector3(0.7, 0.3, 0.7), "concrete")
		k.beam(top + Vector3(0, -0.3, 0), _mast_head(m).origin, 0.1, 0.1, "steel")
	return k


## The floodlights' heads: a frame with six lamps on each mast (no shadow: NO_SHADOW).
func _lamp_heads() -> Kit:
	var k := Kit.new()
	for m: Vector2 in MASTS:
		var head := _mast_head(m)
		k.box_basis(head, Vector3(2.6, 1.3, 0.16), "grey_metal", Kit.ALL)
		for i in 3:
			for j in 2:
				var lp := head * Vector3(-0.85 + 0.85 * i, -0.32 + 0.64 * j, -0.12)
				k.box_basis(Transform3D(head.basis, lp), Vector3(0.66, 0.5, 0.12), "lamp", Kit.NZ)
				k.box_basis(Transform3D(head.basis, lp + head.basis.z * 0.02), Vector3(0.7, 0.54, 0.1), "grey_metal", Kit.ALL & ~Kit.NZ)
	return k


## The parts split off another (NIGHT) and that part: each gets their meshes' bounds together as its custom_aabb, the
## bounds the one part had.
func _keep_bounds(root: Node3D) -> void:
	var groups := {}
	for pname: String in NIGHT:
		var src: String = NIGHT[pname][0]
		if not groups.has(src):
			groups[src] = [src]
		(groups[src] as Array).append(pname)
	for src: String in groups:
		var mis: Array[MeshInstance3D] = []
		for pname: String in groups[src]:
			var mi := root.get_node_or_null(pname) as MeshInstance3D
			if mi != null and mi.mesh != null:
				mis.append(mi)
		if mis.is_empty():
			continue
		var box := mis[0].mesh.get_aabb()
		for mi in mis:
			box = box.merge(mi.mesh.get_aabb())
		for mi in mis:
			mi.custom_aabb = box


## A mast's head: at the top, turned to where its lamps point.
static func _mast_head(m: Vector2) -> Transform3D:
	var top := Vector3(m.x, MAST_H, m.y)
	var aim := _mast_aim(m)
	return Transform3D(Basis.looking_at(aim - top, Vector3.UP), top + (aim - top).normalized() * 0.4)


## Where a mast's lamps point: across the pitch, a little past its middle.
static func _mast_aim(m: Vector2) -> Vector3:
	return Vector3(-signf(m.x) * 3.0, 0.0, -signf(m.y) * 2.5)


## The fence's runs (its posts' line, a gap for the gate in the south side): [[a, b], ...].
func _fence_runs() -> Array:
	var x0 := FENCE.position.x
	var x1 := FENCE.end.x
	var z0 := FENCE.position.y
	var z1 := FENCE.end.y
	return [[Vector3(x0, 0, z0), Vector3(x1, 0, z0)], [Vector3(x1, 0, z0), Vector3(x1, 0, z1)],
		[Vector3(x1, 0, z1), Vector3(GATE_X.y, 0, z1)], [Vector3(GATE_X.x, 0, z1), Vector3(x0, 0, z1)],
		[Vector3(x0, 0, z1), Vector3(x0, 0, z0)]]


## The fence: dark green posts and rails (the mesh between them is in the nets part), and the gate's posts.
func _fence() -> Kit:
	var k := Kit.new()
	for seg: Array in _fence_runs():
		var a: Vector3 = seg[0]
		var b: Vector3 = seg[1]
		var n := maxi(1, int(ceil(a.distance_to(b) / 3.0)))
		for j in n + 1:
			var p := a.lerp(b, float(j) / n)
			k.cylinder(p, p + Vector3(0, 1.85, 0), 0.045, 0.045, "steel", 6, true)
		for y: float in [0.08, 1.8]:
			k.cylinder(a + Vector3(0, y, 0), b + Vector3(0, y, 0), 0.025, 0.025, "steel", 5, false)
	for x: float in [GATE_X.x, GATE_X.y]:
		k.cylinder(Vector3(x, 0, FENCE.end.y), Vector3(x, 2.3, FENCE.end.y), 0.08, 0.08, "steel", 8, true)
	return k


## The round trees' leaves (sRGB; the leaf cards multiply the atlas by them), tree by tree in turn: summer greens
## from yellow-green to blue-green, light, so the crowns in the sun read as leaves in the sun.
const CROWNS := [Color(0.94, 1.0, 0.76), Color(0.84, 0.97, 0.84), Color(0.98, 1.0, 0.66), Color(0.8, 0.94, 0.9),
	Color(0.92, 0.97, 0.72), Color(0.88, 1.0, 0.7)]


## Trees round the ground (a fixed seed: the same trees every build): bark trunks and crowns of leaf cards
## (stadium_scenery.gd; the cards are the Leaves part) in CROWNS' greens, none right behind the scoreboard; bushes by
## the clubhouse, the terrace and the gate; clipped hedges outside the fence and along the ground's edges.
func _trees() -> Kit:
	var k := Kit.new()
	var rng := RandomNumberGenerator.new()
	rng.seed = 9131
	var spots: Array[Vector2] = []
	for x in range(-31, 42, 6):
		if absf(x) > 6.0:
			spots.append(Vector2(x + rng.randf_range(-1.5, 1.5), -26.0 + rng.randf_range(-2.5, 2.0)))
	for z in range(-19, 23, 6):
		spots.append(Vector2(-29.5 + rng.randf_range(-2.0, 1.5), z + rng.randf_range(-1.5, 1.5)))
		spots.append(Vector2(36.5 + rng.randf_range(-1.5, 2.5), z + rng.randf_range(-1.5, 1.5)))
	for x: float in [-31.0, -25.0, 33.0, 38.0]:
		spots.append(Vector2(x + rng.randf_range(-1.5, 1.5), 21.5 + rng.randf_range(-1.0, 2.5)))
	spots.append(Vector2(-21.5, 13.0))
	spots.append(Vector2(30.6, -16.0))
	# the east side's trees beside the warm-up stand further out, so the opening view (from the south-east) looks
	# past them, not into their crowns
	for i in spots.size():
		if spots[i].x > 30.0 and spots[i].y > -4.0 and spots[i].y < 19.5:
			spots[i].x += 7.5
	for i in spots.size():
		var s := spots[i]
		var tall := s.y < -20.0 or absf(s.x) > 28.0
		var h := rng.randf_range(8.0, 11.5) if tall else rng.randf_range(5.5, 7.0)
		Scenery.tree(k, _leaves, Vector3(s.x, 0, s.y), h, h * rng.randf_range(0.3, 0.36), rng, 14.0,
			CROWNS[i % CROWNS.size()])
	var bushes := [Vector3(17.7, 0, -18.5), Vector3(17.7, 0, -15.2), Vector3(20.5, 0, -19.9), Vector3(23.2, 0, -20.0),
		Vector3(26.4, 0, -19.8), Vector3(-21.8, 0, -7.6), Vector3(-21.9, 0, 7.4), Vector3(25.0, 0, 15.6),
		Vector3(29.6, 0, 15.5), Vector3(-23.0, 0, -20.4), Vector3(30.2, 0, -20.6)]
	for b: Vector3 in bushes:
		Scenery.bush(_leaves, b, rng.randf_range(0.6, 0.95), rng)
	var f := FENCE
	Scenery.hedge(k, _leaves, Vector3(f.position.x - 1.0, 0, f.position.y - 0.9), Vector3(f.end.x + 1.0, 0, f.position.y - 0.9), 1.4, 0.9, rng)
	Scenery.hedge(k, _leaves, Vector3(f.position.x - 0.9, 0, f.position.y - 0.3), Vector3(f.position.x - 0.9, 0, f.end.y + 0.3), 1.4, 0.9, rng)
	var e := ISLAND
	Scenery.hedge(k, _leaves, Vector3(e.position.x + 0.8, 0, e.position.y + 0.8), Vector3(e.end.x - 0.8, 0, e.position.y + 0.8), 1.7, 1.0, rng)
	Scenery.hedge(k, _leaves, Vector3(e.position.x + 0.8, 0, e.position.y + 1.3), Vector3(e.position.x + 0.8, 0, e.end.y - 0.8), 1.7, 1.0, rng)
	Scenery.hedge(k, _leaves, Vector3(e.end.x - 0.8, 0, e.position.y + 1.3), Vector3(e.end.x - 0.8, 0, e.end.y - 0.8), 1.7, 1.0, rng)
	Scenery.hedge(k, _leaves, Vector3(e.position.x + 1.3, 0, e.end.y - 0.8), Vector3(GATE_PATH_X.x - 1.2, 0, e.end.y - 0.8), 1.7, 1.0, rng)
	Scenery.hedge(k, _leaves, Vector3(GATE_PATH_X.y + 1.2, 0, e.end.y - 0.8), Vector3(e.end.x - 1.3, 0, e.end.y - 0.8), 1.7, 1.0, rng)
	# other kinds along the east side, which the opening view looks at: birches, two columnar conifers, a golden tree
	# (the atlas's golden sprays under a near-white tint: a vertex colour only darkens a green leaf) and a copper beech
	# (dark leaves); their own seed, so the trees above stay as they were
	var more := RandomNumberGenerator.new()
	more.seed = 5521
	Scenery.birch(k, _leaves, Vector3(33.0, 0, -13.9), 8.4, more)
	Scenery.birch(k, _leaves, Vector3(32.4, 0, -9.6), 6.9, more)
	Scenery.conifer(k, _leaves, Vector3(33.0, 0, -4.6), 7.2, more)
	Scenery.conifer(k, _leaves, Vector3(33.6, 0, -2.9), 5.6, more)
	Scenery.tree(k, _leaves, Vector3(33.4, 0, 0.6), 6.4, 2.1, more, 22.0, Color(0.95, 0.92, 0.84), Scenery.GOLD_SPRAYS)
	Scenery.tree(k, _leaves, Vector3(39.6, 0, -4.0), 9.6, 3.2, more, 14.0, Color(0.6, 0.5, 0.52))
	Scenery.birch(k, _leaves, Vector3(-27.4, 0, -10.2), 8.0, more)
	Scenery.conifer(k, _leaves, Vector3(-26.8, 0, 3.6), 6.6, more)
	return k


## Small things: corner flags, cones and balls at the warm-up area, a ball bag; the training kit by the dugouts and at
## the warm-up, a bike rack, the club's flags and bunting along the gate path.
func _props() -> Kit:
	var k := Kit.new()
	var hx := PITCH.x / 2.0
	var hz := PITCH.y / 2.0
	for cx: float in [-1.0, 1.0]:
		for cz: float in [-1.0, 1.0]:
			var p := Vector3(cx * (hx - 0.05), 0, cz * (hz - 0.05))
			k.cylinder(p, p + Vector3(0, 1.5, 0), 0.02, 0.02, "white_metal", 6, true)
			k.face(PackedVector3Array([p + Vector3(0, 1.48, 0), p + Vector3(0, 1.18, 0),
				p + Vector3(-cx * 0.45, 1.33, 0)]), Vector3.BACK, "flag")
	var cones := [Vector3(18.2, 0, -4.4), Vector3(19.8, 0, -4.4), Vector3(21.4, 0, -4.4), Vector3(18.2, 0, 8.6),
		Vector3(19.8, 0, 8.6), Vector3(21.4, 0, 8.6), Vector3(22.8, 0, 1.2), Vector3(22.8, 0, 4.0)]
	for c: Vector3 in cones:
		k.box(c + Vector3(0, 0.015, 0), Vector3(0.26, 0.03, 0.26), "cone")
		k.cone(c + Vector3(0, 0.03, 0), c + Vector3(0, 0.34, 0), 0.1, "cone", 10)
	for b: Vector3 in [Vector3(22.3, 0.11, -2.6), Vector3(22.6, 0.11, -2.3), Vector3(22.1, 0.11, -2.2), Vector3(17.9, 0.11, 6.5)]:
		k.sphere(b, 0.11, "ball", 1)
	# benches and a bin by the gate path, bins by the deck and the terrace; a ball cart and kit bags at the warm-up and
	# by the dugouts; lamp posts along the gate path (they glow in the evening)
	Details.bench(k, Vector3(25.45, 0, 1.0), Vector3.LEFT)
	Details.bench(k, Vector3(25.45, 0, 7.0), Vector3.LEFT)
	for b: Vector3 in [Vector3(25.4, 0, 2.6), Vector3(19.0, 0, -8.75), Vector3(-18.7, 0, 9.4)]:
		Details.bin(k, b)
	Details.ball_cart(k, Vector3(23.0, 0, -4.5), 0.3)
	Details.kit_bag(k, Vector3(19.1, 0, 7.6), 1.2, Color(0.12, 0.18, 0.36))
	Details.kit_bag(k, Vector3(20.3, 0, 7.9), 0.5, Color(0.6, 0.12, 0.12))
	Details.kit_bag(k, Vector3(-7.2, 0, -12.4), PI / 2.0, Color(0.6, 0.12, 0.12))
	Details.kit_bag(k, Vector3(7.2, 0, -12.4), PI / 2.0, Color(0.12, 0.18, 0.36))
	for z: float in [-5.0, 4.0, 13.0]:
		Details.lamp_post(k, Vector3(GATE_PATH_X.x - 0.35, 0, z), Vector3.RIGHT)
	# by the dugouts: water bottles, ball sacks, the home coach's tactics board, a stack of cones
	Details.bottle_carrier(k, Vector3(-2.2, 0, -12.3), 0.3, Color(0.78, 0.14, 0.12))
	Details.ball_sack(k, Vector3(-8.0, 0, -12.45), 0.4)
	Details.tactics_board(k, Vector3(-9.25, 0, -12.95), Vector3(0.35, 0, 1.0))
	Details.bottle_carrier(k, Vector3(2.2, 0, -12.3), -0.2, Color(0.16, 0.3, 0.72))
	Details.cone_stack(k, Vector3(8.5, 0, -12.5))
	Details.ball_sack(k, Vector3(9.15, 0, -12.65), 1.1)
	# the warm-up: a tactics board at its top, slalom poles, mini hurdles (in the part the night spots light,
	# _warmup), a carrier of bottles
	Details.tactics_board(k, Vector3(20.8, 0, -5.0), Vector3.BACK)
	for i in 4:
		Details.slalom_pole(_warmup, Vector3(23.05, 0, 6.3 + 0.7 * i), "cone" if i % 2 == 0 else "flag")
	for x: float in [18.95, 20.6, 22.2]:
		Details.hurdle(_warmup, Vector3(x, 0, 9.2), 0.0)
	Details.bottle_carrier(k, Vector3(21.2, 0, 7.2), 0.8, Color(0.16, 0.3, 0.72))
	# by the gate path: a bike rack with two bikes, the club's flags (_flags); bunting from the deck to the lamp posts
	# (the south lantern's stretch in _warmup)
	Details.bike_rack(k, Vector3(28.95, 0, -9.2), Vector3.BACK, 3)
	Details.bike(k, Vector3(28.95, 0, -9.05), Vector3.RIGHT, Color(0.12, 0.3, 0.6))
	Details.bike(k, Vector3(28.95, 0, -7.25), Vector3.LEFT, Color(0.7, 0.12, 0.1))
	var fly := Vector3(0.82, 0, -0.57)
	var cloth := Vector2(1.2, 0.76)
	Details.flag_pole(_flags, Vector3(30.0, 0, -1.0), 5.6, fly, [Color(0.1, 0.42, 0.24), Color(0.95, 0.95, 0.92), Color(0.1, 0.42, 0.24)], cloth)
	Details.flag_pole(_flags, Vector3(30.0, 0, 0.5), 5.2, fly, [Color(0.75, 0.12, 0.1), Color(0.95, 0.95, 0.92)], cloth)
	Details.flag_pole(_flags, Vector3(30.0, 0, 2.0), 4.8, fly, [Color(0.14, 0.28, 0.66), Color(0.95, 0.95, 0.92)], cloth)
	var pennants := [Color(0.75, 0.12, 0.1), Color(0.95, 0.95, 0.92), Color(0.14, 0.28, 0.66), Color(0.96, 0.78, 0.12),
		Color(0.1, 0.42, 0.24)]
	var hangs := [Vector3(GATE_PATH_X.x - 0.12, CLUB_FLOOR + 2.6, DECK_Z - 0.1)]
	for z: float in [-5.0, 4.0, 13.0]:
		hangs.append(Vector3(GATE_PATH_X.x - 0.35, 3.0, z))
	for i in range(1, hangs.size()):
		Details.bunting(_warmup if i == hangs.size() - 1 else k, hangs[i - 1], hangs[i], 0.35,
			int(hangs[i - 1].distance_to(hangs[i]) / 0.42), pennants)
	return k


## The LED advertising boards (stadium_art.gd's atlas: made-up local businesses and the club's words): along the far
## side, open at the dugouts and the tunnel, and behind both goals, facing the pitch. The near side, which the main
## cameras look over, has none.
func _boards() -> Kit:
	var k := Kit.new()
	var rows := [0, 1, 2, 3, 4, 5, 6, 7, 3, 6, 1, 4]
	var i := 0
	for x: float in [-14.05, -9.35, 9.35, 14.05]:
		Details.led_board(k, k, Vector3(x, 0, -RAIL.y + 0.14), Vector3.BACK, 4.7, rows[i])
		i += 1
	for side: float in [-1.0, 1.0]:
		for z: float in [-7.05, -2.35, 2.35, 7.05]:
			Details.led_board(k, k, Vector3(side * (RAIL.x - 0.25), 0, z), Vector3(-side, 0, 0), 4.7, rows[i])
			i += 1
	return k


## The land round the ground out to the hills (stadium_scenery.gd): level meadows near it, then fields rising into
## rolling hills, so no view ends at an edge; the street north of the ground with its pavements, the lane from the gate
## to the road south. Outside the bake (the sky lights it); it casts no shadow.
func _land() -> Kit:
	var k := Kit.new()
	var hgt := func(x: float, z: float) -> float: return Scenery.height(_hills, x, z, LAND_FLAT)
	var tint := func(x: float, z: float) -> Color: return Scenery.land_tint(_fields, x, z, LAND_FLAT, false)
	var e := LAND
	var g := ISLAND
	var step := 12.0
	k.terrain(e.position.x, e.position.y, e.end.x, g.position.y, step, hgt, tint, "grass_rough")
	k.terrain(e.position.x, g.end.y, e.end.x, e.end.y, step, hgt, tint, "grass_rough")
	k.terrain(e.position.x, g.position.y, g.position.x, g.end.y, step, hgt, tint, "grass_rough")
	k.terrain(g.end.x, g.position.y, e.end.x, g.end.y, step, hgt, tint, "grass_rough")
	k.box_from(Vector3(-140.0, -0.02, STREET_Z.y), Vector3(140.0, 0.02, STREET_Z.x), "asphalt")
	k.box_from(Vector3(-140.0, -0.02, STREET_Z.x), Vector3(140.0, 0.12, STREET_Z.x + 1.8), "paving")
	k.box_from(Vector3(-140.0, -0.02, STREET_Z.y - 1.8), Vector3(140.0, 0.12, STREET_Z.y), "paving")
	k.box_from(Vector3(GATE_PATH_X.x - 0.5, -0.02, ISLAND.end.y), Vector3(GATE_PATH_X.y + 0.5, 0.02, 60.0), "asphalt")
	k.box_from(Vector3(-120.0, -0.02, 60.0), Vector3(120.0, 0.02, 66.0), "asphalt")
	return k


## The cars' colours (sRGB; the common ones more than once).
const CAR_COLOURS := [Color(0.66, 0.68, 0.7), Color(0.66, 0.68, 0.7), Color(0.92, 0.92, 0.9), Color(0.92, 0.92, 0.9),
	Color(0.05, 0.05, 0.06), Color(0.05, 0.05, 0.06), Color(0.34, 0.35, 0.37), Color(0.1, 0.15, 0.32),
	Color(0.62, 0.07, 0.07), Color(0.08, 0.24, 0.16), Color(0.36, 0.52, 0.7), Color(0.88, 0.7, 0.18), Color(0.36, 0.06, 0.1)]


## The club's car park between the ground and the street: asphalt with white bays along its far side from the street,
## kerbs, three lamps and cars in most bays; and a few cars parked at the street's far kerb.
func _car_park(k: Kit, rng: RandomNumberGenerator) -> void:
	var x0 := -31.0
	var x1 := 21.0
	var back := ISLAND.position.y - 1.5
	var front := STREET_Z.x + 1.8   # the pavement's back edge
	k.box_from(Vector3(x0, -0.02, front), Vector3(x1, 0.025, back), "asphalt")
	k.box_from(Vector3(x0 - 0.15, -0.02, front), Vector3(x0, 0.13, back + 0.15), "concrete")
	k.box_from(Vector3(x1, -0.02, front), Vector3(x1 + 0.15, 0.13, back + 0.15), "concrete")
	k.box_from(Vector3(x0 - 0.15, -0.02, back), Vector3(x1 + 0.15, 0.13, back + 0.15), "concrete")
	var bay := 2.5
	var depth := 4.8
	var n := int((x1 - x0 - 1.0) / bay)
	var bx0 := (x0 + x1) * 0.5 - n * bay * 0.5
	for i in n + 1:
		var x := bx0 + i * bay
		k.box_from(Vector3(x - 0.05, 0.025, back - depth), Vector3(x + 0.05, 0.03, back - 0.15), "road_paint")
	for i in n:
		if rng.randf() < 0.72:
			var c := Vector3(bx0 + (i + 0.5) * bay + rng.randf_range(-0.12, 0.12), 0.025,
				back - 0.15 - depth * 0.5 + rng.randf_range(-0.2, 0.2))
			var facing := Vector3(rng.randf_range(-0.04, 0.04), 0, 1.0 if rng.randf() < 0.7 else -1.0)
			Details.car(k, c, facing, CAR_COLOURS[rng.randi() % CAR_COLOURS.size()], rng)
	for x: float in [x0 + 7.0, (x0 + x1) * 0.5, x1 - 7.0]:
		Details.lamp_post(k, Vector3(x, 0.13, back + 0.5), Vector3(0, 0, -1), 5.0)
	var sx := -96.0
	while sx < 96.0:
		if rng.randf() < 0.6:
			var facing := Vector3(1.0 if rng.randf() < 0.5 else -1.0, 0, 0)
			Details.car(k, Vector3(sx, 0.02, STREET_Z.y + 1.05), facing, CAR_COLOURS[rng.randi() % CAR_COLOURS.size()], rng)
		sx += rng.randf_range(7.0, 22.0)


## The town north of the ground (stadium_scenery.gd): houses along the street facing the ground, front gardens behind
## clipped hedges; a second row backing onto their gardens and a third across a back street; a church; farmhouses out
## in the fields with trees round them, lines of trees along the fields and woods on the hills. Outside the bake.
func _town() -> Kit:
	var k := Kit.new()
	var rng := RandomNumberGenerator.new()
	rng.seed = 4242
	var ground := func(x: float, z: float) -> float: return Scenery.height(_hills, x, z, LAND_FLAT)
	k.box_from(Vector3(-118.0, -0.02, -94.0), Vector3(118.0, 0.02, -88.0), "asphalt")
	# trees along the street's near pavement
	var tx := -122.0
	while tx < 122.0:
		if rng.randf() < 0.8:
			Scenery.tree(k, k, Vector3(tx, 0, STREET_Z.x + 1.0), rng.randf_range(7.0, 9.5), rng.randf_range(2.4, 3.0), rng, 9.0)
		tx += rng.randf_range(12.0, 17.0)
	_car_park(k, rng)
	var rows := [[STREET_Z.y - 7.3, 0.0, true], [-86.0, PI, true], [-98.0, 0.0, false]]
	for r in rows.size():
		var row: Array = rows[r]
		var front: float = row[0]
		var yaw: float = row[1]
		var x := -112.0 + rng.randf_range(0.0, 6.0)
		while x < 106.0:
			var w := rng.randf_range(6.5, 9.5)
			var d := rng.randf_range(7.0, 8.5)
			var eaves := 5.4 if rng.randf() < 0.75 else 3.0
			var cz := front - d * 0.5 if yaw == 0.0 else front + d * 0.5
			var c := Vector3(x + w * 0.5, 0, cz)
			c.y = ground.call(c.x, c.z)
			Scenery.house(k, c, Vector3(w, eaves, d), yaw, rng, bool(row[2]))
			if r == 0:
				Scenery.hedge(k, k, Vector3(x - 0.8, 0, STREET_Z.y - 2.3), Vector3(x + w + 0.8, 0, STREET_Z.y - 2.3), 0.9, 0.6, rng)
			if rng.randf() < 0.5:
				var back := -1.0 if yaw == 0.0 else 1.0
				var t := Vector3(x + rng.randf_range(0.0, w), 0, cz + back * (d * 0.5 + rng.randf_range(3.5, 7.5)))
				t.y = ground.call(t.x, t.z)
				Scenery.tree(k, k, t, rng.randf_range(6.0, 10.0), rng.randf_range(2.2, 3.4), rng, 8.0)
			x += w + rng.randf_range(2.5, 5.5)
	Scenery.church(k, Vector3(-62.0, ground.call(-62.0, -125.0), -125.0), 0.3)
	for i in 9:
		var an := rng.randf_range(-PI * 0.95, -PI * 0.05)
		var p := Vector3(cos(an), 0, sin(an)) * rng.randf_range(200.0, 560.0)
		p.y = ground.call(p.x, p.z) - 1.0
		Scenery.house(k, p, Vector3(rng.randf_range(9.0, 13.0), 6.0, rng.randf_range(7.0, 9.0)), rng.randf() * TAU, rng, false)
		for j in 3:
			var t := p + Vector3(rng.randf_range(-16.0, 16.0), 0, rng.randf_range(-16.0, 16.0))
			t.y = ground.call(t.x, t.z) - 0.3
			Scenery.far_tree(k, t, rng.randf_range(8.0, 12.0), rng)
	var inside := func(p: Vector3) -> bool:
		return Vector2(p.x, p.z).length() > LAND_FLAT and absf(p.x) < LAND.end.x - 40.0 \
			and p.z > LAND.position.y + 40.0 and p.z < LAND.end.y - 40.0
	for i in 26:
		var an := rng.randf_range(-PI, PI * 0.15)
		var a := Vector3(cos(an), 0, sin(an)) * rng.randf_range(170.0, 650.0)
		var dir := Vector3.FORWARD.rotated(Vector3.UP, rng.randf() * TAU)
		var length := rng.randf_range(80.0, 240.0)
		var n := int(length / rng.randf_range(8.0, 13.0))
		for j in n:
			var p := a + dir * (length * j / n) + Vector3(rng.randf_range(-2.0, 2.0), 0, rng.randf_range(-2.0, 2.0))
			if inside.call(p):
				p.y = ground.call(p.x, p.z) - 0.3
				Scenery.far_tree(k, p, rng.randf_range(7.0, 13.0), rng)
	for i in 7:
		var an := rng.randf_range(-PI * 0.95, -PI * 0.05)
		var c := Vector3(cos(an), 0, sin(an)) * rng.randf_range(300.0, 680.0)
		for j in 28:
			var p := c + Vector3(rng.randf_range(-45.0, 45.0), 0, rng.randf_range(-30.0, 30.0))
			if inside.call(p):
				p.y = ground.call(p.x, p.z) - 0.3
				Scenery.far_tree(k, p, rng.randf_range(9.0, 15.0), rng)
	return k


# --- light --------------------------------------------------------------------------------------------------------

## The ground's lamps: the four floodlights, live in the evening (as the office's night lamps: group office_lamps,
## day_energy / evening_energy; the bake bakes their bounce into the evening light). And lights that are only in the
## evening's bake (bake_only: never live, so they cost nothing on screen): the lamps under the stand's roof and on the
## clubhouse's deck, the gate path's lamp posts, and the light from the clubhouse's windows on the grass. (Live, the
## six small lamps took about 3 ms a frame in the web build on a fast laptop, even lighting only the people.) Answers
## how many.
func _lamps(root: Node3D) -> int:
	var lights := Node3D.new()
	lights.name = "Lights"
	root.add_child(lights)
	lights.owner = root
	var n := 0
	for i in MASTS.size():
		var m: Vector2 = MASTS[i]
		var top := Vector3(m.x, MAST_H - 0.4, m.y)
		var aim := _mast_aim(m)
		var s := SpotLight3D.new()
		s.name = "floodlight_%d" % (i + 1)
		s.transform = Transform3D(Basis.looking_at(aim - top, Vector3.UP), top)
		s.spot_range = 46.0
		s.spot_angle = 42.0
		s.spot_angle_attenuation = 0.9
		s.spot_attenuation = 0.6
		s.light_color = Color(1.0, 0.97, 0.9)
		_evening_only(s, 9.0)
		s.set_meta("evening_live", FLOOD_LIVE)
		lights.add_child(s)
		s.owner = root
		n += 1
	for x: float in [-6.5, 0.0, 6.5]:
		var o := OmniLight3D.new()
		o.name = "stand_lamp_%d" % n
		o.position = Vector3(x, ROOF_Y.y - 0.5, STAND_FRONT - ROW_D * 2.0)
		o.omni_range = 7.5
		o.omni_attenuation = 1.2
		o.light_color = Color(1.0, 0.95, 0.86)
		_bake_only(o, 1.4)
		lights.add_child(o)
		o.owner = root
		n += 1
	for x: float in [20.0, 24.4, 27.4]:
		var o := OmniLight3D.new()
		o.name = "deck_lamp_%d" % n
		o.position = Vector3(x, 2.75, CLUB.end.y + 0.5)
		o.omni_range = 6.0
		o.omni_attenuation = 1.4
		o.light_color = Color(1.0, 0.8, 0.55)
		_bake_only(o, 1.6)
		lights.add_child(o)
		o.owner = root
		n += 1
	for z: float in [-5.0, 4.0, 13.0]:   # under the lanterns of the gate path's lamp posts (Details.lamp_post)
		var o := OmniLight3D.new()
		o.name = "path_lamp_%d" % n
		o.position = Vector3(GATE_PATH_X.x + 0.15, 3.75, z)
		o.omni_range = 8.0
		o.omni_attenuation = 1.0
		o.light_color = Color(1.0, 0.86, 0.66)
		_bake_only(o, 4.0)
		lights.add_child(o)
		o.owner = root
		n += 1
	# no live warm lamps: each omni light needs its own shader variants for whatever it reaches (the people, and the
	# parts that reach across the whole ground), built at its first frame (a stall as the evening starts on phones and
	# the web) and drawn every frame after. The lamps' warm light on the grass is the app's (the layout's pools,
	# _layout_lights); on the rest it is in the evening's bake (the deck's and the path's lamps above).
	# the lit rooms' light through the windows: on the west side, toward the pitch, and at the back
	var x0 := CLUB.position.x
	var z0 := CLUB.position.y
	for w: Array in [[Vector3(x0 - 0.15, 1.95, -16.5), Vector3.LEFT], [Vector3(x0 - 0.15, 1.95, -13.9), Vector3.LEFT],
			[Vector3(20.7, 1.95, z0 - 0.15), Vector3.FORWARD], [Vector3(24.7, 1.95, z0 - 0.15), Vector3.FORWARD]]:
		var s := SpotLight3D.new()
		s.name = "window_light_%d" % n
		var at: Vector3 = w[0]
		var out: Vector3 = w[1]
		s.transform = Transform3D(Basis.looking_at(out - Vector3(0, 0.75, 0), Vector3.UP), at)
		s.spot_range = 6.5
		s.spot_angle = 58.0
		s.spot_angle_attenuation = 1.6
		s.spot_attenuation = 1.0
		s.light_color = Color(1.0, 0.78, 0.5)
		_bake_only(s, 2.4)
		lights.add_child(s)
		s.owner = root
		n += 1
	return n


func _evening_only(l: Light3D, energy: float) -> void:
	l.light_energy = 0.0
	l.light_cull_mask = ~LAMP_FREE_LAYER & 0xFFFFF
	l.light_bake_mode = Light3D.BAKE_DISABLED
	l.shadow_enabled = false
	l.light_specular = 0.4
	l.set_meta("day_energy", 0.0)
	l.set_meta("evening_energy", energy)
	l.add_to_group("office_lamps", true)
	l.visible = false


## A light only in the evening's bake (addons/office_tools: meta bake_only): its light and shadows go into the
## evening's lightmap and probes; it is never in office_lamps, so it stays off on screen.
func _bake_only(l: Light3D, energy: float) -> void:
	l.light_energy = 0.0
	l.light_bake_mode = Light3D.BAKE_STATIC
	l.shadow_enabled = true
	l.set_meta("day_energy", 0.0)
	l.set_meta("evening_energy", energy)
	l.set_meta("bake_only", true)
	l.visible = false


## The LightmapGI with a bake per time of day (addons/office_tools bakes them; EveningCycle swaps them), as
## tools/build_floors.gd sets it up for the office, with the bake's key (BakeKey) as meta bake_key. When `scene` (the
## ground this run replaces) has a bake stored with the same key, and both bakes are there, it keeps them. Returns
## what changed: [] when it kept them, else the parts of the key that differ ("no key": that ground had no bake with
## a key) or "no bake files".
func _lightmap(root: Node3D, scene: String) -> Array[String]:
	var lm := LightmapGI.new()
	lm.name = "LightmapGI"
	lm.quality = LightmapGI.BAKE_QUALITY_HIGH
	lm.bounces = 3
	lm.bounce_indirect_energy = 1.0
	lm.directional = false   # the sun is live (its direct light and shadows); the bake holds the sky and the bounces,
	# which need no direction: a quarter of the size of a directional bake (one layer, not four)
	lm.interior = false
	lm.use_denoiser = true
	lm.denoiser_strength = 0.1
	lm.environment_mode = LightmapGI.ENVIRONMENT_MODE_CUSTOM_COLOR
	var env := _layout_environment()
	var sky_day := _sky_mean(env, "day")
	lm.environment_custom_color = Color(sky_day[0], sky_day[1], sky_day[2])
	lm.environment_custom_energy = 1.0
	lm.texel_scale = 1.0
	lm.max_texture_size = 4096
	lm.generate_probes_subdiv = LightmapGI.GENERATE_PROBES_SUBDIV_8
	var variants := {}
	var sun := _light("sun")
	for v in ["day", "evening"]:
		var st: Dictionary = sun[v]
		var dir := (_v3(sun["target"]) - _v3(sun["position"])).normalized()
		var tint := _tint()
		var col := Color.html(String(st["colour"])) * tint
		variants[v] = {"lamps": v, "sky_energy": 1.0, "sky_colour": _sky_mean(env, v),
			"sun": {"direction": [dir.x, dir.y, dir.z], "colour": col.to_html(false), "energy": float(st["intensity"]) / PI}}
	lm.set_meta("bake_variants", variants)
	# the lightmaps as Basis Universal HDR (addons/office_tools): the GPU's own compressed HDR format at load, 1 byte
	# a texel, or RGBE9995 (4 bytes) on a GPU without one, where a lightmap compressed at import becomes half floats
	lm.set_meta("lightmap_basis", true)
	root.add_child(lm)
	lm.owner = root
	var key := BakeKey.of(root)
	lm.set_meta("bake_key", key)
	var changed := BakeKey.changed(_baked_key(scene), key)
	var day := OUT.path_join("ground.lmbake")
	var evening := OUT.path_join("ground_evening.lmbake")
	if changed.is_empty() and not (ResourceLoader.exists(day) and ResourceLoader.exists(evening)):
		changed.append("no bake files")
	if changed.is_empty():
		lm.light_data = load(day) as LightmapGIData
		lm.set_meta("evening_data", load(evening))
	return changed


## The key stored with the bake of the ground at `scene` (its LightmapGI's meta bake_key, read from the file without
## building the scene): {} when there is no such ground, or it has no bake or no key.
static func _baked_key(scene: String) -> Dictionary:
	if not ResourceLoader.exists(scene):
		return {}
	var ps := ResourceLoader.load(scene, "PackedScene", ResourceLoader.CACHE_MODE_IGNORE_DEEP) as PackedScene
	if ps == null:
		return {}
	var st := ps.get_state()
	for i in st.get_node_count():
		if st.get_node_type(i) != &"LightmapGI":
			continue
		var baked := false
		var key := {}
		for k in st.get_node_property_count(i):
			var v: Variant = st.get_node_property_value(i, k)
			match String(st.get_node_property_name(i, k)):
				"light_data":
					baked = v is LightmapGIData
				"metadata/bake_key":
					if v is Dictionary:
						key = v
		return key if baked else {}
	return {}


# --- the layout ---------------------------------------------------------------------------------------------------

func _layout() -> Dictionary:
	return {
		"id": "soccer_stadium",
		"name": "Club ground",
		"units": "m",
		"axes": "+X east along the pitch (toward goal B), +Z south toward the main camera, +Y up; the centre spot is the origin",
		"generator": "client/tools/build_stadium.gd (the place kit, client/tools/place_kit.gd); do not edit by hand",
		"navigation": "stadium/navigation.json",
		"match_area": {
			"sport": "soccer",
			"centre": [0, 0, 0],
			"size": [PITCH.x, PITCH.y],
			"yaw": 0,
			"goal": {"width": GOAL.x, "height": GOAL.y, "depth": GOAL.z},
			"penalty_area": [PEN_AREA.x, PEN_AREA.y],
			"goal_area": [GOAL_AREA.x, GOAL_AREA.y],
			"penalty_spot": PEN_SPOT,
			"centre_circle": CIRCLE_R,
			"line_width": LINE_W,
			"run_off": RUN_OFF,
			"camera": "broadcast",
		},
		"seats": _seats(),
		"rooms": _rooms(),
		"signs": [
			_sign("scoreboard", "scoreboard", _scoreboard_sign(), "the scoreboard on the stand's roof: the world's name, the teams and the score"),
			_sign("club_name", "club_name", _club_sign(), "the name board on the clubhouse's roof: the world's name"),
		],
		"cameras": _cameras(),
		"lights": _layout_lights(),
		"environment": _environment(),
	}


func _sign(id: String, kind: String, s: Dictionary, what: String) -> Dictionary:
	var c: Vector3 = s["centre"]
	var size: Vector2 = s["size"]
	return {"id": id, "kind": kind, "content": what, "position": _a(c), "rotation": [0, 0, 0, 1],
		"size": [size.x, size.y], "normal": [0, 0, 1]}


## The places people take: the stands' seats (fill_order: the middle of the front rows first, then the terrace, then
## the rest), the dugouts' seats, the warm-up spots and the clubhouse's deck.
func _seats() -> Array:
	var stand: Array = []
	for i in ROWS:
		var zc := STAND_FRONT - ROW_D * i - ROW_D * 0.5
		var y := ROW0_Y + ROW_RISE * i
		for s in range(1, SEATS_PER_ROW, 2):
			var x := _seat_x(s)
			stand.append({"id": "stand_r%d_s%02d" % [i + 1, s], "group": "stands", "position": _a(Vector3(x, y, zc)),
				"facing": 0.0, "pose": "sit", "_rank": i * 2.2 + absf(x) / 1.1})
	for i in TERR_ROWS:
		var xs := TERR_FRONT - TERR_ROW_D * i - TERR_ROW_D * 0.5
		var y := TERR_ROW0_Y + TERR_RISE * i
		for j in 7:
			var z := -4.5 + 1.5 * j
			stand.append({"id": "terrace_r%d_s%d" % [i + 1, j + 1], "group": "stands",
				"position": _a(Vector3(xs - 0.02, y, z)), "facing": PI / 2.0, "pose": "sit",
				"_rank": 7.5 + i * 2.2 + absf(z) / 1.1})
	stand.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		return float(a["_rank"]) < float(b["_rank"]) or (float(a["_rank"]) == float(b["_rank"]) and String(a["id"]) < String(b["id"])))
	var out: Array = []
	for n in stand.size():
		var st: Dictionary = stand[n]
		st.erase("_rank")
		st["fill_order"] = n
		st["floor"] = "ground"
		out.append(st)
	for side: float in [-1.0, 1.0]:
		var spots := _bench_spots(side)
		for i in spots.size():
			out.append({"id": "%s_%d" % ["bench_home" if side < 0.0 else "bench_away", i + 1], "floor": "ground",
				"group": "bench_home" if side < 0.0 else "bench_away", "position": _a(spots[i] + Vector3(0, 0.06, 0)),
				"facing": 0.0, "pose": "sit"})
	var w := 0
	for x: float in [18.4, 20.0, 21.6]:
		for z: float in [-3.2, -0.4, 2.4, 5.2]:
			w += 1
			out.append({"id": "warmup_%d" % w, "floor": "ground", "group": "warmup", "position": _a(Vector3(x, 0, z)),
				"facing": -PI / 2.0, "pose": "stand"})
	for i in CLUB_SPOTS.size():
		var cs: Array = CLUB_SPOTS[i]
		out.append({"id": "clubhouse_%d" % (i + 1), "floor": "ground", "group": "clubhouse", "position": _a(cs[0]),
			"facing": snappedf(float(cs[1]), 0.0001), "pose": String(cs[2])})
	return out


func _rooms() -> Array:
	var gx := PITCH.x / 2.0 + RUN_OFF
	var gz := PITCH.y / 2.0 + RUN_OFF
	var zback := STAND_FRONT - ROW_D * ROWS
	return [
		{"id": "pitch", "floor": "ground", "purpose": "pitch", "bounds": [[-gx, 0, -gz], [gx, 3, gz]]},
		{"id": "stand", "floor": "ground", "purpose": "stands", "bounds": [[-STAND_X, 0, zback - 0.3], [STAND_X, ROOF_Y.x, STAND_FRONT]]},
		{"id": "terrace", "floor": "ground", "purpose": "stands",
			"bounds": [[TERR_FRONT - TERR_ROW_D * TERR_ROWS, 0, -TERR_Z], [TERR_FRONT, 2.2, TERR_Z]]},
		{"id": "bench_home", "floor": "ground", "purpose": "bench",
			"bounds": [[-DUGOUT_X - DUGOUT_W / 2.0, 0, DUGOUT_Z.x], [-DUGOUT_X + DUGOUT_W / 2.0, 2.2, DUGOUT_Z.y]]},
		{"id": "bench_away", "floor": "ground", "purpose": "bench",
			"bounds": [[DUGOUT_X - DUGOUT_W / 2.0, 0, DUGOUT_Z.x], [DUGOUT_X + DUGOUT_W / 2.0, 2.2, DUGOUT_Z.y]]},
		{"id": "warmup", "floor": "ground", "purpose": "warmup",
			"bounds": [[WARMUP.position.x, 0, WARMUP.position.y], [WARMUP.end.x, 2.5, WARMUP.end.y]]},
		{"id": "clubhouse", "floor": "ground", "purpose": "clubhouse",
			"bounds": [[CLUB.position.x, 0, CLUB.position.y], [CLUB.end.x, CLUB_FLOOR + CLUB_WALL + 1.6, DECK_Z]]},
		{"id": "shop", "floor": "ground", "purpose": "shop",
			"bounds": [[KIOSK_X.x - 0.4, 0, CLUB.end.y - 1.5], [KIOSK_X.y + 0.4, 2.8, CLUB.end.y + 1.1]]},
		{"id": "board", "floor": "ground", "purpose": "board",
			"bounds": [[BOARD_X.x - 0.3, 0, CLUB.end.y - 0.3], [BOARD_X.y + 0.3, 2.5, CLUB.end.y + 0.9]]},
		{"id": "standing", "floor": "ground", "purpose": "standing",
			"bounds": [[STANDING.position.x, 0, STANDING.position.y], [STANDING.end.x, 2.0, STANDING.end.y]]},
	]


## The cameras: the overview (default), the phone's, TV's, and the views (a "view": the HUD's camera button and C
## go through them in this order).
func _cameras() -> Array:
	return [
		# the openings look past the near floodlight mast (south-east corner): it stays at the picture's edge
		_cam("default", Vector3(18.0, 0.5, -8.0), 35.0, 26.0, 55.0, 22.0, {"view": "overview", "name": "Overview",
			"purpose": "desktop and laptop screens: the clubhouse's side of the ground from the south-east, close "
				+ "enough to see people (the stand, the benches, the warm-up and the clubhouse's terrace); the west "
				+ "end of the pitch is out of the picture until the camera is turned or zoomed out"}),
		# a phone held sideways sees it closer (dist_mul): its screen is low, so its people would be small
		_cam("phone", Vector3(18.5, 0.5, -4.0), -30.0, 36.0, 44.0, 34.0, {"portrait_fov": 42.0,
			"dist_mul": {"landscape": 0.62, "portrait": 0.945},
			"purpose": "phones and narrow windows: the clubhouse, its terrace and the warm-up from the south-west, "
				+ "close enough to see people; the pitch is a drag, a pinch or a pan away"}),
		_cam("tv", Vector3(3.0, 0.6, -3.8), 12.0, 33.0, 88.0, 22.0, {"purpose": "TV mode: the whole ground, fitted"}),
		_cam("tv_tall", Vector3(3.4, 0.6, -3.4), 10.0, 46.0, 84.0, 40.0, {"purpose": "TV mode on a tall screen"}),
		{"id": "broadcast", "view": "broadcast", "name": "Broadcast", "position": [0.0, 15.0, 36.0],
			"target": [0.0, 0.2, -13.8], "fov": 30.0, "near": 0.5, "far": 1500.0,
			"purpose": "the match as TV shows it: from high above the near touchline's middle, both goals, the stand and its "
				+ "scoreboard behind"},
		{"id": "broadcast_phone", "position": [0.0, 27.0, 34.0], "target": [0.0, 0.0, -14.1], "fov": 44.0,
			"near": 0.5, "far": 1500.0, "purpose": "the broadcast view on a phone: the pitch's middle, the stand and its "
				+ "scoreboard below the HUD"},
		_cam("stands", Vector3(0.0, 1.6, -15.5), 6.0, 20.0, 22.0, 30.0, {"view": "stands", "name": "The stand"}),
		_cam("bench", Vector3(0.0, 0.9, -12.5), -4.0, 18.0, 17.0, 32.0, {"view": "bench", "name": "The benches"}),
		_cam("warmup", Vector3(20.2, 0.9, 2.0), 32.0, 26.0, 24.0, 30.0, {"view": "warmup", "name": "Warm-up"}),
		_cam("clubhouse", Vector3(23.2, 1.5, -10.9), 24.0, 20.0, 22.0, 30.0, {"view": "clubhouse", "name": "The clubhouse"}),
	]


## A camera looking at `target` from `dist` metres away, turned `yaw_deg` from +Z toward +X and `pitch_deg` above
## the ground.
func _cam(id: String, target: Vector3, yaw_deg: float, pitch_deg: float, dist: float, fov: float, extra: Dictionary) -> Dictionary:
	var yaw := deg_to_rad(yaw_deg)
	var pitch := deg_to_rad(pitch_deg)
	var dir := Vector3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch))
	var c := {"id": id, "position": _a(target + dir * dist), "target": _a(target), "fov": fov, "near": 0.5, "far": 1500.0}
	c.merge(extra)
	return c


func _light(id: String) -> Dictionary:
	for l: Dictionary in _layout_lights():
		if String(l["id"]) == id:
			return l
	return {}


## The light the client draws live (EveningCycle): the sun (moonlight in the evening), a fill from the north-east,
## and the sky's hemisphere light. The warm pools the club's lamps throw on the grass in the evening (type pool: the
## lamp's foot, its reach and its strength; the app draws them in its rough grass, RoughGrass): under the gate path's
## lanterns, round the terrace's string lights and the tea hut's hatch, by the deck and by the bike rack. And the
## club's warm lamps in the evening that light the people and the terrace, and the night spots that light the small
## parts on their own layers (NIGHT) (type spot, SPOTS; the app's ClubLamps).
func _layout_lights() -> Array:
	var out: Array = [
		{"id": "sun", "type": "directional", "position": [-50.0, 34.0, 44.0], "target": [0, 0, 0],
			"day": {"colour": "#ffe8c6", "intensity": 4.6}, "evening": {"colour": "#9fb4ff", "intensity": 0.6},
			"evening_live": {"colour": "#bccaff", "intensity": 2.4}},
		{"id": "window_fill", "type": "directional", "position": [30.0, 18.0, -28.0], "target": [0, 0, 0],
			"day": {"colour": "#d6e6ff", "intensity": 0.55}, "evening": {"colour": "#5a6aa8", "intensity": 0.22},
			"evening_live": {"colour": "#9aaae4", "intensity": 1.15}},
		{"id": "sky", "type": "hemisphere", "day": {"colour": "#d8e8f6", "ground_colour": "#58733a", "intensity": 0.5},
			"evening": {"colour": "#4a5a96", "ground_colour": "#161c10", "intensity": 0.32},
			"evening_live": {"colour": "#8898ce", "ground_colour": "#323c2c", "intensity": 0.9}},
	]
	for pl: Array in POOLS:
		var at: Vector2 = pl[1]
		out.append({"id": "pool_%s" % pl[0], "type": "pool", "position": [snappedf(at.x, 0.01), 0.0, snappedf(at.y, 0.01)],
			"range": pl[2], "evening": {"intensity": pl[3]}})
	for sp: Array in SPOTS:
		var at: Vector3 = sp[1]
		var to: Vector3 = sp[2]
		out.append({"id": sp[0], "type": "spot", "position": [snappedf(at.x, 0.01), snappedf(at.y, 0.01), snappedf(at.z, 0.01)],
			"target": [snappedf(to.x, 0.01), snappedf(to.y, 0.01), snappedf(to.z, 0.01)], "range": sp[3], "angle": sp[4],
			"colour": "#ffc98c", "day": {"intensity": 0.0}, "evening": {"intensity": sp[5]}})
		if sp.size() > 6:
			out[out.size() - 1]["attenuation"] = sp[6]
		if sp.size() > 7:
			out[out.size() - 1]["angle_attenuation"] = sp[7]
		if sp.size() > 8:
			out[out.size() - 1]["layers"] = sp[8]
	return out


## The look as the layout has it (_layout_environment), with where the sky file's sun is (SkySun: its brightest spot,
## [u, v] in the picture): the world turns its sky so that sun stands where the light `sun` comes from (WorldSky).
func _environment() -> Dictionary:
	var env := _layout_environment()
	var hd: Dictionary = env["hdri"]
	hd["sun"] = SkySun.find(PACK.path_join("assets/hdris/%s_1k.exr" % String(hd["slug"])))
	return env


## The look (EveningCycle): an outdoor HDRI for the ambient light and reflections, a sky behind the land (blue by
## day, dusk in the evening), haze that thickens toward the hills, glow for the floodlights and the LED boards.
func _layout_environment() -> Dictionary:
	return {
		"hdri": {"slug": "kloofendal_48d_partly_cloudy_puresky", "source": "Poly Haven (CC0)", "intensity": 0.32,
			"evening_scale": {"objects": 0.3, "live": 0.62}},
		"renderer": {"exposure": 1.0},
		"bloom": {"day": [0.16, 0.4, 1.9], "evening": [0.62, 0.55, 0.9]},
		"grade": {"vignette": 0.2, "vignette_evening_add": 0.1, "tint": [1.02, 1.0, 0.97]},
		"background": {"stops": [0, 0.55, 1], "day": ["#5d9bd8", "#a7cdee", "#e4eef3"],
			"evening": ["#0d1330", "#2a2752", "#6a3d58"]},
		"fog": {"near": 80.0, "far": 1000.0, "day": "#c4d6e6", "evening": "#262441"},
		"evening": {"ease_rate_per_s": 2.2},
	}


func _tint() -> Color:
	var t: Array = _layout_environment()["grade"]["tint"]
	return Color(t[0], t[1], t[2])


## The bake's sky colour at this time of day: the HDRI's mean at the layout's intensity plus the hemisphere light, as
## tools/build_floors.gd works it out for the office.
func _sky_mean(env: Dictionary, variant: String) -> Array:
	var hd: Dictionary = env["hdri"]
	var k := float(hd["intensity"])
	if variant == "evening":
		k *= float(hd["evening_scale"]["objects"])
	var c := _hdri_mean(String(hd["slug"])) * k
	var sky := _light("sky")
	var st: Dictionary = sky[variant]
	var top := Color.html(String(st["colour"])).srgb_to_linear()
	var bottom := Color.html(String(st["ground_colour"])).srgb_to_linear()
	var e := float(st["intensity"]) / PI
	c += Vector3(top.r + bottom.r, top.g + bottom.g, top.b + bottom.b) * 0.5 * e
	var t := _tint()
	c *= Vector3(t.r, t.g, t.b)
	return [snappedf(c.x, 0.0001), snappedf(c.y, 0.0001), snappedf(c.z, 0.0001)]


var _hdri_cache := {}


func _hdri_mean(slug: String) -> Vector3:
	if _hdri_cache.has(slug):
		return _hdri_cache[slug]
	var m := Vector3.ZERO
	var path := ProjectSettings.globalize_path(PACK.path_join("assets/hdris/%s_1k.exr" % slug))
	var img := Image.load_from_file(path) if FileAccess.file_exists(path) else null
	if img != null and not img.is_empty():
		img.convert(Image.FORMAT_RGBF)
		var w := img.get_width()
		var h := img.get_height()
		var ws := 0.0
		for y in range(0, h, 2):
			var wt := cos((float(y) + 0.5) / h * PI - PI / 2.0)
			for x in range(0, w, 2):
				var p := img.get_pixel(x, y)
				m += Vector3(p.r, p.g, p.b) * wt
				ws += wt
		m /= ws
	_hdri_cache[slug] = m
	return m


# --- walking ------------------------------------------------------------------------------------------------------

## The walking graph: the far walkway, the stand's aisles and rows, the west walkway and the terrace's rows, the way
## to the deck, the deck, the warm-up spots, the gate path, the near side's walkway (to the standing room) and the
## dugouts.
func _navigation() -> Dictionary:
	var nodes: Array = []
	var edges: Array = []
	var ids := {}
	var add := func(id: String, p: Vector3) -> void:
		ids[id] = p
		nodes.append({"id": id, "position": _a(p)})
	var link := func(a: String, b: String) -> void:
		edges.append([a, b])
	# the far walkway
	var walk: Array[String] = []
	var xs := [-17.6, -14.0, -10.05, -7.0, -5.0, -2.0, 0.0, 2.0, 5.0, 7.0, 10.05, 14.0, 17.8]
	for x: float in xs:
		var id := "walk_%s" % _n(x)
		add.call(id, Vector3(x, 0, WALK_LINE_Z))
		if not walk.is_empty():
			link.call(walk[walk.size() - 1], id)
		walk.append(id)
	# the stand: an aisle at each end up the rows, each row along its seats
	for s: float in [-1.0, 1.0]:
		var ax := s * (STAND_X - 0.45)
		var below := "walk_%s" % _n(s * 10.05)
		for i in ROWS:
			var zc := STAND_FRONT - ROW_D * i - ROW_D * 0.5
			var y := ROW0_Y + ROW_RISE * i
			var id := "aisle_%s_r%d" % ["w" if s < 0.0 else "e", i + 1]
			add.call(id, Vector3(ax, y, zc))
			link.call(below, id)
			below = id
	for i in ROWS:
		var zc := STAND_FRONT - ROW_D * i - ROW_D * 0.5
		var y := ROW0_Y + ROW_RISE * i
		var prev := "aisle_w_r%d" % (i + 1)
		for s in range(1, SEATS_PER_ROW, 2):
			var id := "stand_r%d_s%02d" % [i + 1, s]
			add.call(id, Vector3(_seat_x(s), y, zc))
			link.call(prev, id)
			prev = id
		link.call(prev, "aisle_e_r%d" % (i + 1))
	# the west walkway and the terrace
	var west: Array[String] = ["walk_-17.6"]
	for z: float in [-10.5, -7.0, -4.5, -1.5, 1.5, 4.5, 7.0]:
		var id := "west_%s" % _n(z)
		add.call(id, Vector3(TERR_FRONT + 0.6, 0, z))
		link.call(west[west.size() - 1], id)
		west.append(id)
	for i in TERR_ROWS:
		var xs2 := TERR_FRONT - TERR_ROW_D * i - TERR_ROW_D * 0.5
		var y := TERR_ROW0_Y + TERR_RISE * i
		for j in 7:
			var z := -4.5 + 1.5 * j
			var id := "terrace_r%d_s%d" % [i + 1, j + 1]
			add.call(id, Vector3(xs2 - 0.02, y, z))
			if j > 0:
				link.call("terrace_r%d_s%d" % [i + 1, j], id)
			if i == 0 and j in [0, 2, 4, 6]:
				link.call(id, "west_%s" % _n(z))
			elif i > 0 and j in [0, 6]:
				link.call(id, "terrace_r%d_s%d" % [i, j + 1])
	# the way to the deck, the deck, the steps down to the gate path
	add.call("east_1", Vector3(17.8, 0, -10.7))
	add.call("east_2", Vector3(17.8, 0, -8.0))
	link.call("walk_17.8", "east_1")
	link.call("east_1", "east_2")
	var deck: Array[String] = []
	for x: float in [18.9, 20.3, 21.6, 23.0, 24.4, 26.0, 27.2, 28.0]:
		var id := "deck_%s" % _n(x)
		add.call(id, Vector3(x, CLUB_FLOOR, DECK_LINE_Z))
		if not deck.is_empty():
			link.call(deck[deck.size() - 1], id)
		deck.append(id)
	link.call("east_1", "deck_18.9")
	add.call("deck_steps", Vector3(27.2, 0.1, DECK_Z + 0.2))
	link.call("deck_27.2", "deck_steps")
	var gate: Array[String] = ["deck_steps"]
	for z: float in [-8.7, -4.0, -0.4, 2.4, 5.2, 9.0, 13.0, 17.5]:
		var id := "gate_%s" % _n(z)
		add.call(id, Vector3((GATE_PATH_X.x + GATE_PATH_X.y) * 0.5, 0, z))
		link.call(gate[gate.size() - 1], id)
		gate.append(id)
	# the warm-up area: its spots in a grid, joined to the way to the deck and to the gate path
	var grid := {}
	var wx := [18.4, 20.0, 21.6]
	var wz := [-3.2, -0.4, 2.4, 5.2]
	var w := 0
	for x: float in wx:
		for z: float in wz:
			w += 1
			grid[Vector2(x, z)] = "warmup_%d" % w
			add.call("warmup_%d" % w, Vector3(x, 0, z))
	for xi in wx.size():
		for zi in wz.size():
			var id: String = grid[Vector2(wx[xi], wz[zi])]
			if xi + 1 < wx.size():
				link.call(id, grid[Vector2(wx[xi + 1], wz[zi])])
			if zi + 1 < wz.size():
				link.call(id, grid[Vector2(wx[xi], wz[zi + 1])])
	link.call("east_2", grid[Vector2(18.4, -3.2)])
	link.call(grid[Vector2(21.6, -0.4)], "gate_-0.4")
	link.call(grid[Vector2(21.6, 5.2)], "gate_5.2")
	# the near side: a walkway behind the near rail, from the west walkway round to the gate path and the warm-up
	# area, for the standing room (its spots step off it)
	var near_way: Array[String] = ["west_7.0"]
	for x: float in [-17.3, -14.0, -10.0, -6.0, -2.0, 2.0, 6.0, 10.0, 14.0, 17.3]:
		var id := "near_%s" % _n(x)
		add.call(id, Vector3(x, 0, NEAR_LINE_Z))
		link.call(near_way[near_way.size() - 1], id)
		near_way.append(id)
	link.call("near_17.3", "gate_13.0")
	link.call("near_17.3", grid[Vector2(18.4, 5.2)])
	# the dugouts: their seats in a line, entered at both ends from the walkway
	for side: float in [-1.0, 1.0]:
		var name := "bench_home" if side < 0.0 else "bench_away"
		var spots := _bench_spots(side)
		var prev := ""
		for i in spots.size():
			var id := "%s_%d" % [name, i + 1]
			add.call(id, spots[i] + Vector3(0, 0.06, 0))
			if not prev.is_empty():
				link.call(prev, id)
			prev = id
		var cx := side * DUGOUT_X
		for e: float in [-1.0, 1.0]:
			var id := "%s_end_%s" % [name, "w" if e < 0.0 else "e"]
			add.call(id, Vector3(cx + e * (DUGOUT_W / 2.0 + 0.35), 0, DUGOUT_Z.x + 0.5))
			link.call(id, "%s_%d" % [name, 1 if e < 0.0 else spots.size()])
			var near := ""
			var best := INF
			for wid: String in walk:
				var d := (ids[wid] as Vector3).distance_to(ids[id])
				if d < best:
					best = d
					near = wid
			link.call(id, near)
	# the clubhouse's places on the deck: joined to the nearest deck node
	for i in CLUB_SPOTS.size():
		var p: Vector3 = CLUB_SPOTS[i][0]
		var id := "clubhouse_%d" % (i + 1)
		add.call(id, p)
		var near := ""
		var best := INF
		for did: String in deck:
			var d := (ids[did] as Vector3).distance_to(p)
			if d < best:
				best = d
				near = did
		link.call(id, near)
	return {
		"id": "soccer_stadium",
		"units": "m",
		"method": "a waypoint graph searched with A* (OfficeNav): a point off the graph steps to its nearest node",
		"graph": {"nodes": nodes, "edges": edges},
	}


# --- helpers ------------------------------------------------------------------------------------------------------

static func _a(v: Vector3) -> Array:
	return [snappedf(v.x, 0.001), snappedf(v.y, 0.001), snappedf(v.z, 0.001)]


static func _v3(a: Variant) -> Vector3:
	return Vector3(a[0], a[1], a[2])


static func _n(x: float) -> String:
	return str(snappedf(x, 0.1))


func _write_json(path: String, data: Dictionary) -> void:
	var f := FileAccess.open(path, FileAccess.WRITE)
	f.store_string(JSON.stringify(data, "  ", false) + "\n")
	f.close()
