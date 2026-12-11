class_name WebPage
extends RefCounted
## The web build's page, a browser tab: the options in the page's address, and what the app tells the page.
## The address takes a short safe list of the app's own options (Bench.parse_user_args merges them):
##   ?demo=1                          the demo office
##   ?world=soccer|padel|school       a world's demo: the soccer club's, the padel club's or the school's classroom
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
## The page (client/web/shell.html) shows its loading screen until the app says what it shows (shown()).
## The office in a browser: an Office Server serves this page at /play/<build>/ (server/src/play.ts). The app then
## opens that office by itself (play_office), signs in through the page (Link), and takes no demo, connect or server
## option from the address.
## The app talks to the page through JavaScriptBridge's objects only, never JavaScriptBridge.eval: the office's page
## has a Content-Security-Policy without 'unsafe-eval' (test_web_link checks that no eval comes back).

const FLAGS := ["demo", "connect", "tv"]
const CHOICES := {"quality": ["auto", "high", "medium", "low"], "evening": ["day", "evening", "auto"],
	"world": ["soccer", "padel", "school"],
	"view": ["overview", "broadcast", "stands", "bench", "warmup", "clubhouse", "desks", "reading", "whiteboard"]}
const MAX_URL := 2048
const OFF := ["0", "false", "no", "off"]
## Options the office in a browser leaves out: it opens its own office, never another or the demo.
const NOT_AT_PLAY := ["demo", "connect", "server", "world"]
## Where an Office Server serves this page (server/src/play.ts).
const PLAY_PATH := "/play/"

static var _args: Variant = null
static var _home: Variant = null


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


## A query of the options the office's /play page keeps (tv, quality, evening, view), in the server's order; "" for
## none.
static func query_of(a: Dictionary) -> String:
	var parts := PackedStringArray()
	for key in ["tv", "quality", "evening", "view"]:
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
	if OS.has_feature("web"):
		var page: JavaScriptObject = JavaScriptBridge.get_interface("agentOffice")
		if page != null:
			page.shown(state)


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
