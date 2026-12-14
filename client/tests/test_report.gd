extends Node
## "Report a problem": nothing private is in what the person copies, and what helps is.
## The log (ReportLog): lines of each private kind (a token, a sign-in code, an invite, an email address, a name, a
## person's text, an address with its path and query, a folder with the person's name, a file of a private pack) stay
## out or lose that part: alone, in the app's own sentences, in every slot of every form the log knows, and in every log
## call of the app's code. The app's real lines, the engine's errors and the app's steps come in as they should; at most
## 40 lines and 4,000 letters, a repeated line once with its count, from any thread. The sentences in the log's table
## stand in the app's code, word for word.
## The facts (ProblemReport): each one is there, of the world's address only the host, and no person. The sheet
## (ReportPanel): from the menu and from the connect screen (whatever that shows), the copy is the person's words and
## what they read there, the words stay until they are copied, Esc closes the sheet alone.
## A scene (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_report.tscn

const PackExport := preload("res://addons/office_tools/pack_export.gd")
const MainScript := preload("res://app/main.gd")

## What must never come out, whatever the kind: every secret below has one of these words in it.
const MARKS := ["zohar", "quill", "zqrt", "493817"]

var checks := 0
var failed := 0
var secrets := {}
var _copied := ""


func _ready() -> void:
	get_tree().create_timer(120.0).timeout.connect(func() -> void:
		printerr("test_report: timed out")
		_end(1))
	var part := func(d: Dictionary) -> String: return Marshalls.utf8_to_base64(JSON.stringify(d)).trim_suffix("=").trim_suffix("=")
	secrets = {
		"a token": "%s.%s.zohar-quill-signature" % [part.call({"alg": "none"}), part.call({"sub": "zohar"})],
		"a short token": "gho_" + "zoharquill".repeat(4).left(36),
		"a sign-in code": "ZQRT-KLWX",
		"a code of digits": "493817",
		"an invite link": "https://club.example.com/invite/zoharquill7Q?to=zohar",
		"an app link": "agentoffice://join?office=https%3A%2F%2Fclub.example.com&invite=zoharquill7Q",
		"an email address": "zohar.quill@example.com",
		"a name": "Zohar Quill",
		"a person's id": "github:zohar-quill",
		"a person's text": "Can zohar play on Tuesday, or is quill free?",
		"an address with a path and a query": "https://club.example.com/t/zohar?key=quill#zohar",
		"a host with a name": "zohar-quill.example.com",
		"a home folder": "/home/zohar/.local/share/Agent Office/offices.cfg",
		"a Windows folder": "C:\\Users\\Zohar Quill\\AppData\\Roaming\\Agent Office\\offices.cfg",
		"a private pack's file": "res://packs/private/quill/cast/zohar.glb",
	}
	_run()


func _run() -> void:
	await get_tree().process_frame
	_lines_of_each_kind()
	_every_form()
	_every_log_call()
	_the_apps_words()
	_real_lines()
	_errors()
	await _with_the_app()
	_kept()
	await _threads()
	_through_the_engine()
	_facts()
	await _in_an_office()
	await _on_the_connect_screen()
	print("test_report: %d checks, %d failed" % [checks, failed])
	_end(1 if failed else 0)


## The one way out. A function of this script that is left in a static variable of another one crashes Godot as it ends.
func _end(code: int) -> void:
	ReportLog.stop()
	ConnectScreen.peek_override = Callable()
	AppQuit.quit(get_tree(), code)


func check(ok: bool, what: String) -> void:
	checks += 1
	if not ok:
		failed += 1
		printerr("FAIL %s" % what)


## The private word in `text`, or "".
func _mark(text: String) -> String:
	for m: String in MARKS:
		if text.to_lower().contains(m):
			return m
	return ""


# --- the rule --------------------------------------------------------------------------------------------------------

