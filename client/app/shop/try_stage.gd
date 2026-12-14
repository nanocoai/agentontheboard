class_name TryStage
extends Control
## The shop's try-on stage: a person's character on a lit round stage in a 3D view of its own. Anything can be
## tried on anyone (nothing is bought by trying): worn items go on the character, desk things, chairs, pets and
## office upgrades stand beside them. Drag to turn, scroll to come closer, double-click to reset.
## On a phone the stage's box is low, and one of its points is two or three of the screen's pixels: there the person
## fills the box's height (_needs, _phone_camera), and the picture has the screen's own pixels (_fit).

signal person_changed(id: String)

const CAM_TARGET := Vector3(0.0, 0.82, 0.0)
const DIST := Vector2(2.6, 8.0)    ## nearest and farthest camera distance
const START_DIST := 5.6
const EMOTES := {"pose": ["five", 1.4], "wave": ["wave", 1.8], "cheer": ["cheer", 1.9], "dance": ["dance", 3.2]}
const RUN_ROOM := 0.45             ## how far a celebration runs here (1: as on a pitch)
## What a phone's picture holds (metres): over the person's head the room for a hat (the wizard's is the tallest), as far
## to each side as the widest thing worn reaches (the wings), and some of the stage before and behind their feet.
const HAT := 0.35
const WIDE := 0.92
const STAGE_Z := Vector2(-0.1, 0.55)
const JUMPS := {"pose": 0.38, "wave": 0.21, "cheer": 0.67, "dance": 0.45}   ## how much higher the top of a hat goes in each emote
const PHONE_FROM := Vector3(0.0, 0.32, 1.0)           ## the camera's side there: lower than a computer's, so a low box shows more of the person
const PHONE_FILL := Rect2(-0.96, -0.98, 1.92, 1.94)   ## the part of the picture it fills (CameraFit's screen units)
const SHARPEST := 3.0              ## the most of the screen's pixels a point that a phone's picture has

var person := ""
var character: OfficeCharacter
var _view: SubViewportContainer
var _vp: SubViewport
var _cam: Camera3D
var _pivot: Node3D
var _side: Node3D             ## what stands beside the person (a desk thing, a chair, a pet, an upgrade)
var _side_ref := ""
var _yaw := 0.0
var _yaw_goal := 0.0
var _dist := START_DIST
var _drag := false
var _idle_t := 0.0
var _confetti: CPUParticles3D
var _act := ""                ## what the person does now: an emote (EMOTES) or a celebration (Celebrate.ACTS); "": they stand
var _acts := 0.0              ## for so many more seconds
var _worn: Array[AABB] = []   ## the room of each thing the person wears (_worn_boxes)
var _from := {}               ## a phone's camera ({target, dist}), on its way to _goal
var _goal := {}
var _goal_for: Array = []     ## what _goal was worked out for
var _says: Label              ## what stands here until the first picture (start)


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_STOP
	_view = SubViewportContainer.new()
	_view.stretch = true
	_view.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_view)
	_vp = SubViewport.new()
	_vp.own_world_3d = true
	_vp.msaa_3d = Viewport.MSAA_4X
	_vp.render_target_update_mode = SubViewport.UPDATE_DISABLED   # until start
	_vp.positional_shadow_atlas_size = 1024
	_view.add_child(_vp)
	_build_world()
	_says = Ui.label("Getting the stage ready…", "Muted")
	_says.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_says.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_says.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_says.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_says)
	resized.connect(_fit)
	Layout.changed.connect(_fit)
	_fit()


## The stage draws from now on; its shop stands. The first picture of a run is one long step (the renderer makes what
## draws this view): the app stands still meanwhile, for seconds on a phone, so the whole shop is on the screen before
## that, with a word in the stage's place. A shop taken out of the tree in those frames (a test drops a closed panel at
## once) starts nothing: then get_tree() has no tree to wait on, so the wait is on the one it had.
func start() -> void:
	var tree := get_tree()
	var stood_at := Engine.get_process_frames()   # two frames: the shop's last one is drawn by then
	while Engine.get_process_frames() < stood_at + 2:
		await tree.process_frame
	if not is_inside_tree():
		return
	_vp.render_target_update_mode = SubViewport.UPDATE_WHEN_VISIBLE
	await tree.process_frame
	_says.hide()


