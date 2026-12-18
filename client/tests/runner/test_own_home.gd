extends SceneTree
## A stand-in test for the runner's own checks (check.sh): it says its home folder and where its user:// files go,
## so the check can see that tests/run.sh gave it a home folder of its own (never the app's files on this computer)
## and removed that folder after it. It writes nothing.

var checks := 0
var failed := 0


func _initialize() -> void:
	_main.call_deferred()


func _main() -> void:
	var home := OS.get_environment("HOME")
	print("home: " + home)
	print("user files: " + OS.get_user_data_dir())
	_check(not home.is_empty(), "a home folder")
	await process_frame
	print("test_own_home: %d checks, %d failed" % [checks, failed])
	quit(1 if failed else 0)


func _check(ok: bool, what: String) -> void:
	checks += 1
	if not ok:
		failed += 1
		printerr("FAIL " + what)