func _lines_of_each_kind() -> void:
	for kind: String in secrets:
		var s := String(secrets[kind])
		for line: String in ["%s", "signed in as %s", "Authorization: Bearer %s", "token=%s", "GET %s 200", "[feed] %s joined", "office: hello %s",
				"packs: %s", "[invite] %s", "[bench] %s", "step %s", "step live (%s)", "step error: %s", "ERROR: %s", "SCRIPT ERROR: %s",
				"ERROR: %s (at core/io/file_access.cpp:120)", "WARNING: office: %s (at res://app/office/office.gd:10)"]:
			var got := ReportLog.rule(line % s)
			check(_mark(got).is_empty(), "%s in \"%s\" stays out (got %s)" % [kind, line, got])
	for line: String in ["", "   ", "any line that no form knows", "office: something new happened", "step unknown_step",
			"{\"access_token\": \"x\"}", "Sign in with the code", "[bench] office ready after 12 ms\noffice: hello"]:
		check(ReportLog.rule(line) == "", "a line in doubt stays out: %s (got %s)" % [line.c_escape(), ReportLog.rule(line)])


## Every form of the table: each slot in turn with each secret, the other slots with an ordinary value.
func _every_form() -> void:
	var slot := RegEx.create_from_string("\\{(.)\\}")
	var usual := {"n": "12", "x": "-0x6c00", "w": "offline", "e": "Timeout", "k": "seal the sign-in", "r": "res://app/main.tscn",
		"c": "java.security.KeyStoreException", "-": "Monday", "+": "expired"}
	var forms := ReportLog.FORMS.split("\n", false)
	var unknown := PackedStringArray()
	var leaks := PackedStringArray()
	for form in forms:
		if ReportLog.rule(form.format(usual)).is_empty():
			unknown.append(form)
		var slots := slot.search_all(form)
		for i in slots.size():
			for kind: String in secrets:
				if slots[i].get_string(1) == "n" and String(secrets[kind]).is_valid_int():
					continue   # the app writes a number there, never a code
				var line := form.substr(0, slots[i].get_start()) + String(secrets[kind]) + form.substr(slots[i].get_end())
				for wrap: String in ["%s", "ERROR: %s", "ERROR: %s (at core/object/object.cpp:12)", "step error (offline): %s"]:
					_judge(leaks, wrap % line.format(usual))
	check(forms.size() > 100 and unknown.is_empty(), "%d forms, and each takes its own line (not: %s)" % [forms.size(), "; ".join(unknown)])
	check(leaks.is_empty(), "no slot of a form lets a private value out (%s)" % "; ".join(leaks.slice(0, 5)))


func _judge(leaks: PackedStringArray, line: String) -> void:
	var got := ReportLog.rule(line)
	if not _mark(got).is_empty():
		leaks.append("%s -> %s" % [line, got])


## Every print, push_warning and push_error in the app's code, with each secret in all its places.
func _every_log_call() -> void:
	var call_ := RegEx.create_from_string("(?:push_error|push_warning|printerr|print)\\(\"((?:[^\"\\\\]|\\\\.)*)\"")
	var place := RegEx.create_from_string("%[-+0-9.]*[a-z]")
	var leaks := PackedStringArray()
	var calls := 0
	var known := 0
	for path in _scripts("res://app"):
		for m in call_.search_all(FileAccess.get_file_as_string(path)):
			calls += 1
			var text := m.get_string(1).c_unescape()
			for kind: String in secrets:
				if String(secrets[kind]).is_valid_int():
					continue   # a number where the app writes a number is no code
				var line := place.sub(text, String(secrets[kind]).replace("\\", "\\\\"), true)
				_judge(leaks, line)
				_judge(leaks, "ERROR: " + line)
			known += 1 if not ReportLog.rule(place.sub(text, "12", true)).is_empty() else 0
	check(calls > 70 and leaks.is_empty(), "%d log calls: none lets a private value out (%s)" % [calls, "; ".join(leaks.slice(0, 5))])
	check(known >= 35, "the log knows the app's lines (%d of %d in their simplest form)" % [known, calls])


