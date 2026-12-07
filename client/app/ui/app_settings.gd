class_name AppSettings
extends RefCounted
## The person's own choices on this device (user://settings.cfg): what is open, sound, what they have seen.
## Never office data, never tokens. Benchmark and screenshot runs read the defaults and write nothing, so every
## run starts the same.

const PATH := "user://settings.cfg"


static func get_value(section: String, key: String, default: Variant) -> Variant:
	if _fixed():
		return default
	var cf := ConfigFile.new()
	if cf.load(PATH) != OK:
		return default
	return cf.get_value(section, key, default)


static func set_value(section: String, key: String, value: Variant) -> void:
	if _fixed():
		return
	var cf := ConfigFile.new()
	cf.load(PATH)
	cf.set_value(section, key, value)
	cf.save(PATH)


static func _fixed() -> bool:
	var bench := (Engine.get_main_loop() as SceneTree).root.get_node_or_null("Bench")
	return bench != null and bool(bench.get("enabled"))
