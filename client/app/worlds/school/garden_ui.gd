# SPDX-License-Identifier: Apache-2.0
extends RefCounted
## Palette and controls shared by the private world picker and the in-room activity strip.

const INK := Color("#512845")
const BERRY := Color("#a7315b")
const PETAL := Color("#f5b1be")
const SHELL := Color("#fffbef")
const GOLD := Color("#f7b440")
const MUTED := Color("#80596a")
const LEAF := Color("#166853")
const MINT := Color("#b3e8c9")


static func label(text: String, points: int, colour := INK, weight := 700) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_override("font", Ui.font(weight, true))
	l.add_theme_color_override("font_color", colour)
	l.add_theme_font_size_override("font_size", points)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


static func panel(radius := 26, padding := Vector4(20, 16, 20, 16), tint := SHELL) -> PanelContainer:
	var plate := PanelContainer.new()
	var box := Ui.box(tint, radius, Color("#fffdf5"), 2, padding, 18)
	box.shadow_offset = Vector2(0, 7)
	box.shadow_color = Color(0.27, 0.10, 0.18, 0.22)
	plate.add_theme_stylebox_override("panel", box)
	return plate


static func button(text: String, pressed: Callable, primary := false, points := 17) -> Button:
	var b := Button.new()
	b.text = text
	b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	b.custom_minimum_size.y = 55 if primary else 45
	b.add_theme_font_override("font", Ui.font(850, true))
	b.add_theme_font_size_override("font_size", points)
	var colour := Color.WHITE if primary else INK
	for state: String in ["font_color", "font_pressed_color", "font_hover_color", "font_focus_color"]:
		b.add_theme_color_override(state, colour)
	var fill := BERRY if primary else Color("#ffe7e8")
	for state: String in ["normal", "hover", "pressed", "disabled"]:
		var flat := state in ["pressed", "disabled"]
		var shade := fill.lightened(0.075) if state == "hover" else (fill.darkened(0.09) if flat else fill)
		var box := Ui.box(shade, 16, Color("#7f1942") if primary else Color("#f2c9cf"),
			0, Vector4(14, 4, 14, 6))
		box.border_width_bottom = 1 if flat else 4
		b.add_theme_stylebox_override(state, box)
	b.add_theme_stylebox_override("focus", Ui.box(Color.TRANSPARENT, 16, GOLD, 3))
	b.pressed.connect(pressed)
	return b


static func link(title: String, pressed: Callable) -> Button:
	var b := button(title, pressed, false, 16)
	for state: String in ["normal", "hover", "pressed", "disabled"]:
		b.add_theme_stylebox_override(state, Ui.box(Color.TRANSPARENT, 14, Color.TRANSPARENT, 0, Vector4(8, 0, 8, 0)))
	b.add_theme_color_override("font_color", MUTED)
	b.add_theme_color_override("font_hover_color", BERRY)
	return b


static func field(title: String, placeholder: String, limit: int, parent: VBoxContainer) -> LineEdit:
	var group := Ui.vbox(5)
	group.add_child(label(title, 16, MUTED, 750))
	var input := LineEdit.new()
	input.max_length = limit
	input.placeholder_text = placeholder
	input.custom_minimum_size = Vector2(0, 49)
	input.add_theme_color_override("caret_color", BERRY)
	input.add_theme_color_override("font_color", INK)
	input.add_theme_color_override("font_placeholder_color", Color("#8c6877"))
	input.add_theme_color_override("selection_color", PETAL)
	input.add_theme_color_override("font_selected_color", INK)
	input.add_theme_font_override("font", Ui.font(650, true))
	input.add_theme_font_size_override("font_size", 19)
	input.add_theme_stylebox_override("normal", Ui.box(Color.WHITE, 14, Color("#efd8cd"), 2, Vector4(15, 6, 15, 6)))
	input.add_theme_stylebox_override("focus", Ui.box(Color.TRANSPARENT, 14, BERRY, 2))
	input.virtual_keyboard_type = LineEdit.KEYBOARD_TYPE_DEFAULT
	input.select_all_on_focus = true
	input.text_direction = Control.TEXT_DIRECTION_AUTO
	group.add_child(input)
	parent.add_child(group)
	return input


