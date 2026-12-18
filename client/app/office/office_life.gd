class_name OfficeLife
extends Node
## The office's life (docs/worlds.md, "The office's life"): who does not work follows the office's plan for the slot
## (LifePlan, sport "office", as ClubLife.plan makes it), the same on every screen, and working people stay at their
## desks. Every app works the plan out from the office's id, the server's clock and who is around or away; nothing goes
## to the server. Who practises plays lounge padel (OfficePadel, game after game while the scene lasts; a third one
## watches by the court's door), a trip is a sketch at the whiteboard, a coffee, the terrace (level 5 and up, or a
## smoker; the others grump at the rope, then sit in the sofa corner) or a smoke break (smokers only: OfficeSmoke),
## talks are in twos on the lounge's bean bags, the sofa or the window bench (TALK_AT), and a rest or a nap is at the
## own desk (idle, a sip, a look; never typing; a nap is asleep with "Zzz…"). A place this office does not show (the
## local demo has no upper floor), one right behind the desk of someone who works (blocks), or one that is full, gives
## a coffee, else a rest at the desk. A line of the life is said only where its bubble covers the name of nobody who
## works (may_say): real work stays in sight; the talk goes on without words.
##
## Who joins (joins): around, and away as AWAY says; never working or offline, never the viewer on their own screen
## (they keep their desk), nobody in a focus room or the shop. The places come from the plan alone, in its order (whose
## scene began first, then by id), so every screen puts everyone in the same place; who is not here on a screen (the
## viewer, someone in a scene) leaves their place empty, and a talk's other one sits there alone. At most WALK_MOST walk
## to the life's places at once; who changes place after them waits, in the plan's order.
##
## The life never counts as busy: an event, a beat, a smack or a meeting takes a person from it at once, from where they
## stand (let_go, called by OfficeDirector._take: a lounge game is called off, a smoke break ends, a walk stops), and
## gives them back at its end (back, from OfficeDirector._done). Who starts working, or goes offline, leaves it and walks
## straight to the desk (drop). With office.features.idle_trips off, or the test switch --no-trips, there is no life
## (everyone walks back to the desk), and the office is as it was without it. The office only: a world of another kind
## (WorldTheme.kind_of) has a life of its own (LifeCrowd) or none.

## What people away do (the one choice, kept here): "calm" (LifePlan's calm mix by day: mostly a rest or a nap at the
## desk, now and then a quiet talk or a coffee), "full" (the day plan of people around) or "never" (asleep at the desk,
## out of the life). Their pill stays dim with 💤 whatever it says (NamePills reads presence).
const AWAY := "calm"
const WALK_MOST := 4                       ## at most this many walk to a place of the life at once
const BEAT_EVERY := Vector2(5.0, 9.0)      ## seconds between two small beats at a place
const QUIET_EVERY := Vector2(9.0, 16.0)    ## the same at night (outside office hours) and for who is away
const GAME_AGAIN := Vector2(3.0, 6.0)      ## seconds before a lounge game (and between two games of one scene)
const ROPE_S := 3.2                        ## at the terrace's rope: a grump and a line, then the sofa corner
## Where a talk in twos sits (LifePlan.OFFICE_TALKS): the layout's room (by id), the two of its spots the two take, and
## the way they face: "middle" (the room's middle: the bean bags' low table, the sofa's coffee table), else a yaw (the
## window bench faces into the room).
const TALK_AT := {
	"lounge": {"room": "lounge", "spots": [0, 2], "face": "middle"},
	"sofa": {"room": "sofa_corner", "spots": [0, 1], "face": "middle"},
	"nook": {"room": "reading_nook", "spots": [0, 1], "face": PI / 2.0},
}
## The sofa corner's seats for who was turned back at the rope, in this order (a seat the sofa's talk has is taken).
const SOFA_SEATS := [2, 0, 1]
const WATCH_AT := Vector3(0.0, 0.0, 0.9)   ## who watches the lounge game: this far from the court's last side door
## The life's places away from the desk (spots_of).
const PLACES := ["court", "watch", "talk", "sketch", "coffee", "terrace", "rope", "seat", "smoke"]
## Right behind a desk (blocks): at most x across, between y and z behind the back of who sits there, on its floor. Seen
## from the front a name there lies on the desk's (on a phone held sideways too): such a place is left out while that
## desk's person works. In the studio: the whiteboard and the sofa corner's chair, behind desk 03.
const BEHIND := Vector3(2.0, 0.3, 3.0)

