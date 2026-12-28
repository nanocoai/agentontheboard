# SPDX-License-Identifier: Apache-2.0
extends Control
## Private school builds can create and resume Butterfly Gardens without a server.
## This screen never replaces the handling of an invite, browser sign-in or kept session.
signal play(page: Dictionary)
signal visit(kind: String)
signal back

const Book := preload("res://app/worlds/school/garden_book.gd")
const Art := preload("res://app/worlds/school/garden_ui.gd")
const MENU := "res://packs/school/menu"
const COVER := MENU + "/garden.png"
const SAGE := Color("#95c2a3")
const VISITS := {"soccer": "Soccer stadium", "office": "Office", "school": "Classroom", "padel": "Padel"}

var book := Book.new()
var from_gallery := false
var opening_world: Office
var _progress: ProgressBar
var _caption: Label
var _return: Button
var _started_at := 0
var _complete := false
var _art: TextureRect
var _fade: TextureRect
var _box: VBoxContainer
var _shelf: SwipeList
var _wrap: MarginContainer
var _plate: PanelContainer
var _entry: LineEdit
var _nickname: LineEdit
var _error: Label
var _busy := false
var _page := ""


func _ready() -> void:
	name = "GardenHome"
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	clip_contents = true
	var backdrop := ColorRect.new()
	backdrop.color = SAGE
	backdrop.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	add_child(backdrop)
	_art = TextureRect.new()
	_art.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	if ResourceLoader.exists(COVER):
		_art.texture = load(COVER)
	_art.mouse_filter = MOUSE_FILTER_IGNORE
	add_child(_art)
	var wash := GradientTexture2D.new()
	wash.gradient = Gradient.new()
	wash.gradient.colors = PackedColorArray([Color(SAGE, 0.0), SAGE])
	wash.fill_to = Vector2.DOWN
	_fade = TextureRect.new()
	_fade.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_fade.texture = wash
	_fade.mouse_filter = MOUSE_FILTER_IGNORE
	add_child(_fade)
	_shelf = SwipeList.new()
	_shelf.name = "Book"
	_shelf.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_shelf.follow_focus = true
	_shelf.add_theme_stylebox_override("panel", StyleBoxEmpty.new())
	add_child(_shelf)
	_wrap = MarginContainer.new()
	_wrap.size_flags_horizontal = SIZE_EXPAND_FILL
	_wrap.size_flags_vertical = SIZE_EXPAND_FILL
	for edge: String in ["top", "bottom", "left", "right"]:
		_wrap.add_theme_constant_override("margin_" + edge, 16)
	_shelf.add_child(_wrap)
	_plate = Art.panel(36, Vector4(35, 24, 35, 18), Color(Art.SHELL, 0.975))
	_plate.size_flags_vertical = SIZE_SHRINK_CENTER
	_wrap.add_child(_plate)
	_box = Ui.vbox(12)
	_box.name = "Pages"
	_plate.add_child(_box)
	resized.connect(_fit)
	Layout.changed.connect(_fit)
	Layout.keyboard_moved.connect(_fit)
	set_process(false)
	if opening_world != null:
		_loading()
	else:
		_landing()
	_fit()


## Keep the illustrated cover on screen while the floor and classmates load. The bar
## follows actual progress, including the visible cast. The last step waits for people_ready.
func _loading() -> void:
	_busy = true
	_started_at = Time.get_ticks_msec()
	_start_page("loading", "Opening…", Book.clean(Feed.office().get("name", Book.TITLE)))
	_progress = ProgressBar.new()
	_progress.show_percentage = false
	_progress.max_value = 1.0
	_progress.step = 0.001
	_progress.custom_minimum_size.y = 14
	_progress.add_theme_stylebox_override("background", Ui.box(Color("#f4dfdb"), 7))
	_progress.add_theme_stylebox_override("fill", Ui.box(Art.BERRY, 7))
	_box.add_child(_progress)
	_caption = Art.label("Getting the room ready", 15, Art.LEAF)
	_caption.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_caption.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_box.add_child(_caption)
	_return = Art.link("Back to gardens", go_back)
	_box.add_child(_return)
	opening_world.people_ready.connect(_finish_opening, CONNECT_ONE_SHOT)
	set_process(true)
	if opening_world.people_in():
		_finish_opening()


