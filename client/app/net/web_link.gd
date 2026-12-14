class_name WebLink
extends RefCounted
## Opens the addresses that come from an office or its feed (a thread, a page, a link in an ask or in the news) and
## the sign-in pages: web addresses only, https:// or http://. On the web a link opens with window.open, so a
## javascript: address would run in the app's page; on a computer another scheme (file:, a custom app's) or a file
## path goes to the system. Every link the app opens goes through open() (test_web_link).


## True for an address that may be opened: it starts with https:// or http:// (in any letter case) and has no
## spaces or control characters.
static func ok(url: String) -> bool:
	var start := url.left(8).to_lower()
	if not (start.begins_with("https://") or start.begins_with("http://")):
		return false
	for i in url.length():
		var c := url.unicode_at(i)
		if c <= 0x20 or c == 0x7f:
			return false
	return true


## How a link opens on the web: a new tab. "noopener,noreferrer": the opened site gets no window.opener, so it cannot
## send the office's tab elsewhere (Godot's OS.shell_open on the web is window.open(url, "_blank"), which gives it one).
const TAB := "_blank"
const TAB_FEATURES := "noopener,noreferrer"

## A test's stand-in for the browser: it gets the address that would open. The test sets it back.
static var stand_in := Callable()


## Opens `url` in the browser when ok() takes it, and says whether it did. On the web a new tab that cannot reach
## back to this one: the page's window.open, called with the address as a value (no code is built from it, and the
## office's page allows no eval); elsewhere the system's browser (OS.shell_open).
static func open(url: String) -> bool:
	if not ok(url):
		print("[link] not opened: only web addresses open")
		return false
	if stand_in.is_valid():
		stand_in.call(url)
	elif OS.has_feature("web"):
		JavaScriptBridge.get_interface("window").open(url, TAB, TAB_FEATURES)
	else:
		OS.shell_open(url)
	return true
