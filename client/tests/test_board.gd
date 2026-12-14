extends Node
## Checks the office board in the app without a server, against a stand-in board (FakeBoard: the board's web API as
## spec/docs/board.md says, in memory): BoardApi's paths and plain words; BoardState's filters, pages (next, Show
## more, a reload with more pages on screen that reads them all again, empty pages that still have a next), answers
## that come late, Approve only where the thread asks the viewer, drafts kept when a write fails (429, 403, 401, 413,
## 500, no answer) and cleared when it lands, the count of what waits on the viewer and the feed's board events; the
## panel (BoardPanel): the filters, rows and Show more (also while a live reload is due), a refusal with Try again, a
## live board event (one load for a burst), a thread (the newest replies, earlier ones on request, a long post cut,
## text drawn in later frames, Approve, Send, Resolve, Reopen, a refusal that keeps the reply, a live reply added at
## the end, a slow reply that lands after another thread opened), long posts drawn in short frames, the new-thread
## form (Ask, @-mentions, a refusal that keeps the draft, also after the panel closes), the phone layout, the HUD (the
## Board button with its count, key O, the menu's row, TV mode), and answers that break the board's schema (drawn
## without a script error). A test keeps its settings in memory: none reaches the person's own settings file.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_board.tscn

## A frame this long or longer holds the app up, set from the code before the fix and the slowest test machines:
## opening a long thread and Show earlier took 199 to 299 ms a frame before (the panel now 13 to 30 ms on a
## developer's Mac, up to 4 times that on a shared CI machine)...
const SLOW_MS := 120.0
## ...and Show the whole post (20,000 characters in one label) 404 to 630 ms here before, 10 to 18 s on the review's
## machine (now 16 to 30 ms on a Mac, 60 to 70 ms on CI).
const SLOW_WHOLE_MS := 250.0
const TRIES := 3        ## tries of a frame-time case: its best counts (a shared machine may stall a moment)

var _checks := 0
var _failed := 0


## The errors the engine reports while it is on: a script error above all (a function that stopped in the middle).
class ErrorLog:
	extends Logger
	var _m := Mutex.new()
	var _seen := PackedStringArray()

	func _log_error(function: String, file: String, line: int, code: String, rationale: String, _editor_notify: bool,
			error_type: int, _script_backtraces: Array[ScriptBacktrace]) -> void:
		if error_type == ERROR_TYPE_WARNING:
			return
		_m.lock()
		_seen.append("%s (%s:%d, %s)" % [rationale if not rationale.is_empty() else code, file.get_file(), line, function])
		_m.unlock()

	func _log_message(_message: String, _error: bool) -> void:
		pass

	func seen() -> PackedStringArray:
		_m.lock()
		var out := _seen.duplicate()
		_m.unlock()
		return out


## The board's web API in memory, as the office answers it (the parts the app uses).
class FakeBoard:
	extends RefCounted
	const PEOPLE := [
		{"id": "alice", "name": "Alice Example", "kind": "human"},
		{"id": "bob", "name": "Bob Example", "kind": "human"},
		{"id": "carol", "name": "Carol Example", "kind": "human"},
		{"id": "scout", "name": "Scout", "kind": "agent"},
		{"id": "helper", "name": "Helper", "kind": "agent", "owner": "bob"},
	]
	var me := "alice"            ## "" for a guest
	var threads: Array = []
	var log: Array = []          ## [method, path, body] of each request
	var fails: Array = []        ## the next answers' refusals: {status, code, message, retry}; status 0: no answer
	var frames := 0              ## frames an answer takes
	var wait_s := 0.0            ## and seconds (a slow connection)
	var write_wait_s := 0.0      ## a write's seconds more
	var empty_pages := 0         ## the next mentions pages answer no threads and a next (as the board after a long scan)
	var tree: SceneTree
	var _clock := 0
	var _n := 0

	func _init(t: SceneTree) -> void:
		tree = t

	func person(id: String) -> Dictionary:
		for p: Dictionary in PEOPLE:
			if p["id"] == id:
				return p.duplicate()
		return {"id": id, "name": id, "kind": "human"}

	func side(id: String) -> String:
		var p := person(id)
		return String(p["owner"]) if p["kind"] == "agent" and p.has("owner") else id

	func stamp() -> String:
		_clock += 1
		return Time.get_datetime_string_from_unix_time(1767225600 + _clock * 60) + "Z"

	func add(author: String, title: String, body := "", ask: Array = [], replies := 0) -> Dictionary:
		_n += 1
		var at := stamp()
		var t := {"id": "t_%04d" % _n, "title": title, "body": body, "author": author, "ask": ask.duplicate(), "state": "open",
			"created_at": at, "updated_at": at, "posts": [], "resolved_at": "", "resolved_by": ""}
		threads.append(t)
		for i in replies:
			reply(t, author, "Reply %d" % (i + 1), false)
		return t

	func reply(t: Dictionary, author: String, body: String, approve: bool) -> void:
		_n += 1
		var at := stamp()
		(t["posts"] as Array).append({"id": "r_%04d" % _n, "author": author, "body": body, "approve": approve, "created_at": at})
		t["updated_at"] = at

	func find(id: String) -> Dictionary:
		for t: Dictionary in threads:
			if t["id"] == id:
				return t
		return {}

	## Whom a thread waits on: the people it asks, until one of them answers, while it is open.
	func waiting_on(t: Dictionary) -> Array:
		if t["state"] != "open":
			return []
		for p: Dictionary in t["posts"]:
			if side(p["author"]) in t["ask"]:
				return []
		return (t["ask"] as Array).duplicate()

	func summary(t: Dictionary) -> Dictionary:
		var s := {"id": t["id"], "title": t["title"], "state": t["state"], "author": person(t["author"]),
			"ask": (t["ask"] as Array).map(person), "waiting_on": waiting_on(t).map(person), "replies": (t["posts"] as Array).size(),
			"created_at": t["created_at"], "updated_at": t["updated_at"], "url": "https://office.example.com/board/t/" + String(t["id"])}
		if t["state"] == "resolved":
			s["resolved_at"] = t["resolved_at"]
			s["resolved_by"] = person(t["resolved_by"])
		return s

	func view(t: Dictionary) -> Dictionary:
		var v := summary(t)
		v["body"] = t["body"]
		v["posts"] = (t["posts"] as Array).map(func(p: Dictionary) -> Dictionary:
			return {"id": p["id"], "author": person(p["author"]), "body": p["body"], "approve": p["approve"], "created_at": p["created_at"]})
		var member := not me.is_empty()
		v["can"] = {"reply": member, "approve": member and side(me) in t["ask"],
			"resolve": member and (t["author"] == me or side(me) in t["ask"])}
		return v

	func mentions(t: Dictionary) -> bool:
		var text := String(t["title"]) + "\n" + String(t["body"])
		for p: Dictionary in t["posts"]:
			text += "\n" + String(p["body"])
		return side(me) in t["ask"] or text.to_lower().contains("@" + me)

	func send(method: int, path: String, body: Variant) -> Dictionary:
		log.append([method, path, body])
		for i in frames:
			await tree.process_frame
		var wait := wait_s + (write_wait_s if method == HTTPClient.METHOD_POST else 0.0)
		if wait > 0.0:
			await tree.create_timer(wait).timeout
		if not fails.is_empty():
			var f: Dictionary = fails.pop_front()
			if int(f["status"]) == 0:
				return BoardApi.result({"ok": false, "status": 0, "data": null, "headers": PackedStringArray()})
			return BoardApi.result({"ok": false, "status": f["status"], "data": {"error": {"code": f["code"], "message": f["message"]}},
				"headers": PackedStringArray(["Retry-After: %d" % int(f.get("retry", 0))])})
		var a := answer(method, path, body)
		return BoardApi.result({"ok": int(a[0]) < 300, "status": a[0], "data": a[1], "headers": PackedStringArray()})

	func answer(method: int, path: String, body: Variant) -> Array:
		var q := {}
		var p := path.get_slice("?", 0)
		if path.contains("?"):
			for kv in path.get_slice("?", 1).split("&"):
				q[kv.get_slice("=", 0)] = kv.get_slice("=", 1).uri_decode()
		var refuse := func(status: int, code: String, message: String) -> Array:
			return [status, {"error": {"code": code, "message": message}}]
		if p.is_empty() and method == HTTPClient.METHOD_GET:
			return [200, {"office": "Test Office", "me": person(me) if not me.is_empty() else null, "can_read": true,
				"people": PEOPLE.filter(func(x: Dictionary) -> bool: return x["kind"] == "human" or not x.has("owner")),
				"filters": ["open", "waiting", "mentions", "resolved", "all"],
				"limits": {"title": 200, "thread": 20000, "reply": 10000, "ask": 3}}]
		if p == "/threads" and method == HTTPClient.METHOD_GET:
			var f := String(q.get("filter", "open"))
			if f in ["waiting", "mentions"] and me.is_empty():
				return refuse.call(401, "unauthorized", "Sign in to see what waits on you.")
			if f == "mentions" and empty_pages > 0:
				empty_pages -= 1
				return [200, {"threads": [], "next": "9999-12-31T00:00:00Z|t_9999"}]   # scanned, nothing found yet
			var rows := threads.filter(func(t: Dictionary) -> bool:
				match f:
					"open":
						return t["state"] == "open"
					"resolved":
						return t["state"] == "resolved"
					"waiting":
						return side(me) in waiting_on(t)
					"mentions":
						return mentions(t)
				return true)
			rows.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
				return a["updated_at"] > b["updated_at"] or (a["updated_at"] == b["updated_at"] and a["id"] > b["id"]))
			if q.has("before"):
				var cut := String(q["before"]).split("|")
				rows = rows.filter(func(t: Dictionary) -> bool:
					return t["updated_at"] < cut[0] or (t["updated_at"] == cut[0] and t["id"] < cut[1]))
			var n := int(q.get("limit", "30"))
			var page := rows.slice(0, n)
			var last: Dictionary = page[page.size() - 1] if not page.is_empty() else {}
			return [200, {"threads": page.map(summary), "next": "%s|%s" % [last["updated_at"], last["id"]] if rows.size() > n else null}]
		if me.is_empty() and method == HTTPClient.METHOD_POST:
			return refuse.call(401, "unauthorized", "Sign in to write on the board.")
		if p == "/threads" and method == HTTPClient.METHOD_POST:
			var b: Dictionary = body
			var t := add(me, String(b["title"]), String(b.get("body", "")), b.get("ask", []))
			return [201, view(t)]
		var parts := p.split("/", false)
		if parts.size() >= 2 and parts[0] == "threads":
			var t := find(parts[1].uri_decode())
			if t.is_empty():
				return refuse.call(404, "not_found", "No such thread.")
			var action := parts[2] if parts.size() > 2 else ""
			if action.is_empty() and method == HTTPClient.METHOD_GET:
				return [200, view(t)]
			if action == "replies" and method == HTTPClient.METHOD_POST:
				var b: Dictionary = body
				if bool(b.get("approve", false)) and side(me) not in t["ask"]:
					return refuse.call(403, "forbidden", "Only the people this thread asks can approve it.")
				var text := String(b.get("body", ""))
				reply(t, me, text if not text.is_empty() else "Approved.", bool(b.get("approve", false)))
				return [201, view(t)]
			if action in ["resolve", "reopen"] and method == HTTPClient.METHOD_POST:
				t["state"] = "resolved" if action == "resolve" else "open"
				t["updated_at"] = stamp()
				t["resolved_at"] = t["updated_at"]
				t["resolved_by"] = me
				return [200, view(t)]
		return refuse.call(404, "not_found", "No such page.")

	## The last write: [method, path, body].
	func last_write() -> Array:
		return log.filter(func(l: Array) -> bool: return l[0] == HTTPClient.METHOD_POST)[-1]

	## The requests since `from`, as their paths.
	func paths(from: int) -> PackedStringArray:
		var out := PackedStringArray()
		for i in range(from, log.size()):
			out.append(log[i][1])
		return out


