class_name SportWorld
extends Office
## A sport world (docs/worlds.md): a club ground from a pack's layout ("Layouts for worlds" in spec/docs/packs.md), with
## the world's people in it. It is the office's loader and light without the office's life: the floors (scenes in the
## pack, with baked light for the day and the evening), the people (athletes: Athletes, each with their own look; their
## names and faces as in the office; no pets: a person's pet stays in the office), the camera (WorldCamera: an overview, a
## broadcast view and close views) and the clubhouse, where the shop and the board open (room_picked "shop" or "board",
## as the office's shop booth). Where people are and what they do is WorldCrowd's: in the stands, warming up on the
## side, or at the clubhouse. A match on the pitch is the match view's: it takes the players from the crowd
## (WorldCrowd.hold) and gives them back.
##
## A world's own scene (SoccerWorld, a padel club) extends this one and adds its extras in _build_world(). An office
## field that is not used here stays null (director, items, focus, dressing, ambient, party): the HUD and the panels
## already allow an office without them.
##   --world=soccer           the soccer club's demo (res://demo/soccer.json)
##   --view=<id>              start in this camera view (overview, broadcast, close_clubhouse, ...)

signal crowd_ready   ## WorldCrowd has everyone in place (after people_ready)

## The rooms of a world that a click opens: the shop and the board, at the clubhouse.
const WORLD_CLICKS := ["shop", "board"]
## The most lines of the world's own chatter (the crowd's talk) on screen at once (take_chatter).
const CHATTER_AT_ONCE := 6
## The places a line's bubble tries in turn (free_spot), as moves on screen from its place over the speaker's name pill,
## in bubbles (its own width and height, and BUBBLE_GAP): there, half a bubble left, half right, one bubble up, two up.
## A moved bubble has a tail down to its speaker's pill, or down beside it when it moved only sideways (FloatText.say,
## tip_for), so it still points at them; a sideways place whose tail would end on the next name is not taken.
const SPOTS: Array[Vector2] = [Vector2.ZERO, Vector2(-0.5, 0.0), Vector2(0.5, 0.0), Vector2(0.0, -1.0), Vector2(0.0, -2.0)]
## The room a bubble keeps from another person's name pill, and from another bubble (pixels)
const NAME_ROOM := 2.0
const BUBBLE_GAP := 6.0

var crowd: WorldCrowd
## The world's kind (soccer, padel, ...), from the layout ("world"), or from the feed's theme.
var world_kind := ""
var world_hud: WorldHud   ## the world's HUD, when it shows (it says so itself): bubbles keep clear of its cards
var _chatter_until: Dictionary = {}   ## a speaker's instance id -> when their line of chatter ends (ticks, ms)
var _shifts := {}   ## a speaker's instance id -> where take_line put the bubble of the line they say next


