class_name Ui
extends RefCounted
## The app's look, shared by the HUD, the menu and the panels: colours, fonts, one Theme with named variations
## (set a control's theme_type_variation) and small builders. The palette follows the web office: dark ink glass,
## mint for "yours" and "go", amber and gold for coins, red for "late". Sizes are in the 1600 x 900 design canvas
## (the project stretches canvas items), so they look the same in any window.
##
## Fonts: the system's own (San Francisco on Apple systems, read from the system's font files, never shipped; the
## platform's UI font elsewhere; on a web page, which reaches no system font, Godot's own), then the app's:
## the signs that the app draws in its text's colour (fonts/signs, in every build: ☰ ● ★ ✓ ↺ and the arrows are in few
## systems' fonts and not in Godot's), on a page the letters of Arabic, Devanagari and Thai for people's names
## (fonts/names), and colour emoji (the system's on a computer, the app's own on a phone and on a page: fonts/emoji,
## Noto Color Emoji). All are under the SIL Open Font License. Every font that the app makes by name is made by
## named(), which gives it all of them: a font without them draws boxes on a page (test_signs).

const INK := Color("0a0f1e")
const MINT := Color("5ff5d2")
const CYAN := Color("3dd6ff")
const AMBER := Color("ffc83d")
const GOLD := Color("ffd166")
const RED := Color("ff4d6d")
const PINK := Color("ff3d7f")
const VIOLET := Color("b388ff")
const TEXT := Color("eafffa")
const BODY := Color("d7e0f2")
const MUTED := Color("8fa3c7")
const DIM := Color("6f80a0")
const LINK := Color("8fd3ff")
const BUTTON := Color("25304d")
const GLASS := Color(0.047, 0.071, 0.133, 0.86)
const SHEET := Color("0f1730")
const FIELD := Color("0b1124")
const ON_MINT := Color("06221d")
const ON_AMBER := Color("14161f")
const UP := Color("2fd39a")
const RARITY := {"common": Color("9aa6c7"), "rare": Color("3dd6ff"), "epic": Color("b388ff"),
	"legendary": Color("ffc83d"), "unique": Color("ff3d7f")}

const _APPLE_FONTS := {false: "/System/Library/Fonts/SFNS.ttf", true: "/System/Library/Fonts/SFNSRounded.ttf"}
const _FAMILIES := [".AppleSystemUIFont", "Segoe UI", "Roboto", "Noto Sans", "Helvetica Neue", "sans-serif"]
const _EMOJI := ["Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"]
const _APPLE_EMOJI := "/System/Library/Fonts/Apple Color Emoji.ttc"
const BUNDLED_EMOJI := "res://fonts/emoji/NotoColorEmoji.ttf"   ## phones and web (the desktop exports leave it out)
const BUNDLED_SIGNS := "res://fonts/signs/AppSigns.ttf"         ## every build
const BUNDLED_NAMES := ["res://fonts/names/Arabic.ttf", "res://fonts/names/Devanagari.ttf", "res://fonts/names/Thai.ttf"]   ## the web

static var _fonts := {}
static var _bases := {}
static var _theme: Theme
static var phone := false   ## the phone layout's sizes are on (Layout)
static var system_fonts := true   ## false: no font of the system's, as on a web page (tests; the fonts made before stay)


# --- fonts -------------------------------------------------------------------------------------------------------

## The UI font at this weight (100..900). rounded: the game's own words (buttons, chips, titles, numbers).
static func font(weight := 500, rounded := false) -> Font:
	var key := "%d%s" % [weight, "r" if rounded else ""]
	if _fonts.has(key):
		return _fonts[key]
	var base := _base_font(rounded)
	var f: Font
	if base is FontFile:
		var v := FontVariation.new()
		v.base_font = base
		v.variation_opentype = {_wght(): weight}
		f = v
	else:
		var s := named(_FAMILIES, weight)
		s.antialiasing = TextServer.FONT_ANTIALIASING_GRAY
		f = s
	_fonts[key] = f
	return f


## A font of the system's: the first of these names that it has, at this weight (Godot's own font when it has none, as
## on a web page), with the app's fonts after it.
static func named(names: Array, weight := 400) -> SystemFont:
	var s := SystemFont.new()
	if system_fonts:
		s.font_names = PackedStringArray(names)
	s.font_weight = weight
	s.fallbacks = fallbacks()
	return s


