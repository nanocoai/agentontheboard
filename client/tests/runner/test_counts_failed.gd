extends SceneTree
## A stand-in test for the runner's own checks (check.sh): its final line counts a failed check, but it ends with
## status 0. tests/run.sh must say it failed.


func _initialize() -> void:
	printerr("FAIL a check")
	print("test_counts_failed: 3 checks, 1 failed")
	quit(0)
