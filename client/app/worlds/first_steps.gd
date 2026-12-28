class_name FirstSteps
extends PanelContainer
## First steps: a small card for someone who is new in a club (or in the class), under the HUD's other cards: three
## things to do, each with a tick, and a press that does it or leads there. Which they are, the world says
## (WorldHud.first_steps). A step is done when the feed says so (a hello, minutes, a game's result) or when the app saw
## the person do it (did: a proof that still waits, a game against the computer), and then stays done. The card goes
## when all are done, at ×, or once the person is new no longer (HelloSheet.is_new), and does not come back: the app
## keeps that on this device, for this person in this world. It waits while the world's name shows at the start, while
## the camera frames a room, and in TV mode.
## On a phone three rows would cover the people: there it is one line among the middle's pills (WorldHud.place_steps): the
## next step, and a small tick for each.

const KEPT := "first_steps"   ## AppSettings, hud: a person in a world -> {a step's id: true, GONE: true}
const GONE := "gone"
const DONE_S := 3.5           ## how long the card says that all is done, in sight, before it goes
const SMALL_TICK := 14.0      ## the one line's ticks (points)
const ROW_GAP := 9            ## between a row's parts
const ROW_EDGES := 18         ## left and right of them

static var current: FirstSteps   ## the HUD's card, for the panels and games that see a step done (did)

var hud: WorldHud
var steps: Array[Dictionary] = []   ## the world's steps as last read: [{id, text, done, go: Callable}]
var wanted := false                 ## the person is new here, and the card has not gone
var _came := false                  ## it was in sight: then it also says that all is done
var _left := -1.0                   ## all is done: how long the card still shows (s); -1: not yet
var _going := false                 ## it fades out for good
var _v: BoxContainer                ## the card's rows under each other, or its one line
var _top: HBoxContainer             ## the card's head: FIRST STEPS, how many are done, ×
var _head: Label
var _count: Label
var _x: Button
var _tail: HBoxContainer            ## the one line's end: a small tick for each step, ×
var _ticks: HBoxContainer
var _tail_x: Button
var _rows := {}                     ## a step's id -> {row: Button, parts, tick, text, arrow}


func _init(for_hud: WorldHud = null) -> void:
	hud = for_hud
	name = "FirstSteps"
	visible = false
	size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	mouse_filter = Control.MOUSE_FILTER_STOP   # a press beside a row is no press on the world behind the card
	_v = BoxContainer.new()
	_v.vertical = true
	_v.add_theme_constant_override("separation", 2)
	_v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_v)
	_top = Ui.hbox(8)
	_top.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var pad := Control.new()
	pad.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_top.add_child(pad)
	_head = Ui.label("FIRST STEPS", "Small")
	_head.add_theme_font_override("font", Ui.spaced(800, 2))
	_head.add_theme_color_override("font_color", Ui.MINT)
	_top.add_child(_head)
	_count = Ui.label("", "Small")
	_count.name = "Count"
	_count.add_theme_color_override("font_color", Ui.BODY)
	_top.add_child(_count)
	var gap := Ui.spacer()
	gap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_top.add_child(gap)
	_x = _close_button()
	_top.add_child(_x)
	_v.add_child(_top)
	_tail = Ui.hbox(2)
	_tail.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_ticks = Ui.hbox(4)
	_ticks.name = "Ticks"
	_ticks.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_tail.add_child(_ticks)
	_tail_x = _close_button()
	_tail.add_child(_tail_x)
	_v.add_child(_tail)


func _close_button() -> Button:
	var b := Ui.button("×", "Close", put_away)
	b.name = "Close"
	b.tooltip_text = "Put this away"
	return b


func _enter_tree() -> void:
	current = self


func _exit_tree() -> void:
	if current == self:
		current = null


# --- what is done --------------------------------------------------------------------------------------------------

## Whether this step is one of the person's, and not done yet.
func has_open(step: String) -> bool:
	return wanted and steps.any(func(s: Dictionary) -> bool: return s["id"] == step and not s["done"])


## The app saw the viewer do this step: it stays done. (An office has no card, and nothing is kept.)
static func did(step: String) -> void:
	if is_instance_valid(current) and current.wanted:
		_keep(step)
		current.refresh()


## What the app keeps of this person in this world: {a step's id: true}.
static func seen() -> Dictionary:
	var mine: Variant = _all().get(_who())
	return mine if mine is Dictionary else {}


static func _all() -> Dictionary:
	var v: Variant = AppSettings.get_value("hud", KEPT, {})
	return v if v is Dictionary else {}


static func _who() -> String:
	return "%s %s" % [String(Feed.office().get("id", "")), OfficeActions.me()]


static func _keep(what: String) -> void:
	var all := _all().duplicate()
	var mine := seen().duplicate()
	if mine.get(what, false) == true:
		return
	mine[what] = true
	all[_who()] = mine
	AppSettings.set_value("hud", KEPT, all)