var director: OfficeDirector
var office: Office
var _on := false                     ## the life runs now (lives)
var _dirty := true                   ## the feed changed: work the places out again
var _office_kind := false            ## the feed's world is the office (WorldTheme.kind_of), read when the feed changes
var _kind_dirty := true
var _slot := -1
var _plan: Dictionary = {}           ## this slot's plan (LifePlan.plan)
var _spots: Dictionary = {}          ## person id -> their place in it (places): {key, place, at, face, pose, sc, then}
var _order: Array[String] = []       ## the plan's people in its order
var _court: Array[String] = []       ## the lounge game's two, from the plan ([] without one)
var _people: Dictionary = {}         ## person id -> {key, spot, next, gen, there, beat_in, said, roped}: who the life has
var _queue: Array[String] = []       ## who waits to walk to their place (WALK_MOST at once)
var _gen := 0                        ## each walk's number: a walk that another one replaced does nothing when it ends
var _game_in := 0.0


func setup(d: OfficeDirector) -> void:
	director = d
	office = d.office
	name = "Life"
	Feed.changed.connect(_on_feed_changed)


func _on_feed_changed(_sections: PackedStringArray) -> void:
	_dirty = true
	_kind_dirty = true


# --- who is in it ------------------------------------------------------------------------------------------------------

## The life runs now: the office's world, with office.features.idle_trips on and no --no-trips.
func on() -> bool:
	return _on


## Whether a person is in the life on this screen now (or would be, once a scene that has them ends).
func joins(id: String) -> bool:
	if not _on or not office.characters.has(id) or id == OfficeActions.me():
		return false
	if not _joins_by_presence(_state(id)):
		return false
	return not (director.focus != null and director.focus.holds(id)) and not director.is_shopping(id)


## The life has this person now: at a place of it, or on the way.
func has(id: String) -> bool:
	return _people.has(id)


## Away from the desk in the life: at one of its places other than the desk, or on the way.
func away_from_desk(id: String) -> bool:
	var p: Dictionary = _people.get(id, {})
	return not p.is_empty() and not (bool(p["there"]) and String(p["key"]) in ["desk", "nap"])


## Presence changed: the places are worked out again (OfficeDirector.refresh_presence drops who stops joining).
func presence_changed() -> void:
	_dirty = true


## A scene takes a person (OfficeDirector._take): out of the life while it plays, where they stand. A lounge game of
## theirs is called off, a smoke break ends, a walk stops, and they get up from a seat.
func let_go(id: String) -> void:
	var p: Dictionary = _people.get(id, {})
	if p.is_empty():
		return
	_people.erase(id)
	_queue.erase(id)
	p["gen"] = -1
	var c: OfficeCharacter = office.characters.get(id)
	if c == null:
		return
	_leave(id, c, p)
	if c.is_walking():
		c.walk_to(PackedVector3Array())


## A scene is over for a person (OfficeDirector._done): true when they join the life, which then places them from where
## they stand (no walk when they stand at their place); false leaves them to the director.
func back(id: String) -> bool:
	if not joins(id):
		return false
	if not _people.has(id):
		_people[id] = _fresh()
	(_people[id] as Dictionary)["key"] = ""
	_want(id)
	return true


