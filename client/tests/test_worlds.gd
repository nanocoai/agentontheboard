extends Node
## Checks the worlds (docs/worlds.md). The theme switch (WorldTheme): the feed's theme in each of its shapes, the
## layout it draws (the server's default:soccer_stadium finds the soccer pack's), the world that draws it, its scene,
## its HUD and its demo. The soccer pack's ground: its layout (seats in their groups, rooms, signs, cameras, the match
## area), its floor scene (Basis lightmaps, no map under the turf that never draws), and walking routes to every
## seat. What the builds ship: none of the sport packs' pictures that only their builders read, and every file a
## shipped resource uses; a bake split into several lightmap textures stores each as Basis. The pitch's frame for the
## matches' timeline. Then the
## soccer club on its demo feed: the world loads with everyone in; people are where their presence puts them
## (warming up, at the clubhouse, in the stands) and move when it changes; the match view can take them and give
## them back; the scoreboard and the clubhouse show the world's name, its teams and the last score; the camera goes
## through its views; a click on the clubhouse opens the shop or the board; the HUD's cards show my activity (in a
## world that counts it) and the next match. The restart banner when an office becomes a sport world. A crowd of 130
## people on the setup wizard's layout ref: the soccer club on its own ground, the people with no seat on the standing
## room's fixed grid, nobody on anybody, nobody dozing on their feet. Everyone in the club is an athlete (the bots too),
## with no pet, and says only the athletes' lines, in soccer: never an office's line or a pet's; the padel lines are
## padel's. The office keeps its own casts and pets. The school's gate: no layout opens the school, only its own
## theme, and only in a build with the school's feature (its preset's, or the project run from source; never a file
## beside the app), where alone the class's people show, and only by their pack's own name (no other spelling of a
## pack's name names a pack); and the classroom's chatter bubbles, which move before a line is skipped (a moved one
## has a tail to its speaker, and a sideways one's never ends on another child's name), while every other world's
## stay where they were.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_worlds.tscn      (TEST_VERBOSE=1 prints every check)

const PackIndex := preload("res://app/office/pack_index.gd")
## Words of the office's life, which a sport world never says.
const OFFICE_WORDS := ["bug", "bugs", "pr", "prs", "merge", "merged", "merges", "desk", "desks", "deploy", "commit",
	"code", "ticket", "standup", "meeting", "inbox", "laptop", "keyboard", "snack", "drawer", "ship", "shipped", "build",
	"review", "main"]
## Words of the pets' lines.
const PET_WORDS := ["tail", "wag", "woof", "bark", "squeak", "paw", "zoomies", "herding", "seeds", "rawr"]
## Words of one sport that the other's lines do not say.
const SOCCER_WORDS := ["goal", "pitch", "keeper", "boots", "offside", "kick", "penalties", "bibs", "cross", "ball"]
const PADEL_WORDS := ["racket", "glass", "lob", "smash", "smashes", "volley", "volleys", "serve", "padel", "wall",
	"bandeja", "partner", "pairs"]
const SOCCER_DEMO := "res://demo/soccer.json"
const OFFICE_DEMO := "res://demo/feed.json"
## Where the school's gate checks make a served pack of their own (_mount_served_pack).
const GATE_DIR := "user://test_worlds_gate"
## Other ways to write a pack's name ("%s" is its id). Before a pack's name had to be a plain pack id
## (PackIndex.is_pack_id), most of the first nine reached the pack's folder: with a slash or a dot more, with a way up
## and back, with backslashes (Godot reads them as slashes); "private/../classmates" in an exported build. Now none of
## these names a pack.
const PACK_ALIASES := ["%s/", "./%s", "default/../%s", "private/../%s", "../packs/%s", "%s/.", "%s//", "%s\\",
	"default\\..\\%s", "default/%%2e%%2e/%s", "%%2e%%2e/packs/%s", " %s", "%s ", "%s\t"]
## Look-alikes of the class's pack's name: in capitals (they reached it on a Mac, whose disk ignores case), with the
## Cyrillic letter es (U+0441) for the "c", and in full-width letters.
const CLASS_LOOKALIKES := ["Classmates", "CLASSMATES", "\u0441lassmates",
	"\uff43\uff4c\uff41\uff53\uff53\uff4d\uff41\uff54\uff45\uff53"]

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"


