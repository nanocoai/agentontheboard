extends SceneTree
## Builds the padel pack's club (packs/padel/club/) from code: two courts (blue turf with a sand speckle, lines, the
## net on round posts, glass walls with their edges and a soft reflection, wire mesh, black frames, LED floodlights,
## the club's name printed on the back glass), the terrace lounge under string lights on poles (sofas, armchairs, the
## front row of tables with parasols, rugs, lanterns, plants), the clubhouse (plaster walls, a tiled roof with eaves,
## a glass front onto the bar inside, a door, the club's sign) with the outdoor bar along its side, the club corner (the
## shop kiosk and the club board), benches by the courts, the fence with hedges and its gate, herringbone paths, and
## the grounds: an island of grass ringed by trees of three kinds. It writes the textures it draws (tools/padel_art.gd
## and tools/stadium_art.gd: the turf, the grass's grain, the lines' and the paints' and the fabric's grains, the glass,
## the leaves' sprays and the hedge, the lit rooms, the wire mesh, the net, the lamps' glow) and Grass005's runtime
## maps, the materials, one mesh per material (with lightmap UVs), the trees' and plants' leaf cards (tools/
## stadium_scenery.gd: lit by the light probes, not baked; in parts by where they stand, as the Mobile and
## Compatibility renderers light a mesh with at most 8 omni and 8 spot lights), the floor scene club.tscn (lights, the
## lamps' glows, a LightmapGI with one bake per time of day, its lightmaps stored as Basis Universal HDR, a reflection
## probe), and the layout's details (layout.json: seats, rooms, signs, cameras, the look) and walking routes
## (navigation.json). Scenes hold no scripts (packs are data-only). The CC0 inputs (the sky; the deck, the paving, the
## plaster, the roof tiles, the herringbone paths, painted steel, linen, bark and earth through tools/bake_assets.gd;
## Grass005 and a tree's leaves read here) come from sources.json, at 1K as the office's materials (bark and earth at
## 512).
##   node packs/tools/fetch-sources.mjs packs/padel/sources.json
##   Godot --headless --path client --script res://tools/bake_assets.gd -- --pack=padel
##   Godot --headless --path client --script res://tools/build_padel_club.gd -- --textures
##   Godot --headless --path client --import
##   Godot --headless --path client --script res://tools/build_padel_club.gd
##   Godot --headless --path client --import
## Then bake the light with the editor (addons/office_tools: one bake per time of day). It needs a GPU, or Mesa's
## software Vulkan on a virtual screen (no window on the real screen):
##   Godot --editor --path client -- --bake-lightmaps=res://packs/padel/club/club.tscn
## `-- --routes` writes only layout.json and navigation.json (the scene and its baked light stay as they are).
## The output is deterministic: the same code writes the same files.

const PACK := "res://packs/padel"
const OUT := "res://packs/padel/club"
const SkySun := preload("res://tools/sky_sun.gd")
const Art := preload("res://tools/stadium_art.gd")
const PadelArt := preload("res://tools/padel_art.gd")
const Kit := preload("res://tools/place_kit.gd")
const Scenery := preload("res://tools/stadium_scenery.gd")
## Grass005's zip and the tree's leaves (sources/, git-ignored: packs/tools/fetch-sources.mjs fetches them)
const GRASS_ZIP := PACK + "/sources/textures/grass005/Grass005_2K-JPG.zip"
const LEAVES_SRC := PACK + "/sources/images/island_tree_01_leaves/island_tree_01_leaves_"
## Grass005's runtime maps (CC0, written by --textures): colour, GL normal, ambient occlusion and roughness
const GRASS_MAPS := PACK + "/assets/textures/grass005/grass005_"
## The textures this tool draws (OUT/textures/<name>.png; a name ending in _normal is a normal map)
const DRAWN := ["turf", "line_grain", "grass_grain", "paint_grain", "fabric_grain", "glass", "wire", "net", "glow",
	"leaves", "hedge", "hedge_normal", "room"]

## The courts are this share of a real padel court (20 x 10 m, glass 3 m): the cast is 1.56 m tall.
const K := 0.87
const COURT_L := 20.0 * K            ## along z
const COURT_W := 10.0 * K            ## along x
const GLASS_H := 3.0 * K             ## the back glass
const BACK_H := 4.0 * K              ## the back wall with the mesh above the glass
const SIDE_GLASS_L := 2.0 * K        ## the tall side glass by each back wall
const SIDE_STEP_L := 2.0 * K         ## the lower side glass after it
const SIDE_STEP_H := 2.0 * K
const SIDE_MESH_H := 3.0 * K         ## the mesh along the middle of the sides
const NET_H := 0.88 * K
const NET_POST_H := 0.92 * K
const SERVICE := 6.95 * K            ## the service line, from the net
const LINE_W := 0.06
const DOOR_W := 0.95                 ## the openings in the side mesh, at the net
const POST := 0.08                   ## the frame's posts
const COURTS := [
	{"id": "court_1", "name": "Centre court", "centre": Vector3(-6.0, 0.0, -13.0)},
	{"id": "court_2", "name": "Court 2", "centre": Vector3(6.0, 0.0, -13.0)},
]
## The club's ground: paving round the courts, the terrace deck, the club corner, the clubhouse; the fence round the
## club with its gate (north, between the courts), and the island of grass the club stands on.
const PAVING := Rect2(-13.5, -24.5, 27.0, 23.0)          ## x, z, w, d
const DECK := Rect2(-8.5, -1.5, 16.5, 10.5)
const CORNER := Rect2(-13.5, -1.5, 5.0, 10.5)
const HOUSE := Rect2(8.0, -1.5, 5.5, 6.0)
const HOUSE_H := 3.1                 ## the eaves
const RIDGE_H := 4.5
const EAVE := 0.45                   ## how far the roof reaches past the walls
const FENCE := Rect2(-14.8, -26.4, 29.6, 39.4)          ## the club's fence
const GATE_W := 3.8                  ## the gate's opening, in the north fence at x = 0
const ISLAND := Rect2(-37.0, -47.0, 74.0, 68.0)         ## the grass the club stands on; earth sides below it
const ISLAND_DEPTH := 1.4
const FLOOD_EVENING := 8.0            ## a floodlight's energy in the evening (Godot units)
const STRING_EVENING := 1.4
const HOUSE_EVENING := 1.6
const LANTERN_EVENING := 0.7

## Materials: name -> how it looks; `tile` (metres per texture repeat) for textured ones; `texel` is the lightmap's
## texel size for its mesh; `bake` false keeps it out of the lightmap (see-through parts); `shadow` false casts none;
## `blend` draws it see-through by its texture's alpha (glass, wire mesh, the net); an `emit` material glows `emit_day`
## by day and `emit_day` x (1 + `gain`) in the evening (EveningCycle), through its texture with `emit_tex`. `pbr` takes
## a CC0 set's colour, normal and ARM (assets/textures/<slug>, at `size`: 1k unless set) tinted `tint`; `grain` takes
## this tool's own colour texture with the normal and ARM of the CC0 set `maps` (`nscale`: the normal's strength),
## coloured `colour`; `vcol` multiplies the colour per vertex (one material, many paints), as sRGB colours with
## `vsrgb`; `spec`: the specular reflection of a non-metal (0.5 unless set).
var MATS := {
	"turf": {"grain": "turf", "maps": "grass005", "tile": 2.0, "nscale": 0.8, "vcol": true, "spec": 0.3, "texel": 0.12},
	"line": {"grain": "line_grain", "maps": "grass005", "tile": 2.0, "nscale": 0.5, "colour": Color(0.98, 0.98, 0.97),
		"texel": 0.2},
	"frame": {"grain": "paint_grain", "maps": "blue_metal_plate", "tile": 1.2, "colour": Color(0.16, 0.17, 0.2),
		"texel": 0.1},
	"glass": {"tex": "glass", "tile": GLASS_H, "colour": Color(0.9, 0.97, 0.98), "rough": 0.06, "glass": true,
		"blend": true, "bake": false, "shadow": false},
	"glass_edge": {"colour": Color(0.78, 0.9, 0.9, 0.55), "rough": 0.1, "glass": true, "blend": true, "bake": false,
		"shadow": false},
	"house_glass": {"colour": Color(0.55, 0.66, 0.7, 0.32), "rough": 0.05, "glass": true, "blend": true, "bake": false,
		"shadow": false},
	"wire": {"tex": "wire", "tile": 0.45, "colour": Color(0.16, 0.17, 0.19), "rough": 0.5, "metal": 0.5, "blend": true,
		"bake": false, "shadow": false},
	"net": {"tex": "net", "tile": 0.16, "rough": 0.85, "blend": true, "bake": false, "shadow": false},
	"paving": {"pbr": "concrete_pavement", "tile": 3.2, "tint": Color(1.0, 0.97, 0.93), "texel": 0.2},
	"herring": {"pbr": "herringbone_pavement", "tile": 1.8, "tint": Color(1.0, 0.95, 0.9), "texel": 0.2},
	"deck": {"pbr": "brown_planks_09", "tile": 2.4, "tint": Color(1.0, 0.95, 0.9), "texel": 0.12},
	"plaster": {"pbr": "clay_plaster", "tile": 2.5, "tint": Color(1.0, 0.97, 0.92), "texel": 0.12},
	"roof": {"pbr": "clay_roof_tiles_02", "tile": 2.2, "tint": Color(1.0, 0.92, 0.86), "texel": 0.14},
	"wood": {"pbr": "brown_planks_09", "tile": 1.6, "tint": Color(1.25, 1.12, 0.98), "texel": 0.06},
	"paint": {"grain": "paint_grain", "maps": "blue_metal_plate", "tile": 1.6, "nscale": 0.5, "vcol": true, "texel": 0.06},
	"fabric": {"grain": "fabric_grain", "maps": "rough_linen", "tile": 0.6, "vcol": true, "texel": 0.06},
	"metal": {"grain": "paint_grain", "maps": "blue_metal_plate", "tile": 1.2, "vcol": true, "texel": 0.08},
	"led": {"colour": Color(1.0, 0.97, 0.9), "emit": Color(1.0, 0.95, 0.85), "emit_day": 0.15, "gain": 40.0,
		"rough": 0.3, "texel": 0.1, "shadow": false},
	"bulb": {"colour": Color(1.0, 0.9, 0.7), "emit": Color(1.0, 0.78, 0.45), "emit_day": 0.1, "gain": 30.0,
		"rough": 0.3, "bake": false, "shadow": false},
	"window": {"tex": "room", "tile": 1.0, "colour": Color(0.34, 0.34, 0.36), "rough": 0.06, "metal": 0.3,
		"emit": Color(1.0, 0.82, 0.6), "emit_tex": true, "emit_day": 0.04, "gain": 40.0, "texel": 0.12},
	"grass": {"grain": "grass_grain", "maps": "grass005", "tile": 2.2, "nscale": 0.8, "vcol": true, "vsrgb": true,
		"texel": 0.9},
	"soil": {"pbr": "forest_ground_04", "size": "512", "tile": 2.5, "texel": 0.9},
}

var parts: Dictionary = {}           ## material name -> Part (the club)
var grounds: Dictionary = {}         ## material name -> Part (the grounds round the club: kept apart for the TV fit)
## Leaf cards (tools/stadium_scenery.gd, in place kits): the club's own plants (the olive trees, the planters, the
## flower boxes, the bushes along the fence), and the trees round it (their bark apart). Lit by the light probes and
## the live sun, not baked: thin cards would take much of the lightmap and show its seams. In parts by where they stand
## (_plants, _trees), a mesh each: the Mobile and Compatibility renderers light a mesh with at most 8 omni and 8 spot
## lights (those whose reach meets its box), and one mesh over the whole club had all 14 of the evening's small lamps
## in reach, so only 8 of them lit its plants. A part has few enough in reach that every lamp lights the plants by it
## (tests/test_padel_club.gd counts them).
var club_leaves := {}                ## part -> Kit (_plants)
var ground_wood := {}                ## side -> Kit (_trees)
var ground_leaves := {}              ## side -> Kit (_trees)
var _written := {}                   ## the meshes this run wrote (the others in meshes/ go)
var _cw := false                     ## true when a triangle's front face is clockwise seen from its front
var seats: Array = []
var rooms: Array = []
var signs: Array = []
var nav_nodes: Array = []            ## [id, Vector3]
var nav_edges: Array = []            ## [id, id]
var lamps: Array = []                ## {kind, position, target?, colour, evening, range, angle}
var glows: Array = []                ## the lamps' glows in the evening: [position, size, colour, energy]
var _seat_n := 0
var _windows := 0
## Leaf cards a square metre of a crown's mean radius, for the trees round the club (the stadium's are 14: these stand
## further from the cameras, and there are 150 of them)
const TREE_DENSITY := 9.0
## The olive trees' grey green, over the leaves' own
const OLIVE := Color(0.78, 0.84, 0.7)
## The two rooms of textures/room.png (tools/stadium_art.gd), as a window quad's corners take them (its bottom left,
## bottom right, top right, top left)
const ROOM_UV := [[Vector2(0.0, 1.0), Vector2(0.5, 1.0), Vector2(0.5, 0.0), Vector2(0.0, 0.0)],
	[Vector2(0.5, 1.0), Vector2(1.0, 1.0), Vector2(1.0, 0.0), Vector2(0.5, 0.0)]]


class Part:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var uv := PackedVector2Array()
	var c := PackedColorArray()


func _init() -> void:
	_winding()
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(OUT.path_join("meshes")))
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(OUT.path_join("textures")))
	if "--textures" in OS.get_cmdline_user_args():
		_textures()
		print("club textures written: run --import, then this tool again without --textures")
		quit()
		return
	for t: String in DRAWN:
		if not ResourceLoader.exists(OUT.path_join("textures/%s.png" % t)):
			printerr("club: textures/%s.png is not imported: run this tool with --textures, then --import" % t)
			quit(1)
			return
	if not ResourceLoader.exists(GRASS_MAPS + "diff_1k.jpg"):
		printerr("club: Grass005's maps are not imported: run this tool with --textures, then --import")
		quit(1)
		return
	# the leaf cards take the padel atlas's cells (Scenery.PADEL_SPRAYS): another atlas would show them cut
	var atlas := Scenery.atlas_error(OUT.path_join("textures/leaves.png"), Scenery.PADEL_ATLAS_SIZE)
	if not atlas.is_empty():
		printerr("club: %s: run this tool with --textures, then --import" % atlas)
		quit(1)
		return
	for c: Dictionary in COURTS:
		_court(c)
	_paving()
	_terrace()
	_clubhouse()
	_corner()
	_benches()
	_crowd_places()
	_fence_and_gate()
	_grounds()
	_scoreboard()
	_navigation()
	if "--routes" in OS.get_cmdline_user_args():
		_write_layout()
		quit()
		return
	var scene := _scene()
	var ps := PackedScene.new()
	var err := ps.pack(scene)
	if err == OK:
		err = ResourceSaver.save(ps, OUT.path_join("club.tscn"))
	print("club -> %s (%s): %d meshes, %d seats, %d rooms, %d signs, %d lamps, %d nav nodes" % [OUT.path_join("club.tscn"),
		error_string(err), scene.find_children("*", "MeshInstance3D", true, false).size(), seats.size(), rooms.size(),
		signs.size(), lamps.size(), nav_nodes.size()])
	scene.free()
	if err == OK:
		_remove_stale_meshes()
	_write_layout()
	quit(0 if err == OK else 1)


## Godot's front faces: read from a BoxMesh which way its first triangle turns against its normal.
func _winding() -> void:
	var b := BoxMesh.new()
	var a := b.get_mesh_arrays()
	var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var n: PackedVector3Array = a[Mesh.ARRAY_NORMAL]
	var idx: PackedInt32Array = a[Mesh.ARRAY_INDEX]
	var p0 := v[idx[0]]
	var p1 := v[idx[1]]
	var p2 := v[idx[2]]
	_cw = (p1 - p0).cross(p2 - p0).dot(n[idx[0]]) < 0.0


# --- the kit: quads, boxes, cylinders, spheres, in world space ---------------------------------------------------

func _part(mat: String, into: Dictionary = parts) -> Part:
	if not into.has(mat):
		into[mat] = Part.new()
	return into[mat]


## One triangle facing `nrm` (its corners in any order: they are turned to Godot's front face).
func _tri(p: Part, a: Vector3, b: Vector3, c: Vector3, na: Vector3, nb: Vector3, nc: Vector3, ua: Vector2, ub: Vector2,
		uc: Vector2, col: Color) -> void:
	var face := (na + nb + nc)
	var ccw := (b - a).cross(c - a).dot(face) > 0.0
	if ccw == _cw:
		var t := b
		b = c
		c = t
		var tn := nb
		nb = nc
		nc = tn
		var tu := ub
		ub = uc
		uc = tu
	p.v.append_array([a, b, c])
	p.n.append_array([na, nb, nc])
	p.uv.append_array([ua, ub, uc])
	p.c.append_array([col, col, col])


## The texture coordinates of a point on a face with normal n: the two world axes across the face, in metres / tile.
func _uv(mat: String, pt: Vector3, nrm: Vector3) -> Vector2:
	var tile := float((MATS[mat] as Dictionary).get("tile", 1.0))
	var an := nrm.abs()
	var u := 0.0
	var w := 0.0
	if an.y >= an.x and an.y >= an.z:
		u = pt.x
		w = pt.z
	elif an.x >= an.z:
		u = pt.z * signf(nrm.x)
		w = -pt.y
	else:
		u = -pt.x * signf(nrm.z)
		w = -pt.y
	return Vector2(u, w) / tile


## A flat quad (corners in order round it) facing `nrm`.
func _quad(mat: String, a: Vector3, b: Vector3, c: Vector3, d: Vector3, nrm: Vector3, col := Color.WHITE,
		into: Dictionary = parts, uvs: Array = []) -> void:
	var p := _part(mat, into)
	var u: Array = uvs if uvs.size() == 4 else [_uv(mat, a, nrm), _uv(mat, b, nrm), _uv(mat, c, nrm), _uv(mat, d, nrm)]
	_tri(p, a, b, c, nrm, nrm, nrm, u[0], u[1], u[2], col)
	_tri(p, a, c, d, nrm, nrm, nrm, u[0], u[2], u[3], col)


