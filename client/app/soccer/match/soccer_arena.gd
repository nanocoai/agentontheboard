class_name SoccerArena
extends Node3D
## The stand-in stadium round the pitch, where the stadium layout is not there (docs/worlds.md, contract 6): the light
## and the sky
## (day, or evening under floodlights), stands on all four sides, and the crowd. The world's people who are not
## playing stand at the front of the main stand as their own characters, and cheer at every goal; simple fans in
## the teams' colours fill the rest (one draw for all their bodies, one for their heads: soccer_fans.gdshader), and
## a side's fans jump when it scores.
##
## The match's frame, as SoccerPitch: the centre spot at 0, x along the pitch, z across, +z the near side.

const FANS_SHADER := preload("res://app/soccer/match/soccer_fans.gdshader")
const SKINS := ["#f3d2b8", "#e8c09c", "#d9a77f", "#f6dcc8", "#c98f6a", "#8d5a3c", "#5c3a28"]
const SHIRTS := ["#f4f1ea", "#2a2f38", "#d9d4c7", "#7d8691"]
const TIER_D := 0.85                ## a row's depth (m)
const TIER_H := 0.42                ## and its step up
const SEAT := 0.72                  ## room for one fan along a row

var plan: SoccerPlan
var evening := true
var env: Environment
var people: Array[OfficeCharacter] = []   ## the world's people in the front row
var fans := 0
var _fan_mat: ShaderMaterial
var _cheer := [0.0, 0.0]
var _clock := 0.0
var _rng := RandomNumberGenerator.new()


## Builds the stadium for the plan's pitch; `watchers`: the people to seat (their ids); `office`: the office, for
## their characters as it draws them.
func setup(p: SoccerPlan, watchers: Array[String], office: Node, is_evening: bool) -> void:
	plan = p
	evening = is_evening
	name = "Arena"
	_rng.seed = 7
	_light()
	_stands()
	_seat_people(watchers, office)


## A goal for team 0 (home) or 1 (away): its fans jump and the people stand and cheer.
func cheer(team: int) -> void:
	if team >= 0 and team < 2:
		_cheer[team] = 1.0
	for c in people:
		if is_instance_valid(c):
			c.do_act("cheer", _rng.randf_range(2.2, 3.4))


## Real time: the fans' beat and their cheers fading.
func update(dt: float) -> void:
	_clock += dt
	for i in 2:
		_cheer[i] = maxf(0.0, float(_cheer[i]) - dt / 6.0)
	if _fan_mat != null:
		_fan_mat.set_shader_parameter("clock", _clock)
		_fan_mat.set_shader_parameter("cheer_home", minf(1.0, float(_cheer[0]) * 1.6))
		_fan_mat.set_shader_parameter("cheer_away", minf(1.0, float(_cheer[1]) * 1.6))


# --- light and sky -----------------------------------------------------------------------------------------------------

