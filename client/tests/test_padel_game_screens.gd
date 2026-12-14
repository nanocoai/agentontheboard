extends Node
## Checks the padel game's camera on each kind of screen (PadelView._frame_camera and _camera), in the padel club as a
## person plays the game there (main.gd's open_padel; demo mode, the club's robots on both sides). On a phone held
## upright (412 x 915, 375 x 812) the camera stands as far back as the court's width needs, and stands still but for
## a smash's shake: through a whole game, both players (every bone of each, and their racket's head) and the ball stay
## in the part of the screen the 3D view shows, between the HUD's score bar and its ticker (there they leave it a band
## of about a quarter of the screen's height); the ball at least in part. (It stopped at 30 m there, where a player
## near a back wall was off the screen in almost every frame.) There the HUD draws its upright layout (PadelHud.UP_W) in
## the room above and below that band: every word of the score bar, the ticker and the hint to turn the phone at least
## PadelHud.UP_TEXT px, inside the safe area (a notch and a home bar: INSETS) and off the court's band, and the name tags
## and bubbles over the court as large; each tag has its player's name alone (the bar names the owner) and stays on the
## screen with its chips, a usual full name's too; the game's first match shows the hint, which goes by itself or at a
## tap. An unfolded foldable held upright is wide but low (FOLDED_OUT): there a ghost match's badge is whole as well, over
## the bar's words. An upright phone runs the phone layout, a 2D unit a point (Layout): so do these (headless, a point is
## a pixel). A phone held sideways has the phone's bar and ticker (PadelPhone), every word as large, inside the safe area
## and off the court's players, its tags with the name alone, and no hint. A computer's window has the HUD's canvas, as
## before, its tags with the owner after the name (a right-to-left one after its dot), and no hint.
## On a computer's window and a phone held sideways the camera stands where it stood (the court and 1.05 m on each
## side across the screen, at least 13 m) and still comes closer in the last point's slow motion.
## The game is stepped as it steps itself (60 steps a second: its sim and view, then each player's clips), each step
## drawn. A headless engine waits 6.9 ms after each frame, as no window draws (its low processor sleep): the test steps
## on its own clock and waits none (nothing it checks reads the real time), so a whole game takes seconds, not a minute.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_padel_game_screens.tscn      (TEST_VERBOSE=1 prints every check)

const PADEL_DEMO := "res://demo/padel_feed.json"
const MainScript := preload("res://app/main.gd")
## [demo seed, an upright phone's screen, how the turn hint goes: "time" (by itself) or "tap", the players' names ("":
## the club's own)]: a whole game on each
const UPRIGHT := [[3, Vector2i(412, 915), "time", ""], [7, Vector2i(375, 812), "tap", "Dana Levinson"]]
## The upright phones' safe area (Layout.insets: left, top, right, bottom, px): a notch and a home bar
const INSETS := Vector4(0.0, 47.0, 0.0, 34.0)
## [an unfolded foldable's screen held upright, the top of its safe area (px)]
const FOLDED_OUT := [[Vector2i(717, 830), 0.0], [Vector2i(717, 830), 32.0], [Vector2i(673, 841), 0.0]]
## An owner whose name reads from right to left, and a tag's words after the player's name on a wide screen with it: the
## mark that keeps their text left to right, the dot, and the name in its isolate
const OWNER := "דנה"
const OWNER_AFTER := "\u200e · \u2068דנה\u2069"
## [screen, what it is, the camera's distance there (m)]: as these screens have always framed the court
const WIDE := [[Vector2i(1600, 900), "a computer's window", 14.63], [Vector2i(844, 390), "a phone held sideways", 13.0],
	[Vector2i(915, 412), "a larger phone held sideways", 13.0]]
## The safe area of a phone held sideways: its notch at either side, its home bar
const SIDE_INSETS := Vector4(47.0, 0.0, 47.0, 21.0)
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
			await _upright(m, int(u[0]), u[1], String(u[2]), String(u[3]))
		for f: Array in FOLDED_OUT:
			get_tree().root.size = f[0]
			await _folded_out(m, f[0], float(f[1]))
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


