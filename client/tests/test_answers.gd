extends Node
## Checks that the answer to what one does in a panel is seen. A short message (Toasts) stood under the open panel: on a
## phone under every one, on a computer under the shop and all that reach the top, so a refused "Buy" was a dead button.
## - Every panel the HUD knows (Hud.PANELS), in the office, the soccer club and the padel club, on phones (one with a
##   notch, one held sideways), a computer and a small window: the message is drawn over it, inside the screen. One that
##   leaves the messages' place free leaves it where it is; else it stands right over the panel's foot.
## - It never covers the button that was pressed (each button of each panel, _presses) nor the field in use, with a
##   phone's keyboard open too (_field_in_use).
## - It takes no press: that goes to what is under it. Several at once: over a phone's panel the newest alone, elsewhere
##   three at most, as before. They go after their time (_several).
## - No panel is wider than a phone (an office's padel sheet and its shop's cards were: the close button out of sight).
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_answers.tscn      (TEST_VERBOSE=1 prints every check)

const BoardTest := preload("res://tests/test_board.gd")
const FEEDS := ["res://demo/feed.json", "res://demo/soccer.json", "res://demo/padel_feed.json"]
## A screen: its name, its size in points, its safe area, and its keyboard's height (0: a computer).
const SCREENS := [["a small phone", Vector2i(360, 640), Vector4.ZERO, 260],
	["a phone with a notch", Vector2i(390, 844), Vector4(0, 47, 0, 34), 336],
	["a phone held sideways", Vector2i(780, 360), Vector4(32, 0, 32, 0), 200],
	["a computer", Vector2i(1600, 900), Vector4.ZERO, 0],
	["a small window", Vector2i(1280, 680), Vector4.ZERO, 0]]
const ARGS := {"card": ["<other>", "<agent>"], "hello": ["<other>"], "wait": ["<wait>"], "score": ["paid", "ask"],
	"board": ["", "new", "<thread>"], "shop": ["all", "upgrades", "cards"], "about": ["", "parts"]}
const REFUSED := "You have 12 coins, and this takes 40. Your activity earns coins."
const WIDE_SHOP := 12.0   ## as much wider than a phone of 360 points the shop may be: the buttons under its stage

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _px := 0               ## the keyboard's height, in the window's pixels
var _board: BoardTest.FakeBoard
var _over := {}            ## "phone" and "computer" -> the panels that a message stood over
var _pressed := 0          ## how many buttons were pressed
var _fields := 0           ## how many fields were in use


