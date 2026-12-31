extends Node
## Benchmark and screenshot harness. Off unless the app runs with user args after "--":
##   --bench=30            record frame times for 30 s after the office is ready (plus --warmup, default 5 s)
##   --warmup=5            seconds to wait after ready before recording
##   --bench-out=path.json where to write results (default user://bench.json)
##   --t0=<unix ms>        launch time from the harness, for time-to-office from process start
##   --uncapped            vsync off and no fps cap (headroom)
##   --window=2800x1575    window size in pixels (to draw as many pixels as another client)
##   --shots=prefix        save PNG screenshots to prefix-<name>.png
##   --shot-at=2,20        seconds after ready to take screenshots (default 2)
##   --shot-from=start     count --shot-at from the app's start instead (the connect screen, loading); without
##                         --bench the app quits a second after the last screenshot
##   --quit-after-bench    quit when done (default true when --bench is set)
##   --trace-spikes        print every frame over 30 ms with its time, plus what the office did (Bench.trace) and
##                         the render pipelines Godot builds ([pipelines]: "draw" ones are built while a frame
##                         waits, a stutter where the system has not cached them yet, as on a first start); on its
##                         own too (no bench): the iOS Simulator's sign-in test (e2e_ios_simulator.mjs) lists the
##                         frames longer than the Office Server's wait for a socket's hello
##   --trace-smack         with --trace-spikes: also print the smacker every frame of a smack (hand, grip and aim
##                         in the attacker's own frame), to check the swing against the web's numbers
##   --frames-out=path.csv write every recorded frame: interval ms, GPU ms, CPU ms (render thread work), main-thread
##                         ms (the process step of the frame before: scripts, animations, scene updates)
##   --lod-threshold=2     the viewport's mesh LOD threshold in pixels (default 1): how far a mesh's simpler LOD
##                         may stray from the full mesh on screen
##   --scale=0.75          render the 3D view at this fraction of the window, then upscale (--upscale=...)
##   --upscale=metalfx     bilinear | fsr | fsr2 | metalfx (temporal) | metalfx_spatial
##   --fx-off=ssil,ssr     switch effects off to measure what they cost: ssao, ssil, ssr, fog, glow, taa, shadows,
##                         occlusion (occlusion culling, a CPU raster on worker threads every frame)
##   --quality=medium      the graphics level (auto, high, medium, low; Quality): bench and screenshot runs draw high
##                         unless this says otherwise; the result records the level and Auto's changes
##   --tex-report=40       add the textures the scene uses (GPU bytes; the 40 largest listed) to the result
##   --wait-people         start the warm-up only when every person is in (startup runs)
##   --provoke-errors=2    log 2 engine errors after ready (checks the render watch's error count)
##   --e2e-report=path     append what the app reaches (milestone()) to this file, one JSON object a line, for
##                         end-to-end tests (client/tests/e2e); never tokens
##   --e2e-act             once live, send a clap, the same clap again and a hello to oneself, and write each
##                         answer as an "action" milestone (debug builds; client/tests/e2e_connect.mjs)
##   --e2e-board           once the office's board is in, post, reply, resolve and approve through the board panel,
##                         a milestone a step (debug builds; BoardE2E, client/tests/e2e_board.mjs)
##   --spread-loads=on     on: every scene loads as it did before the gate, all at once and each on all threads; off: one
##                         thing at a time, as a first start does; to measure the gate (AppQuit.request_load)
##   --loads-at-once=2     so many loads at once when nothing is cold, whatever the computer has (AppQuit.slots)
##   --quit-at=characters_loading   quit (the app's own way) when the app reaches this milestone (floors_loading,
##                         characters_loading, live...): checks that quitting in the middle of loading is clean
##   --soak=600            once the people are in, sample memory and object counts every --soak-every seconds
##                         (default 10) for 600 s, write them to --bench-out and quit; works headless. A count that
##                         keeps rising over a long run is a leak (an office TV runs all day).

signal ready_marked
signal people_in

