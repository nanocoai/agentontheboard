# SPDX-License-Identifier: Apache-2.0
extends Control
## Full-window venue picker for the bundled worlds. The hub creates shared worlds.
## Leave the connection screen in charge of links, accounts and the browser.

signal play(entry: Dictionary)
signal kickoff(kind: String)
signal garden
signal back

const Library := preload("res://app/worlds/world_library.gd")
const PAPER := Color("f9faf6")
const MUTED := Color("c0ccdc")
const INK := Color("0a121e")
const MINT := Color("84f4c7")
const GLASS := Color(0.065, 0.106, 0.17, 0.87)

var book := Library.new()
var selected := "skyline"
var hub := ""
var _list: SwipeList
var _canvas: Control
var _photo: TextureRect
var _shade: TextureRect
var _edge: TextureRect
var _banner: Label
var _badge: Label
var _title: Label
var _summary: Label
var _cta: Button
var _kick: Button
var _new: Button
var _exit: Button
var _saved: Button
var _angle: Button
var _near := false
var _section: Label
var _guide: Label
var _cards := {}
var _textures := {}
var _modal: Control
var _sheet: SwipeList
var _dialog: PanelContainer
var _before: Control
var _name_input: LineEdit
var _nick: LineEdit
var _error: Label
var _motion: Tween
var _busy := false
var opening: Office
var _bar: ProgressBar
var _since := 0
var _ended := false


func _ready() -> void:
	name = "WorldGallery"
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	var base := ColorRect.new()
	base.color = INK
	base.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	add_child(base)
	if opening != null:
		_cover()
		return
	set_process(false)
	_list = SwipeList.new()
	_list.name = "Scroll"
	_list.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	_list.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_list.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER
	_list.follow_focus = true
	_list.add_theme_stylebox_override("panel", StyleBoxEmpty.new())
	add_child(_list)
	_canvas = Control.new()
	_canvas.size_flags_horizontal = SIZE_EXPAND_FILL
	_canvas.size_flags_vertical = SIZE_EXPAND_FILL
	_list.add_child(_canvas)
	_photo = _picture(_canvas)
	_shade = _gradient(Vector2.RIGHT, [0.0, 0.22, 0.54, 0.94], [0.94, 0.78, 0.17, 0.02])
	_edge = _gradient(Vector2.DOWN, [0.0, 0.24, 0.51, 0.8, 1.0], [0.69, 0.0, 0.08, 0.76, 1.0])
	_banner = _label(_canvas, "Explore worlds", 30)
	_exit = _button(_canvas, "Connect", "Connect", go_back)
	_saved = _button(_canvas, "Saved", "Saved", _saved_worlds)
	_badge = _label(_canvas, "", 16, MINT)
	_title = _label(_canvas, "", 78)
	_summary = _label(_canvas, "", 23, PAPER, 550)
	_summary.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_cta = _button(_canvas, "Play", "Play", _play, true)
	_kick = _button(_canvas, "Kickoff", "Play 4v4", func() -> void:
		if not _busy and _modal == null and selected in ["summit", "soccer"]:
			kickoff.emit(selected), true)
	_new = _button(_canvas, "Create", "Create world", _create)
	_angle = _button(_canvas, "Detail", "Meet the players", _change_view)
	_section = _label(_canvas, "All worlds", 21)
	_guide = _label(_canvas, "", 16, MUTED, 600)
	_guide.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	for kind: String in Library.VENUES:
		if not Library.available(kind):
			continue
		var file := Library.art(kind)
		if ResourceLoader.exists(file):
			_textures[kind] = load(file)
		_card(kind)
	if not _cards.has(selected):
		selected = "office"
	_saved.visible = not book.saved().is_empty()
	resized.connect(_fit)
	Layout.changed.connect(_fit)
	Layout.keyboard_moved.connect(_fit)
	_select(selected, false)
	_fit()
	_fit.call_deferred()


