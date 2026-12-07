extends SceneTree
## Joins each floor's static shell parts after the light bake, so the renderer sends fewer draw calls. Every part of
## the baked office (each desk has a top, legs, a mat, a mug, a pencil...) is its own draw call in every pass (depth,
## colour, the sun's shadow). On the bench office the join takes about 23 % of the draw calls away (1,470 to 1,130).
## Optional: the default pack is not joined. On Apple Silicon the GPU holds the frame back, not the CPU that sends
## the draw calls, so the join did not raise the frame rate there; and a joined mesh has no LODs (the parts' own
## LODs do not carry over), so it draws about 18 % more triangles. It is for devices whose CPU is the limit; add
## LODs to the joined meshes before a pack ships joined.
## Parts that share a material, a lightmap slice, a shadow setting and render layers become one surface of one mesh.
## Their lightmap UVs move into the atlas rectangle the bake gave each part, so the light stays exactly as baked, by
## day and by evening (the bakes place every part at the same spot; the tool checks that). Parts the office moves,
## hides, swaps or animates stay as they are: the layout's "animated" list, doors, chairs, the desks' monitors,
## screens and keyboards, signs, screens and the window views. So do parts without a lightmap.
## The floor's shell becomes its own binary scene (office/<floor>_shell.scn, all parts local: the floor GLBs are only
## build inputs from then on) and the floor scene instances it as "Shell", so the parts keep their node paths.
##   Godot --path client --script res://tools/merge_shell.gd -- --pack=default [--floors=ground] [--dry-run]
## Not --headless: a bake keeps its light probes in the renderer and reads them back when it is saved, so under the
## headless (dummy) renderer the re-saved bakes would lose them, and what the probes light (the people, parts without
## a lightmap) would lose its baked light. The tool checks this and stops. It opens a window for a moment, as the
## bake does.
## Run it after each light bake: tools/build_floors.gd, the bake (see build_floors.gd), then this. A joined floor
## cannot be baked again (its joined lightmap UVs overlap): rebuild it with build_floors.gd first. The tool skips a
## floor it joined already (meta "merged_shell").

var pack := "default"
var only: PackedStringArray = []
var dry := false
var pack_dir := ""
var layout: Dictionary = {}
var _keep: Array[RegEx] = []


func _init() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--pack="):
			pack = a.trim_prefix("--pack=")
		elif a.begins_with("--floors="):
			only = a.trim_prefix("--floors=").split(",", false)
		elif a == "--dry-run":
			dry = true
	pack_dir = "res://packs/%s" % pack
	if not _renderer_keeps_probes():
		printerr("merge_shell: this renderer drops a bake's light probes when the bake is saved (--headless?); run it without --headless")
		quit(1)
		return
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(pack_dir.path_join("office/layout.json")))
	if typeof(parsed) != TYPE_DICTIONARY:
		printerr("merge_shell: no office/layout.json in %s" % pack_dir)
		quit(1)
		return
	layout = parsed
	for k in keep_names(layout):
		_keep.append(name_pattern(k))
	var ok := true
	for f: Dictionary in layout.get("floors", []):
		if not only.is_empty() and not only.has(String(f["id"])):
			continue
		ok = _merge_floor(f) and ok
	quit(0 if ok else 1)


## True if a bake's light probes survive a save here: LightmapGIData hands them to the renderer and reads them back
## from it, and the headless (dummy) renderer keeps nothing.
static func _renderer_keeps_probes() -> bool:
	var sh := PackedColorArray()
	sh.resize(9)
	var d := LightmapGIData.new()
	d.set("probe_data", {"bounds": AABB(Vector3.ZERO, Vector3.ONE), "points": PackedVector3Array([Vector3(0.5, 0.5, 0.5)]),
		"tetrahedra": PackedInt32Array(), "bsp": PackedInt32Array(), "sh": sh, "interior": false, "baked_exposure": 1.0})
	return ((d.get("probe_data") as Dictionary).get("points", PackedVector3Array()) as PackedVector3Array).size() == 1


