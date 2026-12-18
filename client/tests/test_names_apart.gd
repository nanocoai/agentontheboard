extends Node
## Checks that the names over people's heads in a sport world can be read (NamePills.apart, NamePlaces):
## - the rule on its own, on made-up crowds: names that do not touch stay where they are; of two that would, the one of
##   who is farther away makes way, with its head still under it; in a crowd without room for all, the bots' names go
##   first, then those of the people farthest away, while mine stays over its head and the ones that matter most keep a
##   name; people who walk past each other: no name changes its side more than once a second, and none jumps; and it is
##   cheap: no look at the places while nobody moves, and few while a full club walks (the times are printed);
## - the soccer club and the padel club with 12 friends and 8 bots on 15 screens, phones and computers: no two names lie
##   on each other, every person in view has a name, mine stands over its head, and a bubble and its tail know where a
##   name went. The same crowd with the office's way (apart off): every name over its head, as ever;
## - a live match on the soccer club's pitch, where people run: mine never moves, the one at the ball always has a name,
##   hardly any names meet, and none for long.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_names_apart.tscn
## TEST_VERBOSE=1 prints every check.

const CLUBS := [["the soccer club", "res://demo/soccer.json"], ["the padel club", "res://demo/padel_feed.json"]]
const FRIENDS := ["Ivy", "Jonathan", "Kim", "Alexandra"]   ## four more friends, for a club of twelve
const BOTS := ["Nugget", "Gizmo", "Pixel", "Nova", "Quark", "Rusty", "Turbo", "Widget"]
const SCREENS := [   # what, its size (in the HUD's 2D units: points on a phone), a phone, held sideways
	["a phone held sideways", Vector2i(844, 390), true, true],
	["a small phone held sideways", Vector2i(667, 375), true, true],
	["a phone with a notch held sideways", Vector2i(812, 375), true, true, Vector4(47, 0, 47, 21)],
	["a narrow phone held sideways", Vector2i(640, 360), true, true],
	["the smallest phone held sideways", Vector2i(568, 320), true, true],
	["a phone held upright", Vector2i(390, 844), true, false],
	["a long upright phone", Vector2i(360, 800), true, false],
	["a small upright phone", Vector2i(375, 667), true, false],
	["an iPad held sideways", Vector2i(1024, 768), true, true],
	["an upright iPad", Vector2i(768, 1024), true, false],
	["a desktop screen", Vector2i(1600, 900), false, true],
	["a wide desktop screen (2560 x 1080)", Vector2i(2133, 900), false, true],
	["a tall desktop window (800 x 1000)", Vector2i(1600, 2000), false, false],
	["a laptop screen (1440 x 900)", Vector2i(1600, 1000), false, true],
	["a square desktop screen (1280 x 1024)", Vector2i(1600, 1280), false, true],
]
const TOUCH := 2.0      ## two names may lie on each other by this much (px)
const FRAME := 1.0 / 60.0
const MATCH_S := 25.0   ## so much of the live match, on an upright phone

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"