## A font with extra space between letters (small capitals-like captions).
static func spaced(weight: int, extra: int) -> Font:
	var key := "s%d:%d" % [weight, extra]
	if not _fonts.has(key):
		var base := _base_font(false)
		var v := FontVariation.new()
		v.base_font = base
		if base is FontFile:
			v.variation_opentype = {_wght(): weight}
		v.spacing_glyph = extra
		_fonts[key] = v
	return _fonts[key]


static func _base_font(rounded: bool) -> Font:
	if _bases.has(rounded):
		return _bases[rounded]
	var out: Font = null
	var path: String = _APPLE_FONTS[rounded]
	if system_fonts and OS.get_name() in ["macOS", "iOS"] and FileAccess.file_exists(path):
		var ff := FontFile.new()
		if ff.load_dynamic_font(path) == OK:
			ff.antialiasing = TextServer.FONT_ANTIALIASING_GRAY
			ff.hinting = TextServer.HINTING_LIGHT
			ff.fallbacks = fallbacks()
			out = ff
	if out == null:
		out = named(_FAMILIES)
	_bases[rounded] = out
	return out


## What each of the app's fonts asks when it has not got a character: the signs first, so that a sign that is also an
## emoji (▶ ↗ ↩ ♥) shows in its text's colour, as the system's fonts draw it; a picture's own mark (U+FE0F, "✏️") still
## makes it one.
static func fallbacks(include_default := true) -> Array[Font]:
	var out: Array[Font] = [signs_font()]
	out.append_array(names_fonts())
	out.append(emoji_font())
	# The app ships Godot's Open Sans with the full Hebrew alphabet. Always try it
	# before asking a device for a language font it may not have installed.
	if include_default and system_fonts and not OS.has_feature("web") and ThemeDB.fallback_font != null:
		out.append(ThemeDB.fallback_font)
	return out


## The app's text signs (fonts/signs/README.md): one for the whole app.
static func signs_font() -> Font:
	if not _bases.has("signs"):
		_bases["signs"] = load(BUNDLED_SIGNS) as Font
	return _bases["signs"]


## The letters of Arabic, Devanagari and Thai (fonts/names/README.md), for people's names on a web page. Phones and
## computers have their systems' fonts for these, and their builds leave the app's out.
static func names_fonts() -> Array[Font]:
	var out: Array[Font] = []
	if OS.has_feature("web") or not system_fonts:
		for path: String in BUNDLED_NAMES:
			out.append(load(path) as Font)   # loaded once: the fonts that ask them hold them
	return out


## Colour emoji: on a computer the system's (on Apple systems its emoji file, which sits on the text's line; looked
## up by name it sits too high; elsewhere the platform's emoji font by name); on a phone the app's own (emoji_source).
## One for the whole app: every font takes this one among its fallbacks (share_fallbacks() gives it to Godot's default
## font too). Godot reads a font file whole into memory, and Apple's emoji file is about 190 MB: a font without it
## falls back to the system, which reads the file again.
static func emoji_font() -> Font:
	if not _bases.has("emoji"):
		_bases["emoji"] = load_emoji(emoji_source())
	return _bases["emoji"]


## Where the colour emoji come from: "bundled" on phones, in the web build and with --phone, else "system".
## --emoji=bundled|system picks one for a run. Phones use the app's own Noto Color Emoji (about 10 MB, decision 39):
## an iPhone's emoji file is about 190 MB in memory, and an Android phone's differs by maker. A web page reaches no
## system font at all (decision 88).
static func emoji_source() -> String:
	var a := Bench.parse_user_args()
	var want := String(a.get("emoji", ""))
	if want in ["bundled", "system"]:
		return want
	return "bundled" if OS.has_feature("mobile") or OS.has_feature("web") or a.has("phone") else "system"


## The emoji font from this source; the system's when the app's own is not in this build (a desktop export).
static func load_emoji(source: String) -> Font:
	if source == "bundled" and ResourceLoader.exists(BUNDLED_EMOJI):
		var f := load(BUNDLED_EMOJI) as Font
		if f != null:
			return f
	if OS.get_name() in ["macOS", "iOS"] and FileAccess.file_exists(_APPLE_EMOJI):
		var ff := FontFile.new()
		if ff.load_dynamic_font(_APPLE_EMOJI) == OK:
			return ff
	var s := SystemFont.new()
	s.font_names = PackedStringArray(_EMOJI)
	return s