var enabled := false
var args: Dictionary = {}
var office_ready_ms := -1.0
var people_in_ms := -1.0
var _people_wall_ms := -1.0
var ready_wall_ms := -1.0
var _t0_ms := -1.0
var _recording := false
var _pipes := PackedInt64Array([0, 0, 0, 0, 0])   ## pipelines built so far, by source (PIPELINE_SOURCES)
var _trace_us := 0                                ## the last frame's time, for --trace-spikes outside a bench
const PIPELINE_SOURCES := {
	RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_CANVAS: "canvas",
	RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_MESH: "mesh",
	RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_SURFACE: "surface",
	RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_DRAW: "draw",
	RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_SPECIALIZATION: "specialization",
}
var _done := false
var _frames := PackedFloat64Array()
var _gpu := PackedFloat64Array()   ## GPU time of the main viewport per frame (timestamp queries; 0 when unsupported)
var _cpu := PackedFloat64Array()   ## render-thread CPU time per frame (frame setup + main viewport)
var _main := PackedFloat64Array()  ## main-thread time per frame: the process step (scripts, animations, scene updates)
var _step_us := 0                  ## when this frame's process step began (Bench runs first)
var _end: Node                     ## runs last in the step (bench_end.gd)
var _vp_rid: RID
var _last_us := 0
var _record_until_us := 0
var _shots: Array[float] = []
var _shot_names: Array[String] = []
var _early_shots := false          ## --shot-from=start: the screenshots run on the app's clock, not the office's
var _context: Dictionary = {}


func _ready() -> void:
	process_priority = -1000
	args = parse_user_args()
	enabled = args.has("bench") or args.has("shots")
	if args.has("t0"):
		_t0_ms = float(args["t0"])
	if args.has("uncapped"):
		DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_DISABLED)
		Engine.max_fps = 0
	if args.has("window"):
		# draw exactly this many pixels (the web baseline draws 2800x1575), whatever the screen's scale
		var wh := String(args["window"]).split("x")
		if wh.size() == 2:
			var w := get_window()
			w.size = Vector2i(int(wh[0]), int(wh[1]))
			w.move_to_center()
	if args.has("scale") or args.has("upscale"):
		var vp := get_viewport()
		var modes := {"bilinear": Viewport.SCALING_3D_MODE_BILINEAR, "fsr": Viewport.SCALING_3D_MODE_FSR,
			"fsr2": Viewport.SCALING_3D_MODE_FSR2, "metalfx_spatial": Viewport.SCALING_3D_MODE_METALFX_SPATIAL,
			"metalfx": Viewport.SCALING_3D_MODE_METALFX_TEMPORAL}
		vp.scaling_3d_mode = modes.get(String(args.get("upscale", "bilinear")), Viewport.SCALING_3D_MODE_BILINEAR)
		vp.scaling_3d_scale = float(args.get("scale", "1.0"))
	if args.has("lod-threshold"):
		get_viewport().mesh_lod_threshold = float(args["lod-threshold"])
	if fx_off("taa"):
		get_viewport().use_taa = false
	if fx_off("occlusion"):
		get_viewport().use_occlusion_culling = false
	if args.has("shots"):
		for s in String(args.get("shot-at", "2")).split(",", false):
			_shots.append(float(s))
			_shot_names.append("t%s" % s)
		if String(args.get("shot-from", "ready")) == "start":
			_early_shots = true
			for i in _shots.size():
				_take_shot_later(_shots[i], _shot_names[i])
			if not args.has("bench"):
				get_tree().create_timer(_shots.max() + 1.0).timeout.connect(func() -> void: AppQuit.quit(get_tree()))
	set_process(enabled or args.has("trace-spikes"))   # without a bench: --trace-spikes only (_process)
	if args.has("soak"):
		_soak()
	if enabled:
		# automated runs must end: if the office never gets ready (a script error, a stuck load), quit with an error
		var limit := float(args.get("max-seconds", "90"))
		get_tree().create_timer(limit, true, false, true).timeout.connect(func() -> void:
			if office_ready_ms < 0.0:
				printerr("[bench] office not ready after %d s; quitting" % limit)
				AppQuit.quit(get_tree(), 3))


## A step an end-to-end test waits for (connected, signed in, live, an event seen...), written to --e2e-report, and into
## the log of "Report a problem" (ReportLog). Callers never pass a token or other secret in `data`.
func milestone(name: String, data: Dictionary = {}) -> void:
	ReportLog.step(name, data)
	if String(args.get("quit-at", "")) == name:
		print("[bench] quit at %s" % name)
		AppQuit.quit(get_tree())
	if not args.has("e2e-report"):
		return
	var line := {"m": name, "ms": Time.get_ticks_msec()}
	line.merge(data)
	var path := String(args["e2e-report"])
	var f := FileAccess.open(path, FileAccess.READ_WRITE if FileAccess.file_exists(path) else FileAccess.WRITE)
	if f == null:
		return
	f.seek_end()
	f.store_line(JSON.stringify(line))


## Log what the office does, with the time, when --trace-spikes is on (to line up with frame spikes).
func trace(what: String) -> void:
	if args.has("trace-spikes"):
		print("[trace] t=%.3f s %s" % [Time.get_ticks_usec() / 1e6, what])


