class_name HintLine
extends RefCounted
## How to look around, in plain words, for somebody's first times in a club or the class: "Drag to look around · scroll
## to come closer · press a person or a place" (with a finger: pinch and tap). A part that the person has done goes, and
## the line goes with its last part. It also goes by itself after a while (SHOWS_S), and after it has done so TIMES times
## it stays away. H brings all of it back, with the keys.
## It is the HUD's help line (Hud._help): at the bottom left on a computer, as the office's; on an upright phone in the
## middle above the first steps, while nothing else is there. A phone held sideways has no room for it, nor has a low
## window (fits): there it would lie over the viewer's own robot.

const KEPT := "hints"       ## AppSettings, hud: {a part: true once it was used, TIMES_KEPT: how often the line went by itself}
const TIMES_KEPT := "shown"
const SHOWS_S := 40.0
const TIMES := 3
const LEAST := 620.0        ## the least height for it in an upright phone's window (points)
const PARTS := ["drag", "zoom", "press"]
const MOUSE := {"drag": "drag to look around", "zoom": "scroll to come closer", "press": "press a person or a place"}
const FINGER := {"drag": "drag to look around", "zoom": "pinch to come closer", "press": "tap a person or a place"}
const KEYS := "keys: C camera, S shop, M menu, Esc close"

var hud: WorldHud
var _asked := false        ## H: all of it, whatever was used
var _kept := {}            ## what this device keeps of it (KEPT), read once: the HUD asks says() in every frame
var _fades: Tween


func _init(for_hud: WorldHud) -> void:
	hud = for_hud
	var kept: Variant = AppSettings.get_value("hud", KEPT, {})
	if kept is Dictionary:
		_kept = (kept as Dictionary).duplicate()
	if hud._help_fades != null:
		hud._help_fades.kill()
	if not Bench.enabled and not hud.opening():
		begin()
	write()


## There is a world to look at (Hud.opening is over): from now on the line shows, for its while.
func begin() -> void:
	if not _asked:
		_fade_after(SHOWS_S)


## The person did this once: it needs no hint any more. (Over a sky where the world is still to come they did not.)
func used(part: String) -> void:
	if hud.opening() or _kept.get(part, false) == true:
		return
	_keep(part, true)
	write()


## Whether there is something to say now.
func says() -> bool:
	return _asked or (not _left().is_empty() and int(_kept.get(TIMES_KEPT, 0)) < TIMES)


## Whether an upright phone's window has the height for it, between the people and the first steps.
func fits() -> bool:
	return hud.root.get_viewport_rect().size.y - Layout.insets.y - Layout.insets.w >= LEAST


## H: the whole line comes, or goes.
func toggle() -> void:
	_asked = not (_asked and hud._help.modulate.a > 0.5)
	if _fades != null:
		_fades.kill()
	hud._help.modulate.a = 1.0 if _asked else 0.0
	write()


## Writes the line for the screen as it is now, and puts it in its place.
func write() -> void:
	var line := hud._help
	var l := line.get_child(0) as Label
	var words := FINGER if finger() else MOUSE
	var parts := PackedStringArray()
	for p: String in PARTS if _asked else _left():
		parts.append(Hebrew.say(words[p]))
	if _asked and not finger():
		parts.append(Hebrew.say(KEYS))
	var text := " · ".join(parts)
	l.text = text.left(1).to_upper() + text.substr(1)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	line.reset_size()
	if not Layout.phone:
		line.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT, Control.PRESET_MODE_MINSIZE, 16)
		return
	var room := line.get_viewport_rect().size.x - Layout.insets.x - Layout.insets.z - 16.0
	if line.get_combined_minimum_size().x > room and parts.size() > 1:   # its last part goes on to a second line
		var first := " · ".join(parts.slice(0, parts.size() - 1))
		l.text = first.left(1).to_upper() + first.substr(1) + "\n" + parts[parts.size() - 1]
		line.reset_size()
	line.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM, Control.PRESET_MODE_MINSIZE)
	var steps := hud.first.get_combined_minimum_size().y + 6.0 if hud.first != null and hud.first.visible else 0.0
	line.offset_bottom = -(Layout.bar() + hud.pills_over_bar() + steps)
	line.offset_top = line.offset_bottom - line.get_combined_minimum_size().y


## Whether the person uses a finger here, and not a mouse. (An iPad's browser says that it is a Mac: Quality.web_computer
## knows it is none.)
static func finger() -> bool:
	return Layout.phone or OS.has_feature("mobile") or OS.has_feature("web") and not Quality.web_computer()


## The parts the person has not used yet.
func _left() -> Array:
	return PARTS.filter(func(p: String) -> bool: return _kept.get(p, false) != true)


func _keep(what: String, value: Variant) -> void:
	_kept[what] = value
	AppSettings.set_value("hud", KEPT, _kept.duplicate())


## The line goes by itself after `s` seconds; each time it did so counts (TIMES).
func _fade_after(s: float) -> void:
	_fades = hud._help.create_tween()
	_fades.tween_interval(s)
	_fades.tween_property(hud._help, "modulate:a", 0.0, 1.0)
	_fades.tween_callback(func() -> void: _keep(TIMES_KEPT, int(_kept.get(TIMES_KEPT, 0)) + 1))