func _ready() -> void:
	get_tree().create_timer(280.0).timeout.connect(func() -> void:
		print("test_names_apart: no end after 280 s")
		AppQuit.quit(get_tree(), 1))
	_makes_way()
	_no_room()
	_walk_past()
	_cheap()
	for club: Array in CLUBS:
		await _club(club[0], club[1])
	Layout.insets = Vector4.ZERO
	Layout.force(false)
	print("test_names_apart: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	AppQuit.quit(get_tree(), 1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)


func _until(cond: Callable, seconds := 60.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


# --- the rule on its own ----------------------------------------------------------------------------------------------

const PHONE := Rect2(0, 0, 412, 915)

## Puts a name on the screen of `places` in this frame: its head at `head`, `wide` px wide.
func _name(places: NamePlaces, id: String, head: Vector2, far: float, wide := 60.0, must := 0) -> NamePlaces.Name:
	var n := places.of(id)
	n.box = Rect2((head - Vector2(wide * 0.5, 25.0)).round(), Vector2(wide, 25.0))
	n.far = far
	n.bot = id.begins_with("bot:")
	n.must = must
	return n


## By how much two boxes lie on each other (px), the shorter way out.
static func _on(a: Rect2, b: Rect2) -> float:
	var both := a.intersection(b)
	return minf(both.size.x, both.size.y) if a.intersects(b) else 0.0


## The pairs of these boxes (id -> Rect2) that lie on each other by more than TOUCH.
static func _pairs(boxes: Dictionary) -> PackedStringArray:
	var out := PackedStringArray()
	var ids := boxes.keys()
	for a in ids.size():
		for b in a:
			if _on(boxes[ids[a]], boxes[ids[b]]) > TOUCH:
				out.append("%s on %s" % [ids[a], ids[b]])
	return out


## The names of `places` that show, where they stand.
static func _shown(places: NamePlaces) -> Dictionary:
	var out := {}
	for id: String in places.names:
		var n: NamePlaces.Name = places.names[id]
		if n.here > 0.5:
			out[id] = n.now()
	return out


func _makes_way() -> void:
	var places := NamePlaces.new()
	for i in 12:
		_name(places, "p%d" % i, Vector2(60 + (i % 5) * 66, 100 + (i / 5) * 30), 10.0 + i)
	places.step(FRAME, PHONE)
	_check(places.names.values().all(func(n: NamePlaces.Name) -> bool: return n.shift == Vector2.ZERO and n.here == 1.0),
		"twelve names close together that do not touch: each stays over its head")
	var rng := RandomNumberGenerator.new()
	rng.seed = 5
	var wrong := PackedStringArray()
	var far := 0.0
	for k in 400:
		places = NamePlaces.new()
		var at := Vector2(200, 400)
		var near := _name(places, "near", at, 10.0, rng.randf_range(40, 90))
		var other := _name(places, "far", at + Vector2(rng.randf_range(-80, 80), rng.randf_range(-30, 30)), 14.0, rng.randf_range(40, 90))
		var touch := _on(near.box, other.box) > 0.0
		places.step(FRAME, PHONE)
		if near.shift != Vector2.ZERO or (other.shift != Vector2.ZERO) != (touch and _on(near.box, other.box) > NamePlaces.TOUCH) \
				or _on(near.now(), other.now()) > TOUCH or absf(other.shift.x) > other.box.size.x * 0.5:
			wrong.append("%s and %s: %s, %s" % [near.box, other.box, near.shift, other.shift])
		far = maxf(far, other.shift.length())
	_check(wrong.is_empty(), "two people close together, 400 times: the nearer one's name stays, the other's makes way only when they touch, and stays over its head (%d wrong: %s)"
		% [wrong.size(), "; ".join(wrong.slice(0, 2))])
	_check(far <= 40.0, "it goes no farther than a name and a half (%.0f px at most)" % far)
	# a bubble: a name does not move under one when another place is about as near, also not the bubble's own speaker's
	for whose: String in ["", "near", "far"]:
		var at := [Rect2(), Rect2()]
		for k in 2:
			places = NamePlaces.new()
			_name(places, "near", Vector2(200, 400), 10.0)
			var n := _name(places, "far", Vector2(246, 392), 14.0)
			var bubble := (at[0] as Rect2).grow(-4.0)
			places.step(FRAME, PHONE, func() -> Array[Array]: return ([[whose, bubble]] if k == 1 else []) as Array[Array])
			at[k] = n.now()
			_check(_on(at[k], places.names["near"].now()) <= TOUCH, "of two names close together the farther one makes way (%s)" % at[k])
		_check((at[0] == at[1]) == (whose == "far"), "with %s bubble where it would go, it goes %s (%s, %s without)"
			% ["its own" if whose == "far" else "another's", "there" if whose == "far" else "elsewhere", at[1], at[0]])


func _no_room() -> void:
	# nine people and three bots on one spot: there is room for some names only
	var places := NamePlaces.new()
	for i in 9:
		_name(places, "p%d" % i, Vector2(200, 400), 10.0 + i, 60.0, 1 if i == 8 else (2 if i == 5 else 0))
	for i in 3:
		_name(places, "bot:%d" % i, Vector2(200, 400), 5.0 + i)
	places.step(FRAME, PHONE)
	var shown := _shown(places)
	_check(_pairs(shown).is_empty(), "twelve on one spot: no two names lie on each other (%s)" % ", ".join(_pairs(shown)))
	_check(shown.has("p5") and places.names["p5"].shift == Vector2.ZERO, "mine stands over its head")
	_check(shown.has("p8"), "the one at the ball has a name, though they are the farthest")
	_check(not (shown.has("bot:0") or shown.has("bot:1") or shown.has("bot:2")), "the bots' names go first, also the nearest bot's")
	var rest := ["p0", "p1", "p2", "p3", "p4", "p6", "p7"]
	var got := rest.filter(func(id: String) -> bool: return shown.has(id))
	_check(got == rest.slice(0, got.size()) and got.size() >= 2 and got.size() < rest.size(),
		"then those of the people farthest away (named: %s)" % ", ".join(got))


func _walk_past() -> void:
	for pace: float in [25.0, 60.0, 110.0]:   # px a second: a walk on a phone, on a computer, a run
		var places := NamePlaces.new()
		var t := 0.0
		var long := 300.0 / (2.0 * pace)
		var meet := 0.0       # how long the two names lie on each other
		var turns := {}       # who changed its side -> when
		var fastest := 0.0
		while t < long:
			t += FRAME
			var a := _name(places, "a", Vector2(50 + pace * t, 402), 12.0)
			var b := _name(places, "b", Vector2(350 - pace * t, 398), 12.1, 70.0)
			var was := [a.shift, a.off, b.shift, b.off]
			places.step(FRAME, PHONE)
			fastest = maxf(fastest, maxf(a.shift.distance_to(was[0]), b.shift.distance_to(was[2])) / FRAME)
			for k in 2:
				var n: NamePlaces.Name = [a, b][k]
				if t > FRAME and NamePlaces.side_of(n.off) != NamePlaces.side_of(was[k * 2 + 1]):
					turns[n.id] = turns.get(n.id, []) + [t]
			meet += FRAME if _on(a.now(), b.now()) > TOUCH else 0.0
		var close := false
		for id: String in turns:
			for k in range(1, (turns[id] as Array).size()):
				close = close or turns[id][k] - turns[id][k - 1] < 0.99
		var all := 0
		for id: String in turns:
			all += (turns[id] as Array).size()
		_check(turns.size() == 1 and all <= 3 and not close, "two who pass at %d px a second each: one of the names makes way and comes back (%s)" % [pace, turns])
		_check(meet <= 0.35, "they lie on each other for no more than a moment (%.2f s)" % meet)
		_check(fastest <= 400.0, "a name glides, it does not jump (%.0f px a second at most)" % fastest)


func _cheap() -> void:
	var places := NamePlaces.new()
	var rng := RandomNumberGenerator.new()
	rng.seed = 11
	var heads := []
	for i in 20:
		heads.append([Vector2(rng.randf_range(30, 380), rng.randf_range(300, 420)), Vector2.from_angle(rng.randf() * TAU) * rng.randf_range(10, 40)])
	var all := func() -> void:
		for i in 20:
			_name(places, ("p%d" % i) if i < 12 else "bot:%d" % i, heads[i][0], 10.0 + i * 0.5, 50.0 + i * 1.5)
	for k in 120:
		all.call()
		places.step(FRAME, PHONE)
	var looked := places._looked
	for k in 120:
		all.call()
		places.step(FRAME, PHONE)
	_check(places._looked == looked and _pairs(_shown(places)).is_empty(), "nobody moves: the places are not looked at again in two seconds")
	var looks := 0
	var us := PackedInt64Array()
	for k in 600:
		for h: Array in heads:
			h[0] += h[1] * FRAME
			if not Rect2(30, 300, 350, 120).has_point(h[0]):
				h[1] = -h[1]
		all.call()
		looked = places._looked
		var t0 := Time.get_ticks_usec()
		places.step(FRAME, PHONE)
		us.append(Time.get_ticks_usec() - t0)
		looks += 1 if places._looked != looked else 0
	_check(looks <= 120, "twelve people and eight bots walk for ten seconds: the places are looked at %d times, about ten a second" % looks)
	var sum := 0
	for u in us:
		sum += u
	us.sort()
	print("the names' places, 12 people and 8 bots who all walk: %.2f ms a frame on average, %.2f ms in one of a hundred frames, with %d looks in %d frames"
		% [sum / 1000.0 / us.size(), us[int(us.size() * 0.99)] / 1000.0, looks, us.size()])


# --- the clubs --------------------------------------------------------------------------------------------------------

## The demo feed at `file` with twelve friends and eight bots, all there, and nobody in a match or a challenge.
func _full(file: String) -> Dictionary:
	_check(Feed.load_file(file) == OK, "%s loads" % file)
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	var people: Array = snap["people"]
	for i in FRIENDS.size():
		var p: Dictionary = (people[i] as Dictionary).duplicate(true)
		p["id"] = String(FRIENDS[i]).to_lower()
		p["name"] = FRIENDS[i]
		if (p["avatar"] as Dictionary).has("name"):
			p["avatar"]["name"] = FRIENDS[i]
		people.append(p)
	for p: Dictionary in people:
		snap["presence"][p["id"]] = {"state": "working"}
	var matches: Dictionary = snap["matches"]
	var one: Dictionary = matches["world"]["bots"][0]
	matches["world"]["bots"] = BOTS.map(func(who: String) -> Dictionary:
		var b := one.duplicate(true)
		b["id"] = "bot:" + who.to_lower()
		b["name"] = who
		return b)
	matches["world"].erase("live")
	matches.erase("challenges")
	var f: Dictionary = snap["office"].get("features", {})
	f["idle_trips"] = false   # a still crowd: the padel club's life off (people who run: the match below)
	snap["office"]["features"] = f
	return snap


func _club(what: String, file: String) -> void:
	var snap := _full(file)
	Feed.apply_snapshot(snap)
	var vp := SubViewport.new()
	vp.size = Vector2i(1600, 900)
	add_child(vp)
	var world := WorldTheme.instantiate(Feed.office()) as SportWorld
	var ready := [false]
	world.crowd_ready.connect(func() -> void: ready[0] = true)
	vp.add_child(world)
	_check(await _until(func() -> bool: return ready[0], 120.0), "%s loads with its people" % what)
	if not ready[0]:
		vp.queue_free()
		return
	var hud := WorldTheme.hud(Feed.office()) as WorldHud
	hud.office = world
	vp.add_child(hud)
	world.crowd.set_process(false)   # nobody starts a jog, or a line of their own
	world.camera_rig._intro = 0.0    # no fly-in
	world.camera_rig._hold = true    # no sway
	_check(await _until(func() -> bool: return world.characters.size() == 20 and world.characters.keys().all(func(id: String) -> bool:
		return not (world.crowd._walking.has(id) or (world.characters[id] as OfficeCharacter).dropping()))),
		"%s: 12 people and 8 bots, each in their place (%d)" % [what, world.characters.size()])
	var before := 0
	for screen: Array in SCREENS:
		vp.size = screen[1]
		Layout.insets = screen[4] if screen.size() > 4 else Vector4.ZERO
		Layout.force(screen[2], screen[3])
		for i in 8:
			await get_tree().process_frame
			world.camera_rig._place(0.0)
		before += await _screen("%s, %s" % [what, screen[0]], world)
	_check(before > 60, "%s: without this rule many names lie on each other on these screens (%d pairs)" % [what, before])
	await _gone(what, world)
	if world is SoccerWorld:
		await _match(world, vp)
	vp.queue_free()
	for i in 3:
		await get_tree().process_frame


## Where a person's name stands when nothing is in its way, as in the office.
func _own(world: SportWorld, id: String) -> Vector2:
	var c: OfficeCharacter = world.characters[id]
	var s := (world.pills._pills[id]["root"] as Control).size
	var head := c.global_position + Vector3(0, float(c.def.get("height_m", 1.4)) + 0.25, 0)
	return (world.camera_rig.camera.unproject_position(head) - Vector2(s.x * 0.5, s.y)).round()


## Where the names on the screen would stand over their heads now (id -> Rect2): _own, for every name that is on it.
func _heads(world: SportWorld) -> Dictionary:
	var screen := Rect2(Vector2.ZERO, world.pills.size)
	var out := {}
	for id: String in world.pills._pills:
		var box := Rect2(_own(world, id), (world.pills._pills[id]["root"] as Control).size)
		if screen.intersects(box):
			out[id] = box
	return out


## The boxes of the names that show (id -> Rect2).
func _names(world: SportWorld) -> Dictionary:
	var out := {}
	for id: String in world.pills._pills:
		var root := world.pills._pills[id]["root"] as Control
		if root.visible and root.modulate.a > 0.3 and Rect2(Vector2.ZERO, world.pills.size).intersects(root.get_rect()):
			out[id] = root.get_rect()
	return out


## Returns how many pairs of names would lie on each other without the rule.
func _screen(what: String, world: SportWorld) -> int:
	var pills := world.pills
	pills.refresh()
	pills._places = NamePlaces.new()
	for i in 2:
		await get_tree().process_frame
	var me := OfficeActions.me()
	var own := _heads(world)
	var names := _names(world)
	var pairs := _pairs(names)
	_check(pairs.is_empty(), "%s: no two names lie on each other (%s)" % [what, ", ".join(pairs)])
	var people := own.keys().filter(func(id: String) -> bool: return not id.begins_with("bot:"))
	var without := people.filter(func(id: String) -> bool: return not names.has(id))
	_check(without.size() <= 1 and not without.has(me), "%s: the people in view have their names (%d of %d, without: %s)"
		% [what, people.size() - without.size(), people.size(), ", ".join(without)])
	if own.has(me):
		_check(names.has(me) and (names[me] as Rect2).position.distance_to(own[me].position) < 1.5, "%s: mine stands over its head" % what)
	var far := ""
	for id: String in names:
		var by: Vector2 = names[id].position - own[id].position
		if absf(by.x) > names[id].size.x * 0.5 or by.y > names[id].size.y + 4.0 or by.y < -4.0 * (names[id].size.y + 2.0) \
				or by.distance_to(pills.pill_shift(id)) > 1.5:
			far += "%s by %s " % [id, by]
	_check(far.is_empty(), "%s: each name is still over its person, and the pills say how far it went (%s)" % [what, far])
	var would := _pairs(own).size()
	if would == 0:
		_check(names.keys().all(func(id: String) -> bool: return names[id].position == own[id].position), "%s: no names meet, none moves" % what)
	# the office's way: the same crowd, every name over its head. The heads of the same frame as the names: who walks
	# (the viewer, to their place for a computer's view) is a step further on in the next one, more than 1.5 points in a
	# long frame
	pills.apart = false
	pills._places = NamePlaces.new()
	await get_tree().process_frame
	var all := _names(world)
	var heads := _heads(world)
	_check(all.size() == heads.size() and heads.keys().all(func(id: String) -> bool: return all.has(id) and all[id].position.distance_to(heads[id].position) < 1.5)
		and pills._pills.keys().all(func(id: String) -> bool: return pills.pill_shift(id) == Vector2.ZERO),
		"%s: the office's way, every name over its head (%d of %d)" % [what, all.size(), heads.size()])
	pills.apart = true
	if _verbose:
		var dots := own.keys().filter(func(id: String) -> bool: return not names.has(id))
		print("%s: %d names in view, %d pairs on each other without the rule, only a dot: %s" % [what, own.size(), would, ", ".join(dots)])
	return would


## Somebody who is taken out of the club in the middle of a line takes it along: their bubble and what pops over them go
## with the next frame, without an error (which ends a run here).
func _gone(what: String, world: SportWorld) -> void:
	var shown := world.float_text._items.size()
	var who := Node3D.new()
	world.add_child(who)
	world.float_text.say(who, "See you tomorrow!", 5.0, 1.4, Vector2(30.0, -10.0))
	world.float_text.pop(who, "+5", "", "gift", 1.4)
	for i in 2:
		await get_tree().process_frame
	_check(world.float_text._items.size() == shown + 2, "%s: a bubble and a pop over somebody" % what)
	who.free()
	_check(world.float_text.say_rects().size() <= shown + 1 and world.float_text.tail_rects().size() <= shown + 1, "%s: their boxes, with the person gone" % what)
	await get_tree().process_frame
	_check(world.float_text._items.size() <= shown, "%s: both go with the person" % what)


# --- a live match on the pitch ----------------------------------------------------------------------------------------

func _match(world: SoccerWorld, vp: SubViewport) -> void:
	vp.size = Vector2i(412, 915)
	Layout.insets = Vector4.ZERO
	Layout.force(true, false)
	var m := SoccerWatch.stand_in_match({"size": 5, "seed": 5, "live": true, "at": 3.0})
	m["id"] = "wm_names"
	var matches: Dictionary = (Feed.snapshot["matches"] as Dictionary).duplicate(true)
	matches["world"]["live"] = m
	Feed.apply_update({"replace": {"matches": matches}})
	var live := world.live_match
	if not await _until(func() -> bool: return live.on, 60.0):
		_check(false, "the live match starts")
		return
	live.view.run_on = null   # no run to the places: the match itself, at a pace of its own
	for node: Node in [live, world, world.camera_rig, world.pills]:
		node.set_process(false)
	var rig := world.camera_rig as WorldCamera
	var pills := world.pills
	var goals := PackedVector3Array([world.to_world(Vector3(-live.plan.L, 0.0, 0.0)), world.to_world(Vector3(live.plan.L, 0.0, 0.0))])
	rig.show_play(goals, world.to_world(live.plan.ball(8.0)))
	rig.view("broadcast")
	for i in 3:
		await get_tree().process_frame
	pills.refresh()
	pills._places = NamePlaces.new()
	var me := OfficeActions.me()
	var dt := 1.0 / 30.0
	var frames := int(MATCH_S / dt)
	var met := 0              # frames with two names on each other,
	var would := 0            # and without the rule
	var longest := 0.0        # the longest that two names lie on each other
	var lasts := {}
	var lost := PackedStringArray()
	var turns := {}           # id -> when it changed its side
	var often := PackedStringArray()
	var fastest := 0.0
	var mine_moved := false
	var changes := 0
	var seen := 0
	for k in frames:
		var t := 8.0 + k * dt
		rig.show_play(goals, world.to_world(live.plan.ball(t + SoccerLive.AHEAD)))
		live.view.show_at(t, dt)
		live._place()
		rig._process(dt)
		if live.view.carrier >= 0:
			pills.at_ball = live.plan.players[live.view.carrier].id
		var was := {}
		for id: String in pills._places.names:
			var n: NamePlaces.Name = pills._places.names[id]
			was[id] = [n.shift, n.off, n.here]
		pills._process(dt)
		if k == 0:
			continue
		var own := {}
		for id: String in pills._places.names:
			var n: NamePlaces.Name = pills._places.names[id]
			own[id] = n.box
			seen += 1
			if not was.has(id):
				continue
			if was[id][2] > 0.0 and n.here > 0.0:
				fastest = maxf(fastest, n.shift.distance_to(was[id][0]) / dt)
			if n.named and NamePlaces.side_of(n.off) != NamePlaces.side_of(was[id][1]):
				changes += 1
				if t - float(turns.get(id, -9.0)) < 0.95:
					often.append(id)
				turns[id] = t
		for id: String in [me, pills.at_ball]:
			if own.has(id) and not _names(world).has(id):
				lost.append("%s at %.1f s" % [id, t])
		mine_moved = mine_moved or pills.pill_shift(me) != Vector2.ZERO
		would += 1 if not _pairs(own).is_empty() else 0
		var now := {}
		for pair in _pairs(_names(world)):
			now[pair] = float(lasts.get(pair, 0.0)) + dt
			longest = maxf(longest, now[pair])
		lasts = now
		met += 1 if not now.is_empty() else 0
	_check(would > frames / 2, "a live match on an upright phone: without the rule names lie on each other most of the time (%d of %d frames)" % [would, frames])
	_check(met < frames / 5, "with it hardly ever (%d of %d frames)" % [met, frames])
	_check(longest <= 1.3, "and not for long (%.1f s at most)" % longest)
	_check(lost.is_empty(), "mine and the one at the ball always have a name (%s)" % ", ".join(lost.slice(0, 3)))
	_check(not mine_moved, "mine never moves from its head")
	_check(often.is_empty(), "no name changes its side more than once a second (%s)" % ", ".join(often.slice(0, 5)))
	_check(fastest <= 700.0, "the names glide, they do not jump (%.0f px a second at most)" % fastest)
	print("a live match for %d s on an upright phone: %.1f names in view, a name changes its side %.1f times a minute"
		% [MATCH_S, float(seen) / frames, changes / (float(seen) / frames) / (MATCH_S / 60.0)])
	for node: Node in [live, world, world.camera_rig, world.pills]:
		node.set_process(true)