## True when --fx-off names this effect (for measuring what each effect costs).
static func fx_off(effect: String) -> bool:
	return effect in String(parse_user_args().get("fx-off", "")).split(",", false)


static func parse_user_args() -> Dictionary:
	var out := {}
	# a click on an invite link starts the app with the link as a user argument (Windows, LinkScheme): the app then
	# follows no other user argument, whatever a crafted link put on the command line
	for a in OS.get_cmdline_user_args():
		if InviteLink.is_link_arg(a):
			return out
	# a web page: the safe options of its address (WebPage); the page's own start options below win
	if OS.has_feature("web"):
		out = WebPage.args()
	for a in OS.get_cmdline_user_args():
		if not a.begins_with("--"):
			continue
		var kv := a.substr(2).split("=", true, 1)
		out[kv[0]] = kv[1] if kv.size() > 1 else "1"
	return out


## Called by the office when the last character is in (people load after the office is on screen).
func mark_people_in(count: int) -> void:
	if people_in_ms >= 0.0:
		return
	people_in_ms = Time.get_ticks_msec()
	_people_wall_ms = Time.get_unix_time_from_system() * 1000.0
	_context["people_in"] = count
	print("[bench] %d people in after %d ms (engine)" % [count, people_in_ms])
	WebPage.shown("people")
	people_in.emit()


## Called by the office when the floors are in and the first frame is about to draw. Only the first office of a run
## counts here; a web page hears of each (its loading screen stands over every one that comes: WebPage.opening).
func mark_office_ready(context: Dictionary = {}) -> void:
	if args.has("test-venue") and args.has("e2e-report"):
		milestone("venue_opened", {"layout": context.get("layout", "")})
	if office_ready_ms >= 0.0:
		await RenderingServer.frame_post_draw
		WebPage.shown("office")
		return
	_context.merge(context, true)
	await RenderingServer.frame_post_draw
	office_ready_ms = Time.get_ticks_msec()
	ready_wall_ms = Time.get_unix_time_from_system() * 1000.0
	print("[bench] office ready after %d ms (engine) %s" % [office_ready_ms, ("" if _t0_ms < 0 else "/ %d ms from launch" % int(ready_wall_ms - _t0_ms))])
	WebPage.shown("office")   # a web page takes its loading screen away
	ready_marked.emit()
	if args.has("provoke-errors"):
		# checks that engine errors reach the render watch's counts: each call logs one engine error
		for i in int(args["provoke-errors"]):
			RenderingServer.material_set_param(RID(), "provoke", 0)
	if not enabled:
		return
	_run()


func _run() -> void:
	var start_us := Time.get_ticks_usec()
	# screenshots on their own clock
	if not _early_shots:
		for i in _shots.size():
			_take_shot_later(_shots[i], _shot_names[i])
	if args.has("wait-people") and people_in_ms < 0.0:
		await people_in
	if args.has("bench"):
		await get_tree().create_timer(float(args.get("warmup", "5"))).timeout
		_frames.clear()
		_gpu.clear()
		_cpu.clear()
		_main.clear()
		_vp_rid = get_viewport().get_viewport_rid()
		if _end == null:
			_end = preload("res://app/bench/bench_end.gd").new()
			_end.name = "BenchEnd"
			add_child(_end)
		RenderingServer.viewport_set_measure_render_time(_vp_rid, true)
		await RenderingServer.frame_post_draw
		_last_us = Time.get_ticks_usec()
		_record_until_us = _last_us + int(float(args["bench"]) * 1e6)
		_recording = true
	else:
		var last := 0.0
		for s in _shots:
			last = maxf(last, s)
		await get_tree().create_timer(last + 1.0).timeout
		_finish()
	var _unused := start_us


func _take_shot_later(after_s: float, name: String) -> void:
	await get_tree().create_timer(after_s).timeout
	await RenderingServer.frame_post_draw
	var img := get_viewport().get_texture().get_image()
	var path := "%s-%s.png" % [args["shots"], name]
	var err := img.save_png(path)
	print("[bench] shot %s (%dx%d) %s" % [path, img.get_width(), img.get_height(), error_string(err)])


