class_name WorldTheme
extends RefCounted
## Which world the feed's office is, and so which scene and HUD the app shows (docs/worlds.md): the office, or a sport
## world (a soccer club, a padel club). The office stays exactly the office; a sport world is its own scene over the
## same feed (SportWorld and its kinds), with the world's HUD (WorldHud).
##
## A pack's layout entry may name the world that draws it ("world": "soccer", spec/docs/packs.md, "The soccer ground
## layout"). For the office's theme (and a server that sends none) the layout decides: a layout that names a world is
## drawn as that world. For a sport theme the theme decides: it draws its own layout, or one that names its world,
## never a layout made for something else (the setup wizard writes `default:studio` for every new server). The theme
## also picks the layout when the feed names none, and decides while the layout's pack is still on its way (a pack the
## app downloads is read after the scene starts).
##
## The theme is the world server's (spec/docs/model.md, "Worlds: the theme and the world's settings"): the feed's
## office.world.theme (office, soccer or padel), else office.theme as a word or as an object with a "kind" (the
## server's config form); the office's look object of today (sign_text, accent, logo_url) has no kind: the office.
##
## Some worlds open only by their own theme (THEME_ONLY: the school; docs/worlds.md, "Worlds that are not finished").
## A layout that
## names such a world is never drawn as that world under another theme: the office draws its own layout (office_layout,
## office.gd), a sport world its own. So an office.yaml's `layout`, or a layout in a pack a server serves, cannot open
## the school; only a feed whose theme is the school can, and a server sends that theme only for a world made as a
## classroom (an office.yaml's `office.theme: school`, a hosted world made as one).
## And some worlds open only in the builds meant to have them (FeatureGate: the school): a build without the world's
## feature reads its theme as the office's, as a theme it does not know, draws the office's own studio for it whatever
## layout the feed names (shut_world), and shows none of the world's people (cast_def). So a changed server, or a proxy
## that rewrites the feed, cannot open the school in a build made for everyone, whatever it sends, and a server that
## serves the class's pack cannot bring the class into another world.
##
## A new world adds a line to SCENES (its scene's root is a SportWorld) and to LAYOUTS (its theme's own layout).

const PackIndex := preload("res://app/office/pack_index.gd")
const OFFICE := "office"
## A second school world with its own floor and cast. Both classrooms share the school's access rules.
const GARDEN := "school:butterfly_garden"
## The scene of each world. A world without its own scene here is drawn as a plain sport world (FALLBACK): its floors,
## people and cameras, without its own extras.
const SCENES := {
	"office": "res://app/office/office.tscn",
	"soccer": "res://app/soccer/soccer_world.tscn",
	"padel": "res://app/worlds/padel/padel_world.tscn",
	"school": "res://app/worlds/school/school_world.tscn",
}
const FALLBACK := "res://app/worlds/sport_world.tscn"
## The layout a theme draws when the feed's office names none (the server names it from the theme: docs/worlds.md).
const LAYOUTS := {"office": "default:studio", "soccer": "soccer:soccer_stadium", "padel": "padel:padel_club",
	"school": "school:classroom"}
## The demo feed of each world: --world=<kind> on a computer, ?world=<kind> in a browser (the office's is --demo). A
## world whose demo file is not in this build opens the office's.
const DEMOS := {"soccer": "res://demo/soccer.json", "padel": "res://demo/padel_feed.json",
	"school": "res://demo/school.json"}
const THEMES := ["office", "soccer", "padel", "school"]
## The worlds only the feed's own theme opens, never a layout under another theme (see the top).
const THEME_ONLY := ["school"]

## The worlds of FeatureGate.FEATURE_ONLY that this build opens (FeatureGate.features_here). Tests and tools change it
## here to try a build of each kind, and the whole app (PackStore too) then acts as that build.
static var features_here: PackedStringArray:
	get:
		return FeatureGate.features_here
	set(value):
		FeatureGate.features_here = value


## The feed's theme: office, soccer, padel or school ("office" when it names none, one this app does not know, or one
## this build does not open: opens).
static func theme_of(office: Dictionary) -> String:
	var word := named_theme(office)
	return word if word in THEMES and opens(word) else OFFICE


## The theme the feed names (office.world.theme, else office.theme or its kind), in lower case, whatever this build
## opens; "" when it names none.
static func named_theme(office: Dictionary) -> String:
	var w: Variant = office.get("world", null)
	var t: Variant = (w as Dictionary).get("theme", null) if w is Dictionary else null
	if not (t is String):
		t = office.get("theme", null)
	if t is Dictionary:
		t = (t as Dictionary).get("kind", null)
	return String(t).strip_edges().to_lower() if t is String else ""


