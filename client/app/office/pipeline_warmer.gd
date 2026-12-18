class_name PipelineWarmer
extends RefCounted
## Builds the office's render pipelines before the office shows what needs them, so that no frame waits for one
## (decision 81).
##
## A pipeline is what the GPU needs to draw one kind of surface (a shader, a vertex layout, a pass). Godot builds a
## mesh's pipelines when the mesh is made (in the loading thread, which waits for them), for the materials the mesh
## has then and the kinds of drawing the renderer has seen so far. Two things undo that here:
## - The office gives surfaces other materials at run time (the floors' full PBR materials, the characters' upgraded
##   ones and their faces). Godot builds those pipelines when the instance appears, in the background, and the
##   frames that draw it wait for them.
## - The renderer learns that the office uses lightmaps, reflection probes and lamps with cube shadows only when it
##   first draws them, and then builds every surface's pipelines again.
## With the system's caches warm a pipeline takes a millisecond or two. On a first start after an install or an
## update (nothing cached) it takes about a tenth of a second, so the office stopped for seconds as the floors
## appeared (6 s in the CI app) and as the people came in (5.5 s).
##
## prime() tells the renderer, before anything loads, every kind of drawing the office uses. start(root) builds, on
## worker threads, the pipelines of each (surface format, material) pair under root that this run has not built yet:
## it makes a three-vertex mesh with that format and material, and making a mesh builds its pipelines (Godot waits
## for them on that thread). Show root when done(task) is true.
##
## Only a start with nothing cached needs the building (needed()): with the caches warm the office's own pipelines
## take a millisecond or two each as it appears, while the warm-up itself took about a second. A start that has built
## everything says so in its scene's note (mark_built()), and the next starts of that scene skip it until something
## the caches depend on changes (cache_key(): a new app build or a new version of a pack the scene's feed lists makes
## the scene cold again). Each scene has its own note: the office's says nothing about a sport club's materials.
## Every start primes (prime() costs two frames): so a start with the caches warm asks for the same pipelines as the
## first start built, and not for the floors' pipelines without lightmaps first, which no start had built.
## None of it runs without a renderer (headless) or on the Compatibility renderer (the web build, decision 88): that
## one compiles a shader when it first draws it, and a stand-in mesh builds nothing there, so the warm-up and the
## priming would only take time (and a web page has no worker threads: the tasks would run on the main thread).

## Pairs built this run (or being built): "<material signature>|<format>|<primitive>" -> true.
static var _seen: Dictionary = {}
## The materials built for. Kept: Godot frees a material's shader, and the pipelines with it, when no material uses
## that shader any more (the character spawned next makes its own copies of the same materials).
static var _kept: Array[Material] = []
## Tasks of one start_pairs(): its first task id -> all of them.
static var _groups: Dictionary = {}

## Where a start that built everything leaves its scene's note (note_path()): the things the caches depend on, as one
## line. In Godot's shader cache folder, so that whatever clears that cache (the user, a reinstall that drops the app's
## data, the benchmark's cold starts) brings the warm-up back with it.
const NOTE_DIR := "user://shader_cache"
## The app build's id: each export of the app writes a new one into it (addons/office_tools/pack_export.gd).
const BUILD_ID := "res://build_id.txt"


## True when this start of a scene (its layout, as "default:studio") should build its pipelines before it shows what
## needs them: no start of that scene has built them yet with this `key` (cache_key() as the scene starts: this app
## build, these packs, this Godot, this system and this GPU), so the caches would not have them. Never where off(). A
## scene reads it once, as it starts (Office._check_warm).
static func needed(scene: String, key: String) -> bool:
	return not off() and not built(scene, key)


## Whether the scene's note says that a start with this key built its pipelines.
static func built(scene: String, key: String) -> bool:
	var note := note_path(scene)
	return FileAccess.file_exists(note) and FileAccess.get_file_as_string(note).strip_edges() == key


## True where nothing is built ahead: headless, and the Compatibility renderer (the web build).
static func off() -> bool:
	return DisplayServer.get_name() == "headless" or RenderingServer.get_current_rendering_method() == "gl_compatibility"


