class_name Office
extends Node3D
## Builds the office from the feed: the layout's floors (from a pack), one character per shown person at their
## seat, the camera and the light. Then lets the people act out their presence and the feed's events.

const Skyline := preload("res://app/office/skyline.gd")
const PackIndex := preload("res://app/office/pack_index.gd")
## The pack the app holds whose characters stand in for people whose own character is not here.
const STAND_IN_PACK := "default"

@onready var world_env: WorldEnvironment = $WorldEnvironment
@onready var sun: DirectionalLight3D = $Sun
@onready var camera_rig: CameraRig = $CameraRig
@onready var floors_root: Node3D = $Floors
@onready var people_root: Node3D = $People
@onready var fx: OfficeFx = $Fx

var layout: Dictionary = {}
var layout_pack := ""
var characters: Dictionary = {}     ## person id -> OfficeCharacter
var pets: Dictionary = {}           ## person id -> OfficePet (their avatar.companion)
const ITEM_PET := "item:"           ## a pet that is a shop item's own model: "item:<pack>:<item>"
var seats: Dictionary = {}          ## seat id -> {position: Vector3, facing: float, pose: String}
var director: OfficeDirector
var pills: NamePills
var float_text: FloatText
var dressing: OfficeDressing
var items: OfficeItems              ## what people bought, in the office
var party: OfficeParty              ## the fever's lights, neon and glow
var _skyline: Skyline
var ambient: OfficeAmbient          ## the room breathes: the clock, the cat, curtains, screens, string lights
var party_text: PartyText           ## the combo counter and "FEVER!"
var focus: FocusRooms               ## the focus rooms: renters, doors, plates
var render_watch: RenderWatch
## Walking routes from the layout's navigation data (straight lines when it has none).
var nav := OfficeNav.new()
## The layout's floors this office shows (all of them unless the feed's office.layout.floors names some).
var floors_shown := PackedStringArray()
## The feed comes from an office server and changes while the office is open (people join and leave, events
## arrive as they happen); a local feed file does not, and its events replay as a demo.
var live := false
var _built := false
var _when_in: Dictionary = {}         ## what waits for the people (when_in): a name -> the call its last ask gave
var _primer: Array[RID] = []   ## Temporary lights and probes. Leaving mid-load must release them too.
var _warm_up := false   ## this start builds render pipelines before what needs them appears (PipelineWarmer.needed)
var _one_by_one := false   ## this scene's loads come one at a time, as a first start's do (AppQuit.hold_cold)
var _spread := false    ## to measure: its loads go past the gate, on all threads (--spread-loads=on, Bench)
var _warm_key := ""     ## the warm note's key as this scene started (PipelineWarmer.cache_key, with its feed's packs)
## The feed's layout was one of a world only its own theme opens (the school): the office draws the studio, all of it
var _own_layout := false
## This world is still coming in: from its start until there is something to look at (opened). Who waits for that asks
## here: the card that says it in the apps (OpeningCard), and the HUD's start, help line, first steps and hello button.
var opening := false
var opening_done := 0.0   ## how much of that is done (0 to 1), and
var opening_next := 0.0   ## how much will be with the step it is at: FLOORS_IN, GROUND_IN, then everything
const FLOORS_IN := 0.5         ## of the opening: the floors' models are loaded,
const GROUND_IN := 0.85        ## and the ground is there to see (on a first start its pipelines are built before that)
const FIRST_PERSON_S := 10.0   ## how long after the ground an opening waits for the first of the people
const SAID_S := 1.0            ## how long at most the ground waits for `opening_said`
## Who says on the screen that this world comes in (OpeningCard): true once it can be read. The ground waits for it: its
## first picture can take seconds in one piece (OpenGL builds its programs in it), and nothing new is drawn meanwhile.
var opening_said := Callable()


