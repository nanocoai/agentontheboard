extends Node
## The message box on a person's card (MessageBar, action message), hidden until a server offers it.
## - Hidden by default: the demo office does not offer message (viewer.can), so no card has the box. Where it is
##   offered: none on the viewer's own card, for a person who is not in the office, for a guest, for an agent viewer,
##   or in the school, also where a build without the school opens a school feed as the office (the demo office
##   refuses the message there too).
## - Offered (the demo feed with message in viewer.can, the demo office playing it): bob's card says "✉️  Message
##   Bob"; it opens the box with the focus; Send says Sent and no box keeps the text; another message starts empty;
##   Cancel keeps the draft; the card opened again offers a new message. The demo office's own checks.
## - While someone writes (the focus in the box), a feed change the card watches does not build it again (the box,
##   and a phone's keyboard, stay); once the focus leaves, it does, with the draft. "why?" builds it at once.
## - A live office (office_stub.gd, a server here that holds its answer): the card built again while a message is on
##   its way (the review's case) gives no script error, the new card says Sending…, and when the office answers the
##   card says Sent once, no box holds the text, and the office got one message. The card closed meanwhile: the HUD's
##   toast says Sent. A refusal comes back to one box, with the text and why.
## - Drafts go with the person and the office: another person signed in, or the same one after a sign-out (a new HUD),
##   opens an empty box; a message on its way when the office changes never comes back in the next office's box, and
##   after no answer its next try never goes out to the next office.
## - One message, one id: after no answer (three tries with one id) the text comes back, and Send again with the same
##   text goes with the same id; a new message, another text or a try after a refusal the office keeps goes with a new
##   one.
## - The layout on a phone (412 x 915), an upright iPad (820 x 1180) and a computer (1600 x 900): the closed and the
##   open box, with their buttons, inside the screen and the card, and over none of the card's other buttons; a sent
##   message with 80 new lines and an agent with a 38- or a 71-letter name keep the card and its × on the screen (the
##   name is cut with "…" on the button), and the HUD's toast for that name fits the screen.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_message_box.tscn      (TEST_VERBOSE=1 prints every check)

const FEED := "res://demo/feed.json"
const SCHOOL := "res://demo/school.json"
const SCREENS := [["a phone (412 x 915)", Vector2i(412, 915), true],
	["an upright iPad (820 x 1180)", Vector2i(820, 1180), true],
	["a computer (1600 x 900)", Vector2i(1600, 900), false]]
const NAME_38 := "Checkout and billing review helper bot"
const NAME_71 := "Checkout and billing review helper bot for the whole finance team today"
const NO_ANSWER := "The office did not answer. Try again later."
const Stub := preload("res://tests/office_stub.gd")

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _office: Stub   ## the live office (office_stub.gd)


