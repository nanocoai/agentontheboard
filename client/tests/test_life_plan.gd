extends Node
## Checks the club's life plan (LifePlan) without a window or a world: the same inputs give the same plan on every
## screen (also with the people in another order, an app opened in the middle of a slot, or a fresh app), and the plan
## matches the numbers of a second, separate version of its math (fixed scenes and sharpness: the goldens below); a
## person's scenes last 1 to 3 slots and are theirs alone; each free person has one scene; court 2 has two to four of
## those who practise, and a match's players are out; the nights are quiet; the court's drill is a padel timeline the
## match court can draw (PadelTimeline, PadelRally), with nobody named a winner; sharpness stays 0 to 5, grows while a
## person practises and fades while they do not, is the same for an app open since slot k and one opened 300 slots
## later, and bots have none; the plan is quick. The life's lines (WorldWords.life_line) are short and friendly, with
## their names isolated. Sharpness shows in practice: a sharper server has longer rallies and fewer misses on court 2
## (drill_point; with no dots the drills are as they were). The soccer club's plan: the same on every screen, only its
## own places; penalties at one goal with a keeper first and up to three who shoot in turn, pairs that pass, keep-ups
## and sprints, two of each at most, each in a lane of its own; a match's players and the nights have none; a penalty
## (who shoots, where, how it ends), keep-ups and a sprint are the same everywhere, and a sharper person does them a
## little better (never for coins). The classroom's plan: the same on every screen and as the second version has it;
## only the class's own places, each with its room, its seats each one child's; talks in twos only, two twos a place at
## most; the teacher (busy) out; after school hours the room calm (a rest, a quiet talk, a book) and nobody naps; no
## sharpness at all; what the class practised most, said in the class's own order, from school hours only; its lines
## short and kind, with no number. The office's plan (for who does not work): the same on every screen, from a fresh
## app, mid-slot and in another order, and as the second version has it; only the office's places; lounge padel with
## two players and at most one who watches; talks in twos only, one two a place; who is away (calm) only rests, naps,
## talks or has a coffee; outside office hours a rest, a quiet talk or a nap, with no padel and no trip; no sharpness;
## the calm list changes nothing in other worlds; the plan is quick.
## A scene (test_life_plan.tscn): WorldWords reads the feed (an autoload). After an import:
##   Godot --headless --path client res://tests/test_life_plan.tscn

const WORLD := "padel-friends"
const OFFSET := 60.0                       ## minutes ahead of UTC (the world's clock)
const BASE := 1893664800 / 120             ## the slot of 2030-01-03T10:00:00Z (11:00 on the world's clock)
const PEOPLE := ["alice", "bob", "carol", "drew", "eli", "fay", "gil", "hana", "bot:pixel", "bot:nova"]
## A second version of the plan's math (outside the app) gave these: [who, slots after BASE, kind, first slot after
## BASE, length, key, drill, trip, talk].
const SCENES := [
	["alice", 0, "talk", 0, 2, 21040720, "serve", "balls", "terrace_e"],
	["alice", 2, "talk", 2, 2, 21040721, "smash", "drink", "terrace_e"],
	["alice", 5, "around", 4, 2, 21040722, "rally", "shop", "bar"],
	["alice", 300, "practise", 300, 3, 21041120, "rally", "walk", "courtside"],
	["bob", 2, "practise", 2, 1, 21040728, "rally", "walk", "terrace_w"],
	["bot:nova", 1, "around", 0, 3, 21040720, "serve", "shop", "courtside"],
	["hana", 0, "talk", -1, 3, 21040720, "volley", "stretch", "bar"],
	["hana", 5, "practise", 5, 3, 21040728, "serve", "balls", "bar"],
]
## [who, sharpness 30 s into BASE, sharpness 59 s into BASE + 300], from the same second version.
const SHARP := [["alice", 1.574769, 2.867593], ["bob", 3.363368, 5.0], ["carol", 3.240046, 2.617361],
	["hana", 2.735880, 3.083160]]
const NOT_SAID := ["coin", "xp", "point", "score", "win", "lose", "loser", "office", "desk", "agent", "pr ", "review"]
const SOCCER := "fc-friends"
const SOCCER_PLACES := ["pen", "pass", "keepup", "sprint", "footwork", "talk", "trip", "rest", "nap"]
const CLASS := "sunflower-class"
const KIDS := ["mia", "ava", "zara", "lily", "noa", "amara", "sofia", "hana", "ruby", "leo", "kai", "sam"]
const CLASS_BASE := 1894010400 / 120       ## the slot of 2030-01-07T10:00:00Z (10:00 on the class's clock: UTC)
## The class's places from the second version: [slots after CLASS_BASE, everyone's place (id:spot:seat,
## id:talk_<place>:<pair>/<seat>, id:trip_<trip>, id:rest)]. +210 is 17:00, after school.
const CLASS_PLANS := [
	[0, "amara:trip_chest ava:talk_window:0/1 hana:bunny:0 kai:rest leo:write:0 lily:trip_cubby mia:read:0 noa:talk_window:0/0 ruby:plant:0 sam:trip_teacher sofia:trip_cubby zara:rest"],
	[1, "amara:trip_chest ava:trip_books hana:bunny:0 kai:write:0 leo:trip_chest lily:trip_cubby mia:write:1 noa:talk_front:0/0 ruby:plant:0 sam:trip_books sofia:talk_front:0/1 zara:trip_books"],
	[7, "amara:read:1 ava:trip_cubby hana:explain:0 kai:read:0 leo:jumps:0 lily:paint:0 mia:talk_front:0/0 noa:bunny:0 ruby:rest sam:write:0 sofia:write:1 zara:talk_front:0/1"],
	[45, "amara:rest ava:rest hana:plant:0 kai:paint:0 leo:explain:0 lily:keys:0 mia:write:0 noa:bunny:0 ruby:rest sam:write:1 sofia:write:2 zara:rest"],
	[210, "amara:rest ava:rest hana:rest kai:rest leo:rest lily:read:1 mia:talk_window:0/1 noa:rest ruby:talk_window:0/0 sam:rest sofia:rest zara:read:0"],
]
## The class's practice from 08:00 to CLASS_BASE + 45, from the second version: child-slots at each place.
const CLASS_TALLY := {"bunny": 43, "draw": 2, "explain": 31, "jumps": 71, "keys": 49, "paint": 31, "plant": 42, "read": 70,
	"write": 114}
