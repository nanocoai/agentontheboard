extends SceneTree
## A stand-in test for the runner's own checks (check.sh): a script it loads does not parse (like an app script
## with a parse error), and the test goes on to its end with status 0. tests/run.sh must say it failed.


func _initialize() -> void:
	var broken := GDScript.new()
	broken.source_code = "extends RefCounted\nfunc missing_a_name(:\n\tpass\n"
	var _err := broken.reload()
	print("test_parse_error: 1 checks, 0 failed")
	quit(0)
