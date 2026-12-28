# SPDX-License-Identifier: Apache-2.0
class_name SchoolCrowd
extends LifeCrowd
## The class's life in the classroom (SchoolWorld): where the children are and what they do, from the layout's seat
## groups as in every world (WorldCrowd), with a classroom's beats in place of a club's.
##   stands     the desks: each child's own desk (the layout's fill order), where a child on a task now writes and a
##              child who is away dozes; the teacher at the teacher's desk (office.world.teacher)
##   clubhouse  children around: the reading corner's poufs (they read there), and the bunny's hutch
##   warmup     children around too: the rug, the craft table, the easel, the plant to water and the keyboard
## The moves are the classmates' own (their cast: write, read, a hand up, clap, paint, water, pet the bunny, a star
## jump; the teacher's desk, book, tea at the desk, a wave from it and a clap). A stand-in (the athletes' robot, until
## the classmates come) plays the nearest robot move instead, and is lifted onto the seats: its sitting pose is made
## for a lower seat than its size's.
## A classmate on a seat plays only the seated moves the room's furniture fits (the seat contract; the class's test
## tests/test_class_fit.gd measures every one of them, every cross-fade between them and the teacher's clap over the
## desk's moves, against the furniture): no act's hop or lean and no standing gesture there, the signs of life held to
## what fits (sit_still: no bob, no breath, the head turned at most SEATED_YAW, never up or down); a child's hello is a
## hand up, the teacher's a wave from the desk; one who dozes rests at the desk.
## The class's life (docs/worlds.md, "The classroom's life"; LifeCrowd on LifePlan's school plan, with
## office.features.idle_trips on, its default): through the school day the children practise (a book on a pouf in the
## reading corner, writing at their desks, explaining at the whiteboard, painting at the easel or drawing at the craft
## table, watering the plant, petting the bunny, the keyboard, star jumps on the rug), talk in twos (at the front, by
## the window, by the art corner), go on short trips (their cubby, the treasure chest, a look out of the window, a book
## from the shelf, a question for the teacher) and rest at their desks; after school hours the room is calm (a rest at
## the desk, a quiet talk, a book), and nobody dozes. The teacher stays at their desk. On the viewer's own screen their
## child keeps their desk (the first minute's rule: they find themselves at once), writing while the plan has them
## practise; other screens show them in the plan. Real events win at once: an ask or an answer on the class board
## (hands go up, a thank you), a hello (a wave, and one back), someone who comes or goes (WorldCrowd: a hello or a
## goodbye); the watch camera goes to it. The room changes a little each day (SchoolRoom: the easel's painting, the
## class's plant), and the whiteboard says what the class practised today (SchoolBoard.set_practised). Nothing about a
## child is counted or ranked: no sharpness, no dots, no number. The lines are the class's own (SchoolWorld.LINES and
## LIFE_LINES), the names in them isolated. With idle_trips off the classroom is as it was.

## The seats' heights (the classmates' seat contract: tools/build_classroom.gd SEAT_H, TEACHER_SEAT_H)
const CHILD_SEAT := 0.168
const TEACHER_SEAT := 0.382
## How far a seated classmate turns to look (radians, either way; LifeModifier.max_yaw)
const SEATED_YAW := 0.2
## The robots' sitting pose: its seat over its feet at the robot's own size (a stand-in is lifted by the difference)
const STAND_IN_SEAT := 0.15
## Where the class looks when it looks to the front: the whiteboard.
const BOARD_AT := Vector3(-5.9, 1.25, 0.2)
## The class bunny on its mat by the hutch (the children by it look at it).
const BUNNY_AT := Vector3(-5.08, 0.1, -2.75)
## How long a line rests after someone says it, in ms.
const LINE_REST_MS := 15000
## A spot's own work, by the start of the spot's id: [the classmates' move, the stand-in's]
const SPOT_MOVES := {
	"reading_": ["read", "sit"], "easel": ["paint", "idle"], "bunny_": ["petbunny", "idle"],
	"plants": ["water", "idle"],
	"craft_": ["write", "sit"], "keyboard": ["idle", "stype"],
}
## The class's practice places from the layout's spots, by the start of their ids (LifePlan.CLASS_MOST's places); the
## whiteboard's is EXPLAIN_AT, writing is at each child's own desk.
const CLASS_SPOTS := {"reading_": "read", "craft_": "draw", "easel": "paint", "plants": "plant", "bunny_": "bunny",
	"keyboard": "keys", "rug_": "jumps"}
## The whiteboard's place for a child who explains: by its end under the weather sticker, facing the class.
const EXPLAIN_AT := [Vector3(-5.5, 0, -0.9), 1.34]
## Where two talk (LifePlan.SCHOOL_TALKS), two twos at each place: the first two's places, then the second two's. The
## two face each other.
const TALKS_AT := {
	"front": [Vector3(-2.15, 0, 3.35), Vector3(-1.5, 0, 3.35), Vector3(-0.65, 0, 3.8), Vector3(0.0, 0, 3.8)],
	"window": [Vector3(-1.0, 0, -3.75), Vector3(-0.35, 0, -3.75), Vector3(2.2, 0, -3.75), Vector3(2.85, 0, -3.75)],
	"art": [Vector3(-4.6, 0, -2.05), Vector3(-3.95, 0, -2.05), Vector3(-3.7, 0, -1.25), Vector3(-3.05, 0, -1.25)],
}
## The trips' places (LifePlan.SCHOOL_TRIPS): [position, facing]. Before the cubbies, at the back windows onto the
## garden, before the reading corner's low bookshelf, in front of the teacher's desk; the treasure chest's is the
## layout's shop room's.
const TRIPS_AT := {
	"cubby": [[Vector3(-5.2, 0, 2.9), -PI / 2.0], [Vector3(-5.2, 0, 3.85), -PI / 2.0]],
	"window": [[Vector3(-2.0, 0, -4.0), PI], [Vector3(1.1, 0, -4.0), PI]],
	"books": [[Vector3(3.85, 0, -1.05), PI], [Vector3(4.75, 0, -1.05), PI]],
	"teacher": [[Vector3(-3.75, 0, -0.05), -PI / 2.0], [Vector3(-3.75, 0, 0.6), -PI / 2.0]],
}
## How lively each practice is for the watch camera (watch_spots: and one more for each child there).
const WATCH_WEIGHT := {"explain": 9, "jumps": 7, "paint": 6, "bunny": 5, "keys": 5, "read": 4, "draw": 4, "plant": 3}
const WATCH_DIST := 6.5        ## m: the watch camera's distance in the classroom
## A real event's moment: a child's own small moves wait this long (s); the watch camera shows it this long (ms).
const EVENT_HOLD := 4.0
const EVENT_WATCH_MS := 9000
const COUNT_US := 2000         ## the day's practice is counted at most this long a frame (_count)

