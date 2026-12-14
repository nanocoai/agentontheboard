class_name AppSettings
extends RefCounted
## The person's own choices on this device (user://settings.cfg): what is open, sound, what they have seen.
## Never office data, never tokens. Benchmark and screenshot runs read the defaults and write nothing, so every
## run starts the same. The client's tests (a scene or a script from res://tests/, as tests/run.sh runs them) keep
## theirs in memory: each test starts with none, and a test run never reads or changes the person's file.

const PATH := "user://settings.cfg"

static var _test := -1                       ## whether this process runs one of the client's tests (-1: not looked yet)
static var _in_memory := ConfigFile.new()    ## a test's settings
static var reads := 0                        ## how often get_value was asked: a test counts them


## A choice, or `default` when the person made none. Each time it loads and parses the file: who needs a choice in every
## frame keeps it in a variable.
static func get_value(section: String, key: String, default: Variant) -> Variant:
	reads += 1
	if _fixed():
		return default
	if is_test():
		return _in_memory.get_value(section, key, default)
	var cf := ConfigFile.new()
	if cf.load(PATH) != OK:
		return default
	return cf.get_value(section, key, default)


static func set_value(section: String, key: String, value: Variant) -> void:
	if _fixed():
		return
	if is_test():
		_in_memory.set_value(section, key, value)
		return
	var cf := ConfigFile.new()
	cf.load(PATH)
	cf.set_value(section, key, value)
	cf.save(PATH)


## Whether this process runs one of the client's tests: its scene or script is in res://tests/.
static func is_test() -> bool:
	if _test < 0:
		_test = 0
		for a in OS.get_cmdline_args():
			if a.begins_with("res://tests/"):
				_test = 1
	return _test == 1


static func _fixed() -> bool:
	var bench := (Engine.get_main_loop() as SceneTree).root.get_node_or_null("Bench")
	return bench != null and bool(bench.get("enabled"))
