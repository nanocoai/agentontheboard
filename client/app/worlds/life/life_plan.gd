class_name LifePlan
extends RefCounted
## The club's life while people wait for a match (docs/worlds.md, "The club's life"): what each person in a club does
## when no match holds them, the same on every screen. Every app works it out from what it knows at any time: the
## world's id, the server's clock (Feed.now) and the people's ids. Nothing goes to the server and nothing comes from it,
## and no screen has a chance of its own: every choice is a number from MD5 and whole-number mixing (mix, as
## Athletes._pick does it), never randf or String.hash.
##
## Time goes in slots of SLOT_S seconds. Each person's day is cut into scenes of 1 to 3 slots (scene_at): blocks of
## BLOCK slots of their own (each person's blocks start at another slot), each cut in one of the ways in CUTS, so people
## do not all change at once. By day a scene is a practice, a talk, a small trip (around) or a rest, by the person's mood
## of the day (keen, chatty or calm); at night (23:00 to 07:00 on the world's clock: utc_offset_minutes) it is a rest, a
## quiet talk or a nap. A person's scenes depend only on the world, the time and their own id: someone who comes or goes
## changes nobody's past.
## plan() puts the people of a slot in their places: up to COURT_MOST of those who practise play on court 2, the ones
## whose practice began first (the others do footwork beside it); who talks stands with whoever talks at the same place;
## a trip goes where it is for. A match's players are left out (busy). practice_match() is the court's drill as a match's
## padel timeline (spec/docs/matches.md, "The padel timeline"), which the court draws as the match court draws a match
## (CourtPractice): points with no score, no winner said, never a payment.
## Sharpness (sharpness, dots): how much a person practised in the last day, 0 to 5, from their own scenes only, so it is
## the same on every screen, whenever the app opened. It is stored nowhere and never pays. A sharper server has longer
## rallies and fewer misses on court 2 (drill_point).
## The soccer club's plan (sport "soccer") has the same scenes, with the soccer club's drills, trips and talks: who
## practises takes penalties at one goal (a keeper and up to three who shoot in turn; one alone asks someone to keep
## goal), passes in pairs, does keep-ups or sprints along the side line (_pitch_of; the pitch's drills: penalty,
## keepup_runs, sprint_s). There, too, a sharper
## shooter hits the post less, a sharper juggler keeps the ball up longer and a sharper sprinter is quicker.
## The classroom's plan (sport "school": _class_plan) has the class's practice in place of drills (SCHOOL_DRILLS: a
## book in the reading corner, writing at the desks, explaining at the whiteboard, the easel, the plant, the bunny, the
## keyboard, star jumps on the rug, each place with its room: CLASS_MOST), its own trips, and talks in twos only. Its
## night is after school hours (SCHOOL_FROM to SCHOOL_TO on the world's clock): the room is calm, with a rest at the
## desk, a quiet talk or a book (CALM_KINDS), and nobody naps. The class has no sharpness at all: nothing about a child
## is counted or ranked (sharpness, dots and practised_today are 0 there).
## The office's plan (sport "office": _office_plan) is for who does not work (OfficeLife.joins): who practises plays
## lounge padel (two, and a third watches), a trip is a sketch at the whiteboard, a coffee, the terrace or a smoke break
## (OFFICE_TRIPS), and talks are in twos at the office's three corners (OFFICE_TALKS, one two each). Its night is outside
## office hours (OFFICE_FROM to OFFICE_TO on its clock): a rest, a quiet talk or a nap. Who is calm (the plan's `calm`:
## people away) has a quiet mix by day too (OFFICE_CALM_KINDS: mostly a rest or a nap at the desk, now and then a quiet
## talk or a coffee). The office has no sharpness either: nothing there is counted.

const SLOT_S := 120
const DAY_S := 86400
const DAY_SLOTS := 720            ## slots in a day: a practice counts for one day (sharpness)
const BLOCK := 6
## The ways a block of BLOCK slots is cut into scenes (each 1 to 3 slots).
const CUTS := [[3, 3], [2, 2, 2], [1, 2, 3], [3, 2, 1], [2, 1, 3], [1, 3, 2], [2, 3, 1], [3, 1, 2], [1, 1, 2, 2],
	[2, 2, 1, 1], [1, 2, 1, 2]]