## The 2D texture filter for the emoji font: the app's own draws one large picture per emoji (109 pixels), so it
## needs mipmaps to stay smooth at text sizes; the system's draws each size afresh.
static func emoji_filter() -> Viewport.DefaultCanvasItemTextureFilter:
	if emoji_font() is FontFile and (emoji_font() as FontFile).resource_path == BUNDLED_EMOJI:
		return Viewport.DEFAULT_CANVAS_ITEM_TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	return ProjectSettings.get_setting("rendering/textures/canvas_textures/default_texture_filter", 1) \
		as Viewport.DefaultCanvasItemTextureFilter


## The OpenType weight axis as a tag number (variation keys given as text are not applied).
static func _wght() -> int:
	return TextServerManager.get_primary_interface().name_to_tag("wght")


## Gives Godot's default font (the one a Label3D or a control without a theme uses) the app's fonts as its fallbacks,
## so it has the signs and its emoji do not load the system's emoji file a second time.
## Call once, at start.
static func share_fallbacks() -> void:
	var df := ThemeDB.fallback_font
	if df == null:
		return
	var list := df.fallbacks.duplicate()
	for f in fallbacks(false):  # never make the default font a fallback of itself
		if f != null and not list.has(f):
			list.append(f)
	df.fallbacks = list


## For a text drawn by hand (draw_string): the longest start of it that fits in `max_w` px with an ellipsis after it, cut
## after a whole character (an emoji with its joiners, a letter with its accents) and without the spaces before the
## ellipsis; just the ellipsis where not even one character fits.
static func cut(text: String, f: Font, px: int, max_w: float) -> String:
	var ends := TextServerManager.get_primary_interface().string_get_character_breaks(text, "")
	var lo := 0   # characters that fit (a count of `ends`)
	var hi := ends.size()
	while lo < hi:
		var mid := int((lo + hi + 1) / 2.0)
		if f.get_string_size(text.left(ends[mid - 1]).strip_edges(false, true) + "…", HORIZONTAL_ALIGNMENT_LEFT, -1, px).x <= max_w:
			lo = mid
		else:
			hi = mid - 1
	return (text.left(ends[lo - 1]).strip_edges(false, true) if lo > 0 else "") + "…"


# --- the theme ---------------------------------------------------------------------------------------------------

