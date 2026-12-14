extends Node
## Checks that a person on a phone sees what they type: the phone's keyboard lies over the app, so each panel with a text
## field makes room for it (Sheet, Layout.keyboard). Headless there is no keyboard: a number stands in for its height.
## - Every text field of every panel the HUD knows (Hud.PANELS; a new field is checked too), on a phone, on one with a
##   notch and a home bar, and on one held sideways, where the keyboard takes more than half of the height: while the
##   keyboard comes up, and once it is up, the field and the button that sends it are in sight over it, and the line
##   being written too. Nothing of the HUD moves. Once the keyboard is gone everything is as it was.
## - The same on the first screen: the address with Connect, and the report that opens over it.
## - The last words of a thread stay over the reply to them.
## - Nothing moves under a finger that is down.
## - On a computer nothing changes.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_keyboard.tscn      (TEST_VERBOSE=1 prints every check)

const BoardTest := preload("res://tests/test_board.gd")
const FEEDS := ["res://demo/feed.json", "res://demo/soccer.json", "res://demo/padel_feed.json"]
## A phone: its name, its size in points, its safe area, and its keyboard's height.
const PHONES := [["a small phone", Vector2i(360, 780), Vector4.ZERO, 300],
	["a phone with a notch", Vector2i(390, 844), Vector4(0, 47, 0, 34), 336],
	["a phone held sideways", Vector2i(780, 360), Vector4(32, 0, 32, 0), 200],
	["one with a home bar, sideways", Vector2i(844, 390), Vector4(47, 0, 47, 21), 209]]
const ARGS := {"card": ["<other>", "<agent>"], "wait": ["<wait>"], "score": ["ask"], "board": ["new", "<thread>"]}
## The button that sends a field's words, by the field's name ("": an answer to a wait, whose field has none).
const SENDS := {"MessageText": "MessageSend", "Reply": "Send", "Title": "Post", "Body": "Post", "Question": "AskWhy",
	"Minutes": "Post", "Note": "Post", "IdeaText": "IdeaSend", "Said": "Copy", "": "Send"}

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _px := 0               ## the keyboard's height, in the window's pixels
var _board: BoardTest.FakeBoard
var _seen_fields := {}     ## field name -> how often it was checked


