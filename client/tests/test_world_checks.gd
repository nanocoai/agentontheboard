extends Node
## Checks the on-device world checks (tests/world_checks.gd) on a computer, headless: they open the soccer club and
## pass through each of its views, then watch the match on its pitch and stop on the wide camera, the scorer up close
## and the replay's two angles, and close it; then the padel club: the padel game asked for as it starts (headless, its
## people are in at once, so it opens at once), its overview and the live match in the match view, by day and in the
## evening; then the school's classroom, by day and in the evening. A headless run draws nothing, so there are no
## pictures, and every frame rate is a number to show only. The error log (tests/error_log.gd) sorts the engine's
## errors: a shader's and a script's fail the on-device run, the others are listed. So a change to a world or the match
## view that the device checks depend on fails here first, without a phone. Then the checks once more from the padel
## club, as after a freeze in it (run_android.sh's one more try, decision 98): the soccer club is left out. The padel
## club alone, and the classroom alone (run_android.sh's WORLDS: CI checks each world on its own emulator). A second
## start of the soccer club alone (run_android.sh's WARM_START): its load and first view (headless, every start is
## warm: nothing is built). And a check that waits says so while it waits (a line a minute on a device; here a line
## every 0.1 s, on a clock that moves a fixed step a frame, and once on the real clock).
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_world_checks.tscn      (TEST_VERBOSE=1 prints every check)

const WorldChecks := preload("res://tests/world_checks.gd")
const ErrorLog := preload("res://tests/error_log.gd")
const PackIndex := preload("res://app/office/pack_index.gd")
const VIEWS := ["club_overview_day", "club_broadcast_day", "club_bench_day", "club_broadcast_evening", "match_wide",
	"match_close", "match_replay_side", "match_replay_goal", "padel_game", "padel_overview_day", "padel_match_day",
	"padel_match_evening", "padel_overview_evening", "school_overview_day", "school_overview_evening"]
## The classroom's views and time, which a build without the school's pack (the open mirror) does not have
var _school_here := PackIndex.has_pack("school")

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"


func _ready() -> void:
	_error_log()
	var errors := ErrorLog.new()
	OS.add_logger(errors)
	var wc := WorldChecks.new()
	await wc.run(self)
	OS.remove_logger(errors)
	_check(wc.checks > 20 and wc.failed == 0, "the world checks pass (%d checks, %d failed)" % [wc.checks, wc.failed])
	_check(_views().all(func(v: String) -> bool: return wc.fps.has(v)),
		"each view is held and its frames counted (%s)" % [wc.fps.keys()])
	_check(wc.shots.is_empty(), "a headless run keeps no pictures")
	_check(["club", "match", "padel", "all"].all(func(k: String) -> bool: return wc.timings.has(k))
		and wc.timings.has("school") == _school_here, "the times are kept (%s)" % [wc.timings])
	_check(get_child_count() == 0, "the worlds are gone after the checks (%d nodes left)" % get_child_count())
	var padel := WorldChecks.new()
	padel.from = "padel"
	await padel.run(self)
	_check(padel.checks > 5 and padel.failed == 0, "from the padel club, they pass (%d checks, %d failed)" % [
		padel.checks, padel.failed])
	_check(padel.fps.keys() == _views().filter(func(v: String) -> bool: return v.begins_with("padel_") or v.begins_with("school_")),
		"from the padel club: its views and the classroom's only (%s)" % [padel.fps.keys()])
	_check(padel.timings.has("padel") and padel.timings.has("school") == _school_here and not padel.timings.has("club")
		and not padel.timings.has("match"), "and their times only (%s)" % [padel.timings])
	_check(get_child_count() == 0, "the padel club is gone after them (%d nodes left)" % get_child_count())
	var only := WorldChecks.new()
	only.worlds = ["padel"]
	await only.run(self)
	_check(only.checks > 5 and only.failed == 0 and only.fps.keys() == VIEWS.filter(func(v: String) -> bool:
		return v.begins_with("padel_")) and only.timings.has("padel") and not only.timings.has("club")
		and not only.timings.has("school"), "the padel club alone (worlds: run_android.sh's WORLDS): its views and time "
		+ "only (%d checks, %d failed, %s, %s)" % [only.checks, only.failed, only.fps.keys(), only.timings])
	_check(get_child_count() == 0, "and it is gone after them (%d nodes left)" % get_child_count())
	var school := WorldChecks.new()
	school.worlds = ["school"]
	await school.run(self)
	if _school_here:
		_check(school.checks >= 5 and school.failed == 0 and school.fps.keys() == ["school_overview_day",
			"school_overview_evening"] and school.timings.has("school") and not school.timings.has("padel"),
			"the classroom alone: its views by day and in the evening, and its load (%d checks, %d failed, %s, %s)" % [
			school.checks, school.failed, school.fps.keys(), school.timings])
	else:
		_check(school.failed == 0 and school.fps.is_empty() and not school.timings.has("school"),
			"without the school's pack (the open mirror), the classroom alone checks nothing and fails nothing")
	_check(get_child_count() == 0, "the classroom is gone after them (%d nodes left)" % get_child_count())
	var again := WorldChecks.new()
	again.from = "soccer"
	again.warm = true
	await again.run(self)
	_check(again.checks >= 3 and again.failed == 0, "a warm second start of the soccer club: %d checks, %d failed"
		% [again.checks, again.failed])
	_check(again.fps.keys() == ["club_overview_warm"] and again.timings.has("soccer_warm")
		and not again.timings.has("club"), "its load and first view only (%s, %s)" % [again.fps.keys(), again.timings])
	_check(get_child_count() == 0, "the club is gone after it (%d nodes left)" % get_child_count())
	# A check that waits in vain gives up in time, and says it still waits as it waits, but never more often than
	# say_every_ms. It reads its clock once a frame, and a busy machine's frames can be long (with frames of 200 ms, two
	# lines fit in 0.45 s, not three), so these waits keep a clock that moves a fixed step a frame (the engine's frame
	# count): the frames are real, their time is given. [ms a frame, the frame it gives up at, its lines]: 30 ms, a line
	# at frames 4, 8 and 12 (the first frame 100 ms or more after the last line), and it gives up at frame 16 (480 ms);
	# 50 ms, a line every second frame; 200 ms, a line a frame (never two in one); 1000 ms, a frame longer than the whole
	# wait: it gives up at once, with no line.
	for want: Array in [[30, 16, 3], [50, 10, 4], [200, 3, 2], [1000, 1, 0]]:
		var step: int = want[0]
		var wait := WorldChecks.new()
		wait._host = self
		wait.say_every_ms = 100
		var f0 := Engine.get_process_frames()
		wait.clock = func() -> int: return (Engine.get_process_frames() - f0) * step
		var met: bool = await wait._until(func() -> bool: return false, 0.45, "nothing")
		var frames := Engine.get_process_frames() - f0
		_check(not met and frames == want[1] and wait.said_waiting == want[2], ("a check that waits in vain, %d ms a "
			+ "frame: it gives up at frame %d (%d), and says it still waits %d times (%d)") % [step, want[1], frames,
			want[2], wait.said_waiting])
	var real := WorldChecks.new()
	real._host = self
	real.say_every_ms = 100
	var t0 := Time.get_ticks_msec()
	var met_real: bool = await real._until(func() -> bool: return false, 0.45, "nothing")
	var took := Time.get_ticks_msec() - t0
	_check(not met_real and took >= 450 and real.said_waiting <= took / 100, ("and on the real clock: it gives up, not "
		+ "before its time (%d ms), and says it at most every 100 ms (%d lines)") % [took, real.said_waiting])
	var errs := errors.report()
	_check((errs["shader"] as Array).is_empty() and (errs["script"] as Array).is_empty(),
		"no shader or script error while they ran (%s)" % [errs])
	print("test_world_checks: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed > 0 else 0)


## The views a run holds: the classroom's only where the school's pack is.
func _views() -> Array:
	return VIEWS.filter(func(v: String) -> bool: return _school_here or not v.begins_with("school_"))


func _check(ok: bool, what: String) -> bool:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)
	return ok