func _ready() -> void:
	OfficeActions.local = true
	_office = Stub.new()
	add_child(_office)
	await _hidden()
	await _offered()
	await _typing()
	await _while_sending()
	await _drafts_go()
	await _same_id()
	_check(NAME_38.length() == 38 and NAME_71.length() == 71, "the long names have 38 and 71 letters")
	for s: Array in SCREENS:
		await _layout(String(s[0]), s[1] as Vector2i, bool(s[2]))
	print("test_message_box: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


func _until(cond: Callable, seconds := 10.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


## The demo feed; with `message`, the office offers messages to the viewer (alice).
static func _feed(message: bool) -> Dictionary:
	var snap: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(FEED))
	if message:
		((snap["viewer"] as Dictionary)["can"] as Array).append("message")
	return snap


func _hud() -> Hud:
	var hud := Hud.new()
	add_child(hud)
	await _frames(3)
	return hud


func _card(hud: Hud, id: String) -> void:
	hud.open_panel("card", id)
	await _frames(3)


func _bar(hud: Hud) -> MessageBar:
	return hud._panel.find_child("MessageBar", true, false) as MessageBar if hud._panel != null else null


static func _node(n: Node, want: String) -> Node:
	return n.find_child(want, true, false) if n != null else null


static func _toasts(hud: Hud) -> String:
	return " | ".join(hud.toasts.find_children("*", "Label", true, false).map(func(l: Label) -> String: return l.text))


## The box on the open card: opened first when the card offers it closed.
func _open_box(hud: Hud) -> TextEdit:
	var open := _node(_bar(hud), "MessageOpen") as Button
	if open != null:
		open.pressed.emit()
		await _frames(2)
	return _node(_bar(hud), "MessageText") as TextEdit


## Writes `text` in the open card's box, as typing does.
func _write(hud: Hud, text: String) -> void:
	var t := await _open_box(hud)
	t.text = text
	t.text_changed.emit()


func _press(hud: Hud, button: String) -> void:
	(_node(_bar(hud), button) as Button).pressed.emit()
	await _frames(2)


func _write_and_send(hud: Hud, text: String) -> void:
	await _write(hud, text)
	await _press(hud, "MessageSend")


## The app leaves this office for the next (main.gd, _leave_office then the next office): the connection closes, the
## HUD goes and the feed is cleared; then the next office's feed (the demo feed again, as alice) and a new HUD.
func _next_office(hud: Hud) -> Hud:
	Link.close()
	hud.queue_free()
	Feed.clear()
	await _frames(2)
	Feed.apply_snapshot(_feed(true))
	_office.point()
	return await _hud()


# --- hidden -----------------------------------------------------------------------------------------------------------

func _hidden() -> void:
	Feed.apply_snapshot(_feed(false))
	var hud := await _hud()
	for id: String in ["bob", "carol", "helpdesk", "alice"]:
		await _card(hud, id)
		_check(hud._panel is PersonCard and _bar(hud) == null,
			"the demo office offers no message: no box on %s's card" % id)
	Feed.apply_snapshot(_feed(true))
	await _card(hud, "bob")
	_check(_bar(hud) != null, "the office offers message: bob's card has the box")
	await _card(hud, "helpdesk")
	_check(_bar(hud) != null, "and an agent's card (the server checks what a message to an agent may start)")
	await _card(hud, "alice")
	_check(_bar(hud) == null, "none on the viewer's own card")
	await _card(hud, "nobody")
	_check(_bar(hud) == null and hud._panel.title == "Not here", "none for a person who is not in the office")
	var guest := _feed(true)
	guest.erase("viewer")
	Feed.apply_snapshot(guest)
	await _card(hud, "bob")
	_check(_bar(hud) == null, "none for a guest")
	var agent := _feed(true)
	(agent["viewer"] as Dictionary)["person"] = "helpdesk"
	Feed.apply_snapshot(agent)
	await _card(hud, "bob")
	_check(_bar(hud) == null and not MessageBar.can_message("carol"),
		"none for an agent viewer: only people send messages")
	hud.queue_free()
	await _frames(2)
	# a build without the school (a public build) opens a school feed as the office: still no box, and the demo
	# office refuses a message there
	var kept := WorldTheme.features_here
	WorldTheme.features_here = PackedStringArray()
	var kids := _feed(true)
	(kids["office"] as Dictionary)["world"] = {"theme": "school"}
	Feed.apply_snapshot(kids)
	var ph := await _hud()
	await _card(ph, "bob")
	var refused := DemoOffice.apply("message", {"person": "bob", "text": "Hi"})
	_check(not WorldWords.is_school() and ph._panel is PersonCard and _bar(ph) == null
		and not MessageBar.can_message("bob") and String(refused.get("error", "")) == "forbidden",
		"a school feed in a build without the school: shown as the office, and no box; the demo office refuses (%s)"
		% refused.get("error", ""))
	ph.queue_free()
	await _frames(2)
	if FileAccess.file_exists(SCHOOL):   # the open mirror has no school
		var school: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(SCHOOL))
		((school["viewer"] as Dictionary)["can"] as Array).append("message")
		Feed.apply_snapshot(school)
		var other := _other_than_me()
		var pv := WorldTheme.hud(Feed.office())
		add_child(pv)
		await _frames(3)
		pv.open_panel("card", other)
		await _frames(3)
		_check(not WorldWords.is_school() and pv._panel is PersonCard and _bar(pv) == null,
			"the school's own feed in a build without the school: no box on %s's card" % other)
		pv.queue_free()
		await _frames(2)
	WorldTheme.features_here = kept
	if not FileAccess.file_exists(SCHOOL):
		return
	var real: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(SCHOOL))
	((real["viewer"] as Dictionary)["can"] as Array).append("message")
	Feed.apply_snapshot(real)
	var some := PackedStringArray()
	for p: Dictionary in Feed.snapshot.get("people", []):
		if MessageBar.can_message(String(p.get("id", ""))):
			some.append(String(p.get("id", "")))
	var sh := WorldTheme.hud(Feed.office())
	add_child(sh)
	await _frames(3)
	var someone := _other_than_me()
	sh.open_panel("card", someone)
	await _frames(3)
	_check(WorldWords.is_school() and some.is_empty() and sh._panel is PersonCard and _bar(sh) == null,
		"the school, even with message offered: no box for anyone (%s; %s's card)" % [some, someone])
	sh.queue_free()
	await _frames(2)