# --- the card ------------------------------------------------------------------------------------------------------

## Reads the steps again: from the feed, and what the app saw. It comes and goes in follow(). In TV mode, where the card
## waits and nobody adds activity, the steps stay as they were.
func refresh() -> void:
	if hud._tv:
		return
	var p := Feed.person(OfficeActions.me())
	var new := not p.is_empty() and String(p.get("kind", "human")) != "agent" and HelloSheet.is_new(p)
	if OS.is_debug_build() and Bench.args.has("first-steps"):   # pictures (-- --first-steps): for a demo's viewer too
		new = not p.is_empty()
	var kept := seen() if new else {}
	wanted = new and kept.get(GONE, false) != true
	if not wanted:
		return
	steps = hud.first_steps(kept)
	if steps.is_empty():
		wanted = false
		return
	for s in steps:
		if s["done"] and kept.get(s["id"], false) != true:
			_keep(s["id"])   # the feed's lines of it go one day: done stays done
	var open := steps.filter(func(s: Dictionary) -> bool: return not s["done"]).size()
	if open > 0:
		_left = -1.0
	elif not _came:
		put_away()   # done before the card ever showed (on another device, on the board's page)
		return
	elif _left < 0.0:
		_left = DONE_S
		Sfx.play("ok")
	_fill()


## The card comes or goes as the moment has it; the HUD calls this each frame.
func follow(delta: float) -> void:
	if _going:
		return
	var show := wanted and not hud.hides_steps()
	if show != visible:
		visible = show
		if show:
			_came = true
			modulate.a = 0.0
			create_tween().tween_property(self, "modulate:a", 1.0, 0.35)
		hud.steps_moved()
	if show and _left >= 0.0 and is_visible_in_tree() and hud.panel_kind().is_empty():
		_left -= delta
		if _left < 0.0:
			put_away()


## The card goes for good: ×, or all done.
func put_away() -> void:
	_keep(GONE)
	wanted = false
	if not visible or _going:
		return
	_going = true
	var tw := create_tween()
	tw.tween_property(self, "modulate:a", 0.0, 0.25)
	tw.tween_callback(func() -> void:
		_going = false
		visible = false
		hud.steps_moved())


func _fill() -> void:
	var ids := steps.map(func(s: Dictionary) -> String: return s["id"])
	if ids != _rows.keys():
		for id: String in _rows:
			_v.remove_child(_rows[id]["row"])
			(_rows[id]["row"] as Control).queue_free()
		_rows.clear()
		for id: String in ids:
			_rows[id] = _make_row(id)
	var done := 0
	var next := ""
	for s in steps:
		if s["done"]:
			done += 1
		elif next.is_empty():
			next = s["id"]
	_head.text = "FIRST STEPS" if done < steps.size() else "ALL DONE"
	_count.text = Hebrew.say("%d of %d") % [done, steps.size()] if done < steps.size() else "Have fun!"
	for i in maxi(_ticks.get_child_count(), steps.size()):
		if i >= _ticks.get_child_count():
			_ticks.add_child(Tick.new(SMALL_TICK))
		var tick := _ticks.get_child(i) as Tick
		tick.visible = i < steps.size()
		if tick.visible:
			tick.put(steps[i]["done"], steps[i]["id"] == next)
	for s in steps:
		var r: Dictionary = _rows[s["id"]]
		var row := r["row"] as Button
		var on: bool = s["done"]
		var is_next: bool = s["id"] == next
		(r["text"] as Label).text = s["text"]
		(r["text"] as Label).add_theme_color_override("font_color", Ui.MUTED if on else Ui.TEXT)
		(r["tick"] as Tick).put(on, is_next)
		(r["arrow"] as Control).modulate.a = 0.0 if on else 1.0
		row.set_meta("next", is_next)
		row.mouse_filter = Control.MOUSE_FILTER_IGNORE if on else Control.MOUSE_FILTER_STOP
		var calm := Ui.box(Color(Ui.MINT, 0.12) if is_next else Color(0, 0, 0, 0), 10, Color(Ui.MINT, 0.4 if is_next else 0.0), 1)
		var lit := Ui.box(Color(Ui.MINT, 0.2), 10, Color(Ui.MINT, 0.55), 1)
		for state: String in ["normal", "hover", "pressed", "hover_pressed"]:
			row.add_theme_stylebox_override(state, calm if state == "normal" else lit)
	dress()