## A box: `centre`, `size`, turned by `basis`; `skip` names faces to leave out ("bottom", "top", ...).
func _box(mat: String, centre: Vector3, size: Vector3, col := Color.WHITE, basis := Basis(), into: Dictionary = parts,
		skip: Array = ["bottom"]) -> void:
	var h := size * 0.5
	var faces := {
		"top": [Vector3.UP, [Vector3(-1, 1, -1), Vector3(1, 1, -1), Vector3(1, 1, 1), Vector3(-1, 1, 1)]],
		"bottom": [Vector3.DOWN, [Vector3(-1, -1, -1), Vector3(-1, -1, 1), Vector3(1, -1, 1), Vector3(1, -1, -1)]],
		"front": [Vector3.BACK, [Vector3(-1, -1, 1), Vector3(-1, 1, 1), Vector3(1, 1, 1), Vector3(1, -1, 1)]],
		"back": [Vector3.FORWARD, [Vector3(-1, -1, -1), Vector3(1, -1, -1), Vector3(1, 1, -1), Vector3(-1, 1, -1)]],
		"right": [Vector3.RIGHT, [Vector3(1, -1, -1), Vector3(1, -1, 1), Vector3(1, 1, 1), Vector3(1, 1, -1)]],
		"left": [Vector3.LEFT, [Vector3(-1, -1, -1), Vector3(-1, 1, -1), Vector3(-1, 1, 1), Vector3(-1, -1, 1)]],
	}
	for k: String in faces:
		if skip.has(k):
			continue
		var f: Array = faces[k]
		var nrm := (basis * (f[0] as Vector3)).normalized()
		var q: Array = []
		for corner: Vector3 in f[1]:
			q.append(centre + basis * (corner * h))
		_quad(mat, q[0], q[1], q[2], q[3], nrm, col, into)


## A cylinder (or a cone, or a tube) along local y from `base` (radius r0) to `base + up * h` (radius r1).
func _cyl(mat: String, base: Vector3, r0: float, r1: float, h: float, seg := 10, col := Color.WHITE, basis := Basis(),
		into: Dictionary = parts, caps := true) -> void:
	var p := _part(mat, into)
	var top := base + basis * Vector3(0, h, 0)
	for i in seg:
		var a0 := TAU * i / seg
		var a1 := TAU * (i + 1) / seg
		var d0 := basis * Vector3(cos(a0), 0, sin(a0))
		var d1 := basis * Vector3(cos(a1), 0, sin(a1))
		var slope := (r0 - r1) / maxf(h, 0.0001)
		var n0 := (d0 + basis * Vector3(0, slope, 0)).normalized()
		var n1 := (d1 + basis * Vector3(0, slope, 0)).normalized()
		var b0 := base + d0 * r0
		var b1 := base + d1 * r0
		var t0 := top + d0 * r1
		var t1 := top + d1 * r1
		var u0 := Vector2(float(i) / seg * TAU * maxf(r0, r1), 0) / float((MATS[mat] as Dictionary).get("tile", 1.0))
		var u1 := Vector2(float(i + 1) / seg * TAU * maxf(r0, r1), 0) / float((MATS[mat] as Dictionary).get("tile", 1.0))
		var uh := Vector2(0, h / float((MATS[mat] as Dictionary).get("tile", 1.0)))
		_tri(p, b0, b1, t1, n0, n1, n1, u0, u1, u1 - uh, col)
		_tri(p, b0, t1, t0, n0, n1, n0, u0, u1 - uh, u0 - uh, col)
		if caps and r1 > 0.0001:
			var nu := basis * Vector3.UP
			_tri(p, top, t0, t1, nu, nu, nu, Vector2.ZERO, Vector2(d0.x, d0.z) * r1, Vector2(d1.x, d1.z) * r1, col)


## An ellipsoid of radii `r` round `centre`.
func _blob(mat: String, centre: Vector3, r: Vector3, seg := 10, rings := 6, col := Color.WHITE, into: Dictionary = parts) -> void:
	var p := _part(mat, into)
	for j in rings:
		var t0 := PI * j / rings
		var t1 := PI * (j + 1) / rings
		for i in seg:
			var a0 := TAU * i / seg
			var a1 := TAU * (i + 1) / seg
			var s00 := Vector3(sin(t0) * cos(a0), cos(t0), sin(t0) * sin(a0))
			var s01 := Vector3(sin(t0) * cos(a1), cos(t0), sin(t0) * sin(a1))
			var s10 := Vector3(sin(t1) * cos(a0), cos(t1), sin(t1) * sin(a0))
			var s11 := Vector3(sin(t1) * cos(a1), cos(t1), sin(t1) * sin(a1))
			var q := [s00, s01, s11, s10]
			var pts: Array = []
			var nrms: Array = []
			for s: Vector3 in q:
				pts.append(centre + s * r)
				nrms.append((s / r).normalized() if r.x > 0 and r.y > 0 and r.z > 0 else s)
			var uvs: Array = [Vector2(float(i) / seg, float(j) / rings), Vector2(float(i + 1) / seg, float(j) / rings),
				Vector2(float(i + 1) / seg, float(j + 1) / rings), Vector2(float(i) / seg, float(j + 1) / rings)]
			if j > 0:
				_tri(p, pts[0], pts[1], pts[2], nrms[0], nrms[1], nrms[2], uvs[0], uvs[1], uvs[2], col)
			if j < rings - 1:
				_tri(p, pts[0], pts[2], pts[3], nrms[0], nrms[2], nrms[3], uvs[0], uvs[2], uvs[3], col)


## A box from `a` to `b` (a beam, a rail, a wire) of this width and height across it.
func _beam(mat: String, a: Vector3, b: Vector3, w: float, h: float, col := Color.WHITE, into: Dictionary = parts) -> void:
	var d := b - a
	var len := d.length()
	if len < 0.001:
		return
	var z := d / len
	var up := Vector3.UP if absf(z.y) < 0.95 else Vector3.RIGHT
	var x := up.cross(z).normalized()
	var y := z.cross(x).normalized()
	_box(mat, (a + b) * 0.5, Vector3(w, h, len), col, Basis(x, y, z), into, [])


## A vertical panel from (x0, y0, z0) to (x1, y1, z1) along x or z (both sides, for see-through materials).
func _panel(mat: String, a: Vector3, b: Vector3, y0: float, y1: float, col := Color.WHITE, both := true) -> void:
	var d := (b - a)
	var nrm := Vector3(d.z, 0, -d.x).normalized()
	var p0 := Vector3(a.x, y0, a.z)
	var p1 := Vector3(b.x, y0, b.z)
	var p2 := Vector3(b.x, y1, b.z)
	var p3 := Vector3(a.x, y1, a.z)
	_quad(mat, p0, p1, p2, p3, nrm, col)
	if both:
		_quad(mat, p0, p3, p2, p1, -nrm, col)


# --- textures drawn by code (CC-BY-4.0, ours) --------------------------------------------------------------------

## The textures this tool draws (DRAWN, from the pack's CC0 sources; fetch them first) and Grass005's runtime maps,
## each with its import settings: compressed in video memory with mipmaps, normal maps as normal maps.
func _textures() -> void:
	var tdir := OUT.path_join("textures")
	var maps := PadelArt.grass005_maps(GRASS_ZIP)
	if maps.size() < 4:
		printerr("club: no %s: fetch the pack's sources first (node packs/tools/fetch-sources.mjs packs/padel/sources.json)"
			% GRASS_ZIP)
		return
	# Grass005 at 1K: its colour, GL normal, and ambient occlusion and roughness as an ARM map (no metal)
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(GRASS_MAPS.get_base_dir()))
	var colour := PadelArt.sized(maps["Color"], 1024)
	_save_jpg(colour, GRASS_MAPS + "diff_1k.jpg", false)
	_save_jpg(PadelArt.sized(maps["NormalGL"], 1024), GRASS_MAPS + "nor_gl_1k.jpg", true)
	_save_jpg(PadelArt.arm(maps["AmbientOcclusion"], maps["Roughness"], 1024), GRASS_MAPS + "arm_1k.jpg", false)
	# the CC0 sets' import settings, before their first import: compressed for every GPU from the start (an editor that
	# finds a lossless texture in a 3D material compresses it again, in its own GPU's formats only)
	for cc0: Array in _cc0_sets():
		for role: String in ["diff", "nor_gl", "arm"]:
			var path := PACK.path_join("assets/textures/%s/%s_%s_%s.jpg" % [cc0[0], cc0[0], role, cc0[1]])
			if FileAccess.file_exists(path):
				_import_settings(path, role == "nor_gl")
	var leaves_src := ProjectSettings.globalize_path(LEAVES_SRC)
	var cuts := Art.cut_leaves(Image.load_from_file(leaves_src + "diff_2k.jpg"), Image.load_from_file(leaves_src + "alpha_2k.png"))
	var asset := func(slug: String) -> Image:
		return Image.load_from_file(ProjectSettings.globalize_path(PACK.path_join("assets/textures/%s/%s_diff_1k.jpg" % [slug, slug])))
	var hedge := Art.hedge_tile(cuts)
	var drawn := {
		# the turf: Grass005's fibres in the courts' blue, sand between them; the lines: its fibres white
		"turf": PadelArt.turf(colour, 1024, Color("2456b8"), Color(0.78, 0.7, 0.55)),
		"line_grain": Art.grain(colour, 0.92, 0.9),
		# grains (a CC0 picture's brightness round a light grey) that the materials and vertices colour: the grass
		# (Grass005), the paints (a painted steel plate's scratches and dents), the fabric (linen's weave)
		"grass_grain": Art.grain(colour, 0.78, 1.8),
		"paint_grain": Art.grain(asset.call("blue_metal_plate"), 0.86, 1.2),
		"fabric_grain": Art.grain(asset.call("rough_linen"), 0.86, 1.3),
		"glass": PadelArt.glass(512, GLASS_H),
		"leaves": Art.leaves_atlas(cuts, false),   # no golden column: the padel club has no golden tree
		"hedge": hedge,
		"hedge_normal": Art.normal_map(hedge, 3.0),
		"room": Art.room(),
	}
	for key: String in drawn:
		var path := tdir.path_join("%s.png" % key)
		(drawn[key] as Image).save_png(ProjectSettings.globalize_path(path))
		_import_settings(path, key.ends_with("_normal"))
	# the wire mesh: a square weld mesh of dark wire (see-through; from afar a light dark veil)
	var w := Image.create(128, 128, false, Image.FORMAT_RGBA8)
	for y in 128:
		for x in 128:
			var on := (x % 16) < 2 or (y % 16) < 2
			w.set_pixel(x, y, Color(1, 1, 1, 1.0 if on else 0.0))
	w.save_png(ProjectSettings.globalize_path(tdir.path_join("wire.png")))
	# the net: squares of dark cord
	var nt := Image.create(64, 64, false, Image.FORMAT_RGBA8)
	for y in 64:
		for x in 64:
			var on := (x % 16) < 2 or (y % 16) < 2
			nt.set_pixel(x, y, Color(0.07, 0.08, 0.09, 1.0 if on else 0.0))
	nt.save_png(ProjectSettings.globalize_path(tdir.path_join("net.png")))
	# a lamp's glow: bright in the middle, fading to nothing at the edge
	var gw := Image.create(128, 128, false, Image.FORMAT_RGB8)
	for y in 128:
		for x in 128:
			var r := Vector2(x - 63.5, y - 63.5).length() / 63.5
			var k := clampf(1.0 - r, 0.0, 1.0)
			var gv := k * k * (0.55 + 0.45 * k * k)
			gw.set_pixel(x, y, Color(gv, gv, gv))
	gw.save_png(ProjectSettings.globalize_path(tdir.path_join("glow.png")))


## The CC0 texture sets the club's materials take, [slug, size]: those of MATS, and the bark of the trees round it.
func _cc0_sets() -> Array:
	var sets := [["bark_brown_02", "512"]]
	for d: Dictionary in MATS.values():
		var cc0 := [String(d.get("pbr", d.get("maps", ""))), String(d.get("size", "1k"))]
		if cc0[0] != "" and not sets.has(cc0):
			sets.append(cc0)
	return sets


func _save_jpg(img: Image, path: String, normal: bool) -> void:
	if img.save_jpg(ProjectSettings.globalize_path(path), 0.9) != OK:
		printerr("club: cannot write %s" % path)
	_import_settings(path, normal)


## A texture's import settings (as tools/make_materials.gd writes them): compressed in video memory with mipmaps; a
## normal map as a normal map, in high quality.
func _import_settings(path: String, normal: bool) -> void:
	var imp := ProjectSettings.globalize_path(path) + ".import"
	var cfg := ConfigFile.new()
	cfg.load(imp)
	cfg.set_value("remap", "importer", "texture")
	cfg.set_value("remap", "type", "CompressedTexture2D")
	cfg.set_value("params", "compress/mode", 2)
	cfg.set_value("params", "compress/high_quality", normal)
	cfg.set_value("params", "mipmaps/generate", true)
	cfg.set_value("params", "detect_3d/compress_to", 0)
	cfg.set_value("params", "compress/normal_map", 1 if normal else 2)
	cfg.set_value("params", "process/size_limit", 0)
	if normal:
		cfg.set_value("params", "roughness/mode", 0)
	cfg.save(imp)


# --- the courts --------------------------------------------------------------------------------------------------

func _court(c: Dictionary) -> void:
	var o: Vector3 = c["centre"]
	var hw := COURT_W * 0.5
	var hl := COURT_L * 0.5
	var x0 := o.x - hw
	var x1 := o.x + hw
	var z0 := o.z - hl
	var z1 := o.z + hl
	# the turf, a little above the paving, and its lines
	_turf(o)
	var ly := 0.0215
	for zz: float in [z0 + LINE_W * 0.5, z1 - LINE_W * 0.5]:
		_quad("line", Vector3(x0, ly, zz - LINE_W * 0.5), Vector3(x1, ly, zz - LINE_W * 0.5), Vector3(x1, ly, zz + LINE_W * 0.5), Vector3(x0, ly, zz + LINE_W * 0.5), Vector3.UP)
	for xx: float in [x0 + LINE_W * 0.5, x1 - LINE_W * 0.5]:
		_quad("line", Vector3(xx - LINE_W * 0.5, ly, z0), Vector3(xx + LINE_W * 0.5, ly, z0), Vector3(xx + LINE_W * 0.5, ly, z1), Vector3(xx - LINE_W * 0.5, ly, z1), Vector3.UP)
	for s: float in [-1.0, 1.0]:
		var zs := o.z + s * SERVICE
		_quad("line", Vector3(x0, ly, zs - LINE_W * 0.5), Vector3(x1, ly, zs - LINE_W * 0.5), Vector3(x1, ly, zs + LINE_W * 0.5), Vector3(x0, ly, zs + LINE_W * 0.5), Vector3.UP)
	_quad("line", Vector3(o.x - LINE_W * 0.5, ly, o.z - SERVICE), Vector3(o.x + LINE_W * 0.5, ly, o.z - SERVICE), Vector3(o.x + LINE_W * 0.5, ly, o.z + SERVICE), Vector3(o.x - LINE_W * 0.5, ly, o.z + SERVICE), Vector3.UP)
	# the net: two round posts by the side walls (a foot plate, a cap), the cord, the white band on top, a cable along
	# its foot
	var post_col := Color(0.13, 0.14, 0.16)
	for xx: float in [x0 + 0.1, x1 - 0.1]:
		_cyl("metal", Vector3(xx, 0.02, o.z), 0.045, 0.045, NET_POST_H, 12, post_col)
		_cyl("metal", Vector3(xx, 0.02, o.z), 0.1, 0.1, 0.015, 12, post_col)
		_blob("metal", Vector3(xx, NET_POST_H + 0.02, o.z), Vector3(0.05, 0.03, 0.05), 8, 4, post_col)
	var net := _part("net")
	var a := Vector3(x0 + 0.14, 0.06, o.z)
	var b := Vector3(x1 - 0.14, 0.06, o.z)
	var tile := float(MATS["net"]["tile"])
	var uvs := [Vector2(0, 0), Vector2((b.x - a.x) / tile, 0), Vector2((b.x - a.x) / tile, -NET_H / tile), Vector2(0, -NET_H / tile)]
	_quad("net", a, b, Vector3(b.x, NET_H, o.z), Vector3(a.x, NET_H, o.z), Vector3.BACK, Color.WHITE, parts, uvs)
	_quad("net", a, Vector3(a.x, NET_H, o.z), Vector3(b.x, NET_H, o.z), b, Vector3.FORWARD, Color.WHITE, parts,
		[uvs[0], uvs[3], uvs[2], uvs[1]])
	assert(net.v.size() > 0)
	_beam("line", Vector3(x0 + 0.12, NET_H + 0.01, o.z), Vector3(x1 - 0.12, NET_H + 0.01, o.z), 0.025, 0.055)
	_beam("frame", Vector3(x0 + 0.12, 0.06, o.z), Vector3(x1 - 0.12, 0.06, o.z), 0.012, 0.012)
	# the walls: back glass with the mesh above it at both ends; along the sides tall glass, lower glass, then mesh
	for end: float in [-1.0, 1.0]:
		var ze := o.z + end * hl
		for k in 4:
			_glass(Vector3(lerpf(x0, x1, k / 4.0), 0, ze), Vector3(lerpf(x0, x1, (k + 1) / 4.0), 0, ze), GLASS_H)
		_panel("wire", Vector3(x0, 0, ze), Vector3(x1, 0, ze), GLASS_H, BACK_H)
		for k in 5:
			var xx := lerpf(x0, x1, k / 4.0)
			_box("frame", Vector3(xx, BACK_H * 0.5, ze), Vector3(POST, BACK_H, POST))
		_beam("frame", Vector3(x0, GLASS_H, ze), Vector3(x1, GLASS_H, ze), 0.06, 0.06)
		_beam("frame", Vector3(x0, BACK_H, ze), Vector3(x1, BACK_H, ze), 0.07, 0.07)
		for side: float in [-1.0, 1.0]:
			var xs := o.x + side * hw
			var za := ze
			var zb := ze - end * SIDE_GLASS_L
			var zc := zb - end * SIDE_STEP_L
			_glass(Vector3(xs, 0, za), Vector3(xs, 0, zb), GLASS_H)
			_glass(Vector3(xs, 0, zb), Vector3(xs, 0, zc), SIDE_STEP_H)
			_panel("wire", Vector3(xs, 0, za), Vector3(xs, 0, zb), GLASS_H, BACK_H)
			_box("frame", Vector3(xs, BACK_H * 0.5, zb), Vector3(POST, BACK_H, POST))
			_box("frame", Vector3(xs, SIDE_MESH_H * 0.5, zc), Vector3(POST, SIDE_MESH_H, POST))
			_beam("frame", Vector3(xs, GLASS_H, za), Vector3(xs, GLASS_H, zb), 0.06, 0.06)
			_beam("frame", Vector3(xs, BACK_H, za), Vector3(xs, BACK_H, zb), 0.07, 0.07)
			_beam("frame", Vector3(xs, SIDE_STEP_H, zb), Vector3(xs, SIDE_STEP_H, zc), 0.06, 0.06)
			# the mesh from the lower glass to the door by the net
			var zd := o.z + end * DOOR_W * 0.5
			_panel("wire", Vector3(xs, 0, zb), Vector3(xs, 0, zc), SIDE_STEP_H, SIDE_MESH_H)
			_panel("wire", Vector3(xs, 0, zc), Vector3(xs, 0, zd), 0.02, SIDE_MESH_H)
			_box("frame", Vector3(xs, SIDE_MESH_H * 0.5, zd), Vector3(POST, SIDE_MESH_H, POST))
			var steps := 3
			for k in range(1, steps):
				var zk := lerpf(zc, zd, float(k) / steps)
				_box("frame", Vector3(xs, SIDE_MESH_H * 0.5, zk), Vector3(POST * 0.8, SIDE_MESH_H, POST * 0.8))
			_beam("frame", Vector3(xs, SIDE_MESH_H, zb), Vector3(xs, SIDE_MESH_H, zd), 0.06, 0.06)
			_beam("frame", Vector3(xs, 0.04, zc), Vector3(xs, 0.04, zd), 0.05, 0.08)
	# a lintel over each door
	for side: float in [-1.0, 1.0]:
		var xs := o.x + side * hw
		_beam("frame", Vector3(xs, SIDE_MESH_H, o.z - DOOR_W * 0.5), Vector3(xs, SIDE_MESH_H, o.z + DOOR_W * 0.5), 0.06, 0.06)
	# the floodlights: four poles by the sides, each with a LED panel turned to the court
	for side: float in [-1.0, 1.0]:
		for q: float in [-1.0, 1.0]:
			var px := o.x + side * (hw + 0.28)
			var pz := o.z + q * hl * 0.52
			var top := 5.6
			_cyl("metal", Vector3(px, 0, pz), 0.07, 0.055, top, 10, Color(0.55, 0.57, 0.6))
			_box("metal", Vector3(px, 0.06, pz), Vector3(0.32, 0.12, 0.32), Color(0.4, 0.42, 0.45))
			var arm_to := Vector3(px - side * 0.55, top + 0.12, pz)
			_beam("metal", Vector3(px, top - 0.05, pz), arm_to, 0.06, 0.06, Color(0.55, 0.57, 0.6))
			var aim := Vector3(o.x - side * hw * 0.15, 0.0, o.z + q * hl * 0.32)
			var head := arm_to + Vector3(-side * 0.05, -0.05, 0)
			var fwd := (aim - head).normalized()
			var right := Vector3.UP.cross(fwd).normalized()
			var up := fwd.cross(right).normalized()
			var basis := Basis(right, up, -fwd)
			_box("frame", head, Vector3(0.95, 0.5, 0.09), Color.WHITE, basis)
			_box("led", head + fwd * 0.05, Vector3(0.85, 0.4, 0.02), Color.WHITE, basis, parts, ["bottom", "back"])
			lamps.append({"kind": "spot", "id": "%s_flood_%d%d" % [c["id"], int(side > 0), int(q > 0)], "position": head + fwd * 0.12,
				"target": aim, "colour": Color("fff1da"), "evening": FLOOD_EVENING, "range": 16.0, "angle": 52.0})
			glows.append([head + fwd * 0.16, 1.7, Color(1.0, 0.94, 0.82), 1.5])
	# the room: the match court is a room of its own (purpose other); the second court is the lounge game's court
	var is_main := String(c["id"]) == "court_1"
	var room := {"id": c["id"], "name": c["name"], "purpose": "other" if is_main else "court",
		"bounds": [[snappedf(x0, 0.01), 0, snappedf(z0, 0.01)], [snappedf(x1, 0.01), BACK_H, snappedf(z1, 0.01)]],
		"net": {"z": o.z, "height": NET_H}, "capacity": 4 if is_main else 2,
		"rules": "a padel court: glass at both ends, mesh along the sides, entered through the side doors by the net"}
	if is_main:
		room["screen"] = "court_1_scoreboard"
		room["match"] = true
	else:
		room["spots"] = [[o.x, 0, snappedf(o.z - 4.2, 0.01)], [o.x, 0, snappedf(o.z + 4.2, 0.01)]]
		room["screen"] = "court_2_screen"
	rooms.append(room)
	# the club's name printed on the back glass: inside the far end under the board, and outside the near end, both
	# facing the terrace and the cameras (the client prints the world's name)
	signs.append({"id": "%s_print" % c["id"], "kind": "logo", "style": "print", "position": [o.x, 1.08, snappedf(z0 + 0.03, 0.001)],
		"rotation": [0, 0, 0, 1], "size": [4.6, 0.62], "normal": [0, 0, 1], "content": "the club's name printed on the far back glass"})
	signs.append({"id": "%s_print_near" % c["id"], "kind": "logo", "style": "print", "position": [o.x, 0.62, snappedf(z1 + 0.03, 0.001)],
		"rotation": [0, 0, 0, 1], "size": [4.2, 0.5], "normal": [0, 0, 1], "content": "the club's name printed outside the near back glass"})
	# the doors in the walking routes: outside and inside each side's opening
	var cid := String(c["id"])
	for side: float in [-1.0, 1.0]:
		var xs := o.x + side * hw
		var outside := "%s_door_%s_out" % [cid, "r" if side > 0 else "l"]
		var inside := "%s_door_%s_in" % [cid, "r" if side > 0 else "l"]
		_node(outside, Vector3(xs + side * 0.75, 0, o.z))
		_node(inside, Vector3(xs - side * 0.75, 0, o.z))
		_edge(outside, inside)
	var grid := []
	for zi in [-3, -1, 1, 3]:
		for xi in [-1, 1]:
			var id := "%s_in_%d_%d" % [cid, xi, zi]
			_node(id, Vector3(o.x + xi * hw * 0.45, 0, o.z + zi * hl * 0.24))
			grid.append([id, xi, zi])
	for g: Array in grid:
		for h: Array in grid:
			if String(g[0]) < String(h[0]) and absi(int(g[1]) - int(h[1])) <= 2 and absi(int(g[2]) - int(h[2])) <= 2 \
					and not ((int(g[2]) < 0) != (int(h[2]) < 0) and int(g[1]) != int(h[1])):
				_edge(g[0], h[0])
	for side_id: String in ["l", "r"]:
		var xi := -1 if side_id == "l" else 1
		_edge("%s_door_%s_in" % [cid, side_id], "%s_in_%d_-1" % [cid, xi])
		_edge("%s_door_%s_in" % [cid, side_id], "%s_in_%d_1" % [cid, xi])


