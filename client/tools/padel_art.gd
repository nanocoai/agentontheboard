extends RefCounted
## The padel club's own textures (tools/build_padel_club.gd), drawn by code (CC-BY-4.0, ours) from the pack's CC0
## sources: the courts' turf (Grass005's fibres in the courts' blue, sand worked in between them) and the courts'
## glass (a light tint, a soft reflection, faint smudges and the marks balls leave). It also reads Grass005's maps
## from the zip the pack's sources.json pins, for the runtime copies in assets/textures/grass005.


## Grass005's maps from its zip (fetched under sources/, git-ignored): role -> Image for "Color", "NormalGL",
## "Roughness" and "AmbientOcclusion"; {} when the zip is not there.
static func grass005_maps(zip_path: String) -> Dictionary:
	var zip := ZIPReader.new()
	if zip.open(ProjectSettings.globalize_path(zip_path)) != OK:
		return {}
	var maps := {}
	for f: String in zip.get_files():
		for role: String in ["Color", "NormalGL", "Roughness", "AmbientOcclusion"]:
			if f.ends_with("_%s.jpg" % role):
				var img := Image.new()
				if img.load_jpg_from_buffer(zip.read_file(f)) == OK:
					maps[role] = img
	zip.close()
	return maps


## `img` as RGB8 at `px` square.
static func sized(img: Image, px: int) -> Image:
	var out := img.duplicate() as Image
	out.convert(Image.FORMAT_RGB8)
	if out.get_width() != px or out.get_height() != px:
		out.resize(px, px, Image.INTERPOLATE_LANCZOS)
	return out


## An ARM map (ambient occlusion, roughness, metal in R, G, B; Godot's ORM) from an AO and a roughness map.
static func arm(ao: Image, rough: Image, px: int) -> Image:
	var a := sized(ao, px)
	var r := sized(rough, px)
	var out := Image.create(px, px, false, Image.FORMAT_RGB8)
	for y in px:
		for x in px:
			out.set_pixel(x, y, Color(a.get_pixel(x, y).r, r.get_pixel(x, y).r, 0.0))
	return out


## The courts' turf, `px` square and seamless as its source: Grass005's fibres (their brightness round its mean) in
## the courts' `blue`, with `sand` in the dark gaps between them and a grain of it here and there.
static func turf(src: Image, px: int, blue: Color, sand: Color) -> Image:
	var g := sized(src, px)
	var mean := 0.0
	for y in px:
		for x in px:
			mean += g.get_pixel(x, y).get_luminance()
	mean /= float(px * px)
	var out := Image.create(px, px, false, Image.FORMAT_RGB8)
	for y in px:
		for x in px:
			var l := g.get_pixel(x, y).get_luminance() - mean
			var f := clampf(1.0 + l * 1.5, 0.62, 1.3)
			var c := Color(blue.r * f, blue.g * f, blue.b * f)
			c = c.lerp(sand, clampf(-l * 3.0, 0.0, 1.0) * 0.2)    # the gaps hold the sand
			if _hash(x, y) > 0.986:
				c = c.lerp(sand, 0.55)                             # a grain on top
			out.set_pixel(x, y, c)
	return out


## The courts' glass, `px` square for `metres` of it (the texture's v runs down from the glass's top at 0 to its foot
## at 1): a light green-white tint, a little clearer at the top and misted at the foot, one soft band of reflection,
## faint smudges, and a few faint grey marks where balls hit, most between knee and head height.
static func glass(px: int, metres: float) -> Image:
	var smudge := FastNoiseLite.new()
	smudge.seed = 41
	smudge.frequency = 6.0 / px
	smudge.fractal_octaves = 3
	var rng := RandomNumberGenerator.new()
	rng.seed = 4242
	var marks: Array[Vector3] = []   # x, y (pixels), radius
	for i in 12:
		var h := rng.randf_range(0.35, 2.1)
		marks.append(Vector3(rng.randf() * px, (1.0 - h / metres) * px, px / metres * rng.randf_range(0.033, 0.04)))
	var out := Image.create(px, px, false, Image.FORMAT_RGBA8)
	for y in px:
		for x in px:
			var t := fposmod((x + y * 0.55) / float(px), 1.0)
			var band := 0.75 * _soft(t, 0.3, 0.11) + 0.35 * _soft(t, 0.41, 0.025)
			var low := clampf((y / float(px) - 0.78) / 0.22, 0.0, 1.0)
			var s := clampf(_tile_noise(smudge, x, y, px) * 1.6 - 0.15, 0.0, 1.0)
			var a := 0.08 + 0.1 * band + 0.03 * low + 0.06 * s
			var lum := 0.9 + 0.08 * band
			var dust := 0.0
			for m: Vector3 in marks:
				var d := Vector2(_wrap(x - m.x, px), _wrap(y - m.y, px)).length() / m.z
				if d < 1.3:
					dust = maxf(dust, clampf(1.3 - d, 0.0, 1.0) * (0.7 + 0.3 * clampf(1.0 - absf(d - 0.8) / 0.3, 0.0, 1.0)))
			a += 0.06 * dust
			lum = lerpf(lum, 0.78, dust * 0.5)
			out.set_pixel(x, y, Color(lum * 0.95, lum, lum * 0.98, clampf(a, 0.0, 1.0)))
	return out


## 1 at `at`, fading to 0 `w` away.
static func _soft(t: float, at: float, w: float) -> float:
	var d := absf(t - at) / w
	return clampf(1.0 - d * d, 0.0, 1.0)


## The shortest way round a texture `n` wide from 0 to `d`.
static func _wrap(d: float, n: int) -> float:
	return d - roundf(d / n) * n


## Seamless noise in 0..1: the noise blended across the tile's edges.
static func _tile_noise(noise: FastNoiseLite, x: int, y: int, n: int) -> float:
	var fx := float(x) / n
	var fy := float(y) / n
	var a := noise.get_noise_2d(x, y)
	var b := noise.get_noise_2d(x - n, y)
	var c := noise.get_noise_2d(x, y - n)
	var d := noise.get_noise_2d(x - n, y - n)
	var v := lerpf(lerpf(a, b, fx), lerpf(c, d, fx), fy)
	return v * 0.5 + 0.5


static func _hash(x: int, y: int) -> float:
	var h := sin(float(x) * 12.9898 + float(y) * 78.233) * 43758.5453
	return h - floorf(h)