## An enamel pin. It is drawn at the UI's resolution, even on the phone.
class Pin extends Control:
	var colour := Color("#ea6084")
	var accent := Color("#ffba5a")

	func _init(edge := 56, tint := Color("#ea6084"), inner := Color("#ffba5a")) -> void:
		colour = tint
		accent = inner
		mouse_filter = MOUSE_FILTER_IGNORE
		custom_minimum_size = Vector2(edge, edge)
		size_flags_horizontal = SIZE_SHRINK_CENTER
		size_flags_vertical = SIZE_SHRINK_CENTER

	func _oval(at: Vector2, angle: float, radii: Vector2, ink: Color) -> void:
		var k := minf(size.x, size.y) / 64.0
		draw_set_transform(size * 0.5 + (at - Vector2(32, 32)) * k, angle, radii * k / 20.0)
		draw_circle(Vector2.ZERO, 20.0, ink, true, -1, true)

	func _draw() -> void:
		for s: float in [-1.0, 1.0]:
			_oval(Vector2(32 + s * 14, 41), s * -0.8, Vector2(9, 15), colour.darkened(0.16))
			_oval(Vector2(32 + s * 14, 41), s * -0.8, Vector2(6.5, 12), accent)
			for j in 3:
				var r := 3.0 * j
				_oval(Vector2(32 + s * 15, 23), s * 0.86, Vector2(11 - r, 19 - r),
					[colour.darkened(0.3), colour, colour.lightened(0.32)][j])
			_oval(Vector2(32 + s * 18, 18), 0, Vector2(3.1, 2.6), Color.WHITE)
			_oval(Vector2(32 + s * 12, 25), 0, Vector2(1.7, 1.7), Color.WHITE)
			_oval(Vector2(32 + s * 3, 17), s * 0.34, Vector2(1, 8), INK)
			_oval(Vector2(32 + s * 6, 10), 0, Vector2(2, 2), GOLD)
		_oval(Vector2(32, 34), 0, Vector2(3, 12), INK)
		_oval(Vector2(32, 25), 0, Vector2(4, 4), GOLD)
		draw_set_transform(Vector2.ZERO)

## Show a real, full-width game screenshot on a standard keyboard-accessible button.
static func preview(button: Button, image: Texture2D) -> void:
	var frame := Panel.new()
	frame.name = "Preview"
	frame.mouse_filter = Control.MOUSE_FILTER_IGNORE
	frame.add_theme_stylebox_override("panel", Ui.box(Color.WHITE, 12))
	frame.clip_children = CanvasItem.CLIP_CHILDREN_ONLY
	frame.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	frame.offset_top = 5
	frame.offset_left = 5
	frame.offset_right = -5
	button.add_child(frame)
	var picture := TextureRect.new()
	picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	picture.texture = image
	picture.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	picture.mouse_filter = Control.MOUSE_FILTER_IGNORE
	frame.add_child(picture)
	picture.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)


## Use the viewport allocation. Reading button.size here can make the scrollbar appear
## and disappear forever when its width changes a row's minimum height.
static func fit_preview(button: Button, h: float, w: float) -> void:
	var frame := button.get_node_or_null("Preview") as Panel
	if frame == null:
		return
	frame.offset_bottom = h + 5.0
	button.add_theme_font_size_override("font_size", 14 if w < 125 else 17)
	for state: String in ["normal", "hover", "pressed", "disabled"]:
		var box := button.get_theme_stylebox(state) as StyleBoxFlat
		box.content_margin_top = h + 10.0
		box.content_margin_left = 5
		box.content_margin_right = 5
