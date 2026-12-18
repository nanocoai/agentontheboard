extends Node
## Checks a newcomer's first minute in a club and in the class, without a server (docs/worlds.md, "The first minute"):
## each world on its demo feed with a viewer who is new, and a board as a server's world has one, on two computers, phones
## upright and held sideways, one with a notch, and an iPad both ways.
## - The viewer's own robot (SportWorld.front_places): they stand in a place of their own, in sight of each first view
##   on every screen: inside the picture, nothing of the ground before them, none of the HUD's parts over them, and no
##   other's name over more than a little of them. They face the camera. They come along to the broadcast view, and
##   stay there for a view with no place of its own. Before, they stood behind the soccer club's kiosk. The others keep
##   clear of that place.
## - The others: most people on their feet at the warm-up and at the clubhouse face the camera's side; in the class
##   nobody turns from their work, and the viewer keeps their desk. As the first steps of somebody new come, the HUD has
##   them greeted: the nearest wave, a bot says their name, and they wave back.
## - The viewer's name: "(you)" in a club, with a mint edge, over the others' names. Nobody's name shows while the world's
##   stands in big letters at the start: before, it lay over them.
## - The lower bar (ClubBar): "Add activity" is its first button and the only mint one, all of it fits the screen and has
##   a finger's size on a phone, and no button lies over another one, also when the board's count comes and goes; a long
##   line of news ends before it; Shop is loud only while the viewer can buy something; without activity to add (a guest,
##   the class) Board is the loud one.
## - The first steps (FirstSteps): for somebody new only; done from the feed or by what the app saw (did); a press leads
##   there; they go at × or once all are done, and stay away for a new HUD too; none in TV mode; on a phone one line.
##   They cover no other part and not the viewer's robot. While a soccer match is on, the step to play is to watch it,
##   and watching it does it. A hello on the board leaves no title behind that nobody used.
## - My activity and the match card open their panels when pressed, not when dragged over, nor by a finger that the system
##   took away.
## - The hint line (HintLine): plain words, others for a finger; a part goes once it was used, H brings all of it back;
##   after some times it stays away; none in a low window. A frame in which nothing happens reads no setting.
## - The leaderboard: there from the start on a computer until the person puts it away; a phone has a button for it; no
##   champion without a coin; none in the class, and off at the start in the office.
## - The hello button: somebody who is here comes before somebody who is away, and is loud; the button waits while the
##   first steps say hello themselves; on an upright phone it stands beside the cards, over nobody, also with a long name.
##   On a phone a short message lies over neither; held sideways, where they stand at the top with "Following …" under
##   them, the followed person stands clear of all three.
## - On an upright phone the first steps and "Following …" stand right over the bar, and the news over them: the news comes
##   and goes, they stay where they are, and the pitch is free down to them. Without them the news is over the bar.
## - A friend's challenge to padel, on an upright phone: its card takes the place of the first steps and the hint, which wait
##   until it is answered. It stays where it is while news comes and goes over it, and off the pill that leads back from
##   somebody followed or from a court. Before, it lay half over the first steps, and its button moved by 75 points and more
##   as a line of news came or went. On the other screens the steps stay beside it.
## - On a phone a long club name ends before the buttons.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_first_minute.tscn      (TEST_VERBOSE=1 prints every check)

const PackIndex := preload("res://app/office/pack_index.gd")
const SOCCER := "res://demo/soccer.json"
const PADEL := "res://demo/padel_feed.json"
const SCHOOL := "res://demo/school.json"
const OFFICE := "res://demo/feed.json"
## [name, size in points, the phone layout, held sideways, its safe area (left, top, right, bottom)]
const SCREENS := [
	["a computer", Vector2i(1600, 900), false, false, Vector4.ZERO],
	["a phone", Vector2i(412, 915), true, false, Vector4.ZERO],
	["a notched phone", Vector2i(390, 844), true, false, Vector4(0, 47, 0, 34)],
	["a small phone", Vector2i(360, 640), true, false, Vector4.ZERO],
	["a phone held sideways", Vector2i(844, 390), true, true, Vector4.ZERO],
	["a notched phone held sideways", Vector2i(852, 393), true, true, Vector4(59, 0, 59, 21)],
	["a small phone held sideways", Vector2i(640, 360), true, true, Vector4.ZERO],
	["an iPad", Vector2i(820, 1180), true, false, Vector4.ZERO],
	["an iPad held sideways", Vector2i(1180, 820), true, true, Vector4.ZERO],
	["a laptop", Vector2i(1600, 1000), false, false, Vector4.ZERO],
	["a phone's browser window", Vector2i(390, 664), true, false, Vector4.ZERO],
	["a low phone window", Vector2i(375, 553), true, false, Vector4.ZERO],
]
const TALL := 1.35      ## the viewer's robot in the checks (metres): its height, and half its width
const HALF := 0.32

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _vp: SubViewport
var _world: SportWorld
var _hud: WorldHud
var _waits := 0         ## how many of the board's threads wait on the viewer (_board_says)


