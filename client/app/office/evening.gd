class_name EveningCycle
extends Node
## Day and evening, as today's web office does them (the layout's "environment" block): m = 0 is day, 1 is
## evening. In auto mode m follows the office's clock (evening from 17:30 to 19:00, morning from 5:30 to 7:00):
## UTC plus the offset the feed gives (office.utc_offset_minutes and its next summer-time change), or this
## computer's own clock when the feed has none (a feed file). The person's light choice (Day, Evening, Auto) is kept
## in user://settings.cfg; TV mode always follows the clock.
## When the target changes, m eases toward it (rate 2.2/s), so a switch is an animated transition.
## It drives the sky (HDRI and hemisphere light for ambient and reflections, a gradient behind the building),
## the sun (with the web's slow cloud flicker) and the window fill, depth fog, glow, the grade (warm tint and
## vignette), the room lamps (group "office_lamps", meta day_energy / evening_energy), glowing materials
## (meta evening_gain) and the view through the window (the night view fades in, the drifting clouds fade out).
## A light's "evening_live" (the sun, the fill, the sky; a lamp's meta evening_live; hdri.evening_scale.live) is the
## evening as it is drawn, where that is another one than the "evening" the light bake was made with: the bakers
## (tools/build_*.gd, BakeKey) read "evening" only, so the look can change without a new bake.
## Light units: Godot multiplies light energy by pi where three.js does not, so energy = three.js intensity / pi.
## The web's warm tint multiplies the whole picture before tone mapping; here it multiplies every light colour,
## which is the same for lit surfaces and costs nothing.

signal changed(m: float)

enum Mode { DAY, EVENING, AUTO }

const MODE_NAMES := {Mode.DAY: "day", Mode.EVENING: "evening", Mode.AUTO: "auto"}
const SETTINGS := "user://settings.cfg"

## The strength warm_lamps lights a lamp at: far too little to change a pixel.
const WARM_ENERGY := 0.00001
## The render layer (20) warm_meshes gives the one mesh its lamps light, for their cull mask.
const WARM_LAYER := 1 << 19

const SKY_SHADER := preload("res://app/office/office_sky.gdshader")
const GRADE_SHADER := preload("res://app/office/grade.gdshader")

## The default pack's values (from today's web office); a layout's "environment" and "lights" override them.
const DEFAULTS := {
	"exposure": 1.02,
	"hdri": {"slug": "comfy_cafe", "intensity": 0.5, "rotation_y": 0.6, "evening_scale": {"objects": 0.42}},
	"bloom": {"day": [0.22, 0.4, 1.7], "evening": [0.52, 0.5, 0.95]},
	"grade": {"vignette": 0.22, "vignette_evening_add": 0.12, "tint": [1.03, 1.0, 0.95]},
	"background": {"stops": [0, 0.55, 1], "day": ["#f6e6cf", "#ecd2b2", "#d8b48f"], "evening": ["#141a33", "#231e3c", "#3d2b3d"]},
	"fog": {"near": 70.0, "far": 140.0, "day": "#e9cfae", "evening": "#221d33"},
	"evening": {"ease_rate_per_s": 2.2},
	"sun": {"position": [-17.5, 15, 4.5], "target": [2.5, 0, 1.5],
		"day": {"colour": "#ffd49e", "intensity": 3.78}, "evening": {"colour": "#9cb2ff", "intensity": 0.756}},
	"window_fill": {"position": [-24, 10, -2], "target": [0, 0, 0],
		"day": {"colour": "#ffd8a0", "intensity": 0.7}, "evening": {"colour": "#7d8fd0", "intensity": 0.32}},
	"sky": {"day": {"colour": "#dfe6ee", "ground_colour": "#6a4a30", "intensity": 0.45},
		"evening": {"colour": "#ffc490", "ground_colour": "#2a1c14", "intensity": 0.36}},
}

@export var env_path: NodePath = ^"../WorldEnvironment"
@export var sun_path: NodePath = ^"../Sun"

