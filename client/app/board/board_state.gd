class_name BoardState
extends RefCounted
## What the board panel shows and keeps while an office is open (the HUD holds one): the board's info (who the viewer
## is, whom a thread may ask, the limits), the threads of one filter with their pages, the open thread, the drafts,
## and how many threads wait on the viewer (the Board button's count).
##
## It talks to the board only through `send` (Link.board in the app, a stand-in in the tests): a call
## send(method, path, body) that answers BoardApi.result(). It says what changed with `changed`. Answers that come
## after a newer request of the same kind (another filter, another thread) are dropped. A reload reads the pages on
## screen again, so a thread that changed on a later page shows as it is now. A draft is cleared only when the office
## took it: after a refusal or no answer it stays, with the reason in `write_error`. The answers' fields are read with
## text_of, number_of and yes: an answer that breaks the board's schema (null, a number or a list where text is due)
## shows what it can and never stops the panel.

signal changed(what: String)   ## info, list, thread, write or count
signal _info_done

const FILTERS: Array[String] = ["waiting", "mentions", "open", "all"]   ## the panel's order
const LABELS := {"waiting": "Waiting on me", "mentions": "Mentions me", "open": "Open", "all": "All"}
const COUNT_LIMIT := 100   ## threads the count reads at most ("99+" past it)
const EMPTY_PAGES := 3     ## empty pages that still have a next (the mentions filter reads a few hundred threads a page)
                           ## read on at once, before the list says it found nothing yet

var send: Callable

# the board (GET <board>)
var info := {}
var info_error := ""
var info_code := ""
var _info_busy := false

# the threads of one filter
var filter := "open"
var threads: Array = []        ## summaries, newest activity first
var next := ""                 ## the next page's `before`; "" on the last page
var pages := 0                 ## pages loaded
var list_loading := false
var list_error := ""
var list_code := ""
var _list_seq := 0

# the open thread
var thread_id := ""
var thread := {}               ## the thread with its posts and what the viewer may do there (`can`)
var thread_loading := false
var thread_error := ""
var _thread_seq := 0

# writes and drafts
var busy := ""                 ## the write under way: post, reply, approve, resolve, reopen or reject; "" when none
var write_error := ""
var draft_title := ""
var draft_body := ""
var asking := false            ## the new thread asks people (the Ask option)
var draft_ask: Array[String] = []
var replies := {}              ## thread id -> the reply being written there

# what waits on the viewer
var waiting := -1              ## threads that wait on the viewer's side; -1 before the board said
var waiting_more := false      ## more than COUNT_LIMIT


func _init(transport: Callable = Callable()) -> void:
	send = transport


# --- the board -------------------------------------------------------------------------------------------------

## Loads the board's info (asked once at a time: a second call waits for the first's answer). True when it came.
func load_info() -> bool:
	if _info_busy:
		await _info_done
		return info_error.is_empty() and not info.is_empty()
	_info_busy = true
	var r: Dictionary = await send.call(HTTPClient.METHOD_GET, "", null)
	_info_busy = false
	if r["ok"]:
		info = r["data"]
		info_error = ""
		info_code = ""
	else:
		info_error = String(r["message"])
		info_code = String(r["code"])
	_info_done.emit()
	changed.emit("info")
	return r["ok"]


## The viewer as the board knows them ({} for a guest).
func me() -> Dictionary:
	return info.get("me") if typeof(info.get("me")) == TYPE_DICTIONARY else {}


## The viewer's side: an agent with an owner answers for its owner.
func my_side() -> String:
	var m := me()
	var owner := text_of(m.get("owner"))
	return owner if text_of(m.get("kind")) == "agent" and not owner.is_empty() else text_of(m.get("id"))


## Whether the viewer may start threads and reply: a person the board knows.
func can_write() -> bool:
	return not me().is_empty() and yes(info.get("can_read"))


## A limit from the board's answer (title, thread, reply, ask, ...), or `default` (also for one that is not above 0).
func limit(key: String, default: int) -> int:
	var l: Variant = info.get("limits")
	var n := number_of((l as Dictionary).get(key), default) if typeof(l) == TYPE_DICTIONARY else default
	return n if n > 0 else default


## The people a new thread may ask: the board's list without the viewer's own side, by name.
func ask_choices() -> Array:
	var mine := my_side()
	var out := []
	for p: Variant in info.get("people", []) if typeof(info.get("people")) == TYPE_ARRAY else []:
		if p is Dictionary and text_of(p.get("id")) != mine and not text_of(p.get("id")).is_empty():
			out.append(p)
	out.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return text_of(a.get("name")) < text_of(b.get("name")))
	return out


