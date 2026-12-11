extends RefCounted
## Where the sun is in a sky file (an equirectangular HDRI): [u, v], across from the picture's left edge and down from
## its top, 0 to 1. The world layouts' builders (build_stadium.gd, build_padel_club.gd) write it as the layout's
## environment.hdri.sun, and a sport world turns its sky so this sun stands where its sun light comes from (WorldSky).
## The sun is the picture's brightest spot: the middle of the pixels near the brightest one that are at least a quarter
## as bright (weighted by brightness), so a bright cloud edge next to it does not pull it far.


## [u, v] of the sun in the sky file at `path` (res://), rounded to 0.001; [] when the file does not load.
static func find(path: String) -> Array:
	var img := Image.load_from_file(ProjectSettings.globalize_path(path)) if FileAccess.file_exists(path) else null
	if img == null or img.is_empty():
		printerr("sky_sun: no sky file %s" % path)
		return []
	img.convert(Image.FORMAT_RGBF)
	var w := img.get_width()
	var h := img.get_height()
	var best := -1.0
	var bx := 0
	var by := 0
	for y in h:
		for x in w:
			var l := _lum(img.get_pixel(x, y))
			if l > best:
				best = l
				bx = x
				by = y
	var sx := 0.0
	var sy := 0.0
	var sw := 0.0
	for y in range(maxi(0, by - h / 16), mini(h, by + h / 16 + 1)):
		for dx in range(-w / 16, w / 16 + 1):
			var l := _lum(img.get_pixel(posmod(bx + dx, w), y))
			if l >= best * 0.25:
				sw += l
				sx += l * float(bx + dx)
				sy += l * float(y)
	var u := fposmod((sx / sw + 0.5) / float(w), 1.0)
	var v := (sy / sw + 0.5) / float(h)
	return [snappedf(u, 0.001), snappedf(v, 0.001)]


static func _lum(c: Color) -> float:
	return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
