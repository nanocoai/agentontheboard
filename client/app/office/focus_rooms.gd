class_name FocusRooms
extends Node
## The focus rooms: who holds each one (the feed's rooms), the renter going up to work there while awake and free
## ("Heads down. 🔒") and coming down when they sleep or the time is up, the doors (they swing to where they want to
## be: open a little while free, ajar while held, shut while someone works inside, wide while someone stands at
## them; a knock rattles them), the plates (who holds the room and until when), the do-not-disturb hanger and the
## busy light. A smack on someone in a focus room becomes a knock on the door (the shield); the knocks are told when
## they come out.

const IN_LINES := ["Heads down. 🔒", "Focus time 🎧", "Off to my room ✨"]
const KNOCK_LINES := ["Knock knock! 🚪", "Got a minute? 🚪", "I can see you in there 👀"]
const BACK_OFF_S := 30.0      ## pulled away on the way up: no new try for this long

var office: Office
var director: OfficeDirector
var _rooms: Array[Dictionary] = []
var _t := 0.0
var _tick := 0.0
var _back_off: Dictionary = {}   ## person id -> _t before which they do not go up again
var _meeting: Dictionary = {}    ## the meeting room's door: {layout, door, closed, angle, shake}


func setup(o: Office, d: OfficeDirector) -> void:
	office = o
	director = d
	name = "FocusRooms"
	for r: Variant in o.layout.get("rooms", []):
		if not r is Dictionary or String((r as Dictionary).get("purpose", "")) != "focus":
			continue
		var lay: Dictionary = r
		var spots: Array = lay.get("spots", [])
		if spots.is_empty() or not o.shows(_v3(spots[0])):
			continue   # on a floor this office does not show
		var room := {"layout": lay, "angle": 0.0, "shake": 0.0, "occ": "", "in": false, "knocks": [], "key": "?",
			"rent": {}}
		var door: Dictionary = lay.get("door", {})
		var n: Node3D = null
		if not door.is_empty() and o.floors_root != null:
			n = o.floors_root.find_child(String(door.get("node", "")), true, false) as Node3D
		if n != null:
			_hang(room, n)
		_rooms.append(room)
	_rooms.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		return String(a["layout"]["id"]) < String(b["layout"]["id"]))
	# the meeting room's door stands open, and shuts while a meeting is live
	var meet := o.room("meeting")
	var md: Dictionary = meet.get("door", {})
	if not md.is_empty() and o.floors_root != null:
		var mn := o.floors_root.find_child(String(md.get("node", "")), true, false) as Node3D
		if mn != null:
			_meeting = {"layout": meet, "angle": 0.0, "shake": 0.0}
			_hang(_meeting, mn)
	Feed.changed.connect(func(s: PackedStringArray) -> void:
		if "rooms" in s:
			_second())


## Someone works in a focus room now (they are shielded: a smack becomes a knock).
func in_focus(id: String) -> bool:
	for room in _rooms:
		if room["occ"] == id and room["in"]:
			return true
	return false


## Is on the way up to, or in, a focus room.
func holds(id: String) -> bool:
	for room in _rooms:
		if room["occ"] == id:
			return true
	return false


## A smack on someone in a focus room: the shield pops, the door rattles, and the waiter (when free) walks to the
## door and knocks. The knock is told when they come out. The coins still count (the server keeps the score).
func knock(victim: String, waiter: String, amount: int, unit: String, what: String) -> void:
	var room := _room_of(victim)
	var c: OfficeCharacter = office.characters.get(victim)
	if room.is_empty() or c == null:
		return
	office.fx.pop(c, "🛡️ Shielded", "−%d %s still counts" % [amount, unit] if amount > 0 else "a knock on the glass", "down")
	var who := director.first_name(waiter) if not waiter.is_empty() else "Someone"
	(room["knocks"] as Array).append({"who": who, "what": what if not what.is_empty() else "wants a word"})
	room["shake"] = 1.0
	Sfx.play("knock")
	var a: OfficeCharacter = office.characters.get(waiter)
	if a == null or not director.can_swing(waiter):
		return
	var entry: Array = (room["layout"] as Dictionary).get("entry", [])
	if entry.is_empty():
		return
	director.claim(waiter)
	var at := _v3((entry[0] as Dictionary).get("corridor", [0, 0, 0]))
	if not await director.walk_to(a, at):
		return
	var door_at := _v3((entry[0] as Dictionary).get("door", [0, 0, 0]))
	var d := door_at - a.global_position
	a.rotation.y = atan2(d.x, d.z)
	a.do_act("talk", 1.6)
	if Feed.feature("ambient_banter", true):
		a.say(KNOCK_LINES.pick_random(), 2.0)
	room["shake"] = 1.0
	Sfx.play("knock")
	await get_tree().create_timer(1.8).timeout
	if is_instance_valid(a):
		director.send_home(a)