func _make_row(id: String) -> Dictionary:
	var b := Button.new()
	b.name = "Step_" + id
	b.focus_mode = Control.FOCUS_NONE
	b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.pressed.connect(func() -> void: _go(id))
	var h := Ui.hbox(ROW_GAP)
	h.mouse_filter = Control.MOUSE_FILTER_IGNORE
	h.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	h.offset_left = 8
	h.offset_right = 8 - ROW_EDGES
	b.add_child(h)
	var tick := Tick.new()
	h.add_child(tick)
	var text := Ui.label("", "Heading")
	text.name = "Text"
	text.add_theme_font_size_override("font_size", 14)
	text.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	h.add_child(text)
	var gap := Ui.spacer()
	gap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	h.add_child(gap)
	var arrow := Ui.label("›", "Heading")
	arrow.add_theme_color_override("font_color", Ui.MINT)
	arrow.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	h.add_child(arrow)
	_v.add_child(b)
	_v.move_child(_tail, -1)
	return {"row": b, "tick": tick, "text": text, "gap": gap, "arrow": arrow}


## The card or the one line, with rows that a finger can press on a phone. The HUD dresses it for a new layout too, before
## what stands over it (WorldHud._apply_layout).
func dress() -> void:
	var line := hud.steps_small()
	var open := _rows.values().any(func(r: Dictionary) -> bool: return bool((r["row"] as Button).get_meta("next", false)))
	_v.vertical = not line
	_top.visible = not line or not open   # all done: the one line says so too
	_tail.visible = line and open
	var m := Vector4(4, 3, 4, 3) if line else Vector4(8, 6, 8, 8)
	add_theme_stylebox_override("panel", Ui.box(Ui.GLASS, 14, Color(Ui.MINT, 0.5), 1, m, 14))
	_x.custom_minimum_size = Vector2(44, 38) if Layout.phone else Vector2(28, 26)
	_tail_x.custom_minimum_size = Vector2(44, 44)
	hud.place_steps()
	# how wide a row may be: on a phone what the line leaves it, and a long name there ends in …
	var room := hud.pills_room() - m.x - m.z - _tail.get_combined_minimum_size().x - 2.0 if line else INF
	for id: String in _rows:
		var r: Dictionary = _rows[id]
		var row := r["row"] as Button
		var text := r["text"] as Label
		row.visible = not line or bool(row.get_meta("next", false))
		(r["tick"] as Control).visible = not line
		var wide := _wide(r, line)
		var cut := wide > room
		text.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS if cut else TextServer.OVERRUN_NO_TRIMMING
		text.size_flags_horizontal = Control.SIZE_EXPAND_FILL if cut else Control.SIZE_FILL
		(r["gap"] as Control).visible = not cut
		row.custom_minimum_size = Vector2(minf(wide, room), 44.0 if Layout.phone else 34.0)


## How wide a row is with all its words. Counted from its parts, and not asked of its box: a label that may end in … asks
## for no width, so the answer would depend on what is cut now, and the row would go back and forth.
func _wide(r: Dictionary, line: bool) -> float:
	var text := r["text"] as Label
	var words := text.get_theme_font("font").get_string_size(text.text, HORIZONTAL_ALIGNMENT_LEFT, -1, text.get_theme_font_size("font_size")).x
	var tick := 0.0 if line else (r["tick"] as Control).custom_minimum_size.x + ROW_GAP
	return ceilf(tick + words + (r["arrow"] as Control).get_combined_minimum_size().x) + 1.0 + 2.0 * ROW_GAP + ROW_EDGES


func _go(id: String) -> void:
	for s in steps:
		if s["id"] == id and not s["done"]:
			(s["go"] as Callable).call()
			return


## A step's tick: an open ring (the next step's in mint), or a mint disc with a check, which pops as it comes. It is drawn
## 20 points wide, and smaller by its size.
class Tick:
	extends Control

	var _on := false
	var _next := false
	var _built := false

	func _init(px := 20.0) -> void:
		custom_minimum_size = Vector2(px, px)
		pivot_offset = Vector2(px, px) / 2.0
		size_flags_vertical = Control.SIZE_SHRINK_CENTER
		mouse_filter = Control.MOUSE_FILTER_IGNORE

	func put(on: bool, next: bool) -> void:
		if on and not _on and _built and is_visible_in_tree():
			scale = Vector2(0.4, 0.4)
			create_tween().tween_property(self, "scale", Vector2.ONE, 0.45).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
		_built = true
		_on = on
		_next = next
		queue_redraw()

	func _draw() -> void:
		draw_set_transform(Vector2.ZERO, 0.0, custom_minimum_size / 20.0)
		var c := Vector2(10, 10)
		if not _on:
			draw_arc(c, 8.0, 0.0, TAU, 40, Ui.MINT if _next else Color(Ui.MUTED, 0.8), 1.8, true)
			return
		draw_circle(c, 9.0, Ui.MINT, true, -1.0, true)
		draw_polyline(PackedVector2Array([c + Vector2(-4.0, 0.4), c + Vector2(-1.2, 3.4), c + Vector2(4.4, -3.2)]), Ui.ON_MINT, 2.2, true)