func _ready() -> void:
	_begin_opening()
	render_watch = RenderWatch.new()
	render_watch.name = "RenderWatch"
	add_child(render_watch)
	var ref := WorldTheme.layout_ref(Feed.office())
	world_kind = WorldTheme.kind_of(Feed.office())
	var t0 := Time.get_ticks_msec()
	# as the office loads (Office._ready): the layout's pack first, the floors on worker threads, the cast's packs while
	# they load, the primer and the warm-up of the render pipelines (decisions 20, 81 and 82)
	await Packs.wait_for(PackedStringArray([ref.split(":")[0]]))
	ref = WorldTheme.layout_ref(Feed.office())   # a downloaded pack is read now: its layout may not be this world's
	world_kind = WorldTheme.kind_of(Feed.office())
	_check_warm(ref)
	await _settle_shader_groups()
	var floor_paths := _resolve_layout(ref)
	for path in floor_paths:
		_request(path)
	Bench.milestone("floors_loading", {"count": floor_paths.size()})
	await Packs.wait_for(_cast_packs())
	var jobs := _viewer_first(_character_jobs(world_people()))
	await _floors_loaded(floor_paths)
	await _prime_renderer()
	if _warm_up:
		floors_root.visible = false
	_instance_floors(floor_paths)
	var evening := $Evening as EveningCycle
	evening.setup(layout, PackIndex.pack_dir(layout_pack), floors_root)
	evening.changed.connect(_night_changed)
	WorldSky.turn(evening)   # the sky's sun where the world's sun light comes from
	if camera_rig is WorldCamera:
		(camera_rig as WorldCamera).opens_in = _first_view()
	camera_rig.setup(layout, floors_root)
	var extras := _build_world()
	if _warm_up:
		if extras != null:
			extras.visible = false
		var roots: Array = [floors_root]
		if extras != null:
			roots.append(extras)
		await _pipelines_built(PipelineWarmer.start(roots), "floors")
		floors_root.visible = true
		if extras != null:
			extras.visible = true
	await _settle_shader_groups()
	await _before_shown()
	for n: Node in find_children("NearLeaves", "", true, false):   # the plants' two kinds of materials, also lit
		if n is NearLeaves:
			await (n as NearLeaves).warm(camera_rig.camera, evening, _evening_lamps())
	for job: Dictionary in jobs:
		_request(job["path"])
	Bench.milestone("characters_loading", {"count": jobs.size()})
	var t1 := Time.get_ticks_msec()
	var hud := CanvasLayer.new()
	hud.name = "Hud"
	add_child(hud)
	pills = NamePills.new()
	pills.name = "NamePills"
	pills.office = self
	pills.apart = true
	hud.add_child(pills)
	person_picked.connect(func(id: String) -> void:
		if not id.is_empty():
			pills.pressed = id)
	pills.pill_clicked.connect(func(id: String) -> void:
		var c: OfficeCharacter = characters.get(id)
		if c != null and not camera_rig.tv:
			_pick(c))
	float_text = FloatText.new()
	float_text.name = "FloatText"
	hud.add_child(float_text)
	float_text.pills = pills
	fx.overlay = float_text
	fx.people = characters
	if Bench.args.has("tv"):
		set_tv_mode(true)
	camera_rig.picked.connect(_on_picked)
	crowd = _new_crowd()
	crowd.name = "Crowd"
	add_child(crowd)
	crowd.setup(self)
	Feed.changed.connect(_on_feed_changed)
	Bench.mark_office_ready({"layout": ref, "world": world_kind, "people_expected": jobs.size(), "floors_ms": t1 - t0})
	on_screen.emit()
	_ground_there(jobs.size())
	for i in jobs.size():
		var job: Dictionary = jobs[i]
		await _await_loaded([job["path"]])
		if _warm_up:
			await _build_cast_pipelines(job)
		_spawn(job, i)
		_first_in()   # (the first of them is the viewer)
	Bench.trace("all %d people in after %d ms" % [characters.size(), Time.get_ticks_msec() - t0])
	Bench.mark_people_in(characters.size())
	if _warm_up:
		PipelineWarmer.mark_built(ref, _warm_key)
	AppQuit.release_cold(self)
	_cull(true)
	Bench.milestone("people_in", {"count": characters.size(), "first_start": _warm_up, "loads_at_once": AppQuit.most})
	_warm_up = false   # (Office._ready)
	Quality.watch(self)
	_built = true
	people_ready.emit()
	_warm_people()   # (it goes on over the next frames)
	sync_people()
	crowd_ready.emit()
	for then: Callable in _when_in.values():
		then.call_deferred()
	_when_in.clear()


## The world's own last step before its first frame shows (on the web the page's loading screen still covers its
## frames), after the floors and _build_world's extras are in: nothing here. SoccerWorld builds its evening's shaders.
func _before_shown() -> void:
	pass


## The lamps the evening turns on besides the cycle's own (EveningCycle.warm_lamps' `more`): none here. SoccerWorld's
## club lamps.
func _evening_lamps() -> Array:
	return []


