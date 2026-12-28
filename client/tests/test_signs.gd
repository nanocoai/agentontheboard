extends Node
## Every character that the app draws is in its fonts, in every build. A web page reaches no system font: it has
## Godot's own font (a part of Open Sans: Latin, Greek, Cyrillic, Hebrew, no signs), the app's signs (fonts/signs), its
## letters for names in Arabic, Devanagari and Thai (fonts/names) and its emoji (fonts/emoji), and a character in none
## of them shows as a box with a number in it, as the menu button (☰) once did. This test reads the app's own strings
## (its scripts and scenes), the words of its packs and demos, and the strings, the catalogue and the rules of the
## server beside it, whose texts the app shows, and asks:
## - a web page's fonts: each font of the app, made without the system's (Ui.system_fonts);
## - a phone's: plain Latin text is in its own font (on_device.gd asks the phone itself), everything else must be in
##   the app’s signs and emoji fonts or in Godot’s included Hebrew letters;
## - that a sign is drawn in its text's colour: one that is also an emoji (▶ ↗) comes from the signs font, and a
##   picture says so ("✏️": with U+FE0F after it, or an emoji that is always one).
## A new sign that fails here: add it to the signs font (client/fonts/signs/README.md), or use one that is there.
## It also checks that every font is made by Ui (a font made elsewhere has no signs and no emoji: "● LIVE" on the padel
## club's board was one), that every export of the app keeps the signs font and its licence, and the web build the fonts
## for names and theirs, that a name's letters join as its script writes them, and that the fonts' READMEs name the
## files that are there. Last it lists the scripts that a web page cannot show yet (names).
## A scene, not a --script run (Ui reads Bench's arguments). After an import:
##   Godot --headless --path client res://tests/test_signs.tscn      (TEST_VERBOSE=1 prints every check)

const SignChecks := preload("res://tests/sign_checks.gd")
const APP := ["res://app", "res://packs", "res://demo"]
## The server's strings, from the client's folder; a folder that is not in this copy of the code is left out.
const SERVER := ["../server/src", "../server/catalog", "../server/rules"]
## Files with a table of letters that no one sees (how a shirt spells a name; letters that look like others, to tell two
## names apart), and the signs in those tables. The letters of these files do not count; their other signs do.
const TABLES := {"shirt_art.gd": "", "names.ts": "𝍳"}
## What every phone's own font has: plain Latin text.
const LATIN := [[0x21, 0x7E], [0xA1, 0x17F], [0x2013, 0x2014], [0x2018, 0x201E], [0x2022, 0x2022], [0x2026, 0x2026],
	[0x2039, 0x203A], [0x2212, 0x2212], [0xFFFD, 0xFFFD]]
## Emoji that are pictures without a mark after them, below U+1F000 (Unicode's Emoji_Presentation).
const PICTURES := "⌚⌛⏩⏪⏫⏬⏰⏳◽◾☔☕♈♉♊♋♌♍♎♏♐♑♒♓♿⚓⚡⚪⚫⚽⚾⛄⛅⛎⛔⛪⛲⛳⛵⛺⛽✅✊✋✨❌❎❓❔❕❗➕➖➗➰➿⬛⬜⭐⭕"
## Scripts that a web page has no font for (a name in one of them shows as boxes there; phones and computers ask the
## system): what it would take is in fonts/names/README.md.
const NOT_YET := {"Chinese": "王小明", "Japanese": "さくらユキ", "Korean": "지민"}

var checks := 0
var failed := 0
var verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _where := {}      ## character -> the first file that has it
var _plain := {}      ## the characters that stand somewhere without U+FE0F after them
var _gd: RegEx
var _ts: RegEx
var _yaml: RegEx
var _escape: RegEx


func check(ok: bool, what: String) -> void:
	checks += 1
	if not ok:
		failed += 1
		print("FAIL: ", what)
	elif verbose:
		print("ok: ", what)


