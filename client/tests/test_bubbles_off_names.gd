extends Node
## Checks the speech bubbles of the soccer club and the padel club (SportWorld.take_line and free_spot, which the
## classroom shares: test_worlds has the rule on its own), on a computer (1600 x 900) and on a phone held upright
## (412 x 915) and sideways (915 x 412), with 8 people in the club and with 12, most of them in the warm-up corner, their
## names close together, and the world's two bots:
## - the crowd's small talk shows in a free place or not at all: no bubble touches a name but its speaker's, another
##   bubble, or a card, a button or a news line of the HUD, and each is whole on screen. The bubbles as they stood before
##   (each over its speaker) are counted beside them, so the numbers say what the rule is for;
## - enough of it still shows, with one line at a time and with as many as a full club says at once;
## - a line that is not the crowd's (from the feed, from a match) always shows: in a free place when there is one, else
##   over its speaker, as ever; and so do the hello of who comes back and the goodbye of who goes;
## - a mark over someone's head in the padel club (a challenge, the champion's tag) stands over their bubble, also over
##   one that moved up;
## - the HUD's cards the bubbles keep clear of are the ones on screen (WorldHud.boxes);
## - the names wait while the world's start shows, and come back where they are: a line said meanwhile keeps clear of
##   them too, so that no name comes back under a bubble (_names_wait), and is still up when they come back. The rounds
##   above measure what shows after it.
## The test plays the rounds itself (_hold): the club's clock stands still at a moment of each round's own (seconds into
## the demo feed's time, in the life plan's slot that the club shows), the drills on the court and the pitch, the names
## and the bubbles move one frame (FRAME) at a time, and the lines are measured in each of the first frames after they
## are said, past the names' next look at their places. So a round shows the same on any machine and at any time of day:
## where a drill's players run, and when the names look again, do not depend on how fast the machine got there.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_bubbles_off_names.tscn
## TEST_VERBOSE=1 prints every check, the cards, and what is in the way of a line that finds no place. TEST_WATCH_S=60
## also lets each club talk on its own for a minute on each screen and prints how much of the time its bubbles lie on
## something: people jog and walk, so a name can come under a bubble that was in a free place when it was said.

const CLUBS := [   # what, its demo feed, what the people do: the demo's eight friends, then MORE
	["the soccer club", "res://demo/soccer.json",
		["working", "working", "working", "working", "working", "working", "working", "around",
		"working", "around", "around", "away"]],
	["the padel club", "res://demo/padel_feed.json",   # its warm-up has room for eight: six friends and the two bots
		["working", "working", "working", "working", "working", "working", "around", "around",
		"around", "around", "away", "away"]],
]
const MORE := ["Ivy", "Jon", "Kim", "Leo"]   ## four more friends, for a club of twelve
const SCREENS := [   # what, its size (in the HUD's 2D units: points on a phone), a phone, held sideways
	["1600 x 900", Vector2i(1600, 900), false, false],
	["a phone held upright", Vector2i(412, 915), true, false],
	["a phone held sideways", Vector2i(915, 412), true, true],
]
const ROUNDS := 12    ## on each screen: everyone is asked for a line, in an order of the round's own
const ALONE := 4      ## and each person for this many lines with no other bubble up
## The share of the lines that must still show on each screen: of those said with no other bubble up, and, when a full
## club talks at once, of as many as showed before. The least of the twelve screens have 0.35 and 0.43 (a phone held
## upright on the soccer club's warm-up corner, where the names beside each other fill the width); on a computer nearly
## every line shows.
const SHOW_ALONE := 0.33
const SHOW_AT_ONCE := 0.33
const LONG_S := 60.0  ## the lines of a round stay until the round ends
const FRAME := 1.0 / 60.0   ## the rounds play the club a frame this long at a time (s)
const FIRST_S := 2.0        ## the first round's moment: so many seconds into the club's clock (its demo time),
const ROUND_S := 10.0       ## each next one this much later: the rounds of a screen span the life plan's slot (2 min)
const WARM_S := 1.5         ## the club plays this long up to a round's moment, from where its clock puts everyone
const LOOK_FRAMES := 8      ## the frames after the lines are said that are measured: past the names' next look,
                            ## wherever it falls (NamePlaces.LOOK_S)

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _watch_s := OS.get_environment("TEST_WATCH_S").to_float()
var _rng := RandomNumberGenerator.new()
var _moved := 0       ## in this club, on all its screens: bubbles beside their speaker's name or over it, with a tail,
var _up := 0          ## and bubbles that moved up, with a mark over their speaker (_marks)
var _played: Array[Node] = []   ## what the test moves a frame at a time while it plays the club (_hold)
var _now := 0.0       ## the club's clock then (unix s)
var _idle := 0.0      ## the watch camera's wait, given back after