## The web build's shaders for the people under the evening's lamps, built once they have landed (they drop in from
## above the view, where nothing of them is drawn), and not in the frame where the evening starts: one mesh at a time,
## for the people in view (EveningCycle.warm_meshes: on screen, a frame that builds all of theirs would be a hitch).
## Each person's mesh with its own materials: one mesh wears other materials on each person (their colours, their
## racket's finish), and where they stand decides which lamps reach them, which the shader is built for too.
## Every sport world does so (the soccer club, the padel club and the school); the office does not.
func _warm_people() -> void:
	if RenderingServer.get_current_rendering_method() != "gl_compatibility" or DisplayServer.get_name() == "headless":
		return   # (as warm_meshes: there it does nothing)
	while _people_dropping():
		await get_tree().process_frame
	var cam := get_viewport().get_camera_3d()
	var seen := {}
	var meshes: Array = []   # of the people in view (a shader is built only where it is drawn)
	for c: Variant in characters.values():
		if not is_instance_valid(c) or (cam != null and not cam.is_position_in_frustum((c as Node3D).global_position)):
			continue
		for mi: MeshInstance3D in (c as Node).find_children("*", "MeshInstance3D", true, false):
			if mi.mesh == null or not mi.is_visible_in_tree():
				continue
			var key: Array = [mi.mesh]   # the mesh with the materials it wears here
			for i in mi.mesh.get_surface_count():
				key.append(mi.get_active_material(i))
			if not seen.has(key):
				seen[key] = true
				meshes.append(mi)
	await ($Evening as EveningCycle).warm_meshes(meshes, _evening_lamps())


## Whether one of the people still drops in: _warm_people asks in each frame until they have landed, so this walks the
## keys (characters.values() and a function to ask with would both be new in each frame).
func _people_dropping() -> bool:
	for id: Variant in characters:
		var c: Variant = characters[id]
		if is_instance_valid(c) and (c as OfficeCharacter).dropping():
			return true
	return false


## Whether everyone is in place (crowd_ready has been sent): a match view waits for it.
func is_crowd_ready() -> bool:
	return _built and crowd != null


## A sport world's people are in once everyone is in place (is_crowd_ready): what waits for them (Office.when_in) goes
## on then, after crowd_ready.
func people_in() -> bool:
	return is_crowd_ready()


## The people to bring in, the viewer first: they see themselves come before the others. (Each has their seat already.)
static func _viewer_first(jobs: Array[Dictionary]) -> Array[Dictionary]:
	var me := OfficeActions.me()
	for i in jobs.size():
		if String((jobs[i]["person"] as Dictionary).get("id", "")) == me:
			jobs.push_front(jobs.pop_at(i))
			break
	return jobs


## The world's people: the feed's people shown in the office, then the world's bots (matches.world.bots: they make
## up the teams in its matches), each as a person of kind "bot", named "🤖 <name>" on its name pill. A person's name
## pill says what the HUD says (named).
func world_people() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for p: Dictionary in Feed.shown_people():
		out.append(named(p))
	out.append_array(WorldFeed.bot_people())
	return out


## The character to load for a person: everyone in a sport world is an athlete, a bot too (Athletes: the build from
## their id; their look goes on as the character is made), with no pet. Without the athletes pack, the office's
## character. `cast` stays the feed's, so a new character in the feed still changes theirs (sync_people).
func _job_for(p: Dictionary, stood_in: Dictionary) -> Dictionary:
	var def := Athletes.def_of(String(p.get("id", "")))
	if def.is_empty():
		return super(p, stood_in)
	var dir := PackIndex.pack_dir(Athletes.PACK)
	return {"person": p, "def": def, "dir": dir, "path": dir.path_join(String(def["model"])), "pack": Athletes.PACK,
		"cast": String((p.get("avatar", {}) as Dictionary).get("cast", "")), "pet": {}}


## No pets in a sport world: its people and bots are athletes, and a person's pet (their avatar's companion, a shop pet
## or a pet character) stays in the office. Nothing to load for one, and a new pet in the feed changes nothing here.
func _pet_job(_p: Dictionary) -> Dictionary:
	return {}


func _follow_pet(_id: String, _p: Dictionary) -> void:
	pass


## How far into the evening the sport world that `n` is in is (its EveningCycle: 0 by day, 1 in the evening); 0 out of
## a sport world (the office; the padel game's own lit arena).
static func night_of(n: Node) -> float:
	var p := n
	while p != null:
		if p is SportWorld:
			var ev := p.get_node_or_null("Evening") as EveningCycle
			return ev.m if ev != null else 0.0
		p = p.get_parent()
	return 0.0


## The evening comes or goes: the athletes in the world (the crowd, and the players of a match on its pitch or court)
## light for it (Athletes.light_for_night).
func _night_changed(m: float) -> void:
	for c: Node in get_tree().get_nodes_in_group(Athletes.GROUP):
		if is_ancestor_of(c):
			Athletes.light_for_night(c as OfficeCharacter, m)


