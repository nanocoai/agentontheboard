extends Node
## Makes res://app/office/shader_catalogue.tres (ShaderCatalogue, decision 82): opens the demo office without a window,
## once for each layout of the app's own pack with all its floors shown, and saves one material of each kind it draws
## once its people and pets are in (with the padel corner main.gd adds: the champion's crown), with the first
## screen's and those of what comes later or on request (a padel racket, the padel game, the shop's try-on stage,
## the auras), of what the office has drawn after running a while,
## and of every character and pet of the app's own pack (a feed may show any of its layouts, floors, characters and
## pets) and of the athletes'. Then each club (clubs()) from its demo feed: its ground, its people in their kits, its
## HUD and a match. Run it after a change to a material the app makes in code; the test tests/test_shader_catalogue.tscn
## says when. A scene, for the app's autoloads:
##   Godot --headless --path client res://tools/shader_catalogue.tscn
## With --check and a feed, it saves nothing and lists the kinds that the feed's world (an office, a club) draws and the
## catalogue does not have (their shaders would compile on a first start), and fails when there are some:
##   Godot --headless --path client res://tools/shader_catalogue.tscn -- --check /path/to/feed.json

const Library := preload("res://app/worlds/world_library.gd")
const PackIndex := preload("res://app/office/pack_index.gd")
const DEMO_FEED := "res://demo/feed.json"
const RUN_FRAMES := 600   ## frames the office runs after its people are in, for what comes later (headless: quick)
const AURAS := ["sparkles", "lightning", "galaxy", "halo"]   ## AuraFx kinds ("halo": any other)
const OWN_PACK := "default"   ## the app's own pack: a feed may show any of its characters and pets


func _ready() -> void:
	var args := OS.get_cmdline_user_args()
	var check := args.find("--check")
	if check >= 0:
		await _check(args[check + 1] if check + 1 < args.size() else "")
		return
	var kinds := {}
	for id: String in layouts():
		kinds.merge(await office_kinds(self, RUN_FRAMES, true, all_floors_feed(id)))
	kinds.merge(cast_kinds())
	kinds.merge(cast_kinds(Athletes.PACK))
	for id: String in clubs():
		kinds.merge(await club_kinds(self, Library.snapshot_for(Library.make(id)), RUN_FRAMES, true))
	var cat := ShaderCatalogue.new()
	var keys := kinds.keys()
	keys.sort()
	for k: String in keys:
		cat.materials.append(ShaderCatalogue.copy_of(kinds[k]))
	var err := ResourceSaver.save(cat, ShaderCatalogue.PATH)
	print("shader catalogue: %d kinds saved to %s (%s)" % [keys.size(), ShaderCatalogue.PATH, error_string(err)])
	AppQuit.quit(get_tree(), 0 if err == OK else 1)


## Lists the kinds of material that the world of the feed at `path` draws (an office's as office_kinds, any other's as
## club_kinds) and the catalogue does not have.
func _check(path: String) -> void:
	var cat := load(ShaderCatalogue.PATH) as ShaderCatalogue
	var listed := {}
	if cat != null:
		ShaderCatalogue.add_kinds(listed, cat.materials)
	var world := WorldTheme.kind_of(Feed.office()) if Feed.load_file(path) == OK else WorldTheme.OFFICE
	var kinds := {}
	if world == WorldTheme.OFFICE:
		kinds = await office_kinds(self, RUN_FRAMES, true, path)
	else:
		kinds = await club_kinds(self, path, RUN_FRAMES, true)
	var missing := PackedStringArray()
	for k: String in kinds:
		if not listed.has(k):
			var m: Material = kinds[k]
			missing.append("%s (%s): %s" % [m.resource_name if not m.resource_name.is_empty() else "?", m.resource_path, k])
	print("shader catalogue: the world of %s (%s) draws %d kinds; %d not in the catalogue%s" % [path, world,
		kinds.size(), missing.size(), (":\n  " + "\n  ".join(missing)) if not missing.is_empty() else ""])
	AppQuit.quit(get_tree(), 0 if missing.is_empty() and not kinds.is_empty() else 1)


