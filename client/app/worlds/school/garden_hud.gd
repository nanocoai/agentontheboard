# SPDX-License-Identifier: Apache-2.0
extends SchoolHud
## Garden play overlays the regular school panels. In a shared classroom the board stays primary.
## A teacher or student can play the butterfly activities on this device and return to class at any time.

const Art := preload("res://app/worlds/school/garden_ui.gd")
const Book := preload("res://app/worlds/school/garden_book.gd")
const Game := preload("res://app/worlds/school/garden_play.gd")
const Shapes := preload("res://app/worlds/school/garden_art.gd")

var game: Game
var _controls: Control
var _targets: Array[Control] = []
var _tray: PanelContainer
var _light_button: Button
var _phone_start: Button
var _message: Label
var _time_left := 0.0
var _bound := false


func _ready() -> void:
	super()
	if office is SchoolWorld:
		var w := office as SchoolWorld
		if w.garden_play != null and w.garden_play.ready_to_play:
			_bind()
		else:
			w.crowd_ready.connect(_bind, CONNECT_ONE_SHOT)
	root.get_viewport().size_changed.connect(_layout_later)
	Layout.changed.connect(_layout_later)


func _bind() -> void:
	game = (office as SchoolWorld).garden_play
	if game == null:
		return
	game.changed.connect(_rebuild)
	game.note.connect(_tell)
	_bound = true
	_rebuild()


func _layout_later() -> void:
	if _bound:
		_rebuild.call_deferred()


func language_changed() -> void:
	super()
	_rebuild()


func _intro() -> void:
	if live:
		super()


func first_steps(kept: Dictionary) -> Array[Dictionary]:
	if live:
		return super(kept)
	return []


func _help_shows() -> bool:
	return live and (game == null or not game.enabled) and super()


func _tell(words: String) -> void:
	_time_left = 0.0 if words.is_empty() else 3.2
	if _message != null:
		_message.text = words
		_message.visible = _time_left > 0.0


func _process(delta: float) -> void:
	super(delta)
	if not _bound or not is_instance_valid(game) or not is_instance_valid(_controls):
		return
	_controls.visible = not _tv and panel_kind().is_empty()
	if is_instance_valid(_phone_start):
		_phone_start.visible = _controls.visible
	if not game.enabled or not _controls.visible:
		return
	var light_label := "Day" if game.is_evening() else "Dusk"
	if _light_button.text != light_label:
		_light_button.text = light_label
	if _message != null:
		_time_left = maxf(_time_left - delta, 0.0)
		_message.visible = _time_left > 0
		_message.modulate.a = clampf(_time_left * 4, 0, 1)
	var vp := root.size
	for marker in _targets:
		var i := int(marker.get_meta("target"))
		var at := game.point(i)
		marker.visible = Rect2(Vector2.ZERO, vp).has_point(at)
		if not marker.visible:
			continue
		# Test the projected object, then position its button. On a short landscape
		# screen a pot can be under the activity tray while its drop fits just above.
		var half := marker.size * 0.5
		var centre := at - Vector2(0, 33) if game.stage() == Game.WATER else at
		centre.x = clampf(centre.x, Layout.insets.x + half.x, vp.x - Layout.insets.z - half.x)
		var bottom := vp.y - Layout.insets.w - half.y
		if centre.x > _tray.position.x - half.x and centre.x < _tray.get_rect().end.x + half.x:
			bottom = minf(bottom, _tray.position.y - half.y - 4.0)
		centre.y = clampf(centre.y, Layout.insets.y + 72.0 + half.y, bottom)
		marker.position = (centre - half).round()


func set_tv(on: bool) -> void:
	super(on)
	if _bound:
		_rebuild()


func _ordinary(on: bool) -> void:
	_top_left.visible = on
	_top_right.visible = on and not _tv
	_bottom_plate.visible = on and not _tv
	_mid.visible = on
	ticker.visible = on
	_help.visible = on and _help_shows()


