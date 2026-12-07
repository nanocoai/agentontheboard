class_name OfficeFx
extends Node3D
## Short visual moments, as today's web office has them: coin bursts when work pays (the coins fly into the person), confetti, coloured puffs (a high
## five, a loss, coffee steam), a smack's debris, level-up rings, a soft screen flash, and score pops. Emitters are
## pooled and warmed up while the office loads, so the first moment of the day does not stutter.

const CONFETTI_POOL := 4
const PUFF_POOL := 6
const DEBRIS_POOL := 3
const DEBRIS_COLOURS := 4             ## colours per debris burst (fewer are repeated)
const CONFETTI_COLOURS := ["#ff3d7f", "#3dd6ff", "#ffe03d", "#5ff5d2", "#b388ff", "#ff8a3d"]   ## the web's

## TV mode: flashes are softer (no white-outs on a big screen).
var soft_flash := false
var _confetti: Array[GPUParticles3D] = []
var _ring_mat: StandardMaterial3D        ## every ring's material is a copy: this one keeps their shader alive
var _puffs: Array[GPUParticles3D] = []
var _puff_quad: QuadMesh               ## the puffs' look, shared with make_puffer()
var _puff_pm: ParticleProcessMaterial
var _debris: Array[GPUParticles3D] = []
var _next_confetti := 0
var _next_puff := 0
var _next_debris := 0
var _flash: ColorRect
var _flash_tween: Tween

var overlay: FloatText             ## 2D overlay for text pops (set by the office)
var _coin_mesh: CylinderMesh
var _coin_mat: StandardMaterial3D
## Thrown coins (the web's coinsP), drawn as one MultiMesh and moved here each frame: a coin flies up, and after
## COIN_HOME_S into its person (chiming now and then as it lands); one with nobody to go to falls and fades.
const MAX_COINS := 260
const COIN_HOME_S := 0.55
var people: Dictionary = {}            ## the office's characters (person id -> node): where thrown coins fly to
var _coins: MultiMesh
var _coins_warm := 2                  ## frames the first coin stays drawn, far below the floor (warm-up)
var _cp := PackedVector3Array()        ## position
var _cv := PackedVector3Array()        ## velocity
var _cr := PackedVector3Array()        ## rotation (Euler angles)
var _cw := PackedFloat32Array()        ## spin speed
var _ct := PackedFloat32Array()        ## age (below zero for the later coins of a burst: they turn later)
var _cl := PackedFloat32Array()        ## life left while falling
var _cto: Array = []                   ## the person each coin flies to, or null


func _ready() -> void:
	_coin_mesh = CylinderMesh.new()
	_coin_mesh.top_radius = 0.11      # the web's coin
	_coin_mesh.bottom_radius = 0.11
	_coin_mesh.height = 0.025
	_coin_mesh.radial_segments = 20
	_coin_mat = StandardMaterial3D.new()
	_coin_mat.albedo_color = Color(1.0, 0.78, 0.25)
	_coin_mat.metallic = 1.0
	_coin_mat.roughness = 0.28
	_coin_mat.emission_enabled = true
	_coin_mat.emission = Color(1.0, 0.6, 0.1)
	_coin_mat.emission_energy_multiplier = 0.35
	_coin_mesh.material = _coin_mat
	_coins = MultiMesh.new()
	_coins.transform_format = MultiMesh.TRANSFORM_3D
	_coins.mesh = _coin_mesh
	_coins.instance_count = MAX_COINS
	_coins.set_instance_transform(0, Transform3D(Basis(), Vector3(0, -50, 0)))
	_coins.visible_instance_count = 1   # warm-up: one coin far below the floor for the first frames
	var mmi := MultiMeshInstance3D.new()
	mmi.name = "Coins"
	mmi.multimesh = _coins
	mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mmi.custom_aabb = AABB(Vector3(-60, -60, -60), Vector3(120, 120, 120))   # never culled: coins go anywhere
	add_child(mmi)
	_make_confetti()
	_make_puffs()
	_make_debris()
	var layer := CanvasLayer.new()
	layer.layer = 3
	add_child(layer)
	_flash = ColorRect.new()
	_flash.color = Color(1, 1, 1, 0)
	_flash.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_flash.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	layer.add_child(_flash)
	# warm-up: emit once far below the floor so shaders and buffers are ready before the first real moment
	for w: GPUParticles3D in [_confetti[0], _puffs[0], _debris[0]]:
		w.position = Vector3(0, -50, 0)
		w.restart()
	_ring_mat = StandardMaterial3D.new()
	_ring_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_ring_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	# a ring that stays far below the floor: Godot builds the ring's render pipelines now, and builds them again
	# whenever the office's render settings change (the graphics level), so the first real ring never waits
	var keep := MeshInstance3D.new()
	keep.name = "RingWarm"
	keep.mesh = _ring_mesh(_ring_mat)
	keep.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	keep.position = Vector3(0, -50, 0)
	add_child(keep)


