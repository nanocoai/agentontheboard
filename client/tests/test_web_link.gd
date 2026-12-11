extends Node
## Checks that the app opens only web addresses (WebLink): https:// and http:// open; javascript:, data:, file:,
## other schemes (a custom app's, mailto:), file paths, and addresses with spaces or control characters do not. On
## the web OS.shell_open is window.open, so a javascript: address from an office or a feed would run in the app's
## page. That on the web a link opens with "noopener,noreferrer" (the opened site cannot send the office's tab
## elsewhere), the address passed to window.open as a value. That the app never uses JavaScriptBridge.eval (the office's
## /play page has a Content-Security-Policy without 'unsafe-eval'). Also that every link the app opens goes through
## WebLink.open (no other OS.shell_open or window.open), and that an ask's thread link (Words.wait_url) keeps to web
## addresses.
## Nothing is opened: open() gets only addresses it refuses.
## A scene (Words uses the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_web_link.tscn

var checks := 0
var failed := 0


func _ready() -> void:
	get_tree().create_timer(60.0).timeout.connect(func() -> void:
		printerr("test_web_link: timed out")
		get_tree().quit(1))
	_run()


func _run() -> void:
	await get_tree().process_frame
	_web_addresses()
	_refused()
	_tab()
	_no_eval()
	_one_way_out()
	_thread_links()
	print("test_web_link: %d checks, %d failed" % [checks, failed])
	get_tree().quit(1 if failed else 0)


func _eq(got: Variant, want: Variant, what: String) -> void:
	checks += 1
	if typeof(got) != typeof(want) or got != want:
		failed += 1
		printerr("FAIL %s: got %s, want %s" % [what, var_to_str(got), var_to_str(want)])


func _web_addresses() -> void:
	for u in ["https://office.example.com/thread/1", "http://127.0.0.1:8080/", "HTTPS://Office.Example.com/a?b=c#d",
			"Http://localhost/x", "https://example.com/a%20b"]:
		_eq(WebLink.ok(u), true, "a web address opens: %s" % u)


func _refused() -> void:
	var bad := ["javascript:alert(1)", "JavaScript:alert(document.cookie)", " javascript:alert(1)",
		"\njavascript:alert(1)", "java\tscript:alert(1)", "data:text/html,<script>alert(1)</script>",
		"file:///etc/passwd", "FILE:///C:/Windows/System32/calc.exe", "file://server/share/run.exe",
		"/Applications/Calculator.app", "C:\\Windows\\System32\\calc.exe", "~/.ssh/id_rsa", "../secret",
		"agentoffice://connect?office=https://evil.example", "slack://open?team=T1", "vscode://file/etc/hosts",
		"ms-settings:", "mailto:someone@example.com", "ftp://example.com/file", "smb://server/share",
		"https:example.com", "http:/example.com", "https//example.com", "", " ", "https://",
		" https://example.com", "https://example.com/a b", "https://example.com/\njavascript:alert(1)",
		"https://example.com/\u0001x", "https://example.com/\rx", "https://example.com/\u007f"]
	for u: String in bad:
		var shown := u.c_escape()
		if u == "https://":
			# no host: a browser opens nothing; still a web address, so it may "open"
			_eq(WebLink.ok(u), true, "https:// alone is a web address (it opens nothing)")
			continue
		_eq(WebLink.ok(u), false, "refused: \"%s\"" % shown)
		_eq(WebLink.open(u), false, "open() opens nothing: \"%s\"" % shown)


# the web's call: a new tab without window.opener, the address passed as a value (no code is built from it)
func _tab() -> void:
	_eq(WebLink.TAB, "_blank", "a link opens in a new tab")
	_eq(WebLink.TAB_FEATURES, "noopener,noreferrer", "noopener and noreferrer")
	var src := FileAccess.get_file_as_string("res://app/net/web_link.gd")
	_eq(src.contains("JavaScriptBridge.get_interface(\"window\").open(url, TAB, TAB_FEATURES)"), true,
		"open() calls the page's window.open with the address as a value")


# the office's /play page allows no eval (server/src/play.ts): the app talks to the page through its objects only
func _no_eval() -> void:
	var with_eval: Array[String] = []
	for f in _gd_files("res://app"):
		if FileAccess.get_file_as_string(f).contains("JavaScriptBridge.eval("):
			with_eval.append(f)
	_eq(with_eval, [] as Array[String], "no JavaScriptBridge.eval in the app")


# every link the app opens is WebLink's: no other OS.shell_open, and no window.open
func _one_way_out() -> void:
	var files := _gd_files("res://app")
	_eq(files.size() > 50, true, "the app's scripts are found (%d)" % files.size())
	var outside: Array[String] = []
	for f in files:
		if f == "res://app/net/web_link.gd":
			continue
		var text := FileAccess.get_file_as_string(f)
		if text.contains("shell_open(") or text.contains("window.open"):
			outside.append(f)
	_eq(outside, [] as Array[String], "no OS.shell_open or window.open outside WebLink.open")


func _thread_links() -> void:
	var w := func(reply_url: String, subject_url: String) -> Dictionary:
		return {"reply": {"thread_url": reply_url}, "subject": {"url": subject_url}}
	_eq(Words.wait_url(w.call("https://chat.example.com/t/1", "")), "https://chat.example.com/t/1", "the reply's thread")
	_eq(Words.wait_url(w.call("javascript:alert(1)", "https://tracker.example.com/1")),
		"https://tracker.example.com/1", "a javascript: thread is passed over for the subject's page")
	_eq(Words.wait_url(w.call("javascript:alert(1)", "file:///etc/passwd")), "", "no web address: no thread link")
	_eq(Words.wait_url(w.call("slack://open", "vscode://file/x")), "", "custom schemes: no thread link")


func _gd_files(dir: String) -> Array[String]:
	var out: Array[String] = []
	var d := DirAccess.open(dir)
	if d == null:
		return out
	for f in d.get_files():
		if f.ends_with(".gd"):
			out.append(dir.path_join(f))
	for sub in d.get_directories():
		out.append_array(_gd_files(dir.path_join(sub)))
	return out
