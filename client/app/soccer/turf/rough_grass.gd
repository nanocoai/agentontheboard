class_name RoughGrass
extends Node
## The grass round the pitch and the land beyond it (docs/pitch-turf.md, "The grass round the pitch"): longer, rougher
## grass than the pitch's, darker and less even, with tussocks, clover, dry patches and paths worn where people walk
## (rough_grass.gdshader). A pack holds data only (packs/README.md), so the ground keeps its own material for the editor
## and the light bake, and the app draws this over the faces with the material `grass_rough` (tools/build_stadium.gd
## names them), as PitchTurf draws the turf over the pitch's.
##
## The worn paths come from the layout: its walking graph (the layout's navigation, as OfficeNav reads it) and the
## spots where people stand at the warm-up (its seats in the group "warmup"), drawn into a small map (WEAR_M a pixel).
## Its last metre or so before the pitch's turf (the match area's lines and run-off) turns toward the turf's green.
## It follows the world's evening: at night the grass keeps a little of its green, and the club's lamps throw warm
## pools on it, from the layout's lights of type pool (pools_of).
##   RoughGrass.dress(parent, floors, layout, pack_dir, cycle, area)   the soccer club (SoccerWorld): null when the app
##       has no such grass or the ground has no such faces (it keeps its own look); `cycle` its EveningCycle, or null;
##       `area` its match area as SoccerWorld.read_area gives it ({}: no turf to blend toward)

const MATERIAL := "res://app/soccer/turf/rough_grass.tres"
## The ground's material the grass draws over.
const FACES := ["grass_rough"]
const WEAR_M := 0.25        ## the wear map: metres a pixel
const MARGIN := 3.0         ## the map reaches this far beyond the walking graph (m)
const PATH_CORE := 0.22     ## a path is worn most within this of its line (m)
const PATH_EDGE := 0.62     ## and fades out by this far from it
const PATH_WEAR := 0.55
const SPOT_CORE := 0.15     ## a place where people stand: worn most within this of it (m)
const SPOT_EDGE := 1.15
const SPOT_WEAR := 0.62
const AREA_EDGE := 1.4      ## a warm-up area (a room for warmup): worn all over a little, fading out by this far
const AREA_WEAR := 0.3
const POOLS := 8            ## the lamps' pools the shader draws at most

var material: ShaderMaterial
var wear_map: Image          ## the people's paths (R8), over wear_rect
var wear_rect := Rect2()     ## x, z of its corner and its size (m)


## Whether the app has the rough grass: its material and the soccer pack's grass pictures.
static func available() -> bool:
	return ResourceLoader.exists(MATERIAL) and PitchTurf.available()


## The club's rough grass: the faces of the floor scenes in `floors` with the material `grass_rough` draw it, with the
## paths worn from `layout` (its navigation under `pack_dir`, its warm-up seats), its lamps' pools, and the turf's
## edge from `area` (the match area: centre, size, yaw, run_off). This node goes under `parent` and follows `cycle`,
## the world's evening (none: always by day).
static func dress(parent: Node, floors: Node, layout: Dictionary, pack_dir: String, cycle: EveningCycle = null,
		area := {}) -> RoughGrass:
	if not available() or parent == null or floors == null:
		return null
	var faces: Array = []   # [mesh instance, surface]
	for mi: MeshInstance3D in floors.find_children("*", "MeshInstance3D", true, false):
		if mi.mesh == null:
			continue
		for s in mi.mesh.get_surface_count():
			var own := mi.mesh.surface_get_material(s)
			if own != null and own.resource_name in FACES:
				faces.append([mi, s])
	if faces.is_empty():
		return null
	var g := RoughGrass.new()
	g.name = "RoughGrass"
	g.material = (load(MATERIAL) as ShaderMaterial).duplicate() as ShaderMaterial
	g.material.set_shader_parameter("lite", PitchTurf.lite())
	g.material.set_shader_parameter("pools", pools_of(layout))
	if area.has("size") and area.has("centre"):
		var c: Vector3 = area["centre"]
		var yaw := float(area.get("yaw", 0.0))
		g.material.set_shader_parameter("turf_frame", Vector4(c.x, c.z, cos(yaw), sin(yaw)))
		g.material.set_shader_parameter("turf_half", (area["size"] as Vector2) / 2.0 + Vector2.ONE * float(area.get("run_off", 0.0)))
	g._make_wear(layout, pack_dir)
	for f: Array in faces:
		(f[0] as MeshInstance3D).set_surface_override_material(int(f[1]), g.material)
	parent.add_child(g)
	if cycle != null:
		g.set_evening(cycle.m)
		cycle.changed.connect(g.set_evening)
	return g