func _ready() -> void:
	_lexers()
	for dir: String in APP:
		_read(dir)
	var app := _where.size()
	check(app > 100 and _where.has("☰".unicode_at(0)) and _where.has("🎾".unicode_at(0)),
		"the app's strings are read (%d characters)" % app)
	var root := ProjectSettings.globalize_path("res://")
	var servers := 0
	for dir: String in SERVER:
		servers += _read(root.path_join(dir).simplify_path())
	check(servers > 50 and String(_where.get("🎩".unicode_at(0), "")) != "", "the server's strings are read (%d files)" % servers)
	_scanner()
	var all := ""
	for cp: int in _where:
		all += String.chr(cp)
	_signs_font(all)
	_names_fonts()
	# The default font uses the app’s signs for geresh and gershayim. Install the
	# same chain as the app before checking the full Hebrew alphabet.
	Ui.share_fallbacks()
	_phones(all)
	_web_page(all)
	var here := SignChecks.new()
	here.run("this computer")
	checks += here.checks
	failed += here.failed
	_one_maker()
	_presets()
	print("test_signs: %d checks, %s" % [checks, "ok" if failed == 0 else "%d failed" % failed])
	get_tree().quit(1 if failed > 0 else 0)


# --- the fonts -----------------------------------------------------------------------------------------------------

func _signs_font(all: String) -> void:
	var signs := Ui.signs_font() as FontFile
	check(signs != null and signs.resource_path == Ui.BUNDLED_SIGNS, "the app's signs font loads")
	var readme := FileAccess.get_file_as_string("res://fonts/signs/README.md")
	var size := FileAccess.get_file_as_bytes(Ui.BUNDLED_SIGNS).size()
	check(readme.contains(FileAccess.get_sha256(Ui.BUNDLED_SIGNS)) and readme.contains(Ui.number(size)),
		"its README names this file: %s bytes, SHA-256 %s" % [Ui.number(size), FileAccess.get_sha256(Ui.BUNDLED_SIGNS)])
	var licence := FileAccess.get_file_as_string("res://fonts/signs/OFL.txt")
	check(licence.contains("SIL OPEN FONT LICENSE Version 1.1") and licence.contains("The Inter Project Authors")
		and licence.contains("The Noto Project Authors"), "its licence (SIL Open Font License 1.1) is next to it")
	# a sign never makes a line of text higher: its font is lower than the system's, the emoji's and Godot's
	for base: Font in [ThemeDB.fallback_font, Ui.font(500)]:
		check(signs.get_ascent(40) <= base.get_ascent(40) and signs.get_descent(40) <= base.get_descent(40),
			"a sign fits in a line of text (%s: %s and %s)" % [base.get_font_name(), signs.get_ascent(40), signs.get_descent(40)])


## The fonts for names in Arabic, Devanagari and Thai on a web page.
func _names_fonts() -> void:
	var readme := FileAccess.get_file_as_string("res://fonts/names/README.md")
	var licence := FileAccess.get_file_as_string("res://fonts/names/OFL.txt")
	check(Ui.names_fonts().is_empty(), "a computer asks its system's fonts for names, not the app's")
	for path: String in Ui.BUNDLED_NAMES:
		var what := path.get_file().get_basename()
		var size := FileAccess.get_file_as_bytes(path).size()
		check(readme.contains("| `%s` |" % path.get_file()) and readme.contains(FileAccess.get_sha256(path)) and readme.contains("%s bytes" % Ui.number(size)),
			"the README of the fonts for names has this file: %s, %s bytes, SHA-256 %s" % [path.get_file(), Ui.number(size), FileAccess.get_sha256(path)])
		check(licence.contains("SIL OPEN FONT LICENSE Version 1.1") and licence.contains("notofonts/%s)" % what.to_lower()),
			"%s: its licence (SIL Open Font License 1.1) is next to it" % what)
		var f := load(path) as FontFile
		var base := ThemeDB.fallback_font   # a page's font
		check(f != null and f.get_ascent(40) <= base.get_ascent(40) and f.get_descent(40) <= base.get_descent(40),
			"%s: a name makes no line of text higher" % what)
	# the fonts have their letters' rules too: in a word an Arabic letter is not drawn as it is alone, and some letters of
	# Devanagari are drawn as one
	var alone := _glyphs(Ui.BUNDLED_NAMES[0], "س")
	var word := _glyphs(Ui.BUNDLED_NAMES[0], "سارة")
	check(alone.size() == 1 and not word.is_empty() and not alone[0] in word, "the letters of an Arabic name join (%s, alone %s)" % [word, alone])
	var shri := _glyphs(Ui.BUNDLED_NAMES[1], "श्री")
	check(not shri.is_empty() and shri.size() < "श्री".length(), "the letters of a Devanagari name join (%s)" % [shri])


