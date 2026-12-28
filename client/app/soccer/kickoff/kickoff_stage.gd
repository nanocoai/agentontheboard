# SPDX-License-Identifier: Apache-2.0
class_name KickoffStage
extends TextureRect
## A small, separate render target. Keep the HUD and touches in native canvas units even when the
## pitch drops a resolution step. The club's viewport is paused and the club's assets are reused.

var court: KickoffPitch
var squad: KickoffSquad
var lens: Camera3D
var vp: SubViewport
var mobile := false
var upright := false
var ready_to_play := false
var at_summit := false
var low := false
var right := Vector2.RIGHT
var down := Vector2.DOWN
var age := 0.0
var pixel_scale := 1.0

var spotlight := false
var thumb_zones: Array[Rect2] = []
var _lift := 0.0
var _reduced := false
var _focus := Vector2.ZERO
var _back := Vector3.BACK
var _celebrate := 0.0
var _watch_zoom := 0.0
var _slow_for := 0.0
var _steady_for := 0.0
var _adjust_after := 3.0
var _featured := true
var _view_width := 52.0
var _pixel_size := Vector2i.ZERO


func _ready() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	stretch_mode = TextureRect.STRETCH_SCALE
	vp = SubViewport.new()
	vp.name = "PitchView"
	vp.own_world_3d = true
	vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	vp.handle_input_locally = false
	vp.gui_disable_input = true
	vp.positional_shadow_atlas_size = 0
	vp.use_taa = false
	vp.screen_space_aa = Viewport.SCREEN_SPACE_AA_DISABLED
	add_child(vp)
	texture = vp.get_texture()
	lens = Camera3D.new()
	lens.keep_aspect = Camera3D.KEEP_WIDTH
	lens.near = 0.25
	lens.far = 188.0
	vp.add_child(lens)
	lens.current = true
	resized.connect(_fit)
	get_viewport().size_changed.connect(_fit)


func build(summit: bool, on_phone: bool, economy: bool) -> void:
	mobile = on_phone
	low = economy or mobile
	_reduced = Layout.less_motion.call()
	# Phone GPUs get the same geometry and poses with single-pass contact shadows.
	vp.msaa_3d = Viewport.MSAA_DISABLED if low else Viewport.MSAA_2X
	_fit()
	use_stadium(summit)
	squad = KickoffSquad.new()
	vp.add_child(squad)
	squad.build(low)
	squad.ball.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	ready_to_play = true
	lineup(0.0)


## The host picks the venue. Switch just the scenery when a guest came from the other stadium.
func use_stadium(summit: bool) -> void:
	if court != null:
		if summit == at_summit:
			return
		# Remove the old WorldEnvironment before attaching the new one.
		vp.remove_child(court)
		court.queue_free()
	at_summit = summit
	court = KickoffPitch.new()
	vp.add_child(court)
	court.build(summit, low)


func _fit() -> void:
	if vp == null or size.x < 4 or size.y < 4:
		return
	upright = size.y > size.x * 1.11
	# Cap view pixels on high-DPI displays. Quality adjustments never shrink the controls.
	var px := size * get_viewport().get_final_transform().get_scale()
	var budget := 960000.0 if low else 2240000.0
	var factor := minf(1.0, sqrt(budget / maxf(px.x * px.y, 1.0))) * pixel_scale
	var resolution := Vector2i((px * factor).round()).maxi(8)
	if resolution != _pixel_size:
		_pixel_size = resolution
		vp.size = resolution


## A short spike at kickoff or an idle menu should never cause the texture to bounce between sizes.
func _adapt(delta: float) -> void:
	if age < _adjust_after or delta > 0.25 or delta <= 0.0 or not get_window().has_focus():
		return
	if delta > 1.0 / 40.0:
		_slow_for += delta
		_steady_for = 0.0
	elif delta < 1.0 / 54.0:
		_steady_for += delta
		_slow_for = maxf(0.0, _slow_for - delta * 1.5)
	else:
		_steady_for = 0.0
		_slow_for = maxf(0.0, _slow_for - delta * 0.6)
	var next := pixel_scale
	if _slow_for > 1.5:
		next = maxf(0.66, pixel_scale - 0.17)
	elif _steady_for > 12.0:
		next = minf(1.0, pixel_scale + 0.17)
	if not is_equal_approx(next, pixel_scale):
		pixel_scale = next
		_adjust_after = age + 4.0
		_slow_for = 0.0
		_steady_for = 0.0
		_fit()