const CLASS_PLACES := ["class", "talk", "trip", "rest"]
const SCHOOL_NOT_SAID := ["coin", "xp ", "point", "score", "winner", "loser", "sharp", "rank", "first place", "office", "agent"]
const OFFICE := "harbour-studio"
const OFFICE_BASE := 1894010400 / 120      ## the slot of 2030-01-07T10:00:00Z (11:00 on the office's clock: OFFSET)
const STAFF := ["ada", "ben", "cleo", "dov", "eve", "finn", "gus", "ivy", "jay", "kit", "lou", "mo"]
const AWAY := ["eve", "lou"]                ## who is away there: the calm mix by day
## The office's scenes from the second version: [who, slots after OFFICE_BASE, calm, kind, first slot after
## OFFICE_BASE, length, key, trip, talk].
const OFFICE_SCENES := [
	["ada", 0, false, "rest", 0, 2, 21044562, "sketch", "lounge"],
	["eve", 0, true, "rest", -2, 3, 21044560, "coffee", "nook"],
	["eve", 5, false, "talk", 4, 2, 21044568, "terrace", "sofa"],
	["eve", 12, true, "nap", 12, 2, 21044578, "sketch", "sofa"],
	["ivy", 5, false, "practise", 4, 3, 21044570, "terrace", "sofa"],
	["lou", 13, true, "nap", 12, 2, 21044578, "terrace", "lounge"],
	["lou", 22, true, "rest", 20, 3, 21044592, "smoke", "sofa"],
	["mo", 270, false, "talk", 270, 2, 21044923, "terrace", "sofa"],
]
## The office's places from the second version, with AWAY calm: [slots after OFFICE_BASE, the lounge padel (its two,
## then who watches), everyone's place (id:court:seat, id:watch, id:talk_<place>:<pair>/<seat>, id:trip_<trip>, id:rest,
## id:nap)]. +240 is 19:00 on the office's clock, after office hours.
const OFFICE_PLANS := [
	[0, "ben,gus", "ada:rest ben:court:0 cleo:rest dov:talk_sofa:0/1 eve:rest finn:trip_sketch gus:court:1 ivy:trip_terrace jay:rest kit:rest lou:talk_sofa:0/0 mo:trip_smoke"],
	[1, "ben,gus,ivy", "ada:rest ben:court:0 cleo:rest dov:talk_sofa:0/1 eve:talk_lounge:0/1 finn:trip_sketch gus:court:1 ivy:watch jay:rest kit:talk_lounge:0/0 lou:talk_sofa:0/0 mo:trip_coffee"],
	[2, "gus,ivy,ada", "ada:watch ben:trip_terrace cleo:trip_sketch dov:trip_smoke eve:talk_lounge:0/0 finn:rest gus:court:0 ivy:court:1 jay:rest kit:rest lou:rest mo:talk_lounge:0/1"],
	[5, "ada,finn,ivy", "ada:court:0 ben:trip_sketch cleo:trip_terrace dov:trip_coffee eve:nap finn:court:1 gus:rest ivy:watch jay:trip_terrace kit:trip_smoke lou:trip_coffee mo:trip_coffee"],
	[13, "ben,finn", "ada:talk_lounge:0/1 ben:court:0 cleo:rest dov:rest eve:nap finn:court:1 gus:rest ivy:trip_coffee jay:trip_sketch kit:talk_lounge:0/0 lou:nap mo:trip_coffee"],
	[40, "finn,mo", "ada:trip_sketch ben:rest cleo:talk_sofa:0/1 dov:rest eve:rest finn:court:0 gus:talk_sofa:0/0 ivy:trip_sketch jay:trip_coffee kit:trip_terrace lou:rest mo:court:1"],
	[240, "", "ada:rest ben:nap cleo:rest dov:nap eve:talk_sofa:0/1 finn:nap gus:rest ivy:nap jay:rest kit:talk_sofa:0/0 lou:rest mo:rest"],
	[270, "", "ada:nap ben:nap cleo:talk_sofa:0/1 dov:nap eve:talk_nook:0/0 finn:rest gus:rest ivy:rest jay:talk_sofa:0/0 kit:nap lou:nap mo:talk_nook:0/1"],
]
const OFFICE_PLACES := ["court", "watch", "talk", "trip", "rest", "nap"]

var checks := 0
var failed := 0


func _ready() -> void:
	get_tree().create_timer(120.0).timeout.connect(func() -> void:
		printerr("life_plan: timed out")
		get_tree().quit(1))
	_run()


func _run() -> void:
	await get_tree().process_frame
	_math()
	_scenes()
	_plans()
	_court()
	_nights()
	_sharpness()
	_drill_points()
	_lines()
	_speed()
	_soccer()
	_school()
	_office()
	_penalties()
	_keepups_sprints()
	print("test_life_plan: %d checks, %s" % [checks, "ok" if failed == 0 else "%d failed" % failed])
	get_tree().quit(1 if failed else 0)


func _check(ok: bool, what: String) -> void:
	checks += 1
	if not ok:
		failed += 1
		print("FAIL: ", what)


func _plan() -> LifePlan:
	return LifePlan.new(WORLD, OFFSET)


func _soccer_plan() -> LifePlan:
	return LifePlan.new(SOCCER, OFFSET, "soccer")


func _class_plan() -> LifePlan:
	return LifePlan.new(CLASS, 0.0, "school")


func _office_plan() -> LifePlan:
	return LifePlan.new(OFFICE, OFFSET, "office")


## A plan's places as the second version writes them (CLASS_PLANS).
static func _short(pl: Dictionary) -> String:
	var people: Dictionary = pl["people"]
	var ids: Array = people.keys()
	ids.sort()
	var out := PackedStringArray()
	for id: Variant in ids:
		var sc: Dictionary = people[id]
		match String(sc["place"]):
			"class":
				out.append("%s:%s:%d" % [id, sc["spot"], sc["seat"]])
			"court":
				out.append("%s:court:%d" % [id, sc["seat"]])
			"talk":
				out.append("%s:talk_%s:%d/%d" % [id, sc["talk"], sc["pair"], sc["seat"]])
			"trip":
				out.append("%s:trip_%s" % [id, sc["trip"]])
			_:
				out.append("%s:%s" % [id, sc["place"]])
	return " ".join(out)


# --- the numbers ----------------------------------------------------------------------------------------------------

func _math() -> void:
	_check(LifePlan.mix(1, 2, 3) == 1033158401 and LifePlan.mix(123456789, 987654321, 42) == 685166773
		and LifePlan.mix(0, 0, 0) == 2091109130, "mix gives the second version's numbers")
	var p := _plan()
	_check(p.seed_of("alice") == 59077218 and p.seed_of("bot:nova") == 71613972, "a person's own number is MD5's")
	_check(LifePlan.slot_at(BASE * 120.0) == BASE and LifePlan.slot_at(BASE * 120.0 + 119.9) == BASE
		and LifePlan.slot_at(BASE * 120.0 + 120.0) == BASE + 1, "a slot is two minutes of the server's clock")
	_check(not p.is_night(BASE) and not p.is_night(BASE + 7 * 30) and p.is_night(BASE + 13 * 30 + 15),
		"night is 23:00 to 07:00 on the world's clock (UTC plus its offset)")


