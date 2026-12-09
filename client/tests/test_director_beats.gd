extends Node
## Checks Feed.feature() defaults/overrides, Feed.beats(), OfficeDirector._clean_lines(), and
## OfficeDirector.select_due_beats() scheduling, ordering, deduplication and stale-window skipping.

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

	print("test_director_beats: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(0 if _failed == 0 else 1)
