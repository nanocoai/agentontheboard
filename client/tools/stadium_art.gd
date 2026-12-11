extends RefCounted
## The textures the club ground draws itself (tools/build_stadium.gd writes them under packs/soccer/stadium/textures):
## our own art (CC-BY-4.0). Some start from the pack's CC0 inputs: the leaf clusters and the hedge are arranged from
## the single leaves of a CC0 tree model, the paint's grain is a CC0 metal plate's brightness. The rest is drawn from
## nothing: the fence's and the goals' mesh, the plastic's wear, the advertising boards (their letters are a 5 x 7 dot
## font defined here, so no font file is involved), the LED dots, the club's crest and the clubhouse's lit rooms.
## Every function is deterministic (fixed seeds): the same code draws the same pixels.

# --- leaves -------------------------------------------------------------------------------------------------------

## The leaves' colour shift: the CC0 leaves are a yellowish green; a club's trees in summer are fresher.
const GREEN := Color(0.86, 1.0, 0.74)
## A golden tree's leaves (a golden robinia's, a golden ash's), their lightest, and the cells' clear colour.
const GOLD := Color(0.93, 0.72, 0.2)
const GOLD_LIGHT := Color(1.0, 0.9, 0.42)
const GOLD_CLEAR := Color(0.62, 0.46, 0.12, 0.0)

## A canvas of RGBA8 bytes (fast to draw on in GDScript: no Color per pixel), and the image it makes.
class Canvas:
	var w: int
	var h: int
	var data := PackedByteArray()

	func _init(width: int, height: int, fill: Color) -> void:
		w = width
		h = height
		data.resize(w * h * 4)
		var px := PackedByteArray([fill.r8, fill.g8, fill.b8, fill.a8])
		for i in w * h:
			data[i * 4] = px[0]
			data[i * 4 + 1] = px[1]
			data[i * 4 + 2] = px[2]
			data[i * 4 + 3] = px[3]

	func image() -> Image:
		return Image.create_from_data(w, h, false, Image.FORMAT_RGBA8, data)

	## Fills rectangle `r` with `col`.
	func fill(r: Rect2i, col: Color) -> void:
		for y in range(maxi(r.position.y, 0), mini(r.end.y, h)):
			for x in range(maxi(r.position.x, 0), mini(r.end.x, w)):
				var i := (y * w + x) * 4
				data[i] = col.r8
				data[i + 1] = col.g8
				data[i + 2] = col.b8
				data[i + 3] = col.a8


## The single leaves of a leaf sheet (a CC0 model's leaves: colour and alpha, the leaves side by side, stems down):
## each leaf cut out at three sizes (longest side 160, 96 and 56 pixels): [{w, h, d (RGBA8 bytes)} x 3] a leaf.
static func cut_leaves(diff: Image, alpha: Image) -> Array:
	var d := diff.duplicate() as Image
	var a := alpha.duplicate() as Image
	d.convert(Image.FORMAT_RGB8)
	a.convert(Image.FORMAT_L8)
	var w := a.get_width()
	var h := a.get_height()
	# label the leaves on a small copy of the mask, then cut each from the full size
	var sw := 256
	var small := a.duplicate() as Image
	small.resize(sw, sw, Image.INTERPOLATE_BILINEAR)
	var sd := small.get_data()
	var seen := PackedByteArray()
	seen.resize(sw * sw)
	var boxes: Array[Rect2i] = []
	for y in sw:
		for x in sw:
			if seen[y * sw + x] != 0 or sd[y * sw + x] < 128:
				continue
			var stack: Array[Vector2i] = [Vector2i(x, y)]
			seen[y * sw + x] = 1
			var lo := Vector2i(x, y)
			var hi := Vector2i(x, y)
			var count := 0
			while not stack.is_empty():
				var p: Vector2i = stack.pop_back()
				count += 1
				lo = Vector2i(mini(lo.x, p.x), mini(lo.y, p.y))
				hi = Vector2i(maxi(hi.x, p.x), maxi(hi.y, p.y))
				for o: Vector2i in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
					var q := p + o
					if q.x < 0 or q.y < 0 or q.x >= sw or q.y >= sw or seen[q.y * sw + q.x] != 0:
						continue
					if sd[q.y * sw + q.x] >= 128:
						seen[q.y * sw + q.x] = 1
						stack.append(q)
			if count > 60:
				boxes.append(Rect2i(lo, hi - lo + Vector2i.ONE))
	var out: Array = []
	var k := float(w) / sw
	for b in boxes:
		var r := Rect2i(Vector2i(int((b.position.x - 1) * k), int((b.position.y - 1) * k)),
			Vector2i(int((b.size.x + 2) * k), int((b.size.y + 2) * k))).intersection(Rect2i(0, 0, w, h))
		var sizes: Array = []
		for px: int in [160, 96, 56]:
			var s := float(px) / maxi(r.size.x, r.size.y)
			var lw := maxi(2, int(r.size.x * s))
			var lh := maxi(2, int(r.size.y * s))
			var cd := d.get_region(r)
			cd.resize(lw, lh, Image.INTERPOLATE_LANCZOS)
			var ca := a.get_region(r)
			ca.resize(lw, lh, Image.INTERPOLATE_LANCZOS)
			var rgb := cd.get_data()
			var al := ca.get_data()
			var rgba := PackedByteArray()
			rgba.resize(lw * lh * 4)
			for i in lw * lh:
				rgba[i * 4] = rgb[i * 3]
				rgba[i * 4 + 1] = rgb[i * 3 + 1]
				rgba[i * 4 + 2] = rgb[i * 3 + 2]
				rgba[i * 4 + 3] = al[i]
			sizes.append({"w": lw, "h": lh, "d": rgba})
		out.append(sizes)
	return out