## A court's turf, a little above the paving: its top in cells of 0.29 m whose corners carry its wear (_wear), and its
## edges.
func _turf(o: Vector3) -> void:
	_box("turf", Vector3(o.x, 0.01, o.z), Vector3(COURT_W, 0.02, COURT_L), Color.WHITE, Basis(), parts, ["bottom", "top"])
	var p := _part("turf")
	var hw := COURT_W * 0.5
	var hl := COURT_L * 0.5
	var nx := 30
	var nz := 60
	var noise := FastNoiseLite.new()
	noise.seed = 77 + int(o.x)
	noise.frequency = 0.35
	for i in nx:
		for j in nz:
			var q: Array[Vector3] = []
			var c: Array[Color] = []
			var u: Array[Vector2] = []
			for k in 4:
				var ii := i + (1 if k == 1 or k == 2 else 0)
				var jj := j + (1 if k >= 2 else 0)
				var v := Vector3(o.x - hw + COURT_W * ii / nx, 0.02, o.z - hl + COURT_L * jj / nz)
				q.append(v)
				c.append(_wear(v.x - o.x, v.z - o.z, noise))
				u.append(_uv("turf", v, Vector3.UP))
			_tri_c(p, q[0], q[1], q[2], Vector3.UP, u[0], u[1], u[2], c[0], c[1], c[2])
			_tri_c(p, q[0], q[2], q[3], Vector3.UP, u[0], u[2], u[3], c[0], c[2], c[3])


## The turf's colour (its material multiplies it; linear, so 0.66 is about 0.83 on screen) at (x, z) from its court's
## middle: unworn darker; lighter and sandier where the players stand most (each pair's two places behind the service
## lines, and by the net); sand drifted along the walls and into the corners; soft patches all over.
func _wear(x: float, z: float, noise: FastNoiseLite) -> Color:
	var u := absf(x) / (COURT_W * 0.5)
	var v := absf(z) / (COURT_L * 0.5)
	var back := _bump(v, 0.8, 0.17) * _bump(u, 0.48, 0.42)
	var front := _bump(v, 0.3, 0.13) * _bump(u, 0.42, 0.4) * 0.55
	var worn := clampf(maxf(back, front) * (0.85 + 0.35 * noise.get_noise_2d(x * 2.0, z * 2.0)), 0.0, 1.0)
	var wall := minf((1.0 - u) * COURT_W * 0.5, (1.0 - v) * COURT_L * 0.5)   # metres to the nearest wall
	var drift := clampf(1.0 - wall / 0.45, 0.0, 1.0)
	var base := 0.66 + 0.06 * noise.get_noise_2d(x * 0.6, z * 0.6) + 0.03 * noise.get_noise_2d(x * 2.6 + 40.0, z * 2.6)
	var c := Color(base, base, base)
	c = c.lerp(Color(1.0, 1.0, 0.84), worn * 0.85)
	return c.lerp(Color(1.0, 0.92, 0.7), drift * 0.8)


## 1 at `at`, falling to 0 `w` away on either side.
static func _bump(x: float, at: float, w: float) -> float:
	var d := (x - at) / w
	return clampf(1.0 - d * d, 0.0, 1.0)


## A pane of the courts' glass from a to b (along x or z), `h` tall: the glass, and its edges catching the light (along
## the top and up both sides).
func _glass(a: Vector3, b: Vector3, h: float) -> void:
	_panel("glass", a, b, 0.02, h)
	var along := (b - a).normalized()
	_panel("glass_edge", a, b, h - 0.035, h - 0.005)
	for e: Array in [[a, a + along * 0.03], [b - along * 0.03, b]]:
		_panel("glass_edge", e[0], e[1], 0.02, h - 0.035)


## The courts' boards, each inside its court's far wall facing the terrace and the cameras, so nothing stands between
## the cameras and the play (the match view looks over the near wall): the match court's scoreboard and court 2's
## board. The client draws the screens (the layout's signs court_1_scoreboard and court_2_screen).
func _scoreboard() -> void:
	var boards := [
		{"court": COURTS[0], "id": "court_1_scoreboard", "kind": "scoreboard", "w": 3.6, "h": 1.5,
			"content": "the match court's score, drawn by the client"},
		{"court": COURTS[1], "id": "court_2_screen", "kind": "live_screen", "w": 2.6, "h": 1.3,
			"content": "the court's board: results, challenges, the champion"},
	]
	for b: Dictionary in boards:
		var o: Vector3 = (b["court"] as Dictionary)["centre"]
		var w := float(b["w"])
		var h := float(b["h"])
		var z := o.z - COURT_L * 0.5 + 0.13   # in front of the far wall's middle post
		var yc := BACK_H - 0.12 - h * 0.5     # its top just under the wall's top beam
		_box("frame", Vector3(o.x, yc, z), Vector3(w + 0.16, h + 0.16, 0.12))
		signs.append({"id": b["id"], "kind": b["kind"], "position": [o.x, snappedf(yc, 0.001), snappedf(z + 0.065, 0.001)],
			"rotation": [0, 0, 0, 1], "size": [w, h], "normal": [0, 0, 1], "content": b["content"]})


# --- the paving, the terrace, the clubhouse, the corner ----------------------------------------------------------

## Concrete round the courts; herringbone paths: from the gate between the courts to the terrace, the walk along the
## front of the courts, the club corner, the clubhouse's patio and the strip along the south edge.
func _paving() -> void:
	var y := 0.0
	var hp := 1.25   # half the gate path's width
	for rr: Rect2 in [Rect2(PAVING.position.x, PAVING.position.y, PAVING.size.x * 0.5 - hp, PAVING.size.y - 1.9),
			Rect2(hp, PAVING.position.y, PAVING.size.x * 0.5 - hp, PAVING.size.y - 1.9)]:
		_flat("paving", rr, y)
	for rr: Rect2 in [Rect2(-hp, FENCE.position.y, hp * 2.0, -3.4 - FENCE.position.y), Rect2(-13.5, -3.4, 27.0, 1.9), CORNER,
			Rect2(HOUSE.position.x, HOUSE.end.y, HOUSE.size.x, DECK.end.y - HOUSE.end.y), Rect2(-13.5, DECK.end.y, 27.0, 3.0)]:
		_flat("herring", rr, y + 0.002)
	# a kerb round it all, open where the gate's path comes in
	var k0 := Vector2(-13.5, -24.5)
	var k1 := Vector2(13.5, 12.0)
	for e: Array in [[Vector3(k0.x, 0, k0.y), Vector3(-hp, 0, k0.y)], [Vector3(hp, 0, k0.y), Vector3(k1.x, 0, k0.y)],
			[Vector3(k1.x, 0, k0.y), Vector3(k1.x, 0, k1.y)], [Vector3(k1.x, 0, k1.y), Vector3(k0.x, 0, k1.y)],
			[Vector3(k0.x, 0, k1.y), Vector3(k0.x, 0, k0.y)]]:
		_beam("paint", (e[0] as Vector3) + Vector3(0, 0.03, 0), (e[1] as Vector3) + Vector3(0, 0.03, 0), 0.18, 0.08, Color(0.8, 0.78, 0.74))


## A flat rectangle (x, z, w, d) at height y, facing up.
func _flat(mat: String, r: Rect2, y: float, col := Color.WHITE, into: Dictionary = parts) -> void:
	_quad(mat, Vector3(r.position.x, y, r.position.y), Vector3(r.end.x, y, r.position.y), Vector3(r.end.x, y, r.end.y),
		Vector3(r.position.x, y, r.end.y), Vector3.UP, col, into)


## The terrace: the deck under string lights on slim poles, and the lounge: the front row of tables facing the courts
## (parasols over two of them), two sofas on rugs, a row of armchairs on a runner, lanterns, potted olive trees and
## flower boxes, and a table with a parasol by the bar.
func _terrace() -> void:
	var r := DECK
	var y := 0.0
	_quad("deck", Vector3(r.position.x, y + 0.004, r.position.y), Vector3(r.end.x, y + 0.004, r.position.y), Vector3(r.end.x, y + 0.004, r.end.y), Vector3(r.position.x, y + 0.004, r.end.y), Vector3.UP)
	_beam("wood", Vector3(r.position.x, 0.02, r.position.y), Vector3(r.end.x, 0.02, r.position.y), 0.12, 0.05)
	# string lights: slim black poles round the deck and two hooks on the clubhouse's wall; the lines sag between them
	var pole_h := 3.15
	var dark := Color(0.13, 0.14, 0.15)
	var poles := {"n1": Vector3(-8.75, 0, -1.35), "n2": Vector3(-4.9, 0, -1.35), "n3": Vector3(1.1, 0, -1.35),
		"n4": Vector3(4.3, 0, -1.35), "w": Vector3(-8.75, 0, 3.7), "s1": Vector3(-8.75, 0, 8.75), "s2": Vector3(-2.4, 0, 8.75),
		"s3": Vector3(3.6, 0, 8.75), "s4": Vector3(7.75, 0, 8.75), "e": Vector3(7.75, 0, 5.4)}
	var tops := {"h1": Vector3(7.97, 2.85, 0.4), "h2": Vector3(7.97, 2.85, 3.6)}
	for k: String in poles:
		var p: Vector3 = poles[k]
		_cyl("metal", p, 0.045, 0.035, pole_h, 8, dark)
		_cyl("metal", p, 0.14, 0.12, 0.08, 10, dark)
		tops[k] = p + Vector3(0, pole_h - 0.06, 0)
	for k: String in ["h1", "h2"]:
		_box("metal", tops[k] + Vector3(0.0, 0.0, 0.0), Vector3(0.05, 0.08, 0.05), dark)
	for run: Array in [["n1", "n2"], ["n2", "n3"], ["n3", "n4"], ["n4", "h1"], ["s1", "s2"], ["s2", "s3"], ["s3", "s4"],
			["n1", "w"], ["w", "s1"], ["w", "h2"], ["n2", "s2"], ["n3", "s3"], ["s4", "e"], ["e", "h2"]]:
		_string_lights(tops[run[0]], tops[run[1]])
	for lp: Vector3 in [Vector3(-4.6, 2.55, 1.2), Vector3(2.4, 2.55, 1.2), Vector3(-4.6, 2.55, 6.4), Vector3(2.4, 2.55, 6.4)]:
		lamps.append({"kind": "omni", "id": "string_%d" % lamps.size(), "position": lp, "colour": Color("ffc985"),
			"evening": STRING_EVENING, "range": 7.5})
	# the lounge: the front row of bistro tables to watch the courts, two sofas, and a row of armchairs
	var cols := [Color("e86f5a"), Color("f2c14e"), Color("4fb3a9"), Color("6c7fd8")]
	var front_z := -0.35
	for i in 4:
		var tx := -6.4 + 3.0 * i
		_bistro_table(Vector3(tx, 0, front_z - 0.65))
		for s: float in [-1.0, 1.0]:
			var cx := tx + s * 0.5
			_chair(Vector3(cx, 0, front_z), PI, cols[(i + int(s > 0)) % 4])
			_seat("lounge_front_%d%s" % [i, "a" if s < 0 else "b"], Vector3(cx, 0, front_z), PI, "sit", "deck_0", 10 + i * 2 + int(s > 0))
		if i % 2 == 0:
			# a parasol over the table (north of the chairs: from the cameras it hides none of the people at it)
			_parasol(Vector3(tx, 0.75, front_z - 0.65), 1.2, 2.3, Color("f2efe6"), cols[i])
	for g in 2:
		var sx := -4.6 + 6.0 * g
		_rug(Rect2(sx - 2.05, 1.2, 4.1, 2.05), Color("e9dcc4") if g == 0 else Color("d9e2dc"), Color("3d5a6c"), [cols[g], cols[g + 2], cols[g], cols[g + 2]])
		_sofa(Vector3(sx, 0, 2.55), PI, Color("2f4858") if g == 0 else Color("3d5a6c"), [cols[g], cols[g + 2], cols[(g + 1) % 4]])
		for k in 3:
			var seat_x := sx - 0.78 + 0.78 * k
			_seat("sofa_%d%d" % [g, k], Vector3(seat_x, 0, 2.55), PI, "sit", "deck_0", [0, 2, 4][k] + g)
		_side_table(Vector3(sx - 1.75, 0, 2.6))
		_side_table(Vector3(sx + 1.75, 0, 2.6))
	_rug(Rect2(-6.75, 4.7, 9.95, 1.45), Color("f0e6d2"), Color("c9813d"), [Color("4fb3a9"), Color("e86f5a"), Color("4fb3a9"), Color("e86f5a"), Color("4fb3a9")])
	for i in 4:
		var ax := -6.0 + 2.7 * i + (0.5 if i >= 2 else 0.0)
		_armchair(Vector3(ax, 0, 5.4), PI, cols[(i + 1) % 4])
		_seat("armchair_%d" % i, Vector3(ax, 0, 5.4), PI, "sit", "deck_1", 18 + i)
	_side_table(Vector3(-4.65, 0, 5.5))
	_side_table(Vector3(2.15, 0, 5.5))
	# lanterns by the sofas and the armchairs, olive trees in pots at the deck's corners, flower boxes along its edge
	for lp: Vector3 in [Vector3(-7.65, 0, 2.6), Vector3(4.15, 0, 2.6), Vector3(-7.4, 0, 6.3), Vector3(4.15, 0, 6.3)]:
		_lantern(lp)
	_olive(Vector3(-7.6, 0, 8.55))
	_olive(Vector3(5.05, 0, 8.55))
	_flower_box(Vector3(-6.6, 0, 8.78), Vector3(-3.4, 0, 8.78))
	_flower_box(Vector3(-1.3, 0, 8.78), Vector3(2.4, 0, 8.78))
	# a table for two by the bar, under a parasol
	_bistro_table(Vector3(6.9, 0, 6.8))
	_chair(Vector3(6.9, 0, 6.2), 0.0, cols[2])
	_chair(Vector3(6.9, 0, 7.4), PI, cols[1])
	_parasol(Vector3(6.9, 0.75, 6.8), 1.05, 2.3, Color("f2efe6"), Color("e86f5a"))
	rooms.append({"id": "lounge", "name": "Lounge", "purpose": "lounge", "bounds": [[DECK.position.x, 0, DECK.position.y], [7.0, 3.4, DECK.end.y]],
		"spots": [[-2.0, 0, 1.4], [3.2, 0, 1.4], [-6.5, 0, 4.3]], "capacity": 24,
		"rules": "the terrace under the string lights: people who are not playing sit here and watch the courts"})