func _ready() -> void:
	_theme_shapes()
	_layout_refs()
	_ground()
	_classroom()
	_builds()
	_basis_split()
	_timeline()
	await _banner()
	await _office_people()
	await _world()
	await _crowd()
	_school_gate()
	await _school_bubbles()
	print("test_worlds: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)


## Waits until `cond` holds, up to `seconds`.
## Someone opens the app and someone closed it a while ago: a hello from the one who wakes, on the way to the clubhouse,
## and a goodbye from the other, in the club's own words. Who still falls in lands awake at the new place, with no walk.
func _come_and_go(world: SportWorld) -> void:
	var crowd := world.crowd
	var said := {}
	for c: OfficeCharacter in world.characters.values():
		c._dropping = c.person_id == "hana"   # everyone else has landed
		c.said.connect(func(text: String, _s: float) -> void: said[c.person_id] = text)
	var hana: OfficeCharacter = world.characters["hana"]
	_check((world.characters["gus"] as OfficeCharacter).asleep and hana.asleep and not (world.characters["fay"] as OfficeCharacter).asleep,
		"gus and hana doze, fay does not")
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	snap["presence"]["gus"]["state"] = "around"
	snap["presence"]["hana"]["state"] = "around"
	snap["presence"]["fay"]["state"] = "away"
	world._chatter_until.clear()
	Feed.apply_snapshot(snap)
	_check(crowd.place_of("gus") == "clubhouse" and crowd.place_of("hana") == "clubhouse" and crowd.place_of("fay") == "stands",
		"who is here goes to the clubhouse, who left to the stands (%s, %s, %s)" % [crowd.place_of("gus"), crowd.place_of("hana"), crowd.place_of("fay")])
	_check(String(said.get("gus", "")) in world.crowd_lines("wake") and String(said.get("fay", "")) in world.crowd_lines("leave"),
		"a hello and a goodbye (said: %s)" % [said])
	_check(not said.has("hana") and not hana.asleep and not crowd._walking.has("hana") and not hana.is_walking()
		and hana.global_position.distance_to(crowd._spot["hana"]["position"]) < 0.01, "who falls in lands at the new place, awake")
	var once := said.duplicate()
	Feed.apply_snapshot(snap.duplicate(true))
	_check(said == once, "nothing said when nothing changed")
	# who looks at the club is in it, whatever their presence says: no goodbye from their own robot in front
	for st: String in ["around", "away"]:
		said.erase("ana")
		snap = snap.duplicate(true)
		snap["presence"]["ana"]["state"] = st
		Feed.apply_snapshot(snap)
	_check(crowd.place_of("ana") == "front" and not said.has("ana"), "the viewer's robot stays and says no goodbye (%s)" % [said.get("ana", "")])
	hana._dropping = false


## The club's life off (the feed's idle_trips false): everyone where presence puts them, as these checks expect
## (test_soccer_life has the life, with a match and the watch).
static func _life_off() -> void:
	var s: Dictionary = Feed.snapshot.duplicate(true)
	var f: Dictionary = s["office"].get("features", {})
	f["idle_trips"] = false
	s["office"]["features"] = f
	Feed.apply_snapshot(s)


func _until(cond: Callable, seconds := 60.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


# --- the theme switch ----------------------------------------------------------------------------------------------

func _theme_shapes() -> void:
	_check(WorldTheme.theme_of({}) == "office", "no theme: the office")
	_check(WorldTheme.theme_of({"theme": {"sign_text": "ACME", "accent": "#5ff5d2"}}) == "office",
		"the office's look object (no kind): the office")
	_check(WorldTheme.theme_of({"theme": "soccer"}) == "soccer", "office.theme as a word")
	_check(WorldTheme.theme_of({"theme": {"kind": " Padel "}}) == "padel", "office.theme as the server's config object")
	_check(WorldTheme.theme_of({"world": {"theme": "soccer"}, "theme": {"sign_text": "FC"}}) == "soccer",
		"office.world.theme (the feed's)")
	_check(WorldTheme.theme_of({"world": {"theme": "office"}, "theme": "soccer"}) == "office",
		"office.world.theme comes first")
	_check(WorldTheme.theme_of({"world": {"theme": "curling"}}) == "office", "a theme this app does not know: the office")
	_check(WorldTheme.demo_feed({"world": "Soccer"}, OFFICE_DEMO) == SOCCER_DEMO, "--world=soccer opens the soccer demo")
	_check(WorldTheme.demo_feed({}, OFFICE_DEMO) == OFFICE_DEMO, "no --world: the office's demo")
	var padel_demo := String(WorldTheme.DEMOS["padel"])
	_check(WorldTheme.demo_feed({"world": "padel"}, OFFICE_DEMO) == (padel_demo if FileAccess.file_exists(padel_demo)
		else OFFICE_DEMO), "--world=padel: the padel club's demo when this build has it, else the office's")
	_check(WorldTheme.theme_of({"world": {"theme": "school"}}) == "school", "office.world.theme school: the school")
	# the school's demo is held back with its packs (docs/worlds.md, "The kids' gate"): the open mirror has neither
	var school_demo := String(WorldTheme.DEMOS["school"])
	if PackIndex.has_pack("school"):
		_check(WorldTheme.demo_feed({"world": "school"}, OFFICE_DEMO) == school_demo
			and FileAccess.file_exists(school_demo), "--world=school opens the school's demo")
	else:
		_check(WorldTheme.demo_feed({"world": "school"}, OFFICE_DEMO) == OFFICE_DEMO,
			"--world=school without the school (the open mirror leaves it out): the office's demo")
	_check(WorldTheme.layout_ref({"world": {"theme": "school"}}) == "school:classroom", "the school's layout: the classroom")


func _layout_refs() -> void:
	var soccer := {"world": {"theme": "soccer"}}
	_check(WorldTheme.layout_ref(soccer) == "soccer:soccer_stadium", "soccer without a layout: the soccer pack's ground")
	var server := {"world": {"theme": "soccer"}, "layout": {"ref": "default:soccer_stadium"}}
	_check(WorldTheme.layout_ref(server) == "soccer:soccer_stadium",
		"the server's default:soccer_stadium: the pack that has it (got %s)" % WorldTheme.layout_ref(server))
	_check(WorldTheme.kind_of(server) == "soccer" and WorldTheme.scene_path(server) == "res://app/soccer/soccer_world.tscn",
		"it is drawn by the soccer club's scene")
	var office := {"theme": {"sign_text": "ACME"}, "layout": {"ref": "default:studio"}}
	_check(WorldTheme.layout_ref(office) == "default:studio" and WorldTheme.is_office(office), "the office's studio")
	_check(WorldTheme.scene_path(office) == "res://app/office/office.tscn", "the office's scene stays the office's")
	var odd := {"layout": {"ref": "default:no_such_layout"}}
	_check(WorldTheme.layout_ref(odd) == "default:no_such_layout", "the office's ref is never changed")
	var by_layout := {"world": {"theme": "office"}, "layout": {"ref": "soccer:soccer_stadium"}}
	_check(WorldTheme.kind_of(by_layout) == "soccer", "a layout that names its world decides")
	var padel := {"world": {"theme": "padel"}, "layout": {"ref": "padel:padel_club"}}
	_check(WorldTheme.kind_of(padel) == "padel", "the padel theme on the padel club's layout: the padel club")
	_check(WorldTheme.kind_of({"world": {"theme": "padel"}, "layout": {"ref": "faraway:padel_club"}}) == "padel",
		"a layout whose pack is not here: the theme decides")
	# the setup wizard writes default:studio for every new server: a sport theme draws its own ground over it
	var wizard := {"world": {"theme": "soccer"}, "layout": {"ref": "default:studio"}}
	_check(WorldTheme.layout_ref(wizard) == "soccer:soccer_stadium",
		"the soccer theme over the wizard's default:studio: the soccer ground (got %s)" % WorldTheme.layout_ref(wizard))
	_check(WorldTheme.kind_of(wizard) == "soccer" and WorldTheme.scene_path(wizard) == "res://app/soccer/soccer_world.tscn",
		"and the soccer club draws it")
	_check(WorldTheme.layout_ref({"theme": "soccer", "layout": {"ref": "soccer:soccer_stadium"}}) == "soccer:soccer_stadium",
		"a layout that names the world stays")
	_check(WorldTheme.layout_ref({"world": {"theme": "soccer"}, "layout": {"ref": "faraway:pitch"}}) == "faraway:pitch",
		"a pack on its way keeps its ref")
	# a ref whose pack name is not a plain pack id names no pack (PackIndex.is_pack_id): the theme's own layout
	for spelt: Array in [["./soccer:soccer_stadium", "./default:studio"], ["soccer/:soccer_stadium", "default/:studio"],
			["Soccer:soccer_stadium", "Default:studio"]]:
		var club := {"world": {"theme": "soccer"}, "layout": {"ref": spelt[0]}}
		var own_office := {"layout": {"ref": spelt[1]}}
		_check(WorldTheme.layout_ref(club) == "soccer:soccer_stadium" and WorldTheme.layout_ref(own_office) == "default:studio"
			and WorldTheme.office_layout(own_office, spelt[1]) == "default:studio",
			"%s names no pack: the soccer club's own ground; %s the office's own studio" % spelt)
	var padel_studio := {"world": {"theme": "padel"}, "layout": {"ref": "default:studio"}}
	var padel_here := PackIndex.has_pack("padel")
	_check(WorldTheme.layout_ref(padel_studio) == ("padel:padel_club" if padel_here else "default:studio"),
		"the padel theme over default:studio: the padel club when this app has it, else the studio (got %s)"
		% WorldTheme.layout_ref(padel_studio))
	_check(WorldTheme.scene_path(padel) == "res://app/worlds/padel/padel_world.tscn",
		"the padel club is drawn by its own world scene (PadelWorld)")
	var hud := WorldTheme.hud(server)
	_check(hud is WorldHud, "a sport world gets the world's HUD")
	hud.free()
	hud = WorldTheme.hud(office)
	_check(not (hud is WorldHud), "the office gets the office's HUD")
	hud.free()
	hud = WorldTheme.hud(padel)
	_check(hud is WorldHud, "the padel club gets the world's HUD")
	hud.free()


# --- the school's gate ---------------------------------------------------------------------------------------------

## The kids' gate (docs/worlds.md, "The school"): only the feed's own theme opens a world in WorldTheme.THEME_ONLY, the
## school. An office.yaml that keeps the office's theme and names the classroom's layout, or names a layout of a pack
## a server serves that names the school as its world, draws the office: the office's scene, its HUD, its own studio.
## A sport theme draws its own club. The school's theme opens the school (a server sends it for a world made as a
## classroom). Last of the checks, as it mounts a made-up pack, as PackStore mounts a downloaded one, for the rest of
## the run.
func _school_gate() -> void:
	_check(WorldTheme.THEME_ONLY == ["school"], "only its own theme opens the school")
	var refs := PackedStringArray()
	if PackIndex.has_pack("school"):
		refs.append("school:classroom")
	else:
		print("test_worlds: the school pack is not here (the open mirror leaves it out): its own layout not checked")
	var served := _mount_served_pack()
	_check(not served.is_empty(), "a made-up served pack whose layout names the school is mounted")
	if not served.is_empty():
		refs.append(served + ":room")
	for ref in refs:
		for office: Dictionary in [{"layout": {"ref": ref}}, {"world": {"theme": "office"}, "layout": {"ref": ref}},
				{"theme": {"sign_text": "ACME"}, "layout": {"ref": ref}}]:
			var hud := WorldTheme.hud(office)
			_check(WorldTheme.kind_of(office) == "office" and WorldTheme.is_office(office)
				and WorldTheme.scene_path(office) == "res://app/office/office.tscn" and not (hud is WorldHud),
				"%s under the office's theme: the office, its scene and its HUD (%s, %s)" % [ref, office,
				WorldTheme.kind_of(office)])
			hud.free()
			_check(WorldTheme.layout_ref(office) == "default:studio"
				and WorldTheme.office_layout(office, ref) == "default:studio",
				"and the office draws its own studio, not %s (%s, %s)" % [ref, WorldTheme.layout_ref(office),
				WorldTheme.office_layout(office, ref)])
		for sport: String in ["soccer", "padel"]:
			var club := {"world": {"theme": sport}, "layout": {"ref": ref}}
			_check(WorldTheme.kind_of(club) == sport and WorldTheme.layout_ref(club) == WorldTheme.LAYOUTS[sport],
				"%s under the %s theme: the %s club on its own ground (%s)" % [ref, sport, sport, WorldTheme.layout_ref(club)])
		var school := {"world": {"theme": "school"}, "layout": {"ref": ref}}
		_check(WorldTheme.kind_of(school) == "school", "%s under the school's theme: the school" % ref)
	# the same layouts under other spellings of their pack's name: no pack's name (PackIndex.is_pack_id), so the
	# office draws its own studio and a club its own ground, as for a ref with no pack
	var wrong := PackedStringArray()
	var spelt := 0
	for base: String in refs:
		var parts := base.split(":", true, 1)
		for a: String in PACK_ALIASES + [parts[0][0].to_upper() + parts[0].substr(1), parts[0].to_upper()]:
			var ref := (a % parts[0] if a.contains("%s") else a) + ":" + parts[1]
			spelt += 1
			for office: Dictionary in [{"layout": {"ref": ref}}, {"world": {"theme": "office"}, "layout": {"ref": ref}}]:
				if WorldTheme.kind_of(office) != "office" or WorldTheme.layout_ref(office) != "default:studio" \
						or WorldTheme.office_layout(office, ref) != "default:studio":
					wrong.append("%s: %s, %s" % [JSON.stringify(office), WorldTheme.kind_of(office), WorldTheme.layout_ref(office)])
			for sport: String in ["soccer", "padel"]:
				var club := {"world": {"theme": sport}, "layout": {"ref": ref}}
				if WorldTheme.kind_of(club) != sport or WorldTheme.layout_ref(club) != WorldTheme.LAYOUTS[sport]:
					wrong.append("%s: %s, %s" % [JSON.stringify(club), WorldTheme.kind_of(club), WorldTheme.layout_ref(club)])
	_check(spelt > 0 and wrong.is_empty(), "%d other spellings of their packs' names: the office's studio, the clubs' own "
		% spelt + "grounds (%s)" % [wrong])
	var office := {"layout": {"ref": "default:studio"}}
	_check(WorldTheme.office_layout(office, "default:studio") == "default:studio"
		and WorldTheme.office_layout(office, "faraway:room") == "faraway:room",
		"any other layout stays the office's own (a pack on its way too)")
	if PackIndex.has_pack("school"):
		for school: Dictionary in [{"world": {"theme": "school"}}, {"theme": {"kind": "school"}}]:
			var hud := WorldTheme.hud(school)
			_check(WorldTheme.kind_of(school) == "school" and hud is SchoolHud
				and WorldTheme.scene_path(school) == "res://app/worlds/school/school_world.tscn",
				"the school's theme opens the classroom, with the school's HUD (%s)" % school)
			hud.free()
	_school_builds()
	for f in ["pack.json", "served.pck"]:   # the made-up pack's files (a mounted pack reads its .pck while it runs)
		DirAccess.remove_absolute(ProjectSettings.globalize_path(GATE_DIR.path_join(f)))
	DirAccess.remove_absolute(ProjectSettings.globalize_path(GATE_DIR))


## The classroom's chatter bubbles: SchoolWorld.first_free takes the first spot whose bubble is whole on screen and
## touches no one else's name, no other bubble and no HUD card, and whose tail runs under no bubble and no card;
## FloatText.say moves a bubble by its shift, with a tail down to its speaker, and without one puts it where it always
## did (every other world), with no tail, where say_box says.
func _school_bubbles() -> void:
	var screen := Rect2(0, 0, 400, 800)
	var here := Rect2(150, 300, 100, 30)
	var left := Rect2(100, 300, 100, 30)
	var right := Rect2(200, 300, 100, 30)
	var up := Rect2(150, 264, 100, 30)
	var spots: Array[Rect2] = [here, left, right, up]
	var none: Array[Rect2] = []
	var no_tails: Array[Rect2] = []
	_check(SchoolWorld.first_free(spots, no_tails, screen, {}, "me", none, none) == 0, "a free bubble stays over its speaker")
	_check(SchoolWorld.first_free(spots, no_tails, screen, {"me": here}, "me", none, none) == 0, "its speaker's own name is no bar")
	_check(SchoolWorld.first_free(spots, no_tails, screen, {"ana": Rect2(240, 310, 40, 20)}, "me", none, none) == 1,
		"over a classmate's name it moves half a bubble left")
	_check(SchoolWorld.first_free(spots, no_tails, screen, {"ana": Rect2(130, 320, 40, 20)}, "me", none, none) == 2,
		"then half right")
	var bubble: Array[Rect2] = [Rect2(80, 300 + 30 + SchoolWorld.BUBBLE_GAP - 1.0, 260, 20)]
	_check(SchoolWorld.first_free(spots, no_tails, screen, {}, "me", bubble, none) == 3,
		"a bubble just under it (closer than BUBBLE_GAP) sends it up")
	var card: Array[Rect2] = [Rect2(0, 296, 400, 20)]
	_check(SchoolWorld.first_free(spots, no_tails, screen, {}, "me", none, card) == 3, "so does a card of the HUD")
	var top: Array[Rect2] = [Rect2(150, -10, 100, 30), here]
	_check(SchoolWorld.first_free(top, no_tails, screen, {}, "me", none, none) == 1, "a spot not whole on screen is not free")
	var all: Array[Rect2] = [screen]
	_check(SchoolWorld.first_free(spots, no_tails, screen, {}, "me", none, all) == -1, "with no spot free, the line is not said")
	# a moved bubble's tail runs down to its speaker's name: under a classmate's name (it stays whole), never under a
	# card or another bubble
	var tails: Array[Rect2] = [Rect2(), Rect2(), Rect2(), Rect2(194, 294, 12, 40)]
	var between := {"ana": Rect2(170, 300, 60, 20)}
	_check(SchoolWorld.first_free(spots, tails, screen, between, "me", none, none) == 3,
		"one up, its tail passing under the classmate's name in between")
	var under_tail: Array[Rect2] = [Rect2(180, 322, 40, 10)]
	_check(SchoolWorld.first_free(spots, tails, screen, between, "me", none, under_tail) == -1,
		"not when its tail would run under a card")
	var tail_bubble: Array[Rect2] = [Rect2(185, 312, 30, 8)]
	_check(SchoolWorld.first_free(spots, tails, screen, between, "me", tail_bubble, none) == -1,
		"or under another bubble")
	# a bubble moved only sideways ends its tail beside its speaker's name (FloatText.tip_for), where the next name may
	# be: where that end is on another child's name (NAME_ROOM round it), the tail would seem to point at that child, so
	# the place is not taken and the next one is; an end on the speaker's own name, or clear of the others, is no bar
	var ends: Array[Vector2] = [Vector2.INF, Vector2(148, 345), Vector2(252, 345), Vector2.INF]
	var row := {"me": Rect2(150, 335, 100, 20), "ana": Rect2(240, 310, 40, 20)}   # ana's name: not there, not half right
	_check(SchoolWorld.first_free(spots, no_tails, screen, row, "me", none, none, ends) == 1,
		"half left, its tail's end clear of the other names")
	row["bo"] = Rect2(120, 335, 29, 20)   # the next name, touching the speaker's on the left
	_check(SchoolWorld.first_free(spots, no_tails, screen, row, "me", none, none) == 1
		and SchoolWorld.first_free(spots, no_tails, screen, row, "me", none, none, ends) == 3,
		"not where that end is on the next child's name: one up")
	var own_end: Array[Vector2] = [Vector2.INF, Vector2(160, 345), Vector2.INF, Vector2.INF]
	_check(SchoolWorld.first_free(spots, no_tails, screen, row, "me", none, none, own_end) == 1,
		"an end on the speaker's own name is no bar")
	_check(str(SchoolWorld.SPOTS) == str([Vector2.ZERO, Vector2(-0.5, 0), Vector2(0.5, 0), Vector2(0, -1), Vector2(0, -2)]),
		"the spots in turn: there, half a bubble left, half right, one up, two up (%s)" % [SchoolWorld.SPOTS])
	# FloatText: a bubble moved by its shift, and one without
	var vp := SubViewport.new()
	vp.size = Vector2i(400, 800)
	add_child(vp)
	var cam := Camera3D.new()
	vp.add_child(cam)
	cam.look_at_from_position(Vector3(0, 2.0, 6.0), Vector3(0, 1.0, 0))
	var layer := CanvasLayer.new()
	vp.add_child(layer)
	var ft := FloatText.new()
	layer.add_child(ft)
	var person := GDScript.new()   # a speaker with an id, as a character has
	person.source_code = "extends Node3D\nvar person_id := \"\"\n"
	person.reload()
	var a := Node3D.new()
	var b := Node3D.new()
	for n: Array in [[a, "ana"], [b, "bo"]]:
		(n[0] as Node3D).set_script(person)
		(n[0] as Node3D).set("person_id", n[1])
		vp.add_child(n[0])
	await get_tree().process_frame
	var shift := Vector2(-40, -36)
	var plain := ft.say_box(a, "Hello!", 1.0)
	var moved := ft.say_box(b, "Hello!", 1.0, shift)
	_check(plain.has_area() and moved.size == plain.size and _near_px(moved.position, plain.position + shift),
		"say_box: the bubble's box, moved by the shift (%s, %s)" % [plain, moved])
	ft.say(a, "Hello!", 5.0, 1.0)
	_check(layer.find_child("BubbleTails", true, false) == null,
		"a bubble that is not moved has no tail (the office, which moves none, has no tails' node)")
	ft.say(b, "Hello!", 5.0, 1.0, shift)
	var tails_node := ft.get_node_or_null("BubbleTails")
	_check(tails_node != null and tails_node.get_index() == 0, "a moved one has, drawn under the bubbles")
	var said := ft.say_rects()
	_check(said.size() == 2 and _near_px(said[0].position, plain.position) and _near_px(said[1].position, moved.position),
		"say_rects: a bubble said this frame, where it will go (%s)" % [said])
	var first_tail := ft.tail_rects()
	_check(first_tail.size() == 1 and first_tail[0] == FloatText.tail_box(moved, ft.say_tip(b, 1.0, moved)),
		"tail_rects: its tail too (%s)" % [first_tail])
	var but_ana := ft.say_rects("ana")
	_check(but_ana.size() == 1 and _near_px(but_ana[0].position, moved.position),
		"say_rects leaves out the speaker named (their bubble gives way to their next)")
	for i in 3:
		await get_tree().process_frame
	var nodes: Array[Control] = []
	for it: Dictionary in ft._items:
		nodes.append(it["node"])
	_check(nodes.size() == 2 and _near_px(ft.get_global_rect().position + nodes[0].position, plain.position),
		"a bubble without a shift sits where say_box says, over its speaker as before (%s)" % [nodes[0].position if nodes.size() > 0 else Vector2.INF])
	_check(nodes.size() == 2 and _near_px(nodes[1].position, nodes[0].position + shift), "a bubble with one is moved by it")
	said = ft.say_rects()
	_check(said.size() == 2 and said[0] == Rect2(ft.get_global_rect().position + nodes[0].position, nodes[0].size)
		and said[1] == Rect2(ft.get_global_rect().position + nodes[1].position, nodes[1].size),
		"say_rects: the bubbles where they show")
	var tip := ft.say_tip(b, 1.0, said[1])
	var tail := ft.tail_rects()
	_check(tail.size() == 1 and said.size() == 2 and _near_px(Vector2(tail[0].end.x, tail[0].end.y), tip)
		and absf(tail[0].position.y - said[1].end.y) < 0.5 and tail[0].position.x >= said[1].position.x
		and tip.y > said[1].end.y, "the tail runs from the moved bubble's bottom down to its speaker (%s, %s)" % [tail, tip])
	_check(ft.tail_rects("bo").is_empty(), "tail_rects leaves out the speaker named")
	var poly := FloatText.tail_of(Rect2(100, 100, 120, 30), Vector2(160, 200))
	_check(poly == PackedVector2Array([Vector2(154, 124), Vector2(166, 124), Vector2(160, 200)])
		and FloatText.tail_of(Rect2(100, 100, 120, 30), Vector2(400, 200))[1].x == 220 - FloatText.TAIL_INSET
		and FloatText.tail_of(Rect2(100, 100, 120, 30), Vector2(160, 120)).is_empty(),
		"tail_of: a narrow triangle from under the bubble to the tip, clear of its round corners (%s)" % poly)
	# where a moved bubble's tail points (FloatText.tip_for), for a speaker whose 60 x 20 name pill sits on (160, 200):
	# just over the name's middle for a bubble well over it; beside the name, half way down it, on the bubble's side,
	# for a bubble moved only sideways (its bottom 6 px over the name), so its tail runs down far enough to see
	var sp := Vector2(160, 200)
	var pill := Vector2(60, 20)
	var to_right := Rect2(163, 144, 120, 30)   # half a bubble right: its bottom 6 px over the name, its edge 3 px past
	var to_left := Rect2(37, 144, 120, 30)     # half left
	var right_tip := FloatText.tip_for(to_right, sp, pill)
	_check(FloatText.tip_for(Rect2(100, 100, 120, 30), sp, pill) == Vector2(160, 178)
		and FloatText.tip_for(Rect2(), sp, pill) == Vector2(160, 178)
		and right_tip == Vector2(192, 190) and FloatText.tip_for(to_left, sp, pill) == Vector2(128, 190),
		"tip_for: over the name for a bubble well over it, beside it for one moved only sideways (%s)" % right_tip)
	var side_tail := FloatText.tail_box(to_right, right_tip)
	_check(side_tail.size.y >= FloatText.TAIL_MIN and side_tail.position.y == to_right.end.y
		and absf(side_tail.get_center().x - right_tip.x) < 0.5,
		"and that bubble's tail runs straight down beside the name, %.0f px (%s)" % [side_tail.size.y, side_tail])
	vp.queue_free()


## Two points on screen at most a pixel and a half apart (a bubble's place is rounded to whole pixels).
static func _near_px(p: Vector2, q: Vector2) -> bool:
	return p.distance_to(q) <= 1.5


## The school opens only in a build with its feature (FeatureGate.FEATURE_ONLY): a build from a preset meant to have
## it, and the project run from source, as here. In a build without it (every build for everyone) the school's theme,
## in any of its shapes, reads as the office's, as a theme the app does not know: a changed server or a proxy that
## sends it shows the office, and --world=school the office's demo. Only there do the class's people show, and only
## by their pack's own name: any other spelling of a pack's name names no pack (PackIndex.is_pack_id).
func _school_builds() -> void:
	_check(FeatureGate.FEATURE_ONLY == ["school"] and OS.has_feature("editor")
		and WorldTheme.features_here == PackedStringArray(["school"]),
		"from source the build has the school's feature (%s)" % WorldTheme.features_here)
	var forms: Array[Dictionary] = [{"world": {"theme": "school"}}, {"theme": "school"}, {"theme": {"kind": " School "}},
		{"world": {"theme": "SCHOOL"}}]
	var kept := WorldTheme.features_here
	WorldTheme.features_here = PackedStringArray()   # a build without the feature
	_check(FeatureGate.features_here.is_empty() and not FeatureGate.opens("school"),
		"WorldTheme.features_here is FeatureGate's: a test's build is the whole app's, PackStore's too")
	_check(not WorldTheme.opens("school") and WorldTheme.opens("office") and WorldTheme.opens("soccer")
		and WorldTheme.opens("padel"), "a build without the school's feature opens every world but the school")
	for office: Dictionary in forms:
		var hud := WorldTheme.hud(office)
		_check(WorldTheme.theme_of(office) == "office" and WorldTheme.kind_of(office) == "office"
			and WorldTheme.layout_ref(office) == "default:studio"
			and WorldTheme.scene_path(office) == "res://app/office/office.tscn" and not (hud is WorldHud),
			"in a build without the school's feature, %s is the office, its studio, scene and HUD" % [office])
		hud.free()
	# a hosted classroom's feed (its server names the classroom's layout and its teacher: docs/worlds.md) is the office
	# in its own studio, also where the classroom's pack is not in the build to tell, as in a build for everyone
	# ("faraway" stands for it here, where the project's own school pack is)
	for ref: String in ["school:classroom", "faraway:classroom"]:
		var hosted := {"world": {"theme": "school", "teacher": "ms_rose", "activity": false}, "layout": {"ref": ref}}
		_check(WorldTheme.shut_world(hosted) and WorldTheme.kind_of(hosted) == "office"
			and WorldTheme.layout_ref(hosted) == "default:studio" and WorldTheme.office_layout(hosted, ref) == "default:studio",
			"in a build without the school's feature, a hosted classroom (layout %s) is the office in its own studio (%s, %s)"
			% [ref, WorldTheme.layout_ref(hosted), WorldTheme.office_layout(hosted, ref)])
	for other: Dictionary in [{"layout": {"ref": "faraway:room"}}, {"world": {"theme": "padel"}, "layout": {"ref": "faraway:room"}}]:
		_check(not WorldTheme.shut_world(other) and WorldTheme.office_layout(other, "faraway:room") == "faraway:room",
			"a world this build opens keeps a layout whose pack is on its way (%s)" % [other])
	_check(WorldTheme.theme_of({"theme": "a-world-this-app-does-not-know"}) == "office",
		"as a theme the app does not know")
	_check(WorldTheme.demo_feed({"world": "school"}, OFFICE_DEMO) == OFFICE_DEMO
		and WorldTheme.demo_feed({"world": "soccer"}, OFFICE_DEMO) == SOCCER_DEMO,
		"and --world=school opens the office's demo (--world=soccer the soccer club's)")
	WorldTheme.features_here = kept   # a build with it
	for office: Dictionary in forms:
		_check(WorldTheme.theme_of(office) == "school" and WorldTheme.kind_of(office) == "school",
			"in a build with the school's feature, %s is the school" % [office])
	var classroom := {"world": {"theme": "school", "teacher": "ms_rose", "activity": false}, "layout": {"ref": "school:classroom"}}
	_check(not WorldTheme.shut_world(classroom) and WorldTheme.kind_of(classroom) == "school"
		and WorldTheme.scene_path(classroom) == "res://app/worlds/school/school_world.tscn"
		and (WorldTheme.layout_ref(classroom) == "school:classroom" or not PackIndex.has_pack("school")),
		"and a hosted classroom is the classroom (%s)" % WorldTheme.layout_ref(classroom))
	var school_demo := String(WorldTheme.DEMOS["school"])
	_check(WorldTheme.demo_feed({"world": "school"}, OFFICE_DEMO) == (school_demo if FileAccess.file_exists(school_demo)
		else OFFICE_DEMO), "and --world=school opens the school's demo where the build has it")
	# which builds have the feature (FeatureGate.features_of): those whose preset gives it (the internal and the test
	# builds), and the editor's binary on the project's own files; not the editor's binary running an exported build,
	# whose pack holds project.binary, not project.godot, and which reads an override.cfg beside it (so not even a
	# build with the feature). A file beside an app (override.cfg) cannot add it.
	for c: Array in [
			[["editor", "macos"], true, ["school"], "the project run from source"],
			[["editor", "macos"], false, [], "the editor's binary running a build for everyone (--main-pack)"],
			[["editor", "macos", "school"], false, [], "the editor's binary running a build with the feature, or one"
				+ " whose override.cfg adds it"],
			[["template", "release", "macos", "school"], false, ["school"], "an internal build (macOS private bench)"],
			[["template", "release", "android", "school"], false, ["school"], "an internal build (Android school)"],
			[["template", "debug", "android", "on_device_tests", "school"], false, ["school"], "a test build"],
			[["template", "release", "macos"], false, [], "a build for everyone"],
			[["template", "release", "web"], true, [], "a build for everyone, even beside the project's files"]]:
		var got := FeatureGate.features_of(_features(c[0]), c[1])
		_check(got == PackedStringArray(c[2]), "%s opens %s (%s)" % [c[3], c[2], got])
	_check(FileAccess.file_exists("res://project.godot")
		and WorldTheme.features_here == FeatureGate.features_of(Callable(OS, "has_feature"), true),
		"here the project runs from its own files (res://project.godot)")
	_check(ProjectSettings.get_setting("application/config/disable_project_settings_override.template", false) == true
		and ProjectSettings.get_setting("application/config/disable_project_settings_override", false) == false
		and not FileAccess.file_exists("res://override.cfg"),
		"an exported build ignores an override.cfg (_custom_features in one beside an app adds no feature); the"
		+ " editor's binary keeps the scene and script a run names (as here); and the project has none")
	# the class's people show only in a build that opens the school (FeatureGate.FEATURE_CASTS): in a build without it,
	# a person or a bot whose character is a classmate (a server that serves the class's pack could send one) gets the
	# world's stand-in, as for a character that is not here, in every world (each looks a cast up in
	# WorldTheme.cast_def): the office, the padel view, a match's cast, a club's bot. A pack's name counts only as a
	# plain pack id (PackIndex.is_pack_id): the class's pack under any other spelling names no pack, in any build.
	_check(FeatureGate.FEATURE_CASTS == {"classmates": "school"}, "the class's people are the school's")
	var refs: Array[String] = ["classmates:student-star"]
	for a: String in PACK_ALIASES:
		refs.append((a % "classmates") + ":student-star")
	for a: String in CLASS_LOOKALIKES:
		refs.append(a + ":student-star")
	var before: Dictionary = Feed.snapshot.duplicate(true)
	var snap: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(OFFICE_DEMO))
	for i in refs.size():   # a person for each, so the padel view finds them in the feed
		(snap["people"] as Array).append({"id": "zz-star-%d" % i, "name": "Star %d" % i,
			"avatar": {"name": "Star %d" % i, "cast": refs[i]}})
	Feed.apply_snapshot(snap)
	var office_node := Office.new()
	var club := ClubMatch.new()
	var holder := Node3D.new()
	add_child(holder)
	var class_here := PackIndex.has_pack("classmates")
	if not class_here:
		print("test_worlds: the classmates pack is not here (the open mirror leaves it out): no classmate checked")
	for open: bool in [false, true]:
		WorldTheme.features_here = kept if open else PackedStringArray()
		if not open:
			_check(not FeatureGate.shows_cast("classmates") and FeatureGate.shows_cast(Office.STAND_IN_PACK)
				and FeatureGate.shows_cast("athletes") and WorldTheme.cast_def("classmates", "student-star").is_empty(),
				"in a build without the school's feature, the class's pack shows no one")
		else:
			_check(FeatureGate.shows_cast("classmates"), "in a build with it, it does")
		var wrong := PackedStringArray()
		for i in refs.size():
			var ref := refs[i]
			var pack := ref.left(ref.rfind(":"))
			var stood_in := {}
			var job := office_node._job_for(Feed.person("zz-star-%d" % i), stood_in)
			var pv := PadelView.make_character("zz-star-%d" % i, null, holder)
			var kick := SoccerMatchView.make_cast(ref, "zz-kick", "Kick", holder)
			var bot := club._make_bot("bot:zz", {"cast": ref}, holder)
			var made: Array[String] = ["%s:%s" % [job.get("pack", ""), (job.get("def", {}) as Dictionary).get("id", "")]]
			for c: OfficeCharacter in [pv, kick, bot]:
				made.append("%s:%s" % [c.pack_dir.get_file(), c.def.get("id", "")] if c != null else "none")
			var classmate := i == 0 and open and class_here
			var ok := made.all(func(m: String) -> bool: return m == "classmates:student-star") if classmate \
				else made.all(func(m: String) -> bool: return m.begins_with("default:bot-")) and stood_in.has(pack)
			if i > 0:   # another spelling: no pack, whatever the build
				ok = ok and PackIndex.pack_dir(pack).is_empty() and not PackIndex.has_pack(pack) \
					and PackIndex.manifest(pack).is_empty() and PackIndex.character(pack, "student-star").is_empty()
			if not ok:
				wrong.append("%s: %s" % [JSON.stringify(ref), made])
			for c: Node in holder.get_children():
				c.free()
		var own := "gives the classmate" if open and class_here else "gets each world's stand-in"
		_check(wrong.is_empty(), ("in a build %s the school's feature, the class's pack by its own name %s, and by any "
			+ "of %d other spellings each world's stand-in, as a pack that is not here, in the office, the padel view, a "
			+ "match and a club (%s)") % ["with" if open else "without", own, refs.size() - 1, wrong])
	WorldTheme.features_here = kept
	office_node.free()
	club.free()
	holder.free()
	Feed.apply_snapshot(before)
	# a pack this app holds, under its own name and under no other: the stand-ins' own pack and the soccer club's
	for id: String in ["default", "soccer"]:
		var others := PackedStringArray()
		for a: String in PACK_ALIASES + ["Default" if id == "default" else "Soccer"]:
			var name := a % id if a.contains("%s") else a
			if not PackIndex.pack_dir(name).is_empty() or PackIndex.has_pack(name):
				others.append(JSON.stringify(name))
		_check(PackIndex.has_pack(id) and PackIndex.pack_dir(id) == "res://packs/" + id and others.is_empty(),
			"the %s pack: here under its own name only (%s)" % [id, others])
	_check(not PackIndex.is_pack_id(PackIndex.LINKED) and PackIndex.pack_dir(PackIndex.LINKED).is_empty(),
		"and \"%s\", the folder of the packs linked in locally, is no pack's name" % PackIndex.LINKED)


## OS.has_feature as a build with exactly these features answers it.
static func _features(names: Array) -> Callable:
	return func(f: String) -> bool: return names.has(f)


## Mounts a made-up pack, as PackStore mounts one a server serves (a .pck under res://packs/<id>), whose one layout
## names the school as its world; its id, or "" when it could not be mounted. Its files stay in GATE_DIR until the
## checks are done.
func _mount_served_pack() -> String:
	var id := "zz_served_school"
	if PackIndex.has_pack(id):
		return id
	var dir := GATE_DIR
	DirAccess.make_dir_recursive_absolute(dir)
	var src := dir.path_join("pack.json")
	var f := FileAccess.open(src, FileAccess.WRITE)
	f.store_string(JSON.stringify({"spec": "agent-office-pack/0.1", "id": id, "name": "A served classroom",
		"version": "0.1.0", "layouts": [{"id": "room", "name": "Room", "world": "school", "floors": []}]}))
	f.close()
	var pck := dir.path_join("served.pck")
	var packer := PCKPacker.new()
	var ok := packer.pck_start(pck) == OK and packer.add_file("res://packs/%s/pack.json" % id, src) == OK \
		and packer.flush() == OK and ProjectSettings.load_resource_pack(pck, false)
	PackIndex.forget(id)
	return id if ok and PackIndex.has_pack(id) else ""


# --- the soccer pack's ground ----------------------------------------------------------------------------------------

func _ground() -> void:
	_check(PackIndex.has_pack("soccer"), "the app holds the soccer pack")
	var l := PackIndex.layout("soccer", "soccer_stadium")
	_check(String(l.get("world", "")) == "soccer", "the layout names its world")
	var dir := PackIndex.pack_dir("soccer")
	var floors: Array = l.get("floors", [])
	_check(floors.size() == 1 and ResourceLoader.exists(dir.path_join(String(floors[0].get("scene", "")))),
		"its one floor scene is there")
	var ground := (load(dir.path_join(String(floors[0].get("scene", "")))) as PackedScene).instantiate()
	var lm := ground.find_child("LightmapGI", true, false) as LightmapGI
	_check(lm != null and lm.light_data != null and lm.get_meta("evening_data", null) is LightmapGIData,
		"its light is baked, by day and in the evening")
	var basis := lm != null
	for d: Variant in ([lm.light_data, lm.get_meta("evening_data", null)] if lm != null else []):
		var texs: Array = (d as LightmapGIData).lightmap_textures if d is LightmapGIData else []
		basis = basis and not texs.is_empty() and texs.all(func(t: Variant) -> bool:
			var cfg := ConfigFile.new()
			return t is TextureLayered and cfg.load((t as Resource).resource_path + ".import") == OK \
				and int(cfg.get_value("params", "compress/mode", -1)) == 4)
	_check(basis, "its lightmaps are Basis Universal HDR: the GPU's own compressed HDR format at load, or RGBE9995 on a "
		+ "GPU without one (a lightmap compressed at import becomes half floats there)")
	# the faces the turf draws over in every build (PitchTurf.dress) keep only what the bake reads, their colour and
	# its grain: any other map would load and never draw
	var under := 0
	var hidden := PackedStringArray()
	for mi: MeshInstance3D in ground.find_children("*", "MeshInstance3D", true, false):
		for s in (mi.mesh.get_surface_count() if mi.mesh != null else 0):
			var m := mi.mesh.surface_get_material(s) as BaseMaterial3D
			if m == null or not m.resource_name in PitchTurf.GRASS + PitchTurf.LINES:
				continue
			under += 1
			for t in BaseMaterial3D.TEXTURE_MAX:
				var tex := m.get_texture(t as BaseMaterial3D.TextureParam)
				if t != BaseMaterial3D.TEXTURE_ALBEDO and tex != null:
					hidden.append("%s: %s" % [m.resource_name, tex.resource_path.get_file()])
	_check(under >= 3 and hidden.is_empty(),
		"the faces under the turf (%d) carry no map that never draws (%s)" % [under, ", ".join(hidden)])
	var heads := ground.find_child("LampHeads", true, false) as GeometryInstance3D
	_check(heads != null and heads.cast_shadow == GeometryInstance3D.SHADOW_CASTING_SETTING_OFF,
		"the floodlights' heads cast no shadow on the pitch")
	ground.free()
	var groups := {}
	var ids := {}
	var orders := {}
	for st: Dictionary in l.get("seats", []):
		groups[String(st.get("group", ""))] = int(groups.get(String(st.get("group", "")), 0)) + 1
		ids[String(st["id"])] = true
		if st.has("fill_order"):
			orders[int(st["fill_order"])] = true
	_check(ids.size() == (l["seats"] as Array).size(), "seat ids are unique")
	_check(int(groups.get("stands", 0)) >= 60 and int(groups.get("bench_home", 0)) == 5 and int(groups.get("bench_away", 0)) == 5
		and int(groups.get("warmup", 0)) >= 8 and int(groups.get("clubhouse", 0)) >= 8, "seats in each group (got %s)" % groups)
	_check(orders.size() == int(groups.get("stands", 0)) and orders.has(0) and orders.has(orders.size() - 1),
		"the stands' seats are handed out in one order, from 0")
	var purposes := {}
	for r: Dictionary in l.get("rooms", []):
		purposes[String(r.get("purpose", ""))] = true
	for p in ["pitch", "stands", "bench", "warmup", "clubhouse", "shop", "board"]:
		_check(purposes.has(p), "a room for %s" % p)
	var signs := {}
	for sg: Dictionary in l.get("signs", []):
		signs[String(sg.get("kind", ""))] = true
	_check(signs.has("scoreboard") and signs.has("club_name"), "the scoreboard's and the clubhouse's signs")
	var cams := {}
	for c: Dictionary in l.get("cameras", []):
		cams[String(c.get("id", ""))] = String(c.get("view", ""))
	for id in ["default", "phone", "tv", "tv_tall", "broadcast"]:
		_check(cams.has(id), "a camera %s" % id)
	_check(cams.get("broadcast", "") == "broadcast" and cams.get("default", "") == "overview", "the views are named")
	var area := SoccerWorld.read_area(l)
	_check(area["size"] == Vector2(30, 20) and String(area["camera"]) == "broadcast", "the match area: 30 x 20 m")
	# routes: from the far walkway to every seat, through the graph
	var nav := OfficeNav.for_layout(l, dir)
	_check(not nav.is_empty(), "the ground has walking routes")
	var start := nav.point("walk_0.0")
	var lost := PackedStringArray()
	for st: Dictionary in l.get("seats", []):
		var p: Array = st["position"]
		var to := Vector3(p[0], p[1], p[2])
		var path := nav.route(start, to)
		if path.size() < 2 or path[path.size() - 1].distance_to(to) > 0.05:
			lost.append(String(st["id"]))
	_check(lost.is_empty(), "a route to every seat (none to %s)" % ", ".join(lost))


## The school's classroom (packs/school, client/tools/build_classroom.gd): its one scene, its light baked by day and in
## the evening, with few shaders (a phone compiles each at its first start: the soccer ground's 26 surface types made
## that slow), its seats in their groups (a desk for each child and the teacher's, the reading corner and the bunny,
## the rug and the art corner), rooms for the whiteboard and the shop, its cameras (a phone opens on the desks, the
## whole room one tap away; a computer on the whole room), and a walking route from the middle of the room to every seat.
func _classroom() -> void:
	if not PackIndex.has_pack("school"):
		print("test_worlds: the school pack is not here (the open mirror leaves it out): the classroom not checked")
		return
	var l := PackIndex.layout("school", "classroom")
	var dir := PackIndex.pack_dir("school")
	var floors: Array = l.get("floors", [])
	_check(floors.size() == 1 and ResourceLoader.exists(dir.path_join(String(floors[0].get("scene", "")))),
		"the classroom's one scene is there")
	if floors.size() != 1:
		return
	var room := (load(dir.path_join(String(floors[0].get("scene", "")))) as PackedScene).instantiate()
	var lm := room.find_child("LightmapGI", true, false) as LightmapGI
	_check(lm != null and lm.light_data != null and lm.get_meta("evening_data", null) is LightmapGIData,
		"its light is baked, by day and in the evening")
	# the shaders a phone compiles: one for each mix of a material's maps, flags, features and modes
	var mats := {}
	var variants := {}
	for mi: MeshInstance3D in room.find_children("*", "MeshInstance3D", true, false):
		for i in (mi.mesh.get_surface_count() if mi.mesh != null else 0):
			var m := mi.get_active_material(i) as BaseMaterial3D
			if m != null:
				mats[m] = true
				variants[_shader_key(m)] = true
	_check(mats.size() >= 10 and variants.size() <= 12,
		"few shaders for a phone to compile at its first start: %d materials, %d shaders" % [mats.size(), variants.size()])
	room.free()
	var groups := {}
	var ids := {}
	for st: Dictionary in l.get("seats", []):
		groups[String(st.get("group", ""))] = int(groups.get(String(st.get("group", "")), 0)) + 1
		ids[String(st["id"])] = true
	_check(ids.size() == (l["seats"] as Array).size(), "the classroom's seat ids are unique")
	var desks := ids.keys().filter(func(id: String) -> bool: return id.begins_with("desk_"))
	_check(desks.size() == 12 and ids.has("teacher_desk") and int(groups.get("stands", 0)) == 13
		and int(groups.get("clubhouse", 0)) >= 4 and int(groups.get("warmup", 0)) >= 6,
		"a desk for each of 12 children and the teacher's, the reading corner and the bunny, the rug and the art corner (%s)" % groups)
	var purposes := {}
	for r: Dictionary in l.get("rooms", []):
		purposes[String(r.get("purpose", ""))] = true
	for p in ["desks", "teacher", "board", "shop", "reading", "rug"]:
		_check(purposes.has(p), "a room for %s" % p)
	var cams := {}
	for c: Dictionary in l.get("cameras", []):
		cams[String(c.get("id", ""))] = true
	for id in ["default", "phone", "tv", "tv_tall", "desks", "desks_phone", "desks_side", "reading", "reading_phone",
			"whiteboard", "whiteboard_phone"]:
		_check(cams.has(id), "a camera %s" % id)
	var at := {}
	for c: Dictionary in l.get("cameras", []):
		var t: Array = c.get("target", [0, 0, 0])
		at[String(c.get("id", ""))] = Vector3(t[0], t[1], t[2])
	for sc: Array in [[Vector2i(390, 844), "desks", ["desks", "default", "reading", "whiteboard"], false, "desks_phone"],
			[Vector2i(844, 390), "desks", ["desks", "default", "reading", "whiteboard"], true, "desks_side"],
			[Vector2i(844, 390), "default", ["default", "desks", "reading", "whiteboard"], false, "default"],
			[Vector2i(1600, 900), "default", ["default", "desks", "reading", "whiteboard"], false, "default"]]:
		Layout.force(sc[3], true)   # a phone held sideways; else a window as wide
		var vp := SubViewport.new()
		vp.size = sc[0]
		add_child(vp)
		var cam := WorldCamera.new()
		var lens := Camera3D.new()
		lens.name = "Camera3D"
		cam.add_child(lens)
		vp.add_child(cam)
		var ground := Node3D.new()
		vp.add_child(ground)
		cam.setup(l, ground)
		var first := cam.view_id
		var order := Array(cam.views)
		var framed: bool = cam._tgt.is_equal_approx(at.get(sc[4], Vector3.INF))
		cam.next_view()
		_check(first == sc[1] and framed and order == sc[2] and cam.view_id == order[1],
			"a %s%s screen opens in %s (the camera %s), then %s (%s, %s)" % [sc[0], " phone" if sc[3] else "",
			cam.view_name(sc[1]), sc[4], cam.view_name(order[1]), first, order])
		vp.free()
	Layout.force(false)
	var nav := OfficeNav.for_layout(l, dir)
	_check(nav != null and not nav.is_empty(), "the classroom has walking routes")
	if nav == null or nav.is_empty():
		return
	var start := Vector3.INF   # the middle of the room
	for id in nav.points("g_"):
		if start == Vector3.INF or nav.point(id).length() < start.length():
			start = nav.point(id)
	var lost := PackedStringArray()
	for st: Dictionary in l.get("seats", []):
		var p: Array = st["position"]
		var to := Vector3(p[0], p[1], p[2])
		var path := nav.route(start, to)
		if path.size() < 2 or path[path.size() - 1].distance_to(to) > 0.05:
			lost.append(String(st["id"]))
	_check(start != Vector3.INF and lost.is_empty(), "a route from the middle of the room to every seat (none to %s)"
		% ", ".join(lost))


## What makes a material's shader its own: its class, maps, flags, features and modes (BaseMaterial3D makes one
## shader for each mix).
static func _shader_key(m: BaseMaterial3D) -> String:
	var tex := []
	for t in BaseMaterial3D.TEXTURE_MAX:
		if m.get_texture(t as BaseMaterial3D.TextureParam) != null:
			tex.append(t)
	var flags := []
	for f in BaseMaterial3D.FLAG_MAX:
		if m.get_flag(f as BaseMaterial3D.Flags):
			flags.append(f)
	var feats := []
	for f in BaseMaterial3D.FEATURE_MAX:
		if m.get_feature(f as BaseMaterial3D.Feature):
			feats.append(f)
	return "%s %s %s %s %d %d %d %d" % [m.get_class(), tex, flags, feats, m.transparency, m.shading_mode, m.blend_mode,
		m.cull_mode]


# --- what the builds ship ----------------------------------------------------------------------------------------

## Every build leaves out what only the builders read: the sport packs' pictures that nothing uses at run time, the
## CC0 sets' (assets/textures) and the grounds' drawn ones (the soccer pack's stadium/textures, the padel pack's
## club/textures), and the soccer pack's base CC0 materials (packs/soccer/materials), which the ground's builder copies
## into the stadium's own. A picture is used when a scene or a resource of its pack (not a base material) or of the app
## uses it, or when the app's code names it (its res:// path, or the start of its name in its folder, as the turf's).
## And each build ships every file that a resource it ships uses: every resource, model, shader and script of every
## pack (not the private one) and of the app.
func _builds() -> void:
	var app: Array[String] = []
	_files_under("res://app", app)
	var unused: Array[String] = []
	for pack: String in ["res://packs/soccer", "res://packs/padel", "res://packs/school"]:
		if not DirAccess.dir_exists_absolute(pack):
			continue   # the school's, in the open mirror (it leaves the school out)
		var drawn := pack.path_join({"soccer": "stadium/textures/", "padel": "club/textures/", "school": "classroom/textures/"}[
			pack.get_file()])
		var files: Array[String] = []
		_files_under(pack, files)
		var used := {}
		for f in files:
			if f.get_extension() in RESOURCES and not f.begins_with(pack + "/materials/"):
				for p in _uses(f):
					used[p] = true
		var named := RegEx.create_from_string(pack + "/[A-Za-z0-9_./-]+")
		for f in app:
			if f.get_extension() in RESOURCES:
				for p in _uses(f):
					used[p] = true
			elif f.get_extension() == "gd":
				for m in named.search_all(FileAccess.get_file_as_string(f)):
					used[m.get_string()] = true
		for f in files:
			if f.get_extension().to_lower() in ["png", "jpg", "jpeg", "webp", "exr", "hdr"] \
					and (f.begins_with(pack + "/assets/textures/") or f.begins_with(drawn)) \
					and not used.keys().any(func(u: String) -> bool: return f.begins_with(u) and f.get_base_dir() == u.get_base_dir()):
				unused.append(f)
			elif f.begins_with(pack + "/materials/") and not used.has(f):
				unused.append(f)   # the base materials, which the ground's builder copies into the stadium's own
	# the padel club's builder draws its grains from three CC0 colour maps (the painted steel's, linen's and Grass005's)
	var padel := unused.filter(func(f: String) -> bool: return f.begins_with("res://packs/padel/")).map(
		func(f: String) -> String: return f.get_file())
	padel.sort()
	_check(padel == ["blue_metal_plate_diff_1k.jpg", "grass005_diff_1k.jpg", "rough_linen_diff_1k.jpg"],
		"the padel pack's pictures only its builder reads: the colour maps it draws its grains from (%s)" % [padel])
	# the classroom's builder draws its floor from the default pack's parquet colour map (SchoolArt.floor_colour), and
	# takes that pack's own files for its other shared sets (build_classroom.gd's FROM_DEFAULT): no copies
	var school := unused.filter(func(f: String) -> bool: return f.begins_with("res://packs/school/")).map(
		func(f: String) -> String: return f.get_file())
	_check(school.is_empty(), "the school pack has no picture only its builder reads (%s)" % [school])
	var copies := PackedStringArray()
	if PackIndex.has_pack("school"):
		for f in DirAccess.get_directories_at("res://packs/school/assets/textures"):
			if f != "plywood" and DirAccess.dir_exists_absolute("res://packs/default/assets/textures".path_join(f)):
				copies.append(f)
	_check(copies.is_empty(), "nor a copy of the default pack's CC0 sets but the plywood, which the web build leaves out "
		+ "of the default pack (%s)" % [copies])
	# every resource of every pack (not the private one) and of the app, with the files it uses
	var everything: Array[String] = []
	_files_under("res://app", everything)
	for d in DirAccess.get_directories_at("res://packs"):
		if d != "private":
			_files_under("res://packs".path_join(d), everything)
	var uses := {}
	for f in everything:
		if f.get_extension() in WALKED:
			uses[f] = _uses(f)
	# every preset, the owner's builds with the school too (CI checks the school in a browser in the Web school build,
	# client-builds.yml)
	var presets := _presets()
	var builds := presets.size()
	var shipped := PackedStringArray()
	var broken := PackedStringArray()
	for n: String in presets:
		var out: PackedStringArray = presets[n]
		for f in unused:
			if not _left_out(f, out):
				shipped.append("%s (%s)" % [f.get_file(), n])
		for f: String in uses:
			if not _left_out(f, out):
				for p: String in uses[f]:
					if _left_out(p, out):
						broken.append("%s needs %s (%s)" % [f.trim_prefix("res://"), p.trim_prefix("res://"), n])
	_check(builds == 13 and unused.size() >= 17, "the thirteen builds, and the files only the builders read (%d)" % unused.size())
	_check(shipped.is_empty(), "every build leaves those out (shipped: %s)" % ", ".join(shipped))
	_check(uses.size() > 400 and broken.is_empty(),
		"and every resource a build ships, of any pack or the app (%d), has the files it uses (%s)" % [uses.size(), ", ".join(broken)])


## The bake (addons/office_tools/plugin.gd) stores every texture of a Basis lightmap as Basis Universal HDR: a bake
## split into several textures (<name>_0.exr, <name>_1.exr, which the engine imports in its default mode) gets each
## one set, and the import written ahead for the one texture it then did not write goes.
func _basis_split() -> void:
	var dir := "user://basis_split"
	DirAccess.make_dir_recursive_absolute(dir)
	var paths := PackedStringArray()
	for i in 2:
		paths.append(dir.path_join("lm_%d.exr" % i))
		var cfg := ConfigFile.new()
		cfg.set_value("params", "compress/mode", 2)
		cfg.save(paths[i] + ".import")
	var single := dir.path_join("lm.exr")
	var ahead := ConfigFile.new()
	ahead.set_value("params", "compress/mode", 4)
	ahead.save(single + ".import")
	var tools := load("res://addons/office_tools/plugin.gd")
	var again: PackedStringArray = tools._basis_imports(paths, single)
	var modes := []
	for p in paths:
		var cfg := ConfigFile.new()
		cfg.load(p + ".import")
		modes.append(int(cfg.get_value("params", "compress/mode", -1)))
	_check(again == paths and modes == [4, 4] and not FileAccess.file_exists(single + ".import"),
		"a bake split in two lightmap textures: each set to Basis, the import written ahead removed (%s, %s)" % [again, modes])
	_check((tools._basis_imports(paths, single) as PackedStringArray).is_empty(), "and the next time, nothing to import again")
	for p in paths:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(p + ".import"))
	DirAccess.remove_absolute(ProjectSettings.globalize_path(dir))


