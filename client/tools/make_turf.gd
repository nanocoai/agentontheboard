extends SceneTree
## Makes the pitch's turf textures (app/soccer/turf/pitch_turf.tres, docs/pitch-turf.md) from the soccer pack's CC0
## source, ambientCG's Grass005 (packs/soccer/sources.json: the zip of its 2K maps, which
## packs/tools/fetch-sources.mjs fetches into packs/soccer/sources, git-ignored), into
## packs/soccer/assets/textures/grass005 (committed):
##   grass005_albedo_<size>.jpg   the colour (sRGB)
##   grass005_normal_<size>.jpg   the GL normal
##   grass005_orh_<size>.jpg      ambient occlusion, roughness and the blades' height in R, G and B (linear)
##   turf_noise.png               four seamless noises for the shader (R: patches of colour, G: which of the two
##                                samplings shows, B: where the wear breaks up, A: the chalk's grain)
## <size> is 2k (computers and the web) and 1k (phones). It also writes each file's import settings (compressed in
## video memory, with mipmaps; the normal as a normal map, the noise lossless). The output is the same for the same
## source, so a second run changes nothing.
##   node packs/tools/fetch-sources.mjs packs/soccer/sources.json --only grass005
##   Godot --headless --path client --script res://tools/make_turf.gd
##   Godot --headless --path client --import

const SRC := "res://packs/soccer/sources/textures/grass005/Grass005_2K-JPG.zip"
const OUT := "res://packs/soccer/assets/textures/grass005"
const SIZES := {"2k": 2048, "1k": 1024}
const JPG_QUALITY := 0.9
const NOISE_PX := 256

var written := 0


func _init() -> void:
	var zip := ZIPReader.new()
	if zip.open(ProjectSettings.globalize_path(SRC)) != OK:
		printerr("make_turf: no %s; fetch it first: node packs/tools/fetch-sources.mjs packs/soccer/sources.json" % SRC
			+ " --only grass005")
		quit(2)
		return
	var maps := {}
	for f: String in zip.get_files():
		for role: String in ["Color", "NormalGL", "Roughness", "AmbientOcclusion", "Displacement"]:
			if f.ends_with("_%s.jpg" % role):
				var img := Image.new()
				if img.load_jpg_from_buffer(zip.read_file(f)) == OK:
					maps[role] = img
	zip.close()
	if maps.size() < 5:
		printerr("make_turf: %s has %d of the 5 maps it needs" % [SRC, maps.size()])
		quit(1)
		return
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(OUT))
	for tag: String in SIZES:
		var px: int = SIZES[tag]
		var albedo := _sized(maps["Color"], px, Image.FORMAT_RGB8)
		_save_jpg(albedo, "grass005_albedo_%s.jpg" % tag, "albedo")
		var normal := _sized(maps["NormalGL"], px, Image.FORMAT_RGB8)
		_save_jpg(normal, "grass005_normal_%s.jpg" % tag, "normal")
		var orh := _packed(_sized(maps["AmbientOcclusion"], px, Image.FORMAT_L8),
			_sized(maps["Roughness"], px, Image.FORMAT_L8), _sized(maps["Displacement"], px, Image.FORMAT_L8))
		_save_jpg(orh, "grass005_orh_%s.jpg" % tag, "data")
	_noise()
	print("make_turf: %d files written to %s; now run Godot --headless --path client --import" % [written, OUT])
	quit(0)


func _sized(src: Image, px: int, fmt: Image.Format) -> Image:
	var img := src.duplicate() as Image
	img.convert(fmt)
	if img.get_width() != px or img.get_height() != px:
		img.resize(px, px, Image.INTERPOLATE_LANCZOS)
	return img


## Three grey maps as one picture: R, G and B.
func _packed(r: Image, g: Image, b: Image) -> Image:
	var n := r.get_width() * r.get_height()
	var dr := r.get_data()
	var dg := g.get_data()
	var db := b.get_data()
	var out := PackedByteArray()
	out.resize(n * 3)
	for i in n:
		out[i * 3] = dr[i]
		out[i * 3 + 1] = dg[i]
		out[i * 3 + 2] = db[i]
	return Image.create_from_data(r.get_width(), r.get_height(), false, Image.FORMAT_RGB8, out)


## The shader's noises: seamless, so they tile like the grass. Fixed seeds: the same picture every run.
func _noise() -> void:
	var specs := [[3, 2.0, 4], [11, 5.0, 3], [23, 9.0, 3], [41, 48.0, 2]]   # seed, cells across, octaves
	var chans: Array[PackedByteArray] = []
	for s: Array in specs:
		var fn := FastNoiseLite.new()
		fn.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
		fn.seed = int(s[0])
		fn.frequency = float(s[1]) / float(NOISE_PX)
		fn.fractal_type = FastNoiseLite.FRACTAL_FBM
		fn.fractal_octaves = int(s[2])
		var img := fn.get_seamless_image(NOISE_PX, NOISE_PX, false, false, 0.1, true)
		img.convert(Image.FORMAT_L8)
		chans.append(img.get_data())
	var n := NOISE_PX * NOISE_PX
	var out := PackedByteArray()
	out.resize(n * 4)
	for i in n:
		for c in 4:
			out[i * 4 + c] = chans[c][i]
	var img := Image.create_from_data(NOISE_PX, NOISE_PX, false, Image.FORMAT_RGBA8, out)
	var path := OUT.path_join("turf_noise.png")
	if img.save_png(ProjectSettings.globalize_path(path)) == OK:
		written += 1
	_import(path, "noise")


func _save_jpg(img: Image, file: String, kind: String) -> void:
	var path := OUT.path_join(file)
	if img.save_jpg(ProjectSettings.globalize_path(path), JPG_QUALITY) == OK:
		written += 1
	else:
		printerr("make_turf: cannot write %s" % path)
	_import(path, kind)


## The import settings, as tools/make_materials.gd writes them: compressed in video memory with mipmaps (the normal
## as a normal map, in high quality); the small noise lossless, so its four channels stay apart.
func _import(path: String, kind: String) -> void:
	var imp := ProjectSettings.globalize_path(path) + ".import"
	var cfg := ConfigFile.new()
	cfg.load(imp)
	cfg.set_value("remap", "importer", "texture")
	cfg.set_value("remap", "type", "CompressedTexture2D")
	cfg.set_value("params", "compress/mode", 0 if kind == "noise" else 2)
	cfg.set_value("params", "compress/high_quality", kind == "normal")
	cfg.set_value("params", "mipmaps/generate", true)
	cfg.set_value("params", "detect_3d/compress_to", 0)
	cfg.set_value("params", "compress/normal_map", 1 if kind == "normal" else 2)
	cfg.set_value("params", "process/size_limit", 0)
	if kind == "normal":
		cfg.set_value("params", "roughness/mode", 0)
	cfg.save(imp)
