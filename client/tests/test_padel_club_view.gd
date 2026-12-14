extends Node
## Checks what the padel club's match court shows and does (ClubMatch) on the padel demo's matches.
## - Names: the club names a person as the world's HUD and the name pills over people do (Words.name_of: their first
##   name, not their avatar's), so the scoreboard's pairs, its lines and the labels on the court name the people on the
##   court as everything else in the world does; a bot keeps its own name.
## - The end: just before it and at full time the board has the match's sets (no 0-0 set after the last one) and its
##   line says who won. The final score stays on the board for FINAL_HOLD seconds after the end, also when the server
##   has already moved the match to `played`, then the best points replay.
## - The court waits for the world's people (SportWorld.is_crowd_ready): no match and no players before they are in
##   (a first start's freeze, decision 98). Meanwhile its board says that a match on now is starting, not "Matches
##   play here" (which it says with no match on). The people who play leave the crowd while the match is on
##   (WorldCrowd.hold: they hide), and the crowd has them back when it is over (WorldCrowd.release: they walk to their
##   places), out through the court's side door.
## - Marks near the screen's edge (the court's sign, the bubbles) move to stay whole on the screen, and two that would
##   lie on each other make way (PadelOffice.keep_apart).
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_padel_club_view.tscn

const PackIndex := preload("res://app/office/pack_index.gd")
const COURT := {"id": "court_1", "centre": [-6.0, 0.0, -13.0], "width": 8.7, "length": 17.4}

var _failed := 0
var _checks := 0


## A crowd that only remembers what the court asked of it.
class FakeCrowd extends WorldCrowd:
	var held: Array = []
	var released: Array = []

	func hold(ids: Array) -> void:
		held.append_array(ids)

	func release(ids: Array) -> void:
		released.append_array(ids)


func _ready() -> void:
	_check(Feed.load_file("res://demo/padel_feed.json") == OK, "the padel demo loads")
	var base: Dictionary = Feed.snapshot.duplicate(true)
	_names(base)
	_the_end(base)
	_way_home()
	_marks()
	_marks_apart()
	print("test_padel_club_view: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: " + what)


func _eq(got: Variant, want: Variant, what: String) -> void:
	_check(got == want, "%s: got %s, want %s" % [what, str(got), str(want)])


## The demo's live match: Drew and Alice against Carol and Hana (friends play as themselves: the world names the people,
## and an avatar with a name of its own changes nothing). This morning's practice: Eli and Bob against the bots Pixel and
## Nova.
func _names(base: Dictionary) -> void:
	var live: Dictionary = base["matches"]["world"]["live"]
	var cm := _match(live)
	_eq(cm._players.keys().size(), 4, "four players on the court")
	for id in ["drew", "alice", "carol", "hana"]:
		_check(cm._players.has(id), "the court draws %s, one of the match's players" % id)
	var info := cm.board_info()
	_eq(info.get("names"), ["Drew & Alice", "Carol & Hana"], "the board names the people as the world does")
	_labels(cm, info)
	for id in ["drew", "alice", "carol", "hana"]:
		_eq(ClubMatch.player_name(id, {"id": id}), Words.name_of(id), "%s: the club's name for them is the HUD's" % id)
		_eq(ClubMatch.player_name(id, {"id": id}), String(SportWorld.named(Feed.person(id))["avatar"]["name"]),
			"%s: and the name on the pill over them" % id)
	_eq(ClubMatch.player_name("bot:nova", {"id": "bot:nova", "bot": true, "name": "Nova"}), "Nova", "a bot: its own name")
	_eq(ClubMatch.player_name("bot:pixel", {"id": "bot:pixel", "bot": true}), "Pixel", "a bot without a name: from its id")
	cm.free()
	# a person whose avatar has another name: the court, the pill and the board still say their own
	var snap := base.duplicate(true)
	for p: Dictionary in snap["people"]:
		if String(p["id"]) == "alice":
			(p["avatar"] as Dictionary)["name"] = "Comet"
	Feed.apply_snapshot(snap)
	cm = _match(live)
	var c: OfficeCharacter = (cm._players["alice"] as Dictionary).get("char")
	_eq(c.display_name if c else "", "Alice", "a renamed avatar: the character on the court is named after the person")
	_eq(cm.board_info().get("names"), ["Drew & Alice", "Carol & Hana"], "and the board says the same")
	cm.free()
	Feed.apply_snapshot(base.duplicate(true))
	# the practice: the bots play as their own characters, under their own names
	var practice: Dictionary = base["matches"]["world"]["played"][0]
	_eq(String(practice.get("kind", "")), "practice", "the newest played match is this morning's practice")
	cm = _match(practice)
	info = cm.board_info()
	_eq(info.get("names"), ["Eli & Bob", "Pixel & Nova"], "the bots' side: the bots' names")
	_labels(cm, info)
	cm.free()


