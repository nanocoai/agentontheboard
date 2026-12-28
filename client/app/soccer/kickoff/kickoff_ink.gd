# SPDX-License-Identifier: Apache-2.0
class_name KickoffInk
extends Control
## Canvas art for the scoreboard, controls and play cards. No emoji fonts or remote graphics.
## Each shape and its hit area share one set of coordinates, including after a phone turns.

const NAVY := Color("0d1934")
const DEEP := Color("08122b")
const PALE := Color("d7e5fb")
const DIM := Color("adbfdf")
const WHITE := Color("fbffff")
const MINT := Color("5bffce")
const SUN := Color("ffdb48")
const BLUE := Color("2188ff")
const RED := Color("ff4565")
const GLASS := Color("0b1730eb")
const BORDER := Color("6881ab")
const SHADOW := Color("03082677")

var pad := KickoffPad.new()
var heavy: Font
var bold: Font
var medium: Font
var w := 0.0
var h := 0.0
var cx := 0.0
var cy := 0.0
var u := 1.0
var tall := false
var small := false
var touch := false
var inset := Rect2()
var _styles := {}
var _fade: GradientTexture2D


func setup_ink() -> void:
	heavy = Ui.font(930, true)
	bold = Ui.font(800, true)
	medium = Ui.font(640, true)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	var g := Gradient.new()
	g.colors = PackedColorArray([Color("05102afe"), Color("05102ab3"), Color("05102a44"), Color("05102a00")])
	g.offsets = PackedFloat32Array([0.0, 0.27, 0.6, 1.0])
	_fade = GradientTexture2D.new()
	_fade.gradient = g
	_fade.width = 2
	_fade.height = 128
	_fade.fill_from = Vector2.ZERO
	_fade.fill_to = Vector2.DOWN


func fit(view: Vector2, mobile: bool, edges: Vector4) -> void:
	tall = view.y > view.x * 1.11
	touch = mobile or tall
	if tall:
		u = minf(view.x / 400.0, view.y / 697.0)
	elif mobile or view.y < 540:
		u = minf(view.x / 806.0, view.y / 420.0)
	else:
		u = minf(view.x / 1240.0, view.y / 735.0)
	u = clampf(u, 0.54, 2.4)
	scale = Vector2.ONE * u
	size = view / u
	w = size.x
	h = size.y
	inset = Rect2(Vector2(edges.x, edges.y) / u, size - Vector2(edges.x + edges.z, edges.y + edges.w) / u)
	cx = inset.get_center().x
	cy = inset.get_center().y
	small = inset.size.y < 564.0 and not tall
	queue_redraw()


func box(r: Rect2, ink: Color, radius: float) -> void:
	var key := Vector2i(ink.to_rgba32(), roundi(radius))
	if not _styles.has(key):
		var style := StyleBoxFlat.new()
		style.bg_color = ink
		style.set_corner_radius_all(roundi(radius))
		style.corner_detail = 10
		_styles[key] = style
	draw_style_box(_styles[key], r)


func centered(at: Vector2, width: float, height: float) -> Rect2:
	return Rect2(at - Vector2(width, height) * 0.5, Vector2(width, height))


func shade(top: float, bottom: float) -> void:
	if top > 0.0:
		draw_texture_rect(_fade, Rect2(0, 0, w, top), false)
	if bottom > 0.0:
		draw_texture_rect(_fade, Rect2(0, h - bottom, w, -bottom), false)


func label(words: String, center: Vector2, pt: float, ink := WHITE, face: Font = null, max_w := 0.0, outline := 0) -> void:
	var font: Font = face if face != null else bold
	var points := roundi(pt)
	if max_w > 0:
		var width := font.get_string_size(words, HORIZONTAL_ALIGNMENT_LEFT, -1, points).x
		points = mini(points, floori(points * max_w / maxf(1.0, width)))
	var baseline := center.y + (font.get_ascent(points) - font.get_descent(points)) * 0.5
	var line := maxf(w, 1300.0)
	var pos := Vector2(center.x - 0.5 * line, baseline).round()
	if outline > 0:
		draw_string_outline(font, pos, words, HORIZONTAL_ALIGNMENT_CENTER, line, points, outline, DEEP)
	draw_string(font, pos, words, HORIZONTAL_ALIGNMENT_CENTER, line, points, ink)


func disc(at: Vector2, radius: float, ink: Color) -> void:
	draw_circle(at, radius, ink, true, -1.0, true)


func stroke(at: Vector2, r: float, color: Color, thickness := 2.0) -> void:
	draw_arc(at, r, 0.0, TAU, 56, color, thickness, true)


func segment(a: Vector2, b: Vector2, ink: Color, width: float) -> void:
	draw_line(a, b, ink, width, true)
	disc(a, width * .5, ink)
	disc(b, width * .5, ink)


func star(p: Vector2, radius: float, ink: Color, rotation_radians := 0.0, count := 5) -> void:
	var shape := PackedVector2Array()
	for i in count * 2:
		var length := radius * (1.0 if i % 2 == 0 else (0.50 if count == 5 else 0.34))
		shape.append(p + Vector2.UP.rotated(rotation_radians + i * PI / count) * length)
	draw_colored_polygon(shape, ink)