## The one Theme of the app's 2D parts. Variations: PanelContainer Glass, Sheet, Pill, Row, RowHot, Tile, Card;
## Label Title, Heading, Caption, Muted, Small, Coins, Big, MintLabel, RedLabel; Button Mint, Amber, Ghost, Ok, Bad, Flat,
## Tab, Close, Chip, Link, Pink.
static func theme() -> Theme:
	if _theme != null:
		return _theme
	var t := Theme.new()
	t.default_font = font(500)
	t.default_font_size = 14

	# panels
	_panel(t, "PanelContainer", box(Color(0, 0, 0, 0), 0))
	_variation(t, "Glass", "PanelContainer")
	_panel(t, "Glass", box(GLASS, 16, Color(MINT, 0.22), 1, Vector4(12, 10, 12, 10), 26))
	_variation(t, "Sheet", "PanelContainer")
	_panel(t, "Sheet", box(SHEET, 18, Color(MINT, 0.3), 1, Vector4(22, 18, 22, 18), 40))
	_variation(t, "Pill", "PanelContainer")
	_panel(t, "Pill", box(Color(0.039, 0.059, 0.118, 0.86), 99, Color(1, 1, 1, 0.12), 1, Vector4(11, 4, 11, 5), 10))
	_variation(t, "Row", "PanelContainer")
	_panel(t, "Row", box(Color(1, 1, 1, 0.045), 10, Color(0, 0, 0, 0), 0, Vector4(10, 7, 10, 7)))
	_variation(t, "RowHot", "PanelContainer")
	_panel(t, "RowHot", box(Color(GOLD, 0.07), 10, Color(GOLD, 0.24), 1, Vector4(10, 7, 10, 7)))
	_variation(t, "Tile", "PanelContainer")
	_panel(t, "Tile", box(Color("16213f"), 12, Color(1, 1, 1, 0.06), 1, Vector4(12, 9, 12, 9)))
	_variation(t, "Card", "PanelContainer")
	_panel(t, "Card", box(Color("131d3a"), 14, Color(1, 1, 1, 0.08), 1, Vector4(12, 10, 12, 10)))

	# labels
	t.set_color("font_color", "Label", BODY)
	t.set_color("font_shadow_color", "Label", Color(0, 0, 0, 0))
	_label(t, "Title", font(800, true), 21, Color.WHITE)
	_label(t, "Heading", font(800, true), 15, Color.WHITE)
	_label(t, "Caption", spaced(800, 1), 11, MUTED)
	_label(t, "Muted", font(500), 13, MUTED)
	_label(t, "Small", font(600), 11, DIM)
	_label(t, "Coins", font(800, true), 14, GOLD)
	_label(t, "Big", font(900, true), 30, Color.WHITE)
	_label(t, "MintLabel", font(700, true), 13, MINT)
	_label(t, "RedLabel", font(700), 13, Color("ff6b81"))

	# buttons
	t.set_font("font", "Button", font(700, true))
	t.set_font_size("font_size", "Button", 14)
	_button(t, "Button", BUTTON, Color.WHITE, 12, Color(1, 1, 1, 0.1))
	_button(t, "Amber", AMBER, ON_AMBER, 12)
	_button(t, "Ghost", Color(0, 0, 0, 0), BODY, 999, Color(1, 1, 1, 0.2))
	_button(t, "Ok", Color("1f8f6a"), Color.WHITE, 999, MINT)
	_button(t, "Bad", Color("8f2f45"), Color.WHITE, 999, Color("ff8aa3"))
	_button(t, "Chip", Color(MINT, 0.14), TEXT, 999, Color(MINT, 0.45), Vector4(10, 3, 10, 4))
	_button(t, "Flat", Color(0, 0, 0, 0), BODY, 10, Color(0, 0, 0, 0), Vector4(8, 6, 8, 6))
	t.set_stylebox("hover", "Flat", box(Color(MINT, 0.1), 10, Color(0, 0, 0, 0), 0, Vector4(8, 6, 8, 6)))
	t.set_stylebox("pressed", "Flat", box(Color(MINT, 0.18), 10, Color(0, 0, 0, 0), 0, Vector4(8, 6, 8, 6)))
	_button(t, "Tab", Color(0, 0, 0, 0), Color("cfd8ea"), 11, Color(0, 0, 0, 0), Vector4(13, 7, 13, 7))
	t.set_stylebox("pressed", "Tab", box(MINT, 11, Color(0, 0, 0, 0), 0, Vector4(13, 7, 13, 7)))
	t.set_stylebox("hover_pressed", "Tab", box(MINT, 11, Color(0, 0, 0, 0), 0, Vector4(13, 7, 13, 7)))
	t.set_color("font_pressed_color", "Tab", ON_MINT)
	t.set_color("font_hover_pressed_color", "Tab", ON_MINT)
	# a tighter tab for long rows (the shop)
	var tight := Vector4(9, 6, 9, 6)
	_button(t, "TabTight", Color(0, 0, 0, 0), Color("cfd8ea"), 11, Color(0, 0, 0, 0), tight)
	t.set_stylebox("pressed", "TabTight", box(MINT, 11, Color(0, 0, 0, 0), 0, tight))
	t.set_stylebox("hover_pressed", "TabTight", box(MINT, 11, Color(0, 0, 0, 0), 0, tight))
	t.set_color("font_pressed_color", "TabTight", ON_MINT)
	t.set_color("font_hover_pressed_color", "TabTight", ON_MINT)
	_button(t, "Close", Color(0, 0, 0, 0), MUTED, 99, Color(0, 0, 0, 0), Vector4(8, 2, 8, 4))
	t.set_font_size("font_size", "Close", 22)
	t.set_stylebox("hover", "Close", box(Color(1, 1, 1, 0.08), 99, Color(0, 0, 0, 0), 0, Vector4(8, 2, 8, 4)))
	_button(t, "Link", Color(0, 0, 0, 0), LINK, 6, Color(0, 0, 0, 0), Vector4(2, 1, 2, 1))
	t.set_stylebox("hover", "Link", box(Color(LINK, 0.1), 6, Color(0, 0, 0, 0), 0, Vector4(2, 1, 2, 1)))
	_gradient_button(t, "Mint", MINT, CYAN, ON_MINT, Color(MINT, 0.35))
	_gradient_button(t, "Pink", Color("ff7eb6"), Color("ffb36b"), Color("2a0a18"), Color(Color("ff7eb6"), 0.4))

	# fields
	for type: String in ["LineEdit", "TextEdit"]:
		t.set_stylebox("normal", type, box(FIELD, 10, Color(MINT, 0.35), 1, Vector4(10, 8, 10, 8)))
		t.set_stylebox("focus", type, box(Color(0, 0, 0, 0), 10, Color(MINT, 0.85), 2, Vector4(10, 8, 10, 8)))
		t.set_stylebox("read_only", type, box(FIELD, 10, Color(1, 1, 1, 0.1), 1, Vector4(10, 8, 10, 8)))
		t.set_color("font_color", type, Color.WHITE)
		t.set_color("font_placeholder_color", type, DIM)
		t.set_color("caret_color", type, MINT)
		t.set_color("selection_color", type, Color(MINT, 0.3))
		t.set_font_size("font_size", type, 14)

	# scroll bars: thin, quiet
	for type: String in ["VScrollBar", "HScrollBar"]:
		var track := StyleBoxEmpty.new()
		track.set_content_margin_all(2)
		t.set_stylebox("scroll", type, track)
		t.set_stylebox("scroll_focus", type, track)
		for state: String in ["grabber", "grabber_highlight", "grabber_pressed"]:
			var a := {"grabber": 0.16, "grabber_highlight": 0.26, "grabber_pressed": 0.34}[state] as float
			t.set_stylebox(state, type, box(Color(1, 1, 1, a), 4, Color(0, 0, 0, 0), 0, Vector4(3, 3, 3, 3)))

	# progress (XP)
	var bar_bg := box(Color("1b2547"), 9, Color(0, 0, 0, 0), 0)
	t.set_stylebox("background", "ProgressBar", bar_bg)
	var fill := GradientBox.new()
	fill.from = MINT
	fill.to = CYAN
	fill.radius = 9
	t.set_stylebox("fill", "ProgressBar", fill)
	t.set_constant("outline_size", "ProgressBar", 0)
	t.set_font_size("font_size", "ProgressBar", 1)
	t.set_color("font_color", "ProgressBar", Color(0, 0, 0, 0))

	# tooltips
	t.set_stylebox("panel", "TooltipPanel", box(SHEET, 10, Color(MINT, 0.35), 1, Vector4(10, 6, 10, 7), 14))
	t.set_color("font_color", "TooltipLabel", BODY)
	t.set_font_size("font_size", "TooltipLabel", 13)

	# separators
	var line := StyleBoxLine.new()
	line.color = Color(1, 1, 1, 0.08)
	line.thickness = 1
	t.set_stylebox("separator", "HSeparator", line)
	t.set_constant("separation", "HSeparator", 10)

	t.set_color("default_color", "RichTextLabel", BODY)
	t.set_font("normal_font", "RichTextLabel", font(500))
	t.set_font("bold_font", "RichTextLabel", font(750))
	t.set_font_size("normal_font_size", "RichTextLabel", 14)
	t.set_font_size("bold_font_size", "RichTextLabel", 14)
	_theme = t
	return t