func _light() -> void:
	env = Environment.new()
	var sky := Sky.new()
	var sm := ProceduralSkyMaterial.new()
	if evening:
		sm.sky_top_color = Color("101a33")
		sm.sky_horizon_color = Color("5a5470")
		sm.ground_horizon_color = Color("2b2a33")
		sm.ground_bottom_color = Color("15161b")
		sm.sun_angle_max = 1.0
		sm.sky_energy_multiplier = 0.55
	else:
		sm.sky_top_color = Color("4f86c6")
		sm.sky_horizon_color = Color("b9d3ea")
		sm.ground_horizon_color = Color("9fb3c2")
		sm.ground_bottom_color = Color("4d5560")
		sm.sky_energy_multiplier = 1.0
	sky.sky_material = sm
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_energy = 0.3 if evening else 0.8
	env.tonemap_mode = Environment.TONE_MAPPER_AGX
	env.tonemap_exposure = 1.0
	env.glow_enabled = true
	env.glow_intensity = 0.6
	env.glow_bloom = 0.02
	env.glow_hdr_threshold = 1.2
	env.ssao_enabled = true
	env.ssao_radius = 1.2
	env.ssao_intensity = 1.2
	env.fog_enabled = true
	env.fog_light_color = Color("39405a") if evening else Color("c6d6e6")
	env.fog_density = 0.0016 if plan.L < 30.0 else 0.001
	env.fog_sky_affect = 0.2
	env.adjustment_enabled = true
	env.adjustment_saturation = 1.08
	env.adjustment_contrast = 1.05
	Quality.apply_env(env)
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	# the key light: the sun by day; by night a soft light from high above, standing in for the floodlights'
	# shadows (the towers' own lights cast none, for speed)
	var key := DirectionalLight3D.new()
	key.name = "Key"
	key.rotation_degrees = Vector3(-58.0, 28.0, 0.0) if not evening else Vector3(-72.0, -20.0, 0.0)
	key.light_color = Color("fff1de") if not evening else Color("dfe8ff")
	key.light_energy = 1.35 if not evening else 0.55
	key.shadow_enabled = true
	key.shadow_blur = 1.0
	key.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	key.directional_shadow_max_distance = maxf(60.0, plan.L * 2.4)
	add_child(key)
	if evening:
		_towers()


## A floodlight tower at each corner: a mast, a lit panel, and a spot on the pitch.
func _towers() -> void:
	var h := clampf(plan.L * 0.7, 14.0, 32.0)
	var mast_m := StandardMaterial3D.new()
	mast_m.albedo_color = Color("4a5160")
	mast_m.metallic = 0.6
	mast_m.roughness = 0.4
	var lamp_m := StandardMaterial3D.new()
	lamp_m.albedo_color = Color(1, 1, 1)
	lamp_m.emission_enabled = true
	lamp_m.emission = Color("fff6e0")
	lamp_m.emission_energy_multiplier = 6.0
	for sx: float in [-1.0, 1.0]:
		for sz: float in [-1.0, 1.0]:
			var base := Vector3(sx * (plan.L + 8.0), 0.0, sz * (plan.W + 10.0))
			var mast := MeshInstance3D.new()
			var cy := CylinderMesh.new()
			cy.top_radius = 0.22
			cy.bottom_radius = 0.38
			cy.height = h
			cy.radial_segments = 10
			mast.mesh = cy
			mast.material_override = mast_m
			mast.position = base + Vector3(0, h * 0.5, 0)
			add_child(mast)
			var lamp := MeshInstance3D.new()
			var bm := BoxMesh.new()
			bm.size = Vector3(3.2, 1.8, 0.3)
			lamp.mesh = bm
			lamp.material_override = lamp_m
			lamp.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			var top := base + Vector3(0, h + 0.6, 0)
			lamp.position = top
			add_child(lamp)
			lamp.transform = lamp.transform.looking_at(Vector3.ZERO, Vector3.UP)   # in the arena's frame (not in the tree yet)
			var s := SpotLight3D.new()
			s.position = top - top.normalized() * 0.4
			add_child(s)
			s.transform = s.transform.looking_at(Vector3(-sx * plan.L * 0.25, 0.0, -sz * plan.W * 0.2), Vector3.UP)
			s.light_color = Color("fff3dc")
			s.light_energy = 1.4 + plan.L * 0.03
			s.spot_range = top.length() * 2.2
			s.spot_angle = 48.0
			s.spot_attenuation = 0.9
			s.shadow_enabled = false


# --- the stands ----------------------------------------------------------------------------------------------------------