## A line of string lights from a to b, sagging in the middle, with a warm bulb every half metre or so.
func _string_lights(a: Vector3, b: Vector3) -> void:
	var len := a.distance_to(b)
	var n := maxi(2, int(len / 0.55))
	var sag := 0.08 + len * 0.035
	var prev := a
	for i in range(1, n + 1):
		var t := float(i) / n
		var p := a.lerp(b, t) - Vector3(0, sag * 4.0 * t * (1.0 - t), 0)
		_beam("frame", prev, p, 0.012, 0.012)
		if i < n:
			_blob("bulb", p + Vector3(0, -0.08, 0), Vector3(0.045, 0.065, 0.045), 6, 4)
		prev = p


## A parasol on its table: a white pole from `at` (the table top), its canopy `r` wide at `h` above the ground in eight
## panels of two colours, with a short valance.
func _parasol(at: Vector3, r: float, h: float, c0: Color, c1: Color) -> void:
	var foot := Vector3(at.x, 0.0, at.z)
	var white := Color(0.93, 0.93, 0.9)
	_cyl("metal", at, 0.022, 0.022, h + 0.3 - at.y, 8, white)
	var apex := foot + Vector3(0, h + 0.32, 0)
	var seg := 8
	var fab := _part("fabric")
	for i in seg:
		var a0 := TAU * i / seg
		var a1 := TAU * (i + 1) / seg
		var p0 := foot + Vector3(cos(a0) * r, h, sin(a0) * r)
		var p1 := foot + Vector3(cos(a1) * r, h, sin(a1) * r)
		var nrm := (p0 - apex).cross(p1 - apex).normalized()
		if nrm.y < 0.0:
			nrm = -nrm
		var col := c0 if i % 2 == 0 else c1
		_tri(fab, apex, p0, p1, nrm, nrm, nrm, Vector2(0.5, 0.0), Vector2(0.0, 1.0), Vector2(1.0, 1.0), col)
		var out := Vector3((p0.x + p1.x) * 0.5 - foot.x, 0, (p0.z + p1.z) * 0.5 - foot.z).normalized()
		_quad("fabric", p0, p1, p1 - Vector3(0, 0.13, 0), p0 - Vector3(0, 0.13, 0), out, col)
	_blob("paint", apex + Vector3(0, 0.03, 0), Vector3(0.045, 0.06, 0.045), 6, 4, white)


## A rug on the deck: a border, its field and stripes across it.
func _rug(r: Rect2, field: Color, border: Color, stripes: Array) -> void:
	var y := 0.012
	_flat("fabric", r, y, border)
	var inner := r.grow(-0.12)
	_flat("fabric", inner, y + 0.004, field)
	var n := stripes.size()
	for i in n:
		var sx := lerpf(inner.position.x, inner.end.x, (i + 1.0) / (n + 1.0))
		_flat("fabric", Rect2(sx - 0.08, inner.position.y + 0.12, 0.16, inner.size.y - 0.24), y + 0.008, stripes[i])


## A floor lantern: a black frame round warm glass on a base; it glows, and lights the deck a little in the evening.
func _lantern(at: Vector3, h := 0.66) -> void:
	var col := Color(0.12, 0.12, 0.13)
	_box("metal", at + Vector3(0, 0.03, 0), Vector3(0.3, 0.06, 0.3), col)
	_box("bulb", at + Vector3(0, h * 0.48, 0), Vector3(0.2, h * 0.6, 0.2))
	for cx: float in [-0.11, 0.11]:
		for cz: float in [-0.11, 0.11]:
			_box("metal", at + Vector3(cx, h * 0.48, cz), Vector3(0.03, h * 0.82, 0.03), col)
	_cyl("metal", at + Vector3(0, h * 0.86, 0), 0.2, 0.03, 0.14, 4, col, Basis(Vector3.UP, PI / 4.0))
	_cyl("metal", at + Vector3(0, h, 0), 0.035, 0.035, 0.05, 6, col)
	lamps.append({"kind": "omni", "id": "lantern_%d" % lamps.size(), "position": at + Vector3(0, h * 0.5, 0), "colour": Color("ffc078"),
		"evening": LANTERN_EVENING, "range": 3.4})
	glows.append([at + Vector3(0, h * 0.5, 0), 0.8, Color(1.0, 0.74, 0.42), 0.9])


## An olive tree in a terracotta pot: a crooked trunk and a grey-green crown.
func _olive(at: Vector3) -> void:
	_cyl("paint", at, 0.34, 0.42, 0.6, 14, Color(0.74, 0.43, 0.29))
	_cyl("paint", at + Vector3(0, 0.58, 0), 0.45, 0.45, 0.06, 14, Color(0.68, 0.39, 0.26))
	_cyl("soil", at + Vector3(0, 0.6, 0), 0.38, 0.38, 0.03, 12)
	# the trunk, in bark (lit by the probes, as the leaves)
	var kit := _plants(at)
	kit.cylinder(at + Vector3(0, 0.6, 0), at + Vector3(0.1, 1.25, 0.04), 0.06, 0.05, "bark", 7, false)
	kit.cylinder(at + Vector3(0.1, 1.25, 0.04), at + Vector3(-0.05, 1.8, -0.02), 0.05, 0.035, "bark", 7, false)
	for k in 4:
		var a := TAU * k / 4.0 + 0.4
		_leafy(kit, at + Vector3(cos(a) * 0.32, 1.85 + 0.12 * (k % 2), sin(a) * 0.3), Vector3(0.46, 0.36, 0.44),
			OLIVE.lerp(OLIVE * Color(1.1, 1.08, 1.05), k / 4.0), 30.0)
	_leafy(kit, at + Vector3(0, 2.15, 0), Vector3(0.42, 0.34, 0.42), OLIVE, 30.0)


## A flower box along x from a to b: a wooden box with greens and flowers in it.
func _flower_box(a: Vector3, b: Vector3) -> void:
	var len := a.distance_to(b)
	_box("wood", (a + b) * 0.5 + Vector3(0, 0.21, 0), Vector3(len, 0.42, 0.36))
	_box("soil", (a + b) * 0.5 + Vector3(0, 0.425, 0), Vector3(len - 0.06, 0.012, 0.3))
	var n := int(len / 0.28)
	var flowers := [Color("e85d75"), Color("f6c445"), Color("f4f1ea"), Color("b07ad8"), Color("f08a4b")]
	var kit := _plants((a + b) * 0.5)
	for i in n:
		var p := a.lerp(b, (i + 0.5) / n) + Vector3(0, 0.45, 0)
		_leafy(kit, p, Vector3(0.19, 0.13, 0.16), Scenery.GREENS[i % Scenery.GREENS.size()], 60.0)
		_blob("paint", p + Vector3(0.05 * ((i % 3) - 1), 0.11, 0.03 * ((i % 2) * 2 - 1)), Vector3(0.065, 0.05, 0.065), 6, 3,
			flowers[i % flowers.size()])


func _bistro_table(at: Vector3) -> void:
	_cyl("metal", at, 0.22, 0.22, 0.03, 12, Color(0.18, 0.19, 0.21))
	_cyl("metal", at, 0.035, 0.035, 0.72, 8, Color(0.18, 0.19, 0.21))
	_cyl("paint", at + Vector3(0, 0.72, 0), 0.36, 0.36, 0.035, 16, Color(0.95, 0.94, 0.9))


func _chair(at: Vector3, yaw: float, col: Color) -> void:
	var b := Basis(Vector3.UP, yaw)
	var seat_h := 0.44
	for lx: float in [-0.19, 0.19]:
		for lz: float in [-0.17, 0.17]:
			_box("metal", at + b * Vector3(lx, seat_h * 0.5, lz), Vector3(0.03, seat_h, 0.03), Color(0.16, 0.17, 0.19), b)
	_box("paint", at + b * Vector3(0, seat_h, 0), Vector3(0.44, 0.04, 0.42), col, b, parts, [])
	_box("paint", at + b * Vector3(0, seat_h + 0.25, -0.2), Vector3(0.44, 0.36, 0.035), col, b, parts, [])


func _sofa(at: Vector3, yaw: float, body: Color, cushions: Array) -> void:
	var b := Basis(Vector3.UP, yaw)
	_box("fabric", at + b * Vector3(0, 0.2, -0.05), Vector3(2.5, 0.34, 0.86), body, b)
	_box("fabric", at + b * Vector3(0, 0.62, -0.42), Vector3(2.5, 0.56, 0.2), body, b, parts, [])
	for s: float in [-1.0, 1.0]:
		_box("fabric", at + b * Vector3(s * 1.17, 0.52, -0.05), Vector3(0.2, 0.32, 0.86), body, b, parts, [])
	for k in 3:
		_box("fabric", at + b * Vector3(-0.75 + 0.75 * k, 0.4, 0.0), Vector3(0.72, 0.1, 0.7), body.lightened(0.12), b, parts, [])
	for k in 2:
		_box("fabric", at + b * Vector3(-0.55 + 1.1 * k, 0.62, -0.25), Vector3(0.42, 0.36, 0.12), cushions[k], b.rotated(b * Vector3.RIGHT, -0.2), parts, [])
	for lx: float in [-1.15, 1.15]:
		for lz: float in [-0.4, 0.3]:
			_box("metal", at + b * Vector3(lx, 0.02, lz), Vector3(0.05, 0.04, 0.05), Color(0.15, 0.15, 0.16), b)


func _armchair(at: Vector3, yaw: float, col: Color) -> void:
	var b := Basis(Vector3.UP, yaw)
	_box("fabric", at + b * Vector3(0, 0.2, -0.05), Vector3(0.86, 0.34, 0.8), col.darkened(0.15), b)
	_box("fabric", at + b * Vector3(0, 0.4, 0.0), Vector3(0.66, 0.1, 0.66), col, b, parts, [])
	_box("fabric", at + b * Vector3(0, 0.62, -0.38), Vector3(0.86, 0.52, 0.16), col.darkened(0.15), b, parts, [])
	for s: float in [-1.0, 1.0]:
		_box("fabric", at + b * Vector3(s * 0.38, 0.5, -0.05), Vector3(0.12, 0.26, 0.8), col.darkened(0.15), b, parts, [])


func _side_table(at: Vector3) -> void:
	_cyl("wood", at, 0.24, 0.24, 0.48, 14)
	_leafy(_plants(at), at + Vector3(0, 0.6, 0), Vector3(0.12, 0.1, 0.12), Scenery.GREENS[0], 80.0)
	_cyl("paint", at + Vector3(0, 0.48, 0), 0.07, 0.06, 0.1, 8, Color(0.92, 0.9, 0.86))


## A stone planter: a shrub with a few flowers in it.
func _planter(at: Vector3, s: float) -> void:
	_box("paint", at + Vector3(0, 0.3 * s, 0), Vector3(0.9, 0.6, 0.9) * s, Color(0.7, 0.68, 0.64))
	_box("paint", at + Vector3(0, 0.61 * s, 0), Vector3(0.98, 0.05, 0.98) * s, Color(0.77, 0.75, 0.71))
	_box("soil", at + Vector3(0, 0.64 * s, 0), Vector3(0.84, 0.012, 0.84) * s)
	var kit := _plants(at)
	for i in 5:
		var a := TAU * i / 5.0
		_leafy(kit, at + Vector3(cos(a) * 0.2, 0.75 + 0.1 * (i % 2), sin(a) * 0.2) * s, Vector3(0.32, 0.36, 0.32) * s,
			Scenery.GREENS[i % Scenery.GREENS.size()], 40.0)
	var flowers := [Color("e85d75"), Color("f6c445"), Color("f4f1ea"), Color("b07ad8")]
	for i in 4:
		var a := TAU * i / 4.0 + 0.6
		_blob("paint", at + Vector3(cos(a) * 0.3, 1.02 + 0.06 * (i % 2), sin(a) * 0.3) * s, Vector3(0.07, 0.055, 0.07) * s, 6, 3,
			flowers[(i + int(absf(at.x) * 3.0)) % flowers.size()])


