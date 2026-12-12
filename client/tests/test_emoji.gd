extends Node
## Checks the colour emoji (decision 39): a computer uses the system's emoji font and a phone the app's own (Noto
## Color Emoji in fonts/emoji, with its licence); the app's own font has every emoji the app's words and the default
## pack use, draws them at the text's size (not at its 109-pixel pictures) and has mipmaps, which the phone's 2D
## view then uses; the desktop exports leave the font out, and the phone and web exports keep it with its licence (a
## web page reaches no system font, decision 88). Every export of the app ships the text server's break data
## (project.godot: internationalization/locale/include_text_server_data): an export template has none of its own,
## and without it each code point is a letter, so a cut takes an emoji's skin tone or a keycap's mark away and Thai
## wraps inside words (the editor has the data built in, so no other test here sees that). A content pack's export
## (feature ao_pack) leaves it out: 4.8 MB that the app already has.
## A scene, not a --script run (Ui reads Bench's arguments). After an import:
##   Godot --headless --path client res://tests/test_emoji.tscn      (TEST_VERBOSE=1 prints every check)

const SCAN := ["res://app", "res://packs/default", "res://demo"]
## Emoji drawn as pictures without a U+FE0F after them (Unicode's Emoji_Presentation, below U+1F000).
const BMP_EMOJI := [[0x231A, 0x231B], [0x23E9, 0x23EC], [0x23F0, 0x23F0], [0x23F3, 0x23F3], [0x25FD, 0x25FE],
	[0x2614, 0x2615], [0x2648, 0x2653], [0x267F, 0x267F], [0x2693, 0x2693], [0x26A1, 0x26A1], [0x26AA, 0x26AB],
	[0x26BD, 0x26BE], [0x26C4, 0x26C5], [0x26CE, 0x26CE], [0x26D4, 0x26D4], [0x26EA, 0x26EA], [0x26F2, 0x26F3],
	[0x26F5, 0x26F5], [0x26FA, 0x26FA], [0x26FD, 0x26FD], [0x2705, 0x2705], [0x270A, 0x270B], [0x2728, 0x2728],
	[0x274C, 0x274C], [0x274E, 0x274E], [0x2753, 0x2755], [0x2757, 0x2757], [0x2795, 0x2797], [0x27B0, 0x27B0],
	[0x27BF, 0x27BF], [0x2B1B, 0x2B1C], [0x2B50, 0x2B50], [0x2B55, 0x2B55]]

var checks := 0
var failed := 0
var verbose := OS.get_environment("TEST_VERBOSE") == "1"


func check(ok: bool, what: String) -> void:
	checks += 1
	if not ok:
		failed += 1
		print("FAIL: ", what)
	elif verbose:
		print("ok: ", what)


func _ready() -> void:
	check(Ui.emoji_source() == "system", "a computer (no --phone): the system's emoji")
	var system := Ui.emoji_font()
	check(system != null and system.resource_path != Ui.BUNDLED_EMOJI, "the app's emoji font is the system's")
	var own := Ui.load_emoji("bundled") as FontFile
	check(own != null and own.resource_path == Ui.BUNDLED_EMOJI, "the app's own emoji font loads")
	if own == null:
		_done()
		return
	check(own.generate_mipmaps, "the app's own emoji font has mipmaps (smooth at text sizes)")
	check(FileAccess.file_exists("res://fonts/emoji/OFL.txt")
		and FileAccess.get_file_as_string("res://fonts/emoji/OFL.txt").contains("SIL OPEN FONT LICENSE Version 1.1"),
		"its licence (SIL Open Font License 1.1) is next to it")
	var used := _emoji_in(SCAN)
	var missing: Array[String] = []
	for cp: int in used:
		if not own.has_char(cp):
			missing.append("U+%X (%s)" % [cp, String.chr(cp)])
	check(used.size() > 20, "the app's words and the default pack use emoji (found %d)" % used.size())
	check(missing.is_empty(), "the app's own font has every emoji they use (missing: %s)" % ", ".join(missing))
	for s in [12, 15, 24]:
		var sz := own.get_string_size("😀", HORIZONTAL_ALIGNMENT_LEFT, -1, s)
		check(sz.x >= s * 0.8 and sz.x <= s * 1.5 and sz.y >= s * 0.8 and sz.y <= s * 1.7,
			"an emoji at %d points is about %d points (got %s)" % [s, s, sz])
	# the phone's 2D view: with the app's own emoji, linear filtering with mipmaps
	var keep: Font = Ui._bases["emoji"]
	check(Ui.emoji_filter() != Viewport.DEFAULT_CANVAS_ITEM_TEXTURE_FILTER_LINEAR_WITH_MIPMAPS,
		"a computer: the project's 2D filter")
	Ui._bases["emoji"] = own
	check(Ui.emoji_filter() == Viewport.DEFAULT_CANVAS_ITEM_TEXTURE_FILTER_LINEAR_WITH_MIPMAPS,
		"a phone: the 2D view filters with mipmaps")
	Ui._bases["emoji"] = keep
	_presets()
	_done()


