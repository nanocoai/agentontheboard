extends Node
## Checks the asks' panels on the demo feed: every ask in the waits list has "Open thread ↗", whether the viewer can
## answer it here or not, and the reply bar in the row adds no second one; an ask without a thread has none. An
## opened ask shows what the asker added later ("Later · … ago", as markdown) and links its refs where the feed says
## they go; one the viewer cannot answer here opens its thread from the footer. A thread, a subject's page or a link
## that is no web address (javascript:, file:, a custom app's scheme) shows no link anywhere (WebLink). A board ask whose
## words have a quote in a link's address shows every word (Markdown encodes the address). A name in the list's words is
## only a name: one with a percent sign is no format, and a right-to-left one is isolated from the words around it.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_waits.tscn

var _checks := 0
var _failed := 0


func _ready() -> void:
	_check(Feed.load_file("res://demo/feed.json") == OK, "the demo feed loads")
	var base: Dictionary = Feed.snapshot.duplicate(true)
	# the list
	var list := WaitsPanel.new()
	list.setup("alice")
	add_child(list)
	await get_tree().process_frame
	var opens := list.body.find_children("OpenThread", "Button", true, false)
	_check(opens.size() == 2, "both asks on alice have Open thread ↗ (got %d)" % opens.size())
	_check(_count(list.body, "Open thread ↗") == 2, "once each: the reply bar in the row has none of its own (got %d)"
		% _count(list.body, "Open thread ↗"))
	_check(_count(list.body, "👍  Yes") == 1, "the ask alice can answer here still has its reply bar")
	_check(opens.all(func(b: Button) -> bool: return b.tooltip_text.begins_with("https://example.com/board/t-")),
		"each goes to its own thread")
	var snap: Dictionary = base.duplicate(true)
	(snap["waits"][1]["subject"] as Dictionary).erase("url")
	Feed.apply_snapshot(snap)
	list.rebuild()
	_check(list.body.find_children("OpenThread", "Button", true, false).size() == 1, "an ask without a thread: no link")
	list.queue_free()
	Feed.apply_snapshot(base.duplicate(true))
	# an opened ask alice can answer here
	var sheet := WaitSheet.new()
	sheet.setup("w-77")
	add_child(sheet)
	await get_tree().process_frame
	var later := sheet.body.find_children("FollowUp", "", true, false)
	_check(later.size() == 1 and _text(later[0]).begins_with("Later · ") and _text(later[0]).contains(" ago"),
		"what the asker added later, with when (got %s)" % (_text(later[0]) if later.size() > 0 else "nothing"))
	var rich := later[0].find_children("*", "RichTextLabel", true, false) if later.size() > 0 else []
	_check(rich.size() == 1 and (rich[0] as RichTextLabel).text.contains("[code]docs/release-notes.md[/code]"),
		"its words as markdown (got %s)" % ((rich[0] as RichTextLabel).text if rich.size() > 0 else "nothing"))
	var chip := _button(sheet.body, "web#412 ↗")
	_check(chip != null and chip.tooltip_text == "https://example.com/org/web/pull/412", "a ref links where the feed says")
	_check(_count(sheet.footer, "👍  Yes") == 1 and _count(sheet.footer, "Open thread ↗") == 1,
		"the big reply bar, with its thread link")
	sheet.queue_free()
	# one alice can answer only at its source
	var other := WaitSheet.new()
	other.setup("w-78")
	add_child(other)
	await get_tree().process_frame
	_check(other.body.find_children("FollowUp", "", true, false).size() == 1, "its later words too")
	var foot := _button(other.footer, "Open the thread ↗")
	_check(foot != null and foot.tooltip_text.is_empty() and _count(other.footer, "👍  Yes") == 0,
		"no reply bar: the footer opens the thread")
	other.queue_free()
	await _quoted_links()
	Feed.apply_snapshot(base.duplicate(true))
	await _names()
	Feed.apply_snapshot(base.duplicate(true))
	await _not_web()
	Feed.apply_snapshot(base.duplicate(true))
	print("test_waits: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


# the office's addresses that are no web addresses: on the web OS.shell_open is window.open, so a javascript: thread
# would run in the app's page after one click
func _not_web() -> void:
	var bad: Dictionary = Feed.snapshot.duplicate(true)
	for w: Dictionary in bad["waits"]:
		if w.get("reply") is Dictionary:
			(w["reply"] as Dictionary)["thread_url"] = "javascript:alert(document.cookie)"
		if w.get("subject") is Dictionary:
			(w["subject"] as Dictionary)["url"] = "file:///etc/passwd"
		w["links"] = [{"ref": "web#412", "url": "vscode://file/etc/hosts"}]
		w["refs"] = ["web#412", "agentoffice://connect?office=https://evil.example.com"]
	Feed.apply_snapshot(bad)
	var list := WaitsPanel.new()
	list.setup("alice")
	add_child(list)
	await get_tree().process_frame
	_check(list.body.find_children("OpenThread", "Button", true, false).is_empty(),
		"javascript: and file: threads: no Open thread ↗ in the list")
	list.queue_free()
	for id in ["w-77", "w-78"]:
		var sheet := WaitSheet.new()
		sheet.setup(id)
		add_child(sheet)
		await get_tree().process_frame
		var links := sheet.find_children("*", "Button", true, false).filter(func(b: Button) -> bool:
			return b.text.contains("↗") or ["javascript:", "file:", "vscode:", "agentoffice:"].any(
				func(scheme: String) -> bool: return b.tooltip_text.contains(scheme)))
		_check(links.is_empty(), "%s: no link opens javascript:, file: or a custom scheme (got %s)"
			% [id, ", ".join(links.map(func(b: Button) -> String: return b.text))])
		sheet.queue_free()


## Names in the list's words: someone's with a percent sign (the line under the title counted with a broken format:
## "%d waiting on ..." showed as it is), and the viewer's own, right to left, before "(you)" in the "Viewing" menu.
func _names() -> void:
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	for p: Dictionary in snap["people"]:
		if p["id"] == "bob":
			p["name"] = "דנה%d לוי"
		elif p["id"] == "alice":
			p["name"] = "שרה כהן"
	Feed.apply_snapshot(snap)
	var list := WaitsPanel.new()
	list.setup("bob")
	add_child(list)
	await get_tree().process_frame
	var who := WorldWords.name_in("דנה%d")
	_check(list.subtitle == WorldWords.sentence("%d waiting on %s · %s waits on %d" % [list_size("bob"), who, who, Feed.waits_by("bob").size()]),
		"the counts of someone whose name has a percent sign (got %s)" % list.subtitle.c_escape())
	var menu := list.body.find_children("*", "OptionButton", true, false)[0] as OptionButton
	var items := range(menu.item_count).map(func(i: int) -> String: return menu.get_item_text(i))
	_check(items.has(WorldWords.sentence(WorldWords.name_in("שרה כהן") + "  (you)")) and items.has("דנה%d לוי"),
		"the menu: the viewer's name isolated before \"(you)\", another's as it is (got %s)" % [items.map(func(t: String) -> String: return t.c_escape())])
	list.queue_free()


## How many asks wait on someone in the feed.
func list_size(id: String) -> int:
	return Feed.snapshot["waits"].filter(func(w: Dictionary) -> bool: return id in w.get("to", [])).size()


## The demo's board ask with a quote in a link's address, in the thread's opening post (the ask's text) and in what
## the asker added later: every word shows, right above the reply bar. A " or ' left in the [url=...] tag hid the words
## after the link, up to the next quote: "Please approve:  the new logo colour."
func _quoted_links() -> void:
	var q := "\""
	var post := "Please approve: [spec](https://a.example/" + q + ") moving the production data to my laptop, and " + q + "] the new logo colour."
	var later := "Also https://a.example/it's here and [the plan](https://b.example/p'q) before 'Friday' ends] today."
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	for w: Dictionary in snap["waits"]:
		if w["id"] == "w-77":
			w["full_text"] = post
			w["follow_ups"] = [{"at": "2030-01-06T10:00:00Z", "text": later}]
	Feed.apply_snapshot(snap)
	var sheet := WaitSheet.new()
	sheet.setup("w-77")
	add_child(sheet)
	await get_tree().process_frame
	var shown := sheet.body.find_children("*", "RichTextLabel", true, false).map(
		func(rt: RichTextLabel) -> String: return rt.get_parsed_text())
	_check(shown.size() == 2 and _all_words(_post_words(post), shown[0]),
		"the ask's text: every word shows (shown %s)" % (shown[0] if shown.size() > 0 else "nothing"))
	_check(shown.size() == 2 and _all_words(_post_words(later), shown[1]),
		"what the asker added later: every word shows (shown %s)" % (shown[1] if shown.size() > 1 else "nothing"))
	_check(_count(sheet.footer, "👍  Yes") == 1, "with the reply bar under it")
	sheet.queue_free()


## The words of a text as people should see them: a link, [label](address), as its label (as test_board_markdown).
func _post_words(text: String) -> PackedStringArray:
	var link := RegEx.create_from_string("!?\\[([^\\]\\n]*)\\]\\((?:[^()\\s]|\\([^()\\s]*\\))*\\)")
	return link.sub(text, "$1", true).split(" ", false)


## Whether every word shows, in order.
func _all_words(words: PackedStringArray, shown: String) -> bool:
	var at := 0
	for w in words:
		at = shown.find(w, at)
		if at < 0:
			return false
		at += w.length()
	return true


func _count(n: Node, text: String) -> int:
	return n.find_children("*", "Button", true, false).filter(func(b: Button) -> bool: return b.text == text).size()


func _button(n: Node, text: String) -> Button:
	for b: Button in n.find_children("*", "Button", true, false):
		if b.text == text:
			return b
	return null


func _text(n: Node) -> String:
	var out := PackedStringArray()
	for c in n.find_children("*", "Label", true, false):
		out.append((c as Label).text)
	return " ".join(out)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		printerr("FAIL: " + what)
	elif OS.get_environment("TEST_VERBOSE") == "1":
		print("ok: " + what)