var mode := Mode.AUTO
var m := 0.0
var env: Environment
var sky_mat: ShaderMaterial
var sun: DirectionalLight3D
var fill: DirectionalLight3D
var grade: MeshInstance3D
var cfg: Dictionary = DEFAULTS.duplicate(true)
var tint := Color(1.03, 1.0, 0.95)
var glow_boost := 0.0             ## added to the glow strength (a party)
var _lamps: Array[Light3D] = []
var _lightmaps: Array = []        ## [LightmapGI, day data, evening data]: baked light per time of day
var _glows: Array = []            ## [BaseMaterial3D, base energy, gain]
var _day_view: MeshInstance3D     ## the view through the window by day (garden, rooftops)
var _night_view: MeshInstance3D   ## the view through the window at night (dark sky, moon, lit windows)
var _clouds: MeshInstance3D       ## clouds outside the window: they drift, and fade out in the evening
## TV mode follows the office's clock whatever the person chose; the choice comes back after TV mode.
var follow_clock := false
var _pinned := -1.0               ## --evening=<0..1>: hold m (benchmarks, screenshots)
var _applied := -1.0
var _clock_m := 0.0
var _clock_at := -1e9
var _t := 0.0
var _compat := RenderingServer.get_current_rendering_method() == "gl_compatibility"
var _sky_px := Vector2i.ZERO      ## Compatibility: the 3D view's size the sky shader has (screen_px)


func _ready() -> void:
	sun = get_node(sun_path) as DirectionalLight3D
	fill = DirectionalLight3D.new()
	fill.name = "WindowFill"
	get_parent().add_child.call_deferred(fill)
	env = _make_environment()
	(get_node(env_path) as WorldEnvironment).environment = env
	Quality.changed.connect(_on_quality)
	_setup_sun()
	grade = MeshInstance3D.new()   # the vignette: a full-screen quad, never culled (grade.gdshader)
	grade.name = "Grade"
	var quad := QuadMesh.new()
	quad.size = Vector2(2.0, 2.0)
	grade.mesh = quad
	grade.extra_cull_margin = 16384.0
	grade.ignore_occlusion_culling = true
	grade.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	grade.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	var gm := ShaderMaterial.new()
	gm.shader = GRADE_SHADER
	gm.render_priority = Material.RENDER_PRIORITY_MAX
	grade.material_override = gm
	add_child(grade)
	var a: Dictionary = Bench.parse_user_args()
	# the person's choice from the last start; benchmarks and screenshots never read it (their look is fixed)
	var saved := "auto" if Bench.enabled else String(_settings().get_value("office", "light", "auto"))
	var ev := String(a.get("evening", saved))
	match ev:
		"day":
			mode = Mode.DAY
		"evening":
			mode = Mode.EVENING
		"auto":
			mode = Mode.AUTO
		_:
			_pinned = clampf(float(ev), 0.0, 1.0)
	if a.has("evening-anim"):
		# start at day and switch to evening after the given seconds (to film or time the transition)
		_pinned = -1.0
		mode = Mode.DAY
		get_tree().create_timer(float(a["evening-anim"])).timeout.connect(func() -> void: set_mode(Mode.EVENING))
	m = _target()
	_apply()