## Notes that this start has built the scene's pipelines (call it once the people are in), with the key the start
## began with (a pack that changed since then is not what it built): the next starts of that scene with that key skip
## the warm-up.
static func mark_built(scene: String, key: String) -> void:
	if not off() and not built(scene, key):
		_write_note(scene, key)


static func _write_note(scene: String, key: String) -> void:
	var note := note_path(scene)
	DirAccess.make_dir_recursive_absolute(note.get_base_dir())
	var f := FileAccess.open(note, FileAccess.WRITE)
	if f != null:
		f.store_line(key)
		f.close()


## A scene's note: agent_office_warm_<layout>.txt in NOTE_DIR (the layout's ref made a safe file name).
static func note_path(scene: String) -> String:
	return NOTE_DIR.path_join("agent_office_warm_%s.txt" % scene.validate_filename())


## What the system's and Godot's caches of compiled shaders and pipelines depend on: the app build (its build id:
## every export writes a new one, _build_stamp()), the content packs the scene's feed lists (`packs`: packs_key()),
## Godot's build, the system's version (which brings the GPU's driver on a Mac), the GPU, its driver's API version and
## the renderer. `stamp` stands in for the build's own (tests).
static func cache_key(packs := "", stamp := "") -> String:
	var parts := PackedStringArray([String(ProjectSettings.get_setting("application/config/version", "")),
		stamp if not stamp.is_empty() else _build_stamp(), packs, String(Engine.get_version_info().get("hash", "")),
		OS.get_name(), OS.get_version(), RenderingServer.get_video_adapter_name(),
		RenderingServer.get_video_adapter_api_version(), RenderingServer.get_current_rendering_driver_name(),
		RenderingServer.get_current_rendering_method()])
	return " | ".join(parts)


## The content packs a feed lists (office.packs), for cache_key(): each one's id, its version and the start of the
## SHA-256 of its build for this platform (the build PackStore downloads and checks), sorted. A pack's new version, or
## a new build under the same version, changes it. `mounted` (PackStore.status()) holds the version and build this run
## mounts for each pack it has seen: a newer one the feed lists now waits for the app's next start, so the key keeps
## the one this run loads (else this run would note the new version's shaders as built).
static func packs_key(list: Array, mounted := {}) -> String:
	var out := PackedStringArray()
	for item: Variant in list:
		if typeof(item) != TYPE_DICTIONARY:
			continue
		var p: Dictionary = item
		var id := String(p.get("id", ""))
		var version := String(p.get("version", ""))
		var sha := String(PackStore.pick_build(p).get("sha256", ""))
		if typeof(mounted.get(id)) == TYPE_DICTIONARY:
			var m: Dictionary = mounted[id]
			version = String(m.get("version", version))
			sha = String(m.get("sha256", sha))
		out.append("%s %s %s" % [id, version, sha.left(16)])
	out.sort()
	return ", ".join(out)


## The app build's id (BUILD_ID, written by its export; `id_file` stands in for it in tests); for a build exported
## without one, when its pack was written; "editor" when the project runs from its folder. On Android the executable's
## path is "apk", which names no file: there only the build id tells one build from the next.
static func _build_stamp(id_file := BUILD_ID) -> String:
	if FileAccess.file_exists(id_file):
		return FileAccess.get_file_as_string(id_file).strip_edges()
	if not OS.has_feature("template"):
		return "editor"
	var exe := OS.get_executable_path()
	var name := exe.get_file().get_basename()
	var mac := exe.get_base_dir().path_join("../Resources/%s.pck" % name).simplify_path()   # in a Mac app bundle
	for pck: String in [exe.get_basename() + ".pck", mac]:
		if FileAccess.file_exists(pck):
			return str(FileAccess.get_modified_time(pck))
	return str(FileAccess.get_modified_time(exe)) if FileAccess.file_exists(exe) else ""


