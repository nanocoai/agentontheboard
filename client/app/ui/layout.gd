extends Node
## The screen's layout (parity MD-06): desktop, or the phone layout of the web office's mobile rules (every phone, a
## window at most 600 points wide, or one at most 480 points tall on a touch screen). On the phone layout the 2D parts
## are measured in the screen's points (one unit is one point, as the web's CSS pixels): the HUD keeps to the screen's
## edges and its safe area (notch, home bar) with 44-point targets, panels fill the screen, cards rise from the bottom,
## the menu drops down under its button and the shop stacks its stage over its list. On the desktop layout the 2D
## parts scale with the window from 1600 x 900, as before.
## --phone forces the phone layout (a phone-sized window on a computer, for pictures and checks); --insets=l,t,r,b
## adds a safe area in points (a notch and a home bar on a computer).

signal changed   ## the layout switched between desktop and phone, or the phone turned

const DESKTOP_BASE := Vector2i(1600, 900)

var phone := false
var landscape := false
var insets := Vector4.ZERO   ## left, top, right, bottom of the safe area, in the 2D parts' units
var _updating := false


func _ready() -> void:
	get_window().size_changed.connect(_update)
	_update()


## Device pixels per point of the window's screen: 2 on a Retina Mac, the display's scale on Windows, about 2.6-3
## on a phone.
func ratio() -> float:
	if DisplayServer.get_name() == "headless":
		return 1.0
	var screen := get_window().current_screen
	var s := DisplayServer.screen_get_scale(screen)
	if s <= 1.0:
		var dpi := float(DisplayServer.screen_get_dpi(screen))
		if OS.get_name() == "Windows" and dpi > 0.0:
			s = dpi / 96.0
		elif OS.has_feature("mobile") and dpi > 0.0:
			s = dpi / 160.0
	return maxf(1.0, s)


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