const NIGHT_FROM := 23 * 60       ## minutes of the world's day
const NIGHT_TO := 7 * 60
const MOODS := ["keen", "chatty", "calm"]
const DAY_KINDS := ["practise", "talk", "around", "rest"]
const WEIGHTS := {"keen": [5, 2, 2, 1], "chatty": [2, 5, 2, 1], "calm": [2, 2, 3, 3]}
const NIGHT_KINDS := ["rest", "talk", "nap"]
const NIGHT_WEIGHTS := [3, 2, 2]
const DRILLS := ["rally", "serve", "volley", "smash"]
const TRIPS := ["drink", "board", "shop", "balls", "stretch", "walk"]
const TALKS := ["bar", "terrace_w", "terrace_e", "courtside"]
const COURT_MOST := 4
## The soccer club's (sport "soccer"): the same number of each as the padel club's, so a scene's numbers pick the same.
const SOCCER_DRILLS := ["penalties", "passes", "keepups", "sprints"]
const SOCCER_TRIPS := ["drink", "board", "kit", "balls", "stretch", "walk"]
const SOCCER_TALKS := ["clubhouse", "board", "stands", "warmup"]
const PEN_MOST := 4               ## at the penalties' goal: a keeper and up to three who shoot in turn
const PAIRS_MOST := 2             ## pairs that pass
const ALONE_MOST := 2             ## who do keep-ups, and who sprint: at most two of each
const PEN_S := 6.0                ## a penalty every 6 s
const PASS_S := 2.0               ## a pass every 2 s, from one of a pair to the other and back
const TOUCH_S := 0.7              ## keep-ups: a touch every 0.7 s
const DROP_S := 2.6               ## after a run of keep-ups: the ball drops, is picked up and dropped to the foot again
const SPRINT_S := 10.0            ## a sprint, a breath, and the walk back
## The classroom's (sport "school"): the class's practice, its trips (their cubby, the treasure chest, a look out of
## the window, a book from the shelf, a question for the teacher) and its places to talk (the front of the room, by the
## window, the art corner).
const SCHOOL_DRILLS := ["read", "write", "explain", "paint", "plant", "bunny", "keys", "jumps"]
const SCHOOL_TRIPS := ["cubby", "chest", "window", "books", "teacher"]
const SCHOOL_TALKS := ["front", "window", "art"]
## How many each place of the class's practice holds (writing has a desk for everyone): the reading corner's four
## poufs, one at the whiteboard, the easel and then the craft table's two stools (who wants to paint while the easel is
## taken draws there), the plant, the bunny, the keyboard, four on the rug.
const CLASS_MOST := {"read": 4, "explain": 1, "paint": 1, "draw": 2, "plant": 1, "bunny": 1, "keys": 1, "jumps": 4}
const TALK_PAIRS := 2             ## twos that talk at one place
const SCHOOL_FROM := 8 * 60       ## school hours, in minutes of the world's day: the class's night is the rest
const SCHOOL_TO := 16 * 60
const CALM_KINDS := ["rest", "talk", "read"]
const CALM_WEIGHTS := [3, 2, 2]
## The class's practice places in the order the whiteboard says them (most_practised).
const CLASS_ORDER := ["read", "write", "explain", "paint", "draw", "plant", "bunny", "keys", "jumps"]
## The office's (sport "office"): its one practice (lounge padel), its trips (a sketch at the whiteboard, a coffee, the
## terrace, a smoke break) and its places to talk (the lounge's bean bags, the sofa corner, the reading nook's bench).
const OFFICE_DRILLS := ["padel"]
const OFFICE_TRIPS := ["sketch", "coffee", "terrace", "smoke"]
const OFFICE_TALKS := ["lounge", "sofa", "nook"]
const OFFICE_PAIRS := 1           ## twos that talk at one of the office's places
const PADEL_MOST := 2             ## two play lounge padel; the next one who wants to watches
const OFFICE_FROM := 7 * 60       ## office hours, in minutes of the office's day: its night is the rest
const OFFICE_TO := 19 * 60
## By day, who is calm (people away: OfficeLife.AWAY) rests or naps at the desk, and now and then has a quiet talk or
## a coffee.
const OFFICE_CALM_KINDS := ["rest", "talk", "nap", "coffee"]
const OFFICE_CALM_WEIGHTS := [3, 2, 2, 1]
const DOT_SLOTS := 24             ## slots of fresh practice for one dot of sharpness
const MOST := 5.0
const MASK := 0x7fffffff
const M1 := 0x5bd1e995            ## both under 2^31: a 31-bit number times one stays under 2^62
const M2 := 0x27d4eb2d

var world_id := ""
var offset_s := 0                  ## the world's clock: seconds ahead of UTC
var sport := "padel"               ## the world's: its drills, trips and talks ("soccer", "school", "office"; else the padel club's)
var _seeds: Dictionary = {}        ## id -> its seed (seed_of)
var _sharp: Dictionary = {}        ## "id@slot" -> sharpness
var _today: Dictionary = {}        ## "id@slot" -> practices today (practised_today)


func _init(world := "", utc_offset_minutes := 0.0, kind := "padel") -> void:
	world_id = world
	offset_s = roundi(utc_offset_minutes * 60.0)
	sport = kind


func _drills() -> Array:
	match sport:
		"soccer":
			return SOCCER_DRILLS
		"school":
			return SCHOOL_DRILLS
		"office":
			return OFFICE_DRILLS
	return DRILLS


func _trips() -> Array:
	match sport:
		"soccer":
			return SOCCER_TRIPS
		"school":
			return SCHOOL_TRIPS
		"office":
			return OFFICE_TRIPS
	return TRIPS


func _talks() -> Array:
	match sport:
		"soccer":
			return SOCCER_TALKS
		"school":
			return SCHOOL_TALKS
		"office":
			return OFFICE_TALKS
	return TALKS


## The slot of a time (unix seconds on the server's clock).
static func slot_at(unix: float) -> int:
	return floori(unix / SLOT_S)


