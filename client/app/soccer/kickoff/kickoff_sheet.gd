# SPDX-License-Identifier: Apache-2.0
extends KickoffInk
## Rasterize the most common HUD shapes once. Rebuilding hundreds of antialiased lines and
## circles on each frame dominated the 3D pitch on phone GL. The same small sheet works at
## any screen size or orientation. Godot keeps it on the GPU, with no image read-back.

const DENSITY := 2
const AREA := Vector2i(724, 396)
var _regions := {}
var _texture: Texture2D


func attach(parent: Node) -> void:
	var vp := SubViewport.new()
	vp.name = "MatchIcons"
	vp.size = AREA * DENSITY
	vp.disable_3d = true
	vp.transparent_bg = true
	vp.gui_disable_input = true
	vp.render_target_update_mode = SubViewport.UPDATE_ONCE
	parent.add_child(vp)
	vp.add_child(self)
	_texture = vp.get_texture()


func _ready() -> void:
	setup_ink()
	size = Vector2(AREA)
	scale = Vector2.ONE * DENSITY
	w = size.x
	h = size.y


func _cell(id: String, p: Vector2, wide: float, high := 0.0) -> Vector2:
	_regions[id] = centered(p, wide, high if high > 0.0 else wide)
	return p


func stamp(canvas: CanvasItem, id: String, at: Vector2, factor := Vector2.ONE, alpha := 1.0) -> void:
	# _draw registers each cell before a match starts. The headless test driver can skip drawing.
	if not _regions.has(id):
		return
	var area: Rect2 = _regions[id]
	var rect := Rect2(Vector2.ZERO, area.size * factor)
	rect.position = at - rect.size * 0.5
	canvas.draw_texture_rect_region(_texture, rect, Rect2(area.position * DENSITY, area.size * DENSITY), Color(Color.WHITE, alpha))


func _draw() -> void:
	var stick := _cell("base", Vector2(72, 72), 140)
	var r := 62.0
	disc(stick, r+4, Color("08132e66"))
	disc(stick, r, Color("132c4e90"))
	stroke(stick, r, Color("edffffac"), 2.0)
	for i in 4:
		var d := Vector2.UP.rotated(i * PI * .5)
		chevron(stick + d * (r - 12), d, 4.7, Color(WHITE,0.72), 2.5)
	var knob := _cell("knob", Vector2(166, 205), 66)
	disc(knob + Vector2(0,4), 26, NAVY)
	disc(knob, 27, WHITE)
	disc(knob, 23, Color("8af6df"))
	stroke(knob, 18, Color("dffffa"), 1.4)
	_button(_cell("Pass", Vector2(198, 72), 106), 43, 0, "Pass")
	_button(_cell("Shoot", Vector2(311, 72), 122), 52, 1, "Shoot")
	_button(_cell("Call", Vector2(424, 72), 106), 43, 0, "Call")
	_button(_cell("Dash", Vector2(531, 72), 106), 43, 0, "Dash")
	var here := _cell("callout", Vector2(660, 205), 84, 32)
	box(centered(here, 76, 21), SUN, 7)
	label("Here!", here, 15, NAVY, heavy)
	_button(_cell("Run", Vector2(662, 72), 122), 52, 1, "Dash")
	_button(_cell("Tackle", Vector2(68, 206), 122), 52, 1, "Tackle")
	icon("pause", _cell("pause", Vector2(238, 205), 60), 48)
	icon("sound", _cell("mute", Vector2(300, 205), 60), 48, false)
	icon("sound", _cell("sound", Vector2(362, 205), 60), 48, true)
	badge(_cell("blue", Vector2(419, 205), 46), 0, 20)
	badge(_cell("red", Vector2(468, 205), 46), 1, 20)
	var at := _cell("ball", Vector2(522, 205), 44)
	stroke(at, 14.0, Color("152642cb"), 2.4)
	stroke(at, 16.6, Color("fff7a4da"), 2.3)
	at = _cell("aim", Vector2(571, 205), 48)
	chevron(at, Vector2.RIGHT, 10.0, NAVY, 6.8)
	chevron(at, Vector2.RIGHT, 10.0, SUN, 3.7)
	var p := _cell("score", Vector2(170, 300), 336, 74)
	var span := 323.0
	var high := 58.0
	var rect := centered(p, span, high)
	box(Rect2(rect.position + Vector2(0, 4), rect.size), SHADOW, high * .45)
	box(rect, Color("587397"), high * .45)
	box(rect.grow(-1.5), NAVY, high * .45 - 1.5)
	var width := minf(107.0, span * .355)
	box(centered(p, width, high - 8), DEEP, 14)
	for i in 2:
		var q := _cell("above" if i == 0 else "below", Vector2(382 + i * 78, 300), 74, 54)
		var mine := centered(q, 60, 25)
		var s := 1.0 if i == 0 else -1.0
		var corner := q + Vector2(0, 10 * s)
		draw_colored_polygon(PackedVector2Array([corner - Vector2(9,0), q + Vector2(0, 21*s), corner + Vector2(9,0)]), MINT)
		box(mine.grow(1.8), NAVY, 8)
		box(mine, MINT, 7)
		label("YOU", q, 16, NAVY, heavy)
	at = _cell("receiver", Vector2(546, 298), 78)
	for i in 2:
		var loc := _cell("name_blue" if i == 0 else "name_red", Vector2(51 + 90 * i, 368), 84, 32)
		box(centered(loc, 76, 21), GLASS, 7)
		disc(loc - Vector2(30, 0), 3.5, BLUE if i == 0 else RED)
	for i in 2:
		var hint := _cell("up" if i == 0 else "right", Vector2(289 + 204 * i, 368), 198, 44)
		box(centered(hint, 185, 34), GLASS, 17)
		label("Score up here" if i == 0 else "Score this way", hint - Vector2(11, 0), 17, WHITE, bold)
		chevron(hint + Vector2(67,0), Vector2.UP if i == 0 else Vector2.RIGHT, 6.5, SUN, 3.0)
	for i in 4:
		draw_arc(at, 30.0, 0.22 + i * PI * .5, 1.34 + i * PI * .5, 15, Color(MINT,0.93), 4.3, true)


func _button(at: Vector2, r: float, i: int, words: String) -> void:
	var color := MINT if i == 0 else SUN
	var edge := Color("158085") if i == 0 else Color("de7121")
	var p := at
	disc(at + Vector2(0, 3), r + 4, NAVY)
	disc(at + Vector2(0, 4), r, edge)
	disc(p, r - 1.0, color)
	draw_arc(p, r - 5, PI * 1.13, PI * 1.89, 29, Color(WHITE,0.60), 2.3, true)
	var emblem := p - Vector2(0, 12)
	match words:
		"Shoot": soccer_ball(emblem, 14.5, NAVY, WHITE)
		"Tackle": bolt(emblem, 16, NAVY)
		"Call":
			disc(emblem, 4.0, NAVY)
			for j: float in [7.0, 12.0]:
				for side: float in [0.0, PI]:
					draw_arc(emblem, j, side - .79, side + .79, 10, NAVY, 2.5, true)
		_:
			chevron(emblem - Vector2(5,0), Vector2.RIGHT, 8, NAVY, 4.0)
			chevron(emblem + Vector2(5,0), Vector2.RIGHT, 8, NAVY, 4.0)
	label(words, p + Vector2(0, r * .32), 19 if i == 0 else 21, NAVY, heavy)