## A person's name as the board gives it (its info's people, the open thread's posts), else the id.
func name_of(id: String) -> String:
	for p: Variant in info.get("people", []) if typeof(info.get("people")) == TYPE_ARRAY else []:
		if p is Dictionary and text_of(p.get("id")) == id:
			return text_of(p.get("name"), id)
	return id


# --- the board's answers -----------------------------------------------------------------------------------------

## A text field of an answer: the text, or `fallback` for anything else there (null, a number, a list).
static func text_of(v: Variant, fallback := "") -> String:
	return String(v) if typeof(v) == TYPE_STRING or typeof(v) == TYPE_STRING_NAME else fallback


## A number field of an answer, or `fallback`.
static func number_of(v: Variant, fallback := 0) -> int:
	return int(v) if typeof(v) == TYPE_INT or typeof(v) == TYPE_FLOAT else fallback


## A yes-or-no field of an answer: true only for true.
static func yes(v: Variant) -> bool:
	return typeof(v) == TYPE_BOOL and bool(v)


# --- the list --------------------------------------------------------------------------------------------------

## Shows another filter (from its first page).
func set_filter(f: String) -> void:
	if f not in FILTERS:
		return
	filter = f
	threads = []
	next = ""
	pages = 0
	await load_list()


## Loads the filter's pages again: as many as are on screen (at least the first), so a thread that changed on a later
## page (resolved elsewhere: no longer open) shows as it is now. more: the page after the last one loaded. A newer
## load wins; a refusal keeps the threads shown.
func load_list(more := false) -> void:
	if more and next.is_empty():
		return
	_list_seq += 1
	var seq := _list_seq
	var f := filter
	var want := 1 if more else maxi(1, pages)
	var before := next if more else ""
	list_loading = true
	list_error = ""
	changed.emit("list")
	var r := {}
	var got := []
	var read := 0
	while read < want:
		var page: Dictionary = await _read_page(f, before, seq)
		if page.is_empty():
			return   # a newer load took over
		r = page["answer"]
		if not r["ok"]:
			break
		got = merged(got, page["threads"])
		before = page["next"]
		read += 1
		if before.is_empty():
			break
	list_loading = false
	if r["ok"]:
		threads = merged(threads, got) if more else got
		next = before
		pages = pages + 1 if more else read
		list_code = ""
		if f == "waiting" and not more and next.is_empty():
			_set_count(threads.size(), false)
		# how many, never what (the web build's end-to-end test reads it in the browser's console)
		print("[board] %s: %d threads" % [f, threads.size()])
	else:
		list_error = String(r["message"])
		list_code = String(r["code"])
	changed.emit("list")


## A page of the filter from `before`, read on past pages that are empty but still have a next (EMPTY_PAGES at most):
## {answer, threads, next}; {} when a newer load took over meanwhile.
func _read_page(f: String, before: String, seq: int) -> Dictionary:
	var r := {}
	var page := []
	var after := ""
	for i in EMPTY_PAGES + 1:
		r = await send.call(HTTPClient.METHOD_GET, BoardApi.list_path(f, before), null)
		if seq != _list_seq:
			return {}
		if not r["ok"]:
			break
		page = summaries((r["data"] as Dictionary).get("threads"))
		after = text_of((r["data"] as Dictionary).get("next"))
		if not page.is_empty() or after.is_empty():
			break
		before = after
	return {"answer": r, "threads": page, "next": after}


## The threads in an answer: dictionaries with an id, no more than the list's limit.
static func summaries(v: Variant) -> Array:
	var out := []
	if typeof(v) != TYPE_ARRAY:
		return out
	for t: Variant in v:
		if t is Dictionary and typeof((t as Dictionary).get("id")) == TYPE_STRING and out.size() < 100:
			out.append(t)
	return out


## `list` with `page` after it, without the threads `list` holds already.
static func merged(list: Array, page: Array) -> Array:
	var ids := {}
	for t: Dictionary in list:
		ids[t["id"]] = true
	var out := list.duplicate()
	for t: Dictionary in page:
		if not ids.has(t["id"]):
			ids[t["id"]] = true
			out.append(t)
	return out


# --- a thread ------------------------------------------------------------------------------------------------

func open_thread(id: String) -> void:
	thread_id = id
	thread = {}
	thread_error = ""
	write_error = ""
	await load_thread()


func close_thread() -> void:
	_thread_seq += 1
	thread_id = ""
	thread = {}
	thread_loading = false
	thread_error = ""
	write_error = ""
	changed.emit("thread")