## Each player's label on the court is their name (their character's on the court), the viewer's own with "(you)" in the
## mint of their name pill, and the board's pair for their side has it.
func _labels(cm: ClubMatch, info: Dictionary) -> void:
	for id: String in cm._players:
		var d: Dictionary = cm._players[id]
		var c: OfficeCharacter = d.get("char")
		_check(c != null, "%s has a character on the court" % id)
		if c == null:
			continue
		var label: Label3D = d["label"]
		var mine := id == OfficeActions.me()
		_eq(label.text, WorldWords.sentence(WorldWords.name_in(c.display_name) + " (you)") if mine else c.display_name,
			"%s's label is their character's name%s" % [id, ", and says that it is the viewer's" if mine else ""])
		_check((label.modulate == NamePills.MINT) == mine, "%s's label is %s" % [id, "mint" if mine else "in their side's colour"])
		var pair := String(info["names"][0 if String(d["side"]) == "home" else 1])
		_check(c.display_name in pair.split(" & "), "the board's pair names %s (%s in %s)" % [id, c.display_name, pair])


## A match view on its own (no office): the match's players, their characters and labels, and its board.
func _match(m: Dictionary) -> ClubMatch:
	var cm := ClubMatch.new()
	cm.process_mode = Node.PROCESS_MODE_DISABLED   # no office: only what setting the match makes
	add_child(cm)
	cm.setup(null, COURT)
	cm._set_match(m)
	cm.mode = "live"
	return cm


## The live match's end, in a world whose crowd only notes what it is asked: the people who play leave the crowd while
## it plays and it has them back after; the board's sets and line at the end; the final score's hold.
func _the_end(base: Dictionary) -> void:
	var live: Dictionary = base["matches"]["world"]["live"]
	var at := Feed.parse_time(String(live["at"]))
	var dur := float(live["duration"])
	var sets: Array = []   # the set moments' games: the match's sets
	for mo: Dictionary in live["timeline"]:
		if String(mo["kind"]) == "set":
			sets.append([int(mo["score"]["games"][0]), int(mo["score"]["games"][1])])
	var end_mo: Dictionary = (live["timeline"] as Array).back()
	var won := String(end_mo.get("side", ""))
	var office := SportWorld.new()   # not in the tree: only its people and its crowd
	var crowd := FakeCrowd.new()
	office.crowd = crowd
	var seats := Node3D.new()   # the office's own characters, where their name pills are
	seats.process_mode = Node.PROCESS_MODE_DISABLED
	add_child(seats)
	for p: Dictionary in base["people"]:
		var oc := PadelView.make_character(String(p["id"]), null, seats)
		if oc != null:
			office.characters[String(p["id"])] = oc
	var players := ["alice", "carol", "drew", "hana"]

	_at(base, at + 60.0)
	var cm := ClubMatch.new()
	cm.process_mode = Node.PROCESS_MODE_DISABLED   # the test moves the clock and calls _process itself
	add_child(cm)
	cm.setup(office, COURT)
	cm._process(0.1)
	_check(cm.mode == "none" and cm.tl == null and cm._players.is_empty() and crowd.held.is_empty(),
		"while the world's people load, the court waits: no match, no players (%s, %d)" % [cm.mode, cm._players.size()])
	var waiting := cm.board_info()
	_check(waiting.get("state") == "starting" and waiting.get("line") == "A match is starting",
		"meanwhile the board says the live match is starting, not that matches play here (%s)" % [waiting])
	var no_live := base.duplicate(true)
	(no_live["matches"]["world"] as Dictionary).erase("live")
	_at(no_live, at + 60.0)
	_eq(cm.board_info().get("line"), "Matches play here", "with no match on, it still says that matches play here")
	_at(base, at + dur + 10.0)
	_eq(cm.board_info().get("line"), "Matches play here", "nor after the live match's end")
	_at(base, at + 60.0)
	office._built = true   # everyone is in (SportWorld.is_crowd_ready)
	_check(cm._world_in(), "the world's people are in: the court picks its match")
	cm._pick()
	_eq(cm.mode, "live", "a minute in, the match is on")
	_eq(cm._players.size(), 4, "with its four players")
	_eq(_sorted(crowd.held), players, "the people who play leave the crowd for the court")
	_check(players.all(func(id: String) -> bool: return not office.characters[id].visible), "their own characters hide meanwhile")
	_eq(crowd.released, [], "nobody goes back while it plays")

	_at(base, at + dur - 2.0)   # the last set moment: the set is won, the match not yet over
	cm._pick()
	_eq(cm.mode, "live", "2 s before the end the match is still on")
	_eq(cm.board_info().get("sets"), sets, "the set that ends the match adds no 0-0 set after it")

	_at(base, at + dur + 3.0)
	cm._process(0.1)   # picks the final score and draws the end moment
	_eq(cm.mode, "final", "after the end: the final score")
	var info := cm.board_info()
	_eq(info.get("info"), "GAME, SET AND MATCH", "the board says game, set and match")
	_eq(info.get("sets"), sets, "at the end the board has the match's sets, no 0-0 set after them")
	_eq(info.get("line"), WorldWords.sentence("%s win!" % cm._pair_name(won, true)), "and its line says who won the match")
	_eq(_sorted(crowd.released), players, "the crowd has the people who played back (they walk to their places)")
	_check(players.all(func(id: String) -> bool: return office.characters[id].visible), "and show again")

	# the server moves the match to `played` within seconds: the final score stays on the board for its time
	var snap := base.duplicate(true)
	var w: Dictionary = snap["matches"]["world"]
	var done: Dictionary = (w["live"] as Dictionary).duplicate(true)
	w.erase("live")
	done["state"] = "done"
	done["sets"] = sets
	done["winner"] = String(done[won]["team"])
	(w["played"] as Array).push_front(done)
	_at(snap, at + dur + 10.0)
	cm._pick()
	_eq(cm.mode, "final", "the match moved to played: its final score stays on the board")
	_eq(cm.board_info().get("sets"), sets, "with the sets the server sent")
	var later := ClubMatch.new()
	later.process_mode = Node.PROCESS_MODE_DISABLED
	add_child(later)
	later.setup(office, COURT)
	later._pick()
	_eq(later.mode, "final", "an app opened 10 s after the end shows the final score too")
	_at(snap, at + dur + ClubMatch.FINAL_HOLD + 1.0)
	cm._pick()
	_eq(cm.mode, "replay", "FINAL_HOLD seconds after the end: the best points replay")
	later.free()
	cm.free()
	seats.free()
	office.free()
	crowd.free()
	Feed.apply_snapshot(base.duplicate(true))


