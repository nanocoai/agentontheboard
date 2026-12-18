extends Node
## The screen's layout (parity MD-06): desktop, or the phone layout of the web office's mobile rules (every phone, a
## window at most 600 points wide, or one at most 480 points tall on a touch screen). On the phone layout the 2D parts
## are measured in the screen's points (one unit is one point, as the web's CSS pixels): the HUD keeps to the screen's
## edges and its safe area (notch, home bar) with 44-point targets, panels fill the screen, cards rise from the bottom,
## the menu drops down under its button and the shop stacks its stage over its list. On the desktop layout the 2D
## parts scale with the window from 1600 x 900, as before.
## --phone forces the phone layout (a phone-sized window on a computer, for pictures and checks); --insets=l,t,r,b
## adds a safe area in points (a notch and a home bar on a computer).
## A phone's keyboard lies over the app, whose window stays as it is: what has a text field makes room for it (Sheet, the
## connect screen), by `keyboard` and keyboard_moved. The HUD under it stays where it is. In a phone's browser too: the
## page tells its height (WebPage.keyboard_px), and the engine's text field there needs two more things (browser_keyboard).
## A finger's mouse copy leaves the screen once the finger is up (_finger_up): else what lies where it lifted keeps its
## hover look, as a row that stays lit after a swipe.

signal changed   ## the layout switched between desktop and phone, or the phone turned
signal keyboard_moved   ## `keyboard` has another height: a phone's keyboard comes and goes over some frames

const DESKTOP_BASE := Vector2i(1600, 900)

var phone := false
var landscape := false
var insets := Vector4.ZERO   ## left, top, right, bottom of the safe area, in the 2D parts' units
var keyboard := 0.0          ## how far up a phone's keyboard covers the screen now, in the 2D parts' units
## The same in the window's pixels, as the system says it, or in a browser the page (the engine does not know it there).
## Tests stand in for a keyboard here (headless there is none).
var keyboard_px := func() -> int:
	var page := WebPage.keyboard_px()
	if page >= 0:
		return page
	return DisplayServer.virtual_keyboard_get_height() if DisplayServer.has_feature(DisplayServer.FEATURE_VIRTUAL_KEYBOARD) else 0
## A phone's browser, with the engine's own text field that its keyboard types into (client/web/shell.html turns it on for
## phones). It types a long field's whole text anew at each key, and the field then says text_set and not text_changed
## (_on_focus); and it opens only for a field that takes the focus inside a touch (SwipeList._type_now).
var browser_keyboard := OS.has_feature("web") and DisplayServer.has_feature(DisplayServer.FEATURE_VIRTUAL_KEYBOARD)
var finger_leaves := true   ## a finger's mouse copy leaves the screen once it is up (_finger_up; tests turn it off)
## Whether the person asks their system for less motion (a browser says it for every system; the apps on a Mac and on
## Windows): what comes in with a jump is then just there. Tests stand in for the system here.
var less_motion := func() -> bool:
	if OS.has_feature("web"):
		return bool(JavaScriptBridge.get_interface("window").matchMedia("(prefers-reduced-motion: reduce)").matches)
	return DisplayServer.accessibility_should_reduce_animation() == 1
var _updating := false
var _lifted := -1   ## the frame in which a finger lifted, until its mouse copy has left the screen (-1: none)


func _ready() -> void:
	get_window().size_changed.connect(_update)
	get_window().window_input.connect(_finger_up)
	get_viewport().gui_focus_changed.connect(_on_focus)
	_update()


## Device pixels per point of the window's screen: 2 on a Retina Mac, the display's scale on Windows, about 2.6-3
## on a phone.
func ratio() -> float:
	if DisplayServer.get_name() == "headless":
		return 1.0
	var screen := get_window().current_screen
	return display_ratio(DisplayServer.screen_get_scale(screen), DisplayServer.screen_get_dpi(screen),
		OS.get_name(), OS.has_feature("mobile"))


## On Android Godot's screen scale depends on window size. It can change on rotation,
## even when the device density stays the same. Keep touch targets in Android dp.
static func display_ratio(scale: float, dpi: int, platform: String, mobile: bool) -> float:
	if dpi > 0:
		if platform == "Android" or (mobile and scale <= 1.0):
			return maxf(1.0, dpi / 160.0)
		if platform == "Windows" and scale <= 1.0:
			return maxf(1.0, dpi / 96.0)
	return maxf(1.0, scale)


