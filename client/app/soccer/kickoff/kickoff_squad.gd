# SPDX-License-Identifier: Apache-2.0
class_name KickoffSquad
extends Node3D
## Eight small robots, articulated with transforms. No skeleton evaluation, individual mesh nodes
## for hands or per-character lights. All shadows together are a single instanced draw on a phone.

const Toys := preload("res://app/soccer/kickoff/kickoff_toys.gd")
const BallSkin := preload("res://app/soccer/match/soccer_ball.gdshader")
const BALL_R := 0.409
const SCALE := 1.105
const BODY := Vector3(0.0, 0.716, 0)
const SHADOW := Color(0.01, 0.02, 0.08, 0.64)
const SIGN := [-1.0, 1.0]

var ball: MeshInstance3D
var marker: MeshInstance3D
var heads: Array[MeshInstance3D] = []
var _arms: Array[MultiMesh] = []
var _legs: Array[MultiMesh] = []
var _shirts: Array[MultiMesh] = []
var _blobs: MultiMesh
var _turns := PackedFloat32Array()
var _feet := PackedFloat32Array()
var _actions := PackedFloat32Array()
var _names := PackedStringArray()
var _previous_ball := Vector2.ZERO
var _spin := Basis.IDENTITY
var _age := 0.0
var _low := false
var _started := false
var _up := Vector3.BACK

# Reuse helmet geometry between rematches and visits, without keeping any viewport or World alive.
static var _models: Array[ArrayMesh] = []
static var _wide_models: Array[ArrayMesh] = []
static var _wide_toys: KickoffToys
var _wide := false


static func prepare_piece(toys: KickoffToys) -> bool:
	if _models.size() < 14:
		if _wide_toys == null:
			_wide_toys = Toys.new(true)
		_make_piece(toys, _models)
		_make_piece(_wide_toys, _wide_models)
		if _models.size() == 14:
			_wide_toys = null
	return _models.size() == 14


static func _make_piece(toys: KickoffToys, parts: Array[ArrayMesh]) -> void:
	var n := parts.size()
	if n < 8:
		parts.append(toys.head(n))
	else:
		var blue := n < 11
		match (n - 8) % 3:
			0: parts.append(toys.shirt(blue))
			1: parts.append(toys.arm(blue))
			2: parts.append(toys.leg(blue))


## Swap geometry only when the camera or graphics setting changes. Keep poses and physics intact.
func _wide_view(enable: bool) -> void:
	if enable == _wide:
		return
	_wide = enable
	var parts := _wide_models if enable else _models
	for i in 8:
		heads[i].mesh = parts[i]
	for i in 2:
		var j := 8 + i * 3
		_shirts[i].mesh = parts[j]
		_arms[i].mesh = parts[j + 1]
		_legs[i].mesh = parts[j + 2]


func build(low: bool) -> void:
	_low = low
	var toys := Toys.new()
	while not prepare_piece(toys):
		pass
	for i in 8:
		heads.append(_mesh(_models[i], "Helmet%d" % i))
		_turns.append(0.0)
		_feet.append(i * 1.7)
		_names.append("")
		_actions.append(0.0)
	for i in 2:
		var j := 8 + i * 3
		_shirts.append(_batch(_models[j], "Shirts%d" % i, 4))
		_arms.append(_batch(_models[j + 1], "Arms%d" % i, 8))
		_legs.append(_batch(_models[j + 2], "Boots%d" % i, 8))
	_blobs = _batch(_disc(false), "Shadows", 9, true)
	marker = _mesh(_disc(true), "You")
	marker.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var sphere := SphereMesh.new()
	sphere.radius = BALL_R
	sphere.height = BALL_R * 2.0
	sphere.rings = 12
	sphere.radial_segments = 24
	var mat := ShaderMaterial.new()
	mat.shader = BallSkin
	mat.set_shader_parameter("white", Color("fff7a4"))
	mat.set_shader_parameter("dark", Color("24233c"))
	mat.set_shader_parameter("patch", 0.388)
	sphere.material = mat
	ball = _mesh(sphere, "Ball")


func _mesh(shape: Mesh, label: String) -> MeshInstance3D:
	var piece := MeshInstance3D.new()
	piece.name = label
	piece.mesh = shape
	if _low:
		piece.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(piece)
	return piece


func _batch(shape: Mesh, label: String, count: int, tint := false) -> MultiMesh:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = tint
	mm.mesh = shape
	mm.instance_count = count
	var node := MultiMeshInstance3D.new()
	node.name = label
	node.multimesh = mm
	if _low or tint:
		node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(node)
	return mm