## Names of the parts the office looks up, moves, hides, swaps or animates (from the layout), in the layout's own
## notation: N or NN for a number, * for any text.
static func keep_names(lay: Dictionary) -> PackedStringArray:
	var out := PackedStringArray(["window_*"])
	for a: Dictionary in lay.get("animated", []):
		for part in String(a.get("node", "")).split(",", false):
			var p := part.strip_edges()
			if p.contains("("):
				p = p.left(p.find("(")).strip_edges()
			var words := p.split(" ", false)
			if words.size() > 1:
				if words[0] in ["light", "lights"]:
					continue
				p = words[words.size() - 1]   # "sign focus_N_busy_light"
			if not p.is_empty():
				out.append(p)
	for d: Dictionary in lay.get("desks", []):
		for k in ["monitor_node", "screen_node", "keyboard_node"]:
			if d.has(k):
				out.append(String(d[k]))
	for s: Dictionary in lay.get("seats", []):
		if s.has("chair_node"):
			out.append(String(s["chair_node"]))
	for r: Dictionary in lay.get("rooms", []):
		for k in ["sign", "screen"]:
			if r.has(k):
				out.append(String(r[k]))
		var door: Variant = r.get("door")
		if door is Dictionary and (door as Dictionary).has("node"):
			out.append(String(door["node"]))
	for s: Dictionary in lay.get("signs", []):
		if s.has("id"):
			out.append(String(s["id"]))
	return out


## A keep name as a pattern: the name itself or one of its parts (the name, then "_" and more: chair_00 keeps
## chair_00_back). N and NN stand for a number, * for any text.
static func name_pattern(n: String) -> RegEx:
	var p := n.replace("NN", "#").replace("N", "#").replace("*", "%")
	p = p.replace("#", "[0-9]+").replace("%", ".*")
	return RegEx.create_from_string("^%s(_.*)?$" % p)


func _kept(n: Node, shell: Node) -> bool:
	while n != null and n != shell:
		for re in _keep:
			if re.search(String(n.name)):
				return true
		n = n.get_parent()
	return false


## The node's transform in the shell's space.
static func _to_shell(n: Node3D, shell: Node) -> Transform3D:
	var xf := n.transform
	var p := n.get_parent()
	while p != null and p != shell:
		if p is Node3D:
			xf = (p as Node3D).transform * xf
		p = p.get_parent()
	return xf


static func _shown(n: Node, shell: Node) -> bool:
	while n != null and n != shell:
		if n is Node3D and not (n as Node3D).visible:
			return false
		n = n.get_parent()
	return true


## Whether a part casts shadows, as the client decides at load (office.gd _shadow_flags): not when the bake marked it
## (node extras cast_shadow = false) or when every surface is glass.
static func _casts(mi: MeshInstance3D) -> int:
	var ex: Variant = mi.get_meta("extras", {})
	if typeof(ex) == TYPE_DICTIONARY and (ex as Dictionary).get("cast_shadow", true) == false:
		return GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var all_glass := mi.mesh.get_surface_count() > 0
	for s in mi.mesh.get_surface_count():
		var m := _material(mi, s)
		if m == null or not String(m.resource_name).begins_with("glass"):
			all_glass = false
	return GeometryInstance3D.SHADOW_CASTING_SETTING_OFF if all_glass else mi.cast_shadow


static func _material(mi: MeshInstance3D, s: int) -> Material:
	var m := mi.get_surface_override_material(s)
	return m if m else mi.mesh.surface_get_material(s)


## Whether this part can join others: a plain static mesh of triangles with normals and lightmap UVs, nothing that
## changes how it is drawn per instance.
static func _joinable(mi: MeshInstance3D) -> bool:
	if not (mi.mesh is ArrayMesh) or mi.skin != null:
		return false
	if mi.material_override or mi.material_overlay or mi.transparency > 0.0 or mi.visibility_range_end > 0.0:
		return false
	if not is_equal_approx(mi.lod_bias, 1.0) or mi.extra_cull_margin > 0.0 or mi.get_blend_shape_count() > 0:
		return false
	var am := mi.mesh as ArrayMesh
	for s in am.get_surface_count():
		if am.surface_get_primitive_type(s) != Mesh.PRIMITIVE_TRIANGLES:
			return false
		var fmt := am.surface_get_format(s)
		if not (fmt & Mesh.ARRAY_FORMAT_NORMAL) or not (fmt & Mesh.ARRAY_FORMAT_TEX_UV2) or (fmt & Mesh.ARRAY_FORMAT_BONES):
			return false
		if fmt & (Mesh.ARRAY_FORMAT_CUSTOM0 | Mesh.ARRAY_FORMAT_CUSTOM1 | Mesh.ARRAY_FORMAT_CUSTOM2 | Mesh.ARRAY_FORMAT_CUSTOM3):
			return false
		if _material(mi, s) == null:
			return false
	return true


