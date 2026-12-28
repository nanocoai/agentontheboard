# SPDX-License-Identifier: Apache-2.0
extends RefCounted
## Eight small ribbon panels on a single square atlas. Drawn with filled
## rectangles so the lettering needs neither a font nor a live SubViewport.

const INK := Color("10234a")
const SKY := Color("1778ea")
const RED := Color("e54856")
const SUN := Color("ffce46")
const MILK := Color("fffceb")
const LETTERS := {
	"K": [17, 18, 20, 24, 20, 18, 17], "I": [31, 4, 4, 4, 4, 4, 31],
	"C": [14, 17, 16, 16, 16, 17, 14], "O": [14, 17, 17, 17, 17, 17, 14],
	"F": [31, 16, 16, 30, 16, 16, 16], "S": [15, 16, 16, 14, 1, 1, 30],
	"U": [17, 17, 17, 17, 17, 17, 14], "M": [17, 27, 21, 21, 17, 17, 17],
	"T": [31, 4, 4, 4, 4, 4, 4], "G": [14, 17, 16, 23, 17, 17, 14],
	"!": [4, 4, 4, 4, 4, 0, 4]
}

var _art := Image.create_empty(256, 256, false, Image.FORMAT_RGB8)


static func uv(i: int) -> Rect2:
	return Rect2(0, (i * 32 + 1.0) / 256, 1, 30.0 / 256)


func make(summit: bool) -> StandardMaterial3D:
	var accent := Color("62eefa") if summit else Color("84efc9")
	var dark := Color("211551") if summit else INK
	var mid := Color("794ae7") if summit else Color("00ac8a")
	_art.fill(dark)
	_band(1, SKY)
	_band(2, RED)
	_band(3, mid)
	_band(5, dark.lerp(mid, .39))
	_band(6, dark.lerp(SKY, .48))
	_band(7, dark.lerp(RED, .48))
	_word(0, "SUMMIT" if summit else "KICKOFF", MILK, 4)
	_word(1, "GO!", MILK, 6)
	_word(2, "GO!", MILK, 6)
	for i in 3:
		for j in (2 if i == 0 else 3):
			_arrow(i, 9 + j * 13, 1, SUN if i else accent)
			_arrow(i, 239 - j * 13, -1, SUN if i else accent)
	for i in 8:
		_arrow(3, 10 + i * 32, 1, accent)
		_arrow(5, 10 + i * 32, -1, accent)
	# Connected ridgeline at Summit. The club has a row of starbursts.
	for j in 6:
		for i in 32:
			var width := roundi((31 - i) * .8)
			if summit:
				_art.fill_rect(Rect2i(j * 44 - width, 159 - i, width * 2 + 1, 1), mid if i < 21 else accent)
			else:
				var spread := maxi(1, 10 - absi(i - 16) * 2)
				_art.fill_rect(Rect2i(j * 44 - spread, 128 + i, 2 * spread + 1, 1), SUN)
	for i in [6, 7]:
		for j in range(8, 226, 64):
			_robot(i, j + 8, accent if i == 6 else SUN)
	_art.generate_mipmaps()
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.albedo_color = Color(.91, .93, .97) if summit else Color(.91, .92, .92)
	m.albedo_texture = ImageTexture.create_from_image(_art)
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	return m


func _band(row: int, ink: Color) -> void:
	_art.fill_rect(Rect2i(0, row * 32, 256, 32), ink)


func _word(row: int, word: String, ink: Color, width: int) -> void:
	var start := 128 - ((word.length() * 6 - 1) * width >> 1)
	for k in word.length():
		var glyph: Array = LETTERS[word[k]]
		for y in 7:
			for x in 5:
				if int(glyph[y]) & (16 >> x):
					_art.fill_rect(Rect2i(start + (k * 6 + x) * width, row * 32 + 5 + y * 3, width + 1, 4), ink)


func _arrow(row: int, offset: int, side: int, ink: Color) -> void:
	for y in range(3, 29):
		var x := offset + side * (13 - absi(y - 16))
		_art.fill_rect(Rect2i(x, row * 32 + y, 6, 1), ink)


func _robot(row: int, x: int, ink: Color) -> void:
	var y := 32 * row
	_art.fill_rect(Rect2i(x + 13, y + 3, 5, 6), ink)
	_art.fill_rect(Rect2i(x, y + 11, 31, 13), ink)
	_art.fill_rect(Rect2i(x + 3, y + 8, 25, 19), ink)
	_art.fill_rect(Rect2i(x + 7, y + 13, 5, 8), INK)
	_art.fill_rect(Rect2i(x + 19, y + 13, 5, 8), INK)
