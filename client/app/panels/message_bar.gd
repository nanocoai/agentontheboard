class_name MessageBar
extends VBoxContainer
## A message to one person of the office, at the foot of their card (action message): ✉️ Message <name>, then the
## box (writing), sending, sent or the office's refusal. Hidden unless the office offers it: the server lists message
## in viewer.can (no server does yet: spec/docs/transport.md, "Messages"). Never on the viewer's own card, never from
## a guest or an agent, never in the school (also a school feed in a build without the school).
## As ReplyBar: a state, drawn again after each step. Unlike ReplyBar the state is not the bar's but the person's
## Draft, which the HUD keeps (Hud.drafts): the card is built again when the feed changes, and that frees its bar. A
## message on its way ends once, in its draft, and the bar that shows the draft then draws it (none: the HUD's toast
## says how it went). So an answer never reaches a freed box, and a sent text is never left in a box to be sent again.
## The drafts go with the HUD (another office, a sign-out) and with the viewer (another person signed in); an answer
## that comes after that is dropped, so a text never shows in another office's box or another person's.
## A long name is cut with "…" on the button and a sent text shows on one line of 160 characters at most: the card
## never gets wider or taller than a phone's screen, whatever the name or the text.
## A message to an agent is the agent's input, which its owner can read: the box says so ("Its owner can read it.").

const MAX_CHARS := 1000   ## what the apps send at most (the spec allows 2000)
const SHOWN_CHARS := 160  ## of a sent message, on the card (a long one would push a small phone's card off)
const NAME_CHARS := 24    ## of a name in the HUD's toast (a toast is one line)
## The answers after which the office may have the message, or may take it later: no answer (offline), a server
## error, a failed source or a rate limit (spec/docs/transport.md, Actions: the office keeps none of these). Send
## again with the same text then goes with the same id, so the office delivers it at most once. After any other
## answer a new try is a new message, with a new id.
const SAME_ID := ["offline", "server_error", "source_failed", "rate_limited"]

## One person's message: its state (idle, writing, sending, sent), the text being written, the text sent, the
## office's refusal, and the id of a try the office may have. Kept per person by the HUD: a card built again, or
## opened again, shows the same.
class Draft:
	extends RefCounted
	signal changed
	var state := "idle"
	var text := ""
	var sent := ""
	var error := ""
	var id := ""        ## the action id that sends `id_text` again (an answer in SAME_ID); "" for none
	var id_text := ""


signal typing_ended   ## the focus left the box: a card that held back a rebuild builds again (PersonCard)
signal drawn          ## the bar drew its state: the card takes its new height

static var _spaces: RegEx   ## one_line(): runs of spaces and line breaks of every kind

var hud: Hud
var person := ""
var _draft: Draft
var _focus := false   ## the next drawing of the box takes the focus (the person just opened it)


## Whether a card shows the bar for this person: the office offers message (viewer.can), the viewer is a person (not
## a guest, not an agent) and not this one, the person is in the office, and the feed is no world for children (the
## school, also where this build opens it as the office: WorldTheme.for_children).
static func can_message(id: String) -> bool:
	var me := OfficeActions.me()
	return OfficeActions.can("message") and not me.is_empty() and not id.is_empty() and id != me \
		and String(Feed.person(me).get("kind", "")) != "agent" and not Feed.person(id).is_empty() \
		and not WorldTheme.for_children(Feed.office())


## The person's draft in the HUD `h` (a new one when there is none).
static func draft_of(h: Hud, id: String) -> Draft:
	var all := h.drafts()
	var key := "message:" + id
	if not all.has(key):
		all[key] = Draft.new()
	return all[key]


## A card opens on this person: a message sent before is done (the bar offers a new one) and an old refusal goes; a
## message being written keeps its text, one on its way goes on.
static func opened(h: Hud, id: String) -> void:
	if h == null:
		return
	var d: Draft = h.drafts().get("message:" + id)
	if d == null or d.state == "sending":
		return
	if d.state == "sent":
		d.state = "idle"
	d.error = ""


static func make(h: Hud, id: String) -> MessageBar:
	var b := MessageBar.new()
	b.hud = h
	b.person = id
	b.name = "MessageBar"
	return b


## Whether someone is writing a message in a box under `n` (the focus is in it): a card holds back a rebuild then, so
## the box, and a phone's keyboard, stay open.
static func typing_in(n: Node) -> bool:
	if not n.is_inside_tree():
		return false
	var f := n.get_viewport().gui_get_focus_owner()
	return f != null and f.name == "MessageText" and n.is_ancestor_of(f)


## `text` on one line: each run of spaces, tabs and line breaks (of every kind) as one space.
static func one_line(text: String) -> String:
	if _spaces == null:
		_spaces = RegEx.create_from_string("[\\s\\x{85}\\x{a0}\\x{2028}\\x{2029}]+")
	return _spaces.sub(text, " ", true).strip_edges()


## A name for a line that does not wrap (a toast): at most NAME_CHARS characters, cut with "…".
static func short_name(name: String) -> String:
	return name if name.length() <= NAME_CHARS else name.left(NAME_CHARS - 1).strip_edges() + "…"


func _ready() -> void:
	add_theme_constant_override("separation", 8)
	_draft = draft_of(hud, person)
	_draft.changed.connect(_draw_state)
	_draw_state()