## The game's players with another owner, and another name ("": their own); the feed's people stay as they are.
func _rename(g: PadelGame, to: String) -> void:
	for p: PadelSim.Player in g.sim.players:
		p.agent = p.agent.duplicate()
		p.agent["owner"] = OWNER
		if not to.is_empty():
			p.agent["name"] = to


## The phone layout on this screen (a unit a point: Layout._update), with its safe area (px); the units a pixel.
func _phone_layout(size: Vector2i, insets: Vector4) -> float:
	get_tree().root.content_scale_size = size
	Layout.force(true, size.x > size.y)
	var k := get_tree().root.get_visible_rect().size.x / float(size.x)
	Layout.insets = insets * k
	return k


func _desktop_layout() -> void:
	Layout.force(false)
	Layout.insets = Vector4.ZERO
	get_tree().root.content_scale_size = Layout.DESKTOP_BASE


## A computer's window or a phone held sideways: the camera where it has always stood, and in the last point's slow
## motion it comes closer.
func _wide(m: Node, size: Vector2i, screen: String, dist: float) -> void:
	var phone := size.y < 480
	if phone:
		_phone_layout(size, SIDE_INSETS)
	var g := await _open(m, 3)
	_check(g != null, "the game opens on %s" % screen)
	if g == null:
		_desktop_layout()
		return
	var v := g.view
	var elev := deg_to_rad(27.0)
	var target := Vector3(0.0, 0.55, 0.55)
	var pos := target + Vector3(0.0, sin(elev), cos(elev)) * dist
	_check(Vector2(v.vp.size) == Vector2(size) and absf(v._cam_dist - dist) < 0.01
		and v._cam_base.origin.distance_to(pos) < 0.02 and v._cam_base.basis.z.dot((pos - target).normalized()) > 0.9999,
		"on %s (%dx%d) the camera stands where it always has: %.2f m from the court (%.2f m), looking down on it at 27 degrees"
		% [screen, size.x, size.y, dist, v._cam_dist])
	g.hud.record = true
	_rename(g, "")
	await get_tree().process_frame
	await get_tree().process_frame
	_check(not g.hud.upright() and not g.hud.turn_hint() and g.hud.drawn_up.is_empty() != phone,
		"on %s the HUD draws %s, not the upright layout, and no hint to turn the phone" % [screen, "the phone's own" if phone else "its canvas, as before"])
	if phone:
		await _sideways(g, screen)
	else:
		_check(g.hud.drawn.has("LIVE"), "on %s the ticker's LIVE pill is there" % screen)
		var tags := g.sim.players.filter(func(p: PadelSim.Player) -> bool: return g.hud.drawn.has(String(p.agent.name) + OWNER_AFTER))
		_check(tags.size() == 2,
			"on %s each name tag has the owner after the player's name, a right-to-left one after its dot (%d of 2)" % [screen, tags.size()])
	g.sim.slow = 0.25   # the last point's slow motion
	for i in 60:
		v._camera(g.sim, STEP)
	var closer := v._cam_base.origin.distance_to(target) - v.cam.global_position.distance_to(target)
	_check(closer > 0.2 * dist,
		"on %s the camera comes closer in the last point's slow motion, as it always has (%.2f m closer)" % [screen, closer])
	m._close_padel()
	_desktop_layout()
	await get_tree().process_frame