func load_thread() -> void:
	if thread_id.is_empty():
		return
	_thread_seq += 1
	var seq := _thread_seq
	var id := thread_id
	thread_loading = true
	changed.emit("thread")
	var r: Dictionary = await send.call(HTTPClient.METHOD_GET, BoardApi.thread_path(id), null)
	if seq != _thread_seq:
		return
	thread_loading = false
	if r["ok"] and text_of((r["data"] as Dictionary).get("id")) == id:
		thread = r["data"]
		thread_error = ""
		_update_row(thread)
	elif not r["ok"]:
		thread_error = String(r["message"])
	changed.emit("thread")


func can(what: String) -> bool:
	var c: Variant = thread.get("can")
	return yes((c as Dictionary).get(what)) if typeof(c) == TYPE_DICTIONARY else false


## Approve shows only on a thread that asks the viewer (or the viewer's owner): the board's can.approve, as the board
## page shows it.
func can_approve() -> bool:
	return can("approve")


## A thread's proof (spec/docs/board.md, Proof: somebody's activity), {} on any other thread. In a list it is the state
## with the minutes, the kind and the day; in the thread itself the rest too.
static func proof_of(t: Dictionary) -> Dictionary:
	return t.get("proof") if typeof(t.get("proof")) == TYPE_DICTIONARY else {}


## The open thread's proof.
func proof() -> Dictionary:
	return proof_of(thread)


## Whether a thread is a proof that is not decided yet: the check reads it, or it waits for approval.
static func proof_waits(t: Dictionary) -> bool:
	return text_of(proof_of(t).get("state")) in ["checking", "held"]


## The thread's replies, oldest first (the posts in its answer that are posts).
func posts() -> Array:
	var v: Variant = thread.get("posts")
	return (v as Array).filter(func(p: Variant) -> bool: return p is Dictionary) if typeof(v) == TYPE_ARRAY else []


## Whether the thread waits on the viewer's side now.
static func waits_on(t: Dictionary, side: String) -> bool:
	if side.is_empty():
		return false
	for p: Variant in t.get("waiting_on", []) if typeof(t.get("waiting_on")) == TYPE_ARRAY else []:
		if p is Dictionary and text_of(p.get("id")) == side:
			return true
	return false


func _update_row(t: Dictionary) -> void:
	var id := text_of(t.get("id"))
	if id.is_empty():
		return
	for i in threads.size():
		if text_of(threads[i].get("id")) == id:
			var row: Dictionary = (threads[i] as Dictionary).duplicate()
			for k: String in ["title", "state", "author", "ask", "waiting_on", "replies", "updated_at", "resolved_at", "resolved_by", "url"]:
				if t.has(k):
					row[k] = t[k]
			if not proof_of(t).is_empty():   # as a list has it: what a check said stays with the thread
				var p := proof_of(t)
				row["proof"] = {}
				for k: String in ["state", "minutes", "kind", "date"]:
					if p.has(k):
						row["proof"][k] = p[k]
			threads[i] = row


# --- writing ---------------------------------------------------------------------------------------------------

## Why the new thread cannot go as it is ("" when it can).
func post_problem() -> String:
	var title := draft_title.strip_edges()
	if title.is_empty():
		return "Give the thread a title."
	if title.length() > limit("title", 200):
		return "A title has at most %s characters." % Ui.number(limit("title", 200))
	if draft_body.strip_edges().length() > limit("thread", 20000):
		return "A thread has at most %s characters." % Ui.number(limit("thread", 20000))
	if asking and draft_ask.is_empty():
		return "Pick whom the thread asks, or turn Ask off."
	if asking and draft_ask.size() > limit("ask", 3):
		return "A thread asks at most %d people." % limit("ask", 3)
	return ""


## Starts the thread in the drafts; on success the drafts are cleared and the new thread is open.
func post_thread() -> bool:
	if not busy.is_empty():
		return false
	var why := post_problem()
	if not why.is_empty():
		write_error = why
		changed.emit("write")
		return false
	var body := {"title": draft_title.strip_edges(), "body": draft_body.strip_edges()}
	if asking and not draft_ask.is_empty():
		body["ask"] = draft_ask.duplicate()
	var r: Dictionary = await _write("post", HTTPClient.METHOD_POST, "/threads", body)
	if not r["ok"]:
		return false
	draft_title = ""
	draft_body = ""
	draft_ask.clear()
	asking = false
	_thread_seq += 1
	thread = r["data"]
	thread_id = text_of(thread.get("id"))
	changed.emit("thread")
	changed.emit("write")
	_after_write()
	return true