var desk_play: DeskSquishies
var day_room: SchoolRoom             ## the world's (SchoolWorld.day_room): the day's painting and the class's plant
var _said := {}                  ## line -> when it was said last (ms)
var _tally: Dictionary = {}      ## the class's practice today so far: spot -> child-slots (the whiteboard's line)
var _tally_day := -1
var _tally_next := -1            ## the next slot to count
var _tally_ids: Array = []       ## the class it counts for (another class counts again)
var _event: Dictionary = {}      ## the real event the watch camera shows: {who, until (ms)}


func setup(w: SportWorld) -> void:
	super(w)
	Feed.event_arrived.connect(_on_event)
	if w is SchoolWorld:
		desk_play = DeskSquishies.new()
		add_child(desk_play)
		desk_play.setup(w, self)


## The class lives as the clubs do (office.features.idle_trips), but not in the Butterfly Garden, whose own play has the
## room (ClubLife.lives): there the class is as it was.
func _life_now() -> bool:
	return super() and not (world is SchoolWorld and (world as SchoolWorld).garden)


# --- the class's life: its places -------------------------------------------------------------------------------------

## The class's places for the life: the practice places from the layout's spots (their own ids, so each keeps its work:
## SPOT_MOVES) and the whiteboard's; the trips' places. No court and no pitch.
func _dress(w: SportWorld) -> void:
	var sw := w as SchoolWorld
	day_room = sw.day_room if sw != null else null
	for group: String in ["clubhouse", "warmup"]:
		for s: Dictionary in w.seats_in(group):
			for k: String in CLASS_SPOTS:
				if String(s["id"]).begins_with(k):
					_add_class_spot("class_" + String(CLASS_SPOTS[k]), s)
	_add_class_spot("class_explain", {"id": "board_explain", "position": EXPLAIN_AT[0], "facing": EXPLAIN_AT[1],
		"pose": "stand"})
	for trip: String in TRIPS_AT:
		for p: Array in TRIPS_AT[trip]:
			_add_spot("trip_" + trip, {"position": p[0], "facing": float(p[1])})
	var shop := w.room_by_id("shop")
	for p: Variant in shop.get("spots", []):
		_add_spot("trip_chest", {"position": _v3(p), "facing": float(shop.get("facing", 0.0))})


## A practice place: a spot of the life's own (_add_spot), sitting where the layout's spot is a seat (the poufs, the
## craft table's stools).
func _add_class_spot(group: String, s: Dictionary) -> void:
	_add_spot(group, s)
	var list: Array = _groups[group]
	(list[list.size() - 1] as Dictionary)["pose"] = String(s.get("pose", "stand"))


## The teacher is out of the plan: they stay at the teacher's desk.
func _busy() -> Array:
	var t := SchoolWorld.teacher()
	return [t] if not t.is_empty() else []


## A child's scene as this screen shows it: the plan's; the viewer's own child keeps their desk on their own screen
## (writing while the plan has them practise, else resting).
func _scene(id: String) -> Dictionary:
	var sc := super(id)
	if sc.is_empty() or id != OfficeActions.me():
		return sc
	var mine := sc.duplicate()
	mine["with"] = []
	mine["place"] = "class" if String(sc["kind"]) == "practise" else "rest"
	mine["spot"] = "write"
	mine["seat"] = 0
	return mine


## Who talks with this child on this screen: their two (the plan's), never the viewer, who keeps their desk.
func _talkers(id: String, sc: Dictionary) -> Array:
	var me := OfficeActions.me()
	var all: Array = [id]
	for o: Variant in sc.get("with", []):
		if String(o) != me:
			all.append(String(o))
	all.sort()
	return all


## Where a scene sits a child at their own desk: writing, or a rest.
static func _at_desk(sc: Dictionary) -> bool:
	var place := String(sc.get("place", ""))
	return place == "rest" or (place == "class" and String(sc.get("spot", "")) == "write")


## Where a person is: the teacher at the teacher's desk. With the class's life on, where the plan's scene has them
## (their desk for writing and a rest); without it (or for someone not in the plan yet: at their desk), the class as it
## was: a child on a task now (presence "working") at their desk, writing; a child around in a corner (the reading
## corner or the bunny's hutch, else the rug, the craft table, the easel, the plant or the keyboard; at their desk when
## the corners are full); a child away or offline dozes at their desk.
func _want(id: String) -> String:
	if id == SchoolWorld.teacher():
		return "stands"
	if _on:
		var sc := _scene(id)
		return "stands" if sc.is_empty() or _at_desk(sc) else super(id)
	# A connected child keeps their desk on their own screen, as in the daily plan.
	# Otherwise even the only student in a new garden always goes to a corner.
	if world.live and id == OfficeActions.me():
		return "stands"
	if String(Feed.presence(id).get("state", "around")) != "around":
		return "stands"
	var here := String(_place.get(id, ""))
	if here in ["clubhouse", "warmup"]:
		return here
	var first := "clubhouse" if absi(hash(id)) % 2 == 0 else "warmup"
	for p: String in [first, "warmup" if first == "clubhouse" else "clubhouse"]:
		if not _free_key(p).is_empty():
			return p
	return "stands"


