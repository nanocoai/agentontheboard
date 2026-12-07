extends Node
## Checks the office pet (OfficePet) with the default pack's robo-pup and a bot: the model (8 bones, the 5 clips,
## the tricks play once), where it waits at a desk, its tricks and lines while it waits, that it follows its person
## on their walk (never through a desk, never far behind) and up the stairs, that it sits while they sleep, and that
## it pops over when they are suddenly far away. Also a shop pet that is its item's own model (no skeleton): it waits
## and follows the same way, breathing while it waits and hopping while it walks; and one that stays (the web's
## parrot), which waits at its person's own desk wherever they are. And that it draws with the materials the office
## builds ahead before a pet appears (OfficePet.upgraded_material, decision 81). Frames are stepped by hand (60 a
## second).
## A scene, not a --script run: the characters use the app's autoloads (Bench), which a --script run compiles
## without. After an import:
##   Godot --headless --path client res://tests/test_pet.tscn      (TEST_VERBOSE=1 prints every check)

const PackIndex := preload("res://app/office/pack_index.gd")
const LAYOUT := "res://packs/default/office/layout.json"
const PACK := "default"
const DT := 1.0 / 60.0

var checks := 0
var failed := 0
var desks: Array = []   ## [Rect2 of the desk top, 0.15 m inside its outline]
var desk_of: Dictionary = {}   ## seat id -> {position, size}, as Office.desk_at gives it
var nav: OfficeNav
var seats: Dictionary = {}


