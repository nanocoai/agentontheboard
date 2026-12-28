class_name WorldCrowd
extends Node
## Where a sport world's people are, and what they do, when no match holds them (docs/worlds.md, "The look"): the
## layout's seat groups ("Layouts for worlds" in spec/docs/packs.md) are the places.
##   warmup     people active now (presence "working") warm up on the side: a few steps out and back, stretches,
##              a high five with the one next to them
##   clubhouse  people around stand at the clubhouse in small groups: they talk, sip, laugh
##   stands     everyone else watches the pitch from their seat in the stands (the layout's fill order hands the
##              seats out as the office's desks); people away or offline doze there. People who joined when every
##              seat was taken stand in the standing room instead (the layout's room with purpose "standing"): a
##              fixed grid, each person on a spot of their own (spare_seat). Nobody dozes on their feet: people
##              away there just stand and watch.
##   front      the person who looks at this world has a place of their own, in sight of the view they look from
##              (SportWorld.front_places), and faces the camera: they find themselves at once. In a view with another
##              such place they come along to it. They are here, so they never doze
## On their feet at the warm-up and at the clubhouse, two of three turn to the camera's side too, so who comes in sees
## faces; the others look the way their place is made for (the pitch, the bar). Somebody new is greeted (welcome).
## Someone who comes back (in a club, whoever opens the app) says hello, and waves at their place; someone who goes
## away says goodbye on the way to their seat.
## A place that is full sends the rest to the stands. People walk between places along the world's routes. Their
## lines are the athletes' own, for the place and the world's sport (SportWorld.crowd_lines), said as the world's
## chatter (SportWorld.take_line): a full club shows a few at a time. The match view takes players out with hold()
## (they stand where it puts them, and the crowd leaves them alone) and gives them back with release(); the benches
## (groups bench_home and bench_away) are for its substitutes (bench_seat).

const PLACES := ["warmup", "clubhouse", "stands"]
const BEAT_EVERY := Vector2(6.0, 14.0)
const STEP := 0.8   ## the standing room's grid: metres between two people in a row, and between two rows
const CLEAR := 2.0  ## so near to the viewer's own place (metres) a spot is taken last: their name would cover who stands there
const AWAY := ["away", "offline"]

var world: SportWorld
var _place: Dictionary = {}      ## person id -> the place they are in (or walking to)
var _spot: Dictionary = {}       ## person id -> {position, facing, pose, key, turned (_facing)}
var _taken: Dictionary = {}      ## spot key ("warmup:3") -> person id
var _held: Dictionary = {}       ## person id -> who holds them ({"match": true}, {"life": true}): hold_for
var _walking: Dictionary = {}    ## person id -> true while they walk to their place
var _beat_in: Dictionary = {}    ## person id -> seconds to their next small beat
var _zzz_in: Dictionary = {}
var _gone: Dictionary = {}       ## person id -> whether they were away or offline when the crowd last looked
var _groups: Dictionary = {}     ## group -> [spot], from the layout
var _standing_of: Dictionary = {}   ## person id -> their spot's number in the standing room (people with no seat)
var _standing_by: Dictionary = {}   ## spot number -> person id
var _grid: Dictionary = {}       ## the standing room's grid: {origin, along, out, per_row, facing} (_standing_grid)


func setup(w: SportWorld) -> void:
	world = w
	for g: String in ["stands", "warmup", "clubhouse", "bench_home", "bench_away"]:
		_groups[g] = w.seats_in(g)
	_grid = _standing_grid()
	(w.camera_rig as WorldCamera).view_changed.connect(func(_id: String) -> void: refresh())   # the viewer comes along
	Layout.changed.connect(refresh)   # their place may be another one on a phone (SportWorld.front_places)


## The place of someone with no seat in the stands (they joined when every seat was taken): the first free spot of
## the standing room, theirs while they are in the world, so they come back to it. {position, facing, pose}.
func spare_seat(id: String) -> Dictionary:
	if not _standing_of.has(id):
		var n := 0
		while _standing_by.has(n):
			n += 1
		_standing_of[id] = n
		_standing_by[n] = id
	return standing_spot(int(_standing_of[id]))