func _label(parent: Node, words: String, points: int, color := PAPER, weight := 820) -> Label:
	var l := Label.new()
	l.text = words
	l.mouse_filter = MOUSE_FILTER_IGNORE
	l.add_theme_color_override("font_color", color)
	l.add_theme_font_override("font", Ui.font(weight, true))
	l.add_theme_font_size_override("font_size", points)
	l.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	parent.add_child(l)
	return l


func _button(parent: Node, id: String, words: String, tap: Callable, primary := false) -> Button:
	var b := Button.new()
	b.name = id
	b.text = words
	b.mouse_default_cursor_shape = CURSOR_POINTING_HAND
	b.add_theme_font_override("font", Ui.font(770, true))
	b.add_theme_font_size_override("font_size", 18)
	b.custom_minimum_size = Vector2(0, 46)
	b.clip_text = true
	_dress_button(b, primary)
	b.pressed.connect(tap)
	parent.add_child(b)
	return b


func _dress_button(b: Button, primary: bool) -> void:
	for key: String in ["normal", "hover", "pressed", "disabled"]:
		var c := MINT if primary else GLASS
		if key == "hover":
			c = c.lightened(0.14)
		if key == "pressed":
			c = c.darkened(0.1)
		b.add_theme_stylebox_override(key, Ui.box(c, 15, Color(PAPER, 0.25), 0 if primary else 1, Vector4(9, 4, 9, 4)))
		var text_color := INK if primary else PAPER
		b.add_theme_color_override("font_color" if key == "normal" else "font_" + key + "_color", text_color)
		b.add_theme_color_override("font_focus_color", text_color)
	b.add_theme_stylebox_override("focus", Ui.box(Color.TRANSPARENT, 15, Color("ffe488"), 3))


func _picture(parent: Control) -> TextureRect:
	var image := TextureRect.new()
	image.mouse_filter = MOUSE_FILTER_IGNORE
	image.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	image.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	parent.add_child(image)
	return image


func _gradient(axis: Vector2, stops: Array, opacity: Array) -> TextureRect:
	var mask := _picture(_canvas)
	var texture := GradientTexture2D.new()
	texture.fill_to = axis
	texture.width = 512 if axis == Vector2.RIGHT else 1
	texture.height = 512 if axis == Vector2.DOWN else 1
	texture.gradient = Gradient.new()
	texture.gradient.offsets = PackedFloat32Array(stops)
	var colors := PackedColorArray()
	for a: float in opacity:
		colors.append(Color(INK, a))
	texture.gradient.colors = colors
	mask.stretch_mode = TextureRect.STRETCH_SCALE
	mask.texture = texture
	return mask


func _card(kind: String) -> void:
	var b := _button(_canvas, "Pick_" + kind, "", _select.bind(kind))
	b.toggle_mode = true
	b.tooltip_text = Library.VENUES[kind].name
	b.accessibility_name = b.tooltip_text
	b.add_theme_stylebox_override("normal", Ui.box(Color("1b2a3e"), 16, Color(PAPER, 0.23), 1))
	b.add_theme_stylebox_override("hover", Ui.box(Color("30435a"), 16, PAPER, 2))
	b.add_theme_stylebox_override("pressed", Ui.box(MINT, 16))
	b.add_theme_stylebox_override("hover_pressed", Ui.box(MINT.lightened(0.13), 16))
	var clip := Panel.new()
	clip.mouse_filter = MOUSE_FILTER_IGNORE
	clip.add_theme_stylebox_override("panel", Ui.box(Color.WHITE, 12))
	clip.clip_children = CanvasItem.CLIP_CHILDREN_ONLY
	b.add_child(clip)
	var photo := _picture(clip)
	photo.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	photo.texture = _textures.get(kind)
	var title := _label(b, Library.VENUES[kind].name, 17)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_cards[kind] = {"button": b, "title": title, "clip": clip}


