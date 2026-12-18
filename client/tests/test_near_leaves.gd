extends Node
## Checks that what grows between the camera and what it looks at fades away when the viewer looks around (NearLeaves), in
## the soccer club and in the padel club, on their demo feeds, for a computer's window and for a phone held upright and
## sideways:
## - where a view keeps the camera (each of the layout's views, the padel club's match court and TV mode, the idle sway at
##   its widest too) nothing fades, however near a tree stands: those pictures are the pack's;
## - one ordinary drag in the soccer club's broadcast view (500,600 to 1300,600 in a window of 1440 x 900) puts the camera
##   into a tree; what the leaves take of that picture then, counted ray by ray through the crowns with the materials' own
##   distances, is next to nothing, and was a fifth and more; the same for every view turned and zoomed, and for a person
##   whom the camera follows between the trees; hardly a crown stands half gone there; going back brings every leaf back;
## - a pot or a hedge fades only from close by, and a glide to another view fades nothing before the camera goes;
## - a plant's shadow stays whole (a copy with the pack's own materials casts it), also for a lamp close by;
## - while nothing fades the plants wear the pack's own materials (a surface that can fade costs more in every frame), and
##   the copies that fade while the view is turned; the list of the first start's shaders (ShaderCatalogue) has both
##   kinds, and back at rest the plants wear what they wore before;
## - a match watched in the club (a camera of its own) keeps every leaf.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_near_leaves.tscn      (TEST_VERBOSE=1 prints every check)

const CLUBS := {"soccer": "res://demo/soccer.json", "padel": "res://demo/padel_feed.json"}
## [what, the window, the phone layout, sideways]
const SCREENS := [
	["a computer", Vector2i(1440, 900), false, true],
	["a phone held upright", Vector2i(390, 844), true, false],
	["a phone held sideways", Vector2i(844, 390), true, true],
]
const RAYS := Vector2i(32, 18)   ## over the picture, for what the leaves take of it
const CARD := 0.6                ## how much of a leaf card is leaf (the rest is cut out)
const MANY := 0.2                 ## leaves over this part of the picture: the camera is in a tree
const FEW := 0.05                ## and what may be left of them
const HALF := 0.1                ## and how much of a picture at rest may be half there (a crown in the fade's last metres)

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _tris := TriangleMesh.new()                 ## every plant's triangles, in the world
var _of := PackedInt32Array()                   ## a triangle's material (an index of _mats)
var _mats: Array[BaseMaterial3D] = []


