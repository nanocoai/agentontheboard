# SPDX-License-Identifier: Apache-2.0
class_name DeskToy
extends SkeletonModifier3D
## A seated character's palms close on the same spring that deforms the toy.
## The desk clip owns the rest of the pose. The modifier leaves no bone
## overrides after class activity resumes.
const T := preload("res://app/shop/squishies/squishy_tricks.gd")
const PAIR := [-1.0, 1.0]
const CENTER := Vector3(0, 0.421, 0.226)
## Desk heights are 0.315 and 0.70 m, with near edges at 0.15 and 0.19 m.
const TEACHER_OFFSET := Vector3(0, 0.385, 0.04)
const PERIOD := 2.24
var _offset := Vector3.ZERO
var actor: OfficeCharacter
var which: int
var elapsed := 0.0
var remaining: float
var toy := MultiMeshInstance3D.new()
var _marks := Node2D.new()
var _paint := SquishyCharms.new()
var _hand := PackedInt32Array()
var _elbow := PackedInt32Array()
var _body := -1
var _soft := false
var _phase := 0.0
var _beat := 0.0
var _pinch := 0.0
var _lift := 0.0
var _sway := 0.0
var _power := 0.0
var _hand_in := 0.0
var _toss := false


func setup(c: OfficeCharacter, id: int, mesh: MultiMesh, duration: float) -> void:
	name = "DeskToy"
	actor = c
	_offset = TEACHER_OFFSET if c.person_id == SchoolWorld.teacher() else Vector3.ZERO
	which = id
	_soft = Layout.less_motion.call()
	remaining = duration
	var sk := c.skeleton
	_body = sk.find_bone("body")
	for n in ["cards", "hand"]:
		_hand.append(sk.find_bone(n))
	for n in ["cardE", "armE"]:
		_elbow.append(sk.find_bone(n))
	sk.add_child(self)
	toy.multimesh = mesh
	toy.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	toy.visible = false
	add_child(toy)
	_marks.draw.connect(_draw_marks)
	add_child(_marks)
	actor.do_act("desk", duration)
	actor.look_at_point(actor.to_global(CENTER + _offset), 0.75)


func put_away() -> void:
	active = false
	toy.hide()
	_marks.hide()
	if is_instance_valid(actor) and actor.act == "desk":
		actor.stop_act()
		actor.look_at_point(Vector3.ZERO, 0.0)
	queue_free()


func press() -> void:
	# A tap on the little 3D toy gets an extra squeeze, even between beats.
	_phase = 0.34
	remaining = maxf(remaining, PERIOD)
	actor.act_at_least(remaining)
	T.sound(which)


func advance(dt: float) -> void:
	remaining -= dt
	elapsed += dt
	var enter := smoothstep(0.2, 0.61, elapsed)
	_power = enter * smoothstep(0.0, 0.42, remaining)
	_phase = fmod(_phase + dt, PERIOD)
	var release := clampf((_phase - 0.58) / 0.83, 0.0, 1.0)
	_beat = sin(PI * release) * _power
	_pinch = smoothstep(0.15, 0.49, _phase) * (1.0 - smoothstep(0.55, 0.82, _phase)) * _power
	_toss = which in [T.CARROT, T.SPROUT, T.BISCUIT, T.PLUM, T.BERRY, T.MINT]
	var wag := sin(elapsed * 3.6) * _power
	_lift = 0.013 * _power + 0.022 * _beat
	_sway = 0.018 * wag
	if _soft:
		_beat = 0
		_pinch *= 0.27
		_sway = 0
		_lift = 0.0
	var stretch := which in [T.HONEY, T.MAPLE, T.CLOUD, T.TWINKLE, T.CORAL]
	_hand_in = _pinch * (-0.014 if stretch else 0.022)
	var compress := 1.0 - _hand_in * 12
	var size := 0.067 * maxf(0.005, _power)
	var p := CENTER + _offset + Vector3(_sway, _lift + (0.067 * _beat if _toss else 0.0), 0)
	var roll := -_sway * 6
	if which in [T.MAPLE, T.RIPPLE, T.MELON, T.MERLIN] and not _soft:
		roll += TAU * smoothstep(0.0, 1.0, release)
	var axis := Basis(Vector3.UP, _sway * 9) * Basis(Vector3.BACK, roll)
	var pose := Transform3D(axis * Basis.from_scale(Vector3(compress, 1.0 / sqrt(compress), 1.0 / sqrt(compress)) * size), p)
	toy.global_transform = actor.global_transform * pose
	toy.visible = _power > 0.04
	if not _soft:
		_marks.queue_redraw()


func _process_modification_with_delta(_dt: float) -> void:
	var sk := get_skeleton()
	if _power == 0.0 or sk == null or not is_instance_valid(actor) or actor.move != "desk":
		return
	if _body >= 0:
		var nod := Quaternion(Vector3.RIGHT, 0.089 * _power + 0.046 * _pinch)
		sk.set_bone_pose_rotation(_body, nod * sk.get_bone_pose_rotation(_body))
	var space := sk.global_transform.affine_inverse() * actor.global_transform
	for i in 2:
		var side: float = PAIR[i]
		# The hands stay on the sides of the foam. Let the elbow share the
		# short reach so the arm never stretches from a frozen forearm.
		var palm := Vector3((0.111 - _hand_in) * side + _sway, 0.409 + _lift, 0.189)
		var joint := Vector3(0.145 * side + _sway * 0.5, 0.391 + _lift * 0.5, 0.099)
		_reach(sk, _elbow[i], space * (joint + _offset))
		_reach(sk, _hand[i], space * (palm + _offset))


func _reach(sk: Skeleton3D, bone: int, pos: Vector3) -> void:
	if bone < 0:
		return
	var parent := sk.get_bone_parent(bone)
	if parent >= 0:
		var target := sk.get_bone_global_pose(parent).affine_inverse() * pos
		sk.set_bone_pose_position(bone, sk.get_bone_pose_position(bone).lerp(target, _power))


func screen_radius(camera: Camera3D) -> float:
	if not toy.is_visible_in_tree() or camera.is_position_behind(toy.global_position):
		return 0.0
	var at := toy.global_position
	return camera.unproject_position(at + camera.global_basis.x * 0.103).distance_to(camera.unproject_position(at)) * _power


func _draw_marks() -> void:
	if _beat < 0.065 or not is_instance_valid(actor):
		return
	var cam := get_viewport().get_camera_3d()
	if cam == null:
		return
	var r := screen_radius(cam)
	if r < 4:
		return
	var center := cam.unproject_position(toy.global_position)
	var amount := clampf((_phase - 0.58) / 0.83, 0, 1)
	for i in 6:
		var side := -1.0 if i < 3 else 1.0
		var angle := side * (0.884 + 0.466 * (i % 3)) + 0.079 * sin(elapsed * 3)
		var dest := center + Vector2.UP.rotated(angle) * r * (0.76 + amount * (1.33 + 0.52 * (i % 2)))
		var s := r * _beat * 0.36
		if i % 3 == 1:
			_paint.draw(_marks, which, dest, s, angle * 0.36, elapsed, i, which in [T.DAISY, T.MERLIN])
		elif s > 1:
			SquishyArt.star(_marks, dest, s * 0.81, Color("#ffbd3c"), angle)
			SquishyArt.star(_marks, dest, s * 0.54, Color("#fff7d3"), angle)