func _make_confetti() -> void:
	# the web's confetti: 0.09 x 0.05 m pieces from 1.4 m up, thrown up and out, falling at 6 m/s², landing and
	# lying on the floor, gone after 2.2-3.5 s (shrinking in the last half second)
	var quad := QuadMesh.new()
	quad.size = Vector2(0.09, 0.05)
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.vertex_color_use_as_albedo = true
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	quad.material = mat
	var grad := Gradient.new()
	grad.interpolation_mode = Gradient.GRADIENT_INTERPOLATE_CONSTANT
	grad.offsets = PackedFloat32Array()
	grad.colors = PackedColorArray()
	for i in CONFETTI_COLOURS.size():
		grad.add_point(float(i) / CONFETTI_COLOURS.size(), Color(CONFETTI_COLOURS[i]))
	var ramp := GradientTexture1D.new()
	ramp.gradient = grad
	var shrink := Curve.new()
	shrink.add_point(Vector2(0, 1))
	shrink.add_point(Vector2(0.84, 1))
	shrink.add_point(Vector2(1, 0))
	var shrink_tex := CurveTexture.new()
	shrink_tex.curve = shrink
	var pm := ParticleProcessMaterial.new()
	pm.direction = Vector3(0, 1, 0)
	pm.initial_velocity_min = 3.6
	pm.initial_velocity_max = 8.0
	pm.gravity = Vector3(0, -6.0, 0)
	pm.damping_min = 2.0
	pm.damping_max = 3.0
	pm.angular_velocity_min = -520.0
	pm.angular_velocity_max = 520.0
	pm.particle_flag_rotate_y = true
	pm.color_initial_ramp = ramp
	pm.scale_curve = shrink_tex
	pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	pm.emission_box_extents = Vector3(0.3, 0.0, 0.3)
	pm.lifetime_randomness = 0.37   # 2.2-3.5 s
	pm.collision_mode = ParticleProcessMaterial.COLLISION_RIGID
	pm.collision_friction = 1.0
	pm.collision_bounce = 0.0
	for i in CONFETTI_POOL:
		var p := GPUParticles3D.new()
		p.amount = 140
		p.one_shot = true
		p.explosiveness = 0.95
		p.lifetime = 3.5
		p.randomness = 0.0
		p.draw_pass_1 = quad
		p.process_material = pm.duplicate()   # its own: the spread is set per burst
		p.collision_base_size = 0.02
		p.emitting = false
		p.visibility_aabb = AABB(Vector3(-7, -2, -7), Vector3(14, 10, 14))
		# the floor under the burst: the pieces land and lie there
		var floor_box := GPUParticlesCollisionBox3D.new()
		floor_box.name = "Floor"
		floor_box.size = Vector3(16, 1, 16)
		floor_box.position = Vector3(0, -1.4 - 0.5, 0)
		p.add_child(floor_box)
		add_child(p)
		_confetti.append(p)


