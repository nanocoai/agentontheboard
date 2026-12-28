class_name WebPage
extends RefCounted
## The web build's page, a browser tab: the options in the page's address, and what the app tells the page.
## The address takes a short safe list of the app's own options (Bench.parse_user_args merges them):
##   ?demo=1                          the demo office
##   ?worlds=1                        browse the local worlds in this build
##   ?world=skyline|marina|summit     a venue demo (also soccer, padel, school and garden)
##                                    (WorldTheme.DEMOS)
##   ?view=broadcast                  a world's view to start in (WorldCamera: overview, broadcast, stands, ..., and the
##                                    classroom's desks, reading and whiteboard)
##   ?server=<URL>                    this office server: the connect screen asks "Connect to <office>?" first, as
##                                    for an invite link, and keeps nothing before a yes (main.gd's start)
##   ?connect=1                       the connect screen
##   ?quality=auto|high|medium|low    the graphics level for this visit (never saved)
##   ?evening=day|evening|auto        the light
##   ?tv=1                            TV mode
## Any other option is ignored: an address is a link anyone can send, so it never reaches the test, benchmark and
## sign-in options (--bench, --feed=<file>, --as=<person>, ...). A flag that is 0, false, no or off is left out. The
## page's own start options (its shell's engine arguments) win over the address.
## The page (client/web/shell.html) shows its loading screen until the app says what it shows (shown()), and again,
## with the world's name, while the app makes a world (opening()).
## The office in a browser: an Office Server serves this page at /play/<build>/ (server/src/play.ts). The app then
## opens that office by itself (play_office), signs in through the page (Link), and takes no demo, connect or server
## option from the address.
## A proof's photo comes through the page too (photo()): the app draws on a canvas, and only the page can open the
## browser's file chooser. So does a phone's keyboard's height (keyboard_px()): the engine does not know it in a browser.
## The app talks to the page through JavaScriptBridge's objects only, never JavaScriptBridge.eval: the office's page
## has a Content-Security-Policy without 'unsafe-eval' (test_web_link checks that no eval comes back).

const FLAGS := ["demo", "connect", "tv", "worlds", "garden-home"]
const CHOICES := {"quality": ["auto", "high", "medium", "low"], "evening": ["day", "evening", "auto"],
	"lang": ["en", "he"], "shop": ["squishies", "mochi", "boba"],
	"world": ["soccer", "padel", "school", "garden", "skyline", "marina", "summit"],
	"view": ["overview", "broadcast", "stands", "bench", "warmup", "clubhouse", "desks", "reading", "whiteboard"]}
const MAX_URL := 2048
const OFF := ["0", "false", "no", "off"]
## Options the office in a browser leaves out: it opens its own office, never another or the demo.
const NOT_AT_PLAY := ["demo", "connect", "server", "world", "worlds", "shop", "garden-home"]
## Where an Office Server serves this page (server/src/play.ts).
const PLAY_PATH := "/play/"

## What the page makes a photo fit: the most that every world takes (a hosted one is the strictest).
const PHOTO := {"bytes": 3 * 1024 * 1024, "side": 2048, "pixels": 2048 * 2048}

static var _args: Variant = null
static var _home: Variant = null
static var _stand_in: Object = null       ## in the page's place (use())
static var _js: JavaScriptObject = null   ## the page's object (window.agentOffice), once asked for
static var _photo_to := Callable()        ## who asked for a photo last
static var _photo_said: Variant = null    ## the page's way to _photo_heard: kept, or the page calls nobody


## The options the page's address gives (read once), or {} outside a browser.
static func args() -> Dictionary:
	if _args == null:
		var search := ""
		if OS.has_feature("web"):
			search = str(_location().search)
		_args = parse_query(search, not play_office().is_empty())
	return (_args as Dictionary).duplicate()


## The office that serves this page (its origin, such as https://office.example.com), when the page is that office's
## own /play page; "" anywhere else (another site, or outside a browser). Read once.
static func play_office() -> String:
	if _home == null:
		_home = ""
		if OS.has_feature("web"):
			var loc: JavaScriptObject = _location()
			_home = play_origin(str(loc.origin), str(loc.pathname))
	return String(_home)


## The office of a page at `origin` + `path`: the origin when the path is the office's /play page, else "".
static func play_origin(origin: String, path: String) -> String:
	if not path.begins_with(PLAY_PATH):
		return ""
	var u := OfficeUrl.from_input(origin)
	return String(u["url"]) if String(u["error"]).is_empty() and u["url"] == origin else ""


## The office in a browser: the page's own options as a query, for its sign-in, which brings them back to the app's
## page (server/src/play.ts keeps the same list): "?tv=1&quality=low&view=broadcast", or "".
static func play_query() -> String:
	return query_of(args())


## A query of the options the office's /play page keeps (tv, quality, evening, view, lang), in the server's order; "" for
## none.
static func query_of(a: Dictionary) -> String:
	var parts := PackedStringArray()
	for key in ["tv", "quality", "evening", "view", "lang"]:
		if a.has(key):
			parts.append("%s=%s" % [key, String(a[key]).uri_encode()])
	return "?" + "&".join(parts) if not parts.is_empty() else ""