func _process(delta: float) -> void:
	if not is_instance_valid(opening_world):
		queue_free()
		return
	var drawn := opening_world.characters.size()
	var people := maxi(1, Feed.snapshot.get("people", []).size())
	var room := minf(opening_world.opening_done, Office.GROUND_IN) / Office.GROUND_IN
	var aim := 0.08 + 0.57 * room + 0.31 * minf(1.0, float(drawn) / people)
	_progress.value = maxf(_progress.value, lerpf(_progress.value, aim, 1.0 - exp(-delta * 5.0)))
	if Time.get_ticks_msec() - _started_at > 120000:
		_caption.text = "Still preparing the room. You can wait or go back."
	elif drawn > 0:
		_caption.text = "Meeting your friends"
	elif Time.get_ticks_msec() - _started_at > 8000:
		_caption.text = "Preparing graphics for your first visit…"


func _finish_opening() -> void:
	if _complete:
		return
	_complete = true
	_return.disabled = true
	set_process(false)
	_progress.value = 1.0
	_caption.text = "Welcome!"
	if Layout.less_motion.call():
		queue_free()
		return
	var t := create_tween()
	t.tween_interval(0.18)
	t.tween_property(self, "modulate:a", 0.0, 0.35).set_trans(Tween.TRANS_SINE)
	t.tween_callback(queue_free)


func _fit() -> void:
	var w := size.x
	var h := size.y
	if w < 1 or h < 1:
		return
	var inset := Layout.insets
	var available := w - inset.x - inset.z
	var tall := w < 0.92 * h
	var compact := w < 720 or h < 535
	var low := not tall and h < 460
	var short := low and h - inset.y - inset.w < 354
	var drawing := _art.texture.get_size() if _art.texture != null else Vector2(16, 9)
	# Wide windows keep both faces just right of the form. Tall ones show Poppy above the form.
	var factor := maxf(w / drawing.x, h / drawing.y) if not tall else maxf(w / drawing.x, h * 0.62 / drawing.y)
	_art.size = drawing * factor
	_art.position = Vector2(clampf(w * (0.53 if tall else 0.575) - _art.size.x * 0.59, w - _art.size.x, 0),
		0.0 if tall else (h - _art.size.y) * 0.35)
	_fade.visible = tall or low
	var gradient := _fade.texture as GradientTexture2D
	if low:
		_art.position.x = maxf(_art.position.x, minf(w * 0.145, 355.0 - 0.375 * _art.size.x))
		gradient.fill_from = Vector2.RIGHT
		gradient.fill_to = Vector2.ZERO
		_fade.position = Vector2(_art.position.x - 1.0, 0)
		_fade.size = Vector2(w * 0.22, h)
	else:
		gradient.fill_from = Vector2.ZERO
		gradient.fill_to = Vector2.DOWN
		_fade.size = Vector2(w, h * 0.18)
		_fade.position = Vector2(0, _art.size.y - _fade.size.y + 0.5)
	var shelf_w := minf(available, 496.0 if tall else clampf(available * 0.36, 310 if low else 337, 520))
	var y := inset.y
	if tall and Layout.keyboard < 1:
		y = maxf(inset.y, minf(h * 0.42, h - inset.w - (455.0 if _page == "new" else 440.0)))
	var x := (available - shelf_w) * 0.5 if tall else minf(available - shelf_w, 0.0 if low else w * 0.045)
	for edge: String in ["top", "bottom"]:
		_wrap.add_theme_constant_override("margin_" + edge, 5 if low else 16)
	_shelf.position = Vector2(x + inset.x, y)
	_shelf.size = Vector2(shelf_w, maxf(90, h - y - maxf(inset.w, Layout.keyboard)))
	var box := _plate.get_theme_stylebox("panel") as StyleBoxFlat
	box.content_margin_left = 20 if compact else 35
	box.content_margin_right = box.content_margin_left
	box.content_margin_top = 7 if short else (13 if compact else 24)
	box.content_margin_bottom = 6 if short else (10 if compact else 18)
	_box.add_theme_constant_override("separation", 3 if short else (4 if low else (8 if compact else 13)))
	var description := _box.get_node_or_null("Description")
	if description != null:
		description.visible = not low or _page in ["loading", "home", "browse"]
	var crest := _box.get_node_or_null("Crest")
	if crest != null:
		crest.visible = not compact or _page in ["home", "loading"]
	var head := _box.get_node_or_null("Heading") as Label
	if head != null:
		head.add_theme_font_size_override("font_size", 23 if short else clampi(int((shelf_w - 96) / 8.5), 24, 48))
	var previews := _box.get_node_or_null("Demos")
	if previews != null:
		var card_w := (shelf_w - 42.0 - box.content_margin_left * 2.0) * 0.5
		var card_h := clampf(roundf((card_w - 10.0) * 9.0 / 16.0), 48.0, 116.0)
		if low:
			card_h = minf(card_h, maxf(42.0, floorf((_shelf.size.y - 204.0) / 2.0)))
		for b in previews.get_children():
			Art.fit_preview(b, card_h, card_w)
	if _page == "new" and is_instance_valid(_entry) and _box.is_ancestor_of(_entry):
		_entry.custom_minimum_size.y = 44 if short else 49
		_nickname.custom_minimum_size.y = 44 if short else 49
		_box.get_node("Create").custom_minimum_size.y = 46 if short else 55
		_box.get_node("Saved").visible = not short
	if Layout.keyboard > 0:
		var focus := get_viewport().gui_get_focus_owner()
		if focus != null and _box.is_ancestor_of(focus):
			_shelf.ensure_control_visible.call_deferred(focus)


