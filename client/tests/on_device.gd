extends Node
## Checks that need a phone, run on the phone. The official export templates take no script or scene from the
## command line, so the "Android tests" and "iOS tests" export presets add the feature `on_device_tests`, which
## makes this the main scene (project.godot: application/run/main_scene.on_device_tests). It prints each result
## (Android: the godot tag in logcat; iOS: the system log, under the app's bundle id), writes them to
## user://on-device.json and quits (an iOS app cannot quit itself: whoever started it stops it).
##   client/tests/run_android.sh       build, install and run it on the emulator or phone adb sees
## The phone builds workflow runs the Android tests build on the emulator (the Mobile renderer on Vulkan) and the
## iOS tests build in an iPhone Simulator (the Compatibility renderer, with --no-worlds).
##
## First, that the build has its id (PipelineWarmer.BUILD_ID: each export writes a new one, and the scenes' warm notes
## are keyed on it, decision 98). Then the kept sign-in (KeychainChecks), the app's Android plugin (PhoneChecks), the
## signs, emoji and names in the phone's own font with the app's two after it (SignChecks), then
## the sport worlds on the phone's renderer (WorldChecks; --no-worlds leaves them out). The engine's errors are counted
## from the start (ErrorLog): any shader or script error fails the run, and the other errors are listed.
## WARM_FILE (run_android.sh's WARM_START) names a world for a second start of it alone, with the run before's data:
## it must start warm (WorldChecks.warm). WORLDS_FILE (run_android.sh's WORLDS) names the worlds to check when it is not
## all of them: CI checks each world on its own emulator.

const KeychainChecks := preload("res://tests/keychain_checks.gd")
const PhoneChecks := preload("res://tests/phone_checks.gd")
const SignChecks := preload("res://tests/sign_checks.gd")
const WorldChecks := preload("res://tests/world_checks.gd")
const ErrorLog := preload("res://tests/error_log.gd")
const WARM_FILE := "user://on-device-warm.txt"
const WORLDS_FILE := "user://on-device-worlds.txt"

var _errors := ErrorLog.new()


func _init() -> void:
	OS.add_logger(_errors)


## AppQuit.say holds a lambda of this script (_ready): it goes with this node. Left in AppQuit's static variable, the
## lambda would hold the last reference to this script at Godot's end, and Godot 4.7.2 aborts the app as it quits: the
## lambda lets go of its script before it takes itself off that script's list, whose lock is gone with the script
## ("pthread_mutex_lock called on a destroyed mutex" on Android, in ScriptServer::finish_languages; fixed for Godot 4.8
## by godotengine/godot#122533).
func _exit_tree() -> void:
	AppQuit.say = Callable()


func _ready() -> void:
	await get_tree().process_frame
	var renderer := {"method": RenderingServer.get_current_rendering_method(),
		"driver": RenderingServer.get_current_rendering_driver_name(),
		"adapter": RenderingServer.get_video_adapter_name(), "api": RenderingServer.get_video_adapter_api_version()}
	print("on-device: renderer %s on %s %s, %s" % [renderer["method"], renderer["driver"], renderer["api"],
		renderer["adapter"]])
	var out := {"platform": OS.get_name(), "renderer": renderer, "checks": 0, "failed": 0}
	var has_id := FileAccess.file_exists(PipelineWarmer.BUILD_ID)
	if not has_id:
		printerr("FAIL build: no build id (%s): a new build would find its scenes warm" % PipelineWarmer.BUILD_ID)
	print("on-device: build %s" % PipelineWarmer._build_stamp())
	_add(out, "build", 1, 0 if has_id else 1)
	# a cold start's loads, one after the other (decision 98): after a freeze, the log says what loaded; the frames say
	# what the turns cost on a phone, which draws them far faster than this emulator
	AppQuit.say = func(line: String) -> void: print("on-device: %s (frame %d)" % [line, Engine.get_frames_drawn()])
	var warm := _warm()
	if warm != "":
		out["warm"] = warm
		print("on-device: a second start of the world %s, with the data of the run before" % warm)
		var ph := PhoneChecks.new()
		ph.run_warm()
		_add(out, "phone", ph.checks, ph.failed)
	else:
		var kc := KeychainChecks.new()
		kc.run()
		_add(out, "keychain", kc.checks, kc.failed)
		var ph := PhoneChecks.new()
		await ph.run()
		_add(out, "phone", ph.checks, ph.failed)
		var sc := SignChecks.new()
		Ui.share_fallbacks()   # as the app's start does (main.gd)
		sc.run("this phone (%s)" % OS.get_name())
		_add(out, "signs", sc.checks, sc.failed)
	if "--no-worlds" in OS.get_cmdline_args() or "--no-worlds" in OS.get_cmdline_user_args():
		print("on-device: worlds: left out (--no-worlds)")
	else:
		var wc := WorldChecks.new()
		wc.warm = warm
		wc.worlds = _worlds()
		if wc.worlds != WorldChecks.WORLDS:
			print("on-device: the worlds to check: %s" % " ".join(wc.worlds))
		await wc.run(self)
		_add(out, "worlds", wc.checks, wc.failed)
		(out["worlds"] as Dictionary).merge({"fps": wc.fps, "shots": wc.shots, "seconds": wc.timings,
			"checked": wc.worlds})
	for line: String in PhoneChecks.pipeline_files():
		print("on-device: the engine's file of finished pipelines: %s" % line)
	# the engine's errors: none from a shader or a script
	var errs := _errors.report()
	OS.remove_logger(_errors)
	var shader: Array = errs["shader"]
	var script: Array = errs["script"]
	var other: Array = errs["other"]
	for line: String in shader.slice(0, 12) + script.slice(0, 12) + other.slice(0, 12):
		print("on-device: error: %s" % line)
	if not shader.is_empty() or not script.is_empty():
		printerr("FAIL errors: %d shader errors, %d script errors" % [shader.size(), script.size()])
	_add(out, "errors", 2, int(not shader.is_empty()) + int(not script.is_empty()))
	(out["errors"] as Dictionary).merge({"shader": shader.slice(0, 40), "script": script.slice(0, 40),
		"other": other.size(), "other_first": other.slice(0, 12), "more": errs["more"]})
	print("on-device: errors: %d shader, %d script, %d other" % [shader.size(), script.size(), other.size()])
	var f := FileAccess.open("user://on-device.json", FileAccess.WRITE)
	if f != null:
		f.store_string(JSON.stringify(out))
		f.close()
	print("on-device: %d checks, %d failed" % [out["checks"], out["failed"]])
	get_tree().quit(1 if int(out["failed"]) > 0 else 0)


## What WARM_FILE says (read once, then removed): the world of a warm second start; "" without it.
func _warm() -> String:
	if not FileAccess.file_exists(WARM_FILE):
		return ""
	var world := FileAccess.get_file_as_string(WARM_FILE).strip_edges()
	DirAccess.remove_absolute(WARM_FILE)
	return world


## What WORLDS_FILE says: the worlds to check, by name; every world (WorldChecks.WORLDS) without it.
func _worlds() -> Array:
	if not FileAccess.file_exists(WORLDS_FILE):
		return WorldChecks.WORLDS.duplicate()
	return Array(FileAccess.get_file_as_string(WORLDS_FILE).strip_edges().split(" ", false))


func _add(out: Dictionary, part: String, checks: int, failed: int) -> void:
	out[part] = {"checks": checks, "failed": failed}
	out["checks"] = int(out["checks"]) + checks
	out["failed"] = int(out["failed"]) + failed
	print("on-device: %s: %d checks, %d failed" % [part, checks, failed])