## The layouts of the app's own pack.
static func layouts() -> PackedStringArray:
	var out := PackedStringArray()
	for l: Dictionary in PackIndex.manifest(OWN_PACK).get("layouts", []):
		out.append(String(l.get("id", "")))
	return out


## The demo feed with the app's own layout `layout` and all its floors shown (the demo office shows one floor).
static func all_floors_feed(layout: String) -> Dictionary:
	var feed: Variant = JSON.parse_string(FileAccess.get_file_as_string(DEMO_FEED))
	if typeof(feed) != TYPE_DICTIONARY:
		return {}
	var floors := PackedStringArray()
	for l: Dictionary in PackIndex.manifest(OWN_PACK).get("layouts", []):
		if String(l.get("id", "")) == layout:
			for f: Dictionary in l.get("floors", []):
				floors.append(String(f.get("id", "")))
	(feed["office"] as Dictionary)["layout"] = {"ref": "%s:%s" % [OWN_PACK, layout], "floors": floors}
	return feed


## key -> material for the kinds of material the first screen and an office draw (ShaderCatalogue.kinds_under): the
## office of `feed` (a feed, or the path of one; the demo office by default), once its people and pets are in, with
## `later` those of what comes later or on request, and again after `run_frames` more frames. The office is freed again;
## `look` gets it before, its people in.
static func office_kinds(host: Node, run_frames := 0, later := false, feed: Variant = DEMO_FEED,
		look := Callable()) -> Dictionary:
	var kinds := {}
	ShaderCatalogue.add_kinds(kinds, [ConnectScreen.gradient_material()])
	var err := ERR_INVALID_DATA
	if feed is Dictionary and not (feed as Dictionary).is_empty():
		err = Feed.apply_snapshot(feed)
	elif feed is String:
		err = Feed.load_file(feed)
	if err != OK:
		push_error("shader catalogue: no feed (%s)" % [feed if feed is String else "a feed of the demo office"])
		return {}
	Packs.ensure(Feed.office().get("packs", []))
	var office := (load("res://app/office/office.tscn") as PackedScene).instantiate() as Office
	office.live = false
	var people_in := [false]   # headless, the office can be all in before add_child() returns
	office.people_ready.connect(func() -> void: people_in[0] = true, CONNECT_ONE_SHOT)
	host.add_child(office)
	var hud := Hud.new()
	hud.office = office
	hud.live = false
	host.add_child(hud)
	# padel in the office, as main.gd adds it: the court's sign, the invite card and the champion's crown, whose
	# gold band is drawn from both sides (a kind of its own; the app drew it with a shader compiled at run time)
	var padel := PadelOffice.new()
	padel.setup(office, hud)
	hud.root.add_child(padel)
	while not people_in[0]:
		await host.get_tree().process_frame
	await host.get_tree().process_frame   # pets and HUD bits that come in deferred
	if look.is_valid():
		look.call(office)
	kinds.merge(ShaderCatalogue.kinds_under([office, hud]))
	if later:
		kinds.merge(await later_kinds(host, office))
	if run_frames > 0:
		for i in run_frames:
			await host.get_tree().process_frame
		kinds.merge(ShaderCatalogue.kinds_under([office, hud]))
	hud.queue_free()
	office.queue_free()
	await host.get_tree().process_frame
	return kinds


## Each public sports layout draws its own materials, including in replays. Keep private worlds out.
static func clubs() -> Array:
	var ids := []
	for id: String in Library.VENUES:
		var base := String(Library.VENUES[id].base)
		if WorldTheme.DEMOS.has(base) and not FeatureGate.FEATURE_ONLY.has(base):
			ids.append(id)
	return ids