## A person of the feed who is not the viewer.
static func _other_than_me() -> String:
	for p: Dictionary in Feed.snapshot.get("people", []):
		if String(p.get("id", "")) != OfficeActions.me():
			return String(p.get("id", ""))
	return ""


# --- offered, in the demo office --------------------------------------------------------------------------------------

func _offered() -> void:
	Feed.apply_snapshot(_feed(true))
	var hud := await _hud()
	await _card(hud, "bob")
	var bar := _bar(hud)
	var open := _node(bar, "MessageOpen") as Button
	_check(open != null and open.text == "✉️  Message Bob",
		"bob's card: \"✉️  Message Bob\" (%s)" % (open.text if open else "none"))
	open.pressed.emit()
	await _frames(2)
	var t := _node(bar, "MessageText") as TextEdit
	var send := _node(bar, "MessageSend") as Button
	_check(t != null and t.has_focus() and send != null and send.disabled,
		"it opens the box with the focus; Send waits for words")
	t.text = "Lunch at noon?"
	t.text_changed.emit()
	_check(not send.disabled, "with words, Send is on")
	send.pressed.emit()
	await _frames(2)
	bar = _bar(hud)
	var sent := _node(bar, "MessageSent") as Label
	_check(sent != null and sent.text == "✅  Sent to Bob: Lunch at noon?" and _node(bar, "MessageText") == null,
		"Send: Sent, and no box (%s)" % (sent.text if sent else "none"))
	_check(not _toasts(hud).contains("Sent to Bob."), "the card says it: no toast")
	var again := _node(bar, "MessageOpen") as Button
	_check(again != null and again.text == "✉️  Another message to Bob", "then: another message")
	again.pressed.emit()
	await _frames(2)
	t = _node(bar, "MessageText") as TextEdit
	_check(t != null and t.text.is_empty(), "another message starts empty: no box keeps the sent text")
	t.text = "Half a thought"
	t.text_changed.emit()
	(_node(bar, "MessageCancel") as Button).pressed.emit()
	await _frames(2)
	_check(_node(bar, "MessageText") == null and _node(bar, "MessageOpen") != null, "Cancel closes the box")
	(_node(bar, "MessageOpen") as Button).pressed.emit()
	await _frames(2)
	t = _node(bar, "MessageText") as TextEdit
	_check(t != null and t.text == "Half a thought", "opened again, the box has the draft")
	(_node(bar, "MessageSend") as Button).pressed.emit()
	await _frames(2)
	await _card(hud, "carol")
	await _card(hud, "bob")
	bar = _bar(hud)
	open = _node(bar, "MessageOpen") as Button
	_check(_node(bar, "MessageSent") == null and open != null and open.text == "✉️  Message Bob",
		"bob's card opened again after a message went: a new message, not the last Sent")
	var tries := [["bob", "Hi"], ["alice", "Hi"], ["nobody", "Hi"], ["bob", "   "], ["bob", "x".repeat(2001)],
		["bob", "x".repeat(2000)]]
	var got := tries.map(func(x: Array) -> String:
		var a := DemoOffice.apply("message", {"person": x[0], "text": x[1]})
		return "ok" if a.get("ok", false) else String(a.get("error", "")))
	_check(got == ["ok", "invalid", "not_found", "invalid", "invalid", "ok"],
		"the demo office: to bob, not to yourself, not to nobody, not empty, at most 2000 characters (%s)" % [got])
	hud.queue_free()
	await _frames(2)


