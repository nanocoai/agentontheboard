extends Node
## Checks the padel game's camera on each kind of screen (PadelView._frame_camera and _camera), in the padel club as a
## person plays the game there (main.gd's open_padel; demo mode, the club's robots on both sides). On a phone held
## upright (412 x 915, 375 x 812) the camera stands as far back as the court's width needs, and stands still but for
## a smash's shake: through a whole game, both players (every bone of each, and their racket's head) and the ball stay
## in the part of the screen the 3D view shows, between the HUD's score bar and its ticker (there they leave it a band
## of about a quarter of the screen's height); the ball at least in part. (It stopped at 30 m there, where a player
## near a back wall was off the screen in almost every frame.)
## On a computer's window and a phone held sideways the camera stands where it stood (the court and 1.05 m on each
## side across the screen, at least 13 m) and still comes closer in the last point's slow motion.
## The game is stepped as it steps itself (60 steps a second: its sim and view, then each player's clips), each step
## drawn. A headless engine waits 6.9 ms after each frame, as no window draws (its low processor sleep): the test steps
## on its own clock and waits none (nothing it checks reads the real time), so a whole game takes seconds, not a minute.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_padel_game_screens.tscn      (TEST_VERBOSE=1 prints every check)

const PADEL_DEMO := "res://demo/padel_feed.json"
const MainScript := preload("res://app/main.gd")
## [demo seed, an upright phone's screen]: a whole game on each
const UPRIGHT := [[3, Vector2i(412, 915)], [7, Vector2i(375, 812)]]
## [screen, what it is, the camera's distance there (m)]: as these screens have always framed the court
const WIDE := [[Vector2i(1600, 900), "a computer's window", 14.63], [Vector2i(844, 390), "a phone held sideways", 13.0],
	[Vector2i(915, 412), "a larger phone held sideways", 13.0]]
const STEP := 1.0 / 60.0
## The camera's shake on a smash (PadelView._camera; PadelSim's shake at most 13) moves it this far at most (m): 0.052
## across and 0.8 of that up
const SHAKE := 0.07
## After the match point: the end's cheers, the winner's dance and the loser's faint
const END_S := 4.0
## The HUD's score bar covers the picture from the window's top down to this height of its 960 x 640 canvas, and its
## ticker from this one down to the window's bottom (PadelHud._draw_bar, _draw_ticker): the 3D view shows between
const HUD_BAR_END := 57.0
const HUD_TICKER_TOP := 604.0

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"


