extends SceneTree
## A stand-in test for the runner's own checks (check.sh): a script error stops its checks part way, and the test
## still prints its final line with no failed check and ends with status 0, as a test of the app can. tests/run.sh
## must say it failed.

var checks := 0
var failed := 0


func _initialize() -> void:
	_main.call_deferred()


func _main() -> void:
	await _run()
	print("test_stops_early: %d checks, %d failed" % [checks, failed])
	quit(1 if failed else 0)


func _run() -> void:
	_check(true, "the first check")
	await process_frame
	var gone: Node = null
	_check(gone.name == "never read", "a check after the error, which never runs")


func _check(ok: bool, what: String) -> void:
	checks += 1
	if not ok:
		failed += 1
		printerr("FAIL " + what)