func _scenes() -> void:
	var p := _plan()
	for g: Array in SCENES:
		var sc := p.scene_at(String(g[0]), BASE + int(g[1]))
		_check(String(sc["kind"]) == g[2] and int(sc["first"]) == BASE + int(g[3]) and int(sc["length"]) == g[4]
			and int(sc["key"]) == g[5] and String(sc["drill"]) == g[6] and String(sc["trip"]) == g[7]
			and String(sc["talk"]) == g[8], "%s at +%d: the second version's scene (got %s)" % [g[0], g[1], sc])
	# each scene: 1 to 3 slots, the same all along, and the next one starts where it ends
	var bad := 0
	for id: String in PEOPLE:
		var s := int(p.scene_at(id, BASE - 40)["first"])
		while s < BASE + 400:
			var sc := p.scene_at(id, s)
			var first := int(sc["first"])
			var n := int(sc["length"])
			if first != s or n < 1 or n > 3:
				bad += 1
			for k in n:
				var o := p.scene_at(id, s + k)
				if int(o["key"]) != int(sc["key"]) or int(o["first"]) != first or int(o["length"]) != n:
					bad += 1
			s += n
	_check(bad == 0, "every scene lasts 1 to 3 slots, and is the same all along (%d wrong)" % bad)
	# people do not all change at once
	var changes := 0
	for id: String in PEOPLE:
		if int(p.scene_at(id, BASE + 10)["first"]) == BASE + 10:
			changes += 1
	_check(changes < PEOPLE.size(), "people do not all change scene in the same slot (%d of %d)" % [changes, PEOPLE.size()])
	# a scene is the person's own: nobody else's coming or going changes it
	var alone := p.plan(["alice"], BASE + 3)
	var full := p.plan(PEOPLE, BASE + 3)
	var a1: Dictionary = alone["people"]["alice"]
	var a2: Dictionary = full["people"]["alice"]
	_check(a1["kind"] == a2["kind"] and a1["key"] == a2["key"] and a1["first"] == a2["first"],
		"a person's scene is the same whoever else is there")


func _plans() -> void:
	var p := _plan()
	var shuffled := PEOPLE.duplicate()
	shuffled.reverse()
	var differ := 0
	for k in 60:
		var a := p.plan(PEOPLE, BASE + k)
		var b := _plan().plan(shuffled, BASE + k)
		if var_to_str(a) != var_to_str(b):
			differ += 1
		if a["people"].size() != PEOPLE.size():
			differ += 1
	_check(differ == 0, "the same plan from a fresh app, with the people in another order (%d slots differ)" % differ)
	var places := ["court", "footwork", "talk", "trip", "rest", "nap"]
	var bad := 0
	var on_court := 0
	var talks_with := 0
	for k in 200:
		var pl := p.plan(PEOPLE, BASE + k)
		for id: String in pl["people"]:
			var sc: Dictionary = pl["people"][id]
			if not places.has(String(sc.get("place", ""))):
				bad += 1
			if String(sc["place"]) == "talk":
				for o: Variant in sc["with"]:
					var os: Dictionary = pl["people"][o]
					if String(os["place"]) != "talk" or os["talk"] != sc["talk"] or not (os["with"] as Array).has(id):
						bad += 1
				talks_with += 1 if not (sc["with"] as Array).is_empty() else 0
		var court: Dictionary = pl["court"]
		var ids: Array = court.get("ids", [])
		if not court.is_empty():
			on_court += 1
			if ids.size() < 2 or ids.size() > LifePlan.COURT_MOST:
				bad += 1
		for id: String in pl["people"]:
			var sc: Dictionary = pl["people"][id]
			if (String(sc["place"]) == "court") != ids.has(id):
				bad += 1
	_check(bad == 0, "each free person has one scene in its place; talks and the court agree on who is there (%d wrong)" % bad)
	_check(on_court > 20 and talks_with > 20, "in a club of ten, court 2 is in use often and people talk together (%d, %d)"
		% [on_court, talks_with])
	# a match's players are out of the plan
	var busy := ["alice", "carol", "drew", "hana"]
	var out := 0
	for k in 60:
		var pl := p.plan(PEOPLE, BASE + k, busy)
		for id: String in busy:
			if (pl["people"] as Dictionary).has(id) or (pl["court"].get("ids", []) as Array).has(id):
				out += 1
	_check(out == 0, "a match's players are left out of the plan")


func _court() -> void:
	var p := _plan()
	var found := 0
	var bad := 0
	for k in 200:
		var pl := p.plan(PEOPLE, BASE + k)
		var court: Dictionary = pl["court"]
		if court.is_empty():
			continue
		found += 1
		var m := p.practice_match(court)
		if var_to_str(m) != var_to_str(_plan().practice_match(court)):
			bad += 1
		var tl := PadelTimeline.from_match(m)
		if tl.players.size() != (court["ids"] as Array).size() or tl.moments.is_empty():
			bad += 1
			continue
		if absf(tl.duration() - float(m["duration"])) > 12.0 or _unix_of(String(m["at"])) != int(court["first"]) * 120:
			bad += 1
		for i in tl.moments.size():
			var mo: Dictionary = tl.moments[i]
			if String(mo["kind"]) != "point" or not tl.players.has(String(mo["serve"])) or not tl.players.has(String(mo["by"])):
				bad += 1
			var r := PadelRally.make(tl, i, {"centre": [6, 0, -13], "length": 17.4, "width": 8.7}, 7)
			if not r.ok:
				bad += 1
	_check(found > 0 and bad == 0, "court 2's drills are padel timelines the match court can draw, the same everywhere (%d of %d wrong)"
		% [bad, found])
	# a group that stays keeps its drill (its id), so the drill goes on from slot to slot
	var kept := 0
	var prev := ""
	for k in 200:
		var c: Dictionary = p.plan(PEOPLE, BASE + k)["court"]
		var id := String(c.get("id", ""))
		if not id.is_empty() and id == prev:
			kept += 1
		prev = id
	_check(kept > 0, "a court group that stays keeps its drill from one slot to the next (%d)" % kept)


static func _unix_of(iso: String) -> int:
	return int(Time.get_unix_time_from_datetime_string(iso.trim_suffix("Z")))


func _nights() -> void:
	var p := _plan()
	var night := BASE + 13 * 30 + 15   # 00:30 on the world's clock
	var bad := 0
	for k in 120:
		var pl := p.plan(PEOPLE, night + k)
		if not pl["court"].is_empty():
			bad += 1
		for id: String in pl["people"]:
			if not LifePlan.NIGHT_KINDS.has(String(pl["people"][id]["kind"])):
				bad += 1
	_check(bad == 0, "at night nobody practises: they rest, talk quietly or nap (%d wrong)" % bad)
	var naps := 0
	for k in 120:
		for id: String in PEOPLE:
			if String(p.scene_at(id, night + k)["kind"]) == "nap":
				naps += 1
	_check(naps > 0, "some nap at night")
	var day_naps := 0
	for k in 200:
		for id: String in PEOPLE:
			if String(p.scene_at(id, BASE + k)["kind"]) == "nap":
				day_naps += 1
	_check(day_naps == 0, "nobody naps by day")


