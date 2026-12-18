class_name SoccerLifeCrowd
extends LifeCrowd
## The soccer club's crowd with the club's life (LifeCrowd on LifePlan's soccer plan; docs/worlds.md, "The club's
## life"): while no match holds them, people practise on the pitch (PitchPractice: penalties at the east goal, a keeper
## and up to three who shoot in turn; passes in pairs; keep-ups; sprints along the far side line), talk on the deck, at
## the club board, by the stand and at the warm-up, go on short trips (a drink at the kiosk's hatch, the club board, the
## cones at the warm-up, the balls by the goal, a stretch, a walk round the pitch) and rest in the stand, as the plan has
## it for the slot, the same on every screen. Who practises while a match has the pitch (the live match, or the watch on
## this screen: SoccerLive) warms up beside it instead: a match takes the pitch and its players at once. On the viewer's
## own screen they keep their place in sight and are in no drill; a drill that loses them (a pair, the penalties of two)
## warms up instead. The rest is LifeCrowd's: the plan, the walks (WALK_MOST), the line, the watch camera, idle_trips.

## Where a talk is held (LifePlan.SOCCER_TALKS), in the order its people take the places: free ground on the deck by
## the clubhouse's door, before the club board, on the walkway by the stand's east end, and at the warm-up between its
## cones.
const TALKS_AT := {
	"clubhouse": [Vector3(24.1, 0.2, -10.6), Vector3(24.9, 0.2, -10.6), Vector3(24.5, 0.2, -11.15), Vector3(24.5, 0.2, -10.05)],
	"board": [Vector3(25.95, 0.2, -10.95), Vector3(26.85, 0.2, -10.95), Vector3(26.4, 0.2, -10.4), Vector3(27.3, 0.2, -10.45)],
	"stands": [Vector3(11.6, 0, -13.7), Vector3(12.4, 0, -13.7), Vector3(12.0, 0, -13.15), Vector3(12.8, 0, -13.2)],
	"warmup": [Vector3(22.75, 0, 2.15), Vector3(22.75, 0, 3.05), Vector3(23.35, 0, 2.6), Vector3(22.15, 0, 2.6)],
}
## The trips' places: [position, facing]. A drink at the kiosk's hatch (the tea hut on the terrace), the club board on
## the clubhouse's front, the cones at the warm-up's far end, the balls beside the east goal, and a walk round the pitch
## to the walkways along its sides.
const TRIPS_AT := {
	"drink": [[Vector3(19.7, 0, -7.35), PI], [Vector3(20.4, 0, -7.35), PI]],
	"board": [[Vector3(25.8, 0.2, -11.6), PI], [Vector3(26.7, 0.2, -11.6), PI]],
	"kit": [[Vector3(18.85, 0, 8.25), -1.1], [Vector3(21.95, 0, 8.3), -1.1]],
	"balls": [[Vector3(15.9, 0, -2.2), -PI / 2.0], [Vector3(15.9, 0, 2.2), -PI / 2.0]],
	"walk": [[Vector3(14.0, 0, -13.9), 0.0], [Vector3(14.0, 0, 12.6), PI], [Vector3(6.0, 0, 12.6), PI],
		[Vector3(-2.0, 0, -13.9), 0.0]],
}
const STRETCH_X := 21.0   ## the warm-up's places east of this are for a stretch; the others for footwork

var pitch: PitchPractice
var _on_pitch: Dictionary = {}   ## person id -> the key of their drill on this screen's pitch now
var _pitch_busy := false         ## a match has the pitch on this screen (pitch_taken), as the plan was last read


## The soccer club's own places and its pitch's practice (under the world's pitch, in its frame).
func _dress(w: SportWorld) -> void:
	for s: Dictionary in w.seats_in("warmup"):
		_add_spot("trip_stretch" if s["position"].x > STRETCH_X else "footwork", s)
	for trip: String in TRIPS_AT:
		for p: Array in TRIPS_AT[trip]:
			_add_spot("trip_" + trip, {"position": p[0], "facing": float(p[1])})
	var sw := w as SoccerWorld
	if sw == null or sw.pitch == null:
		return
	pitch = PitchPractice.new()
	pitch.name = "PitchPractice"
	pitch.setup(sw, self)
	sw.pitch.add_child(pitch)
	_court_c = sw.to_world(pitch.places["look"])


func _talk_points(at: String) -> Array:
	return TALKS_AT.get(at, [])


## Who waits alone faces the clubhouse's front (the deck, the board) or the pitch (by the stand, at the warm-up).
func _alone_facing(at: String) -> float:
	match at:
		"stands":
			return 0.0
		"warmup":
			return -PI / 2.0
	return PI


