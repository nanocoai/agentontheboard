extends Node
## Checks the web build's parts that run without a browser (decision 88): the options a page's address may give
## (WebPage.parse_query: a short safe list, never the test, benchmark or sign-in options), that nothing reaches the
## page outside a browser, that the warm-up is off where nothing is built ahead, the page's shell (what the app and
## the web smoke test rely on), and the "Web" export preset: no threads, the shell, and an exclude filter that leaves
## in everything the demo office loads (the ground floor's files, and every res:// path the app's code names) and
## leaves out the school (SCHOOL_GATE). And the office floors' reflection boxes: from 5 mm above each floor
## (_floor_boxes). And a proof's photo from the browser's own chooser (WebPage.photo), with a stand-in for the page; the
## page's side runs in headless Chrome (server/test/photo-page.test.ts). And a phone's keyboard's height, which the page
## tells (WebPage.keyboard_px, Layout.keyboard_px); the page's side runs in tests/web_shell.test.mjs.
## A scene (the warm-up uses the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_web.tscn
## The page's script runs in tests/web_shell.test.mjs (Node, a stand-in page) and the page itself in
## tests/web_smoke.mjs (headless Chrome).

## Named by the app's code but left out of the web build on purpose: the shader baker's list (decision 82), which
## only the tools and tests load (the web build bakes no shaders); the school demo and the garden floor (SCHOOL_GATE).
const LEFT_OUT := ["res://app/office/shader_catalogue.tres", "res://demo/school.json",
	"res://packs/school/butterfly_garden/layout.json"]
## The kids' gate (docs/worlds.md, "The school"): until the owner's OK the public web build (every world's /play, the
## server image's) leaves out the school's two packs (its class and its classroom) and its demo, the last three
## patterns of the Web preset's exclude filter (web.mjs fails a build that holds any of their files, by path or by
## bytes). CI checks the school in a web build of its own, made with those three taken out, that it never uploads
## (client-builds.yml); ?world=school in the public build opens the office's demo (WorldTheme.demo_feed).
const SCHOOL_GATE := ["packs/classmates/*", "packs/school/*", "demo/school.json"]

var checks := 0
var failed := 0


func _ready() -> void:
	get_tree().create_timer(120.0).timeout.connect(func() -> void:
		printerr("test_web: timed out")
		get_tree().quit(1))
	_run()


func _run() -> void:
	await get_tree().process_frame
	_query()
	_outside_browser()
	await _photo()
	_shell()
	_preset()
	_floor_boxes()
	print("test_web: %d checks, %d failed" % [checks, failed])
	get_tree().quit(1 if failed else 0)


func _eq(got: Variant, want: Variant, what: String) -> void:
	checks += 1
	if typeof(got) != typeof(want) or got != want:
		failed += 1
		printerr("FAIL %s: got %s, want %s" % [what, var_to_str(got), var_to_str(want)])


func _ok(cond: bool, what: String) -> void:
	_eq(cond, true, what)