func _ready() -> void:
	get_tree().create_timer(150.0).timeout.connect(func() -> void:
		print("FAIL: timed out")
		get_tree().quit(1))
	OfficeActions.local = true
	OS.low_processor_usage_mode_sleep_usec = 0   # headless, the engine rests 7 ms after each frame
	var window := get_tree().root.size
	var real := Layout.keyboard_px
	Layout.keyboard_px = func() -> int: return _px
	for phone: Array in PHONES:
		for feed: String in FEEDS:
			await _panels(phone, feed)
	for field: String in SENDS:
		_check(int(_seen_fields.get(field, 0)) > 0, "the field '%s' was checked %d times" % [field, int(_seen_fields.get(field, 0))])
	await _first_screen()
	await _thread()
	await _computer()
	Layout.keyboard_px = real
	Layout.insets = Vector4.ZERO
	Layout.force(false)
	get_tree().root.content_scale_size = Layout.DESKTOP_BASE
	get_tree().root.size = window
	print("test_keyboard: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


## A phone's screen, with two pixels to a point (a headless window is 64 pixels square).
func _screen(phone: Array) -> void:
	var points: Vector2i = phone[1]
	get_tree().root.content_scale_size = points
	get_tree().root.size = points * 2
	Layout.insets = phone[2]
	Layout.force(true, points.x > points.y)


## The keyboard covers the last `points` of the screen.
func _keyboard(points: float) -> void:
	_px = int(points * 2.0)
	await _frames(3)


func _hud(feed: String) -> Hud:
	_check(Feed.load_file(feed) == OK, "%s loads" % feed)
	var can := (Feed.snapshot["viewer"] as Dictionary)["can"] as Array
	if not can.has("message"):   # a message to somebody: a server that keeps them offers it
		can.append("message")
	var office := Office.new()   # its people only: it is not in the tree
	for p: Dictionary in Feed.snapshot["people"]:
		office.characters[String(p["id"])] = null
	var hud := WorldTheme.hud(Feed.office())
	hud.office = office
	add_child(hud)
	_board = BoardTest.FakeBoard.new(get_tree())
	_board.me = OfficeActions.me()
	_board.add("bob", "A thread", "Some text to read.", [_board.me], 12)
	hud.set_board(BoardState.new(_board.send))
	return hud


func _gone(hud: Hud) -> void:
	var office := hud.office
	hud.office = null
	hud.queue_free()
	office.free()
	get_viewport().gui_release_focus()
	await _frames(2)


func _arg(name: String) -> String:
	for p: Dictionary in Feed.shown_people():
		if String(p["id"]) != OfficeActions.me() and name == ("<agent>" if String(p.get("kind", "human")) == "agent" else "<other>"):
			return String(p["id"])
	match name:
		"<wait>":
			for w: Dictionary in Feed.snapshot.get("waits", []):
				if ReplyBar.can_reply(w):
					return String(w["id"])
			return ""
		"<thread>":
			return String((_board.threads[0] as Dictionary)["id"])
		"<agent>", "<other>":
			return ""
	return name


## Opens a panel anew, with the boxes to write in that a press opens (a message to somebody, an answer to a wait).
func _open(hud: Hud, kind: String, arg: String) -> Sheet:
	hud.close_panel()
	for c in hud.root.get_children():
		if c is Sheet:   # the closed one, now rather than once it has faded out
			hud.root.remove_child(c)
			c.queue_free()
	hud._panel = null
	hud._panel_kind = ""
	hud.open_panel(kind, arg)
	if hud._panel == null:
		return null
	await _frames(5)
	for b: Button in hud._panel.find_children("*", "Button", true, false):
		if b.name == "MessageOpen" or b.text == "✉️  Message":
			b.pressed.emit()
			break
	Engine.time_scale = 50.0   # the panel opens with a small move
	while hud._panel.frame.scale != Vector2.ONE:
		await _frames(1)
	Engine.time_scale = 1.0
	await _frames(5)
	get_viewport().gui_release_focus()
	await _frames(2)
	return hud._panel


func _fields(panel: Sheet) -> Array[Control]:
	var out: Array[Control] = []
	for c: Control in panel.find_children("*", "Control", true, false):
		if (c is LineEdit or c is TextEdit) and c.is_visible_in_tree() and bool(c.get("editable")):
			out.append(c)
	return out


func _name_of(field: Control) -> String:
	var c: Node = field.get_parent() if field.get_parent() is SpinBox else field
	return String(c.name) if not String(c.name).begins_with("@") else ""


## The button that sends what is in `field`: the last of its name or its words in the panel.
func _send_of(panel: Sheet, field: Control) -> Button:
	var name: String = SENDS.get(_name_of(field), "?")
	var out: Button = null
	for b: Button in panel.find_children("*", "Button", true, false):
		if String(b.name) == name or _name_of(field).is_empty() and b.text == name and field.get_parent().is_ancestor_of(b):
			out = b
	return out


## The same place and size, but for a point (a card's height is a part of the screen's, in whole points).
static func _same(a: Rect2, b: Rect2) -> bool:
	return a.position.distance_to(b.position) <= 1.5 and a.size.distance_to(b.size) <= 1.5


## Why a control is out of sight: over the screen's top, under the keyboard or out of the panel's list ("": it is not).
## Up and down only: what goes past the right edge is test_swipe's.
func _hidden(panel: Sheet, c: Control, keyboard: float) -> String:
	var r := c.get_global_rect()
	var end := get_viewport().get_visible_rect().size.y - keyboard
	if not c.is_visible_in_tree():
		return "hidden"
	if r.position.y < -0.6 or r.end.y > end + 0.6:
		return "from %.1f to %.1f of %.1f" % [r.position.y, r.end.y, end]
	var list := panel._scroll.get_global_rect()
	if panel._scroll.is_ancestor_of(c) and (r.position.y < list.position.y - 0.6 or r.end.y > list.end.y + 0.6):
		return "from %.1f to %.1f in a list from %.1f to %.1f" % [r.position.y, r.end.y, list.position.y, list.end.y]
	return ""


func _panels(phone: Array, feed: String) -> void:
	_screen(phone)
	var hud := _hud(feed)
	await _frames(3)
	var world := feed.get_file().get_basename()
	for kind: String in Hud.PANELS:
		for arg: String in ARGS.get(kind, [""]):
			var to := _arg(arg)
			if to.is_empty() and not arg.is_empty():
				continue   # this world has none
			var panel := await _open(hud, kind, to)
			if panel == null:
				continue
			for i in _fields(panel).size():
				var list := _fields(panel)
				if i < list.size():
					await _field("%s, %s, %s%s" % [phone[0], world, kind, " (%s)" % arg if not arg.is_empty() else ""], hud, panel, list[i], float(phone[3]))
	await _gone(hud)


## One field: the keyboard comes up for it, words are written, and the keyboard goes.
func _field(where: String, hud: Hud, panel: Sheet, field: Control, keyboard: float) -> void:
	var name := _name_of(field)
	var what := "%s, the field '%s'" % [where, name]
	_check(SENDS.has(name), "%s: the test knows the button that sends it (say it in SENDS)" % what)
	_seen_fields[name] = int(_seen_fields.get(name, 0)) + 1
	var send := _send_of(panel, field)
	_check(send != null, "%s: its button is there" % what)
	if send == null:
		return
	panel._scroll.scroll_vertical = 0
	await _frames(1)
	var before := panel.frame.get_global_rect()
	var tall := field.size.y
	var parts := HudRoom.parts(hud)
	var old := String(field.get("text"))
	field.grab_focus()
	await _frames(1)
	_check(panel.frame.get_global_rect().is_equal_approx(before), "%s: nothing moves before the keyboard comes" % what)
	for part: float in [0.2, 0.55, 0.9, 1.0]:
		var h := roundf(keyboard * part)
		await _keyboard(h)
		_check(is_equal_approx(Layout.keyboard, h), "%s: the keyboard is %d points high (%.1f)" % [what, h, Layout.keyboard])
		var end := get_viewport().get_visible_rect().size.y - h
		_check(panel.frame.get_global_rect().end.y <= end + 0.6, "%s: the panel ends over a keyboard of %d points (%.1f, not over %.1f)" % [what, h, panel.frame.get_global_rect().end.y, end])
		for c: Control in [field, send]:
			var gone := _hidden(panel, c, h)
			_check(gone.is_empty(), "%s: a keyboard of %d points: %s is in sight (%s)" % [what, h, "the field" if c == field else "its button '%s'" % send.text, gone])
	if field is TextEdit:
		var t := field as TextEdit
		t.text = "One line\nand another\nand another\nand another\nand another\nand the last one"
		t.set_caret_line(5)
		t.set_caret_column(16)
		await _keyboard(keyboard - 40.0)
		await _keyboard(keyboard)
		var caret := t.get_caret_draw_pos()
		_check(caret.y > 0.0 and caret.y <= t.size.y and t.size.y >= Sheet.LEAST_FIELD, "%s: the line being written is in sight (at %s of %s)" % [what, caret, t.size])
	var now := HudRoom.parts(hud)
	_check(str(now) == str(parts), "%s: the HUD under it stays where it is" % what)
	field.set("text", old)
	await _keyboard(0.0)   # Back, or the keyboard's own button: the field still has the focus
	_check(field.has_focus() and Layout.keyboard == 0.0 and panel._top.visible, "%s: the keyboard is gone, the panel is there with its title" % what)
	_check(_same(panel.frame.get_global_rect(), before) and is_equal_approx(field.size.y, tall),
		"%s: and as large as it was (%s, was %s; the field %.1f, was %.1f)" % [what, panel.frame.get_global_rect(), before, field.size.y, tall])
	# it goes with its field
	await _keyboard(keyboard)
	get_viewport().gui_release_focus()
	await _frames(3)
	_check(Layout.keyboard == 0.0 and _same(panel.frame.get_global_rect(), before), "%s: without a field there is no keyboard" % what)
	_px = 0
	await _frames(2)


func _first_screen() -> void:
	for phone: Array in PHONES:
		_screen(phone)
		var s := ConnectScreen.new()
		s.clipboard_offers = false
		s.paste_button = true
		s.worlds = "https://worlds.example.com"   # the tallest first start
		add_child(s)
		s._has_recent = false
		s._show_lists()
		await _frames(4)
		var before := s._card.get_global_rect()
		s._address.grab_focus()
		for part: float in [0.3, 0.8, 1.0]:
			var h := roundf(float(phone[3]) * part)
			await _keyboard(h)
			var end := get_viewport().get_visible_rect().size.y - h
			for c: Control in [s._address, s._connect_btn]:
				var r := c.get_global_rect()
				_check(r.position.y >= -0.6 and r.end.y <= end + 0.6, "%s, the first screen: a keyboard of %d points: %s is in sight (%.1f to %.1f of %.1f)" % [phone[0], h,
					"the address" if c == s._address else "Connect", r.position.y, r.end.y, end])
		_check(s._start.visible, "%s, the first screen: the words for an invite stay" % phone[0])
		s._address.release_focus()
		await _frames(3)
		s._list.scroll_vertical = 0
		await _frames(2)
		_check(Layout.keyboard == 0.0 and _same(s._card.get_global_rect(), before), "%s, the first screen: after it all is as it was" % phone[0])
		(s.find_child("Report", true, false) as Button).pressed.emit()
		var sheet := s.get_child(-1) as ReportPanel
		Engine.time_scale = 50.0
		while sheet.frame.scale != Vector2.ONE:
			await _frames(1)
		Engine.time_scale = 1.0
		await _frames(5)
		sheet._box.grab_focus()
		await _keyboard(float(phone[3]))
		for c: Control in [sheet._box, sheet._copy]:
			var gone := _hidden(sheet, c, float(phone[3]))
			_check(gone.is_empty(), "%s, the report over the first screen: '%s' is in sight (%s)" % [phone[0], c.name, gone])
		_px = 0
		s.queue_free()
		await _frames(2)


## The last words of a thread stay over the reply to them, and nothing moves under a finger.
func _thread() -> void:
	for phone: Array in PHONES:
		_screen(phone)
		var hud := _hud("res://demo/feed.json")
		await _frames(3)
		var panel := await _open(hud, "board", _arg("<thread>"))
		var list := panel._scroll
		list.scroll_vertical = 100000
		await _frames(2)
		var last := list.scroll_vertical + list.size.y
		_check(list.scroll_vertical > 0, "%s: the thread is longer than the screen" % phone[0])
		var field := panel.find_child("Reply", true, false) as TextEdit
		field.grab_focus()
		for h: float in [60.0, 130.0, float(phone[3])]:
			await _keyboard(h)
			_check(absf(list.scroll_vertical + list.size.y - last) <= 1.0, "%s: a keyboard of %d points: the last post stays over the reply (%.1f, was %.1f)" % [phone[0], h,
				list.scroll_vertical + list.size.y, last])
		await _keyboard(0.0)
		_check(absf(list.scroll_vertical + list.size.y - last) <= 1.0, "%s: and after it" % phone[0])
		# a finger is down on the field as the keyboard comes
		var at := field.get_global_rect().get_center()
		var was := field.get_global_rect()
		_touch(at, true)
		await _keyboard(float(phone[3]))
		_check(field.get_global_rect().is_equal_approx(was), "%s: nothing moves under a finger that is down" % phone[0])
		_touch(at, false)
		await _frames(3)
		_check(field.get_global_rect().end.y < was.end.y - 50.0 and field.has_focus(), "%s: it moves once the finger lifts" % phone[0])
		_px = 0
		await _gone(hud)


func _touch(at: Vector2, down: bool) -> void:
	var e := InputEventScreenTouch.new()
	e.index = 7
	e.position = get_viewport().get_final_transform() * at
	e.pressed = down
	Input.parse_input_event(e)
	Input.flush_buffered_events()


func _computer() -> void:
	Layout.insets = Vector4.ZERO
	Layout.force(false)
	get_tree().root.content_scale_size = Layout.DESKTOP_BASE
	get_tree().root.size = Layout.DESKTOP_BASE
	var hud := _hud("res://demo/feed.json")
	await _frames(3)
	var panel := await _open(hud, "board", _arg("<thread>"))
	var before := panel.frame.get_global_rect()
	(panel.find_child("Reply", true, false) as TextEdit).grab_focus()
	await _keyboard(300.0)
	_check(Layout.keyboard == 0.0 and panel.frame.get_global_rect().is_equal_approx(before), "a computer: no keyboard covers anything")
	_px = 0
	await _gone(hud)