## Makes the renderer turn on, now, every kind of drawing the office uses, so the pipelines built from here on are the
## ones it will draw with: an empty lightmap and a reflection probe in view, and a lamp with cube shadows. Nothing of
## it is seen (the lightmap has no pictures and lights nothing; the probe draws the empty office into its own atlas).
## Keep them for two drawn frames, then pass the result to unprime(). None where off().
static func prime(scenario: RID) -> Array[RID]:
	var rids: Array[RID] = []
	if off() or not scenario.is_valid():
		return rids
	var rs := RenderingServer
	var everywhere := AABB(Vector3(-5000, -5000, -5000), Vector3(10000, 10000, 10000))
	# lightmaps: a lightmap in view is enough (Godot's Forward+ and Mobile renderers count the lightmaps they are given)
	var lm := rs.lightmap_create()
	rs.lightmap_set_probe_bounds(lm, everywhere)
	rids.append(lm)
	rids.append(rs.instance_create2(lm, scenario))
	# reflection probes: their render pass; "always" renders all six sides in the next frame ("once" takes one a frame)
	var probe := rs.reflection_probe_create()
	rs.reflection_probe_set_update_mode(probe, RenderingServer.REFLECTION_PROBE_UPDATE_ALWAYS)
	rs.reflection_probe_set_size(probe, Vector3(4, 4, 4))
	rids.append(probe)
	var probe_inst := rs.instance_create2(probe, scenario)
	rids.append(probe_inst)
	# lamps: cube shadows (an OmniLight3D turns this on when it is made, which for the office's lamps is after the floors
	# have loaded); the setting is enough, the lamp is never in the office
	var lamp := rs.omni_light_create()
	rs.light_omni_set_shadow_mode(lamp, RenderingServer.LIGHT_OMNI_SHADOW_CUBE)
	rids.append(lamp)
	return rids


## Frees what prime() made (instances before what they show).
static func unprime(rids: Array[RID]) -> void:
	for i in range(rids.size() - 1, -1, -1):
		RenderingServer.free_rid(rids[i])
	rids.clear()


## Starts building the pipelines of the (surface, material) pairs under the roots that this run has not built yet.
## Returns the task (see done()), or -1 when there is nothing to build, where off(), or once the app quits (the scene
## stops then: Office._pipelines_built). Call it on the main thread, with the roots' materials as they will be drawn (the
## roots need not be in the tree).
static func start(roots: Array) -> int:
	if off():
		return -1
	return start_pairs(pairs_of(roots))


## Starts building the pipelines of these pairs (from pairs_of() or pair()). Returns the task, or -1 for none. Up to
## four pairs are built at once (on a quarter of the worker pool's threads): on a first start each waits a tenth of a
## second or more for the system's shader compiler, and one at a time left most of the CPU idle. Never on all threads:
## each also waits for the main thread, as a load does (AppQuit.request_load).
static func start_pairs(pairs: Array) -> int:
	if pairs.is_empty() or AppQuit.quitting or off():
		return -1
	var n := mini(clampi(AppQuit.pool_threads() / 4, 1, 4), pairs.size())
	var ids: Array[int] = []
	for k in n:
		var part := []
		for i in range(k, pairs.size(), n):
			part.append(pairs[i])
		ids.append(AppQuit.run_task(_build.bind(part, "%d/%d" % [k + 1, n]), AppQuit.BUILDS, true))
	_groups[ids[0]] = ids
	return ids[0]


## True when the task from start() has finished (or there was none).
static func done(task: int) -> bool:
	if task < 0:
		return true
	if not _groups.has(task):
		return AppQuit.task_done(task)
	for id: int in _groups[task]:
		if not AppQuit.task_done(id):
			return false
	_groups.erase(task)
	return true


## A phone can move between several large venues in a single session. Release the
## previous scene's textures with its materials. Builders only have rendering handles,
## so an early exit must leave every material alive until the last worker is done.
## The next idle exit retries any skipped cleanup. On-disk caches are unchanged.
static func release_if_idle() -> void:
	for task: int in _groups.keys():
		if not done(task):
			return
	_kept.clear()
	_seen.clear()


