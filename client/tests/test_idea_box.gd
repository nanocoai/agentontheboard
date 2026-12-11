extends Node
## The idea box at the foot of What's new (IdeaBar, action request), on a live office (office_stub.gd: a server here
## that holds its answer while the test looks):
## - Double taps: two presses of Send in one frame, and Enter, make one request; while the idea is on its way the box
##   shows it and takes no other (Send off, the line not editable); then the toast says Sent once and the box is empty.
## - What's new built again while an idea is on its way (the office's answer to an idea is such a change): no script
##   error, the new box shows the idea on its way, and when the office answers the toast says Sent once, the box is
##   empty, and the office got one request.
## - The panel closed while an idea is on its way: the HUD's toast still says Sent, and What's new opened again has an
##   empty box. A refusal: the toast says why, and the box keeps the text.
## - The idea is the HUD's: the next office (a new HUD) opens What's new with an empty box.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_idea_box.tscn      (TEST_VERBOSE=1 prints every check)

const FEED := "res://demo/feed.json"
const SENT := "Sent 💡 The people who build this office will see it here."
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
	await _next_office(hud)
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
	_office.asked.clear()
	_office.answered = 0
	_office.answer = {"ok": false, "error": {"code": "forbidden", "message": "This office turned that off."}}
	await _news(hud)
	await _write(hud, "Plants by the windows")
	_send(hud).pressed.emit()
	var done := await _answered(1)
	var e := _line(hud)
	_check(done and _toasts(hud, "This office turned that off.") == 1 and e != null and e.text == "Plants by the windows"
		and e.editable and not _send(hud).disabled,
		"a refusal: the toast says why, and the box keeps the text")
	_office.answer = {"ok": true}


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
