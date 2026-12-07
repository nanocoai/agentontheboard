extends SceneTree
## Makes a pack's runtime assets from its downloaded CC0 sources (packs/<pack>/sources, git-ignored, fetched by
## packs/tools/fetch-sources.mjs) into packs/<pack>/assets, which is committed:
##   textures/<slug>/  the colour, GL normal and ARM maps of each texture set, at most 1024 px
##   props/<slug>/     each model's glTF and buffer, its textures at most 512 px
##   hdris/            each HDRI as a half-float EXR, at most 1024 px wide
## The sizes are what the office camera needs; full-size sources made the office load in seconds. An asset in
## sources.json can set "runtime_max" (pixels) to override its size. The output is deterministic, so a second run
## changes nothing. Afterwards run make_materials.gd, make_office_materials.gd and build_floors.gd again.
##   Godot --headless --path client --script res://tools/bake_assets.gd -- --pack=default [--only=slug,slug]

const DEFAULT_MAX := {"texture": 1024, "model": 512, "hdri": 1024}
const TEXTURE_ROLES := ["diffuse", "normal_gl", "arm"]
const JPG_QUALITY := 0.9

var pack := "default"
var only: PackedStringArray = []
var src_root := ""
var out_root := ""
var failed := 0
var written := 0


func _init() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--pack="):
			pack = a.trim_prefix("--pack=")
		elif a.begins_with("--only="):
			only = a.trim_prefix("--only=").split(",", false)
	var pack_dir := ProjectSettings.globalize_path("res://packs/%s" % pack)
	src_root = pack_dir.path_join("sources")
	out_root = pack_dir.path_join("assets")
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(pack_dir.path_join("sources.json")))
	if typeof(parsed) != TYPE_DICTIONARY:
		printerr("bake_assets: no sources.json in %s" % pack_dir)
		quit(2)
		return
	for a: Dictionary in parsed.get("assets", []):
		var slug := String(a.get("slug", ""))
		if not only.is_empty() and not only.has(slug):
			continue
		match String(a.get("type", "")):
			"texture":
				_texture_set(a)
			"model":
				_model(a)
			"hdri":
				_hdri(a)
	print("bake_assets: %d files written, %d failed" % [written, failed])
	quit(1 if failed else 0)


func _max(a: Dictionary) -> int:
	return int(a.get("runtime_max", DEFAULT_MAX.get(String(a.get("type", "")), 1024)))


## "oak_veneer_01_diff_2k.jpg" at 1024 -> "oak_veneer_01_diff_1k.jpg"; at 512 -> "..._512.jpg".
func _sized_name(file: String, px: int, ext := "") -> String:
	var tag := ("%dk" % (px / 1024)) if px % 1024 == 0 else str(px)
	var base := file.get_basename()
	var re := RegEx.create_from_string("_(\\d+k)$")
	base = re.sub(base, "_" + tag) if re.search(base) else base + "_" + tag
	return base + "." + (ext if ext != "" else file.get_extension())


func _texture_set(a: Dictionary) -> void:
	var slug := String(a["slug"])
	var px := _max(a)
	var dir := out_root.path_join("textures/" + slug)
	DirAccess.make_dir_recursive_absolute(dir)
	var seen := {}
	var files: Array = (a.get("files", {}) as Dictionary).keys()
	files.sort()   # colour variants col_01, col_02…: the first one wins
	for f: String in files:
		var role := String(a["files"][f].get("role", ""))
		if role not in TEXTURE_ROLES or seen.has(role):
			continue
		seen[role] = true
		_resize(src_root.path_join("textures/%s/%s" % [slug, f]), dir.path_join(_sized_name(f.get_file(), px)), px)


