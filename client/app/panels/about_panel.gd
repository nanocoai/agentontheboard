class_name AboutPanel
extends Sheet
## About Agent Office: the app's version and licence (Apache-2.0, res://LICENSE), the content packs in use with their
## licences (each pack's pack.json "license", and its notice file), the app's own fonts (its signs, in every build, the
## letters for names in the web build, and the colour emoji when the app draws its own: phones and the web; all SIL Open
## Font License 1.1), on Android the libraries of the app's Android plugin
## (res://licenses/android.txt), and Godot Engine with its third-party parts and their licences
## (Engine.get_license_text, get_copyright_info, get_license_info). Each licence text opens in the panel,
## with the lines of a paragraph joined so it reads well on a narrow screen.

const PackIndex := preload("res://app/office/pack_index.gd")
const APP_LICENCE := "res://LICENSE"
const ANDROID_LICENCES := "res://licenses/android.txt"   ## the Android plugin's libraries (Android builds)
const SIGNS_LICENCE := "res://fonts/signs/OFL.txt"
const NAMES_LICENCE := "res://fonts/names/OFL.txt"
const EMOJI_LICENCE := "res://fonts/emoji/OFL.txt"
const EMOJI_COPYRIGHT := "© 2022 Google Inc."
const GODOT := "Godot Engine"

var _page := ""          ## "" the list, "text" one licence text, "parts" Godot's third-party parts
var _back := ""          ## the page a licence text goes back to
var _text_title := ""
var _text := ""
var _markdown := false


func _init() -> void:
	place = Place.CENTER
	width = 600.0
	title = "About Agent Office"


## Opens on a page (--panel=about:<page>, for pictures): "parts" (Godot's third-party parts) or "app" (the app's
## licence text).
func setup(arg: String) -> void:
	if arg == "parts":
		_page = "parts"
	elif arg == "app":
		_text_title = "Agent Office licence"
		_text = _file_text(APP_LICENCE)
		_page = "text"


func build() -> void:
	match _page:
		"text":
			_build_text()
		"parts":
			_build_parts()
		_:
			_build_list()


func _build_list() -> void:
	set_titles("About Agent Office", "Version %s · made with Godot %s" % [app_version(), godot_version()])
	body.add_child(Sheet.caption("Agent Office"))
	_entry("Agent Office %s" % app_version(), "Apache License 2.0 · © Agent Office contributors", "Read the licence",
		func() -> void: _open_text("Agent Office licence", _file_text(APP_LICENCE)))
	body.add_child(Sheet.caption("Content packs"))
	for p: Dictionary in packs_in_use():
		var notice := String(p["notice"])
		var name := String(p["name"]) + ("  %s" % p["version"] if not String(p["version"]).is_empty() else "")
		_entry(name, "Licence: " + licence_words(p["license"]), "Read the notice" if not notice.is_empty() else "",
			func() -> void: _open_text(String(p["name"]), _file_text(notice), notice.get_extension() == "md"))
	body.add_child(Sheet.caption("Fonts"))
	for f: Dictionary in [signs_entry(), names_entry(), emoji_entry(Ui.emoji_source())]:
		if not f.is_empty():
			_entry(String(f["name"]), String(f["words"]), "Read the licence",
				func() -> void: _open_text(String(f["name"]), String(f["text"])))
	if PhoneKit.kit().has_plugin():   # Android: the app's plugin and its libraries
		body.add_child(Sheet.caption("Android"))
		_entry("Android libraries", "AndroidX, Kotlin and others · Apache 2.0, BSD 3-Clause, MIT", "Read the licences",
			func() -> void: _open_text("Android libraries", _file_text(ANDROID_LICENCES)))
	body.add_child(Sheet.caption(GODOT))
	_entry(GODOT, "MIT licence · " + godot_copyright(), "Read the licence",
		func() -> void: _open_text("Godot Engine licence", Engine.get_license_text()))
	_entry("Third-party parts of Godot", "%d parts, each with its own licence" % third_party_parts().size(), "See them",
		func() -> void: _go("parts"))