## A flat rounded box. margins: left, top, right, bottom content margins. shadow: blur size (0 = none).
static func box(bg: Color, radius: int, border := Color(0, 0, 0, 0), border_w := 0,
		margins := Vector4(0, 0, 0, 0), shadow := 0) -> StyleBoxFlat:
	var b := StyleBoxFlat.new()
	b.bg_color = bg
	b.set_corner_radius_all(radius)
	b.border_color = border
	b.set_border_width_all(border_w)
	b.content_margin_left = margins.x
	b.content_margin_top = margins.y
	b.content_margin_right = margins.z
	b.content_margin_bottom = margins.w
	b.anti_aliasing = true
	b.corner_detail = 10
	if shadow > 0:
		b.shadow_color = Color(0, 0, 0, 0.42)
		b.shadow_size = shadow
		b.shadow_offset = Vector2(0, shadow * 0.3)
	return b


static func _variation(t: Theme, name: String, base: String) -> void:
	t.set_type_variation(name, base)


static func _panel(t: Theme, type: String, sb: StyleBox) -> void:
	t.set_stylebox("panel", type, sb)


static func _label(t: Theme, name: String, f: Font, size: int, colour: Color) -> void:
	_variation(t, name, "Label")
	t.set_font("font", name, f)
	t.set_font_size("font_size", name, size)
	t.set_color("font_color", name, colour)


