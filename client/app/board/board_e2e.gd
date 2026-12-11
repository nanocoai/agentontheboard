class_name BoardE2E
extends Node
## End-to-end tests only (debug builds with --e2e-board; client/tests/e2e_board.mjs drives the other side): once the
## office's board is in, works the board panel as a person would, through its own buttons and fields: opens it,
## posts a thread that asks bob (with Markdown and an @-mention), replies, waits until bob's answer shows by itself
## and resolves the thread; then waits until a thread of bob's that asks the viewer comes in by itself (the Board
## button's count), opens it from Waiting on me, checks its text is drawn safe and approves it. Each step writes a
## milestone (Bench, --e2e-report); --quit-at=board_done ends the app after the last.

const STEP_S := 30.0

var hud: Hud


func _ready() -> void:
	_run()


func _run() -> void:
	if not await _until(func() -> bool: return hud.board != null and not hud.board.info.is_empty(), STEP_S):
		return _fail("info", hud.board.info_error if hud.board != null else "no board")
	var st := hud.board
	Bench.milestone("board_ready", {"me": String(st.me().get("id", "")), "people": st.ask_choices().map(func(p: Dictionary) -> String: return String(p["id"]))})
	hud.open_panel("board", "open")
	var p := hud._panel as BoardPanel
	if p == null or not await _until(func() -> bool: return st.filter == "open" and st.pages > 0 and not st.list_loading, STEP_S):
		return _fail("list", st.list_error)
	Bench.milestone("board_list", {"filter": st.filter, "titles": st.threads.map(func(t: Dictionary) -> String: return String(t["title"])),
		"button": hud._board_btn.text})
	# a new thread that asks bob, written in the form
	p.compose()
	await get_tree().process_frame
	_type(p, "Title", "Lunch on Friday?")
	_type(p, "Body", "Who is in? **Pizza** or `salad`. cc @bob")
	(p.find_child("Ask", true, false) as CheckButton).button_pressed = true
	await get_tree().process_frame
	var bob := p.find_child("Ask_bob", true, false) as Button
	if bob == null:
		return _fail("ask", "no Ask_bob")
	bob.button_pressed = true
	await get_tree().process_frame
	(p.find_child("Post", true, false) as Button).pressed.emit()
	var ok := await _until(func() -> bool: return p.view == "thread" and not st.thread.is_empty(), STEP_S)
	Bench.milestone("board_posted", {"ok": ok, "id": st.thread_id, "title": String(st.thread.get("title", "")), "ask": _ids(st.thread.get("ask")),
		"waiting_on": _ids(st.thread.get("waiting_on")), "error": st.write_error})
	if not ok:
		return
	# a reply, in the reply box
	await get_tree().process_frame
	_type(p, "Reply", "I can book a table.")
	(p.find_child("Send", true, false) as Button).pressed.emit()
	ok = await _until(func() -> bool: return st.posts().size() == 1 and st.busy.is_empty(), STEP_S)
	Bench.milestone("board_replied", {"ok": ok, "posts": st.posts().size(), "error": st.write_error})
	# bob answers through the board's web API: the open thread shows it by itself (the feed's event, or the poll)
	ok = await _until(func() -> bool: return st.posts().size() >= 2, 90.0)
	Bench.milestone("board_answer_seen", {"ok": ok, "posts": st.posts().size(), "waiting_on": _ids(st.thread.get("waiting_on")),
		"last": String((st.posts()[-1] as Dictionary).get("body", "")) if not st.posts().is_empty() else ""})
	var resolve := p.find_child("Resolve", true, false) as Button
	if resolve == null:
		return _fail("resolve", "no Resolve button")
	resolve.pressed.emit()
	ok = await _until(func() -> bool: return String(st.thread.get("state", "")) == "resolved" and st.busy.is_empty(), STEP_S)
	Bench.milestone("board_resolved", {"ok": ok, "state": String(st.thread.get("state", "")), "error": st.write_error})
	# back to the threads; bob's ask comes in by itself: the Board button's count, then the thread in Waiting on me
	p.back_to_list()
	ok = await _until(func() -> bool: return st.waiting >= 1, 90.0)
	Bench.milestone("board_live", {"ok": ok, "waiting": st.waiting, "button": hud._board_btn.text})
	if not ok:
		return
	p.show_filter("waiting")
	if not await _until(func() -> bool: return st.filter == "waiting" and not st.list_loading and not st.threads.is_empty(), STEP_S):
		return _fail("waiting", st.list_error)
	var id := String(st.threads[0]["id"])
	p.open_thread(id)
	if not await _until(func() -> bool: return p.view == "thread" and String(st.thread.get("id", "")) == id, STEP_S):
		return _fail("open", st.thread_error)
	for i in 10:
		await get_tree().process_frame   # the posts' text is drawn a few a frame
	var approve := p.find_child("Approve", true, false) as Button
	var md := p.body.find_child("Markdown", true, false) as RichTextLabel
	Bench.milestone("board_thread", {"title": String(st.thread.get("title", "")), "approve_shown": approve != null and approve.visible,
		"bbcode": md.text if md != null else "", "shown": md.get_parsed_text() if md != null else ""})
	if approve == null or not approve.visible:
		return _fail("approve", "no Approve button")
	approve.pressed.emit()
	ok = await _until(func() -> bool: return st.posts().any(func(x: Dictionary) -> bool: return bool(x.get("approve", false))) and st.busy.is_empty(), STEP_S)
	await _until(func() -> bool: return st.waiting == 0, 15.0)
	Bench.milestone("board_approved", {"ok": ok, "waiting_on": _ids(st.thread.get("waiting_on")), "waiting": st.waiting,
		"button": hud._board_btn.text, "error": st.write_error})
	Bench.milestone("board_done")


func _fail(step: String, why: String) -> void:
	Bench.milestone("board_failed", {"step": step, "error": why})


## Types `text` into the panel's field `field` (a LineEdit or a TextEdit), as a person would.
func _type(p: BoardPanel, field: String, text: String) -> void:
	var n := p.find_child(field, true, false)
	if n is LineEdit:
		(n as LineEdit).text = text
		(n as LineEdit).text_changed.emit(text)
	elif n is TextEdit:
		(n as TextEdit).text = text
		(n as TextEdit).text_changed.emit()


## Waits until `cond` holds (true) or `limit_s` seconds pass (false).
func _until(cond: Callable, limit_s: float) -> bool:
	var until := Time.get_ticks_msec() + int(limit_s * 1000.0)
	while not cond.call():
		if Time.get_ticks_msec() > until or not is_inside_tree():
			return false
		await get_tree().create_timer(0.1).timeout
	return true


static func _ids(v: Variant) -> Array:
	var out := []
	for p: Variant in v if typeof(v) == TYPE_ARRAY else []:
		if p is Dictionary:
			out.append(String((p as Dictionary).get("id", "")))
	return out
