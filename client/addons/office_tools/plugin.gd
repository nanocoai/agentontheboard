@tool
extends EditorPlugin
## Unattended bakes, the export filter for pack builds (pack_export.gd), and the check that an export's baked shaders
## fit the app (baked_shaders.gd).
## Godot has no command-line lightmap bake, so this drives the editor's own bake buttons:
##   Godot --editor --path client -- --bake-lightmaps=res://packs/default/office/floor1.tscn [--bake-occluders=...]
## Needs a GPU (run with a window, not --headless). Quits when done; a watchdog quits after --bake-timeout seconds.

const PackExport := preload("res://addons/office_tools/pack_export.gd")
const BakedShaders := preload("res://addons/office_tools/baked_shaders.gd")
## The layered-texture importer's compress/mode for Basis Universal.
const BASIS := 4

var _pack_export: EditorExportPlugin
var _baked_shaders: BakedShaders
var _lightmap_scenes: PackedStringArray = []
var _occluder_scenes: PackedStringArray = []
var _timeout := 1800.0


func _enter_tree() -> void:
	_pack_export = PackExport.new()
	add_export_plugin(_pack_export)
	_baked_shaders = BakedShaders.new()
	add_export_plugin(_baked_shaders)
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--bake-lightmaps="):
			_lightmap_scenes = a.trim_prefix("--bake-lightmaps=").split(",", false)
		elif a.begins_with("--bake-occluders="):
			_occluder_scenes = a.trim_prefix("--bake-occluders=").split(",", false)
		elif a.begins_with("--bake-timeout="):
			_timeout = float(a.trim_prefix("--bake-timeout="))
	if not _lightmap_scenes.is_empty() or not _occluder_scenes.is_empty():
		_run.call_deferred()


func _exit_tree() -> void:
	if _pack_export:
		remove_export_plugin(_pack_export)
		_pack_export = null
	if _baked_shaders:
		if not _baked_shaders.misfit.is_empty() and Array(OS.get_cmdline_args()).any(func(a: String) -> bool: return a.begins_with("--export-")):
			# Godot ends a command line's export with status 0 whatever an export plugin says: it takes the plugins out,
			# then sets the status. So this sets it after that.
			printerr("[office_tools] baked shaders: ", _baked_shaders.misfit)
			get_tree().quit.call_deferred(1)
		remove_export_plugin(_baked_shaders)
		_baked_shaders = null


func _run() -> void:
	get_tree().create_timer(_timeout).timeout.connect(func() -> void:
		printerr("[office_tools] watchdog: bake took longer than %d s, quitting" % _timeout)
		get_tree().quit(2))
	await get_tree().create_timer(3.0).timeout
	var ok := true
	for s in _occluder_scenes:
		ok = await _bake_in(s, "OccluderInstance3D", ["Bake Occluders"]) and ok
	for s in _lightmap_scenes:
		ok = await _bake_in(s, "LightmapGI", ["Bake Lightmaps", "Bake Lightmap"]) and ok
	print("[office_tools] done, ok=%s" % ok)
	get_tree().quit(0 if ok else 1)


