extends Node
## Checks that a finger scrolls every list of the app, wherever in it the finger comes down, and presses nothing on the way
## (SwipeList, Sheet.on_tap), on a small phone (360 x 780), with touches sent through the input system as a touch screen
## sends them. Before, a swipe pressed the menu's rows and the shop's cards and scrolled nothing, so nobody found what was
## further down: "Report a problem", most of the shop, the lower half of the padel players.
## - Each kind of control in a list (_kinds): a swipe, a touch on a list that still runs on, a finger that the system takes
##   away (canceled), and a tap as shaky as a finger's: the first three press nothing, the tap presses once.
## - Every panel the HUD knows (Hud.PANELS), in the office, the soccer club, the padel club and the class: the same on
##   every kind of thing in its lists. A new panel is checked too: one that needs an argument says so in ARGS.
## - The first screen (ConnectScreen), on the smallest phone upright and held sideways, at a first start and with a recent
##   office: the same from everything in it, the address box too (_first_screen).
## - A mouse is as it was (_mouse): the wheel scrolls over everything, a row acts as its button goes down, a button as it
##   comes up, a field at once, and a drag scrolls nothing.
## - Nothing stays lit where a finger lifted (_lit): after a swipe the row under it, after a tap the button, look as before
##   (Layout._finger_up).
## - In a phone's browser (_browser, Layout.browser_keyboard) a text field in a list takes the focus as the finger lifts,
##   inside the touch, where the browser may open its keyboard: a line field with its caret at the end, a long one where
##   the finger was, a number's text but not its arrows; and what the browser types into a long field says text_changed.
## - No list of the app is a plain ScrollContainer (_sources).
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_swipe.tscn      (TEST_VERBOSE=1 prints every check)

const BoardTest := preload("res://tests/test_board.gd")
const PackIndex := preload("res://app/office/pack_index.gd")
const PHONE := Vector2i(360, 780)
const FEEDS := ["res://demo/feed.json", "res://demo/soccer.json", "res://demo/padel_feed.json", "res://demo/school.json"]
const SWIPE := 60.0   ## how far a finger swipes (points)
## What a panel is opened with, where "" is not all of it: a name below (_arg) or the argument itself.
const ARGS := {"card": ["<other>"], "hello": ["<other>"], "wait": ["<wait>"], "score": ["paid", "how", "ask"],
	"about": ["", "parts", "app"], "shop": ["all", "owned", "upgrades", "cards"], "board": ["", "new", "<thread>"]}

## Panels of the office that are wider than this phone still: what does not fit is cut, and a swipe moves them sideways too.
const WIDE := {"feed": ["waits", "score", "velocity"]}

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _finger := 100                  ## the last touch's id (each touch has a new one, as iOS sends them)
var _said := PackedStringArray()    ## what was pressed, picked or written in since the last _quiet
var _board: BoardTest.FakeBoard
var _stopped := 0                   ## how many lists a touch stopped


