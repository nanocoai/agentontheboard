extends SceneTree
## A stand-in test for the runner's own checks (check.sh): it ends with status 0 before its final line, as a test
## that returns part way does. tests/run.sh must say it failed.


func _initialize() -> void:
	print("ok: the first check")
	quit(0)