## Called by the office once its floors are in: reads the layout's light values and finds lamps and glows.
func setup(layout: Dictionary, pack_dir: String, floors: Node) -> void:
	var e: Dictionary = layout.get("environment", {})
	for k in ["hdri", "bloom", "grade", "background", "fog", "evening"]:
		if e.has(k) and typeof(e[k]) == TYPE_DICTIONARY:
			(cfg[k] as Dictionary).merge(e[k], true)
	if e.has("renderer"):
		cfg["exposure"] = float(e["renderer"].get("exposure", cfg["exposure"]))
	for l: Dictionary in layout.get("lights", []):
		var id := String(l.get("id", ""))
		if id in ["sun", "window_fill", "sky"]:
			(cfg[id] as Dictionary).merge(l, true)
	var t: Array = cfg["grade"].get("tint", [1, 1, 1])
	tint = Color(t[0], t[1], t[2])
	var slug := String(cfg["hdri"].get("slug", ""))
	for cand in ["assets/hdris/%s_1k.exr" % slug, "assets/hdris/%s.exr" % slug, "assets/hdris/%s.hdr" % slug]:
		var p := pack_dir.path_join(cand)
		if slug != "" and ResourceLoader.exists(p):
			sky_mat.set_shader_parameter("hdri", load(p))
			break
	sky_mat.set_shader_parameter("hdri_rotation", float(cfg["hdri"].get("rotation_y", 0.0)))
	var stops: Array = cfg["background"].get("stops", [0, 0.55, 1])
	sky_mat.set_shader_parameter("bg_mid_at", float(stops[1]) if stops.size() > 2 else 0.55)
	_setup_sun()
	_static_lamp_shadows_off(floors)
	_lamps.clear()
	for n in get_tree().get_nodes_in_group("office_lamps"):
		if n is Light3D and n.has_meta("day_energy"):
			_lamps.append(n)
	_lightmaps.clear()
	for lm: LightmapGI in floors.find_children("*", "LightmapGI", true, false):
		if lm.light_data and lm.has_meta("evening_data"):
			_lightmaps.append([lm, lm.light_data, lm.get_meta("evening_data")])
	_glows.clear()
	var seen := {}
	for mi: MeshInstance3D in floors.find_children("*", "MeshInstance3D", true, false):
		if mi.mesh == null:
			continue
		for s in mi.mesh.get_surface_count():
			var mat := mi.get_active_material(s) as BaseMaterial3D
			if mat == null or seen.has(mat) or not mat.has_meta("evening_gain"):
				continue
			seen[mat] = true
			_glows.append([mat, float(mat.get_meta("base_energy", mat.emission_energy_multiplier)), float(mat.get_meta("evening_gain"))])
	_day_view = floors.find_child("window_city_day", true, false) as MeshInstance3D
	_night_view = _outside_plane(floors, "window_city_night")
	_clouds = _outside_plane(floors, "window_clouds")
	_applied = -1.0
	_apply()


## A lamp baked as static has its light and its shadows on the room in the floor's lightmap, and at run time it lights
## only what has no lightmap: the characters and what they hold. Its shadow flag stays on in the floor scene, because
## the bake reads it, but a live shadow would redraw six views of the room around the lamp whenever someone moves in
## its range, only to shade the characters (the web's lamps cast no shadows at all). So it goes off once the floors
## are in. On the bench office the shadow passes went from about 1,650 draw calls to about 510.
static func _static_lamp_shadows_off(floors: Node) -> void:
	for lm: LightmapGI in floors.find_children("*", "LightmapGI", true, false):
		if lm.light_data == null:
			continue
		var floor_root := lm.get_parent()
		for l in floor_root.find_children("*", "OmniLight3D", true, false) + floor_root.find_children("*", "SpotLight3D", true, false):
			if (l as Light3D).light_bake_mode == Light3D.BAKE_STATIC:
				(l as Light3D).shadow_enabled = false


## A plane of the view through the window, drawn as the web draws it (unlit, no fog), with its own copy of its
## material so the evening can fade it. Null when the layout has no such plane.
static func _outside_plane(floors: Node, node_name: String) -> MeshInstance3D:
	var mi := floors.find_child(node_name, true, false) as MeshInstance3D
	if mi == null or mi.mesh == null or mi.mesh.get_surface_count() == 0:
		return null
	var mat := mi.get_active_material(0) as BaseMaterial3D
	if mat == null:
		return null
	mat = mat.duplicate() as BaseMaterial3D
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.disable_fog = true
	mi.material_override = mat
	return mi


static func _fade(mi: MeshInstance3D, alpha: float) -> void:
	if mi == null:
		return
	var mat := mi.material_override as BaseMaterial3D
	var c := mat.albedo_color
	mat.albedo_color = Color(c.r, c.g, c.b, alpha)
	mi.visible = alpha > 0.002


func set_mode(new_mode: Mode) -> void:
	mode = new_mode
	_pinned = -1.0


## The person's light choice: Day, Evening or Auto (the office's clock). Kept for the next start.
func choose(new_mode: Mode) -> void:
	set_mode(new_mode)
	var cf := _settings()
	cf.set_value("office", "light", MODE_NAMES[new_mode])
	cf.save(SETTINGS)


