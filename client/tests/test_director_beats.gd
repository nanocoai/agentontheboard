extends Node
## Checks Feed.feature() defaults/overrides, Feed.beats(), OfficeDirector._clean_lines(), and
## OfficeDirector.select_due_beats() scheduling, ordering, deduplication and stale-window skipping. And what a server
## may get wrong: a line with new lines, tabs or separators says one line (the shared rule for sentences,
## WorldWords.sentence_line; before, a line of ten lines made a bubble of ten), and it keeps a direction mark (a
## Hebrew line with a Latin word needs one) but loses an override or an isolate; a beat whose play_at is not a time is
## dropped, without the engine's error (before, it stayed and printed one at each look, twice a second), and a time
## with a small t reads as with a T (before, as midnight); a list of 150 beats is read as its first 100; a flag that
## is not true or false reads as its default, with one warning and no script error (before: a script error each time
## it was read, 1,346 in 10 s); a field that is not text (a number, null) reads as none, with no script error (before,
## one such beat stopped every beat, with a script error twice a second). The checks read the results with get(), so
## a client without these fixes fails them and still comes to the end.

const LogCount := preload("res://tests/log_count.gd")

var _checks := 0
var _failed := 0


func _eq(got: Variant, want: Variant, what: String) -> void:
	_checks += 1
	if typeof(got) != typeof(want) or got != want:
		_failed += 1
		printerr("FAIL %s: got %s, want %s" % [what, var_to_str(got), var_to_str(want)])


