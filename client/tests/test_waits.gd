extends Node
## Checks the asks' panels on the demo feed: every ask in the waits list has "Open thread ↗", whether the viewer can
## answer it here or not, and the reply bar in the row adds no second one; an ask without a thread has none. An
## opened ask shows what the asker added later ("Later · … ago", as markdown) and links its refs where the feed says
## they go; one the viewer cannot answer here opens its thread from the footer.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_waits.tscn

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
	print("test_waits: %s" % ("ok" if _failed == 0 else "%d failed" % _failed))
	get_tree().quit(1 if _failed else 0)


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
	if not ok:
		_failed += 1
		printerr("FAIL: " + what)
	elif OS.get_environment("TEST_VERBOSE") == "1":
		print("ok: " + what)
