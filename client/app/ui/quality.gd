extends Node
## Graphics quality (parity MD-03): what the 3D views draw, at three levels.
##   high    every effect: ambient occlusion and indirect light (SSAO, SSIL), reflections (SSR), volumetric fog, soft
##           4K sun shadows, TAA, depth of field in TV mode; the 3D view at up to 2 pixels per point.
##   medium  no SSIL, SSR or volumetric fog; a lighter SSAO and shadow filter; up to 1.5 pixels per point.
##   low     the web's light version (?q=low, and phones): no ambient occlusion, 2K sun shadows, no depth of field;
##           1 pixel per point, upscaled with FSR. Computers (Forward+) keep TAA: with FXAA alone (the web's low) the
##           edges and the small lights shimmered as the camera swayed. Phones (Mobile) use FXAA. The web build
##           (Compatibility: no TAA, FXAA, SSAO, SSIL, SSR or volumetric fog) smooths edges with MSAA, 2x at low.
## The web build in a computer's browser (decision 92) draws medium and high at the screen's own pixels (up to 2 per
## point), medium with MSAA 2x and high with 4x: Compatibility scales a smaller 3D view up bilinearly only (no FSR)
## and has no TAA, so on a 2x screen a smaller view blurred, and every edge that moves a fraction of a pixel (the
## people, the plants and the curtains as they sway) sparkled at its coarser pixels. Its low keeps 1 pixel per point,
## for a slow computer.
## Glow, the baked light and the evening look the same at every level.
## The mode is Auto (the default) or a fixed level, from the menu's Graphics row (user://settings.cfg). Auto starts
## at the level it settled on last time on this device, else high on a computer, medium in a computer's browser and
## low on a phone and in a phone's or a tablet's browser, and then follows QualityAuto's rule while an office is in
## and the window is in front (in a browser: while the page is visible; or on TV mode).
## --quality=auto|high|medium|low sets the mode for one run and is never saved. Benchmark and screenshot runs draw
## high unless they ask for another mode, so their numbers stay comparable; --scale and --upscale still win.

signal changed(level: String)

const MODES: Array[String] = ["auto", "high", "medium", "low"]
const MAX_RATIO := {"high": 2.0, "medium": 1.5, "low": 1.0}   ## pixels per point the 3D view draws at most
const WEB_MAX_RATIO := {"high": 2.0, "medium": 2.0, "low": 1.0}   ## the same in a computer's browser
const MIN_SCALE := 0.4
const START_HOLD_S := 15.0   ## how long after the office's people are in Auto starts judging
## where Auto settled last time on this device (the old key, auto_level, is left alone: Auto judged a 120 Hz screen's
## frames at 120 Hz then, so a level saved then is often lower than this device needs)
const AUTO_SAVED := "auto_level_60"
## the same in a computer's browser since decision 92, with Auto's blocks ({"level": ..., "blocks": ...}): its medium
## draws the screen's own pixels now, so Auto learns its level again there from medium (a level saved before, often
## the low it started at, would keep the blur), and a level that was too slow waits for its block in the next visit
const AUTO_SAVED_WEB := "auto_level_web"

var mode := "auto"
var level := "high"
var tv := false            ## TV mode: nobody clicks the window, and Auto still watches it
var history: Array = []    ## each change: {at_s, level, why} (why: start, auto, chosen)
var auto: QualityAuto
var _office: WeakRef       ## the office whose frames Auto judges, once its people are in
var _last_us := 0
var _paused := true
var _built := -1           ## render pipelines built so far (all sources), to leave out the frames that built some
var _js_visibility: JavaScriptObject   ## the page's visibilitychange listener (in a browser)
var _page_hidden := false              ## a browser's page is hidden (another tab in front, the window minimized)

static var _web_pc: Variant = null     ## web_computer(), read once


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
	var saved := parse_saved(AppSettings.get_value("quality", saved_key(web_computer()), ""))
	level = mode if mode != "auto" else _auto_start(String(saved[0]))
	auto = QualityAuto.new(level)
	auto.restore_blocks(saved[1], _now(), Time.get_unix_time_from_system())
	history.append({"at_s": _now(), "level": level, "why": "start"})
	_apply_engine()
	if OS.has_feature("web"):   # how a browser draws (web_smoke.mjs checks it on a 2x screen)
		var w := get_window()
		print("[quality] %s (start): the 3D view at %.2f of the window's pixels, MSAA %dx" % [level,
			w.scaling_3d_scale, {Viewport.MSAA_2X: 2, Viewport.MSAA_4X: 4, Viewport.MSAA_8X: 8}.get(w.msaa_3d, 0)])
	if OS.has_feature("web"):   # Auto judges while the page is visible (a hidden page draws no frames)
		_js_visibility = JavaScriptBridge.create_callback(_on_page_visibility)
		JavaScriptBridge.get_interface("document").addEventListener("visibilitychange", _js_visibility)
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
	return Hebrew.pick("Auto · %s now", "אוטומטית · כרגע %s") % Hebrew.say(level) if mode == "auto" else Hebrew.say(mode.capitalize())


