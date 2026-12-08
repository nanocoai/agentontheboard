extends Node
## Graphics quality (parity MD-03): what the 3D views draw, at three levels.
##   high    every effect: ambient occlusion and indirect light (SSAO, SSIL), reflections (SSR), volumetric fog, soft
##           4K sun shadows, TAA, depth of field in TV mode; the 3D view at up to 2 pixels per point.
##   medium  no SSIL, SSR or volumetric fog; a lighter SSAO and shadow filter; up to 1.5 pixels per point.
##   low     the web's light version (?q=low, and phones): no ambient occlusion, 2K sun shadows, no depth of field;
##           1 pixel per point, upscaled with FSR. Computers (Forward+) keep TAA: with FXAA alone (the web's low) the
##           edges and the small lights shimmered as the camera swayed. Phones (Mobile) use FXAA.
## Glow, the baked light and the evening look the same at every level.
## The mode is Auto (the default) or a fixed level, from the menu's Graphics row (user://settings.cfg). Auto starts
## at the level it settled on last time on this device, else high on a computer and low on a phone (as the web), and
## then follows QualityAuto's rule while an office is in and the window is in front (or on TV mode).
## --quality=auto|high|medium|low sets the mode for one run and is never saved. Benchmark and screenshot runs draw
## high unless they ask for another mode, so their numbers stay comparable; --scale and --upscale still win.

signal changed(level: String)

const MODES: Array[String] = ["auto", "high", "medium", "low"]
const MAX_RATIO := {"high": 2.0, "medium": 1.5, "low": 1.0}   ## pixels per point the 3D view draws at most
const MIN_SCALE := 0.4
const START_HOLD_S := 15.0   ## how long after the office's people are in Auto starts judging
## where Auto settled last time on this device (the old key, auto_level, is left alone: Auto judged a 120 Hz screen's
## frames at 120 Hz then, so a level saved then is often lower than this device needs)
const AUTO_SAVED := "auto_level_60"

var mode := "auto"
var level := "high"
var tv := false            ## TV mode: nobody clicks the window, and Auto still watches it
var history: Array = []    ## each change: {at_s, level, why} (why: start, auto, chosen)
var auto: QualityAuto
var _office: WeakRef       ## the office whose frames Auto judges, once its people are in
var _last_us := 0
var _paused := true
var _built := -1           ## render pipelines built so far (all sources), to leave out the frames that built some


func _ready() -> void:
	process_priority = -999
	var arg := String(Bench.args.get("quality", ""))
	if arg in MODES:
		mode = arg
	elif Bench.enabled:
		mode = "high"
	else:
		mode = String(AppSettings.get_value("quality", "mode", "auto"))
		if not mode in MODES:
			mode = "auto"
	level = mode if mode != "auto" else _auto_start()
	auto = QualityAuto.new(level)
	history.append({"at_s": _now(), "level": level, "why": "start"})
	_apply_engine()
	get_window().size_changed.connect(func() -> void: apply_viewport(get_window()))
	set_process(DisplayServer.get_name() != "headless")


## Auto judges this office's frames from now on (the office calls it when its people are in), after a short hold:
## the office still loads its desk items, pets and corners for a few seconds.
func watch(office: Node) -> void:
	_office = weakref(office)
	auto.hold(_now() + START_HOLD_S)


## The person's choice from the menu: auto, high, medium or low. Saved on this device.
func choose(m: String) -> void:
	if not m in MODES:
		return
	mode = m
	AppSettings.set_value("quality", "mode", m)
	if m == "auto":
		auto.set_level(level, _now())   # Auto goes on from the level on screen, with a fresh window
		auto.pause()
	else:
		set_level(m, "chosen")


## The menu's words: "Auto · high now", or the fixed level.
func describe() -> String:
	return "Auto · %s now" % level if mode == "auto" else mode.capitalize()


## The next mode in the menu's cycle: Auto, High, Medium, Low, Auto.
func next_mode() -> String:
	return MODES[(MODES.find(mode) + 1) % MODES.size()]


