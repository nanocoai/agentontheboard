extends SceneTree
## A stand-in test for the runner's own checks (check.sh): it reaches its end with every check passed, so
## tests/run.sh must say it passed.

var checks := 0
var failed := 0


func _initialize() -> void:
	_main.call_deferred()


func _main() -> void:
	await _run()
	print("test_passes: %d checks, %d failed" % [checks, failed])
	quit(1 if failed else 0)


func _run() -> void:
	_check(1 + 1 == 2, "sums")
	await process_frame
	_check("ab".length() == 2, "lengths")


func _check(ok: bool, what: String) -> void:
	checks += 1
	if not ok:
		failed += 1
		printerr("FAIL " + what)