func _ready() -> void:
	# 1. Feature flag defaults (true when absent) and explicit false overrides
	Feed.apply_snapshot({
		"spec": "agent-office-feed/0.1",
		"generated_at": "2026-12-09T12:00:00Z",
		"office": {"id": "o1", "name": "Test", "layout": {"ref": "default:studio"}, "features": {}},
		"people": [],
	})
	_eq(Feed.feature("ambient_banter", true), true, "ambient_banter defaults true")
	_eq(Feed.feature("idle_trips", true), true, "idle_trips defaults true")
	_eq(Feed.beats().size(), 0, "empty beats when absent")

	Feed.apply_snapshot({
		"spec": "agent-office-feed/0.1",
		"generated_at": "2026-12-09T12:00:00Z",
		"office": {
			"id": "o2",
			"name": "Lab",
			"layout": {"ref": "default:studio"},
			"features": {"ambient_banter": false, "idle_trips": false},
		},
		"people": [],
		"beats": [
			{"id": "b-stale", "play_at": "2026-12-09T11:58:00Z", "scene": "talk", "actor": "a"},
			{"id": "b-due-2", "play_at": "2026-12-09T11:59:55Z", "scene": "visit", "actor": "a", "target": "b"},
			{"id": "b-due-1", "play_at": "2026-12-09T11:59:45Z", "scene": "whiteboard", "actor": "b"},
			{"id": "b-done", "play_at": "2026-12-09T11:59:50Z", "scene": "coffee", "actor": "a"},
			{"id": "b-future", "play_at": "2026-12-09T12:02:00Z", "scene": "meeting", "actor": "a", "target": "b"},
		],
	})
	_eq(Feed.feature("ambient_banter", true), false, "ambient_banter false override")
	_eq(Feed.feature("idle_trips", true), false, "idle_trips false override")
	_eq(Feed.beats().size(), 5, "beats section exposed")

	# 2. select_due_beats ordering, stale expiry, already-played skip, future hold
	var now_u := Feed.parse_time("2026-12-09T12:00:00Z")
	var picked := OfficeDirector.select_due_beats(Feed.beats(), now_u, {"b-done": now_u - 5.0}, 30.0)
	var ready: Array = picked["ready"]
	var expired: PackedStringArray = picked["expired"]
	_eq(expired.size(), 1, "one stale beat expired")
	_eq(expired[0], "b-stale", "stale beat id matches")
	_eq(ready.size(), 2, "two due beats ready")
	_eq(String(ready[0]["id"]), "b-due-1", "earliest due beat first")
	_eq(String(ready[1]["id"]), "b-due-2", "second due beat second")

	# 3. Live update replaces beats section cleanly
	Feed.apply_update({
		"replace": {
			"beats": [{"id": "b-new", "play_at": "2026-12-09T12:00:00Z", "scene": "celebrate", "actor": "a"}],
		},
	})
	_eq(Feed.beats().size(), 1, "live update replaces beats")
	_eq(String(Feed.beats()[0]["id"]), "b-new", "replaced beat id")

	# 4. Line sanitization caps count to 4, trims whitespace, caps length to 140
	var cleaned := OfficeDirector._clean_lines(["  hello  ", "", "line2", "line3", "line4", "line5", "x".repeat(200)])
	_eq(cleaned.size(), 4, "capped at 4 lines")
	_eq(cleaned[0], "hello", "trimmed first line")
	var long_cleaned := OfficeDirector._clean_lines(["y".repeat(200)])
	_eq(long_cleaned[0].length(), 140, "line length capped at 140")

	# 5. One line: new lines, tabs and the line and paragraph separators are spaces (the shared rule)
	_eq(OfficeDirector._clean_lines(["one\ntwo", "tab\there", "a line\u2028a paragraph\u2029end", "\r\nnext\u0085line  "]),
		PackedStringArray(["one two", "tab here", "a line a paragraph end", "next line"]), "each line on one line")
	var rows := PackedStringArray()
	for i in 70:
		rows.append("row %d" % i)
	var flat := OfficeDirector._clean_lines(["\n".join(rows)])
	_eq(flat.size() == 1 and not flat[0].contains("\n") and flat[0].length() == 140 and flat[0].begins_with("row 0 row 1"),
		true, "70 lines in one: one line of 140 (got %s)" % [var_to_str(flat)])
	# a sentence keeps the three direction marks (a Hebrew or Arabic line with a Latin word in it often needs one); an
	# override, an embedding or an isolate is taken out (WorldWords.sentence_line; the spec's sentenceLine refuses one)
	var marked := ["מיזגתי את ה-PR\u200f!", "\u200eMerged ה-PR", "تم الدمج\u061c 2"]
	_eq(OfficeDirector._clean_lines(marked), PackedStringArray(marked), "a line keeps its direction marks")
	var turned_lines := ["Shipped \u202ethe fix\u202c today", "\u2067עברית\u2069 isolated", "\u202aLTR\u202b embed"]
	_eq(OfficeDirector._clean_lines(turned_lines), PackedStringArray(["Shipped the fix today", "עברית isolated", "LTR embed"]),
		"an override, an isolate or an embedding is taken out")
	_eq(OfficeDirector._clean_topic("תוכנית Q3\u200f"), "תוכנית Q3\u200f", "a topic keeps its direction mark")
	_eq(OfficeDirector._clean_topic("\u202eThe plan"), "The plan", "and loses an override")
	var turned := "Shipped \u202ethe fix\u202c today \u200f"
	_eq(OfficeDirector._clean_lines([turned]), PackedStringArray([WorldWords.sentence_line(turned, 140)]),
		"a line goes through the shared rule for sentences (WorldWords.sentence_line)")

	# 6. At most 100 beats are read: the first 100 of a longer list
	var many: Array = []
	for i in 150:
		many.append({"id": "b-%d" % i, "play_at": "2026-12-09T12:00:00Z", "scene": "talk", "actor": "a"})
	Feed.apply_update({"replace": {"beats": many}})
	_eq(Feed.beats().size(), 100, "a list of 150 beats: 100 are read")
	_eq(String(Feed.beats()[0]["id"]) + " " + String(Feed.beats()[-1]["id"]), "b-0 b-99", "the first 100, in their order")
	Feed.apply_update({"replace": {"beats": many.slice(0, 100)}})
	_eq(Feed.beats().size(), 100, "a list of 100: all of it")

	# 7. A play_at that is not a time: the beat is dropped (invalid), and the engine prints no error for it
	var engine_log := LogCount.new()
	OS.add_logger(engine_log)
	var odd := OfficeDirector.select_due_beats([
		{"id": "b-words", "play_at": "soon", "scene": "talk", "actor": "a"},
		{"id": "b-month", "play_at": "2026-13-40T99:99:99Z", "scene": "talk", "actor": "a"},
		{"id": "b-nov-31", "play_at": "2026-11-31T10:00:00Z", "scene": "talk", "actor": "a"},
		{"id": "b-feb-29", "play_at": "2026-02-29T10:00:00Z", "scene": "talk", "actor": "a"},
		{"id": "b-minutes", "play_at": "2026-12-09T11:59Z", "scene": "talk", "actor": "a"},
		{"id": "b-small-t", "play_at": "2026-12-09t11:59:52Z", "scene": "talk", "actor": "a"},
		{"id": "b-offset", "play_at": "2026-12-09T13:59:50+02:00", "scene": "talk", "actor": "a"},
		{"id": "b-none", "scene": "talk", "actor": "a"},
		{"id": "b-ok", "play_at": "2026-12-09T11:59:50Z", "scene": "talk", "actor": "a"},
		{"id": "b-ok-part", "play_at": "2026-12-09T11:59:55.250Z", "scene": "talk", "actor": "a"},
		{"id": "b-leap-day", "play_at": "2028-02-29T10:00:00Z", "scene": "talk", "actor": "a"},
	], now_u, {}, 30.0)
	OS.remove_logger(engine_log)
	_eq(PackedStringArray(odd.get("invalid", [])), PackedStringArray(["b-words", "b-month", "b-nov-31", "b-feb-29",
		"b-minutes", "b-offset", "b-none"]), "beats whose play_at is not a time are invalid")
	_eq((odd.get("ready", []) as Array).map(func(b: Dictionary) -> String: return String(b["id"])),
		["b-ok", "b-small-t", "b-ok-part"], "beats with a time are due as before, a small t too (a leap day ahead waits)")
	_eq(PackedStringArray(odd.get("expired", [])), PackedStringArray(), "none is taken for a stale one")
	_eq(engine_log.seen(), PackedStringArray(), "no error from the engine for those times")
	_eq(Feed.parse_time("2026-12-09t11:59:52Z"), Feed.parse_time("2026-12-09T11:59:52Z"), "a small t reads as a T")

	# 8. A flag that is not true or false reads as its default: one warning a flag, however often it is read, and no
	#    script error (a client without this stops here, with a script error)
	Feed.apply_snapshot({
		"spec": "agent-office-feed/0.1",
		"generated_at": "2026-12-09T12:00:00Z",
		"office": {"id": "o3", "name": "Odd", "layout": {"ref": "default:studio"},
			"features": {"ambient_banter": "false", "idle_trips": null, "event_scenes": "true"}},
		"people": [],
	})
	engine_log = LogCount.new()
	OS.add_logger(engine_log)
	var reads: Array = []
	for i in 50:
		reads.append([Feed.feature("ambient_banter", true), Feed.feature("idle_trips", true), Feed.feature("event_scenes", false)])
	OS.remove_logger(engine_log)
	_eq(reads.all(func(r: Array) -> bool: return r == [true, true, false]), true, "each reads as its default (got %s)" % [reads[0]])
	_eq(engine_log.seen(), PackedStringArray(), "no script error")
	_eq(engine_log.seen(true, "office.features.").size(), 3, "one warning a flag (got %s)" % [engine_log.seen(true)])

	# 9. Fields that are not text (a number, null, a list) read as none, with no script error (in Godot, String() of
	#    them is one): no line, no id, a play_at that is not a time; an id with spaces at its ends is the id without
	#    them, so the beat plays once
	engine_log = LogCount.new()
	OS.add_logger(engine_log)
	_eq(OfficeDirector._clean_lines([7, null, ["x"], {"a": 1}, "Kept"]), PackedStringArray(["Kept"]), "only text lines are said")
	var numbers := OfficeDirector.select_due_beats([
		{"id": 7, "play_at": "2026-12-09T11:59:50Z", "scene": "talk", "actor": "a"},
		{"id": "b-number", "play_at": 1796817590, "scene": "talk", "actor": "a"},
		{"id": "b-null", "play_at": null, "scene": "talk", "actor": "a"},
		{"id": " b-spaced ", "play_at": "2026-12-09T11:59:50Z", "scene": 5, "actor": null, "target": 3, "lines": [1]},
	], now_u, {"b-spaced": now_u - 0.5}, 30.0)
	OS.remove_logger(engine_log)
	_eq(PackedStringArray(numbers.get("invalid", [])), PackedStringArray(["b-number", "b-null"]),
		"a play_at that is a number or null is not a time")
	_eq([numbers.get("ready", []), PackedStringArray(numbers.get("expired", []))], [[], PackedStringArray()],
		"a beat whose id is a number has no id; one with spaces at its ends, played, is not played again")
	_eq(engine_log.seen(), PackedStringArray(), "no script error for any of them")

	print("test_director_beats: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(0 if _failed == 0 else 1)