## A whole number from 0 to 2^31 - 1 for three whole numbers: the same on every platform. Every step keeps under 2^62,
## so nothing overflows.
static func mix(a: int, b: int, c := 0) -> int:
	var h := (a ^ 0x165667b1) & MASK
	h = ((h ^ (b & MASK)) * M1) & MASK
	h ^= h >> 13
	h = ((h ^ (c & MASK)) * M2) & MASK
	h ^= h >> 15
	h = (h * M1) & MASK
	h ^= h >> 16
	return h


## A person's own number in this world (MD5, as Athletes._pick: String.hash's remainders by small numbers depend on the
## last letters only).
func seed_of(id: String) -> int:
	if not _seeds.has(id):
		_seeds[id] = (world_id + "#" + id).md5_text().left(7).hex_to_int()
	return int(_seeds[id])


## The minute of the world's day (0 to 1439) at the start of a slot.
func minute_of_day(slot: int) -> int:
	return floori(posmod(slot * SLOT_S + offset_s, DAY_S) / 60.0)


## The world's day of a slot (days since 1970 on the world's clock).
func day_of(slot: int) -> int:
	return floori(float(slot * SLOT_S + offset_s) / DAY_S)


## Whether a slot is in the world's night: 23:00 to 07:00 on its clock; in the classroom, after school hours (before
## SCHOOL_FROM or from SCHOOL_TO), when the room is calm; in the office, outside office hours (OFFICE_FROM to OFFICE_TO).
func is_night(slot: int) -> bool:
	var m := minute_of_day(slot)
	if sport == "school":
		return m < SCHOOL_FROM or m >= SCHOOL_TO
	if sport == "office":
		return m < OFFICE_FROM or m >= OFFICE_TO
	return m >= NIGHT_FROM or m < NIGHT_TO


## A person's mood on the day of a slot: keen, chatty or calm.
func mood(id: String, slot: int) -> String:
	return String(MOODS[mix(seed_of(id), day_of(slot), 2) % MOODS.size()])


## What a person does in a slot: {kind (practise, talk, around, rest; at night rest, talk, nap; in the classroom after
## school rest, talk, read; for who is `calm` in the office, by day rest, talk, nap, coffee), first (the scene's first
## slot), length (slots), key (the scene's number), night, drill, trip, talk (the place of a talk)}.
func scene_at(id: String, slot: int, calm := false) -> Dictionary:
	var sd := seed_of(id)
	var u := slot + sd % BLOCK
	var block := floori(float(u) / BLOCK)
	var cut: Array = CUTS[mix(sd, block, 1) % CUTS.size()]
	var pos := u - block * BLOCK
	var j := 0
	var start := 0
	while j < cut.size() - 1 and pos >= start + int(cut[j]):
		start += int(cut[j])
		j += 1
	var key := block * 8 + j
	var night := is_night(slot)
	var kind := ""
	if night and sport == "school":
		kind = String(CALM_KINDS[_weighted(CALM_WEIGHTS, mix(sd, key, 3))])
	elif night:
		kind = String(NIGHT_KINDS[_weighted(NIGHT_WEIGHTS, mix(sd, key, 3))])
	elif calm and sport == "office":
		kind = String(OFFICE_CALM_KINDS[_weighted(OFFICE_CALM_WEIGHTS, mix(sd, key, 3))])
	else:
		kind = String(DAY_KINDS[_weighted(WEIGHTS[mood(id, slot)], mix(sd, key, 4))])
	var drills := _drills()
	var trips := _trips()
	var talks := _talks()
	return {"kind": kind, "first": slot - (pos - start), "length": int(cut[j]), "key": key, "night": night,
		"drill": String(drills[mix(sd, key, 5) % drills.size()]), "trip": String(trips[mix(sd, key, 6) % trips.size()]),
		"talk": String(talks[mix(sd, key, 7) % talks.size()])}


static func _weighted(weights: Array, r: int) -> int:
	var total := 0
	for w: Variant in weights:
		total += int(w)
	var left := r % maxi(total, 1)
	for i in weights.size():
		left -= int(weights[i])
		if left < 0:
			return i
	return weights.size() - 1