const RESOURCES := ["tscn", "tres", "res", "lmbake"]
## The files whose uses the builds test walks: resources, the models the app loads as scenes, shaders and scripts.
const WALKED := ["tscn", "tres", "res", "scn", "lmbake", "glb", "gltf", "gdshader", "gdshaderinc", "gd"]


static func _files_under(dir: String, out: Array[String]) -> void:
	for d in DirAccess.get_directories_at(dir):
		if not d.begins_with("."):
			_files_under(dir.path_join(d), out)
	for f in DirAccess.get_files_at(dir):
		out.append(dir.path_join(f))


## The files a resource uses (its dependencies' paths).
static func _uses(path: String) -> PackedStringArray:
	var out := PackedStringArray()
	for dep in ResourceLoader.get_dependencies(path):
		var p := dep.get_slice("::", dep.get_slice_count("::") - 1)
		if p.begins_with("uid://"):
			p = ResourceUID.get_id_path(ResourceUID.text_to_id(p))
		out.append(p)
	return out


## Each export preset's name: its exclude filter's patterns.
static func _presets() -> Dictionary:
	var cf := ConfigFile.new()
	var out := {}
	if cf.load("res://export_presets.cfg") != OK:
		return out
	for s in cf.get_sections():
		if s.begins_with("preset.") and not s.ends_with(".options"):
			var pats := PackedStringArray()
			for f in String(cf.get_value(s, "exclude_filter", "")).split(",", false):
				pats.append(f.strip_edges())
			out[String(cf.get_value(s, "name", ""))] = pats
	return out