func _build_text() -> void:
	set_titles(_text_title, "")
	head.add_child(_back_button(_back))
	body.add_child(rich(readable(_text, _markdown) if not _text.is_empty() else "This text is not in this build."))


func _build_parts() -> void:
	set_titles("Third-party parts of Godot", "Godot Engine is built with these parts. Each keeps its own licence.")
	head.add_child(_back_button(""))
	body.add_child(Sheet.caption("Licence texts"))
	var flow := HFlowContainer.new()
	flow.add_theme_constant_override("h_separation", 6)
	flow.add_theme_constant_override("v_separation", 6)
	var info := Engine.get_license_info()
	for k: String in info:
		flow.add_child(Ui.button(k, "Chip", func() -> void:
			_open_text(k, String(info[k]), false, "parts")))
	body.add_child(flow)
	body.add_child(Sheet.caption("The parts"))
	body.add_child(rich(parts_text()))


## One line of the list: a name, a line of licence words under it and, when there is a text to read, a button.
func _entry(name: String, words: String, button: String, open: Callable) -> void:
	var v := Ui.vbox(2)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var n := Ui.label(name, "Heading", true)
	n.add_theme_font_size_override("font_size", 14)
	v.add_child(n)
	v.add_child(Ui.label(words, "Small", true))
	var parts: Array = [v]
	if not button.is_empty():
		var b := Ui.button(button, "Chip", open)
		b.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		parts.append(b)
	body.add_child(Sheet.row(parts))


func _back_button(to: String) -> Button:
	var b := Ui.button("‹ Back", "Chip", func() -> void: _go(to))
	b.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	return b


func _open_text(t: String, text: String, markdown := false, back := "") -> void:
	_text_title = t
	_text = text
	_markdown = markdown
	_back = back
	_go("text")


func _go(page: String) -> void:
	_page = page
	rebuild()
	if _scroll != null:
		_scroll.scroll_vertical = 0


static func _file_text(path: String) -> String:
	return FileAccess.get_file_as_string(path) if not path.is_empty() and FileAccess.file_exists(path) else ""


static func app_version() -> String:
	return String(ProjectSettings.get_setting("application/config/version", ""))


static func godot_version() -> String:
	var v := Engine.get_version_info()
	return "%d.%d.%d" % [int(v.get("major", 0)), int(v.get("minor", 0)), int(v.get("patch", 0))]


## Godot's own copyright lines, from the engine (its first entry in get_copyright_info).
static func godot_copyright() -> String:
	for c: Dictionary in Engine.get_copyright_info():
		if String(c.get("name", "")) == GODOT:
			var lines := PackedStringArray()
			for part: Dictionary in c.get("parts", []):
				for cr: String in part.get("copyright", []):
					if not lines.has("© " + cr):
						lines.append("© " + cr)
			return "; ".join(lines)
	return "© Godot Engine contributors"


## The engine's third-party parts (every entry of get_copyright_info but Godot itself): [{name, copyright, licences}].
static func third_party_parts() -> Array:
	var out := []
	for c: Dictionary in Engine.get_copyright_info():
		var name := String(c.get("name", ""))
		if name == GODOT or name.is_empty():
			continue
		var copyright := PackedStringArray()
		var licences := PackedStringArray()
		for part: Dictionary in c.get("parts", []):
			for cr: String in part.get("copyright", []):
				if not copyright.has(cr):
					copyright.append(cr)
			var l := String(part.get("license", ""))
			if not l.is_empty() and not licences.has(l):
				licences.append(l)
		out.append({"name": name, "copyright": copyright, "licences": licences})
	return out