## Everyone's place in a slot: {slot, people: id -> its scene (scene_at) with its place (court, footwork, talk, trip,
## rest, nap) and who is with them (with: the others on the court, or at the same talk), court: court_of}. `people` are
## the world's people and bots (their order does not matter); `busy` are left out (a match's players). In the soccer
## club who practises is on the pitch instead (pen, pass, keepup, sprint; or footwork), and the plan has its `pitch`
## (pitch_of); its court is {}. The classroom's is _class_plan's, the office's _office_plan's (`calm`: who of the people
## is away there; in no other world does it change anything).
func plan(people: Array, slot: int, busy: Array = [], calm: Array = []) -> Dictionary:
	var ids: Array[String] = []
	for p: Variant in people:
		var id := String(p)
		if not id.is_empty() and not busy.has(id) and not ids.has(id):
			ids.append(id)
	ids.sort()
	if sport == "school":
		return _class_plan(ids, slot)
	if sport == "office":
		return _office_plan(ids, slot, calm)
	var out := {}
	var keen: Array[String] = []
	var talks := {}   # talk place -> its people
	for id in ids:
		var sc := scene_at(id, slot)
		sc["with"] = []
		out[id] = sc
		match String(sc["kind"]):
			"practise":
				keen.append(id)
			"talk":
				sc["place"] = "talk"
				if not talks.has(sc["talk"]):
					talks[sc["talk"]] = []
				(talks[sc["talk"]] as Array).append(id)
			"around":
				sc["place"] = "trip"
			"nap":
				sc["place"] = "nap"
			_:
				sc["place"] = "rest"
	# court 2: the ones whose practice began first (then by id), at most COURT_MOST; one alone does footwork
	keen.sort_custom(func(a: String, b: String) -> bool:
		var fa := int(out[a]["first"])
		var fb := int(out[b]["first"])
		return fa < fb or (fa == fb and a < b))
	if sport == "soccer":
		var pitch := _pitch_of(keen, out)
		for at: Variant in talks:
			for id: Variant in talks[at]:
				out[id]["with"] = _others(talks[at], String(id))
		return {"slot": slot, "people": out, "court": {}, "pitch": pitch}
	var court: Array[String] = []
	if keen.size() >= 2:
		for i in mini(COURT_MOST, keen.size()):
			court.append(keen[i])
	for id in keen:
		var on := court.has(id)
		out[id]["place"] = "court" if on else "footwork"
		if on:
			out[id]["with"] = _others(court, id)
	for at: Variant in talks:
		for id: Variant in talks[at]:
			out[id]["with"] = _others(talks[at], String(id))
	return {"slot": slot, "people": out, "court": court_of(court, out)}


static func _others(list: Array, id: String) -> Array:
	var out := []
	for o: Variant in list:
		if String(o) != id:
			out.append(String(o))
	return out


## The classroom's places in a slot (plan, sport "school"), for the class (`ids`: the teacher is not among them and
## stays at the teacher's desk). Who practises, in the plan's order (whose scene began first, then by id), takes their
## practice's place while it has room (CLASS_MOST; who wants to paint while the easel is taken draws at the craft
## table), else writes at their desk; after school who reads takes a pouf while one is free, else rests at their desk.
## Who talks talks in twos (_pairs); who goes around has a trip; the others rest at their desks. Sets each one's place
## (class, talk, trip, rest) and, in the class's practice, its spot (read, write, explain, paint, draw, plant, bunny,
## keys, jumps), their number there (seat) and who is with them (the others on the rug or at the craft table). {slot,
## people, court: {}, class: spot -> its children in the plan's order}.
func _class_plan(ids: Array[String], slot: int) -> Dictionary:
	var out := {}
	var keen: Array[String] = []
	var talkers: Array[String] = []
	for id in ids:
		var sc := scene_at(id, slot)
		sc["with"] = []
		sc["place"] = "rest"
		out[id] = sc
		match String(sc["kind"]):
			"practise", "read":
				keen.append(id)
			"talk":
				talkers.append(id)
			"around":
				sc["place"] = "trip"
	var first := func(a: String, b: String) -> bool:
		var fa := int(out[a]["first"])
		var fb := int(out[b]["first"])
		return fa < fb or (fa == fb and a < b)
	keen.sort_custom(first)
	talkers.sort_custom(first)
	var room := {}
	for id in keen:
		var sc: Dictionary = out[id]
		var practise := String(sc["kind"]) == "practise"
		var spot := String(sc["drill"]) if practise else "read"
		if spot == "paint" and _full(room, spot):
			spot = "draw"
		if _full(room, spot):
			if not practise:
				continue   # after school, with the reading corner full: a rest at the desk
			spot = "write"
		var list: Array = room.get_or_add(spot, [])
		sc["place"] = "class"
		sc["spot"] = spot
		sc["seat"] = list.size()
		list.append(id)
	for spot: String in ["draw", "jumps"]:
		for id: Variant in room.get(spot, []):
			out[id]["with"] = _others(room[spot], String(id))
	_pairs(talkers, out)
	return {"slot": slot, "people": out, "court": {}, "class": room}


## Whether a place of the class's practice is full (CLASS_MOST; writing never is).
static func _full(room: Dictionary, spot: String) -> bool:
	return CLASS_MOST.has(spot) and (room.get(spot, []) as Array).size() >= int(CLASS_MOST[spot])