## The feed at server time t (whole seconds).
func _at(snap: Dictionary, t: float) -> void:
	var s := snap.duplicate(true)
	s["generated_at"] = Time.get_datetime_string_from_unix_time(int(t)) + "Z"
	Feed.apply_snapshot(s)


static func _sorted(a: Array) -> Array:
	var out := a.duplicate()
	out.sort()
	return out


## From where the players stand on the match court to the terrace's seats, the way goes out through one of the court's
## side doors, never through its glass.
func _way_home() -> void:
	var layout := PackIndex.layout("padel", "padel_club")
	var nav := OfficeNav.for_layout(layout, PackIndex.pack_dir("padel"))
	_check(not nav.is_empty(), "the club has its routes")
	if nav.is_empty():
		return
	var c := Vector3(-6.0, 0.0, -13.0)
	var seats: Array = []
	for st: Dictionary in layout.get("seats", []):
		var p: Array = st["position"]
		seats.append(Vector3(p[0], p[1], p[2]))
	_check(seats.size() >= 8, "the club has seats")
	var doors: Array = []
	for d in ["court_1_door_l_in", "court_1_door_r_in"]:
		doors.append(nav.point(d))
	for spot: Vector3 in [Vector3(2.2, 0, 5.6), Vector3(-2.2, 0, 5.6), Vector3(2.2, 0, -5.6), Vector3(-2.2, 0, -5.6)]:
		for seat: Vector3 in [seats[0], seats[seats.size() / 2], seats[seats.size() - 1]]:
			var r := nav.route(c + spot, seat)
			var by_door := false
			for q: Vector3 in r:
				for d: Vector3 in doors:
					by_door = by_door or q.distance_to(d) < 0.05
			_check(by_door, "from %s on the court to the seat at %s through a side door: %s" % [spot, seat, r])