func _camera(where: Vector3, direction: Vector3, width: float, lift: float) -> void:
	lens.look_at_from_position(where + direction, where)
	lens.fov = rad_to_deg(2.0 * atan(width * 0.5 / direction.length()))
	lens.position += lens.basis.y * (lift * width * size.y / maxf(1.0, size.x))


## Portrait goes upfield. Landscape attacks to the right for the home team. Turn the whole view
## for the other side, so both children see their own goal on the same side of their screen.
func align_view(away: bool) -> void:
	var sign_x := -1.0 if away else 1.0
	right = Vector2.DOWN * sign_x if upright else Vector2.RIGHT * sign_x
	down = Vector2.LEFT * sign_x if upright else Vector2.DOWN * sign_x
	_back = Vector3(down.x, 0, down.y)


func lineup(delta: float) -> void:
	age += delta
	_featured = true
	spotlight = false
	_lift = 0.0
	var aspect := size.x / maxf(1.0, size.y)
	var width := maxf(10.3, aspect * 7.6)
	if upright:
		width = clampf(7.7 * aspect / 0.54, 6.4, 9.5)
	var pan := 0.0 if _reduced else sin(age * 0.51) * 0.43
	var high := 3.8 if not upright else 4.4
	_camera(Vector3(0, 0.97, 0), Vector3(pan, high, 11.6), width, -0.035 if not upright else -0.055)
	squad.parade(delta if not _reduced else 0.0, upright)


func results(link: KickoffSession, delta: float) -> void:
	var score := link.sim.score
	if score[0] == score[1]:
		lineup(delta)
		return
	age += delta
	_featured = true
	spotlight = false
	_lift = 0.0
	var aspect := size.x / maxf(size.y, 1.0)
	var width := maxf(7.55, aspect * 6.45)
	var pan := 0.0 if _reduced else 0.26 * sin(age * 0.72)
	_camera(Vector3(0, 1.05, 0), Vector3(pan, 3.11, 10.2), width, -0.040 if upright else -0.023)
	squad.podium(0 if score[0] > score[1] else 1, 0.0 if _reduced else delta)