func _stands() -> void:
	# plain concrete (the pack's worn concrete stays out of the web build, so every build draws the same)
	var concrete := StandardMaterial3D.new()
	concrete.albedo_color = Color("8d8a84")
	concrete.roughness = 0.9
	var seat_m := StandardMaterial3D.new()
	seat_m.albedo_color = Color("2f3a4a")
	seat_m.roughness = 0.6
	var big := plan.L >= 30.0
	var rows_side := 12 if big else 8
	var rows_end := 8 if big else 5
	var gap := plan.run_off + 1.4
	var spots: Array[Dictionary] = []   ## each fan: {pos, facing, side}
	# the main stand (far side), the near one (under the camera), and one behind each goal
	var long_len := plan.L * 2.0 + 6.0
	spots.append_array(_stand(Vector3(0, 0, -(plan.W + gap)), 0.0, long_len, rows_side, concrete, seat_m, "far"))
	spots.append_array(_stand(Vector3(0, 0, plan.W + gap), PI, long_len, rows_side, concrete, seat_m, "near"))
	var end_len := plan.W * 2.0 + 2.0
	spots.append_array(_stand(Vector3(-(plan.L + gap), 0, 0), PI / 2.0, end_len, rows_end, concrete, seat_m, "left"))
	spots.append_array(_stand(Vector3(plan.L + gap, 0, 0), -PI / 2.0, end_len, rows_end, concrete, seat_m, "right"))
	_fill(spots)


## One stand: rows stepping up and back from `front` (the front row's middle, at the pitch's edge), facing the pitch
## (`yaw` turns +z of its own frame toward the pitch... the rows run along its x). Gives the fans' places.
func _stand(front: Vector3, yaw: float, length: float, rows: int, concrete: Material, seat_m: Material,
		which: String) -> Array[Dictionary]:
	var s := Node3D.new()
	s.name = "Stand_" + which
	s.position = front
	s.rotation.y = yaw
	add_child(s)
	var out: Array[Dictionary] = []
	for r in rows:
		var h := TIER_H * (r + 1)
		var z := -TIER_D * (r + 0.5)
		var step := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = Vector3(length, h, TIER_D)
		step.mesh = bm
		step.material_override = concrete
		step.position = Vector3(0, h * 0.5, z)
		s.add_child(step)
		# a seat bench along the row
		var bench := MeshInstance3D.new()
		var sb := BoxMesh.new()
		sb.size = Vector3(length - 0.4, 0.12, 0.34)
		bench.mesh = sb
		bench.material_override = seat_m
		bench.position = Vector3(0, h + 0.06, z - 0.1)
		bench.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		s.add_child(bench)
		var n := int(length / SEAT)
		for i in n:
			var x := -length * 0.5 + SEAT * (i + 0.5)
			out.append({"pos": s.transform * Vector3(x, h + 0.12, z - 0.05), "yaw": yaw, "which": which, "row": r,
				"x": x / length})
	# the back wall and a roof over the main stand
	var back_h := TIER_H * rows + 2.6
	var wall := MeshInstance3D.new()
	var wm := BoxMesh.new()
	wm.size = Vector3(length + 1.0, back_h, 0.4)
	wall.mesh = wm
	wall.material_override = concrete
	wall.position = Vector3(0, back_h * 0.5, -TIER_D * rows - 0.2)
	s.add_child(wall)
	if which == "far":   # the near stand has none: the main camera films from over it
		var roof := MeshInstance3D.new()
		var rm := BoxMesh.new()
		rm.size = Vector3(length + 1.0, 0.25, TIER_D * rows * 0.75)
		roof.mesh = rm
		var roof_m := StandardMaterial3D.new()
		roof_m.albedo_color = Color("dfe3ea")
		roof_m.roughness = 0.5
		roof.material_override = roof_m
		roof.position = Vector3(0, back_h + 0.1, -TIER_D * rows * 0.62)
		roof.rotation.x = -0.12
		s.add_child(roof)
		if evening:
			var strip := MeshInstance3D.new()
			var st := BoxMesh.new()
			st.size = Vector3(length * 0.9, 0.12, 0.3)
			strip.mesh = st
			var lm := StandardMaterial3D.new()
			lm.albedo_color = Color.WHITE
			lm.emission_enabled = true
			lm.emission = Color("fff4dc")
			lm.emission_energy_multiplier = 3.0
			strip.material_override = lm
			strip.position = Vector3(0, back_h - 0.1, -TIER_D * rows * 0.3)
			strip.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			s.add_child(strip)
	return out