func _query() -> void:
	var q := WebPage.parse_query
	_eq(q.call(""), {}, "no query")
	_eq(q.call("?"), {}, "an empty query")
	_eq(q.call("?demo=1"), {"demo": "1"}, "the demo office")
	_eq(q.call("?worlds=1"), {"worlds": "1"}, "standalone gallery")
	for id: String in ["skyline", "marina", "summit", "garden"]:
		_eq(q.call("?world=" + id), {"world": id}, "standalone world " + id)
		_eq(q.call("?worlds=1&world=" + id, true), {}, "a hosted world never switches to " + id)
	_eq(q.call("?demo"), {"demo": "1"}, "a flag without a value")
	_eq(q.call("demo=1"), {"demo": "1"}, "a query without its ?")
	for off in ["0", "false", "no", "off", "OFF"]:
		_eq(q.call("?demo=%s&tv=%s" % [off, off]), {}, "flags that are %s" % off)
	_eq(q.call("?connect=1&demo=yes&tv=1"), {"connect": "1", "demo": "1", "tv": "1"}, "the three flags")
	_eq(q.call("?quality=low&evening=evening"), {"quality": "low", "evening": "evening"}, "two choices")
	_eq(q.call("?quality=ultra&evening=0.5"), {}, "choices not on the list")
	_eq(q.call("?quality=Low"), {}, "a choice in other letters")
	_eq(q.call("?server=https%3A%2F%2Foffice.example.org%2F"), {"server": "https://office.example.org/"}, "an encoded server")
	_eq(q.call("?server=https://office.example.org/&demo=1"), {"server": "https://office.example.org/", "demo": "1"},
		"a server as typed, and a flag")
	_eq(q.call("?server=https://a.example.org&server=https://b.example.org"), {"server": "https://a.example.org"},
		"the first of a name counts")
	_eq(q.call("?demo=1&demo=0"), {"demo": "1"}, "the first flag counts")
	_eq(q.call("?server="), {}, "an empty server")
	_eq(q.call("?server=a%20b"), {}, "a server with a space")
	_eq(q.call("?server=a+b"), {}, "a server with a + (a space)")
	_eq(q.call("?server=a%0Ab"), {}, "a server with a line break")
	_eq(q.call("?server=https://x.example.org/" + "a".repeat(WebPage.MAX_URL)), {}, "a server too long")
	_eq(q.call("?%64emo=1"), {"demo": "1"}, "an encoded name")
	_eq(q.call("?bench=1&shots=1&feed=/tmp/feed.json&as=alice&fx-off=glow&provoke-errors=3&phone=1&panel=menu"
		+ "&emoji=system&exposure=9&evening-anim=2&padel=1&scale=0.4"), {},
		"test, benchmark and sign-in options are never taken from an address")
	_eq(q.call("?Demo=1&DEMO=1"), {}, "names in other letters")
	_eq(q.call("?&&demo=1&&"), {"demo": "1"}, "empty parts")
	# the office in a browser (/play): its own office only, never the demo, the connect screen or another office
	_eq(q.call("?demo=1&connect=1&server=https://other.example.org&quality=low&tv=1&evening=day", true),
		{"quality": "low", "tv": "1", "evening": "day"}, "the office's /play page takes no demo, connect or server")
	# its sign-in keeps the page's options (server/src/play.ts keeps the same ones, in this order)
	var qo := WebPage.query_of
	_eq(qo.call({}), "", "no options, no query")
	_eq(qo.call({"evening": "day", "quality": "low", "tv": "1"}), "?tv=1&quality=low&evening=day", "the page's options")
	_eq(qo.call(q.call("?tv=1&view=broadcast&world=soccer", true)), "?tv=1&view=broadcast",
		"a sport world's view comes back after the sign-in (the world is the office's own)")
	_eq(qo.call({"demo": "1", "connect": "1", "server": "https://other.example.org"}), "", "never the demo, connect or server")
	_eq(qo.call(q.call("?quality=medium&tv=1&demo=1", true)), "?tv=1&quality=medium", "what the /play page took")
	var home := WebPage.play_origin
	_eq(home.call("https://office.example.com", "/play/0123abcd4567ef89/"), "https://office.example.com", "an office's /play page")
	_eq(home.call("http://127.0.0.1:8480", "/play/abc/"), "http://127.0.0.1:8480", "an office on this computer")
	_eq(home.call("https://office.example.com", "/"), "", "the site's own page is not an office's")
	_eq(home.call("https://office.example.com", "/player/"), "", "only /play/")
	_eq(home.call("https://office.example.com", "/play"), "", "/play itself is the sign-in, not the app")
	_eq(home.call("http://office.example.com", "/play/abc/"), "", "plain http only on this computer")
	_eq(home.call("null", "/play/abc/"), "", "no origin")