## The error log's sorting, and a picture that is one colour.
func _error_log() -> void:
	_check(ErrorLog.is_shader_error("Error compiling Fragment shader."), "the driver's compile error is a shader's")
	_check(ErrorLog.is_shader_error("SceneShaderGLES3: Fragment shader compilation failed:"), "so is OpenGL's")
	_check(ErrorLog.is_shader_error("Couldn't create Vulkan graphics pipelines (VkResult error -3)."),
		"and a pipeline the driver could not make")
	_check(not ErrorLog.is_shader_error("Condition \"!texture\" is true.") and not ErrorLog.is_shader_error(
		"TEXTURE_USAGE_TRANSIENT_BIT texture must not be used for sampling in a shader."), "others are not")
	var el := ErrorLog.new()
	el._log_error("f", "a.gd", 1, "a script's error", "", false, Logger.ERROR_TYPE_SCRIPT, [])
	el._log_error("f", "b.gdshader", 2, "", "Unknown identifier", false, Logger.ERROR_TYPE_SHADER, [])
	el._log_error("f", "c.cpp", 3, "Error compiling Vertex shader.", "", false, Logger.ERROR_TYPE_ERROR, [])
	el._log_error("f", "d.cpp", 4, "Condition \"!x\" is true.", "", false, Logger.ERROR_TYPE_ERROR, [])
	el._log_error("f", "e.cpp", 5, "a warning", "", false, Logger.ERROR_TYPE_WARNING, [])
	var r := el.report()
	_check((r["script"] as Array).size() == 1 and (r["shader"] as Array).size() == 2 and (r["other"] as Array).size() == 1,
		"the log sorts them: a script's, two shaders' (the engine's and the driver's), one other, no warning (%s)" % [r])
	_check(String((r["shader"] as Array)[0]).contains("Unknown identifier") and String((r["shader"] as Array)[0]).contains("b.gdshader:2"),
		"with the error's words and where it was")
	var one := Image.create(64, 64, false, Image.FORMAT_RGBA8)
	one.fill(Color(0.1, 0.1, 0.1))
	_check(WorldChecks.blank(one), "a picture of one colour is blank")
	var two := one.duplicate() as Image
	two.fill_rect(Rect2i(0, 0, 32, 64), Color(0.8, 0.9, 0.7))
	_check(not WorldChecks.blank(two), "one with something drawn is not")