func _rebuild() -> void:
	if not _bound or not is_inside_tree() or not is_instance_valid(game):
		return
	var saying := _message.text if is_instance_valid(_message) and _time_left > 0 else ""
	_message = null
	if is_instance_valid(_phone_start):
		_phone_start.hide()
		_phone_start.queue_free()
		_phone_start = null
	if is_instance_valid(_controls):
		_controls.hide()
		_controls.queue_free()
	_controls = Control.new()
	_controls.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_controls.name = "GardenPlay"
	_controls.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_controls.visible = not _tv and panel_kind().is_empty()
	root.add_child(_controls)
	_targets.clear()
	_ordinary(not game.enabled or _tv)
	if not game.enabled:
		var start := Art.button("Butterflies", _start_game, true)
		start.name = "PlayGarden"
		if Layout.phone:
			# The first steps, hints and board already share the bottom of a phone.
			# Follow the classroom cards so a new task can change their height.
			start.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
			_phone_start = start
			start.visible = _controls.visible
			_top_left.add_child(start)
			return
		_controls.add_child(start)
		start.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT, Control.PRESET_MODE_MINSIZE)
		start.position += Vector2(Layout.insets.x + 12, -Layout.insets.w - 84)
		return
	var vp := root.get_viewport_rect().size
	var small := vp.x - Layout.insets.x - Layout.insets.z < 710
	var low := vp.y < 515
	var top := Ui.hbox(8)
	top.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_controls.add_child(top)
	top.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	top.grow_vertical = Control.GROW_DIRECTION_END
	top.offset_top = Layout.insets.y + (8 if low else 14)
	top.offset_bottom = top.offset_top + 1
	top.offset_left = Layout.insets.x + 12
	top.offset_right = -Layout.insets.z - 12
	_title(top, small or low)
	top.add_child(Ui.spacer())
	var controls := Art.panel(24, Vector4(5, 4, 5, 4))
	controls.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	top.add_child(controls)
	var options := Ui.hbox(4)
	controls.add_child(options)
	_light_button = Art.link("Day" if game.is_evening() else "Dusk", game.day_or_night)
	_light_button.name = "Light"
	_light_button.tooltip_text = "Change the light"
	options.add_child(_light_button)
	if Squishies.available():
		var gifts := Art.link("🎁" if small else "🎁 " + Hebrew.say("Squishies"), func() -> void:
			open_panel("shop", "squishies"))
		gifts.name = "Squishies"
		gifts.tooltip_text = Hebrew.say("Squishies")
		options.add_child(gifts)
	if not small:
		var names := Art.link("Fewer names" if game.all_names else "Names", _names)
		names.name = "Names"
		options.add_child(names)
	var menu := Art.link("Menu", func() -> void: open_panel("menu"))
	menu.name = "Settings"
	options.add_child(menu)
	var stage := game.stage()
	if stage in [Game.WATER, Game.FIND]:
		for i in 3:
			if game.active(i):
				var target := GardenTarget.new(i, stage == Game.WATER)
				target.pressed.connect(game.tap.bind(i))
				_controls.add_child(target)
				_targets.append(target)
	_lower_bar(small, low, stage)
	_message = Art.label(saying, 15 if small else 18, Art.INK)
	_message.add_theme_stylebox_override("normal", Ui.box(Art.SHELL, 16, Art.PETAL, 2, Vector4(18, 9, 18, 9), 5))
	_message.visible = not saying.is_empty()
	_message.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_message.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_message.custom_minimum_size.x = minf(450, vp.x - 36)
	_controls.add_child(_message)
	_message.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP, Control.PRESET_MODE_MINSIZE)
	_message.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_message.offset_top = top.offset_top + 72
	_message.offset_bottom = _message.offset_top + 1


func _title(top: HBoxContainer, small: bool) -> void:
	var plate := Art.panel(24, Vector4(5, 4, 14, 5))
	top.add_child(plate)
	var row := Ui.hbox(6)
	plate.add_child(row)
	var back := Art.link("‹" if small else ("Gardens" if game.local else "Class"), _back)
	back.name = "Gardens"
	back.tooltip_text = "My gardens" if game.local else "Back to class"
	if small:
		back.add_theme_font_size_override("font_size", 29)
		back.custom_minimum_size.x = 42
	row.add_child(back)
	if not small:
		row.add_child(Art.Pin.new(42))
	var col := Ui.vbox(0)
	col.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(col)
	if not small:
		var title := Art.label(Book.clean(Feed.office().get("name", Book.TITLE)), 17)
		title.clip_text = true
		title.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
		title.custom_minimum_size.x = clampf(title.get_theme_font("font").get_string_size(title.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 17).x, 120.0, 244.0)
		col.add_child(title)
	var total := Book.stars(game.page)
	var status := "%d  ★" % total if small else Hebrew.say("★  %s  ·  Round %d") % [Book.stars_text(game.page), 1 + int(game.page["round"])]
	if game.save_problem:
		status = "Not saved"
	col.add_child(Art.label(status, 16 if small else 14, Art.BERRY, 800))


