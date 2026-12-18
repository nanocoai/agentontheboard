# SPDX-License-Identifier: Apache-2.0
extends Node
## The office's life (OfficeLife on LifePlan's office plan) in a whole office, headless (three times faster than real
## time after the names: SPEED), on a made-up feed of twelve (every floor shown), the server's clock moved from slot to
## slot:
## - who works never leaves the desk (but for a real event of their own), the viewer keeps their desk on their own
##   screen, and who is offline sleeps at the desk; who is around goes to the place the plan gives them, and who is away
##   has the calm mix (a rest, a nap, a quiet talk or a coffee); at most four of the life walk at once, and a lounge
##   game of the life starts where its two stand (no walk on), so it adds no walk;
## - the places of a slot: two play lounge padel (game after game) and a third watches, talks in twos face each other
##   on their seats, a coffee at the coffee bar; the smoker smokes in the smoking corner, who has level 5 goes out on the
##   terrace, and who has not is turned back at the rope and sits in the sofa corner; at night, only a rest, a quiet
##   talk or a nap;
## - a real event for someone at the coffee bar plays at once where they stand (and they stay there after it), and so
##   does a beat (no wait for a busy actor); someone who starts working walks straight back to the desk and types (their
##   lounge game is called off);
## - the same places with the people in another order, and on a screen that works them out again;
## - a name over someone at a place of the life touches the name of someone at a desk only where that place stands
##   right behind the desk (OfficeLife.blocks: left out while its person works), and a line of the life shows only
##   where its bubble covers no working person's name (OfficeLife.may_say), on a computer's screen and on a phone's,
##   upright and sideways; while someone works, no place of the life stands right behind their desk;
## - ambient_banter off: the life's talks and arrivals say nothing; idle_trips off, and the test switch --no-trips:
##   no life, everyone back at the desk as presence says, as the office was;
## - a classroom drawn as the office (a build without the school) has the office's life.
## A scene (test_office_life.tscn): the app's autoloads. After an import:
##   Godot --headless --path client res://tests/test_office_life.tscn
## TEST_VERBOSE=1 prints every place's name and line boxes against the desks'.

const T0 := "2030-01-07T09:00:00Z"   ## a Monday, 09:00 in the office (no offset: UTC)
const CASTS := ["default:bot-mint", "default:bot-blue", "default:bot-gold", "default:bot-violet"]
const SEATS := {"ada": "desk_05", "ben": "desk_03", "cleo": "desk_15", "dov": "desk_00", "eve": "desk_08",
	"finn": "desk_01", "gus": "desk_02", "ivy": "desk_04", "jay": "desk_06", "kit": "desk_07", "lou": "desk_12",
	"mo": "desk_13"}
const ME := "ada"                          ## the viewer: around, but keeps the desk on this screen
const WORKING := ["ben", "cleo", "dov"]
const AWAY := ["lou", "mo"]
const OFFLINE := ["eve"]
const SMOKER := "jay"                      ## owns a smoke (a duck stands in for the pipe)
const HIGH := "kit"                        ## level 5: the terrace is theirs
const PROBE := "finn"                      ## stands at each place and desk in turn while the life is off (_names)
## [name, size in points, the phone layout, held sideways]
const SCREENS := [
	["1600 x 900", Vector2i(1600, 900), false, false],
	["a phone held upright", Vector2i(412, 915), true, false],
	["a phone held sideways", Vector2i(915, 412), true, true],
]
const LINE := "One day, terrace. One day."   ## a line of the life, for its box (one of the longest)
const ZZZ := "Zzz…"
## After the names, the office runs this much faster than real time (Engine.time_scale): its walks, beats and games
## take a third of the time. Every wait here counts the office's time (_until, _ms), so each one is as long for the
## office as at real time; only the test's own end (285 s) counts real time.
const SPEED := 3.0

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _vp: SubViewport
var _office: Office
var _d: OfficeDirector
var _life: OfficeLife
var _said: Array = []          ## [real msec, person id, text] for every line said
var _far: Dictionary = {}      ## id -> the farthest from their desk they were, for who must stay (_stay)
var _stay: Array = []          ## who must stay at the desk now: who works, the viewer, who is offline
var _joined: Dictionary = {}   ## who of _stay the life ever had
var _most := 0                 ## the most of the life that walked at once
var _most_who := ""            ## who they were, and to which place
var _game_walked: Dictionary = {}   ## who of the life walked while in a lounge game (none may: no walk on)
var _laps := PackedStringArray()    ## each part's time (_lap)
var _lap_at := Time.get_ticks_msec()
var _seen: Dictionary = {}     ## id -> {key: true} for each place of the life they stood at (since _trips)
var _grumped: Dictionary = {}  ## who grumped at the rope
var _ev_n := 0