## The picture fills the stage. A computer's has a pixel for each of the HUD's units; a phone's, where a unit is two or
## three of the screen's pixels, has all of them. (The shop turns the office's own 3D off meanwhile.)
func _fit() -> void:
	var sharp := clampf(get_viewport().get_final_transform().get_scale().x, 1.0, SHARPEST) if Layout.phone else 1.0
	_view.size = size * sharp
	_view.scale = Vector2.ONE / sharp


func _build_world() -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color("0c1430")
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("9fb6ff")
	env.ambient_light_energy = 0.55
	env.tonemap_mode = Environment.TONE_MAPPER_AGX
	env.glow_enabled = true
	env.glow_intensity = 0.55
	env.glow_bloom = 0.04
	env.glow_hdr_threshold = 1.05
	env.ssao_enabled = true
	env.ssao_radius = 0.6
	env.ssao_intensity = 1.2
	var we := WorldEnvironment.new()
	we.environment = env
	_vp.add_child(we)
	# a soft glow on the back wall, so the character stands out
	var wall := MeshInstance3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(14, 9)
	wall.mesh = q
	wall.position = Vector3(0, 2.6, -3.2)
	var wm := StandardMaterial3D.new()
	wm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	var g := Gradient.new()
	g.set_color(0, Color("27407a"))
	g.set_color(1, Color("0c1430"))
	var gt := GradientTexture2D.new()
	gt.gradient = g
	gt.fill = GradientTexture2D.FILL_RADIAL
	gt.fill_from = Vector2(0.5, 0.55)
	gt.fill_to = Vector2(0.5, 0.0)
	gt.width = 256
	gt.height = 256
	wm.albedo_texture = gt
	wall.material_override = wm
	_vp.add_child(wall)
	# the stage: a dark glossy disc with a glowing mint edge
	var disc := MeshInstance3D.new()
	var cy := CylinderMesh.new()
	cy.top_radius = 0.95
	cy.bottom_radius = 1.0
	cy.height = 0.14
	cy.radial_segments = 64
	disc.mesh = cy
	disc.position.y = -0.07
	var dm := StandardMaterial3D.new()
	dm.albedo_color = Color("1a2547")
	dm.roughness = 0.32
	dm.metallic = 0.25
	disc.material_override = dm
	_vp.add_child(disc)
	var edge := MeshInstance3D.new()
	var t := TorusMesh.new()
	t.inner_radius = 0.952
	t.outer_radius = 0.978
	t.rings = 96
	edge.mesh = t
	edge.position.y = 0.0
	var em := StandardMaterial3D.new()
	em.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	em.albedo_color = Color(Ui.MINT * 2.2, 1.0)
	edge.material_override = em
	_vp.add_child(edge)
	var floor_m := MeshInstance3D.new()
	var pl := PlaneMesh.new()
	pl.size = Vector2(16, 16)
	floor_m.mesh = pl
	floor_m.position.y = -0.14
	var fm := StandardMaterial3D.new()
	fm.albedo_color = Color("0e1736")
	fm.roughness = 0.9
	floor_m.material_override = fm
	_vp.add_child(floor_m)
	# light: a warm key with shadows, a cool fill, a mint rim from behind
	var key := DirectionalLight3D.new()
	key.rotation_degrees = Vector3(-42, -32, 0)
	key.light_color = Color("fff1dc")
	key.light_energy = 1.35
	key.shadow_enabled = true
	key.directional_shadow_max_distance = 12.0
	_vp.add_child(key)
	var fill := OmniLight3D.new()
	fill.position = Vector3(2.6, 1.8, 2.2)
	fill.light_color = Color("a9c2ff")
	fill.light_energy = 1.1
	fill.omni_range = 9.0
	_vp.add_child(fill)
	var rim := OmniLight3D.new()
	rim.position = Vector3(-1.2, 2.4, -1.8)
	rim.light_color = Ui.MINT
	rim.light_energy = 2.2
	rim.omni_range = 5.0
	_vp.add_child(rim)
	_cam = Camera3D.new()
	_cam.fov = 32.0
	_cam.near = 0.05
	_cam.far = 60.0
	_vp.add_child(_cam)
	_pivot = Node3D.new()
	_vp.add_child(_pivot)
	_place_camera()