# --- writing while the office moves -----------------------------------------------------------------------------------

func _typing() -> void:
	Feed.apply_snapshot(_feed(true))
	var hud := await _hud()
	await _card(hud, "bob")
	var card := hud._panel as PersonCard
	await _write(hud, "Typing while the office moves")
	var t := _node(_bar(hud), "MessageText") as TextEdit
	Feed.changed.emit(PackedStringArray(["presence"]))
	await _frames(3)
	_check(is_instance_valid(t) and t.is_inside_tree() and t.has_focus() and card._held,
		"a feed change while someone writes: the card waits, the box keeps the focus")
	t.release_focus()
	await _frames(3)
	var t2 := _node(_bar(hud), "MessageText") as TextEdit
	_check(not is_instance_valid(t) and t2 != null and t2.text == "Typing while the office moves" and not card._held,
		"the focus left: the card is built again, its box with the draft")
	t2.grab_focus()
	await _frames(1)
	var why: Button = null
	for b: Node in card.find_children("*", "Button", true, false):
		if (b as Button).text == "why?":
			why = b
	why.pressed.emit()
	await _frames(2)
	var labels := card.find_children("*", "Label", true, false).map(func(l: Label) -> String: return l.text)
	_check(card._why and labels.has(WorldWords.of("Earned with work")) and not is_instance_valid(t2),
		"\"why?\" while writing: the card is built at once")
	hud.queue_free()
	await _frames(2)


# --- a live office: the card built again or closed while a message is on its way --------------------------------------

func _while_sending() -> void:
	Feed.apply_snapshot(_feed(true))
	_office.start()
	_office.asked.clear()
	_office.answered = 0
	var hud := await _hud()
	# sent, with the card built again on the way (the review's case: a feed change the card watches)
	_office.answer = {"ok": true}
	_office.hold = true
	await _card(hud, "bob")
	await _write_and_send(hud, "Hello Bob")
	var got := await _until(func() -> bool: return _office.asked.size() == 1)
	var bar0 := _bar(hud)
	_check(got and _node(bar0, "MessageSending") != null and _node(bar0, "MessageText") == null,
		"on its way: Sending…, and no box to send it again")
	Feed.changed.emit(PackedStringArray(["presence"]))
	await _frames(3)
	var bar1 := _bar(hud)
	_check(not is_instance_valid(bar0) and bar1 != null and _node(bar1, "MessageSending") != null,
		"a feed change builds the card again: a new bar, still Sending…")
	_office.hold = false
	var done := await _until(func() -> bool: return _office.answered == 1)
	await _frames(4)
	var sent := hud._panel.find_children("MessageSent", "Label", true, false)
	_check(done and sent.size() == 1 and (sent[0] as Label).text == "✅  Sent to Bob: Hello Bob"
		and hud._panel.find_children("MessageText", "", true, false).is_empty(),
		"the office answers: the card then open says Sent, once, and no box holds the text")
	var asked: Dictionary = _office.asked[0] if _office.asked.size() == 1 and _office.asked[0] is Dictionary else {}
	_check(_office.asked.size() == 1 and String(asked.get("type", "")) == "message"
		and String(asked.get("person", "")) == "bob" and String(asked.get("text", "")) == "Hello Bob",
		"the office got the message once (%s)" % [_office.asked])
	_check(not _toasts(hud).contains("Sent to Bob."), "the card said it: no toast")
	# the card closed while the message is on its way: the HUD's toast says it
	_office.asked.clear()
	_office.hold = true
	await _card(hud, "carol")
	await _write_and_send(hud, "Are you free at three?")
	await _until(func() -> bool: return _office.asked.size() == 1)
	hud.close_panel()
	await _until(func() -> bool: return hud.root.find_children("*", "PersonCard", true, false).is_empty(), 5.0)
	_office.hold = false
	done = await _until(func() -> bool: return _toasts(hud).contains("Sent to Carol."))
	_check(done and hud._panel == null, "the card closed on the way: the HUD's toast says Sent (%s)" % _toasts(hud))
	# a refusal, with the card built again on the way: one box comes back, with the text and why
	_office.asked.clear()
	_office.hold = true
	_office.answer = {"ok": false, "error": {"code": "forbidden", "message": "Bob turned off messages."}}
	await _card(hud, "bob")
	await _write_and_send(hud, "One more thing")
	await _until(func() -> bool: return _office.asked.size() == 1)
	Feed.changed.emit(PackedStringArray(["scores"]))
	await _frames(3)
	_office.hold = false
	done = await _until(func() -> bool: return not hud._panel.find_children("MessageError", "", true, false).is_empty())
	await _frames(2)
	var boxes := hud._panel.find_children("MessageText", "", true, false)
	var errors := hud._panel.find_children("MessageError", "", true, false)
	_check(done and boxes.size() == 1 and (boxes[0] as TextEdit).text == "One more thing" and errors.size() == 1
		and (errors[0] as Label).text == "Bob turned off messages." and _office.asked.size() == 1,
		"a refusal: one box, with the text and why, and one request (%d boxes, %d)" % [boxes.size(), _office.asked.size()])
	_office.answer = {"ok": true}
	hud.queue_free()
	await _frames(2)