func _ready() -> void:
	var layout: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(LAYOUT))
	for d: Dictionary in layout.get("desks", []):
		var p: Array = d["position"]
		var s: Array = d["size"]
		desks.append(Rect2(float(p[0]) - float(s[0]) / 2.0 + 0.15, float(p[2]) - float(s[2]) / 2.0 + 0.15,
			float(s[0]) - 0.3, float(s[2]) - 0.3))
		if d.has("seat"):
			desk_of[String(d["seat"])] = {"position": Vector3(p[0], p[1], p[2]), "size": Vector3(s[0], s[1], s[2])}
	nav = OfficeNav.for_layout(layout, "res://packs/default")
	for st: Dictionary in layout.get("seats", []):
		var p: Array = st.get("stand_position", st["position"])
		seats[String(st["id"])] = {"position": Vector3(p[0], p[1], p[2]), "facing": float(st.get("facing", 0.0)),
			"pose": "stand"}

	# the pet in the pack: kind, lines, model, clips
	var pdef := PackIndex.character(PACK, "robo-pup")
	_ok(String(pdef.get("kind", "")) == "pet", "robo-pup is a pet in the default pack")
	var lines: Array = pdef.get("lines", {}).get("trick", [])
	_ok(lines.size() >= 4 and lines.all(func(l: Variant) -> bool: return typeof(l) == TYPE_STRING and String(l).length() <= 80),
		"robo-pup has lines for its tricks, plain and short")
	var dir := PackIndex.pack_dir(PACK)
	var pscene := load(dir.path_join(String(pdef["model"]))) as PackedScene
	_ok(pscene != null, "the pet's model loads")
	var cdef := PackIndex.character(PACK, "bot-mint")
	var cscene := load(dir.path_join(String(cdef["model"]))) as PackedScene

	var person := OfficeCharacter.new()
	add_child(person)
	person.set_process(false)
	_ok(person.setup({"id": "alice", "avatar": {"cast": "default:bot-mint"}}, cdef, dir, cscene), "the person loads")
	person.global_position = seats["desk_05"]["position"]
	_seat(person, "desk_05")
	var pet := OfficePet.new()
	add_child(pet)
	pet.set_process(false)
	_ok(pet.setup(person, "default:robo-pup", pdef, dir, pscene), "the pet loads")
	_materials(pet)
	pet.route_fn = nav.route
	pet.desk_fn = func(id: String) -> Dictionary: return desk_of.get(id, {})
	var sk := pet.model.find_children("*", "Skeleton3D", true, false).front() as Skeleton3D
	var bones := PackedStringArray()
	for i in sk.get_bone_count():
		bones.append(sk.get_bone_name(i))
	_ok(bones == PackedStringArray(["root", "body", "head", "tail", "legFL", "legFR", "legBL", "legBR"]),
		"the pet skeleton: %s" % ", ".join(bones))
	for m in ["idle", "walk", "sit", "jump", "snap"]:
		_ok(pet.anim.has_animation(m), "clip %s" % m)
	_ok(pet.anim.get_animation("jump").loop_mode == Animation.LOOP_NONE and pet.anim.get_animation("snap").loop_mode == Animation.LOOP_NONE
		and pet.anim.get_animation("walk").loop_mode == Animation.LOOP_LINEAR, "the tricks play once; the trot loops")
	var said: Array[String] = []
	pet.said.connect(func(text: String, _secs: float) -> void: said.append(text))

	# it pops up at the web's spot by the desk: on its person's right, at the desk's front corner, clear of the desk
	_frames(person, pet, 1)
	var spot := _corner("desk_05", 1.0)
	_ok(pet.visible and pet.shown() and pet.global_position.distance_to(spot) < 0.01,
		"it appears by the desk at %s (is %s)" % [spot, pet.global_position])
	_ok(_clear_of_desks(pet.global_position), "its spot is clear of the desks")

	# tricks and lines while it waits: at 3 s, then every 7.6 s, jump and snap in turn; it stays put
	var tricks: Array[String] = []
	var t := 0.0
	var last := ""
	while t < 20.0:
		_frames(person, pet, 1)
		t += DT
		if pet.move in ["jump", "snap"] and pet.move != last:
			tricks.append(pet.move)
		last = pet.move
	_ok(tricks == ["jump", "snap", "jump"], "three tricks in 20 s, in turn: %s" % [tricks])
	_ok(said.size() == 3 and said.all(func(s: String) -> bool: return s in lines), "a line after each trick: %s" % [said])
	_ok(pet.global_position.distance_to(spot) < 0.05, "it stays by the desk while it waits (%.3f m off)" % pet.global_position.distance_to(spot))

	# its person walks to another desk: the pet follows along their path, never through a desk, never far behind
	var target: Vector3 = seats["desk_13"]["position"]
	person.walk_to(nav.route(person.global_position, target))
	var worst_gap := 0.0
	var through_desk := 0
	var frames := 0
	while person.is_walking() and frames < 60 * 30:
		_frames(person, pet, 1)
		frames += 1
		worst_gap = maxf(worst_gap, pet.global_position.distance_to(person.global_position))
		if not _clear_of_desks(pet.global_position):
			through_desk += 1
	_ok(not person.is_walking(), "the person arrives (%.1f s)" % (frames * DT))
	_ok(through_desk == 0, "the pet never walks through a desk (%d frames inside one)" % through_desk)
	_ok(worst_gap < 4.0, "it keeps up: at most %.2f m from its person on the way" % worst_gap)
	_seat(person, "desk_13")
	for i in 60 * 4:
		_frames(person, pet, 1)
		if not _clear_of_desks(pet.global_position):
			through_desk += 1
	# at the desk's front corner on the side it came from
	var off13 := minf(pet.global_position.distance_to(_corner("desk_13", 1.0)), pet.global_position.distance_to(_corner("desk_13", -1.0)))
	_ok(off13 < 0.15, "within 4 s it waits at a front corner of the new desk (%.2f m off, at %s)" % [off13, pet.global_position])
	_ok(through_desk == 0, "and gets there round the desk (%d frames inside one)" % through_desk)
	var to_person: Vector3 = person.global_position - pet.global_position
	_ok(absf(angle_difference(pet.rotation.y, atan2(to_person.x, to_person.z))) < 0.2, "it faces its person")

	# upstairs: it takes the stairs behind its person
	person.settle_turn = false
	person.walk_to(nav.route(person.global_position, seats["meeting_a"]["position"]))
	frames = 0
	while person.is_walking() and frames < 60 * 40:
		_frames(person, pet, 1)
		frames += 1
	for i in 60 * 5:
		_frames(person, pet, 1)
	_ok(absf(pet.global_position.y - person.global_position.y) < 0.05 and person.global_position.y > 4.0,
		"it followed its person upstairs (pet at y %.2f, person at y %.2f)" % [pet.global_position.y, person.global_position.y])
	_ok(pet.global_position.distance_to(person.global_position) < 2.5, "and waits near them (%.2f m)" % pet.global_position.distance_to(person.global_position))

	# its person sleeps: it sits, and does no tricks
	person.asleep = true
	tricks.clear()
	for i in 60 * 20:
		_frames(person, pet, 1)
		if pet.move in ["jump", "snap"]:
			tricks.append(pet.move)
	_ok(pet.move == "sit" and tricks.is_empty(), "it sits while its person sleeps (%s, %d trick frames)" % [pet.move, tricks.size()])
	person.asleep = false

	# its person is suddenly far away (a jump in the feed): it pops over to them
	_seat(person, "desk_00")
	person.global_position = seats["desk_00"]["position"]
	var popped := false
	for i in 60 * 2:
		_frames(person, pet, 1)
		popped = popped or not pet.shown()
	var spot00 := _corner("desk_00", 1.0)
	_ok(popped and pet.shown() and pet.visible and pet.global_position.distance_to(spot00) < 0.05,
		"it pops over to its person's desk (%.2f m off the spot)" % pet.global_position.distance_to(spot00))
	_ok(_clear_of_desks(pet.global_position), "and that spot is clear of the desks")

	pet.queue_free()
	_model_pets(person, dir)
	print("test_pet: %d checks, %d failed" % [checks, failed])
	get_tree().quit(1 if failed > 0 else 0)


