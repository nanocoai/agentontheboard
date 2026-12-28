# SPDX-License-Identifier: Apache-2.0
extends Node3D
## The three garden activities. The hosted classroom keeps its own roster and score.
## Only an offline page created by the local picker may change a feed or save progress.
signal changed
signal note(text: String)
const Book := preload("res://app/worlds/school/garden_book.gd")
const Art := preload("res://app/worlds/school/garden_art.gd")
const PODS := [Vector3(-1.75, 0.315, -1), Vector3(1.75, 0.315, -1), Vector3(0, 0.315, 1.75)]
const VISITS := [Vector3(-3.97, 1.28, -2.72), Vector3(3.94, 1.42, -2.2), Vector3(2.3, 1.32, 2.62)]
const SHELLS := ["Sky blue", "Rose pink", "Violet"]
const FRIENDS := ["Sky", "Peach", "Lilac"]
const WALKS := ["g_5_5", "g_14_5", "g_8_10"]
const CHEER := "g_14_12"
const WATER := 0
const PAINT := 1
const FIND := 2
const PARTY := 3

var world: SportWorld
var rig: WorldCamera
var page := {}
var book: Book
var local := false
var enabled := false
var ready_to_play := false
var all_names := false
var walking := false
var save_problem := false
var _camera: Camera3D
var _light: EveningCycle
var _heroes: Array = []
var _flowers: Array[MeshInstance3D] = []
var _friends: Array[Node3D] = []
var _wings: Array[MeshInstance3D] = []
var _painted: Array[Mesh] = []
var _paper: Mesh
var _hidden: Array[OfficeCharacter] = []
var _spark: MeshInstance3D
var _flower_time := [1.0, 1.0, 1.0]
var _time := 0.0
var _still := false
var _guide := 0
var _rest := 0.0
var _arrive := ""
var _turn := 0.0
var _pose_left := 0.0
var _credited := 0
var _owner := ""
var _target: Node3D
var _steps := PackedVector3Array()


func setup(w: SportWorld, selected: Dictionary, saves: Book) -> void:
	world = w
	rig = w.camera_rig as WorldCamera
	_camera = rig.camera
	_light = w.get_node("Evening") as EveningCycle
	book = saves
	local = not w.live and not selected.is_empty()
	page = selected if local else Book.new_page()
	enabled = local
	if local:
		_credited = Book.stars(page)
		_owner = OfficeActions.me()
		Squishies.save_to_garden = _keep_pack
	_still = Layout.less_motion.call()
	_spark = Art.new().sparkle()
	_spark.visible = false
	add_child(_spark)
	var blank := Art.new().wing()
	_paper = blank.mesh
	blank.free()
	for i in PODS.size():
		var pot := Art.new().pot()
		pot.position = PODS[i]
		add_child(pot)
		var flower := Art.new().flower(i)
		flower.position = PODS[i] + Vector3.UP * 0.11
		flower.visible = has_flower(i)
		_flowers.append(flower)
		add_child(flower)
		var insect := Node3D.new()
		insect.name = FRIENDS[i]
		insect.position = PODS[i] + Vector3(0, 0.55, 0)
		insect.scale = Vector3.ONE * 0.1
		add_child(insect)
		insect.add_child(Art.new().body())
		var wing := Art.new().wing(i)
		_painted.append(wing.mesh)
		var left := wing.duplicate() as MeshInstance3D
		left.scale.x = -1.0
		insect.add_child(left)
		insect.add_child(wing)
		_wings.append(left)
		_wings.append(wing)
		_friends.append(insect)
	_colour_wings()
	w.crowd_ready.connect(_start, CONNECT_ONE_SHOT)
	if local and not Bench.args.has("evening"):
		_light.set_mode(EveningCycle.Mode.EVENING if page["evening"] else EveningCycle.Mode.DAY)