func _merge_floor(f: Dictionary) -> bool:
	var fid := String(f["id"])
	var path := pack_dir.path_join(String(f.get("scene", "office/%s.tscn" % fid)))
	var ps := load(path) as PackedScene
	if ps == null:
		printerr("merge_shell: cannot load %s" % path)
		return false
	var root := ps.instantiate(PackedScene.GEN_EDIT_STATE_INSTANCE) as Node3D
	if root.has_meta("merged_shell"):
		print("merge_shell: %s is joined already (rebuild it with build_floors.gd and bake it to join again)" % path)
		root.free()
		return true
	var lms := root.find_children("*", "LightmapGI", true, false)
	var shell := root.get_node_or_null("Shell") as Node3D
	if lms.size() != 1 or shell == null:
		printerr("merge_shell: %s needs one LightmapGI and a Shell node" % path)
		root.free()
		return false
	var lm := lms[0] as LightmapGI
	if lm.light_data == null:
		printerr("merge_shell: %s is not baked" % path)
		root.free()
		return false
	# every bake of the floor (day, then the variants the client swaps in) must place the parts the same way
	var datas: Array[LightmapGIData] = [lm.light_data]
	for m in lm.get_meta_list():
		if m.ends_with("_data") and lm.get_meta(m) is LightmapGIData:
			datas.append(lm.get_meta(m))
	var users: Array = lm.light_data.get("user_data")
	for d in datas:
		if d.get("user_data") != users:
			printerr("merge_shell: the bakes of %s place parts differently (%s); not joining" % [path, d.resource_path])
			root.free()
			return false
	var spot := {}   # user path (from the LightmapGI) -> [atlas rect, slice]
	for i in range(0, users.size(), 4):
		if int(users[i + 3]) == -1:
			spot[String(users[i])] = [users[i + 1], int(users[i + 2])]

	# group the parts' surfaces: one mesh per (slice, shadow, layers), one surface per material in it
	var meshes := {}   # "slice|cast|layers" -> {material key -> {"material": Material, "chunks": [...]}}
	var gone: Array[MeshInstance3D] = []
	var surfaces_before := 0
	var kept := 0
	for mi: MeshInstance3D in shell.find_children("*", "MeshInstance3D", true, false):
		if mi.mesh == null:
			continue
		var up := String(lm.get_path_to(mi))
		if not spot.has(up) or not _shown(mi, shell) or not _joinable(mi) or _kept(mi, shell):
			kept += 1
			continue
		var rect: Rect2 = spot[up][0]
		var mkey := "%d|%d|%d" % [int(spot[up][1]), _casts(mi), mi.layers]
		if not meshes.has(mkey):
			meshes[mkey] = {}
		var xf := _to_shell(mi, shell)
		for s in mi.mesh.get_surface_count():
			var mat := _material(mi, s)
			var skey := mat.resource_path if not mat.resource_path.is_empty() else "id:%d" % mat.get_instance_id()
			if not (meshes[mkey] as Dictionary).has(skey):
				meshes[mkey][skey] = {"material": mat, "chunks": []}
			(meshes[mkey][skey]["chunks"] as Array).append({"arrays": mi.mesh.surface_get_arrays(s), "xf": xf, "rect": rect,
				"compressed": (mi.mesh.surface_get_format(s) & Mesh.ARRAY_FLAG_COMPRESS_ATTRIBUTES) != 0})
			surfaces_before += 1
		gone.append(mi)

	var surfaces_after := 0
	for mkey: String in meshes:
		surfaces_after += (meshes[mkey] as Dictionary).size()
	print("merge_shell: %s: %d parts with %d surfaces join into %d meshes with %d surfaces; %d parts stay as they are" % [
		fid, gone.size(), surfaces_before, meshes.size(), surfaces_after, kept])
	if dry or gone.is_empty():
		root.free()
		return true

	# the joined meshes, under Shell/Joined
	var joined := Node3D.new()
	joined.name = "Joined"
	var mkeys := meshes.keys()
	mkeys.sort()
	for mkey: String in mkeys:
		var bits := mkey.split("|")
		var am := ArrayMesh.new()
		var skeys := (meshes[mkey] as Dictionary).keys()
		skeys.sort()
		if skeys.size() > RenderingServer.MAX_MESH_SURFACES:
			printerr("merge_shell: %d materials in one slice of %s; Godot takes at most %d" % [skeys.size(), fid, RenderingServer.MAX_MESH_SURFACES])
			root.free()
			return false
		for skey: String in skeys:
			var g: Dictionary = meshes[mkey][skey]
			var compress := true
			for c: Dictionary in g["chunks"]:
				compress = compress and bool(c["compressed"])
			am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, _join(g["chunks"]), [], {},
				Mesh.ARRAY_FLAG_COMPRESS_ATTRIBUTES if compress else 0)
			var si := am.get_surface_count() - 1
			am.surface_set_material(si, g["material"])
			am.surface_set_name(si, (g["material"] as Material).resource_name)
		var mi := MeshInstance3D.new()
		mi.name = "slice%s%s%s" % [bits[0], "" if int(bits[1]) == GeometryInstance3D.SHADOW_CASTING_SETTING_ON else "_shadow%s" % bits[1],
			"" if int(bits[2]) == 1 else "_layers%s" % bits[2]]
		mi.mesh = am
		mi.cast_shadow = int(bits[1]) as GeometryInstance3D.ShadowCastingSetting
		mi.layers = int(bits[2])
		mi.gi_mode = GeometryInstance3D.GI_MODE_STATIC
		mi.set_meta("lightmap_slice", int(bits[0]))
		joined.add_child(mi)

	# the shell as its own scene: a copy of every part made local (copied property by property, so nothing in it
	# refers back to the GLBs), the joined parts left out
	var gone_paths := {}
	for mi in gone:
		gone_paths[String(lm.get_path_to(mi))] = true
	var sroot := Node3D.new()
	sroot.name = "Shell"
	sroot.transform = shell.transform
	for c in shell.get_children():
		sroot.add_child(c.duplicate(Node.DUPLICATE_GROUPS | Node.DUPLICATE_SCRIPTS))
	for mi in gone:
		var copy := sroot.get_node(shell.get_path_to(mi))
		copy.get_parent().remove_child(copy)
		copy.free()
	sroot.add_child(joined)
	for n in sroot.find_children("*", "", true, false):
		n.scene_file_path = ""
		n.owner = sroot
	var shell_path := pack_dir.path_join("office/%s_shell.scn" % fid)
	var sps := PackedScene.new()
	var err := sps.pack(sroot)
	if err == OK:
		err = ResourceSaver.save(sps, shell_path, ResourceSaver.FLAG_COMPRESS)
	sroot.free()
	if err != OK:
		printerr("merge_shell: cannot save %s: %s" % [shell_path, error_string(err)])
		root.free()
		return false

	# the floor instances the shell scene in place of its old Shell node
	var at := shell.get_index()
	root.remove_child(shell)
	shell.free()
	var inst := (ResourceLoader.load(shell_path, "", ResourceLoader.CACHE_MODE_REPLACE) as PackedScene).instantiate(PackedScene.GEN_EDIT_STATE_INSTANCE) as Node3D
	inst.name = "Shell"
	root.add_child(inst)
	root.move_child(inst, at)
	inst.owner = root

	# the lightmap users: the joined parts leave, the joined meshes come in (their UVs already point into the atlas)
	var new_users := []
	for i in range(0, users.size(), 4):
		if not gone_paths.has(String(users[i])):
			new_users.append_array(users.slice(i, i + 4))
	for mi: MeshInstance3D in inst.get_node("Joined").get_children():
		new_users.append_array([lm.get_path_to(mi), Rect2(0, 0, 1, 1), int(mi.get_meta("lightmap_slice")), -1])
	for d in datas:
		var probes: Dictionary = d.get("probe_data")
		d.set("user_data", new_users)
		err = ResourceSaver.save(d, d.resource_path)
		if err != OK:
			printerr("merge_shell: cannot save %s: %s" % [d.resource_path, error_string(err)])
			root.free()
			return false
		var back := ResourceLoader.load(d.resource_path, "", ResourceLoader.CACHE_MODE_IGNORE) as LightmapGIData
		if back == null or back.get("user_data") != new_users or back.get("probe_data") != probes:
			printerr("merge_shell: %s did not save as it should (users or light probes changed); restore the floor from git" % d.resource_path)
			root.free()
			return false
	root.set_meta("merged_shell", {"parts": gone.size(), "surfaces_before": surfaces_before, "surfaces_after": surfaces_after})
	var fps := PackedScene.new()
	err = fps.pack(root)
	if err == OK:
		err = ResourceSaver.save(fps, path)
	root.free()
	if err != OK:
		printerr("merge_shell: cannot save %s: %s" % [path, error_string(err)])
		return false
	print("merge_shell: wrote %s and %s; lightmap users %d -> %d" % [shell_path, path, users.size() / 4, new_users.size() / 4])
	return true


