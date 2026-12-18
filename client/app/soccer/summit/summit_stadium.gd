# SPDX-License-Identifier: Apache-2.0
extends Node3D
## The live surfaces in Summit Stadium. All overrides are local to this floor.
## A subsequent match at the club keeps the materials in the shared mesh files.

const Kit := preload("res://app/soccer/summit/summit_kit.gd")
const BALL := preload("res://app/soccer/summit/summit_ball.gdshader")
const Crowd := preload("res://app/soccer/summit/summit_crowd.gd")
const STREAMERS := preload("res://app/soccer/summit/summit_streamers.gdshader")
const FLAG := preload("res://app/soccer/summit/summit_flag.gdshader")
const FANS := preload("res://app/soccer/summit/summit_fans.gdshader")
const BLADES := preload("res://app/soccer/summit/summit_blades.gdshader")
const SKY := preload("res://app/soccer/summit/summit_sky.gdshader")
const LAND := preload("res://app/soccer/summit/summit_massif.gdshader")
const TOWERS := preload("res://app/soccer/summit/summit_towers.gdshader")
const LED := preload("res://app/soccer/summit/summit_ribbon.gdshader")
const NET := preload("res://app/soccer/summit/summit_net.gdshader")
const NOISE := "res://packs/soccer/assets/textures/grass005/turf_noise.png"

var _shaders := {}
var _net: ShaderMaterial
var _led: ShaderMaterial
var _fans: ShaderMaterial
var _goals: Array[SoccerTimeline.Moment] = []
var _on_pitch := 0
var _glow := 0.0
var _ribbons: MultiMeshInstance3D
var _confetti: ShaderMaterial
var _replay_camera: Camera3D
var _edges := {}


func setup(floors: Node3D, cycle: EveningCycle, turf: PitchTurf) -> void:
	name = "Summit"
	_shaders["firmament"] = _material(SKY)
	_shaders["firmament"].set_shader_parameter("cloud", load(NOISE))
	_shaders["massif"] = _material(LAND)
	_shaders["massif"].set_shader_parameter("grit", load(NOISE))
	_shaders["towers"] = _material(TOWERS)
	_net = _material(NET)
	_led = _material(LED)
	_fans = _material(FANS)
	_shaders["pennant"] = _material(FLAG)
	var active := 0.0 if Layout.less_motion.call() else 1.0
	_led.set_shader_parameter("motion", active)
	_fans.set_shader_parameter("motion", active)
	_shaders["pennant"].set_shader_parameter("motion", active)
	if active > 0.0:
		_jets()
	var gallery := Crowd.new()
	add_child(gallery)
	gallery.populate(_fans)
	process_priority = 4 # after the two camera rigs
	for edge: String in ["WestCanopy", "EastCanopy", "Canopies", "WestGallery", "CornerGallery", "SouthGallery", "EastGallery"]:
		_edges[edge] = []
	for block in gallery.get_children():
		var group: String = block.get_meta("gallery")
		if _edges.has(group):
			_edges[group].append(block)
	_shaders["supporter"] = _fans
	_shaders["ribbon"] = _led
	_shaders["rope"] = _net
	for mi: MeshInstance3D in floors.find_children("*", "MeshInstance3D", true, false):
		if _edges.has(String(mi.name)):
			_edges[String(mi.name)].append(mi)
		var mesh := mi.mesh as ArrayMesh
		if mesh == null:
			continue
		for s in mesh.get_surface_count():
			var key := mesh.surface_get_name(s)
			if _shaders.has(key):
				mi.set_surface_override_material(s, _shaders[key])
	if turf != null:
		for material in turf.materials:
			_greens(material)
		if turf.blades != null:
			var blades := turf.blades.material_override as ShaderMaterial
			blades.shader = BLADES
			blades.render_priority = -4
			_greens(blades)
	cycle.changed.connect(_evening)
	_evening(cycle.m)