## The clubhouse at the terrace's right: plaster walls, a roof of clay tiles with eaves, gable ends and a chimney, a
## glass front onto the bar room inside (a counter, shelves of bottles, pendant lamps: lit in the evening), a door,
## windows, wall lamps, and the club's sign over the glass. The outdoor bar runs along its west wall, facing the terrace,
## with stools and bottles; people stand at it (its spots are the director's coffee trips).
func _clubhouse() -> void:
	var r := HOUSE
	var x0 := r.position.x
	var x1 := r.end.x
	var z0 := r.position.y
	var z1 := r.end.y
	var h := HOUSE_H
	var t := 0.2
	var cx := (x0 + x1) * 0.5
	var zm := (z0 + z1) * 0.5
	# the walls: the back and the sides whole, the front round the glass front and the door
	_box("plaster", Vector3(cx, h * 0.5, z0 + t * 0.5), Vector3(x1 - x0, h, t))
	for wx: float in [x0 + t * 0.5, x1 - t * 0.5]:
		_box("plaster", Vector3(wx, h * 0.5, zm), Vector3(t, h, z1 - z0 - 2.0 * t))
	var gx0 := x0 + 0.35
	var gx1 := x0 + 3.25
	var dx0 := gx1 + 0.3
	var dx1 := dx0 + 1.0
	var gh := 2.5
	var dh := 2.2
	var zf := z1 - t * 0.5
	_box("plaster", Vector3((x0 + gx0) * 0.5, h * 0.5, zf), Vector3(gx0 - x0, h, t))
	_box("plaster", Vector3((gx1 + dx0) * 0.5, h * 0.5, zf), Vector3(dx0 - gx1, h, t))
	_box("plaster", Vector3((dx1 + x1) * 0.5, h * 0.5, zf), Vector3(x1 - dx1, h, t))
	_box("plaster", Vector3((gx0 + gx1) * 0.5, (gh + h) * 0.5, zf), Vector3(gx1 - gx0, h - gh, t))
	_box("plaster", Vector3((dx0 + dx1) * 0.5, (dh + h) * 0.5, zf), Vector3(dx1 - dx0, h - dh, t))
	_box("plaster", Vector3((gx0 + gx1) * 0.5, 0.2, zf), Vector3(gx1 - gx0, 0.4, t))
	_box("paint", Vector3(cx, 0.06, zm), Vector3(x1 - x0 + 0.08, 0.12, z1 - z0 + 0.08), Color(0.55, 0.52, 0.48))   # the plinth
	# the glass front: panes in a dark frame; the bar room shows through
	_panel("house_glass", Vector3(gx0, 0, z1 - 0.1), Vector3(gx1, 0, z1 - 0.1), 0.4, gh)
	for k in 4:
		_box("frame", Vector3(lerpf(gx0, gx1, k / 3.0), (0.4 + gh) * 0.5, z1 - 0.08), Vector3(0.06, gh - 0.4, 0.08))
	for fy: float in [0.42, gh - 0.02]:
		_beam("frame", Vector3(gx0, fy, z1 - 0.08), Vector3(gx1, fy, z1 - 0.08), 0.08, 0.06)
	# the door: wood with a glass panel, a handle, a step in front
	_box("wood", Vector3((dx0 + dx1) * 0.5, dh * 0.5, z1 - 0.12), Vector3(dx1 - dx0, dh, 0.06))
	_quad("window", Vector3(dx0 + 0.22, 1.05, z1 - 0.085), Vector3(dx1 - 0.22, 1.05, z1 - 0.085), Vector3(dx1 - 0.22, 1.95, z1 - 0.085),
		Vector3(dx0 + 0.22, 1.95, z1 - 0.085), Vector3.BACK, Color.WHITE, parts, ROOM_UV[1])
	_box("metal", Vector3(dx1 - 0.14, 1.05, z1 - 0.07), Vector3(0.03, 0.3, 0.04), Color(0.75, 0.72, 0.66))
	_box("paint", Vector3((dx0 + dx1) * 0.5, 0.05, z1 + 0.25), Vector3(dx1 - dx0 + 0.3, 0.1, 0.5), Color(0.6, 0.58, 0.54))
	# windows: two on the east wall (the phone's camera sees it), one at the back
	for wz: float in [z0 + 1.4, z1 - 1.5]:
		_window(Vector3(x1 + 0.01, 1.6, wz), Vector3.RIGHT, 1.3, 1.2)
	_window(Vector3(cx, 1.6, z0 - 0.01), Vector3.FORWARD, 2.0, 1.2)
	# the roof: clay tiles in two slopes from the ridge (along x) out past the walls, the gable ends, a fascia, a chimney
	var ex := EAVE * 0.9
	var slope := (RIDGE_H - h) / (zm - z0)
	var ye := h - EAVE * slope
	var tile_col := Color.WHITE
	for side: float in [-1.0, 1.0]:
		var ze := zm + side * ((z1 - z0) * 0.5 + EAVE)
		var nrm := Vector3(0, 1, side * slope).normalized()
		_quad("roof", Vector3(x0 - ex, ye, ze), Vector3(x1 + ex, ye, ze), Vector3(x1 + ex, RIDGE_H, zm), Vector3(x0 - ex, RIDGE_H, zm), nrm, tile_col)
		_beam("paint", Vector3(x0 - ex, ye - 0.06, ze), Vector3(x1 + ex, ye - 0.06, ze), 0.06, 0.16, Color(0.36, 0.25, 0.18))
		for gx: float in [x0 - ex, x1 + ex]:
			_beam("paint", Vector3(gx, ye - 0.04, ze), Vector3(gx, RIDGE_H - 0.02, zm), 0.07, 0.16, Color(0.36, 0.25, 0.18))
	_beam("paint", Vector3(x0 - ex, RIDGE_H + 0.03, zm), Vector3(x1 + ex, RIDGE_H + 0.03, zm), 0.2, 0.12, Color(0.62, 0.34, 0.24))
	for gx: float in [x0, x1]:
		var n := Vector3(signf(gx - cx), 0, 0)
		var pg := _part("plaster")
		var pa := Vector3(gx, h, z0)
		var pb := Vector3(gx, h, z1)
		var pc := Vector3(gx, RIDGE_H, zm)
		_tri(pg, pa, pb, pc, n, n, n, _uv("plaster", pa, n), _uv("plaster", pb, n), _uv("plaster", pc, n), Color.WHITE)
	_box("plaster", Vector3(x1 - 1.1, RIDGE_H + 0.1, z0 + 1.3), Vector3(0.55, 1.6, 0.55))
	_box("paint", Vector3(x1 - 1.1, RIDGE_H + 0.93, z0 + 1.3), Vector3(0.7, 0.08, 0.7), Color(0.4, 0.38, 0.36))
	# the bar room inside: a wooden floor, the counter along the back wall with shelves of bottles over it, a coffee
	# machine, pendant lamps, a table by the glass
	_flat("deck", Rect2(x0 + t, z0 + t, x1 - x0 - 2.0 * t, z1 - z0 - 2.0 * t), 0.015)
	var kz := z0 + t + 0.36
	_box("wood", Vector3(cx + 0.2, 0.52, kz), Vector3(3.9, 1.04, 0.62))
	_box("paint", Vector3(cx + 0.2, 1.07, kz + 0.04), Vector3(4.0, 0.06, 0.74), Color(0.93, 0.92, 0.9))
	_box("metal", Vector3(cx - 1.2, 1.28, kz), Vector3(0.5, 0.36, 0.42), Color(0.78, 0.79, 0.8))
	for sy: float in [1.55, 2.05]:
		_box("wood", Vector3(cx + 0.2, sy, z0 + t + 0.13), Vector3(3.6, 0.04, 0.26))
		_bottles(Vector3(cx - 1.5, sy + 0.02, z0 + t + 0.13), Vector3(cx + 1.9, sy + 0.02, z0 + t + 0.13), 14)
	for px: float in [x0 + 1.3, cx, x1 - 1.3]:
		_beam("frame", Vector3(px, h, 1.2), Vector3(px, 2.45, 1.2), 0.012, 0.012)
		_cyl("metal", Vector3(px, 2.22, 1.2), 0.17, 0.05, 0.22, 10, Color(0.15, 0.15, 0.16))
		_blob("bulb", Vector3(px, 2.2, 1.2), Vector3(0.07, 0.07, 0.07), 6, 4)
	_bistro_table(Vector3(gx0 + 1.0, 0, z1 - 1.0))
	_stool(Vector3(gx0 + 0.45, 0, z1 - 1.0))
	_stool(Vector3(gx0 + 1.55, 0, z1 - 1.0))
	lamps.append({"kind": "omni", "id": "house_room", "position": Vector3(cx, 2.4, zm), "colour": Color("ffcf94"),
		"evening": HOUSE_EVENING * 1.2, "range": 6.5})
	# wall lamps either side of the front, and the patio in front of it: planters by the door
	for lx: float in [x0 + 0.17, dx1 + 0.35]:
		var lp := Vector3(lx, 2.3, z1 + 0.1)
		_box("metal", lp + Vector3(0, 0, -0.04), Vector3(0.12, 0.26, 0.08), Color(0.14, 0.14, 0.15))
		_box("bulb", lp + Vector3(0, -0.02, 0.03), Vector3(0.09, 0.16, 0.06))
		lamps.append({"kind": "omni", "id": "house_lamp_%d" % lamps.size(), "position": lp + Vector3(0, -0.1, 0.35), "colour": Color("ffc882"),
			"evening": HOUSE_EVENING * 0.5, "range": 4.0})
		glows.append([lp + Vector3(0, -0.02, 0.1), 0.7, Color(1.0, 0.76, 0.45), 0.9])
	_planter(Vector3(dx0 - 0.4, 0, z1 + 0.5), 0.6)
	_planter(Vector3(x1 - 0.45, 0, z1 + 0.55), 0.6)
	# the outdoor bar: a long counter along the west wall with bottles and glasses on it, a coffee machine, a back bar of
	# bottles on the wall, two wall lamps, stools; people stand between the stools
	var bx := x0 - 0.95
	var bz0 := -1.3
	var bz1 := 4.15
	var bm := (bz0 + bz1) * 0.5
	_box("wood", Vector3(bx + 0.05, 0.52, bm), Vector3(0.62, 1.04, bz1 - bz0))
	_box("paint", Vector3(bx - 0.04, 1.07, bm), Vector3(0.78, 0.06, bz1 - bz0 + 0.12), Color(0.93, 0.92, 0.9))
	_box("paint", Vector3(bx - 0.29, 0.1, bm), Vector3(0.08, 0.06, bz1 - bz0), Color(0.15, 0.15, 0.16))
	_box("metal", Vector3(bx + 0.1, 1.27, -0.55), Vector3(0.45, 0.34, 0.4), Color(0.75, 0.76, 0.78))
	_box("paint", Vector3(bx - 0.13, 1.3, -0.55), Vector3(0.02, 0.12, 0.3), Color(0.12, 0.12, 0.13))
	for k in 3:
		_cyl("metal", Vector3(bx + 0.08, 1.1, 1.0 + 0.25 * k), 0.025, 0.025, 0.32, 6, Color(0.8, 0.8, 0.82))
	_bottles(Vector3(bx + 0.18, 1.1, 2.1), Vector3(bx + 0.18, 1.1, 3.7), 7)
	for k in 4:
		_cyl("house_glass", Vector3(bx - 0.18, 1.1, 0.15 + 0.6 * k), 0.035, 0.04, 0.13, 8)
	for sy: float in [1.5, 1.95]:
		_box("wood", Vector3(x0 - 0.13, sy, bm), Vector3(0.26, 0.04, bz1 - bz0 - 0.6))
		_bottles(Vector3(x0 - 0.13, sy + 0.02, bz0 + 0.5), Vector3(x0 - 0.13, sy + 0.02, bz1 - 0.5), 16)
	for lz: float in [0.0, 2.7]:
		var lp := Vector3(x0 - 0.09, 2.45, lz)
		_box("metal", lp, Vector3(0.1, 0.22, 0.14), Color(0.14, 0.14, 0.15))
		_box("bulb", lp + Vector3(-0.07, -0.04, 0), Vector3(0.06, 0.14, 0.1))
		glows.append([lp + Vector3(-0.15, -0.04, 0), 0.6, Color(1.0, 0.76, 0.45), 0.8])
	lamps.append({"kind": "omni", "id": "bar_lamp", "position": Vector3(bx - 0.5, 2.5, bm), "colour": Color("ffcf8f"),
		"evening": HOUSE_EVENING * 1.3, "range": 7.0})
	for i in 6:
		_stool(Vector3(bx - 0.75, 0, -1.1 + 1.0 * i))
	var spots: Array = []
	for i in 5:
		var sz := -0.6 + 1.0 * i
		spots.append([snappedf(bx - 0.62, 0.01), 0, snappedf(sz, 0.01)])
		_node("bar_%d" % i, Vector3(bx - 0.62, 0, sz))
		_node("bar_%d_lane" % i, Vector3(5.6, 0, sz))
		_edge("bar_%d" % i, "bar_%d_lane" % i)
	rooms.append({"id": "bar", "name": "Bar", "purpose": "kitchen", "bounds": [[5.4, 0, -1.4], [x0, h, z1]], "spots": spots,
		"facing": PI / 2.0, "capacity": 5, "sign": "bar_sign", "rules": "the club bar: people stand at the counter for a drink"})
	# the bar's neon on a board at the counter's end, facing the terrace and the cameras
	var nz := bz1 + 0.02
	for s: float in [-1.0, 1.0]:
		_box("metal", Vector3(bx + s * 0.4, 1.35, nz), Vector3(0.04, 0.5, 0.04), Color(0.14, 0.14, 0.15))
	_box("paint", Vector3(bx, 1.82, nz), Vector3(1.05, 0.5, 0.04), Color(0.1, 0.1, 0.12))
	signs.append({"id": "bar_sign", "kind": "neon_sign", "position": [bx, 1.82, snappedf(nz + 0.022, 0.001)],
		"rotation": [0, 0, 0, 1], "size": [0.95, 0.42], "normal": [0, 0, 1]})
	# the club's name over the glass front, on a board along the eave's fascia: on the wall the eave would hide it
	# from the cameras, which look down on it
	var lw := 2.4
	var lh := 0.4
	var lxc := (gx0 + gx1) * 0.5
	var lz := z1 + EAVE + 0.055
	var ly := ye + 0.02 - (lh + 0.12) * 0.5
	_box("paint", Vector3(lxc, ly, lz), Vector3(lw + 0.14, lh + 0.12, 0.05), Color(0.2, 0.14, 0.1))
	signs.append({"id": "club_logo", "kind": "logo", "position": [snappedf(lxc, 0.001), snappedf(ly, 0.001), snappedf(lz + 0.027, 0.001)],
		"rotation": [0, 0, 0, 1], "size": [lw, lh], "normal": [0, 0, 1],
		"content": "the world's name over the clubhouse's glass front, on the eave"})


## A row of bottles from a to b (green, amber, clear, red), some taller.
func _bottles(a: Vector3, b: Vector3, n: int) -> void:
	var cols := [Color("2f6e4a"), Color("b5762e"), Color("cfd8d2"), Color("8a3b2c"), Color("3f5f8a")]
	for i in n:
		var p := a.lerp(b, (i + 0.5) / n)
		var tall := 0.24 if i % 3 != 1 else 0.3
		_cyl("paint", p, 0.035, 0.03, tall * 0.7, 6, cols[(i * 7) % cols.size()])
		_cyl("paint", p + Vector3(0, tall * 0.7, 0), 0.03, 0.012, tall * 0.3, 6, cols[(i * 7) % cols.size()])


## A window: the lit room behind it (one of the two rooms of textures/room.png, by turns), and a frame round it.
func _window(centre: Vector3, nrm: Vector3, w: float, h: float) -> void:
	var across := Vector3.UP.cross(nrm).normalized()
	var a := centre - across * w * 0.5 - Vector3.UP * h * 0.5
	var b := centre + across * w * 0.5 - Vector3.UP * h * 0.5
	_windows += 1
	_quad("window", a + nrm * 0.005, b + nrm * 0.005, b + Vector3.UP * h + nrm * 0.005, a + Vector3.UP * h + nrm * 0.005, nrm,
		Color.WHITE, parts, ROOM_UV[_windows % 2])
	# a frame round it
	var f := 0.06
	for e: Array in [[a, b], [a + Vector3.UP * h, b + Vector3.UP * h], [a, a + Vector3.UP * h], [b, b + Vector3.UP * h]]:
		_beam("frame", (e[0] as Vector3) + nrm * 0.03, (e[1] as Vector3) + nrm * 0.03, f, f)


func _stool(at: Vector3) -> void:
	_cyl("metal", at, 0.18, 0.18, 0.02, 10, Color(0.16, 0.17, 0.19))
	_cyl("metal", at, 0.03, 0.03, 0.72, 8, Color(0.16, 0.17, 0.19))
	_cyl("wood", at + Vector3(0, 0.72, 0), 0.19, 0.19, 0.05, 12)


## The club corner, left of the terrace: the shop kiosk (in the clubhouse's style: plaster walls, a tiled roof; a
## striped awning, rackets on its wall) and the club board (a cork board with notes on two posts). A click on either
## opens the shop or the board.
func _corner() -> void:
	var kx := -11.4
	var kz := 2.3
	var w := 2.8
	var d := 2.2
	var h := 2.5
	var t := 0.12
	var zf := kz + d * 0.5
	_box("plaster", Vector3(kx, h * 0.5, kz - d * 0.5 + t * 0.5), Vector3(w, h, t))
	for s: float in [-1.0, 1.0]:
		_box("plaster", Vector3(kx + s * (w * 0.5 - t * 0.5), h * 0.5, kz), Vector3(t, h, d - 2.0 * t))
		_box("plaster", Vector3(kx + s * (w * 0.5 - 0.16), 1.5, zf - t * 0.5), Vector3(0.32, 1.0, t))
	_box("plaster", Vector3(kx, 0.5, zf - t * 0.5), Vector3(w, 1.0, t))
	_box("plaster", Vector3(kx, 2.25, zf - t * 0.5), Vector3(w, 0.5, t))
	_box("paint", Vector3(kx, 0.05, kz), Vector3(w + 0.06, 0.1, d + 0.06), Color(0.55, 0.52, 0.48))
	_flat("deck", Rect2(kx - w * 0.5 + t, kz - d * 0.5 + t, w - 2.0 * t, d - 2.0 * t), 0.012)
	_box("wood", Vector3(kx, 1.03, zf - 0.12), Vector3(w - 0.1, 0.06, 0.45))
	# the roof: clay tiles in two slopes from a ridge along x, the gable ends, a fascia
	var rh := h + 0.7
	var ov := 0.32
	var slope := (rh - h) / (d * 0.5)
	var ye := h - ov * slope
	for side: float in [-1.0, 1.0]:
		var ze := kz + side * (d * 0.5 + ov)
		var nrm := Vector3(0, 1, side * slope).normalized()
		_quad("roof", Vector3(kx - w * 0.5 - 0.25, ye, ze), Vector3(kx + w * 0.5 + 0.25, ye, ze), Vector3(kx + w * 0.5 + 0.25, rh, kz),
			Vector3(kx - w * 0.5 - 0.25, rh, kz), nrm)
		_beam("paint", Vector3(kx - w * 0.5 - 0.25, ye - 0.05, ze), Vector3(kx + w * 0.5 + 0.25, ye - 0.05, ze), 0.05, 0.13, Color(0.36, 0.25, 0.18))
	_beam("paint", Vector3(kx - w * 0.5 - 0.25, rh + 0.03, kz), Vector3(kx + w * 0.5 + 0.25, rh + 0.03, kz), 0.16, 0.1, Color(0.62, 0.34, 0.24))
	for gx: float in [kx - w * 0.5, kx + w * 0.5]:
		var n := Vector3(signf(gx - kx), 0, 0)
		var pa := Vector3(gx, h, kz - d * 0.5)
		var pb := Vector3(gx, h, kz + d * 0.5)
		var pc := Vector3(gx, rh, kz)
		_tri(_part("plaster"), pa, pb, pc, n, n, n, _uv("plaster", pa, n), _uv("plaster", pb, n), _uv("plaster", pc, n), Color.WHITE)
	# rackets on the back wall, a row of balls in tubes
	var rc := [Color("e4572e"), Color("29a19c"), Color("f3a712"), Color("6c5ce7"), Color("2e86de")]
	for i in 5:
		var rx := kx - 1.0 + 0.5 * i
		var at := Vector3(rx, 1.75, kz - d * 0.5 + 0.14)
		_blob("paint", at + Vector3(0, 0.12, 0), Vector3(0.17, 0.21, 0.025), 10, 5, rc[i])
		_box("paint", at + Vector3(0, -0.2, 0), Vector3(0.04, 0.24, 0.04), Color(0.12, 0.12, 0.13))
	for i in 4:
		_cyl("paint", Vector3(kx - 0.9 + 0.6 * i, 1.06, kz + d * 0.5 - 0.15), 0.045, 0.045, 0.26, 8, Color(0.85, 0.92, 0.25))
	# the awning under the sign: stripes in the club's blue and white, with a scalloped edge
	for i in 8:
		var x0 := kx - w * 0.5 + 0.05 + (w - 0.1) * i / 8.0
		var x1 := kx - w * 0.5 + 0.05 + (w - 0.1) * (i + 1) / 8.0
		var col := Color("3b78ad") if i % 2 == 0 else Color(0.97, 0.96, 0.93)
		var za := zf + 0.72
		var top := 1.99
		var low := 1.62
		var nrm := Vector3(0, za - zf, top - low).normalized()
		_quad("fabric", Vector3(x0, top, zf), Vector3(x1, top, zf), Vector3(x1, low, za), Vector3(x0, low, za), nrm, col)
		_quad("fabric", Vector3(x0, low, za), Vector3(x1, low, za), Vector3(x1, low - 0.12, za), Vector3(x0, low - 0.12, za), Vector3.BACK, col)
	var spots: Array = []
	for i in 4:
		spots.append([snappedf(kx - 1.05 + 0.7 * i, 0.01), 0, snappedf(kz + d * 0.5 + 1.05, 0.01)])
	rooms.append({"id": "shop", "name": "Shop", "purpose": "other", "bounds": [[kx - w * 0.5 - 0.2, 0, kz - d * 0.5], [kx + w * 0.5 + 0.2, h + 0.2, kz + d * 0.5 + 0.8]],
		"spots": spots, "facing": 0.0, "capacity": 4, "sign": "shop_sign",
		"rules": "the club shop: people shopping stand in a row in front of the kiosk, facing out at the club"})
	signs.append({"id": "shop_sign", "kind": "shop_sign", "position": [kx, 2.25, snappedf(zf + 0.004, 0.001)], "rotation": [0, 0, 0, 1],
		"size": [1.5, 0.36], "normal": [0, 0, 1]})
	for i in spots.size():
		_node("shop_%d" % i, Vector3(spots[i][0], 0, spots[i][2]))
	# the club board
	var bx := -11.2
	var bz := 6.9
	for s: float in [-1.0, 1.0]:
		_box("wood", Vector3(bx + s * 1.05, 1.0, bz), Vector3(0.1, 2.0, 0.1))
	_box("wood", Vector3(bx, 1.45, bz), Vector3(2.3, 1.25, 0.08))
	_box("paint", Vector3(bx, 1.45, bz + 0.045), Vector3(2.12, 1.08, 0.01), Color("b58b5a"), Basis(), parts, ["bottom", "back"])
	var notes := [Color("fff3b0"), Color("bde0fe"), Color("ffc8dd"), Color("caffbf"), Color("ffd6a5"), Color("ffffff")]
	for i in 9:
		var nx := bx - 0.8 + 0.4 * (i % 5) + (0.1 if i >= 5 else 0.0)
		var ny := 1.72 - 0.42 * int(i / 5) + (0.05 if i % 2 else -0.04)
		_box("paint", Vector3(nx, ny, bz + 0.055), Vector3(0.28, 0.32, 0.006), notes[i % notes.size()], Basis(Vector3.BACK, (i % 3 - 1) * 0.08), parts, ["bottom", "back"])
	_box("paint", Vector3(bx, 2.15, bz), Vector3(2.45, 0.08, 0.2), Color(0.2, 0.21, 0.23))
	rooms.append({"id": "board", "name": "Club board", "purpose": "other", "bounds": [[bx - 1.3, 0, bz - 0.4], [bx + 1.3, 2.3, bz + 1.1]],
		"spots": [[bx - 0.5, 0, bz + 0.9], [bx + 0.5, 0, bz + 0.9]], "facing": PI, "capacity": 2, "sign": "board_sign",
		"rules": "the club board: proof, asks and cheers (the board panel opens on a click)"})
	signs.append({"id": "board_sign", "kind": "board_sign", "position": [bx, 2.42, bz + 0.02], "rotation": [0, 0, 0, 1], "size": [1.5, 0.36],
		"normal": [0, 0, 1]})
	_node("board_0", Vector3(bx - 0.5, 0, bz + 0.9))
	_node("board_1", Vector3(bx + 0.5, 0, bz + 0.9))
	_planter(Vector3(-13.0, 0, 8.6), 0.8)
	_planter(Vector3(-9.2, 0, -1.0), 0.7)