func _ready() -> void:
	_begin_opening()
	render_watch = RenderWatch.new()
	render_watch.name = "RenderWatch"
	add_child(render_watch)
	var office: Dictionary = Feed.office()
	var ref := String(office.get("layout", {}).get("ref", "default:studio"))
	var t0 := Time.get_ticks_msec()
	# Load on a worker thread, one scene after the other, the floors first and then the characters: more at once can
	# freeze the engine (AppQuit.request_load). In a cold start (no start of this scene has built its pipelines, so its
	# shaders compile as it loads) each also has a frame before the next.
	# Packs the feed lists may still be on their way (PackStore): the layout's first, then, while the floors load,
	# the cast's.
	await Packs.wait_for(PackedStringArray([ref.split(":")[0]]))
	var own := WorldTheme.office_layout(office, ref)   # the studio for a world only its own theme opens (the school)
	_own_layout = own != ref and own == "default:studio"   # only a fallback ignores the server's selected floors
	ref = own
	_check_warm(ref)
	await _settle_shader_groups()   # the empty office: TAA and SSR
	var floor_paths := _resolve_layout(ref)
	for path in floor_paths:
		_request(path)
	Bench.milestone("floors_loading", {"count": floor_paths.size()})
	await Packs.wait_for(_cast_packs())
	var jobs := _character_jobs()
	await _floors_loaded(floor_paths)
	# The primer (lightmaps, reflection probes, lamp shadows), on every start: from here on the renderer knows every
	# kind of drawing the office uses, so the pipelines built next (Godot's own as the floors come in, and the warm-up's)
	# are the ones it draws with. So a start with the caches warm asks for the pipelines the first start built: without
	# the primer it first asked for the floors' pipelines without lightmaps, which no start had built (decision 82).
	# Not before the floors load: their meshes build pipelines for their baked materials as they load, and the office
	# never draws with those.
	await _prime_renderer()
	# The render pipelines are built before what needs them appears, on a start with nothing cached (decision 81;
	# _check_warm).
	if _warm_up:
		# The floors and what the office adds to them come in hidden, with the materials they are drawn with; their
		# pipelines are built on worker threads while the frames go on; then they appear together.
		floors_root.visible = false
	_instance_floors(floor_paths)
	if ref == "default:skyline":
		_skyline = Skyline.new()
		add_child(_skyline)
		_skyline.prepare(self)
	var evening := $Evening as EveningCycle
	evening.setup(layout, PackIndex.pack_dir(layout_pack), floors_root)
	dressing = OfficeDressing.new()
	dressing.name = "Dressing"
	add_child(dressing)
	dressing.build(layout, _feed_for_floors(), floors_shown)
	evening.changed.connect(dressing.set_evening)
	dressing.set_evening(evening.m)
	if _skyline:
		_skyline.start(evening, dressing)
	ambient = OfficeAmbient.new()
	add_child(ambient)
	ambient.setup(floors_root, evening)
	camera_rig.setup(layout, floors_root)
	if _warm_up:
		dressing.visible = false
		await _pipelines_built(PipelineWarmer.start([floors_root, dressing]), "floors")
		floors_root.visible = true
		dressing.visible = true
	await _settle_shader_groups()   # the floors in view: lightmaps
	for job: Dictionary in jobs:
		_request(job["path"])
		if not (job.get("pet", {}) as Dictionary).is_empty():
			_request(job["pet"]["path"], true)
	Bench.milestone("characters_loading", {"count": jobs.size()})
	var t1 := Time.get_ticks_msec()
	var hud := CanvasLayer.new()
	hud.name = "Hud"
	add_child(hud)
	pills = NamePills.new()
	pills.name = "NamePills"
	pills.office = self
	hud.add_child(pills)
	pills.pill_clicked.connect(func(id: String) -> void:
		var c: OfficeCharacter = characters.get(id)
		if c != null and not camera_rig.tv:
			camera_rig.follow(c)
			person_picked.emit(id))
	float_text = FloatText.new()
	float_text.name = "FloatText"
	hud.add_child(float_text)
	party_text = PartyText.new()
	hud.add_child(party_text)
	party = OfficeParty.new()
	add_child(party)
	party.setup(self)
	float_text.pills = pills
	fx.overlay = float_text
	fx.people = characters   # thrown coins fly into people
	if Bench.args.has("tv"):
		set_tv_mode(true)
	camera_rig.picked.connect(_on_picked)
	director = OfficeDirector.new()
	director.name = "Director"
	add_child(director)
	director.start(self)
	items = OfficeItems.new()
	add_child(items)
	items.setup(self)
	items.unlocked.connect(director.unlocked)
	focus = FocusRooms.new()
	add_child(focus)
	focus.setup(self, director)
	director.focus = focus
	Feed.changed.connect(_on_feed_changed)
	# The office is on screen now; people drop in as their characters finish loading (in roster order).
	Bench.mark_office_ready({"layout": ref, "people_expected": jobs.size(), "floors_ms": t1 - t0})
	on_screen.emit()
	_ground_there(jobs.size())
	for i in jobs.size():
		var job: Dictionary = jobs[i]
		await _await_loaded([job["path"]])
		if _warm_up:
			await _build_cast_pipelines(job)
		_spawn(job, i)
		_first_in()
	Bench.trace("all %d people in after %d ms" % [characters.size(), Time.get_ticks_msec() - t0])
	Bench.mark_people_in(characters.size())
	# A cold start: the pets' models come after everyone's. What follows makes models on the main thread
	# (the items people own, a padel game that waits), which must not meet a load (decision 98); and the warm note is
	# only true once the pets' shaders are built too.
	if _one_by_one:
		await AppQuit.wait_queue(get_tree())
	if _warm_up:
		PipelineWarmer.mark_built(ref, _warm_key)
	AppQuit.release_cold(self)
	_cull(true)
	Bench.milestone("people_in", {"count": characters.size(), "first_start": _warm_up, "loads_at_once": AppQuit.most})
	# A pet that comes later builds nothing first, as at any other start: nothing would hold that build back while a load
	# runs, and the two could fill a pool of two threads (decision 98).
	_warm_up = false
	Quality.watch(self)
	_built = true
	people_ready.emit()
	sync_people()   # people who changed while the first ones loaded
	items.sync()
	for then: Callable in _when_in.values():   # what waited for the people (when_in)
		then.call_deferred()
	_when_in.clear()


# --- how it comes in -------------------------------------------------------------------------------------------------

func _begin_opening() -> void:
	opening = true
	opening_next = FLOORS_IN


## Waits for the floors' models, and counts them for the opening; then for who says that the world comes in.
func _floors_loaded(paths: PackedStringArray) -> void:
	for i in paths.size():
		await _await_loaded([paths[i]])
		opening_done = FLOORS_IN * float(i + 1) / paths.size()
	opening_done = FLOORS_IN
	opening_next = GROUND_IN
	var by := Time.get_ticks_msec() + int(SAID_S * 1000.0)
	while opening_said.is_valid() and not opening_said.call() and Time.get_ticks_msec() < by:
		await get_tree().process_frame


## The ground is drawn. The opening ends with the first person, who is in within seconds (_first_in): with nobody to come,
## at once, and at the latest after FIRST_PERSON_S, by the clock (a timer counts less than that while frames are slow).
func _ground_there(people: int) -> void:
	opening_done = GROUND_IN
	opening_next = 1.0
	var by := Time.get_ticks_msec() + int(FIRST_PERSON_S * 1000.0)
	while opening and people > 0 and Time.get_ticks_msec() < by:
		await get_tree().process_frame
	_end_opening()


