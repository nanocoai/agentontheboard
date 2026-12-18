extends Node
## The start of each world (Hud._show_start: the office's, a club's and the school's, test_school_words): its name in
## big capitals and its line, on nine screens (an upright phone of 412 x 915 and of 375 x 812, each with and without a
## notch; a phone on its side, 915 x 412, plain, with a notch on both sides and with a cutout on its left only; an
## upright iPad, 820 x 1180; a computer, 1600 x 900), each with the world's own name and six more (a long one, one
## long word, two short ones, a Hebrew one and 80 W's: NAMES).
## - Every start is inside the safe area, the HUD's edge from each side, centred across it (a cutout on one side
##   moves it over), and covers nothing the HUD shows (its mark and cards at the top left, the menu, the hello button,
##   the shop's pill, the ticker): on a phone on its side a club's long name goes under the cards, the office's over
##   the hello button.
## - Its name takes at most Hud.START_LINES lines, in letters of Hud.START_FLOOR px at the least: 80 W's on a
##   375 x 812 phone take four lines at the least size, the last one ending in an ellipsis.
## - A name only a little too wide for the screen stays on one line, in letters a little smaller (40 to 46 px): the
##   default office's "EXAMPLE OFFICE" on a 412 x 915 phone is one line. A longer name wraps. Where the name fits, it
##   is as before: 46 px, one line, in the middle of the screen (a computer).
## - Taps go through it; a turned screen places it again, inside the new safe area.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_world_starts.tscn      (TEST_VERBOSE=1 prints every check)

const OFFICE_DEMO := "res://demo/feed.json"
const CLUB_DEMOS := {"padel": "res://demo/padel_feed.json", "soccer": "res://demo/soccer.json"}
## [what, size, the phone layout, on its side, the safe area's insets (left, top, right, bottom)]
const SCREENS := [["a phone (412 x 915)", Vector2i(412, 915), true, false, Vector4.ZERO],
	["a phone with a notch (412 x 915)", Vector2i(412, 915), true, false, Vector4(0, 47, 0, 34)],
	["a small phone (375 x 812)", Vector2i(375, 812), true, false, Vector4.ZERO],
	["a small phone with a notch (375 x 812)", Vector2i(375, 812), true, false, Vector4(0, 47, 0, 34)],
	["a phone on its side (915 x 412)", Vector2i(915, 412), true, true, Vector4.ZERO],
	["a phone on its side with a notch on both sides", Vector2i(915, 412), true, true, Vector4(59, 0, 59, 21)],
	["a phone on its side with a cutout on its left", Vector2i(915, 412), true, true, Vector4(80, 0, 0, 0)],
	["an upright iPad (820 x 1180)", Vector2i(820, 1180), true, false, Vector4(0, 24, 0, 20)],
	["a computer (1600 x 900)", Vector2i(1600, 900), false, false, Vector4.ZERO]]
const LONG_NAME := "Riverside Friends of the Old Harbour Sports Club"
const W80 := "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW"
## The names each world's start is read with ("": the world's own)
const NAMES := ["", LONG_NAME, "Supercalifragilisticexpialidocious", "Wonderful Office", "Harbour Padel Friends",
	"משרד הדוגמה הגדול", W80]
const SIZE := 46      ## the start's name, where it fits
const SMALLEST := 40  ## the name's letters at their smallest on one line

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"