## A leaf drawn onto canvas `c` ("over"): its stem end at `at`, pointing along `angle` (0 = up the image), `size`
## pixels long, its colour times `tint`; `wrap` draws across the edges (a seamless tile); `clip` keeps it inside a
## rectangle (an atlas cell); `grey`: its brightness times `tint` (its veins, light and dark, in another colour).
static func stamp(c: Canvas, leaf_sizes: Array, at: Vector2, angle: float, size: float, tint: Color, wrap := false,
		clip := Rect2i(), grey := false) -> void:
	var leaf: Dictionary = leaf_sizes[0]
	for l: Dictionary in leaf_sizes:   # the smallest cut still as large as the stamp
		if maxi(int(l["w"]), int(l["h"])) >= size:
			leaf = l
	var lw: int = leaf["w"]
	var lh: int = leaf["h"]
	var ld: PackedByteArray = leaf["d"]
	var s := size / maxf(lw, lh)
	var dir := Vector2(sin(angle), -cos(angle))     # the leaf's tip direction in the image
	var side := Vector2(-dir.y, dir.x)
	var len := lh * s
	var half := lw * s * 0.5
	var centre := at + dir * len * 0.5
	var ext := Vector2(absf(dir.x) * len * 0.5 + absf(side.x) * half, absf(dir.y) * len * 0.5 + absf(side.y) * half)
	var x0 := int(floor(centre.x - ext.x)) - 1
	var x1 := int(ceil(centre.x + ext.x)) + 1
	var y0 := int(floor(centre.y - ext.y)) - 1
	var y1 := int(ceil(centre.y + ext.y)) + 1
	if clip.has_area():
		x0 = maxi(x0, clip.position.x)
		y0 = maxi(y0, clip.position.y)
		x1 = mini(x1, clip.end.x)
		y1 = mini(y1, clip.end.y)
	var tr := tint.r
	var tg := tint.g
	var tb := tint.b
	var inv := 1.0 / s
	for y in range(y0, y1):
		for x in range(x0, x1):
			var px := x
			var py := y
			if wrap:
				px = posmod(x, c.w)
				py = posmod(y, c.h)
			elif x < 0 or y < 0 or x >= c.w or y >= c.h:
				continue
			var ar := 0.0
			var ag := 0.0
			var ab := 0.0
			var aa := 0.0
			for sy in 2:
				for sx in 2:
					var qx := x + 0.25 + 0.5 * sx - centre.x
					var qy := y + 0.25 + 0.5 * sy - centre.y
					var u := int((qx * side.x + qy * side.y) * inv + lw * 0.5)
					var v := int(lh * 0.5 - (qx * dir.x + qy * dir.y) * inv)
					if u < 0 or v < 0 or u >= lw or v >= lh:
						continue
					var li := (v * lw + u) * 4
					var la := ld[li + 3] / 255.0
					ar += ld[li] * la
					ag += ld[li + 1] * la
					ab += ld[li + 2] * la
					aa += la
			if aa <= 0.0:
				continue
			if grey:
				ar = 0.2126 * ar + 0.7152 * ag + 0.0722 * ab
				ag = ar
				ab = ar
			var a := aa * 0.25
			var di := (py * c.w + px) * 4
			var ba := c.data[di + 3] / 255.0
			var oa := a + ba * (1.0 - a)
			var m := a / maxf(oa, 0.0001)
			c.data[di] = int(clampf(lerpf(c.data[di], ar / aa * tr, m), 0.0, 255.0))
			c.data[di + 1] = int(clampf(lerpf(c.data[di + 1], ag / aa * tg, m), 0.0, 255.0))
			c.data[di + 2] = int(clampf(lerpf(c.data[di + 2], ab / aa * tb, m), 0.0, 255.0))
			c.data[di + 3] = int(oa * 255.0)