func _process(delta: float) -> void:
	_t += delta
	for room in _rooms:
		if room.has("door"):
			var want := _angle(room, "resting", -0.5)
			if _someone_at(room):
				want = _angle(room, "someone_at_door", -1.35)
			elif room["in"]:
				want = _angle(room, "in_focus", 0.0)
			elif not (room["rent"] as Dictionary).is_empty():
				want = _angle(room, "rented", -0.12)
			_swing(room, want, delta)
	if _meeting.has("door"):
		var open := _angle(_meeting, "resting", -1.35)
		_swing(_meeting, _angle(_meeting, "live_meeting", 0.0) if director.meeting_live() and not _someone_at(_meeting) else open, delta)
	_tick += delta
	if _tick >= 1.0:
		_tick = 0.0
		_second()


## A door turns about its hinge (the node's origin) from where the scene has it; the angles are absolute (0 shut).
func _hang(room: Dictionary, n: Node3D) -> void:
	var baked := n.transform.basis.get_euler().y
	room["door"] = n
	room["closed"] = Basis(Vector3.UP, -baked) * n.transform.basis
	room["angle"] = baked


func _swing(room: Dictionary, want: float, delta: float) -> void:
	var door: Node3D = room["door"]
	if not is_instance_valid(door):
		room.erase("door")
		return
	var rate := float((((room["layout"] as Dictionary).get("door", {}) as Dictionary).get("angles", {}) as Dictionary).get("lerp_rate", 4.0))
	room["angle"] = float(room["angle"]) + (want - float(room["angle"])) * minf(1.0, delta * rate)
	var a := float(room["angle"])
	if float(room["shake"]) > 0.0:
		room["shake"] = maxf(0.0, float(room["shake"]) - delta * 1.4)
		a += sin(_t * 55.0) * 0.04 * float(room["shake"])
	door.transform.basis = Basis(Vector3.UP, a) * (room["closed"] as Basis)


func _someone_at(room: Dictionary) -> bool:
	var door: Dictionary = (room["layout"] as Dictionary).get("door", {})
	var at := _v3(door.get("centre", door.get("hinge", [0, 0, 0])))
	for c: OfficeCharacter in office.characters.values():
		var p := c.global_position
		if absf(p.y - at.y) < 0.4 and absf(p.x - at.x) < 0.9 and absf(p.z - at.z) < 0.9:
			return true
	return false


## Once a second and when the feed's rooms change: who holds each room, the renter going up or coming down, the
## plate, the hanger and the busy light.
func _second() -> void:
	var feed_rooms: Array = Feed.snapshot.get("rooms", []) if typeof(Feed.snapshot.get("rooms")) == TYPE_ARRAY else []
	for i in _rooms.size():
		var room := _rooms[i]
		var fr := _feed_room(feed_rooms, String(room["layout"]["id"]), i)
		var holder := String(fr.get("holder", ""))
		var until := Feed.parse_time(String(fr.get("until", "")))
		var held := not holder.is_empty() and (bool(fr.get("permanent", false)) or until > Feed.now())
		room["rent"] = fr if held else {}
		var b := Feed.shown_for(holder) if held else ""
		var occ := String(room["occ"])
		if not occ.is_empty():
			var oc: OfficeCharacter = office.characters.get(occ)
			if occ != b or oc == null or not director.is_awake(occ):
				_leave(room, "" if oc == null else ("Signing off 👋" if not director.is_awake(occ) else "⏰ Room time is up"))
		var c: OfficeCharacter = office.characters.get(b)
		if not b.is_empty() and String(room["occ"]).is_empty() and c != null and director.is_awake(b) \
				and _t >= float(_back_off.get(b, 0.0)) and director.free_for_room(b):
			_go_up(room, c)
		_mark(room, fr, held, b)


func _go_up(room: Dictionary, c: OfficeCharacter) -> void:
	var id := c.person_id
	var spots: Array = (room["layout"] as Dictionary).get("spots", [])
	if spots.is_empty():
		return
	room["occ"] = id
	director.claim(id)
	if Feed.feature("ambient_banter", true):
		c.say(IN_LINES.pick_random(), 2.2)
	if not await director.walk_to(c, _v3(spots[0])) or room["occ"] != id:
		if room["occ"] == id:
			room["occ"] = ""
		_back_off[id] = _t + BACK_OFF_S
		if is_instance_valid(c) and office.characters.get(id) == c:
			director.send_home(c)
		return
	room["in"] = true
	c.rotation.y = 0.0
	c.face_dir = 0.0
	c.set_base("stype")
	room["key"] = "?"
	_second()