func _select(kind: String, animate := true) -> void:
	if _busy or not _cards.has(kind):
		return
	var changed := selected != kind
	selected = kind
	var entry: Dictionary = Library.VENUES[kind]
	_photo.texture = _textures.get(kind)
	_near = false
	var path := Library.detail(kind)
	_angle.visible = not path.is_empty() and ResourceLoader.exists(path)
	_angle.text = "Meet the team" if kind == "skyline" else ("Meet Poppy" if kind == "garden" else "Meet the players")
	_badge.text = entry.label
	_title.text = entry.name
	_summary.text = entry.text
	_new.visible = kind != "garden"
	_kick.visible = kind in ["summit", "soccer"]
	_dress_button(_cta, not _kick.visible)
	_guide.text = "%d  /  %d" % [_cards.keys().find(kind) + 1, _cards.size()]
	for key: String in _cards:
		var card: Dictionary = _cards[key]
		card.button.set_pressed_no_signal(key == kind)
		card.title.add_theme_color_override("font_color", INK if key == kind else PAPER)
	_list.scroll_vertical = 0
	_fit()
	if changed and animate:
		_reveal()


func _change_view() -> void:
	if _busy or _modal != null:
		return
	if _near:
		_select(selected, false)
	else:
		var path := Library.detail(selected)
		if path.is_empty() or not ResourceLoader.exists(path):
			return
		_near = true
		_angle.text = "Wide view"
		_photo.texture = load(path)
		_fit()
	_reveal()


func _reveal() -> void:
	if not Layout.less_motion.call():
		if _motion != null:
			_motion.kill()
		_photo.modulate.a = 0.55
		_motion = create_tween().set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
		_motion.tween_property(_photo, "modulate:a", 1.0, 0.32)


func _place(c: Control, x: float, y: float, w: float, h: float, font := 0) -> void:
	if font:
		c.add_theme_font_size_override("font_size", font)
	c.position = Vector2(roundf(x), roundf(y))
	c.size = Vector2(maxf(0.0, roundf(w)), maxf(0.0, roundf(h)))


