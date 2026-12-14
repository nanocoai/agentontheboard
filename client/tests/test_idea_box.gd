extends Node
## The idea box at the foot of What's new (IdeaBar, action request), on a live office (office_stub.gd: a server here
## that holds its answer while the test looks):
## - Double taps: two presses of Send in one frame, and Enter, make one request; while the idea is on its way the box
##   shows it and takes no other (Send off, the line not editable); then the toast says Sent once and the box is empty.
## - What's new built again while an idea is on its way (the office's answer to an idea is such a change): no script
##   error, the new box shows the idea on its way, and when the office answers the toast says Sent once, the box is
##   empty, and the office got one request.
## - The panel closed while an idea is on its way: the HUD's toast still says Sent, and What's new opened again has an
##   empty box.
## - A refusal: the box keeps the text and says why in a red line under it (What's new covers the HUD's toasts), with
##   no toast; the line stays when What's new is built again and goes when it opens again (the text stays). The panel
##   closed on the way, then a refusal: the HUD's toast says why.
## - One idea, one id: after no answer (three tries with one id) Send again goes with the same id, and the next idea
##   with a new one; after a rate limit the same idea again goes with the same id, another text or another kind with a
##   new one; after a refusal the office keeps, a new one.
## - The idea is the HUD's: the next office (a new HUD) opens What's new with an empty box.
## - On a phone (412 x 915) and a computer (1600 x 900): the refusal's red line inside the screen and What's new,
##   under the idea's line.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_idea_box.tscn      (TEST_VERBOSE=1 prints every check)

const FEED := "res://demo/feed.json"
const SENT := "Sent 💡 The people who build this office will see it here."
const OFF := "This office turned that off."
const NO_ANSWER := "The office did not answer. Try again later."
const SCREENS := [["a phone (412 x 915)", Vector2i(412, 915), true], ["a computer (1600 x 900)", Vector2i(1600, 900), false]]
const Stub := preload("res://tests/office_stub.gd")

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _office: Stub   ## the live office (office_stub.gd)