## The crowd's lines for a place (warmup, clubhouse, stands) or a moment (laugh, doze, wake, leave): the athletes' own,
## in the world's sport (Athletes.lines). Never an office's line or a pet's.
func crowd_lines(place: String) -> Array:
	return Athletes.lines(world_kind, place)


## A feed person as the world names them: their character's name (on the name pill over them) is their name as the
## HUD's cards and the match views say it (Words.name_of: the first name), not their avatar's, so one name shows for
## one person everywhere in a world. The office keeps its avatars' names.
static func named(p: Dictionary) -> Dictionary:
	var q := p.duplicate()
	var av: Dictionary = (p["avatar"] as Dictionary).duplicate() if p.get("avatar") is Dictionary else {}
	av["name"] = Words.name_of(String(p.get("id", "")))
	q["avatar"] = av
	return q


## The world's own extras over its floors (a scoreboard's words, the pitch's anchor), built once the floors and the
## camera are in; the node they are under, or null. Their render pipelines are built with the floors'.
func _build_world() -> Node3D:
	return null


## The camera view the world opens in, when it is not the layout's own ("": it is).
func _first_view() -> String:
	return ""


## Who places the world's people and gives them their small beats (WorldCrowd); a world with a life of its own (the
## school's class) makes its own kind.
func _new_crowd() -> WorldCrowd:
	return WorldCrowd.new()


## Where the person who looks at this world stands themselves (WorldCrowd, "front"): free ground in sight of a camera
## view on every screen, with nothing before it, by the view's id; "default" (the overview) is for the views without one
## of their own. A phone may have other ones (Layout.phone): the crowd asks again as the layout changes. {}: a world that
## has none, and they are where their presence has them.
func front_places() -> Dictionary:
	return {}


## The world's HUD is made, its cards are in (WorldHud._ready): the world adds its own to them (the padel club's Watch
## button: WorldHud.add_match_action). The world itself may still be loading.
func dress_hud(_hud: WorldHud) -> void:
	pass


## The layout's rooms with this purpose (stands, bench, warmup, clubhouse, pitch, ...), in layout order.
func rooms_of(purpose: String) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for r: Dictionary in layout.get("rooms", []):
		if String(r.get("purpose", "")) == purpose:
			out.append(r)
	return out


## The layout's seats in a group (stands, bench_home, bench_away, warmup, clubhouse; spec/docs/packs.md), in layout
## order: [{id, position, facing, pose}]. A seat without a group is in the stands (a place to sit and watch).
func seats_in(group: String) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for st: Dictionary in layout.get("seats", []):
		if String(st.get("group", "stands")) != group:
			continue
		var p: Array = st.get("position", [0, 0, 0])
		out.append({"id": String(st.get("id", "")), "position": Vector3(p[0], p[1], p[2]),
			"facing": float(st.get("facing", 0.0)), "pose": String(st.get("pose", "stand"))})
	return out


## A person joins: as the office's _spawn, with the crowd in place of the office's director (the crowd puts them in
## the stands, on the side or at the clubhouse).
func _spawn(job: Dictionary, i: int) -> OfficeCharacter:
	var p: Dictionary = job["person"]
	var scene := _take(job["path"])
	if scene == null:
		push_error("world: cannot load %s" % job["path"])
		return null
	var c := OfficeCharacter.new()
	people_root.add_child(c)
	if not c.setup(p, job["def"], job["dir"], scene, Packs.downloaded(String(job["pack"]))):
		c.queue_free()
		return null
	var id := String(p["id"])
	var sid := String(job.get("seat", ""))
	var seat: Dictionary = seats.get(sid, {})
	if seat.is_empty():
		seat = crowd.spare_seat(id) if crowd != null else {}   # every seat is taken: a spot in the standing room
		sid = ""
	if seat.is_empty():
		seat = {"position": Vector3(-4.0 + (i % 8) * 1.6, 0.0, 2.0 + (i / 8) * 1.4), "facing": 0.0, "pose": "stand"}
	c.global_position = seat["position"]
	c.rotation.y = seat["facing"]
	c.set_meta("seat", seat)
	c.set_meta("seat_id", sid)
	c.set_meta("cast", String(job.get("cast", "")))
	characters[id] = c
	c.said.connect(func(text: String, secs: float) -> void:
		_say_seen(c, text, secs, float(c.def.get("height_m", 1.4))))
	pills.add(id)
	if crowd != null:
		crowd.add(id, i)
	return c


