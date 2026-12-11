class_name IdeaBar
extends VBoxContainer
## The idea box at the foot of What's new (action request): "💡 An idea or a bug?", its kind (an idea, a bug or
## something else), a line to write it in and Send. Only where the office takes ideas (viewer.can lists request).
## As MessageBar: a state, drawn again after each step, kept by the HUD (Hud.drafts), not by the bar: What's new is
## built again when its list changes (the office's answer to an idea is one such change), and that frees the bar. While
## the idea is on its way the box shows it and takes no other; the answer changes only the draft (sent: the box is
## empty again), and the HUD's toast says how it went, also when the panel was closed on the way. One Send makes one
## request, however often it is pressed.

const MAX_CHARS := 280
const KINDS := ["feature", "bug", "other"]   ## the request's kind for each choice of the list
const KIND_WORDS := ["Idea", "Bug", "Other"]

## The idea being written: its state (idle, sending), its text and kind (an index in KINDS).
class Idea:
	extends RefCounted
	signal changed
	var state := "idle"
	var text := ""
	var kind := 0


var hud: Hud
var _idea: Idea


## The idea in the HUD `h` (a new one when there is none).
static func idea_of(h: Hud) -> Idea:
	var all := h.drafts()
	if not all.has("idea"):
		all["idea"] = Idea.new()
	return all["idea"]


static func make(h: Hud) -> IdeaBar:
	var b := IdeaBar.new()
	b.hud = h
	b.name = "IdeaBar"
	return b


func _ready() -> void:
	add_theme_constant_override("separation", 8)
	_idea = idea_of(hud)
	_idea.changed.connect(_draw_state)
	_draw_state()


func _draw_state() -> void:
	for c in get_children():
		remove_child(c)
		c.queue_free()
	var sending := _idea.state == "sending"
	add_child(Ui.label(WorldWords.of("💡  An idea or a bug? Tell the people who build this office."), "Muted"))
	var row := Ui.hbox(8)
	var kind := OptionButton.new()
	kind.name = "IdeaKind"
	kind.focus_mode = Control.FOCUS_NONE
	for k: String in KIND_WORDS:
		kind.add_item(WorldWords.of(k))
	kind.select(_idea.kind)
	kind.disabled = sending
	kind.item_selected.connect(func(i: int) -> void: _idea.kind = i)
	row.add_child(kind)
	var e := LineEdit.new()
	e.name = "IdeaText"
	e.placeholder_text = "Write it in a line (up to %d characters)" % MAX_CHARS
	e.max_length = MAX_CHARS
	e.text = _idea.text
	e.editable = not sending
	e.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	e.text_changed.connect(func(t: String) -> void: _idea.text = t)
	row.add_child(e)
	var send := Ui.button("Send", "Mint")
	send.name = "IdeaSend"
	send.disabled = sending
	var go := func() -> void:
		if e.is_inside_tree():   # a second press on a box drawn over already sends nothing
			IdeaBar.send(hud, e.text)
	send.pressed.connect(go)
	e.text_submitted.connect(func(_t: String) -> void: go.call())
	row.add_child(send)
	add_child(row)


## Sends `text` as an idea of the kind chosen (action request), from the HUD's draft: nothing while one is on its way.
## The answer changes only the draft, and the bar that shows it draws it again (the panel may have been built again or
## closed meanwhile); the HUD's toast says how it went. An answer that comes when the draft is not the HUD's any more
## (another office, a sign-out, another person signed in) is dropped.
static func send(h: Hud, text: String) -> void:
	if not is_instance_valid(h):
		return
	var d := idea_of(h)
	text = text.strip_edges()
	if d.state == "sending" or text.is_empty() or text.length() > MAX_CHARS:
		return
	d.text = text
	d.state = "sending"
	d.changed.emit()
	var res: Dictionary = await OfficeActions.send("request", {"text": text, "kind": KINDS[d.kind]})
	if not is_instance_valid(h) or h.drafts().get("idea") != d:
		return   # the HUD, or the person signed in, changed on the way: this answer is nobody's here
	d.state = "idle"
	if res.get("ok", false):
		d.text = ""
	d.changed.emit()
	if h.is_inside_tree():
		h.answer(res, WorldWords.of("Sent 💡 The people who build this office will see it here."))
