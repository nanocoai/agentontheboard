extends Node
## Checks the HUD around the padel club's match view (HudRoom, CameraRig.frames_room, CameraFit with the HUD's parts)
## on phones, iPads and desktop screens (sizes in the HUD's 2D units: points on the phone layout; a desktop window's
## points scaled to 1600 x 900, so a 1440 x 900 laptop screen is 1600 x 1000):
## - the whole match court shows (on a phone its play area: PadelClub.match_points, its floor, its players and its score
##   board; the tops of its glass walls may go under the HUD) and no part of the HUD stands over it: the mark and the
##   club's cards, the menu, the room's pill, the connection pill ("Reconnecting…"), the new-version banner, the ticker
##   with as many long lines as it shows (and with none, the desktop's help line in its place), and Shop, Clap and the
##   view button. Before, the room's pill stood on the score board while the hello button showed, the ticker's lines
##   ran over the court's near corner on a phone held sideways and over its near glass on a desktop, and the room's
##   pill over the court on a small upright phone;
## - the court comes as close as the room the HUD leaves allows (sliding a little from the middle where that lets it
##   come closer), never further than the room camera (41 m);
## - the connection pill and the banner come and go and the camera stays: their place is kept (on a phone held
##   sideways they stand at the top in the room's pill's place, and the room's pill waits). Before, the court went to
##   41 m and back each time "Reconnecting…" showed. The HUD's top band, which the court keeps off, reaches the bottom
##   of each while it shows (before, it stopped a line short of the banner on two lines on an upright phone);
## - a ticker line from the Game Master or from someone with a long name keeps to the ticker's width and the camera
##   stays. Before, such a line on an iPad held sideways moved the court out, and back 10 s later;
## - phones held sideways from 568 to 932 points wide and 320 to 430 tall, with and without a notch: the whole court,
##   no part of the HUD over it, at least 80% of its size before the HUD made room for it. Before, on the smallest
##   ones the court was half that size and its near end was cut off;
## - the hello button and the challenge court's sign wait while the court is framed and come back with the overview
##   (the sign stood over the match court's near glass on an upright screen);
## - with the whole club on the screen padel's marks do not lie on each other ("Bob challenged you" lay on the champion's
##   tag on a desktop, so that only "Padel c" could be read);
## - the invite card (a challenge for you) waits while the world's start shows (its name and line, the first seconds)
##   and comes once the start is gone. It comes with the people, after the start has its place, and stood over the
##   club's name on a phone held sideways;
## - on a phone held sideways the room's pill stands at the top and the ticker shows one line in the match view (two
##   again with the overview, lines coming and going as ever), so the court comes closer: under 32 m (34.1 m with
##   two lines); an iPad, an upright phone and a desktop keep their lines;
## - an upright screen looks along the court, from behind the home side: the whole court (before, a sixth of it was
##   cut at each side on a phone), its score board on the far glass facing the screen;
## - around the match view on phones with a safe area (a notched phone held sideways and upright, an Android phone's
##   camera cutout, an upright iPad's status bar and home bar), with the connection pill, the banner and a full ticker
##   showing: no part of the HUD over the notch, the cutout or the home bar. Before, on an upright notched phone the
##   connection pill and the banner stood under the notch, at their places in the office (which the office and the
##   overview keep);
## - the office keeps the web office's places (parity MD-06): on a phone and an iPad held sideways the follow pill
##   stands above the bottom bar, the hello button above it, and the ticker keeps its two lines. In a club (the soccer
##   club, a follow in the padel club) both stand under the top edge there, the hello button first: above the bar they
##   would lie on the people (Hud.pills_on_top); its ticker keeps two lines too.
## CameraFit with parts on its own: the points slide rather than give up a band of the screen; a smaller window (the
## last resort) gives up a part's side, and points that cannot fit keep to its top.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_padel_match_hud.tscn      (TEST_VERBOSE=1 prints every check)

const PADEL_DEMO := "res://demo/padel_feed.json"
const OFFICE_DEMO := "res://demo/feed.json"
const SOCCER_DEMO := "res://demo/soccer.json"
const LAYOUT_DIST := 41.0   ## the padel club's room_court_1 camera (packs/padel/club/layout.json)
const LONG := "played a long match on court 2 against the club's best pair and won it in three close sets"
const BANNER := "✨  New version of the office · close and open the app to update"
const LONG_NAME := "Atlas, Dana's agent"   ## someone the feed does not know shows as their id: a long name
const NOTCH := Vector4(47, 0, 47, 21)      ## a phone's safe area held sideways (points: the notch's side, the home bar)
## The window the match view framed the court in on a phone held sideways before the HUD made room for it (screen
## units: the screen under the top row), for the court's size then.
const SIDEWAYS_BEFORE := Rect2(-0.94, -0.92, 1.88, 1.68)

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"