func _make_puffs() -> void:
	# the web's puffs: small soft balls (radius `size`) that rise at `up` m/s, swell a little and shrink away in
	# 0.6-1.1 s, at 55 % opacity
	var quad := QuadMesh.new()
	quad.size = Vector2(1, 1)
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.vertex_color_use_as_albedo = true
	mat.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	mat.billboard_keep_scale = true   # else a billboard drops each particle's scale and every puff is 1 m wide
	var g := Gradient.new()
	g.offsets = PackedFloat32Array([0.0, 0.55, 1.0])
	g.colors = PackedColorArray([Color(1, 1, 1, 1), Color(1, 1, 1, 0.85), Color(1, 1, 1, 0)])
	var tex := GradientTexture2D.new()
	tex.gradient = g
	tex.fill = GradientTexture2D.FILL_RADIAL
	tex.fill_from = Vector2(0.5, 0.5)
	tex.fill_to = Vector2(1.0, 0.5)
	tex.width = 64
	tex.height = 64
	mat.albedo_texture = tex
	quad.material = mat
	var swell := Curve.new()
	for k in 11:
		var x := k / 10.0
		swell.add_point(Vector2(x, (0.6 + 1.6 * x) * (1.0 - 0.8 * x)))
	var swell_tex := CurveTexture.new()
	swell_tex.curve = swell
	var pm := ParticleProcessMaterial.new()
	pm.direction = Vector3(0, 1, 0)
	pm.spread = 18.0
	pm.gravity = Vector3.ZERO
	pm.scale_curve = swell_tex
	pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	pm.emission_box_extents = Vector3(0.12, 0.0, 0.12)
	pm.lifetime_randomness = 0.45
	_puff_quad = quad
	_puff_pm = pm
	for i in PUFF_POOL:
		var p := make_puffer(16, 1.1, true)
		add_child(p)
		_puffs.append(p)


## An emitter of puffs for a caller to own (a smoke break's lit tip and its breath): `amount` balls a `lifetime`,
## all at once (one_shot) or one after another. Set its look with set_puff().
func make_puffer(amount: int, lifetime: float, one_shot: bool) -> GPUParticles3D:
	var p := GPUParticles3D.new()
	p.amount = amount
	p.one_shot = one_shot
	p.explosiveness = 1.0 if one_shot else 0.0
	p.lifetime = lifetime
	p.draw_pass_1 = _puff_quad
	p.process_material = _puff_pm.duplicate()   # its own: each puff keeps its colour, speed and size
	p.emitting = false
	p.visibility_aabb = AABB(Vector3(-2, -1, -2), Vector3(4, 4, 4))
	return p


## A puffer's look, as puff() takes it: colour (or a rainbow: each ball one of `rainbow`'s colours), rising at `up`
## m/s, balls about `size` m across their radius, starting up to `jit` m apart.
static func set_puff(p: GPUParticles3D, colour: Color, up: float, size: float, jit := 0.12,
		rainbow: PackedColorArray = PackedColorArray()) -> void:
	var pm := p.process_material as ParticleProcessMaterial
	pm.color = Color(colour.r, colour.g, colour.b, 0.55)
	pm.initial_velocity_min = up * 0.6
	pm.initial_velocity_max = up * 1.2
	pm.scale_min = 2.2 * size * 0.7
	pm.scale_max = 2.2 * size * 1.2
	pm.emission_box_extents = Vector3(jit, 0.0, jit)
	if rainbow.is_empty():
		pm.color_initial_ramp = null
		return
	var g := Gradient.new()
	g.interpolation_mode = Gradient.GRADIENT_INTERPOLATE_CONSTANT
	g.offsets = PackedFloat32Array()
	g.colors = PackedColorArray()
	for i in rainbow.size():
		g.add_point(float(i) / rainbow.size(), rainbow[i])
	var tex := GradientTexture1D.new()
	tex.gradient = g
	pm.color = Color(1, 1, 1, 0.55)
	pm.color_initial_ramp = tex


