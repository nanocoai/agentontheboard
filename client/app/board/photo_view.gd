class_name PhotoView
extends Control
## A photo over the whole screen, above the panel it comes from: as large as fits, inside the notch and the home bar. A
## press on the photo looks closer, at the place pressed (and back); there a drag moves it. ×, Esc or a press beside the
## photo closes it. It lives in its panel and goes with it.

const CLOSER := 2.5     ## times as large
const EDGE := 12.0      ## from the screen's edges
const MOVED := 10.0     ## a press that moved more than this is a drag

var texture: Texture2D
var zoom := 1.0
var _at := Vector2(0.5, 0.5)     ## the place in the photo (0 to 1) that is in the middle of the screen, when closer
var _down := Vector2.INF
var _last := Vector2.ZERO
var _moved := false
var _x: Button


static func make(photo: Texture2D) -> PhotoView:
	var v := PhotoView.new()
	v.name = "PhotoView"
	v.texture = photo
	return v


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	_x = Ui.button("×", "Close", close)
	_x.name = "ClosePhoto"
	_x.tooltip_text = "Close the photo (Esc)"
	_x.custom_minimum_size = Vector2(44, 44)
	for st: String in ["normal", "hover", "pressed", "focus"]:
		_x.add_theme_stylebox_override(st, Ui.box(Ui.BUTTON.lightened(0.08) if st == "hover" else Ui.BUTTON, 12))
	_x.add_theme_color_override("font_color", Color.WHITE)
	add_child(_x)
	resized.connect(_place)
	_place()


func close() -> void:
	if not is_queued_for_deletion():
		texture = null
		queue_free()


## The photo's place on the screen now.
func photo_rect() -> Rect2:
	var ins := Layout.insets
	var room := Rect2(ins.x + EDGE, ins.y + EDGE, size.x - ins.x - ins.z - 2.0 * EDGE, size.y - ins.y - ins.w - 2.0 * EDGE)
	var px := texture.get_size() if texture != null else Vector2.ONE
	var fit := px * minf(room.size.x / px.x, room.size.y / px.y)
	if zoom <= 1.0:
		return Rect2(room.get_center() - fit * 0.5, fit)
	var big := fit * zoom
	var at := room.get_center() - big * _at
	for k in 2:   # a side larger than the screen fills it; a smaller one stays in the middle
		at[k] = clampf(at[k], room.end[k] - big[k], room.position[k]) if big[k] > room.size[k] else room.get_center()[k] - big[k] * 0.5
	return Rect2(at, big)


func _place() -> void:
	if _x != null:
		_x.position = Vector2(size.x - 44.0 - EDGE - Layout.insets.z, EDGE + Layout.insets.y)
	queue_redraw()


func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO, size), Color(0.01, 0.015, 0.035, 0.94))
	if texture != null:
		draw_texture_rect(texture, photo_rect(), false)


func _gui_input(event: InputEvent) -> void:
	var mb := event as InputEventMouseButton
	if mb != null and mb.button_index == MOUSE_BUTTON_LEFT:
		accept_event()
		if mb.pressed:
			_down = mb.position
			_last = mb.position
			_moved = false
		elif _down != Vector2.INF:
			_down = Vector2.INF
			if not _moved and not mb.canceled:   # canceled: the system took the finger away (Android's swipe for Back)
				_pressed(mb.position)
		return
	var mm := event as InputEventMouseMotion
	if mm != null and _down != Vector2.INF:
		accept_event()
		_moved = _moved or mm.position.distance_to(_down) > MOVED
		if _moved and zoom > 1.0:
			var r := photo_rect()
			_at = _middle(r, _last - mm.position)
			queue_redraw()
		_last = mm.position


func _pressed(at: Vector2) -> void:
	var r := photo_rect()
	if not r.has_point(at):
		close()
	elif zoom > 1.0:
		zoom = 1.0
		queue_redraw()
	else:
		_at = (at - r.position) / r.size
		zoom = CLOSER
		queue_redraw()


## The place in the photo that is in the middle of the screen once the photo moved by -`by`.
func _middle(r: Rect2, by: Vector2) -> Vector2:
	var ins := Layout.insets
	var mid := Vector2((ins.x + size.x - ins.z) * 0.5, (ins.y + size.y - ins.w) * 0.5)
	return ((mid + by - r.position) / r.size).clamp(Vector2.ZERO, Vector2.ONE)


func _unhandled_input(event: InputEvent) -> void:
	var k := event as InputEventKey
	if k != null and k.pressed and not k.echo and k.keycode == KEY_ESCAPE:
		get_viewport().set_input_as_handled()
		close()