func _draw_state() -> void:
	for c in get_children():
		remove_child(c)
		c.queue_free()
	var who := WorldWords.name_in(Words.name_of(person))   # in sentences only
	match _draft.state:
		"sent":
			var said := one_line(_draft.sent)
			if said.length() > SHOWN_CHARS:
				said = said.left(SHOWN_CHARS - 1).strip_edges() + "…"
			var l := Ui.label(WorldWords.of("✅  Sent to %s: %s", [who, said]), "MintLabel", true)
			l.add_theme_font_size_override("font_size", 13)
			l.name = "MessageSent"
			add_child(l)
			add_child(_open_button(WorldWords.of("✉️  Another message to %s", [who])))
		"sending":
			var s := Ui.label(WorldWords.of("Sending…"), "Muted")
			s.name = "MessageSending"
			add_child(s)
		"writing":
			var t := TextEdit.new()
			t.name = "MessageText"
			t.placeholder_text = WorldWords.of("A message to %s (1 to %s characters)", [who, Ui.number(MAX_CHARS)])
			t.text = _draft.text
			t.wrap_mode = TextEdit.LINE_WRAPPING_BOUNDARY
			t.custom_minimum_size.y = 70
			t.add_theme_font_size_override("font_size", 13)
			t.focus_exited.connect(func() -> void: typing_ended.emit())
			add_child(t)
			if String(Feed.person(person).get("kind", "")) == "agent":
				var owner := Ui.label(WorldWords.of("Its owner can read it."), "Small", true)
				owner.name = "MessageOwner"
				add_child(owner)
			var row := Ui.hbox(8)
			var count := Ui.label("", "Small")
			count.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			row.add_child(count)
			var cancel := Ui.button(WorldWords.of("Cancel"), "Ghost", func() -> void:
				if not t.is_inside_tree():
					return   # a box drawn over already: its draft has moved on
				_draft.text = t.text
				_draft.state = "idle"
				_draft.error = ""
				_draft.changed.emit())
			cancel.name = "MessageCancel"
			row.add_child(cancel)
			var send := Ui.button(WorldWords.of("Send"), "Mint", func() -> void:
				if t.is_inside_tree():   # a second press on a box drawn over already sends nothing
					MessageBar.send(hud, person, t.text))
			send.name = "MessageSend"
			row.add_child(send)
			add_child(row)
			var update := func() -> void:
				_draft.text = t.text   # the draft as it is typed: a card built again shows it
				var n := t.text.strip_edges().length()
				count.text = "%s / %s" % [Ui.number(n), Ui.number(MAX_CHARS)]
				send.disabled = n == 0 or n > MAX_CHARS
			t.text_changed.connect(update)
			update.call()
			if _focus:
				_focus = false
				t.grab_focus.call_deferred()
		_:
			add_child(_open_button(WorldWords.of("✉️  Message %s", [who])))
	if not _draft.error.is_empty():
		var e := Ui.label(WorldWords.sentence(one_line(_draft.error)), "RedLabel", true)
		e.name = "MessageError"
		add_child(e)
	drawn.emit()


## The button that opens the box: a long name is cut with "…" at the card's width, so the button never makes the card
## wider (a phone's card is as wide as the screen).
func _open_button(text: String) -> Button:
	var b := Ui.button(text, "", func() -> void:
		_draft.state = "writing"
		_draft.error = ""
		_focus = true
		_draft.changed.emit())
	b.name = "MessageOpen"
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	return b


## Whether this bar is on the screen for the person: in the tree, not on its way out, and its card is not closing.
func showing() -> bool:
	return Sheet.shows(self)


## Sends `text` to `id` (action message), from the person's draft in the HUD `h`. After the answer only the draft
## changes, and the bar that shows it then draws it again: the card may have been built again, or closed, while the
## message was on its way. With no bar showing it, the HUD's toast says how it went. An answer that comes when the
## draft is not the HUD's any more (another office, a sign-out, another person signed in) is dropped. Sent again with
## the same text after an answer in SAME_ID, the message goes with the first try's id.
static func send(h: Hud, id: String, text: String) -> void:
	if not is_instance_valid(h):
		return
	var d := draft_of(h, id)
	text = text.strip_edges()
	if d.state == "sending" or text.is_empty() or text.length() > MAX_CHARS:
		return
	if d.id_text != text:
		d.id = ""   # another text: another message
	d.text = text
	d.state = "sending"
	d.error = ""
	d.changed.emit()
	var res: Dictionary = await OfficeActions.send("message", {"person": id, "text": text}, d.id)
	if not is_instance_valid(h) or h.drafts().get("message:" + id) != d:
		return   # the HUD, or the person signed in, changed on the way: this answer is nobody's here
	var ok: bool = res.get("ok", false)
	var again := not ok and String(res.get("error", "")) in SAME_ID
	d.id = String(res.get("id", d.id)) if again else ""
	d.id_text = text if again else ""
	if ok:
		d.state = "sent"
		d.sent = text
		d.text = ""
	else:
		d.state = "writing"
		var why := String(res.get("message", ""))
		d.error = WorldWords.of(why if not why.is_empty() else "The message did not go through.")
	var shown := false
	for c: Dictionary in d.changed.get_connections():
		var bar := (c["callable"] as Callable).get_object() as MessageBar
		shown = shown or (bar != null and bar.showing())
	d.changed.emit()
	if shown:
		Sfx.play("ok" if ok else "no")
	elif h.is_inside_tree():
		h.answer(res, WorldWords.of("Sent to %s.", [WorldWords.name_in(short_name(Words.name_of(id)))]))