## Whether a build with these exclude patterns leaves the file out (as the export matches them: the res:// path, or
## the path without it).
static func _left_out(path: String, patterns: PackedStringArray) -> bool:
	for f in patterns:
		if path.matchn(f) or path.trim_prefix("res://").matchn(f):
			return true
	return false


func _timeline() -> void:
	var area := SoccerWorld.read_area(PackIndex.layout("soccer", "soccer_stadium"))
	_check(SoccerWorld.timeline_to_pitch(area, 0.0, 0.0).is_equal_approx(Vector3(-15, 0, -10)),
		"timeline 0, 0: the left goal line on the far touchline")
	_check(SoccerWorld.timeline_to_pitch(area, 1.0, 1.0).is_equal_approx(Vector3(15, 0, 10)),
		"timeline 1, 1: the right goal line on the near touchline (the broadcast camera's side)")
	var goal: Vector3 = area["goal"]
	_check(is_equal_approx(SoccerWorld.timeline_to_pitch(area, 1.0, 0.44).z, -goal.x / 2.0)
		and is_equal_approx(SoccerWorld.timeline_to_pitch(area, 1.0, 0.56).z, goal.x / 2.0),
		"the timeline's goal mouth (y 0.44 to 0.56) is between the posts")
	_check(SoccerWorld.pitch_to_timeline(area, Vector3(7.5, 0, -2.5)).is_equal_approx(Vector2(0.75, 0.375)),
		"a pitch point as a timeline point")