## One of the people is in (or could not be loaded). The opening ends with the first of them, once they are drawn: that
## picture can take seconds too, and what comes when the opening ends (the start, the hello) is not in it yet.
func _first_in() -> void:
	if not opening:
		return
	if DisplayServer.get_name() != "headless":
		await RenderingServer.frame_post_draw
	elif opening_said.is_valid():
		await get_tree().process_frame   # nothing is drawn there, but somebody says that the world comes in (a test)
	_end_opening()


func _end_opening() -> void:
	if opening:
		opening = false
		opening_done = 1.0
		opened.emit()


signal people_ready
signal on_screen                         ## the office is drawn and its director runs (people still dropping in)
signal opened                            ## the ground is drawn, and the first of the people: `opening` is over
signal told(who: String, text: String)   ## a line for the ticker that is no feed event (a meeting starts)


## Whether the office's people are in (people_ready has been sent). A sport world's are once its crowd is in place too
## (SportWorld).
func people_in() -> bool:
	return _built


## For what must wait for the people (people_in): false when they are in (it goes on now); else true, and `then` is
## called once they are (deferred, after people_ready; in a sport world after crowd_ready). Asked again under the same
## name while it waits, the last ask's call replaces the one before: one call. The padel game waits so (main.gd's
## open_padel), in the office as in a club: its arena and players are made on the main thread, which can freeze a first
## start while the loads fill the worker threads (decisions 98 and 100).
func when_in(what: StringName, then: Callable) -> bool:
	if people_in():
		return false
	_when_in[what] = then
	return true


## Keep these resources on the scene while we wait. A return to the gallery or a quit
## can remove the scene on either frame, before the normal cleanup runs.
func _prime_renderer() -> void:
	_primer = PipelineWarmer.prime(get_world_3d().scenario)
	await _settle_shader_groups()
	PipelineWarmer.unprime(_primer)


## Draws two frames before a batch of threaded loads starts, so that no loading thread sets up a material shader
## while the renderer turns on its advanced shader group.
##
## Godot 4.7.2 has a race here (ShaderRD::enable_group against ShaderRD::version_set_code): the first frame that needs the advanced group (TAA
## motion vectors, SSR, lightmaps) turns it on and sets it up for every material shader that exists
## (ShaderRD::enable_group). A material shader that a loading thread sets up at that moment can be set up twice:
## its list of uniform sets doubles (4 + 4), every draw with it is skipped ('uniform_set is null'; a debug build
## says "Uniforms were never supplied for set (4)"), and its objects stay black for the whole session. The empty
## office (TAA, SSR) and then the floors in view (lightmaps) turn the group on before the next batch loads; after
## that the engine turns no other group on (the multiview groups are for XR).
func _settle_shader_groups() -> void:
	if DisplayServer.get_name() == "headless":
		return   # nothing is drawn (tests, servers): no shader group to wait for, and no frame would come
	for i in 2:
		await RenderingServer.frame_post_draw


## True when the point is on a floor this office shows (the floor whose level is the highest at or below it).
func shows(p: Vector3) -> bool:
	var best := ""
	var best_y := -INF
	for fl: Dictionary in layout.get("floors", []):
		var y := float(fl.get("level_y", 0.0))
		if y <= p.y + 0.1 and y > best_y:
			best_y = y
			best = String(fl.get("id", ""))
	return best.is_empty() or floors_shown.is_empty() or floors_shown.has(best)


## The first room of the layout with this purpose (meeting, terrace, kitchen, …) on a shown floor, or {}.
func room(purpose: String) -> Dictionary:
	for r: Dictionary in layout.get("rooms", []):
		if String(r.get("purpose", "")) != purpose:
			continue
		var b: Array = r.get("bounds", [])
		if b.size() == 2 and not shows(Vector3(b[0][0], b[0][1], b[0][2])):
			continue
		return r
	return {}


## The layout's room with this id (shop, focus_1, …), or {}.
func room_by_id(id: String) -> Dictionary:
	for r: Dictionary in layout.get("rooms", []):
		if String(r.get("id", "")) == id:
			return r
	return {}


## A room's lamp brightens while the room is in use (the shop booth's, while someone shops: 4 x, eased).
func room_light(lamp: String, on: bool) -> void:
	var l := floors_root.find_child(lamp, true, false) as Light3D
	if l == null:
		return
	if not l.has_meta("base_energy"):
		l.set_meta("base_energy", l.light_energy)
	var tw := l.create_tween()
	tw.tween_property(l, "light_energy", float(l.get_meta("base_energy")) * (4.0 if on else 1.0), 0.6)


## The first sign of the layout of this kind (whiteboard, live_screen, …), or {}.
func sign_of(kind: String) -> Dictionary:
	for sg: Dictionary in layout.get("signs", []):
		if String(sg.get("kind", "")) == kind:
			return sg
	return {}


## The points a character walks through from `from` to `to` (along the lanes, round the desks).
func route(from: Vector3, to: Vector3) -> PackedVector3Array:
	return nav.route(from, to)


## The desk at a seat: {position (the middle of its foot), size (in the office's axes: the layout's desks are not
## turned)}, or {} when the seat has no desk.
func desk_at(seat_id: String) -> Dictionary:
	if seat_id.is_empty():
		return {}
	for d: Dictionary in layout.get("desks", []):
		if String(d.get("seat", "")) == seat_id:
			var p: Array = d.get("position", [0, 0, 0])
			var s: Array = d.get("size", [0, 0, 0])
			return {"position": Vector3(p[0], p[1], p[2]), "size": Vector3(s[0], s[1], s[2])}
	return {}