## The leaves' atlas (cells of 512; stadium_scenery.gd names them): three leafy twigs (sprays of leaves on a few
## twigs, the back leaves darker) for the cards of the trees and bushes near the ground, a whole small tree (a crown of
## many small leaves, lit from above, on a trunk) for the trees far away, and with `golden` a right column of two twigs
## of golden leaves (a golden tree's: a vertex colour can only darken a green leaf, never make it gold): 1536 x 1024
## (the soccer club's, Scenery.ATLAS_SIZE), else 1024 x 1024 (the padel club's, Scenery.PADEL_ATLAS_SIZE). The green
## cells are the same in both. Transparent pixels keep a leaf's colour (green, gold in the golden cells), so the colour
## does not darken or turn at the edges in the smaller mipmaps.
static func leaves_atlas(leaves: Array, golden := true) -> Image:
	var c := Canvas.new(1536 if golden else 1024, 1024, Color(0.24, 0.33, 0.13, 0.0))
	if golden:
		c.fill(Rect2i(1024, 0, 512, 1024), GOLD_CLEAR)
	var rng := RandomNumberGenerator.new()
	rng.seed = 4407
	for cell in 3:
		_twigs(c, leaves, Vector2((cell % 2) * 512, (cell / 2) * 512), rng, GREEN, Color(1.1, 1.06, 0.72), false)
	# the whole tree for far away: a round crown of small leaves, light from the top left
	var o2 := Vector2(512, 512)
	var cc := o2 + Vector2(256, 200)
	_line(c, o2 + Vector2(256, 510), cc + Vector2(0, 60), 15.0, Color(0.3, 0.23, 0.17, 1.0))
	for b in 5:
		var ang := lerpf(-0.9, 0.9, b / 4.0)
		_line(c, cc + Vector2(0, 110), cc + Vector2(sin(ang), -cos(ang)) * 150.0, 6.0, Color(0.3, 0.23, 0.17, 1.0))
	for i in 900:
		var r := sqrt(rng.randf()) * 205.0
		var a := rng.randf() * TAU
		var p := cc + Vector2(cos(a) * r, sin(a) * r * 0.9)
		if p.y > cc.y + 150.0:
			continue
		var light := clampf(0.62 + (cc.y - p.y) / 420.0 + (cc.x - p.x) / 700.0 + rng.randf_range(-0.12, 0.12), 0.38, 1.12)
		var hue := GREEN * light
		stamp(c, leaves[rng.randi() % leaves.size()], p, rng.randf() * TAU, rng.randf_range(32.0, 48.0), hue, false,
			Rect2i(512, 512, 512, 512))
	if golden:
		# the golden twigs: each leaf's own light and dark in gold (its brightness over the leaves' mean, times gold)
		var lum := _mean_brightness(leaves)
		for cell in 2:
			_twigs(c, leaves, Vector2(1024, cell * 512), rng, GOLD / lum, GOLD_LIGHT / lum, true)
	return c.image()


## A leafy twig in the atlas cell at `o` (512 square): four to six twigs from the bottom middle, leaves along each,
## back ones first (darker, bluer), front ones last (lighter); a leaf's colour between `hue` and `light`, a few lighter.
static func _twigs(c: Canvas, leaves: Array, o: Vector2, rng: RandomNumberGenerator, hue: Color, light: Color, grey: bool) -> void:
	var clip := Rect2i(Vector2i(o), Vector2i(512, 512))
	var base := o + Vector2(256, 500)
	var twigs := rng.randi_range(4, 6)
	var tips: Array[Vector2] = []
	for t in twigs:
		var ang := lerpf(-0.78, 0.78, (t + 0.5) / twigs) + rng.randf_range(-0.12, 0.12)
		var length := rng.randf_range(250.0, 330.0)
		tips.append(base + Vector2(sin(ang), -cos(ang)) * length)
	# the twigs, thin and brown, under the leaves
	for tip in tips:
		_line(c, base, tip, 3.0, Color(0.33, 0.25, 0.17, 1.0))
	# leaves along each twig: back ones first (darker, bluer), front ones last (lighter)
	for layer in 3:
		var shade: Color = [Color(0.58, 0.64, 0.62), Color(0.82, 0.86, 0.8), Color(1.06, 1.05, 0.95)][layer]
		for tip in tips:
			var n := rng.randi_range(8, 11)
			for i in n:
				var f := rng.randf_range(0.18, 1.0)
				var p := base.lerp(tip, f)
				var twig_ang := atan2(tip.x - base.x, base.y - tip.y)
				var ang := twig_ang + rng.randf_range(-1.25, 1.25)
				var size := rng.randf_range(64.0, 100.0) * (0.75 + 0.25 * f)
				var tint := hue.lerp(light, rng.randf() * rng.randf() * 0.7)
				stamp(c, leaves[rng.randi() % leaves.size()], p, ang, size, shade * tint, false, clip, grey)


