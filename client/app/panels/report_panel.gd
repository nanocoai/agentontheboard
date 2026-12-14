class_name ReportPanel
extends Sheet
## "Report a problem", in the menu and on the connect screen: the person writes what happened when they like, reads what
## goes with it (ProblemReport), and copies it all for a chat with the person who invited them. The app sends nothing.

const COPIED := "Copied. Paste it into your chat, with a screenshot if you can."
const NO_COPY := "This page cannot copy. Send a screenshot of it instead."
const LONG := "Copy takes the first %s letters."

var facts := ""        ## taken once, as the panel opens: what the person reads is what they copy
## Puts the text on the clipboard. Tests take it instead.
var copier := func(text: String) -> void: DisplayServer.clipboard_set(text)
var drafts := {}       ## on the connect screen, which has no HUD: where it keeps the words (_drafts)
var _box: TextEdit
var _long: Label
var _copy: Button
var _told: Label
var _heard: Array = []   ## the browser's two answers to a copy (yes, no): held here, or they never come


func _init() -> void:
	place = Place.CENTER
	width = 600.0
	title = "🐞  Report a problem"
	subtitle = "Send this to the person who invited you. Nothing is sent by itself."
	facts = ProblemReport.facts()


func _ready() -> void:
	theme = Ui.theme()   # on the connect screen nothing above has it
	super._ready()
	if not Layout.phone:   # on a phone the keyboard would cover the rest before the person asks for it
		_box.grab_focus()


func build() -> void:
	body.add_child(Sheet.caption("What happened?"))
	_box = TextEdit.new()
	_box.name = "Said"
	_box.placeholder_text = "What did you do, and what did you see? You can leave this empty."
	_box.wrap_mode = TextEdit.LINE_WRAPPING_BOUNDARY
	_box.custom_minimum_size.y = 108 if Layout.phone else 92
	_box.text = String(_drafts().get("report", ""))
	_box.text_changed.connect(_on_words)
	body.add_child(_box)
	_long = Ui.label(LONG % Ui.number(ProblemReport.SAID), "RedLabel", true)
	_long.name = "Long"
	_long.visible = ProblemReport.too_long(_box.text)
	body.add_child(_long)
	_copy = Ui.button("Copy", "Mint", copy)   # above the rest, so a phone's keyboard does not cover it
	_copy.name = "Copy"
	_copy.custom_minimum_size.y = 46
	body.add_child(_copy)
	_told = Ui.label("", "MintLabel", true)
	_told.name = "Told"
	_told.visible = false
	body.add_child(_told)
	body.add_child(Sheet.caption("What goes with it"))
	var goes := Ui.label(facts, "Small", true)
	goes.name = "Facts"
	goes.add_theme_color_override("font_color", Ui.MUTED)
	body.add_child(goes)


## Where the words wait, for the sheet closes on a press beside it: with the other drafts of the HUD, which go when
## another person signs in, or with the connect screen.
func _drafts() -> Dictionary:
	return hud.drafts() if hud != null else drafts


func _on_words() -> void:
	_drafts()["report"] = _box.text
	_told.visible = false
	if _long.visible != ProblemReport.too_long(_box.text):
		_long.visible = not _long.visible
		_fit()


func copy() -> void:
	var text := ProblemReport.text(_box.text, facts)
	if not OS.has_feature("web"):
		copier.call(text)
		_answer(true)
		return
	# in the press itself: a browser lets a page copy only then. It says a moment later whether it did: some refuse
	var board: Variant = JavaScriptBridge.get_interface("navigator").clipboard
	if board == null:
		_answer(false)
		return
	_heard = [JavaScriptBridge.create_callback(func(_a: Array) -> void: _answer(true)),
			JavaScriptBridge.create_callback(func(_a: Array) -> void: _answer(false))]
	board.writeText(text).then(_heard[0], _heard[1])


func _answer(copied: bool) -> void:
	if copied:
		_drafts().erase("report")
	_told.text = COPIED if copied else NO_COPY
	_told.visible = true
	_fit()


## Esc on the connect screen; in an office the HUD closes its panels.
func _unhandled_input(event: InputEvent) -> void:
	if hud == null and not is_closing() and event.is_action_pressed("ui_cancel"):
		close()
		get_viewport().set_input_as_handled()