## The standing room's spot number `n` (from 0): {position, facing, pose: "stand"}. Rows STEP apart, the first along
## the room's side nearest the pitch; a row is filled from its middle out, and every other row has one spot fewer, so
## its people stand between the ones in front. Past the room the rows go on outward. No randomness: spot n is always
## the same place.
func standing_spot(n: int) -> Dictionary:
	var per := int(_grid["per_row"])
	var row := 0
	while n >= per - row % 2:
		n -= per - row % 2
		row += 1
	var size := per - row % 2
	var mid := (size - 1) / 2.0
	var side := 1.0 if n % 2 == 0 else -1.0
	# the spot's place in the row: odd rows from their middle spot, even ones from the two either side of the middle
	var j := mid + (floorf(n / 2.0) + 0.5) * side if size % 2 == 0 else mid - ceilf(n / 2.0) * side
	var p: Vector3 = _grid["origin"] + (_grid["along"] as Vector3) * ((j - mid) * STEP) \
		+ (_grid["out"] as Vector3) * (row * STEP)
	return {"position": p, "facing": float(_grid["facing"]), "pose": "stand"}


## The standing room's grid: the layout's room with purpose "standing" (without one, a strip a metre past the pitch
## room's +Z side, the main camera's, else in front of the origin); its rows run along the room's longer side, the first
## along the side nearest the pitch, and its people face the pitch.
func _standing_grid() -> Dictionary:
	var pitch := world.rooms_of("pitch")
	var aim := _box(pitch[0]).get_center() if not pitch.is_empty() else Vector3.ZERO
	var rooms := world.rooms_of("standing")
	var box: AABB
	if not rooms.is_empty():
		box = _box(rooms[0])
	else:
		var p := _box(pitch[0]) if not pitch.is_empty() else AABB(Vector3(-4, 0, -1), Vector3(8, 2, 2))
		box = AABB(Vector3(p.position.x, p.position.y, p.end.z + 1.0), Vector3(p.size.x, 2.0, STEP * 2.0))
	var along_x := box.size.x >= box.size.z
	var to_pitch := aim - box.get_center()
	var out := Vector3(0, 0, -signf(to_pitch.z) if to_pitch.z != 0.0 else 1.0) if along_x \
		else Vector3(-signf(to_pitch.x) if to_pitch.x != 0.0 else 1.0, 0, 0)
	var front := box.get_center() - out * ((box.size.z if along_x else box.size.x) / 2.0)
	front.y = box.position.y
	var length := box.size.x if along_x else box.size.z
	return {"origin": front + out * (STEP / 2.0), "along": Vector3.RIGHT if along_x else Vector3.BACK, "out": out,
		"per_row": maxi(1, int(length / STEP + 0.001)), "facing": atan2(-out.x, -out.z)}


## A layout room's bounds as an AABB.
static func _box(room: Dictionary) -> AABB:
	var b: Array = room.get("bounds", [[0, 0, 0], [0, 0, 0]])
	var lo := Vector3(b[0][0], b[0][1], b[0][2])
	var hi := Vector3(b[1][0], b[1][1], b[1][2])
	return AABB(lo, hi - lo).abs()


func add(id: String, order: int) -> void:
	_beat_in[id] = randf_range(2.0, 8.0)
	_zzz_in[id] = randf_range(1.0, 5.0)
	_gone[id] = _is_gone(id)
	var c := _char(id)
	if c == null:
		return
	_settle_now(id)
	if Bench.args.has("no-intro"):
		return
	var delay := 0.1 + (order % 4) * 0.12
	c.drop_in(16.0, delay)
	await _wait(delay + 1.05)
	if is_instance_valid(c) and _ok(c) and not c.asleep and not _held.has(id):   # they may have left meanwhile (a freed character)
		_hello(id, c)


## A person's hello as they come in, after their drop-in: a wave.
func _hello(_id: String, c: OfficeCharacter) -> void:
	c.do_act("wave", 1.1)


func remove(id: String) -> void:
	_free_spot(id)
	_standing_by.erase(_standing_of.get(id, -1))
	for d: Dictionary in [_place, _held, _walking, _beat_in, _zzz_in, _gone, _standing_of]:
		d.erase(id)


## The match view takes these people (they leave the crowd's places; it moves them itself).
func hold(ids: Array) -> void:
	hold_for(ids, "match")


