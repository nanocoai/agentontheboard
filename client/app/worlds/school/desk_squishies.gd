# SPDX-License-Identifier: Apache-2.0
class_name DeskSquishies
extends Node
## Small, local moments between classroom activities. Class toys are the two
## public examples. Only an explicit invitation can bring another toy here.
## Never ask for someone else's shelf or send a purchase on a child's behalf.
const GROUP := &"classroom_toy_time"
const LIMIT := 2
const SAMPLES := [0, 1]
const TURN_SECONDS := 7.4
var active := {}   ## person id -> DeskToy
var shared := -1
var _shared_by := ""
var _room: SchoolWorld
var _crowd: SchoolCrowd
var _models := {}
var _again := {}
var _turn := 0
var _break_in := 2.6
var _now := 0.0


func setup(w: SchoolWorld, crowd: SchoolCrowd) -> void:
	_room = w
	_crowd = crowd
	add_to_group(GROUP)
	Feed.changed.connect(_review)


func _open() -> bool:
	return is_instance_valid(_room) and _room.is_crowd_ready() and WorldWords.is_school() \
		and bool(Feed.office().get("features", {}).get("shop", true)) and not Squishies.shelf().is_empty()


func _owned(id: int) -> bool:
	var owned: Array = Squishies.shelf().get("owned", [])
	return id >= 0 and (owned.has(id) or owned.has(float(id)))


func _seated(person: String, c: OfficeCharacter, own_turn := false) -> bool:
	if not is_instance_valid(c) or not c.is_visible_in_tree():
		return false
	var teacher := person == SchoolWorld.teacher()
	# The host may show their own toy, even while alone. Never choose the teacher
	# for a child's invitation or an automatic turn.
	var mine := own_turn and person == OfficeActions.me()
	if teacher and not (mine and _room.live):
		return false
	var spot := _crowd._spot_id(person)
	if not (spot == "teacher_desk" if teacher else spot.begins_with("desk_")):
		return false
	# A deliberate press may replace a seated idle animation (such as raising a hand).
	# Automatic turns wait for it to finish. The crowd still owns walks and greetings.
	return c.skeleton != null and c.moves.has("desk") and not c.is_walking() and not c.dropping() \
		and _crowd.awake(person) and not _crowd.is_held(person) and not _crowd._walking.has(person) \
		and _crowd._is_sitting(person) \
		and (mine or (c.base_move in ["write", "desk"] and c.move in ["desk", "write"]))


func _available(person: String) -> bool:
	var c: OfficeCharacter = _room.characters.get(person)
	return _seated(person, c) and c.act.is_empty() and not active.has(person)


## On a quiet beat a classmate will borrow an example or try the toy
## brought to class. Each child also gets plenty of time to do other things.
func play_break(person: String) -> bool:
	if active.has(person):
		return true
	if _break_in > 0 or active.size() >= LIMIT or _now < float(_again.get(person, 0.0)):
		return false
	if not _open() or not _available(person):
		return false
	if _crowd._on and _crowd.scene_now(person).get("night", false):
		return false
	var choice: int = SAMPLES[_turn % SAMPLES.size()]
	if shared >= 0 and (_turn % 3 == 2 or person == OfficeActions.me()):
		choice = shared
	_start(person, choice, TURN_SECONDS)
	_turn += 1
	_break_in = 5.8 + (_turn % 3)
	return true


func _start(person: String, id: int, seconds: float) -> void:
	var c: OfficeCharacter = _room.characters[person]
	var prop := DeskToy.new()
	if not _models.has(id):
		_models[id] = SquishyModel.miniature(id)
	prop.setup(c, id, _models[id], seconds)
	active[person] = prop
	_crowd._beat_in[person] = maxf(seconds + 0.6, float(_crowd._beat_in.get(person, 0)))
	_again[person] = _now + seconds + 18


func stop(person: String) -> void:
	if not active.has(person):
		return
	if is_instance_valid(active[person]):
		active[person].put_away()
	active.erase(person)


func forget(person: String) -> void:
	stop(person)
	_again.erase(person)


func _review(_sections: PackedStringArray) -> void:
	if active.is_empty() and shared < 0:
		return
	if _open() and (shared < 0 or (_shared_by == OfficeActions.me() and _owned(shared))):
		return
	shared = -1
	_shared_by = ""
	for person: String in active.keys():
		stop(person)


func tick(delta: float) -> void:
	_now += delta
	_break_in = maxf(0, _break_in - delta)
	if active.is_empty():
		return
	for person: String in active.keys():
		if not is_instance_valid(active[person]):
			active.erase(person)
			continue
		var prop: DeskToy = active[person]
		if not _seated(person, prop.actor, person == _shared_by) \
				or prop.actor.act != "desk" or prop.actor != _room.characters.get(person) or prop.remaining <= delta:
			stop(person)
		else:
			prop.advance(delta)


## The player's own desk comes first. In the garden they may be tending
## flowers. A friend can try the toy without cancelling the walk or task.
func invite(id: int, sample := false) -> bool:
	var demo := sample and OfficeActions.local and id in SAMPLES
	if not _open() or not Squishies.available() or (not demo and not _owned(id)):
		return false
	var me := OfficeActions.me()
	var who := ""
	var friend := ""
	var near := INF
	for person: String in _room.characters:
		var c: OfficeCharacter = _room.characters[person]
		if not _seated(person, c, person == me and not demo) or (not c.act.is_empty() and not active.has(person)):
			continue
		if person == me:
			who = me
			break
		elif who.is_empty():
			who = person
	if who.is_empty():
		return false
	var owner: OfficeCharacter = _room.characters[who]
	for person: String in _room.characters:
		if person == who or not (_available(person) or active.has(person)):
			continue
		var c: OfficeCharacter = _room.characters[person]
		var d := owner.global_position.distance_to(c.global_position)
		if _seated(person, c) and d < near and d < 1.95:
			friend = person
			near = d
	for person: String in active.keys():
		stop(person)
	if not demo:
		shared = id
		_shared_by = me
	_start(who, id, 11.0)
	if not friend.is_empty():
		_start(friend, 1 if id == 0 else 0, 9.0)
	_break_in = 8.0
	_look.call_deferred(who)
	return true


func _look(person: String) -> void:
	if not is_inside_tree() or not active.has(person) or Layout.less_motion.call():
		return
	var rig := _room.camera_rig as WorldCamera
	var c: OfficeCharacter = _room.characters.get(person)
	if not is_instance_valid(c) or rig == null or rig.tv or not rig.room_view.is_empty():
		return
	var yaw := wrapf(c.rotation.y - rig.side() - rig._user_yaw - 0.23, -PI, PI)
	# Keep both the face and the toy in shot, including portrait views.
	var view := rig.get_viewport().get_visible_rect().size
	var teacher := person == SchoolWorld.teacher()
	var height := maxf(1.64 if teacher else 1.38, 1.08 * view.y / maxf(1, view.x))
	var dist := height / (2 * tan(deg_to_rad(rig.camera.fov) * 0.5))
	rig.close_up(c.to_global(Vector3(0, 1.02 if teacher else 0.61, 0.11)), dist, yaw, 9.6)


func picked(at: Vector2) -> bool:
	if active.is_empty() or _room.camera_rig.tv:
		return false
	var camera := _room.camera_rig.camera
	for person: String in active:
		var prop: DeskToy = active[person]
		if not is_instance_valid(prop):
			continue
		var r := prop.screen_radius(camera)
		if r >= 3 and camera.unproject_position(prop.toy.global_position).distance_to(at) <= clampf(r * 1.35, 11, 115):
			prop.press()
			return true
	return false
