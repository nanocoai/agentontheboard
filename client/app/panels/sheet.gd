class_name Sheet
extends Control
## A panel of the HUD: a framed box with a title, a close button and a scrolling body, in the middle of the screen
## (over a dimmed backdrop; a click on it closes the panel) or at a side (no backdrop, the office stays usable).
## A panel builds its body from Feed in build(), and builds it again when one of the sections in `watch` changes
## (text a person is typing is kept: panels keep drafts in their own fields).
## On the phone layout (Layout) a panel fills the screen with a 44-point close button (FULL), the menu drops down
## under its button (DROPDOWN), and a card rises from the bottom over the bar, at most 62 % of the screen, or stands
## at the right on a phone turned sideways (BOTTOM), as the web's mobile rules.
## While a phone's keyboard is open the panel ends above it, and the field that a person types in is in sight, with what
## stands at it (Send, the count). Where that leaves too little room, as on a phone held sideways, the panel does without
## its title meanwhile, then without the field's further lines (_make_room).

signal closed

enum Place { CENTER, LEFT, RIGHT }
enum PhoneStyle { FULL, DROPDOWN, BOTTOM }

const OPEN := &"open_sheets"   ## the group of every panel and card, until it closes (any_open)
const FULL_SCREEN := &"full_screen_sheets"   ## the group of the panels that fill the whole screen (covers_all)
const TOP := 74.0          ## side panels start under the top bar
const BOTTOM := 86.0       ## and end above the bottom buttons and the ticker
const LEAST_FIELD := 44.0  ## the least height of a text field over a phone's keyboard: its line, and half of the next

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
var _top: HBoxContainer       ## the titles, the header and the close button
var _scroll: ScrollContainer
var _low: TextEdit            ## the field that _make_room made lower, and the height it had
var _low_from := 0.0
var _foot_typing := false     ## the keyboard is open for a field in the panel's foot
var _closing := false
var _outside := false   ## the last press started outside the frame (close_outside)
var _pressed := Rect2()   ## the button of the last press, where it stood then (in_use)
var _queued := false


func _ready() -> void:
	add_to_group(OPEN)
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	if place == Place.CENTER:
		var backdrop := ColorRect.new()
		backdrop.color = Color(0.02, 0.035, 0.08, 0.55)
		backdrop.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		backdrop.gui_input.connect(func(e: InputEvent) -> void:
			if press_closes(e):
				close())
		add_child(backdrop)
	frame = Ui.panel("Sheet")
	frame.mouse_filter = Control.MOUSE_FILTER_STOP
	add_child(frame)
	var v := Ui.vbox(12)
	if Hebrew.active:
		v.layout_direction = Control.LAYOUT_DIRECTION_LOCALE
	frame.add_child(v)
	_top = Ui.hbox(8)
	var tv := Ui.vbox(3)
	tv.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_title_l = Ui.label(title, "Title", true)
	tv.add_child(_title_l)
	_sub_l = Ui.label(subtitle, "Muted", true)
	_sub_l.visible = not subtitle.is_empty()
	tv.add_child(_sub_l)
	head = Ui.vbox(6)
	tv.add_child(head)
	_top.add_child(tv)
	_x = Ui.button("×", "Close", close)
	_x.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	_x.tooltip_text = "Close (Esc)"
	_top.add_child(_x)
	v.add_child(_top)
	_scroll = SwipeList.new()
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
	Layout.keyboard_moved.connect(_over_keyboard)
	get_viewport().gui_focus_changed.connect(_on_focus)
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


## The panel fades away and goes. While it fades it takes no press (its backdrop, its frame and all in it), so a tap
## right after it goes to what is under it. From the frame's end: the press that closes it is still the panel's own, and
## goes no further (a click beside it, its close button).
func close() -> void:
	if _closing:
		return
	_closing = true
	set_deferred("mouse_behavior_recursive", Control.MOUSE_BEHAVIOR_DISABLED)
	remove_from_group(OPEN)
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
	if _closing or frame == null:
		return
	var mb := event as InputEventMouseButton   # a finger comes as its mouse copy
	if mb == null or not mb.button_index in [MOUSE_BUTTON_LEFT, MOUSE_BUTTON_RIGHT]:
		return
	if mb.pressed:
		_pressed = Rect2()
		for b: BaseButton in frame.find_children("*", "BaseButton", true, false):
			if b.is_visible_in_tree() and b.get_global_rect().has_point(mb.position):
				_pressed = b.get_global_rect()
	if not close_outside:
		return
	if mb.pressed:
		_outside = not frame.get_global_rect().has_point(mb.position)
	if _outside and press_closes(mb):
		close()   # the click goes on too: it may pick a person or press a button


