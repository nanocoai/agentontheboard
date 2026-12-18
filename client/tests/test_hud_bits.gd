extends Node
## Checks small HUD parts on the demo feed: the ticker's tags (demo in the demo office, LIVE live, an age for old
## events) and clap lines (👏, "you clapped" or "<name> clapped"), a side panel that closes on a click outside it,
## a list that builds again on a timer, the feed's age of its last change, and the name pills' hover words (the
## office's time windows, general words without them, a shopping pill's own line).
## A scene, not a --script run (the app's autoloads).
## After an import:
##   Godot --headless --path client res://tests/test_hud_bits.tscn

var _checks := 0
var _failed := 0


func _ready() -> void:
	_check(Feed.load_file("res://demo/feed.json") == OK, "the demo feed loads")
	_check(Feed.change_age() >= 0.0 and Feed.change_age() < 5.0, "the feed knows when it last changed")
	# the pills' hover words, in the office's windows
	_check(NamePills.state_words("working") == "Working: a live task or work in the last 45 min", "working: its window (got %s)" % NamePills.state_words("working"))
	_check(NamePills.state_words("around") == "Around: seen in the last 30 min", "around: its window")
	_check(NamePills.state_words("away") == "Away: not seen in the last 30 min", "away: past the around window")
	_check(NamePills.state_words("offline") == "Offline: not seen in the last 12 h", "offline: past the away window")
	var rules: Dictionary = Feed.office()["rules"]
	var windows: Dictionary = rules["presence"]
	rules["presence"] = {"working_minutes": 90, "around_minutes": 20, "away_hours": 8}
	_check(NamePills.state_words("working").ends_with("in the last 1 h 30 min") and NamePills.state_words("offline").ends_with("8 h"),
		"the words follow the office's own windows (got %s)" % NamePills.state_words("working"))
	rules.erase("presence")
	_check(NamePills.state_words("around") == "Around: seen recently", "an office that sends no windows: general words")
	rules["presence"] = windows
	var pills := NamePills.new()
	add_child(pills)
	pills.add("bob")
	pills.set_tag("bob", "🛍️ Shopping", "Shopping in the 3D Shop")
	var pill := pills._pills["bob"]["root"] as Control
	_check(pill.tooltip_text.contains("Shopping in the 3D Shop") and not pill.tooltip_text.contains("Working:")
		and not pill.tooltip_text.contains("Around:"), "shopping: its own hover line in place of the state (got %s)" % pill.tooltip_text)
	_check((pills._pills["bob"]["dot"] as ColorRect).color == NamePills.TAG and pill.modulate.a == 1.0, "a shopping pill is gold, not dimmed")
	pills.set_tag("bob", "")
	_check(not pill.tooltip_text.contains("Shopping"), "the shop closed: the state again (got %s)" % pill.tooltip_text)
	pills.queue_free()
	# the ticker
	var t := Ticker.new()
	add_child(t)
	OfficeActions.local = true
	Link.clapped.emit("alice", "bob")
	_check(_text(t.get_child(0)).contains("you clapped") and _text(t.get_child(0)).contains("👏")
		and not _text(t.get_child(0)).contains("demo"), "my clap: a line with no tag (got %s)" % _text(t.get_child(0)))
	Link.clapped.emit("bob", "alice")
	_check(_text(t.get_child(1)).contains(WorldWords.name_in("Bob") + " clapped") and _text(t.get_child(1)).contains("demo"),
		"someone else's clap in the demo office: tagged demo (got %s)" % _text(t.get_child(1)))
	OfficeActions.local = false
	t.add_event({"kind": "merged", "actor": "bob", "at": "2030-01-07T09:00:00Z", "text": "Merged web#1"}, true)
	_check(_text(t.get_child(2)).contains("LIVE"), "a live event is tagged LIVE (got %s)" % _text(t.get_child(2)))
	t.add_event({"kind": "merged", "actor": "bob", "at": "2030-01-07T09:00:00Z", "text": "Merged web#2"}, false)
	_check(not _text(t.get_child(3)).contains("LIVE") and _text(t.get_child(3)).contains("Merged web#2"),
		"an old event has its age, not LIVE")
	t.add_event({"kind": "merged", "actor": "bob", "at": "2030-01-07T09:00:00Z", "text": "Merged web#3"}, false)
	_check(t.get_child_count() == 4, "four lines at most (got %d)" % t.get_child_count())
	# the Game Master's posts (actor _game_master): its name with its mark, in gold; never "Someone" or its id
	t.add_event({"kind": "post", "actor": "_game_master", "at": "2030-01-07T09:00:00Z", "text": "This week's challenges: 7–13 Jan"}, true)
	var gm_line := t.get_child(t.get_child_count() - 1)
	var gm_who := gm_line.find_child("Who", true, false) as Label
	var gm_mark := gm_line.find_child("Mark", true, false) as HexBadge
	_check(gm_who.text == "Game Master" and _text(gm_line).contains("This week's challenges") and not _text(gm_line).contains("Someone")
		and not _text(gm_line).contains("_game_master"), "the Game Master's line: its name (got %s)" % _text(gm_line))
	_check(gm_who.get_theme_color("font_color") == Ui.GOLD and gm_mark != null and gm_mark.star and gm_mark.colour == Ui.GOLD,
		"its name in gold after its mark, a gold badge with a star")
	t.add_event({"kind": "post", "actor": "bob", "at": "2030-01-07T09:00:00Z", "text": "Not the Game Master"}, true)
	var bob_line := t.get_child(t.get_child_count() - 1)
	_check(bob_line.find_child("Mark", true, false) == null
		and (bob_line.find_child("Who", true, false) as Label).get_theme_color("font_color") != Ui.GOLD, "a person's line has neither")
	# a world match's result is the Game Master's news too, not the words of its actor, the player of the match
	var drew := {"kind": "match_result", "actor": "bob", "targets": ["alice"], "at": "2030-01-07T09:00:00Z",
		"subject": {"kind": "other", "ref": "wk_20300107T0900Z", "title": "Reds 2–2 Blues"}, "text": "Reds and Blues drew 2–2"}
	t.add_event(drew, true)
	var drew_line := t.get_child(t.get_child_count() - 1)
	_check((drew_line.find_child("Who", true, false) as Label).text == "Game Master" and drew_line.find_child("Mark", true, false) != null
		and _text(drew_line).contains("Reds and Blues drew 2–2") and not _text(drew_line).contains("Bob"),
		"a world match's result: the Game Master says it (got %s)" % _text(drew_line))
	t.add_event({"kind": "match_result", "actor": "bob", "targets": ["alice"], "at": "2030-01-07T09:00:00Z", "text": "Bob beat Alice 6–3"}, true)
	_check((t.get_child(t.get_child_count() - 1).find_child("Who", true, false) as Label).text == "Bob",
		"a challenge between two people: its winner's line, as before")
	# a match's result that comes now: the office's tag is LIVE, as for all its news; a club's is Result, for LIVE read
	# as if the match were still on there
	_check(_text(drew_line).contains("LIVE") and not _text(drew_line).contains(Ticker.RESULT),
		"the office: a match's result that comes now is tagged LIVE, as before (got %s)" % _text(drew_line))
	var club := Ticker.new()
	club.club = true
	add_child(club)
	club.add_event(drew, true)
	var result := club.get_child(club.get_child_count() - 1)
	_check(_text(result).contains(Ticker.RESULT) and not _text(result).contains("LIVE")
		and (result.find_child("Who", true, false) as Label).text == "Game Master" and _text(result).contains("Reds and Blues drew 2–2"),
		"a club: the result of its match that comes now is tagged Result, not LIVE (got %s)" % _text(result))
	club.add_event({"kind": "match_result", "actor": "bob", "targets": ["alice"], "at": "2030-01-07T09:00:00Z", "text": "Bob beat Alice 6–3"}, true)
	_check(_text(club.get_child(club.get_child_count() - 1)).contains(Ticker.RESULT)
		and not _text(club.get_child(club.get_child_count() - 1)).contains("LIVE"), "a club: a challenge's result too")
	club.add_event({"kind": "merged", "actor": "bob", "at": "2030-01-07T09:00:00Z", "text": "Merged web#4"}, true)
	_check(_text(club.get_child(club.get_child_count() - 1)).contains("LIVE")
		and not _text(club.get_child(club.get_child_count() - 1)).contains(Ticker.RESULT), "a club: other news that comes now keeps LIVE")
	club.add_event(drew, false)
	var aged := _text(club.get_child(club.get_child_count() - 1))
	_check(not aged.contains(Ticker.RESULT) and not aged.contains("LIVE") and aged.contains("Reds and Blues drew 2–2"),
		"a club: an older result has its age, as all older news (got %s)" % aged)
	OfficeActions.local = true
	club.add_event(drew, true)
	_check(_text(club.get_child(club.get_child_count() - 1)).contains("demo")
		and not _text(club.get_child(club.get_child_count() - 1)).contains(Ticker.RESULT), "a demo club: demo, as all its news that comes now")
	OfficeActions.local = false
	club.queue_free()
	# the server's sentence starts with its person's name, which the line has already: it stands there once
	t.add_event({"kind": "match_result", "actor": "bob", "targets": ["alice"], "at": "2030-01-07T09:00:00Z",
		"text": "%s beat %s 6–3" % [WorldWords.name_in("Bob"), WorldWords.name_in("Alice")]}, true)
	var beat := t.get_child(t.get_child_count() - 1)
	_check((beat.find_child("Who", true, false) as Label).text == "Bob"
		and (beat.find_child("What", true, false) as Label).text == "· Beat %s 6–3" % WorldWords.name_in("Alice"),
		"a line says its person's name once (got %s)" % _text(beat))
	t.add_event({"kind": "post", "actor": "bob", "at": "2030-01-07T09:00:00Z", "text": "Bob the builder is back"}, true)
	_check((t.get_child(t.get_child_count() - 1).find_child("What", true, false) as Label).text == "· Bob the builder is back",
		"a person's own words stay whole, also when they start with their name")
	var dana := "דנה"   # a name from right to left: the sentence has a mark in front (WorldWords.sentence)
	_check(Words.beside_name(WorldWords.sentence("%s bought a cap" % WorldWords.name_in(dana)), dana) == "Bought a cap",
		"also a name in Hebrew (got %s)" % Words.beside_name(WorldWords.sentence("%s bought a cap" % WorldWords.name_in(dana)), dana))
	_check(Words.name_of("_game_master") == "Game Master" and Words.name_of("") == "Someone", "Words: the Game Master's name")
	# a side panel that closes on a click outside, and one that does not
	var menu := _Side.new()
	menu.close_outside = true
	add_child(menu)
	for i in 5:
		await get_tree().process_frame   # the frame is placed a few frames later (_fit waits for two layout passes)
	var inside := InputEventMouseButton.new()
	inside.pressed = true
	inside.button_index = MOUSE_BUTTON_LEFT
	inside.position = menu.frame.get_global_rect().get_center()
	menu._input(inside)
	_check(not menu.is_closing(), "a click inside the menu keeps it open")
	var outside := inside.duplicate() as InputEventMouseButton
	outside.position = Vector2(2, 2)
	menu._input(outside)
	_check(menu.is_closing(), "a click outside the menu closes it (frame %s, window %s)" % [menu.frame.get_global_rect(),
		get_viewport().get_visible_rect().size])
	var side := _Side.new()
	add_child(side)
	side._input(outside)
	_check(not side.is_closing(), "other side panels stay open on an outside click")
	# a list that builds again on a timer
	var timed := _Side.new()
	timed.refresh_every = 0.05
	add_child(timed)
	var built := timed.builds
	await get_tree().create_timer(0.3).timeout
	_check(timed.builds > built, "a panel with refresh_every builds again on its own (%d → %d)" % [built, timed.builds])
	# the help line steps aside while a ticker line runs under it
	var help := Rect2(16, 860, 430, 28)
	var near := Control.new()
	near.position = Vector2(630, 852)
	near.size = Vector2(340, 28)
	var far := Control.new()
	far.position = Vector2(560, 818)
	far.size = Vector2(400, 28)
	add_child(near)
	add_child(far)
	_check(Hud.help_clear(help, [near, far]), "no ticker line under a short help line")
	near.position.x = 400
	_check(not Hud.help_clear(help, [near, far]), "a ticker line under the help line: it steps aside")
	near.visible = false
	_check(Hud.help_clear(help, [near, far]), "a hidden ticker line does not count")
	_check(Hud.HELP.length() < 80, "the help line is short, like the web's (%d characters)" % Hud.HELP.length())
	near.free()
	far.free()
	print("test_hud_bits: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


class _Side:
	extends Sheet
	var builds := 0

	func _init() -> void:
		place = Place.RIGHT
		width = 300.0
		title = "Side"

	func build() -> void:
		builds += 1
		body.add_child(Ui.label("A row", ""))


func _text(n: Node) -> String:
	var out := PackedStringArray()
	for c in n.find_children("*", "Label", true, false):
		out.append((c as Label).text)
	return " ".join(out)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		printerr("FAIL " + what)