## Whether the feed is a world for children (its theme is the school), in every build: a build without the school
## opens a school feed as the office (theme_of), and the children's rules hold there too (no messages: MessageBar).
static func for_children(office: Dictionary) -> bool:
	return named_theme(office) == "school"


static func is_garden(office: Dictionary) -> bool:
	return theme_of(office) == "school" and layout_ref(office) == GARDEN


## Whether this build opens the world `kind`: every world, but one of FeatureGate.FEATURE_ONLY only in a build with
## its feature (FeatureGate.opens).
static func opens(kind: String) -> bool:
	return FeatureGate.opens(kind)


## The character `id` of the pack `pack`, for a person's or a bot's cast ("<pack>:<id>"): PackIndex.character's, but
## {} for a pack this build does not show (FeatureGate.shows_cast), so that person gets the world's stand-in, as for a
## character that is not here. A name that is not a plain pack id names no pack (PackIndex.is_pack_id): "classmates/"
## or "default/../classmates" is not the class's pack under another name. Every world looks a cast up here (the
## office, the clubs, the match views).
static func cast_def(pack: String, id: String) -> Dictionary:
	return PackIndex.character(pack, id) if FeatureGate.shows_cast(pack) else {}


## A shared Skyline office also works on older apps. Both rooms have the same floor and seat ids.
## Only this exact pair is interchangeable. A preferred ref never selects a downloaded pack or a school.
static func _office_variant(office: Dictionary, ref: String) -> String:
	if ref != "default:studio" or named_theme(office) not in ["", OFFICE]:
		return ref
	var layout: Variant = office.get("layout")
	if layout is Dictionary and layout.get("preferred_ref") == "default:skyline" and _has_layout("default:skyline"):
		return "default:skyline"
	return ref


## The layout to draw, "<pack>:<layout>": the feed's (office.layout.ref), else the theme's own. The office's ref is
## kept unless the matching bundled variant is present, or the pack name is not a plain pack id (PackIndex.is_pack_id: "./default", "Default",
## "default/../school"), which names no pack: the theme draws its own, as for a ref without a pack. For a sport world:
## a ref whose pack is not here stays (on its way: a pack the app downloads); a ref whose pack is here without that
## layout (the server's theme table names `default:soccer_stadium`) is looked up in the packs here, the theme's own
## pack first, then the feed's packs. The layout found is drawn when it is the theme's own or names this world; one
## that names no world or another (the wizard's `default:studio`) gives way to the theme's own layout, as does a layout
## nothing here has. The ref stays when this app has neither.
static func layout_ref(office: Dictionary) -> String:
	var theme := theme_of(office)
	var own := String(LAYOUTS.get(theme, LAYOUTS[OFFICE]))
	var l: Variant = office.get("layout", null)
	var ref := String((l as Dictionary).get("ref", "")) if l is Dictionary else ""
	if not ref.contains(":"):
		return own
	var parts := ref.split(":", true, 1)
	if not PackIndex.is_pack_id(parts[0]) or shut_world(office) or _theme_only(office, parts[0], parts[1]):
		return own   # no pack's name, a world this build does not open, or a world only its own theme opens (the
		# school): this theme draws its own layout
	if theme == OFFICE:
		return _office_variant(office, ref)
	if not PackIndex.has_pack(parts[0]):
		return ref   # a pack on its way (downloaded later)
	var mine := _has_layout(own)
	for pack: String in [parts[0]] + Array(_packs_here(office, own.split(":")[0])):
		var entry := _layout_entry(pack, parts[1])
		if not entry.is_empty():
			var found := "%s:%s" % [pack, parts[1]]
			return found if found == own or _world_of(entry) == theme or not mine else own
	return own if mine else ref


## The world that draws this office: the layout's "world" when it names one and its pack is here (the app's own packs,
## or one already mounted), else the theme. Always a word: office, soccer, padel, or another world a pack names; a
## world only its own theme opens (THEME_ONLY) only when the theme names it.
static func kind_of(office: Dictionary) -> String:
	var ref := layout_ref(office).split(":", true, 1)
	if ref.size() == 2 and PackIndex.has_pack(ref[0]):
		var w := _world_of(_layout_entry(ref[0], ref[1]))
		if not w.is_empty() and (not THEME_ONLY.has(w) or w == theme_of(office)):
			return w
	return theme_of(office)


## The layout the office's scene draws for the feed's ref (office.gd): the ref itself; but a layout that names a world
## only its own theme opens (THEME_ONLY) gives way to the office's own layout once its pack is here to tell, and so
## does a ref whose pack name is not a plain pack id (PackIndex.is_pack_id), which names no pack. A feed whose theme is
## such a world in a build that does not open it (shut_world: a hosted classroom in a build for everyone) gets the
## office's own layout whatever its ref: the classroom's pack is not in that build to tell.
static func office_layout(office: Dictionary, ref: String) -> String:
	var parts := ref.split(":", true, 1)
	if parts.size() == 2 and (not PackIndex.is_pack_id(parts[0]) or shut_world(office)
			or _theme_only(office, parts[0], parts[1])):
		return String(LAYOUTS[OFFICE])
	return _office_variant(office, ref)


