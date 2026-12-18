# SPDX-License-Identifier: Apache-2.0
extends Node
## Godot --headless --path client res://tests/test_skyline.tscn -- --no-intro
## Both variants of the office must open in one visit. A purchase or a material change must
## stay on the correct desk and floor, including after the optional mezzanine is selected.

const PackIndex := preload("res://app/office/pack_index.gd")
const Room := preload("res://app/office/office.tscn")
var _checks := 0
var _failed := 0


func _check(ok: bool, label: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", label)


func _ready() -> void:
	get_tree().create_timer(160.0).timeout.connect(func() -> void:
		print("FAIL: test_skyline stopped at ", _checks)
		get_tree().quit(1))
	await get_tree().process_frame
	var studio := PackIndex.layout("default", "studio")
	var skyline := PackIndex.layout("default", "skyline")
	_check(skyline.get("name") == "Skyline Office", "Skyline is a separate named office layout")
	for key in ["rooms", "navigation", "seats", "desks", "signs", "fixtures"]:
		_check(studio.get(key) == skyline.get(key), "Studio and Skyline share " + key)
	_check(Feed.load_file("res://demo/feed.json") == OK, "the sample office loads")
	var demo := Feed.snapshot.duplicate(true)
	var data := demo.duplicate(true)
	data["office"]["layout"] = {"ref": "default:skyline", "floors": ["ground", "upper"]}
	data["office"]["theme"]["sign_text"] = "Night Owl Press"
	_check(Feed.apply_snapshot(data) == OK, "feed chooses Skyline")
	var room: Office = await _open()
	_check(room.floors_shown == PackedStringArray(["ground", "upper"]), "both floors load")
	_check(room.layout.get("id") == "skyline", "Skyline uses normal office gameplay")
	_check(room.camera_rig.intro_yaw < .5 and room.camera_rig.intro_distance <= 68, "the opening view stays on the open side of the room")
	_check(room.characters.size() == Feed.shown_people().size(), "all shown team members load")
	_check(room.pills != null and room.ambient != null and room.items != null, "pills, ambient motion and purchases are available")
	var lower := room.floors_root.get_node("floor_ground")
	_check(lower.has_node("Downtown"), "city present")
	_check(not lower.find_child("wall_left", true, false).visible, "light comes through the new windows")
	_check(not lower.get_node("Occluders").visible, "old opaque walls do not cull the city")
	_check(room.dressing.signs.has("logo"), "the office name has a live sign")
	var labels := (room.dressing.signs["logo"] as Node).find_children("*", "Label3D", true, false)
	_check(labels.size() == 1 and labels[0].text == "NIGHT OWL PRESS", "custom team name remains readable")
	_check(room.dressing.signs.has("whiteboard"), "whiteboard available")
	for i in 16:
		var desk := lower.find_child("desk_%02d" % i, true, false)
		var chair := lower.find_child("chair_%02d" % i, true, false)
		_check(desk.has_node("Workstation") and chair.has_node("TaskChair"), "premium models follow their shop anchors %02d" % i)
		_check(desk.has_node("desk_%02d_screen" % i), "desk screen retained %02d" % i)
	_check(not lower.find_child("chair_01", true, false).visible, "Bob's purchased chair replaces the normal one")
	var alice: OfficeCharacter = room.characters["alice"]
	_check(is_equal_approx(alice.head_top() * alice.scale.y, alice.def["height_m"]), "item anchors stay in local metres and pills follow the scaled head")
	var glasses := alice.face_mesh.get_node_or_null("ReadingGlasses") as MeshInstance3D
	_check(glasses != null and glasses.position.z > alice.face_mesh.get_aabb().end.z, "spectacles follow the face, clear of its surface")
	_check(glasses != null and glasses.position.y > alice.face_mesh.get_aabb().get_center().y, "reading glasses sit at eye height")
	_check(alice.has_meta("worn_hat"), "headphones still fit")
	var bar := lower.find_child("coffee_bar", true, false).get_node("Kitchen") as Node3D
	var shelf := lower.find_child("bookshelf_1", true, false).get_node("Bookcase") as Node3D
	var pot := lower.find_child("potted_plant_04_1", true, false) as Node3D
	var shop: Dictionary = data["shop"].duplicate(true)
	for upgrade: Dictionary in shop["upgrades"]:
		if upgrade["id"] in ["aquarium", "espresso-bar"]:
			upgrade["done"] = true
	room.items._upgrades(shop)
	_check(not shelf.is_visible_in_tree() and not bar.is_visible_in_tree(), "aquarium and espresso upgrades remove their furniture")
	_check(pot != null and not pot.is_visible_in_tree(), "the shelf plant disappears with its bookcase")
	room.items._upgrades(data["shop"])
	_check(pot != null and pot.is_visible_in_tree(), "shelf plant returns with its bookcase")
	_check(shelf.is_visible_in_tree() and bar.is_visible_in_tree(), "returning the original shelves and bar restores the new art")
	var upper := room.floors_root.get_node("floor_upper")
	_check(not upper.get_node("Downtown").visible, "two floors draw the city only once")
	var plaque := upper.get_node("BalconyName").find_children("*", "Label3D", true, false)
	_check(plaque.size() == 1 and plaque[0].text == "NIGHT OWL PRESS", "the team name is visible on the upper railing")
	_check(upper.find_child("meeting_door", true, false) != null, "meeting room doors are retained")
	_check(room.dressing.signs.has("meeting_tv_screen") and room.dressing.signs.has("focus_1_plate"), "meeting and focus signs remain")
	_check(room.route(room.seats["desk_01"]["position"], room.seats["desk_13"]["position"]).size() > 1, "routes between desks still work")
	var evening: EveningCycle = room.get_node("Evening")
	var city := (lower.get_node("Downtown") as MeshInstance3D).material_override as ShaderMaterial
	for f in [.0, .5, 1.0]:
		evening.m = f
		evening._apply()
		_check(is_equal_approx(city.get_shader_parameter("evening"), f), "window lighting follows the time of day")
	var cart := lower.get_node("Courier") as Node3D
	var at := cart.position
	room._skyline._process(.135)
	_check(at.distance_to(cart.position) > 0.0, "the duck patrol moves")
	var base := lower.find_child("floor", true, false) as MeshInstance3D
	var original := base.mesh.surface_get_material(1)
	_check(base.get_active_material(1) != original, "parquet finish is local to the new layout")
	room.queue_free()
	await get_tree().process_frame
	_check(Feed.apply_snapshot(demo) == OK, "return to ordinary office")
	room = await _open()
	lower = room.floors_root.get_node("floor_ground")
	_check(room._skyline == null and not lower.has_node("Downtown"), "no skyline left in Studio")
	_check(room.camera_rig.intro_distance == CameraRig.INTRO_DIST and room.camera_rig.intro_yaw == CameraRig.INTRO_YAW, "Studio keeps its own entrance")
	_check(lower.find_child("wall_left", true, false).visible, "Studio's wall is intact")
	_check(lower.find_child("desk_00_top", true, false).visible, "Studio still has its own desk")
	var floor_mesh := lower.find_child("floor", true, false) as MeshInstance3D
	_check(floor_mesh.get_active_material(1) == floor_mesh.mesh.surface_get_material(1), "Studio still has its own parquet")
	_check((room.characters["alice"] as OfficeCharacter).scale == Vector3.ONE, "Studio has its original character proportions")
	room.queue_free()
	await get_tree().process_frame
	print("test_skyline: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


func _open() -> Office:
	var room := Room.instantiate() as Office
	add_child(room)
	if not room.people_in():
		await room.people_ready
	await get_tree().process_frame
	return room
