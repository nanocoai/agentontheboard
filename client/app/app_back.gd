class_name AppBack
extends RefCounted
## Android's Back, its button or a swipe from the screen's edge (main.gd has it from the engine): it closes what Esc
## closes where the person is, one thing each time. With nothing open the app goes to the background, as other Android
## apps do (PhoneKit.put_away), and comes back as it was. It never quits: Godot's own answer to Back, to quit at once,
## is off (project.godot, application/config/quit_on_go_back). Back goes through the app as a press of Esc, so a panel
## that closes on Esc closes on Back, and has nothing to do for it.
##
## A swipe starts as a finger on the screen. Android takes that finger away (its release comes canceled) once it is a
## swipe, and sends Back as it ends. What a press beside it closes waits for the finger to lift (Sheet.press_closes), or
## one swipe would close two things. An open drop-down list is the engine's, and closes as the finger goes down: then
## the list was this swipe's one thing.

var _window: Window
var _lists := 0   ## the drop-down lists that were open as the last finger went down; 0 once it lifted


func _init(window: Window) -> void:
	_window = window
	window.window_input.connect(_on_input)   # before the window's lists and panels get the event


## Closes one thing, as Esc does. False when nothing is open.
func close_one() -> bool:
	var by_finger := _lists > _window.get_embedded_subwindows().size()
	_lists = 0
	if by_finger:
		return true
	# a text box keeps Esc for itself while it has the focus; its keyboard has closed before (Android's own Back)
	var box := _window.gui_get_focus_owner()
	if box is LineEdit or box is TextEdit:
		box.release_focus()
	var esc := InputEventKey.new()
	esc.keycode = KEY_ESCAPE
	esc.physical_keycode = KEY_ESCAPE   # the padel game and the soccer match read the key's place
	esc.pressed = true
	_window.push_input(esc)
	return _window.is_input_handled()


func _on_input(event: InputEvent) -> void:
	# the engine closes a list on the finger's mouse copy, which comes before the touch itself, and lets that copy go at
	# once: only the touch says when the finger lifts
	var mb := event as InputEventMouseButton
	var st := event as InputEventScreenTouch
	if mb != null and mb.pressed and mb.device == InputEvent.DEVICE_ID_EMULATION:
		_lists = _window.get_embedded_subwindows().size()
	elif st != null and st.is_released():
		_lists = 0