func _model(a: Dictionary) -> void:
	var slug := String(a["slug"])
	var px := _max(a)
	var sdir := src_root.path_join("models/" + slug)
	var odir := out_root.path_join("props/" + slug)
	DirAccess.make_dir_recursive_absolute(odir)
	var gltf_key := ""
	for f: String in a.get("files", {}):
		if String(a["files"][f].get("role", "")) == "gltf":
			gltf_key = f
	var text := FileAccess.get_file_as_string(sdir.path_join(gltf_key))
	var g: Variant = JSON.parse_string(text)
	if typeof(g) != TYPE_DICTIONARY:
		printerr("bake_assets: %s: cannot read %s" % [slug, gltf_key])
		failed += 1
		return
	# Rewrite only the image URIs in the original text, so every other number stays exactly as it was.
	for img: Dictionary in g.get("images", []):
		if not img.has("uri") or String(img["uri"]).begins_with("data:"):
			continue
		var uri := String(img["uri"])
		var rel := uri.uri_decode()
		var new_rel := rel.get_base_dir().path_join(_sized_name(rel.get_file(), px)) if rel.get_base_dir() != "" \
			else _sized_name(rel, px)
		_resize(sdir.path_join(rel), odir.path_join(new_rel), px)
		text = text.replace("\"%s\"" % uri, "\"%s\"" % new_rel.uri_encode().replace("%2F", "/"))
	for b: Dictionary in g.get("buffers", []):
		var uri := String(b.get("uri", ""))
		if uri == "" or uri.begins_with("data:"):
			continue
		var src := sdir.path_join(uri.uri_decode())
		var dst := odir.path_join(uri.uri_decode())
		DirAccess.make_dir_recursive_absolute(dst.get_base_dir())
		if not _same_file(src, dst):
			var err := DirAccess.copy_absolute(src, dst)
			if err != OK:
				printerr("bake_assets: %s: copy %s failed (%s)" % [slug, uri, error_string(err)])
				failed += 1
				continue
			written += 1
	_write_text(odir.path_join(slug + ".gltf"), text)


func _hdri(a: Dictionary) -> void:
	var slug := String(a["slug"])
	var px := _max(a)
	var dir := out_root.path_join("hdris")
	DirAccess.make_dir_recursive_absolute(dir)
	for f: String in a.get("files", {}):
		if String(a["files"][f].get("role", "")) != "hdri":
			continue
		var src := src_root.path_join("hdris/%s/%s" % [slug, f])
		var img := Image.load_from_file(src)
		if img == null or img.is_empty():
			printerr("bake_assets: cannot read %s" % src)
			failed += 1
			continue
		img.convert(Image.FORMAT_RGBH)
		if img.get_width() > px:
			img.resize(px, maxi(1, roundi(img.get_height() * float(px) / img.get_width())), Image.INTERPOLATE_CUBIC)
		var dst := dir.path_join(_sized_name(f.get_file(), px, "exr"))
		var err := img.save_exr(dst, false)
		if err != OK:
			printerr("bake_assets: cannot write %s (%s)" % [dst, error_string(err)])
			failed += 1
			continue
		written += 1
		print("hdri %s -> %s %dx%d" % [slug, dst.get_file(), img.get_width(), img.get_height()])


func _resize(src: String, dst: String, px: int) -> void:
	var img := Image.load_from_file(src)
	if img == null or img.is_empty():
		printerr("bake_assets: cannot read %s" % src)
		failed += 1
		return
	var w := img.get_width()
	var h := img.get_height()
	var s := minf(1.0, float(px) / maxi(w, h))
	if s < 1.0:
		img.resize(maxi(1, roundi(w * s)), maxi(1, roundi(h * s)), Image.INTERPOLATE_LANCZOS)
	DirAccess.make_dir_recursive_absolute(dst.get_base_dir())
	var err := img.save_png(dst) if dst.get_extension().to_lower() == "png" else img.save_jpg(dst, JPG_QUALITY)
	if err != OK:
		printerr("bake_assets: cannot write %s (%s)" % [dst, error_string(err)])
		failed += 1
		return
	written += 1


func _same_file(a: String, b: String) -> bool:
	if not FileAccess.file_exists(b):
		return false
	return FileAccess.get_md5(a) == FileAccess.get_md5(b)


func _write_text(path: String, text: String) -> void:
	var f := FileAccess.open(path, FileAccess.WRITE)
	if f == null:
		printerr("bake_assets: cannot write %s" % path)
		failed += 1
		return
	f.store_string(text)
	written += 1