func _ready() -> void:
	get_tree().create_timer(285.0, true, false, true).timeout.connect(func() -> void:   # real time (SPEED)
		_check(false, "test_office_life: an end within 285 s")
		_end())
	Bench.args["no-demo"] = true    # no replay of the feed's events: only the events this test sends
	Bench.args["no-intro"] = true   # people start at their desks
	Bench.args["no-trips"] = true   # no life while the names are measured (_names)
	OfficeActions.local = true
	Layout.insets = Vector4.ZERO
	Layout.force(false)
	_check(Feed.apply_snapshot(_feed()) == OK, "the test feed loads")
	_vp = SubViewport.new()
	_vp.size = Vector2i(1600, 900)
	add_child(_vp)
	_office = WorldTheme.instantiate(Feed.office()) as Office
	var ready := [false]
	_office.people_ready.connect(func() -> void: ready[0] = true)
	_vp.add_child(_office)
	_check(await _until(func() -> bool: return ready[0], 120.0), "the office loads with its people")
	_d = _office.director
	_life = _d.life if _d != null else null
	_check(_life != null and _office.characters.size() == SEATS.size(), "twelve people and the life (got %d)" % _office.characters.size())
	if _life == null or _office.characters.size() != SEATS.size():
		_end()
		return
	_d._meet_at = 1e9   # no meeting upstairs (there are no waits either)
	for id: String in _office.characters:
		(_office.characters[id] as OfficeCharacter).said.connect(func(text: String, _s: float) -> void:
			_said.append([Time.get_ticks_msec(), id, text]))
	_check(await _until(_settled, 30.0), "everyone is at their desk%s" % _unsettled())
	_check(not _life.on() and _life._people.is_empty(), "--no-trips: no life")
	_lap("start")
	await _names()
	_lap("names")
	Engine.time_scale = SPEED
	_stay = WORKING + [ME] + OFFLINE
	await _day()
	_lap("day")
	await _events()
	_lap("events")
	await _starts_working()
	_lap("starts working")
	await _trips()
	_lap("trips")
	await _order()
	_lap("order")
	await _banter()
	_lap("banter")
	await _switches()
	_lap("switches")
	await _classroom()
	_lap("classroom")
	if _verbose:
		print("  times: %s" % ", ".join(_laps))
	_check(_game_walked.is_empty(), "the life's lounge games start where their two stand: nobody of the life walks in a game (%s)"
		% ", ".join(_game_walked.keys()))
	for id: String in [ME] + WORKING + OFFLINE:
		_check(float(_far.get(id, 0.0)) < 0.3 and not _joined.has(id),
			"%s never left the desk and never joined the life (%.2f m at most)" % [id, float(_far.get(id, 0.0))])
	_end()


## How long the part that just ended took (TEST_VERBOSE=1 prints them).
func _lap(part: String) -> void:
	var now := Time.get_ticks_msec()
	_laps.append("%s %.1f s" % [part, (now - _lap_at) / 1000.0])
	_lap_at = now


