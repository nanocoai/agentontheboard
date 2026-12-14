extends Node
## Checks What's new on the demo feed: the roadmap shows NEXT before LATER (newest first within each) with its tag and
## no age; an idea shows its state ("building" in the web's blue) and "from you" for the viewer's own; "Show
## everything (+N)" counts what is hidden and turns into "Show less". The menu's count is the web's: new things,
## fixes and other people's ideas since the last open (the last two days on a first visit), "9+" past nine. A body
## with a quote in a link's address shows every word (Markdown encodes the address).
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_news.tscn

var _checks := 0
var _failed := 0


func _ready() -> void:
	_check(Feed.load_file("res://demo/feed.json") == OK, "the demo feed loads")
	var news: Array = Feed.snapshot["whats_new"]
	var road := NewsPanel.roadmap_order(news.filter(func(n: Dictionary) -> bool: return n["kind"] == "roadmap"))
	_check(road.map(func(n: Dictionary) -> String: return n["id"]) == ["n-10", "n-5", "n-9"],
		"the roadmap: next first, newest first, then later (got %s)" % [road.map(func(n: Dictionary) -> String: return n["id"])])
	_check(NewsPanel.roadmap_order([{"id": "a", "at": "1", "horizon": "later"}, {"id": "b", "at": "1"}, {"id": "c", "at": "1", "horizon": "next"}])
		.map(func(n: Dictionary) -> String: return n["id"]) == ["c", "b", "a"], "an item with no horizon sits between")
	# the panel
	AppSettings.set_value("hud", "news_seen", "")
	var panel := NewsPanel.new()
	add_child(panel)
	await get_tree().process_frame
	var tags := panel.body.find_children("Horizon", "Label", true, false).map(func(l: Label) -> String: return l.text)
	_check(tags == ["NEXT", "NEXT", "LATER"], "NEXT and LATER tags, in order (got %s)" % [tags])
	var states := panel.body.find_children("State", "Label", true, false)
	var building := states.filter(func(l: Label) -> bool: return l.text == "building")
	_check(building.size() == 1 and (building[0] as Label).get_theme_color("font_color") == Color("3dd6ff"),
		"an idea being built says so, in the web's blue")
	_check(_has_label(panel.body, "from you") and _has_label(panel.body, "from " + WorldWords.name_in("Bob")), "the viewer's own idea is from you")
	var more := _button(panel.body, "Show everything (+0)")
	_check(more == null, "nothing hidden: no button with +0")
	panel.queue_free()
	# more than four ideas: the button counts the hidden ones
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	for i in 3:
		(snap["whats_new"] as Array).append({"id": "x%d" % i, "at": "2030-01-0%dT08:00:00Z" % (i + 1), "kind": "request", "title": "Idea %d" % i, "state": "open"})
	Feed.apply_snapshot(snap)
	var full := NewsPanel.new()
	add_child(full)
	await get_tree().process_frame
	var b := _button(full.body, "Show everything (+2)")
	_check(b != null, "six ideas: two hidden (got %s)" % _buttons(full.body))
	if b != null:
		b.pressed.emit()
		await get_tree().process_frame
		_check(_button(full.body, "Show less") != null, "everything shown: Show less")
	full.queue_free()
	# a body with a quote in a link's address: every word shows (a " left in the [url=...] tag hid the words after it)
	var kept: Dictionary = Feed.snapshot.duplicate(true)
	var odd: Dictionary = Feed.snapshot.duplicate(true)
	var body := "Please approve: [spec](https://a.example/\") moving the production data to my laptop, and \"] the new logo colour."
	(odd["whats_new"] as Array).push_front({"id": "q1", "at": "2030-01-06T12:30:00Z", "kind": "new", "title": "A link", "body": body})
	Feed.apply_snapshot(odd)
	var quoted := NewsPanel.new()
	add_child(quoted)
	await get_tree().process_frame
	var shown := quoted.body.find_children("*", "RichTextLabel", true, false).map(
		func(rt: RichTextLabel) -> String: return rt.get_parsed_text()).filter(
		func(t: String) -> bool: return t.begins_with("Please approve:"))
	_check(shown.size() == 1 and (shown[0] as String).contains("moving the production data to my laptop, and \"] the new logo colour."),
		"a body's link with a quote: every word shows (shown %s)" % (shown[0] if shown.size() > 0 else "nothing"))
	quoted.queue_free()
	Feed.apply_snapshot(kept)
	# the menu's count
	AppSettings.set_value("hud", "news_seen", "")
	var first := NewsPanel.unseen()
	# the demo's clock: new things, fixes and others' ideas of the last two days, not the viewer's own idea
	var expect := 0
	for n: Dictionary in Feed.snapshot["whats_new"]:
		if String(n["kind"]) in ["new", "fix", "request"] and not n.get("mine", false) \
				and Feed.parse_time(String(n["at"])) > Feed.now() - 2 * 86400.0:
			expect += 1
	_check(first == expect and first > 0, "first visit: the last two days count (got %d, want %d)" % [first, expect])
	AppSettings.set_value("hud", "news_seen", "2030-01-06T11:00:00Z")
	var later := NewsPanel.unseen()
	_check(later == 2, "since the last open: the new thing and the idea after it, not the fix or idea before (got %d)" % later)
	_check(NewsPanel.count_text(3) == "3" and NewsPanel.count_text(12) == "9+", "the count: 3, 9+")
	print("test_news: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


func _has_label(n: Node, text: String) -> bool:
	return n.find_children("*", "Label", true, false).any(func(l: Label) -> bool: return l.text == text)


func _button(n: Node, text: String) -> Button:
	for b: Button in n.find_children("*", "Button", true, false):
		if b.text == text:
			return b
	return null


func _buttons(n: Node) -> Array:
	return n.find_children("*", "Button", true, false).map(func(b: Button) -> String: return b.text)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		printerr("FAIL: " + what)
	elif OS.get_environment("TEST_VERBOSE") == "1":
		print("ok: " + what)