## Shop pets that are their item's own model: one that follows, one that stays.
func _model_pets(person: OfficeCharacter, dir: String) -> void:
	var scene := load(dir.path_join("items/cap.glb")) as PackedScene   # any item model stands in for one
	person.global_position = seats["desk_05"]["position"]
	_seat(person, "desk_05")
	var pet := OfficePet.new()
	add_child(pet)
	pet.set_process(false)
	_ok(pet.setup(person, "item:default:cap", {"id": "cap", "kind": "pet"}, dir, scene), "a pet that is an item's own model loads")
	pet.route_fn = nav.route
	pet.desk_fn = func(id: String) -> Dictionary: return desk_of.get(id, {})
	_ok(pet.anim == null and pet.tricks.is_empty(), "no clips: no tricks")
	_frames(person, pet, 1)
	_ok(pet.shown() and pet.global_position.distance_to(_corner("desk_05", 1.0)) < 0.01, "it waits at the desk's corner too")
	var low := INF
	var high := -INF
	for i in 60:
		_frames(person, pet, 1)
		low = minf(low, pet.model.position.y)
		high = maxf(high, pet.model.position.y)
	_ok(high - low > 0.005 and high - low < 0.03, "a small breath while it waits (%.3f m)" % (high - low))
	person.walk_to(nav.route(person.global_position, seats["desk_13"]["position"]))
	var hop := 0.0
	var worst := 0.0
	var frames := 0
	while person.is_walking() and frames < 60 * 30:
		_frames(person, pet, 1)
		frames += 1
		hop = maxf(hop, pet.model.position.y)
		worst = maxf(worst, pet.global_position.distance_to(person.global_position))
	_ok(hop > 0.03 and hop <= 0.05 + 0.001, "it hops while it follows (%.3f m)" % hop)
	_ok(worst < 4.0, "and keeps up (%.2f m at most)" % worst)
	pet.queue_free()
	# one that stays: at its person's own desk, wherever they go; at the new desk when their seat changes
	_seat(person, "desk_13")
	var bird := OfficePet.new()
	add_child(bird)
	bird.set_process(false)
	_ok(bird.setup(person, "item:default:cap", {"id": "cap", "kind": "pet", "stays": true}, dir, scene) and bird.stays,
		"a pet that stays loads")
	bird.desk_fn = func(id: String) -> Dictionary: return desk_of.get(id, {})
	_frames(person, bird, 1)
	var perch := _corner("desk_13", 1.0)
	_ok(bird.shown() and bird.global_position.distance_to(perch) < 0.01, "it waits at its person's desk (%s)" % bird.global_position)
	person.walk_to(nav.route(person.global_position, seats["desk_00"]["position"]))
	frames = 0
	var moved := 0.0
	while person.is_walking() and frames < 60 * 30:
		_frames(person, bird, 1)
		frames += 1
		moved = maxf(moved, bird.global_position.distance_to(perch))
	_ok(not person.is_walking() and moved < 0.01, "it stays there while they walk away (%.3f m)" % moved)
	_seat(person, "desk_00")
	_frames(person, bird, 1)
	_ok(bird.global_position.distance_to(_corner("desk_00", 1.0)) < 0.01, "their seat changed: it is at the new desk")
	bird.queue_free()


