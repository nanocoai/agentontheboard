extends Node
## Checks the padel club's match view (PadelClub, CameraRig.view_room, CameraFit), with the club's HUD as in the app:
## the camera comes as close as the part of the screen the HUD leaves (HudRoom) shows the whole match court, centred
## there or slid from the middle by an eighth of the screen at most where a part of the HUD holds it off, and never
## further than the layout's room camera (41 m). On a phone held sideways the court fills the room
## between the HUD's parts (before, the room view kept 41 m there, and it looked almost like the overview); an upright
## phone looks along the court and shows all of it (before, it was cut at the sides); a desktop screen keeps 41 m with
## the court under the HUD's top row; a tall desktop window comes close too. A turn of the phone in the match view
## frames the court again, and going back gives the overview its distance. The HUD's "Esc or tap outside to go back"
## pill stands above the court on a landscape screen, not on it: at the top on a phone held sideways (before, it stood
## in the middle of the short screen, on the net). A phone frames the court's play area (PadelClub.match_points: its
## floor, its players and its score board; not the tops of its glass walls), closer than the whole room, for the
## sport worlds' small robots: upright as close as the court's width lets it come, sideways as close as the score
## board under the HUD's pill lets it. test_padel_match_hud checks the HUD's other parts. CameraFit on its own: points
## fill the window and are centred in it, a far limit holds, and a box's corners.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_padel_match_view.tscn      (TEST_VERBOSE=1 prints every check)

const PADEL_DEMO := "res://demo/padel_feed.json"
const LAYOUT_DIST := 41.0   ## the padel club's room_court_1 camera (packs/padel/club/layout.json)
const EPS := 0.01           ## screen units: how far a point may stand past the window's edge (the fit's last step)
const TOL := 0.02           ## and in the club, where the court is as close as 41 m allows (a desktop screen)

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"