func _ready() -> void:
	_fit_alone()
	await _padel()
	await _web_places(OFFICE_DEMO, "the office")
	await _web_places(SOCCER_DEMO, "the soccer club", true)
	Layout.force(false)
	print("test_padel_match_hud: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


func _until(cond: Callable, seconds := 60.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


# --- CameraFit with a HUD's parts ---------------------------------------------------------------------------------

func _fit_alone() -> void:
	var box := CameraFit.corners([[-1, 0, -2], [1, 1.5, 2]])
	var dir := Vector3(0.2, 0.6, 0.77).normalized()
	var aspect := 16.0 / 9.0
	var free := CameraFit.frame(box, dir, 34.0, aspect, Vector3.ZERO, 500.0)
	var free_hull := CameraFit.outline(box, free["target"], float(free["dist"]), dir, 34.0, aspect)
	# a part over the bottom left of the box and one over its top
	var bottom := Rect2(-1.0, -1.0, 0.8, 0.3)
	var top := Rect2(-0.2, 0.7, 0.4, 0.3)
	_check(CameraFit.overlaps(free_hull, bottom) and CameraFit.overlaps(free_hull, top),
		"CameraFit: without parts the box runs under both")
	var at := CameraFit.frame(box, dir, 34.0, aspect, Vector3.ZERO, 500.0, CameraFit.WIN, [bottom, top], 0.02)
	var hull := CameraFit.outline(box, at["target"], float(at["dist"]), dir, 34.0, aspect)
	_check(not CameraFit.overlaps(hull, _gapped(bottom, 0.0195, aspect))
		and not CameraFit.overlaps(hull, _gapped(top, 0.0195, aspect)), "CameraFit: with them it keeps clear of both, by the gap")
	var s := CameraFit.span(box, at["target"], float(at["dist"]), dir, 34.0, aspect)
	var off := Vector2(float(s["cx"]), float(s["cy"])) - CameraFit.WIN.get_center()
	_check(at["win"] == CameraFit.WIN and CameraFit.WIN.grow(0.001).encloses(_bounds(hull))
		and absf(off.x) <= CameraFit.SLIDE + 0.01 and absf(off.y) <= CameraFit.SLIDE + 0.01,
		"CameraFit: it stays in the window, its middle %.2f, %.2f from the window's (it slides, at most %.2f)"
		% [off.x, off.y, CameraFit.SLIDE])
	var band := CameraFit._cut(box, dir, 34.0, aspect, Vector3.ZERO, 500.0, CameraFit.WIN, [bottom, top], 0.02)
	_check(float(at["dist"]) < float(band["dist"]) - 0.01 and float(at["dist"]) > float(free["dist"]),
		"CameraFit: closer than a smaller window gets it (%.2f, %.2f in the smaller window), further than without parts"
		% [float(at["dist"]), float(band["dist"])])
	# the smaller window (the last resort): it gives up the screen under the top part and above the bottom one
	var w: Rect2 = band["win"]
	_check(is_equal_approx(w.position.y, bottom.end.y + 0.02) and is_equal_approx(w.end.y, top.position.y - 0.02)
		and is_equal_approx(w.position.x, CameraFit.WIN.position.x) and is_equal_approx(w.end.x, CameraFit.WIN.end.x),
		"CameraFit, a smaller window: it gave up the screen under the top part and above the bottom one, not its sides (%s)"
		% w)
	var sb := CameraFit.span(box, band["target"], float(band["dist"]), dir, 34.0, aspect)
	_check(absf(float(sb["cx"]) - w.get_center().x) < 0.01 and absf(float(sb["cy"]) - w.get_center().y) < 0.01,
		"CameraFit, a smaller window: the box centred in the rest")
	# a part taller than wide over the box's right side
	var side := Rect2(0.3, -0.6, 0.15, 1.2)
	_check(CameraFit.overlaps(free_hull, side), "CameraFit: without parts the box runs under a part at its side")
	var at2 := CameraFit.frame(box, dir, 34.0, aspect, Vector3.ZERO, 500.0, CameraFit.WIN, [side], 0.02)
	var hull2 := CameraFit.outline(box, at2["target"], float(at2["dist"]), dir, 34.0, aspect)
	_check(not CameraFit.overlaps(hull2, side) and at2["win"] == CameraFit.WIN
		and CameraFit.WIN.grow(0.001).encloses(_bounds(hull2)), "CameraFit: with it the box keeps clear of it, in the window")
	var w2: Rect2 = CameraFit._cut(box, dir, 34.0, aspect, Vector3.ZERO, 500.0, CameraFit.WIN, [side], 0.02)["win"]
	_check(is_equal_approx(w2.end.x, side.position.x - 0.02 / aspect) and is_equal_approx(w2.position.y, CameraFit.WIN.position.y),
		"CameraFit, a smaller window: it gives up the screen's right from that part (%s)" % w2)
	# a card at the top left over the box's upper left edge (the box fills the window's height, with room beside it):
	# it slides aside and stays as close, where a smaller window gives up the whole top
	var corner := Rect2(-1.0, 0.3, 0.85, 0.7)
	var at4 := CameraFit.frame(box, dir, 34.0, aspect, Vector3.ZERO, 500.0, CameraFit.WIN, [corner], 0.02)
	var cut4 := CameraFit._cut(box, dir, 34.0, aspect, Vector3.ZERO, 500.0, CameraFit.WIN, [corner], 0.02)
	_check(CameraFit.overlaps(free_hull, corner) and not CameraFit.overlaps(CameraFit.outline(box, at4["target"],
		float(at4["dist"]), dir, 34.0, aspect), corner) and float(at4["dist"]) < 1.01 * float(free["dist"])
		and float(at4["dist"]) < 0.8 * float(cut4["dist"]),
		"CameraFit: a card over the box's upper left edge: it slides aside, %.2f (%.2f without the card), where a smaller window gets %.2f"
		% [float(at4["dist"]), float(free["dist"]), float(cut4["dist"])])
	# a part away from the box takes nothing
	var away := Rect2(-1.0, 0.9, 0.05, 0.05)
	var at3 := CameraFit.frame(box, dir, 34.0, aspect, Vector3.ZERO, 500.0, CameraFit.WIN, [away], 0.02)
	_check(not CameraFit.overlaps(free_hull, away) and at3["win"] == CameraFit.WIN
		and is_equal_approx(float(at3["dist"]), float(free["dist"])), "CameraFit: a part away from the box takes nothing")
	# at a far limit the box has no place clear of both: a smaller window, and the box keeps to its top
	var cap := float(at["dist"]) * 0.8
	var near := CameraFit.frame(box, dir, 34.0, aspect, Vector3.ZERO, cap, CameraFit.WIN, [bottom, top], 0.02)
	var sn := CameraFit.span(box, near["target"], float(near["dist"]), dir, 34.0, aspect)
	_check(is_equal_approx(float(near["dist"]), cap) and absf(float(sn["y1"]) - (top.position.y - 0.02)) < 0.01
		and not CameraFit.overlaps(CameraFit.outline(box, near["target"], cap, dir, 34.0, aspect), top),
		"CameraFit: at its far limit a box that cannot fit keeps to the top, under the top part (y1 %+.3f)" % float(sn["y1"]))


# --- the padel club's match view --------------------------------------------------------------------------------------

## A world on a feed in its own viewport, with its HUD and a connection pill as main.gd makes it (its own layer, at the
## top in the middle): [world, hud, viewport, connection pill], or [] when the world does not load.
func _world(feed: String, what: String) -> Array:
	_check(Feed.load_file(feed) == OK, "%s: the demo feed loads" % what)
	var world := WorldTheme.instantiate(Feed.office())
	var vp := SubViewport.new()
	vp.size = Vector2i(1600, 900)
	add_child(vp)
	var ready := [not (world is SportWorld)]
	if world is SportWorld:
		(world as SportWorld).crowd_ready.connect(func() -> void: ready[0] = true)
	vp.add_child(world)
	_check(await _until(func() -> bool: return ready[0], 90.0), "%s: loads with its people" % what)
	if not ready[0]:
		vp.queue_free()
		return []
	var layer := CanvasLayer.new()
	layer.layer = 10
	vp.add_child(layer)
	var status := Label.new()   # main.gd's _status_pill()
	status.visible = false
	status.add_theme_font_size_override("font_size", 16)
	var sb := StyleBoxFlat.new()
	sb.set_corner_radius_all(14)
	sb.content_margin_left = 14
	sb.content_margin_right = 14
	sb.content_margin_top = 6
	sb.content_margin_bottom = 6
	status.add_theme_stylebox_override("normal", sb)
	status.text = "Reconnecting…"
	status.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP, Control.PRESET_MODE_MINSIZE, 16)
	status.grow_horizontal = Control.GROW_DIRECTION_BOTH
	layer.add_child(status)
	var hud := WorldTheme.hud(Feed.office())
	hud.office = world
	hud.status_pill = status
	vp.add_child(hud)
	if PadelOffice.plays_in(world):   # the court's sign, the invite card (main.gd)
		var po := PadelOffice.new()
		po.name = "PadelOffice"
		po.setup(world, hud)
		hud.root.add_child(po)
		hud.root.move_child(po, 0)
		world.on_screen.connect(po.refresh)
		world.people_ready.connect(po.refresh)
	var rig := world.camera_rig
	rig._intro = 0.0    # no fly-in
	rig._hold = true    # no sway
	await _frames(3)
	return [world, hud, vp, status]


## The screen's size and layout; the camera and the HUD settle for it.
func _screen(vp: SubViewport, rig: CameraRig, size: Vector2i, phone: bool, landscape: bool) -> void:
	vp.size = size
	Layout.force(phone, landscape)
	await _settle(rig)


## A few frames for the HUD to place its parts and the camera to frame for them (no easing: dt 0).
func _settle(rig: CameraRig) -> void:
	for i in 4:
		await get_tree().process_frame
		rig._place(0.0)


func _padel() -> void:
	var got := await _world(PADEL_DEMO, "the padel club")
	if got.is_empty():
		return
	var world := got[0] as PadelWorld
	var hud := got[1] as Hud
	var vp := got[2] as SubViewport
	var status := got[3] as Label
	var rig := world.camera_rig
	var court := CameraFit.corners(world.club.match_room.get("bounds"))
	_check(court.size() == 8, "the match court's room has bounds: its 8 corners")
	var board := _board(world)
	_check(not board.is_empty(), "the match court's score board: where it hangs")
	var friend := _friend()
	var po := hud.root.get_node_or_null("PadelOffice") as PadelOffice
	_check(po != null, "the padel club: the padel layer (the court's sign) as in the app")
	if po == null:
		vp.queue_free()
		return
	var sign: Button = po._sign
	var room_cam: Dictionary = {}
	for c: Dictionary in world.layout.get("cameras", []):
		if String(c.get("id", "")) == "room_court_1":
			room_cam = c
	# [what, size (the HUD's 2D units), phone layout, landscape, safe area]
	var screens := [
		["a phone held sideways", Vector2i(844, 390), true, true],
		["a small phone held sideways", Vector2i(667, 375), true, true],
		["a phone with a notch held sideways", Vector2i(812, 375), true, true, NOTCH],
		["a narrow phone held sideways", Vector2i(640, 360), true, true],
		["the smallest phone held sideways", Vector2i(568, 320), true, true],
		["a phone held upright", Vector2i(390, 844), true, false],
		["a long upright phone", Vector2i(360, 800), true, false],
		["a small upright phone", Vector2i(375, 667), true, false],
		["an iPad held sideways", Vector2i(1024, 768), true, true],
		["an upright iPad", Vector2i(768, 1024), true, false],
		["a desktop screen", Vector2i(1600, 900), false, true],
		["a wide desktop screen (2560 x 1080)", Vector2i(2133, 900), false, true],
		["a tall desktop window (800 x 1000)", Vector2i(1600, 2000), false, false],
		["a laptop screen (1440 x 900)", Vector2i(1600, 1000), false, true],
		["a square desktop screen (1280 x 1024)", Vector2i(1600, 1280), false, true],
	]
	var met := 0
	for sc: Array in screens:
		var what := String(sc[0])
		var size := sc[1] as Vector2i
		var phone := bool(sc[2])
		var land := bool(sc[3])
		# the court the view keeps on the screen: its room; on a phone its play area (PadelClub.match_points)
		var shown := PadelClub.match_points(world.club.match_room.get("bounds"), phone, world.club.board_top())
		Layout.insets = sc[4] if sc.size() > 4 else Vector4.ZERO
		await _screen(vp, rig, size, phone, land)
		hud._hello_for = friend
		hud._show_hello()
		await _settle(rig)
		_check(hud._hello_btn.visible and sign.visible, "%s: the hello button and the court's sign over the club" % what)
		if phone:   # the sign keeps off the HUD's parts at the bottom and the challenge's card (PadelOffice.off_parts)
			var sr := sign.get_global_rect()
			var keep: Array = HudRoom.parts(hud).filter(func(p: Rect2) -> bool: return p.position.y >= size.y * 0.5 and p.has_area())
			if po._invite.is_visible_in_tree():
				keep.append(po._invite.get_global_rect())
			var on := keep.filter(func(p: Rect2) -> bool: return p.grow(1.0).intersects(sr))
			_check(on.is_empty() and Rect2(Vector2.ZERO, Vector2(size)).encloses(sr),
				"%s: the court's sign lies on no part of the HUD at the bottom, nor on the challenge's card (%s on %s; the card %s)" % [
				what, sr, on, po._invite.get_global_rect() if po._invite.is_visible_in_tree() else "hidden"])
			# it runs in every frame: two kept arrays, filled again (HudRoom.parts_into: what parts gives), and none of the
			# HUD's read while the sign reaches no lower than the upper half
			var into := [Rect2()]
			HudRoom.parts_into(hud, into)
			var card := 1 if po._invite.is_visible_in_tree() else 0
			_check(into == HudRoom.parts(hud) and is_same(po._low_parts(size.y), po._low_parts(size.y)) and po._low_parts(0.0).size() == card,
				"%s: the sign's parts come in kept arrays, and none of the HUD's above the half (%d, %d)" % [what, into.size(), po._low_parts(0.0).size()])
		met += _marks_apart(po, what)
		world.club._view_match(true)
		await _settle(rig)
		for i in hud.ticker.max_lines:   # the ticker as full as it gets, with long lines
			hud.ticker.add_line("demo", friend, LONG, "+40 🪙", Color.WHITE)
		await _settle(rig)
		_check(rig.frames_room() and not hud._hello_btn.visible and not sign.visible,
			"%s: the match view; the hello button and the court's sign wait" % what)
		var short := phone and land and size.y <= HudRoom.SHORT   # a phone held sideways
		var lines := 2 if phone else Ticker.MAX
		_check(hud.ticker.max_lines == (1 if short else lines) and hud.ticker.get_child_count() == hud.ticker.max_lines,
			"%s: the ticker shows %d line(s) in the match view" % [what, hud.ticker.max_lines])
		var hull := _outline(rig, shown)
		_check(_inside(hull, Rect2(Vector2.ZERO, Vector2(size))), "%s: the whole court on the screen (%s)" % [what,
			_box(hull)])
		var d := rig.camera.global_position.distance_to(rig._cam_t)
		_clear_of_hud(what + ", the ticker full", hull, hud, status)
		var at_full: Dictionary = rig._room_at.duplicate()
		await _comes_and_goes(what, rig, hud, status, shown, at_full, phone and land)
		await _long_names(what, rig, hud, status, shown, at_full)
		for c in hud.ticker.get_children():   # the lines faded (10 s each): the desktop's help line comes back
			hud.ticker.remove_child(c)
			c.queue_free()
		await _settle(rig)
		_check(_moved(rig._room_at, at_full) < 0.001 and hud._help.visible == not phone,
			"%s: the ticker's lines gone, the court stays (%s)" % [what, "the help line back" if hud._help.visible
				else "no help line on the phone layout"])
		_clear_of_hud(what + ", the ticker's lines gone", _outline(rig, shown), hud, status)
		var slack := _slack(hull, rig, Vector2(size))
		_check(d <= LAYOUT_DIST + 0.01 and (slack < 3.0 or d >= LAYOUT_DIST - 0.01),
			"%s: as close as the room the HUD leaves allows (%.1f points from a part's gap or the window's edge), never further than 41 m (%.1f m)"
			% [what, slack, d])
		if short:
			_check(d < 32.0, "%s: one ticker line, so the court comes closer: under 32 m (%.1f m; 34.1 m with two)" % [what, d])
			await _one_line(rig, hud, friend, what)
		if phone and land:
			_check(hud._mid.anchor_top == 0.0 and hud._fol.get_global_rect().position.y <= 10.5 + Layout.insets.y,
				"%s: the room's pill at the top (%s)" % [what, hud._fol.get_global_rect()])
		elif phone:
			_check(hud._mid.anchor_top == 1.0, "%s: the room's pill where the web has it, above the bottom bar" % what)
		if size.x < size.y:
			_upright(what, rig, room_cam, board, size)
		world.club._view_match(false)
		await _settle(rig)
		_check(not rig.frames_room() and hud._hello_btn.visible and sign.visible,
			"%s: back to the overview, the hello button and the court's sign again" % what)
		_check(hud.ticker.max_lines == lines, "%s: the overview's ticker shows %d lines (%d)" % [what, lines, hud.ticker.max_lines])
		if short:   # lines come as ever: a new one joins the one that stayed
			hud.ticker.add_line("demo", friend, "came back to the club", "", Color.WHITE)
			_check(hud.ticker.get_child_count() == 2, "%s: with the overview, a new line joins the last one (%d lines)"
				% [what, hud.ticker.get_child_count()])
		for c in hud.ticker.get_children():
			hud.ticker.remove_child(c)
			c.queue_free()
		hud._hello_for = ""
		hud._show_hello()
	_check(met > 0, "the two marks would lie on each other on some of these screens (on %d of %d)" % [met, screens.size()])
	await _safe_area(world, hud, vp, status, friend)
	Layout.insets = Vector4.ZERO
	var play := PadelClub.match_points(world.club.match_room.get("bounds"), true, world.club.board_top())
	await _sweep(world, hud, vp, status, play)
	await _padel_follow(world, hud, vp)
	await _invite_waits(hud, po)
	Layout.force(false)
	vp.queue_free()
	await _frames(2)


## An upright screen looks along the court from behind the home side (the room camera's own heading), and the score
## board on the far glass faces the screen, on it.
func _upright(what: String, rig: CameraRig, room_cam: Dictionary, board: Dictionary, size: Vector2i) -> void:
	var want: Vector3 = _v3(room_cam.get("position", [0, 0, 0])) - _v3(room_cam.get("target", [0, 0, 0]))
	var have := rig.camera.global_position - rig._cam_t
	var turn := absf(rad_to_deg(Vector2(have.x, have.z).angle_to(Vector2(want.x, want.z))))
	_check(turn < 1.0, "%s: looks along the court, as the room camera (%.1f° off)" % [what, turn])
	var to_cam := rig.camera.global_position - (board["at"] as Vector3)
	var n := board["normal"] as Vector3
	var side := absf(rad_to_deg(Vector2(n.x, n.z).angle_to(Vector2(to_cam.x, to_cam.z))))
	var pts := PackedVector2Array()
	for c: Vector3 in board["corners"]:
		pts.append(rig.camera.unproject_position(c))
	var r := Rect2(pts[0], Vector2.ZERO)
	for p in pts:
		r = r.expand(p)
	_check(side < 2.0 and Rect2(Vector2.ZERO, Vector2(size)).encloses(r) and r.size.x >= 0.15 * size.x,
		"%s: the score board faces the screen, on it (%.1f° aside, %d points wide)" % [what, side, roundi(r.size.x)])


## The connection pill and the new-version banner come and go over the framed court: the camera stays, the whole court
## shows and no part of the HUD stands over it. On a phone held sideways each stands at the top in the room's pill's
## place while it shows, and the room's pill waits.
func _comes_and_goes(what: String, rig: CameraRig, hud: Hud, status: Label, court: PackedVector3Array, at: Dictionary,
		side: bool) -> void:
	hud._newv.text = BANNER
	for top: Control in [status, hud._newv]:
		var show := "the connection pill" if top == status else "the banner"
		top.visible = true
		await _settle(rig)
		var hull := _outline(rig, court)
		var over := _over(hull, hud, status)
		_check(_moved(rig._room_at, at) < 0.001 and over.is_empty()
			and _inside(hull, Rect2(Vector2.ZERO, rig.get_viewport().get_visible_rect().size)),
			"%s, %s shown: the court stays, whole, no part of the HUD over it%s" % [what, show, "" if over.is_empty()
				else ": " + ", ".join(over)])
		var band := HudRoom.top_band(hud).end.y
		var low := top.get_global_rect().end.y
		var lines := "two lines" if top == hud._newv and hud._newv.text.contains("\n") else "one line"
		_check(band >= low - 0.5, "%s, %s shown: the top band, which the court keeps off, holds it (%.1f; %s, %.1f)"
			% [what, show, band, lines, low])
		if side:
			var r := top.get_global_rect()
			_check(not hud._fol.visible and absf(r.position.y - (10.0 + Layout.insets.y)) < 0.5,
				"%s, %s shown: it stands at the top in the room's pill's place, which waits (%s)" % [what, show, r])
		top.visible = false
		await _settle(rig)
		_check(_moved(rig._room_at, at) < 0.001 and hud._fol.visible,
			"%s, %s gone: the court stays, the room's pill shows" % [what, show])


## Around the match view on phones with a safe area, the connection pill, the banner and a full ticker showing: no
## part of the HUD over the safe area's margins (a notch or a status bar, a camera cutout, the home bar).
func _safe_area(world: PadelWorld, hud: Hud, vp: SubViewport, status: Label, friend: String) -> void:
	var rig := world.camera_rig
	# [what, size (points), landscape, safe area]
	for sc: Array in [["a notched phone held sideways (844 x 390)", Vector2i(844, 390), true, NOTCH],
			["an Android phone held sideways, with a camera cutout", Vector2i(800, 360), true, Vector4(30, 0, 0, 0)],
			["a notched phone held upright", Vector2i(390, 844), false, Vector4(0, 47, 0, 34)],
			["an upright iPad", Vector2i(768, 1024), false, Vector4(0, 24, 0, 20)]]:
		var what := String(sc[0])
		var size := sc[1] as Vector2i
		var ins := sc[3] as Vector4
		Layout.insets = ins
		await _screen(vp, rig, size, true, bool(sc[2]))
		world.club._view_match(true)
		hud._newv.text = BANNER
		status.visible = true
		hud._newv.visible = true
		for i in hud.ticker.max_lines:
			hud.ticker.add_line("demo", friend, LONG, "+40 🪙", Color.WHITE)
		await _settle(rig)
		# the safe area's margins: the notch (or the status bar), the cutout, the home bar
		var margins: Array[Rect2] = [Rect2(0, 0, size.x, ins.y), Rect2(0, size.y - ins.w, size.x, ins.w),
			Rect2(0, 0, ins.x, size.y), Rect2(size.x - ins.z, 0, ins.z, size.y)]
		var out := PackedStringArray()
		var n := 0
		for p: Array in _parts(hud, status):
			var c := p[1] as Control
			if c == null or not c.is_visible_in_tree():
				continue
			n += 1
			var r := c.get_global_rect()
			for m: Rect2 in margins:
				if m.has_area() and r.intersects(m):
					out.append("%s %s" % [p[0], r])
					break
		_check(rig.frames_room() and n >= 8 and out.is_empty(),
			("%s, the match view with the connection pill, the banner and a full ticker: no part of the HUD (%d) over "
				+ "the notch, the cutout or the home bar (the safe area's margins: %s)%s") % [what, n, ins,
				"" if out.is_empty() else "; over them: " + ", ".join(out)])
		status.visible = false
		hud._newv.visible = false
		for c in hud.ticker.get_children():
			hud.ticker.remove_child(c)
			c.queue_free()
		world.club._view_match(false)
		await _settle(rig)


## A ticker line from the Game Master (its mark, its name in gold) and one from someone with a long name keep to the
## ticker's width: the camera stays and no part of the HUD stands over the court.
func _long_names(what: String, rig: CameraRig, hud: Hud, status: Label, court: PackedVector3Array, at: Dictionary) -> void:
	for who: String in [Words.GAME_MASTER, LONG_NAME]:
		hud.ticker.add_line("demo", who, LONG, "+40 🪙", Color.WHITE)
		await _settle(rig)
		var room := hud.ticker.reserved_rect()
		var out := PackedStringArray()
		for c in hud.ticker.get_children():
			var r := (c as Control).get_global_rect()
			if not room.grow(0.5).encloses(r):
				out.append(str(r))
		var over := _over(_outline(rig, court), hud, status)
		_check(_moved(rig._room_at, at) < 0.001 and out.is_empty() and over.is_empty(),
			"%s: a line from %s keeps to the ticker's room (%s), the court stays%s%s" % [what, Words.name_of(who),
				room, "" if out.is_empty() else "; out of it: " + ", ".join(out), "" if over.is_empty() else ": "
				+ ", ".join(over)])


## Phones held sideways from 568 to 932 points wide and 320 to 430 tall, with and without a notch: the whole court on
## each, no part of the HUD over it, and at least 80% of its size there before the HUD made room for it (the court
## filling the screen under the top row, SIDEWAYS_BEFORE).
func _sweep(world: PadelWorld, hud: Hud, vp: SubViewport, status: Label, court: PackedVector3Array) -> void:
	var rig := world.camera_rig
	var cut := PackedStringArray()
	var under := PackedStringArray()
	var least := [INF, ""]
	var n := 0
	world.club._view_match(true)
	for notch: bool in [false, true]:
		for w: int in [568, 640, 667, 720, 760, 812, 844, 896, 932]:
			for h: int in [320, 360, 375, 390, 414, 430]:
				if notch and w < 812:
					continue
				Layout.insets = NOTCH if notch else Vector4.ZERO
				await _screen(vp, rig, Vector2i(w, h), true, true)
				while hud.ticker.get_child_count() < hud.ticker.max_lines:
					hud.ticker.add_line("demo", _friend(), LONG, "+40 🪙", Color.WHITE)
				await _settle(rig)
				var name := "%d x %d%s" % [w, h, " with a notch" if notch else ""]
				var size := Vector2(w, h)
				var hull := _outline(rig, court)
				if not _inside(hull, Rect2(Vector2.ZERO, size)):
					cut.append(name)
				var over := _over(hull, hud, status)
				if not over.is_empty():
					under.append("%s: %s" % [name, over[0]])
				var share := _on_screen(hull, size) / _before(rig, court, size)
				if share < float(least[0]):
					least = [share, name]
				n += 1
				if _verbose:
					print("  %s: %.1f m, %d%% of the court's size before" % [name, float(rig._room_at.get("dist", 0.0)),
						roundi(100.0 * share)])
	_check(cut.is_empty(), "%d phones held sideways (568 to 932 x 320 to 430 points, with and without a notch): the whole court on each%s"
		% [n, "" if cut.is_empty() else ", not on " + ", ".join(cut)])
	_check(under.is_empty(), "%d phones held sideways: no part of the HUD over the court%s" % [n, "" if under.is_empty()
		else ": " + "; ".join(under)])
	_check(float(least[0]) >= 0.8, "%d phones held sideways: the court at least 80%% of its size before the HUD made room (the least %d%%, %s)"
		% [n, roundi(100.0 * float(least[0])), least[1]])
	Layout.insets = Vector4.ZERO
	world.club._view_match(false)
	for c in hud.ticker.get_children():
		hud.ticker.remove_child(c)
		c.queue_free()
	await _settle(rig)


## A follow in the padel club is no framed room: the ticker keeps its two lines; its pill stands at the top, as a club's
## pills do on a phone held sideways.
func _padel_follow(world: PadelWorld, hud: Hud, vp: SubViewport) -> void:
	var rig := world.camera_rig
	await _screen(vp, rig, Vector2i(844, 390), true, true)
	var who := _someone(world)
	_check(who != null, "the padel club: someone to follow")
	if who == null:
		return
	rig.follow(who)
	await _settle(rig)
	var pill := hud._fol.get_global_rect()
	_check(not rig.frames_room() and hud._fol.visible and hud._fol.text.begins_with("🎥")
		and absf(pill.position.y - (10.0 + Layout.insets.y)) < 1.0,
		"the padel club, a phone held sideways, following someone: the pill under the top edge (%s)" % pill)
	_check(hud.ticker.max_lines == 2, "the padel club, a phone held sideways, following someone: two ticker lines")
	rig.follow(null)
	await _settle(rig)


## Padel's marks over the club (the champion's tag, the open challenge): none lies on another. Returns 1 when they would,
## had none made way.
func _marks_apart(po: PadelOffice, what: String) -> int:
	var marks := po._marks()
	_check(marks.size() == 2, "%s: the champion's tag and a challenge (%d marks)" % [what, marks.size()])
	if marks.size() != 2:
		return 0
	var a := PadelOffice._now(marks[0])
	var b := PadelOffice._now(marks[1])
	_check(not a.intersects(b), "%s: \"%s\" and \"%s\" do not lie on each other (%s, %s)" % [what, marks[0]["text"], marks[1]["text"], a, b])
	return 1 if (marks[0]["box"] as Rect2).intersects(marks[1]["box"]) else 0


## The invite card waits while the world's start shows (Hud.starting) and comes once it is gone (PadelOffice).
func _invite_waits(hud: Hud, po: PadelOffice) -> void:
	po.refresh()
	await _frames(2)
	_check(po._invite.visible, "the padel club: the demo's invite card shows (Bob challenges you)")
	hud._intro()
	await _frames(2)
	_check(hud.starting() and not po._invite.visible, "the padel club: the invite card waits while the start shows")
	var gone := await _until(func() -> bool: return not hud.starting(), 10.0)
	await _frames(2)
	_check(gone and po._invite.visible, "the padel club: the invite card comes once the start is gone")


# --- the web office's places --------------------------------------------------------------------------------------

## On a phone and an iPad held sideways a follow's pill stands above the bottom bar (the web's bar + 90) and the hello
## button above it (bar + 140), both shown; in a club (`top`) they stand under the top edge, the hello button first.
func _web_places(feed: String, what: String, top := false) -> void:
	var got := await _world(feed, what)
	if got.is_empty():
		return
	var world := got[0] as Office
	var hud := got[1] as Hud
	var vp := got[2] as SubViewport
	var rig := world.camera_rig
	var who := _someone(world)
	_check(who != null, "%s: someone to follow" % what)
	if who == null:
		vp.queue_free()
		return
	for sc: Array in [["a phone held sideways", Vector2i(844, 390)], ["an iPad held sideways", Vector2i(1024, 768)]]:
		await _screen(vp, rig, sc[1], true, true)
		hud._hello_for = _friend()
		hud._show_hello()
		rig.follow(who)
		await _settle(rig)
		var h := float((sc[1] as Vector2i).y)
		var pill := hud._fol.get_global_rect()
		var hello := hud._hello_btn.get_global_rect()
		if top:
			_check(hud._hello_btn.visible and absf(hello.position.y - (10.0 + Layout.insets.y)) < 1.0,
				"%s, %s: the hello button under the top edge (%s)" % [what, sc[0], hello])
			_check(hud._fol.visible and pill.position.y >= hello.end.y - 0.5 and pill.end.y < h * 0.4,
				"%s, %s, following someone: the pill under the hello button, off the people (%s)" % [what, sc[0], pill])
		else:
			_check(hud._fol.visible and absf(pill.end.y - (h - Layout.bar() - 90.0)) < 1.0,
				"%s, %s, following someone: the pill above the bottom bar, as the web office (%s)" % [what, sc[0], pill])
			_check(hud._hello_btn.visible and hello.end.y <= pill.position.y + 0.5,
				"%s, %s: the hello button shows, above the pill (%s)" % [what, sc[0], hello])
		_check(hud.ticker.max_lines == 2, "%s, %s: the ticker keeps two lines (%d)" % [what, sc[0], hud.ticker.max_lines])
		rig.follow(null)
		hud._hello_for = ""
		hud._show_hello()
		await _settle(rig)
	Layout.force(false)
	vp.queue_free()
	await _frames(2)


## A phone held sideways in the match view: lines come and go as ever, one at a time (the newest stays), and the
## court stays clear of it.
func _one_line(rig: CameraRig, hud: Hud, friend: String, what: String) -> void:
	for t: String in ["came in first", "came in next"]:
		hud.ticker.add_line("demo", friend, t, "+5 🪙", Color.WHITE)
	await _settle(rig)
	var texts := PackedStringArray()
	for l: Label in hud.ticker.find_children("*", "Label", true, false):
		texts.append(l.text)
	_check(hud.ticker.get_child_count() == 1 and texts.has("· came in next") and not texts.has("· came in first"),
		"%s, the match view: a new line takes the one line's place (%s)" % [what, " | ".join(texts)])


# --- helpers ------------------------------------------------------------------------------------------------------

## Someone else in the feed (for the hello button).
static func _friend() -> String:
	for p: Dictionary in Feed.shown_people():
		if String(p["id"]) != OfficeActions.me():
			return String(p["id"])
	return ""


## A person's character in the world, to follow.
static func _someone(world: Office) -> Node3D:
	for id: String in world.characters:
		var c: Variant = world.characters[id]
		if c is Node3D and is_instance_valid(c) and (c as Node3D).is_inside_tree():
			return c as Node3D
	return null


## The match court's score board: {at, normal, corners}.
static func _board(world: PadelWorld) -> Dictionary:
	for sign: Dictionary in world.layout.get("signs", []):
		if String(sign.get("id", "")) != String(world.club.match_room.get("screen", "")):
			continue
		var at := _v3(sign.get("position", [0, 0, 0]))
		var sz: Array = sign.get("size", [0, 0])
		var n := _v3(sign.get("normal", [0, 0, 1]))
		var across := Vector3.UP.cross(n).normalized() * float(sz[0]) * 0.5
		var up := Vector3.UP * float(sz[1]) * 0.5
		return {"at": at, "normal": n, "corners": [at - across - up, at + across - up, at + across + up, at - across + up]}
	return {}


static func _v3(a: Variant) -> Vector3:
	return Vector3(float(a[0]), float(a[1]), float(a[2])) if a is Array and (a as Array).size() == 3 else Vector3.ZERO


## The direction the room view's framing was worked out for (from the target to the camera).
static func _dir_of(rig: CameraRig) -> Vector3:
	return rig._dir.rotated(Vector3.UP, rig._room_turn() + rig._user_yaw)


## The court's outline on the screen (points): the convex hull of its corners as the camera draws them.
static func _outline(rig: CameraRig, pts: PackedVector3Array) -> PackedVector2Array:
	var out := PackedVector2Array()
	for p in pts:
		out.append(rig.camera.unproject_position(p))
	return Geometry2D.convex_hull(out)


static func _inside(hull: PackedVector2Array, r: Rect2) -> bool:
	for p in hull:
		if not r.grow(0.5).has_point(p):
			return false
	return hull.size() >= 3


static func _box(hull: PackedVector2Array) -> String:
	var r := Rect2(hull[0], Vector2.ZERO) if not hull.is_empty() else Rect2()
	for p in hull:
		r = r.expand(p)
	return "x %d..%d, y %d..%d" % [roundi(r.position.x), roundi(r.end.x), roundi(r.position.y), roundi(r.end.y)]


## No part of the HUD over the court.
func _clear_of_hud(what: String, hull: PackedVector2Array, hud: Hud, status: Control) -> void:
	var over := _over(hull, hud, status)
	_check(over.is_empty(), "%s: no part of the HUD over the court%s" % [what, "" if over.is_empty() else ": "
		+ ", ".join(over)])


## How far a framing ({target, dist}) moved from another: its target's move and its distance's change (metres).
static func _moved(a: Dictionary, b: Dictionary) -> float:
	return (a.get("target", Vector3.ZERO) as Vector3).distance_to(b.get("target", Vector3.ZERO)) \
		+ absf(float(a.get("dist", 0.0)) - float(b.get("dist", 0.0)))


## How far the court's outline (points) stands from the nearest thing that keeps it from coming closer: a part of the
## HUD with the camera's gap around it (CameraRig.ROOM_GAP), or the edge of the window it was framed in.
static func _slack(hull: PackedVector2Array, rig: CameraRig, size: Vector2) -> float:
	var least := INF
	for r: Rect2 in rig.hud_parts:
		least = minf(least, _apart(hull, r.grow(CameraRig.ROOM_GAP)))
	var w: Rect2 = rig._room_at.get("win", CameraFit.WIN)   # screen units, +y up
	var win := Rect2((w.position.x + 1.0) * 0.5 * size.x, (1.0 - w.end.y) * 0.5 * size.y, w.size.x * 0.5 * size.x,
		w.size.y * 0.5 * size.y)
	for p in hull:
		least = minf(least, minf(minf(p.x - win.position.x, win.end.x - p.x), minf(p.y - win.position.y, win.end.y - p.y)))
	return least


## How far apart a convex outline and a rect are (0 where they meet).
static func _apart(hull: PackedVector2Array, r: Rect2) -> float:
	var box := _poly(r)
	if not Geometry2D.intersect_polygons(hull, box).is_empty():
		return 0.0
	var least := INF
	for pair: Array in [[hull, box], [box, hull]]:
		var a: PackedVector2Array = pair[0]
		var b: PackedVector2Array = pair[1]
		for p in a:
			for i in b.size():
				least = minf(least, p.distance_to(Geometry2D.get_closest_point_to_segment(p, b[i], b[(i + 1) % b.size()])))
	return least


## How much of the screen the court's outline (points) covers, on the screen.
static func _on_screen(hull: PackedVector2Array, size: Vector2) -> float:
	var a := 0.0
	for q: PackedVector2Array in Geometry2D.intersect_polygons(hull, _poly(Rect2(Vector2.ZERO, size))):
		a += absf(_area(q))
	return a


## How much of the screen the court covered before the HUD made room for it on a phone held sideways: filling the
## screen under the top row (SIDEWAYS_BEFORE) from the room camera's target, at most 41 m away.
static func _before(rig: CameraRig, court: PackedVector3Array, size: Vector2) -> float:
	var rp: Dictionary = rig._presets.get(rig.room_view, {})
	var aspect := size.x / size.y
	var at := CameraFit.frame(court, _dir_of(rig), rig.camera.fov, aspect, _v3(rp.get("target", [0, 0, 0])),
		float(rp.get("dist", LAYOUT_DIST)), SIDEWAYS_BEFORE)
	var pts := PackedVector2Array()
	for p in CameraFit.outline(court, at["target"], float(at["dist"]), _dir_of(rig), rig.camera.fov, aspect):
		pts.append(Vector2((p.x + 1.0) * 0.5 * size.x, (1.0 - p.y) * 0.5 * size.y))
	return _on_screen(pts, size)


## A rect grown by a gap (screen units, as y; x takes as many points on a screen `aspect` wide).
static func _gapped(r: Rect2, gap: float, aspect: float) -> Rect2:
	return r.grow_individual(gap / aspect, gap, gap / aspect, gap)


static func _bounds(h: PackedVector2Array) -> Rect2:
	var r := Rect2(h[0], Vector2.ZERO) if not h.is_empty() else Rect2()
	for p in h:
		r = r.expand(p)
	return r


static func _poly(r: Rect2) -> PackedVector2Array:
	return PackedVector2Array([r.position, Vector2(r.end.x, r.position.y), r.end, Vector2(r.position.x, r.end.y)])


## The HUD's parts, named: [what, its control] (the ones that may not show too).
static func _parts(hud: Hud, status: Control) -> Array:
	var parts: Array = []
	var n := 0
	for c in hud._top_left.get_children():
		n += 1
		parts.append(["the top left's part %d (the mark, then the club's cards)" % n, c])
	for c in hud._top_right.get_children():
		parts.append(["the top right (the menu)", c])
	parts.append(["the room's pill", hud._fol])
	parts.append(["the hello button", hud._hello_btn])
	parts.append(["the help line", hud._help])
	parts.append(["the banner", hud._newv])
	parts.append(["the connection pill", status])
	for c in hud.ticker.get_children():
		parts.append(["a ticker line", c])
	parts.append(["Shop, Clap and the view button", hud._bottom_plate])
	return parts


## The HUD's parts the court runs under (their names, with how much of each is over it, in square points).
static func _over(hull: PackedVector2Array, hud: Hud, status: Control) -> PackedStringArray:
	var out := PackedStringArray()
	for p: Array in _parts(hud, status):
		var c := p[1] as Control
		if c == null or not c.is_visible_in_tree():
			continue
		var r := c.get_global_rect()
		var box := PackedVector2Array([r.position, Vector2(r.end.x, r.position.y), r.end, Vector2(r.position.x, r.end.y)])
		var a := 0.0
		for q: PackedVector2Array in Geometry2D.intersect_polygons(hull, box):
			a += absf(_area(q))
		if a > 0.5:
			out.append("%s %s (%d square points)" % [p[0], r, roundi(a)])
	return out


static func _area(p: PackedVector2Array) -> float:
	var a := 0.0
	for i in p.size():
		var q := p[(i + 1) % p.size()]
		a += p[i].x * q.y - q.x * p[i].y
	return a * 0.5