## The (surface format, primitive, material) pairs under the roots that this run has not built yet, marked as built.
## Labels (Label3D) count with the materials Godot makes for them. Mesh kinds the stand-in cannot copy are left to
## Godot: sprites, trail meshes, and meshes with blend shapes (the stand-in mesh cannot carry them, and they change the
## vertex layout).
static func pairs_of(roots: Array) -> Array:
	var out := []
	var sigs := {}   # material instance id -> signature (the floors share their materials across many meshes)
	var nodes: Array[Node] = []
	for root: Node in roots:
		if root is MeshInstance3D:
			nodes.append(root)
		nodes.append_array(root.find_children("*", "MeshInstance3D", true, false))
		var labels: Array[Node] = root.find_children("*", "Label3D", true, false)
		if root is Label3D:
			labels.append(root)
		for l: Node in labels:
			out.append_array(label_pairs(l as Label3D))
	for n: Node in nodes:
		var mi := n as MeshInstance3D
		if mi.mesh is PrimitiveMesh and not (mi.mesh is RibbonTrailMesh or mi.mesh is TubeTrailMesh or mi.mesh is PointMesh):
			for mat: Material in _drawn_with(mi, 0):
				var id := mat.get_instance_id()
				if not sigs.has(id):
					sigs[id] = signature(mat)
				var one := _primitive_pair(mi.mesh as PrimitiveMesh, mat, sigs[id])
				if not one.is_empty():
					out.append(one)
			continue
		var mesh := mi.mesh as ArrayMesh
		if mesh == null or mesh.get_blend_shape_count() > 0:
			continue
		for s in mesh.get_surface_count():
			for mat: Material in _drawn_with(mi, s):
				var id := mat.get_instance_id()
				if not sigs.has(id):
					sigs[id] = signature(mat)
				var one := _pair(mesh, s, mat, sigs[id])
				if not one.is_empty():
					out.append(one)
	return out


## The materials a surface of a mesh instance is drawn with: its material and that material's next passes, and the
## instance's overlay material.
static func _drawn_with(mi: MeshInstance3D, surface: int) -> Array[Material]:
	var mats: Array[Material] = []
	var m := mi.get_active_material(surface)
	while m != null and mats.size() < 8:
		mats.append(m)
		m = m.next_pass
	if mi.material_overlay != null:
		mats.append(mi.material_overlay)
	return mats


## The pair for one surface of a mesh drawn with this material, or [] when this run has built it already (or the
## stand-in cannot copy the mesh: blend shapes). For models that are not in the office yet (no nodes made).
static func pair(mesh: ArrayMesh, surface: int, mat: Material) -> Array:
	if mesh == null or mat == null or mesh.get_blend_shape_count() > 0:
		return []
	return _pair(mesh, surface, mat, signature(mat))


## A primitive mesh (a quad, a box, ...): Godot makes its one surface from arrays of positions, normals, tangents,
## UVs (and second UVs when asked) and indices, uncompressed. [] when built.
static func _primitive_pair(mesh: PrimitiveMesh, mat: Material, sig: String) -> Array:
	var fmt := _primitive_format(mesh.add_uv2)
	var key := "%s|%d|%d" % [sig, fmt, Mesh.PRIMITIVE_TRIANGLES]
	if _seen.has(key):
		return []
	_seen[key] = true
	_kept.append(mat)
	return [fmt, Mesh.PRIMITIVE_TRIANGLES, mat.get_rid()]


## A label's pairs: Godot draws a Label3D with a StandardMaterial3D it makes from the label's settings
## (BaseMaterial3D::get_material_for_2d) on a mesh of positions, normals, tangents, colours, UVs and indices. A
## material made the same way has the same shader (label_materials). [] when built.
static func label_pairs(l: Label3D) -> Array:
	var out := []
	for m: StandardMaterial3D in label_materials(l):
		var fmt := _label_format()
		var key := "%s|%d|%d" % [signature(m), fmt, Mesh.PRIMITIVE_TRIANGLES]
		if _seen.has(key):
			continue
		_seen[key] = true
		_kept.append(m)
		out.append([fmt, Mesh.PRIMITIVE_TRIANGLES, m.get_rid()])
	return out