static func _settings() -> ConfigFile:
	var cf := ConfigFile.new()
	cf.load(SETTINGS)
	return cf


func _target() -> float:
	if _pinned >= 0.0:
		return _pinned
	if follow_clock:
		return _clock_m
	match mode:
		Mode.DAY:
			return 0.0
		Mode.EVENING:
			return 1.0
	return _clock_m


func _by_clock() -> float:
	var h := OfficeClock.hour(Feed.office(), Feed.now())
	return maxf(smoothstep(17.5, 19.0, h), 1.0 - smoothstep(5.5, 7.0, h))


func _process(delta: float) -> void:
	_t += delta
	if _t - _clock_at > 20.0:
		_clock_at = _t
		_clock_m = _by_clock()
	var target := _target()
	var d := target - m
	m = target if absf(d) < 0.002 else m + d * minf(1.0, delta * float(cfg["evening"].get("ease_rate_per_s", 2.2)))
	if absf(m - _applied) > 0.004 or (m != _applied and (m == 0.0 or m == 1.0)):
		_apply()
	if _compat:
		_sky_size()
	# the sun flickers slowly by day (clouds passing) and becomes moonlight in the evening
	var flicker := (0.9 + 0.1 * sin(0.11 * _t) * sin(0.037 * _t + 1.0)) / 0.9
	sun.light_energy = _lerp_energy(cfg["sun"], m) * flicker
	# the clouds drift across the window (the web moves their texture by 0.006 of its width per second)
	if _clouds and _clouds.visible:
		var cm := _clouds.material_override as BaseMaterial3D
		cm.uv1_offset = Vector3(fmod(_t * 0.006, 1.0), cm.uv1_offset.y, cm.uv1_offset.z)


func _make_environment() -> Environment:
	var e := Environment.new()
	# SSIL, SSR and volumetric fog are Forward+ only: the phones' Mobile renderer would only log a warning for each
	var forward := RenderingServer.get_current_rendering_method() == "forward_plus"
	sky_mat = ShaderMaterial.new()
	sky_mat.shader = SKY_SHADER
	var sky := Sky.new()
	sky.sky_material = sky_mat
	sky.radiance_size = Sky.RADIANCE_SIZE_128
	sky.process_mode = Sky.PROCESS_MODE_QUALITY
	e.background_mode = Environment.BG_SKY
	e.sky = sky
	e.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	e.ambient_light_sky_contribution = 1.0
	e.ambient_light_energy = 1.0
	e.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	e.tonemap_white = 16.0
	e.fog_enabled = true
	e.fog_mode = Environment.FOG_MODE_DEPTH
	e.fog_density = 1.0
	e.fog_depth_curve = 1.0
	e.fog_sky_affect = 0.0
	e.fog_aerial_perspective = 0.0
	e.glow_enabled = true
	e.glow_normalized = false
	e.glow_blend_mode = Environment.GLOW_BLEND_MODE_ADDITIVE
	e.glow_bloom = 0.0
	e.glow_hdr_scale = 1.0
	e.glow_hdr_luminance_cap = 6.0   # tiny, very bright highlights (lamps on the glossy floor) glow, but do not flare
	e.set_glow_level(0, 0.0)
	e.set_glow_level(6, 0.0)
	e.ssao_enabled = true
	e.ssao_radius = 0.9
	e.ssao_intensity = 1.6
	e.ssao_power = 1.5
	e.ssao_detail = 0.5
	e.ssao_horizon = 0.06
	e.ssao_light_affect = 0.1
	e.ssil_enabled = forward
	e.ssil_radius = 3.0
	e.ssil_intensity = 0.6
	e.ssr_enabled = forward
	e.ssr_max_steps = 64
	e.ssr_fade_in = 0.15
	e.ssr_fade_out = 2.0
	e.ssr_depth_tolerance = 0.2
	e.volumetric_fog_enabled = forward
	e.volumetric_fog_density = 0.0035
	e.volumetric_fog_albedo = Color(1.0, 0.92, 0.8)
	e.volumetric_fog_anisotropy = 0.6
	e.volumetric_fog_length = 40.0
	e.volumetric_fog_detail_spread = 2.0
	e.volumetric_fog_ambient_inject = 0.0
	e.volumetric_fog_sky_affect = 0.0
	Quality.apply_env(e)   # which of them this graphics level draws (and the bench's --fx-off)
	return e