func _start() -> void:
	var kids := SchoolFeed.children()
	_heroes = Array(kids.slice(0, 2))
	world.pills.shows_name = shows_name
	world.pills.style_name = _style_name
	world.pills.refresh()
	for id in world.nav.points("g_"):
		_steps.append(world.nav.point(id))
	var c := player()
	if c != null and local:
		c.arrived.connect(_arrived)
	ready_to_play = true
	if local:
		if stage() == PAINT:
			_move_to(WALKS[0], "paint", PODS[0])
		elif stage() == FIND or (stage() == WATER and has_flower(0)):
			rig.view("default")
	changed.emit()
	Bench.milestone("garden", {"local": local, "flowers": page["flowers"], "paint": page["paint"], "friends": page["friends"]})


func player() -> OfficeCharacter:
	return world.characters.get(OfficeActions.me()) if local else null


func has_flower(i: int) -> bool:
	return int(page["flowers"]) & (1 << i) != 0


func befriended(i: int) -> bool:
	return int(page["friends"]) & (1 << i) != 0


func stage() -> int:
	if int(page["flowers"]) < 7:
		return WATER
	if int(page["paint"]) < 3:
		return PAINT
	if int(page["friends"]) < 7:
		return FIND
	return PARTY


func target_colour() -> int:
	return (int(page["round"]) + int(page["paint"]) * 2) % 3


## The palette advances one place backwards per match. Recover colours from the
## saved match count so returning to a half-painted trio gives exactly the same wings.
func _colour_wings() -> void:
	for i in 3:
		var unpainted := stage() == PAINT and posmod(int(page["round"]) - i, 3) >= int(page["paint"])
		var shape := _paper if unpainted else _painted[i]
		_wings[i * 2].mesh = shape
		_wings[i * 2 + 1].mesh = shape


func _exit_tree() -> void:
	if Squishies.save_to_garden == _keep_pack:
		Squishies.save_to_garden = Callable()


func _keep_pack(person: String, state: Dictionary) -> bool:
	if not local or person != _owner:
		return false
	var copy := page.duplicate(true)
	copy["squishies"] = {"owned": state.owned.duplicate(), "sealed": state.sealed}
	if not String(page.id).is_empty() and (book == null or book.save(copy) != OK):
		return false
	page["squishies"] = copy.squishies
	return true


func _save() -> void:
	_colour_wings()
	if local:
		var earned := Book.stars(page) - _credited
		if earned > 0:
			var balance := Feed.score(_owner)
			balance["coins"] = int(balance.get("coins", 0)) + earned * Squishies.PER_STAR
			_credited += earned
		Book.apply_progress(Feed.snapshot, page)
		Feed.changed.emit(PackedStringArray(["tasks", "scores"]))
		if not String(page["id"]).is_empty():
			save_problem = book == null or book.save(page) != OK
			if save_problem:
				note.emit("Could not save. Check free space and try again.")
	changed.emit()


## A link or the classroom clock can override the saved light. During a fade the next
## tap should reverse the choice immediately, even before the room changes colour.
func is_evening() -> bool:
	if _light.mode == EveningCycle.Mode.AUTO or _light.follow_clock:
		return _light.m >= 0.5
	return _light.mode == EveningCycle.Mode.EVENING


func day_or_night() -> void:
	page["evening"] = not is_evening()
	_light.set_mode(EveningCycle.Mode.EVENING if page["evening"] else EveningCycle.Mode.DAY)
	_save()


func reset_round() -> void:
	if not enabled or not ready_to_play or not Book.done(page):
		return
	page["flowers"] = 0
	page["friends"] = 0
	page["paint"] = 0
	page["round"] = mini(int(page["round"]) + 1, 9999)
	for flower in _flowers:
		flower.visible = false
	_guide = 0
	go_home()
	_save()


func _close_up() -> bool:
	return rig.view_id == "hero" and rig.following == null and not rig.tv


## Match the cream, berry and leaf colours of the garden activity cards.
func _style_name(p: Dictionary, you: bool, state: Color) -> void:
	var box := (p["root"] as PanelContainer).get_theme_stylebox("panel") as StyleBoxFlat
	box.bg_color = Color("#fff9ed")
	box.border_color = Color("#c03f6b") if you else Color("#d2e5b6")
	box.set_border_width_all(2 if you else 1)
	box.shadow_color = Color(0.25, 0.08, 0.15, 0.22)
	box.shadow_offset = Vector2(0, 2)
	box.shadow_size = 5
	(p["name"] as Label).add_theme_color_override("font_color", Color("#942654") if you else Color("#512845"))
	if state == NamePills.MINT:
		(p["dot"] as ColorRect).color = Color("#d64479") if you else Color("#239678")
	(p["wait"] as Label).add_theme_color_override("font_color", Color("#8d3342"))
	(p["emoji"] as Label).add_theme_color_override("font_color", Color("#966315"))