## Who takes these people: "match" (a match view: hold), or "life" (court 2's practice in a club's life: LifeCrowd).
## Each gives back only its own (release_for): a person goes back to their place once nobody holds them.
func hold_for(ids: Array, by: String) -> void:
	for id: Variant in ids:
		var c := _char(String(id))
		if c == null:
			continue
		var h: Variant = _held.get(String(id))
		var holders: Dictionary = h if h is Dictionary else {}
		holders[by] = true
		_held[String(id)] = holders
		_free_spot(String(id))
		_place.erase(String(id))
		_walking.erase(String(id))   # their walk stops here
		c.stop_act()
		c.walk_to(PackedVector3Array())


## The match view gives these people back: they walk to their places (once nobody else holds them).
func release(ids: Array) -> void:
	release_for(ids, "match")


## `by` gives these people back (hold_for): they walk to their places once nobody else holds them.
func release_for(ids: Array, by: String) -> void:
	for id: Variant in ids:
		var h: Variant = _held.get(String(id))
		var holders: Dictionary = h if h is Dictionary else {}
		holders.erase(by)
		if holders.is_empty():
			_held.erase(String(id))
	refresh()


func is_held(id: String) -> bool:
	return _held.has(id)


## Whether `by` ("match", "life") holds this person.
func held_by(id: String, by: String) -> bool:
	var h: Variant = _held.get(id)
	return h is Dictionary and (h as Dictionary).has(by)


## A seat on a bench for the match view's substitutes: `team` 0 (home) or 1 (away), `i` the substitute's number;
## {} when the layout has no such bench.
func bench_seat(team: int, i: int) -> Dictionary:
	var list: Array = _groups.get("bench_home" if team == 0 else "bench_away", [])
	return list[i % list.size()] if not list.is_empty() else {}


## Where this person is now: warmup, clubhouse, stands, front (the viewer), held (the match view has them), or "" (on
## the way in).
func place_of(id: String) -> String:
	return "held" if _held.has(id) else String(_place.get(id, ""))


## Everyone to the place their presence asks for (after a presence change), with a hello from who came back and a
## goodbye from who went away. Who still falls in (a newcomer, whose presence comes a moment after them) lands at the
## new place, and waves there as everyone does (add).
func refresh() -> void:
	if world == null:
		return
	for id: String in world.characters:
		var gone := _is_gone(id)
		var turned: bool = gone != bool(_gone.get(id, gone))
		_gone[id] = gone
		if _held.has(id):
			continue
		var c: OfficeCharacter = world.characters[id]
		var want := _want(id)
		if want == String(_place.get(id, "")) and not (want == "front" and _front() != _spot[id]["position"]):
			if not _walking.has(id):
				c.asleep = _dozes(id)   # away now, or back
			_mood(id)
		elif c.dropping():
			_free_spot(id)
			_settle_now(id)
		else:
			_go(id, want)
		if turned and not c.dropping() and not (gone and want == "front"):   # who looks from their own place is here
			_turn(id, gone)


## Someone came back: a hello, and a wave when they are at their place. Someone went away: a goodbye. Both are news of a
## friend, not small talk (_talk): with no free place for the bubble they show over their speaker.
func _turn(id: String, gone: bool) -> void:
	var c := _char(id)
	var text := _line("leave" if gone else "wake")
	if not text.is_empty() and world.take_chatter(c, 2.6, float(c.def.get("height_m", 1.4))):
		c.say(Hebrew.say(text), 2.6)
	if gone:
		return
	if _walking.has(id):
		await c.arrived
	if is_instance_valid(c) and _ok(c) and not _held.has(id) and not _walking.has(id) and not c.asleep:
		_hello(id, c)


static func _is_gone(id: String) -> bool:
	return String(Feed.presence(id).get("state", "around")) in AWAY


## The place presence asks for: warmup for people active now (and the world's bots), the clubhouse for people around,
## else the stands. A full place sends them to the stands. The viewer's is the front, where the world has one.
func _want(id: String) -> String:
	if id == OfficeActions.me() and not world.front_places().is_empty():
		return "front"
	var st := String(Feed.presence(id).get("state", "around"))
	if id.begins_with("bot:"):
		st = "working"   # the world's bots are always ready to play
	var want := "stands"
	if st == "working":
		want = "warmup"
	elif st == "around":
		want = "clubhouse"
	if want != "stands" and String(_place.get(id, "")) != want and _free_key(want).is_empty():
		want = "stands"
	return want