## A phone held sideways, for twenty seconds of a match: every word of the bar and the ticker at least PadelHud.UP_TEXT px
## and inside the safe area, a line of the ticker that has room as it is (no dots); the bar and the ticker off the players
## (every bone); each tag the player's name alone.
func _sideways(g: PadelGame, screen: String) -> void:
	var hud := g.hud
	var v := g.view
	var safe := Rect2(Vector2(Layout.insets.x, Layout.insets.y), hud.size - Vector2(Layout.insets.x + Layout.insets.z, Layout.insets.y + Layout.insets.w))
	var bar := PadelPhone.BAR * hud.on_phone._bar_scale()
	var low := hud.size.y - Layout.insets.w - PadelPhone.TICKER * hud.on_phone._bar_scale()
	var line := safe.size.x / hud.on_phone._bar_scale() - 2.0 * PadelPhone.EDGE - 64.0   # what the ticker's line has (LIVE is 64)
	var bad := {}
	var words := 0
	var tags := 0
	var under := 0
	var steps := 0
	var chars: Array[OfficeCharacter] = []
	for d: Dictionary in v.players:
		var c: OfficeCharacter = d.char
		if c != null:
			c.set_process(false)
			c.anim_tree.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
			chars.append(c)
	for i in 1200:
		await _step(g, chars)
		if g.sim.state in ["intro", "end"]:
			continue
		steps += 1
		for e: Array in hud.drawn_up:
			if e[3] == "court":
				continue
			if e[3] == "tag":
				tags += 1
				if not g.sim.players.any(func(p: PadelSim.Player) -> bool: return String(p.agent.name) == String(e[0])):
					bad["a tag says more than the name"] = e[0]
				continue
			words += 1
			if float(e[2]) < PadelHud.UP_TEXT - 0.01:
				bad["small: %s" % e[0]] = e[2]
			if not safe.encloses(e[1]):
				bad["outside: %s" % e[0]] = e[1]
			if e[3] == "ticker" and String(e[0]).ends_with("…") and not hud._ticker.ends_with("…") and hud._tw(hud._ticker, PadelHud.UP_TEXT, 700) <= line:
				bad["cut, and it has room: %s" % e[0]] = line
		for c in chars:
			for b in c.skeleton.get_bone_count():
				var p := v.cam.unproject_position((c.skeleton.global_transform * c.skeleton.get_bone_global_pose(b)).origin) / band_k(g)
				if p.y < bar or p.y > low:
					under += 1
	_check(bad.is_empty() and words > steps and tags > steps and steps > 600,
		"on %s every word of the bar and the ticker is at least %.0f px and inside the safe area, and a tag says the name alone (%d words, %d tags in %d steps%s)"
		% [screen, PadelHud.UP_TEXT, words, tags, steps, "" if bad.is_empty() else "; %s" % bad])
	_check(under == 0, "on %s the bar and the ticker stand off both players in every step (%d bones under them)" % [screen, under])
	for c in chars:
		c.set_process(true)


