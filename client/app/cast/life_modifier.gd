class_name LifeModifier
extends SkeletonModifier3D
## Small signs of life on top of the playing clip: breathing on the body bone and a head turn toward a point.
## (These bots are a single shield body with a face, so the body bone is the head.)

@export var body_bone := "body"
@export var breath_period := 3.6
@export var breath_amount := 0.012
@export var max_yaw := 0.55
@export var max_pitch := 0.18

var look_target := Vector3.ZERO
var look_weight := 0.0      ## 0 = follow the clip only, 1 = turn fully toward look_target
var _cur_weight := 0.0
var _phase := randf() * TAU
var _last_us := 0
var _yaw := 0.0
var _pitch := 0.0


func _process_modification() -> void:
	var sk := get_skeleton()
	if sk == null:
		return
	var bi := sk.find_bone(body_bone)
	if bi < 0:
		return
	var now := Time.get_ticks_usec()
	var dt := 0.016 if _last_us == 0 else clampf(float(now - _last_us) / 1e6, 0.0, 0.1)
	_last_us = now
	_phase = fmod(_phase + dt * TAU / breath_period, TAU)
	# breathing: the shield swells a little, mostly upward
	var b := sin(_phase) * breath_amount
	var pose_scale := sk.get_bone_pose_scale(bi)
	sk.set_bone_pose_scale(bi, pose_scale * Vector3(1.0 + b * 0.5, 1.0 + b, 1.0 + b * 0.5))
	# head turn, eased
	_cur_weight = move_toward(_cur_weight, look_weight, dt * 2.5)
	if _cur_weight <= 0.001:
		_yaw = lerpf(_yaw, 0.0, minf(1.0, dt * 4.0))
		_pitch = lerpf(_pitch, 0.0, minf(1.0, dt * 4.0))
	else:
		var gp := sk.global_transform * sk.get_bone_global_pose(bi)
		var to := (look_target - gp.origin)
		var local := sk.global_transform.basis.inverse() * to
		# model faces +Z
		var want_yaw := clampf(atan2(local.x, local.z), -max_yaw, max_yaw) * _cur_weight
		var want_pitch := clampf(atan2(local.y, Vector2(local.x, local.z).length()), -max_pitch, max_pitch) * _cur_weight
		_yaw = lerpf(_yaw, want_yaw, minf(1.0, dt * 5.0))
		_pitch = lerpf(_pitch, want_pitch, minf(1.0, dt * 5.0))
	if absf(_yaw) > 0.0005 or absf(_pitch) > 0.0005:
		var rot := sk.get_bone_pose_rotation(bi)
		rot = Quaternion(Vector3.UP, _yaw) * Quaternion(Vector3.RIGHT, -_pitch) * rot
		sk.set_bone_pose_rotation(bi, rot)
