extends Node
## Checks the shader catalogue (ShaderCatalogue, decision 82): that it lists every kind of material the demo office
## draws once its people and pets are in, with each layout of the app's own pack and all its floors, every kind
## the app's own characters and pets and the athletes are drawn with, and every kind a club draws once its people are in,
## with its match (so the export bakes their shaders), that a saved copy has the same shader as the material it copies,
## and that it holds no pictures (only empty stand-ins, and gradients and curves, which are small). Also that the people
## of the office and of the clubs are drawn with the kinds that a first start builds before they appear (decision 81).
## When it fails after a change to a material the app makes in code, make the catalogue again:
##   Godot --headless --path client res://tools/shader_catalogue.tscn
## A scene, not a --script run (the office uses the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_shader_catalogue.tscn      (TEST_VERBOSE=1 prints every check)

const Tool := preload("res://tools/shader_catalogue.gd")

var checks := 0
var failed := 0
var verbose := OS.get_environment("TEST_VERBOSE") == "1"


func check(ok: bool, what: String) -> void:
	checks += 1
	if not ok:
		failed += 1
		print("FAIL: ", what)
	elif verbose:
		print("ok: ", what)


func _ready() -> void:
	var cat := load(ShaderCatalogue.PATH) as ShaderCatalogue
	check(cat != null and not cat.materials.is_empty(), "the catalogue loads, with materials")
	if cat == null:
		_end()
		return
	var listed := {}
	ShaderCatalogue.add_kinds(listed, cat.materials)
	var kinds := {}
	for id: String in Tool.layouts():
		kinds.merge(await Tool.office_kinds(self, 0, false, Tool.all_floors_feed(id),
			_as_built.bind("office (%s)" % id)))
	check(kinds.size() > 10, "the demo office draws many kinds of material (%d)" % kinds.size())
	var missing := PackedStringArray()
	var copies_differ := PackedStringArray()
	for k: String in kinds:
		if not listed.has(k):
			missing.append(k)
		if ShaderCatalogue.key(ShaderCatalogue.copy_of(kinds[k])) != k:
			copies_differ.append(k)
	check(missing.is_empty(), "the catalogue lists every kind the demo office draws, every floor shown; %d missing (make it again):\n  %s"
		% [missing.size(), "\n  ".join(missing)])
	var cast := Tool.cast_kinds()
	cast.merge(Tool.cast_kinds(Athletes.PACK))
	var cast_missing := PackedStringArray()
	for k: String in cast:
		if not listed.has(k):
			cast_missing.append(k)
	check(cast.size() >= 2 and cast_missing.is_empty(),
		"the catalogue lists every kind the app's own cast and the athletes draw with (%d); %d missing (make it again):\n  %s"
		% [cast.size(), cast_missing.size(), "\n  ".join(cast_missing)])
	var clubs := Tool.clubs()
	check(clubs.has("soccer") and clubs.has("padel") and clubs.has("marina") and clubs.has("summit") and not clubs.has("garden"),
		"the clubs that every build opens are looked at (%s)" % ", ".join(clubs))
	for world: String in clubs:
		var data := Tool.Library.snapshot_for(Tool.Library.make(world))
		var club := await Tool.club_kinds(self, data, 0, true, _as_built.bind("%s club" % world))
		var club_missing := PackedStringArray()
		for k: String in club:
			if not listed.has(k):
				club_missing.append("%s: %s" % [(club[k] as Material).resource_name, k])
			if ShaderCatalogue.key(ShaderCatalogue.copy_of(club[k])) != k:
				copies_differ.append(k)
		check(club.size() > 10 and club_missing.is_empty(),
			"the catalogue lists every kind the %s club draws (%d); %d missing (make it again):\n  %s"
			% [world, club.size(), club_missing.size(), "\n  ".join(club_missing)])
	check(copies_differ.is_empty(), "a saved copy has the shader of what it copies; %d do not:\n  %s"
		% [copies_differ.size(), "\n  ".join(copies_differ)])
	var pictures := PackedStringArray()
	for m: Material in cat.materials:
		for p: Dictionary in m.get_property_list():
			var v: Variant = m.get(p["name"]) if int(p["type"]) == TYPE_OBJECT else null
			if v is Texture2D and not (v is PlaceholderTexture2D or v is GradientTexture1D or v is CurveTexture
					or v is CurveXYZTexture):
				pictures.append("%s.%s" % [m.resource_name, p["name"]])
	check(pictures.is_empty(), "no pictures in the catalogue: %s" % ", ".join(pictures))
	var code := ShaderCatalogue.copy_of(ConnectScreen.gradient_material()) as ShaderMaterial
	check(code.shader != null and code.shader.resource_path.is_empty() and code.shader.code.contains("canvas_item"),
		"a shader made in code is saved with its code")
	var sky := ShaderMaterial.new()
	sky.shader = load("res://app/office/office_sky.gdshader")
	check((ShaderCatalogue.copy_of(sky) as ShaderMaterial).shader == sky.shader, "a shader from a file stays that file")
	_end()


## Each surface of the people's models (not what they put on) is drawn with a kind of material that a first start builds
## before they appear (OfficeCharacter.drawn_materials). Else that work is for nothing, and the right one is built as the
## first of them comes in.
func _as_built(office: Office, where: String) -> void:
	var surfaces := 0
	var others := {}
	for c: OfficeCharacter in office.characters.values():
		for mi: MeshInstance3D in c.model.find_children("*", "MeshInstance3D"):
			for s in mi.mesh.get_surface_count():
				surfaces += 1
				var src := mi.mesh.surface_get_material(s)
				var drawn := mi.get_active_material(s)
				var built := {}
				ShaderCatalogue.add_kinds(built, office._cast_materials(mi.name, src, c.info))
				if drawn != src and not built.has(ShaderCatalogue.key(drawn)):
					others["%s %s %s" % [c.def.get("id", ""), mi.name, src.resource_name]] = true
	check(surfaces > 0 and others.is_empty(),
		"the people of the %s are drawn with what is built before they appear (%d surfaces); not: %s"
		% [where, surfaces, ", ".join(others.keys())])


func _end() -> void:
	print("test_shader_catalogue: %d checks, %s" % [checks, "ok" if failed == 0 else "%d failed" % failed])
	AppQuit.quit(get_tree(), 1 if failed > 0 else 0)