## Benches by the courts: for the players and the people waiting for a court (three seats each).
func _benches() -> void:
	var defs := [
		["bench_c1_out", Vector3(-11.55, 0, -16.6), PI / 2.0, "outer_l"],
		["bench_c1_mid", Vector3(-0.85, 0, -8.6), -PI / 2.0, "walk"],
		["bench_c2_mid", Vector3(0.85, 0, -17.4), PI / 2.0, "walk"],
		["bench_c2_out", Vector3(11.55, 0, -16.6), -PI / 2.0, "outer_r"],
	]
	var order := 30
	for d: Array in defs:
		var at: Vector3 = d[1]
		var yaw: float = d[2]
		var b := Basis(Vector3.UP, yaw)
		_box("wood", at + b * Vector3(0, 0.44, 0), Vector3(2.2, 0.06, 0.42), Color.WHITE, b, parts, [])
		_box("wood", at + b * Vector3(0, 0.72, -0.22), Vector3(2.2, 0.28, 0.05), Color.WHITE, b, parts, [])
		for s: float in [-0.9, 0.9]:
			_box("metal", at + b * Vector3(s, 0.22, 0), Vector3(0.06, 0.44, 0.4), Color(0.16, 0.17, 0.19), b)
			_box("metal", at + b * Vector3(s, 0.58, -0.22), Vector3(0.05, 0.3, 0.05), Color(0.16, 0.17, 0.19), b)
		for k in 3:
			var p := at + b * Vector3(-0.72 + 0.72 * k, 0, 0.02)
			_seat("%s_%d" % [d[0], k], p, yaw, "sit", String(d[3]), order)
			order += 1
		_kit_bags(at, b, defs.find(d))


## The players' things beside a bench (`at`, turned `b`), off its seats: a racket bag with a towel folded on it and a
## racket by it at one end; water bottles, a tube of balls and two loose balls at the other. `n` picks the colours.
func _kit_bags(at: Vector3, b: Basis, n: int) -> void:
	var bags := [Color(0.02, 0.03, 0.09), Color(0.35, 0.02, 0.03), Color(0.025, 0.025, 0.03), Color(0.01, 0.16, 0.17)]
	var towels := [Color(0.8, 0.8, 0.78), Color(0.35, 0.5, 0.7), Color(0.8, 0.8, 0.78), Color(0.75, 0.55, 0.15)]
	var faces := [Color(0.02, 0.1, 0.4), Color(0.03, 0.03, 0.035), Color(0.6, 0.05, 0.04), Color(0.03, 0.03, 0.035)]
	var e := 1.0 if n % 2 == 0 else -1.0   # the bag's end of the bench
	var bag := at + b * Vector3(e * 1.48, 0, 0.04)
	var yb := b * Basis(Vector3.UP, 0.12 * e)
	_box("fabric", bag + Vector3(0, 0.15, 0), Vector3(0.66, 0.3, 0.3), bags[n % 4], yb)
	for s: float in [-0.12, 0.12]:   # the two handles, over its top
		_box("fabric", bag + yb * Vector3(s, 0.33, 0), Vector3(0.03, 0.05, 0.22), Color(0.02, 0.02, 0.02), yb)
	_box("fabric", bag + yb * Vector3(0.08, 0.31, 0), Vector3(0.36, 0.025, 0.26), towels[n % 4], yb)
	# a racket on the ground by the bag: its face, the frame's throat and the grip
	var rb := yb * Basis(Vector3.UP, 0.5 * e)
	var r := bag + b * Vector3(0, 0, 0.5)
	_box("paint", r + rb * Vector3(0, 0.02, 0), Vector3(0.26, 0.036, 0.3), faces[n % 4], rb)
	_box("paint", r + rb * Vector3(0, 0.02, 0.2), Vector3(0.1, 0.03, 0.12), faces[n % 4], rb)
	_box("paint", r + rb * Vector3(0, 0.018, 0.33), Vector3(0.034, 0.03, 0.15), Color(0.02, 0.02, 0.02), rb)
	# water bottles, a tube of balls and two balls at the other end
	var o := at + b * Vector3(-e * 1.3, 0, 0.12)
	for i in 2:
		var p := o + b * Vector3(-e * 0.09 * i, 0, 0.11 * i)
		_cyl("paint", p, 0.036, 0.036, 0.22, 10, [Color(0.02, 0.1, 0.45), Color(0.75, 0.75, 0.75)][(n + i) % 2], b)
		_cyl("paint", p + Vector3(0, 0.22, 0), 0.02, 0.018, 0.035, 8, Color(0.02, 0.02, 0.02), b)
	var t := o + b * Vector3(e * 0.08, 0, -0.14)
	_cyl("metal", t, 0.042, 0.042, 0.25, 10, Color(0.55, 0.56, 0.58), b)
	_cyl("paint", t + Vector3(0, 0.25, 0), 0.044, 0.044, 0.02, 10, Color(0.7, 0.8, 0.05), b)
	for i in 2:
		_blob("paint", o + b * Vector3(e * (0.2 + 0.09 * i), 0.033, 0.18 - 0.1 * i), Vector3(0.033, 0.033, 0.033), 8, 5,
			Color(0.62, 0.85, 0.06))


## The club's fence (dark green posts, rails, wire mesh) with soft hedges inside it and planters among them, and the
## gate in the north fence between the courts: two plaster pillars with lanterns, a beam with the club's sign under it,
## the gate's two leaves standing open.
func _fence_and_gate() -> void:
	var f := FENCE
	var green := Color(0.15, 0.24, 0.18)
	var fh := 1.9
	var gx := GATE_W * 0.5 + 0.3
	for r: Array in [[Vector3(f.position.x, 0, f.position.y), Vector3(-gx, 0, f.position.y)],
			[Vector3(gx, 0, f.position.y), Vector3(f.end.x, 0, f.position.y)],
			[Vector3(f.position.x, 0, f.position.y), Vector3(f.position.x, 0, f.end.y)],
			[Vector3(f.end.x, 0, f.position.y), Vector3(f.end.x, 0, f.end.y)],
			[Vector3(f.position.x, 0, f.end.y), Vector3(f.end.x, 0, f.end.y)]]:
		var a: Vector3 = r[0]
		var b: Vector3 = r[1]
		var n := maxi(1, ceili(a.distance_to(b) / 2.5))
		for i in n + 1:
			_cyl("metal", a.lerp(b, float(i) / n), 0.04, 0.04, fh, 8, green)
		_beam("metal", a + Vector3(0, fh, 0), b + Vector3(0, fh, 0), 0.05, 0.05, green)
		_beam("metal", a + Vector3(0, 0.08, 0), b + Vector3(0, 0.08, 0), 0.04, 0.04, green)
		_panel("wire", a, b, 0.08, fh)
	# hedges a little inside the fence (none behind the clubhouse); a planter in place of a bush every so often
	var hi := 0.62
	var runs := [[Vector3(f.position.x + hi, 0, f.position.y + hi), Vector3(-gx - 0.5, 0, f.position.y + hi)],
		[Vector3(gx + 0.5, 0, f.position.y + hi), Vector3(f.end.x - hi, 0, f.position.y + hi)],
		[Vector3(f.position.x + hi, 0, f.position.y + hi + 1.0), Vector3(f.position.x + hi, 0, f.end.y - hi)],
		[Vector3(f.end.x - hi, 0, f.position.y + hi + 1.0), Vector3(f.end.x - hi, 0, HOUSE.position.y - EAVE - 0.4)],
		[Vector3(f.end.x - hi, 0, HOUSE.end.y + EAVE + 0.6), Vector3(f.end.x - hi, 0, f.end.y - hi)],
		[Vector3(f.position.x + hi + 1.0, 0, f.end.y - hi), Vector3(f.end.x - hi - 1.0, 0, f.end.y - hi)]]
	var k := 0
	for r: Array in runs:
		var a: Vector3 = r[0]
		var b: Vector3 = r[1]
		var n := maxi(1, int(a.distance_to(b) / 0.85))
		for i in n + 1:
			var p := a.lerp(b, float(i) / n)
			k += 1
			if k % 11 == 0 and i > 0 and i < n:
				_planter(p, 0.75)
				continue
			var hgt := 1.05 + 0.18 * sin(k * 1.7) + 0.08 * sin(k * 0.53)
			var rad := 0.58 + 0.08 * sin(k * 2.3)
			var col: Color = Scenery.GREENS[k % Scenery.GREENS.size()] * Color(0.86, 0.9, 0.84)
			var kit := _plants(p)
			_leafy(kit, p + Vector3(0, hgt * 0.5, 0), Vector3(rad, hgt * 0.55, rad), col, 16.0)
			if k % 4 == 0:
				_leafy(kit, p + Vector3(0.15 * sin(k * 1.3), hgt * 0.92, 0.15 * cos(k * 1.3)),
					Vector3(rad * 0.6, hgt * 0.3, rad * 0.6), col * Color(1.06, 1.06, 1.04), 24.0)
			if k % 7 == 3:
				for fl in 3:
					var fa := k * 0.7 + fl * 2.1
					_blob("paint", p + Vector3(cos(fa) * rad * 0.8, hgt * (0.55 + 0.12 * fl), sin(fa) * rad * 0.8), Vector3(0.07, 0.06, 0.07), 6, 3,
						[Color("f4f1ea"), Color("e889a3"), Color("f6c445")][k % 3])
	# the gate: plaster pillars with caps and lanterns, a beam across, the club's sign hanging under it, the two leaves
	var gz := f.position.y
	for s: float in [-1.0, 1.0]:
		var px := s * (gx - 0.05)
		_box("plaster", Vector3(px, 1.35, gz), Vector3(0.6, 2.7, 0.6))
		_box("paint", Vector3(px, 2.74, gz), Vector3(0.74, 0.08, 0.74), Color(0.72, 0.68, 0.62))
		var lp := Vector3(px, 2.98, gz)
		_box("metal", lp + Vector3(0, -0.17, 0), Vector3(0.22, 0.05, 0.22), Color(0.12, 0.12, 0.13))
		_box("bulb", lp, Vector3(0.16, 0.3, 0.16))
		_cyl("metal", lp + Vector3(0, 0.15, 0), 0.16, 0.03, 0.12, 4, Color(0.12, 0.12, 0.13), Basis(Vector3.UP, PI / 4.0))
		lamps.append({"kind": "omni", "id": "gate_%d" % int(s > 0), "position": lp + Vector3(0, -0.1, 0.4), "colour": Color("ffc580"),
			"evening": LANTERN_EVENING * 1.4, "range": 5.0})
		glows.append([lp, 0.9, Color(1.0, 0.76, 0.45), 1.0])
		# a leaf of the gate, standing open outward
		var hinge := Vector3(s * (gx - 0.36), 0, gz - 0.05)
		var tip := hinge + Vector3(s * 0.32, 0, -1.85)
		_panel("wire", hinge, tip, 0.12, 1.75)
		for e: Array in [[hinge + Vector3(0, 0.1, 0), tip + Vector3(0, 0.1, 0)], [hinge + Vector3(0, 1.77, 0), tip + Vector3(0, 1.77, 0)],
				[hinge + Vector3(0, 0.1, 0), hinge + Vector3(0, 1.77, 0)], [tip + Vector3(0, 0.1, 0), tip + Vector3(0, 1.77, 0)]]:
			_beam("metal", e[0], e[1], 0.04, 0.04, green)
	_beam("wood", Vector3(-gx - 0.2, 2.6, gz), Vector3(gx + 0.2, 2.6, gz), 0.2, 0.22)
	var sw := 3.0
	var sh := 0.44
	var sy := 2.12
	for s: float in [-1.0, 1.0]:
		_beam("frame", Vector3(s * (sw * 0.5 - 0.2), 2.49, gz + 0.02), Vector3(s * (sw * 0.5 - 0.2), sy + sh * 0.5, gz + 0.02), 0.015, 0.015)
	_box("paint", Vector3(0, sy, gz), Vector3(sw + 0.14, sh + 0.12, 0.06), Color(0.2, 0.14, 0.1))
	signs.append({"id": "gate_logo", "kind": "logo", "position": [0, sy, snappedf(gz + 0.032, 0.001)], "rotation": [0, 0, 0, 1],
		"size": [sw, sh], "normal": [0, 0, 1], "content": "the world's name over the club's gate"})


## The grounds round the club: an island of grass (soft patches of lighter and darker green) with earth sides, the path
## from the gate out to its edge, and trees of three kinds (round, cypress, poplar) in belts round the club where they
## hide nothing from the cameras. Kept apart from the club's own meshes (the TV view fits the club, not the lawn).
func _grounds() -> void:
	var isl := ISLAND
	var cell := 1.5
	var nx := int(isl.size.x / cell)
	var nz := int(isl.size.y / cell)
	var gp := _part("grass", grounds)
	var y := -0.03
	# the soccer ground's meadow (tools/stadium_scenery.gd): patches a few metres across, darker and lusher or lighter
	# and drier (no fields: the island is all lawn)
	var fields := FastNoiseLite.new()
	fields.seed = 5150
	fields.frequency = 0.012
	fields.fractal_octaves = 3
	var tint := func(x: float, z: float) -> Color: return Scenery.land_tint(fields, x, z, 1000.0)
	for i in nx:
		for j in nz:
			var xa := isl.position.x + i * cell
			var za := isl.position.y + j * cell
			var q := [Vector3(xa, y, za), Vector3(xa + cell, y, za), Vector3(xa + cell, y, za + cell), Vector3(xa, y, za + cell)]
			var c: Array = []
			var u: Array = []
			for v: Vector3 in q:
				c.append(tint.call(v.x, v.z))
				u.append(_uv("grass", v, Vector3.UP))
			_tri_c(gp, q[0], q[1], q[2], Vector3.UP, u[0], u[1], u[2], c[0], c[1], c[2])
			_tri_c(gp, q[0], q[2], q[3], Vector3.UP, u[0], u[2], u[3], c[0], c[2], c[3])
	# the island's earth sides
	var corners := [Vector3(isl.position.x, 0, isl.position.y), Vector3(isl.end.x, 0, isl.position.y), Vector3(isl.end.x, 0, isl.end.y),
		Vector3(isl.position.x, 0, isl.end.y)]
	for i in 4:
		var a: Vector3 = corners[i]
		var b: Vector3 = corners[(i + 1) % 4]
		var out := Vector3(b.z - a.z, 0, a.x - b.x).normalized()
		if out.dot((a + b) * 0.5 - Vector3(isl.get_center().x, 0, isl.get_center().y)) < 0.0:
			out = -out
		_quad("soil", a + Vector3(0, y, 0), b + Vector3(0, y, 0), b + Vector3(0, -ISLAND_DEPTH, 0), a + Vector3(0, -ISLAND_DEPTH, 0), out,
			Color.WHITE, grounds)
	# the path from the gate out to the island's edge
	_flat("paving", Rect2(-1.6, isl.position.y, 3.2, FENCE.position.y - isl.position.y), 0.0, Color.WHITE, grounds)
	# trees: round ones, cypresses and poplars, at least 3.4 m apart, outside the fence and its hedges, off the path, and
	# none south of the club (between the cameras and the terrace)
	var rng := RandomNumberGenerator.new()
	rng.seed = 7
	var placed: Array[Vector3] = []
	var tries := 0
	while placed.size() < 150 and tries < 20000:
		tries += 1
		var at := Vector3(rng.randf_range(isl.position.x + 1.5, isl.end.x - 1.5), 0, rng.randf_range(isl.position.y + 1.5, isl.end.y - 1.5))
		if at.x > FENCE.position.x - 2.8 and at.x < FENCE.end.x + 2.8 and at.z > FENCE.position.y - 2.8 and at.z < FENCE.end.y + 2.8:
			continue
		if absf(at.x) < 3.6 and at.z < FENCE.position.y:
			continue
		if at.z > FENCE.end.y - 2.0 and absf(at.x) < 24.0:
			continue
		if at.x > FENCE.end.x and at.x < 27.0 and at.z > -8.0:
			continue   # by the clubhouse: in the phone's view, between its camera and the club
		var near := false
		for p: Vector3 in placed:
			if p.distance_to(at) < 3.4:
				near = true
				break
		if near:
			continue
		placed.append(at)
		var kind := rng.randf()
		if kind < 0.55:
			_round_tree(at, rng)
		elif kind < 0.8:
			_cypress(at, rng)
		else:
			_poplar(at, rng)


## One triangle facing up with a colour at each corner (the grass's patches).
func _tri_c(p: Part, a: Vector3, b: Vector3, c: Vector3, nrm: Vector3, ua: Vector2, ub: Vector2, uc: Vector2, ca: Color, cb: Color,
		cc: Color) -> void:
	var n0 := p.c.size()
	_tri(p, a, b, c, nrm, nrm, nrm, ua, ub, uc, ca)
	# _tri may have swapped b and c to turn the face: set the corners' colours by their positions
	for k in 3:
		var v := p.v[n0 + k]
		p.c[n0 + k] = ca if v == a else (cb if v == b else cc)


## A round tree: a bark trunk forking into branches under a crown of leaf cards (tools/stadium_scenery.gd).
func _round_tree(at: Vector3, rng: RandomNumberGenerator) -> void:
	var hgt := rng.randf_range(5.0, 8.0)
	Scenery.tree(_trees(ground_wood, at), _trees(ground_leaves, at), at, hgt, hgt * rng.randf_range(0.3, 0.36), rng,
		TREE_DENSITY, Color(0, 0, 0, 0), Scenery.PADEL_SPRAYS)