# --- drafts go with the person and the office ---------------------------------------------------------------------------

func _drafts_go() -> void:
	OfficeActions.local = true
	Feed.apply_snapshot(_feed(true))
	var hud := await _hud()
	# another person signs in on this app (the feed's viewer becomes carol): alice's draft is not in carol's box
	await _card(hud, "bob")
	await _write(hud, "Alice's unsent draft")
	await _press(hud, "MessageCancel")
	var carol := _feed(true)
	(carol["viewer"] as Dictionary)["person"] = "carol"
	Feed.apply_snapshot(carol)
	await _card(hud, "bob")
	var t := await _open_box(hud)
	_check(t != null and t.text.is_empty(),
		"another person signed in: bob's box opens empty, not with alice's draft (\"%s\")" % (t.text if t else "no box"))
	# the same person after a sign-out: the office opens again with a new HUD, and the draft is gone
	Feed.apply_snapshot(_feed(true))
	await _card(hud, "bob")
	await _write(hud, "Written before the sign-out")
	await _press(hud, "MessageCancel")
	hud = await _next_office(hud)
	await _card(hud, "bob")
	t = await _open_box(hud)
	_check(t != null and t.text.is_empty(),
		"signed out and in again (a new HUD): bob's box opens empty (\"%s\")" % (t.text if t else "no box"))
	# a message on its way when the app goes to the next office: its text never comes back there
	_office.start()
	_office.asked.clear()
	_office.answered = 0
	_office.answer = {"ok": true}
	_office.hold = true
	await _card(hud, "bob")
	await _write_and_send(hud, "On its way when the office changed")
	await _until(func() -> bool: return _office.asked.size() == 1)
	hud = await _next_office(hud)
	_office.hold = false
	await _until(func() -> bool: return _office.answered == 1)
	await _frames(4)
	await _card(hud, "bob")
	t = await _open_box(hud)
	_check(t != null and t.text.is_empty() and _node(_bar(hud), "MessageError") == null and _toasts(hud).is_empty()
		and _office.asked.size() == 1,
		"the office changed while a message was on its way: the next office's box is empty, no error, no toast (\"%s\", %s)"
		% [t.text if t else "no box", _toasts(hud)])
	await _press(hud, "MessageCancel")
	# no answer, and the app goes to the next office before the next try: that try never goes out
	_office.asked.clear()
	_office.answered = 0
	_office.drop = true
	await _write_and_send(hud, "Are you there?")
	await _until(func() -> bool: return _office.answered == 1)
	hud = await _next_office(hud)
	await get_tree().create_timer(4.5).timeout
	_check(_office.asked.size() == 1 and _toasts(hud).is_empty(),
		"no answer, then the next office: the message is not tried again there (%d requests)" % _office.asked.size())
	_office.drop = false
	hud.queue_free()
	await _frames(2)


# --- one message, one id -------------------------------------------------------------------------------------------------