func _done() -> void:
	print("test_emoji: %d checks, %s" % [checks, "ok" if failed == 0 else "%d failed" % failed])
	get_tree().quit(1 if failed > 0 else 0)


## The exports: a computer's leave the font out (its system has emoji), a phone's and the web's keep it and its
## licence. Pack exports (custom feature ao_pack) export one pack only.
func _presets() -> void:
	var cfg := ConfigFile.new()
	check(cfg.load("res://export_presets.cfg") == OK, "the export presets load")
	var phones := 0
	var computers := 0
	for sec in cfg.get_sections():
		if not sec.begins_with("preset.") or sec.ends_with(".options"):
			continue
		if String(cfg.get_value(sec, "custom_features", "")).contains("ao_pack"):
			continue
		var name := String(cfg.get_value(sec, "name", ""))
		var platform := String(cfg.get_value(sec, "platform", ""))
		var ex := String(cfg.get_value(sec, "exclude_filter", ""))
		var inc := String(cfg.get_value(sec, "include_filter", ""))
		var left_out := false
		for part in ex.split(","):
			left_out = left_out or part.strip_edges() == "fonts/emoji/*"
		if platform in ["Android", "iOS", "Web"]:
			phones += 1
			check(not left_out and inc.contains("fonts/emoji/OFL.txt"), "%s keeps the emoji font and its licence" % name)
		else:
			computers += 1
			check(left_out, "%s leaves the emoji font out" % name)
	check(phones >= 1 and computers >= 1, "presets for phones and the web (%d) and computers (%d)" % [phones, computers])
	var data := "internationalization/locale/include_text_server_data"
	check(ProjectSettings.get_setting(data, false) == true,
		"every export of the app ships the text server's break data (%s): whole letters at a cut, Thai words" % data)
	check(ProjectSettings.get_setting(data + ".ao_pack", true) == false, "a content pack's export leaves the break data out")


## The emoji code points in the text files under these folders: from U+1F000 up, Unicode's Emoji_Presentation
## below it, and any character with U+FE0F after it (drawn as a picture).
func _emoji_in(roots: Array) -> Array[int]:
	var found := {}
	var files: Array[String] = []
	for r: String in roots:
		_files(r, files)
	for f in files:
		var text := FileAccess.get_file_as_string(f)
		var n := text.length()
		for i in n:
			var cp := text.unicode_at(i)
			if cp < 0x2000:
				continue
			var picture := cp >= 0x1F000 and cp <= 0x1FAFF
			if not picture and cp < 0x1F000:
				picture = (i + 1 < n and text.unicode_at(i + 1) == 0xFE0F) or _in_bmp_emoji(cp)
			if picture:
				found[cp] = true
	var out: Array[int] = []
	out.assign(found.keys())
	out.sort()
	return out


func _in_bmp_emoji(cp: int) -> bool:
	for r: Array in BMP_EMOJI:
		if cp >= int(r[0]) and cp <= int(r[1]):
			return true
	return false


func _files(dir: String, out: Array[String]) -> void:
	var d := DirAccess.open(dir)
	if d == null:
		return
	for sub in d.get_directories():
		if sub.begins_with(".") or sub == "sources":
			continue
		_files(dir.path_join(sub), out)
	for f in d.get_files():
		if f.get_extension() in ["gd", "json", "tscn", "md"]:
			out.append(dir.path_join(f))
