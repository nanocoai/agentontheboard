class_name HexBadge
extends Control
## A hexagon in a person's colour with a letter or an emoji in it (the office's mark for a person, as on the web).

var colour := Color("5ff5d2"):
	set(v):
		colour = v
		queue_redraw()
var text := "":
	set(v):
		text = v
		queue_redraw()
var glow := false:
	set(v):
		glow = v
		queue_redraw()


static func make(c: Color, t: String, px: float, with_glow := false) -> HexBadge:
	var h := HexBadge.new()
	h.colour = c
	h.text = t
	h.glow = with_glow
	h.custom_minimum_size = Vector2(px, px)
	h.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	h.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	h.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return h


func _draw() -> void:
	var s := size
	var pts := PackedVector2Array([Vector2(0.25, 0.04), Vector2(0.75, 0.04), Vector2(1.0, 0.5), Vector2(0.75, 0.96),
		Vector2(0.25, 0.96), Vector2(0.0, 0.5)])
	for i in pts.size():
		pts[i] *= s
	if glow:
		for k in 3:
			var g := PackedVector2Array()
			var grow := 1.0 + 0.09 * (k + 1)
			for p in pts:
				g.append(s * 0.5 + (p - s * 0.5) * grow)
			draw_colored_polygon(g, Color(colour, 0.13 - k * 0.035))
	draw_colored_polygon(pts, colour)
	var closed := pts.duplicate()
	closed.append(pts[0])
	draw_polyline(closed, colour, 1.0, true)
	if text.is_empty():
		return
	var f := Ui.font(800, true)
	var fs := int(s.y * 0.52)
	var w := f.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
	var ink := Color("06221d") if colour.get_luminance() > 0.45 else Color.WHITE
	draw_string(f, Vector2((s.x - w) * 0.5, s.y * 0.5 + f.get_ascent(fs) * 0.36), text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, ink)