func _same_id() -> void:
	Feed.apply_snapshot(_feed(true))
	_office.start()
	_office.asked.clear()
	_office.answered = 0
	_office.hold = false
	var hud := await _hud()
	await _card(hud, "bob")
	# no answer: three tries with one id, then the text back with why
	_office.drop = true
	await _write_and_send(hud, "Did this arrive?")
	var back := await _until(func() -> bool: return _node(_bar(hud), "MessageError") != null, 15.0)
	var ids := _office.ids()
	var err := _node(_bar(hud), "MessageError") as Label
	var box := _node(_bar(hud), "MessageText") as TextEdit
	_check(back and ids.size() == 3 and ids[0] == ids[1] and ids[1] == ids[2] and err.text == NO_ANSWER
		and box != null and box.text == "Did this arrive?",
		"no answer: three tries with one id, then the box with the text and why (%s)" % [ids])
	# Send again with the same text: the first try's id (the office answers its first result again)
	_office.drop = false
	_office.answer = {"ok": true, "duplicate": true}
	await _press(hud, "MessageSend")
	await _until(func() -> bool: return _office.answered == 4)
	await _frames(3)
	ids = _office.ids()
	_check(ids.size() == 4 and ids[3] == ids[0] and _node(_bar(hud), "MessageSent") != null,
		"Send again with the same text: the same id, so a message that did arrive is not delivered twice (%s)" % [ids])
	# the next message: a new id
	_office.answer = {"ok": true}
	await _write_and_send(hud, "A new one")
	await _until(func() -> bool: return _office.answered == 5)
	await _frames(3)
	ids = _office.ids()
	_check(ids.size() == 5 and not ids.slice(0, 4).has(ids[4]), "the next message: a new id")
	# no answer, then another text: another message, a new id
	_office.drop = true
	await _write_and_send(hud, "First words")
	await _until(func() -> bool: return _node(_bar(hud), "MessageError") != null, 15.0)
	_office.drop = false
	await _write(hud, "Other words")
	await _press(hud, "MessageSend")
	await _until(func() -> bool: return _office.answered == 9)
	ids = _office.ids()
	_check(ids.size() == 9 and not ids.slice(0, 8).has(ids[8]), "after no answer, another text: a new id")
	# a refusal the office keeps (forbidden): Send again is a new try, with a new id
	await _frames(3)
	_office.answer = {"ok": false, "error": {"code": "forbidden", "message": "Bob turned off messages."}}
	await _write_and_send(hud, "Still there?")
	await _until(func() -> bool: return _office.answered == 10)
	await _frames(3)
	_office.answer = {"ok": true}
	await _press(hud, "MessageSend")
	await _until(func() -> bool: return _office.answered == 11)
	ids = _office.ids()
	_check(ids.size() == 11 and ids[10] != ids[9], "after a refusal the office keeps: a new id")
	_office.stop()
	hud.queue_free()
	await _frames(2)


# --- the layout -------------------------------------------------------------------------------------------------------