func _ready() -> void:
	OfficeActions.local = true
	_check(W80 == "W".repeat(80), "the longest name is 80 W's")
	var worlds := {"office": OFFICE_DEMO}
	worlds.merge(CLUB_DEMOS)
	for kind: String in worlds:
		for s: Array in SCREENS:
			for name: String in NAMES:
				var st := await start_of(self, demo_named(String(worlds[kind]), name), s[1] as Vector2i, bool(s[2]),
					bool(s[3]), s[4] as Vector4)
				var what := "%s, the %s's start%s" % [s[0], kind, " (%s)" % name.left(24) if not name.is_empty() else ""]
				var bad := problems(st)
				_check(bad.is_empty(), "%s: inside the safe area, centred across it, clear of the HUD%s (%s)" % [what,
					": " + "; ".join(bad) if not bad.is_empty() else "", st["say"]])
				_own(kind, String(s[0]), s[1] as Vector2i, name, st)
	await _turned()
	await _small_clubs()
	print("test_world_starts: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed > 0 else 0)


## Even on very small phones the title should leave the score and match controls clear.
func _small_clubs() -> void:
	var library := preload("res://app/worlds/world_library.gd")
	for kind: String in ["marina", "summit"]:
		for name: String in ["", LONG_NAME]:
			var entry := library.make(kind, name)
			Feed.apply_snapshot(library.snapshot_for(entry))
			var vp := SubViewport.new()
			vp.size = Vector2i(560, 315)
			add_child(vp)
			Layout.force(true, true)
			var world := WorldTheme.instantiate(Feed.office()) as SportWorld
			world.live = false
			vp.add_child(world)
			var until := Time.get_ticks_msec() + 45000
			while not world.is_crowd_ready() and Time.get_ticks_msec() < until:
				await get_tree().process_frame
			_check(world.is_crowd_ready(), "club ready on the short phone")
			# The actual match action and camera selector take space a detached HUD leaves clear.
			var hud := WorldTheme.hud(Feed.office())
			hud.office = world
			hud.live = false
			vp.add_child(hud)
			if kind == "summit":
				SoccerWatchButton.install(hud)
			await _frames(self, 4)
			hud._intro()
			await _frames(self, 4)
			var st := read_start(hud, vp.size, true, Vector4.ZERO)
			_check(st.found and st.over.is_empty() and (st.area as Rect2).grow(0.5).encloses(st.box_at),
				"%s short phone: title clear of the match card (%s, %s)" % [kind, st.say, st.get("over")])
			vp.queue_free()
			Layout.force(false)
			await _frames(self, 2)


## What each world's start looks like on its screens: as before where the name fits.
func _own(kind: String, what: String, size: Vector2i, name: String, st: Dictionary) -> void:
	if not st["found"]:
		return
	var at := "%s, the %s's start" % [what, kind]
	if name.is_empty():
		if size.x >= 1600:
			_check(st["name_lines"] == 1 and st["name_px"] == SIZE
				and absf((st["box_at"] as Rect2).get_center().y - (st["area"] as Rect2).get_center().y) < 1.0,
				"%s: the world's name as before, one line in 46 px in the middle (%s)" % [at, st["say"]])
		elif kind == "office" and size.x == 412:   # "EXAMPLE OFFICE" is a little wider than this phone
			_check(st["name_lines"] == 1 and st["name_px"] >= SMALLEST and st["name_px"] < SIZE,
				"%s: the office's name on one line, a little smaller (%s)" % [at, st["say"]])
		else:
			_check((st["name_lines"] == 1 and st["name_px"] >= SMALLEST) or st["name_px"] == SIZE,
				"%s: the world's name in its own letters, on one line or wrapped (%s)" % [at, st["say"]])
	elif name == LONG_NAME and size.x < 600:
		_check(st["name_lines"] > 1, "%s: a long name wraps (%s)" % [at, st["say"]])
	elif name == W80 and size == Vector2i(375, 812):
		_check(st["name_lines"] == Hud.START_LINES and st["name_px"] == Hud.START_FLOOR and st["name_needs"] > st["name_lines"],
			"%s: 80 W's in four lines at the least size, the last one cut with an ellipsis (%s)" % [at, st["say"]])


## A start made on an upright phone, then the phone turns on its side: placed again, inside its new safe area.
func _turned() -> void:
	Feed.apply_snapshot(demo_named(String(CLUB_DEMOS["padel"]), LONG_NAME))
	var vp := SubViewport.new()
	vp.size = Vector2i(412, 915)
	add_child(vp)
	Layout.force(true, false)
	Layout.insets = Vector4(0, 47, 0, 34)
	var hud := WorldTheme.hud(Feed.office())
	vp.add_child(hud)
	await _frames(self, 3)
	var upright := read_start(hud, Vector2i(412, 915), true, Layout.insets)
	vp.size = Vector2i(915, 412)
	Layout.insets = Vector4(59, 0, 59, 21)
	Layout.force(true, true)
	await _frames(self, 3)
	var st := read_start(hud, Vector2i(915, 412), true, Layout.insets)
	var bad := problems(st)
	_check(problems(upright).is_empty() and bad.is_empty(), "a start made upright, then the phone turns: placed again%s "
		% (": " + "; ".join(bad) if not bad.is_empty() else "") + "(upright: %s; turned: %s)" % [upright["say"], st["say"]])
	hud.queue_free()
	vp.queue_free()
	Layout.insets = Vector4.ZERO
	Layout.force(false)
	await _frames(self, 2)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)


static func _frames(host: Node, n: int) -> void:
	for i in n:
		await host.get_tree().process_frame


## The demo feed at `path`, with the office's name `name` ("": its own).
static func demo_named(path: String, name: String) -> Dictionary:
	var snap: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(path))
	if not name.is_empty():
		snap["office"]["name"] = name
	return snap