## Shows a person's character (a copy of the one in the office), in what they wear.
func show_person(id: String, office: Office, worn: Dictionary, catalog: Dictionary) -> void:
	if id == person and character != null:
		dress(worn, catalog)
		return
	person = id
	if character != null:
		character.queue_free()
		character = null
	var src: OfficeCharacter = office.characters.get(id) if office != null else null
	if src == null or src.pack_dir.is_empty():
		person_changed.emit(id)
		return
	var scene := ResourceLoader.load(src.pack_dir.path_join(String(src.def["model"])), "PackedScene") as PackedScene
	var c := OfficeCharacter.new()
	_pivot.add_child(c)
	var packs := get_tree().root.get_node_or_null("Packs")
	var downloaded: bool = packs != null and bool(packs.call("downloaded", String(src.get_meta("cast", "")).get_slice(":", 0)))
	if not c.setup(Feed.person(id), src.def, src.pack_dir, scene, downloaded):
		c.queue_free()
		person_changed.emit(id)
		return
	c.rotation.y = 0.0
	character = c
	dress(worn, catalog)
	emote("wave")
	person_changed.emit(id)


## Puts on what is worn (slot → catalogue id), and takes the rest off.
func dress(worn: Dictionary, catalog: Dictionary) -> void:
	if character == null:
		return
	Wear.dress(character, worn, catalog, Wear.SLOTS + ["smack"])
	_worn = _worn_boxes()


## Tries an item on: worn slots go on the character (an outfit only on a body it is made for); a celebration is
## done on the stage; anything else stands beside them ("" clears that).
func try_item(cat: Dictionary) -> void:
	var slot := String(cat.get("slot", ""))
	var ref := String(cat.get("item", ""))
	if character != null and slot == "celebration":
		_set_side("")
		celebrate_with(String(cat.get("act", ItemArt.pack_item(ref).get("act", ""))))
		return
	if character != null and slot in Wear.SLOTS + ["smack"] and (slot != "outfit" or Wear.fits(character, ref)):
		Wear.put(character, slot, ref)
		_worn = _worn_boxes()
		_set_side("")
		emote("pose" if slot != "smack" else "cheer")
		return
	_set_side(ref)


## Does a celebration on the stage (a shorter run than on a pitch), then walks back to the middle.
func celebrate_with(act: String) -> void:
	if character == null:
		return
	character.position = Vector3.ZERO
	character.rotation.y = 0.0
	var c := character
	var secs := Celebrate.play(c, act, RUN_ROOM)
	_act = act if Celebrate.ACTS.has(act) else "cheer"
	_acts = secs
	await get_tree().create_timer(secs + 0.05).timeout
	if not is_instance_valid(c) or c != character or Celebrate.playing(c) or c.position.length() < 0.02:
		return
	c.play("walk")
	var tw := create_tween()
	tw.tween_property(c, "position", Vector3.ZERO, clampf(c.position.length() / 1.6, 0.3, 1.0))
	tw.tween_callback(func() -> void:
		if is_instance_valid(c):
			c.play(c.base_move))


func _set_side(ref: String) -> void:
	if ref == _side_ref:
		return
	_side_ref = ref
	if _side != null:
		_side.queue_free()
		_side = null
	if ref.is_empty():
		return
	var scene := ItemArt.model(ref)
	if scene == null:
		return
	var n := scene.instantiate() as Node3D
	if n == null:
		return
	_side = Node3D.new()
	_side.add_child(n)
	_pivot.add_child(_side)
	ItemMotion.attach(n, ref)  # a desk thing with moving parts moves here too
	# fit it beside the person: at most 1.1 m on its longest side, standing on the stage
	var box := _bounds(n)
	var longest := maxf(box.size.x, maxf(box.size.y, box.size.z))
	var k := 1.0 if longest <= 1.1 else 1.1 / longest
	_side.scale = Vector3.ONE * k
	_side.position = Vector3(0.62, -box.position.y * k, 0.3)
	_side.rotation.y = -0.5


