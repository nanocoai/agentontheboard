class_name LifeCrowd
extends WorldCrowd
## The padel club's crowd with the club's life (LifePlan; docs/worlds.md, "The club's life"): while no match holds
## them, people practise, talk, go around and rest, as the plan has it for the slot, the same on every screen. Up to four
## practise on court 2 (CourtPractice draws them as the match court draws a match; who else practises does footwork
## beside the court), who talks stands with the others who talk at the same place (TALK_SPOTS) and turns to them, a
## trip goes where it is for (a drink at the bar, the club board, the shop, the balls, a stretch, a walk round the
## courts), a rest is on the person's own seat, and at night some nap there. Nobody dozes by day.
## The places keep the crowd's names (place_of: warmup for the court and footwork, clubhouse for a talk or a trip,
## stands for a rest), so the athletes' own lines fit them. The rest is WorldCrowd's: who comes in drops in at their
## place and waves, who comes back says hello, a match takes its players (hold) and gives them back (release), and the
## viewer keeps their own place in sight (front). On the viewer's own screen they are never on court or in a talk: court
## 2 shows the others' practice without them. At most WALK_MOST people walk at once; who changes scene after them waits,
## in the plan's order. A line says what happens (line_now: the scene of whom the camera follows, else one by turns), in
## the news ticker while it shows no news; a practice's line ends with the person's sharpness ("· ●●●○○") once they have
## a dot. With office.features.idle_trips off the club is as it was (WorldCrowd).
## The soccer club's crowd (SoccerLifeCrowd) is this one with its own places, drills and words: what differs is in the
## hooks below (_dress, _practise, _drill_key, _drill_spot, _drill_line, _drill_watch, _words, _life_text). So is the
## classroom's (SchoolCrowd), with the class's practice, its talks in twos and its own words.

const WALK_MOST := 6
## The places of a practice (the plan's): court 2's, the soccer pitch's drills, and the class's practice ("class": its
## spot says which). With footwork they are at the warm-up.
const DRILL_PLACES := ["court", "pen", "pass", "keepup", "sprint", "class"]
const LINE_EVERY := Vector2(12.0, 20.0)   ## seconds between two lines of the club's life
const DOOR_IN := 0.75                     ## m: where a player waits for the practice, inside court 2's door
## Where a talk is held (LifePlan.TALKS), in the order its people take the places: free ground by the bar's counter, on
## the terrace beside its sofas and between the courts.
const TALK_SPOTS := {
	"bar": [Vector3(6.43, 0, 0.4), Vector3(6.43, 0, 1.4), Vector3(6.43, 0, 2.4), Vector3(5.6, 0, 1.4)],
	"terrace_w": [Vector3(-6.9, 0, 4.3), Vector3(-6.1, 0, 4.3), Vector3(-6.5, 0, 3.6), Vector3(-7.3, 0, 3.8)],
	"terrace_e": [Vector3(2.8, 0, 1.4), Vector3(3.6, 0, 1.4), Vector3(3.2, 0, 2.0), Vector3(4.0, 0, 2.0)],
	"courtside": [Vector3(-0.35, 0, -15.0), Vector3(0.35, 0, -15.0), Vector3(0.0, 0, -15.6), Vector3(0.0, 0, -14.4)],
}
## Where the balls are collected (behind and beside the courts) and where a walk round the courts goes.
const BALL_SPOTS := [Vector3(12.6, 0, -8.0), Vector3(12.6, 0, -19.5), Vector3(0.0, 0, -19.0), Vector3(-12.6, 0, -19.5)]
const WALK_SPOTS := [Vector3(11.1, 0, -13.0), Vector3(-11.1, 0, -13.0), Vector3(12.6, 0, -17.3), Vector3(-12.6, 0, -8.0)]