# --- the restart banner ----------------------------------------------------------------------------------------------

func _banner() -> void:
	_check(Feed.load_file(OFFICE_DEMO) == OK, "the office's demo feed loads")
	_check(Hud.version_of(Feed.office()) == 'default@0.1.0#{"floors":["ground"],"ref":"default:studio"}',
		"the office's version is as before: its packs and its layout (got %s)" % Hud.version_of(Feed.office()))
	var hud := Hud.new()
	add_child(hud)
	await get_tree().process_frame
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	snap["office"]["name"] = "Example Office, renamed"
	Feed.apply_snapshot(snap)
	await get_tree().process_frame
	_check(not hud._newv.visible, "an office change that keeps its packs and layout: no banner")
	snap = Feed.snapshot.duplicate(true)
	snap["office"]["world"] = {"theme": "soccer"}
	Feed.apply_snapshot(snap)
	await get_tree().process_frame
	_check(hud._newv.visible, "the office becomes a soccer club on the same layout ref: the restart banner")
	hud.queue_free()
	await get_tree().process_frame


# --- the office keeps its casts and pets ------------------------------------------------------------------------------

## The office does not change: its people keep their own characters (the bots and the office's casts, never an
## athlete), their pets come along, and its padel game plays with its own characters.
func _office_people() -> void:
	_check(Feed.load_file(OFFICE_DEMO) == OK, "the office's demo feed loads again")
	var o := WorldTheme.instantiate(Feed.office()) as Office
	_check(o != null and not (o is SportWorld), "the office's own scene")
	if o == null or o is SportWorld:
		return
	var ready := [false]
	o.people_ready.connect(func() -> void: ready[0] = true)
	add_child(o)
	_check(await _until(func() -> bool: return ready[0], 90.0), "the office loads with its people")
	var athletes := PackedStringArray()
	for id: String in o.characters:
		if Athletes.is_athlete(o.characters[id]):
			athletes.append(id)
	_check(o.characters.size() >= 2 and athletes.is_empty(),
		"the office's people keep their own characters: no athlete (%d people; athletes: %s)" % [o.characters.size(), ", ".join(athletes)])
	_check(await _until(func() -> bool: return o.pets.size() == 1 and _pets_under(o) == 1, 30.0),
		"alice's pet comes along in the office (got %d)" % o.pets.size())
	var g := PadelGame.new()
	g.office = o
	add_child(g)
	g.set_process(false)
	g.open({"mode": "demo", "seed": 3})
	var own := g.view.players.size() == 2
	for d: Dictionary in g.view.players:
		own = own and d.char != null and not Athletes.is_athlete(d.char) and o.characters.has(String(d.char.person_id))
	_check(own, "the office's padel game plays with the office's own characters")
	g.queue_free()
	o.queue_free()
	for i in 4:
		await get_tree().process_frame


# --- the soccer club on its demo feed --------------------------------------------------------------------------------