## As the life's (LifeCrowd), with a child at their desk in one place whether they write or rest (they stay seated:
## the move changes, _mood), and each two of a talk at its own places.
func _key_of(id: String, want: String) -> String:
	if _on and id != SchoolWorld.teacher():
		var sc := _scene(id)
		if _at_desk(sc):
			return "seat"
		if String(sc.get("place", "")) == "talk" and sc.has("pair"):
			return "talk:%s_%d:%d/2" % [String(sc["talk"]), int(sc["pair"]), int(sc["seat"])]
	return super(id, want)


## A child on their feet has their work before them (the easel, the plant, the bunny): nobody turns from it.
func _may_turn(_at: String) -> bool:
	return false


## As the life's; nobody turns from what is before them (_may_turn): who stands faces their work, the board or their
## friend.
func _take_spot(id: String, place: String) -> Dictionary:
	var s := super(id, place)
	if not s.is_empty():
		s["turned"] = false
	return s


## A talk's place: the two's own pair of places (TALKS_AT), facing the other.
func _talk_spot(id: String, sc: Dictionary) -> Dictionary:
	var pts: Array = _talk_points(String(sc.get("talk", "")))
	var k := int(sc.get("pair", 0)) * 2
	if not sc.has("pair") or pts.size() < k + 2:
		return super(id, sc)
	var i := clampi(int(sc.get("seat", 0)), 0, 1)
	var p: Vector3 = pts[k + i]
	var d: Vector3 = pts[k + 1 - i] - p
	return {"position": p, "facing": atan2(d.x, d.z), "pose": "stand"}


func _talk_points(at: String) -> Array:
	return TALKS_AT.get(at, [])


## Who waits alone at a talk's place faces the room (by the window: the window).
func _alone_facing(at: String) -> float:
	return PI if at == "window" else PI * 0.75


## A practice's place, as a key: the spot and the child's number there.
func _drill_key(_id: String, sc: Dictionary) -> String:
	return "class:%s:%d" % [String(sc.get("spot", "")), int(sc.get("seat", 0))]


## A practice's spot: the place's own (CLASS_SPOTS, EXPLAIN_AT) by the child's number there; {} for writing (their own
## desk) or a place with no such spot.
func _drill_spot(_id: String, sc: Dictionary) -> Dictionary:
	var list: Array = _groups.get("class_" + String(sc.get("spot", "")), [])
	var i := int(sc.get("seat", 0))
	return (list[i] as Dictionary).duplicate() if i < list.size() else {}


## The classroom has no court and no pitch.
func _court_has(_id: String) -> bool:
	return false


## A rest is a rest at the desk: there is no practice to watch from it.
func _practice_on() -> bool:
	return false


## A practice's line: [key, who is with them]: the others at the craft table or on the rug.
func _drill_line(_id: String, sc: Dictionary) -> Array:
	var spot := String(sc.get("spot", ""))
	var with: Array = sc.get("with", [])
	if spot in ["draw", "jumps"] and not with.is_empty():
		return [spot + "_with", with]
	return [spot, []]


## The class's own words (SchoolWorld.LIFE_LINES), the names isolated.
func _life_text(key: String, names: Array) -> String:
	return WorldWords.life_line(key, names, SchoolWorld.LIFE_LINES)


## The practices worth a look: each place with children at it (WATCH_WEIGHT, and one more a child).
func _drill_watch(out: Array[Dictionary]) -> void:
	var at := {}   # spot -> the children at it now
	for id: String in _life_at:
		var k := String(_life_at[id])
		if k.begins_with("class:") and not _walking.has(id) and not _held.has(id) and _char(id) != null:
			(at.get_or_add(k.get_slice(":", 1), []) as Array).append(id)
	for spot: String in at:
		var ids: Array = at[spot]
		ids.sort()
		var mid := Vector3.ZERO
		for id: Variant in ids:
			mid += _char(String(id)).global_position
		out.append({"key": "class:" + spot, "at": mid / float(ids.size()), "dist": WATCH_DIST, "who": String(ids[0]),
			"weight": int(WATCH_WEIGHT.get(spot, 2)) + ids.size()})


## The scenes worth a look (LifeCrowd's, close up as the room is small), a real event's first.
func watch_spots() -> Array[Dictionary]:
	var out := super()
	for s: Dictionary in out:
		s["dist"] = minf(float(s["dist"]), WATCH_DIST)
	if _on and not _event.is_empty() and Time.get_ticks_msec() < int(_event["until"]):
		var who := String(_event["who"])
		var c := _char(who)
		if c != null:
			out.push_front({"key": "event@" + who, "at": c.global_position, "dist": WATCH_DIST, "who": who,
				"weight": 50})
	return out


# --- the room ---------------------------------------------------------------------------------------------------------

## This slot's room: the day's painting and plant (SchoolRoom); the whiteboard's line of what the class practised is
## counted as the day goes (_count). Another day, or another class, counts again.
func _practise() -> void:
	var d := plan.day_of(_slot)
	if day_room != null:
		day_room.show_day(plan.world_id, d)
	var ids: Array = []
	for p: Dictionary in world.world_people():
		ids.append(String(p.get("id", "")))
	ids.sort()
	if d != _tally_day or ids != _tally_ids:
		_tally_day = d
		_tally_ids = ids
		_tally = {}
		_tally_next = plan.school_start(_slot)
		_board_says([])


## The life stops (idle_trips off): as the life's (LifeCrowd); and who is at a place of the life's own (a practice's, a
## talk's or a trip's, not a spot of the class as it was) goes to the place presence asks for.
func _life_off() -> void:
	super()
	_event = {}
	for id: String in _place.keys():
		var key := String((_spot.get(id, {}) as Dictionary).get("key", ""))
		if String(_place[id]) != "stands" and key.get_slice(":", 0) != String(_place[id]):
			_place.erase(id)


