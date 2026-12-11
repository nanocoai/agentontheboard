extends Node
## Checks the rules for bought things in the office (OfficeItems): what stands at a desk when its person has not
## chosen (the newest desk items, up to the desk's spots, more with a big desk; the newest floor items), and whose
## cards stand on which desk; and a model's vertex colours (glTF COLOR_0), which tint its base colour.
## A scene, not a --script run: OfficeItems uses the app's autoloads (Feed), which a --script run compiles without.
## After an import:
##   Godot --headless --path client res://tests/test_items.tscn

var checks := 0
var failed := 0


func _ready() -> void:
	var cat := OfficeItems.catalog({"catalog": [
		{"id": "duck", "item": "p:duck", "slot": "desk"},
		{"id": "lamp", "item": "p:lamp", "slot": "desk"},
		{"id": "books", "item": "p:books", "slot": "desk"},
		{"id": "bonsai", "item": "p:bonsai", "slot": "desk"},
		{"id": "fridge", "item": "p:fridge", "slot": "floor"},
		{"id": "plant", "item": "p:plant", "slot": "floor"},
		{"id": "arcade", "item": "p:arcade", "slot": "floor"},
		{"id": "keys", "item": "p:keys", "slot": "gear"},
		{"id": "cap", "item": "p:cap", "slot": "hat"},
		{"id": "big", "item": "p:big", "slot": "deskset"},
	]})
	_eq(cat.size(), 10, "the catalogue by id")
	var desk := {"spots": 3, "big_spots": 5, "big_desks": ["big"], "floor_spots": 2}
	var owned := ["cap", "duck", "fridge", "lamp", "keys", "books", "plant", "bonsai", "arcade"]
	_eq(OfficeItems.auto_shown(owned, cat, desk), ["lamp", "books", "bonsai", "plant", "arcade"],
		"no choice: the three newest desk items and the two newest floor items, never worn things or gear")
	_eq(OfficeItems.auto_shown(owned + ["big"], cat, desk), ["duck", "lamp", "books", "bonsai", "plant", "arcade"],
		"a big desk owned: up to five desk items")
	_eq(OfficeItems.auto_shown(["duck", "fridge"], cat, {}), ["duck", "fridge"], "without the desk's numbers: 3 and 2")
	_eq(OfficeItems.auto_shown([], cat, desk), [], "nothing owned, nothing shown")
	_eq(OfficeItems.auto_shown(["gone", "duck"], cat, desk), ["duck"], "an item no longer on sale is left out")

	var cards := OfficeItems.cards_by_owner({"cards": [
		{"id": "c1", "item": "p:c1", "owner": "alice"},
		{"id": "c2", "item": "p:c2"},
		{"id": "c3", "item": "p:c3", "owner": "bob"},
		{"id": "c4", "item": "p:c4", "owner": "alice"},
		{"id": "c5", "owner": "bob"},
		"not a card",
	]})
	_eq(cards, {"alice": ["p:c1", "p:c4"], "bob": ["p:c3"]}, "cards by owner, in the collection's order; unowned and art-less ones left out")
	_eq(OfficeItems.cards_by_owner({}), {}, "no collectibles section")
	_vertex_colours()

	print("test_items: %d checks, %d failed" % [checks, failed])
	get_tree().quit(1 if failed else 0)


## A model as Godot imports a glTF file: a mesh with vertex colours on one surface and none on another, each with a
## material that leaves them off.
func _vertex_colours() -> void:
	var mesh := ArrayMesh.new()
	var tri := PackedVector3Array([Vector3.ZERO, Vector3.RIGHT, Vector3.UP])
	var with := []
	with.resize(Mesh.ARRAY_MAX)
	with[Mesh.ARRAY_VERTEX] = tri
	with[Mesh.ARRAY_COLOR] = PackedColorArray([Color.GREEN, Color.GREEN, Color.DARK_GREEN])
	var without := []
	without.resize(Mesh.ARRAY_MAX)
	without[Mesh.ARRAY_VERTEX] = tri
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, with)
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, without)
	var leaves := StandardMaterial3D.new()
	var bark := StandardMaterial3D.new()
	mesh.surface_set_material(0, leaves)
	mesh.surface_set_material(1, bark)
	var root := Node3D.new()
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	root.add_child(mi)
	mi.owner = root
	var scene := PackedScene.new()
	scene.pack(root)
	root.free()
	_eq(ItemArt.use_vertex_colours(scene), 1, "one material switched on")
	_eq(leaves.vertex_color_use_as_albedo, true, "the surface with vertex colours: its material uses them")
	_eq(bark.vertex_color_use_as_albedo, false, "the surface without: its material as it was")
	var copy := scene.instantiate()
	var got := ((copy.get_child(0) as MeshInstance3D).mesh.surface_get_material(0) as BaseMaterial3D).vertex_color_use_as_albedo
	copy.free()
	_eq(got, true, "a copy of the model shares the switched material")
	_eq(ItemArt.use_vertex_colours(scene), 0, "once: nothing more to switch")


func _eq(got: Variant, want: Variant, what: String) -> void:
	checks += 1
	if typeof(got) != typeof(want) or got != want:
		failed += 1
		printerr("FAIL %s: got %s, want %s" % [what, var_to_str(got), var_to_str(want)])
	elif OS.get_environment("TEST_VERBOSE") == "1":
		print("ok %s" % what)