func _outside_browser() -> void:
	_eq(OS.has_feature("web"), false, "this test runs outside a browser")
	_eq(WebPage.args(), {}, "outside a browser no page gives options")
	_eq(WebPage.play_office(), "", "outside a browser no office serves the page")
	WebPage.shown("office")   # does nothing outside a browser
	_eq(WebPage.opening("Sunday FC", "Getting the club ready."), false, "outside a browser no loading screen says what comes")
	WebPage.reload()
	WebPage.go("/play/signin")
	_eq(WebPage.takes_photos(), false, "outside a browser there is no browser's chooser")
	_eq(WebPage.keyboard_px(), -1, "outside a browser no page tells a keyboard's height")
	_eq(Layout.keyboard_px.call(), 0, "and the app asks the system: headless, no keyboard")
	_eq(Layout.browser_keyboard, false, "outside a browser the engine's keyboard field of a phone's browser is off")
	WebPage.photo(false, func(_state: String, _bytes: PackedByteArray) -> void: _ok(false, "and nobody answers"))
	_ok(PipelineWarmer.off(), "no warm-up without a renderer (headless)")
	_eq(PipelineWarmer.start([]), -1, "the warm-up starts nothing where it is off")


## The page in a test's hands: what it was asked for, and the way its answers come back (a JavaScript callback's: one
## array of arguments).
class PageStandIn:
	extends RefCounted
	var showed: Array = []
	var asked: Array = []
	var said: Callable
	var keyboard_at := 0   ## how high the page says a phone's keyboard is now (the window's pixels)

	func shown(what: String) -> void:
		showed.append(what)

	func photo(camera: bool, bytes: int, side: int, pixels: int, to: Callable) -> void:
		asked.append([camera, bytes, side, pixels])
		said = to

	func keyboard() -> float:   # a JavaScript number
		return keyboard_at


func _photo() -> void:
	var page := PageStandIn.new()
	WebPage.use(page)
	WebPage.shown("people")
	_eq(page.showed, ["people"], "the page hears what the app shows")
	_eq(WebPage.takes_photos(), true, "in a browser its own chooser gives photos")
	_eq([WebPage.keyboard_px(), Layout.keyboard_px.call()], [0, 0], "in a browser without a keyboard up the page says 0")
	page.keyboard_at = 873
	_eq([WebPage.keyboard_px(), Layout.keyboard_px.call()], [873, 873], "and with one, its height: the app asks the page, not the engine")
	page.keyboard_at = 0
	WebPage.use(RefCounted.new())   # another test's page, which tells no keyboard
	_eq(WebPage.keyboard_px(), 0, "a page that tells no keyboard: none")
	WebPage.use(page)
	var heard: Array = []
	WebPage.photo(false, func(state: String, bytes: PackedByteArray) -> void: heard.append([state, bytes]))
	_eq(page.asked, [[false, 3 * 1024 * 1024, 2048, 2048 * 2048]], "the chooser opens at once, with what every world takes")
	page.said.call(["working"])
	page.said.call([PackedByteArray([1, 2, 3])])
	page.said.call(["unreadable"])
	page.said.call([])
	_eq(heard, [], "its answers come after the page's own call has ended")
	await get_tree().process_frame
	var none := PackedByteArray()
	_eq(heard, [["working", none], ["photo", PackedByteArray([1, 2, 3])], ["unreadable", none], ["unreadable", none]],
		"a photo was chosen, the photo, a file that is none, and nothing at all")
	WebPage.photo(true, func(_state: String, _bytes: PackedByteArray) -> void: heard.append("the second"))
	_eq(page.asked[1][0], true, "a phone's camera")
	page.said.call(["working"])
	await get_tree().process_frame
	_eq(heard.size(), 5, "who asked last hears it, and only they")
	_eq(heard[4], "the second", "the second one")
	var gone := Node.new()   # a panel that closed while its photo was made smaller
	WebPage.photo(false, gone.set_meta)
	gone.free()
	page.said.call([PackedByteArray([1])])
	await get_tree().process_frame
	WebPage.use(null)
	_eq(WebPage.takes_photos(), false, "the page is gone again")