func _ready() -> void:
	var only := OS.get_environment("TEST_ONLY")
	if only in ["", "soccer"]:
		await _club(SOCCER, "the soccer club", ["default", "broadcast"])
	if only in ["", "padel"]:
		await _club(PADEL, "the padel club", ["default"])
	if only in ["", "school"] and PackIndex.has_pack("school"):   # the open mirror leaves the class out
		await _class()
	if only.is_empty():
		_office()
	Layout.insets = Vector4.ZERO
	Layout.force(false)
	print("test_first_minute: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	AppQuit.quit(get_tree(), 1 if _failed > 0 else 0)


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


# --- a world with a viewer who is new ----------------------------------------------------------------------------------

## The demo feed with its viewer new here: they came today, have no activity, no score to speak of and no hello yet, and
## somebody who is here and somebody who is away came this week too.
func _newcomer(feed: String) -> void:
	_check(Feed.load_file(feed) == OK, "%s loads" % feed)
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	var me := OfficeActions.me()
	var until := Time.get_datetime_string_from_unix_time(int(Feed.now()) + 5 * 86400) + "Z"
	for p: Dictionary in snap["people"]:
		if String(p["id"]) in [me, _away(snap), _here(snap, me)]:
			p["new_until"] = until
	if snap.get("activity") is Dictionary:
		(snap["activity"] as Dictionary).erase(me)
	(snap["scores"][me] as Dictionary)["coins"] = 0
	# the clubs' life off: the warm-up by the viewer as it was (test_padel_life and test_soccer_life have the life's
	# first minute)
	if feed in [PADEL, SOCCER]:
		var f: Dictionary = snap["office"].get("features", {})
		f["idle_trips"] = false
		snap["office"]["features"] = f
	if snap.get("tasks") is Dictionary or snap.get("tasks") is Array:
		snap["tasks"] = _tasks_not_done(snap["tasks"], me)
	Feed.apply_snapshot(snap)


static func _away(snap: Dictionary) -> String:
	for p: Dictionary in snap["people"]:
		if String((snap["presence"].get(p["id"], {}) as Dictionary).get("state", "")) == "away":
			return String(p["id"])
	return ""


static func _here(snap: Dictionary, me: String) -> String:
	for p: Dictionary in snap["people"]:
		if String(p["id"]) != me and String((snap["presence"].get(p["id"], {}) as Dictionary).get("state", "")) in ["working", "around"]:
			return String(p["id"])
	return ""


## The class's tasks with nothing of the viewer's done or sent.
static func _tasks_not_done(tasks: Variant, me: String) -> Variant:
	if tasks is Dictionary:
		var out := {}
		for k: Variant in tasks:
			out[k] = _tasks_not_done(tasks[k], me)
		return out
	if tasks is Array:
		return (tasks as Array).filter(func(t: Variant) -> bool: return not (t is String and t == me)).map(
			func(t: Variant) -> Variant: return _tasks_not_done(t, me))
	return tasks


## Opens the feed's world with its HUD in a viewport of its own, everyone in and in their place.
func _open(what: String) -> bool:
	AppSettings.set_value("hud", FirstSteps.KEPT, {})
	AppSettings.set_value("hud", HintLine.KEPT, {})
	AppSettings.set_value("hud", "leaderboard", null)   # not set
	AppSettings.set_value("hud", "greeted", [])
	Layout.insets = Vector4.ZERO
	Layout.force(false)
	Bench.args["no-intro"] = ""   # nobody drops in from above
	_vp = SubViewport.new()
	_vp.size = Vector2i(1600, 900)
	add_child(_vp)
	_world = WorldTheme.instantiate(Feed.office()) as SportWorld
	_vp.add_child(_world)
	var ready := await _until(func() -> bool: return _world.is_crowd_ready(), 90.0)
	_check(ready, "%s: everyone is in" % what)
	_hud = WorldTheme.hud(Feed.office()) as WorldHud
	_hud.office = _world
	_vp.add_child(_hud)
	_hud.set_board(BoardState.new(_board_says))   # a server's world has one: its button stands in the bar
	_world.camera_rig._intro = 0.0
	_world.camera_rig._hold = true   # no sway
	var early := {}   # what shows over the picture beside the world's name at the start
	var names := {}
	await _frames(2)
	while _hud.starting():
		early[_hud._hello_btn.is_visible_in_tree()] = true
		names[_world.pills.shown_rects().size()] = true
		await _frames(1)
	_check(_hud.first.wanted and early == {false: true}, "%s: no hello button comes at the start and goes again as the first steps come (%s)" % [what, early])
	_check(names == {0: true}, "%s: nobody's name under the world's at the start (%s)" % [what, names])
	_check(await _until(func() -> bool: return _world.pills.modulate.a == 1.0 and not _world.pills.shown_rects().is_empty(), 5.0),
		"%s: then the people's names come" % what)
	await _frames(3)
	return ready


## The world's board (BoardState.send), as a server's: each answer comes a moment later; `_waits` threads wait on the
## viewer.
func _board_says(_method: int, path: String, _body: Variant) -> Dictionary:
	await _frames(2)
	var threads := range(_waits).map(func(i: int) -> Dictionary: return {"id": "t%d" % i, "title": "A question"})
	return {"ok": true, "status": 200, "code": "", "message": "", "retry_s": 0, "data": {"threads": threads, "next": null}
		if path.contains("waiting") else {"me": {"id": OfficeActions.me(), "kind": "person"}, "can_read": true, "people": []}}


func _close() -> void:
	_vp.queue_free()
	_vp = null
	_world = null
	_hud = null
	Bench.args.erase("no-intro")
	await _frames(3)


## The screen's size and layout, the camera at its view's end.
func _screen(sc: Array) -> void:
	_vp.size = sc[1]
	Layout.insets = sc[4]
	Layout.force(sc[2], sc[3])
	await _still()


func _still() -> void:
	var rig := _world.camera_rig as WorldCamera
	for i in 4:
		await get_tree().process_frame
		rig._dir = rig._dir_goal
		rig.camera.fov = rig._fov_goal
		rig._place(0.0)
	await _frames(1)


## Closes the open panel, and waits until it is gone: while it closes it still covers the screen.
func _shut() -> void:
	var id := _hud._panel.get_instance_id() if _hud._panel != null else 0
	_hud.close_panel()
	await _until(func() -> bool: return not is_instance_id_valid(id), 5.0)
	await _frames(1)


## A press of the mouse from `at` to `to` (the same place: a click); `canceled`: its end says that the system took it away.
func _press(at: Vector2, to := Vector2.INF, canceled := false) -> void:
	for e: Array in [[true, at], [false, to if to != Vector2.INF else at]]:
		var b := InputEventMouseButton.new()
		b.button_index = MOUSE_BUTTON_LEFT
		b.pressed = e[0]
		b.canceled = canceled and not e[0]
		b.position = e[1]
		b.global_position = e[1]
		b.button_mask = MOUSE_BUTTON_MASK_LEFT if e[0] else 0
		_vp.push_input(b, true)
		await _frames(1)
	await _frames(2)


# --- the clubs -----------------------------------------------------------------------------------------------------------

func _club(feed: String, what: String, views: Array) -> void:
	_newcomer(feed)
	if await _open(what):
		_where_i_stand(what)
		_faces(what)
		_my_name(what)
		await _in_sight(what, views)
		await _welcome(what)
		await _quiet(what)
		await _bar(what)
		await _club_name(what)
		await _hints(what)
		await _first_steps(what)
		await _cards(what)
		await _leaderboard(what)
		await _hello(what)
	await _close()


## The viewer's place, in each view.
func _where_i_stand(what: String) -> void:
	var me := OfficeActions.me()
	var crowd := _world.crowd
	var places := _world.front_places()
	if crowd.place_of(me) == "held":   # the demo's live match has them
		crowd.release([me])
		(_world.characters[me] as OfficeCharacter).global_position = places["default"]
		crowd._walking.erase(me)
		crowd._settle(me)
	var c: OfficeCharacter = _world.characters[me]
	_check(crowd.place_of(me) == "front" and c.global_position.distance_to(places["default"]) < 0.05,
		"%s: the viewer stands in their own place (%s, %s)" % [what, crowd.place_of(me), c.global_position])
	_check(absf(angle_difference(c.face_dir, (_world.camera_rig as WorldCamera).side())) < 0.01, "%s: and looks to the camera" % what)
	_check(_world.route(places["default"], places.get("broadcast", places["default"])).size() > 0, "%s: a way between the views' places" % what)
	# nobody who could stand elsewhere stands where the viewer's name would cover them
	for id: String in _world.characters:
		if crowd.place_of(id) in ["warmup", "clubhouse"]:
			var at: Vector3 = crowd._spot[id]["position"]
			_check(places.values().all(func(p: Vector3) -> bool: return p.distance_to(at) >= 2.0), "%s: %s stands clear of the viewer's place (%s)" % [what, id, at])


## Most people on their feet look to the camera's side, and only those. Who is out on a jog just now counts by the place
## they come back to: without them it was down to chance who was left.
func _faces(what: String) -> void:
	var crowd := _world.crowd
	var side := (_world.camera_rig as WorldCamera).side()
	var seen := 0
	var all := 0
	for id: String in _world.characters:
		if crowd.place_of(id) in ["warmup", "clubhouse"] and String(crowd._spot[id]["pose"]) == "stand":
			all += 1
			if absf(angle_difference(crowd._facing(id), side)) < 0.4:
				seen += 1
	_check(all >= 3 and seen * 2 >= all, "%s: most of the people on their feet show their faces (%d of %d)" % [what, seen, all])


func _my_name(what: String) -> void:
	_world.pills.refresh()
	var me := OfficeActions.me()
	var pills := _world.pills._pills
	var mine: Dictionary = pills[me]
	_check((mine["name"] as Label).text.ends_with("(you)") and (mine["root"] as Control).get_index() == _world.pills.get_child_count() - 1,
		"%s: the viewer's own name says so, over the others (%s)" % [what, (mine["name"] as Label).text])
	_check(pills.keys().all(func(id: String) -> bool: return id == me or not (pills[id]["name"] as Label).text.contains("(you)")),
		"%s: nobody else's does" % what)


## On each screen, in each view that has a place for the viewer: their robot is in sight.
func _in_sight(what: String, views: Array) -> void:
	var cam := _world.camera_rig as WorldCamera
	var tris := _ground()
	var me := OfficeActions.me()
	for v: String in views:
		cam.view(v)
		await _frames(1)
		_check((_world.crowd._spot[me]["position"] as Vector3).is_equal_approx(_world.front_places()[v]),
			"%s: the viewer comes along as only the view changes (%s)" % [what, v])
		for sc: Array in SCREENS:
			await _screen(sc)
			await _until(func() -> bool: return _hud.first.visible and _hud.first.modulate.a > 0.99, 3.0)
			_hud._help.modulate.a = 1.0   # the hint line too, however long the checks take
			var name := "%s, %s, on %s" % [what, v, sc[0]]
			var place: Vector3 = _world.front_places()[v]
			_check((_world.crowd._spot[me]["position"] as Vector3).is_equal_approx(place), "%s: the viewer's place is the one for it" % name)
			(_world.characters[me] as OfficeCharacter).global_position = place   # their way there is long
			await _still()   # their name is over them there
			var at := _robot(cam.camera, place)
			_check(Rect2(Vector2.ZERO, Vector2(sc[1])).encloses(at), "%s: the viewer's robot is in the picture (%s)" % [name, at])
			var before := _before(cam.camera.global_position, place, tris)
			_check(float(before[0]) < 0.03, "%s: nothing of the ground stands before it (%d %%: %s)" % [name, roundi(100.0 * float(before[0])), before[1]])
			var over := _parts().filter(func(p: Array) -> bool: return (p[0] as Rect2).intersects(at))
			_check(over.is_empty(), "%s: no card or button over it (%s; it is at %s)" % [name, over, at])
			var most := ["", 0.0]
			for id: String in _world.pills._pills:
				var pill := _world.pills._pills[id]["root"] as Control
				if id != me and pill.is_visible_in_tree() and not _world.crowd._walking.has(id):   # who runs by is gone in a moment
					var share := pill.get_global_rect().intersection(at).get_area() / at.get_area()
					if share > float(most[1]):
						most = [id, share]
			_check(float(most[1]) < 0.25, "%s: no other's name over more than a little of it (%s: %d %%)" % [name, most[0], roundi(100.0 * float(most[1]))])
	cam.view("stands" if cam.views.has("stands") else "default")
	await _frames(1)
	_check((_world.crowd._spot[me]["position"] as Vector3).is_equal_approx(_world.front_places()[views.back()]),
		"%s: in a view without a place of its own they stay where they are" % what)
	cam.view("default")
	(_world.characters[me] as OfficeCharacter).global_position = _world.front_places()["default"]
	await _screen(SCREENS[0])


## The viewer's robot on the screen when it stands at `place`.
func _robot(camera: Camera3D, place: Vector3) -> Rect2:
	var side := camera.global_basis.x * HALF
	var at := Rect2(camera.unproject_position(place), Vector2.ZERO)
	for p: Vector3 in [place + side, place - side, place + side + Vector3(0, TALL, 0), place - side + Vector3(0, TALL, 0)]:
		at = at.expand(camera.unproject_position(p))
	return at


## Who stands under this box on the screen, or has their name there. Not who plays the club's match (the crowd holds
## them: the padel demo's live match), nor who walks (back from it, say): they run on the court or walk past, their name
## with them, and are gone in a moment.
func _over_people(at: Rect2) -> PackedStringArray:
	var out := PackedStringArray()
	for id: String in _world.characters:
		if _world.crowd.place_of(id) == "held" or _world.crowd._walking.has(id):
			continue
		var place := (_world.characters[id] as Node3D).global_position
		var pill := _world.pills._pills[id]["root"] as Control
		if not _world.camera_rig.camera.is_position_behind(place) and _robot(_world.camera_rig.camera, place).intersects(at) \
				or pill.is_visible_in_tree() and pill.get_global_rect().intersects(at):
			out.append(id)
	return out


## The HUD's parts in sight now: [rect, name].
func _parts() -> Array:
	var out := []
	for n: Node in _hud.root.find_children("*", "PanelContainer", true, false) + _hud.root.find_children("*", "BaseButton", true, false):
		var c := n as Control
		if c.is_visible_in_tree() and c.modulate.a > 0.5 and c.size.x > 8.0 and c.size.y > 8.0:
			out.append([c.get_global_rect(), c.name])
	return out


## The ground's meshes, for a line of sight: [TriangleMesh, the world's frame to the mesh's, its box in the world].
func _ground() -> Array:
	var out := []
	for n: Node in _world.find_children("*", "MeshInstance3D", true, false):
		var m := n as MeshInstance3D
		if _world.people_root.is_ancestor_of(m) or m.mesh == null or not m.is_visible_in_tree():
			continue
		var tris := m.mesh.generate_triangle_mesh()
		if tris != null:
			out.append([tris, m.global_transform.affine_inverse(), (m.global_transform * m.mesh.get_aabb()).grow(0.01), String(m.name)])
	return out


## How much of the robot at `place` the ground hides from the camera, and what does: [the share, names]. Lines of sight to
## 9 x 14 points of it: a lamp's pole before its face counts too.
func _before(eye: Vector3, place: Vector3, tris: Array) -> Array:
	var side := (place - eye).cross(Vector3.UP).normalized()
	var near := tris.filter(func(t: Array) -> bool: return (t[2] as AABB).grow(0.5).intersects_segment(eye, place + Vector3(0, 0.7, 0)) != null)
	var hidden := 0
	var by := {}
	for i in 9:
		for k in 14:
			var p := place + side * lerpf(-0.28, 0.28, (i + 0.5) / 9.0) + Vector3(0, lerpf(0.08, 1.3, (k + 0.5) / 14.0), 0)
			for t: Array in near:
				if (t[2] as AABB).intersects_segment(eye, p) != null and not (t[0] as TriangleMesh).intersect_segment(
						(t[1] as Transform3D) * eye, (t[1] as Transform3D) * p).is_empty():
					hidden += 1
					by[t[3]] = true
					break
	return [hidden / 126.0, ", ".join(PackedStringArray(by.keys()))]


## Somebody new is greeted, by the HUD as their first steps come: the nearest three wave, and the viewer waves back. With
## the people at the clubhouse busy these are the warm-up's: bots are among them, and each was just about to do something
## of their own (a run took one away before their wave).
func _welcome(what: String) -> void:
	var me := OfficeActions.me()
	_check(_hud._welcomed, "%s: the first steps came, and the people near the viewer greeted them" % what)
	var crowd := _world.crowd
	for id: String in _world.characters:
		crowd._beat_in[id] = 60.0
	await _until(func() -> bool: return crowd._walking.is_empty(), 12.0)
	var busy: Array = _world.characters.keys().filter(func(id: String) -> bool: return crowd._place.get(id, "") == "clubhouse")
	for id: String in busy:
		crowd._held[id] = true
	var here := (_world.characters[me] as OfficeCharacter).global_position
	var near: Array = _world.characters.keys().filter(func(id: String) -> bool:
		return id != me and not (_world.characters[id] as OfficeCharacter).asleep and not crowd._held.has(id) and not crowd._is_gone(id))
	near.sort_custom(func(a: String, b: String) -> bool:
		return (_world.characters[a] as OfficeCharacter).global_position.distance_to(here) < (_world.characters[b] as OfficeCharacter).global_position.distance_to(here))
	near.resize(mini(near.size(), 3))
	var waved := {}
	var said := []
	for id: String in _world.characters:
		var c: OfficeCharacter = _world.characters[id]
		c.stop_act()
		c.said.connect(func(t: String, _s: float) -> void: said.append([id, t]))
	for id: String in near:
		crowd._beat_in[id] = 0.4
	_hud._welcomed = false
	_hud.first.visible = false   # it comes again
	await _until(func() -> bool:
		for id: String in _world.characters:
			if (_world.characters[id] as OfficeCharacter).act == "wave":
				waved[id] = true
		return waved.has(me) and waved.size() > near.size(), 6.0)
	_check(_hud.first.visible and near.size() >= 2 and waved.size() == near.size() + 1 and waved.has_all(near + [me]),
		"%s: the nearest wave, and the viewer waves back (%s; near: %s)" % [what, waved.keys(), near])
	var hi := said.filter(func(s: Array) -> bool: return String(s[1]).begins_with("Hi "))
	var bots := near.filter(func(id: String) -> bool: return id.begins_with("bot:"))
	_check(hi.size() == 1 and not bots.is_empty() and hi[0][0] == bots[0], "%s: one bot among them says hi, nobody else (%s)" % [what, hi])
	for id: String in busy:
		crowd._held.erase(id)


## While nothing happens the HUD reads no setting: each read loads the settings' file.
func _quiet(what: String) -> void:
	await _frames(5)
	var before := AppSettings.reads
	await _frames(60)
	_check(AppSettings.reads == before, "%s: 60 frames in which nothing happens read no setting (%d)" % [what, AppSettings.reads - before])


# --- the lower bar -------------------------------------------------------------------------------------------------------

func _bar_buttons() -> Array[Button]:
	var out: Array[Button] = []
	for c in _hud._bottom_right.get_children():
		if c is Button and (c as Button).visible:
			out.append(c)
	return out


func _bar(what: String) -> void:
	for sc: Array in SCREENS:
		await _screen(sc)
		var name := "%s, the bar on %s" % [what, sc[0]]
		var plate := _hud._bottom_plate.get_global_rect()
		var ins: Vector4 = sc[4]
		var free := Rect2(Vector2(ins.x, ins.y), Vector2(sc[1]) - Vector2(ins.x + ins.z, ins.y + ins.w))
		_check(free.encloses(plate), "%s: all of it fits (%s)" % [name, plate])
		var all := _bar_buttons()
		_check(all[0] == _hud.bar.main and all[0].theme_type_variation == "Mint"
			and all.filter(func(b: Button) -> bool: return b.theme_type_variation == "Mint").size() == 1,
			"%s: Add activity is its first button and the loud one (%s)" % [name, all.map(func(b: Button) -> String: return b.name)])
		_check(all.size() == (5 if _hud._view_btn.visible else 4), "%s: with the view, Board, Shop and Clap (%d)" % [name, all.size()])
		_beside(name)
		for b in all:
			_check(b.size.x >= b.get_combined_minimum_size().x - 0.5 and (not sc[2] or b.size.x >= 44.0 and b.size.y >= 44.0),
				"%s: %s has the room it needs (%s)" % [name, b.name, b.size])
			var face := b.get_node_or_null("Face") as BarFace
			if face != null and face.visible:
				_check(face._word.get_combined_minimum_size().x <= b.size.x, "%s: %s's word fits (%s)" % [name, b.name, b.size])
		if sc[2] and not sc[3] and sc[1].x < 600:
			_check(is_equal_approx(plate.position.x, ins.x + 8.0) and is_equal_approx(plate.end.x, sc[1].x - ins.z - 8.0),
				"%s: it goes from edge to edge (%s)" % [name, plate])
		# the board's count comes, and goes again; each time a long line of news keeps clear of the bar
		for waits: int in [12, 0]:
			_waits = waits
			await _hud.board.load_info()
			await _hud.board.count()
			_hud.ticker.add_line("3 min", Words.GAME_MASTER, "Dana completed Show the proof: 1 approved proof, and more words", "+25 🪙", Color.WHITE)
			await _frames(2)
			var now := "%s, with %d threads that wait" % [name, waits]
			plate = _hud._bottom_plate.get_global_rect()
			_check(_hud.board.count_text() == ("12" if waits > 0 else "") and free.encloses(plate), "%s: all of it fits (%s)" % [now, plate])
			_beside(now)
			var news := _hud.ticker.get_global_rect()
			_check(free.encloses(news) and not news.grow(7.0).intersects(plate), "%s: the news keeps clear of it (%s, %s)" % [now, news, plate])
			_check(sc[2] or absf(news.get_center().x - sc[1].x / 2.0) < 1.5 and not news.intersects(_hud._help.get_global_rect()),
				"%s: and stands in the middle, clear of the help line (%s, %s)" % [now, news, _hud._help.get_global_rect()])
			for c in _hud.ticker.get_children():
				c.free()
	await _screen(SCREENS[0])
	# Shop is loud while the viewer can buy something, and quiet when they have what they can pay for or no coins
	_check(_hud._shop_btn.theme_type_variation == "" and not ShopPanel.can_buy(), "%s: without coins Shop is quiet" % what)
	_coins(1000)
	await _frames(2)
	_check(_hud._shop_btn.theme_type_variation == "Amber" and ShopPanel.can_buy(), "%s: with coins for something it is loud" % what)
	_coins(0)
	# a guest adds no activity
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	var mine: Dictionary = snap["viewer"]
	snap["viewer"] = {}
	Feed.apply_snapshot(snap)
	await _frames(2)
	_check(not _hud.bar.main.visible and not _hud.first.wanted, "%s: a guest has no Add activity and no first steps" % what)
	snap = Feed.snapshot.duplicate(true)
	snap["viewer"] = mine
	Feed.apply_snapshot(snap)
	await _frames(2)
	# the button opens the way that fits: no health app here, so a photo
	_hud.bar.main.pressed.emit()
	await _frames(2)
	var form := _hud._panel as ProofPanel
	_check(_hud.panel_kind() == "proof" and form != null and _hud.bar.main.text.ends_with("Add activity") and form.title.ends_with("Add activity"),
		"%s: Add activity opens a form with the same words (%s, \"%s\")" % [what, _hud.panel_kind(), form.title if form != null else ""])
	await _shut()


## The bar's buttons stand beside each other, each inside the bar and over no other one.
func _beside(name: String) -> void:
	var plate := _hud._bottom_plate.get_global_rect()
	var end := plate.position.x
	for b in _bar_buttons():
		var at := b.get_global_rect()
		_check(at.position.x >= end - 0.5 and plate.encloses(at), "%s: %s has its own place (%s; the one before ends at %.1f)" % [name, b.name, at, end])
		end = at.end.x


## On a phone a long club name ends before what is at its right, and a part of it is there.
func _club_name(what: String) -> void:
	var before: Dictionary = Feed.snapshot.duplicate(true)
	var long := before.duplicate(true)
	long["office"]["name"] = "The Riverside Example Club of the Old Harbour"
	Feed.apply_snapshot(long)
	for sc: Array in SCREENS:
		if not sc[2]:
			continue
		await _screen(sc)
		var mark := (_hud._top_left.get_child(0) as Control).get_global_rect()
		var end := minf(_hud._ranks_btn.get_global_rect().position.x, _hud._menu_btn.get_global_rect().position.x)
		_check(_hud._mark_name.text.begins_with("The Riverside") and mark.end.x <= (sc[1].x * 0.3 if sc[3] else end) + 1.0 and _shows(_hud._mark_name) > 0.15,
			"%s, a long name on %s: it ends before the buttons (%s, %d %% of it)" % [what, sc[0], mark, roundi(100.0 * _shows(_hud._mark_name))])
	Feed.apply_snapshot(before)
	await _screen(SCREENS[0])


func _coins(n: int) -> void:
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	(snap["scores"][OfficeActions.me()] as Dictionary)["coins"] = n
	Feed.apply_snapshot(snap)


# --- the first steps -------------------------------------------------------------------------------------------------------

func _steps() -> Array:
	return _hud.first.steps.map(func(s: Dictionary) -> Array: return [s["id"], s["done"]])


## How much of a label's text has room in it (1.0: all of it).
static func _shows(l: Label) -> float:
	var need := l.get_theme_font("font").get_string_size(l.text, HORIZONTAL_ALIGNMENT_LEFT, -1, l.get_theme_font_size("font_size")).x
	return minf(1.0, (l.size.x + 1.0) / need)


## The first steps on these screens: in the picture, the right form, over nothing else, each word and row as it needs.
func _steps_fit(what: String, screens: Array) -> void:
	for sc: Array in screens:
		await _screen(sc)
		var name := "%s, the first steps on %s" % [what, sc[0]]
		var at := _hud.first.get_global_rect()
		_check(_hud.first.visible and Rect2(Vector2.ZERO, Vector2(sc[1])).encloses(at), "%s: in the picture (%s)" % [name, at])
		var short: bool = sc[2] and mini((sc[1] as Vector2i).x, (sc[1] as Vector2i).y) < 600
		_check(_hud.first._v.vertical != short and (not short or at.size.y <= 54.0), "%s: %s (%s)" % [name, "one line" if short else "three rows", at])
		var under := _parts().filter(func(p: Array) -> bool:
			return not (p[1] as String).begins_with("Step_") and not p[1] in ["FirstSteps", "Close"] and (p[0] as Rect2).intersects(at.grow(-1.0)))
		_check(under.is_empty(), "%s: over no other part (%s)" % [name, under])
		_check(not at.intersects(_hud.ticker.reserved_rect()), "%s: and not over the ticker" % name)
		_check(not _hud._hello_btn.visible, "%s: the hello button waits: the first step says it" % name)
		for id: String in _hud.first._rows:
			var row := _hud.first._rows[id]["row"] as Button
			if row.visible:
				_check(not sc[2] or row.size.y >= 44.0, "%s: a finger finds the row (%s)" % [name, row.size])
				var text := _hud.first._rows[id]["text"] as Label
				var cut := text.text_overrun_behavior != TextServer.OVERRUN_NO_TRIMMING
				_check(_shows(text) >= 1.0 or cut and _shows(text) > 0.3 and text.size.x > 60.0,
					"%s: its words are there: '%s' (%d %% of them%s)" % [name, text.text, roundi(100.0 * _shows(text)), ", cut" if cut else ""])


func _first_steps(what: String) -> void:
	var me := OfficeActions.me()
	var padel := WorldWords.sport() == "padel"
	await _frames(2)
	_check(_hud.first.visible and _steps() == [["hello", false], ["activity", false], ["play", false]],
		"%s: three first steps for somebody new (%s)" % [what, _steps()])
	var say := _hud.first.steps.map(func(s: Dictionary) -> String: return s["text"])
	_check(String(say[0]).begins_with("Say hello to ") and say[1] == "Add your first activity"
		and say[2] == ("Play a game on court 2" if padel else "Play a practice match"), "%s: in plain words (%s)" % [what, say])
	await _steps_fit(what, SCREENS)
	# a very long name ends in … on a phone's one line, which keeps off what stands beside it
	var people: Dictionary = Feed.snapshot.duplicate(true)
	var long := people.duplicate(true)
	for p: Dictionary in long["people"]:
		if String(p["id"]) == _hud._hello_for:
			p["name"] = "Maximiliana-Alexandrina-Constantina Example"
	Feed.apply_snapshot(long)
	await _frames(2)
	_check(String(_hud.first.steps[0]["text"]).contains("Constantina"), "%s: a hello to somebody with a very long name (%s)" % [what, _hud.first.steps[0]["text"]])
	await _steps_fit(what + " (a long name)", SCREENS.slice(1, 7))
	Feed.apply_snapshot(people)
	await _frames(2)
	await _screen(SCREENS[0])
	# a press leads there
	var opens := {"hello": "hello", "activity": "proof", "play": "padel" if padel else "match"}
	for id: String in opens:
		await _press((_hud.first._rows[id]["row"] as Control).get_global_rect().get_center())
		_check(_hud.panel_kind() == opens[id], "%s: the step %s opens %s (%s)" % [what, id, opens[id], _hud.panel_kind()])
		await _shut()
	if not padel:
		await _match_is_on(what)
	await _next_hello(what)
	await _alone(what)
	# TV mode has none
	_hud.set_tv(true)
	await _frames(2)
	_check(not _hud.first.visible, "%s: TV mode shows no first steps" % what)
	_hud.set_tv(false)
	await _frames(2)
	_check(_hud.first.visible, "%s: and they are back after it" % what)
	# done: the app saw it, or the feed says it
	FirstSteps.did("play")
	FirstSteps.did("hello")
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	snap["activity"][me] = {"today": {"minutes": 30}, "week": {"minutes": 30, "active_days": 1}, "streak": {"days": 1, "weeks": 0}}
	Feed.apply_snapshot(snap)
	await _frames(2)
	_check(_steps() == [["hello", true], ["activity", true], ["play", true]] and _hud.first._head.text == "ALL DONE" and _hud.first.visible,
		"%s: all done: the card says so (%s, %s)" % [what, _steps(), _hud.first._head.text])
	_check(_hud.first._left > 0.0, "%s: it shows that for a moment" % what)
	_hud.first._left = minf(_hud.first._left, 0.1)
	_check(await _until(func() -> bool: return not _hud.first.visible, 3.0), "%s: and then it goes" % what)
	(snap["activity"] as Dictionary).erase(me)
	Feed.apply_snapshot(snap.duplicate(true))
	await _frames(3)
	_check(not _hud.first.visible and not _hud.first.wanted, "%s: it does not come back" % what)
	# the last one done while the card is away (TV mode): it says so as it is back
	await _again()
	FirstSteps.did("hello")
	FirstSteps.did("activity")
	_hud.set_tv(true)
	await _frames(2)
	FirstSteps.did("play")
	await _frames(2)
	_check(not _hud.first.visible and _hud.first.wanted, "%s: the last step done in TV mode, where the card waits" % what)
	_hud.set_tv(false)
	await _frames(2)
	_check(_hud.first.visible and _hud.first._head.text == "ALL DONE", "%s: the card says so after it (%s)" % [what, _hud.first._head.text])
	# a TV has no Add activity: hello and play done there end nothing
	_hud.first.put_away()
	await _until(func() -> bool: return not _hud.first.visible, 3.0)
	await _again()
	_hud.set_tv(true)
	await _frames(2)
	FirstSteps.did("hello")
	FirstSteps.did("play")
	await _frames(2)
	_check(_hud.first._left < 0.0, "%s: hello and play done in TV mode: the card does not count down" % what)
	_hud.set_tv(false)
	await _frames(2)
	_check(_hud.first.visible and _steps() == [["hello", true], ["activity", false], ["play", true]], "%s: and the activity is still to do (%s)" % [what, _steps()])
	# × puts it away for good, for the next HUD too
	_hud.first.put_away()
	await _until(func() -> bool: return not _hud.first.visible, 3.0)
	await _again()
	await _press(_hud.first._x.get_global_rect().get_center())
	_check(await _until(func() -> bool: return not _hud.first.visible, 3.0), "%s: × puts them away" % what)
	var other := WorldTheme.hud(Feed.office()) as WorldHud
	_vp.add_child(other)
	await _frames(3)
	_check(not other.first.visible and not other.first.wanted, "%s: also for the HUD of the next visit" % what)
	other.queue_free()
	await _frames(2)
	FirstSteps.current = _hud.first
	# somebody who is here for long has none
	AppSettings.set_value("hud", FirstSteps.KEPT, {})
	snap = Feed.snapshot.duplicate(true)
	for p: Dictionary in snap["people"]:
		if String(p["id"]) == me:
			p.erase("new_until")
	Feed.apply_snapshot(snap)
	await _frames(3)
	_check(not _hud.first.visible and not _hud.first.wanted, "%s: none for somebody who is not new" % what)


## The card is there again, with all its steps to do.
func _again() -> void:
	AppSettings.set_value("hud", FirstSteps.KEPT, {})
	_hud.refresh()
	await _until(func() -> bool: return _hud.first.visible and not _hud.first._going, 3.0)


## While a match is on nobody can practise: the step is to watch it. The match card, its panel and the step itself ask for
## the watch by the same signal; a match that is over is no step. Somebody who played keeps that.
func _match_is_on(what: String) -> void:
	var before: Dictionary = Feed.snapshot.duplicate(true)
	var on := before.duplicate(true)
	var world: Dictionary = on["matches"]["world"]
	var m: Dictionary = (world["played"][0] as Dictionary).duplicate(true)
	for k: String in ["score", "winner", "best", "rewards", "ends_at"]:
		m.erase(k)
	m.merge({"id": "now_1", "kind": "now", "state": "live", "at": Time.get_datetime_string_from_unix_time(int(Feed.now()) - 20) + "Z"}, true)
	world["live"] = m
	var asked := []
	_hud.soccer_requested.connect(func(o: Dictionary) -> void: asked.append(o))
	Feed.apply_snapshot(on.duplicate(true))
	await _frames(2)
	var says := func() -> Array: return [_hud.first.steps[2]["text"], _hud.first.steps[2]["done"]]
	_check(says.call() == ["Watch the match", false], "%s, a match is on: the step to play is to watch it (%s)" % [what, says.call()])
	await _press((_hud.first._rows["play"]["row"] as Control).get_global_rect().get_center())
	_check(asked == [{"id": "now_1", "live": true}] and _hud.panel_kind().is_empty(), "%s: a press on it opens the watch (%s)" % [what, asked])
	_check(says.call() == ["Watch the match", true], "%s: and that does it (%s)" % [what, says.call()])
	Feed.apply_snapshot(before.duplicate(true))
	await _frames(2)
	_check(says.call() == ["Watch the match", true], "%s: it says so after the match too (%s)" % [what, says.call()])
	# from its panel
	await _again()
	_check(says.call() == ["Play a practice match", false], "%s: no match is on: a practice (%s)" % [what, says.call()])
	_hud.open_panel("match")
	await _frames(2)
	(_hud._panel.find_child("Watch", true, false) as Button).pressed.emit()
	_check(asked.back()["live"] == false and says.call()[1] == false, "%s: to watch a match that is over is not the step (%s)" % [what, asked.back()])
	Feed.apply_snapshot(on.duplicate(true))
	await _frames(2)
	(_hud._panel.find_child("Watch", true, false) as Button).pressed.emit()
	_check(asked.back() == {"id": "now_1", "live": true} and says.call() == ["Watch the match", true],
		"%s: the match's panel: Watch live does the step (%s, %s)" % [what, asked.back(), says.call()])
	await _shut()
	# somebody who played
	await _again()
	FirstSteps.did("play")
	_hud.soccer_requested.emit({"id": "now_1", "live": true})
	_check(says.call() == ["Play a practice match", true], "%s: who played has played (%s)" % [what, says.call()])
	Feed.apply_snapshot(before)
	await _again()


## After the first hello the button is there again for the next new person, beside the other steps. With nobody left to
## greet the step is a hello on the board, whose title goes again when nobody used it.
func _next_hello(what: String) -> void:
	var here := _here(Feed.snapshot, OfficeActions.me())
	var away := _away(Feed.snapshot)
	FirstSteps.did("hello")
	AppSettings.set_value("hud", "greeted", [here])
	_hud.refresh()
	for sc: Array in SCREENS:
		await _screen(sc)
		var at := _hud._hello_btn.get_global_rect()
		var me := _robot(_world.camera_rig.camera, _world.front_places()["default"])
		_check(_hud.first.visible and _hud._hello_btn.visible and _hud._hello_for == away, "%s, after the first hello, on %s: the button for the next one (%s)"
			% [what, sc[0], _hud._hello_for])
		var under := _parts().filter(func(p: Array) -> bool: return p[1] != _hud._hello_btn.name and (p[0] as Rect2).intersects(at.grow(-1.0)))
		_check(Rect2(Vector2.ZERO, Vector2(sc[1])).encloses(at) and under.is_empty() and not at.intersects(me),
			"%s, on %s: in the picture, over nothing and not over the viewer's robot (%s; %s; %s)" % [what, sc[0], at, under, me])
		if sc[2] and not sc[3]:
			_check(_over_people(at).is_empty() and at.size.y >= 44.0, "%s, on %s: and over nobody else, nor over a name (%s; %s)"
				% [what, sc[0], ", ".join(_over_people(at)), at])
			var short := _hud._hello_btn.text
			var who := Feed.person(away)
			var name := String(who["name"])
			who["name"] = "Maximiliana Alexandrina"
			_hud._show_hello()
			await _frames(3)
			var long := _hud._hello_btn.get_global_rect()
			under = _parts().filter(func(p: Array) -> bool: return p[1] != _hud._hello_btn.name and (p[0] as Rect2).intersects(long.grow(-1.0)))
			_check(_hud._hello_btn.text != short and Rect2(Vector2.ZERO, Vector2(sc[1])).encloses(long) and under.is_empty(),
				"%s, on %s: with a long name too (%s; %s; '%s')" % [what, sc[0], long, under, _hud._hello_btn.text])
			# a name that leaves room for "Hello, …" only: the button fits each time that it is drawn anew
			who["name"] = "Valentina"
			for k in 3:
				_hud._show_hello()
				await _frames(3)
				var mid := _hud._hello_btn.get_global_rect()
				_check(Rect2(Vector2.ZERO, Vector2(sc[1])).encloses(mid), "%s, on %s: drawn again, round %d, '%s' is on the screen (%s)"
					% [what, sc[0], k, _hud._hello_btn.text, mid])
			who["name"] = name
			_hud._show_hello()
			await _frames(3)
			_check(_hud._hello_btn.get_global_rect().is_equal_approx(at) and _hud._hello_btn.text == short, "%s, on %s: and as it was (%s)"
				% [what, sc[0], _hud._hello_btn.get_global_rect()])
		if sc[2]:
			_hud.toast("👏  Clap")
			await _frames(3)
			var said := (_hud.toasts.get_child(0) as Control).get_global_rect()
			_check(Rect2(Vector2.ZERO, Vector2(sc[1])).encloses(said) and not said.intersects(at) and not said.intersects(_hud.first.get_global_rect()),
				"%s, on %s: a short message lies over neither the button nor the first steps (%s; %s; %s)" % [what, sc[0], said, at, _hud.first.get_global_rect()])
			_hud.toasts.get_child(0).free()
	await _clear_of_the_pills(what, here)
	await _over_the_bar(what, here)
	await _challenged(what, here)
	AppSettings.set_value("hud", "greeted", [here, away])
	await _again()
	_check(_hud.first.steps[0]["text"] == "Say hello on the board", "%s: with nobody left to greet, the board (%s)" % [what, _hud.first.steps[0]["text"]])
	await _hud.board.load_info()
	for words: String in ["", "I am Ana."]:
		await _press((_hud.first._rows["hello"]["row"] as Control).get_global_rect().get_center())
		await _frames(5)
		_check(_hud.panel_kind() == "board" and _hud.board.draft_title == "Hello! 👋", "%s: a new thread with a hello (%s, '%s')"
			% [what, _hud.panel_kind(), _hud.board.draft_title])
		_hud.board.draft_body = words
		await _shut()
		_check(_hud.board.draft_title == ("" if words.is_empty() else "Hello! 👋"), "%s: closed with '%s' in it, the draft's title is '%s'"
			% [what, words, _hud.board.draft_title])
	_hud.board.draft_title = ""
	_hud.board.draft_body = ""
	AppSettings.set_value("hud", "greeted", [])
	await _again()


## The bottom of an upright phone, from the bar up: "Following …", the first steps, the hint, the news. What comes and goes
## there moves none of the parts under it.
func _over_the_bar(what: String, who: String) -> void:
	var rig := _world.camera_rig as WorldCamera
	var hints := 0
	_hud.hints.toggle()
	for sc: Array in SCREENS.filter(func(s: Array) -> bool: return s[2] and not s[3] and (s[1] as Vector2i).x < 600):
		await _screen(sc)
		var name := "%s, on %s" % [what, sc[0]]
		var bar := _hud._bottom_plate.get_global_rect()
		var line := _hud.first.get_global_rect()
		_check(_hud.first.visible and absf(bar.position.y - line.end.y - 8.0) < 2.0, "%s: the first steps stand right over the bar (%s, %s)" % [name, line, bar])
		for i in 2:
			_hud.ticker.add_line("LIVE", who, "90 min of soccer, Sunday", "+5 🪙", Color.WHITE)
		await _frames(4)
		var news := _hud.ticker.reserved_rect()
		_check(_hud.first.get_global_rect().is_equal_approx(line) and _hud.ticker.get_child_count() == 2, "%s: they stay there as news comes (%s, not %s)"
			% [name, _hud.first.get_global_rect(), line])
		var under := line
		if _hud._help.is_visible_in_tree():
			hints += 1
			under = _hud._help.get_global_rect()
			_check(line.position.y - under.end.y >= 4.0 and line.position.y - under.end.y <= 12.0, "%s: the hint is right over them (%s, %s)" % [name, line, under])
		_check(under.position.y - news.end.y >= 4.0 and under.position.y - news.end.y <= 12.0
			and _hud.ticker.get_children().all(func(l: Control) -> bool: return news.grow(16.0).encloses(l.get_global_rect())),
			"%s: the news is right over those (%s, %s)" % [name, under, news])
		rig.follow(_world.characters[who])
		await _frames(4)
		_hud._apply_layout()   # as when the connection pill comes
		await _frames(4)
		var fol := _hud._fol.get_global_rect()
		line = _hud.first.get_global_rect()
		news = _hud.ticker.reserved_rect()
		_check(_hud._fol.visible and absf(bar.position.y - fol.end.y - 8.0) < 2.0 and line.end.y <= fol.position.y and news.end.y <= line.position.y - 4.0,
			"%s: and with 'Following …' (%s, %s, %s)" % [name, fol, line, news])
		rig.view("default")
		await _still()
		_check(not _hud._fol.visible and absf(bar.position.y - _hud.first.get_global_rect().end.y - 8.0) < 2.0, "%s: which goes again: they stand over the bar (%s)"
			% [name, _hud.first.get_global_rect()])
		for l in _hud.ticker.get_children():
			l.free()
	_check(hints == 4, "%s: the hint on the phones that have the height for it (%d)" % [what, hints])
	_hud.hints.toggle()
	await _screen(SCREENS[1])
	_hud.first.put_away()
	await _until(func() -> bool: return not _hud.first.visible, 3.0)
	await _frames(3)
	_check(absf(_hud._bottom_plate.get_global_rect().position.y - _hud.ticker.reserved_rect().end.y - 8.0) < 2.0,
		"%s, on a phone with no pill: the news is right over the bar (%s, %s)" % [what, _hud.ticker.reserved_rect(), _hud._bottom_plate.get_global_rect()])
	await _again()
	await _screen(SCREENS[0])


## A friend's challenge to padel comes, with news under way, and is answered.
func _challenged(what: String, who: String) -> void:
	if not PadelOffice.plays_in(_world):
		return
	var po := PadelOffice.new()   # as main.gd adds it
	po.name = "PadelOffice"
	po.setup(_world, _hud)
	_hud.root.add_child(po)
	_hud.root.move_child(po, 0)
	var rig := _world.camera_rig as WorldCamera
	_hud.hints.toggle()
	for sc: Array in SCREENS:
		await _asks_me(who, "played")
		await _screen(sc)
		await _again()
		await _frames(3)
		var name := "%s, on %s" % [what, sc[0]]
		var line := _hud.first.get_global_rect()
		var hint := _hud._help.is_visible_in_tree()
		await _asks_me(who, "open")
		var card := po._invite.get_global_rect()
		_check(po._invite.is_visible_in_tree() and Rect2(Vector2.ZERO, Vector2(sc[1])).encloses(card), "%s: the challenge's card is there (%s)" % [name, card])
		if not sc[2] or sc[3] or (sc[1] as Vector2i).x >= 600:
			_check(_hud.first.visible and _hud.first.get_global_rect().is_equal_approx(line) and not card.intersects(line), "%s: the first steps stay beside it (%s, %s)"
				% [name, card, _hud.first.get_global_rect()])
			continue
		var bar := _hud._bottom_plate.get_global_rect()
		_check(not _hud.first.visible and not _hud._help.visible and not _hud._hello_btn.visible, "%s: the first steps and the hint wait, and no other button comes for them" % name)
		_check(absf(bar.position.y - card.end.y - 8.0) < 2.0, "%s: the card stands right over the bar (%s, %s)" % [name, card, bar])
		for i in 2:
			_hud.ticker.add_line("LIVE", who, "90 min of padel, Sunday", "+5 🪙", Color.WHITE)
		await _frames(4)
		var news := _hud.ticker.reserved_rect()
		_check(po._invite.get_global_rect().is_equal_approx(card) and news.end.y <= card.position.y - 4.0 and news.end.y >= card.position.y - 12.0,
			"%s: it stays there as news comes, over it (%s, not %s; %s)" % [name, po._invite.get_global_rect(), card, news])
		for l in _hud.ticker.get_children():
			l.free()
		await _frames(4)
		_check(po._invite.get_global_rect().is_equal_approx(card), "%s: and as the news goes (%s, not %s)" % [name, po._invite.get_global_rect(), card])
		rig.follow(_world.characters[who])
		for pill: String in ["Following …", "a court's"]:
			await _frames(6)
			var back := _hud._fol.get_global_rect()
			card = po._invite.get_global_rect()
			_check(_hud._fol.is_visible_in_tree() and card.end.y <= back.position.y - 4.0 and card.position.y > 0.0, "%s: %s pill stays free under it (%s, %s)" % [name, pill, back, card])
			(_world as PadelWorld).club.watch()
		rig.view("default")
		await _still()
		await _asks_me(who, "declined")
		_check(not po._invite.visible and _hud.first.visible and _hud.first.get_global_rect().is_equal_approx(line) and _hud._help.is_visible_in_tree() == hint,
			"%s: answered: the first steps and the hint are back where they were (%s, not %s)" % [name, _hud.first.get_global_rect(), line])
	_hud.hints.toggle()
	await _asks_me(who, "played")
	po.free()
	await _screen(SCREENS[0])


## `who` challenged the viewer to a friendly game of padel: what became of it.
func _asks_me(who: String, state: String) -> void:
	var m: Dictionary = (Feed.snapshot["matches"] as Dictionary).duplicate(true)
	m["challenges"] = [{"id": "m_first", "from": who, "to": OfficeActions.me(), "at": Feed.snapshot["generated_at"], "stake": 0, "state": state}]
	m["rules"] = (m["rules"] as Dictionary).merged({"friendly": true}, true)
	Feed.apply_update({"replace": {"matches": m}})
	await _frames(4)


## A phone held sideways, after the first hello: the first steps, the button for the next hello and "Following …" stand
## under each other at the top, and `who`, whom the camera follows, stands clear of them.
func _clear_of_the_pills(what: String, who: String) -> void:
	var rig := _world.camera_rig as WorldCamera
	var c := _world.characters[who] as Node3D
	for sc: Array in SCREENS.filter(func(s: Array) -> bool: return s[3]):
		await _screen(sc)
		rig.follow(c)
		await _frames(3)
		await _still()
		var at := _robot(rig.camera, c.global_position)
		var pills := [_hud.first, _hud._hello_btn, _hud._fol]
		_check(Rect2(Vector2.ZERO, Vector2(sc[1])).encloses(at)
			and pills.all(func(p: Control) -> bool: return p.is_visible_in_tree() and not p.get_global_rect().intersects(at)),
			"%s, on %s: whom the camera follows stands clear of the three pills (%s; %s)" % [what, sc[0], at,
				pills.map(func(p: Control) -> Rect2: return p.get_global_rect())])
	rig.view("default")
	await _screen(SCREENS[0])


## Somebody who is alone in a hosted club invites their friends first: the step opens the world's page with the link for
## them, and is done then. With somebody else there it is a hello again, unless it was done. A club whose server names no
## such page keeps the hello.
func _alone(what: String) -> void:
	var all: Dictionary = Feed.snapshot.duplicate(true)
	var alone := all.duplicate(true)
	alone["people"] = (all["people"] as Array).filter(func(p: Dictionary) -> bool:
		return String(p["id"]) == OfficeActions.me() or String(p.get("kind", "human")) == "agent")
	var says := func() -> Array: return [_hud.first.steps[0]["text"], _hud.first.steps[0]["done"]]
	Feed.apply_snapshot(alone.duplicate(true))
	await _frames(2)
	_check(says.call() == ["Say hello on the board", false], "%s, alone, with no page for invites: a hello on the board (%s)" % [what, says.call()])
	_hud.live = true
	Link.discovery = {"hub": "https://hub.example.com/", "invite": "https://hub.example.com/w/lima#invite"}
	Link._auth = {"type": "oidc", "issuer": "https://hub.example.com"}
	_hud.refresh()
	await _frames(2)
	_check(_steps() == [["invite", false], ["activity", false], ["play", false]] and says.call() == ["Invite your friends", false],
		"%s, alone in a hosted club: the first step is to invite friends (%s, %s)" % [what, _steps(), says.call()])
	await _steps_fit(what + " (alone)", SCREENS)
	await _screen(SCREENS[0])
	var opened: Array[String] = []
	WebLink.stand_in = func(url: String) -> void: opened.append(url)
	Feed.apply_snapshot(all.duplicate(true))
	await _frames(2)
	_hud.invite_friends()   # the menu's row: the step stays the hello
	_check(opened.size() == 1 and _hud.first.steps[0]["id"] == "hello" and String(says.call()[0]).begins_with("Say hello to "),
		"%s: somebody came: say hello (%s)" % [what, says.call()])
	Feed.apply_snapshot(alone.duplicate(true))
	await _frames(2)
	_check(says.call() == ["Invite your friends", false], "%s: alone again: invite friends (%s)" % [what, says.call()])
	await _press((_hud.first._rows["invite"]["row"] as Control).get_global_rect().get_center())
	WebLink.stand_in = Callable()
	_check(opened.size() == 2 and opened[1] == "https://hub.example.com/w/lima#invite" and says.call() == ["Invite your friends", true],
		"%s: a press opens the page, and that does it (%s, %s)" % [what, opened, says.call()])
	Feed.apply_snapshot(all.duplicate(true))
	await _frames(2)
	_check(says.call() == ["Invite your friends", true] and _hud._hello_btn.visible, "%s: somebody came: it stays done, and the hello button is there (%s)" % [what, says.call()])
	_hud.live = false
	Link.discovery = {}
	Link._auth = {}
	await _again()


# --- the cards that open ------------------------------------------------------------------------------------------------------

func _cards(what: String) -> void:
	for sc: Array in [SCREENS[0], SCREENS[1], SCREENS[4]]:
		await _screen(sc)
		for c: Array in [[_hud.activity_card, "activity"], [_hud.match_card, "match"]]:
			var card := c[0] as PanelContainer
			var at := card.get_global_rect()
			_check(card.visible and (not sc[2] or at.size.y >= 44.0), "%s, %s: the card %s has a finger's size (%s)" % [what, sc[0], card.name, at])
			var p := at.position + Vector2(20.0, 14.0)
			await _press(p, p + Vector2(0.0, 60.0))
			_check(_hud.panel_kind().is_empty(), "%s, %s: a drag from %s opens nothing (%s)" % [what, sc[0], card.name, _hud.panel_kind()])
			await _press(p, p, true)
			_check(_hud.panel_kind().is_empty(), "%s, %s: nor does a finger on %s that the system takes away (%s)" % [what, sc[0], card.name, _hud.panel_kind()])
			await _press(p)
			_check(_hud.panel_kind() == c[1], "%s, %s: a press on %s opens it (%s)" % [what, sc[0], card.name, _hud.panel_kind()])
			await _shut()
	await _screen(SCREENS[0])


# --- how to look around --------------------------------------------------------------------------------------------------------

func _hint() -> String:
	return (_hud._help.get_child(0) as Label).text if _hud._help.visible else ""


func _hints(what: String) -> void:
	_hud.hints._kept = {}
	for c in _hud.ticker.get_children():   # a line of news would stand over it
		c.free()
	_hud.hints.write()
	await _frames(2)
	_check(_hint() == "Drag to look around · scroll to come closer · press a person or a place", "%s: how to look around, with a mouse (%s)" % [what, _hint()])
	await _screen(SCREENS[1])
	_check(_hint().replace("\n", " · ") in ["Drag to look around · pinch to come closer · tap a person or a place",
		"Drag to look around · pinch to come closer · tap a person or a place"], "%s: and with a finger (%s)" % [what, _hint()])
	var at := _hud._help.get_global_rect()
	_check(Rect2(0, 0, 412, 915).encloses(at) and not _parts().any(func(p: Array) -> bool: return p[0] != at and (p[0] as Rect2).intersects(at)),
		"%s: on a phone it fits, and stands over nothing (%s)" % [what, at])
	for sc: Array in SCREENS.slice(10):
		await _screen(sc)
		_check(_hud._help.visible == (sc[1].y > 600), "%s: the hint line on %s: %s" % [what, sc[0], _hud._help.visible])
	await _screen(SCREENS[0])
	var cam := _world.camera_rig
	cam.used.emit("drag")
	await _frames(1)
	_check(_hint() == "Scroll to come closer · press a person or a place", "%s: what the person did goes (%s)" % [what, _hint()])
	cam.used.emit("zoom")
	_world.person_picked.emit(OfficeActions.me())
	await _frames(1)
	_check(not _hud._help.visible, "%s: and all of it once all was done (%s)" % [what, _hint()])
	await _shut()
	_hud._toggle_help()
	await _frames(1)
	_check(_hint().begins_with("Drag to look around") and _hint().contains("C camera"), "%s: H brings it back, with the keys (%s)" % [what, _hint()])
	_hud._toggle_help()
	await _frames(1)
	_check(not _hud._help.visible or _hud._help.modulate.a < 0.1, "%s: and H again puts it away" % what)
	AppSettings.set_value("hud", HintLine.KEPT, {HintLine.TIMES_KEPT: HintLine.TIMES})
	_check(not HintLine.new(_hud).says(), "%s: after %d times it stays away" % [what, HintLine.TIMES])


# --- the leaderboard ------------------------------------------------------------------------------------------------------------

func _leaderboard(what: String) -> void:
	_check(_hud.leaderboard.is_visible_in_tree(), "%s: the leaderboard is there from the start on a computer" % what)
	var top := _hud.leaderboard.find_children("*", "Label", true, false).map(func(l: Label) -> String: return l.text)
	_check(top.has("👑"), "%s: with its champion (%s)" % [what, top.slice(0, 8)])
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	var kept: Dictionary = (snap["scores"] as Dictionary).duplicate(true)
	for id: String in snap["scores"]:
		snap["scores"][id]["coins"] = 0
	Feed.apply_snapshot(snap)
	await _frames(2)
	top = _hud.leaderboard.find_children("*", "Label", true, false).map(func(l: Label) -> String: return l.text)
	_check(not top.has("👑"), "%s: and no champion while nobody has a coin" % what)
	snap = Feed.snapshot.duplicate(true)
	snap["scores"] = kept
	Feed.apply_snapshot(snap)
	await _screen(SCREENS[1])
	_check(not _hud.leaderboard.is_visible_in_tree() and _hud._ranks_btn.is_visible_in_tree(), "%s: a phone has a button for it" % what)
	var b := _hud._ranks_btn.get_global_rect()
	_check(b.size.x >= 44.0 and b.size.y >= 44.0 and not b.intersects(_hud._menu_btn.get_global_rect())
		and not b.intersects((_hud._top_left.get_child(0) as Control).get_global_rect()), "%s: beside the menu's, off the club's name (%s)" % [what, b])
	await _press(b.get_center())
	_check(_hud.panel_kind() == "leaderboard", "%s: it opens the leaderboard (%s)" % [what, _hud.panel_kind()])
	await _shut()
	await _screen(SCREENS[0])
	_hud.set_leaderboard(false)
	await _screen(SCREENS[1])
	await _screen(SCREENS[0])
	_check(not _hud.leaderboard.is_visible_in_tree(), "%s: who puts it away has none" % what)
	AppSettings.set_value("hud", "leaderboard", null)   # not set


# --- the hello button -------------------------------------------------------------------------------------------------------------

func _hello(what: String) -> void:
	var me := OfficeActions.me()
	var here := _here(Feed.snapshot, me)
	var away := _away(Feed.snapshot)
	_hud.refresh()
	await _frames(2)
	_check(not _hud.first.visible and _hud._hello_btn.visible and _hud._hello_for == here and _hud._hello_btn.theme_type_variation == "Pink",
		"%s: the hello button: somebody who is here first, in pink (%s)" % [what, _hud._hello_for])
	AppSettings.set_value("hud", "greeted", [here])
	_hud.refresh()
	await _frames(2)
	_check(_hud._hello_for == away and _hud._hello_btn.visible and _hud._hello_btn.theme_type_variation == "",
		"%s: and a quiet one for somebody who is away (%s)" % [what, _hud._hello_for])
	AppSettings.set_value("hud", "greeted", [])


# --- the class -----------------------------------------------------------------------------------------------------------------------

func _class() -> void:
	var what := "the class"
	_newcomer(SCHOOL)
	if await _open(what):
		var me := OfficeActions.me()
		var crowd := _world.crowd
		_check(_world.front_places().is_empty() and crowd.place_of(me) != "front", "%s: the viewer keeps their desk (%s)" % [what, crowd.place_of(me)])
		_check(crowd._spot.values().all(func(s: Dictionary) -> bool: return not bool(s.get("turned", false))), "%s: nobody turns from their work" % what)
		_world.pills.refresh()
		_check(not (_world.pills._pills[me]["name"] as Label).text.contains("(you)"), "%s: names stay short" % what)
		_check(not _hud.bar.main.visible and not _hud._ranks_btn.visible and not _hud.leaderboard.is_visible_in_tree(),
			"%s: no Add activity, and nobody is ranked" % what)
		for sc: Array in SCREENS:
			await _screen(sc)
			var plate := _hud._bottom_plate.get_global_rect()
			_check(Rect2(Vector2.ZERO, Vector2(sc[1])).encloses(plate), "%s, the bar on %s: all of it fits (%s)" % [what, sc[0], plate])
		await _screen(SCREENS[0])
		await _quiet(what)
		var steps := _hud.first.steps.map(func(s: Dictionary) -> String: return s["id"])
		_check(_hud.first.visible and steps.has("hello") and steps.has("shop") and not steps.has("activity") and not steps.has("play"),
			"%s: a new child's own first steps (%s, %s, %s, %s)" % [what, steps, _hud.first.visible, _hud.first.wanted, _hud.hides_steps()])
		_hud.open_panel("shop")
		await _frames(2)
		_check(_steps().has(["shop", true]), "%s: a look into the treasure chest is one, done (%s)" % [what, _steps()])
		await _shut()
		await _press(_hud.activity_card.get_global_rect().get_center())
		_check(_hud.panel_kind() == "score", "%s: my stars open my score (%s)" % [what, _hud.panel_kind()])
		await _shut()
	await _close()


# --- the office ----------------------------------------------------------------------------------------------------------------------

## An office keeps its HUD as it was: no first steps, the leaderboard off until it is asked for, Shop in mint.
func _office() -> void:
	_check(Feed.load_file(OFFICE) == OK, "the office's demo loads")
	var hud := WorldTheme.hud(Feed.office())
	add_child(hud)
	_check(not hud is WorldHud and not hud.leaderboard_on() and hud._shop_btn.theme_type_variation == "Mint"
		and (hud._help.get_child(0) as Label).text == Hud.HELP and FirstSteps.current == null,
		"the office's HUD is as it was: no first steps, the leaderboard off at the start, Shop in mint")
	hud.free()