## A cypress: a short trunk and a tall narrow crown, dark, of four crowns one on another.
func _cypress(at: Vector3, rng: RandomNumberGenerator) -> void:
	var hgt := rng.randf_range(5.5, 8.5)
	var rr := rng.randf_range(0.75, 1.0)
	_trees(ground_wood, at).cylinder(at + Vector3(0, -0.1, 0), at + Vector3(0, 1.4, 0), 0.14, 0.1, "bark", 6, false)
	var leaves := _trees(ground_leaves, at)
	for k in 4:
		var f := 1.0 - 0.18 * k
		_leafy(leaves, at + Vector3(0, 1.1 + hgt * (0.12 + 0.2 * k), 0), Vector3(rr * f, hgt * 0.17, rr * f),
			Color(0.6, 0.72, 0.6), TREE_DENSITY)


## A poplar: a taller trunk and a narrow crown, light, of three crowns one on another.
func _poplar(at: Vector3, rng: RandomNumberGenerator) -> void:
	var hgt := rng.randf_range(7.0, 10.0)
	var rr := rng.randf_range(0.9, 1.2)
	_trees(ground_wood, at).cylinder(at + Vector3(0, -0.1, 0), at + Vector3(0, hgt * 0.5, 0), 0.16, 0.1, "bark", 6, false)
	var leaves := _trees(ground_leaves, at)
	for k in 3:
		var f := 1.0 - 0.2 * absf(k - 1.0)
		_leafy(leaves, at + Vector3(0, hgt * (0.38 + 0.2 * k), 0), Vector3(rr * f, hgt * 0.15, rr * f),
			Color(0.95, 1.0, 0.8), TREE_DENSITY)


## The kit of the club's plants that a plant standing at `at` goes in, by the area it is in: the bushes along the
## fence by its side (the gate's, the terrace's, court 1's with the club corner's planter, court 2's with the planters
## by the clubhouse's door), the olive tree by the bar's table, and the deck's two halves (their lanterns and side
## tables). Each has at most 8 omni lights in reach (the string lights, the lanterns, the clubhouse's and the gate's
## lamps); the floodlights are 8 spot lights in all.
func _plants(at: Vector3) -> Kit:
	var part := "deck_east"
	if at.z < -20.0:
		part = "gate"
	elif at.z > 11.0:
		part = "terrace_fence"
	elif at.x < -12.5:
		part = "court_1_side"
	elif at.x > 9.0:
		part = "court_2_side"
	elif at.x > 4.0:
		part = "bar"
	elif at.x < -1.6:
		part = "deck_west"
	return _kit_of(club_leaves, part)


## The kit (of `kits`: the trees' bark, or their leaves) that a tree round the club standing at `at` goes in: the
## club's side it is on. Only the gate's lamps reach a tree (a few leaves of those by the gate); the others pair with
## none, or with the few whose reach meets their part's box.
func _trees(kits: Dictionary, at: Vector3) -> Kit:
	var side := "west" if at.x < 0.0 else "east"
	if at.z < FENCE.position.y:
		side = "north"
	elif at.z > FENCE.end.y:
		side = "south"
	return _kit_of(kits, side)


static func _kit_of(kits: Dictionary, key: String) -> Kit:
	if not kits.has(key):
		kits[key] = Kit.new()
	return kits[key]


## A crown of leaf cards (tools/stadium_scenery.gd) in `kit` round `c`, radii `r`, its leaves tinted `tint` (white keeps
## the leaves' own green); `density` cards a square metre of its mean radius. Seeded by where it is, so a build is
## the same every time.
func _leafy(kit: Kit, c: Vector3, r: Vector3, tint: Color, density: float) -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = hash(Vector3i(roundi(c.x * 100.0), roundi(c.y * 100.0), roundi(c.z * 100.0)))
	Scenery.crown(kit, c, r, tint, rng, density, Scenery.PADEL_SPRAYS)


# --- seats, the walking routes -----------------------------------------------------------------------------------

## A seat: where a person sits (or stands) and faces; `lane` is the walking lane it is reached from (its approach
## point is a step in front of it).
func _seat(id: String, at: Vector3, yaw: float, pose: String, lane: String, fill_order: int) -> void:
	seats.append({"id": id, "floor": "club", "position": [snappedf(at.x, 0.01), 0, snappedf(at.z, 0.01)], "facing": snappedf(yaw, 0.0001),
		"pose": pose, "group": "stands", "fill_order": fill_order})
	var front := at + Vector3(sin(yaw), 0, cos(yaw)) * 0.62
	_node("seat_" + id, at)
	_node("seat_" + id + "_front", front)
	_edge("seat_" + id, "seat_" + id + "_front")
	var lane_pt := _lane_point(lane, front)
	if lane_pt.distance_to(front) > 0.05:
		_node("seat_" + id + "_lane", lane_pt)
		_edge("seat_" + id + "_front", "seat_" + id + "_lane")


## A place to stand in one of the crowd's groups (WorldCrowd: warmup, clubhouse): a seat with pose `stand`, a group and
## no fill order (nobody's home seat). Its route node, and its `_front` at `reach`, a point on a lane, where it is
## reached from.
func _stand(id: String, at: Vector3, yaw: float, group: String, reach: Vector3) -> void:
	seats.append({"id": id, "floor": "club", "position": [snappedf(at.x, 0.01), 0, snappedf(at.z, 0.01)],
		"facing": snappedf(yaw, 0.0001), "pose": "stand", "group": group})
	_node("seat_" + id, at)
	_node("seat_" + id + "_front", reach)
	_edge("seat_" + id, "seat_" + id + "_front")


## The crowd's other places (spec/docs/packs.md, "The padel club layout"): for people around (clubhouse), the lounge's
## open spots between its sofas and tables and the bar's counter; for people active now (warmup), the paving between
## each court and the fence, facing the court (they jog a few steps along the side and back); for people with no seat,
## the back of the terrace (the room `standing`: the crowd lays it out as rows facing the courts).
func _crowd_places() -> void:
	var lounge := [Vector3(-2.0, 0, 1.4), Vector3(3.2, 0, 1.4), Vector3(-6.5, 0, 4.3)]
	for i in lounge.size():
		var at: Vector3 = lounge[i]
		_stand("lounge_spot_%d" % i, at, PI, "clubhouse", Vector3(at.x, 0, 0.95 if at.z < 2.5 else 4.15))
	for i in 5:
		var z := -0.6 + 1.0 * i
		_stand("counter_%d" % i, Vector3(6.43, 0, z), PI / 2.0, "clubhouse", Vector3(5.6, 0, z))
	for side: float in [1.0, -1.0]:
		for i in 4:
			var z := -5.4 - 1.6 * i
			_stand("warmup_%s%d" % ["e" if side > 0 else "w", i], Vector3(side * 12.2, 0, z), -side * PI / 2.0, "warmup",
				Vector3(side * 12.6, 0, z))
	rooms.append({"id": "standing", "name": "Standing room", "purpose": "standing", "bounds": [[-6.6, 0, 6.5], [3.6, 2.2, 8.2]],
		"rules": "the back of the terrace: people who came when every seat was taken stand here in rows, facing the courts"})


## Where a point steps onto a lane: the lane's line at the point's x (lanes along x) or z (lanes along z).
func _lane_point(lane: String, p: Vector3) -> Vector3:
	match lane:
		"deck_0":
			return Vector3(p.x, 0, 0.95)
		"deck_1":
			return Vector3(p.x, 0, 4.15)
		"walk":
			return Vector3(0.0, 0, p.z)
		"outer_l":
			return Vector3(-12.6, 0, p.z)
		"outer_r":
			return Vector3(12.6, 0, p.z)
	return p


func _node(id: String, at: Vector3) -> void:
	for n: Array in nav_nodes:
		if n[0] == id:
			return
	nav_nodes.append([id, Vector3(snappedf(at.x, 0.01), 0, snappedf(at.z, 0.01))])


func _edge(a: String, b: String) -> void:
	nav_edges.append([a, b])


## The lanes: points along them every metre or so, joined in order; every node a lane passes through (a seat's lane
## point, a door, a bar spot's lane point) is joined in at its place.
func _navigation() -> void:
	var lanes := {
		"front": [Vector3(-12.6, 0, -2.3), Vector3(12.6, 0, -2.3)],
		"deck_0": [Vector3(-8.2, 0, 0.95), Vector3(5.6, 0, 0.95)],
		"deck_1": [Vector3(-8.2, 0, 4.15), Vector3(5.6, 0, 4.15)],
		"back": [Vector3(-12.6, 0, 7.9), Vector3(5.6, 0, 7.9)],
		"left": [Vector3(-8.2, 0, -2.3), Vector3(-8.2, 0, 7.9)],
		"bar": [Vector3(5.6, 0, -2.3), Vector3(5.6, 0, 7.9)],
		"walk": [Vector3(0.0, 0, -2.3), Vector3(0.0, 0, -23.6)],
		"outer_l": [Vector3(-12.6, 0, -2.3), Vector3(-12.6, 0, -23.6)],
		"outer_r": [Vector3(12.6, 0, -2.3), Vector3(12.6, 0, -23.6)],
		"far": [Vector3(-12.6, 0, -23.6), Vector3(12.6, 0, -23.6)],
		"corner": [Vector3(-12.6, 0, 4.55), Vector3(-8.2, 0, 4.55)],
		"aisle": [Vector3(-1.4, 0, -2.3), Vector3(-1.4, 0, 7.9)],
	}
	var on_lane := {}
	for lname: String in lanes:
		on_lane[lname] = []
	for n: Array in nav_nodes:
		var p: Vector3 = n[1]
		for lname: String in lanes:
			var a: Vector3 = lanes[lname][0]
			var b: Vector3 = lanes[lname][1]
			var t := _along(a, b, p)
			if t >= -0.001 and t <= 1.001 and a.lerp(b, clampf(t, 0, 1)).distance_to(p) < 0.03:
				(on_lane[lname] as Array).append([t, n[0]])
	for lname: String in lanes:
		var a: Vector3 = lanes[lname][0]
		var b: Vector3 = lanes[lname][1]
		var steps := maxi(1, int(a.distance_to(b) / 1.6))
		for i in steps + 1:
			var t := float(i) / steps
			var id := "%s_%d" % [lname, i]
			_node(id, a.lerp(b, t))
			(on_lane[lname] as Array).append([t, id])
		var pts: Array = on_lane[lname]
		pts.sort_custom(func(x: Array, y: Array) -> bool: return float(x[0]) < float(y[0]))
		for i in pts.size() - 1:
			if pts[i][1] != pts[i + 1][1]:
				_edge(pts[i][1], pts[i + 1][1])
	# lanes that cross: join their nodes where they meet
	for lname: String in lanes:
		for other: String in lanes:
			if lname >= other:
				continue
			var hit: Variant = _cross(lanes[lname], lanes[other])
			if hit == null:
				continue
			var near_a := _nearest(lname, hit as Vector3)
			var near_b := _nearest(other, hit as Vector3)
			if near_a != near_b and _pos(near_a).distance_to(_pos(near_b)) < 1.2:
				_edge(near_a, near_b)
	# the courts' side doors from the walkway beside each (the outer lanes, or the walk between the courts)
	for c: Dictionary in COURTS:
		for side_id in ["l", "r"]:
			var door := "%s_door_%s_out" % [c["id"], side_id]
			var at := _pos(door)
			var lane := "walk"
			for l: String in ["outer_l", "walk", "outer_r"]:
				if absf((lanes[l][0] as Vector3).x - at.x) < absf((lanes[lane][0] as Vector3).x - at.x):
					lane = l
			_edge(door, _nearest(lane, at))
	# the shop's and the board's spots from the corner lane
	for i in 4:
		_edge("shop_%d" % i, _nearest("corner", _pos("shop_%d" % i)))
	_edge("board_0", _nearest("back", _pos("board_0")))
	_edge("board_1", _nearest("back", _pos("board_1")))


static func _along(a: Vector3, b: Vector3, p: Vector3) -> float:
	var d := b - a
	return (p - a).dot(d) / maxf(d.length_squared(), 0.0001)


func _cross(l0: Array, l1: Array) -> Variant:
	var a: Vector3 = l0[0]
	var b: Vector3 = l0[1]
	var c: Vector3 = l1[0]
	var d: Vector3 = l1[1]
	var r := Vector2(b.x - a.x, b.z - a.z)
	var s := Vector2(d.x - c.x, d.z - c.z)
	var den := r.cross(s)
	if absf(den) < 0.0001:
		return null
	var q := Vector2(c.x - a.x, c.z - a.z)
	var t := q.cross(s) / den
	var u := q.cross(r) / den
	if t < -0.01 or t > 1.01 or u < -0.01 or u > 1.01:
		return null
	return a.lerp(b, t)


func _pos(id: String) -> Vector3:
	for n: Array in nav_nodes:
		if n[0] == id:
			return n[1]
	return Vector3.ZERO


func _nearest(lane_prefix: String, p: Vector3) -> String:
	var best := ""
	var bd := INF
	for n: Array in nav_nodes:
		var id := String(n[0])
		if not id.begins_with(lane_prefix + "_") or not id.trim_prefix(lane_prefix + "_").is_valid_int():
			continue
		var d := (n[1] as Vector3).distance_to(p)
		if d < bd:
			bd = d
			best = id
	return best


# --- the scene ---------------------------------------------------------------------------------------------------

func _material(mname: String) -> BaseMaterial3D:
	var d: Dictionary = MATS[mname]
	var m: BaseMaterial3D
	if d.has("grain") or d.has("pbr"):
		# a CC0 set's normal and ARM, under its own colour (pbr) or this tool's grain (grain)
		var slug := String(d.get("pbr", d.get("maps", "")))
		var size := String(d.get("size", "1k"))
		var dir := PACK.path_join("assets/textures/%s" % slug)
		var orm := ORMMaterial3D.new()
		if d.has("grain"):
			orm.albedo_texture = load(OUT.path_join("textures/%s.png" % d["grain"]))
			orm.albedo_color = d.get("colour", Color.WHITE)
		else:
			orm.albedo_texture = load(dir.path_join("%s_diff_%s.jpg" % [slug, size]))
			orm.albedo_color = d.get("tint", Color.WHITE)
		orm.normal_enabled = true
		orm.normal_texture = load(dir.path_join("%s_nor_gl_%s.jpg" % [slug, size]))
		orm.normal_scale = float(d.get("nscale", 1.0))
		orm.orm_texture = load(dir.path_join("%s_arm_%s.jpg" % [slug, size]))
		m = orm
	else:
		var s := StandardMaterial3D.new()
		if d.has("tex"):
			s.albedo_texture = load(OUT.path_join("textures/%s.png" % d["tex"]))
		s.albedo_color = d.get("colour", Color.WHITE)
		s.roughness = float(d.get("rough", 0.7))
		s.metallic = float(d.get("metal", 0.0))
		if d.get("emit_tex", false):
			s.emission_texture = s.albedo_texture
		m = s
	m.resource_name = mname
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	if d.get("vcol", false):
		m.vertex_color_use_as_albedo = true
		m.vertex_color_is_srgb = d.get("vsrgb", false)
	if d.has("spec"):
		m.metallic_specular = float(d["spec"])
	if d.get("glass", false):
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		m.cull_mode = BaseMaterial3D.CULL_DISABLED
		m.metallic_specular = 1.0
		m.rim_enabled = true
		m.rim = 0.35
		m.rim_tint = 0.2
	if d.get("blend", false):
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		m.cull_mode = BaseMaterial3D.CULL_DISABLED
	if d.has("emit"):
		m.emission_enabled = true
		m.emission = d["emit"]
		var day := float(d.get("emit_day", 0.0))
		m.emission_energy_multiplier = day
		m.set_meta("evening_gain", float(d.get("gain", 0.0)))
		m.set_meta("base_energy", day)
	return m