## Materials made as Godot makes a label's (BaseMaterial3D::get_material_for_2d), so with the same shaders. Godot
## makes that material for each letter's own font, and whether the font draws sharp text (MSDF) changes the shader: a
## label in a sharp-text font draws its emoji, which come from the colour emoji font, with a second shader, so a label
## gets one for each kind its fonts have (a sign whose new text had a coin in it built that second shader as it
## appeared). None for a label with its own material.
static func label_materials(l: Label3D) -> Array[StandardMaterial3D]:
	var out: Array[StandardMaterial3D] = []
	if l == null or l.material_override != null:
		return out
	for msdf: bool in _msdf_kinds(l.font if l.font != null else ThemeDB.fallback_font):
		var m := StandardMaterial3D.new()
		m.shading_mode = BaseMaterial3D.SHADING_MODE_PER_PIXEL if l.shaded else BaseMaterial3D.SHADING_MODE_UNSHADED
		m.transparency = {
			Label3D.ALPHA_CUT_DISCARD: BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR,
			Label3D.ALPHA_CUT_OPAQUE_PREPASS: BaseMaterial3D.TRANSPARENCY_ALPHA_DEPTH_PRE_PASS,
			Label3D.ALPHA_CUT_HASH: BaseMaterial3D.TRANSPARENCY_ALPHA_HASH,
		}.get(l.alpha_cut, BaseMaterial3D.TRANSPARENCY_ALPHA)
		m.cull_mode = BaseMaterial3D.CULL_DISABLED if l.double_sided else BaseMaterial3D.CULL_BACK
		m.vertex_color_is_srgb = true
		m.vertex_color_use_as_albedo = true
		m.albedo_texture_msdf = msdf
		m.texture_repeat = false
		m.no_depth_test = l.no_depth_test
		m.fixed_size = l.fixed_size
		m.alpha_antialiasing_mode = l.alpha_antialiasing_mode
		m.texture_filter = l.texture_filter
		if l.billboard != BaseMaterial3D.BILLBOARD_DISABLED:
			m.billboard_keep_scale = true
			m.billboard_mode = BaseMaterial3D.BILLBOARD_FIXED_Y if l.billboard == BaseMaterial3D.BILLBOARD_FIXED_Y \
				else BaseMaterial3D.BILLBOARD_ENABLED
		out.append(m)
	return out


## Whether each font a label can draw with draws sharp text (MSDF): the font (under a FontVariation, its base font)
## and its fallbacks, in any depth. The system's own fallback fonts take the setting of the font they stand in for.
static func _msdf_kinds(font: Font) -> Array[bool]:
	var kinds: Array[bool] = []
	var todo: Array[Font] = [font]
	var seen := {}
	while not todo.is_empty():
		var f: Font = todo.pop_back()
		if f == null or seen.has(f.get_instance_id()):
			continue
		seen[f.get_instance_id()] = true
		todo.append_array(f.fallbacks)
		if f is FontVariation:
			todo.append((f as FontVariation).base_font)
			continue
		var k := bool(f.get("multichannel_signed_distance_field"))
		if not kinds.has(k):
			kinds.append(k)
	if kinds.is_empty():
		kinds.append(false)
	return kinds


static var _label_fmt := -1


static func _label_format() -> int:
	if _label_fmt < 0:
		var a := _primitive_arrays(false)
		a[Mesh.ARRAY_COLOR] = PackedColorArray([Color.WHITE, Color.WHITE, Color.WHITE])
		var am := ArrayMesh.new()
		am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
		_label_fmt = am.surface_get_format(0)
	return _label_fmt


static var _primitive_formats: Dictionary = {}   ## add_uv2 -> surface format


## The surface format of a primitive mesh, read once from an ArrayMesh made from the same kinds of arrays the same
## way (ArrayMesh and PrimitiveMesh both make their surface data from arrays, uncompressed).
static func _primitive_format(uv2: bool) -> int:
	if not _primitive_formats.has(uv2):
		var am := ArrayMesh.new()
		am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, _primitive_arrays(uv2))
		_primitive_formats[uv2] = am.surface_get_format(0)
	return int(_primitive_formats[uv2])


static func _pair(mesh: ArrayMesh, s: int, mat: Material, sig: String) -> Array:
	var fmt := mesh.surface_get_format(s)
	var prim := mesh.surface_get_primitive_type(s)
	var key := "%s|%d|%d" % [sig, fmt, prim]
	if _seen.has(key):
		return []
	_seen[key] = true
	_kept.append(mat)
	# the material's shader is made here, on the main thread, as when the instance appears
	return [fmt, prim, mat.get_rid()]