## The office's places in a slot (plan, sport "office") for who is in its life (`ids`: who does not work,
## OfficeLife.joins; `calm`: who of them is away, with the calm mix by day). Who practises plays lounge padel: the first
## two in the plan's order (whose scene began first, then by id) on the court, and the next one watches (a scene of
## padel needs two: one alone, and who comes after the third, take their trip). Who talks talks in twos at the office's
## three places, one two each (_pairs; who stays alone rests at their desk); who goes around has a trip (a calm
## person's coffee is one too); the others rest or nap at their desks. Sets each one's place (court, watch, talk, trip,
## rest, nap), calm, and on the court and beside it their seat (0, 1; 2 who watches) and who is with them. {slot,
## people, court: {}, padel: the court's two, then who watches; [] without a game}.
func _office_plan(ids: Array[String], slot: int, calm: Array) -> Dictionary:
	var out := {}
	var keen: Array[String] = []
	var talkers: Array[String] = []
	for id in ids:
		var quiet := calm.has(id)
		var sc := scene_at(id, slot, quiet)
		sc["with"] = []
		sc["calm"] = quiet
		sc["place"] = "rest"
		out[id] = sc
		match String(sc["kind"]):
			"practise":
				keen.append(id)
			"talk":
				talkers.append(id)
			"around":
				sc["place"] = "trip"
			"coffee":
				sc["place"] = "trip"
				sc["trip"] = "coffee"
			"nap":
				sc["place"] = "nap"
	var first := func(a: String, b: String) -> bool:
		var fa := int(out[a]["first"])
		var fb := int(out[b]["first"])
		return fa < fb or (fa == fb and a < b)
	keen.sort_custom(first)
	talkers.sort_custom(first)
	var padel: Array = keen.slice(0, PADEL_MOST + 1) if keen.size() >= PADEL_MOST else []
	for i in keen.size():
		var sc: Dictionary = out[keen[i]]
		if i >= padel.size():
			sc["place"] = "trip"
			continue
		sc["place"] = "court" if i < PADEL_MOST else "watch"
		sc["seat"] = i
		sc["with"] = _others(padel.slice(0, PADEL_MOST), keen[i])
	_pairs(talkers, out, OFFICE_TALKS, OFFICE_PAIRS)
	return {"slot": slot, "people": out, "court": {}, "padel": padel}


## The talks, in twos only: at each of `places` (the class's SCHOOL_TALKS, the office's OFFICE_TALKS) up to `most`
## twos. In the plan's order (`talkers`) each one joins someone alone at the place they wish for, else starts a two there
## while it has room. Then those still alone (and who wished for a full place) go to each other in the plan's order: the
## later one to the earlier one's place (one with no place yet starts at the first place with room from their wish). Who
## is still alone rests at their desk: nobody talks alone. Sets place "talk", talk (the place), pair (the two's number
## there), seat (0 or 1) and with (the other).
func _pairs(talkers: Array[String], out: Dictionary, places: Array = SCHOOL_TALKS, most := TALK_PAIRS) -> void:
	var twos := {}   # place -> its twos: [[id] or [id, id]]
	for t: String in places:
		twos[t] = []
	var alone: Array[String] = []   # who wished for a full place
	for id in talkers:
		var list: Array = twos[String(out[id]["talk"])]
		var open: Array = []
		for two: Array in list:
			if two.size() == 1:
				open = two
				break
		if not open.is_empty():
			open.append(id)
		elif list.size() < most:
			list.append([id])
		else:
			alone.append(id)
	for t: String in places:
		for two: Array in twos[t]:
			if two.size() == 1:
				alone.append(String(two[0]))
	alone.sort_custom(func(a: String, b: String) -> bool: return talkers.find(a) < talkers.find(b))
	var i := 0
	while i + 1 < alone.size():
		var a := alone[i]
		var b := alone[i + 1]
		i += 2
		_leave(twos, b)
		var two := _two_of(twos, a)
		if two.is_empty():
			var t := _room_for(twos, String(out[a]["talk"]), places, most)
			if t.is_empty():
				continue
			two = [a]
			(twos[t] as Array).append(two)
		two.append(b)
	if i < alone.size():
		_leave(twos, alone[i])
	for t: String in places:
		var list: Array = twos[t]
		for k in list.size():
			var two: Array = list[k]
			if two.size() != 2:
				continue
			for seat in 2:
				var sc: Dictionary = out[two[seat]]
				sc["place"] = "talk"
				sc["talk"] = t
				sc["pair"] = k
				sc["seat"] = seat
				sc["with"] = [String(two[1 - seat])]


## The two `id` is in at its place, or [].
static func _two_of(twos: Dictionary, id: String) -> Array:
	for t: String in twos:
		for two: Array in twos[t]:
			if two.has(id):
				return two
	return []


## `id` leaves the two they are alone in (it goes, and its place has room again).
static func _leave(twos: Dictionary, id: String) -> void:
	for t: String in twos:
		var list: Array = twos[t]
		for k in list.size():
			if (list[k] as Array) == [id]:
				list.remove_at(k)
				return


## The first place from `wish` on (in the order of `places`) with room for one more two (`most` a place), or "".
static func _room_for(twos: Dictionary, wish: String, places: Array = SCHOOL_TALKS, most := TALK_PAIRS) -> String:
	var k := maxi(0, places.find(wish))
	for j in places.size():
		var t := String(places[(k + j) % places.size()])
		if (twos[t] as Array).size() < most:
			return t
	return ""


## The first slot of school hours on the day of `slot` (the world's clock).
func school_start(slot: int) -> int:
	var into := posmod(slot * SLOT_S + offset_s, DAY_S)
	return ceili(float(slot * SLOT_S - into + SCHOOL_FROM * 60) / SLOT_S)