## The next mode in the menu's cycle: Auto, High, Medium, Low, Auto.
func next_mode() -> String:
	return MODES[(MODES.find(mode) + 1) % MODES.size()]


## Switches the office's effects on and off for this level (the office's Environment and the padel game's). The
## bench's --fx-off switches them off one by one, and the Mobile renderer has no SSIL, SSR or volumetric fog.
func apply_env(e: Environment) -> void:
	var forward := RenderingServer.get_current_rendering_method() == "forward_plus"
	var high := level == "high"
	e.ssao_enabled = level != "low" and not Bench.fx_off("ssao")
	e.ssil_enabled = high and forward and not Bench.fx_off("ssil")
	e.ssr_enabled = high and forward and not Bench.fx_off("ssr")
	e.volumetric_fog_enabled = high and forward and not Bench.fx_off("fog")
	e.glow_enabled = not Bench.fx_off("glow")


## The window's or a SubViewport's anti-aliasing and 3D resolution for this level. TAA and FSR are Forward+ only:
## the phones' Mobile renderer smooths edges with MSAA instead (cheap on their tile-based GPUs), or FXAA at low, and
## scales the 3D view up bilinearly; the web build's Compatibility renderer has MSAA only, so it keeps it at low.
## Forward+ keeps TAA at every level: the camera always sways a little, and without TAA the edges and the small
## lights shimmer from frame to frame (more so at low's 1 pixel per point, which FSR sharpens as it scales up).
func apply_viewport(vp: Viewport) -> void:
	var method := RenderingServer.get_current_rendering_method()
	var forward := method == "forward_plus"
	var taa := forward and not Bench.fx_off("taa") \
		and bool(ProjectSettings.get_setting("rendering/anti_aliasing/quality/use_taa", false))
	vp.use_taa = taa
	var compat := method == "gl_compatibility"
	vp.msaa_3d = msaa_for(level, method)
	# FXAA: at low where there is no TAA (the Mobile renderer; the Compatibility renderer has no FXAA)
	var fxaa := level == "low" and not taa and not compat
	vp.screen_space_aa = Viewport.SCREEN_SPACE_AA_FXAA if fxaa else Viewport.SCREEN_SPACE_AA_DISABLED
	if Bench.args.has("scale") or Bench.args.has("upscale"):
		return
	var s := scale_3d()
	vp.scaling_3d_scale = s
	vp.scaling_3d_mode = Viewport.SCALING_3D_MODE_FSR if s < 0.999 and forward else Viewport.SCALING_3D_MODE_BILINEAR


## Depth of field in TV mode (not at low).
func dof() -> bool:
	return level != "low"


## MSAA for a level on a renderer: none on Forward+ (TAA) or at the Mobile renderer's low (FXAA); 4x at high, else
## 2x (the web build in a computer's browser too: at the screen's own pixels its medium flickered little more with 2x
## than with 4x, for half the samples, decision 92).
static func msaa_for(l: String, method: String) -> Viewport.MSAA:
	if method == "forward_plus" or (l == "low" and method != "gl_compatibility"):
		return Viewport.MSAA_DISABLED
	return Viewport.MSAA_4X if l == "high" else Viewport.MSAA_2X


## The fraction of the window's pixels the 3D view draws: the level's pixels per point over the screen's.
func scale_3d() -> float:
	return scale_for(level, ratio(), web_computer())


static func scale_for(l: String, pixels_per_point: float, web_pc := false) -> float:
	var most: Dictionary = WEB_MAX_RATIO if web_pc else MAX_RATIO
	return clampf(float(most.get(l, 2.0)) / maxf(1.0, pixels_per_point), MIN_SCALE, 1.0)


## Device pixels per point of the window's screen (2 on a Retina Mac, about 2.6-3 on a phone).
func ratio() -> float:
	return Layout.ratio()


## A phone: Auto starts low there, as the web's light version does on phones.
func phone() -> bool:
	return OS.has_feature("mobile") or Bench.args.has("phone")


## The web build in a computer's browser, not a phone's or a tablet's (read once; see browser_is_computer).
static func web_computer() -> bool:
	if _web_pc == null:
		_web_pc = false
		if OS.has_feature("web"):
			var system := ""
			for s: String in ["macos", "windows", "linuxbsd", "android", "ios"]:
				if OS.has_feature("web_" + s):
					system = s
			# the page's objects, not JavaScriptBridge.eval: the office's page allows no eval (WebPage)
			var nav: JavaScriptObject = JavaScriptBridge.get_interface("navigator")
			var points: Variant = nav.maxTouchPoints
			var touch := DisplayServer.is_touchscreen_available() \
				or (typeof(points) in [TYPE_INT, TYPE_FLOAT] and int(points) > 1)
			var hints := ""
			var data: Variant = nav.userAgentData
			if data is JavaScriptObject:
				var platform: Variant = (data as JavaScriptObject).platform
				hints = ("mobile " if (data as JavaScriptObject).mobile == true else "") \
					+ (String(platform) if typeof(platform) == TYPE_STRING else "")
			_web_pc = browser_is_computer(system, touch, hints)
	return bool(_web_pc)