## Out of the life for good (they work now, or went offline, or the life stops): the scene stops, and they walk straight
## back to the desk, where their presence's base move takes over (OfficeDirector._done).
func drop(id: String) -> void:
	if not _people.has(id):
		return
	let_go(id)
	var c: OfficeCharacter = office.characters.get(id)
	if c == null:
		return
	director.claim(id)
	director.send_home(c)


## The person's character left the office.
func forget(id: String) -> void:
	_people.erase(id)
	_queue.erase(id)


static func _joins_by_presence(state: String) -> bool:
	return state == "around" or (state == "away" and AWAY != "never")


static func _state(id: String) -> String:
	return String(Feed.presence(id).get("state", "around"))


func _lives() -> bool:
	if not Feed.feature("idle_trips", true) or Bench.args.has("no-trips"):
		return false
	if _kind_dirty:
		_kind_dirty = false
		_office_kind = WorldTheme.kind_of(Feed.office()) == WorldTheme.OFFICE
	return _office_kind


static func _fresh() -> Dictionary:
	return {"key": "", "spot": {}, "gen": 0, "there": false, "beat_in": 0.0, "said": -1, "roped": -1}


# --- the plan and its places -------------------------------------------------------------------------------------------

## This slot's plan for who is around or away (on every screen the same: the feed's people, not this screen's), and
## everyone's place in it; who joins on this screen and is in no scene goes there.
func _refresh() -> void:
	_dirty = false
	_slot = LifePlan.slot_at(Feed.now())
	var ids: Array = []
	var calm: Array = []
	for p: Dictionary in Feed.shown_people():
		var id := String(p.get("id", ""))
		var st := _state(id)
		if not id.is_empty() and _joins_by_presence(st):
			ids.append(id)
			if st == "away" and AWAY == "calm":
				calm.append(id)
	_plan = ClubLife.plan().plan(ids, _slot, [], calm)
	var pl := places(_plan)
	_spots = pl["spots"]
	_order = pl["order"]
	_court = pl["court"]
	for id: String in _people.keys():
		if not joins(id):
			drop(id)
	for id in _order:
		if not office.characters.has(id) or director.is_busy(id) or not joins(id):
			continue
		if not _people.has(id):
			_people[id] = _fresh()
		_want(id)


## Everyone's place in a slot's plan (LifePlan.plan), in its order (whose scene began first, then by id): {spots: id ->
## {key, place, at, face, pose, sc, then}, order: the ids, court: the lounge game's two ([] without one)}. The places
## that have room for a few (the whiteboard, the coffee bar, the terrace, the rope, the smoking corner, the sofa
## corner's seats) go to who comes first. A place this office does not show, or a full one, gives a coffee, and else a
## rest at the desk. It reads only the plan and the office, so every screen works out the same places.
func places(plan: Dictionary) -> Dictionary:
	var spots := {}
	var court: Array[String] = []
	var people: Dictionary = plan.get("people", {})
	var order: Array[String] = []
	for id: Variant in people:
		order.append(String(id))
	order.sort_custom(func(a: String, b: String) -> bool:
		var fa := int(people[a]["first"])
		var fb := int(people[b]["first"])
		return fa < fb or (fa == fb and a < b))
	var work := _work_seats()
	var lists := {}
	for place: String in PLACES:
		var keep: Array[Dictionary] = []
		for s: Dictionary in spots_of(place):
			if not work.any(func(w: Dictionary) -> bool: return blocks(s, w)):
				keep.append(s)
		lists[place] = keep
	var padel: Array = plan.get("padel", [])
	if (lists["court"] as Array).size() == 2 and padel.size() >= 2:
		court = [String(padel[0]), String(padel[1])]
	var sofa_two := false
	for id in order:
		var sc: Dictionary = people[id]
		sofa_two = sofa_two or (String(sc["place"]) == "talk" and String(sc["talk"]) == "sofa")
	var used := {}
	for id in order:
		var sc: Dictionary = people[id]
		var s := {}
		match String(sc["place"]):
			"court":
				s = _pick(lists["court"], "court:%d" % int(sc["seat"]))
			"watch":
				s = _pick(lists["watch"], "watch") if not court.is_empty() else {}
			"talk":
				s = _pick(lists["talk"], "talk:%s:%d" % [String(sc["talk"]), int(sc["seat"])])
			"nap":
				s = {"key": "nap", "place": "nap"}
		if s.is_empty() and String(sc["place"]) in ["court", "watch", "trip"]:
			s = _trip_spot(id, String(sc["trip"]), used, lists, sofa_two)
		if s.is_empty():
			s = {"key": "desk", "place": "desk"}
		s["sc"] = sc
		if s.has("then"):
			(s["then"] as Dictionary)["sc"] = sc
		spots[id] = s
	return {"spots": spots, "order": order, "court": court}