## Sends this tab to a page of the office that serves it (the sign-in: /play/signin). Only a path on the same office.
static func go(path: String) -> void:
	if OS.has_feature("web") and path.begins_with("/") and not path.begins_with("//") and not path.contains("\\"):
		_location().assign(path)


## The allowed options of an address's query ("?demo=1&quality=low"), as Bench.parse_user_args gives them: name to
## value, "1" for a flag. The first of a name counts; an unknown name or a value not allowed is left out. `play`: the
## office in a browser's page, which takes no demo, connect or server option.
static func parse_query(search: String, play := false) -> Dictionary:
	var out := {}
	for part in search.trim_prefix("?").split("&", false):
		var kv := part.split("=", true, 1)
		var key := _decode(kv[0])
		var value := _decode(kv[1]) if kv.size() > 1 else ""
		if out.has(key) or (play and key in NOT_AT_PLAY):
			continue
		if key in FLAGS:
			if value.to_lower() not in OFF:
				out[key] = "1"
		elif CHOICES.has(key):
			if value in CHOICES[key]:
				out[key] = value
		elif key == "server":
			if _url_ok(value):
				out[key] = value
	return out


## Tells the page what the app shows now: "connect", "office" (the floors are drawn) or "people" (everyone is in).
## The page takes its loading screen away at the first, and keeps the latest in <html data-agent-office="…">.
static func shown(state: String) -> void:
	var page: Variant = _page()
	if page != null:
		page.shown(state)


## Tells the page that the app makes a world now: its name, and a line for the person who waits. The page's loading
## screen says both until the world's first frame is drawn (shown("office")), over whatever the app draws meanwhile. The
## browser shows them once the app has let it draw a frame. False outside a browser (there is no such screen).
static func opening(world: String, line: String) -> bool:
	var page: Variant = _page()
	if page != null:
		page.opening(world, line)
	return page != null


## Whether a photo can come from the browser's own chooser: in a browser.
static func takes_photos() -> bool:
	return _page() != null


## How far up a phone's keyboard covers the page now, in the window's pixels, or -1 outside a browser. The browser draws
## the keyboard over the page, which keeps its size, and the engine does not know it (Layout asks here each frame while a
## text field has the focus on a phone). 0 where there is none, and on a computer.
static func keyboard_px() -> int:
	var page: Variant = _page()
	if page == null:
		return -1
	if page is not JavaScriptObject and not (page as Object).has_method(&"keyboard"):
		return 0   # a test's page that tells no keyboard
	return maxi(0, int(page.keyboard()))


## Opens the browser's own chooser for a photo, or with `camera` a phone's camera at once. Call it inside the person's
## click (a button's `pressed`): no browser opens a chooser otherwise. `to` hears ("working", no bytes) when a photo is
## chosen, then ("photo", its bytes: a JPEG or a PNG that fits PHOTO, upright, without its location and camera
## details), or ("unreadable", no bytes). A person who cancels changes nothing: it hears nothing.
static func photo(camera: bool, to: Callable) -> void:
	var page: Variant = _page()
	if page == null:
		return
	_photo_to = to
	if _photo_said == null:
		_photo_said = JavaScriptBridge.create_callback(_photo_heard) if _stand_in == null else _photo_heard
	page.photo(camera, PHOTO["bytes"], PHOTO["side"], PHOTO["pixels"], _photo_said)


## The page's answer: "working", "unreadable", or the photo as an ArrayBuffer.
static func _photo_heard(args: Array) -> void:
	var said: Variant = args[0] if not args.is_empty() else null
	var bytes := PackedByteArray()
	if said is PackedByteArray:   # a stand-in's photo
		bytes = said
	elif said is JavaScriptObject and JavaScriptBridge.is_js_buffer(said):
		bytes = JavaScriptBridge.js_buffer_to_packed_byte_array(said)
	var state := "photo" if not bytes.is_empty() else "unreadable"
	if said is String and said == "working":
		state = "working"
	if _photo_to.is_valid():   # its panel may have closed meanwhile
		_photo_to.call_deferred(state, bytes)


## Puts `stand_in` (an object with the page's functions: window.agentOffice in client/web/shell.html) in the page's
## place, or the page again (null). Tests and pictures.
static func use(stand_in: Object) -> void:
	_stand_in = stand_in
	_photo_said = null
	_photo_to = Callable()


## The page's object, or null outside a browser.
static func _page() -> Variant:
	if _stand_in != null:
		return _stand_in
	if _js == null and OS.has_feature("web"):
		_js = JavaScriptBridge.get_interface("agentOffice")
	return _js


## Loads the page again, with the same address (how a web page takes a new version of the office).
static func reload() -> void:
	if OS.has_feature("web"):
		_location().reload()


static func _location() -> JavaScriptObject:
	return JavaScriptBridge.get_interface("location")


static func _decode(s: String) -> String:
	return s.replace("+", " ").uri_decode().strip_edges()


static func _url_ok(s: String) -> bool:
	if s.is_empty() or s.length() > MAX_URL:
		return false
	for i in s.length():
		var c := s.unicode_at(i)
		if c < 0x21 or c == 0x7f:
			return false
	return true