func _layout(what: String, size: Vector2i, phone: bool) -> void:
	Feed.apply_snapshot(_feed(true))
	var vp := SubViewport.new()
	vp.size = size
	add_child(vp)
	Layout.force(phone, false)
	var hud := WorldTheme.hud(Feed.office())
	vp.add_child(hud)
	await _frames(3)
	hud.open_panel("card", "bob")
	await _frames(8)
	var card := hud._panel
	var bar := _bar(hud)
	_fits("%s, the closed box" % what, size, card, [_node(bar, "MessageOpen")])
	(_node(bar, "MessageOpen") as Button).pressed.emit()
	await _frames(8)
	_fits("%s, the open box" % what, size, card,
		[_node(bar, "MessageText"), _node(bar, "MessageCancel"), _node(bar, "MessageSend")])
	# a message with 80 new lines, sent: the card stays on the screen
	var t := _node(bar, "MessageText") as TextEdit
	t.text = "line\n".repeat(80)
	t.text_changed.emit()
	(_node(bar, "MessageSend") as Button).pressed.emit()
	await _frames(8)
	_fits("%s, sent with 80 new lines" % what, size, card, [_node(bar, "MessageSent"), _node(bar, "MessageOpen")])
	_on_screen("%s, sent with 80 new lines" % what, size, card)
	hud.queue_free()
	await _frames(2)
	# an agent with a long name: its card, the box closed, open and sent, and the HUD's toast
	for long: String in [NAME_38, NAME_71]:
		var snap := _feed(true)
		for p: Dictionary in snap["people"]:
			if String(p.get("id", "")) == "helpdesk":
				p["name"] = long
		Feed.apply_snapshot(snap)
		hud = WorldTheme.hud(Feed.office())
		vp.add_child(hud)
		await _frames(3)
		hud.open_panel("card", "helpdesk")
		await _frames(8)
		var named := "%s, an agent with %d letters" % [what, long.length()]
		card = hud._panel
		bar = _bar(hud)
		_fits("%s, the closed box" % named, size, card, [_node(bar, "MessageOpen")])
		_on_screen("%s, the closed box" % named, size, card)
		(_node(bar, "MessageOpen") as Button).pressed.emit()
		await _frames(8)
		_fits("%s, the open box" % named, size, card,
			[_node(bar, "MessageText"), _node(bar, "MessageCancel"), _node(bar, "MessageSend")])
		_on_screen("%s, the open box" % named, size, card)
		t = _node(bar, "MessageText") as TextEdit
		t.text = "Can you check the refund?"
		t.text_changed.emit()
		(_node(bar, "MessageSend") as Button).pressed.emit()
		await _frames(8)
		_fits("%s, sent" % named, size, card, [_node(bar, "MessageSent"), _node(bar, "MessageOpen")])
		_on_screen("%s, sent" % named, size, card)
		hud.close_panel()
		await _until(func() -> bool: return hud._panel == null, 3.0)
		await MessageBar.send(hud, "helpdesk", "And the invoice?")
		await _frames(4)
		var pills := hud.toasts.get_children()
		var pill: Control = pills[pills.size() - 1] if not pills.is_empty() else null
		var screen := Rect2(Vector2.ZERO, Vector2(size))
		_check(pill != null and screen.encloses(pill.get_global_rect()),
			"%s: the HUD's toast %s inside the screen (\"%s\")" % [named, pill.get_global_rect() if pill else Rect2(),
			_toasts(hud)])
		hud.queue_free()
		await _frames(2)
	vp.queue_free()
	Layout.force(false)
	await _frames(2)


## The parts inside the screen and the card's frame, and over none of the card's other buttons where they show (a
## button in the card's scroll area shows only inside it).
func _fits(what: String, size: Vector2i, card: Sheet, parts: Array) -> void:
	var bad := PackedStringArray()
	if card == null or parts.has(null):
		_check(false, "%s: the card and its box are there" % what)
		return
	var screen := Rect2(Vector2.ZERO, Vector2(size))
	var frame := card.frame.get_global_rect()
	var where := PackedStringArray()
	for p: Control in parts:
		var r := p.get_global_rect()
		where.append("%s %s" % [p.name.trim_prefix("Message"), r])
		if not screen.encloses(r) or not frame.encloses(r):
			bad.append("%s outside the %s" % [p.name, "screen" if not screen.encloses(r) else "card %s" % frame])
		for b: Node in card.find_children("*", "Button", true, false):
			if parts.has(b) or not (b as Control).is_visible_in_tree():
				continue
			var seen := _seen(b as Control)
			if seen.has_area() and seen.intersects(r):
				bad.append("%s over \"%s\" %s" % [p.name, (b as Button).text, seen])
	_check(bad.is_empty(), "%s: inside the screen and the card, over no other button (%s)%s" % [what, ", ".join(where),
		"" if bad.is_empty() else ": " + "; ".join(bad)])


## The card's frame and its close button (×) inside the screen.
func _on_screen(what: String, size: Vector2i, card: Sheet) -> void:
	var screen := Rect2(Vector2.ZERO, Vector2(size))
	var frame := card.frame.get_global_rect() if card != null else Rect2()
	var x := card._x.get_global_rect() if card != null else Rect2()
	_check(card != null and screen.encloses(frame) and screen.encloses(x),
		"%s: the card %s and its × %s on the screen" % [what, frame, x])


## The part of a control that shows: its rect inside every scroll area it is in.
static func _seen(c: Control) -> Rect2:
	var r := c.get_global_rect()
	var n := c.get_parent()
	while n != null:
		if n is ScrollContainer:
			r = r.intersection((n as Control).get_global_rect())
		n = n.get_parent()
	return r