## The desks (layout seats: {position, facing}) of who works now, by the feed's presence and seats: the same on every
## screen.
func _work_seats() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for p: Dictionary in Feed.shown_people():
		var seat: Dictionary = office.seats.get(String(p.get("seat", "")), {})
		if not seat.is_empty() and _state(String(p.get("id", ""))) == "working":
			out.append(seat)
	return out


## Whether the place `spot` ({at}) stands right behind the desk `seat` ({position, facing}): on its floor, behind the back
## of who sits there, as BEHIND says.
static func blocks(spot: Dictionary, seat: Dictionary) -> bool:
	var d: Vector3 = (spot["at"] as Vector3) - (seat["position"] as Vector3)
	var f := float(seat.get("facing", 0.0))
	var ahead := Vector3(sin(f), 0.0, cos(f))
	var back := -d.dot(ahead)
	var across := absf(d.dot(Vector3(ahead.z, 0.0, -ahead.x)))
	return absf(d.y) < 1.0 and across < BEHIND.x and back > BEHIND.y and back < BEHIND.z


## Whether a line of the life may show over `c` on this screen: its bubble covers the name of nobody who works. A line
## that would is not said (the talk goes on without words); events and beats say theirs as ever.
func may_say(c: OfficeCharacter, text: String) -> bool:
	if office.float_text == null or office.pills == null:
		return true
	var box := office.float_text.say_box(c, text, float(c.def.get("height_m", 1.4)))
	var names := office.pills.shown_rects()
	for id: String in names:
		if id != c.person_id and _state(id) == "working" and box.intersects(names[id]):
			return false
	return true


## Says a line of the life: with ambient_banter on, and where it may show (may_say).
func _say(c: OfficeCharacter, text: String) -> void:
	if not text.is_empty() and Feed.feature("ambient_banter", true) and may_say(c, text):
		c.say(text, OfficeDirector.SAY_S)


## A copy of the spot of `list` with this key, or {}.
static func _pick(list: Array, key: String) -> Dictionary:
	for s: Dictionary in list:
		if String(s["key"]) == key:
			return s.duplicate()
	return {}


## A trip's place: the whiteboard, the terrace (below level 5 and with no smoke: the rope, then a seat in the sofa
## corner), the smoking corner (smokers only), else the coffee bar; {} when all of it is full. Each place's spots go in
## their order (spots_of).
func _trip_spot(id: String, trip: String, used: Dictionary, lists: Dictionary, sofa_two: bool) -> Dictionary:
	match trip:
		"sketch":
			var s := _next_of(lists, used, "sketch")
			if not s.is_empty():
				return s
		"terrace":
			if (lists["terrace"] as Array).is_empty():
				pass
			elif _level(id) >= OfficeDirector.TERRACE_LEVEL or not OfficeSmoke.smokes_of(id).is_empty():
				var s := _next_of(lists, used, "terrace")
				if not s.is_empty():
					return s
			else:
				var s := _next_of(lists, used, "rope")
				if not s.is_empty():
					s["then"] = {"key": "desk", "place": "desk"}
					for seat: Dictionary in lists["seat"]:
						var k := String(seat["key"])
						if not used.has(k) and not (sofa_two and int(seat["room_spot"]) in TALK_AT["sofa"]["spots"]):
							used[k] = 1
							s["then"] = seat.duplicate()
							break
					return s
		"smoke":
			if not OfficeSmoke.smokes_of(id).is_empty():
				var s := _next_of(lists, used, "smoke")
				if not s.is_empty():
					return s
	return _next_of(lists, used, "coffee")