## The glyphs of this font that draw a text: none for a letter that it does not have.
func _glyphs(path: String, text: String) -> Array:
	var font := load(path) as Font
	var line := TextLine.new()
	line.add_string(text, font, 16)
	return TextServerManager.get_primary_interface().shaped_text_get_glyphs(line.get_rid()).filter(
		func(g: Dictionary) -> bool: return font.get_rids().has(g["font_rid"])).map(func(g: Dictionary) -> int: return g["index"])


## A phone uses its own Latin text, Godot’s Hebrew fallback and the app’s signs and emoji.
func _phones(all: String) -> void:
	var emoji := Ui.load_emoji("bundled")
	var hebrew := ThemeDB.fallback_font
	var faces := Ui.fallbacks()
	check(faces.has(hebrew) and not hebrew.fallbacks.has(hebrew), "Godot’s own Hebrew font is a fallback without a cycle")
	var missing := SignChecks.missing(hebrew, SignChecks.HEBREW)
	check(missing.is_empty(), "the app brings every Hebrew letter, mark and punctuation (missing %s)" % _named(missing))
	var boxes := ""
	var pictures := ""
	for i in all.length():
		var cp := all.unicode_at(i)
		if not SignChecks.drawn(cp) or _latin(cp):
			continue
		if cp >= 0x0590 and cp <= 0x05ff and faces.has(hebrew) and hebrew.has_char(cp):
			continue
		if not Ui.signs_font().has_char(cp):
			if not emoji.has_char(cp):
				boxes += all[i]
			elif _is_sign(cp):
				pictures += all[i]
	check(boxes.is_empty(), "a phone: the app brings a font for each sign and emoji (none has: %s)" % _named(boxes))
	check(pictures.is_empty(), "a phone: a sign that is also an emoji has its text's colour (a picture now: %s)" % _named(pictures))


## A web page's fonts: each font of the app, as it is made where the system has none.
func _web_page(all: String) -> void:
	var kept := {"fonts": Ui._fonts.duplicate(), "bases": Ui._bases.duplicate(), "theme": Ui._theme,
		"default": ThemeDB.fallback_font.fallbacks.duplicate()}
	Ui.system_fonts = false
	Ui._fonts = {}
	Ui._bases = {"emoji": Ui.load_emoji("bundled")}
	Ui._theme = null
	ThemeDB.fallback_font.fallbacks = []
	Ui.share_fallbacks()
	check(Ui.font(500).get_font_name() == ThemeDB.fallback_font.get_font_name(), "a web page: Godot's own font (%s)" % Ui.font(500).get_font_name())
	var fonts := SignChecks.fonts_of_app()
	var signs := ""
	for i in all.length():
		if _is_sign(all.unicode_at(i)):
			signs += all[i]
	var page := SignChecks.new()
	page.every("the app on a web page", fonts, all, signs, _named)
	page.run("people on a web page", true)
	checks += page.checks
	failed += page.failed
	var still := PackedStringArray()
	for script: String in NOT_YET:
		if not SignChecks.missing(Ui.font(500), NOT_YET[script]).is_empty():
			still.append(script)
	print("signs: scripts that a web page shows as boxes: %s" % (", ".join(still) if not still.is_empty() else "none"))
	ThemeDB.fallback_font.fallbacks = kept["default"]
	Ui.system_fonts = true
	Ui._fonts = kept["fonts"]
	Ui._bases = kept["bases"]
	Ui._theme = kept["theme"]


## Every font is made by Ui, which gives it the signs and the emoji.
func _one_maker() -> void:
	var files: Array[String] = []
	_files("res://app", files)
	var makers := PackedStringArray()
	for f in files:
		if f.get_extension() == "gd" and f != "res://app/ui/ui.gd":
			for word: String in ["SystemFont.new(", "FontFile.new("]:
				if FileAccess.get_file_as_string(f).contains(word):
					makers.append(f)
	check(makers.is_empty(), "every font is made by Ui (Ui.font, Ui.spaced, Ui.named), with the signs and the emoji (not: %s)" % ", ".join(makers))


