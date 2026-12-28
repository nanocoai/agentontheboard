extends Node
## The soccer club's life in the club itself (SoccerLifeCrowd, PitchPractice, LifePlan's soccer plan): with the feed's
## idle_trips on (its default), people walk to their scenes' places, at most six at a time; the pitch's drills take
## their people from the crowd once they stand at their places and move them with the character kit's moves: penalties
## at the east goal (the keeper on its line, a shot at the goal), passes in pairs, keep-ups (a kick for each touch: the
## kit has no keep-up) and sprints along the side line, each with its ball (none for a sprint, five at most); the
## viewer keeps their own place in sight and is in no drill on their own screen, and somebody new is greeted as in any
## club (the nearest who are free wave, the viewer waves back); by day nobody dozes; a line says what
## happens in the soccer club's words, a practice's with the person's sharpness; a card says it, and it helps no game
## (the soccer club has none, and nothing for coins); the watch camera shows a scene of the club's life and a key ends
## it. A live match takes the pitch and its players at once (the drills stop, nobody stays in one) and gives the pitch
## back; so does the watch (the card's Watch button). With idle_trips off the club is as before: everyone where
## presence puts them. Summit Stadium (soccer:summit, the same ground in a bigger bowl) lives too: the drills play on
## its pitch, and none of the life's places is in its gala seats.
## A scene (test_soccer_life.tscn): the app's autoloads. After an import:
##   Godot --headless --path client res://tests/test_soccer_life.tscn

const SummitSections := preload("res://app/soccer/summit/summit_sections.gd")
const SOCCER_DEMO := "res://demo/soccer.json"
const OFFICE_DEMO := "res://demo/feed.json"
const ME := "ana"
const DRILL_WORDS := ["keeps goal for", "takes penalties with", "passes the ball with", "does keep-ups", "sprints along"]

var _checks := 0
var _failed := 0
var _world: SoccerWorld
var _crowd: SoccerLifeCrowd
var _slot := -1