## Reads the layout from its pack: seats and the floor scene paths to load.
func _resolve_layout(ref: String) -> PackedStringArray:
	var parts := ref.split(":", true, 1)
	layout_pack = parts[0]
	var layout_id := parts[1] if parts.size() > 1 else ""
	layout = PackIndex.layout(layout_pack, layout_id)
	var out := PackedStringArray()
	if layout.is_empty():
		push_warning("office: layout %s not found; drawing a placeholder floor" % ref)
		return out
	var want: Array = _feed_for_floors().get("layout", {}).get("floors", [])
	var shown := PackedStringArray()
	for fl: Dictionary in layout.get("floors", []):
		if not want.is_empty() and not want.has(fl.get("id")):
			continue
		var scene := PackIndex.pack_dir(layout_pack).path_join(String(fl["scene"]))
		if OS.has_feature("web") and not ResourceLoader.exists(scene):
			# the web build leaves out the floors the demo office does not show (decision 88); elsewhere a missing
			# floor stays an error (_instance_floors)
			push_warning("office: floor %s is not in this build; the office shows the others" % fl.get("id"))
			continue
		shown.append(String(fl.get("id", "")))
		out.append(scene)
	floors_shown = shown
	nav = OfficeNav.for_layout(layout, PackIndex.pack_dir(layout_pack), shown)
	for st: Dictionary in layout.get("seats", []):
		if st.has("floor") and not shown.has(String(st["floor"])):
			continue   # on a floor this office does not show
		var p: Array = st.get("position", [0, 0, 0])
		seats[String(st["id"])] = {"position": Vector3(p[0], p[1], p[2]), "facing": float(st.get("facing", 0.0)),
			"pose": String(st.get("pose", "stand")), "fill_order": int(st.get("fill_order", -1))}
	return out


## The feed's office as the floors read it: the floors it names belong to its layout, so the studio the office draws in
## place of a school's layout (_own_layout) shows all its own.
func _feed_for_floors() -> Dictionary:
	if not _own_layout:
		return Feed.office()
	var office: Dictionary = Feed.office().duplicate()
	office["layout"] = {"ref": WorldTheme.LAYOUTS[WorldTheme.OFFICE]}
	return office


func _instance_floors(paths: PackedStringArray) -> void:
	if paths.is_empty():
		floors_root.add_child(_placeholder_floor())
		return
	for path in paths:
		var ps := _take(path)
		if ps == null:
			push_error("office: cannot load floor scene %s" % path)
			continue
		var node := ps.instantiate()
		var empty := empty_meshes(node)
		if empty > 0:
			# decision 36: a rare double load in Godot's sub-threaded loader leaves meshes with no surfaces; this floor
			# loads again, whole, on the main thread
			push_warning("office: %s came with %d empty meshes; loading it again" % [path, empty])
			Bench.milestone("floor_reloaded", {"path": path.get_file(), "empty": empty})
			node.free()
			ps = ResourceLoader.load(path, "PackedScene", ResourceLoader.CACHE_MODE_REPLACE_DEEP) as PackedScene
			if ps == null:
				push_error("office: cannot load floor scene %s" % path)
				continue
			node = ps.instantiate()
		if Packs.downloaded(layout_pack):
			var r := PackSafety.clean(node)
			if not r["ok"]:
				push_warning("office: floor scene %s is not used: %s" % [path, ", ".join(r["removed"])])
				node.free()
				continue
			if not (r["removed"] as PackedStringArray).is_empty():
				push_warning("office: took out of %s: %s" % [path, ", ".join(r["removed"])])
		node.name = "floor_" + path.get_file().get_basename()
		_shadow_flags(node)
		floors_root.add_child(node)


## Meshes under `root` that came without their surfaces: none in the resource, or none in the renderer for a resource
## that has some (what the loader's double load leaves: "surface_count = 0" render errors).
static func empty_meshes(root: Node) -> int:
	var n := 0
	for mi: MeshInstance3D in root.find_children("*", "MeshInstance3D", true, false):
		if mi.mesh == null:
			continue
		if mi.mesh.get_surface_count() == 0 or RenderingServer.mesh_get_surface_count(mi.mesh.get_rid()) == 0:
			n += 1
	return n


## The bake marks parts that must not cast shadows (glass, window mullions: node extras cast_shadow = false), so
## the sun comes in through the window as on the web. Glass never casts shadows either.
func _shadow_flags(root: Node) -> void:
	for mi: MeshInstance3D in root.find_children("*", "MeshInstance3D", true, false):
		var ex: Variant = mi.get_meta("extras", {})
		var off: bool = typeof(ex) == TYPE_DICTIONARY and (ex as Dictionary).get("cast_shadow", true) == false
		if not off and mi.mesh != null and mi.mesh.get_surface_count() > 0:
			off = true
			for s in mi.mesh.get_surface_count():
				var m := mi.get_active_material(s)
				if m == null or not String(m.resource_name).begins_with("glass"):
					off = false
					break
		if off:
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF


## One load job per person with a character: the model to load and the seat. A person keeps the seat the feed
## gives them when the layout has it (and nobody before them took it); everyone else takes the next free seat in
## the layout's fill order, as the web office does. Seats in `taken` (seat id -> person id) are someone's already.
func _character_jobs(people: Array[Dictionary] = Feed.shown_people(), taken: Dictionary = {}) -> Array[Dictionary]:
	var jobs: Array[Dictionary] = []
	var owner := taken.duplicate()
	for p in people:
		var sid := String(p.get("seat", ""))
		if seats.has(sid) and not owner.has(sid):
			owner[sid] = String(p.get("id", ""))
	var free := _fill_order().filter(func(sid: String) -> bool: return not owner.has(sid))
	var stood_in := {}   # pack id -> the characters from it that got a stand-in
	for p in people:
		var job := _job_for(p, stood_in)
		if job.is_empty():
			continue
		var sid := String(p.get("seat", ""))
		if owner.get(sid, "") != String(p.get("id", "")):
			sid = String(free.pop_front()) if not free.is_empty() else ""
		job["seat"] = sid
		jobs.append(job)
	for pack_id: String in stood_in:
		var names: Array = stood_in[pack_id]
		var listed := ", ".join(PackedStringArray(names.slice(0, 8)))
		if names.size() > 8:
			listed += " and %d more" % (names.size() - 8)
		push_warning("office: pack %s: no %s here; a character from the app's own pack stands in for each"
			% [pack_id, listed])
	return jobs


## The character to load for a person: {person, def, dir, path, pack, cast, pet}, or {} when there is none and none
## to stand in. A person whose character is not here (its pack is not listed, failed or was refused, or does not
## have it, or has it as a pet) gets one from the app's own pack, the same one every time; `stood_in` collects them
## for one warning. `pet` is their pet's load job (_pet_job), or {}.
func _job_for(p: Dictionary, stood_in: Dictionary) -> Dictionary:
	var cast_ref := String(p.get("avatar", {}).get("cast", ""))
	var cp := cast_ref.split(":", true, 1)
	var cdef := WorldTheme.cast_def(cp[0], cp[1] if cp.size() > 1 else "")
	if String(cdef.get("kind", "person")) == "pet":
		cdef = {}
	if cdef.is_empty():
		var stand_in := _stand_in(String(p.get("id", "")))
		if stand_in.is_empty():
			push_warning("office: no character %s for %s, and none to stand in" % [cast_ref, p.get("id")])
			return {}
		if not stood_in.has(cp[0]):
			stood_in[cp[0]] = []
		(stood_in[cp[0]] as Array).append(cp[1] if cp.size() > 1 else "?")
		cp = PackedStringArray([STAND_IN_PACK, stand_in])
		cdef = PackIndex.character(STAND_IN_PACK, stand_in)
	var dir := PackIndex.pack_dir(cp[0])
	return {"person": p, "def": cdef, "dir": dir, "path": dir.path_join(String(cdef["model"])), "pack": cp[0],
		"cast": cast_ref, "pet": _pet_job(p)}


## The pet to load for a person (their avatar.companion): {ref, def, dir, path, pack}, or {} when they have none or
## it is not here. A pet has no stand-in.
func _pet_job(p: Dictionary) -> Dictionary:
	var ref := companion_of(p)
	if ref.is_empty():
		return {}
	if ref.begins_with(ITEM_PET):   # a shop pet that is its item's own model
		var iref := ref.substr(ITEM_PET.length())
		var it := ItemArt.pack_item(iref)
		var file := String(it.get("model", ""))
		if file.is_empty() or file.contains(".."):
			return {}
		var ip := ItemArt.split(iref)
		return {"ref": ref, "def": {"id": ip[1], "kind": "pet", "stays": bool(it.get("stays", false))}, "dir": String(it["_dir"]),
			"path": String(it["_dir"]).path_join(file), "pack": ip[0]}
	var rp := ref.split(":", true, 1)
	var pdef := WorldTheme.cast_def(rp[0], rp[1] if rp.size() > 1 else "")
	if pdef.is_empty() or String(pdef.get("kind", "person")) != "pet":
		var pid := String(p.get("id", ""))
		if _pets_missing.get(pid, "") != ref:   # once, not on every feed update
			_pets_missing[pid] = ref
			push_warning("office: %s's pet %s is not here, or is not a pet" % [pid, ref])
		return {}
	var dir := PackIndex.pack_dir(rp[0])
	return {"ref": ref, "def": pdef, "dir": dir, "path": dir.path_join(String(pdef["model"])), "pack": rp[0]}


## The app's own character that stands in for a person whose character is not here (one picked by the person's
## id, so it stays the same), or "" when the app has none.
func _stand_in(person_id: String) -> String:
	var ids := PackedStringArray()
	for c: Dictionary in PackIndex.manifest(STAND_IN_PACK).get("cast", []):
		if String(c.get("kind", "person")) != "pet":
			ids.append(String(c.get("id", "")))
	if ids.is_empty():
		return ""
	ids.sort()
	return ids[person_id.hash() % ids.size()]


## The packs the shown people's characters and pets come from.
func _cast_packs() -> PackedStringArray:
	var out := PackedStringArray()
	for p in Feed.shown_people():
		for key in ["cast", "companion"]:
			var id := String(p.get("avatar", {}).get(key, "")).get_slice(":", 0)
			if not id.is_empty() and not out.has(id):
				out.append(id)
	return out


## The seats people without one take, lowest fill_order first.
func _fill_order() -> Array:
	var ids := []
	for sid: String in seats:
		if int(seats[sid].get("fill_order", -1)) >= 0:
			ids.append(sid)
	ids.sort_custom(func(a: String, b: String) -> bool: return int(seats[a]["fill_order"]) < int(seats[b]["fill_order"]))
	return ids