## Puts a person in their place at once (their first appearance).
func _settle_now(id: String) -> void:
	var want := _want(id)
	var spot := _take_spot(id, want)
	var c := _char(id)
	_place[id] = want
	if not spot.is_empty():
		c.global_position = spot["position"]
		c.rotation.y = _facing(id)
	_settle(id)


## Walks a person to a new place, then settles them there.
func _go(id: String, want: String) -> void:
	var c := _char(id)
	if c == null:
		return
	_free_spot(id)
	var spot := _take_spot(id, want)
	_place[id] = want
	if spot.is_empty():
		_settle(id)
		return
	_walking[id] = true
	c.stop_act()
	c.asleep = false
	c.settle_turn = false
	c.at_desk = false
	c.walk_to(world.route(c.global_position, spot["position"]))
	await c.arrived
	_walking.erase(id)
	if _ok(c) and not _held.has(id) and String(_place.get(id, "")) == want:
		_settle(id)


## The base move for a person's place: sitting in the stands (dozing when away or offline), standing elsewhere.
func _settle(id: String) -> void:
	var c := _char(id)
	if c == null:
		return
	var spot: Dictionary = _spot.get(id, {})
	c.face_dir = _facing(id)
	c.settle_turn = true
	c.at_desk = false
	c.asleep = _dozes(id)
	c.set_base("sit" if String(spot.get("pose", "stand")) == "sit" else "idle")
	_mood(id)
	c.look_at_point(Vector3.ZERO, 0.0)


## Which way a person in their place looks: the place's own way; for who turned to the camera's side, that way, each a
## little differently.
func _facing(id: String) -> float:
	var spot: Dictionary = _spot.get(id, {})
	if not bool(spot.get("turned", false)):
		return float(spot.get("facing", _char(id).rotation.y))
	var camera := (world.camera_rig as WorldCamera).side()
	return camera if _place.get(id, "") == "front" else camera + 0.7 * (fposmod(float(hash(id)) * 0.618, 1.0) - 0.5)


func _mood(id: String) -> void:
	var c := _char(id)
	if c == null:
		return
	if c.asleep:
		c.set_mood("tired")
	elif String(_place.get(id, "")) == "warmup":
		c.set_mood("focus")
	else:
		c.set_mood("")


## Whether a person dozes: away or offline, in the stands on a seat (never on their feet), and not on their way.
func _dozes(id: String) -> bool:
	return not _walking.has(id) and String(_place.get(id, "")) == "stands" \
		and String((_spot.get(id, {}) as Dictionary).get("pose", "")) == "sit" and _is_gone(id)


## The viewer's place for the view they look from now: that view's own, else where they are, else the overview's.
func _front() -> Vector3:
	var all := world.front_places()
	var me := OfficeActions.me()
	var here: Vector3 = _spot[me]["position"] if _place.get(me, "") == "front" and _spot.has(me) else all["default"]
	return all.get((world.camera_rig as WorldCamera).view_id, here)


## Whether people on their feet in this place may turn from the way it is made for (a world where each has their work
## before them there says no).
func _may_turn(_at: String) -> bool:
	return true


## The spot for a person in a place: in the stands their home seat, else their spot in the standing room; elsewhere
## the first free spot of the place's group.
func _take_spot(id: String, place: String) -> Dictionary:
	if place == "front":
		_spot[id] = {"position": _front(), "facing": 0.0, "pose": "stand", "turned": true}
		return _spot[id]
	if place == "stands":
		var home := _home(id)
		_spot[id] = home if not home.is_empty() else spare_seat(id)
		return _spot[id]
	var key := _free_key(place)
	if key.is_empty():
		_spot.erase(id)
		return {}
	_taken[key] = id
	var list: Array = _groups.get(place, [])
	var s: Dictionary = (list[int(key.get_slice(":", 1))] as Dictionary).duplicate()
	s["key"] = key
	s["turned"] = String(s["pose"]) == "stand" and _may_turn(place) and _place.values().count(place) % 3 != 2
	_spot[id] = s
	return s