var plan: LifePlan
var practice: CourtPractice
var watch: LifeWatch             ## the watch camera (after a while without a touch, it shows the club's scenes)
var watched := ""                ## whose scene the watch camera shows now: the line tells it
var _on := false                 ## the life is on (idle_trips): refresh and _process keep it
var _slot := -1
var _plan: Dictionary = {}       ## this slot's plan (LifePlan.plan)
var _court: Dictionary = {}      ## court 2's practice on this screen (LifePlan.court_of), or {}
var _court_c := Vector3.ZERO     ## court 2's middle
var _door_x := 0.0
var _life_at: Dictionary = {}    ## person id -> the place they were sent to (_key_of)
var _at_scene: Dictionary = {}   ## person id -> the scene of the place they were sent to
var _queue: Array[String] = []   ## who waits to walk (WALK_MOST at once)
var _line_in := 6.0
var _turn_i := 0
var _replan_soon := false


func setup(w: SportWorld) -> void:
	super(w)
	_dress(w)
	if w.camera_rig is WorldCamera:
		watch = LifeWatch.new()
		watch.name = "LifeWatch"
		watch.crowd = self
		add_child(watch)
	if _life_now():
		_on = true
		_replan()   # who comes in lands at their scene's place at once


## The club's own places for the life (spots of its own groups) and its practice: the padel club's, by its courts.
func _dress(w: SportWorld) -> void:
	for s: Dictionary in w.seats_in("warmup"):
		_add_spot("footwork" if s["position"].x > 0.0 else "trip_stretch", s)
	for s: Dictionary in w.seats_in("clubhouse"):
		if String(s["id"]) in ["counter_0", "counter_4"]:
			_add_spot("trip_drink", s)
	for room: String in ["board", "shop"]:
		var r := w.room_by_id(room)
		for p: Variant in r.get("spots", []):
			_add_spot("trip_" + room, {"position": _v3(p), "facing": float(r.get("facing", 0.0))})
	for p: Vector3 in BALL_SPOTS:
		_add_spot("trip_balls", {"position": p, "facing": PI if p.z > -13.0 else 0.0})
	for p: Vector3 in WALK_SPOTS:
		_add_spot("trip_walk", {"position": p, "facing": atan2(-p.x, -13.0 - p.z)})
	for c: Variant in w.layout.get("courts", []):
		var room := w.room_by_id(String((c as Dictionary).get("id", ""))) if c is Dictionary else {}
		if String(room.get("purpose", "")) == "court":
			_court_c = _v3((c as Dictionary).get("centre", [0, 0, 0]))
			_door_x = _court_c.x + float((c as Dictionary).get("width", 8.7)) / 2.0 - DOOR_IN
			practice = CourtPractice.new()
			practice.name = "CourtPractice"
			practice.setup(w, c)
			w.add_child(practice)
			break


## A spot of a group of the life's own. Each has an id (the seat's, else one of its own): a spot without one would read
## as the home seat of everyone who has none (WorldCrowd._free_key).
func _add_spot(group: String, s: Dictionary) -> void:
	if not _groups.has(group):
		_groups[group] = []
	var list: Array = _groups[group]
	var id := String(s.get("id", ""))
	list.append({"id": id if not id.is_empty() else "%s_%d" % [group, list.size()], "position": s["position"],
		"facing": float(s.get("facing", 0.0)), "pose": "stand", "own_way": bool(s.get("own_way", false))})


static func _v3(a: Variant) -> Vector3:
	return Vector3(float(a[0]), float(a[1]), float(a[2])) if a is Array and (a as Array).size() >= 3 else Vector3.ZERO


## Whether the club lives now: office.features.idle_trips (on unless the feed says off).
func _life_now() -> bool:
	return world != null and Feed.feature("idle_trips", true)


func remove(id: String) -> void:
	super(id)
	_life_at.erase(id)
	_at_scene.erase(id)
	_queue.erase(id)


## A match takes its players: the plan leaves them out from now on (_busy).
func hold_for(ids: Array, by: String) -> void:
	super(ids, by)
	if by == "match" and _on:
		_replan_soon = true


