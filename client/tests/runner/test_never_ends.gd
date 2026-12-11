extends SceneTree
## A stand-in test for the runner's own checks (check.sh): it never ends, so the time limit ends it, and tests/run.sh
## must say it failed.


func _initialize() -> void:
	print("waiting for ever")