func shows_name(id: String) -> bool:
	if all_names:
		return true
	if _close_up():
		return id in _heroes
	return id == OfficeActions.me() or id == SchoolWorld.teacher()


## If both sides of the first desk are occupied the near children are directly in front of the lens.
## Cull only the temporary obstruction. Restore it on orbit, follow, a wider view or leaving TV.
func _clear_lens() -> void:
	if not _close_up():
		for c in _hidden:
			if is_instance_valid(c):
				c.show()
		_hidden.clear()
		return
	for id: String in world.characters:
		var c: OfficeCharacter = world.characters[id]
		if not is_instance_valid(c) or id in _heroes:
			continue
		var pos := _camera.to_local(c.global_position + Vector3.UP * 0.76)
		var near := pos.z > -1.55 and pos.z < 0.1 and absf(pos.x) < 1.15
		if near and c.visible:
			_hidden.append(c)
			c.hide()
		elif not near and c in _hidden:
			_hidden.erase(c)
			c.show()


func _process(delta: float) -> void:
	if _camera == null:
		return
	_time += minf(delta, 0.075)
	_clear_lens()
	for i in 3:
		if _flower_time[i] < 1.0:
			_flower_time[i] = minf(1.0, _flower_time[i] + delta * 1.8)
			var k := float(_flower_time[i])
			var growth := 1.0 + 2.70158 * pow(k - 1.0, 3) + 1.70158 * pow(k - 1.0, 2)
			_flowers[i].scale = Vector3.ONE * maxf(growth, 0.01)
		_flutter(i, delta)
	if _rest > 0.0:
		_rest -= delta
		if _rest <= 0.0 and is_instance_valid(_target):
			_target.queue_free()
			_target = null
	if _pose_left > 0:
		_pose_left = maxf(_pose_left - delta, 0)
		if _pose_left <= 0 and is_instance_valid(player()) and not player().is_walking() and world.crowd.is_held(OfficeActions.me()):
			player().set_base("idle")


func _flutter(i: int, delta: float) -> void:
	var node := _friends[i]
	var t := _time * (0.9 + i * 0.13) + i * 2.17
	var at: Vector3 = PODS[i] + Vector3(-0.54, 0.67, -0.14)
	var roll := -0.27
	if befriended(i):
		var owner := player()
		var home: Vector3 = owner.global_position if owner != null else PODS[0]
		var angle := i * TAU / 3.0 if _still else t
		at = home + Vector3(0.53 * cos(angle), 1.18 + i * 0.12, 0.5 * sin(angle))
	elif stage() == PAINT:
		# The three paper butterflies hover like a crown above the first bloom.
		at = PODS[0] + Vector3((i - 1) * 0.183 - 0.139, 0.794 if i == 1 else 0.616, 0.12)
		roll = (1 - i) * 0.12
	elif stage() == FIND:
		at = VISITS[i]
	elif i == 0 and _close_up():
		at = PODS[i] + Vector3(-0.955, 0.572, -0.34)
	if not _still:
		var radius := 0.43 if stage() == FIND and not befriended(i) else 0.1
		if stage() == PAINT:
			radius = 0.015
		at += Vector3(radius * sin(t), minf(0.076, radius) * sin(2.5 * t) + radius * 0.37 * cos(t), radius * 0.43 * cos(t * 1.6))
		roll += 0.23 * sin(t)
	node.position = node.position.lerp(at, 1.0 - exp(-delta * 3.6)) if ready_to_play and not _still else at
	var wave := 0.35 if _still else 0.49 + 0.46 * sin(t * 12.0)
	_wings[i * 2].rotation.y = -wave
	_wings[i * 2 + 1].rotation.y = wave
	var width := clampf(_camera.global_position.distance_to(node.position) * 0.027, 0.084, 0.235)
	if befriended(i):
		width *= 0.75
	elif stage() == PAINT:
		width = 0.098 if i == target_colour() else 0.084
	node.basis = _camera.global_basis * Basis(Vector3.BACK, roll) * Basis(Vector3.UP, 0.26) * width