## A line said in the world shows only while its speaker is in view. The office keeps a bubble by the screen's edge
## whole on screen, so the lines of people out of view (in the broadcast view: the warm-up and the clubhouse) would
## stack up at the edge. A line of the world's own chatter shows in the place take_line found for its bubble; any other
## (from the feed, from a match) always shows: in a free place where there is one (free_spot), else over its speaker.
func _say_seen(who: Node3D, text: String, secs: float, height: float) -> void:
	var shift: Variant = _shifts.get(who.get_instance_id())
	_shifts.erase(who.get_instance_id())
	if not in_view(who, height):
		return
	if shift == null:
		shift = free_spot(who, text, height)
	float_text.say(who, text, secs, height, shift if shift != null else Vector2.ZERO)


## Whether the point `height` m over `who` is in the camera's view (with no camera yet: yes).
func in_view(who: Node3D, height: float) -> bool:
	var cam := camera_rig.camera if camera_rig != null else null
	return cam == null or cam.is_position_in_frustum(who.global_position + Vector3(0, height, 0))


## Whether a line of the world's own chatter (the crowd's talk, cheers and Zzz) may show now; if
## so, its place is taken for `secs`. It shows while its speaker is in view and fewer than CHATTER_AT_ONCE of these
## lines show, so a full club stays readable. Lines from the feed and the match are not chatter: they always show.
func take_chatter(who: Node3D, secs: float, height: float) -> bool:
	if not _may_chatter(who, height):
		return false
	_chatter_until[who.get_instance_id()] = Time.get_ticks_msec() + int(secs * 1000.0)
	return true


## take_chatter's question alone: no place is taken.
func _may_chatter(who: Node3D, height: float) -> bool:
	var now := Time.get_ticks_msec()
	for k: int in _chatter_until.keys():
		if int(_chatter_until[k]) <= now:
			_chatter_until.erase(k)
	return _chatter_until.size() < CHATTER_AT_ONCE and in_view(who, height)


## A line of the world's own chatter, before it is said (WorldCrowd): as take_chatter has it, and in the first free place
## for its bubble (SPOTS, free_spot); not said when no place is free. Over its speaker's own name, a bubble covers the
## names of the people next to them, another bubble, or part of itself under a card of the HUD; moved a little, most
## lines still show.
func take_line(who: Node3D, text: String, secs: float, height: float) -> bool:
	if not _may_chatter(who, height):   # before the look for a place, which asks for every box on the screen
		return false
	var shift: Variant = free_spot(who, text, height)
	if shift == null or not take_chatter(who, secs, height):
		return false
	_shifts[who.get_instance_id()] = shift
	return true


## The HUD's cards and buttons on screen now, as global boxes: the HUD draws over the bubbles, so they keep clear of them.
func hud_boxes() -> Array[Rect2]:
	var none: Array[Rect2] = []
	return world_hud.boxes() if is_instance_valid(world_hud) else none


## The name pills of these people where they show now (global boxes): names that something big keeps clear of
## (GoalWord.names).
func name_boxes(ids: PackedStringArray) -> Array[Rect2]:
	var out: Array[Rect2] = []
	var shown := pills.shown_rects() if pills != null else {}
	for id in ids:
		if shown.has(id):
			out.append(shown[id])
	return out