## The next free spot of a place (in its order), taken; {} when it is full.
static func _next_of(lists: Dictionary, used: Dictionary, place: String) -> Dictionary:
	var list: Array = lists[place]
	var i := int(used.get(place, 0))
	if i >= list.size():
		return {}
	used[place] = i + 1
	return (list[i] as Dictionary).duplicate()


## The spots of one of the life's places (PLACES) in this office, on the floors it shows, in the order they are taken:
## {key, place, at, face, pose (sit on a seat)}. The court's two ends and who watches it (none without a court, or with
## padel left out: Bench), each talk's two seats (TALK_AT), two at the whiteboard, the coffee bar's spots, the
## terrace's, two at its rope, the sofa corner's seats for who was turned back there (SOFA_SEATS), the smoking corner's.
func spots_of(place: String) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	match place:
		"court", "watch":
			if director.padel == null or not director.padel.has_court():
				return out
			var cm: Dictionary = director.padel.court
			var net := Vector3(float(cm["x"]), float(cm["y"]), float(cm["z"]))
			if place == "court":
				for seat in 2:
					var at := Vector3(float(cm["x"]), float(cm["y"]), float(cm["ends"][seat]))
					out.append({"key": "court:%d" % seat, "place": "court", "at": at, "face": _yaw(at, net)})
			else:
				var entry: Array = office.room("court").get("entry", [])
				if not entry.is_empty() and entry[entry.size() - 1] is Dictionary:
					var at := _v3((entry[entry.size() - 1] as Dictionary).get("outside", [])) + WATCH_AT
					out.append({"key": "watch", "place": "watch", "at": at, "face": _yaw(at, net)})
		"talk":
			for talk: String in TALK_AT:
				var t: Dictionary = TALK_AT[talk]
				var room := office.room_by_id(String(t["room"]))
				var spots: Array = room.get("spots", [])
				var idx: Array = t["spots"]
				for seat in idx.size():
					if int(idx[seat]) >= spots.size() or not office.shows(_v3(spots[int(idx[seat])])):
						continue
					var at := _v3(spots[int(idx[seat])])
					var face: float = _yaw(at, OfficeDirector._room_middle(room, at)) if t["face"] is String else float(t["face"])
					out.append({"key": "talk:%s:%d" % [talk, seat], "place": "talk", "at": at, "face": face, "pose": "sit"})
		"sketch":
			var board := director.whiteboard()
			if not board.is_empty():
				var along: Vector3 = board["along"]
				for i in 2:
					out.append({"key": "sketch:%d" % i, "place": "sketch",
						"at": (board["position"] as Vector3) + along * (0.45 if i == 0 else -0.45), "face": float(board["facing"])})
		"coffee":
			var kitchen := office.room("kitchen")
			var spots: Array = kitchen.get("spots", [])
			for i in spots.size():
				var at := _v3(spots[i])
				out.append({"key": "coffee:%d" % i, "place": "coffee", "at": at,
					"face": _yaw(at, OfficeDirector._room_middle(kitchen, at))})
		"terrace", "rope":
			var terrace := office.room("terrace")
			var spots: Array = terrace.get("spots", [])
			var b: Array = terrace.get("bounds", [])
			if spots.is_empty() or b.size() != 2:
				return out
			if place == "terrace":
				for i in spots.size():
					out.append({"key": "terrace:%d" % i, "place": "terrace", "at": _v3(spots[i]), "face": (float(i) - 1.5) * 0.35})
			else:   # in the corridor before the rope (the terrace's front), looking in
				var x0 := minf(float(b[0][0]), float(b[1][0]))
				var front := maxf(float(b[0][2]), float(b[1][2]))
				var y := minf(float(b[0][1]), float(b[1][1]))
				for i in 2:
					out.append({"key": "rope:%d" % i, "place": "rope", "at": Vector3(x0 + 3.0 + 1.6 * i, y, front + 0.75), "face": PI})
		"seat":
			var room := office.room_by_id(String(TALK_AT["sofa"]["room"]))
			var spots: Array = room.get("spots", [])
			for k: int in SOFA_SEATS:
				if k < spots.size() and office.shows(_v3(spots[k])):
					var at := _v3(spots[k])
					out.append({"key": "seat:%d" % k, "place": "seat", "at": at, "room_spot": k,
						"face": _yaw(at, OfficeDirector._room_middle(room, at)), "pose": "sit"})
		"smoke":
			if director.smoke == null:
				return out
			var spots: Array = office.room("smoke").get("spots", [])
			for i in spots.size():
				out.append({"key": "smoke:%d" % i, "place": "smoke", "at": _v3(spots[i]), "spot": i})
	return out


