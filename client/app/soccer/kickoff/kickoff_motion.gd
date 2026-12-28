# SPDX-License-Identifier: Apache-2.0
class_name KickoffMotion
extends RefCounted
## Drawing positions only. Never feed an interpolated position, a predicted collision or a client
## score into the game. Remote teammates interpolate between 20 Hz snapshots. The local robot
## responds on this frame and eases back to its acknowledged position as the network catches up.

var pos := PackedVector2Array()
var face := PackedVector2Array()
var vel := PackedVector2Array()
var ball := Vector2.ZERO
var height := 0.0
var _from := PackedVector2Array()
var _ball_from := Vector2.ZERO
var _height_from := 0.0
var _previous_frame := -1
var _last_tick := -1
var _last_round := -1
var _previous_phase := ""
var _steering := Vector2.ZERO
var _gap := KickoffSession.FRAME_STEP
var _received_at := -1.0


func update(link: KickoffSession, dt: float, stick: Vector2) -> void:
	var sim := link.sim
	var local := link.is_captain() or not link.online
	var me := link.slot
	if pos.is_empty() or _last_round != link.round_id or sim.tick < _last_tick \
			or (sim.phase == "ready" and _previous_phase != "ready"):
		_snap(sim)
		_received_at = -1.0
		_previous_frame = -1
	_last_round = link.round_id
	_last_tick = sim.tick
	_previous_phase = sim.phase
	if local or not link.joined or sim.phase != "play":
		_snap(sim)
		return

	if link.frame_count != _previous_frame:
		if _received_at > 0.0:
			_gap = lerpf(_gap, clampf(link.frame_at - _received_at, 0.033, 0.088), 0.18)
		_previous_frame = link.frame_count
		_received_at = link.frame_at
		_from = pos.duplicate()
		_ball_from = ball
		_height_from = height
	var age := maxf(0.0, link.now - link.frame_at)
	var weight := clampf(age / _gap, 0.0, 1.0)
	var beyond := clampf(age - _gap, 0.0, 0.07)
	var turn := 1.0 - exp(-27.0 * dt)
	for i in 8:
		if i == me and not link.watching and not link.assist:
			_predict(i, sim, stick, age, link.latency, dt)
		else:
			pos[i] = _from[i].lerp(sim.pos[i], weight) + sim.vel[i] * beyond
			vel[i] = vel[i].lerp(sim.vel[i], turn)
			face[i] = face[i].slerp(sim.face[i], turn)
	if sim.owner >= 0:
		# Keep the ball at the foot of the person actually shown on screen.
		var target := sim.ball + pos[sim.owner] - sim.pos[sim.owner]
		ball = ball.lerp(target, 1.0 - exp(-56.0 * dt))
		height = sim.height
	else:
		ball = _ball_from.lerp(sim.ball, weight) + sim.ball_v * minf(beyond, 0.03)
		height = lerpf(_height_from, sim.height, weight)


func _snap(sim: KickoffSim) -> void:
	# A PackedArray is shared until changed. An independent copy is necessary on a role change.
	for i in 8:
		if pos.size() <= i:
			pos.append(sim.pos[i])
			vel.append(sim.vel[i])
			face.append(sim.face[i])
		else:
			pos[i] = sim.pos[i]
			vel[i] = sim.vel[i]
			face[i] = sim.face[i]
	ball = sim.ball
	height = sim.height
	_steering = Vector2.ZERO


func _predict(i: int, sim: KickoffSim, stick: Vector2, age: float, latency: float, dt: float) -> void:
	# Stop predicting on a broken connection. The real game can take over with a computer teammate.
	var look_ahead := clampf(latency + age, 0.032, 0.18) if age < 0.23 else 0.0
	var target := sim.predict(i, stick, look_ahead)
	var speed := KickoffSim.DRIBBLE_SPEED if sim.owner == i else KickoffSim.SPEED
	var steering := stick * speed if look_ahead > 0.0 else Vector2.ZERO
	if sim.action[i] in ["tackle", "dash"] and look_ahead > 0.0:
		steering = sim.vel[i]
	_steering = _steering.move_toward(steering, (58.0 if stick.is_zero_approx() else 44.0) * dt)
	var immediate := pos[i] + _steering * dt
	if immediate.distance_squared_to(target) > 10.0:
		pos[i] = target
	else:
		pos[i] = immediate.lerp(target, 1.0 - exp(-12.0 * dt))
	pos[i] = pos[i].clamp(Vector2(-20.61, -12.61), Vector2(20.61, 12.61))
	vel[i] = _steering
	face[i] = stick.normalized() if not stick.is_zero_approx() else sim.face[i]