func _start_page(where: String, heading: String, sub: String) -> void:
	_page = where
	for node in _box.get_children():
		_box.remove_child(node)
		node.queue_free()
	_shelf.scroll_vertical = 0
	var crest := Ui.hbox(12)
	crest.name = "Crest"
	crest.alignment = BoxContainer.ALIGNMENT_CENTER
	crest.add_child(Art.Pin.new(48))
	_box.add_child(crest)
	var h := Art.label(heading, 40, Art.INK, 950)
	h.name = "Heading"
	h.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	h.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_box.add_child(h)
	if not sub.is_empty():
		var line := Art.label(sub, 17, Art.MUTED, 600)
		line.name = "Description"
		line.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		line.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_box.add_child(line)
	_fit()


func _landing() -> void:
	var list := book.pages()
	if list.is_empty():
		_new()
		return
	var recent: Dictionary = list[0]
	_start_page("home", Book.TITLE, Hebrew.say("Welcome back, %s!") % WorldWords.name_in(recent["player"]))
	_box.add_child(_garden_button(recent, true))
	if list.size() > 1:
		_box.add_child(Art.button(Hebrew.say("My gardens  ·  %d") % list.size(), _browse))
	_box.add_child(Art.button("Create a garden", _new))
	_footer()


func _footer() -> void:
	var row := Ui.hbox(4)
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	if from_gallery:
		row.add_child(Art.link("Back to worlds", _back))
		_box.add_child(row)
		return
	var more := Art.link("More worlds", _visits)
	more.name = "MoreWorlds"
	row.add_child(more)
	row.add_child(Art.label("·", 17, Art.MUTED))
	row.add_child(Art.link("Connect", _back))
	_box.add_child(row)