func _ready() -> void:
	_check(Feed.load_file("res://demo/feed.json") == OK, "the demo feed loads")
	_api()
	await _filters_and_pages()
	await _late_answers()
	await _approve_and_writes()
	await _drafts()
	await _count_and_events()
	await _panel_list()
	await _show_more_during_reload()
	await _panel_thread()
	await _reply_lands_elsewhere()
	await _long_posts()
	await _panel_new()
	await _phone()
	await _hud()
	await _odd_answers()
	# a test's settings are its own (the panel keeps its filter there): what it sets never reaches the person's file
	var mark := "test-%d" % Time.get_ticks_usec()
	AppSettings.set_value("board", "filter", mark)
	var theirs := FileAccess.get_file_as_string(AppSettings.PATH) if FileAccess.file_exists(AppSettings.PATH) else ""
	_check(AppSettings.get_value("board", "filter", "") == mark and not theirs.contains(mark),
		"a test's settings are its own: none of them reaches the person's settings file (there: %s)" % theirs.contains(mark))
	print("test_board: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


# --- BoardApi ----------------------------------------------------------------------------------------------------

func _api() -> void:
	_check(BoardApi.list_path("open") == "/threads?filter=open&limit=30", "a list's path (got %s)" % BoardApi.list_path("open"))
	var p := BoardApi.list_path("waiting", "2026-01-01T00:01:00Z|t_0001", 10)
	_check(p.begins_with("/threads?filter=waiting&limit=10&before=") and p.get_slice("before=", 1).uri_decode() == "2026-01-01T00:01:00Z|t_0001"
		and not p.get_slice("before=", 1).contains("|"), "the next page's path: its cursor encoded (got %s)" % p)
	_check(BoardApi.list_path("all", "", 500).contains("limit=100"), "at most 100 a page")
	_check(BoardApi.thread_path("t_1", "replies") == "/threads/t_1/replies" and BoardApi.thread_path("a/b?c") == "/threads/a%2Fb%3Fc",
		"a thread's path, its id encoded (got %s)" % BoardApi.thread_path("a/b?c"))
	var ok := BoardApi.result({"ok": true, "status": 201, "data": {"id": "t_1"}, "headers": PackedStringArray()})
	_check(ok["ok"] and ok["data"]["id"] == "t_1" and ok["message"].is_empty(), "an answer that worked")
	var r := BoardApi.result({"ok": false, "status": 429, "data": {"error": {"code": "rate_limited", "message": "Too many requests. Wait a moment."}},
		"headers": PackedStringArray(["Retry-After: 10"])})
	_check(not r["ok"] and r["code"] == "rate_limited" and r["retry_s"] == 10 and r["message"] == "Too many requests. Wait a moment.",
		"429: too many, in the office's words, with Retry-After (got %s)" % r)
	r = BoardApi.result({"ok": false, "status": 429, "data": null, "headers": PackedStringArray()})
	_check(r["message"].begins_with("Too many requests"), "429 without words: our own (got %s)" % r["message"])
	r = BoardApi.result({"ok": false, "status": 401, "data": {"error": {"code": "unauthorized", "message": "Bad token."}}})
	_check(r["code"] == "unauthorized" and r["message"].begins_with("You are signed out"), "401: signed out (got %s)" % r["message"])
	r = BoardApi.result({"ok": false, "status": 403, "data": {"error": {"code": "forbidden", "message": "Only the asker can resolve it."}}})
	_check(r["message"] == "Not allowed: Only the asker can resolve it.", "403: not allowed, and why (got %s)" % r["message"])
	r = BoardApi.result({"ok": false, "status": 0, "data": null})
	_check(r["code"] == "offline" and r["message"].begins_with("Offline"), "no answer: offline (got %s)" % r["message"])
	r = BoardApi.result({"ok": false, "status": 502, "data": "<html>"})
	_check(r["code"] == "server_error" and r["message"].contains("office server"), "5xx: the server's problem (got %s)" % r["message"])
	r = BoardApi.result({"ok": false, "status": 413, "data": {"error": {"code": "too_large", "message": "x"}}})
	_check(r["message"] == "This is too long for the board.", "413: too long")
	r = BoardApi.result({"ok": false, "status": 403, "data": {"error": {"code": "forbidden", "message": "x".repeat(1000)}}})
	_check(r["message"].length() < 330, "the office's words are cut short")
	_check(BoardApi.refusal("no_board")["message"] == "This office has no board.", "no board")


# --- BoardState: filters and pages --------------------------------------------------------------------------------

func _filters_and_pages() -> void:
	var fb := FakeBoard.new(get_tree())
	for i in 70:
		fb.add("bob" if i % 3 else "carol", "Thread %d" % i, "Body %d" % i, ["alice"] if i % 10 == 0 else [])
	var s := BoardState.new(fb.send)
	_check(await s.load_info(), "the board's info loads")
	_check(s.my_side() == "alice" and s.can_write() and s.limit("ask", 0) == 3, "who I am, and the limits")
	var choices := s.ask_choices().map(func(p: Dictionary) -> String: return p["id"])
	_check(choices == ["bob", "carol", "scout"], "Ask: the board's people without me, by name (got %s)" % [choices])
	await s.set_filter("open")
	_check(s.threads.size() == 30 and not s.next.is_empty() and s.pages == 1, "the first page (%d, next %s)" % [s.threads.size(), s.next])
	_check(fb.log[-1][1] == "/threads?filter=open&limit=30", "asked for open threads (got %s)" % fb.log[-1][1])
	await s.load_list(true)
	_check(s.threads.size() == 60 and s.pages == 2 and String(fb.log[-1][1]).contains("&before="), "Show more: the next page")
	await s.load_list(true)
	_check(s.threads.size() == 70 and s.next.is_empty() and s.pages == 3, "the last page: no next (%d)" % s.threads.size())
	var ids := {}
	for t: Dictionary in s.threads:
		ids[t["id"]] = true
	_check(ids.size() == 70, "no thread twice")
	var n := fb.log.size()
	await s.load_list(true)
	_check(fb.log.size() == n, "no page after the last")
	# a reload with three pages on screen: the fresh first page, then the rest as they were
	var fresh := fb.add("carol", "Brand new", "", [])
	await s.load_list()
	_check(s.threads.size() == 71 and s.threads[0]["id"] == fresh["id"] and s.pages == 3,
		"a reload keeps the pages shown, the new thread on top (%d)" % s.threads.size())
	# someone else resolves a thread on the second page (no event): the next reload reads the pages shown again
	var gone := fb.find(String(s.threads[40]["id"]))
	gone["state"] = "resolved"
	n = fb.log.size()
	await s.load_list()
	_check(s.threads.size() == 70 and not s.threads.any(func(t: Dictionary) -> bool: return t["id"] == gone["id"])
		and s.pages == 3 and s.next.is_empty(), "a thread resolved elsewhere on page 2 leaves the list (%d)" % s.threads.size())
	_check(fb.log.size() - n == 3, "a reload reads the three pages shown (%d asks)" % (fb.log.size() - n))
	gone["state"] = "open"
	# the filters
	await s.set_filter("waiting")
	_check(s.threads.size() == 7 and s.threads.all(func(t: Dictionary) -> bool: return BoardState.waits_on(t, "alice")),
		"Waiting on me: the threads that wait on me (%d)" % s.threads.size())
	_check(s.waiting == 7 and s.count_text() == "7", "and the count with them")
	fb.add("bob", "Hello", "Ping @alice about this", [])
	await s.set_filter("mentions")
	_check(s.threads.size() == 8 and s.threads[0]["title"] == "Hello", "Mentions me: asks and @-mentions (%d)" % s.threads.size())
	await s.set_filter("nonsense")
	_check(s.filter == "mentions", "an unknown filter changes nothing")
	await s.set_filter("all")
	_check(s.threads.size() == 30 and fb.log[-1][1] == "/threads?filter=all&limit=30", "All")
	# the mentions filter may answer an empty page with a next: the list reads on
	fb.empty_pages = 2
	n = fb.log.size()
	await s.set_filter("mentions")
	_check(s.threads.size() == 8 and fb.log.size() - n == 3, "empty pages with a next: read on at once (%d asks)" % (fb.log.size() - n))
	fb.empty_pages = 9
	n = fb.log.size()
	await s.set_filter("mentions")
	_check(s.threads.is_empty() and not s.next.is_empty() and fb.log.size() - n == BoardState.EMPTY_PAGES + 1,
		"at most a few: then the list is empty and can look further (%d asks)" % (fb.log.size() - n))
	fb.empty_pages = 0
	# a guest: no filters of their own, no count
	fb.me = ""
	var g := BoardState.new(fb.send)
	await g.load_info()
	_check(g.me().is_empty() and not g.can_write(), "a guest reads only")
	n = fb.log.size()
	await g.count()
	_check(fb.log.size() == n and g.count_text().is_empty(), "a guest's count asks nothing")


func _late_answers() -> void:
	var fb := FakeBoard.new(get_tree())
	var a := fb.add("bob", "First", "", [])
	var b := fb.add("bob", "Second", "", [])
	var done := fb.add("bob", "Done", "", [])
	done["state"] = "resolved"
	var s := BoardState.new(fb.send)
	await s.load_info()
	fb.frames = 4
	s.set_filter("open")       # its answer comes after the next one's
	fb.frames = 1
	await s.set_filter("all")
	await _frames(6)
	_check(s.filter == "all" and s.threads.size() == 3, "a late answer of an older filter is dropped (%d)" % s.threads.size())
	fb.frames = 4
	s.open_thread(a["id"])
	fb.frames = 1
	await s.open_thread(b["id"])
	await _frames(6)
	_check(s.thread_id == b["id"] and s.thread["id"] == b["id"], "a late answer for another thread is dropped")
	fb.frames = 0


# --- BoardState: writes -----------------------------------------------------------------------------------------

func _approve_and_writes() -> void:
	var fb := FakeBoard.new(get_tree())
	var asks_me := fb.add("bob", "Can we ship?", "Please check the notes.", ["alice"])
	var asks_carol := fb.add("bob", "Carol, a question", "", ["carol"])
	var mine := fb.add("alice", "My own ask", "", ["bob"])
	var s := BoardState.new(fb.send)
	await s.load_info()
	await s.set_filter("open")
	await s.open_thread(asks_me["id"])
	_check(s.can_approve(), "Approve: on a thread that asks me")
	await s.open_thread(asks_carol["id"])
	_check(not s.can_approve(), "not on one that asks someone else")
	var n := fb.log.size()
	s.set_reply_draft("Fine by me")
	_check(not await s.send_reply(true) and fb.log.size() == n and s.write_error.begins_with("Only the people this thread asks"),
		"Approve there is refused before it is sent (%s)" % s.write_error)
	_check(s.reply_draft() == "Fine by me", "and the words stay")
	await s.open_thread(mine["id"])
	_check(not s.can_approve() and s.can("resolve"), "not on my own ask; I may resolve it")
	# approve, with no words
	await s.open_thread(asks_me["id"])
	_check(await s.send_reply(true), "Approve")
	_check(fb.last_write()[1] == "/threads/%s/replies" % asks_me["id"] and fb.last_write()[2] == {"body": "", "approve": true},
		"sent as the board wants it (got %s)" % [fb.last_write()])
	var last: Dictionary = s.posts()[-1]
	_check(last["approve"] and last["body"] == "Approved." and s.thread["waiting_on"].is_empty(), "the thread has it and waits no more")
	var row := s.threads.filter(func(t: Dictionary) -> bool: return t["id"] == asks_me["id"])
	_check(row.size() == 1 and int(row[0]["replies"]) == 1 and (row[0]["waiting_on"] as Array).is_empty(), "its row in the list too")
	# a reply
	s.set_reply_draft("  Thanks, shipping now.  ")
	_check(await s.send_reply(), "a reply")
	_check(fb.last_write()[2] == {"body": "Thanks, shipping now."} and s.posts().size() == 2 and s.reply_draft().is_empty(),
		"trimmed, sent, and its draft gone")
	s.set_reply_draft("   ")
	_check(not await s.send_reply() and s.write_error == "Write a reply first.", "an empty reply is not sent")
	s.set_reply_draft("x".repeat(10001))
	_check(not await s.send_reply() and s.write_error == "A reply has at most 10,000 characters.", "nor one too long (%s)" % s.write_error)
	# resolve and reopen
	_check(await s.set_resolved(true) and s.thread["state"] == "resolved" and fb.last_write()[1].ends_with("/resolve")
		and fb.last_write()[2] == null, "Resolve")
	_check(await s.set_resolved(false) and s.thread["state"] == "open" and fb.last_write()[1].ends_with("/reopen"), "Reopen")
	_check(s.threads.filter(func(t: Dictionary) -> bool: return t["id"] == asks_me["id"])[0]["state"] == "open", "its row follows")
	# a new thread
	s.draft_title = "  "
	_check(not await s.post_thread() and s.write_error == "Give the thread a title.", "a thread needs a title")
	s.draft_title = "Lunch on Friday?"
	s.asking = true
	_check(not await s.post_thread() and s.write_error.begins_with("Pick whom"), "Ask on, nobody picked")
	s.draft_ask.assign(["bob", "carol", "scout", "alice"])
	_check(not await s.post_thread() and s.write_error == "A thread asks at most 3 people.", "too many asked")
	s.draft_ask.assign(["bob"])
	s.draft_body = "Who is in? @carol too"
	_check(await s.post_thread(), "a new thread with an ask")
	_check(fb.log.filter(func(l: Array) -> bool: return l[0] == HTTPClient.METHOD_POST and l[1] == "/threads")[-1][2]
		== {"title": "Lunch on Friday?", "body": "Who is in? @carol too", "ask": ["bob"]}, "sent with its ask")
	_check(s.thread["title"] == "Lunch on Friday?" and s.thread_id == s.thread["id"], "the new thread is open")
	_check(s.draft_title.is_empty() and s.draft_body.is_empty() and s.draft_ask.is_empty() and not s.asking, "the drafts are cleared")
	s.draft_title = "No ask"
	s.draft_ask.assign(["bob"])
	_check(await s.post_thread(), "Ask off")
	_check(not (fb.log.filter(func(l: Array) -> bool: return l[1] == "/threads" and l[0] == HTTPClient.METHOD_POST)[-1][2] as Dictionary).has("ask"),
		"Ask off: the picked people are not sent")


func _drafts() -> void:
	var fb := FakeBoard.new(get_tree())
	var t := fb.add("bob", "A question", "", ["alice"])
	var other := fb.add("carol", "Another", "", [])
	var s := BoardState.new(fb.send)
	await s.load_info()
	s.draft_title = "Keep me"
	s.draft_body = "My long text"
	s.asking = true
	s.draft_ask.assign(["bob"])
	for f: Dictionary in [
		{"status": 429, "code": "rate_limited", "message": "Too many requests. Wait a moment.", "retry": 10, "says": "Too many"},
		{"status": 403, "code": "forbidden", "message": "Only members of this office can post.", "says": "Not allowed: Only members"},
		{"status": 401, "code": "unauthorized", "message": "Bad token.", "says": "You are signed out"},
		{"status": 0, "says": "Offline"},
		{"status": 413, "code": "too_large", "message": "x", "says": "This is too long"},
		{"status": 500, "code": "invalid", "message": "x", "says": "Something went wrong"},
	]:
		fb.fails = [f]
		_check(not await s.post_thread(), "%d: not posted" % f["status"])
		_check(s.draft_title == "Keep me" and s.draft_body == "My long text" and s.asking and s.draft_ask == ["bob"],
			"%d: the draft is kept" % f["status"])
		_check(s.write_error.begins_with(f["says"]) and s.busy.is_empty(), "%d: says %s (got %s)" % [f["status"], f["says"], s.write_error])
	await s.open_thread(t["id"])
	_check(s.write_error.is_empty(), "a thread opens without the last error")
	s.set_reply_draft("My answer")
	fb.fails = [{"status": 0}]
	_check(not await s.send_reply() and s.reply_draft() == "My answer" and s.write_error.begins_with("Offline"), "no answer: the reply is kept")
	await s.open_thread(other["id"])
	_check(s.reply_draft().is_empty(), "each thread has its own draft")
	await s.open_thread(t["id"])
	_check(s.reply_draft() == "My answer", "back in the thread, the draft is there")
	_check(await s.send_reply() and s.reply_draft().is_empty() and s.write_error.is_empty(), "then it lands, and the draft goes")
	fb.fails = [{"status": 403, "code": "forbidden", "message": "Only the asker, the people asked or an admin can resolve this thread."}]
	_check(not await s.set_resolved(true) and s.thread["state"] == "open" and s.write_error.begins_with("Not allowed: Only the asker"),
		"a refused resolve leaves the thread open, and says why")


func _count_and_events() -> void:
	var fb := FakeBoard.new(get_tree())
	for i in 3:
		fb.add("bob", "Ask %d" % i, "", ["alice"])
	fb.add("bob", "Not mine", "", ["carol"])
	var s := BoardState.new(fb.send)
	await s.load_info()
	var said := []
	var on_count := func(what: String) -> void:
		if what == "count":
			said.append(s.waiting)
	s.changed.connect(on_count)
	await s.count()
	_check(s.waiting == 3 and s.count_text() == "3" and fb.log[-1][1] == "/threads?filter=waiting&limit=100", "the count")
	await s.count()
	_check(said == [3], "a count that did not change says nothing (%s)" % [said])
	for i in 120:
		fb.add("bob", "More %d" % i, "", ["alice"])
	await s.count()
	_check(s.count_text() == "99+" and s.waiting_more, "99+ past the page")
	s.changed.disconnect(on_count)
	_check(BoardState.event_thread({"source": "board", "kind": "reply", "subject": {"kind": "thread", "ref": "board:t_0003"}}) == "t_0003",
		"a board event names its thread")
	_check(BoardState.event_thread({"source": "office-board", "subject": {"ref": "board:t_0001"}}) == "t_0001", "whatever the source is called")
	_check(BoardState.event_thread({"source": "board", "kind": "post"}) == "*", "a board event without a thread")
	_check(BoardState.event_thread({"source": "github", "subject": {"ref": "web#12"}}).is_empty()
		and BoardState.event_thread({"subject": "board:t_1"}).is_empty() and BoardState.event_thread({}).is_empty(), "other events are not the board's")


# --- the panel --------------------------------------------------------------------------------------------------

func _panel_list() -> void:
	var fb := FakeBoard.new(get_tree())
	for i in 45:
		fb.add("bob" if i % 2 else "carol", "Thread number %d" % i, "Text **%d**" % i, ["alice"] if i % 9 == 0 else [])
	var s := BoardState.new(fb.send)
	var p := BoardPanel.new()
	p.state = s
	p.setup("open")
	add_child(p)
	await _frames(4)
	_check(p.view == "list" and p.title == "📋  Board", "the panel opens on the list")
	var tabs := p.head.find_children("Filter_*", "Button", true, false)
	_check(tabs.map(func(b: Button) -> String: return b.name) == ["Filter_waiting", "Filter_mentions", "Filter_open", "Filter_all"],
		"the four filters (got %s)" % [tabs.map(func(b: Button) -> String: return b.name)])
	_check((_find(p.head, "Filter_open") as Button).button_pressed and _find(p.head, "NewThread") != null, "Open is on; New thread is there")
	_check(_rows(p).size() == 30, "a page of rows (%d)" % _rows(p).size())
	var hot := _rows(p).filter(func(r: Control) -> bool: return r.theme_type_variation == "RowHot")
	_check(hot.size() == 3 and hot.all(func(r: Control) -> bool: return _text(r).contains("Waiting on you")),
		"the rows that wait on me stand out (%d)" % hot.size())
	_check(_text(_rows(p)[0]).contains("Thread number 44") and _text(_rows(p)[0]).contains("no replies"), "a row: title and replies")
	(_find(p.body, "ShowMore") as Button).pressed.emit()
	await _frames(3)
	_check(_rows(p).size() == 45 and _find(p.body, "ShowMore") == null, "Show more: the rest (%d)" % _rows(p).size())
	(_find(p.head, "Filter_waiting") as Button).pressed.emit()
	await _frames(3)
	_check(_rows(p).size() == 5 and fb.log[-1][1].contains("filter=waiting"), "Waiting on me (%d)" % _rows(p).size())
	_check(_text(_find(p.head, "Filter_waiting")).ends_with("·  5"), "its tab says how many (%s)" % _text(_find(p.head, "Filter_waiting")))
	# a refusal: said plainly, with Try again
	fb.fails = [{"status": 429, "code": "rate_limited", "message": "Too many requests. Wait a moment."}]
	(_find(p.head, "Filter_all") as Button).pressed.emit()
	await _frames(3)
	var problem := _find(p.body, "Problem")
	_check(problem != null and _text(problem).contains("Too many requests. Wait a moment.") and _rows(p).is_empty(),
		"a refusal says why (%s)" % (_text(problem) if problem != null else "nothing"))
	(_find(problem, "TryAgain") as Button).pressed.emit()
	await _frames(3)
	_check(_find(p.body, "Problem") == null and _rows(p).size() == 30, "Try again")
	# a live board event: the list loads again, once for a burst
	var n := fb.log.size()
	fb.add("carol", "Arrived live", "", [])
	for i in 3:
		Feed.event_arrived.emit({"source": "board", "kind": "post", "subject": {"kind": "thread", "ref": "board:t_9999"}})
	await get_tree().create_timer(BoardPanel.LIVE_WAIT_S + 0.4).timeout
	var lists := Array(fb.paths(n)).filter(func(x: String) -> bool: return x.contains("filter=all"))
	_check(lists.size() == 1 and _text(_rows(p)[0]).contains("Arrived live"), "a board event: one reload (%s)" % [fb.paths(n)])
	Feed.event_arrived.emit({"source": "github", "kind": "merged", "subject": {"ref": "web#1"}})
	n = fb.log.size()
	await get_tree().create_timer(BoardPanel.LIVE_WAIT_S + 0.4).timeout
	_check(fb.log.size() == n, "other events load nothing")
	# the poll while it is open
	p._poll_at = 0.0
	await _frames(2)
	_check(fb.log.size() > n and Array(fb.paths(n)).any(func(x: String) -> bool: return x.contains("filter=all")), "a gentle poll while open")
	# a click (a press and a release in place) on a row opens its thread
	var row: Control = _rows(p)[0]
	_click(row)
	await _frames(3)
	_check(p.view == "thread" and s.thread.get("title", "") == "Arrived live", "a row opens its thread")
	# a drag on a row scrolls and opens nothing
	p.back_to_list()
	await _frames(3)
	_drag(_rows(p)[1])
	await _frames(2)
	_check(p.view == "list", "a drag opens nothing")
	# a finger that Android takes away opens nothing either: its swipe for Back starts as one
	_click(_rows(p)[1], true)
	await _frames(2)
	_check(p.view == "list", "a canceled press opens nothing")
	# an empty filter
	var empty := FakeBoard.new(get_tree())
	var s2 := BoardState.new(empty.send)
	var p2 := BoardPanel.new()
	p2.state = s2
	p2.setup("waiting")
	add_child(p2)
	await _frames(4)
	_check(_text(p2.body).contains("Nothing on the board waits on you."), "an empty filter says so (%s)" % _text(p2.body))
	p2.queue_free()
	p.queue_free()
	await _frames(1)


## Show more is under way when a live reload comes due: the reload waits for it, and the button works again after.
func _show_more_during_reload() -> void:
	var fb := FakeBoard.new(get_tree())
	for i in 70:
		fb.add("bob", "Thread %d" % i, "", [])
	var s := BoardState.new(fb.send)
	var p := BoardPanel.new()
	p.state = s
	p.setup("open")
	add_child(p)
	await _frames(4)
	Feed.changed.emit(PackedStringArray(["waits"]))   # someone's waits changed: the list loads again a moment later
	await get_tree().create_timer(BoardPanel.LIVE_WAIT_S - 0.3).timeout
	fb.wait_s = 0.6                                    # a slow connection: Show more is still under way then
	(_find(p.body, "ShowMore") as Button).pressed.emit()
	await get_tree().create_timer(3.0).timeout
	await _frames(2)
	var more := _find(p.body, "ShowMore") as Button
	_check(_rows(p).size() == 60 and s.pages == 2 and not s.list_loading, "Show more lands while a live reload is due (%d rows)" % _rows(p).size())
	_check(more != null and more.text == "Show more" and not more.disabled,
		"and Show more works again (%s)" % (("'%s', disabled %s" % [more.text, more.disabled]) if more != null else "no button"))
	p.queue_free()
	await _frames(1)


func _panel_thread() -> void:
	var fb := FakeBoard.new(get_tree())
	var long := "Start of a **long** post. " + "word ".repeat(2000) + "THE END"
	var t := fb.add("bob", "Ship the release?", long, ["alice"], 25)
	var other := fb.add("bob", "For Carol", "Hi [docs](https://docs.example.com/x) and [bad](javascript:alert(1)) [img]user://x.png[/img]", ["carol"])
	var s := BoardState.new(fb.send)
	var p := BoardPanel.new()
	p.state = s
	p.setup(t["id"])
	add_child(p)
	await _frames(3)
	_check(p.view == "thread" and p.title == "Ship the release?", "the panel opens on a thread")
	_check(p.subtitle.contains(WorldWords.name_in("Bob") + " asks " + WorldWords.name_in("Alice")) and p.subtitle.contains("25 replies"), "who asks whom, and the replies (%s)" % p.subtitle)
	_check(_posts(p).size() == 21, "the opening post and the newest 20 replies (%d)" % _posts(p).size())
	var earlier := _find(p.body, "ShowEarlier") as Button
	_check(earlier != null and earlier.text == "Show 5 earlier replies", "earlier replies on request (%s)" % (earlier.text if earlier else "none"))
	earlier.pressed.emit()
	await _frames(8)
	_check(_posts(p).size() == 26 and _find(p.body, "ShowEarlier") == null, "all of them (%d)" % _posts(p).size())
	var texts := p.body.find_children("Markdown", "RichTextLabel", true, false)
	_check(texts.size() == 26, "every post's text drawn, a few a frame (%d)" % texts.size())
	var opening := texts[0] as RichTextLabel
	_check(opening.get_parsed_text().length() <= BoardPanel.POST_CHARS and not opening.get_parsed_text().contains("THE END")
		and opening.text.contains("[b]long[/b]"), "a long post: its start, as Markdown")
	var whole := _find(_find(p.body, "Post_opening"), "ShowWhole") as Button
	_check(whole != null and whole.text.begins_with("Show the whole post"), "and Show the whole post")
	whole.pressed.emit()
	await _frames(2)
	_check((_find(_find(p.body, "Post_opening"), "Markdown") as RichTextLabel).get_parsed_text().ends_with("THE END"), "the whole post")
	# the reply box: Approve here (the thread asks me), Send once there are words
	var approve := _find(p.footer, "Approve") as Button
	var send := _find(p.footer, "Send") as Button
	var edit := _find(p.footer, "Reply") as TextEdit
	_check(approve.visible and send.disabled, "Approve shows (the thread asks me); Send waits for words")
	_check(_find(p.head, "OpenWeb") != null and (_find(p.head, "OpenWeb") as Button).tooltip_text.ends_with("/board/t/" + String(t["id"])),
		"Open on the web, through WebLink")
	edit.text = "Looks good to me."
	edit.text_changed.emit()
	_check(not send.disabled, "Send with words")
	send.pressed.emit()
	await _frames(3)
	_check(_posts(p).size() == 27 and edit.text.is_empty() and _text(_posts(p)[-1]).contains("Looks good to me."), "a reply, at the end")
	# a refusal keeps the words
	edit.text = "A second answer"
	edit.text_changed.emit()
	fb.fails = [{"status": 429, "code": "rate_limited", "message": "Too many requests. Wait a moment."}]
	send.pressed.emit()
	await _frames(3)
	var err := _find(p.footer, "WriteError") as Label
	_check(edit.text == "A second answer" and err.visible and err.text == "Too many requests. Wait a moment." and edit.editable,
		"a refused reply: said, and the words kept (%s)" % err.text)
	_check(_posts(p).size() == 27, "nothing added")
	# Approve, Resolve, Reopen
	var first: Control = _posts(p)[1]
	approve.pressed.emit()
	await _frames(3)
	_check(_text(_posts(p)[-1]).contains("Approved") and _posts(p)[-1].name.begins_with("Post_r_"), "Approve: the reply with its tag")
	_check(_posts(p)[1] == first, "the posts drawn stay; the new one is added")
	(_find(p.head, "Resolve") as Button).pressed.emit()
	await _frames(3)
	_check(s.thread["state"] == "resolved" and _find(p.head, "Reopen") != null and _text(p.head).contains("Resolved"), "Resolve")
	(_find(p.head, "Reopen") as Button).pressed.emit()
	await _frames(3)
	_check(s.thread["state"] == "open" and _find(p.head, "Resolve") != null, "Reopen")
	# a reply that comes from someone else while the thread is open
	fb.reply(t, "carol", "A live reply from Carol", false)
	Feed.event_arrived.emit({"source": "board", "kind": "reply", "subject": {"kind": "thread", "ref": "board:" + String(t["id"])}})
	await get_tree().create_timer(BoardPanel.LIVE_WAIT_S + 0.4).timeout
	await _frames(2)
	_check(_text(_posts(p)[-1]).contains("A live reply from Carol") and _posts(p)[1] == first, "a live reply is added at the end")
	# the Game Master's posts: its name and its mark in gold, which no person's name or badge draws
	var gm_card := p._post_card({"id": "gm1", "author": {"id": "_game_master", "name": "Game Master", "kind": "agent"},
		"body": "Ana completed **Court time**.", "created_at": "2030-01-07T09:00:00Z"}, false)
	var gm_name := _find(gm_card, "Author") as Label
	var gm_badge := _badges(gm_card)
	_check(gm_name.text == "Game Master" and gm_name.get_theme_color("font_color") == Ui.GOLD and not _text(gm_card).contains("🤖")
		and gm_badge.size() == 1 and gm_badge[0].star and gm_badge[0].text.is_empty() and gm_badge[0].colour == Ui.GOLD,
		"the Game Master's post: its name and its mark in gold (%s)" % _text(gm_card))
	var fake := p._post_card({"id": "x1", "author": {"id": "eve", "name": "★ Game Mastr", "kind": "human"}, "body": "Hi",
		"created_at": "2030-01-07T09:00:00Z"}, false)
	_check(_badges(fake)[0].text == "G" and not _badges(fake)[0].star and _badges(fake)[0].colour != Ui.GOLD
		and (_find(fake, "Author") as Label).get_theme_color("font_color") != Ui.GOLD,
		"a person whose name starts with ★: the badge has the name's first letter, in the person's colour, not the mark")
	gm_card.free()
	fake.free()
	# a reply that lost its text with a proof's activity says so, in the board's web page's words; an opening post
	# with no text (a deleted proof's) says nothing of it
	var blank := p._post_card({"id": "r9", "author": {"id": "runner", "name": "Runner", "kind": "agent", "owner": "bob"}, "body": "",
		"created_at": "2030-01-07T09:00:00Z"}, false)
	var gone := _find(blank, "Deleted") as Label
	_check(gone != null and gone.text == "Deleted with the proof's activity." and _find(blank, "Text") == null
		and _text(blank).contains("Runner"), "a blanked reply: its author, its time and the deleted words (%s)" % _text(blank))
	var bare := p._post_card({"id": "t9", "author": {"id": "bob", "name": "Bob", "kind": "human"}, "body": "",
		"created_at": "2030-01-07T09:00:00Z"}, true)
	_check(_find(bare, "Deleted") == null and not _text(bare).contains("Deleted with"), "an opening post with no text says nothing of a delete")
	blank.free()
	bare.free()
	# another thread: one that asks someone else; links and tags in a post
	p.open_thread(other["id"])
	await _frames(4)
	_check(not (_find(p.footer, "Approve") as Button).visible, "no Approve where the thread asks someone else")
	var md := (_find(_find(p.body, "Post_opening"), "Markdown") as RichTextLabel).text
	_check(md.contains("[url=https://docs.example.com/x]docs[/url]") and not md.contains("javascript") and not md.contains("[img]"),
		"a post's links: the web one only; tags stay text (%s)" % md)
	# Esc goes back to the list
	var esc := InputEventKey.new()
	esc.keycode = KEY_ESCAPE
	esc.pressed = true
	p._unhandled_input(esc)
	await _frames(3)
	_check(p.view == "list" and s.thread_id.is_empty(), "Esc: back to the threads")
	p.queue_free()
	await _frames(1)


## A slow reply to one thread lands after the person went on to another thread, where a draft waits: that thread's box
## and draft stay as they were.
func _reply_lands_elsewhere() -> void:
	var fb := FakeBoard.new(get_tree())
	var a := fb.add("bob", "Thread A", "", [])
	var b := fb.add("bob", "Thread B", "", [])
	var s := BoardState.new(fb.send)
	var p := BoardPanel.new()
	p.state = s
	p.setup(b["id"])
	add_child(p)
	await _frames(4)
	var edit := _find(p.footer, "Reply") as TextEdit
	edit.text = "Half an answer for B"
	edit.text_changed.emit()
	p.back_to_list()
	await _frames(3)
	p.open_thread(a["id"])
	await _frames(4)
	edit = _find(p.footer, "Reply") as TextEdit
	edit.text = "A quick answer for A"
	edit.text_changed.emit()
	fb.write_wait_s = 0.5          # the reply takes a moment
	(_find(p.footer, "Send") as Button).pressed.emit()
	await _frames(2)
	p.back_to_list()
	await _frames(3)
	p.open_thread(b["id"])
	await _frames(4)
	_check((_find(p.footer, "Reply") as TextEdit).text == "Half an answer for B", "thread B: its draft in its box")
	await get_tree().create_timer(0.8).timeout
	await _frames(2)
	_check((a["posts"] as Array).size() == 1 and not s.replies.has(a["id"]), "A's reply landed, and A's draft is gone")
	_check((_find(p.footer, "Reply") as TextEdit).text == "Half an answer for B" and s.replies.get(b["id"], "") == "Half an answer for B",
		"B's box and draft stay as they were (box '%s', draft '%s')" % [(_find(p.footer, "Reply") as TextEdit).text, s.replies.get(b["id"], "")])
	p.queue_free()
	await _frames(1)


## Long posts: no frame holds the app up while their text is drawn (each label gets its width before its text; a
## first layout at width 0 took 200 to 300 ms for 3,000 characters). Show earlier adds the earlier replies above the
## ones drawn and keeps those; Show the whole post draws 20,000 characters. Each case has its limit (SLOW_MS,
## SLOW_WHOLE_MS), and a shared test machine can stall a process for a moment by itself, so each case counts its
## best of up to TRIES tries, each with a new panel (before the fix every try was slow).
func _long_posts() -> void:
	var fb := FakeBoard.new(get_tree())
	var t := fb.add("bob", "A long thread", _prose(20000), [])
	for i in 60:
		fb.reply(t, "carol" if i % 2 else "bob", _prose(3000), false)
	var cases := ["opening the thread", "Show earlier (1)", "Show earlier (2)", "Show the whole post"]
	var limits: Array[float] = [SLOW_MS, SLOW_MS, SLOW_MS, SLOW_WHOLE_MS]
	var best: Array[float] = [INF, INF, INF, INF]
	var tries := PackedStringArray()
	for n in TRIES:
		var worst: Array[float] = await _long_posts_once(fb, t, n == 0)
		tries.append(", ".join(PackedStringArray(worst.map(func(ms: float) -> String: return "%.0f" % ms))))
		var fast := true
		for i in best.size():
			best[i] = minf(best[i], worst[i])
			fast = fast and best[i] < limits[i]
		if fast:
			break
	print("test_board: long posts, the longest frame in ms (opening, Show earlier twice, the whole post), try by try: ",
		"; ".join(tries))
	for i in cases.size():
		_check(best[i] < limits[i], "%s: no frame of %d ms or more (the longest %.0f ms, the best of %d tries)"
			% [cases[i], limits[i], best[i], tries.size()])


## One try of _long_posts, with a new panel: the longest frame of each case in ms. check: also check what it drew.
func _long_posts_once(fb: FakeBoard, t: Dictionary, check: bool) -> Array[float]:
	var worst: Array[float] = []
	var p := BoardPanel.new()
	p.state = BoardState.new(fb.send)
	p.setup(t["id"])
	var t0 := Time.get_ticks_usec()
	add_child(p)
	worst.append(await _settle(p, t0))
	if check:
		_check(_posts(p).size() == 21 and p.body.find_children("Markdown", "RichTextLabel", true, false).size() == 21,
			"60 replies of 3,000 characters: the opening post and the newest 20, drawn")
	var drawn := p.body.find_children("Markdown", "RichTextLabel", true, false)
	for k in 2:
		t0 = Time.get_ticks_usec()
		(_find(p.body, "ShowEarlier") as Button).pressed.emit()
		worst.append(await _settle(p, t0))
	if check:
		_check(_posts(p).size() == 61 and _find(p.body, "ShowEarlier") == null
			and p.body.find_children("Markdown", "RichTextLabel", true, false).size() == 61, "then all 60 replies, drawn")
		_check(_posts(p).map(func(c: Node) -> String: return String(c.name))
			== ["Post_opening"] + (t["posts"] as Array).map(func(r: Dictionary) -> String: return "Post_" + String(r["id"])),
			"in the thread's order")
		_check(drawn.all(func(rt: Variant) -> bool: return is_instance_valid(rt) and (rt as Node).is_inside_tree()),
			"the posts drawn before stay as they were")
	t0 = Time.get_ticks_usec()
	(_find(_find(p.body, "Post_opening"), "ShowWhole") as Button).pressed.emit()
	worst.append(await _settle(p, t0))
	if check:
		var opening := _find(_find(p.body, "Post_opening"), "Markdown") as RichTextLabel
		_check(opening != null and opening.get_parsed_text().length() > 19000, "Show the whole post: 20,000 characters")
	p.queue_free()
	await _frames(1)
	return worst


func _panel_new() -> void:
	var fb := FakeBoard.new(get_tree())
	fb.add("bob", "Old news", "", [])
	var s := BoardState.new(fb.send)
	var p := BoardPanel.new()
	p.state = s
	p.setup("new")
	add_child(p)
	await _frames(4)
	_check(p.view == "new", "New thread opens its form")
	var title := _find(p.body, "Title") as LineEdit
	var body := _find(p.body, "Body") as TextEdit
	var post := _find(p.footer, "Post") as Button
	_check(post.disabled, "Post waits for a title")
	title.text = "Lunch on Friday?"
	title.text_changed.emit(title.text)
	_check(not post.disabled, "a title: Post")
	# @-mentions: a menu of the office's people that writes @id
	var menu := _find(p.body, "Mention") as MenuButton
	var ids := p.mentionable()
	_check(not ids.is_empty() and "alice" not in ids and menu.get_popup().item_count == ids.size(), "a menu of people, not me (%s)" % [ids])
	body.text = "Who is in? "
	body.text_changed.emit()
	body.set_caret_column(body.text.length())
	menu.get_popup().id_pressed.emit(ids.find("carol"))
	_check(body.text == "Who is in? @carol " and s.draft_body == "Who is in? @carol ", "@carol written (%s)" % body.text)
	# Ask: the people the board lets me ask
	var ask := _find(p.body, "Ask") as CheckButton
	_check(not (_find(p.body, "AskWho") as Control).visible, "Ask is off at first")
	ask.button_pressed = true
	await _frames(1)
	var chips := _find(p.body, "AskWho").find_children("Ask_*", "Button", true, false).map(func(b: Button) -> String: return b.name)
	_check(chips == ["Ask_bob", "Ask_carol", "Ask_scout"], "Ask: whom (%s)" % [chips])
	(_find(p.body, "Ask_bob") as Button).button_pressed = true
	await _frames(1)
	_check(s.draft_ask == ["bob"] and (_find(p.body, "Ask_bob") as Button).text.begins_with("✅"), "Bob picked")
	# a refusal: said, and the draft kept, also after the panel closes
	fb.fails = [{"status": 403, "code": "forbidden", "message": "Only members of this office can post."}]
	post.pressed.emit()
	await _frames(3)
	var err := _find(p.footer, "WriteError") as Label
	_check(p.view == "new" and err.visible and err.text == "Not allowed: Only members of this office can post.", "a refused post says why (%s)" % err.text)
	_check(title.text == "Lunch on Friday?" and body.text == "Who is in? @carol " and s.draft_ask == ["bob"], "and keeps the draft")
	p.close()
	await get_tree().create_timer(0.3).timeout
	var p2 := BoardPanel.new()
	p2.state = s
	p2.setup("new")
	add_child(p2)
	await _frames(4)
	_check((_find(p2.body, "Title") as LineEdit).text == "Lunch on Friday?" and (_find(p2.body, "Body") as TextEdit).text == "Who is in? @carol "
		and (_find(p2.body, "Ask") as CheckButton).button_pressed and (_find(p2.body, "Ask_bob") as Button).button_pressed,
		"a new panel: the same draft")
	(_find(p2.footer, "Post") as Button).pressed.emit()
	await _frames(4)
	_check(p2.view == "thread" and s.thread.get("title", "") == "Lunch on Friday?" and (s.thread["ask"] as Array).size() == 1, "posted: the thread opens")
	_check(fb.log.filter(func(l: Array) -> bool: return l[0] == HTTPClient.METHOD_POST)[-1][2]
		== {"title": "Lunch on Friday?", "body": "Who is in? @carol", "ask": ["bob"]}, "sent with its ask")
	(_find(p2.head, "Back") as Button).pressed.emit()
	await _frames(3)
	_check(_text(_find(p2.head, "NewThread")) == "✏️  New thread", "no draft left")
	# Cancel keeps a draft
	p2.compose()
	await _frames(1)
	var t2 := _find(p2.body, "Title") as LineEdit
	t2.text = "Half an idea"
	t2.text_changed.emit(t2.text)
	_button(p2.footer, "Cancel").pressed.emit()
	await _frames(3)
	_check(p2.view == "list" and _text(_find(p2.head, "NewThread")).ends_with("(draft)"), "Cancel: the draft stays for later")
	p2.queue_free()
	await _frames(1)


func _phone() -> void:
	Layout.force(true)
	var fb := FakeBoard.new(get_tree())
	var t := fb.add("bob", "A question from the phone layout", "Some **text** to read.", ["alice"], 2)
	var s := BoardState.new(fb.send)
	var p := BoardPanel.new()
	p.state = s
	add_child(p)
	await _frames(5)
	var vp := get_viewport().get_visible_rect().size
	_check(is_equal_approx(p.frame.size.x, vp.x) and p.frame.position == Vector2.ZERO, "phone: the board takes the screen")
	_check(p.frame.size.y <= vp.y + 1.0, "phone: no taller than the screen (%s)" % p.frame.size)
	var tops := {}
	for f: String in BoardState.FILTERS:
		var fbtn := _find(p.footer, "Filter_" + f) as Button
		if fbtn != null:
			tops[fbtn.get_global_rect().position.y] = true
	_check(tops.size() == 1 and _text(_find(p.footer, "Filter_waiting")).begins_with("⏳ Waiting"), "phone: the four filters on one line at the bottom, short (%s)" % [tops.keys()])
	_check(_find(p.footer, "NewThread") != null and _find(p.head, "NewThread") == null and _find(p.head, "Filters") == null, "phone: New thread across the bottom too")
	p.open_thread(t["id"])
	await _frames(5)
	_check(_find(p.head, "ThreadBar") is HFlowContainer, "phone: the thread's buttons wrap")
	var rt := _find(p.body, "Markdown") as RichTextLabel
	_check(rt != null and not rt.selection_enabled, "phone: a drag on a post scrolls")
	_check(p.frame.size.y <= vp.y + 1.0, "phone: the reply box fits (%s)" % p.frame.size)
	p.queue_free()
	await _frames(1)
	Layout.force(false)


func _hud() -> void:
	var fb := FakeBoard.new(get_tree())
	fb.add("bob", "First ask", "", ["alice"])
	fb.add("carol", "Second ask", "", ["alice"])
	var hud := Hud.new()
	add_child(hud)
	await _frames(3)
	_check(not hud._board_btn.visible and hud.board == null, "an office without a board: no Board button")
	hud.open_panel("board")
	_check(hud.panel_kind().is_empty(), "and no board panel")
	hud.set_board(BoardState.new(fb.send))
	await _frames(3)
	_check(hud._board_btn.visible and hud._board_btn.text == "📋  Board  ·  2", "the Board button, with what waits on me (%s)" % hud._board_btn.text)
	var o := InputEventKey.new()
	o.keycode = KEY_O
	o.pressed = true
	hud._unhandled_input(o)
	await _frames(4)
	_check(hud.panel_kind() == "board" and hud._panel is BoardPanel and (hud._panel as BoardPanel).state == hud.board, "O opens the board")
	_check((_find(hud._panel.head, "Filter_waiting") as Button).button_pressed, "on Waiting on me, since something waits")
	hud._unhandled_input(o)
	await get_tree().create_timer(0.3).timeout
	_check(hud.panel_kind().is_empty(), "O again closes it")
	hud.open_panel("menu")
	await _frames(3)
	_check(_text(hud._panel.body).contains("📋  Board  ·  2 waiting on you"), "the menu's row")
	hud.close_panel()
	fb.add("carol", "Third ask", "", ["alice"])
	Feed.event_arrived.emit({"source": "board", "kind": "ask", "subject": {"kind": "thread", "ref": "board:t_0003"}})
	await get_tree().create_timer(Hud.BOARD_WAIT_S + 0.4).timeout
	await _frames(2)
	_check(hud._board_btn.text == "📋  Board  ·  3", "a board event: the count again (%s)" % hud._board_btn.text)
	hud.set_tv(true)
	_check(not hud._board_btn.visible, "TV mode: no Board button")
	hud.set_tv(false)
	_check(hud._board_btn.visible, "back from TV mode")
	hud.queue_free()
	await _frames(1)


## Answers that break the board's schema: null, a number, a list or a dictionary where the board sends text, a field
## missing; in the board's info, its people and limits, a list, a thread, its people, what the viewer may do and its
## posts. The panel draws what it can (the row, the opening post) and never stops in the middle: no script error.
func _odd_answers() -> void:
	const GONE := "<gone>"
	var odd: Array = [null, 5, 1.5, true, "text", [], [1, "a", null, {}], {}, {"id": 7}, {"id": null, "name": null}, GONE]
	var with := func(base: Dictionary, key: String, v: Variant) -> Dictionary:
		var d := base.duplicate(true)
		if v is String and v == GONE:
			d.erase(key)
		else:
			d[key] = v
		return d
	var said := func(v: Variant) -> String:
		return "missing" if v is String and v == GONE else JSON.stringify(v)
	var alice := {"id": "alice", "name": "Alice Example", "kind": "human"}
	var bob := {"id": "bob", "name": "Bob Example", "kind": "human"}
	var info := {"office": "Test Office", "me": alice, "can_read": true, "people": [bob],
		"limits": {"title": 200, "thread": 20000, "reply": 10000, "ask": 3}}
	var post := {"id": "r_1", "author": bob, "body": "A reply", "approve": false, "created_at": "2026-01-01T00:01:00Z"}
	var thread := {"id": "t_1", "title": "A thread", "state": "open", "author": bob, "ask": [alice], "waiting_on": [alice],
		"replies": 1, "created_at": "2026-01-01T00:00:00Z", "updated_at": "2026-01-01T00:01:00Z",
		"url": "https://office.example.com/board/t/t_1", "body": "Hello **there**", "posts": [post],
		"can": {"reply": true, "approve": true, "resolve": true}}
	var page := func(t: Variant) -> Dictionary:
		return {"threads": [t], "next": null}
	# [what, info, list, thread, what must show: "both" (the row and the opening post), "row", "post" or ""]
	var cases: Array = []
	for v: Variant in odd:
		if not (v is String and v == GONE):
			cases.append(["the info is " + said.call(v), v, page.call(thread), thread, "post"])
			cases.append(["the list is " + said.call(v), info, v, thread, "post"])
			cases.append(["the list's threads are " + said.call(v), info, {"threads": v, "next": null}, thread, "post"])
			cases.append(["the thread is " + said.call(v), info, page.call(thread), v, "row"])
			var people := info.duplicate(true)
			people["people"] = [v, bob]
			cases.append(["info.people[0] is " + said.call(v), people, page.call(thread), thread, "both"])
		cases.append(["the list's next is " + said.call(v), info, with.call(page.call(thread), "next", v), thread, "both"])
		for k: String in ["office", "me", "can_read", "people", "limits"]:
			cases.append(["info.%s is %s" % [k, said.call(v)], with.call(info, k, v), page.call(thread), thread, "both"])
		for k: String in ["title", "thread", "reply", "ask"]:
			var limits := info.duplicate(true)
			limits["limits"] = with.call(info["limits"], k, v)
			cases.append(["limits.%s is %s" % [k, said.call(v)], limits, page.call(thread), thread, "both"])
		for k: String in ["id", "name", "kind", "owner"]:
			var who: Dictionary = with.call(bob, k, v)
			var t: Dictionary = thread.duplicate(true)
			t["author"] = who
			t["ask"] = [who]
			t["waiting_on"] = [who]
			t["state"] = "resolved"
			t["resolved_by"] = who
			t["posts"] = [with.call(post, "author", who)]
			var i := info.duplicate(true)
			i["people"] = [who]
			cases.append(["a person's %s is %s" % [k, said.call(v)], i, page.call(t), t, "both"])
		for k: String in ["reply", "approve", "resolve"]:
			var t: Dictionary = with.call(thread, "can", with.call(thread["can"], k, v))
			cases.append(["can.%s is %s" % [k, said.call(v)], info, page.call(t), t, "both"])
		for k: String in ["id", "title", "state", "author", "ask", "waiting_on", "replies", "created_at", "updated_at", "url", "body",
				"posts", "can", "resolved_by"]:
			var t: Dictionary = with.call(thread, k, v)
			cases.append(["thread.%s is %s" % [k, said.call(v)], info, page.call(t), t, "" if k == "id" else "both"])
		for k: String in ["id", "author", "body", "approve", "created_at"]:
			var t: Dictionary = with.call(thread, "posts", [with.call(post, k, v)])
			cases.append(["post.%s is %s" % [k, said.call(v)], info, page.call(t), t, "both"])
	var answers := {"info": info, "list": page.call(thread), "thread": thread}
	var send := func(method: int, path: String, _body: Variant) -> Dictionary:
		var at := path.get_slice("?", 0)
		var data: Variant = answers["info"] if at.is_empty() else (answers["list"] if at == "/threads" and method == HTTPClient.METHOD_GET
			else answers["thread"])
		return BoardApi.result({"ok": true, "status": 200, "data": data, "headers": PackedStringArray()})
	var s := BoardState.new(send)
	var p := BoardPanel.new()
	p.state = s
	p.setup("open")
	add_child(p)
	await _frames(3)
	var errors := ErrorLog.new()
	OS.add_logger(errors)
	var missed := PackedStringArray()
	for c: Array in cases:
		answers["info"] = c[1]
		answers["list"] = c[2]
		answers["thread"] = c[3]
		var before := errors.seen().size()
		s.info = {}
		await s.load_info()
		await p.show_filter("open")
		var row := _find(p.body, "Thread_t_1") != null
		await p.open_thread("t_1")
		await _frames(2)
		var opening := _find(p.body, "Post_opening") != null
		p.back_to_list()
		await s.set_filter("waiting")
		await _frames(1)
		var new_errors := errors.seen().slice(before)
		var want := String(c[4])
		if not new_errors.is_empty() or (want in ["both", "row"] and not row) or (want in ["both", "post"] and not opening):
			missed.append("%s: %s" % [c[0], new_errors[0] if not new_errors.is_empty() else "row %s, opening post %s" % [row, opening]])
	OS.remove_logger(errors)
	_check(missed.is_empty(), "%d odd answers drawn without a script error, the row and the opening post there (%d not: %s)"
		% [cases.size(), missed.size(), "; ".join(missed.slice(0, 6))])
	p.queue_free()
	await _frames(1)


# --- helpers ---------------------------------------------------------------------------------------------------

func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		printerr("FAIL ", what)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


## The longest frame in ms from `t0` until the panel has drawn every post's text (and three frames more).
func _settle(p: BoardPanel, t0: int) -> float:
	var worst := 0.0
	var last := t0
	var quiet := 0
	for i in 3000:
		await get_tree().process_frame
		var now := Time.get_ticks_usec()
		worst = maxf(worst, (now - last) / 1000.0)
		last = now
		quiet = quiet + 1 if p._queue.is_empty() else 0
		if quiet >= 3 and i >= 4:
			break
	return worst


## `n` characters of plain words, in sentences.
static func _prose(n: int) -> String:
	var words := ["release", "the", "build", "is", "green", "and", "we", "ship", "on", "Friday", "after", "review"]
	var out := PackedStringArray()
	var size := 0
	var i := 0
	while size < n:
		var w: String = words[i % words.size()] + (". " if i % 9 == 8 else " ")
		out.append(w)
		size += w.length()
		i += 1
	return "".join(out).left(n)


func _find(root: Node, name: String) -> Node:
	return root.find_child(name, true, false) if root != null else null


func _button(root: Node, text: String) -> Button:
	for b in root.find_children("*", "Button", true, false):
		if (b as Button).text == text:
			return b
	return null


func _rows(p: BoardPanel) -> Array:
	return p.body.find_children("Thread_*", "PanelContainer", true, false)


func _badges(n: Node) -> Array[HexBadge]:
	var out: Array[HexBadge] = []
	for c in n.find_children("*", "", true, false):
		if c is HexBadge:
			out.append(c as HexBadge)
	return out


func _posts(p: BoardPanel) -> Array:
	return p.body.find_children("Post_*", "PanelContainer", true, false)


## The words in a node and under it (labels, buttons, rich text).
func _text(n: Node) -> String:
	if n == null:
		return ""
	var out := PackedStringArray()
	for c in [n] + n.find_children("*", "", true, false):
		if c is Label:
			out.append((c as Label).text)
		elif c is Button:
			out.append((c as Button).text)
		elif c is RichTextLabel:
			out.append((c as RichTextLabel).get_parsed_text())
	return " ".join(out)


func _click(c: Control, canceled := false) -> void:
	var at := c.get_global_rect().get_center()
	for down: bool in [true, false]:
		var mb := InputEventMouseButton.new()
		mb.button_index = MOUSE_BUTTON_LEFT
		mb.pressed = down
		mb.canceled = canceled and not down
		if canceled:
			mb.device = InputEvent.DEVICE_ID_EMULATION   # a finger's: a mouse is never taken away
		mb.position = at
		mb.global_position = at
		c.gui_input.emit(mb)


func _drag(c: Control) -> void:
	var at := c.get_global_rect().get_center()
	for i in 2:
		var mb := InputEventMouseButton.new()
		mb.button_index = MOUSE_BUTTON_LEFT
		mb.pressed = i == 0
		mb.device = InputEvent.DEVICE_ID_EMULATION   # a finger's: a mouse opens a row as its button goes down
		mb.global_position = at + Vector2(0, 40.0 * i)
		mb.position = mb.global_position
		c.gui_input.emit(mb)