func _bake_in(scene_path: String, node_class: String, labels: Array) -> bool:
	EditorInterface.open_scene_from_path(scene_path)
	for i in 10:
		await get_tree().process_frame
	var root := EditorInterface.get_edited_scene_root()
	if root == null or root.scene_file_path != scene_path:
		printerr("[office_tools] could not open %s" % scene_path)
		return false
	if node_class == "LightmapGI" and root.has_meta("merged_shell"):
		# tools/merge_shell.gd moved the joined parts' lightmap UVs into the old atlas: a new bake would pack them wrong
		printerr("[office_tools] %s has a joined shell; build it again with tools/build_floors.gd, then bake" % scene_path)
		return false
	var nodes: Array[Node] = root.find_children("*", node_class, true, false)
	if root.is_class(node_class):
		nodes.push_front(root)
	if nodes.is_empty():
		printerr("[office_tools] no %s in %s" % [node_class, scene_path])
		return false
	for n in nodes:
		if n is LightmapGI and (n as LightmapGI).light_data == null:
			# Without a data file the bake button opens a save dialog; give it a path next to the scene.
			var data_path := scene_path.get_basename() + ("" if nodes.size() == 1 else "_" + n.name) + ".lmbake"
			var err0 := ResourceSaver.save(LightmapGIData.new(), data_path)
			if err0 != OK:
				printerr("[office_tools] cannot write %s: %s" % [data_path, error_string(err0)])
				return false
			(n as LightmapGI).light_data = load(data_path) as LightmapGIData
		if n is OccluderInstance3D and (n as OccluderInstance3D).occluder == null:
			var occ_path := scene_path.get_basename() + ("" if nodes.size() == 1 else "_" + n.name) + ".occ"
			var err1 := ResourceSaver.save(ArrayOccluder3D.new(), occ_path)
			if err1 != OK:
				printerr("[office_tools] cannot write %s: %s" % [occ_path, error_string(err1)])
				return false
			(n as OccluderInstance3D).occluder = load(occ_path) as Occluder3D
		EditorInterface.edit_node(n)
		for i in 5:
			await get_tree().process_frame
		var btn := _find_button(EditorInterface.get_base_control(), labels)
		if btn == null:
			printerr("[office_tools] no bake button %s for %s" % [labels, n.name])
			return false
		if n is LightmapGI and n.has_meta("bake_variants"):
			if not await _bake_variants(root, n as LightmapGI, scene_path, btn):
				return false
			continue
		var t := Time.get_ticks_msec()
		print("[office_tools] baking %s in %s ..." % [node_class, scene_path])
		btn.pressed.emit()
		for i in 5:
			await get_tree().process_frame
		print("[office_tools] baked %s/%s in %.1f s" % [scene_path, n.name, (Time.get_ticks_msec() - t) / 1000.0])
		if n is OccluderInstance3D:
			var oc := (n as OccluderInstance3D).occluder as ArrayOccluder3D
			if oc == null or oc.vertices.is_empty():
				printerr("[office_tools] occluder bake of %s produced no geometry" % n.name)
				return false
			print("[office_tools] occluder vertices: %d" % oc.vertices.size())
		if n is LightmapGI:
			var d := (n as LightmapGI).light_data
			if d == null or d.get_user_count() == 0:
				printerr("[office_tools] lightmap bake of %s produced no data (no meshes with UV2 and static GI?)" % n.name)
				return false
			print("[office_tools] lightmap users: %d" % d.get_user_count())
	var err := EditorInterface.save_scene()
	print("[office_tools] saved %s: %s" % [scene_path, error_string(err)])
	return err == OK


## A floor's light changes with the time of day, so it gets one bake per variant (meta "bake_variants", written by
## tools/build_floors.gd): each sets a bake-only sun (its bounce goes into the lightmap; the client draws the direct
## sun live), the lamps' energies (their bounce baked too) and the sky colour and energy. The first variant's data stays on the
## node; the others are kept as meta "<name>_data" for the client to swap in (EveningCycle). A lamp with meta bake_only
## or bake_static is baked whole, its direct light too: the client never turns a bake_only lamp on (it is not in the
## group office_lamps), and a bake_static lamp is static, so live it lights only what has no lightmap (the people).
func _bake_variants(root: Node, lm: LightmapGI, scene_path: String, btn: Button) -> bool:
	var variants: Dictionary = lm.get_meta("bake_variants")
	var lamps: Array[Light3D] = []
	for l: Light3D in root.find_children("*", "Light3D", true, false):
		if l.has_meta("day_energy"):
			lamps.append(l)
	var saved := []
	for l in lamps:
		saved.append([l, l.light_energy, l.light_bake_mode, l.visible])
	var env_energy := lm.environment_custom_energy
	var env_colour := lm.environment_custom_color
	var first: LightmapGIData = null
	var ok := true
	for vname: String in variants:
		var v: Dictionary = variants[vname]
		var data_path := scene_path.get_basename() + ("" if first == null else "_" + vname) + ".lmbake"
		if first != null or lm.light_data == null:
			var err0 := ResourceSaver.save(LightmapGIData.new(), data_path)
			if err0 != OK:
				printerr("[office_tools] cannot write %s: %s" % [data_path, error_string(err0)])
				ok = false
				break
			lm.light_data = load(data_path) as LightmapGIData
		if lm.get_meta("lightmap_basis", false):
			_basis_import(_single_lightmap(lm.light_data) + ".import")
		var sun: DirectionalLight3D = null
		if v.has("sun"):
			var sd: Dictionary = v["sun"]
			sun = DirectionalLight3D.new()
			sun.name = "_BakeSun"
			var d: Array = sd.get("direction", [0.5, -0.6, 0.0])
			var dir := Vector3(d[0], d[1], d[2]).normalized()
			sun.basis = Basis.looking_at(dir, Vector3.UP if absf(dir.y) < 0.99 else Vector3.FORWARD)
			sun.light_color = Color.html(String(sd.get("colour", "#ffffff")))
			sun.light_energy = float(sd.get("energy", 1.0))
			sun.light_bake_mode = Light3D.BAKE_DYNAMIC
			sun.shadow_enabled = true
			root.add_child(sun)
			sun.owner = null
		var key := String(v.get("lamps", vname)) + "_energy"
		for l in lamps:
			var e := float(l.get_meta(key, l.light_energy))
			l.light_energy = e
			l.visible = e > 0.001
			var whole: bool = l.get_meta("bake_only", false) or l.get_meta("bake_static", false)
			l.light_bake_mode = Light3D.BAKE_STATIC if whole else Light3D.BAKE_DYNAMIC
		lm.environment_custom_energy = float(v.get("sky_energy", env_energy))
		var sc: Array = v.get("sky_colour", [])
		lm.environment_custom_color = Color(sc[0], sc[1], sc[2]) if sc.size() >= 3 else env_colour
		for i in 3:
			await get_tree().process_frame
		var t := Time.get_ticks_msec()
		print("[office_tools] baking LightmapGI (%s) in %s ..." % [vname, scene_path])
		btn.pressed.emit()
		for i in 5:
			await get_tree().process_frame
		print("[office_tools] baked %s/%s (%s) in %.1f s, users %d" % [scene_path, lm.name, vname, (Time.get_ticks_msec() - t) / 1000.0, lm.light_data.get_user_count() if lm.light_data else 0])
		if sun:
			root.remove_child(sun)
			sun.free()
		if lm.light_data == null or lm.light_data.get_user_count() == 0:
			printerr("[office_tools] lightmap bake (%s) of %s produced no data" % [vname, lm.name])
			ok = false
			break
		if lm.get_meta("lightmap_basis", false):
			_basis_bake(lm.light_data)
		if first == null:
			first = lm.light_data
		else:
			lm.set_meta(vname + "_data", lm.light_data)
	for sv: Array in saved:
		var l: Light3D = sv[0]
		l.light_energy = sv[1]
		l.light_bake_mode = sv[2]
		l.visible = sv[3]
	lm.environment_custom_energy = env_energy
	lm.environment_custom_color = env_colour
	if first:
		lm.light_data = first
	return ok