func _new() -> void:
	_start_page("new", Book.TITLE, "Grow flowers, paint wings and make friends.")
	_entry = Art.field("Garden name", book.next_title(), Book.LIMIT, _box)
	_entry.name = "Title"
	_nickname = Art.field("Your nickname", Book.HERO, 18, _box)
	_nickname.name = "Nickname"
	_entry.text_submitted.connect(func(_s: String) -> void: _nickname.grab_focus())
	_nickname.text_submitted.connect(func(_s: String) -> void: _create())
	_error = Art.label("", 15, Art.BERRY)
	_error.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_error.hide()
	_box.add_child(_error)
	var button := Art.button("Create & play", _create, true, 20)
	button.name = "Create"
	_box.add_child(button)
	var note := Art.label("Saved on this device", 14, Art.LEAF, 650)
	note.name = "Saved"
	note.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_box.add_child(note)
	if book.pages().is_empty():
		_footer()
	else:
		_box.add_child(Art.link("Back to my gardens", _browse))
	_fit()


func _create() -> void:
	if _busy:
		return
	var title := Book.clean(_entry.text)
	var nickname := Book.clean(_nickname.text, 18)
	var page := book.create(_entry.placeholder_text if title.is_empty() else title, Book.HERO if nickname.is_empty() else nickname)
	if page.is_empty():
		_error.text = "Could not save your garden. Check free space and try again."
		_error.show()
		return
	_enter(page)


func _garden_button(page: Dictionary, featured: bool) -> Button:
	var title := Hebrew.say("Continue  ·  ") + WorldWords.name_in(String(page["title"])) if featured else String(page["title"])
	var b := Art.button(title, _enter.bind(page), featured, 18)
	b.name = "Open_" + String(page["id"])
	b.clip_text = true
	b.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	b.tooltip_text = "%s  ·  %s  ·  %s" % [page["title"], page["player"], Book.stars_text(page)]
	return b


func _browse() -> void:
	_start_page("browse", "My gardens", "Saved on this device")
	_box.add_child(Art.button("Create a garden", _new, true))
	for page: Dictionary in book.pages():
		var group := Ui.vbox(4)
		group.add_child(_garden_button(page, false))
		var detail := Art.label("%s  ·  %s" % [page["player"], Book.stars_text(page)], 15, Art.MUTED, 600)
		detail.clip_text = true
		detail.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		group.add_child(detail)
		_box.add_child(group)
	_footer()


func _visits() -> void:
	_start_page("visit", "More worlds", "Explore a demo on this device.")
	var grid := GridContainer.new()
	grid.name = "Demos"
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 10)
	grid.add_theme_constant_override("v_separation", 10)
	_box.add_child(grid)
	for kind: String in VISITS:
		if kind != "office" and (not WorldTheme.opens(kind) or not FileAccess.file_exists(WorldTheme.DEMOS[kind])):
			continue
		var b := Art.button("Soccer" if kind == "soccer" else VISITS[kind], _visit.bind(kind))
		b.name = "Visit_" + kind
		b.size_flags_horizontal = SIZE_EXPAND_FILL
		b.clip_text = true
		b.tooltip_text = VISITS[kind]
		grid.add_child(b)
		var image := MENU.path_join(kind + ".webp")
		if ResourceLoader.exists(image):
			Art.preview(b, load(image))
	_box.add_child(Art.link("Back to Butterfly Garden", _landing))
	_fit()


func _enter(page: Dictionary) -> void:
	if _busy:
		return
	_busy = true
	_start_page("loading", "Opening…", String(page["title"]))
	play.emit(page)


func _visit(kind: String) -> void:
	if _busy:
		return
	_busy = true
	_start_page("loading", "Opening…", VISITS[kind])
	visit.emit(kind)


func _back() -> void:
	if not _busy:
		back.emit()


func go_back() -> void:
	if _return != null and not _return.disabled:
		_return.disabled = true
		back.emit()
		return
	if _busy:
		return
	if _page in ["visit", "browse"] or (_page == "new" and not book.pages().is_empty()):
		_landing()
	else:
		_back()


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		go_back()