# --- the plan --------------------------------------------------------------------------------------------------------

## This slot's plan for the world's people (and bots); court 2's practice from it. On the viewer's own screen they are
## not on court (they keep their place in sight): the others practise without them, two at least.
func _replan() -> void:
	plan = ClubLife.plan()   # the app's one plan: the cards and the game read the same
	_slot = LifePlan.slot_at(Feed.now())
	var ids: Array = []
	for p: Dictionary in world.world_people():
		ids.append(String(p.get("id", "")))
	_plan = plan.plan(ids, _slot, _busy())
	_practise()


## This screen's practice from the slot's plan: court 2's people (the viewer left out on their own screen), and its drill
## to the court once it is another one.
func _practise() -> void:
	var court: Dictionary = _plan["court"]
	var me := OfficeActions.me()
	if not court.is_empty() and (court["ids"] as Array).has(me) and not world.front_places().is_empty():
		var rest: Array = []
		for id: Variant in court["ids"]:
			if String(id) != me:
				rest.append(String(id))
		court = LifePlan.court_of(rest, _plan["people"])
	if String(court.get("id", "")) != String(_court.get("id", "")) and practice != null:
		practice.practise(plan.practice_match(court))
	_court = court


## Who a match has now (the plan leaves them out): the match views' players, and the world's live match's by its times.
func _busy() -> Array:
	var out := []
	for id: String in _held:
		if held_by(id, "match"):
			out.append(id)
	var live := WorldFeed.live_match()
	var d := float(live.get("duration", 0.0))
	if not live.is_empty() and (d <= 0.0 or Feed.now() - Feed.parse_time(String(live.get("at", ""))) <= d):
		for side: Dictionary in WorldFeed.sides_of(live):
			for p: Dictionary in side["players"]:
				var id := String(p["id"])
				out.append(("bot:" + id.trim_prefix("bot:")) if bool(p.get("bot", false)) else id)
	return out


## A person's scene in this slot's plan ({} out of it), as this screen shows it: someone the screen's court does not
## have (the viewer's own screen) does footwork instead.
func _scene(id: String) -> Dictionary:
	var sc: Dictionary = (_plan.get("people", {}) as Dictionary).get(id, {})
	if String(sc.get("place", "")) == "court" and not (_court.get("ids", []) as Array).has(id):
		sc = sc.duplicate()
		sc["place"] = "footwork"
	return sc


## Who talks with this person on this screen: them and the others at the same talk, by id; never the viewer, who keeps
## their own place.
func _talkers(id: String, sc: Dictionary) -> Array:
	var me := OfficeActions.me() if not world.front_places().is_empty() else ""
	var all: Array = [id]
	for o: Variant in sc.get("with", []):
		if String(o) != me:
			all.append(String(o))
	all.sort()
	return all


# --- the places --------------------------------------------------------------------------------------------------------

## The place a person's scene asks for, by the crowd's names: warmup (the court, footwork), clubhouse (a talk, a trip),
## stands (a rest, a nap). The viewer's is the front; outside the plan (a match's player on their way back), presence's.
func _want(id: String) -> String:
	if not _on:
		return super(id)
	if id == OfficeActions.me() and not world.front_places().is_empty():
		return "front"
	var sc := _scene(id)
	if sc.is_empty():
		return super(id)
	var place := String(sc["place"])
	if place == "footwork" or DRILL_PLACES.has(place):
		return "warmup"
	if place in ["talk", "trip"]:
		return "clubhouse"
	return "stands"