## The warm pools the club's lamps throw on the grass at night: the layout's lights of type pool (spec/docs/packs.md:
## `position`, `range`, `evening.intensity`) as the shader's x, z, reach and strength, POOLS of them (the ones not
## used have no strength).
static func pools_of(layout: Dictionary) -> PackedVector4Array:
	var out := PackedVector4Array()
	for l: Variant in layout.get("lights", []):
		if out.size() < POOLS and l is Dictionary and String((l as Dictionary).get("type", "")) == "pool" \
				and (l as Dictionary).get("position") is Array and ((l as Dictionary)["position"] as Array).size() >= 3:
			var p: Array = l["position"]
			var ev: Variant = (l as Dictionary).get("evening", {})
			out.append(Vector4(float(p[0]), float(p[2]), float((l as Dictionary).get("range", 5.0)),
				float((ev as Dictionary).get("intensity", 0.0)) if ev is Dictionary else 0.0))
	while out.size() < POOLS:
		out.append(Vector4.ZERO)
	return out


## Follows the world's evening (EveningCycle.changed: 0 day, 1 evening).
func set_evening(m: float) -> void:
	material.set_shader_parameter("evening", m)


func _ready() -> void:
	Quality.changed.connect(_on_quality)


func _on_quality(_level: String) -> void:
	material.set_shader_parameter("lite", PitchTurf.lite())


## The layout's walking graph as segments [a, b] (world x, z), from its navigation file ({graph: {nodes: [{id,
## position}], edges: [[id, id]]}}, as OfficeNav reads it); [] when it has none.
static func paths_of(layout: Dictionary, pack_dir: String) -> Array[PackedVector2Array]:
	var out: Array[PackedVector2Array] = []
	var file := String(layout.get("navigation", ""))
	if file.is_empty():
		return out
	var data: Variant = null
	for path: String in [pack_dir.path_join(file), pack_dir.path_join("office").path_join(file)]:
		if FileAccess.file_exists(path):
			data = JSON.parse_string(FileAccess.get_file_as_string(path))
			break
	if not (data is Dictionary) or not ((data as Dictionary).get("graph") is Dictionary):
		return out
	var graph: Dictionary = data["graph"]
	var pos := {}
	for n: Variant in graph.get("nodes", []):
		if n is Dictionary and (n as Dictionary).get("position") is Array and ((n as Dictionary)["position"] as Array).size() >= 3:
			var p: Array = n["position"]
			pos[String(n.get("id", ""))] = Vector2(float(p[0]), float(p[2]))
	for e: Variant in graph.get("edges", []):
		if e is Array and (e as Array).size() >= 2 and pos.has(String(e[0])) and pos.has(String(e[1])):
			out.append(PackedVector2Array([pos[String(e[0])], pos[String(e[1])]]))
	return out


