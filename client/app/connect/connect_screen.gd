class_name ConnectScreen
extends Control
## The first screen: "Connect to your office". A person types the office's address; the app reads the office,
## signs in in the browser when the office asks for it (on phones with a code, shown here), and opens it. Recent
## offices are one click away, and the demo office needs no server.

signal opened                ## Link is connected and Feed holds the office
signal demo_chosen
signal needs_attention       ## hidden auto-connect needs sign-in or hit an error: show the screen

const ACCENT := Color(0.33, 0.78, 0.62)
const INK := Color(0.93, 0.95, 0.98)
const MUTED := Color(0.62, 0.68, 0.78)
const BAD := Color(1.0, 0.55, 0.5)

var _card: PanelContainer
var _address: LineEdit
var _connect_btn: Button
var _cancel_btn: Button
var _status: Label
var _code_box: VBoxContainer   ## a sign-in with a code (phones): the code, where to type it elsewhere, two buttons
var _code: Label
var _code_where: Label
var _copy_btn: Button
var _recent: VBoxContainer
var _busy := false
var _dots := 0.0


func _ready() -> void:
	# anchors and offsets: anchors alone keep the size the screen has when it enters the tree (none)
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var bg := ColorRect.new()
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	bg.material = gradient_material()
	add_child(bg)
	var center := CenterContainer.new()
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(center)
	var card := PanelContainer.new()
	card.custom_minimum_size = Vector2(560, 0)
	card.add_theme_stylebox_override("panel", _card_style())
	center.add_child(card)
	_card = card
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 14)
	card.add_child(box)
	box.add_child(_label("Agent Office", 40, INK))
	box.add_child(_label("Connect to your office", 20, MUTED))
	box.add_child(_spacer(6))
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	box.add_child(row)
	_address = LineEdit.new()
	_address.placeholder_text = "office.example.com"
	_address.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_address.custom_minimum_size = Vector2(0, 48)
	_address.add_theme_font_size_override("font_size", 20)
	_address.add_theme_stylebox_override("normal", _field_style(false))
	_address.add_theme_stylebox_override("focus", _field_style(true))
	_address.virtual_keyboard_type = LineEdit.KEYBOARD_TYPE_URL
	_address.text_submitted.connect(func(_t: String) -> void: _go())
	row.add_child(_address)
	_connect_btn = _button("Connect", true)
	_connect_btn.pressed.connect(_go)
	row.add_child(_connect_btn)
	_status = _label("", 16, MUTED)
	_status.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_status.custom_minimum_size = Vector2(0, 24)
	box.add_child(_status)
	_code_box = _code_card()
	box.add_child(_code_box)
	_cancel_btn = _button("Cancel", false)
	_cancel_btn.visible = false
	_cancel_btn.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	_cancel_btn.pressed.connect(_cancel)
	box.add_child(_cancel_btn)
	_recent = VBoxContainer.new()
	_recent.add_theme_constant_override("separation", 6)
	box.add_child(_recent)
	box.add_child(_spacer(4))
	var demo := _button("Look around the demo office", false)
	demo.flat = true
	demo.add_theme_color_override("font_color", ACCENT)
	demo.add_theme_color_override("font_hover_color", ACCENT.lightened(0.25))
	demo.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	demo.pressed.connect(func() -> void:
		if not _busy:
			demo_chosen.emit())
	box.add_child(demo)
	_fill_recent()
	Link.state_changed.connect(_on_link_state)
	Link.sign_in_code.connect(_on_sign_in_code)
	Layout.changed.connect(_fit)
	get_viewport().size_changed.connect(_fit)
	_fit()
	if visible and not Layout.phone:   # on a phone the keyboard would cover the screen before the person asks for it
		_address.grab_focus()


func _reveal() -> void:
	if not visible:
		visible = true
		needs_attention.emit()
		if not _busy and not Layout.phone:
			_address.grab_focus()