## The class's practice from slot `from` to `to` (both in), as plan has it for these children (`ids`; `busy` left
## out): {spot: child-slots}. Practice scenes in school hours only: a book after school is no practice.
func practised(ids: Array, from: int, to: int, busy: Array = []) -> Dictionary:
	var out := {}
	for s in range(from, to + 1):
		if is_night(s):
			continue
		var people: Dictionary = plan(ids, s, busy)["people"]
		for id: Variant in people:
			var sc: Dictionary = people[id]
			if String(sc["kind"]) == "practise" and String(sc["place"]) == "class":
				out[sc["spot"]] = int(out.get(sc["spot"], 0)) + 1
	return out


## What the class practised most (a tally of practised): its `most` spots with the most, and of those with the same, the
## first in CLASS_ORDER; said in CLASS_ORDER, so no practice is put above another, and with no number. [] before any.
static func most_practised(tally: Dictionary, most := 3) -> Array:
	var spots: Array = []
	for k: Variant in tally:
		if int(tally[k]) > 0 and CLASS_ORDER.has(String(k)):
			spots.append(String(k))
	spots.sort_custom(func(a: String, b: String) -> bool:
		return int(tally[a]) > int(tally[b]) \
			or (int(tally[a]) == int(tally[b]) and CLASS_ORDER.find(a) < CLASS_ORDER.find(b)))
	var top := spots.slice(0, most)
	top.sort_custom(func(a: String, b: String) -> bool: return CLASS_ORDER.find(a) < CLASS_ORDER.find(b))
	return top


## The soccer club's pitch for who practises (`keen`, in the plan's order: whose practice began first, then by id), each
## by their drill: up to PEN_MOST who want penalties (the first keeps goal, the others shoot in turn), pairs of who want
## passes (PAIRS_MOST), who want keep-ups and who want sprints (ALONE_MOST each). One alone for penalties asks someone to
## keep goal for them: the odd one of the passes, else one who wants keep-ups, else one who wants sprints. Who is left
## over does keep-ups while there is room; everyone past the most does footwork. Sets each one's place (pen, pass,
## keepup, sprint, footwork), role (keeper, shoot), lane and who is with them. {pen: a group or {}, pairs, keepups,
## sprints: [group]}: each group as group_of, with its lane.
func _pitch_of(keen: Array[String], out: Dictionary) -> Dictionary:
	var want := {}
	for d: String in SOCCER_DRILLS:
		want[d] = []
	for id in keen:
		out[id]["place"] = "footwork"
		(want[String(out[id]["drill"])] as Array).append(id)
	var passes: Array = want["passes"]
	var pairs: Array = []
	var i := 0
	while i + 1 < passes.size() and pairs.size() < PAIRS_MOST:
		pairs.append([passes[i], passes[i + 1]])
		i += 2
	var spare: Array = passes.slice(i)   # the odd one of the passes (and who is past the most)
	var pens: Array = want["penalties"]
	var pen: Array = pens.slice(0, PEN_MOST)
	spare.append_array(pens.slice(PEN_MOST))
	var keepups: Array = (want["keepups"] as Array).duplicate()
	var sprints: Array = (want["sprints"] as Array).duplicate()
	if pen.size() == 1:   # a keeper for one alone
		for from: Array in [spare, keepups, sprints]:
			if not from.is_empty():
				pen.push_front(from.pop_front())
				break
		if pen.size() == 1:
			spare.append(pen.pop_back())
	spare.sort_custom(func(a: Variant, b: Variant) -> bool: return keen.find(String(a)) < keen.find(String(b)))
	keepups.append_array(spare)
	keepups = keepups.slice(0, ALONE_MOST)
	sprints = sprints.slice(0, ALONE_MOST)
	var pitch := {"pen": {}, "pairs": [], "keepups": [], "sprints": []}
	if not pen.is_empty():
		pitch["pen"] = group_of("pen", pen, out)
		for k in pen.size():
			var id := String(pen[k])
			out[id]["place"] = "pen"
			out[id]["role"] = "keeper" if k == 0 else "shoot"
			out[id]["with"] = _others(pen, id)
	for pr: Array in pairs:
		(pitch["pairs"] as Array).append(group_of("pass", pr, out))
	for id: Variant in keepups:
		(pitch["keepups"] as Array).append(group_of("keepup", [id], out))
	for id: Variant in sprints:
		(pitch["sprints"] as Array).append(group_of("sprint", [id], out))
	for kind: String in ["pairs", "keepups", "sprints"]:
		var used := {}
		for g: Dictionary in pitch[kind]:
			var lane := mix(seed_of(String(g["id"])), 0, 13) % 2
			if used.has(lane):
				lane = 1 - lane
			used[lane] = true
			g["lane"] = lane
			for id: Variant in g["ids"]:
				out[id]["place"] = {"pairs": "pass", "keepups": "keepup", "sprints": "sprint"}[kind]
				out[id]["lane"] = lane
				out[id]["with"] = _others(g["ids"], String(id))
	return pitch