func _shell() -> void:
	var html := FileAccess.get_file_as_string("res://web/shell.html")
	_ok(not html.is_empty(), "the page's shell is there")
	for want in ["$GODOT_URL", "$GODOT_CONFIG", "$GODOT_THREADS_ENABLED", "$GODOT_HEAD_INCLUDE", "$GODOT_PROJECT_NAME",
			"window.agentOffice", "data-agent-office", "id=\"notice\"", "WebGL 2", "new Engine(GODOT_CONFIG)",
			"typeof Engine === 'undefined'", "'unhandledrejection'", "STALL_MS", "document.hidden", "'visibilitychange'",
			"'stalled'", "recover()"]:
		_ok(html.contains(want), "the shell has %s" % want)
	_ok(html.contains("shown(what)") and html.contains("opening(world, line)"), "the shell hears what the app shows, and which world comes")
	for want in ["photo(camera, bytes, side, pixels, said)", "'image/jpeg,image/png'", "'capture'", "fitPhoto(file,"]:
		_ok(html.contains(want), "the shell gives a photo from the browser's chooser: %s" % want)
	for want in ["keyboard()", "GODOT_CONFIG.experimentalVK = true", "(hover: none) and (pointer: coarse)", "window.visualViewport"]:
		_ok(html.contains(want), "the shell turns on the engine's keyboard field on phones and says the keyboard's height: %s" % want)
	_ok(html.find("GODOT_CONFIG.experimentalVK = true") < html.find("new Engine(GODOT_CONFIG)"), "before the engine starts")
	# a start that never settles still ends "Loading…": the watchdog runs from before startGame()
	_ok(html.find("const watchdog") >= 0 and html.find("const watchdog") < html.find("engine.startGame("),
		"the shell's watchdog starts before the engine")
	_ok(not html.contains("http://") and not html.contains("https://"), "the shell loads nothing from elsewhere")


## The "Web" preset: the web build every world's /play serves ("Web school", the local copy's build with the school,
## is the same with the school's three patterns taken out: web_holds.test.mjs).
func _web_preset() -> Dictionary:
	var cf := ConfigFile.new()
	if cf.load("res://export_presets.cfg") != OK:
		return {}
	for s in cf.get_sections():
		if s.ends_with(".options") or cf.get_value(s, "platform", "") != "Web" or cf.get_value(s, "name", "") != "Web":
			continue
		var out := {"name": cf.get_value(s, "name", ""), "exclude": cf.get_value(s, "exclude_filter", ""),
			"include": cf.get_value(s, "include_filter", ""), "options": {}}
		for k in cf.get_section_keys(s + ".options"):
			out["options"][k] = cf.get_value(s + ".options", k)
		return out
	return {}


func _preset() -> void:
	var p := _web_preset()
	_eq(String(p.get("name", "")), "Web", "there is a web preset named Web")
	if p.is_empty():
		return
	var o: Dictionary = p["options"]
	_eq(o.get("variant/thread_support"), false, "the web build has no threads (any static host serves it)")
	_eq(o.get("html/custom_html_shell"), "res://web/shell.html", "the web build uses the app's page")
	_eq(o.get("html/experimental_virtual_keyboard"), false, "the engine's keyboard field is off in the preset: the page turns it on for phones")
	_eq(o.get("vram_texture_compression/for_desktop"), true, "the web build has the computers' textures")
	_eq(o.get("vram_texture_compression/for_mobile"), false, "and not the phones' too (they would double the download)")
	for licence in ["fonts/emoji/OFL.txt", "fonts/signs/OFL.txt"]:
		_ok(String(p["include"]).contains(licence), "the licence of a font goes with it (%s)" % licence)
	var excludes := PackedStringArray()
	for f in String(p["exclude"]).split(",", false):
		excludes.append(f.strip_edges())
	for font in ["fonts/emoji/NotoColorEmoji.ttf", "fonts/signs/AppSigns.ttf"]:
		_ok(not _excluded(font, excludes), "the web build keeps the app's own font (no system fonts): %s" % font)
	_ok(_excluded("packs/default/office/upper.tscn", excludes), "the web build leaves out the upper floor")
	_ok(_excluded("packs/default/skyline/upper.tscn", excludes), "web omits the Skyline upper floor too")
	_eq(Array(excludes.slice(excludes.size() - SCHOOL_GATE.size())), SCHOOL_GATE,
		"the filter ends with the school's gate (CI's school build takes those three out)")
	_ok(["packs/school/pack.json", "packs/school/classroom/classroom.tscn", "packs/school/classroom/layout.json",
		"packs/school/butterfly_garden/layout.json", "packs/school/menu/garden.png",
		"packs/classmates/pack.json", "packs/classmates/cast/student-bow/student-bow.glb", "demo/school.json"].all(
		func(f: String) -> bool: return _excluded(f, excludes)),
		"the public web build has no school: its two packs and its demo stay out")
	# everything the ground floor loads, and every res:// path the app names, stays in
	var needed := {}
	_deps("res://packs/default/office/ground.tscn", needed)
	for file: String in ["default/skyline/ground.tscn", "padel/marina/marina.tscn", "padel/marina/play.tscn", "soccer/summit/ground.tscn"]:
		_deps("res://packs/" + file, needed)
	_ok(needed.size() > 50, "the ground floor loads many files (%d)" % needed.size())
	for path: String in _app_paths("res://app"):
		needed[path] = true
	var left_out := PackedStringArray()
	for path: String in needed:
		if _excluded(path.trim_prefix("res://"), excludes):
			left_out.append(path)
	_eq(left_out, PackedStringArray(), "the web build keeps every file the demo office and the app's code load")