## Switches the office's effects on and off for this level (the office's Environment and the padel game's). The
## bench's --fx-off switches them off one by one, and the Mobile renderer has no SSIL, SSR or volumetric fog.
func apply_env(e: Environment) -> void:
	var forward := RenderingServer.get_current_rendering_method() == "forward_plus"
	var compat := RenderingServer.get_current_rendering_method() == "gl_compatibility"
	var high := level == "high"
	e.ssao_enabled = level != "low" and not compat and not Bench.fx_off("ssao")
	e.ssil_enabled = high and forward and not Bench.fx_off("ssil")
	e.ssr_enabled = high and forward and not Bench.fx_off("ssr")
	e.volumetric_fog_enabled = high and forward and not Bench.fx_off("fog")
	e.glow_enabled = not Bench.fx_off("glow")


## The window's or a SubViewport's anti-aliasing and 3D resolution for this level. TAA and FSR are Forward+ only:
## the phones' Mobile renderer smooths edges with MSAA instead (cheap on their tile-based GPUs), or FXAA at low, and
## scales the 3D view up bilinearly. Forward+ keeps TAA at every level: the camera always sways a little, and without
## TAA the edges and the small lights shimmer from frame to frame (more so at low's 1 pixel per point, which FSR
## sharpens as it scales up).
func apply_viewport(vp: Viewport) -> void:
	var forward := RenderingServer.get_current_rendering_method() == "forward_plus"
	var taa := forward and not Bench.fx_off("taa") \
		and bool(ProjectSettings.get_setting("rendering/anti_aliasing/quality/use_taa", false))
	vp.use_taa = taa
	vp.msaa_3d = Viewport.MSAA_DISABLED if forward or level == "low" else (
		Viewport.MSAA_4X if level == "high" else Viewport.MSAA_2X)
	# FXAA: at low where there is no TAA (the Mobile renderer; the Compatibility renderer has no FXAA)
	var fxaa := level == "low" and not taa and RenderingServer.get_current_rendering_method() != "gl_compatibility"
	vp.screen_space_aa = Viewport.SCREEN_SPACE_AA_FXAA if fxaa else Viewport.SCREEN_SPACE_AA_DISABLED
	if Bench.args.has("scale") or Bench.args.has("upscale"):
		return
	var s := scale_3d()
	vp.scaling_3d_scale = s
	vp.scaling_3d_mode = Viewport.SCALING_3D_MODE_FSR if s < 0.999 and forward else Viewport.SCALING_3D_MODE_BILINEAR


## Depth of field in TV mode (not at low).
func dof() -> bool:
	return level != "low"


## The fraction of the window's pixels the 3D view draws: the level's pixels per point over the screen's.
func scale_3d() -> float:
	return scale_for(level, ratio())


static func scale_for(l: String, pixels_per_point: float) -> float:
	return clampf(float(MAX_RATIO.get(l, 2.0)) / maxf(1.0, pixels_per_point), MIN_SCALE, 1.0)


## Device pixels per point of the window's screen (2 on a Retina Mac, about 2.6-3 on a phone).
func ratio() -> float:
	return Layout.ratio()


## A phone: Auto starts low there, as the web's light version does on phones.
func phone() -> bool:
	return OS.has_feature("mobile") or Bench.args.has("phone")


## For the bench's result: the mode, the level, the 3D scale and every change.
func report() -> Dictionary:
	return {"mode": mode, "level": level, "scale_3d": get_window().scaling_3d_scale, "changes": history}


func _process(_delta: float) -> void:
	if mode != "auto":
		return
	var now_us := Time.get_ticks_usec()
	var office: Node = _office.get_ref() if _office != null else null
	var counting := office != null and office.is_inside_tree() and (get_window().has_focus() or tv) \
		and DisplayServer.window_get_mode() != DisplayServer.WINDOW_MODE_MINIMIZED
	if not counting:
		if not _paused:
			_paused = true
			auto.pause()
		return
	if _paused:
		_paused = false
		_last_us = now_us
		return
	var ms := float(now_us - _last_us) / 1000.0
	_last_us = now_us
	# a frame in which the renderer built pipelines (a new kind of drawing, a first start's shaders) waited for them
	# once; it says nothing about how fast this level draws
	var built := _pipelines_built()
	if built != _built:
		_built = built
		return
	var to := auto.feed(ms, _refresh_ms(), now_us / 1e6)
	if not to.is_empty():
		set_level(to, "auto")