## The fans: most seats taken, home fans on the left of the main stands and behind the left goal, away fans on the
## right; shirts mostly in their side's colour. The middle of the main stand's front row stays free for the people.
func _fill(spots: Array[Dictionary]) -> void:
	var cap := 2600
	var keep := minf(0.82, float(cap) / maxf(1.0, float(spots.size())))
	var cols := [plan.tl.teams[0].colour, plan.tl.teams[1].colour]
	var picked: Array[Dictionary] = []
	for sp in spots:
		if sp.which == "far" and int(sp.row) == 0 and absf(float(sp.x)) < 0.22:
			continue
		if _rng.randf() > keep:
			continue
		picked.append(sp)
	fans = picked.size()
	if fans == 0:
		return
	_fan_mat = ShaderMaterial.new()
	_fan_mat.shader = FANS_SHADER
	var body := CapsuleMesh.new()
	body.radius = 0.21
	body.height = 0.78
	body.radial_segments = 8
	body.rings = 2
	var head := SphereMesh.new()
	head.radius = 0.13
	head.height = 0.26
	head.radial_segments = 8
	head.rings = 4
	var bodies := _multimesh(body, picked.size())
	var heads := _multimesh(head, picked.size())
	for i in picked.size():
		var sp: Dictionary = picked[i]
		var side := 0 if float(sp.x) < 0.0 else 1
		if sp.which == "left":
			side = 0
		elif sp.which == "right":
			side = 1
		elif sp.which == "near":
			side = 1 - side     # the near stand is turned half round: its left is the pitch's right
		var shirt: Color = cols[side] if _rng.randf() < 0.72 else Color(SHIRTS[_rng.randi() % SHIRTS.size()])
		shirt = shirt.lightened(_rng.randf_range(-0.12, 0.12)) if _rng.randf() < 0.5 else shirt.darkened(_rng.randf_range(0.0, 0.15))
		var pos: Vector3 = sp.pos
		var yaw: float = sp.yaw
		var b := Basis(Vector3.UP, yaw + _rng.randf_range(-0.25, 0.25))
		var k := _rng.randf_range(0.9, 1.1)
		bodies.set_instance_transform(i, Transform3D(b.scaled(Vector3.ONE * k), pos + Vector3(0, 0.36 * k, 0)))
		heads.set_instance_transform(i, Transform3D(b.scaled(Vector3.ONE * k), pos + Vector3(0, 0.88 * k, 0)))
		bodies.set_instance_color(i, shirt)
		heads.set_instance_color(i, Color(SKINS[_rng.randi() % SKINS.size()]))
		var custom := Color(float(side), _rng.randf(), _rng.randf(), 0.0)
		bodies.set_instance_custom_data(i, custom)
		heads.set_instance_custom_data(i, custom)
	for mm: MultiMesh in [bodies, heads]:
		var mi := MultiMeshInstance3D.new()
		mi.multimesh = mm
		mi.material_override = _fan_mat
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(mi)


func _multimesh(mesh: Mesh, n: int) -> MultiMesh:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.use_custom_data = true
	mm.mesh = mesh
	mm.instance_count = n
	return mm


## The world's people who are not playing, as their characters, standing at the front of the main stand, in the
## middle (the broadcast camera faces it).
func _seat_people(ids: Array[String], office: Node) -> void:
	var front_z := -(plan.W + plan.run_off + 1.4) - TIER_D * 0.5
	var y := TIER_H
	var n := mini(ids.size(), int(plan.L * 2.0 * 0.44 / 1.2))
	for i in n:
		var holder := Node3D.new()
		holder.name = "Watcher_%d" % i
		var x := (float(i) - (n - 1) * 0.5) * 1.2
		holder.position = Vector3(x, y, front_z)
		add_child(holder)
		var c := PadelView.make_character(ids[i], office, holder)
		if c == null:
			holder.queue_free()
			continue
		c.set_base("idle")
		people.append(c)