## The table has the app's own sentences word for word. When one of them changes in the code, its line leaves the report
## and nobody sees it, so this fails: each form is one whole text of the code, its values where the form has slots. And the
## codes of the connection's problems: each one is in WORDS, or its line stays out.
func _the_apps_words() -> void:
	var joined := RegEx.create_from_string("\"\\s*\\\\?\\s*\\+\\s*\\\\?\\s*\"")   # "..." + "..." is one text
	var text := RegEx.create_from_string("\"((?:[^\"\\\\\\n]|\\\\.)*)\"")
	var value := RegEx.create_from_string("%[-+0-9.]*[a-z]")
	var code := RegEx.create_from_string("(?:_problem\\(out, |_failed\\(.*, |\"problem\": |problem [!=]= )\"([a-z_]+)\"")
	var texts := PackedStringArray()
	var codes := PackedStringArray()
	for path in _scripts("res://app"):
		if path.ends_with("/report_log.gd"):
			continue
		var script := joined.sub(FileAccess.get_file_as_string(path), "", true)
		for m in text.search_all(script):
			texts.append(value.sub(m.get_string(1), "…", true))
		for m in code.search_all(script):
			codes.append(m.get_string(1))
	var all := "\n".join(texts)
	# the keychain puts these together from two texts, and the last one is the engine's own
	var apart := ["keychain: cannot {k}: {c}", "keychain: cannot {k}", "keychain: cannot keep the sign-in ({n})", "mbedtls error: returned {x}"]
	var slot := RegEx.create_from_string("\\{(.)\\}")
	var gone := PackedStringArray()
	for form in ReportLog.FORMS.split("\n", false):
		var pattern := ""
		var from := 0
		for m in slot.search_all(form):
			pattern += ReportLog._plain(form.substr(from, m.get_start() - from)) + ({"-": ".*?", "+": ".*"}.get(m.get_string(1), "…") as String)
			from = m.get_end()
		pattern += ReportLog._plain(form.substr(from))
		if not form in apart and RegEx.create_from_string("(?m)^%s$" % pattern).search(all) == null:
			gone.append(form)
	check(texts.size() > 5000 and gone.is_empty(), "the table's sentences stand in the code, word for word (changed there: %s)" % "; ".join(gone))
	gone.clear()
	for work: String in ReportLog.KEY_WORK + ["keychain: cannot ……", "keychain: cannot keep the sign-in (…) …"]:
		if not work in texts:
			gone.append(work)
	check(gone.is_empty(), "and the keychain's two halves (changed there: %s)" % "; ".join(gone))
	gone.clear()
	for c in codes:
		if not c in ReportLog.WORDS and not c in gone:
			gone.append(c)
	check(codes.size() > 20 and gone.is_empty(), "the log knows every code of a problem (not: %s)" % ", ".join(gone))


func _scripts(dir: String) -> PackedStringArray:
	var out := PackedStringArray()
	for f in DirAccess.get_files_at(dir):
		if f.ends_with(".gd"):
			out.append(dir.path_join(f))
	for d in DirAccess.get_directories_at(dir):
		out.append_array(_scripts(dir.path_join(d)))
	return out