func _sharpness() -> void:
	var p := _plan()
	for g: Array in SHARP:
		var a := p.sharpness(String(g[0]), BASE * 120.0 + 30.0)
		var b := p.sharpness(String(g[0]), (BASE + 300) * 120.0 + 59.0)
		_check(absf(a - float(g[1])) < 0.0001 and absf(b - float(g[2])) < 0.0001,
			"%s's sharpness is the second version's (%.6f, %.6f)" % [g[0], a, b])
	# an app open since slot k (it worked out every slot since) and one opened 300 slots later agree on everyone
	var early := _plan()
	for k in 301:
		for id: String in PEOPLE:
			early.sharpness(id, (BASE + k) * 120.0 + 5.0)
	var late := _plan()
	var differ := 0
	for id: String in PEOPLE:
		if early.sharpness(id, (BASE + 300) * 120.0 + 70.0) != late.sharpness(id, (BASE + 300) * 120.0 + 70.0) \
				or early.dots(id, (BASE + 300) * 120.0) != late.dots(id, (BASE + 300) * 120.0):
			differ += 1
	_check(differ == 0, "an app open since slot k and one opened 300 slots later give everyone the same sharpness")
	_check(p.sharpness("bot:nova", BASE * 120.0) == 0.0 and p.practised_today("bot:pixel", BASE * 120.0) == 0,
		"bots have no sharpness")
	var range_bad := 0
	var grows := 0
	var fades := 0
	for id: String in ["alice", "bob", "carol", "hana", "eli"]:
		var before := p.sharpness(id, (BASE - 1) * 120.0)
		for k in 400:
			var s := BASE + k
			var v := p.sharpness(id, s * 120.0)
			if v < 0.0 or v > LifePlan.MOST:
				range_bad += 1
			var practising := String(p.scene_at(id, s)["kind"]) == "practise"
			if practising and v > before:
				grows += 1
			elif not practising and v < before:
				fades += 1
			elif practising and v < before or not practising and v > before:
				range_bad += 1
			before = v
	_check(range_bad == 0 and grows > 0 and fades > 0,
		"sharpness stays 0 to 5, grows while practising and fades while not (%d wrong, %d up, %d down)" % [range_bad, grows, fades])
	var today := p.practised_today("alice", (BASE + 300) * 120.0)
	_check(today >= 1 and today < 100, "alice practised today: %d times" % today)


func _lines() -> void:
	var bad := PackedStringArray()
	for key: String in WorldWords.LIFE_LINES:
		var t := WorldWords.life_line(key, ["Omer", "Ben"])
		var low := t.to_lower()
		if t.is_empty() or t.contains("{") or t.length() > 72:
			bad.append(key)
		for w: String in NOT_SAID:
			if low.contains(w):
				bad.append("%s (%s)" % [key, w])
	_check(bad.is_empty(), "the life's lines are short, plain and friendly: %s" % ", ".join(bad))
	_check(WorldWords.life_line("court_volley", ["Omer"]) == "practises volleys with %s on court 2" % WorldWords.name_in("Omer"),
		"a name in a line is isolated (name_in)")
	_check(WorldWords.life_line("talk_bar", ["Omer", "Ben", "Kai"]) == "chats with %s, %s and %s at the bar"
		% [WorldWords.name_in("Omer"), WorldWords.name_in("Ben"), WorldWords.name_in("Kai")], "three names: a, b and c")
	_check(WorldWords.life_line("talk_bar", []) == "" and WorldWords.life_line("no such line") == "",
		"no line for a talk without names, nor for an unknown key")


func _speed() -> void:
	var p := _plan()
	var many: Array = []
	for i in 30:
		many.append("person%02d" % i)
	var t0 := Time.get_ticks_usec()
	for k in 20:
		p.plan(many, BASE + 1000 + k)
	var per_plan := (Time.get_ticks_usec() - t0) / 20.0 / 1000.0
	t0 = Time.get_ticks_usec()
	for i in 10:
		p.sharpness(String(many[i]), (BASE + 2000) * 120.0)
	var per_sharp := (Time.get_ticks_usec() - t0) / 10.0 / 1000.0
	print("life plan: %.2f ms a plan of 30 people, %.2f ms a person's sharpness" % [per_plan, per_sharp])
	_check(per_plan < 5.0 and per_sharp < 30.0, "the plan is quick (%.2f ms; sharpness %.2f ms)" % [per_plan, per_sharp])


# --- sharpness in practice ---------------------------------------------------------------------------------------------

## Court 2's points: with no dots the drills are as they were; a sharper server has longer rallies and fewer misses.
func _drill_points() -> void:
	var same := 0
	for r in 2000:
		for drill: String in LifePlan.DRILLS:
			if LifePlan.drill_point(drill, r, 0) == _old_point(drill, r):
				same += 1
	_check(same == 2000 * LifePlan.DRILLS.size(), "with no dots court 2's points are as they were (%d of %d)"
		% [same, 2000 * LifePlan.DRILLS.size()])
	var shots := [0, 0]
	var misses := [0, 0]
	var serve_misses := [0, 0]
	for r in 2000:
		for i in 2:
			var lift := 0 if i == 0 else 4
			var rally := LifePlan.drill_point("rally", r, lift)
			shots[i] += int(rally[0]) + int(LifePlan.drill_point("volley", r, lift)[0]) \
				+ int(LifePlan.drill_point("smash", r, lift)[0])
			misses[i] += 1 if String(rally[1]) == "error" else 0
			serve_misses[i] += 1 if String(LifePlan.drill_point("serve", r, lift)[1]) == "error" else 0
	_check(shots[1] > shots[0] and misses[1] < misses[0] and serve_misses[1] < serve_misses[0],
		"a sharper server (4 dots) has longer rallies and fewer misses (shots %s, rally misses %s, serve misses %s)"
		% [shots, misses, serve_misses])
	var bad := 0
	for r in 2000:
		for drill: String in LifePlan.DRILLS:
			for lift in 6:
				var pt := LifePlan.drill_point(drill, r, lift)
				if int(pt[0]) < 1 or int(pt[0]) > 20 or not ["winner", "error", "volley", "smash"].has(String(pt[1])):
					bad += 1
	_check(bad == 0, "every point is a short rally the court can draw, at any sharpness (%d wrong)" % bad)
	# the practice on court 2 reads its players' dots at its start: the same on every screen
	var p := _plan()
	var differ := 0
	var found := 0
	for k in 300:
		var court: Dictionary = p.plan(PEOPLE, BASE + k)["court"]
		if court.is_empty():
			continue
		found += 1
		if var_to_str(p.practice_match(court)) != var_to_str(_plan().practice_match(court)):
			differ += 1
	_check(found > 0 and differ == 0, "court 2's practice is the same from a fresh app, with its players' sharpness (%d of %d differ)"
		% [differ, found])
	_check(ClubLife.dots_text(3) == "●●●○○" and ClubLife.dots_text(0) == "○○○○○" and ClubLife.dots_text(9) == "●●●●●",
		"sharpness reads as five dots (%s)" % ClubLife.dots_text(3))


## Court 2's points before sharpness showed in them: [shots, how].
static func _old_point(drill: String, r: int) -> Array:
	match drill:
		"serve":
			var shots := 1 + r % 3
			return [shots, "winner" if shots == 3 else "error"]
		"volley":
			return [4 + r % 5, "volley"]
		"smash":
			return [3 + r % 4, "smash"]
	return [6 + r % 9, "winner" if (r >> 5) % 5 == 0 else "error"]


# --- the soccer club ---------------------------------------------------------------------------------------------------

