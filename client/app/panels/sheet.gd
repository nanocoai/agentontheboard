class_name Sheet
extends Control
## A panel of the HUD: a framed box with a title, a close button and a scrolling body, in the middle of the screen
## (over a dimmed backdrop; a click on it closes the panel) or at a side (no backdrop, the office stays usable).
## A panel builds its body from Feed in build(), and builds it again when one of the sections in `watch` changes
## (text a person is typing is kept: panels keep drafts in their own fields).
## On the phone layout (Layout) a panel fills the screen with a 44-point close button (FULL), the menu drops down
## under its button (DROPDOWN), and a card rises from the bottom over the bar, at most 62 % of the screen, or stands
## at the right on a phone turned sideways (BOTTOM), as the web's mobile rules.

signal closed

enum Place { CENTER, LEFT, RIGHT }
enum PhoneStyle { FULL, DROPDOWN, BOTTOM }

const TOP := 74.0          ## side panels start under the top bar
const BOTTOM := 86.0       ## and end above the bottom buttons and the ticker

var hud: Hud
var place := Place.CENTER
var phone_style := PhoneStyle.FULL
var width := 580.0
var title := ""
var subtitle := ""
var watch := PackedStringArray()
var close_outside := false   ## a click outside the frame closes the panel (the menu, as the web's)
var refresh_every := 0.0     ## seconds: also build again on a timer (ages in a list), unless the person types in it
var fill := false            ## the frame takes all the height it may, whatever its content (content that comes later,
                             ## such as the board's, does not make it jump)

var frame: PanelContainer
var head: VBoxContainer    ## a panel's own header, next to the close button (built again with the body)
var body: VBoxContainer
var footer: VBoxContainer
var _title_l: Label
var _sub_l: Label
var _x: Button
var _scroll: ScrollContainer
var _closing := false
var _queued := false


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	if place == Place.CENTER:
		var backdrop := ColorRect.new()
		backdrop.color = Color(0.02, 0.035, 0.08, 0.55)
		backdrop.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		backdrop.gui_input.connect(func(e: InputEvent) -> void:
			if e is InputEventMouseButton and (e as InputEventMouseButton).pressed:
				close())
		add_child(backdrop)
	frame = Ui.panel("Sheet")
	frame.mouse_filter = Control.MOUSE_FILTER_STOP
	add_child(frame)
	var v := Ui.vbox(12)
	frame.add_child(v)
	var top := Ui.hbox(8)
	var tv := Ui.vbox(3)
	tv.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_title_l = Ui.label(title, "Title", true)
	tv.add_child(_title_l)
	_sub_l = Ui.label(subtitle, "Muted", true)
	_sub_l.visible = not subtitle.is_empty()
	tv.add_child(_sub_l)
	head = Ui.vbox(6)
	tv.add_child(head)
	top.add_child(tv)
	_x = Ui.button("×", "Close", close)
	_x.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	_x.tooltip_text = "Close (Esc)"
	top.add_child(_x)
	v.add_child(top)
	_scroll = ScrollContainer.new()
	_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	body = Ui.vbox(8)
	body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_scroll.add_child(body)
	v.add_child(_scroll)
	footer = Ui.vbox(8)
	v.add_child(footer)
	Feed.changed.connect(_on_feed)
	get_viewport().size_changed.connect(_fit)
	Layout.changed.connect(_fit)
	if refresh_every > 0.0:
		var t := Timer.new()
		t.wait_time = refresh_every
		t.autostart = true
		t.timeout.connect(_tick)
		add_child(t)
	rebuild()
	frame.modulate.a = 0.0
	frame.pivot_offset = Vector2(width * 0.5, 40.0)
	frame.scale = Vector2(0.97, 0.97)
	var tw := create_tween().set_parallel().set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	tw.tween_property(frame, "modulate:a", 1.0, 0.16)
	tw.tween_property(frame, "scale", Vector2.ONE, 0.22)


## Fill `body` (and `footer`, when the panel has one) from Feed.
func build() -> void:
	pass