## The life stops (idle_trips off): the room as it was.
func _stop_practice() -> void:
	if day_room != null:
		day_room.show_day("", -1)
	_tally_day = -1
	_tally_ids = []
	_tally = {}
	_board_says([])


func _board_says(spots: Array) -> void:
	var sw := world as SchoolWorld
	if sw != null and sw.board != null:
		sw.board.set_practised(spots)


## Counts the class's practice today, slot by slot from the first slot of school hours (LifePlan.school_start) up to
## this one, for at most COUNT_US a frame; then the whiteboard says what the class practised most (in LifePlan's order:
## no practice put first). The plan's, so every screen counts the same.
func _count() -> void:
	if plan == null or _tally_next < 0 or _tally_next > _slot:
		return
	var t0 := Time.get_ticks_usec()
	var busy := _busy()
	while _tally_next <= _slot and Time.get_ticks_usec() - t0 < COUNT_US:
		if not plan.is_night(_tally_next):
			var people: Dictionary = plan.plan(_tally_ids, _tally_next, busy)["people"]
			for id: Variant in people:
				var sc: Dictionary = people[id]
				if String(sc["kind"]) == "practise" and String(sc["place"]) == "class":
					_tally[sc["spot"]] = int(_tally.get(sc["spot"], 0)) + 1
		_tally_next += 1
	if _tally_next > _slot:
		_board_says(LifePlan.most_practised(_tally))


func _process(delta: float) -> void:
	super(delta)
	if desk_play != null:
		desk_play.tick(delta)
	if _on:
		_count()


# --- the class's life: what they do -----------------------------------------------------------------------------------

## As the life's mood. A child who stays where they are for a new scene (at their desk from writing to a rest, the same
## pouf for another book, the same two at the same places) has it there at once: its move, its line. A classmate who
## dozes off on their seat (the class as it was) stops what they did and rests at the desk.
func _mood(id: String) -> void:
	var c := _char(id)
	if _on and c != null and id != SchoolWorld.teacher() and not _walking.has(id) and _life_at.has(id):
		var sc := _scene(id)
		var was := scene_now(id)
		if not sc.is_empty() and sc != was and _key_of(id, _want(id)) == String(_life_at[id]):
			_at_scene[id] = sc
			var move := _base_for(id, c, sc)
			if not move.is_empty() and move != _base_for(id, c, was):
				c.set_base(move)
	super(id)
	if c != null and c.asleep and _is_sitting(id) and c.moves.has("desk") and c.base_move != "desk":
		c.set_base("desk")


## As every world, then the spot's work: at a desk writing (or sitting at it), in the reading corner reading, at
## the easel painting, by the plant watering, by the hutch petting the bunny. A stand-in on a seat is lifted onto it; a
## classmate on one sits still (sit_still) and, dozing, rests at the desk.
func _settle(id: String) -> void:
	super(id)
	var c := _char(id)
	if c == null:
		return
	var spot: Dictionary = _spot.get(id, {})
	var sitting := String(spot.get("pose", "stand")) == "sit"
	c.position.y = (spot.get("position", Vector3.ZERO) as Vector3).y + (_lift(id, c) if sitting else 0.0)
	sit_still(c, sitting)
	if c.asleep:
		if sitting and c.moves.has("desk"):
			c.set_base("desk")
		return
	var base := _spot_move(id, c)
	if not base.is_empty():
		c.set_base(base)


## Off their seat on the way to a new place: their signs of life back (sit_still).
func _go(id: String, want: String) -> void:
	if desk_play != null:
		desk_play.stop(id)
	var c := _char(id)
	if c != null:
		sit_still(c, false)
	await super(id, want)


## A hello after the drop-in: a classmate at a desk puts a hand up, the teacher waves from the desk (a wave's hop would
## lift them off the seat); a reader goes on reading; on their feet, and a stand-in anywhere, the wave.
func _hello(id: String, c: OfficeCharacter) -> void:
	if desk_play != null:
		desk_play.stop(id)
	if not (_is_sitting(id) and Classmates.is_classmate(c)):
		super(id, c)
	elif c.moves.has("deskwave"):
		_move_for(c, "deskwave", 2.0, "")
	elif not _spot_id(id).begins_with("reading_"):
		_move_for(c, "raisehand", 1.6, "")


## Someone came back or went away: as in every world (a hello, a goodbye), and the watch camera goes to them.
func _turn(id: String, gone: bool) -> void:
	if _on:
		_show_event(id)
	await super(id, gone)


## Someone new comes into the class once everyone is in place: as in every world (a drop-in, a hello), and the watch
## camera goes to them.
func add(id: String, order: int) -> void:
	if _on and world.is_crowd_ready():
		_show_event(id)
	await super(id, order)


func remove(id: String) -> void:
	if desk_play != null:
		desk_play.forget(id)
	super(id)


func hold_for(ids: Array, by: String) -> void:
	if desk_play != null:
		for id: String in ids:
			desk_play.stop(id)
	super(ids, by)


## A classmate on a seat holds to what the furniture fits (`on`), or gets back the signs of life on their feet: no idle
## bob or squash (OfficeCharacter.still) and no breath, the head turned to look at most SEATED_YAW and never up or
## down. Nothing for a stand-in.
static func sit_still(c: OfficeCharacter, on: bool) -> void:
	if not Classmates.is_classmate(c):
		return
	c.hold_still(1.0 if on else 0.0)
	if c.life == null:
		return
	c.life.damp = 0.0
	if not c.has_meta("life_free"):   # their own signs of life, to give back
		c.set_meta("life_free", [c.life.breath_amount, c.life.max_yaw, c.life.max_pitch])
	var free: Array = c.get_meta("life_free")
	c.life.breath_amount = 0.0 if on else float(free[0])
	c.life.max_yaw = SEATED_YAW if on else float(free[1])
	c.life.max_pitch = 0.0 if on else float(free[2])