## What the app really logs, and what the log makes of it.
func _real_lines() -> void:
	var want := {
		"[bench] 4 people in after 2627 ms (engine)": "[bench] 4 people in after 2627 ms …",
		"[quality] medium (auto)": "[quality] medium (auto)",
		"[quality] high (start): the 3D view at 0.75 of the window's pixels, MSAA 4x": "=",
		"[instance] no app answered: this copy runs": "=",
		"[invite] asks: connect to club.example.com (clipboard)": "[invite] asks: connect to … (clipboard)",
		"[invite] asks: open a page at hub.example.com in the browser (typed)": "[invite] asks: open a page at … in the browser (typed)",
		"[invite] office: Zohar's club, sign-in: github at github.com": "[invite] office: …, sign-in: github at …",
		"[invite] office: offline (Agent Office cannot reach club.example.com. Check it, then try again.)": "[invite] office: offline (Agent Office cannot reach …)",
		"[connect] cannot open club.example.com (down): Cannot load club.example.com: club.example.com answered 502. Try again in a minute.":
			"[connect] cannot open … (down): Cannot load …: … answered 502. Try again in a minute.",
		"office: could not renew the sign-in: expired": "=",
		"office: could not renew the sign-in: github.com did not answer in time.": "office: could not renew the sign-in: … did not answer in time.",
		"office: the server said rate_limited: Wait, Zohar": "office: the server said rate_limited: …",
		"office: the server said zohar: quill": "office: the server said …",
		"office: res://packs/default/office/floor1.tscn came with 3 empty meshes; loading it again": "=",
		"packs: hats is not used: the download failed (HTTPRequest result 13)": "packs: … is not used: the download failed (HTTPRequest result 13)",
		"packs: hats is not used: something else about zohar": "packs: … is not used: …",
		"keychain: cannot seal the sign-in: android.security.keystore.KeyPermanentlyInvalidatedException": "=",
		"keychain: cannot keep the sign-in (iOS Keychain status -34018)": "=",
		"mbedtls error: returned -0x6c00": "=",
		"step signed_in (browser)": "=",
		"step sign_in_failed (code): The code ran out before the sign-in was done. Try again.": "=",
		"step socket_down: The live connection closed (1006).": "=",
		"step error (not_member): You are not a member of club.example.com yet.": "step error (not_member): …",
		"step error (gone): This world is gone.": "=",
		"step error (zohar)": "step error (…)",
	}
	for line: String in want:
		var w := String(want[line]) if want[line] != "=" else line
		check(ReportLog.rule(line) == w, "%s: kept as %s (got %s)" % [line, w, ReportLog.rule(line)])
	var long := "[invite] asks: connect to %s (link)" % "x".repeat(ReportLog.RAW)
	check(ReportLog.rule(long) == "[invite] asks: …", "a line's end past %d letters does not count (got %s)" % [ReportLog.RAW, ReportLog.rule(long)])


## An error of the engine: only its place in the source. One of the app: its line as any other.
func _errors() -> void:
	var want := {
		"ERROR: Condition \"!is_inside_tree()\" is true. Returning: Transform3D() (at scene/3d/node_3d.cpp:346)": "ERROR: … (at scene/3d/node_3d.cpp:346)",
		"SCRIPT ERROR: Invalid access to property or key 'zohar' on a base object of type 'Dictionary'. (at res://app/hud/hud.gd:512)":
			"SCRIPT ERROR: … (at res://app/hud/hud.gd:512)",
		"WARNING: feed: cannot read /home/zohar/feed.json (at res://app/feed/feed_store.gd:28)": "WARNING: feed: cannot read … (at res://app/feed/feed_store.gd:28)",
		"ERROR: Zohar wrote quill (at core/io/json.cpp:5, res://app/main.gd:7)": "ERROR: … (at core/io/json.cpp:5, res://app/main.gd:7)",
		"ERROR: Zohar wrote quill (at /home/zohar/godot/core/io/json.cpp:5)": "",
		"ERROR: Zohar wrote quill (at res://packs/private/quill/zohar.gd:5)": "",
		"ERROR: Zohar wrote quill": "",
	}
	for line: String in want:
		var w := String(want[line]) if want[line] != "=" else line
		check(ReportLog.rule(line) == w, "%s: kept as %s (got %s)" % [line, w, ReportLog.rule(line)])
	# as the engine gives them: the check's sentence (the rationale) has values in it
	var log := ReportLog.new()
	var none: Array[ScriptBacktrace] = []
	log._log_error("get_node", "scene/main/node.cpp", 1900, "Method/function failed.", "Node not found: \"Zohar Quill\"", false, 0, none)
	log._log_error("push_warning", "core/variant/variant_utility.cpp", 1034, "office: zohar is new\nquill", "", false, 1, none)
	log._log_error("push_error", "core/variant/variant_utility.cpp", 1017, "feed: cannot read /home/zohar/feed.json", "", false, 0, none)
	var got := _texts(log)
	check(got == PackedStringArray(["ERROR: … (at scene/main/node.cpp:1900)", "ERROR: feed: cannot read …"]),
		"as the engine gives them: the place of its own, the app's line (got %s)" % [got])