## The keyboard is there for the field that has the focus: without one it is gone, or on its way out. Nothing moves under a
## finger that is down: what it presses stays there, and a field does not take the move for a drag over its text.
func _process(_delta: float) -> void:
	if _lifted >= 0 and Engine.get_process_frames() > _lifted + 1:
		_away()
	var on := get_viewport().gui_get_focus_owner()
	var px := maxi(0, keyboard_px.call()) if phone and (on is LineEdit or on is TextEdit) else 0
	var now := px * get_viewport().get_visible_rect().size.y / maxf(1.0, get_window().size.y)
	if is_equal_approx(now, keyboard) or Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT):
		return
	keyboard = now
	keyboard_moved.emit()


## A finger's mouse copy stays where the finger lifted, and what lies there keeps its hover look: a row stays lit after a
## swipe, a button after a tap, and a tooltip may come. Two frames after the finger is up (what waited in a list gets its
## click first: SwipeList), the copy leaves the screen. A mouse stays where it is.
func _finger_up(e: InputEvent) -> void:
	var mb := e as InputEventMouseButton
	if finger_leaves and mb != null and mb.device == InputEvent.DEVICE_ID_EMULATION and mb.button_index == MOUSE_BUTTON_LEFT \
			and not mb.pressed:
		_lifted = Engine.get_process_frames()


func _away() -> void:
	_lifted = -1
	if Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT):   # the next finger is down already
		return
	var away := InputEventMouseMotion.new()
	away.device = InputEvent.DEVICE_ID_EMULATION
	away.position = Vector2(-9999, -9999)
	away.global_position = away.position
	get_viewport().push_input(away, true)


## A phone's browser (browser_keyboard) types a long field's whole text anew at each key, and the field then says text_set
## and not text_changed, which the panels listen to (a draft, a count, the Send button): from its first focus on it says
## both while it has the focus (what the app sets in a field elsewhere says only text_set, as before).
func _on_focus(c: Control) -> void:
	if browser_keyboard and c is TextEdit and not c.has_meta(&"typed_in_page"):
		c.set_meta(&"typed_in_page", true)
		var long := c as TextEdit
		long.text_set.connect(func() -> void:
			if long.has_focus():
				long.text_changed.emit())


## The bottom bar's height on the phone layout (the web's --bar: 68 points and the home bar).
func bar() -> float:
	return 68.0 + insets.w


func _update() -> void:
	if _updating:
		return
	_updating = true
	var win := get_window()
	var pts := Vector2(win.size) / ratio()
	var headless := DisplayServer.get_name() == "headless"   # no window: the desktop layout unless --phone
	var p := OS.has_feature("mobile") or Bench.args.has("phone") or (not headless and (pts.x <= 600.0
		or (pts.y <= 480.0 and DisplayServer.is_touchscreen_available())))
	var want := Vector2i(maxi(1, roundi(pts.x)), maxi(1, roundi(pts.y))) if p else DESKTOP_BASE
	if not headless and win.content_scale_size != want:
		win.content_scale_size = want
	insets = _insets(win, p)
	var l := pts.x > pts.y
	_updating = false
	if p != phone or (p and l != landscape):
		phone = p
		landscape = l
		Ui.set_phone(p)
		changed.emit()


## For tests: the phone layout on or off whatever the window is.
func force(p: bool, l := false) -> void:
	phone = p
	landscape = l
	Ui.set_phone(p)
	changed.emit()


func _insets(win: Window, p: bool) -> Vector4:
	if not p:
		return Vector4.ZERO
	var arg := String(Bench.args.get("insets", ""))
	if not arg.is_empty():
		var v := arg.split(",")
		if v.size() == 4:
			return Vector4(float(v[0]), float(v[1]), float(v[2]), float(v[3]))
	if not OS.has_feature("mobile"):
		return Vector4.ZERO
	var safe := DisplayServer.get_display_safe_area()
	var px := Vector2(win.size)
	var units := win.get_visible_rect().size
	if px.x <= 0.0 or units.x <= 0.0 or safe.size.x <= 0:
		return Vector4.ZERO
	var k := units.x / px.x   # 2D units per device pixel
	var pos := Vector2(safe.position) - Vector2(win.position)
	return Vector4(maxf(0.0, pos.x) * k, maxf(0.0, pos.y) * k, maxf(0.0, px.x - pos.x - safe.size.x) * k,
		maxf(0.0, px.y - pos.y - safe.size.y) * k)
