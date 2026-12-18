# SPDX-License-Identifier: Apache-2.0
extends Node
## Godot --headless --path client res://tests/test_summit.tscn
## Start both venues from the same feed and reopen the original after Summit.
## This checks isolation as well as all the dynamic details that use match time.

const PackIndex := preload("res://app/office/pack_index.gd")
const Stadium := preload("res://app/soccer/summit/summit_stadium.gd")
const Kit := preload("res://app/soccer/summit/summit_kit.gd")
var _checks := 0
var _failed := 0


func _ready() -> void:
	var club := _details("stadium")
	var summit := _details("summit")
	var pitch: Dictionary = summit.match_area.duplicate()
	pitch.erase("mowing")
	_check(club.match_area == pitch, "pitch, laws and coordinates agree")
	_check(club.navigation == summit.navigation and club.seats == summit.seats, "same walkable places and seat IDs")
	_check(Feed.load_file("res://demo/soccer.json") == OK, "club match loads")
	var original: Dictionary = Feed.snapshot.duplicate(true)
	var change := original.duplicate(true)
	change.office.layout.ref = "soccer:summit"
	_check(Feed.apply_snapshot(change) == OK, "Summit can host a normal match")
	Packs.ensure(Feed.office().get("packs", []))
	await _visit(true)
	_check(Feed.apply_snapshot(original) == OK, "club can open again")
	await _visit(false)
	print("test_summit: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	AppQuit.quit(get_tree(), 1 if _failed > 0 else 0)


func _details(dir: String) -> Dictionary:
	var file := "res://packs/soccer/%s/layout.json" % dir
	return JSON.parse_string(FileAccess.get_file_as_string(file))


func _check(ok: bool, label: String) -> bool:
	_checks += 1
	if not ok:
		print("FAIL: ", label)
		_failed += 1
	return ok


func _visit(new_venue: bool) -> void:
	var world := WorldTheme.instantiate(Feed.office()) as SoccerWorld
	if not _check(world != null, "soccer scene"):
		return
	world.live = false
	add_child(world)
	var timeout := Time.get_ticks_msec() + 90000
	while not world.is_crowd_ready() and Time.get_ticks_msec() < timeout:
		await get_tree().process_frame
	var ready := world.is_crowd_ready() and not world.characters.is_empty()
	if not _check(ready and (world.summit != null) == new_venue, "venue and cast load"):
		world.queue_free()
		return
	_check((world.find_child("AlpineValley", true, false) != null) == new_venue, "separate stadium meshes")
	var hud := WorldTheme.hud(Feed.office()) as WorldHud
	hud.office = world
	hud.live = false
	add_child(hud)
	await get_tree().process_frame
	var roster := 0
	for c: OfficeCharacter in world.characters.values():
		if c.info.get("id") == "player-bot":
			_check((c.face_mat.shader == Kit.FACE) == new_venue, "local player display")
			_check(c.face_mesh.has_node("SummitTrim") == new_venue, "local helmet")
			roster += 1
	_check(roster > 0, "robots in the club")
	var prewarm := world._cast_materials(&"face", null, {"id": "player-bot"})
	var signatures := {}
	ShaderCatalogue.add_kinds(signatures, prewarm)
	for shader: Shader in [Kit.FACE, Kit.HELMET, Kit.SHIRT]:
		_check(signatures.has("shader:" + shader.resource_path) == new_venue, "venue specific cast warm up")
	if new_venue:
		_sightlines(world.summit)
		_entrance(world)
		_glide(world)
	else:
		_check(world.camera_rig.intro_distance == CameraRig.INTRO_DIST and world.camera_rig.intro_yaw == CameraRig.INTRO_YAW,
			"opening the original club uses the regular flight")
	var w := SoccerWatch.open_over(self, world, hud, {"pause": true})
	w.build_now()
	if _check(w.plan != null and w.view != null and w.view.get_parent() == world.pitch, "watch on the club's pitch"):
		var ball := w.view.ball.material_override as ShaderMaterial
		_check(ball != null and (ball.shader == Stadium.BALL) == new_venue, "local ball")
		if new_venue:
			_match(w, world.summit)
	w.close()
	for i in 3:
		await get_tree().process_frame
	if new_venue:
		_check(world.summit._glow == 0.0 and world.summit._on_pitch == 0, "closing a replay clears the celebration")
	hud.queue_free()
	world.queue_free()
	await get_tree().process_frame


## The whole approach stays above the low south terrace and inside both roofs.
func _entrance(world: SoccerWorld) -> void:
	var rig := world.camera_rig as WorldCamera
	var size := get_tree().root.size
	var intro := rig._intro
	var now := rig._t
	for screen: Vector2i in [Vector2i(1440, 900), Vector2i(390, 844)]:
		get_tree().root.size = screen
		rig.opens_in = world._first_view()
		rig.setup(world.layout, world.floors_root)
		rig._intro = CameraRig.INTRO_S
		var clear := true
		for i in 35:
			rig._t = i * 0.1
			rig._place(0.0)
			var pos := rig.camera.global_position
			clear = clear and pos.y > 6.0 and pos.z > 14.9 and pos.z < 40.0 and pos.x > -16.3 and pos.x < 27.2
		_check(clear, "clear flight on %s" % screen)
	rig._intro = intro
	rig._t = now
	get_tree().root.size = size


## The two vantage points are closer together here than in the original
## ground. Measure travel relative to the two actual camera presets.
func _glide(world: SoccerWorld) -> void:
	var rig := world.camera_rig as WorldCamera
	var size := get_tree().root.size
	get_tree().root.size = Vector2i(1440, 900)
	rig.opens_in = "broadcast"
	rig._hold = true
	rig.setup(world.layout, world.floors_root)
	for i in 120:
		rig._process(0.05)
	var start := rig.camera.global_position
	var goal := Vector3.ZERO
	for c: Dictionary in world.layout.cameras:
		if c.id == "default":
			goal = Vector3(c.position[0], c.position[1], c.position[2])
	var distance := start.distance_to(goal)
	_check(distance > 1.0 and rig.go_with(false), "the overview and broadcast positions differ")
	var half := -1.0
	for i in 120:
		rig._process(0.05)
		if half < 0.0 and start.distance_to(rig.camera.global_position) >= distance * 0.5:
			half = (i + 1) * 0.05
	_check(half > 0.8 and half < 3.0, "the camera glides smoothly back to the overview")
	_check(rig.camera.global_position.distance_to(goal) < 0.15, "the camera reaches the overview")
	rig._hold = false
	get_tree().root.size = size


func _sightlines(arena: Stadium) -> void:
	arena._frame(Vector3(33, 9, 6))
	_check(not arena._edges.EastCanopy[0].visible and arena._edges.WestCanopy[0].visible, "orbit east")
	arena._frame(Vector3(-21, 5, 15))
	_check(not arena._edges.WestCanopy[0].visible and arena._edges.EastCanopy[0].visible, "orbit west")
	for section: String in ["WestGallery", "CornerGallery", "SouthGallery"]:
		for part: Node3D in arena._edges[section]:
			_check(not part.visible, "near terrace and fans out of the way")
	arena._frame(Vector3(6.7, 2.9, 9.2))
	for section: String in arena._edges:
		for part: Node3D in arena._edges[section]:
			_check(part.visible, "whole ground from the pitch")


func _match(w: SoccerWatch, arena: Stadium) -> void:
	var fans := arena.get_node("Supporters")
	_check(fans.get_child_count() == 8, "each terrace has its own batch of fans")
	var mm := (fans.get_child(0) as MultiMeshInstance3D).multimesh
	fans.call("_quality", "low")
	_check(mm.visible_instance_count > 0 and mm.visible_instance_count < mm.instance_count, "smaller crowd on low quality")
	fans.call("_quality", Quality.level)
	var kits := 0
	for r in w.view.rigs:
		if r.c != null and r.c.info.get("id") == "player-bot":
			var mi := r.c.face_mesh.get_node_or_null("SummitTrim") as MeshInstance3D
			var colour: Color = (mi.material_override as ShaderMaterial).get_shader_parameter("paint")
			_check(colour.is_equal_approx(r.colour), "helmet agrees with shirt, including goalkeeper")
			kits += 1
	_check(kits > 0, "robots in the match")
	var goals := w.tl.goals()
	if not _check(not goals.is_empty(), "demo has goals"):
		return
	var goal := goals[0]
	w.seek(goal.t + 0.24)
	_check(float(arena._net.get_shader_parameter("stretch")) > 0.0, "the ball stretches the net")
	_check(arena._glow > 0.0, "stadium responds to goals")
	if not Layout.less_motion.call():
		_check(arena._ribbons.visible, "celebration over the right goal")
	w.seek(goal.t - 0.75)
	_check(is_zero_approx(arena._glow) and is_zero_approx(arena._net.get_shader_parameter("stretch")),
		"rewinding clears both the goal and net")
	if arena._ribbons != null:
		_check(not arena._ribbons.visible, "rewinding hides confetti")
	w.seek(goal.t + 0.5)
	_check(arena._glow > 0.0, "a replay triggers the celebration again")