## A phone held upright: a whole demo game, every step drawn and checked. `hint_goes`: "time" (the turn hint goes by
## itself) or "tap"; `called`: both players' name ("": their own).
func _upright(m: Node, seed: int, size: Vector2i, hint_goes: String, called: String) -> void:
	var k := _phone_layout(size, INSETS)   # 2D units a pixel
	var g := await _open(m, seed)
	var screen := "an upright phone (%dx%d)" % [size.x, size.y]
	_check(g != null, "seed %d: the game opens on %s" % [seed, screen])
	if g == null:
		_desktop_layout()
		return
	g.hud.record = true
	_rename(g, called)
	_name_over_rows(g.hud, "seed %d: on %s" % [seed, screen])
	var hinted := g.hud.turn_hint()   # at the game's first match
	if hint_goes == "tap":
		g._press(Vector2(size) * 0.5, false)
		_check(hinted and not g.hud.turn_hint(),
			"seed %d: on %s the game's first match shows the hint to turn the phone, and a tap takes it away" % [seed, screen])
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
		_desktop_layout()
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
	var hud := g.hud
	var safe := Rect2(INSETS.x * k, INSETS.y * k, hud.size.x - (INSETS.x + INSETS.z) * k, hud.size.y - (INSETS.y + INSETS.w) * k)
	var court := Rect2(0.0, band.position.y / band_k(g), hud.size.x, band.size.y / band_k(g))   # in the HUD's units
	var words := 0       # words of the bar, the ticker and the hint drawn (a step's)
	var hints := 0       # of them, the hint's
	var under := 0       # of those, over another text (the intro's, the button that leaves)
	var tagged := 0      # words over the court (a name tag, a bubble)
	var tags := 0        # of them, the name tags
	var cut := 0         # of those, off the screen's sides, with their chips
	var cut_most := 0.0  # the furthest (px)
	var long_tags := {}  # what a tag says -> times, where it is more than the player's name
	var small := {}      # word -> its px, under PadelHud.UP_TEXT
	var astray := {}     # word -> where it was drawn (px), out of the safe area or over the court's band
	var carded := 0      # words of the result card, once it stands
	var least := INF     # the smallest word (px)
	for guard in 60 * 300:
		await _step(g, chars)
		steps += 1
		if steps == 30 and hint_goes == "time":
			hud._process(PadelHud.TURN_HINT_S)   # its time
			_check(hinted and hints > 0 and under == 0 and not hud.turn_hint(),
				"seed %d: on %s the game's first match shows the hint to turn the phone (%d rows drawn, %d of them over another word), and it goes by itself after %.0f s"
				% [seed, screen, hints, under, PadelHud.TURN_HINT_S])
		for e: Array in hud.drawn_up:
			var px := float(e[2]) / k
			least = minf(least, px)
			if px < PadelHud.UP_TEXT - 0.01:
				small[String(e[0])] = px
			if String(e[3]) in ["court", "tag"]:
				tagged += 1
				if String(e[3]) == "tag":
					tags += 1
					var t: Rect2 = e[1]
					var out_px := maxf(safe.position.x - t.position.x, t.end.x - safe.end.x) / k
					if out_px > 0.0:
						cut += 1
						cut_most = maxf(cut_most, out_px)
					if not g.sim.players.any(func(p: PadelSim.Player) -> bool: return String(p.agent.name) == String(e[0])):
						long_tags[String(e[0])] = int(long_tags.get(String(e[0]), 0)) + 1
				continue
			words += 1
			var r: Rect2 = e[1]
			if String(e[3]) == "hint":
				hints += 1
				if hud.drawn_up.any(func(o: Array) -> bool: return not String(o[3]) in ["hint", "court", "tag"] and (o[1] as Rect2).intersects(r)):
					under += 1
			if e[3] == "screen" and g.sim.state == "end":
				if g.sim.state_t < PadelPhone.RESULT_AT + PadelPhone.RESULT_IN:
					continue   # the result card on its way up from the lower edge
				carded += 1
			if not safe.encloses(r) or (r.intersects(court) and e[3] != "screen"):
				astray[String(e[0])] = r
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
	_check(hud.upright() and words > steps and astray.is_empty() and small.is_empty() and tagged > 0 and carded > 0,
		"seed %d: on %s the HUD draws its upright layout: the score bar above the court and the ticker below it, every word at least %.0f px (the smallest %.0f px%s), inside the safe area (a notch %.0f px, a home bar %.0f px) and off the court's band (%d words drawn%s), the name tags and bubbles over the court as large (%d drawn), the result card's words too (%d drawn, over the court)"
		% [seed, screen, PadelHud.UP_TEXT, least, "" if small.is_empty() else "; smaller: %s" % small, INSETS.y, INSETS.w,
			words, "" if astray.is_empty() else "; astray: %s" % astray, tagged, carded])
	_check(tags > steps and cut == 0 and long_tags.is_empty(),
		"seed %d: on %s every name tag (\"%s\") stays on the screen with its chips, also where its player stands at a back wall (%d of %d tags cut%s), and has the player's name alone, as the bar names the owner%s"
		% [seed, screen, String(g.sim.players[0].agent.name), cut, tags, ", up to %.0f px" % cut_most if cut > 0 else "",
			"" if long_tags.is_empty() else " (%s)" % long_tags])
	for c in chars:
		c.set_process(true)
	m._close_padel()
	_desktop_layout()
	await get_tree().process_frame