func bolt(p: Vector2, r: float, ink: Color) -> void:
	var shape := PackedVector2Array()
	for xy: Vector2 in [Vector2(0.01,-1), Vector2(0.75,-1), Vector2(0.14,-0.16), Vector2(0.76,-0.16),
			Vector2(-0.53,1.08), Vector2(-0.13,0.12), Vector2(-0.78,0.12)]:
		shape.append(p + xy * r)
	draw_colored_polygon(shape, ink)


func badge(p: Vector2, side: int, r: float) -> void:
	var home := side == 0
	disc(p, r, BLUE if home else RED)
	disc(p + Vector2(0, -r * .085), r * .88, Color("43b1ff") if home else Color("ff6378"))
	if home:
		bolt(p, r * .73, WHITE)
	else:
		star(p, r * .81, WHITE, 0.14)


func chevron(at: Vector2, direction: Vector2, radius: float, ink: Color, thickness: float) -> void:
	var out := direction * radius
	var tip := at + out * 0.53
	var base := at - out * 0.43
	segment(base - out.orthogonal(), tip, ink, thickness)
	segment(base + out.orthogonal(), tip, ink, thickness)


func soccer_ball(p: Vector2, r: float, black: Color, white: Color) -> void:
	disc(p, r, white)
	var shape := PackedVector2Array()
	for i in 5:
		var d := Vector2.UP.rotated(TAU * i / 5.0 + 0.18)
		shape.append(p + d * r * 0.445)
		draw_arc(p, r * 0.834, d.angle() - 0.23, d.angle() + 0.23, 8, black, maxf(1.0, r * 0.26), true)
	draw_colored_polygon(shape, black)
	stroke(p, r, black, maxf(1.0, r * 0.105))


func sound_icon(p: Vector2, on: bool, ink: Color) -> void:
	var v := PackedVector2Array()
	for q: Vector2 in [Vector2(-13,-4),Vector2(-8,-4),Vector2(-1,-10),Vector2(-1,10),Vector2(-8,4),Vector2(-13,4)]:
		v.append(p + q)
	draw_colored_polygon(v, ink)
	if on:
		for i: float in [7.0, 12.0]:
			draw_arc(p, i, -0.83, 0.83, 12, ink, 2.7, true)
	else:
		segment(p + Vector2(4, -4), p + Vector2(12, 4), ink, 2.5)
		segment(p + Vector2(4, 4), p + Vector2(12, -4), ink, 2.5)


func _available(id: String, r: Rect2) -> float:
	pad.areas[id] = r
	if pad.focus == id:
		box(r.grow(5.0), SUN, r.size.y * 0.5 + 6.0)
	return 3.0 if pad.pressed == id else (-1.6 if pad.hover == id else 0.0)


func pill(id: String, p: Vector2, wide: float, high: float, words: String, ink := GLASS, arrow := false) -> void:
	var r := centered(p, wide, high)
	var dy := _available(id, r)
	var bright := ink in [MINT, SUN, WHITE]
	var radius := high * 0.46
	var edge := Color("158a87") if ink == MINT else (Color("dc851c") if ink == SUN else DEEP)
	box(Rect2(r.position + Vector2(0, 4), r.size), edge, radius)
	r.position.y += dy
	box(r, ink if bright else BORDER, radius)
	if not bright:
		box(r.grow(-1.35), ink, radius - 1.4)
	else:
		box(Rect2(r.position + Vector2(high * 0.41, 2.0), Vector2(wide - high * 0.82, 2.0)), Color(WHITE, 0.55), 1.0)
	var at := p + Vector2(0, dy - 1.0)
	var label_size := minf(26.0, high * (0.43 if bright else 0.377))
	if arrow:
		var a := at + Vector2(-wide * 0.345, 0.0)
		var d := high * 0.145
		draw_colored_polygon(PackedVector2Array([a + Vector2(-d*.62,-d), a + Vector2(d,0), a + Vector2(-d*.62,d)]), NAVY)
		at.x += d * 1.22
	label(words, at, label_size, NAVY if bright else WHITE, heavy if bright else bold, wide - (high * 1.1 if arrow else 22.0))


func icon(id: String, center: Vector2, d: float, sound_on := Sfx.on) -> void:
	var box_rect := centered(center, d, d)
	var dy := _available(id, box_rect)
	var p := center + Vector2(0.0, dy)
	disc(center + Vector2(0, 3.4), d * 0.49, SHADOW)
	disc(p, d * 0.49, Color("546b94"))
	disc(p, d * 0.49 - 1.3, NAVY)
	match id:
		"sound": sound_icon(p, sound_on, WHITE)
		"back": chevron(p - Vector2(1.0, 0.0), Vector2.LEFT, 8.4, WHITE, 3.5)
		"pause":
			for s: float in [-1.0, 1.0]:
				box(centered(p + Vector2(4.5*s, 0), 5, 18), WHITE, 2)
		"help": label("?", p, 25, WHITE, heavy)