func _soccer() -> void:
	var p := _soccer_plan()
	var shuffled := PEOPLE.duplicate()
	shuffled.reverse()
	var differ := 0
	for k in 60:
		if var_to_str(p.plan(PEOPLE, BASE + k)) != var_to_str(_soccer_plan().plan(shuffled, BASE + k)):
			differ += 1
	_check(differ == 0, "the soccer plan is the same from a fresh app, with the people in another order (%d differ)" % differ)
	# a person's day is the same in either club; only the drills, trips and talks are the soccer club's own
	var padel := _plan()
	var other := LifePlan.new(WORLD, OFFSET, "soccer")
	var own := 0
	for k in 100:
		for id: String in PEOPLE:
			var a := padel.scene_at(id, BASE + k)
			var b := other.scene_at(id, BASE + k)
			if a["kind"] != b["kind"] or a["first"] != b["first"] or a["key"] != b["key"] \
					or not LifePlan.SOCCER_DRILLS.has(b["drill"]) or not LifePlan.SOCCER_TRIPS.has(b["trip"]) \
					or not LifePlan.SOCCER_TALKS.has(b["talk"]):
				own += 1
	_check(own == 0, "a person's day has the same shape in both clubs, with the soccer club's own drills, trips and talks (%d wrong)"
		% own)
	var bad := PackedStringArray()
	var seen := {"pen": 0, "pairs": 0, "keepups": 0, "sprints": 0, "foot": 0}
	var kept := 0
	var asked := 0   # penalties of one who wants them, with someone asked to keep goal
	var prev := {}
	for k in 400:
		var pl := p.plan(PEOPLE, BASE + k)
		var people: Dictionary = pl["people"]
		var pitch: Dictionary = pl["pitch"]
		if not (pl["court"] as Dictionary).is_empty():
			bad.append("a court at +%d" % k)
		var in_group := {}
		var groups: Array = []
		if not (pitch["pen"] as Dictionary).is_empty():
			groups.append(pitch["pen"])
		for kind: String in ["pairs", "keepups", "sprints"]:
			groups.append_array(pitch[kind])
			var lanes := {}
			for g: Dictionary in pitch[kind]:
				if lanes.has(g["lane"]) or not [0, 1].has(int(g["lane"])):
					bad.append("lanes of %s at +%d" % [kind, k])
				lanes[g["lane"]] = true
			if (pitch[kind] as Array).size() > (LifePlan.PAIRS_MOST if kind == "pairs" else LifePlan.ALONE_MOST):
				bad.append("too many %s at +%d" % [kind, k])
			if not (pitch[kind] as Array).is_empty():
				seen[kind] += 1
		for g: Dictionary in groups:
			var ids: Array = g["ids"]
			var size_ok := {"pen": ids.size() >= 2 and ids.size() <= LifePlan.PEN_MOST, "pass": ids.size() == 2,
				"keepup": ids.size() == 1, "sprint": ids.size() == 1}
			if not bool(size_ok[String(g["kind"])]):
				bad.append("%s of %d at +%d" % [g["kind"], ids.size(), k])
			if int(g["first"]) > BASE + k or int(g["end"]) <= BASE + k:
				bad.append("%s not on now at +%d" % [g["id"], k])
			for i in ids.size():
				var id := String(ids[i])
				var sc: Dictionary = people[id]
				if in_group.has(id) or String(sc["place"]) != String(g["kind"]) or String(sc["kind"]) != "practise":
					bad.append("%s at +%d: %s" % [id, k, sc["place"]])
				in_group[id] = true
				if String(g["kind"]) == "pen" and String(sc.get("role", "")) != ("keeper" if i == 0 else "shoot"):
					bad.append("%s's role at +%d" % [id, k])
				if (sc["with"] as Array).size() != ids.size() - 1:
					bad.append("%s's with at +%d" % [id, k])
			if prev.has(g["id"]):
				kept += 1
		if not (pitch["pen"] as Dictionary).is_empty():
			seen["pen"] += 1
			var pen_ids: Array = pitch["pen"]["ids"]
			for i in range(1, pen_ids.size()):
				if String(people[pen_ids[i]]["drill"]) != "penalties":
					bad.append("%s shoots without wanting to at +%d" % [pen_ids[i], k])
			if String(people[pen_ids[0]]["drill"]) != "penalties":
				asked += 1
				if pen_ids.size() != 2:
					bad.append("a keeper asked for more than one at +%d" % k)
		prev = {}
		for g: Dictionary in groups:
			prev[g["id"]] = true
		for id: String in people:
			var sc: Dictionary = people[id]
			if not SOCCER_PLACES.has(String(sc["place"])):
				bad.append("%s's place %s at +%d" % [id, sc["place"], k])
			if String(sc["place"]) == "footwork":
				seen["foot"] += 1
				if String(sc["kind"]) != "practise":
					bad.append("%s's footwork at +%d" % [id, k])
			if String(sc["kind"]) == "practise" and String(sc["place"]) != "footwork" and not in_group.has(id):
				bad.append("%s's drill has no group at +%d" % [id, k])
	_check(bad.is_empty(), "the soccer plan: each one in one drill, a keeper first, pairs of two, two of each at most, a lane each (%s)"
		% ", ".join(bad.slice(0, 6)))
	_check(seen["pen"] > 10 and seen["pairs"] > 10 and seen["keepups"] > 10 and seen["sprints"] > 10,
		"in a club of ten each drill comes often (%s)" % [seen])
	_check(kept > 0, "a drill that keeps its people keeps its id from slot to slot (%d)" % kept)
	_check(asked > 0, "one alone for penalties asks someone to keep goal (%d slots)" % asked)
	# a match's players are out of it, and the nights have no drills
	var busy := ["alice", "carol", "drew", "hana"]
	var out := 0
	for k in 60:
		var pl := p.plan(PEOPLE, BASE + k, busy)
		for id: String in busy:
			if (pl["people"] as Dictionary).has(id) or var_to_str(pl["pitch"]).contains('"%s"' % id):
				out += 1
	_check(out == 0, "a match's players are in no drill")
	var night := BASE + 13 * 30 + 15
	var drills := 0
	for k in 120:
		var pitch: Dictionary = p.plan(PEOPLE, night + k)["pitch"]
		drills += int(not (pitch["pen"] as Dictionary).is_empty()) + (pitch["pairs"] as Array).size() \
			+ (pitch["keepups"] as Array).size() + (pitch["sprints"] as Array).size()
	_check(drills == 0, "at night nobody is on the pitch (%d drills)" % drills)


## A group of the pitch with a keeper and these who shoot, from `first`.
static func _pen_of(ids: Array, first: int) -> Dictionary:
	return {"id": "pen@%d:%s" % [first, ",".join(PackedStringArray(ids))], "kind": "pen", "ids": ids, "first": first,
		"end": first + 3, "lane": 0}