## The third-party parts as one text (BBCode): each part's name, its copyright lines and its licences.
static func parts_text() -> String:
	var out := PackedStringArray()
	for p: Dictionary in third_party_parts():
		var lines := PackedStringArray(["[b]%s[/b]" % escape(String(p["name"]))])
		for cr: String in p["copyright"]:
			lines.append(escape("© " + cr))
		if not (p["licences"] as PackedStringArray).is_empty():
			lines.append(escape("Licence: " + ", ".join(p["licences"])))
		out.append("\n".join(lines))
	return "\n\n".join(out)


## The packs the app uses now, each once: the default pack (the stand-in cast and office) and every pack the office's
## feed listed that is ready. [{id, name, version, license, notice}]: notice is the path of the pack's notice file
## when it has one in this build, else "".
static func packs_in_use() -> Array:
	var ids := PackedStringArray([Office.STAND_IN_PACK])
	var st: Dictionary = Packs.status()
	for id: String in st:
		if String((st[id] as Dictionary).get("state", "")) == "ready" and not ids.has(id):
			ids.append(id)
	var out := []
	for id: String in ids:
		if not PackIndex.has_pack(id):
			continue
		var m: Dictionary = PackIndex.manifest(id)
		var lic: Dictionary = m.get("license", {}) if typeof(m.get("license")) == TYPE_DICTIONARY else {}
		out.append({"id": id, "name": String(m.get("name", id)), "version": String(m.get("version", "")),
			"license": lic, "notice": notice_path(PackIndex.pack_dir(id), lic)})
	return out


## The path of a pack's notice file (its license.notice, a path inside the pack's folder), or "" when the pack names
## none, names a path that leaves its folder, or the file is not in this build.
static func notice_path(dir: String, lic: Dictionary) -> String:
	var n := String(lic.get("notice", "")).strip_edges()
	if n.is_empty() or n.begins_with("/") or n.contains("..") or n.contains("://") or n.contains("\\"):
		return ""
	var path := dir.path_join(n)
	return path if FileAccess.file_exists(path) else ""


## A pack's licence (pack.json "license": SPDX ids) in words: "CC-BY-4.0 (CC0-1.0 for sources/ and materials/)".
static func licence_words(lic: Dictionary) -> String:
	var main := String(lic.get("default", "")).strip_edges()
	if main.is_empty():
		main = "not given"
	var by := {}   # SPDX id -> the files it covers, in the manifest's order
	var files: Variant = lic.get("files", {})
	if typeof(files) == TYPE_DICTIONARY:
		for glob: String in files:
			var id := String(files[glob]).strip_edges()
			if id.is_empty() or id == main:
				continue
			if not by.has(id):
				by[id] = []
			(by[id] as Array).append(glob.trim_suffix("**"))   # "sources/**" reads "sources/"
	var more := PackedStringArray()
	for id: String in by:
		var globs := PackedStringArray(by[id])
		var list := ", ".join(globs.slice(0, globs.size() - 1)) + " and " + globs[-1] if globs.size() > 1 else globs[0]
		more.append("%s for %s" % [id, list])
	return main + (" (%s)" % "; ".join(more) if not more.is_empty() else "")


## The entry of the app's signs font (fonts/signs, in every build): {name, words, text}.
static func signs_entry() -> Dictionary:
	return {"name": "App Signs", "words": "Signs from Inter, Noto Sans Symbols 2 and Noto Sans Hebrew · SIL Open Font License 1.1 · "
		+ "© The Inter Project Authors, © The Noto Project Authors", "text": _file_text(SIGNS_LICENCE)}


## The entry of the fonts for names in Arabic, Devanagari and Thai: {name, words, text}; {} in a build without them
## (fonts/names: only the web build has them).
static func names_entry() -> Dictionary:
	if not ResourceLoader.exists(Ui.BUNDLED_NAMES[0]):
		return {}
	return {"name": "App Names", "words": "Letters from Noto Sans Arabic, Noto Sans Devanagari and Noto Sans Thai · "
		+ "SIL Open Font License 1.1 · © The Noto Project Authors", "text": _file_text(NAMES_LICENCE)}