## The card: 560 points wide on a computer; on the phone layout as wide as the screen less a margin.
func _fit() -> void:
	var w := get_viewport_rect().size.x - Layout.insets.x - Layout.insets.z
	var narrow := Layout.phone or w < 640.0
	(_card.get_theme_stylebox("panel") as StyleBoxFlat).set_content_margin_all(22.0 if narrow else 36.0)
	_card.custom_minimum_size.x = clampf(w - 24.0, 280.0, 560.0) if narrow else 560.0


## Shows the screen with an address filled in and a message (after a failed automatic reconnect, say).
func prefill(url: String, msg: String = "", bad := false) -> void:
	_address.text = url
	_show(msg, bad)


## Connects to `url` now (the last office at start, a recent one, or --server). `opts` go to Link.open.
func connect_to(url: String, interactive := true, opts := {}) -> void:
	_address.text = url
	_go(interactive, opts)


func _go(interactive := true, opts := {}) -> void:
	if _busy:
		return
	var u := OfficeUrl.from_input(_address.text)
	if not String(u["error"]).is_empty():
		_reveal()
		_show(u["error"], true)
		return
	_set_busy(true)
	var o: Dictionary = opts.duplicate()
	o["interactive"] = interactive
	var r: Dictionary = await Link.open(u["url"], o)
	_set_busy(false)
	if r["ok"]:
		opened.emit()
		return
	_reveal()
	if not String(r["error"]).is_empty():
		_show(r["error"], true)


func _cancel() -> void:
	Link.close()
	_set_busy(false)
	_show("Cancelled.", false)


func _on_link_state(state: String, msg: String) -> void:
	if state != "signing_in":
		_code_box.visible = false
	if not _busy:
		return
	if state in ["signing_in", "signed_out", "error"]:
		_reveal()
	_cancel_btn.visible = state in ["connecting", "signing_in", "loading"]
	if not msg.is_empty():
		_show(msg, state == "error")


func _on_sign_in_code(code: String, page: String) -> void:
	if not _busy:
		return
	_reveal()
	_code.text = code
	_copy_btn.text = "Copy the code"
	_code_where.text = "On another device? Go to %s and type the code." % page.trim_prefix("https://")
	_code_box.visible = true


func _set_busy(on: bool) -> void:
	_busy = on
	if not on:
		_code_box.visible = false
	_address.editable = not on
	_connect_btn.disabled = on
	_cancel_btn.visible = on
	for b: Node in _recent.get_children():
		if b is Button:   # the list starts with its "Recent" label
			(b as Button).disabled = on


func _show(msg: String, bad: bool) -> void:
	_status.text = msg
	_status.add_theme_color_override("font_color", BAD if bad else MUTED)


func _fill_recent() -> void:
	for c in _recent.get_children():
		c.queue_free()
	var list: Array = Link.recent_offices().slice(0, 3)
	_recent.visible = not list.is_empty()   # an empty list takes no gap in the card
	if list.is_empty():
		return
	_recent.add_child(_label("Recent", 14, MUTED))
	for o: Dictionary in list:
		var host := String(OfficeUrl.parse(String(o["url"])).get("host", o["url"]))
		var b := _button("%s   ·   %s" % [o["name"], host], false)
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.clip_text = true   # a long name never widens the card past a phone's screen
		b.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
		b.pressed.connect(connect_to.bind(String(o["url"])))
		_recent.add_child(b)


func _process(delta: float) -> void:
	if _busy and _status.text.ends_with("…"):
		_dots += delta
		_status.modulate.a = 0.75 + 0.25 * sin(_dots * 4.0)
	else:
		_status.modulate.a = 1.0


func _unhandled_input(event: InputEvent) -> void:
	if _busy and event.is_action_pressed("ui_cancel"):
		_cancel()
		get_viewport().set_input_as_handled()


# --- looks ---------------------------------------------------------------------------------------------------

func _label(text: String, size: int, colour: Color) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", colour)
	return l