func _ready() -> void:
	var most := 240.0 + 2.0 * _watch_s * CLUBS.size() * 2 * SCREENS.size()
	get_tree().create_timer(most).timeout.connect(func() -> void:
		print("test_bubbles_off_names: no end after %d s" % most)
		AppQuit.quit(get_tree(), 1))
	_rng.seed = 20
	for club: Array in CLUBS:
		await _club(club[0], club[1], club[2])
	Layout.force(false)
	print("test_bubbles_off_names: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	AppQuit.quit(get_tree(), 1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


func _until(cond: Callable, seconds := 60.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


## The demo feed at `file` with twelve friends who do what `doing` says, and nobody in a match or a challenge.
func _twelve(file: String, doing: Array) -> Dictionary:
	_check(Feed.load_file(file) == OK, "%s loads" % file)
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	var people: Array = snap["people"]
	for i in MORE.size():
		var p: Dictionary = (people[i] as Dictionary).duplicate(true)
		p["id"] = String(MORE[i]).to_lower()
		p["name"] = MORE[i]
		if (p["avatar"] as Dictionary).has("name"):
			p["avatar"]["name"] = MORE[i]
		people.append(p)
	for i in people.size():
		snap["presence"][people[i]["id"]] = {"state": doing[i]}
	((snap["matches"] as Dictionary)["world"] as Dictionary).erase("live")
	(snap["matches"] as Dictionary).erase("challenges")
	return snap


## A club on its demo feed with its HUD, as main.gd shows it, in a window of its own; the same club with eight friends
## after four left; each on every screen.
func _club(what: String, file: String, doing: Array) -> void:
	var twelve := _twelve(file, doing)
	var eight := twelve.duplicate(true)
	(eight["people"] as Array).resize(doing.size() - MORE.size())
	Feed.apply_snapshot(twelve)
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
	_check(world.hud_boxes().is_empty(), "%s: no HUD yet, no cards" % what)
	var hud := WorldTheme.hud(Feed.office()) as WorldHud
	hud.office = world
	vp.add_child(hud)
	if PadelOffice.plays_in(world):   # the court's sign, the invite card (main.gd)
		var po := PadelOffice.new()
		po.name = "PadelOffice"
		po.setup(world, hud)
		hud.root.add_child(po)
		hud.root.move_child(po, 0)
	world.crowd.set_process(false)   # nobody starts a jog, or a line of their own
	world.camera_rig._intro = 0.0    # no fly-in
	world.camera_rig._hold = true    # no sway
	_moved = 0
	_up = 0
	for snap: Dictionary in [twelve, eight]:
		Feed.apply_snapshot(snap)
		var n: int = (snap["people"] as Array).size()
		_check(await _until(func() -> bool: return world.characters.size() == n + 2 and _still(world)),
			"%s: %d people and two bots, each in their place (%d)" % [what, n, world.characters.size()])
		for screen: Array in SCREENS:
			vp.size = screen[1]
			Layout.force(screen[2], screen[3])
			for i in 8:
				await get_tree().process_frame
				world.camera_rig._place(0.0)
			_check(await _until(func() -> bool: return _still(world)), "%s: the viewer is in their place for %s" % [what, screen[0]])
			if snap == twelve and screen == SCREENS[0]:
				await _names_wait("%s, %d people, %s" % [what, n, screen[0]], world, hud)
			await _screen("%s, %d people, %s" % [what, n, screen[0]], world, hud)
			if _watch_s > 0.0:
				await _watch("%s, %d people, %s" % [what, n, screen[0]], world)
	_check(_moved > 0, "%s: some bubbles in a place beside or above their first one, with a tail (%d)" % [what, _moved])
	if PadelOffice.plays_in(world):
		_check(_up > 0, "%s: some of the bubbles under a mark moved up (%d)" % [what, _up])
	vp.queue_free()
	await _frames(3)


## Whether nobody in the club drops in or walks.
func _still(world: SportWorld) -> bool:
	for id: String in world.characters:
		if world.crowd._walking.has(id) or (world.characters[id] as OfficeCharacter).dropping():
			return false
	return true


func _height(c: OfficeCharacter) -> float:
	return float(c.def.get("height_m", 1.4))


## One of the crowd's lines for where this person is (a doze for a sleeper), as WorldCrowd says them.
func _line(world: SportWorld, c: OfficeCharacter) -> String:
	var some := world.crowd_lines("doze" if c.asleep else world.crowd.place_of(c.person_id))
	return String(some[_rng.randi_range(0, some.size() - 1)]) if not some.is_empty() else ""


## The bubbles on screen now: a speaker's id -> the bubble's box, where it shows (its first frame is see-through, and
## not in its place yet).
func _bubbles(world: SportWorld) -> Dictionary:
	var out := {}
	for it: Dictionary in world.float_text._items:
		var node: Control = it["node"]
		if it["kind"] == "say" and node.visible and float(it["t"]) > 0.0:
			out[it["id"]] = Rect2(world.float_text.get_global_rect().position + node.position, node.size)
	return out


## Takes every bubble down, and with them the chatter's count.
func _clear(world: SportWorld) -> void:
	for it: Dictionary in world.float_text._items:
		it["t"] = it["life"]
	world._chatter_until.clear()
	if not _played.is_empty():
		for i in 2:
			_step()
		return
	await _frames(2)


## From here on the test plays the club itself (on), or gives it back: the club's clock stands still where the test puts
## it (Feed.held, _moment), and the drills on the court or the pitch, the names and the bubbles move only when the test
## moves them a frame (_step), in the order the engine would. The watch camera waits meanwhile.
func _hold(world: SportWorld, on: bool) -> void:
	var crowd := world.crowd as LifeCrowd
	if on:
		_played.clear()
		var pitch: Node = (crowd as SoccerLifeCrowd).pitch if crowd is SoccerLifeCrowd else null
		for n: Node in [pitch, world.pills, world.float_text, crowd.practice if crowd != null else null]:
			if n != null and n.is_processing():
				_played.append(n)
		if crowd != null and crowd.watch != null:
			_idle = crowd.watch.idle_after
			crowd.watch.idle_after = INF
	else:
		Feed.held = NAN
		if crowd != null and crowd.watch != null:
			crowd.watch.idle_after = _idle
	for n in _played:
		n.set_process(not on)
	if not on:
		_played.clear()


## The club (as the test plays it) at `s` seconds into its clock from its demo time: the drills' players where the clock
## puts them, all at once, the names placed anew, and WARM_S of the club played up to that moment.
func _moment(world: SportWorld, s: float) -> void:
	_now = Feed.parse_time(String(Feed.snapshot.get("generated_at", ""))) + s - WARM_S
	Feed.held = _now
	for n in _played:
		if n is ClubMatch or n is PitchPractice:
			n.call("_process", 30.0)   # (they run there in one frame)
	world.pills._places = NamePlaces.new()
	for i in roundi(WARM_S / FRAME):
		_step()


## One frame of the club as the test plays it: its clock FRAME later, then everything that moves.
func _step() -> void:
	_now += FRAME
	Feed.held = _now
	for n in _played:
		n.call("_process", FRAME)


## What the bubble of `id` (one of `bubbles`) lies on: someone else's name, another bubble, a card of the HUD, or an
## edge of the screen; "" for nothing.
func _lies_on(id: String, bubbles: Dictionary, names: Dictionary, cards: Array[Rect2], screen: Rect2) -> String:
	var box: Rect2 = bubbles[id]
	for other: String in names:
		if other != id and box.intersects(names[other]):
			return "the name of %s" % other
	for other: String in bubbles:
		if other != id and box.intersects(bubbles[other]):
			return "the bubble of %s" % other
	for card in cards:
		if box.intersects(card):
			return "a card of the HUD"
	return "" if screen.encloses(box) else "an edge of the screen"


## What keeps the bubble of `c` saying `text` from each of its places (SportWorld.SPOTS), in words.
func _why(world: SportWorld, c: OfficeCharacter, text: String, names: Dictionary, cards: Array[Rect2],
		screen: Rect2) -> String:
	var out := PackedStringArray()
	var step := world.float_text.say_size(text) + Vector2(SportWorld.BUBBLE_GAP, SportWorld.BUBBLE_GAP)
	for s in SportWorld.SPOTS:
		var box := world.float_text.say_box(c, text, _height(c), s * step)
		var on := _lies_on(c.person_id, {c.person_id: box}, names, cards, screen)
		out.append("%s %s" % [s, on if not on.is_empty() else "its tail, or too close"])
	return "; ".join(out)


func _screen(what: String, world: SportWorld, hud: WorldHud) -> void:
	for i in hud.ticker.max_lines:   # the news of a busy evening (a line fades after 10 s)
		hud.ticker.add_line("now", ["Hana", "Gus", "Eli", "Fay"][i % 4], "60 min of training, Friday", "", Color.WHITE)
	await get_tree().create_timer(0.5).timeout   # they fade in
	var cards := world.hud_boxes()
	var screen := world.float_text.get_global_rect()
	if _verbose:
		print("%s: the cards are %s" % [what, cards])
	_cards(what, hud, cards)
	_hold(world, true)   # the club at the first round's moment, played frame by frame from here to the rounds' end
	_moment(world, FIRST_S)
	var names := world.pills.shown_rects()
	var seen: Array[String] = []   # the people in view: the others' lines never show
	for id: String in world.characters:
		var c: OfficeCharacter = world.characters[id]
		if world.in_view(c, _height(c)) and not _line(world, c).is_empty():
			seen.append(id)
	_check(seen.size() >= 2, "%s: people are in view (%d)" % [what, seen.size()])   # (padel's first view on a phone: these)
	# one line at a time
	var alone := 0
	for id in seen:
		var c: OfficeCharacter = world.characters[id]
		for i in ALONE:
			var text := _line(world, c)
			if world.free_spot(c, text, _height(c)) != null:
				alone += 1
			elif _verbose and i == 0:
				print("%s: no free place for %s: %s" % [what, id, _why(world, c, text, names, cards, screen)])
	# a full club: in each round everyone is asked, so as many lines show as may (CHATTER_AT_ONCE) or find a place; each
	# round at a moment of its own, measured in each of its first frames (who talks has their name first: from the next
	# frame on, others make way, and a drill's player runs on)
	var before := 0         # the lines that showed before, each over its speaker
	var covered := 0        # of these, the ones that lay on a name, a bubble, a card or an edge
	var now := 0
	var moved := 0          # of the ones now, those beside their speaker's name or over it, with a tail down to it
	var wrong := PackedStringArray()
	for r in ROUNDS:
		if r > 0:
			_moment(world, FIRST_S + ROUND_S * r)
			names = world.pills.shown_rects()
		var order := seen.duplicate()
		for i in range(order.size() - 1, 0, -1):
			var k := _rng.randi_range(0, i)
			var other: String = order[k]
			order[k] = order[i]
			order[i] = other
		var old := {}
		for id in order:
			var c: OfficeCharacter = world.characters[id]
			var text := _line(world, c)
			if old.size() < SportWorld.CHATTER_AT_ONCE:
				old[id] = world.float_text.say_box(c, text, _height(c))
			world.crowd._talk(c, text, LONG_S)
		await get_tree().process_frame   # (the new bubbles take their size)
		var lies := {}   # each bubble that lay on something: on what, the first time
		for f in LOOK_FRAMES:
			_step()
			var bubbles := _bubbles(world)
			var round_names := world.pills.shown_rects()
			for id: String in bubbles:
				var on := _lies_on(id, bubbles, round_names, cards, screen)
				if not on.is_empty() and not lies.has(id):
					lies[id] = "%s on %s (%.0f s, frame %d)" % [id, on, FIRST_S + ROUND_S * r, f + 1]
			if f == 1:   # the lines as they show two frames after
				now += bubbles.size()
				moved += world.float_text.tail_rects().size()
				_check(bubbles.size() <= SportWorld.CHATTER_AT_ONCE, "%s: at most %d lines at once (%d)"
					% [what, SportWorld.CHATTER_AT_ONCE, bubbles.size()])
		for line: String in lies.values():
			wrong.append(line)
		for id: String in old:
			covered += 0 if _lies_on(id, old, names, cards, screen).is_empty() else 1
		before += old.size()
		await _clear(world)
	_hold(world, false)
	print("%s: %d in view; one at a time %d of %d lines show; at once %d (%d moved) where %d showed before (%d of those on something)"
		% [what, seen.size(), alone, seen.size() * ALONE, now, moved, before, covered])
	_check(wrong.is_empty(), "%s: no line of the crowd's lies on a name, a bubble, a card or an edge (%d of %d do: %s)"
		% [what, wrong.size(), now, ", ".join(wrong.slice(0, 5))])
	_check(alone >= SHOW_ALONE * seen.size() * ALONE, "%s: enough lines show one at a time (%d of %d)"
		% [what, alone, seen.size() * ALONE])
	_check(now >= SHOW_AT_ONCE * before, "%s: enough lines show when a full club talks (%d of %d)" % [what, now, before])
	_moved += moved
	if hud.root.has_node("PadelOffice"):
		await _marks(what, world, hud.root.get_node("PadelOffice") as PadelOffice, seen)
	await _others(what, world, seen)
	await _news(what, world, hud, seen)


## The names wait while the world's start shows (WorldHud._names_wait: its big letters stand where the people are), and
## then come back where they are: the crowd's lines said meanwhile keep clear of them too (SportWorld.free_spot), or a
## name comes back under a bubble that is still up. The lines are measured as they are said, against the names as they
## wait: from the next frame on, who talks has the first choice of a name's place (NamePlaces: must), the others make
## way, and a bubble moves with its speaker's name (FloatText._say_at), so a few seconds later a bubble may lie on a
## name that came beside it, at the start as when a full club talks at any time (the rounds measure the first frames
## after, LOOK_FRAMES, before the names have moved far). The start is shown anew here, so that its few seconds do not
## depend on how fast this machine got here (the club's own start may be over, or end in the middle of the rounds); the
## rounds after it measure the club as it shows once the start has gone.
func _names_wait(what: String, world: SportWorld, hud: WorldHud) -> void:
	hud._show_start(String(Feed.office().get("name", "")), "")
	await _frames(2)
	var waiting := world.pills.shown_rects(true)
	_check(hud.starting() and not world.pills.is_visible_in_tree() and world.pills.shown_rects().is_empty() and waiting.size() >= 2,
		"%s: the names wait while the start shows (%d of them)" % [what, waiting.size()])
	for id: String in world.characters:
		var c: OfficeCharacter = world.characters[id]
		var text := _line(world, c)
		if world.in_view(c, _height(c)) and not text.is_empty():
			world.crowd._talk(c, text, LONG_S)
	var said := world.float_text.speakers()   # each bubble where it is said, in this frame
	var cards := world.hud_boxes()
	var screen := world.float_text.get_global_rect()
	var wrong := PackedStringArray()
	for id: String in said:
		var on := _lies_on(id, said, waiting, cards, screen)
		if not on.is_empty():
			wrong.append("%s on %s" % [id, on])
	_check(not said.is_empty() and wrong.is_empty(),
		"%s: the lines said while the names wait lie on none of them, nor on anything else (%d said, %s)"
		% [what, said.size(), ", ".join(wrong) if not wrong.is_empty() else "none on anything"])
	_check(await _until(func() -> bool: return not hud.starting() and world.pills.modulate.a == 1.0, 10.0),
		"%s: then the start goes and the names come back" % what)
	var bubbles := _bubbles(world)
	_check(bubbles.size() == said.size() and said.keys().all(func(id: String) -> bool: return bubbles.has(id)),
		"%s: and the lines said meanwhile are still up as they come back (%d of %d)" % [what, bubbles.size(), said.size()])
	await _clear(world)


## The HUD's cards (WorldHud.boxes): the ones on screen, each once as it stands, and none of those that do not show.
func _cards(what: String, hud: WorldHud, cards: Array[Rect2]) -> void:
	var parts := {"the club's card": hud._mark_name, "my activity": hud.activity_card, "the match": hud.match_card,
		"the menu": hud._menu_btn, "the shop, board and clap": hud._bottom_plate, "the view": hud._view_btn}
	for line: Control in hud.ticker.get_children():
		parts["the news line %d" % line.get_index()] = line
	for part: String in parts:
		var c: Control = parts[part]
		if c == null or not c.is_visible_in_tree():
			continue
		var box := c.get_global_rect()
		_check(cards.any(func(card: Rect2) -> bool: return card.encloses(box)), "%s: %s is one of the cards (%s)"
			% [what, part, box])


## The lines that are not the crowd's: each shows, whatever is on screen.
func _others(what: String, world: SportWorld, seen: Array[String]) -> void:
	var lost := PackedStringArray()
	var moved := 0
	var over := 0
	for id in seen:
		var c: OfficeCharacter = world.characters[id]
		var text := "Friday at 19:00, who is in?"
		var free: Variant = world.free_spot(c, text, _height(c))
		c.say(text, LONG_S)
		await _frames(2)
		var want := world.float_text.say_box(c, text, _height(c), free if free != null else Vector2.ZERO)
		var got: Rect2 = _bubbles(world).get(id, Rect2())
		if not got.has_area() or got.position.distance_to(want.position) > 8.0:   # (their name may be on its way to its place)
			lost.append("%s at %s, not %s" % [id, got, want])
		moved += 1 if free != null else 0
		over += 1 if free == null else 0
	_check(lost.is_empty(), "%s: everyone's line from the feed shows, in a free place (%d) or over them (%d): %s"
		% [what, moved, over, ", ".join(lost.slice(0, 3))])
	await _clear(world)


## Where a mark over a speaker's head points (PadelOffice: a challenge, the champion's tag): never into the words of their
## bubble, also when it moved up.
func _marks(what: String, world: SportWorld, po: PadelOffice, seen: Array[String]) -> void:
	for id in seen:
		var c: OfficeCharacter = world.characters[id]
		world.crowd._talk(c, _line(world, c), LONG_S)
	await get_tree().create_timer(0.4).timeout   # the bubbles pop in to their full size
	var bubbles := _bubbles(world)
	var up := 0   # the bubbles that moved up
	var into := PackedStringArray()
	for it: Dictionary in world.float_text._items:
		if it["kind"] != "say" or not bubbles.has(it["id"]):
			continue
		up += 1 if (it["shift"] as Vector2).y < 0.0 else 0
		po._lifts.erase(it["id"])   # no easing from where the mark was
		var at: Vector2 = po._mark_at(world.camera_rig.camera, it["id"], Vector3.ZERO)
		var box: Rect2 = bubbles[it["id"]]
		if at.y + po.get_global_rect().position.y > box.position.y:
			into.append("%s: the mark's point at %s, the bubble %s" % [it["id"], at, box])
	_check(into.is_empty(), "%s: a mark over a speaker's head stands over their bubble (%d bubbles, %d of them moved up): %s"
		% [what, bubbles.size(), up, ", ".join(into.slice(0, 3))])
	_up += up
	await _clear(world)


## No free place at all (a card over the whole screen): nobody's small talk shows, and the hello of who comes back and the
## goodbye of who goes do (WorldCrowd._turn), over their speaker.
func _news(what: String, world: SportWorld, hud: WorldHud, seen: Array[String]) -> void:
	var card := PanelContainer.new()
	card.set_anchors_preset(Control.PRESET_FULL_RECT)
	hud.root.add_child(card)
	await _frames(2)
	for id in seen:
		var c: OfficeCharacter = world.characters[id]
		world.crowd._talk(c, _line(world, c), LONG_S)
	await _frames(2)
	_check(_bubbles(world).is_empty(), "%s: with no free place nobody's small talk shows (%s)" % [what, _bubbles(world).keys()])
	await _clear(world)
	var lost := PackedStringArray()
	for i in seen.size():
		var c: OfficeCharacter = world.characters[seen[i]]
		var said: Array[String] = []
		c.said.connect(func(text: String, _s: float) -> void: said.append(text), CONNECT_ONE_SHOT)
		world.crowd._turn(seen[i], i % 2 == 0)
		await _frames(2)
		var got: Rect2 = _bubbles(world).get(seen[i], Rect2())
		if said.is_empty() or got.position.distance_to(world.float_text.say_box(c, said[0], _height(c)).position) > 2.0:
			lost.append("%s said %s at %s" % [seen[i], said, got])
		await _clear(world)
	_check(lost.is_empty(), "%s: with no free place a hello and a goodbye show over their speaker (%d of %d do not: %s)"
		% [what, lost.size(), seen.size(), ", ".join(lost.slice(0, 3))])
	card.free()


## The club talks on its own for TEST_WATCH_S seconds: how much of the bubbles' time on screen one lies on something.
func _watch(what: String, world: SportWorld) -> void:
	var fps := Engine.max_fps
	Engine.max_fps = 30
	world.crowd.set_process(true)
	var screen := world.float_text.get_global_rect()
	var lines := {}     # the bubbles seen: their nodes
	var shown := 0.0    # seconds of bubbles on screen
	var bad := {}       # what one lay on (a name, a bubble, a card, an edge) -> seconds
	var last := Time.get_ticks_msec()
	var end := last + int(_watch_s * 1000.0)
	while last < end:
		await get_tree().process_frame
		var secs := (Time.get_ticks_msec() - last) / 1000.0
		last = Time.get_ticks_msec()
		var bubbles := _bubbles(world)
		for it: Dictionary in world.float_text._items:
			lines[(it["node"] as Node).get_instance_id()] = true
		var names := world.pills.shown_rects()
		var cards := world.hud_boxes()
		for id: String in bubbles:
			shown += secs
			var on := _lies_on(id, bubbles, names, cards, screen).get_slice(" of ", 0)
			if not on.is_empty():
				bad[on] = float(bad.get(on, 0.0)) + secs
	print("%s, %d s of the club's own talk: %d lines, %.0f s on screen, on something for %.0f %% of it (%s)" % [what,
		_watch_s, lines.size(), shown, 100.0 * _sum(bad) / maxf(shown, 0.001), bad])
	world.crowd.set_process(false)
	Engine.max_fps = fps
	_check(await _until(_still.bind(world)), "%s: everyone is back in their place" % what)
	await _clear(world)


static func _sum(of: Dictionary) -> float:
	var out := 0.0
	for k: String in of:
		out += float(of[k])
	return out