## Paint two tiny radial gradients once, including a dark rim under the luminous local ring.
func _disc(ring: bool) -> PlaneMesh:
	var grad := Gradient.new()
	if ring:
		grad.offsets = PackedFloat32Array([0, .66, .675, .74, .75, .85, .86, .92, .95, 1])
		grad.colors = PackedColorArray([Color.TRANSPARENT, Color.TRANSPARENT, Color("101e43"), Color("101e43"),
			Color.WHITE, Color.WHITE, Color("35ffcb"), Color("35ffcb"), Color("0d2345"), Color.TRANSPARENT])
	else:
		grad.offsets = PackedFloat32Array([0, 0.46, 0.79, 1])
		grad.colors = PackedColorArray([Color.WHITE, Color(1,1,1,0.84), Color(1,1,1,0.29), Color(1,1,1,0)])
	var texture := GradientTexture2D.new()
	texture.width = 128 if ring else 48
	texture.height = texture.width
	texture.gradient = grad
	texture.fill = GradientTexture2D.FILL_RADIAL
	texture.fill_from = Vector2(.5, .5)
	texture.fill_to = Vector2(1.0, .5)
	var mat := StandardMaterial3D.new()
	mat.albedo_texture = texture
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.vertex_color_use_as_albedo = not ring
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.render_priority = 2 if ring else 1
	var disk := PlaneMesh.new()
	disk.size = Vector2.ONE
	disk.material = mat
	return disk


func _shadow(i: int, x: float, z: float, h: float, size_x: float, size_z: float) -> void:
	var a := SHADOW
	a.a *= clampf(1.0 - h * 0.27, 0.24, 1.0)
	_blobs.set_instance_color(i, a)
	_blobs.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3(size_x, 1, size_z)), Vector3(x, 0.021, z)))


## Turn the entire team towards the menu camera, with one lively row of alternating colours.
func parade(dt: float, portrait: bool) -> void:
	_wide_view(false)
	_age += dt
	for i in 8:
		var featured := i == 0 or i == 4
		var row := i % 4
		var side := 1.0 if i >= 4 else -1.0
		var gap := 0.96 if portrait else 1.30
		var x := side * ((0.86 if portrait else 0.97) + row * gap)
		var z := 0.22 - row * (1.43 if portrait else 1.07)
		var p := Vector2(x, z)
		_turns[i] = -side * (0.18 + row * 0.10)
		var hop := maxf(0.0, sin(_age * 3.2 - row * 0.55 + i * 0.13))
		_robot(i, p, 0.0, 0.0, 0.0, hop * (0.16 if featured else 0.09), featured, true)
	_spin = Basis(Vector3.RIGHT, dt * 0.5) * _spin
	var bob := absf(sin(_age * 2.3))
	_ball(Vector2(0, 1.0), bob * 0.28)
	marker.hide()
	_started = false


## A cut to the scorers at the halfway line. Reuse the eight robots, their poses and their
## shadows. No extra players or pitches are spawned.
func victory(scorer: int, t: float, portrait: bool, dt: float) -> void:
	_wide_view(false)
	_age += dt
	var group := scorer & 4
	var x := -0.06 if portrait else -0.50
	var loose := 1.0 - smoothstep(0.0, 0.48, t)
	for i in 4:
		var player := group + (scorer + i) % 4
		var offset := 0.0
		var depth := 0.0
		match i:
			1:
				offset = 1.53 if portrait else 1.87
				depth = -0.93
			2:
				offset = -1.52 if portrait else -1.96
				depth = -1.28
			3:
				offset = 3.29 if portrait else 3.69
				depth = -2.6
		var at := Vector2(x + offset * (1.0 + 0.22 * loose), depth * (1.0 + loose))
		_turns[player] = -offset * 0.17 + 0.12 * sin(t * 5.0 + i * 2.0)
		var beat := fposmod(t * 1.64 + 1.0 - 0.15 * i, 1.0)
		var jump := maxf(0.0, sin(beat * 4.04)) * (0.61 if i == 0 else 0.36)
		_feet[player] += dt * 17.0
		_robot(player, at, loose * 0.48 if i != 0 else 0.0, 0.0, 0.0, jump, true, true)
		var other := 4 - group + i
		_robot(other, Vector2(-18.0 + 1.6 * i, 6.0), 0.0, 0.0, 0.0, 0.0, false, false)
	_spin = Basis(Vector3.RIGHT, dt * 1.7) * _spin
	_ball(Vector2(x + 0.76, 0.58), absf(sin(t * 5.0)) * 0.16)
	marker.hide()
	_started = false


## All four winners fit in the final team photo, including on a narrow phone.
func podium(side: int, dt: float) -> void:
	_wide_view(false)
	_age += dt
	for i in 4:
		var slot := side * 4 + i
		var sign_x := -1.0 if i % 2 == 0 else 1.0
		var p := Vector2(sign_x * (0.87 if i < 2 else 2.47), 0 if i < 2 else -0.97)
		_turns[slot] = -sign_x * (0.14 if i < 2 else 0.31)
		var joy := maxf(0, sin(_age * 5.8 - i * 1.3)) * 0.36
		_robot(slot, p, 0, 0, 0, joy, true, true)
		_robot((1 - side) * 4 + i, Vector2(-21 + i, 8), 0, 0, 0, 0, false, false)
	_spin = Basis(Vector3.RIGHT, dt * 0.9) * _spin
	_ball(Vector2(0, 0.86), absf(sin(_age * 3.5)) * 0.12)
	marker.hide()
	_started = false