## A lamp's glow in the evening: a soft disc that always faces the camera, added to what is behind it; by day nearly
## nothing (EveningCycle: `energy` x m).
func _glow_material(colour: Color, energy: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.resource_name = "glow"
	m.albedo_color = Color.BLACK
	m.roughness = 1.0
	m.metallic_specular = 0.0
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.disable_receive_shadows = true
	m.disable_fog = true
	m.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	m.billboard_keep_scale = true
	m.emission_enabled = true
	m.emission = colour
	m.emission_texture = load(OUT.path_join("textures/glow.png"))
	m.emission_operator = BaseMaterial3D.EMISSION_OP_MULTIPLY   # the colour times the disc (the default adds them: a square)
	var day := energy * 0.001
	m.emission_energy_multiplier = day
	m.set_meta("base_energy", day)
	m.set_meta("evening_gain", 999.0)
	return m


func _commit(into: Dictionary, root: Node3D, owner: Node, prefix: String) -> void:
	var names := into.keys()
	names.sort()
	for mname: String in names:
		var p: Part = into[mname]
		if p.v.is_empty():
			continue
		var d: Dictionary = MATS[mname]
		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		for i in p.v.size():
			st.set_normal(p.n[i])
			st.set_uv(p.uv[i])
			st.set_color(p.c[i])
			st.add_vertex(p.v[i])
		st.index()
		st.generate_tangents()
		var mesh := st.commit()
		var bake := bool(d.get("bake", true))
		if bake:
			var err := mesh.lightmap_unwrap(Transform3D.IDENTITY, float(d.get("texel", 0.1)))
			if err != OK:
				printerr("club: lightmap unwrap of %s failed: %s" % [mname, error_string(err)])
		mesh.surface_set_material(0, _material(mname))
		mesh.resource_name = prefix + mname
		var path := OUT.path_join("meshes/%s%s.res" % [prefix, mname])
		var err2 := ResourceSaver.save(mesh, path, ResourceSaver.FLAG_COMPRESS)
		if err2 != OK:
			printerr("club: cannot save %s: %s" % [path, error_string(err2)])
		_written[path] = true
		var mi := MeshInstance3D.new()
		mi.name = prefix + mname
		mi.mesh = load(path) as Mesh
		mi.gi_mode = GeometryInstance3D.GI_MODE_STATIC if bake else GeometryInstance3D.GI_MODE_DISABLED
		if not bool(d.get("shadow", true)):
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		root.add_child(mi)
		mi.owner = owner
		print("  %s%s: %d triangles%s" % [prefix, mname, p.v.size() / 3, "" if bake else " (not baked)"])


static func _sorted_keys(d: Dictionary) -> Array:
	var keys := d.keys()
	keys.sort()
	return keys


## Removes the meshes in meshes/ that this run did not write: a part the club no longer has (as the one mesh its plants
## were before they were split by where they stand) would still ship in every build.
func _remove_stale_meshes() -> void:
	var dir := OUT.path_join("meshes")
	for f in DirAccess.get_files_at(dir):
		var path := dir.path_join(f)
		if f.get_extension() == "res" and not _written.has(path):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
			print("  %s: removed (no longer made)" % path)


## A kit's mesh (leaf cards, the trees' bark) as a node under `parent`: lit by the light probes and the live sun (not
## baked), casting shadows.
func _commit_kit(kit: Kit, mname: String, parent: Node3D, owner: Node, kmats: Dictionary) -> void:
	if kit.is_empty():
		return
	var mesh := kit.mesh(kmats)
	mesh.resource_name = mname
	var path := OUT.path_join("meshes/%s.res" % mname)
	var err := ResourceSaver.save(mesh, path, ResourceSaver.FLAG_COMPRESS)
	if err != OK:
		printerr("club: cannot save %s: %s" % [path, error_string(err)])
	_written[path] = true
	var mi := MeshInstance3D.new()
	mi.name = mname
	mi.mesh = load(path) as Mesh
	mi.gi_mode = GeometryInstance3D.GI_MODE_DYNAMIC
	parent.add_child(mi)
	mi.owner = owner
	var tris := 0
	for i in mesh.get_surface_count():
		tris += mesh.surface_get_array_len(i) / 3 if mesh.surface_get_array_index_len(i) <= 0 else mesh.surface_get_array_index_len(i) / 3
	print("  %s: %d triangles (lit by the probes)" % [mname, tris])


## The kits' materials: bark (CC0, 512) for the trunks; the leaves' sprays cut out by their alpha, and the hedge's
## leaves for the crowns' cores, both taking the tints their cards carry (sRGB, as the soccer pack's leaves).
func _kit_materials() -> Dictionary:
	var dir := PACK.path_join("assets/textures/bark_brown_02")
	var bark := ORMMaterial3D.new()
	bark.albedo_texture = load(dir.path_join("bark_brown_02_diff_512.jpg"))
	bark.normal_enabled = true
	bark.normal_texture = load(dir.path_join("bark_brown_02_nor_gl_512.jpg"))
	bark.orm_texture = load(dir.path_join("bark_brown_02_arm_512.jpg"))
	bark.resource_name = "bark"
	var cards := StandardMaterial3D.new()
	cards.albedo_texture = load(OUT.path_join("textures/leaves.png"))
	cards.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
	cards.alpha_scissor_threshold = 0.4
	cards.alpha_antialiasing_mode = BaseMaterial3D.ALPHA_ANTIALIASING_ALPHA_TO_COVERAGE
	cards.roughness = 0.8
	cards.metallic_specular = 0.3
	cards.backlight_enabled = true
	cards.backlight = Color(0.2, 0.26, 0.08)
	cards.resource_name = "leaf_cards"
	var core := StandardMaterial3D.new()
	core.albedo_texture = load(OUT.path_join("textures/hedge.png"))
	core.normal_enabled = true
	core.normal_texture = load(OUT.path_join("textures/hedge_normal.png"))
	core.roughness = 0.85
	core.metallic_specular = 0.3
	core.uv1_scale = Vector3.ONE / 1.2
	core.resource_name = "leaf_core"
	for m: BaseMaterial3D in [cards, core]:
		m.vertex_color_use_as_albedo = true
		m.vertex_color_is_srgb = true
	for m: BaseMaterial3D in [bark, cards, core]:
		m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	return {"bark": bark, "leaf_cards": cards, "leaf_core": core}


func _scene() -> Node3D:
	var root := Node3D.new()
	root.name = "Floor_club"
	var club := Node3D.new()
	club.name = "Club"
	root.add_child(club)
	club.owner = root
	_commit(parts, club, root, "")
	var gr := Node3D.new()
	gr.name = "Grounds"
	root.add_child(gr)
	gr.owner = root
	_commit(grounds, gr, root, "grounds_")
	var kmats := _kit_materials()
	for part: String in _sorted_keys(club_leaves):
		_commit_kit(club_leaves[part], "leaves_" + part, club, root, kmats)
	for side: String in _sorted_keys(ground_wood):
		_commit_kit(ground_wood[side], "grounds_trees_" + side, gr, root, kmats)
	for side: String in _sorted_keys(ground_leaves):
		_commit_kit(ground_leaves[side], "grounds_leaves_" + side, gr, root, kmats)
	var lights := Node3D.new()
	lights.name = "Lights"
	root.add_child(lights)
	lights.owner = root
	for l: Dictionary in lamps:
		var n: Light3D
		if l["kind"] == "spot":
			var s := SpotLight3D.new()
			s.spot_range = float(l["range"])
			s.spot_angle = float(l["angle"]) * 0.5
			s.spot_angle_attenuation = 0.8
			s.spot_attenuation = 1.0
			var pos: Vector3 = l["position"]
			var tgt: Vector3 = l["target"]
			s.transform = Transform3D(Basis.looking_at(tgt - pos, Vector3.UP), pos)
			n = s
		else:
			var o := OmniLight3D.new()
			o.omni_range = float(l["range"])
			o.omni_attenuation = 1.4
			o.position = l["position"]
			n = o
		n.name = String(l["id"])
		n.light_color = l["colour"]
		n.light_energy = 0.0
		# evening only: baked whole into the evening's lightmap (direct and bounce); at run time a static light only
		# lights what has no lightmap (the people and what they hold), and EveningCycle hides it by day
		n.light_bake_mode = Light3D.BAKE_STATIC
		# shadows at run time are the people's alone (the club's are in the lightmap), and each costs a shadow map
		# every frame someone moves: the floodlights keep theirs (the players' shadows on the court); the small lamps'
		# took the evening below 60 fps in the web build
		n.shadow_enabled = l["kind"] == "spot"
		n.light_volumetric_fog_energy = 0.0
		n.set_meta("day_energy", 0.0)
		n.set_meta("evening_energy", float(l["evening"]))
		n.set_meta("bake_static", true)
		n.add_to_group("office_lamps", true)
		n.visible = false
		lights.add_child(n)
		n.owner = root
	# the lamps' glows: a disc each, facing the camera, lit in the evening only
	var gnode := Node3D.new()
	gnode.name = "Glows"
	root.add_child(gnode)
	gnode.owner = root
	var quad := QuadMesh.new()
	quad.size = Vector2.ONE
	var gmats := {}
	for i in glows.size():
		var g: Array = glows[i]
		var key := "%s|%s" % [(g[2] as Color).to_html(), g[3]]
		if not gmats.has(key):
			gmats[key] = _glow_material(g[2], float(g[3]))
		var mi := MeshInstance3D.new()
		mi.name = "glow_%d" % i
		mi.mesh = quad
		mi.material_override = gmats[key]
		mi.position = g[0]
		mi.scale = Vector3.ONE * float(g[1])
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
		gnode.add_child(mi)
		mi.owner = root
	var lm := LightmapGI.new()
	lm.name = "LightmapGI"
	lm.quality = LightmapGI.BAKE_QUALITY_MEDIUM
	lm.bounces = 2
	lm.bounce_indirect_energy = 1.0
	lm.directional = false
	lm.interior = false
	lm.use_denoiser = true
	lm.denoiser_strength = 0.12
	lm.environment_mode = LightmapGI.ENVIRONMENT_MODE_CUSTOM_COLOR
	var variants := _bake_variants()
	var sd: Array = variants["day"]["sky_colour"]
	lm.environment_custom_color = Color(sd[0], sd[1], sd[2])
	lm.environment_custom_energy = 1.0
	lm.texel_scale = 1.0
	lm.max_texture_size = 4096
	lm.generate_probes_subdiv = LightmapGI.GENERATE_PROBES_SUBDIV_8
	lm.set_meta("bake_variants", variants)
	# the lightmaps as Basis Universal HDR (addons/office_tools): the GPU's own compressed HDR format at load, 1 byte
	# a texel, or RGBE9995 (4 bytes) on a GPU without one, where a lightmap compressed at import becomes half floats
	lm.set_meta("lightmap_basis", true)
	root.add_child(lm)
	lm.owner = root
	var rp := ReflectionProbe.new()
	rp.name = "Reflections"
	rp.update_mode = ReflectionProbe.UPDATE_ONCE
	rp.size = Vector3(30, 8, 38)
	rp.position = Vector3(0, 3.0, -7.0)
	rp.max_distance = 60.0
	rp.ambient_mode = ReflectionProbe.AMBIENT_DISABLED
	root.add_child(rp)
	rp.owner = root
	return root


# --- the look and the layout's details ---------------------------------------------------------------------------

## The look, shared with the soccer pack where the two worlds meet (the sky file, the background, the bloom, the fog),
## warmed toward the office's (its grade's tint, a warm sun and fill). The layout says where the sky file's sun is
## (environment.hdri.sun, found in the file: _environment), and the world turns the sky so it stands where SUN is.
const LOOK := {
	"exposure": 1.0,
	"hdri": {"slug": "kloofendal_48d_partly_cloudy_puresky", "source": "Poly Haven (CC0)", "intensity": 0.36,
		"evening_scale": {"objects": 0.25, "live": 0.62}},
	"bloom": {"day": [0.16, 0.4, 1.9], "evening": [0.62, 0.55, 0.9]},
	"grade": {"vignette": 0.2, "vignette_evening_add": 0.1, "tint": [1.03, 1.0, 0.95]},
	"background": {"stops": [0, 0.55, 1], "day": ["#5d9bd8", "#a7cdee", "#e4eef3"], "evening": ["#0d1330", "#2a2752", "#6a3d58"]},
	"fog": {"near": 110.0, "far": 280.0, "day": "#d9e5ec", "evening": "#1a1a34"},
	"evening": {"ease_rate_per_s": 2.2},
}
## The sun: a late afternoon's, low (32 degrees up) and warm, so the courts' frames and the trees cast long shadows
const SUN := {"id": "sun", "type": "directional", "position": [-26, 23.5, 21], "target": [0, 0, -6],
	"day": {"colour": "#ffe6c2", "intensity": 4.3}, "evening": {"colour": "#9fb4ff", "intensity": 0.5},
	"evening_live": {"colour": "#bccaff", "intensity": 2.4}}
const FILL := {"id": "window_fill", "type": "directional", "position": [24, 12, -14], "target": [0, 0, -6],
	"day": {"colour": "#ffe2c0", "intensity": 0.5}, "evening": {"colour": "#5d6fb8", "intensity": 0.2},
	"evening_live": {"colour": "#9aaae4", "intensity": 1.15}}
const SKY := {"id": "sky", "type": "hemisphere", "day": {"colour": "#d8e8f6", "ground_colour": "#6f7d4a", "intensity": 0.55},
	"evening": {"colour": "#4a5a96", "ground_colour": "#161c10", "intensity": 0.3},
	"evening_live": {"colour": "#8898ce", "ground_colour": "#323c2c", "intensity": 0.9}}


## One bake per time of day: the sun's bounce, the sky's colour, and in the evening the lamps (direct and bounce).
func _bake_variants() -> Dictionary:
	var out := {}
	for v in ["day", "evening"]:
		var st: Dictionary = SUN[v]
		var from := Vector3(SUN["position"][0], SUN["position"][1], SUN["position"][2])
		var to := Vector3(SUN["target"][0], SUN["target"][1], SUN["target"][2])
		var dir := (to - from).normalized()
		out[v] = {"lamps": v, "sky_energy": 1.0, "sky_colour": _sky_mean(v),
			"sun": {"direction": [dir.x, dir.y, dir.z], "colour": String(st["colour"]).trim_prefix("#"), "energy": float(st["intensity"]) / PI}}
	return out


## The sky the bake sees, one colour (as tools/build_floors.gd: the HDRI's mean at its intensity plus the hemisphere
## light's mean). Outdoors nothing covers the sky, so no gain.
func _sky_mean(variant: String) -> Array:
	var hd: Dictionary = LOOK["hdri"]
	var k := float(hd["intensity"]) * (float(hd["evening_scale"]["objects"]) if variant == "evening" else 1.0)
	var c := _hdri_mean(String(hd["slug"])) * k
	var st: Dictionary = SKY[variant]
	var top := Color.html(String(st["colour"])).srgb_to_linear()
	var bottom := Color.html(String(st["ground_colour"])).srgb_to_linear()
	var e := float(st["intensity"]) / PI
	c += Vector3(top.r + bottom.r, top.g + bottom.g, top.b + bottom.b) * 0.5 * e
	return [snappedf(c.x, 0.0001), snappedf(c.y, 0.0001), snappedf(c.z, 0.0001)]


func _hdri_mean(slug: String) -> Vector3:
	var path := ProjectSettings.globalize_path(PACK.path_join("assets/hdris/%s_1k.exr" % slug))
	var img := Image.load_from_file(path) if FileAccess.file_exists(path) else null
	if img == null or img.is_empty():
		printerr("club: no HDRI %s" % path)
		return Vector3(0.6, 0.7, 0.9)
	img.convert(Image.FORMAT_RGBF)
	var w := img.get_width()
	var h := img.get_height()
	var m := Vector3.ZERO
	var ws := 0.0
	for y in range(0, h, 2):
		var wt := cos((float(y) + 0.5) / h * PI - PI / 2.0)
		for x in range(0, w, 2):
			var px := img.get_pixel(x, y)
			m += Vector3(px.r, px.g, px.b) * wt
			ws += wt
	return m / ws


static func _quat(yaw: float) -> Array:
	var q := Quaternion(Vector3.UP, yaw)
	return [snappedf(q.x, 0.0001), snappedf(q.y, 0.0001), snappedf(q.z, 0.0001), snappedf(q.w, 0.0001)]


## The look (LOOK) with where the sky file's sun is (SkySun: its brightest spot, [u, v] in the picture).
func _environment() -> Dictionary:
	var env: Dictionary = LOOK.duplicate(true)
	var hd: Dictionary = env["hdri"]
	hd["sun"] = SkySun.find(PACK.path_join("assets/hdris/%s_1k.exr" % String(hd["slug"])))
	return env


func _write_layout() -> void:
	var d := {
		"id": "padel_club",
		"name": "Padel club",
		"units": "m",
		"axes": {"up": "+Y", "handedness": "right", "note": "glTF and Godot axes: +Y up; yaw 0 faces +Z; the default camera looks toward -Z from +Z"},
		"generator": {"tool": "client/tools/build_padel_club.gd", "light_modes": ["day", "evening"]},
		"floors": [{"id": "club", "name": "The club", "level_y": 0, "scene": "club/club.tscn"}],
		"lights": [SUN, FILL, SKY],
		"environment": _environment(),
		"seats": seats,
		"rooms": rooms,
		"signs": signs,
		"navigation": "club/navigation.json",
		"courts": _court_lines(),
		"cameras": [
			{"id": "default", "purpose": "desktop and laptop screens: the whole club from the front, over the terrace to both courts",
				"position": [9.5, 33.0, 39.0], "target": [-0.5, 0.3, -7.5], "fov": 22, "near": 0.5, "far": 400},
			{"id": "phone", "purpose": "phones and narrow windows: a corner view, closer", "position": [17.0, 25.0, 22.0],
				"target": [-1.5, 0.3, -6.5], "fov": 34, "near": 0.5, "far": 400, "dist_mul": {"landscape": 0.95, "portrait": 1.0},
				"portrait_fov": 42},
			{"id": "tv", "purpose": "TV mode: the club fitted to the screen", "position": [4.0, 34.0, 44.0], "target": [0.0, 0.5, -7.0], "fov": 22},
			{"id": "tv_tall", "purpose": "TV mode on a tall screen", "position": [20.0, 56.0, 46.0], "target": [0.0, 0.5, -7.0], "fov": 40},
			{"id": "room_court_1", "position": [-6.0, 12.0, 6.0], "target": [-6.0, 0.8, -13.0], "fov": 22, "dist": 41.0,
				"purpose": "the match view: the centre court from behind the home side, along the default camera's direction, dist m away"},
			{"id": "room_court_2", "position": [6.0, 12.0, 6.0], "target": [6.0, 0.8, -13.0], "fov": 22, "dist": 41.0},
		],
		"camera_rules": [
			{"id": "follow", "purpose": "follow one person: target = position + (0, 0.9, 0), distance 15 along the default direction",
				"dir": [0.209, 0.609, 0.765], "dist": 15, "target_offset": [0, 0.9, 0], "fov": 22, "near": 0.5, "far": 400},
		],
		"notes": {
			"courts": "two padel courts at 0.87 of the real size (the cast is 1.56 m tall): court_1 is the match court (the world's matches play there, its scoreboard is the sign court_1_scoreboard); court_2 is the lounge game's court (purpose court)",
			"seats": "people who are not playing sit on the terrace (sofas, armchairs, the front row of tables) and on the benches by the courts (group stands); people around stand in the lounge and at the bar's counter (clubhouse), people active now warm up beside the courts (warmup); people with no seat stand at the terrace's back (the room standing)",
			"light": "day: the sun and the sky; evening: the floodlights, the string lights, the lanterns, the clubhouse's lamps and the gate's, baked into the evening's lightmap; the lamps' glows (club.tscn Glows) light up in the evening only",
		},
	}
	var f := FileAccess.open(ProjectSettings.globalize_path(OUT.path_join("layout.json")), FileAccess.WRITE)
	f.store_string(JSON.stringify(d, "  ", false) + "\n")
	f.close()
	var nodes: Array = []
	for n: Array in nav_nodes:
		var p: Vector3 = n[1]
		nodes.append({"id": n[0], "position": [p.x, p.y, p.z]})
	var edges: Array = []
	var seen := {}
	for e: Array in nav_edges:
		var k := "%s|%s" % [e[0], e[1]] if String(e[0]) < String(e[1]) else "%s|%s" % [e[1], e[0]]
		if seen.has(k) or e[0] == e[1]:
			continue
		seen[k] = true
		edges.append([e[0], e[1]])
	var nav := {"id": "padel_club", "units": "m",
		"method": "a graph of walking lanes (the terrace's rows, the paving round the courts, the walkway between them), each seat's step in front of it, the bar's and the shop's spots, and the courts' side doors by the net; searched with A*",
		"graph": {"nodes": nodes, "edges": edges}}
	var g := FileAccess.open(ProjectSettings.globalize_path(OUT.path_join("navigation.json")), FileAccess.WRITE)
	g.store_string(JSON.stringify(nav, "  ", false) + "\n")
	g.close()
	print("layout -> %s, navigation -> %s (%d nodes, %d edges)" % [OUT.path_join("layout.json"), OUT.path_join("navigation.json"), nodes.size(), edges.size()])


## The courts' play lines for the match view: centre, length, width, the net, the service lines (metres).
func _court_lines() -> Array:
	var out: Array = []
	for c: Dictionary in COURTS:
		var o: Vector3 = c["centre"]
		out.append({"id": c["id"], "centre": [o.x, 0, o.z], "length": snappedf(COURT_L, 0.001), "width": snappedf(COURT_W, 0.001),
			"axis": "z", "net_height": snappedf(NET_H, 0.001), "service": snappedf(SERVICE, 0.001), "glass_height": snappedf(GLASS_H, 0.001),
			"back_height": snappedf(BACK_H, 0.001)})
	return out