## Every spot of every place of the life in this office (spots_of), for checks.
func every_spot() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for place: String in PLACES:
		out.append_array(spots_of(place))
	return out


static func _level(id: String) -> int:
	return int(Feed.score(id).get("level", {}).get("n", 1))


## The place a person goes to now: their place in the plan (after the rope: the seat it sends them to). A new place sends
## them there (after the walkers ahead: _walk_some); the same one keeps them, with the slot's scene.
func _want(id: String) -> void:
	var p: Dictionary = _people[id]
	var s: Dictionary = _spots.get(id, {})
	if s.is_empty():
		s = {"key": "desk", "place": "desk", "sc": {}}
	if String(s["place"]) == "rope" and int(p["roped"]) == int((s["sc"] as Dictionary).get("key", -2)):
		s = s["then"]
	if String(s["key"]) == String(p["key"]):
		p["spot"] = s
		return
	p["next"] = s
	if not _queue.has(id):
		_queue.append(id)


# --- every frame -------------------------------------------------------------------------------------------------------

func _process(delta: float) -> void:
	if office == null:
		return
	if not _lives():
		if _on:
			_off()
		return
	if not _on or _dirty or LifePlan.slot_at(Feed.now()) != _slot:
		_on = true
		_refresh()
	if not _queue.is_empty():
		_walk_some()
	_game(delta)
	for id: String in _people:
		var p: Dictionary = _people[id]
		if not bool(p["there"]):
			continue
		p["beat_in"] = float(p["beat_in"]) - delta
		if float(p["beat_in"]) > 0.0:
			continue
		var c: OfficeCharacter = office.characters.get(id)
		if c != null and not c.is_walking():
			_beat(id, c, p)


## The life stops (idle_trips off): everyone in it walks back to the desk, to their presence's base move.
func _off() -> void:
	_on = false
	_queue.clear()
	for id: String in _people.keys():
		drop(id)
	_people.clear()
	_slot = -1
	_plan = {}
	_spots = {}
	_court = []


## Sends who waits to their places, while fewer than WALK_MOST of the life walk; who still drops in waits. Every walk
## of the life starts here: a smoke break walks its smoker itself and counts as one, a lounge game of the life starts
## where its two stand (OfficePadel.start), and a scene takes its people out of the life before it walks them
## (let_go). So at most WALK_MOST of the life walk at once.
func _walk_some() -> void:
	var walking := 0
	for id: String in _people:
		var c: OfficeCharacter = office.characters.get(id)
		if c != null and c.is_walking():
			walking += 1
	var i := 0
	while i < _queue.size() and walking < WALK_MOST:
		var id := _queue[i]
		var c: OfficeCharacter = office.characters.get(id)
		if c != null and c.dropping():
			i += 1
			continue
		_queue.remove_at(i)
		if c != null and _people.has(id) and _go(id, c, _people[id]):
			walking += 1