func _texts(log: ReportLog) -> PackedStringArray:
	var out := PackedStringArray()
	for l in log.lines():
		out.append(l.substr(l.find("  ") + 2))
	return out


# --- what the log keeps -----------------------------------------------------------------------------------------------

## The app itself starts the log, and it ends with the app.
func _with_the_app() -> void:
	check(ReportLog.current == null, "no log before the app starts one")
	Bench.milestone("live", {"person": "github:zohar-quill"})   # nothing happens
	var app: Node = MainScript.new()
	app.autostart = false
	add_child(app)
	check(ReportLog.current != null, "the app keeps its log from its start")
	app.queue_free()
	await _frames(2)
	check(ReportLog.current == null, "and the log ends with it")


func _kept() -> void:
	ReportLog.start()
	var log := ReportLog.current
	Bench.milestone("discovered", {"office": "Zohar's club", "auth": "github"})
	Bench.milestone("signed_in", {"how": "browser"})
	Bench.milestone("feed", {"people": 14, "cursor": "quill"})
	Bench.milestone("live", {"person": "github:zohar-quill"})
	Bench.milestone("update", {"replace": ["scores"]})   # comes all the time, and says nothing
	Bench.milestone("error", {"why": "zohar-quill.example.com is not a known address.", "problem": "offline"})
	Bench.milestone("kept", {"ok": true})
	var want := PackedStringArray(["step discovered", "step signed_in (browser)", "step feed (14)", "step live",
		"step error (offline): … is not a known address.", "step kept (true)"])
	check(_texts(log) == want, "the app's steps, with no person and no office (got %s)" % [_texts(log)])
	check(log.last_error().begins_with("error (offline): … is not a known address. at 0:"), "the last problem (got %s)" % log.last_error())
	for i in 100:
		log._log_message("[board] open: %d threads\n" % i, false)
	check(log.lines().size() == ReportLog.LINES and _texts(log)[-1] == "[board] open: 99 threads" and _texts(log)[0] == "[board] open: 60 threads",
		"the last 40 lines, the newest at the end (got %d)" % log.lines().size())
	for i in 1000:
		log._log_message("[board] open: 70 threads", false)
	check(log.lines().size() == ReportLog.LINES and _texts(log)[-1] == "[board] open: 70 threads (1001 times)", "a line again and again: once, with its count (got %s)"
		% _texts(log)[-1])
	var long := "SCRIPT ERROR: Invalid call. (at res://app/" + "a".repeat(150) + ".gd:%d)"
	for i in 40:
		log._log_message(long % i, false)
	var letters := "\n".join(log.lines()).length()
	check(letters <= ReportLog.LETTERS and letters > ReportLog.LETTERS - 250, "at most 4,000 letters (got %d)" % letters)
	check(_texts(log)[-1].ends_with(":39)"), "the newest stay (got %s)" % _texts(log)[-1])
	for i in 3000:
		log._log_message("a new line each time, %d" % i, false)
	check(log._judged.size() <= ReportLog.KNOWN, "it remembers a bounded number of lines (%d)" % log._judged.size())
	check(ReportLog.clock(7400) == "0:07" and ReportLog.clock(751000) == "12:31" and ReportLog.clock(3725000) == "1:02:05", "the clock's words")


func _threads() -> void:
	var log := ReportLog.new()
	var threads: Array[Thread] = []
	for t in 4:
		var thread := Thread.new()
		thread.start(func() -> void:
			for i in 250:
				log._log_message("[board] open: 7 threads", false))
		threads.append(thread)
	for thread in threads:
		while thread.is_alive():
			await get_tree().process_frame
		thread.wait_to_finish()
	check(_texts(log) == PackedStringArray(["[board] open: 7 threads (1000 times)"]), "from four threads at once: each line counts (got %s)" % [_texts(log)])