func _make_debris() -> void:
	# a smack's debris (the web's smackDebris): confetti-sized pieces in the smacker's colours, thrown up and out
	# from the head at 2-5.5 m/s, falling at 6 m/s², landing on the floor, gone after 1-1.8 s
	var quad := QuadMesh.new()
	quad.size = Vector2(0.09, 0.05)
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.vertex_color_use_as_albedo = true
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	quad.material = mat
	var shrink := Curve.new()
	shrink.add_point(Vector2(0, 1))
	shrink.add_point(Vector2(0.8, 1))
	shrink.add_point(Vector2(1, 0))
	var shrink_tex := CurveTexture.new()
	shrink_tex.curve = shrink
	for i in DEBRIS_POOL:
		var grad := Gradient.new()
		grad.interpolation_mode = Gradient.GRADIENT_INTERPOLATE_CONSTANT
		var offs := PackedFloat32Array()
		var cols := PackedColorArray()
		for k in DEBRIS_COLOURS:
			offs.append(float(k) / DEBRIS_COLOURS)
			cols.append(Color.WHITE)
		grad.offsets = offs
		grad.colors = cols
		var ramp := GradientTexture1D.new()
		ramp.gradient = grad
		var pm := ParticleProcessMaterial.new()
		pm.direction = Vector3(0, 1, 0)
		pm.spread = 45.0
		pm.initial_velocity_min = 2.4
		pm.initial_velocity_max = 6.4
		pm.gravity = Vector3(0, -6.0, 0)
		pm.damping_min = 2.0
		pm.damping_max = 3.0
		pm.angular_velocity_min = -690.0
		pm.angular_velocity_max = 690.0
		pm.particle_flag_rotate_y = true
		pm.color_initial_ramp = ramp
		pm.scale_curve = shrink_tex
		pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
		pm.emission_box_extents = Vector3(0.15, 0.0, 0.15)
		pm.lifetime_randomness = 0.44   # 1-1.8 s
		pm.collision_mode = ParticleProcessMaterial.COLLISION_RIGID
		pm.collision_friction = 1.0
		pm.collision_bounce = 0.0
		var p := GPUParticles3D.new()
		p.amount = 60
		p.one_shot = true
		p.explosiveness = 0.95
		p.lifetime = 1.8
		p.randomness = 0.0
		p.draw_pass_1 = quad
		p.process_material = pm
		p.collision_base_size = 0.02
		p.emitting = false
		p.visibility_aabb = AABB(Vector3(-5, -3, -5), Vector3(10, 8, 10))
		var floor_box := GPUParticlesCollisionBox3D.new()
		floor_box.name = "Floor"
		floor_box.size = Vector3(12, 1, 12)
		floor_box.position = Vector3(0, -2.0, 0)
		p.add_child(floor_box)
		add_child(p)
		_debris.append(p)


## A smack's debris: `count` pieces in `colours` thrown up and out from `at` (the victim's head); they land on the
## floor at height `floor_y`.
func debris(at: Vector3, colours: PackedColorArray, count: int, floor_y: float) -> void:
	if colours.is_empty():
		return
	var p := _debris[_next_debris]
	_next_debris = (_next_debris + 1) % _debris.size()
	var pm := p.process_material as ParticleProcessMaterial
	var grad := (pm.color_initial_ramp as GradientTexture1D).gradient
	var cols := PackedColorArray()
	for k in DEBRIS_COLOURS:
		cols.append(colours[k % colours.size()])
	grad.colors = cols
	p.amount_ratio = clampf(float(count) / float(p.amount), 0.05, 1.0)
	p.position = at
	(p.get_node("Floor") as Node3D).position = Vector3(0, floor_y - at.y - 0.5, 0)
	p.restart()


