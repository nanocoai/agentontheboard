class_name InviteAsk
extends CanvasLayer
## Over an open office or club, for an invite link clicked meanwhile: "Leave <the one that is open>?", what the link
## asks to open (its own name once read, its address under it) and Connect and Stay, in the open world's own words
## (WorldWords: a club's are a club's). Nothing leaves the world until the person says Connect; Stay or Esc closes it.
## The world underneath takes no clicks or keys while it is up. The invite's world is read as the connect screen's card
## reads a clicked link's (OfficePeek): its name stands on a line of its own, never in the app's sentences, so that a
## name cannot pass for the app's words. Whether it opens, and how people sign in there, the connect screen says after
## Connect. For a hub's page (InviteLink.hub_page) it says what the connect screen's card says, with the page's
## address, and the yes opens that page in the browser: the world stays open.

signal answered(connect: bool)

var office := ""             ## the invite's office (its address); "" for a hub's page
var page := ""               ## the invite's page at a hub (its address); "" for an office
var here := ""               ## the name of the office or club that is open
var _yes: Button
var _no: Button
var _name: Label             ## the invite's world: its own name once read; its address until then, or when it has none
var _where: Label            ## its address, under its name (hidden while the name's line shows the address)


func _init(p_here := "", p_office := "", p_page := "") -> void:
	here = p_here
	office = p_office
	page = p_page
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
	if not page.is_empty():
		box.add_child(Ui.label(InviteLink.display(page), "", true))
		box.add_child(Ui.label(ConnectScreen.page_note(page) + " " + ConnectScreen.SAFE_PAGE, "Muted", true))
	else:
		box.add_child(Ui.label(WorldWords.of("An invite link asks to open another office:"), "Muted", true))
		_name = Ui.label(InviteLink.display(office), "Heading", true)
		box.add_child(_name)
		_where = Ui.label(InviteLink.display(office), "Muted", true)
		_where.visible = false
		box.add_child(_where)
		box.add_child(Ui.label(WorldWords.of("Connect only to an office you know."), "Muted", true))
	var row := Ui.hbox(10)
	box.add_child(row)
	_yes = Ui.button("Connect" if page.is_empty() else "Open in your browser", "Mint", func() -> void: _answer(true))
	row.add_child(_yes)
	_no = Ui.button("Stay", "Ghost", func() -> void: _answer(false))
	row.add_child(_no)
	if page.is_empty():
		print("[invite] asks: %s (to open %s)" % [title(), InviteLink.display(office)])
		_read_name()
	else:
		print("[invite] asks: %s" % title())


## The card's question: "Leave <the world that is open>?" (its name, isolated; "this office" in the world's own words
## when it has none); for a hub's page what the connect screen's card says.
func title() -> String:
	if not page.is_empty():
		return ConnectScreen.page_title(page)
	if here.is_empty():
		return WorldWords.of("Leave this office?")
	return WorldWords.sentence("Leave %s?" % WorldWords.name_in(here))


## The invite's world as the card shows it: [its name's line, its address's line ("" while that is hidden)].
func shown() -> Array:
	if _name == null:
		return []
	return [_name.text, _where.text if _where.visible else ""]


## Reads the invite's world (OfficePeek; ConnectScreen.peek_override in tests, as for the connect screen's card) for its
## own name: on the name's line, with its address under it. A world that gives none, or cannot be read, keeps its
## address there. Its problems (offline, not a world) are the connect screen's to say, in its words.
func _read_name() -> void:
	var look: Dictionary
	if ConnectScreen.peek_override.is_valid():
		look = await ConnectScreen.peek_override.call(office)
	else:
		look = await OfficePeek.read(self, office)
	if is_queued_for_deletion() or look.is_empty():
		return
	var own := String(look.get("name", ""))
	var where := InviteLink.display(office)
	_name.text = own if not own.is_empty() else where
	_where.visible = _name.text != where


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		_answer(false)
	elif event is InputEventKey:
		get_viewport().set_input_as_handled()   # the office's keys wait until this is answered


## The question goes as with Stay: an office's link came for the hub's page that it is about (main.gd).
func decline() -> void:
	_answer(false)


func _answer(yes: bool) -> void:
	if is_queued_for_deletion():
		return
	answered.emit(yes)
	queue_free()