## The engine itself hands the log what the app prints and warns about.
func _through_the_engine() -> void:
	var log := ReportLog.current
	print("[link] not opened: only web addresses open")
	print("hello from zohar")
	push_warning("office: floor zohar is not in this build; the office shows the others")
	var got := _texts(log)
	check("[link] not opened: only web addresses open" in got, "a print comes in")
	check(not Array(got).filter(func(l: String) -> bool:
		return l == "WARNING: office: floor … is not in this build; the office shows the others").is_empty(), "a warning too (got %s)" % got[-1])
	check(_mark("\n".join(got)).is_empty(), "and nothing private with them")
	ReportLog.stop()
	print("[link] not opened: only web addresses open")
	check(ReportLog.current == null and _texts(log) == got, "after the end it takes no more")
	ReportLog.start()


# --- the facts --------------------------------------------------------------------------------------------------------

func _facts() -> void:
	ReportLog.step("socket_down", {"why": "The live connection closed (1006)."})
	var base := Link.base
	Link.base = "https://club.example.com:8443/zohar/quill"
	Link.state = "polling"
	check(Feed.load_file("res://demo/feed.json") == OK, "the demo's feed loads")
	var all := ProblemReport.facts()
	for label: String in ["App: Agent Office %s, build editor" % AboutPanel.app_version(), "Device: ", "Drawing: ", "Screen: ", "Language: ",
			"World: club.example.com:8443 (office)", "Connection: updates every 15 s, last change 0:0", "Last problem: socket_down: The live connection closed (1006). at ",
			"Time: ", "Open for: 0:", "The app's log (each line with the time since the app's start):", "  step socket_down: The live connection closed (1006)."]:
		check(all.contains(label), "the facts have \"%s\" (got\n%s)" % [label, all])
	check(all.contains(OS.get_name()) and all.contains("graphics " + Quality.describe()), "the system and the graphics level")
	check(_mark(all).is_empty() and not all.contains("https://"), "of the address only the host")
	for p: Dictionary in Feed.snapshot.get("people", []):
		check(not all.contains(String(p["id"])) and not all.contains(String(p.get("name", "?"))), "no person of the office: %s" % p["id"])
	check(not all.contains(OS.get_unique_id()) if not OS.get_unique_id().is_empty() else true, "no number of this device")
	Link.state = "idle"
	check(ProblemReport.world() == "the demo (office)" and ProblemReport.connection() == "none", "the demo office names no address")
	Feed.clear()
	check(ProblemReport.world() == "club.example.com:8443", "on the connect screen: the world tried last")
	Link.base = ""
	check(ProblemReport.world() == "none", "nothing tried yet")
	Link.base = base
	check(ProblemReport.time(1893456000, 330) == "2030-01-01 05:30:00 +05:30 (00:00:00 UTC)", "the time with its offset (got %s)" % ProblemReport.time(1893456000, 330))
	check(ProblemReport.time(1893456000, -210) == "2029-12-31 20:30:00 -03:30 (00:00:00 UTC)", "west of Greenwich (got %s)" % ProblemReport.time(1893456000, -210))
	var file := "user://test_build_commit.txt"
	var f := FileAccess.open(file, FileAccess.WRITE)
	f.store_string("0123456789ab\n")
	f.close()
	check(ProblemReport.build(file) == "0123456789ab", "the build is the export's commit")
	DirAccess.remove_absolute(file)
	check(ProblemReport.build(file) == PipelineWarmer._build_stamp(), "without one, the export's own id")
	check(PackExport.COMMIT == ProblemReport.COMMIT, "the export writes the file that the report reads")
	var commit := PackExport.commit()
	check(commit.is_empty() or commit.length() >= 12 and commit.is_valid_hex_number(), "the commit's first letters (got %s)" % commit)
	check(ProblemReport._clean("a\u202eb\n%s" % "c".repeat(200)) == "a b " + "c".repeat(76), "what the system says: one line, not too long")
	check(ProblemReport.text("  It froze.\n", "App: x") == "It froze.\n\nApp: x" and ProblemReport.text(" \n", "App: x") == "App: x", "the words come first")
	check(ProblemReport.text("y".repeat(5000), "App: x").length() == ProblemReport.SAID + 8, "not more than 1,000 letters of them")
	var agents := {
		"Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36": "Chrome 143",
		"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0": "Edge 143",
		"Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36": "Samsung Internet 29",
		"Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:145.0) Gecko/20100101 Firefox/145.0": "Firefox 145",
		"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15": "Safari 26",
		"Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.7499.38 Mobile/15E148 Safari/604.1": "Chrome 143",
		"zohar quill": "a browser"}
	for agent: String in agents:
		check(ProblemReport.browser(agent) == agents[agent], "%s (got %s)" % [agents[agent], ProblemReport.browser(agent)])