## To the place a person is sent to (their `next`): true when they walk (a smoke break walks them itself).
func _go(id: String, c: OfficeCharacter, p: Dictionary) -> bool:
	var s: Dictionary = p.get("next", {})
	p.erase("next")
	if s.is_empty():
		return false
	_leave(id, c, p)
	_gen += 1
	var g := _gen
	p["gen"] = g
	p["key"] = s["key"]
	p["spot"] = s
	p["there"] = false
	if String(s["place"]) == "smoke":
		if director.smoke.start(id, "", true):
			p["there"] = true   # the break walks them to the corner and plays there (OfficeSmoke)
			return true
		s = {"key": "desk", "place": "desk", "sc": s["sc"]}   # no free spot in the corner after all
		p["key"] = "desk"
		p["spot"] = s
	var at := director.home_of(c) if String(s["place"]) in ["desk", "nap"] else (s["at"] as Vector3)
	var d := c.global_position - at
	if Vector2(d.x, d.z).length() < 0.15 and absf(d.y) < 0.5:
		_arrive(id, c, p)
		return false
	_walk(id, c, p, at, g)
	return true


func _walk(id: String, c: OfficeCharacter, p: Dictionary, at: Vector3, g: int) -> void:
	if not await director.walk_to(c, at):
		return
	if int(p["gen"]) == g and is_same(_people.get(id), p):
		_arrive(id, c, p)


## At the place: the desk's rest (idle, awake) or nap (asleep), else the place's pose and way to face; the place's
## first line, once a scene.
func _arrive(id: String, c: OfficeCharacter, p: Dictionary) -> void:
	var s: Dictionary = p["spot"]
	var place := String(s["place"])
	p["there"] = true
	p["beat_in"] = randf_range(0.8, 2.4)
	if place in ["desk", "nap"]:
		director.settle_as(id, "around" if place == "desk" else "away")
		return
	c.asleep = false
	c.at_desk = false
	c.face_dir = float(s.get("face", c.rotation.y))
	c.settle_turn = place != "court"
	c.set_base("sit" if String(s.get("pose", "")) == "sit" and c.moves.has("sit") else "idle")
	director.settle_mood(id)
	c.look_at_point(Vector3.ZERO, 0.0)
	var sc: Dictionary = s.get("sc", {})
	if int(p["said"]) == int(sc.get("key", -2)):
		return
	p["said"] = int(sc.get("key", -2))
	match place:
		"sketch":
			c.do_act("talk", 2.2)
			_say(c, OfficeDirector.SKETCH_LINES.pick_random())
		"terrace":
			c.do_act("sip", 2.4)
			_say(c, OfficeDirector.TERRACE_LINES.pick_random())
		"rope":
			c.do_act("grump", 1.4)
			_say(c, OfficeDirector.ROPE_LINES.pick_random())
			p["beat_in"] = ROPE_S


## Leaving a place: its lounge game is called off, its smoke break ends, and they get up from its seat or nap.
func _leave(id: String, c: OfficeCharacter, p: Dictionary) -> void:
	var place := String((p["spot"] as Dictionary).get("place", ""))
	if place == "smoke" and director.smoke != null and director.smoke.smoking(id):
		director.smoke.stop(id)
	if place == "court" and director.padel != null and director.padel.playing(id):
		director.padel.call_off()
	if c.base_move == "sit":
		c.set_base("idle")
	if place == "nap" and c.asleep:
		c.asleep = false
		director.settle_mood(id)