static func _bounds(n: Node3D) -> AABB:
	var out := AABB()
	var first := true
	for m in n.find_children("*", "MeshInstance3D", true, false):
		var mi := m as MeshInstance3D
		if mi.mesh == null:
			continue
		var t := Wear._chain(mi, n)
		var b := t * mi.mesh.get_aabb()
		out = b if first else out.merge(b)
		first = false
	return out


## Pose, Wave, Cheer or Dance.
func emote(e: String) -> void:
	if character == null or not EMOTES.has(e):
		return
	var a: Array = EMOTES[e]
	character.do_act(String(a[0]), float(a[1]))
	_act = e
	_acts = float(a[1])


## Confetti and a cheer (a purchase).
func celebrate() -> void:
	emote("cheer")
	if _confetti == null:
		_confetti = CPUParticles3D.new()
		_confetti.amount = 90
		_confetti.lifetime = 2.2
		_confetti.one_shot = true
		_confetti.explosiveness = 0.95
		_confetti.position = Vector3(0, 2.1, 0)
		_confetti.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
		_confetti.emission_sphere_radius = 0.3
		_confetti.direction = Vector3.UP
		_confetti.spread = 70.0
		_confetti.initial_velocity_min = 2.0
		_confetti.initial_velocity_max = 3.6
		_confetti.gravity = Vector3(0, -4.0, 0)
		_confetti.angular_velocity_min = -360.0
		_confetti.angular_velocity_max = 360.0
		_confetti.damping_min = 0.5
		_confetti.damping_max = 1.2
		var cr := Gradient.new()
		cr.offsets = PackedFloat32Array([0.0, 0.25, 0.5, 0.75, 1.0])
		cr.colors = PackedColorArray([Ui.MINT, Ui.GOLD, Ui.PINK, Color("7cc7ff"), Color("b388ff")])
		_confetti.color_initial_ramp = cr
		var q := QuadMesh.new()
		q.size = Vector2(0.05, 0.08)
		var m := StandardMaterial3D.new()
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		m.vertex_color_use_as_albedo = true
		m.cull_mode = BaseMaterial3D.CULL_DISABLED
		q.material = m
		_confetti.mesh = q
		_pivot.add_child(_confetti)
	_confetti.restart()


func reset_view() -> void:
	_yaw_goal = 0.0
	_dist = START_DIST


func _gui_input(event: InputEvent) -> void:
	if event is InputEventMouseButton:
		var mb := event as InputEventMouseButton
		if mb.button_index == MOUSE_BUTTON_LEFT:
			_drag = mb.pressed
			if mb.double_click:
				reset_view()
		elif mb.pressed and mb.button_index in [MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN]:
			_dist = clampf(_dist * (0.92 if mb.button_index == MOUSE_BUTTON_WHEEL_UP else 1.08), DIST.x, DIST.y)
		accept_event()
	elif event is InputEventMouseMotion and _drag:
		_yaw_goal += (event as InputEventMouseMotion).relative.x * 0.012
		_idle_t = 0.0
		accept_event()
	elif event is InputEventMagnifyGesture:
		_dist = clampf(_dist / maxf((event as InputEventMagnifyGesture).factor, 0.01), DIST.x, DIST.y)
		accept_event()
	elif event is InputEventPanGesture:
		_yaw_goal -= (event as InputEventPanGesture).delta.x * 0.05
		accept_event()


func _process(delta: float) -> void:
	_idle_t += delta
	_yaw = lerpf(_yaw, _yaw_goal, minf(1.0, delta * 8.0))
	var sway := 0.0
	if not _drag and _idle_t > 3.0:   # left alone, the stage turns a little to and fro
		sway = sin((_idle_t - 3.0) * 0.5) * 0.18 * minf(1.0, (_idle_t - 3.0) / 2.0)
	_pivot.rotation.y = _yaw + sway
	_acts = maxf(0.0, _acts - delta)
	if _acts == 0.0 and (character == null or character.position.length() < 0.02):   # (a celebration's run ends with the walk back)
		_act = ""
	if Layout.phone and size.x > 0.0 and size.y > 0.0:
		_phone_camera(delta)
	else:
		_place_camera()