## An unfolded foldable held upright: as wide as a small tablet but low, so the room over the court is less than the
## width's scale would fill. Some steps of a ghost match, whose badge is over the bar: every word large enough, inside the
## safe area and off the court, the whole badge too, and no other word under it.
func _folded_out(m: Node, size: Vector2i, top: float) -> void:
	var k := _phone_layout(size, Vector4(0.0, top, 0.0, 0.0))
	var g := await _open(m, 3)
	var screen := "an unfolded foldable held upright (%dx%d, %.0f px at its top not safe)" % [size.x, size.y, top]
	_check(g != null, "the game opens on %s" % screen)
	if g == null:
		_desktop_layout()
		return
	var hud := g.hud
	hud.record = true
	g.ghost = true   # its badge, the longest with a live guest's
	var band := _band(g)
	var safe := Rect2(0.0, top * k, hud.size.x, hud.size.y - top * k)
	var court := Rect2(0.0, band.position.y / band_k(g), hud.size.x, band.size.y / band_k(g))
	var badges := 0
	var bad := {}        # what is wrong -> where (units)
	while g.sim.state == "intro":   # it covers a phone's screen, the bar too
		g._process(STEP)
	for i in 30:
		g._process(STEP)
		await get_tree().process_frame
		var pill := Rect2()
		for e: Array in hud.drawn_up:
			if String(e[0]) == g.badge_text():
				badges += 1
				pill = (e[1] as Rect2).grow_individual(14.0 * k, 6.0 * k, 14.0 * k, 6.0 * k)   # around its words
				if not safe.encloses(pill):
					bad["the badge off the screen"] = pill
		for e: Array in hud.drawn_up:
			if String(e[3]) in ["court", "tag"]:
				continue
			var r: Rect2 = e[1]
			if float(e[2]) / k < PadelHud.UP_TEXT - 0.01:
				bad["small: %s" % e[0]] = float(e[2]) / k
			if not safe.encloses(r) or r.intersects(court):
				bad["astray: %s" % e[0]] = r
			if String(e[0]) != g.badge_text() and r.intersects(pill):
				bad["under the badge: %s" % e[0]] = r
	_check(hud.upright() and badges > 0 and bad.is_empty(),
		"on %s the badge of a ghost match is whole over the bar, and every word of the HUD at least %.0f px, inside the safe area and off the court (%d badges%s)"
		% [screen, PadelHud.UP_TEXT, badges, "" if bad.is_empty() else "; %s" % bad])
	m._close_padel()
	_desktop_layout()
	await get_tree().process_frame


## The upright ticker's rows, each drawn as its own sentence (PadelHud._draw_ticker_up): a right-to-left name whose
## words go over a row's end is isolated in both rows, and each row reads left to right, as the line does.
func _name_over_rows(hud: PadelHud, on: String) -> void:
	var line := WorldWords.sentence("Point to %s, what a rally!" % WorldWords.name_in("דנה כהן לוי מזרחי"))
	var names := 0   # isolates in the rows: more than the line's one a width, where the name goes over a row's end
	var bad := PackedStringArray()
	var widths := [90.0, 120.0, 150.0, 180.0]
	for w: float in widths:
		for r in hud._rows(line, 15, 700, w, 9):
			var t := WorldWords.sentence(r)
			names += t.count(WorldWords.FSI)
			if t.count(WorldWords.FSI) != t.count(WorldWords.PDI) or WorldWords.is_rtl(t):
				bad.append("%s at %.0f" % [r, w])
	_check(bad.is_empty() and names > widths.size(),
		"%s a right-to-left name in the ticker stays isolated where its words go over a row's end (%d rows with a part of it), and each row reads left to right %s"
		% [on, names, bad])


## How far inside a part `r` of the view's picture a point shows (px to its nearest edge; less than 0 outside it, -9999
## behind the camera).
static func _inside(v: PadelView, p: Vector3, r: Rect2) -> float:
	if v.cam.is_position_behind(p):
		return -9999.0
	var s := v.cam.unproject_position(p)
	return minf(minf(s.x - r.position.x, r.end.x - s.x), minf(s.y - r.position.y, r.end.y - s.y))


## The view's picture's px a HUD unit (the picture as many px as the window: PadelView._resize).
static func band_k(g: PadelGame) -> float:
	return float(g.view.vp.size.y) / maxf(1.0, g.hud.size.y)


## The part of the view's picture (px) the HUD leaves the 3D view: the whole width, from below its score bar to above
## its ticker (its canvas fit to the window, centred: PadelHud._draw; on an upright phone its own layout keeps to the
## room above and below that band).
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