func _ready() -> void:
	_reach()
	for club: String in CLUBS:
		await _club(club)
	Layout.force(false)
	print("test_near_leaves: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	AppQuit.quit(get_tree(), 1 if _failed > 0 else 0)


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


## The rule alone: nothing at a view's own place and while the camera sways there; its whole reach once the view is
## turned; never up to what the camera looks at.
func _reach() -> void:
	_check(NearLeaves.reach(0.0, 60.0) == 0.0 and NearLeaves.reach(NearLeaves.STILL, 60.0) == 0.0, "at its own place a view fades nothing")
	_check(is_equal_approx(NearLeaves.reach(CameraRig.YAW_LIMIT, 60.0), 54.0) and is_equal_approx(NearLeaves.reach(INF, 10.0), 9.0),
		"a turned view fades the trees up to nine tenths of the way to what it looks at")
	var here := PackedVector3Array([Vector3(0, 10, 10), Vector3.ZERO])
	_check(NearLeaves.away(here, here) == 0.0 and NearLeaves.away(here, PackedVector3Array()) == INF
		and is_equal_approx(NearLeaves.away(PackedVector3Array([Vector3(0, 10, 10), Vector3(0, 0, 1)]), here), 1.0 / here[0].length()),
		"how far off: a part of the distance of the view's own place, whichever moved further, where it stands or what it looks at")


func _club(club: String) -> void:
	_check(Feed.load_file(String(CLUBS[club])) == OK, "%s: the demo feed loads" % club)
	var vp := SubViewport.new()
	vp.size = SCREENS[0][1]
	add_child(vp)
	var world := WorldTheme.instantiate(Feed.office()) as SportWorld
	var ready := [false]
	world.crowd_ready.connect(func() -> void: ready[0] = true)
	vp.add_child(world)
	if not await _until(func() -> bool: return ready[0], 90.0):
		_check(false, "%s: the club loads with its people" % club)
		vp.queue_free()
		return
	var rig := world.camera_rig as WorldCamera
	var found := world.find_children("NearLeaves", "", true, false)
	_check(found.size() == 1, "%s: what grows near the camera fades" % club)
	if found.size() != 1:
		vp.queue_free()
		return
	var leaves := found[0] as NearLeaves
	rig._intro = 0.0   # no fly-in
	rig._hold = true   # and no sway: the places below are exact
	_plants(world, club, leaves)
	var before := _kinds(world)
	for screen: Array in SCREENS:
		Layout.force(bool(screen[2]), bool(screen[3]))
		vp.size = screen[1]
		await get_tree().process_frame
		_kept(world, rig, leaves, "%s, %s" % [club, screen[0]])
		_turned(rig, leaves, "%s, %s" % [club, screen[0]])
	Layout.force(false)
	vp.size = SCREENS[0][1]
	await get_tree().process_frame
	if club == "soccer":
		_drag(vp, rig, leaves)
	_followed(world, rig, leaves, club)
	_match(vp, rig, leaves, club)
	_check(_kinds(world) == before, "%s: back at rest the plants wear the kinds they wore before" % club)
	vp.queue_free()
	await get_tree().process_frame


## Lets the camera, and then the fade, come to rest.
func _settle(rig: WorldCamera, leaves: NearLeaves) -> void:
	for i in 90:
		rig._process(0.05)
	for i in 60:
		leaves._process(0.05)


## Every leaf is whole as the materials are now: the plants wear the pack's own, and the copies would fade nothing that
## the camera can see (its near plane is further).
func _whole(leaves: NearLeaves) -> bool:
	return leaves.near == 0.0 and not leaves.fading and _fading(leaves).all(func(m: BaseMaterial3D) -> bool:
		return m.distance_fade_min_distance == 0.0 and m.distance_fade_max_distance <= 0.01)


func _fading(leaves: NearLeaves) -> Array[BaseMaterial3D]:
	var out := leaves.trees.duplicate()
	out.append_array(leaves.low)
	return out


# --- the plants ------------------------------------------------------------------------------------------------------

## The plants' meshes: their materials fade, they cast no shadow themselves, and a copy of each casts it whole.
func _plants(world: SportWorld, club: String, leaves: NearLeaves) -> void:
	var faces := PackedVector3Array()
	var names := {}
	var bad := PackedStringArray()
	var fading := _fading(leaves)
	_of = PackedInt32Array()
	_mats.clear()
	for n: Node in world.floors_root.find_children("*", "MeshInstance3D", true, false):
		var mi := n as MeshInstance3D
		if mi.mesh == null or mi.name == &"PlantShadow":
			continue
		var grows := false
		for s in mi.mesh.get_surface_count():
			grows = grows or String(_name_of(mi.mesh.surface_get_material(s))) in NearLeaves.GROWS
		if not grows:
			continue
		var shade := mi.get_node_or_null("PlantShadow") as MeshInstance3D
		if shade == null or shade.mesh != mi.mesh or shade.layers != mi.layers or not shade.transform.is_equal_approx(Transform3D.IDENTITY) \
				or shade.cast_shadow != GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY \
				or mi.cast_shadow != GeometryInstance3D.SHADOW_CASTING_SETTING_OFF:
			bad.append("%s casts no whole shadow" % mi.name)
		for s in mi.mesh.get_surface_count():
			var own := mi.mesh.surface_get_material(s)
			var drawn := mi.get_active_material(s) as BaseMaterial3D
			if shade != null and shade.get_active_material(s) != own:
				bad.append("%s's shadow has another material than the pack's" % mi.name)
			if not (String(_name_of(own)) in NearLeaves.GROWS or String(_name_of(own)) in NearLeaves.ALSO):
				if drawn != own:
					bad.append("%s's %s is no plant's" % [mi.name, _name_of(own)])
				continue
			names[_name_of(own)] = true
			var fades := leaves.fading_of(mi, s)
			if drawn != own or fades == null or not (fades in fading) or fades.distance_fade_mode != BaseMaterial3D.DISTANCE_FADE_PIXEL_DITHER:
				bad.append("%s's %s is not the pack's at rest, or has no copy that fades" % [mi.name, _name_of(own)])
				continue
			if not (fades in _mats):
				_mats.append(fades)
			var arrays := mi.mesh.surface_get_arrays(s)
			var at := arrays[Mesh.ARRAY_VERTEX] as PackedVector3Array
			var index: Variant = arrays[Mesh.ARRAY_INDEX]
			var xf := mi.global_transform
			var order := (index as PackedInt32Array) if index is PackedInt32Array and not (index as PackedInt32Array).is_empty() \
				else PackedInt32Array(range(at.size()))
			for i in order:
				faces.append(xf * at[i])
			for i in order.size() / 3:
				_of.append(_mats.find(fades))
	_check(bad.is_empty(), "%s: the plants fade and keep their shadows: %s" % [club, "; ".join(bad)])
	var want := ["bark", "hedge", "leaf_cards", "leaf_core", "wall_white"] if club == "soccer" else ["bark", "leaf_cards", "leaf_core"]
	var got := names.keys()
	got.sort()
	_check(got == want, "%s: leaves, crowns, trunks and hedges fade (%s)" % [club, got])
	_check(not leaves.trees.is_empty() and leaves.low.is_empty() == (club == "soccer"),
		"%s: the trees (%d materials) apart from pots and hedges (%d)" % [club, leaves.trees.size(), leaves.low.size()])
	_check(_tris.create_from_faces(faces), "%s: the plants' %d triangles" % [club, faces.size() / 3])
	var cat := {}
	ShaderCatalogue.add_kinds(cat, (load(ShaderCatalogue.PATH) as ShaderCatalogue).materials)
	var missing := PackedStringArray()
	for m: BaseMaterial3D in fading:
		if not cat.has(ShaderCatalogue.key(m)) and not (m.resource_name in missing):
			missing.append(m.resource_name)
	for m: Material in leaves.kinds():
		if not cat.has(ShaderCatalogue.key(m)) and not (m.resource_name in missing):
			missing.append(m.resource_name)
	_check(missing.is_empty() and leaves.kinds().size() > fading.size(),
		"%s: the first start's list of shaders has both kinds, the pack's own and the copies that fade (not: %s; make it again: tools/shader_catalogue.tscn)"
		% [club, ", ".join(missing)])


func _name_of(m: Material) -> String:
	return m.resource_name if m != null else ""


func _kinds(world: SportWorld) -> Array:
	var out := ShaderCatalogue.kinds_under([world.floors_root]).keys()
	out.sort()
	return out


# --- the pictures ----------------------------------------------------------------------------------------------------

## What the plants in front of the camera take of its picture, up to three quarters of the way to what it looks at:
## [with every leaf whole, as the materials fade now], and how much of the picture is half there, [.., .., at any distance].
func _leaves_in(rig: WorldCamera) -> Array:
	var cam := rig.camera
	var eye := cam.global_position
	var t := tan(deg_to_rad(cam.fov) * 0.5)
	var size := cam.get_viewport().get_visible_rect().size
	var dist := eye.distance_to(rig.place()[1])
	var all := 0.0
	var now := 0.0
	var half := 0.0
	for iy in RAYS.y:
		for ix in RAYS.x:
			var x := ((ix + 0.5) / RAYS.x * 2.0 - 1.0) * t * size.x / size.y
			var y := (1.0 - (iy + 0.5) / RAYS.y * 2.0) * t
			var dir := (cam.global_basis * Vector3(x, y, -1.0)).normalized()
			var from := eye
			var gap := [1.0, 1.0]   # what shows behind the leaves so far: with every leaf whole, as they are now
			var dots := 0.0
			for layer in 24:
				var hit := _tris.intersect_ray(from, dir)
				if hit.is_empty():
					break
				var p: Vector3 = hit["position"]
				var d := p.distance_to(eye)
				if d > dist:
					break
				var m := _mats[_of[int(hit["face_index"])]]
				var leaf := CARD if m.resource_name == "leaf_cards" else 1.0
				var there := smoothstep(m.distance_fade_min_distance, m.distance_fade_max_distance, d)
				dots += gap[1] * leaf * 4.0 * there * (1.0 - there)
				if d <= 0.75 * dist:
					gap[0] *= 1.0 - leaf
					now += gap[1] * leaf * there
				gap[1] *= 1.0 - leaf * there
				from = p + dir * 0.01
				if gap[1] < 0.02:
					break
			all += 1.0 - gap[0]
			half += minf(1.0, dots)
	return [all / (RAYS.x * RAYS.y), now / (RAYS.x * RAYS.y), half / (RAYS.x * RAYS.y)]


## Where each view keeps the camera, and where the sway takes it from there: every leaf is whole.
func _kept(world: SportWorld, rig: WorldCamera, leaves: NearLeaves, where: String) -> void:
	for id: String in rig.views:
		rig.view(id)
		_settle(rig, leaves)
		var still := _whole(leaves)
		var most := 0.0
		rig._hold = false
		rig._t = 0.0
		while rig._t < TAU / float(CameraRig.SWAY["speed"]):   # once to either side
			rig._t += 0.25
			rig._process(0.05)
			leaves._process(0.05)
			still = still and _whole(leaves)
			most = maxf(most, absf(rig._cam_yaw))
		rig._hold = true
		_check(still and most > 0.9 * float(CameraRig.SWAY["amp"]), "%s: every leaf is whole in the view %s (%s; a reach of %.2f m, a sway of %.3f)"
			% [where, id, _off(rig), leaves.near, most])
	rig.view("default")
	if world is PadelWorld:
		(world as PadelWorld).club._view_match(true)
		_settle(rig, leaves)
		_check(not rig.room_view.is_empty() and _whole(leaves), "%s: and with the match court on the screen (%s)" % [where, _off(rig)])
		(world as PadelWorld).club._view_match(false)
	if world is SoccerWorld:   # a match is on: where the picture is too narrow for the pitch, the view goes along with the ball
		var club := world as SoccerWorld
		var goals := PackedVector3Array([club.to_world(club.area["goal_a"]), club.to_world(club.area["goal_b"])])
		rig.show_play(goals, goals[1])
		rig.view("broadcast")
		_settle(rig, leaves)
		_check(_whole(leaves), "%s: and while the view goes along with a match's ball (by %.1f m, %s)"
			% [where, rig._along.length(), _off(rig)])
		rig.show_play()
		rig.view("default")
	rig.set_tv_mode(true)
	_settle(rig, leaves)
	_check(_whole(leaves), "%s: and in TV mode (%s)" % [where, _off(rig)])
	rig.set_tv_mode(false)
	_settle(rig, leaves)


func _off(rig: WorldCamera) -> String:
	return "off by %.3f" % NearLeaves.away(rig.place(), rig.own_place())


## Each view turned a little and as far as it goes, both ways, and closer: the plants leave the picture free, and hardly
## one is half there.
func _turned(rig: WorldCamera, leaves: NearLeaves, where: String) -> void:
	var worst := [0.0, 0.0, ""]
	var dots := [0.0, ""]
	var most := 0.0
	var all := 0
	var worn := 0   # turned views whose plants wear the copies that fade
	for id: String in rig.views:
		rig.view(id)
		for zoom: float in [1.0, 0.75, 0.55]:
			for yaw: float in [-CameraRig.YAW_LIMIT, -0.3, 0.3, CameraRig.YAW_LIMIT]:
				rig._user_yaw = yaw
				rig._user_zoom = zoom
				_settle(rig, leaves)
				worn += 1 if leaves.fading and leaves.near > 0.0 else 0
				var s := _leaves_in(rig)
				var here := "%s turned by %.1f, zoom %.2f" % [id, yaw, zoom]
				most = maxf(most, s[0])
				all += 1
				if s[1] > worst[1]:
					worst = [s[0], s[1], here]
				if s[2] > dots[0]:
					dots = [s[2], here]
	print("%s: of %d turned views plants took up to %d%% of the picture, now %d%% (%s: %d%% before); at most %d%% is half there (%s)"
		% [where, all, roundi(most * 100), roundi(worst[1] * 100), worst[2], roundi(worst[0] * 100), roundi(dots[0] * 100), dots[1]])
	_check(worst[1] <= FEW, "%s: no plant fills a turned view: %d%% in %s" % [where, roundi(worst[1] * 100), worst[2]])
	_check(dots[0] <= HALF, "%s: hardly a plant is half there: %d%% in %s" % [where, roundi(dots[0] * 100), dots[1]])
	_check(worn == all, "%s: turned, the plants wear the copies that fade (in %d of %d views)" % [where, worn, all])
	_check(leaves.low.all(func(m: BaseMaterial3D) -> bool: return m.distance_fade_max_distance <= NearLeaves.LOW),
		"%s: pots and hedges fade only from close by" % where)
	rig.view("default")
	_settle(rig, leaves)
	_check(_whole(leaves), "%s: back at the view's own place every leaf is there again" % where)
	_glide(rig, leaves, where)


## A glide from one view to another: nothing fades before the camera goes, nothing at the end, and the trees between do.
func _glide(rig: WorldCamera, leaves: NearLeaves, where: String) -> void:
	var to := String(rig.views[(rig.views.find("default") + 1) % rig.views.size()])
	if to == "default":
		return
	rig.view(to)
	leaves._process(1.0 / 60.0)
	var first := leaves.near
	var most := 0.0
	for i in 90:
		rig._process(0.05)
		leaves._process(0.05)
		most = maxf(most, leaves.near)
	_check(first == 0.0 and most > 5.0 and _whole(leaves), "%s: on the way to the view %s the trees fade (up to %.1f m), not before the camera goes (%.1f m)"
		% [where, to, most, first])
	rig.view("default")
	_settle(rig, leaves)


## The drag that puts the camera into a tree, as the mouse makes it.
func _drag(vp: SubViewport, rig: WorldCamera, leaves: NearLeaves) -> void:
	rig.view("broadcast")
	_settle(rig, leaves)
	var press := InputEventMouseButton.new()
	press.button_index = MOUSE_BUTTON_LEFT
	press.pressed = true
	press.position = Vector2(500, 600)
	vp.push_input(press, true)
	for i in 16:
		var move := InputEventMouseMotion.new()
		move.button_mask = MOUSE_BUTTON_MASK_LEFT
		move.position = Vector2(550 + 50 * i, 600)
		move.relative = Vector2(50, 0)
		vp.push_input(move, true)
	var up := press.duplicate() as InputEventMouseButton
	up.pressed = false
	up.position = Vector2(1300, 600)
	vp.push_input(up, true)
	_check(is_equal_approx(rig._user_yaw, -CameraRig.YAW_LIMIT), "the drag turns the view to its end (%.2f)" % rig._user_yaw)
	_settle(rig, leaves)
	var s := _leaves_in(rig)
	_check(s[0] >= MANY and s[1] <= FEW, "after the drag the pitch shows: leaves over %d%% of the picture, %d%% without the fade (the camera at %s, a reach of %.1f m)"
		% [roundi(s[1] * 100), roundi(s[0] * 100), rig.camera.global_position.snapped(Vector3.ONE * 0.1), leaves.near])


## A person the camera follows, from everywhere it can: no plant hides them.
func _followed(world: SportWorld, rig: WorldCamera, leaves: NearLeaves, club: String) -> void:
	var who := Node3D.new()
	world.add_child(who)
	var most := 0.0
	var worst := [0.0, ""]
	var n := 0
	for s: Dictionary in world.layout.get("seats", []):
		n += 1
		if n % 4 != 0:
			continue
		var p: Array = s["position"]
		who.global_position = Vector3(p[0], p[1], p[2])
		rig.view("default")
		rig.follow(who)
		for yaw: float in [-CameraRig.YAW_LIMIT, 0.0, CameraRig.YAW_LIMIT]:
			rig._user_yaw = yaw
			_settle(rig, leaves)
			var got := _leaves_in(rig)
			most = maxf(most, got[0])
			if got[1] > worst[0]:
				worst = [got[1], "%s turned by %.1f" % [s["id"], yaw]]
	rig.view("default")
	_settle(rig, leaves)
	who.queue_free()
	print("%s: plants before a followed person took up to %d%% of the picture, now %d%% (%s)" % [club, roundi(most * 100), roundi(worst[0] * 100), worst[1]])
	_check(worst[0] <= FEW, "%s: no plant hides a followed person: %d%% at %s" % [club, roundi(worst[0] * 100), worst[1]])
	_check(_whole(leaves), "%s: and back at the overview every leaf is there again" % club)


## A match watched in the club draws with a camera of its own over a view that does not draw: its pictures keep every leaf,
## however the club's own view was turned.
func _match(vp: SubViewport, rig: WorldCamera, leaves: NearLeaves, club: String) -> void:
	rig._user_yaw = CameraRig.YAW_LIMIT
	_settle(rig, leaves)
	_check(not _whole(leaves), "%s: a turned view fades" % club)
	vp.disable_3d = true
	var before := leaves.near
	leaves._process(1.0 / 60.0)
	_check(leaves.near > 0.7 * before and leaves.near < before, "%s: calmly, not at once (%.1f m, then %.1f m)" % [club, before, leaves.near])
	_settle(rig, leaves)
	_check(_whole(leaves), "%s: while a match is watched every leaf is whole" % club)
	vp.disable_3d = false
	rig.view("default")
	_settle(rig, leaves)