static func _button(t: Theme, type: String, bg: Color, fg: Color, radius: int, border := Color(0, 0, 0, 0),
		m := Vector4(14, 8, 14, 9)) -> void:
	if type != "Button":
		_variation(t, type, "Button")
	var bw := 1 if border.a > 0.0 else 0
	t.set_stylebox("normal", type, box(bg, radius, border, bw, m))
	var hover := bg.lightened(0.12) if bg.a > 0.0 else Color(1, 1, 1, 0.06)
	t.set_stylebox("hover", type, box(hover, radius, border.lightened(0.2) if bw else border, bw, m))
	t.set_stylebox("pressed", type, box(bg.darkened(0.12) if bg.a > 0.0 else Color(1, 1, 1, 0.1), radius, border, bw, m))
	t.set_stylebox("hover_pressed", type, box(bg.darkened(0.06) if bg.a > 0.0 else Color(1, 1, 1, 0.12), radius, border, bw, m))
	t.set_stylebox("disabled", type, box(Color(bg, bg.a * 0.45), radius, Color(border, border.a * 0.5), bw, m))
	t.set_stylebox("focus", type, box(Color(0, 0, 0, 0), radius, Color(MINT, 0.9), 2, m))
	for k: String in ["font_color", "font_hover_color", "font_focus_color", "font_pressed_color", "font_hover_pressed_color"]:
		t.set_color(k, type, fg)
	t.set_color("font_disabled_color", type, Color(fg, 0.5))
	t.set_constant("h_separation", type, 6)


static func _gradient_button(t: Theme, type: String, a: Color, b: Color, fg: Color, glow: Color) -> void:
	_button(t, type, a, fg, 12)
	var states := {"normal": [a, b, 0.0], "hover": [a.lightened(0.1), b.lightened(0.1), 0.0],
		"pressed": [a.darkened(0.1), b.darkened(0.1), 0.0], "hover_pressed": [a.darkened(0.05), b.darkened(0.05), 0.0],
		"disabled": [Color(a, 0.45), Color(b, 0.45), 0.0]}
	for state: String in states:
		var g := GradientBox.new()
		g.from = states[state][0]
		g.to = states[state][1]
		g.radius = 12
		g.content_margin_left = 16
		g.content_margin_right = 16
		g.content_margin_top = 9
		g.content_margin_bottom = 10
		if state in ["normal", "hover"]:
			g.shadow_color = glow
			g.shadow_size = 12
			g.shadow_offset = Vector2(0, 3)
		t.set_stylebox(state, type, g)


## The phone layout's sizes (Layout): text a point bigger, fields at 16 points (a phone zooms into smaller ones, as
## the web's), and buttons at least 44 points tall. It changes the one theme in place, so every open part follows;
## off again gives the desktop sizes back.
static func set_phone(on: bool) -> void:
	var t := theme()
	if on == phone:
		return
	phone = on
	t.default_font_size = 15 if on else 14
	t.set_font_size("font_size", "Button", 15 if on else 14)
	for type: String in ["LineEdit", "TextEdit"]:
		t.set_font_size("font_size", type, 16 if on else 14)
	t.set_font_size("normal_font_size", "RichTextLabel", 15 if on else 14)
	t.set_font_size("bold_font_size", "RichTextLabel", 15 if on else 14)
	for type: String in ["Button", "Amber", "Ghost", "Ok", "Bad", "Mint", "Pink", "Tab", "TabTight", "Chip"]:
		for state: String in ["normal", "hover", "pressed", "hover_pressed", "disabled", "focus"]:
			if not t.has_stylebox(state, type):
				continue
			var sb := t.get_stylebox(state, type)
			if not sb.has_meta("desk_margins"):
				sb.set_meta("desk_margins", Vector2(sb.content_margin_top, sb.content_margin_bottom))
			var m: Vector2 = sb.get_meta("desk_margins")
			var grow := maxf(0.0, (13.0 if type != "Chip" else 9.0) - m.x) if on else 0.0
			sb.content_margin_top = m.x + grow
			sb.content_margin_bottom = m.y + grow


# --- builders ----------------------------------------------------------------------------------------------------

static func label(text: String, variation := "", wrap := false) -> Label:
	var l := Label.new()
	l.text = text
	l.theme_type_variation = variation
	if wrap:
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.custom_minimum_size.x = 40
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