## A replay uses the same world from its own viewport. The ordinary camera
## resumes automatically when the replay closes and its camera leaves the tree.
func follow(camera: Camera3D) -> void:
	_replay_camera = camera


func _process(_delta: float) -> void:
	var cam := _replay_camera
	if not is_instance_valid(cam) or not cam.is_inside_tree():
		cam = get_viewport().get_camera_3d()
	if cam != null:
		_frame(to_local(cam.global_position))


## Keep the touchline, field and people visible at the limits of the orbit.
## A roof can be in the way when its seats are still well below the picture.
func _frame(p: Vector3) -> void:
	_edge("EastCanopy", p.x < 27.2 or p.y > 24.0)
	_edge("WestCanopy", p.x > -16.3 or p.y > 24.0)
	_edge("Canopies", p.z > -12.5 or p.y > 24.0)
	_edge("EastGallery", p.x < 30.5 or p.y > 12.0)
	_edge("WestGallery", p.x > -17.45 or p.y > 12.0)
	_edge("CornerGallery", p.x > -13.3 or p.z < 8.5 or p.y > 12.0)
	_edge("SouthGallery", p.z < 14.9 or p.y > 6.2)


func _edge(group: String, shown: bool) -> void:
	for part: Node3D in _edges[group]:
		if part.visible != shown:
			part.visible = shown


static func _material(shader: Shader) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = shader
	return m


static func _greens(m: ShaderMaterial) -> void:
	if m == null:
		return
	m.set_shader_parameter("grass_tint", Vector3(0.28, 0.85, 1.75))
	m.set_shader_parameter("evening_tint", Vector3(0.86, 0.97, 0.86))
	m.set_shader_parameter("wear", 0.64)
	m.set_shader_parameter("stripe_w", 2.5)
	m.set_shader_parameter("stripe_view", 0.057)
	m.set_shader_parameter("stripe_tone", 0.027)
	m.set_shader_parameter("chalk", Color("f3fff7"))


func _evening(m: float) -> void:
	for material: ShaderMaterial in _shaders.values():
		material.set_shader_parameter("evening", m)


func club(c: OfficeCharacter) -> void:
	Kit.dress(c)


func team(c: OfficeCharacter, colour: Color) -> void:
	Kit.dress(c, colour)


func match_ball(ball: MeshInstance3D) -> void:
	ball.material_override = _material(BALL)


func start_match(view: Node3D, plan: SoccerPlan, ball: MeshInstance3D) -> void:
	match_ball(ball)
	_take_pitch(view, plan)
	view.tree_exiting.connect(_finish.bind(_on_pitch), CONNECT_ONE_SHOT)


## The watch can replace a live match with a replay for a while. The live
## view keeps running from its own clock and takes the lights back on return.
func _take_pitch(view: Node3D, plan: SoccerPlan) -> void:
	_on_pitch = view.get_instance_id()
	_goals = plan.tl.goals()
	for m: ShaderMaterial in [_fans, _shaders["pennant"]]:
		m.set_shader_parameter("home", plan.tl.teams[0].colour)
		m.set_shader_parameter("away", plan.tl.teams[1].colour)


## Called by the same clock that positions the ball. A pause, replay or seek
## therefore puts the net and score lights in the right state on the same frame.
func play_at(view: Node3D, plan: SoccerPlan, t: float) -> void:
	if _on_pitch != view.get_instance_id():
		_take_pitch(view, plan)
	var leg := plan.leg_at(t)
	if leg != null and leg.kind == "net" and t >= leg.t0:
		var age := t - leg.t0
		_net.set_shader_parameter("hit", leg.b)
		_net.set_shader_parameter("stretch", 0.34 * smoothstep(0.045, 0.222, age) * exp(-maxf(0.0, age - 0.222) * 3))
	else:
		_net.set_shader_parameter("stretch", 0.0)
	for goal in _goals:
		if goal.t > t:
			break
		if t < goal.t + 4.4 and goal.side >= 0:
			var cheer := 1.0 - smoothstep(2.5, 4.4, t - goal.t)
			_led.set_shader_parameter("goal_colour", plan.tl.teams[goal.side].colour)
			_fans.set_shader_parameter("side", float(goal.side))
			if _ribbons != null:
				_ribbons.position.x = plan.goal_of(goal.side, goal.t).x * 1.09
				_confetti.set_shader_parameter("elapsed", t - goal.t)
				_confetti.set_shader_parameter("paint", plan.tl.teams[goal.side].colour)
				_ribbons.visible = t - goal.t < 4.05
			_cheer(cheer)
			return
	_cheer(0.0)