func _on_quality(_level: String) -> void:
	Quality.apply_env(env)


func _setup_sun() -> void:
	for pair in [[sun, cfg["sun"], true], [fill, cfg["window_fill"], false]]:
		var l: DirectionalLight3D = pair[0]
		var c: Dictionary = pair[1]
		var from := _v3(c.get("position", [-17.5, 15, 4.5]))
		var to := _v3(c.get("target", [0, 0, 0]))
		var dir := (to - from).normalized()
		l.basis = Basis.looking_at(dir, Vector3.UP if absf(dir.y) < 0.99 else Vector3.FORWARD)
		l.shadow_enabled = pair[2] and not Bench.fx_off("shadows")
		l.light_bake_mode = Light3D.BAKE_DYNAMIC
		l.sky_mode = DirectionalLight3D.SKY_MODE_LIGHT_ONLY
		l.light_volumetric_fog_energy = 1.0 if pair[2] else 0.0
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	sun.directional_shadow_max_distance = 110.0
	sun.shadow_bias = 0.03
	sun.shadow_normal_bias = 1.0
	sun.shadow_blur = 1.6
	sun.light_angular_distance = 0.0


## The Compatibility renderer (the web build) gives the sky shader SCREEN_UV in pixels: the shader divides by the
## 3D view's size, which follows the window and the graphics level's 3D scale.
func _sky_size() -> void:
	var w := get_window()
	var px := Vector2i(maxi(1, int(w.size.x * w.scaling_3d_scale)), maxi(1, int(w.size.y * w.scaling_3d_scale)))
	if px != _sky_px:
		_sky_px = px
		sky_mat.set_shader_parameter("screen_px", Vector2(px))


## Tone mapping. three.js ACES scales colour by exposure / 0.6 before its curve; Godot's ACES has the same curve
## with a 1.8 scale built in, so the web's exposure e is e / 0.6 / 1.8 here. AgX keeps highlights from shifting
## hue but maps mid grey darker, so it gets the same exposure times 1.6 and a little contrast and saturation.
func _tonemap() -> void:
	var a: Dictionary = Bench.parse_user_args()
	var e := float(a.get("exposure", float(cfg["exposure"]) / 0.6 / 1.8))
	if String(a.get("tonemap", "aces")) == "agx":
		env.tonemap_mode = Environment.TONE_MAPPER_AGX
		env.tonemap_exposure = e * float(a.get("agx-gain", "1.6"))
		env.adjustment_enabled = true
		env.adjustment_contrast = float(a.get("contrast", "1.08"))
		env.adjustment_saturation = float(a.get("saturation", "1.12"))
	else:
		env.tonemap_mode = Environment.TONE_MAPPER_ACES
		env.tonemap_exposure = e
		env.adjustment_enabled = a.has("contrast") or a.has("saturation")
		env.adjustment_contrast = float(a.get("contrast", "1.0"))
		env.adjustment_saturation = float(a.get("saturation", "1.0"))


## Extra glow strength on top of the look (a party's), applied at once.
func set_glow_boost(v: float) -> void:
	if is_equal_approx(v, glow_boost):
		return
	glow_boost = v
	_apply()


## On the Compatibility renderer (the web build) only, while the lamps the evening turns on are off: draws two frames
## with them on at a strength that changes no pixel (WARM_ENERGY), then puts the light back as m has it. That renderer
## builds a surface's shader for the kinds of light on it in the first frame that draws it so (the other renderers
## build their pipelines ahead: PipelineWarmer); without this, the frame where the evening starts builds the spot-light
## shaders of every surface in view at once (one frame of a few hundred ms on the web). The lamps: the cycle's own
## (the floodlights) and `more`, lamps that follow the cycle's `changed` (ClubLamps.lights()). Call it when what the
## evening lights is in the scene; nothing happens without a renderer (headless) or in the evening. Each of `steps`, in
## turn, changes what is drawn and has two frames of its own while the lamps stay on (NearLeaves.warm: the plants' two
## kinds of materials): the frame after a call puts the lamps out again, so a second call right after one would have
## them on for no frame.
func warm_lamps(more: Array = [], steps: Array[Callable] = []) -> void:
	if not _compat or DisplayServer.get_name() == "headless":
		return
	var lit := light_up(_lamps + more)
	if lit.is_empty():
		return
	for k in maxi(1, steps.size()):
		if k < steps.size():
			steps[k].call()
		for i in 2:
			await RenderingServer.frame_post_draw
	put_back(lit)
	_applied = -1.0   # the next frame applies m again (a switch may have begun meanwhile), and tells `changed`