## Where the bubble of `who` saying `text` may go (FloatText.say's shift, in pixels), or null when no place is free:
## the first of SPOTS where the bubble is whole on screen, clear of the HUD's cards and buttons (hud_boxes) and of the
## other bubbles and their tails, and touches no one else's name pill; and where its tail, when it is moved, runs under
## no other bubble and no card (a tail passes under a name: the name stays whole), and, when it moved only sideways (its
## tail ends beside its speaker's name, where the next name may be), does not end on another name.
## The names that wait while the world's start shows count too: they come back where they are, under a bubble said now.
## So does the way a name goes in a moment as its person runs (NamePlaces.SOON_S): a bubble said there would send the
## name aside, or leave only its dot.
func free_spot(who: Node3D, text: String, height: float) -> Variant:
	if float_text == null or pills == null:
		return Vector2.ZERO
	var id := String(who.get("person_id")) if "person_id" in who else ""
	var step := float_text.say_size(text) + Vector2(BUBBLE_GAP, BUBBLE_GAP)
	var boxes: Array[Rect2] = []
	var tails: Array[Rect2] = []
	var tips: Array[Vector2] = []
	for s: Vector2 in SPOTS:
		var box := float_text.say_box(who, text, height, s * step)
		var tip := float_text.say_tip(who, height, box) if s != Vector2.ZERO else Vector2.INF
		boxes.append(box)
		tails.append(FloatText.tail_box(box, tip) if s != Vector2.ZERO else Rect2())
		tips.append(tip if s.y == 0.0 else Vector2.INF)   # moved only sideways: the tail ends beside the name
	var screen := float_text.get_global_rect().grow(-2.0)
	var others := float_text.say_rects(id)
	others.append_array(float_text.tail_rects(id))
	var names := pills.shown_rects(true, NamePlaces.SOON_S)   # names that wait too, and where they run to
	var i := first_free(boxes, tails, screen, names, id, others, hud_boxes(), tips)
	return SPOTS[i] * step if i >= 0 else null


## The first of `boxes` (a bubble's places on screen, in the order it tries them; `tails`: each one's tail, or an empty
## box) that is whole on `screen`, touches none of the `names` (id -> box) but `own` (NAME_ROOM round each), none of
## the `bubbles` (the other bubbles and their tails: BUBBLE_GAP round each) and none of the HUD's `cards`, whose tail
## touches none of the bubbles and cards, and whose tail's end (`tips`: each one's, or Vector2.INF for one not to
## check) is on none of the names but `own` (NAME_ROOM round each), so it points at its speaker; -1 when none is.
static func first_free(boxes: Array[Rect2], tails: Array[Rect2], screen: Rect2, names: Dictionary, own: String,
		bubbles: Array[Rect2], cards: Array[Rect2], tips: Array[Vector2] = []) -> int:
	for i in boxes.size():
		var box := boxes[i]
		var tail := tails[i] if i < tails.size() else Rect2()
		var tip := tips[i] if i < tips.size() else Vector2.INF
		if box.has_area() and screen.encloses(box) and not _touches(box.grow(NAME_ROOM), names, own) \
				and not _touches(box.grow(BUBBLE_GAP), bubbles) and not _touches(box, cards) \
				and not (tail.has_area() and (_touches(tail, bubbles) or _touches(tail, cards))) \
				and not (tip.is_finite() and _touches(Rect2(tip, Vector2.ZERO).grow(NAME_ROOM), names, own)):
			return i
	return -1


## Whether `box` meets one of `others` (boxes, or id -> box but `own`'s).
static func _touches(box: Rect2, others: Variant, own := "") -> bool:
	if others is Dictionary:
		for id: String in others:
			if id != own and box.intersects((others as Dictionary)[id]):
				return true
		return false
	for o: Rect2 in others:
		if box.intersects(o):
			return true
	return false


## As the office's sync_people: people who left go, people who joined drop in, a new character changes. Seats here
## are the crowd's, so a seat in the feed is not followed.
func sync_people() -> void:
	if crowd == null or not _built:
		return
	var want := {}
	for p in world_people():
		want[String(p["id"])] = p
	for id: String in characters.keys():
		var c: OfficeCharacter = characters[id]
		if not want.has(id):
			_remove_person(id, true)
		elif String(want[id].get("avatar", {}).get("cast", "")) != String(c.get_meta("cast", "")):
			_remove_person(id, false)
	var taken := {}
	for id: String in characters:
		var sid := String((characters[id] as OfficeCharacter).get_meta("seat_id", ""))
		if not sid.is_empty():
			taken[sid] = id
	for id: String in _joining:
		var sid := String(_joining[id].get("seat", ""))
		if not sid.is_empty():
			taken[sid] = id
	var new_people: Array[Dictionary] = []
	for id: String in want:
		if not characters.has(id) and not _joining.has(id):
			new_people.append(want[id])
	for job in _character_jobs(new_people, taken):
		_join(job)
	var renamed := false
	for id: String in characters:
		_follow_pet(id, want[id])
		var c: OfficeCharacter = characters[id]
		var shown := String((want[id].get("avatar", {}) as Dictionary).get("name", c.display_name))
		if shown != c.display_name:   # a new name in the feed: the pill says it too
			c.display_name = shown
			renamed = true
	if renamed:
		pills.refresh()
	crowd.refresh()


