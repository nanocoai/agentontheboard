class_name RenderWatch
extends Node
## Counts the engine errors the office logs while it runs, and the draws the renderer skipped.
##
## Seen with Godot 4.7.2 on Metal before the office waited for the renderer's shader groups (Office.
## _settle_shader_groups): in some starts, some static objects (the floor and walls, the view through the window,
## plant pots) were never drawn in colour and stayed black for the whole session, and Godot logged
## 'Parameter "uniform_set" is null' from draw_list_draw for each skipped draw. This counter keeps such a start
## visible: the bench result carries it (render_watch), and the benchmark harness leaves runs with render errors
## out. Warnings are counted apart: they are not render errors.

const CHECK_EVERY_S := 0.5

var skipped_draws := 0    ## 'uniform_set is null' errors from draw_list_draw
var errors := 0           ## all engine errors (not warnings)
var warnings := 0
var first_skip_ms := -1   ## engine time of the first skipped draw
var _log := _ErrorCount.new()
var _t := 0.0


func _ready() -> void:
	OS.add_logger(_log)
	tree_exiting.connect(func() -> void: OS.remove_logger(_log))


func _process(delta: float) -> void:
	_t += delta
	if _t < CHECK_EVERY_S:
		return
	_t = 0.0
	var c := _log.take()
	errors += int(c["errors"])
	warnings += int(c["warnings"])
	if int(c["skipped_draws"]) > 0:
		if first_skip_ms < 0:
			first_skip_ms = Time.get_ticks_msec()
			push_warning("render watch: the renderer is skipping draws (uniform_set is null); some objects stay black")
		skipped_draws += int(c["skipped_draws"])


func stats() -> Dictionary:
	return {"skipped_draws": skipped_draws, "errors": errors, "warnings": warnings, "first_skip_ms": first_skip_ms}


## Counts engine errors and warnings. Godot calls a logger from any thread, so the counts are kept under a lock.
class _ErrorCount:
	extends Logger
	var _m := Mutex.new()
	var _errors := 0
	var _warnings := 0
	var _skipped := 0

	func _log_error(function: String, _file: String, _line: int, code: String, _rationale: String, _editor_notify: bool,
			error_type: int, _script_backtraces: Array[ScriptBacktrace]) -> void:
		_m.lock()
		if error_type == ERROR_TYPE_WARNING:
			_warnings += 1
			_m.unlock()
			return
		_errors += 1
		if function == "draw_list_draw" and code.contains("uniform_set"):
			_skipped += 1
		_m.unlock()

	func _log_message(_message: String, _error: bool) -> void:
		pass

	func take() -> Dictionary:
		_m.lock()
		var out := {"errors": _errors, "warnings": _warnings, "skipped_draws": _skipped}
		_errors = 0
		_warnings = 0
		_skipped = 0
		_m.unlock()
		return out