## A lightmap stored as Basis Universal HDR (meta lightmap_basis on the LightmapGI): its import's compress/mode 4
## (quality level 2), which a bake keeps. At load it becomes the GPU's own compressed HDR format, 1 byte a texel: BC6H
## on computers, ASTC 4x4 HDR on phones that have it; a GPU with neither gets RGBE9995, 4 bytes a texel. A lightmap
## compressed at import (BC6H, ASTC 4x4 HDR) becomes half floats on a GPU without its format, 8 bytes a texel: many
## phones have no ASTC HDR, and no phone has BC6H, the web build's. Returns whether it changed the import.
static func _basis_import(import_path: String) -> bool:
	var cfg := ConfigFile.new()
	cfg.load(import_path)   # none yet: the bake writes the rest
	if int(cfg.get_value("params", "compress/mode", -1)) == BASIS \
			and int(cfg.get_value("params", "compress/uastc_level", -1)) == 2:
		return false
	cfg.set_value("params", "compress/mode", BASIS)
	cfg.set_value("params", "compress/uastc_level", 2)
	cfg.save(import_path)
	return true


## The lightmap a bake writes when one texture holds it: named after the light data (<name>.exr). A bake that needs
## more writes <name>_0.exr, <name>_1.exr, ... instead.
static func _single_lightmap(d: LightmapGIData) -> String:
	return d.resource_path.get_basename() + ".exr"


## After a bake, every texture it wrote is Basis Universal HDR. The import set before the bake covers one texture
## (the bake keeps it); a bake split into several imports them in its default mode, so each is set here and imported
## again, and the import written ahead for the one texture it did not write goes.
func _basis_bake(d: LightmapGIData) -> void:
	var paths := PackedStringArray()
	for t: TextureLayered in d.lightmap_textures:
		if t != null and not t.resource_path.is_empty():
			paths.append(t.resource_path)
	var again := _basis_imports(paths, _single_lightmap(d))
	if not again.is_empty():
		print("[office_tools] %d lightmap textures stored as Basis Universal HDR: %s" % [again.size(), ", ".join(again)])
		EditorInterface.get_resource_filesystem().reimport_files(again)


## _basis_bake's import settings: each texture of the bake (`paths`) set to Basis, and the import written ahead for
## the one texture (`single`) removed when the bake did not write it. Returns the textures to import again.
static func _basis_imports(paths: PackedStringArray, single: String) -> PackedStringArray:
	var again := PackedStringArray()
	for p in paths:
		if _basis_import(p + ".import"):
			again.append(p)
	if not FileAccess.file_exists(single) and FileAccess.file_exists(single + ".import"):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(single + ".import"))
	return again


func _find_button(node: Node, labels: Array) -> Button:
	if node is Button:
		var b := node as Button
		for l: String in labels:
			if b.text.strip_edges() == l:
				return b
	for c in node.get_children():
		var r := _find_button(c, labels)
		if r:
			return r
	return null
