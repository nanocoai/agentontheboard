extends SceneTree
## Builds PBR materials for a pack from its CC0 texture sets (Poly Haven layout: <slug>_diff_1k.jpg,
## <slug>_nor_gl_1k.jpg, <slug>_rough_1k.jpg, <slug>_ao_1k.jpg, <slug>_arm_1k.jpg), as tools/bake_assets.gd writes
## them to packs/<pack>/assets/textures.
##   Godot --headless --path client --script res://tools/make_materials.gd -- \
##         --sources=res://packs/default/assets/textures --out=res://packs/default/materials
## Writes one <slug>.tres per texture set (ORMMaterial3D when an ARM map exists) and fixes texture import
## settings (normal maps flagged, data maps linear). Run `--import` again afterwards.

var sources := "res://packs/default/assets/textures"
var out := "res://packs/default/materials"


func _init() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--sources="):
			sources = a.trim_prefix("--sources=")
		elif a.begins_with("--out="):
			out = a.trim_prefix("--out=")
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(out))
	var sets := _find_sets(sources)
	var n := 0
	for slug: String in sets:
		var files: Dictionary = sets[slug]
		_fix_imports(files)
		var mat := _material(slug, files)
		var path := out.path_join(slug + ".tres")
		var err := ResourceSaver.save(mat, path)
		print("material %s -> %s (%s) maps=%s" % [slug, path, error_string(err), ",".join(PackedStringArray(files.keys()))])
		n += 1
	print("made %d materials" % n)
	quit()


func _find_sets(dir: String) -> Dictionary:
	var sets := {}
	# Poly Haven names: <slug>_<map>_<res>.<ext>; colour variants come as col_01, col_02… (the first is used)
	var re := RegEx.create_from_string("^(.+?)_(diff|col(?:_\\d+)?|albedo|nor_gl|rough|ao|arm|disp|metal)_(\\d+k?)\\.(jpg|png|exr|webp)$")
	var stack := [dir]
	while not stack.is_empty():
		var d: String = stack.pop_back()
		var da := DirAccess.open(d)
		if da == null:
			continue
		for sub in da.get_directories():
			stack.append(d.path_join(sub))
		for f in da.get_files():
			var m := re.search(f)
			if m == null:
				continue
			var slug := m.get_string(1)
			var kind := m.get_string(2)
			if kind.begins_with("col_") and kind != "col_01":
				continue
			if kind.begins_with("col") or kind == "albedo":
				kind = "diff"
			var entry: Dictionary = sets.get_or_add(slug, {})
			# prefer jpg/png over exr for colour and data maps
			if not entry.has(kind) or m.get_string(4) != "exr":
				entry[kind] = d.path_join(f)
	return sets


func _fix_imports(files: Dictionary) -> void:
	for kind: String in files:
		var src: String = files[kind]
		var imp := src + ".import"
		var cfg := ConfigFile.new()
		cfg.load(ProjectSettings.globalize_path(imp))
		cfg.set_value("remap", "importer", "texture")
		cfg.set_value("remap", "type", "CompressedTexture2D")
		cfg.set_value("params", "compress/mode", 2)
		cfg.set_value("params", "compress/high_quality", kind == "nor_gl")
		cfg.set_value("params", "mipmaps/generate", true)
		cfg.set_value("params", "detect_3d/compress_to", 0)
		cfg.set_value("params", "compress/normal_map", 1 if kind == "nor_gl" else 2)
		cfg.set_value("params", "process/size_limit", 0)   # bake_assets.gd already sized them
		if kind == "nor_gl":
			cfg.set_value("params", "roughness/mode", 0)
		cfg.save(ProjectSettings.globalize_path(imp))


func _tex(path: String) -> Texture2D:
	return load(path) as Texture2D if ResourceLoader.exists(path) else null


func _material(slug: String, f: Dictionary) -> BaseMaterial3D:
	var m: BaseMaterial3D
	if f.has("arm"):
		var orm := ORMMaterial3D.new()
		orm.orm_texture = _tex(f["arm"])
		m = orm
	else:
		var s := StandardMaterial3D.new()
		if f.has("rough"):
			s.roughness_texture = _tex(f["rough"])
			s.roughness = 1.0
		if f.has("ao"):
			s.ao_enabled = true
			s.ao_texture = _tex(f["ao"])
		m = s
	m.resource_name = slug
	if f.has("diff"):
		m.albedo_texture = _tex(f["diff"])
	if f.has("nor_gl"):
		m.normal_enabled = true
		m.normal_texture = _tex(f["nor_gl"])
		m.normal_scale = 1.0
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	m.specular_mode = BaseMaterial3D.SPECULAR_SCHLICK_GGX
	return m