## Reads the scene's warm note once, as the scene starts (`ref`: its layout): whether this start is a cold one, which
## builds its render pipelines before what needs them appears (PipelineWarmer.needed: no start of the scene has built
## them yet with this app build and the packs its feed lists, as this run mounts them). A cold scene has every load in the
## app wait for its turn, one at a time, until its people are in (AppQuit.hold_cold). A scene that leaves takes its
## waiting loads out.
func _check_warm(ref: String) -> void:
	_warm_key = PipelineWarmer.cache_key(PipelineWarmer.packs_key(Feed.office().get("packs", []), Packs.status()))
	_warm_up = PipelineWarmer.needed(ref, _warm_key)
	var way := String(Bench.args.get("spread-loads", ""))
	_spread = way == "on"
	_one_by_one = not _spread and (_warm_up or way == "off")
	AppQuit.at_once = int(Bench.args.get("loads-at-once", 0))
	AppQuit.most = 0
	if _one_by_one:
		AppQuit.hold_cold(self)
	_cull(false)
	tree_exiting.connect(func() -> void:
		PipelineWarmer.unprime(_primer)
		if OS.has_feature("mobile"):
			PipelineWarmer.release_if_idle()
		AppQuit.leave(self)
		_cull(true))


## The occlusion culling is off until the people are in. In every frame it gives the worker threads work and waits for
## it, behind the loads and the builds of render pipelines (a frame took 1.1 s so); were no thread left, Godot would
## stand still (AppQuit.request_load keeps some free). And while a scene loads there is little in view to cull.
func _cull(on: bool) -> void:
	get_viewport().use_occlusion_culling = on and not Bench.fx_off("occlusion") and bool(
		ProjectSettings.get_setting_with_override("rendering/occlusion_culling/use_occlusion_culling"))


## Starts loading a scene on worker threads. Headless (tests, CI, servers) loads it on the main thread when it is
## taken instead: Godot's headless renderer keeps its meshes in a table that is not safe across threads, so a
## loading thread that builds meshes while the main thread builds others (the effects, a ring) breaks the table
## ("Initializing already initialized RID", then missing meshes). The real renderers' tables are thread-safe.
## `late`: while loads wait, this one comes after the others (a pet, after the people).
func _request(path: String, late := false) -> void:
	if DisplayServer.get_name() != "headless":
		AppQuit.request_load(path, "PackedScene", _one_by_one, self, late, _spread)


## The loaded scene (after _await_loaded), or null. Its vertex colours are on (ItemArt.use_vertex_colours: a shop
## pet is its item's own model).
func _take(path: String) -> PackedScene:
	var ps: PackedScene
	if DisplayServer.get_name() == "headless":
		ps = ResourceLoader.load(path, "PackedScene") as PackedScene
	else:
		ps = AppQuit.take_load(path) as PackedScene
	if ps != null:
		ItemArt.use_vertex_colours(ps)
	return ps


## A scene _await_loaded has waited for, for a look before _take takes it (it stays loaded for _take), with its
## vertex colours on as _take does. Null headless (nothing is drawn there).
func _take_peek(path: String) -> PackedScene:
	if DisplayServer.get_name() == "headless":
		return null
	var ps := ResourceLoader.load(path, "PackedScene") as PackedScene   # in the cache once its threaded load is done
	if ps != null:
		ItemArt.use_vertex_colours(ps)
	return ps


## Waits until these are loaded. It never returns once the app quits, as _pipelines_built: the scene stops where it is.
## Else it would go on in the app's last frames, and what it makes there has to be drawn for the first time, on a slow
## computer longer than everything that AppQuit.quit() waits for.
func _await_loaded(paths: PackedStringArray) -> void:
	if DisplayServer.get_name() == "headless" and not AppQuit.quitting:
		return   # loaded on the main thread by _take
	var t0 := Time.get_ticks_msec()
	var last_log := t0
	while true:
		var pending := PackedStringArray()
		for path in paths:
			if AppQuit.loading(path):
				pending.append(path)
		if pending.is_empty() and not AppQuit.quitting:
			return
		if not pending.is_empty() and Time.get_ticks_msec() - last_log > 5000:
			last_log = Time.get_ticks_msec()
			push_warning("office: still loading after %d s: %s" % [(last_log - t0) / 1000, ", ".join(pending)])
		await get_tree().process_frame


## Waits until the pipelines of a PipelineWarmer task are built (the frames go on meanwhile); for ever once the app quits.
func _pipelines_built(task: int, what: String) -> void:
	if PipelineWarmer.done(task) and not AppQuit.quitting:
		return
	var t0 := Time.get_ticks_msec()
	while AppQuit.quitting or not PipelineWarmer.done(task):
		await get_tree().process_frame
	Bench.trace("pipelines for the %s built in %d ms" % [what, Time.get_ticks_msec() - t0])


## The first time a character model comes, its pipelines are built on a worker thread before anyone with it appears
## (decision 81), for the materials a character gives it (OfficeCharacter.drawn_materials).
func _build_cast_pipelines(job: Dictionary) -> void:
	var bake := OfficeCharacter.bake_info(job["def"], job["dir"])
	await _build_model_pipelines(job["path"], _cast_materials.bind(bake))


## A world with a different character finish can add its materials before the model appears.
func _cast_materials(node: StringName, src: Material, bake: Dictionary) -> Array[Material]:
	return OfficeCharacter.drawn_materials(node, src, bake)