## Whether a match has the pitch on this screen: the live match (also on its way there, and while its players cheer at
## the end), or the watch (SoccerLive.take_over).
func pitch_taken() -> bool:
	var sw := world as SoccerWorld
	var lm: SoccerLive = sw.live_match if sw != null else null
	return lm != null and (lm.tl != null or lm.watch != null)


func _process(delta: float) -> void:
	if _on and pitch_taken() != _pitch_busy:
		_replan_soon = true   # the pitch is taken (its drills warm up beside it), or free again
	super(delta)


## This screen's drills from the slot's plan: none while a match has the pitch; the viewer is in none (a pair that
## loses them, and penalties with nobody left to shoot, warm up instead).
func _practise() -> void:
	_pitch_busy = pitch_taken()
	var raw: Dictionary = _plan.get("pitch", {})
	var me := OfficeActions.me() if not world.front_places().is_empty() else ""
	var people: Dictionary = _plan.get("people", {})
	var drills: Array = []
	_on_pitch = {}
	if not _pitch_busy and not raw.is_empty():
		var pen: Dictionary = raw.get("pen", {})
		if not pen.is_empty() and (pen["ids"] as Array).has(me):
			pen = LifePlan.group_of("pen", (pen["ids"] as Array).filter(func(id: Variant) -> bool: return String(id) != me), people) \
				if (pen["ids"] as Array).size() > 2 else {}
		var groups: Array = [pen] if not pen.is_empty() else []
		for kind: String in ["pairs", "keepups", "sprints"]:
			for g: Dictionary in raw.get(kind, []):
				if not (g["ids"] as Array).has(me):
					groups.append(g)
		for g: Dictionary in groups:
			drills.append(g)
			for id: Variant in g["ids"]:
				_on_pitch[String(id)] = String(g["id"])
	if pitch != null:
		pitch.practise(drills)


## A person's scene in this slot's plan ({} out of it), as this screen shows it: someone in no drill on this screen's
## pitch (the pitch is taken, or their drill lost the viewer) warms up beside it instead.
func _scene(id: String) -> Dictionary:
	var sc: Dictionary = (_plan.get("people", {}) as Dictionary).get(id, {})
	if DRILL_PLACES.has(String(sc.get("place", ""))) and not _on_pitch.has(id):
		sc = sc.duplicate()
		sc["place"] = "footwork"
	return sc


## Their drill's key: a new drill is a new place.
func _drill_key(id: String, sc: Dictionary) -> String:
	return "%s:%s" % [String(sc["place"]), String(_on_pitch.get(id, ""))]


## Where their drill has them now, facing its own way (they do not turn to the camera).
func _drill_spot(id: String, _sc: Dictionary) -> Dictionary:
	var at := pitch.start_of(id) if pitch != null else {}
	if at.is_empty():
		return {}
	return {"position": at["position"], "facing": float(at["facing"]), "pose": "stand", "own_way": true}


func _court_has(id: String) -> bool:
	return pitch != null and pitch.players_now().has(id)


func _practice_on() -> bool:
	return not _on_pitch.is_empty()


func _stop_practice() -> void:
	_on_pitch = {}
	if pitch != null:
		pitch.practise([])


## The keeper keeps goal for who shoots, who shoots has the keeper in goal; a pair passes with each other; keep-ups and
## sprints alone.
func _drill_line(id: String, sc: Dictionary) -> Array:
	var with: Array = []
	var key := String(sc["place"])
	match key:
		"pen":
			var ids: Array = pitch.ids_of(String(_on_pitch.get(id, ""))) if pitch != null else []
			if not ids.is_empty() and String(ids[0]) == id:
				key = "pen_keeper"
				with = ids.slice(1)
			else:
				key = "pen_shoot"
				with = ids.slice(0, 1)
		"pass":
			var ids: Array = pitch.ids_of(String(_on_pitch.get(id, ""))) if pitch != null else []
			with = ids.filter(func(o: Variant) -> bool: return String(o) != id)
	return [key, with]


## The soccer club's own words where it has them (WorldWords.LIFE_LINES, "soccer_..."); else the padel club's.
func _words(key: String) -> String:
	return "soccer_" + key if WorldWords.LIFE_LINES.has("soccer_" + key) else key


## The pitch's drills worth a look: the penalties first, then a pair, then keep-ups and sprints.
func _drill_watch(out: Array[Dictionary]) -> void:
	if pitch != null:
		out.append_array(pitch.watch_spots())