## The mean brightness (0 to 1) of the leaves' pixels (their largest cuts, where they are opaque).
static func _mean_brightness(leaves: Array) -> float:
	var sum := 0.0
	var n := 0
	for sizes: Array in leaves:
		var l: Dictionary = sizes[0]
		var d: PackedByteArray = l["d"]
		for i in range(0, d.size(), 4):
			if d[i + 3] > 200:
				sum += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255.0
				n += 1
	return maxf(sum / maxi(n, 1), 0.05)


## A hedge's leaves as a seamless tile (512): leaves packed tight over dark gaps, opaque.
static func hedge_tile(leaves: Array) -> Image:
	var c := Canvas.new(512, 512, Color(0.07, 0.11, 0.05, 1.0))
	var rng := RandomNumberGenerator.new()
	rng.seed = 2251
	for layer in 4:
		var shade := 0.45 + 0.2 * layer
		for i in 150:
			var p := Vector2(rng.randf() * 512.0, rng.randf() * 512.0)
			var hue := GREEN * shade * Color(1.0, 1.0, 1.0).lerp(Color(1.1, 1.05, 0.75), rng.randf() * 0.5)
			stamp(c, leaves[rng.randi() % leaves.size()], p, rng.randf() * TAU, rng.randf_range(56.0, 76.0), hue, true)
	for i in c.w * c.h:
		c.data[i * 4 + 3] = 255
	return c.image()


# --- surfaces -----------------------------------------------------------------------------------------------------

## A texture's grain without its colour (its brightness around `mean`), so a material can give it any paint colour:
## a CC0 metal plate's scratches and seams under the ground's greens and whites.
static func grain(src: Image, mean := 0.86, gain := 0.75) -> Image:
	var s := src.duplicate() as Image
	s.convert(Image.FORMAT_RGB8)
	var w := s.get_width()
	var h := s.get_height()
	var m := 0.0
	for y in range(0, h, 2):
		for x in range(0, w, 2):
			m += s.get_pixel(x, y).get_luminance()
	m /= (w / 2) * (h / 2)
	var out := Image.create(w, h, false, Image.FORMAT_RGB8)
	for y in h:
		for x in w:
			var v := clampf(mean + (s.get_pixel(x, y).get_luminance() - m) * gain, 0.0, 1.0)
			out.set_pixel(x, y, Color(v, v, v))
	return out


## Moulded plastic, worn a little (256, seamless): [albedo grain (grey, the paint colour multiplies it), ORM
## (roughness: smooth with duller patches and fine scratches), normal (a faint orange-peel and the scratches)].
static func plastic() -> Array[Image]:
	var n := 256
	var noise := FastNoiseLite.new()
	noise.seed = 77
	noise.frequency = 1.0 / 40.0
	noise.fractal_octaves = 3
	var fine := FastNoiseLite.new()
	fine.seed = 78
	fine.frequency = 1.0 / 3.0
	var albedo := Image.create(n, n, false, Image.FORMAT_RGB8)
	var orm := Image.create(n, n, false, Image.FORMAT_RGB8)
	var height := Image.create(n, n, false, Image.FORMAT_RGB8)
	var scratches := Image.create(n, n, false, Image.FORMAT_L8)
	var rng := RandomNumberGenerator.new()
	rng.seed = 79
	for i in 70:
		var a := Vector2(rng.randf() * n, rng.randf() * n)
		var ang := rng.randf() * TAU
		var l := rng.randf_range(10.0, 50.0)
		var steps := int(l)
		for st in steps:
			var p := a + Vector2(cos(ang), sin(ang)) * st
			scratches.set_pixel(posmod(int(p.x), n), posmod(int(p.y), n), Color(0.9, 0.9, 0.9))
	for y in n:
		for x in n:
			var t := _tile_noise(noise, x, y, n)
			var f := _tile_noise(fine, x, y, n)
			var sc := scratches.get_pixel(x, y).r
			var v := clampf(0.93 + t * 0.09 - sc * 0.08, 0.0, 1.0)   # sun-faded patches, pale scratches
			albedo.set_pixel(x, y, Color(v + sc * 0.06, v + sc * 0.06, v + sc * 0.06))
			orm.set_pixel(x, y, Color(1.0, clampf(0.36 + t * 0.12 + sc * 0.3, 0.0, 1.0), 0.0))
			var hgt := 0.5 + f * 0.05 - sc * 0.25
			height.set_pixel(x, y, Color(hgt, hgt, hgt))
	height.bump_map_to_normal_map(2.0)
	return [albedo, orm, height]