func rebuild() -> void:
	for c in head.get_children():
		head.remove_child(c)
		c.queue_free()
	for c in body.get_children():
		body.remove_child(c)
		c.queue_free()
	for c in footer.get_children():
		footer.remove_child(c)
		c.queue_free()
	build()
	_title_l.text = title
	_title_l.visible = not title.is_empty()
	_sub_l.text = subtitle
	_sub_l.visible = not subtitle.is_empty()
	footer.visible = footer.get_child_count() > 0
	head.visible = head.get_child_count() > 0
	_fit.call_deferred()


func set_titles(t: String, sub := "") -> void:
	title = t
	subtitle = sub
	if _title_l != null:
		_title_l.text = t
		_title_l.visible = not t.is_empty()
		_sub_l.text = sub
		_sub_l.visible = not sub.is_empty()


func close() -> void:
	if _closing:
		return
	_closing = true
	var tw := create_tween().set_parallel().set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_IN)
	tw.tween_property(frame, "modulate:a", 0.0, 0.12)
	tw.tween_property(frame, "scale", Vector2(0.97, 0.97), 0.12)
	tw.chain().tween_callback(func() -> void:
		closed.emit()
		queue_free())


func _tick() -> void:
	if _closing:
		return
	var f := get_viewport().gui_get_focus_owner()
	if f != null and is_ancestor_of(f) and (f is LineEdit or f is TextEdit):
		return
	rebuild()


func _input(event: InputEvent) -> void:
	if not close_outside or _closing or frame == null:
		return
	var at := Vector2(-1, -1)
	var mb := event as InputEventMouseButton
	var st := event as InputEventScreenTouch
	if mb != null and mb.pressed and mb.button_index in [MOUSE_BUTTON_LEFT, MOUSE_BUTTON_RIGHT]:
		at = mb.position
	elif st != null and st.pressed:
		at = st.position
	if at.x >= 0.0 and not frame.get_global_rect().has_point(at):
		close()   # the click goes on too: it may pick a person or press a button


func is_closing() -> bool:
	return _closing


func _on_feed(sections: PackedStringArray) -> void:
	if _closing or _queued:
		return
	for s in sections:
		if s in watch:
			_queued = true
			_rebuild_later.call_deferred()
			return


func _rebuild_later() -> void:
	_queued = false
	if not _closing:
		rebuild()


## Size and place the frame: as tall as its content, at most what the screen leaves.
func _fit() -> void:
	if frame == null or not is_inside_tree():
		return
	_style()
	var w := _width(get_viewport_rect().size)
	frame.custom_minimum_size.x = w
	frame.size.x = w
	# wrapped labels know their height once their containers gave them the width: two layout passes
	await get_tree().process_frame
	await get_tree().process_frame
	if not is_inside_tree():
		return
	var vp := get_viewport_rect().size
	w = _width(vp)
	var ins := Layout.insets
	var full := Layout.phone and phone_style == PhoneStyle.FULL
	var max_h := vp.y - 64.0 if place == Place.CENTER else vp.y - TOP - BOTTOM
	if Layout.phone:
		match phone_style:
			PhoneStyle.FULL:
				max_h = vp.y
			PhoneStyle.DROPDOWN:
				max_h = vp.y - 66.0 - ins.y - ins.w
			PhoneStyle.BOTTOM:
				max_h = vp.y - 16.0 - ins.y - ins.w if Layout.landscape else minf(vp.y * 0.62, vp.y - Layout.bar() - 24.0 - ins.y)
	frame.custom_minimum_size.x = w
	frame.size.x = w
	var chrome := frame.get_combined_minimum_size().y - _scroll.get_combined_minimum_size().y
	var want := body.get_combined_minimum_size().y
	_scroll.custom_minimum_size.y = maxf(max_h - chrome, 80.0) if full or fill else clampf(want, 40.0, maxf(max_h - chrome, 80.0))
	frame.reset_size()
	frame.size.x = w
	var h := frame.get_combined_minimum_size().y
	frame.size.y = h
	if Layout.phone:
		match phone_style:
			PhoneStyle.FULL:
				frame.position = Vector2.ZERO
			PhoneStyle.DROPDOWN:
				frame.position = Vector2(vp.x - w - 8.0 - ins.z, 58.0 + ins.y)
			PhoneStyle.BOTTOM:
				frame.position = Vector2(vp.x - w - 8.0 - ins.z, 8.0 + ins.y) if Layout.landscape \
					else Vector2(8.0 + ins.x, vp.y - Layout.bar() - 8.0 - h)
		frame.pivot_offset = Vector2(w * 0.5, h if phone_style == PhoneStyle.BOTTOM else 0.0)
		return
	match place:
		Place.CENTER:
			frame.position = ((vp - Vector2(w, h)) * 0.5).round()
		Place.LEFT:
			frame.position = Vector2(16.0, TOP)
		Place.RIGHT:
			frame.position = Vector2(vp.x - w - 16.0, TOP)
	frame.pivot_offset = Vector2(w * 0.5, minf(h * 0.5, 120.0))


