@tool
extends EditorPlugin
## Unattended bakes, and the export filter for pack builds (pack_export.gd).
## Godot has no command-line lightmap bake, so this drives the editor's own bake buttons:
##   Godot --editor --path client -- --bake-lightmaps=res://packs/default/office/floor1.tscn [--bake-occluders=...]
## Needs a GPU (run with a window, not --headless). Quits when done; a watchdog quits after --bake-timeout seconds.

const PackExport := preload("res://addons/office_tools/pack_export.gd")

var _pack_export: EditorExportPlugin
var _lightmap_scenes: PackedStringArray = []
var _occluder_scenes: PackedStringArray = []
var _timeout := 1800.0


func _enter_tree() -> void:
	_pack_export = PackExport.new()
	add_export_plugin(_pack_export)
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
## node; the others are kept as meta "<name>_data" for the client to swap in (EveningCycle).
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
			l.light_bake_mode = Light3D.BAKE_DYNAMIC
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