func _marks() -> void:
	var screen := Rect2(8, 8, 396, 899)   # a phone in portrait (412 x 915 points) less the margins
	_eq(PadelOffice.inside(Vector2(300, 500), Vector2(200, 30), screen), Vector2(204, 500),
		"a mark past the right edge moves left until it is whole")
	_eq(PadelOffice.inside(Vector2(-40, 500), Vector2(200, 30), screen), Vector2(8, 500), "past the left edge: moves right")
	_eq(PadelOffice.inside(Vector2(100, 900), Vector2(200, 30), screen), Vector2(100, 877), "past the bottom: moves up")
	_eq(PadelOffice.inside(Vector2(100, 400), Vector2(200, 30), screen), Vector2(100, 400), "a mark on the screen stays")
	_eq(PadelOffice.inside(Vector2(100, 400), Vector2(500, 30), screen), Vector2(8, 400), "wider than the screen: from its left")


## Marks that would lie on each other: a small step up when that is enough; else side by side when their points leave
## room for it, each point still on its own person; else one over the other, the one higher on the screen on top.
func _marks_apart() -> void:
	var screen := Rect2(8, 8, 1584, 884)   # a computer's, less the margins
	# the champion's tag and "Bob challenged you" over two seats of the terrace, as the demo has them on a computer
	_eq(_ways([[Vector2(397, 640), 164], [Vector2(478, 638), 196]], screen), [Vector2(-51.5, 0), Vector2(51.5, 0)],
		"two with their points 81 px apart: each slides half of the way")
	_eq(_ways([[Vector2(478, 638), 196], [Vector2(397, 640), 164]], screen), [Vector2(51.5, 0), Vector2(-51.5, 0)],
		"the same in the other order")
	_eq(_ways([[Vector2(397, 640), 164], [Vector2(540, 660), 196]], screen), [Vector2(-20.5, 0), Vector2(20.5, 0)],
		"one a little lower: they still slide")
	_eq(_ways([[Vector2(397, 640), 164], [Vector2(478, 664), 196]], screen), [Vector2(0, -12), Vector2.ZERO],
		"almost one over the other: a small step up, by the one that is higher")
	_eq(_ways([[Vector2(397, 640), 164], [Vector2(581, 640), 196]], screen), [Vector2.ZERO, Vector2.ZERO], "side by side: nothing moves")
	_eq(_ways([[Vector2(397, 640), 164], [Vector2(478, 604), 196]], screen), [Vector2.ZERO, Vector2.ZERO], "one over the other: nothing moves")
	# the champion's own bubble: over their tag
	_eq(_ways([[Vector2(397, 640), 164], [Vector2(397, 640), 196]], screen), [Vector2.ZERO, Vector2(0, -36)], "the same person's: over it")
	_eq(_ways([[Vector2(397, 640), 164], [Vector2(425, 650), 196]], screen), [Vector2(0, -26), Vector2.ZERO],
		"points too close together: the one that is higher goes over the other")
	_eq(_ways([[Vector2(60, 640), 164], [Vector2(200, 640), 196]], screen), [Vector2.ZERO, Vector2(74, 0)],
		"one at the screen's edge: the other goes all the way")
	for many: Array in [[[300, 164], [360, 196], [430, 196], [500, 150]], [[300, 196], [302, 196], [304, 196], [306, 196]],
			[[1500, 196], [1560, 196], [1590, 196]]]:
		_ways(many.map(func(m: Array) -> Array: return [Vector2(m[0], 640), m[1]]), screen)


## The ways (PadelOffice.keep_apart) of marks given as [their point, their pill's width]. Whatever they are, no two lie
## on each other afterwards, and each is on the screen with its point under it.
func _ways(given: Array, screen: Rect2) -> Array:
	var marks: Array[Dictionary] = []
	for g: Array in given:
		var at := g[0] as Vector2
		var box := Rect2(at - Vector2(float(g[1]) * 0.5, 32), Vector2(float(g[1]), 26))
		box.position = Vector2(PadelOffice.inside(box.position, box.size, screen).x, box.position.y)
		marks.append({"at": at, "box": box, "way": Vector2.ZERO})
	PadelOffice.keep_apart(marks, screen)
	for i in marks.size():
		var pill := PadelOffice._now(marks[i])
		var x: float = marks[i]["at"].x
		_check(pill.position.x >= screen.position.x and pill.end.x <= screen.end.x and (marks[i]["way"].x == 0.0
			or (x > pill.position.x + 13.5 and x < pill.end.x - 13.5)), "%s: mark %d is on the screen, its point under it (%s)" % [given, i, pill])
		for k in i:
			_check(not pill.intersects(PadelOffice._now(marks[k])), "%s: marks %d and %d do not lie on each other" % [given, k, i])
	return marks.map(func(m: Dictionary) -> Vector2: return m["way"])