## A group of the pitch's drills (pen, pass, keepup, sprint) for its people (in their order): {id, kind, ids, first (the
## slot it can start: its last one's scene start), end (the first slot after the earliest end), lane}. The same people
## from the same slot keep the same id, so the drill goes on from slot to slot.
static func group_of(kind: String, ids: Array, scenes: Dictionary) -> Dictionary:
	var first := -1
	var end := -1
	var list := PackedStringArray()
	for id: Variant in ids:
		var sc: Dictionary = scenes[id]
		first = maxi(first, int(sc["first"]))
		var e := int(sc["first"]) + int(sc["length"])
		end = e if end < 0 else mini(end, e)
		list.append(String(id))
	return {"id": "%s@%d:%s" % [kind, first, ",".join(list)], "kind": kind, "ids": Array(list), "first": first, "end": end,
		"lane": 0}


## The penalties' kick `n` (from 0 at the group's first slot, one every PEN_S) of a group of the pitch (pitch_of):
## {n, shooter (the group's others in turn), keeper (its first), aim (-1, 0, 1: across the goal, -1 on the pitch's -Z
## side), high, dive (where the keeper goes, the same way round), how}: a goal, a save (the keeper went the ball's way),
## or off the post (2 in 10; 1 in 10 for a shooter with 2 dots or more at the group's start, none with 4 or 5). {} for
## a group of fewer than two.
func penalty(pen: Dictionary, n: int) -> Dictionary:
	var ids: Array = pen.get("ids", [])
	if ids.size() < 2:
		return {}
	var shooter := String(ids[1 + n % (ids.size() - 1)])
	var r := mix(seed_of(String(pen.get("id", ""))), n, 11)
	var aim := r % 3 - 1
	var dive := (r >> 4) % 3 - 1
	var lift := dots(shooter, float(int(pen.get("first", 0)) * SLOT_S))
	var how := "goal"
	if (r >> 6) % 10 < 2 - (lift >> 1):
		how = "post"
		if aim == 0:
			aim = 1 if (r >> 8) % 2 == 0 else -1
	elif dive == aim:
		how = "save"
	return {"n": n, "shooter": shooter, "keeper": String(ids[0]), "aim": aim, "high": (r >> 2) % 2 == 1, "dive": dive,
		"how": how}


## A keep-ups group's runs (pitch_of) from its first slot, up to `secs` seconds in: [{t (s from the start), touches}].
## A run is a touch every TOUCH_S, then the ball drops and comes back up (DROP_S); a juggler with dots at the group's
## start keeps it up two touches longer a dot.
func keepup_runs(g: Dictionary, secs: float) -> Array:
	var ids: Array = g.get("ids", [])
	if ids.is_empty():
		return []
	var lift := dots(String(ids[0]), float(int(g.get("first", 0)) * SLOT_S))
	var sd := seed_of(String(g.get("id", "")))
	var out := []
	var t := 0.0
	var i := 0
	while t < secs:
		var n := 5 + mix(sd, i, 14) % 9 + 2 * lift
		out.append({"t": t, "touches": n})
		t += n * TOUCH_S + DROP_S
		i += 1
	return out


## How long a sprint along the side line takes a person (s): a little less for each of their dots at `first` (a slot).
func sprint_s(id: String, first: int) -> float:
	return 2.4 - 0.08 * dots(id, float(first * SLOT_S))


## Court 2's practice for a plan's players (in the plan's order): {id, ids, drill (the first one's), first (the slot
## the group could start: its last one's scene start), end (the first slot after the earliest end)}; {} for fewer than 2.
## The same group keeps the same id, so its drill goes on from slot to slot.
static func court_of(ids: Array, scenes: Dictionary) -> Dictionary:
	if ids.size() < 2:
		return {}
	var first := -1
	var end := -1
	for id: Variant in ids:
		var sc: Dictionary = scenes[id]
		first = maxi(first, int(sc["first"]))
		var e := int(sc["first"]) + int(sc["length"])
		end = e if end < 0 else mini(end, e)
	var list := PackedStringArray()
	for id: Variant in ids:
		list.append(String(id))
	var drill := String(scenes[ids[0]]["drill"])
	return {"id": "practice@%d:%s:%s" % [first, drill, ",".join(list)], "ids": Array(list), "drill": drill,
		"first": first, "end": end}