## Screen targets follow the camera at every zoom. The same centres serve mouse, finger and hints.
func target(i: int) -> Vector3:
	return _friends[i].global_position if stage() == FIND else PODS[i] + Vector3.UP * 0.135


func active(i: int) -> bool:
	return (stage() == WATER and not has_flower(i)) or (stage() == FIND and not befriended(i))


func point(i: int) -> Vector2:
	var p := target(i)
	if _camera.is_position_behind(p):
		return Vector2(-1000, -1000)
	return _camera.unproject_position(p)


func show_next() -> void:
	if stage() == PAINT:
		rig.view("hero")
		return
	if stage() == PARTY:
		rig.view("default")
		return
	rig.view("default")
	for j in 3:
		var i := (_guide + j) % 3
		if active(i):
			_guide = (i + 1) % 3
			_flash(target(i))
			return


func picked(at: Vector2) -> bool:
	if not enabled or not ready_to_play or rig.tv:
		return false
	var best := -1
	var closest := 1e9
	for i in 3:
		if not active(i):
			continue
		var px := point(i)
		var d := px.distance_to(at)
		var reach := clampf(_camera.unproject_position(target(i) + _camera.global_basis.x * 0.155).distance_to(px), 38.0, 118.0)
		if d < reach and d < closest:
			best = i
			closest = d
	if best != -1:
		tap(best)
		return true
	if walking and local:
		var floor_point: Variant = Plane(Vector3.UP, 0).intersects_ray(_camera.project_ray_origin(at), _camera.project_ray_normal(at))
		if floor_point is Vector3:
			_walk_on(floor_point)
		return true
	return false


func tap(i: int) -> void:
	if i < 0 or i > 2 or not enabled or not ready_to_play or not active(i):
		return
	var pos := target(i)
	if stage() == WATER:
		page["flowers"] = int(page["flowers"]) | (1 << i)
		_flowers[i].visible = true
		_flower_time[i] = 1.0 if _still else 0.01
		_flowers[i].scale = Vector3.ONE * float(_flower_time[i])
		Sfx.play("drop", 1.0 + i * 0.12)
		if stage() == PAINT:
			_move_to(WALKS[0], "paint", PODS[0])
			rig.view("hero")
			note.emit("Your flowers are open! Paint the wings.")
		else:
			_move_to(WALKS[i], "water", PODS[i])
		if stage() == WATER and _close_up():
			# Let the first blossom open before moving to the whole room.
			get_tree().create_timer(0.95).timeout.connect(_to_room, CONNECT_ONE_SHOT)
	else:
		page["friends"] = int(page["friends"]) | (1 << i)
		Sfx.play("chime", 1.0 + i * 0.1)
		if stage() == PARTY:
			_move_to(CHEER, "starjump", Vector3(-2, 0, 5.6))
			note.emit("All three friends are flying with you!")
			Sfx.play("level_up")
		else:
			note.emit(Hebrew.say("%s is flying with you!") % Hebrew.say(FRIENDS[i]))
	_flash(pos)
	_save()


func _to_room() -> void:
	if _close_up() and stage() == WATER:
		rig.view("default")


func paint(i: int) -> bool:
	if not enabled or not ready_to_play or stage() != PAINT or i < 0 or i > 2:
		return false
	if i != target_colour():
		note.emit(Hebrew.say("Look for %s.") % Hebrew.say(SHELLS[target_colour()]).to_lower())
		return false
	page["paint"] = int(page["paint"]) + 1
	Sfx.play("combo", 0.9 + int(page["paint"]) * 0.1)
	_flash(_friends[i].position)
	if stage() == FIND:
		rig.view("default")
		note.emit("Find Sky, Peach and Lilac around the room!")
	else:
		note.emit("")
		if not _close_up():
			rig.view("hero")
	_save()
	return true


