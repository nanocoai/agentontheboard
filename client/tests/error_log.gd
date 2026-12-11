extends Logger
## The engine's errors while the on-device checks run (on_device.gd adds it with OS.add_logger): a shader that does
## not compile for the device's renderer (the engine's shader errors, and its errors that name a shader or a pipeline
## that failed: the driver's compile, a pipeline the driver could not make), script errors, and the other errors.
## on_device.gd fails on any shader or script error and lists the other errors for information. The engine calls this
## from any thread, so it only keeps the lines under a lock; report() sorts them.

const KEEP := 400
## An error is a shader's when it names a shader or a pipeline and says that something failed.
const SHADER_WORDS: Array[String] = ["shader", "pipeline", "spir-v", "spirv", "glslang"]
const FAIL_WORDS: Array[String] = ["compil", "fail", "couldn't", "could not", "unable", "invalid", "error"]

var _lock := Mutex.new()
var _seen: Array = []   ## [error type, text, where], at most KEEP
var _more := 0          ## errors past KEEP


func _log_error(function: String, file: String, line: int, code: String, rationale: String, _editor_notify: bool,
		error_type: int, _script_backtraces: Array[ScriptBacktrace]) -> void:
	if error_type == ERROR_TYPE_WARNING:
		return
	_lock.lock()
	if _seen.size() < KEEP:
		_seen.append([error_type, rationale if not rationale.is_empty() else code, "%s (%s:%d)" % [function, file, line]])
	else:
		_more += 1
	_lock.unlock()


func _log_message(_message: String, _error: bool) -> void:
	pass


## The errors so far, sorted: {shader: [text], script: [text], other: [text], more: errors past KEEP}.
func report() -> Dictionary:
	_lock.lock()
	var seen := _seen.duplicate()
	var more := _more
	_lock.unlock()
	var out := {"shader": [], "script": [], "other": [], "more": more}
	for e: Array in seen:
		var line := "%s, at %s" % [String(e[1]).strip_edges().left(300), e[2]]
		match int(e[0]):
			ERROR_TYPE_SHADER:
				(out["shader"] as Array).append(line)
			ERROR_TYPE_SCRIPT:
				(out["script"] as Array).append(line)
			_:
				(out["shader" if is_shader_error(String(e[1])) else "other"] as Array).append(line)
	return out


## Whether an engine error's text is a shader's or a pipeline's that failed (the driver's compile, the pipeline).
static func is_shader_error(text: String) -> bool:
	var t := text.to_lower()
	return SHADER_WORDS.any(func(w: String) -> bool: return t.contains(w)) \
		and FAIL_WORDS.any(func(w: String) -> bool: return t.contains(w))