## Whether this event is the press that closes what closes on a press beside it (or anywhere on it): a click as the
## button goes down, a finger as it lifts. A finger that the system takes away (canceled) closes nothing: Android's
## swipe for Back starts as one, and must close one thing, not two (AppBack).
static func press_closes(e: InputEvent) -> bool:
	var mb := e as InputEventMouseButton
	if mb == null:
		return false
	return mb.is_released() if mb.device == InputEvent.DEVICE_ID_EMULATION else mb.pressed


func is_closing() -> bool:
	return _closing


## What stands at the panel's foot, mostly its buttons (null: nothing): a short message stands right over it.
func foot() -> Control:
	return footer if footer != null and footer.visible else null


## Where the things are that a person uses in this panel: the button pressed last (as it stood then: the answer may come
## to a panel that was built again), then the field they type in. A short message keeps off them (HudRoom.place_toasts).
func in_use() -> Array[Rect2]:
	var out: Array[Rect2] = []
	if _pressed.has_area():
		out.append(_pressed)
	var field := _field()
	if field != null:
		out.append(field.get_global_rect())
	return out


## Whether a panel or a card is open: what the world would do by itself waits for it.
static func any_open(tree: SceneTree) -> bool:
	return tree.get_first_node_in_group(OPEN) != null


## Whether a panel covers the whole screen now (on a phone, once it has faded in): nobody sees the world under it.
static func covers_all(tree: SceneTree) -> bool:
	return tree.get_nodes_in_group(FULL_SCREEN).any(func(s: Node) -> bool: return (s as Sheet).frame.modulate.a > 0.99)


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
	_lay()
	if Layout.keyboard > 0.0:
		_find_field(INF)


func _lay() -> void:
	var vp := get_viewport_rect().size
	var w := _width(vp)
	var ins := Layout.insets
	var end := vp.y - Layout.keyboard   # what the panel may reach down to
	var foot := minf(end, vp.y - (ins.w if Layout.landscape else Layout.bar()))   # and what a card stands on
	var full := Layout.phone and phone_style == PhoneStyle.FULL
	if full:
		add_to_group(FULL_SCREEN)
	elif is_in_group(FULL_SCREEN):
		remove_from_group(FULL_SCREEN)
	var max_h := vp.y - 64.0 if place == Place.CENTER else vp.y - TOP - BOTTOM
	if Layout.phone:
		match phone_style:
			PhoneStyle.FULL:
				max_h = end
			PhoneStyle.DROPDOWN:
				max_h = vp.y - 66.0 - ins.y - ins.w
			PhoneStyle.BOTTOM:
				max_h = foot - 16.0 - ins.y if Layout.landscape else minf(vp.y * 0.62, foot - 24.0 - ins.y)
	frame.custom_minimum_size.x = w
	frame.size.x = w
	var least := _make_room(max_h)
	var chrome := frame.get_combined_minimum_size().y - _scroll.get_combined_minimum_size().y
	var want := body.get_combined_minimum_size().y
	_scroll.custom_minimum_size.y = maxf(max_h - chrome, least) if full or fill else clampf(want, minf(40.0, least), maxf(max_h - chrome, least))
	frame.reset_size()
	frame.size.x = w
	var h := frame.get_combined_minimum_size().y
	frame.size.y = h
	if Layout.phone:
		match phone_style:
			PhoneStyle.FULL:
				frame.position = Vector2(0.0, minf(0.0, end - h))   # (higher than the screen: its foot is what shows)
			PhoneStyle.DROPDOWN:
				frame.position = Vector2(vp.x - w - 8.0 - ins.z, 58.0 + ins.y)
			PhoneStyle.BOTTOM:
				frame.position = Vector2(vp.x - w - 8.0 - ins.z, minf(8.0 + ins.y, foot - 8.0 - h)) if Layout.landscape \
					else Vector2(8.0 + ins.x, foot - 8.0 - h)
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