func _school() -> void:
	var p := _class_plan()
	var people: Array = KIDS + ["ms_rose"]
	for g: Array in CLASS_PLANS:
		var got := _short(p.plan(people, CLASS_BASE + int(g[0]), ["ms_rose"]))
		_check(got == String(g[1]), "the class at +%d: the second version's places (got %s)" % [g[0], got])
	_check(p.is_night(CLASS_BASE - 61) and not p.is_night(CLASS_BASE - 60) and not p.is_night(CLASS_BASE + 179)
		and p.is_night(CLASS_BASE + 180) and p.is_night(CLASS_BASE + 300),
		"the class's night is outside school hours: 08:00 to 16:00 on its clock")
	_check(p.school_start(CLASS_BASE) == CLASS_BASE - 60 and p.school_start(CLASS_BASE - 200) == CLASS_BASE - 60
		and p.school_start(CLASS_BASE + 419) == CLASS_BASE - 60 and p.school_start(CLASS_BASE + 420) == CLASS_BASE + 660
		and p.school_start(CLASS_BASE + 720) == CLASS_BASE + 660, "school starts at 08:00 on the day of a slot")
	var east := LifePlan.new(CLASS, 120.0, "school")   # two hours ahead of UTC: 08:00 there is 06:00 UTC
	_check(east.school_start(CLASS_BASE) == CLASS_BASE - 120 and east.is_night(CLASS_BASE - 121)
		and not east.is_night(CLASS_BASE - 120), "on the world's own clock (%d)" % (east.school_start(CLASS_BASE) - CLASS_BASE))
	var tally := p.practised(KIDS, p.school_start(CLASS_BASE), CLASS_BASE + 45)
	_check(tally == CLASS_TALLY, "the class's practice so far: the second version's (%s)" % tally)
	_check(LifePlan.most_practised(tally) == ["read", "write", "jumps"], "what the class practised most, in the class's order")
	_check(LifePlan.most_practised({}) == [] and LifePlan.most_practised({"jumps": 3, "read": 3, "paint": 0}) == ["read", "jumps"]
		and LifePlan.most_practised({"keys": 9, "bunny": 9, "plant": 9, "read": 9}) == ["read", "plant", "bunny"]
		and LifePlan.most_practised({"jumps": 9, "paint": 1, "nap": 20}, 1) == ["jumps"],
		"most_practised: the most, ties in the class's order, said in that order, none before any")
	var after := p.practised(KIDS, CLASS_BASE + 180, CLASS_BASE + 400)
	_check(after.is_empty(), "nothing after school counts as practice (%s)" % after)
	# the same from a fresh app, with the class in another order
	var shuffled := people.duplicate()
	shuffled.reverse()
	var differ := 0
	for k in 60:
		if var_to_str(p.plan(people, CLASS_BASE + k, ["ms_rose"])) != var_to_str(_class_plan().plan(shuffled, CLASS_BASE + k, ["ms_rose"])):
			differ += 1
	_check(differ == 0, "the class's plan is the same from a fresh app, with the class in another order (%d differ)" % differ)
	# a child's day: the same shape as in a club (another world's numbers), with the class's own practice, trips, talks
	var own := 0
	for k in 100:
		for id: String in KIDS:
			var sc := p.scene_at(id, CLASS_BASE + k)
			if not LifePlan.SCHOOL_DRILLS.has(sc["drill"]) or not LifePlan.SCHOOL_TRIPS.has(sc["trip"]) \
					or not LifePlan.SCHOOL_TALKS.has(sc["talk"]):
				own += 1
	_check(own == 0, "a child's scenes have the class's own practice, trips and talks (%d wrong)" % own)
	# many slots, many children: only the class's places, each with its room, each seat one child's, talks in twos
	var many: Array = []
	for i in 30:
		many.append("kid%02d" % i)
	var bad := PackedStringArray()
	var used := {}
	var twos := 0
	var calm := {}
	for k in 720:
		var s := CLASS_BASE - 120 + k * 2
		var pl := p.plan(many if k % 2 == 0 else KIDS, s)
		var room: Dictionary = pl["class"]
		var seats := {}
		var at_talk := {}
		for id: Variant in pl["people"]:
			var sc: Dictionary = pl["people"][id]
			var place := String(sc["place"])
			if not CLASS_PLACES.has(place):
				bad.append("%s %s at %d" % [id, place, s])
				continue
			if bool(sc["night"]):
				calm[String(sc["kind"])] = true
				if place == "trip" or (place == "class" and String(sc["spot"]) != "read"):
					bad.append("%s busy after school (%s) at %d" % [id, place, s])
			if place == "class":
				var spot := String(sc["spot"])
				used[spot] = true
				var seat_key := "%s:%d" % [spot, sc["seat"]]
				if seats.has(seat_key) or not LifePlan.CLASS_ORDER.has(spot) or (room[spot] as Array).find(id) != int(sc["seat"]):
					bad.append("%s seat %s at %d" % [id, seat_key, s])
				seats[seat_key] = true
				if spot in ["draw", "jumps"] and (sc["with"] as Array).size() != (room[spot] as Array).size() - 1:
					bad.append("%s with %s at %d" % [id, sc["with"], s])
			elif place == "talk":
				var with: Array = sc["with"]
				var other: Dictionary = pl["people"].get(with[0], {}) if with.size() == 1 else {}
				if with.size() != 1 or other.get("with", []) != [id] or other.get("talk") != sc["talk"] \
						or other.get("pair") != sc["pair"] or int(other.get("seat", -1)) != 1 - int(sc["seat"]):
					bad.append("%s talks with %s at %d" % [id, with, s])
				var pair_key := "%s:%d" % [sc["talk"], sc["pair"]]
				at_talk[pair_key] = int(at_talk.get(pair_key, 0)) + 1
				if int(sc["pair"]) >= LifePlan.TALK_PAIRS:
					bad.append("%s: a third two at %s at %d" % [id, sc["talk"], s])
			elif not (sc["with"] as Array).is_empty():
				bad.append("%s with %s at %d" % [id, sc["with"], s])
		for spot: String in room:
			if LifePlan.CLASS_MOST.has(spot) and (room[spot] as Array).size() > int(LifePlan.CLASS_MOST[spot]):
				bad.append("%s full at %d: %s" % [spot, s, room[spot]])
		for key: String in at_talk:
			if int(at_talk[key]) != 2:
				bad.append("a talk of %d at %s at %d" % [at_talk[key], key, s])
			twos += 1
	_check(bad.is_empty(), "the class: its own places, each with its room and its seats, talks in twos (%s)"
		% ", ".join(bad.slice(0, 6)))
	_check(used.size() == LifePlan.CLASS_ORDER.size(), "every place of the class's practice is used some time (%s)" % [used.keys()])
	_check(twos > 100, "children talk in twos (%d twos)" % twos)
	_check(calm.keys().all(func(k: String) -> bool: return LifePlan.CALM_KINDS.has(k)) and not calm.has("nap"),
		"after school: a rest, a quiet talk or a book, and nobody naps (%s)" % [calm.keys()])
	var with_teacher := p.plan(people, CLASS_BASE + 7, ["ms_rose"])
	_check(not (with_teacher["people"] as Dictionary).has("ms_rose") and (with_teacher["court"] as Dictionary).is_empty(),
		"the teacher is out of the plan (they stay at the teacher's desk), and the classroom has no court")
	var none := 0
	for id: String in KIDS:
		for at: float in [CLASS_BASE * 120.0, (CLASS_BASE + 400) * 120.0 + 59.0]:
			none += int(p.sharpness(id, at) != 0.0) + p.dots(id, at) + p.practised_today(id, at)
	_check(none == 0, "nobody in the classroom has sharpness, dots or a count of practice")
	# the class's lines: short and kind, with no number; names isolated
	var said := PackedStringArray()
	for key: String in SchoolWorld.LIFE_LINES:
		var t := WorldWords.life_line(key, ["Ava", "Kai"], SchoolWorld.LIFE_LINES)
		var low := t.to_lower()
		if t.is_empty() or t.contains("{") or t.length() > 60 or RegEx.create_from_string("[0-9●○]").search(t) != null:
			said.append(key)
		for w: String in SCHOOL_NOT_SAID:
			if low.contains(w):
				said.append("%s (%s)" % [key, w])
	_check(said.is_empty(), "the class's lines are short and kind, with no number: %s" % ", ".join(said))
	_check(WorldWords.life_line("talk_window", ["Ava"], SchoolWorld.LIFE_LINES) == "chats with %s by the window"
		% WorldWords.name_in("Ava") and WorldWords.life_line("talk_window", ["Ava"]) == "", "the class's lines are its own, a name isolated")
	var t0 := Time.get_ticks_usec()
	for k in 20:
		p.plan(many, CLASS_BASE + 1000 + k)
	var per_plan := (Time.get_ticks_usec() - t0) / 20.0 / 1000.0
	print("class plan: %.2f ms a plan of 30 children" % per_plan)
	_check(per_plan < 5.0, "the class's plan is quick (%.2f ms)" % per_plan)