## A small beat for what a child does: the teacher's at the desk; in the class's life by their scene; else the class's
## as it was, by the place presence gave them.
func _beat(id: String, c: OfficeCharacter) -> void:
	if id == SchoolWorld.teacher():
		_teacher_beat(c, randf())
		return
	if desk_play != null and desk_play.play_break(id):
		return
	if not _on or _scene(id).is_empty():
		_class_beat(id, c)
		return
	var sc := scene_now(id)
	var r := randf()
	var night := bool(sc.get("night", false))
	match String(sc.get("place", "")):
		"class":
			_practice_beat(id, c, String(sc.get("spot", "")), r, night)
		"talk":
			_talk_beat(id, c, sc, r)
		"trip":
			_trip_beat(c, String(sc.get("trip", "")), r)
		_:
			_desk_beat(id, c, r, night, false)


## The class as it was (the life off): a beat by the place presence gave the child.
func _class_beat(id: String, c: OfficeCharacter) -> void:
	var r := randf()
	var sid := _spot_id(id)
	if _is_sitting(id):
		if sid.begins_with("reading_"):
			# a reader looks up to a friend and says what happens in the book
			if r < 0.3:
				var o := _next_to(id, 1.8)
				if o != null:
					c.look_at_point(o.global_position + Vector3(0, 0.6, 0), 0.8)
					_talk(c, _line("clubhouse"), 2.6)
			elif r < 0.45:
				_talk(c, _line("clubhouse"), 2.4)
			else:
				c.look_at_point(Vector3.ZERO, 0.0)
			return
		# at a desk (or the craft table): write, sit back, put a hand up, look to the board, talk to a neighbour
		if r < 0.22:
			c.set_base(_mv(c, "desk", "sit") if c.base_move in ["write", "type"] else _mv(c, "write", "type"))
		elif r < 0.32:
			_move_for(c, "raisehand", 2.4, "")
			c.look_at_point(BOARD_AT, 0.8)
		elif r < 0.5:
			var o := _next_to(id, 1.4)
			if o != null:
				c.look_at_point(o.global_position + Vector3(0, 0.6, 0), 0.9)
				_talk(c, _line(String(_place.get(id, "stands"))), 2.6)
		elif r < 0.62:
			c.look_at_point(BOARD_AT, 0.8)
		elif r < 0.75:
			_talk(c, _line(String(_place.get(id, "stands"))), 2.4)
		else:
			c.look_at_point(Vector3.ZERO, 0.0)
		return
	match String(_place.get(id, "")):
		"warmup":
			if sid == "easel" or sid == "plants":
				if r < 0.3:
					_talk(c, _line("warmup"), 2.6)
				elif r < 0.4:
					_move_for(c, "starjump", 1.3, "cheer")
				return
			if r < 0.2:
				c.do_act("dance", 2.2)
			elif r < 0.35:
				_move_for(c, "clap", 2.0, "cheer")
			elif r < 0.5:
				var o := _next_to(id, 2.0)
				if o != null and not _is_sitting(String(o.person_id)):
					_face(c, o.global_position)
					_face(o, c.global_position)
					c.gesture("highfive", 1.0)
					o.gesture("highfive", 1.0)
			elif r < 0.62:
				_move_for(c, "starjump", 1.3, "cheer")
				_talk(c, _line("warmup"), 2.6)
			elif r < 0.75:
				c.do_act("wave", 1.1)
			else:
				_talk(c, _line("warmup"), 2.6)
		"clubhouse":   # by the bunny
			if r < 0.35:
				_talk(c, _line("clubhouse"), 2.6)
			elif r < 0.55:
				c.look_at_point(BUNNY_AT, 0.9)
			elif r < 0.7:
				_talk(c, _line("laugh"), 1.6)
			else:
				c.look_at_point(Vector3.ZERO, 0.0)
		_:
			if r < 0.3:
				c.do_act("wave", 1.1)
			elif r < 0.5:
				c.look_at_point(BOARD_AT, 0.8)
			else:
				c.look_at_point(Vector3.ZERO, 0.0)


