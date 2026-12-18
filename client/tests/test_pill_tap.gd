extends Node
## Checks touches and clicks on and around the name pills (NamePills) in the app (main.gd and its HUD), sent through the
## input system as a touch screen and a mouse send them, in the padel club (with a player of the live match, whose pill
## is over the match court), the soccer club and the office. Every touch has a new id, as iOS Safari sends them.
## - A tap on a pill and a click on it open that person's card, once, and pick nothing in the world (no other card, no
##   room: no match view). A slow tap does the same, as a slow tap on the character picks them. A bot has no card.
## - A pinch with a finger on a pill, the first finger or the second, zooms, and opens no card.
## - A swipe that starts on a pill, and one from elsewhere over a pill, turn the camera, and open no card.
## - The mouse: a drag from a pill does not turn the camera (its press opens the card); a drag over a pill does.
## - A touch that the system takes away (its release comes canceled: a swipe from the screen's edge, a call) is no
##   tap: on a pill it opens no card, on a free point it picks nothing.
## - TV mode turned on with a finger down (on a free point, on a pill): the camera forgets the finger, whose release
##   it never sees; back from TV mode a tap is a tap again (not a pinch's second finger).
## - After each of them the camera keeps no finger or press, and at the end a tap on a free point still picks once.
## - An open panel keeps what is pressed on it, with people and their pills behind it: nothing in the world is picked,
##   and it stays open. A press beside a panel in the middle of the screen closes it, and picks nothing either. A panel
##   that closes takes no press while it fades: one on its frame or beside it goes to the world under it.
## - A club's card of my activity opens its panel, with a finger and the mouse, and picks nothing. And what the touches
##   above did (turn, zoom, pick) is gone from its line of hints (HintLine).
## Each press on a pill waits until no other pill covers it (_press_at): the people walk, and a pill on top would take
## the finger.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_pill_tap.tscn

const MainScript := preload("res://app/main.gd")

var _checks := 0
var _failed := 0
var _id := 100                      ## the last touch's id
var _w: Office
var _hud: Hud
var _persons: Array[String] = []    ## person_picked since the last reset
var _rooms: Array[String] = []      ## room_picked since the last reset
var _picks := 0                     ## the camera's world picks since the last reset
var _blocked: Array[Rect2] = []     ## the screen's controls that take input (not the pills), read at each reset