func _world() -> void:
	_check(Feed.load_file(SOCCER_DEMO) == OK, "the soccer demo feed loads")
	_life_off()
	_check(WorldTheme.kind_of(Feed.office()) == "soccer", "its world is the soccer club")
	var w := WorldTheme.instantiate(Feed.office())
	_check(w is SoccerWorld, "the theme switch makes the soccer club's scene")
	if not (w is SoccerWorld):
		return
	var world := w as SoccerWorld
	var ready := [false]
	world.crowd_ready.connect(func() -> void: ready[0] = true)
	add_child(world)
	_check(await _until(func() -> bool: return ready[0], 90.0), "the club loads with its people")
	if not ready[0]:
		return
	_check(world.characters.size() == 10, "everyone is in: 8 people and the world's 2 bots (got %d)" % world.characters.size())
	_check(world.characters.has("bot:gizmo") and (world.characters["bot:gizmo"] as OfficeCharacter).display_name == "🤖 Gizmo",
		"a bot has its name with a robot on its pill")
	var crowd := world.crowd
	var where := {"ana": "front", "ben": "warmup", "dev": "clubhouse", "eli": "clubhouse", "gus": "stands", "hana": "stands",
		"bot:nugget": "warmup"}   # ana looks at this world: her place is in sight of the camera (front_places)
	for id: String in where:
		_check(crowd.place_of(id) == where[id], "%s is at the %s (got %s)" % [id, where[id], crowd.place_of(id)])
	var c: OfficeCharacter = world.characters["gus"]
	var near := INF
	for st: Dictionary in world.seats_in("stands"):
		var p: Vector3 = st["position"]
		near = minf(near, Vector2(p.x, p.z).distance_to(Vector2(c.global_position.x, c.global_position.z)))
	_check(near < 0.1, "an away person sits on a seat in the stands (%.2f m from one)" % near)
	# presence moves people: eli stops (away), dev starts (working); the viewer keeps their place in sight
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	snap["presence"]["eli"]["state"] = "away"
	snap["presence"]["dev"]["state"] = "working"
	snap["presence"]["ana"]["state"] = "away"
	Feed.apply_snapshot(snap)
	await get_tree().process_frame
	_check(crowd.place_of("eli") == "stands" and crowd.place_of("dev") == "warmup" and crowd.place_of("ana") == "front",
		"a presence change moves people, not the viewer (eli %s, dev %s, ana %s)" % [crowd.place_of("eli"),
		crowd.place_of("dev"), crowd.place_of("ana")])
	crowd.hold(["ben", "chloe"])
	_check(crowd.place_of("ben") == "held" and crowd.is_held("chloe"), "the match view can take players")
	crowd.release(["ben", "chloe"])
	_check(not crowd.is_held("ben") and crowd.place_of("ben") == "warmup", "and give them back")
	_come_and_go(world)
	_check(not crowd.bench_seat(0, 0).is_empty() and not crowd.bench_seat(1, 4).is_empty(), "the benches have seats")
	# the words
	_check((world._board["name"] as Label3D).text == "FC FRIENDS", "the scoreboard shows the world's name")
	var teams := (world._board["teams"] as Label3D).text
	_check(teams.contains("REDS") and teams.contains("BLUES"), "and the teams (got %s)" % teams)
	_check((world._board["score"] as Label3D).text == "3  –  2", "and the last score")
	_check(world._club_sign != null and world._club_sign.text == "FC FRIENDS", "the clubhouse shows the world's name")
	_check(world.pitch != null and world.pitch_point(0.5, 0.5).is_zero_approx(), "the pitch's anchor is on the centre spot")
	# the camera
	var cam := world.camera_rig as WorldCamera
	_check(cam != null and cam.views.has("broadcast") and cam.views.has("clubhouse") and cam.views[0] == "default",
		"the camera's views, the overview first (got %s)" % (cam.views if cam != null else []))
	if cam != null:
		var seen := [cam.view_id]
		cam.view_changed.connect(func(id: String) -> void: seen.append(id))
		cam.view("broadcast")
		_check(cam.view_id == "broadcast" and cam.view_name() == "Broadcast", "the broadcast view")
		for i in cam.views.size() - 1:
			cam.next_view()
		_check(cam.view_id == "default", "the views go round to the overview")
		_check(seen.size() == cam.views.size() + 1, "each change is told to the HUD")
	# a line shows only while its speaker is in view (else its bubble would wait at the screen's edge)
	var spot := Node3D.new()
	world.add_child(spot)
	spot.global_position = Vector3(0, 0, 400)
	world._say_seen(spot, "Out of view", 1.0, 1.4)
	_check(_bubbles_of(world, spot) == 0, "no bubble for a speaker out of view")
	spot.global_position = Vector3.ZERO
	world._say_seen(spot, "On the centre spot", 1.0, 1.4)
	_check(_bubbles_of(world, spot) == 1, "a bubble for a speaker in view")   # the spot goes with the world
	await _athletes(world)
	_athlete_kit(world)
	_athlete_celebrations(world)
	_athlete_match_moves(world)
	# clicks at the clubhouse
	_check(world.click_of("shop") == "shop" and world.click_of("board") == "board" and world.click_of("pitch") == "",
		"the clubhouse's kiosk opens the shop, its notice board the board")
	# the HUD
	var hud := WorldTheme.hud(Feed.office()) as WorldHud
	hud.office = world
	add_child(hud)
	await get_tree().process_frame
	_check(hud._act_today.text == "52 min" and hud._act_week.text == "3 h 10 min" and hud._act_streak.text == "🔥 5 days",
		"my activity: today, this week, the streak (got %s, %s, %s)" % [hud._act_today.text, hud._act_week.text, hud._act_streak.text])
	_check(hud._match_head.text == "NEXT MATCH" and not hud._match_when.text.is_empty(), "the next match and when")
	var home := hud._team_rows[0]
	# the next match's line-ups: me first, then the people in the server's order, then the bots (the keeper is one, and
	# the server has the keeper first)
	_check((home["name"] as Label).text == "Reds" and (home["players"] as Label).text == "you, %s, %s, %s, +1" % [WorldWords.name_in("Dev"), WorldWords.name_in("Hana"), WorldWords.name_in("Gus")],
		"its teams, with me first, as you (got %s)" % (home["players"] as Label).text)
	_check((hud._team_rows[1]["players"] as Label).text == "%s, %s, %s, %s, +1" % [WorldWords.name_in("Eli"), WorldWords.name_in("Chloe"), WorldWords.name_in("Fay"), WorldWords.name_in("Ben")], "four names and how many more (got %s)"
		% (hud._team_rows[1]["players"] as Label).text)
	_check(WorldHud._players_line([{"id": "bot:nova", "name": "Nova", "bot": true}], "ana") == "🤖 " + WorldWords.name_in("Nova"), "a bot's name")
	_check(hud._view_btn.visible and hud._view_btn.text.ends_with("Overview"), "the camera button")
	_check(hud.activity_card.visible, "my activity shows in a world that counts it")
	var quiet: Dictionary = Feed.snapshot.duplicate(true)
	quiet["office"]["world"]["activity"] = false
	Feed.apply_snapshot(quiet)
	await get_tree().process_frame
	_check(not hud.activity_card.visible, "a world that counts no activity (the office's rules): no activity card")
	hud.queue_free()
	world.queue_free()
	for i in 4:
		await get_tree().process_frame


# --- a crowd: more people than seats ----------------------------------------------------------------------------------

func _crowd() -> void:
	_check(Feed.load_file(SOCCER_DEMO) == OK, "the soccer demo feed loads again")
	_life_off()
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	snap["office"]["layout"] = {"ref": "default:studio"}   # the setup wizard's, kept when the theme became soccer
	var base: Array = snap["people"]
	var people: Array = []
	var presence := {}
	var states := ["working", "around", "away", "offline"]
	for i in 130:
		var p: Dictionary = (base[i % base.size()] as Dictionary).duplicate(true)
		var id := "p%03d" % i
		p["id"] = id
		p["name"] = "Player %d" % (i + 1)
		(p["avatar"] as Dictionary)["name"] = p["name"]
		people.append(p)
		presence[id] = {"state": states[i % states.size()], "since": "2030-01-07T09:10:00Z",
			"last_active_at": "2030-01-07T09:55:00Z"}
	snap["people"] = people
	snap["presence"] = presence
	Feed.apply_snapshot(snap)
	var w := WorldTheme.instantiate(Feed.office())
	_check(w is SoccerWorld, "the soccer theme over the wizard's default:studio: the soccer club's scene")
	if not (w is SoccerWorld):
		w.free()
		return
	var world := w as SoccerWorld
	var ready := [false]
	world.crowd_ready.connect(func() -> void: ready[0] = true)
	add_child(world)
	_check(await _until(func() -> bool: return ready[0], 150.0), "the club loads with 130 people")
	if not ready[0]:
		world.queue_free()
		return
	_check(world.layout_pack == "soccer" and String(world.layout.get("id", "")) == "soccer_stadium",
		"it stands on its own ground (got %s:%s)" % [world.layout_pack, world.layout.get("id", "")])
	for g in ["stands", "warmup", "clubhouse", "bench_home", "bench_away"]:
		_check(not world.seats_in(g).is_empty(), "the ground has its %s seats" % g)
	_check(world.characters.size() == 132, "everyone is in: 130 people and 2 bots (got %d)" % world.characters.size())
	var crowd := world.crowd
	var places := {}
	var at := {}   # id -> where the crowd puts them (x, z)
	var off_spot := PackedStringArray()
	var asleep_standing := PackedStringArray()
	var standing := 0
	var away_standing := 0
	var pitch := WorldCrowd._box(world.rooms_of("pitch")[0])
	var on_pitch := PackedStringArray()
	for id: String in world.characters:
		var c: OfficeCharacter = world.characters[id]
		places[crowd.place_of(id)] = int(places.get(crowd.place_of(id), 0)) + 1
		var spot: Dictionary = crowd._spot.get(id, {})
		var p: Vector3 = spot.get("position", c.global_position)
		at[id] = Vector2(p.x, p.z)
		if Vector2(c.global_position.x, c.global_position.z).distance_to(at[id]) > 0.05:
			off_spot.append(id)
		if pitch.grow(-0.01).has_point(Vector3(p.x, 1.0, p.z)):
			on_pitch.append(id)
		if String(spot.get("pose", "")) == "stand" and crowd.place_of(id) == "stands":
			standing += 1
			if String(Feed.presence(id).get("state", "")) in ["away", "offline"]:
				away_standing += 1
		if c.asleep and String(spot.get("pose", "")) != "sit":
			asleep_standing.append(id)
	_check(int(places.get("warmup", 0)) == 12 and int(places.get("clubhouse", 0)) == 10
		and int(places.get("stands", 0)) == 110, "the warm-up and the clubhouse are full, the rest watch (got %s)" % places)
	_check(standing == 43, "the 43 people with no seat (41 people and the 2 bots) stand in the standing room (got %d)" % standing)
	_check(off_spot.is_empty(), "everyone is on their spot (not: %s)" % ", ".join(off_spot))
	_check(on_pitch.is_empty(), "nobody waits on the pitch (%s)" % ", ".join(on_pitch))
	var ids := at.keys()
	var near := INF
	var pair := ""
	for i in ids.size():
		for j in range(i + 1, ids.size()):
			var d := (at[ids[i]] as Vector2).distance_to(at[ids[j]])
			if d < near:
				near = d
				pair = "%s and %s" % [ids[i], ids[j]]
	_check(near >= 0.5, "nobody stands on anybody: 0.5 m apart at least (closest %.2f m: %s)" % [near, pair])
	_check(away_standing > 0 and asleep_standing.is_empty(),
		"people away with no seat stand awake; only people on a seat doze (%d standing away; asleep on their feet: %s)"
		% [away_standing, ", ".join(asleep_standing)])
	var s0: Vector3 = crowd.standing_spot(0)["position"]
	var s1: Vector3 = crowd.standing_spot(1)["position"]
	var s40: Vector3 = crowd.standing_spot(40)["position"]
	_check(s0.is_equal_approx(crowd.standing_spot(0)["position"]) and s0.distance_to(s1) > 0.79 and s0.distance_to(s1) < 0.81
		and s40.z > s0.z + 0.79 and absf(s40.x) < 0.01, "the standing room is a fixed grid: the first row from its middle out, "
		+ "the second row behind it (%s, %s, %s)" % [s0, s1, s40])
	# presence: a person on a seat dozes when they go away; a person on their feet does not
	var seated := "p048"   # working, but the warm-up is full: on their seat in the stands
	var on_feet := "p092"   # working, no seat: in the standing room
	_check(crowd.place_of(seated) == "stands" and crowd.place_of(on_feet) == "stands"
		and String(crowd._spot[on_feet]["pose"]) == "stand", "%s sits and %s stands in the stands" % [seated, on_feet])
	var away: Dictionary = Feed.snapshot.duplicate(true)
	away["presence"][seated]["state"] = "away"
	away["presence"][on_feet]["state"] = "away"
	Feed.apply_snapshot(away)
	await get_tree().process_frame
	_check((world.characters[seated] as OfficeCharacter).asleep and not (world.characters[on_feet] as OfficeCharacter).asleep,
		"going away: the one on a seat dozes, the one on their feet does not")
	# a full club talks, but no more than CHATTER_AT_ONCE of the world's own lines show at once
	for c: OfficeCharacter in world.characters.values():
		c._dropping = false   # everyone has landed (dropping in takes a few seconds of frames)
	var most := 0
	var talkers := {}
	for i in 60:
		crowd._process(0.5)   # half a second of the crowd's beats each time: half a minute of a full club
		most = maxi(most, world._chatter_until.size())
		for k: int in world._chatter_until:
			talkers[k] = true
	var shown := 0
	for it: Dictionary in world.float_text._items:
		var who: Variant = it.get("follow")
		if it.get("kind") == "say" and is_instance_valid(who) and talkers.has((who as Node).get_instance_id()):
			shown += 1
	var cap := SportWorld.CHATTER_AT_ONCE
	_check(most > 0 and most <= cap and shown > 0 and shown <= cap,
		"a full club's own lines: at most %d at once (at most %d said, %d bubbles)" % [cap, most, shown])
	world.queue_free()
	for i in 4:
		await get_tree().process_frame