## The frame's width: the panel's own, at most the screen; on the phone layout the screen's (FULL), the screen less
## its edges (a card; its own width, at least 340 points, on a phone turned sideways), or the menu's own at most.
func _width(vp: Vector2) -> float:
	if not Layout.phone:
		return minf(width, vp.x - 32.0)
	var ins := Layout.insets
	match phone_style:
		PhoneStyle.FULL:
			return vp.x
		PhoneStyle.DROPDOWN:
			return minf(width, vp.x - 16.0 - ins.x - ins.z)
		_:
			return minf(maxf(340.0, width), vp.x - 16.0 - ins.x - ins.z) if Layout.landscape else vp.x - 16.0 - ins.x - ins.z


## The frame's look: on the phone layout a full-screen panel has square corners and keeps clear of the notch and
## the home bar, and the close button is a 44-point square, as the web's.
func _style() -> void:
	var ins := Layout.insets
	if Layout.phone and phone_style == PhoneStyle.FULL:
		frame.add_theme_stylebox_override("panel", Ui.box(Ui.FIELD, 0, Color(0, 0, 0, 0), 0,
			Vector4(14.0 + ins.x, 8.0 + ins.y, 14.0 + ins.z, 12.0 + ins.w)))
	else:
		frame.remove_theme_stylebox_override("panel")
	# a phone: a row too wide for the screen scrolls inside the panel instead of pushing the panel off the screen
	_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER if Layout.phone \
		else ScrollContainer.SCROLL_MODE_DISABLED
	if Layout.phone:
		_x.custom_minimum_size = Vector2(44, 44)
		for st: String in ["normal", "hover", "pressed", "focus"]:
			_x.add_theme_stylebox_override(st, Ui.box(Ui.BUTTON.lightened(0.08) if st == "hover" else Ui.BUTTON, 12))
		_x.add_theme_color_override("font_color", Color.WHITE)
	else:
		_x.custom_minimum_size = Vector2.ZERO
		for st: String in ["normal", "hover", "pressed", "focus"]:
			_x.remove_theme_stylebox_override(st)
		_x.remove_theme_color_override("font_color")


# --- small parts the panels share --------------------------------------------------------------------------------

## A section caption ("WAITING ON YOU").
static func caption(text: String) -> Label:
	var l := Ui.label(text.to_upper(), "Caption")
	l.custom_minimum_size.y = 18
	return l


## A quiet line for an empty list.
static func none(text: String) -> Label:
	var l := Ui.label(text, "Muted", true)
	l.add_theme_color_override("font_color", Ui.DIM)
	return l


## A row: a box with a horizontal line of parts; click: optional, makes the row a button.
static func row(parts: Array, hot := false, click: Callable = Callable()) -> Control:
	var h := Ui.hbox(8)
	for p: Control in parts:
		h.add_child(p)
	var box := Ui.panel("RowHot" if hot else "Row", h)
	if click.is_valid():
		box.mouse_filter = Control.MOUSE_FILTER_STOP
		box.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
		box.gui_input.connect(func(e: InputEvent) -> void:
			if e is InputEventMouseButton and (e as InputEventMouseButton).pressed \
					and (e as InputEventMouseButton).button_index == MOUSE_BUTTON_LEFT:
				click.call())
	return box