## warm_lamps for things already on screen (the people), so their shaders are not all built in one frame (on the web
## a frame that builds four is a hitch of 40 to 60 ms): for each of `meshes` in turn (one of each mesh is enough), two
## frames with the lamps on at WARM_ENERGY lighting that mesh alone (it and the lamps' cull mask get WARM_LAYER for
## those frames; no other light reaches it through that layer). It stops when the evening begins: its own frame
## builds what is left.
func warm_meshes(meshes: Array, more: Array = []) -> void:
	if not _compat or DisplayServer.get_name() == "headless":
		return
	for g: Variant in meshes:
		if m > 0.001:
			break
		if not is_instance_valid(g) or not (g is GeometryInstance3D):
			continue
		var mesh := g as GeometryInstance3D
		var was := mesh.layers
		mesh.layers = was | WARM_LAYER
		var lit := light_up(_lamps + more, WARM_LAYER)
		if not lit.is_empty():
			for i in 2:
				await RenderingServer.frame_post_draw
			put_back(lit)
		if is_instance_valid(mesh):
			mesh.layers = was
		if lit.is_empty():
			break
	_applied = -1.0


## warm_lamps' frames: the lamps that are off and come on in the evening (meta evening_energy) lit at WARM_ENERGY,
## and with `mask` (not 0) as their cull mask. Returns them with how they were ([lamp, energy, shown, cull mask]), for
## put_back.
static func light_up(lamps: Array, mask := 0) -> Array:
	var lit: Array = []
	for l: Variant in lamps:
		if not is_instance_valid(l) or not (l is Light3D):
			continue
		var lamp := l as Light3D
		if not lamp.visible and float(lamp.get_meta("evening_energy", 0.0)) > 0.001:
			lit.append([lamp, lamp.light_energy, lamp.visible, lamp.light_cull_mask])
			lamp.light_energy = WARM_ENERGY
			if mask != 0:
				lamp.light_cull_mask = mask
			lamp.visible = true
	return lit


## The lamps light_up lit, as they were.
static func put_back(lit: Array) -> void:
	for e: Array in lit:
		if is_instance_valid(e[0]):
			(e[0] as Light3D).light_energy = e[1]
			(e[0] as Light3D).light_cull_mask = e[3]
			(e[0] as Light3D).visible = e[2]