## What is wrong with a start (read_start): none shown, outside the safe area (the HUD's edge from each side), not
## centred across it, over a part of the HUD, more lines than Hud.START_LINES or letters under Hud.START_FLOOR px, or
## taps that stop on it. Empty for a good one.
static func problems(st: Dictionary) -> PackedStringArray:
	if not st["found"]:
		return PackedStringArray(["no start"])
	var out := PackedStringArray()
	var room := (st["area"] as Rect2).grow(0.5)
	for k: String in ["name_at", "line_at", "box_at"]:
		if not room.encloses(st[k]):
			out.append("%s %s outside the safe area %s" % [k, st[k], st["area"]])
	if absf((st["box_at"] as Rect2).get_center().x - (st["area"] as Rect2).get_center().x) > 1.0:
		out.append("not centred across the safe area")
	if not (st["over"] as PackedStringArray).is_empty():
		out.append("over " + ", ".join(st["over"]))
	if st["name_lines"] > Hud.START_LINES or st["name_px"] < Hud.START_FLOOR:
		out.append("%d lines in %d px" % [st["name_lines"], st["name_px"]])
	if not st["taps_through"]:
		out.append("taps stop on it")
	return out


## The start of the world of `snap` (WorldTheme.hud: the office's, a club's or the school's) on a screen of `size`
## (the phone layout or not, on its side or not, with the safe area's `insets`): read_start's.
static func start_of(host: Node, snap: Dictionary, size: Vector2i, phone: bool, side := false, insets := Vector4.ZERO) -> Dictionary:
	Feed.apply_snapshot(snap)
	var vp := SubViewport.new()
	vp.size = size
	host.add_child(vp)
	Layout.force(phone, side)
	Layout.insets = insets
	var hud := WorldTheme.hud(Feed.office())
	vp.add_child(hud)
	await _frames(host, 3)
	hud._intro()
	await _frames(host, 3)
	var out := read_start(hud, size, phone, insets)
	hud.queue_free()
	vp.queue_free()
	Layout.insets = Vector4.ZERO
	Layout.force(false)
	await _frames(host, 2)
	return out


## The start a HUD shows: {found, phone, area (the safe area, the HUD's edge from each side), name_at, line_at, box_at
## (Rect2), name_lines (the lines it shows), name_needs (the lines its name needs), line_lines, name_px, over (the
## HUD's parts in sight it covers: a label, a button, a panel or a picture, but the toasts and anything as big as half
## the screen), taps_through, say}.
static func read_start(hud: Hud, size: Vector2i, phone: bool, insets: Vector4) -> Dictionary:
	var edge := 8.0 if phone else 16.0
	var area := Rect2(insets.x + edge, insets.y + edge, size.x - insets.x - insets.z - 2.0 * edge,
		size.y - insets.y - insets.w - 2.0 * edge)
	var box := hud._start as Control
	if not is_instance_valid(box):
		return {"found": false, "phone": phone, "area": area, "say": "no start"}
	var t := box.get_node("StartName") as Label
	var line := box.get_node("StartLine") as Label
	var at := box.get_global_rect()
	var over := PackedStringArray()
	for n: Node in hud.find_children("*", "Control", true, false):
		var c := n as Control
		if c == box or box.is_ancestor_of(c) or c == hud.toasts or hud.toasts.is_ancestor_of(c) or not c.is_visible_in_tree():
			continue
		if not (c is Label or c is Button or c is RichTextLabel or c is TextureRect or c is PanelContainer):
			continue
		var r := c.get_global_rect()
		if r.size.x < 1.0 or r.size.y < 1.0 or r.get_area() > 0.5 * size.x * size.y or not r.intersects(at):
			continue
		var text: Variant = c.get("text")
		over.append("%s '%s' %s" % [c.get_class(), String(text).left(20) if text is String else "", r])
	var out := {"found": true, "phone": phone, "area": area, "name_at": t.get_global_rect(), "line_at": line.get_global_rect(),
		"box_at": at, "name_lines": t.get_visible_line_count(), "name_needs": t.get_line_count(),
		"line_lines": line.get_line_count(), "name_px": t.get_theme_font_size("font_size"), "over": over,
		"taps_through": box.mouse_filter == Control.MOUSE_FILTER_IGNORE and t.mouse_filter == Control.MOUSE_FILTER_IGNORE
			and line.mouse_filter == Control.MOUSE_FILTER_IGNORE}
	out["say"] = "%s: %d of %d line(s) at %d px, %s; %s: %d line(s); box %s in %s" % [t.text.left(24), out["name_lines"],
		out["name_needs"], out["name_px"], out["name_at"], line.text.left(24), out["line_lines"], at, area]
	return out