func _fit() -> void:
	if not is_inside_tree() or _cards.is_empty() or size.x < 1:
		return
	var edge := Layout.insets
	var w := size.x - edge.x - edge.z
	var h := size.y - edge.y - edge.w
	var compact := w < 900 or h < 580
	var narrow := w < 510 or (w < 620 and h > 408)
	var tiny := w < 370
	var pad := (10 if w < 285 else 16) if narrow else (26 if compact else 64)
	var x := edge.x + pad
	var inside := w - pad * 2
	var gap := 10 if compact else 15
	var cols := (1 if w < 285 else 2) if narrow else (4 if w < 1320 or h < 580 else _cards.size())
	var rows := ceili(_cards.size() / float(cols))
	var cw := floorf((inside - (cols - 1) * gap) / cols)
	var frame := clampf(cw * 0.58, 70.0, 148.0)
	var ch := frame + (37 if compact else 47)
	var header := edge.y + (12 if compact else 28)
	var deck := rows * ch + (rows - 1) * gap
	# On a phone the image and title have separate space. Show both players even in a close-up.
	var photo_y := header + 54 if narrow else 0.0
	var photo_h := minf(size.x * 9.0 / 16.0, maxf(90.0, h - 254.0))
	var caption := h >= 462 and w >= 272
	var split := edge.y + maxf(282 if compact else 468, h - deck - (68 if compact else 104))
	if narrow:
		split = photo_y + photo_h + (232 if caption else 154)
	var y := split + (42 if compact else 54)
	var art_h := photo_h if narrow else split + 60
	var button_y := split - (68 if compact else 103)
	var copy_w := minf(inside, 535 if not compact else 415)
	_canvas.custom_minimum_size = Vector2(0, maxf(size.y, y + deck + edge.w + pad * 0.62))
	_place(_photo, 0, photo_y, size.x, art_h)
	_shade.visible = not narrow
	_shade.modulate.a = 0.76 if _near else 1.0
	_place(_shade, 0, 0, size.x, art_h)
	_edge.visible = not narrow
	_place(_edge, 0, 0, size.x, art_h)
	var header_w := 85 if compact else 128
	_place(_exit, x + inside - header_w, header, header_w, 46, 15 if compact else 18)
	_place(_saved, x + inside - 2 * header_w - 8, header, header_w, 46, 15 if compact else 18)
	var space := inside - header_w - 10 - (header_w + 8 if _saved.visible else 0)
	_banner.visible = space >= 72
	_banner.text = "Worlds" if space < 200 else "Explore worlds"
	_place(_banner, x, header, space, 46, 20 if compact else 28)
	var word_size := (57 if _near else 76) if not compact else (36 if narrow else 45)
	var font := _title.get_theme_font("font")
	word_size = mini(word_size, floori(word_size * (inside if narrow else copy_w + 72) / maxf(1, font.get_string_size(_title.text, HORIZONTAL_ALIGNMENT_LEFT, -1, word_size).x)))
	var summary_h := 78 if narrow else (57 if compact else 108)
	_summary.visible = caption if narrow else h >= 410 and not _near
	var title_y := button_y - (summary_h if _summary.visible else 12) - word_size * 1.35
	_badge.visible = w >= 275
	_place(_badge, x + 2, title_y - (25 if compact else 33), copy_w, 25, 14 if compact else 17)
	_place(_title, x, title_y, inside if narrow else copy_w + 72, word_size * 1.31, word_size)
	_place(_summary, x, title_y + word_size * 1.31 + 3, copy_w, summary_h - 12, 15 if compact else 22)
	var button_w := floorf(minf((inside - gap) * 0.5, inside if narrow else (147 if compact else 193)))
	if not _busy:
		_cta.text = "Open gardens" if selected == "garden" else ("Play" if button_w < 100 else "Play now")
	_new.text = "Create" if button_w < 121 else "Create world"
	_place(_cta, x, button_y, inside if selected == "garden" and narrow else button_w, 48 if compact else 60, 15 if compact else 21)
	_place(_new, x + button_w + gap, button_y, button_w, 48 if compact else 60, 15 if compact else 20)
	var used := button_w * 2 + gap
	if _kick.visible:
		# Skip the whole clubhouse load on a phone when all you want is a quick game.
		var cell := floorf(minf((inside - gap*2) / 3.0, 149.0 if compact else 189.0))
		var tall := 48.0 if compact else 60.0
		var points := (14 if cell < 105 else 16) if compact else 20
		_cta.text = "Club" if cell < 115 else "Enter club"
		_new.text = "Create" if cell < 130 else "Create world"
		_kick.text = "4v4" if cell < 86 else "Play 4v4"
		_place(_kick, x, button_y, cell, tall, points)
		_place(_cta, x + cell + gap, button_y, cell, tall, points)
		_place(_new, x + 2.0 * (cell + gap), button_y, cell, tall, points)
		used = cell * 3.0 + gap * 2.0
	var angle_w := 151 if compact else 195
	if narrow:
		_place(_angle, x + inside - angle_w, photo_y + art_h - 20, angle_w, 46, 15)
	elif inside - used < angle_w + 8:
		_place(_angle, x + inside - angle_w, header + 54, angle_w, 46, 15)
	else:
		_place(_angle, x + inside - angle_w, button_y + (1 if compact else 7), angle_w, 46, 15 if compact else 18)
	_place(_section, x, split, inside - 70, 32, 16 if compact else 22)
	_place(_guide, x + inside - 68, split, 68, 32, 14 if compact else 17)
	var i := 0
	for card: Dictionary in _cards.values():
		_place(card.button, x + (i % cols) * (cw + gap), y + floorf(i / float(cols)) * (ch + gap), cw, ch)
		_place(card.clip, 4, 4, cw - 8, frame)
		_place(card.title, 4, frame + 2, cw - 8, ch - frame - 2, 13 if tiny else (15 if compact or cw < 160 else 17))
		i += 1
	if _modal != null:
		_place(_sheet, x, edge.y + 10, inside, maxf(1.0, h - Layout.keyboard - 20))
		_dialog.custom_minimum_size.x = minf(inside, 470)