## True when the feed's theme is a world only its own theme opens (THEME_ONLY: the school) and this build does not
## open it (FeatureGate): the feed of a hosted classroom in a build for everyone, which opens it as the office
## (theme_of). Its layout is the classroom's (the server names it), whose pack such a build does not have: the office
## draws its own studio (office_layout, layout_ref), as a build without the school has always shown.
static func shut_world(office: Dictionary) -> bool:
	var named := named_theme(office)
	return THEME_ONLY.has(named) and not opens(named)


## True when this office is an office (the studio and its people at desks), not a sport world.
static func is_office(office: Dictionary) -> bool:
	return kind_of(office) == OFFICE


## The scene for this office's world (SCENES), or the plain sport world for a world without its own scene.
static func scene_path(office: Dictionary) -> String:
	var k := kind_of(office)
	return String(SCENES.get(k, FALLBACK))


## The world, ready to add to the tree: an Office (the office scene, or a SportWorld, which is one). `office_scene`: the
## office's scene when the caller has it loaded already (main.gd preloads it).
static func instantiate(office: Dictionary, office_scene: PackedScene = null) -> Office:
	var path := scene_path(office)
	var ps := office_scene if office_scene != null and path == String(SCENES[OFFICE]) else load(path) as PackedScene
	var node := ps.instantiate() if ps != null else null
	if node is SchoolWorld:
		(node as SchoolWorld).garden = is_garden(office)
	if node is Office:
		return node as Office
	if node != null:
		node.free()
	push_error("worlds: %s is not a world scene; drawing the office" % path)
	return (load(String(SCENES[OFFICE])) as PackedScene).instantiate() as Office


## The HUD for this office's world: the office's HUD for the office (a world the office's scene draws), the school's
## for the school (SchoolHud: the class's stars and today's tasks), else the world's (WorldHud).
static func hud(office: Dictionary) -> Hud:
	if scene_path(office) == String(SCENES[OFFICE]):
		return Hud.new()
	if is_garden(office):
		return preload("res://app/worlds/school/garden_hud.gd").new()
	return SchoolHud.new() if kind_of(office) == "school" else WorldHud.new()


## The demo feed for a start's options (Bench.parse_user_args): --world=soccer opens the soccer club's demo; anything
## else, a world whose demo is not here, or one this build does not open (opens), the office's (`office_demo`).
static func demo_feed(args: Dictionary, office_demo: String) -> String:
	var kind := String(args.get("world", "")).to_lower()
	var path := String(DEMOS.get(kind, office_demo)) if opens(kind) else office_demo
	return path if FileAccess.file_exists(path) else office_demo


## The packs here to look in for a layout: `first`, then the feed's packs (office.packs), each once.
static func _packs_here(office: Dictionary, first: String) -> PackedStringArray:
	var out := PackedStringArray([first])
	var packs: Variant = office.get("packs", [])
	for p: Variant in packs if packs is Array else []:
		var id := String((p as Dictionary).get("id", "")) if p is Dictionary else String(p)
		if not id.is_empty() and not out.has(id):
			out.append(id)
	var here := PackedStringArray()
	for id in out:
		if PackIndex.has_pack(id):
			here.append(id)
	return here


## True when the layout "<pack>:<id>" names a world only its own theme opens (THEME_ONLY) and the feed's theme is
## another one. Its pack must be here to tell (a pack on its way is asked again once it is in).
static func _theme_only(office: Dictionary, pack: String, id: String) -> bool:
	if not PackIndex.has_pack(pack):
		return false
	var w := _world_of(_layout_entry(pack, id))
	return THEME_ONLY.has(w) and w != theme_of(office)


## Whether this app has a layout ("<pack>:<layout>").
static func _has_layout(ref: String) -> bool:
	var parts := ref.split(":", true, 1)
	return parts.size() == 2 and PackIndex.has_pack(parts[0]) and not _layout_entry(parts[0], parts[1]).is_empty()


## The world a layout entry names ("world"), in lower case; "" when it names none.
static func _world_of(entry: Dictionary) -> String:
	var w: Variant = entry.get("world", null)
	return (w as String).strip_edges().to_lower() if w is String else ""


## The pack's layout entry itself (not merged with its details file), or {}.
static func _layout_entry(pack: String, id: String) -> Dictionary:
	for l: Variant in PackIndex.manifest(pack).get("layouts", []):
		if l is Dictionary and (id.is_empty() or String((l as Dictionary).get("id", "")) == id):
			return l
	return {}