func _ready() -> void:
	_office = Stub.new()
	add_child(_office)
	Feed.apply_snapshot(_feed())
	_office.start()
	var hud := await _hud()
	await _double_taps(hud)
	await _rebuilt_on_the_way(hud)
	await _closed_on_the_way(hud)
	await _refused(hud)
	await _one_id(hud)
	await _next_office(hud)
	for s: Array in SCREENS:
		await _refusal_shown(String(s[0]), s[1] as Vector2i, bool(s[2]))
	_office.stop()
	print("test_idea_box: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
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


static func _feed() -> Dictionary:
	return JSON.parse_string(FileAccess.get_file_as_string(FEED))


func _hud() -> Hud:
	var hud := Hud.new()
	add_child(hud)
	await _frames(3)
	return hud


func _news(hud: Hud) -> void:
	hud.open_panel("news")
	await _frames(3)


## The idea box's line on the open panel (null: none, or more than one).
func _line(hud: Hud) -> LineEdit:
	if hud._panel == null:
		return null
	var all := hud._panel.find_children("*", "LineEdit", true, false).filter(
		func(e: Node) -> bool: return (e as LineEdit).placeholder_text.begins_with("Write it in a line"))
	return all[0] if all.size() == 1 else null


## The idea box's red line on the open panel (null: none).
func _why(hud: Hud) -> Label:
	return hud._panel.footer.find_child("IdeaError", true, false) as Label if hud._panel != null else null


## The idea box's Send on the open panel.
func _send(hud: Hud) -> Button:
	if hud._panel == null:
		return null
	var all := hud._panel.footer.find_children("*", "Button", true, false).filter(
		func(b: Node) -> bool: return (b as Button).text == "Send")
	return all[0] if all.size() == 1 else null


## Writes `text` in the box, as typing does.
func _write(hud: Hud, text: String) -> void:
	var e := _line(hud)
	e.text = text
	e.text_changed.emit(text)


## How many of the HUD's toasts say `text`.
static func _toasts(hud: Hud, text: String) -> int:
	return hud.toasts.find_children("*", "Label", true, false).filter(
		func(l: Label) -> bool: return l.text == text).size()


## The office's answers so far, then a few frames for the app to take the last one.
func _answered(n: int) -> bool:
	var ok := await _until(func() -> bool: return _office.answered == n)
	await _frames(4)
	return ok


# --- double taps --------------------------------------------------------------------------------------------------------

func _double_taps(hud: Hud) -> void:
	_office.asked.clear()
	_office.answered = 0
	_office.answer = {"ok": true}
	_office.hold = true
	await _news(hud)
	await _write(hud, "Two taps, one idea")
	var send := _send(hud)
	send.pressed.emit()
	send.pressed.emit()
	_line(hud).text_submitted.emit("Two taps, one idea")
	await _until(func() -> bool: return _office.asked.size() >= 1)
	await _frames(6)
	var e := _line(hud)
	_check(_office.asked.size() == 1 and e != null and e.text == "Two taps, one idea" and not e.editable
		and _send(hud) != null and _send(hud).disabled,
		"two presses and Enter: one request; on its way the box shows the idea and takes no other (%d requests)"
		% _office.asked.size())
	_office.hold = false
	var done := await _answered(1)
	e = _line(hud)
	_check(done and _toasts(hud, SENT) == 1 and e != null and e.text.is_empty() and e.editable
		and not _send(hud).disabled and _office.asked.size() == 1,
		"the office answers: Sent once, the box empty and open again, one request")
	var asked: Dictionary = _office.asked[0] if _office.asked[0] is Dictionary else {}
	_check(String(asked.get("type", "")) == "request" and String(asked.get("text", "")) == "Two taps, one idea"
		and String(asked.get("kind", "")) == "feature", "the request: an idea, with its text (%s)" % [asked])


# --- What's new built again on the way ----------------------------------------------------------------------------------

func _rebuilt_on_the_way(hud: Hud) -> void:
	_office.asked.clear()
	_office.answered = 0
	_office.hold = true
	await _news(hud)
	var before := _toasts(hud, SENT)
	await _write(hud, "A quiet corner for calls")
	_send(hud).pressed.emit()
	await _until(func() -> bool: return _office.asked.size() == 1)
	var old := _line(hud)
	# the office's list changes while the idea is on its way: What's new is built again
	var news: Array = (Feed.snapshot.get("whats_new", []) as Array).duplicate()
	news.append({"id": "n-on-the-way", "at": "2030-01-06T12:00:00Z", "kind": "new", "title": "A new thing"})
	Feed.apply_update({"replace": {"whats_new": news}})
	await _frames(4)
	var e := _line(hud)
	_check(not is_instance_valid(old) and e != null and e.text == "A quiet corner for calls" and not e.editable
		and _send(hud) != null and _send(hud).disabled,
		"What's new built again on the way: a new box, with the idea on its way")
	_office.hold = false
	var done := await _answered(1)
	e = _line(hud)
	_check(done and _toasts(hud, SENT) == before + 1 and e != null and e.text.is_empty() and not _send(hud).disabled
		and _office.asked.size() == 1,
		"then the office answers: Sent once, the box empty, one request (%d)" % _office.asked.size())


# --- the panel closed on the way ----------------------------------------------------------------------------------------

func _closed_on_the_way(hud: Hud) -> void:
	_office.asked.clear()
	_office.answered = 0
	_office.hold = true
	await _news(hud)
	var before := _toasts(hud, SENT)
	await _write(hud, "Bigger screens in the meeting room")
	_send(hud).pressed.emit()
	await _until(func() -> bool: return _office.asked.size() == 1)
	hud.close_panel()
	await _until(func() -> bool: return hud.root.find_children("*", "NewsPanel", true, false).is_empty(), 5.0)
	_office.hold = false
	var done := await _answered(1)
	_check(done and hud._panel == null and _toasts(hud, SENT) == before + 1,
		"the panel closed on the way: the HUD's toast still says Sent")
	await _news(hud)
	var e := _line(hud)
	_check(e != null and e.text.is_empty() and e.editable and not _send(hud).disabled,
		"What's new opened again: the box is empty")


# --- a refusal ----------------------------------------------------------------------------------------------------------

func _refused(hud: Hud) -> void:
	_office.reset()
	_office.answer = {"ok": false, "error": {"code": "forbidden", "message": OFF}}
	await _news(hud)
	var toasts := _toasts(hud, OFF)
	await _write(hud, "Plants by the windows")
	_send(hud).pressed.emit()
	var done := await _answered(1)
	var e := _line(hud)
	var why := _why(hud)
	_check(done and why != null and why.text == OFF and _toasts(hud, OFF) == toasts and e != null
		and e.text == "Plants by the windows" and e.editable and not _send(hud).disabled,
		"a refusal: the box keeps the text and says why in a red line under it, and no toast (\"%s\")"
		% (why.text if why else "no red line"))
	# What's new built again (its list changed): the red line stays
	var news: Array = (Feed.snapshot.get("whats_new", []) as Array).duplicate()
	news.append({"id": "n-after-refusal", "at": "2030-01-06T13:00:00Z", "kind": "new", "title": "Another new thing"})
	Feed.apply_update({"replace": {"whats_new": news}})
	await _frames(4)
	_check(_why(hud) != null and _why(hud).text == OFF and _line(hud).text == "Plants by the windows",
		"What's new built again: the red line and the text stay")
	# closed and opened again: the text stays, the old refusal goes
	hud.close_panel()
	await _until(func() -> bool: return hud.root.find_children("*", "NewsPanel", true, false).is_empty(), 5.0)
	await _news(hud)
	_check(_why(hud) == null and _line(hud) != null and _line(hud).text == "Plants by the windows",
		"What's new opened again: the text stays, the old refusal goes")
	# the panel closed while the idea is on its way, then a refusal: no box shows it, so the HUD's toast says why
	_office.reset()
	_office.hold = true
	_send(hud).pressed.emit()
	await _until(func() -> bool: return _office.asked.size() == 1)
	hud.close_panel()
	await _until(func() -> bool: return hud.root.find_children("*", "NewsPanel", true, false).is_empty(), 5.0)
	_office.hold = false
	done = await _answered(1)
	_check(done and hud._panel == null and _toasts(hud, OFF) == toasts + 1,
		"the panel closed on the way, then a refusal: the HUD's toast says why")
	_office.answer = {"ok": true}


# --- one idea, one id ---------------------------------------------------------------------------------------------------

func _one_id(hud: Hud) -> void:
	_office.reset()
	_office.answer = {"ok": true}
	await _news(hud)
	# no answer: three tries with one id, then the box keeps the idea and says why
	_office.drop = true
	await _write(hud, "A bike rack by the door")
	_send(hud).pressed.emit()
	var back := await _until(func() -> bool: return _why(hud) != null, 15.0)
	await _frames(2)
	var ids := _office.ids()
	_check(back and ids.size() == 3 and ids[0] == ids[1] and ids[1] == ids[2] and _why(hud).text == NO_ANSWER
		and _line(hud).text == "A bike rack by the door",
		"no answer: three tries with one id, then the box keeps the idea and says why (%s)" % [ids])
	# Send again: the first try's id, so an idea that did arrive is not made twice (the office answers its first
	# result again)
	_office.drop = false
	_office.answer = {"ok": true, "duplicate": true}
	_send(hud).pressed.emit()
	var done := await _answered(4)
	ids = _office.ids()
	_check(done and ids.size() == 4 and ids[3] == ids[0] and _line(hud).text.is_empty() and _why(hud) == null,
		"Send again after no answer: the same id, so a second Send makes no second idea (%s)" % [ids])
	# the next idea: a new id
	_office.answer = {"ok": true}
	await _write(hud, "Quiet hours on Fridays")
	_send(hud).pressed.emit()
	await _answered(5)
	ids = _office.ids()
	_check(ids.size() == 5 and not ids.slice(0, 4).has(ids[4]), "the next idea: a new id")
	# a rate limit (the office may take it later): the same idea again goes with the same id; another text, or another
	# kind, is another idea, with a new id
	_office.answer = {"ok": false, "error": {"code": "rate_limited", "message": "You can send 5 ideas a day."}}
	await _write(hud, "Fruit in the kitchen")
	_send(hud).pressed.emit()
	await _answered(6)
	_send(hud).pressed.emit()
	await _answered(7)
	await _write(hud, "Fruit in the kitchen, please")
	_send(hud).pressed.emit()
	await _answered(8)
	_kind(hud, 1)
	_send(hud).pressed.emit()
	await _answered(9)
	ids = _office.ids()
	var asked: Dictionary = _office.asked[8] if _office.asked.size() == 9 and _office.asked[8] is Dictionary else {}
	_check(ids.size() == 9 and ids[6] == ids[5] and ids[7] != ids[6] and ids[8] != ids[7]
		and String(asked.get("kind", "")) == "bug" and _why(hud) != null and _why(hud).text == "You can send 5 ideas a day.",
		"a rate limit: the same idea again, the same id; another text or another kind, a new one (%s)" % [ids.slice(5)])
	# a refusal the office keeps (forbidden): Send again is a new try, with a new id
	_office.answer = {"ok": false, "error": {"code": "forbidden", "message": OFF}}
	_send(hud).pressed.emit()
	await _answered(10)
	_send(hud).pressed.emit()
	await _answered(11)
	ids = _office.ids()
	_check(ids.size() == 11 and ids[10] != ids[9], "after a refusal the office keeps: a new id")
	_office.answer = {"ok": true}
	_kind(hud, 0)


## Picks the idea's kind (0 an idea, 1 a bug, 2 something else) in the box's list, as a person does.
func _kind(hud: Hud, i: int) -> void:
	var k := hud._panel.footer.find_child("IdeaKind", true, false) as OptionButton
	k.select(i)
	k.item_selected.emit(i)


# --- the refusal on a phone and a computer --------------------------------------------------------------------------------

## What's new covers the HUD's toasts: the refusal's red line shows inside the screen and the panel, under the idea's
## line, on a phone (the panel fills the screen) and on a computer (the panel in the middle).
func _refusal_shown(what: String, size: Vector2i, phone: bool) -> void:
	Feed.apply_snapshot(_feed())
	_office.point()
	_office.reset()
	_office.answer = {"ok": false, "error": {"code": "forbidden", "message": OFF}}
	var vp := SubViewport.new()
	vp.size = size
	add_child(vp)
	Layout.force(phone, false)
	var hud := Hud.new()
	vp.add_child(hud)
	await _frames(3)
	await _news(hud)
	await _write(hud, "Plants by the windows")
	_send(hud).pressed.emit()
	await _answered(1)
	await _frames(6)
	var why := _why(hud)
	var screen := Rect2(Vector2.ZERO, Vector2(size))
	var frame: Rect2 = hud._panel.frame.get_global_rect() if hud._panel != null else Rect2()
	var line: Rect2 = _line(hud).get_global_rect() if _line(hud) != null else Rect2()
	var r := why.get_global_rect() if why != null else Rect2()
	_check(why != null and why.is_visible_in_tree() and screen.encloses(r) and frame.encloses(r) and r.position.y >= line.end.y
		and _toasts(hud, OFF) == 0,
		"%s: the refusal in a red line %s under the idea's line %s, inside the screen and What's new %s, and no toast"
		% [what, r, line, frame])
	_office.answer = {"ok": true}
	hud.queue_free()
	vp.queue_free()
	Layout.force(false)
	await _frames(2)


# --- the next office ------------------------------------------------------------------------------------------------------

func _next_office(hud: Hud) -> void:
	await _news(hud)
	await _write(hud, "Left in the last office")
	# the app leaves this office for the next (main.gd, _leave_office): the HUD goes, the feed is cleared
	Link.close()
	hud.queue_free()
	Feed.clear()
	await _frames(2)
	Feed.apply_snapshot(_feed())
	_office.point()
	var next := await _hud()
	await _news(next)
	var e := _line(next)
	_check(e != null and e.text.is_empty(), "the next office: What's new has an empty box (\"%s\")" % (e.text if e else "none"))
	next.queue_free()
	await _frames(2)