## Where in its place a person's scene puts them, as a key (a new key: they go there): court:<their number>, footwork,
## talk:<place>:<their number>/<how many>, alone:<place>, trip:<trip>, seat; else the place itself.
func _key_of(id: String, want: String) -> String:
	if not _on or want == "front":
		return want
	var sc := _scene(id)
	if DRILL_PLACES.has(String(sc.get("place", ""))):
		return _drill_key(id, sc)
	match String(sc.get("place", "")):
		"footwork":
			return "footwork"
		"talk":
			var all := _talkers(id, sc)
			if all.size() < 2:
				return "alone:" + String(sc["talk"])
			return "talk:%s:%d/%d" % [String(sc["talk"]), all.find(id), all.size()]
		"trip":
			return "trip:" + String(sc["trip"])
		"rest", "nap":
			return "seat"
	return want


func _take_spot(id: String, place: String) -> Dictionary:
	if not _on or place == "front" or _scene(id).is_empty():
		return super(id, place)
	var sc := _scene(id)
	var s := {}
	if DRILL_PLACES.has(String(sc["place"])):
		s = _drill_spot(id, sc)
	match String(sc["place"]):
		"footwork":
			s = super(id, "footwork")
		"talk":
			s = _talk_spot(id, sc)
		"trip":
			s = super(id, "trip_" + String(sc["trip"]))
	if s.is_empty():   # a rest, a nap, or a full place: their seat
		s = super(id, "stands")
	# two of three who stand show their faces, as in the first minute: they turn to the camera's side at their place
	# (a talk's people turn to each other for a word, then back: _talk_beat); a spot made for its own way keeps it
	s["turned"] = String(s.get("pose", "stand")) == "stand" and place != "stands" and not bool(s.get("own_way", false)) \
		and _place.values().count(place) % 3 != 2
	_spot[id] = s
	_life_at[id] = _key_of(id, place)
	_at_scene[id] = sc
	return s


## A talk's place for one of its people: the talk's places in order (TALK_SPOTS), facing the middle of the group; who
## talks alone stands at its second place, facing the way of the place (_alone_facing).
func _talk_spot(id: String, sc: Dictionary) -> Dictionary:
	var pts: Array = _talk_points(String(sc["talk"]))
	if pts.is_empty():
		return {}
	var all := _talkers(id, sc)
	if all.size() < 2:
		return {"position": pts[1], "facing": _alone_facing(String(sc["talk"])), "pose": "stand"}
	var n := mini(all.size(), pts.size())
	var mid := Vector3.ZERO
	for i in n:
		mid += pts[i] as Vector3
	mid /= float(n)
	var i := all.find(id)
	var p: Vector3 = pts[i] if i < pts.size() else mid + Vector3(cos(i * 2.4), 0.0, sin(i * 2.4)) * 1.0
	var d := mid - p
	return {"position": p, "facing": atan2(d.x, d.z) if Vector2(d.x, d.z).length() > 0.01 else PI, "pose": "stand"}


## Whether a person waits at their practice's place for it to take them: court 2's door (CourtPractice._claim), a
## drill's place on the soccer pitch (PitchPractice).
func at_court(id: String) -> bool:
	var k := String(_life_at.get(id, ""))
	return _on and DRILL_PLACES.has(k.get_slice(":", 0)) and k.contains(":") and not _walking.has(id) \
		and not _held.has(id) and String(_place.get(id, "")) == "warmup"


# --- what each club does its own way -----------------------------------------------------------------------------------

## A drill's place in this person's practice, as a key (_key_of): court 2's door, by their number on the court.
func _drill_key(id: String, _sc: Dictionary) -> String:
	return "court:%d" % maxi(0, (_court.get("ids", []) as Array).find(id))


## Where a person waits for their practice (_take_spot): inside court 2's door, by their number on the court.
func _drill_spot(id: String, _sc: Dictionary) -> Dictionary:
	var k := maxi(0, (_court.get("ids", []) as Array).find(id))
	var z := _court_c.z + (1.0 if k % 2 == 0 else -1.0) * (0.8 + 0.8 * floorf(k / 2.0))
	return {"position": Vector3(_door_x, 0.0, z), "facing": -PI / 2.0, "pose": "stand"}