func _ready() -> void:
	get_tree().create_timer(600.0).timeout.connect(func() -> void:
		printerr("soccer_life: timed out")
		get_tree().quit(1))
	await _life()
	print("test_soccer_life: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)


## Waits until `cond` holds, up to `seconds`.
func _until(cond: Callable, seconds := 60.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


## A feed of the demo club with these flags, sent now: applying it keeps the server's clock where it is.
func _snap(features: Dictionary = {}) -> Dictionary:
	var s: Dictionary = Feed.snapshot.duplicate(true)
	s["generated_at"] = Time.get_datetime_string_from_unix_time(int(Feed.now())) + "Z"
	var f: Dictionary = s["office"].get("features", {})
	f.merge(features, true)
	s["office"]["features"] = f
	return s


## Sets the server's clock to `unix` (Feed.now).
func _clock(unix: float) -> void:
	Feed._server_unix += unix - Feed.now()


func _feed_live(m: Dictionary) -> void:
	var matches: Dictionary = (Feed.snapshot["matches"] as Dictionary).duplicate(true)
	if m.is_empty():
		matches["world"].erase("live")
	else:
		matches["world"]["live"] = m
	Feed.apply_update({"replace": {"matches": matches}})


## The world's people and bots, as the club has them (SportWorld.world_people).
static func _ids() -> Array:
	var out: Array = []
	for p: Dictionary in Feed.shown_people():
		out.append(String(p.get("id", "")))
	for b: Dictionary in WorldFeed.bot_people():
		out.append(String(b.get("id", "")))
	return out


## The drills of a slot's plan on the viewer's screen (as SoccerLifeCrowd._practise has them), by their ids.
static func _drills_of(pl: Dictionary) -> Array:
	var pitch: Dictionary = pl.get("pitch", {})
	var out: Array = []
	var pen: Dictionary = pitch.get("pen", {})
	if not pen.is_empty() and (pen["ids"] as Array).has(ME):
		pen = LifePlan.group_of("pen", (pen["ids"] as Array).filter(func(id: Variant) -> bool: return String(id) != ME),
			pl["people"]) if (pen["ids"] as Array).size() > 2 else {}
	if not pen.is_empty():
		out.append(String(pen["id"]))
	for kind: String in ["pairs", "keepups", "sprints"]:
		for g: Dictionary in pitch.get(kind, []):
			if not (g["ids"] as Array).has(ME):
				out.append(String(g["id"]))
	return out


## A slot from now on whose drills on the viewer's screen have the penalties and at least one more, the same for two
## slots running (the people come on and stay a while); -1: none.
func _drill_slot() -> int:
	var p := ClubLife.plan()
	var ids := _ids()
	var s := LifePlan.slot_at(Feed.now())
	for k in 3000:
		var a := _drills_of(p.plan(ids, s + k))
		if a.size() >= 2 and String(a[0]).begins_with("pen@") and a == _drills_of(p.plan(ids, s + k + 1)):
			return s + k
	return -1


## Everyone this screen's drills have is lent to them now (held for the life, in the practice).
func _drills_on() -> bool:
	var want: Array = _crowd._on_pitch.keys()
	if want.is_empty():
		return false
	var now: Array = _crowd.pitch.players_now()
	for id: Variant in want:
		if not now.has(String(id)) or not _crowd.held_by(String(id), "life"):
			return false
	return true


func _walkers() -> int:
	var n := 0
	for id: String in _world.characters:
		if (_world.characters[id] as OfficeCharacter).is_walking() and not _crowd.is_held(id):
			n += 1
	return n


## The drill of this kind on the pitch now ({} for none): PitchPractice's own record.
func _drill(kind: String) -> Dictionary:
	for key: String in _crowd.pitch._drills:
		var d: Dictionary = _crowd.pitch._drills[key]
		if String(d["g"]["kind"]) == kind:
			return d
	return {}


func _balls_shown() -> int:
	var n := 0
	for b: Node in _crowd.pitch.get_children():
		if b.name.begins_with("PracticeBall") and (b as Node3D).visible:
			n += 1
	return n


func _life() -> void:
	_check(Feed.load_file(SOCCER_DEMO) == OK, "the soccer demo feed loads")
	Feed.apply_snapshot(_snap())
	_check(ClubLife.lives() and ClubLife.plan().sport == "soccer", "the soccer club lives, on the soccer club's plan")
	_slot = _drill_slot()
	_check(_slot > 0, "the plan has penalties and another drill on the pitch soon")
	if _slot < 0:
		return
	_clock(_slot * 120.0 + 5.0)
	_world = WorldTheme.instantiate(Feed.office()) as SoccerWorld
	_check(_world != null, "the soccer club's world")
	if _world == null:
		return
	var ready := [false]
	_world.crowd_ready.connect(func() -> void: ready[0] = true)
	add_child(_world)
	_check(await _until(func() -> bool: return ready[0], 90.0), "the club loads with its people")
	if not ready[0]:
		return
	_crowd = _world.crowd as SoccerLifeCrowd
	_check(_crowd != null and _crowd.pitch != null, "the club's crowd lives (SoccerLifeCrowd), with the pitch's practice")
	if _crowd == null or _crowd.pitch == null:
		return
	_check(_crowd.place_of(ME) == "front", "the viewer stands in their own place (%s)" % _crowd.place_of(ME))
	await _drills()
	await _everyone()
	await _welcome()
	_sharpness()
	await _watch()
	await _match()
	await _watched()
	await _off()
	_world.queue_free()
	await get_tree().process_frame
	await _summit()
	_check(Feed.load_file(OFFICE_DEMO) == OK, "the office's demo feed loads")
	_check(not ClubLife.lives() and ClubLife.card_line(OfficeActions.me()).is_empty(), "the office has no life and no sharpness")


## Summit Stadium (soccer:summit): the soccer club's second layout, the same ground (its pitch, seats and paths) in a
## bigger bowl. The same life lives there: the drills take their people on the pitch, and none of the life's places
## (its own spots, the talks' and the trips') is in the gala seats round the club's own (SummitSections).
func _summit() -> void:
	_check(Feed.load_file(SOCCER_DEMO) == OK, "the soccer demo feed loads for the Summit")
	var s := _snap()
	s["office"]["layout"]["ref"] = "soccer:summit"
	Feed.apply_snapshot(s)
	_check(WorldTheme.layout_ref(Feed.office()) == "soccer:summit" and ClubLife.lives(), "the Summit is a soccer club: it lives")
	_slot = _drill_slot()
	_check(_slot > 0, "the plan has penalties and another drill on the pitch soon in the Summit")
	if _slot < 0:
		return
	_clock(_slot * 120.0 + 5.0)
	_world = WorldTheme.instantiate(Feed.office()) as SoccerWorld
	_check(_world != null, "the Summit's world")
	if _world == null:
		return
	var ready := [false]
	_world.crowd_ready.connect(func() -> void: ready[0] = true)
	add_child(_world)
	_check(await _until(func() -> bool: return ready[0], 120.0), "the Summit loads with its people")
	_crowd = _world.crowd as SoccerLifeCrowd
	_check(ready[0] and _world.summit != null and _crowd != null and _crowd.pitch != null,
		"the Summit's crowd lives (SoccerLifeCrowd), with the pitch's practice, in its bowl")
	if ready[0] and _world.summit != null and _crowd != null and _crowd.pitch != null:
		_check(await _until(_drills_on, 60.0), "the pitch's drills take their people in the Summit (%s)" % [_crowd._on_pitch.keys()])
		var on := true
		for id: Variant in _crowd.pitch.players_now():
			var c: OfficeCharacter = _world.characters.get(String(id))
			var p := _world.to_pitch(c.global_position) if c != null else Vector3.INF
			if absf(p.x) > 16.0 or absf(p.z) > 11.0:
				on = false
		_check(on, "everyone in a drill is on the Summit's pitch")
		var places: Array[Vector3] = []
		for g: String in _crowd._groups:
			for sp: Dictionary in _crowd._groups[g]:
				places.append(sp["position"] as Vector3)
		for at: String in SoccerLifeCrowd.TALKS_AT:
			for p: Vector3 in SoccerLifeCrowd.TALKS_AT[at]:
				places.append(p)
		for trip: String in SoccerLifeCrowd.TRIPS_AT:
			for t: Array in SoccerLifeCrowd.TRIPS_AT[trip]:
				places.append(t[0] as Vector3)
		var inside: Array = []
		for p: Vector3 in places:
			for tier: Array in SummitSections.TIERS:
				var l := SummitSections.frame(tier).affine_inverse() * Vector3(p.x, float((tier[0] as Vector3).y), p.z)
				if absf(l.x) <= float(tier[2]) / 2.0 + 0.3 and l.z <= SummitSections.DEPTH / 2.0 + 0.3 \
						and l.z >= -float(tier[3]) * SummitSections.DEPTH - 0.3:
					inside.append(p)
		_check(places.size() >= 20 and inside.is_empty(),
			"none of the life's %d places is in the Summit's gala seats (%s)" % [places.size(), inside])
	_world.queue_free()
	await get_tree().process_frame


## The drills take their people and play: the kit's moves, each drill's ball, on the pitch.
func _drills() -> void:
	var most := 0
	var t_end := Time.get_ticks_msec() + 60000
	while Time.get_ticks_msec() < t_end and not _drills_on():
		most = maxi(most, _walkers())
		await get_tree().process_frame
	var want: Array = _crowd._on_pitch.keys()
	_check(_drills_on(), "the pitch's drills take their people: the crowd lends them (%s)" % [want])
	_check(most <= LifeCrowd.WALK_MOST, "at most %d walk at once (%d)" % [LifeCrowd.WALK_MOST, most])
	_check(not want.has(ME) and not _crowd.pitch.players_now().has(ME), "the viewer is in no drill on their own screen")
	var pen := _drill("pen")
	_check(not pen.is_empty(), "the penalties are on")
	if pen.is_empty():
		return
	var keeper := String(pen["g"]["ids"][0])
	var places := _crowd.pitch.places
	var shown := true
	var on := true
	for id: Variant in want:
		var c: OfficeCharacter = _world.characters.get(String(id))
		if c == null or not c.visible:
			shown = false
			continue
		var p := _world.to_pitch(c.global_position)
		if absf(p.x) > 16.0 or absf(p.z) > 11.0:
			on = false
	_check(shown, "the club's own robots play the drills: nobody is hidden")
	_check(on, "everyone in a drill is on the pitch")
	# five seconds and more of practice: what is seen
	var moves := {}
	var shot := false
	var keeper_on_line := true
	var pass_far := 0.0
	var pass_from := Vector3.INF
	var keepup_high := false
	var sprint_x := Vector2(INF, -INF)
	var most_balls := 0
	var goal_x := float(places["goal_x"])
	var pen_ball := pen["ball"] as Node3D
	t_end = Time.get_ticks_msec() + 9000
	while Time.get_ticks_msec() < t_end:
		await get_tree().process_frame
		most_balls = maxi(most_balls, _balls_shown())
		for id: Variant in _crowd.pitch.players_now():
			var c: OfficeCharacter = _world.characters.get(String(id))
			if c != null:
				moves[c.move] = true
		var kc: OfficeCharacter = _world.characters.get(keeper)
		if kc != null and absf(_world.to_pitch(kc.global_position).x - goal_x) > 1.4 and kc.move == "keeper":
			keeper_on_line = false
		if pen_ball != null and pen_ball.visible and (pen_ball.get_node("Ball") as Node3D).position.x > goal_x - 1.0:
			shot = true
		var pair := _drill("pass")
		if not pair.is_empty() and pair["ball"] != null:
			var at := ((pair["ball"] as Node3D).get_node("Ball") as Node3D).position
			if pass_from == Vector3.INF:
				pass_from = at
			pass_far = maxf(pass_far, at.distance_to(pass_from))
		var ku := _drill("keepup")
		if not ku.is_empty() and ku["ball"] != null:
			keepup_high = keepup_high or ((ku["ball"] as Node3D).get_node("Ball") as Node3D).position.y > 0.6
		var sp := _drill("sprint")
		if not sp.is_empty():
			var sc: OfficeCharacter = _world.characters.get(String(sp["g"]["ids"][0]))
			if sc != null:
				var x := _world.to_pitch(sc.global_position).x
				sprint_x = Vector2(minf(sprint_x.x, x), maxf(sprint_x.y, x))
	_check(moves.has("keeper") and moves.has("shoot"), "the penalties use the kit's moves: the keeper's stance and a shot (%s)"
		% [moves.keys()])
	_check(keeper_on_line, "the keeper keeps to the east goal's line")
	_check(shot, "a penalty is shot at the goal")
	var with_ball := 1 + (_crowd._plan["pitch"]["pairs"] as Array).size() + (_crowd._plan["pitch"]["keepups"] as Array).size()
	_check(most_balls >= 1 and most_balls <= mini(with_ball, PitchPractice.BALLS_MOST),
		"each drill with a ball has one (%d shown, %d at most)" % [most_balls, with_ball])
	if not _drill("pass").is_empty():
		_check(moves.has("pass") and pass_far > 3.0, "a pair passes the ball from one to the other (%.1f m)" % pass_far)
	if not _drill("keepup").is_empty():
		_check(moves.has("kick") and keepup_high, "keep-ups: a kick for each touch (the kit has no keep-up), the ball up in the air")
	if not _drill("sprint").is_empty():
		_check(sprint_x.y - sprint_x.x > 3.0 or moves.has("sprint"), "a sprint along the side line (%s)" % sprint_x)


## By day nobody dozes and everyone has a place; the line tells a drill in the soccer club's words.
func _everyone() -> void:
	var asleep: Array = []
	var odd: Array = []
	for id: String in _world.characters:
		var c: OfficeCharacter = _world.characters[id]
		if c.asleep:
			asleep.append(id)
		if not ["front", "held", "warmup", "clubhouse", "stands"].has(_crowd.place_of(id)):
			odd.append("%s: %s" % [id, _crowd.place_of(id)])
	_check(asleep.is_empty(), "by day nobody dozes (%s)" % [asleep])
	_check(odd.is_empty(), "everyone has a place (%s)" % [odd])
	var line := _crowd.line_now()
	_check(not line.is_empty() and not String(line.get("text", "{")).contains("{") and not String(line.get("who", "")).is_empty(),
		"a line says what happens: %s" % [line])
	var bad: Array = []
	var dotted := 0
	for id: Variant in _crowd.pitch.players_now():
		var l := _crowd._line_for(String(id))
		var text := String(l.get("text", ""))
		var dots := ClubLife.plan().dots(String(id), Feed.now())
		var said := false
		for w: String in DRILL_WORDS:
			said = said or text.begins_with(w)
		if not said or (dots > 0) != text.ends_with(" · " + ClubLife.dots_text(dots)):
			bad.append("%s: %s (%d dots)" % [id, text, dots])
		dotted += 1 if dots > 0 else 0
	_check(bad.is_empty(), "a drill's line is in the soccer club's words, with the person's sharpness once they have a dot (%s)"
		% [bad])
	var pen := _drill("pen")
	if not pen.is_empty():
		var ids: Array = pen["g"]["ids"]
		var kl := String(_crowd._line_for(String(ids[0])).get("text", ""))
		var sl := String(_crowd._line_for(String(ids[1])).get("text", ""))
		_check(kl.begins_with("keeps goal for") and sl.begins_with("takes penalties with %s in goal"
			% WorldWords.name_in(Words.name_of(String(ids[0])))), "the keeper keeps goal for who shoots (%s; %s)" % [kl, sl])


## Somebody new is greeted with the life on too (WorldCrowd.welcome, as the first steps show): the nearest who are free
## wave, and the viewer waves back. The check waits until nobody walks or waits to walk, and the viewer's own small
## moves (a wave among them) wait while it looks: so it sees the welcome's waves, and only them, also on a busy machine.
func _welcome() -> void:
	var me := _world.characters[ME] as OfficeCharacter
	# An idle wave can already be playing when the drills finish. Let it end before
	# recording who answers the welcome, and hold off the viewer's next idle action.
	var had_beat := _crowd._beat_in.has(ME)
	var beat_in: float = _crowd._beat_in.get(ME, 0.0)
	_crowd._beat_in[ME] = 60.0
	var quiet := await _until(func() -> bool:
		return me.act != "wave" and _crowd._walking.is_empty() and _crowd._queue.is_empty(), 30.0)
	# who the welcome picks, by its own rule: the three nearest who are free (not held, walking, asleep, dropping or away)
	var free: Array = []
	for id: String in _world.characters:
		var c := _world.characters[id] as OfficeCharacter
		if id != ME and not (_crowd.is_held(id) or _crowd._walking.has(id) or c.asleep or c.dropping()
				or WorldCrowd._is_gone(id)):
			free.append(id)
	var dist := func(id: String) -> float:
		return (_world.characters[id] as Node3D).global_position.distance_to(me.global_position)
	free.sort_custom(func(a: String, b: String) -> bool: return dist.call(a) < dist.call(b))
	var picks := free.slice(0, 3)
	var waved := {}   # id -> the order of their wave
	var look := func() -> void:
		for id: String in _world.characters:
			if (_world.characters[id] as OfficeCharacter).act == "wave" and not waved.has(id):
				waved[id] = waved.size()
	get_tree().process_frame.connect(look)
	_crowd.welcome(ME)
	await _until(func() -> bool: return waved.has(ME), 15.0)
	get_tree().process_frame.disconnect(look)
	if had_beat:
		_crowd._beat_in[ME] = beat_in
	else:
		_crowd._beat_in.erase(ME)
	var first := picks.all(func(id: String) -> bool: return waved.has(id) and int(waved[id]) < int(waved.get(ME, -1)))
	var drilled := waved.keys().any(func(id: String) -> bool: return _crowd.held_by(id, "life"))
	var who := ", ".join(picks.map(func(id: String) -> String: return "%s at the %s" % [id, _crowd.place_of(id)]))
	_check(quiet and picks.size() >= 2 and first and waved.has(ME) and not drilled,
		"somebody new is greeted with the life on: the nearest who are free wave (%s), then the viewer (waved: %s; %s)"
		% [who, waved.keys(), "nobody walks" if quiet else "people still walk"])


## Sharpness on a card; it helps no game in the soccer club.
func _sharpness() -> void:
	var line := ClubLife.card_line("ben")
	_check(line.begins_with("Sharpness ") and line.contains("today") and line.count("●") + line.count("○") == 5,
		"a person's card in the club says how sharp they are: %s" % line)
	_check(ClubLife.card_line("bot:nugget").is_empty(), "bots have no sharpness")
	var who := "ben"
	for id: String in ["ben", "chloe", "dev", "eli", "fay", "gus", "hana"]:
		if ClubLife.plan().dots(id, Feed.now()) > ClubLife.plan().dots(who, Feed.now()):
			who = id
	_check(ClubLife.ai_skill(0.8, who, 0, Feed.now()) == 0.8 and ClubLife.ai_skill(0.8, who, 20, Feed.now()) == 0.8,
		"sharpness helps no game in the soccer club, nor anything for coins (%s: %d dots)"
		% [who, ClubLife.plan().dots(who, Feed.now())])


## The watch camera: after a while without a touch it shows the club's scenes; a key ends it.
func _watch() -> void:
	var watch := _crowd.watch
	var rig := _world.camera_rig as WorldCamera
	_check(watch != null and rig != null, "the club has a watch camera")
	if watch == null or rig == null:
		return
	watch.idle_after = 1.0
	_check(await _until(func() -> bool: return not watch.showing.is_empty(), 10.0),
		"after a while without a touch the camera shows a scene of the club's life (%s)" % watch.showing)
	_check(not rig._want.is_empty(), "the camera glides there")
	var line := _crowd.line_now()
	_check(not line.is_empty() and String(line.get("who", "")) == _crowd.watched,
		"the line tells the scene it shows (%s: %s)" % [_crowd.watched, line])
	var key := InputEventKey.new()
	key.keycode = KEY_SHIFT
	key.pressed = true
	get_viewport().push_input(key)
	key = key.duplicate()
	key.pressed = false
	get_viewport().push_input(key)
	await get_tree().process_frame
	_check(watch.showing.is_empty() and rig._want.is_empty() and _crowd.watched.is_empty(), "a key ends it at once")
	watch.idle_after = LifeWatch.IDLE_AFTER


## A live match takes the pitch and its players at once, and gives the pitch back.
func _match() -> void:
	_clock(_slot * 120.0 + 5.0)   # the drills' slot again
	_check(await _until(_drills_on, 60.0), "the drills are on before the match")
	var m := SoccerWatch.stand_in_match({"size": 4, "seed": 7, "live": true, "at": 20.0})
	m["id"] = "m_life_live"
	_feed_live(m)
	await get_tree().process_frame
	await get_tree().process_frame
	_check(_crowd.pitch_taken() and _crowd.pitch.players_now().is_empty() and _crowd._on_pitch.is_empty(),
		"a live match takes the pitch at once: the drills stop (%s)" % [_crowd.pitch.players_now()])
	_check(_balls_shown() == 0, "no practice ball stays on the pitch")
	var live := _world.live_match
	_check(await _until(func() -> bool: return live.on, 60.0), "the match is on the pitch")
	var players: Array = live._claimed.keys()
	var held := true
	for id: Variant in players:
		if not _crowd.held_by(String(id), "match") or _crowd.held_by(String(id), "life"):
			held = false
	_check(not players.is_empty() and held, "the match has its players, none of them in a drill (%s)" % [players])
	_feed_live({})
	_check(await _until(func() -> bool: return not _crowd.pitch_taken(), 10.0), "the match leaves the pitch")
	_check(await _until(_drills_on, 90.0), "the drills come back on the free pitch")


## The card's Watch button on a played match: the watch takes the pitch as it opens (no drill, no practice ball,
## nobody held for the life) and gives it back when it closes.
func _watched() -> void:
	var w := SoccerWatch.open_over(self, _world, null, {"size": 3, "seed": 4})
	_check(w != null, "the watch opens over the club")
	if w == null:
		return
	var built := await _until(func() -> bool: return w.plan != null, 30.0)
	await get_tree().process_frame
	await get_tree().process_frame
	var held_life: Array = _world.characters.keys().filter(func(id: Variant) -> bool:
		return _crowd.held_by(String(id), "life"))
	_check(built and _crowd.pitch_taken() and _crowd.pitch.players_now().is_empty() and held_life.is_empty()
		and _balls_shown() == 0,
		"the watch takes the pitch as it opens: no drill, no practice ball (%s; held for the life: %s)"
		% [_crowd.pitch.players_now(), held_life])
	w.close()
	_check(await _until(func() -> bool: return not _crowd.pitch_taken(), 10.0), "the watch gives the pitch back")
	_check(await _until(_drills_on, 90.0), "and the drills come back")


## idle_trips off: the club as it was.
func _off() -> void:
	Feed.apply_snapshot(_snap({"idle_trips": false}))
	_check(await _until(func() -> bool: return _crowd.pitch.players_now().is_empty() and _balls_shown() == 0, 10.0),
		"idle_trips off: the pitch's practice lets its players go")
	var held_life: Array = []
	for id: String in _world.characters:
		if _crowd.held_by(id, "life"):
			held_life.append(id)
	_check(held_life.is_empty(), "idle_trips off: nobody is held for the life (%s)" % [held_life])
	var as_before := func() -> bool:
		for id: String in _world.characters:
			if id != ME and (_crowd.place_of(id) != _crowd._want(id) or (_world.characters[id] as OfficeCharacter).is_walking()):
				return false
		return true
	_check(await _until(as_before, 90.0), "idle_trips off: everyone where presence puts them (%s)"
		% [_world.characters.keys().map(func(id: String) -> String: return "%s %s" % [id, _crowd.place_of(id)])])
	_check(_crowd.place_of("bot:nugget") == "warmup" and _crowd.place_of("dev") == "clubhouse",
		"idle_trips off: the bots at the warm-up, who is around at the clubhouse (%s, %s)"
		% [_crowd.place_of("bot:nugget"), _crowd.place_of("dev")])
	_check(_crowd.line_now().is_empty(), "idle_trips off: no line of the club's life")
	_check(ClubLife.card_line("ben").is_empty(), "idle_trips off: no sharpness")