func _show_dialog(words: String) -> VBoxContainer:
	_before = get_viewport().gui_get_focus_owner()
	_list.process_mode = Node.PROCESS_MODE_DISABLED
	var veil := ColorRect.new()
	veil.name = "Dialog"
	veil.color = Color(INK, 0.80)
	veil.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	add_child(veil)
	_modal = veil
	_sheet = SwipeList.new()
	_sheet.follow_focus = true
	_sheet.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_sheet.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER
	_sheet.add_theme_stylebox_override("panel", StyleBoxEmpty.new())
	veil.add_child(_sheet)
	var center := CenterContainer.new()
	center.size_flags_horizontal = SIZE_EXPAND_FILL
	center.size_flags_vertical = SIZE_EXPAND_FILL
	_sheet.add_child(center)
	_dialog = PanelContainer.new()
	var pad := 16 if size.x < 480 else 26
	_dialog.add_theme_stylebox_override("panel", Ui.box(Color("132337"), 22, Color(PAPER, 0.24), 1, Vector4(pad, pad, pad, pad)))
	center.add_child(_dialog)
	var stack := VBoxContainer.new()
	stack.add_theme_constant_override("separation", 12)
	_dialog.add_child(stack)
	_label(stack, words, 26)
	_fit()
	return stack


func _note(stack: VBoxContainer, words: String, color := MUTED) -> Label:
	var line := _label(stack, words, 16, color, 520)
	line.text_overrun_behavior = TextServer.OVERRUN_NO_TRIMMING
	line.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	return line


func _field(stack: VBoxContainer, id: String, caption: String, fallback: String, limit: int) -> LineEdit:
	_label(stack, caption, 16)
	var entry := LineEdit.new()
	entry.name = id
	entry.placeholder_text = fallback
	entry.accessibility_name = caption
	entry.max_length = limit
	entry.custom_minimum_size = Vector2(0, 48)
	entry.add_theme_color_override("font_color", PAPER)
	entry.add_theme_color_override("font_placeholder_color", MUTED)
	entry.add_theme_color_override("caret_color", MINT)
	entry.add_theme_stylebox_override("normal", Ui.box(INK, 12, Color(PAPER, 0.25), 1, Vector4(12, 5, 12, 5)))
	entry.add_theme_stylebox_override("focus", Ui.box(Color.TRANSPARENT, 12, MINT, 2))
	entry.add_theme_font_size_override("font_size", 18)
	entry.add_theme_font_override("font", Ui.font(660, true))
	stack.add_child(entry)
	return entry


func _create() -> void:
	if _busy or _modal != null or selected == "garden":
		return
	var stack := _show_dialog("Create a world")
	_label(stack, Library.VENUES[selected].name, 19, MINT)
	_name_input = _field(stack, "WorldName", "World name", Library.VENUES[selected].name, 32)
	_nick = _field(stack, "Nickname", "Your nickname", "Use the current player", 18)
	_name_input.text_submitted.connect(func(_text: String) -> void: _nick.grab_focus())
	_nick.text_submitted.connect(func(_text: String) -> void: _confirm())
	_note(stack, "Names save on this device. The game starts fresh each time you visit.")
	_error = _note(stack, "", Color("ffb48b"))
	_error.hide()
	_button(stack, "Confirm", "Create & play", _confirm, true)
	if not hub.is_empty() and not Bench.args.has("tv") and Library.VENUES[selected].base != "school":
		var page := hub
		if hub.trim_suffix("/") == "https://app.agentontheboard.dev":
			page = hub.trim_suffix("/") + "/new?theme=" + selected
		var online := _button(stack, "Online", "Create online in browser", ConnectScreen.browse.bind(page))
		online.tooltip_text = page
	_button(stack, "Cancel", "Cancel", go_back)
	if not Layout.phone:
		_name_input.grab_focus.call_deferred()