## Whether this person is in this screen's practice now (court 2's drill).
func _court_has(id: String) -> bool:
	return practice != null and practice.players_now().has(id)


## A practice's line: [key, who is with them] (_line_for): court 2's drill, with the others on the court.
func _drill_line(id: String, sc: Dictionary) -> Array:
	var with: Array = []
	for o: Variant in _court.get("ids", []):
		if String(o) != id:
			with.append(String(o))
	return ["court_" + String(sc["drill"]), with]


## The practice worth a look (watch_spots): court 2 once two play there.
func _drill_watch(out: Array[Dictionary]) -> void:
	var playing: Array = []
	var now: Array = practice.players_now() if practice != null else []
	for id: Variant in now:
		if held_by(String(id), "life"):
			playing.append(String(id))
	if playing.size() >= 2:
		playing.sort()
		out.append({"key": "court", "at": _court_c, "dist": 15.0, "who": playing[0], "weight": 10 + playing.size()})


## The practice stops (the life is off): court 2 lets its players go.
func _stop_practice() -> void:
	if practice != null:
		practice.practise({})


## The key of a line of the club's life (WorldWords.LIFE_LINES) for what the padel club's key says.
func _words(key: String) -> String:
	return key


## A line of the club's life for a key and the names of who is with them (WorldWords.life_line).
func _life_text(key: String, names: Array) -> String:
	return WorldWords.life_line(_words(key), names)


## The places of a talk (LifePlan.TALKS), in the order its people take them.
func _talk_points(at: String) -> Array:
	return TALK_SPOTS.get(at, [])


## The way who waits alone at a talk's place faces: the bar's counter, else the courts.
func _alone_facing(at: String) -> float:
	return PI / 2.0 if at == "bar" else PI


## The scene of the place a person was sent to (what they do there), or {}.
func scene_now(id: String) -> Dictionary:
	return _at_scene.get(id, {})


# --- every slot, every frame -----------------------------------------------------------------------------------------

## Everyone to the place their scene asks for (after the slot changes, a presence change, someone coming or going): a new
## place or a new spot in it sends them there, at most WALK_MOST at once (_send). Hello and goodbye as WorldCrowd says them.
func refresh() -> void:
	if world == null:
		return
	if not _life_now():
		if _on:
			_life_off()
		super()
		return
	_on = true
	_replan()
	for id: String in world.characters:
		var gone := _is_gone(id)
		var turned: bool = gone != bool(_gone.get(id, gone))
		_gone[id] = gone
		if _held.has(id):
			continue
		var c: OfficeCharacter = world.characters[id]
		var want := _want(id)
		var same := want == String(_place.get(id, "")) and _key_of(id, want) == String(_life_at.get(id, want))
		if same and want == "front" and _spot.has(id):
			same = _front() == (_spot[id] as Dictionary)["position"]
		if same:
			if not _walking.has(id):
				c.asleep = _dozes(id)
			_mood(id)
		elif c.dropping():
			_free_spot(id)
			_settle_now(id)
		else:
			_send(id)
		if turned and not c.dropping() and not (gone and want == "front"):
			_turn(id, gone)


## The life stops (idle_trips off): court 2 lets its players go, and everyone goes back to the places presence asks for.
func _life_off() -> void:
	_on = false
	_queue.clear()
	_life_at.clear()
	_at_scene.clear()
	_plan = {}
	_court = {}
	_slot = -1
	_stop_practice()
	if watch != null:
		watch.stop()


## Sends a person to their scene's place now, or after the walkers ahead of them (WALK_MOST); the viewer at once.
func _send(id: String) -> void:
	if _walkers() < WALK_MOST or id == OfficeActions.me():
		_queue.erase(id)
		_go(id, _want(id))
	elif not _queue.has(id):
		_queue.append(id)


func _walkers() -> int:
	var n := 0
	for id: String in _walking:
		if not _held.has(id):
			n += 1
	return n