## Everyone in the club is an athlete, the bots too, with a look of their own that stays the same; no pets (a person's
## pet stays in the office); and everything said in the club is one of the athletes' lines in soccer: no office line,
## no pet line, no office or pet words. The padel lines are padel's.
func _athletes(world: SoccerWorld) -> void:
	var others := PackedStringArray()
	for id: String in world.characters:
		if not Athletes.is_athlete(world.characters[id]):
			others.append(id)
	_check(others.is_empty(), "everyone in the club is an athlete, the bots too (not: %s)" % ", ".join(others))
	var bot_id := ""   # one of the club's bots (the demo's own names may change)
	for id: String in world.characters:
		if id.begins_with("bot:") and (bot_id.is_empty() or id < bot_id):
			bot_id = id
	var nova: OfficeCharacter = world.characters.get(bot_id)
	var look := Athletes.look_of(bot_id)
	_check(nova != null and nova.cast_ref() == Athletes.cast_of(bot_id) and look == Athletes.look_of(bot_id)
		and Athletes.look_of("ana") != look,
		"a look from the id, the same every time (got %s)" % (nova.cast_ref() if nova else "none"))
	if nova != null:
		# the pack's player is a robot: no hair, its antenna up, its lights in the bot's accent colour (from its id): the
		# palette's accent cell, on the body's palette and the antenna's, lit by a glow picture of that cell alone
		var antenna := nova.model.find_child("antenna", true, false) as Node3D
		var looks: Dictionary = nova.info["looks"]
		var pal: Dictionary = looks["palette"]
		var cell := String((looks["accent"] as Dictionary)["cell"])
		var copies := Athletes.materials(nova, String(pal["material"]))
		var fp := Feed.person(bot_id)   # as the club makes them (Athletes.make): the feed's person, or the id alone
		var accent := Athletes.accent_of(fp if not fp.is_empty() else {"id": bot_id})
		var lit := copies.size() >= 2 and Athletes.materials(nova, "accent").is_empty()
		for m: StandardMaterial3D in copies:
			lit = (lit and m.emission_enabled and m.emission == Color.BLACK and m.emission_texture != null
				and _same(_pal_px(m.albedo_texture.get_image(), pal, cell), accent)
				and _same(_pal_px(m.emission_texture.get_image(), pal, cell), accent)
				and _same(_pal_px(m.emission_texture.get_image(), pal, "shorts"), Color.BLACK)
				and is_equal_approx(m.emission_energy_multiplier, float((looks["accent"] as Dictionary)["energy"])))
		_check(Athletes.is_robot(nova) and nova.model.find_children("hair_*", "MeshInstance3D", true, false).is_empty()
			and antenna != null and antenna.visible and lit,
			"a robot: no hair, its antenna up, its ear lights and the antenna's ball in its accent colour, glowing (%s; %d copies of the palette)"
			% [accent.to_html(false), copies.size()])
		_check(nova.head_top() > float(nova.info["bodyTop_m"]) + 0.1,
			"the name pill goes over the antenna (%.2f m, the head %.2f m)" % [nova.head_top(), float(nova.info["bodyTop_m"])])
	# a person's accent: their own colour, a dark one lifted to a light's brightness; a bot's from its id, the same every
	# time (as its shirt's colour)
	var own_acc := Athletes.accent_of({"id": "zed", "avatar": {"colour": "#e8578a"}})
	var dark_acc := Athletes.accent_of({"id": "zed", "avatar": {"colour": "#1d2433"}})
	var bot_acc := Athletes.accent_of({"id": "bot:zed", "kind": "bot", "avatar": {"colour": "#e8578a"}})
	_check(own_acc.is_equal_approx(Color("#e8578a")) and is_equal_approx(dark_acc.v, Athletes.ACCENT_MIN_V)
		and absf(dark_acc.h - Color("#1d2433").h) < 0.01 and Athletes.ACCENTS.has("#" + bot_acc.to_html(false))
		and bot_acc == Athletes.accent_of({"id": "bot:zed", "kind": "bot"}),
		"an accent colour: a person's own (%s), a dark one lifted (%s), a bot's from its id (%s)"
		% [own_acc.to_html(false), dark_acc.to_html(false), bot_acc.to_html(false)])
	# no pets: ana and eli have one in the feed (their avatar's companion), and it stays in the office; a pet that comes
	# into the feed later does not come in either
	var owners := ["ana", "eli"].filter(func(id: String) -> bool: return not world.companion_of(Feed.person(id)).is_empty())
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	for p: Dictionary in snap["people"]:
		if String(p["id"]) == "ben":
			(p["avatar"] as Dictionary)["companion"] = world.companion_of(Feed.person("ana"))
	Feed.apply_snapshot(snap)
	for i in 30:
		await get_tree().process_frame
	_check(owners.size() == 2 and not world.companion_of(Feed.person("ben")).is_empty() and world.pets.is_empty()
		and _pets_under(world) == 0,
		"no pets in a sport world: ana's, eli's and ben's new one stay in the office (got %d)" % _pets_under(world))
	# the evening: an athlete's body's rim a little stronger (a robot's: its palette's parts and its own shell); by day
	# the day's look
	var ev := world.get_node("Evening") as EveningCycle
	var ana: OfficeCharacter = world.characters.get("ana")
	var was := ev.mode
	ev.set_mode(EveningCycle.Mode.DAY)
	ev._process(0.5)
	var day := _night_look(ana)
	ev.set_mode(EveningCycle.Mode.EVENING)
	ev._process(0.5)
	var night := _night_look(ana)
	var later := Athletes.make("nightowl", "Owl", world.people_root)   # one who comes in at night
	var at_night := _night_look(later) if later != null else []
	ev.set_mode(EveningCycle.Mode.DAY)
	ev._process(0.5)
	var morning := _night_look(ana)
	var want := [Athletes.NIGHT["body_rim"], Athletes.NIGHT["body_rim"]]
	var src := _bake_material(ana, "body")
	var up := OfficeCharacter.upgraded_material(src) if src != null else null
	_check(up != null and _near(day, [up.rim, up.rim]) and _near(night, want) and _near(at_night, want)
		and _near(morning, day),
		"at night a robot's body and its shell have a stronger rim, by day as baked: %s by day, %s at night, %s for one who comes at night, %s the next day" % [day, night, at_night, morning])
	if later != null:
		later.queue_free()
	ev.set_mode(was)
	ev._process(0.5)
	var heard: Array[String] = []
	for c: OfficeCharacter in world.characters.values():
		c.said.connect(func(text: String, _s: float) -> void: heard.append(text))
		c._dropping = false   # everyone has landed
	# a minute of the club: the crowd's beats, half a second each, with the bubbles' time (a line waits for a free place)
	for i in 120:
		world._chatter_until.clear()
		world.crowd._process(0.5)
		world.float_text._process(0.5)
	var allowed := {}
	for place: String in ["warmup", "clubhouse", "stands", "laugh", "doze", "wake", "leave"]:
		for l: String in world.crowd_lines(place):
			allowed[l] = true
	var stray := heard.filter(func(t: String) -> bool: return not allowed.has(t))
	_check(heard.size() >= 3 and stray.is_empty(), "everything said is an athlete's line in soccer (%d said; not: %s)"
		% [heard.size(), ", ".join(stray)])
	# the lines themselves: the athletes' own, never the office's or a pet's
	var office := _office_lines()
	var pets := _pet_lines()
	_check(office.size() > 20 and pets.size() > 20,
		"the office's and the pets' lines are read (%d, %d)" % [office.size(), pets.size()])
	var sets := {}
	for sport: String in ["soccer", "padel"]:
		var all := {}
		for place: String in ["warmup", "clubhouse", "stands"]:
			var some := Athletes.lines(sport, place)
			_check(some.size() >= 8, "%s: %d lines at the %s" % [sport, some.size(), place])
			for l: String in some:
				all[l] = true
		for moment: String in ["wake", "leave"]:
			var some := Athletes.lines(sport, moment)
			_check(some.size() >= 3, "%s: %d lines to %s" % [sport, some.size(), moment])
			for l: String in some:
				all[l] = true
		sets[sport] = all
		var bad := PackedStringArray()
		for l: String in all:
			if office.has(l) or pets.has(l) or not _words_in(l, OFFICE_WORDS + PET_WORDS).is_empty():
				bad.append(l)
		_check(bad.is_empty(), "%s: no office or pet line, no office or pet words (not: %s)" % [sport, " | ".join(bad)])
		var other := PADEL_WORDS if sport == "soccer" else SOCCER_WORDS
		var crossed := PackedStringArray()
		for l: String in all:
			if not _words_in(l, other).is_empty():
				crossed.append(l)
		_check(crossed.is_empty(), "%s talks %s only (not: %s)" % [sport, sport, " | ".join(crossed)])
	_check(sets["soccer"] != sets["padel"], "soccer and padel have lines of their own")
	_check(Athletes.lines("curling", "warmup").is_empty(), "a sport with no lines: none")


## The athletes' clothes: the club kit, a match's kit (the team's shirt painted on their own shirt with the number
## and the name, shorts and socks in the side's colours, a keeper's gloves) and back; the shop's shirts, gloves,
## bands and hats on them (no shell over the body; on a robot, its own colours where nothing is worn, its antenna
## down under a hat, which sits on its head, and a headband close round its head).
## The shop's celebrations on an athlete: the knee slide, the airplane and the backflip play on the kit's rig (its
## root, arm and hip bones), not the plain cheer.
func _athlete_celebrations(world: SoccerWorld) -> void:
	var c: OfficeCharacter = world.characters.get("eli")
	var sk := c.skeleton if c != null else null
	var bones_ok := sk != null and sk.find_bone("root") >= 0
	for b: String in Celebrate.ARM_BONES + Celebrate.HIP_BONES:
		bones_ok = bones_ok and sk.find_bone(b) >= 0
	_check(bones_ok, "an athlete has the root, arm and hip bones a celebration moves")
	if not bones_ok:
		return
	for a: String in Celebrate.ACTS:
		var secs := Celebrate.play(c, a)
		_check(is_equal_approx(secs, float(Celebrate.ACTS[a])) and Celebrate.playing(c),
			"%s plays on an athlete, not the plain cheer (%.1f s)" % [a, secs])
		Celebrate.stop(c)


## The match's moves on an athlete (SoccerMoves): their own clips by the match's names (jog, sprint, pass, header and
## the kit's dribble, tackle, dive, catch...), the keeper's ready stance and a shot by the kit's keeper and shoot
## (SoccerMoves' first choice for each), so no move falls back to standing still.
func _athlete_match_moves(world: SoccerWorld) -> void:
	var c: OfficeCharacter = world.characters.get("ana")
	if c == null:
		_check(false, "ana is in the club")
		return
	var has := {}
	for m: String in c.moves:
		has[m] = true
	var own := PackedStringArray()
	for mv: String in ["jog", "sprint", "pass", "header", "dribble", "tackle", "dive", "catch", "hold", "throw", "punt",
			"poke", "lunge", "fall", "cheer", "hug", "dance"]:
		if SoccerMoves.clip(mv, has) != mv:
			own.append(mv)
	_check(own.is_empty(), "an athlete plays the match's moves with clips of their names (not: %s)" % ", ".join(own))
	_check(SoccerMoves.clip("ready", has) == "keeper" and SoccerMoves.clip("shot", has) == "shoot"
		and SoccerMoves.clip("grump", has) == "complain",
		"the keeper's ready stance, a shot and a grump: the kit's keeper, shoot and complain")
	var still := PackedStringArray()
	for mv: String in SoccerMoves.CLIPS:
		if mv != "idle" and SoccerMoves.clip(mv, has) == "idle":
			still.append(mv)
	_check(still.is_empty(), "no match move falls back to standing still on an athlete (not: %s)" % ", ".join(still))