func _ready() -> void:
	get_tree().create_timer(75.0, true, false, true).timeout.connect(func() -> void:
		print("FAIL: timed out")
		get_tree().quit(1))
	OfficeActions.local = true
	OS.low_processor_usage_mode_sleep_usec = 0   # headless, the engine rests 7 ms after each frame
	var window := get_tree().root.size
	var real := Layout.keyboard_px
	Layout.keyboard_px = func() -> int: return _px
	for screen: Array in SCREENS:
		for feed: String in FEEDS:
			await _panels(screen, feed)
		await _several(screen)
	for kind: String in ["shop", "padel", "rules", "news"]:
		for on: String in ["a phone", "a computer"]:
			_check(kind in _over.get(on, []), "on %s a message stood over the panel '%s' (%s)" % [on, kind, _over.get(on, [])])
	_check(_pressed > 400 and _fields > 10, "%d buttons were pressed, %d fields in use" % [_pressed, _fields])
	Layout.keyboard_px = real
	Layout.insets = Vector4.ZERO
	Layout.force(false)
	get_tree().root.content_scale_size = Layout.DESKTOP_BASE
	get_tree().root.size = window
	print("test_answers: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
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


func _screen_of(screen: Array) -> void:
	var points: Vector2i = screen[1]
	var phone := int(screen[3]) > 0
	get_tree().root.content_scale_size = points
	get_tree().root.size = points * 2
	Layout.insets = screen[2]
	Layout.force(phone, phone and points.x > points.y)


func _hud(feed: String) -> Hud:
	_check(Feed.load_file(feed) == OK, "%s loads" % feed)
	var can := (Feed.snapshot["viewer"] as Dictionary)["can"] as Array
	if not can.has("message"):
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


func _arg(name: String) -> String:
	match name:
		"<other>", "<agent>":
			for p: Dictionary in Feed.shown_people():
				if String(p["id"]) != OfficeActions.me() and (String(p.get("kind", "human")) == "agent") == (name == "<agent>"):
					return String(p["id"])
			return ""
		"<wait>":
			for w: Dictionary in Feed.snapshot.get("waits", []):
				if ReplyBar.can_reply(w):
					return String(w["id"])
			return ""
		"<thread>":
			return String((_board.threads[0] as Dictionary)["id"])
	return name


func _panels(screen: Array, feed: String) -> void:
	_screen_of(screen)
	var hud := _hud(feed)
	await _frames(3)
	hud.answer({"ok": false, "message": REFUSED}, "")
	await _frames(2)
	var free := hud.toasts.get_global_rect()   # where a message stands with no panel open
	for kind: String in Hud.PANELS:
		for arg: String in ARGS.get(kind, [""]):
			var to := _arg(arg)
			if to.is_empty() and not arg.is_empty():
				continue   # this world has none
			var panel := await _open(hud, kind, to)
			if panel != null:
				var what := "%s, %s, %s%s" % [screen[0], feed.get_file().get_basename(), kind, " (%s)" % arg if not arg.is_empty() else ""]
				await _one(what, hud, panel, free, kind)
				await _field_in_use(what, hud, panel, float(screen[3]))
	await _gone(hud)


func _gone(hud: Hud) -> void:
	var office := hud.office
	hud.office = null
	hud.queue_free()
	office.free()
	get_viewport().gui_release_focus()
	await _frames(2)


func _open(hud: Hud, kind: String, arg: String) -> Sheet:
	hud.close_panel()
	for c in hud.root.get_children():
		if c is Sheet:   # the closed one, now rather than once it has faded out
			hud.root.remove_child(c)
			c.queue_free()
	hud._panel = null
	hud._panel_kind = ""
	_clear(hud)
	hud.open_panel(kind, arg)
	var panel := hud._panel
	if panel == null:
		return null
	await _frames(3)
	for b: Button in panel.find_children("*", "Button", true, false):   # the box for a message to somebody, for an answer
		if b.name == "MessageOpen" or b.text == "✉️  Message":
			b.pressed.emit()
			break
	await _frames(2)
	Engine.time_scale = 50.0   # the panel opens with a small move
	while panel.frame.scale != Vector2.ONE or panel.frame.modulate.a < 1.0:
		await _frames(1)
	Engine.time_scale = 1.0
	await _frames(2)
	get_viewport().gui_release_focus()
	return panel


func _clear(hud: Hud) -> void:
	for c in hud.toasts.get_children():
		hud.toasts.remove_child(c)
		c.queue_free()


func _screen() -> Rect2:
	var ins := Layout.insets
	var size := get_viewport().get_visible_rect().size
	return Rect2(ins.x, ins.y, size.x - ins.x - ins.z, size.y - ins.y - maxf(ins.w, Layout.keyboard)).grow(0.6)


## A message while this panel is open: its place, and what it keeps off.
func _one(what: String, hud: Hud, panel: Sheet, free: Rect2, kind: String) -> void:
	hud.answer({"ok": false, "message": REFUSED}, "")
	await _frames(2)
	var at := hud.toasts.get_global_rect()
	var frame := panel.frame.get_global_rect()
	_check(hud.toasts.is_greater_than(panel), "%s: the message is drawn over the panel" % what)
	_check(_screen().encloses(at), "%s: and is in sight (%s)" % [what, at])
	if not frame.intersects(free):
		_check(not frame.intersects(at) and (Layout.phone or at.is_equal_approx(free)), "%s: it stays at its place (%s, without the panel %s)" % [what, at, free])
	if frame.intersects(at):
		var on := "a phone" if Layout.phone else "a computer"
		_over[on] = _over.get(on, []) + [kind]
		var foot := panel.foot()
		_check(foot == null or at.end.y <= foot.get_global_rect().position.y, "%s: right over the panel's foot (%s)" % [what, at])
	if Layout.phone:
		var most := get_viewport().get_visible_rect().size.x + (WIDE_SHOP if kind == "shop" else 0.6)
		_check(frame.size.x <= most, "%s: the panel is as wide as the phone at most (%.0f)" % [what, frame.size.x])
	_presses(what, hud, panel, Rect2())


## Each button of the panel that is in sight, pressed: the message keeps off it, and off the field in use.
func _presses(what: String, hud: Hud, panel: Sheet, field: Rect2) -> void:
	for b: BaseButton in panel.frame.find_children("*", "BaseButton", true, false):
		var r := b.get_global_rect()
		if b.is_visible_in_tree() and _screen().encloses(r) and _in_list(panel, b, r):
			_press(panel, r)
			HudRoom.place_toasts(hud)
			var at := hud.toasts.get_global_rect()
			_pressed += 1
			if field.has_area() and _screen().size.y < field.size.y + r.size.y + at.size.y + 16.0:   # no room for all three
				_check(not at.intersects(field) and _screen().encloses(at), "%s: '%s' is pressed: it keeps off the field at least (%s)" % [what, _words(b), at])
				continue
			_check(not at.intersects(r) and not at.intersects(field) and _screen().encloses(at),
				"%s: it keeps off the pressed button '%s' (%s, the message %s%s)" % [what, _words(b), r, at, ", the field %s" % field if field.has_area() else ""])
	panel._pressed = Rect2()


## Whether a button in a list is in sight there.
func _in_list(panel: Sheet, b: Control, r: Rect2) -> bool:
	var up := b.get_parent()
	while up != panel:
		if up is ScrollContainer and not (up as Control).get_global_rect().grow(0.6).encloses(r):
			return false
		up = up.get_parent()
	return true


func _words(b: BaseButton) -> String:
	return (b as Button).text.left(30) if b is Button and not (b as Button).text.is_empty() else String(b.name)


## A press as the panel hears it (its button is not pressed: that would do something).
func _press(panel: Sheet, r: Rect2) -> void:
	var e := InputEventMouseButton.new()
	e.button_index = MOUSE_BUTTON_LEFT
	e.pressed = true
	e.position = r.get_center()
	var outside := panel.close_outside
	panel.close_outside = false
	panel._input(e)
	panel.close_outside = outside


## Each field of the panel in use, on a phone with the keyboard open: the message keeps off it, whatever is pressed.
func _field_in_use(what: String, hud: Hud, panel: Sheet, keyboard: float) -> void:
	for field: Control in panel.find_children("*", "Control", true, false):
		if not (field is LineEdit or field is TextEdit) or not field.is_visible_in_tree() or not bool(field.get("editable")):
			continue
		field.grab_focus()
		_px = int(keyboard * 2.0)
		await _frames(4)
		HudRoom.place_toasts(hud)
		var at := hud.toasts.get_global_rect()
		_fields += 1
		_check(hud.toasts.get_child_count() > 0 and not at.intersects(field.get_global_rect()) and _screen().encloses(at),
			"%s: it keeps off the field in use (%s, the message %s, a keyboard of %.0f)" % [what, field.get_global_rect(), at, Layout.keyboard])
		_presses("%s, its field in use" % what, hud, panel, field.get_global_rect())
		get_viewport().gui_release_focus()
		_px = 0
		await _frames(3)


## Three messages at once over the shop, a press on them, and their end.
func _several(screen: Array) -> void:
	_screen_of(screen)
	var hud := _hud(FEEDS[0])
	await _frames(3)
	var panel := await _open(hud, "shop", "all")
	for i in 4:
		hud.toast("Message %d" % i, "info")
	await _frames(2)
	var said := hud.toasts.find_children("*", "Label", true, false).map(func(l: Label) -> String: return l.text)
	var want := ["Message 3"] if Layout.phone else ["Message 1", "Message 2", "Message 3"]
	_check(said == want, "%s: four messages at once over the shop: %s" % [screen[0], said])
	var at := hud.toasts.get_global_rect()
	var shop := panel as ShopPanel
	var was := shop._sel
	var under: Array[Vector2] = []
	for card: Control in shop._list.find_children("*", "PanelContainer", true, false):
		var seen := card.get_global_rect().intersection(shop._list_scroll.get_global_rect()).intersection(at)
		if seen.has_area():
			under.append(seen.get_center())
	if not under.is_empty():
		_click(under[0])
	await _frames(2)
	_check(shop._sel != was, "%s: a press on the message picks the shop's thing under it ('%s', then '%s')" % [screen[0], was, shop._sel])
	var since := Time.get_ticks_msec()
	Engine.time_scale = 50.0
	while hud.toasts.get_child_count() > 0 and Time.get_ticks_msec() - since < 2000:
		await _frames(1)
	Engine.time_scale = 1.0
	_check(hud.toasts.get_child_count() == 0 and hud._panel == panel, "%s: they go after their time, the shop stays" % screen[0])
	await _gone(hud)


func _click(at: Vector2) -> void:
	for down: bool in [true, false]:
		var e := InputEventMouseButton.new()
		e.button_index = MOUSE_BUTTON_LEFT
		e.position = at
		e.global_position = at
		e.pressed = down
		get_viewport().push_input(e, true)