## Whether a browser is a computer's, from what it says: its user agent's system (macos, windows, linuxbsd, android,
## ios), a touchscreen, and its client hints ("mobile Android", "Windows"; "" without them). The user agent alone is
## not enough: Safari on an iPad sends a Mac's by default (a Mac has no touchscreen, so a Mac's with one is a
## tablet), and Chrome on a big Android tablet sends a desktop one (its client hints still say Android, or mobile).
## A Windows laptop with a touchscreen stays a computer.
static func browser_is_computer(system: String, touch: bool, hints: String) -> bool:
	var h := hints.to_lower()
	return not (system in ["android", "ios"] or (system == "macos" and touch) or h.begins_with("mobile")
		or h.contains("android"))


## Where Auto starts without a level saved on this device: high on a computer, medium in a computer's browser (the
## screen's own pixels, decision 92), low on a phone and in a phone's browser.
static func start_level(on_phone: bool, web: bool, web_pc: bool) -> String:
	if web_pc and not on_phone:
		return "medium"
	return "low" if on_phone or web else "high"


## For the bench's result: the mode, the level, the 3D scale and every change.
func report() -> Dictionary:
	return {"mode": mode, "level": level, "scale_3d": get_window().scaling_3d_scale, "changes": history}


func _process(_delta: float) -> void:
	if mode != "auto":
		return
	var now_us := Time.get_ticks_usec()
	var office: Node = _office.get_ref() if _office != null else null
	var counting := office != null and office.is_inside_tree() and judging(OS.has_feature("web"),
		get_window().has_focus(), not _page_hidden, tv,
		DisplayServer.window_get_mode() == DisplayServer.WINDOW_MODE_MINIMIZED)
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


## Whether Auto judges the frames (an office in): in the apps while the window is in front and not minimized, on TV
## mode always; in a browser while the page is visible (`_on_page_visibility`), focused or not: a person who clicks
## another window still sees the page, and a slow computer must still step down.
static func judging(web: bool, focused: bool, visible: bool, tv_mode: bool, minimized: bool) -> bool:
	if web:
		return visible
	return (focused or tv_mode) and not minimized


func _notification(what: int) -> void:
	if pauses_auto(what, OS.has_feature("web")):
		_pause_auto()


## Whether a notification stops Auto's judging: the app paused, or in the apps the window lost the focus (in a
## browser only a hidden page does, see judging).
static func pauses_auto(what: int, web: bool) -> bool:
	return what == NOTIFICATION_APPLICATION_PAUSED or (what == NOTIFICATION_APPLICATION_FOCUS_OUT and not web)


func _pause_auto() -> void:
	if auto != null and not tv:
		_paused = true
		auto.pause()


func _on_page_visibility(_args: Array) -> void:
	_page_hidden = str(JavaScriptBridge.get_interface("document").visibilityState) != "visible"
	if _page_hidden:
		_pause_auto()


## Draws at this level from now on. `why`: auto (Auto stepped; saved as where Auto starts next time), chosen.
func set_level(to: String, why: String) -> void:
	if to == level or not to in QualityAuto.LEVELS:
		return
	level = to
	history.append({"at_s": _now(), "level": to, "why": why})
	print("[quality] %s (%s)" % [to, why])
	if why == "auto":
		_save_auto(to)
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


func _auto_start(saved: String) -> String:
	if saved in QualityAuto.LEVELS:
		return saved
	return start_level(phone(), OS.has_feature("web"), web_computer())


## Keeps where Auto settled for the next start: the level, and in a computer's browser Auto's blocks with it.
func _save_auto(to: String) -> void:
	if web_computer():
		AppSettings.set_value("quality", AUTO_SAVED_WEB,
			{"level": to, "blocks": auto.saved_blocks(_now(), Time.get_unix_time_from_system())})
	else:
		AppSettings.set_value("quality", AUTO_SAVED, to)


## A saved Auto value as [level, blocks]: a level alone (the apps' key) or {"level", "blocks"} (a computer's
## browser); ["", {}] for anything else.
static func parse_saved(v: Variant) -> Array:
	if v is Dictionary:
		var blocks: Variant = (v as Dictionary).get("blocks", {})
		return [str((v as Dictionary).get("level", "")), blocks if blocks is Dictionary else {}]
	return [v if v is String else "", {}]


## The settings key under which Auto keeps the level it settled on.
static func saved_key(web_pc: bool) -> String:
	return AUTO_SAVED_WEB if web_pc else AUTO_SAVED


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