func _cheer(strength: float) -> void:
	if _glow != strength:
		_glow = strength
		if _ribbons != null and strength <= 0.0:
			_ribbons.visible = false
		_fans.set_shader_parameter("cheer", strength)
		_led.set_shader_parameter("cheer", strength)


func _finish(id: int) -> void:
	if id != _on_pitch:
		return
	_on_pitch = 0
	_goals.clear()
	_net.set_shader_parameter("stretch", 0.0)
	_cheer(0.0)


## One draw at goal time. The two launchers are outside the goal mouth, on the
## far side of the net. No run time particle simulation or replay state to seek.
func _jets() -> void:
	_confetti = _material(STREAMERS)
	var quad := QuadMesh.new()
	quad.size = Vector2(0.045, 0.124)
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_custom_data = true
	mm.mesh = quad
	mm.instance_count = 174
	var rng := RandomNumberGenerator.new()
	rng.seed = 3428
	for i in mm.instance_count:
		mm.set_instance_transform(i, Transform3D.IDENTITY)
		mm.set_instance_custom_data(i, Color(rng.randf(), rng.randf(), rng.randf(), float(i % 2)))
	_ribbons = MultiMeshInstance3D.new()
	_ribbons.name = "Confetti"
	_ribbons.multimesh = mm
	_ribbons.material_override = _confetti
	_ribbons.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_ribbons.custom_aabb = AABB(Vector3(-2, 0, -9), Vector3(5, 9, 18))
	_ribbons.visible = false
	add_child(_ribbons)


## A soft shadow directly under each player anchors them to the turf when the
## floodlights cast long shadows away from the camera. All share a single draw
## and the match's existing ball shadow gradient, even on the mobile renderer.
func contact_shadows(view: Node3D, count: int, source: StandardMaterial3D) -> MultiMesh:
	var contacts := MultiMeshInstance3D.new()
	contacts.name = "Footprints"
	contacts.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var m := source.duplicate() as StandardMaterial3D
	m.vertex_color_use_as_albedo = true
	m.albedo_color = Color(0.008, 0.021, 0.064, 0.537)
	m.render_priority = -3
	contacts.material_override = m
	var ground := PlaneMesh.new()
	ground.size = Vector2(1.21, 1.135)
	var batch := MultiMesh.new()
	batch.transform_format = MultiMesh.TRANSFORM_3D
	batch.use_colors = true
	batch.mesh = ground
	batch.instance_count = count
	batch.visible_instance_count = 0
	contacts.multimesh = batch
	view.add_child(contacts)
	return batch


func place_shadows(batch: MultiMesh, rigs: Array) -> void:
	batch.visible_instance_count = rigs.size()
	for rig in rigs:
		var p: Vector3 = rig.root.position
		var rise := clampf(float(rig.tilt.position.y) + p.y, 0.0, 0.55)
		var scale3 := Vector3.ONE * (1.0 + rise * 0.65)
		batch.set_instance_transform(rig.i, Transform3D(Basis.from_scale(scale3), Vector3(p.x, 0.026, p.z)))
		var opacity := (1.0 - rise * 1.125) if rig.root.visible else 0.0
		batch.set_instance_color(rig.i, Color(1, 1, 1, opacity))