func _ready() -> void:
	OS.low_processor_usage_mode_sleep_usec = 0
	var m: Node = MainScript.new()
	m.autostart = false
	add_child(m)
	await get_tree().process_frame
	m._open_file(PADEL_DEMO)
	var club := m._office as PadelWorld
	_check(club != null, "the padel demo opens the padel club")
	if club != null and await _until(func() -> bool: return club.is_crowd_ready(), 90.0):
		for w: Array in WIDE:
			get_tree().root.size = w[0]
			await _wide(m, w[0], String(w[1]), float(w[2]))
		for u: Array in UPRIGHT:
			get_tree().root.size = u[1]
			await _upright(m, int(u[0]), u[1])
	else:
		_check(false, "the club loads with its people")
	m.queue_free()
	await get_tree().process_frame
	print("test_padel_game_screens: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)


func _until(cond: Callable, seconds := 60.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


## A demo game opened on the screen the window has now, its intro skipped; null when it does not open.
func _open(m: Node, seed: int) -> PadelGame:
	m.open_padel({"mode": "demo", "seed": seed})
	if not await _until(func() -> bool: return m._padel != null and (m._padel as PadelGame).screen == "match", 30.0):
		return null
	var g: PadelGame = m._padel
	g.set_process(false)
	g.sim.skip_intro()
	return g


## A computer's window or a phone held sideways: the camera where it has always stood, and in the last point's slow
## motion it comes closer.
func _wide(m: Node, size: Vector2i, screen: String, dist: float) -> void:
	var g := await _open(m, 3)
	_check(g != null, "the game opens on %s" % screen)
	if g == null:
		return
	var v := g.view
	var elev := deg_to_rad(27.0)
	var target := Vector3(0.0, 0.55, 0.55)
	var pos := target + Vector3(0.0, sin(elev), cos(elev)) * dist
	_check(Vector2(v.vp.size) == Vector2(size) and absf(v._cam_dist - dist) < 0.01
		and v._cam_base.origin.distance_to(pos) < 0.02 and v._cam_base.basis.z.dot((pos - target).normalized()) > 0.9999,
		"on %s (%dx%d) the camera stands where it always has: %.2f m from the court (%.2f m), looking down on it at 27 degrees"
		% [screen, size.x, size.y, dist, v._cam_dist])
	g.sim.slow = 0.25   # the last point's slow motion
	for i in 60:
		v._camera(g.sim, STEP)
	var closer := v._cam_base.origin.distance_to(target) - v.cam.global_position.distance_to(target)
	_check(closer > 0.2 * dist,
		"on %s the camera comes closer in the last point's slow motion, as it always has (%.2f m closer)" % [screen, closer])
	m._close_padel()
	await get_tree().process_frame


## A phone held upright: a whole demo game, every step drawn and checked.
func _upright(m: Node, seed: int, size: Vector2i) -> void:
	var g := await _open(m, seed)
	var screen := "an upright phone (%dx%d)" % [size.x, size.y]
	_check(g != null, "seed %d: the game opens on %s" % [seed, screen])
	if g == null:
		return
	var v := g.view
	var chars: Array[OfficeCharacter] = []
	for d: Dictionary in v.players:
		var c: OfficeCharacter = d.char
		if c != null:
			c.set_process(false)
			c.anim_tree.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
			chars.append(c)
	_check(chars.size() == 2, "seed %d: both players are drawn on %s" % [seed, screen])
	if chars.size() != 2:
		return
	# the court's width across the screen: the court and 1.05 m on each side
	var tan_h := tan(deg_to_rad(PadelView.VFOV) * 0.5) * float(size.x) / float(size.y)
	var fit := (PadelView.HALF_X + 1.05) / tan_h
	_check(absf(v._cam_dist - fit) < 0.01,
		"seed %d: on %s the camera stands as far back as the court and 1.05 m on each side need across the screen: %.2f m (%.2f m)"
		% [seed, screen, fit, v._cam_dist])
	var band := _band(g)   # the part of the screen the 3D view shows (px)
	var steps := 0
	var off := 0         # steps with a point off the screen
	var near_back := 0   # steps with a player within a metre of a back wall
	var offs := {}       # what -> steps
	var worst := 0.0     # px
	var edge := INF      # the nearest any point comes to an edge of the band (px)
	var moved := 0.0     # the camera's furthest from where it stands (m)
	var end_t := 0.0
	for guard in 60 * 300:
		await _step(g, chars)
		steps += 1
		var out := PackedStringArray()
		var back := false
		for i in v.players.size():
			var d: Dictionary = v.players[i]
			var c: OfficeCharacter = d.char
			var pts := PackedVector3Array()
			for b in c.skeleton.get_bone_count():
				pts.append((c.skeleton.global_transform * c.skeleton.get_bone_global_pose(b)).origin)
			var rk: Node3D = d.racket
			if rk != null and rk.visible:
				pts.append(rk.global_transform * PadelRacket.HEAD)
			for p in pts:
				var e := _inside(v, p, band)
				edge = minf(edge, e)
				if e < 0.0:
					worst = maxf(worst, -e)
					if not c.person_id in out:
						out.append(c.person_id)
			var sp: PadelSim.Player = g.sim.players[i]
			if absf(sp.x - (PadelSim.CX0 if sp.side < 0 else PadelSim.CX1)) * PadelView.KX < 1.0:
				back = true
		if v._ball.visible:
			var bp := v._ball.global_position   # at least in part: its centre no further out than its radius
			var e := _inside(v, bp, band) + v.cam.unproject_position(bp).distance_to(
					v.cam.unproject_position(bp + v.cam.global_basis.y * PadelView.BALL_R))
			edge = minf(edge, e)
			if e < 0.0:
				worst = maxf(worst, -e)
				out.append("the ball")
		if back:
			near_back += 1
		if not out.is_empty():
			off += 1
			for w: String in out:
				offs[w] = int(offs.get(w, 0)) + 1
		moved = maxf(moved, v.cam.global_position.distance_to(v._cam_base.origin))
		if g.sim.state == "end":
			end_t += STEP
			if end_t > END_S:
				break
	_check(g.sim.state == "end" and near_back > 300,
		"seed %d: on %s the game is played to its end (%s, %d steps), a player near a back wall in %d of them"
		% [seed, screen, g.sim.score_text(), steps, near_back])
	_check(off == 0,
		"seed %d: on %s both players (every bone, the racket's head) and the ball (at least in part) stay in the part of the screen the 3D view shows, between the HUD's score bar and ticker (%.0f px of its %d), in every step, the winner's dance too (%d of %d steps with one out of it%s; the nearest to an edge %.1f px)"
		% [seed, screen, band.size.y, size.y, off, steps, "" if offs.is_empty() else ": %s, %.0f px out at most" % [offs, worst], edge])
	_check(moved < SHAKE,
		"seed %d: on %s the camera stands still but for a smash's shake, as a closer one at a match point or one following the ball would cut a player off (it moves %.3f m at most)"
		% [seed, screen, moved])
	for c in chars:
		c.set_process(true)
	m._close_padel()
	await get_tree().process_frame


## How far inside a part `r` of the view's picture a point shows (px to its nearest edge; less than 0 outside it, -9999
## behind the camera).
static func _inside(v: PadelView, p: Vector3, r: Rect2) -> float:
	if v.cam.is_position_behind(p):
		return -9999.0
	var s := v.cam.unproject_position(p)
	return minf(minf(s.x - r.position.x, r.end.x - s.x), minf(s.y - r.position.y, r.end.y - s.y))


## The part of the view's picture (px) the HUD leaves the 3D view: the whole width, from below its score bar to above
## its ticker (its canvas fit to the window, centred: PadelHud._draw).
static func _band(g: PadelGame) -> Rect2:
	var h := g.hud
	var s := minf(h.size.x / PadelHud.W, h.size.y / PadelHud.H)
	var top := (h.size.y - PadelHud.H * s) * 0.5
	var k := float(g.view.vp.size.y) / maxf(1.0, h.size.y)
	return Rect2(0.0, (top + HUD_BAR_END * s) * k, float(g.view.vp.size.x), (HUD_TICKER_TOP - HUD_BAR_END) * s * k)


## One step of the game as it steps itself: its sim and view, then each player's clips; then a frame, so the skeletons
## update as they are drawn.
func _step(g: PadelGame, chars: Array[OfficeCharacter]) -> void:
	g._process(STEP)
	for c in chars:
		c._process(STEP)
		c.anim_tree.advance(STEP)
	await get_tree().process_frame