# --- the sheet --------------------------------------------------------------------------------------------------------

func _in_an_office() -> void:
	check(Feed.load_file("res://demo/feed.json") == OK, "the demo's feed loads")
	var hud := Hud.new()
	add_child(hud)
	await _frames(3)
	hud.open_panel("menu")
	await _frames(3)
	var row := _text_of(hud._panel, "Report a problem")
	check(row != null, "the menu has the line")
	var press := InputEventMouseButton.new()
	press.button_index = MOUSE_BUTTON_LEFT
	press.pressed = true
	var box: Node = row
	while not box is PanelContainer:
		box = box.get_parent()
	(box as PanelContainer).gui_input.emit(press)
	await _frames(3)
	var sheet := hud._panel as ReportPanel
	check(sheet != null and not sheet.is_closing(), "a press opens the sheet")
	sheet.copier = _take_copy
	for words: String in ["Report a problem", "Send this to the person who invited you. Nothing is sent by itself.", "WHAT HAPPENED?"]:
		check(_text_of(sheet, words) != null, "the sheet says \"%s\"" % words)
	var facts := sheet.find_child("Facts", true, false) as Label
	var copy := sheet.find_child("Copy", true, false) as Button
	var told := sheet.find_child("Told", true, false) as Label
	var said := sheet.find_child("Said", true, false) as TextEdit
	check(facts.text.contains("App: Agent Office") and facts.is_visible_in_tree(), "the facts stand there to read")
	check(not told.visible, "nothing is copied yet")
	ReportLog.step("refreshed", {"how": "kept"})
	check(ProblemReport.facts() != facts.text, "the facts change while the sheet is open")
	copy.pressed.emit()
	check(_copied == facts.text, "Copy without words: the facts as they stand there")
	check(told.is_visible_in_tree() and told.text == "Copied. Paste it into your chat, with a screenshot if you can.", "and it says what to do (got %s)" % told.text)
	said.text = "The ball went through the wall."
	said.text_changed.emit()
	check(not told.visible, "more words: they are not copied yet")
	sheet._answer(false)   # a browser that refuses the copy (copy() asks it)
	check(told.is_visible_in_tree() and told.text == ReportPanel.NO_COPY and hud.drafts().get("report", "") == said.text,
		"a browser that refuses: the sheet says so, and the words still wait (got %s)" % told.text)
	hud.close_panel()
	await get_tree().create_timer(0.3).timeout
	hud.open_panel("report")
	await _frames(3)
	(hud._panel as ReportPanel).copier = _take_copy
	said = hud._panel.find_child("Said", true, false) as TextEdit
	check(said.text == "The ball went through the wall.", "closed by mistake: the words are still there")
	(hud._panel.find_child("Copy", true, false) as Button).pressed.emit()
	check(_copied.begins_with("The ball went through the wall.\n\nApp: Agent Office "), "the words, then the facts (got %s)" % _copied.left(80))
	check(hud.drafts().get("report", "") == "", "copied: the next report starts empty")
	var long := hud._panel.find_child("Long", true, false) as Label
	check(not long.visible, "a short text goes whole")
	said.text = "y".repeat(ProblemReport.SAID) + "\n"
	said.text_changed.emit()
	check(not long.visible, "%d letters go whole" % ProblemReport.SAID)
	said.text = "y".repeat(ProblemReport.SAID + 1)
	said.text_changed.emit()
	check(long.is_visible_in_tree() and long.text == "Copy takes the first 1,000 letters.", "one more: the sheet says that the end stays out (%s)" % long.text)
	hud.queue_free()
	Feed.clear()
	await _frames(2)


