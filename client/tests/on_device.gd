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
## are keyed on it, decision 98). Then the kept sign-in (KeychainChecks), the app's Android plugin (PhoneChecks), then
## the sport worlds on the phone's renderer (WorldChecks; --no-worlds leaves them out). The engine's errors are counted
## from the start (ErrorLog): any shader or script error fails the run, and the other errors are listed.
## After a freeze in a world, run_android.sh (CI only, decision 98) starts the app once more and names that world in
## FROM_FILE: then this run starts at that world. The checks before it ran in the try that froze, in the same log.
## "<world> warm" there (run_android.sh's WARM_START): a second start of that world alone, with the run before's data,
## which must start warm (WorldChecks.warm). WORLDS_FILE (run_android.sh's WORLDS) names the worlds to check when it
## is not all of them: CI checks each world on its own emulator.

const KeychainChecks := preload("res://tests/keychain_checks.gd")
const PhoneChecks := preload("res://tests/phone_checks.gd")
const WorldChecks := preload("res://tests/world_checks.gd")
const ErrorLog := preload("res://tests/error_log.gd")
const FROM_FILE := "user://on-device-from.txt"
const WORLDS_FILE := "user://on-device-worlds.txt"

var _errors := ErrorLog.new()


func _init() -> void:
	OS.add_logger(_errors)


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
	var plan := _from().split(" ", false)
	var from := plan[0] if plan.size() > 0 else ""
	var warm := plan.size() > 1 and plan[1] == "warm"
	if warm:
		out["from"] = from
		out["warm"] = true
		print("on-device: a second start of the world %s, with the data of the run before" % from)
	elif from != "":
		out["from"] = from
		print("on-device: once more, from the world %s (the checks before it ran in the try before)" % from)
	else:
		var kc := KeychainChecks.new()
		kc.run()
		_add(out, "keychain", kc.checks, kc.failed)
		var ph := PhoneChecks.new()
		await ph.run()
		_add(out, "phone", ph.checks, ph.failed)
	if "--no-worlds" in OS.get_cmdline_args() or "--no-worlds" in OS.get_cmdline_user_args():
		print("on-device: worlds: left out (--no-worlds)")
	else:
		var wc := WorldChecks.new()
		wc.from = from
		wc.warm = warm
		wc.worlds = _worlds()
		if wc.worlds != WorldChecks.WORLDS:
			print("on-device: the worlds to check: %s" % " ".join(wc.worlds))
		await wc.run(self)
		_add(out, "worlds", wc.checks, wc.failed)
		(out["worlds"] as Dictionary).merge({"fps": wc.fps, "shots": wc.shots, "seconds": wc.timings,
			"checked": wc.worlds})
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


## What FROM_FILE says (read once, then removed): a world, then "warm" for a warm second start; "" without it.
func _from() -> String:
	if not FileAccess.file_exists(FROM_FILE):
		return ""
	var from := FileAccess.get_file_as_string(FROM_FILE).strip_edges()
	DirAccess.remove_absolute(FROM_FILE)
	return from


## What WORLDS_FILE says: the worlds to check, by name (kept: a second start after a freeze checks the same ones);
## every world (WorldChecks.WORLDS) without it.
func _worlds() -> Array:
	if not FileAccess.file_exists(WORLDS_FILE):
		return WorldChecks.WORLDS.duplicate()
	return Array(FileAccess.get_file_as_string(WORLDS_FILE).strip_edges().split(" ", false))


func _add(out: Dictionary, part: String, checks: int, failed: int) -> void:
	out[part] = {"checks": checks, "failed": failed}
	out["checks"] = int(out["checks"]) + checks
	out["failed"] = int(out["failed"]) + failed
	print("on-device: %s: %d checks, %d failed" % [part, checks, failed])