## A court's practice as a match on its padel timeline, for the match court's drawing (CourtPractice): the players in
## the court's order take turns to serve, home and away by turns (the first and third home, as their right and left);
## each point is a drill's (a long rally, a serve and its return, a volley, a lob and its smash: drill_point), a little
## longer and with fewer misses for a server with dots of sharpness at the practice's start. No score is kept: a point's
## `score` only turns the serve from one half to the other. {} without a practice.
func practice_match(court: Dictionary) -> Dictionary:
	var ids: Array = court.get("ids", [])
	if ids.size() < 2:
		return {}
	var first := int(court["first"])
	var secs := float((int(court["end"]) - first) * SLOT_S)
	var drill := String(court.get("drill", "rally"))
	var sides := {"home": [], "away": []}
	var side_of := {}
	var lift := {}   # id -> their dots at the practice's start
	for i in ids.size():
		var id := String(ids[i])
		var side := "home" if i % 2 == 0 else "away"
		side_of[id] = side
		lift[id] = dots(id, float(first * SLOT_S))
		(sides[side] as Array).append({"id": id, "role": "right" if i < 2 else "left", "bot": id.begins_with("bot:")})
	var sd := mix(seed_of(String(court.get("id", ""))), first, 8)
	var moments := []
	var t := 0.0
	var j := 0
	while t < secs:
		var r := mix(sd, j, 9)
		var server := String(ids[j % ids.size()])
		var srv_side := String(side_of[server])
		var pt := drill_point(drill, r, int(lift[server]))
		var shots := int(pt[0])
		var how := String(pt[1])
		# the last ball's side: the server's on odd shots; a miss (error) is that side's, else that side won it
		var last_side := srv_side if shots % 2 == 1 else ("away" if srv_side == "home" else "home")
		var won := last_side if how != "error" else ("away" if last_side == "home" else "home")
		var by_list: Array = sides[last_side]
		var by := server if shots == 1 else String((by_list[(r >> 9) % by_list.size()] as Dictionary)["id"])
		var d := 1.0 + 0.5 * shots
		moments.append({"t": t, "d": d, "kind": "point", "set": 1, "game": 1, "serve": server, "side": won, "how": how,
			"by": by, "shots": shots, "score": {"sets": [0, 0], "games": [0, 0], "points": [(j + 1) % 2, 0]}})
		t += d
		j += 1
	return {"id": String(court.get("id", "")), "sport": "padel", "kind": "practice", "duration": secs,
		"at": Time.get_datetime_string_from_unix_time(first * SLOT_S) + "Z",
		"home": {"players": sides["home"]}, "away": {"players": sides["away"]}, "timeline": moments}


## A point of court 2's drill: [shots, how] for the drill, the point's number `r` (mix) and the server's dots of
## sharpness (`lift`). With none, the drill's own: a rally of 6 to 14 shots (1 in 5 ends with a winner, the rest with a
## miss), a serve and its return (a fault, a missed return, or a winner on the third ball), a volley, a lob and its
## smash. Each dot makes a rally or a volley a shot longer, and two dots a lob; a sharper server misses less: their
## rallies end with a winner more often, and of 10 faults as many as their dots become a winning serve.
static func drill_point(drill: String, r: int, lift := 0) -> Array:
	match drill:
		"serve":
			var shots := 1 + r % 3
			if shots == 1 and (r >> 5) % 10 < lift:
				shots = 3
			return [shots, "winner" if shots == 3 else "error"]
		"volley":
			return [4 + r % 5 + lift, "volley"]
		"smash":
			return [3 + r % 4 + (lift >> 1), "smash"]
	return [6 + r % 9 + lift, "winner" if (r >> 5) % 5 < 1 + (lift >> 1) else "error"]


## How sharp a person is at a time: 0.0 to MOST, one for every DOT_SLOTS slots of fresh practice. A practice counts by
## what is left of its day: in full just now, half after 12 hours, nothing after a day. From the person's own scenes
## only, so every screen has the same number at the same time, however long its app was open. Bots have none, and
## nobody in the classroom or the office has any: nothing about a child is counted, nor anything in the office.
func sharpness(id: String, unix: float) -> float:
	if id.is_empty() or id.begins_with("bot:") or sport in ["school", "office"]:
		return 0.0
	var now := slot_at(unix)
	var k := "%s@%d" % [id, now]
	if _sharp.has(k):
		return float(_sharp[k])
	var total := 0   # each practice slot s weighs DAY_SLOTS - (now - s)
	var s := now - DAY_SLOTS + 1
	while s <= now:
		var e := _same_until(id, s, now)
		if String(scene_at(id, s)["kind"]) == "practise":
			var n := e - s + 1
			total += n * (DAY_SLOTS - now) + (((s + e) * n) >> 1)
		s = e + 1
	var v := minf(MOST, float(total) / float(DAY_SLOTS * DOT_SLOTS))
	if _sharp.size() > 512:
		_sharp.clear()
	_sharp[k] = v
	return v


## Sharpness as whole dots (0 to 5).
func dots(id: String, unix: float) -> int:
	return floori(sharpness(id, unix))


## How many practices a person has had today (on the world's clock), the one on now too (none in the classroom or the
## office).
func practised_today(id: String, unix: float) -> int:
	if id.is_empty() or id.begins_with("bot:") or sport in ["school", "office"]:
		return 0
	var now := slot_at(unix)
	var k := "%s@%d" % [id, now]
	if _today.has(k):
		return int(_today[k])
	var into := posmod(now * SLOT_S + offset_s, DAY_S)
	var s := ceili(float(now * SLOT_S - into) / SLOT_S)
	var n := 0
	var last_key := -1
	while s <= now:
		var e := _same_until(id, s, now)
		var sc := scene_at(id, s)
		if String(sc["kind"]) == "practise" and int(sc["key"]) != last_key:
			n += 1
			last_key = int(sc["key"])
		s = e + 1
	if _today.size() > 512:
		_today.clear()
	_today[k] = n
	return n


## The last slot, from `s` up to `most`, of the same scene as `s` with the same light (day or night): its kind is the
## same all along.
func _same_until(id: String, s: int, most: int) -> int:
	var sc := scene_at(id, s)
	var last := mini(int(sc["first"]) + int(sc["length"]) - 1, most)
	var night := bool(sc["night"])
	var e := s
	while e < last and is_night(e + 1) == night:
		e += 1
	return e