## A practice's beat, at its place (the base move plays the practice itself: _life_move).
func _practice_beat(id: String, c: OfficeCharacter, spot: String, r: float, night: bool) -> void:
	match spot:
		"write":
			_desk_beat(id, c, r, night, true)
		"read":   # a reader looks up to a friend and says what happens in the book
			if r < (0.15 if night else 0.3):
				var o := _next_to(id, 1.8)
				if o != null:
					c.look_at_point(o.global_position + Vector3(0, 0.6, 0), 0.8)
					_talk(c, _line("hush" if night else "clubhouse"), 2.6)
			else:
				c.look_at_point(Vector3.ZERO, 0.0)
		"draw":   # at the craft table: a look at the friend's drawing, a word, a hand up to show it
			if r < 0.3:
				var o := _next_to(id, 1.2)
				if o != null:
					c.look_at_point(o.global_position + Vector3(0, 0.5, 0), 0.8)
					_talk(c, _line("warmup"), 2.6)
			elif r < 0.4:
				_move_for(c, "raisehand", 2.0, "")
			else:
				c.look_at_point(Vector3.ZERO, 0.0)
		"explain":   # at the whiteboard: talks to the class, turns to the board and back, a cheer at the end
			if r < 0.4:
				c.do_act("talk", 2.6)
				if randf() < 0.5:
					_talk(c, _line("board"), 2.6)
			elif r < 0.6:
				c.look_at_point(BOARD_AT, 0.9)
			elif r < 0.75:
				_to_board(id, c)
			elif r < 0.85:
				c.do_act("cheer", 1.2)
			else:
				c.look_at_point(Vector3(-1.0, 0.8, 0.4), 0.6)
		"paint":
			if r < 0.3:
				_talk(c, _line("warmup"), 2.6)
			elif r < 0.5:
				c.look_at_point(c.global_position + _ahead(id) * 0.4 + Vector3(0, 0.5, 0), 0.9)
			else:
				c.look_at_point(Vector3.ZERO, 0.0)
		"plant":
			if r < 0.3:
				_talk(c, _line("plant"), 2.6)
			else:
				c.look_at_point(c.global_position + _ahead(id) * 0.3 + Vector3(0, 0.4, 0), 0.9)
		"bunny":
			if r < 0.35:
				_talk(c, _line("bunny"), 2.6)
			elif r < 0.7:
				c.look_at_point(BUNNY_AT, 0.9)
			else:
				_talk(c, _line("laugh"), 1.6)
		"keys":   # the keyboard: hands over the keys (the classmates have no move of their own for it), a song, a dance
			if r < 0.45:
				c.do_act("talk", 2.4)
			elif r < 0.65:
				_talk(c, _line("keys"), 2.6)
			elif r < 0.78:
				c.do_act("dance", 2.2)
			else:
				c.look_at_point(c.global_position + _ahead(id) * 0.35 + Vector3(0, 0.5, 0), 0.8)
		"jumps":   # star jumps on the rug, a clap, a high five with a friend on the rug
			if r < 0.4:
				_move_for(c, "starjump", 1.3, "cheer")
			elif r < 0.55:
				_move_for(c, "clap", 2.0, "cheer")
			elif r < 0.7:
				var o := _next_to(id, 1.8)
				if o != null and String(scene_now(String(o.person_id)).get("spot", "")) == "jumps":
					_face(c, o.global_position)
					_face(o, c.global_position)
					c.gesture("highfive", 1.0)
					o.gesture("highfive", 1.0)
			elif r < 0.8:
				c.do_act("dance", 2.2)
			elif r < 0.9:
				_talk(c, _line("rug"), 2.4)


## At their own desk: writing (with a pause, a hand up, a look to the board or at who explains there, a word with a
## neighbour), or a rest (looks round, a word, a little writing); after school, quietly.
func _desk_beat(id: String, c: OfficeCharacter, r: float, night: bool, writing: bool) -> void:
	if night:
		if r < 0.25:
			var o := _next_to(id, 1.4)
			if o != null:
				c.look_at_point(o.global_position + Vector3(0, 0.6, 0), 0.7)
		elif r < 0.32:
			_talk(c, _line("hush"), 2.0)
		else:
			c.look_at_point(Vector3.ZERO, 0.0)
		return
	if r < 0.15:
		_move_for(c, "desk" if writing else "write", 3.0, "")
	elif r < 0.27:
		_move_for(c, "raisehand", 2.4, "")
		c.look_at_point(_front_look(), 0.8)
	elif r < 0.42:
		var o := _next_to(id, 1.4)
		if o != null:
			c.look_at_point(o.global_position + Vector3(0, 0.6, 0), 0.9)
			_talk(c, _line("stands"), 2.6)
	elif r < 0.6:
		c.look_at_point(_front_look(), 0.8)
	else:
		c.look_at_point(Vector3.ZERO, 0.0)


## A talk of two: face the friend, talk (after school more quietly), laugh, a high five.
func _talk_beat(id: String, c: OfficeCharacter, sc: Dictionary, r: float) -> void:
	var o: OfficeCharacter = null
	for oid: Variant in _talkers(id, sc):
		var other := _char(String(oid))
		if String(oid) != id and other != null and not _walking.has(String(oid)) and not _held.has(String(oid)) \
				and String(_life_at.get(String(oid), "")).begins_with("talk:"):
			o = other
			break
	if o == null:   # the friend is on their way: a look round the room
		c.look_at_point(Vector3(0, 0.8, 0) if r < 0.5 else Vector3.ZERO, 0.6 if r < 0.5 else 0.0)
		return
	_face(c, o.global_position)
	var quiet := bool(sc.get("night", false))
	if r < 0.5:
		c.do_act("talk", 2.6)
		if randf() < (0.2 if quiet else 0.45):
			_talk(c, _line("hush" if quiet else "chat"), 2.6)
	elif r < 0.62 and not quiet:
		c.do_act("cheer", 1.0)
		_talk(c, _line("laugh"), 1.6)
	elif r < 0.72 and not quiet:
		_face(o, c.global_position)
		c.gesture("highfive", 1.0)
		o.gesture("highfive", 1.0)
	else:
		c.look_at_point(o.global_position + Vector3(0, 0.8, 0), 0.9)


## A trip's beat: a look at what is there, a word about it; a question for the teacher, and the teacher's answer.
func _trip_beat(c: OfficeCharacter, trip: String, r: float) -> void:
	var id := c.person_id
	var ahead := c.global_position + _ahead(id) * 0.6
	match trip:
		"teacher":
			var t := _char(SchoolWorld.teacher())
			if t != null:
				c.look_at_point(t.global_position + Vector3(0, 1.0, 0), 0.9)
			if r < 0.45:
				c.do_act("talk", 2.4)
				_talk(c, _line("ask_teacher"), 2.4)
				if t != null and _ok(t) and not t.asleep:
					t.look_at_point(c.global_position + Vector3(0, 0.8, 0), 0.9)
					get_tree().create_timer(2.6).timeout.connect(_teacher_answer.bind(weakref(t), weakref(c)), CONNECT_ONE_SHOT)
		"window":
			if r < 0.3:
				_talk(c, _line("window"), 2.6)
			else:
				c.look_at_point(ahead + Vector3(0, 0.9, 0), 0.8)
		"books":
			if r < 0.3:
				_talk(c, _line("books"), 2.4)
			else:
				c.look_at_point(ahead + Vector3(0, 0.4, 0), 0.8)
		"chest":
			if r < 0.3:
				c.do_act("cheer", 1.0)
				_talk(c, _line("chest"), 2.4)
			else:
				c.look_at_point(ahead + Vector3(0, 0.3, 0), 0.8)
		_:   # their cubby
			if r < 0.25:
				_talk(c, _line("cubby"), 2.4)
			else:
				c.look_at_point(ahead + Vector3(0, 0.5, 0), 0.8)


