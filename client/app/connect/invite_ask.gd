class_name InviteAsk
extends CanvasLayer
## Over an open office, for an invite link clicked meanwhile: "Leave <this office> and connect to <office>?" with
## Connect and Stay. Nothing leaves the office until the person says Connect; Stay or Esc closes it. The office
## underneath takes no clicks or keys while it is up.

signal answered(connect: bool)

var office := ""             ## the invite's office (its address)
var here := ""               ## the name of the office that is open
var _yes: Button
var _no: Button


func _init(p_here := "", p_office := "") -> void:
	here = p_here
	office = p_office
	layer = 11   # over the HUD, the padel game and the status line


func _ready() -> void:
	var root := Control.new()
	root.theme = Ui.theme()
	root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_STOP
	add_child(root)
	var dim := ColorRect.new()
	dim.color = Color(0, 0, 0, 0.45)
	dim.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	dim.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(dim)
	var center := CenterContainer.new()
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(center)
	var box := Ui.vbox(12)
	var sheet := Ui.panel("Sheet", box)
	var w := get_viewport().get_visible_rect().size.x
	sheet.custom_minimum_size.x = clampf(w - 32.0, 260.0, 520.0)
	center.add_child(sheet)
	box.add_child(Ui.label(title(), "Title", true))
	box.add_child(Ui.label("An invite link asks to open another office. Connect only to an office you know.",
		"Muted", true))
	var row := Ui.hbox(10)
	box.add_child(row)
	_yes = Ui.button("Connect", "Mint", func() -> void: _answer(true))
	row.add_child(_yes)
	_no = Ui.button("Stay", "Ghost", func() -> void: _answer(false))
	row.add_child(_no)
	print("[invite] asks: %s" % title())


func title() -> String:
	return "Leave %s and connect to %s?" % [here if not here.is_empty() else "this office", InviteLink.display(office)]


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		_answer(false)
	elif event is InputEventKey:
		get_viewport().set_input_as_handled()   # the office's keys wait until this is answered


func _answer(yes: bool) -> void:
	if is_queued_for_deletion():
		return
	answered.emit(yes)
	queue_free()