func pose(motion: KickoffMotion, sim: KickoffSim, slot: int, camera_back: Vector3, dt: float, scaling_down := false) -> void:
	_wide_view(_low or scaling_down)
	_age += dt
	_up = camera_back
	var celebration := sim.phase == "goal" or sim.phase == "over"
	var win := 0 if sim.score[0] > sim.score[1] else 1
	var scorer := sim.scorer >> 2
	for i in 8:
		var cheering := celebration and ((sim.phase == "goal" and scorer == i >> 2) or \
			(sim.phase == "over" and (sim.score[0] == sim.score[1] or win == i >> 2)))
		var look := Vector2(_up.x, _up.z) if cheering else motion.face[i]
		var yaw := atan2(look.x, look.y)
		_turns[i] = lerp_angle(_turns[i], yaw, 1.0 - exp(-19.0 * dt)) if _started else yaw
		var run := 0.0 if celebration else clampf(motion.vel[i].length() / 6.8, 0.0, 1.35)
		if _names[i] != sim.action[i]:
			_names[i] = sim.action[i]
			_actions[i] = 0.0
		var time := _actions[i]
		var kick := 0.0
		var lunge := 0.0
		if _names[i] in ["pass", "shoot"] and not celebration:
			kick = sin(clampf((time + 0.055) / 0.32, 0.0, 1.0) * PI)
		elif _names[i] in ["tackle", "dash", "save"] and not celebration:
			lunge = sin(clampf(time / 0.26, 0.0, 1.0) * PI)
		_actions[i] += dt
		_feet[i] += dt * (10.4 + run * 9.0)
		var joy := maxf(0.0, sin(_age * 10.1 + i * 1.99)) if cheering else 0.0
		_robot(i, motion.pos[i], run, kick, lunge, joy * (0.56 if sim.scorer == i else 0.32), cheering, false)
	var travel := motion.ball - _previous_ball
	if _started and travel.length_squared() > 0.00001 and travel.length_squared() < 5.0:
		_spin = (Basis(Vector3(travel.y, 0, -travel.x).normalized(), travel.length() / BALL_R) * _spin).orthonormalized()
	_previous_ball = motion.ball
	_ball(motion.ball, motion.height)
	marker.visible = slot >= 0
	if marker.visible:
		var p := motion.pos[slot]
		var d := 2.11 + 0.055 * sin(_age * 5.0)
		marker.transform = Transform3D(Basis.from_scale(Vector3(d, 1, d)), Vector3(p.x, 0.034, p.y))
	_started = true


func _ball(p: Vector2, height: float) -> void:
	ball.transform = Transform3D(_spin, Vector3(p.x, BALL_R + height, p.y))
	_shadow(8, p.x, p.y, height, 1.14, 0.98)


## Animate limbs about real joints. The head follows the body, but stays up while leaning into a
## run. Short steps, a planted support foot for the kick and independent celebrations at full time.
func _robot(i: int, at: Vector2, run: float, kick: float, lunge: float, jump: float, cheer: bool, posing: bool) -> void:
	var team := i >> 2
	var id := i % 4
	var stride := sin(_feet[i]) * minf(run, 1.0)
	var bounce := 0.087 * absf(stride) + 0.026 * (0.5 + 0.5 * sin(4.3 * _age + i)) + jump
	var lean := 0.19 * run + 0.36 * lunge - 0.136 * kick
	var sway := -stride * 0.085 + 0.11 * kick
	var frame := Basis(Vector3.UP, _turns[i]).scaled(Vector3.ONE * SCALE)
	var torso := Transform3D(frame * Basis.from_euler(Vector3(lean, 0, sway)), Vector3(at.x, bounce, at.y) + frame * BODY)
	_shirts[team].set_instance_transform(id, torso)
	var tilt := 0.038 * sin(3.0 * _age + i) + sway * 0.5
	var gaze := -0.22 if posing else -0.34
	heads[i].transform = Transform3D(frame * Basis.from_euler(Vector3(gaze + lean * 0.35, 0, tilt)), torso * Vector3(0, 0.637, 0))
	for k in 2:
		var s: float = SIGN[k]
		var index := 2 * id + k
		var stride_angle := s * 0.77 * stride
		var lift := kick if k == 1 else 0.0
		var hip := Vector3(s * 0.165, -0.219 + 0.095 * maxf(-stride_angle, 0.0) + 0.016 * lift, 0)
		var leg := Basis(Vector3.RIGHT, stride_angle * (1.0 - kick) - 1.24 * lift - lean)
		_legs[team].set_instance_transform(index, torso * Transform3D(leg, hip))
		var raise_arm := 2.54 + 0.31 * sin(_age * 9.0 + s + i) if cheer else 0.28 + run * 0.18 + kick * 0.51
		var arm := Basis.from_euler(Vector3(-stride_angle + kick * s * 0.51, 0, s * raise_arm))
		_arms[team].set_instance_transform(index, torso * Transform3D(arm, Vector3(s * 0.39, 0.129, 0)))
	_shadow(i, at.x + 0.04, at.y + 0.025, bounce, 1.61, 1.27)