## The teacher's answer to a child's question, a moment after it (_trip_beat): none when either of them has left, or the
## whole class has closed, before it.
func _teacher_answer(teacher: WeakRef, child: WeakRef) -> void:
	var t := teacher.get_ref() as OfficeCharacter
	if _ok(t) and _ok(child.get_ref() as OfficeCharacter):
		_talk(t, _line("help"), 2.4)


## The teacher at the teacher's desk: writes, reads to the class, has a cup of tea, claps a "well done" (their hands
## over the desk: a gesture over their writing or their resting arms), waves, and talks. A stand-in sips, waves and
## claps as before. In the class's life the teacher looks at who explains at the whiteboard.
func _teacher_beat(c: OfficeCharacter, r: float) -> void:
	if r < 0.2:
		c.set_base(_mv(c, "desk", "sit") if c.base_move in ["write", "type"] else _mv(c, "write", "type"))
	elif r < 0.35:
		_move_for(c, "read", 6.4, "")
	elif r < 0.48:
		_move_for(c, "desksip", 4.0, "sip")
	elif r < 0.6:
		if not c.moves.has("deskwave"):
			_move_for(c, "clap", 2.0, "")
		elif c.base_move in ["desk", "write"]:
			c.gesture("clap", 2.0)
		_talk(c, _line("teacher"), 2.6)
	elif r < 0.7:
		if c.moves.has("deskwave"):
			_move_for(c, "deskwave", 2.0, "")
		else:
			c.do_act("wave", 1.1)
	elif r < 0.82:
		_talk(c, _line("teacher"), 2.8)
	else:
		var ex := _explainer()
		c.look_at_point(ex.global_position + Vector3(0, 0.8, 0) if ex != null else Vector3(0, 0.6, 0.5), 0.6)


## Who explains at the whiteboard now (there, not on their way), or null.
func _explainer() -> OfficeCharacter:
	if not _on:
		return null
	for id: String in _life_at:
		if String(_life_at[id]).begins_with("class:explain:") and not _walking.has(id):
			return _char(id)
	return null


## Where a child at their desk looks to the front: at who explains at the whiteboard, else the board.
func _front_look() -> Vector3:
	var ex := _explainer()
	return ex.global_position + Vector3(0, 0.8, 0) if ex != null else BOARD_AT


## The one who explains turns to the board for a moment, then back to the class.
func _to_board(id: String, c: OfficeCharacter) -> void:
	_face(c, BOARD_AT)
	await _wait(2.4)
	if _ok(c) and not _walking.has(id) and String(_life_at.get(id, "")).begins_with("class:explain:"):
		c.face_dir = float((_spot.get(id, {}) as Dictionary).get("facing", c.face_dir))
		c.settle_turn = true


## The way the person's spot faces, as a flat direction.
func _ahead(id: String) -> Vector3:
	var f := float((_spot.get(id, {}) as Dictionary).get("facing", 0.0))
	return Vector3(sin(f), 0.0, cos(f))


# --- real events ------------------------------------------------------------------------------------------------------

## Something real happens (the feed's events, while the class lives): an ask on the class board (or a post, a wait
## opened there): the child's hand goes up and the one asked looks at them; an answer on it (or a reply, a wait closed):
## a hand up, and the one helped says thank you; a hello: a wave, and one back. At once, where they are, before their
## own small moves; the watch camera goes to it. Nothing for someone still in the air (their drop-in).
func _on_event(ev: Dictionary) -> void:
	if not _on or world == null:
		return
	var what := ""
	match String(ev.get("kind", "")):
		"ask", "post", "wait_opened":
			what = "ask"
		"answer", "fast_answer", "reply", "wait_closed":
			what = "answer"
		"hello":
			what = "hello"
	if what.is_empty() or (what != "hello" and BoardState.event_thread(ev).is_empty()):   # the board's asks and answers
		return
	var actor := Feed.shown_for(String(ev.get("actor", "")))
	var c := _char(actor)
	if c == null or not _ok(c) or _held.has(actor) or c.dropping():
		return
	var targets: Array = ev.get("targets", [])
	var target := Feed.shown_for(String(targets[0])) if not targets.is_empty() else ""
	_react(actor, c, what)
	_show_event(actor)
	var tc := _char(target) if target != actor else null
	if tc == null:
		return
	_beat_in[target] = maxf(float(_beat_in.get(target, 0.0)), EVENT_HOLD)
	await _wait(0.7)
	if not _ok(tc) or not _ok(c) or _held.has(target) or tc.dropping():
		return
	match what:
		"ask":
			tc.look_at_point(c.global_position + Vector3(0, 0.8, 0), 0.9)
		"answer":
			_react(target, tc, "thanks")
		"hello":
			_react(target, tc, "hello")