## The waiting spot at a desk's front corner, on its sitter's right (sgn 1) or left (-1). The default layout's sitters
## face +z, so their right is -x and the desk's front is its +z side.
func _corner(seat_id: String, sgn: float) -> Vector3:
	var d: Dictionary = desk_of[seat_id]
	var c: Vector3 = d["position"]
	var size: Vector3 = d["size"]
	return Vector3(c.x - sgn * (size.x / 2.0 + OfficePet.CORNER_OUT), 0.0, c.z + size.z / 2.0 + OfficePet.FRONT_OUT)


## The office builds a pet's pipelines before it appears, for OfficePet.upgraded_material of each surface's own
## material (decision 81): the pet must draw with materials of the same kind (signature), or the build was for nothing.
func _materials(pet: OfficePet) -> void:
	var same := true
	var upgraded := 0
	for mi: MeshInstance3D in pet.model.find_children("*", "MeshInstance3D", true, false):
		for s in mi.get_surface_override_material_count():
			var want := OfficePet.upgraded_material(mi.mesh.surface_get_material(s))
			var have := mi.get_surface_override_material(s)
			if want == null:
				same = same and have == null
				continue
			upgraded += 1
			same = same and have != null and PipelineWarmer.signature(have) == PipelineWarmer.signature(want)
	_ok(same and upgraded > 0, "the pet draws with the materials the office builds ahead (%d surfaces)" % upgraded)
	var body := StandardMaterial3D.new()
	body.resource_name = "body"
	var fur := StandardMaterial3D.new()
	fur.resource_name = "fur"
	fur.roughness = 0.2
	var b := OfficePet.upgraded_material(body)
	var f := OfficePet.upgraded_material(fur)
	_ok(b.clearcoat_enabled and b.rim_enabled and not f.clearcoat_enabled and f.roughness >= 0.8
		and not body.rim_enabled and OfficePet.upgraded_material(ShaderMaterial.new()) == null,
		"a plastic shell gets a clear coat, fur stays matte, the own material is not changed, a shader material is kept")


func _seat(c: OfficeCharacter, id: String) -> void:
	var s: Dictionary = seats[id]
	c.set_meta("seat", s)
	c.set_meta("seat_id", id)
	c.face_dir = float(s["facing"])
	c.settle_turn = true
	c.rotation.y = c.face_dir
	if c.global_position.distance_to(s["position"]) > 3.0 and not c.is_walking():
		c.global_position = s["position"]


func _frames(person: OfficeCharacter, pet: OfficePet, n: int) -> void:
	for i in n:
		person._process(DT)
		pet._process(DT)


func _clear_of_desks(p: Vector3) -> bool:
	if p.y > 2.0:
		return true
	for r: Rect2 in desks:
		if r.has_point(Vector2(p.x, p.z)):
			return false
	return true


func _ok(cond: bool, what: String) -> void:
	checks += 1
	if not cond:
		failed += 1
		printerr("FAIL: " + what)
	elif not OS.get_environment("TEST_VERBOSE").is_empty():
		print("ok: " + what)