func _lower_bar(small: bool, low: bool, stage: int) -> void:
	var plate := Art.panel(26, Vector4(10, 9, 10, 9))
	_tray = plate
	plate.name = "Activities"
	_controls.add_child(plate)
	var vertical := Ui.vbox(7)
	plate.add_child(vertical)
	var row := Ui.hbox(8)
	row.layout_direction = Control.LAYOUT_DIRECTION_LOCALE
	vertical.add_child(row)
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	var count := 0
	var title := ""
	match stage:
		Game.WATER:
			count = Book.count(game.page["flowers"])
			title = "Water the pots" if small else "Tap a drop to grow a flower"
		Game.PAINT:
			count = int(game.page["paint"])
			title = Hebrew.say("Paint %s") % Hebrew.say(Game.SHELLS[game.target_colour()]).to_lower()
		Game.FIND:
			count = Book.count(game.page["friends"])
			title = "Find butterflies" if small else "Tap the butterflies to make friends"
		Game.PARTY:
			title = "Garden complete!"
	if not small:
		row.add_child(Art.Pin.new(42, Shapes.COLOURS[game.target_colour()] if stage == Game.PAINT else Art.BERRY))
	var heading := Art.label(title, 15 if small else 18)
	heading.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	row.add_child(heading)
	if stage != Game.PARTY:
		row.add_child(Art.label("%d/3" % count, 15, Art.LEAF, 850))
	var actions := row
	if small and not low:
		actions = Ui.hbox(5)
		actions.layout_direction = Control.LAYOUT_DIRECTION_LOCALE
		actions.alignment = BoxContainer.ALIGNMENT_CENTER
		vertical.add_child(actions)
	if stage == Game.PAINT:
		for i in 3:
			var b := Art.button(String(Game.SHELLS[i]).split(" ")[-1].capitalize(), game.paint.bind(i), false, 15)
			b.name = "Paint%d" % i
			b.tooltip_text = Game.SHELLS[i]
			var shade: Color = Shapes.COLOURS[i]
			for s: String in ["normal", "hover", "pressed"]:
				var sb := b.get_theme_stylebox(s) as StyleBoxFlat
				sb.bg_color = shade.lightened(0.5 if s == "normal" else 0.64)
				sb.border_color = shade
			b.add_theme_color_override("font_color", Art.INK)
			actions.add_child(b)
	elif stage == Game.PARTY:
		var another := Art.button("Play again", game.reset_round, true)
		another.name = "Again"
		actions.add_child(another)
	else:
		var hint := Art.button("Hint", game.show_next)
		hint.name = "Hint"
		actions.add_child(hint)
	if not small or stage != Game.PAINT:
		if game.local:
			var walk := Art.button("Sit" if game.walking else "Walk", game.toggle_walk)
			walk.name = "Walk"
			actions.add_child(walk)
		var view := Art.button("View", next_view)
		view.tooltip_text = "Change the camera view (C)"
		view.name = "View"
		actions.add_child(view)
	plate.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM, Control.PRESET_MODE_MINSIZE)
	plate.grow_horizontal = Control.GROW_DIRECTION_BOTH
	plate.grow_vertical = Control.GROW_DIRECTION_BEGIN
	plate.position.y -= Layout.insets.w + (7 if low else 16)


func _names() -> void:
	game.all_names = not game.all_names
	_rebuild()


func _back() -> void:
	if game.local:
		leave_requested.emit()
	else:
		game.enabled = false
		_rebuild()


func _start_game() -> void:
	game.enabled = true
	game.show_next()
	_rebuild()


## Raised targets are real keyboard/touch controls. Tapping the associated 3D object works as well.
class GardenTarget extends Button:
	var water := false

	func _init(i: int, is_water: bool) -> void:
		water = is_water
		name = "Water%d" % i if water else "Meet%d" % i
		set_meta("target", i)
		flat = true
		tooltip_text = "Water the flower" if water else Hebrew.say("Meet ") + Hebrew.say(Game.FRIENDS[i])
		mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
		custom_minimum_size = Vector2(50, 50)
		size = custom_minimum_size
		for state: String in ["normal", "hover", "pressed", "focus", "disabled"]:
			add_theme_stylebox_override(state, StyleBoxEmpty.new())

	func _draw() -> void:
		var c := size / 2.0
		var hot := is_hovered() or has_focus()
		var line := Art.GOLD if hot else Color.WHITE
		draw_circle(c + Vector2(0, 2), 23, Color(0.22, 0.08, 0.18, 0.18), false, 3, true)
		draw_circle(c, 22, line, false, 2.5, true)
		if water:
			draw_circle(c, 21.0, Art.SHELL, true, -1, true)
			var p := PackedVector2Array([c + Vector2(0, -15)])
			for j in 23:
				var a := -0.55 + (PI + 1.1) * j / 22.0
				p.append(c + Vector2(10 * cos(a), 3 + 10 * sin(a)))
			draw_colored_polygon(p, Color("#309fd1") if not hot else Color("#246caa"))
			draw_circle(c + Vector2(-4, 5), 2.4, Color("#ccf7ff"), true, -1, true)
		else:
			draw_circle(c + Vector2(15, -15), 4, Art.GOLD, true, -1, true)