## A child's (or the teacher's) moment in a real event: a hello's wave (_hello); else their line, and a hand up at a
## desk, a wave or a cheer on their feet, a wave as they walk; the teacher waves or claps from the teacher's desk.
func _react(id: String, c: OfficeCharacter, what: String) -> void:
	if desk_play != null:
		desk_play.stop(id)
	_beat_in[id] = maxf(float(_beat_in.get(id, 0.0)), EVENT_HOLD)
	if what == "hello":
		if _walking.has(id):
			c.gesture("wave", 1.2)
		else:
			_hello(id, c)
		return
	var text := _line(what)
	if not text.is_empty() and world.take_chatter(c, 2.6, float(c.def.get("height_m", 1.4))):
		c.say(Hebrew.say(text), 2.6)
	if _walking.has(id):
		c.gesture("wave", 1.2)
	elif id == SchoolWorld.teacher():
		if what == "ask" and c.moves.has("deskwave"):
			_move_for(c, "deskwave", 2.0, "")
		elif c.moves.has("deskwave") and c.base_move in ["desk", "write"]:
			c.gesture("clap", 2.0)
		else:
			c.do_act("wave", 1.1)
	elif _is_sitting(id) and Classmates.is_classmate(c):
		if not _spot_id(id).begins_with("reading_"):
			_move_for(c, "raisehand", 2.4, "")
	else:
		c.do_act("wave" if what == "ask" else "cheer", 1.4)


## The watch camera shows this child next, at once while it shows the class's scenes (LifeWatch.now).
func _show_event(id: String) -> void:
	_event = {"who": id, "until": Time.get_ticks_msec() + EVENT_WATCH_MS}
	if watch != null:
		watch.now()


# --- the spots' moves -------------------------------------------------------------------------------------------------

## What a person does at their spot now: at a desk the classmates write (or sit at it), a stand-in types or sits; the
## teacher at their desk; elsewhere the spot's own work (SPOT_MOVES); "" for none (on their feet on the rug). In the
## class's life, what their scene is (_life_move).
func _spot_move(id: String, c: OfficeCharacter) -> String:
	var sid := _spot_id(id)
	if sid == "teacher_desk":
		return _mv(c, "write", "type") if randf() < 0.5 else _mv(c, "desk", "sit")
	if _on and not scene_now(id).is_empty():
		return _base_for(id, c, scene_now(id))
	if sid.begins_with("desk_"):
		var busy := String(Feed.presence(id).get("state", "")) == "working" or randf() < 0.4
		return _mv(c, "write", "type") if busy else _mv(c, "desk", "sit")
	for k: String in SPOT_MOVES:
		if sid.begins_with(k):
			return _mv(c, String(SPOT_MOVES[k][0]), String(SPOT_MOVES[k][1]))
	return ""


## A scene's move where the child is: at their own desk writing, else sitting at it (a rest, or a place that was full);
## elsewhere the scene's (_life_move).
func _base_for(id: String, c: OfficeCharacter, sc: Dictionary) -> String:
	if _spot_id(id).begins_with("desk_"):
		var writing := String(sc.get("place", "")) == "class" and String(sc.get("spot", "")) == "write"
		return _mv(c, "write", "type") if writing else _mv(c, "desk", "sit")
	return _life_move(c, sc)


## The move of a scene: writing at the desk (a rest: sitting at it), a book on a pouf, drawing at the craft table, the
## brush at the easel, the watering can, petting the bunny, the keyboard (no move of its own yet: standing at it, the
## stand-in's typing); "" on their feet (the whiteboard, the rug, a talk, a trip).
func _life_move(c: OfficeCharacter, sc: Dictionary) -> String:
	if String(sc.get("place", "")) == "rest":
		return _mv(c, "desk", "sit")
	if String(sc.get("place", "")) != "class":
		return ""
	match String(sc.get("spot", "")):
		"write":
			return _mv(c, "write", "type")
		"read":
			return _mv(c, "read", "sit")
		"draw":
			return _mv(c, "write", "sit")
		"paint":
			return _mv(c, "paint", "idle")
		"plant":
			return _mv(c, "water", "idle")
		"bunny":
			return _mv(c, "petbunny", "idle")
		"keys":
			return _mv(c, "idle", "stype")
	return ""


## The id of the person's spot: a corner's spot, else their home seat's.
func _spot_id(id: String) -> String:
	var sid := String((_spot.get(id, {}) as Dictionary).get("id", ""))
	if sid.is_empty():
		var c := _char(id)
		sid = String(c.get_meta("seat_id", "")) if c != null else ""
	return sid


## How far a seated person is lifted: not at all for the classmates (their seated moves fit the seats); a stand-in by
## the seat's height less its own sitting pose's.
func _lift(id: String, c: OfficeCharacter) -> float:
	if c.moves.has("desk"):
		return 0.0
	var seat := TEACHER_SEAT if _spot_id(id) == "teacher_desk" else CHILD_SEAT
	return seat - STAND_IN_SEAT * c.scale.y


## The classmates' `want` when the person has it, else the stand-in's move.
static func _mv(c: OfficeCharacter, want: String, stand_in: String) -> String:
	return want if c.moves.has(want) else stand_in


## Plays the classmates' `move` for `secs`, then back to what they were doing (nothing new while it plays already); a
## stand-in plays its act `stand_in` instead ("" for nothing).
func _move_for(c: OfficeCharacter, move: String, secs: float, stand_in: String) -> void:
	if c.moves.has(move):
		if c.base_move == move:
			return
		var back := c.base_move
		c.set_base(move)
		get_tree().create_timer(secs).timeout.connect(_restore_move.bind(weakref(c), move, back), CONNECT_ONE_SHOT)
	elif not stand_in.is_empty():
		c.do_act(stand_in, secs)


## A person can leave, or the whole class can close, before the short move ends.
func _restore_move(person: WeakRef, move: String, back: String) -> void:
	var c := person.get_ref() as OfficeCharacter
	if c != null and c.base_move == move:
		c.set_base(back)


## A line for the place that no one said in the last few seconds (two children never say the same thing at once).
func _line(place: String) -> String:
	var now := Time.get_ticks_msec()
	var some := world.crowd_lines(place).duplicate()
	some.shuffle()
	for l: Variant in some:
		if now - int(_said.get(l, -LINE_REST_MS)) >= LINE_REST_MS:
			_said[l] = now
			return String(l)
	return ""


func _is_sitting(id: String) -> bool:
	return String((_spot.get(id, {}) as Dictionary).get("pose", "stand")) == "sit"