## The lounge game: its two at their ends of the court play, again a few seconds after each game while the scene lasts.
func _game(delta: float) -> void:
	var pad := director.padel
	if pad == null or _court.size() < 2 or pad.on():
		return
	_game_in -= delta
	if _game_in > 0.0:
		return
	_game_in = randf_range(GAME_AGAIN.x, GAME_AGAIN.y)
	for id in _court:
		var p: Dictionary = _people.get(id, {})
		if p.is_empty() or not bool(p["there"]) or not String(p["key"]).begins_with("court:"):
			return
	pad.start(_court[0], _court[1], true)


## A small beat for what a person does at their place (fewer, and fewer words, at night and for who is away).
func _beat(id: String, c: OfficeCharacter, p: Dictionary) -> void:
	var s: Dictionary = p["spot"]
	var sc: Dictionary = s.get("sc", {})
	var quiet := bool(sc.get("night", false)) or bool(sc.get("calm", false))
	p["beat_in"] = randf_range(QUIET_EVERY.x, QUIET_EVERY.y) if quiet else randf_range(BEAT_EVERY.x, BEAT_EVERY.y)
	var place := String(s["place"])
	if place == "rope":   # turned back: on to the sofa corner
		p["roped"] = int(sc.get("key", -2))
		_want(id)
		return
	if place == "smoke":
		if director.smoke == null or not director.smoke.smoking(id):   # the break ended (nothing to light): the desk
			p["next"] = {"key": "desk", "place": "desk", "sc": sc}
			if not _queue.has(id):
				_queue.append(id)
		return
	if not c.act.is_empty():
		return
	var sit := c.base_move == "sit"
	var r := randf()
	match place:
		"talk":
			var o := _partner(id, sc)
			if o == null:
				if r < 0.4:
					_sip(c, sit)
				return
			c.look_at_point(o.global_position + Vector3(0, 1.0, 0), 0.9)
			if r < 0.6:
				if sit:
					c.gesture("talk", 2.4)
				else:
					c.do_act("talk", 2.4)
				if Feed.feature("ambient_banter", true) and randf() < (0.15 if quiet else 0.4):
					var line := director.brag(id) if randf() < 0.3 else ""
					_say(c, line if not line.is_empty() else director.line_of(c))
			elif r < 0.8:
				_sip(c, sit)
		"coffee", "terrace", "seat", "desk":
			if r < 0.4:
				_sip(c, sit)
			elif r < 0.65:
				c.look_at_point(office.camera_rig.camera.global_position, 0.5)
			else:
				c.look_at_point(Vector3.ZERO, 0.0)
		"sketch":
			if r < 0.55:
				c.do_act("talk", 2.2)
			else:
				c.look_at_point(Vector3.ZERO, 0.0)
		"watch":
			if director.padel == null:
				return
			var cm: Dictionary = director.padel.court
			c.look_at_point(Vector3(float(cm["x"]), float(cm["y"]) + 1.0, float(cm["z"])), 0.8)
			if r < 0.2 and not quiet and director.padel.on():
				c.do_act("cheer", 1.0)


func _sip(c: OfficeCharacter, sit: bool) -> void:
	if sit:
		c.gesture("sip", 2.2)
	else:
		c.do_act("sip", 2.2)


## The other one of a talk, at their seat of it now; null when they are not (on their way, in a scene, not here).
func _partner(id: String, sc: Dictionary) -> OfficeCharacter:
	for o: Variant in sc.get("with", []):
		var p: Dictionary = _people.get(String(o), {})
		if String(o) != id and not p.is_empty() and bool(p["there"]) and String(p["key"]).begins_with("talk:"):
			return office.characters.get(String(o))
	return null


static func _yaw(from: Vector3, to: Vector3) -> float:
	var d := to - from
	return atan2(d.x, d.z) if Vector2(d.x, d.z).length() > 0.01 else 0.0


static func _v3(a: Variant) -> Vector3:
	if a is Vector3:
		return a
	var arr: Array = a if a is Array else []
	return Vector3(float(arr[0]), float(arr[1]), float(arr[2])) if arr.size() == 3 else Vector3.ZERO