## A normal map from a picture's brightness (brighter is higher), `strength` its depth: the hedge's leaves stand out.
static func normal_map(src: Image, strength: float) -> Image:
	var img := src.duplicate() as Image
	img.convert(Image.FORMAT_RGBA8)
	var w := img.get_width()
	var h := img.get_height()
	var d := img.get_data()
	var out := PackedByteArray()
	out.resize(w * h * 4)
	for i in w * h:
		var v := int((int(d[i * 4]) * 3 + int(d[i * 4 + 1]) * 6 + int(d[i * 4 + 2])) / 10)
		out[i * 4] = v
		out[i * 4 + 1] = v
		out[i * 4 + 2] = v
		out[i * 4 + 3] = 255
	var hgt := Image.create_from_data(w, h, false, Image.FORMAT_RGBA8, out)
	hgt.bump_map_to_normal_map(strength)
	hgt.convert(Image.FORMAT_RGB8)
	return hgt


## A seamless value of `noise` at pixel (x, y) of an n x n tile (four samples blended across the edges).
static func _tile_noise(noise: FastNoiseLite, x: int, y: int, n: int) -> float:
	var u := float(x) / n
	var v := float(y) / n
	var a := noise.get_noise_2d(x, y)
	var b := noise.get_noise_2d(x - n, y)
	var c := noise.get_noise_2d(x, y - n)
	var d := noise.get_noise_2d(x - n, y - n)
	return lerpf(lerpf(a, b, u), lerpf(c, d, u), v)


## A fence's chain-link mesh (seamless, `n` pixels for 2 x 2 diamonds): round wires with a light along their top,
## anti-aliased, transparent between.
static func chainlink(n := 256) -> Image:
	var img := Image.create(n, n, false, Image.FORMAT_RGBA8)
	var r := n / 64.0 * 1.35   # wire radius in pixels (about 3 mm of a 12 cm tile)
	for y in n:
		for x in n:
			var best := 1e9
			var shade := 0.0
			for o: Vector2 in [Vector2.ZERO, Vector2(n, 0), Vector2(-n, 0), Vector2(0, n), Vector2(0, -n)]:
				var p := Vector2(x + 0.5, y + 0.5) + o
				# two families of diagonal wires, each a zigzag (the weave)
				for fam in 2:
					var u := (p.x + p.y) if fam == 0 else (p.x - p.y)
					var period := n / 2.0
					var dd := absf(fposmod(u, period) - period * 0.5)
					var dist := dd / sqrt(2.0)
					if dist < best:
						best = dist
						shade = float(fam)
			var cov := clampf(r + 0.5 - best, 0.0, 1.0)
			var hl := clampf(1.0 - best / maxf(r, 0.001), 0.0, 1.0)
			var v := 0.55 + 0.45 * hl - 0.12 * shade
			img.set_pixel(x, y, Color(v, v, v, cov))
	return img


## A goal net (seamless, `n` pixels for 2 x 2 meshes): thick white cords, knotted where they cross.
static func net(n := 256) -> Image:
	var img := Image.create(n, n, false, Image.FORMAT_RGBA8)
	var r := n / 64.0 * 1.6
	var cell := n / 2.0
	for y in n:
		for x in n:
			var dx := absf(fposmod(x + 0.5, cell) - cell * 0.5)
			var dy := absf(fposmod(y + 0.5, cell) - cell * 0.5)
			var d := minf(cell * 0.5 - dx, cell * 0.5 - dy)
			var knot := Vector2(cell * 0.5 - dx, cell * 0.5 - dy).length()
			var cov := maxf(clampf(r + 0.5 - d, 0.0, 1.0), clampf(r * 1.9 + 0.5 - knot, 0.0, 1.0))
			var v := 0.86 + 0.14 * clampf(1.0 - d / maxf(r, 0.001), 0.0, 1.0)
			img.set_pixel(x, y, Color(v, v, v, cov))
	return img


# --- the advertising boards (LED) ---------------------------------------------------------------------------------

## The boards round the pitch, one row of the atlas each: [words, letter colour, background colour, a mark at the
## left]. Made-up local businesses (no real brands) and the clubs' own words.
const BOARDS := [
	["MILLBROOK BAKERY", "ffd166", "5a2d16", "star"],
	["SPARKS ELECTRICAL", "ffffff", "1d4fb8", "bolt"],
	["ORCHARD DAIRY", "fff8e8", "2f7a32", "circle"],
	["HILLTOP PIZZA", "ffffff", "c4271f", "circle"],
	["KITE & CO BUILDERS", "ffa63d", "26292e", "star"],
	["BLUEBELL CAFE", "ffffff", "5b3aa8", "circle"],
	["RESPECT THE REF", "ffffff", "0f6b45", "bolt"],
	["NORTHGATE PRINT", "6fe3ff", "0b1622", "star"],
]
const LED_CELL := 4          ## atlas pixels per LED
const BOARD_LEDS := Vector2i(256, 30)   ## LEDs on a board's face (a 5.4 m x 0.63 m face: about 21 mm apart)