## The reply being written in the open thread.
func reply_draft() -> String:
	return String(replies.get(thread_id, ""))


func set_reply_draft(text: String) -> void:
	if not thread_id.is_empty():
		replies[thread_id] = text


## Sends the reply in the open thread; approve: with Approve (only where can_approve; an empty text says
## "Approved."). On success that thread's draft is cleared.
func send_reply(approve := false) -> bool:
	if not busy.is_empty() or thread_id.is_empty():
		return false
	var id := thread_id
	var text := reply_draft().strip_edges()
	var why := ""
	if approve and not can_approve():
		why = "Only the people this thread asks can approve it." if proof().is_empty() else WorldWords.of("Only an admin or a teammate can approve a proof.")
	elif text.is_empty() and not approve:
		why = "Write a reply first."
	elif text.length() > limit("reply", 10000):
		why = "A reply has at most %s characters." % Ui.number(limit("reply", 10000))
	if not why.is_empty():
		write_error = why
		changed.emit("write")
		return false
	var body := {"body": text}
	if approve:
		body["approve"] = true
	var r: Dictionary = await _write("approve" if approve else "reply", HTTPClient.METHOD_POST, BoardApi.thread_path(id, "replies"), body)
	if not r["ok"]:
		return false
	replies.erase(id)
	if thread_id == id:
		_thread_seq += 1
		thread = r["data"]
		_update_row(thread)
		changed.emit("thread")
	changed.emit("write")
	_after_write()
	return true


## Resolves the open thread (resolve true) or opens it again.
func set_resolved(resolve: bool) -> bool:
	var what := "resolve" if resolve else "reopen"
	return await _change(what, BoardApi.thread_path(thread_id, what))


## An admin rejects the open thread's proof: it does not count, or counts no more, and nobody can approve it after.
func reject() -> bool:
	return await _change("reject", BoardApi.reject_path(thread_id))


## A change of the open thread without words; its answer is the thread as it is now.
func _change(kind: String, path: String) -> bool:
	if not busy.is_empty() or thread_id.is_empty():
		return false
	var id := thread_id
	var r: Dictionary = await _write(kind, HTTPClient.METHOD_POST, path, null)
	if not r["ok"]:
		return false
	if thread_id == id:
		_thread_seq += 1
		thread = r["data"]
		_update_row(thread)
		changed.emit("thread")
	changed.emit("write")
	_after_write()
	return true


func _write(kind: String, method: int, path: String, body: Variant) -> Dictionary:
	busy = kind
	write_error = ""
	changed.emit("write")
	var id := thread_id
	var r: Dictionary = await send.call(method, path, body)
	busy = ""
	if not r["ok"]:
		write_error = String(r["message"])
	changed.emit("write")
	if kind in ["approve", "reject"] and int(r.get("status", 0)) in [403, 409] and thread_id == id:
		load_thread()   # somebody was faster, or the thread changed: it shows how it stands now, under the reason
	return r


## After each write: the list (and so its order and states) and the count come again from the board.
func _after_write() -> void:
	load_list()
	count()


# --- the count -------------------------------------------------------------------------------------------------

## How many threads wait on the viewer's side (the board's waiting filter). Guests have none.
func count() -> void:
	if me().is_empty():
		return
	var r: Dictionary = await send.call(HTTPClient.METHOD_GET, BoardApi.list_path("waiting", "", COUNT_LIMIT), null)
	if r["ok"]:
		var cursor: Variant = (r["data"] as Dictionary).get("next")
		_set_count(summaries((r["data"] as Dictionary).get("threads")).size(), typeof(cursor) == TYPE_STRING)


func _set_count(n: int, more: bool) -> void:
	if n == waiting and more == waiting_more:
		return
	waiting = n
	waiting_more = more
	changed.emit("count")


## The count for a button: "3", "99+"; "" for none.
func count_text() -> String:
	if waiting <= 0:
		return ""
	return "99+" if waiting_more or waiting > 99 else str(waiting)


# --- the feed --------------------------------------------------------------------------------------------------

## Whether a feed event is about the board: a thread whose ref is "board:<id>" (the board's own rules name its
## threads so), or anything from a source called "board". The id of its thread, or "" ("*" when the thread is not
## named).
static func event_thread(ev: Dictionary) -> String:
	var s: Variant = ev.get("subject")
	if typeof(s) == TYPE_DICTIONARY:
		var ref := text_of((s as Dictionary).get("ref"))
		if ref.begins_with("board:") and ref.length() > 6:
			return ref.substr(6)
	return "*" if text_of(ev.get("source")) == "board" else ""
