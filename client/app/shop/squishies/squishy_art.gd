# SPDX-License-Identifier: Apache-2.0
class_name SquishyArt
extends RefCounted
## The bag, confetti and little shelf icons are flat, even on a device with a 3D toy.
const INK := Color("#433053")
const PLUM := Color("#733bc0")
const LILAC := Color("#eee6fa")
const WHITE := Color("#fffcff")
const COLOURS := [Color("#e54e82"), Color("#feac48"), Color("#58c1a0"), Color("#9576ed")]
const FACE := Color("#663f89")
const WRAPPER := Rect2(757, 0, 671, 724)


static func atlas(sheet: Texture2D, region: Rect2) -> AtlasTexture:
	var view := AtlasTexture.new()
	view.atlas = sheet
	view.region = region
	view.filter_clip = true
	return view


static func star(c: CanvasItem, at: Vector2, r: float, tint: Color, angle := 0.0, rays := 4) -> void:
	var points := PackedVector2Array()
	for i in rays * 2:
		var rad := r if i % 2 == 0 else r * (0.48 if rays == 5 else 0.38)
		points.append(at + Vector2.UP.rotated(angle + i * PI / rays) * rad)
	c.draw_colored_polygon(points, tint)
	c.draw_polyline(points + PackedVector2Array([points[0]]), tint, 1.0, true)


static func jelly(c: CanvasItem, at: Vector2, r: float, fill: Color, smiling: bool) -> void:
	c.draw_circle(at - Vector2(0.59, 0.5) * r, 0.32 * r, fill, true, -1, true)
	c.draw_circle(at + Vector2(0.59, -0.5) * r, 0.32 * r, fill, true, -1, true)
	c.draw_set_transform(at, 0, Vector2(1, 0.83))
	c.draw_circle(Vector2(0, 0.03 * r), r, fill, true, -1, true)
	c.draw_set_transform(Vector2.ZERO)
	if not smiling:
		return
	for side in [-1, 1]:
		c.draw_circle(at + Vector2(0.37 * side, -0.03) * r, r * 0.11, INK, true, -1, true)
		c.draw_circle(at + Vector2(0.56 * side, 0.22) * r, r * 0.115, Color("#fa7296"), true, -1, true)
	c.draw_arc(at + Vector2(0, 0.07 * r), r * 0.16, 0.2, PI - 0.2, 14, INK, maxf(1.6, r * 0.09), true)
	star(c, at + Vector2(0.74, -0.72) * r, r * 0.34, Color("#ffb332"), 0.2, 5)


class Slot extends Button:
	var picture: Texture2D
	var selected := false
	var index := -1

	func _ready() -> void:
		flat = true
		draw.connect(_paint)
		for key in ["normal", "hover", "pressed", "focus", "disabled"]:
			add_theme_stylebox_override(key, StyleBoxEmpty.new())
		texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS

	func _paint() -> void:
		var r := minf(size.x, size.y) * 0.5
		var mid := size * 0.5
		var highlight := selected or has_focus() or (is_hovered() and not disabled)
		var bg: Color = Color("#f4effa") if disabled else COLOURS[index % 4].lightened(0.82)
		var bounds := Rect2(Vector2.ZERO, size)
		var curve := clampi(roundi(r * 0.43), 10, 25)
		if highlight:
			bg = Color("#efe0ff")
		draw_style_box(Ui.box(bg, curve, PLUM if highlight else Color("#ece6f5"), 3 if highlight else 1), bounds)
		if picture == null:
			SquishyArt.jelly(self, mid, r * 0.56, Color("#e4dbf1"), false)
			var f := Ui.font(840, true)
			var px := clampi(roundi(r * 0.53), 12, 26)
			draw_string(f, Vector2(0, mid.y + px * 0.36), "?", HORIZONTAL_ALIGNMENT_CENTER, size.x, px, Color("#a38bbf"))
		else:
			var side := floorf(2.02 * r) if highlight else floorf(1.92 * r)
			draw_texture_rect(picture, Rect2(mid - Vector2.ONE * side * 0.5, Vector2.ONE * side), false)
			if selected:
				var p := Vector2(size.x - 0.31 * r, 0.31 * r)
				draw_circle(p, r * 0.22, PLUM, true, -1, true)
				SquishyArt.star(self, p, r * 0.115, Color.WHITE, 0.2, 5)


class Party extends Control:
	var amount := 0.0:
		set(value):
			amount = value
			queue_redraw()

	func _draw() -> void:
		if amount <= 0.0 or amount >= 1.0:
			return
		var r := minf(size.x, size.y) * 0.5
		for i in 27:
			var t := clampf(amount * (1.05 + (i % 5) * 0.04), 0, 1)
			var d := Vector2.UP.rotated(i * TAU / 27.0)
			var p := size * 0.5 + (d * (0.25 + 0.85 * (1.0 - pow(1.0 - t, 3))) + Vector2.DOWN * (t * t * 0.9 - 0.47 * t)) * r
			var col: Color = COLOURS[i % 4]
			col.a = minf((1.0 - t) * 2.5, 1.0)
			var length := r * 0.044 * (1.0 - t * 0.46)
			if i % 3 == 0:
				SquishyArt.star(self, p, length, col, t * PI)
			else:
				draw_line(p, p + d.rotated(t * TAU) * length * 1.4, col, length * 0.65, true)


class Foil extends Control:
	## The same sealed artwork tears along its perforation. No part of an unrevealed toy is drawn.
	var pack: Texture2D
	var split := 0.0:
		set(value):
			split = value
			queue_redraw()

	func _ready() -> void:
		pack = load(Squishies.ART + "wrapper.png") as Texture2D
		texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
		mouse_filter = Control.MOUSE_FILTER_IGNORE

	func _draw() -> void:
		if pack == null or split >= 1.0:
			return
		var ratio := minf(size.x / WRAPPER.size.x, size.y / WRAPPER.size.y)
		var box := WRAPPER.size * ratio
		var shade := Color(1, 1, 1, 1.0 - smoothstep(0.28, 0.98, split))
		var top := 0.147
		var edge := box.y * top
		var origin := (size - box) * 0.5
		draw_set_transform(origin + Vector2(-0.15, -0.46) * box * split, -0.54 * split)
		draw_texture_rect_region(pack, Rect2(0, 0, box.x, edge), Rect2(WRAPPER.position, WRAPPER.size * Vector2(1, top)), shade)
		draw_set_transform(origin + Vector2(0.04, 0.82) * box * split, -0.09 * split)
		draw_texture_rect_region(pack, Rect2(0, edge, box.x, box.y - edge), Rect2(WRAPPER.position + Vector2(0, WRAPPER.size.y * top), WRAPPER.size * Vector2(1, 1.0 - top)), shade)
		draw_set_transform(Vector2.ZERO)