func _process(delta: float) -> void:
	if world == null:
		return
	if not _life_now():
		if _on:
			refresh()   # back to the places presence asks for
		super(delta)
		return
	if not _on or LifePlan.slot_at(Feed.now()) != _slot or _replan_soon:
		_replan_soon = false
		refresh()
	while not _queue.is_empty() and _walkers() < WALK_MOST:
		var id: String = _queue.pop_front()
		var c := _char(id)
		if c == null or _held.has(id) or c.dropping():
			continue
		var want := _want(id)
		if want != String(_place.get(id, "")) or _key_of(id, want) != String(_life_at.get(id, "")):
			_go(id, want)
	for id: String in world.characters:
		if _held.has(id) or _walking.has(id):
			continue
		var c: OfficeCharacter = world.characters[id]
		if c.dropping():
			continue
		if c.asleep:
			_zzz_in[id] = float(_zzz_in.get(id, 5.0)) - delta
			if _zzz_in[id] <= 0.0:
				_zzz_in[id] = randf_range(5.0, 9.0)
				_talk(c, _line("doze"), 1.8)
			continue
		_beat_in[id] = float(_beat_in.get(id, 6.0)) - delta
		if _beat_in[id] <= 0.0:
			_beat_in[id] = randf_range(BEAT_EVERY.x, BEAT_EVERY.y)
			_beat(id, c)
	_line_in -= delta
	if _line_in <= 0.0:
		_line_in = randf_range(LINE_EVERY.x, LINE_EVERY.y)
		_tell()


## Nobody dozes by day: at night, who naps on their seat now, as the line says (the plan's scene: a rest that turns into
## a nap on the same seat sends nobody anywhere, so the scene they were sent for may still be the rest).
func _dozes(id: String) -> bool:
	if not _on:
		return super(id)
	return not _walking.has(id) and String(_scene(id).get("place", "")) == "nap" \
		and String((_spot.get(id, {}) as Dictionary).get("pose", "")) == "sit"


func _mood(id: String) -> void:
	if not _on:
		super(id)
		return
	var c := _char(id)
	if c == null:
		return
	if c.asleep:
		c.set_mood("tired")
	elif String(scene_now(id).get("place", "")) == "footwork" or DRILL_PLACES.has(String(scene_now(id).get("place", ""))):
		c.set_mood("focus")
	else:
		c.set_mood("")


## Awake: everyone but who naps (in the club's life, people away do not stand there quietly).
func awake(id: String) -> bool:
	if not _on:
		return super(id)
	var c := _char(id)
	return c != null and not c.asleep


## A small beat for what a person does where they are.
func _beat(id: String, c: OfficeCharacter) -> void:
	if not _on or String(_place.get(id, "")) == "front":
		super(id, c)
		return
	var sc := scene_now(id)
	var r := randf()
	if DRILL_PLACES.has(String(sc.get("place", ""))):   # at the practice's place, ready for it
		c.look_at_point(_court_c + Vector3(0, 1.0, 0), 0.8)
		return
	match String(sc.get("place", "")):
		"footwork":
			if r < 0.45:
				_jog(id, c)
			elif r < 0.7:
				c.gesture("lunge", 1.4)
			elif r < 0.85:
				c.do_act("cheer", 1.2)   # arms up: a stretch
			else:
				_talk(c, _line("warmup"), 2.4)
		"talk":
			_talk_beat(id, c, sc, r)
		"trip":
			_trip_beat(c, String(sc.get("trip", "")), r)
		"rest":
			if r < 0.2:
				c.do_act("cheer", 1.2)
				if randf() < 0.4:
					_talk(c, _line("stands"), 2.4)
			elif r < 0.35:
				c.do_act("wave", 1.1)
			elif r < 0.7:
				c.look_at_point(_court_c + Vector3(0, 1.0, 0), 0.6)
			else:
				c.look_at_point(Vector3.ZERO, 0.0)