func _office() -> void:
	var p := _office_plan()
	for g: Array in OFFICE_SCENES:
		var sc := p.scene_at(String(g[0]), OFFICE_BASE + int(g[1]), bool(g[2]))
		_check(String(sc["kind"]) == g[3] and int(sc["first"]) == OFFICE_BASE + int(g[4]) and int(sc["length"]) == g[5]
			and int(sc["key"]) == g[6] and String(sc["drill"]) == "padel" and String(sc["trip"]) == g[7]
			and String(sc["talk"]) == g[8], "the office: %s at +%d: the second version's scene (got %s)" % [g[0], g[1], sc])
	for g: Array in OFFICE_PLANS:
		var pl := p.plan(STAFF, OFFICE_BASE + int(g[0]), [], AWAY)
		var got := _short(pl)
		_check(got == String(g[2]) and ",".join(PackedStringArray(pl["padel"])) == String(g[1]),
			"the office at +%d: the second version's places (got %s; padel %s)" % [g[0], got, pl["padel"]])
	_check(p.is_night(OFFICE_BASE - 121) and not p.is_night(OFFICE_BASE - 120) and not p.is_night(OFFICE_BASE + 239)
		and p.is_night(OFFICE_BASE + 240), "the office's night is outside office hours: 07:00 to 19:00 on its clock")
	# the same from a fresh app, mid-slot, with the people (and who is away) in another order
	var shuffled: Array = STAFF.duplicate()
	shuffled.reverse()
	var away: Array = AWAY.duplicate()
	away.reverse()
	var differ := 0
	for k in 90:
		var s := OFFICE_BASE + k * 3
		var late := LifePlan.slot_at(s * 120.0 + 61.5)
		if var_to_str(p.plan(STAFF, s, [], AWAY)) != var_to_str(_office_plan().plan(shuffled, late, [], away)):
			differ += 1
	_check(differ == 0, "the office's plan is the same from a fresh app, mid-slot, in another order (%d differ)" % differ)
	# many slots, two offices: only the office's places; two on the court and at most one who watches; twos only
	var many: Array = []
	for i in 28:
		many.append("staff%02d" % i)
	var many_away: Array = many.slice(20)
	var bad := PackedStringArray()
	var seen := {}
	var calm_kinds := {}
	var night_kinds := {}
	for k in 720:
		var s := OFFICE_BASE - 120 + k * 2
		var big := k % 2 == 0
		var pl := p.plan(many if big else STAFF, s, [], many_away if big else AWAY)
		var people: Dictionary = pl["people"]
		var padel: Array = pl["padel"]
		var court := 0
		var watch := 0
		var at_talk := {}
		if not (pl["court"] as Dictionary).is_empty():
			bad.append("a club's court at %d" % s)
		for id: Variant in people:
			var sc: Dictionary = people[id]
			var place := String(sc["place"])
			var quiet := bool(sc["calm"])
			seen[place + ("_" + String(sc["trip"]) if place == "trip" else "")] = true
			if not OFFICE_PLACES.has(place):
				bad.append("%s %s at %d" % [id, place, s])
			if bool(sc["night"]):
				night_kinds[String(sc["kind"])] = true
				if place in ["court", "watch", "trip"]:
					bad.append("%s %s after office hours at %d" % [id, place, s])
			elif quiet:
				calm_kinds[String(sc["kind"])] = true
				if place in ["court", "watch"] or (place == "trip" and String(sc["trip"]) != "coffee"):
					bad.append("%s is away but %s at %d" % [id, place, s])
			if quiet != ((many_away if big else AWAY) as Array).has(id):
				bad.append("%s's calm at %d" % [id, s])
			match place:
				"court":
					court += 1
					if padel.find(id) != int(sc["seat"]) or int(sc["seat"]) > 1 or sc["with"] != [padel[1 - int(sc["seat"])]]:
						bad.append("%s on the court at %d: %s" % [id, s, sc])
				"watch":
					watch += 1
					if padel.find(id) != 2 or int(sc["seat"]) != 2 or sc["with"] != padel.slice(0, 2):
						bad.append("%s watches at %d: %s" % [id, s, sc])
				"talk":
					var with: Array = sc["with"]
					var other: Dictionary = people.get(with[0], {}) if with.size() == 1 else {}
					if with.size() != 1 or other.get("with", []) != [id] or other.get("talk") != sc["talk"] \
							or int(other.get("seat", -1)) != 1 - int(sc["seat"]) or int(sc["pair"]) != 0 \
							or not LifePlan.OFFICE_TALKS.has(String(sc["talk"])):
						bad.append("%s talks with %s at %d" % [id, with, s])
					at_talk[sc["talk"]] = int(at_talk.get(sc["talk"], 0)) + 1
				"trip":
					if not LifePlan.OFFICE_TRIPS.has(String(sc["trip"])):
						bad.append("%s's trip %s at %d" % [id, sc["trip"], s])
			if place != "court" and place != "watch" and place != "talk" and not (sc["with"] as Array).is_empty():
				bad.append("%s with %s at %d" % [id, sc["with"], s])
		if not (court == 0 and padel.is_empty() or court == 2 and padel.size() == 2 + watch) or watch > 1:
			bad.append("padel of %d and %d who watch at %d: %s" % [court, watch, s, padel])
		for t: Variant in at_talk:
			if int(at_talk[t]) != 2:
				bad.append("a talk of %d at %s at %d" % [at_talk[t], t, s])
	_check(bad.is_empty(), "the office: its own places, two on the court and one who watches, twos only (%s)"
		% ", ".join(bad.slice(0, 6)))
	for want: String in ["court", "watch", "talk", "rest", "nap", "trip_sketch", "trip_coffee", "trip_terrace", "trip_smoke"]:
		_check(seen.has(want), "the office's day has %s now and then" % want)
	_check(calm_kinds.keys().all(func(k: String) -> bool: return LifePlan.OFFICE_CALM_KINDS.has(k))
		and calm_kinds.size() == LifePlan.OFFICE_CALM_KINDS.size(),
		"who is away rests, naps, talks or has a coffee, and nothing else by day (%s)" % [calm_kinds.keys()])
	_check(night_kinds.keys().all(func(k: String) -> bool: return LifePlan.NIGHT_KINDS.has(k)) and night_kinds.has("nap"),
		"outside office hours: a rest, a quiet talk or a nap (%s)" % [night_kinds.keys()])
	# who is busy is out of it; the calm list changes nothing in other worlds; nothing in the office is counted
	var busy_out := p.plan(STAFF, OFFICE_BASE + 5, ["ada", "ivy"], AWAY)
	_check(not (busy_out["people"] as Dictionary).has("ada") and not var_to_str(busy_out["padel"]).contains('"ivy"'),
		"who is busy is out of the office's plan")
	var club := _plan()
	var same := 0
	for k in 30:
		same += int(var_to_str(club.plan(PEOPLE, BASE + k)) == var_to_str(_plan().plan(PEOPLE, BASE + k, [], ["alice", "bob"])))
		same += int(var_to_str(_class_plan().plan(KIDS, CLASS_BASE + k)) == var_to_str(_class_plan().plan(KIDS, CLASS_BASE + k, [], ["mia"])))
	_check(same == 60, "a calm list changes nothing in a club or a classroom (%d of 60 the same)" % same)
	var none := 0
	for id: String in STAFF:
		for at: float in [OFFICE_BASE * 120.0, (OFFICE_BASE + 400) * 120.0 + 59.0]:
			none += int(p.sharpness(id, at) != 0.0) + p.dots(id, at) + p.practised_today(id, at)
	_check(none == 0, "nobody in the office has sharpness, dots or a count of practice")
	var t0 := Time.get_ticks_usec()
	for k in 20:
		p.plan(many, OFFICE_BASE + 1000 + k, [], many_away)
	var per_plan := (Time.get_ticks_usec() - t0) / 20.0 / 1000.0
	print("office plan: %.2f ms a plan of 28 people" % per_plan)
	_check(per_plan < 5.0, "the office's plan is quick (%.2f ms)" % per_plan)