## The emoji font's entry when the app draws its own emoji (`source` "bundled", the font in this build): {name,
## words, text}; else {} (a computer uses the system's emoji, which the system licenses).
static func emoji_entry(source: String) -> Dictionary:
	if source != "bundled" or not ResourceLoader.exists(Ui.BUNDLED_EMOJI):
		return {}
	return {"name": "Noto Color Emoji", "words": "SIL Open Font License 1.1 · " + EMOJI_COPYRIGHT,
		"text": _file_text(EMOJI_LICENCE)}


## A RichTextLabel for a long text: wraps, grows with its text and lets the panel scroll it (a drag on a phone
## scrolls; on a computer the text can be selected and copied).
static func rich(bb: String) -> RichTextLabel:
	var rt := RichTextLabel.new()
	rt.bbcode_enabled = true
	rt.fit_content = true
	rt.scroll_active = false
	rt.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	rt.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	rt.selection_enabled = not Layout.phone
	rt.mouse_filter = Control.MOUSE_FILTER_PASS
	rt.add_theme_font_override("normal_font", Ui.font(400))
	rt.add_theme_font_override("bold_font", Ui.font(700))
	var size := 15 if Layout.phone else 13
	rt.add_theme_font_size_override("normal_font_size", size)
	rt.add_theme_font_size_override("bold_font_size", size)
	rt.add_theme_color_override("default_color", Ui.BODY)
	rt.text = bb
	return rt


static func escape(s: String) -> String:
	return s.replace("[", "[lb]")


## A licence text for a narrow panel, as BBCode: the lines of a paragraph joined (licence files break their lines at
## about 80 columns), list items ("- ", "1. ", "(a) ") on lines of their own. Markdown (a pack's notice): headings
## bold, table rows as "cell: cell · cell", no ** or `, links as "text (address)".
static func readable(text: String, markdown := false) -> String:
	var paras := PackedStringArray()
	var lines := PackedStringArray()
	for raw: String in text.replace("\r\n", "\n").split("\n"):
		var l := raw.strip_edges()
		if l.is_empty():
			if not lines.is_empty():
				paras.append("\n".join(lines))
				lines.clear()
			continue
		var own_line := _starts_item(l)
		if markdown:
			if l.begins_with("#"):
				if not lines.is_empty():
					paras.append("\n".join(lines))
					lines.clear()
				paras.append("[b]%s[/b]" % escape(_md_inline(l.lstrip("#").strip_edges())))
				continue
			if l.begins_with("|"):
				if _table_rule(l):
					continue
				l = _table_row(l)
				own_line = true
			l = _md_inline(l)
		l = escape(l)
		if own_line or lines.is_empty():
			lines.append(l)
		else:
			lines[lines.size() - 1] += " " + l
	if not lines.is_empty():
		paras.append("\n".join(lines))
	return "\n\n".join(paras)


static func _starts_item(l: String) -> bool:
	var re := RegEx.create_from_string("^(?:[-*•]\\s|\\(?[0-9]{1,2}[.)]\\s|\\([a-z]{1,4}\\)\\s)")
	return re.search(l) != null


static func _md_inline(s: String) -> String:
	var link := RegEx.create_from_string("\\[([^\\]]+)\\]\\(([^)\\s]+)\\)")
	return link.sub(s, "$1 ($2)", true).replace("**", "").replace("`", "")


static func _table_rule(l: String) -> bool:
	return l.contains("-") and RegEx.create_from_string("^\\|?[\\s:|-]+\\|?$").search(l) != null


static func _table_row(l: String) -> String:
	var cells := PackedStringArray()
	for c: String in l.trim_prefix("|").trim_suffix("|").split("|"):
		cells.append(c.strip_edges())
	if cells.size() < 2:
		return cells[0] if not cells.is_empty() else ""
	return cells[0] + ": " + " · ".join(cells.slice(1))