## What decides a material's shader: for a ShaderMaterial its shader, for a BaseMaterial3D its class, flags, modes
## and which texture slots are set (not colours or numbers, which are the shader's inputs). Two materials with the
## same signature have the same shader as far as this module can tell; when it cannot (a change Godot makes from a
## number), the second's pipelines are built as before, when it appears.
static func signature(m: Material) -> String:
	if m is ShaderMaterial:
		var sh := (m as ShaderMaterial).shader
		return "shader:%d" % (sh.get_instance_id() if sh != null else 0)
	var parts := PackedStringArray([m.get_class()])
	for p: Dictionary in m.get_property_list():
		var name := String(p["name"])
		if name.begins_with("resource_") or name.begins_with("metadata/") or name in ["script", "render_priority", "next_pass"]:
			continue
		var v: Variant = m.get(name)
		match int(p["type"]):
			TYPE_BOOL:
				if v:
					parts.append(name)
			TYPE_INT:
				parts.append("%s=%d" % [name, v])
			TYPE_OBJECT:
				if v != null:
					parts.append(name + "*")
	return " ".join(parts)


## On a worker thread: one stand-in mesh per pair. Making it builds its pipelines and waits for them here (Godot builds
## a new mesh's pipelines at once, and waits for them, on any thread but the rendering one); then it is freed (the
## pipelines belong to the shader, not the mesh).
static func _build(pairs: Array, part := "1/1") -> void:
	const N := 3
	var t0 := Time.get_ticks_msec()
	var failed := 0
	for p: Array in pairs:
		var fmt := int(p[0])
		var rs := RenderingServer
		var vertex := (rs.mesh_surface_get_format_vertex_stride(fmt, N) + rs.mesh_surface_get_format_normal_tangent_stride(fmt, N)) * N
		var surf := {
			"primitive": int(p[1]),
			"format": fmt,
			"vertex_data": _zeros(vertex),
			"attribute_data": _zeros(rs.mesh_surface_get_format_attribute_stride(fmt, N) * N),
			"vertex_count": N,
			"aabb": AABB(Vector3.ZERO, Vector3.ONE),
			"material": p[2],
		}
		if fmt & Mesh.ARRAY_FORMAT_BONES and fmt & Mesh.ARRAY_FORMAT_WEIGHTS:
			surf["skin_data"] = _zeros(rs.mesh_surface_get_format_skin_stride(fmt, N) * N)
		if fmt & Mesh.ARRAY_FORMAT_INDEX:
			surf["index_data"] = PackedByteArray([0, 0, 1, 0, 2, 0])   # three 16-bit indices
			surf["index_count"] = N
		var mesh := rs.mesh_create_from_surfaces([surf])
		if not mesh.is_valid() or rs.mesh_get_surface_count(mesh) != 1:
			failed += 1
		if mesh.is_valid():
			rs.free_rid(mesh)
	Bench.trace("pipelines: %d surface kinds built in %d ms (part %s)%s" % [pairs.size(), Time.get_ticks_msec() - t0,
		part, (", %d not (their meshes were refused)" % failed) if failed else ""])


## Three vertices with the arrays a PrimitiveMesh makes.
static func _primitive_arrays(uv2: bool) -> Array:
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3.ZERO, Vector3.RIGHT, Vector3.UP])
	a[Mesh.ARRAY_NORMAL] = PackedVector3Array([Vector3.BACK, Vector3.BACK, Vector3.BACK])
	a[Mesh.ARRAY_TANGENT] = PackedFloat32Array([1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1])
	a[Mesh.ARRAY_TEX_UV] = PackedVector2Array([Vector2.ZERO, Vector2.RIGHT, Vector2.DOWN])
	if uv2:
		a[Mesh.ARRAY_TEX_UV2] = PackedVector2Array([Vector2.ZERO, Vector2.RIGHT, Vector2.DOWN])
	a[Mesh.ARRAY_INDEX] = PackedInt32Array([0, 1, 2])
	return a


static func _zeros(n: int) -> PackedByteArray:
	var b := PackedByteArray()
	b.resize(n)
	return b