## The office floors' reflection boxes (tools/build_floors.gd) start 5 mm above their floor (the default pack's
## floors: 0 and 5.45 m) and end 5.2 m above it: a floor exactly on a box's bottom face takes the box's picture or the
## sky's by the rounding of each pixel on the web (the Compatibility renderer), a look that flips from load to load;
## 5 mm up it is the sky's every time, as in the native app.
func _floor_boxes() -> void:
	for f: Array in [["res://packs/default/office/ground.tscn", 0.0], ["res://packs/default/office/upper.tscn", 5.45]]:
		var root := (load(String(f[0])) as PackedScene).instantiate()
		var file := String(f[0]).get_file()
		var boxes := root.find_children("Reflections_*", "ReflectionProbe", false, false)
		_eq(boxes.size(), 2, "%s has its two reflection boxes" % file)
		for n: Node in boxes:
			var rp := n as ReflectionProbe
			var bottom := rp.position.y - rp.size.y * 0.5 - float(f[1])
			var top := rp.position.y + rp.size.y * 0.5 - float(f[1])
			_ok(absf(bottom - 0.005) < 1e-4 and absf(top - 5.2) < 1e-4,
				"%s %s: from 5 mm above the floor to 5.2 m (%.4f to %.4f)" % [file, rp.name, bottom, top])
		root.free()


static func _excluded(path: String, excludes: PackedStringArray) -> bool:
	for f in excludes:
		if path.matchn(f):
			return true
	return false


## The files a resource loads, all the way down (its own path included).
static func _deps(path: String, out: Dictionary) -> void:
	if out.has(path):
		return
	out[path] = true
	for d in ResourceLoader.get_dependencies(path):
		var p := d.get_slice("::", 2) if d.contains("::") else d
		if p.begins_with("uid://"):
			p = ResourceUID.uid_to_path(p)
		if p.begins_with("res://"):
			_deps(p, out)


## The res:// files the app's scripts name (loaded by path at run time), that exist.
static func _app_paths(dir: String) -> PackedStringArray:
	var out := PackedStringArray()
	var re := RegEx.create_from_string("\"(res://[^\"%*]+\\.[a-z0-9]+)\"")
	for f in DirAccess.get_files_at(dir):
		if f.ends_with(".gd"):
			for m in re.search_all(FileAccess.get_file_as_string(dir.path_join(f))):
				var p := m.get_string(1)
				if FileAccess.file_exists(p) and p not in LEFT_OUT:
					out.append(p)
	for sub in DirAccess.get_directories_at(dir):
		out.append_array(_app_paths(dir.path_join(sub)))
	return out
