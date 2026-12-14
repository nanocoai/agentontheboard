class_name SwipeList
extends ScrollContainer
## A list that a finger scrolls, wherever in it the finger comes down: on a button, a row, a text field or between them.
## Every list of the app is one (test_swipe opens them all).
##
## The engine's list scrolls only where nothing in it keeps the finger for itself, and a button, a box and a text field
## all do: that leaves the gaps. So, as a finger comes down, what is under it lets the list feel it too:
## - A button keeps its press while the finger rests on it; when the list starts to move, the engine takes the press back.
## - What acts at once (a text field, which opens the keyboard; a list of choices; a number's arrows; a text with links)
##   does not feel the finger until it lifts where it came down, and then gets a click there.
## - A box that is a button calls Sheet.on_tap.
## A finger that comes down while the list still runs on stops it, and presses nothing.
## A mouse changes nothing: only a finger's mouse copy (DEVICE_ID_EMULATION) is looked at.

const SLOP := 12.0     ## how far a finger may stray in a tap (points); further is a swipe
const REST_MS := 100   ## a list that has not moved for this long rests

var _waits: Array[Control] = []    ## what does not feel the finger that is down now
var _press: InputEventMouseButton  ## the press that they get if it was a tap (null: none does)
var _swiped := false               ## a finger has moved the list since it last came down
var _moved := 0                    ## when the list last moved (Time.get_ticks_msec)


func _init() -> void:
	scroll_deadzone = int(SLOP)   # a finger never rests quite still: without it a tap would scroll a little and press nothing
	scroll_started.connect(func() -> void: _swiped = true)
	for bar: ScrollBar in [get_h_scroll_bar(), get_v_scroll_bar()]:
		bar.value_changed.connect(func(_v: float) -> void: _moved = Time.get_ticks_msec())


func _exit_tree() -> void:
	_feel()


func _input(event: InputEvent) -> void:
	var mb := event as InputEventMouseButton
	if mb == null or mb.device != InputEvent.DEVICE_ID_EMULATION or mb.button_index != MOUSE_BUTTON_LEFT:
		return
	var press := _press
	_feel()
	if not mb.pressed:
		if press != null and not _swiped and not mb.canceled and mb.position.distance_to(press.position) < SLOP:
			_click.call_deferred(press)
	elif _meant(mb.position):
		var on := runs()
		_swiped = false
		if on:
			for c in get_children():
				_wait(c as Control)
		else:
			_open(self, mb.position)
			if not _waits.is_empty():
				_press = mb


## Whether the list still moves after a swipe.
func runs() -> bool:
	return _swiped and Time.get_ticks_msec() - _moved < REST_MS


## Whether a press at `at` is for this list: it is there, nothing lies over it (a card that opened on top), and no list
## around it still runs on (the press stops that one).
func _meant(at: Vector2) -> bool:
	var top := get_viewport().gui_get_hovered_control()
	if not is_visible_in_tree() or not _over(self, at) or top != null and top != self and not is_ancestor_of(top):
		return false
	var around := get_parent()
	while around != null and not (around is SwipeList and (around as SwipeList).runs()):
		around = around.get_parent()
	return around == null


## Lets the finger at `at` through to the list, whatever lies there.
func _open(box: Control, at: Vector2) -> void:
	for n in box.get_children(true):
		var c := n as Control
		if c == null or not c.visible or c.mouse_behavior_recursive == Control.MOUSE_BEHAVIOR_DISABLED or not _over(c, at):
			continue   # (disabled: a list inside this one set it aside already)
		if acts_at_once(c):
			_wait(c)
			continue
		if c.mouse_filter == Control.MOUSE_FILTER_STOP:
			c.mouse_filter = Control.MOUSE_FILTER_PASS
		_open(c, at)


func _wait(c: Control) -> void:
	c.mouse_behavior_recursive = Control.MOUSE_BEHAVIOR_DISABLED
	_waits.append(c)


func _feel() -> void:
	for c in _waits:
		if is_instance_valid(c):
			c.mouse_behavior_recursive = Control.MOUSE_BEHAVIOR_INHERITED
	_waits.clear()
	_press = null


## A click where the finger tapped, as a mouse's, for what waited.
func _click(press: InputEventMouseButton) -> void:
	for down: bool in [true, false]:
		var e := press.duplicate() as InputEventMouseButton
		e.device = 0
		e.pressed = down
		e.button_mask = MOUSE_BUTTON_MASK_LEFT if down else 0
		if is_inside_tree():
			get_viewport().push_input(e, true)


## Whether a control does something as it is pressed, before the finger can turn out to be a swipe.
static func acts_at_once(c: Control) -> bool:
	if c.mouse_filter == Control.MOUSE_FILTER_IGNORE:
		return false
	return c is LineEdit or c is TextEdit or c is SpinBox or c is ScrollBar or c is RichTextLabel \
		or c is BaseButton and (c as BaseButton).action_mode == BaseButton.ACTION_MODE_BUTTON_PRESS


## Whether a press at `at` is for something inside a box and not for the box: a button, a field, a text with links, or
## another box that listens for presses.
static func taken(box: Control, at: Vector2) -> bool:
	for n in box.get_children():
		var c := n as Control
		if c == null or not c.visible or c.mouse_filter == Control.MOUSE_FILTER_IGNORE or not _over(c, at):
			continue
		if c is BaseButton or acts_at_once(c) or not c.gui_input.get_connections().is_empty() or taken(c, at):
			return true
	return false


static func _over(c: Control, at: Vector2) -> bool:
	return Rect2(Vector2.ZERO, c.size).has_point(c.get_global_transform_with_canvas().affine_inverse() * at)