## Confetti over the floor point `at`, thrown from `rise` m up (the web's confetti(): 18 for a high five, 70 for a
## reward in feel C, 120 for a level-up; a wider `spread` throws them further). They land on that floor.
func confetti(at: Vector3, count := 40, spread := 1.5, rise := 1.4) -> void:
	var p := _confetti[_next_confetti]
	_next_confetti = (_next_confetti + 1) % _confetti.size()
	p.amount_ratio = clampf(float(count) / float(p.amount), 0.05, 1.0)
	(p.process_material as ParticleProcessMaterial).spread = rad_to_deg(atan(spread * 2.0 / 5.5)) * 1.15
	p.position = at + Vector3(0, rise, 0)
	(p.get_node("Floor") as Node3D).position = Vector3(0, -rise - 0.5, 0)
	p.restart()


## A puff of small soft balls (the web's puff(): yellow for a high five, red for a loss, white for steam), rising
## at `up` m/s, each about `size` m across its radius.
func puff(at: Vector3, colour: Color, count := 4, up := 0.6, size := 0.12) -> void:
	var p := _puffs[_next_puff]
	_next_puff = (_next_puff + 1) % _puffs.size()
	p.amount_ratio = clampf(float(count) / float(p.amount), 0.05, 1.0)
	p.position = at
	set_puff(p, colour, up, size)
	p.restart()


## A ring on the floor that grows and fades (level-ups: three, in gold, mint and pink; a smack's hit).
func ring(at: Vector3, colour := Color("ffd23d"), big := 1.0) -> void:
	var m := MeshInstance3D.new()
	var mat := _ring_mat.duplicate() as StandardMaterial3D   # the kept one's shader, already built
	mat.albedo_color = colour
	m.mesh = _ring_mesh(mat)
	m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	m.position = Vector3(at.x, at.y + 0.06, at.z)
	m.scale = Vector3.ONE * 0.3
	add_child(m)
	var tw := m.create_tween().set_parallel(true)
	tw.tween_property(m, "scale", Vector3.ONE * (0.3 + 3.2 * big), 1.2).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)
	tw.tween_property(m, "position:y", at.y + 0.66, 1.2)
	tw.tween_property(mat, "albedo_color:a", 0.0, 1.2)
	tw.chain().tween_callback(m.queue_free)


static func _ring_mesh(mat: Material) -> TorusMesh:
	var torus := TorusMesh.new()
	torus.inner_radius = 0.505
	torus.outer_radius = 0.595
	torus.rings = 48
	torus.ring_segments = 8
	torus.material = mat
	return torus


## A short white flash over the screen (0..1), softer in TV mode.
func flash(v: float) -> void:
	if _flash == null:
		return
	var a := maxf(_flash.color.a, v * (0.3 if soft_flash else 1.0) * 0.6)
	_flash.color = Color(1, 1, 1, a)
	if _flash_tween:
		_flash_tween.kill()
	_flash_tween = create_tween().set_ignore_time_scale(true)
	_flash_tween.tween_property(_flash, "color:a", 0.0, 0.35)


## Coins from high over the office (`at`): a combo's shower (power 0.5), the fever's rain (0.3). They too fly into
## the person nearest, as the web's do; a shower waits when the office already has nearly the most coins.
func coin_rain(at: Vector3, count: int = 14, power := 0.3) -> void:
	if _cp.size() < MAX_COINS - 20:
		coin_burst(at + Vector3(0, 1.0, 0), count, null, power)


## Coins thrown up from 0.3 m over `at` (the web's coinBurst): after a moment each one flies into `to`, else the
## person nearest `at`, and now and then chimes as it lands; with nobody to fly to they fall and fade. `power`:
## how hard they are thrown (1 for a reward).
func coin_burst(at: Vector3, count: int = 12, to: Node3D = null, power := 1.0) -> void:
	var tgt: Node3D = to if to != null else _nearest(at)
	for i in count:
		if _cp.size() >= MAX_COINS:
			return
		_cp.append(at + Vector3(0, 0.3, 0))
		_cv.append(Vector3(randf_range(-1.6, 1.6), randf_range(4.0, 7.0), randf_range(-1.6, 1.6)) * power)
		_cr.append(Vector3(randf() * 6.0, randf() * 6.0, 0.0))
		_cw.append(randf_range(8.0, 18.0))
		_ct.append(-i * 0.012)
		_cl.append(randf_range(1.8, 2.6))
		_cto.append(tgt)