# --- over a phone's keyboard ----------------------------------------------------------------------------------------

func _on_focus(_to: Control) -> void:
	if Layout.keyboard > 0.0:   # on to the next field
		_over_keyboard()


## The keyboard moved, or the person went on to another field. What stood over the panel's foot stays there when the foot
## moves with its field: the last words of a thread over the reply to them.
func _over_keyboard() -> void:
	if frame == null or _closing or not is_inside_tree():
		return
	var field := _field()
	var was := _foot_typing
	_foot_typing = Layout.keyboard > 0.0 and field != null and footer.is_ancestor_of(field)
	var edge := _scroll.scroll_vertical + _scroll.size.y if was or _foot_typing else INF
	_style()
	_lay()
	_find_field(edge)


## The text field of this panel that a person types in, or null.
func _field() -> Control:
	var f := get_viewport().gui_get_focus_owner()
	return f if (f is LineEdit or f is TextEdit) and frame.is_ancestor_of(f) else null


## What has to be in sight with `field`: the first and the last of it. A field in a row, or in a bar of its own (a message
## with its count and Send), shows with all of that; one that stands alone in the panel, with what comes next, unless the
## panel has a foot: what sends it is there.
func _with(field: Control) -> Array[Control]:
	var c := field.get_parent_control() if field.get_parent() is SpinBox else field
	var box := c.get_parent_control()
	if box != body and box != footer:
		return [box, box]
	if box == body and footer.visible:
		return [c, c]
	for i in range(c.get_index() + 1, box.get_child_count()):
		if (box.get_child(i) as Control).visible:
			return [c, box.get_child(i)]
	return [c, c]


## Makes the panel lower than its content while the keyboard is open, so that the field and what stands with it fit into
## `max_h`: without its title, then without the field's further lines. Says the least height for the body.
func _make_room(max_h: float) -> float:
	if _low != null and is_instance_valid(_low):
		_low.custom_minimum_size.y = _low_from
	_low = null
	_top.visible = true
	var field := _field() if Layout.keyboard > 0.0 else null
	if field == null:
		return 80.0
	var ends := _with(field)
	var need := ends[0].get_combined_minimum_size().y
	if ends[1] != ends[0]:
		need += ends[1].get_combined_minimum_size().y + (ends[0].get_parent() as BoxContainer).get_theme_constant("separation")
	var inside := _scroll.is_ancestor_of(field)
	var least := need + 2.0 if inside else 0.0   # (the list scrolls by whole points)
	var chrome := frame.get_combined_minimum_size().y - _scroll.get_combined_minimum_size().y
	if chrome + least > max_h:
		chrome -= _top.get_combined_minimum_size().y + (_top.get_parent() as BoxContainer).get_theme_constant("separation")
		_top.visible = false
	var over := (chrome + least if inside else need + frame.get_theme_stylebox("panel").get_margin(SIDE_BOTTOM)) - max_h
	if over > 0.0 and field is TextEdit:
		_low = field
		_low_from = _low.custom_minimum_size.y
		_low.custom_minimum_size.y = maxf(minf(LEAST_FIELD, _low_from), _low_from - over)
		least = maxf(0.0, least - _low_from + _low.custom_minimum_size.y)
	return least