func _end() -> void:
	print("test_office_life: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed > 0 else 0)


# --- names: a place of the life against every desk, on each screen ------------------------------------------------------

## The probe (around, with the life off) stands at each desk and each place of the life in turn; its name's box there
## against its name's box at every desk. Where they touch, the place must stand right behind that desk (OfficeLife.blocks:
## the life leaves it out while that desk's person works). And a line of the life (OfficeLife._say) said at each place
## shows only where its bubble covers no working person's name.
func _names() -> void:
	var probe: OfficeCharacter = _office.characters[PROBE]
	var home := probe.global_position
	var desks: Array = []
	for sid: String in _office.seats:
		var at: Vector3 = _office.seats[sid]["position"]
		if sid.begins_with("desk_") and _office.shows(at):
			desks.append(sid)
	var spots := _life.every_spot()
	var places := {}
	for s: Dictionary in spots:
		places[String(s["place"])] = true
	_check(desks.size() == 16 and places.size() == OfficeLife.PLACES.size(),
		"the studio's 16 desks and every kind of place of the life (got %d, %s)" % [desks.size(), places.keys()])
	_d.set_process(false)   # nobody turns or acts meanwhile
	var held := 0
	for sc: Array in SCREENS:
		await _screen(sc)
		var screen := Rect2(Vector2.ZERO, Vector2(sc[1]))
		var at_desk := {}
		for sid: String in desks:
			probe.global_position = _office.seats[sid]["position"]
			await _frames(2)
			var r: Rect2 = _office.pills.shown_rects().get(PROBE, Rect2())
			if r.has_area() and screen.intersects(r):   # off this screen: nobody sees it
				at_desk[sid] = r
		var bad := PackedStringArray()
		var behind := PackedStringArray()
		var lines_bad := PackedStringArray()
		var shown := 0
		var said := 0
		for s: Dictionary in spots:
			probe.global_position = s["at"]
			await _frames(2)
			var r: Rect2 = _office.pills.shown_rects().get(PROBE, Rect2())
			if not r.has_area() or not screen.intersects(r):
				continue
			shown += 1
			for sid: String in at_desk:
				if r.intersects(at_desk[sid]):
					if OfficeLife.blocks(s, _office.seats[sid]):
						behind.append("%s behind %s" % [s["key"], sid])
					else:
						bad.append("%s on %s" % [s["key"], sid])
			var k := _said.size()
			_life._say(probe, LINE)
			var box := _office.float_text.say_box(probe, LINE, float(probe.def.get("height_m", 1.4)))
			var covers := WORKING.any(func(id: String) -> bool:
				return box.intersects(_office.pills.shown_rects().get(id, Rect2())))
			var spoke := _said.size() > k
			said += 1 if spoke else 0
			held += 1 if not spoke else 0
			if spoke == covers:
				lines_bad.append("%s %s" % [s["key"], "said over a working name" if spoke else "held back, but covers none"])
			if _verbose:
				print("  %s %s: name %s, line %s%s" % [sc[0], s["key"], r, box, ", said" if spoke else ""])
		if _verbose:
			print("  %s: %d desks and %d of %d places on screen, %d lines said; behind a desk: %s" % [sc[0], at_desk.size(),
				shown, spots.size(), said, ", ".join(behind)])
		_check(at_desk.size() >= 8 and shown >= 1, "%s: names over the desks and the places (%d desks, %d of %d places on screen)"
			% [sc[0], at_desk.size(), shown, spots.size()])
		_check(bad.is_empty(), "%s: a name at a place of the life touches a desk's only right behind it (%s)" % [sc[0], ", ".join(bad)])
		_check(lines_bad.is_empty() and said > 0, "%s: a line of the life shows only where it covers no working name (%d said; %s)"
			% [sc[0], said, ", ".join(lines_bad)])
	_check(held > 0, "some lines are held back (%d)" % held)
	probe.global_position = home
	Layout.force(false)
	await _screen(SCREENS[0])
	_d.set_process(true)
	await _frames(2)


## The screen's size and layout, the camera at its view (no fly-in, no sway).
func _screen(sc: Array) -> void:
	_vp.size = sc[1]
	Layout.force(sc[2], sc[3])
	var rig := _office.camera_rig
	rig._intro = 0.0
	rig._hold = true
	for i in 4:
		await get_tree().process_frame
		rig._frame()
		rig._place(0.0)
	await _frames(2)


# --- a day: who joins, the places, the walkers ----------------------------------------------------------------------------

## A slot in office hours (from now on) whose places have a lounge game of two on this screen with a third watching, a
## talk of two and a coffee, none of them the viewer; -1: none in 6000 slots.
func _rich_slot() -> int:
	var s := LifePlan.slot_at(Feed.now()) + 1
	for k in 6000:
		var pl := _places_at(s + k)
		var spots: Dictionary = pl["spots"]
		var court: Array = pl["court"]
		var has := {}
		for id: String in spots:
			if id != ME and not (id in AWAY and String(spots[id]["place"]) == "coffee"):
				has[String(spots[id]["place"])] = true
		if court.size() == 2 and not court.has(ME) and has.has("watch") and has.has("talk") and has.has("coffee") \
				and _talk_of_two(spots):
			return s + k
	return -1


## A talk whose two are both on this screen (neither is the viewer).
static func _talk_of_two(spots: Dictionary) -> bool:
	for id: String in spots:
		var s: Dictionary = spots[id]
		if id != ME and String(s["place"]) == "talk" and not ((s["sc"] as Dictionary)["with"] as Array).has(ME) \
				and not ((s["sc"] as Dictionary)["with"] as Array).is_empty():
			return true
	return false


## The places of a slot (OfficeLife.places) for who is around or away now.
func _places_at(slot: int) -> Dictionary:
	var ids: Array = []
	var calm: Array = []
	for p: Dictionary in Feed.shown_people():
		var id := String(p["id"])
		var st := String(Feed.presence(id).get("state", "around"))
		if st in ["around", "away"]:
			ids.append(id)
		if st == "away":
			calm.append(id)
	return _life.places(ClubLife.plan().plan(ids, slot, [], calm))


func _day() -> void:
	var slot := _rich_slot()
	_check(slot >= 0, "a slot with a lounge game, a watcher, a talk of two and a coffee")
	if slot < 0:
		return
	_clock(slot * LifePlan.SLOT_S + 5.0)
	Bench.args.erase("no-trips")
	_check(await _until(func() -> bool: return _life.on() and _life._slot == slot, 3.0), "the life starts in the slot")
	var joins: Array = []
	for id: String in SEATS:
		if id != ME and not id in WORKING and not id in OFFLINE:
			joins.append(id)
	_check(joins.all(func(id: String) -> bool: return _life.has(id)) and _stay.all(func(id: String) -> bool: return not _life.has(id)),
		"who is around or away (but the viewer) is in the life; who works, the viewer and who is offline are not")
	_check(await _until(func() -> bool: return _all_there(), 90.0), "everyone gets to their place%s" % _not_there())
	_check(_most <= OfficeLife.WALK_MOST and _most >= 2,
		"the day's slot: at most %d of the life walk at once (%d did: %s)" % [OfficeLife.WALK_MOST, _most, _most_who])
	var bad := PackedStringArray()
	for id: String in _life._people:
		var p: Dictionary = _life._people[id]
		var s: Dictionary = p["spot"]
		var c: OfficeCharacter = _office.characters[id]
		var want: Vector3 = _home(id) if String(s["place"]) in ["desk", "nap"] else s["at"]
		var far := _flat(c.global_position, want)
		var sc: Dictionary = s["sc"]
		var key := String(s["key"])
		if far > (1.2 if key.begins_with("court:") else 0.35) or String((_life._spots[id] as Dictionary)["key"]) != key:
			bad.append("%s %.2f m from %s" % [id, far, key])
		if String(s.get("pose", "")) == "sit" and c.base_move != "sit":
			bad.append("%s stands at the seat %s" % [id, key])
		if String(s["place"]) == "nap" and not c.asleep:
			bad.append("%s naps awake" % id)
		if String(s["place"]) == "desk" and (c.asleep or c.base_move == "stype"):
			bad.append("%s rests asleep or typing" % id)
		if id in AWAY and not (bool(sc["calm"]) and String(sc["kind"]) in LifePlan.OFFICE_CALM_KINDS):
			bad.append("%s is away but has %s" % [id, sc["kind"]])
		if not id in AWAY and bool(sc["calm"]):
			bad.append("%s is around but calm" % id)
	_check(bad.is_empty(), "each one at their place as the plan says, seated on seats, the away ones calm (%s)" % ", ".join(bad))
	var blocked := PackedStringArray()
	for id: String in _life._spots:
		var s: Dictionary = _life._spots[id]
		for w: String in WORKING:
			var seat: Dictionary = _office.seats[SEATS[w]]
			if s.has("at") and OfficeLife.blocks(s, seat):
				blocked.append("%s behind %s" % [s["key"], w])
	_check(blocked.is_empty(), "no place of the life stands right behind the desk of someone who works (%s)" % ", ".join(blocked))
	var court := _life._court
	_check(await _until(func() -> bool: return _d.padel.on() and _d.padel.playing(court[0]) and _d.padel.playing(court[1]), 10.0),
		"the lounge game starts between the plan's two (%s)" % [court])
	var talk := _a_talk()
	if not talk.is_empty():
		var a: OfficeCharacter = _office.characters[talk[0]]
		var b: OfficeCharacter = _office.characters[talk[1]]
		var to_b := b.global_position - a.global_position
		_check(absf(angle_difference(a.rotation.y, atan2(to_b.x, to_b.z))) < 1.3,
			"a talk's two face each other (%s and %s)" % talk)
	for id: String in OFFLINE:
		_check((_office.characters[id] as OfficeCharacter).asleep, "%s is offline: asleep at the desk" % id)
	for id: String in WORKING:
		_check((_office.characters[id] as OfficeCharacter).base_move == "stype", "%s works: typing at the desk" % id)
	# the night: a rest, a quiet talk or a nap only, nobody at a place of the day
	var per_day := 86400 / LifePlan.SLOT_S
	var now := LifePlan.slot_at(Feed.now())
	var night := now - now % per_day + per_day * 22 / 24   # 22:00 in the office (no offset)
	var places := _places_at(night)
	var day_places := (places["spots"] as Dictionary).values().filter(func(s: Dictionary) -> bool:
		return not String(s["place"]) in ["talk", "desk", "nap"])
	_check(day_places.is_empty() and (places["court"] as Array).is_empty(), "at night only a rest, a quiet talk or a nap")


## The two of a talk on this screen, both at their seats, the first one not away (sorted by id); [] when there is none.
func _a_talk() -> Array:
	var ids: Array = _life._people.keys()
	ids.sort()
	for id: String in ids:
		var p: Dictionary = _life._people[id]
		var o: Array = ((p["spot"] as Dictionary)["sc"] as Dictionary)["with"]
		if String((p["spot"] as Dictionary)["place"]) == "talk" and o.size() == 1 and not id in AWAY and _there(id) \
				and _there(String(o[0])) and String(_life._people[String(o[0])]["key"]).begins_with("talk:"):
			return [id, String(o[0])]
	return []


# --- real events win at once --------------------------------------------------------------------------------------------

func _events() -> void:
	var x := _at_place("coffee", true)
	_check(not x.is_empty(), "someone around is at the coffee bar")
	if x.is_empty():
		return
	var c: OfficeCharacter = _office.characters[x]
	var at := c.global_position
	_send({"kind": "approved", "actor": x, "targets": ["ben"], "score": {"person": x, "xp": 4, "coins": 4}})
	_check(c.act == "five" and bool(_d._busy.get(x, false)) and not _life.has(x),
		"an approved for %s at the coffee bar: a high five at once, out of the life (got %s)" % [x, c.act])
	var still := true
	var t0 := Time.get_ticks_msec()
	while Time.get_ticks_msec() - t0 < _ms(1.5):
		still = still and _flat(c.global_position, at) < 0.2
		await get_tree().process_frame
	_check(still, "%s plays it where they stand" % x)
	_check(await _until(func() -> bool: return _life.has(x) and not bool(_d._busy.get(x, false)), 5.0),
		"then %s is back in the life" % x)
	await _frames(30)
	_check(_flat(c.global_position, at) < 0.2 and not c.is_walking() and String(_life._people[x]["key"]).begins_with("coffee"),
		"and stays at the coffee bar")
	# a beat for someone in the life plays at once: the life is not busy
	var y := ""   # someone around (a beat for someone away waits: they count as asleep, spec/docs/model.md "Beats")
	for place: String in ["talk", "watch", "coffee", "court", "desk"]:
		var o := _at_place(place, true)
		if y.is_empty() and o != x:
			y = o
	_check(not y.is_empty(), "someone around is at a place of the life")
	if y.is_empty():
		return
	Feed.apply_update({"replace": {"beats": [
		{"id": "b-life", "play_at": _iso(Feed.now() - 1.0), "scene": "visit", "actor": y, "target": "ben",
			"lines": ["A word about the release?", "Sure."]},
	]}})
	_check(await _until(func() -> bool: return _d._played_beats.has("b-life"), 2.0) and not _d._beat_defer.has("b-life"),
		"a beat for %s plays at once (no wait)" % y)
	_check(await _until(func() -> bool: return not _life.has(y) and _office.characters[y].is_walking(), 2.0),
		"%s leaves the life and walks to ben" % y)
	_check(await _until(func() -> bool: return _life.has(y) and not bool(_d._busy.get(y, false)), 40.0),
		"after the beat %s is back in the life" % y)
	Feed.apply_update({"replace": {"beats": []}})


## Someone of the life at a place of this kind now (not walking; `around`: not away), or "".
func _at_place(place: String, around := false) -> String:
	var ids: Array = _life._people.keys()
	ids.sort()
	for id: String in ids:
		var p: Dictionary = _life._people[id]
		if bool(p["there"]) and String((p["spot"] as Dictionary)["place"]) == place and not _office.characters[id].is_walking() \
				and not (around and id in AWAY):
			return id
	return ""


# --- someone starts working: straight back to the desk ----------------------------------------------------------------

func _starts_working() -> void:
	var z := ""
	# one of a lounge game if one is on within 15 s (the life starts the next one 3 to 6 s after the last), so that
	# calling a game off is checked too
	await _until(func() -> bool: return _life._court.any(func(id: String) -> bool: return _d.padel.playing(id)), 15.0)
	for id: String in _life._court:
		if _life._people.has(id) and _d.padel.playing(id):
			z = id
	var game := not z.is_empty()
	if z.is_empty():
		z = _at_place("coffee")
	if z.is_empty():
		z = _at_place("talk")
	_check(not z.is_empty(), "someone of the life away from the desk")
	if z.is_empty():
		return
	var c: OfficeCharacter = _office.characters[z]
	_set_state(z, "working")
	_check(not _life.has(z), "%s works now: out of the life at once" % z)
	_check(await _until(func() -> bool: return c.is_walking(), 1.0), "%s walks back to the desk at once" % z)
	if game:
		_check(await _until(func() -> bool: return not _d.padel.playing(z), 2.0), "their lounge game is called off")
	_check(await _until(func() -> bool: return not c.is_walking() and _flat(c.global_position, _home(z)) < 0.3, 40.0)
		and await _until(func() -> bool: return c.base_move == "stype" and not c.asleep, 3.0),
		"%s is at the desk, typing (%s, %.2f m)" % [z, c.base_move, _flat(c.global_position, _home(z))])
	await _frames(60)
	_check(not _life.has(z) and _flat(c.global_position, _home(z)) < 0.3, "and stays there")
	_set_state(z, "around")


# --- the smoker, the terrace, the rope -----------------------------------------------------------------------------------

## A slot whose places send the smoker to smoke, who has level 5 to the terrace and someone else to the rope (then to a
## seat in the sofa corner); -1: none.
func _trips_slot() -> int:
	var s := LifePlan.slot_at(Feed.now()) + 1
	for k in 20000:
		var spots: Dictionary = _places_at(s + k)["spots"]
		var rope := false   # and after the rope, a seat in the sofa corner
		for id: String in spots:
			rope = rope or (id != ME and String(spots[id]["place"]) == "rope"
				and String((spots[id] as Dictionary).get("then", {}).get("key", "")).begins_with("seat:"))
		if rope and String(spots.get(SMOKER, {}).get("place", "")) == "smoke" \
				and String(spots.get(HIGH, {}).get("place", "")) == "terrace":
			return s + k
	return -1


func _trips() -> void:
	var slot := _trips_slot()
	_check(slot >= 0, "a slot with a smoke, the terrace and the rope")
	if slot < 0:
		return
	_most = 0
	_seen.clear()
	_clock(slot * LifePlan.SLOT_S + 5.0)
	_check(await _until(func() -> bool: return _life._slot == slot, 3.0), "the next slot")
	var roped := ""
	for id: String in _life._spots:
		if id != ME and String(_life._spots[id]["place"]) == "rope" and _life._people.has(id):
			roped = id
	var smoker: OfficeCharacter = _office.characters[SMOKER]
	_check(await _until(func() -> bool: return _d.smoke.smoking(SMOKER) and not smoker.is_walking(), 60.0)
		and _near_any(smoker.global_position, _life.spots_of("smoke"), 0.7),
		"the smoker smokes in the smoking corner")
	var high: OfficeCharacter = _office.characters[HIGH]
	_check(await _until(func() -> bool: return _there(HIGH), 60.0) and _flat(high.global_position, _life._spots[HIGH]["at"]) < 0.35
		and high.global_position.y > 4.0, "who has level 5 is out on the terrace")
	_check(not roped.is_empty(), "someone below level 5 goes to the terrace")
	if not roped.is_empty():
		var rc: OfficeCharacter = _office.characters[roped]
		_check(await _until(func() -> bool: return _at_key(roped, "seat"), 60.0) and rc.base_move == "sit",
			"%s sits in the sofa corner in the end" % roped)
		_check((_seen.get(roped, {}) as Dictionary).keys().any(func(k: String) -> bool: return k.begins_with("rope:")),
			"%s was at the rope first (%s)" % [roped, (_seen.get(roped, {}) as Dictionary).keys()])
		_check(_grumped.has(roped), "%s grumps at the rope" % roped)
	_check(_most <= OfficeLife.WALK_MOST,
		"the trips' slot: at most %d of the life walk at once (%d did: %s)" % [OfficeLife.WALK_MOST, _most, _most_who])


# --- the same places in another order ------------------------------------------------------------------------------------

func _order() -> void:
	var before := _keys()
	var queued := _life._queue.duplicate()
	var who := {}
	for id: String in _office.characters:
		who[id] = _office.characters[id]
	var people: Array = (Feed.snapshot["people"] as Array).duplicate(true)
	people.reverse()
	Feed.apply_update({"replace": {"people": people}})
	await _frames(3)
	_check(_life._slot == LifePlan.slot_at(Feed.now()) and _keys() == before and _life._queue == queued,
		"the people in another order: the same places, nobody sent anywhere")
	_check(who.keys().all(func(id: String) -> bool: return _office.characters.get(id) == who[id]), "and the same people")
	var again := _life.places(_life._plan)
	_check(_keys_of(again["spots"]) == before, "worked out again, the same places")


func _keys() -> Dictionary:
	return _keys_of(_life._spots)


static func _keys_of(spots: Dictionary) -> Dictionary:
	var out := {}
	for id: String in spots:
		out[id] = String(spots[id]["key"])
	return out


# --- ambient_banter -----------------------------------------------------------------------------------------------------

## A talk's beats say lines with ambient_banter on (some of fifty), none with it off; nor does an arrival at the rope.
func _banter() -> void:
	var talk := _a_talk()
	if talk.is_empty():
		var slot := LifePlan.slot_at(Feed.now()) + 1
		for k in 3000:
			if _talk_of_two(_places_at(slot + k)["spots"]):
				slot += k
				break
		_clock(slot * LifePlan.SLOT_S + 5.0)
		await _until(func() -> bool: return not _a_talk().is_empty(), 60.0)
		talk = _a_talk()
	_check(not talk.is_empty(), "a talk of two")
	if talk.is_empty():
		return
	var id := String(talk[0])
	var c: OfficeCharacter = _office.characters[id]
	var on := _beats_said(id, c)
	_features({"ambient_banter": false})
	var off := _beats_said(id, c)
	_check(on > 0 and off == 0, "a talk's beats: lines with ambient_banter on (%d of 50), none off (%d)" % [on, off])
	var p: Dictionary = _life._people[id]
	var kept: Dictionary = p["spot"]
	var k := _said.size()   # (by count, not time: the lines above were said in the same millisecond)
	p["spot"] = {"key": String(p["key"]), "place": "rope", "sc": kept["sc"]}   # as if they came to the rope
	p["said"] = -1
	_life._arrive(id, c, p)
	_check(c.act == "grump" and not _said.slice(k).any(func(s: Array) -> bool: return s[1] == id and s[2] != ZZZ),
		"ambient_banter off: a grump at the rope, and no line")
	p["spot"] = kept
	_life._arrive(id, c, p)   # back to the talk's seat
	_features({"ambient_banter": null})


func _beats_said(id: String, c: OfficeCharacter) -> int:
	var n := 0
	var p: Dictionary = _life._people[id]
	for i in 50:
		var k := _said.size()
		if not c.act.is_empty():
			c.stop_act()
		_life._beat(id, c, p)
		if _said.slice(k).any(func(s: Array) -> bool: return s[1] == id):
			n += 1
	return n


# --- the switches ------------------------------------------------------------------------------------------------------------

func _switches() -> void:
	for how: String in ["idle_trips off", "--no-trips"]:
		if how == "idle_trips off":
			_features({"idle_trips": false})
		else:
			Bench.args["no-trips"] = true
		_check(await _until(func() -> bool: return not _life.on() and _life._people.is_empty(), 2.0), "%s: no life" % how)
		_check(await _until(_settled, 60.0), "%s: everyone back at the desk%s" % [how, _unsettled()])
		var bad := PackedStringArray()
		for id: String in _office.characters:
			var c: OfficeCharacter = _office.characters[id]
			var st := String(Feed.presence(id).get("state", "around"))
			if (st in ["away", "offline"]) != c.asleep or (st == "working") != (c.base_move == "stype"):
				bad.append("%s (%s): %s%s" % [id, st, c.base_move, ", asleep" if c.asleep else ""])
		_check(bad.is_empty(), "%s: each one as presence says, as the office was (%s)" % [how, ", ".join(bad)])
		var t0 := Time.get_ticks_msec()
		var moved := false
		while Time.get_ticks_msec() - t0 < _ms(2.0):
			moved = moved or _office.characters.values().any(func(c: OfficeCharacter) -> bool: return c.is_walking())
			await get_tree().process_frame
		_check(not moved, "%s: and nobody walks" % how)
		if how == "idle_trips off":
			_features({"idle_trips": null})
		else:
			Bench.args.erase("no-trips")
		_check(await _until(func() -> bool: return _life.on() and not _life._people.is_empty(), 3.0),
			"%s, then on again: the life goes on" % how)


# --- a classroom drawn as the office ------------------------------------------------------------------------------------

func _classroom() -> void:
	var kept := WorldTheme.features_here
	var office: Dictionary = (Feed.snapshot["office"] as Dictionary).duplicate(true)
	var room := office.duplicate(true)
	room["theme"] = "school"
	room["layout"] = {"ref": "school:classroom"}
	WorldTheme.features_here = PackedStringArray()   # a build without the school
	_check(WorldTheme.kind_of(room) == WorldTheme.OFFICE, "a build without the school draws a classroom as the office")
	Feed.apply_update({"replace": {"office": room}})
	await _frames(5)
	_check(_life.on() and not _life._people.is_empty() and ClubLife.plan().sport == "office",
		"and it has the office's life")
	WorldTheme.features_here = kept
	Feed.apply_update({"replace": {"office": office}})
	await _frames(2)


# --- helpers -----------------------------------------------------------------------------------------------------------------

func _feed() -> Dictionary:
	var people: Array = []
	var presence := {}
	var scores := {}
	var i := 0
	for id: String in SEATS:
		people.append({"id": id, "kind": "human", "name": id.capitalize(), "seat": SEATS[id],
			"avatar": {"cast": CASTS[i % CASTS.size()], "name": id.capitalize(), "colour": "#5ff5d2"}})
		var st := "around"
		if id in WORKING:
			st = "working"
		elif id in AWAY:
			st = "away"
		elif id in OFFLINE:
			st = "offline"
		presence[id] = {"state": st}
		var n := 5 if id == HIGH else 2
		scores[id] = {"xp": 400 if n == 5 else 60, "coins": 10, "level": {"n": n, "name": "Level %d" % n, "progress": 0.0}}
		i += 1
	return {
		"spec": "agent-office-feed/0.1",
		"generated_at": T0,
		"viewer": {"person": ME, "roles": ["member"], "can": []},
		"office": {"id": "made-up-studio", "name": "Made-up Studio", "layout": {"ref": "default:studio"},
			"features": {"shop": false, "collectibles": false, "matches": false, "focus_rooms": false, "smack": false,
				"hello": true, "claps": true, "replies": true, "whats_new": false}},
		"people": people,
		"presence": presence,
		"scores": scores,
		"events": [],
		"waits": [],
		"shop": {"catalog": [{"id": "x-pipe", "item": "default:rubber-duck", "name": "Pipe", "slot": "smoke", "price": 0}],
			"inventory": {SMOKER: {"owned": ["x-pipe"]}}},
	}


func _process(_delta: float) -> void:
	if _life == null:
		return
	var walking := PackedStringArray()
	for id: String in _office.characters:
		var c: OfficeCharacter = _office.characters[id]
		if _life.has(id) and c.is_walking():
			walking.append("%s to %s" % [id, String(_life._people[id]["key"])])
			if _d.padel != null and _d.padel.playing(id):
				_game_walked[id] = true
		if id in _stay:
			_far[id] = maxf(float(_far.get(id, 0.0)), _flat(c.global_position, _home(id)))
			if _life.has(id):
				_joined[id] = true
	if walking.size() > _most:
		_most = walking.size()
		_most_who = ", ".join(walking)
	for id: String in _life._people:
		if _there(id):
			var key := String(_life._people[id]["key"])
			(_seen.get_or_add(id, {}) as Dictionary)[key] = true
			if key.begins_with("rope:") and (_office.characters[id] as OfficeCharacter).act == "grump":
				_grumped[id] = true


## Sets office.features flags (null removes one) and tells the office, as a server's next snapshot would.
func _features(f: Dictionary) -> void:
	var feats: Dictionary = (Feed.snapshot["office"] as Dictionary).get_or_add("features", {})
	for k: String in f:
		if f[k] == null:
			feats.erase(k)
		else:
			feats[k] = f[k]


func _set_state(id: String, state: String) -> void:
	var pres: Dictionary = (Feed.snapshot.get("presence", {}) as Dictionary).duplicate(true)
	pres[id] = {"state": state}
	Feed.apply_update({"replace": {"presence": pres}})


## Sends one event as a live update (the way a server's events arrive).
func _send(ev: Dictionary) -> void:
	_ev_n += 1
	ev["id"] = "t-%d" % _ev_n
	ev["at"] = _iso(Feed.now())
	Feed.apply_update({"events": [ev]})


## Sets the server's clock to `unix` (Feed.now).
func _clock(unix: float) -> void:
	Feed._server_unix += unix - Feed.now()


## Whether `id` is at a place of the life whose key starts with `key`, and not walking.
func _at_key(id: String, key: String) -> bool:
	return String(_life._people.get(id, {}).get("key", "")).begins_with(key) and _there(id)


func _there(id: String) -> bool:
	var p: Dictionary = _life._people.get(id, {})
	return not p.is_empty() and bool(p["there"]) and not _office.characters[id].is_walking()


## Everyone the life has is at their place, nobody waits to walk.
func _all_there() -> bool:
	return _life._queue.is_empty() and _life._people.keys().all(func(id: String) -> bool: return _there(id))


func _not_there() -> String:
	var out := PackedStringArray()
	for id: String in _life._people:
		if not _there(id):
			out.append("%s (%s)" % [id, _life._people[id]["key"]])
	return "" if out.is_empty() else " (not yet: %s)" % ", ".join(out)


func _near_any(at: Vector3, spots: Array, most: float) -> bool:
	return spots.any(func(s: Dictionary) -> bool: return _flat(at, s["at"]) < most)


## Everyone at their desk, in no scene and not walking.
func _settled() -> bool:
	for id: String in _office.characters:
		var c: OfficeCharacter = _office.characters[id]
		if c.dropping() or c.is_walking() or bool(_d._busy.get(id, false)) or _flat(c.global_position, _home(id)) > 0.3:
			return false
	return true


func _unsettled() -> String:
	var out := PackedStringArray()
	for id: String in _office.characters:
		var c: OfficeCharacter = _office.characters[id]
		if c.dropping() or c.is_walking() or bool(_d._busy.get(id, false)) or _flat(c.global_position, _home(id)) > 0.3:
			out.append("%s (walking %s, %.2f m from the desk)" % [id, c.is_walking(), _flat(c.global_position, _home(id))])
	return "" if out.is_empty() else " (not yet: %s)" % ", ".join(out)


func _home(id: String) -> Vector3:
	return _d.home_of(_office.characters[id])


static func _flat(a: Vector3, b: Vector3) -> float:
	return Vector2(a.x - b.x, a.z - b.z).length()


static func _iso(unix: float) -> String:
	return Time.get_datetime_string_from_unix_time(int(unix)) + "Z"


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: " + what)


## The real milliseconds that `seconds` of the office's time take (Engine.time_scale: SPEED after the names).
func _ms(seconds: float) -> int:
	return int(seconds * 1000.0 / Engine.time_scale)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


## Waits up to `seconds` (the office's time) for `cond`.
func _until(cond: Callable, seconds: float) -> bool:
	var end := Time.get_ticks_msec() + _ms(seconds)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()