## Every export of the app keeps the signs font and its licence; the fonts for names and theirs are in the web build only
## (elsewhere the system has such letters). A content pack's export (feature ao_pack) has one pack.
func _presets() -> void:
	var cfg := ConfigFile.new()
	check(cfg.load("res://export_presets.cfg") == OK, "the export presets load")
	var apps := 0
	for sec in cfg.get_sections():
		if not sec.begins_with("preset.") or sec.ends_with(".options") \
				or String(cfg.get_value(sec, "custom_features", "")).contains("ao_pack"):
			continue
		apps += 1
		var name := String(cfg.get_value(sec, "name", ""))
		var parts := func(key: String) -> Array:
			return Array(String(cfg.get_value(sec, key, "")).split(",")).map(func(p: String) -> String: return p.strip_edges())
		var out: Array = parts.call("exclude_filter")
		var inc: Array = parts.call("include_filter")
		var keeps := func(file: String) -> bool:
			return not out.any(func(p: String) -> bool: return file.trim_prefix("res://").match(p))
		check(keeps.call(Ui.BUNDLED_SIGNS) and inc.has("fonts/signs/OFL.txt"), "%s keeps the signs font and its licence" % name)
		var page := String(cfg.get_value(sec, "platform", "")) == "Web"   # the Web preset, and the owner's Web school
		check(Ui.BUNDLED_NAMES.all(func(f: String) -> bool: return keeps.call(f) == page) and inc.has("fonts/names/OFL.txt") == page,
			"%s %s" % [name, "keeps the fonts for names and their licence" if page else "leaves out the web build's fonts for names"])
	check(apps >= 9, "presets of the app (%d)" % apps)


# --- the strings ---------------------------------------------------------------------------------------------------

## Comments and strings in the order they come, so that a quote in a comment starts no string, and a # in a string no
## comment. GDScript: strings (one line or several, raw ones too) and comments.
func _lexers() -> void:
	_gd = RegEx.create_from_string("(?s)\"\"\"(?:\\\\.|[^\\\\])*?\"\"\"|'''(?:\\\\.|[^\\\\])*?'''"
		+ "|\"(?:\\\\.|[^\"\\\\\\n])*\"|'(?:\\\\.|[^'\\\\\\n])*'|#[^\\n]*")
	# TypeScript: comments, regular expressions (after a sign that a value follows), templates and strings
	_ts = RegEx.create_from_string("(?s)//[^\\n]*|/\\*.*?\\*/"
		+ "|(?<=[(=,:!&|?{};\\[\\n>])[ \\t]*/(?![*/])(?:\\\\.|\\[(?:\\\\.|[^\\]\\\\\\n])*\\]|[^/\\\\\\n\\[])+/"
		+ "|`(?:\\\\.|[^`\\\\])*`|\"(?:\\\\.|[^\"\\\\\\n])*\"|'(?:\\\\.|[^'\\\\\\n])*'")
	_yaml = RegEx.create_from_string("\"(?:\\\\.|[^\"\\\\])*\"|'[^']*'|(?:^|(?<=\\s))#[^\\n]*")
	_escape = RegEx.create_from_string("\\\\u\\{([0-9a-fA-F]+)\\}|\\\\u([0-9a-fA-F]{4})|\\\\U([0-9a-fA-F]{6})")


## The characters of the strings of every file under a folder; how many files it read.
func _read(dir: String) -> int:
	var files: Array[String] = []
	_files(dir, files)
	for f in files:
		var text := FileAccess.get_file_as_string(f)
		match f.get_extension():
			"gd":
				for m in _gd.search_all(text):
					if not m.get_string().begins_with("#"):
						_take(m.get_string(), f)
			"ts":
				for m in _ts.search_all(text):
					var s := m.get_string().strip_edges()
					if not s.begins_with("/"):   # a comment, or a regular expression: no one reads it
						_take(s, f)
			"yaml":
				var at := 0
				for m in _yaml.search_all(text):
					if m.get_string().begins_with("#"):
						_take(text.substr(at, m.get_start() - at), f)
						at = m.get_end()
				_take(text.substr(at), f)
			_:
				_take(text, f)
	return files.size()