func _confirm() -> void:
	if _busy or _modal == null or _name_input == null:
		return
	var entry := Library.make(selected, _name_input.text, _nick.text)
	if book.save(entry) != OK:
		_error.text = "Could not save this world. Check your device storage or use Play now."
		_error.show()
		return
	_saved.show()
	_enter(entry)


func _saved_worlds() -> void:
	if _busy or _modal != null:
		return
	var stack := _show_dialog("Saved on this device")
	_note(stack, "Pick a world to start a new visit.")
	var done := _button(stack, "Close", "Back to worlds", go_back)
	for entry: Dictionary in book.saved():
		var kind := String(entry.kind)
		_label(stack, Library.VENUES[kind].name, 16, MINT)
		var title := String(entry.title)
		if not entry.player.is_empty():
			title += "  ·  " + entry.player
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 8)
		stack.add_child(row)
		var launch := _button(row, "Visit_" + kind, title, _enter.bind(entry))
		launch.size_flags_horizontal = SIZE_EXPAND_FILL
		launch.tooltip_text = title
		launch.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
		var remove := _button(row, "Forget_" + kind, "Remove", _ask_remove.bind(entry))
		remove.accessibility_name = "Remove " + title
		remove.add_theme_font_size_override("font_size", 14)
		remove.custom_minimum_size.x = 80
	done.grab_focus.call_deferred()


func _ask_remove(entry: Dictionary) -> void:
	_close_dialog()
	var stack := _show_dialog("Remove this world?")
	_note(stack, "Remove “%s” from Saved on this device? Shared worlds and gardens stay as they are." % entry.title)
	var keep := _button(stack, "KeepWorld", "Keep world", func() -> void:
		_close_dialog()
		_saved_worlds(), true)
	_error = _note(stack, "", Color("ffb48b"))
	_error.hide()
	_button(stack, "RemoveWorld", "Remove from Saved", func() -> void:
		if book.forget(entry) != OK:
			_error.text = "Could not update your saved worlds."
			_error.show()
			return
		_close_dialog()
		_saved.visible = not book.saved().is_empty()
		_fit()
		if _saved.visible:
			_saved_worlds()
		else:
			_cta.grab_focus())
	keep.grab_focus.call_deferred()


func _play() -> void:
	if _busy or _modal != null:
		return
	if selected == "garden":
		garden.emit()
	else:
		_enter(Library.make(selected))


func _enter(entry: Dictionary) -> void:
	if _busy or entry.is_empty():
		return
	_close_dialog()
	_select(entry.kind, false)
	_busy = true
	_cta.text = "Opening…"
	_kick.hide()
	_new.hide()
	_saved.hide()
	_exit.hide()
	_angle.hide()
	play.emit(entry)


func _close_dialog() -> void:
	if _modal == null:
		return
	_modal.hide()
	_modal.queue_free()
	_modal = null
	_name_input = null
	_list.process_mode = Node.PROCESS_MODE_INHERIT
	if is_instance_valid(_before):
		_before.grab_focus()
	_fit()


func go_back() -> void:
	if _busy:
		return
	if _modal != null:
		_close_dialog()
	else:
		back.emit()


func _unhandled_input(event: InputEvent) -> void:
	if not event.is_action_pressed("ui_cancel") or is_queued_for_deletion():
		return
	if _bar != null:
		# Esc and Android Back do the same as the button on the loading screen.
		if not _exit.disabled:
			get_viewport().set_input_as_handled()
			back.emit()
		return
	get_viewport().set_input_as_handled()
	go_back()