## The first free spot of a group, as "group:index"; "" when it is full (or the layout has none). Spots are taken in
## an order that spreads people out (every other spot first), so a few people do not stand in a tight row, and those
## beside the viewer's own place last (CLEAR). A seat that is someone's home seat is theirs.
func _free_key(group: String) -> String:
	var list: Array = _groups.get(group, [])
	var homes := {}
	for oid: String in world.characters:
		homes[String((world.characters[oid] as Node).get_meta("seat_id", ""))] = true
	var n := list.size()
	var mine: Array = world.front_places().values()
	var last := ""
	for pass_i in 2:
		for i in range(pass_i, n, 2):
			var key := "%s:%d" % [group, i]
			if _taken.has(key) or homes.has(String((list[i] as Dictionary).get("id", ""))):
				continue
			var at: Vector3 = list[i]["position"]
			if not mine.any(func(p: Vector3) -> bool: return p.distance_to(at) < CLEAR):
				return key
			if last.is_empty():
				last = key
	return last


func _free_spot(id: String) -> void:
	var s: Dictionary = _spot.get(id, {})
	var key := String(s.get("key", ""))
	if not key.is_empty() and _taken.get(key, "") == id:
		_taken.erase(key)
	_spot.erase(id)


## The person's home seat (from the layout's fill order: a seat in the stands), or {}.
func _home(id: String) -> Dictionary:
	var c := _char(id)
	if c == null or String(c.get_meta("seat_id", "")).is_empty():
		return {}
	var s: Dictionary = c.get_meta("seat", {})
	return {"position": s.get("position", c.global_position), "facing": float(s.get("facing", 0.0)),
		"pose": String(s.get("pose", "sit"))}


func _process(delta: float) -> void:
	if world == null:
		return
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
		if _is_gone(id) and String(_place.get(id, "")) != "front":
			continue   # away on their feet (no seat to doze on): they stand and watch, quietly
		_beat_in[id] = float(_beat_in.get(id, 6.0)) - delta
		if _beat_in[id] <= 0.0:
			_beat_in[id] = randf_range(BEAT_EVERY.x, BEAT_EVERY.y)
			_beat(id, c)


## A small beat for the place a person is in.
func _beat(id: String, c: OfficeCharacter) -> void:
	var r := randf()
	match String(_place.get(id, "")):
		"front":
			if r < 0.3:
				c.do_act("wave", 1.1)
			elif r < 0.5:
				c.do_act("cheer", 1.2)   # arms up: a stretch
			elif r < 0.7:
				c.do_act("sip", 2.2)
			elif r < 0.85:
				c.look_at_point(world.camera_rig.camera.global_position, 0.5)
			else:
				c.look_at_point(Vector3.ZERO, 0.0)
		"warmup":
			if r < 0.4:
				_jog(id, c)
			elif r < 0.6:
				c.do_act("cheer", 1.2)   # arms up: a stretch
			elif r < 0.75:
				var o := _next_to(id, 2.6)
				if o != null:
					_face(c, o.global_position)
					_face(o, c.global_position)
					c.gesture("highfive", 1.0)
					o.gesture("highfive", 1.0)
			else:
				_talk(c, _line("warmup"), 2.6)
		"clubhouse":
			var o := _next_to(id, 3.0)
			if r < 0.35 and o != null:
				_face(c, o.global_position)
				c.do_act("talk", 2.6)
				if randf() < 0.6:
					_talk(c, _line("clubhouse"), 2.8)
			elif r < 0.55:
				c.do_act("sip", 2.2)
			elif r < 0.7 and o != null:
				c.look_at_point(o.global_position + Vector3(0, 1.0, 0), 0.9)
			elif r < 0.8:
				c.do_act("cheer", 1.0)
				_talk(c, _line("laugh"), 1.6)
		"stands":
			if r < 0.25:
				c.do_act("cheer", 1.3)
				if randf() < 0.5:
					_talk(c, _line("stands"), 2.4)
			elif r < 0.4:
				c.do_act("wave", 1.1)
			elif r < 0.6:
				c.look_at_point(world.camera_rig.camera.global_position, 0.5)
			else:
				c.look_at_point(Vector3.ZERO, 0.0)


