extends SceneTree
## Writes full PBR materials for every material of a pack's baked office GLBs (via MaterialLibrary, by name) and
## points the GLBs' import settings at them ("use external material"). The imported floors then carry the real
## materials everywhere (game, editor, lightmap bake) while the pack stays data-only and the scenes stay small.
##   Godot --headless --path client --script res://tools/make_office_materials.gd -- --pack=default
##   Godot --headless --path client --import

var pack := "default"


func _init() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--pack="):
			pack = a.trim_prefix("--pack=")
	var dir := "res://packs/%s" % pack
	var lib := MaterialLibrary.new(dir.path_join("materials"))
	var out_root := dir.path_join("office/materials")
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(out_root))
	var da := DirAccess.open(dir.path_join("office"))
	for f in da.get_files():
		if not f.ends_with(".glb") or f.begins_with("outside"):
			continue
		var glb := dir.path_join("office/" + f)
		var imp := ProjectSettings.globalize_path(glb + ".import")
		# read the plain materials: import once without external materials
		var cfg := ConfigFile.new()
		cfg.load(imp)
		var subres: Dictionary = cfg.get_value("params", "_subresources", {})
		if subres.has("materials"):
			subres.erase("materials")
			cfg.set_value("params", "_subresources", subres)
			cfg.save(imp)
			printerr("make_office_materials: %s had external materials; run --import and then this tool again" % f)
			continue
		var root := (load(glb) as PackedScene).instantiate()
		var seen := {}
		var mats := {}
		for mi: MeshInstance3D in root.find_children("*", "MeshInstance3D", true, false):
			if mi.mesh == null:
				continue
			for i in mi.mesh.get_surface_count():
				var m := mi.mesh.surface_get_material(i)
				if m == null or seen.has(m.resource_name):
					continue
				seen[m.resource_name] = true
				var up := lib.upgrade(m) as BaseMaterial3D
				if up == null:
					continue
				up = up.duplicate() as BaseMaterial3D
				var ex: Variant = m.get_meta("extras", {})
				if typeof(ex) == TYPE_DICTIONARY and (ex as Dictionary).has("tile_m") and up.normal_texture != null and not up.uv1_triplanar:
					# library textures: UV0 is world-projected (1 tile = tile_m metres), sampled flipped like the web
					up.uv1_scale = Vector3(up.uv1_scale.x, -absf(up.uv1_scale.y), 1.0)
					if (ex as Dictionary).has("normal_scale"):
						up.normal_scale = float(ex["normal_scale"])
				own_textures(up, dir.path_join("office"), f.get_basename())
				var name := String(m.resource_name).validate_filename()
				var path := out_root.path_join("%s__%s.tres" % [f.get_basename(), name])
				ResourceSaver.save(up, path)
				mats[String(m.resource_name)] = {"use_external/enabled": true, "use_external/path": path}
		root.free()
		subres["materials"] = mats
		cfg.set_value("params", "_subresources", subres)
		cfg.save(imp)
		print("%s: %d materials -> %s" % [f, mats.size(), out_root])
	quit()


## Godot's import may give a GLB's material a picture that another GLB extracted (the same picture is in both). Then a
## fresh import needs the other GLB's pictures first, and on Windows a first import hung there. So each material
## keeps to its own GLB's copy (<glb>_<n>.<ext>, the same bytes).
static func own_textures(up: BaseMaterial3D, office_dir: String, base: String) -> void:
	for i in BaseMaterial3D.TEXTURE_MAX:
		var tex := up.get_texture(i)
		if tex == null or tex.resource_path.get_base_dir() != office_dir:
			continue
		var file := tex.resource_path.get_file()
		if file.begins_with(base + "_") or not _extracted(file):
			continue
		var own := same_picture(office_dir, base, tex.resource_path)
		if own.is_empty():
			printerr("make_office_materials: %s uses %s from another model and has no copy of its own" % [base, file])
			continue
		up.set_texture(i, load(own))


## The GLB's own extracted picture with the same bytes as `other`, or "".
static func same_picture(office_dir: String, base: String, other: String) -> String:
	var want := FileAccess.get_md5(other)
	for f in DirAccess.get_files_at(office_dir):
		if f.begins_with(base + "_") and _extracted(f) and FileAccess.get_md5(office_dir.path_join(f)) == want:
			return office_dir.path_join(f)
	return ""


## A picture Godot extracted from a GLB: <glb>_<n>.jpg or .png.
static func _extracted(file: String) -> bool:
	var ext := file.get_extension()
	var stem := file.get_basename()
	var cut := stem.rfind("_")
	return (ext == "jpg" or ext == "png") and cut > 0 and stem.substr(cut + 1).is_valid_int()