## The same view stays in place during a first visit. The screen follows the floor and cast loads.
## The back button remains available, even when a graphics driver takes a long time to compile.
func _cover() -> void:
	name = "OpeningWorld"
	_busy = true
	_since = Time.get_ticks_msec()
	_canvas = Control.new()
	_canvas.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	add_child(_canvas)
	_photo = _picture(_canvas)
	var file := Library.art(selected)
	if ResourceLoader.exists(file):
		_photo.texture = load(file)
	_photo.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	_shade = _gradient(Vector2.DOWN, [0.0, 0.3, 0.55, 1.0], [0.54, 0.03, 0.41, 0.98])
	_shade.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	_badge = _label(_canvas, Library.VENUES[selected].name.to_upper(), 17, MINT)
	_title = _label(_canvas, OfficePeek.clean_name(Feed.office().get("name", "")), 54)
	if _badge.text == _title.text.to_upper():
		_badge.text = Library.VENUES[selected].label
	_summary = _label(_canvas, "Preparing the view…", 19, PAPER, 610)
	_bar = ProgressBar.new()
	_bar.show_percentage = false
	_bar.max_value = 1.0
	_bar.step = 0.001
	_bar.add_theme_stylebox_override("background", Ui.box(Color(PAPER, 0.23), 5))
	_bar.add_theme_stylebox_override("fill", Ui.box(MINT, 5))
	_canvas.add_child(_bar)
	_exit = _button(_canvas, "Back", "Back to worlds", back.emit)
	resized.connect(_fit_cover)
	Layout.changed.connect(_fit_cover)
	_fit_cover()
	opening.people_ready.connect(_complete, CONNECT_ONE_SHOT)
	if opening.people_in():
		_complete()


func _fit_cover() -> void:
	var edge := Layout.insets
	var small := size.x < 760 or size.y < 500
	var pad := 20.0 if small else 62.0
	var x := pad + edge.x
	var w := size.x - x - edge.z - pad
	var y := size.y - edge.w - pad
	var points := 32 if small else 58
	_place(_exit, x, edge.y + pad * 0.58, 149 if small else 178, 46, 15 if small else 18)
	_place(_badge, x, y - (137 if small else 195), w, 24, 14 if small else 17)
	_place(_title, x, y - (111 if small else 165), w, points * 1.4, points)
	_place(_summary, x, y - (63 if small else 75), w, 42, 15 if small else 20)
	_place(_bar, x, y - 10, minf(565, w), 10)


func _process(delta: float) -> void:
	if not is_instance_valid(opening):
		queue_free()
		return
	var drawn := opening.characters.size()
	var people := maxi(1, Feed.snapshot.get("people", []).size())
	var ground := clampf(opening.opening_done / Office.GROUND_IN, 0.0, 1.0)
	var aim := 0.06 + 0.6 * ground + 0.3 * minf(1.0, float(drawn) / people)
	_bar.value = maxf(_bar.value, lerpf(_bar.value, aim, 1.0 - exp(-delta * 5.0)))
	var seconds := (Time.get_ticks_msec() - _since) / 1000.0
	if drawn:
		_summary.text = "Meeting the team…"
	elif seconds > 8.0:
		_summary.text = "First visit · Preparing graphics…"
	elif ground > 0.0:
		_summary.text = "Getting everyone ready…"
	if seconds > 240:
		# Keep the normal HUD and its menu usable when a model is slow or fails to load.
		queue_free()


func _complete() -> void:
	if _ended:
		return
	_ended = true
	set_process(false)
	_bar.value = 1.0
	_summary.text = "Welcome!"
	_exit.disabled = true
	if Layout.less_motion.call():
		queue_free()
		return
	var fade := create_tween()
	fade.tween_interval(0.14)
	fade.tween_property(self, "modulate:a", 0.0, 0.34).set_trans(Tween.TRANS_SINE)
	fade.tween_callback(queue_free)