func _apply() -> void:
	_applied = m
	_tonemap()
	sun.light_color = _lerp_colour(cfg["sun"], m) * tint
	fill.light_color = _lerp_colour(cfg["window_fill"], m) * tint
	fill.light_energy = _lerp_energy(cfg["window_fill"], m)
	var sk: Dictionary = cfg["sky"]
	var sd: Dictionary = sk.get("day", {})
	var se := _evening_of(sk)
	sky_mat.set_shader_parameter("hemi_sky", Color.html(String(sd.get("colour", "#ffffff"))).lerp(Color.html(String(se.get("colour", "#ffffff"))), m) * tint)
	sky_mat.set_shader_parameter("hemi_ground", Color.html(String(sd.get("ground_colour", "#000000"))).lerp(Color.html(String(se.get("ground_colour", "#000000"))), m) * tint)
	sky_mat.set_shader_parameter("hemi_energy", lerpf(float(sd.get("intensity", 0.0)), float(se.get("intensity", 0.0)), m) / PI)
	var h: Dictionary = cfg["hdri"]
	var hs: Dictionary = h.get("evening_scale", {})
	sky_mat.set_shader_parameter("hdri_energy", float(h.get("intensity", 0.5)) * lerpf(1.0, float(hs.get("live", hs.get("objects", 1.0))), m))
	var bg: Dictionary = cfg["background"]
	var names := ["bg_top", "bg_mid", "bg_bottom"]
	for i in 3:
		var cd := Color.html(String(bg["day"][i]))
		var ce := Color.html(String(bg["evening"][i]))
		sky_mat.set_shader_parameter(names[i], cd.lerp(ce, m))
	var f: Dictionary = cfg["fog"]
	env.fog_depth_begin = float(f.get("near", 70.0))
	env.fog_depth_end = float(f.get("far", 140.0))
	env.fog_light_color = Color.html(String(f.get("day", "#e9cfae"))).lerp(Color.html(String(f.get("evening", "#221d33"))), m)
	var b: Dictionary = cfg["bloom"]
	var bd: Array = b.get("day", [0.22, 0.4, 1.7])
	var be: Array = b.get("evening", bd)
	_set_glow(lerpf(bd[0], be[0], m) + glow_boost, lerpf(bd[1], be[1], m), lerpf(bd[2], be[2], m))
	var g: Dictionary = cfg["grade"]
	(grade.material_override as ShaderMaterial).set_shader_parameter("vignette", float(g.get("vignette", 0.22)) + float(g.get("vignette_evening_add", 0.0)) * m)
	env.volumetric_fog_density = 0.0035 * (1.0 - m)
	for l in _lamps:
		var en := lerpf(float(l.get_meta("day_energy")), lamp_evening(l), m)
		l.light_energy = en
		l.visible = en > 0.001
	for lmv: Array in _lightmaps:
		var want: LightmapGIData = lmv[2] if m >= 0.5 else lmv[1]
		if (lmv[0] as LightmapGI).light_data != want:
			(lmv[0] as LightmapGI).light_data = want
	for gl: Array in _glows:
		(gl[0] as BaseMaterial3D).emission_energy_multiplier = float(gl[1]) * (1.0 + float(gl[2]) * m)
	_fade(_night_view, m)
	_fade(_clouds, 1.0 - m)
	if _day_view and _night_view:
		# hidden once the night view covers it (its edge would show beside the night view's)
		_day_view.visible = m < 0.998
	changed.emit(m)


## three.js UnrealBloomPass (strength, radius, threshold) in Godot's glow: five mips, each weighted
## lerp(f, 1.2 - f, radius) for f = 1.0, 0.8, 0.6, 0.4, 0.2, all scaled by the strength.
func _set_glow(strength: float, radius: float, threshold: float) -> void:
	env.glow_intensity = strength
	env.glow_hdr_threshold = threshold
	var fs := [1.0, 0.8, 0.6, 0.4, 0.2]
	for i in 5:
		env.set_glow_level(i + 1, lerpf(fs[i], 1.2 - fs[i], radius))


## A lamp's strength in the evening as it is drawn: its meta evening_live, else its evening_energy.
static func lamp_evening(l: Light3D) -> float:
	return float(l.get_meta("evening_live", l.get_meta("evening_energy", 0.0)))


## A light's evening as it is drawn: its "evening_live", else its "evening" (its day's when it has neither).
static func _evening_of(c: Dictionary) -> Dictionary:
	return c.get("evening_live", c.get("evening", c.get("day", {})))


func _lerp_colour(c: Dictionary, t: float) -> Color:
	var d: Dictionary = c.get("day", {})
	var e := _evening_of(c)
	return Color.html(String(d.get("colour", c.get("colour", "#ffffff")))).lerp(Color.html(String(e.get("colour", d.get("colour", "#ffffff")))), t)


func _lerp_energy(c: Dictionary, t: float) -> float:
	var d: Dictionary = c.get("day", {})
	var e := _evening_of(c)
	return lerpf(float(d.get("intensity", 0.0)), float(e.get("intensity", 0.0)), t) / PI


static func _v3(a: Variant) -> Vector3:
	return Vector3(a[0], a[1], a[2]) if typeof(a) == TYPE_ARRAY and (a as Array).size() >= 3 else Vector3.ZERO