## One surface from many parts: positions, normals and tangents into the shell's space, lightmap UVs into each part's
## atlas rectangle, indices offset. A mirrored part flips its triangles' winding and its tangents' sign.
static func _join(chunks: Array) -> Array:
	var has_tan := true
	var has_uv := false
	var has_col := false
	for c: Dictionary in chunks:
		var a: Array = c["arrays"]
		has_tan = has_tan and a[Mesh.ARRAY_TANGENT] != null
		has_uv = has_uv or a[Mesh.ARRAY_TEX_UV] != null
		has_col = has_col or a[Mesh.ARRAY_COLOR] != null
	var pos := PackedVector3Array()
	var nor := PackedVector3Array()
	var tan := PackedFloat32Array()
	var uv := PackedVector2Array()
	var uv2 := PackedVector2Array()
	var col := PackedColorArray()
	var idx := PackedInt32Array()
	for c: Dictionary in chunks:
		var a: Array = c["arrays"]
		var xf: Transform3D = c["xf"]
		var r: Rect2 = c["rect"]
		var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
		var base := pos.size()
		var nb := xf.basis.inverse().transposed()
		var flip := xf.basis.determinant() < 0.0
		pos.append_array(xf * v)
		var n: PackedVector3Array = a[Mesh.ARRAY_NORMAL]
		for i in n.size():
			nor.append((nb * n[i]).normalized())
		if has_tan:
			var t: PackedFloat32Array = a[Mesh.ARRAY_TANGENT]
			for i in range(0, t.size(), 4):
				var tv := (xf.basis * Vector3(t[i], t[i + 1], t[i + 2])).normalized()
				tan.append_array([tv.x, tv.y, tv.z, -t[i + 3] if flip else t[i + 3]])
		if has_uv:
			if a[Mesh.ARRAY_TEX_UV] != null:
				uv.append_array(a[Mesh.ARRAY_TEX_UV])
			else:
				var z := PackedVector2Array()
				z.resize(v.size())
				uv.append_array(z)
		uv2.append_array(Transform2D(Vector2(r.size.x, 0.0), Vector2(0.0, r.size.y), r.position) * (a[Mesh.ARRAY_TEX_UV2] as PackedVector2Array))
		if has_col:
			if a[Mesh.ARRAY_COLOR] != null:
				col.append_array(a[Mesh.ARRAY_COLOR])
			else:
				var w := PackedColorArray()
				w.resize(v.size())
				w.fill(Color.WHITE)
				col.append_array(w)
		var ix: PackedInt32Array = a[Mesh.ARRAY_INDEX] if a[Mesh.ARRAY_INDEX] != null else PackedInt32Array(range(v.size()))
		for i in range(0, ix.size(), 3):
			if flip:
				idx.append_array([ix[i] + base, ix[i + 2] + base, ix[i + 1] + base])
			else:
				idx.append_array([ix[i] + base, ix[i + 1] + base, ix[i + 2] + base])
	var out := []
	out.resize(Mesh.ARRAY_MAX)
	out[Mesh.ARRAY_VERTEX] = pos
	out[Mesh.ARRAY_NORMAL] = nor
	if has_tan:
		out[Mesh.ARRAY_TANGENT] = tan
	if has_uv:
		out[Mesh.ARRAY_TEX_UV] = uv
	out[Mesh.ARRAY_TEX_UV2] = uv2
	if has_col:
		out[Mesh.ARRAY_COLOR] = col
	out[Mesh.ARRAY_INDEX] = idx
	return out