func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_PAUSED or what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		if auto != null and not tv:
			_paused = true
			auto.pause()


## Draws at this level from now on. `why`: auto (Auto stepped; saved as where Auto starts next time), chosen.
func set_level(to: String, why: String) -> void:
	if to == level or not to in QualityAuto.LEVELS:
		return
	level = to
	history.append({"at_s": _now(), "level": to, "why": why})
	print("[quality] %s (%s)" % [to, why])
	if why == "auto":
		AppSettings.set_value("quality", AUTO_SAVED, to)
		auto.level = to
	else:
		auto.set_level(to, _now())
	_apply_engine()
	changed.emit(level)


## The engine-wide parts of a level: the window's view, the soft shadow filters, the sun's shadow map, SSAO quality.
func _apply_engine() -> void:
	apply_viewport(get_window())
	var ls := "rendering/lights_and_shadows/"
	var soft := int(ProjectSettings.get_setting_with_override(ls + "directional_shadow/soft_shadow_filter_quality"))
	var soft_pos := int(ProjectSettings.get_setting_with_override(ls + "positional_shadow/soft_shadow_filter_quality"))
	var drop := {"high": 0, "medium": 1, "low": 2}[level] as int
	RenderingServer.directional_soft_shadow_filter_set_quality(maxi(1, soft - drop) as RenderingServer.ShadowQuality)
	RenderingServer.positional_soft_shadow_filter_set_quality(maxi(1, soft_pos - drop) as RenderingServer.ShadowQuality)
	var size := int(ProjectSettings.get_setting(ls + "directional_shadow/size", 4096))
	RenderingServer.directional_shadow_atlas_set_size(mini(size, 2048) if level == "low" else size,
		bool(ProjectSettings.get_setting(ls + "directional_shadow/16_bits", true)))
	var ao := "rendering/environment/ssao/"
	var ao_q := int(ProjectSettings.get_setting(ao + "quality", 2))
	RenderingServer.environment_set_ssao_quality(
		(ao_q if level == "high" else mini(ao_q, RenderingServer.ENV_SSAO_QUALITY_LOW)) as RenderingServer.EnvironmentSSAOQuality,
		bool(ProjectSettings.get_setting(ao + "half_size", true)), float(ProjectSettings.get_setting(ao + "adaptive_target", 0.5)),
		int(ProjectSettings.get_setting(ao + "blur_passes", 2)), float(ProjectSettings.get_setting(ao + "fadeout_from", 50.0)),
		float(ProjectSettings.get_setting(ao + "fadeout_to", 300.0)))


func _auto_start() -> String:
	var saved := String(AppSettings.get_value("quality", AUTO_SAVED, ""))
	if saved in QualityAuto.LEVELS:
		return saved
	return "low" if phone() else "high"


## Render pipelines the renderer has built since the start, from every source.
static func _pipelines_built() -> int:
	var n := 0
	for info: int in [RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_CANVAS,
			RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_MESH,
			RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_SURFACE,
			RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_DRAW,
			RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_SPECIALIZATION]:
		n += RenderingServer.get_rendering_info(info)
	return n


## The screen's refresh interval (ms), or the app's frame cap when that is slower.
func _refresh_ms() -> float:
	var hz := DisplayServer.screen_get_refresh_rate(get_window().current_screen)
	if hz <= 1.0:
		hz = 60.0
	if Engine.max_fps > 0:
		hz = minf(hz, float(Engine.max_fps))
	return 1000.0 / hz


func _now() -> float:
	return Time.get_ticks_usec() / 1e6