func _files(dir: String, out: Array[String]) -> void:
	var d := DirAccess.open(dir)
	if d == null:
		return
	for sub in d.get_directories():
		if not sub.begins_with(".") and not sub in ["sources", "node_modules"]:
			_files(dir.path_join(sub), out)
	for f in d.get_files():
		var words := f.get_extension() in ["gd", "json", "ts", "yaml"] or (f.get_extension() == "tscn" and dir.begins_with("res://app"))
		if words:   # a pack's scenes are models, without words
			out.append(dir.path_join(f))


func _take(text: String, file: String) -> void:
	if text.contains("\\"):
		var out := ""
		var at := 0
		for m in _escape.search_all(text):
			var cp := (m.get_string(1) + m.get_string(2) + m.get_string(3)).hex_to_int()
			out += text.substr(at, m.get_start() - at) + (String.chr(cp) if SignChecks.drawn(cp) and cp < 0x110000 else "")
			at = m.get_end()
		text = out + text.substr(at)
	var table: Variant = TABLES.get(file.get_file())
	var ts := TextServerManager.get_primary_interface()
	for i in text.length():
		var cp := text.unicode_at(i)
		if cp < 0x7F or (table != null and (ts.is_valid_letter(cp) or String(table).contains(text[i]))):
			continue
		if not _where.has(cp):
			_where[cp] = file.get_file()
		if i + 1 >= text.length() or text.unicode_at(i + 1) != 0xFE0F:
			_plain[cp] = true


## The scanner itself, on small pieces of code: strings count, comments do not.
func _scanner() -> void:
	var seen := func(lexer: RegEx, code: String, comment: PackedStringArray) -> String:
		var out := ""
		for m in lexer.search_all(code):
			var s := m.get_string().strip_edges()
			if not Array(comment).any(func(c: String) -> bool: return s.begins_with(c)):
				out += s
		return out
	var gd := "var a := \"☰ it's\"  # ★ \"not\" this\nvar b := 'x\\'✓' # ●\nvar c := \"# no comment ↺\"\n## \"▶\"\n"
	check(seen.call(_gd, gd, ["#"]) == "\"☰ it's\"'x\\'✓'\"# no comment ↺\"", "GDScript: strings without comments (%s)" % seen.call(_gd, gd, ["#"]))
	var ts := "const a = `☰ ${b} // in`; // ★ 'no'\nconst r = x.replace(/[\"'`]/g, '✓'); /* ● \" */ const u = \"https://a.b/↺\";\n"
	check(seen.call(_ts, ts, ["//", "/*"]) == "`☰ ${b} // in`/[\"'`]/'✓'\"https://a.b/↺\"", "TypeScript: strings without comments (%s)" % seen.call(_ts, ts, ["//", "/*"]))
	var kept := [_where, _plain]
	_where = {}
	_plain = {}
	_take("\"\\u2630 \\U01F3BE \\u2066 ✏️ ▶\"", "x.gd")
	check(_where.keys().map(func(cp: int) -> String: return String.chr(cp)) == ["☰", "🎾", "✏", "\ufe0f", "▶"] and not _plain.has("✏".unicode_at(0)) and _plain.has("▶".unicode_at(0)),
		"escapes are read, and a picture's mark (%s)" % [_where.keys().map(func(cp: int) -> String: return "U+%04X" % cp)])
	_where = kept[0]
	_plain = kept[1]


## Whether a character stands somewhere as a sign: without a picture's mark after it, and not an emoji that is always a
## picture.
func _is_sign(cp: int) -> bool:
	return _plain.has(cp) and cp < 0x1F000 and not PICTURES.contains(String.chr(cp))


func _latin(cp: int) -> bool:
	return LATIN.any(func(r: Array) -> bool: return cp >= int(r[0]) and cp <= int(r[1]))


## "☰ U+2630 (hud.gd)"
func _named(text: String) -> String:
	var out := PackedStringArray()
	for i in text.length():
		out.append("%s U+%04X (%s)" % [text[i], text.unicode_at(i), _where.get(text.unicode_at(i), "")])
	return ", ".join(out) if not out.is_empty() else "none"