func _process(_delta: float) -> void:
	if args.has("trace-spikes"):
		_trace_frame()
	if not _recording:
		return
	var now := Time.get_ticks_usec()
	var ms := float(now - _last_us) / 1000.0
	_frames.append(ms)
	_gpu.append(RenderingServer.viewport_get_measured_render_time_gpu(_vp_rid))
	_cpu.append(RenderingServer.get_frame_setup_time_cpu() + RenderingServer.viewport_get_measured_render_time_cpu(_vp_rid))
	# the step before this one: from Bench (first) to bench_end.gd (last)
	_main.append(maxf(0.0, float(int(_end.get("end_us")) - _step_us) / 1000.0) if _end and _step_us > 0 else 0.0)
	_step_us = now
	_last_us = now
	if ms > 30.0 and args.has("trace-spikes"):
		print("[spike] %.1f ms at t=%.3f s (main %.1f ms, render %.1f ms)" % [ms, now / 1e6, _main[-1], _cpu[-1]])
	if now >= _record_until_us:
		_recording = false
		_finish()


## --trace-spikes: the pipelines built since the last frame, and (outside a bench, which prints its own) a slow frame.
func _trace_frame() -> void:
	var now := Time.get_ticks_usec()
	var built := PackedStringArray()
	var i := 0
	for info: int in PIPELINE_SOURCES:
		var n := RenderingServer.get_rendering_info(info)
		if n > _pipes[i]:
			built.append("+%d %s" % [n - _pipes[i], PIPELINE_SOURCES[info]])
			_pipes[i] = n
		i += 1
	if not built.is_empty():
		print("[pipelines] t=%.3f s %s" % [now / 1e6, ", ".join(built)])
	if not _recording and _trace_us > 0 and now - _trace_us > 30000:
		print("[spike] %.1f ms at t=%.3f s" % [(now - _trace_us) / 1000.0, now / 1e6])
	_trace_us = now


func _finish() -> void:
	if _done:
		return
	_done = true
	var result := {
		"client": "godot",
		"engine": Engine.get_version_info().string,
		"renderer": RenderingServer.get_current_rendering_method(),
		"driver": RenderingServer.get_current_rendering_driver_name(),
		"adapter": RenderingServer.get_video_adapter_name(),
		"os": OS.get_name(),
		"window": [get_window().size.x, get_window().size.y],
		"screen_scale": DisplayServer.screen_get_scale(),
		"refresh_hz": DisplayServer.screen_get_refresh_rate(),
		"vsync": DisplayServer.window_get_vsync_mode(),
		"scaling_3d": [get_viewport().scaling_3d_mode, get_viewport().scaling_3d_scale],
		"time_to_office_ms_engine": office_ready_ms,
		"time_to_people_ms_engine": people_in_ms if people_in_ms >= 0.0 else null,
		"time_to_office_ms_launch": (ready_wall_ms - _t0_ms) if _t0_ms >= 0.0 else null,
		"time_to_people_ms_launch": (_people_wall_ms - _t0_ms) if _t0_ms >= 0.0 and _people_wall_ms >= 0.0 else null,
		"context": _context,
	}
	if not _frames.is_empty():
		result.merge(frame_stats(_frames))
		result["gpu_ms"] = spread(_gpu)
		result["render_cpu_ms"] = spread(_cpu)
		result["main_ms"] = spread(_main)
		if args.has("frames-out"):
			var fo := FileAccess.open(String(args["frames-out"]), FileAccess.WRITE)
			if fo:
				fo.store_line("interval_ms,gpu_ms,render_cpu_ms,main_ms")
				for i in _frames.size():
					fo.store_line("%.3f,%.3f,%.3f,%.3f" % [_frames[i], _gpu[i], _cpu[i], _main[i]])
				fo.close()
	if args.has("fx-off"):
		result["fx_off"] = String(args["fx-off"])
	result["quality"] = Quality.report()
	result["memory"] = memory_stats()
	var watch := get_tree().root.find_child("RenderWatch", true, false) as RenderWatch
	if watch:
		result["render_watch"] = watch.stats()
	if args.has("tex-report"):
		var rows := TexReport.report(get_tree().root)
		var total := 0
		for r: Dictionary in rows:
			total += int(r["bytes"])
		result["textures"] = {"count": rows.size(), "mb": total / 1048576.0, "largest": rows.slice(0, int(args["tex-report"]))}
	result["render"] = {
		"draw_calls": Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME),
		"objects": Performance.get_monitor(Performance.RENDER_TOTAL_OBJECTS_IN_FRAME),
		"primitives": Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME),
		"lod_threshold": get_viewport().mesh_lod_threshold,
	}
	# the same per pass: what the camera sees (depth and colour) and what the lights' shadow maps draw
	for pass_name: String in ["visible", "shadow"]:
		var t := Viewport.RENDER_INFO_TYPE_VISIBLE if pass_name == "visible" else Viewport.RENDER_INFO_TYPE_SHADOW
		result["render"][pass_name] = {
			"draw_calls": get_viewport().get_render_info(t, Viewport.RENDER_INFO_DRAW_CALLS_IN_FRAME),
			"objects": get_viewport().get_render_info(t, Viewport.RENDER_INFO_OBJECTS_IN_FRAME),
			"primitives": get_viewport().get_render_info(t, Viewport.RENDER_INFO_PRIMITIVES_IN_FRAME),
		}
	var out := String(args.get("bench-out", "user://bench.json"))
	var f := FileAccess.open(out, FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify(result, "  "))
		f.close()
	print("[bench] ", JSON.stringify(result))
	if String(args.get("quit-after-bench", "1")) != "0":
		AppQuit.quit(get_tree())