## Draws the wear map: the walking graph's segments and the warm-up's standing spots, worn most on their lines and
## fading out round them.
func _make_wear(layout: Dictionary, pack_dir: String) -> void:
	var areas: Array[Rect2] = []
	for r: Variant in layout.get("rooms", []):
		if r is Dictionary and String((r as Dictionary).get("purpose", "")) == "warmup" and (r as Dictionary).get("bounds") is Array:
			var b: Array = r["bounds"]
			if b.size() == 2 and b[0] is Array and b[1] is Array:
				var lo := Vector2(float(b[0][0]), float(b[0][2]))
				areas.append(Rect2(lo, Vector2(float(b[1][0]), float(b[1][2])) - lo).abs())
	# the paths between places; inside a warm-up area the graph only joins its spots (nobody walks its lines)
	var segs: Array[PackedVector2Array] = []
	for sg in paths_of(layout, pack_dir):
		if not areas.any(func(a: Rect2) -> bool: return a.grow(0.01).has_point(sg[0]) and a.grow(0.01).has_point(sg[1])):
			segs.append(sg)
	var spots := PackedVector2Array()
	for st: Variant in layout.get("seats", []):
		if st is Dictionary and String((st as Dictionary).get("group", "")) == "warmup" and (st as Dictionary).get("position") is Array:
			var p: Array = st["position"]
			spots.append(Vector2(float(p[0]), float(p[2])))
	if segs.is_empty() and spots.is_empty() and areas.is_empty():
		return
	var lo := Vector2(INF, INF)
	var hi := Vector2(-INF, -INF)
	for sg in segs:
		for v in sg:
			lo = lo.min(v)
			hi = hi.max(v)
	for v in spots:
		lo = lo.min(v)
		hi = hi.max(v)
	for a in areas:
		lo = lo.min(a.position)
		hi = hi.max(a.end)
	lo -= Vector2(MARGIN, MARGIN)
	hi += Vector2(MARGIN, MARGIN)
	var w := int(ceil((hi.x - lo.x) / WEAR_M))
	var h := int(ceil((hi.y - lo.y) / WEAR_M))
	wear_rect = Rect2(lo, Vector2(w, h) * WEAR_M)
	var data := PackedByteArray()
	data.resize(w * h)
	data.fill(0)
	for sg in segs:
		_stamp(data, w, h, sg[0], sg[1], PATH_CORE, PATH_EDGE, PATH_WEAR)
	for a in areas:
		_area(data, w, h, a)
	for v in spots:
		_stamp(data, w, h, v, v, SPOT_CORE, SPOT_EDGE, SPOT_WEAR)
	wear_map = Image.create_from_data(w, h, false, Image.FORMAT_R8, data)
	var mip := wear_map.duplicate() as Image
	mip.generate_mipmaps()
	material.set_shader_parameter("wear_tex", ImageTexture.create_from_image(mip))
	material.set_shader_parameter("wear_rect", Vector4(lo.x, lo.y, 1.0 / wear_rect.size.x, 1.0 / wear_rect.size.y))


## Wear along a..b (a spot when they are the same point): `amount` within `core` of the line, fading out by `edge`;
## each pixel keeps the most it gets.
func _stamp(data: PackedByteArray, w: int, h: int, a: Vector2, b: Vector2, core: float, edge: float, amount: float) -> void:
	var o := wear_rect.position
	var x0 := maxi(0, int(floor((minf(a.x, b.x) - edge - o.x) / WEAR_M)))
	var x1 := mini(w - 1, int(ceil((maxf(a.x, b.x) + edge - o.x) / WEAR_M)))
	var z0 := maxi(0, int(floor((minf(a.y, b.y) - edge - o.y) / WEAR_M)))
	var z1 := mini(h - 1, int(ceil((maxf(a.y, b.y) + edge - o.y) / WEAR_M)))
	var ab := b - a
	var len2 := maxf(ab.length_squared(), 1e-6)
	for z in range(z0, z1 + 1):
		for x in range(x0, x1 + 1):
			var q := o + Vector2(x + 0.5, z + 0.5) * WEAR_M
			var t := clampf((q - a).dot(ab) / len2, 0.0, 1.0)
			var d := q.distance_to(a + ab * t)
			if d >= edge:
				continue
			var v := int(round(255.0 * amount * (1.0 - smoothstep(core, edge, d))))
			var i := z * w + x
			if v > data[i]:
				data[i] = v


## A little wear all over a warm-up area, fading out by AREA_EDGE round it.
func _area(data: PackedByteArray, w: int, h: int, a: Rect2) -> void:
	var o := wear_rect.position
	for z in h:
		for x in w:
			var q := o + Vector2(x + 0.5, z + 0.5) * WEAR_M
			var d := Vector2(maxf(maxf(a.position.x - q.x, q.x - a.end.x), 0.0), maxf(maxf(a.position.y - q.y, q.y - a.end.y), 0.0)).length()
			if d >= AREA_EDGE:
				continue
			var v := int(round(255.0 * AREA_WEAR * (1.0 - smoothstep(0.0, AREA_EDGE, d))))
			var i := z * w + x
			if v > data[i]:
				data[i] = v