func toggle_walk() -> void:
	if not local or not ready_to_play:
		return
	if walking:
		go_home()
	else:
		walking = true
		rig.view("default")
		note.emit("Tap an open spot on the floor.")
		changed.emit()


func _walk_on(point_on_floor: Vector3) -> void:
	var nearest := -1
	var distance := 0.58
	for i in _steps.size():
		var d := point_on_floor.distance_to(_steps[i])
		if d < distance:
			nearest = i
			distance = d
	if nearest < 0:
		note.emit("Choose a clear spot between the tables.")
		return
	var pos := _steps[nearest]
	_walk(pos, "wave", pos + Vector3(1, 0, 1))
	_flash(pos + Vector3.UP * 0.06)


func _move_to(key: String, action: String, face: Vector3) -> void:
	if local and world.nav.has_point(key):
		var spot := world.nav.point(key)
		if action == "paint":
			spot.x += 0.08   # take a small step toward the palette within reach of the desk
		_walk(spot, action, face)


func _walk(pos: Vector3, action: String, face: Vector3) -> void:
	var c := player()
	if c == null or world.crowd == null:
		return
	if not world.crowd.is_held(c.person_id):
		world.crowd.hold([c.person_id])
		SchoolCrowd.sit_still(c, false)
	c.stop_act()
	c.asleep = false
	c.at_desk = false
	c.settle_turn = false
	c.set_base("idle")
	c.look_at_point(Vector3.ZERO, 0.0)
	_turn = atan2(face.x - pos.x, face.z - pos.z)
	_arrive = action
	_pose_left = 0.0
	c.walk_to(world.route(c.global_position, pos))


func _arrived() -> void:
	var c := player()
	if c == null or not world.crowd.is_held(c.person_id) or _arrive.is_empty():
		return
	c.face_dir = _turn
	c.settle_turn = true
	c.set_base(_arrive if c.moves.has(_arrive) else "idle")
	c.set_expression("happy", false, 1.7)
	_pose_left = 2.3
	if _arrive == "starjump" and stage() == PARTY:
		rig.view("story")
		_pose_left = 4.8
		get_tree().create_timer(0.84).timeout.connect(_celebrate, CONNECT_ONE_SHOT)
	_arrive = ""


func _celebrate() -> void:
	var c := player()
	if c == null or stage() != PARTY or c.is_walking() or not world.crowd.is_held(c.person_id):
		return
	_flash(c.global_position + Vector3.UP * 0.94, true)
	note.emit("Nine new stars for your garden!")
	if c.moves.has("dance"):
		c.set_base("dance")
	c.set_expression("happy", false, 3.0)
	Sfx.play("chime", 1.3)


func go_home() -> void:
	walking = false
	_arrive = ""
	_pose_left = 0.0
	var c := player()
	if c != null and world.crowd.is_held(c.person_id):
		world.crowd.release([c.person_id])
	rig.view("hero")
	changed.emit()


func _flash(at: Vector3, party := false) -> void:
	if _still or DisplayServer.get_name() == "headless":
		return
	if is_instance_valid(_target):
		_target.queue_free()
	_target = Node3D.new()
	add_child(_target)
	_rest = 2.4 if party else 1.4
	var size := clampf(_camera.global_position.distance_to(at) * 0.007, 0.022, 0.11)
	var count := 24 if party else 12
	if party:
		size *= 1.55
	for j in count:
		var s := _spark.duplicate() as MeshInstance3D
		_target.add_child(s)
		s.visible = true
		s.global_transform = Transform3D(_camera.global_basis * size, at)
		var a := j * TAU / count
		var dir := Vector3(cos(a), sin(a), 0)
		var radius := 9 + j % 5 if party else 3 + j % 3
		var end := at + _camera.global_basis * dir * size * radius + Vector3.UP * size * 2
		var tween := s.create_tween().set_parallel()
		tween.tween_property(s, "position", end, 0.78 + j * 0.03).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
		tween.tween_property(s, "scale", Vector3.ONE * 0.001, 1.4 if party else 0.94).set_delay(0.48 if party else 0.1)