func _athlete_kit(world: SoccerWorld) -> void:
	# a name for the back of a shirt: the first word in capitals, accents composed (an e and an acute typed apart is
	# one É), ß as SS, no emoji, and a cut never ends on a hyphen
	var names := {"🤖 Nova": "NOVA", "ana maria": "ANA", "O'Neil": "O'NEIL", "O’Neil": "O’NEIL", "🙂": "",
		"Maximiliano-José": "MAXIMILIANO", "Bartholomew-Christopherson": "BARTHOLOMEW", "Jean-Pierre": "JEAN-PIERRE",
		"Jose\u0301": "JOS\u00C9", "Nguye\u0302\u0303n": "NGUY\u1EC4N", "Straße": "STRASSE", "José\u00A0Luis": "JOSÉ",
		"--Ana--": "ANA", "D.J.": "D.J.", "Zoë": "ZOË", "Ελένη": "ΕΛΈΝΗ", "יוסי": "יוסי", "สมชาย": "สมชาย",
		"राहुल": "राहुल", "王小明": "王小明"}
	var wrong := []
	for nm: String in names:
		if ShirtArt.shirt_name(nm) != String(names[nm]):
			wrong.append("%s: %s" % [nm, ShirtArt.shirt_name(nm)])
	_check(wrong.is_empty(), "a name for the back of a shirt (not: %s)" % ", ".join(wrong))
	var mask := ShirtArt.name_mask("ANA")
	_check(not mask.is_empty() and float(mask.get_meta("cap", 0.0)) > 20.0, "a name's letters are drawn from the font")
	var c: OfficeCharacter = world.characters.get("ana")
	if c == null:
		_check(false, "ana is in the club")
		return
	# a robot's own colours where a person's skin would show (the bake's: its skin, hands and wrists cells)
	var pal: Dictionary = (c.info["looks"] as Dictionary)["palette"]
	var skin := Color(String(pal["colours"]["skin"]))
	var hands := Color(String(pal["colours"]["hands"]))
	var wrists := Color(String(pal["colours"]["wrists"]))
	var shirt_tex := func() -> Texture2D: return Athletes.materials(c, "shirt")[0].albedo_texture
	var shell := func() -> bool: return c.skeleton.find_child("Shirt", false, false) != null
	var steel := Color(String(pal["colours"]["steel"]))
	var rubber := Color(String(pal["colours"]["rubber"]))
	var screen := Color(String(pal["colours"]["screen"]))
	var accent: Color = c.get_meta("athlete_accent")
	_check(shirt_tex.call() == null and not shell.call() and _cell(c, "hands").is_equal_approx(hands)
		and _cell(c, "wrists").is_equal_approx(wrists) and _cell(c, "skin").is_equal_approx(skin)
		and not skin.is_equal_approx(Athletes.look_of("ana")["skin"]) and _cell(c, "steel").is_equal_approx(steel)
		and _cell(c, "rubber").is_equal_approx(rubber) and _cell(c, "screen").is_equal_approx(screen)
		and _same(_cell(c, "accent"), accent),
		"the club kit: a plain shirt of their own; a robot keeps its own hands, wrists and skin (no skin tone), its screen, steel and rubber, and its accent")
	# the palette picture: a skin tone on a person's skin, hands and wrists; a robot's own colours on them (no bare
	# cells); what a kit names paints either
	var tone := Color("8d5524")
	var person := Athletes.palette_texture(pal, {"wrists": Color.RED}, tone).get_image()
	var robot := Athletes.palette_texture(pal, {"wrists": Color.RED}, skin, []).get_image()
	_check(_pal_px(person, pal, "skin").is_equal_approx(tone) and _pal_px(person, pal, "hands").is_equal_approx(tone)
		and _pal_px(person, pal, "wrists").is_equal_approx(Color.RED) and _pal_px(robot, pal, "skin").is_equal_approx(skin)
		and _pal_px(robot, pal, "hands").is_equal_approx(hands) and _pal_px(robot, pal, "wrists").is_equal_approx(Color.RED),
		"the palette: a person's bare cells in their skin tone, a robot's in its own colours, a kit's colour over either")
	MatchKit.dress(c, {}, {}, {"colour": Color("d64541"), "against": Color("2e6fd8"), "side": 0, "number": 9,
		"keeper": false, "sport": "soccer", "name": "Ana"})
	_check(shirt_tex.call() is ImageTexture and not shell.call(), "a match's shirt is painted on their own shirt")
	_check(_cell(c, "shorts").is_equal_approx(MatchKit.second_for(Color("d64541")))
		and _cell(c, "socks").is_equal_approx(Color("d64541")), "shorts in the second colour, socks in the side's")
	var named := Athletes.materials(c, "shirt")[0].albedo_texture.get_image()
	MatchKit.dress(c, {}, {}, {"colour": Color("d64541"), "against": Color("2e6fd8"), "side": 0, "number": 9,
		"keeper": false, "sport": "soccer"})
	var plain := Athletes.materials(c, "shirt")[0].albedo_texture.get_image()
	_check(named.get_data() != plain.get_data(), "the name is on the back")
	# a name is drawn whole or not at all: when the fonts here cannot draw every letter (on this machine perhaps Chinese
	# or Devanagari) the back shows the number alone, where it is without a name
	var halfway := []
	for nm: String in ["王小明", "สมชาย", "राहुल", "Ana王"]:
		MatchKit.dress(c, {}, {}, {"colour": Color("d64541"), "against": Color("2e6fd8"), "side": 0, "number": 9,
			"keeper": false, "sport": "soccer", "name": nm})
		var drawn := not ShirtArt.name_mask(ShirtArt.shirt_name(nm)).is_empty()
		var same := Athletes.materials(c, "shirt")[0].albedo_texture.get_image().get_data() == plain.get_data()
		if drawn == same:
			halfway.append("%s (%s)" % [nm, "drawn" if drawn else "not drawn"])
	_check(halfway.is_empty(), "a name the fonts cannot draw leaves the number alone (not: %s)" % ", ".join(halfway))
	MatchKit.dress(c, {}, {}, {"colour": Color("d64541"), "against": Color("2e6fd8"), "side": 0, "number": 1,
		"keeper": true, "sport": "soccer", "name": "Ana"})
	var gk := Color(String(MatchKit.shirt_look({"colour": Color("d64541"), "against": Color("2e6fd8"), "keeper": true})["colours"][0]))
	_check(_cell(c, "hands").is_equal_approx(gk), "a keeper's gloves in their shirt's colour")
	_check(_same(_cell(c, "accent"), accent) and _cell(c, "steel").is_equal_approx(steel),
		"a match kit keeps the robot's accent and its steel")
	MatchKit.undress(c, {}, {})
	_check(shirt_tex.call() == null and _cell(c, "hands").is_equal_approx(hands)
		and _cell(c, "shorts").is_equal_approx((c.get_meta("athlete_club") as Dictionary)["shorts"]),
		"after the match: the club kit again")
	Wear.put(c, "shirt", "default:shirt-stripes")
	_check(shirt_tex.call() is ImageTexture and not shell.call(), "a shop's shirt is their own shirt")
	Wear.put(c, "shirt", "")
	Wear.put(c, "hands", "default:wristbands")
	var band := Color(String(ItemArt.pack_item("default:wristbands").get("colour", "#000000")))
	_check(shirt_tex.call() == null and _cell(c, "wrists").is_equal_approx(band) and _cell(c, "hands").is_equal_approx(hands),
		"wristbands on the wrists")
	Wear.put(c, "hands", "")
	_check(_cell(c, "wrists").is_equal_approx(wrists), "and off: the robot's own wrists again")
	# a hat on a robot: its antenna goes down and the hat sits on its head (a crown too); off: the antenna up again
	var antenna := c.model.find_child("antenna", true, false) as Node3D
	var top := c.head_top()
	var head := float(c.info["bodyTop_m"])
	var hats := {}
	for hat: String in ["default:cap", "default:crown", "default:shades"]:
		Wear.put(c, "hat", hat)
		hats[hat] = [antenna.visible, snappedf(c.head_top(), 0.001)]
	var on_head := hats.values().all(func(h: Array) -> bool:
		return not bool(h[0]) and is_equal_approx(float(h[1]), snappedf(head, 0.001)))
	_check(top > head + 0.1 and on_head,
		"a hat on a robot sits on its head, its antenna down (%s; the head %.2f m, the antenna's top %.2f m)"
		% [hats, head, top])
	Wear.put(c, "hat", "default:headband")
	var fit := Wear._band_fit(c)
	var s := BodyShape.of(c)
	var y := float((fit["at"] as Transform3D).origin.y) + float(Wear.BAND[1][0]) * (fit["at"] as Transform3D).basis.get_scale().y
	var ring := s.ring(y, 0.004)
	var off := _band_off(c, c.get_meta("worn_hat") as Node3D, fit)
	_check(fit.has("gap") and not ring.is_empty() and y < s.crown and y > s.face.end.y and off >= 0.0 and off < 0.012,
		"a headband goes round a robot's head above its face, close round it (at %.2f m, %.1f cm off it at most)" % [y, off * 100.0])
	Wear.put(c, "hat", "")
	_check(antenna.visible and is_equal_approx(c.head_top(), top), "the hat off: the antenna up again")
	# a padel kit's visor and sweatband: close round a robot's head too (not an ellipse standing off the top of it)
	var kit_off := {}
	for kind: String in ["visor", "band"]:
		Athletes.wear_kit(c, {"headwear": {"kind": kind, "colour": Color.WHITE}})
		kit_off[kind] = snappedf(_band_off(c, c.get_meta("athlete_headwear", null) as Node3D, Wear._band_fit(c)), 0.001)
	Athletes.wear_kit(c, {"headwear": null})
	_check(kit_off.values().all(func(o: float) -> bool: return o >= 0.0 and o < 0.012)
		and not c.has_meta("athlete_headwear"),
		"a padel kit's visor and sweatband close round a robot's head (%s m off it at most)" % kit_off)


func _cell(c: OfficeCharacter, cell: String) -> Color:
	var pal: Dictionary = (c.info["looks"] as Dictionary)["palette"]
	return _pal_px(Athletes.materials(c, "athlete")[0].albedo_texture.get_image(), pal, cell)


## Whether two colours are the same to a palette picture's 8 bits.
static func _same(a: Color, b: Color) -> bool:
	return absf(a.r - b.r) < 0.004 and absf(a.g - b.g) < 0.004 and absf(a.b - b.b) < 0.004


## A palette picture's colour of one cell (its middle).
static func _pal_px(img: Image, pal: Dictionary, cell: String) -> Color:
	var k := (pal["cells"] as Array).find(cell)
	var cols := int(pal["columns"])
	var px := int(pal["cell_px"])
	return img.get_pixel((k % cols) * px + px / 2, (k / cols) * px + px / 2)


## How far the inside of a band worn round the head (`band`: its attachment; `fit`: where it was fitted, Wear._band_fit)
## stands off the head at most, the body as made: at each angle round the head (Wear.WRAP_N), the band's innermost
## points from its foot up (the lower hull of their height and distance from the middle, as Wear._wrap reads the
## inside; its two ends, the middle of the band's edges, left out) against the head's outline at each one's height
## (BodyShape.hull_radii). A visor's brim, under the band's foot, is not the inside. -1 without a band to measure.
static func _band_off(c: OfficeCharacter, band: Node3D, fit: Dictionary) -> float:
	if band == null or fit.is_empty() or band.get_child_count() == 0:
		return -1.0
	var s := BodyShape.of(c)
	var at: Transform3D = fit["at"]
	var mid := at.origin.z
	var foot := at.origin.y + float(Wear.BAND[0][0]) * at.basis.get_scale().y - 0.002
	var cols := []
	for i in Wear.WRAP_N:
		cols.append([])
	for mi: MeshInstance3D in band.find_children("*", "MeshInstance3D", true, false):
		if mi.mesh == null:
			continue
		var tm := at * Wear._chain(mi, band.get_child(0))
		for si in mi.mesh.get_surface_count():
			for v: Vector3 in mi.mesh.surface_get_arrays(si)[Mesh.ARRAY_VERTEX]:
				var p := tm * v
				if p.y >= foot:
					var q := Vector2(p.x, p.z - mid)
					(cols[posmod(roundi(q.angle() / TAU * Wear.WRAP_N), Wear.WRAP_N)] as Array).append(Vector2(p.y, q.length()))
	var outline := {}   # height (mm) -> the head's outline there
	var worst := -1.0
	for i in Wear.WRAP_N:
		var inside := Wear._lower_hull(cols[i])
		for j in range(1, inside.size() - 1):
			var mm := roundi(inside[j].x * 1000.0)
			if not outline.has(mm):
				outline[mm] = s.hull_radii(mm / 1000.0, mid, Wear.WRAP_N)
			var r: PackedFloat32Array = outline[mm]
			if i < r.size() and r[i] > 0.0:
				worst = maxf(worst, inside[j].y - r[i])
	return worst


## How many pets are anywhere under `root`.
static func _pets_under(root: Node) -> int:
	var n := 0
	for c: Node in root.find_children("*", "", true, false):
		if c is OfficePet:
			n += 1
	return n


## A robot athlete's night look: [the rim of its palette's parts, its shell's rim]; [] without them.
static func _night_look(c: OfficeCharacter) -> Array:
	var body := Athletes.materials(c, "athlete")
	var shell := Athletes.materials(c, "body")
	if body.is_empty() or shell.is_empty():
		return []
	return [body[0].rim, shell[0].rim]


## One of the bake's own materials of an athlete (the mesh's, before OfficeCharacter.upgrade_materials), or null.
static func _bake_material(c: OfficeCharacter, name: String) -> StandardMaterial3D:
	for mi: MeshInstance3D in c.model.find_children("*", "MeshInstance3D", true, false):
		for s in mi.get_surface_override_material_count():
			var m := mi.get_surface_override_material(s)
			if m != null and Athletes.is_copy_of(m.resource_name, name):
				return mi.mesh.surface_get_material(s) as StandardMaterial3D
	return null


static func _near(a: Array, b: Array) -> bool:
	if a.size() != b.size() or a.is_empty():
		return false
	for i in a.size():
		if not is_equal_approx(float(a[i]), float(b[i])):
			return false
	return true


## Every line in the office's own scripts (its life, the smack, the smoke break, the padel corner, the focus rooms,
## the party).
func _office_lines() -> Dictionary:
	var out := {}
	for sc: Script in [OfficeDirector, OfficeSmoke, OfficeSmack, OfficePadel, FocusRooms, OfficeParty]:
		var consts := sc.get_script_constant_map()
		for k: String in consts:
			var v: Variant = consts[k]
			for l: Variant in v if v is Array else []:
				if l is String:
					out[l] = true
	return out


## Every pet's lines in every pack here.
func _pet_lines() -> Dictionary:
	var out := {}
	for pack: String in ["default", "athletes", "soccer"]:
		for c: Dictionary in PackIndex.manifest(pack).get("cast", []):
			if String(c.get("kind", "person")) != "pet":
				continue
			var lines: Variant = c.get("lines", {})
			for v: Variant in (lines as Dictionary).values() if lines is Dictionary else []:
				for l: Variant in v if v is Array else []:
					out[String(l)] = true
	return out


## The words of `list` in a line (whole words, any case; "stand-up" is "standup").
func _words_in(line: String, list: Array) -> PackedStringArray:
	var out := PackedStringArray()
	var low := line.to_lower().replace("stand-up", "standup")
	var words := PackedStringArray()
	var w := ""
	for ch in low + " ":
		if (ch >= "a" and ch <= "z") or ch == "'":
			w += ch
		elif not w.is_empty():
			words.append(w.trim_suffix("'s"))
			w = ""
	for x: String in list:
		if words.has(x):
			out.append(x)
	return out


## The world's speech bubbles that follow this node.
func _bubbles_of(world: SportWorld, who: Node3D) -> int:
	var n := 0
	for it: Dictionary in world.float_text._items:
		if it.get("follow") == who:
			n += 1
	return n