func _talk_beat(id: String, c: OfficeCharacter, sc: Dictionary, r: float) -> void:
	var o: OfficeCharacter = null
	for oid: Variant in _talkers(id, sc):
		var other := _char(String(oid))
		if String(oid) != id and other != null and not _walking.has(String(oid)) and not _held.has(String(oid)) \
				and String(_life_at.get(String(oid), "")).begins_with("talk:"):
			o = other
			break
	if o == null:   # alone (or the others are on their way): a sip, a look at the courts
		if r < 0.5:
			c.do_act("sip", 2.2)
		else:
			c.look_at_point(_court_c + Vector3(0, 1.0, 0), 0.6)
		return
	_face(c, o.global_position)
	var quiet := bool(sc.get("night", false))
	if r < 0.55:
		c.do_act("talk", 2.6)
		if randf() < (0.25 if quiet else 0.5):
			_talk(c, _line("clubhouse"), 2.8)
	elif r < 0.7:
		c.do_act("sip", 2.2)
	elif r < 0.8 and not quiet:
		c.do_act("cheer", 1.0)
		_talk(c, _line("laugh"), 1.6)
	else:
		c.look_at_point(o.global_position + Vector3(0, 1.0, 0), 0.9)


func _trip_beat(c: OfficeCharacter, trip: String, r: float) -> void:
	var spot: Dictionary = _spot.get(c.person_id, {})
	var ahead := c.global_position + Vector3(sin(float(spot.get("facing", 0.0))), 1.2, cos(float(spot.get("facing", 0.0))))
	match trip:
		"drink":
			if r < 0.6:
				c.do_act("sip", 2.2)
			else:
				c.look_at_point(_court_c + Vector3(0, 1.0, 0), 0.5)
		"balls":
			if r < 0.6:
				c.gesture("lunge", 1.2)   # down for a ball
			else:
				c.do_act("cheer", 0.8)
		"stretch":
			if r < 0.5:
				c.gesture("lunge", 1.6)
			else:
				c.do_act("cheer", 1.4)   # arms up
		"kit":   # the soccer club's cones and poles: down to set one out (a lunge stands in for a pick-up)
			if r < 0.6:
				c.gesture("lunge", 1.3)
			else:
				c.look_at_point(ahead, 0.8)
		_:   # the board, the shop, a walk: a look at what is there
			if r < 0.6:
				c.look_at_point(ahead, 0.8)
			elif r < 0.8:
				c.look_at_point(_court_c + Vector3(0, 1.0, 0), 0.6)
			else:
				c.do_act("wave", 1.0)


# --- the line ----------------------------------------------------------------------------------------------------------

## The club's line now, for the news ticker: {who, text} ("Dana" · "rallies with Omer on court 2"), or {} when there is
## none. The scene of the person the camera follows; else one scene after another: the court, a talk, a trip, footwork,
## a rest.
func line_now() -> Dictionary:
	if not _on or _plan.is_empty():
		return {}
	var fol: OfficeCharacter = null
	if world.camera_rig != null:
		fol = world.camera_rig.following as OfficeCharacter
	if fol != null and ((_at_scene.has(fol.person_id) and not _held.has(fol.person_id)) or _court_has(fol.person_id)):
		var l := _line_for(fol.person_id)
		if not l.is_empty():
			return l
	if fol == null and not watched.is_empty():   # the scene the watch camera shows
		var lw := _line_for(watched)
		if not lw.is_empty():
			return lw
	var order := ["court", "talk", "trip", "footwork", "rest"]   # "court": a practice (DRILL_PLACES)
	_turn_i += 1
	for k in order.size():
		var place: String = order[(_turn_i + k) % order.size()]
		var who := _someone_in(place)
		if not who.is_empty():
			var l := _line_for(who)
			if not l.is_empty():
				return l
	return {}