static func frame_stats(ms: PackedFloat64Array) -> Dictionary:
	var sorted := ms.duplicate()
	sorted.sort()
	var n := sorted.size()
	var total := 0.0
	for v in ms:
		total += v
	var worst := func(frac: float) -> float:
		var k := maxi(1, int(ceil(n * frac)))
		var s := 0.0
		for i in range(n - k, n):
			s += sorted[i]
		return 1000.0 / (s / k)
	# a frame "missed" at 120 Hz takes over 1.5 refresh intervals; a stutter over 3
	var over12 := 0
	var over16 := 0
	var over25 := 0
	for v in ms:
		if v > 12.5:
			over12 += 1
		if v > 16.67:
			over16 += 1
		if v > 25.0:
			over25 += 1
	return {
		"frames": n,
		"seconds": total / 1000.0,
		"avg_fps": 1000.0 * n / total,
		"low_1pct_fps": worst.call(0.01),
		"low_01pct_fps": worst.call(0.001),
		"p50_ms": sorted[int(n * 0.5)],
		"p99_ms": sorted[mini(n - 1, int(n * 0.99))],
		"max_ms": sorted[n - 1],
		"frames_over_12_5ms": over12,
		"frames_over_16_7ms": over16,
		"frames_over_25ms": over25,
	}


## p50 / p95 / p99 / max of a per-frame series.
static func spread(xs: PackedFloat64Array) -> Dictionary:
	var s := xs.duplicate()
	s.sort()
	var n := s.size()
	if n == 0:
		return {}
	return {"p50": s[int(n * 0.5)], "p95": s[mini(n - 1, int(n * 0.95))], "p99": s[mini(n - 1, int(n * 0.99))], "max": s[n - 1]}


func _soak() -> void:
	if people_in_ms < 0.0:
		await people_in
	var every := maxf(1.0, float(args.get("soak-every", "10")))
	var until := Time.get_ticks_msec() + float(args["soak"]) * 1000.0
	var samples: Array = []
	while true:
		var m := memory_stats()
		m["t"] = snappedf(Time.get_ticks_msec() / 1000.0, 0.1)
		samples.append(m)
		print("[soak] t=%.0f s objects=%d nodes=%d orphans=%d resources=%d static=%.1f MB" % [m["t"], m["objects"],
			m["nodes"], m["orphan_nodes"], m["resources"], m["static_mb"]])
		if Time.get_ticks_msec() >= until:
			break
		await get_tree().create_timer(every, true, false, true).timeout
	var f := FileAccess.open(String(args.get("bench-out", "user://soak.json")), FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify({"soak": samples}, "  "))
		f.close()
	AppQuit.quit(get_tree())


static func memory_stats() -> Dictionary:
	var m := {
		"objects": int(Performance.get_monitor(Performance.OBJECT_COUNT)),
		"nodes": int(Performance.get_monitor(Performance.OBJECT_NODE_COUNT)),
		"orphan_nodes": int(Performance.get_monitor(Performance.OBJECT_ORPHAN_NODE_COUNT)),
		"resources": int(Performance.get_monitor(Performance.OBJECT_RESOURCE_COUNT)),
		"static_mb": Performance.get_monitor(Performance.MEMORY_STATIC) / 1048576.0,
		"video_mb": Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED) / 1048576.0,
		"texture_mb": Performance.get_monitor(Performance.RENDER_TEXTURE_MEM_USED) / 1048576.0,
		"buffer_mb": Performance.get_monitor(Performance.RENDER_BUFFER_MEM_USED) / 1048576.0,
	}
	if OS.get_name() in ["macOS", "Linux"]:
		var out: Array = []
		if OS.execute("ps", ["-o", "rss=", "-p", str(OS.get_process_id())], out) == 0 and not out.is_empty():
			m["rss_mb"] = float(String(out[0]).strip_edges()) / 1024.0
	return m