func _remove_person(id: String, wave: bool) -> void:
	var c: OfficeCharacter = characters.get(id)
	characters.erase(id)
	_joining.erase(id)
	pills.remove(id)
	if crowd != null:
		crowd.remove(id)
	_remove_pet(id, 0.9 if wave else -1.0)
	_pets_missing.erase(id)
	if c == null:
		return
	Bench.milestone("person_left", {"person": id})
	c.process_mode = Node.PROCESS_MODE_INHERIT   # a match that has them keeps them still: they go as anyone does
	if not wave:
		c.queue_free()
		return
	c.do_act("wave", 1.0)
	var tw := c.create_tween()
	tw.tween_interval(0.9)
	tw.tween_property(c, "scale", Vector3(0.01, 0.01, 0.01), 0.35).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_IN)
	tw.tween_callback(c.queue_free)


func _on_feed_changed(sections: PackedStringArray) -> void:
	if crowd == null:
		return
	if "people" in sections or "presence" in sections or "office" in sections or "shop" in sections \
			or "matches" in sections:
		sync_people()   # it ends with crowd.refresh(): presence changes move people between places


## A click or tap: the person nearest to it is followed (as in the office); else the clubhouse's shop or board.
func _on_picked(at: Vector2) -> void:
	var cam := camera_rig.camera
	var best: OfficeCharacter = null
	var bd := 48.0
	for id: String in characters:
		var c: OfficeCharacter = characters[id]
		if not c.visible:
			continue
		var mid := c.global_position + Vector3(0, 0.8, 0)
		if cam.is_position_behind(mid):
			continue
		var d := cam.unproject_position(mid).distance_to(at)
		if d < bd:
			bd = d
			best = c
	if best == null:
		var r := room_at(at)
		if not r.is_empty():
			room_picked.emit(String(r["id"]))
			return
	_pick(best)


## A press on somebody, or on their name (null: on nobody): the camera follows them, and their card opens. A bot has no
## card: the camera follows it, and an open card closes.
func _pick(who: OfficeCharacter) -> void:
	camera_rig.follow(who)
	person_picked.emit(who.person_id if who != null and not who.person_id.begins_with("bot:") else "")


## The room a click opens under a screen point (clickable: at the clubhouse, the shop or the board), nearest first;
## {} when none.
func room_at(at: Vector2) -> Dictionary:
	var cam := camera_rig.camera
	var from := cam.project_ray_origin(at)
	var dir := cam.project_ray_normal(at)
	var best := {}
	var bd := INF
	for r: Dictionary in layout.get("rooms", []):
		if not clickable(r):
			continue
		var b: Array = r.get("bounds", [])
		if b.size() != 2:
			continue
		var lo := Vector3(b[0][0], b[0][1], b[0][2])
		var hi := Vector3(b[1][0], b[1][1], b[1][2])
		var hit: Variant = AABB(lo, hi - lo).abs().intersects_ray(from, dir)
		if hit == null:
			continue
		var d := from.distance_to(hit as Vector3)
		if d < bd:
			bd = d
			best = r
	return best


## Whether a click on this room opens something: the shop and the board (a purpose or id in WORLD_CLICKS). A world
## with more to click (the padel club's courts) says so here, and what they open in click_of.
func clickable(r: Dictionary) -> bool:
	return String(r.get("purpose", "")) in WORLD_CLICKS or String(r.get("id", "")) in WORLD_CLICKS


## What a click on a world room opens: "shop" or "board" (a room's purpose, else its id); "" for none.
func click_of(room_id: String) -> String:
	var r := room_by_id(room_id)
	var p := String(r.get("purpose", ""))
	if p in WORLD_CLICKS:
		return p
	return room_id if room_id in WORLD_CLICKS else ""