func _ready() -> void:
	if OS.get_environment("TEST_ONLY") != "office":
		await _app("res://demo/padel_feed.json", "the padel club", ["hana", "bob"])
		await _app("res://demo/soccer.json", "the soccer club", ["ana", "ben"])
	await _app("res://demo/feed.json", "the office", ["bob", "carol"])
	print("test_pill_tap: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)


func _until(cond: Callable, seconds := 60.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


func _wait(s: float) -> void:
	await get_tree().create_timer(s).timeout


# --- input, at the viewport's points (sent in the window's pixels, as the system sends them) --------------------------

func _wp(p: Vector2) -> Vector2:
	return get_viewport().get_final_transform() * p


func _send(e: InputEvent) -> void:
	Input.parse_input_event(e)
	Input.flush_buffered_events()


func _new_id() -> int:
	_id += 1
	return _id


func _touch(i: int, at: Vector2, down: bool) -> void:
	var e := InputEventScreenTouch.new()
	e.index = i
	e.position = _wp(at)
	e.pressed = down
	_send(e)


## The system takes the finger away: its release comes canceled.
func _touch_canceled(i: int, at: Vector2) -> void:
	var e := InputEventScreenTouch.new()
	e.index = i
	e.position = _wp(at)
	e.pressed = false
	e.canceled = true
	_send(e)


func _finger_to(i: int, to: Vector2, by: Vector2) -> void:
	var e := InputEventScreenDrag.new()
	e.index = i
	e.position = _wp(to)
	e.relative = get_viewport().get_final_transform().basis_xform(by)
	_send(e)


func _button(at: Vector2, down: bool) -> void:
	var e := InputEventMouseButton.new()
	e.button_index = MOUSE_BUTTON_LEFT
	e.position = _wp(at)
	e.global_position = e.position
	e.pressed = down
	e.button_mask = MOUSE_BUTTON_MASK_LEFT if down else 0
	_send(e)


func _mouse_to(to: Vector2, by: Vector2, held: bool) -> void:
	var e := InputEventMouseMotion.new()
	e.position = _wp(to)
	e.global_position = e.position
	e.relative = get_viewport().get_final_transform().basis_xform(by)
	e.button_mask = MOUSE_BUTTON_MASK_LEFT if held else 0
	_send(e)


## A tap: one finger down and up where it went down.
func _tap(at: Vector2) -> void:
	var i := _new_id()
	_touch(i, at, true)
	await _frames(2)
	_touch(i, at, false)
	await _frames(3)


## One finger from `from` to `to` in 20-point steps.
func _swipe(from: Vector2, to: Vector2) -> void:
	var i := _new_id()
	_touch(i, from, true)
	await _frames(1)
	var steps := maxi(1, ceili(from.distance_to(to) / 20.0))
	var at := from
	for k in steps:
		var nx := from.lerp(to, float(k + 1) / steps)
		_finger_to(i, nx, nx - at)
		at = nx
		await _frames(1)
	_touch(i, to, false)
	await _frames(3)


## Two fingers down at `a`, then at `b`, moving apart (15 points a step each), then up: a pinch.
func _pinch(a: Vector2, b: Vector2) -> void:
	var i := _new_id()
	var j := _new_id()
	_touch(i, a, true)
	await _frames(1)
	_touch(j, b, true)
	await _frames(1)
	var away := (b - a).normalized() * 15.0
	for k in 8:
		_finger_to(i, a - away * (k + 1), -away)
		_finger_to(j, b + away * (k + 1), away)
		await _frames(1)
	_touch(j, b + away * 8.0, false)
	await _frames(1)
	_touch(i, a - away * 8.0, false)
	await _frames(3)


func _mouse_drag(from: Vector2, to: Vector2) -> void:
	_mouse_to(from, Vector2.ZERO, false)
	await _frames(1)
	_button(from, true)
	await _frames(1)
	var steps := maxi(1, ceili(from.distance_to(to) / 20.0))
	var at := from
	for k in steps:
		var nx := from.lerp(to, float(k + 1) / steps)
		_mouse_to(nx, nx - at, true)
		at = nx
		await _frames(1)
	_button(to, false)
	await _frames(3)


# --- places on the screen ------------------------------------------------------------------------------------------

func _pill_at(id: String) -> Vector2:
	var pill: Control = _w.pills._pills[id]["root"]
	return pill.get_global_transform_with_canvas() * (pill.size / 2.0)


func _on_pill(p: Vector2, margin: float) -> String:
	for id: String in _w.pills._pills:
		var pill: Control = _w.pills._pills[id]["root"]
		if pill.is_visible_in_tree() and pill.get_global_rect().grow(margin).has_point(p):
			return id
	return ""


func _near_person(p: Vector2, d: float) -> bool:
	var cam := _w.camera_rig.camera
	for id: String in _w.characters:
		var c: OfficeCharacter = _w.characters[id]
		var mid := c.global_position + Vector3(0, 0.8, 0)
		if c.visible and not cam.is_position_behind(mid) and cam.unproject_position(mid).distance_to(p) < d:
			return true
	return false


## The rects of the shown controls that take input, but the pills: the screen's own (a control in a SubViewport, such
## as the picture on the padel club's TV screens, is drawn into a texture, in that viewport's points; it takes no
## finger).
func _read_gui() -> void:
	_blocked.clear()
	var screen := get_viewport()
	var stack: Array[Node] = [get_tree().root]
	while not stack.is_empty():
		var n: Node = stack.pop_back()
		stack.append_array(n.get_children())
		var c := n as Control
		if c != null and c.get_viewport() == screen and c.is_visible_in_tree() \
				and c.mouse_filter != Control.MOUSE_FILTER_IGNORE and c != _w.pills and not _w.pills.is_ancestor_of(c):
			_blocked.append(c.get_global_rect().grow(8.0))


## A point in the middle of the screen where a finger finds nothing of the HUD's and no pill: where a swipe or a
## pinch's other finger can go down (neither ever picks).
func _open(p: Vector2) -> bool:
	var screen := get_viewport().get_visible_rect().size
	if not Rect2(screen * Vector2(0.08, 0.12), screen * Vector2(0.84, 0.76)).has_point(p):
		return false
	for r in _blocked:
		if r.has_point(p):
			return false
	return _on_pill(p, 30.0).is_empty()


## An open point (above) away from people and on no room that a click opens: where a tap picks nothing in particular.
func _free(p: Vector2) -> bool:
	return _open(p) and not _near_person(p, 70.0) and _w.room_at(p).is_empty()


## A free point (above) on a grid over the middle of the screen; Vector2.INF when none.
func _free_point() -> Vector2:
	var screen := get_viewport().get_visible_rect().size
	for y in range(4, 16):
		for x in range(3, 17):
			var p := screen * Vector2(x / 20.0, y / 20.0)
			if _free(p):
				return p
	return Vector2.INF


## An open point on the line from `c` along `dir`, `lo` to `hi` points away; Vector2.INF when none.
func _open_along(c: Vector2, dir: Vector2, lo: float, hi: float) -> Vector2:
	var d := lo
	while d <= hi:
		if _open(c + dir * d):
			return c + dir * d
		d += 10.0
	return Vector2.INF


## Two open points on a line through `c`, one on each side, for a swipe over it: the first line that has them, of five
## that go across the screen (a swipe turns the camera with its sideways part); [] when none.
func _line_over(c: Vector2) -> Array:
	for dir: Vector2 in [Vector2.RIGHT, Vector2(2, 1).normalized(), Vector2(2, -1).normalized(), Vector2(1, 1).normalized(),
			Vector2(1, -1).normalized()]:
		var from := _open_along(c, -dir, 100.0, 400.0)
		var to := _open_along(c, dir, 100.0, 400.0)
		if from != Vector2.INF and to != Vector2.INF:
			return [from, to]
	return []


## A swipe over someone's pill: [from, to, their id], with `from` and `to` on a line through the pill (_line_over), for
## the first pill that a finger finds alone (_tappable) and that has them, waiting up to 10 s for people to move; []
## when none.
func _swipe_over() -> Array:
	var found: Array = []
	await _until(func() -> bool:
		for id: String in _tappable([]):
			var line := _line_over(_pill_at(id))
			if not line.is_empty():
				found.assign(line + [id])
				return true
		return false, 10.0)
	return found


## An open point in rings round `c`, `lo` to `hi` points away; Vector2.INF when none.
func _open_near(c: Vector2, lo: float, hi: float) -> Vector2:
	var r := lo
	while r <= hi:
		for k in 16:
			var p := c + Vector2(r, 0.0).rotated(TAU * k / 16.0)
			if _open(p):
				return p
		r += 20.0
	return Vector2.INF


## The people whose pill a finger finds alone (_alone). `prefer` first, in its order.
func _tappable(prefer: Array) -> Array[String]:
	var out: Array[String] = []
	var ids: Array = prefer.duplicate()
	for id: String in _w.pills._pills:
		if not ids.has(id):
			ids.append(id)
	for id: String in ids:
		if _alone(id):
			out.append(id)
	return out


## A finger finds `id`'s pill alone in the middle of the screen (x 15-85 %, y 20-82 %): the rule for picking the pills
## at the start (_tappable), away from the screen's edges.
func _alone(id: String) -> bool:
	var screen := get_viewport().get_visible_rect().size
	return _uncovered(id, Rect2(screen * Vector2(0.15, 0.2), screen * Vector2(0.7, 0.62)))


## `id`'s pill is shown, its middle is in `area`, and no other pill is over that point.
func _uncovered(id: String, area: Rect2) -> bool:
	if not _w.pills._pills.has(id):
		return false
	var pill: Control = _w.pills._pills[id]["root"]
	var at := pill.get_global_rect().get_center()
	if not pill.is_visible_in_tree() or not area.has_point(at):
		return false
	for other: String in _w.pills._pills:
		var op: Control = _w.pills._pills[other]["root"]
		if other != id and op.is_visible_in_tree() and op.get_global_rect().grow(4.0).has_point(at):
			return false
	return true


## Where a finger goes down on `id`'s pill: its middle, once it is on the screen with no other pill over it
## (_uncovered) and no control of the HUD's (_blocked: a button at the screen's edge takes the finger before the pill
## under it). Only picking the pills asks for the middle of the screen (_alone): a picked person can stand at the
## screen's edge for a while, and their pill takes the finger there too. The people walk while the test runs: a pill
## alone a moment ago can be under another one or under a HUD control by the press, and the one on top takes the finger.
## So each press asks again, and waits up to 15 s for them to walk apart (then presses anyway: the checks after it say
## what opened).
func _press_at(id: String) -> Vector2:
	await _until(func() -> bool: return _uncovered(id, get_viewport().get_visible_rect()) and not _on_hud(_pill_at(id)), 15.0)
	return _pill_at(id)


## A control of the HUD's that takes input (_blocked) is at `p`.
func _on_hud(p: Vector2) -> bool:
	for r in _blocked:
		if r.has_point(p):
			return true
	return false


# --- the state ---------------------------------------------------------------------------------------------------------

## The camera back at its view, no card, the counts at 0.
func _reset() -> void:
	var rig := _w.camera_rig
	_hud.close_panel()
	rig.view_room("")
	rig.follow(null)
	rig._user_yaw = 0.0
	rig._user_zoom = 1.0
	rig._user_pan = Vector3.ZERO
	await _wait(1.5)   # the camera eases back to its view, the card closes
	_read_gui()
	_persons.clear()
	_rooms.clear()
	_picks = 0


func _card() -> String:
	return (_hud._panel as PersonCard).person if _hud.panel_kind() == "card" and _hud._panel is PersonCard else ""


## The camera keeps no finger, press, pinch or claimed tap.
func _clean() -> bool:
	var rig := _w.camera_rig
	return rig._touches.is_empty() and rig._drag.is_empty() and rig._pinch.is_empty() and rig._tap_to.is_empty()


func _state() -> String:
	var rig := _w.camera_rig
	return "card '%s', people %s, rooms %s, world picks %d, yaw %.2f, zoom %.2f, fingers %s, drag %s" % [_card(),
		_persons, _rooms, _picks, rig._user_yaw, rig._user_zoom, rig._touches.keys(), rig._drag]


## Nothing picked or opened, and the camera clean.
func _quiet() -> bool:
	return _card().is_empty() and _persons.is_empty() and _rooms.is_empty() and _picks == 0 and _clean()


# --- the checks ------------------------------------------------------------------------------------------------------

func _app(feed: String, what: String, prefer: Array) -> void:
	var m: Node = MainScript.new()
	m.autostart = false
	add_child(m)
	await _frames(2)
	m._open_file(feed)
	_w = m._office
	_hud = m._hud
	_check(_w != null and _hud != null, "%s opens in the app" % what)
	if _w == null or _hud == null:
		m.queue_free()
		return
	if _w is SportWorld:
		_check(await _until(func() -> bool: return (_w as SportWorld).is_crowd_ready(), 90.0), "%s: everyone is in" % what)
	if _w is PadelWorld:
		_check(await _until(func() -> bool: return (_w as SportWorld).crowd.place_of("hana") == "held", 10.0),
			"%s: hana plays the live match (her pill is over the match court)" % what)
	await _wait(2.5)   # the people's way in
	var ids: Array[String] = []
	_check(await _until(func() -> bool:
		ids.assign(_tappable(prefer))
		return ids.size() >= 2, 30.0), "%s: two pills to tap (%s)" % [what, ids])
	if ids.size() < 2:
		m.queue_free()
		await _frames(3)
		return
	ids = ids.slice(0, 2)
	if _w is PadelWorld:
		_check(ids.has("hana"), "%s: a player's pill is among them (%s)" % [what, ids])
	_w.person_picked.connect(func(id: String) -> void: _persons.append(id))
	_w.room_picked.connect(func(id: String) -> void: _rooms.append(id))
	var rig := _w.camera_rig
	rig.picked.connect(func(_at: Vector2) -> void: _picks += 1)
	# a tap and a click on a pill: that person's card, once
	for how: String in ["touch", "mouse"]:
		for who: String in ids:
			await _reset()
			var at := await _press_at(who)
			if how == "touch":
				await _tap(at)
			else:
				_button(at, true)
				_button(at, false)
				await _frames(3)
			_check(_card() == who and _persons.size() == 1 and _persons[0] == who and _rooms.is_empty() and _picks == 0 and _clean(),
				"%s: a %s on %s's pill opens their card, once, and picks nothing in the world (%s)" % [what, how, who, _state()])
			_check(rig.room_view.is_empty() and rig.following != null and rig.following.get("person_id") == who,
				"%s: the camera follows %s, in no room's view ('%s')" % [what, who, rig.room_view])
	var who := ids[0]
	# a bot's name (here one of them plays the bot for a moment): the camera follows it, and the open card closes
	if _w is SportWorld:
		_w.pills.pill_clicked.emit(who)
		var opened := _card()
		var bot: OfficeCharacter = _w.characters[who]
		rig.follow(null)
		bot.person_id = "bot:quark"
		_w.characters["bot:quark"] = bot
		_w.pills.pill_clicked.emit("bot:quark")
		_check(opened == who and _card().is_empty() and _hud.panel_kind().is_empty() and rig.following == bot,
			"%s: a press on a bot's name opens no card, closes the one that is open ('%s'), and the camera follows the bot (%s)" % [what, opened, _state()])
		_w.characters.erase("bot:quark")
		bot.person_id = who
	# a slow tap on a pill is a tap too, as on the character
	await _reset()
	var c := await _press_at(who)
	var i := _new_id()
	_touch(i, c, true)
	await _wait(0.8)
	_touch(i, c, false)
	await _frames(3)
	_check(_card() == who and _persons.size() == 1 and _persons[0] == who and _rooms.is_empty() and _picks == 0 and _clean(),
		"%s: a slow tap (0.8 s) on %s's pill opens their card, once, and picks nothing in the world (%s)" % [what, who, _state()])
	# a swipe that starts on a pill turns the camera
	await _reset()
	c = await _press_at(who)
	await _swipe(c, c + Vector2(160.0, 0.0))
	_check(absf(rig._user_yaw) > 0.1 and _quiet(), "%s: a swipe from %s's pill turns the camera, opens no card (%s)"
		% [what, who, _state()])
	# and one from elsewhere over a pill
	await _reset()
	var line: Array = await _swipe_over()
	_check(not line.is_empty(), "%s: a pill with places on both sides of it, for a swipe over it" % what)
	if not line.is_empty():
		await _swipe(line[0], line[1])
		_check(absf(rig._user_yaw) > 0.1 and _quiet(), "%s: a swipe over %s's pill turns the camera, opens no card (%s)"
			% [what, line[2], _state()])
	# a pinch with a finger on a pill: the first finger, then the second
	for finger: int in [1, 2]:
		await _reset()
		c = await _press_at(who)
		var other := _open_near(c, 120.0, 400.0)
		_check(other != Vector2.INF, "%s: a place for the other finger near %s's pill" % [what, who])
		if other == Vector2.INF:
			continue
		if finger == 1:
			await _pinch(c, other)
		else:
			await _pinch(other, c)
		_check(absf(rig._user_zoom - 1.0) > 0.05 and _quiet(), "%s: a pinch with finger %d on %s's pill zooms, opens no card (%s)"
			% [what, finger, who, _state()])
	# the mouse: a drag from a pill does not turn the camera (its press opens the card); a drag over a pill does
	await _reset()
	c = await _press_at(who)
	await _mouse_drag(c, c + Vector2(160.0, 0.0))
	_check(absf(rig._user_yaw) < 0.01 and _picks == 0 and _rooms.is_empty() and _clean(),
		"%s: a mouse drag from %s's pill does not turn the camera (%s)" % [what, who, _state()])
	await _reset()
	line = await _swipe_over()
	_check(not line.is_empty(), "%s: a pill with places on both sides of it, for a mouse drag over it" % what)
	if not line.is_empty():
		await _mouse_drag(line[0], line[1])
		_check(absf(rig._user_yaw) > 0.1 and _quiet(), "%s: a mouse drag over %s's pill turns the camera, opens no card (%s)"
			% [what, line[2], _state()])
	# a touch the system takes away: no tap, on a pill or on a free point
	for on_pill: bool in [true, false]:
		await _reset()
		var at := Vector2.INF
		if on_pill:
			at = await _press_at(who)
		else:
			at = _free_point()
		var where := "%s's pill" % who if on_pill else "a free point"
		_check(at != Vector2.INF, "%s: %s for a touch the system takes away" % [what, where])
		if at == Vector2.INF:
			continue
		i = _new_id()
		_touch(i, at, true)
		await _frames(2)
		_touch_canceled(i, at)
		await _frames(3)
		_check(_quiet(), "%s: a touch on %s that the system takes away opens no card and picks nothing (%s)"
			% [what, where, _state()])
	# TV mode turned on with a finger down: the camera forgets it (it never sees its release)
	for on_pill: bool in [false, true]:
		await _reset()
		var at := Vector2.INF
		if on_pill:
			at = await _press_at(who)
		else:
			at = _free_point()
		var where := "%s's pill" % who if on_pill else "a free point"
		if at == Vector2.INF:
			continue
		i = _new_id()
		_touch(i, at, true)
		await _frames(2)
		_check(not rig._touches.is_empty(), "%s: the camera holds the finger on %s (%s)" % [what, where, _state()])
		m._set_tv(true)
		await _frames(2)
		_check(_clean(), "%s: TV mode forgets the finger down on %s (%s)" % [what, where, _state()])
		_touch(i, at, false)
		await _frames(2)
		m._set_tv(false)
		await _reset()
		var free_now := _free_point()
		_check(free_now != Vector2.INF, "%s: a free point after TV mode" % what)
		if free_now != Vector2.INF:
			await _tap(free_now)
			_check(_picks == 1 and _card().is_empty() and _clean(),
				"%s: after TV mode with a finger down on %s, a tap picks once, as a tap (%s)" % [what, where, _state()])
	# after all of that, a tap on a free point still picks once in the world
	await _reset()
	var free := _free_point()
	_check(free != Vector2.INF, "%s: a free point" % what)
	if free != Vector2.INF:
		await _tap(free)
		_check(_picks == 1 and _clean(), "%s: then a tap on a free point picks once in the world (%s)" % [what, _state()])
	await _panels(what, who)
	if _hud is WorldHud:
		await _club_card(what)
	m._leave_office()
	await _frames(5)
	m.queue_free()
	await _frames(3)


# --- panels and cards over the world ----------------------------------------------------------------------------------

func _press(how: String, at: Vector2) -> void:
	if how == "touch":
		await _tap(at)
		return
	_button(at, true)
	_button(at, false)
	await _frames(3)


## Nothing in the world was picked, and the camera is clean.
func _none_picked() -> bool:
	return _persons.is_empty() and _rooms.is_empty() and _picks == 0 and _clean()


## A press on an open panel stays in it: the score's, in the middle over a dimmed world, and a person's card at the side.
func _panels(what: String, who: String) -> void:
	for open: Array in [["score", ""], ["card", who]]:
		await _reset()
		_hud.open_panel(open[0], open[1])
		await _wait(0.6)   # it comes in, and its texts take their room
		var panel := _hud._panel
		var at := _on_sheet(panel, 3) if panel != null else [] as Array[Vector2]
		_check(at.size() == 3, "%s: the panel %s is open, with places that are none of its buttons (%s)" % [what, open[0], at])
		for how: String in ["touch", "mouse"]:
			for p in at:
				await _press(how, p)
			_check(_hud._panel == panel and not panel.is_closing() and _none_picked(),
				"%s: a %s on the panel %s stays in it: it picks nothing behind it, and the panel stays open (%s; '%s' is open)"
				% [what, how, open[0], _state(), _hud.panel_kind()])
	for how: String in ["touch", "mouse"]:
		await _reset()
		_hud.open_panel("score")
		await _wait(0.6)
		var frame := _hud._panel.frame.get_global_rect()
		await _press(how, Vector2(frame.position.x * 0.5, frame.get_center().y))
		await _wait(0.5)   # it fades, and then the HUD knows that it is gone
		_check(_hud.panel_kind().is_empty() and _none_picked(), "%s: a %s beside the panel closes it, and picks nothing behind it (%s; '%s' is open)"
			% [what, how, _state(), _hud.panel_kind()])
	for how: String in ["touch", "mouse"]:
		for on_frame: bool in [true, false]:
			await _reset()
			_hud.open_panel("score")
			await _wait(0.6)
			var panel := _hud._panel
			var at := _world_point(panel.frame.get_global_rect(), on_frame)
			Engine.time_scale = 0.05   # its fade (0.12 s) lasts while the press goes down and up
			_hud.close_panel()
			await _frames(1)   # a finger comes a frame later at the soonest
			await _press(how, at)
			var fading := is_instance_valid(panel) and panel.is_inside_tree()
			Engine.time_scale = 1.0
			_check(at != Vector2.INF and fading and _picks == 1 and _card().is_empty() and _clean(),
				"%s: a %s %s a panel that closes goes to the world under it (at %s, still fading: %s; %s)" % [what, how,
				"on" if on_frame else "beside", at, fading, _state()])


## An open point (_open) away from people, inside `r` or outside it, on _free_point's grid: a free one (on no room that a
## click opens) first; Vector2.INF when none.
func _world_point(r: Rect2, inside: bool) -> Vector2:
	var screen := get_viewport().get_visible_rect().size
	var on_room := Vector2.INF
	for y in range(4, 16):
		for x in range(3, 17):
			var p := screen * Vector2(x / 20.0, y / 20.0)
			if r.has_point(p) != inside or not _open(p) or _near_person(p, 70.0):
				continue
			if _w.room_at(p).is_empty():
				return p
			if on_room == Vector2.INF:
				on_room = p
	return on_room


## `n` places on a panel's frame, apart from each other, that are no button, field or row of its that takes a press:
## those with a person or a pill behind them first.
func _on_sheet(panel: Sheet, n: int) -> Array[Vector2]:
	var own: Array[Rect2] = []
	for c: Control in panel.frame.find_children("*", "Control", true, false):
		if c.is_visible_in_tree() and (c is BaseButton or c is LineEdit or c is TextEdit or c is Range
				or not c.gui_input.get_connections().is_empty()):
			own.append(c.get_global_rect().grow(4.0))
	var inside := panel.frame.get_global_rect().grow(-12.0)
	var all: Array[Vector2] = []
	var plain: Array[Vector2] = []
	for y in 16:
		for x in 10:
			var p := inside.position + inside.size * Vector2((x + 0.5) / 10.0, (y + 0.5) / 16.0)
			if own.any(func(r: Rect2) -> bool: return r.has_point(p)):
				continue
			if _on_pill(p, -4.0).is_empty() and not _near_person(p, 24.0):
				plain.append(p)
			else:
				all.append(p)
	all.append_array(plain)
	var out: Array[Vector2] = []
	for p in all:
		if out.size() < n and out.all(func(o: Vector2) -> bool: return o.distance_to(p) > 50.0):
			out.append(p)
	return out


func _club_card(what: String) -> void:
	for how: String in ["touch", "mouse"]:
		await _reset()
		await _press(how, (_hud as WorldHud).activity_card.get_global_rect().get_center())
		_check(_hud.panel_kind() == "activity" and _none_picked(), "%s: a %s on my activity opens its panel, and picks nothing (%s; '%s' is open)"
			% [what, how, _state(), _hud.panel_kind()])
	await _reset()
	var left := (_hud as WorldHud).hints._left()
	_check(left.is_empty() and not _hud._help.visible, "%s: who turned, zoomed and picked needs no hint for it (%s left)" % [what, left])
