# SPDX-License-Identifier: Apache-2.0
extends Node
## Godot --headless --path client res://tests/test_marina.tscn
## Exercise both the world the player walks into and the separate game viewport used for a challenge.

const Marina := preload("res://app/worlds/padel/marina.gd")

var _checks := 0
var _failed := 0


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		print("FAIL: ", what)
		_failed += 1


func _ready() -> void:
	_check(Feed.load_file("res://demo/padel_feed.json") == OK, "load the club feed")
	var original: Dictionary = Feed.snapshot.duplicate(true)
	var marina: Dictionary = original.duplicate(true)
	marina.office.layout.ref = "padel:marina"
	marina.office.name = "Our Marina"
	marina.matches.challenges = []
	Feed.apply_snapshot(marina)
	_check(WorldTheme.kind_of(Feed.office()) == "padel", "a second layout of the padel world")
	_check(WorldTheme.layout_ref(Feed.office()) == "padel:marina", "the selected layout survives loading")
	var world := WorldTheme.instantiate(Feed.office()) as PadelWorld
	_check(world != null, "the normal room loader recognises the Marina")
	if world != null:
		await _club(world)
		world.queue_free()
		await get_tree().process_frame
	Feed.apply_snapshot(original)
	_check(WorldTheme.layout_ref(Feed.office()) == "padel:padel_club", "return to the original club")
	var classic := PadelView.new()
	add_child(classic)
	_check(not classic.marina and not classic._bulbs.is_empty(), "original indoor game still opens")
	_check(classic._ball_mat.next_pass == null and classic.world.get_node_or_null("Marina") == null,
		"the Marina's materials and sea stay in its game")
	classic.queue_free()
	await get_tree().process_frame
	print("test_marina: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


func _club(world: PadelWorld) -> void:
	add_child(world)
	var deadline := Time.get_ticks_msec() + 90000
	while not world.is_crowd_ready() and Time.get_ticks_msec() < deadline:
		await get_tree().process_frame
	_check(world.is_crowd_ready(), "players arrive at the waterfront")
	if not world.is_crowd_ready():
		return
	await get_tree().process_frame
	var sea := world.get_node_or_null("PadelExtras/Marina") as Marina
	var port := world.floors_root.find_child("Harbour", true, false)
	_check(sea != null and port != null, "the chosen floor has a harbour and a sea")
	if sea == null or port == null:
		return
	_check(port.has_node("Beacon") and port.has_node("Village"), "lighthouse and village")
	_check(sea._surface.get_shader_parameter("ripple") is Texture2D, "the sea uses the pack's wave map")
	var clock := world.get_node("Evening") as EveningCycle
	clock.changed.emit(0.91)
	_check(is_equal_approx(float(sea._surface.get_shader_parameter("evening")), 0.91)
		and is_equal_approx(float(sea._glints.get_shader_parameter("evening")), 0.91), "both water and reflections follow the clock")
	clock.changed.emit(clock.m)
	var rig := world.camera_rig as WorldCamera
	_check(rig.intro_distance < 83.0 and absf(rig.intro_yaw) < PI / 4.0, "the flight opens with the courts clear")
	for id in ["quay", "terrace", "courts", "default"]:
		rig.view(id)
		_check(rig.view_id == id, "can switch to " + id)
	_check(world.click_of("court_2") == "padel", "court 2 opens challenges")
	_check(world.click_of("shop") == "shop" and world.click_of("board") == "board", "both club panels open")
	await _watch(world, rig)
	_check(world.characters.size() == 10, "all club members and bots are present")
	await _game(world)


func _watch(world: PadelWorld, rig: WorldCamera) -> void:
	var hud := WorldTheme.hud(Feed.office()) as WorldHud
	hud.office = world
	add_child(hud)
	var window := get_tree().root
	var home_size := window.size
	var insets := Layout.insets
	window.size = Vector2i(812, 320)
	Layout.force(true, true)
	Layout.insets = Vector4(47, 0, 47, 21)
	await get_tree().process_frame
	_check(hud._view_btn.visible, "the camera button is available on a sideways phone")
	world.club.watch()
	for i in 4:
		await get_tree().process_frame
	_check(rig.room_view == "room_court_1", "watch still frames the match")
	_check(not hud._view_btn.visible and hud._fol.visible, "watch has space for the court and its back button")
	rig.view_room("")
	for i in 3:
		await get_tree().process_frame
	_check(hud._view_btn.visible, "leaving the match brings the camera choices back")
	window.size = home_size
	Layout.force(false)
	Layout.insets = insets
	hud.queue_free()
	await get_tree().process_frame


func _game(world: PadelWorld) -> void:
	var motion: Callable = Layout.less_motion
	Layout.less_motion = func() -> bool: return true
	var game := PadelGame.new()
	game.office = world
	add_child(game)
	game.set_process(false)
	game.open({"mode": "cpu", "seed": 137, "bot": true})
	Layout.less_motion = motion
	await get_tree().process_frame
	var view := game.view
	_check(view.marina and view.world.has_node("Arena_marina/Harbour"), "the actual game opens at the marina")
	var sea := view.world.get_node_or_null("Marina") as Marina
	_check(sea != null and sea._boats.is_empty() and is_zero_approx(float(sea._surface.get_shader_parameter("speed"))),
		"reduced motion stops boats and waves")
	_check(sea != null and view.club_light != null and is_equal_approx(view.club_light.m,
		float(sea._surface.get_shader_parameter("evening"))),
		"the waterfront keeps the club's time of day during a challenge")
	_check(view.crowd.people.size() == 46 and view.crowd._heads.mesh.resource_path.ends_with("fan_helmet.res"),
		"the cheering crowd has its robot uniforms")
	_check(view.players.size() == 2 and view._ball_mat.next_pass != null, "both players and the outlined ball")
	var home_size := get_tree().root.size
	for screen: Vector2i in [Vector2i(1600, 900), Vector2i(390, 844), Vector2i(844, 390)]:
		get_tree().root.size = screen
		await get_tree().process_frame
		_check(view._narrow == (screen.x < screen.y), "the camera adapts to " + str(screen))
		for x in [PadelSim.CX0, PadelSim.CX1]:
			for y in [PadelSim.CY0, PadelSim.CY1]:
				var px := view.to_screen(PadelView.at(x, y))
				_check(Rect2(Vector2.ZERO, view.size).has_point(px), "corner visible at " + str(px) + " on " + str(screen))
				var back: Variant = view.court_at(px)
				_check(back is Vector2 and (back as Vector2).distance_to(Vector2(x, y)) < 0.1, "pointer reaches that corner")
	get_tree().root.size = home_size
	await get_tree().process_frame
	var rally := false
	for i in 220:
		game._process(0.1)
		if game.sim.ball.hits >= 2 and game.sim.ball.live and view._ball.visible:
			rally = true
			break
		if i % 10 == 0:
			await get_tree().process_frame
	_check(rally, "a CPU match serves and returns a visible ball")
	game.queue_free()
	await get_tree().process_frame
