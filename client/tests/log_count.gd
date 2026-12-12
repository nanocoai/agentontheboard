extends Logger
## What the engine reports while a test's checks run (OS.add_logger, then OS.remove_logger): its errors (a script error
## too) and its warnings, with their words, so a test can tell how many it saw (test_director_beats,
## test_director_scenes). The engine calls this from any thread, so it keeps them under a lock.

var _lock := Mutex.new()
var _seen: Array = []   ## [a warning, its words]


func _log_error(_function: String, _file: String, _line: int, code: String, rationale: String, _editor_notify: bool,
		error_type: int, _script_backtraces: Array[ScriptBacktrace]) -> void:
	_lock.lock()
	_seen.append([error_type == ERROR_TYPE_WARNING, rationale if not rationale.is_empty() else code])
	_lock.unlock()


func _log_message(_message: String, _error: bool) -> void:
	pass


## The errors seen so far (the warnings with `warnings`) whose words hold `part` (all of them for "": in Godot, no
## text contains "").
func seen(warnings := false, part := "") -> PackedStringArray:
	var out := PackedStringArray()
	_lock.lock()
	for e: Array in _seen:
		if bool(e[0]) == warnings and (part.is_empty() or String(e[1]).contains(part)):
			out.append(String(e[1]))
	_lock.unlock()
	return out