func _ready() -> void:
	get_tree().create_timer(240.0).timeout.connect(func() -> void:
		print("FAIL: timed out")
		get_tree().quit(1))
	OfficeActions.local = true
	Input.emulate_touch_from_mouse = true   # headless, the engine then says that there is a touch screen
	OS.low_processor_usage_mode_sleep_usec = 0   # headless, the engine rests 7 ms after each frame: a minute in this test
	var window := get_tree().root.size
	_screen(PHONE)
	Layout.force(true)
	await _kinds()
	await _more()
	await _lit()
	await _browser()
	var opened := {}
	for feed: String in FEEDS:
		if feed == "res://demo/school.json" and not PackIndex.has_pack("school"):
			print("test_swipe: the school pack is not in this build (the open mirror leaves it out): its demo not checked")
			continue
		await _panels(feed, opened)
	for kind: String in Hud.PANELS:
		_check(int(opened.get(kind, 0)) > 0, "%s: opened, with something in its list to swipe on (else say in ARGS what it needs)" % kind)
	await _first_screen()
	await _mouse()
	_sources()
	_check(_stopped > 20, "a touch stopped %d lists that still ran on" % _stopped)
	Layout.force(false)
	_screen(Layout.DESKTOP_BASE)
	get_tree().root.size = window
	Input.emulate_touch_from_mouse = false
	print("test_swipe: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)


## A screen of `points`, with two pixels to a point (a headless window is 64 pixels square).
func _screen(points: Vector2i) -> void:
	get_tree().root.content_scale_size = points
	get_tree().root.size = points * 2
	_check(get_viewport().get_visible_rect().size.is_equal_approx(points), "a screen of %d x %d points" % [points.x, points.y])


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


# --- a finger and a mouse, at the screen's points (sent in the window's pixels, as the system sends them) --------------

func _send(e: InputEvent) -> void:
	Input.parse_input_event(e)
	Input.flush_buffered_events()


func _px(p: Vector2) -> Vector2:
	return get_viewport().get_final_transform() * p


func _touch(at: Vector2, down: bool, canceled := false) -> void:
	_finger += 1 if down else 0
	var e := InputEventScreenTouch.new()
	e.index = _finger
	e.position = _px(at)
	e.pressed = down
	e.canceled = canceled
	_send(e)


func _finger_to(to: Vector2, by: Vector2) -> void:
	var e := InputEventScreenDrag.new()
	e.index = _finger
	e.position = _px(to)
	e.relative = get_viewport().get_final_transform().basis_xform(by)
	_send(e)


## A swipe by `by` from `at`, the finger lifted while it moves (the list runs on).
func _swipe(at: Vector2, by: Vector2) -> void:
	_touch(at, true)
	await _frames(1)
	for i in 4:
		at += by / 4.0
		_finger_to(at, by / 4.0)
		await _frames(1)
	_touch(at, false)
	await _frames(1)


## A tap as a finger makes one: it strays a few points before it lifts.
func _tap(at: Vector2) -> void:
	_touch(at, true)
	await _frames(1)
	_finger_to(at + Vector2(4, -5), Vector2(4, -5))
	await _frames(1)
	_touch(at + Vector2(4, -5), false)
	await _frames(2)


func _button(at: Vector2, down: bool, index := MOUSE_BUTTON_LEFT) -> void:
	var e := InputEventMouseButton.new()
	e.button_index = index
	e.position = _px(at)
	e.global_position = e.position
	e.pressed = down
	e.factor = 1.0
	e.button_mask = MOUSE_BUTTON_MASK_LEFT if down and index == MOUSE_BUTTON_LEFT else 0
	_send(e)


func _mouse_to(to: Vector2, by: Vector2, held: bool) -> void:
	var e := InputEventMouseMotion.new()
	e.position = _px(to)
	e.global_position = e.position
	e.relative = get_viewport().get_final_transform().basis_xform(by)
	e.button_mask = MOUSE_BUTTON_MASK_LEFT if held else 0
	_send(e)


# --- what is in a list, and what was pressed ------------------------------------------------------------------------

## What a control does with a press: "" for one that does nothing.
static func _what(c: Control) -> String:
	if c is BaseButton:
		return "a %s%s" % [c.get_class(), " " + c.theme_type_variation if not c.theme_type_variation.is_empty() else ""]
	if c is LineEdit or c is TextEdit or c is SpinBox or c is RichTextLabel:
		return "a %s" % c.get_class()
	if not c.gui_input.get_connections().is_empty():
		return "a box that is a button (%s)" % (c.theme_type_variation if not c.theme_type_variation.is_empty() else c.get_class())
	return ""


## The control that a press at `at` is for: the innermost one there that does something with it.
static func _taker(box: Node, at: Vector2) -> Control:
	var kids := box.get_children()
	kids.reverse()
	for n: Node in kids:
		var c := n as Control
		if c == null or not c.visible or c.clip_contents and not c.get_global_rect().has_point(at):
			continue
		var t := _taker(c, at)
		if t != null:
			return t
		if c.mouse_filter != Control.MOUSE_FILTER_IGNORE and c.get_global_rect().has_point(at) and not _what(c).is_empty():
			return c
	return null


## The places in a list to put the finger on: {at, c, what}, at most two of each kind of thing, and one where nothing is.
func _places(list: ScrollContainer) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	var seen := {}
	var view := list.get_global_rect().intersection(get_viewport().get_visible_rect())
	if view.size.x < 20.0 or view.size.y < 20.0:
		return out
	view = view.grow(-3.0)
	for c: Control in list.find_children("*", "Control", true, false):
		var r := c.get_global_rect().intersection(view) if c.is_visible_in_tree() else Rect2()
		if r.size.x < 8.0 or r.size.y < 8.0:
			continue
		var what := _what(c)
		if what.is_empty() and c is PanelContainer and c.mouse_filter == Control.MOUSE_FILTER_STOP:
			what = "a box"
		if what.is_empty() or int(seen.get(what, 0)) >= 2:
			continue
		for p: Vector2 in [Vector2(0.5, 0.5), Vector2(0.5, 0.15), Vector2(0.5, 0.85), Vector2(0.1, 0.5), Vector2(0.9, 0.5), Vector2(0.05, 0.1)]:
			var at := r.position + r.size * p
			var taker := _taker(list, at)
			if taker == c or what == "a box" and taker == null:
				seen[what] = int(seen.get(what, 0)) + 1
				out.append({"at": at, "c": c, "what": what})
				break
		if c is SpinBox:
			out.append({"at": Vector2(r.end.x - 8.0, r.get_center().y), "c": c, "what": "a number's arrows"})
	for i in 30:   # and where nothing is: on plain words, or between two things
		var at := view.position + view.size * Vector2(0.5, (i + 0.5) / 30.0)
		if _taker(list, at) == null:
			out.append({"at": at, "c": list, "what": "a gap"})
			break
	return out


## Hears everything that a press can do in `box`. With `alone` the control does nothing else (no action, no browser).
func _hear(box: Node) -> void:
	for n in box.find_children("*", "Control", true, false):
		var b := n as BaseButton
		if b != null:
			b.pressed.connect(func() -> void: _said.append("pressed '%s'" % b.get("text")))
		elif n is LineEdit:
			(n as LineEdit).focus_entered.connect(func() -> void: _said.append("a field has the focus"))
			(n as LineEdit).text_changed.connect(func(_t: String) -> void: _said.append("a field's text changed"))
		elif n is TextEdit:
			(n as TextEdit).focus_entered.connect(func() -> void: _said.append("a field has the focus"))
		elif n is SpinBox:
			(n as SpinBox).value_changed.connect(func(v: float) -> void: _said.append("the number is %s" % v))
		elif n is RichTextLabel:
			(n as RichTextLabel).meta_clicked.connect(func(m: Variant) -> void: _said.append("a link: %s" % m))


## A button, or a text with links, that only says it was pressed: what it does in the app (an action, a web page) is not
## this test's.
func _harmless(c: Control) -> void:
	for sig: StringName in [&"pressed", &"toggled", &"meta_clicked"]:
		if c.has_signal(sig):
			for con: Dictionary in c.get_signal_connection_list(sig):
				c.disconnect(sig, con["callable"])
	if c is BaseButton or c is RichTextLabel:
		_hear_one(c)


func _hear_one(c: Control) -> void:
	if c is BaseButton:
		(c as BaseButton).pressed.connect(func() -> void: _said.append("pressed '%s'" % c.get("text")))
	else:
		(c as RichTextLabel).meta_clicked.connect(func(m: Variant) -> void: _said.append("a link: %s" % m))


# --- each kind of control -------------------------------------------------------------------------------------------

func _kinds() -> void:
	var make := {
		"a button": func() -> Control: return Ui.button("Press me", "Ghost"),
		"a switch": func() -> Control: return CheckButton.new(),
		"a list of choices": func() -> Control:
			var o := OptionButton.new()
			for i in 5:
				o.add_item("choice %d" % i)
			return o,
		"a field": func() -> Control:
			var f := LineEdit.new()
			f.text = "some words"
			return f,
		"a long field": func() -> Control:
			var f := TextEdit.new()
			f.text = "some words\nand more"
			return f,
		"a number": func() -> Control: return SpinBox.new(),
		"a text with a link": func() -> Control:
			var t := RichTextLabel.new()
			t.bbcode_enabled = true
			t.text = "[url=https://example.com]%s[/url]" % "a link, ".repeat(60)
			return t,
		"a row": func() -> Control:
			return Sheet.row([Ui.label("A row", "Heading")], false, func() -> void: _said.append("pressed a row")),
		"a row with a button in it": func() -> Control:
			var b := Ui.button("Inside", "Ghost", func() -> void: _said.append("pressed the inner button"))
			b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			return Sheet.row([b], false, func() -> void: _said.append("pressed a row")),
		"a row with a field in it": func() -> Control:
			var f := LineEdit.new()
			f.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			return Sheet.row([f], false, func() -> void: _said.append("pressed a row")),
	}
	for what: String in make:
		for sideways: bool in [false, true]:
			var list := SwipeList.new()
			list.position = Vector2(10, 100)
			list.size = Vector2(340, 300)
			list.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER if sideways else ScrollContainer.SCROLL_MODE_DISABLED
			list.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED if sideways else ScrollContainer.SCROLL_MODE_AUTO
			var row: BoxContainer = HBoxContainer.new() if sideways else VBoxContainer.new()
			row.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			list.add_child(row)
			for i in 12:
				var c: Control = (make[what] as Callable).call()
				c.custom_minimum_size = Vector2(150, 70)
				row.add_child(c)
			add_child(list)
			await _frames(3)
			if what not in ["a row", "a row with a button in it"]:
				_hear(list)
			var second := row.get_child(1) as Control
			await _one(what + (", in a list that moves sideways" if sideways else ""), list, second.get_global_rect().get_center(), true)
			list.queue_free()
			await _frames(1)


## Swipes one after the other, a touch after the list came to rest, a list inside another, and a card over a list.
func _more() -> void:
	var list := SwipeList.new()
	list.size = Vector2(340, 300)
	var col := VBoxContainer.new()
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	list.add_child(col)
	var inner := SwipeList.new()   # as the leaderboard's: as tall as what it holds, so it has nothing to scroll itself
	inner.custom_minimum_size = Vector2(300, 5000)
	inner.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	col.add_child(inner)
	var rows := VBoxContainer.new()
	inner.add_child(rows)
	for i in 60:
		var f := LineEdit.new()
		f.custom_minimum_size = Vector2(300, 80)
		rows.add_child(f)
	add_child(list)
	await _frames(3)
	_hear(list)
	_said.clear()
	var at := Vector2(150, 200)
	await _swipe(at, Vector2(0, -SWIPE))
	var first := list.scroll_vertical
	await _swipe(at, Vector2(0, -SWIPE))
	_check(list.scroll_vertical >= first + SWIPE - SwipeList.SLOP - 16.0 and _said.is_empty(),
		"a swipe while the list still runs on moves it further (%d, then %d)" % [first, list.scroll_vertical])
	await _stop(list, at)
	_check(not list.runs() and _said.is_empty(), "then a touch stops it, and the list inside it presses nothing (%s)" % ", ".join(_said))
	await _tap(at)
	_check(_said.size() == 1, "a field in a list inside another gets one click for a tap (%s)" % ", ".join(_said))
	get_viewport().gui_release_focus()
	# the finger goes away with the list's content while it swipes: the list is rebuilt, its release is lost
	_said.clear()
	_touch(at, true)
	await _frames(1)
	_finger_to(at - Vector2(0, 40), Vector2(0, -40))
	await _frames(1)
	for c in rows.get_children():
		rows.remove_child(c)
		c.queue_free()
	var b := Ui.button("New", "Ghost", func() -> void: _said.append("pressed the new one"))
	b.custom_minimum_size = Vector2(300, 2000)
	rows.add_child(b)
	_touch(at - Vector2(0, 40), false)
	await _frames(1)
	await _stop(list, at)
	_check(_said.is_empty(), "a list built again under a swipe: nothing is pressed (%s)" % ", ".join(_said))
	await _tap(at)
	_check(_said == PackedStringArray(["pressed the new one"]), "and the next tap presses (%s)" % ", ".join(_said))
	# a card over the list: what is under it does not wait, and gets no click
	var field := LineEdit.new()
	field.custom_minimum_size = Vector2(300, 2000)
	b.free()
	rows.add_child(field)
	_hear(rows)
	var over := Ui.button("Over it", "Ghost")
	over.size = Vector2(340, 300)
	over.pressed.connect(func() -> void:
		_said.append("pressed the card over it")
		over.hide())
	add_child(over)
	await _frames(2)
	_said.clear()
	await _tap(at)
	_check(_said == PackedStringArray(["pressed the card over it"]), "a card over the list takes the tap alone (%s)" % ", ".join(_said))
	over.queue_free()
	list.queue_free()
	await _frames(1)


## Nothing keeps its hover look where a finger lifted: the finger's mouse copy leaves the screen (Layout._finger_up).
## Without it first, so that the numbers say what it is for.
func _lit() -> void:
	var list := SwipeList.new()
	list.position = Vector2(10, 100)
	list.size = Vector2(340, 300)
	var col := VBoxContainer.new()
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	list.add_child(col)
	for i in 12:
		var b := Ui.button("Row %d" % i, "Ghost", func() -> void: _said.append("pressed row %d" % i))
		b.custom_minimum_size = Vector2(300, 70)
		col.add_child(b)
	add_child(list)
	await _frames(3)
	var at := (col.get_child(1) as Control).get_global_rect().get_center()
	for leaves: bool in [false, true]:
		Layout.finger_leaves = leaves
		_said.clear()
		await _swipe(at, Vector2(0, -SWIPE))
		await _frames(3)
		var lit := col.get_children().filter(func(b: Button) -> bool: return b.is_hovered())
		await _stop(list, at)
		if not leaves:
			_check(lit.size() == 1, "without the finger's copy leaving, a row stays lit where the finger lifted (%s)" % [lit])
			continue
		_check(lit.is_empty() and _said.is_empty(), "after a swipe no row stays lit where the finger lifted (%s)" % [lit])
	var b := col.get_child(2) as Button
	await _tap(b.get_global_rect().get_center())
	await _frames(2)
	_check(_said == PackedStringArray(["pressed row 2"]) and not b.is_hovered() and get_viewport().gui_get_hovered_control() == null,
		"a tap presses a row once, and it does not stay lit (%s)" % ", ".join(_said))
	list.queue_free()
	await _frames(1)


## A phone's browser opens its keyboard only for a field that takes the focus inside the touch: a field in a list takes it
## as the finger lifts (SwipeList._type_now), and what the browser types into a long field says text_changed (Layout).
## Outside a browser first, as the engine has it: what each part is for.
func _browser() -> void:
	var list := SwipeList.new()
	list.position = Vector2(10, 100)
	list.size = Vector2(340, 600)
	var col := VBoxContainer.new()
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	list.add_child(col)
	var line := LineEdit.new()
	line.text = "some words"
	var long := TextEdit.new()
	long.text = "the first line\nthe second line\nthe third line"
	var number := SpinBox.new()
	for c: Control in [line, long, number]:
		c.custom_minimum_size = Vector2(300, 120)
		col.add_child(c)
	var heard := {"clicks": 0, "changed": 0}
	for c: Control in [line, long, number.get_line_edit()]:
		c.gui_input.connect(func(e: InputEvent) -> void: heard["clicks"] += int(e is InputEventMouseButton))
	long.text_changed.connect(func() -> void: heard["changed"] += 1)
	add_child(list)
	await _frames(3)
	var at := line.get_global_rect().get_center()
	# as the engine has it: the click comes a frame after the touch, and a long field says no text_changed for what the
	# browser types (it is set as a whole)
	_touch(at, true)
	await _frames(1)
	_touch(at, false)
	var at_once := line.has_focus()
	await _frames(2)
	_check(not at_once and line.has_focus() and heard["clicks"] == 2, "outside a browser a line field in a list takes the focus a frame after the touch, with a click (%d)" % heard["clicks"])
	long.grab_focus()
	get_viewport().push_text_input("typed in a computer")
	_check(heard["changed"] == 0, "outside a browser a long field says no text_changed for a text set as a whole (%d)" % heard["changed"])
	get_viewport().gui_release_focus()
	await _frames(1)
	# in a phone's browser
	Layout.browser_keyboard = true
	heard["clicks"] = 0
	_touch(at, true)
	await _frames(1)
	_touch(at, false)
	_check(line.has_focus() and line.caret_column == line.text.length(), "in a browser a line field in a list takes the focus as the finger lifts, its caret at the end (%s, %d)" % [line.has_focus(), line.caret_column])
	await _frames(2)
	_check(heard["clicks"] == 0 and line.has_focus(), "and gets no click after it (%d)" % heard["clicks"])
	var second := long.get_global_rect().position + Vector2(60, long.get_theme_stylebox("normal").get_margin(SIDE_TOP) + long.get_line_height() * 1.5)
	var under := long.get_line_column_at_pos(Vector2i(second - long.get_global_rect().position), true)   # as its own click has it
	_touch(second, true)
	await _frames(1)
	_touch(second, false)
	_check(long.has_focus() and Vector2i(long.get_caret_column(), long.get_caret_line()) == under,
		"a long field takes it as the finger lifts, its caret where the finger was (%s, %s, %s)" % [long.has_focus(), Vector2i(long.get_caret_column(), long.get_caret_line()), under])
	await _frames(2)
	_check(heard["clicks"] == 0, "and gets no click after it (%d)" % heard["clicks"])
	_touch(second, true)
	await _frames(1)
	_touch(second, false)
	await _frames(2)
	_check(long.has_focus() and heard["clicks"] == 0, "a field that has the focus already keeps it, and asks for its keyboard again (%d)" % heard["clicks"])
	get_viewport().push_text_input("what the browser typed")
	_check(long.text == "what the browser typed" and heard["changed"] == 1, "what the browser types into a long field says text_changed (%d)" % heard["changed"])
	var text_part := number.get_line_edit().get_global_rect()
	_touch(text_part.get_center(), true)
	await _frames(1)
	_touch(text_part.get_center(), false)
	_check(number.get_line_edit().has_focus(), "a number's text takes the focus as the finger lifts")
	await _frames(2)
	get_viewport().gui_release_focus()
	var arrows := Rect2(text_part.end.x, number.get_global_rect().position.y, number.get_global_rect().end.x - text_part.end.x, number.size.y / 2.0)
	var was := number.value
	await _tap(arrows.get_center())
	_check(number.value > was, "its arrows still step it: they get their click (%s, then %s)" % [was, number.value])
	Layout.browser_keyboard = false
	get_viewport().gui_release_focus()
	list.queue_free()
	await _frames(1)


## A touch that stops a list, and the time after which the next one is a tap again.
func _stop(list: SwipeList, at: Vector2) -> void:
	_touch(at, true)
	await _frames(1)
	_touch(at, false)
	await get_tree().create_timer(SwipeList.REST_MS / 1000.0 + 0.05).timeout
	list.scroll_vertical = 0
	await get_tree().create_timer(SwipeList.REST_MS / 1000.0 + 0.05).timeout


## A finger at `at` in a list, every way: what it must press (tap: whether something is there that a tap presses).
func _one(what: String, list: ScrollContainer, at: Vector2, tap: bool) -> void:
	await _still(what, list, at)
	if tap:
		_said.clear()
		await _tap(at)
		_check(_said.size() == 1 and _at_start(list), "%s: a tap presses it once, and the list stays (%s)" % [what, ", ".join(_said)])
		_hide_popups(list)


## What presses nothing: a swipe, a touch that stops the list, and a finger that the system takes away.
func _still(what: String, list: ScrollContainer, at: Vector2) -> void:
	var sideways := _sideways(list)
	_said.clear()
	await _swipe(at, Vector2(-SWIPE, 0) if sideways else Vector2(0, -SWIPE))
	var moved := list.scroll_horizontal if sideways else list.scroll_vertical
	_check(moved >= SWIPE - SwipeList.SLOP - 16.0, "%s: a swipe scrolls the list (%d points)" % [what, moved])
	_check(_said.is_empty(), "%s: and presses nothing (%s)" % [what, ", ".join(_said)])
	if list is SwipeList and (list as SwipeList).runs():
		_touch(at, true)
		await _frames(1)
		moved = list.scroll_horizontal if sideways else list.scroll_vertical
		await _frames(2)
		_touch(at, false)
		await _frames(2)
		_stopped += 1
		_check(moved == (list.scroll_horizontal if sideways else list.scroll_vertical) and _said.is_empty(),
			"%s: a touch stops the list that runs on, and presses nothing (%s)" % [what, ", ".join(_said)])
	list.scroll_vertical = 0
	list.scroll_horizontal = 0
	await _frames(2)
	_touch(at, true)
	await _frames(1)
	_finger_to(at + Vector2(6, 0), Vector2(6, 0))
	_touch(at + Vector2(6, 0), false, true)
	await _frames(2)
	_check(_said.is_empty() and _at_start(list), "%s: a finger that the system takes away presses nothing (%s)" % [what, ", ".join(_said)])


func _at_start(list: ScrollContainer) -> bool:
	return list.scroll_vertical == 0 and list.scroll_horizontal == 0


func _hide_popups(box: Node) -> void:
	for o in box.find_children("*", "OptionButton", true, false):
		(o as OptionButton).get_popup().hide()
	for m in box.find_children("*", "MenuButton", true, false):
		(m as MenuButton).get_popup().hide()
	get_viewport().gui_release_focus()


# --- every panel ---------------------------------------------------------------------------------------------------

func _panels(feed: String, opened: Dictionary) -> void:
	_check(Feed.load_file(feed) == OK, "%s loads" % feed)
	var office := Office.new()   # its people only: it is not in the tree
	for p: Dictionary in Feed.snapshot["people"]:
		office.characters[String(p["id"])] = null
	var hud := WorldTheme.hud(Feed.office())
	hud.office = office
	add_child(hud)
	_board = BoardTest.FakeBoard.new(get_tree())
	_board.me = OfficeActions.me()
	for i in 12:
		_board.add("bob", "Thread %d" % i, "Some **text** to read, and [a link](https://example.com).", [_board.me], 3)
	hud.set_board(BoardState.new(_board.send))
	await _frames(3)
	for kind: String in Hud.PANELS:
		for arg: String in ARGS.get(kind, [""]):
			var n := await _panel(feed.get_file().get_basename(), hud, kind, _arg(arg))
			opened[kind] = int(opened.get(kind, 0)) + n
	hud.office = null
	hud.queue_free()
	office.free()
	await _frames(2)


func _arg(name: String) -> String:
	match name:
		"<other>":
			for p: Dictionary in Feed.shown_people():
				if String(p["id"]) != OfficeActions.me() and String(p.get("kind", "human")) != "agent":
					return String(p["id"])
		"<wait>":
			var waits: Array = Feed.snapshot.get("waits", [])
			return String((waits[0] as Dictionary)["id"]) if not waits.is_empty() else ""
		"<thread>":
			return String((_board.threads[0] as Dictionary)["id"])
		_:
			return name
	return ""


## Opens a panel anew, its lists longer than the screen; null where this world has no such panel.
func _open(hud: Hud, kind: String, arg: String) -> Sheet:
	hud.close_panel()
	for c in hud.root.get_children():
		if c is Sheet:   # the closed one, now rather than once it has faded out
			hud.root.remove_child(c)
			c.queue_free()
	hud._panel = null
	hud._panel_kind = ""
	hud.open_panel(kind, arg)
	var panel := hud._panel
	if panel == null:
		return null
	await _frames(6)
	for list in _lists(panel):
		var more := list.size + Vector2(600, 900)
		(list.get_child(0) as Control).custom_minimum_size += more * (Vector2.RIGHT if _sideways(list) else Vector2.DOWN)
		list.scroll_vertical = 0
		list.scroll_horizontal = 0
	await _frames(3)
	_hear(panel)
	get_viewport().gui_release_focus()
	return panel


## The lists of a panel: not a list inside another (the leaderboard's, whose rows move the panel's), and not those of an
## open list of choices (a window of the engine's own).
func _lists(panel: Node) -> Array[ScrollContainer]:
	var out: Array[ScrollContainer] = []
	for n in panel.find_children("*", "ScrollContainer", true, false):
		if (n as ScrollContainer).is_visible_in_tree() and n.get_viewport() == get_viewport() \
				and not out.any(func(l: ScrollContainer) -> bool: return l.is_ancestor_of(n)):
			out.append(n as ScrollContainer)
	return out


func _sideways(list: ScrollContainer) -> bool:
	return list.vertical_scroll_mode == ScrollContainer.SCROLL_MODE_DISABLED


## The panel as it is now: another one, a closed one, a rebuilt one and one with something else picked differ.
func _face(hud: Hud) -> String:
	var out := [hud._panel.get_instance_id() if hud._panel != null else 0, hud.panel_kind(), Sfx.on]
	if hud._panel != null and is_instance_valid(hud._panel):
		out.append(hud._panel.get_child_count())
		for list in _lists(hud._panel):
			for c in list.get_child(0).get_children():
				out.append(c.get_instance_id())
	return str(out)


## Every kind of thing in a panel's lists, under a finger. How many there were.
func _panel(world: String, hud: Hud, kind: String, arg: String) -> int:
	var t0 := Time.get_ticks_msec()
	var panel := await _open(hud, kind, arg)
	if panel == null:
		return 0
	var name := "%s, %s%s" % [world, kind, " (%s)" % arg if not arg.is_empty() else ""]
	var count := 0
	for l in _lists(panel).size():
		var list := _lists(panel)[l]
		_check(list is SwipeList, "%s: its list is a SwipeList" % name)
		if not _sideways(list) and kind not in WIDE.get(world, []):
			_check((list.get_child(0) as Control).size.x <= list.size.x, "%s: nothing goes past the right edge (%d of %d points)" % [name,
				(list.get_child(0) as Control).size.x, list.size.x])
		var places := _places(list)
		for p in places:
			var what := "%s, %s" % [name, p["what"]]
			var before := _face(hud)
			await _still(what, list, p["at"])
			var same := _face(hud) == before
			_check(same, "%s: the panel is as it was" % what)
			if not same:
				panel = await _open(hud, kind, arg)
				list = _lists(panel)[l]
		count += places.size()
		# and a tap on the first of each kind
		var done := {}
		for i in places.size():
			var p: Dictionary = places[i]
			var c := p["c"] as Control if is_instance_valid(p["c"]) else null
			if c == null or done.has(p["what"]) or p["what"] in ["a gap", "a box", "a RichTextLabel"] or c is BaseButton and (c as BaseButton).disabled:
				continue
			done[p["what"]] = true
			if c is BaseButton:
				_harmless(c)
			_said.clear()
			var before := _face(hud)
			await _tap(p["at"])
			var what := "%s, %s" % [name, p["what"]]
			if _face(hud) == before:
				_check(_said.size() >= 1 and _at_start(list), "%s: a tap presses it (%s)" % [what, ", ".join(_said)])
				_hide_popups(panel)
			else:
				_check(true, "%s: a tap presses it: the panel is another now" % what)
				panel = await _open(hud, kind, arg)
				list = _lists(panel)[l]
				places = _places(list)
				if i >= places.size():
					break
	if _verbose:
		print("time: %s: %d places, %d ms" % [name, count, Time.get_ticks_msec() - t0])
	return count


# --- the first screen ------------------------------------------------------------------------------------------------

## A phone held sideways shows half of it, and the smallest one upright not all at a first start: the rest is a swipe away,
## from everything that a finger can come down on.
func _first_screen() -> void:
	for points: Vector2i in [Vector2i(360, 640), Vector2i(640, 360)]:
		_screen(points)
		Layout.force(true, points.x > points.y)
		for recent: bool in [false, true]:
			var s := ConnectScreen.new()
			s.clipboard_offers = false
			s.paste_button = true
			s.worlds = "https://worlds.example.com"
			add_child(s)
			s._has_recent = recent
			for n in s._recent.get_children():   # the offices that this computer has opened: not the test's
				n.free()
			if recent:
				s._recent.add_child(s._button("North Club   ·   north-club.example.com", false))
			s._show_lists()
			await _frames(4)
			var name := "the first screen, %d x %d, %s" % [points.x, points.y, "a recent office" if recent else "a first start"]
			var list := _lists(s)[0]
			_check(list is SwipeList, "%s: it is a SwipeList" % name)
			var bar := list.get_v_scroll_bar()
			var room := int(bar.max_value - bar.page)
			_check(room <= 0 if recent and points.y > points.x else room >= 40, "%s: %d points more than the screen" % [name, room])
			var things: Array[Control] = [s._address]
			_hear(s)
			for b: Node in s.find_children("*", "Button", true, false):
				if (b as Button).is_visible_in_tree():
					_harmless(b as Button)
					things.append(b as Button)
			var garden := preload("res://app/worlds/school/garden_book.gd").available()
			_check(things.size() == (8 if garden else 7), "%s: address, six buttons and Garden when bundled (%d)" % [name, things.size()])
			_check(things.has(s._explore), "%s: explore the local worlds" % name)
			_check(things.has(s._garden) == garden, "%s: Garden only in a school build" % name)
			for c in things:
				var what := "%s, %s" % [name, "the address box" if c == s._address else "'%s'" % (c as Button).text]
				list.ensure_control_visible(c)
				await _frames(2)
				if room > 0:   # up or down, where the list has more room: as far as the finger stays on the glass
					var from := list.scroll_vertical
					_said.clear()
					await _swipe(c.get_global_rect().get_center(), Vector2(0, SWIPE if from * 2 > room else -SWIPE))
					var moved := absi(list.scroll_vertical - from)
					_check(moved >= 20 and _said.is_empty(), "%s: a swipe scrolls (%d points) and presses nothing (%s)" % [what, moved, ", ".join(_said)])
					await _stop(list as SwipeList, Vector2(points) / 2.0)
					list.ensure_control_visible(c)
					await _frames(2)
				_said.clear()
				await _tap(c.get_global_rect().get_center())
				_check(_said.size() == 1, "%s: a tap presses it once (%s)" % [what, ", ".join(_said)])
				get_viewport().gui_release_focus()
			s.queue_free()
			await _frames(2)
	_screen(PHONE)
	Layout.force(true)


# --- a mouse, as it was ----------------------------------------------------------------------------------------------

func _mouse() -> void:
	Input.emulate_touch_from_mouse = false   # a computer without a touch screen
	_check(not DisplayServer.is_touchscreen_available(), "a computer: no touch screen")
	_check(Feed.load_file("res://demo/soccer.json") == OK, "the club loads")
	var hud := WorldTheme.hud(Feed.office())
	add_child(hud)
	await _frames(3)
	for phone: bool in [true, false]:
		Layout.force(phone)
		_screen(PHONE if phone else Layout.DESKTOP_BASE)
		var where := "a mouse, the %s layout" % ("phone's" if phone else "desktop's")
		var panel := await _open(hud, "menu", "")
		var list := _lists(panel)[0]
		var row := panel.body.get_child(1) as Control
		var at := row.get_global_rect().get_center()
		_mouse_to(at, Vector2.ZERO, false)
		var under := get_viewport().gui_get_hovered_control()
		_check(under != null and (under == row or row.is_ancestor_of(under)), "%s: a row is under it (%s)" % [where, under])
		_button(at, true, MOUSE_BUTTON_WHEEL_DOWN)
		await _frames(2)
		_check(list.scroll_vertical > 0 and hud._panel == panel, "%s: the wheel over a row scrolls (%d)" % [where, list.scroll_vertical])
		list.scroll_vertical = 0
		await _frames(1)
		_button(at, true)
		_check(hud._panel != panel and hud._panel != null, "%s: a row acts as the button goes down" % where)
		_button(at, false)
		panel = await _open(hud, "proof", "")
		list = _lists(panel)[0]
		for c: Control in [_first(panel.body, "Button"), _first(panel.body, "LineEdit")]:
			at = c.get_global_rect().get_center()
			_harmless(c)
			_mouse_to(at, Vector2.ZERO, false)
			_button(at, true, MOUSE_BUTTON_WHEEL_DOWN)
			await _frames(1)
			_check(list.scroll_vertical > 0, "%s: the wheel over %s scrolls" % [where, c.get_class()])
			list.scroll_vertical = 0
			await _frames(1)
			_said.clear()
			_button(at, true)
			_check(_said.size() == (0 if c is Button else 1), "%s: %s" % [where, "a button waits until the mouse lets go" if c is Button
				else "a field has the focus at once"])
			_mouse_to(at - Vector2(0, 30), Vector2(0, -30), true)
			_mouse_to(at, Vector2(0, 30), true)
			_check(list.scroll_vertical == 0, "%s: a drag scrolls nothing" % where)
			_button(at, false)
			_check(_said.size() == 1, "%s: one press (%s)" % [where, ", ".join(_said)])
			get_viewport().gui_release_focus()
	hud.queue_free()
	await _frames(1)


func _first(box: Node, type: String) -> Control:
	for n in box.find_children("*", type, true, false):
		if n.get_class() == type and (n as Control).is_visible_in_tree():
			return n as Control
	return null


# --- the sources -----------------------------------------------------------------------------------------------------

func _sources() -> void:
	var plain := PackedStringArray()
	var dirs := ["res://app"]
	var read := 0
	while not dirs.is_empty():
		var dir: String = dirs.pop_back()
		for d in DirAccess.get_directories_at(dir):
			dirs.append(dir.path_join(d))
		for f in DirAccess.get_files_at(dir):
			if f.get_extension() not in ["gd", "tscn"]:
				continue
			read += 1
			var text := FileAccess.get_file_as_string(dir.path_join(f))
			if text.contains("ScrollContainer.new()") or text.contains('type="ScrollContainer"'):
				plain.append(f)
	_check(read > 100 and plain.is_empty(), "every list of the app is a SwipeList, %d files read (%s)" % [read, ", ".join(plain)])