## A greeting for somebody new here (WorldHud, as their first steps show): the nearest three who are awake wave, one
## after the other, and they wave back. A bot among them says hi too: words in a person's name would look like theirs.
func welcome(id: String) -> void:
	var c := _char(id)
	if c == null or _held.has(id):
		return
	var near: Array[String] = []
	for oid: String in world.characters:
		var o: OfficeCharacter = world.characters[oid]
		if oid != id and not (_held.has(oid) or _walking.has(oid) or o.asleep or o.dropping() or _is_gone(oid)):
			near.append(oid)
	near.sort_custom(func(a: String, b: String) -> bool:
		return _char(a).global_position.distance_to(c.global_position) < _char(b).global_position.distance_to(c.global_position))
	near.resize(mini(near.size(), 3))
	for oid in near:
		_beat_in[oid] = maxf(float(_beat_in.get(oid, 0.0)), 3.0)   # no run of their own just before their wave
	var said := false
	for oid in near:
		await _wait(0.5)
		var o := _char(oid)
		if o == null or _held.has(oid) or _walking.has(oid):
			continue
		if bool((_spot.get(oid, {}) as Dictionary).get("turned", false)):
			o.face_dir = _facing(oid)   # back from a word with a neighbour
		_hello(oid, o)
		if oid.begins_with("bot:") and not said:
			said = true
			o.say(WorldWords.sentence(Hebrew.say("Hi %s!") % WorldWords.name_in(Words.name_of(id))), 3.2)
	await _wait(0.5)
	if _ok(c) and not near.is_empty() and not _held.has(id):
		_hello(id, c)


## Whether someone is awake: they do not doze, nor stand there quietly while they are away.
func awake(id: String) -> bool:
	var c := _char(id)
	return c != null and not c.asleep and (not _is_gone(id) or String(_place.get(id, "")) == "front")


## Nobody who dozes says "Zzz…" for at least `seconds`, and one that shows now goes: something happens here.
func hush(seconds: float) -> void:
	for id: String in world.characters:
		var c := _char(id)
		if c != null and c.asleep:
			_zzz_in[id] = maxf(float(_zzz_in.get(id, 0.0)), randf_range(seconds, seconds + 5.0))
			world.float_text.unsay(c)


## One of the athletes' lines for a place or a moment (SportWorld.crowd_lines), or "" when there is none.
func _line(place: String) -> String:
	var some := world.crowd_lines(place)
	return String(some.pick_random()) if not some.is_empty() else ""


## A line of the crowd's own (small talk, a cheer, a Zzz): the world's chatter, said when it may show and its bubble
## has a free place (SportWorld.take_line). Nothing for "".
func _talk(c: OfficeCharacter, text: String, secs: float) -> void:
	if text.is_empty():
		return
	text = Hebrew.say(text)
	if world.take_line(c, text, secs, float(c.def.get("height_m", 1.4))):
		c.say(text, secs)


## Warm-up: a few quick steps out along the side and back to the spot.
func _jog(id: String, c: OfficeCharacter) -> void:
	var spot: Dictionary = _spot.get(id, {})
	if spot.is_empty():
		return
	var home: Vector3 = spot["position"]
	var along := Vector3(sin(float(spot["facing"]) + PI / 2.0), 0, cos(float(spot["facing"]) + PI / 2.0))
	var out := home + along * randf_range(-3.0, 3.0)
	_walking[id] = true
	c.rush = 1.5
	c.settle_turn = false
	c.walk_to(PackedVector3Array([out, home]))
	await c.arrived
	_walking.erase(id)
	if _ok(c):
		c.rush = 1.0
		if not _held.has(id) and String(_place.get(id, "")) == "warmup":
			_settle(id)


## The nearest other person in the same place within `reach` metres, or null.
func _next_to(id: String, reach: float) -> OfficeCharacter:
	var c := _char(id)
	var best: OfficeCharacter = null
	var bd := reach
	for oid: String in world.characters:
		if oid == id or _held.has(oid) or _walking.has(oid) or _place.get(oid, "") != _place.get(id, "-"):
			continue
		var o: OfficeCharacter = world.characters[oid]
		var d := o.global_position.distance_to(c.global_position)
		if d < bd:
			bd = d
			best = o
	return best


static func _face(c: OfficeCharacter, p: Vector3) -> void:
	var d := p - c.global_position
	if Vector2(d.x, d.z).length() > 0.01:
		c.face_dir = atan2(d.x, d.z)
		c.settle_turn = true


func _char(id: String) -> OfficeCharacter:
	return world.characters.get(id) if world != null else null


func _ok(c: OfficeCharacter) -> bool:
	return c != null and is_instance_valid(c) and c.is_inside_tree() and world.characters.get(c.person_id) == c


func _wait(s: float) -> void:
	var t := Timer.new()
	t.one_shot = true
	t.wait_time = maxf(s, 0.001)
	add_child(t)
	t.start()
	await t.timeout
	t.queue_free()