## Builds a loaded model's pipelines on a worker thread (decision 81), read from its scene (no nodes made), for the
## materials `materials_for` gives its surfaces: (mesh node's name, the surface's own material) -> the materials it is
## drawn with, none when it keeps its own (whose pipelines were built as the model loaded).
func _build_model_pipelines(path: String, materials_for: Callable) -> void:
	var scene := _take_peek(path)
	if scene == null:
		return
	var st := scene.get_state()
	var pairs := []
	for i in st.get_node_count():
		if st.get_node_type(i) != &"MeshInstance3D":
			continue
		var mesh: ArrayMesh = null
		for p in st.get_node_property_count(i):
			if st.get_node_property_name(i, p) == &"mesh":
				mesh = st.get_node_property_value(i, p) as ArrayMesh
		if mesh == null:
			continue
		for s in mesh.get_surface_count():
			for m: Material in materials_for.call(st.get_node_name(i), mesh.surface_get_material(s)):
				var one := PipelineWarmer.pair(mesh, s, m)
				if not one.is_empty():
					pairs.append(one)
	await _pipelines_built(PipelineWarmer.start_pairs(pairs), path.get_file())


func _spawn(job: Dictionary, i: int) -> OfficeCharacter:
	var p: Dictionary = job["person"]
	var scene := _take(job["path"])
	if scene == null:
		push_error("office: cannot load %s" % job["path"])
		return null
	var c := OfficeCharacter.new()
	people_root.add_child(c)
	if not c.setup(p, job["def"], job["dir"], scene, Packs.downloaded(String(job["pack"]))):
		c.queue_free()
		return null
	var sid := String(job.get("seat", ""))
	var seat: Dictionary = seats.get(sid, {})
	if seat.is_empty():   # no free seat left: stand in a row in front of the desks
		seat = {"position": Vector3(-4.0 + (i % 8) * 1.6, 0.0, 2.0 + (i / 8) * 1.4), "facing": 0.0, "pose": "stand"}
		sid = ""
	c.global_position = seat["position"]
	c.rotation.y = seat["facing"]
	c.set_meta("seat", seat)
	c.set_meta("seat_id", sid)
	c.set_meta("cast", String(job.get("cast", "")))
	if _skyline:
		_skyline.dress(c)
	var id := String(p["id"])
	characters[id] = c
	c.said.connect(func(text: String, secs: float) -> void:
		float_text.say(c, text, secs, float(c.def.get("height_m", 1.4))))
	pills.add(id)
	if items != null and _built:
		items.sync_one.call_deferred(c)
	director.add(id, i)
	if not (job.get("pet", {}) as Dictionary).is_empty():
		_add_pet(c, job["pet"])
	return c


## Brings a person's pet in once its model has loaded (it pops up by them when they have landed).
func _add_pet(c: OfficeCharacter, pj: Dictionary) -> void:
	var id := c.person_id
	_pets_loading[id] = String(pj["ref"])
	await _await_loaded([pj["path"]])
	if _warm_up:
		await _build_model_pipelines(pj["path"], func(_node: StringName, src: Material) -> Array:
			return [OfficePet.upgraded_material(src)])
	_pets_loading.erase(id)
	if not is_instance_valid(c) or characters.get(id) != c or pets.has(id) or not is_inside_tree():
		return
	var scene := _take(pj["path"])
	var pet := OfficePet.new()
	people_root.add_child(pet)
	if not pet.setup(c, String(pj["ref"]), pj["def"], pj["dir"], scene, Packs.downloaded(String(pj["pack"]))):
		pet.queue_free()
		return
	pet.route_fn = route
	pet.desk_fn = desk_at
	pet.global_position = c.global_position
	pets[id] = pet
	pet.said.connect(func(text: String, secs: float) -> void:
		if Feed.feature("ambient_banter", true):
			float_text.say(pet, text, secs, pet.head_top()))
	Bench.milestone("pet_in", {"person": id, "pet": String(pj["ref"])})


func _remove_pet(id: String, delay := -1.0) -> void:
	var pet: OfficePet = pets.get(id)
	pets.erase(id)
	if pet == null or not is_instance_valid(pet):
		return
	if delay < 0.0:
		pet.queue_free()
	else:
		pet.leave(delay)


# --- live changes ----------------------------------------------------------------------------------------------

## People who joined while the office is open, their characters loading: person id -> job.
var _joining: Dictionary = {}
## People whose pet is loading: person id -> the pet (<pack>:<id>).
var _pets_loading: Dictionary = {}
## People whose pet is not here (not in a pack the office has, or not a pet): person id -> the pet. Warned once.
var _pets_missing: Dictionary = {}


## Brings the characters in line with the feed: people who left go, people who joined drop in, a person with a new
## character changes, a person with a new seat walks to it. Live offices call it on every people or presence change.
func sync_people() -> void:
	if director == null or not _built:
		return
	var want := {}
	for p in Feed.shown_people():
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
	for id: String in characters:
		_follow_seat(id, want[id], taken)
		_follow_pet(id, want[id])


## A person whose pet in the feed changed gets the new one (or none).
func _follow_pet(id: String, p: Dictionary) -> void:
	var want := companion_of(p)
	var pet: OfficePet = pets.get(id)
	var have := pet.ref if pet != null and is_instance_valid(pet) \
		else String(_pets_loading.get(id, _pets_missing.get(id, "")))
	if want == have or _pets_loading.has(id):
		return
	_remove_pet(id, 0.0)
	_pets_missing.erase(id)
	var pj := _pet_job(p)
	if pj.is_empty():
		return
	_request(pj["path"], true)
	_add_pet(characters[id], pj)


## A person whose seat in the feed changed walks to it, when the layout has it and nobody sits there.
func _follow_seat(id: String, p: Dictionary, taken: Dictionary) -> void:
	var c: OfficeCharacter = characters[id]
	var sid := String(p.get("seat", ""))
	if sid.is_empty() or sid == String(c.get_meta("seat_id", "")) or not seats.has(sid) or taken.has(sid):
		return
	taken.erase(String(c.get_meta("seat_id", "")))
	taken[sid] = id
	c.set_meta("seat_id", sid)
	c.set_meta("seat", seats[sid])
	director.reseat(id)