func _ready() -> void:
	_fit_alone()
	await _club()
	print("test_padel_match_view: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)


## Waits until `cond` holds, up to `seconds`.
func _until(cond: Callable, seconds := 60.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


# --- CameraFit on its own -----------------------------------------------------------------------------------------

func _fit_alone() -> void:
	var box := CameraFit.corners([[-1, 0, -2], [1, 1.5, 2]])
	_check(box.size() == 8 and AABB(box[0], Vector3.ZERO).expand(box[7]).size == Vector3(2, 1.5, 4),
		"a box's 8 corners from its bounds")
	_check(CameraFit.corners(null).is_empty() and CameraFit.corners([[0, 0, 0]]).is_empty()
		and CameraFit.corners([[0, 0], [1, 1]]).is_empty(), "no corners from anything else")
	var dir := Vector3(0.2, 0.6, 0.77).normalized()
	for aspect: float in [16.0 / 9.0, 0.46, 2.2, 1.0]:
		for fov: float in [22.0, 34.0, 42.0]:
			var at := CameraFit.frame(box, dir, fov, aspect, Vector3(3, 0, 1), 500.0)
			var s := CameraFit.span(box, at["target"], float(at["dist"]), dir, fov, aspect)
			var win := CameraFit.WIN
			var inside := float(s["x0"]) >= win.position.x - EPS and float(s["x1"]) <= win.end.x + EPS \
				and float(s["y0"]) >= win.position.y - EPS and float(s["y1"]) <= win.end.y + EPS
			var fills := absf(float(s["ex"]) - win.size.x * 0.5) < EPS or absf(float(s["ey"]) - win.size.y * 0.5) < EPS
			var centred := absf(float(s["cx"]) - win.get_center().x) < EPS and absf(float(s["cy"]) - win.get_center().y) < EPS
			_check(inside and fills and centred, "aspect %.2f, lens %d°: the box fills the window, centred (%s)"
				% [aspect, fov, _fmt(s)])
	var near := CameraFit.frame(box, dir, 34.0, 0.46, Vector3.ZERO, 3.0)
	_check(is_equal_approx(float(near["dist"]), 3.0),
		"a far limit holds: the box shows only from further, so it stays at the limit")
	var none := CameraFit.frame(PackedVector3Array(), dir, 34.0, 1.0, Vector3(1, 2, 3), 9.0)
	_check(none["target"] == Vector3(1, 2, 3) and float(none["dist"]) == 9.0,
		"no points: the target and the limit as they are")


static func _fmt(s: Dictionary) -> String:
	return "x %+.2f..%+.2f, y %+.2f..%+.2f" % [float(s["x0"]), float(s["x1"]), float(s["y0"]), float(s["y1"])]


# --- the padel club's match view ------------------------------------------------------------------------------------

func _club() -> void:
	_check(Feed.load_file(PADEL_DEMO) == OK, "the padel demo feed loads")
	var w := WorldTheme.instantiate(Feed.office())
	_check(w is PadelWorld, "the padel club's world")
	if not (w is PadelWorld):
		if w != null:
			w.free()
		return
	var world := w as PadelWorld
	var vp := SubViewport.new()
	vp.size = Vector2i(1600, 900)
	add_child(vp)
	var ready := [false]
	world.crowd_ready.connect(func() -> void: ready[0] = true)
	vp.add_child(world)
	_check(await _until(func() -> bool: return ready[0], 90.0), "the club loads with its people")
	if not ready[0]:
		vp.queue_free()
		return
	var hud := WorldTheme.hud(Feed.office()) as WorldHud
	hud.office = world
	vp.add_child(hud)
	var rig := world.camera_rig
	rig._intro = 0.0    # no fly-in
	rig._hold = true    # no sway: the framing as it stands
	var court := CameraFit.corners(world.club.match_room.get("bounds"))
	_check(court.size() == 8, "the match court's room has bounds: its 8 corners")
	var score_top := Vector3.INF   # the top of the match court's score board, in the middle
	for sign: Dictionary in world.layout.get("signs", []):
		if String(sign.get("id", "")) == String(world.club.match_room.get("screen", "")):
			var at: Array = sign.get("position", [0, 0, 0])
			score_top = Vector3(float(at[0]), float(at[1]) + float((sign.get("size", [0, 0]) as Array)[1]) * 0.5, float(at[2]))
	_check(score_top != Vector3.INF, "the match court's score board: its top")
	# [what, size in the HUD's 2D units (points on the phone layout; a desktop window's points scaled to 1600 x 900, so
	# a 2560 x 1080 screen is 2133 x 900 and an 800 x 1000 window 1600 x 2000), phone layout, landscape]
	var screens := [
		["a phone held sideways", Vector2i(844, 390), true, true],
		["a phone held upright", Vector2i(390, 844), true, false],
		["a desktop screen", Vector2i(1600, 900), false, true],
		["a wide desktop screen", Vector2i(2133, 900), false, true],
		["a tall desktop window", Vector2i(1600, 2000), false, false],
	]
	var got := {}
	for sc: Array in screens:
		var what := String(sc[0])
		# what the view keeps on the screen: the court's room; on a phone its play area (PadelClub.match_points)
		var shown := PadelClub.match_points(world.club.match_room.get("bounds"), bool(sc[2]), world.club.board_top())
		await _screen(vp, rig, sc[1], bool(sc[2]), bool(sc[3]))
		var over := _distance(rig)
		var whole := 0.0   # on a phone: the whole room framed, to compare
		if bool(sc[2]):
			rig.view_room("room_court_1", court)
			await _settle(rig)
			whole = _distance(rig)
			rig.view_room("")
			rig._place(0.0)
		world.club._view_match(true)
		await _settle(rig)
		_check(rig.room_view == "room_court_1", "%s: the match view" % what)
		var d := _distance(rig)
		var s := _on_screen(rig, shown, sc[1])
		got[what] = [d, s, over, whole]
		var win: Rect2 = rig._room_at.get("win", CameraFit.WIN)   # the room the HUD leaves (HudRoom)
		_check(d <= LAYOUT_DIST + 0.01, "%s: never further than the layout's room camera (%.1f m)" % [what, d])
		# the whole court shows in that room, as close as it can: its outline meets the room's edge or a part of the
		# HUD (with the camera's gap), centred or slid from the middle by an eighth of the screen at most (where a part
		# holds it off); at 41 m, where it is a little taller, it keeps to the room's top, under the HUD's top row
		var capped := d >= LAYOUT_DIST - 0.01
		_check(float(s["x0"]) >= win.position.x - TOL and float(s["x1"]) <= win.end.x + TOL
			and float(s["y0"]) >= (-1.0 if capped else win.position.y - TOL) and float(s["y1"]) <= win.end.y + TOL,
			"%s: the whole court on the screen, in the room the HUD leaves (%s, room %s)" % [what, _fmt(s), win])
		var slack := _slack(rig, shown, Vector2(sc[1]))
		var off := Vector2(float(s["cx"]), float(s["cy"])) - win.get_center()
		_check((absf(off.x) < TOL and (absf(float(s["y1"]) - win.end.y) < TOL if capped else absf(off.y) < TOL))
			or (slack < 3.0 and absf(off.x) <= CameraFit.SLIDE + TOL and absf(off.y) <= CameraFit.SLIDE + TOL),
			"%s: the court in the middle of it, or slid from it by %+.2f, %+.2f to keep off a part (%s)" % [what, off.x,
				off.y, _fmt(s)])
		_check(capped or slack < 3.0, "%s: the court as close as that room lets it: %.1f points from its edge or a part of the HUD (%s, %.1f m)"
			% [what, slack, _fmt(s), d])
		if bool(sc[3]):
			# the HUD's pill for the room view stands above the court's score board, and on a phone held sideways above
			# the whole court (before, it stood in the middle of the screen); a desktop keeps 41 m, where the far glass's
			# top edge meets the pill's lower edge, as before
			var pill: Rect2 = hud._fol.get_global_rect()
			var board_top := rig.camera.unproject_position(score_top).y
			_check(hud._fol.visible and hud._fol.text.contains("Centre court") and pill.end.y <= board_top,
				"%s: the room view's pill above the score board (pill %s, the board from y %.0f)" % [what, pill, board_top])
			if bool(sc[2]):
				var court_top := (1.0 - float(s["y1"])) * 0.5 * float((sc[1] as Vector2i).y)
				_check(pill.end.y <= court_top, "%s: and above the whole court (pill %s, the court from y %.0f)"
					% [what, pill, court_top])
		world.club._view_match(false)
		rig._place(0.0)
		_check(rig.room_view.is_empty() and absf(_distance(rig) - over) < 0.01,
			"%s: back to the overview, at its distance (%.1f m)" % [what, _distance(rig)])
	# a phone: the court's play area and its score board, closer than the whole room (the sport worlds' robots are small)
	_check(PadelClub.match_points(world.club.match_room.get("bounds"), false) == court and score_top == world.club.board_top()
		and PadelClub.match_points(world.club.match_room.get("bounds"), true, score_top).size() == 9,
		"a computer frames the court's whole room; a phone its floor, its players and the top of its score board")
	for what: String in ["a phone held sideways", "a phone held upright"]:
		var g: Array = got[what]
		var k := float(g[0]) / maxf(float(g[3]), 0.01)
		_check(k < 0.96, "%s: the court's play area, closer than its whole room (%.1f m, the room %.1f m: %.0f %% closer)"
			% [what, float(g[0]), float(g[3]), (1.0 - k) * 100.0])
	# a phone held sideways: close, where the room view stood at 41 m before
	var side: Array = got["a phone held sideways"]
	_check(float(side[0]) < 0.9 * LAYOUT_DIST,
		"a phone held sideways: the match view comes in closer (%.1f m, was %.0f m)" % [float(side[0]), LAYOUT_DIST])
	_check(float(side[0]) < 0.9 * float(side[2]),
		"a phone held sideways: closer than the overview (%.1f m, overview %.1f m)" % [float(side[0]), float(side[2])])
	# upright: the whole court, along it (before, at 41 m it was wider than the screen)
	var up: Array = got["a phone held upright"]
	_check(float(up[0]) < LAYOUT_DIST - 1.0 and float((up[1] as Dictionary)["x0"]) >= -1.0
		and float((up[1] as Dictionary)["x1"]) <= 1.0, "a phone held upright: the whole court, closer than 41 m (%.1f m, %s)"
		% [float(up[0]), _fmt(up[1])])
	var tall: Array = got["a tall desktop window"]
	_check(float(tall[0]) < 0.8 * LAYOUT_DIST, "a tall desktop window: close (%.1f m, %s)"
		% [float(tall[0]), _fmt(tall[1])])
	# a turn of the phone in the match view frames the court again
	await _screen(vp, rig, Vector2i(390, 844), true, false)
	world.club._view_match(true)
	await _settle(rig)
	await _screen(vp, rig, Vector2i(844, 390), true, true)
	await _settle(rig)
	_check(rig.room_view == "room_court_1" and absf(_distance(rig) - float(side[0])) < 0.05,
		"the phone turned sideways in the match view: the court framed again (%.1f m)" % _distance(rig))
	await _screen(vp, rig, Vector2i(390, 844), true, false)
	await _settle(rig)
	_check(absf(_distance(rig) - float(up[0])) < 0.05, "and upright again (%.1f m)" % _distance(rig))
	world.club._view_match(false)
	Layout.force(false)
	hud.queue_free()
	vp.queue_free()
	await get_tree().process_frame


## The screen's size and layout; the camera frames for it (its _process sees the new size).
func _screen(vp: SubViewport, rig: CameraRig, size: Vector2i, phone: bool, landscape: bool) -> void:
	vp.size = size
	Layout.force(phone, landscape)
	await get_tree().process_frame
	await get_tree().process_frame
	rig._place(0.0)


## A few frames for the HUD to place its parts and the camera to frame for them (no easing: dt 0).
func _settle(rig: CameraRig) -> void:
	for i in 4:
		await get_tree().process_frame
		rig._place(0.0)


## How far the court's outline on the screen (points) stands from the nearest thing that keeps it from coming closer:
## a part of the HUD with the camera's gap around it (CameraRig.ROOM_GAP), or the edge of the room it was framed in.
static func _slack(rig: CameraRig, court: PackedVector3Array, size: Vector2) -> float:
	var pts := PackedVector2Array()
	for p in court:
		pts.append(rig.camera.unproject_position(p))
	var hull := Geometry2D.convex_hull(pts)
	var least := INF
	for r: Rect2 in rig.hud_parts:
		var box := r.grow(CameraRig.ROOM_GAP)
		var poly := PackedVector2Array([box.position, Vector2(box.end.x, box.position.y), box.end,
			Vector2(box.position.x, box.end.y)])
		if not Geometry2D.intersect_polygons(hull, poly).is_empty():
			return 0.0
		for pair: Array in [[hull, poly], [poly, hull]]:
			var a: PackedVector2Array = pair[0]
			var b: PackedVector2Array = pair[1]
			for q in a:
				for i in b.size():
					least = minf(least, q.distance_to(Geometry2D.get_closest_point_to_segment(q, b[i], b[(i + 1) % b.size()])))
	var w: Rect2 = rig._room_at.get("win", CameraFit.WIN)   # screen units, +y up
	var win := Rect2((w.position.x + 1.0) * 0.5 * size.x, (1.0 - w.end.y) * 0.5 * size.y, w.size.x * 0.5 * size.x,
		w.size.y * 0.5 * size.y)
	for q in hull:
		least = minf(least, minf(minf(q.x - win.position.x, win.end.x - q.x), minf(q.y - win.position.y, win.end.y - q.y)))
	return least


## How far the camera stands from where it looks.
static func _distance(rig: CameraRig) -> float:
	return rig.camera.global_position.distance_to(rig._cam_t)


## Where the points fall on the screen as the camera draws them (-1 to 1, +y up).
static func _on_screen(rig: CameraRig, pts: PackedVector3Array, size: Vector2i) -> Dictionary:
	var x0 := INF
	var x1 := -INF
	var y0 := INF
	var y1 := -INF
	for p in pts:
		var px := rig.camera.unproject_position(p)
		var x := px.x / float(size.x) * 2.0 - 1.0
		var y := 1.0 - px.y / float(size.y) * 2.0
		x0 = minf(x0, x)
		x1 = maxf(x1, x)
		y0 = minf(y0, y)
		y1 = maxf(y1, y)
	return {"x0": x0, "x1": x1, "y0": y0, "y1": y1, "cx": (x0 + x1) * 0.5, "cy": (y0 + y1) * 0.5,
		"ex": (x1 - x0) * 0.5, "ey": (y1 - y0) * 0.5}