func _leave(room: Dictionary, why: String) -> void:
	var id := String(room["occ"])
	room["occ"] = ""
	var was_in := bool(room["in"])
	room["in"] = false
	room["key"] = "?"
	var knocks: Array = (room["knocks"] as Array).duplicate()
	(room["knocks"] as Array).clear()
	var c: OfficeCharacter = office.characters.get(id)
	if c == null:
		director.release(id)
		return
	if not why.is_empty():
		c.say(why, 2.2)
	if not knocks.is_empty():
		_tell_knocks(c, knocks, 2.2 if not why.is_empty() else 0.2)
	if was_in:
		await get_tree().create_timer(1.2 if not why.is_empty() else 0.4).timeout
		if is_instance_valid(c) and office.characters.get(id) == c:
			director.send_home(c)


func _tell_knocks(c: OfficeCharacter, knocks: Array, after: float) -> void:
	await get_tree().create_timer(after).timeout
	if not is_instance_valid(c):
		return
	var names: Array = []
	for k: Dictionary in knocks:
		if not names.has(k["who"]):
			names.append(k["who"])
	var n := knocks.size()
	c.say(WorldWords.sentence("🚪 %d knock%s: %s%s" % [n, "" if n == 1 else "s", ", ".join(names.slice(0, 3).map(func(x: String) -> String: return WorldWords.name_in(x))), "…" if names.size() > 3 else ""]), 3.0)
	var last := knocks.slice(maxi(0, n - 2)).map(func(k: Dictionary) -> String: return "%s: %s" % [WorldWords.name_in(k["who"]), k["what"]])
	office.fx.pop(c, "🚪 %d knock%s while away" % [n, "" if n == 1 else "s"], WorldWords.sentence_line(" · ".join(last), 80), "up")


## The plate, the hanger and the busy light follow who holds the room and whether they work inside.
func _mark(room: Dictionary, fr: Dictionary, held: bool, b: String) -> void:
	var key := "%s|%s|%s|%s" % [fr.get("holder", ""), fr.get("until", ""), fr.get("permanent", false), room["in"]] if held else "free|%s" % room["in"]
	if key == room["key"] or office.dressing == null:
		return
	room["key"] = key
	var lay: Dictionary = room["layout"]
	var n := _rooms.find(room) + 1
	# the name on the plate is the one on the person's pill
	var hc: OfficeCharacter = office.characters.get(b)
	var who := String(hc.display_name) if hc != null else Words.name_of(String(fr.get("holder", "")))
	var title := who if held else "Focus Room %d" % n
	var sub := ""
	if not held:
		sub = "Lv %d+ · %d %s a day · free" % [int(fr.get("level_min", 1)), int(fr.get("price_per_day", 0)), Ui.coin_symbol()]
	elif bool(fr.get("permanent", false)):
		sub = "%s for good" % Words.cards_icon()   # a room for good comes with the cards
	else:
		sub = "until " + Words.day_time(String(fr.get("until", "")))
	office.dressing.set_plate(String(lay.get("sign", "")), title, sub, Color("#ffd166") if held else Ui.MINT)
	office.dressing.set_room_busy(String(lay.get("id", "")), bool(room["in"]), who if room["in"] else "",
		"" if bool(fr.get("permanent", false)) or not held else "till " + Words.day_time(String(fr.get("until", ""))).get_slice(" ", 1))


func _room_of(id: String) -> Dictionary:
	for room in _rooms:
		if room["occ"] == id:
			return room
	return {}


## The feed's room for a layout room: the same id ("focus_1" and "focus-1" match), else the one in the same place in
## the list.
static func _feed_room(feed_rooms: Array, layout_id: String, i: int) -> Dictionary:
	var norm := layout_id.replace("-", "_")
	for fr: Variant in feed_rooms:
		if fr is Dictionary and String((fr as Dictionary).get("id", "")).replace("-", "_") == norm:
			return fr
	return feed_rooms[i] if i < feed_rooms.size() and feed_rooms[i] is Dictionary else {}


static func _angle(room: Dictionary, k: String, fallback: float) -> float:
	var angles: Dictionary = ((room["layout"] as Dictionary).get("door", {}) as Dictionary).get("angles", {})
	return float(angles.get(k, fallback))


static func _v3(a: Variant) -> Vector3:
	if a is Vector3:
		return a
	var v: Array = a if a is Array else [0, 0, 0]
	return Vector3(float(v[0]), float(v[1]), float(v[2]))