## key -> material for the kinds of material in a club snapshot or feed file, opened as main.gd opens it: once its
## people are in (the padel club's live match is on its court then, and the evening changes no kind), with `later` those
## of a match watched in the soccer club, and again after `run_frames` more frames. The club is freed again; `look` gets
## it before, its people in.
static func club_kinds(host: Node, feed: Variant, run_frames := 0, later := false, look := Callable()) -> Dictionary:
	var err := Feed.apply_snapshot(feed) if feed is Dictionary else Feed.load_file(feed)
	if err != OK:
		push_error("shader catalogue: no club feed")
		return {}
	Packs.ensure(Feed.office().get("packs", []))
	var club := WorldTheme.instantiate(Feed.office()) as SportWorld
	club.live = false
	host.add_child(club)
	var hud := WorldTheme.hud(Feed.office())
	hud.office = club
	hud.live = false
	host.add_child(hud)
	if PadelOffice.plays_in(club):   # the crown and the cards, as main.gd adds them
		var padel := PadelOffice.new()
		padel.setup(club, hud)
		hud.root.add_child(padel)
	while not club.is_crowd_ready():
		await host.get_tree().process_frame
	await host.get_tree().process_frame   # HUD bits that come in deferred
	if look.is_valid():
		look.call(club)
	var kinds := ShaderCatalogue.kinds_under([club, hud])
	for n: Node in club.find_children("NearLeaves", "", true, false):   # the plants' copies that fade, worn as the view turns
		if n is NearLeaves:
			ShaderCatalogue.add_kinds(kinds, (n as NearLeaves).kinds())
	if later and club is SoccerWorld:
		var watch := SoccerWatch.open_over(host, club, hud, {"match": SoccerWatch.stand_in_match({"size": 5, "seed": 3})})
		watch.build_now()
		for i in 60:
			await host.get_tree().process_frame
		kinds.merge(ShaderCatalogue.kinds_under([club, watch]))
		watch.close()
		await host.get_tree().process_frame
	for i in run_frames:
		await host.get_tree().process_frame
	kinds.merge(ShaderCatalogue.kinds_under([club, hud]))
	hud.queue_free()
	club.queue_free()
	await host.get_tree().process_frame
	return kinds


## key -> material for every character and pet of a pack (the app's own: the demo office shows only some of them) as
## they are drawn: what the office's warm-up builds before they appear (Office._build_cast_pipelines, Office._add_pet).
static func cast_kinds(pack := OWN_PACK) -> Dictionary:
	var mats: Array[Material] = []
	for c: Dictionary in PackIndex.manifest(pack).get("cast", []):
		var path := PackIndex.pack_dir(pack).path_join(String(c.get("model", "")))
		var scene := load(path) as PackedScene
		if scene == null:
			push_error("shader catalogue: cannot load %s" % path)
			continue
		var pet := String(c.get("kind", "")) == "pet"
		var bake := OfficeCharacter.bake_info(c, PackIndex.pack_dir(pack))
		var root := scene.instantiate()
		for mi: MeshInstance3D in root.find_children("*", "MeshInstance3D", true, false):
			if mi.mesh == null:
				continue
			for s in mi.mesh.get_surface_count():
				var src := mi.mesh.surface_get_material(s)
				if pet:
					mats.append(OfficePet.upgraded_material(src))
				else:
					mats.append_array(OfficeCharacter.drawn_materials(mi.name, src, bake))
		root.free()
	var kinds := {}
	ShaderCatalogue.add_kinds(kinds, mats)
	return kinds


## key -> material for what comes later or on request: a padel racket (the office's court), the shop's try-on stage,
## the auras, and the padel game (a few frames of a match between two computer players).
static func later_kinds(host: Node, office: Office) -> Dictionary:
	var kinds := {}
	var racket := PadelRacket.make(Color("8a6a4a"), Color("e8d6bd"), true)
	kinds.merge(ShaderCatalogue.kinds_under([racket]))
	racket.free()
	for a: String in AURAS:
		var fx := AuraFx.new()
		host.add_child(fx)
		fx.setup(a, Color("8fd3ff"), 1.4)
		kinds.merge(ShaderCatalogue.kinds_under([fx]))
		fx.queue_free()
	var stage := TryStage.new()
	host.add_child(stage)
	await host.get_tree().process_frame
	kinds.merge(ShaderCatalogue.kinds_under([stage]))
	stage.queue_free()
	var game := PadelGame.new()
	game.office = office
	host.add_child(game)
	game.open({"mode": "demo", "seed": 1})
	for i in 60:
		await host.get_tree().process_frame
	kinds.merge(ShaderCatalogue.kinds_under([game]))
	game.queue_free()
	await host.get_tree().process_frame
	return kinds