## The 5 x 7 dot font: a row of five dots, top to bottom (our own; no font file).
const FONT := {
	"A": [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
	"B": ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
	"C": [".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."],
	"D": ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
	"E": ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
	"F": ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
	"G": [".###.", "#...#", "#....", "#.###", "#...#", "#...#", ".####"],
	"H": ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
	"I": [".###.", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
	"J": ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
	"K": ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
	"L": ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
	"M": ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
	"N": ["#...#", "#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#"],
	"O": [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
	"P": ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
	"Q": [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
	"R": ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
	"S": [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
	"T": ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
	"U": ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
	"V": ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
	"W": ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "#.#.#", ".#.#."],
	"X": ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
	"Y": ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
	"Z": ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
	"0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
	"1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
	"2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
	"3": ["#####", "...#.", "..#..", "...#.", "....#", "#...#", ".###."],
	"4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
	"5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
	"6": ["..##.", ".#...", "#....", "####.", "#...#", "#...#", ".###."],
	"7": ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
	"8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
	"9": [".###.", "#...#", "#...#", ".####", "....#", "...#.", ".##.."],
	"&": [".##..", "#..#.", "#.#..", ".#...", "#.#.#", "#..#.", ".##.#"],
	"-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
	".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
	"'": ["..#..", "..#..", ".#...", ".....", ".....", ".....", "....."],
	"!": ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."],
	" ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
}


## The boards' atlas: BOARDS.size() rows of BOARD_LEDS LEDs, LED_CELL pixels each (1024 wide). An LED is a round dot
## of its colour on a black face, so up close the face shows its dots and far away it blends to the picture.
static func led_boards() -> Image:
	var rows := BOARDS.size()
	var w := 1024
	var h := rows * BOARD_LEDS.y * LED_CELL
	var img := Image.create(w, nextpo2(h), false, Image.FORMAT_RGB8)
	img.fill(Color.BLACK)
	for i in rows:
		var b: Array = BOARDS[i]
		var leds := _board_leds(String(b[0]), Color(String(b[1])), Color(String(b[2])), String(b[3]))
		_draw_leds(img, leds, Vector2i(0, i * BOARD_LEDS.y * LED_CELL))
	return img


static func nextpo2(v: int) -> int:
	var p := 1
	while p < v:
		p *= 2
	return p


## A board's LEDs (BOARD_LEDS, one colour each): the background, a thin light band top and bottom, the mark and the
## words in the 5 x 7 font, as large as fit.
static func _board_leds(words: String, ink: Color, bg: Color, mark: String) -> Image:
	var leds := Image.create(BOARD_LEDS.x, BOARD_LEDS.y, false, Image.FORMAT_RGB8)
	for y in BOARD_LEDS.y:
		var k := 1.0 - 0.18 * absf(float(y) / (BOARD_LEDS.y - 1) - 0.5) * 2.0   # a soft sheen across the face
		for x in BOARD_LEDS.x:
			leds.set_pixel(x, y, bg * k)
	for x in BOARD_LEDS.x:
		leds.set_pixel(x, 0, bg.lightened(0.35))
		leds.set_pixel(x, BOARD_LEDS.y - 1, bg.lightened(0.35))
	var mark_w := 30
	var avail := BOARD_LEDS.x - mark_w - 10
	var scale := 3
	while scale > 1 and words.length() * 6 * scale - scale > avail:
		scale -= 1
	var text_w := words.length() * 6 * scale - scale
	var text_h := 7 * scale
	var x0 := mark_w + 6 + (avail - text_w) / 2
	var y0 := (BOARD_LEDS.y - text_h) / 2
	for ci in words.length():
		var g: Array = FONT.get(words[ci], FONT[" "])
		for gy in 7:
			var row: String = g[gy]
			for gx in 5:
				if row[gx] != "#":
					continue
				for sy in scale:
					for sx in scale:
						leds.set_pixel(x0 + ci * 6 * scale + gx * scale + sx, y0 + gy * scale + sy, ink)
	# the mark: a star, a bolt or a ring, in the letters' colour
	var mc := Vector2(4 + mark_w / 2.0, BOARD_LEDS.y / 2.0)
	for y in BOARD_LEDS.y:
		for x in mark_w + 8:
			var p := Vector2(x + 0.5, y + 0.5) - mc
			var on := false
			match mark:
				"circle":
					on = absf(p.length() - 9.0) < 2.2
				"star":
					on = p.length() < _star_r(atan2(p.y, p.x), 4.6, 11.5)
				"bolt":
					on = absf(p.x + p.y * 0.45) < 2.6 and absf(p.y) < 11.0 or (absf(p.y) < 2.0 and absf(p.x) < 6.0)
			if on:
				leds.set_pixel(x, y, ink)
	return leds


## Draws LEDs as round dots, LED_CELL pixels apart, at `at` (pixels).
static func _draw_leds(img: Image, leds: Image, at: Vector2i) -> void:
	var dot := _dot_profile()
	for y in leds.get_height():
		for x in leds.get_width():
			var c := leds.get_pixel(x, y)
			for sy in LED_CELL:
				for sx in LED_CELL:
					var px := at.x + x * LED_CELL + sx
					var py := at.y + y * LED_CELL + sy
					if px < img.get_width() and py < img.get_height():
						img.set_pixel(px, py, c * dot[sy * LED_CELL + sx])


## How bright each pixel of an LED cell is: a round dot, darker at its rim, black between dots.
static func _dot_profile() -> PackedFloat32Array:
	var out := PackedFloat32Array()
	for sy in LED_CELL:
		for sx in LED_CELL:
			var p := Vector2(sx + 0.5, sy + 0.5) - Vector2(LED_CELL, LED_CELL) * 0.5
			out.append(clampf(1.25 - p.length() / (LED_CELL * 0.5), 0.12, 1.0))
	return out


## The scoreboard's face behind its words (256, seamless, 32 LEDs across): dim unlit LEDs on black, so the face reads
## as a screen; the words light their own dots (the dot mask in front of them).
static func led_face() -> Image:
	var n := 256
	var img := Image.create(n, n, false, Image.FORMAT_RGB8)
	var cell := n / 32
	for y in n:
		for x in n:
			var p := Vector2(fposmod(x + 0.5, cell), fposmod(y + 0.5, cell)) - Vector2(cell, cell) * 0.5
			var v := 0.035 + 0.07 * clampf(1.0 - p.length() / (cell * 0.42), 0.0, 1.0)
			img.set_pixel(x, y, Color(v, v * 1.05, v * 1.1))
	return img


## The dots the scoreboard's words show through (256, seamless, 32 dots across): black between round holes.
static func led_mask() -> Image:
	var n := 256
	var img := Image.create(n, n, false, Image.FORMAT_RGBA8)
	var cell := n / 32
	for y in n:
		for x in n:
			var p := Vector2(fposmod(x + 0.5, cell), fposmod(y + 0.5, cell)) - Vector2(cell, cell) * 0.5
			var hole := clampf((p.length() - cell * 0.38) / (cell * 0.1), 0.0, 1.0)
			img.set_pixel(x, y, Color(0.01, 0.012, 0.015, hole * 0.85))
	return img


# --- the club -----------------------------------------------------------------------------------------------------

## The club's crest (512, transparent round it): a shield in the club's green with a white chevron, a ball and a star.
static func crest() -> Image:
	var n := 512
	var img := Image.create(n, n, false, Image.FORMAT_RGBA8)
	var green := Color(0.06, 0.36, 0.2)
	var gold := Color(0.98, 0.78, 0.25)
	for y in n:
		for x in n:
			var acc := Color(0, 0, 0, 0)
			for sy in 2:
				for sx in 2:
					var u := (x + 0.25 + 0.5 * sx) / n * 2.0 - 1.0
					var v := (y + 0.25 + 0.5 * sy) / n * 2.0 - 1.0
					acc += _crest_at(u, v, green, gold)
			acc *= 0.25
			if acc.a > 0.0:
				acc = Color(acc.r / acc.a, acc.g / acc.a, acc.b / acc.a, acc.a)
			else:
				acc = Color(green.r, green.g, green.b, 0.0)
			img.set_pixel(x, y, acc)
	return img


## The crest at (u, v) in -1..1 (premultiplied colour).
static func _crest_at(u: float, v: float, green: Color, gold: Color) -> Color:
	# the shield: a flat top, straight sides, a curved point at the bottom
	var half := 0.78 if v < 0.15 else 0.78 * sqrt(maxf(0.0, 1.0 - pow((v - 0.15) / 0.8, 2.0)))
	var inside := v > -0.82 and v < 0.95 and absf(u) < half
	if not inside:
		return Color(0, 0, 0, 0)
	var rim := absf(u) > half - 0.07 or v < -0.75 or (v > 0.15 and absf(u) > half - 0.09)
	var c := gold if rim else green
	# a white chevron across the middle
	var chev := v - (-0.05 + absf(u) * 0.55)
	if not rim and chev > 0.0 and chev < 0.16:
		c = Color(0.97, 0.97, 0.95)
	# a ball in the top half
	var b := Vector2(u, v + 0.42)
	if not rim and b.length() < 0.24:
		c = Color(0.97, 0.97, 0.95)
		var patch := b.length() < 0.075
		for i in 5:
			var an := -PI / 2.0 + TAU * i / 5.0
			if b.distance_to(Vector2(cos(an), sin(an)) * 0.215) < 0.075:
				patch = true
		if patch:
			c = Color(0.08, 0.1, 0.1)
		elif b.length() > 0.225:
			c = Color(0.2, 0.22, 0.22)
	# a star in the bottom half
	var s := Vector2(u, v - 0.45)
	if not rim and s.length() < _star_r(atan2(s.y, s.x), 0.09, 0.22):
		c = gold
	return Color(c.r, c.g, c.b, 1.0)


## A lit room seen through a window (256 x 256): a warm wall, a lamp's pool, a shelf with trophies, a framed shirt.
## Its brightness is the evening's glow (the glass's emission); by day the glass is dark and shows little of it.
static func room() -> Image:
	var n := 256
	var img := Image.create(n, n, false, Image.FORMAT_RGB8)
	var rng := RandomNumberGenerator.new()
	rng.seed = 512
	for y in n:
		for x in n:
			var p := Vector2(x, y) / n
			var lamp := clampf(1.0 - Vector2(p.x - 0.5, (p.y - 0.12) * 1.6).length() * 1.1, 0.0, 1.0)
			var wall := Color(0.62, 0.42, 0.24).lerp(Color(1.0, 0.82, 0.56), lamp)
			if p.y > 0.78:
				wall = Color(0.32, 0.2, 0.12).lerp(Color(0.5, 0.33, 0.2), lamp)   # the floor
			img.set_pixel(x, y, wall)
	# the shelf and its trophies (left), a framed shirt (right), a lamp shade
	_rect(img, Rect2i(18, 120, 100, 8), Color(0.35, 0.22, 0.12))
	for i in 4:
		var tx := 28 + i * 24
		_rect(img, Rect2i(tx, 96, 12, 24), Color(0.95, 0.75, 0.3) if i % 2 == 0 else Color(0.82, 0.82, 0.86))
		_rect(img, Rect2i(tx - 3, 116, 18, 4), Color(0.25, 0.16, 0.1))
	_rect(img, Rect2i(150, 70, 74, 84), Color(0.2, 0.14, 0.1))
	_rect(img, Rect2i(156, 76, 62, 72), Color(0.95, 0.92, 0.85))
	_rect(img, Rect2i(170, 86, 34, 52), Color(0.1, 0.45, 0.25))
	_rect(img, Rect2i(162, 86, 50, 14), Color(0.1, 0.45, 0.25))
	_rect(img, Rect2i(112, 10, 32, 16), Color(1.0, 0.95, 0.8))
	return img


## A five-pointed star's edge at angle `an` (one point straight up): between r_in and r_out.
static func _star_r(an: float, r_in: float, r_out: float) -> float:
	var k := absf(fposmod((an + PI / 2.0) * 5.0 / TAU, 1.0) - 0.5) * 2.0
	return lerpf(r_in, r_out, k * k)


static func _rect(img: Image, r: Rect2i, c: Color) -> void:
	img.fill_rect(r.intersection(Rect2i(0, 0, img.get_width(), img.get_height())), c)


## A thick anti-aliased line (a twig, a branch) drawn "over" on a canvas.
static func _line(c: Canvas, a: Vector2, b: Vector2, width: float, col: Color) -> void:
	var lo := Vector2i(int(minf(a.x, b.x) - width) - 1, int(minf(a.y, b.y) - width) - 1)
	var hi := Vector2i(int(maxf(a.x, b.x) + width) + 1, int(maxf(a.y, b.y) + width) + 1)
	var ab := b - a
	var l2 := maxf(ab.length_squared(), 0.0001)
	for y in range(maxi(lo.y, 0), mini(hi.y, c.h)):
		for x in range(maxi(lo.x, 0), mini(hi.x, c.w)):
			var p := Vector2(x + 0.5, y + 0.5)
			var t := clampf((p - a).dot(ab) / l2, 0.0, 1.0)
			var w := lerpf(width, width * 0.45, t)
			var d := p.distance_to(a + ab * t)
			var cov := clampf(w * 0.5 + 0.5 - d, 0.0, 1.0)
			if cov <= 0.0:
				continue
			var di := (y * c.w + x) * 4
			var ba := c.data[di + 3] / 255.0
			var oa := cov + ba * (1.0 - cov)
			var m := cov / maxf(oa, 0.0001)
			c.data[di] = int(lerpf(c.data[di], col.r8, m))
			c.data[di + 1] = int(lerpf(c.data[di + 1], col.g8, m))
			c.data[di + 2] = int(lerpf(c.data[di + 2], col.b8, m))
			c.data[di + 3] = int(oa * 255.0)
