extends Node
## Every button keeps its words in every state: under the pointer and while it is pressed, as when nobody touches it.
## Godot draws a button's words between the margins of the state's own box and leaves out each letter that does not fit,
## but the button has its size from the box it shows when nobody touches it. So a button with a box of its own for that
## state alone, with smaller margins than the theme's, can lose its words in the others: in a browser the menu's ☰ was
## gone under the pointer, and while the menu was open. Ui.boxes gives a button its boxes for every state.
## The HUD and each of its panels with each of their tabs, in the office, the soccer club and the padel club on their
## demo feeds (with padel challenges to answer, to play live and to play as a ghost match), on a computer and on a phone:
## no state of a visible button leaves less room for its words than the one that gives it its size, whatever the width
## of its letters in this system's fonts. And the check finds a button as the menu's was.
## Without the 3D world. A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_buttons.tscn      (TEST_VERBOSE=1 prints every check)

const WORLDS := [["the office", "res://demo/feed.json"], ["the soccer club", "res://demo/soccer.json"],
	["the padel club", "res://demo/padel_feed.json"]]
const SCREENS := [["a computer", Vector2i(1600, 900), false], ["a phone", Vector2i(390, 844), true]]
## Panels that need more than a demo feed: the board (an office's server), the meeting room (the office's scene).
const NOT_HERE := ["board", "meeting"]

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _seen := {}   ## the words of the buttons read


func _ready() -> void:
	OfficeActions.local = true
	await _rule()
	for w: Array in WORLDS:
		await _world(String(w[0]), String(w[1]))
	Layout.force(false)
	for start: String in ["☰", "🔒 Answer ", "🔴 Play live vs ", "👻 Ghost match vs ", "Accept & play live", "Not now"]:
		_check(_seen.keys().any(func(t: String) -> bool: return t.begins_with(start)), "the buttons read have \"%s…\"" % start)
	print("test_buttons: %d checks, %s (%d buttons)" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed, _seen.size()])
	AppQuit.quit(get_tree(), 1 if _failed else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


## The states whose box leaves less room for the words than the box that gives the button its size ("hover: margins of
## 28 points, not 20").
static func tight(b: Button) -> PackedStringArray:
	var out := PackedStringArray()
	var calm := _margins(b, "normal")
	for state: String in ["hover", "pressed"] + (["hover_pressed"] if b.toggle_mode else []):
		if _margins(b, state) > calm:
			out.append("%s: margins of %s points, not %s" % [state, _margins(b, state), calm])
	return out


static func _margins(b: Button, state: String) -> float:
	var box := b.get_theme_stylebox(state)
	return box.get_margin(SIDE_LEFT) + box.get_margin(SIDE_RIGHT)


## A button as the menu's was is found, and Ui.boxes mends it.
func _rule() -> void:
	var b := Ui.button("☰")
	b.theme = Ui.theme()
	var small := Ui.box(Ui.GLASS, 12, Color(Ui.MINT, 0.3), 1, Vector4(10, 6, 10, 6))
	b.add_theme_stylebox_override("normal", small)
	add_child(b)
	await _frames(1)
	_check(tight(b).size() == 2, "a small box for one state alone is found (%s)" % ", ".join(tight(b)))
	Ui.boxes(b, small, small)
	_check(tight(b).is_empty(), "Ui.boxes gives it one for every state (%s)" % ", ".join(tight(b)))
	b.queue_free()


func _world(what: String, demo: String) -> void:
	_check(Feed.load_file(demo) == OK, "%s: the demo feed loads" % what)
	_challenges()
	var me := OfficeActions.me()
	var other := ""
	for p: Dictionary in Feed.shown_people():
		if String(p["id"]) != me and String(p.get("kind", "human")) == "human":
			other = String(p["id"])
			break
	for s: Array in SCREENS:
		var where := "%s on %s" % [what, s[0]]
		var vp := SubViewport.new()
		vp.size = s[1] as Vector2i
		add_child(vp)
		Layout.force(bool(s[2]))
		var hud := WorldTheme.hud(Feed.office())
		vp.add_child(hud)
		await _frames(3)
		_rooms("%s, the HUD" % where, hud)
		for kind: String in Hud.PANELS:
			if kind in NOT_HERE:
				continue
			for arg: String in {"card": [me, other], "score": ["", other], "hello": [other], "wait": [_a_wait()]}.get(kind, [""]):
				await _panel("%s, %s" % [where, (kind + " " + arg).strip_edges()], hud, kind, arg)
		hud.queue_free()
		vp.queue_free()
		await _frames(2)


## Opens a panel and looks at it, then at each of its tabs in turn (its toggle buttons).
func _panel(what: String, hud: Hud, kind: String, arg: String) -> void:
	hud.open_panel(kind, arg)
	await _frames(4)
	if hud._panel == null:   # this world has none
		return
	_rooms(what, hud)
	for i in _tabs(hud._panel).size():
		var tabs := _tabs(hud._panel) if hud._panel != null else []
		if i >= tabs.size():
			break
		var b := tabs[i] as Button
		b.button_pressed = true
		b.pressed.emit()
		await _frames(3)
		_rooms("%s, tab %d" % [what, i + 1], hud)
	hud.close_panel()
	await _frames(2)


static func _tabs(n: Node) -> Array:
	return n.find_children("*", "Button", true, false).filter(func(b: Button) -> bool:
		return b.toggle_mode and b.is_visible_in_tree() and not b.disabled)


func _rooms(where: String, hud: Hud) -> void:
	var bad := PackedStringArray()
	var n := 0
	for b: Button in hud.find_children("*", "Button", true, false):
		if not b.is_visible_in_tree() or b.text.is_empty():
			continue
		n += 1
		_seen[b.text] = true
		var l := tight(b)
		if not l.is_empty():
			bad.append("\"%s\" (%s)" % [b.text.replace("\n", " ").left(60), ", ".join(l)])
	_check(bad.is_empty(), "%s: %d buttons have room for their words in every state%s" % [where, n, "" if bad.is_empty() else ": " + "; ".join(bad)])


## The viewer's padel challenges: one accepted (play live), one sent long ago and not answered (a ghost match), one to
## answer.
func _challenges() -> void:
	var m: Variant = Feed.snapshot.get("matches")
	if not m is Dictionary:
		return
	var me := OfficeActions.me()
	var ids := []
	for p: Dictionary in Feed.shown_people():
		if String(p["id"]) != me and String(p.get("kind", "human")) == "human":
			ids.append(String(p["id"]))
	var at := func(ago: float) -> String: return Time.get_datetime_string_from_unix_time(int(Feed.now() - ago)) + "Z"
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	snap["matches"]["challenges"] = [
		{"id": "c-acc", "from": ids[0], "to": me, "stake": 20, "at": at.call(60.0), "state": "accepted"},
		{"id": "c-out", "from": me, "to": ids[1], "stake": 20, "at": at.call(7200.0), "state": "open"},
		{"id": "c-in", "from": ids[2 % ids.size()], "to": me, "stake": 15, "at": at.call(30.0), "state": "open"}]
	Feed.apply_snapshot(snap)


func _a_wait() -> String:
	var waits: Array = Feed.snapshot.get("waits", [])
	return String((waits[0] as Dictionary).get("id", "")) if not waits.is_empty() else ""
