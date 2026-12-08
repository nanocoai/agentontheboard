extends Node
## Checks Web-export helpers: browser query-string parsing (relative server resolution, URI decoding, and
## allowlisting so URL parameters cannot inject local file paths or test hooks) and the Web export preset.
## A scene, not a --script run (Bench references the Quality autoload). After an import:
##   Godot --headless --path client res://tests/test_web.tscn

var checks := 0
var failed := 0


func _check(ok: bool, what: String) -> void:
	checks += 1
	if not ok:
		failed += 1
		print("FAIL: ", what)


func _ready() -> void:
	var empty: Dictionary = Bench.parse_query_string("")
	_check(empty.is_empty(), "empty query produces empty args")

	var full: Dictionary = Bench.parse_query_string(
		"?server=https%3A%2F%2Foffice.example.com%2Flab&tv&quality=medium&panel=card%3Agavriel&demo=1"
	)
	_check(full.get("server") == "https://office.example.com/lab", "absolute server URL is URI-decoded")
	_check(full.get("tv") == "1", "bare flag parameter becomes '1'")
	_check(full.get("quality") == "medium", "quality parameter is accepted")
	_check(full.get("panel") == "card:gavriel", "panel parameter is URI-decoded")
	_check(full.get("demo") == "1", "demo parameter is accepted")

	var rel: Dictionary = Bench.parse_query_string("?server=/s/lab&as=gavriel", "https://uncommons.dev/")
	_check(rel.get("server") == "https://uncommons.dev/s/lab", "relative server path resolves against page origin")
	_check(rel.get("as") == "gavriel", "impersonation parameter is accepted")

	var unsafe: Dictionary = Bench.parse_query_string(
		"?feed=/etc/passwd&keychain=/tmp/k&test-browser=1&e2e-act=1&bench-out=/tmp/x&server=/s/lab",
		"https://uncommons.dev"
	)
	_check(not unsafe.has("feed"), "local feed file path is ignored from URL query")
	_check(not unsafe.has("keychain"), "keychain override is ignored from URL query")
	_check(not unsafe.has("test-browser"), "test-browser hook is ignored from URL query")
	_check(not unsafe.has("e2e-act"), "e2e-act hook is ignored from URL query")
	_check(not unsafe.has("bench-out"), "bench-out path is ignored from URL query")
	_check(unsafe.get("server") == "https://uncommons.dev/s/lab", "valid server parameter still parsed alongside ignored keys")

	var cfg := ConfigFile.new()
	_check(cfg.load("res://export_presets.cfg") == OK, "export_presets.cfg loads")
	var found_web := false
	for sec in cfg.get_sections():
		if sec.begins_with("preset.") and not sec.ends_with(".options") and String(cfg.get_value(sec, "platform", "")) == "Web":
			found_web = true
			var opts := sec + ".options"
			_check(String(cfg.get_value(sec, "name", "")) == "Web", "Web preset is named 'Web'")
			_check(not bool(cfg.get_value(opts, "variant/thread_support", true)), "Web preset defaults to single-threaded (no COOP/COEP required)")
			_check(String(cfg.get_value(sec, "include_filter", "")).contains("fonts/emoji/OFL.txt"), "Web preset includes emoji licence")
			_check(not String(cfg.get_value(sec, "exclude_filter", "")).contains("fonts/emoji/*"), "Web preset keeps bundled emoji font")
	_check(found_web, "export_presets.cfg defines a Web preset")

	print("test_web: %d checks, %s" % [checks, "ok" if failed == 0 else "%d failed" % failed])
	get_tree().quit(1 if failed > 0 else 0)
