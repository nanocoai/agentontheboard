extends RefCounted
## Whether every font of the app draws what the app and its people write, on the device that it runs on: each sign of
## the app's own signs font, some emoji, and names in the scripts that work everywhere. test_signs runs it on a
## computer, with the computer's fonts and with a web page's; on_device.gd runs it on a phone, whose own font is the
## base there. "Draws" is Font.has_char: the font or one of its fallbacks has the character, and not only the system,
## which Godot asks last on a phone or a computer and never on a page.

## Names and words in the scripts that every build's base font has: Latin with accents, Greek, Cyrillic.
const NAMES := "Zoë Ñandú Łukasz Győző Şebnem Đặng Þór œuvre Ελένη Άννα Жанна Їжак ґудзик"
## And Hebrew, with its geresh and gershayim (as in "ג׳ורג׳") and its points: in the font of a web page; a computer and
## a phone have it in another font of the system's, which Godot asks.
const HEBREW := "שירה ג׳ורג׳ צה״ל שָׁלוֹם אבגדהוזחטיךכלםמןנסעףפץצקרשת"
## And Arabic (with letters of Persian, Urdu and Kurdish), Devanagari and Thai: a web page has the app's own fonts for
## these (fonts/names), a computer and a phone the system's, which Godot asks.
const OTHERS := "سارة الحدّاد پروین گل ٹیپو شیڕوان ٣ अनीता शर्मा लक्ष्मी ऋषि डॉ॰ स्मिता ४ สมชาย ใจดี น้ำฝน กุ๊กไก่ ๕"
const EMOJI := "😀👋🏽🎾⚽🏆🎒⭐✅⏳☕🇵🇹"

var checks := 0
var failed := 0


func ok(cond: bool, what: String) -> void:
	checks += 1
	if not cond:
		failed += 1
		printerr("FAIL signs: " + what)


## `page`: these are a web page's fonts.
func run(on: String, page := false) -> void:
	var signs := Ui.signs_font() as FontFile
	ok(signs != null, "%s: the app's signs font is in the build" % on)
	if signs == null:
		return
	var fonts := fonts_of_app()
	ok(fonts.size() > 15, "%s: the app's fonts (%d)" % [on, fonts.size()])
	every(on, fonts, signs.get_supported_chars() + NAMES + EMOJI + (HEBREW + OTHERS if page else ""), signs.get_supported_chars())


## Every one of these fonts has every character of `text`, and draws the signs `signs` in its text's colour. One line
## for all the fonts that miss the same.
func every(on: String, fonts: Dictionary, text: String, signs: String, name_of := shown) -> void:
	for what: Array in [["has every character (a box now: %s)", missing.bind(text)], ["draws a sign in its text's colour (a picture now: %s)", as_pictures.bind(signs)]]:
		var by := {}   # what is wrong -> the fonts with it
		for name: String in fonts:
			var wrong: String = (what[1] as Callable).call(fonts[name])
			by[wrong] = (by.get(wrong, PackedStringArray()) as PackedStringArray) + PackedStringArray([name])
		for wrong: String in by:
			ok(wrong.is_empty(), "%s: not each of %d fonts %s: %s" % [on, fonts.size(), String(what[0]) % name_of.call(wrong), ", ".join(by[wrong])])
	print("signs: %s: %d fonts, %d characters, %d signs" % [on, fonts.size(), text.length(), signs.length()])


## The fonts that the app writes with, by name: the UI's at their weights, the spaced ones, one made by name (signs on
## the walls, bubbles, code), Godot's default font after Ui.share_fallbacks, and every font of the theme.
static func fonts_of_app() -> Dictionary:
	var out := {"the UI font": Ui.font(500), "the UI font, rounded and heavy": Ui.font(900, true),
		"the spaced font": Ui.spaced(800, 1), "the cards' spaced font": Ui.spaced(800, 2),
		"a font by name": Ui.named(OfficeDressing.FONTS, 700), "Godot's default font": ThemeDB.fallback_font}
	var t := Ui.theme()
	out["the theme's default font"] = t.default_font
	for type in t.get_font_type_list():
		for item in t.get_font_list(type):
			out["the theme's %s (%s)" % [type, item]] = t.get_font(item, type)
	return out


## The characters of `text` that a font (with its fallbacks) does not have, each once. Spaces and the characters that
## are never drawn (drawn()) are left out.
static func missing(font: Font, text: String) -> String:
	var out := ""
	var seen := {}
	for i in text.length():
		var cp := text.unicode_at(i)
		if seen.has(cp) or not drawn(cp):
			continue
		seen[cp] = true
		if not font.has_char(cp):
			out += String.chr(cp)
	return out


## The characters of `text` that the colour emoji font draws in this font's text: the first of its fonts that has them.
static func as_pictures(font: Font, text: String) -> String:
	var ts := TextServerManager.get_primary_interface()
	var emoji := Ui.emoji_font().get_rids()
	var out := ""
	for i in text.length():
		for rid: RID in font.get_rids():
			if ts.font_has_char(rid, text.unicode_at(i)):
				out += text[i] if emoji.has(rid) else ""
				break
	return out


## Whether a character shows anything: not a control character, not one that only shapes the text around it (a joiner,
## a direction mark or isolate, a picture's mark, a tag), not a filler that is blank in every font, and not one of the
## private use area, which the app puts into a text as its own marks and takes out again (the board's Markdown).
static func drawn(cp: int) -> bool:
	if cp <= 0x20 or (cp >= 0x7F and cp <= 0xA0) or cp in [0xAD, 0x61C, 0xFEFF, 0x115F, 0x1160, 0x2800, 0x3000, 0x3164, 0xFFA0]:
		return false
	return not ((cp >= 0x200B and cp <= 0x200F) or (cp >= 0x2028 and cp <= 0x202E) or (cp >= 0x2060 and cp <= 0x206F)
		or (cp >= 0xFE00 and cp <= 0xFE0F) or (cp >= 0xD800 and cp <= 0xF8FF) or cp >= 0xE0000 or (cp & 0xFFFE) == 0xFFFE)


## "☰ U+2630, ★ U+2605"
static func shown(text: String) -> String:
	var out := PackedStringArray()
	for i in text.length():
		out.append("%s U+%04X" % [text[i], text.unicode_at(i)])
	return ", ".join(out) if not out.is_empty() else "none"