func _on_the_connect_screen() -> void:
	_copied = ""
	var screen := ConnectScreen.new()
	screen.clipboard_offers = false
	ConnectScreen.peek_override = func(_office: String) -> Dictionary:
		return {"ok": false, "problem": "offline", "message": "Cannot reach it.", "name": "", "sign_in": "", "sign_in_at": ""}
	add_child(screen)
	await _frames(3)
	var link := screen.find_child("Report", true, false) as Button
	check(link != null and link.is_visible_in_tree() and link.text == "Report a problem", "the connect screen has the line")
	screen.offer_invite({"office": "https://club.example.com", "error": ""}, "link")
	await _frames(3)
	check(screen._invite.visible and link.is_visible_in_tree(), "also while an invite link asks")
	link.pressed.emit()
	await _frames(3)
	var sheet := screen.get_child(-1) as ReportPanel
	check(sheet != null and _text_of(sheet, "Nothing is sent by itself.") != null, "a press opens the sheet")
	var said := sheet.find_child("Said", true, false) as TextEdit
	said.text = "It says that it cannot reach it."
	said.text_changed.emit()
	var esc := InputEventKey.new()
	esc.keycode = KEY_ESCAPE
	esc.pressed = true
	get_viewport().push_input(esc)
	check(sheet.is_closing() and screen._invite.visible, "Esc closes the sheet, and the question below stays")
	await get_tree().create_timer(0.3).timeout
	check(not is_instance_valid(sheet), "the sheet is gone")
	link.pressed.emit()
	await _frames(3)
	sheet = screen.get_child(-1) as ReportPanel
	sheet.copier = _take_copy
	check((sheet.find_child("Said", true, false) as TextEdit).text == "It says that it cannot reach it.", "closed by mistake: the words are still there")
	(sheet.find_child("Copy", true, false) as Button).pressed.emit()
	check(_copied.begins_with("It says that it cannot reach it.\n\nApp: Agent Office "), "and Copy copies (got %s)" % _copied.left(60))
	sheet.close()
	await get_tree().create_timer(0.3).timeout
	link.pressed.emit()
	await _frames(3)
	sheet = screen.get_child(-1) as ReportPanel
	check((sheet.find_child("Said", true, false) as TextEdit).text.is_empty(), "copied: the next report starts empty")
	sheet.close()
	await get_tree().create_timer(0.3).timeout
	get_viewport().push_input(esc)
	check(not screen._invite.visible, "the next Esc answers the question")
	screen._set_busy(true)
	await _frames(2)
	check(link.is_visible_in_tree(), "while it connects")
	screen._set_busy(false)
	screen.play_mode("https://club.example.com")
	screen.play_stopped("The office closed the connection.", false)
	await _frames(2)
	check(link.is_visible_in_tree(), "and in the office's own page, when it stopped")
	ConnectScreen.peek_override = Callable()
	screen.queue_free()
	await _frames(2)


func _take_copy(text: String) -> void:
	_copied = text


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


## The label under `node` whose text has `words`.
func _text_of(node: Node, words: String) -> Label:
	for l: Label in node.find_children("*", "Label", true, false):
		if l.text.contains(words):
			return l
	return null