func _penalties() -> void:
	var p := _soccer_plan()
	var pen := _pen_of(["eli", "fay", "gil", "hana"], BASE + 7)
	var bad := 0
	var hows := {"goal": 0, "save": 0, "post": 0}
	for n in 300:
		var a := p.penalty(pen, n)
		if var_to_str(a) != var_to_str(_soccer_plan().penalty(pen, n)):
			bad += 1
		if String(a["keeper"]) != "eli" or String(a["shooter"]) != ["fay", "gil", "hana"][n % 3] or int(a["n"]) != n:
			bad += 1
		if not [-1, 0, 1].has(int(a["aim"])) or not [-1, 0, 1].has(int(a["dive"])):
			bad += 1
		var how := String(a["how"])
		hows[how] = int(hows.get(how, 0)) + 1
		if how == "post" and int(a["aim"]) == 0 or how == "save" and int(a["dive"]) != int(a["aim"]) \
				or how == "goal" and int(a["dive"]) == int(a["aim"]):
			bad += 1
	_check(bad == 0, "a penalty is the same everywhere; the keeper never shoots, the others shoot in turn; a save is the keeper's guess (%d wrong)"
		% bad)
	_check(hows["goal"] > hows["save"] and hows["save"] > 20 and hows["post"] > 10 and hows.size() == 3,
		"goals, saves and a few off the post (%s)" % [hows])
	_check(p.penalty(_pen_of(["eli"], BASE), 0).is_empty(), "no penalties without someone to shoot")
	# a sharper shooter hits the post less: someone with 4 dots or more never does; a bot, with none, sometimes does
	var sharp := ""
	var at := 0
	for k in range(0, 600, 10):
		for id: String in ["alice", "bob", "carol", "drew", "eli", "fay", "gil", "hana"]:
			if sharp.is_empty() and p.dots(id, float((BASE + k) * LifePlan.SLOT_S)) >= 4:
				sharp = id
				at = BASE + k
	var posts := [0, 0]
	if not sharp.is_empty():
		for n in 200:
			posts[0] += 1 if String(p.penalty(_pen_of(["bot:nova", sharp], at), n)["how"]) == "post" else 0
			posts[1] += 1 if String(p.penalty(_pen_of(["bot:pixel", "bot:nova"], at), n)["how"]) == "post" else 0
	_check(not sharp.is_empty() and posts[0] == 0 and posts[1] > 10,
		"a sharp shooter (%s, 4 dots or more) never hits the post, a bot sometimes does (%s)" % [sharp, posts])


func _keepups_sprints() -> void:
	var p := _soccer_plan()
	var g := {"id": "keepup@%d:gil" % (BASE + 3), "kind": "keepup", "ids": ["gil"], "first": BASE + 3, "end": BASE + 6}
	var runs := p.keepup_runs(g, 300.0)
	var bad := 0
	var lift := p.dots("gil", float((BASE + 3) * LifePlan.SLOT_S))
	var t := 0.0
	for r: Dictionary in runs:
		var n := int(r["touches"])
		if not is_equal_approx(float(r["t"]), t) or n < 5 + 2 * lift or n > 13 + 2 * lift:
			bad += 1
		t += n * LifePlan.TOUCH_S + LifePlan.DROP_S
	_check(runs.size() > 10 and bad == 0 and var_to_str(runs) == var_to_str(_soccer_plan().keepup_runs(g, 300.0)),
		"keep-ups: runs of 5 to 13 touches (two more a dot), one after the other, the same everywhere (%d runs, %d wrong)"
		% [runs.size(), bad])
	var bot := {"id": "keepup@%d:bot:nova" % BASE, "kind": "keepup", "ids": ["bot:nova"], "first": BASE, "end": BASE + 2}
	# someone with dots, in a group with the bot's id (so the same draws): two touches more a run for each dot
	var sharp_runs := 0
	var who := ""
	for k in range(0, 600, 10):
		for id: String in ["alice", "bob", "carol", "drew", "eli", "fay", "gil", "hana"]:
			if not who.is_empty():
				break
			var d := p.dots(id, float((BASE + k) * LifePlan.SLOT_S))
			if d >= 2:
				who = id
				var gb := {"id": bot["id"], "kind": "keepup", "ids": [id], "first": BASE + k, "end": BASE + k + 2}
				var mine := 0
				var plain := 0
				for r: Dictionary in p.keepup_runs(gb, 200.0).slice(0, 10):
					mine += int(r["touches"])
				for r: Dictionary in p.keepup_runs(bot, 200.0).slice(0, 10):
					plain += int(r["touches"])
				sharp_runs = mine - plain if mine - plain == 10 * 2 * d else -1
	_check(sharp_runs > 0, "a sharper juggler keeps the ball up longer (%s: %d touches more in ten runs)" % [who, sharp_runs])
	var slow := p.sprint_s("bot:nova", BASE)
	var quick := 9.0
	for k in range(0, 600, 10):
		quick = minf(quick, p.sprint_s("bob", BASE + k))
	_check(is_equal_approx(slow, 2.4) and quick < slow and quick >= 2.0,
		"a sharper sprinter is a little quicker along the side line (%.2f s against %.2f s)" % [quick, slow])