## Once the panel has its new size: scrolls the body to the field, or (one in the foot is in sight by itself) so that the
## body's line `edge` is the last over the foot (INF: leaves it as it is).
func _find_field(edge: float) -> void:
	await get_tree().process_frame
	var field := _field() if is_inside_tree() and Layout.keyboard > 0.0 else null
	if field is TextEdit:
		(field as TextEdit).adjust_viewport_to_caret()   # the line being written, in a field that got lower
	if field == null or not _scroll.is_ancestor_of(field):
		if edge < INF:
			_scroll.scroll_vertical = int(edge - _scroll.size.y)
		return
	var ends := _with(field)
	var to_body := body.get_global_transform().affine_inverse()
	var from := (to_body * ends[0].global_position).y
	var to := (to_body * ends[1].global_position).y + ends[1].size.y
	if to - from > _scroll.size.y:   # no room for all of it: from the field's first line on
		from = (to_body * field.global_position).y
		to = from + _scroll.size.y
	_scroll.scroll_vertical = int(clampf(_scroll.scroll_vertical, ceilf(to - _scroll.size.y), floorf(from)))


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
			Vector4(14.0 + ins.x, 8.0 + ins.y, 14.0 + ins.z, 12.0 + (ins.w if Layout.keyboard <= 0.0 else 0.0))))
	else:
		frame.remove_theme_stylebox_override("panel")
	# a phone: a row too wide for the screen scrolls inside the panel instead of pushing the panel off the screen
	_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER if Layout.phone \
		else ScrollContainer.SCROLL_MODE_DISABLED
	_square(_x)


## A panel's small button (the close button) for the layout: a 44-point square box on a phone, its bare sign elsewhere.
static func _square(b: Button) -> void:
	if Layout.phone:
		b.custom_minimum_size = Vector2(44, 44)
		for st: String in ["normal", "hover", "pressed", "focus"]:
			b.add_theme_stylebox_override(st, Ui.box(Ui.BUTTON.lightened(0.08) if st == "hover" else Ui.BUTTON, 12))
		b.add_theme_color_override("font_color", Color.WHITE)
	else:
		b.custom_minimum_size = Vector2.ZERO
		for st: String in ["normal", "hover", "pressed", "focus"]:
			b.remove_theme_stylebox_override(st)
		b.remove_theme_color_override("font_color")


# --- small parts the panels share --------------------------------------------------------------------------------

## A section caption ("WAITING ON YOU").
static func caption(text: String) -> Label:
	var l := Ui.label(Hebrew.say(text).to_upper(), "Caption")
	l.custom_minimum_size.y = 18
	return l


## A quiet line for an empty list.
static func none(text: String) -> Label:
	var l := Ui.label(text, "Muted", true)
	l.add_theme_color_override("font_color", Ui.DIM)
	return l


## Whether `n` is on the screen in its panel: in the tree, not on its way out, and its panel is not closing (a bar
## whose action's answer comes then is no place to say how it went: the HUD's toast says it).
static func shows(n: Node) -> bool:
	if not n.is_inside_tree() or n.is_queued_for_deletion():
		return false
	var p: Node = n.get_parent()
	while p != null and not (p is Sheet):
		p = p.get_parent()
	return p == null or not (p as Sheet).is_closing()


## A row: a box with a horizontal line of parts; click: optional, makes the row a button.
static func row(parts: Array, hot := false, click: Callable = Callable()) -> Control:
	var h := Ui.hbox(8)
	for p: Control in parts:
		h.add_child(p)
	var box := Ui.panel("RowHot" if hot else "Row", h)
	if click.is_valid():
		on_tap(box, click)
	return box


## Makes a box a button, in a list too (SwipeList): a mouse's click calls `click` as its button goes down, a finger's tap
## as it lifts where it came down. A finger that moved on (it scrolls the list) or that the system took away (Android's
## swipe for Back starts as one) calls nothing, and a press on a button or a field inside the box is theirs.
static func on_tap(box: Control, click: Callable) -> void:
	box.mouse_filter = Control.MOUSE_FILTER_PASS
	box.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	var down := [Vector2.INF]   # where the finger came down
	box.gui_input.connect(func(e: InputEvent) -> void:
		var mb := e as InputEventMouseButton
		if mb == null or mb.button_index != MOUSE_BUTTON_LEFT:
			return
		var came: Vector2 = down[0]
		down[0] = Vector2.INF
		if mb.pressed and SwipeList.taken(box, mb.global_position):
			return
		if mb.pressed and mb.device == InputEvent.DEVICE_ID_EMULATION:
			down[0] = mb.global_position
		elif mb.pressed or not mb.canceled and came.distance_to(mb.global_position) < SwipeList.SLOP:
			click.call())
