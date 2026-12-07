extends Node
## Makes res://app/office/shader_catalogue.tres (ShaderCatalogue, decision 82): opens the demo office without a window,
## once for each layout of the app's own pack with all its floors shown, and saves one material of each kind it draws
## once its people and pets are in (with the padel corner main.gd adds: the champion's crown), with the first
## screen's and those of what comes later or on request (a padel racket, the padel game, the shop's try-on stage,
## the auras), of what the office has drawn after running a while,
## and of every character and pet of the app's own pack (a feed may show any of its layouts, floors, characters and
## pets). Run it after a change to a material the app makes in code; the test tests/test_shader_catalogue.tscn says
## when. A scene, for the app's autoloads:
##   Godot --headless --path client res://tools/shader_catalogue.tscn
## With --check and a feed, it saves nothing and lists the kinds an office with that feed draws that the catalogue
## does not (their shaders would compile on a first start), and fails when there are some:
##   Godot --headless --path client res://tools/shader_catalogue.tscn -- --check /path/to/feed.json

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
	var cat := ShaderCatalogue.new()
	var keys := kinds.keys()
	keys.sort()
	for k: String in keys:
		cat.materials.append(ShaderCatalogue.copy_of(kinds[k]))
	var err := ResourceSaver.save(cat, ShaderCatalogue.PATH)
	print("shader catalogue: %d kinds saved to %s (%s)" % [keys.size(), ShaderCatalogue.PATH, error_string(err)])
	AppQuit.quit(get_tree(), 0 if err == OK else 1)


## Lists the kinds of material an office with the feed at `path` draws (as office_kinds) that the catalogue does not.
func _check(path: String) -> void:
	var cat := load(ShaderCatalogue.PATH) as ShaderCatalogue
	var listed := {}
	if cat != null:
		ShaderCatalogue.add_kinds(listed, cat.materials)
	var kinds := await office_kinds(self, RUN_FRAMES, true, path)
	var missing := PackedStringArray()
	for k: String in kinds:
		if not listed.has(k):
			var m: Material = kinds[k]
			missing.append("%s (%s): %s" % [m.resource_name if not m.resource_name.is_empty() else "?", m.resource_path, k])
	print("shader catalogue: an office with %s draws %d kinds; %d not in the catalogue%s" % [path, kinds.size(),
		missing.size(), (":\n  " + "\n  ".join(missing)) if not missing.is_empty() else ""])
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
## `later` those of what comes later or on request, and again after `run_frames` more frames. The office is freed again.
static func office_kinds(host: Node, run_frames := 0, later := false, feed: Variant = DEMO_FEED) -> Dictionary:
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


## key -> material for every character and pet of the app's own pack as the office draws them (the demo office shows
## only some of them): each surface's material as OfficeCharacter or OfficePet upgrades it, and a character's face,
## as the office's warm-up builds them (Office._build_cast_pipelines, Office._add_pet).
static func cast_kinds() -> Dictionary:
	var mats: Array[Material] = []
	for c: Dictionary in PackIndex.manifest(OWN_PACK).get("cast", []):
		var path := PackIndex.pack_dir(OWN_PACK).path_join(String(c.get("model", "")))
		var scene := load(path) as PackedScene
		if scene == null:
			push_error("shader catalogue: cannot load %s" % path)
			continue
		var pet := String(c.get("kind", "")) == "pet"
		var root := scene.instantiate()
		for mi: MeshInstance3D in root.find_children("*", "MeshInstance3D", true, false):
			if mi.mesh == null:
				continue
			for s in mi.mesh.get_surface_count():
				var src := mi.mesh.surface_get_material(s)
				var m: Material
				if pet:
					m = OfficePet.upgraded_material(src)
				elif mi.name == &"face":
					m = OfficeCharacter.face_material() if c.has("face") else null
				else:
					m = OfficeCharacter.upgraded_material(src)
				if m != null:
					mats.append(m)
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
