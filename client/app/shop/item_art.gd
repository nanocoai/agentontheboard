class_name ItemArt
extends RefCounted
## What the shop and the office draw for a catalogue item: the pack item its `item` ref names (a model, a 256 px
## icon, a card face; spec/docs/packs.md "Items"), with plain fallbacks (an emoji by slot) while a pack has no art
## for it. Loads each picture and model once.

const PackIndex := preload("res://app/office/pack_index.gd")

## Where a desk item goes (the feed's slot for desk items is its place).
const PLACES := ["desk", "floor", "gear", "shelf"]
## Slots a person wears (the rest stand at the desk or follow them).
const WORN := ["hat", "back", "aura", "smack", "shirt", "feet", "hands", "neck"]
const SLOT_EMOJI := {
	"hat": "🎩", "back": "🎒", "aura": "✨", "outfit": "👔", "deskset": "🖥️", "chair": "🪑", "pet": "🐾", "smack": "🔨",
	"desk": "🪴", "floor": "🪴", "gear": "⌨️", "office": "🏢", "card": "🃏", "smoke": "🚬", "racket": "🎾",
	"shirt": "👕", "feet": "👟", "hands": "🧤", "neck": "🧣", "celebration": "🎉", "shelf": "🏆",
}
const SLOT_WORDS := {
	"hat": "Worn on the head", "back": "Worn on the back", "aura": "An aura around you", "outfit": "An outfit",
	"deskset": "Your desk", "chair": "Your chair", "pet": "Follows you around", "smack": "What you tap late people with",
	"desk": "Stands on your desk", "floor": "Stands by your desk", "gear": "Always at your desk",
	"shirt": "Worn on the body", "feet": "Worn on your feet", "hands": "Worn on your hands", "neck": "Worn round your neck",
	"celebration": "What you do when you score or win", "shelf": "Stands on the trophy shelf", "racket": "What you play padel with",
}

static var _icons := {}
static var _scenes := {}


## "pack:id" → ["pack", "id"] (["", ""] when it is not a ref).
static func split(ref: String) -> PackedStringArray:
	var i := ref.find(":")
	if i <= 0:
		return PackedStringArray(["", ""])
	return PackedStringArray([ref.left(i), ref.substr(i + 1)])


## The pack's entry for an item ref ({} when the pack or the item is not here), with "_dir": the pack's folder.
static func pack_item(ref: String) -> Dictionary:
	var p := split(ref)
	if p[0].is_empty() or not PackIndex.has_pack(p[0]):
		return {}
	var it: Dictionary = PackIndex.item(p[0], p[1]).duplicate()
	if not it.is_empty():
		it["_dir"] = PackIndex.pack_dir(p[0])
	return it


## The item's shop icon, or null.
static func icon(ref: String) -> Texture2D:
	if _icons.has(ref):
		return _icons[ref]
	var it := pack_item(ref)
	var tex: Texture2D = null
	var file := String(it.get("icon", ""))
	if not file.is_empty() and not file.contains(".."):
		tex = _texture(String(it["_dir"]).path_join(file))
	_icons[ref] = tex
	return tex


## A collectible's card face (512 x 768), or null.
static func card_face(ref: String) -> Texture2D:
	var key := "card|" + ref
	if _icons.has(key):
		return _icons[key]
	var it := pack_item(ref)
	var tex: Texture2D = null
	var file := String(it.get("card", ""))
	if not file.is_empty() and not file.contains(".."):
		tex = _texture(String(it["_dir"]).path_join(file))
	_icons[key] = tex
	return tex


## The item's model, or null (auras and cards have none).
static func model(ref: String) -> PackedScene:
	if _scenes.has(ref):
		return _scenes[ref]
	var it := pack_item(ref)
	var sc: PackedScene = null
	var file := String(it.get("model", ""))
	if not file.is_empty() and not file.contains(".."):
		var path := String(it["_dir"]).path_join(file)
		if ResourceLoader.exists(path):
			sc = AppQuit.load_now(path, "PackedScene") as PackedScene
			if sc != null:
				use_vertex_colours(sc)
	_scenes[ref] = sc
	return sc


## glTF: a model's vertex colours (COLOR_0) tint its base colour. Godot's importer keeps them in the mesh but leaves
## them off in the material, so a part whose colours a bake merged into COLOR_0 would come out white. This switches
## them on in the model's own materials, once (its copies share them), without making a copy of the scene. A
## material on a surface without colours is not changed by it (the colour there is white). Returns how many it set.
static func use_vertex_colours(scene: PackedScene) -> int:
	var st := scene.get_state()
	var done := 0
	for i in st.get_node_count():
		for p in st.get_node_property_count(i):
			if st.get_node_property_name(i, p) != "mesh":
				continue
			var mesh := st.get_node_property_value(i, p) as ArrayMesh
			if mesh == null:
				continue
			for s in mesh.get_surface_count():
				var m := mesh.surface_get_material(s) as BaseMaterial3D
				if m != null and not m.vertex_color_use_as_albedo and mesh.surface_get_format(s) & Mesh.ARRAY_FORMAT_COLOR:
					m.vertex_color_use_as_albedo = true
					done += 1
	return done


static func _texture(path: String) -> Texture2D:
	if ResourceLoader.exists(path):
		return ResourceLoader.load(path, "Texture2D") as Texture2D
	if FileAccess.file_exists(path):
		var img := Image.load_from_file(path)
		if img != null and not img.is_empty():
			return ImageTexture.create_from_image(img)
	return null


## A new copy of an item's model (null without one), a downloaded pack's checked first (PackSafety): the caller
## owns it.
static func instance(ref: String) -> Node3D:
	var scene := model(ref)
	if scene == null:
		return null
	var inst := scene.instantiate()
	var packs := (Engine.get_main_loop() as SceneTree).root.get_node_or_null("Packs")
	if packs != null and packs.call("downloaded", split(ref)[0]) and not PackSafety.clean(inst)["ok"]:
		inst.free()
		return null
	if not (inst is Node3D):
		inst.free()
		return null
	return inst as Node3D


## What kind of thing a catalogue item is, as a key of SLOT_WORDS and SLOT_EMOJI: where it goes (its slot), or its tab
## for a thing that nobody wears (a racket waits for the court: the feed sends no slot for it).
static func kind(cat: Dictionary) -> String:
	return String(cat.get("slot", cat.get("tab", "")))


static func emoji(cat: Dictionary) -> String:
	return String(SLOT_EMOJI.get(kind(cat), "🎁"))


static func rarity_colour(r: String) -> Color:
	return Ui.RARITY.get(r, Ui.RARITY["common"])


static func is_place(slot: String) -> bool:
	return slot in PLACES


## The aura's look from its pack entry: {fx, colour}; a fallback by the item id's words.
static func aura(ref: String) -> Dictionary:
	var it := pack_item(ref)
	var fx := String(it.get("fx", ""))
	if fx.is_empty():
		var id := split(ref)[1]
		for k: String in ["galaxy", "lightning", "sparkles", "ring"]:
			if id.contains(k):
				fx = k
		if fx.is_empty():
			fx = "ring"
	var looks := {"ring": Color("5ff5d2"), "sparkles": Color("ffd166"), "lightning": Color("7cc7ff"), "galaxy": Color("b388ff")}
	var col: Color = Color(String(it.get("colour", ""))) if String(it.get("colour", "")).begins_with("#") else looks.get(fx, Ui.MINT)
	return {"fx": fx, "colour": col}
