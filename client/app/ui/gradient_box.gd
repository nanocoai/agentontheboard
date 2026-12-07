@tool
class_name GradientBox
extends StyleBox
## A rounded box filled with a two-colour gradient (left to right, or top to bottom), for the app's bright buttons
## and bars. A flat box in the middle colour draws the smooth edge and the shadow; the gradient goes on top of it,
## one pixel in, so its own edge never shows.

@export var from := Color.WHITE:
	set(v):
		from = v
		_sync()
@export var to := Color.WHITE:
	set(v):
		to = v
		_sync()
@export var vertical := false
@export var radius := 12.0:
	set(v):
		radius = v
		_sync()
@export var shadow_color := Color(0, 0, 0, 0):
	set(v):
		shadow_color = v
		_sync()
@export var shadow_size := 0:
	set(v):
		shadow_size = v
		_sync()
@export var shadow_offset := Vector2.ZERO:
	set(v):
		shadow_offset = v
		_sync()

var _base := StyleBoxFlat.new()


func _init() -> void:
	_base.anti_aliasing = true
	_sync()


func _sync() -> void:
	if _base == null:
		return
	_base.bg_color = from.lerp(to, 0.5)
	_base.set_corner_radius_all(int(radius))
	_base.shadow_color = shadow_color
	_base.shadow_size = shadow_size
	_base.shadow_offset = shadow_offset
	emit_changed()


func _draw(to_canvas_item: RID, rect: Rect2) -> void:
	_base.draw(to_canvas_item, rect)
	var inner := rect.grow(-1.0)
	if inner.size.x <= 2.0 or inner.size.y <= 2.0:
		return
	var pts := rounded_rect(inner, maxf(radius - 1.0, 0.0))
	var cols := PackedColorArray()
	cols.resize(pts.size())
	for i in pts.size():
		var t := (pts[i].y - inner.position.y) / inner.size.y if vertical else (pts[i].x - inner.position.x) / inner.size.x
		cols[i] = from.lerp(to, clampf(t, 0.0, 1.0))
	RenderingServer.canvas_item_add_polygon(to_canvas_item, pts, cols)


## The outline of a rounded rectangle, clockwise, 6 steps a corner.
static func rounded_rect(r: Rect2, rad: float) -> PackedVector2Array:
	rad = minf(rad, minf(r.size.x, r.size.y) * 0.5)
	var pts := PackedVector2Array()
	var corners := [
		[Vector2(r.end.x - rad, r.position.y + rad), -PI * 0.5],
		[Vector2(r.end.x - rad, r.end.y - rad), 0.0],
		[Vector2(r.position.x + rad, r.end.y - rad), PI * 0.5],
		[Vector2(r.position.x + rad, r.position.y + rad), PI],
	]
	for c: Array in corners:
		for s in 7:
			var a: float = c[1] + PI * 0.5 * s / 6.0
			pts.append((c[0] as Vector2) + Vector2(cos(a), sin(a)) * rad)
	return pts