func _join(job: Dictionary) -> void:
	var id := String(job["person"]["id"])
	_joining[id] = job
	_request(job["path"])
	if not (job.get("pet", {}) as Dictionary).is_empty():
		_request(job["pet"]["path"], true)
	await _await_loaded([job["path"]])
	if not _joining.has(id) or not is_inside_tree():
		return   # left again while loading
	_joining.erase(id)
	if characters.has(id):
		return
	var c := _spawn(job, characters.size())
	if c != null:
		Bench.milestone("person_joined", {"person": id})


## Takes a person's character out of the office: one who left waves and fades; one whose character changes goes
## at once, and sync_people() loads the new one.
func _remove_person(id: String, wave: bool) -> void:
	var c: OfficeCharacter = characters.get(id)
	characters.erase(id)
	_joining.erase(id)
	pills.remove(id)
	director.remove(id)
	_remove_pet(id, 0.9 if wave else -1.0)
	_pets_missing.erase(id)
	if c == null:
		return
	Bench.milestone("person_left", {"person": id})
	if not wave:
		c.queue_free()
		return
	c.do_act("wave", 1.0)
	var tw := c.create_tween()
	tw.tween_interval(0.9)
	tw.tween_property(c, "scale", Vector3(0.01, 0.01, 0.01), 0.35).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_IN)
	tw.tween_callback(c.queue_free)


## TV mode: only the scene, the name pills and the pops; the camera drifts over the whole building; the light
## follows the office's clock.
func set_tv_mode(on: bool) -> void:
	camera_rig.set_tv_mode(on)
	fx.soft_flash = on
	($Evening as EveningCycle).follow_clock = on


## A click or tap on the office: the person nearest to it (within 48 px of their middle) is followed; else a room
## that does something on a click (the shop booth, the meeting room, a focus room: room_picked); elsewhere lets go.
func _on_picked(at: Vector2) -> void:
	var cam := camera_rig.camera
	var best: OfficeCharacter = null
	var bd := 48.0
	for id: String in characters:
		var c: OfficeCharacter = characters[id]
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
	camera_rig.follow(best)
	person_picked.emit(best.person_id if best else "")


signal person_picked(id: String)
signal room_picked(id: String)

## The rooms a click opens (the web's): the shop booth, the meeting room, the focus rooms and the padel court.
const CLICK_ROOMS := ["focus", "meeting", "court"]


## The room under a screen point, nearest first: one of the clickable rooms whose box the ray from the camera
## meets, on a floor this office shows; {} when none.
func room_at(at: Vector2) -> Dictionary:
	var cam := camera_rig.camera
	var from := cam.project_ray_origin(at)
	var dir := cam.project_ray_normal(at)
	var best := {}
	var bd := INF
	for r: Dictionary in layout.get("rooms", []):
		if String(r.get("purpose", "")) not in CLICK_ROOMS and String(r.get("id", "")) != "shop":
			continue
		var b: Array = r.get("bounds", [])
		if b.size() != 2:
			continue
		var lo := Vector3(b[0][0], b[0][1], b[0][2])
		var hi := Vector3(b[1][0], b[1][1], b[1][2])
		if not shows(lo):
			continue
		var hit: Variant = AABB(lo, hi - lo).abs().intersects_ray(from, dir)
		if hit == null:
			continue
		var d := from.distance_to(hit as Vector3)
		if d < bd:
			bd = d
			best = r
	return best


func _camera_preset(id: String) -> Dictionary:
	for c: Dictionary in layout.get("cameras", []):
		if c.get("id") == id:
			return c
	return {"position": [18.0, 16.0, 22.0], "target": [1.0, 0.8, 0.5], "fov": 22.0}


## A person's pet: the one they picked in the shop, else their avatar's companion from the feed; "" for none. A
## shop pet is the pack pet its item names ("<pack>:<pet>"), or else the item's own model ("item:<pack>:<item>").
func companion_of(p: Dictionary) -> String:
	var shop: Dictionary = Feed.snapshot.get("shop", {})
	var mine: Dictionary = (shop.get("inventory", {}) as Dictionary).get(String(p.get("id", "")), {})
	var pet := String((mine.get("worn", {}) as Dictionary).get("pet", ""))
	if not pet.is_empty():
		var ref := String((OfficeItems.catalog(shop).get(pet, {}) as Dictionary).get("item", ""))
		var it := ItemArt.pack_item(ref)
		var cast := String(it.get("pet", ""))
		if not cast.is_empty():
			return ItemArt.split(ref)[0] + ":" + cast
		if not String(it.get("model", "")).is_empty():
			return ITEM_PET + ref
	return String(p.get("avatar", {}).get("companion", ""))


func seat_of(person_id: String) -> Dictionary:
	var c: OfficeCharacter = characters.get(person_id)
	return c.get_meta("seat", {}) if c else {}


func _on_feed_changed(sections: PackedStringArray) -> void:
	if director == null:
		return
	if "people" in sections or "presence" in sections or "office" in sections or "shop" in sections:
		sync_people()
	if "presence" in sections or "waits" in sections:
		director.refresh_presence()


func _placeholder_floor() -> Node3D:
	var root := Node3D.new()
	root.name = "placeholder"
	var mi := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(25, 17)
	mi.mesh = pm
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0.42, 0.3, 0.2)
	m.roughness = 0.6
	mi.material_override = m
	mi.position = Vector3(2.5, 0, 1.5)
	root.add_child(mi)
	return root