func _place_camera() -> void:
	if _cam == null:
		return
	_cam.position = CAM_TARGET + Vector3(0.0, 0.55, 1.0).normalized() * _dist
	_cam.look_at(CAM_TARGET + Vector3(0, 0.12, 0), Vector3.UP)


## A phone's camera: what its picture has to hold (_needs) fills the box's height, or its width in a narrow one. It goes
## back at once for a jump, and comes closer again in its own time. The person's zoom counts from there.
func _phone_camera(delta: float) -> void:
	var dir := PHONE_FROM.normalized()
	var now := [size, character, _worn, _side, _act]
	if now != _goal_for:
		if _goal_for.is_empty() or _goal_for[0] != size:
			_from = {}
		_goal_for = now
		_goal = CameraFit.frame(_needs(), dir, _cam.fov, size.x / size.y, CAM_TARGET, 40.0, PHONE_FILL)
	if _from.is_empty():
		_from = _goal
	var k := 1.0 - exp(-delta * (12.0 if float(_goal["dist"]) > float(_from["dist"]) else 2.5))
	_from = {"target": (_from["target"] as Vector3).lerp(_goal["target"], k), "dist": lerpf(_from["dist"], _goal["dist"], k)}
	_cam.position = (_from["target"] as Vector3) + dir * float(_from["dist"]) * _dist / START_DIST
	_cam.look_at(_from["target"], Vector3.UP)


## What a phone's picture has to hold now, as points in the stage's frame: the person with the room for a hat, what they
## wear and what stands beside them; higher while they jump, all round while they dance, and the way of a celebration.
func _needs() -> PackedVector3Array:
	var tall := character.head_top() if character != null else 1.3
	var jump := float(JUMPS.get(_act, 0.0))
	var boxes: Array[AABB] = [AABB(Vector3(-WIDE, 0.0, STAGE_Z.x), Vector3(2.0 * WIDE, tall + maxf(HAT, jump), STAGE_Z.y - STAGE_Z.x))]
	for b in _worn:
		for quarter in 4 if _act == "dance" else 1:
			var turned := Transform3D(Basis(Vector3.UP, quarter * PI / 2.0), Vector3.ZERO) * b
			boxes.append(AABB(turned.position, turned.size + Vector3(0.0, jump, 0.0)))
	if _side != null:
		boxes.append(AABB(_side.position - Vector3(0.55, _side.position.y, 0.55), Vector3(1.1, 1.1, 1.1)))
	if _act in Celebrate.ON_THE_SPOT:
		boxes[0].size.y = maxf(tall + HAT, 2.0 * Celebrate.FLIP_MID) + Celebrate.FLIP_HIGH
	elif Celebrate.ACTS.has(_act):
		for b: AABB in boxes.duplicate():
			for i in range(1, 13):
				boxes.append(AABB(b.position + Celebrate.travel(_act, i / 12.0, RUN_ROOM), b.size))
	var out := PackedVector3Array()
	for b in boxes:
		for i in 8:
			out.append(b.get_endpoint(i))
	return out


## The room of each thing the person wears, in their own frame as they stand (their bones at rest, whatever they do
## now), over the stage's floor (a cape made for tall people hangs through it on a short one).
func _worn_boxes() -> Array[AABB]:
	var out: Array[AABB] = []
	for slot: String in Wear.SLOTS + ["smack"]:
		var n: Variant = character.get_meta("worn_" + slot) if character.has_meta("worn_" + slot) else null
		if not (n is Node3D and is_instance_valid(n)):
			continue
		var box := _bounds(n)
		var p: Node = n
		while p is Node3D and p != character:
			var at := (p as Node3D).transform
			if p is BoneAttachment3D:
				at = character.skeleton.get_bone_global_rest(character.skeleton.find_bone((p as BoneAttachment3D).bone_name))
			elif p == character.model:
				at.origin = Vector3.ZERO   # (it jumps)
			box = at * box
			p = p.get_parent()
		if box.has_surface():
			out.append(box.intersection(AABB(Vector3(-9.0, 0.0, -9.0), Vector3(18.0, 9.0, 18.0))))
	return out
