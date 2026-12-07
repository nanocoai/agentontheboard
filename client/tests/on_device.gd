extends Node
## Checks that need a phone, run on the phone. The official export templates take no script or scene from the
## command line, so the "Android tests" and "iOS tests" export presets add the feature `on_device_tests`, which
## makes this the main scene (project.godot: application/run/main_scene.on_device_tests). It prints each result
## (Android: the godot tag in logcat; iOS: the system log, under the app's bundle id), writes them to
## user://on-device.json and quits (an iOS app cannot quit itself: whoever started it stops it).
##   client/tests/run_android.sh       build, install and run it on the emulator or phone adb sees
## The phone builds workflow runs the iOS tests build in an iPhone Simulator.

const KeychainChecks := preload("res://tests/keychain_checks.gd")


func _ready() -> void:
	await get_tree().process_frame
	var out := {"platform": OS.get_name(), "checks": 0, "failed": 0}
	var kc := KeychainChecks.new()
	kc.run()
	out["keychain"] = {"checks": kc.checks, "failed": kc.failed}
	out["checks"] = kc.checks
	out["failed"] = kc.failed
	print("on-device: keychain: %d checks, %d failed" % [kc.checks, kc.failed])
	var f := FileAccess.open("user://on-device.json", FileAccess.WRITE)
	if f != null:
		f.store_string(JSON.stringify(out))
		f.close()
	print("on-device: %d checks, %d failed" % [out["checks"], out["failed"]])
	get_tree().quit(1 if int(out["failed"]) > 0 else 0)