func _code_card() -> VBoxContainer:
	var v := VBoxContainer.new()
	v.visible = false
	v.add_theme_constant_override("separation", 10)
	var panel := PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(1, 1, 1, 0.05)
	sb.set_corner_radius_all(12)
	sb.set_content_margin_all(14)
	sb.border_color = Color(ACCENT, 0.55)
	sb.set_border_width_all(1)
	panel.add_theme_stylebox_override("panel", sb)
	v.add_child(panel)
	_code = _label("", 38, INK)
	_code.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_code.add_theme_constant_override("outline_size", 0)
	var mono := SystemFont.new()
	mono.font_names = PackedStringArray(["SF Mono", "Menlo", "Roboto Mono", "Consolas", "monospace"])
	mono.font_weight = 600
	_code.add_theme_font_override("font", mono)
	panel.add_child(_code)
	_code_where = _label("", 15, MUTED)
	_code_where.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	v.add_child(_code_where)
	var row := HFlowContainer.new()   # side by side, one under the other on a narrow phone
	row.add_theme_constant_override("h_separation", 10)
	row.add_theme_constant_override("v_separation", 10)
	v.add_child(row)
	var again := _button("Open the page again", false)
	again.pressed.connect(Link.open_sign_in_page)
	row.add_child(again)
	_copy_btn = _button("Copy the code", false)
	_copy_btn.pressed.connect(func() -> void:
		DisplayServer.clipboard_set(_code.text)
		_copy_btn.text = "Copied")
	row.add_child(_copy_btn)
	return v


func _spacer(h: int) -> Control:
	var c := Control.new()
	c.custom_minimum_size = Vector2(0, h)
	return c


func _button(text: String, primary: bool) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(0, 48)
	b.add_theme_font_size_override("font_size", 18)
	var base := ACCENT if primary else Color(1, 1, 1, 0.06)
	for st: String in ["normal", "hover", "pressed", "disabled", "focus"]:
		var sb := StyleBoxFlat.new()
		sb.set_corner_radius_all(10)
		sb.content_margin_left = 18
		sb.content_margin_right = 18
		match st:
			"hover":
				sb.bg_color = base.lightened(0.12) if primary else Color(1, 1, 1, 0.12)
			"pressed":
				sb.bg_color = base.darkened(0.12) if primary else Color(1, 1, 1, 0.16)
			"disabled":
				sb.bg_color = Color(base, base.a * 0.45)
			"focus":
				sb.bg_color = Color(0, 0, 0, 0)
				sb.border_color = Color(ACCENT, 0.8)
				sb.set_border_width_all(2)
			_:
				sb.bg_color = base
		b.add_theme_stylebox_override(st, sb)
	b.add_theme_color_override("font_color", Color(0.05, 0.1, 0.12) if primary else INK)
	b.add_theme_color_override("font_hover_color", Color(0.05, 0.1, 0.12) if primary else INK)
	b.add_theme_color_override("font_pressed_color", Color(0.05, 0.1, 0.12) if primary else INK)
	return b


func _card_style() -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(0.07, 0.09, 0.14, 0.86)
	sb.set_corner_radius_all(20)
	sb.set_content_margin_all(36)
	sb.shadow_color = Color(0, 0, 0, 0.35)
	sb.shadow_size = 24
	sb.border_color = Color(1, 1, 1, 0.07)
	sb.set_border_width_all(1)
	return sb


func _field_style(focused: bool) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(1, 1, 1, 0.06)
	sb.set_corner_radius_all(10)
	sb.content_margin_left = 14
	sb.content_margin_right = 14
	sb.border_color = Color(ACCENT, 0.9) if focused else Color(1, 1, 1, 0.12)
	sb.set_border_width_all(2 if focused else 1)
	return sb


## The background: a dark blue-green gradient with a soft glow. Static, for the shader catalogue (decision 82).
static func gradient_material() -> ShaderMaterial:
	var sh := Shader.new()
	sh.code = """
shader_type canvas_item;
void fragment() {
	vec3 top = vec3(0.05, 0.08, 0.15);
	vec3 bottom = vec3(0.04, 0.17, 0.19);
	vec2 c = UV - vec2(0.5, 0.42);
	float glow = exp(-dot(c, c) * 3.0) * 0.10;
	COLOR = vec4(mix(top, bottom, UV.y) + vec3(0.2, 0.6, 0.5) * glow, 1.0);
}
"""
	var m := ShaderMaterial.new()
	m.shader = sh
	return m