## Coins in the air now.
func coins_flying() -> int:
	return _cp.size()


func _nearest(at: Vector3) -> Node3D:
	var best: Node3D = null
	var bd := INF
	for v: Variant in people.values():
		if not is_instance_valid(v):
			continue
		var n := v as Node3D
		if n == null or not n.is_inside_tree():
			continue
		var d := n.global_position.distance_squared_to(at)
		if d < bd:
			bd = d
			best = n
	return best


## The thrown coins, one step (the web's stepParticles): spin; a coin whose turn has come flies into its person
## (at the chest) and lands; the others fall and fade. Then the MultiMesh gets their places.
func _process(delta: float) -> void:
	if _cp.is_empty():
		if _coins_warm > 0:
			_coins_warm -= 1
		elif _coins.visible_instance_count != 0:
			_coins.visible_instance_count = 0
		return
	_coins_warm = 0
	var i := _cp.size() - 1
	while i >= 0:
		var t := _ct[i] + delta
		_ct[i] = t
		var w := _cw[i] * delta
		_cr[i] = _cr[i] + Vector3(w, w * 0.6, 0.0)
		var tv: Variant = _cto[i]
		if tv != null and not is_instance_valid(tv):
			_cto[i] = null   # the person left: the coin falls
			tv = null
		if tv != null and t > COIN_HOME_S:
			var aim: Vector3 = (tv as Node3D).global_position + Vector3(0, 1.0, 0) - _cp[i]
			var d := aim.length()
			if d < 0.28 or t > 2.4:
				if randf() < 0.25:
					Sfx.chime()
				_drop_coin(i)
				i -= 1
				continue
			_cv[i] = _cv[i].lerp(aim * (minf(14.0, 4.0 + t * 9.0) / d), minf(1.0, delta * 7.0))
			_cp[i] = _cp[i] + _cv[i] * delta
		else:
			var v := _cv[i] + Vector3(0, -14.0 * delta, 0)
			_cv[i] = v
			_cp[i] = _cp[i] + v * delta
			var life := _cl[i] - delta
			if _cp[i].y < 0.3:
				life = minf(life, 0.15)
			_cl[i] = life
			if life <= 0.0:
				_drop_coin(i)
				i -= 1
				continue
		i -= 1
	var n := _cp.size()
	for k in n:
		var s := maxf(0.35, 1.0 - (_ct[k] - COIN_HOME_S) * 0.5) if _cto[k] != null and _ct[k] > COIN_HOME_S \
			else minf(1.0, _cl[k] * 2.5)
		_coins.set_instance_transform(k, Transform3D(Basis.from_euler(_cr[k]).scaled(Vector3(s, s, s)), _cp[k]))
	_coins.visible_instance_count = n


## Takes coin i out: the last coin takes its place (it has had its step this frame already).
func _drop_coin(i: int) -> void:
	var last := _cp.size() - 1
	if i != last:
		_cp[i] = _cp[last]
		_cv[i] = _cv[last]
		_cr[i] = _cr[last]
		_cw[i] = _cw[last]
		_ct[i] = _ct[last]
		_cl[i] = _cl[last]
		_cto[i] = _cto[last]
	_cp.resize(last)
	_cv.resize(last)
	_cr.resize(last)
	_cw.resize(last)
	_ct.resize(last)
	_cl.resize(last)
	_cto.resize(last)


## A score pop over a person (FloatText.pop): "up" for a gain, "down" for a loss, "gift"; `juicy` in feel C.
func pop(who: Node3D, text: String, sub := "", kind := "up", juicy := false) -> void:
	if overlay and who:
		overlay.pop(who, text, sub, kind, float(who.def.get("height_m", 1.4)) if "def" in who else 1.4, juicy)