## Someone whose scene is in this place on this screen (not the viewer at their own place), a new one each time; for
## "court", someone in a practice.
func _someone_in(place: String) -> String:
	var me := OfficeActions.me() if not world.front_places().is_empty() else ""
	var ids: Array = []
	for id: Variant in (_plan.get("people", {}) as Dictionary).keys():
		var at := String(_scene(String(id)).get("place", ""))
		if String(id) != me and world.characters.has(String(id)) and (at == place or place == "court" and DRILL_PLACES.has(at)):
			ids.append(String(id))
	if ids.is_empty():
		return ""
	ids.sort()
	return String(ids[_turn_i % ids.size()])


## A person's line: what their scene is, with who is with them; a practice's ends with their sharpness once they have
## a dot ("· ●●●○○", as their card says it).
func _line_for(id: String) -> Dictionary:
	var sc := _scene(id)
	if sc.is_empty() or id == OfficeActions.me() and not world.front_places().is_empty():
		return {}
	var night := bool(sc.get("night", false))
	var with: Array = []
	var key := ""
	var practice_line := DRILL_PLACES.has(String(sc["place"])) or String(sc["place"]) == "footwork"
	match String(sc["place"]):
		"footwork":
			key = "footwork"
		"talk":
			with = _talkers(id, sc)
			with.erase(id)
			if with.is_empty():
				key = "night_rest" if night else "alone_" + String(sc["talk"])
			else:
				key = "night_talk" if night else "talk_" + String(sc["talk"])
		"trip":
			key = String(sc["trip"])
		"nap":
			key = "nap"
		_:
			key = "night_rest" if night else ("watch" if _practice_on() else "rest")
	if DRILL_PLACES.has(String(sc["place"])):
		var dl := _drill_line(id, sc)
		key = String(dl[0])
		with = dl[1]
	var names: Array = []
	for o: Variant in with:
		names.append(Words.name_of(String(o)))
	var text := _life_text(key, names)
	if text.is_empty():
		return {}
	var dots := plan.dots(id, Feed.now()) if practice_line and plan != null else 0
	if dots > 0:
		text += " · " + ClubLife.dots_text(dots)
	return {"who": id, "text": text}


## Whether this screen has a practice on (court 2's drill, the pitch's): who rests watches it.
func _practice_on() -> bool:
	return not _court.is_empty()


## The line in the news ticker, when it shows no news (news first, always).
func _tell() -> void:
	var hud := world.world_hud
	if hud == null or hud.ticker == null or not hud.ticker.is_visible_in_tree() or hud.ticker.get_child_count() > 0:
		return
	var l := line_now()
	if not l.is_empty():
		hud.ticker.add_line("", String(l["who"]), String(l["text"]), "", Color.WHITE)


## The scenes worth a look now, for the watch camera (LifeWatch): {key, at, dist, who, weight}. Court 2's practice once
## two play there, each talk of two or more where they stand, then each one on a trip or at footwork, at their place.
## Not who walks, nor the viewer at their own place.
func watch_spots() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	if not _on:
		return out
	_drill_watch(out)
	var talks := {}
	for id: String in _life_at:
		var c := _char(id)
		if c == null or _walking.has(id) or _held.has(id) or String(_place.get(id, "")) == "front":
			continue
		var k := String(_life_at[id])
		if k.begins_with("talk:"):
			var at := k.get_slice(":", 1)
			if not talks.has(at):
				talks[at] = []
			(talks[at] as Array).append(id)
		elif k.begins_with("trip:") or k == "footwork":
			out.append({"key": k + "@" + id, "at": c.global_position, "dist": 8.0, "who": id, "weight": 1})
	for at: String in talks:
		var ids: Array = talks[at]
		if ids.size() < 2:
			continue
		ids.sort()
		var mid := Vector3.ZERO
		for id: Variant in ids:
			mid += _char(String(id)).global_position
		out.append({"key": "talk:" + at, "at": mid / float(ids.size()), "dist": 9.0, "who": String(ids[0]),
			"weight": 4 + ids.size()})
	return out