static func button(text: String, variation := "", pressed: Callable = Callable()) -> Button:
	var b := Button.new()
	b.text = text
	b.theme_type_variation = variation
	b.focus_mode = Control.FOCUS_NONE
	b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	if pressed.is_valid():
		b.pressed.connect(pressed)
	return b


## Gives a button boxes of its own, in every state: `lit` under the pointer and while it is pressed, else `calm`. A
## state without one keeps the theme's box and its margins, and Godot leaves out each letter that does not fit between
## a state's margins: the menu button was an empty square under the pointer (tests/test_buttons.gd).
static func boxes(b: Button, calm: StyleBox, lit: StyleBox) -> void:
	for st: String in ["normal", "focus"]:
		b.add_theme_stylebox_override(st, calm)
	for st: String in ["hover", "pressed", "hover_pressed"]:
		b.add_theme_stylebox_override(st, lit)


static func panel(variation: String, child: Control = null) -> PanelContainer:
	var p := PanelContainer.new()
	p.theme_type_variation = variation
	if child != null:
		p.add_child(child)
	return p


static func vbox(sep := 6) -> VBoxContainer:
	var b := VBoxContainer.new()
	b.add_theme_constant_override("separation", sep)
	return b


static func hbox(sep := 6) -> HBoxContainer:
	var b := HBoxContainer.new()
	b.add_theme_constant_override("separation", sep)
	return b


static func spacer() -> Control:
	var c := Control.new()
	c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return c


static func xp_bar(progress: float, height := 8.0) -> ProgressBar:
	var b := ProgressBar.new()
	b.min_value = 0.0
	b.max_value = 1.0
	b.step = 0.0
	b.value = clampf(progress, 0.0, 1.0)
	b.show_percentage = false
	b.custom_minimum_size = Vector2(0, height)
	b.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return b


# --- words and numbers ---------------------------------------------------------------------------------------------

## 1234567 -> "1,234,567".
static func number(n: int) -> String:
	var s := str(absi(n))
	var out := ""
	while s.length() > 3:
		out = "," + s.right(3) + out
		s = s.left(s.length() - 3)
	return ("-" if n < 0 else "") + s + out


## "🪙 1,234" (the office's own coin symbol when it names one).
static func coins(n: int) -> String:
	return "%s %s" % [coin_symbol(), number(n)]


## The symbol as it stands in a sentence and beside a number (a right-to-left one isolated: WorldWords.word_in).
static func coin_symbol() -> String:
	var feed := (Engine.get_main_loop() as SceneTree).root.get_node_or_null("Feed")
	var c: Dictionary = (feed.office() as Dictionary).get("currency", {}) if feed != null else {}
	return WorldWords.word_in(String(c.get("symbol", ""))) if not String(c.get("symbol", "")).is_empty() else "🪙"


## A signed amount: "+12", "-5".
static func signed(n: int) -> String:
	return ("+" if n > 0 else "") + number(n)


## How long ago, short: "now", "5 min", "3 h", "2 d".
static func ago(seconds: float) -> String:
	if seconds < 60.0:
		return Hebrew.say("now")
	if seconds < 3600.0:
		return Hebrew.say("%d min") % int(seconds / 60.0)
	if seconds < 86400.0 * 2.0:
		return Hebrew.say("%d h") % int(seconds / 3600.0)
	return Hebrew.say("%d d") % int(seconds / 86400.0)


## How long ago, as a sentence says it: "just now", "5 min ago", "3 h ago". ago() says "now" under a minute, so a text
## never puts an "ago" of its own behind it ("joined now ago").
static func ago_text(seconds: float) -> String:
	return Hebrew.say("just now") if seconds < 60.0 else Hebrew.pick("%s ago", "לפני %s") % ago(seconds)


static func first_name(p: Dictionary) -> String:
	var n := String(p.get("name", p.get("id", "Someone")))
	return n.get_slice(" ", 0) if not n.is_empty() else "Someone"


## A person's colour: their avatar's colour, or one picked from their id.
static func colour_of(p: Dictionary) -> Color:
	var c := String((p.get("avatar", {}) as Dictionary).get("colour", ""))
	if c.is_valid_html_color():
		return Color(c)
	var h := String(p.get("id", "")).hash()
	return Color.from_hsv(float(h % 360) / 360.0, 0.55, 0.95)