func play(link: KickoffSession, motion: KickoffMotion, delta: float) -> void:
	age += delta
	var sim := link.sim
	var dt := minf(delta, 0.1)
	_adapt(delta)
	var me := maxi(link.slot, 0)
	align_view(me >= 4)
	var aspect := size.x / maxf(1.0, size.y)
	var g := sim.phase == "goal"
	# Give the player time to see the ball go in, then cut to a short team celebration.
	# A cut keeps the camera out of a long, fast flight along the pitch.
	var victory_time := KickoffSim.GOAL_S - sim.pause_left - 0.39
	spotlight = g and not _reduced and sim.scorer >= 0 and victory_time >= 0.0
	if spotlight:
		_featured = true
		_lift = 0.0
		var slide := smoothstep(0.0, 1.41, victory_time)
		var width := maxf(6.25, aspect * 5.65) if not upright else maxf(4.45, aspect * 7.08)
		var aim := Vector3(0, 1.19, 0.0)
		_camera(aim, Vector3(-0.62 + slide, 2.5, 8.1), width * (1.0 - 0.10 * slide), 0.058)
		squad.victory(sim.scorer, victory_time, upright, dt)
		return
	# A gentle tracking shot for the audience. Ease back to the wide view on takeover.
	_watch_zoom = lerpf(_watch_zoom, 1.0 if link.watching and not _reduced else 0.0, 1.0 - exp(-dt * 3.5))
	var watch := motion.ball.lerp(motion.pos[me], 0.29 * (1.0 - _watch_zoom))
	var point := watch * (0.32 if g else 0.043 + 0.20 * _watch_zoom)
	if _reduced:
		point = Vector2.ZERO
	if _featured:
		_focus = Vector2.ZERO
		_watch_zoom = 0.0
		_celebrate = 0.0
		_featured = false
	_focus = _focus.lerp(point, 1.0 - exp(-dt * (6.0 if g else 4.6)))
	_celebrate = lerpf(_celebrate, 1.0 if g and not _reduced else 0.0, 1.0 - exp(-dt * 5.2))
	var angle := 53.0
	var width := 51.4
	var lift := -0.005
	var eye := 80.0
	if upright:
		# Save the lower part of the screen for the thumb controls and the top for the score.
		angle = 56.0
		width = maxf(31.5, 54.8 * aspect)
		lift = -0.046
		eye = 112.0
	else:
		angle = clampf(56.0 - (aspect - 1.64) * 18.0, 44.0, 58.0)
		width = maxf(51.5, aspect * (sin(deg_to_rad(angle)) * 29.7 + 1.8))
	var radians := deg_to_rad(angle)
	var gaze := Vector3(_focus.x, 0, _focus.y)
	_view_width = width * (1.0 - 0.17 * _celebrate - 0.115 * _watch_zoom * (1.0 - _celebrate))
	_camera(gaze, (_back * cos(radians) + Vector3.UP * sin(radians)) * eye, _view_width, lift)
	if not thumb_zones.is_empty() and not _reduced and not link.watching:
		var a := screen(motion.pos[me])
		var b := screen(motion.ball, motion.height)
		var wanted := 0.0
		if not g and sim.phase == "play":
			wanted = maxf(_keep_clear(a), _keep_clear(b))
			# If the two are at opposite ends, preserve sight of both.
			wanted = clampf(wanted, 0.0, maxf(0.0, minf(a.y, b.y) / size.y - 0.12))
		_lift = lerpf(_lift, wanted, 1.0 - exp(-dt * 7.4))
		lens.position -= lens.basis.y * (_lift * _view_width / aspect)
	squad.pose(motion, sim, sim.owner if link.watching else me, _back, dt, pixel_scale < 1.0)
	# Keep the ball legible behind a robot or the near post. Move it along its own camera ray
	# and shrink it by the same ratio, preserving exactly its size, screen position and shadow.
	var k := 1.0 - 2.85 / maxf(4.0, lens.position.distance_to(squad.ball.position))
	squad.ball.position = lens.position.lerp(squad.ball.position, k)
	squad.ball.basis = squad.ball.basis.scaled(Vector3.ONE * k)


## Slide the camera just far enough to keep the ball and the local player above a thumb.
## Start the movement a little before the edge of a control so the pitch never snaps.
func _keep_clear(p: Vector2) -> float:
	var wanted := 0.0
	for zone in thumb_zones:
		var d := absf(p.x - zone.get_center().x)
		var r := zone.size.x * 0.5
		var near := 1.0 - smoothstep(r * 0.77, r * 2.36, d)
		wanted = maxf(wanted, (p.y - zone.position.y + r * 0.48) * near)
	return minf(wanted / size.y, 0.36)


func screen(p: Vector2, height := 0.0) -> Vector2:
	return lens.unproject_position(Vector3(p.x, height, p.y)) * size / Vector2(vp.size)


func field(p: Vector2) -> Vector2:
	var pixel := p * Vector2(vp.size) / size
	var ray := lens.project_ray_normal(pixel)
	var at := lens.project_ray_origin(pixel)
	var target := at + ray * (-at.y / minf(-0.02, ray.y))
	return Vector2(target.x, target.z)


func world_move(direction: Vector2) -> Vector2:
	return right * direction.x + down * direction.y


func pixels_per_metre() -> float:
	return size.x / _view_width
